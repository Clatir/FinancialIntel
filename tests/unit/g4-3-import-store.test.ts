import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { FolderStatus, Snapshot } from '@shared/api'
import { createDefaultSettings } from '@shared/defaults'
import { auditRules, ruleChange } from '@shared/import/audit'
import { COLLECTIONS } from '@shared/paths'
import { withShare } from '@shared/calc/share'
import { defaultCategoryId, importRuleSchema, SCHEMA_VERSION, transactionSchema, type HouseholdMember, type ImportRule, type SettingsFile, type Transaction } from '@shared/schema'
import { listaCsv } from '../e2e/mbank-csv'

// G4-3 (1.24.4, review I2 of 1.24.0): I2-3 – the history of the deleted not readable is never „none deleted” (T674),
// I2-5 – „Zastosuj do historii” says a change of who finances (T675), I2-7 – a keyword of the import's screen with
// „Cofnij” (T676). The stores talk to the main process through window.fi (preload): a mock.
const api = {
  saveRecord: vi.fn(async (_c: string, record: { id: string }) => ({ record, relPath: `${record.id}.json`, readOnly: false })),
  saveRecords: vi.fn(async (_c: string, records: Array<{ id: string }>) => records.map((record) => ({ id: record.id, entry: { record, relPath: `${record.id}.json`, readOnly: false } }))),
  saveSettings: vi.fn(async (f: SettingsFile) => f),
  deleteRecord: vi.fn(async () => undefined),
  deleteRecords: vi.fn(async (_c: string, ids: readonly string[]) => ids.map((id) => ({ id }))),
  historyKeep: vi.fn(async () => undefined),
  historyDeleted: vi.fn(async (): Promise<unknown[]> => []),
  importBackup: vi.fn(async () => 'C:\\dane\\backups\\pre-import\\2026-12-06.zip'),
  folderShown: vi.fn(async () => undefined)
}
const stored = new Map<string, string>()
vi.stubGlobal('window', { fi: api })
vi.stubGlobal('localStorage', {
  getItem: (k: string) => stored.get(k) ?? null,
  setItem: (k: string, v: string) => void stored.set(k, String(v)),
  removeItem: (k: string) => void stored.delete(k)
})
const data = await import('../../src/renderer/store/data')
const ui = await import('../../src/renderer/store/ui')
const state = await import('../../src/renderer/features/import/state')
const returned = await import('../../src/renderer/features/import/returned')
const rules = await import('../../src/renderer/features/import/rules')

const enc = (s: string) => new TextEncoder().encode(s)
const P = { from: '2026-11-01', to: '2026-11-30' }
const FILE_A = enc(listaCsv([{ date: '2026-11-03', amount: 10, name: 'PIEKARNIA A' }, { date: '2026-11-04', amount: 20, name: 'KIOSK A' }], P))
const ANNA = '01KG43MEMBER0000000000ANNA'
const FOOD = defaultCategoryId(1, 1)
const HEALTH = defaultCategoryId(5, 1)
const NAMES: Record<string, string> = { [FOOD]: 'Jedzenie · zakupy spożywcze', [HEALTH]: 'Zdrowie · leki' }
const catLabel = (id: string | null) => (id ? (NAMES[id] ?? '') : '')

let folder = 0
function open(over: { rules?: ImportRule[]; transactions?: Transaction[]; members?: HouseholdMember[] } = {}): string {
  const fi: SettingsFile = createDefaultSettings('2026-01-01T00:00:00.000Z')
  const records = Object.fromEntries(COLLECTIONS.map((c) => [c, []])) as unknown as Snapshot['records']
  records.transactions = (over.transactions ?? []).map((record) => ({ record, relPath: `transactions/2026/${record.date}_${record.id}.json`, readOnly: false }))
  const dir = `/dane-g4-3-${++folder}`
  const status: FolderStatus = { dataDir: dir, available: true, readOnly: false, readOnlyReason: null, folderSchemaVersion: 1, appSchemaVersion: 1, otherMachines: [], migratedFrom: null, backupPath: null }
  data.applySnapshot({
    fi: { ...fi, settings: { ...fi.settings, household: { ...fi.settings.household, members: over.members ?? [] }, import: { ...fi.settings.import, rules: over.rules ?? [] } } },
    records,
    problems: [],
    conflicts: [],
    status,
    loadMs: 0
  })
  return dir
}
const s = () => state.useImport.getState()
const ops = () => data.listOf(data.useData.getState().records.transactions)
const toasts = () => ui.useUi.getState().toasts
const lastToast = () => toasts().at(-1)!
const ruleList = () => data.useData.getState().fi!.settings.import.rules
const unreadable = () => {
  throw new Error('EIO: i/o error, read')
}

beforeEach(() => {
  vi.clearAllMocks()
  api.historyDeleted.mockImplementation(async () => [])
  stored.clear()
  ui.useUi.setState({ toasts: [] })
  state.closeImport()
})

describe('I2-3: historia usuniętych nieczytelna – nigdy „nic nie usunięto” (T674)', () => {
  it('readDeletedBank: błąd odczytu – znak „nieodczytana” z powodem, folder nie jest zapamiętany jako sprawdzony', async () => {
    const dir = open()
    stored.set(`fi.returned.checked:${dir}`, 'stary znak')
    api.historyDeleted.mockImplementation(async () => unreadable())
    const out = await returned.readDeletedBank()
    expect(out.unread).toBe('błąd odczytu lub zapisu na dysku')
    expect(out.keys.size).toBe(0)
    expect(stored.has(`fi.returned.checked:${dir}`)).toBe(false)
    // Read: no mark.
    api.historyDeleted.mockImplementation(async () => [])
    expect((await returned.readDeletedBank()).unread).toBeUndefined()
  })

  it('usunięta operacja banku: przy nieczytelnej historii podgląd ostrzega, a import nic nie zapisuje; po odczycie usunięta zostaje poza importem', async () => {
    open()
    await state.loadImportFile('A.csv', FILE_A, 'ref-A')
    expect(s().deletedUnread).toBeNull()
    await state.runImport()
    const del = ops().find((t) => t.counterparty === 'PIEKARNIA A')!
    await data.deleteRecords('transactions', [del.id])
    const history = [{ id: del.id, savedAt: '2026-12-01T10:00:00.000Z', reason: 'delete', file: 'x_delete_.json', record: del }]

    // The history not readable now (OneDrive offline, a cloud-only file): said in the preview – the file still planned.
    api.historyDeleted.mockImplementation(async () => unreadable())
    await state.loadImportFile('A.csv', FILE_A, 'ref-A')
    expect(s().error).toBeNull()
    expect(s().deletedUnread).toBe('błąd odczytu lub zapisu na dysku')
    expect(s().plan!.rows.filter((p) => p.status === 'new')).toHaveLength(1)

    // „Importuj”: the history read again, still not readable – nothing written, what to do said, the file stays open.
    vi.clearAllMocks()
    ui.useUi.setState({ toasts: [] })
    await state.runImport()
    expect(api.saveRecords).not.toHaveBeenCalled()
    expect(api.saveRecord).not.toHaveBeenCalled()
    expect(api.importBackup).not.toHaveBeenCalled()
    expect(api.saveSettings).not.toHaveBeenCalled()
    expect(ops().map((t) => t.counterparty)).toEqual(['KIOSK A'])
    expect(lastToast()).toMatchObject({ kind: 'error', text: state.deletedUnreadRefusal('błąd odczytu lub zapisu na dysku') })
    expect(lastToast().text).toBe(
      'Import wstrzymany: nie udało się odczytać historii usuniętych operacji (błąd odczytu lub zapisu na dysku) – operacje z banku usunięte przez Ciebie wróciłyby jako nowe. Sprawdź, czy folder danych jest dostępny na tym komputerze (OneDrive włączony, pliki zsynchronizowane), i kliknij „Importuj” jeszcze raz.'
    )
    expect(s().file).not.toBeNull()
    expect(s().busy).toBe(false)

    // Readable again – „Importuj”: the preview changes (the deleted one's row out) – shown first, imported at the next click.
    api.historyDeleted.mockImplementation(async () => history)
    ui.useUi.setState({ toasts: [] })
    await state.runImport()
    expect(api.saveRecords).not.toHaveBeenCalled()
    expect(lastToast().text).toBe('Historia usuniętych operacji jest już odczytana – podgląd się zmienił (operacje z banku usunięte przez Ciebie zostają poza importem). Sprawdź go i kliknij „Importuj” jeszcze raz.')
    expect(s().deletedUnread).toBeNull()
    expect(s().plan!.rows.filter((p) => p.status === 'deleted')).toHaveLength(1)
    await state.runImport()
    expect(ops().map((t) => t.counterparty)).toEqual(['KIOSK A'])
    expect(s().done).not.toBeNull()
  })

  it('„Odczytaj jeszcze raz”: historia odczytana – podgląd z usuniętą poza importem, znak znika; dalej nieczytelna – zostaje ze słowem', async () => {
    open()
    await state.loadImportFile('A.csv', FILE_A, 'ref-A')
    await state.runImport()
    const del = ops().find((t) => t.counterparty === 'PIEKARNIA A')!
    await data.deleteRecords('transactions', [del.id])
    api.historyDeleted.mockImplementation(async () => unreadable())
    await state.loadImportFile('A.csv', FILE_A, 'ref-A')
    expect(s().deletedUnread).not.toBeNull()

    ui.useUi.setState({ toasts: [] })
    await state.rereadDeletedBank()
    expect(s().deletedUnread).toBe('błąd odczytu lub zapisu na dysku')
    expect(lastToast()).toMatchObject({ kind: 'error', text: 'Nadal nie udało się odczytać historii usuniętych operacji (błąd odczytu lub zapisu na dysku).' })

    api.historyDeleted.mockImplementation(async () => [{ id: del.id, savedAt: '2026-12-01T10:00:00.000Z', reason: 'delete', file: 'x_delete_.json', record: del }])
    await state.rereadDeletedBank()
    expect(s().deletedUnread).toBeNull()
    expect(s().plan!.rows.filter((p) => p.status === 'deleted')).toHaveLength(1)
    expect(s().plan!.rows.filter((p) => p.status === 'new')).toHaveLength(0)
    expect(lastToast()).toMatchObject({ kind: 'success', text: 'Historia usuniętych operacji odczytana – podgląd ją uwzględnia.' })
  })
})

describe('przegląd R1 3: nieczytelny plik historii – ostrzeżenie i toast podają jego ścieżkę w folderze danych (T674)', () => {
  // As the window gets it from the main process (`HistoryUnreadableError` through IPC).
  const REL = '.history/transactions/01KG43TX000000000000000001/20261201T100000000Z_delete_ab12.json'
  const remote = () => {
    throw new Error(`Error invoking remote method 'fi:historyDeleted': HistoryUnreadableError: błąd odczytu lub zapisu na dysku, plik: ${REL}`)
  }

  it('Podgląd, „Importuj” i „Odczytaj jeszcze raz” mówią, który plik', async () => {
    open()
    api.historyDeleted.mockImplementation(async () => remote())
    await state.loadImportFile('A.csv', FILE_A, 'ref-A')
    expect(s().deletedUnread).toBe(`błąd odczytu lub zapisu na dysku, plik: ${REL}`)
    expect(state.deletedUnreadWarning(s().deletedUnread!)).toBe(
      `Nie udało się odczytać historii usuniętych operacji (błąd odczytu lub zapisu na dysku, plik: ${REL}). Bez niej operacje z banku usunięte przez Ciebie wróciłyby z tym plikiem jako nowe – import jest wstrzymany. Sprawdź, czy folder danych jest dostępny na tym komputerze (OneDrive włączony, pliki zsynchronizowane), i odczytaj historię jeszcze raz.`
    )
    await state.runImport()
    expect(api.saveRecords).not.toHaveBeenCalled()
    expect(lastToast().text).toBe(
      `Import wstrzymany: nie udało się odczytać historii usuniętych operacji (błąd odczytu lub zapisu na dysku, plik: ${REL}) – operacje z banku usunięte przez Ciebie wróciłyby jako nowe. Sprawdź, czy folder danych jest dostępny na tym komputerze (OneDrive włączony, pliki zsynchronizowane), i kliknij „Importuj” jeszcze raz.`
    )
    await state.rereadDeletedBank()
    expect(lastToast().text).toBe(`Nadal nie udało się odczytać historii usuniętych operacji (błąd odczytu lub zapisu na dysku, plik: ${REL}).`)
  })
})

describe('I2-5: „Zastosuj do historii” mówi o zmianie finansującego (T675)', () => {
  const AT = '2026-11-01T10:00:00.000Z'
  const anna: HouseholdMember = { id: ANNA, name: 'Anna', bankNames: [], inflow: 'ask', archived: false, via: null, opening: { owed: 0, deposit: 0 } }
  let n = 0
  const op = (over: Partial<Transaction> = {}): Transaction => {
    const id = `01KG43TX${String(++n).padStart(18, '0')}`
    return transactionSchema.parse({
      schemaVersion: SCHEMA_VERSION,
      id,
      createdAt: AT,
      updatedAt: AT,
      date: '2026-10-20',
      accountId: '01KDEFACC00000000000000001',
      kind: 'expense',
      amount: -4000,
      counterparty: 'BIEDRONKA',
      categoryId: FOOD,
      bank: { key: id, importedAt: AT, source: 'lista', counterparty: 'BIEDRONKA', operation: 'ZAKUP PRZY UŻYCIU KARTY', description: 'BIEDRONKA' },
      ...over
    })
  }
  // „Biedronka → Spożywcze, finansuje Anna” (D80): a rule learned later than the purchases.
  const rule = (over: Partial<ImportRule> = {}): ImportRule =>
    importRuleSchema.parse({ id: '01KG43R0000000000000000001', match: 'biedronka', mode: 'exact', direction: 'out', label: 'Biedronka', kind: 'expense', categoryId: FOOD, refundable: true, memberId: ANNA, household: false, learned: true, hits: 3, updatedAt: AT, ...over })
  const differOf = (r: ImportRule) => auditRules([r], ops(), {}).differ.get(r.id) ?? []

  it('różnica tylko w finansującym: wiersz pokazuje „mój wydatek” → „kupione dla: Anna” (dawniej: ta sama kategoria po obu stronach)', () => {
    open({ members: [anna], transactions: [op()] })
    const [item] = differOf(rule())
    expect(ruleChange(item!.before, item!.after)).toEqual({ category: false, finance: true })
    expect(rules.historyChangeText(item!.before, item!.after, catLabel, [anna])).toBe('mój wydatek · Jedzenie · zakupy spożywcze → kupione dla: Anna · Jedzenie · zakupy spożywcze')
  })

  it('finansujący zdjęty, prezent, zakup wspólny; sama kategoria – jak dotąd', () => {
    const mine = op({ categoryId: HEALTH })
    const hers = op({ refundable: true, memberId: ANNA })
    const gift = op({ refundable: true, memberId: ANNA, gift: true })
    const shared = withShare(op(), { mode: 'equal', lines: [{ memberId: null, value: 0, gift: false }, { memberId: ANNA, value: 0, gift: false }] })
    open({ members: [anna], transactions: [mine, hers, gift, shared] })
    // The rule of my purchases: Anna's, her gift and the shared one become mine; mine of another category – Spożywcze.
    const items = differOf(rule({ refundable: false, memberId: null }))
    const text = (id: string) => {
      const x = items.find((i) => i.before.id === id)!
      return rules.historyChangeText(x.before, x.after, catLabel, [anna])
    }
    expect(text(mine.id)).toBe('Zdrowie · leki → Jedzenie · zakupy spożywcze')
    expect(text(hers.id)).toBe('kupione dla: Anna · Jedzenie · zakupy spożywcze → mój wydatek · Jedzenie · zakupy spożywcze')
    expect(text(gift.id)).toBe('prezent dla: Anna · Jedzenie · zakupy spożywcze → mój wydatek · Jedzenie · zakupy spożywcze')
    expect(text(shared.id)).toBe('wspólnie: ja, Anna · Jedzenie · zakupy spożywcze → mój wydatek · Jedzenie · zakupy spożywcze')
    // The summary beside „Zastosuj do historii”: how many get another category, how many another financer.
    expect(rules.historyChangesText(items)).toBe('Zmieni kategorię: 1, finansującego: 3 – zmiana finansującego zmienia też rozliczenia z domownikami.')
    expect(rules.historyChangesText(items.filter((i) => i.before.id === mine.id))).toBe('Zmieni kategorię: 1.')
  })

  it('przegląd R1 1: zmienia się tylko podział wspólnego zakupu – obie strony z kwotami na osobę, nigdy „X → X”', () => {
    const line = (memberId: string | null, value = 0) => ({ memberId, value, gift: false })
    const equal = withShare(op(), { mode: 'equal', lines: [line(null), line(ANNA)] })
    open({ members: [anna], transactions: [equal] })
    // The rule: 30 % mine, 70 % Anna's – the same people, another split (before: „wspólnie: ja, Anna · …” on both sides).
    const [item] = differOf(rule({ refundable: false, memberId: null, share: { mode: 'percent', lines: [line(null, 30), line(ANNA, 70)] } }))
    expect(ruleChange(item!.before, item!.after)).toEqual({ category: false, finance: true })
    expect(rules.historyChangeText(item!.before, item!.after, catLabel, [anna])).toBe(
      'wspólnie: ja 20,00 zł, Anna 20,00 zł · Jedzenie · zakupy spożywcze → wspólnie: ja 12,00 zł, Anna 28,00 zł · Jedzenie · zakupy spożywcze'
    )
    // The same amounts written another way (equal – 50 % each): still told apart.
    const [same] = differOf(rule({ refundable: false, memberId: null, share: { mode: 'percent', lines: [line(null, 50), line(ANNA, 50)] } }))
    expect(ruleChange(same!.before, same!.after)).toEqual({ category: false, finance: true })
    expect(rules.historyChangeText(same!.before, same!.after, catLabel, [anna])).toBe(
      'wspólnie: ja 20,00 zł, Anna 20,00 zł · Jedzenie · zakupy spożywcze → wspólnie: ja 20,00 zł, Anna 20,00 zł · Jedzenie · zakupy spożywcze (inny podział)'
    )
    // Przegląd R2: another split together with another category – the parts shown too (before: names only).
    const [both] = differOf(rule({ categoryId: HEALTH, refundable: false, memberId: null, share: { mode: 'percent', lines: [line(null, 30), line(ANNA, 70)] } }))
    expect(ruleChange(both!.before, both!.after)).toEqual({ category: true, finance: true })
    expect(rules.historyChangeText(both!.before, both!.after, catLabel, [anna])).toMatch(/^wspólnie: ja 20,00 zł, Anna 20,00 zł · Jedzenie.* → wspólnie: ja 12,00 zł, Anna 28,00 zł · /)
  })

  it('toast po „Zastosuj do historii” liczy też zmienionych finansujących', () => {
    open({ members: [anna], transactions: [op(), op({ categoryId: HEALTH, refundable: true, memberId: ANNA })] })
    rules.applyRuleToHistory(differOf(rule()), 'Biedronka')
    expect(lastToast().text).toBe('Reguła „Biedronka” zastosowana do historii: 2 operacje (inny finansujący: 1).')
    expect(lastToast().action?.label).toBe('Cofnij')
  })
})

describe('I2-7: słowo kluczowe z ekranu importu – z „Cofnij” (T676)', () => {
  it('addKeywordRule z własnym tekstem (propozycja słowa): toast z tym tekstem i „Cofnij”, które zdejmuje regułę', () => {
    open()
    const said = 'Słowo „kurs” → Jedzenie · zakupy spożywcze: jeszcze 2 operacje w tym pliku i kolejne importy.'
    expect(rules.addKeywordRule({ keyword: 'kurs', direction: 'out', kind: 'expense', categoryId: FOOD }, said)).toBeNull()
    expect(ruleList().map((r) => r.match)).toEqual(['kurs'])
    expect(lastToast().text).toBe(said)
    expect(lastToast().action?.label).toBe('Cofnij')
    lastToast().action!.run()
    expect(ruleList()).toEqual([])
  })
})
