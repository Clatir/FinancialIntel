/**
 * Fixes after the review R1 of 1.26.0 (import from a screenshot, D118) – the store's part: a row maybe in the budget
 * already in the computer's preview and on the phone (T810), a dropped file that cannot be read (T815), the phone's
 * addition when the folder refuses a part of it (T812), the import's log (T813), a row of 0 zł (T814). After the review
 * R2: the phone's „To inna operacja – dodaj” kept by the list's row, its plans again without „Cofnij” of a session (T819);
 * a ticked row joining its typed entry in the preview (T818); the uncategorized ones of an addition without its batch.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AppInfo, FolderStatus, Snapshot } from '@shared/api'
import { createDefaultSettings } from '@shared/defaults'
import { COLLECTIONS } from '@shared/paths'
import { screenFile } from '@shared/import/screen/file'
import type { ScreenRead, ScreenRow } from '@shared/import/screen/types'
import { isUncategorized } from '@shared/operationsView'
import { SCHEMA_VERSION, XTB_WALLET_ACCOUNT_ID, transactionSchema, type SettingsFile } from '@shared/schema'

const resolvedSaveRecords = async (_c: string, records: Array<{ id: string }>) => records.map((record) => ({ id: record.id, entry: { record, relPath: `${record.id}.json`, readOnly: false } }))
const api = {
  saveRecord: vi.fn(async (_c: string, record: { id: string }) => ({ record, relPath: `${record.id}.json`, readOnly: false })),
  saveRecords: vi.fn(resolvedSaveRecords),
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

const data = await import('../../src/renderer/store/data')
const ui = await import('../../src/renderer/store/ui')
const state = await import('../../src/renderer/features/import/state')
const screen = await import('../../src/renderer/features/import/screen')
const { previewCounts } = await import('../../src/renderer/features/import/counts')
const { undoImport } = await import('../../src/renderer/features/import/batches')
const { recognizeImage } = await import('../../src/renderer/lib/ocr/recognize')

const row = (date: string | null, name: string, amount: number | null, more: Partial<ScreenRow> = {}): ScreenRow => ({ date, time: null, name, amount, category: '', cancelled: false, doubt: null, text: `${name} ${amount ?? ''}`, ...more })
const PNG = () => new Blob([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], { type: 'image/png' })
// The review's ticket (R1 1): the first screenshot shows it on its earliest day, the second on its latest.
const SHOT_1: ScreenRow[] = [row('2026-12-07', 'Sklep Ola', -2499), row('2026-12-06', 'Kawiarnia Mokka', -1250), row('2026-12-05', 'Bilet ZTM', -440)]
const SHOT_2: ScreenRow[] = [row('2026-12-05', 'Bilet ZTM', -440), row('2026-12-04', 'Apteka Pod Lipą', -1999), row('2026-12-03', 'Kiosk Ruch', -500)]

let folder = 0
function open(platform: 'ios' | 'win32' = 'ios'): void {
  const fi: SettingsFile = createDefaultSettings('2026-01-01T00:00:00.000Z')
  const records = Object.fromEntries(COLLECTIONS.map((c) => [c, []])) as unknown as Snapshot['records']
  const status: FolderStatus = { dataDir: `/dane-zrzut-r1-${++folder}`, available: true, readOnly: false, readOnlyReason: null, folderSchemaVersion: 1, appSchemaVersion: 1, otherMachines: [], migratedFrom: null, backupPath: null }
  data.applySnapshot({ fi, records, problems: [], conflicts: [], status, loadMs: 0 })
  data.useData.setState({ appInfo: { version: '1.26.0', machineName: platform === 'ios' ? 'iPhone' : 'DOM-PC', platform, userDataDir: '', freeze: { afterOpenMs: 0, quietMs: 0 } } satisfies AppInfo })
}
const sess = () => screen.useScreen.getState().session
const review = () => {
  const x = sess()
  if (x.phase !== 'review') throw new Error(`phase ${x.phase}`)
  return x
}
const imp = () => state.useImport.getState()
const operations = () => data.listOf(data.useData.getState().records.transactions)
const batches = () => data.listOf(data.useData.getState().records.imports)
const settings = () => data.useData.getState().fi!.settings
const toasts = () => ui.useUi.getState().toasts
const preview = () => screen.screenPreview(review(), imp().plan, imp().choices)!
const fateOf = (name: string) => preview().fate[review().rows.find((r) => r.name === name)!.id]
async function readAndPlan(rows: ScreenRow[]): Promise<void> {
  read.result = { source: 'xtb', rows } satisfies ScreenRead
  await screen.openScreenshot('IMG_0001.PNG', PNG())
  expect(await screen.planScreen()).toBe(true)
}
async function until(ready: () => boolean): Promise<void> {
  for (let i = 0; i < 200 && !ready(); i++) await new Promise((r) => setTimeout(r, 0))
  expect(ready()).toBe(true)
}

beforeEach(() => {
  vi.clearAllMocks()
  api.saveRecords.mockImplementation(resolvedSaveRecords)
  screen.discardScreen()
  screen.closeScreenAdded()
  state.closeImport()
  ui.useUi.setState({ toasts: [] })
  vi.mocked(recognizeImage).mockImplementation(async () => ({ lines: [], strokes: [], width: 100, height: 100, scale: 1 }))
})

describe('R1 1 (T810): „może już jest w budżecie” – podgląd komputera i telefon', () => {
  it('komputer: wiersz niepewny liczony osobno („do sprawdzenia”), nie jako nowy; zaznaczony wchodzi jako nowa operacja z własnym kluczem', async () => {
    open('win32')
    await state.loadScreenFile('zrzut-1.png', screenFile(SHOT_1), XTB_WALLET_ACCOUNT_ID)
    await state.runImport()
    expect(operations()).toHaveLength(3)
    await state.loadScreenFile('zrzut-2.png', screenFile(SHOT_2), XTB_WALLET_ACCOUNT_ID)
    expect(imp().plan!.rows.map((p) => p.status)).toEqual(['maybe', 'new', 'new'])
    expect(previewCounts(imp().plan!, imp().choices)).toMatchObject({ created: 2, maybe: 1, known: 0, nothing: false })
    const key = imp().plan!.rows[0]!.key
    state.setRestoreDeleted(key, true)
    expect(previewCounts(imp().plan!, imp().choices)).toMatchObject({ created: 3, maybe: 0 })
    await state.runImport()
    expect(imp().done!.counts.created).toBe(3)
    const tickets = operations().filter((t) => t.counterparty === 'Bilet ZTM')
    expect(tickets).toHaveLength(2)
    expect(new Set(tickets.map((t) => t.bank!.key)).size).toBe(2)
    expect(tickets.map((t) => t.bank!.key)).toContain(key)
  })

  it('telefon: „Może już jest w budżecie” – nie dodana, chyba że zaznaczysz „To inna operacja – dodaj” (zostaje po zmianie listy)', async () => {
    open('ios')
    await readAndPlan(SHOT_1)
    await screen.addScreen()
    expect(operations()).toHaveLength(3)
    await readAndPlan(SHOT_2)
    expect(preview()).toMatchObject({ created: 2, known: 0, maybe: 1 })
    expect(fateOf('Bilet ZTM')).toBe('maybe')
    const ticketRow = review().rows.find((r) => r.name === 'Bilet ZTM')!.id
    const key = preview().maybeKey[ticketRow]!
    expect(key).toBe(imp().plan!.rows[0]!.key)
    screen.setScreenMaybe(ticketRow, true)
    expect(imp().choices.restoreDeleted).toEqual({ [key]: true })
    expect(fateOf('Bilet ZTM')).toBe('maybeAdded')
    expect(preview()).toMatchObject({ created: 3, maybe: 0 })
    // Another row left out: the list planned again – the ticket still added.
    screen.editScreenRow(review().rows.find((r) => r.name === 'Kiosk Ruch')!.id, { take: false })
    expect(await screen.planScreen()).toBe(true)
    expect(fateOf('Bilet ZTM')).toBe('maybeAdded')
    expect(preview()).toMatchObject({ created: 2, maybe: 0 })
    expect(await screen.addScreen()).toMatchObject({ created: 2 })
    expect(operations().filter((t) => t.counterparty === 'Bilet ZTM')).toHaveLength(2)
    expect(operations().map((t) => t.counterparty)).not.toContain('Kiosk Ruch')
  })

  it('telefon: niezaznaczony wiersz niepewny – „Dodaj” dodaje tylko nowe; sam niepewny – nic do dodania', async () => {
    open('ios')
    await readAndPlan(SHOT_1)
    await screen.addScreen()
    await readAndPlan(SHOT_2)
    expect(await screen.addScreen()).toMatchObject({ created: 2 })
    expect(operations().filter((t) => t.counterparty === 'Bilet ZTM')).toHaveLength(1)
    await readAndPlan([SHOT_2[0]!, row('2026-12-03', 'Kiosk Ruch', -500)])
    expect(preview()).toMatchObject({ created: 0, maybe: 1, known: 1 })
    expect(await screen.addScreen()).toBeNull()
  })
})

describe('R1 3 (T815): upuszczony folder albo plik, którego nie ma – komunikat zamiast ciszy', () => {
  it('pliku nie da się odczytać: nie obraz, droga pliku z banku mówi „Nie udało się odczytać pliku…”', async () => {
    open('win32')
    const gone = new Error('A requested file or directory could not be found at the time an operation was processed.')
    const folderFile = { name: 'Pobrane', size: 0, type: '', slice: () => ({ arrayBuffer: () => Promise.reject(gone) }), arrayBuffer: () => Promise.reject(gone) } as unknown as File
    expect(await screen.isImageFile(folderFile)).toBe(false)
    await expect(screen.openDroppedFile(folderFile)).resolves.toBeUndefined()
    expect(imp().error).toContain('Nie udało się odczytać pliku „Pobrane”')
    expect(toasts().some((t) => t.kind === 'error' && t.text.startsWith('Nie udało się odczytać pliku „Pobrane”'))).toBe(true)
    expect(sess().phase).toBe('idle')
  })

  it('obraz upuszczony – rozpoznanie i lista do sprawdzenia, jak dotąd', async () => {
    open('win32')
    read.result = { source: 'xtb', rows: SHOT_1 } satisfies ScreenRead
    await screen.openDroppedFile(new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a])], 'zrzut', { type: '' }))
    expect(review().rows).toHaveLength(3)
  })
})

describe('R1 5 (T812): telefon – folder odmawia części zapisu po operacjach', () => {
  it('paczka „Cofnij” nieprzyjęta: operacje są, notka „Dodano …” z informacją o niepełnym zapisie, lista zamknięta; komputer – ten sam wynik i komunikat', async () => {
    open('ios')
    await readAndPlan(SHOT_1)
    let releaseSave: (() => void) | null = null
    api.saveRecords.mockImplementationOnce((c: string, records: Array<{ id: string }>) => new Promise((r) => (releaseSave = () => void resolvedSaveRecords(c, records).then(r))))
    const run = screen.addScreen()
    await until(() => !!releaseSave)
    data.useData.setState((st) => ({ status: { ...st.status!, readOnly: true, readOnlyReason: 'folder niedostępny' } }))
    releaseSave!()
    const added = await run
    expect(operations()).toHaveLength(3)
    expect(batches()).toHaveLength(0)
    // Its expenses without a category counted of the operations made (no batch to read them from – review R2 8).
    expect(added).toMatchObject({ created: 3, batchId: null, partial: 'paczki „Cofnij import”', uncategorized: operations().filter(isUncategorized).length })
    expect(added!.uncategorized).toBeGreaterThan(0)
    expect(screen.useScreen.getState().added).toEqual(added)
    expect(sess().phase).toBe('idle')
    expect(toasts().map((t) => `${t.kind}: ${t.text}`)).toContain('error: Import niepełny: folder przestał przyjmować zmiany w trakcie – operacje z pliku są zaimportowane, ale nie zapisano paczki „Cofnij import”.')
    // The import's own result says it as well (the computer reads `done` as before).
    expect(imp().done).toMatchObject({ batchId: null, partial: 'paczki „Cofnij import”' })
  })
})

describe('R1 7 (T813): import zrzutu nie dopisuje wpisu do dziennika importów', () => {
  it('zrzut: dziennik bez zmian – po imporcie, po „Cofnij import” i po „Cofnij” cofnięcia; plik z banku dalej się wpisuje', async () => {
    open('win32')
    const log = () => settings().import.log
    await state.loadScreenFile('zrzut-1.png', screenFile(SHOT_1), XTB_WALLET_ACCOUNT_ID)
    await state.runImport()
    expect(operations()).toHaveLength(3)
    expect(log()).toEqual({})
    const batchId = imp().done!.batchId!
    await undoImport(batchId)
    await vi.waitFor(() => expect(operations()).toHaveLength(0))
    expect(log()).toEqual({})
    toasts().find((t) => t.text.startsWith('Import cofnięty'))!.action!.run()
    await vi.waitFor(() => expect(operations()).toHaveLength(3))
    expect(log()).toEqual({})
  })
})

describe('R1 9 (T814): wiersz 0,00 zł domyślnie niebrany', () => {
  it('kwota 0 – jak brak kwoty: „bierz” odznaczone, zaznaczony – brak kwoty do uzupełnienia', async () => {
    open('win32')
    read.result = { source: 'xtb', rows: [row('2026-12-05', 'Zero', 0), row('2026-12-05', 'Bilet ZTM', -440)] } satisfies ScreenRead
    await screen.openScreenshot('x.png', PNG())
    expect(review().rows.map((r) => [r.name, r.take])).toEqual([
      ['Zero', false],
      ['Bilet ZTM', true]
    ])
    expect(screen.screenProblems(review().rows)).toEqual([])
    screen.editScreenRow(review().rows[0]!.id, { take: true })
    expect(screen.screenProblems(review().rows)).toEqual([{ id: review().rows[0]!.id, field: 'amount' }])
  })
})

const rowId = (name: string, nth = 0) => review().rows.filter((r) => r.name === name)[nth]!.id

describe('R2 2 (T819): telefon – „To inna operacja – dodaj” przy wierszu listy, plany od nowa bez „Cofnij” sesji', () => {
  it('zaznaczenie zostaje po zmianie listy; kolejny plan bez „Otwarto … nie zostały zaimportowane”, „Odrzuć” bez „Zamknięto … bez importu”', async () => {
    open('ios')
    await readAndPlan(SHOT_1)
    await screen.addScreen()
    await readAndPlan(SHOT_2)
    expect(fateOf('Bilet ZTM')).toBe('maybe')
    screen.setScreenMaybe(rowId('Bilet ZTM'), true)
    expect(fateOf('Bilet ZTM')).toBe('maybeAdded')
    expect(preview()).toMatchObject({ created: 3, maybe: 0 })
    ui.useUi.setState({ toasts: [] })
    screen.editScreenRow(rowId('Kiosk Ruch'), { take: false })
    expect(await screen.planScreen()).toBe(true)
    expect(fateOf('Bilet ZTM')).toBe('maybeAdded')
    screen.editScreenRow(rowId('Kiosk Ruch'), { take: true })
    expect(await screen.planScreen()).toBe(true)
    expect(fateOf('Bilet ZTM')).toBe('maybeAdded')
    // No „Cofnij” bringing back a session of a list that is gone (N12 is of a file's decisions, not the list's plans).
    expect(toasts().map((t) => t.text)).toEqual([])
    // Unticked: left out again.
    screen.setScreenMaybe(rowId('Bilet ZTM'), false)
    expect(fateOf('Bilet ZTM')).toBe('maybe')
    screen.setScreenMaybe(rowId('Bilet ZTM'), true)
    // „Odrzuć”: the list and its import's session gone, nothing to bring back.
    screen.discardScreenImport()
    expect(sess().phase).toBe('idle')
    expect([imp().file, imp().plan]).toEqual([null, null])
    expect(toasts().map((t) => t.text)).toEqual([])
    expect(operations()).toHaveLength(3)
  })

  it('plan od nowa po zmianie danych (synchronizacja) nakłada zaznaczenie na nowy plan', async () => {
    open('ios')
    await readAndPlan(SHOT_1)
    await screen.addScreen()
    await readAndPlan(SHOT_2)
    screen.setScreenMaybe(rowId('Bilet ZTM'), true)
    const key = imp().plan!.rows[0]!.key
    // Another operation of the same row's identity comes from elsewhere: the free key of the ticket moves on.
    const other = transactionSchema.parse({
      schemaVersion: SCHEMA_VERSION,
      id: '01K7ZZZZZZZZZZZZZZZZZZZZZ1',
      createdAt: '2026-12-11T12:00:00.000Z',
      updatedAt: '2026-12-11T12:00:00.000Z',
      date: '2026-12-05',
      accountId: XTB_WALLET_ACCOUNT_ID,
      amount: -440,
      counterparty: 'Bilet ZTM',
      bank: { key, description: 'Bilet ZTM', counterparty: 'Bilet ZTM', importedAt: '2026-12-11T12:00:00.000Z' }
    })
    data.useData.setState((st) => ({ records: { ...st.records, transactions: { ...st.records.transactions, [other.id]: { record: other, relPath: `${other.id}.json`, readOnly: false } } } }))
    state.replanIfChanged(state.planInputsNow())
    const now = imp().plan!.rows[0]!
    expect(now.status).toBe('maybe')
    expect(now.key).not.toBe(key)
    expect(imp().choices.restoreDeleted).toEqual({ [now.key]: true })
    expect(fateOf('Bilet ZTM')).toBe('maybeAdded')
  })
})

describe('R2 4 (T819): trzy identyczne bilety – zaznaczenie należy do swojego wiersza listy', () => {
  it('„To inna operacja” przy drugim bilecie; odznaczony pierwszy – zaznaczenie zostaje przy drugim, trzeci dalej „może”', async () => {
    open('ios')
    const ticket = () => row('2026-12-05', 'Bilet ZTM', -440)
    await readAndPlan([row('2026-12-07', 'Sklep Ola', -2499), row('2026-12-06', 'Kawiarnia Mokka', -1250), ticket(), ticket(), ticket()])
    await screen.addScreen()
    expect(operations()).toHaveLength(5)
    await readAndPlan([ticket(), ticket(), ticket(), row('2026-12-04', 'Apteka Pod Lipą', -1999), row('2026-12-03', 'Kiosk Ruch', -500)])
    const tickets = [0, 1, 2].map((n) => rowId('Bilet ZTM', n))
    expect(tickets.map((id) => preview().fate[id])).toEqual(['maybe', 'maybe', 'maybe'])
    screen.setScreenMaybe(tickets[1]!, true)
    expect(tickets.map((id) => preview().fate[id])).toEqual(['maybe', 'maybeAdded', 'maybe'])
    screen.editScreenRow(tickets[0]!, { take: false })
    expect(await screen.planScreen()).toBe(true)
    expect(tickets.slice(1).map((id) => preview().fate[id])).toEqual(['maybeAdded', 'maybe'])
    expect(await screen.addScreen()).toMatchObject({ created: 3 })
    expect(operations().filter((t) => t.counterparty === 'Bilet ZTM')).toHaveLength(4)
  })
})

describe('R2 3 (T818): zaznaczony wiersz „może” z wpisem ręcznym – w podglądzie połączony, nie nowy', () => {
  const typed = (date: string) =>
    transactionSchema.parse({ schemaVersion: SCHEMA_VERSION, id: '01K7YYYYYYYYYYYYYYYYYYYYY1', createdAt: `${date}T20:00:00.000Z`, updatedAt: `${date}T20:00:00.000Z`, date, time: '19:00', accountId: XTB_WALLET_ACCOUNT_ID, amount: -440, counterparty: 'Bilet ZTM' })
  const addTyped = () => {
    const t = typed('2026-12-05')
    data.useData.setState((st) => ({ records: { ...st.records, transactions: { ...st.records.transactions, [t.id]: { record: t, relPath: `${t.id}.json`, readOnly: false } } } }))
    return t
  }

  it('komputer: „Może już są w budżecie” zaznaczony – połączone z wpisem 1, nowe 2; import łączy', async () => {
    open('win32')
    await state.loadScreenFile('zrzut-1.png', screenFile(SHOT_1), XTB_WALLET_ACCOUNT_ID)
    await state.runImport()
    const own = addTyped()
    await state.loadScreenFile('zrzut-2.png', screenFile(SHOT_2), XTB_WALLET_ACCOUNT_ID)
    expect(imp().plan!.rows.map((p) => p.status)).toEqual(['maybe', 'new', 'new'])
    state.setRestoreDeleted(imp().plan!.rows[0]!.key, true)
    expect(previewCounts(imp().plan!, imp().choices)).toMatchObject({ created: 2, merged: 1, maybe: 0 })
    await state.runImport()
    expect(imp().done!.counts).toMatchObject({ created: 2, merged: 1 })
    expect(operations().filter((t) => t.counterparty === 'Bilet ZTM')).toHaveLength(2)
    expect(data.useData.getState().records.transactions[own.id]!.record.bank?.key).toBeTruthy()
  })

  it('telefon: „To inna operacja” – „połączy się z wpisem ręcznym”, podsumowanie liczy go jako już w budżecie', async () => {
    open('ios')
    await readAndPlan(SHOT_1)
    await screen.addScreen()
    addTyped()
    await readAndPlan(SHOT_2)
    screen.setScreenMaybe(rowId('Bilet ZTM'), true)
    expect(fateOf('Bilet ZTM')).toBe('maybeMerged')
    expect(preview()).toMatchObject({ created: 2, merged: 1, maybe: 0 })
    expect(await screen.addScreen()).toMatchObject({ created: 2 })
    expect(operations().filter((t) => t.counterparty === 'Bilet ZTM')).toHaveLength(2)
  })
  it('R3: telefon – sam wiersz „To inna operacja” z wpisem ręcznym: „Dodaj 1” łączy (nie „nie ma czego dodać”)', async () => {
    open('ios')
    await readAndPlan(SHOT_1)
    await screen.addScreen()
    const own = addTyped()
    await readAndPlan(SHOT_2)
    for (const r of review().rows) if (r.name !== 'Bilet ZTM') screen.editScreenRow(r.id, { take: false })
    expect(await screen.planScreen()).toBe(true)
    screen.setScreenMaybe(rowId('Bilet ZTM'), true)
    expect(preview()).toMatchObject({ created: 0, joined: 1 })
    expect(await screen.addScreen()).not.toBeNull()
    expect(data.useData.getState().records.transactions[own.id]!.record.bank?.key).toBeTruthy()
    expect(operations().filter((t) => t.counterparty === 'Bilet ZTM')).toHaveLength(2)
  })
})
