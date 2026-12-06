/**
 * The phone's work in the background (1.24.0, IP24 – T606, T607): the game's days frozen and ICTTJ's goals followed as a
 * computer in use does them (`App.tsx` `Background` – the same hooks, the same conflict's control: in use, settled after the
 * opening and after a change from another device, never over a game conflict) – only over a copy of now (`background.ts`),
 * the first wait counted from the return to the front, never starting the game nor choosing ICTTJ's scenario, the days
 * waiting for the bank's data held for a computer.
 */
import { useMemo } from 'react'
import { useIctjGoalSync } from '@renderer/features/starmap/sync'
import { useData } from '@renderer/store/data'
import { useGameAdvance } from '@renderer/store/game'
import { useIctj } from '@renderer/store/ictj'
import { usePhone } from '../phone'
import { usePhoneIctj } from '../ictj/phoneIctj'
import { ictjUsed, phoneWritesReady } from '../background'

export function PhoneBackground(): null {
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
  useGameAdvance({ ready, since: frontAt, start: false, importWait: 'hold' })
  return null
}
