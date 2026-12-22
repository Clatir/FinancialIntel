// D148 (dryf 21.12.2026, poz. 19 – ICTTJ 1.38.0 @ 29f53ae, T972): „Otwórz inny folder…”, gdy bieżący folder zniknął na
// dobre, a w pamięci są niezapisane zmiany – było: odmowa bez końca („…aplikacja ponawia zapis, spróbuj ponownie za
// chwilę”). Teraz: folder sprawdzony od razu (`rescan`), niedostępny – pytanie „N niezapisanych zmian przepadnie”,
// „Otwórz mimo to” – zapisy wstrzymane do otwarcia innego folderu, anulowane albo nieudane otwarcie – wznowione.
// Decyzje o zmianach z drugiego komputera i „Zmień mimo to” zostają odmową.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { FOLDER_UNAVAILABLE_MESSAGE, type ChangeSet, type FolderStatus, type OpenFolderResult, type RecordEntry, type Snapshot } from '@shared/api'
import { createDefaultSettings } from '@shared/defaults'
import { COLLECTIONS } from '@shared/paths'
import { MBANK_ACCOUNT_ID, SCHEMA_VERSION, transactionSchema, type Transaction } from '@shared/schema'

// The renderer store talks to the main process through window.fi (preload); here it is a mock.
const api = {
  saveRecord: vi.fn(),
  saveRecords: vi.fn(),
  saveSettings: vi.fn(),
  deleteRecord: vi.fn(),
  deleteRecords: vi.fn(),
  historyKeep: vi.fn(),
  rescan: vi.fn(),
  folderShown: vi.fn(async () => undefined)
}
vi.stubGlobal('window', { fi: api })
const store = await import('../../src/renderer/store/data')
const ask = await import('../../src/renderer/store/discardAsk')
const { useRemote } = await import('../../src/renderer/store/remote')
const { askGuard, clearGuards } = await import('../../src/renderer/store/guard')
const { useUi } = await import('../../src/renderer/store/ui')

const ID = '01K6H3Z0W8Q4M2N5P7R9S1T3V5'
const ID2 = '01K6H3Z0W8Q4M2N5P7R9S1T3V6'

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
const goneStatus = () => status({ available: false, readOnly: true, readOnlyReason: FOLDER_UNAVAILABLE_MESSAGE })

const transaction = (id = ID): Transaction =>
  transactionSchema.parse({
    schemaVersion: SCHEMA_VERSION,
    id,
    createdAt: '2026-03-16T07:00:00.000Z',
    updatedAt: '2026-03-16T07:00:00.000Z',
    date: '2026-03-16',
    accountId: MBANK_ACCOUNT_ID,
    amount: -4599,
    note: ''
  })
const saved = (t: Transaction): RecordEntry<Transaction> => ({ record: t, relPath: `transactions/2026/2026-03-16_${t.id}.json`, readOnly: false })

function snapshotOf(dataDir: string, txs: Transaction[]): Snapshot {
  const records = Object.fromEntries(COLLECTIONS.map((c) => [c, []])) as unknown as Snapshot['records']
  records.transactions = txs.map(saved)
  return { fi: createDefaultSettings('2026-01-01T00:00:00.000Z'), records, problems: [], conflicts: [], status: status({ dataDir }), loadMs: 0 }
}
const change = (over: Partial<ChangeSet>) => store.applyChange({ upserts: [], removals: [], fi: null, problems: [], conflicts: [], status: status(), origin: 'external', ...over })
const d = () => store.useData.getState()
const asked = () => ask.useDiscardAsk.getState().count
const toasts = () => useUi.getState().toasts.map((t) => t.text)

let releaseOpen: (r: OpenFolderResult) => void = () => undefined

/** Promises and timers due now, without time going on (a retry 2 s later is not due). */
async function until(ready: () => boolean): Promise<void> {
  for (let i = 0; i < 100 && !ready(); i++) await vi.advanceTimersByTimeAsync(0)
  expect(ready()).toBe(true)
}

/** Two operations edited, their writes failing: the folder gone (a drive unplugged, OneDrive away). */
async function editedThenGone(): Promise<void> {
  store.applySnapshot(snapshotOf('/dane', [transaction(ID), transaction(ID2)]))
  api.saveRecord.mockRejectedValue(new Error(FOLDER_UNAVAILABLE_MESSAGE))
  api.saveRecords.mockRejectedValue(new Error(FOLDER_UNAVAILABLE_MESSAGE))
  store.updateRecord('transactions', ID, (r) => ({ ...r, note: 'przed zniknięciem 1' }))
  store.updateRecord('transactions', ID2, (r) => ({ ...r, note: 'przed zniknięciem 2' }))
  await vi.advanceTimersByTimeAsync(450)
  expect(api.saveRecord).toHaveBeenCalledTimes(2)
  expect(store.hasUnsaved()).toBe(true)
}

beforeEach(() => {
  vi.useFakeTimers()
  for (const m of [api.saveRecord, api.saveRecords, api.saveSettings, api.deleteRecord, api.deleteRecords, api.historyKeep, api.rescan]) m.mockReset()
  api.rescan.mockResolvedValue(goneStatus())
  useUi.setState({ toasts: [] })
})
afterEach(async () => {
  // A failed test's open left waiting: let go, so the next one starts with no switch on its way.
  releaseOpen({ ok: false, reason: 'cancelled', message: '' })
  ask.answerDiscard(false)
  await until(() => !store.useData.getState().switching)
  useRemote.setState({ pending: [], open: false })
  clearGuards()
  vi.useRealTimers()
})

describe('D148: inny folder, gdy bieżący zniknął z niezapisanymi zmianami', () => {
  it('pytanie z liczbą zmian; „Otwórz mimo to” otwiera inny folder, a żadne ponowienie starych zmian nie idzie już do procesu głównego', async () => {
    await editedThenGone()
    const open = vi.fn(() => new Promise<OpenFolderResult>((r) => (releaseOpen = r)))
    const switching = store.switchFolder(open)
    await until(() => asked() != null)
    expect(asked()).toBe(2)
    // The folder looked at now – main notices a folder gone only every few seconds.
    expect(api.rescan).toHaveBeenCalledTimes(1)
    expect(open).not.toHaveBeenCalled()
    ask.answerDiscard(true)
    await until(() => open.mock.calls.length === 1)
    expect(d().switching).toBe(true)
    // The picker open for two minutes: retries of the given-up changes would go on every 2–60 s – none goes.
    const calls = api.saveRecord.mock.calls.length
    await vi.advanceTimersByTimeAsync(130_000)
    expect(api.saveRecord).toHaveBeenCalledTimes(calls)
    releaseOpen({ ok: true, snapshot: snapshotOf('/inny', [transaction(ID)]) })
    await expect(switching).resolves.toMatchObject({ ok: true })
    expect(d().status?.dataDir).toBe('/inny')
    expect(d().switching).toBe(false)
    expect(store.hasUnsaved()).toBe(false)
    await vi.advanceTimersByTimeAsync(130_000)
    expect(api.saveRecord).toHaveBeenCalledTimes(calls)
    // The other folder's writes are not held.
    api.saveRecord.mockImplementation(async (_c: string, r: Transaction) => saved(r))
    store.updateRecord('transactions', ID, (r) => ({ ...r, note: 'w nowym folderze' }))
    await vi.advanceTimersByTimeAsync(450)
    expect(api.saveRecord).toHaveBeenCalledTimes(calls + 1)
    expect(api.saveRecord.mock.calls.at(-1)?.[1].note).toBe('w nowym folderze')
    expect(store.hasUnsaved()).toBe(false)
  })

  it('„Anuluj”: folder nie jest zmieniany, bez komunikatu, zmiany zostają i zapis jest dalej ponawiany', async () => {
    await editedThenGone()
    const open = vi.fn(async (): Promise<OpenFolderResult> => ({ ok: true, snapshot: snapshotOf('/inny', []) }))
    const switching = store.switchFolder(open)
    await until(() => asked() != null)
    ask.answerDiscard(false)
    await expect(switching).resolves.toEqual({ ok: false, reason: 'cancelled', message: '' })
    expect(open).not.toHaveBeenCalled()
    expect(toasts()).toEqual([])
    expect(d().status?.dataDir).toBe('/dane')
    expect(store.hasUnsaved()).toBe(true)
    const calls = api.saveRecord.mock.calls.length
    await vi.advanceTimersByTimeAsync(5000)
    expect(api.saveRecord.mock.calls.length).toBeGreaterThan(calls)
  })

  it('„Otwórz mimo to”, a wybór folderu anulowany, nieudany albo z błędem: zapisy wznowione od razu, zmiany w pamięci', async () => {
    await editedThenGone()
    for (const open of [
      vi.fn(async (): Promise<OpenFolderResult> => ({ ok: false, reason: 'cancelled', message: '' })),
      vi.fn(async (): Promise<OpenFolderResult> => ({ ok: false, reason: 'error', message: 'Folder niedostępny.' })),
      vi.fn(async (): Promise<OpenFolderResult> => {
        throw new Error('boom')
      })
    ]) {
      const switching = store.switchFolder(open)
      await until(() => asked() != null)
      const batches = api.saveRecords.mock.calls.length
      ask.answerDiscard(true)
      await switching.catch(() => undefined)
      expect(open).toHaveBeenCalledTimes(1)
      // Written again at once, both with one call (not at the retry's next turn, up to a minute later): the folder may be back.
      await until(() => api.saveRecords.mock.calls.length === batches + 1)
      expect((api.saveRecords.mock.calls.at(-1)?.[1] as Transaction[]).map((r) => r.note).sort()).toEqual(['przed zniknięciem 1', 'przed zniknięciem 2'])
      expect(store.hasUnsaved()).toBe(true)
      expect(d().status?.dataDir).toBe('/dane')
      expect(d().switching).toBe(false)
    }
    // Back for real: the changes reach the old folder.
    api.saveRecord.mockImplementation(async (_c: string, r: Transaction) => saved(r))
    const switching = store.switchFolder(vi.fn(async (): Promise<OpenFolderResult> => ({ ok: false, reason: 'cancelled', message: '' })))
    await until(() => store.hasUnsaved() === false)
    await expect(switching).resolves.toMatchObject({ reason: 'cancelled' })
    expect(asked()).toBeNull()
  })

  it('folder jest (wrócił przed chwilą): bez pytania – zapis jeszcze raz, potem odmowa jak dotąd albo otwarcie', async () => {
    await editedThenGone()
    api.rescan.mockResolvedValue(status())
    const open = vi.fn(async (): Promise<OpenFolderResult> => ({ ok: true, snapshot: snapshotOf('/inny', []) }))
    await expect(store.switchFolder(open)).resolves.toEqual({ unsaved: expect.stringMatching(/^Nie udało się zapisać bieżących zmian .*zmiana folderu czeka/) })
    expect(asked()).toBeNull()
    expect(open).not.toHaveBeenCalled()
    // The second try writes them: the other folder opens, nothing lost.
    api.saveRecord.mockReset()
    api.saveRecord.mockRejectedValueOnce(new Error('EBUSY')).mockRejectedValueOnce(new Error('EBUSY')).mockImplementation(async (_c: string, r: Transaction) => saved(r))
    await expect(store.switchFolder(open)).resolves.toMatchObject({ ok: true })
    expect(asked()).toBeNull()
    expect(open).toHaveBeenCalledTimes(1)
  })

  it('sprawdzenie folderu pada albo nic nie wie: decyduje ostatni stan okna', async () => {
    await editedThenGone()
    const open = vi.fn(async (): Promise<OpenFolderResult> => ({ ok: false, reason: 'cancelled', message: '' }))
    // A drive that blinks: the look fails; the window still has the folder as available – the refusal.
    api.rescan.mockRejectedValue(new Error('EIO'))
    await expect(store.switchFolder(open)).resolves.toEqual({ unsaved: expect.stringMatching(/^Nie udało się zapisać/) })
    expect(asked()).toBeNull()
    // Main said the folder is gone (the write found it): the question.
    change({ status: goneStatus() })
    let switching = store.switchFolder(open)
    await until(() => asked() === 2)
    ask.answerDiscard(false)
    await switching
    // Another folder opened meanwhile in main (null – unknown): the window's status too.
    api.rescan.mockResolvedValue(null)
    switching = store.switchFolder(open)
    await until(() => asked() === 2)
    ask.answerDiscard(false)
    await switching
    expect(open).not.toHaveBeenCalled()
  })

  it('zmiany, których ta wersja nigdy nie zapisze (nowsza wersja aplikacji), nie wchodzą do liczby – o nich pyta „Zmień mimo to”', async () => {
    store.applySnapshot(snapshotOf('/dane', [transaction(ID), transaction(ID2)]))
    api.saveRecord.mockImplementation(async (_c: string, r: Transaction) => {
      throw new Error(r.id === ID ? 'NewerFileError: nowszy format' : FOLDER_UNAVAILABLE_MESSAGE)
    })
    store.updateRecord('transactions', ID, (r) => ({ ...r, note: 'a' }))
    store.updateRecord('transactions', ID2, (r) => ({ ...r, note: 'b' }))
    await vi.advanceTimersByTimeAsync(450)
    const switching = store.switchFolder(vi.fn(async (): Promise<OpenFolderResult> => ({ ok: false, reason: 'cancelled', message: '' })))
    await until(() => asked() != null)
    expect(asked()).toBe(1)
    ask.answerDiscard(false)
    await switching
  })

  it('decyzja o zmianach z drugiego komputera albo zmiana czekająca na „Zmień mimo to”: odmowa jak dotąd – bez sprawdzania folderu i bez pytania', async () => {
    const t = transaction()
    store.applySnapshot(snapshotOf('/dane', [t]))
    api.saveRecord.mockRejectedValue(new Error(FOLDER_UNAVAILABLE_MESSAGE))
    store.updateRecord('transactions', ID, (r) => ({ ...r, note: 'moja' }))
    await vi.advanceTimersByTimeAsync(450)
    // An edit typed and waiting for „Zmień mimo to” (AP-8): its question is open.
    askGuard({ id: ID, changes: [], bankAmount: null, run: () => undefined })
    const open = vi.fn()
    await expect(store.switchFolder(open)).resolves.toEqual({ unsaved: expect.stringMatching(/czeka na odpowiedź w otwartym pytaniu/) })
    clearGuards()
    // The other computer's change of the same field waits for a decision.
    change({ upserts: [{ collection: 'transactions', entry: saved({ ...t, note: 'z laptopa', updatedAt: '2026-03-16T10:00:00.000Z', updatedBy: 'LAPTOP' }) }] })
    expect(useRemote.getState().pending).toHaveLength(1)
    await expect(store.switchFolder(open)).resolves.toEqual({ unsaved: expect.stringMatching(/^Czekają zmiany z drugiego komputera/) })
    expect(api.rescan).not.toHaveBeenCalled()
    expect(asked()).toBeNull()
    expect(open).not.toHaveBeenCalled()
  })

  it('tekst pytania: liczba, rzeczownik i czasownik zgodne', () => {
    expect(ask.discardText(1)).toBe('1 niezapisana zmiana przepadnie – folder danych jest niedostępny.')
    expect(ask.discardText(3)).toBe('3 niezapisane zmiany przepadną – folder danych jest niedostępny.')
    expect(ask.discardText(5)).toBe('5 niezapisanych zmian przepadnie – folder danych jest niedostępny.')
    expect(ask.discardText(12)).toBe('12 niezapisanych zmian przepadnie – folder danych jest niedostępny.')
    expect(ask.discardText(22)).toBe('22 niezapisane zmiany przepadną – folder danych jest niedostępny.')
  })
})
