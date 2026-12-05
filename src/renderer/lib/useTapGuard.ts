import { useRef } from 'react'
import { createTapGuard, TAP_GUARD_MS } from './tapGuard'

/** One guard per component instance: `const once = useTapGuard()` … `onClick={() => once(() => pay())}`. */
export function useTapGuard(ms = TAP_GUARD_MS): (run: () => void) => boolean {
  const ref = useRef<ReturnType<typeof createTapGuard> | null>(null)
  if (!ref.current) ref.current = createTapGuard(ms)
  return ref.current
}
