/**
 * The bank's operations the user deleted, as the import and the inbox know them (`shared/import/deleted.ts`): read from
 * the history with every file of the import, on the inbox's screen and – when there may be something to report (T332) –
 * a while after a folder opens. The operations that came back after their deletion before 1.15.5 (AF-1) are the inbox's
 * reports: „Usuń” (with „Cofnij”) or „zostaw” – never removed by themselves.
 */
import { useEffect, useMemo } from 'react'
import { create } from 'zustand'
import { deletedBankRows, madeByItsImport, returnedKey, returnedOf, type Returned } from '@shared/import/deleted'
import type { DeletedRow } from '@shared/import/reconcile'
import type { SettingsFile, Transaction } from '@shared/schema'
import { api, errorMessage } from '../../lib/api'
import { listOf, updateSettings, useData } from '../../store/data'
import { toast } from '../../store/ui'
import { deleteOperation } from '../operations/state'

export interface DeletedBank {
  /** The keys of their rows (`bank.key`, `altKeys`): the rows stay out of an import. */
  keys: ReadonlySet<string>
  /** The ones matched without a key – pending (B96), booked of a format (AF-1). */
  rows: readonly DeletedRow[]
  /**
   * The history could not be read (review I2-3, T674): why – the deleted ones unknown, never „none deleted” (their rows
   * would come back as new): the import waits until it is read, the folder is not kept as checked (T332).
   */
  unread?: string
}

/** The deleted operations of the bank last read, and the folder they are of. */
export const useDeletedBank = create<(DeletedBank & { dir: string | null }) | null>(() => null)

const NONE: DeletedBank = { keys: new Set(), rows: [] }

/** One computation for every hook (the side menu's counter, the inbox): the last inputs and result. */
let last: { inputs: readonly unknown[]; out: Returned[] } | null = null
const NO_DISMISSED: Readonly<Record<string, unknown>> = {}

/** A record as one text, by key. */
const pairs = (m: Readonly<Record<string, string>>) => Object.keys(m).sort().map((k) => [k, m[k]])

/** Once per import settings (the side menu's counter reads it at every change of the data). */
const marks = new WeakMap<object, string>()

/**
 * The imports of the folder open now as this computer's check keeps them (T332), compared as they are, never by time –
 * another computer's clock may be behind this one's (review N1 2): each account's last import (`lastImport`) and the
 * imports' log (`log` – a key per import, of any computer). The log tells every import apart: a merge of fi.json keeps
 * the keys of both computers, while an account's last import keeps one time (review N1 3: another computer's import on
 * the same account, its time replaced by this one's, looked like none).
 */
export function importsMark(fi: SettingsFile | null | undefined): string {
  const imp = fi?.settings.import
  if (!imp) return JSON.stringify([[], []])
  let mark = marks.get(imp)
  if (mark == null) marks.set(imp, (mark = JSON.stringify([pairs(imp.lastImport), pairs(imp.log)])))
  return mark
}

/** This computer's last check of a folder (T332): the folder's imports then (`importsMark`), when nothing was to report. */
const CHECKED = 'fi.returned.checked:'

function storage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage
  } catch {
    return null
  }
}

/** The folder checked with the imports `through` (`importsMark`); null – a report waits, or the history was not read. */
function remember(dir: string, through: string | null): void {
  try {
    if (through == null) storage()?.removeItem(CHECKED + dir)
    else storage()?.setItem(CHECKED + dir, through)
  } catch {
    // No storage of the computer: read at every opening, as before.
  }
}

function checkedThrough(dir: string): string | null {
  try {
    return storage()?.getItem(CHECKED + dir) ?? null
  } catch {
    return null
  }
}

/**
 * Whether the deleted operations are read a while after the folder opens (T332): an operation comes back only with an
 * import after its deletion – not read when this computer's last check found nothing to report and the folder's imports
 * (`mark` – `importsMark`: each account's last one, another computer's too) are as they were then; any change – read.
 */
export function deletedReadDue(dir: string, mark: string): boolean {
  const seen = checkedThrough(dir)
  return seen == null || seen !== mark
}

/** The deleted operations of the bank of the folder open now, read from its history (`unread` when it cannot be read). */
export async function readDeletedBank(): Promise<DeletedBank> {
  const before = useData.getState()
  const dir = before.status?.dataDir ?? null
  const through = importsMark(before.fi)
  try {
    const deleted = await api.historyDeleted('transactions')
    const s = useData.getState()
    // Removed by an import before 1.15.5 (its batch keeps them – F4; the later ones are marked in the history – T331).
    const byImport = new Set(listOf(s.records.imports).flatMap((b) => b.removed.map((t) => t.id)))
    const transactions = listOf(s.records.transactions)
    const out = deletedBankRows(deleted, transactions, byImport)
    if (dir && (s.status?.dataDir ?? null) === dir) {
      useDeletedBank.setState({ ...out, dir }, true)
      // Counted here once for the hooks too (their inputs): nothing to report – the folder checked (T332).
      const dismissed = s.fi?.settings.import.notDuplicates ?? NO_DISMISSED
      const back = out.rows.length ? returnedOf(transactions, out.rows, dismissed) : []
      last = { inputs: [s.records.transactions, out.rows, dismissed], out: back }
      remember(dir, back.length ? null : through)
    }
    return out
  } catch (e) {
    if (dir) remember(dir, null)
    return { ...NONE, unread: errorMessage(e) }
  }
}

/**
 * An import of this computer done with the deleted ones just read (`runImport`, T332): nothing came back with it – a
 * check that found nothing to report holds with this import too, when the folder's imports were as checked until it
 * wrote its own (`before` – `importsMark` just before): kept as the folder has them now, never one made up here (review
 * N1 3: the check's account moved to this import's time hid another computer's import of it). Another computer's import
 * arrived meanwhile – read at the next opening.
 */
export function checkedWithImport(before: string): void {
  const s = useData.getState()
  const dir = s.status?.dataDir ?? null
  if (dir && checkedThrough(dir) === before) remember(dir, importsMark(s.fi))
}

/**
 * The deleted ones read once, a while after the folder opens, when an operation may have come back (`firstAfterMs`,
 * `deletedReadDue`) – by the host of the matters' counter alone: every screen shows the list, one reads the history.
 */
export function useFirstDeletedRead(firstAfterMs = 10_000): void {
  const known = useDeletedBank()
  const dir = useData((s) => s.status?.dataDir ?? null)
  const imports = useData((s) => importsMark(s.fi))
  const fresh = !!known && known.dir === dir
  useEffect(() => {
    if (fresh || !dir || !deletedReadDue(dir, imports)) return
    const t = setTimeout(() => void readDeletedBank(), firstAfterMs)
    return () => clearTimeout(t)
  }, [fresh, dir, imports, firstAfterMs])
}

const NONE_BACK: Returned[] = []

/**
 * The operations that came back after their deletion (AF-1): the deleted ones as last read (`useFirstDeletedRead`; at once
 * on the list's screen and with an import – `readDeletedBank`) against the operations now.
 */
export function useReturned(): Returned[] {
  const known = useDeletedBank()
  const dir = useData((s) => s.status?.dataDir ?? null)
  const transactions = useData((s) => s.records.transactions)
  const dismissed = useData((s) => s.fi?.settings.import.notDuplicates) ?? NO_DISMISSED
  return useMemo(() => {
    if (!known || known.dir !== dir || !known.rows.length) return NONE_BACK
    const inputs = [transactions, known.rows, dismissed] as const
    if (last && last.inputs.every((x, i) => x === inputs[i])) return last.out
    const out = returnedOf(listOf(transactions), known.rows, dismissed)
    last = { inputs, out }
    return out
  }, [known, dir, transactions, dismissed])
}

/** „zostaw”: the operation stays – never reported again (with „Cofnij”). */
export function keepReturned(id: string): void {
  const key = returnedKey(id)
  const set = (on: boolean) =>
    updateSettings((f) => {
      const notDuplicates = { ...f.settings.import.notDuplicates }
      if (on) notDuplicates[key] = new Date().toISOString()
      else delete notDuplicates[key]
      return { ...f, settings: { ...f.settings, import: { ...f.settings.import, notDuplicates } } }
    })
  // Refused (the folder read only – the store says so): nothing kept, nothing to take back.
  if (!set(true)) return
  toast('Operacja zostaje – nie będzie zgłaszana.', 'info', 7000, { label: 'Cofnij', run: () => set(false) })
}

/**
 * „Usuń”: the operation deleted again, as in Operacje (its dockings with it, „Cofnij” in the toast) – only one the import
 * made from its row (T330): one joined or settled since is the user's operation and stays.
 */
export async function removeReturned(id: string): Promise<void> {
  const t: Transaction | undefined = useData.getState().records.transactions[id]?.record
  if (!t) return
  if (!madeByItsImport(t)) {
    toast('Ta operacja ma już inny wiersz z banku (połączona albo rozliczona) – zostaje.', 'info', 7000)
    return
  }
  await deleteOperation(t, t.counterparty || t.title || 'operacja z banku')
}
