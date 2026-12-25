/** A saved entry as the quick entry holds it (P5, „Popraw”) – the way back of `quickTransaction` –, and its name in words. */
import type { QuickLast } from '@shared/api'
import type { SurplusAs } from '@shared/calc/household'
import { shareOf } from '@shared/calc/share'
import type { Transaction } from '@shared/schema'
import type { QuickDraft } from '../../store/quickHost'

/** An operation the quick entry saved, as the draft it was sent from: saved again, it is the same operation. */
export function draftOf(t: Transaction): QuickDraft {
  const income = t.kind === 'income'
  const share = shareOf(t)
  const refundable = !income && t.refundable
  const loan = income ? t.splits.find((x) => x.loanId) : undefined
  return {
    id: t.id,
    editOf: t.id,
    kind: income ? 'income' : refundable ? 'refundable' : 'expense',
    amount: Math.abs(t.amount),
    categoryId: income ? null : t.categoryId,
    accountId: t.accountId,
    date: t.date,
    time: t.time,
    counterparty: t.counterparty,
    note: t.note,
    impulse: t.impulse === 'plan' || t.impulse === 'impulse' ? t.impulse : null,
    logNote: t.logNote,
    household: income && !!t.memberId,
    memberId: t.memberId,
    advance: income && t.advance,
    // An advance was chosen (or is theirs by the setting). Else nobody may have been asked – nothing beyond the debt –: a
    // member „pytaj” is, once the corrected amount leaves a rest.
    advanceChosen: income && !!t.memberId && t.advance,
    gift: refundable && !!t.gift,
    splits: income || share ? [] : t.splits.map((x) => ({ amount: Math.abs(x.amount), categoryId: x.categoryId, refundable: x.refundable, memberId: x.memberId, gift: !!x.gift })),
    share,
    shares: income
      ? t.splits.flatMap((x) => (x.memberId ? [{ memberId: x.memberId, amount: x.amount, advance: x.advance, ...(x.inflowKind === 'income' || x.inflowKind === 'advance' ? { inflowKind: x.inflowKind } : {}) }] : []))
      : [],
    loanPart: loan?.loanId ? { loanId: loan.loanId, amount: loan.amount } : null,
    tags: [...(t.tags ?? [])],
    foreign: t.foreign ? { amount: t.foreign.amount, currency: t.foreign.currency } : null
  }
}

/**
 * The others' parts of a member's money („w tym za …”) as the form holds them: one amount of each member – their debt repaid
 * and what is beyond it are two lines of the operation – and what the rest is, where the lines say it.
 */
export function partsOfDraft(parts: QuickDraft['shares']): { shares: Record<string, number>; shareAs: Record<string, { as: SurplusAs; chosen: boolean }> } {
  const shares: Record<string, number> = {}
  const shareAs: Record<string, { as: SurplusAs; chosen: boolean }> = {}
  for (const x of parts ?? []) {
    shares[x.memberId] = (shares[x.memberId] ?? 0) + x.amount
    const as = x.inflowKind === 'income' || x.inflowKind === 'advance' ? x.inflowKind : x.advance ? 'advance' : null
    if (as) shareAs[x.memberId] = { as, chosen: true }
  }
  return { shares, shareAs }
}

/** How the entry is named after it is saved: its shop, else whose money it is; its day when it is not `today`. */
export const lastOf = (t: Transaction, members: ReadonlyArray<{ id: string; name: string }>, today: string): QuickLast => ({
  id: t.id,
  name: t.counterparty.trim() || members.find((m) => m.id === t.memberId)?.name || (t.kind === 'income' ? 'wpływ' : 'wydatek'),
  amount: Math.abs(t.amount),
  day: t.date === today ? null : t.date
})
