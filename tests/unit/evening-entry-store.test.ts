/**
 * The quick entry opened from outside the app (1.29.0, T2): the evening reminder – on the day of its evening, without an
 * hour, „Przypomnij za 30 min” at its top while the evening is open – and the phone's address (`openTag('quick')`); before
 * the folder is read the opening waits for it. Nothing is written by any of them.
 */
import * as React from 'react'
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { QuickAction, QuickData, QuickResult, Snapshot } from '@shared/api'
import { createDefaultSettings } from '@shared/defaults'
import { DEFAULT_MACHINE_PREFS } from '@shared/machine'
import { COLLECTIONS } from '@shared/paths'

const api = {
  saveRecord: vi.fn(async (_c: string, record: { id: string }) => ({ record, relPath: `${record.id}.json`, readOnly: false })),
  saveRecords: vi.fn(async () => []),
  saveSettings: vi.fn(async (f: unknown) => f),
  deleteRecord: vi.fn(async () => undefined),
  deleteRecords: vi.fn(async () => []),
  historyKeep: vi.fn(async () => undefined),
  setTrayStatus: vi.fn(async () => undefined),
  notify: vi.fn(async () => undefined),
  quickOpen: vi.fn(async () => undefined),
  quickData: vi.fn(async (_d: QuickData | null) => undefined),
  quickUpdate: vi.fn(async (_d: QuickData | null) => undefined),
  quickResult: vi.fn(async (_r: QuickResult) => undefined),
  onQuickRequest: vi.fn((_cb: () => void) => () => undefined),
  onQuickVisible: vi.fn((_cb: (on: boolean) => void) => () => undefined),
  onQuickAdd: vi.fn((_cb: (raw: unknown) => void) => () => undefined),
  onQuickAct: vi.fn((_cb: (action: QuickAction) => void) => () => undefined),
  onQuickData: vi.fn(() => () => undefined),
  onQuickResult: vi.fn(() => () => undefined),
  onQuickUpdate: vi.fn(() => () => undefined),
  onMachinePrefs: vi.fn(() => () => undefined)
}
const storage = new Map<string, string>()
vi.stubGlobal('localStorage', { getItem: (k: string) => storage.get(k) ?? null, setItem: (k: string, v: string) => void storage.set(k, v), removeItem: (k: string) => void storage.delete(k) })
vi.stubGlobal('window', Object.assign(new EventTarget(), { fi: api }))
;(globalThis as { React?: unknown }).React = React
vi.useFakeTimers({ toFake: ['Date'] })
afterAll(() => vi.useRealTimers())

const data = await import('../../src/renderer/store/data')
const { useMachine } = await import('../../src/renderer/store/machine')
const { useUi, navigate } = await import('../../src/renderer/store/ui')
const evening = await import('../../src/renderer/features/evening/state')
const quick = await import('../../src/renderer/store/quickHost')
const { openTag } = await import('../../src/renderer/store/notifier')
const { blank, keptDay, snoozable } = await import('../../src/renderer/features/quick/QuickApp')

const AT = '2026-01-01T00:00:00.000Z'
const GROCERIES = '01KDEFCAT00000000000000101'
const MBANK = '01KDEFACC00000000000000001'

function snapshot(quietHours = { from: '23:00', to: '05:00' }): Snapshot {
  const fi = createDefaultSettings(AT)
  const s = fi.settings
  return {
    fi: { ...fi, settings: { ...s, budget: { ...s.budget, start: '2026-10-01' }, orders: { ...s.orders, quietHours } } },
    records: Object.fromEntries(COLLECTIONS.map((c) => [c, []])) as unknown as Snapshot['records'],
    problems: [],
    conflicts: [],
    status: { dataDir: '/dane-t2', available: true, readOnly: false, readOnlyReason: null, folderSchemaVersion: 1, appSchemaVersion: 1, otherMachines: [], migratedFrom: null, backupPath: null },
    loadMs: 0
  }
}
const prefs = (over: Partial<typeof DEFAULT_MACHINE_PREFS.notify> = {}) => useMachine.setState({ prefs: { ...DEFAULT_MACHINE_PREFS, notify: { ...DEFAULT_MACHINE_PREFS.notify, eveningTime: '21:00', ...over } } })
/** Warsaw wall time (CET). */
const at = (local: string) => vi.setSystemTime(new Date(`${local}:00.000+01:00`))

quick.initQuickHost()
const request = api.onQuickRequest.mock.calls.at(-1)![0]
const act = api.onQuickAct.mock.calls.at(-1)![0]
/** The quick window opened: what it gets. */
function opened(): QuickData | null {
  request()
  return api.quickData.mock.calls.at(-1)![0]
}
/** The window's own data without anything asked for. */
const drainOpening = () => void opened()

beforeEach(() => {
  at('2026-12-21T21:05')
  data.applySnapshot(snapshot())
  prefs()
  storage.clear()
  useUi.setState({ toasts: [] })
  drainOpening()
  vi.clearAllMocks()
})

describe('wieczorne przypomnienie otwiera szybki wpis', () => {
  it('na dzień wieczoru, z pustą godziną, bez zmiany ekranu pod spodem; następne otwarcie – jak zwykle', () => {
    navigate({ page: 'month' })
    openTag('evening:2026-12-21')
    expect(api.quickOpen).toHaveBeenCalledTimes(1)
    expect(useUi.getState().route).toEqual({ page: 'month' })
    const d = opened()
    expect(d).toMatchObject({ draftDay: '2026-12-21', fromEvening: true, evening: '2026-12-21' })
    expect(blank(d)).toMatchObject({ date: '2026-12-21', time: null, amount: 0 })
    const next = opened()
    expect([next?.draftDay, next?.fromEvening]).toEqual([undefined, undefined])
    expect(blank(next)).toMatchObject({ date: '2026-12-21', time: '21:05' })
    expect(api.saveRecord).not.toHaveBeenCalled()
  })

  it('dotknięte po północy – dzień, który się skończył; starsze niż wczoraj i bez dnia (dawna wersja) – dzisiejszy wieczór', () => {
    at('2026-12-22T00:10')
    openTag('evening:2026-12-21')
    const d = opened()
    expect(blank(d)).toMatchObject({ date: '2026-12-21', time: null })
    // That evening is over: nothing to put off.
    expect(snoozable(d)).toBe(false)
    openTag('evening:2026-12-18')
    expect(blank(opened())).toMatchObject({ date: '2026-12-22', time: null })
    openTag('evening')
    expect(blank(opened())).toMatchObject({ date: '2026-12-22', time: null })
  })

  it('„Dopisz” z paska: ten sam wpis z pustą godziną, także na komputerze', () => {
    quick.quickOpenOn('2026-12-21', true)
    const d = opened()
    expect(blank(d)).toMatchObject({ date: '2026-12-21', time: null })
    expect(snoozable(d)).toBe(true)
  })

  it('„Przypomnij za 30 min” tylko we wpisie z wieczoru, który trwa: nie po wydatku dnia, nie z wyłączonym przypomnieniem', () => {
    expect(snoozable(opened())).toBe(false)
    openTag('evening:2026-12-21')
    const d = opened()!
    expect(snoozable(d)).toBe(true)
    // The same opening's later data (a series, the folder's change): the evening still open – and closed by an expense.
    expect(snoozable(keptDay(d, quick.quickData()))).toBe(true)
    data.addRecord('transactions', quick.quickTransaction({ ...blank(d), amount: 1250, categoryId: GROCERIES, accountId: MBANK, counterparty: 'Lidl' }) as never)
    expect(snoozable(keptDay(d, quick.quickData()))).toBe(false)

    data.applySnapshot(snapshot())
    prefs({ evening: false })
    openTag('evening:2026-12-21')
    expect(snoozable(opened())).toBe(false)
  })
})

describe('„Przypomnij za 30 min” we wpisie', () => {
  const answer = () => api.quickResult.mock.calls.at(-1)![0]

  it('odkłada przypomnienie i mówi godzinę – we wpisie, nie dymkiem', async () => {
    act({ do: 'snooze', day: '2026-12-21' })
    await vi.waitFor(() => expect(api.quickResult).toHaveBeenCalled())
    expect(answer()).toMatchObject({ ok: true, act: 'snooze', message: 'Przypomnę o 21:35.' })
    expect(evening.eveningNow()?.snooze).toEqual({ until: '21:35', n: 1 })
    expect(useUi.getState().toasts).toEqual([])
    expect(api.saveRecord).not.toHaveBeenCalled()
    expect(api.saveSettings).not.toHaveBeenCalled()
  })

  it('wieczór już zamknięty, już miniony, cisza nocna – mówi, że przypomnienie nie przyjdzie', async () => {
    data.addRecord('transactions', quick.quickTransaction({ ...blank(quick.quickData()), amount: 1250, categoryId: GROCERIES, accountId: MBANK, counterparty: 'Lidl' }) as never)
    act({ do: 'snooze', day: '2026-12-21' })
    await vi.waitFor(() => expect(api.quickResult).toHaveBeenCalledTimes(1))
    expect(answer()).toMatchObject({ ok: true, act: 'snooze', message: 'Wieczorne dopisanie jest już zrobione – przypomnienie nie przyjdzie.' })
    expect(evening.eveningNow()?.snooze).toBeNull()

    data.applySnapshot(snapshot())
    at('2026-12-22T00:10')
    act({ do: 'snooze', day: '2026-12-21' })
    await vi.waitFor(() => expect(api.quickResult).toHaveBeenCalledTimes(2))
    expect(answer().message).toBe('Ten wieczór już się skończył – przypomnienie nie przyjdzie.')
    expect(evening.eveningNow()?.snooze).toBeNull()

    at('2026-12-22T22:40')
    act({ do: 'snooze', day: '2026-12-22' })
    await vi.waitFor(() => expect(api.quickResult).toHaveBeenCalledTimes(3))
    expect(answer().message).toBe('Od 23:00 jest cisza nocna – tego wieczoru przypomnienie już nie przyjdzie.')
  })

  it('zmiana odłożenia jest od razu widoczna dla paska i planu powiadomień telefonu', () => {
    const before = evening.useSnoozes.getState().n
    evening.snoozeEvening()
    expect(evening.useSnoozes.getState().n).toBe(before + 1)
    evening.reopenEvening()
    expect(evening.useSnoozes.getState().n).toBe(before + 2)
  })
})

describe('otwarcie, zanim folder się wczyta (zimny start)', () => {
  const phase = (p: 'boot' | 'setup') => data.useData.setState({ phase: p, ...(p === 'boot' ? { fi: null } : {}) })

  it('czeka na folder i otwiera się raz – ostatnie z próśb', () => {
    phase('boot')
    openTag('quick')
    openTag('evening:2026-12-21')
    expect(api.quickOpen).not.toHaveBeenCalled()
    data.applySnapshot(snapshot())
    expect(api.quickOpen).toHaveBeenCalledTimes(1)
    expect(opened()).toMatchObject({ draftDay: '2026-12-21' })
    data.applySnapshot(snapshot())
    expect(api.quickOpen).toHaveBeenCalledTimes(1)
  })

  it('adres otwiera zwykły wpis: dziś, teraz, bez „Przypomnij za 30 min”', () => {
    openTag('quick')
    expect(api.quickOpen).toHaveBeenCalledTimes(1)
    const d = opened()
    expect(blank(d)).toMatchObject({ date: '2026-12-21', time: '21:05' })
    expect(snoozable(d)).toBe(false)
  })

  it('folder się nie otworzył albo wczytał się po minucie – nic nie wyskakuje', () => {
    phase('boot')
    openTag('quick')
    phase('setup')
    data.applySnapshot(snapshot())
    expect(api.quickOpen).not.toHaveBeenCalled()

    phase('setup')
    openTag('quick')
    data.applySnapshot(snapshot())
    expect(api.quickOpen).not.toHaveBeenCalled()

    phase('boot')
    openTag('quick')
    at('2026-12-21T21:07')
    data.applySnapshot(snapshot())
    expect(api.quickOpen).not.toHaveBeenCalled()
  })
})
