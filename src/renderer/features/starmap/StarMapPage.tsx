/**
 * Mapa gwiezdna (spec, „Ekrany”; E5, D72): the goals as star systems – those of the chosen ICTTJ scenario (read only:
 * name and amount from ICTTJ) and the own ones – on one priority list (drag, or the arrows), each with its money
 * against its target, its month and the ETA at the pace of the last months.
 */
import { useContext, useEffect, useMemo, useRef, useState } from 'react'
import { glossaryOf } from '@shared/glossary'
import { addMonths, monthsBetween } from '@shared/calc/dates'
import { goalInstallment, ratedIn } from '@shared/calc/fleet'
import { byPriority, goalEtas, goalLate, goalPace, overTarget } from '@shared/calc/goals'
import { chosenForecast } from '@shared/ictj'
import type { Goal } from '@shared/schema'
import { useData, useEntryNewer, useFolderLocked } from '../../store/data'
import { NewerNote } from '../../components/NewerNote'
import { useDraft } from '../../store/drafts'
import { pendingPairsNow, useFleet } from '../../store/fleet'
import { useIctj } from '../../store/ictj'
import { useRecordList } from '../../store/records'
import { navigate, toast } from '../../store/ui'
import { EnterHint } from '../../components/EnterHint'
import { AmountField, MonthField, plnText } from '../../components/fields'
import { Meter } from '../../components/meters'
import { IconPlus } from '../../components/icons'
import { revealField } from '../../lib/reveal'
import { Columns } from '../../components/layout'
import { Badge, Empty, NameInput, Panel, Toggle, cx } from '../../components/ui'
import { Modal } from '../../components/Modal'
import { CompactContext } from '../../components/compact'
import { useEnterSave } from '../../lib/enterSave'
import { useTapGuard, useTapOnce } from '../../lib/useTapGuard'
import { countLabel, monthGenLabel, monthLabel } from '../../lib/format'
import { addGoal, archiveGoal, moveGoal, moveGoalMoney, patchGoal, setGoalRate, takeBackGoal, type GoalMoneyTarget } from './actions'
import { HistoryButton } from '../history/HistoryDialog'
import { useFocusRecord } from '../../components/focus'

const zl = (g: number) => `${plnText(g)} zł`

export function StarMapPage() {
  // The phone (iD): cards without dragging (the order by ↑ ↓), the new goal and the money's move in sheets.
  const compact = useContext(CompactContext)
  const tap = useTapOnce()
  const fleet = useFleet()
  const goalsAll = useRecordList('goals')
  const readOnly = useFolderLocked()
  // Opened from the palette (F19): the goal marked on the map.
  useFocusRecord('goal')
  const goalEntries = useData((s) => s.records.goals)
  const snap = useIctj((s) => s.snap)
  const forecastId = useData((s) => s.fi?.settings.ictj.forecastId ?? null)
  const active = useMemo(() => byPriority(goalsAll.filter((g) => !g.archived)), [goalsAll])
  const archived = useMemo(() => byPriority(goalsAll.filter((g) => g.archived)), [goalsAll])
  const amounts = useMemo(() => new Map((fleet?.goals ?? []).map((g) => [g.id, g.amount])), [fleet])
  // The payouts of the pool Cele apart (N42): they fill the ICTTJ goals first, whatever the list's order. Once per fleet
  // (W38): the pace walks the engine's log – the month's total from the same walk.
  const dockings = useRecordList('dockings')
  // A pair of the pool Cele not docked yet too (AP-12): the engine puts it in the goals by the pool already. The pairs are
  // the engine's input – a new fleet when they change.
  const poolTx = useMemo(() => {
    const pairs = [...pendingPairsNow()].filter(([, p]) => p.pool === 'goals').map(([id]) => id)
    return new Set([...dockings.filter((d) => d.pool === 'goals').map((d) => d.transactionId), ...pairs])
  }, [dockings, fleet])
  const pace = useMemo(() => (fleet ? goalPace(fleet.log, fleet.started ? fleet.start : null, fleet.month, poolTx) : null), [fleet, poolTx])
  const monthly = pace?.total ?? null
  const etas = useMemo(
    () => (fleet ? goalEtas(active.map((g) => ({ id: g.id, amount: amounts.get(g.id) ?? 0, target: g.target, ictj: g.source === 'ictj' })), pace, fleet.month) : {}),
    [fleet, active, amounts, pace]
  )
  const [dragged, setDragged] = useState<string | null>(null)
  // The form of a new goal sits behind „+ Cel” (UX-75); its draft stays (`NewGoal`).
  const [formOpen, setFormOpen, closeForm] = useDraft<boolean>('starmap:newGoal:open', () => false)
  // The goal whose money is being moved (C2, B30): archiving it, or an archived one.
  const [moving, setMoving] = useState<{ goal: Goal; archive: boolean } | null>(null)
  const archiveOrAsk = (g: Goal) => ((amounts.get(g.id) ?? 0) > 0 ? setMoving({ goal: g, archive: true }) : archiveGoal(g, true))
  // The next goal to fund (D73, D117): the first goal not reached yet – where the next inflow for the goals goes.
  const open = (g: Goal) => g.target > 0 && (amounts.get(g.id) ?? 0) < g.target
  const dol = active.find(open)?.id ?? null
  // A payout of the pool Cele fills the ICTTJ goals first (N42, D72): its own mark when it goes elsewhere.
  const dolPool = (active.find((g) => g.source === 'ictj' && open(g)) ?? active.find(open))?.id ?? null
  if (!fleet) return <Empty>Wczytywanie…</Empty>
  const forecast = snap.status === 'ok' ? chosenForecast(snap.forecasts, forecastId) : null
  // All the money in goals, the archived ones' too (it is still there – C1).
  const total = goalsAll.reduce((n, g) => n + (amounts.get(g.id) ?? 0), 0)
  // The archived ones' part said apart (N22): the bridge's sum and this one are the same layer.
  const inArchived = archived.reduce((n, g) => n + (amounts.get(g.id) ?? 0), 0)

  return (
    // The phone (6a, T766): the screen scrolls with the window – its large title leaves with it.
    <div className={cx('flex flex-col', compact ? 'min-h-full' : 'h-full min-h-0')} data-testid="page-starmap">
      <div className={cx('shrink-0 pb-4 text-[13px] text-muted', compact ? '-mt-3 px-4' : 'px-8')}>
        w celach <span className="num font-semibold text-fg-strong" data-testid="starmap-total">{zl(total)}</span>
        {inArchived > 0 && <span className="text-dim"> (w tym zarchiwizowane {zl(inArchived)})</span>}
        {/* ICTTJ payouts not docked yet (AP-12, MG sp. 1): in the goals by their pool already – said apart. */}
        {fleet.toDock.goals > 0 && (
          <span className="text-dim" title="Wypłaty z ICTTJ sparowane z bankiem, a jeszcze niepodzielone – liczone według puli wpisu; „Podziel” na Pulpicie potwierdza podział albo go zmienia" data-testid="starmap-to-dock">
            {' '}
            (w tym do podziału {zl(fleet.toDock.goals)})
          </span>
        )}
      </div>
      <div className={compact ? undefined : 'min-h-0 flex-1 overflow-auto'}>
        <Columns id="starmap" tracks={['minmax(460px,2fr)', 'minmax(280px,1fr)']} className="grid min-h-full items-start">
          <div className="flex min-w-0 flex-col">
            <Panel
              title="Kolejność wypełniania"
              hint={glossaryOf('Cele')}
              testId="starmap-goals"
              actions={
                <button
                  className="btn"
                  aria-expanded={formOpen}
                  disabled={readOnly}
                  onClick={() => {
                    if (formOpen) return closeForm()
                    setFormOpen(true)
                    revealField('starmap-new-name')
                  }}
                  title="Nowy własny cel"
                  data-testid="starmap-new-open"
                >
                  <IconPlus size={12} /> Cel
                </button>
              }
            >
              {!active.length ? (
                <Empty>Brak celów – dodaj własny albo wybierz scenariusz prognozy ICTTJ (Ustawienia → ICTTJ).</Empty>
              ) : (
                <div className="flex flex-col text-[12px]">
                  {active.map((g, i) => (
                    <GoalRow
                      key={g.id}
                      goal={g}
                      index={i}
                      count={active.length}
                      amount={amounts.get(g.id) ?? 0}
                      eta={etas[g.id] ?? null}
                      pace={monthly}
                      readOnly={readOnly}
                      dragging={dragged === g.id}
                      onDragStart={() => setDragged(g.id)}
                      onDragEnd={() => setDragged(null)}
                      onDrop={() => {
                        if (dragged) moveGoal(dragged, g.id)
                        setDragged(null)
                      }}
                      scenario={g.source === 'ictj' && forecast && forecast.id === g.ictj?.forecastId ? forecast.name : null}
                      dol={g.id === dol}
                      dolPool={g.id === dolPool && dolPool !== dol}
                      month={fleet.month}
                      onMoveMoney={() => setMoving({ goal: g, archive: false })}
                      onArchive={() => archiveOrAsk(g)}
                    />
                  ))}
                  {!compact && (
                    <div
                      className={cx('h-[18px]', dragged && 'border-t border-dashed border-accent/60')}
                      onDragOver={(e) => dragged && e.preventDefault()}
                      onDrop={() => {
                        if (dragged) moveGoal(dragged, null)
                        setDragged(null)
                      }}
                    />
                  )}
                  <p className="text-[12px] text-dim">
                    Nadwyżka ponad pełny fundusz wypełnia cele w tej kolejności{compact ? ' (kolejność zmieniasz strzałkami ↑ ↓ przy celu)' : ''}. Wypłata z puli Cele w ICTTJ idzie najpierw do celów z prognozy ICTTJ, potem do
                    własnych.
                  </p>
                </div>
              )}
            </Panel>
            {archived.length > 0 && (
              <Panel title={`Zarchiwizowane (${archived.length})`} name="Zarchiwizowane" testId="starmap-archived">
                <div className="flex flex-col text-[12px]">
                  {archived.map((g) => (
                    <div key={g.id} className={cx('flex items-baseline gap-2 border-b border-line/60 py-1 last:border-b-0', compact && 'flex-wrap items-center gap-y-0')} data-testid="starmap-archived-row" data-focus={`goal:${g.id}`}>
                      <span className="min-w-0 flex-1 truncate">{g.name}</span>
                      {g.source === 'ictj' ? <span className="text-[12px] text-dim">poza wybranym scenariuszem ICTTJ</span> : null}
                      <span className="num text-muted">{zl(amounts.get(g.id) ?? 0)}</span>
                      {(amounts.get(g.id) ?? 0) > 0 && !readOnly && !goalEntries[g.id]?.readOnly && (
                        <button className="text-[12px] text-accent hover:underline" onClick={() => setMoving({ goal: g, archive: false })} data-testid="starmap-archived-move">
                          przenieś środki
                        </button>
                      )}
                      {g.source === 'own' && !readOnly && !goalEntries[g.id]?.readOnly && (
                        <button className="text-[12px] text-accent hover:underline" onClick={() => tap(`goal-restore:${g.id}`, () => archiveGoal(g, false))}>
                          przywróć
                        </button>
                      )}
                    </div>
                  ))}
                  <p className="pt-1 text-[12px] text-dim">
                    Środki zarchiwizowanego celu zostają w nim, dopóki ich nie przeniesiesz (wydatek z tego celu też je zużywa); nowe wpływy z XTB już do niego nie
                    trafiają.
                  </p>
                </div>
              </Panel>
            )}
          </div>
          <div className="flex min-w-0 flex-col">
            {formOpen && <NewGoal readOnly={readOnly} onDone={closeForm} />}
            <Panel title="Tempo" testId="starmap-pace">
              <div className="flex flex-col gap-1 text-[12px]">
                <span className="num text-[16px] text-fg-strong" data-testid="starmap-monthly">
                  {monthly != null ? `${zl(monthly)} / mies.` : '—'}
                </span>
                <span className="text-[12px] text-muted">
                  {monthly != null
                    ? 'Średnio do celów w ostatnich pełnych miesiącach budżetu (do 6). ETA zakłada to samo tempo.'
                    : 'Za mało historii: ETA pojawi się po pierwszym pełnym miesiącu budżetu.'}
                </span>
              </div>
            </Panel>
            <Panel title="Prognoza ICTTJ">
              <div className="flex flex-col gap-1 text-[12px]">
                {snap.status !== 'ok' && compact ? (
                  // The phone not reading ICTTJ's folder (1.24.0, IP15): the goals of the scenario come in the records; the folder
                  // is chosen in „Telefon” (the shell takes this route there).
                  <button className="self-start text-left text-muted" onClick={() => navigate({ page: 'settings', tab: 'ictj' })} data-testid="starmap-ictj-phone">
                    Telefon nie czyta folderu ICTTJ – cele z prognozy (jeśli są) widać na liście. Folder wybierzesz w Telefon → Folder ICT Trade Journal ›
                  </button>
                ) : snap.status !== 'ok' ? (
                  <button className="self-start text-left text-muted hover:text-fg-strong" onClick={() => navigate({ page: 'settings', tab: 'ictj' })}>
                    {snap.status === 'off' ? 'Folder ICTTJ niewybrany – Ustawienia → ICTTJ ›' : `ICTTJ: ${snap.message ?? 'niedostępny'} ›`}
                  </button>
                ) : forecast ? (
                  <>
                    <span className="text-fg-strong" data-testid="starmap-scenario">
                      {forecast.name}
                    </span>
                    <span className="text-[12px] text-muted">
                      {countLabel(forecast.goals.filter((g) => g.enabled).length, 'cel', 'cele', 'celów')}; nazwy i kwoty zmieniasz w ICTTJ.{forecast.currency !== 'PLN' ? ` Scenariusz w ${forecast.currency} – cele bez kwoty w PLN.` : ''}
                    </span>
                  </>
                ) : (
                  <span className="text-muted">Brak scenariusza prognozy w ICTTJ.</span>
                )}
              </div>
            </Panel>
          </div>
        </Columns>
      </div>
      {moving && (
        <GoalMoneyDialog
          goal={moving.goal}
          amount={amounts.get(moving.goal.id) ?? 0}
          archive={moving.archive}
          others={active.filter((g) => g.id !== moving.goal.id)}
          amounts={amounts}
          onClose={() => setMoving(null)}
        />
      )}
    </div>
  )
}

/**
 * Where a goal's money goes (C2, B30): archiving a goal with money asks – to the shields, to another goal, or it stays
 * (then „przenieś środki” on the archived list later); an archived goal's money moved the same way. Into a goal full
 * already, or above what it lacks – a warning (AP-3), never a refusal.
 */
function GoalMoneyDialog({
  goal,
  amount,
  archive,
  others,
  amounts,
  onClose
}: {
  goal: Goal
  amount: number
  archive: boolean
  others: readonly Goal[]
  amounts: ReadonlyMap<string, number>
  onClose: () => void
}) {
  const compact = useContext(CompactContext)
  // Money moves once whatever the taps.
  const once = useTapGuard()
  const [to, setTo] = useState<'shields' | 'goal' | 'stay'>('shields')
  const [goalTo, setGoalTo] = useState(others[0]?.id ?? '')
  const [moveAmount, setMoveAmount] = useState<number | null>(amount)
  const target: GoalMoneyTarget | null = to === 'stay' ? null : to === 'goal' ? goalTo || null : 'shields'
  const chosenAmount = moveAmount ?? 0
  const dest = to === 'goal' ? (others.find((g) => g.id === goalTo) ?? null) : null
  const destHas = dest ? (amounts.get(dest.id) ?? 0) : 0
  const over = dest && chosenAmount > 0 ? overTarget({ amount: destHas, target: dest.target }, chosenAmount) : null
  const confirm = () =>
    once(() => {
      // A refused form is not an echo to swallow the next tap: `false` leaves the guard unused.
      if (to === 'goal' && !goalTo) return refuse('Wybierz cel.')
      if (to !== 'stay' && (chosenAmount <= 0 || chosenAmount > amount)) return refuse(`Podaj kwotę od 0,01 zł do ${zl(amount)}.`)
      if (archive) archiveGoal(goal, true, target ? { to: target, amount: chosenAmount } : null)
      else if (target) moveGoalMoney(goal, target, chosenAmount)
      onClose()
    })
  return (
    <Modal
      title={archive ? `Archiwizacja celu „${goal.name}”` : `Środki celu „${goal.name}”`}
      width={440}
      onClose={onClose}
      testId="starmap-money"
      footer={
        <>
          <span className="flex-1" />
          <button className="btn" onClick={onClose}>
            Anuluj
          </button>
          <button className="btn btn-accent" disabled={(!archive && to === 'stay') || (to !== 'stay' && (chosenAmount <= 0 || chosenAmount > amount))} onClick={confirm} data-testid="starmap-money-ok">
            {archive ? 'Zarchiwizuj' : 'Przenieś'}
          </button>
        </>
      }
    >
      <div className="flex flex-col gap-2 text-[12px]">
        <p>
          W celu jest <span className="num text-fg-strong">{zl(amount)}</span>.{archive ? ' Od dziś nie trafią do niego nowe pieniądze. Co z tymi, które są?' : ' Dokąd i ile przenieść?'}
        </p>
        {to !== 'stay' && (
          <label className={cx('flex items-center gap-2', compact && 'flex-wrap')}>
            <span className="text-muted">Kwota do przeniesienia</span>
            <AmountField className="w-[120px]" value={moveAmount} onChange={setMoveAmount} aria-label="Kwota do przeniesienia" data-testid="starmap-money-amount" />
            <span className="text-muted">zł</span>
            {chosenAmount !== amount && (
              <button type="button" className="text-[12px] text-accent hover:underline" onClick={() => setMoveAmount(amount)} data-testid="starmap-money-full">
                całość ({zl(amount)})
              </button>
            )}
          </label>
        )}
        {/* The button is off for this amount: said why (AP-15, MG.8), not left grey. */}
        {to !== 'stay' && (chosenAmount <= 0 || chosenAmount > amount) && (
          <p className="text-[12px] text-warn" data-testid="starmap-money-error">
            Podaj kwotę od 0,01 zł do {zl(amount)}.
          </p>
        )}
        <label className="flex items-center gap-2">
          <input type="radio" checked={to === 'shields'} onChange={() => setTo('shields')} data-testid="starmap-money-shields" />
          do bufora płynności
        </label>
        <label className="flex items-center gap-2">
          <input type="radio" checked={to === 'goal'} disabled={!others.length} onChange={() => setTo('goal')} data-testid="starmap-money-goal" />
          do celu
          <select className="input min-w-0 flex-1" value={goalTo} disabled={to !== 'goal'} onChange={(e) => setGoalTo(e.currentTarget.value)} aria-label="Cel">
            {others.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
          </select>
        </label>
        {dest && over && (
          <p className="border-l-2 border-warn pl-2 text-muted" data-testid="starmap-money-over">
            {over.lacks === 0
              ? `Cel „${dest.name}” jest już pełny (${zl(destHas)} z ${zl(dest.target)}): wszystko, co przeniesiesz, będzie ponad jego kwotę, a nowe wpływy z XTB go ominą.`
              : `Celowi „${dest.name}” brakuje ${zl(over.lacks)} – reszta (${zl(over.over)}) będzie ponad jego kwotę.`}
            {over.lacks > 0 && (
              <button type="button" className="ml-1.5 text-accent hover:underline" onClick={() => setMoveAmount(over.lacks)} data-testid="starmap-money-lacks">
                tylko brakujące ({zl(over.lacks)})
              </button>
            )}
          </p>
        )}
        {archive && (
          <label className="flex items-center gap-2">
            <input type="radio" checked={to === 'stay'} onChange={() => setTo('stay')} data-testid="starmap-money-stay" />
            zostaw w celu (przeniesiesz później albo wydasz z tego celu)
          </label>
        )}
      </div>
    </Modal>
  )
}

function GoalRow({
  goal: g,
  index,
  count,
  amount,
  eta,
  pace,
  readOnly: folderLocked,
  dragging,
  onDragStart,
  onDragEnd,
  onDrop,
  scenario,
  dol,
  dolPool,
  month,
  onMoveMoney,
  onArchive
}: {
  goal: Goal
  index: number
  count: number
  amount: number
  eta: string | null
  pace: number | null
  readOnly: boolean
  dragging: boolean
  onDragStart: () => void
  onDragEnd: () => void
  onDrop: () => void
  scenario: string | null
  dol: boolean
  dolPool: boolean
  month: string
  onMoveMoney: () => void
  onArchive: () => void
}) {
  // Written by a newer version of the app (B67): looked at, not changed here.
  const newer = useEntryNewer('goals', g.id)
  const readOnly = folderLocked || newer
  // The phone: no dragging (the finger scrolls), the order by the arrows; the badges under the name.
  const compact = useContext(CompactContext)
  const indent = compact ? 'pl-[30px]' : 'pl-[26px]'
  const ictj = g.source === 'ictj'
  const noTarget = g.target <= 0
  const reached = !noTarget && amount >= g.target
  // Past its deadline only while not reached (B87); the accent, never the red of money (T74).
  const late = goalLate({ amount, target: g.target, deadline: g.deadline }, eta, pace, month)
  // An ICTTJ goal without a price (N46): ICTTJ's rule – everything of the pool Cele in its month.
  const allIn = ictj && g.ictj != null && g.ictj.amount == null
  const badges = (
    <>
      {ictj && (
        <Badge tone="accent" title={scenario ? `Cel scenariusza „${scenario}” w ICTTJ (tylko do odczytu)` : 'Cel z prognozy ICTTJ (tylko do odczytu)'}>
          ICTTJ
        </Badge>
      )}
      {dol && (
        <Badge title="Następny cel do zasilenia – tu trafi następny wpływ z XTB do celów" data-testid="starmap-dol">
          Następny cel do zasilenia
        </Badge>
      )}
      {dolPool && (
        <Badge title="Następna wypłata z puli Cele w ICTTJ trafi najpierw tutaj – do pierwszego niepełnego celu z prognozy ICTTJ" data-testid="starmap-dol-pool">
          Następny w puli Cele
        </Badge>
      )}
    </>
  )
  return (
    <div
      className={cx('flex flex-col gap-1 border-b border-line/60 px-1 py-1.5 last:border-b-0', dragging && 'opacity-40')}
      draggable={!readOnly && !compact}
      onDragStart={(e) => {
        e.dataTransfer.effectAllowed = 'move'
        onDragStart()
      }}
      onDragEnd={onDragEnd}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault()
        onDrop()
      }}
      data-testid="starmap-goal"
      data-name={g.name}
      data-focus={`goal:${g.id}`}
    >
      <div className="flex items-center gap-2">
        <span className={cx('num text-[12px] text-dim', compact ? 'w-[22px] text-[12px]' : 'w-[18px] cursor-grab')} title={compact ? undefined : 'Przeciągnij, żeby zmienić kolejność'}>
          {index + 1}
        </span>
        {ictj || readOnly ? (
          <span className="min-w-0 flex-1 truncate text-fg-strong">{g.name}</span>
        ) : (
          <NameInput className="min-w-0 flex-1" value={g.name} maxLength={80} emptyMessage="Cel musi mieć nazwę." onChange={(name) => patchGoal(g.id, { name })} aria-label="Nazwa celu" />
        )}
        {!compact && badges}
        <span className="flex gap-0.5">
          <button className={cx('btn btn-ghost px-1 text-[12px]', compact && 'border-line-strong text-[18px]')} disabled={readOnly || index === 0} onClick={() => moveUp(g.id)} title="Wyżej" aria-label="Wyżej" data-testid="starmap-up">
            {compact ? '↑' : '▲'}
          </button>
          <button className={cx('btn btn-ghost px-1 text-[12px]', compact && 'border-line-strong text-[18px]')} disabled={readOnly || index === count - 1} onClick={() => moveDown(g.id)} title="Niżej" aria-label="Niżej" data-testid="starmap-down">
            {compact ? '↓' : '▼'}
          </button>
        </span>
      </div>
      {compact && (ictj || dol || dolPool) && <div className={cx('flex flex-wrap items-center gap-1', indent)}>{badges}</div>}
      <div className={cx('flex flex-wrap items-center gap-x-2 gap-y-1', indent)}>
        <span className="num whitespace-nowrap text-fg-strong" data-testid="starmap-amount">
          {zl(amount)}
        </span>
        <span className="text-dim">/</span>
        {ictj || readOnly ? (
          <span className="num whitespace-nowrap text-muted" title={allIn ? 'Cel bez kwoty w ICTTJ: bierze wszystkie wypłaty z puli Cele w swoim miesiącu' : undefined} data-testid="starmap-no-target">
            {noTarget
              ? allIn
                ? `bez kwoty – pula Cele${g.deadline ? ` w ${monthLabel(g.deadline)}` : ''}`
                : g.ictj?.currency && g.ictj.currency !== 'PLN'
                  ? `${plnText(g.ictj.amount ?? 0)} ${g.ictj.currency} – bez kwoty w PLN`
                  : 'bez kwoty'
              : zl(g.target)}
          </span>
        ) : (
          <AmountField
            className="w-[110px]"
            value={g.target}
            // A goal needs its amount (N48): 0 would drop it from the docking without a word – archive it instead.
            onChange={(v) => (v != null && v > 0 ? patchGoal(g.id, { target: v }) : toast('Podaj kwotę celu – cel bez kwoty nie dostaje wpływów z XTB (zarchiwizuj go, jeśli już niepotrzebny).', 'error'))}
            aria-label="Kwota celu"
            data-testid="starmap-target"
          />
        )}
        <span className="flex-1" />
        <span
          className={cx('whitespace-nowrap text-[12px]', late ? 'text-warn' : 'text-muted')}
          data-testid="starmap-eta"
          data-late={late || undefined}
          title={late ? (eta || pace ? 'Przy obecnym tempie cel będzie po terminie' : 'Termin minął, a cel nie jest pełny') : undefined}
        >
          {noTarget
            ? ''
            : reached
              ? 'osiągnięty'
              : eta
                ? `ETA ${monthLabel(eta)}${late ? ' – po terminie' : ''}`
                : pace
                  ? `ponad 50 lat${late ? ' – po terminie' : ''}`
                  : late
                    ? 'po terminie'
                    : 'ETA —'}
        </span>
        {!ictj && !readOnly ? (
          // A month typed whole, saved on leaving the field (W2): never a save per key.
          <DeadlineField value={g.deadline} onChange={(deadline) => patchGoal(g.id, { deadline })} />
        ) : (
          g.deadline && <span className="whitespace-nowrap text-[12px] text-dim">termin {monthLabel(g.deadline)}</span>
        )}
        {amount > 0 && !readOnly && (
          <button className="btn btn-ghost px-1.5 text-[12px]" onClick={onMoveMoney} title="Przenieś część lub całość środków celu bez archiwizacji" data-testid="goal-move-funds">
            przenieś środki
          </button>
        )}
        {!ictj && !readOnly && (
          <button className="btn btn-ghost px-1.5 text-[12px]" onClick={onArchive} title="Zarchiwizuj cel" data-testid="starmap-archive">
            archiwizuj
          </button>
        )}
        <HistoryButton kind="goals" id={g.id} current={g} variant="icon" />
      </div>
      <div className={indent}>
        <Meter value={amount} max={noTarget ? null : g.target} />
        {g.deadline && !noTarget && !reached && <GoalCourse goal={g} amount={amount} pace={pace} month={month} readOnly={readOnly} />}
        <NewerNote show={newer} />
      </div>
    </div>
  )
}

/**
 * An own goal's deadline as the app writes a month everywhere else – „czerwiec 2027”, not „2027-06” (the form's „RRRR-MM”
 * is for typing only): a button until it is clicked, then the `MonthField` (typed whole, saved on leaving the field – W2).
 */
function DeadlineField({ value, onChange }: { value: string | null; onChange: (month: string | null) => void }) {
  const [editing, setEditing] = useState(false)
  const box = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    if (editing) box.current?.querySelector('input')?.focus()
  }, [editing])
  if (!editing)
    return (
      <button type="button" className="input w-[130px] truncate text-left" onClick={() => setEditing(true)} title="Zmień termin celu (miesiąc, np. 06.2027)" aria-label="Termin celu" data-testid="starmap-deadline">
        {value ? monthLabel(value) : <span className="text-dim">termin</span>}
      </button>
    )
  return (
    <span ref={box} onBlur={(e) => !e.currentTarget.contains(e.relatedTarget as Node | null) && setEditing(false)}>
      <MonthField className="w-[130px]" value={value} allowEmpty onChange={onChange} placeholder="RRRR-MM" aria-label="Termin celu" data-testid="starmap-deadline-edit" />
    </span>
  )
}

/**
 * The rate a goal with a deadline needs (F15, D87): what it lacks over the months to its deadline from next month's
 * salary on, beside its pace; „rata z pensji” takes it from each salary after the tanks – only while the shields and the
 * hull are full at the month's turn (D13: they first).
 */
function GoalCourse({ goal: g, amount, pace, month, readOnly }: { goal: Goal; amount: number; pace: number | null; month: string; readOnly: boolean }) {
  const tap = useTapOnce()
  const next = addMonths(month, 1)
  const deadline = g.deadline!
  const need = g.target - amount
  const rated = ratedIn(g.rates, next)
  const months = monthsBetween(next, deadline) + 1
  const rate = goalInstallment(need, next, deadline)
  const short = pace != null && rate > pace
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 pt-0.5 text-[12px]" data-testid="starmap-need">
      {deadline < next ? (
        <span className="text-muted">
          {deadline < month ? 'termin minął' : 'termin w tym miesiącu'} – brakuje {zl(need)}
        </span>
      ) : (
        <span className={cx(short ? 'text-warn' : 'text-muted')} title={`${zl(need)} do ${monthGenLabel(deadline)} – ${countLabel(months, 'pensja', 'pensje', 'pensji')} od ${monthGenLabel(next)}`}>
          wymagana rata: {zl(rate)}/mies. do {deadline.slice(5, 7)}.{deadline.slice(0, 4)}
          {pace != null ? ` · tempo ${zl(pace)}/mies.` : ''}
        </span>
      )}
      {deadline >= next && (
        <Toggle
          checked={rated}
          disabled={readOnly}
          onChange={(on) => tap(`goal-rate:${g.id}`, () => setGoalRate(g.id, on))}
          label={<span title="Rata z każdej pensji po odkładkach – tylko gdy bufor i fundusz są pełne na przełomie miesiąca">rata z pensji</span>}
          data-testid="starmap-rate"
        />
      )}
    </div>
  )
}

/** A refused form: the error toast, and `false` so a tap guard is not used up by it. */
const refuse = (text: string): false => {
  toast(text, 'error')
  return false
}

/** The arrows: one place up or down the list. */
function moveUp(id: string): void {
  const list = orderedIds()
  const i = list.indexOf(id)
  if (i > 0) moveGoal(id, list[i - 1]!)
}

function moveDown(id: string): void {
  const list = orderedIds()
  const i = list.indexOf(id)
  if (i < 0 || i >= list.length - 1) return
  moveGoal(id, list[i + 2] ?? null)
}

function orderedIds(): string[] {
  const goals = Object.values(useData.getState().records.goals)
    .map((e) => e.record)
    .filter((g) => !g.archived)
  return byPriority(goals).map((g) => g.id)
}

function NewGoal({ readOnly, onDone }: { readOnly: boolean; onDone: () => void }) {
  // Kept while another screen is looked at (N36).
  const [g, setG, clearG] = useDraft<{ name: string; target: number | null; deadline: string }>('starmap:newGoal', () => ({ name: '', target: null, deadline: '' }))
  // The phone: a sheet – „×” closes it keeping the typed words, „Anuluj” drops them; a goal is added once whatever the taps.
  const compact = useContext(CompactContext)
  const once = useTapGuard()
  const { name, target, deadline } = g
  const setName = (v: string) => setG((x) => ({ ...x, name: v }))
  const setTarget = (v: number | null) => setG((x) => ({ ...x, target: v }))
  const setDeadline = (v: string) => setG((x) => ({ ...x, deadline: v }))
  const add = () =>
    once(() => {
      if (!name.trim()) return refuse('Podaj nazwę celu.')
      if (!target || target <= 0) return refuse('Podaj kwotę celu.')
      const goal = addGoal({ name, target, deadline: deadline || null })
      toast(`Nowy cel „${goal.name}” na końcu listy.`, 'success', 8000, { label: 'Cofnij', run: () => takeBackGoal(goal) })
      clearG()
      onDone()
    })
  const enter = useEnterSave({ save: () => !readOnly && add(), missing: () => (!name.trim() ? 'starmap-new-name' : !target || target <= 0 ? 'starmap-new-target' : null) })
  const fields = (
    <div className="flex flex-col gap-2 text-[12px]" {...enter}>
      <input className="input" placeholder="Nazwa, np. Rower" value={name} maxLength={80} disabled={readOnly} onChange={(e) => setName(e.currentTarget.value)} data-testid="starmap-new-name" />
      <div className={cx('flex items-center gap-2', compact && 'flex-wrap')}>
        <AmountField className="w-[130px]" value={target} allowEmpty onChange={setTarget} aria-label="Kwota nowego celu" data-testid="starmap-new-target" />
        <fieldset disabled={readOnly} className="contents">
          <MonthField className="w-[150px]" value={deadline || null} allowEmpty placeholder="Termin RRRR-MM" onChange={(m) => setDeadline(m ?? '')} aria-label="Termin nowego celu" data-testid="starmap-new-deadline" />
        </fieldset>
      </div>
      {!compact && (
        <div className="flex items-center gap-3">
          <button className="btn btn-accent" disabled={readOnly} onClick={add} data-testid="starmap-new-add">
            Dodaj cel
          </button>
          <EnterHint />
        </div>
      )}
      <p className="text-[12px] text-dim">Nowy cel trafia na koniec listy; kolejność zmienisz {compact ? 'strzałkami ↑ ↓ przy celu' : 'przeciąganiem albo strzałkami'}.</p>
    </div>
  )
  if (compact)
    return (
      <Modal
        title="Nowy cel"
        onClose={onDone}
        testId="starmap-new"
        footer={
          <>
            <button className="btn btn-accent" disabled={readOnly} onClick={add} data-testid="starmap-new-add">
              Dodaj cel
            </button>
            <button
              className="btn"
              onClick={() => {
                clearG()
                onDone()
              }}
              data-testid="starmap-new-cancel"
            >
              Anuluj
            </button>
          </>
        }
      >
        {fields}
      </Modal>
    )
  return (
    <Panel title="Nowy cel" testId="starmap-new">
      {fields}
    </Panel>
  )
}
