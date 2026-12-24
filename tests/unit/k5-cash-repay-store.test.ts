/**
 * A5 (1.29.0): a household member gave the money back by hand – the whole debt with one click („Oddał(a) 480,00 zł
 * gotówką”), another amount in one field („Inna kwota…”), both on the cash account, naming the purchases they surely pay
 * back, with „Cofnij”; what is not a plain debt keeps the operation's editor. And the editor's own defect: a repayment
 * with its amount typed names its sure purchase by itself (no „wskaż, co spłaca” afterwards).
 */
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { FolderStatus, Snapshot } from '@shared/api'
import { addDays, warsawNow } from '@shared/calc/dates'
import { purchaseOf, purchaseStatus, skippedKey } from '@shared/calc/household'
import { cashDebtOf, MAX_COVERS } from '@shared/calc/repayments'
import { withAmount } from '@shared/calc/share'
import { createDefaultSettings } from '@shared/defaults'
import { COLLECTIONS } from '@shared/paths'
import { CASH_ACCOUNT_ID, defaultCategoryId, MBANK_ACCOUNT_ID, SCHEMA_VERSION, transactionSchema, type HouseholdMember, type SettingsFile, type Transaction } from '@shared/schema'

const api = {
  saveRecord: vi.fn(async (_c: string, record: { id: string }) => ({ record, relPath: `${record.id}.json`, readOnly: false })),
  saveRecords: vi.fn(async (_c: string, list: Array<{ id: string }>) => list.map((record) => ({ id: record.id, entry: { record, relPath: `${record.id}.json`, readOnly: false } }))),
  saveSettings: vi.fn(async (f: SettingsFile) => f),
  deleteRecord: vi.fn(async () => undefined),
  deleteRecords: vi.fn(async (_c: string, ids: readonly string[]) => ids.map((id) => ({ id }))),
  historyKeep: vi.fn(async () => undefined)
}
vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => undefined, removeItem: () => undefined })
vi.stubGlobal('window', { fi: api })
// Now: Tuesday 22 December 2026, noon in Warsaw.
vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] })
const NOON = new Date('2026-12-22T11:00:00.000Z')
vi.setSystemTime(NOON)
afterAll(() => vi.useRealTimers())
const data = await import('../../src/renderer/store/data')
const ui = await import('../../src/renderer/store/ui')
const fleet = await import('../../src/renderer/store/fleet')
const fields = await import('../../src/renderer/components/fields')
const ops = await import('../../src/renderer/features/operations/state')
const settle = await import('../../src/renderer/features/radar/settlements')
const household = await import('../../src/renderer/features/household/actions')

const AT = '2026-09-01T10:00:00.000Z'
const TATA = '01K9K5TATA0000000000000001'
const OLA = '01K9K5PERS0000000000000002'
const today = warsawNow().date
const day = (n: number) => addDays(today, -n)
const zl = (v: number) => Math.round(v * 100)
let seq = 0
const nextId = () => `01K9K5TX${String(++seq).padStart(18, '0')}`
const person = (id: string, name: string, over: Partial<HouseholdMember> = {}): HouseholdMember => ({ id, name, bankNames: [], inflow: 'income', archived: false, via: null, opening: { owed: 0, deposit: 0 }, ...over })
const tx = (date: string, amount: number, over: Partial<Transaction>): Transaction =>
  transactionSchema.parse({ schemaVersion: SCHEMA_VERSION, id: nextId(), createdAt: AT, updatedAt: AT, date, accountId: MBANK_ACCOUNT_ID, amount: zl(amount), ...over })
const bought = (date: string, amount: number, memberId: string, counterparty: string, over: Partial<Transaction> = {}) =>
  tx(date, -amount, { categoryId: defaultCategoryId(6, 1), refundable: true, memberId, counterparty, ...over })
const repaid = (date: string, amount: number, memberId: string, over: Partial<Transaction> = {}) => tx(date, amount, { kind: 'income', memberId, inflowKind: 'repay', ...over })

let folder = 0
function open(o: { transactions: Transaction[]; members?: HouseholdMember[]; readOnly?: boolean; cashArchived?: boolean; kept?: Record<string, string> }): void {
  const fi: SettingsFile = createDefaultSettings('2026-01-01T00:00:00.000Z')
  const records = Object.fromEntries(COLLECTIONS.map((c) => [c, []])) as unknown as Snapshot['records']
  records.transactions = o.transactions.map((record) => ({ record, relPath: `transactions/${record.id}.json`, readOnly: false }))
  const status: FolderStatus = { dataDir: `/dane-k5c-${++folder}`, available: true, readOnly: !!o.readOnly, readOnlyReason: o.readOnly ? 'Tylko do odczytu.' : null, folderSchemaVersion: 1, appSchemaVersion: 1, otherMachines: [], migratedFrom: null, backupPath: null }
  const members = [...fi.settings.household.members, ...(o.members ?? [person(TATA, 'Tata'), person(OLA, 'Ola')])]
  const accounts = fi.settings.accounts.map((a) => (a.id === CASH_ACCOUNT_ID && o.cashArchived ? { ...a, archived: true } : a))
  data.applySnapshot({
    fi: {
      ...fi,
      settings: {
        ...fi.settings,
        accounts,
        budget: { ...fi.settings.budget, start: day(90) },
        import: { ...fi.settings.import, notDuplicates: o.kept ?? {} },
        household: { ...fi.settings.household, since: day(60), assignFrom: null, openingIds: [], members }
      }
    },
    records,
    problems: [],
    conflicts: [],
    status,
    loadMs: 0
  })
  ui.useUi.setState({ toasts: [], focus: null, route: { page: 'bridge' } })
}
const ledger = () => fleet.fleetNow()!.household
const of = (memberId: string) => ledger().members.find((m) => m.memberId === memberId) ?? { owed: 0, deposit: 0, open: [], unassigned: [] }
const debt = (memberId: string) => cashDebtOf(ledger(), memberId, data.useData.getState().fi!.settings.import.notDuplicates)
const current = (id: string) => data.useData.getState().records.transactions[id]?.record
const count = () => Object.keys(data.useData.getState().records.transactions).length
const toasts = () => ui.useUi.getState().toasts
const plain = (text: string) => text.replace(/\s/g, ' ')
const lastText = () => plain(toasts().at(-1)?.text ?? '')
const undo = () => toasts().find((t) => t.text.startsWith('Oddane gotówką') && t.action?.label === 'Cofnij')!.action!.run()

beforeEach(() => {
  vi.clearAllMocks()
  vi.setSystemTime(NOON)
})

describe('A5: „Oddał(a) 480,00 zł gotówką” – cały dług jednym kliknięciem', () => {
  it('Tata: 480 zł za IKEA – wpływ na konto Gotówka, zakup spłacony, nic nie czeka na przypisanie; „Cofnij” przywraca dług', async () => {
    const ikea = bought(day(31), 480, TATA, 'IKEA')
    open({ transactions: [ikea] })
    expect(debt(TATA)).toEqual({ amount: zl(480), covers: { covers: [ikea.id] } })
    const id = household.repayDebtInCash(TATA, zl(480))!
    expect(current(id)).toMatchObject({
      kind: 'income',
      amount: zl(480),
      accountId: CASH_ACCOUNT_ID,
      memberId: TATA,
      inflowKind: 'repay',
      covers: [ikea.id],
      counterparty: 'Tata',
      title: 'Zwrot gotówką: Tata',
      date: today,
      time: '12:00'
    })
    expect(of(TATA)).toMatchObject({ owed: 0, open: [], unassigned: [] })
    expect(purchaseStatus(purchaseOf(ledger(), ikea.id, TATA)!)).toBe('paid')
    expect(lastText()).toBe('Oddane gotówką (Tata): 480,00 zł.')
    undo()
    expect(current(id)).toBeUndefined()
    expect(of(TATA)).toMatchObject({ owed: zl(480) })
    await vi.waitFor(() => expect(api.deleteRecord).toHaveBeenCalledWith('transactions', id))
  })

  it('kilka zakupów, część już spłacona, i saldo na start rozliczeń – jeden wpis spłaca wszystko', () => {
    const a = bought(day(20), 80, OLA, 'Biedronka')
    const b = bought(day(10), 40, OLA, 'Apteka')
    open({
      transactions: [a, b, repaid(day(5), 30, OLA, { covers: [a.id] })],
      members: [person(TATA, 'Tata'), person(OLA, 'Ola', { opening: { owed: zl(25), deposit: 0 } })]
    })
    expect(debt(OLA)).toEqual({ amount: zl(115), covers: { covers: [a.id, b.id], coversOpening: true } })
    const id = household.repayDebtInCash(OLA, zl(115))!
    expect(of(OLA)).toMatchObject({ owed: 0, deposit: 0, unassigned: [] })
    expect(ledger().byTx.get(id)).toMatchObject([{ repaid: zl(115), income: 0, advance: 0, unassigned: 0 }])
  })

  it('zakup wpisany na dziś wieczór (późniejszy niż oddanie) też jest w długu i zostaje spłacony', () => {
    const ikea = bought(day(31), 480, TATA, 'IKEA')
    const evening = bought(today, 60, TATA, 'Kino', { time: '19:30' })
    open({ transactions: [ikea, evening] })
    expect(debt(TATA)?.amount).toBe(zl(540))
    const id = household.repayDebtInCash(TATA, zl(540))!
    expect(of(TATA)).toMatchObject({ owed: 0, deposit: 0, unassigned: [] })
    expect(ledger().byTx.get(id)).toMatchObject([{ income: 0, unassigned: 0 }])
    // Held for the purchase it names: no „zaliczka” of the member in the message.
    expect(lastText()).toBe('Oddane gotówką (Tata): 540,00 zł.')
  })

  it('kwota przy osobie zmieniła się przed kliknięciem: nic nie zapisane i to jest powiedziane', () => {
    open({ transactions: [bought(day(31), 480, TATA, 'IKEA'), bought(day(1), 40, TATA, 'Kiosk')] })
    const before = count()
    expect(household.repayDebtInCash(TATA, zl(480))).toBeNull()
    expect(count()).toBe(before)
    expect(lastText()).toBe('Tata: rozliczenie zmieniło się przed chwilą – nic nie zapisano. Sprawdź kwotę przy osobie.')
  })

  it('folder tylko do odczytu, brak czynnego konta Gotówka: nic nie zapisane', () => {
    const list = () => [bought(day(31), 480, TATA, 'IKEA')]
    open({ transactions: list(), readOnly: true })
    expect(household.repayDebtInCash(TATA, zl(480))).toBeNull()
    expect(household.repayPartInCash(TATA, zl(100))).toBeNull()
    open({ transactions: list(), cashArchived: true })
    expect(household.repayDebtInCash(TATA, zl(480))).toBeNull()
    expect(household.repayPartInCash(TATA, zl(100))).toBeNull()
    expect(count()).toBe(1)
    expect(toasts().some((t) => t.text.startsWith('Oddane'))).toBe(false)
  })

  it('wpis zmieniony po zapisaniu: „Cofnij” go zostawia i to mówi; kwoty ukryte – komunikat bez kwoty', () => {
    open({ transactions: [bought(day(31), 480, TATA, 'IKEA')] })
    fields.setAmountsHidden(true)
    try {
      const id = household.repayDebtInCash(TATA, zl(480))!
      expect(lastText()).toBe('Oddane gotówką (Tata): ••• zł.')
      data.updateRecord('transactions', id, (t) => ({ ...t, note: 'w kopercie' }))
      undo()
      expect(current(id)?.note).toBe('w kopercie')
      expect(lastText()).toBe('Nic nie cofnięto – zmieniło się od tego czasu i zostaje, jak jest.')
    } finally {
      fields.setAmountsHidden(false)
    }
  })
})

describe('A5: dług, który nie jest prosty – zostaje edytor', () => {
  it('pieniądze tej osoby czekają na przypisanie (D91): bez przycisku z kwotą', () => {
    open({ transactions: [bought(day(20), 80, OLA, 'Biedronka'), bought(day(10), 40, OLA, 'Apteka'), repaid(day(3), 25, OLA)] })
    expect(of(OLA)).toMatchObject({ owed: zl(95), unassigned: [{ amount: zl(25) }] })
    expect(debt(OLA)).toBeNull()
    expect(household.repayDebtInCash(OLA, zl(95))).toBeNull()
  })

  it('zaliczka, która pominęła dług (AP-4): dopiero po „zostaw” dług jest prosty', () => {
    const cinema = bought(day(12), 150, OLA, 'Eventim')
    const advance = repaid(day(6), 100, OLA, { inflowKind: 'advance', advance: true })
    open({ transactions: [cinema, advance] })
    expect(of(OLA)).toMatchObject({ owed: zl(150), deposit: zl(100) })
    expect(debt(OLA)).toBeNull()
    open({ transactions: [cinema, advance], kept: { [skippedKey({ txId: advance.id, memberId: OLA })]: AT } })
    expect(debt(OLA)).toEqual({ amount: zl(150), covers: { covers: [cinema.id] } })
  })

  it('nikt nic nie jest winien, sama zaliczka, więcej zakupów niż mieści jeden wpis', () => {
    open({ transactions: [repaid(day(6), 100, OLA, { inflowKind: 'advance', advance: true })] })
    expect(debt(OLA)).toBeNull()
    expect(debt(TATA)).toBeNull()
    const many = Array.from({ length: MAX_COVERS + 1 }, (_, i) => bought(day(5), 1, TATA, `Sklep ${i}`))
    open({ transactions: many })
    expect(of(TATA).owed).toBe(zl(MAX_COVERS + 1))
    expect(debt(TATA)).toBeNull()
  })
})

describe('A5: „Inna kwota…” – jedno pole, pewny zakup wiąże się sam', () => {
  const a = () => bought(day(20), 80, OLA, 'Biedronka')
  const b = () => bought(day(10), 40, OLA, 'Apteka')

  it('kwota jednego zakupu – ten zakup; kwota bez pewnego zakupu – czeka na przypisanie, powiedziane', () => {
    const [x, y] = [a(), b()]
    open({ transactions: [x, y] })
    const one = household.repayPartInCash(OLA, zl(40))!
    expect(one.ask).toBe(false)
    expect(current(one.id)).toMatchObject({ amount: zl(40), covers: [y.id], accountId: CASH_ACCOUNT_ID, inflowKind: 'repay' })
    expect(lastText()).toBe('Oddane gotówką (Ola): 40,00 zł.')
    open({ transactions: [x, y] })
    const other = household.repayPartInCash(OLA, zl(33))!
    expect(current(other.id)).toMatchObject({ amount: zl(33), covers: [] })
    expect(of(OLA)).toMatchObject({ owed: zl(87), unassigned: [{ txId: other.id, amount: zl(33) }] })
    expect(lastText()).toBe('Oddane gotówką (Ola): 33,00 zł – zwrot do przypisania: 33,00 zł.')
    undo()
    expect(of(OLA)).toMatchObject({ owed: zl(120), unassigned: [] })
  })

  it('co najmniej cały dług – wszystkie zakupy; reszta jak w ustawieniach osoby (zaliczka, przychód), „pytaj” – pyta edytor', () => {
    const [x, y] = [a(), b()]
    const results = (['advance', 'income', 'ask'] as const).map((inflow) => {
      open({ transactions: [x, y], members: [person(OLA, 'Ola', { inflow })] })
      const r = household.repayPartInCash(OLA, zl(150))!
      return { ask: r.ask, covers: current(r.id)!.covers, advance: current(r.id)!.advance, deposit: of(OLA).deposit, owed: of(OLA).owed, text: lastText() }
    })
    expect(results).toEqual([
      { ask: false, covers: [x.id, y.id], advance: true, deposit: zl(30), owed: 0, text: 'Oddane gotówką (Ola): 150,00 zł – w tym zaliczka 30,00 zł.' },
      { ask: false, covers: [x.id, y.id], advance: false, deposit: 0, owed: 0, text: 'Oddane gotówką (Ola): 150,00 zł – w tym przychód 30,00 zł.' },
      { ask: true, covers: [x.id, y.id], advance: false, deposit: 0, owed: 0, text: 'Oddane gotówką (Ola): 150,00 zł – w tym przychód 30,00 zł.' }
    ])
    // Exactly the debt of a member „pytaj”: nothing beyond it to ask about.
    open({ transactions: [x, y], members: [person(OLA, 'Ola', { inflow: 'ask' })] })
    expect(household.repayPartInCash(OLA, zl(120))).toMatchObject({ ask: false })
  })

  it('zero albo kwota ujemna: nic', () => {
    open({ transactions: [a()] })
    expect(household.repayPartInCash(OLA, 0)).toBeNull()
    expect(household.repayPartInCash(OLA, -100)).toBeNull()
    expect(count()).toBe(1)
  })
})

describe('usterka: „Oddał(a) gotówką…” w edytorze – wpisana kwota sama wskazuje pewny zakup', () => {
  /** The amount typed in the editor's field (`OperationEditor`, `operation-amount`). */
  const type = (id: string, amount: number) => ops.updateOperation(id, (r) => household.repaymentWithAmount(r, withAmount(r, zl(amount))), true)

  it('480 zł od Taty: IKEA wskazana, nic nie czeka na „wskaż, co spłaca”', () => {
    const ikea = bought(day(31), 480, TATA, 'IKEA')
    open({ transactions: [ikea] })
    const id = settle.startRepayment(TATA)!
    type(id, 480)
    expect(current(id)).toMatchObject({ amount: zl(480), covers: [ikea.id] })
    expect(of(TATA)).toMatchObject({ owed: 0, unassigned: [] })
  })

  it('poprawiona kwota dobiera zakupy od nowa; bez pewnego zakupu zostają poprzednie', () => {
    const x = bought(day(20), 80, OLA, 'Biedronka')
    const y = bought(day(10), 40, OLA, 'Apteka')
    open({ transactions: [x, y] })
    const id = settle.startRepayment(OLA)!
    type(id, 40)
    expect(current(id)!.covers).toEqual([y.id])
    type(id, 80)
    expect(current(id)!.covers).toEqual([x.id])
    type(id, 50)
    expect(current(id)!.covers).toEqual([x.id])
    type(id, 120)
    expect(current(id)!.covers).toEqual([x.id, y.id])
  })

  it('saldo na start wskazane poprzednią kwotą znika, gdy nowa pasuje do zakupu', () => {
    const x = bought(day(20), 80, OLA, 'Biedronka')
    open({ transactions: [x], members: [person(OLA, 'Ola', { opening: { owed: zl(25), deposit: 0 } })] })
    const id = settle.startRepayment(OLA)!
    type(id, 25)
    expect(current(id)).toMatchObject({ covers: [], coversOpening: true })
    type(id, 80)
    expect(current(id)!.covers).toEqual([x.id])
    expect(current(id)!.coversOpening).toBeUndefined()
    type(id, 105)
    expect(current(id)).toMatchObject({ covers: [x.id], coversOpening: true })
  })

  it('zakup wskazany ręcznie zostaje; niezależny przychód, podział na osoby i zwykły wpływ – bez dobierania', () => {
    const x = bought(day(20), 80, OLA, 'Biedronka')
    const y = bought(day(10), 40, OLA, 'Apteka')
    open({ transactions: [x, y] })
    const id = settle.startRepayment(OLA)!
    type(id, 33)
    data.updateRecord('transactions', id, (r) => ({ ...r, covers: [x.id] }))
    type(id, 40)
    expect(current(id)!.covers).toEqual([x.id])
    const next = (over: Partial<Transaction>) => {
      const before = repaid(today, 1, OLA, over)
      return household.repaymentWithAmount(before, { ...before, amount: zl(40) })
    }
    expect(next({ inflowKind: undefined }).covers).toEqual([y.id])
    expect(next({ inflowKind: 'income' }).covers).toEqual([])
    expect(next({ inflowKind: 'advance' }).covers).toEqual([])
    expect(next({ memberId: null, inflowKind: undefined }).covers).toEqual([])
    expect(next({ splits: [{ id: nextId(), amount: 50, memberId: TATA }] as Transaction['splits'] }).covers).toEqual([])
  })
})
