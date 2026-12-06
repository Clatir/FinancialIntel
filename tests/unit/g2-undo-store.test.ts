/**
 * G2-5 (1.24.2, T642–T645) – „Cofnij” never writes over a change made since its action (T418, `undoKept`):
 * - R1-4: two sides of a transfer joined (`joinTransfers`) – a pair whose operation changed since stays joined;
 * - R1-6: „Kopiuj dalej” in the year's plan (`copyOnward`) – a month whose value changed since keeps it;
 * - R2-12: recovery from a backup (`recoverFromBackup`) – a record, and the settings, changed since stay;
 * - I2-8: duplicates merged (`mergeDuplicates`) – a group whose kept operation changed since stays merged;
 * - R1 (review of G2): „Cofnij” of a deletion of several (`deleteManyWithUndo`) writes first – refused, nothing of it done;
 * - R2 (review of G2-1, T646): „Cofnij” of a deletion brings back the version it kept, not a conflict copy's let go after it.
 * - R2 (review of G2): it brings the records back first, then takes back what the caller changed with them – for those
 *   that came back only (a restore refused midway: the rest stays deleted, never a link to a record that is not there).
 * - R3 (review of G2): a group of copies comes back whole or not at all; the caller decides once, before the restores;
 *   whatever stops them, the caller's part runs and the toast says how many came back; a payment back without the
 *   operation it covered covers nothing that is not there.
 */
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { BackupDiffItem, BackupPreview, ChangeSet, FolderStatus, RecordEntry, Snapshot } from '@shared/api'
import { monthPlanId, planFor } from '@shared/calc/plan'
import { createDefaultSettings } from '@shared/defaults'
import type { DuplicateGroup } from '@shared/import/duplicates'
import { COLLECTIONS, type Collection } from '@shared/paths'
import {
  defaultCategoryId,
  dockingSchema,
  MBANK_ACCOUNT_ID,
  monthPlanSchema,
  SCHEMA_VERSION,
  transactionSchema,
  XTB_WALLET_ACCOUNT_ID,
  type Docking,
  type MonthPlan,
  type SettingsFile,
  type Transaction
} from '@shared/schema'

const saved = <T,>(record: T): RecordEntry<T> => ({ record, relPath: 'x.json', readOnly: false })
const STATUS: FolderStatus = { dataDir: '/dane-g2', available: true, readOnly: false, readOnlyReason: null, folderSchemaVersion: 1, appSchemaVersion: 1, otherMachines: [], migratedFrom: null, backupPath: null }
/** A change of the folder as the main process sends it after its own write. */
const change = (upserts: ReadonlyArray<{ collection: Collection; record: unknown }>): ChangeSet => ({
  upserts: upserts.map((u) => ({ collection: u.collection, entry: saved(u.record) as never })),
  removals: [],
  fi: null,
  problems: [],
  conflicts: [],
  status: STATUS,
  origin: 'local'
})
const api = {
  saveRecord: vi.fn(async (_c: string, r: unknown) => saved(r)),
  saveRecords: vi.fn(async (_c: string, rs: Array<{ id: string }>) => rs.map((r) => ({ id: r.id, entry: saved(r) }))),
  saveSettings: vi.fn(async (f: unknown) => f),
  deleteRecord: vi.fn(async () => undefined),
  deleteRecords: vi.fn(async (_c: string, ids: string[]) => ids.map((id) => ({ id }))),
  historyKeep: vi.fn(async () => undefined),
  historyList: vi.fn(async (c: string, id: string) => listed(c, id)),
  historyRestore: vi.fn(async (c: string, id: string, file: string): Promise<SettingsFile | null> => restore(c, id, file)),
  // The recovered records come as a folder change (as from the main process); the settings written return.
  backupRecover: vi.fn(async (_path: string, picks: Array<{ collection: Collection; id: string }>, settings: boolean) => {
    data.applyChange(change(picks.map((p) => ({ collection: p.collection, record: backup.get(p.id) }))))
    return { fi: settings ? backupFi : null, done: picks.map((p) => p.id), failed: [] }
  }),
  putVersions: vi.fn(async (items: Array<{ collection: Collection; record: { id: string } }>, fi: SettingsFile | null) => {
    data.applyChange(change(items))
    return { fi, done: items.map((i) => i.record.id), failed: [] }
  })
}
const refused = new Set<string>()
/** The ids whose deletion kept no version (`historyList` – nothing to bring back). */
const noHistory = new Set<string>()
/** The versions the deletions kept: a restore brings one back as a folder change (as from the main process). */
const versions = new Map<string, unknown>()
const listed = async (_c: string, id: string) => (noHistory.has(id) ? [] : [{ file: `${id}.json`, savedAt: AT, savedBy: null, reason: 'delete', updatedAt: null }])
// A restore the disk refuses (a file held by another program): the ids in `refused`.
const restore = async (c: string, id: string, _file: string): Promise<SettingsFile | null> => {
  if (refused.has(id)) throw new Error('Plik jest zajęty przez inny program.')
  if (versions.has(id)) data.applyChange(change([{ collection: c as Collection, record: versions.get(id) }]))
  return null
}
vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => undefined, removeItem: () => undefined })
vi.stubGlobal('window', { fi: api })
// Now: 14 October 2026 in Warsaw – October, November and December are this year's months still to come.
vi.useFakeTimers({ toFake: ['Date'] })
vi.setSystemTime(new Date('2026-10-14T10:00:00.000Z'))
afterAll(() => vi.useRealTimers())
const data = await import('../../src/renderer/store/data')
const ui = await import('../../src/renderer/store/ui')
const transfers = await import('../../src/renderer/features/operations/transfers')
const month = await import('../../src/renderer/features/month/actions')
const recover = await import('../../src/renderer/features/settings/recover')
const merge = await import('../../src/renderer/features/import/duplicateMerge')
const remote = await import('../../src/renderer/store/remote')
const actions = await import('../../src/renderer/features/history/actions')
const ops = await import('../../src/renderer/features/operations/state')

const AT = '2026-10-01T10:00:00.000Z'
const FOOD = defaultCategoryId(1)
const FUN = defaultCategoryId(6)
let seq = 0
const nextId = () => `01K9G2W000000000000000${String(++seq).padStart(4, '0')}`
const tx = (over: Partial<Transaction> = {}): Transaction =>
  transactionSchema.parse({ schemaVersion: SCHEMA_VERSION, id: nextId(), createdAt: AT, updatedAt: AT, date: '2026-10-14', accountId: MBANK_ACCOUNT_ID, amount: -1000, ...over })
const bankRow = (key: string) => ({ format: 'mbank', key, description: 'ZAKUP PRZY UZYCIU KARTY', counterparty: 'BIEDRONKA', operation: 'ZAKUP PRZY UŻYCIU KARTY', category: '', pending: false, importedAt: AT })
const plan = (m: string, food: number): MonthPlan =>
  monthPlanSchema.parse({ schemaVersion: SCHEMA_VERSION, id: monthPlanId(m), createdAt: AT, updatedAt: AT, month: m, salary: 500000, envelopes: { [FOOD]: food } })
const docking = (t: Transaction): Docking => dockingSchema.parse({ schemaVersion: SCHEMA_VERSION, id: nextId(), createdAt: AT, updatedAt: AT, date: t.date, transactionId: t.id })

/** The backup's records by id (`api.backupRecover` writes them) and its settings. */
const backup = new Map<string, unknown>()
let backupFi: SettingsFile | null = null

function open({ txs = [], plans = [], dockings = [] }: { txs?: Transaction[]; plans?: MonthPlan[]; dockings?: Docking[] } = {}): void {
  const fi = createDefaultSettings('2026-01-01T00:00:00.000Z')
  const records = Object.fromEntries(COLLECTIONS.map((c) => [c, []])) as unknown as Snapshot['records']
  records.transactions = txs.map((t) => ({ record: t, relPath: `transactions/2026/2026-10-14_${t.id}.json`, readOnly: false }))
  records.months = plans.map((p) => ({ record: p, relPath: `months/${p.month}.json`, readOnly: false }))
  records.dockings = dockings.map((d) => ({ record: d, relPath: `dockings/2026/2026-10-14_${d.id}.json`, readOnly: false }))
  data.applySnapshot({ fi: { ...fi, settings: { ...fi.settings, budget: { ...fi.settings.budget, start: '2026-09-01' } } }, records, problems: [], conflicts: [], status: STATUS, loadMs: 0 })
  ui.useUi.setState({ toasts: [] })
}
const current = (id: string) => data.useData.getState().records.transactions[id]?.record
const texts = () => ui.useUi.getState().toasts.map((t) => t.text)
const undoOf = (start: string) => ui.useUi.getState().toasts.find((t) => t.text.startsWith(start) && t.action)!.action!.run
/** The async part of a „Cofnij” (the deleted brought back from the history) done. */
const settle = () => new Promise((r) => setTimeout(r, 30))
const restored = () => api.historyRestore.mock.calls.map((c) => (c as unknown[])[1])
const NOTHING_BACK = 'Nic nie cofnięto – zmieniło się od tego czasu i zostaje, jak jest.'

beforeEach(() => {
  for (const f of Object.values(api)) f.mockClear()
  backup.clear()
  backupFi = null
  refused.clear()
  noHistory.clear()
  versions.clear()
})

describe('R1-4: „Cofnij” połączenia przelewów nie nadpisuje zmian zrobionych po połączeniu', () => {
  const pair = (amount: number) => {
    const keep = tx({ kind: 'transfer', amount: -amount, counterAccountId: XTB_WALLET_ACCOUNT_ID, note: '' })
    const drop = tx({ kind: 'transfer', amount, accountId: XTB_WALLET_ACCOUNT_ID, counterAccountId: MBANK_ACCOUNT_ID })
    return { kind: 'pair' as const, keep, drop }
  }

  it('próba z przeglądu: notatka i kwota poprawione po połączeniu zostają; druga strona nie wraca (pieniądze nie liczą się dwa razy)', async () => {
    const p = pair(20000)
    open({ txs: [p.keep, p.drop] })
    await transfers.joinTransfers([p as never])
    data.updateRecord('transactions', p.keep.id, (r) => ({ ...r, note: 'wakacje', amount: -20500 }))
    undoOf('Przelew połączony')()
    await settle()
    expect(current(p.keep.id)).toMatchObject({ note: 'wakacje', amount: -20500, bothSides: true })
    expect(current(p.drop.id)).toBeUndefined()
    expect(api.historyList).not.toHaveBeenCalled()
    expect(texts()).toContain(NOTHING_BACK)
  })

  it('dwie pary, jedna poprawiona: druga cofnięta (operacja jak przed połączeniem, druga strona z historii), poprawiona zostaje – ze słowem', async () => {
    const a = pair(5000)
    const b = pair(7000)
    open({ txs: [a.keep, a.drop, b.keep, b.drop] })
    await transfers.joinTransfers([a as never, b as never])
    data.updateRecord('transactions', b.keep.id, (r) => ({ ...r, note: 'później' }))
    undoOf('Połączono 2 przelewy')()
    await settle()
    expect(current(a.keep.id)).toEqual(a.keep)
    expect(restored()).toEqual([a.drop.id])
    expect(current(b.keep.id)).toMatchObject({ note: 'później', bothSides: true })
    expect(texts()).toContain('Cofnięte przelewy: 1; zmienione od tego czasu zostają, jak są: 1.')
  })
})

describe('R1-6: „Cofnij” „Kopiuj dalej” zostawia miesiąc zmieniony od tego czasu', () => {
  const limit = (m: string) => planFor(data.listOf(data.useData.getState().records.months), m)?.envelopes[FOOD]

  it('próba z przeglądu: grudzień poprawiony na 900 zł po kopiowaniu zostaje; listopad wraca do 500 zł', () => {
    open({ plans: [plan('2026-10', 80000), plan('2026-11', 50000), plan('2026-12', 60000)] })
    month.copyOnward('2026-10', FOOD, 'Jedzenie')
    expect([limit('2026-11'), limit('2026-12')]).toEqual([80000, 80000])
    month.setEnvelope('2026-12', FOOD, 90000)
    undoOf('Jedzenie:')()
    expect([limit('2026-10'), limit('2026-11'), limit('2026-12')]).toEqual([80000, 50000, 90000])
    expect(texts()).toContain('Cofnięte miesiące: 1; zmienione od tego czasu zostają, jak są: 1.')
  })

  it('nic nie zmienione od kopiowania: wszystkie miesiące wracają, bez słowa o zmienionych', () => {
    open({ plans: [plan('2026-10', 80000), plan('2026-11', 50000), plan('2026-12', 60000)] })
    month.copyOnward('2026-10', FOOD, 'Jedzenie')
    undoOf('Jedzenie:')()
    expect([limit('2026-11'), limit('2026-12')]).toEqual([50000, 60000])
    expect(texts().some((t) => t.includes('od tego czasu'))).toBe(false)
  })
})

describe('R2-12: „Cofnij” odzyskania z kopii zostawia wpisy zmienione od odzyskania', () => {
  const preview = (items: BackupDiffItem[], settings = false): BackupPreview => ({
    path: '/kopie/fi-2026-10-01.zip',
    items,
    added: {},
    settings: { changed: settings, backup: settings ? backupFi : null },
    total: items.length,
    invalid: 0,
    tooNew: false
  })

  it('wpis poprawiony po odzyskaniu zostaje (bez zapisu starej wersji); przywrócony i nietknięty – usunięty znowu', async () => {
    const a = tx({ note: '' })
    const aFromBackup = { ...a, note: 'z kopii', updatedAt: '2026-09-30T10:00:00.000Z' }
    const b = tx({ note: 'usunięta' })
    backup.set(a.id, aFromBackup).set(b.id, b)
    open({ txs: [a] })
    const items: BackupDiffItem[] = [
      { collection: 'transactions', id: a.id, change: 'changed', backup: aFromBackup },
      { collection: 'transactions', id: b.id, change: 'deleted', backup: b }
    ]
    expect(await recover.recoverFromBackup(preview(items), items, false)).toBe(true)
    expect(current(a.id)?.note).toBe('z kopii')
    expect(current(b.id)).toBeDefined()
    data.updateRecord('transactions', a.id, (r) => ({ ...r, note: 'poprawka' }))
    undoOf('Odzyskano z kopii')()
    await settle()
    expect(current(a.id)?.note).toBe('poprawka')
    expect(api.putVersions).not.toHaveBeenCalled()
    expect(current(b.id)).toBeUndefined()
    expect(texts()).toContain('Cofnięte wpisy: 1; zmienione od tego czasu zostają, jak są: 1.')
  })

  it('ustawienia zmienione po odzyskaniu zostają; nic nie zmienione – wszystko wraca jak dotąd', async () => {
    open()
    const fi = data.useData.getState().fi!
    backupFi = { ...fi, settings: { ...fi.settings, import: { ...fi.settings.import, notDuplicates: { 'a|b': AT } } } }
    const none: BackupDiffItem[] = []
    expect(await recover.recoverFromBackup(preview(none, true), none, true)).toBe(true)
    data.updateSettings((f) => ({ ...f, settings: { ...f.settings, import: { ...f.settings.import, notDuplicates: { ...f.settings.import.notDuplicates, 'c|d': AT } } } }))
    undoOf('Odzyskano z kopii')()
    await settle()
    expect(Object.keys(data.useData.getState().fi!.settings.import.notDuplicates).sort()).toEqual(['a|b', 'c|d'])
    expect(api.putVersions).not.toHaveBeenCalled()
    expect(texts()).toContain(NOTHING_BACK)

    // Untouched since: the version from before goes back, as it always did.
    const a = tx({ note: '' })
    const aFromBackup = { ...a, note: 'z kopii' }
    backup.set(a.id, aFromBackup)
    open({ txs: [a] })
    const items: BackupDiffItem[] = [{ collection: 'transactions', id: a.id, change: 'changed', backup: aFromBackup }]
    await recover.recoverFromBackup(preview(items), items, false)
    undoOf('Odzyskano z kopii')()
    await settle()
    expect(current(a.id)?.note).toBe('')
    expect(texts()).toContain('Cofnięto odzyskanie z kopii.')
  })
})

describe('I2-8: „Cofnij” scalenia duplikatów nie nadpisuje zmian zrobionych po scaleniu', () => {
  const group = (keep: Transaction, copy: Transaction): DuplicateGroup => ({ key: `${keep.id}|${copy.id}`, kind: 'manual', keep: keep.id, remove: [copy.id], conflict: false, blocked: null, differs: '' })
  const twin = (key: string) => {
    const keep = tx({ categoryId: FOOD, note: 'obiad', amount: -5000 })
    const copy = tx({ amount: -5000, date: '2026-10-15', bank: bankRow(key) as never })
    return { keep, copy, g: group(keep, copy) }
  }
  const byIdOf = (txs: Transaction[]) => Object.fromEntries(txs.map((t) => [t.id, t]))
  const dockedOn = (d: Docking) => data.useData.getState().records.dockings[d.id]?.record.transactionId

  it('kategoria zmieniona po scaleniu zostaje; kopia nie wraca, dokowanie zostaje przy zachowanej operacji', async () => {
    const x = twin('mbank:aa:0')
    const dk = docking(x.copy)
    open({ txs: [x.keep, x.copy], dockings: [dk] })
    await merge.mergeDuplicates([x.g], byIdOf([x.keep, x.copy]), [dk])
    expect(dockedOn(dk)).toBe(x.keep.id)
    data.updateRecord('transactions', x.keep.id, (r) => ({ ...r, categoryId: FUN }))
    undoOf('Scalono duplikaty')()
    await settle()
    expect(current(x.keep.id)).toMatchObject({ categoryId: FUN, bank: { key: 'mbank:aa:0' } })
    expect(current(x.copy.id)).toBeUndefined()
    expect(api.historyList).not.toHaveBeenCalled()
    expect(dockedOn(dk)).toBe(x.keep.id)
    expect(texts()).toContain(NOTHING_BACK)
  })

  it('dwie grupy, jedna zmieniona: druga cofnięta (z dokowaniem i wpłatą, która pokrywała kopię); wpłata pokrywa zachowaną operację grupy, która zostaje', async () => {
    const x = twin('mbank:bb:0')
    const y = twin('mbank:cc:0')
    const dx = docking(x.copy)
    const dy = docking(y.copy)
    const pay = tx({ kind: 'income', amount: 10000, covers: [x.copy.id, y.copy.id] })
    const all = [x.keep, x.copy, y.keep, y.copy, pay]
    open({ txs: all, dockings: [dx, dy] })
    await merge.mergeDuplicates([x.g, y.g], byIdOf(all), [dx, dy])
    expect(current(pay.id)?.covers).toEqual([x.keep.id, y.keep.id])
    data.updateRecord('transactions', x.keep.id, (r) => ({ ...r, note: 'obiad z Anią' }))
    undoOf('Scalono duplikaty')()
    await settle()
    // The group untouched since: as before the merge – its copy back, its docking on it.
    expect(current(y.keep.id)).toEqual(y.keep)
    expect(dockedOn(dy)).toBe(y.copy.id)
    expect(restored()).toEqual([y.copy.id])
    // The group changed since: stays merged – its copy stays deleted, so the payment covers the kept operation.
    expect(current(x.keep.id)).toMatchObject({ note: 'obiad z Anią', bank: { key: 'mbank:bb:0' } })
    expect(dockedOn(dx)).toBe(x.keep.id)
    expect(current(pay.id)?.covers).toEqual([x.keep.id, y.copy.id])
    expect(texts()).toContain('Cofnięte operacje: 2; zmienione od tego czasu zostają, jak są: 1.')
  })

  it('zapis przed cofnięciem odmawia (czeka decyzja o zmianie z drugiego komputera): nic nie cofnięte – ani operacja, ani dokowanie, ani kopia; po decyzji „Cofnij” cofa całość', async () => {
    const x = twin('mbank:dd:0')
    const dk = docking(x.copy)
    const other = tx({ note: '' })
    open({ txs: [x.keep, x.copy, other], dockings: [dk] })
    await merge.mergeDuplicates([x.g], byIdOf([x.keep, x.copy]), [dk])
    const mergedKeep = current(x.keep.id)
    // An edit here and another computer's change of the same field: a decision waits, `saveFirst` refuses.
    data.updateRecord('transactions', other.id, (r) => ({ ...r, note: 'moja' }))
    data.applyChange({ ...change([{ collection: 'transactions', record: { ...other, note: 'z drugiego', updatedAt: '2026-10-14T11:00:00.000Z', updatedBy: 'DESKTOP' } }]), origin: 'external' })
    expect(remote.useRemote.getState().pending).toHaveLength(1)
    undoOf('Scalono duplikaty')()
    await settle()
    expect(texts()).toContain('Czekają zmiany z drugiego komputera (1) – cofnięcie czeka na Twoją decyzję w otwartym oknie.')
    // Nothing of the undo done: the kept operation as merged, its docking on it, the copy still deleted.
    expect(current(x.keep.id)).toBe(mergedKeep)
    expect(dockedOn(dk)).toBe(x.keep.id)
    expect(current(x.copy.id)).toBeUndefined()
    expect(api.historyList).not.toHaveBeenCalled()
    expect(api.historyRestore).not.toHaveBeenCalled()
    // Decided: „Cofnij” once more takes the whole merge back.
    data.resolveRemoteMany([{ key: remote.useRemote.getState().pending[0]!.key, choice: 'mine' }])
    undoOf('Scalono duplikaty')()
    await settle()
    expect(current(x.keep.id)).toEqual(x.keep)
    expect(dockedOn(dk)).toBe(x.copy.id)
    expect(restored()).toEqual([x.copy.id])
  })
})

describe('R2 G2-1 (T646): „Cofnij” usunięcia – wersja tego usunięcia, nie kopii odrzuconej po nim („Usuń kopię”)', () => {
  /** The record's history after „Usuń kopię”: the copy's version (`fromCopy`) newer than the deletion's own. */
  const afterDiscard = async (_c: string, id: string) => [
    { file: `${id}-kopia.json`, savedAt: '2026-10-14T10:05:00.000Z', savedBy: null, reason: 'delete', fromCopy: true, updatedAt: null },
    { file: `${id}.json`, savedAt: AT, savedBy: null, reason: 'delete', updatedAt: null }
  ]
  const files = () => api.historyRestore.mock.calls.map((c) => (c as unknown[])[2])

  it('jednego (deleteWithUndo), kilku (deleteManyWithUndo) i razem z innym (restoreDeleted)', async () => {
    const a = tx()
    const b = tx()
    const c = tx()
    open({ txs: [a, b, c] })
    api.historyList.mockImplementation(afterDiscard)
    try {
      await actions.deleteWithUndo('transactions', a.id, 'operacja', 'Usunięto: operacja.')
      undoOf('Usunięto: operacja')()
      await settle()
      await actions.deleteManyWithUndo('transactions', [b.id], 'operacje', () => 'Usunięto 1 operację.')
      undoOf('Usunięto 1 operację')()
      await settle()
      await actions.restoreDeleted('transactions', [c.id])
    } finally {
      api.historyList.mockImplementation(listed)
    }
    expect(files()).toEqual([`${a.id}.json`, `${b.id}.json`, `${c.id}.json`])
  })
})

describe('R2 (przegląd G2): „Cofnij” wielu usunięć najpierw przywraca, potem cofa zmiany wywołującego – tylko dla tych, które wróciły', () => {
  const HELD = 'Plik jest zajęty przez inny program.'
  const group = (keep: Transaction, copy: Transaction): DuplicateGroup => ({ key: `${keep.id}|${copy.id}`, kind: 'manual', keep: keep.id, remove: [copy.id], conflict: false, blocked: null, differs: '' })
  const twin = (key: string) => {
    const keep = tx({ categoryId: FOOD, note: 'obiad', amount: -5000 })
    const copy = tx({ amount: -5000, date: '2026-10-15', bank: bankRow(key) as never })
    return { keep, copy, g: group(keep, copy) }
  }
  const byIdOf = (txs: Transaction[]) => Object.fromEntries(txs.map((t) => [t.id, t]))
  const dockedOn = (d: Docking) => data.useData.getState().records.dockings[d.id]?.record.transactionId

  it('scalenie duplikatów: przywrócenie drugiej kopii pada – jej grupa zostaje scalona (dokowanie i wpłata przy zachowanej operacji), pierwsza cofnięta', async () => {
    const x = twin('mbank:ee:0')
    const y = twin('mbank:ff:0')
    const dx = docking(x.copy)
    const dy = docking(y.copy)
    const pay = tx({ kind: 'income', amount: 10000, covers: [x.copy.id, y.copy.id] })
    const all = [x.keep, x.copy, y.keep, y.copy, pay]
    open({ txs: all, dockings: [dx, dy] })
    await merge.mergeDuplicates([x.g, y.g], byIdOf(all), [dx, dy])
    const mergedY = current(y.keep.id)
    refused.add(y.copy.id)
    // The copies come back before anything the merge changed is taken back: the docking still on the kept operation then.
    const seen: Array<string | undefined> = []
    api.historyRestore.mockImplementationOnce(async () => {
      seen.push(dockedOn(dx))
      return null
    })
    undoOf('Scalono duplikaty')()
    await settle()
    expect(seen).toEqual([x.keep.id])
    expect(restored()).toEqual([x.copy.id, y.copy.id])
    expect(texts()).toContain(`Przywrócono 1 z 2: duplikaty operacji. ${HELD}`)
    // The group whose copy came back: as before the merge.
    expect(current(x.keep.id)).toEqual(x.keep)
    expect(dockedOn(dx)).toBe(x.copy.id)
    // The group whose copy did not: still merged – its docking and the payment on the kept operation, never on the copy.
    expect(current(y.keep.id)).toBe(mergedY)
    expect(dockedOn(dy)).toBe(y.keep.id)
    expect(current(pay.id)?.covers).toEqual([x.copy.id, y.keep.id])
  })

  it('łączenie przelewów: druga strona drugiej pary nie wraca – ta para zostaje połączona (pieniądze na drugim koncie nie znikają)', async () => {
    const pair = (amount: number) => {
      const keep = tx({ kind: 'transfer', amount: -amount, counterAccountId: XTB_WALLET_ACCOUNT_ID, note: '' })
      const drop = tx({ kind: 'transfer', amount, accountId: XTB_WALLET_ACCOUNT_ID, counterAccountId: MBANK_ACCOUNT_ID })
      return { kind: 'pair' as const, keep, drop }
    }
    const a = pair(5000)
    const b = pair(7000)
    open({ txs: [a.keep, a.drop, b.keep, b.drop] })
    await transfers.joinTransfers([a as never, b as never])
    const joinedB = current(b.keep.id)
    expect(joinedB?.bothSides).toBe(true)
    refused.add(b.drop.id)
    undoOf('Połączono 2 przelewy')()
    await settle()
    expect(restored()).toEqual([a.drop.id, b.drop.id])
    expect(current(a.keep.id)).toEqual(a.keep)
    expect(current(b.keep.id)).toBe(joinedB)
    expect(texts()).toContain(`Przywrócono 1 z 2: przelewy między kontami. ${HELD}`)
  })

  it('usunięcie zaznaczonych: druga operacja nie wraca – jej dokowanie zostaje usunięte, wpłata jej nie pokrywa', async () => {
    const a = tx({ counterparty: 'A' })
    const b = tx({ counterparty: 'B' })
    const da = docking(a)
    const db = docking(b)
    const pay = tx({ kind: 'income', amount: 2000, covers: [a.id, b.id] })
    open({ txs: [a, b, pay], dockings: [da, db] })
    await ops.applyBulk(ops.bulkPlanOf([a.id, b.id], { kind: 'delete' }))
    expect(current(pay.id)?.covers).toEqual([])
    refused.add(b.id)
    undoOf('Usunięto 2 operacje')()
    await settle()
    expect(restored()).toEqual([a.id, b.id, da.id])
    expect(current(pay.id)?.covers).toEqual([a.id])
    expect(texts()).toContain(`Przywrócono 1 z 2: operacje. ${HELD}`)
  })
})

describe('R3 (przegląd G2): grupa wraca cała albo wcale, decyzja raz przed przywróceniem, przerwanie w połowie mówi, ile wróciło', () => {
  const HELD = 'Plik jest zajęty przez inny program.'
  const byIdOf = (txs: Transaction[]) => Object.fromEntries(txs.map((t) => [t.id, t]))
  /** A kept operation with its copies (each its own bank row) and their group. */
  const trio = (key: string, n = 2) => {
    const keep = tx({ categoryId: FOOD, note: 'obiad', amount: -5000 })
    const copies = Array.from({ length: n }, (_, i) => tx({ amount: -5000, date: '2026-10-15', bank: bankRow(`${key}:${i}`) as never }))
    const g: DuplicateGroup = { key: `${keep.id}|${copies.map((c) => c.id).join('|')}`, kind: 'manual', keep: keep.id, remove: copies.map((c) => c.id), conflict: false, blocked: null, differs: '' }
    for (const c of copies) versions.set(c.id, c)
    return { keep, copies, g }
  }
  const pair = (amount: number) => {
    const keep = tx({ kind: 'transfer', amount: -amount, counterAccountId: XTB_WALLET_ACCOUNT_ID, note: '' })
    const drop = tx({ kind: 'transfer', amount, accountId: XTB_WALLET_ACCOUNT_ID, counterAccountId: MBANK_ACCOUNT_ID })
    versions.set(drop.id, drop)
    return { kind: 'pair' as const, keep, drop }
  }

  it('scalenie: druga kopia grupy nie wraca (plik zajęty) – pierwsza usunięta znowu, grupa zostaje scalona (wydatek raz); toast mówi, ile wróciło', async () => {
    const x = trio('mbank:gg')
    const [c1, c2] = x.copies as [Transaction, Transaction]
    open({ txs: [x.keep, c1, c2] })
    await merge.mergeDuplicates([x.g], byIdOf([x.keep, c1, c2]), [])
    const merged = current(x.keep.id)
    refused.add(c2.id)
    undoOf('Scalono duplikaty')()
    await settle()
    expect(restored()).toEqual([c1.id, c2.id])
    // The copy that came back goes again (an ordinary deletion – kept in the history as the merge's own).
    expect(api.deleteRecords).toHaveBeenLastCalledWith('transactions', [c1.id], undefined)
    expect(current(c1.id)).toBeUndefined()
    expect(current(c2.id)).toBeUndefined()
    expect(current(x.keep.id)).toBe(merged)
    expect(texts()).toContain(`Przywrócono 0 z 2: duplikaty operacji. ${HELD}`)
  })

  it('scalenie: kopia bez wersji w historii – reszta jej grupy usunięta znowu, grupa zostaje scalona; druga grupa wraca cała', async () => {
    const x = trio('mbank:hh')
    const y = trio('mbank:ii', 1)
    const [c1, c2] = x.copies as [Transaction, Transaction]
    const all = [x.keep, c1, c2, y.keep, ...y.copies]
    open({ txs: all })
    await merge.mergeDuplicates([x.g, y.g], byIdOf(all), [])
    const merged = current(x.keep.id)
    noHistory.add(c2.id)
    undoOf('Scalono duplikaty')()
    await settle()
    expect(restored()).toEqual([c1.id, y.copies[0]!.id])
    expect(api.deleteRecords).toHaveBeenLastCalledWith('transactions', [c1.id], undefined)
    expect(current(c1.id)).toBeUndefined()
    expect(current(x.keep.id)).toBe(merged)
    // The other group: as before the merge.
    expect(current(y.keep.id)).toEqual(y.keep)
    expect(current(y.copies[0]!.id)).toEqual(y.copies[0])
    expect(texts()).toContain('Przywrócono 1 z 3: duplikaty operacji.')
  })

  it('zmiana w trakcie przywracania (okno IPC): decyzja zapadła przed – scalenie i połączenie cofnięte, kopia i druga strona nie stoją obok scalonej operacji', async () => {
    const x = trio('mbank:jj', 1)
    open({ txs: [x.keep, ...x.copies] })
    await merge.mergeDuplicates([x.g], byIdOf([x.keep, ...x.copies]), [])
    api.historyRestore.mockImplementationOnce(async (c: string, id: string, file: string) => {
      data.updateRecord('transactions', x.keep.id, (r) => ({ ...r, note: 'w trakcie' }))
      return restore(c, id, file)
    })
    undoOf('Scalono duplikaty')()
    await settle()
    expect(current(x.copies[0]!.id)).toEqual(x.copies[0])
    expect(current(x.keep.id)).toEqual(x.keep)

    const p = pair(20000)
    open({ txs: [p.keep, p.drop] })
    await transfers.joinTransfers([p as never])
    api.historyRestore.mockImplementationOnce(async (c: string, id: string, file: string) => {
      data.updateRecord('transactions', p.keep.id, (r) => ({ ...r, note: 'w trakcie' }))
      return restore(c, id, file)
    })
    undoOf('Przelew połączony')()
    await settle()
    expect(current(p.drop.id)).toEqual(p.drop)
    expect(current(p.keep.id)).toEqual(p.keep)
  })

  it('odczyt historii pada w połowie (folder zniknął): pary, których druga strona wróciła, cofnięte; reszta połączona; toast z liczbą, bez nieobsłużonego błędu', async () => {
    const a = pair(5000)
    const b = pair(7000)
    open({ txs: [a.keep, a.drop, b.keep, b.drop] })
    await transfers.joinTransfers([a as never, b as never])
    const joinedB = current(b.keep.id)
    api.historyList.mockImplementationOnce(listed).mockImplementationOnce(async () => {
      throw new Error('Folder danych jest niedostępny.')
    })
    undoOf('Połączono 2 przelewy')()
    await settle()
    expect(current(a.keep.id)).toEqual(a.keep)
    expect(current(a.drop.id)).toEqual(a.drop)
    expect(current(b.keep.id)).toBe(joinedB)
    expect(current(b.drop.id)).toBeUndefined()
    expect(texts()).toContain('Przywrócono 1 z 2: przelewy między kontami. Folder danych jest niedostępny.')
  })

  it('część wywołującego pada: błąd powiedziany, toast przywrócenia i tak – bez nieobsłużonego błędu', async () => {
    const a = tx()
    versions.set(a.id, a)
    open({ txs: [a] })
    await actions.deleteManyWithUndo('transactions', [a.id], 'operacje', () => 'Usunięto 1 operację.', () => ({
      back: async () => {
        throw new Error('Nie udało się cofnąć zmian.')
      }
    }))
    undoOf('Usunięto 1 operację')()
    await settle()
    expect(current(a.id)).toEqual(a)
    expect(texts()).toEqual(expect.arrayContaining(['Nie udało się cofnąć zmian.', 'Przywrócono: operacje.']))
  })

  it('usunięcie zaznaczonych: wpłata wraca, pokrywana operacja nie (brak wersji w historii) – wpłata nie pokrywa operacji, której nie ma', async () => {
    const a = tx({ counterparty: 'A' })
    const other = tx({ counterparty: 'C' })
    const pay = tx({ kind: 'income', amount: 2000, covers: [a.id, other.id] })
    open({ txs: [a, other, pay] })
    await ops.applyBulk(ops.bulkPlanOf([a.id, pay.id], { kind: 'delete' }))
    versions.set(pay.id, pay)
    noHistory.add(a.id)
    undoOf('Usunięto 2 operacje')()
    await settle()
    expect(current(a.id)).toBeUndefined()
    expect(current(pay.id)?.covers).toEqual([other.id])
    expect(texts()).toContain('Przywrócono 1 z 2: operacje.')
  })
})
