/**
 * ICT Trade Journal's data folder on this computer (T627, T628 – the review of 1.24.0, M-3 (a) and M-4): a folder holding ICTTJ's
 * journal, and every folder in it – Financial Intel never writes there (CLAUDE.md, „ICTTJ – wzorce i granica”): no data folder, no
 * folder of backups. The journal told from another app's `journal.json` by the rule the phone has too (`isIctjFolder`); a folder of
 * FI's data holding ICTTJ's journal as well is ICTTJ's. The folder itself not looked into (its journal's stat failing otherwise than
 * „no such file”) is refused too – FI never writes where it could not look; a folder above it not looked into is no ICTTJ's (B120).
 * Only reading.
 */
import { promises as fs } from 'node:fs'
import { dirname, join } from 'node:path'
import { ICTJ_JOURNAL, ICTJ_MAX_FILE_BYTES, ictjFolderText, isIctjFolder } from '@shared/ictj'
import type { FolderKind } from '../datastore/store'

/**
 * ICTTJ's journal found: its path, and whether it is in a folder above the one asked about; `unread` – the folder's own
 * `journal.json` not looked at (its stat failed – EBUSY, UNKNOWN: OneDrive busy with it): ICTTJ's until it is.
 */
export interface IctjFound {
  journal: string
  inside: boolean
  unread?: string
}

/**
 * ICTTJ's journal in a folder above the one asked about – its path; null – none: no `journal.json`, one of another app, or the
 * folder not looked into (a network share one may pass through but not list – B120: no ICTTJ's folder, never an error). A journal
 * there but not read (too big, locked, still coming from the cloud) is ICTTJ's.
 */
export async function ictjJournalIn(dir: string): Promise<string | null> {
  const found = await ictjJournalState(dir)
  return typeof found === 'string' ? found : null
}

/**
 * ICTTJ's journal in the very folder FI would write in (a data folder, its subfolder, a folder of backups): found; its stat failed
 * otherwise than „no such file” – `unread`, refused all the same (never B120's „none” – the folder itself is where FI would write);
 * null – none.
 */
export async function ictjJournalAt(dir: string): Promise<IctjFound | null> {
  const found = await ictjJournalState(dir)
  if (found == null) return null
  return typeof found === 'string' ? { journal: found, inside: false } : { journal: join(dir, ICTJ_JOURNAL), inside: false, unread: found.failed }
}

/** The refusal of a folder ICTTJ's journal was found for: the journal named (`ictjFolderText`), or – not looked at – said so. */
export function ictjRefusalText(found: IctjFound, next?: string): string {
  if (!found.unread) return ictjFolderText(found.journal, found.inside, next)
  return `Nie udało się sprawdzić pliku ${found.journal} (${found.unread}) – to może być folder danych ICT Trade Journal, a w nim Financial Intel nigdy nie zapisuje. Spróbuj ponownie za chwilę albo wybierz inny folder.`
}

/**
 * Why opening, the FinancialIntel subfolder or the repair of fi.json refuse a folder (`kind` – what `inspect` said, if asked):
 * ICTTJ's journal found – 'ictj'; the folder's own journal not looked at – 'unavailable' with its word: nothing is written
 * there until it is looked at, yet the setup screen tries the folder again by itself, as one unavailable now (a moment's
 * failure on a network drive never leaves the data folder shut – R3); in a folder unread anyway (`inspect` 'unavailable')
 * – null: the folder's own refusal says it. null – nothing found.
 */
export function ictjRefusal(found: IctjFound | null, kind?: FolderKind): { problem: 'ictj' | 'unavailable'; message: string } | null {
  if (!found) return null
  if (!found.unread) return { problem: 'ictj', message: ictjFolderText(found.journal, found.inside) }
  return kind === 'unavailable' ? null : { problem: 'unavailable', message: ictjRefusalText(found) }
}

/**
 * ICTTJ's journal in this folder as looked at now (the reader of ICTTJ's folder – ICT-2): its path; null – none (no
 * `journal.json`, one of another app); `{ failed }` – its stat failed otherwise than „no such file” (EBUSY, UNKNOWN – OneDrive
 * busy with it): not looked at, never „none”. One stat – the rule of `ictjJournalIn` on what it saw.
 */
export async function ictjJournalState(dir: string): Promise<string | null | { failed: string }> {
  const file = join(dir, ICTJ_JOURNAL)
  let size: number
  try {
    const st = await fs.stat(file)
    if (!st.isFile()) return null
    size = st.size
  } catch (e) {
    const code = (e as NodeJS.ErrnoException).code
    return code === 'ENOENT' || code === 'ENOTDIR' ? null : { failed: code ?? String((e as Error).message) }
  }
  const ictj = await isIctjFolder(
    async () => (size > ICTJ_MAX_FILE_BYTES ? null : await fs.readFile(file, 'utf8').catch(() => null)),
    () => fs.readdir(dir).catch(() => null)
  )
  return ictj ? file : null
}

/**
 * ICTTJ's journal in the folder (`ictjJournalAt` – not looked into: refused) or in one above it up to the drive (`ictjJournalIn` –
 * not looked into: none, B120); null – none (T627).
 */
export async function ictjJournalOver(dir: string): Promise<IctjFound | null> {
  const own = await ictjJournalAt(dir)
  if (own) return own
  for (let d = dirname(dir), prev = dir; d !== prev; prev = d, d = dirname(d)) {
    const journal = await ictjJournalIn(d)
    if (journal) return { journal, inside: true }
  }
  return null
}
