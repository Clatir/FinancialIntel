// adapted from ICTTJ src/renderer/features/history/actions.ts @ 84a8339
import type { HistoryKind } from '@shared/api'
import { deletionKept } from '@shared/history'
import type { Collection } from '@shared/paths'
import { api, errorMessage } from '../../lib/api'
import { adoptSettings, deleteRecord, deleteRecords, saveFirst } from '../../store/data'
import { toast } from '../../store/ui'

/** Make a kept version current: pending edits are written first, the current version goes to the history. */
export async function restoreVersion(kind: HistoryKind, id: string, file: string, label: string): Promise<boolean> {
  try {
    await saveFirst('odzyskanie wersji')
    const fi = await api.historyRestore(kind, id, file)
    if (fi) adoptSettings(fi)
    toast(`Przywrócono: ${label}. Poprzednia wersja jest w historii.`, 'success', 5000)
    return true
  } catch (e) {
    toast(errorMessage(e), 'error', 7000)
    return false
  }
}

/**
 * How long the „Cofnij” of a deletion stays: longer on the phone, which has no „Usunięte wpisy” to bring it back from
 * later (P5, T1042).
 */
const undoMs = (ms: number): number => (typeof document !== 'undefined' && document.documentElement?.dataset.phone !== undefined ? Math.max(ms, PHONE_UNDO_MS) : ms)
export const PHONE_UNDO_MS = 12000

/** Delete a record with "Cofnij" in the toast: the undo restores the version kept by the deletion, like "Usunięte wpisy". */
export async function deleteWithUndo(collection: Collection, id: string, label: string, text: string, beforeUndo?: () => boolean, afterUndo?: () => Promise<void>): Promise<boolean> {
  try {
    await deleteRecord(collection, id)
  } catch (e) {
    toast(errorMessage(e), 'error', 8000)
    return false
  }
  toast(text, 'success', undoMs(8000), {
    label: 'Cofnij',
    run: () =>
      void (async () => {
        if (beforeUndo && !beforeUndo()) return
        const last = deletionKept(await api.historyList(collection, id))
        if (!last) return toast('Tej wersji nie ma już w historii.', 'error')
        if (!(await restoreVersion(collection, id, last.file, label))) return
        // What went with it (an operation's dockings – B15) – never without it (T642).
        await afterUndo?.()
      })()
  })
  return true
}

/** Records deleted with another one back from the versions their deletion kept (B15); quietly – the other says it. */
export async function restoreDeleted(collection: Collection, ids: readonly string[]): Promise<void> {
  for (const id of ids) {
    const last = deletionKept(await api.historyList(collection, id))
    if (!last) continue
    try {
      const fi = await api.historyRestore(collection, id, last.file)
      if (fi) adoptSettings(fi)
    } catch (e) {
      toast(errorMessage(e), 'error', 7000)
      return
    }
  }
}

/**
 * What a caller of `deleteManyWithUndo` changed with the deletion (a merged record, a moved link), for its „Cofnij” – decided
 * once, every change on the disk, before anything comes back (T418, T642, T645); `back` learns only what came back:
 * - `stay` – the ids that stay deleted: what the caller changed with them changed since and stays (the caller says it,
 *   `undoKept`);
 * - `together` – ids that come back together or not at all (the copies merged into one record – T645): a group back in
 *   part (one refused, one with no version left) – those of it that came back are deleted again (an ordinary deletion,
 *   kept in the history as the first one), never a copy next to the record merged from it;
 * - `back` – called after the restores whatever stopped them, with the ids that came back (and stay): the caller takes back
 *   what it changed with these only, as decided – a record changed in the moment of the restores (the IPC's window) is
 *   taken back all the same. What it changed with the rest stays as it is (never a link to a record that is not there).
 */
export interface UndoWith {
  stay?: readonly string[]
  together?: ReadonlyArray<readonly string[]>
  back?: (came: ReadonlySet<string>) => void | Promise<void>
}

/**
 * Delete several records with one "Cofnij" (e.g. duplicates after an import): the undo writes every change first (a
 * refusal – nothing of it done), then restores each from the version its deletion kept, then lets the caller take back
 * what it changed with those that came back (`onUndo` – `UndoWith`; 1.2.1, T642). Deleted with one call (W1); a record
 * whose file the disk refused stays (the error said after), those deleted still get the undo. The ids deleted: the
 * caller takes back what it changed for the others (1.7.0).
 */
export async function deleteManyWithUndo(collection: Collection, ids: readonly string[], label: string, text: (n: number) => string, onUndo?: () => UndoWith | void): Promise<string[]> {
  const { deleted, error } = await deleteRecords(collection, ids)
  if (deleted.length)
    toast(text(deleted.length), 'success', undoMs(10000), {
      label: 'Cofnij',
      run: () =>
        void (async () => {
          // Every change on the disk first: refused (a decision about another computer's change waits, a write failed) –
          // nothing of the undo done, neither what the caller changed nor the records deleted.
          try {
            await saveFirst('cofnięcie')
          } catch (e) {
            return toast(errorMessage(e), 'error', 7000)
          }
          const plan = onUndo?.() ?? {}
          const stay = new Set(plan.stay ?? [])
          const wanted = deleted.filter((id) => !stay.has(id))
          // The records first: one refused (a file held, a newer format) or the history unreadable stops there – those
          // restored before it stay back; one with no version left is skipped.
          const came = new Set<string>()
          let refusal: string | null = null
          try {
            for (const id of wanted) {
              const last = deletionKept(await api.historyList(collection, id))
              if (!last) continue
              const fi = await api.historyRestore(collection, id, last.file)
              if (fi) adoptSettings(fi)
              came.add(id)
            }
          } catch (e) {
            refusal = errorMessage(e)
          }
          // Then, whatever stopped them: a group back in part goes again, the caller takes back the rest.
          try {
            const asked = new Set(wanted)
            const again = (plan.together ?? []).flatMap((g) => {
              const tried = g.filter((id) => asked.has(id))
              return tried.every((id) => came.has(id)) ? [] : tried.filter((id) => came.has(id))
            })
            if (again.length) {
              const gone = await deleteRecords(collection, again)
              for (const id of gone.deleted) came.delete(id)
              if (gone.error) toast(gone.error, 'error', 8000)
            }
            await plan.back?.(came)
          } catch (e) {
            toast(errorMessage(e), 'error', 7000)
          }
          if (!wanted.length) return
          const all = came.size === wanted.length
          toast(all ? `Przywrócono: ${label}.` : `Przywrócono ${came.size} z ${wanted.length}: ${label}.${refusal ? ` ${refusal}` : ''}`, all ? 'success' : 'error', all ? 5000 : 7000)
        })()
    })
  if (error) toast(error, 'error', 8000)
  return deleted
}
