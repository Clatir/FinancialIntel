// bug FOL-4: przywrócenie z historii wersji zapisanej przez nowszą aplikację (schemaVersion > SCHEMA_VERSION) zapisuje ją ze stemplem obecnego formatu
import { mkdtempSync, promises as fs } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, expect, it } from 'vitest'
import { DataStore } from '../../../src/main/datastore/store'
import { createDefaultSettings } from '../../../src/shared/defaults'
import { newId } from '../../../src/shared/ids'
import { MBANK_ACCOUNT_ID, SCHEMA_VERSION, transactionSchema, type Transaction } from '../../../src/shared/schema'

const CREATED = '2026-01-01T00:00:00.000Z'
const dirs: string[] = []

afterEach(async () => {
  for (const d of dirs.splice(0)) await fs.rm(d, { recursive: true, force: true })
})

function sampleTransaction(over: Partial<Transaction> = {}): Transaction {
  return transactionSchema.parse({
    schemaVersion: SCHEMA_VERSION,
    id: newId(),
    createdAt: CREATED,
    updatedAt: CREATED,
    date: '2026-03-16',
    accountId: MBANK_ACCOUNT_ID,
    amount: -4599,
    note: '',
    ...over
  })
}

it.fails('FOL-4: wersji z historii w nowszym formacie nie da się przywrócić (jak kopii zapasowej – tylko do odczytu)', async () => {
  const tmp = mkdtempSync(join(tmpdir(), 'fi-fol4-'))
  dirs.push(tmp)
  const root = join(tmp, 'dane')
  await DataStore.initialize(root, createDefaultSettings(CREATED))
  const store = new DataStore(root, { machineName: 'PC-A' })
  await store.open()
  const { entry } = await store.saveRecord('transactions', sampleTransaction({ note: 'obecna' }))
  const id = entry.record.id
  // A version kept in the history by a newer app (a format one step ahead – synthetic).
  const newer = SCHEMA_VERSION + 1
  const dir = join(root, '.history', 'transactions', id)
  await fs.mkdir(dir, { recursive: true })
  const file = '20260301T100000000Z_edit_ab12.json'
  const body = {
    savedAt: '2026-03-01T10:00:00.000Z',
    savedBy: 'PC-B',
    reason: 'edit',
    record: { ...entry.record, schemaVersion: newer, note: 'z nowszej wersji', updatedBy: 'PC-B' }
  }
  await fs.writeFile(join(dir, file), `${JSON.stringify(body, null, 2)}\n`)
  expect((await store.historyList('transactions', id)).map((e) => e.file)).toContain(file)

  const refused = await store.historyRestore('transactions', id, file).then(
    () => false,
    () => true
  )
  const onDisk = JSON.parse(await fs.readFile(join(root, ...entry.relPath.split('/')), 'utf8')) as { note: string; schemaVersion: number }

  // Correct: refused (a newer format is read-only) – never written by this version as a record of its own format.
  expect({ refused, note: onDisk.note, schemaVersion: onDisk.schemaVersion }).toEqual({ refused: true, note: 'obecna', schemaVersion: SCHEMA_VERSION })
})
