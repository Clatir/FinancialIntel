// T998 (D3, 1.29.0): „Ustaw też w N innych: <sklep>” – a category chosen for one operation of a shop, the shop's others
// still without one take it at one click, with „Cofnij”. The stores talk to the main process through window.fi: a mock.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { RecordEntry, Snapshot } from '@shared/api'
import { categoryIndex } from '@shared/calc/operations'
import { shareOf, withShare } from '@shared/calc/share'
import { createDefaultSettings } from '@shared/defaults'
import { COLLECTIONS } from '@shared/paths'
import { defaultCategoryId, HOUSE_MEMBER_ID, MBANK_ACCOUNT_ID, SCHEMA_VERSION, transactionSchema, type Transaction } from '@shared/schema'

const saved = <T,>(r: T): RecordEntry<T> => ({ record: r, relPath: 'x.json', readOnly: false })
const api = {
  saveRecord: vi.fn(async (_c: string, r: unknown) => saved(r)),
  saveRecords: vi.fn(async (_c: string, rs: unknown[]) => rs.map((r) => ({ ok: true, entry: saved(r) }))),
  saveSettings: vi.fn(async (f: unknown) => f),
  deleteRecord: vi.fn(),
  deleteRecords: vi.fn(),
  historyKeep: vi.fn(),
  historyList: vi.fn(async () => [] as unknown[]),
  historyRestore: vi.fn(async () => null)
}
const storage = new Map<string, string>()
vi.stubGlobal('localStorage', { getItem: (k: string) => storage.get(k) ?? null, setItem: (k: string, v: string) => void storage.set(k, v), removeItem: (k: string) => void storage.delete(k) })
vi.stubGlobal('window', { fi: api })
const data = await import('../../src/renderer/store/data')
const ui = await import('../../src/renderer/store/ui')
const ops = await import('../../src/renderer/features/operations/state')
const { sameShopOffer } = await import('../../src/renderer/features/operations/sameShop')

const FOOD = defaultCategoryId(1, 1)
const FUN = defaultCategoryId(6)
const AT = '2026-10-01T10:00:00.000Z'
let seq = 0
const nextId = () => `01KT998${String(++seq).padStart(19, '0')}`
const tx = (over: Partial<Transaction> = {}): Transaction =>
  transactionSchema.parse({ schemaVersion: SCHEMA_VERSION, id: nextId(), createdAt: AT, updatedAt: AT, date: '2026-10-14', accountId: MBANK_ACCOUNT_ID, amount: -1000, counterparty: 'Biedronka', ...over })
/** An operation of the bank: its name as the file has it. */
const banked = (counterparty: string, over: Partial<Transaction> = {}): Transaction =>
  tx({ counterparty, bank: { key: `mbank:${nextId()}`, counterparty, operation: 'ZAKUP PRZY UŻYCIU KARTY', importedAt: AT } as Transaction['bank'], ...over })

type Settings = ReturnType<typeof createDefaultSettings>['settings']
function load(txs: Transaction[], opts: { newer?: readonly Transaction[]; settings?: (s: Settings) => Settings; readOnly?: boolean } = {}): void {
  const fi = createDefaultSettings('2026-01-01T00:00:00.000Z')
  const records = Object.fromEntries(COLLECTIONS.map((c) => [c, []])) as unknown as Snapshot['records']
  records.transactions = [...txs.map((record) => ({ record, readOnly: false })), ...(opts.newer ?? []).map((record) => ({ record, readOnly: true }))].map((e) => ({ ...e, relPath: `transactions/${e.record.id}.json` }))
  data.applySnapshot({
    fi: { ...fi, settings: opts.settings ? opts.settings(fi.settings) : fi.settings },
    records,
    problems: [],
    conflicts: [],
    status: { dataDir: '/dane', available: true, readOnly: !!opts.readOnly, readOnlyReason: null, folderSchemaVersion: 1, appSchemaVersion: 1, otherMachines: [], migratedFrom: null, backupPath: null },
    loadMs: 0
  })
}
const cats = () => categoryIndex(data.useData.getState().fi!.settings.categories)
const offer = (t: Transaction) => sameShopOffer(t.id, cats())
const now = (t: Transaction) => data.useData.getState().records.transactions[t.id]!.record
const toasts = () => ui.useUi.getState().toasts
const settled = () => vi.waitFor(() => expect(toasts().at(-1)?.action?.label).toBe('Cofnij'))

beforeEach(() => {
  storage.clear()
  ui.useUi.setState({ toasts: [] })
  ops.clearTicked()
})

describe('„Ustaw też w N innych: <sklep>” (T998)', () => {
  it('liczy inne operacje tego sklepu bez kategorii z całej historii: wpisane i z banku, także zwrot towaru', () => {
    const own = banked('BIEDRONKA 1234 WARSZAWA', { categoryId: FOOD })
    const waiting = [tx(), banked('BIEDRONKA 77 KRAKOW', { date: '2024-02-03' }), tx({ amount: 500 })]
    const others = [
      tx({ categoryId: FUN }),
      tx({ counterparty: 'Lidl' }),
      // A member's purchase, a fixed cost's payment, a goal's: none of them waits for a category.
      tx({ refundable: true, memberId: HOUSE_MEMBER_ID }),
      tx({ containerId: nextId() }),
      tx({ goalId: nextId() }),
      // A receipt of lines has a category for each of them.
      tx({ splits: [{ id: nextId(), amount: -600, categoryId: FOOD }, { id: nextId(), amount: -400, categoryId: null }] as Transaction['splits'] }),
      tx({ kind: 'transfer' })
    ]
    load([own, ...waiting, ...others])
    expect(offer(own)).toMatchObject({ n: 3, text: 'Ustaw też w 3 innych: Biedronka' })
  })

  it('kliknięcie: te trzy dostają kategorię, reszta i zaznaczenie zostają; „Cofnij” oddaje tylko niezmienione', async () => {
    const own = tx({ categoryId: FOOD })
    const [a, b, c] = [tx(), tx(), tx({ note: 'na wieczór' })]
    const fun = tx({ categoryId: FUN })
    const lidl = tx({ counterparty: 'Lidl' })
    load([own, a, b, c, fun, lidl])
    ops.tickOperations([lidl.id], true)
    offer(own)!.run()
    await settled()
    expect([a, b, c, fun, lidl].map((t) => now(t).categoryId)).toEqual([FOOD, FOOD, FOOD, FUN, null])
    expect(now(c).note).toBe('na wieczór')
    expect(ops.useOperationsUi.getState().ticked).toEqual({ [lidl.id]: true })
    expect(toasts().at(-1)!.text).toBe(`Ustawiono kategorię „${cats().label(FOOD)}”: 3 operacje.`)
    // Nothing more to set.
    expect(offer(own)).toBeNull()
    data.updateRecord('transactions', b.id, (r) => ({ ...r, categoryId: FUN }))
    toasts().at(-1)!.action!.run()
    expect([own, a, b, c].map((t) => now(t).categoryId)).toEqual([FOOD, null, FUN, null])
  })

  it('jedna inna; sklep spoza słownika nazywa się jak operacja; wspólny zakup dostaje kategorię z liniami', async () => {
    const own = banked('WERANDA GORNA', { categoryId: FOOD })
    const both = withShare(banked('WERANDA GORNA WARSZAWA', { amount: -10000 }), { mode: 'equal', lines: [{ memberId: null, value: 0, gift: false }, { memberId: HOUSE_MEMBER_ID, value: 0, gift: false }] })
    load([own, both])
    expect(offer(own)!.text).toBe('Ustaw też w 1 innej: WERANDA GORNA')
    offer(own)!.run()
    await settled()
    expect(now(both).splits.map((x) => [x.amount, x.categoryId])).toEqual([[-5000, FOOD], [-5000, FOOD]])
    expect(shareOf(now(both))).toEqual(shareOf(both))
    toasts().at(-1)!.action!.run()
    expect(now(both)).toMatchObject({ categoryId: null, splits: both.splits })
  })

  it('połączone nazwy to jeden sklep', () => {
    const own = tx({ counterparty: 'WERANDA GORNA', categoryId: FOOD })
    const other = tx({ counterparty: 'KAWIARNIA POD LIPAMI' })
    load([own, other])
    expect(offer(own)).toBeNull()
    load([own, other], { settings: (s) => ({ ...s, import: { ...s.import, aliases: { kawiarniapodlipami: { to: 'werandagorna', label: 'KAWIARNIA POD LIPAMI', toLabel: 'WERANDA GORNA', at: AT } } } }) })
    expect(offer(own)!.n).toBe(1)
  })

  it('nic do zaproponowania: bez kategorii, kategoria zarchiwizowana, stała opłata, inny rodzaj, paragon z liniami, nazwa wielu sklepów, nowy wpis', () => {
    const waiting = tx()
    const none = tx()
    const fee = tx({ categoryId: FOOD, containerId: nextId() })
    const income = tx({ kind: 'income', amount: 1000, categoryId: FOOD })
    const receipt = tx({ splits: [{ id: nextId(), amount: -1000, categoryId: FOOD }] as Transaction['splits'], categoryId: FOOD })
    const blik = [tx({ counterparty: 'BLIK 48501', categoryId: FOOD }), tx({ counterparty: 'BLIK 48501' })]
    const shop = [tx({ counterparty: 'SKLEP', categoryId: FOOD }), tx({ counterparty: 'SKLEP' })]
    const draft = tx({ categoryId: FOOD })
    load([waiting, none, fee, income, receipt, ...blik, ...shop])
    data.addRecord('transactions', draft, { draft: true })
    for (const t of [none, fee, income, receipt, blik[0]!, shop[0]!, draft]) expect(offer(t), t.counterparty).toBeNull()
    expect(sameShopOffer(nextId(), cats())).toBeNull()

    const old = tx({ categoryId: FOOD })
    const archive = (id: string) => (s: Settings) => ({ ...s, categories: s.categories.map((c) => (c.id === id ? { ...c, archived: true } : c)) })
    load([waiting, old], { settings: archive(FOOD) })
    expect(offer(old)).toBeNull()
    // Its main one archived: the screen does not offer it either.
    load([waiting, old], { settings: archive(defaultCategoryId(1)) })
    expect(offer(old)).toBeNull()
  })

  it('wpisy nowszej wersji i szkice: nieliczone i bez zmian; same takie – nic do zaproponowania', async () => {
    const own = tx({ categoryId: FOOD })
    const a = tx()
    const newer = tx()
    const draft = tx()
    load([own, a], { newer: [newer] })
    data.addRecord('transactions', draft, { draft: true })
    expect(offer(own)!.n).toBe(1)
    offer(own)!.run()
    await settled()
    expect([a, newer, draft].map((t) => now(t).categoryId)).toEqual([FOOD, null, null])
    expect(toasts().at(-1)!.text).toBe(`Ustawiono kategorię „${cats().label(FOOD)}”: 1 operacja, bez zmian (zapisane przez nowszą wersję aplikacji): 1.`)
    load([own], { newer: [newer] })
    expect(offer(own)).toBeNull()
  })

  it('zmienione, zanim kliknięto (komunikat zostaje na ekranie): zostają, jak są; folder tylko do odczytu – bez propozycji i bez zmian', async () => {
    const own = tx({ categoryId: FOOD })
    const [a, b] = [tx(), tx()]
    load([own, a, b])
    const shown = offer(own)!
    data.updateRecord('transactions', a.id, (r) => ({ ...r, categoryId: FUN }))
    shown.run()
    await settled()
    expect([a, b].map((t) => now(t).categoryId)).toEqual([FUN, FOOD])

    load([own, a, b])
    const before = offer(own)!
    load([own, a, b], { readOnly: true })
    expect(offer(own)).toBeNull()
    before.run()
    await Promise.resolve()
    expect([a, b].map((t) => now(t).categoryId)).toEqual([null, null])
  })
})
