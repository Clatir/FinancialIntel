// FOL-1 (correctness review 22.12.2026): „Zachowaj kopię”, „Scal” and a version made current again never overwrite the
// file whose version did not go to the history (the history folder not writable for a moment) – refused, as a deletion
// is (B112).
import { promises as fs } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { DataStore } from '../../src/main/datastore/store'
import { createDefaultSettings } from '@shared/defaults'
import { CREATED, sampleTransaction, tempDir } from './helpers'

const dirs: string[] = []

afterEach(async () => {
  vi.restoreAllMocks()
  for (const d of dirs.splice(0)) await fs.rm(d, { recursive: true, force: true })
})

async function conflictFixture() {
  const tmp = tempDir('fi-fol1-')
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
  const copyAbs = join(root, ...copyRel.split('/'))
  await fs.writeFile(copyAbs, `${JSON.stringify({ ...entry.record, note: 'wersja kopii', updatedBy: 'LAPTOP' }, null, 2)}\n`)
  await store.refresh()
  // The history of transactions cannot take a new file for a moment (here: its folder is a file – ENOTDIR, like the B112
  // test of the deletion).
  const histDir = join(root, '.history', 'transactions')
  const blockHistory = async () => {
    await fs.rm(histDir, { recursive: true, force: true })
    await fs.mkdir(join(root, '.history'), { recursive: true })
    await fs.writeFile(histDir, 'x')
  }
  const unblockHistory = () => fs.rm(histDir, { force: true })
  const notesKept = async () => {
    const notes: string[] = []
    for (const v of await store.historyList('transactions', id)) notes.push(((await store.historyRead('transactions', id, v.file)) as { note: string }).note)
    return notes
  }
  const noteOnDisk = async () => (JSON.parse(await fs.readFile(canonicalAbs, 'utf8')) as { note: string }).note
  return { store, entry, id, copyRel, copyAbs, trashed, blockHistory, unblockHistory, notesKept, noteOnDisk }
}

describe('FOL-1: no version let go without the history', () => {
  it('FOL-1: „Zachowaj kopię” is refused while the original’s version cannot be kept – the original and the copy stay', async () => {
    const f = await conflictFixture()
    await f.blockHistory()
    await expect(f.store.resolveConflict(f.copyRel, 'copy')).rejects.toThrow(/Nie udało się odłożyć wersji do historii.*nic nie zostało zmienione/)
    await f.unblockHistory()
    expect(await f.noteOnDisk()).toBe('wersja B (oryginał)')
    await expect(fs.access(f.copyAbs)).resolves.toBeUndefined()
    expect(f.trashed).toEqual([])

    // The history back: the same decision goes through, the original's version kept.
    await f.store.resolveConflict(f.copyRel, 'copy')
    expect(await f.noteOnDisk()).toBe('wersja kopii')
    expect(await f.notesKept()).toContain('wersja B (oryginał)')
  })

  it('FOL-1: „Scal” is refused while the versions cannot be kept – the original stays', async () => {
    const f = await conflictFixture()
    await f.blockHistory()
    await expect(f.store.mergeConflict(f.copyRel, { ...f.entry.record, note: 'scalona' })).rejects.toThrow(/Nie udało się odłożyć wersji do historii/)
    await f.unblockHistory()
    expect(await f.noteOnDisk()).toBe('wersja B (oryginał)')
    await expect(fs.access(f.copyAbs)).resolves.toBeUndefined()
    expect(f.trashed).toEqual([])
  })

  it('FOL-1: a version made current again is refused while the current one cannot be kept', async () => {
    const tmp = tempDir('fi-fol1r-')
    dirs.push(tmp)
    const root = join(tmp, 'dane')
    await DataStore.initialize(root, createDefaultSettings(CREATED))
    const store = new DataStore(root, { machineName: 'PC-A' })
    await store.open()
    const { entry } = await store.saveRecord('transactions', sampleTransaction({ note: 'pierwsza' }))
    const id = entry.record.id
    await store.saveRecord('transactions', { ...entry.record, note: 'obecna' })
    const [first] = await store.historyList('transactions', id)
    expect(first).toBeDefined()
    const f = (await store.snapshot()).fi
    await store.saveSettings({ ...f, settings: { ...f.settings, shipName: 'Nowy okręt' } })
    const [fiFirst] = await store.historyList('fi', f.id)
    expect(fiFirst).toBeDefined()
    const abs = join(root, ...entry.relPath.split('/'))
    // The history takes no new file now (its folder held by OneDrive / an antivirus).
    const history = (store as unknown as { history: { snapshot: () => Promise<string | null> } }).history
    vi.spyOn(history, 'snapshot').mockResolvedValue(null)
    await expect(store.historyRestore('transactions', id, first!.file)).rejects.toThrow(/Nie udało się odłożyć wersji do historii.*wersja nie została przywrócona/)
    expect((JSON.parse(await fs.readFile(abs, 'utf8')) as { note: string }).note).toBe('obecna')
    // The settings the same way.
    await expect(store.historyRestore('fi', f.id, fiFirst!.file)).rejects.toThrow(/ustawienia nie zostały przywrócone/)
    expect(store.fi.settings.shipName).toBe('Nowy okręt')
    expect((JSON.parse(await fs.readFile(join(root, 'fi.json'), 'utf8')) as { settings: { shipName: string } }).settings.shipName).toBe('Nowy okręt')
  })
})
