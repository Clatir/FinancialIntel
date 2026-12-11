import { useEffect, useRef } from 'react'
import { create } from 'zustand'

/** The month switcher of the page bar (‹ Grudzień 2026 ›): a screen with a month of its own hands it to the bar. */
export interface HeaderMonth {
  label: string
  onPrev: () => void
  onNext: () => void
}

/** What the screen in the window gave the bar (6a): nothing – the bar has no month switcher. */
export const usePageHeaderStore = create<{ month: HeaderMonth | null }>(() => ({ month: null }))

/**
 * A screen with its own month (Plan miesiąca keeps it in the component's state) shows it in the page bar: call this in
 * the screen with the switcher's label and its two moves; `null` = none. Gone with the screen. The moves are read
 * when clicked, so they may change on every render; only a different label registers again.
 */
export function useHeaderMonth(month: HeaderMonth | null): void {
  const latest = useRef(month)
  latest.current = month
  const label = month?.label ?? null
  useEffect(() => {
    if (label == null) return
    usePageHeaderStore.setState({ month: { label, onPrev: () => latest.current?.onPrev(), onNext: () => latest.current?.onNext() } })
    return () => usePageHeaderStore.setState({ month: null })
  }, [label])
}
