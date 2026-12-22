// adapted from ICTTJ src/renderer/app/syncNotices.ts @ 41900ac
import type { Problem } from '@shared/api'

/** Files with errors (the banner, the menu's counter, Powiadomienia): neither unknown files nor ones not readable now. */
export function fileErrorCount(problems: readonly Problem[]): number {
  let n = 0
  for (const p of problems) if (p.kind !== 'unknown-file' && !p.unreadable) n++
  return n
}

/** Files not readable now (OneDrive still brings them – B42): read again by every scan. */
export function pendingFileCount(problems: readonly Problem[]): number {
  let n = 0
  for (const p of problems) if (p.unreadable) n++
  return n
}

export interface SyncNotice {
  key: 'sync' | 'pending'
  text: string
  /** Both lead to Synchronizacja. */
  action: { label: string; accent: boolean }
}

/**
 * The banners of the folder's state: conflicts and damaged files to resolve; files waiting for OneDrive apart, mild –
 * nothing to resolve, they come back by themselves once read.
 */
export function syncNotices(conflicts: number, errors: number, pending: number): SyncNotice[] {
  const out: SyncNotice[] = []
  if (conflicts || errors)
    out.push({
      key: 'sync',
      text: `${conflicts ? `Konflikty synchronizacji: ${conflicts}. ` : ''}${errors ? `Pliki z błędami: ${errors}.` : ''}`,
      action: { label: 'Rozstrzygnij', accent: true }
    })
  if (pending) out.push({ key: 'pending', text: `Pliki czekają na pobranie z OneDrive: ${pending}.`, action: { label: 'Pokaż', accent: false } })
  return out
}
