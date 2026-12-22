/**
 * The forecast for years (1.17.0, AP-44 – „Prognoza wieloletnia”; D99: without IKE / IKZE / PPK – F32 rejected, D88):
 * the budget's money year by year in three scenarios – the cautious, the base and the optimistic one –, deterministic.
 * Nothing is stored but the scenarios' assumptions (`settings.intel.forecast`, T488); the trading is not FI's – the
 * ICTTJ deliveries are only the captain's assumption, never read from ICTTJ (CLAUDE.md, the ICTTJ boundary).
 *
 * T485: its first year IS the course for 12 months (`calc/course.ts` – one input, `courseInputOf`: the engine's state
 * now, this month's rest from its energy, the buoys, the loans given), the income from work at its median (the course
 * „bez wypłat z XTB”) and the deliveries the scenario assumes; each later year runs the same months' rules from where the
 * year before ended, with that year's assumptions: the income from work × the wages' growth, the costs and the plan's
 * salary (it pays them) × the inflation, the deliveries a year ÷ 12 a month, the one-off expenses in the year's last
 * month from the shields (in today's prices – × the inflation), the buoys in their months (a yearly one every year –
 * a payment the 12-month average holds already never, `yearlyInAverage`, T652; out and in apart – `BuoyFlow`, T623).
 *
 * T486: the loans by their schedules (the course's `loanFlows`, every year – R2 review 2) – a given loan's installments
 * come back in their months (the receivable falls by them), a taken loan's leave the money in their months every year,
 * the first one too (a loan op from the shields or its cargo container from the month's energy, „własna rata”), the
 * months spend the costs without the share the average holds of the loans' containers (`CourseInput.loanCosts`) – never
 * paid twice, nor after the last installment, nor never; the hull's target and the range read the average whole × the
 * inflation every year, as year 1 (Mostek's) – no jump at a year's boundary.
 *
 * T487: the net worth at each year's end – as the year's review counts it (F24): the money on the accounts (the course's
 * shields, hull and goals, the rest of the layers as they are now, less what this month still spends from the energy and
 * the tanks, less the tax reserve – PIT-38 is paid within the year), the receivables (the household's balance as now,
 * the loans given still open), less the debt (the taken loans after their installments) and less what the money lacked
 * so far (the course's `short`: its months end the shields at zero, the lack is the captain's anyway). Pure.
 */
import type { Scheduled, Transaction } from '../schema/records'
import { FORECAST_SCENARIOS, forecastAssumptionsSchema, type ForecastAssumptions, type ForecastScenario, type ForecastSettings } from '../schema/budget'
import type { CargoStatus } from './cargoStatus'
import { addBuoy, COURSE_MONTHS, course, courseIncome, feesDue, restEnergy, yearlyInAverage, type BuoyFlow, type Course, type CourseInput, type CourseMonth } from './course'
import { addMonths, lastDayOf, monthOf } from './dates'
import type { FleetState } from './fleet'
import { sum } from './operations'
import { openDays, scheduledDays } from './scheduled'

export { FORECAST_SCENARIOS, type ForecastAssumptions, type ForecastScenario }

/** The longest forecast, in years. */
export const FORECAST_YEARS = 10

export const SCENARIO_LABEL: Record<ForecastScenario, string> = { cautious: 'ostrożny', base: 'bazowy', optimistic: 'optymistyczny' }

/**
 * Each scenario's assumptions until the captain changes them (T488): the wages' growth and the inflation in % a year
 * (nominal), no deliveries from ICTTJ, no one-off expenses.
 */
export const FORECAST_DEFAULTS: Readonly<Record<ForecastScenario, ForecastAssumptions>> = {
  cautious: { wages: 0, inflation: 5, deliveries: 0, oneOff: 0 },
  base: { wages: 4, inflation: 3, deliveries: 0, oneOff: 0 },
  optimistic: { wages: 7, inflation: 2.5, deliveries: 0, oneOff: 0 }
}

/** The four assumptions' keys: a scenario's other fields are a newer version's – kept as they are (T488). */
export const ASSUMPTION_KEYS = ['wages', 'inflation', 'deliveries', 'oneOff'] as const

/** A scenario as the file holds it: its four assumptions, or null – absent, or unreadable (a field out of its range). */
export function readScenario(v: unknown): ForecastAssumptions | null {
  if (v === undefined) return null
  const p = forecastAssumptionsSchema.safeParse(v)
  return p.success ? { wages: p.data.wages, inflation: p.data.inflation, deliveries: p.data.deliveries, oneOff: p.data.oneOff } : null
}

/** The assumptions in force: the saved scenario's four, else its defaults (an unreadable one – said, `unreadableScenarios`). */
export function assumptionsOf(saved: ForecastSettings | null | undefined): Record<ForecastScenario, ForecastAssumptions> {
  const out = {} as Record<ForecastScenario, ForecastAssumptions>
  for (const s of FORECAST_SCENARIOS) out[s] = readScenario(saved?.[s]) ?? FORECAST_DEFAULTS[s]
  return out
}

/**
 * The scenarios saved but unreadable (R2 review – AP-15, T488): kept in the file as they are, counted by their defaults –
 * the screen says so, never silently.
 */
export function unreadableScenarios(saved: ForecastSettings | null | undefined): ForecastScenario[] {
  return FORECAST_SCENARIOS.filter((s) => saved?.[s] !== undefined && readScenario(saved[s]) == null)
}

/** A scenario's fields beside the four (a newer version's): kept by an edit and by „domyślne” (T488). */
export function otherFieldsOf(v: unknown): Record<string, unknown> {
  if (v == null || typeof v !== 'object' || Array.isArray(v)) return {}
  return Object.fromEntries(Object.entries(v).filter(([k]) => !(ASSUMPTION_KEYS as readonly string[]).includes(k)))
}

/** The same assumptions (the screen's „domyślne” shown only when they differ). */
export const sameAssumptions = (a: ForecastAssumptions, b: ForecastAssumptions): boolean =>
  a.wages === b.wages && a.inflation === b.inflation && a.deliveries === b.deliveries && a.oneOff === b.oneOff

export interface ForecastInput {
  /** The course's input (`courseInputOf`): its first year is the course. */
  course: CourseInput
  /** The income from work a month now – the course's median of 12 months (`courseIncome`, „bez wypłat z XTB”). */
  work: number
  /** The money on the budget's accounts now (the engine's `total` – the layers' sum). */
  total: number
  /** What the tanks pay of this month's fees still due (`feesDue`) – it leaves the budget this month. */
  tanksNow: number
  /** The tax reserve (the pool „Podatek”): PIT-38's, paid within the year – not the captain's money at a year's end. */
  taxHold: number
  /** The household's balance now: what the members owe less their money held (the net worth's – F24). */
  household: number
  /** The loans given still open, and their installments not covered yet by month (a late one – this month). */
  given: { open: number; repayments: ReadonlyArray<{ month: string; amount: number }> }
  /**
   * Money of the buoys in the months after the course's year (a yearly one every year): out and in apart, as the course's
   * `extras` (T623 – an expense never cancels an income of the same month). The loans' money of every year is the
   * course's `loanFlows` (T486, R2 review 2 – an installment out never cancels a repayment in).
   */
  later: ReadonlyMap<string, BuoyFlow>
}

/**
 * The forecast's input from the engine's state now, the course's input and the records (Wywiad): the buoys of the later
 * years, the loans given, the household, the tanks' part of this month's fees (`cargo` – AP-10's state). The loans'
 * money of every year (`loanFlows`) and the taken loans' share of the average costs (`loanCosts`) are the course's.
 */
export function forecastInputOf(
  fleet: FleetState,
  input: CourseInput,
  r: { scheduled: readonly Scheduled[]; transactions: readonly Transaction[]; cargo?: readonly CargoStatus[] }
): ForecastInput {
  const yearEnd = addMonths(input.month, COURSE_MONTHS)
  const end = addMonths(input.month, COURSE_MONTHS * FORECAST_YEARS)
  const later = new Map<string, BuoyFlow>()
  const add = (month: string, v: number) => {
    if (month > yearEnd && month <= end) addBuoy(later, month, v)
  }
  // The buoys after the course's year (its own come from `courseInputOf`): their open days, a yearly one each year
  // unless the 12-month history average holds its payment already (`yearlyInAverage` – T276, T497, D112 Q4: T652; the
  // years spend that average); out and in apart (T623).
  const inAverage = yearlyInAverage(fleet, r.scheduled, r.transactions)
  for (const d of openDays(scheduledDays(r.scheduled, r.transactions, fleet.today, `${addMonths(yearEnd, 1)}-01`, lastDayOf(end))))
    if (d.scheduled.amount != null && !inAverage.has(d.scheduled.id)) add(monthOf(d.date), d.scheduled.amount)
  // The loans given still open and their installments back, by month – the receivable falls by them (the money comes back
  // by the course's `loanFlows`; a late one this month, as there). Only the ones that count (`LoanState.counts` – the
  // engine's receivables, F24; przegląd R2 grupy 2).
  const repayments: Array<{ month: string; amount: number }> = []
  let open = 0
  for (const l of fleet.loans) {
    if (l.loan.closedAt || l.loan.direction !== 'given' || !l.counts) continue
    open += l.open
    for (const i of l.left) repayments.push({ month: i.date < fleet.today ? fleet.month : monthOf(i.date), amount: i.amount })
  }
  return {
    course: input,
    work: courseIncome(fleet.incomeStats, 'noXtb').work,
    total: fleet.total,
    tanksNow: feesDue(fleet.tanks, r.cargo).tanks,
    taxHold: fleet.taxHold,
    household: fleet.household.owed - fleet.household.deposit,
    given: { open, repayments },
    later
  }
}

export interface ForecastYear {
  /** 1 … N: the year's months are the 12 after the year before (the first – the course's). */
  year: number
  /** Its last month. */
  month: string
  /** The income from work and the deliveries assumed in the year. */
  income: number
  /** The year's costs at its average (null – not known: the months spend their salary). */
  costs: number | null
  /** The one-off expenses of the year (its last month). */
  oneOff: number
  shields: number
  hull: number
  goals: number
  /** The money on the accounts at its end. */
  money: number
  /** The household's balance and the loans given still open at its end. */
  receivables: number
  /** What the taken loans still want back at its end. */
  debt: number
  /** What the money lacked in the year (the first – with this month's rest). */
  short: number
  /** The net worth at its end (T487): money + receivables − debt − every lack so far. */
  net: number
  /** The range at its end (the year's costs). */
  range: number | null
}

/** A goal bought in the forecast (W2 of the charts 6a, T828): the month its money leaves – a goal with a deadline, full, at or after it. */
export interface ForecastPurchase {
  goalId: string
  name: string
  month: string
  /** The goal's target (what it was bought for). */
  amount: number
}

export interface Forecast {
  scenario: ForecastScenario
  assumptions: ForecastAssumptions
  /** The net worth now – as the year's review counts it (F24): the accounts, the receivables, less the debt. */
  now: number
  years: ForecastYear[]
  /** Every month of the forecast: the first 12 are the course's. */
  months: CourseMonth[]
  /**
   * The net worth at each of `months`' ends (W2, T828) – the year's formula (T487) for every month, so the last month of a
   * year is `years[i].net`: what the multi-year chart draws month by month.
   */
  monthsNet: number[]
  /** The goals' purchases in the order of their months (a goal's money leaves once – T498). */
  purchases: ForecastPurchase[]
  /** Each goal's month (null – not in the forecast; full now – this month). */
  goalEta: Record<string, string | null>
  /**
   * The first month the shields fall to zero (the hull, or nothing, pays the rest of it) – this month when its rest
   * empties them (R2 review, as `shortFrom`); null – never.
   */
  shieldsEmpty: string | null
  /** The first month the money lacks (this month – its rest); null – never. */
  shortFrom: string | null
}

/** The money of the months after `from` up to `to` (`from` – the year before's last month, counted by it already). */
function between<T>(map: ReadonlyMap<string, T> | undefined, from: string, to: string): Map<string, T> {
  const out = new Map<string, T>()
  for (const [m, v] of map ?? []) if (m > from && m <= to) out.set(m, v)
  return out
}

/** The forecast of one scenario for `years` years (1 … `FORECAST_YEARS`). */
export function forecast(input: ForecastInput, scenario: ForecastScenario, a: ForecastAssumptions, years = 5): Forecast {
  const c = input.course
  const count = Math.max(1, Math.min(FORECAST_YEARS, Math.floor(years) || 1))
  // T489: each amount rounded once to the grosz from today's (a year's factor as a float, never a rounded one compounded).
  const trading = Math.round(a.deliveries / 12)
  // The money outside the course's layers stays as it is now (the tanks at a year's end where their cycle is now – the
  // fees' payments are in the average costs), less what this month still spends from the energy and the tanks, less the
  // tax reserve.
  const layers = c.shields + c.hull + sum(c.goals.map((g) => g.amount))
  // What the month's energy still pays: its plan and the hold's loan installments due (R2 review 2 – `restEnergy`).
  const rest = restEnergy(c)
  const spentNow = rest ? Math.min(rest.needs, rest.left) : 0
  const other = input.total - layers - spentNow - input.tanksNow - input.taxHold
  const installments = c.installments ?? []
  // As the course's range: the debt less the installments up to the month.
  const debtAt = (month: string) => Math.max(0, c.debt - sum(installments.filter((i) => i.month <= month).map((i) => i.amount)))
  const repaidBy = (month: string) => sum(input.given.repayments.filter((x) => x.month <= month).map((x) => x.amount))
  const months: CourseMonth[] = []
  const monthsNet: number[] = []
  const goalPurchases: ForecastPurchase[] = []
  const bought = new Set<string>()
  const out: ForecastYear[] = []
  const goalEta: Record<string, string | null> = {}
  let deficit = 0
  let shortFrom: string | null = null
  let shieldsEmpty: string | null = null
  let prev: CourseMonth | null = null
  for (let y = 1; y <= count; y++) {
    const inflation = (1 + a.inflation / 100) ** (y - 1)
    const growth = (1 + a.wages / 100) ** (y - 1)
    const start = addMonths(c.month, COURSE_MONTHS * (y - 1))
    const last = addMonths(start, COURSE_MONTHS)
    const oneOff = Math.round(a.oneOff * inflation)
    const purchases = oneOff > 0 ? [{ month: last, goalId: null, amount: oneOff }] : []
    const work = Math.round(input.work * growth)
    // What the months spend (T486): the average without the taken loans' installments – those leave in their months (the
    // installments as their schedules say, never × the inflation).
    const costs = c.costs == null ? null : Math.max(0, Math.round((c.costs - (c.loanCosts ?? 0)) * inflation))
    // The hull's target and the range read the average whole × the inflation (R2 review 2 – as year 1, Mostek's): the
    // course spends `whole − loanCosts` = `costs` above.
    const whole = c.costs == null ? null : Math.round(c.costs * inflation)
    const from: CourseMonth | null = prev
    const run: Course = !from
      ? course({ ...c, income: { work, trading }, purchases: [...(c.purchases ?? []), ...purchases], horizon: COURSE_MONTHS }, 'noXtb')
      : course(
          {
            ...c,
            month: start,
            shields: from.shields,
            hull: from.hull,
            goals: c.goals.map((g) => {
              const amount = from.goals[g.id] ?? g.amount
              const done = g.deadline != null && from.month >= g.deadline && goalEta[g.id] != null
              return { ...g, amount: done ? 0 : amount, target: done ? 0 : g.target }
            }),
            salaryOf: (m: string) => {
              const s = c.salaryOf(m)
              return s == null ? null : Math.round(s * inflation)
            },
            costs: whole,
            loanCosts: whole == null || costs == null ? 0 : whole - costs,
            income: { work, trading },
            extras: between(input.later, start, last),
            loanFlows: between(c.loanFlows, start, last),
            purchases,
            // The year before ended its months whole: no rest, no maneuver.
            energy: undefined,
            noTradingMonths: undefined,
            horizon: COURSE_MONTHS
          },
          'noXtb'
        )
    // A goal's first month (a later year's „now” is the year before's last month – named by it already).
    for (const [id, m] of Object.entries(run.goalEta)) if (goalEta[id] == null) goalEta[id] = m
    if (y === 1 && run.rest.short > 0) shortFrom = c.month
    // This month's rest empties the shields (R2 review): „teraz”, as the lack.
    if (y === 1 && run.restLow <= 0) shieldsEmpty = c.month
    if (!shieldsEmpty) shieldsEmpty = run.months.find((m) => m.low <= 0)?.month ?? null
    if (!shortFrom) shortFrom = run.months.find((m) => m.short > 0)?.month ?? null
    months.push(...run.months)
    // Each month's net worth by the year's formula (T487) – the lack counted up to the month (the first year's with the
    // month's rest) – and the goals bought: a goal with a deadline full at or after it spends its money (T498), its
    // amount falls to zero in that month.
    let lacked = deficit + (y === 1 ? run.rest.short : 0)
    for (const m of run.months) {
      lacked += m.short
      monthsNet.push(m.shields + m.hull + sum(Object.values(m.goals)) + other + input.household + Math.max(0, input.given.open - repaidBy(m.month)) - debtAt(m.month) - lacked)
      for (const g of c.goals) {
        if (bought.has(g.id) || g.deadline == null || g.target <= 0 || m.month < g.deadline) continue
        const eta = goalEta[g.id]
        if (eta != null && eta <= m.month && m.goals[g.id] === 0) {
          bought.add(g.id)
          goalPurchases.push({ goalId: g.id, name: g.name, month: m.month, amount: g.target })
        }
      }
    }
    const end: CourseMonth = run.months.at(-1)!
    prev = end
    const short = sum(run.months.map((m) => m.short)) + (y === 1 ? run.rest.short : 0)
    deficit += short
    const goals = sum(Object.values(end.goals))
    const money = end.shields + end.hull + goals + other
    const receivables = input.household + Math.max(0, input.given.open - repaidBy(end.month))
    const debt = debtAt(end.month)
    out.push({
      year: y,
      month: end.month,
      income: COURSE_MONTHS * (work + trading),
      costs: costs == null ? null : COURSE_MONTHS * costs,
      oneOff,
      shields: end.shields,
      hull: end.hull,
      goals,
      money,
      receivables,
      debt,
      short,
      net: money + receivables - debt - deficit,
      range: end.range
    })
  }
  return {
    scenario,
    assumptions: a,
    now: input.total + input.household + input.given.open - c.debt,
    years: out,
    months,
    monthsNet,
    purchases: goalPurchases,
    goalEta,
    shieldsEmpty,
    shortFrom
  }
}

/** The three scenarios side by side. */
export function forecasts(input: ForecastInput, assumptions: Readonly<Record<ForecastScenario, ForecastAssumptions>>, years: number): Forecast[] {
  return FORECAST_SCENARIOS.map((s) => forecast(input, s, assumptions[s], years))
}
