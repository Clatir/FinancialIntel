/**
 * W3 and A4 (D167) in the store: a click on the short list writes nothing – „Importuj” does, and it remembers the choice;
 * the fee's payee and „Nie” go in with the import and out with „Cofnij import”; the file's details open by themselves only
 * when the file needs them; the bin takes the file at once. The stores talk to the main process through window.fi
 * (preload): a mock writing nothing.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { FolderStatus, Snapshot } from '@shared/api'
import { createDefaultSettings } from '@shared/defaults'
import { importGroups } from '@shared/import/reconcile'
import { feePayeeKey } from '@shared/import/feePayee'
import { COLLECTIONS } from '@shared/paths'
import { containerSchema, defaultCategoryId, MBANK_ACCOUNT_ID, SCHEMA_VERSION, transactionSchema, type Container, type Settings, type Transaction } from '@shared/schema'
import { addDays, warsawNow } from '@shared/calc/dates'
import { listaCsv, type CsvBuy } from '../e2e/mbank-csv'

const api = {
  saveRecord: vi.fn(async (_c: string, record: { id: string }) => ({ record, relPath: `${record.id}.json`, readOnly: false })),
  saveRecords: vi.fn(async (_c: string, records: Array<{ id: string }>) => records.map((record) => ({ id: record.id, entry: { record, relPath: `${record.id}.json`, readOnly: false } }))),
  saveSettings: vi.fn(async (f: unknown) => f),
  deleteRecord: vi.fn(async () => undefined),
  deleteRecords: vi.fn(async (_c: string, ids: readonly string[]) => ids.map((id) => ({ id }))),
  historyKeep: vi.fn(async () => undefined),
  historyDeleted: vi.fn(async (): Promise<unknown[]> => []),
  importBackup: vi.fn(async () => '/kopie/pre-import.zip'),
  folderShown: vi.fn(async () => undefined),
  trashBankFile: vi.fn(async () => true)
}
const storage = new Map<string, string>()
vi.stubGlobal('localStorage', { getItem: (k: string) => storage.get(k) ?? null, setItem: (k: string, v: string) => void storage.set(k, v), removeItem: (k: string) => void storage.delete(k) })
vi.stubGlobal('window', { fi: api })
const data = await import('../../src/renderer/store/data')
const ui = await import('../../src/renderer/store/ui')
const state = await import('../../src/renderer/features/import/state')
const batches = await import('../../src/renderer/features/import/batches')

const TODAY = warsawNow().date
const day = (back: number) => addDays(TODAY, -back)
const AT = `${day(40)}T10:00:00.000Z`
const PERIOD = { from: day(12), to: TODAY }
const SPORT = defaultCategoryId(6, 3)
const EATING = defaultCategoryId(1, 2)
let n = 0
const id = () => `01K9ST${String(++n).padStart(20, '0')}`
const tx = (over: Partial<Transaction>): Transaction => transactionSchema.parse({ schemaVersion: SCHEMA_VERSION, id: id(), createdAt: AT, updatedAt: AT, date: day(20), accountId: MBANK_ACCOUNT_ID, amount: -1000, categoryId: EATING, ...over })
/** Due 4 days ago, every month; no payee. */
const gym = (over: Partial<Container> = {}): Container =>
  containerSchema.parse({ schemaVersion: SCHEMA_VERSION, id: id(), createdAt: AT, updatedAt: AT, name: 'Siłownia', amount: 13900, dueMonth: day(4).slice(0, 7), dueDay: Number(day(4).slice(8)), categoryId: SPORT, counterparty: '', ...over })
const imported = () => tx({ bank: { format: 'mbank', key: 'mbank:stary', description: 'STARY', counterparty: 'STARY', operation: '', category: '', pending: false, importedAt: AT, source: 'lista' } })

let folder = 0
function open(o: { transactions?: Transaction[]; containers?: Container[]; settings?: (s: Settings) => Settings } = {}): void {
  const fi = createDefaultSettings(AT)
  const records = Object.fromEntries(COLLECTIONS.map((c) => [c, []])) as unknown as Snapshot['records']
  records.transactions = (o.transactions ?? [imported()]).map((record) => ({ record, relPath: `transactions/${record.id}.json`, readOnly: false }))
  records.containers = (o.containers ?? []).map((record) => ({ record, relPath: `containers/${record.id}.json`, readOnly: false }))
  const status: FolderStatus = { dataDir: `/dane-k9-${++folder}`, available: true, readOnly: false, readOnlyReason: null, folderSchemaVersion: 1, appSchemaVersion: 1, otherMachines: [], migratedFrom: null, backupPath: null }
  const settings = { ...fi.settings, budget: { ...fi.settings.budget, start: day(60) } }
  data.applySnapshot({ fi: { ...fi, settings: o.settings ? o.settings(settings) : settings }, records, problems: [], conflicts: [], status, loadMs: 0 })
}
const s = () => state.useImport.getState()
const now = () => data.useData.getState()
const enc = (text: string) => new TextEncoder().encode(text)
const buy = (name: string, amount: number, back = 4): CsvBuy => ({ date: day(back), amount, name })
const read = (buys: CsvBuy[], account: string | null = null, period = PERIOD) => state.loadImportFile('lista.csv', enc(listaCsv(buys, period, account)))
const groupOf = (name: string) => importGroups(s().plan).find((g) => g.names.includes(name))!
const made = () => Object.values(now().records.transactions).flatMap((e) => (e!.record.bank && e!.record.bank.key !== 'mbank:stary' ? [e!.record] : []))
const payee = (c: Container) => now().records.containers[c.id]!.record.counterparty
const refusals = () => Object.keys(now().fi!.settings.import.notDuplicates)

beforeEach(() => {
  storage.clear()
  api.saveRecords.mockClear()
  api.saveRecord.mockClear()
  api.saveSettings.mockClear()
  api.importBackup.mockClear()
})

describe('krótka lista: zapis dopiero przy „Importuj”', () => {
  it('kategoria kliknięta w wierszu niczego nie zapisuje; import ją zapisuje i zapamiętuje', async () => {
    open()
    const starter = now().fi!.settings.import.rules.length
    await read([buy('WERANDA GORNA', 58)])
    const g = groupOf('WERANDA GORNA')
    state.decideGroup(g.group, { ...g.proposed, categoryId: EATING })
    await data.flushSaves()
    expect(api.saveRecords.mock.calls.length + api.saveRecord.mock.calls.length + api.saveSettings.mock.calls.length + api.importBackup.mock.calls.length).toBe(0)
    expect(now().fi!.settings.import.rules).toHaveLength(starter)
    await state.runImport()
    expect(made().map((t) => t.categoryId)).toEqual([EATING])
    expect(now().fi!.settings.import.rules.slice(starter).map((r) => [r.match, r.categoryId])).toEqual([['werandagorna', EATING]])
    // The next file: known by itself.
    await read([buy('WERANDA GORNA', 61, 2)])
    expect(groupOf('WERANDA GORNA').source).not.toBe('none')
  })
})

describe('odbiorca stałej opłaty (A4)', () => {
  it('„Tak”: płatność trafia do opłaty, a opłata pamięta odbiorcę – oba dopiero po imporcie; „Cofnij import” cofa oba, „Cofnij” oddaje', async () => {
    const c = gym()
    open({ containers: [c] })
    await read([buy('CALYPSO', 139), buy('WERANDA GORNA', 58)])
    const [ask] = state.payeeAsksOf(s().plan)
    expect(ask).toMatchObject({ containerId: c.id, payee: 'CALYPSO', due: day(4) })
    state.answerFee(ask!.id, true)
    expect([payee(c), api.saveRecord.mock.calls.length]).toEqual(['', 0])
    const done = await state.runImport()
    expect(payee(c)).toBe('CALYPSO')
    expect(made().filter((t) => t.containerId === c.id).map((t) => [t.counterparty, t.categoryId])).toEqual([['CALYPSO', SPORT]])
    // The next payment is the fee's by itself.
    expect(state.payeeAsksOf(s().plan)).toEqual([])
    const batch = now().records.imports[done!.batchId!]!.record
    expect(batch.feePayees).toEqual([{ id: c.id, before: '', after: 'CALYPSO' }])

    expect(await batches.undoImport(batch.id)).toBe(true)
    expect([payee(c), made().length]).toEqual(['', 0])
    const toasts = ui.useUi.getState().toasts
    const back = toasts.findLast((t) => t.text.startsWith('Import cofnięty'))!
    expect(back.text).toContain('stałe opłaty znów bez odbiorcy: 1')
    back.action!.run()
    await vi.waitFor(() => expect(payee(c)).toBe('CALYPSO'))
    await vi.waitFor(() => expect(made()).toHaveLength(2))
  })

  it('„Nie”: zwykły wydatek, przy następnym pliku bez pytania o tę parę; „Cofnij import” znowu pyta', async () => {
    const c = gym()
    open({ containers: [c] })
    await read([buy('CALYPSO', 139)])
    const [ask] = state.payeeAsksOf(s().plan)
    state.answerFee(ask!.id, false)
    const done = await state.runImport()
    expect([payee(c), made().map((t) => t.containerId)]).toEqual(['', [null]])
    expect(refusals()).toEqual([feePayeeKey(c.id, 'CALYPSO')])
    await read([buy('CALYPSO', 139, 3)])
    expect(state.payeeAsksOf(s().plan)).toEqual([])
    state.closeImport()
    await batches.undoImport(done!.batchId!)
    expect(refusals()).toEqual([])
    await read([buy('CALYPSO', 139)])
    expect(state.payeeAsksOf(s().plan)).toHaveLength(1)
  })

  it('bez odpowiedzi – zwykły wydatek, opłata bez zmian, pytanie wróci przy następnej zgodnej płatności', async () => {
    const c = gym()
    open({ containers: [c] })
    await read([buy('CALYPSO', 139)])
    await state.runImport()
    expect([payee(c), refusals(), made().map((t) => t.containerId)]).toEqual(['', [], [null]])
  })

  it('odbiorca wpisany w międzyczasie: pytanie znika razem z odpowiedzią, a wpisany zostaje', async () => {
    const c = gym()
    open({ containers: [c] })
    await read([buy('CALYPSO', 139)])
    state.answerFee(state.payeeAsksOf(s().plan)[0]!.id, true)
    data.updateRecord('containers', c.id, (x) => ({ ...x, counterparty: 'Fitness Klub' }))
    state.replanIfChanged(state.planInputsNow())
    expect(s().choices.fees).toEqual({})
    await state.runImport()
    expect([payee(c), made().map((t) => t.containerId)]).toEqual(['Fitness Klub', [null]])
  })

  it('opłata z nowszej wersji (tylko do odczytu) nie jest pytana', async () => {
    const c = gym()
    open({ containers: [c] })
    data.useData.setState((x) => ({ records: { ...x.records, containers: { ...x.records.containers, [c.id]: { ...x.records.containers[c.id]!, readOnly: true } } } }))
    await read([buy('CALYPSO', 139)])
    expect(state.payeeAsksOf(s().plan)).toEqual([])
  })
})

describe('kiedy szczegóły pliku otwierają się same', () => {
  const NUMBER = '11 1111 1111 1111 1111 1111 1111'
  const some = [buy('WERANDA GORNA', 58), buy('KRYSZTAL', 99, 3)]

  it('zwykły następny plik – krótka lista; pierwszy plik konta – szczegóły', async () => {
    open()
    await read(some)
    expect([state.fullReason(), s().details]).toEqual([null, false])
    open({ transactions: [] })
    await read(some)
    expect([state.fullReason(), s().details]).toEqual(['first', true])
  })

  it('bardzo duży plik', async () => {
    open()
    await read(Array.from({ length: state.BIG_IMPORT }, (_, i) => buy(`SKLEP ${String.fromCharCode(65 + (i % 26))}${String.fromCharCode(65 + Math.floor(i / 26))} TESTOWY`, 10 + i, i % 12)))
    expect(state.fullReason()).toBe(null)
    await read(Array.from({ length: state.BIG_IMPORT + 1 }, (_, i) => buy(`SKLEP ${String.fromCharCode(65 + (i % 26))}${String.fromCharCode(65 + Math.floor(i / 26))} TESTOWY`, 10 + i, i % 12)))
    expect([state.fullReason(), s().details]).toEqual(['big', true])
  })

  it('ten sam plik drugi raz – także gdy czegoś w nim jeszcze nie ma w budżecie', async () => {
    open()
    await read([...some, buy('BIEDRONKA', 20, 2)])
    await state.runImport()
    await read([...some, buy('BIEDRONKA', 20, 2)])
    expect([state.fullReason(), s().details]).toEqual(['again', true])
    await read([...some, buy('BIEDRONKA', 20, 2), buy('ROSSMANN', 9, 1)])
    expect(state.fullReason()).toBe('again')
    // A later file that only overlaps it: the short list.
    await read([...some, buy('BIEDRONKA', 20, 2)], null, { from: PERIOD.from, to: addDays(PERIOD.to, 1) })
    expect(state.fullReason()).toBe('again')
    await read([...some, buy('BIEDRONKA', 20, 2), buy('ROSSMANN', 9, 1)], null, { from: PERIOD.from, to: addDays(PERIOD.to, 1) })
    expect(state.fullReason()).toBe(null)
  })

  it('plik z innego rachunku', async () => {
    open({ settings: (x) => ({ ...x, import: { ...x.import, accountNumbers: { [MBANK_ACCOUNT_ID]: '99999999999999999999999999' } } }) })
    await read(some, NUMBER)
    expect([state.fullReason(), s().details]).toEqual(['account', true])
  })

  it('historia usuniętych nieodczytana', async () => {
    open()
    api.historyDeleted.mockRejectedValueOnce(new Error('brak dostępu'))
    await read(some)
    expect([state.fullReason(), s().details]).toEqual(['deleted', true])
    // Read again: nothing to look at, the details stay as they are.
    await state.rereadDeletedBank()
    expect([state.fullReason(), s().details]).toEqual([null, true])
  })
})

describe('„Przenieś plik do Kosza” (D5)', () => {
  it('od razu, a komunikat mówi, gdzie plik jest', async () => {
    open()
    state.useImport.setState({ fileRef: 'plik-1', fileName: 'lista.csv' })
    await state.trashImportFile()
    expect(api.trashBankFile).toHaveBeenCalledWith('plik-1')
    expect(ui.useUi.getState().toasts.at(-1)!.text).toBe('„lista.csv” jest teraz w Koszu systemu – stamtąd możesz go przywrócić.')
    expect(s().fileRef).toBe(null)
  })
})
