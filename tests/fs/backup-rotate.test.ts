// adapted from ICTTJ tests/fs/backup-status.test.ts @ d0ce151 (a failed rotation is no failed backup)
/**
 * An old ZIP held while the rotation removes it (OneDrive syncing it, an antivirus – EBUSY / EPERM; dryf 21.12.2026,
 * items 4–5): the backup just made stands – the daily one counts as made (no „Kopie zapasowe nie powstają”), „Kopia teraz”
 * says it was made, the import goes on after its backup – the other old ZIPs still go, the weekly rotation runs after
 * a daily one that failed, and the held one waits for the next rotation. Before, the first `fs.rm` that threw failed it all.
 */
import { promises as fs } from 'node:fs'
import { dirname, join } from 'node:path'
import { tmpdir } from 'node:os'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { DAILY_KEEP, IMPORT_KEEP, MANUAL_KEEP, WEEKLY_KEEP, importBackup, manualBackup, runBackups, type DataSource } from '../../src/main/datastore/backup'
import type { ZipResult } from '../../src/main/datastore/zip'

const dirs: string[] = []
async function backupsDir(): Promise<string> {
  const dir = await fs.mkdtemp(join(tmpdir(), 'fi-backup-rotate-'))
  dirs.push(dir)
  return join(dir, 'backups')
}

afterEach(async () => {
  vi.restoreAllMocks()
  for (const d of dirs.splice(0)) await fs.rm(d, { recursive: true, force: true })
})

/** The data's ZIP as a store writes it (here: a few bytes – the rotation is what is tested). */
const source: DataSource = {
  zipData: async (out) => {
    await fs.mkdir(dirname(out), { recursive: true })
    await fs.writeFile(out, 'zip')
    return { files: 1, bytes: 3 } as ZipResult
  }
}

async function seed(dir: string, names: string[]): Promise<void> {
  await fs.mkdir(dir, { recursive: true })
  for (const n of names) await fs.writeFile(join(dir, n), n)
}

/** `fs.rm` of `held` refused every time with EBUSY (a lock that outlasts the retries); the calls on it counted. */
function hold(held: string): { calls: () => number } {
  const realRm = fs.rm.bind(fs)
  let calls = 0
  vi.spyOn(fs, 'rm').mockImplementation(((path: Parameters<typeof fs.rm>[0], options?: Parameters<typeof fs.rm>[1]) => {
    if (String(path) === held) {
      calls++
      return Promise.reject(Object.assign(new Error(`EBUSY: resource busy or locked, unlink '${held}'`), { code: 'EBUSY' }))
    }
    return realRm(path, options)
  }) as typeof fs.rm)
  return { calls: () => calls }
}

const days = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => `2026-10-${String(from + i).padStart(2, '0')}.zip`)
const weeks = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => `2026-W${String(from + i).padStart(2, '0')}.zip`)
const stamps = (n: number) => Array.from({ length: n }, (_, i) => `2026-10-${String(i + 1).padStart(2, '0')}_080000.zip`)

describe('rotacja kopii nie psuje kopii (dryf 4–5)', () => {
  it('kopia dzienna: zablokowany najstarszy ZIP – kopia jest, reszta nadmiarowych usunięta, tygodniowe przycięte, błąd tylko do logu', async () => {
    const backups = await backupsDir()
    // 16 daily ones (1–16 October) and 10 weekly ones (W30–W39); today 17 October, in W42.
    await seed(join(backups, 'daily'), days(1, 16))
    await seed(join(backups, 'weekly'), weeks(30, 39))
    const held = hold(join(backups, 'daily', '2026-10-01.zip'))
    const rotateErrors: unknown[] = []
    const file = await runBackups(source, backups, new Date('2026-10-17T09:00:00Z'), rotateErrors)
    expect(file).toBe(join(backups, 'daily', '2026-10-17.zip'))
    // 17 daily ones, 14 kept: the held one stays till the next rotation, the other two over the limit are gone.
    expect((await fs.readdir(join(backups, 'daily'))).sort()).toEqual(['2026-10-01.zip', ...days(4, 17)])
    expect(DAILY_KEEP).toBe(14)
    // The weekly rotation ran after the daily one failed: this week's copy made, the 8 newest kept.
    expect((await fs.readdir(join(backups, 'weekly'))).sort()).toEqual([...weeks(33, 39), '2026-W42.zip'])
    expect(WEEKLY_KEEP).toBe(8)
    expect(rotateErrors).toHaveLength(1)
    expect((rotateErrors[0] as NodeJS.ErrnoException).code).toBe('EBUSY')
    // Retried over the lock before it was given up (`withRetry`).
    expect(held.calls()).toBeGreaterThan(1)
  })

  it('kopia przed importem i kopia ręczna nie rzucają: plik zwrócony, pozostałe nadmiarowe usunięte', async () => {
    const backups = await backupsDir()
    await seed(join(backups, 'pre-import'), stamps(IMPORT_KEEP + 1))
    await seed(join(backups, 'manual'), stamps(MANUAL_KEEP + 1))
    hold(join(backups, 'pre-import', '2026-10-01_080000.zip'))
    const importErrors: unknown[] = []
    const before = await importBackup(source, backups, new Date('2026-10-30T10:00:00+01:00'), importErrors)
    expect(before).toBe(join(backups, 'pre-import', '2026-10-30_100000.zip'))
    expect(await fs.readFile(before, 'utf8')).toBe('zip')
    // 12 there, 10 kept: the held one stays, the next oldest is gone.
    const imports = (await fs.readdir(join(backups, 'pre-import'))).sort()
    expect(imports).toHaveLength(IMPORT_KEEP + 1)
    expect(imports.slice(0, 2)).toEqual(['2026-10-01_080000.zip', '2026-10-03_080000.zip'])
    expect(importErrors).toHaveLength(1)

    vi.restoreAllMocks()
    hold(join(backups, 'manual', '2026-10-01_080000.zip'))
    const manualErrors: unknown[] = []
    const made = await manualBackup(source, backups, new Date('2026-10-30T10:00:00+01:00'), manualErrors)
    expect(made).toBe(join(backups, 'manual', '2026-10-30_100000.zip'))
    expect((await fs.readdir(join(backups, 'manual'))).sort()).toEqual(['2026-10-01_080000.zip', ...stamps(MANUAL_KEEP + 1).slice(2), '2026-10-30_100000.zip'])
    expect(manualErrors).toHaveLength(1)
    // The callers that pass no list of errors: no throw either.
    await expect(manualBackup(source, backups, new Date('2026-10-30T10:01:00+01:00'))).resolves.toBe(join(backups, 'manual', '2026-10-30_100100.zip'))
  })
})
