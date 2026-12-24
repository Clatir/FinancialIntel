/**
 * Conflict copies with their originals' exact content (O2, T1030): they go by themselves on a computer in use (D84 C5) –
 * main looks at the files again, keeps the version in the history and puts the copy in the bin. What went stays as a row of
 * „Dziennik zmian” on this computer. One that stayed (the bin refused, a file changed) is an ordinary conflict: tried
 * once as it is, then the banner shows it.
 */
import { useEffect } from 'react'
import { create } from 'zustand'
import type { ConflictEntry, SameCopy } from '@shared/api'
import { identicalCopy } from '@shared/conflicts'
import { api } from '../../lib/api'
import { useData, writesInBackground } from '../../store/data'
import { usePresence } from '../../store/presence'

/** `tried` – the copies already asked about, as they were then; `rows` changes with every row added. */
const useSame = create<{ tried: ReadonlySet<string>; rows: number }>(() => ({ tried: new Set(), rows: 0 }))
const asItIs = (c: ConflictEntry): string => `${c.id}|${c.canonical.mtimeMs}|${c.copy.mtimeMs}`

const found = new WeakMap<readonly ConflictEntry[], ConflictEntry[]>()
/** The identical copies of a list of conflicts – worked out once a list (fi.json whole is compared). */
function identicalOf(conflicts: readonly ConflictEntry[]): ConflictEntry[] {
  let out = found.get(conflicts)
  if (!out) found.set(conflicts, (out = conflicts.filter(identicalCopy)))
  return out
}

/** The conflicts the banner shows: without the identical copies about to go by themselves. */
export function useOpenConflicts(): ConflictEntry[] {
  const conflicts = useData((s) => s.conflicts)
  const readOnly = useData((s) => !!s.status?.readOnly)
  const tried = useSame((s) => s.tried)
  const going = readOnly ? [] : identicalOf(conflicts).filter((c) => !tried.has(asItIs(c)))
  return going.length ? conflicts.filter((c) => !going.includes(c)) : conflicts
}

type DataNow = ReturnType<typeof useData.getState>
const waitingIn = (s: DataNow, tried: ReadonlySet<string>): string[] => (writesInBackground(s) ? identicalOf(s.conflicts).map(asItIs).filter((k) => !tried.has(k)) : [])

/** The work in the background (`Background` in App): asked once for each identical copy, only on a computer in use. */
export function useSameCopiesGone(): void {
  const tried = useSame((s) => s.tried)
  const waiting = useData((s) => waitingIn(s, tried).join('\n'))
  const inUse = usePresence((s) => s.inUse)
  useEffect(() => void discardWaiting(), [waiting, inUse])
}

let running = false
export async function discardWaiting(): Promise<void> {
  const keys = waitingIn(useData.getState(), useSame.getState().tried)
  if (running || !keys.length || !usePresence.getState().inUse) return
  running = true
  const dir = useData.getState().status?.dataDir
  try {
    const gone = await api.discardSameCopies()
    if (dir && gone.length) addRows(dir, gone)
  } catch {
    // The folder gone or read-only for a while: the copies stay as conflicts (main logs what it could not do).
  } finally {
    running = false
    useSame.setState((s) => ({ tried: new Set([...s.tried, ...keys]) }))
  }
}

// ---------------------------------------------------------------- the rows of „Dziennik zmian”

const KEY = 'fi.sync.same:'
const keyOf = (dir: string) => `${KEY}${dir.replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase()}`
/** The log shows 30 days at most; this many rows are kept besides. */
const KEPT_MS = 31 * 86_400_000
const KEPT = 200

const isRow = (x: unknown): x is SameCopy => !!x && typeof x === 'object' && (['kind', 'id', 'at', 'by'] as const).every((k) => typeof (x as Record<string, unknown>)[k] === 'string')

export function sameCopyRows(dir: string): SameCopy[] {
  try {
    const raw = JSON.parse(localStorage.getItem(keyOf(dir)) ?? '[]') as unknown
    return Array.isArray(raw) ? raw.filter(isRow) : []
  } catch {
    return []
  }
}

function addRows(dir: string, rows: readonly SameCopy[]): void {
  const since = new Date(Date.now() - KEPT_MS).toISOString()
  try {
    localStorage.setItem(keyOf(dir), JSON.stringify([...rows, ...sameCopyRows(dir)].filter((r) => r.at >= since).slice(0, KEPT)))
  } catch {
    // No room or storage off: only the row is missing – the version is in the record's history.
  }
  useSame.setState((s) => ({ rows: s.rows + 1 }))
}

/** Changes with every row added (the log reads them again). */
export const useSameCopyRev = (): number => useSame((s) => s.rows)
