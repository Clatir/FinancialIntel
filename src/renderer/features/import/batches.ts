/**
 * „Cofnij import” (1.5.1, F4): the imports' batches and taking the latest one back – with „Cofnij” in the toast, which
 * brings it again as it was.
 */
import { useMemo } from 'react'
import { latestImport, payeesBack, redoneAs, redoRefusal, sameContent, settingsRedone, settingsUndone, undoPlan, type UndoPlan } from '@shared/import/batch'
import type { Balance, ImportBatch, Transaction } from '@shared/schema'
import { api, errorMessage } from '../../lib/api'
import { countLabel } from '../../lib/format'
import { addRecords, deleteRecords, flushSaves, listOf, READ_ONLY_MESSAGE, replaceRecords, saveFirst, SWITCHING_MESSAGE, unsavedNote, updateRecord, updateSettings, useData } from '../../store/data'
import { toast } from '../../store/ui'

const byTime = (a: ImportBatch, b: ImportBatch) => b.at.localeCompare(a.at) || b.id.localeCompare(a.id)

/** The imports kept (the last ten), newest first. */
export function useImportBatches(): ImportBatch[] {
  const map = useData((s) => s.records.imports)
  return useMemo(() => [...listOf(map)].sort(byTime), [map])
}

/** The import that can be taken back now (the latest one that stands). */
export function useLatestImport(): ImportBatch | null {
  const map = useData((s) => s.records.imports)
  return useMemo(() => latestImport(listOf(map)), [map])
}

/** What taking `batch` back does now (the dialog's numbers). */
export function undoPreview(batch: ImportBatch): UndoPlan {
  const s = useData.getState()
  const docked = new Set(listOf(s.records.dockings).map((d) => d.transactionId))
  return undoPlan(batch, { tx: (id) => s.records.transactions[id]?.record, docked, rules: s.fi?.settings.import.rules ?? [], balance: (id) => s.records.balances[id], payee: payeeNow })
}

/** A fixed fee's payee now; undefined – no such fee, or one only read here (a newer version wrote it). */
const payeeNow = (id: string): string | undefined => {
  const e = useData.getState().records.containers[id]
  return e && !e.readOnly ? e.record.counterparty : undefined
}

const setPayees = (list: UndoPlan['feePayees']): void => list.forEach((p) => updateRecord('containers', p.id, (c) => ({ ...c, counterparty: p.counterparty })))

/** What taking an import back changed, as it was before (its „Cofnij”). */
interface Undone {
  batch: ImportBatch
  /** The operations it deleted, as they were. */
  deleted: Transaction[]
  /** The operations it set back, as they were – and as it wrote them (a change since is the user's – T415). */
  restored: Transaction[]
  wrote: Transaction[]
  /** The operations it brought back, as it wrote them. */
  readded: Transaction[]
  /** The balances confirmed by the file it deleted, as they were. */
  confirmations: Balance[]
}

/**
 * The import's operations not on this computer that never were here (no version in the history): still on their way
 * from the other computer (OneDrive) – the undo waits for them, else they would come later and stay for good.
 */
async function notArrived(batch: ImportBatch, has: (id: string) => boolean): Promise<number> {
  let n = 0
  for (const id of batch.created) if (!has(id) && !(await api.historyList('transactions', id)).length) n++
  return n
}

/**
 * Take the latest import back (F4); false = not done (said in a toast). `force`: without waiting for operations not on
 * this computer (deleted outside the app – they never come).
 */
export async function undoImport(batchId: string, force = false): Promise<boolean> {
  try {
    const s0 = useData.getState()
    if (s0.switching) throw new Error('Trwa otwieranie innego folderu – spróbuj za chwilę.')
    if (s0.status?.readOnly || !s0.fi) throw new Error('Folder jest tylko do odczytu – import nie może być cofnięty.')
    const batch = s0.records.imports[batchId]?.record
    if (!batch || batch.undoneAt) throw new Error('Ten import jest już cofnięty.')
    if (latestImport(listOf(s0.records.imports))?.id !== batch.id) throw new Error('Najpierw cofnij późniejszy import – importy cofa się od ostatniego.')
    await saveFirst('cofnięcie importu')
    const waiting = force ? 0 : await notArrived(batch, (id) => !!useData.getState().records.transactions[id])
    if (waiting) {
      toast(
        `${countLabel(waiting, 'operacja', 'operacje', 'operacji')} tego importu nie ma na tym komputerze i nigdy tu nie ${waiting === 1 ? 'była' : 'były'} – pewnie jeszcze się synchronizują (OneDrive): cofnij import za chwilę. Usunięte poza aplikacją już nie dotrą – wtedy „Cofnij mimo to”.`,
        'error',
        15000,
        { label: 'Cofnij mimo to', run: () => void undoImport(batchId, true) }
      )
      return false
    }
    const s = useData.getState()
    const plan = undoPreview(batch)
    const tx = (id: string) => s.records.transactions[id]?.record
    // Deleted as the undo's (history 'undo'): the next import brings their rows (T39).
    const removal = plan.remove.length ? await deleteRecords('transactions', plan.remove, { reason: 'undo' }) : null
    if (removal?.error) {
      // Files held by another program: the import stands – „Cofnij import” again deletes the rest and finishes.
      toast(`Nie udało się usunąć części operacji importu (${plan.remove.length - removal.deleted.length} z ${plan.remove.length}): ${removal.error} Kliknij „Cofnij import” jeszcze raz za chwilę.`, 'error', 12000)
      return false
    }
    const undone: Undone = {
      batch,
      deleted: (removal?.deleted ?? []).map(tx).filter((t): t is Transaction => !!t),
      restored: plan.restore.map((t) => tx(t.id)).filter((t): t is Transaction => !!t),
      wrote: plan.restore,
      readded: plan.readd,
      confirmations: plan.confirmations.map((id) => s.records.balances[id]!.record)
    }
    replaceRecords('transactions', plan.restore)
    addRecords('transactions', plan.readd)
    if (plan.confirmations.length) await deleteRecords('balances', plan.confirmations)
    setPayees(plan.feePayees)
    updateSettings((f) => ({ ...f, settings: settingsUndone(f.settings, batch) }))
    const at = new Date().toISOString()
    // An import written before 1.15.8: the fingerprints of its operations not changed since, for its „Cofnij” (T415).
    updateRecord('imports', batch.id, (b) => ({ ...b, undoneAt: at, ...(plan.hashes ? { createdHashes: plan.hashes } : {}) }))
    const note = await unsavedNote()
    const parts = [
      `usunięte operacje: ${undone.deleted.length}`,
      ...(undone.restored.length ? [`wpisy sprzed importu: ${undone.restored.length}`] : []),
      ...(plan.readd.length ? [`odzyskane nierozliczone: ${plan.readd.length}`] : []),
      ...(plan.rulesBack ? [`reguły cofnięte: ${plan.rulesBack}`] : []),
      ...(plan.feePayees.length ? [`stałe opłaty znów bez odbiorcy: ${plan.feePayees.length}`] : [])
    ]
    if (note) toast(`Import cofnięty – ${note}.`, 'error', 9000)
    else toast(`Import cofnięty: ${parts.join(', ')}.`, 'success', 10000, { label: 'Cofnij', run: () => void redoImport(undone) })
    return true
  } catch (e) {
    toast(errorMessage(e), 'error', 8000)
    return false
  }
}

/**
 * „Cofnij” of taking an import back: the import as it was – the settings only where the undo changed them. What the user
 * changed since the undo stays (T415): an operation it set back – their change kept, the import's applied over it; one
 * it brought back – not deleted again.
 */
async function redoImport(u: Undone): Promise<void> {
  const s = useData.getState()
  // Never a click that does nothing in silence (AP-15): why the import does not come back.
  if (s.switching || s.status?.readOnly || !s.fi) return toast(`${s.switching ? SWITCHING_MESSAGE : READ_ONLY_MESSAGE} Import nie wrócił do budżetu.`, 'error', 8000)
  const batch = s.records.imports[u.batch.id]?.record
  if (!batch) return toast('Tego importu nie ma już na liście ostatnich importów – nie wróci; jego wiersze wczyta ponowny import pliku.', 'error', 8000)
  if (!batch.undoneAt) return toast('Ten import jest już w budżecie.', 'info', 5000)
  // Its operations next to the same bank's rows brought in again would double them (T415): refused, said.
  const refusal = redoRefusal(batch, listOf(s.records.imports), u.deleted, listOf(s.records.transactions))
  if (refusal === 'later') return toast('Po cofnięciu był kolejny import – ten już nie wróci (zdublowałby operacje). Cofnij najpierw późniejszy albo wczytaj plik ponownie.', 'error', 10000)
  if (refusal === 'rows') return toast('Wiersze tego importu są znowu w budżecie (wczytane innym importem) – nie wróci, by nie zdublować operacji.', 'error', 10000)
  const cur = (id: string) => s.records.transactions[id]?.record
  const has = (id: string) => !!cur(id)
  addRecords(
    'transactions',
    u.deleted.filter((t) => !has(t.id))
  )
  const wrote = new Map(u.wrote.map((t) => [t.id, t]))
  let kept = 0
  const again = u.restored.flatMap((t) => {
    const now = cur(t.id)
    if (!now) return []
    const r = redoneAs(t, wrote.get(t.id), now)
    if (r.kept) kept++
    return [r.record]
  })
  replaceRecords('transactions', again)
  addRecords(
    'balances',
    u.confirmations.filter((b) => !s.records.balances[b.id])
  )
  // The import's own deletions again (vanished pending ones, copies on another account – T331): no deletion of the user's –
  // one changed since the undo brought it back stays.
  const gone = u.readded.filter((t) => {
    const now = cur(t.id)
    if (!now) return false
    if (sameContent(t, now)) return true
    kept++
    return false
  })
  const removal = gone.length
    ? await deleteRecords(
        'transactions',
        gone.map((t) => t.id),
        { reason: 'import' }
      )
    : null
  setPayees(payeesBack(u.batch.feePayees, payeeNow, true))
  updateSettings((f) => ({ ...f, settings: settingsRedone(f.settings, u.batch) }))
  updateRecord('imports', u.batch.id, (b) => ({ ...b, undoneAt: null }))
  await flushSaves()
  const yours = kept ? ` Zmiany wprowadzone po cofnięciu zostają (${countLabel(kept, 'operacja', 'operacje', 'operacji')}).` : ''
  if (removal?.error) toast(`Import znowu w budżecie, ale części plików nie dało się usunąć: ${removal.error}${yours}`, 'error', 8000)
  else toast(`Import znowu w budżecie.${yours}`, 'success', yours ? 8000 : 3200)
}
