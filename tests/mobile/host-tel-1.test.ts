// TEL-1 (correctness review 22.12.2026): operacja z banku usunięta na komputerze była nieznana telefonowi (lustro bez
// `.history/`) – „Dodaj ze zrzutu ekranu” na telefonie (runImport → readDeletedBank → historyDeleted) nie zatrzymywało jej
// wiersza (T39). Lustro bierze teraz z historii same usunięcia rekordów (`deletionKept`); reszta historii zostaje przy
// urządzeniu. Kierunek telefon → komputer działał (telefon wysyła swoje pliki `.history/`).
import { describe, expect, it } from 'vitest'
import { DataStore } from '../../src/main/datastore/store'
import { PhoneHost, type KeyValue, type Notifications } from '../../src/mobile/host/host'
import { useVfs } from '../../src/mobile/node/fs'
import { MemoryPersistence, Vfs } from '../../src/mobile/vfs/vfs'
import { MemorySyncPersistence } from '../../src/mobile/sync/state'
import { GraphClient } from '../../src/mobile/sync/graph'
import { MIRROR, MIRROR_RULES, MIRROR_RULES_KEY, SyncEngine, absOf, deletionKept, mirrored } from '../../src/mobile/sync/engine'
import { createDefaultSettings } from '@shared/defaults'
import { deletedBankRows, type DeletedVersion } from '@shared/import/deleted'
import { newId } from '@shared/ids'
import { recordRelPath } from '@shared/paths'
import { serializeRecord } from '@shared/records'
import { MBANK_ACCOUNT_ID, SCHEMA_VERSION, transactionSchema, type Transaction } from '@shared/schema'
import { FakeDrive } from './fakeGraph'

const CREATED = '2026-12-01T00:00:00.000Z'
const FOLDER = 'FinancialIntel'
const PC = '/pc'
const BANK_KEY = 'mbank:2026-12-15:-12000:sklep-abc'

function memoryKv(): KeyValue {
  const d = new Map<string, string>()
  return { get: async (k) => d.get(k) ?? null, set: async (k, v) => void d.set(k, v), remove: async (k) => void d.delete(k) }
}
const notifications = (): Notifications => ({ show: async () => undefined, onTap: () => undefined })

function bankTx(): Transaction {
  return transactionSchema.parse({
    schemaVersion: SCHEMA_VERSION,
    id: newId(),
    createdAt: CREATED,
    updatedAt: CREATED,
    updatedBy: 'DOM-PC',
    date: '2026-12-15',
    accountId: MBANK_ACCOUNT_ID,
    amount: -12000,
    note: '',
    bank: { key: BANK_KEY, counterparty: 'Sklep ABC', description: 'Sklep ABC', operation: 'Zakup przy użyciu karty', importedAt: CREATED }
  })
}

it('TEL-1: operacja usunięta na komputerze jest na telefonie wśród usuniętych (T39 chroni „Dodaj ze zrzutu ekranu”)', async () => {
  const t = bankTx()
  const enc = new TextEncoder()

  // The computer: its data store (the same code) deletes the bank's operation – its last version goes to `.history/`.
  const pcFiles = new Vfs(new MemoryPersistence())
  await pcFiles.load()
  useVfs(pcFiles)
  await pcFiles.mkdir(`${PC}/transactions/2026`, { recursive: true })
  await pcFiles.writeFile(`${PC}/fi.json`, enc.encode(serializeRecord('fi', createDefaultSettings(CREATED))))
  await pcFiles.writeFile(`${PC}/${recordRelPath('transactions', t)}`, enc.encode(serializeRecord('transactions', t)))
  const pc = new DataStore(PC, { machineName: 'DOM-PC' })
  await pc.open()
  await pc.deleteRecords('transactions', [t.id], 'delete')
  await pc.idle()
  // On the computer the deletion is known (T39 works there).
  expect((await pc.historyDeleted('transactions')).map((d) => d.id)).toEqual([t.id])

  // OneDrive: the computer's folder as OneDrive syncs it (records, settings, `.history/`).
  const drive = new FakeDrive()
  for (const abs of pcFiles.files()) {
    const data = pcFiles.get(abs)?.data
    if (data && !abs.includes('.tmp-')) drive.put(`${FOLDER}/${abs.slice(PC.length + 1)}`, data)
  }
  expect(drive.files(FOLDER).some((p) => p.startsWith(`.history/transactions/${t.id}/`) && p.includes('_delete_'))).toBe(true)

  // The phone: its mirror pulled from OneDrive, the computer's data store over it (`PhoneHost`).
  const vfs = new Vfs(new MemoryPersistence(), { synced: (p) => p.startsWith(`${MIRROR}/`) })
  await vfs.load()
  useVfs(vfs)
  const graph = new GraphClient({ http: drive.http, token: async () => drive.token, renew: async () => false, base: drive.base, sleep: async () => undefined })
  const host = new PhoneHost({ version: '1.26.0', kv: memoryKv(), notifications: notifications(), openUrl: async () => undefined })
  const engine = new SyncEngine({ vfs, graph, state: new MemorySyncPersistence(), rootId: drive.find(FOLDER)!.id, apply: host.applyExternal })
  await engine.init()
  await engine.pull()
  const snap = await host.open()
  expect(snap.records.transactions.some((x) => x.record.id === t.id)).toBe(false)

  // What the phone's import reads (`readDeletedBank` → `api.historyDeleted('transactions')` → `deletedBankRows`).
  const deleted = (await host.api.historyDeleted('transactions')) as DeletedVersion[]
  const { keys } = deletedBankRows(deleted, [], new Set())
  await host.close()
  // Expected: the computer's deletion is known – its row stays out of a screenshot's import on the phone.
  expect(deleted.map((d) => d.id)).toContain(t.id)
  expect(keys.has(BANK_KEY)).toBe(true)
})

describe('TEL-1: lustro telefonu bierze z historii tylko usunięcia rekordów', () => {
  it('usunięcie i cofnięcie rekordu kolekcji – tak; inne wersje, ustawienia, pliki ukryte i nie-JSON – nie', () => {
    const id = '01K5D000000000000000000001'
    expect(deletionKept(`.history/transactions/${id}/20261215T101010123Z_delete_ab12.json`)).toBe(true)
    expect(deletionKept(`.history/balances/${id}/20261215T101010123Z_undo_ab12.json`)).toBe(true)
    expect(mirrored(`.history/transactions/${id}/20261215T101010123Z_delete_ab12.json`)).toBe(true)
    // Versions of an edit, a merge, a restore – each device's own reading of the history.
    expect(mirrored(`.history/transactions/${id}/20261215T101010123Z_edit_ab12.json`)).toBe(false)
    expect(mirrored(`.history/transactions/${id}/20261215T101010123Z_restore_ab12.json`)).toBe(false)
    // The settings' history, an unknown folder, a hidden file, a temp file, deeper paths – none.
    expect(mirrored('.history/fi/fi/20261215T101010123Z_delete_ab12.json')).toBe(false)
    expect(mirrored(`.history/notatki/${id}/20261215T101010123Z_delete_ab12.json`)).toBe(false)
    expect(mirrored(`.history/transactions/${id}/.20261215T101010123Z_delete_ab12.json`)).toBe(false)
    expect(mirrored(`.history/transactions/${id}/.a_delete_b.json.tmp-12`)).toBe(false)
    expect(mirrored(`.history/transactions/${id}/x/20261215T101010123Z_delete_ab12.json`)).toBe(false)
    expect(mirrored(`.history/transactions/${id}/20261215T101010123Z_delete_ab12.txt`)).toBe(false)
  })
})

describe('TEL-1 (przegląd R1): telefon skonfigurowany przed poszerzeniem lustra', () => {
  it('pierwsza synchronizacja po aktualizacji listuje folder w całości – usunięcie sprzed niej trafia na telefon', async () => {
    // OneDrive: the folder and a computer's deletion of long ago in its history.
    const enc = new TextEncoder()
    const drive = new FakeDrive()
    const gone = bankTx()
    const historyRel = `.history/transactions/${gone.id}/20261210T101010123Z_delete_ab12.json`
    drive.put(`${FOLDER}/fi.json`, enc.encode(serializeRecord('fi', createDefaultSettings(CREATED))))
    drive.put(`${FOLDER}/${historyRel}`, enc.encode(JSON.stringify({ savedAt: CREATED, savedBy: 'DOM-PC', reason: 'delete', record: gone }, null, 2)))

    const vfs = new Vfs(new MemoryPersistence(), { synced: (p) => p.startsWith(`${MIRROR}/`) })
    await vfs.load()
    useVfs(vfs)
    const state = new MemorySyncPersistence()
    const graph = new GraphClient({ http: drive.http, token: async () => drive.token, renew: async () => false, base: drive.base, sleep: async () => undefined })
    const engine = () => new SyncEngine({ vfs, graph, state, rootId: drive.find(FOLDER)!.id })
    const first = engine()
    await first.init()
    await first.pull()
    expect(vfs.get(absOf(historyRel))?.data).toBeDefined()

    // The phone as a version before the wider rules left it: the deletion never brought (the delta link past it), no mark of
    // the rules – a fresh whole list too (no daily one is due).
    await vfs.applyRemote(absOf(historyRel), null, null)
    await state.set(MIRROR_RULES_KEY, undefined)
    const link = await state.get<string>('deltaLink')
    expect(link).toBeTruthy()

    // After the update: the first sync lists the folder whole – the deletion comes.
    const after = engine()
    await after.init()
    expect(await state.get('deltaLink')).toBeUndefined()
    await after.pull()
    expect(vfs.get(absOf(historyRel))?.data).toBeDefined()
    expect(await state.get(MIRROR_RULES_KEY)).toBe(MIRROR_RULES)

    // Once: the next start keeps the delta link.
    const kept = await state.get<string>('deltaLink')
    expect(kept).toBeTruthy()
    await engine().init()
    expect(await state.get('deltaLink')).toBe(kept)
  })
})
