// TSY-1 (correctness review 22.12.2026): przeniesienia ze zmiany nazwy folderu idą przed usunięciami liczonymi po starych ścieżkach – plik usunięty (albo przeniesiony) na OneDrive zostaje na telefonie pod nową nazwą folderu
import { expect, it } from 'vitest'
import { useVfs } from '../../src/mobile/node/fs'
import { MemoryPersistence, Vfs } from '../../src/mobile/vfs/vfs'
import { MemorySyncPersistence } from '../../src/mobile/sync/state'
import { GraphClient } from '../../src/mobile/sync/graph'
import { MIRROR, SyncEngine } from '../../src/mobile/sync/engine'
import { createDefaultSettings } from '../../src/shared/defaults'
import { newId } from '../../src/shared/ids'
import { recordRelPath } from '../../src/shared/paths'
import { serializeRecord } from '../../src/shared/records'
import { MBANK_ACCOUNT_ID, SCHEMA_VERSION, transactionSchema, type Transaction } from '../../src/shared/schema'
import { FakeDrive } from './fakeGraph'

const CREATED = '2026-01-01T00:00:00.000Z'
const FOLDER = 'FinancialIntel'
const dec = new TextDecoder()

function tx(): Transaction {
  return transactionSchema.parse({ schemaVersion: SCHEMA_VERSION, id: newId(), createdAt: CREATED, updatedAt: CREATED, updatedBy: 'DOM-PC', date: '2026-03-16', accountId: MBANK_ACCOUNT_ID, amount: -4599, note: '' })
}

async function setup() {
  const drive = new FakeDrive()
  const t = tx()
  drive.put(`${FOLDER}/fi.json`, serializeRecord('fi', createDefaultSettings(CREATED)))
  drive.put(`${FOLDER}/${recordRelPath('transactions', t)}`, serializeRecord('transactions', t))
  const vfs = new Vfs(new MemoryPersistence(), { synced: (p) => p.startsWith(`${MIRROR}/`) })
  await vfs.load()
  useVfs(vfs)
  const state = new MemorySyncPersistence()
  const rootId = drive.find(FOLDER)!.id
  const graph = new GraphClient({ http: drive.http, token: async () => drive.token, renew: async () => false, base: drive.base, sleep: async () => undefined })
  const engine = new SyncEngine({ vfs, graph, state, rootId, now: () => new Date('2026-10-21T10:15:00.000Z') })
  await engine.init()
  const local = (rel: string): string | null => {
    const e = vfs.get(`${MIRROR}/${rel}`)
    return e?.data ? dec.decode(e.data) : null
  }
  return { drive, vfs, engine, t, local }
}

it('TSY-1: plik usunięty na OneDrive w tej samej delcie co zmiana nazwy jego folderu znika też z telefonu', async () => {
  const { drive, engine, t, local } = await setup()
  await engine.pull()
  const rel = recordRelPath('transactions', t)
  expect(local(rel)).not.toBeNull()

  // In one interval of the sync: the folder renamed (OneDrive on the web), then the file in it removed.
  const renamed = rel.replace('transactions/2026/', 'transactions/2026-stare/')
  drive.rename(`${FOLDER}/transactions/2026`, `${FOLDER}/transactions/2026-stare`)
  drive.remove(`${FOLDER}/${renamed}`)
  expect(drive.files(FOLDER)).not.toContain(renamed)

  await engine.pull()
  expect(local(rel)).toBeNull()
  // The file is gone from OneDrive – the phone must not keep it under the folder's new name.
  expect(local(renamed)).toBeNull()
})

it('TSY-1: plik przeniesiony do innego folderu w tej samej delcie co zmiana nazwy jego folderu ma na telefonie jedną kopię', async () => {
  const { drive, vfs, engine, t, local } = await setup()
  await engine.pull()
  const rel = recordRelPath('transactions', t)
  const renamed = rel.replace('transactions/2026/', 'transactions/2026-stare/')
  const elsewhere = rel.replace('transactions/2026/', 'transactions/2027/')
  drive.rename(`${FOLDER}/transactions/2026`, `${FOLDER}/transactions/2026-stare`)
  drive.rename(`${FOLDER}/${renamed}`, `${FOLDER}/${elsewhere}`)
  expect(drive.files(FOLDER).filter((p) => p.includes(t.id))).toEqual([elsewhere])

  await engine.pull()
  expect(local(elsewhere)).not.toBeNull()
  // One OneDrive item – one file in the mirror (no stale twin under the renamed folder with the same item id).
  const twins = vfs.entriesUnder(MIRROR).filter((e) => e.data && e.path.includes(t.id))
  expect(twins.map((e) => e.path)).toEqual([`${MIRROR}/${elsewhere}`])
  expect(local(renamed)).toBeNull()
})

it('TSY-1: plik w folderze przeniesionym z folderu usuniętego w tej samej delcie zostaje na telefonie pod nową ścieżką', async () => {
  const { drive, engine, t, local } = await setup()
  // transactions/2026/B/x.json – folder B in the year's folder.
  const name = `2026-03-16_${t.id}.json`
  drive.put(`${FOLDER}/transactions/2026/B/${name}`, serializeRecord('transactions', t))
  drive.remove(`${FOLDER}/${recordRelPath('transactions', t)}`)
  await engine.pull()
  expect(local(`transactions/2026/B/${name}`)).not.toBeNull()

  // In one interval: B moved out to transactions/2027/B, then transactions/2026 removed.
  drive.rename(`${FOLDER}/transactions/2026/B`, `${FOLDER}/transactions/2027/B`)
  drive.remove(`${FOLDER}/transactions/2026`)
  expect(drive.files(FOLDER).filter((p) => p.includes(t.id))).toEqual([`transactions/2027/B/${name}`])

  await engine.pull()
  // The file lives on OneDrive under its folder's new place – so on the phone.
  expect(local(`transactions/2027/B/${name}`)).not.toBeNull()
  expect(local(`transactions/2026/B/${name}`)).toBeNull()
})

it('TSY-1: plik z podfolderu usuniętego w tej samej delcie co zmiana nazwy jego przodka znika też z telefonu', async () => {
  const { drive, engine, t, local } = await setup()
  const name = `2026-03-16_${t.id}.json`
  drive.put(`${FOLDER}/transactions/2026/D/${name}`, serializeRecord('transactions', t))
  drive.remove(`${FOLDER}/${recordRelPath('transactions', t)}`)
  await engine.pull()
  expect(local(`transactions/2026/D/${name}`)).not.toBeNull()

  // In one interval: the year's folder renamed, then its subfolder D removed (OneDrive reports only the folder's removal).
  drive.rename(`${FOLDER}/transactions/2026`, `${FOLDER}/transactions/2026-stare`)
  drive.remove(`${FOLDER}/transactions/2026-stare/D`)
  expect(drive.files(FOLDER).filter((p) => p.includes(t.id))).toEqual([])

  await engine.pull()
  expect(local(`transactions/2026/D/${name}`)).toBeNull()
  expect(local(`transactions/2026-stare/D/${name}`)).toBeNull()
})
