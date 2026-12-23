/**
 * Whether this window's copy of the data folder is of now (D143, T961): a computer reads the folder itself – always (what
 * OneDrive brings comes as it comes); the phone works over its copy, which is of now only once a sync's run begun since the
 * app came to the front went through (`phoneCopyNow` in `src/mobile/background.ts`, followed by `PhoneBackground`). A step
 * that must not act on what another device's write may still change waits for it – never a phone's default of „now”.
 */
import { create } from 'zustand'
import { useData } from './data'

const usePhoneCopy = create<{ now: boolean }>(() => ({ now: false }))

/** The phone's copy of now or not (`PhoneBackground` – as the sync's state changes). */
export function setPhoneCopyNow(now: boolean): void {
  if (usePhoneCopy.getState().now !== now) usePhoneCopy.setState({ now })
}

const onPhone = (platform: string | undefined): boolean => platform === 'ios'

/** This window's copy of the folder is of now (a computer's – always). */
export function copyIsNow(): boolean {
  return !onPhone(useData.getState().appInfo?.platform) || usePhoneCopy.getState().now
}

/** `copyIsNow` for a view: a primitive – renders again only when it changes. */
export function useCopyIsNow(): boolean {
  const phone = useData((s) => onPhone(s.appInfo?.platform))
  const now = usePhoneCopy((s) => s.now)
  return !phone || now
}
