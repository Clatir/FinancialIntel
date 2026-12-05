/** How long a second tap of the same button is taken for the first one's echo (a phone's finger – double tap). */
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
