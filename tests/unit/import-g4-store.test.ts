/**
 * G4-1 (I1-3, D112 Q6, T666) on the import's screen: a file whose rows are in the budget already under other keys (the
 * bank wrote them in other words) stops the import before anything is written – a question, „Importuj mimo to” /
 * „Anuluj”.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { FolderStatus, Snapshot } from '@shared/api'
import { createDefaultSettings } from '@shared/defaults'
import { COLLECTIONS } from '@shared/paths'
import { defaultCategoryId, importRuleSchema, type SettingsFile } from '@shared/schema'
import { listaCsv, type CsvBuy } from '../e2e/mbank-csv'

// The renderer's stores talk to the main process through window.fi (preload); here it is a mock writing nothing. No
// Worker here (Node): the window analyzes (T463).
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
vi.stubGlobal('window', { fi: api })
const data = await import('../../src/renderer/store/data')
const state = await import('../../src/renderer/features/import/state')

const PERIOD = { from: '2026-11-02', to: '2026-11-09' }
const BUYS: CsvBuy[] = [
  { date: '2026-11-03', amount: 87.91, name: 'SLUSARZ KOWAL' },
  { date: '2026-11-04', amount: 31.95, name: 'ZABKA Z1234' },
  { date: '2026-11-06', amount: 12.5, name: 'PIEKARNIA TESTOWA' },
  { date: '2026-11-08', amount: 249.99, name: 'MEDIA EXPERT' }
]
const bytes = (text: string) => new TextEncoder().encode(text)
let folder = 0
function open(): void {
  const fi: SettingsFile = createDefaultSettings('2026-01-01T00:00:00.000Z')
  const records = Object.fromEntries(COLLECTIONS.map((c) => [c, []])) as unknown as Snapshot['records']
  const status: FolderStatus = { dataDir: `/dane-g4-${++folder}`, available: true, readOnly: false, readOnlyReason: null, folderSchemaVersion: 1, appSchemaVersion: 1, otherMachines: [], migratedFrom: null, backupPath: null }
  data.applySnapshot({ fi, records, problems: [], conflicts: [], status, loadMs: 0 })
}
const s = () => state.useImport.getState()
const operations = () => data.listOf(data.useData.getState().records.transactions)

beforeEach(() => vi.clearAllMocks())

describe('G4-1 I1-3 (Q6): import staje z pytaniem, gdy plik wygląda na już zaimportowany', () => {
  it('ten sam okres w innych słowach banku: pytanie przed zapisem; „Anuluj” – nic; „Importuj mimo to” – import', async () => {
    open()
    await state.loadImportFile('lista.csv', bytes(listaCsv(BUYS, PERIOD)))
    await state.runImport()
    expect(s().done).toMatchObject({ counts: { created: 4 } })
    expect(operations()).toHaveLength(4)

    // The bank's wording changed (one word more in each row): every row another key – all of them new.
    await state.loadImportFile('lista (1).csv', bytes(listaCsv(BUYS.map((b) => ({ ...b, name: `${b.name} PL` })), PERIOD)))
    expect(s().plan!.rows.map((p) => p.status)).toEqual(['new', 'new', 'new', 'new'])
    vi.clearAllMocks()
    await state.runImport()
    // Stopped before anything is written: no backup, no records, the file still open with its plan.
    expect(s().reimportAsk).toMatchObject({ doubt: { suspect: 4, total: 4 } })
    expect(s().reimportAsk!.plan).toBe(s().plan)
    expect(api.importBackup).not.toHaveBeenCalled()
    expect(api.saveRecords).not.toHaveBeenCalled()
    expect(operations()).toHaveLength(4)
    expect(s().busy).toBe(false)
    expect(s().file).not.toBeNull()
    expect(data.listOf(data.useData.getState().records.imports)).toHaveLength(1)

    // „Anuluj”: the question goes, nothing is imported; „Importuj” asks again.
    state.cancelReimport()
    expect(s().reimportAsk).toBeNull()
    await state.runImport()
    expect(s().reimportAsk).toMatchObject({ doubt: { suspect: 4, total: 4 } })
    expect(operations()).toHaveLength(4)

    // „Importuj mimo to”: the file as it is.
    await state.runImport({ anyway: true })
    expect(s().reimportAsk).toBeNull()
    expect(s().done).toMatchObject({ counts: { created: 4 } })
    expect(operations()).toHaveLength(8)
    expect(api.importBackup).toHaveBeenCalledTimes(1)
  })

  it('przegląd R1 5: pytanie zostaje po przeliczeniu podglądu o tej samej treści; plan naprawdę inny – pytanie znika', async () => {
    open()
    await state.loadImportFile('lista.csv', bytes(listaCsv(BUYS, PERIOD)))
    await state.runImport()
    await state.loadImportFile('lista (1).csv', bytes(listaCsv(BUYS.map((b) => ({ ...b, name: `${b.name} PL` })), PERIOD)))
    await state.runImport()
    const ask = s().reimportAsk!
    expect(ask.plan).toBe(s().plan)
    // A re-plan of the same content (a save stamping records, the settings in new objects): a new plan object – the
    // question stays (before: the dialog compared the objects and went at every re-plan).
    state.replanImport()
    expect(s().plan).not.toBe(ask.plan)
    expect(s().reimportAsk).toBe(ask)
    expect(state.reimportAskFits(s().reimportAsk, s().plan)).toBe(true)
    // The plan really other (a rule decides a brand now – another group): the question goes; „Importuj” asks again.
    data.updateSettings((f) => ({
      ...f,
      settings: {
        ...f.settings,
        import: {
          ...f.settings.import,
          rules: [importRuleSchema.parse({ id: '01KG4R1R000000000000000001', match: 'mediaexpert', mode: 'contains', direction: 'out', label: 'Media Expert', kind: 'expense', categoryId: defaultCategoryId(1, 1), learned: false, hits: 0, updatedAt: '2026-12-06T10:00:00.000Z' })]
        }
      }
    }))
    state.replanImport()
    expect(state.reimportAskFits(ask, s().plan)).toBe(false)
    expect(s().reimportAsk).toBeNull()
    // The file closed: no question left behind for its plan.
    await state.runImport()
    expect(s().reimportAsk).not.toBeNull()
    state.closeImport()
    expect(s().reimportAsk).toBeNull()
  })

  it('wiersze wyłączone z importu („Nie importuj”) się nie liczą – bez pytania', async () => {
    open()
    await state.loadImportFile('lista.csv', bytes(listaCsv(BUYS, PERIOD)))
    await state.runImport()
    await state.loadImportFile('lista (1).csv', bytes(listaCsv(BUYS.map((b) => ({ ...b, name: `${b.name} PL` })), PERIOD)))
    state.setSkip(
      s().plan!.rows.slice(0, 2).map((p) => p.key),
      true
    )
    await state.runImport()
    expect(s().reimportAsk).toBeNull()
    expect(s().done).toMatchObject({ counts: { created: 2, excluded: 2 } })
    expect(operations()).toHaveLength(6)
  })
})
