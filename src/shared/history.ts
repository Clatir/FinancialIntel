/** The version history of records as the window reads it (`api.historyList`) – pure. */
import type { HistoryEntry } from './api'

/**
 * The version a deletion kept – what its „Cofnij” brings back (B15): the newest removal, never a conflict copy's version
 * let go after it (`fromCopy`, T646 – „Usuń kopię” rejected that version).
 */
export const deletionKept = (versions: readonly HistoryEntry[]): HistoryEntry | undefined => versions.find((e) => e.reason === 'delete' && !e.fromCopy)
