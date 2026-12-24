// T996 (1.29.0): „zaliczka czy przychód?” is about the rest of a member's money beyond what they owe – 100 zł from Ola
// who owes 320 zł was „do decyzji” though every grosz of it repays her debt. Asked only with a rest, its amount said; the
// rest as the engine counts it (the ledger in the order of days), never „debt less the sum”. The stores talk to the main
// process through window.fi (preload): a mock writing nothing.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { FolderStatus, Snapshot } from '@shared/api'
import { balanceOf } from '@shared/calc/household'
import { createDefaultSettings } from '@shared/defaults'
import { importGroups, importThemes } from '@shared/import/reconcile'
import { COLLECTIONS } from '@shared/paths'
import { MBANK_ACCOUNT_ID, SCHEMA_VERSION, balanceSchema, defaultCategoryId, transactionSchema, type Balance, type HouseholdMember, type Transaction } from '@shared/schema'
import { listaCsv, type CsvBuy, type CsvTransfer } from '../e2e/mbank-csv'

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
const fleet = await import('../../src/renderer/store/fleet')
const state = await import('../../src/renderer/features/import/state')

const AT = '2026-09-01T10:00:00.000Z'
const VERA = '01KT996VERA000000000000001'
const PERIOD = { from: '2026-10-01', to: '2026-10-31' }
const person = (over: Partial<HouseholdMember> = {}): HouseholdMember => ({ id: VERA, name: 'Ola', bankNames: ['ALEKSANDRA TESTOWA'], inflow: 'ask', archived: false, via: null, opening: { owed: 0, deposit: 0 }, ...over })
let n = 0
/** A purchase Ola finances. */
const bought = (date: string, zl: number): Transaction =>
  transactionSchema.parse({ schemaVersion: SCHEMA_VERSION, id: `01KT996${String(++n).padStart(19, '0')}`, createdAt: AT, updatedAt: AT, date, accountId: MBANK_ACCOUNT_ID, amount: -zl * 100, categoryId: defaultCategoryId(1, 1), refundable: true, memberId: VERA, counterparty: 'Apteka' })
const from = (date: string, amount: number, name = 'ALEKSANDRA TESTOWA'): CsvTransfer => ({ date, amount, name, title: 'ZWROT' })

let folder = 0
function open(transactions: Transaction[], member: Partial<HouseholdMember> = {}, balances: Balance[] = []): void {
  const fi = createDefaultSettings('2026-01-01T00:00:00.000Z')
  const records = Object.fromEntries(COLLECTIONS.map((c) => [c, []])) as unknown as Snapshot['records']
  records.transactions = transactions.map((record) => ({ record, relPath: `transactions/${record.id}.json`, readOnly: false }))
  records.balances = balances.map((record) => ({ record, relPath: `balances/${record.id}.json`, readOnly: false }))
  const status: FolderStatus = { dataDir: `/dane-t996-${++folder}`, available: true, readOnly: false, readOnlyReason: null, folderSchemaVersion: 1, appSchemaVersion: 1, otherMachines: [], migratedFrom: null, backupPath: null }
  data.applySnapshot({
    fi: { ...fi, settings: { ...fi.settings, budget: { ...fi.settings.budget, start: '2026-09-01' }, household: { ...fi.settings.household, since: null, assignFrom: null, members: [...fi.settings.household.members, person(member)] } } },
    records,
    problems: [],
    conflicts: [],
    status,
    loadMs: 0
  })
}
const s = () => state.useImport.getState()
const read = async (transfers: CsvTransfer[], buys: CsvBuy[] = []) => state.loadImportFile('lista.csv', new TextEncoder().encode(listaCsv(buys, PERIOD, null, transfers)))
const groups = () => importGroups(s().plan, s().choices.restoreDeleted)
const groupOf = (name: string) => groups().find((g) => g.label === name || g.names.includes(name))!
const themeOf = (name: string) => importThemes(groups()).find((t) => t.groups.some((g) => g.names.includes(name)))!
const status = (name = 'ALEKSANDRA TESTOWA') => state.themeStatus(themeOf(name), s().choices)
const rest = (name = 'ALEKSANDRA TESTOWA') => state.restsAsked(s().plan, s().choices).get(groupOf(name).group)
const inflow = () => data.useData.getState().fi!.settings.household.members.find((m) => m.id === VERA)!.inflow
const owes = () => balanceOf(fleet.fleetNow()!.household, VERA)
/** What of the operations the import made became Ola's advance or my income (the engine's ledger). */
const landed = () => {
  const { records } = data.useData.getState()
  const flows = Object.values(records.transactions).flatMap((e) => (e!.record.bank && e!.record.memberId === VERA && e!.record.kind === 'income' ? (fleet.fleetNow()!.household.byTx.get(e!.record.id) ?? []) : []))
  return flows.reduce((a, f) => a + f.income + f.advance, 0)
}

beforeEach(() => storage.clear())

describe('„zaliczka czy przychód?” tylko przy nadwyżce (T996)', () => {
  it('przelew 100 zł przy długu 320 zł: rozpoznany, bez pytania; po imporcie dług 220 zł, a „pytaj” zostaje bez odpowiedzi', async () => {
    open([bought('2026-10-02', 320)])
    await read([from('2026-10-10', 100)])
    expect(rest()).toBe(0)
    expect(status()).toBe('check')
    await state.runImport()
    expect(owes()).toMatchObject({ owed: 22000, deposit: 0 })
    expect(inflow()).toBe('ask')
  })

  it('równo dług – bez pytania; grosz ponad – pytanie z kwotą reszty; odpowiedź zamyka je i jest zapamiętana', async () => {
    open([bought('2026-10-02', 320)])
    await read([from('2026-10-10', 320)])
    expect([rest(), status()]).toEqual([0, 'check'])
    await read([from('2026-10-10', 320.01)])
    expect([rest(), status()]).toEqual([1, 'todo'])
    await read([from('2026-10-10', 400)])
    expect([rest(), status()]).toEqual([8000, 'todo'])
    const g = groupOf('ALEKSANDRA TESTOWA')
    state.decideGroup(g.group, { ...g.proposed, advance: true })
    expect([rest(), status()]).toEqual([undefined, 'done'])
    await state.runImport()
    expect(owes()).toMatchObject({ owed: 0, deposit: 8000 })
    expect(inflow()).toBe('advance')
  })

  it('kilka przelewów liczy się razem, a reszta jest przy tym, który ją niesie (dwie nazwy jednej osoby – dwie marki)', async () => {
    open([bought('2026-10-02', 300)], { bankNames: ['ALEKSANDRA TESTOWA', 'OLA TESTOWA'] })
    await read([from('2026-10-10', 200), from('2026-10-12', 150, 'OLA TESTOWA')])
    expect(themeOf('OLA TESTOWA').theme).toBe(themeOf('ALEKSANDRA TESTOWA').theme)
    expect([rest(), rest('OLA TESTOWA'), status()]).toEqual([0, 5000, 'todo'])
    // The later one left out of the import: the first fits in the debt.
    state.setSkip(groupOf('OLA TESTOWA').rows.map((p) => p.key), true)
    expect([rest(), rest('OLA TESTOWA'), status()]).toEqual([0, 0, 'check'])
    state.setSkip(groupOf('OLA TESTOWA').rows.map((p) => p.key), false)
    expect(status()).toBe('todo')
    // The later one answered on its own: nothing more to ask.
    const g = groupOf('OLA TESTOWA')
    state.decideGroup(g.group, { ...g.proposed, advance: true })
    expect([rest(), status()]).toEqual([0, 'check'])
  })

  it('pieniądze sprzed zakupu niczego jeszcze nie spłacają – pytanie zostaje, choć dług na dziś jest większy', async () => {
    open([bought('2026-10-20', 320)])
    await read([from('2026-10-10', 100)])
    expect([rest(), status()]).toEqual([10000, 'todo'])
    // What the answer changes: an advance pays the later purchase, an income leaves her owing all of it.
    const g = groupOf('ALEKSANDRA TESTOWA')
    state.decideGroup(g.group, { ...g.proposed, advance: true })
    await state.runImport()
    expect(owes()).toMatchObject({ owed: 22000, deposit: 0 })
  })

  it('zapowiedziana reszta to ta, która po imporcie bez odpowiedzi jest przychodem: saldo na start, wpis ręczny połączony z wierszem, zwrot towaru', async () => {
    // Owed on the settlements' start 50 zł; her purchase typed at 60 zł comes with the file at 61,50 zł: 111,50 zł of 130.
    open([bought('2026-10-08', 60)], { opening: { owed: 5000, deposit: 0 } })
    await read([from('2026-10-12', 100), from('2026-10-13', 30)], [{ date: '2026-10-09', amount: 61.5, name: 'APTEKA' }])
    expect(s().plan!.rows.map((p) => p.status).sort()).toEqual(['merge', 'new', 'new'])
    expect(rest()).toBe(1850)
    await state.runImport()
    expect([landed(), owes().owed]).toEqual([1850, 0])

    // The bank's day of the purchase joined is after her transfer: on that day she owed nothing yet.
    open([bought('2026-10-09', 60)])
    await read([from('2026-10-10', 60)], [{ date: '2026-10-11', amount: 60, name: 'APTEKA' }])
    expect([rest(), status()]).toEqual([6000, 'todo'])
    await state.runImport()
    expect([landed(), owes().owed]).toEqual([6000, 6000])

    // A product return of her purchase in the file pays back first: less of the transfer is left to repay.
    open([bought('2026-10-02', 320)])
    await read([from('2026-10-05', 300, 'SKLEP ZWROTY'), from('2026-10-10', 100)])
    expect(rest()).toBe(0)
    const back = groupOf('SKLEP ZWROTY')
    state.decideGroup(back.group, { ...back.proposed, kind: 'expense', categoryId: null, refundable: true, memberId: VERA })
    expect([rest(), status()]).toEqual([8000, 'todo'])
    await state.runImport()
    expect([landed(), owes().owed]).toEqual([8000, 0])
  })

  it('wiersz sprzed salda otwarcia konta niczego nie rozlicza – pytanie o całość jak dotąd', async () => {
    const opening = balanceSchema.parse({ schemaVersion: SCHEMA_VERSION, id: '01KT996BA00000000000000001', createdAt: AT, updatedAt: AT, accountId: MBANK_ACCOUNT_ID, kind: 'opening', date: '2026-10-15', amount: 100000 })
    open([bought('2026-10-02', 320)], {}, [opening])
    await read([from('2026-10-10', 100)])
    expect([rest(), status()]).toEqual([10000, 'todo'])
  })

  it('zakup z tego samego pliku uznany za jej: reszta maleje od razu z decyzją', async () => {
    open([])
    await read([from('2026-10-10', 100)], [{ date: '2026-10-08', amount: 60, name: 'ZZ SKLEP TESTOWY' }])
    expect([rest(), status()]).toEqual([10000, 'todo'])
    const shop = groupOf('ZZ SKLEP TESTOWY')
    state.decideGroup(shop.group, { ...shop.proposed, refundable: true, memberId: VERA })
    expect([rest(), status()]).toEqual([4000, 'todo'])
    // Half of it hers only.
    state.decideGroup(shop.group, { ...shop.proposed, share: { mode: 'equal', lines: [{ memberId: null, value: 0, gift: false }, { memberId: VERA, value: 0, gift: false }] } })
    expect(rest()).toBe(7000)
    // A gift is nobody's debt.
    state.decideGroup(shop.group, { ...shop.proposed, refundable: true, memberId: VERA, gift: true })
    expect(rest()).toBe(10000)
  })

  it('„Przyjmij pewne” nie odpowiada za użytkownika: temat bez reszty zostaje rozpoznany, żadnej reguły ani zapamiętanej odpowiedzi', async () => {
    open([bought('2026-10-02', 320)])
    await read([from('2026-10-10', 100)], [{ date: '2026-10-08', amount: 60, name: 'BIEDRONKA 1 WARSZAWA' }])
    const themes = importThemes(groups())
    expect(themes.filter((t) => state.acceptable(t, s().choices)).map((t) => t.groups[0]!.label)).toEqual(['Biedronka'])
    expect(state.acceptSure(themes)).toBe(1)
    expect(s().choices.themes[themeOf('ALEKSANDRA TESTOWA').theme]).toBeUndefined()
    expect(status()).toBe('check')
    await state.runImport()
    expect(inflow()).toBe('ask')
    expect(data.useData.getState().fi!.settings.import.rules.some((r) => r.memberId === VERA)).toBe(false)
  })

  it('„+ domownik” (N85): pytanie tylko o resztę ponad dług nowej osoby', async () => {
    open([])
    await read([from('2026-10-10', 100, 'NOWA OSOBA')], [{ date: '2026-10-08', amount: 100, name: 'ZZ SKLEP TESTOWY' }])
    data.updateSettings((f) => ({ ...f, settings: { ...f.settings, household: { ...f.settings.household, members: f.settings.household.members.map((m) => (m.id === VERA ? { ...m, bankNames: ['NOWA OSOBA'] } : m)) } } }))
    state.replanIfChanged(state.planInputsNow())
    const g = groupOf('NOWA OSOBA')
    state.decideNewMember(g.group, { ...g.proposed, household: true, memberId: VERA })
    expect([rest('NOWA OSOBA'), status('NOWA OSOBA')]).toEqual([10000, 'todo'])
    const shop = groupOf('ZZ SKLEP TESTOWY')
    state.decideGroup(shop.group, { ...shop.proposed, refundable: true, memberId: VERA })
    expect([rest('NOWA OSOBA'), status('NOWA OSOBA')]).toEqual([0, 'done'])
  })

  it('domownik z zapamiętaną odpowiedzią nie jest pytany, a jawny rodzaj wpłaty nie ma reszty', async () => {
    open([bought('2026-10-02', 100)], { inflow: 'income' })
    await read([from('2026-10-10', 400)])
    expect([rest(), status()]).toEqual([undefined, 'check'])
    open([bought('2026-10-02', 100)])
    await read([from('2026-10-10', 400), from('2026-10-11', 50)])
    const g = groupOf('ALEKSANDRA TESTOWA')
    expect(rest()).toBe(35000)
    // One of its rows decided apart as an advance for the future: it repays nothing and is no longer asked about.
    state.chooseRow(g.rows.find((p) => p.row.amount === 40000)!.key, { ...g.proposed, inflowKind: 'advance', advance: true })
    expect([rest(), status()]).toEqual([0, 'check'])
  })
})
