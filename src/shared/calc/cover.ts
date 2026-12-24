import type { EnvelopeState } from './fleet'

/**
 * The envelopes an overrun of `to` can be covered from („Pokryj z koperty…”, F28), the suggested one first: the planned
 * ones, the most left first – so one that covers the whole overrun when there is any –, the daily ones last: their limit
 * is the daily pool's, taking from it lowers today's amount. One rule for the hint, the dialog and the list of matters (D167).
 */
export function coverSources<E extends Pick<EnvelopeState, 'categoryId' | 'kind' | 'limit' | 'spent' | 'left'>>(envelopes: readonly E[], to: string): E[] {
  return envelopes
    .filter((e) => e.categoryId !== to && e.left > 0)
    .sort((a, b) => Number(a.kind === 'daily') - Number(b.kind === 'daily') || b.left - a.left)
}
