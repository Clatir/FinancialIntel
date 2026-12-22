import { useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { addMonths, warsawNow } from '@shared/calc/dates'
import { glossaryOf } from '@shared/glossary'
import { energyAfterLimit, type FleetState } from '@shared/calc/fleet'
import { capNote } from '@shared/calc/why'
import { debriefing, envelopeExtraOf, lootApplied, lootChange, lootDeadline, lootExtraOf, monthAhead, monthToDate, planFor, proposeEnvelopes, proposeSalary, ratesOf, ratesShortOf, ratesShortText, salarySplit, sinkingOf, type Debriefing } from '@shared/calc/plan'
import { memberName } from '@shared/calc/household'
import { fuelSummary, rateText } from '@shared/calc/fuel'
import { categoryIndex } from '@shared/calc/operations'
import { energyFlows, monthFlows, outsideMoney } from '@shared/calc/sankey'
import { useMembers } from '../household/actions'
import { MonthSankey, type SankeyView } from '../reports/MonthSankey'
import { envelopeKind, type EnvelopeKind, type MonthPlan } from '@shared/schema'
import { tooNewMonths, useData, useFolderLocked } from '../../store/data'
import { NewerNote } from '../../components/NewerNote'
import { clearDraft, useDraft } from '../../store/drafts'
import { useFleet } from '../../store/fleet'
import { useRecordList } from '../../store/records'
import { navigate, toast } from '../../store/ui'
import { AmountField, amountsHidden, plnText, signedPln } from '../../components/fields'
import { Meter } from '../../components/meters'
import { Columns } from '../../components/layout'
import { Badge, CompactContext, Empty, Panel, cx } from '../../components/ui'
import { Modal } from '../../components/Modal'
import { IconBack, IconCheck, IconNext } from '../../components/icons'
import { CompactTitle } from '../../components/PageHeader'
import { useHeaderMonth } from '../../store/pageHeader'
import { dayLabel, monthGenLabel, monthLabel, plDate } from '../../lib/format'
import { openFirstDocking, useDeliveries } from '../dock/state'
import { useCategories } from '../operations/pickers'
import { coverEnvelope, decideLoot, lootSplitText, setEnvelope, setProposedEnvelopes, setSalary, usePlans } from './actions'
import { YearPlanPanel } from './YearPlan'
import { EnvelopeBars, monthElapsed } from './EnvelopeBars'
import { IncomePanel } from './IncomePanel'
import { playSound } from '../../lib/sounds'
import { HistoryButton } from '../history/HistoryDialog'
import { CushionLine } from '../intel/Cushion'
import { startStrip, type StartStep } from './startStrip'

const zl = (grosze: number) => `${plnText(grosze)} zł`
const KIND_TITLE: Record<EnvelopeKind, string> = { planned: 'Koperty planowe', daily: 'Koperty codzienne' }

function Row({ label, value, sub, className, testId }: { label: ReactNode; value: ReactNode; sub?: ReactNode; className?: string; testId?: string }) {
  return (
    <div className={cx('flex min-h-9 items-baseline gap-2 border-t border-line py-2 first:border-t-0', className)} data-testid={testId}>
      <span className="min-w-0 flex-1 text-fg">{label}</span>
      {sub && <span className="text-[13px] text-muted">{sub}</span>}
      <span className="num font-semibold text-fg-strong">{value}</span>
    </div>
  )
}

/**
 * Plan miesiąca (spec, „Plan miesiąca i dzienny przydział”): the salary and its split into the cargo, the tanks and
 * the envelopes, today's energy, the envelopes against their limits, and the debriefing of the month that ended –
 * plan against fact, „Miesiąc zamknięty na plus” and the loot split (D18).
 */
export function MonthPage() {
  const fleet = useFleet()
  const today = fleet?.today ?? warsawNow().date
  const current = today.slice(0, 7)
  const [month, setMonth] = useState(current)
  const compact = useContext(CompactContext)
  // 6a: the month's ‹ › are the page bar's; the phone has no bar and keeps its own switcher under its title (below).
  useHeaderMonth(compact ? null : { label: monthLabel(month), onPrev: () => setMonth(addMonths(month, -1)), onNext: () => setMonth(addMonths(month, 1)) })
  const plans = usePlans()
  const transactions = useRecordList('transactions')
  const containers = useRecordList('containers')
  const categories = useData((s) => s.fi?.settings.categories)
  const folderLocked = useFolderLocked()
  // The month's own plan a newer version of the app wrote – or its file, unreadable here (B67): looked at, not changed.
  const planNewer = useData((s) => Object.values(s.records.months ?? {}).some((e) => e.record.month === month && e.readOnly) || tooNewMonths(s.problems, 'months').has(month))
  const readOnly = folderLocked || planNewer
  const plan = planFor(plans, month)
  const own = plans.find((p) => p.month === month) ?? null
  const goalRecords = useRecordList('goals')
  const [year, setYear] = useState(false)
  const [covering, setCovering] = useState<string | null>(null)
  const [sankeyView, setSankeyView] = useState<SankeyView>('money')
  // The tanks' and the goals' installments, the loot given to the month and the envelopes' extras as the engine took them
  // (N11, F15, F28); a month ahead – as the engine will take them from its state now (AP-11: the tanks catching up within
  // their cycles, nothing without a salary; the goals' only with the shields and the hull full).
  const split = useMemo(() => {
    if (!plan || !categories) return null
    const byId = new Map(goalRecords.map((g) => [g.id, g]))
    const rateItem = ([id, amount]: [string, number]) => ({ goalId: id, name: byId.get(id)?.name ?? '?', amount, deadline: byId.get(id)?.deadline ?? null })
    if (fleet && month <= current)
      return salarySplit(plan, month, containers, categories, sinkingOf(fleet.log, month), lootExtraOf(fleet.log, month), {
        rates: { items: [...ratesOf(fleet.log, month)].map(rateItem), planned: false },
        extra: envelopeExtraOf(fleet.log, month, plans),
        // What each tank wanted at this month's turn (C20): without a salary the engine took nothing.
        required: month === current ? new Map(fleet.tanks.flatMap((t) => (t.want != null ? [[t.containerId, t.want] as const] : []))) : undefined
      })
    const ahead = fleet ? monthAhead({ month, fleet, containers, plans, goals: goalRecords }) : null
    return salarySplit(plan, month, containers, categories, ahead ? new Map([...ahead.tanks].map(([id, t]) => [id, t.amount])) : undefined, 0, {
      rates: { items: ahead ? [...ahead.rates].map(rateItem) : [], planned: true },
      required: ahead ? new Map([...ahead.tanks].map(([id, t]) => [id, t.want])) : undefined
    })
  }, [plan, month, containers, categories, current, fleet, goalRecords, plans])
  const briefMonth = month < current ? month : addMonths(current, -1)
  const briefOf = (m: string) => debriefing(m, { transactions, categories: categories!, plans, log: fleet?.log ?? [], alarms: fleet?.alarms ?? [], containers, today })
  const brief = useMemo(() => (categories ? briefOf(briefMonth) : null), [briefMonth, transactions, categories, plans, fleet, today, containers])
  // The shown month's own debriefing (N54, W38): a month that ended is `brief` itself; this month – its spending so far.
  const shownBrief = useMemo(
    () => (!categories || month > current ? null : month === briefMonth ? brief : briefOf(month)),
    [month, current, briefMonth, brief, transactions, categories, plans, fleet, today, containers]
  )
  const sankey = useMemo(() => {
    if (!fleet || !categories || !shownBrief) return null
    const fuel = fuelSummary(transactions, fleet.incomeContext, month, fleet.historyMonths, today)
    const ops = monthToDate(transactions, month, today)
    const cats = categoryIndex(categories)
    return {
      money: monthFlows({ brief: shownBrief, fuel: fuel.month, outside: outsideMoney(ops, month, fleet.incomeContext, shownBrief.financed), label: (id) => cats.label(id) }),
      energy: energyFlows(shownBrief)
    }
  }, [fleet, categories, shownBrief, transactions, month, today])
  // The deliveries to dock (the strip's last step): the same list as the bridge's panel.
  const cats = useCategories()
  const toDock = useDeliveries().filter((d) => d.state === 'pending' || d.state === 'waiting').length
  // The goals' installments of a month gone by or this one skipped for the layers (D147): the engine's reason – which layer
  // and what it had of its target at the turn; none skipped so (taken, no salary, no goal wanting one) – nothing said.
  const ratesShort = fleet && month <= current && split != null && split.rates.items.length === 0 ? ratesShortOf(fleet.log, month) : null
  if (!fleet || !categories) return <Empty>Wczytywanie…</Empty>

  // The plan's tools and the inherited plan's note: on a computer in a row under the bar; on the phone they scroll away with
  // the content (X-5, T696) – the title and the month's arrows stay, the screen is the plan's.
  const tools = (
    <>
      <button className={cx('btn', year && 'border-accent/60 text-accent')} aria-pressed={year} onClick={() => setYear(!year)} title="Plan roku: pensja i koperty na 12 miesięcy roku" data-testid="month-year-toggle">
        Plan roku
      </button>
      {month !== current && (
        <button className="btn" onClick={() => setMonth(current)} data-testid="month-current">
          bieżący miesiąc
        </button>
      )}
      <span className="text-[13px] text-muted" data-testid="month-source">
        {own ? 'plan tego miesiąca' : plan ? 'plan odziedziczony' : 'brak planu – wpisz pensję'}
      </span>
      {/* The plan's earlier versions – also the one set aside when two computers changed it (N18). */}
      {own && <HistoryButton kind="months" id={own.id} current={own} small />}
    </>
  )
  // A month without a plan of its own uses the latest earlier one (UX-48) – said, with what a change does.
  const inherited =
    !own && plan ? (
      <div className={cx('shrink-0 rounded-lg bg-tint px-5 py-3 text-[14px]', compact ? 'mx-4 mb-4 px-4' : 'mx-8')} data-testid="month-inherited" data-from={plan.month}>
        Ten miesiąc korzysta z planu {monthGenLabel(plan.month)} – zmiana pensji albo koperty utworzy własny plan tego miesiąca.
      </div>
    ) : null
  // 6a's hint over the plan: a planned envelope over its limit and the one with the most left – the dialog „Pokryj…” is the
  // same as the envelope's own button (F28), this month only.
  const overrun = month === current && !readOnly ? coverHint(fleet, (id) => cats.label(id)) : null
  const salaryPanel = <SalaryPanel month={month} plan={plan} fleet={fleet} current={current} readOnly={readOnly} transactions={transactions} />
  const incomePanel = <IncomePanel fleet={fleet} salary={plan?.salary ?? null} />
  const envelopesPanel = <EnvelopesPanel month={month} current={current} fleet={fleet} brief={shownBrief} readOnly={readOnly} covering={covering} onCovering={setCovering} />
  const splitPanel =
    split && plan ? (
      <SplitPanel month={month} plan={plan} split={split} ratesShort={ratesShort} readOnly={readOnly} onPropose={() => applyProposals(month)} />
    ) : (
      <Panel title="Podział pensji">
        <Empty>Najpierw pensja – potem jej podział na stałe koszty, odkładki i koperty.</Empty>
      </Panel>
    )
  const debriefPanel =
    brief && (!fleet.start || brief.month >= fleet.start.slice(0, 7)) ? (
      <DebriefPanel brief={brief} shown={month} fleet={fleet} today={today} plans={plans} readOnly={readOnly} />
    ) : (
      <Panel title="Podsumowanie miesiąca" testId="month-debrief">
        <Empty>Pierwsze podsumowanie miesiąca po pierwszym miesiącu budżetu{fleet.start ? ` – od ${dayLabel(`${addMonths(fleet.start.slice(0, 7), 1)}-01`)}` : ''}.</Empty>
      </Panel>
    )
  const sankeyPanel = sankey && (
    <Panel title={`Przepływ miesiąca – ${monthLabel(month)} (Sankey)`} testId="month-plan-sankey">
      <MonthSankey month={month} money={sankey.money} energy={sankey.energy} empty="Brak przychodów i kosztów w tym miesiącu." view={sankeyView} onView={setSankeyView} />
    </Panel>
  )
  const hint = overrun && (
    <section aria-label="Podpowiedź" className={cx('flex rounded-lg bg-tint', compact ? 'mx-4 mb-4 flex-col items-stretch gap-3 p-4' : 'mx-8 items-center gap-4 py-3 pr-4 pl-5')} data-testid="month-cover-hint">
      <span className="min-w-0 flex-1">
        <span className="font-semibold">
          {overrun.name} ponad plan o <span className="num text-down">{zl(overrun.over)}</span>.
        </span>
        {overrun.source ? ` Największy zapas: ${overrun.source.name}, zostało ${zl(overrun.source.left)}.` : ' Żadna koperta nie ma zapasu.'}
      </span>
      {overrun.source && (
        <button type="button" className={cx('btn font-semibold text-accent', compact && 'justify-center')} onClick={() => setCovering(overrun.id)} data-testid="month-cover-hint-open">
          Pokryj z koperty…
        </button>
      )}
    </section>
  )

  return (
    <div className="flex h-full min-h-0 flex-col" data-testid="page-month">
      <NewerNote show={planNewer} />
      <div className="min-h-0 flex-1 overflow-auto" data-testid="month-scroll">
        {/* The phone (6a, T769): the large title scrolls away, ‹ month › under it stays at the top of the plan. */}
        {compact && (
          <>
            <CompactTitle title="Plan miesiąca" />
            <div role="group" aria-label="Okres" className="sticky top-0 z-10 flex items-center justify-between gap-2 bg-bg px-2 pb-1" data-testid="month-switch">
              <button type="button" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-accent active:bg-hover" onClick={() => setMonth(addMonths(month, -1))} aria-label="Poprzedni miesiąc" data-testid="month-prev">
                <IconBack size={20} strokeWidth={1.2} />
              </button>
              <span className="min-w-0 truncate text-center text-[16px] font-semibold text-fg-strong" data-testid="month-label">
                {monthLabel(month).charAt(0).toUpperCase() + monthLabel(month).slice(1)}
              </span>
              <button type="button" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-accent active:bg-hover" onClick={() => setMonth(addMonths(month, 1))} aria-label="Następny miesiąc" data-testid="month-next">
                <IconNext size={20} strokeWidth={1.2} />
              </button>
            </div>
          </>
        )}
        <div className={cx('flex flex-col', !compact && 'gap-6 pb-2')}>
          {compact ? (
            <>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2" data-testid="month-tools">
                {tools}
              </div>
              {inherited}
            </>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-3 px-8" data-testid="month-tools">
                {tools}
              </div>
              {inherited}
            </>
          )}
          {hint}
          <StartStrip
            steps={startStrip({
              today,
              month,
              brief: brief && (!fleet.start || brief.month >= fleet.start.slice(0, 7)) ? { month: brief.month, plus: brief.plus, loot: brief.loot } : null,
              lootPending: brief && fleet.loot.month === brief.month && fleet.loot.amount > 0 && today <= lootDeadline(brief.month) ? { amount: fleet.loot.amount, deadline: lootDeadline(brief.month) } : null,
              lootDecided: !!brief && !!plans.find((p) => p.month === brief.month)?.loot,
              salary: plan?.salary ?? null,
              envelopes: plan ? Object.values(plan.envelopes).filter((v) => v > 0).length : 0,
              inherited: !own && plan ? plan.month : null,
              toDock,
              zl
            })}
          />
          {year && (
            <div className={compact ? undefined : 'px-8'}>
              <YearPlanPanel year={month.slice(0, 4)} today={today} readOnly={folderLocked} onYear={(y) => setMonth(`${y}-${month.slice(5, 7)}`)} onMonth={(m) => setMonth(m)} />
            </div>
          )}
          <Columns id="month" tracks={compact ? ['minmax(380px,1.1fr)', 'minmax(340px,1fr)'] : ['minmax(0,2fr)', 'minmax(0,1fr)']} className="grid min-h-full items-start">
            {/* A computer: the envelopes at the left, the salary and the day at the right. The phone (6a, T769): the envelopes
                first, then the salary and its split, the day, the month's summary, the income and the flow – one column. */}
            <div className="flex min-w-0 flex-col">
              {envelopesPanel}
              {compact && salaryPanel}
              {splitPanel}
              {compact && month === current && <DailyPanel fleet={fleet} />}
              {debriefPanel}
            </div>
            <div className="flex min-w-0 flex-col">
              {!compact && salaryPanel}
              {!compact && month === current && <DailyPanel fleet={fleet} />}
              {month === current && incomePanel}
              {sankeyPanel}
            </div>
          </Columns>
        </div>
      </div>
    </div>
  )

  function applyProposals(m: string) {
    // The engine's history months (B23): a month ahead never averages the current one.
    const p = proposeEnvelopes(transactions, categories!, m, containers, fleet?.historyMonths)
    const limits = Object.fromEntries(p.envelopes.filter((e) => e.limit > 0).map((e) => [e.categoryId, e.limit]))
    if (!Object.keys(limits).length) {
      toast(p.months.length ? 'Brak wydatków w kategoriach z kopertą w pełnych miesiącach historii – nic do zaproponowania.' : 'Za mało historii: koperty ze średnich po pierwszym pełnym miesiącu z danymi.', 'info', 5000)
      return
    }
    // „Cofnij” sets the limits from before back (UX-7) – hand-set ones are never lost by a click.
    setProposedEnvelopes(m, limits, `Koperty ze średnich z ${p.months.length} mies. (${p.months.map((x) => monthLabel(x)).join(', ')}).`)
  }
}

const STEP_TARGET: Partial<Record<StartStep['key'], string>> = { debrief: 'month-debrief', loot: 'loot', plan: 'month-salary-panel' }

/**
 * „Na początek miesiąca” (UX-48): up to the 7th – what the first days of a month ask for, in the order of the salary day,
 * each step with its state; a step leads to its place (the panels below, the docking window).
 */
function StartStrip({ steps }: { steps: StartStep[] | null }) {
  const compact = useContext(CompactContext)
  if (!steps) return null
  const go = (step: StartStep) => {
    if (step.key === 'dock') {
      openFirstDocking()
      return
    }
    document.querySelector(`[data-testid="${STEP_TARGET[step.key]}"]`)?.scrollIntoView({ block: 'start', behavior: 'smooth' })
  }
  return (
    <div className={cx('rounded-lg bg-tint py-3', compact ? 'mx-4 mb-4 px-4' : 'mx-8 px-5')} data-testid="month-start-strip">
      <div className="pb-1 text-[13px] font-semibold">Na początek miesiąca</div>
      <ol className="flex flex-wrap gap-x-6 gap-y-1 text-[14px]">
        {steps.map((step, i) => (
          <li key={step.key} data-testid="month-start-step" data-step={step.key} data-state={step.state}>
            <button
              className={cx('flex items-baseline gap-1.5 py-1 text-left', step.state === 'skip' ? 'text-muted' : 'hover:text-accent')}
              onClick={() => go(step)}
              disabled={step.state === 'skip'}
            >
              <span className={cx('num w-[14px] text-[12px]', step.state === 'todo' ? 'font-semibold text-warn' : 'text-muted')}>
                {step.state === 'done' ? <IconCheck size={12} /> : step.state === 'todo' ? '!' : i + 1}
              </span>
              <span className="font-semibold text-fg-strong">{step.title}</span>
              <span className={step.state === 'todo' ? 'text-warn' : 'text-muted'}>{step.text}</span>
            </button>
          </li>
        ))}
      </ol>
    </div>
  )
}

function SalaryPanel({ month, plan, fleet, current, readOnly, transactions }: { month: string; plan: MonthPlan | null; fleet: FleetState; current: string; readOnly: boolean; transactions: ReturnType<typeof useRecordList<'transactions'>> }) {
  // The engine's history months (B23, B25): a month ahead never averages the current one.
  const proposal = useMemo(() => proposeSalary(transactions, month, fleet.historyMonths), [transactions, month, fleet.historyMonths])
  const alarms = fleet.alarms.filter((a) => (a.kind === 'salary-from-hull' || a.kind === 'salary-partial') && a.ref === month)
  const aboveIncome = month === current ? fleet.alarms.find((a) => a.kind === 'salary-above-income') : undefined
  const paid = month === current ? fleet.salary : null
  return (
    <Panel title="Pensja" hint={glossaryOf('Pensja')} testId="month-salary-panel">
      <div className="flex flex-col gap-2 text-[12px]">
        <div className="flex items-center gap-2">
          <AmountField className="w-[140px]" value={plan?.salary ?? null} allowEmpty onChange={(v) => setSalary(month, v ?? 0)} disabled={readOnly} aria-label="Pensja" data-testid="month-salary" />
          <span className="text-muted">zł · wypłata z bufora 1. dnia miesiąca</span>
        </div>
        {/* The average costs always (AP-24, PM sp. 5) – the proposal beside them only when the plan is another amount. */}
        {proposal && (
          <div className="flex flex-wrap items-center gap-2 text-[13px] text-muted" data-testid="month-salary-average">
            <span>
              Średnie koszty z {proposal.months.length} mies.: {zl(proposal.average)}
              {proposal.amount !== plan?.salary ? ' ·' : ` – pensja równa propozycji (${zl(proposal.amount)})`}
            </span>
            {proposal.amount !== plan?.salary && (
              <button className="text-accent hover:underline" onClick={() => setSalary(month, proposal.amount)} disabled={readOnly} data-testid="month-salary-propose">
                przyjmij {zl(proposal.amount)}
              </button>
            )}
          </div>
        )}
        {paid && (
          <div className="text-[13px] text-muted" data-testid="month-salary-paid">
            Wypłacono: {zl(paid.paid)}
            {paid.fromHull > 0 && ` (z bufora na pensje ${zl(paid.fromShields)}, z funduszu awaryjnego ${zl(paid.fromHull)})`}
            {fleet.start && fleet.start.slice(0, 7) === month && plan && paid.paid < plan.salary && paid.alarm == null && ' – pierwszy miesiąc budżetu: bez tego, co wydano przed startem'}
          </div>
        )}
        {alarms.map((a) => (
          <div key={a.kind} className={cx('text-[13px]', a.level === 'red' ? 'text-down' : 'text-warn')}>
            {a.kind === 'salary-from-hull' ? `Za mało w buforze: ${zl(a.amount)} z funduszu awaryjnego (Ostrzeżenie).` : `Pensja częściowa: brakuje ${zl(a.amount)} (Alert).`}
          </div>
        ))}
        {aboveIncome && (
          <div className="text-[13px] text-warn" data-testid="month-salary-above-income">
            Pensja wyższa niż średni przychód z 6 mies. o {zl(aboveIncome.amount)} – bufor będzie się kurczył.
          </div>
        )}
        {plan && plan.salary > 0 && fleet.shields.target != null && month === current && (
          <div className="text-[12px] text-dim">Cel bufora: {zl(fleet.shields.target)} (pensje × {Math.round(fleet.shields.target / plan.salary)})</div>
        )}
      </div>
    </Panel>
  )
}

function SplitPanel({ month, plan, split, ratesShort, readOnly, onPropose }: { month: string; plan: MonthPlan; split: NonNullable<ReturnType<typeof salarySplit>>; ratesShort: ReturnType<typeof ratesShortOf>; readOnly: boolean; onPropose: () => void }) {
  const cats = useCategories()
  // An archived category whose envelope the plan still has (N8): it still counts – shown, so it can be cleared.
  const mains = cats.mains.filter((c) => envelopeKind(c) && (!c.archived || plan.envelopes[c.id] != null))
  const [open, setOpen] = useState(false)
  return (
    <Panel
      title="Podział pensji"
      testId="month-split"
      actions={
        <button className="btn" onClick={onPropose} disabled={readOnly} title="Średnie wydatki kategorii z 3 pełnych miesięcy, do 10 zł (bez stałych opłat)" data-testid="month-envelopes-propose">
          Koperty ze średnich
        </button>
      }
    >
      <div className="flex flex-col text-[12px]">
        <Row label={<button className="hover:text-accent" onClick={() => navigate({ page: 'cargo' })}>Stałe koszty ›</button>} value={zl(split.cargo.total)} testId="split-cargo" />
        <Row
          label={
            <button className="hover:text-accent" onClick={() => setOpen(!open)}>
              Odkładki – opłaty okresowe {split.tanks.items.length ? (open ? '▾' : '▸') : ''}
            </button>
          }
          value={zl(split.tanks.total)}
          testId="split-tanks"
        />
        {open &&
          split.tanks.items.map((t) => (
            <Row
              key={t.containerId}
              className="pl-3 text-[13px]"
              label={t.name}
              sub={`termin ${monthLabel(t.dueMonth)} · ${zl(t.due)}${t.required > t.amount ? ` · wymagana ${zl(t.required)}` : ''}`}
              value={zl(t.amount)}
              testId="split-tank"
            />
          ))}
        {/* The salary gives the tanks less than they want (C20): no salary – nothing; the tanks fall behind their plan. */}
        {split.tanks.required > split.tanks.total && (
          <p className="text-[13px] text-warn" data-testid="split-tanks-short" data-state={split.salary > 0 ? 'short' : 'no-salary'}>
            {split.salary > 0 ? `Pensja nie wystarcza na odkładki: ${zl(split.tanks.total)} zamiast ${zl(split.tanks.required)}` : 'Brak pensji: odkładki nie są pobierane'} – odkładki będą
            za planem o {zl(split.tanks.required - split.tanks.total)}.
          </p>
        )}
        {split.rates.items.length > 0 && (
          <>
            <Row
              label="Raty celów z terminem"
              sub={split.rates.planned ? 'gdy bufor i fundusz pełne 1. dnia' : undefined}
              value={zl(split.rates.total)}
              testId="split-rates"
            />
            {split.rates.items.map((r) => (
              <Row key={r.goalId} className="pl-3 text-[13px]" label={r.name} sub={r.deadline ? `do ${monthGenLabel(r.deadline)}` : undefined} value={zl(r.amount)} />
            ))}
          </>
        )}
        {ratesShort && (
          <p className="text-[13px] text-muted" data-testid="split-rates-skipped">
            {ratesShortText(ratesShort, zl)}
          </p>
        )}
        {(['planned', 'daily'] as const).map((kind) => (
          <div key={kind} className="mt-2 flex flex-col">
            <div className="flex items-baseline justify-between border-b border-line pb-0.5">
              <span className="label">{KIND_TITLE[kind]}</span>
              <span className="num text-[13px] text-muted">{zl(split.envelopes[kind].total)}</span>
            </div>
            {mains
              .filter((c) => envelopeKind(c) === kind)
              .map((c) => (
                <div key={c.id} className="flex items-center gap-2 py-0.5" data-testid="month-envelope" data-name={c.name}>
                  <span className="min-w-0 flex-1 truncate">
                    {c.name}
                    {c.archived && (
                      <span className="ml-1.5 text-[12px] text-warn" title="Kategoria zarchiwizowana – koperta dalej liczy się w planie i dziennym przydziale; wyczyść pole, żeby ją zdjąć" data-testid="month-envelope-archived">
                        zarchiwizowana
                      </span>
                    )}
                  </span>
                  {(() => {
                    // What the month adds to its limit (F28): the loot kept in it, the covers (± ).
                    const extra = split.envelopes[kind].items.find((i) => i.categoryId === c.id)?.extra ?? 0
                    return extra ? (
                      <span className="num text-[12px] text-dim" title="Zapas z nadwyżki poprzedniego miesiąca i pokrycia przekroczeń w tym miesiącu" data-testid="month-envelope-extra">
                        {extra > 0 ? '+' : '−'}
                        {plnText(Math.abs(extra))}
                      </span>
                    ) : null
                  })()}
                  <AmountField
                    className="h-8 w-[110px]"
                    value={plan.envelopes[c.id] ?? null}
                    allowEmpty
                    placeholder="—"
                    onChange={(v) => setEnvelope(month, c.id, v)}
                    disabled={readOnly}
                    aria-label={`Koperta ${c.name}`}
                    data-testid="month-envelope-input"
                  />
                </div>
              ))}
            {kind === 'daily' && split.lootExtra > 0 && (
              <Row
                className="text-[13px]"
                label={`+ nadwyżka z ${monthGenLabel(addMonths(month, -1))} (decyzja „na następny miesiąc”)`}
                // Not the salary's (PM sp. 3): beside the envelopes, outside „Rozdzielone” – the rows add up without it.
                sub="poza pensją – nie wchodzi do „Rozdzielone”"
                value={zl(split.lootExtra)}
                testId="split-loot-extra"
              />
            )}
            {kind === 'daily' && <div className="mt-0.5 text-[12px] text-dim">Podstawowy przydział: {zl(split.dailyBase)} dziennie</div>}
            {kind === 'daily' && !mains.some((c) => envelopeKind(c) === 'daily') && (
              <div className="mt-0.5 text-[12px] text-warn" data-testid="month-no-daily-categories">
                Żadna kategoria główna nie ma koperty „codzienna” (Ustawienia → Kategorie) – „Na dziś” na Pulpicie wynosi 0,00 zł.
              </div>
            )}
            {kind === 'daily' && mains.some((c) => envelopeKind(c) === 'daily') && split.envelopes.daily.total === 0 && split.lootExtra === 0 && plan.salary > 0 && (
              <div className="mt-0.5 text-[12px] text-warn" data-testid="month-zero-daily-envelopes">
                Brak kwot w kopertach codziennych – „Na dziś” na Pulpicie wynosi 0,00 zł (każdy codzienny wydatek da przekroczenie dnia).
              </div>
            )}
          </div>
        ))}
        <div className="mt-2 border-t border-line pt-1.5">
          <Row label="Rozdzielone" value={zl(split.allocated)} />
          <Row
            label={split.unallocated < 0 ? 'Plan przekracza pensję o' : 'Niezaplanowane – zostaje w budżecie (nadwyżka miesiąca)'}
            value={<span className={split.unallocated < 0 ? 'text-down' : ''}>{zl(Math.abs(split.unallocated))}</span>}
            testId="month-unallocated"
          />
        </div>
      </div>
    </Panel>
  )
}

function DailyPanel({ fleet }: { fleet: FleetState }) {
  const d = fleet.daily
  return (
    <Panel title="Dzienny przydział" hint={glossaryOf('Budżet miesiąca')} testId="month-daily">
      {!d ? (
        <Empty>Bez planu tego miesiąca nie ma przydziału – wpisz pensję i koperty codzienne.</Empty>
      ) : (
        <div className="flex flex-col gap-1 text-[12px]">
          <div className="flex items-baseline gap-2">
            <span className="text-muted">Na dziś</span>
            <span className={cx('num text-[20px]', d.energy < 0 ? 'text-down' : 'text-fg-strong')} data-testid="month-energy-today">
              {zl(d.energy)}
            </span>
            <span className="text-[13px] text-dim">z {zl(d.allowance)}</span>
          </div>
          {/* Less than the daily pool says (AP-13, T371): the month's energy – and why it is short. */}
          {d.cap && (
            <p className="text-[13px] text-warn" data-testid="month-energy-cap" data-why={d.cap.why}>
              {capNote(d.cap, zl)}
            </p>
          )}
          <Meter value={d.allowance - Math.max(0, d.energy)} max={d.allowance} over />
          <Row label="Wydane dziś (koperty codzienne)" value={zl(d.spentToday)} />
          {d.returned > 0 && <Row label="Zwroty dziś za wcześniejsze zakupy – od jutra na pozostałe dni" value={zl(d.returned)} testId="month-daily-returned" />}
          <Row label="Podstawowy przydział" value={zl(d.base)} />
          <Row label={`Koperty codzienne: wydane / limit`} sub={lootExtraOf(fleet.log, fleet.month) > 0 ? `w tym nadwyżka ${zl(lootExtraOf(fleet.log, fleet.month))}` : undefined} value={`${zl(d.spentBefore + d.spentToday - d.returned)} / ${zl(d.limit)}`} />
          <Row label="Dni do końca miesiąca (z dziś)" value={d.daysLeft} />
          <Row label="Budżet miesiąca (pensja do wydania)" value={zl(fleet.energy)} />
          {d.limit === 0 && (
            <p className="text-[13px] text-warn" data-testid="month-daily-zero-hint">
              Limit kopert codziennych wynosi 0,00 zł – wpisz kwotę w „Kopertach codziennych” w Podziale pensji (albo ustaw kopertę „codzienna” w Ustawienia → Kategorie), żeby uruchomić dzienny przydział.
            </p>
          )}
          <p className="text-[12px] text-dim">Niewydana kwota przechodzi na kolejne dni, przekroczenie zmniejsza przydział kolejnych dni.</p>
        </div>
      )}
    </Panel>
  )
}

/**
 * The envelopes of the month's plan against their limits – this month and a month that ended the same way (N54): only
 * categories with an envelope; the spending without one is a neutral line apart.
 */
function EnvelopesPanel({ month, current, fleet, brief, readOnly, covering, onCovering }: { month: string; current: string; fleet: FleetState; brief: Debriefing | null; readOnly: boolean; covering: string | null; onCovering: (id: string | null) => void }) {
  const cats = useCategories()
  const rows = month === current ? fleet.envelopes : (brief?.envelopes ?? [])
  const outside = brief?.outside ?? []
  // The phone (6a, T769): the tiles fill the card to its edges, „Razem” and the spending without an envelope under them.
  const compact = useContext(CompactContext)
  if (month > current) return null
  // „Razem” (6a): what the envelopes took of their limits together.
  const spent = rows.reduce((a, e) => a + e.spent, 0)
  const limit = rows.reduce((a, e) => a + e.limit, 0)
  return (
    <Panel title="Koperty" hint={glossaryOf('Koperty')} testId="month-envelopes" bodyClassName={compact ? 'p-0' : undefined}>
      {!rows.length ? (
        <Empty>Brak kopert w tym miesiącu.</Empty>
      ) : (
        <div className={cx('flex flex-col', compact ? 'gap-0' : 'gap-3')}>
          <EnvelopeBars rows={rows} elapsed={month === current ? monthElapsed(fleet.today) : undefined} month={month} onCover={month === current && !readOnly ? onCovering : undefined} />
          <div className={cx('flex flex-wrap items-baseline gap-x-4 gap-y-0.5 text-[14px]', compact ? 'border-t border-line px-4 py-3' : 'px-1')} data-testid="month-envelopes-total">
            <span className="mr-auto font-semibold">Razem</span>
            <span className="num text-[13px] text-muted">wydano {zl(spent)}</span>
            <span className="num">
              <span className="font-semibold">{zl(limit - spent)}</span> <span className="text-[13px] text-muted">z {zl(limit)}</span>
            </span>
          </div>
        </div>
      )}
      {outside.length > 0 && (compact ? <div className="border-t border-line px-4 py-3"><OutsideRow outside={outside} label={cats.label} /></div> : <OutsideRow outside={outside} label={cats.label} />)}
      {covering && <CoverDialog month={month} to={covering} fleet={fleet} onClose={() => onCovering(null)} />}
    </Panel>
  )
}

/**
 * The hint over the plan (6a): the first planned envelope over its limit and the envelope with the most left; null when
 * none is over (or nothing is left to cover it from – the hint then still names the overrun).
 */
function coverHint(fleet: FleetState, label: (id: string) => string): { id: string; name: string; over: number; source: { name: string; left: number } | null } | null {
  const over = fleet.envelopes.find((e) => e.kind === 'planned' && e.spent > e.limit)
  if (!over) return null
  const from = fleet.envelopes.filter((e) => e.categoryId !== over.categoryId && e.left > 0).sort((a, b) => b.left - a.left)[0]
  return { id: over.categoryId, name: label(over.categoryId), over: over.spent - over.limit, source: from ? { name: label(from.categoryId), left: from.left } : null }
}

/**
 * „Pokryj z koperty…” (F28): the overrun of a planned envelope covered from one with a reserve – its limit moved (two
 * changes of the plan, „Cofnij”); the game rates the day by the limits before it (D73). A daily envelope's limit is the
 * daily pool's: the dialog says what the cover does to today's energy (AP-13, PM sp. 6).
 */
function CoverDialog({ month, to, fleet, onClose }: { month: string; to: string; fleet: FleetState; onClose: () => void }) {
  const cats = useCategories()
  const rows = fleet.envelopes
  const target = rows.find((e) => e.categoryId === to)
  const sources = rows.filter((e) => e.categoryId !== to && e.left > 0).sort((a, b) => b.left - a.left)
  const [from, setFrom] = useState(sources[0]?.categoryId ?? '')
  const source = sources.find((e) => e.categoryId === from)
  const over = target ? Math.max(0, target.spent - target.limit) : 0
  const [amount, setAmount] = useState<number | null>(Math.min(over, source?.left ?? 0) || null)
  const max = source?.left ?? 0
  const ok = !!source && amount != null && amount > 0 && amount <= max
  const energy = source && amount != null && amount > 0 ? energyAfterLimit(fleet, (source.kind === 'daily' ? -amount : 0) + (target?.kind === 'daily' ? amount : 0)) : null
  return (
    <Modal
      title={`Pokryj przekroczenie: ${cats.label(to)}`}
      width={420}
      onClose={onClose}
      testId="cover-dialog"
      footer={
        <>
          <span className="flex-1" />
          <button className="btn" onClick={onClose}>
            Anuluj
          </button>
          <button
            className="btn btn-accent"
            disabled={!ok}
            onClick={() => {
              coverEnvelope(month, from, to, amount!, { from: cats.label(from), to: cats.label(to) })
              onClose()
            }}
            data-testid="cover-confirm"
          >
            Pokryj
          </button>
        </>
      }
    >
      <div className="flex flex-col gap-2 text-[12px]">
        <p className="text-muted">
          Ponad limit: <span className="num text-fg-strong">{zl(over)}</span>. Limit tej koperty rośnie, wybranej maleje – razem z planem miesiąca.
        </p>
        {!sources.length ? (
          <p className="text-warn">Żadna koperta nie ma zapasu w tym miesiącu.</p>
        ) : (
          <>
            <label className="flex items-center gap-2">
              <span className="w-[90px] text-muted">z koperty</span>
              <select className="input flex-1" value={from} onChange={(e) => setFrom(e.currentTarget.value)} data-testid="cover-from">
                {sources.map((e) => (
                  <option key={e.categoryId} value={e.categoryId}>
                    {cats.label(e.categoryId)} – zapas {zl(e.left)}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex items-center gap-2">
              <span className="w-[90px] text-muted">kwota</span>
              <AmountField className="w-[120px]" value={amount} allowEmpty onChange={setAmount} aria-label="Kwota pokrycia" data-testid="cover-amount" />
              <span className="text-[12px] text-dim">najwyżej {zl(max)}</span>
            </label>
            {energy && (
              <p className="text-[13px] text-muted" data-testid="cover-energy">
                {energy.after === energy.before ? (
                  <>
                    Na dziś bez zmian: <span className="num text-fg-strong">{zl(energy.before)}</span>
                    {source?.kind !== 'daily' ? ' – koperta planowa nie należy do puli dziennej.' : fleet.daily?.cap ? ' – ogranicza ją budżet miesiąca.' : ' – kwota za mała na grosz przydziału dnia.'}
                  </>
                ) : (
                  <>
                    Na dziś: <span className="num">{zl(energy.before)}</span> → <span className={cx('num', energy.after < 0 ? 'text-down' : 'text-fg-strong')}>{zl(energy.after)}</span> – koperta codzienna
                    oddaje limit puli dziennej, kolejne dni też dostaną mniej.
                  </>
                )}
              </p>
            )}
          </>
        )}
      </div>
    </Modal>
  )
}

/** The spending of categories without an envelope that month (N25, N101): their sum and names – no limit, no red. */
function OutsideRow({ outside, label }: { outside: Debriefing['outside']; label: (id: string) => string }) {
  return (
    <Row
      className="mt-1.5 text-[12px]"
      label="Bez koperty"
      sub={outside.map((o) => `${label(o.categoryId)} ${zl(o.spent)}`).join(' · ')}
      value={zl(outside.reduce((a, o) => a + o.spent, 0))}
      testId="month-outside"
    />
  )
}

/** An envelope's plan against its execution (+ left, − over): green / red – neutral while the amounts are hidden (B61). */
function Gap({ value }: { value: number }) {
  return <span className={amountsHidden() ? undefined : value < 0 ? 'text-down' : 'text-up'}>{value >= 0 && !amountsHidden() ? `+${plnText(value)}` : signedPln(value)} zł</span>
}

/** „Bilans paliwa” of the month (F25): its income less its costs, the savings rate beside the median of 6 months before
 * (green / red – neutral while the amounts are hidden, B61). */
function FuelLine({ month, fleet, running }: { month: string; fleet: FleetState; running: boolean }) {
  const transactions = useRecordList('transactions')
  const s = useMemo(() => fuelSummary(transactions, fleet.incomeContext, month, fleet.historyMonths, fleet.today), [transactions, fleet.incomeContext, month, fleet.historyMonths, fleet.today])
  const m = s.month
  if (!m || (!m.income && !m.costs)) return null
  return (
    <div className="text-[13px] text-muted" data-testid="debrief-fuel">
      Bilans miesiąca: <span className={cx('num', !amountsHidden() && (m.balance >= 0 ? 'text-up' : 'text-down'))}>{signedPln(m.balance)} zł</span> (przychód {zl(m.income)} − koszty {zl(m.costs)}) · stopa
      oszczędności <span className="num text-fg-strong">{rateText(m.rate)}</span>
      {s.median6 != null ? ` (mediana 6 mies.: ${rateText(s.median6)})` : ''}
      {running ? ' – miesiąc w toku' : ''}
    </div>
  )
}

const upperFirst = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

function DebriefPanel({ brief, shown, fleet, today, plans, readOnly }: { brief: Debriefing; shown: string; fleet: FleetState; today: string; plans: MonthPlan[]; readOnly: boolean }) {
  const cats = useCategories()
  const members = useMembers()
  const containers = useRecordList('containers')
  const containerName = (id: string) => containers.find((c) => c.id === id)?.name ?? ''
  const deadline = lootDeadline(brief.month)
  const decision = plans.find((p) => p.month === brief.month)?.loot ?? null
  const pending = fleet.loot.month === brief.month && fleet.loot.amount > 0 && today <= deadline
  const [editingLoot, setEditingLoot] = useState(false)
  const canEditLoot = !readOnly && brief.loot != null && brief.loot > 0 && brief.month === addMonths(fleet.month, -1)
  const lootAmount = pending ? fleet.loot.amount : (brief.loot ?? 0)
  // The split typed is kept while another screen is looked at (N36) – until a decision of the month (here or from the
  // other computer).
  const lootKey = `month:loot:${brief.month}`
  const [loot, setLoot] = useDraft<{ next: number; goals: Record<string, number>; envelopes?: Record<string, number> }>(lootKey, () => ({ next: 0, goals: {}, envelopes: {} }))
  const { next, goals } = loot
  const kept = loot.envelopes ?? {}
  const setNext = (v: number) => setLoot((x) => ({ ...x, next: v }))
  const setGoals = (v: Record<string, number>) => setLoot((x) => ({ ...x, goals: v }))
  const setKept = (v: Record<string, number>) => setLoot((x) => ({ ...x, envelopes: v }))
  useEffect(() => {
    if (decision && !editingLoot) clearDraft(lootKey)
  }, [decision, editingLoot, lootKey])
  // Only the goals that take money today (B13): an archived one, or one added later, never.
  const offered = useMemo(() => fleet.goals.filter((g) => g.takes).sort((a, b) => a.priority - b.priority), [fleet.goals])
  const chosen = Object.fromEntries(offered.filter((g) => (goals[g.id] ?? 0) > 0).map((g) => [g.id, goals[g.id]!]))
  const goalsTotal = Object.values(chosen).reduce((a, b) => a + b, 0)
  // The planned envelopes with a reserve left (F28): kept in them for the next month – at most what each did not spend.
  const spare = brief.envelopes.filter((e) => e.kind === 'planned' && e.gap > 0)
  const keptChosen = Object.fromEntries(spare.filter((e) => (kept[e.categoryId] ?? 0) > 0).map((e) => [e.categoryId, Math.min(e.gap, kept[e.categoryId]!)]))
  const keptTotal = Object.values(keptChosen).reduce((a, b) => a + b, 0)
  const toShields = Math.max(0, lootAmount - next - goalsTotal - keptTotal)
  const overLoot = next + goalsTotal + keptTotal > lootAmount
  usePlusFanfare(brief)
  return (
    <Panel title={`Podsumowanie miesiąca – ${monthLabel(brief.month)}${brief.month !== shown ? ' (ostatni zamknięty miesiąc)' : ''}`} testId="month-debrief">
      <div className="flex flex-col gap-2 text-[12px]">
        {/* The month shown is another one (AP-24, PM sp. 4): this month's or a month ahead's plan beside the last month closed. */}
        {brief.month !== shown && (
          <p className="text-[12px] text-dim" data-testid="month-debrief-other">
            {upperFirst(monthLabel(shown))} {shown > fleet.month ? 'jeszcze się nie zaczął' : 'trwa'} – tu podsumowanie ostatniego zamkniętego miesiąca; podsumowanie {monthGenLabel(shown)} po jego końcu.
          </p>
        )}
        {brief.plus === true && (
          <div className="rounded-lg bg-tint px-4 py-3" data-testid="month-plus">
            <div className="text-[14px] font-semibold text-accent">Miesiąc zamknięty na plus</div>
            <div className="text-[13px] text-muted">
              {brief.energy
                ? `Wydatki ${zl(brief.energy.used)} nie przekroczyły budżetu miesiąca ${zl(brief.energy.budget)}.`
                : `Koszty netto ${zl(brief.costs)} nie przekroczyły pensji ${zl(brief.salary ?? 0)}.`}
            </div>
          </div>
        )}
        {brief.plus === false && (
          <div className="text-[13px] text-warn" data-testid="month-minus">
            {brief.energy
              ? `Budżet miesiąca wyczerpany: ${zl(-brief.energy.result)} ponad budżet ${zl(brief.energy.budget)} poszło z bufora.`
              : `Koszty netto ${zl(brief.costs)} – ponad pensję ${zl(brief.salary ?? 0)} o ${zl(brief.costs - (brief.salary ?? 0))}.`}
          </div>
        )}
        {brief.plus === null && <div className="text-[13px] text-dim">{brief.salary ? 'Miesiąc trwa – wynik po jego końcu.' : `Bez pensji w tym miesiącu – nie ma z czym porównać kosztów (${zl(brief.costs)}).`}</div>}
        <FuelLine month={brief.month} fleet={fleet} running={!brief.ended} />
        <CushionLine month={brief.month} />
        {brief.energy && (
          <div className="flex flex-col" data-testid="debrief-energy">
            <Row
              label="Budżet miesiąca"
              sub={`pensja ${zl(brief.energy.salary)}${brief.energy.sinking ? ` − odkładki ${zl(brief.energy.sinking)}` : ''}${brief.energy.rates ? ` − raty celów ${zl(brief.energy.rates)}` : ''}${brief.energy.loot ? ` + nadwyżka ${zl(brief.energy.loot)}` : ''}`}
              value={zl(brief.energy.budget)}
            />
            <Row label="Wydane z budżetu (i ponad niego z bufora)" value={zl(brief.energy.used)} />
            <Row label="Koszty netto miesiąca" sub="z opłatami z odkładek, bez rat odkładek" value={zl(brief.costs)} />
          </div>
        )}
        <div className="flex flex-col">
          <Row label="Stałe koszty i odkładki" value={zl(brief.cargo)} />
          {/* The briefing's „za mało w zbiorniku” kept in the month's debriefing (LA sp. 5). */}
          {brief.tanksShort.map((s) => (
            <Row
              key={s.containerId}
              label={<span className="text-warn">Za mało w odkładce {containerName(s.containerId)}</span>}
              sub="brak zapłacony z budżetu (pensji miesiąca)"
              value={zl(s.amount)}
              testId="debrief-tank-short"
            />
          ))}
          {brief.financed.length > 0 && (
            <Row
              label={`Sfinansowane przez domowników (${brief.financed.map((f) => memberName(f.memberId, members)).join(', ')}) – nie Twoje koszty`}
              value={zl(brief.financed.reduce((a, f) => a + f.amount, 0))}
              testId="debrief-financed"
            />
          )}
          {brief.uncategorized > 0 && <Row label="Bez kategorii" sub="liczy się do puli codziennej" value={zl(brief.uncategorized)} />}
          {brief.daily && (
            <Row label="Pula codzienna (koperty codzienne, nadwyżka i bez kategorii)" sub={`${zl(brief.daily.spent)} z ${zl(brief.daily.limit)}`} value={<Gap value={brief.daily.gap} />} testId="debrief-daily" />
          )}
          {brief.envelopes.map((e) => (
            <Row
              key={e.categoryId}
              label={cats.label(e.categoryId)}
              sub={`${zl(e.spent)} z ${zl(e.limit)}${e.extra ? ` (w tym ${e.extra > 0 ? '+' : '−'}${zl(Math.abs(e.extra))} zapasu i pokryć)` : ''}`}
              value={<Gap value={e.gap} />}
              testId="debrief-envelope"
            />
          ))}
          {brief.outside.length > 0 && <OutsideRow outside={brief.outside} label={cats.label} />}
          <p className="text-[12px] text-dim">Plan a wykonanie kopert: różnica między planem a faktem (+ zostało, − ponad plan).</p>
        </div>
        <div className="border-t border-line pt-1.5" data-testid="loot">
          <span className="label">Podział nadwyżki</span>
          {brief.loot == null ? (
            <p className="text-[13px] text-dim">Nadwyżkę (niewydany budżet) policzymy po końcu miesiąca.</p>
          ) : decision && !editingLoot ? (
            <div className="flex flex-col gap-1">
              <LootDecided month={brief.month} decision={decision} fleet={fleet} />
              {canEditLoot && (
                <button
                  type="button"
                  className="self-start text-[13px] text-accent hover:underline"
                  onClick={() => {
                    setLoot({ next: decision.nextMonth, goals: { ...decision.goals }, envelopes: { ...(decision.envelopes ?? {}) } })
                    setEditingLoot(true)
                  }}
                  data-testid="debriefing-edit-loot"
                >
                  Zmień podział nadwyżki
                </button>
              )}
            </div>
          ) : pending || editingLoot ? (
            <div className="mt-1 flex flex-col gap-1.5">
              <div className="text-[13px] text-muted">
                Do podziału: <span className="num text-fg-strong">{zl(lootAmount)}</span>
                {pending ? ` – decyzja do ${dayLabel(deadline)}, potem trafi do bufora.` : ' – zmiana podziału nadwyżki.'}
              </div>
              <div className="flex items-center gap-2">
                <span className="w-[150px] text-muted">na następny miesiąc</span>
                <AmountField className="w-[110px]" value={next} onChange={(v) => setNext(Math.min(lootAmount, v ?? 0))} aria-label="Na następny miesiąc" data-testid="loot-next" />
              </div>
              {offered.map((g) => (
                <div key={g.id} className="flex items-center gap-2">
                  <span className="w-[150px] truncate text-muted">cel: {g.name}</span>
                  <AmountField className="w-[110px]" value={goals[g.id] ?? 0} onChange={(v) => setGoals({ ...goals, [g.id]: v ?? 0 })} aria-label={`Cel ${g.name}`} />
                </div>
              ))}
              {spare.map((e) => (
                <div key={e.categoryId} className="flex items-center gap-2" data-testid="loot-envelope" data-name={cats.label(e.categoryId)}>
                  <span className="w-[150px] truncate text-muted" title={`Zostaje w kopercie na ${monthLabel(addMonths(brief.month, 1))} – jej limit wzrośnie (zapas ${zl(e.gap)})`}>
                    zapas: {cats.label(e.categoryId)}
                  </span>
                  <AmountField className="w-[110px]" value={kept[e.categoryId] ?? 0} onChange={(v) => setKept({ ...kept, [e.categoryId]: Math.min(e.gap, v ?? 0) })} aria-label={`Zapas koperty ${cats.label(e.categoryId)}`} data-testid="loot-envelope-input" />
                  <span className="text-[12px] text-dim">do {zl(e.gap)}</span>
                </div>
              ))}
              <Row label="do bufora (reszta)" value={zl(toShields)} />
              {/* What the confirmation does, in one line (UX-8) – or why it cannot (the button off says it beside it). */}
              <p className={cx('text-[13px]', overLoot ? 'text-down' : 'text-muted')} data-testid="loot-summary" data-state={overLoot ? 'over' : 'ok'}>
                {overLoot
                  ? `Podział przekracza nadwyżkę o ${zl(next + goalsTotal + keptTotal - lootAmount)} – zmniejsz kwoty.`
                  : `Po zatwierdzeniu: ${lootSplitText({ goals: goalsTotal, envelopes: keptTotal, nextMonth: next, shields: toShields })}.`}
              </p>
              <div className="flex items-center gap-2">
                <button
                  className="btn btn-accent"
                  disabled={readOnly || overLoot}
                  onClick={() => {
                    // „Cofnij” in the toast gives the split typed back to the form (the draft a decision clears).
                    const typed = loot
                    if (decideLoot(brief.month, lootAmount, { nextMonth: next, goals: chosen, envelopes: keptChosen }, () => setLoot(typed))) setEditingLoot(false)
                  }}
                  data-testid="loot-confirm"
                >
                  Zatwierdź podział nadwyżki
                </button>
                {editingLoot && (
                  <button type="button" className="btn" onClick={() => setEditingLoot(false)}>
                    Anuluj
                  </button>
                )}
              </div>
            </div>
          ) : brief.loot > 0 ? (
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-[13px] text-muted">Nadwyżka {zl(brief.loot)} bez decyzji do {dayLabel(deadline)} – trafiła do bufora.</p>
              {canEditLoot && (
                <button
                  type="button"
                  className="text-[13px] text-accent hover:underline"
                  onClick={() => setEditingLoot(true)}
                  data-testid="debriefing-edit-loot"
                >
                  Zmień podział nadwyżki
                </button>
              )}
            </div>
          ) : (
            <p className="text-[13px] text-dim">Budżet wydany do końca – bez nadwyżki.</p>
          )}
        </div>
        {decision && <Badge tone="accent">zamknięty</Badge>}
      </div>
    </Panel>
  )
}

/**
 * The loot's split as the engine made it (B10): the loot now (a late import changes it) by the decision – the goals
 * first, the next month, the rest to the shields; a decision after the 7th came too late (all to the shields).
 */
function LootDecided({ month, decision, fleet }: { month: string; decision: NonNullable<MonthPlan['loot']>; fleet: FleetState }) {
  const applied = lootApplied(fleet.log, month)
  const decidedOn = warsawNow(decision.decidedAt).date
  const goals = Object.values(decision.goals).reduce((a, b) => a + b, 0)
  const envelopes = Object.values(decision.envelopes ?? {}).reduce((a, b) => a + b, 0)
  const decided = decision.shields + decision.nextMonth + goals + envelopes
  const shown = applied ?? { amount: decided, shields: decision.shields, nextMonth: decision.nextMonth, goals, envelopes }
  const late = decidedOn > lootDeadline(month)
  // One rule with the debriefing of the reports (AP-24): the loot changed after the decision.
  const changed = lootChange(decision, applied)
  return (
    <p className="text-[13px] text-muted" data-testid="loot-decided">
      Decyzja z {plDate(decidedOn)}: bufor {zl(shown.shields)}, następny miesiąc {zl(shown.nextMonth)}
      {shown.goals ? `, cele ${zl(shown.goals)}` : ''}
      {shown.envelopes ? `, zapas kopert ${zl(shown.envelopes)}` : ''}.
      {changed ? (
        <span className="block text-warn" data-testid="loot-changed">
          Nadwyżka zmieniła się po decyzji (było {zl(changed.decided)}, jest {zl(changed.now)}) – podział przeliczony: cele, następny miesiąc, reszta do bufora.
        </span>
      ) : late && applied ? (
        <span className="block text-dim">Decyzja zapisana po {dayLabel(lootDeadline(month))}.</span>
      ) : null}
    </p>
  )
}

/** „Miesiąc zamknięty na plus” plays its sound once per month on this computer. */
function usePlusFanfare(brief: Debriefing): void {
  useEffect(() => {
    if (brief.plus !== true) return
    const key = `fi.month.plus.${brief.month}`
    try {
      if (localStorage.getItem(key)) return
      localStorage.setItem(key, '1')
    } catch {
      return
    }
    playSound('plus')
  }, [brief.month, brief.plus])
}
