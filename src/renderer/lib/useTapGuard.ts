import { useCallback, useContext, useRef } from 'react'
import { CompactContext } from '../components/compact'
import { createTapGuard, isArmEcho, tapOnce, TAP_GUARD_MS } from './tapGuard'

/**
 * One guard per component instance: `const once = useTapGuard()` … `onClick={() => once(() => pay())}`. On the phone a
 * second tap within the time is dropped; on a computer the action runs as it always did. An action that wrote nothing
 * returns `false` and the guard is not used up.
 */
export function useTapGuard(ms = TAP_GUARD_MS): (run: () => unknown) => boolean {
  const compact = useContext(CompactContext)
  const ref = useRef<ReturnType<typeof createTapGuard> | null>(null)
  if (!ref.current) ref.current = createTapGuard(ms)
  const guard = ref.current
  return (run) => {
    if (!compact) {
      run()
      return true
    }
    return guard(run)
  }
}

/**
 * Keyed variant for lists of controls (one hook, a key per control): on the phone every tap goes through `tapOnce`;
 * on a computer the action runs as it always did.
 */
export function useTapOnce(): (key: string, run: () => unknown) => void {
  const compact = useContext(CompactContext)
  return (key, run) => {
    if (compact) tapOnce(key, run)
    else run()
  }
}

/**
 * For a button whose click puts another one under the pointer (a row leaves its list, the buttons give way to what was
 * saved): the second click of a double click is dropped on a computer too – `detail` counts the clicks made in one
 * place in a row – and on the phone a tap within the time.
 */
export function useClickGuard(ms = TAP_GUARD_MS): (e: { detail: number }, run: () => unknown) => void {
  const once = useTapGuard(ms)
  return (e, run) => {
    if (e.detail <= 1) once(run)
  }
}

/**
 * For a question that appears in the place of the button just tapped: `arm()` when it appears, `echo()` at the tap of
 * its confirming button – true (phone only) when that tap is the double tap's second one, to be ignored.
 */
export function useArmEcho(): { arm: () => void; echo: () => boolean } {
  const compact = useContext(CompactContext)
  const at = useRef<number | null>(null)
  const arm = useCallback(() => {
    at.current = Date.now()
  }, [])
  const echo = useCallback(() => compact && isArmEcho(at.current), [compact])
  return { arm, echo }
}
