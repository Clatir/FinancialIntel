import { useContext, useRef } from 'react'
import { CompactContext } from '../components/compact'
import { createTapGuard, tapOnce, TAP_GUARD_MS } from './tapGuard'

/** One guard per component instance: `const once = useTapGuard()` … `onClick={() => once(() => pay())}`. */
export function useTapGuard(ms = TAP_GUARD_MS): (run: () => void) => boolean {
  const ref = useRef<ReturnType<typeof createTapGuard> | null>(null)
  if (!ref.current) ref.current = createTapGuard(ms)
  return ref.current
}

/**
 * Keyed variant for lists of controls (one hook, a key per control): on the phone every tap goes through `tapOnce`;
 * on a computer the action runs as it always did.
 */
export function useTapOnce(): (key: string, run: () => void) => void {
  const compact = useContext(CompactContext)
  return (key, run) => {
    if (compact) tapOnce(key, run)
    else run()
  }
}
