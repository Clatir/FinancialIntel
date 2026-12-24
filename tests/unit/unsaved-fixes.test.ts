// AP-1 and AP-8 (1.15.5, grupa N1) in the window: the data folder gone – what waited goes once it is back, nothing says
// „Zapisano.” before it is on the disk; an edit waiting for „Zmień mimo to” and the wizard's answers count as changes.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { FOLDER_UNAVAILABLE_MESSAGE, type FolderStatus, type QuickData, type QuickResult, type RecordEntry, type Snapshot } from '@shared/api'
import { warsawNow } from '@shared/calc/dates'
import { createDefaultSettings } from '@shared/defaults'
import { COLLECTIONS } from '@shared/paths'
import { MBANK_ACCOUNT_ID, SCHEMA_VERSION, transactionSchema, type Transaction } from '@shared/schema'
import { unsavedQuestion } from '@shared/unsaved'
import { inboxItems } from '@shared/calc/inbox'

const saved = <T,>(r: T): RecordEntry<T> => ({ record: r, relPath: 'transactions/2026/x.json', readOnly: false })
const api = {
  saveRecord: vi.fn(async (_c: string, r: unknown) => saved(r)),
  saveRecords: vi.fn(async (_c: string, rs: Array<{ id: string }>) => rs.map((r) => ({ id: r.id, entry: saved(r) }))),
  saveSettings: vi.fn(async (f: unknown) => f),
  deleteRecord: vi.fn(),
  deleteRecords: vi.fn(),
  historyKeep: vi.fn(),
  quickResult: vi.fn(async (_r: QuickResult) => undefined),
  onQuickRequest: vi.fn((_cb: () => void) => () => undefined),
  onQuickVisible: vi.fn((_cb: (on: boolean) => void) => () => undefined),
  onQuickAdd: vi.fn((_cb: (raw: unknown) => void) => () => undefined),
  onQuickAct: vi.fn((_cb: (action: unknown) => void) => () => undefined),
  quickData: vi.fn(async (_d: QuickData | null) => undefined),
  quickUpdate: vi.fn(async (_d: QuickData | null) => undefined),
  trayPrefs: vi.fn(async () => ({ closeToTray: false, launchAtLogin: false, autostartAsked: true, notified: false, loginSupported: false }))
}
const storage = new Map<string, string>()
vi.stubGlobal('localStorage', { getItem: (k: string) => storage.get(k) ?? null, setItem: (k: string, v: string) => void storage.set(k, v), removeItem: (k: string) => void storage.delete(k) })
vi.stubGlobal('window', { fi: api })
const store = await import('../../src/renderer/store/data')
const guard = await import('../../src/renderer/store/guard')
const { useUi } = await import('../../src/renderer/store/ui')
const { initQuickHost, quickAdd, quickData } = await import('../../src/renderer/store/quickHost')
const wizard = await import('../../src/renderer/features/wizard/state')
const { retriesBySelf } = await import('../../src/renderer/features/setup/retry')

const ID = '01K6H3Z0W8Q4M2N5P7R9S1T3V5'
const GONE = new Error(`Error invoking remote method 'fi:saveRecord': FolderUnavailableError: ${FOLDER_UNAVAILABLE_MESSAGE}`)

const status = (over: Partial<FolderStatus> = {}): FolderStatus => ({
  dataDir: '/dane',
  available: true,
  readOnly: false,
  readOnlyReason: null,
  folderSchemaVersion: 1,
  appSchemaVersion: 1,
  otherMachines: [],
  migratedFrom: null,
  backupPath: null,
  ...over
})
const GONE_STATUS = status({ available: false, readOnly: true, readOnlyReason: FOLDER_UNAVAILABLE_MESSAGE })

const transaction = (): Transaction =>
  transactionSchema.parse({
    schemaVersion: SCHEMA_VERSION,
    id: ID,
    createdAt: '2026-03-16T07:00:00.000Z',
    updatedAt: '2026-03-16T07:00:00.000Z',
    date: '2026-03-16',
    accountId: MBANK_ACCOUNT_ID,
    amount: -4599,
    note: ''
  })

function load(over: Partial<FolderStatus> = {}): void {
  const records = Object.fromEntries(COLLECTIONS.map((c) => [c, []])) as unknown as Snapshot['records']
  records.transactions = [{ record: transaction(), relPath: `transactions/2026/2026-03-16_${ID}.json`, readOnly: false }]
  store.applySnapshot({ fi: createDefaultSettings('2026-01-01T00:00:00.000Z'), records, problems: [], conflicts: [], status: status(over), loadMs: 0 })
}
const change = (s: FolderStatus) => store.applyChange({ upserts: [], removals: [], fi: null, problems: [], conflicts: [], status: s, origin: 'external' })
const toasts = () => useUi.getState().toasts.map((t) => t.text)

beforeEach(() => {
  for (const f of Object.values(api)) f.mockClear()
  useUi.setState({ toasts: [] })
  storage.clear()
})
afterEach(() => {
  vi.useRealTimers()
  api.saveRecord.mockImplementation(async (_c: string, r: unknown) => saved(r))
})

describe('folder danych niedostępny w oknie (AP-1)', () => {
  it('Ctrl+S w folderze tylko do odczytu: bez „Zapisano.”, z powodem (AF-39)', async () => {
    load({ readOnly: true, readOnlyReason: 'Folder danych ma format v2 – tylko do odczytu.' })
    await store.saveNow()
    expect(toasts().some((t) => t.includes('Zapisano.'))).toBe(false)
    expect(toasts()).toContain('Folder danych ma format v2 – tylko do odczytu.')
  })

  it('zapis, który czekał na folder, idzie od razu po jego powrocie – nie po kolejnym ponowieniu', async () => {
    vi.useFakeTimers()
    load()
    api.saveRecord.mockRejectedValue(GONE)
    store.updateRecord('transactions', ID, (r) => ({ ...r, note: 'bez folderu' }))
    await vi.advanceTimersByTimeAsync(500)
    expect(api.saveRecord).toHaveBeenCalledTimes(1)
    change(GONE_STATUS)
    // The change waits with the folder's reason – the question at the window's close says it, not „another computer”.
    const r = store.unsavedReport()
    expect(r).toMatchObject({ saved: false, waiting: 0, error: FOLDER_UNAVAILABLE_MESSAGE })
    expect(unsavedQuestion(r).message).toMatch(/Folder danych jest niedostępny/)
    expect(unsavedQuestion(r).title).not.toMatch(/drugiego komputera/)
    // A new edit while away: refused with the reason, never taken as if it could be written.
    expect(store.updateRecord('transactions', ID, (r) => ({ ...r, note: 'później' }))).toBe(false)
    expect(toasts()).toContain(store.UNAVAILABLE_NOTICE)
    api.saveRecord.mockImplementation(async (_c: string, rec: unknown) => saved(rec))
    change(status())
    // Well before the first retry (2 s): written now, with one call.
    await vi.advanceTimersByTimeAsync(50)
    expect(api.saveRecords).toHaveBeenCalledTimes(1)
    expect((api.saveRecords.mock.calls[0]![1] as Transaction[])[0]!.note).toBe('bez folderu')
    expect(store.hasUnsaved()).toBe(false)
  })

  it('szybki wpis: „Zapisano.” dopiero po zapisie – zapis, który nie poszedł, mówi, że wpis czeka (AF-2)', async () => {
    load()
    const draft = {
      id: '01K6H3Z0W8Q4M2N5P7R9S1T3W1',
      folder: '/dane',
      kind: 'expense' as const,
      amount: 700,
      categoryId: null,
      accountId: MBANK_ACCOUNT_ID,
      date: warsawNow().date,
      time: null,
      counterparty: 'W1 wpis bez folderu',
      note: '',
      impulse: null,
      logNote: '',
      household: false,
      memberId: null,
      advance: false,
      splits: []
    }
    api.saveRecord.mockRejectedValue(GONE)
    await quickAdd(draft)
    const answer = api.quickResult.mock.calls.at(-1)![0]
    expect(answer).toMatchObject({ ok: true, pending: true })
    expect(answer.message).not.toMatch(/Zapisano/)
    expect(answer.message).toMatch(/jeszcze niezapisany/)
    // The same draft sent again (a second Enter, B51): still not „Zapisano.” while it is not on the disk.
    await quickAdd(draft)
    expect(api.quickResult.mock.calls.at(-1)![0]).toMatchObject({ pending: true })
    api.saveRecord.mockImplementation(async (_c: string, rec: unknown) => saved(rec))
    await quickAdd(draft)
    expect(api.quickResult.mock.calls.at(-1)![0]).toMatchObject({ ok: true, message: 'Zapisano: W1 wpis bez folderu 7,00 zł.' })
    expect(api.quickResult.mock.calls.at(-1)![0].pending).toBeUndefined()
  })

  it('szybki wpis w trakcie otwierania innego folderu odmawia, a wpis z listami innego folderu nie trafia do tego (AF-75)', async () => {
    load()
    store.useData.setState({ switching: true })
    expect(quickData()).toMatchObject({ readOnly: true, readOnlyReason: expect.stringMatching(/innego folderu/) })
    store.useData.setState({ switching: false })
    expect(quickData()).toMatchObject({ readOnly: false, folder: '/dane' })
    await quickAdd({
      folder: '/poprzedni',
      kind: 'expense',
      amount: 666,
      categoryId: null,
      accountId: MBANK_ACCOUNT_ID,
      date: warsawNow().date,
      time: null,
      counterparty: 'Z innego folderu',
      note: '',
      impulse: null,
      logNote: '',
      household: false,
      memberId: null,
      advance: false,
      splits: []
    })
    expect(api.quickResult.mock.calls.at(-1)![0]).toMatchObject({ ok: false, message: expect.stringMatching(/inny folder danych/) })
    expect(api.saveRecord).not.toHaveBeenCalled()
  })

  it('okno szybkiego wpisu otwarte, gdy zaczyna się otwieranie innego folderu: od razu „Trwa otwieranie innego folderu”, po nim znowu zapis (AF-75, przegląd)', async () => {
    vi.useFakeTimers()
    load()
    initQuickHost()
    api.onQuickVisible.mock.calls.at(-1)![0](true)
    // Only `switching` changes – the status stays the old folder's until the new one is open.
    store.useData.setState({ switching: true })
    await vi.advanceTimersByTimeAsync(600)
    expect(api.quickUpdate.mock.calls.at(-1)?.[0]).toMatchObject({ readOnly: true, readOnlyReason: expect.stringMatching(/innego folderu/) })
    store.useData.setState({ switching: false })
    await vi.advanceTimersByTimeAsync(600)
    expect(api.quickUpdate.mock.calls.at(-1)?.[0]).toMatchObject({ readOnly: false, readOnlyReason: null })
  })

  it('meldunek o folderze-widmie starszej wersji: gdzie i ile plików wpisów – także przed startem budżetu', () => {
    const items = inboxItems({
      today: '2026-11-04',
      started: false,
      deliveries: [],
      conflicts: 0,
      problems: 0,
      uncategorized: { count: 0, amount: 0, from: null },
      duplicates: 0,
      members: [],
      memberName: () => '',
      loot: { month: null, amount: 0 },
      ghosts: [{ dir: 'C:\\Users\\X\\OneDrive\\FinancialIntel', files: 3 }]
    })
    expect(items).toEqual([
      expect.objectContaining({ kind: 'folder', key: 'ghost:C:\\Users\\X\\OneDrive\\FinancialIntel', ref: 'C:\\Users\\X\\OneDrive\\FinancialIntel', name: 'Folder-widmo', detail: '3 pliki wpisów poza budżetem: C:\\Users\\X\\OneDrive\\FinancialIntel' })
    ])
    expect(items[0]!.text).toMatch(/Folder-widmo .*: 3 pliki wpisów bez fi\.json/)
  })

  it('ekran brakującego zapamiętanego folderu ponawia sam (AF-41); folder nigdy nie zapamiętany – nie', () => {
    expect(retriesBySelf({ reason: 'not-data', problem: 'missing', remembered: true })).toBe(true)
    expect(retriesBySelf({ reason: 'not-data', problem: 'missing', remembered: false })).toBe(false)
    expect(retriesBySelf({ reason: 'not-data', problem: 'unavailable', remembered: true })).toBe(true)
    expect(retriesBySelf({ reason: 'not-data', problem: 'empty', remembered: true })).toBe(false)
  })
})

describe('zmiana czekająca na „Zmień mimo to” i odpowiedzi kreatora (AP-8)', () => {
  it('pytanie „Zmienić operację?” to niezapisana zmiana: zamknięcie, „zapisz przed…” i Ctrl+S mówią prawdę (AF-3)', async () => {
    load()
    const run = vi.fn()
    guard.askGuard({ id: ID, changes: [{ accountId: MBANK_ACCOUNT_ID, date: '2026-03-20', delta: -1815 }], bankAmount: -8791, run })
    const r = await store.flushForClose()
    expect(r).toMatchObject({ saved: false, asks: 1 })
    expect(unsavedQuestion(r).title).toBe('Niezapisana zmiana operacji')
    await expect(store.saveFirst('import')).rejects.toThrow(/Zmień mimo to/)
    await store.saveNow()
    expect(toasts().some((t) => t.includes('Zapisano.'))).toBe(false)
    // A newer typing of the same operation replaces the question; the answer makes the edit.
    guard.askGuard({ id: ID, changes: [], bankAmount: -8791, run })
    expect(guard.useGuard.getState().asks).toHaveLength(1)
    guard.answerGuard(guard.useGuard.getState().asks[0]!.seq, true)
    expect(run).toHaveBeenCalledTimes(1)
    expect(store.unsavedReport()).toMatchObject({ saved: true })
    // Another folder shown: no question of the previous one's operations.
    guard.askGuard({ id: ID, changes: [], bankAmount: null, run })
    load()
    expect(guard.guardsWaiting()).toBe(0)
  })

  it('pytanie o usunięcie i pytanie o zmianę tej samej operacji nie zastępują się: usunięcie stoi pierwsze, potwierdzone zabiera zmianę', () => {
    load()
    const [change, remove] = [vi.fn(), vi.fn()]
    const asks = () => guard.useGuard.getState().asks.map((a) => !!a.deletes)
    const ask = (id: string, deletes: boolean) => guard.askGuard({ id, changes: [], bankAmount: null, run: deletes ? remove : change, ...(deletes ? { deletes } : {}) })
    const answer = (yes: boolean) => guard.answerGuard(guard.useGuard.getState().asks[0]!.seq, yes)
    // The bin with an amount half typed (the phone): the question under the finger stays the one that was read.
    ask(ID, true)
    ask(ID, false)
    expect(asks()).toEqual([true, false])
    answer(true)
    expect(asks()).toEqual([])
    expect([remove.mock.calls.length, change.mock.calls.length]).toEqual([1, 0])
    // The change first: the bin pressed after it is what is asked; not deleted – the change still waits.
    ask(ID, false)
    ask(ID, true)
    expect(asks()).toEqual([true, false])
    answer(false)
    expect(asks()).toEqual([false])
    // Its newest typing is what was meant; another operation's question waits its turn.
    ask('01KTESTTXN0000000000000009', true)
    ask(ID, false)
    expect(guard.useGuard.getState().asks.map((a) => a.id)).toEqual(['01KTESTTXN0000000000000009', ID])
    guard.clearGuards()
  })

  it('kreator: powrót banerem albo paletą zachowuje odpowiedzi; po restarcie wraca z nimi; przerwany – szkic znika (AF-11)', () => {
    load()
    wizard.startWizard()
    wizard.patchWizard({ balances: { [MBANK_ACCOUNT_ID]: 1_000_000 }, salary: 500_000, step: 2 })
    // The banner „Kreator startu” / the palette while it runs: back to it, never from the start.
    wizard.startWizard()
    expect(wizard.useWizard.getState()).toMatchObject({ active: true, step: 2, salary: 500_000, balances: { [MBANK_ACCOUNT_ID]: 1_000_000 } })
    // A restart: the window's memory gone, the folder shown again – the answers come back from this computer's draft.
    wizard.useWizard.setState({ active: false, step: 0, salary: null, balances: {} })
    store.useData.setState({ phase: 'boot' })
    load()
    expect(wizard.useWizard.getState()).toMatchObject({ active: true, step: 2, salary: 500_000, balances: { [MBANK_ACCOUNT_ID]: 1_000_000 } })
    // Another folder: its own (none) – never this one's answers.
    load({ dataDir: '/inny' })
    expect(wizard.useWizard.getState()).toMatchObject({ active: false, salary: null })
    load()
    expect(wizard.useWizard.getState().salary).toBe(500_000)
    wizard.cancelWizard()
    expect(wizard.wizardDraftOf('/dane')).toBeNull()
  })
})
