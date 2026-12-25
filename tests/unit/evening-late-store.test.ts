/**
 * The evening reminder after midnight in the window (D142, POW-1): with its hour after midnight (this computer's hour, the
 * folder's quiet hours) the evening's answers up to 05:00 are about the day that ended – the snooze, „Wznów” and the report the notifier and the phone's plan read (`eveningNow`); from 05:00 – today's, as before.
 */
import * as React from 'react'
import { afterAll, describe, expect, it, vi } from 'vitest'
import type { QuickData, Snapshot } from '@shared/api'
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
  setTrayStatus: vi.fn(async () => undefined),
  // The quick entry (`store/quickHost.ts`).
  quickOpen: vi.fn(async () => undefined),
  quickData: vi.fn(async (_d: QuickData | null) => undefined),
  quickUpdate: vi.fn(async (_d: QuickData | null) => undefined),
  quickResult: vi.fn(async () => undefined),
  onQuickRequest: vi.fn((_cb: () => void) => () => undefined),
  onQuickVisible: vi.fn((_cb: (on: boolean) => void) => () => undefined),
  onQuickAdd: vi.fn((_cb: (raw: unknown) => void) => () => undefined),
  onQuickAct: vi.fn((_cb: (action: unknown) => void) => () => undefined),
  onQuickData: vi.fn(() => () => undefined),
  onQuickResult: vi.fn(() => () => undefined),
  onQuickUpdate: vi.fn(() => () => undefined),
  onMachinePrefs: vi.fn(() => () => undefined)
}
const storage = new Map<string, string>()
vi.stubGlobal('localStorage', { getItem: (k: string) => storage.get(k) ?? null, setItem: (k: string, v: string) => void storage.set(k, v), removeItem: (k: string) => void storage.delete(k) })
vi.stubGlobal('window', Object.assign(new EventTarget(), { fi: api }))
// The tsx files of the app use the automatic JSX runtime; Vitest's own transform wants `React` in scope.
;(globalThis as { React?: unknown }).React = React
vi.useFakeTimers({ toFake: ['Date'] })
afterAll(() => vi.useRealTimers())

const data = await import('../../src/renderer/store/data')
const { useMachine } = await import('../../src/renderer/store/machine')
const evening = await import('../../src/renderer/features/evening/state')
const quick = await import('../../src/renderer/store/quickHost')
const { blank, keptDay } = await import('../../src/renderer/features/quick/QuickApp')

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
/** A day confirmed without expenses by an earlier version (another computer may still run it). */
const confirmedBefore = (day: string) => data.useData.setState((s) => ({ fi: { ...s.fi!, settings: { ...s.fi!.settings, game: { ...s.fi!.settings.game, noSpend: { [day]: AT } } } } }))

describe('POW-1 (D142): odpowiedzi wieczoru po północy dotyczą dnia, który się skończył', () => {
  it('00:40 przy przypomnieniu o 00:30: dzień potwierdzony, odłożenie i „Wznów” – dzień poprzedni', () => {
    // 14.10.2026, 00:40 Warsaw (CEST).
    vi.setSystemTime(new Date('2026-10-13T22:40:00.000Z'))
    open('00:30')
    expect(evening.eveningDayNow()).toBe('2026-10-13')
    expect(evening.eveningNow()).toEqual({ done: false, snooze: null })

    // Put off for 30 minutes: under the evening's day – the report the notifier reads has it; „Wznów” takes it back.
    expect(evening.snoozeEvening()).toBe('01:10')
    expect(evening.eveningNow()?.snooze).toEqual({ until: '01:10', n: 1 })
    evening.reopenEvening()
    expect(evening.eveningNow()).toEqual({ done: false, snooze: null })

    // Confirmed by an earlier version: the evening stays closed; nothing here takes the day away (1.29.0, D167).
    confirmedBefore('2026-10-13')
    expect(evening.eveningNow()?.done).toBe(true)
    evening.reopenEvening()
    expect(Object.keys(noSpend())).toEqual(['2026-10-13'])
  })

  it('od 05:00 i przy zwykłej godzinie – dzień dzisiejszy, jak dotąd', () => {
    // 14.10.2026, 10:00 Warsaw: the evening of 14.10 comes after the next midnight.
    vi.setSystemTime(new Date('2026-10-14T08:00:00.000Z'))
    open('00:30')
    expect(evening.eveningDayNow()).toBe('2026-10-14')
    confirmedBefore('2026-10-14')
    expect(evening.eveningNow()?.done).toBe(true)

    // 00:40 with the reminder at 21:00: the new day's.
    vi.setSystemTime(new Date('2026-10-13T22:40:00.000Z'))
    open('21:00')
    expect(evening.eveningDayNow()).toBe('2026-10-14')
  })

  it('„Dopisz” po północy: szybki wpis na dzień, który się skończył, bez godziny – raz (przegląd R1)', () => {
    vi.setSystemTime(new Date('2026-10-13T22:40:00.000Z'))
    open('00:30')
    quick.initQuickHost()
    const request = api.onQuickRequest.mock.calls.at(-1)![0]
    quick.quickOpenOn('2026-10-13')
    expect(api.quickOpen).toHaveBeenCalled()
    request()
    const sent = api.quickData.mock.calls.at(-1)![0]
    expect(sent?.draftDay).toBe('2026-10-13')
    // The window's fresh draft: that day, without an hour (as its „wczoraj”) – the evening's report counts it.
    expect(blank(sent)).toMatchObject({ date: '2026-10-13', time: null })
    // The next opening (the shortcut, „Nowa operacja”): today and now again.
    request()
    const again = api.quickData.mock.calls.at(-1)![0]
    expect(again?.draftDay).toBeUndefined()
    expect(blank(again)).toMatchObject({ date: '2026-10-14', time: '00:40' })
  })

  it('odłożenie przed północą przy przypomnieniu po północy nie chowa go do rana (przegląd R1)', () => {
    // 14.10.2026, 23:45 Warsaw: the evening of 14.10 comes at 00:30 of 15.10.
    vi.setSystemTime(new Date('2026-10-14T21:45:00.000Z'))
    open('00:30')
    // 30 minutes – 00:15 – before the reminder's hour: it comes at its hour, never „odłożone do 23:59” till morning.
    expect(evening.snoozeEvening()).toBe('00:30')
    vi.setSystemTime(new Date('2026-10-14T22:31:00.000Z'))
    expect(evening.eveningDayNow()).toBe('2026-10-14')
    expect(evening.eveningNow()?.snooze).toEqual({ until: '00:30', n: 1 })

    // At 00:40 – the real time after midnight.
    vi.setSystemTime(new Date('2026-10-14T22:40:00.000Z'))
    expect(evening.snoozeEvening()).toBe('01:10')

    // A reminder of the evening before midnight: put off to the day's end at most, as before.
    vi.setSystemTime(new Date('2026-10-14T21:45:00.000Z'))
    open('21:00')
    expect(evening.snoozeEvening()).toBe('23:59')
  })

  it('odłożenie z zasobnika w dzień albo wieczorem (przed 23:30) przy przypomnieniu po północy – do jego godziny (przegląd R2)', () => {
    // 14.10.2026, 22:00 Warsaw: 22:30 would hide the night's reminder – every time of it reads „before 22:30” till 05:00.
    vi.setSystemTime(new Date('2026-10-14T20:00:00.000Z'))
    open('00:30')
    expect(evening.snoozeEvening()).toBe('00:30')
    // At 00:30 of 15.10 it is due again (the notifier: time ≥ until; the report: snoozed only while time < until).
    vi.setSystemTime(new Date('2026-10-14T22:30:00.000Z'))
    const until = evening.eveningNow()!.snooze!.until
    expect(['00:30' >= until, '00:30' < until]).toEqual([true, false])
    // In the morning, too.
    vi.setSystemTime(new Date('2026-10-14T08:00:00.000Z'))
    open('00:30')
    expect(evening.snoozeEvening()).toBe('00:30')
    // The reminder at midnight, put off at 23:45: past its hour after midnight – 00:15.
    vi.setSystemTime(new Date('2026-10-14T21:45:00.000Z'))
    open('00:00')
    expect(evening.snoozeEvening()).toBe('00:15')
  })

  it('„Zapisz i następny” i zmiana folderu nie gubią dnia otwarcia – „Wyczyść” i szablon zostają na nim (przegląd R2)', () => {
    vi.setSystemTime(new Date('2026-10-13T22:40:00.000Z'))
    open('00:30')
    const data = quick.quickData()!
    const opened = { ...data, draftDay: '2026-10-13' }
    // New data of the same opening (the answer to a series' save, the folder's change): the day stays.
    expect(keptDay(opened, data)?.draftDay).toBe('2026-10-13')
    expect(blank(keptDay(opened, data))).toMatchObject({ date: '2026-10-13', time: null })
    // A new opening's data says its own day (none, or another).
    expect(keptDay(data, data)?.draftDay).toBeUndefined()
    expect(keptDay(opened, { ...data, draftDay: null })?.draftDay).toBeNull()
    expect(keptDay(opened, null)).toBeNull()
    // Both places of new data of the same opening keep it: `evening-late-sources.test.ts`.
  })

  it('szybki wpis w ciszy nocnej ma pustą godzinę; „Dopisz” i dzień – jak dotąd (1.29.0, D167 P1)', () => {
    open('21:00')
    const data = { ...quick.quickData()!, quietHours: { from: '23:00', to: '05:00' } }
    // 23:30 Warsaw: today, without an hour – nothing to ask about.
    vi.setSystemTime(new Date('2026-10-14T21:30:00.000Z'))
    expect(blank(data)).toMatchObject({ date: '2026-10-14', time: null })
    vi.setSystemTime(new Date('2026-10-15T02:59:00.000Z'))
    expect(blank(data)).toMatchObject({ date: '2026-10-15', time: null })
    // 05:00 and the evening before 23:00 – now, as before; no window before the folder is read.
    vi.setSystemTime(new Date('2026-10-15T03:00:00.000Z'))
    expect(blank(data)).toMatchObject({ date: '2026-10-15', time: '05:00' })
    vi.setSystemTime(new Date('2026-10-14T20:59:00.000Z'))
    expect(blank(data)).toMatchObject({ date: '2026-10-14', time: '22:59' })
    expect(blank({ ...data, draftDay: '2026-10-13' })).toMatchObject({ date: '2026-10-13', time: null })
    // No quiet hours set (00:00–00:00): the hour, whatever it is.
    vi.setSystemTime(new Date('2026-10-14T21:30:00.000Z'))
    expect(blank({ ...data, quietHours: { from: '00:00', to: '00:00' } })).toMatchObject({ time: '23:30' })
  })
})
