// KOP-1: kopia dzienna (i tygodniowa) ma dzień warszawski, nie dzień ze strefy systemu jak reszta aplikacji (nazwa eksportu ZIP, wiek kopii)
import { promises as fs } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { Settings } from 'luxon'
import { afterEach, expect, it } from 'vitest'
import { manualBackup, runBackups, type DataSource } from '../../src/main/datastore/backup'
import { warsawNow } from '../../src/shared/calc/dates'

const zone = Settings.defaultZone
const dirs: string[] = []

afterEach(async () => {
  // Back to the system zone, and the temporary folders away.
  Settings.defaultZone = zone
  for (const d of dirs.splice(0)) await fs.rm(d, { recursive: true, force: true })
})

/** A stand-in for the data folder's store: writes a small file in place of the ZIP. */
const source: DataSource = {
  async zipData(outFile: string) {
    await fs.mkdir(dirname(outFile), { recursive: true })
    await fs.writeFile(outFile, 'zip')
    return { files: 1, bytes: 3 }
  }
}

it('KOP-1: kopia dzienna nosi dzień warszawski – 23.12 o 00:30 w Warszawie to daily/2026-12-23.zip, także gdy komputer ma strefę UTC', async () => {
  // A computer whose zone is UTC (a trip, the acceptance VM): luxon's default zone is the system's.
  Settings.defaultZone = 'UTC'
  const backups = await fs.mkdtemp(join(tmpdir(), 'fi-kop1-'))
  dirs.push(backups)
  // 22.12, 23:30 UTC = 23.12, 00:30 in Warsaw (CET, UTC+1).
  const now = new Date('2026-12-22T23:30:00Z')
  expect(warsawNow(now).date).toBe('2026-12-23')
  const file = await runBackups(source, backups, now)
  // The same day the app shows everywhere else (the ZIP export's name `Financial-Intel-${warsawNow().date}.zip`).
  expect(file).toBe(join(backups, 'daily', `${warsawNow(now).date}.zip`))
})

it('KOP-1: kopia ręczna nosi czas warszawski, tygodniowa – tydzień ISO dnia warszawskiego', async () => {
  Settings.defaultZone = 'UTC'
  const backups = await fs.mkdtemp(join(tmpdir(), 'fi-kop1-'))
  dirs.push(backups)
  // Sunday 27.12, 23:30 UTC = Monday 28.12, 00:30 in Warsaw – ISO week 53.
  const now = new Date('2026-12-27T23:30:00Z')
  expect(await manualBackup(source, backups, now)).toBe(join(backups, 'manual', '2026-12-28_003000.zip'))
  await runBackups(source, backups, now)
  expect(await fs.readdir(join(backups, 'weekly'))).toEqual(['2026-W53.zip'])
})
