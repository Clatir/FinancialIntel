/**
 * The buoys (1.8.0, F16 – „Boje nawigacyjne”): planned operations and terms – added, changed, deleted with „Cofnij”;
 * a day done by hand („Odhacz”), by an operation made from it („Wykonaj teraz” – saved and opened in Operacje), or by
 * the bank's operation the radar matched (and „to nie ta” when it is not).
 */
import { warsawNow } from '@shared/calc/dates'
import { answerId, newId } from '@shared/ids'
import { sameContentAs } from '@shared/merge'
import { MBANK_ACCOUNT_ID, scheduledSchema, SCHEMA_VERSION, transactionSchema, type Scheduled, type Transaction } from '@shared/schema'
import { addRecord, canWrite, deleteOrSay, updateRecord, useData } from '../../store/data'
import { toast } from '../../store/ui'
import { asLeft, keptConfirmed, leftNow } from '../../store/undo'
import { playSound } from '../../lib/sounds'
import { plnText } from '../../components/fields'
import { deleteWithUndo } from '../history/actions'
import { openOperation } from '../operations/state'

export interface NewScheduled {
  name: string
  date: string
  /** Grosze, ≥ 0; with `direction` – null = a term only. */
  amount: number | null
  direction: 'out' | 'in'
  yearly: boolean
  accountId: string | null
  categoryId: string | null
  counterparty: string
  remind: number[]
  note: string
}

/** The signed amount of a form (null = a term). */
export const signedOf = (o: Pick<NewScheduled, 'amount' | 'direction'>): number | null => (o.amount == null || o.amount <= 0 ? null : o.direction === 'out' ? -o.amount : o.amount)

const undoChanged = () => toast('Nie cofnięto – wpis został w międzyczasie zmieniony.', 'info', 6000)

export function addScheduled(o: NewScheduled): Scheduled | null {
  if (!canWrite()) return null
  const now = new Date().toISOString()
  const record = scheduledSchema.parse({
    schemaVersion: SCHEMA_VERSION,
    id: newId(),
    createdAt: now,
    updatedAt: now,
    name: o.name.trim().slice(0, 80),
    date: o.date,
    amount: signedOf(o),
    yearly: o.yearly,
    accountId: o.accountId,
    categoryId: o.categoryId,
    counterparty: o.counterparty.trim().slice(0, 300),
    remind: [...new Set(o.remind.filter((d) => Number.isInteger(d) && d >= 0 && d <= 365))].sort((a, b) => b - a).slice(0, 5),
    note: o.note
  })
  addRecord('scheduled', record)
  playSound('entry')
  toast(`Pozycja planowana „${record.name}” w Nadchodzących.`, 'success', 5000, {
    label: 'Cofnij',
    run: () => {
      const cur = useData.getState().records.scheduled[record.id]?.record
      if (!cur || !sameContentAs(cur, record)) return undoChanged()
      void deleteOrSay('scheduled', record.id)
    }
  })
  return record
}

export function patchScheduled(id: string, patch: Partial<Scheduled>): void {
  if (!canWrite()) return
  updateRecord('scheduled', id, (s) => ({ ...s, ...patch, updatedAt: new Date().toISOString() }))
}

/** A buoy changed in its form: said with „Cofnij” – what it was before back while it is still as the form left it. */
export function changeScheduled(s: Scheduled, patch: Partial<Scheduled>): void {
  if (!canWrite()) return
  const before = leftNow('scheduled', s.id)
  if (!before) return
  patchScheduled(s.id, patch)
  const after = leftNow('scheduled', s.id)
  if (!after || sameContentAs(after, before)) return
  toast(`Pozycja planowana „${after.name}” zmieniona.`, 'success', 8000, {
    label: 'Cofnij',
    run: () => {
      if (!canWrite()) return
      if (!asLeft('scheduled', s.id, after)) return undoChanged()
      updateRecord('scheduled', s.id, () => ({ ...before, updatedAt: new Date().toISOString() }))
    }
  })
}

export function deleteScheduled(s: Scheduled): Promise<boolean> {
  return deleteWithUndo('scheduled', s.id, `pozycja planowana „${s.name}”`, `Pozycja planowana „${s.name}” usunięta.`)
}

/** A day done without an operation (a term met, a payment the bank will not show): its mark with „Cofnij”. */
export function tickDay(s: Scheduled, date: string): void {
  if (!canWrite()) return
  const before = s.done
  patchScheduled(s.id, { done: { ...s.done, [date]: '' } })
  const after = useData.getState().records.scheduled[s.id]?.record
  toast(`„${s.name}” odhaczone.`, 'success', 5000, {
    label: 'Cofnij',
    run: () => {
      const cur = useData.getState().records.scheduled[s.id]?.record
      if (!cur || !after || !sameContentAs(cur, after)) return undoChanged()
      patchScheduled(s.id, { done: before })
    }
  })
}

/** The bank's operation matched to a day is not it: never matched to this buoy again. */
export function notThis(s: Scheduled, txId: string): void {
  if (!canWrite()) return
  patchScheduled(s.id, { notMatched: [...s.notMatched, txId].slice(-200) })
}

/**
 * „Wykonaj teraz”: the operation of the day written now – its amount, category, account and payee, today (the editor
 * changes what differs) – saved, opened in Operacje, and the day done by it. „Cofnij” takes both back. `stay` – the list
 * of matters: written in place, the toast says the amount instead of the editor.
 */
export function executeDay(s: Scheduled, date: string, stay = false): Transaction | undefined {
  if (!canWrite() || s.amount == null) return undefined
  const fi = useData.getState().fi
  const accounts = fi?.settings.accounts.filter((a) => !a.archived) ?? []
  const accountId = s.accountId && accounts.some((a) => a.id === s.accountId) ? s.accountId : (accounts[0]?.id ?? MBANK_ACCOUNT_ID)
  const now = new Date().toISOString()
  const t = transactionSchema.parse({
    schemaVersion: SCHEMA_VERSION,
    id: answerId(`planned:${s.id}`, date, useData.getState().records.transactions),
    createdAt: now,
    updatedAt: now,
    date: warsawNow().date,
    accountId,
    kind: s.amount < 0 ? 'expense' : 'income',
    amount: s.amount,
    categoryId: s.amount < 0 ? s.categoryId : null,
    counterparty: s.counterparty || s.name,
    title: s.name,
    note: s.note
  })
  const before = s.done
  addRecord('transactions', t)
  patchScheduled(s.id, { done: { ...s.done, [date]: t.id } })
  const afterSched = useData.getState().records.scheduled[s.id]?.record
  playSound('entry')
  if (!stay) openOperation(t)
  toast(stay ? `Zapisano operację: ${s.name} ${plnText(Math.abs(s.amount))} zł (dziś).` : `Zapisano operację: ${s.name}.`, 'success', 6000, {
    label: 'Cofnij',
    run: () => {
      const curTx = useData.getState().records.transactions[t.id]?.record
      const curSched = useData.getState().records.scheduled[s.id]?.record
      if (!curTx || !sameContentAs(curTx, t) || !curSched || !afterSched || !sameContentAs(curSched, afterSched)) return undoChanged()
      if (keptConfirmed([t])) return
      // Its day stays done by the operation the disk refused to delete (said), and as another click left it before the
      // disk's answer: executed again (the same id) or ticked off.
      void deleteOrSay('transactions', t.id).then((gone) => {
        if (gone && !leftNow('transactions', t.id) && asLeft('scheduled', s.id, afterSched)) patchScheduled(s.id, { done: before })
      })
    }
  })
  return t
}
