/**
 * Import from a screenshot on the iPhone (D118 (7), 1.26.0, Z4 – T800–T809): the same list as on a computer, then
 * „Dodaj N operacji” instead of the import's whole screen – the rows taken planned against the budget first (what is new,
 * what is in the budget already), then written as an import with the decisions a computer's „Importuj” takes untouched
 * (the proposals – the user's rules – taken, no rule – no category, nothing learned), without the backup before it (the
 * backups are a computer's), its batch kept for „Cofnij”. Nothing new – nothing written.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AppInfo, FolderStatus, Snapshot } from '@shared/api'
import { createDefaultSettings } from '@shared/defaults'
import { COLLECTIONS } from '@shared/paths'
import { importRuleSchema, transactionSchema, SCHEMA_VERSION, XTB_WALLET_ACCOUNT_ID, type SettingsFile } from '@shared/schema'
import type { ScreenRead, ScreenRow } from '@shared/import/screen/types'

const api = {
  saveRecord: vi.fn(async (_c: string, record: { id: string }) => ({ record, relPath: `${record.id}.json`, readOnly: false })),
  saveRecords: vi.fn(async (_c: string, records: Array<{ id: string }>) => records.map((record) => ({ id: record.id, entry: { record, relPath: `${record.id}.json`, readOnly: false } }))),
  saveSettings: vi.fn(async (f: SettingsFile) => f),
  deleteRecord: vi.fn(async () => undefined),
  deleteRecords: vi.fn(async (_c: string, ids: readonly string[]) => ids.map((id) => ({ id }))),
  historyKeep: vi.fn(async () => undefined),
  historyList: vi.fn(async () => []),
  historyDeleted: vi.fn(async (): Promise<unknown[]> => []),
  importBackup: vi.fn(async () => 'C:\\dane\\backups\\pre-import\\2026-12-11.zip'),
  folderShown: vi.fn(async () => undefined)
}
vi.stubGlobal('window', { fi: api })

// The recognition (Tesseract) and the reading of its words are not the store's: made up here.
const read = vi.hoisted(() => ({ result: null as unknown }))
vi.mock('../../src/renderer/lib/ocr/recognize', () => ({ recognizeImage: vi.fn() }))
vi.mock('@shared/import/screen/layout', async (orig) => ({
  ...(await orig<typeof import('@shared/import/screen/layout')>()),
  readScreen: () => read.result
}))
// As the phone's Web Worker answers (AP-35): the file of the plan is its copy, never the object sent (a structured clone).
vi.mock('../../src/renderer/features/import/analysis', async (orig) => {
  const m = await orig<typeof import('../../src/renderer/features/import/analysis')>()
  return {
    ...m,
    analyzeFile: async (...args: Parameters<typeof m.analyzeFile>) => {
      const r = await m.analyzeFile(...args)
      return r.analysis.kind === 'plan' ? { ...r, analysis: { ...r.analysis, file: structuredClone(r.analysis.file) } } : r
    }
  }
})

const data = await import('../../src/renderer/store/data')
const ui = await import('../../src/renderer/store/ui')
const state = await import('../../src/renderer/features/import/state')
const screen = await import('../../src/renderer/features/import/screen')
const { recognizeImage } = await import('../../src/renderer/lib/ocr/recognize')

const AT = '2026-12-01T00:00:00.000Z'
const row = (date: string | null, name: string, amount: number | null, more: Partial<ScreenRow> = {}): ScreenRow => ({ date, time: null, name, amount, category: '', cancelled: false, doubt: null, text: `${name} ${amount ?? ''}`, ...more })
/** As the phone's list of XTB shows it (`xtb-ciemny.png`): two crossed out, an inflow. */
const XTB_READ: ScreenRead = {
  source: 'xtb',
  rows: [
    row('2026-11-20', 'Kawiarnia Ziarno', -2499, { time: '14:03' }),
    row('2026-11-20', 'Bilet Qwz', -440, { time: '08:15', cancelled: true }),
    row('2026-11-19', 'Firma Qwerty Xyz', -1230, { time: '18:40' }),
    row('2026-11-19', 'Wpłata od Jana', 15000, { time: '09:05' })
  ]
}
const PNG = () => new Blob([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], { type: 'image/png' })
const RULE_ID = '01KZ4R00000000000000000001'

let folder = 0
function open(opts: { platform?: string | null; rules?: boolean } = {}): string {
  const fi: SettingsFile = createDefaultSettings('2026-01-01T00:00:00.000Z')
  const category = fi.settings.categories.find((c) => !c.archived && c.parentId)!.id
  const rules = opts.rules ? [importRuleSchema.parse({ id: RULE_ID, mode: 'keyword', match: 'kawiarnia', label: 'Kawiarnia', direction: 'out', kind: 'expense', categoryId: category, learned: false, updatedAt: AT })] : []
  const records = Object.fromEntries(COLLECTIONS.map((c) => [c, []])) as unknown as Snapshot['records']
  const status: FolderStatus = { dataDir: `/dane-zrzut-tel-${++folder}`, available: true, readOnly: false, readOnlyReason: null, folderSchemaVersion: 1, appSchemaVersion: 1, otherMachines: [], migratedFrom: null, backupPath: null }
  data.applySnapshot({ fi: { ...fi, settings: { ...fi.settings, import: { ...fi.settings.import, rules } } }, records, problems: [], conflicts: [], status, loadMs: 0 })
  const platform = opts.platform === undefined ? 'ios' : opts.platform
  data.useData.setState({ appInfo: platform == null ? null : ({ version: '1.26.0', machineName: platform === 'ios' ? 'iPhone' : 'DOM-PC', platform, userDataDir: '', freeze: { afterOpenMs: 0, quietMs: 0 } } satisfies AppInfo) })
  return category
}
const sess = () => screen.useScreen.getState().session
const review = () => {
  const x = sess()
  if (x.phase !== 'review') throw new Error(`phase ${x.phase}`)
  return x
}
const operations = () => data.listOf(data.useData.getState().records.transactions)
const batches = () => data.listOf(data.useData.getState().records.imports)
const settings = () => data.useData.getState().fi!.settings
const toasts = () => ui.useUi.getState().toasts
/** The rows read, planned against the budget – the phone's summary before „Dodaj”. */
async function readAndPlan(): Promise<void> {
  await screen.openScreenshot('IMG_0001.PNG', PNG())
  expect(await screen.planScreen()).toBe(true)
}
const preview = () => {
  const s = state.useImport.getState()
  return screen.screenPreview(review(), s.plan, s.choices)!
}

beforeEach(() => {
  vi.clearAllMocks()
  screen.discardScreen()
  screen.closeScreenAdded()
  state.closeImport()
  ui.useUi.setState({ toasts: [] })
  read.result = XTB_READ
  vi.mocked(recognizeImage).mockImplementation(async () => ({ lines: [], strokes: [], width: 100, height: 100, scale: 1 }))
})

describe('Z4 – kopia zapasowa przed importem według platformy', () => {
  it('telefon rozpoznaje się po platformie okna (ios); komputer i okno przed startem – nie', () => {
    open({ platform: 'ios' })
    expect(state.importOnPhone()).toBe(true)
    open({ platform: 'win32' })
    expect(state.importOnPhone()).toBe(false)
    open({ platform: null })
    expect(state.importOnPhone()).toBe(false)
  })

  it('komputer: kopia przed importem jak zawsze (importBackup raz, ścieżka w podsumowaniu)', async () => {
    open({ platform: 'win32' })
    await screen.openScreenshot('xtb.png', PNG())
    expect(await screen.screenToImport()).toBe(true)
    await state.runImport()
    expect(api.importBackup).toHaveBeenCalledTimes(1)
    expect(state.useImport.getState().done).toMatchObject({ backup: 'C:\\dane\\backups\\pre-import\\2026-12-11.zip', counts: { created: 3 } })
  })

  it('telefon: „Dodaj” zapisuje bez kopii zapasowej (importBackup na telefonie nie istnieje), z paczką do „Cofnij”', async () => {
    open()
    await readAndPlan()
    const added = await screen.addScreen()
    expect(api.importBackup).not.toHaveBeenCalled()
    expect(added).toMatchObject({ created: 3, accountId: XTB_WALLET_ACCOUNT_ID })
    expect(operations()).toHaveLength(3)
    expect(batches()).toHaveLength(1)
    expect(batches()[0]!.created.sort()).toEqual(operations().map((t) => t.id).sort())
    expect(added!.batchId).toBe(batches()[0]!.id)
    // The list closed, what was added said with its account (and kept on the screen).
    expect(sess().phase).toBe('idle')
    expect(screen.useScreen.getState().added).toEqual(added)
  })
})

describe('Z4 – podsumowanie przed zapisem', () => {
  it('lista zaplanowana: nowe i już w budżecie przy wierszach, „Dodaj N” = nowe; przekreślone niebrane nie wchodzą do planu', async () => {
    open()
    await readAndPlan()
    const p = preview()
    expect(p).toMatchObject({ created: 3, known: 0, merged: 0 })
    const fate = Object.fromEntries(review().rows.map((r) => [r.name, p.fate[r.id] ?? null]))
    expect(fate).toEqual({ 'Kawiarnia Ziarno': 'new', 'Bilet Qwz': null, 'Firma Qwerty Xyz': 'new', 'Wpłata od Jana': 'new' })
    expect(state.useImport.getState().file).toMatchObject({ format: 'zrzut' })
    expect(state.useImport.getState().file!.rows.map((r) => r.counterparty)).toEqual(['Kawiarnia Ziarno', 'Firma Qwerty Xyz', 'Wpłata od Jana'])
  })

  it('lista zmieniona po podsumowaniu (wiersz, konto): podsumowanie nieaktualne, „Dodaj” nic nie zapisuje do nowego planu', async () => {
    open()
    await readAndPlan()
    expect(screen.screenPlanned()).toBe(true)
    screen.editScreenRow(review().rows[0]!.id, { take: false })
    expect(screen.screenPlanned()).toBe(false)
    expect(await screen.addScreen()).toBeNull()
    expect(api.saveRecords).not.toHaveBeenCalled()
    expect(operations()).toHaveLength(0)
    // Planned again: two now.
    expect(await screen.planScreen()).toBe(true)
    expect(preview().created).toBe(2)
  })

  it('wiersz bez daty albo kwoty wzięty – planu nie ma (lista do poprawienia), nic nie zapisuje', async () => {
    open()
    read.result = { source: 'xtb', rows: [row('2026-11-20', 'Kawiarnia Ziarno', -2499), row(null, 'Bez daty', -100)] }
    await screen.openScreenshot('x.png', PNG())
    screen.editScreenRow(review().rows[1]!.id, { take: true })
    expect(await screen.planScreen()).toBe(false)
    expect(screen.screenPlanned()).toBe(false)
    expect(await screen.addScreen()).toBeNull()
    expect(operations()).toHaveLength(0)
  })
})

describe('Z4 – decyzje domyślne telefonu (jak „Importuj” bez decyzji na komputerze)', () => {
  it('propozycja reguły użytkownika przyjęta (kategoria reguły); wiersz bez reguły – bez kategorii (do Powiadomień); żadna reguła się nie uczy', async () => {
    const category = open({ rules: true })
    const rulesBefore = settings().import.rules
    await readAndPlan()
    expect(preview().uncategorized).toBe(1)
    const added = await screen.addScreen()
    const by = Object.fromEntries(operations().map((t) => [t.counterparty, t]))
    expect(by['Kawiarnia Ziarno']).toMatchObject({ kind: 'expense', categoryId: category, amount: -2499, accountId: XTB_WALLET_ACCOUNT_ID })
    expect(by['Firma Qwerty Xyz']).toMatchObject({ kind: 'expense', categoryId: null, amount: -1230 })
    expect(by['Wpłata od Jana']).toMatchObject({ kind: 'income', amount: 15000 })
    // One expense without a category – where to describe it said after the write.
    expect(added).toMatchObject({ created: 3, uncategorized: 1 })
    // No rule learned from the defaults (a computer learns only from the user's decisions).
    expect(settings().import.rules).toEqual(rulesBefore)
    // A screenshot covers no days: the account's last import and period untouched (T798).
    expect(settings().import.lastImport[XTB_WALLET_ACCOUNT_ID]).toBeUndefined()
  })

  it('komunikat po zapisie: „Dodano N operacji z konta X” z „Cofnij”, które cofa całą paczkę', async () => {
    open()
    await readAndPlan()
    await screen.addScreen()
    const t = toasts().find((x) => x.text.startsWith('Dodano'))!
    expect(t).toMatchObject({ kind: 'success', text: 'Dodano 3 operacje z konta Portfel XTB.', action: { label: 'Cofnij' } })
    // No computer's „Zaimportowano: …” beside it.
    expect(toasts().filter((x) => x.text.startsWith('Zaimportowano'))).toEqual([])
    t.action!.run()
    await vi.waitFor(() => expect(operations()).toHaveLength(0))
    expect(batches()[0]!.undoneAt).toBeTruthy()
  })
})

describe('Z4 – nic nowego i strażniki', () => {
  it('ten sam zrzut drugi raz: zero nowych, wszystkie „już w budżecie” – „Dodaj” nic nie zapisuje (bez kopii, bez ustawień, bez paczki)', async () => {
    open()
    await readAndPlan()
    await screen.addScreen()
    vi.clearAllMocks()
    await readAndPlan()
    const p = preview()
    expect(p).toMatchObject({ created: 0, known: 3 })
    expect(Object.values(p.fate)).toEqual(['known', 'known', 'known'])
    expect(await screen.addScreen()).toBeNull()
    expect(api.saveRecords).not.toHaveBeenCalled()
    expect(api.saveRecord).not.toHaveBeenCalled()
    expect(api.saveSettings).not.toHaveBeenCalled()
    expect(api.importBackup).not.toHaveBeenCalled()
    expect(operations()).toHaveLength(3)
    expect(batches()).toHaveLength(1)
    // The list stays for the user to close (nothing happened to it).
    expect(sess().phase).toBe('review')
  })

  it('dane zmienione między podsumowaniem a zapisem: nic nie zapisane, powód po telefonowemu (bez „kliknij”), nowe podsumowanie widać', async () => {
    open()
    await readAndPlan()
    // A typed entry of the same day and amount arrives (another device): the row becomes the entry's.
    const typed = transactionSchema.parse({ schemaVersion: SCHEMA_VERSION, id: '01KZ4TYPED0000000000000001', createdAt: AT, updatedAt: AT, date: '2026-11-19', accountId: XTB_WALLET_ACCOUNT_ID, kind: 'expense', amount: -1230, categoryId: null, counterparty: 'Firma Qwerty Xyz', title: '' })
    data.useData.setState((s) => ({ records: { ...s.records, transactions: { ...s.records.transactions, [typed.id]: { record: typed, relPath: 'x.json', readOnly: false } } } }))
    expect(await screen.addScreen()).toBeNull()
    expect(operations()).toHaveLength(1)
    const error = toasts().find((x) => x.kind === 'error')!.text
    expect(error).toContain('dotknij „Dodaj” jeszcze raz')
    expect(error).not.toMatch(/kliknij|Importuj/)
    // Replanned by the import: the typed entry is in the budget already.
    expect(preview()).toMatchObject({ created: 2, merged: 1 })
    expect(Object.values(preview().fate).filter((f) => f === 'merged')).toHaveLength(1)
  })

  it('zrzut wygląda na już dodany pod innymi nazwami: pytanie zamiast zapisu, „Dodaj mimo to” zapisuje', async () => {
    open()
    read.result = { source: 'xtb', rows: [row('2026-11-20', 'Kawiarnia Ziarno', -2499)] }
    await readAndPlan()
    await screen.addScreen()
    // The same day and amount read under a wholly other name: no known row, but it looks imported (I1-3).
    read.result = { source: 'xtb', rows: [row('2026-11-20', 'Hhhh Zzzz', -2499)] }
    await readAndPlan()
    expect(preview().created).toBe(1)
    expect(await screen.addScreen()).toBeNull()
    expect(state.useImport.getState().reimportAsk).toMatchObject({ doubt: { suspect: 1, total: 1 } })
    expect(operations()).toHaveLength(1)
    expect(await screen.addScreen({ anyway: true })).toMatchObject({ created: 1 })
    expect(operations()).toHaveLength(2)
  })

  it('folder tylko do odczytu: nic nie zapisane, powód w dymku, lista zostaje', async () => {
    open()
    await readAndPlan()
    data.useData.setState((s) => ({ status: { ...s.status!, readOnly: true, readOnlyReason: 'brak prawa zapisu' } }))
    expect(await screen.addScreen()).toBeNull()
    expect(operations()).toHaveLength(0)
    expect(toasts().map((x) => x.text)).toContain('Folder jest tylko do odczytu (brak prawa zapisu) – import niemożliwy.')
    expect(sess().phase).toBe('review')
  })
})
