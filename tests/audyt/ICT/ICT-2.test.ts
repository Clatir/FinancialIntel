// bug ICT-2: chwilowy błąd stat korzenia folderu ICTTJ albo journal.json (inny niż ENOENT) kończy się stanem „to nie folder
// ICTTJ” (brak journal.json), a komputer porzuca ostatnią dobrą migawkę – publikuje pustą
import { promises as fs } from 'node:fs'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { IctjSnapshot } from '../../../src/shared/ictj'
import { IctjSource } from '../../../src/main/ictj/source'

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
  const base = await mkdtemp(join(tmpdir(), 'fi-audyt-ict2-'))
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

async function goodSource(root: string): Promise<{ src: IctjSource; seen: IctjSnapshot[] }> {
  const seen: IctjSnapshot[] = []
  const src = new IctjSource({ onSnapshot: (s) => seen.push(s), log: () => undefined })
  sources.push(src)
  const first = await src.setDir(root)
  expect(first.status).toBe('ok')
  expect(first.entries.map((e) => e.id)).toEqual([W1])
  return { src, seen }
}

describe('ICT-2', () => {
  it.fails('ICT-2: chwilowy błąd stat journal.json (EBUSY) – ostatnia dobra migawka zostaje z ostrzeżeniem, nie „to nie folder ICTTJ”', async () => {
    const root = await ictjFolder()
    const { src } = await goodSource(root)
    statFails(join(root, 'journal.json'), 'EBUSY')
    const next = await src.refresh()
    expect(next.status).not.toBe('not-ictj')
    expect(next.status).toBe('ok')
    expect(next.entries.map((e) => e.id)).toEqual([W1])
  })

  it.fails('ICT-2: chwilowy błąd stat korzenia (UNKNOWN – folder jest, ale nieczytelny, B53) – ostatnia dobra migawka zostaje, nie „to nie folder ICTTJ”', async () => {
    const root = await ictjFolder()
    const { src } = await goodSource(root)
    statFails(root, 'UNKNOWN')
    const next = await src.refresh()
    expect(next.status).not.toBe('not-ictj')
    expect(next.status).toBe('ok')
    expect(next.entries.map((e) => e.id)).toEqual([W1])
  })
})
