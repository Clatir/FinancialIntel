/**
 * The evening reminder after midnight in the window (D142, POW-1): with its hour after midnight (this computer's hour, the
 * folder's quiet hours) the evening's answers up to 05:00 are about the day that ended – „Dziś bez wydatków”, the snooze,
 * „Wznów” and the report the notifier and the phone's plan read (`eveningNow`); from 05:00 – today's, as before.
 */
import { afterAll, describe, expect, it, vi } from 'vitest'
import type { Snapshot } from '@shared/api'
import { createDefaultSettings } from '@shared/defaults'
import { DEFAULT_MACHINE_PREFS } from '@shared/machine'
import { COLLECTIONS } from '@shared/paths'

// The renderer's stores talk to the main process through window.fi (preload); here a mock writing nothing.
const api = {
  saveRecord: vi.fn(async (_c: string, record: { id: string }) => ({ record, relPath: `${record.id}.json`, readOnly: false })),
  saveRecords: vi.fn(async () => []),
  saveSettings: vi.fn(async (f: unknown) => f),
  deleteRecord: vi.fn(async () => undefined),
  deleteRecords: vi.fn(async () => []),
  historyKeep: vi.fn(async () => undefined),
  setTrayStatus: vi.fn(async () => undefined)
}
const storage = new Map<string, string>()
vi.stubGlobal('localStorage', { getItem: (k: string) => storage.get(k) ?? null, setItem: (k: string, v: string) => void storage.set(k, v), removeItem: (k: string) => void storage.delete(k) })
vi.stubGlobal('window', Object.assign(new EventTarget(), { fi: api }))
vi.useFakeTimers({ toFake: ['Date'] })
afterAll(() => vi.useRealTimers())

const data = await import('../../src/renderer/store/data')
const { useMachine } = await import('../../src/renderer/store/machine')
const evening = await import('../../src/renderer/features/evening/state')

const AT = '2026-01-01T00:00:00.000Z'

/** A folder with the quiet hours 01:00–07:00; this computer's evening reminder at `eveningTime`. */
function open(eveningTime: string): void {
  const fi = createDefaultSettings(AT)
  const records = Object.fromEntries(COLLECTIONS.map((c) => [c, []])) as unknown as Snapshot['records']
  const s = fi.settings
  data.applySnapshot({
    fi: { ...fi, settings: { ...s, budget: { ...s.budget, start: '2026-10-01' }, orders: { ...s.orders, quietHours: { from: '01:00', to: '07:00' } } } },
    records,
    problems: [],
    conflicts: [],
    status: { dataDir: '/dane-pow1', available: true, readOnly: false, readOnlyReason: null, folderSchemaVersion: 1, appSchemaVersion: 1, otherMachines: [], migratedFrom: null, backupPath: null },
    loadMs: 0
  })
  useMachine.setState({ prefs: { ...DEFAULT_MACHINE_PREFS, notify: { ...DEFAULT_MACHINE_PREFS.notify, eveningTime } } })
  storage.clear()
}
const noSpend = () => data.useData.getState().fi!.settings.game.noSpend

describe('POW-1 (D142): odpowiedzi wieczoru po północy dotyczą dnia, który się skończył', () => {
  it('00:40 przy przypomnieniu o 00:30: „Dziś bez wydatków”, odłożenie i „Wznów” – dzień poprzedni', () => {
    // 14.10.2026, 00:40 Warsaw (CEST).
    vi.setSystemTime(new Date('2026-10-13T22:40:00.000Z'))
    open('00:30')
    expect(evening.eveningDayNow()).toBe('2026-10-13')
    expect(evening.eveningNow()).toEqual({ written: 0, done: false, snooze: null })

    expect(evening.confirmNoSpend()).toBe(true)
    expect(Object.keys(noSpend())).toEqual(['2026-10-13'])
    expect(evening.eveningNow()?.done).toBe(true)
    expect(evening.reopenEvening()).toBe(true)
    expect(noSpend()).toEqual({})

    // Put off for 30 minutes: under the evening's day – the report the notifier reads has it.
    expect(evening.snoozeEvening()).toBe('01:10')
    expect(evening.eveningNow()?.snooze).toEqual({ until: '01:10', n: 1 })
  })

  it('od 05:00 i przy zwykłej godzinie – dzień dzisiejszy, jak dotąd', () => {
    // 14.10.2026, 10:00 Warsaw: the evening of 14.10 comes after the next midnight.
    vi.setSystemTime(new Date('2026-10-14T08:00:00.000Z'))
    open('00:30')
    expect(evening.eveningDayNow()).toBe('2026-10-14')
    expect(evening.confirmNoSpend()).toBe(true)
    expect(Object.keys(noSpend())).toEqual(['2026-10-14'])

    // 00:40 with the reminder at 21:00: the new day's.
    vi.setSystemTime(new Date('2026-10-13T22:40:00.000Z'))
    open('21:00')
    expect(evening.eveningDayNow()).toBe('2026-10-14')
  })
})
