/**
 * The phone's work in the background (1.24.0, IP24 – T606, T607): ICTTJ's goals followed as a computer in use does them
 * (`App.tsx` `Background` – the same hook) – only over a copy of now (`background.ts`), never choosing ICTTJ's scenario.
 * The game freezes no day any more (B3, T715, T729): its files on OneDrive stay as they are.
 */
import { useEffect, useMemo } from 'react'
import { useIctjGoalSync } from '@renderer/features/starmap/sync'
import { setPhoneCopyNow } from '@renderer/store/copyNow'
import { useData } from '@renderer/store/data'
import { useIctj } from '@renderer/store/ictj'
import { usePhone, type PhoneState } from '../phone'
import { usePhoneIctj } from '../ictj/phoneIctj'
import { ictjUsed, phoneCopyNow, phoneWritesReady } from '../background'

/**
 * The window's `copyIsNow` (D143): followed at once as the phone's state changes (a subscription, not an effect after the
 * next render – the app back in front is „not now” before any tap reads it); unmounted (the folder not shown) – not now.
 */
function useCopyFollowed(): void {
  useEffect(() => {
    const follow = (s: PhoneState) => setPhoneCopyNow(phoneCopyNow({ frontAt: s.frontAt, pulledAt: s.pulledAt, syncState: s.sync.state }))
    follow(usePhone.getState())
    const stop = usePhone.subscribe(follow)
    return () => {
      stop()
      setPhoneCopyNow(false)
    }
  }, [])
}

export function PhoneBackground(): null {
  useCopyFollowed()
  const frontAt = usePhone((s) => s.frontAt)
  const pulledAt = usePhone((s) => s.pulledAt)
  const syncState = usePhone((s) => s.sync.state)
  const ictjStatus = useIctj((s) => s.snap.status)
  const ictjOkAt = usePhoneIctj((s) => s.okAt)
  const settings = useData((s) => s.fi?.settings.ictj)
  const dockings = useData((s) => s.records.dockings)
  const goals = useData((s) => s.records.goals)
  const transactions = useData((s) => s.records.transactions)
  const used = useMemo(() => ictjUsed(settings, dockings, goals, transactions), [settings, dockings, goals, transactions])
  const ready = phoneWritesReady({ frontAt, pulledAt, syncState, ictjUsed: used, ictjStatus, ictjOkAt })
  useIctjGoalSync({ ready, choose: false })
  return null
}
