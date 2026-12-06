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

/** Delete a record with "Cofnij" in the toast: the undo restores the version kept by the deletion, like "Usunięte wpisy". */
export async function deleteWithUndo(collection: Collection, id: string, label: string, text: string, beforeUndo?: () => boolean, afterUndo?: () => Promise<void>): Promise<boolean> {
  try {
    await deleteRecord(collection, id)
  } catch (e) {
    toast(errorMessage(e), 'error', 8000)
    return false
  }
  toast(text, 'success', 8000, {
    label: 'Cofnij',
    run: () =>
      void (async () => {
        if (beforeUndo && !beforeUndo()) return
        const last = deletionKept(await api.historyList(collection, id))
        if (!last) return toast('Tej wersji nie ma już w historii.', 'error')
        await restoreVersion(collection, id, last.file, label)
        // What went with it (an operation's dockings – B15).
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
 * What a caller of `deleteManyWithUndo` changed with the deletion (a merged record, a moved link), for its „Cofnij” – asked
 * once every change is on the disk, before anything comes back (T418, T642):
 * - `stay` – the ids that stay deleted: what the caller changed with them changed since and stays (the caller says it,
 *   `undoKept`);
 * - `back` – called after the others are restored, with the ids that came back: the caller takes back what it changed with
 *   these only. A restore refused midway (a file held, a newer format) leaves the rest deleted – and what the caller changed
 *   with them as it is (never a link to a record that is not there).
 */
export interface UndoWith {
  stay?: readonly string[]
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
    toast(text(deleted.length), 'success', 10000, {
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
          // The records first: a restore refused midway stops there – those restored before it stay back.
          const came = new Set<string>()
          let missing = 0
          let refusal: string | null = null
          for (const id of wanted) {
            const last = deletionKept(await api.historyList(collection, id))
            if (!last) {
              missing++
              continue
            }
            try {
              const fi = await api.historyRestore(collection, id, last.file)
              if (fi) adoptSettings(fi)
              came.add(id)
            } catch (e) {
              refusal = errorMessage(e)
              break
            }
          }
          // Then what changed with the deletion – for the records that came back only.
          await plan.back?.(came)
          if (refusal) return toast(refusal, 'error', 7000)
          if (!wanted.length) return
          toast(missing ? `Przywrócono ${wanted.length - missing} z ${wanted.length}: ${label}.` : `Przywrócono: ${label}.`, missing ? 'error' : 'success', 5000)
        })()
    })
  if (error) toast(error, 'error', 8000)
  return deleted
}
