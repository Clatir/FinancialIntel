// T997 (1.29.0): the account history against purchases of the last days typed by hand that the bank has not booked yet –
// the whole difference is what waits, so the last day the balances agree on is confirmed and no correction is proposed (it
// would be a difference itself once they are booked).
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { FolderStatus, Snapshot } from '@shared/api'
import { balanceAt } from '@shared/calc/balances'
import { createDefaultSettings } from '@shared/defaults'
import { COLLECTIONS } from '@shared/paths'
import { waitingOf, statementCheck, type Statement } from '@shared/import/statement'
import { CASH_ACCOUNT_ID, MBANK_ACCOUNT_ID, SCHEMA_VERSION, balanceSchema, transactionSchema, type Balance, type Transaction } from '@shared/schema'

const api = {
  saveRecord: vi.fn(async (_c: string, record: { id: string }) => ({ record, relPath: `${record.id}.json`, readOnly: false })),
  saveRecords: vi.fn(async (_c: string, records: Array<{ id: string }>) => records.map((record) => ({ id: record.id, entry: { record, relPath: `${record.id}.json`, readOnly: false } }))),
  saveSettings: vi.fn(async (f: unknown) => f),
  deleteRecord: vi.fn(async () => undefined),
  deleteRecords: vi.fn(async (_c: string, ids: readonly string[]) => ids.map((id) => ({ id }))),
  historyKeep: vi.fn(async () => undefined),
  historyDeleted: vi.fn(async (): Promise<unknown[]> => []),
  importBackup: vi.fn(async () => '/kopie/pre-import.zip'),
  folderShown: vi.fn(async () => undefined)
}
const storage = new Map<string, string>()
vi.stubGlobal('localStorage', { getItem: (k: string) => storage.get(k) ?? null, setItem: (k: string, v: string) => void storage.set(k, v), removeItem: (k: string) => void storage.delete(k) })
vi.stubGlobal('window', { fi: api })
const data = await import('../../src/renderer/store/data')
const state = await import('../../src/renderer/features/import/state')
const batches = await import('../../src/renderer/features/import/batches')

const AT = '2026-09-01T10:00:00.000Z'
const TODAY = '2026-10-07'
let n = 0
const id = () => `01KT997${String(++n).padStart(19, '0')}`
const opening = (amount = 100000, date = '2026-09-01'): Balance => balanceSchema.parse({ schemaVersion: SCHEMA_VERSION, id: id(), createdAt: AT, updatedAt: AT, date, accountId: MBANK_ACCOUNT_ID, kind: 'opening', amount })
const typed = (date: string, zl: number, over: Record<string, unknown> = {}): Transaction =>
  transactionSchema.parse({ schemaVersion: SCHEMA_VERSION, id: id(), createdAt: AT, updatedAt: AT, date, accountId: MBANK_ACCOUNT_ID, amount: Math.round(zl * 100), counterparty: 'Kawiarnia', ...over })

const zl = (g: number) => `${g < 0 ? '-' : ''}${Math.floor(Math.abs(g) / 100)},${String(Math.abs(g) % 100).padStart(2, '0')}`
const plDay = (d: string) => `${d.slice(8, 10)}.${d.slice(5, 7)}.${d.slice(0, 4)}`
/** An mBank account history (newest first): the balance after each row from `start`. */
function historia(start: number, rows: Array<{ booked: string; date?: string; shop: string; amount: number }>): string {
  let balance = start
  const lines = rows.map((r) => `${plDay(r.booked)};${plDay(r.date ?? r.booked)};ZAKUP PRZY UŻYCIU KARTY;"${r.shop} /Testowo";"";'';${zl(r.amount)};${zl((balance += r.amount))};`)
  return [
    'mBank S.A. Bankowość Detaliczna;',
    '#Klient;',
    'JAN KAPITAN;',
    '#Za okres:;',
    `${plDay(rows[0]!.booked)};${plDay(rows.at(-1)!.booked)};`,
    '#Data księgowania;#Data operacji;#Opis operacji;#Tytuł;#Nadawca/Odbiorca;#Numer konta;#Kwota;#Saldo po operacji;',
    ...lines.reverse(),
    ';',
    `#Saldo końcowe;${zl(balance)};`
  ].join('\n')
}
const ROWS = [
  { booked: '2026-10-01', shop: 'SKLEP A', amount: -1000 },
  { booked: '2026-10-05', date: '2026-10-03', shop: 'SKLEP B', amount: -5000 },
  { booked: '2026-10-06', date: '2026-10-05', shop: 'SKLEP C', amount: -4000 }
]
/** What the bank says at the end of 04.10 by the days of the operations. */
const ON_4 = 100000 - 1000 - 5000

let folder = 0
function open(transactions: Transaction[], balances: Balance[]): void {
  const fi = createDefaultSettings('2026-01-01T00:00:00.000Z')
  const records = Object.fromEntries(COLLECTIONS.map((c) => [c, []])) as unknown as Snapshot['records']
  records.transactions = transactions.map((record) => ({ record, relPath: `transactions/${record.id}.json`, readOnly: false }))
  records.balances = balances.map((record) => ({ record, relPath: `balances/${record.id}.json`, readOnly: false }))
  const status: FolderStatus = { dataDir: `/dane-t997-${++folder}`, available: true, readOnly: false, readOnlyReason: null, folderSchemaVersion: 1, appSchemaVersion: 1, otherMachines: [], migratedFrom: null, backupPath: null }
  data.applySnapshot({ fi: { ...fi, settings: { ...fi.settings, budget: { ...fi.settings.budget, start: '2026-09-01' } } }, records, problems: [], conflicts: [], status, loadMs: 0 })
}
const store = () => data.useData.getState().records
const txs = () => Object.values(store().transactions).map((e) => e!.record)
const bals = () => Object.values(store().balances).map((e) => e!.record)
const confirmations = () => bals().filter((b) => b.kind === 'confirmation').map((b) => [b.date, b.amount])
/** The statement of the history imported beside the operations typed by hand, and what it finds. */
async function imported(text = historia(100000, ROWS)): Promise<Statement> {
  await state.loadImportFile('historia.csv', new TextEncoder().encode(text))
  await state.runImport()
  const done = state.useImport.getState().done
  expect(done?.statement).toBeTruthy()
  return done!.statement!
}
const waiting = (st: Statement, transactions = txs(), balances = bals(), today = TODAY) => {
  const input = { transactions, balances, tx: (x: string) => transactions.find((t) => t.id === x) }
  return waitingOf(st, statementCheck(st, input), { ...input, today })
}

beforeEach(() => {
  storage.clear()
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(`${TODAY}T18:00:00+02:00`) })
  return () => void vi.useRealTimers()
})

describe('„historia rachunku” a wpisy, których bank jeszcze nie zaksięgował (T997)', () => {
  it('cała różnica to wpisy z ostatnich dni: potwierdzony ostatni zgodny dzień, żadnej korekty; „Cofnij import” zabiera potwierdzenie', async () => {
    open([typed('2026-10-05', -25), typed('2026-10-06', -12.5)], [opening()])
    const st = await imported()
    const w = waiting(st)!
    expect(w.entries.map((e) => [e.date, e.amount])).toEqual([['2026-10-05', -2500], ['2026-10-06', -1250]])
    expect(w.agreed).toEqual({ date: '2026-10-04', balance: ON_4 })
    expect(balanceAt(MBANK_ACCOUNT_ID, '2026-10-04', txs(), bals())).toBe(ON_4)
    expect(confirmations()).toEqual([['2026-10-04', ON_4]])
    expect(state.useImport.getState().done!.confirmed).toBe('2026-10-04')
    expect(txs().some((t) => t.kind === 'correction')).toBe(false)
    // Its confirmation is the import's: undone with it.
    const batch = state.useImport.getState().done!.batchId!
    expect(Object.values(store().imports)[0]!.record.confirmations).toHaveLength(1)
    await batches.undoImport(batch)
    expect(confirmations()).toEqual([])
    expect(txs()).toHaveLength(2)
  })

  it('następny plik z tymi wpisami: saldo zgodne, potwierdzony jego ostatni dzień', async () => {
    open([typed('2026-10-06', -12.5, { counterparty: 'Sklep D' })], [opening()])
    await imported()
    expect(confirmations()).toEqual([['2026-10-05', ON_4 - 4000]])
    vi.setSystemTime(new Date('2026-10-09T18:00:00+02:00'))
    const st = await imported(historia(100000, [...ROWS, { booked: '2026-10-08', date: '2026-10-06', shop: 'SKLEP D', amount: -1250 }]))
    expect(waiting(st, txs(), bals(), '2026-10-09')).toBeNull()
    expect(confirmations()).toEqual([['2026-10-05', ON_4 - 4000], ['2026-10-08', ON_4 - 4000 - 1250]])
  })

  it('potwierdzenie z późniejszego dnia zostaje jedyne; dzień sprzed salda otwarcia nigdy', async () => {
    const later = balanceSchema.parse({ schemaVersion: SCHEMA_VERSION, id: id(), createdAt: AT, updatedAt: AT, date: '2026-10-06', accountId: MBANK_ACCOUNT_ID, kind: 'confirmation', amount: 1 })
    open([typed('2026-10-06', -12.5)], [opening(), later])
    await imported()
    expect(confirmations()).toEqual([['2026-10-06', 1]])
    // The account's opening on the day of the entry: no day to confirm, still nothing to correct.
    open([typed('2026-10-05', -12.5)], [opening(ON_4, '2026-10-05')])
    const st = await imported()
    expect(waiting(st)).toMatchObject({ agreed: null, entries: [{ amount: -1250 }] })
    expect(confirmations()).toEqual([])
  })

  it('różnica do wyjaśnienia jak dotąd: wpis starszy niż tydzień, korekta, wpis z banku, brakujący wiersz, inna kwota, saldo sprzed pliku', async () => {
    const entry = typed('2026-10-06', -12.5)
    open([entry], [opening()])
    const st = await imported()
    expect(waiting(st)).not.toBeNull()
    // The same entry a week later: the bank would have booked it.
    expect(waiting(st, txs(), bals(), '2026-10-13')).not.toBeNull()
    expect(waiting(st, txs(), bals(), '2026-10-14')).toBeNull()
    const changed = (f: (t: Transaction) => Transaction | null) => txs().flatMap((t) => f(t) ?? [])
    const own = (over: Partial<Transaction>) => changed((t) => (t.id === entry.id ? ({ ...t, ...over } as Transaction) : t))
    expect(waiting(st, own({ kind: 'correction' }))).toBeNull()
    const bank = txs().find((t) => t.bank)!.bank!
    expect(waiting(st, own({ bank: { ...bank, key: 'lista:x' } }))).toBeNull()
    // A purchase of the list of operations still pending is not booked either.
    expect(waiting(st, own({ bank: { ...bank, key: 'lista:x', pending: true } }))).not.toBeNull()
    const shop = txs().find((t) => t.counterparty.includes('SKLEP C'))!
    expect(waiting(st, changed((t) => (t.id === shop.id ? null : t)))).toBeNull()
    expect(waiting(st, changed((t) => (t.id === shop.id ? { ...t, amount: -4100 } : t)))).toBeNull()
    expect(waiting(st, txs(), [opening(100100)])).toBeNull()
    // No difference: nothing waits.
    expect(waiting(st, changed((t) => (t.id === entry.id ? null : t)))).toBeNull()
  })

  it('druga strona przelewu wpisanego na innym koncie też czeka; operacja z dniem zmienionym ręcznie cofa zgodny dzień', async () => {
    // 50 zł of cash paid in, typed on the cash account – this account's side of it.
    open([typed('2026-10-06', -50, { accountId: CASH_ACCOUNT_ID, kind: 'transfer', counterAccountId: MBANK_ACCOUNT_ID, bothSides: true })], [opening()])
    const st = await imported()
    expect(waiting(st)).toMatchObject({ entries: [{ date: '2026-10-06', amount: 5000 }], agreed: { date: '2026-10-05', balance: ON_4 - 4000 } })
    // SKLEP C moved by the user from 05.10 to 06.10: on 05.10 the budget does not have it yet – the days agree up to 04.10.
    const moved = txs().map((t) => (t.counterparty.includes('SKLEP C') ? { ...t, date: '2026-10-06' } : t))
    expect(waiting(st, moved)!.agreed).toEqual({ date: '2026-10-04', balance: ON_4 })
    expect(balanceAt(MBANK_ACCOUNT_ID, '2026-10-04', moved, bals())).toBe(ON_4)
  })
})
