/**
 * Operacje: what a bulk change makes of each ticked operation (F11, D105) – pure, tested in node. The fields go through the
 * same assignments as the editor's (`OperationEditor.tsx`) and fit the operations the editor lets them be set on; no
 * money rule here – the engine reads the fields as it reads them from the editor. Without the editor's question about the
 * bank's amount (F12), a kind changed keeps that amount's sign (T656 – `keptSign`).
 */
import { addDays, daysBetween } from '@shared/calc/dates'
import { withKind } from '@shared/calc/kinds'
import { shareOf, withAmount, withShare } from '@shared/calc/share'
import { MAX_TAGS, tagKey, tagsOf, withTags } from '@shared/calc/tags'
import { sameContentAs } from '@shared/merge'
import { HOUSE_MEMBER_ID, type Share, type Transaction, type TxKind } from '@shared/schema'

/**
 * What „Ustaw regułę dla tytułu” decides for the operations its title fits (T535): the kind, the sign (a refund – an
 * expense's money in), the category and who finances (a member, their gift, several people) or whose money an income is.
 */
export interface TitleTarget {
  kind: TxKind
  direction: 'in' | 'out' | null
  categoryId?: string | null
  refundable?: boolean
  household?: boolean
  memberId?: string | null
  gift?: boolean
  share?: Share | null
  counterAccountId?: string | null
  inflowKind?: 'repay' | 'income' | 'advance'
}

/**
 * A change of the ticked operations at once (F11, D105): deleted, moved onto another account, another kind, a shifted
 * date; a day chosen in the calendar, a tag put on or taken off, the tags cleared, plan / impulse, a correction explained,
 * a category, a container of the cargo or a goal (one excludes the other), a loan.
 */
export type BulkChange =
  | { kind: 'delete' }
  | { kind: 'account'; accountId: string }
  | { kind: 'kind'; to: TxKind; counterAccountId?: string | null }
  | { kind: 'shift'; days: number }
  /** The operation's day; its transfer's other side moves by as many days. */
  | { kind: 'day'; date: string }
  /** One tag of the operation itself (its receipt's lines keep theirs), by its key (`tagKey`). */
  | { kind: 'tag'; tag: string; on: boolean }
  | { kind: 'tagsClear' }
  | { kind: 'impulse'; to: 'plan' | 'impulse' | null }
  | { kind: 'explained'; on: boolean }
  /** „Ustaw też w N innych: <sklep>” (T998). */
  | { kind: 'category'; categoryId: string }
  /** Paid from a container of the cargo (null – not from the cargo); a container takes the goal off. */
  | { kind: 'container'; containerId: string | null }
  /** Paid from a goal's money (null – not from a goal); a goal takes the container off. */
  | { kind: 'goal'; goalId: string | null }
  | { kind: 'loan'; loanId: string | null }
  /**
   * „Ustaw regułę dla tytułu” with the history (T535): the operations its title fits take the rule's decision – those of
   * its direction (T549, as the import reads it); `openId` – the operation open in the editor, the rule set on it by hand:
   * it takes the rule as the editor sets it, of either sign.
   */
  | { kind: 'titleRule'; rule: TitleTarget; openId?: string }

/** The menu's mark of a change (D105): in effect on every ticked operation it fits (✓), on some („—”), on none. */
export type OpState = 'on' | 'mixed' | 'off'

const NONE: ReadonlySet<string> = new Set()

/** Money out of an expense as the editor shows it (a zero amount – out, its default direction). */
const outgoing = (t: Transaction): boolean => t.amount <= 0

/**
 * A split receipt (lines of their own categories, members, goals or containers – N-PC-13): the operation's category,
 * container, goal and loan are not changed in bulk – its lines say them (D105); a shared purchase's lines follow its
 * share – it takes the change.
 */
const splitReceipt = (t: Transaction): boolean => t.splits.length > 0 && !shareOf(t)

/** The tags field of the editor: an expense and an income always, another kind once it has tags. */
const takesTags = (t: Transaction): boolean => t.kind === 'expense' || t.kind === 'income' || tagsOf(t).length > 0

/** The operation's amount is the bank's – its row, or its other side's (as the editor's question about it, F12). */
const fromBank = (t: Transaction): boolean => !!t.bank || !!t.counterBank

/**
 * Another kind of an operation whose amount is the bank's (T656, D112 Q2 – T549's rule of the title rule): its sign is a
 * fact of the statement and stays – an inflow is never made money out, an outflow never money in; `withKind` gives a
 * transfer, a loan, a tax, XTB and an expense their money out, an income its money in. null – the new kind cannot hold
 * it (an income is money in only – the editor has no direction for it): the change does not fit. A manual entry's sign
 * follows its kind, as in the editor (its sign often is just the old kind's).
 */
function keptSign(before: Transaction, after: Transaction): Transaction | null {
  if (!fromBank(before) || Math.sign(after.amount) === Math.sign(before.amount)) return after
  if (after.kind === 'income') return null
  return withAmount(after, before.amount)
}

/** The operation without one of its optional fields (the editor writes `undefined` – the record keeps no such key). */
function without<K extends 'tags' | 'explained'>(t: Transaction, key: K): Transaction {
  const out = { ...t }
  delete out[key]
  return out
}

/**
 * An operation with a title rule's decision (T535) – the rule's fields as the title rule set them before 1.21.0, on the
 * operation of another kind as „Zmień rodzaj” leaves it (`withKind`: links of the old kind go); its amount through
 * `withAmount` (a shared purchase's lines follow it), a shared purchase made one line again when the rule says one
 * payer (`withShare` – never its lines left without their description). The sign: an expense's by the rule's direction,
 * an income's on the plus; another kind keeps the operation's (T549 – as the editor's „Przelew” and the title rule
 * before 1.21.0; `withKind` would give a transfer, a loan, a tax or XTB its money out). Whether it fits – `changedBy`.
 */
export function titleRuled(before: Transaction, r: TitleTarget): Transaction {
  const kindChanged = r.kind !== before.kind
  // A kind change drops the lines and the purchases paid back too, as the title rule always did.
  const k = kindChanged ? { ...withKind(before, r.kind), splits: [], covers: [], coversOpening: undefined, coversOpeningMembers: undefined } : before
  const abs = Math.abs(k.amount)
  const amount = r.kind === 'expense' ? (r.direction === 'in' ? abs : -abs) : r.kind === 'income' ? abs : before.amount
  const t = amount === k.amount ? k : withAmount(k, amount)
  const base = { ...t, categoryId: null, refundable: false, memberId: null, gift: undefined, counterAccountId: null, advance: false, inflowKind: undefined }
  if (r.kind === 'expense') {
    const refundable = !!r.refundable
    const categoryId = r.categoryId ?? null
    if (!refundable && r.share) return withShare({ ...base, categoryId }, r.share)
    const plain = shareOf(t) ? withShare(base, null) : base
    return { ...plain, categoryId, refundable, memberId: refundable ? (r.memberId ?? HOUSE_MEMBER_ID) : null, gift: refundable && r.gift ? true : undefined }
  }
  if (r.kind === 'income') {
    const household = r.household ?? !!r.memberId
    return { ...base, memberId: household ? (r.memberId ?? HOUSE_MEMBER_ID) : null, advance: household && r.inflowKind === 'advance', inflowKind: household ? r.inflowKind : undefined }
  }
  if (r.kind === 'transfer') {
    const counter = r.counterAccountId ?? null
    // Another account: its bank row and day go (as „Zmień rodzaj” – `changedBy` 'kind').
    return { ...base, counterAccountId: counter, ...(counter !== t.counterAccountId ? { counterBank: undefined, counterDate: undefined } : {}) }
  }
  return base
}

/**
 * What a change makes of one operation: the same object – nothing to change (it is as the change leaves it); null – it
 * does not fit (the editor would not let the field be set on it: another kind, the other direction, a split receipt, a
 * docked one's kind, a transfer onto its own other account, no room for one more tag; an outflow of the bank made an
 * income – T656).
 */
export function changedBy(t: Transaction, c: BulkChange, docked: ReadonlySet<string> = NONE): Transaction | null {
  switch (c.kind) {
    case 'delete':
      return { ...t }
    case 'account':
      if (t.accountId === c.accountId) return t
      // A transfer onto the account of its other side would be a transfer to itself.
      if (t.kind === 'transfer' && t.counterAccountId === c.accountId) return null
      return { ...t, accountId: c.accountId }
    case 'kind': {
      const counter = c.to === 'transfer' ? (c.counterAccountId ?? null) : null
      if (t.kind === c.to && (c.to !== 'transfer' || t.counterAccountId === counter)) return t
      // A docked one keeps its kind (the docking is about it – Mostek → Dokowanie); a transfer never goes to its own account.
      if ((docked.has(t.id) && t.kind !== c.to) || (counter && counter === t.accountId)) return null
      // The bank's amount keeps its sign (T656): an outflow of the bank made an income does not fit – counted as skipped.
      const k = keptSign(t, withKind(t, c.to))
      if (!k) return null
      if (c.to !== 'transfer') return k
      // Another account: its bank row and day go. A new transfer is one operation for both sides (`withKind` – F10); one
      // of before 1.7.0 stays one side (its other side may be an operation of its own – the inbox joins them).
      return { ...k, counterAccountId: counter, ...(counter !== t.counterAccountId ? { counterBank: undefined, counterDate: undefined } : {}) }
    }
    case 'shift':
      if (!c.days) return t
      return { ...t, date: addDays(t.date, c.days), ...(t.counterDate ? { counterDate: addDays(t.counterDate, c.days) } : {}) }
    case 'day':
      // The other side's day moves with it, as by „Przesuń o N dni”.
      return t.date === c.date ? t : changedBy(t, { kind: 'shift', days: daysBetween(t.date, c.date) })
    case 'tag': {
      const key = tagKey(c.tag)
      if (!key || !takesTags(t)) return null
      const tags = tagsOf(t)
      const has = tags.some((x) => tagKey(x) === key)
      if (has === c.on) return t
      if (!c.on) {
        const rest = tags.filter((x) => tagKey(x) !== key)
        return rest.length ? { ...t, tags: rest } : without(t, 'tags')
      }
      const more = withTags(tags, [c.tag])
      // Full (`MAX_TAGS`): the tag does not get in – never a change that says it did.
      return more.length > tags.length ? { ...t, tags: more } : null
    }
    case 'tagsClear':
      return tagsOf(t).length ? without(t, 'tags') : t
    case 'impulse':
      // The captain's log of a purchase – the game reads it on expenses only.
      if (t.kind !== 'expense') return null
      return (t.impulse ?? null) === c.to ? t : { ...t, impulse: c.to }
    case 'explained':
      if (t.kind !== 'correction') return null
      if (!!t.explained === c.on) return t
      return c.on ? { ...t, explained: true } : without(t, 'explained')
    case 'category': {
      if (t.kind !== 'expense' || splitReceipt(t)) return null
      if (t.categoryId === c.categoryId) return t
      const share = shareOf(t)
      return share ? withShare({ ...t, categoryId: c.categoryId }, share) : { ...t, categoryId: c.categoryId }
    }
    case 'container':
      // The editor's „Ładownia”: an expense's money out, no split receipt.
      if (t.kind !== 'expense' || !outgoing(t) || splitReceipt(t)) return null
      if (t.containerId === c.containerId && (!c.containerId || !t.goalId)) return t
      return { ...t, containerId: c.containerId, goalId: c.containerId ? null : t.goalId }
    case 'goal':
      // The editor's „Z celu”: an expense either way (a product returned goes back to the goal), no split receipt.
      if (t.kind !== 'expense' || splitReceipt(t)) return null
      if (t.goalId === c.goalId && (!c.goalId || !t.containerId)) return t
      return { ...t, goalId: c.goalId, containerId: c.goalId ? null : t.containerId }
    case 'loan':
      // The loan's own operation only: an inflow's lines repaying a loan (D100) are its parts, never changed in bulk.
      if (t.kind !== 'loan' || splitReceipt(t)) return null
      return t.loanId === c.loanId ? t : { ...t, loanId: c.loanId }
    case 'titleRule': {
      const r = c.rule
      // As „Zmień rodzaj”: a docked one keeps its kind, a transfer never goes onto its own account.
      if ((docked.has(t.id) && t.kind !== r.kind) || (r.kind === 'transfer' && r.counterAccountId && r.counterAccountId === t.accountId)) return null
      // The rule's direction (T549): the import gives it the rows of that direction only – the history's money of the
      // other sign is something else (a purchase is no refund, an inflow no expense); the open operation – set by hand.
      if (t.id !== c.openId && ((r.direction === 'in' && t.amount < 0) || (r.direction === 'out' && t.amount > 0))) return null
      // A split receipt (or an income's parts) of the same kind: its lines say the category and who pays – the editor
      // sets none on the operation (`categorizeTicked` skips it too).
      if (t.kind === r.kind && (t.kind === 'expense' || t.kind === 'income') && splitReceipt(t)) return null
      const next = titleRuled(t, r)
      return sameContentAs(next, t) ? t : next
    }
  }
}

/**
 * „Cofnij” of one tag put on or taken off (B66 – the change's own field is the one tag, not the list): the operation as it
 * is now with that tag taken off again (or put back where it was – the others, those added since too, stay); null – the
 * tag is no longer as the change left it (taken off or put back meanwhile), there is no room for it any more, or the
 * operation has no tags field now. The entry itself (still writable, still of the kind the change left) – the caller's.
 */
export function tagUndone(current: Transaction, before: Transaction, c: Extract<BulkChange, { kind: 'tag' }>): Transaction | null {
  const key = tagKey(c.tag)
  const tags = tagsOf(current)
  if (tags.some((x) => tagKey(x) === key) !== c.on) return null
  if (c.on) {
    const rest = tags.filter((x) => tagKey(x) !== key)
    return rest.length ? { ...current, tags: rest } : without(current, 'tags')
  }
  // Put back where it was (the same kind – the tag was there, its only one too) or where the editor has the tags field; a
  // kind changed since into one without tags never gets one (`changedBy` never puts one there).
  if (tags.length >= MAX_TAGS || (current.kind !== before.kind && !takesTags(current))) return null
  const was = tagsOf(before)
  const at = was.findIndex((x) => tagKey(x) === key)
  if (at < 0) return null
  // Its place among the tags that were before it and are still there.
  const ahead = new Set(was.slice(0, at).map(tagKey))
  let i = 0
  while (i < tags.length && ahead.has(tagKey(tags[i]!))) i++
  return { ...current, tags: [...tags.slice(0, i), was[at]!, ...tags.slice(i)] }
}

/** How many of the operations the change fits – the ones it changes and the ones already as it leaves them. */
export function bulkApplies(records: readonly Transaction[], change: BulkChange, docked: ReadonlySet<string> = NONE): number {
  let n = 0
  for (const t of records) if (changedBy(t, change, docked)) n++
  return n
}

/**
 * Is the change in effect on the operations it fits (the writable ticked ones, no drafts): on all – 'on', on some –
 * 'mixed', on none (or none fits) – 'off'. The menu's tag toggle: `{ kind: 'tag', tag, on: opState(records, { kind:
 * 'tag', tag, on: true }) !== 'on' }` – on every one, it takes the tag off; otherwise it puts it on.
 */
export function opState(records: readonly Transaction[], change: BulkChange, docked: ReadonlySet<string> = NONE): OpState {
  return bulkProbe(records, change, docked).state
}

/**
 * `bulkApplies` and `opState` in one pass (the menu asks both of every item): how many operations the change fits, how
 * many of them are already as it leaves them, and the mark that gives.
 */
export function bulkProbe(records: readonly Transaction[], change: BulkChange, docked: ReadonlySet<string> = NONE): { fit: number; done: number; state: OpState } {
  let fit = 0
  let done = 0
  for (const t of records) {
    const next = changedBy(t, change, docked)
    if (!next) continue
    fit++
    if (next === t) done++
  }
  return { fit, done, state: !done ? 'off' : done === fit ? 'on' : 'mixed' }
}
