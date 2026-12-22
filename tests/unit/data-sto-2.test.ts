// STO-2 (correctness review 22.12.2026): wybór „Usuń też tutaj” / „ich wersja” podjęty, zanim skończył się zapis tego rekordu w locie, nie trafia na dysk
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ChangeSet, FolderStatus, RecordEntry, Snapshot } from '../../src/shared/api'
import { createDefaultSettings } from '../../src/shared/defaults'
import { COLLECTIONS } from '../../src/shared/paths'
import { MBANK_ACCOUNT_ID, SCHEMA_VERSION, transactionSchema, type Transaction } from '../../src/shared/schema'

// The renderer store talks to the main process through window.fi (preload); here a mock.
const api = {
  saveRecord: vi.fn(),
  saveRecords: vi.fn(),
  saveSettings: vi.fn(),
  deleteRecord: vi.fn(),
  deleteRecords: vi.fn(),
  historyKeep: vi.fn()
}
vi.stubGlobal('window', { fi: api })
const store = await import('../../src/renderer/store/data')
const { useRemote } = await import('../../src/renderer/store/remote')

const ID = '01K6H3Z0W8Q4M2N5P7R9S1T3V5'

const status = (): FolderStatus => ({
  dataDir: '/dane-sto2',
  available: true,
  readOnly: false,
  readOnlyReason: null,
  folderSchemaVersion: 1,
  appSchemaVersion: 1,
  otherMachines: [],
  migratedFrom: null,
  backupPath: null
})

function load(tx: Transaction): void {
  const records = Object.fromEntries(COLLECTIONS.map((c) => [c, []])) as unknown as Snapshot['records']
  records.transactions = [{ record: tx, relPath: `transactions/2026/2026-03-16_${tx.id}.json`, readOnly: false }]
  store.applySnapshot({ fi: createDefaultSettings('2026-01-01T00:00:00.000Z'), records, problems: [], conflicts: [], status: status(), loadMs: 0 })
}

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
const saved = (t: Transaction): RecordEntry<Transaction> => ({
  record: { ...t, updatedAt: '2026-03-16T08:00:00.000Z', updatedBy: 'PC-A' },
  relPath: `transactions/2026/${t.date}_${t.id}.json`,
  readOnly: false
})
const current = () => store.useData.getState().records.transactions[ID]?.record
const change = (over: Partial<ChangeSet>) =>
  store.applyChange({ upserts: [], removals: [], fi: null, problems: [], conflicts: [], status: status(), origin: 'external', ...over })

/** The autosave's saveRecord held in main (the mutex busy with a refresh, a slow OneDrive write): resolved by hand. */
function holdSaves(): () => void {
  const waiting: Array<() => void> = []
  api.saveRecord.mockImplementation((_c: string, r: Transaction) => new Promise<RecordEntry<Transaction>>((resolve) => waiting.push(() => resolve(saved(r)))))
  return () => {
    for (const w of waiting.splice(0)) w()
  }
}

beforeEach(() => {
  vi.useFakeTimers()
  for (const f of Object.values(api)) f.mockReset()
  api.historyKeep.mockResolvedValue(undefined)
  api.deleteRecord.mockResolvedValue(undefined)
  api.deleteRecords.mockResolvedValue([])
  useRemote.setState({ pending: [], open: false })
})
afterEach(() => {
  vi.useRealTimers()
})

describe('STO-2: decyzja o zmianie z drugiego komputera przed końcem zapisu w locie', () => {
  it('STO-2: „Usuń też tutaj” wybrane w trakcie zapisu usuwa plik, który ten zapis założył od nowa', async () => {
    const t = transaction()
    load(t)
    const finish = holdSaves()
    store.updateRecord('transactions', ID, (r) => ({ ...r, note: 'moja notatka' }))
    await vi.advanceTimersByTimeAsync(450)
    expect(api.saveRecord).toHaveBeenCalledTimes(1)

    // The refresh before the write brings the laptop's deletion: the record is dirty – the dialog asks.
    change({ removals: [{ collection: 'transactions', id: ID }] })
    const [item] = useRemote.getState().pending
    expect(item?.type).toBe('removal')
    // The user decides at once – the write is still on its way.
    store.resolveRemote(item!.key, 'theirs')
    expect(current()).toBeUndefined()

    // Main writes the file anew (the refresh dropped it from its memory) and answers.
    finish()
    await vi.advanceTimersByTimeAsync(3000)

    // The decision must reach the disk: the file this write made is deleted again.
    const deleted =
      api.deleteRecord.mock.calls.some((c) => c[0] === 'transactions' && c[1] === ID) ||
      api.deleteRecords.mock.calls.some((c) => c[0] === 'transactions' && (c[1] as string[]).includes(ID))
    expect(deleted).toBe(true)
  })

  it('STO-2: „ich wersja” wybrana w trakcie zapisu zostaje w oknie i trafia na dysk', async () => {
    const t = transaction()
    load(t)
    const finish = holdSaves()
    store.updateRecord('transactions', ID, (r) => ({ ...r, note: 'moja' }))
    await vi.advanceTimersByTimeAsync(450)
    expect(api.saveRecord).toHaveBeenCalledTimes(1)

    change({
      upserts: [
        {
          collection: 'transactions',
          entry: { record: { ...t, note: 'z laptopa', updatedAt: '2026-03-16T07:30:00.000Z', updatedBy: 'LAPTOP' }, relPath: `transactions/2026/2026-03-16_${ID}.json`, readOnly: false }
        }
      ]
    })
    const [item] = useRemote.getState().pending
    expect(item?.type).toBe('update')
    store.resolveRemote(item!.key, 'theirs')
    expect(current()?.note).toBe('z laptopa')

    // Main writes „moja” over the laptop's version (it read it in the refresh before) and answers.
    finish()
    await vi.advanceTimersByTimeAsync(3000)

    // The user's choice stays and is written back.
    expect(current()?.note).toBe('z laptopa')
    expect(api.saveRecord).toHaveBeenLastCalledWith('transactions', expect.objectContaining({ note: 'z laptopa' }))
    // That write answered too – the next test starts with no write of the record on its way.
    finish()
    await vi.advanceTimersByTimeAsync(10)
  })

  it('STO-2: zapis w locie, który się nie udał, zostawia dysk jak był – decyzja niczego już nie zapisuje', async () => {
    const t = transaction()
    load(t)
    const waiting: Array<() => void> = []
    api.saveRecord.mockImplementation(() => new Promise<never>((_resolve, reject) => waiting.push(() => reject(new Error('Plik zajęty')))))
    store.updateRecord('transactions', ID, (r) => ({ ...r, note: 'moja notatka' }))
    await vi.advanceTimersByTimeAsync(450)
    expect(api.saveRecord).toHaveBeenCalledTimes(1)
    change({ removals: [{ collection: 'transactions', id: ID }] })
    const [item] = useRemote.getState().pending
    store.resolveRemote(item!.key, 'theirs')
    for (const w of waiting.splice(0)) w()
    await vi.advanceTimersByTimeAsync(5000)
    expect(api.deleteRecord).not.toHaveBeenCalled()
    expect(api.saveRecord).toHaveBeenCalledTimes(1)
    expect(current()).toBeUndefined()
  })

  it('STO-2: zapis paczką (zmiana zbiorcza) – „ich wersja” wybrana w trakcie zostaje w oknie i trafia na dysk', async () => {
    const t = transaction()
    load(t)
    const waiting: Array<() => void> = []
    api.saveRecords.mockImplementation((_c: string, rs: Transaction[]) => new Promise((resolve) => waiting.push(() => resolve(rs.map((r) => ({ id: r.id, entry: saved(r) }))))))
    api.saveRecord.mockImplementation((_c: string, r: Transaction) => Promise.resolve(saved(r)))
    store.replaceRecords('transactions', [{ ...t, note: 'moja zbiorcza' }])
    await vi.advanceTimersByTimeAsync(10)
    expect(api.saveRecords).toHaveBeenCalledTimes(1)
    change({
      upserts: [
        {
          collection: 'transactions',
          entry: { record: { ...t, note: 'z laptopa', updatedAt: '2026-03-16T07:30:00.000Z', updatedBy: 'LAPTOP' }, relPath: `transactions/2026/2026-03-16_${ID}.json`, readOnly: false }
        }
      ]
    })
    const [item] = useRemote.getState().pending
    store.resolveRemote(item!.key, 'theirs')
    for (const w of waiting.splice(0)) w()
    await vi.advanceTimersByTimeAsync(3000)
    expect(current()?.note).toBe('z laptopa')
    expect(api.saveRecord).toHaveBeenLastCalledWith('transactions', expect.objectContaining({ note: 'z laptopa' }))
  })

  it('STO-2: ustawienia – „ich wersja” wybrana w trakcie zapisu zostaje w oknie i trafia na dysk', async () => {
    const t = transaction()
    load(t)
    const fi = store.useData.getState().fi!
    const waiting: Array<() => void> = []
    api.saveSettings.mockImplementation((f: typeof fi) => new Promise((resolve) => waiting.push(() => resolve({ ...f, updatedAt: '2026-03-16T08:00:00.000Z', updatedBy: 'PC-A' }))))
    store.updateSettings((f) => ({ ...f, settings: { ...f.settings, shipName: 'Mój' } }))
    await vi.advanceTimersByTimeAsync(450)
    expect(api.saveSettings).toHaveBeenCalledTimes(1)
    change({ fi: { ...fi, settings: { ...fi.settings, shipName: 'Z laptopa' }, updatedAt: '2026-03-16T07:30:00.000Z', updatedBy: 'LAPTOP' } })
    const [item] = useRemote.getState().pending
    expect(item?.collection).toBe('fi')
    store.resolveRemote(item!.key, 'theirs')
    for (const w of waiting.splice(0)) w()
    await vi.advanceTimersByTimeAsync(3000)
    expect(store.useData.getState().fi?.settings.shipName).toBe('Z laptopa')
    expect(api.saveSettings).toHaveBeenLastCalledWith(expect.objectContaining({ settings: expect.objectContaining({ shipName: 'Z laptopa' }) }))
  })
})
