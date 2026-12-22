import { promises as fs } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ConflictChangedError, DataStore, ReadOnlyError } from '../../src/main/datastore/store'
import { unreadableFileOf, zipFolder } from '../../src/main/datastore/zip'
import { writeFileAtomic } from '../../src/main/datastore/atomic'
import { copyKeptText, keepOriginalRefusal } from '@shared/conflicts'
import { isIgnoredPath, recordRelPath } from '@shared/paths'
import { serializeRecord } from '@shared/records'
import { exists, freshStore, readZip, sampleTransaction, tempDir } from './helpers'

/**
 * Fixes carried over from ICTTJ (drift report of 21.12.2026, items 6, 11, 12, 13): a file that cannot be read now is no
 * removed one (11), reads and backups retry on the errors of a cloud file and name the file they could not read (12),
 * files other than the data's are never read (13), a copy a newer version wrote is never binned by „Zachowaj” of its
 * original (6).
 */

const real = { stat: fs.stat, open: fs.open, readFile: fs.readFile, lstat: fs.lstat }
type Fn = (...a: unknown[]) => Promise<unknown>
const fsError = (code: string, syscall: string, path: string) =>
  Object.assign(new Error(`${code}: ${code === 'UNKNOWN' ? 'unknown error' : 'error'}, ${syscall} '${path}'`), { code, syscall, path })

/**
 * `fs[method]` of the paths ending with `suffix` fails with `code` – `times` calls (Infinity: every one), counted in
 * `calls`; any other path goes to the real one.
 */
function failing(method: 'stat' | 'open' | 'readFile' | 'lstat', suffix: string, code: string, times = Infinity) {
  const calls: number[] = []
  const orig = real[method] as unknown as Fn
  vi.spyOn(fs, method).mockImplementation(((path: unknown, ...rest: unknown[]) => {
    if (String(path).endsWith(suffix)) {
      calls.push(Date.now())
      if (calls.length <= times) return Promise.reject(fsError(code, method === 'readFile' ? 'read' : method, String(path)))
    }
    return orig.call(fs, path, ...rest)
  }) as never)
  return calls
}

afterEach(() => vi.restoreAllMocks())

describe('poz. 11: plik, którego chwilowo nie da się sprawdzić, to nie plik usunięty', () => {
  for (const code of ['EPERM', 'UNKNOWN']) {
    it(`znany wpis: plik nie daje się sprawdzić (${code}) – wpis zostaje w budżecie, po ustąpieniu błędu dalej ten sam`, async () => {
      const store = await freshStore()
      const t = sampleTransaction({ note: 'zostaje' })
      await store.saveRecord('transactions', t)
      const rel = recordRelPath('transactions', t)
      // OneDrive replacing it with another computer's version, a file „delete pending”, a cloud file's error.
      const stats = failing('stat', `${t.id}.json`, code)
      failing('open', `${t.id}.json`, code)
      // The watcher's report of the file, then a full check (focus, every few minutes).
      for (const paths of [[rel], undefined]) {
        const change = await store.refresh(paths)
        expect(change?.removals ?? []).toEqual([])
        const snap = await store.snapshot()
        expect(snap.records.transactions.map((e) => e.record.note)).toEqual(['zostaje'])
        expect(snap.problems).toEqual([])
      }
      // The watcher's few files: read as single files, both codes tried 8 times (review R3); the full check (a scan) after
      // a failed look – its listing once and the store's look once.
      expect(stats.length).toBe(8 + 1 + 1)
      vi.restoreAllMocks()
      await store.refresh([rel])
      expect((await store.snapshot()).records.transactions.map((e) => e.record.note)).toEqual(['zostaje'])
    })
  }

  it('kontrola: plik naprawdę usunięty (ENOENT) dalej znika z budżetu', async () => {
    const store = await freshStore()
    const t = sampleTransaction()
    const { entry } = await store.saveRecord('transactions', t)
    await fs.rm(join(store.root, ...entry.relPath.split('/')))
    await store.refresh([entry.relPath])
    expect((await store.snapshot()).records.transactions).toEqual([])
  })
})

/** Folder of `n` operations (besides those of `store`), each file's path returned. */
async function operations(root: string, n: number): Promise<string[]> {
  const out: string[] = []
  for (let i = 0; i < n; i++) {
    const t = sampleTransaction({ date: `2026-04-${String((i % 28) + 1).padStart(2, '0')}` })
    const rel = recordRelPath('transactions', t)
    await writeFileAtomic(join(root, ...rel.split('/')), serializeRecord('transactions', t), root)
    out.push(join(root, ...rel.split('/')))
  }
  return out
}

/** `fs.open` (reading) of the paths in `offline` fails with UNKNOWN every time; the calls counted by path. */
function offlineOpens(offline: ReadonlySet<string>): Map<string, number> {
  const opens = new Map<string, number>()
  vi.spyOn(fs, 'open').mockImplementation(((path: unknown, ...rest: unknown[]) => {
    const p = String(path)
    if (!offline.has(p)) return (real.open as unknown as Fn).call(fs, path, ...rest)
    opens.set(p, (opens.get(p) ?? 0) + 1)
    return Promise.reject(fsError('UNKNOWN', 'open', p))
  }) as never)
  return opens
}

describe('poz. 11 (przeglądy R1, R2): skan folderu – blokada ponawiana, błąd pliku w chmurze jedną próbą; pojedynczy odczyt – pełne ponowienia', () => {
  it('otwarcie offline: 60 plików „tylko online” (UNKNOWN) – każdy dokładnie jedną próbą, wszystkie jako „zablokowany”', async () => {
    const first = await freshStore()
    const offline = new Set(await operations(first.root, 60))
    const opens = offlineOpens(offline)
    const store = new DataStore(first.root, { machineName: 'TEST-PC' })
    await store.open()
    expect((await store.snapshot()).problems.filter((p) => p.unreadable)).toHaveLength(60)
    expect(opens.size).toBe(60)
    expect([...opens.values()].every((n) => n === 1)).toBe(true)
  })

  it('otwarcie: fi.json z chwilową blokadą (EBUSY) wczytany, także po wielu plikach offline przed nim', async () => {
    const first = await freshStore()
    const offline = new Set(await operations(first.root, 30))
    const fi = join(first.root, 'fi.json')
    let busy = 1
    const opens = new Map<string, number>()
    vi.spyOn(fs, 'open').mockImplementation(((path: unknown, flags?: unknown, ...rest: unknown[]) => {
      const p = String(path)
      if (offline.has(p)) {
        opens.set(p, (opens.get(p) ?? 0) + 1)
        return Promise.reject(fsError('UNKNOWN', 'open', p))
      }
      // The read of the folder's open (flags 'r'), held for a moment by an antivirus or OneDrive.
      if (p === fi && (flags ?? 'r') === 'r' && busy-- > 0) return Promise.reject(fsError('EBUSY', 'open', p))
      return (real.open as unknown as Fn).call(fs, path, flags, ...rest)
    }) as never)
    const store = new DataStore(first.root, { machineName: 'TEST-PC' })
    await store.open()
    expect(busy).toBeLessThan(0)
    expect((await store.snapshot()).problems.filter((p) => p.unreadable)).toHaveLength(30)
    expect(store.status().readOnly).toBe(false)
  })

  it('znany wpis, którego nowej wersji nie da się odczytać (UNKNOWN): zgłoszenie obserwatora – pełne ponowienia, pełne sprawdzenie po nieudanym – jedną próbą; wpis zostaje; pobrany – nowa wersja', async () => {
    const store = await freshStore()
    const t = sampleTransaction({ note: '' })
    await store.saveRecord('transactions', t)
    const rel = recordRelPath('transactions', t)
    await writeFileAtomic(join(store.root, ...rel.split('/')), serializeRecord('transactions', { ...t, note: 'z laptopa', updatedAt: '2026-03-20T10:00:00.000Z' }), store.root)
    const reads = failing('readFile', `${t.id}.json`, 'UNKNOWN')
    await store.refresh([rel])
    await store.refresh([rel])
    await store.refresh()
    expect(reads.length).toBe(8 + 8 + 1)
    expect((await store.snapshot()).records.transactions.map((e) => e.record.note)).toEqual([''])
    vi.restoreAllMocks()
    await store.refresh([rel])
    expect((await store.snapshot()).records.transactions.map((e) => e.record.note)).toEqual(['z laptopa'])
  })

  it('skan: blokada EPERM („delete pending”), potem EBUSY przy odczycie nowej wersji – ponawiana, zmiana z drugiego komputera widoczna od razu', async () => {
    const store = await freshStore()
    const t = sampleTransaction({ note: '' })
    await store.saveRecord('transactions', t)
    const rel = recordRelPath('transactions', t)
    failing('stat', `${t.id}.json`, 'EPERM')
    failing('open', `${t.id}.json`, 'EPERM')
    await store.refresh([rel])
    expect((await store.snapshot()).records.transactions.map((e) => e.record.note)).toEqual([''])
    vi.restoreAllMocks()
    await writeFileAtomic(join(store.root, ...rel.split('/')), serializeRecord('transactions', { ...t, note: 'z laptopa', updatedAt: '2026-03-20T10:00:00.000Z' }), store.root)
    const reads = failing('readFile', `${t.id}.json`, 'EBUSY', 1)
    await store.refresh([rel])
    expect(reads.length).toBe(2)
    expect((await store.snapshot()).records.transactions.map((e) => e.record.note)).toEqual(['z laptopa'])
  })

  it('pojedynczy odczyt poza skanem (kopia „-zewnetrzna-” przy zapisie) z chwilowym UNKNOWN – udany, także po odświeżeniu z plikami offline', async () => {
    const store = await freshStore()
    const t = sampleTransaction({ note: '' })
    await store.saveRecord('transactions', t)
    const rel = recordRelPath('transactions', t)
    // A refresh with files only online first (before review R2 it used up a budget the later reads went on with).
    offlineOpens(new Set(await operations(store.root, 6)))
    await store.refresh()
    vi.restoreAllMocks()
    // Another computer's version the watcher has not reported: the write keeps it as a copy, read back at once.
    await writeFileAtomic(join(store.root, ...rel.split('/')), serializeRecord('transactions', { ...t, note: 'z laptopa', updatedAt: '2026-03-20T10:00:00.000Z' }), store.root)
    let cloud = 2
    vi.spyOn(fs, 'open').mockImplementation(((path: unknown, flags?: unknown, ...rest: unknown[]) => {
      const p = String(path)
      if (p.includes('-zewnetrzna-') && p.endsWith('.json') && (flags ?? 'r') === 'r' && cloud-- > 0) return Promise.reject(fsError('UNKNOWN', 'open', p))
      return (real.open as unknown as Fn).call(fs, path, flags, ...rest)
    }) as never)
    await store.saveRecord('transactions', { ...t, note: 'moja' })
    expect(cloud).toBeLessThan(0)
    const snap = await store.snapshot()
    expect(snap.conflicts.map((c) => [c.copy.relPath.includes('-zewnetrzna-'), (c.copy.record as { note?: string } | null)?.note])).toEqual([[true, 'z laptopa']])
    expect(snap.problems.filter((p) => p.relPath.includes('-zewnetrzna-'))).toEqual([])
  })
})

describe('poz. 11 (przegląd R3): fi.json i zgłoszenia obserwatora z pełnymi ponowieniami, plik po nieudanym spojrzeniu w skanie jedną próbą', () => {
  it('otwarcie: fi.json z chwilowym błędem pliku w chmurze (UNKNOWN) wczytany – otwarcie się udaje', async () => {
    const first = await freshStore()
    const fi = join(first.root, 'fi.json')
    let cloud = 1
    vi.spyOn(fs, 'open').mockImplementation(((path: unknown, flags?: unknown, ...rest: unknown[]) => {
      const p = String(path)
      if (p === fi && (flags ?? 'r') === 'r' && cloud-- > 0) return Promise.reject(fsError('UNKNOWN', 'open', p))
      return (real.open as unknown as Fn).call(fs, path, flags, ...rest)
    }) as never)
    const store = new DataStore(first.root, { machineName: 'TEST-PC' })
    await store.open()
    expect(cloud).toBeLessThan(0)
    expect(store.status().readOnly).toBe(false)
  })

  it('zgłoszenie obserwatora: nowy plik z drugiego komputera z chwilowym EIO – wczytany od razu, bez problemu', async () => {
    const store = await freshStore()
    const t = sampleTransaction({ note: 'z laptopa' })
    const rel = recordRelPath('transactions', t)
    await writeFileAtomic(join(store.root, ...rel.split('/')), serializeRecord('transactions', t), store.root)
    const opens = failing('open', `${t.id}.json`, 'EIO', 1)
    await store.refresh([rel])
    expect(opens.length).toBe(2)
    const snap = await store.snapshot()
    expect(snap.records.transactions.map((e) => e.record.note)).toEqual(['z laptopa'])
    expect(snap.problems).toEqual([])
  })

  it('po nieudanym stat w pełnym sprawdzeniu zgłoszenie obserwatora dalej ponawia stat (skrót tylko w skanie)', async () => {
    const store = await freshStore()
    const t = sampleTransaction({ note: '' })
    await store.saveRecord('transactions', t)
    const rel = recordRelPath('transactions', t)
    failing('stat', `${t.id}.json`, 'UNKNOWN')
    await store.refresh()
    vi.restoreAllMocks()
    await writeFileAtomic(join(store.root, ...rel.split('/')), serializeRecord('transactions', { ...t, note: 'z laptopa', updatedAt: '2026-03-20T10:00:00.000Z' }), store.root)
    const stats = failing('stat', `${t.id}.json`, 'EPERM', 2)
    await store.refresh([rel])
    expect(stats.length).toBe(3)
    expect((await store.snapshot()).records.transactions.map((e) => e.record.note)).toEqual(['z laptopa'])
  })

  it('plik trwale zablokowany (EPERM): otwarcie – pełne ponowienia, każde następne pełne sprawdzenie – jedna próba', async () => {
    const first = await freshStore()
    const t = sampleTransaction({ note: '' })
    const rel = recordRelPath('transactions', t)
    await writeFileAtomic(join(first.root, ...rel.split('/')), serializeRecord('transactions', t), first.root)
    const opens = failing('open', `${t.id}.json`, 'EPERM')
    const store = new DataStore(first.root, { machineName: 'TEST-PC' })
    await store.open()
    expect(opens.length).toBe(8)
    await store.refresh()
    await store.refresh()
    expect(opens.length).toBe(8 + 1 + 1)
    expect((await store.snapshot()).problems.map((p) => p.relPath)).toEqual([rel])
  })
  it('znany wpis, którego nowej wersji nie da się odczytać przez trwałą blokadę (EBUSY): pełne sprawdzenie – raz pełne ponowienia, potem jedna próba', async () => {
    const store = await freshStore()
    const t = sampleTransaction({ note: '' })
    await store.saveRecord('transactions', t)
    const rel = recordRelPath('transactions', t)
    await writeFileAtomic(join(store.root, ...rel.split('/')), serializeRecord('transactions', { ...t, note: 'z laptopa', updatedAt: '2026-03-20T10:00:00.000Z' }), store.root)
    const reads = failing('readFile', `${t.id}.json`, 'EBUSY')
    await store.refresh()
    await store.refresh()
    expect(reads.length).toBe(8 + 1)
    expect((await store.snapshot()).records.transactions.map((e) => e.record.note)).toEqual([''])
  })
})

describe('poz. 13: pliki inne niż dane (desktop.ini, notatka) nie są czytane ani zgłaszane', () => {
  it('nieczytelny desktop.ini w folderze kolekcji: brak problemu przy otwarciu i przy pełnym odświeżeniu; notatki nikt nie otwiera', async () => {
    const first = await freshStore()
    const root = first.root
    await first.saveRecord('transactions', sampleTransaction())
    await fs.writeFile(join(root, 'transactions', '2026', 'desktop.ini'), '[.ShellClassInfo]\r\n')
    await fs.writeFile(join(root, 'transactions', 'notatka.txt'), 'moje uwagi')
    // desktop.ini only online (or held): every look at it fails; each look at either file counted.
    const touched: string[] = []
    for (const method of ['open', 'readFile', 'stat'] as const) {
      const orig = real[method] as unknown as Fn
      vi.spyOn(fs, method).mockImplementation(((path: unknown, ...rest: unknown[]) => {
        const p = String(path)
        if (!p.endsWith('desktop.ini') && !p.endsWith('notatka.txt')) return orig.call(fs, path, ...rest)
        touched.push(`${method} ${p}`)
        return p.endsWith('desktop.ini') ? Promise.reject(fsError('UNKNOWN', method, p)) : orig.call(fs, path, ...rest)
      }) as never)
    }
    const store = new DataStore(root, { machineName: 'TEST-PC' })
    await store.open()
    let snap = await store.snapshot()
    expect(snap.problems).toEqual([])
    expect(snap.records.transactions).toHaveLength(1)
    // A full check (focus, every few minutes) and the watcher's report of the directory.
    await store.refresh()
    await store.refresh(['transactions/2026/desktop.ini', 'transactions/2026'])
    snap = await store.snapshot()
    expect(snap.problems).toEqual([])
    // Never opened, read nor even stat-ed: OneDrive is not made to bring them.
    expect(touched).toEqual([])
  })
})

describe('poz. 6: „Zachowaj tę wersję” oryginału nie wyrzuca kopii zapisanej nowszą wersją aplikacji', () => {
  const write = (store: DataStore, rel: string, data: unknown) => fs.writeFile(join(store.root, ...rel.split('/')), typeof data === 'string' ? data : JSON.stringify(data, null, 2))

  it('kopia w nowszym formacie, czytelna: odmowa ze słowem karty, plik kopii zostaje, nic w historii', async () => {
    const store = await freshStore()
    const { entry } = await store.saveRecord('transactions', sampleTransaction({ note: 'oryginał' }))
    const copyRel = entry.relPath.replace('.json', '-LAPTOP.json')
    await write(store, copyRel, { ...entry.record, schemaVersion: 99, note: 'z nowszej wersji', extra: 1 })
    const c = (await store.refresh())!.conflicts.find((x) => x.id === copyRel)!
    expect(c.copy.readOnly).toBe(true)
    expect(keepOriginalRefusal(c)).toBe('Kopię zapisała nowsza wersja aplikacji – zaktualizuj aplikację, żeby o niej zdecydować.')
    const seen = { canonical: c.canonical.mtimeMs, copy: c.copy.mtimeMs }
    const error = await store.resolveConflict(copyRel, 'canonical', seen).catch((e: unknown) => e)
    expect(error).toBeInstanceOf(ReadOnlyError)
    expect((error as Error).message).toBe(keepOriginalRefusal(c))
    expect(await exists(join(store.root, ...copyRel.split('/')))).toBe(true)
    expect(await store.historyList('transactions', entry.record.id)).toEqual([])
    // „Zaakceptuj nowsze” the same: the decision refused with the same word, the copy stays.
    const { results } = await store.resolveConflicts([{ id: copyRel, keep: 'canonical', asOf: seen }])
    expect(results).toEqual([{ id: copyRel, error: keepOriginalRefusal(c) }])
    expect(await exists(join(store.root, ...copyRel.split('/')))).toBe(true)
  })

  it('kopia w nowszym formacie, którego ta wersja nie odczyta (bez rekordu): oznaczona jako nowsza, odmowa, plik zostaje', async () => {
    const store = await freshStore()
    const { entry } = await store.saveRecord('transactions', sampleTransaction({ note: 'oryginał' }))
    const copyRel = entry.relPath.replace('.json', '-LAPTOP.json')
    // A field this version's schema refuses: not readable in the newer format at all.
    await write(store, copyRel, { ...entry.record, schemaVersion: 99, amount: 'inaczej' })
    const c = (await store.refresh())!.conflicts.find((x) => x.id === copyRel)!
    expect(c.copy).toMatchObject({ record: null, readOnly: true })
    expect(copyKeptText(c)).toBe('Kopię zapisała nowsza wersja aplikacji – zaktualizuj aplikację, żeby o niej zdecydować.')
    await expect(store.resolveConflict(copyRel, 'canonical', { canonical: c.canonical.mtimeMs, copy: c.copy.mtimeMs })).rejects.toBeInstanceOf(ReadOnlyError)
    expect(await exists(join(store.root, ...copyRel.split('/')))).toBe(true)
    expect((await store.snapshot()).conflicts.map((x) => x.id)).toEqual([copyRel])
  })

  it('kontrola: kopia uszkodzona (zły JSON) dalej może iść do Kosza przy „Zachowaj” oryginału', async () => {
    const store = await freshStore()
    const { entry } = await store.saveRecord('transactions', sampleTransaction({ note: 'oryginał' }))
    const copyRel = entry.relPath.replace('.json', '-LAPTOP.json')
    await write(store, copyRel, '{ "urwany": ')
    const c = (await store.refresh())!.conflicts.find((x) => x.id === copyRel)!
    expect(c.copy.record).toBeNull()
    expect(c.copy.readOnly).toBeUndefined()
    expect(keepOriginalRefusal(c)).toBe('')
    await store.resolveConflict(copyRel, 'canonical', { canonical: c.canonical.mtimeMs, copy: c.copy.mtimeMs })
    expect(await exists(join(store.root, ...copyRel.split('/')))).toBe(false)
    expect((await store.snapshot()).conflicts).toEqual([])
  })

  it('kopia nieczytelna w chwili decyzji (OneDrive przynosi nową wersję): odmowa, plik kopii zostaje (FI: plik staje się problemem, nie kopią)', async () => {
    const store = await freshStore()
    const { entry } = await store.saveRecord('transactions', sampleTransaction({ note: 'oryginał' }))
    const copyRel = entry.relPath.replace('.json', '-LAPTOP.json')
    await write(store, copyRel, { ...entry.record, note: 'kopia' })
    const c = (await store.refresh())!.conflicts.find((x) => x.id === copyRel)!
    // Another version of the copy comes and cannot be read yet.
    await write(store, copyRel, { ...entry.record, note: 'kopia nowsza', updatedAt: '2026-03-20T10:00:00.000Z' })
    failing('readFile', '-LAPTOP.json', 'UNKNOWN')
    failing('open', '-LAPTOP.json', 'UNKNOWN')
    await expect(store.resolveConflict(copyRel, 'canonical', { canonical: c.canonical.mtimeMs, copy: c.copy.mtimeMs })).rejects.toBeInstanceOf(ConflictChangedError)
    expect(await exists(join(store.root, ...copyRel.split('/')))).toBe(true)
    const snap = await store.snapshot()
    expect(snap.conflicts).toEqual([])
    expect(snap.problems).toEqual([expect.objectContaining({ relPath: copyRel, unreadable: true })])
  })
})

describe('poz. 11 + 6: strona konfliktu, której nie da się teraz sprawdzić – nic nie rozstrzygane', () => {
  it('oryginał nie daje się sprawdzić (EPERM) w chwili „Zachowaj kopię”: odmowa ze słowem, wpis w budżecie i plik oryginału bez zmian', async () => {
    const store = await freshStore()
    const { entry } = await store.saveRecord('transactions', sampleTransaction({ note: 'oryginał' }))
    const copyRel = entry.relPath.replace('.json', '-LAPTOP.json')
    await fs.writeFile(join(store.root, ...copyRel.split('/')), serializeRecord('transactions', { ...entry.record, note: 'kopia' }))
    const c = (await store.refresh())!.conflicts.find((x) => x.id === copyRel)!
    const before = await fs.readFile(join(store.root, ...entry.relPath.split('/')), 'utf8')
    failing('stat', `${entry.record.id}.json`, 'EPERM')
    failing('open', `${entry.record.id}.json`, 'EPERM')
    const error = await store.resolveConflict(copyRel, 'copy', { canonical: c.canonical.mtimeMs, copy: c.copy.mtimeMs }).catch((e: unknown) => e)
    expect((error as Error).message).toBe(`Plik ${entry.relPath} jest teraz niedostępny (OneDrive może go jeszcze pobierać) – decyzja wstrzymana, spróbuj za chwilę.`)
    vi.restoreAllMocks()
    expect(await fs.readFile(join(store.root, ...entry.relPath.split('/')), 'utf8')).toBe(before)
    const snap = await store.snapshot()
    expect(snap.records.transactions.map((e) => e.record.note)).toEqual(['oryginał'])
    expect(snap.conflicts.map((x) => x.id)).toEqual([copyRel])
  })
})

describe('poz. 12: kopie ZIP – ponowiony odczyt, odstęp przed drugą próbą, nieczytelny plik z nazwą', () => {
  async function folderOfTwo(): Promise<string> {
    const root = tempDir()
    await fs.mkdir(join(root, 'transactions'), { recursive: true })
    await fs.writeFile(join(root, 'transactions', 'a.json'), '{"a":1}', 'utf8')
    await fs.writeFile(join(root, 'transactions', 'b.json'), '{"b":2}', 'utf8')
    return root
  }

  it('chwilowy błąd pliku w chmurze (UNKNOWN) przy otwarciu – kopia powstaje w całości', async () => {
    const root = await folderOfTwo()
    // Three failures: more than the two attempts of the whole ZIP would survive without retrying the open.
    const calls = failing('open', `${join('transactions', 'b.json')}`, 'UNKNOWN', 3)
    const out = join(tempDir(), 'kopia.zip')
    const res = await zipFolder(root, out, (rel) => !isIgnoredPath(rel), undefined, 5)
    expect(res.files).toBe(2)
    expect((await readZip(out)).get('transactions/b.json')).toBe('{"b":2}')
    expect(calls.length).toBe(4)
  })

  it('plik trwale nieczytelny: błąd z nazwą pliku (bez surowego „UNKNOWN”), druga próba dopiero po odstępie, bez pliku tymczasowego', async () => {
    const root = await folderOfTwo()
    const calls = failing('open', `${join('transactions', 'b.json')}`, 'UNKNOWN')
    const outDir = tempDir()
    const gap = 250
    const error = await zipFolder(root, join(outDir, 'kopia.zip'), (rel) => !isIgnoredPath(rel), undefined, gap).catch((e: unknown) => e)
    expect((error as Error).message).toBe('Nie można odczytać pliku transactions/b.json (OneDrive jeszcze go nie pobrał?) – plik ZIP nie powstał. Spróbuj ponownie za chwilę.')
    expect(unreadableFileOf(error)).toBe('transactions/b.json')
    expect((error as { code?: string }).code).toBe('UNKNOWN')
    // Two attempts of 8 tries each; the second one only after the gap.
    expect(calls.length).toBe(16)
    expect(calls[8]! - calls[7]!).toBeGreaterThanOrEqual(gap - 10)
    expect(await fs.readdir(outDir)).toEqual([])
  })

  it('kopia dzienna ze sklepu (zipData): plik z dysku nieczytelny – błąd z nazwą pliku; plik znikający (EPERM „delete pending”) – pominięty', async () => {
    const store = await freshStore()
    const { entry } = await store.saveRecord('transactions', sampleTransaction({ note: 'oryginał' }))
    // A copy is read from the disk (not from memory) when the ZIP is made.
    const copyRel = entry.relPath.replace('.json', '-LAPTOP.json')
    await fs.writeFile(join(store.root, ...copyRel.split('/')), serializeRecord('transactions', { ...entry.record, note: 'kopia' }))
    await store.refresh()
    failing('open', '-LAPTOP.json', 'EIO')
    const error = await store.zipData(join(tempDir(), 'dzienna.zip')).catch((e: unknown) => e)
    expect((error as Error).message).toMatch(/^Nie można odczytać pliku transactions\/2026\/.+-LAPTOP\.json \(OneDrive jeszcze go nie pobrał\?\)/)
    expect(unreadableFileOf(error)).toBe(copyRel)
    vi.restoreAllMocks()
    // Windows answers EPERM for a file being deleted until it is gone: gone by lstat – left out, the backup made.
    await fs.rm(join(store.root, ...copyRel.split('/')))
    failing('open', '-LAPTOP.json', 'EPERM')
    const out = join(tempDir(), 'dzienna.zip')
    await store.zipData(out)
    expect([...(await readZip(out)).keys()].filter((n) => n.includes('LAPTOP'))).toEqual([])
  })
})
