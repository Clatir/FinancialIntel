import { useContext } from 'react'
import { CompactContext } from '../components/compact'

/** A second tap on the same control this soon after the first is the finger's double tap, not a second wish. */
export const TAP_GUARD_MS = 700

const lastRun = new Map<string, number>()

/**
 * Runs `run` unless the same `key` ran within `ms` (a phone's double tap on „+ Konto”, on a switch: the second one would
 * add another account, switch the first back). `at` is the time of the tap (a test passes its own clock).
 */
export function tapOnce(key: string, run: () => void, ms = TAP_GUARD_MS, at = Date.now()): boolean {
  const prev = lastRun.get(key)
  if (prev != null && at - prev < ms) return false
  lastRun.set(key, at)
  // Keys carry record ids: the map forgets what is long past.
  if (lastRun.size > 200) for (const [k, t] of lastRun) if (at - t > ms) lastRun.delete(k)
  run()
  return true
}

/** On the phone every tap goes through `tapOnce`; on a computer the action runs as it always did. */
export function useTapOnce(): (key: string, run: () => void) => void {
  const compact = useContext(CompactContext)
  return (key, run) => {
    if (compact) tapOnce(key, run)
    else run()
  }
}

/** Forget every tap (tests only). */
export const resetTapGuard = (): void => lastRun.clear()
