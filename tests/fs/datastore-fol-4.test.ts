// FOL-4 (correctness review 22.12.2026): a version of the history a newer version of the app kept (schemaVersion above
// SCHEMA_VERSION) is read-only – never made current with this version's stamp, as a backup's is not (restore.ts).
import { promises as fs } from 'node:fs'
import { join } from 'node:path'
import { afterEach, expect, it } from 'vitest'
import { DataStore, NewerFileError } from '../../src/main/datastore/store'
import { createDefaultSettings } from '@shared/defaults'
import { SCHEMA_VERSION } from '@shared/schema'
import { CREATED, sampleTransaction, tempDir } from './helpers'

const dirs: string[] = []

afterEach(async () => {
  for (const d of dirs.splice(0)) await fs.rm(d, { recursive: true, force: true })
})

async function openStore() {
  const tmp = tempDir('fi-fol4-')
  dirs.push(tmp)
  const root = join(tmp, 'dane')
  await DataStore.initialize(root, createDefaultSettings(CREATED))
  const store = new DataStore(root, { machineName: 'PC-A' })
  await store.open()
  return { root, store }
}

/** A version kept in the history by another computer (`record` as it wrote it). */
async function keptVersion(root: string, kind: string, id: string, record: Record<string, unknown>): Promise<string> {
  const dir = join(root, '.history', kind, id)
  await fs.mkdir(dir, { recursive: true })
  const file = '20260301T100000000Z_edit_ab12.json'
  await fs.writeFile(join(dir, file), `${JSON.stringify({ savedAt: '2026-03-01T10:00:00.000Z', savedBy: 'PC-B', reason: 'edit', record }, null, 2)}\n`)
  return file
}

it('FOL-4: wersji rekordu z historii w nowszym formacie nie da się przywrócić – plik zostaje nietknięty', async () => {
  const { root, store } = await openStore()
  const { entry } = await store.saveRecord('transactions', sampleTransaction({ note: 'obecna' }))
  const id = entry.record.id
  const file = await keptVersion(root, 'transactions', id, { ...entry.record, schemaVersion: SCHEMA_VERSION + 1, note: 'z nowszej wersji', updatedBy: 'PC-B' })
  expect((await store.historyList('transactions', id)).map((e) => e.file)).toContain(file)

  const error = await store.historyRestore('transactions', id, file).then(
    () => null,
    (e: unknown) => e
  )
  expect(error).toBeInstanceOf(NewerFileError)
  expect((error as Error).message).toMatch(/nowsza wersja aplikacji.*nie przywróci/)
  const onDisk = JSON.parse(await fs.readFile(join(root, ...entry.relPath.split('/')), 'utf8')) as { note: string; schemaVersion: number }
  expect(onDisk).toMatchObject({ note: 'obecna', schemaVersion: SCHEMA_VERSION })
  // Nothing kept for a restore that did not happen.
  expect((await store.historyList('transactions', id)).filter((e) => e.reason === 'restore')).toEqual([])
})

it('FOL-4: ustawień z historii w nowszym formacie też nie – fi.json zostaje', async () => {
  const { root, store } = await openStore()
  const f = (await store.snapshot()).fi
  const file = await keptVersion(root, 'fi', f.id, { ...f, schemaVersion: SCHEMA_VERSION + 1, settings: { ...f.settings, shipName: 'Z nowszej' } })
  await expect(store.historyRestore('fi', f.id, file)).rejects.toBeInstanceOf(NewerFileError)
  const onDisk = JSON.parse(await fs.readFile(join(root, 'fi.json'), 'utf8')) as { schemaVersion: number; settings: { shipName: string } }
  expect(onDisk.settings.shipName).not.toBe('Z nowszej')
  expect(store.fi.settings.shipName).not.toBe('Z nowszej')
})

it('FOL-4: wersja w obecnym formacie dalej wraca (kontrola)', async () => {
  const { root, store } = await openStore()
  const { entry } = await store.saveRecord('transactions', sampleTransaction({ note: 'obecna' }))
  const id = entry.record.id
  const file = await keptVersion(root, 'transactions', id, { ...entry.record, note: 'dawna', updatedBy: 'PC-B' })
  await store.historyRestore('transactions', id, file)
  const onDisk = JSON.parse(await fs.readFile(join(root, ...entry.relPath.split('/')), 'utf8')) as { note: string; schemaVersion: number; updatedBy: string }
  expect(onDisk).toMatchObject({ note: 'dawna', schemaVersion: SCHEMA_VERSION, updatedBy: 'PC-A' })
})
