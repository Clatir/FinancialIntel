/** How long a second tap of the same control is taken for the first one's echo (a phone's finger – double tap). */
export const TAP_GUARD_MS = 900

/**
 * An action that writes money (a payment, a transfer between goals, a new record) once however the finger taps: a call
 * within `ms` of the one that ran is dropped. A pure function with an injectable clock – `useTapGuard` is its hook.
 */
export function createTapGuard(ms = TAP_GUARD_MS, now: () => number = () => Date.now()): (run: () => void) => boolean {
  let last = Number.NEGATIVE_INFINITY
  return (run) => {
    const t = now()
    if (t - last < ms) return false
    last = t
    run()
    return true
  }
}

const lastRun = new Map<string, number>()

/**
 * The same guard keyed by control (a phone's double tap on „+ Konto”, on a switch: the second one would add another
 * account, switch the first back): runs `run` unless the same `key` ran within `ms`. `at` is the time of the tap (a test
 * passes its own clock). `useTapOnce` is its hook.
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

/** Forget every keyed tap (tests only). */
export const resetTapGuard = (): void => lastRun.clear()
