/**
 * `passed` once the page's clock reached `until` (ms since the epoch – review R2 of G5): a timer that fired before it (the page's clock
 * behind the timers' – iOS after a suspension, the clock set back) is armed again for the rest, so a control off till then comes back on by
 * itself (`useUntil` in `Connect.tsx`). `until` passed already – nothing armed (the screen reads the clock itself). Its cancel.
 */
export function whenPassed(until: number, passed: () => void, now: () => number = () => Date.now()): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined
  const arm = (): void => {
    timer = setTimeout(() => (now() < until ? arm() : passed()), until - now())
  }
  if (until - now() > 0) arm()
  return () => clearTimeout(timer)
}
