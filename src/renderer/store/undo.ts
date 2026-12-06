/**
 * „Cofnij” never writes over a change made since its action (T418, T642): it takes back only what is still as the action
 * left it – the rest stays as it is and is said (`undoKept`).
 */
import type { Collection } from '@shared/paths'
import { sameContentAs } from '@shared/merge'
import { useData } from './data'
import { useRemote } from './remote'
import { undoKept } from './ui'

/**
 * A record (or the settings – 'fi') still as an action left it (`left` – as the store held it right after the action, or
 * the content the action wrote): the same content (the save stamps aside – `sameContentAs`), not written by a newer
 * version of the app since, no change of another computer waiting for a decision about it (as the month plans'
 * `asWritten`). Gone since – not.
 */
export function asLeft(collection: Collection | 'fi', id: string, left: unknown): boolean {
  const s = useData.getState()
  const entry = collection === 'fi' ? (s.fi ? { record: s.fi, readOnly: false } : undefined) : s.records[collection][id]
  if (!entry || entry.readOnly || left == null) return false
  if (useRemote.getState().pending.some((p) => p.collection === collection && (collection === 'fi' || p.id === id))) return false
  return sameContentAs(entry.record, left)
}

/** The record an action has just written, as the store holds it (`asLeft` compares with it at „Cofnij”). */
export const leftNow = <C extends Collection>(collection: C, id: string) => useData.getState().records[collection][id]?.record

/**
 * The parts of an action its „Cofnij” takes back (T418): those still as the action left them (`still` – mostly `asLeft`);
 * the rest stays as it is, said now (`undoKept`; `what` – their name in the plural). A new „Cofnij” goes through it (the
 * older ones check the same rule on their own – `undoRules`, `asWritten`, `stillAsRead`…).
 */
export function undoable<P>(parts: readonly P[], still: (p: P) => boolean, what?: string): P[] {
  const back = parts.filter(still)
  undoKept(back.length, parts.length - back.length, what)
  return back
}
