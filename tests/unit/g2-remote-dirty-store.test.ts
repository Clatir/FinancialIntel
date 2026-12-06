// R2-2 (przegląd 1.24.0, T634): „zawsze pytaj” – an edit made after „Później” counts when the dialog opens again. The
// card's badge, its options and the default choice look at the local edits now (`localEditsOf` – the same `dirty` as
// `newerOf`), not only at the moment the change was queued: the default is „Scal” (a deletion – kept), never „Przyjmij
// zmiany” over the user's edit. Probe: docs/przeglad-1.24.0/proby/W2/_proba-W2-remote.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { RecordEntry, Snapshot } from '@shared/api'
import { createDefaultSettings } from '@shared/defaults'
import { COLLECTIONS } from '@shared/paths'
import { defaultRemoteChoice } from '@shared/remoteChanges'
import { MBANK_ACCOUNT_ID, SCHEMA_VERSION, transactionSchema } from '@shared/schema'

const saved = <T,>(r: T): RecordEntry<T> => ({ record: r, relPath: 'x.json', readOnly: false })
const api = {
  saveRecord: vi.fn(async (_c: string, r: unknown) => saved(r)),
  saveRecords: vi.fn(async (_c: string, rs: Array<{ id: string }>) => rs.map((r) => ({ id: r.id, entry: saved(r) }))),
  saveSettings: vi.fn(async (f: unknown) => f),
  deleteRecord: vi.fn(async () => undefined),
  deleteRecords: vi.fn(async () => undefined),
  historyKeep: vi.fn(async () => undefined),
  folderShown: vi.fn(async () => undefined)
}
const storage = new Map<string, string>()
vi.stubGlobal('localStorage', { getItem: (k: string) => storage.get(k) ?? null, setItem: (k: string, v: string) => void storage.set(k, v), removeItem: (k: string) => void storage.delete(k) })
vi.stubGlobal('window', { fi: api })
const data = await import('../../src/renderer/store/data')
const remote = await import('../../src/renderer/store/remote')

const AT = '2026-12-01T10:00:00.000Z'
const t0 = transactionSchema.parse({ schemaVersion: SCHEMA_VERSION, id: '01KB0000000000000000000T01', createdAt: AT, updatedAt: AT, date: '2026-12-01', accountId: MBANK_ACCOUNT_ID, kind: 'expense', amount: -1000, note: '' })
const REL = 'transactions/2026/2026-12-01_x.json'
const status = { dataDir: '/dane', available: true, readOnly: false, readOnlyReason: null, folderSchemaVersion: 1, appSchemaVersion: 1, otherMachines: [], migratedFrom: null, backupPath: null }
const tx = () => data.useData.getState().records.transactions[t0.id]?.record
const waiting = () => remote.useRemote.getState().pending[0]!
/** What „Zastosuj” decides for a card the user did not touch (`RemoteChangesDialog` – `choiceOf`). */
const untouched = () => {
  const item = waiting()
  return { key: item.key, choice: defaultRemoteChoice(data.localEditsOf(item)) }
}

function external(change: { upserts?: Array<{ record: typeof t0 }>; removals?: string[] }): void {
  data.applyChange({
    upserts: (change.upserts ?? []).map(({ record }) => ({ collection: 'transactions', entry: { record, relPath: REL, readOnly: false } })),
    removals: (change.removals ?? []).map((id) => ({ collection: 'transactions', id, relPath: REL })),
    fi: null,
    problems: [],
    conflicts: [],
    status,
    origin: 'external'
  } as never)
}

beforeEach(() => {
  for (const f of Object.values(api)) f.mockClear()
  const fi = createDefaultSettings('2026-01-01T00:00:00.000Z')
  fi.settings.sync.remoteChanges = 'ask'
  const records = Object.fromEntries(COLLECTIONS.map((c) => [c, []])) as unknown as Snapshot['records']
  records.transactions = [{ record: t0, relPath: REL, readOnly: false }]
  data.applySnapshot({ fi, records, problems: [], conflicts: [], status, loadMs: 0 })
})

describe('R2-2: tryb „pytaj” – edycja po „Później” liczy się przy otwarciu okna (T634)', () => {
  it('zmiana z drugiego komputera, „Później”, edycja: karta widzi Twoją zmianę, domyślnie „Scal” – obie zmiany zostają', async () => {
    external({ upserts: [{ record: { ...t0, updatedAt: '2026-12-02T10:00:00.000Z', updatedBy: 'DESKTOP', title: 'z drugiego' } }] })
    expect(waiting().hadLocalEdits).toBe(false)
    // Nothing edited yet: „Przyjmij zmiany”.
    expect(data.localEditsOf(waiting())).toBe(false)
    expect(untouched().choice).toBe('theirs')
    remote.setRemoteDialog(false) // „Później”
    expect(data.updateRecord('transactions', t0.id, (r) => ({ ...r, note: 'moja notatka' }))).toBe(true)
    await new Promise((r) => setTimeout(r, 50))
    // The write waits for the decision.
    expect(api.saveRecord).not.toHaveBeenCalled()
    expect(api.saveRecords).not.toHaveBeenCalled()
    // The chip opens the dialog again: the card counts the edit (as „nowsza” does).
    remote.setRemoteDialog(true)
    expect(data.localEditsOf(waiting())).toBe(true)
    expect(data.newerOf(waiting()).choice).toBe('merge')
    const decision = untouched()
    expect(decision.choice).toBe('merge')
    data.resolveRemoteMany([decision])
    expect(tx()).toMatchObject({ note: 'moja notatka', title: 'z drugiego' })
    expect(api.historyKeep).not.toHaveBeenCalledWith('transactions', expect.anything(), 'discarded')
  })

  it('usunięcie z drugiego komputera, „Później”, edycja: domyślnie wpis zostaje', () => {
    external({ removals: [t0.id] })
    expect(waiting()).toMatchObject({ type: 'removal', hadLocalEdits: false })
    expect(untouched().choice).toBe('theirs')
    remote.setRemoteDialog(false)
    expect(data.updateRecord('transactions', t0.id, (r) => ({ ...r, note: 'moja notatka' }))).toBe(true)
    remote.setRemoteDialog(true)
    const decision = untouched()
    expect(decision.choice).toBe('merge')
    data.resolveRemoteMany([decision])
    expect(tx()?.note).toBe('moja notatka')
    expect(api.deleteRecord).not.toHaveBeenCalled()
  })

  it('bez edycji po „Później”: domyślnie „Przyjmij zmiany” jak dotąd', () => {
    external({ upserts: [{ record: { ...t0, updatedAt: '2026-12-02T10:00:00.000Z', updatedBy: 'DESKTOP', title: 'z drugiego' } }] })
    remote.setRemoteDialog(false)
    remote.setRemoteDialog(true)
    const decision = untouched()
    expect(decision.choice).toBe('theirs')
    data.resolveRemoteMany([decision])
    expect(tx()).toMatchObject({ note: '', title: 'z drugiego' })
  })

  it('wybór domyślny: z lokalnymi zmianami „Scal” (usunięcie – zachowaj), bez nich – wersja drugiego komputera', () => {
    expect(defaultRemoteChoice(true)).toBe('merge')
    expect(defaultRemoteChoice(false)).toBe('theirs')
  })
})
