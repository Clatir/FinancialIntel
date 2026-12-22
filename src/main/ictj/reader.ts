/**
 * Reading the ICT Trade Journal's data folder (D60): only `payouts/` and `forecasts/`, read only – FI never writes in
 * it (CLAUDE.md, „ICTTJ – wzorce i granica”). A file FI cannot read is skipped with a warning. The files read make the
 * snapshot in `shared/ictj.ts` (`ictjSnapshotOf` – the phone's copy of the folder on OneDrive makes it the same way, T605).
 */
import { promises as fs } from 'node:fs'
import { join } from 'node:path'
import {
  ICTJ_FORECAST_FILE,
  ICTJ_JOURNAL,
  ICTJ_MAX_FILE_BYTES,
  ICTJ_PAYOUT_FILE,
  ictjSnapshotOf,
  parseIctjForecast,
  parseIctjPayout,
  type IctjEntry,
  type IctjForecast,
  type IctjForecastRead,
  type IctjPayoutRead,
  type IctjSnapshot
} from '@shared/ictj'
import { plainError } from '@shared/plainError'
import { DataStore } from '../datastore/store'
import { ictjJournalIn } from './boundary'

async function readJson(file: string): Promise<unknown> {
  const st = await fs.stat(file)
  if (!st.isFile() || st.size > ICTJ_MAX_FILE_BYTES) throw new Error('not a record')
  return JSON.parse(await fs.readFile(file, 'utf8'))
}

/** A folder's names; a folder not there yet is empty – any other error (OneDrive busy, no access) is the caller's (B73). */
const names = (dir: string): Promise<string[]> =>
  fs.readdir(dir).catch((e: NodeJS.ErrnoException) => {
    if (e.code === 'ENOENT') return []
    throw e
  })

/** An error of a folder's listing as the snapshot says it (B73). */
class ListingError extends Error {}

/**
 * ICTTJ's journal in a folder `inspect` did not find ICTTJ's (ICT-2): 'ictj' – there now and ICTTJ's (its stat failed a
 * moment ago: OneDrive replacing the file); 'none' – no `journal.json` (ENOENT) or another app's; else the code of its stat
 * failing now (EBUSY, UNKNOWN) – a read that failed, never „not ICTTJ's”.
 */
async function journalNow(dir: string): Promise<'ictj' | 'none' | { failed: string }> {
  try {
    await fs.stat(join(dir, ICTJ_JOURNAL))
  } catch (e) {
    const code = (e as NodeJS.ErrnoException).code
    return code === 'ENOENT' || code === 'ENOTDIR' ? 'none' : { failed: code ?? plainError((e as Error).message) }
  }
  return (await ictjJournalIn(dir)) ? 'ictj' : 'none'
}

export async function readIctjFolder(dir: string, now = new Date()): Promise<IctjSnapshot> {
  const readAt = now.toISOString()
  const base = { dir, entries: [] as IctjEntry[], forecasts: [] as IctjForecast[], warnings: [] as string[], readAt }
  // Only „no such folder” is missing (B53). A folder there but not read now – its stat or its journal's failing otherwise
  // (a drive not ready, OneDrive busy with it) – is a read that failed: the last good snapshot stays (ICT-2), never
  // „not ICTTJ's”, which drops it.
  const kind = await DataStore.inspect(dir).catch(() => 'unavailable' as const)
  if (kind === 'missing') return { ...base, status: 'missing', message: 'Folder ICTTJ jest niedostępny – OneDrive mógł się jeszcze nie uruchomić albo dysk jest odłączony.' }
  if (kind !== 'ictj') {
    const journal = kind === 'data' ? 'none' : await journalNow(dir)
    if (journal !== 'ictj') {
      if (journal !== 'none') return { ...base, status: 'error', message: `Nie udało się odczytać folderu ICTTJ – journal.json: ${journal.failed}.` }
      if (kind === 'unavailable') return { ...base, status: 'error', message: 'Nie udało się odczytać folderu ICTTJ – folder jest, ale chwilowo nieczytelny.' }
      return { ...base, status: 'not-ictj', message: 'W tym folderze nie ma danych ICT Trade Journal (brak pliku journal.json).' }
    }
  }

  const payouts: IctjPayoutRead[] = []
  let complete = true
  // A payouts' folder not listed (B73): the snapshot is an error – never „read” with its entries missing (the XTB inflows
  // would show as without an entry, the dockings as deleted in ICTTJ).
  const listed = (d: string, rel: string, optional: boolean): Promise<string[]> =>
    fs.readdir(d).catch((e: NodeJS.ErrnoException) => {
      if (optional && e.code === 'ENOENT') return []
      if (e.code === 'ENOENT') {
        complete = false
        return []
      }
      throw new ListingError(`nie udało się odczytać ${rel}: ${e.code ?? e.message}`)
    })
  try {
    for (const year of (await listed(join(dir, 'payouts'), 'payouts', true)).filter((n) => /^\d{4}$/.test(n)).sort()) {
      for (const file of (await listed(join(dir, 'payouts', year), `payouts/${year}`, false)).sort()) {
        const name = ICTJ_PAYOUT_FILE.exec(file)
        if (!name) continue
        let parsed: IctjPayoutRead['parsed'] = null
        try {
          parsed = parseIctjPayout(await readJson(join(dir, 'payouts', year, file)))
        } catch {
          parsed = null
        }
        payouts.push({ path: `payouts/${year}/${file}`, id: name[2]!, parsed })
      }
    }
    // The scenarios not listed: their goals stay as they are (no scenario to follow changes nothing) – a warning.
    let forecastsUnlisted: string | null = null
    const forecastFiles = await names(join(dir, 'forecasts')).catch((e: NodeJS.ErrnoException) => {
      forecastsUnlisted = `forecasts: nie udało się odczytać folderu (${e.code ?? e.message})`
      return [] as string[]
    })
    const forecasts: IctjForecastRead[] = []
    for (const file of forecastFiles.sort()) {
      if (!ICTJ_FORECAST_FILE.test(file)) continue
      let parsed: IctjForecastRead['parsed'] = null
      try {
        parsed = parseIctjForecast(await readJson(join(dir, 'forecasts', file)))
      } catch {
        parsed = null
      }
      forecasts.push({ path: `forecasts/${file}`, parsed })
    }
    return ictjSnapshotOf({ dir, readAt }, payouts, forecasts, { complete, forecastsUnlisted })
  } catch (e) {
    return { ...base, status: 'error', message: e instanceof ListingError ? `Nie udało się odczytać folderu ICTTJ – ${e.message}.` : `Nie udało się odczytać folderu ICTTJ: ${plainError((e as Error).message)}` }
  }
}
