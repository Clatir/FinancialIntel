/**
 * The count of „Do zrobienia” (U6, T555, W1): the side menu's host (`useInboxCountHost`) or the phone's watcher publishes it
 * for what shows only the number – the phone's bar and „Więcej”. The list itself is `useMatters` (one count for all).
 */
import { create } from 'zustand'

let stagedCount: number | null = null

export const useInboxCountStore = create<{ count: number }>(() => ({ count: 0 }))

/**
 * Stages the count during the host's render (`SideMenu` or `PhoneInboxWatcher`, both rendered before the page), so its
 * first render has the real count before `useEffect` commits `publishInboxCount` (T560).
 */
export function stageInboxCount(count: number): void {
  stagedCount = count
}

/** Publishes the count; an equal one notifies nobody. */
export function publishInboxCount(count: number): void {
  stagedCount = count
  if (useInboxCountStore.getState().count !== count) useInboxCountStore.setState({ count })
}

/** How many matters wait (a primitive – a subscriber renders only when it changes). */
export const useInboxCount = (): number => useInboxCountStore((s) => stagedCount ?? s.count)
