// adapted from ICTTJ src/renderer/store/update.ts @ 84a8339
import { create } from 'zustand'
import type { UpdatePrefs, UpdateState } from '@shared/update'
import { api, errorMessage } from '../lib/api'
import { saveFirst } from './data'
import { navigate, toast } from './ui'

/** Update status pushed by the main process (null until the first answer). */
export const useUpdate = create<{ state: UpdateState | null }>(() => ({ state: null }))

const setState = (state: UpdateState) => useUpdate.setState({ state })

let started = false
export function initUpdates(): void {
  if (started) return
  started = true
  api.onUpdateState(setState)
  void api.updateState().then(setState, () => undefined)
}

export async function checkForUpdates(): Promise<void> {
  try {
    setState(await api.checkForUpdates())
  } catch (e) {
    toast(errorMessage(e), 'error')
  }
}

export async function downloadUpdate(): Promise<void> {
  try {
    setState(await api.downloadUpdate())
  } catch (e) {
    toast(errorMessage(e), 'error')
  }
}

export async function setUpdatePrefs(prefs: Partial<UpdatePrefs>): Promise<void> {
  try {
    setState(await api.setUpdatePrefs(prefs))
  } catch (e) {
    toast(errorMessage(e), 'error')
  }
}

/** Saves (or with null removes) the GitHub token of this computer; the main process checks for updates with it. */
export async function setUpdateToken(token: string | null): Promise<boolean> {
  try {
    setState(await api.setUpdateToken(token))
    return true
  } catch (e) {
    toast(errorMessage(e), 'error')
    return false
  }
}

export const showUpdates = (): void => navigate({ page: 'settings', tab: 'updates' })

/** The version already said in this window: the state with `said` comes back from main only after a moment. */
let saidVersion: string | null = null

/**
 * „Zaktualizowano do wersji…” (T1028): a toast that goes away by itself, once a version. Main sends `justUpdated` only when
 * the window is on the screen, so a version installed at the start with Windows is said when the window is first opened.
 */
export function sayUpdated(state: UpdateState | null): void {
  const u = state?.justUpdated
  if (!u || u.said || saidVersion === u.version) return
  saidVersion = u.version
  toast(`Zaktualizowano do wersji ${u.version}.`, 'success', undefined, { label: 'Co nowego', run: showUpdates })
  void api.dismissUpdateNotice().then(setState, () => undefined)
}

/** Save everything, then quit, install and start the new version. */
export async function restartToUpdate(): Promise<void> {
  try {
    await saveFirst('aktualizacja')
    await api.installUpdateNow()
  } catch (e) {
    toast(errorMessage(e), 'error')
  }
}
