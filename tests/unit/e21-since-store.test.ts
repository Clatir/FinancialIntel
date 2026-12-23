// E2-1 (review of 1.24.0, G1-4 – T624, T625) through the window's real action `setHouseholdSince` (the verifier's probe
// docs/przeglad-1.24.0/proby/W4/_proba-W4-since-store, the store with a mocked window.fi as n4-review3-store.test.ts):
// „Rozliczenia od” moved earlier keeps a member's debt or advance outside the opening balances; every change of the start
// is said, with „Cofnij”. On 1.24.0 the debt and the advance were lost, silently, for good.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { FolderStatus, Snapshot } from '@shared/api'
import { layersSum } from '@shared/calc/fleet'
import { createDefaultSettings } from '@shared/defaults'
import { COLLECTIONS } from '@shared/paths'
import { balanceSchema, defaultCategoryId, MBANK_ACCOUNT_ID, monthPlanSchema, SCHEMA_VERSION, transactionSchema, type HouseholdMember, type SettingsFile, type Transaction } from '@shared/schema'

const ipc = () => new Promise((r) => setTimeout(r, 3))
const stamped = <T extends { id: string }>(record: T) => ({ ...record, updatedAt: new Date().toISOString() })
const api = {
  saveRecord: vi.fn(async (_c: string, record: { id: string }) => (await ipc(), { record: stamped(record), relPath: `${record.id}.json`, readOnly: false })),
  saveRecords: vi.fn(async (_c: string, records: Array<{ id: string }>) => (await ipc(), records.map((record) => ({ id: record.id, entry: { record: stamped(record), relPath: `${record.id}.json`, readOnly: false } })))),
  saveSettings: vi.fn(async (f: SettingsFile) => f),
  deleteRecord: vi.fn(async () => undefined),
  deleteRecords: vi.fn(async (_c: string, ids: readonly string[]) => ids.map((id) => ({ id }))),
  historyKeep: vi.fn(async () => undefined),
  historyList: vi.fn(async (): Promise<unknown[]> => [{}]),
  historyDeleted: vi.fn(async (): Promise<unknown[]> => []),
  folderShown: vi.fn(async () => undefined)
}
vi.stubGlobal('window', { fi: api })
vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => undefined, removeItem: () => undefined })
const data = await import('../../src/renderer/store/data')
const ui = await import('../../src/renderer/store/ui')
const fleet = await import('../../src/renderer/store/fleet')
const household = await import('../../src/renderer/features/household/actions')

const zl = (v: number) => Math.round(v * 100)
const AT = '2026-09-01T10:00:00.000Z'
const MAMA = '01KW4MAMA00000000000000001'
let seq = 0
const nextId = () => `01KW4S00000000000000000${String(++seq).padStart(3, '0')}`
const base = () => ({ schemaVersion: SCHEMA_VERSION, id: nextId(), createdAt: AT, updatedAt: AT })
const person = (id: string, name: string): HouseholdMember => ({ id, name, bankNames: [], inflow: 'advance', archived: false, via: null, opening: { owed: 0, deposit: 0 } })
const GROCERIES = defaultCategoryId(1, 1)
let folder = 0

/** A folder: the budget from 01.10.2026 (27 640 zł on mBank, the salary 4 000 zł), Mama a household member, settlements from the budget's start. */
function open(transactions: Transaction[] = []): void {
  const fi: SettingsFile = createDefaultSettings('2026-01-01T00:00:00.000Z')
  const records = Object.fromEntries(COLLECTIONS.map((c) => [c, []])) as unknown as Snapshot['records']
  const entry = <T extends { id: string }>(record: T) => ({ record, relPath: `${record.id}.json`, readOnly: false })
  records.transactions = transactions.map(entry)
  records.balances = [entry(balanceSchema.parse({ ...base(), date: '2026-10-01', accountId: MBANK_ACCOUNT_ID, kind: 'opening', amount: zl(27640) }))]
  records.months = [entry(monthPlanSchema.parse({ ...base(), month: '2026-10', salary: zl(4000) }))]
  const status: FolderStatus = { dataDir: `/dane-e21-${++folder}`, available: true, readOnly: false, readOnlyReason: null, folderSchemaVersion: 1, appSchemaVersion: 1, otherMachines: [], migratedFrom: null, backupPath: null }
  const settings = {
    ...fi.settings,
    budget: { start: '2026-10-01', initial: { shields: zl(12640), hull: zl(15000), goals: {} } },
    layers: { ...fi.settings.layers, assumedCosts: zl(3650) },
    household: { ...fi.settings.household, since: null, assignFrom: null, members: [...fi.settings.household.members, person(MAMA, 'Mama')] }
  }
  data.applySnapshot({ fi: { ...fi, settings }, records, problems: [], conflicts: [], status, loadMs: 0 })
}
const h = () => data.useData.getState().fi!.settings.household
const mama = () => fleet.fleetNow()!.household.members.find((m) => m.memberId === MAMA) ?? { owed: 0, deposit: 0 }
const toasts = () => ui.useUi.getState().toasts
const undoAction = (start: string) => toasts().find((t) => t.action?.label === 'Cofnij' && t.text.startsWith(start))!.action!.run
const lastToast = () => toasts().at(-1)!
const state = () => {
  const f = fleet.fleetNow()!
  // The invariant (silnik.md): the layers hold exactly the accounts' money.
  expect(layersSum(f)).toBe(f.total)
  return { owed: mama().owed, deposit: mama().deposit, late: f.household.late.length, shields: f.shields.amount, householdDeposit: f.household.deposit, total: f.total, since: h().since, openingIds: h().openingIds, opening: h().members.find((m) => m.id === MAMA)!.opening }
}
/** The money of the state (not the settings that hold it). */
const money = () => {
  const { owed, deposit, shields, householdDeposit, total } = state()
  return { owed, deposit, shields, householdDeposit, total }
}
const purchase = (date: string, amount = 100) => transactionSchema.parse({ ...base(), date, accountId: MBANK_ACCOUNT_ID, amount: -zl(amount), categoryId: GROCERIES, refundable: true, memberId: MAMA })
const advance = (date: string, amount = 200) => transactionSchema.parse({ ...base(), date, accountId: MBANK_ACCOUNT_ID, kind: 'income', amount: zl(amount), memberId: MAMA, advance: true })

beforeEach(() => {
  vi.clearAllMocks()
  ui.useUi.setState({ toasts: [] })
})

describe('E2-1 (próba weryfikatora): „Rozliczenia od” wstecz przez prawdziwą akcję okna', () => {
  it('zakup „finansuje: Mama” z 03.10 dopisany po ustawieniu daty 15.10; data → 05.10: dług zostaje, także po powrocie na 15.10', () => {
    open()
    household.setHouseholdSince('2026-10-15')
    expect(h().since).toBe('2026-10-15')
    expect(h().openingIds).toEqual([])
    // Added later with an earlier date (an older bank file, a typed entry): outside the opening balances – B14 / T159.
    data.addRecord('transactions', purchase('2026-10-03'))
    const before = state()
    expect(before.owed).toBe(zl(100))
    expect(before.late).toBe(1)
    household.setHouseholdSince('2026-10-05')
    const after = state()
    expect(after.owed).toBe(zl(100))
    // Still outside the balances: counted right after them (the line „spoza sald na start” stays).
    expect(after.late).toBe(1)
    expect(after.openingIds).toEqual([])
    household.setHouseholdSince('2026-10-15')
    expect(state().owed).toBe(zl(100))
  })

  it('zaliczka Mamy 200 zł z 03.10 dopisana później; data → 05.10: depozyt i osłony bez zmian', () => {
    open()
    household.setHouseholdSince('2026-10-15')
    data.addRecord('transactions', advance('2026-10-03'))
    const before = state()
    expect(before.deposit).toBe(zl(200))
    household.setHouseholdSince('2026-10-05')
    const after = state()
    expect(after.deposit).toBe(before.deposit)
    expect(after.shields).toBe(before.shields)
    expect(after.householdDeposit).toBe(before.householdDeposit)
  })

  it('kontrole: data → 10.10 przy operacji z 12.10 (po nowej dacie) i „od startu budżetu” – dług zostaje', () => {
    open()
    household.setHouseholdSince('2026-10-15')
    data.addRecord('transactions', purchase('2026-10-12'))
    expect(state().owed).toBe(zl(100))
    household.setHouseholdSince('2026-10-10')
    expect(state().owed).toBe(zl(100))
    household.setHouseholdSince('2026-10-15')
    expect(state().owed).toBe(zl(100))
    open()
    household.setHouseholdSince('2026-10-15')
    data.addRecord('transactions', purchase('2026-10-03'))
    household.setHouseholdSince(null)
    expect(state().owed).toBe(zl(100))
  })

  it('wariant: zakup istniał przy ustawieniu 15.10 (w saldzie na start), data → 05.10: dług zostaje w saldzie', () => {
    open([purchase('2026-10-03')])
    household.setHouseholdSince('2026-10-15')
    expect(state().owed).toBe(zl(100))
    household.setHouseholdSince('2026-10-05')
    expect(state().owed).toBe(zl(100))
  })
})

describe('E2-1: wcześniej i z powrotem przez akcję okna (T624)', () => {
  it('15.10 → 05.10 → 15.10 z zakupem i zaliczką spoza sald: te same pieniądze w każdym kroku', () => {
    open()
    household.setHouseholdSince('2026-10-15')
    data.addRecord('transactions', purchase('2026-10-03'))
    data.addRecord('transactions', advance('2026-10-07', 30))
    const before = money()
    expect(before).toMatchObject({ owed: zl(70), deposit: 0 })
    household.setHouseholdSince('2026-10-05')
    expect(money()).toEqual(before)
    household.setHouseholdSince('2026-10-15')
    expect(money()).toEqual(before)
  })

  it('ta sama data jeszcze raz: nic się nie zmienia – bez zapisu i bez komunikatu, dług zostaje', () => {
    open()
    household.setHouseholdSince('2026-10-15')
    data.addRecord('transactions', purchase('2026-10-03'))
    ui.useUi.setState({ toasts: [] })
    const settingsBefore = data.useData.getState().fi
    household.setHouseholdSince('2026-10-15')
    expect(state().owed).toBe(zl(100))
    expect(data.useData.getState().fi).toBe(settingsBefore)
    expect(toasts()).toEqual([])
  })
})

describe('E2-1: każda zmiana „Rozliczenia od” z komunikatem i „Cofnij” (T625)', () => {
  it('salda bez zmian: komunikat z datą i „Cofnij” – wraca data i jej operacje, dług dalej spoza sald', () => {
    open()
    household.setHouseholdSince('2026-10-15')
    expect(lastToast()).toMatchObject({ text: 'Rozliczenia od 15.10.2026 – salda na start bez zmian.', action: { label: 'Cofnij' } })
    data.addRecord('transactions', purchase('2026-10-03'))
    ui.useUi.setState({ toasts: [] })
    household.setHouseholdSince('2026-10-05')
    expect(toasts().map((t) => [t.text, t.action?.label])).toEqual([['Rozliczenia od 05.10.2026 – salda na start bez zmian.', 'Cofnij']])
    undoAction('Rozliczenia od 05.10.2026')()
    expect(state()).toMatchObject({ since: '2026-10-15', openingIds: [], owed: zl(100), late: 1 })
    // „Od startu budżetu” is said the same way.
    ui.useUi.setState({ toasts: [] })
    household.setHouseholdSince(null)
    expect(lastToast()).toMatchObject({ text: 'Rozliczenia od startu budżetu – salda na start bez zmian.', action: { label: 'Cofnij' } })
    undoAction('Rozliczenia od startu budżetu')()
    expect(state()).toMatchObject({ since: '2026-10-15', openingIds: [], owed: zl(100) })
  })

  it('salda przeliczone: dotychczasowy komunikat z „Cofnij” – wracają data, jej operacje i saldo na start', () => {
    const p = purchase('2026-10-08')
    open([p])
    household.setHouseholdSince('2026-10-15')
    expect(lastToast()).toMatchObject({ text: 'Saldo na start rozliczeń przeliczone – Mama: ma oddać 100,00 zł (było 0 zł).', action: { label: 'Cofnij' } })
    expect(state()).toMatchObject({ openingIds: [p.id], opening: { owed: zl(100), deposit: 0, since: '2026-10-08' }, owed: zl(100) })
    undoAction('Saldo na start rozliczeń przeliczone')()
    expect(state()).toMatchObject({ since: null, opening: { owed: 0, deposit: 0 }, owed: zl(100) })
  })

  it('„Cofnij” przy saldach bez zmian kwot przywraca też dzień długu na starcie (wpisany ręcznie – bez dnia)', () => {
    const p = purchase('2026-10-03')
    open([p])
    household.setHouseholdSince('2026-10-15')
    // Typed by hand: the day of its oldest purchase not known any more (N41) – the settlements' start dates it.
    household.patchMember(MAMA, { opening: { owed: zl(100), deposit: 0, since: null } })
    expect(mama()).toMatchObject({ owed: zl(100), since: '2026-10-15' })
    ui.useUi.setState({ toasts: [] })
    household.setHouseholdSince('2026-10-05')
    // The same amount, dated by the purchase now.
    expect(state().opening).toEqual({ owed: zl(100), deposit: 0, since: '2026-10-03' })
    undoAction('Rozliczenia od 05.10.2026 – salda na start bez zmian.')()
    expect(state()).toMatchObject({ since: '2026-10-15', openingIds: [p.id], opening: { owed: zl(100), deposit: 0, since: null } })
    expect(mama()).toMatchObject({ owed: zl(100), since: '2026-10-15' })
  })

  it('„Cofnij” po kolejnej zmianie daty nie cofa samego salda na start – nic nie wraca i to mówi (dług nie znika)', () => {
    const p = purchase('2026-10-08')
    open([p])
    household.setHouseholdSince('2026-10-15')
    const first = undoAction('Saldo na start rozliczeń przeliczone')
    // Earlier, still after the purchase: the balance on the start stays (no toast of a recount).
    household.setHouseholdSince('2026-10-12')
    expect(state()).toMatchObject({ since: '2026-10-12', openingIds: [p.id], opening: { owed: zl(100) }, owed: zl(100) })
    first()
    // The balance belongs with its start: back without it, the purchase on the list would be counted by nobody.
    expect(state()).toMatchObject({ since: '2026-10-12', openingIds: [p.id], opening: { owed: zl(100) }, owed: zl(100) })
    expect(lastToast().text).toBe('Nic nie cofnięto – zmieniło się od tego czasu i zostaje, jak jest.')
  })

  it('„Cofnij” po ręcznej poprawce salda na start (300 → 250 zł) nie wraca daty – saldo nowego startu nie łączy się ze starym (nie 550 zł)', () => {
    const p1 = purchase('2026-10-03')
    const p2 = purchase('2026-10-08', 200)
    open([p1, p2])
    household.setHouseholdSince('2026-10-15')
    expect(lastToast().text).toBe('Saldo na start rozliczeń przeliczone – Mama: ma oddać 300,00 zł (było 0 zł).')
    const back = undoAction('Saldo na start rozliczeń przeliczone')
    // Within the toast's 8 s, corrected by hand (Ustawienia → Domownicy) – the balance on the new start.
    household.patchMember(MAMA, { opening: { owed: zl(250), deposit: 0, since: null } })
    const settingsBefore = data.useData.getState().fi
    back()
    // Nothing goes back: the start back alone would put 250 zł on 01.10 and count both purchases after it again.
    expect(state()).toMatchObject({ since: '2026-10-15', openingIds: [p1.id, p2.id].sort(), opening: { owed: zl(250), deposit: 0, since: null }, owed: zl(250) })
    expect(data.useData.getState().fi).toBe(settingsBefore)
    expect(lastToast().text).toBe('Nic nie cofnięto – zmieniło się od tego czasu i zostaje, jak jest.')
  })

  it('saldo jednego domownika poprawione ręcznie: „Cofnij” nie cofa też salda drugiego ani daty – całość albo nic', () => {
    open([purchase('2026-10-03', 300)])
    const tata = household.addMember('Tata')!
    data.addRecord('transactions', { ...purchase('2026-10-06', 50), memberId: tata })
    household.setHouseholdSince('2026-10-15')
    expect(lastToast().text).toBe('Saldo na start rozliczeń przeliczone – Mama: ma oddać 300,00 zł (było 0 zł), Tata: ma oddać 50,00 zł (było 0 zł).')
    const back = undoAction('Saldo na start rozliczeń przeliczone')
    const set = h()
    household.patchMember(tata, { opening: { owed: zl(40), deposit: 0, since: null } })
    back()
    const opening = (id: string) => h().members.find((m) => m.id === id)!.opening
    expect({ since: h().since, openingIds: h().openingIds }).toEqual({ since: '2026-10-15', openingIds: set.openingIds })
    // Mama's balance untouched since stays with its start too – a partial undo would mix the two starts.
    expect(opening(MAMA)).toEqual({ owed: zl(300), deposit: 0, since: '2026-10-03' })
    expect(opening(tata)).toEqual({ owed: zl(40), deposit: 0, since: null })
    expect(state()).toMatchObject({ owed: zl(300) })
    expect(lastToast().text).toBe('Nic nie cofnięto – zmieniło się od tego czasu i zostaje, jak jest.')
  })
})

describe('DOM-3 (D139): „Rozliczenia od” później – dług i zaliczka osoby osobno, bez potrącenia', () => {
  it('zakup 50 zł i jawna zaliczka 100 zł: saldo na start ma oba pola, komunikat mówi oba, pieniądze bez zmian', () => {
    const explicit = transactionSchema.parse({ ...base(), date: '2026-10-10', accountId: MBANK_ACCOUNT_ID, kind: 'income', amount: zl(100), memberId: MAMA, advance: true, inflowKind: 'advance' })
    open([purchase('2026-10-05', 50), explicit])
    const before = money()
    expect(before).toMatchObject({ owed: zl(50), deposit: zl(100) })
    household.setHouseholdSince('2026-10-15')
    expect(lastToast()).toMatchObject({ text: 'Saldo na start rozliczeń przeliczone – Mama: ma oddać 50,00 zł · zaliczka 100,00 zł (było 0 zł).', action: { label: 'Cofnij' } })
    // Before: { owed: 0, deposit: 50 } – the debt paid silently from her advance, the shields 50 zł richer.
    expect(state().opening).toEqual({ owed: zl(50), deposit: zl(100), since: '2026-10-05' })
    expect(money()).toEqual(before)
    // Back to the budget's start: the operations count again – the same balance.
    household.setHouseholdSince(null)
    expect(state().opening).toEqual({ owed: 0, deposit: 0, since: null })
    expect(money()).toEqual(before)
  })
})
