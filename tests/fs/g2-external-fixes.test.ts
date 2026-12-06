// G2-1 (review of 1.24.0, D-1 / D-2 / D-6): a version another device left on the disk is never lost behind the
// version in memory – not when its read fails (T630), not by a deletion or a restore (T631); a date change whose old
// file could not be removed leaves no duplicate (T632).
import { promises as fs } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { NewerFileError } from '../../src/main/datastore/store'
import { recordRelPath } from '@shared/paths'
import { serializeRecord } from '@shared/records'
import { SCHEMA_VERSION } from '@shared/schema'
import { exists, freshStore, readJson, sampleTransaction } from './helpers'

const realReadFile = fs.readFile
const realRm = fs.rm

afterEach(() => vi.restoreAllMocks())

type Tx = ReturnType<typeof sampleTransaction>

/** Another device's version of `t` laid on the disk (as OneDrive brings it), the store not told. */
async function writeOutside(root: string, t: Tx, over: Record<string, unknown>): Promise<string> {
  const abs = join(root, ...recordRelPath('transactions', { ...t, ...over }).split('/'))
  // A file time the store has not seen.
  await new Promise((r) => setTimeout(r, 20))
  await fs.mkdir(join(abs, '..'), { recursive: true })
  await fs.writeFile(abs, serializeRecord('transactions', { ...t, ...over, updatedAt: '2026-03-20T10:00:00.000Z', updatedBy: 'LAPTOP' } as Tx))
  return abs
}

/** The files under `root` (history, copies – anywhere) that still hold `needle`. */
async function holding(root: string, needle: string): Promise<string[]> {
  const hits: string[] = []
  const walk = async (d: string): Promise<void> => {
    for (const e of await fs.readdir(d, { withFileTypes: true })) {
      const p = join(d, e.name)
      if (e.isDirectory()) await walk(p)
      else if (((await realReadFile.call(fs, p, 'utf8')) as string).includes(needle)) hits.push(p.slice(root.length + 1).split('\\').join('/'))
    }
  }
  await walk(root)
  return hits
}

/**
 * Reads (`readFile`) of `abs` fail with `code` – the first `times` of them (Infinity = until `stop`). UNKNOWN / EIO:
 * a file only online with no network (Cloud Files – never retried); EBUSY: held for a moment (retried).
 */
function failReads(abs: string, code: string, times = Infinity) {
  let failed = 0
  const spy = vi.spyOn(fs, 'readFile').mockImplementation(((path: unknown, ...rest: unknown[]) => {
    if (String(path) === abs && failed < times) {
      failed++
      return Promise.reject(Object.assign(new Error(`${code}: read failed`), { code }))
    }
    return (realReadFile as (...a: unknown[]) => Promise<unknown>).call(fs, path, ...rest)
  }) as typeof fs.readFile)
  return { stop: () => spy.mockRestore(), failed: () => failed }
}

/** `fs.rm` of `abs` fails (held by OneDrive) until `stop`. */
function failRemoval(abs: string) {
  const spy = vi.spyOn(fs, 'rm').mockImplementation(((p: unknown, ...rest: unknown[]) =>
    String(p) === abs
      ? Promise.reject(Object.assign(new Error('EBUSY: resource busy or locked, unlink'), { code: 'EBUSY' }))
      : (realRm as (...a: unknown[]) => Promise<void>).call(fs, p, ...rest)) as typeof fs.rm)
  return { stop: () => spy.mockRestore() }
}

const newer = (t: Tx, note: string) => `${JSON.stringify({ ...t, schemaVersion: SCHEMA_VERSION + 1, note, nowePole: 1, updatedAt: '2026-03-20T10:00:00.000Z', updatedBy: 'LAPTOP' }, null, 2)}\n`

describe('G2-1 D-1 (T630): odczyt zmienionego pliku pada – zapis nie nadpisuje wersji z drugiego urządzenia', () => {
  it('chwilowa blokada odczytu (EBUSY raz): odczyt ponowiony, wersja z dysku zostaje jako kopia -zewnetrzna-', async () => {
    const store = await freshStore()
    const t = sampleTransaction({ note: 'moja-0' })
    await store.saveRecord('transactions', t)
    const abs = await writeOutside(store.root, t, { note: 'LAPTOP-EDYCJA', amount: -9999 })
    const reads = failReads(abs, 'EBUSY', 1)
    await store.saveRecord('transactions', { ...t, note: 'moja-1' })
    reads.stop()
    expect(reads.failed()).toBe(1)
    expect((await readJson(abs)).note).toBe('moja-1')
    expect((await holding(store.root, 'LAPTOP-EDYCJA')).filter((f) => f.includes('-zewnetrzna-'))).toHaveLength(1)
  })

  it('plik tylko online bez sieci (UNKNOWN): zapis odmówiony, na dysku zostaje wersja z drugiego urządzenia; po powrocie sieci – kopia -zewnetrzna-', async () => {
    const store = await freshStore()
    const t = sampleTransaction({ note: 'moja-0', amount: -12000 })
    await store.saveRecord('transactions', t)
    const abs = await writeOutside(store.root, t, { note: 'LAPTOP-EDYCJA', amount: -15000 })
    const reads = failReads(abs, 'UNKNOWN')
    await expect(store.saveRecord('transactions', { ...t, note: 'moja-1' })).rejects.toThrow(/jest teraz niedostępny \(OneDrive może go jeszcze pobierać\) – zapis wstrzymany/)
    reads.stop()
    expect(await readJson(abs)).toMatchObject({ note: 'LAPTOP-EDYCJA', amount: -15000 })
    // The network back: the next try (the autosave's) keeps their version beside mine.
    await store.saveRecord('transactions', { ...t, note: 'moja-1' })
    expect((await readJson(abs)).note).toBe('moja-1')
    expect((await holding(store.root, 'LAPTOP-EDYCJA')).filter((f) => f.includes('-zewnetrzna-'))).toHaveLength(1)
  })

  it('cały łańcuch (W5): odświeżenie nie przeczytało zmiany (rekord sprzed niej w pamięci), następny zapis jej nie nadpisuje', async () => {
    const store = await freshStore()
    const t = sampleTransaction({ note: 'moja-0', amount: -12000 })
    await store.saveRecord('transactions', t)
    const rel = recordRelPath('transactions', t)
    const abs = await writeOutside(store.root, t, { note: 'LAPTOP-EDYCJA', amount: -15000 })
    const reads = failReads(abs, 'UNKNOWN')
    await store.refresh([rel])
    // B42 / T140: the record read before stays in the budget.
    expect((await store.snapshot()).records.transactions.map((e) => e.record.note)).toEqual(['moja-0'])
    await expect(store.saveRecord('transactions', { ...t, note: 'moja-1' })).rejects.toThrow(/niedostępny/)
    reads.stop()
    expect((await readJson(abs)).amount).toBe(-15000)
  })

  it('ustawienia (fi.json): ten sam błąd odczytu – zapis odmówiony, fi.json z drugiego urządzenia zostaje', async () => {
    const store = await freshStore()
    const f = store.fi
    const abs = join(store.root, 'fi.json')
    await new Promise((r) => setTimeout(r, 20))
    await fs.writeFile(abs, serializeRecord('fi', { ...f, settings: { ...f.settings, shipName: 'LAPTOP-OKRET' }, updatedAt: '2026-03-20T10:00:00.000Z', updatedBy: 'LAPTOP' }))
    const reads = failReads(abs, 'EIO')
    await expect(store.saveSettings({ ...f, settings: { ...f.settings, shipName: 'Moj' } })).rejects.toThrow(/niedostępny/)
    reads.stop()
    expect(((await readJson(abs)).settings as { shipName: string }).shipName).toBe('LAPTOP-OKRET')
  })

  it('wpis przeniesiony zmianą daty na drugim urządzeniu: gdy jego nowego pliku nie da się odczytać drugi raz, kopia -zewnetrzna- powstaje z wersji przeczytanej chwilę wcześniej', async () => {
    const store = await freshStore()
    const t = sampleTransaction({ date: '2026-03-18', note: 'moja-0' })
    await store.saveRecord('transactions', t)
    await fs.rm(join(store.root, ...recordRelPath('transactions', t).split('/')))
    const theirs = await writeOutside(store.root, t, { date: '2026-03-25', note: 'LAPTOP-EDYCJA' })
    // Found through one open (findMoved – W24), its second read for the copy fails.
    const reads = failReads(theirs, 'UNKNOWN')
    await store.saveRecord('transactions', { ...t, note: 'tu' })
    reads.stop()
    expect(reads.failed()).toBeGreaterThan(0)
    // Mine at its path, theirs kept as a copy beside it (B49) – the user decides; their file moved away.
    const names = (await fs.readdir(join(store.root, 'transactions', '2026'))).filter((n) => n.includes(t.id)).sort()
    expect(names).toHaveLength(2)
    expect(names[0]).toMatch(new RegExp(`^2026-03-18_${t.id}-zewnetrzna-.+\\.json$`))
    expect(await readJson(join(store.root, 'transactions', '2026', names[0]!))).toMatchObject({ note: 'LAPTOP-EDYCJA', date: '2026-03-25' })
  })
})

describe('G2-1 D-2 (T631): usunięcie i przywrócenie wersji patrzą na dysk', () => {
  it('usunięcie wpisu zmienionego na drugim urządzeniu (zmiana jeszcze nieprzeczytana): w historii wersja z dysku – „Cofnij” przywraca ją', async () => {
    const store = await freshStore()
    const t = sampleTransaction({ note: 'moja-0', amount: -12000 })
    await store.saveRecord('transactions', t)
    const abs = await writeOutside(store.root, t, { note: 'LAPTOP-EDYCJA', amount: -15000 })
    await store.deleteRecord('transactions', t.id)
    expect(await exists(abs)).toBe(false)
    const deleted = await store.historyDeleted('transactions')
    expect(deleted.map((d) => d.id)).toEqual([t.id])
    expect(deleted[0]!.record).toMatchObject({ note: 'LAPTOP-EDYCJA', amount: -15000 })
  })

  it('usunięcie, gdy zmienionego pliku nie da się odczytać: odmowa, plik zostaje, w historii nie ma „usunięty”', async () => {
    const store = await freshStore()
    const t = sampleTransaction({ note: 'moja-0' })
    await store.saveRecord('transactions', t)
    const abs = await writeOutside(store.root, t, { note: 'LAPTOP-EDYCJA' })
    const reads = failReads(abs, 'UNKNOWN')
    await expect(store.deleteRecord('transactions', t.id)).rejects.toThrow(/jest teraz niedostępny \(OneDrive może go jeszcze pobierać\) – usunięcie wstrzymane/)
    reads.stop()
    expect((await readJson(abs)).note).toBe('LAPTOP-EDYCJA')
    expect((await store.historyList('transactions', t.id)).filter((e) => e.reason === 'delete')).toEqual([])
  })

  it('usunięcie, gdy na dysku nie ma już tego wpisu (plik w połowie zapisany): odmowa, plik zostaje do odświeżenia', async () => {
    const store = await freshStore()
    const t = sampleTransaction({ note: 'moja-0' })
    await store.saveRecord('transactions', t)
    const abs = join(store.root, ...recordRelPath('transactions', t).split('/'))
    await new Promise((r) => setTimeout(r, 20))
    await fs.writeFile(abs, '{"schemaVersion": 1, "id": "')
    await expect(store.deleteRecord('transactions', t.id)).rejects.toThrow(/zmienił się właśnie na innym urządzeniu – usunięcie wstrzymane, spróbuj za chwilę/)
    expect(await exists(abs)).toBe(true)
    expect((await store.historyList('transactions', t.id)).filter((e) => e.reason === 'delete')).toEqual([])
  })

  it('przywrócenie wersji, gdy zmienionego pliku nie da się odczytać: odmowa, plik nienadpisany', async () => {
    let now = Date.parse('2026-03-16T08:00:00.000Z')
    const store = await freshStore()
    ;(store as unknown as { opts: { now: () => string } }).opts.now = () => new Date((now += 11 * 60_000)).toISOString()
    const t = sampleTransaction({ note: 'moja-0' })
    await store.saveRecord('transactions', t)
    await store.saveRecord('transactions', { ...t, note: 'moja-1' })
    const versions = await store.historyList('transactions', t.id)
    const abs = await writeOutside(store.root, t, { note: 'LAPTOP-EDYCJA' })
    const reads = failReads(abs, 'EIO')
    await expect(store.historyRestore('transactions', t.id, versions[0]!.file)).rejects.toThrow(/jest teraz niedostępny \(OneDrive może go jeszcze pobierać\) – przywrócenie wstrzymane/)
    reads.stop()
    expect((await readJson(abs)).note).toBe('LAPTOP-EDYCJA')
  })

  it('usunięcie pliku, który właśnie zapisała nowsza wersja aplikacji: odmowa (NewerFileError), plik zostaje', async () => {
    const store = await freshStore()
    const t = sampleTransaction({ note: 'moja-0' })
    await store.saveRecord('transactions', t)
    const abs = join(store.root, ...recordRelPath('transactions', t).split('/'))
    await new Promise((r) => setTimeout(r, 20))
    await fs.writeFile(abs, newer(t, 'NOWSZA'))
    await expect(store.deleteRecord('transactions', t.id)).rejects.toBeInstanceOf(NewerFileError)
    expect((await readJson(abs)).note).toBe('NOWSZA')
  })

  it('zapis na plik, który właśnie zapisała nowsza wersja aplikacji: odmowa (NewerFileError), oryginał w nowszym formacie', async () => {
    const store = await freshStore()
    const t = sampleTransaction({ note: 'moja-0' })
    await store.saveRecord('transactions', t)
    const abs = join(store.root, ...recordRelPath('transactions', t).split('/'))
    await new Promise((r) => setTimeout(r, 20))
    await fs.writeFile(abs, newer(t, 'NOWSZA'))
    await expect(store.saveRecord('transactions', { ...t, note: 'moja-1' })).rejects.toBeInstanceOf(NewerFileError)
    expect(await readJson(abs)).toMatchObject({ note: 'NOWSZA', schemaVersion: SCHEMA_VERSION + 1 })
  })

  it('przywrócenie wersji z historii na wpis zmieniony na drugim urządzeniu: wersja z dysku trafia do historii', async () => {
    let now = Date.parse('2026-03-16T08:00:00.000Z')
    const store = await freshStore()
    ;(store as unknown as { opts: { now: () => string } }).opts.now = () => new Date((now += 11 * 60_000)).toISOString()
    const t = sampleTransaction({ note: 'moja-0' })
    await store.saveRecord('transactions', t)
    await store.saveRecord('transactions', { ...t, note: 'moja-1' })
    const versions = await store.historyList('transactions', t.id)
    await writeOutside(store.root, t, { note: 'LAPTOP-EDYCJA', amount: -9999 })
    await store.historyRestore('transactions', t.id, versions[0]!.file)
    const kept = (await store.historyList('transactions', t.id)).find((e) => e.reason === 'restore')!
    expect(await store.historyRead('transactions', t.id, kept.file)).toMatchObject({ note: 'LAPTOP-EDYCJA', amount: -9999 })
  })

  it('przywrócenie na wpis w nowszym formacie, którego magazyn jeszcze nie przeczytał: odmowa, plik nienadpisany', async () => {
    let now = Date.parse('2026-03-16T08:00:00.000Z')
    const store = await freshStore()
    ;(store as unknown as { opts: { now: () => string } }).opts.now = () => new Date((now += 11 * 60_000)).toISOString()
    const t = sampleTransaction({ note: 'moja-0' })
    await store.saveRecord('transactions', t)
    await store.saveRecord('transactions', { ...t, note: 'moja-1' })
    const versions = await store.historyList('transactions', t.id)
    const abs = join(store.root, ...recordRelPath('transactions', t).split('/'))
    await new Promise((r) => setTimeout(r, 20))
    await fs.writeFile(abs, newer(t, 'NOWSZA'))
    await expect(store.historyRestore('transactions', t.id, versions[0]!.file)).rejects.toBeInstanceOf(NewerFileError)
    expect((await readJson(abs)).note).toBe('NOWSZA')
  })

  it('przywrócenie ustawień (fi.json) zmienionych na drugim urządzeniu: ich wersja z dysku trafia do historii', async () => {
    let now = Date.parse('2026-03-16T08:00:00.000Z')
    const store = await freshStore()
    ;(store as unknown as { opts: { now: () => string } }).opts.now = () => new Date((now += 11 * 60_000)).toISOString()
    const f = store.fi
    await store.saveSettings({ ...f, settings: { ...f.settings, shipName: 'Moj-1' } })
    const versions = await store.historyList('fi', f.id)
    await new Promise((r) => setTimeout(r, 20))
    await fs.writeFile(join(store.root, 'fi.json'), serializeRecord('fi', { ...store.fi, settings: { ...store.fi.settings, shipName: 'LAPTOP-OKRET' }, updatedAt: '2026-03-20T10:00:00.000Z', updatedBy: 'LAPTOP' }))
    await store.historyRestore('fi', f.id, versions[0]!.file)
    const kept = (await store.historyList('fi', f.id)).find((e) => e.reason === 'restore')!
    expect(await store.historyRead('fi', f.id, kept.file)).toMatchObject({ settings: { shipName: 'LAPTOP-OKRET' } })
  })
})

describe('G2-1 D-6 (T632): zmiana daty, usunięcie starego pliku pada', () => {
  it('po ponowieniu zapisu stary plik nie zostaje jako duplikat (bez konfliktu w Synchronizacji)', async () => {
    const store = await freshStore()
    const t = sampleTransaction({ date: '2026-03-16' })
    await store.saveRecord('transactions', t)
    const oldAbs = join(store.root, ...recordRelPath('transactions', t).split('/'))
    const moved = { ...t, date: '2026-03-18' }
    const held = failRemoval(oldAbs)
    await expect(store.saveRecord('transactions', moved)).rejects.toThrow(/Nie udało się usunąć poprzedniego pliku transactions\/2026\/2026-03-16_.+ po zmianie daty/)
    held.stop()
    // The autosave tries again: the old file goes first.
    await store.saveRecord('transactions', moved)
    expect(await exists(oldAbs)).toBe(false)
    const snap = await store.snapshot()
    expect(snap.conflicts).toEqual([])
    expect(snap.records.transactions.map((e) => e.record.date)).toEqual(['2026-03-18'])
  }, 20_000)

  it('stary plik zmieniony od tamtej chwili na drugim urządzeniu nie jest usuwany przy ponowieniu', async () => {
    const store = await freshStore()
    const t = sampleTransaction({ date: '2026-03-16' })
    await store.saveRecord('transactions', t)
    const rel = recordRelPath('transactions', t)
    const oldAbs = join(store.root, ...rel.split('/'))
    const moved = { ...t, date: '2026-03-18' }
    const held = failRemoval(oldAbs)
    await expect(store.saveRecord('transactions', moved)).rejects.toThrow(/Nie udało się usunąć poprzedniego pliku transactions\/2026\/2026-03-16_.+ po zmianie daty/)
    held.stop()
    await writeOutside(store.root, t, { note: 'LAPTOP-EDYCJA' })
    await store.saveRecord('transactions', moved)
    expect((await readJson(oldAbs)).note).toBe('LAPTOP-EDYCJA')
  }, 20_000)

  it('usunięcie wpisu po nieudanym przeniesieniu: stara ścieżka sprzątnięta, bez „drugiej kopii”', async () => {
    const store = await freshStore()
    const t = sampleTransaction({ date: '2026-03-16' })
    await store.saveRecord('transactions', t)
    const oldAbs = join(store.root, ...recordRelPath('transactions', t).split('/'))
    const held = failRemoval(oldAbs)
    await expect(store.saveRecord('transactions', { ...t, date: '2026-03-18' })).rejects.toThrow(/Nie udało się usunąć poprzedniego pliku transactions\/2026\/2026-03-16_.+ po zmianie daty/)
    held.stop()
    await store.deleteRecord('transactions', t.id)
    expect(await exists(oldAbs)).toBe(false)
    expect(await exists(join(store.root, ...recordRelPath('transactions', { ...t, date: '2026-03-18' }).split('/')))).toBe(false)
    expect((await store.snapshot()).records.transactions).toEqual([])
  }, 20_000)
})
