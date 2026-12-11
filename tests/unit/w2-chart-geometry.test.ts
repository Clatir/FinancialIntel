// W2 of the charts 6a (1.26.0, D119, T828–T830): the geometry of the multi-year forecast's chart (months, years along the axis,
// the goals' purchases as markers, the end labels apart) and of the killzone map (ramp steps, the phone's parts of the day).
import { describe, expect, it } from 'vitest'
import type { Forecast, ForecastScenario } from '@shared/calc/forecast'
import type { KillzoneCell } from '@shared/calc/intel'
import { FORECAST_BOX, forecastGeometry, purchaseMarkers, spreadEnds, yearLabels } from '../../src/renderer/features/intel/forecastGeometry'
import { cellText, dayParts, DAY_PARTS, mapPitch, partCells, rampSteps } from '../../src/renderer/features/intel/killzoneGeometry'
import { parseSelection, selectionKey } from '../../src/renderer/features/intel/killzoneDrill'

/** A forecast of `years` years: the net worth rising `step` a month from `now`, goals bought in the given months. */
function fc(scenario: ForecastScenario, years: number, step: number, buys: Array<[string, string]> = [], now = 1_000_00): Forecast {
  const months = Array.from({ length: years * 12 }, (_, i) => ({ month: `${2027 + Math.floor((i + 0) / 12)}-${String((i % 12) + 1).padStart(2, '0')}` }))
  return {
    scenario,
    now,
    months,
    monthsNet: months.map((_, i) => now + (i + 1) * step),
    years: Array.from({ length: years }, (_, k) => ({ year: k + 1, month: `${2027 + k}-12` })),
    purchases: buys.map(([goalId, month]) => ({ goalId, name: goalId === 'car' ? 'Samochód' : 'Remont', month, amount: 30_000_00 }))
  } as unknown as Forecast
}

describe('geometria wykresu prognozy wieloletniej', () => {
  const results = [fc('cautious', 5, 100_00), fc('base', 5, 300_00), fc('optimistic', 5, 600_00)]
  const geo = forecastGeometry(results, { width: 600, height: 270, ...FORECAST_BOX.desktop }, { charWidth: 7, everyOtherYear: false })

  it('61 punktów (dziś + 60 miesięcy) od lewego brzegu do prawego brzegu pola; prawa strona zostaje na podpisy końców', () => {
    expect(geo.n).toBe(60)
    expect(geo.lines.base).toHaveLength(61)
    expect(geo.plotRight).toBe(600 - 104)
    expect(geo.x(0)).toBe(0)
    expect(geo.x(60)).toBe(geo.plotRight)
    expect(geo.lines.base[0]![1]).toBe(geo.lines.cautious[0]![1])
    expect(geo.lines.optimistic[60]![1]).toBeLessThan(geo.lines.base[60]![1])
    expect(geo.lines.base[60]![1]).toBeLessThan(geo.lines.cautious[60]![1])
  })

  it('pasmo między najniższym a najwyższym scenariuszem w każdym punkcie', () => {
    expect(geo.band.upper[60]![1]).toBe(geo.lines.optimistic[60]![1])
    expect(geo.band.lower[60]![1]).toBe(geo.lines.cautious[60]![1])
    expect(geo.band.upper).toHaveLength(61)
  })

  it('oś od zera do okrągłej kwoty nad najwyższą; rok w środku swojego zakresu, kreski na granicach lat', () => {
    expect(geo.ticks[0]!.value).toBe(0)
    expect(geo.ticks.at(-1)!.value).toBeGreaterThanOrEqual(1_000_00 + 60 * 600_00)
    expect(geo.years.map((y) => y.text)).toEqual(['2027', '2028', '2029', '2030', '2031'])
    expect(geo.years[0]!.x).toBe(geo.x(6))
    expect(geo.years[2]!.x).toBe(geo.x(30))
    expect(geo.boundaries).toHaveLength(6)
    expect(geo.boundaries[0]).toBe(0)
    expect(geo.boundaries.at(-1)).toBe(geo.plotRight)
  })

  it('końce: trzy podpisy co najmniej 30 px od siebie, najniższy zostaje przy swojej kropce', () => {
    const close = spreadEnds([{ scenario: 'cautious', y: 200 }, { scenario: 'base', y: 190 }, { scenario: 'optimistic', y: 120 }], 30)
    expect(close.find((e) => e.scenario === 'cautious')!.y).toBe(200)
    expect(close.find((e) => e.scenario === 'base')!.y).toBe(170)
    expect(close.find((e) => e.scenario === 'optimistic')!.y).toBe(120)
    expect(close.find((e) => e.scenario === 'base')!.dotY).toBe(190)
    const ys = geo.ends.map((e) => e.y).sort((a, b) => a - b)
    expect(ys[1]! - ys[0]!).toBeGreaterThanOrEqual(30)
    expect(ys[2]! - ys[1]!).toBeGreaterThanOrEqual(30)
  })
})

describe('oś lat', () => {
  const x = (i: number) => (i * 290) / 60
  const ends = ['2027-12', '2028-12', '2029-12', '2030-12', '2031-12']

  it('komputer: wszystkie lata, gdy się mieszczą obok „dziś”', () => {
    const wide = (i: number) => (i * 500) / 60
    expect(yearLabels(ends, wide, { left: 0, right: 500, charWidth: 7, gap: 4, everyOther: false }).map((y) => y.text)).toEqual(['2027', '2028', '2029', '2030', '2031'])
  })

  it('telefon: co drugi rok licząc od ostatniego, bez słowa nachodzącego na „dziś”', () => {
    expect(yearLabels(ends, x, { left: 0, right: 290, charWidth: 6.4, gap: 4, everyOther: true }).map((y) => y.text)).toEqual(['2029', '2031'])
    expect(yearLabels(ends.slice(0, 3), (i) => (i * 290) / 36, { left: 0, right: 290, charWidth: 6.4, gap: 4, everyOther: true }).map((y) => y.text)).toEqual(['2027', '2029'])
  })
})

describe('znaczniki zakupów celów', () => {
  it('ten sam miesiąc w dwóch scenariuszach – jeden znacznik główny z nazwą; inny miesiąc – krótki, „później”', () => {
    const r = [fc('cautious', 5, 1, [['car', '2030-09']]), fc('base', 5, 1, [['car', '2029-06']]), fc('optimistic', 5, 1, [['car', '2029-06']])]
    const m = purchaseMarkers(r)
    expect(m).toHaveLength(2)
    expect(m[0]).toMatchObject({ month: '2029-06', main: true, scenarios: ['base', 'optimistic'], relation: null, goals: [{ name: 'Samochód', amount: 30_000_00 }] })
    expect(m[0]!.index).toBe(30)
    expect(m[1]).toMatchObject({ month: '2030-09', main: false, scenarios: ['cautious'], relation: 'later', goals: [] })
    expect(m[1]!.index).toBe(45)
  })

  it('scenariusz kupujący wcześniej – „earlier”; dwa cele w jednym miesiącu – jeden znacznik z dwoma nazwami; poza prognozą – brak', () => {
    const r = [fc('cautious', 3, 1, [['car', '2028-03']]), fc('base', 3, 1, [['car', '2028-06'], ['fix', '2028-06']]), fc('optimistic', 3, 1, [['car', '2031-01']])]
    const m = purchaseMarkers(r)
    expect(m.map((x) => [x.month, x.main, x.relation, x.goals.map((g) => g.name)])).toEqual([
      ['2028-03', false, 'earlier', []],
      ['2028-06', true, null, ['Samochód', 'Remont']]
    ])
    expect(purchaseMarkers([fc('base', 1, 1)])).toEqual([])
  })
})

describe('mapa „Kiedy wydajesz”: rampa i pory dnia', () => {
  const cell = (weekday: number, hour: number, cost: number, count = 1): KillzoneCell => ({ weekday, hour, cost, count })

  it('rampa: najdroższa – najciemniejszy krok 4, reszta według kwartylu miejsca wśród komórek (najtańsza – 0)', () => {
    expect(rampSteps([10, 20, 30, 40, 50, 60, 70, 80, 5200])).toEqual([0, 0, 0, 1, 1, 2, 2, 3, 4])
    // A single cell, and equal ones: the dearest.
    expect(rampSteps([40])).toEqual([4])
    expect(rampSteps([40, 40])).toEqual([4, 4])
    expect(rampSteps([])).toEqual([])
  })

  it('pory dnia 06–09 … 21–24; godziny nocne dodają pierwszy wiersz 00–06', () => {
    expect(DAY_PARTS.map(([a, b]) => `${a}-${b}`)).toEqual(['6-9', '9-12', '12-15', '15-18', '18-21', '21-24'])
    expect(dayParts([cell(1, 12, 1)])).toBe(DAY_PARTS)
    expect(dayParts([cell(1, 2, 1)])[0]).toEqual([0, 6])
  })

  it('komórka pory dnia sumuje godziny pory danego dnia (koszt i liczbę zakupów), godziny poza porami – pomijane', () => {
    const cells = new Map([cell(1, 12, 100), cell(1, 14, 50, 2), cell(1, 15, 30), cell(2, 12, 7), cell(1, 23, 9)].map((c) => [`${c.weekday}:${c.hour}`, c]))
    const parts = partCells(cells, DAY_PARTS)
    expect(parts.get('1:12')).toEqual({ weekday: 1, from: 12, to: 15, cost: 150, count: 3 })
    expect(parts.get('1:15')).toMatchObject({ cost: 30 })
    expect(parts.get('2:12')).toMatchObject({ cost: 7 })
    expect(parts.get('1:21')).toMatchObject({ cost: 9 })
    expect(parts.has('1:6')).toBe(false)
    expect(partCells(new Map([['1:2', cell(1, 2, 5)]]), DAY_PARTS).size).toBe(0)
  })

  it('podpis najdroższej: „wt 11–12” (godzina), „wt 9–12” (pora)', () => {
    expect(cellText(2, 11, 12)).toBe('wt 11–12')
    expect(cellText(2, 9, 12)).toBe('wt 9–12')
  })

  it('wybór komórki: godzina „3:12” albo pora „3:12-14” – klucz i odczyt', () => {
    expect(selectionKey(3, 12)).toBe('3:12')
    expect(selectionKey(3, 12, 14)).toBe('3:12-14')
    expect(parseSelection('3:12')).toEqual({ weekday: 3, hour: 12, lastHour: 12 })
    expect(parseSelection('3:12-14')).toEqual({ weekday: 3, hour: 12, lastHour: 14 })
    expect(parseSelection(null)).toBeNull()
  })
})

describe('mapPitch – komórki mapy na telefonie ≥ 44 px (R2 przeglądu)', () => {
  it('6 pór na 326 px: ok. 49 px na kolumnę', () => {
    expect(mapPitch(326, 30, 6, true)).toBeCloseTo(296 / 6)
  })
  it('noc daje 7 kolumn: nigdy poniżej 46 (44 + odstęp) – mapa przewija się w bok', () => {
    expect(mapPitch(326, 30, 7, true)).toBe(46)
    expect(mapPitch(300, 30, 7, true)).toBe(46)
  })
  it('komputer dzieli szerokość bez minimum; brak miejsca – 0', () => {
    expect(mapPitch(400, 34, 17, false)).toBeCloseTo(366 / 17)
    expect(mapPitch(20, 30, 6, true)).toBe(0)
  })
})
