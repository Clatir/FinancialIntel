import { promises as fs } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { HISTORY_DIR } from '../../src/main/datastore/history'
import { freshStore, sampleTransaction } from './helpers'

// G4-3 (1.24.4, review I2-3, T674): the list of the deleted read for the import says when the history could not be read
// (OneDrive offline, a cloud-only file, no rights) – never „nothing deleted”: the import would bring the deleted rows of
// the bank back as new ones. A history not there yet is none; a file that is no JSON stays skipped (nothing to retry).
const PHRASE: Record<string, string> = { EIO: 'i/o error', EACCES: 'permission denied', EPERM: 'operation not permitted', EBUSY: 'resource busy or locked', EMFILE: 'too many open files' }
const ioError = (code: string, syscall: string, path: string) => Object.assign(new Error(`${code}: ${PHRASE[code]}, ${syscall} '${path}'`), { code, errno: -5, syscall, path })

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
  it('ostatnia wersja usuniętego nieczytelna (błąd odczytu) – błąd, nie pominięta; błąd podaje plik w historii (przegląd R1 3)', async () => {
    const { store, kept } = await withDeleted()
    const [name] = await fs.readdir(join(store.root, HISTORY_DIR, 'transactions', kept.id))
    const read = fs.readFile.bind(fs)
    vi.spyOn(fs, 'readFile').mockImplementation((async (path: Parameters<typeof fs.readFile>[0], opts?: Parameters<typeof fs.readFile>[1]) => {
      if (String(path).includes(join(HISTORY_DIR, 'transactions', kept.id))) throw ioError('EIO', 'read', String(path))
      return read(path, opts)
    }) as typeof fs.readFile)
    // The path within the data folder (always with „/”), never the absolute one: the file can be found, repaired or removed.
    const error = await store.historyDeleted('transactions').then(
      () => null,
      (e: unknown) => e as Error
    )
    expect(error?.name).toBe('HistoryUnreadableError')
    expect(error?.message).toBe(`błąd odczytu lub zapisu na dysku, plik: .history/transactions/${kept.id}/${name}`)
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
    // EACCES is retried first (review R1 2) – for good it throws, with the folder.
    await expect(store.historyDeleted('transactions')).rejects.toThrow('brak uprawnień do pliku lub folderu, folder: .history/transactions')
    spy.mockImplementation((async (path: string) => {
      if (String(path).endsWith(join(HISTORY_DIR, 'transactions', kept.id))) throw ioError('EIO', 'scandir', String(path))
      return list(path)
    }) as unknown as typeof fs.readdir)
    await expect(store.historyDeleted('transactions')).rejects.toThrow(`błąd odczytu lub zapisu na dysku, folder: .history/transactions/${kept.id}`)
  })

  it('plik wersji, który nie jest JSON-em – pominięty jak dotąd (nic do ponowienia), pozostałe usunięte na liście', async () => {
    const { store, kept, other } = await withDeleted()
    const dir = join(store.root, HISTORY_DIR, 'transactions', kept.id)
    const [name] = await fs.readdir(dir)
    await fs.writeFile(join(dir, name!), '{ urwany')
    expect((await store.historyDeleted('transactions')).map((d) => d.id)).toEqual([other.id])
  })
})

// Review R1 2 (1.24.4): on Windows and OneDrive EPERM, EBUSY, EACCES, EMFILE come and go (an antivirus, the sync) – the
// strict reads of the list of the deleted try again before they throw (`withRetry`), and the first error stops the
// other readers (no more folders read for a list already given up).
describe('lista usuniętych – chwilowe błędy ponawiane, pierwszy błąd zatrzymuje resztę (przegląd R1 2)', () => {
  it('ostatnia wersja chwilowo zablokowana (EPERM, EBUSY) – odczytana za kolejną próbą, oba usunięte na liście', async () => {
    const { store, kept, other } = await withDeleted()
    const read = fs.readFile.bind(fs)
    let failed = 0
    vi.spyOn(fs, 'readFile').mockImplementation((async (path: Parameters<typeof fs.readFile>[0], opts?: Parameters<typeof fs.readFile>[1]) => {
      if (String(path).includes(join(HISTORY_DIR, 'transactions', kept.id)) && failed < 2) throw ioError(failed++ ? 'EBUSY' : 'EPERM', 'open', String(path))
      return read(path, opts)
    }) as typeof fs.readFile)
    expect((await store.historyDeleted('transactions')).map((d) => d.id).sort()).toEqual([kept.id, other.id].sort())
    expect(failed).toBe(2)
  })

  it('folder rekordu chwilowo niedostępny (EMFILE) – odczytany za kolejną próbą', async () => {
    const { store, kept, other } = await withDeleted()
    const list = fs.readdir.bind(fs)
    let failed = 0
    vi.spyOn(fs, 'readdir').mockImplementation((async (path: string) => {
      if (String(path).endsWith(join(HISTORY_DIR, 'transactions', kept.id)) && !failed++) throw ioError('EMFILE', 'scandir', String(path))
      return list(path)
    }) as unknown as typeof fs.readdir)
    expect((await store.historyDeleted('transactions')).map((d) => d.id).sort()).toEqual([kept.id, other.id].sort())
  })

  it('zablokowana na stałe – błąd dopiero po wyczerpaniu prób, z plikiem', async () => {
    const { store, kept } = await withDeleted()
    const read = fs.readFile.bind(fs)
    let tries = 0
    vi.spyOn(fs, 'readFile').mockImplementation((async (path: Parameters<typeof fs.readFile>[0], opts?: Parameters<typeof fs.readFile>[1]) => {
      if (String(path).includes(join(HISTORY_DIR, 'transactions', kept.id))) {
        tries++
        throw ioError('EBUSY', 'open', String(path))
      }
      return read(path, opts)
    }) as typeof fs.readFile)
    await expect(store.historyDeleted('transactions')).rejects.toThrow(/^plik jest zajęty przez inny program \(np\. OneDrive jeszcze go pobiera\), plik: \.history\/transactions\//)
    expect(tries).toBe(8)
  })

  it('pierwszy błąd zatrzymuje pozostałe odczyty – kolejne foldery nie są już czytane', async () => {
    const store = await freshStore()
    const many = Array.from({ length: 40 }, (_, i) => sampleTransaction({ note: `usunięta ${i}` }))
    await store.saveRecords('transactions', many)
    await store.deleteRecords(
      'transactions',
      many.map((t) => t.id)
    )
    const base = join(store.root, HISTORY_DIR, 'transactions')
    const list = fs.readdir.bind(fs)
    let folders = 0
    vi.spyOn(fs, 'readdir').mockImplementation((async (path: string) => {
      if (String(path).startsWith(base) && String(path) !== base && !folders++) throw ioError('EIO', 'scandir', String(path))
      return list(path)
    }) as unknown as typeof fs.readdir)
    await expect(store.historyDeleted('transactions')).rejects.toThrow(/błąd odczytu lub zapisu na dysku, folder: \.history\/transactions\//)
    // The readers in flight end their folder; none starts another one (16 at once – HISTORY_READS).
    await new Promise((r) => setTimeout(r, 300))
    expect(folders).toBeLessThanOrEqual(16)
  })
})
