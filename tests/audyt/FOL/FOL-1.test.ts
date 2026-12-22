// bug FOL-1: „Zachowaj kopię” nadpisuje oryginał, choć jego wersja nie trafiła do historii (folder .history chwilowo niezapisywalny)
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

it.fails('FOL-1: po „Zachowaj kopię” wersja oryginału jest w historii albo decyzja zostaje odrzucona (oryginał nietknięty)', async () => {
  const tmp = mkdtempSync(join(tmpdir(), 'fi-fol1-'))
  dirs.push(tmp)
  const root = join(tmp, 'dane')
  await DataStore.initialize(root, createDefaultSettings(CREATED))
  const trashed: string[] = []
  const store = new DataStore(root, {
    machineName: 'PC-A',
    trash: async (p) => {
      trashed.push(p)
      await fs.rm(p, { force: true })
    }
  })
  await store.open()
  const { entry } = await store.saveRecord('transactions', sampleTransaction({ note: 'wersja B (oryginał)' }))
  const id = entry.record.id
  const canonicalAbs = join(root, ...entry.relPath.split('/'))
  // The conflict copy from the cloud.
  const copyRel = entry.relPath.replace('.json', '-LAPTOP.json')
  await fs.writeFile(join(root, ...copyRel.split('/')), `${JSON.stringify({ ...entry.record, note: 'wersja kopii', updatedBy: 'LAPTOP' }, null, 2)}\n`)
  await store.refresh()

  // The history of transactions cannot take a new file for a moment (here: its folder is a file – ENOTDIR,
  // like the B112 test of the deletion).
  const histDir = join(root, '.history', 'transactions')
  await fs.rm(histDir, { recursive: true, force: true })
  await fs.mkdir(join(root, '.history'), { recursive: true })
  await fs.writeFile(histDir, 'x')

  const refused = await store.resolveConflict(copyRel, 'copy').then(
    () => false,
    () => true
  )

  // The history back – what is kept there now can be read.
  await fs.rm(histDir, { force: true })
  const onDisk = JSON.parse(await fs.readFile(canonicalAbs, 'utf8')) as { note: string }
  const versions = await store.historyList('transactions', id)
  const notes: string[] = []
  for (const v of versions) notes.push(((await store.historyRead('transactions', id, v.file)) as { note: string }).note)

  // Correct: either the decision was refused and the original left as it was, or the original's version is in the history.
  const originalKept = onDisk.note === 'wersja B (oryginał)' || notes.includes('wersja B (oryginał)')
  expect({ refused, onDisk: onDisk.note, history: notes, originalKept }).toMatchObject({ originalKept: true })
})
