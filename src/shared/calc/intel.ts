/**
 * The intelligence layer (E8, spec „Wywiad i raporty”, D73): the structure of the own money read like a chart – the
 * wealth week by week with its drawdown and BOS / CHoCH, the killzones of spending, the spending over time, the range
 * forecast without any payout, the captain's log accuracy; and the reports – the watch report of a week and the year's
 * review. Pure.
 */
import type { Balance, MonthPlan, Transaction } from '../schema/records'
import type { Category, Orders } from '../schema/budget'
import { openingsOf } from './balances'
import { addDays, addMonths, daysBetween, firstDayOf, lastDayOf, monthOf, monthRange, mondayOf, weekdayOf } from './dates'
import type { FleetEvent } from './fleet'
import { financedBy } from './household'
import { incomeOfPeriod, plainIncomeContext, type IncomeContext } from './income'
import { accountAmounts, asksImpulse, categoryIndex, costOf, ownSpent, partsOf, sum, upToDay } from './operations'
import { operationName } from '../import/names'

// ------------------------------------------------------------------ the wealth curve

export interface WealthPoint {
  /** The week's end (Sunday) – today for the running week. */
  date: string
  /** The money on the budget's accounts at that day's end. */
  value: number
  /** Below the highest value so far (≤ 0). */
  drawdown: number
}

/** The balance of every account at the end of each day asked: from its latest opening, back and forth (imported history). */
export function balancesAt(dates: readonly string[], transactions: readonly Transaction[], balances: readonly Balance[], accountIds: readonly string[], today: string): number[] {
  // The engine's one rule of the opening in force (`openingsOf` – its tie too, W-F1): the curve's balances are the layers'.
  const openings = openingsOf(balances, today)
  // Per account: the operations by date with running sums – a day's balance by a binary search (years of history); a
  // transfer in one operation on both of its accounts (F10).
  const byAccount = new Map<string, Array<{ date: string; amount: number }>>()
  for (const t of transactions)
    for (const [id, amount, date] of accountAmounts(t)) {
      if (date > today) continue
      const list = byAccount.get(id)
      if (list) list.push({ date, amount })
      else byAccount.set(id, [{ date, amount }])
    }
  const ledgers = new Map<string, { dates: string[]; cum: number[] }>()
  for (const [id, list] of byAccount) {
    list.sort((a, b) => a.date.localeCompare(b.date))
    let run = 0
    ledgers.set(id, { dates: list.map((e) => e.date), cum: list.map((e) => (run += e.amount)) })
  }
  /** The sum of an account's operations dated before `date` (`inclusive`: on it too). */
  const upTo = (id: string, date: string, inclusive: boolean): number => {
    const l = ledgers.get(id)
    if (!l) return 0
    let lo = 0
    let hi = l.dates.length
    while (lo < hi) {
      const mid = (lo + hi) >> 1
      if (inclusive ? l.dates[mid]! <= date : l.dates[mid]! < date) lo = mid + 1
      else hi = mid
    }
    return lo ? l.cum[lo - 1]! : 0
  }
  const ids = [...new Set([...accountIds, ...openings.keys()])]
  return dates.map((d) =>
    sum(
      ids.map((id) => {
        const o = openings.get(id)
        // The opening is the balance before its day's operations (as the engine counts it).
        if (!o) return upTo(id, d, true)
        if (d >= o.date) return o.amount + upTo(id, d, true) - upTo(id, o.date, false)
        return o.amount - (upTo(id, o.date, false) - upTo(id, d, true))
      })
    )
  )
}

/** The wealth at the end of every week from the first known data to today, with the drawdown. */
export function wealthCurve(transactions: readonly Transaction[], balances: readonly Balance[], accountIds: readonly string[], today: string): WealthPoint[] {
  const first = [...transactions.map((t) => t.date), ...balances.map((b) => b.date)].filter((d) => d <= today).sort()[0]
  if (!first || daysBetween(first, today) < 14) return []
  const dates: string[] = []
  for (let d = addDays(mondayOf(first), 6); d < today; d = addDays(d, 7)) dates.push(d)
  dates.push(today)
  const values = balancesAt(dates, transactions, balances, accountIds, today)
  let peak = -Infinity
  return dates.map((date, i) => {
    peak = Math.max(peak, values[i]!)
    return { date, value: values[i]!, drawdown: values[i]! - peak }
  })
}

export interface StructureMark {
  date: string
  /** BOS – a break of the last swing in the trend's direction; CHoCH – the first break against it (a change). */
  kind: 'bos' | 'choch'
  direction: 'up' | 'down'
  /** The swing's level broken. */
  level: number
}

/**
 * The market structure of the wealth (D73): swings of the weekly closes (higher / lower than both neighbours), a close
 * past the last swing high or low is a BOS in the trend's direction, a CHoCH against it.
 */
export function structureOf(points: readonly Pick<WealthPoint, 'date' | 'value'>[]): { marks: StructureMark[]; trend: 'up' | 'down' | null } {
  const marks: StructureMark[] = []
  let high: number | null = null
  let low: number | null = null
  let trend: 'up' | 'down' | null = null
  for (let j = 0; j < points.length; j++) {
    const v = points[j]!.value
    if (high != null && v > high) {
      marks.push({ date: points[j]!.date, kind: trend === 'down' ? 'choch' : 'bos', direction: 'up', level: high })
      trend = 'up'
      high = null
    } else if (low != null && v < low) {
      marks.push({ date: points[j]!.date, kind: trend === 'up' ? 'choch' : 'bos', direction: 'down', level: low })
      trend = 'down'
      low = null
    }
    // The point before is a swing once this one confirms it.
    if (j >= 2) {
      const a = points[j - 2]!.value
      const b = points[j - 1]!.value
      if (b > a && b > v) high = b
      else if (b < a && b < v) low = b
    }
  }
  return { marks, trend }
}

// ------------------------------------------------------------------ the killzones of spending

export interface KillzoneCell {
  weekday: number
  hour: number
  cost: number
  count: number
}

/** Spending by weekday × hour (spec: only the entries with a time). */
export function killzoneGrid(transactions: readonly Transaction[], from: string, to: string): { cells: Map<string, KillzoneCell>; total: number; withTime: number; withoutTime: number } {
  const cells = new Map<string, KillzoneCell>()
  let total = 0
  let withTime = 0
  let withoutTime = 0
  for (const t of transactions) {
    if (t.date < from || t.date > to) continue
    const cost = costOf(t)
    if (cost <= 0) continue
    if (t.time == null) {
      withoutTime++
      continue
    }
    const weekday = weekdayOf(t.date)
    const hour = Number(t.time.slice(0, 2))
    const key = `${weekday}:${hour}`
    const c = cells.get(key) ?? { weekday, hour, cost: 0, count: 0 }
    c.cost += cost
    c.count++
    cells.set(key, c)
    total += cost
    withTime++
  }
  return { cells, total, withTime, withoutTime }
}

// ------------------------------------------------------------------ spending over time

export interface SpendingRow {
  id: string
  values: number[]
  total: number
  /**
   * Its subcategories (F20 – drilling down): each with its money; the parts set on the main category itself under the
   * main's own id („bez podkategorii”). Largest first.
   */
  children: Array<{ id: string; values: number[]; total: number }>
}

/**
 * Net costs by main category, month by month (`months` in order), each with its subcategories (F20); the cargo
 * (container payments) as its own row.
 */
export function spendingByMonth(transactions: readonly Transaction[], categories: readonly Category[], months: readonly string[]): { rows: SpendingRow[]; totals: number[]; cargo: number[] } {
  const cats = categoryIndex(categories)
  const index = new Map(months.map((m, i) => [m, i]))
  const byCat = new Map<string, { values: number[]; children: Map<string, number[]> }>()
  const cargo = months.map(() => 0)
  const totals = months.map(() => 0)
  for (const t of transactions) {
    const i = index.get(monthOf(t.date))
    if (i == null || t.kind !== 'expense' || t.goalId) continue
    totals[i]! += costOf(t)
    if (t.containerId) {
      cargo[i]! += costOf(t)
      continue
    }
    for (const p of partsOf(t)) {
      if (p.refundable || p.goalId) continue
      if (p.containerId) {
        cargo[i]! -= p.amount
        continue
      }
      const main = cats.mainOf(p.categoryId)
      const id = main?.id ?? '-'
      let row = byCat.get(id)
      if (!row) byCat.set(id, (row = { values: months.map(() => 0), children: new Map() }))
      row.values[i]! -= p.amount
      // A part of a subcategory under it; one of the main itself (or none) under the main's own id.
      const child = main && p.categoryId && p.categoryId !== main.id && cats.byId.has(p.categoryId) ? p.categoryId : id
      let values = row.children.get(child)
      if (!values) row.children.set(child, (values = months.map(() => 0)))
      values[i]! -= p.amount
    }
  }
  const rows = [...byCat.entries()]
    .map(([id, r]) => ({
      id,
      values: r.values,
      total: sum(r.values),
      children: [...r.children.entries()].map(([cid, values]) => ({ id: cid, values, total: sum(values) })).sort((a, b) => b.total - a.total)
    }))
    .sort((a, b) => b.total - a.total)
  return { rows, totals, cargo }
}

// ------------------------------------------------------------------ the range forecast

/**
 * The fuel without any payout (spec): the shields and the hull less the debt, spent at the average costs month by month.
 * With the buoys (F16 – `plans`: month → their money, signed): the variant „z bojami” beside – the planned expenses
 * out of it, the planned income into it, each in its month (`withPlans`).
 *
 * Both lines name the month the fuel runs out in by one rule (WY.15, AP-18): the last month that starts with fuel –
 * `emptyMonth` without the buoys, `plansEmpty` with them (null – beyond the forecast); a point is a month's start.
 */
export function rangeForecast(o: { shields: number; hull: number; debt: number; costs: number | null; month: string; horizon?: number; plans?: ReadonlyMap<string, number> }): {
  points: Array<{ month: string; fuel: number; withPlans?: number }>
  emptyIn: number | null
  emptyMonth: string | null
  plansEmpty?: string | null
} {
  const start = Math.max(0, o.shields + o.hull - o.debt)
  if (!o.costs || o.costs <= 0) return { points: [{ month: o.month, fuel: start }], emptyIn: null, emptyMonth: null }
  // The last month starting with fuel: whole grosze, so an exact number of months ends at the start of the next one.
  const emptyMonth = addMonths(o.month, start > 0 ? Math.floor((start - 1) / o.costs) : 0)
  const horizon = o.horizon ?? 24
  const withPlans = !!o.plans?.size
  const points: Array<{ month: string; fuel: number; withPlans?: number }> = []
  let planned = 0
  let plansEmpty: string | null = null
  for (let i = 0; i <= horizon; i++) {
    const month = addMonths(o.month, i)
    const fuel = Math.max(0, start - i * o.costs)
    if (withPlans) {
      planned += o.plans!.get(month) ?? 0
      const v = Math.max(0, start - i * o.costs + planned)
      if (!v && !plansEmpty) plansEmpty = addMonths(o.month, Math.max(0, i - 1))
      points.push({ month, fuel, withPlans: v })
      if (!fuel && !v) break
    } else {
      points.push({ month, fuel })
      if (!fuel) break
    }
  }
  return withPlans ? { points, emptyIn: start / o.costs, emptyMonth, plansEmpty } : { points, emptyIn: start / o.costs, emptyMonth }
}

// ------------------------------------------------------------------ the captain's log

export interface LogMonth {
  month: string
  plan: { count: number; amount: number }
  impulse: { count: number; amount: number }
  /** The purchases the log asks about (`asksImpulse`) without a mark. */
  unmarked: number
}

/**
 * „Plan czy impuls” month by month (spec): how many impulses, for how much – my own part of each purchase (R-17, D99 pkt 9
 * – T439: as „sfinansowane przez domowników” is apart; a household member's purchase is no impulse of mine, as in the
 * game). The month in progress up to `today` (AP-36, T421 – `upToDay`, as the notes beside it and „Wydatki w czasie”): a
 * purchase dated later is not bought yet (przegląd poprawności RAP-3). `unusual` – as the list's „?” (`unusualIn`).
 */
export function logAccuracy(transactions: readonly Transaction[], orders: Pick<Orders, 'impulseThreshold'>, months: readonly string[], today: string, unusual: (t: Transaction) => boolean): LogMonth[] {
  const done = upToDay(transactions, today)
  return months.map((month) => {
    const out: LogMonth = { month, plan: { count: 0, amount: 0 }, impulse: { count: 0, amount: 0 }, unmarked: 0 }
    for (const t of done) {
      if (monthOf(t.date) !== month || t.kind !== 'expense' || t.amount >= 0) continue
      const own = ownSpent(t)
      if (t.impulse === 'plan') {
        if (!own) continue
        out.plan.count++
        out.plan.amount += own
      } else if (t.impulse === 'impulse') {
        if (!own) continue
        out.impulse.count++
        out.impulse.amount += own
      } else if (asksImpulse(t, orders, unusual)) out.unmarked++
    }
    return out
  })
}

export interface LogEntry {
  id: string
  date: string
  /** The operation's name (its counterparty, else its title). */
  name: string
  /** My own part of it (grosze > 0) – as the log's counts have it (R-17, `ownSpent`). */
  amount: number
  impulse: 'plan' | 'impulse' | null
  /** What the captain wrote („wyprzedaż”, why at night). */
  note: string
}

/**
 * The captain's log as written (AP-20, SW sp. 11): the purchases of `from`–`to` with a word in their log, the newest
 * first – what the Wywiad's counts are made of: my own part of each, a purchase with none of mine (a household member's
 * alone) not at all, as in `logAccuracy` (R-17, T439, T441). At most `limit`; `total` – all of them.
 */
export function logEntries(transactions: readonly Transaction[], from: string, to: string, limit = 50): { entries: LogEntry[]; total: number } {
  const all: LogEntry[] = []
  for (const t of transactions) {
    if (t.kind !== 'expense' || t.date < from || t.date > to || !t.logNote.trim()) continue
    const own = ownSpent(t)
    if (!own) continue
    all.push({ id: t.id, date: t.date, name: operationName(t), amount: own, impulse: t.impulse ?? null, note: t.logNote.trim() })
  }
  all.sort((a, b) => (a.date !== b.date ? (a.date < b.date ? 1 : -1) : a.id < b.id ? 1 : a.id > b.id ? -1 : 0))
  return { entries: all.slice(0, limit), total: all.length }
}

// ------------------------------------------------------------------ the reports

export interface WeekNumbers {
  from: string
  to: string
  costs: number
  income: number
  /** Costs day by day, Monday first. */
  days: Array<{ date: string; costs: number }>
  /** The categories of the week by cost. */
  categories: Array<{ id: string; cost: number }>
}

/** A week in numbers (the watch report, spec: on Sunday); `start` = the budget's (the household's balances – D80). */
/** `income` – what is income (D81, `FleetState.incomeContext`): not the household members' money, trading net. */
export function weekNumbers(transactions: readonly Transaction[], categories: readonly Category[], monday: string, income: IncomeContext = plainIncomeContext(transactions)): WeekNumbers {
  const to = addDays(monday, 6)
  const cats = categoryIndex(categories)
  const txs = transactions.filter((t) => t.date >= monday && t.date <= to)
  const byCat = new Map<string, number>()
  for (const t of txs) {
    if (t.kind !== 'expense' || t.goalId) continue
    for (const p of partsOf(t)) {
      if (p.refundable || p.goalId) continue
      const id = (p.containerId ?? t.containerId) ? 'cargo' : (cats.mainOf(p.categoryId)?.id ?? '-')
      byCat.set(id, (byCat.get(id) ?? 0) - p.amount)
    }
  }
  return {
    from: monday,
    to,
    costs: sum(txs.map(costOf)),
    income: incomeOfPeriod(txs, income).total,
    days: Array.from({ length: 7 }, (_, i) => {
      const date = addDays(monday, i)
      return { date, costs: sum(txs.filter((t) => t.date === date).map(costOf)) }
    }),
    categories: [...byCat.entries()].map(([id, cost]) => ({ id, cost })).filter((c) => c.cost > 0).sort((a, b) => b.cost - a.cost)
  }
}

/**
 * What each envelope can take in the next days of its month (the watch report's plan): what is left over the days left
 * after today, for up to 7 of them (`days` – fewer at the month's end: the envelopes start again on the 1st).
 */
export function nextWeekEnvelopes(envelopes: ReadonlyArray<{ categoryId: string; limit: number; spent: number }>, today: string): Array<{ categoryId: string; week: number; left: number; days: number }> {
  const daysLeft = daysBetween(today, lastDayOf(monthOf(today)))
  // The month's last day (B65): tomorrow the envelopes start again – nothing of this month is left to plan.
  if (daysLeft <= 0) return []
  const days = Math.min(7, daysLeft)
  return envelopes.map((e) => {
    const left = Math.max(0, e.limit - e.spent)
    return { categoryId: e.categoryId, left, week: Math.floor((left * days) / daysLeft), days }
  })
}

export interface YearNumbers {
  year: string
  /** `planned` – the month's net costs dated after the budget's day (AP-36): apart from its costs. */
  months: Array<{ month: string; costs: number; income: number; planned: number }>
  costs: number
  income: number
  /** Net costs of the year's operations dated after the budget's day – „zaplanowane” (AP-36, T421). */
  planned: number
  categories: Array<{ id: string; cost: number }>
  /** What household members financed in the year (D80): apart from the costs, by member. */
  financed: Array<{ memberId: string; amount: number }>
}

/**
 * A year in numbers (the year's review, spec: in January); `ctx` – what is income (D81). The year's income nets the
 * trading over the whole year (a withdrawal in January and a top-up in March cancel out), each month over itself.
 * `today` – the budget's day (AP-36, T421): the year counted up to it, an operation dated later planned, apart.
 */
export function yearNumbers(transactions: readonly Transaction[], categories: readonly Category[], year: string, ctx: IncomeContext = plainIncomeContext(transactions), today?: string): YearNumbers {
  const months = monthRange(`${year}-01`, `${year}-12`)
  const inYear = (t: Transaction) => t.date.startsWith(`${year}-`)
  const now = today ? upToDay(transactions, today) : transactions
  const later = today && now !== transactions ? transactions.filter((t) => t.date > today && inYear(t)) : []
  const spend = spendingByMonth(now, categories, months)
  const planned = later.length ? spendingByMonth(later, categories, months).totals : months.map(() => 0)
  const income = months.map((m) => incomeOfPeriod(now.filter((t) => monthOf(t.date) === m), ctx).total)
  return {
    year,
    months: months.map((month, i) => ({ month, costs: spend.totals[i]!, income: income[i]!, planned: planned[i]! })),
    costs: sum(spend.totals),
    income: incomeOfPeriod(now.filter(inYear), ctx).total,
    planned: sum(planned),
    categories: [...spend.rows.map((r) => ({ id: r.id, cost: r.total })), { id: 'cargo', cost: sum(spend.cargo) }].filter((c) => c.cost > 0).sort((a, b) => b.cost - a.cost),
    financed: financedBy(now.filter(inYear))
  }
}

/** The watch report's hour on Sunday (D73): the notification and the report's default week. */
export const WATCH_TIME = '18:00'

/**
 * The watch report's week: this one from Sunday 18:00, else the last whole one. The one „current” week of the report
 * (AP-24, RY sp. 2, AF-68): „bieżący” goes to it, „później ›” never past it – a week in progress is not reported.
 */
export function defaultWatchMonday(today: string, time: string): string {
  return weekdayOf(today) === 7 && time >= WATCH_TIME ? mondayOf(today) : addDays(mondayOf(today), -7)
}

/** The covers of overrun envelopes made in a week (AP-24, PM sp. 12 – F28): the watch report's, as the command's log says them. */
export function weekCovers(plans: readonly Pick<MonthPlan, 'envelopeCovers'>[], monday: string, at: (iso: string) => string): Array<{ date: string; from: string; to: string; amount: number }> {
  const sunday = addDays(monday, 6)
  return plans
    .flatMap((p) => (p.envelopeCovers ?? []).map((c) => ({ date: at(c.at), from: c.from, to: c.to, amount: c.amount, stamp: c.at })))
    .filter((c) => c.date >= monday && c.date <= sunday)
    .sort((a, b) => a.stamp.localeCompare(b.stamp))
    .map(({ stamp: _stamp, ...c }) => c)
}

/**
 * Where a year's review has history (AP-24, R-19, AF-34): from the data's first day (the first operation or opening
 * balance) to today. `before` – the year's months before it (no history: never „0,00 zł”); `last` – the last month that
 * has begun (a month ahead is not in the review); `startsOn` – the first day of the data, when it falls in the year (the
 * money „at the start” is then that day's, not 31 December's) and whether an opening balance is that day's.
 */
export interface YearSpan {
  before: string[]
  months: string[]
  startsOn: { date: string; opening: boolean } | null
}

export function yearSpan(transactions: readonly Pick<Transaction, 'date'>[], balances: readonly Pick<Balance, 'date' | 'kind'>[], year: string, today: string): YearSpan {
  let first: string | null = null
  for (const t of transactions) if (t.date <= today && (!first || t.date < first)) first = t.date
  for (const b of balances) if (b.kind === 'opening' && b.date <= today && (!first || b.date < first)) first = b.date
  const all = monthRange(`${year}-01`, `${year}-12`)
  const last = monthOf(today)
  const from = first ? monthOf(first) : last
  const startsOn = first && first > `${year}-01-01` && first.startsWith(`${year}-`) ? { date: first, opening: balances.some((b) => b.kind === 'opening' && b.date === first) } : null
  return { before: all.filter((m) => m < from), months: all.filter((m) => m >= from && m <= last), startsOn }
}

/** The wealth of a year's review: at the end of the day before 1 January and of 31 December (or today, this year). */
export function yearWealth(transactions: readonly Transaction[], balances: readonly Balance[], accountIds: readonly string[], year: string, today: string): { start: number; end: number } {
  const end = `${year}-12-31` < today ? `${year}-12-31` : today
  const [a, b] = balancesAt([addDays(firstDayOf(`${year}-01`), -1), end], transactions, balances, accountIds, today)
  return { start: a!, end: b! }
}

/**
 * The goals that reached their target in a year (the engine's log: the first day their money came to the target) – and
 * the ones marked achieved then (`achievedAt`, AP-24, RY sp. 5: archived since, too), in the order they got there.
 * `day` – a moment's Warsaw day.
 */
export function goalsReachedIn(
  log: readonly FleetEvent[],
  goals: ReadonlyArray<{ id: string; name: string; target: number; achievedAt?: string | null }>,
  year: string,
  day: (iso: string) => string = (iso) => iso.slice(0, 10)
): string[] {
  const amount = new Map<string, number>()
  const reached = new Map<string, string>()
  const byId = new Map(goals.map((g) => [g.id, g]))
  for (const e of log) {
    for (const [id, v] of Object.entries(e.moves.goals ?? {})) {
      const now = (amount.get(id) ?? 0) + v
      amount.set(id, now)
      const g = byId.get(id)
      if (g && g.target > 0 && now >= g.target && !reached.has(id)) reached.set(id, e.date)
    }
  }
  for (const g of goals) {
    const marked = g.achievedAt ? day(g.achievedAt) : null
    if (marked && (!reached.has(g.id) || marked < reached.get(g.id)!)) reached.set(g.id, marked)
  }
  return goals
    .filter((g) => reached.get(g.id)?.startsWith(year))
    .sort((a, b) => reached.get(a.id)!.localeCompare(reached.get(b.id)!))
    .map((g) => g.name)
}
