// The review R1 of G5 (1.24.5, X-9, T698): the phone's readout under the wealth curve says the week under the finger – on the empty
// weeks before the first one (the room for its label) the first week, never the latest. R2: the finger's week is of the line it was read
// on – new points (the chart drawn anew) say the latest week, never a week chosen on the old line.
import { describe, expect, it, vi } from 'vitest'
import type { WealthPoint } from '@shared/calc/intel'

vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => undefined, removeItem: () => undefined })
vi.stubGlobal('window', { fi: {} })
const { pointedAt, wealthShown } = await import('../../src/renderer/features/intel/charts')

const point = (date: string, value: number): WealthPoint => ({ date, value, drawdown: 0 })
const points = [point('2026-10-04', 100_00), point('2026-10-11', 200_00), point('2026-10-18', 300_00)]

describe('odczyt krzywej majątku na telefonie (przegląd R1 G5)', () => {
  it('palec na pustym tygodniu przed pierwszym – pierwszy tydzień, nie ostatni', () => {
    expect(wealthShown(points, '2026-09-27')?.date).toBe('2026-10-04')
    expect(wealthShown(points, '2026-09-06')?.date).toBe('2026-10-04')
  })

  it('palec na tygodniu – ten tydzień; bez palca – ostatni', () => {
    expect(wealthShown(points, '2026-10-11')?.date).toBe('2026-10-11')
    expect(wealthShown(points, null)?.date).toBe('2026-10-18')
  })

  it('bez punktów – nic', () => {
    expect(wealthShown([], '2026-10-11')).toBeUndefined()
  })
})

describe('odczyt krzywej majątku po zmianie punktów (przegląd R2 G5)', () => {
  it('nowe punkty (inny zakres, nowe dane – wykres narysowany od nowa): tydzień palca ze starej linii zapomniany – ostatni tydzień', () => {
    const pointed = { of: points, time: '2026-10-04' }
    const more = [point('2026-09-27', 50_00), ...points, point('2026-10-25', 400_00)]
    expect(pointedAt(pointed, more)).toBeNull()
    expect(wealthShown(more, pointedAt(pointed, more))?.date).toBe('2026-10-25')
    // A week before the new line's first (the old line's room) – never „the first week” of the new one.
    expect(wealthShown(more.slice(2), pointedAt({ of: points, time: '2026-09-27' }, more.slice(2)))?.date).toBe('2026-10-25')
  })

  it('kontrola: te same punkty – tydzień palca zostaje', () => {
    expect(pointedAt({ of: points, time: '2026-10-11' }, points)).toBe('2026-10-11')
    expect(pointedAt(null, points)).toBeNull()
  })
})
