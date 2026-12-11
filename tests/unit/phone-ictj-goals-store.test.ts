/**
 * The goals of ICTTJ's scenario on the phone (1.24.0, IP24 – T607): the phone follows the one a computer chose – never
 * chooses one itself. (The game's part of this file – its days frozen on the phone – went with the game's layer, B3,
 * T729: nothing freezes nor writes `game/*.json` any more.)
 */
import { afterAll, describe, expect, it, vi } from 'vitest'
import type { Snapshot } from '@shared/api'
import { createDefaultSettings } from '@shared/defaults'
import { COLLECTIONS } from '@shared/paths'
import { balanceSchema, MBANK_ACCOUNT_ID, monthPlanSchema, SCHEMA_VERSION, type Settings } from '@shared/schema'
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
const sync = await import('../../src/renderer/features/starmap/sync')

const zl = (v: number) => Math.round(v * 100)
const AT = '2026-01-01T00:00:00.000Z'
let seq = 0
const nextId = () => `01K3P00000000000000000${String(++seq).padStart(4, '0')}`
const base = () => ({ schemaVersion: SCHEMA_VERSION, id: nextId(), createdAt: AT, updatedAt: AT })

/** A budget from 1 June with its plan; `settings` changes the rest. */
function open(o: { settings?: (s: Settings) => Settings } = {}): void {
  const fi = createDefaultSettings(AT)
  const records = Object.fromEntries(COLLECTIONS.map((c) => [c, []])) as unknown as Snapshot['records']
  const entry = <T extends { id: string }>(dir: string, record: T) => ({ record, relPath: `${dir}/${record.id}.json`, readOnly: false })
  seq = 0
  records.balances = [entry('balances', balanceSchema.parse({ ...base(), date: '2026-06-01', accountId: MBANK_ACCOUNT_ID, kind: 'opening', amount: zl(20000) }))]
  records.months = [entry('months', monthPlanSchema.parse({ ...base(), month: '2026-06', salary: zl(4000), envelopes: {} }))]
  const s0 = fi.settings
  const s1: Settings = { ...s0, budget: { ...s0.budget, start: '2026-06-01' }, layers: { ...s0.layers, assumedCosts: zl(3000) } }
  data.applySnapshot({
    fi: { ...fi, settings: o.settings ? o.settings(s1) : s1 },
    records,
    problems: [],
    conflicts: [],
    status: { dataDir: '/dane-telefon', available: true, readOnly: false, readOnlyReason: null, folderSchemaVersion: 1, appSchemaVersion: 1, otherMachines: [], migratedFrom: null, backupPath: null },
    loadMs: 0
  })
}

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
    open()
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
    open({ settings: (s) => ({ ...s, ictj: { ...s.ictj, forecastId: PLAN } }) })
    expect(sync.followIctjGoals(snap, { choose: false })).toBe(true)
    expect(goals()).toEqual([[GOAL, 'Wakacje', zl(3000), 'ictj']])
    expect(sync.followIctjGoals(snap)).toBe(false)
    expect(sync.followIctjGoals(snap, { choose: false })).toBe(false)
    expect(goals()).toEqual([[GOAL, 'Wakacje', zl(3000), 'ictj']])
  })
})
