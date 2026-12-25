/**
 * „Koperty ze średnich”: the limits proposed from the full months of history, as Plan miesiąca sets them with its button and
 * the card „Nowy miesiąc” compares them with today's.
 */
import { proposeEnvelopes } from '@shared/calc/plan'
import { monthLabel } from '../../lib/format'

type Args = Parameters<typeof proposeEnvelopes>

export interface AverageEnvelopes {
  /** Category → the proposed limit, only those above zero. */
  limits: Record<string, number>
  /** The full months the averages come from, oldest first. */
  months: string[]
  /** Why there is nothing to propose; null – there is. */
  nothing: string | null
  /** What the accepted proposal says. */
  text: string
}

/** `covered` – the engine's history months (B23): a month ahead never averages the current one. */
export function averageEnvelopes(transactions: Args[0], categories: Args[1], month: string, containers: Args[3], covered: Args[4]): AverageEnvelopes {
  const p = proposeEnvelopes(transactions, categories, month, containers, covered)
  const limits = Object.fromEntries(p.envelopes.filter((e) => e.limit > 0).map((e) => [e.categoryId, e.limit]))
  return {
    limits,
    months: p.months,
    nothing: Object.keys(limits).length
      ? null
      : p.months.length
        ? 'Brak wydatków w kategoriach z kopertą w pełnych miesiącach historii – nic do zaproponowania.'
        : 'Za mało historii: koperty ze średnich po pierwszym pełnym miesiącu z danymi.',
    text: `Koperty ze średnich z ${p.months.length} mies. (${p.months.map((x) => monthLabel(x)).join(', ')}).`
  }
}

export interface EnvelopeChange {
  categoryId: string
  /** Today's limit; null – no envelope yet. */
  now: number | null
  average: number
}

/** The envelopes the averages would change, the biggest difference first. */
export function envelopeChanges(now: Readonly<Record<string, number>>, limits: Readonly<Record<string, number>>): EnvelopeChange[] {
  return Object.entries(limits)
    .filter(([id, v]) => now[id] !== v)
    .map(([categoryId, average]) => ({ categoryId, now: now[categoryId] ?? null, average }))
    .sort((a, b) => Math.abs(b.average - (b.now ?? 0)) - Math.abs(a.average - (a.now ?? 0)))
}
