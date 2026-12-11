/**
 * The phone's tabs (6a, W5 – T765): Pulpit, Operacje, Plan, Cele and Więcej at the bottom. Cele stays the screen's own name
 * (6a's mock-up says „Rezerwy”, the screen holds the goals only – the buffer and the emergency fund are Pulpit's „Stan
 * budżetu”, and the computer's menu says Cele, D113); Powiadomienia is a row of „Więcej” with its count on the tab.
 */

/** What the window shows: a screen of the budget, the list of „Więcej” or this phone's settings. */
export type PhoneTab = 'main' | 'more' | 'settings'

/** The tabs of the bar: a screen of the budget each, the last one „Więcej” (`page` null). */
export const PHONE_TABS = [
  { id: 'bridge', label: 'Pulpit', page: 'bridge' },
  { id: 'operations', label: 'Operacje', page: 'operations' },
  { id: 'month', label: 'Plan', page: 'month' },
  { id: 'starmap', label: 'Cele', page: 'starmap' },
  { id: 'more', label: 'Więcej', page: null }
] as const

export type PhoneTabId = (typeof PHONE_TABS)[number]['id']

/** The tab lit for the screen shown: a screen with a tab of its own, else „Więcej” (its rows, „Telefon”, the rest). */
export function currentTab(tab: PhoneTab, page: string): PhoneTabId {
  if (tab !== 'main') return 'more'
  return PHONE_TABS.find((t) => t.page === page)?.id ?? 'more'
}
