/**
 * „Zaakceptuj nowszą” of the banner (O2, T1031): the newest version of one record's conflict kept without going to
 * Synchronizacja – by the rule of the card there (`newestOnShown`) – with „Cofnij”, which makes the other version current
 * again. Every version let go is in the record's history.
 */
import type { ConflictEntry } from '@shared/api'
import { CONFLICT_CHANGED_TEXT, conflictGroups, newestOnShown, newestPair } from '@shared/conflicts'
import { COLLECTIONS, type Collection } from '@shared/paths'
import type { SettingsFile } from '@shared/schema'
import { api, errorMessage } from '../../lib/api'
import { adoptSettings, canWrite, saveFirst, unsavedOf, useData } from '../../store/data'
import { toast, undoKept } from '../../store/ui'
import { asLeft } from '../../store/undo'

/**
 * This window's unsaved version of a conflict's original (przegląd 3 N5): what the decision's `saveFirst` is about to
 * write – the mark of the window's own save (`seenFor`, `newestOnShown`); null = nothing unsaved.
 */
export function unsavedOriginal(c: ConflictEntry): unknown {
  const s = useData.getState()
  if (c.kind === 'fi') return unsavedOf('fi', 'fi') != null ? s.fi : null
  const id = (c.canonical.record as { id?: unknown } | null)?.id
  if (typeof id !== 'string' || !(COLLECTIONS as readonly string[]).includes(c.kind)) return null
  const kind = c.kind as Collection
  return unsavedOf(kind, id) != null ? ((s.records[kind] as Record<string, { record: unknown } | undefined>)[id]?.record ?? null) : null
}

let running = false

/** The conflicts `ids` of one record (the banner's) decided for the newest version; false – nothing decided, said why. */
export async function acceptNewer(ids: readonly string[]): Promise<boolean> {
  if (running || !canWrite()) return false
  running = true
  try {
    // The versions the banner showed at the click: the decision is about them.
    const shown = useData.getState().conflicts
    const chosen = shown.filter((c) => ids.includes(c.id))
    const own = new Map(chosen.map((c) => [c.id, unsavedOriginal(c)] as const).filter(([, v]) => v != null))
    await saveFirst('rozstrzygnięcie konfliktu')
    const now = useData.getState().conflicts
    const plan = newestOnShown(shown, now, ids, own)
    if (plan.mine.length) throw new Error('Ten wpis ma Twoje zmiany zapisane przed chwilą – żadnej wersji nie odrzucono, wybierz w Synchronizacji.')
    if (plan.changed.length) throw new Error(CONFLICT_CHANGED_TEXT)
    const pair = newestPair(conflictGroups(now.filter((c) => ids.includes(c.id)))[0] ?? [])
    if (!pair || !plan.resolutions.length) throw new Error('Tego konfliktu nie da się rozstrzygnąć jednym kliknięciem – wybierz wersję w Synchronizacji.')
    const refused = (await api.resolveConflicts(plan.resolutions)).find((r) => r.error)
    if (refused) throw new Error(refused.error)
    const kind = chosen[0]!.kind as Collection | 'fi'
    toast('Zaakceptowano nowszą wersję, starsza jest w historii.', 'success', undefined, { label: 'Cofnij', run: () => void takeBack(kind, pair.newer.record, pair.older.record) })
    return true
  } catch (e) {
    toast(errorMessage(e), 'error', 7000)
    return false
  } finally {
    running = false
  }
}

/** „Cofnij”: the older version current again, the newer one to the history – unless the record changed since. */
async function takeBack(kind: Collection | 'fi', newer: unknown, older: unknown): Promise<void> {
  if (!canWrite()) return
  // The kept version's id: two plans of one month have two, and the kept one stays the month's.
  const id = (newer as { id: string }).id
  try {
    await saveFirst('cofnięcie')
    if (!asLeft(kind, id, newer)) return undoKept(0, 1)
    const res = kind === 'fi' ? await api.putVersions([], older as SettingsFile) : await api.putVersions([{ collection: kind, record: { ...(older as object), id } }], null)
    if (res.fi) adoptSettings(res.fi)
    if (res.failed.length) throw new Error(res.failed[0]!.error)
    toast('Przywrócono starszą wersję, nowsza jest w historii.', 'success')
  } catch (e) {
    toast(errorMessage(e), 'error', 7000)
  }
}
