import { openingOf, planConfirmation, type ConfirmationPlan } from '@shared/calc/balances'
import { warsawNow } from '@shared/calc/dates'
import { derivedId, newId } from '@shared/ids'
import { balanceSchema, SCHEMA_VERSION, transactionSchema, type Balance, type Transaction } from '@shared/schema'
import { addRecord, canWrite, deleteOrSay, listOf, updateRecord, useData } from '../../store/data'
import { asLeft, leftNow, movesConfirmed } from '../../store/undo'
import { plnText } from '../../components/fields'
import { toast, undoKept, type Toast } from '../../store/ui'
import { plDate } from '../../lib/format'

export const CORRECTION_NOTE = 'Rozbieżność salda – do wyjaśnienia (różnica między saldem w banku a operacjami).'

/** Set the opening balance of an account (at the start of `date`): the existing record changes, else a new one. Its id. */
export function setOpening(accountId: string, amount: number, date: string): string {
  const s = useData.getState()
  const current = openingOf(accountId, listOf(s.records.balances))
  if (current) {
    updateRecord('balances', current.id, (b) => ({ ...b, amount, date }))
    return current.id
  }
  const now = new Date().toISOString()
  const id = newId()
  addRecord('balances', balanceSchema.parse({ schemaVersion: SCHEMA_VERSION, id, createdAt: now, updatedAt: now, date, accountId, kind: 'opening', amount }))
  return id
}

/** What a balance confirmed would do now, at the end of today (`planConfirmation` on the folder's records). */
export function planToday(accountId: string, amount: number): ConfirmationPlan {
  const s = useData.getState()
  return planConfirmation(accountId, amount, warsawNow().date, listOf(s.records.transactions), listOf(s.records.balances))
}

/**
 * „Zgadza się” (W8): the bank's balance is the one SHOWN at the row (`shown`). 'changed' – the operations do not give it
 * any more (read from the folder, added since it was shown): nothing is written, the row says the new one; 'no' – not
 * written for a reason already said (a read-only folder, an opening balance dated later).
 */
export function confirmShown(accountId: string, shown: number, accountName: string): 'done' | 'changed' | 'no' {
  const plan = planToday(accountId, shown)
  if (plan.kind === 'correction' || plan.kind === 'opening') return 'changed'
  return confirmBalance(accountId, shown, warsawNow().date, accountName, plan)?.kind === 'match' ? 'done' : 'no'
}

/**
 * Confirm the bank's balance at the end of `date`: without an opening it sets one; a difference adds a correction
 * (kind 'correction', to explain) and both are kept as a confirmation record. `planned` – the plan just made for the
 * same records (one pass over the history, not two).
 */
export function confirmBalance(accountId: string, amount: number, date: string, accountName: string, planned?: ConfirmationPlan): ConfirmationPlan | null {
  // A read-only folder writes no correction and no confirmation: no „saldo zgodne” either (N2).
  if (!canWrite()) return null
  const s = useData.getState()
  const plan = planned ?? planConfirmation(accountId, amount, date, listOf(s.records.transactions), listOf(s.records.balances))
  const now = new Date().toISOString()
  const base = { schemaVersion: SCHEMA_VERSION, createdAt: now, updatedAt: now }
  if (plan.kind === 'before-opening') {
    toast(`${accountName}: saldo otwarcia jest na ${plDate(plan.opening)} – później niż ${plDate(date)}. Popraw datę salda otwarcia.`, 'error', 7000)
    return plan
  }
  if (plan.kind === 'opening') {
    const id = setOpening(accountId, plan.amount, plan.date)
    toast(`${accountName}: saldo otwarcia ustawione na początek ${plDate(plan.date)} (${plnText(plan.amount)} zł).`, 'success', 5000, undoConfirmation(id))
    return plan
  }
  let correctionId: string | null = null
  // The correction this confirmation adds – what its „Cofnij” takes back (one there already is not its own).
  let added: string | undefined
  // One confirmation of one balance on one day is one record on every computer (B129): two computers confirming it
  // before OneDrive brings the other's write the same files – never a second correction of the same difference.
  const key = `${accountId}:${date}:${amount}`
  if (plan.kind === 'correction') {
    const id = derivedId(accountId, `correction:${key}:${plan.diff}`)
    const known = s.records.transactions[id]?.record
    const correction: Transaction = known ?? transactionSchema.parse({
      ...base,
      id,
      date,
      accountId,
      kind: 'correction',
      amount: plan.diff,
      counterparty: 'Korekta salda',
      note: CORRECTION_NOTE
    })
    if (!known && addRecord('transactions', correction)) added = correction.id
    correctionId = correction.id
  }
  const recordId = derivedId(accountId, `confirmation:${key}`)
  const knownRecord = s.records.balances[recordId]?.record
  // Its moment of confirming (T383): „Inwentaryzacja” counts it – a confirmed again balance too.
  const record: Balance = balanceSchema.parse({ ...(knownRecord ?? base), id: recordId, updatedAt: now, confirmedAt: now, date, accountId, kind: 'confirmation', amount, correctionId: correctionId ?? knownRecord?.correctionId ?? null })
  if (knownRecord) updateRecord('balances', recordId, () => record)
  else addRecord('balances', record)
  const undo = undoConfirmation(recordId, knownRecord, added)
  if (plan.kind === 'match') toast(`${accountName}: saldo potwierdzone (${plnText(amount)} zł).`, 'success', 4000, undo)
  else toast(`${accountName}: rozbieżność salda ${plnText(plan.diff)} zł – dodano korektę do wyjaśnienia (Operacje).`, 'info', 7000, undo)
  return plan
}

/**
 * „Cofnij” of a confirmation just written (W8; made right after it): its record goes – one confirmed again that day is as
 * before (`before`) – and the correction it added (`correctionId`). Changed since: nothing, and that is said – the
 * correction stays too, as the confirmed balance counts with it; only the correction changed – it alone stays. A balance
 * of the account confirmed later has the correction (or the opening set here) in it: nothing goes, said.
 */
function undoConfirmation(id: string, before?: Balance, correctionId?: string): NonNullable<Toast['action']> {
  const left = leftNow('balances', id)
  const correction = correctionId ? leftNow('transactions', correctionId) : undefined
  const takeBack = async () => {
    if (!left || !asLeft('balances', id, left)) return undoKept(0, 1)
    if (!canWrite()) return
    const stays = () => !correction || !asLeft('transactions', correction.id, correction)
    const inLater = () => {
      if (!correction || stays() || !movesConfirmed(correction, null)) return false
      toast('Nic nie cofnięto – saldo tego konta potwierdzono później, już z tą korektą. Popraw ją w Operacjach.', 'info', 7000)
      return true
    }
    if (inLater()) return
    if (left.kind === 'opening' && confirmedSince(left)) return toast('Nic nie cofnięto – saldo tego konta potwierdzono później. Saldo otwarcia zmienisz w Ustawieniach → Konta.', 'info', 7000)
    // The correction only after its confirmation is gone, and that one back when the disk keeps the correction (said).
    if (!(before ? updateRecord('balances', id, () => before) : await deleteOrSay('balances', id))) return
    if (!correction || !leftNow('transactions', correction.id)) return
    if (stays()) return toast('Potwierdzenie cofnięte. Korekta salda zmieniona od tego czasu zostaje, jak jest (Operacje).', 'info', 7000)
    // Confirmed again before the disk's answer – with the correction still in the balance.
    if (inLater()) return
    if (await deleteOrSay('transactions', correction.id)) return
    if (before) updateRecord('balances', id, () => left)
    else addRecord('balances', left)
  }
  return { label: 'Cofnij', run: () => void takeBack() }
}

/** Is a balance of the account confirmed since its opening was set? It counts from that opening. */
const confirmedSince = (opening: Balance): boolean =>
  listOf(useData.getState().records.balances).some((b) => b.kind === 'confirmation' && b.accountId === opening.accountId && (b.confirmedAt ?? b.createdAt) > opening.createdAt)
