/**
 * „Cofnij” never writes over a change made since its action (T418, T642): it takes back only what is still as the action
 * left it – the rest stays as it is and is said (`undoKept`).
 */
import { confirmedChanges } from '@shared/calc/balances'
import type { Collection } from '@shared/paths'
import { sameContentAs } from '@shared/merge'
import type { Transaction } from '@shared/schema'
import { listOf, useData } from './data'
import { useRemote } from './remote'
import { toast, undoKept } from './ui'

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

/**
 * Does the change move a balance confirmed since the operation was saved? That one has it in: the change goes through the
 * editor, which asks (F12). One confirmed before does not – a new entry of that day is not asked about either.
 */
export const movesConfirmed = (was: Transaction, next: Transaction | null): boolean =>
  confirmedChanges(
    [[was, next]],
    listOf(useData.getState().records.balances ?? {}).filter((b) => b.kind !== 'confirmation' || (b.confirmedAt ?? b.createdAt) > was.createdAt)
  ).length > 0

/**
 * The operations an action added are in a balance confirmed since (one of them is enough): without them it would be off in
 * silence – their „Cofnij” takes nothing back, said now.
 */
export function keptConfirmed(added: readonly Transaction[]): boolean {
  if (!added.some((t) => movesConfirmed(t, null))) return false
  toast(`Nic nie cofnięto – saldo konta z tego dnia jest już potwierdzone. Popraw ${added.length > 1 ? 'te wpisy' : 'ten wpis'} w Operacjach.`, 'info', 7000)
  return true
}
