/**
 * Duplicates merged (D77, „Scal zaznaczone” of the duplicates' panel): the kept operation takes what only the copies
 * had, the copies go with one „Cofnij”.
 */
import { mergeDuplicate, type DuplicateGroup } from '@shared/import/duplicates'
import type { Docking, Transaction } from '@shared/schema'
import { plural } from '../../lib/format'
import { replaceRecords, updateRecord } from '../../store/data'
import { asLeft, leftNow, undoable } from '../../store/undo'
import { deleteManyWithUndo } from '../history/actions'

/** One group merged: its kept operation as it was, the ids of its copies, its copies' dockings moved to the kept one. */
interface Merged {
  original: Transaction
  copies: string[]
  moved: Array<{ id: string; from: string }>
}

/**
 * The groups chosen merged: each kept operation as `mergeDuplicate` makes it, the copies' dockings moved to it, a member's
 * payment covering a copy covers it (B100), the copies deleted – one toast with „Cofnij”. „Cofnij” takes back a group
 * only while its kept operation is still as the merge left it (T418, T645): one changed since stays merged – its copies
 * stay deleted and a payment covering one covers its kept operation; a payment changed since stays too – both said
 * (`undoKept`). A docking moved again or undocked since stays as it is.
 */
export async function mergeDuplicates(chosen: readonly DuplicateGroup[], byId: Readonly<Record<string, Transaction>>, dockings: readonly Docking[]): Promise<void> {
  const now = new Date().toISOString()
  const kept: Transaction[] = []
  const merged: Merged[] = []
  const payments: Transaction[] = []
  const ids: string[] = []
  for (const g of chosen) {
    const keep = byId[g.keep]
    const copies = g.remove.map((id) => byId[id]).filter((t): t is Transaction => !!t)
    if (!keep || !copies.length) continue
    kept.push(mergeDuplicate(keep, copies, g.kind, now))
    const moved: Merged['moved'] = []
    // A copy's docking goes to the kept operation (blocked groups – both docked – are never merged here).
    for (const d of dockings)
      if (g.remove.includes(d.transactionId)) {
        moved.push({ id: d.id, from: d.transactionId })
        updateRecord('dockings', d.id, (x) => ({ ...x, transactionId: g.keep }))
      }
    merged.push({ original: keep, copies: copies.map((t) => t.id), moved })
    ids.push(...copies.map((t) => t.id))
  }
  // A member's payment that covers a copy (B100, „Pokrywa”): it covers the kept operation now.
  const gone = new Map(chosen.flatMap((g) => g.remove.map((id) => [id, g.keep] as const)))
  const keptIds = new Set(kept.map((t) => t.id))
  for (const t of Object.values(byId)) {
    if (!t.covers?.some((id) => gone.has(id)) || gone.has(t.id)) continue
    const covers = [...new Set(t.covers.map((id) => gone.get(id) ?? id))]
    const at = kept.findIndex((k) => k.id === t.id)
    if (at >= 0) kept[at] = { ...kept[at]!, covers }
    else if (!keptIds.has(t.id)) {
      payments.push(t)
      kept.push({ ...t, covers, updatedAt: now })
    }
  }
  replaceRecords('transactions', kept)
  // As the merge left them – „Cofnij” compares with these: the operations it wrote (one a newer version wrote is not
  // written – B67 – nothing of it to take back), the dockings it moved.
  const wrote = new Map(kept.filter((t) => leftNow('transactions', t.id) === t).map((t) => [t.id, t]))
  const docked = new Map(merged.flatMap((m) => m.moved.map((d) => [d.id, leftNow('dockings', d.id)] as const)))
  const as = (t: Transaction) => !wrote.has(t.id) || asLeft('transactions', t.id, wrote.get(t.id))
  // „Cofnij”: the kept operations as they were, the dockings back on their copies, then the copies themselves – of the
  // groups still as the merge left them; the copies of the others stay deleted (returned to `deleteManyWithUndo`).
  const undo = (): string[] => {
    const stays = new Map(merged.filter((m) => !as(m.original)).flatMap((m) => m.copies.map((id) => [id, m.original.id] as const)))
    // The payments that covered a copy coming back (the others cover a kept operation – as they should).
    const touched = payments.filter((t) => wrote.has(t.id) && t.covers.some((id) => gone.has(id) && !stays.has(id)))
    const back = undoable([...merged.map((m) => m.original), ...touched], as, 'operacje')
    // Their covers as before the merge – but a copy that stays deleted is covered by its kept operation.
    const covering = (t: Transaction): Transaction => (t.covers.some((id) => stays.has(id)) ? { ...t, covers: [...new Set(t.covers.map((id) => stays.get(id) ?? id))] } : t)
    replaceRecords('transactions', back.filter((t) => wrote.has(t.id)).map(covering))
    for (const m of merged)
      if (back.includes(m.original))
        for (const d of m.moved) if (asLeft('dockings', d.id, docked.get(d.id))) updateRecord('dockings', d.id, (x) => ({ ...x, transactionId: d.from }))
    return [...stays.keys()]
  }
  await deleteManyWithUndo('transactions', ids, 'duplikaty operacji', (n) => `Scalono duplikaty: usunięto ${n} ${plural(n, 'kopię', 'kopie', 'kopii')}.`, undo)
}
