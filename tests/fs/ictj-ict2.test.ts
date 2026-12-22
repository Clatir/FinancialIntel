// ICT-2 (przegląd poprawności 22.12.2026): a moment's failure of the ICTTJ folder's stat or of its journal.json's (other than
// ENOENT – OneDrive replacing the file, a network drive busy, B53) is a read that failed: the computer keeps the last good
// snapshot with the warning (B73, as the phone does – T603), never „to nie folder ICTTJ” with an empty one (the engine
// losing its pairs to dock and the pool „Podatek” before the start until the next read). Only „no such file” says so.
import { promises as fs } from 'node:fs'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ICTJ_LAST_READ_FAILED, type IctjSnapshot } from '@shared/ictj'
import { IctjSource } from '../../src/main/ictj/source'
import { readIctjFolder } from '../../src/main/ictj/reader'

// Synthetic data only.
const W1 = '01KPAY00000000000000000001'
const payout = (id: string, date: string, amount: number) => ({
  schemaVersion: 1,
  id,
  createdAt: `${date}T10:00:00.000Z`,
  updatedAt: `${date}T10:00:00.000Z`,
  kind: 'withdrawal',
  date,
  amount,
  pool: 'current',
  note: '',
  categoryId: null,
  goal: null
})

async function write(root: string, rel: string, data: unknown): Promise<void> {
  const file = join(root, rel)
  await fs.mkdir(join(file, '..'), { recursive: true })
  await fs.writeFile(file, `${JSON.stringify(data, null, 2)}\n`)
}

const temps: string[] = []
const sources: IctjSource[] = []
afterEach(async () => {
  vi.restoreAllMocks()
  for (const s of sources.splice(0)) s.stop()
  for (const d of temps.splice(0)) await rm(d, { recursive: true, force: true })
})

async function ictjFolder(): Promise<string> {
  const base = await mkdtemp(join(tmpdir(), 'fi-ict2-'))
  temps.push(base)
  const root = join(base, 'ICTJ')
  await write(root, 'journal.json', { schemaVersion: 1, settings: {} })
  await write(root, `payouts/2026/2026-10-16_${W1}.json`, payout(W1, '2026-10-16', 1200))
  return root
}

const busy = (code: string) => Object.assign(new Error(`${code}: resource busy or locked, stat`), { code })

/** fs.stat of one path fails for a moment with this code (OneDrive / a network drive busy with it). */
function statFails(path: string, code: string): void {
  const real = fs.stat.bind(fs)
  vi.spyOn(fs, 'stat').mockImplementation(((p: Parameters<typeof fs.stat>[0], ...rest: unknown[]) =>
    String(p) === path ? Promise.reject(busy(code)) : (real as (...a: unknown[]) => Promise<unknown>)(p, ...rest)) as typeof fs.stat)
}

/** fs.stat of one path, call by call: a code fails it (null – the real stat); the last one goes on for every later call. */
function statSequence(path: string, codes: ReadonlyArray<string | null>): void {
  const real = fs.stat.bind(fs)
  let n = 0
  vi.spyOn(fs, 'stat').mockImplementation(((p: Parameters<typeof fs.stat>[0], ...rest: unknown[]) => {
    if (String(p) !== path) return (real as (...a: unknown[]) => Promise<unknown>)(p, ...rest)
    const code = codes[Math.min(n++, codes.length - 1)]
    return code ? Promise.reject(busy(code)) : (real as (...a: unknown[]) => Promise<unknown>)(p, ...rest)
  }) as typeof fs.stat)
}

async function goodSource(root: string): Promise<{ src: IctjSource; seen: IctjSnapshot[] }> {
  const seen: IctjSnapshot[] = []
  const src = new IctjSource({ onSnapshot: (s) => seen.push(s), log: () => undefined })
  sources.push(src)
  const first = await src.setDir(root)
  expect(first.status).toBe('ok')
  expect(first.entries.map((e) => e.id)).toEqual([W1])
  return { src, seen }
}

describe('ICT-2: chwilowy błąd odczytu folderu ICTTJ nie jest „to nie folder ICTTJ”', () => {
  it('ICT-2: chwilowy błąd stat journal.json (EBUSY) – ostatnia dobra migawka zostaje z ostrzeżeniem, nie „to nie folder ICTTJ”', async () => {
    const root = await ictjFolder()
    const { src } = await goodSource(root)
    statFails(join(root, 'journal.json'), 'EBUSY')
    const next = await src.refresh()
    expect(next.status).not.toBe('not-ictj')
    expect(next.status).toBe('ok')
    expect(next.entries.map((e) => e.id)).toEqual([W1])
    expect(next.warnings.at(-1)).toBe(`${ICTJ_LAST_READ_FAILED} Nie udało się odczytać folderu ICTTJ – journal.json: EBUSY.`)
  })

  it('ICT-2: chwilowy błąd stat korzenia (UNKNOWN – folder jest, ale nieczytelny, B53) – ostatnia dobra migawka zostaje, nie „to nie folder ICTTJ”', async () => {
    const root = await ictjFolder()
    const { src } = await goodSource(root)
    statFails(root, 'UNKNOWN')
    const next = await src.refresh()
    expect(next.status).not.toBe('not-ictj')
    expect(next.status).toBe('ok')
    expect(next.entries.map((e) => e.id)).toEqual([W1])
  })

  it('ICT-2: bez wcześniejszej dobrej migawki – błąd odczytu z powodem, nie „brak pliku journal.json”', async () => {
    const root = await ictjFolder()
    statFails(join(root, 'journal.json'), 'EBUSY')
    expect(await readIctjFolder(root)).toMatchObject({ status: 'error', entries: [], message: 'Nie udało się odczytać folderu ICTTJ – journal.json: EBUSY.' })
  })

  it('ICT-2: folder bez journal.json (ENOENT) i folder innej aplikacji – nadal „to nie folder ICTTJ”', async () => {
    const root = await ictjFolder()
    await fs.rm(join(root, 'journal.json'))
    await fs.rm(join(root, 'payouts'), { recursive: true })
    await write(root, 'notes.txt', 'x')
    expect((await readIctjFolder(root)).status).toBe('not-ictj')
    // Another app's journal (no ICTTJ field, no ICTTJ folder beside it – T628).
    await write(root, 'journal.json', { entries: [] })
    expect((await readIctjFolder(root)).status).toBe('not-ictj')
  })

  it('ICT-2 (przegląd R1): stat dziennika pada, za chwilę się udaje, potem znowu pada – jedno spojrzenie rozstrzyga, odczyt idzie dalej', async () => {
    const root = await ictjFolder()
    // `inspect` – EBUSY; the reader's look – the file there; any later stat of it – EBUSY (before: a second stat of the
    // same check swallowed it as „no journal” – „to nie folder ICTTJ”).
    statSequence(join(root, 'journal.json'), ['EBUSY', null, 'EBUSY'])
    const snap = await readIctjFolder(root)
    expect(snap.status).toBe('ok')
    expect(snap.entries.map((e) => e.id)).toEqual([W1])
  })

  it('ICT-2 (przegląd R1): chwilowe ENOENT dziennika (OneDrive go podmienia) zaraz po dobrym odczycie – dobra migawka zostaje; dziennik naprawdę usunięty – „to nie folder ICTTJ” przy drugim odczycie z rzędu', async () => {
    const root = await ictjFolder()
    const { src } = await goodSource(root)
    statFails(join(root, 'journal.json'), 'ENOENT')
    const replaced = await src.refresh()
    expect(replaced).toMatchObject({ status: 'ok', entries: [expect.objectContaining({ id: W1 })] })
    expect(replaced.warnings.at(-1)).toBe(`${ICTJ_LAST_READ_FAILED} W tym folderze nie ma danych ICT Trade Journal (brak pliku journal.json).`)
    // OneDrive put it back: a good read again, the warning gone.
    vi.restoreAllMocks()
    const back = await src.refresh()
    expect(back).toMatchObject({ status: 'ok', warnings: [] })
    // Deleted for good (the folder no longer ICTTJ's): the first read keeps the good one, the next says it.
    await fs.rm(join(root, 'journal.json'))
    expect((await src.refresh()).status).toBe('ok')
    expect(await src.refresh()).toMatchObject({ status: 'not-ictj', entries: [] })
    // Chosen anew while not ICTTJ's: said at once.
    expect((await src.setDir(root)).status).toBe('not-ictj')
  })
})
