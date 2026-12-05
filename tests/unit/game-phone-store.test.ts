/**
 * The game's days frozen on the phone (1.24.0, IP24 – T606, T607): the same code as a computer in use, by the phone's
 * policy – never otherwise than a computer would freeze them. The phone never starts the game (the first computer's day);
 * the days waiting for the bank's data are held for a computer (no question, nothing counted here – the import is a
 * computer's); phone and computer on the same folder: the same days rated the same, and whichever froze them first, the
 * other has nothing to write (no contradictory files, no conflict). The goals of ICTTJ's scenario: the phone follows the
 * one a computer chose – never chooses one itself.
 */
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Snapshot } from '@shared/api'
import { addDays, warsawNow } from '@shared/calc/dates'
import { createDefaultSettings } from '@shared/defaults'
import { COLLECTIONS } from '@shared/paths'
import { balanceSchema, MBANK_ACCOUNT_ID, monthPlanSchema, SCHEMA_VERSION, transactionSchema, type GameMonth, type Settings } from '@shared/schema'
import type { IctjSnapshot } from '@shared/ictj'

const api = {
  saveRecord: vi.fn(async (_c: string, record: { id: string }) => ({ record, relPath: `${record.id}.json`, readOnly: false })),
  saveRecords: vi.fn(async (_c: string, list: Array<{ id: string }>) => list.map((record) => ({ record, relPath: `${record.id}.json`, readOnly: false }))),
  saveSettings: vi.fn(async (f: unknown) => f),
  deleteRecord: vi.fn(async () => undefined),
  deleteRecords: vi.fn(async () => []),
  historyKeep: vi.fn(async () => undefined)
}
vi.stubGlobal('window', { fi: api })
// Now: Wednesday 4 November 2026, noon in Warsaw.
vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] })
vi.setSystemTime(new Date('2026-11-04T11:00:00.000Z'))
afterAll(() => vi.useRealTimers())
const data = await import('../../src/renderer/store/data')
const game = await import('../../src/renderer/store/game')
const sync = await import('../../src/renderer/features/starmap/sync')

const PHONE = { start: false, importWait: 'hold' } as const
const zl = (v: number) => Math.round(v * 100)
const AT = '2026-01-01T00:00:00.000Z'
const TODAY = warsawNow().date
let seq = 0
const nextId = () => `01K3P00000000000000000${String(++seq).padStart(4, '0')}`
const base = () => ({ schemaVersion: SCHEMA_VERSION, id: nextId(), createdAt: AT, updatedAt: AT })
const spend = (date: string, amount: number) => transactionSchema.parse({ ...base(), date, accountId: MBANK_ACCOUNT_ID, kind: 'expense', amount: -zl(amount), counterparty: 'Sklep' })

/** A budget from 1 June with its plan; the game from `gameStart` (null – not started); the same records every time. */
function open(gameStart: string | null, o: { settings?: (s: Settings) => Settings; game?: GameMonth[] } = {}): void {
  const fi = createDefaultSettings(AT)
  const records = Object.fromEntries(COLLECTIONS.map((c) => [c, []])) as unknown as Snapshot['records']
  const entry = <T extends { id: string }>(dir: string, record: T) => ({ record, relPath: `${dir}/${record.id}.json`, readOnly: false })
  seq = 0
  records.balances = [entry('balances', balanceSchema.parse({ ...base(), date: '2026-06-01', accountId: MBANK_ACCOUNT_ID, kind: 'opening', amount: zl(20000) }))]
  records.months = [entry('months', monthPlanSchema.parse({ ...base(), month: '2026-06', salary: zl(4000), envelopes: {} }))]
  records.transactions = [spend(addDays(TODAY, -5), 40), spend(addDays(TODAY, -3), 900), spend(addDays(TODAY, -2), 15)].map((t) => entry('transactions', t))
  records.game = (o.game ?? []).map((g) => entry('game', g))
  const s0 = fi.settings
  const s1: Settings = { ...s0, budget: { ...s0.budget, start: '2026-06-01' }, layers: { ...s0.layers, assumedCosts: zl(3000) }, game: { ...s0.game, start: gameStart } }
  data.applySnapshot({
    fi: { ...fi, settings: o.settings ? o.settings(s1) : s1 },
    records,
    problems: [],
    conflicts: [],
    status: { dataDir: '/dane-telefon', available: true, readOnly: false, readOnlyReason: null, folderSchemaVersion: 1, appSchemaVersion: 1, otherMachines: [], migratedFrom: null, backupPath: null },
    loadMs: 0
  })
}

const months = (): GameMonth[] => data.listOf(data.useData.getState().records.game).sort((a, b) => a.month.localeCompare(b.month))
const frozen = (): string[] => months().flatMap((g) => Object.keys(g.days)).sort()
function advanceAll(now = new Date(), policy: Parameters<typeof game.advancePortion>[2] = {}): number {
  let n = 0
  while (n < 200 && game.advancePortion(null, now, policy)) n++
  return n
}
const imported = (at: string, covered: string) => (s: Settings): Settings => ({ ...s, import: { ...s.import, lastImport: { [MBANK_ACCOUNT_ID]: at }, coveredTo: { [MBANK_ACCOUNT_ID]: covered } } })
const later = (days: number) => new Date(Date.parse('2026-11-04T11:00:00.000Z') + days * 86_400_000)

beforeEach(() => {
  game.useFreezeAsk.setState({ ask: null, dismissed: null })
})

describe('T607: telefon nie startuje gry', () => {
  it('budżet działa, gra bez startu: telefon nic nie zapisuje w fi.json; komputer ustawia start', () => {
    open(null)
    expect(game.advancePortion(null, new Date(), PHONE)).toBe(false)
    expect(data.useData.getState().fi!.settings.game.start).toBeNull()
    game.advancePortion(null, new Date())
    expect(data.useData.getState().fi!.settings.game.start).not.toBeNull()
  })
})

describe('T607: dni bez danych z banku – telefon trzyma je dla komputera', () => {
  it('dni od luki czekają bez pytania na telefonie; po tygodniu dalej czekają (komputer zamroziłby je „jak stoją”)', () => {
    open(addDays(TODAY, -10), { settings: imported(`${addDays(TODAY, -6)}T08:00:00.000Z`, addDays(TODAY, -7)) })
    advanceAll(new Date(), PHONE)
    expect(frozen()).toEqual([-10, -9, -8, -7].map((d) => addDays(TODAY, d)))
    // No question on the phone: the import, its question and „Zamroź bez danych” are a computer's.
    expect(game.useFreezeAsk.getState().ask).toBeNull()
    advanceAll(later(8), PHONE)
    expect(frozen().at(-1)).toBe(addDays(TODAY, -7))
    expect(game.useFreezeAsk.getState().ask).toBeNull()
    // The computer: asks now, and after its week freezes them as they stand (T163) – the phone never ahead of it.
    advanceAll(new Date())
    expect(game.useFreezeAsk.getState().ask).toMatchObject({ from: addDays(TODAY, -6) })
  })
})

describe('T606: telefon i komputer na tym samym folderze – bez sprzecznych zapisów', () => {
  it('te same dni ocenione tak samo; kto zamroził pierwszy – drugi nie ma czego zapisać', () => {
    open(addDays(TODAY, -6))
    advanceAll(new Date())
    const computer = months()
    expect(frozen()).toEqual([-6, -5, -4, -3, -2].map((d) => addDays(TODAY, d)))

    // The phone on the same records (the same moment): the same months, day by day.
    open(addDays(TODAY, -6))
    advanceAll(new Date(), PHONE)
    const phone = months()
    expect(phone.map((m) => [m.month, m.days, m.missions])).toEqual(computer.map((m) => [m.month, m.days, m.missions]))

    // The computer's months came to the phone (OneDrive): nothing left for the phone to write – and the other way round.
    open(addDays(TODAY, -6), { game: computer })
    api.saveRecord.mockClear()
    api.saveRecords.mockClear()
    expect(advanceAll(new Date(), PHONE)).toBe(0)
    open(addDays(TODAY, -6), { game: phone })
    expect(advanceAll(new Date())).toBe(0)
    expect(api.saveRecord).not.toHaveBeenCalled()
    expect(api.saveRecords).not.toHaveBeenCalled()
  })
})

describe('T607: cele scenariusza ICTTJ na telefonie – scenariusz wybiera komputer', () => {
  const PLAN = '01KPRGN0000000000000000001'
  const GOAL = '01KG0000000000000000000001'
  const snap: IctjSnapshot = {
    dir: 'ICT Trade Journal',
    status: 'ok',
    message: null,
    entries: [],
    warnings: [],
    readAt: '2026-11-04T10:59:00.000Z',
    forecasts: [{ id: PLAN, name: 'Plan', currency: 'PLN', updatedAt: '2026-10-05T10:00:00.000Z', goals: [{ id: GOAL, name: 'Wakacje', month: '2027-01', amount: zl(3000), enabled: true }] }]
  }
  const goals = () => data.listOf(data.useData.getState().records.goals).map((g) => [g.id, g.name, g.target, g.source])
  const chosen = () => data.useData.getState().fi!.settings.ictj.forecastId

  it('żaden nie wybrany na komputerze: telefon niczego nie wybiera i nic nie zapisuje; komputer bierze ostatnio zmieniony', () => {
    open('2026-06-01')
    api.saveSettings.mockClear()
    api.saveRecord.mockClear()
    api.saveRecords.mockClear()
    expect(sync.followIctjGoals(snap, { choose: false })).toBe(false)
    expect([chosen(), goals()]).toEqual([null, []])
    expect(api.saveSettings).not.toHaveBeenCalled()
    expect(api.saveRecord).not.toHaveBeenCalled()
    expect(api.saveRecords).not.toHaveBeenCalled()
    expect(sync.followIctjGoals(snap)).toBe(true)
    expect([chosen(), goals()]).toEqual([PLAN, [[GOAL, 'Wakacje', zl(3000), 'ictj']]])
  })

  it('wybrany na komputerze: telefon prowadzi jego cele jak komputer – ten sam cel, potem żaden nie ma czego zapisać', () => {
    open('2026-06-01', { settings: (s) => ({ ...s, ictj: { ...s.ictj, forecastId: PLAN } }) })
    expect(sync.followIctjGoals(snap, { choose: false })).toBe(true)
    expect(goals()).toEqual([[GOAL, 'Wakacje', zl(3000), 'ictj']])
    expect(sync.followIctjGoals(snap)).toBe(false)
    expect(sync.followIctjGoals(snap, { choose: false })).toBe(false)
    expect(goals()).toEqual([[GOAL, 'Wakacje', zl(3000), 'ictj']])
  })
})
