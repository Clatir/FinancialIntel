/**
 * The age of the newest backup and when it is a warning – one rule for the Windows notification and Ustawienia → Kopie
 * zapasowe (D149): whole days of Warsaw, a warning from 3 days on (F2: the daily one is made every day the app runs).
 */
import { daysBetween, warsawNow } from './calc/dates'

export const BACKUP_STALE_DAYS = 3

/** Whole days of Warsaw since a backup was made (0 – today). */
export const backupDays = (mtimeMs: number, now = new Date()): number => daysBetween(warsawNow(new Date(mtimeMs)).date, warsawNow(now).date)

export const backupStale = (days: number): boolean => days >= BACKUP_STALE_DAYS

export const backupDaysText = (days: number): string => (days <= 0 ? 'dziś' : days === 1 ? 'wczoraj' : `${days} dni temu`)

/**
 * The newest backup's time: of the listed ones (never the one before a migration – it is no copy of the running data) or
 * `known` – the last one seen of a folder that cannot be listed now (a drive unplugged); null = none at all.
 */
export function newestBackupMs(files: ReadonlyArray<{ kind: string; mtimeMs: number }>, known: number | null = null): number | null {
  let newest = known
  for (const f of files) if (f.kind !== 'pre-migration' && (newest == null || f.mtimeMs > newest)) newest = f.mtimeMs
  return newest
}
