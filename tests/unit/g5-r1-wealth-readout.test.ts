// The review R1 of G5 (1.24.5, X-9, T698): the phone's readout under the wealth curve says the week under the finger – on the empty
// weeks before the first one (the room for its label) the first week, never the latest.
import { describe, expect, it, vi } from 'vitest'
import type { WealthPoint } from '@shared/calc/intel'

vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => undefined, removeItem: () => undefined })
vi.stubGlobal('window', { fi: {} })
const { wealthShown } = await import('../../src/renderer/features/intel/charts')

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
