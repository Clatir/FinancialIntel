// W1 of the charts 6a (1.26.0, D119, T820–T823): the arithmetic the SVG charts share – scales and „nice” ticks, the axis' short
// amounts, the months along a weekly chart (the first one whole, the neighbours apart), the point under a pointer.
import { describe, expect, it } from 'vitest'
import { axisAmount, monthTicks } from '../../src/renderer/components/chart/axis'
import { bubbleSide, linePath, linearScale, nearestIndex, niceStep, niceTicks } from '../../src/renderer/components/chart/scale'

describe('skala i podziałka osi', () => {
  it('niceStep: 1, 2, 2,5 albo 5 × 10ⁿ, około `count` kroków na rozpiętości', () => {
    expect(niceStep(2_000_000, 4)).toBe(500_000)
    expect(niceStep(1_000_000, 4)).toBe(250_000)
    expect(niceStep(700_000, 4)).toBe(200_000)
    expect(niceStep(90_000, 4)).toBe(25_000)
    // A flat span still gives a step (never 0).
    expect(niceStep(0, 4)).toBe(1)
  })

  it('niceTicks: końce zaokrąglone na zewnątrz do kroku, znaczniki od końca do końca', () => {
    const t = niceTicks(0, 1_996_100, 4)
    expect(t.lo).toBe(0)
    expect(t.hi).toBe(2_000_000)
    expect(t.ticks).toEqual([0, 500_000, 1_000_000, 1_500_000, 2_000_000])
    // Money below zero: the axis goes under it.
    const neg = niceTicks(-120_000, 300_000, 4)
    expect(neg.lo).toBeLessThanOrEqual(-120_000)
    expect(neg.hi).toBeGreaterThanOrEqual(300_000)
    expect(neg.ticks).toContain(0)
    // A flat series: still a span.
    expect(niceTicks(0, 0, 4).hi).toBeGreaterThan(0)
  })

  it('linearScale: dziedzina na zakres (także odwrócony), płaska dziedzina – środek', () => {
    const y = linearScale(0, 100, 200, 20)
    expect(y(0)).toBe(200)
    expect(y(100)).toBe(20)
    expect(y(50)).toBe(110)
    expect(linearScale(5, 5, 0, 10)(5)).toBe(5)
  })

  it('linePath: M i L, jedno miejsce po przecinku', () => {
    expect(linePath([[0, 10], [5.04, 20.26]])).toBe('M0.0,10.0 L5.0,20.3')
    expect(linePath([])).toBe('')
  })

  it('nearestIndex: tydzień najbliższy wskaźnikowi, na brzegach i poza nimi – skrajne; bez punktów −1', () => {
    expect(nearestIndex(0, 0, 100, 11)).toBe(0)
    expect(nearestIndex(34, 0, 100, 11)).toBe(3)
    expect(nearestIndex(36, 0, 100, 11)).toBe(4)
    expect(nearestIndex(-20, 0, 100, 11)).toBe(0)
    expect(nearestIndex(500, 0, 100, 11)).toBe(10)
    expect(nearestIndex(10, 0, 100, 1)).toBe(0)
    expect(nearestIndex(10, 0, 100, 0)).toBe(-1)
  })

  it('bubbleSide: w lewej połowie dymek po prawej od linii, w prawej – po lewej', () => {
    expect(bubbleSide(10, 400)).toBe('right')
    expect(bubbleSide(390, 400)).toBe('left')
  })
})

describe('oś: skrócone kwoty (D119)', () => {
  it('tysiące, miliony, zero, minus, bez „,0”', () => {
    expect(axisAmount(0)).toBe('0 zł')
    expect(axisAmount(80_000)).toBe('800 zł')
    expect(axisAmount(2_000_000)).toBe('20 tys.')
    expect(axisAmount(250_000)).toBe('2,5 tys.')
    expect(axisAmount(100_000)).toBe('1 tys.')
    expect(axisAmount(120_000_000)).toBe('1,2 mln')
    expect(axisAmount(200_000_000)).toBe('2 mln')
    expect(axisAmount(-250_000)).toBe('−2,5 tys.')
    expect(axisAmount(-50_00)).toBe('−50 zł')
  })

  it('ukryte kwoty: „•••” – także zero', () => {
    expect(axisAmount(2_000_000, true)).toBe('•••')
    expect(axisAmount(0, true)).toBe('•••')
  })
})

describe('miesiące pod wykresem tygodni', () => {
  const weeks = (from: string, n: number) => Array.from({ length: n }, (_, i) => new Date(Date.parse(`${from}T12:00:00Z`) + i * 7 * 86_400_000).toISOString().slice(0, 10))
  const opts = { left: 0, right: 300, charWidth: 7, gap: 12 }

  it('pierwszy miesiąc nie jest ucięty: etykieta w całości między lewym a prawym brzegiem, także ostatnia', () => {
    const wide = { ...opts, right: 600 }
    const dates = weeks('2026-06-05', 30)
    const x = (i: number) => (i * wide.right) / (dates.length - 1)
    const ticks = monthTicks(dates, x, wide)
    expect(ticks.length).toBeGreaterThan(2)
    for (const t of ticks) {
      const w = t.label.length * wide.charWidth
      expect(t.x - w / 2).toBeGreaterThanOrEqual(wide.left - 1e-9)
      expect(t.x + w / 2).toBeLessThanOrEqual(wide.right + 1e-9)
    }
    // The first label is the first drawn week's month (it stands at the left edge, moved in by half its width).
    expect(ticks[0]!.label).toBe('cze')
    expect(ticks[0]!.x).toBeCloseTo((3 * opts.charWidth) / 2, 5)
  })

  it('sąsiednie etykiety nie nachodzą na siebie (odstęp ≥ gap); częściowy pierwszy miesiąc ustępuje sąsiadowi', () => {
    // 2026-06-26 is the first of the weeks; July starts at its 2nd week (2026-07-03) – too near: the first label gives way.
    const dates = weeks('2026-06-26', 20)
    const x = (i: number) => (i * opts.right) / (dates.length - 1)
    const ticks = monthTicks(dates, x, opts)
    expect(ticks.map((t) => t.label)[0]).not.toBe('cze')
    for (let i = 1; i < ticks.length; i++) {
      const a = ticks[i - 1]!
      const b = ticks[i]!
      expect(b.x - (b.label.length * opts.charWidth) / 2 - (a.x + (a.label.length * opts.charWidth) / 2)).toBeGreaterThanOrEqual(opts.gap - 1e-9)
    }
  })

  it('gdy nie mieszczą się wszystkie – co k-ty miesiąc od ostatniego, równo (nie raz co jeden, raz co dwa)', () => {
    const narrow = { left: 0, right: 270, charWidth: 6.8, gap: 12 }
    const dates = weeks('2026-04-05', 36)
    const ticks = monthTicks(dates, (i) => (i * narrow.right) / (dates.length - 1), narrow)
    const months = ticks.map((t) => Number(dates[t.index]!.slice(5, 7)))
    expect(months.length).toBeGreaterThan(2)
    expect(months.length).toBeLessThan(9)
    const steps = new Set(months.slice(1).map((m, i) => m - months[i]!))
    expect(steps.size).toBe(1)
    // The latest month is always there.
    expect(months.at(-1)).toBe(Number(dates.at(-1)!.slice(5, 7)))
  })

  it('historia dłuższa niż rok – z rokiem („lip 25”), nie dłuższa – bez; wąski wykres – rzadziej, ale zawsze ostatni miesiąc', () => {
    const long = weeks('2024-01-05', 120)
    const ticks = monthTicks(long, (i) => (i * 300) / 119, opts)
    expect(ticks.every((t) => / \d\d$/.test(t.label))).toBe(true)
    expect(ticks.length).toBeLessThan(40)
    expect(ticks.at(-1)!.label).toBe(monthTicks(long, (i) => (i * 300) / 119, { ...opts, gap: 1 }).at(-1)!.label)
    const short = monthTicks(weeks('2026-06-19', 27), (i) => (i * 300) / 26, opts)
    expect(short.every((t) => !/\d/.test(t.label))).toBe(true)
  })

  it('bez tygodni – nic', () => {
    expect(monthTicks([], () => 0, opts)).toEqual([])
  })
})
