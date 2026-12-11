/**
 * The geometry of the multi-year forecast's chart (W2 of the charts 6a, D119, T828–T829): where each month of each scenario
 * stands in a box of `width` × `height` px, the years along the axis, the goals' purchases as markers, the scenarios' end
 * labels kept apart. Pure – the chart draws it, a test checks it.
 */
import type { Forecast, ForecastScenario } from '@shared/calc/forecast'
import { linearScale, niceTicks } from '../../components/chart/scale'

export interface ForecastBox {
  width: number
  height: number
  /** The room kept right of the plot (the end labels on a computer), above it (the purchases' words) and under it (the years). */
  right: number
  top: number
  bottom: number
}

/** The sizes of the two faces: the computer's 12 px words with the end labels, the phone's 11 px with the dots only. */
export const FORECAST_BOX = {
  desktop: { right: 104, top: 18, bottom: 26, font: 12 },
  phone: { right: 10, top: 18, bottom: 24, font: 11 }
} as const

/** The order the scenarios are looked at: the base first (a marker is the base's, the others „buy later”). */
export const SCENARIO_ORDER: readonly ForecastScenario[] = ['base', 'cautious', 'optimistic']

/** A scenario's net worth at the points of the chart: now, then the end of each month. */
export const forecastValues = (f: Pick<Forecast, 'now' | 'monthsNet'>): number[] => [f.now, ...f.monthsNet]

export interface YearLabel {
  text: string
  x: number
  /** The year of the forecast (1 …). */
  year: number
}

export interface PurchaseMarker {
  /** The forecast's month and its point's index (the month's end: 1 – the first month). */
  month: string
  index: number
  /** The base scenario's (the first one that buys) goals of the month – a main marker; empty for the others'. */
  goals: Array<{ name: string; amount: number }>
  /** Who buys in this month. */
  scenarios: ForecastScenario[]
  /** A main marker is a whole line with the goal's name; the others are short and say when they buy against the main. */
  main: boolean
  relation: 'later' | 'earlier' | null
}

export interface ForecastGeometry {
  /** The number of months drawn (the points are 0 … n: now, then each month). */
  n: number
  plotRight: number
  plotBottom: number
  x: (i: number) => number
  y: (v: number) => number
  ticks: Array<{ value: number; y: number }>
  /** Each scenario's line. */
  lines: Record<ForecastScenario, Array<[number, number]>>
  /** The band between the lowest and the highest scenario of each point. */
  band: { upper: Array<[number, number]>; lower: Array<[number, number]> }
  /** The years' words and the strokes at the years' boundaries (x). */
  years: YearLabel[]
  boundaries: number[]
  /** Where each scenario's end label stands (y of its name; the amount 14 px below), apart from each other. */
  ends: Array<{ scenario: ForecastScenario; y: number; dotY: number }>
  markers: PurchaseMarker[]
}

/** The words of a year's axis: the calendar year each forecast year ends in („2027”) – `monthOfYearEnd` are those months. */
export function yearLabels(monthOfYearEnd: readonly string[], x: (i: number) => number, o: { left: number; right: number; charWidth: number; gap: number; everyOther: boolean }): YearLabel[] {
  const reach = o.charWidth * 4
  // „dziś” stands at the first point; a year's word at the middle of its 12 months, none that would touch another.
  const placed: Array<[number, number]> = [[x(0), x(0) + o.charWidth * 3.5]]
  const years = monthOfYearEnd.map((m, k) => ({ text: m.slice(0, 4), x: x(12 * k + 6), year: k + 1 }))
  // The phone: every other year counted from the last, which is always read.
  const order = o.everyOther ? years.filter((_, k) => (years.length - 1 - k) % 2 === 0).reverse() : years
  const kept: YearLabel[] = []
  for (const y of order) {
    const [a, b] = [y.x - reach / 2, y.x + reach / 2]
    if (a < o.left || b > o.right + 1) continue
    if (placed.some(([p, q]) => a < q + o.gap && b > p - o.gap)) continue
    placed.push([a, b])
    kept.push(y)
  }
  return kept.sort((a, b) => a.year - b.year)
}

/** The end labels' y: the nearest to their dots with `gap` px between neighbours, the lowest keeping its place. */
export function spreadEnds(dots: ReadonlyArray<{ scenario: ForecastScenario; y: number }>, gap: number): Array<{ scenario: ForecastScenario; y: number; dotY: number }> {
  const byBottom = [...dots].sort((a, b) => b.y - a.y)
  const out: Array<{ scenario: ForecastScenario; y: number; dotY: number }> = []
  for (const d of byBottom) out.push({ scenario: d.scenario, dotY: d.y, y: out.length ? Math.min(d.y, out[out.length - 1]!.y - gap) : d.y })
  return out
}

/**
 * The purchases of the scenarios as markers: each goal has a main marker at the base's month (the first scenario that buys it
 * when the base does not), the others' months are short markers that say whether they buy later or earlier; goals of one month
 * share a main marker, scenarios of one other month share it too. A month outside the drawn ones – none.
 */
export function purchaseMarkers(results: readonly Pick<Forecast, 'scenario' | 'purchases' | 'months'>[]): PurchaseMarker[] {
  const months = results[0]?.months.map((m) => m.month) ?? []
  const index = new Map(months.map((m, i) => [m, i + 1]))
  const ordered = SCENARIO_ORDER.flatMap((s) => results.filter((r) => r.scenario === s))
  const mainMonth = new Map<string, string>()
  for (const r of ordered) for (const p of r.purchases) if (!mainMonth.has(p.goalId)) mainMonth.set(p.goalId, p.month)
  const main = new Map<string, PurchaseMarker>()
  const other = new Map<string, PurchaseMarker>()
  for (const r of ordered)
    for (const p of r.purchases) {
      const at = index.get(p.month)
      if (at == null) continue
      const first = mainMonth.get(p.goalId)!
      if (p.month === first) {
        const m = main.get(p.month) ?? main.set(p.month, { month: p.month, index: at, goals: [], scenarios: [], main: true, relation: null }).get(p.month)!
        if (!m.goals.some((g) => g.name === p.name && g.amount === p.amount)) m.goals.push({ name: p.name, amount: p.amount })
        if (!m.scenarios.includes(r.scenario)) m.scenarios.push(r.scenario)
      } else {
        const m = other.get(p.month) ?? other.set(p.month, { month: p.month, index: at, goals: [], scenarios: [], main: false, relation: p.month > first ? 'later' : 'earlier' }).get(p.month)!
        if (!m.scenarios.includes(r.scenario)) m.scenarios.push(r.scenario)
      }
    }
  return [...main.values(), ...other.values()].sort((a, b) => a.index - b.index || Number(b.main) - Number(a.main))
}

export function forecastGeometry(results: readonly Forecast[], box: ForecastBox, o: { charWidth: number; everyOtherYear: boolean }): ForecastGeometry {
  const first = results[0]
  const n = first?.months.length ?? 0
  const values = results.map((f) => ({ scenario: f.scenario, v: forecastValues(f) }))
  const every = values.flatMap((s) => s.v)
  const { lo, hi, ticks } = niceTicks(Math.min(0, ...every), Math.max(0, ...every), 4)
  const plotRight = box.width - box.right
  const plotBottom = box.height - box.bottom
  const x = (i: number) => (n > 0 ? (i * plotRight) / n : 0)
  const y = linearScale(lo, hi, plotBottom, box.top)
  const lines = { cautious: [], base: [], optimistic: [] } as ForecastGeometry['lines']
  for (const s of values) lines[s.scenario] = s.v.map((v, i) => [x(i), y(v)])
  const upper = Array.from({ length: n + 1 }, (_, i): [number, number] => [x(i), y(Math.max(...values.map((s) => s.v[i]!)))])
  const lower = Array.from({ length: n + 1 }, (_, i): [number, number] => [x(i), y(Math.min(...values.map((s) => s.v[i]!)))])
  const yearEnds = first?.years.map((yr) => yr.month) ?? []
  return {
    n,
    plotRight,
    plotBottom,
    x,
    y,
    ticks: ticks.map((value) => ({ value, y: y(value) })),
    lines,
    band: { upper, lower },
    years: yearLabels(yearEnds, x, { left: 0, right: plotRight, charWidth: o.charWidth, gap: 4, everyOther: o.everyOtherYear }),
    boundaries: [x(0), ...yearEnds.map((_, k) => x(12 * (k + 1)))].filter((px) => px <= plotRight + 0.5),
    ends: spreadEnds(values.map((s) => ({ scenario: s.scenario, y: y(s.v[n]!) })), 30),
    markers: purchaseMarkers(results)
  }
}
