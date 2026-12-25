// T995 (1.29.0): a hand-typed expense without a category joined with its row of the bank – „BLIK 48501, 35 zł” with
// „BIEDRONKA” stayed without one, though the file recognized it, and the bar said „bez decyzji: 0”. The stores talk to
// the main process through window.fi (preload): a mock writing nothing.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { FolderStatus, Snapshot } from '@shared/api'
import { createDefaultSettings } from '@shared/defaults'
import { brandHistory } from '@shared/import/officer'
import { brandById } from '@shared/import/brands'
import { importGroups, type RowPlan } from '@shared/import/reconcile'
import { COLLECTIONS } from '@shared/paths'
import { MBANK_ACCOUNT_ID, SCHEMA_VERSION, containerSchema, defaultCategoryId, transactionSchema, type Transaction } from '@shared/schema'
import { listaCsv, type CsvBuy } from '../e2e/mbank-csv'

const api = {
  saveRecord: vi.fn(async (_c: string, record: { id: string }) => ({ record, relPath: `${record.id}.json`, readOnly: false })),
  saveRecords: vi.fn(async (_c: string, records: Array<{ id: string }>) => records.map((record) => ({ id: record.id, entry: { record, relPath: `${record.id}.json`, readOnly: false } }))),
  saveSettings: vi.fn(async (f: unknown) => f),
  deleteRecord: vi.fn(async () => undefined),
  deleteRecords: vi.fn(async (_c: string, ids: readonly string[]) => ids.map((id) => ({ id }))),
  historyKeep: vi.fn(async () => undefined),
  historyDeleted: vi.fn(async (): Promise<unknown[]> => []),
  historyList: vi.fn(async () => [{}]),
  importBackup: vi.fn(async () => '/kopie/pre-import.zip'),
  folderShown: vi.fn(async () => undefined)
}
const storage = new Map<string, string>()
vi.stubGlobal('localStorage', { getItem: (k: string) => storage.get(k) ?? null, setItem: (k: string, v: string) => void storage.set(k, v), removeItem: (k: string) => void storage.delete(k) })
vi.stubGlobal('window', { fi: api })
const data = await import('../../src/renderer/store/data')
const state = await import('../../src/renderer/features/import/state')
const { undoImport } = await import('../../src/renderer/features/import/batches')
const { categorizeRest, uncategorizedIn } = await import('../../src/renderer/features/import/counts')

const AT = '2026-10-20T10:00:00.000Z'
/** Where the dictionary puts Biedronka. */
const FOOD = defaultCategoryId(...brandById('biedronka')!.category!)
const PERIOD = { from: '2026-10-01', to: '2026-10-31' }
let n = 0
const typed = (over: Partial<Transaction> = {}): Transaction =>
  transactionSchema.parse({ schemaVersion: SCHEMA_VERSION, id: `01KT995${String(++n).padStart(19, '0')}`, createdAt: AT, updatedAt: AT, date: '2026-10-20', time: '18:20', accountId: MBANK_ACCOUNT_ID, kind: 'expense', amount: -3500, counterparty: 'BLIK 48501', ...over })

let folder = 0
function open(transactions: Transaction[], records: Partial<Record<(typeof COLLECTIONS)[number], Array<{ id: string }>>> = {}): void {
  const fi = createDefaultSettings('2026-01-01T00:00:00.000Z')
  const all = { ...records, transactions }
  const snapshot = Object.fromEntries(COLLECTIONS.map((c) => [c, ((all as Record<string, Array<{ id: string }>>)[c] ?? []).map((record) => ({ record, relPath: `${c}/${record.id}.json`, readOnly: false }))])) as unknown as Snapshot['records']
  const status: FolderStatus = { dataDir: `/dane-t995-${++folder}`, available: true, readOnly: false, readOnlyReason: null, folderSchemaVersion: 1, appSchemaVersion: 1, otherMachines: [], migratedFrom: null, backupPath: null }
  data.applySnapshot({ fi, records: snapshot, problems: [], conflicts: [], status, loadMs: 0 })
}
const s = () => state.useImport.getState()
const read = async (buys: readonly CsvBuy[]) => state.loadImportFile('lista.csv', new TextEncoder().encode(listaCsv(buys, PERIOD, null)))
const merges = () => s().plan!.rows.filter((p): p is Extract<RowPlan, { status: 'merge' }> => p.status === 'merge')
const undecided = () => uncategorizedIn(s().plan!, s().choices, importGroups(s().plan, s().choices.restoreDeleted))
const now = (id: string) => data.useData.getState().records.transactions[id]!.record
const all = () => Object.values(data.useData.getState().records.transactions).map((r) => r.record)
const categories = () => data.useData.getState().fi!.settings.categories
const other = () => categories().find((c) => !c.archived && c.parentId && c.id !== FOOD)!.id

const BIEDRONKA = { date: '2026-10-21', amount: 35, name: 'BIEDRONKA 1234 WARSZAWA' }
const UNKNOWN = { date: '2026-10-21', amount: 35, name: 'WERANDA GORNA' }

beforeEach(() => storage.clear())

describe('wpis ręczny bez kategorii połączony z wierszem banku (T995)', () => {
  it('„BLIK 48501, 35 zł” z wierszem „BIEDRONKA” dostaje kategorię z pliku i resztę zostawia; „Cofnij import” oddaje stan sprzed', async () => {
    const own = typed({ note: 'na wieczór', tags: ['dom'] })
    open([own])
    await read([BIEDRONKA])
    expect(merges()).toHaveLength(1)
    expect(undecided()).toBe(0)
    const done = await state.runImport()
    expect(done?.counts).toMatchObject({ created: 0, merged: 1 })
    expect(now(own.id)).toMatchObject({ categoryId: FOOD, counterparty: 'BLIK 48501', time: '18:20', note: 'na wieczór', tags: ['dom'], date: '2026-10-21', amount: -3500 })
    expect(await undoImport(done!.batchId!)).toBe(true)
    expect(now(own.id)).toMatchObject({ categoryId: null, bank: null, date: '2026-10-20', counterparty: 'BLIK 48501' })
  })

  it('kategoria wybrana po imporcie zostaje przy „Cofnij import”; ponowny import pliku niczego nie dopisuje ani nie zmienia', async () => {
    const own = typed()
    open([own])
    await read([BIEDRONKA])
    const done = await state.runImport()
    const mine = other()
    data.updateRecord('transactions', own.id, (t) => ({ ...t, categoryId: mine }))
    await read([BIEDRONKA])
    expect(s().plan!.rows.map((p) => p.status)).toEqual(['known'])
    expect(undecided()).toBe(0)
    await state.runImport()
    expect(all()).toHaveLength(1)
    expect(now(own.id).categoryId).toBe(mine)
    expect(await undoImport(done!.batchId!)).toBe(true)
    expect(now(own.id)).toMatchObject({ categoryId: mine, bank: null })
  })

  it('kategorii wpisu import nigdy nie zmienia; podział, zakup za osobę, wspólny, prezent, opłata, cel i przychód bez kategorii – też zostają', async () => {
    const mine = other()
    const cat = typed({ categoryId: mine })
    open([cat])
    await read([BIEDRONKA])
    await state.runImport()
    expect(now(cat.id).categoryId).toBe(mine)
    const fee = containerSchema.parse({ schemaVersion: SCHEMA_VERSION, id: '01KT995CZYNSZ0000000000001', createdAt: AT, updatedAt: AT, name: 'Czynsz', counterparty: 'SPOLDZIELNIA', amount: 3500, dueMonth: '2026-10', dueDay: 20 })
    const kept: Array<Partial<Transaction>> = [
      { splits: [{ id: '01KT995PARAG00000000000001', amount: -2000, categoryId: mine }, { id: '01KT995PARAG00000000000002', amount: -1500, categoryId: null }] as Transaction['splits'] },
      { refundable: true, memberId: firstMember() },
      { refundable: true, memberId: firstMember(), gift: true },
      { share: { mode: 'equal', lines: [{ memberId: null, value: 0, gift: false }, { memberId: firstMember(), value: 0, gift: false }] } },
      { containerId: fee.id },
      { goalId: '01KT995ZB00000000000000001' }
    ]
    for (const over of kept) {
      const t = typed(over)
      open([t], { containers: [fee] })
      await read([BIEDRONKA])
      expect(merges(), JSON.stringify(over)).toHaveLength(1)
      const before = undecided()
      const done = await state.runImport()
      expect(done?.counts.merged, JSON.stringify(over)).toBe(1)
      const { categoryId, splits, refundable, memberId, gift, containerId, goalId } = now(t.id)
      expect({ categoryId, splits, refundable, memberId, gift, containerId, goalId }, JSON.stringify(over)).toEqual({ categoryId: null, splits: t.splits, refundable: t.refundable, memberId: t.memberId, gift: t.gift, containerId: t.containerId, goalId: t.goalId })
      // None of them waits for a category of the file.
      expect(before, JSON.stringify(over)).toBe(0)
    }
  })

  it('nierozpoznany sklep: połączony wpis liczy się do „bez decyzji” i do „Skategoryzuj pozostałe”, a po decyzji przy wierszu ją dostaje', async () => {
    const own = typed()
    open([own])
    await read([UNKNOWN])
    expect(merges()).toHaveLength(1)
    expect(undecided()).toBe(1)
    const done = await state.runImport()
    expect(now(own.id).categoryId).toBeNull()
    expect(categorizeRest([...done!.created, ...done!.joined], data.useData.getState().records.transactions)).toEqual({ from: '2026-10-21', count: 1 })
    expect(await undoImport(done!.batchId!)).toBe(true)
    // The same file, decided this time.
    await read([UNKNOWN])
    const p = merges()[0]!
    const mine = other()
    state.chooseRow(p.key, { kind: 'expense', categoryId: mine, refundable: false, household: false, memberId: null, advance: false, counterAccountId: null })
    expect(undecided()).toBe(0)
    await state.runImport()
    expect(now(own.id).categoryId).toBe(mine)
  })

  it('decyzja o sklepie w pliku obejmuje połączony wpis tego sklepu; „za domownika” i przelew – nie (wpis zostaje bez kategorii)', async () => {
    for (const [choice, expected] of [
      [{ kind: 'expense' as const, refundable: false }, 'category'],
      [{ kind: 'expense' as const, refundable: true }, 'none'],
      [{ kind: 'transfer' as const, refundable: false }, 'none']
    ] as const) {
      const own = typed()
      open([own])
      await read([UNKNOWN, { ...UNKNOWN, date: '2026-10-10', amount: 12.5 }])
      expect(merges()).toHaveLength(1)
      expect(undecided()).toBe(2)
      const g = importGroups(s().plan)[0]!
      const mine = other()
      state.decideGroup(g.group, { ...g.proposed, ...choice, categoryId: choice.kind === 'expense' ? mine : null, memberId: choice.refundable ? firstMember() : null })
      expect(undecided()).toBe(expected === 'category' ? 0 : 1)
      await state.runImport()
      expect(now(own.id)).toMatchObject({ kind: 'expense', categoryId: expected === 'category' ? mine : null, refundable: false, memberId: null })
    }
  })

  it('wiersz „osobno” nie rusza wpisu, a liczy się za siebie', async () => {
    const own = typed()
    open([own])
    await read([UNKNOWN])
    state.setNoMerge(merges()[0]!.key, true)
    expect(undecided()).toBe(1)
    await state.runImport()
    expect(now(own.id)).toMatchObject({ categoryId: null, bank: null })
    expect(all()).toHaveLength(2)
  })

  it('kategoria ze słownika wpisana przy połączeniu nie udaje wyboru użytkownika (D3: „jak ostatnio” tylko z jego decyzji)', async () => {
    const own = typed()
    open([own])
    await read([BIEDRONKA])
    await state.runImport()
    const uses = [...brandHistory(all(), {}).out.values()].flat()
    expect(uses.length).toBeGreaterThan(0)
    expect(uses.every((u) => u.categoryId === FOOD && !u.own)).toBe(true)
  })
})

/** The first member of the household by default. */
function firstMember(): string {
  return createDefaultSettings('2026-01-01T00:00:00.000Z').settings.household.members[0]!.id
}
