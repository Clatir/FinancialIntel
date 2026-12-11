// W1 of the charts 6a (1.26.0, D118, T784–T786): where the wealth chart's weeks, running peak, second line, new highs and the
// deepest drop stand – pure geometry of the chart in `charts.tsx`.
import { describe, expect, it } from 'vitest'
import type { StructureMark, WealthPoint } from '@shared/calc/intel'
import { captionSide, deepestDrop, newHighs, WEALTH_BOX, wealthGeometry } from '../../src/renderer/features/intel/wealthGeometry'

const point = (date: string, value: number, drawdown = 0): WealthPoint => ({ date, value, drawdown })
// 10 000 → 12 000 (peak) → 9 000 (drop −3 000) → 9 500 → 13 000 (new peak).
const points = [point('2026-10-04', 10_000_00), point('2026-10-11', 12_000_00), point('2026-10-18', 9_000_00, -3_000_00), point('2026-10-25', 9_500_00, -2_500_00), point('2026-11-01', 13_000_00)]
const box = { width: 400, height: 250, right: 58, bottom: 24, top: 12 }
const mark = (date: string, kind: StructureMark['kind'], direction: StructureMark['direction']): StructureMark => ({ date, kind, direction, level: 0 })

describe('geometria krzywej majątku', () => {
  const geo = wealthGeometry(points, undefined, [], box)

  it('tygodnie równo od lewego brzegu do prawego brzegu pola (oś kwot po prawej zostaje poza nim)', () => {
    expect(geo.plotRight).toBe(342)
    expect(geo.x(0)).toBe(0)
    expect(geo.x(4)).toBe(342)
    expect(geo.x(2)).toBe(171)
    expect(geo.plotBottom).toBe(226)
  })

  it('oś od zera do okrągłej kwoty nad najwyższą; wyższa kwota – wyżej (y mniejsze)', () => {
    expect(geo.ticks[0]).toEqual({ value: 0, y: 226 })
    expect(geo.ticks.at(-1)!.value).toBeGreaterThanOrEqual(13_000_00)
    expect(geo.ticks.at(-1)!.y).toBe(12)
    expect(geo.line[4]![1]).toBeLessThan(geo.line[0]![1])
    expect(geo.line[2]![1]).toBeGreaterThan(geo.line[1]![1])
  })

  it('szczyt biegnący = wartość − spadek: w dołku nad linią, w nowym szczycie na linii', () => {
    expect(geo.peak[2]![1]).toBe(geo.line[1]![1])
    expect(geo.peak[3]![1]).toBe(geo.line[1]![1])
    expect(geo.peak[4]![1]).toBe(geo.line[4]![1])
    expect(geo.peak[0]![1]).toBe(geo.line[0]![1])
  })

  it('największy spadek: tydzień i kwota; bez spadku – brak', () => {
    expect(geo.trough).toEqual({ index: 2, drawdown: -3_000_00 })
    expect(deepestDrop(points.map((p) => point(p.date, p.value)))).toBeNull()
    // Equal drops – the first.
    expect(deepestDrop([point('a', 1, -5), point('b', 1, -5)])?.index).toBe(0)
  })

  it('oś obejmuje minus, gdy majątek zszedł poniżej zera', () => {
    const g = wealthGeometry([point('2026-10-04', -2_000_00), point('2026-10-11', 1_000_00)], undefined, [], box)
    expect(g.ticks[0]!.value).toBeLessThanOrEqual(-2_000_00)
    expect(g.ticks.map((t) => t.value)).toContain(0)
  })

  it('druga linia: według dat tygodni; tydzień bez niej – null; jej wartości liczą się do osi', () => {
    const net = [point('2026-10-11', 30_000_00), point('2026-10-18', 8_000_00)]
    const g = wealthGeometry(points, net, [], box)
    expect(g.second.map((p) => p != null)).toEqual([false, true, true, false, false])
    expect(g.ticks.at(-1)!.value).toBeGreaterThanOrEqual(30_000_00)
    expect(g.second[1]![0]).toBe(g.x(1))
  })

  it('jeden tydzień – bez dzielenia przez zero', () => {
    const g = wealthGeometry([point('2026-10-04', 100)], undefined, [], box)
    expect(g.x(0)).toBe(0)
    expect(Number.isFinite(g.line[0]![1])).toBe(true)
  })
})

describe('nowe szczyty', () => {
  it('tylko znaczniki w górę, które nie są zmianą kierunku; dla tygodni z wykresu; bez powtórek; po kolei', () => {
    const marks = [
      mark('2026-11-01', 'bos', 'up'),
      mark('2026-10-11', 'bos', 'up'),
      mark('2026-10-18', 'bos', 'down'),
      mark('2026-10-25', 'choch', 'up'),
      mark('2026-10-11', 'bos', 'up'),
      mark('2025-01-05', 'bos', 'up')
    ]
    expect(newHighs(points, marks)).toEqual([1, 4])
    expect(newHighs(points, [])).toEqual([])
  })

  it('wykres je dostaje', () => {
    expect(wealthGeometry(points, undefined, [mark('2026-10-11', 'bos', 'up')], box).highs).toEqual([1])
  })
})

describe('podpis największego spadku', () => {
  it('po prawej od linii, a przy końcu wykresu (nie mieści się) – po lewej', () => {
    expect(captionSide(100, 120, 342)).toBe('start')
    expect(captionSide(300, 120, 342)).toBe('end')
  })

  it('wymiary: komputer 12 px, telefon 11 px', () => {
    expect(WEALTH_BOX.desktop.font).toBe(12)
    expect(WEALTH_BOX.phone.font).toBe(11)
  })
})
