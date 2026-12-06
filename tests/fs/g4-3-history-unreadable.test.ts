import { promises as fs } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { HISTORY_DIR } from '../../src/main/datastore/history'
import { freshStore, sampleTransaction } from './helpers'

// G4-3 (1.24.4, review I2-3, T674): the list of the deleted read for the import says when the history could not be read
// (OneDrive offline, a cloud-only file, no rights) – never „nothing deleted”: the import would bring the deleted rows of
// the bank back as new ones. A history not there yet is none; a file that is no JSON stays skipped (nothing to retry).
const ioError = (code: string, syscall: string, path: string) => Object.assign(new Error(`${code}: i/o error, ${syscall} '${path}'`), { code, errno: -5, syscall, path })

afterEach(() => vi.restoreAllMocks())

async function withDeleted() {
  const store = await freshStore()
  const kept = sampleTransaction({ note: 'zostaje usunięta' })
  const other = sampleTransaction({ note: 'druga usunięta', date: '2026-03-12' })
  await store.saveRecords('transactions', [kept, other])
  await store.deleteRecords('transactions', [kept.id, other.id])
  return { store, kept, other }
}

describe('lista usuniętych – historia nieczytelna (I2-3, T674)', () => {
  it('ostatnia wersja usuniętego nieczytelna (błąd odczytu) – błąd, nie pominięta', async () => {
    const { store, kept } = await withDeleted()
    const read = fs.readFile.bind(fs)
    vi.spyOn(fs, 'readFile').mockImplementation((async (path: Parameters<typeof fs.readFile>[0], opts?: Parameters<typeof fs.readFile>[1]) => {
      if (String(path).includes(join(HISTORY_DIR, 'transactions', kept.id))) throw ioError('EIO', 'read', String(path))
      return read(path, opts)
    }) as typeof fs.readFile)
    await expect(store.historyDeleted('transactions')).rejects.toThrow(/EIO/)
  })

  it('folder historii rodzaju albo rekordu nieczytelny – błąd; brak historii – pusta lista', async () => {
    const empty = await freshStore()
    expect(await empty.historyDeleted('transactions')).toEqual([])
    const { store, kept } = await withDeleted()
    const list = fs.readdir.bind(fs)
    const spy = vi.spyOn(fs, 'readdir')
    spy.mockImplementation((async (path: string) => {
      if (String(path).endsWith(join(HISTORY_DIR, 'transactions'))) throw ioError('EACCES', 'scandir', String(path))
      return list(path)
    }) as unknown as typeof fs.readdir)
    await expect(store.historyDeleted('transactions')).rejects.toThrow(/EACCES/)
    spy.mockImplementation((async (path: string) => {
      if (String(path).endsWith(join(HISTORY_DIR, 'transactions', kept.id))) throw ioError('EIO', 'scandir', String(path))
      return list(path)
    }) as unknown as typeof fs.readdir)
    await expect(store.historyDeleted('transactions')).rejects.toThrow(/EIO/)
  })

  it('plik wersji, który nie jest JSON-em – pominięty jak dotąd (nic do ponowienia), pozostałe usunięte na liście', async () => {
    const { store, kept, other } = await withDeleted()
    const dir = join(store.root, HISTORY_DIR, 'transactions', kept.id)
    const [name] = await fs.readdir(dir)
    await fs.writeFile(join(dir, name!), '{ urwany')
    expect((await store.historyDeleted('transactions')).map((d) => d.id)).toEqual([other.id])
  })
})
