// DOK-3 (przegląd poprawności 22.12.2026, przegląd R2): the docking window opened from a notification of before – its entry
// since then before the budget's start or before Portfel XTB's opening balance (`openingDaysOf`) – never splits it on
// Portfel XTB: `dockDelivery` refuses with the word and writes nothing (the money is in that balance; before, an operation
// on Portfel XTB and a docking were written), the window shows the same word instead of „Podziel na Portfelu XTB”
// (`splitRefusal`). An entry after the opening balance – split on Portfel XTB as ever.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { RecordEntry, Snapshot } from '@shared/api'
import { deliveries, openingDaysOf, type Delivery } from '@shared/calc/dock'
import { walletOperationId } from '@shared/calc/undock'
import { createDefaultSettings } from '@shared/defaults'
import type { IctjEntry } from '@shared/ictj'
import { COLLECTIONS } from '@shared/paths'
import { balanceSchema, SCHEMA_VERSION, XTB_WALLET_ACCOUNT_ID } from '@shared/schema'

// The renderer's stores talk to the main process through window.fi (preload); here a mock that takes every write.
const saved = <T,>(r: T): RecordEntry<T> => ({ record: r, relPath: 'x.json', readOnly: false })
const api = {
  saveRecord: vi.fn(async (_c: string, r: unknown) => saved(r)),
  saveRecords: vi.fn(async (_c: string, rs: unknown[]) => rs.map((r) => ({ ok: true, entry: saved(r) }))),
  saveSettings: vi.fn(async (f: unknown) => f),
  deleteRecord: vi.fn(async () => undefined),
  deleteRecords: vi.fn(async (_c: string, ids: string[]) => ids.map((id) => ({ id }))),
  historyKeep: vi.fn(),
  historyList: vi.fn(async () => [] as unknown[])
}
vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => undefined, removeItem: () => undefined })
vi.stubGlobal('window', { fi: api })
const data = await import('../../src/renderer/store/data')
const ui = await import('../../src/renderer/store/ui')
const dock = await import('../../src/renderer/features/dock/actions')

// Synthetic data only.
const AT = '2026-11-20T08:00:00.000Z'
const TODAY = '2026-11-20'
// Portfel XTB joined the budget on 10.11 (its opening balance – the money before it is in it).
const wallet = balanceSchema.parse({ schemaVersion: SCHEMA_VERSION, id: '01K9E000000000000000000001', createdAt: AT, updatedAt: AT, date: '2026-11-10', accountId: XTB_WALLET_ACCOUNT_ID, kind: 'opening', amount: 250_000 })
const entry = (id: string, date: string): IctjEntry => ({ id, kind: 'withdrawal', date, amount: 50_000, pool: 'current', note: '', updatedAt: null })

function load(): void {
  const fi = createDefaultSettings('2026-01-01T00:00:00.000Z')
  const records = Object.fromEntries(COLLECTIONS.map((c) => [c, []])) as unknown as Snapshot['records']
  records.balances = [{ record: wallet, relPath: `balances/2026/2026-11-10_${wallet.id}.json`, readOnly: false }]
  data.applySnapshot({
    fi,
    records,
    problems: [],
    conflicts: [],
    status: { dataDir: '/dane', available: true, readOnly: false, readOnlyReason: null, folderSchemaVersion: 1, appSchemaVersion: 1, otherMachines: [], migratedFrom: null, backupPath: null },
    loadMs: 0
  })
}
const delivery = (e: IctjEntry): Delivery =>
  deliveries({
    entries: [e],
    transactions: data.listOf(data.useData.getState().records.transactions),
    dockings: data.listOf(data.useData.getState().records.dockings),
    start: '2026-10-01',
    today: TODAY,
    skipped: [],
    ictjOn: true,
    entriesComplete: true,
    coveredTo: '2026-11-19',
    openings: openingDaysOf([wallet], TODAY)
  }).find((d) => d.key === `ictj:${e.id}`)!
const ids = (collection: 'transactions' | 'dockings') => Object.keys(data.useData.getState().records[collection]).sort()
const lastToast = () => ui.useUi.getState().toasts.at(-1)!

beforeEach(() => {
  ui.useUi.setState({ toasts: [] })
  api.saveRecord.mockClear()
  api.saveRecords.mockClear()
  load()
})

describe('DOK-3 (przegląd R2): okno podziału z dawnego powiadomienia nie dzieli na Portfelu XTB wpisu sprzed salda otwarcia ani sprzed startu', () => {
  it('wpis sprzed salda otwarcia Portfela XTB: „Podziel na Portfelu XTB” odmawia ze słowem, nic nie zapisane', () => {
    const e = entry('01K9E000000000000000000011', '2026-11-03')
    const d = delivery(e)
    expect(d).toMatchObject({ state: 'before-start', opening: true, transaction: null })
    const word = 'Ten wpis jest sprzed salda otwarcia konta – te pieniądze są już w tym saldzie, FI ich nie dzieli.'
    expect(dock.splitRefusal(d)).toBe(word)
    expect(dock.dockDelivery(d, null)).toBe(false)
    expect(lastToast()).toMatchObject({ text: word, kind: 'error' })
    expect(ids('transactions')).toEqual([])
    expect(ids('dockings')).toEqual([])
    expect(api.saveRecord).not.toHaveBeenCalled()
    expect(api.saveRecords).not.toHaveBeenCalled()
  })

  it('wpis sprzed startu budżetu bez pary: odmowa ze słowem o saldach otwarcia, nic nie zapisane', () => {
    const d = delivery(entry('01K9E000000000000000000012', '2026-09-25'))
    expect(d).toMatchObject({ state: 'before-start', transaction: null })
    expect(d.opening).toBeFalsy()
    expect(dock.dockDelivery(d, null)).toBe(false)
    expect(lastToast()).toMatchObject({ text: 'Ten wpis jest sprzed startu budżetu – te pieniądze są już w saldach otwarcia, FI ich nie dzieli.', kind: 'error' })
    expect(ids('transactions')).toEqual([])
    expect(ids('dockings')).toEqual([])
  })

  it('wpis po saldzie otwarcia, bez pary po 3 dniach roboczych – podział na Portfelu XTB jak dotąd', () => {
    const e = entry('01K9E000000000000000000013', '2026-11-12')
    const d = delivery(e)
    expect(d).toMatchObject({ state: 'pending', wallet: true, transaction: null })
    expect(dock.splitRefusal(d)).toBeNull()
    expect(dock.dockDelivery(d, null)).toBe(true)
    expect(ids('transactions')).toEqual([walletOperationId(e.id)])
    expect(ids('dockings')).toHaveLength(1)
  })
})
