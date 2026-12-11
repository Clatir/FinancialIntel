/**
 * The colour of an amount by its tone (6a, T759): an inflow in the accent, a correction (`accent` tone – not an inflow)
 * in the warning colour, so the two never share the green. One map for the computer's and the phone's lists.
 */
export const AMOUNT_TONE_CLASS = { up: 'text-up', plain: 'text-fg-strong', muted: 'text-muted', accent: 'text-warn' } as const
export type AmountTone = keyof typeof AMOUNT_TONE_CLASS
