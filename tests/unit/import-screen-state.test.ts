/**
 * Import from a screenshot on the computer (D118, 1.26.0, T797–T799): the review list's store (`features/import/screen.ts`) –
 * the image recognized, its rows to check (`take` by default, the account by the service), the edit of a row, the file
 * of the rows taken handed to the import's session (`loadScreenFile`) and the import itself, which never moves
 * the account's „ostatni import” or the days it covers (a screenshot shows a few operations, not a period).
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { FolderStatus, Snapshot } from '@shared/api'
import { createDefaultSettings } from '@shared/defaults'
import { COLLECTIONS } from '@shared/paths'
import { MBANK_ACCOUNT_ID, XTB_WALLET_ACCOUNT_ID, type SettingsFile } from '@shared/schema'
import type { ScreenRead, ScreenRow } from '@shared/import/screen/types'
import { listaCsv } from '../e2e/mbank-csv'

const api = {
  saveRecord: vi.fn(async (_c: string, record: { id: string }) => ({ record, relPath: `${record.id}.json`, readOnly: false })),
  saveRecords: vi.fn(async (_c: string, records: Array<{ id: string }>) => records.map((record) => ({ id: record.id, entry: { record, relPath: `${record.id}.json`, readOnly: false } }))),
  saveSettings: vi.fn(async (f: SettingsFile) => f),
  deleteRecord: vi.fn(async () => undefined),
  deleteRecords: vi.fn(async (_c: string, ids: readonly string[]) => ids.map((id) => ({ id }))),
  historyKeep: vi.fn(async () => undefined),
  historyDeleted: vi.fn(async (): Promise<unknown[]> => []),
  importBackup: vi.fn(async () => 'C:\\dane\\backups\\pre-import\\2026-12-11.zip'),
  folderShown: vi.fn(async () => undefined)
}
vi.stubGlobal('window', { fi: api })

// The recognition (Tesseract) and the reading of its words are not the store's: made up here.
const read = vi.hoisted(() => ({ result: null as unknown, today: '' }))
vi.mock('../../src/renderer/lib/ocr/recognize', () => ({ recognizeImage: vi.fn() }))
vi.mock('@shared/import/screen/layout', async (orig) => ({
  ...(await orig<typeof import('@shared/import/screen/layout')>()),
  readScreen: (_lines: unknown, _strokes: unknown, today: string) => {
    read.today = today
    return read.result
  }
}))

const data = await import('../../src/renderer/store/data')
const ui = await import('../../src/renderer/store/ui')
const state = await import('../../src/renderer/features/import/state')
const screen = await import('../../src/renderer/features/import/screen')
const { recognizeImage } = await import('../../src/renderer/lib/ocr/recognize')
const { warsawNow } = await import('@shared/calc/dates')

const row = (date: string | null, name: string, amount: number | null, more: Partial<ScreenRow> = {}): ScreenRow => ({ date, time: null, name, amount, category: '', cancelled: false, doubt: null, text: `${name} ${amount ?? ''}`, ...more })
const XTB_READ: ScreenRead = {
  source: 'xtb',
  rows: [
    row('2026-12-10', 'Księgarnia Słowo', -5990, { time: '11:20' }),
    row('2026-12-10', 'Serwis Muzyczny', -2499, { time: '14:03', cancelled: true }),
    row('2026-12-09', 'Zwrot od sprzedawcy', 12000),
    row(null, 'Bez daty', -100),
    row('2026-12-08', 'Bez kwoty', null, { doubt: 'amount' })
  ]
}
const PNG = () => new Blob([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], { type: 'image/png' })

let folder = 0
function open(patch: (s: SettingsFile['settings']) => SettingsFile['settings'] = (s) => s): void {
  const fi: SettingsFile = createDefaultSettings('2026-01-01T00:00:00.000Z')
  const records = Object.fromEntries(COLLECTIONS.map((c) => [c, []])) as unknown as Snapshot['records']
  const status: FolderStatus = { dataDir: `/dane-zrzut-${++folder}`, available: true, readOnly: false, readOnlyReason: null, folderSchemaVersion: 1, appSchemaVersion: 1, otherMachines: [], migratedFrom: null, backupPath: null }
  data.applySnapshot({ fi: { ...fi, settings: patch(fi.settings) }, records, problems: [], conflicts: [], status, loadMs: 0 })
}
const s = () => state.useImport.getState()
const sess = () => screen.useScreen.getState().session
const review = () => {
  const x = sess()
  if (x.phase !== 'review') throw new Error(`phase ${x.phase}`)
  return x
}
const operations = () => data.listOf(data.useData.getState().records.transactions)
const settings = () => data.useData.getState().fi!.settings
const toasts = () => ui.useUi.getState().toasts.map((t) => `${t.kind}: ${t.text}`)

beforeEach(() => {
  vi.clearAllMocks()
  screen.discardScreen()
  state.closeImport()
  ui.useUi.setState({ toasts: [] })
  read.result = XTB_READ
  vi.mocked(recognizeImage).mockImplementation(async (_b, onProgress) => {
    onProgress?.(0.5)
    return { lines: [], strokes: [], width: 100, height: 100, scale: 1 }
  })
})

describe('Z3 – „Sprawdź odczytane operacje”: odczyt i domyślne wartości', () => {
  it('rozpoznanie → lista do sprawdzenia: data dzisiejsza do roku, „bierz” tylko dla pełnych i nieprzekreślonych, konto z „XTB” w nazwie', async () => {
    open()
    await screen.openScreenshot('xtb.png', PNG())
    expect(read.today).toBe(warsawNow().date)
    const r = review()
    expect(r).toMatchObject({ name: 'xtb.png', source: 'xtb', accountId: XTB_WALLET_ACCOUNT_ID })
    expect(r.imageUrl).toMatch(/^blob:/)
    expect(r.rows.map((x) => [x.name, x.take])).toEqual([
      ['Księgarnia Słowo', true],
      ['Serwis Muzyczny', false],
      ['Zwrot od sprzedawcy', true],
      ['Bez daty', false],
      ['Bez kwoty', false]
    ])
    expect(new Set(r.rows.map((x) => x.id)).size).toBe(5)
    expect(screen.screenCounts(r.rows)).toEqual({ all: 5, cancelled: 1, taken: 2 })
  })

  it('postęp rozpoznawania widać w stanie „reading”, błąd rozpoznania – w stanie „error” (po polsku, bez zmiany otwartego pliku)', async () => {
    open()
    const seen: number[] = []
    const stop = screen.useScreen.subscribe((st) => {
      if (st.session.phase === 'reading') seen.push(st.session.progress)
    })
    await screen.openScreenshot('x.png', PNG())
    stop()
    expect(seen).toContain(0.5)
    vi.mocked(recognizeImage).mockRejectedValueOnce(new Error('Nie udało się odczytać obrazu – wybierz zrzut ekranu w formacie PNG albo JPG.'))
    await screen.openScreenshot('zly.png', PNG())
    expect(sess()).toMatchObject({ phase: 'error', name: 'zly.png', message: 'Nie udało się odczytać obrazu – wybierz zrzut ekranu w formacie PNG albo JPG.' })
    screen.discardScreen()
    expect(sess().phase).toBe('idle')
  })

  it('konto domyślne: XTB → pierwsze niezarchiwizowane z „xtb” w nazwie (bez względu na wielkość liter), mBank → konto mBank, inny serwis → wybrane w imporcie', async () => {
    open((st) => ({
      ...st,
      accounts: [
        { id: MBANK_ACCOUNT_ID, name: 'mBank', kind: 'bank', importFormat: 'mbank', archived: false },
        { id: '01KACC0000000000000000OLD1', name: 'Stare XTB', kind: 'wallet', importFormat: null, archived: true },
        { id: XTB_WALLET_ACCOUNT_ID, name: 'Mój portfel xTb', kind: 'wallet', importFormat: null, archived: false },
        { id: '01KACC0000000000000000OTH1', name: 'Drugi bank', kind: 'bank', importFormat: 'csv', archived: false }
      ]
    }))
    await screen.openScreenshot('xtb.png', PNG())
    expect(review().accountId).toBe(XTB_WALLET_ACCOUNT_ID)
    read.result = { source: 'mbank', rows: [row('2026-12-05', 'Zwrot za bilety', 7002, { category: 'Wpływy - inne' })] }
    await screen.openScreenshot('mbank.png', PNG())
    expect(review().accountId).toBe(MBANK_ACCOUNT_ID)
    read.result = { source: 'inny', rows: [row('2026-12-05', 'Coś', -100)] }
    state.useImport.setState({ accountId: '01KACC0000000000000000OTH1' })
    await screen.openScreenshot('inny.png', PNG())
    expect(review().accountId).toBe('01KACC0000000000000000OTH1')
  })

  it('brak konta z „xtb” albo mBanku: konto wybrane w imporcie, a bez niego pierwsze niezarchiwizowane', async () => {
    open((st) => ({ ...st, accounts: [{ id: '01KACC0000000000000000OTH1', name: 'Drugi bank', kind: 'bank', importFormat: 'csv', archived: false }] }))
    await screen.openScreenshot('xtb.png', PNG())
    expect(review().accountId).toBe('01KACC0000000000000000OTH1')
  })
})

describe('Z3 – edycja wierszy i walidacja', () => {
  it('edycja daty, nazwy i kwoty zdejmuje „sprawdź” tego pola; wiersz wzięty musi mieć datę, nazwę i kwotę ≠ 0', async () => {
    open()
    await screen.openScreenshot('xtb.png', PNG())
    const ids = Object.fromEntries(review().rows.map((x) => [x.name, x.id]))
    const id = (name: string) => ids[name]!
    expect(screen.screenProblems(review().rows)).toEqual([])
    // A row with no date taken: the import is off, the field named.
    screen.editScreenRow(id('Bez daty'), { take: true })
    expect(screen.screenProblems(review().rows)).toEqual([{ id: id('Bez daty'), field: 'date' }])
    screen.editScreenRow(id('Bez daty'), { date: '2026-12-07' })
    expect(screen.screenProblems(review().rows)).toEqual([])
    // No amount, zero, no name.
    screen.editScreenRow(id('Bez kwoty'), { take: true })
    expect(screen.screenProblems(review().rows)).toEqual([{ id: id('Bez kwoty'), field: 'amount' }])
    expect(review().rows.find((x) => x.name === 'Bez kwoty')!.doubt).toBe('amount')
    screen.editScreenRow(id('Bez kwoty'), { amount: 0 })
    expect(screen.screenProblems(review().rows)).toEqual([{ id: id('Bez kwoty'), field: 'amount' }])
    screen.editScreenRow(id('Bez kwoty'), { amount: -1234 })
    expect(review().rows.find((x) => x.name === 'Bez kwoty')).toMatchObject({ amount: -1234, doubt: null })
    screen.editScreenRow(id('Bez kwoty'), { name: '  ' })
    expect(screen.screenProblems(review().rows)).toEqual([{ id: id('Bez kwoty'), field: 'name' }])
    // A row not taken has no problem, whatever it lacks.
    screen.editScreenRow(id('Bez kwoty'), { take: false })
    expect(screen.screenProblems(review().rows)).toEqual([])
  })

  it('„Odrzuć” zwalnia adres zrzutu i czyści stan; nowy zrzut zwalnia adres poprzedniego', async () => {
    open()
    const revoke = vi.spyOn(URL, 'revokeObjectURL')
    await screen.openScreenshot('a.png', PNG())
    const first = review().imageUrl
    await screen.openScreenshot('b.png', PNG())
    expect(revoke).toHaveBeenCalledWith(first)
    const second = review().imageUrl
    screen.discardScreen()
    expect(revoke).toHaveBeenCalledWith(second)
    expect(sess()).toEqual({ phase: 'idle' })
    revoke.mockRestore()
  })

  it('w trakcie importu zrzut się nie otwiera („Trwa import”), stan zostaje', async () => {
    open()
    state.useImport.setState({ busy: true })
    await screen.openScreenshot('xtb.png', PNG())
    state.useImport.setState({ busy: false })
    expect(sess().phase).toBe('idle')
    expect(recognizeImage).not.toHaveBeenCalled()
    expect(toasts()).toContain(`info: ${state.IMPORT_BUSY}`)
  })
})

describe('Z3 – od listy do importu', () => {
  it('„Wczytaj do podglądu” składa plik zrzut z wziętych wierszy na wybranym koncie; panel znika, sesja importu bez bajtów i mapowania', async () => {
    open()
    await screen.openScreenshot('xtb.png', PNG())
    const kept = review().rows.find((x) => x.name === 'Księgarnia Słowo')!
    screen.editScreenRow(kept.id, { name: 'Księgarnia Słowa' })
    screen.setScreenAccount(MBANK_ACCOUNT_ID)
    expect(await screen.screenToImport()).toBe(true)
    expect(sess().phase).toBe('idle')
    expect(s()).toMatchObject({ fileName: 'xtb.png', bytes: null, mapping: null, accountId: MBANK_ACCOUNT_ID, file: { format: 'zrzut' }, plan: { format: 'zrzut', accountId: MBANK_ACCOUNT_ID } })
    expect(s().file!.rows.map((r) => [r.date, r.counterparty, r.amount])).toEqual([
      ['2026-12-10', 'Księgarnia Słowa', -5990],
      ['2026-12-09', 'Zwrot od sprzedawcy', 12000]
    ])
    expect(s().plan!.rows.every((p) => p.status === 'new' || p.status === 'merge')).toBe(true)
  })

  it('nic wziętego albo wiersz z brakiem – nie wczytuje, panel zostaje', async () => {
    open()
    await screen.openScreenshot('xtb.png', PNG())
    for (const r of review().rows) screen.editScreenRow(r.id, { take: false })
    expect(await screen.screenToImport()).toBe(false)
    screen.editScreenRow(review().rows[3]!.id, { take: true })
    expect(await screen.screenToImport()).toBe(false)
    expect(sess().phase).toBe('review')
    expect(s().file).toBeNull()
  })

  it('import ze zrzutu: operacje z kluczem scr:, bez ruszania „ostatniego importu” i okresu konta, bez salda; drugi raz te same – wszystkie znane', async () => {
    open()
    await screen.openScreenshot('xtb.png', PNG())
    await screen.screenToImport()
    const before = { last: settings().import.lastImport, covered: settings().import.coveredTo }
    await state.runImport()
    expect(s().done).toMatchObject({ accountId: XTB_WALLET_ACCOUNT_ID, counts: { created: 2 }, statement: null, confirmed: null })
    expect(operations().map((t) => t.bank!.key.slice(0, 4))).toEqual(['scr:', 'scr:'])
    expect(operations().every((t) => t.bank!.source == null)).toBe(true)
    expect(settings().import.lastImport).toEqual(before.last)
    expect(settings().import.coveredTo).toEqual(before.covered)
    expect(data.listOf(data.useData.getState().records.imports)).toHaveLength(1)

    await screen.openScreenshot('xtb.png', PNG())
    await screen.screenToImport()
    expect(s().plan!.rows.map((p) => p.status)).toEqual(['known', 'known'])
    await state.runImport()
    expect(operations()).toHaveLength(2)
  })

  it('zrzut nie przesuwa okresu konta także po pliku z banku: plik z banku dalej ustawia „ostatni import” i okres', async () => {
    open()
    read.result = { source: 'mbank', rows: [row('2026-12-05', 'Zwrot za bilety', 7002, { category: 'Wpływy - inne' })] }
    await screen.openScreenshot('mbank.png', PNG())
    await screen.screenToImport()
    await state.runImport()
    expect(settings().import.lastImport[MBANK_ACCOUNT_ID]).toBeUndefined()
    expect(settings().import.coveredTo[MBANK_ACCOUNT_ID]).toBeUndefined()
    // A bank's file still does (the reminder of the import goes by it).
    await state.loadImportFile('lista.csv', new TextEncoder().encode(listaCsv([{ date: '2026-12-01', amount: 10, name: 'KIOSK' }], { from: '2026-12-01', to: '2026-12-09' })))
    await state.runImport()
    expect(settings().import.lastImport[MBANK_ACCOUNT_ID]).toBeDefined()
    expect(settings().import.coveredTo[MBANK_ACCOUNT_ID]).toBe('2026-12-09')
  })

  it('otwarty plik z decyzjami: zrzut zastępuje go z „Cofnij”, jak inny plik (te same strażniki co loadImportFile)', async () => {
    open()
    await state.loadImportFile('lista.csv', new TextEncoder().encode(listaCsv([{ date: '2026-12-01', amount: 10, name: 'KIOSK' }], { from: '2026-12-01', to: '2026-12-09' })))
    const key = s().plan!.rows[0]!.key
    state.setSkip([key], true)
    await screen.openScreenshot('xtb.png', PNG())
    await screen.screenToImport()
    expect(s().file!.format).toBe('zrzut')
    expect(ui.useUi.getState().toasts.some((t) => t.text.includes('decyzje pliku „lista.csv” nie zostały zaimportowane') && t.action?.label === 'Cofnij')).toBe(true)
  })
})
