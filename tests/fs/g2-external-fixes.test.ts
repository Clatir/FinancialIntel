// G2-1 (review of 1.24.0, D-1 / D-2 / D-6): a version another device left on the disk is never lost behind the
// version in memory – not when its read fails (T630), not by a deletion or a restore (T631); a date change whose old
// file could not be removed leaves no duplicate (T632).
import { promises as fs } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ConflictCopyError, NewerFileError } from '../../src/main/datastore/store'
import { CONFLICT_COPY_MESSAGE } from '@shared/api'
import { recordRelPath } from '@shared/paths'
import { serializeRecord } from '@shared/records'
import { SCHEMA_VERSION } from '@shared/schema'
import { exists, freshStore, readJson, sampleMonth, sampleTransaction } from './helpers'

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

describe('G2-1 R1: poprawki po przeglądzie (T630–T632)', () => {
  it('D-6: odświeżenie folderu między próbą a ponowieniem (wersja z drugiego urządzenia już zachowana jako -zewnetrzna-): ponowienie usuwa stary plik, bez konfliktu', async () => {
    const store = await freshStore()
    const t = sampleTransaction({ date: '2026-03-16', note: 'moja-0' })
    await store.saveRecord('transactions', t)
    const rel = recordRelPath('transactions', t)
    const oldAbs = join(store.root, ...rel.split('/'))
    await writeOutside(store.root, t, { note: 'LAPTOP-EDYCJA' })
    const moved = { ...t, date: '2026-03-18', note: 'moja-1' }
    const held = failRemoval(oldAbs)
    await expect(store.saveRecord('transactions', moved)).rejects.toThrow(/Nie udało się usunąć poprzedniego pliku transactions\/2026\/2026-03-16_.+ po zmianie daty/)
    held.stop()
    // Their version is kept beside mine already; the watcher's refresh reads the old file meanwhile.
    expect((await holding(store.root, 'LAPTOP-EDYCJA')).filter((f) => f.includes('-zewnetrzna-'))).toHaveLength(1)
    await store.refresh([rel])
    await store.saveRecord('transactions', moved)
    expect(await exists(oldAbs)).toBe(false)
    const snap = await store.snapshot()
    expect(snap.records.transactions.map((e) => [e.record.date, e.record.note])).toEqual([['2026-03-18', 'moja-1']])
    expect(snap.conflicts.filter((c) => c.kind === 'transactions' && !c.copy.relPath.includes('-zewnetrzna-'))).toEqual([])
    expect((await holding(store.root, 'LAPTOP-EDYCJA')).filter((f) => f.includes('-zewnetrzna-'))).toHaveLength(1)
  }, 20_000)

  it('D-6: stary plik z samym nowym czasem (te same bajty, odświeżony): usunięcie wpisu go sprząta, bez „drugiej kopii”', async () => {
    const store = await freshStore()
    const t = sampleTransaction({ date: '2026-03-16' })
    await store.saveRecord('transactions', t)
    const rel = recordRelPath('transactions', t)
    const oldAbs = join(store.root, ...rel.split('/'))
    const held = failRemoval(oldAbs)
    await expect(store.saveRecord('transactions', { ...t, date: '2026-03-18' })).rejects.toThrow(/Nie udało się usunąć poprzedniego pliku/)
    held.stop()
    // OneDrive brought the same bytes again (a new file time) and the refresh read it.
    const later = new Date(Date.now() + 60_000)
    await fs.utimes(oldAbs, later, later)
    await store.refresh([rel])
    await store.deleteRecord('transactions', t.id)
    expect(await exists(oldAbs)).toBe(false)
    expect(await exists(join(store.root, ...recordRelPath('transactions', { ...t, date: '2026-03-18' }).split('/')))).toBe(false)
    expect((await store.snapshot()).records.transactions).toEqual([])
  }, 20_000)

  it('przywrócenie z kopii zapasowej: nowy plik zapisany, starego nie da się usunąć – rekord „done” (nie „Nie odzyskano”), ostrzeżenie w logu, stary plik sprzątnięty przy następnym działaniu', async () => {
    const store = await freshStore()
    const warn = vi.fn()
    ;(store as unknown as { log: typeof warn }).log = warn
    const t = sampleTransaction({ date: '2026-03-16', note: 'z-kopii' })
    await store.saveRecord('transactions', { ...t, date: '2026-03-18', note: 'teraz' })
    const nowAbs = join(store.root, ...recordRelPath('transactions', { ...t, date: '2026-03-18' }).split('/'))
    const held = failRemoval(nowAbs)
    const res = await store.restoreVersions([{ kind: 'transactions', record: t }], null)
    held.stop()
    expect(res.failed).toEqual([])
    expect(res.done).toEqual([t.id])
    expect(await readJson(join(store.root, ...recordRelPath('transactions', t).split('/')))).toMatchObject({ note: 'z-kopii', date: '2026-03-16' })
    expect(warn).toHaveBeenCalledWith('warn', expect.stringContaining(recordRelPath('transactions', { ...t, date: '2026-03-18' })), expect.anything())
    // The old file remembered (D-6): the next deletion removes it first – no „second copy”.
    await store.deleteRecord('transactions', t.id)
    expect(await exists(nowAbs)).toBe(false)
    expect((await store.snapshot()).records.transactions).toEqual([])
  }, 20_000)

  it('przywrócenie wersji z historii: starego pliku nie da się usunąć – przywrócenie się udaje (bez błędu, bez ponownego zapisu)', async () => {
    let now = Date.parse('2026-03-16T08:00:00.000Z')
    const store = await freshStore()
    ;(store as unknown as { opts: { now: () => string } }).opts.now = () => new Date((now += 11 * 60_000)).toISOString()
    const t = sampleTransaction({ date: '2026-03-16', note: 'moja-0' })
    await store.saveRecord('transactions', t)
    await store.saveRecord('transactions', { ...t, date: '2026-03-18', note: 'moja-1' })
    const versions = await store.historyList('transactions', t.id)
    const nowAbs = join(store.root, ...recordRelPath('transactions', { ...t, date: '2026-03-18' }).split('/'))
    const held = failRemoval(nowAbs)
    await store.historyRestore('transactions', t.id, versions[0]!.file)
    held.stop()
    expect(await readJson(join(store.root, ...recordRelPath('transactions', t).split('/')))).toMatchObject({ note: 'moja-0' })
    expect((await store.historyList('transactions', t.id)).filter((e) => e.reason === 'restore')).toHaveLength(1)
  }, 20_000)

  it('plan miesiąca: plik na dysku należy już do planu innego komputera (inne id, B46) – zapis go nie nadpisuje, moja wersja czeka jako kopia w Synchronizacji', async () => {
    const store = await freshStore()
    const mine = sampleMonth('2026-11', { salary: 300000 })
    await store.saveRecord('months', mine)
    const abs = join(store.root, 'months', '2026-11.json')
    const theirs = sampleMonth('2026-11', { salary: 400000 })
    await new Promise((r) => setTimeout(r, 20))
    await fs.writeFile(abs, serializeRecord('months', theirs))
    const error = await store.saveRecord('months', { ...mine, salary: 310000 }).catch((e: unknown) => e)
    expect(error).toBeInstanceOf(ConflictCopyError)
    expect((error as Error).message.startsWith(CONFLICT_COPY_MESSAGE)).toBe(true)
    expect(await readJson(abs)).toMatchObject({ id: theirs.id, salary: 400000 })
    expect(await readJson(join(store.root, 'months', '2026-11-TEST-PC.json'))).toMatchObject({ id: mine.id, salary: 310000 })
    // No copy of theirs named after mine: the month's file is theirs, the copy mine.
    expect((await fs.readdir(join(store.root, 'months'))).sort()).toEqual(['2026-11-TEST-PC.json', '2026-11.json'])
    const conflict = (error as ConflictCopyError).change!.conflicts.find((c) => c.kind === 'months')!
    expect(conflict.copy.relPath).toBe('months/2026-11-TEST-PC.json')
    // Their plan reaches the window with the refresh (from outside), never with this write as this computer's change.
    const outside = await store.refresh(['months/2026-11.json'])
    expect(outside?.origin).toBe('external')
    expect((await store.snapshot()).records.months.map((e) => [e.record.id, e.record.salary])).toEqual([[theirs.id, 400000]])
    expect((await store.snapshot()).conflicts.find((c) => c.kind === 'months')).toMatchObject({ copy: { relPath: 'months/2026-11-TEST-PC.json' } })
  })

  it('wpis z datą: plik na dysku należy już do innego wpisu (inne id) – zapis odmówiony, plik nienadpisany', async () => {
    const store = await freshStore()
    const t = sampleTransaction({ note: 'moja-0' })
    await store.saveRecord('transactions', t)
    const abs = join(store.root, ...recordRelPath('transactions', t).split('/'))
    const other = sampleTransaction({ note: 'INNY-WPIS' })
    await new Promise((r) => setTimeout(r, 20))
    await fs.writeFile(abs, serializeRecord('transactions', other))
    await expect(store.saveRecord('transactions', { ...t, note: 'moja-1' })).rejects.toThrow(/zmienił się właśnie na innym urządzeniu – zapis wstrzymany, spróbuj za chwilę/)
    expect(await readJson(abs)).toMatchObject({ id: other.id, note: 'INNY-WPIS' })
    expect(await holding(store.root, 'moja-1')).toEqual([])
  })
})

/**
 * R2 (T630): another device's edit of the same size whose file time is the one the store knows – a time in whole seconds
 * (FAT, a time OneDrive set from the cloud) or, by chance, any. `at` set on the file the store wrote and read again first.
 */
async function sameStat(store: Awaited<ReturnType<typeof freshStore>>, t: Tx, at: Date) {
  const abs = join(store.root, ...recordRelPath('transactions', t).split('/'))
  await fs.utimes(abs, at, at)
  await store.refresh()
  const before = await fs.stat(abs)
  const text = (await realReadFile.call(fs, abs, 'utf8')) as string
  await fs.writeFile(abs, text.replace('"AAAA"', '"BBBB"'))
  await fs.utimes(abs, at, at)
  const after = await fs.stat(abs)
  expect([after.mtimeMs, after.size]).toEqual([before.mtimeMs, before.size])
  return abs
}

describe('G2-1 R2 (T630): ten sam czas pliku i rozmiar nie znaczą „bez zmian”', () => {
  it('zapis w miejscu, czas pliku w pełnych sekundach: wersja z drugiego urządzenia zostaje jako kopia -zewnetrzna-', async () => {
    const store = await freshStore()
    const t = sampleTransaction({ note: 'AAAA' })
    await store.saveRecord('transactions', t)
    await sameStat(store, t, new Date('2026-03-20T10:00:00.000Z'))
    await store.saveRecord('transactions', { ...t, note: 'CCCC' })
    const kept = await holding(store.root, '"BBBB"')
    expect(kept).toHaveLength(1)
    expect(kept[0]).toMatch(new RegExp(`2026-03-16_${t.id}-zewnetrzna-.+\\.json$`))
  })

  it('zmiana daty (stary plik usuwany), czas pliku dowolny: wersja z drugiego urządzenia zostaje jako kopia przed usunięciem', async () => {
    const store = await freshStore()
    const t = sampleTransaction({ date: '2026-03-16', note: 'AAAA' })
    await store.saveRecord('transactions', t)
    const oldAbs = await sameStat(store, t, new Date('2026-03-20T10:00:00.123Z'))
    await store.saveRecord('transactions', { ...t, date: '2026-03-18', note: 'CCCC' })
    expect(await exists(oldAbs)).toBe(false)
    const kept = await holding(store.root, '"BBBB"')
    expect(kept).toHaveLength(1)
    expect(kept[0]).toMatch(new RegExp(`2026-03-18_${t.id}-zewnetrzna-.+\\.json$`))
  })

  it('usunięcie, czas pliku dowolny: w historii wersja z dysku („Cofnij” przywraca ją)', async () => {
    const store = await freshStore()
    const t = sampleTransaction({ note: 'AAAA' })
    await store.saveRecord('transactions', t)
    await sameStat(store, t, new Date('2026-03-20T10:00:00.123Z'))
    await store.deleteRecord('transactions', t.id)
    const deleted = await store.historyDeleted('transactions')
    expect(deleted.map((d) => [d.id, (d.record as Tx).note])).toEqual([[t.id, 'BBBB']])
  })

  it('przywrócenie wersji, czas pliku dowolny: wersja z dysku trafia do historii przed nadpisaniem', async () => {
    const store = await freshStore()
    const t = sampleTransaction({ note: 'AAAA' })
    await store.saveRecord('transactions', t)
    await store.saveRecord('transactions', { ...t, note: 'AAAA', amount: t.amount - 1 })
    const old = (await store.historyList('transactions', t.id))[0]!
    await sameStat(store, { ...t, amount: t.amount - 1 }, new Date('2026-03-20T10:00:00.123Z'))
    await store.historyRestore('transactions', t.id, old.file)
    expect(await holding(join(store.root, '.history'), '"BBBB"')).toHaveLength(1)
  })
})

describe('G2-1 R3 (T630): odczyt z dysku – przy zgrubnym czasie pliku ten sam czas i rozmiar nie znaczą „bez zmian”', () => {
  const noteOf = async (store: Awaited<ReturnType<typeof freshStore>>, id: string) =>
    (await store.snapshot()).records.transactions.find((e) => e.record.id === id)?.record.note

  it('plik zgłoszony przez obserwatora, czas w pełnych sekundach: wersja z drugiego urządzenia wczytana', async () => {
    const store = await freshStore()
    const t = sampleTransaction({ note: 'AAAA' })
    const { entry } = await store.saveRecord('transactions', t)
    // The same content read again at a coarse time: nothing changed, nothing goes to the window.
    await fs.utimes(join(store.root, ...entry.relPath.split('/')), new Date('2026-03-20T10:00:00.000Z'), new Date('2026-03-20T10:00:00.000Z'))
    await store.refresh([entry.relPath])
    const files = (store as unknown as { files: Map<string, unknown> }).files
    const known = files.get(entry.relPath)
    expect(await store.refresh([entry.relPath])).toBeNull()
    // The same state kept (the views left alone), not a new one of the same content.
    expect(files.get(entry.relPath)).toBe(known)
    await sameStat(store, t, new Date('2026-03-20T10:00:00.000Z'))
    const change = await store.refresh([entry.relPath])
    expect(change?.upserts.map((u) => (u.entry.record as Tx).note)).toEqual(['BBBB'])
    expect(await noteOf(store, t.id)).toBe('BBBB')
  })

  it('pełne sprawdzenie folderu (obserwator nie zgłosił), świeży czas w pełnych sekundach: wersja z drugiego urządzenia wczytana', async () => {
    const store = await freshStore()
    const t = sampleTransaction({ note: 'AAAA' })
    await store.saveRecord('transactions', t)
    await sameStat(store, t, new Date(Math.floor(Date.now() / 1000) * 1000 - 1000))
    await store.refresh()
    expect(await noteOf(store, t.id)).toBe('BBBB')
  })

  it('kopia konfliktu o zgrubnym czasie, ponowny odczyt pada – zostaje kopią jak była (nie staje się problemem)', async () => {
    const store = await freshStore()
    const t = sampleTransaction({ note: 'AAAA' })
    const { entry } = await store.saveRecord('transactions', t)
    const copyRel = entry.relPath.replace(/\.json$/, '-telefon-20261021T101500Z.json')
    const copyAbs = join(store.root, ...copyRel.split('/'))
    await fs.writeFile(copyAbs, serializeRecord('transactions', { ...t, note: 'BBBB' }))
    await fs.utimes(copyAbs, new Date('2026-03-20T10:00:00.000Z'), new Date('2026-03-20T10:00:00.000Z'))
    await store.refresh()
    const reads = failReads(copyAbs, 'EIO')
    await store.refresh([copyRel])
    // The watcher's one file is read as a single file: EIO (a cloud file's error) retried 8 times (T870, review R3).
    expect(reads.failed()).toBe(8)
    reads.stop()
    const snap = await store.snapshot()
    expect([snap.conflicts.map((c) => c.id), snap.problems]).toEqual([[copyRel], []])
  })

  it('kontrola: czas dokładny (nie zgrubny) i bez zmiany treści – bez nowego odczytu i bez zmiany dla okna', async () => {
    const store = await freshStore()
    const t = sampleTransaction({ note: 'AAAA' })
    const { entry } = await store.saveRecord('transactions', t)
    expect(await store.refresh([entry.relPath])).toBeNull()
    expect(await store.refresh()).toBeNull()
    expect(await noteOf(store, t.id)).toBe('AAAA')
  })
})
