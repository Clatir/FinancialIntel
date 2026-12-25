import { useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { addMonths, daysInMonth, monthsBetween, warsawNow } from '@shared/calc/dates'
import { glossaryOf } from '@shared/glossary'
import { nextDueOf, paymentsIndex } from '@shared/calc/cargoStatus'
import { cycleText, deadText, priceText, SHORT_MONTHS, type DeadContainer, type PriceChange } from '@shared/calc/cargoWatch'
import { amountIn, cyclePosition, monthlyWeight, scheduleOf, sinkingInstallment, sinkingSchedule, type FleetState } from '@shared/calc/fleet'
import { sum } from '@shared/calc/operations'
import { monthlyShare, simulateCargo, sinkingOf, tankRate, type CargoSimulation, type RecurringPayment } from '@shared/calc/plan'
import { dm, rangeText } from '@shared/format'
import { CONTAINER_TYPES, type Container, type ContainerType } from '@shared/schema'
import { listOf, useData, useEntryNewer, useFolderLocked } from '../../store/data'
import { NewerNote } from '../../components/NewerNote'
import { useFocusRecord } from '../../components/focus'
import { useDraft } from '../../store/drafts'
import { useFleet } from '../../store/fleet'
import { useRecordList } from '../../store/records'
import { AmountField, DateField, MonthField, plnText } from '../../components/fields'
import { EnterHint } from '../../components/EnterHint'
import { Meter } from '../../components/meters'
import { Modal } from '../../components/Modal'
import { CompactContext } from '../../components/compact'
import { useOneClick } from '../../lib/oneClick'
import { useTapGuard, useTapOnce } from '../../lib/useTapGuard'
import { useEnterSave } from '../../lib/enterSave'
import { revealField } from '../../lib/reveal'
import { Columns } from '../../components/layout'
import { Empty, Field, NameInput, NumberField, Panel, Segmented, TextArea, TextField, Toggle, cx } from '../../components/ui'
import { toast } from '../../store/ui'
import { IconChevronRight, IconPlus } from '../../components/icons'
import { DeleteButton } from '../history/DeleteButton'
import { HistoryButton } from '../history/HistoryDialog'
import { AccountSelect, CategorySelect } from '../operations/pickers'
import { monthGenLabel, monthLabel, plDate, plMonth } from '../../lib/format'
import {
  addContainer,
  addProposals,
  archiveContainer,
  clearPast,
  deleteContainer,
  draftFromPayment,
  emptyDraft,
  ignorePrice,
  ignoreProposal,
  keepContainer,
  linkPayments,
  patchContainer,
  payContainer,
  paymentsToLink,
  setInitialTank,
  settleDue,
  unignoreProposals,
  updatePrice,
  type ContainerDraft
} from './actions'
import { cycleDayText, feeToSave, firstPayment, lessSure, namesOf, payeeNamed } from './newFee'
import { useCargoDays, useCargoPlanned, useCargoStatuses, useCargoWatch } from './status'
import type { CargoStatus } from '@shared/calc/cargoStatus'

const zl = (grosze: number) => `${plnText(grosze)} zł`
const TYPE_LABEL: Record<ContainerType, string> = { fixed: 'stały', subscription: 'abonament', installment: 'rata' }
const CYCLES: Array<[number, string]> = [
  [1, 'co miesiąc'],
  [2, 'co 2 miesiące'],
  [3, 'co kwartał'],
  [6, 'co pół roku'],
  [12, 'co rok']
]
const NO_LATE: CargoStatus[] = []
const fmtRange = rangeText
const fmtPct = (p: number | null) => (p == null ? '—' : `${p.toFixed(1).replace('.', ',')}%`)

/**
 * A periodic container's catch-up installment of this month (N-PC-8, AF-43 – the engine's, T29, `tankRate`): its rate
 * when it is not the schedule's one of this month (a fee added late, a tank behind or ahead of plan) – the last one
 * carrying the rest of the grosze is none (LA sp. 2); a cycle paid, an archived fee or one of no amount – none. `tank` –
 * the engine's (its `want` of the month's turn); none – a fee not saved yet: its tank empty.
 */
function catchUpOf(c: ContainerDraft & { past?: Container['past'] }, month: string, tank?: FleetState['tanks'][number], taken?: number): number | null {
  if (c.cycleMonths <= 1 || c.amount <= 0 || c.archived) return null
  const r = tankRate({ ...c, past: c.past ?? [] }, month, { want: tank?.want, tank: tank?.amount, taken, paidDue: tank?.paidDue })
  return r.catchUp ? r.rate : null
}

/**
 * A tank's installment as the engine's schedule takes it (N52, T29): the last one carries the rest of the grosze. A fee
 * of a schedule (F23): the cycle up to its next payment – the gaps differ. With this cycle's catch-up (`catchUpOf`).
 */
function installmentText(c: ContainerDraft, catchUp: number | null): string {
  const m = warsawNow().month
  const pos = cyclePosition(c, m)
  const plan = sinkingSchedule(c.amount, pos.length)
  const first = plan[0] ?? 0
  const last = plan[plan.length - 1] ?? 0
  const text = last === first ? zl(first) : `${zl(first)}, ostatnia ${zl(last)}`
  const base = scheduleOf(c) ? `do najbliższej płatności: ${text}` : text
  return catchUp != null ? `${base}; w tym cyklu z wyrównaniem do terminu: ${zl(catchUp)}/mies.` : base
}

/**
 * Ładownia (spec, „Ładownia i linia zanurzenia”): the containers (fixed costs, subscriptions, installments; every N
 * months = a periodic fee with its tank), the load line (fixed costs as a % of the salary, 40%), the tanks, the
 * simulation of adding and dropping, and the recurring payments of the history as proposals (D70).
 */
export function CargoPage() {
  // The phone (iD): cards instead of the table, the form and the editor in sheets, a payment or an add written once.
  const compact = useContext(CompactContext)
  const once = useTapGuard()
  // A proposal added leaves its list, the next one comes under the pointer: a double click adds one.
  const onceInRow = useOneClick('cargo-proposals')
  const fleet = useFleet()
  const containers = useRecordList('containers')
  const transactions = useRecordList('transactions')
  const cargo = useCargoStatuses()
  const readOnly = useFolderLocked()
  const [selected, setSelected] = useState<string | null>(null)
  // A new container's form kept while another screen is looked at (N36); each new draft is a new form (its own „inny…”
  // mode).
  const [form, setForm, clearForm] = useDraft<{ draft: ContainerDraft | null; key: number }>('cargo:container', () => ({ draft: null, key: 0 }))
  const draft = form.draft
  const draftKey = form.key
  const setDraft = (d: ContainerDraft | null) => (d ? setForm((f) => ({ ...f, draft: d })) : clearForm())
  // The phone: the sheet of the form closed with „×” keeps the draft (a hint on the list brings it back); „Anuluj” drops it.
  // A draft that outlived the screen (it was hidden with „×”) comes back hidden, not open by itself.
  const [formShown, setFormShown] = useState(() => !draft)
  const openDraft = (d: ContainerDraft) => {
    setFormShown(true)
    setForm((f) => ({ draft: d, key: f.key + 1 }))
    revealField('container-name')
  }
  const [showArchived, setShowArchived] = useState(false)
  // The history's proposals ticked for „Dodaj zaznaczone” (UX-81): a draft like the forms – another screen and back keeps
  // the ticks (the folder's change drops them); a proposal gone from the list drops out of `pickedList`.
  const [pickedDraft, setPickedDraft, clearPicked] = useDraft<{ keys: string[] }>('cargo:picked', () => ({ keys: [] }))
  const picked = useMemo<ReadonlySet<string>>(() => new Set(pickedDraft.keys), [pickedDraft])
  // Opened from the palette (F19): selected, the archive shown for an archived one.
  useFocusRecord('container', (id) => {
    setSelected(id)
    if (useData.getState().records.containers[id]?.record.archived) setShowArchived(true)
  })
  const month = fleet?.month ?? ''
  const sorted = useMemo(() => [...containers].sort((a, b) => Number(a.archived) - Number(b.archived) || monthlyShare(b) - monthlyShare(a) || a.name.localeCompare(b.name)), [containers])
  // The history's proposals (D70, F23) and the hold's watch (F9): shared with the bridge and the inbox.
  const watch = useCargoWatch()
  const proposals = watch.proposals
  const categories = useData((s) => s.fi?.settings.categories)
  // The surely fixed fees first, the shops and the fuel folded below (A4).
  const sure = useMemo(() => proposals.filter((p) => !lessSure(p, categories ?? [])), [proposals, categories])
  const unsure = useMemo(() => proposals.filter((p) => !sure.includes(p)), [proposals, sure])
  const ignored = useData((s) => s.fi?.settings.cargo.ignored.length ?? 0)
  // A tick of a proposal that has left the list (added, hidden) goes with it – it never comes back ticked.
  useEffect(() => {
    if (!fleet) return
    const live = new Set(proposals.map((p) => p.key))
    if (pickedDraft.keys.some((k) => !live.has(k))) setPickedDraft({ keys: pickedDraft.keys.filter((k) => live.has(k)) })
  }, [fleet, proposals, pickedDraft, setPickedDraft])
  if (!fleet) return <Empty>Wczytywanie…</Empty>
  const sim = (change: Parameters<typeof simulateCargo>[1], at = month) =>
    simulateCargo({ shields: fleet.shields.amount, hull: fleet.hull.amount, costs: fleet.costs.average, salary: fleet.plan?.salary ?? null, limitPct: fleet.cargo.limitPct, month: at, containers, debt: fleet.debt }, change)
  // What a new fee adds to: the fees beginning next month (`feeToSave`) counted already – several added in a row never
  // pass the limit unseen.
  const addMonth = containers.some((c) => !c.archived && c.from === addMonths(month, 1)) ? addMonths(month, 1) : month
  const addSim = (add: Pick<ContainerDraft, 'amount' | 'cycleMonths' | 'schedule'>, from: string | null = null) => sim(add.amount > 0 ? { add } : {}, from && from > addMonth ? from : addMonth)
  const pickedList = proposals.filter((p) => picked.has(p.key))
  // All the ticked ones as one cost: the load line and the range after adding them together.
  const pickedSim = pickedList.length ? addSim({ amount: sum(pickedList.map((p) => monthlyShare({ amount: p.amount, cycleMonths: p.cycleMonths, schedule: p.schedule }))), cycleMonths: 1, schedule: [] }) : null
  const pickedOver = !!pickedSim?.after.over
  const tick = (key: string, on: boolean) => setPickedDraft((d) => ({ keys: on ? [...d.keys.filter((k) => k !== key), key] : d.keys.filter((k) => k !== key) }))
  const priceOf = new Map(watch.prices.map((p) => [p.containerId, p]))
  const deadOf = new Map(watch.dead.map((d) => [d.containerId, d]))
  const current = selected ? containers.find((c) => c.id === selected) : undefined
  const visible = sorted.filter((c) => showArchived || !c.archived)
  // This month's due of each fee and its earlier ones still unpaid (AP-10, D99 pkt 3).
  const status = new Map(cargo.filter((x) => !x.carried).map((x) => [x.containerId, x]))
  const lateOf = new Map<string, CargoStatus[]>()
  for (const x of cargo) if (x.carried) lateOf.set(x.containerId, [...(lateOf.get(x.containerId) ?? []), x])
  const tankById = new Map(fleet.tanks.map((t) => [t.containerId, t]))
  const sinkingTaken = sinkingOf(fleet.log, month)
  const proposalRow = (p: RecurringPayment) => {
    const after = addSim(p).after
    return (
      <ProposalRow
        key={p.key}
        p={p}
        picked={picked.has(p.key)}
        overLimit={after.over ? `ponad limit: ${fmtPct(after.pct)}` : null}
        readOnly={readOnly}
        onPick={(on) => tick(p.key, on)}
        onAdd={(e) => onceInRow(e, () => addProposals([p]).length > 0)}
        onEdit={() => openDraft(draftFromPayment(p))}
        onIgnore={(e) => onceInRow(e, () => ignoreProposal(p))}
      />
    )
  }

  return (
    // The phone (6a, T766): the screen scrolls with the window – its large title leaves with it.
    <div className={cx('flex flex-col', compact ? 'min-h-full' : 'h-full min-h-0')} data-testid="page-cargo">
      <div className={compact ? undefined : 'min-h-0 flex-1 overflow-auto'}>
        {/* The phone: the load line first – the hold's state before its list. */}
        {compact && <LoadLine fleet={fleet} />}
        <Columns id="cargo" tracks={['minmax(480px,1.5fr)', 'minmax(320px,1fr)']} className="grid min-h-full items-start">
          <div className="flex min-w-0 flex-col">
            <Panel
              title="Stałe opłaty"
              testId="cargo-list"
              actions={
                <>
                  <label className="flex items-center gap-1 text-[12px] text-muted">
                    <input type="checkbox" checked={showArchived} onChange={(e) => setShowArchived(e.currentTarget.checked)} data-testid="cargo-show-archived" /> zarchiwizowane
                  </label>
                  <button className="btn" disabled={readOnly} onClick={() => (compact && draft && !formShown ? setFormShown(true) : openDraft(emptyDraft()))} data-testid="cargo-add">
                    <IconPlus size={12} /> {compact && draft && !formShown ? 'Szkic stałej opłaty' : 'Stała opłata'}
                  </button>
                </>
              }
            >
              {!visible.length ? (
                <Empty>Brak stałych kosztów. Dodaj stałe opłaty (czynsz, abonamenty, raty) albo opłaty okresowe (OC, przeglądy) – także z propozycji z historii.</Empty>
              ) : (
                <div className="@container flex flex-col text-[12px]">
                  {/* The columns named (UX-35): the type, the cycle, the state, this month's amount and the monthly mass. */}
                  {!compact && (
                  <div className="flex items-center gap-2 border-b border-line px-1 pb-1 text-[12px] text-dim" data-testid="cargo-columns">
                    <span className="min-w-0 flex-1">stała opłata</span>
                    <span className="hidden w-[56px] @[640px]:block">rodzaj</span>
                    <span className="w-[78px] text-right">cykl</span>
                    <span className="w-[112px] text-right">stan</span>
                    <span className="w-[88px] text-right" title="Kwota płatności w tym miesiącu">
                      w tym miesiącu
                    </span>
                    <span className="w-[104px] text-right" title="Średnio miesięcznie – udział stałych kosztów (opłata okresowa: rata odkładki)">
                      średnio / mies.
                    </span>
                  </div>
                  )}
                  {visible.map((c) => compact ? (
                    <CargoCard
                      key={c.id}
                      c={c}
                      selected={selected === c.id}
                      price={priceOf.get(c.id)}
                      dead={deadOf.get(c.id)}
                      status={status.get(c.id)}
                      late={lateOf.get(c.id)}
                      month={month}
                      catchUp={catchUpOf(c, month, tankById.get(c.id), sinkingTaken.get(c.id))}
                      onTap={() => setSelected(c.id === selected ? null : c.id)}
                    />
                  ) : (
                    <button
                      key={c.id}
                      className={cx('flex items-center gap-2 border-b border-line/70 px-1 py-1 text-left last:border-b-0 hover:bg-hover', selected === c.id && 'bg-accent-soft', c.archived && 'opacity-55')}
                      onClick={() => setSelected(c.id === selected ? null : c.id)}
                      data-testid="cargo-row"
                      data-name={c.name}
                      data-focus={`container:${c.id}`}
                    >
                      <span className="flex min-w-0 flex-1 items-center gap-1.5">
                        <span className="min-w-0 truncate text-fg-strong">{c.name}</span>
                        {priceOf.has(c.id) && (
                          <span className="shrink-0 text-[12px] text-warn" title={priceText(priceOf.get(c.id)!, c, zl)} data-testid="cargo-row-price">
                            {priceOf.get(c.id)!.to > c.amount ? 'wyższa cena' : 'niższa cena'}
                          </span>
                        )}
                        {deadOf.has(c.id) && (
                          <span className="shrink-0 text-[12px] text-warn" title={deadText(deadOf.get(c.id)!)} data-testid="cargo-row-dead">
                            anulowana?
                          </span>
                        )}
                      </span>
                      <span className="hidden w-[56px] truncate text-[12px] text-dim @[640px]:block">{TYPE_LABEL[c.type as ContainerType] ?? c.type}</span>
                      <span className="w-[78px] truncate text-right text-[12px] text-muted" title={cycleText(c)}>
                        {cycleText(c)}
                      </span>
                      <StateBadge s={status.get(c.id)} late={lateOf.get(c.id)} />
                      {/* This month's amount (F9) – a loan's installment as its schedule has it (AP-11, AF-51). */}
                      <span className="num w-[88px] text-right">{zl(amountIn(c, month))}</span>
                      {(() => {
                        // The engine's installment of this month (AF-43): its tank before it, a cycle paid – none.
                        const catchUp = catchUpOf(c, month, tankById.get(c.id), sinkingTaken.get(c.id))
                        return (
                          <span
                            className="num flex w-[104px] flex-col items-end text-[12px] text-muted"
                            title={
                              catchUp != null
                                ? `Rata nominalna: ${zl(monthlyShare(c))}/mies. · rata wyrównawcza w tym cyklu (do terminu): ${zl(catchUp)}/mies.`
                                : 'Średnio miesięcznie (opłata okresowa: rata odkładki, ostatnia z resztą groszy)'
                            }
                          >
                            <span className="whitespace-nowrap">{zl(monthlyWeight(c, month))}/mies.</span>
                            {catchUp != null && (
                              <span className="whitespace-nowrap text-[12px] text-warn" data-testid="cargo-row-catchup">
                                ({zl(catchUp)})
                              </span>
                            )}
                          </span>
                        )
                      })()}
                    </button>
                  ))}
                </div>
              )}
            </Panel>
            {draft && (!compact || formShown) && (
              <NewContainer
                key={draftKey}
                draft={draft}
                setDraft={setDraft}
                sim={(d) => addSim(d, d.from)}
                sure={sure}
                limitPct={fleet.cargo.limitPct}
                // The phone keeps the list in view: the new container is not opened over it.
                onAdded={(id) => !compact && setSelected(id)}
                onHide={() => setFormShown(false)}
              />
            )}
            {current && (
              <ContainerEditor
                key={current.id}
                c={current}
                status={status.get(current.id)}
                late={lateOf.get(current.id) ?? NO_LATE}
                readOnly={readOnly}
                onDeleted={() => setSelected(null)}
                onClose={() => setSelected(null)}
                sim={sim({ drop: current.id })}
                price={priceOf.get(current.id)}
                priceSim={priceOf.has(current.id) ? sim({ amount: { id: current.id, to: priceOf.get(current.id)!.to } }) : undefined}
                dead={deadOf.get(current.id)}
              />
            )}
          </div>
          <div className="flex min-w-0 flex-col">
            {!compact && <LoadLine fleet={fleet} />}
            <Tanks fleet={fleet} containers={containers} lateOf={lateOf} />
            <Panel title="Z historii – propozycje" testId="cargo-proposals">
              {!proposals.length ? (
                <Empty>Brak powtarzających się płatności w historii (albo wszystkie są już w stałych kosztach).</Empty>
              ) : (
                <div className="flex flex-col text-[12px]">
                  <p className="mb-1 text-[12px] text-dim">
                    Ten sam kontrahent co miesiąc, co 2, 3 albo 6 miesięcy, co rok albo w stałych miesiącach roku; rachunek o zmiennej kwocie – z kwotą z roku (75. percentyl). Każdą propozycję trzeba potwierdzić.
                  </p>
                  {sure.length > 1 && (
                    <label className="mb-0.5 flex items-center gap-1.5 text-[12px] text-muted">
                      <input
                        type="checkbox"
                        checked={sure.every((p) => picked.has(p.key))}
                        disabled={readOnly}
                        onChange={(e) => {
                          const keys = sure.map((p) => p.key)
                          const on = e.currentTarget.checked
                          setPickedDraft((d) => ({ keys: [...d.keys.filter((k) => !keys.includes(k)), ...(on ? keys : [])] }))
                        }}
                        data-testid="cargo-proposals-pick-all"
                      />{' '}
                      zaznacz wszystkie ({sure.length})
                    </label>
                  )}
                  {sure.map(proposalRow)}
                  {unsure.length > 0 && (
                    <details className={cx('group', sure.length > 0 && 'border-t border-line/70')} data-testid="cargo-proposals-less">
                      <summary className={cx('flex list-none items-center gap-2 py-2 hover:text-fg-strong', compact && 'min-h-11')}>
                        <IconChevronRight size={12} className="shrink-0 text-muted transition-transform group-open:rotate-90" />
                        <span className="shrink-0 text-[13px] font-semibold">Mniej pewne ({unsure.length})</span>
                        <span className="min-w-0 truncate text-[13px] text-muted">{namesOf(unsure)}</span>
                      </summary>
                      <p className="pb-1 text-[12px] text-dim">Sklepy, jedzenie i paliwo: płacisz tam co miesiąc, ale to raczej zakupy niż stała opłata.</p>
                      {unsure.map(proposalRow)}
                    </details>
                  )}
                  {pickedSim && (
                    <div className={cx('mt-1.5 flex flex-col gap-1 border-l-2 pl-2', pickedOver ? 'border-down' : 'border-line-strong')} data-testid="cargo-proposals-sim">
                      {pickedOver && (
                        <div className="text-[12px] text-down" data-testid="cargo-proposals-over">
                          Ponad limit stałych kosztów: {fmtPct(pickedSim.after.pct)} pensji, limit {fleet.cargo.limitPct}%.
                        </div>
                      )}
                      <SimulationLine sim={pickedSim} verb="po dodaniu" limitPct={fleet.cargo.limitPct} />
                    </div>
                  )}
                  {/* Over the limit – said above the button, never a second question (A4). */}
                  {pickedList.length > 0 && (
                    <button
                      className="btn btn-accent mt-1.5 self-start"
                      disabled={readOnly}
                      onClick={() =>
                        once(() => {
                          if (!addProposals(pickedList).length) return false
                          clearPicked()
                        })
                      }
                      data-testid="cargo-proposals-add-picked"
                    >
                      Dodaj zaznaczone ({pickedList.length})
                    </button>
                  )}
                </div>
              )}
              {ignored > 0 && (
                <button
                  type="button"
                  className="mt-1 self-start text-[12px] text-muted hover:text-fg-strong hover:underline"
                  disabled={readOnly}
                  onClick={() => unignoreProposals(useData.getState().fi?.settings.cargo.ignored ?? [])}
                  data-testid="cargo-proposals-unignore"
                >
                  Ukryte propozycje: {ignored} – proponuj znowu
                </button>
              )}
            </Panel>
          </div>
        </Columns>
      </div>
    </div>
  )
}

/** `limitPct` – a new fee's (the limit beside its share, A4); without it – the amounts a month before and after. */
function SimulationLine({ sim, verb, note, limitPct }: { sim: CargoSimulation; verb: string; note?: string; limitPct?: number }) {
  if (limitPct != null)
    return (
      <div className="flex flex-col gap-0.5 text-[13px]" data-testid="cargo-sim">
        <div>
          {sim.after.pct == null ? (
            <>
              Stałe koszty: z <span className="num">{zl(sim.before.monthly)}</span> do <span className="num font-semibold">{zl(sim.after.monthly)}</span> miesięcznie
            </>
          ) : (
            <>
              Udział stałych kosztów: z <span className="num">{fmtPct(sim.before.pct)}</span> do <span className={cx('num font-semibold', sim.after.over && 'text-down')}>{fmtPct(sim.after.pct)}</span> pensji, limit{' '}
              <span className="num">{limitPct}%</span>
            </>
          )}
        </div>
        <div className="text-muted">
          Zasięg {verb}: <span className="num">{fmtRange(sim.rangeAfter)}</span> zamiast <span className="num">{fmtRange(sim.rangeBefore)}</span>
        </div>
      </div>
    )
  return (
    <div className="flex flex-col gap-0.5 text-[12px]" data-testid="cargo-sim">
      <div>
        Udział stałych kosztów: <span className="num">{fmtPct(sim.before.pct)}</span> → <span className={cx('num', sim.after.over && 'text-down')}>{fmtPct(sim.after.pct)}</span> pensji (
        {zl(sim.before.monthly)} → {zl(sim.after.monthly)} miesięcznie)
      </div>
      <div className="text-muted">
        Zasięg {verb}: <span className="num">{fmtRange(sim.rangeBefore)}</span> → <span className="num">{fmtRange(sim.rangeAfter)}</span>
        <span className="text-dim"> ({note ?? 'jeśli to koszt, który znika'})</span>
      </div>
    </div>
  )
}

/**
 * A proposal of the history: its name and amount, under them the cycle with its day and the buttons – the name is never
 * squeezed out by them (on a computer it was 0 px wide). „Dodaj” saves at once with „Cofnij”, „Popraw…” opens the form.
 */
function ProposalRow({
  p,
  picked,
  overLimit,
  readOnly,
  onPick,
  onAdd,
  onEdit,
  onIgnore
}: {
  p: RecurringPayment
  picked: boolean
  /** Adding it passes the limit – said in the row (null – it does not). */
  overLimit: string | null
  readOnly: boolean
  onPick: (on: boolean) => void
  onAdd: (e: { detail: number }) => void
  onEdit: () => void
  onIgnore: (e: { detail: number }) => void
}) {
  return (
    <div className="flex flex-col gap-1.5 border-b border-line/70 py-2 last:border-b-0" data-testid="cargo-proposal" data-name={p.label} data-cycle={p.cycleMonths}>
      <div className="flex items-center gap-2 text-[14px]">
        <label className="flex min-w-0 flex-1 items-center gap-2">
          <input type="checkbox" checked={picked} disabled={readOnly} onChange={(e) => onPick(e.currentTarget.checked)} aria-label={`Zaznacz: ${p.label}`} data-testid="cargo-proposal-pick" />
          <span className="min-w-0 truncate font-semibold text-fg-strong" title={p.label} data-testid="cargo-proposal-name">
            {p.label}
          </span>
          {p.fresh && <span className="shrink-0 text-[12px] text-accent">nowa</span>}
        </label>
        <span className="num shrink-0 font-semibold">{zl(p.amount)}</span>
      </div>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5 pl-6">
        <span className="min-w-[120px] flex-1 text-[13px] text-muted">
          <span data-testid="cargo-proposal-cycle">
            {cycleDayText(p)}
            {p.variable ? ' · zmienna' : ''}
          </span>
          {overLimit && (
            <span className="block text-warn" data-testid="cargo-proposal-over">
              {overLimit}
            </span>
          )}
        </span>
        <span className="flex flex-wrap items-center gap-2">
          <button type="button" className="btn border-accent/60 font-semibold text-accent" disabled={readOnly} onClick={onAdd} aria-label={`Dodaj: ${p.label}`} data-testid="cargo-proposal-add">
            Dodaj
          </button>
          <button type="button" className="btn" disabled={readOnly} onClick={onEdit} aria-label={`Popraw: ${p.label}`} data-testid="cargo-proposal-edit">
            Popraw…
          </button>
          <button
            type="button"
            className="btn btn-ghost px-1.5 text-muted"
            disabled={readOnly}
            onClick={onIgnore}
            title="Ta płatność nie jest stałą opłatą – nie proponuj jej więcej"
            aria-label={`Nie proponuj: ${p.label}`}
            data-testid="cargo-proposal-ignore"
          >
            Nie proponuj
          </button>
        </span>
      </div>
    </div>
  )
}

/** A saved fee's next due and its payment day as its state counts them (AP-10, T376) – the Radar and the briefing alike. */
interface DueOf {
  next: string
  day: number
  dayFrom: 'history' | 'set'
}

/**
 * The fields of a fee: a saved one's – all of them (the editor); without `saved` – those under „Więcej pól” of the new
 * fee's form (its name, amount and day are over them; the whole date only for a cycle other than a month).
 */
function ContainerFields({ c, set, saved, catchUp, due }: { c: ContainerDraft; set: (p: Partial<ContainerDraft>) => void; saved?: boolean; catchUp: number | null; due?: DueOf }) {
  // „inny…” chosen stays chosen while its number is typed (B1): the mode is the field's, not read from the value; so is
  // „harmonogram…” while its months are picked (F23).
  const [mode, setMode] = useState<'cycle' | 'other' | 'schedule'>(() => (c.schedule.length && c.cycleMonths > 1 ? 'schedule' : CYCLES.some(([m]) => m === c.cycleMonths) ? 'cycle' : 'other'))
  const custom = mode === 'other' || (mode === 'cycle' && !CYCLES.some(([m]) => m === c.cycleMonths))
  const months = [...c.schedule].sort((a, b) => a - b)
  const toggleMonth = (m: number) => set({ cycleMonths: 12, schedule: months.includes(m) ? months.filter((x) => x !== m) : [...months, m].sort((a, b) => a - b) })
  // A new one: its first payment as typed; a saved one – its next due still to pay (B63, LA sp. 8: never a date of a
  // cycle a year ago), on the day its payments come (W2 – a date set here wins over the history before it, T376).
  const next = due?.next ?? nextDueOf(c, warsawNow().date, {})
  const value = due ? due.next : `${c.dueMonth}-${String(Math.min(c.dueDay, daysInMonth(c.dueMonth))).padStart(2, '0')}`
  const dayText = due ? `${due.day}. dnia${due.dayFrom === 'history' ? ' – z historii płatności (zmień datę, gdy bank pobiera innego dnia)' : ''}` : `${c.dueDay}. dnia`
  const payHint = due
    ? `Najbliższy termin. ${c.cycleMonths > 1 ? `${cycleText(c)}, ` : 'Co miesiąc, '}${dayText}.`
    : c.cycleMonths > 1
      ? `Najbliższa: ${next.slice(8, 10)}.${next.slice(5, 7)}.${next.slice(0, 4)}`
      : `Co miesiąc, ${dayText}`
  return (
    <div className="flex flex-col gap-2 text-[12px]">
      {saved && (
        <Field label="Nazwa">
          <NameInput value={c.name} onChange={(name) => set({ name })} emptyMessage="Stała opłata musi mieć nazwę – zostaje poprzednia." maxLength={80} aria-label="Nazwa stałej opłaty" data-testid="container-name" />
        </Field>
      )}
      <Field label="Rodzaj">
        <Segmented size="sm" value={c.type as ContainerType} onChange={(type) => set({ type })} options={CONTAINER_TYPES.map((t) => ({ value: t, label: TYPE_LABEL[t] }))} aria-label="Rodzaj stałej opłaty" />
      </Field>
      {saved && (
        <Field label="Kwota płatności">
          <div className="flex items-center gap-2">
            <AmountField className="w-[120px]" value={c.amount} onChange={(v) => set({ amount: v ?? 0 })} aria-label="Kwota" data-testid="container-amount" />
            <span className="text-muted">zł</span>
          </div>
        </Field>
      )}
      <Field label="Cykl" hint={c.cycleMonths > 1 ? `Opłata okresowa: co miesiąc z budżetu idzie rata do odkładki (${installmentText(c, catchUp)} – odkładka).` : undefined}>
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center gap-2">
            <select
              className="input w-[150px]"
              value={mode === 'schedule' ? -1 : custom ? 0 : c.cycleMonths}
              onChange={(e) => {
                // „inny…” only opens the field: nothing is saved before its number is typed; „harmonogram…” starts with
                // the month of its payment date (F23).
                const n = Number(e.currentTarget.value)
                if (n === -1) {
                  setMode('schedule')
                  set({ cycleMonths: 12, schedule: months.length ? months : [Number(c.dueMonth.slice(5, 7))] })
                } else if (n === 0) setMode('other')
                else {
                  setMode('cycle')
                  set({ cycleMonths: n, schedule: [] })
                }
              }}
              aria-label="Cykl"
              data-testid="container-cycle"
            >
              {CYCLES.map(([m, label]) => (
                <option key={m} value={m}>
                  {label}
                </option>
              ))}
              <option value={0}>inny…</option>
              <option value={-1}>harmonogram…</option>
            </select>
            {custom && (
              <NumberField
                className="w-[60px]"
                value={c.cycleMonths}
                commitOnBlur
                isValid={(v) => v != null && Number.isInteger(v) && v >= 1 && v <= 60}
                onChange={(v) => v != null && set({ cycleMonths: v, schedule: [] })}
                onReject={() => toast('Cykl to od 1 do 60 miesięcy – zostaje poprzedni.', 'error')}
                aria-label="Miesięcy"
                data-testid="container-cycle-months"
              />
            )}
          </div>
          {mode === 'schedule' && (
            <div className="flex flex-col gap-1" data-testid="container-schedule">
              <div className="flex flex-wrap gap-1">
                {SHORT_MONTHS.map((name, i) => (
                  <button key={name} type="button" className="chip" aria-pressed={months.includes(i + 1)} onClick={() => toggleMonth(i + 1)} data-testid="container-schedule-month" data-month={i + 1}>
                    {name}
                  </button>
                ))}
              </div>
              <span className={cx('text-[12px]', scheduleOf(c) ? 'text-dim' : 'text-warn')}>
                {scheduleOf(c) ? 'Płatność w zaznaczonych miesiącach (dzień z daty płatności), każda w kwocie płatności.' : 'Zaznacz od 2 do 11 miesięcy – inaczej liczy się jak opłata co rok.'}
              </span>
            </div>
          )}
        </div>
      </Field>
      <Field label="Kwota zmienna" hint={c.variable ? 'Rachunek o zmiennej kwocie (prąd, woda): kwota stałej opłaty = 75. percentyl płatności z roku; Stałe koszty zaproponują nową, gdy rok się zmieni o ponad 10%.' : undefined}>
        <Toggle checked={c.variable} onChange={(variable) => set({ variable })} label="rachunek – kwota z historii płatności" data-testid="container-variable" />
      </Field>
      {(saved || c.cycleMonths > 1) && (
        <Field label="Płatność" hint={payHint}>
          <DateField
            className="w-[110px]"
            value={value}
            onChange={(d) => d && set({ dueMonth: d.slice(0, 7), dueDay: Number(d.slice(8, 10)) })}
            aria-label="Data płatności"
            data-testid="container-due"
          />
        </Field>
      )}
      <Field label="Konto">
        <AccountSelect className="w-[200px]" value={c.accountId} onChange={(accountId) => set({ accountId })} none="dowolne" />
      </Field>
      <Field label="Kategoria">
        <CategorySelect value={c.categoryId} onChange={(categoryId) => set({ categoryId })} />
      </Field>
      <Field label="Odbiorca w banku" hint="Płatności tego odbiorcy z importu trafią do tej stałej opłaty (nie do kopert).">
        <TextField commit value={c.counterparty} onChange={(counterparty) => set({ counterparty })} maxLength={300} placeholder="jak w wyciągu, np. NETFLIX.COM" data-testid="container-counterparty" />
      </Field>
      <Field label="Okres" hint="Puste = bez końca; rata z ostatnim miesiącem.">
        <div className="flex items-center gap-2 text-muted">
          od
          <MonthField className="w-[124px]" value={c.from} allowEmpty onChange={(from) => set({ from })} aria-label="Od miesiąca" data-testid="container-from" />
          do
          <MonthField className="w-[124px]" value={c.until} allowEmpty onChange={(until) => set({ until })} aria-label="Do miesiąca" data-testid="container-until" />
        </div>
      </Field>
      <Field label="Notatka">
        <TextArea commit value={c.note} onChange={(note) => set({ note })} rows={2} />
      </Field>
    </div>
  )
}

/** The desktop's panel; on the phone a sheet over the screen (iD) – `onClose` its „×”, `footer` its buttons within reach. */
function PanelOrSheet({ title, name, testId, actions, onClose, footer, children }: { title: string; name?: string; testId: string; actions?: ReactNode; onClose: () => void; footer?: ReactNode; children: ReactNode }) {
  if (useContext(CompactContext))
    return (
      <Modal title={title} onClose={onClose} testId={testId} footer={footer}>
        {actions && <div className="mb-2 flex flex-wrap items-center justify-end gap-2">{actions}</div>}
        {children}
      </Modal>
    )
  return (
    <Panel title={title} name={name} testId={testId} actions={actions}>
      {children}
      {footer && <div className="mt-2 flex items-center gap-2">{footer}</div>}
    </Panel>
  )
}

/** A draft with something set beyond the name, the amount and the day (a proposal corrected): its fields shown at once. */
const hasMore = (d: ContainerDraft): boolean => {
  const { name: _name, amount: _amount, dueMonth: _month, dueDay: _day, ...rest } = d
  const { name: _n, amount: _a, dueMonth: _m, dueDay: _d, ...blank } = emptyDraft()
  return JSON.stringify(rest) !== JSON.stringify(blank)
}

/**
 * „Nowa stała opłata” (A4, D167): the name, the amount and the day of the month, Enter saves; the rest under „Więcej
 * pól”. What it does to the limit is said above the button – no second question.
 */
function NewContainer({
  draft,
  setDraft,
  sim: simOf,
  sure,
  limitPct,
  onAdded,
  onHide
}: {
  draft: ContainerDraft
  setDraft: (d: ContainerDraft | null) => void
  /** The simulation of adding a fee as it will be saved. */
  sim: (d: ContainerDraft) => CargoSimulation
  /** The history's surely fixed fees: a name of one of them links its payments. */
  sure: readonly RecurringPayment[]
  limitPct: number
  onAdded: (id: string) => void
  /** The phone: „×” of the sheet – closed, the draft kept. */
  onHide: () => void
}) {
  const compact = useContext(CompactContext)
  const once = useTapGuard()
  const today = warsawNow().date
  const transactions = useRecordList('transactions')
  const containers = useRecordList('containers')
  const start = useData((s) => s.fi?.settings.budget.start ?? null)
  const [open] = useState(() => hasMore(draft))
  const [dayTyped, setDayTyped] = useState<number | null>(null)
  // The payee recognised by the name, unless said „nie łącz” for this very name or typed in „Odbiorca w banku”.
  const [apart, setApart] = useState('')
  const payee = draft.counterparty.trim() || apart === draft.name ? null : payeeNamed(draft.name, sure)
  const counterparty = draft.counterparty.trim() ? draft.counterparty : (payee?.label ?? '')
  const payments = useMemo(() => (counterparty.trim() ? paymentsToLink(counterparty, transactions, start, new Set(containers.map((c) => c.id))) : 0), [counterparty, transactions, containers, start])
  const set = (p: Partial<ContainerDraft>) => setDraft({ ...draft, ...p })
  const ready = feeToSave({ ...draft, counterparty }, { today, payments })
  const sim = simOf(ready)
  const over = draft.amount > 0 && sim.after.over
  const off = !draft.name.trim() || draft.amount <= 0
  const save = () =>
    once(() => {
      const id = off ? null : addContainer(ready, ready.from && !draft.from ? `Liczy się od ${monthGenLabel(ready.from)}.` : '')
      // Nothing written (read-only folder): not a tap to swallow the next one.
      if (!id) return false
      setDraft(null)
      onAdded(id)
    })
  const enter = useEnterSave({ save, missing: () => (!draft.name.trim() ? 'container-name' : draft.amount <= 0 ? 'container-amount' : null) })
  const day = dayTyped ?? draft.dueDay
  const when =
    draft.cycleMonths > 1
      ? `${cycleText(draft)}, najbliższa ${plDate(nextDueOf({ ...draft, dueDay: day }, today, {}))}`
      : payments
        ? `co miesiąc, ${day}. dnia`
        : `co miesiąc, pierwsza ${plDate(firstPayment(day, today, draft.from))}`
  return (
    <PanelOrSheet
      title="Nowa stała opłata"
      testId="cargo-new"
      onClose={onHide}
      footer={
        <>
          <button className="btn btn-accent" disabled={off} onClick={save} data-testid="cargo-new-save">
            Dodaj do stałych kosztów
          </button>
          <button className="btn" onClick={() => setDraft(null)} data-testid="cargo-new-cancel">
            Anuluj
          </button>
          <EnterHint />
        </>
      }
    >
      <div className="flex flex-col gap-2 text-[12px]" {...enter}>
        <Field label="Nazwa">
          <TextField value={draft.name} onChange={(name) => set({ name })} maxLength={80} placeholder="np. Czynsz, Netflix, OC" aria-label="Nazwa stałej opłaty" data-testid="container-name" />
        </Field>
        <Field label="Kwota">
          <div className="flex items-center gap-2">
            <AmountField className="w-[120px]" value={draft.amount || null} allowEmpty onChange={(v) => set({ amount: v ?? 0 })} aria-label="Kwota" data-testid="container-amount" />
            <span className="text-muted">zł</span>
          </div>
        </Field>
        <Field label="Dzień płatności">
          <div className="flex items-center gap-2">
            <NumberField
              className="w-[56px] shrink-0"
              value={draft.dueDay}
              decimals={0}
              commitOnBlur
              range={[1, 31]}
              isValid={(v) => v != null && Number.isInteger(v) && v >= 1 && v <= 31}
              onDraft={setDayTyped}
              onChange={(v) => v != null && set({ dueDay: v })}
              aria-label="Dzień miesiąca, w którym płacisz"
              data-testid="container-day"
            />
            <span className="min-w-0 text-[13px] text-muted" data-testid="cargo-new-first">
              {when}
            </span>
          </div>
        </Field>
        {payee && (
          <p className="text-[13px] text-muted" data-testid="cargo-new-payee">
            {payments ? `Płatności „${payee.label}” z historii (${payments}) i następne z importu połączą się z tą opłatą.` : `Płatności „${payee.label}” z importu połączą się z tą opłatą.`}{' '}
            <button type="button" className="text-accent hover:underline" onClick={() => setApart(draft.name)} data-testid="cargo-new-payee-off">
              nie łącz
            </button>
          </p>
        )}
        <details className="group" open={open} data-testid="cargo-new-more">
          <summary className={cx('flex list-none items-center gap-2 py-1 hover:text-fg-strong', compact && 'min-h-11')}>
            <IconChevronRight size={12} className="shrink-0 text-accent transition-transform group-open:rotate-90" />
            <span className="shrink-0 text-[13px] font-semibold text-accent">Więcej pól</span>
            <span className="min-w-0 truncate text-[13px] text-muted">rodzaj, cykl, konto, kategoria, odbiorca w banku…</span>
          </summary>
          {/* Not in the hold yet: its tank empty – a fee added within its cycle catches up to its due (T29). */}
          <div className="pt-2">
            <ContainerFields c={draft} set={set} catchUp={catchUpOf(draft, warsawNow().month)} />
          </div>
        </details>
      </div>
      {draft.amount > 0 && (
        <div className={cx('mt-2 border-l-2 pl-2', over ? 'border-down' : 'border-line-strong')}>
          {over && (
            <div className="text-[13px] text-down" data-testid="cargo-over-warning">
              Ponad limit stałych kosztów: {fmtPct(sim.after.pct)} pensji, limit {limitPct}%.
            </div>
          )}
          <SimulationLine sim={sim} verb="po dodaniu" limitPct={limitPct} />
        </div>
      )}
      {/* The button is off: said why (AP-15, AF-79). */}
      {off && (
        <p className="mt-2 text-[12px] text-warn" data-testid="cargo-new-hint">
          {!draft.name.trim() && draft.amount <= 0 ? 'Podaj nazwę i kwotę większą od 0,00 zł.' : !draft.name.trim() ? 'Podaj nazwę stałej opłaty.' : 'Podaj kwotę większą od 0,00 zł – stała opłata bez kwoty niczego nie odkłada.'}
        </p>
      )}
    </PanelOrSheet>
  )
}

function ContainerEditor({
  c,
  status,
  late,
  readOnly: folderLocked,
  onDeleted,
  onClose,
  sim,
  price,
  priceSim,
  dead
}: {
  c: Container
  status: CargoStatus | undefined
  /** Its dues of earlier months still unpaid (AP-10, D99 pkt 3). */
  late: readonly CargoStatus[]
  readOnly: boolean
  onDeleted: () => void
  /** The phone: „×” of the sheet. */
  onClose: () => void
  sim: CargoSimulation
  /** The hold's watch (F9): its payments at a new price, its payments missing. */
  price?: PriceChange
  priceSim?: CargoSimulation
  dead?: DeadContainer
}) {
  // A switch tapped twice (a phone's finger) would switch itself back: one tap in a time.
  const tap = useTapOnce()
  const fleet = useFleet()
  const tank = fleet?.tanks.find((t) => t.containerId === c.id)
  const month = fleet?.month ?? warsawNow().month
  const taken = fleet ? sinkingOf(fleet.log, month).get(c.id) : undefined
  // Its payment day as its state counts it (T208, T376) and its next due still to pay – the Radar's and the briefing's.
  const days = useCargoDays()
  // A due a payment written ahead pays (T398) or one paid early already (RAP-1) is not the next to pay – as on the Radar
  // and in the briefing.
  const planned = useCargoPlanned().get(c.id)
  const due: DueOf = {
    next: nextDueOf(c, fleet?.today ?? warsawNow().date, { day: status?.day ?? days.get(c.id), paidDue: tank?.paidDue, status, planned }),
    day: status?.day ?? days.get(c.id) ?? c.dueDay,
    dayFrom: status?.dayFrom ?? ((days.get(c.id) ?? c.dueDay) !== c.dueDay ? 'history' : 'set')
  }
  // Written by a newer version of the app (B67): looked at, not changed here.
  const newer = useEntryNewer('containers', c.id)
  const readOnly = folderLocked || newer
  return (
    <PanelOrSheet
      title={`Stała opłata: ${c.name}`}
      name="Stała opłata"
      testId="cargo-editor"
      onClose={onClose}
      actions={
        <>
          <HistoryButton kind="containers" id={c.id} current={c} small />
          {!readOnly && (
            <DeleteButton
              title="Usuń stałą opłatę"
              onConfirm={() => {
                onDeleted()
                void deleteContainer(c)
              }}
              testId="container-delete"
            />
          )}
        </>
      }
    >
      <fieldset disabled={readOnly} className="flex flex-col gap-2">
        <NewerNote show={newer} />
        {price && priceSim && <PriceWatch c={c} p={price} sim={priceSim} />}
        {dead && !c.archived && <DeadWatch c={c} d={dead} sim={sim} />}
        <LateDues c={c} late={late} />
        {status && <ThisMonth c={c} s={status} late={late} />}
        <ContainerFields c={c} set={(p) => patchContainer(c.id, p)} saved catchUp={catchUpOf(c, month, tank, taken)} due={due} />
        <AmountHistory c={c} />
        {c.counterparty.trim() && <LinkPayments c={c} />}
        <Toggle checked={c.archived} onChange={(archived) => tap(`container-archive:${c.id}`, () => archiveContainer(c, archived))} label="Zarchiwizowana (zrezygnowano ze stałej opłaty)" data-testid="container-archived" />
        {!c.archived && (
          <div className="border-l-2 border-line-strong pl-2">
            <span className="label">Symulacja rezygnacji</span>
            <SimulationLine sim={sim} verb="po rezygnacji" />
          </div>
        )}
      </fieldset>
    </PanelOrSheet>
  )
}

/**
 * „Kontener cięższy niż w manifeście” (F9): its latest payments at a new price – the simulation of the new amount
 * before it is taken (T50), „Zaktualizuj” from this month on or „To nie zmiana ceny”.
 */
function PriceWatch({ c, p, sim }: { c: Container; p: PriceChange; sim: CargoSimulation }) {
  const month = warsawNow().month
  const once = useTapGuard()
  return (
    <div className="flex flex-col gap-1 border-l-2 border-warn pl-2 text-[12px]" data-testid="container-price">
      <span className="label text-warn">Stała opłata {p.to > p.from ? 'wyższa' : 'niższa'} niż w planie</span>
      <span className="text-fg-strong">{priceText(p, c, zl)}</span>
      <span className="text-[12px] text-dim">
        {p.basis === 'variable' ? `Rok płatności (${p.payments.length}): 75. percentyl ${zl(p.to)}.` : `Płatności: ${p.payments.map((x) => `${dm(x.date)} ${zl(x.amount)}`).join(' · ')}.`}
      </span>
      <SimulationLine sim={sim} verb="po zmianie" note="z nową kwotą od tego miesiąca" />
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className="btn btn-accent" onClick={() => once(() => updatePrice(c, p.to))} data-testid="container-price-update">
          Zaktualizuj od {monthGenLabel(month)}
        </button>
        <button type="button" className="btn" onClick={() => once(() => ignorePrice(c, p.to))} data-testid="container-price-ignore">
          To nie zmiana ceny
        </button>
      </div>
    </div>
  )
}

/** „Kontener bez płatności” (F9): its last dues without a payment – drop it (the simulation first) or keep it. */
function DeadWatch({ c, d, sim }: { c: Container; d: DeadContainer; sim: CargoSimulation }) {
  const once = useTapGuard()
  return (
    <div className="flex flex-col gap-1 border-l-2 border-warn pl-2 text-[12px]" data-testid="container-dead">
      <span className="label text-warn">Stała opłata bez płatności</span>
      <span className="text-fg-strong">{deadText(d)}</span>
      <span className="text-[12px] text-dim">Terminy bez płatności: {d.missed.map(dm).join(', ')}.</span>
      <SimulationLine sim={sim} verb="po rezygnacji" />
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className="btn btn-accent" onClick={() => once(() => archiveContainer(c, true))} data-testid="container-dead-drop">
          Zrezygnuj ze stałej opłaty
        </button>
        <button type="button" className="btn" onClick={() => once(() => keepContainer(c))} data-testid="container-dead-keep">
          Nadal płacę
        </button>
      </div>
    </div>
  )
}

/** Its amounts through time and its latest payments (F9): a raise counts from its month, the months before as they were. */
function AmountHistory({ c }: { c: Container }) {
  const transactions = useData((s) => s.records.transactions)
  const linked = useMemo(() => (paymentsIndex(listOf(transactions)).byContainer.get(c.id) ?? []).slice(-6), [transactions, c.id])
  const past = [...c.past].sort((a, b) => a.until.localeCompare(b.until))
  if (!past.length && !linked.length) return null
  const since = past.length ? `od ${plMonth(addMonths(past[past.length - 1]!.until, 1))}: ` : ''
  return (
    <div className="flex flex-col gap-0.5 text-[12px]" data-testid="container-history">
      <span className="label">Historia kwot</span>
      {past.length > 0 && (
        <span data-testid="container-history-amounts">
          {past.map((x) => `do ${plMonth(x.until)}: ${zl(x.amount)}`).join(' · ')} · {since}
          {zl(c.amount)}
        </span>
      )}
      {linked.length > 0 && (
        <span className="text-muted" data-testid="container-history-payments">
          Ostatnie płatności: {linked.map((x) => `${dm(x.date)} ${zl(x.amount)}`).join(' · ')}
        </span>
      )}
      {past.length > 0 && (
        <button type="button" className="self-start text-[12px] text-accent hover:underline" onClick={() => clearPast(c)} title="Poprawka pomyłki, nie podwyżka: obecna kwota także we wcześniejszych miesiącach" data-testid="container-history-clear">
          Jedna kwota we wszystkich miesiącach
        </button>
      )}
    </div>
  )
}

/** A container as a card (the phone): its name and this month's amount, its kind, cycle and state, its monthly mass. */
function CargoCard({
  c,
  selected,
  price,
  dead,
  status,
  late,
  month,
  catchUp,
  onTap
}: {
  c: Container
  selected: boolean
  price?: PriceChange
  dead?: DeadContainer
  status?: CargoStatus
  late?: readonly CargoStatus[]
  month: string
  catchUp: number | null
  onTap: () => void
}) {
  return (
    <button
      className={cx('flex min-h-[64px] w-full flex-col justify-center gap-0.5 border-b border-line/70 px-3 py-2 text-left active:bg-hover', selected && 'bg-accent-soft', c.archived && 'opacity-55')}
      onClick={onTap}
      data-testid="cargo-row"
      data-name={c.name}
      data-focus={`container:${c.id}`}
    >
      <span className="flex w-full items-baseline gap-2">
        <span className="min-w-0 flex-1 truncate text-[14px] text-fg-strong">{c.name}</span>
        {price && (
          <span className="shrink-0 text-[12px] text-warn" data-testid="cargo-row-price">
            {price.to > c.amount ? 'wyższa cena' : 'niższa cena'}
          </span>
        )}
        {dead && (
          <span className="shrink-0 text-[12px] text-warn" data-testid="cargo-row-dead">
            anulowana?
          </span>
        )}
        {/* This month's amount (F9) – a loan's installment as its schedule has it (AP-11, AF-51). */}
        <span className="num shrink-0 text-[14px] text-fg">{zl(amountIn(c, month))}</span>
      </span>
      <span className="flex w-full items-baseline gap-2 text-[12px] text-muted">
        <span className="min-w-0 flex-1 truncate">
          {TYPE_LABEL[c.type as ContainerType] ?? c.type} · {cycleText(c)}
        </span>
        <StateBadge s={status} late={late} compact />
      </span>
      <span className="num text-[12px] text-dim">
        średnio {zl(monthlyWeight(c, month))}/mies.
        {catchUp != null && (
          <span className="text-warn" data-testid="cargo-row-catchup">
            {' '}
            ({zl(catchUp)})
          </span>
        )}
      </span>
    </button>
  )
}

/**
 * A fixed fee's state (F1): paid on its day, its due ahead, waiting for the bank's file, or overdue – a payment written
 * ahead pays it on its day (T398): planned.
 */
function stateText(s: CargoStatus): string {
  if (s.state === 'paid') return `zapłacone ${dm(s.payments.at(-1)?.date ?? s.due)}`
  if (s.planned) return `zaplanowane ${dm(s.planned.date)}`
  if (s.state === 'overdue') return `po terminie · ${dm(s.due)}`
  return s.importPending ? `czeka na import · ${dm(s.due)}` : `termin ${dm(s.due)}`
}

/** Overdue and no payment written ahead for it (T398): the one to say first. */
const alarming = (s: CargoStatus | undefined): boolean => s?.state === 'overdue' && !s.planned

/** The row's state: an earlier due still unpaid first (AP-10 – the oldest overdue one), then this month's. */
function StateBadge({ s, late, compact }: { s: CargoStatus | undefined; late?: readonly CargoStatus[]; compact?: boolean }) {
  const shown = late?.find(alarming) ?? (alarming(s) ? s : undefined) ?? late?.[0] ?? s
  return (
    <span
      className={cx(compact ? 'min-w-0 max-w-[60%] truncate text-right text-[12px]' : 'w-[112px] truncate text-right text-[12px]', alarming(shown) ? 'text-warn' : 'text-muted')}
      data-testid="cargo-state"
      data-state={shown?.state}
      data-due={shown?.due}
      data-carried={shown?.carried ? 'yes' : undefined}
      data-planned={shown?.planned ? shown.planned.date : undefined}
    >
      {shown ? stateText(shown) : ''}
    </span>
  )
}

/**
 * Its dues of earlier months still unpaid (AP-10, D99 pkt 3): each until a payment pays it – the bank's (linked by
 * itself), one written today when it pays this one (`payToday`), or settled outside the budget.
 */
function LateDues({ c, late }: { c: Container; late: readonly CargoStatus[] }) {
  // On the phone, a guard per due (a tap on another due is not an echo); used up only by a written payment.
  const tap = useTapOnce()
  if (!late.length) return null
  return (
    <div className="flex flex-col gap-1 border-l-2 border-warn pl-2 text-[12px]" data-testid="container-late">
      <span className="label text-warn">Zaległe</span>
      {late.map((s) => (
        <div key={s.due} className="flex flex-col gap-0.5" data-testid="container-late-due" data-state={s.state} data-due={s.due} data-planned={s.planned?.date}>
          <span className={alarming(s) ? 'text-warn' : 'text-fg-strong'}>
            {s.planned
              ? `Termin ${dm(s.due)} minął – zaplanowana płatność ${dm(s.planned.date)} (${zl(s.planned.amount)}) zamknie go w swoim dniu.`
              : s.state === 'overdue'
                ? `Po terminie – termin ${dm(s.due)} minął, płatności brak (${zl(s.amount)}).`
                : s.importPending
                  ? `Termin ${dm(s.due)} minął – czeka na plik z banku, który obejmie te dni (${zl(s.amount)}).`
                  : `Termin ${dm(s.due)} minął – płatność może jeszcze dojść (${zl(s.amount)}).`}
          </span>
          <div className="flex flex-wrap items-center gap-2">
            {s.payToday && (
              <button type="button" className="btn" onClick={() => tap(`late-paid:${c.id}:${s.due}`, () => payContainer(c, s.amount, s.due) !== null)} data-testid="container-late-paid">
                Zapłacone ({zl(s.amount)}, dziś)
              </button>
            )}
            <button
              type="button"
              className="btn btn-ghost text-[12px]"
              onClick={() => tap(`late-settle:${c.id}:${s.due}`, () => settleDue(c, s.due))}
              title="Zapłacone gotówką albo z konta poza budżetem – bez operacji tutaj; zaległość (i starsze) znika"
              data-testid="container-late-settle"
            >
              Zapłacone poza budżetem
            </button>
          </div>
        </div>
      ))}
      <span className="text-[12px] text-dim">Zaległa opłata zostaje, aż przyjdzie płatność: płatność przed dniem następnego terminu zamyka najpierw zaległą.</span>
    </div>
  )
}

/** The late due a payment today pays (`payToday` – the oldest one unpaid, T393) as „ (termin dd.mm)”; none – ''. */
function lateToday(late: readonly CargoStatus[]): string {
  const s = late.find((x) => x.payToday)
  return s ? ` (termin ${dm(s.due)})` : ''
}

/** The fee in this month (F1): its payments, its due and where it comes from; „Zapłacone” for a payment no file shows. */
function ThisMonth({ c, s, late }: { c: Container; s: CargoStatus; late: readonly CargoStatus[] }) {
  const once = useTapGuard()
  const day = s.dayFrom === 'history' ? `dzień płatności z historii: ${s.day}.` : `dzień płatności stałej opłaty: ${s.day}.`
  const today = warsawNow().date
  return (
    <div className={cx('flex flex-col gap-1 border-l-2 pl-2 text-[12px]', alarming(s) ? 'border-warn' : 'border-line-strong')} data-testid="container-month" data-state={s.state} data-planned={s.planned?.date}>
      <span className="label">W tym miesiącu</span>
      {s.state === 'paid' ? (
        <span className="text-fg-strong">
          Zapłacone: {s.payments.map((p) => `${zl(p.amount)} (${dm(p.date)})`).join(', ')}
        </span>
      ) : s.planned ? (
        // A payment written ahead (T398): it pays this due on its day – as the engine counts it, not before.
        <span className="text-fg-strong" data-testid="container-planned">
          Zaplanowana płatność: {zl(s.planned.amount)} ({dm(s.planned.date)}) – zapłaci termin {dm(s.due)} w swoim dniu.
        </span>
      ) : (
        <span className={s.state === 'overdue' ? 'text-warn' : 'text-fg-strong'}>
          {s.state === 'overdue'
            ? `Po terminie – termin ${dm(s.due)} minął, płatności brak.`
            : s.importPending
              ? `Termin ${dm(s.due)} minął – czeka na plik z banku, który obejmie te dni.`
              : today > s.due
                ? `Termin ${dm(s.due)} minął – płatność może jeszcze dojść (${zl(s.amount)}).`
                : `Termin: ${dm(s.due)} – ${zl(s.amount)}.`}
        </span>
      )}
      <span className="text-[12px] text-dim">
        {day} Płatność z importu łączy się sama (po odbiorcy); zapłaconą gotówką albo z konta bez importu zapisz tutaj.
      </span>
      {s.state !== 'paid' &&
        !s.planned &&
        // Paid today counts for this due only from its window on – earlier it is the previous due's; before this due's
        // day the oldest one still unpaid takes it first (T375, T393). One written ahead pays it already (T398).
        (s.payToday ? (
          <button type="button" className="btn self-start" onClick={() => once(() => payContainer(c, s.amount, s.due) !== null)} data-testid="container-paid">
            Zapłacone ({zl(s.amount)}, dziś)
          </button>
        ) : (
          <span className="text-[12px] text-dim" data-testid="container-paid-from">
            {today < s.from
              ? `„Zapłacone” od ${dm(s.from)} – płatność wcześniejsza należy do poprzedniego terminu.`
              : `Płatność dziś zamknie najpierw zaległą opłatę${lateToday(late)}.`}
          </span>
        ))}
    </div>
  )
}

/** Payments of the counterparty typed by hand or imported before the container: link them in one click. */
function LinkPayments({ c }: { c: Container }) {
  const tap = useTapOnce()
  // Counted when the operations, the payee or the budget's start change – never at every render (W6).
  const transactions = useRecordList('transactions')
  const start = useData((s) => s.fi?.settings.budget.start ?? null)
  // The containers' ids only (B58: a payment of a deleted one is free to link) – not their every edit.
  const ids = useRecordList('containers')
    .map((x) => x.id)
    .join('\u0001')
  const n = useMemo(() => paymentsToLink(c.counterparty, transactions, start, new Set(ids.split('\u0001'))), [c.counterparty, transactions, start, ids])
  if (!n) return null
  return (
    <button type="button" className="self-start text-[12px] text-accent hover:underline" onClick={() => tap(`container-link:${c.id}`, () => linkPayments(c.id, c.counterparty))} data-testid="container-link">
      Połącz płatności „{c.counterparty}” z tą stałą opłatą ({n})
    </button>
  )
}

function LoadLine({ fleet }: { fleet: FleetState }) {
  const c = fleet.cargo
  return (
    <Panel title="Limit stałych kosztów" hint={glossaryOf('Stałe koszty')} testId="cargo-load-line">
      <div className="flex flex-col gap-1.5 text-[12px]">
        <div className="flex items-baseline gap-2">
          <span className="text-muted">Udział stałych kosztów</span>
          <span className={cx('num text-[18px]', c.over ? 'text-down' : 'text-fg-strong')} data-testid="cargo-mass">
            {fmtPct(c.pct)}
          </span>
          <span className="text-[12px] text-dim">
            pensji · limit {c.limitPct}% · {zl(c.monthly)} miesięcznie
          </span>
        </div>
        <Meter value={c.pct ?? 0} max={100} mark={c.limitPct / 100} />
        {c.pct == null && <p className="text-[12px] text-dim">Bez pensji w planie miesiąca nie ma z czym porównać.</p>}
        {c.over && <p className="text-[12px] text-down">Stałe koszty ponad limitem – pochłaniają za dużo pensji.</p>}
        <p className="text-[12px] text-dim">Opłaty okresowe liczą się miesięczną częścią (np. OC 1 240 zł rocznie ≈ 103,33 zł miesięcznie).</p>
      </div>
    </Panel>
  )
}

function Tanks({ fleet, containers, lateOf }: { fleet: FleetState; containers: Container[]; lateOf: ReadonlyMap<string, readonly CargoStatus[]> }) {
  const tap = useTapOnce()
  const readOnly = useFolderLocked()
  const compact = useContext(CompactContext)
  const initialTanks = useData((s) => s.fi?.settings.budget.initial?.tanks)
  const startMonth = fleet.start ? fleet.start.slice(0, 7) : null
  return (
    <Panel title="Odkładki" hint={glossaryOf('Odkładka')} testId="cargo-tanks">
      {!fleet.tanks.length ? (
        <Empty>Brak opłat okresowych – dodaj stałą opłatę z cyklem dłuższym niż miesiąc (np. OC co rok).</Empty>
      ) : (
        <div className="flex flex-col gap-2 text-[12px]">
          {fleet.tanks.map((t) => {
            const c = containers.find((x) => x.id === t.containerId)
            const pos = c ? cyclePosition(c, fleet.month) : null
            // The plan with this month's installment (the engine takes it on the 1st); a cycle paid already has no gap (B6).
            const expected = c && pos && !t.paidDue ? sum(sinkingSchedule(amountIn(c, fleet.month), pos.length).slice(0, pos.index + 1)) : null
            const short = expected != null ? expected - t.amount : 0
            const months = monthsBetween(fleet.month, t.dueMonth)
            const posStart = c && startMonth && (!c.from || c.from <= startMonth) ? cyclePosition(c, startMonth) : null
            const preStart = c && posStart && posStart.index > 0 ? sum(sinkingSchedule(amountIn(c, startMonth!), posStart.length).slice(0, posStart.index)) : 0
            const canFill = !readOnly && short > 0 && preStart > (initialTanks?.[t.containerId] ?? 0)
            return (
              <div key={t.containerId} className="flex flex-col gap-0.5" data-testid="cargo-tank" data-name={t.name}>
                <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                  <span className="min-w-0 flex-1 truncate">{t.name}</span>
                  <span className="order-last basis-full text-[12px] text-dim">
                    termin {monthLabel(t.dueMonth)}
                    {months > 0 ? ` (za ${months} mies.)` : ' (w tym miesiącu)'}
                  </span>
                  <span className="num">
                    {zl(t.amount)} / {zl(t.due)}
                  </span>
                </div>
                <Meter value={t.amount} max={t.due} />
                {t.paidDue && (
                  <span className="text-[12px] text-dim" data-testid="cargo-tank-paid">
                    Opłata za {monthLabel(t.paidDue)} zapłacona – odkładka zbiera na następny termin.
                  </span>
                )}
                {/* An earlier cycle still unpaid (LA sp. 6): its money waits in the tank – the next cycle catches up after it. */}
                {lateOf.get(t.containerId)?.map((s) => (
                  <span key={s.due} className="text-[12px] text-warn" data-testid="cargo-tank-late">
                    Opłata za {monthLabel(s.due.slice(0, 7))} niezapłacona (termin {dm(s.due)}) – odkładka trzyma na nią pieniądze; na następny termin dozbiera po jej zapłacie.
                  </span>
                ))}
                {short > 0 && (
                  <div className="flex flex-wrap items-center gap-2 text-[12px]">
                    <span className="text-warn" data-testid="cargo-tank-catchup">
                      Za planem o {zl(short)} – kolejne raty będą większe
                      {c ? ` (rata wyrównawcza ${zl(sinkingInstallment(c, months > 0 ? addMonths(fleet.month, 1) : fleet.month, t.amount))}/mies. zamiast nominalnej ${zl(monthlyShare(c))}/mies.)` : ''}.
                    </span>
                    {canFill && (
                      <button
                        type="button"
                        className="text-accent hover:underline"
                        onClick={() => tap(`tank-fill:${t.containerId}`, () => setInitialTank(t.containerId, t.name, preStart))}
                        title="Przeznacz część obecnego bufora na stan początkowy tej odkładki (za miesiące cyklu przed startem budżetu)"
                        data-testid="cargo-tank-fill"
                      >
                        Wyrównaj ze startu ({zl(preStart)} z bufora)
                      </button>
                    )}
                  </div>
                )}
              </div>
            )
          })}
          <p className="text-[12px] text-dim">Opłata płacona ze stałej opłaty (w Operacjach „Stałe koszty”) idzie z odkładki; brak – z budżetu (Ostrzeżenie).</p>
        </div>
      )}
    </Panel>
  )
}

