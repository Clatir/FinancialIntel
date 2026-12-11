/**
 * Wywiad (1.8.0): the course for 12 months (F27 – three courses by the income: without the payouts from XTB, the median,
 * the average) and the maneuvers' simulator (F35 – „co jeśli”: the same course with a changed input side by side; nothing
 * is stored, „Zastosuj” only where it is an ordinary edit – the salary of a month on).
 */
import { useMemo } from 'react'
import { addMonths } from '@shared/calc/dates'
import { course, COURSE_KINDS, COURSE_LABEL, courseIncome, courseInputOf, maneuver, MANEUVER_GOAL, type Course, type CourseInput, type CourseKind, type Maneuver } from '@shared/calc/course'
import { SHIP_CLASS_LABEL, shipClass, type FleetState } from '@shared/calc/fleet'
import { CAP_REASON } from '@shared/calc/why'
import { rangeText } from '@shared/format'
import { AmountField, MonthField, plnText } from '../../components/fields'
import { Field, NumberField, Panel, Segmented, Toggle, cx } from '../../components/ui'
import { useData } from '../../store/data'
import { useDraft } from '../../store/drafts'
import { useTapOnce } from '../../lib/useTapGuard'
import { useRecordList } from '../../store/records'
import { toast } from '../../store/ui'
import { monthLabel, plMonth } from '../../lib/format'
import { useCargoStatuses } from '../cargo/status'
import { setSalary } from '../month/actions'
import { MANEUVER_MONTHS, rebaseManeuverMonths } from './maneuverMonths'

const zl = (g: number) => `${plnText(g)} zł`
const mm = (m: string | null) => (m ? plMonth(m) : '—')
/** A month of the course: this month – „teraz” (a layer or a goal full now, PR sp. 8). */
const eta = (m: string | null, now: string) => (m === now ? 'teraz' : mm(m))
const monthsText = (v: readonly string[]) => (v.length ? v.map(mm).join(', ') : 'nie')
const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/
/**
 * The course's input from the engine's state now and the records (`courseInputOf`): the plans, the buoys, the loans – and
 * the fees still due this month (AP-10's state, as Ładownia has it): the month's rest pays them from its energy (T390).
 */
export function useCourseInput(fleet: FleetState | null): CourseInput | null {
  const settings = useData((s) => s.fi?.settings ?? null)
  const plans = useRecordList('months')
  const goals = useRecordList('goals')
  const scheduled = useRecordList('scheduled')
  const transactions = useRecordList('transactions')
  const containers = useRecordList('containers')
  const cargo = useCargoStatuses()
  // The containers (T486): a taken loan's one pays its installments – the months spend the average without them.
  return useMemo(
    () => (fleet && settings ? courseInputOf(fleet, { settings, plans, goals, scheduled, transactions, cargo, containers }) : null),
    [fleet, settings, plans, goals, scheduled, transactions, cargo, containers]
  )
}

/**
 * This month's rest over its energy (T390): „Resztka miesiąca: koperty i opłaty 3 500,00 zł ponad energię miesiąca
 * (pensja częściowa) – z osłon, brakuje 3 500,00 zł.”; null – the month's energy pays it.
 */
function restText(c: Course, fleet: FleetState): string | null {
  if (!c.rest.overEnergy) return null
  const why = fleet.daily?.cap ? ` (${CAP_REASON[fleet.daily.cap.why]})` : ''
  const lack = c.rest.short ? `, brakuje ${zl(c.rest.short)}` : ''
  return `Resztka miesiąca: koperty i opłaty ${zl(c.rest.overEnergy)} ponad budżet miesiąca${why} – z bufora${lack}.`
}

export function CoursePanel({ fleet, input }: { fleet: FleetState; input: CourseInput | null }) {
  const courses = useMemo(() => (input ? COURSE_KINDS.map((k) => course({ ...input, income: courseIncome(fleet.incomeStats, k) }, k)) : []), [input, fleet.incomeStats])
  // The month's rest is the same in each course (the income starts next month).
  const rest = courses[0] ? restText(courses[0], fleet) : null
  return (
    <Panel title="Prognoza na 12 miesięcy" testId="intel-course">
      {!input ? (
        <span className="text-[12px] text-muted">Prognoza policzy się po starcie budżetu.</span>
      ) : (
        <div className="flex flex-col gap-2 text-[12px]">
          <table className="w-full text-[11.5px]" data-testid="intel-course-summary">
            <thead>
              <tr className="text-dim">
                <th className="py-0.5 text-left font-normal" />
                {courses.map((c) => (
                  <th key={c.kind} className="text-right font-normal" title={`Wpływy ${zl(c.income)} miesięcznie`}>
                    {COURSE_LABEL[c.kind]}
                    <span className="block num">{zl(c.income)}/mies.</span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              <SummaryRow label="Bufor pełny" values={courses.map((c) => eta(c.shieldsFull, input.month))} testId="intel-course-shields-full" />
              <SummaryRow label="Fundusz pełny" values={courses.map((c) => eta(c.hullFull, input.month))} testId="intel-course-hull-full" />
              {input.goals
                .filter((g) => g.target > 0)
                .map((g) => (
                  <SummaryRow key={g.id} label={`Cel: ${g.name}`} values={courses.map((c) => (c.goalEta[g.id] ? eta(c.goalEta[g.id]!, input.month) : 'poza prognozą'))} late={courses.map((c) => !!g.deadline && (c.goalEta[g.id] ?? '9999-99') > g.deadline)} />
                ))}
              <SummaryRow label="Bufor poniżej minimum" values={courses.map((c) => monthsText(c.belowMin))} late={courses.map((c) => c.belowMin.length > 0)} testId="intel-course-below" />
              <SummaryRow label="Pensja z funduszu" values={courses.map((c) => monthsText(c.fromHull))} late={courses.map((c) => c.fromHull.length > 0)} />
              {/* AF-32: neither the shields nor the hull pay the salary whole – Mostek's „Pensja częściowa” (red alarm). */}
              <SummaryRow label="Pensja częściowa" values={courses.map((c) => monthsText(c.partial))} late={courses.map((c) => c.partial.length > 0)} testId="intel-course-partial" />
              <SummaryRow
                label="Brakuje na koszty"
                values={courses.map((c) => (c.short ? zl(c.short) : 'nie'))}
                late={courses.map((c) => c.short > 0)}
                title="Koszty po średniej i płatności ponad bufor, fundusz i wpływy miesiąca – razem w resztce tego miesiąca (koperty i opłaty ponad budżet miesiąca) i w 12 kolejnych; bufor nie schodzi poniżej zera"
                testId="intel-course-short"
              />
            </tbody>
          </table>
          {/* The month's rest over its energy (AP-13 – T390): Mostek's „Energia dziś … – pensja częściowa” in the course. */}
          {rest && (
            <span className="text-[11.5px] text-accent" data-testid="intel-course-rest">
              {rest}
            </span>
          )}
          <table className="w-full text-[11.5px]" data-testid="intel-course-months">
            <thead>
              <tr className="text-dim">
                <th className="py-0.5 text-left font-normal">Miesiąc</th>
                {courses.map((c) => (
                  <th key={c.kind} className="text-right font-normal" data-testid="intel-course-months-head" data-kind={c.kind}>
                    {COURSE_LABEL[c.kind]}
                    <span className="block text-[10.5px]">bufor · fundusz</span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {courses[0]?.months.map((m, i) => (
                <tr key={m.month} className="border-t border-line/50">
                  <td className="py-0.5 text-muted">{monthLabel(m.month).slice(0, 3)} {m.month.slice(2, 4)}</td>
                  {courses.map((c) => {
                    const x = c.months[i]!
                    const tip = [`Najniżej w miesiącu ${zl(x.low)}${x.belowMin ? ' – bufor poniżej minimum' : ''}`]
                    if (x.partial) tip.push(`Pensja częściowa – brakuje ${zl(x.partial)}`)
                    if (x.short) tip.push(`Brakuje ${zl(x.short)} na koszty i płatności miesiąca`)
                    return (
                      <td key={c.kind} className={cx('num text-right', (x.belowMin || x.short > 0) && 'text-accent')} title={tip.join('. ')} data-short={x.short || undefined}>
                        {plnText(x.shields)} · <span className="text-muted">{plnText(x.hull)}</span>
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
          <span className="text-[11px] text-dim">
            Pensja z bufora 1. dnia (brakuje – z funduszu, a bez obu – pensja częściowa), koszty po średniej (nad pensję – z bufora, nigdy poniżej zera: reszta to „brakuje na koszty”), wpływy z podziału: bufor
            → fundusz → cele; pozycje planowane, spodziewane spłaty i raty pożyczek wziętych w swoich miesiącach (średnie koszty bez rat). Resztka tego miesiąca: koperty i opłaty jeszcze do zapłaty z budżetu miesiąca, ponad niego – z bufora. Fundusz od 99 % celu liczy się jako
            pełny. Wpływy: mediana albo średnia z 12 miesięcy (panel Przychody).
          </span>
        </div>
      )}
    </Panel>
  )
}

function SummaryRow({ label, values, late, title, testId }: { label: string; values: string[]; late?: boolean[]; title?: string; testId?: string }) {
  return (
    <tr className="border-t border-line/50" data-testid={testId}>
      <td className="py-0.5 text-muted" title={title}>
        {label}
      </td>
      {values.map((v, i) => (
        <td key={i} className={cx('num text-right', late?.[i] ? 'text-accent' : 'text-fg-strong')}>
          {v}
        </td>
      ))}
    </tr>
  )
}

interface Form {
  salary: number | null
  salaryFrom: string
  purchase: number | null
  purchaseMonth: string
  purchaseFrom: string
  noXtb: number | null
  costsPct: number | null
  goalName: string
  goalTarget: number | null
  goalDeadline: string
  goalRate: boolean
  container: number | null
  containerCycle: number
}

/** The form as it opens – and as „wyczyść manewr” leaves it (WY sp. 3: every field, the goal's name and term too). */
const blankForm = (month: string): Form => ({
  salary: null,
  salaryFrom: addMonths(month, 1),
  purchase: null,
  purchaseMonth: month,
  purchaseFrom: 'shields',
  noXtb: null,
  costsPct: null,
  goalName: '',
  goalTarget: null,
  goalDeadline: '',
  goalRate: false,
  container: null,
  containerCycle: 1
})

/** Anything typed or chosen beyond the blank form. */
const formChanged = (f: Form, blank: Form) => (Object.keys(blank) as Array<keyof Form>).some((k) => f[k] !== blank[k])

/** The form's maneuver (F35): only what is typed. */
const maneuverOf = (f: Form): Maneuver => ({
  salary: f.salary ? { amount: f.salary, from: f.salaryFrom } : null,
  purchase: f.purchase ? { amount: f.purchase, month: f.purchaseMonth, from: f.purchaseFrom } : null,
  noXtbMonths: f.noXtb || null,
  costsPct: f.costsPct || null,
  goal: f.goalTarget ? { name: f.goalName, target: f.goalTarget, deadline: MONTH_RE.test(f.goalDeadline) ? f.goalDeadline : null, rate: f.goalRate } : null,
  container: f.container ? { amount: f.container, cycleMonths: f.containerCycle } : null
})

const rangeClass = (r: number | null) => (r == null ? '—' : `${rangeText(r)} · ${classOf(r)}`)

const classOf = (range: number | null) => (range == null ? '—' : SHIP_CLASS_LABEL[shipClass(range)])

export function ManeuverPanel({ fleet, input }: { fleet: FleetState; input: CourseInput | null }) {
  // The salary written once however the finger taps (the phone).
  const tap = useTapOnce()
  // The form is a draft (AP-8, UX-17): leaving Wywiad – or just another tab – loses nothing typed.
  const [kind, setKind, clearKind] = useDraft<CourseKind>('intel.maneuver-kind', () => 'median')
  const [stored, setF, clearForm] = useDraft<Form>('intel.maneuver', () => blankForm(fleet.month))
  // After the month changes the stored months move into the range the selects offer (the typed amounts stay).
  const f = useMemo(() => rebaseManeuverMonths(stored, fleet.month), [stored, fleet.month])
  const set = (p: Partial<Form>) => setF((x) => ({ ...rebaseManeuverMonths(x, fleet.month), ...p }))
  const m = useMemo(() => maneuverOf(f), [f])
  const changed = formChanged(f, blankForm(fleet.month))
  const [before, after] = useMemo(() => {
    if (!input) return [null, null]
    const base = { ...input, income: courseIncome(fleet.incomeStats, kind) }
    return [course(base, kind), course(maneuver(base, m), kind)]
  }, [input, fleet.incomeStats, kind, m])
  const months = Array.from({ length: MANEUVER_MONTHS + 1 }, (_, i) => addMonths(fleet.month, i))
  return (
    <Panel title="Symulator zmian" testId="intel-maneuver">
      {!input || !before || !after ? (
        <span className="text-[12px] text-muted">Symulator ruszy po starcie budżetu.</span>
      ) : (
        <div className="flex flex-col gap-2 text-[12px]">
          <div className="flex items-center gap-2">
            <span className="text-muted">Prognoza</span>
            <Segmented size="sm" value={kind} onChange={setKind} options={COURSE_KINDS.map((k) => ({ value: k, label: COURSE_LABEL[k] }))} aria-label="Prognoza symulatora" />
          </div>
          <Field label="Pensja" labelWidth={130}>
            <div className="flex items-center gap-2">
              <AmountField className="h-[24px] w-[100px]" value={f.salary} allowEmpty onChange={(salary) => set({ salary })} aria-label="Nowa pensja" data-testid="maneuver-salary" />
              <span className="text-muted">od</span>
              <MonthSelect value={f.salaryFrom} months={months.slice(1)} onChange={(salaryFrom) => set({ salaryFrom })} label="Pensja od miesiąca" />
            </div>
          </Field>
          <Field label="Zakup" labelWidth={130}>
            <div className="flex items-center gap-2">
              <AmountField className="h-[24px] w-[100px]" value={f.purchase} allowEmpty onChange={(purchase) => set({ purchase })} aria-label="Kwota zakupu" data-testid="maneuver-purchase" />
              <MonthSelect value={f.purchaseMonth} months={months} onChange={(purchaseMonth) => set({ purchaseMonth })} label="Miesiąc zakupu" />
              <select className="input h-[24px]" value={f.purchaseFrom} onChange={(e) => set({ purchaseFrom: e.currentTarget.value })} aria-label="Zakup z" data-testid="maneuver-purchase-from">
                <option value="shields">z bufora</option>
                {input.goals.map((g) => (
                  <option key={g.id} value={g.id}>
                    z celu {g.name}
                  </option>
                ))}
              </select>
            </div>
          </Field>
          <Field label="Bez wypłat z XTB" labelWidth={130} hint="Przez tyle miesięcy od następnego.">
            <NumberField className="h-[24px] w-[60px]" value={f.noXtb} decimals={0} step={1} range={[0, 12]} isValid={(v) => v == null || (v >= 0 && v <= 12)} onChange={(noXtb) => set({ noXtb })} aria-label="Miesiące bez wypłat z XTB" data-testid="maneuver-noxtb" />
          </Field>
          <Field label="Koszty wyższe o" labelWidth={130} hint={input.costs == null ? 'Średnie koszty jeszcze nieznane (bez pełnego miesiąca) – prognoza liczy wydatki jako pensję; zmiana kosztów i stała opłata bez skutku.' : undefined}>
            <div className="flex items-center gap-1">
              <NumberField className="h-[24px] w-[60px]" value={f.costsPct} decimals={0} step={5} range={[-50, 200]} isValid={(v) => v == null || (v >= -50 && v <= 200)} onChange={(costsPct) => set({ costsPct })} aria-label="Koszty wyższe o procent" data-testid="maneuver-costs" />
              <span className="text-muted">%</span>
            </div>
          </Field>
          <Field label="Nowy cel" labelWidth={130}>
            <div className="flex flex-wrap items-center gap-2">
              <input className="input h-[24px] w-[110px]" value={f.goalName} maxLength={80} placeholder="nazwa" onChange={(e) => set({ goalName: e.currentTarget.value })} aria-label="Nazwa nowego celu" data-testid="maneuver-goal-name" />
              <AmountField className="h-[24px] w-[100px]" value={f.goalTarget} allowEmpty onChange={(goalTarget) => set({ goalTarget })} aria-label="Kwota nowego celu" data-testid="maneuver-goal" />
              <MonthField className="h-[24px] w-[124px]" value={f.goalDeadline || null} allowEmpty onChange={(goalDeadline) => set({ goalDeadline: goalDeadline ?? '' })} aria-label="Termin nowego celu" data-testid="maneuver-goal-deadline" />
              <Toggle checked={f.goalRate} onChange={(goalRate) => set({ goalRate })} label="rata z pensji" data-testid="maneuver-goal-rate" />
            </div>
          </Field>
          <Field label="Nowa stała opłata" labelWidth={130}>
            <div className="flex items-center gap-2">
              <AmountField className="h-[24px] w-[100px]" value={f.container} allowEmpty onChange={(container) => set({ container })} aria-label="Kwota nowej stałej opłaty" data-testid="maneuver-container" />
              <span className="text-muted">co</span>
              <NumberField className="h-[24px] w-[50px]" value={f.containerCycle} decimals={0} step={1} range={[1, 60]} isValid={(v) => v != null && v >= 1 && v <= 60} onChange={(v) => v != null && set({ containerCycle: v })} aria-label="Cykl nowej stałej opłaty" />
              <span className="text-muted">mies.</span>
            </div>
          </Field>
          <table className="w-full text-[11.5px]" data-testid="maneuver-result">
            <thead>
              <tr className="text-dim">
                <th className="py-0.5 text-left font-normal" />
                <th className="text-right font-normal" title="Stan teraz – zasięg jak na Pulpicie; daty z prognozy bez zmiany">
                  teraz
                </th>
                <th className="text-right font-normal">po zmianie</th>
              </tr>
            </thead>
            <tbody>
              {/* AF-33: „teraz” is the engine's range now – Mostek's; the month's rest (its plan over the month's energy – T390,
                  the buoys, the repayments) apart. */}
              <Compare label="Zasięg i klasa" a={before.rangeNow} b={after.rangeNow} text={rangeClass} worse={(a, b) => (b ?? 0) < (a ?? 0)} testId="maneuver-range" />
              {(rangeClass(before.rangeRest) !== rangeClass(before.rangeNow) || rangeClass(after.rangeRest) !== rangeClass(after.rangeNow)) && (
                <Compare
                  label="Zasięg po resztce miesiąca"
                  title="Po kopertach i opłatach tego miesiąca ponad budżet miesiąca (z bufora), otwartych pozycjach planowanych i spodziewanych spłatach pożyczek udzielonych (zaległa – w tym miesiącu); od tego stanu liczy się prognoza"
                  a={before.rangeRest}
                  b={after.rangeRest}
                  text={rangeClass}
                  worse={(a, b) => (b ?? 0) < (a ?? 0)}
                  testId="maneuver-range-rest"
                />
              )}
              <Compare label="Bufor pełny" a={before.shieldsFull} b={after.shieldsFull} text={(v) => eta(v, input.month)} worse={(a, b) => (b ?? '9999') > (a ?? '9999')} testId="maneuver-shields-full" />
              <Compare label="Fundusz pełny" a={before.hullFull} b={after.hullFull} text={(v) => eta(v, input.month)} worse={(a, b) => (b ?? '9999') > (a ?? '9999')} />
              {[...input.goals, ...(m.goal ? [{ id: MANEUVER_GOAL, name: m.goal.name || 'nowy cel' }] : [])].map((g) => (
                <Compare key={g.id} label={`Cel: ${g.name}`} a={before.goalEta[g.id] ?? null} b={after.goalEta[g.id] ?? null} text={(v) => (v ? eta(v, input.month) : 'poza prognozą')} worse={(a, b) => (b ?? '9999') > (a ?? '9999')} />
              ))}
              <Compare label="Bufor poniżej minimum" a={before.belowMin} b={after.belowMin} text={monthsText} worse={(a, b) => b.length > a.length} testId="maneuver-below" />
              <Compare label="Pensja z funduszu" a={before.fromHull} b={after.fromHull} text={monthsText} worse={(a, b) => b.length > a.length} />
              <Compare label="Pensja częściowa" a={before.partial} b={after.partial} text={monthsText} worse={(a, b) => b.length > a.length} testId="maneuver-partial" />
              <Compare label="Brakuje na koszty" a={before.short} b={after.short} text={(v) => (v ? zl(v) : 'nie')} worse={(a, b) => b > a} testId="maneuver-short" />
            </tbody>
          </table>
          <div className="flex items-center gap-2">
            {m.salary && (
              <button
                className="btn h-[24px]"
                onClick={() =>
                  tap('maneuver-apply-salary', () => {
                    setSalary(m.salary!.from, m.salary!.amount)
                    toast(`Pensja ${zl(m.salary!.amount)} od ${mm(m.salary!.from)} w planie miesiąca.`, 'success')
                  })
                }
                data-testid="maneuver-apply-salary"
              >
                Zastosuj pensję od {mm(m.salary.from)}
              </button>
            )}
            {changed && (
              <button className="whitespace-nowrap text-[11.5px] text-muted hover:text-fg-strong" onClick={() => {
                  clearForm()
                  clearKind()
                }} data-testid="maneuver-clear">
                wyczyść zmianę
              </button>
            )}
          </div>
          <span className="text-[11px] text-dim">Symulacja – nic się nie zapisuje; plan miesiąca zmienia tylko „Zastosuj pensję”.</span>
        </div>
      )}
    </Panel>
  )
}

function MonthSelect({ value, months, onChange, label }: { value: string; months: string[]; onChange: (m: string) => void; label: string }) {
  return (
    <select className="input h-[24px]" value={value} onChange={(e) => onChange(e.currentTarget.value)} aria-label={label}>
      {months.map((m) => (
        <option key={m} value={m}>
          {mm(m)}
        </option>
      ))}
    </select>
  )
}

function Compare<T>({ label, title, a, b, text, worse, testId }: { label: string; title?: string; a: T; b: T; text: (v: T) => string; worse: (a: T, b: T) => boolean; testId?: string }) {
  const ta = text(a)
  const tb = text(b)
  return (
    <tr className="border-t border-line/50" data-testid={testId}>
      <td className="py-0.5 text-muted" title={title}>
        {label}
      </td>
      <td className="num text-right">{ta}</td>
      <td className={cx('num text-right', tb !== ta && (worse(a, b) ? 'text-accent' : 'text-fg-strong'))}>{tb}</td>
    </tr>
  )
}
