/**
 * Settlements with the household (D80, 1.3.0): every member has one balance, both ways – what they owe for the
 * purchases they finance (a receivable: the shields lent the money) or what they paid ahead (an advance: their money
 * on my accounts, the deposit). Computed from the operations alone, in the order of the layers' engine (date, time,
 * creation, id), never stored – every computer sees the same, and a purchase marked later settles by itself. Before
 * the budget's start everything is settled in the opening balance (as the loans – T70): the balances start at zero
 * then; the flows before are kept for the editor's preview only – the income statistics skip a member's money before
 * the settlements' start (T119, N49).
 *
 * - A purchase a member finances (a refundable part, `financerOf`) takes their advance first; the rest the shields lend
 *   and the member owes it.
 * - A member's money (an income with `memberId`) repays what they owe; the rest is their advance (`advance`) or income
 *   (docks as any delivery). Which purchases it pays back (1.12.0, D91): from the day of `assignFrom` only the ones it
 *   `covers` – what it repays beyond them waits to be assigned (`unassigned`: what they owe is lower, no purchase is
 *   marked paid); before that day (and with no day set) the covered ones first, then the oldest. The money's flows are
 *   the same either way – only the purchases' state differs. An explicit independent income or advance for the future
 *   (`inflowKind`, 1.15.3 – D99 S4) skips what they owe, except the purchases it names (AP-4: `inflowPlanOf`).
 * - A product return of a financed purchase is the member's money: it repays what they owe (the purchases it `covers`,
 *   as a member's money), the rest is their advance.
 * - An income of before 1.3.0 with `repaid` and no member is the first member's money repaying at most that much (D20).
 * - An account joining the budget after its start: its operations before its opening balance are inside that balance
 *   (as the layers' engine skips them) – they settle nothing.
 * - An income split among members (D81 – one transfer carrying the money of several): each part is its member's money
 *   (a part without a member is income); the rest of the amount is the sender's (`memberId`).
 * - The settlements start at `from` (the budget's start, or later – D81): each member's balance is then their `opening`,
 *   its debt dated by its oldest purchase when known (`opening.since` – N41).
 *   An operation dated before `from` the openings do not take in (`covered` – added later by a late import of the bank or
 *   another computer, its date or its members changed since: B14) counts right after them.
 * - A member's part as their gift (D83): their advance first, the rest the shields pay – nobody owes it; a returned gift
 *   goes back to the shields.
 */
import { fold } from '../fold'
import { plural } from '../format'
import { newId } from '../ids'
import { HOUSE_MEMBER_ID, type HouseholdMember, type MemberOpening } from '../schema/budget'
import type { Split, Transaction } from '../schema/records'
import { financedOf, financerOf, partsOf, splitEvenly, sum } from './operations'

/**
 * The title of a member's repayment in cash the app writes („Oddane gotówką” at a purchase – N-PC-11): what tells it from an
 * income typed by hand (AP-20, T441 – `typedByHand`).
 */
export const CASH_REPAY_TITLE = 'Zwrot gotówką: '

/** One member's share of an operation (grosze, all ≥ 0). */
export interface MemberFlow {
  memberId: string
  /** Money out financed by them: taken from their advance… */
  fromDeposit: number
  /** …and lent by the shields (they owe it now). */
  lent: number
  /** Money in of theirs: repaying what they owe (back to the shields)… */
  repaid: number
  /** …held for them (their advance, the deposit)… */
  advance: number
  /** …and income (an income only: docks as a delivery). */
  income: number
  /** Money out of a purchase they gave (D83): what their advance did not cover, paid by the shields – nobody owes it; < 0 = a returned gift back to the shields. */
  gift: number
  /**
   * Money in (D91): the purchases it paid back (of `repaid`) – also the ones a later operation naming them assigned its
   * money waiting to (D144) – and the later purchases it holds its advance for (D94).
   */
  paidFor: Repayment[]
  /** …and what of `repaid` still waits to be assigned to a purchase (a later operation naming one assigns it – D144). */
  unassigned: number
}

/** A purchase they still owe (its open part). */
export interface OpenPurchase {
  txId: string
  date: string
  amount: number
}

/** A purchase's part paid back by an operation (1.12.0, D91): a member's money, a product return. */
export interface Repayment {
  txId: string
  date: string
  amount: number
}

/** A member's money repaid but not assigned to a purchase yet (D91): its operation and how much of it waits. */
export type Unassigned = Repayment

/** Is an operation's money paid back explicitly (D91): its day from `assignFrom` on (null = always; none set = never). */
export const assignsOn = (assignFrom: string | null | undefined, date: string): boolean => assignFrom !== undefined && (assignFrom === null || date >= assignFrom)

/**
 * What a member owes for a purchase and what of it is paid back (1.12.0, D91): the part the shields lent (their advance
 * paid the rest when bought – `fromDeposit`) and the operations that paid it back. The opening balance's debt is one
 * too (`OPENING_TX`).
 */
export interface PurchaseState {
  txId: string
  memberId: string
  date: string
  lent: number
  fromDeposit: number
  paid: number
  by: Repayment[]
}

/** A financed purchase's state for the screens: nothing to pay back (their advance paid it), open, partly or all paid. */
export type PurchaseStatus = 'deposit' | 'open' | 'partial' | 'paid'

export function purchaseStatus(p: Pick<PurchaseState, 'lent' | 'paid'> & { by?: readonly Repayment[] }): PurchaseStatus {
  if (p.lent <= 0) return p.by?.length ? 'paid' : 'deposit'
  if (p.paid >= p.lent) return 'paid'
  return p.paid > 0 || (p.by?.length ?? 0) > 0 ? 'partial' : 'open'
}

/** The list's mark of a purchase paid back (D91): of all its members the least paid back; once per ledger. */
export type RepaidMark = 'owed' | 'partlyRepaid' | 'repaid'
const MARK_OF: Record<PurchaseStatus, RepaidMark> = { open: 'owed', partial: 'partlyRepaid', paid: 'repaid', deposit: 'repaid' }
const MARK_RANK: Record<RepaidMark, number> = { owed: 0, partlyRepaid: 1, repaid: 2 }
const marksMemo = new WeakMap<ReadonlyMap<string, readonly PurchaseState[]>, Map<string, RepaidMark>>()
export function repaidMarks(purchases: ReadonlyMap<string, readonly PurchaseState[]>): ReadonlyMap<string, RepaidMark> {
  let out = marksMemo.get(purchases)
  if (out) return out
  out = new Map()
  for (const [txId, list] of purchases) {
    if (isOpeningItem(txId) || !list.length) continue
    out.set(txId, list.map((p) => MARK_OF[purchaseStatus(p)]).reduce((a, b) => (MARK_RANK[b] < MARK_RANK[a] ? b : a)))
  }
  marksMemo.set(purchases, out)
  return out
}

/** One state for an operation's purchases of one member (an expense with two lines of one member: both together). */
export function purchaseOf(ledger: Pick<HouseholdLedger, 'purchases'>, txId: string, memberId?: string): PurchaseState | null {
  const list = ledger.purchases.get(txId)
  if (!list?.length) return null
  return (memberId ? list.find((p) => p.memberId === memberId) : list[0]) ?? null
}

export interface MemberBalance {
  memberId: string
  /** What they owe: purchases financed with the shields' money, not paid back yet. */
  owed: number
  /** Their advance held on the accounts. */
  deposit: number
  /** The purchases they owe, oldest first (D91: their money waiting to be assigned is not taken off them). */
  open: OpenPurchase[]
  /** The oldest open purchase's date. */
  since: string | null
  /** Their money repaid but not assigned to a purchase yet (D91), oldest first; `owed` = the open purchases − this. */
  unassigned: Unassigned[]
}

/**
 * A member's explicit advance for the future that repaid nothing while they owed (AP-4, D99 S4 – it may skip the debt):
 * its operation, day, the member's part and what they owed just before it. The inbox asks whether it should repay.
 */
export interface SkippedDebt {
  txId: string
  memberId: string
  date: string
  amount: number
  owed: number
  /**
   * What of that debt is still owed because of it now (review 2 of N2) – what „Spłać” repays: never what a later repayment
   * paid back, nor what its money paid of later purchases (repaid then, they would be owed instead): the least of the part,
   * the debt then less what the member repaid after it, their free advance after it at its lowest and what they owe now –
   * their earlier such advances first.
   */
  open: number
  /** `open` repays all the part could then (the debt then, else all of it) – „Spłać” changes the whole part. */
  whole: boolean
  /** The member repaid something after it (their money, a product return): „Spłać” names no purchase for it then. */
  repaidLater: boolean
}

/** „zostaw” for one (`settings.import.notDuplicates` – its key, AP-4): kept as the advance it is, never asked again. */
export const SKIPPED_KEY = 'advanceKept:'
export const skippedKey = (s: Pick<SkippedDebt, 'txId' | 'memberId'>): string => `${SKIPPED_KEY}${s.txId}:${s.memberId}`

/** A member's advances for the future that left their debt unpaid, as the inbox asks of them (AP-4). */
export interface SkippedDebts {
  memberId: string
  /** What they owe now. */
  owed: number
  /** What „Spłać” repays of it – what is still owed because of these advances (review 2 of N2). */
  repays: number
  /**
   * Their operations, the oldest first (two parts of one operation – together): the advance, what of it repays (`open`),
   * whether its whole part changes and whether the member repaid something after it.
   */
  items: Array<{ txId: string; date: string; amount: number; repays: number; whole: boolean; repaidLater: boolean }>
}

/**
 * The inbox's question (AP-4): each member who owes now, with their advances that skipped the debt and leave some of it
 * owed still (`SkippedDebt.open` – review 2 of N2: a debt repaid later, an advance spent on later purchases – none) – not
 * those kept.
 */
export function skippedDebtsOf(ledger: Pick<HouseholdLedger, 'skipped'>, members: ReadonlyArray<Pick<MemberBalance, 'memberId' | 'owed'>>, kept: Readonly<Record<string, unknown>>): SkippedDebts[] {
  const out = new Map<string, SkippedDebts>()
  for (const s of ledger.skipped) {
    if (kept[skippedKey(s)] || s.open <= 0) continue
    const owed = members.find((m) => m.memberId === s.memberId)?.owed ?? 0
    if (owed <= 0) continue
    let entry = out.get(s.memberId)
    if (!entry) out.set(s.memberId, (entry = { memberId: s.memberId, owed, repays: 0, items: [] }))
    entry.repays += s.open
    const prev = entry.items.find((i) => i.txId === s.txId)
    if (prev) {
      prev.amount += s.amount
      prev.repays += s.open
      prev.whole &&= s.whole
      prev.repaidLater ||= s.repaidLater
    } else entry.items.push({ txId: s.txId, date: s.date, amount: s.amount, repays: s.open, whole: s.whole, repaidLater: s.repaidLater })
  }
  return [...out.values()]
}

/**
 * An operation whose member's advance for the future repays the debt from now on (AP-4 – the inbox's „Spłać”): their
 * parts (their own money, their lines of a split) as „spłata, reszta jako zaliczka” – `inflowKind: 'repay'`, the rest
 * still their advance. Only `upTo` of them (review 2 of N2 – what is still owed because of it, `SkippedDebt.open`): their
 * parts in the ledger's order – the lines, then the rest of the amount – repay while it lasts, the one where it ends in
 * two: its „spłata” and the advance (the rest of the amount: a line „spłata” of what is left of it). The same operation
 * when nothing of theirs is such an advance.
 */
export function repayingAdvance(t: Transaction, memberId: string, upTo?: number, makeId: () => string = newId): Transaction {
  const isAdvance = (s: Pick<Split, 'memberId' | 'inflowKind' | 'loanId'>) => s.memberId === memberId && !s.loanId && s.inflowKind === 'advance'
  const own = t.memberId === memberId && t.inflowKind === 'advance'
  const lines = t.splits.some(isAdvance)
  if (!own && !lines) return t
  const repaying = { inflowKind: 'repay' as const, advance: true }
  if (upTo == null)
    return { ...t, ...(own ? repaying : {}), ...(lines ? { splits: t.splits.map((s) => (isAdvance(s) ? { ...s, ...repaying } : s)) } : {}) }
  const shares = incomeShares(t)
  let left = upTo
  const splits: Split[] = []
  for (const [i, s] of t.splits.entries()) {
    // The line as the ledger reads it (cut at the amount – `incomeShares`).
    const amount = shares.find((x) => x.line === i)?.amount ?? 0
    if (!isAdvance(s) || left <= 0 || amount <= 0) splits.push(s)
    else if (amount <= left) {
      splits.push({ ...s, ...repaying })
      left -= amount
    } else {
      splits.push({ ...s, id: makeId(), amount: left, ...repaying }, { ...s, amount: s.amount - left })
      left = 0
    }
  }
  const rest = own ? (shares.find((x) => x.line === undefined)?.amount ?? 0) : 0
  if (left > 0 && rest > 0 && left >= rest) return { ...t, ...repaying, splits }
  if (left > 0 && rest > 0) {
    splits.push({ id: makeId(), amount: left, categoryId: null, refundable: false, memberId, advance: true, inflowKind: 'repay', note: '' })
    left = 0
  }
  // Nothing of theirs to repay with (a line cut at the amount): as it is.
  return left === upTo ? t : { ...t, splits }
}

export interface HouseholdLedger {
  /** The members with a balance or a settled operation, in the order they first appear. */
  members: MemberBalance[]
  /** Each settled operation's flows (an expense of two members' lines has two). */
  byTx: Map<string, MemberFlow[]>
  /** All members together. */
  owed: number
  deposit: number
  /** The oldest purchase still owed by anyone. */
  since: string | null
  /** Operations dated before the settlements' start, added after the openings were set (B14): counted right after them. */
  late: string[]
  /** Their change of the deposit (the engine's deposit at the start = the openings' and this). */
  lateDeposit: number
  /** Each financed purchase's state (D91), by its operation (an expense of two members' lines has two). */
  purchases: Map<string, PurchaseState[]>
  /** The explicit advances that left a debt unpaid (AP-4), in the ledger's order – since the last start of the balances. */
  skipped: SkippedDebt[]
}

/** The engine's order of operations: date, time (none first), creation, id. */
export const ledgerOrder = (a: Pick<Transaction, 'date' | 'time' | 'createdAt' | 'id'>, b: Pick<Transaction, 'date' | 'time' | 'createdAt' | 'id'>): number =>
  a.date < b.date ? -1 : a.date > b.date ? 1 : (a.time ?? '').localeCompare(b.time ?? '') || a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id)

/** The member whose money an income is: its `memberId`, else (an income of before 1.3.0 with `repaid`) the first one. */
export function payerOf(t: Pick<Transaction, 'kind' | 'amount' | 'memberId' | 'repaid'>): string | null {
  if (t.kind !== 'income' || t.amount <= 0) return null
  return t.memberId ?? (t.repaid > 0 ? HOUSE_MEMBER_ID : null)
}

/** One member's part of an income (or mine: `memberId` null). */
export interface IncomeShare {
  memberId: string | null
  amount: number
  /** What they do not owe is their advance. */
  advance: boolean
  /** Purpose of the inflow: 'repay' (repay purchases first), 'income' (independent income), 'advance' (deposit). */
  inflowKind?: 'repay' | 'income' | 'advance'
  /** An income of before 1.3.0: it repays at most this much (`repaid`, D20). */
  limit?: number
  /** The line of the split it is (its index); none – the rest of the amount. */
  line?: number
  /**
   * A part repaying a loan given (D100, T355 – `Split.loanId`): no member's money (`memberId` null – the ledger never
   * reads it), the loan's (`calc/loans.ts` `loanParts`, the engine – back to the shields up to its debt).
   */
  loanId?: string
}

/**
 * Whose money an income is, by parts (D81): its split – a part's member, null = mine – and the rest of the amount the
 * sender's (`payerOf`); unsplit, all of it the sender's. A part repaying a loan (D100) is the loan's, whoever sent it.
 * Parts summing to more than the amount (a file edited by hand) are cut at it.
 */
export function incomeShares(t: Pick<Transaction, 'kind' | 'amount' | 'memberId' | 'repaid' | 'advance' | 'splits'> & { inflowKind?: 'repay' | 'income' | 'advance' }): IncomeShare[] {
  const payer = payerOf(t)
  if (t.kind !== 'income' || t.amount <= 0) return []
  const own = (amount: number): IncomeShare =>
    t.memberId ? { memberId: t.memberId, amount, advance: t.advance, inflowKind: t.inflowKind } : payer ? { memberId: payer, amount, advance: false, limit: Math.min(amount, t.repaid) } : { memberId: null, amount, advance: false }
  if (!t.splits.length) return [own(t.amount)]
  const out: IncomeShare[] = []
  let left = t.amount
  for (const [line, s] of t.splits.entries()) {
    const amount = Math.min(s.amount, left)
    if (amount <= 0) continue
    out.push(s.loanId ? { memberId: null, amount, advance: false, line, loanId: s.loanId } : { memberId: s.memberId ?? null, amount, advance: !!s.memberId && !!s.advance, inflowKind: s.inflowKind, line })
    left -= amount
  }
  if (left > 0) out.push(own(left))
  return out
}

/**
 * How one member's part of an income settles (AP-4) – `incomeShares` says whose money it is, this what it does; the one
 * place a new way of money in plugs into:
 * - `repays: 'debt'` – a member's money repays what they owe first (D80 b; the purchases it names, else as `assignFrom`
 *   says), the rest is their advance or income (`advance` – „spłata, reszta jako zaliczka / przychód”);
 * - `repays: 'named'` – an explicit independent income or advance for the future that names purchases anyway (a record
 *   of 1.15.3–1.15.5 or of an older version, AP-4's repair – contradictory in itself): it pays back the named ones only,
 *   never the oldest, nothing waits to be assigned; the rest is its income or advance;
 * - `repays: 'none'` – an explicit independent income or advance for the future naming nothing (1.15.3): it skips what
 *   they owe (D99 S4).
 * A part repaying a loan given (D100) is no member's money – `incomeShares` gives it apart (`loanId`), never planned here.
 */
export interface InflowPlan {
  repays: 'debt' | 'named' | 'none'
  rest: 'advance' | 'income'
}

export function inflowPlanOf(share: Pick<IncomeShare, 'advance' | 'inflowKind'>, names: boolean): InflowPlan {
  if (share.inflowKind === 'income' || share.inflowKind === 'advance') return { repays: names ? 'named' : 'none', rest: share.inflowKind }
  return { repays: 'debt', rest: share.advance ? 'advance' : 'income' }
}

/**
 * Does an operation name a purchase a member's part may pay back – any purchase, or this member's opening balance (of the
 * members named – `coversOpeningMembers` – when there are some)? The record alone (przegląd N2 2.10 / 3.5) – whose naming
 * it is, as the ledger reads it: `explicitNamesOf`.
 */
export const namesFor = (t: Pick<Transaction, 'covers' | 'coversOpening' | 'coversOpeningMembers'>, memberId: string): boolean =>
  t.covers.length > 0 || (t.coversOpeningMembers?.length ? t.coversOpeningMembers.includes(memberId) : !!t.coversOpening)

/** A part of an income repaying its member's debt (D80 b) – not an explicit income or advance (D99 S4), not a loan's (D100). */
const repaysDebt = (s: Pick<IncomeShare, 'memberId' | 'loanId' | 'inflowKind'>): boolean => !!s.memberId && !s.loanId && s.inflowKind !== 'income' && s.inflowKind !== 'advance'

/**
 * The members a purchase is financed by – its parts they owe or pay from their advance (refundable, not a gift – D80, D83):
 * whose a purchase named in a transfer carrying the money of several is (D138 – `explicitNamesOf`).
 */
export function financersOf(t: Transaction): string[] {
  if (t.kind !== 'expense') return []
  const out: string[] = []
  for (const p of partsOf(t)) {
    if (!p.refundable || p.gift || p.amount >= 0) continue
    const id = financerOf(p)
    if (!out.includes(id)) out.push(id)
  }
  return out
}

/**
 * What an operation names for a member's explicit income or advance (AP-4 `named` – an older version's record, T350):
 * nothing when the member repays in it too (its „spłata” names them – review 2 of N2: „Spłać” of a part of an advance, a
 * purchase named later – the advance would repay beyond it); else only that member's own naming (D138 – naming one
 * person's opening balance or purchase concerns that person only): their opening balance listed (`coversOpeningMembers`)
 * or marked without a list while nobody repays in the operation (a mark without a list names the repaying members'
 * opening balances – the one `coverFields` wrote it for), and the purchases they finance that no member repaying in it
 * finances (`financers` – the ledger's; none given – the copies, without a ledger: every purchase named may be theirs).
 */
export function explicitNamesOf(
  t: Pick<Transaction, 'covers' | 'coversOpening' | 'coversOpeningMembers'>,
  memberId: string,
  shares: readonly IncomeShare[],
  financers?: (purchaseId: string) => readonly string[] | undefined
): { covers: string[]; opening: boolean } {
  const repaying = new Set(shares.flatMap((s) => (repaysDebt(s) ? [s.memberId!] : [])))
  if (repaying.has(memberId)) return { covers: [], opening: false }
  const opening = t.coversOpeningMembers?.length ? t.coversOpeningMembers.includes(memberId) : !!t.coversOpening && repaying.size === 0
  const covers = financers
    ? t.covers.filter((id) => {
        const who = financers(id)
        return !!who?.includes(memberId) && !who.some((m) => repaying.has(m))
      })
    : [...t.covers]
  return { covers, opening }
}

/**
 * A member's part's plan as the ledger reads it (`inflowPlanOf`): an explicit kind repays only what the operation names
 * as its own (`explicitNamesOf` – D138, review 2 of N2), else it skips the debt. `shares` – the operation's
 * (`incomeShares`); `financers` – the purchases' (`financersOf`). The ledger, the copies (`copies.ts`) and the editor's
 * note of an explicit kind naming purchases (`MemberIncome`).
 */
export function planOf(
  t: Pick<Transaction, 'covers' | 'coversOpening' | 'coversOpeningMembers'>,
  share: IncomeShare & { memberId: string },
  shares: readonly IncomeShare[],
  financers?: (purchaseId: string) => readonly string[] | undefined
): InflowPlan {
  const own = explicitNamesOf(t, share.memberId, shares, financers)
  return inflowPlanOf(share, own.opening || own.covers.length > 0)
}

/**
 * Does the operation touch a member's balance (a financed part, a member's income)? Without a split or a mark – most
 * operations – no line to read (W27).
 */
export const settlesHousehold = (t: Transaction): boolean =>
  t.kind === 'expense' ? (t.refundable || t.splits.length > 0) && partsOf(t).some((p) => p.refundable) : t.kind === 'income' && t.amount > 0 && incomeShares(t).some((s) => s.memberId != null)

/** The open item of a member's opening balance (it has no operation): `OpenPurchase.txId`. */
export const OPENING_TX = 'opening:'
export const isOpeningItem = (txId: string): boolean => txId.startsWith(OPENING_TX)

/** A name in the bank as the import reads it (D80 a): its words, without case and Polish marks, of two characters or more. */
export const bankNameWords = (name: string): string[] => fold(name).split(/[^a-z0-9]+/).filter((w) => w.length >= 2)

/** A counterparty's words a name in the bank is looked for among (`memberOf`, `nameIn`). */
const counterpartyWords = (counterparty: string): string[] => fold(counterparty).split(/[^a-z0-9]+/).filter(Boolean)

/**
 * A name's words (`bankNameWords`, at least one) among a counterparty's (`counterpartyWords`): all of them, in any order –
 * a name of one word only when it is the whole counterparty („MAMA”). The one rule of `memberOf` and `nameIn`.
 */
const wordsIn = (parts: readonly string[], who: readonly string[]): boolean =>
  parts.length === 1 ? who.length === 1 && who[0] === parts[0] : parts.every((w) => who.includes(w))

/**
 * Two names in the bank the import cannot tell apart (T416): the same words in any order („Kowalska  ANNA” = „ANNA
 * KOWALSKA”, „JAN ŻÓŁW” = „JAN ZOLW”) – the one comparison of adding a name, of its „Cofnij” and of a member from the import.
 */
export function sameBankName(a: string, b: string): boolean {
  const key = (s: string) => [...new Set(bankNameWords(s))].sort().join(' ') || fold(s.trim())
  return key(a) === key(b)
}

/**
 * Two names in the bank of whom the import could take one for the other (T416, review 3 of N4): one found in the other
 * as `memberOf` finds a name in a counterparty – the bank writing either, the transfer could go to the other's member
 * („JAN KOWALSKI” in „JAN KOWALSKI SENIOR”, „JAN” in „JAN JAN”, the same words in any order, without Polish marks).
 */
export const bankNamesClash = (a: string, b: string): boolean => sameBankName(a, b) || nameIn(a, b) || nameIn(b, a)

/**
 * The member (not `except`) whose name in the bank the import could not tell from `name` (`bankNamesClash`); null –
 * none. The one rule of adding a name, of its „Cofnij”, of „+ domownik” and of a member from the import.
 */
export function bankNameHolder<M extends Pick<HouseholdMember, 'id' | 'bankNames'>>(members: readonly M[], name: string, except?: string): M | null {
  return members.find((m) => m.id !== except && m.bankNames.some((n) => bankNamesClash(n, name))) ?? null
}

/** All words of a person's name in a counterparty, in any order – a name of one word only when it is the whole counterparty. */
export function nameIn(name: string, counterparty: string): boolean {
  const parts = bankNameWords(name)
  return parts.length > 0 && wordsIn(parts, counterpartyWords(counterparty))
}

/**
 * What a member's open list is, in words (SW sp. 9, T439): their purchases – and the balance at the settlements' start
 * apart, never counted as „1 zakup” (there is no purchase to point at). '' – nothing open.
 */
export function openText(open: readonly Pick<OpenPurchase, 'txId'>[]): string {
  const n = open.filter((o) => !isOpeningItem(o.txId)).length
  const purchases = n ? `${n} ${plural(n, 'zakup', 'zakupy', 'zakupów')}` : ''
  return [purchases, open.some((o) => isOpeningItem(o.txId)) ? 'saldo na start rozliczeń' : ''].filter(Boolean).join(' i ')
}

/**
 * The household member a counterparty is (D80 a): all words of one of their bank names in it, in any order – a name of
 * one word only when it is the whole counterparty („MAMA”). Archived members too: their money is still theirs.
 */
export function memberOf<M extends Pick<HouseholdMember, 'bankNames'>>(counterparty: string, members: readonly M[] | undefined): M | null {
  if (!members?.length) return null
  // The members' names split once per list, each counterparty answered once (W12: the engine asks for every income).
  let cache = memberCache.get(members)
  if (!cache) {
    const names = members.flatMap((m) => m.bankNames.map((name) => ({ m, parts: bankNameWords(name) })).filter((n) => n.parts.length))
    memberCache.set(members, (cache = { names, by: new Map() }))
  }
  const known = cache.by.get(counterparty)
  if (known !== undefined) return known as M | null
  const who = counterpartyWords(counterparty)
  let found: M | null = null
  if (who.length)
    for (const { m, parts } of cache.names)
      if (wordsIn(parts, who)) {
        found = m as M
        break
      }
  cache.by.set(counterparty, found)
  return found
}
const memberCache = new WeakMap<object, { names: Array<{ m: unknown; parts: string[] }>; by: Map<string, unknown> }>()

/** Is an income a household member's money – marked so, split among members, or from a member's name in the bank? */
export function isMemberMoney(t: Pick<Transaction, 'kind' | 'amount' | 'memberId' | 'repaid' | 'splits' | 'counterparty'>, members: ReadonlyArray<Pick<HouseholdMember, 'bankNames'>>): boolean {
  if (t.kind !== 'income' || t.amount <= 0) return false
  return payerOf(t) != null || t.splits.some((s) => s.memberId) || memberOf(t.counterparty, members) != null
}

interface State {
  owed: number
  deposit: number
  /** The part of `deposit` earmarked for future purchases named in `covers` (1.15.1). */
  earmarked: number
  queue: OpenPurchase[]
  /** Repaid, not assigned (D91): `owed` = the queue's sum − this list's. */
  credit: Unassigned[]
  /** All their money that repaid what they owed so far (`SkippedDebt.open` – what was repaid after an advance). */
  repaid: number
}

const flowOf = (memberId: string): MemberFlow => ({ memberId, fromDeposit: 0, lent: 0, repaid: 0, advance: 0, income: 0, gift: 0, paidFor: [], unassigned: 0 })

/** How a member's money pays back (`repay`): the ledger's day, the plan, the purchases' states and reservations. */
interface RepayWay {
  /** Explicit (D91): the covered ones only (the operation's day from `assignFrom` on). */
  explicit: boolean
  /** `InflowPlan.repays` 'named' (AP-4): an explicit kind repaying the covered ones only, on any day. */
  named: boolean
  /** D144: the member's money waiting to be assigned pays the covered ones first (when – `waitingFirstFor`). */
  waitingFirst: boolean
  purchase: (txId: string) => PurchaseState | undefined
  takeFuture: (txId: string, max: number) => { amount: number; date: string } | null
  /** An earlier operation's flow of this member (their money waiting is its). */
  creditOf: (txId: string) => MemberFlow | undefined
}

/**
 * Pay back up to `v` of what is owed – the money's part is the same as before 1.12.0 (at most what they owe), except
 * what it reserves for future purchases named in `covers` (1.15.1: held as their advance until the purchase). Which
 * purchases: `explicit` (D91) – only the covered ones, in the order they were named (the opening balance's debt first:
 * one named later – „Przypisz zwrot…” – takes what is left, never from the ones named before), the rest of the repaid
 * waits to be assigned; else the covered ones first, then the oldest. `named` (AP-4): the covered ones only, on any day –
 * it repays what they took and nothing waits to be assigned. Of its own it assigns at most what they owe: beyond it the
 * member's money waiting to be assigned pays them (it repaid that already); `waitingFirst` (D144) – that money pays them
 * first, `v` what it lacks. The money waiting assigned is its operation's: that operation's flow pays the purchase back
 * (`creditOf` – its „do przypisania” goes too).
 */
function repay(st: State, v: number, t: Pick<Transaction, 'id' | 'date' | 'covers' | 'coversOpening' | 'coversOpeningMembers'>, f: MemberFlow, way: RepayWay): { paid: number; reserved: number } {
  const { explicit, named, waitingFirst, purchase, takeFuture, creditOf } = way
  const all = explicit || named
  let rest = all ? v : Math.min(v, st.owed)
  // What `v` repaid of the purchases named (`assigned`) and what of `v` they took (`spent` – also the part beyond what
  // they owe, paid by their money waiting).
  let assigned = 0
  let spent = 0
  let reserved = 0
  let waiting = waitingFirst ? st.credit.reduce((a, c) => a + c.amount, 0) : 0
  const addPaidFor = (to: MemberFlow, txId: string, date: string, amount: number) => {
    const prev = to.paidFor.find((x) => x.txId === txId)
    if (prev) prev.amount += amount
    else to.paidFor.push({ txId, date, amount })
  }
  const paidBy = (item: OpenPurchase, by: Pick<Repayment, 'txId' | 'date'>, amount: number) => {
    const p = purchase(item.txId)
    if (!p) return
    p.paid += amount
    const prev = p.by.find((b) => b.txId === by.txId)
    if (prev) prev.amount += amount
    else p.by.push({ txId: by.txId, date: by.date, amount })
  }
  /** Up to `max` of their money waiting assigned to a purchase, the oldest first – what they owe stays: it repaid that. */
  const fromWaiting = (item: OpenPurchase, max: number): number => {
    let left = max
    for (const c of st.credit) {
      if (left <= 0) break
      const x = Math.min(c.amount, left)
      if (x <= 0) continue
      c.amount -= x
      left -= x
      const owner = c.txId === t.id ? f : creditOf(c.txId)
      if (owner) {
        addPaidFor(owner, item.txId, item.date, x)
        owner.unassigned -= x
      }
      paidBy(item, c, x)
    }
    item.amount -= max - left
    return max - left
  }
  const take = (item: OpenPurchase) => {
    if (waitingFirst) waiting -= fromWaiting(item, Math.min(waiting, item.amount))
    const x = Math.min(rest, item.amount)
    if (x <= 0) return
    // Of its own never more than what they owe – the rest of what it takes their money waiting pays.
    const own = all && !waitingFirst ? Math.min(x, Math.max(0, st.owed - assigned)) : x
    item.amount -= own
    rest -= x
    spent += x
    assigned += own
    if (own > 0) {
      addPaidFor(f, item.txId, item.date, own)
      paidBy(item, { txId: t.id, date: t.date }, own)
    }
    if (x > own) fromWaiting(item, x - own)
  }
  // What of `v` a future purchase named may still hold (1.15.1, D94): `v` less what it reserved and less its own part of
  // the purchases it paid – never more than what they owe: their money waiting pays the rest of them (W-H1, T894, D144:
  // the grosz left of the payment is the future purchase's, not my income).
  const futureBudget = () => v - reserved - Math.min(assigned, st.owed)
  const coversMemberOpening = t.coversOpeningMembers?.length ? t.coversOpeningMembers.includes(f.memberId) : !!t.coversOpening
  if (coversMemberOpening) for (const item of st.queue) if ((rest > 0 || waiting > 0) && isOpeningItem(item.txId)) take(item)
  for (const id of t.covers) {
    const item = st.queue.find((i) => i.txId === id)
    if (item) {
      if (rest > 0 || waiting > 0) take(item)
      continue
    }
    const budget = futureBudget()
    if (budget <= 0) continue
    const fut = takeFuture(id, budget)
    if (fut) {
      reserved += fut.amount
      // Explicit: what is left of `v` after the purchases it took and the ones it holds money for.
      rest = all ? Math.max(0, v - spent - reserved) : Math.max(0, Math.min(v - reserved, st.owed) - assigned)
      addPaidFor(f, id, fut.date, fut.amount)
    }
  }
  // Named only: what the named purchases took of its own (at most what they owe – above).
  const paid = named ? Math.min(assigned, st.owed) : Math.min(v - reserved, st.owed)
  if (!all) {
    rest = Math.max(0, paid - assigned)
    for (const item of st.queue) if (rest > 0) take(item)
  }
  st.queue = st.queue.filter((i) => i.amount > 0)
  st.credit = st.credit.filter((c) => c.amount > 0)
  st.owed -= paid
  // Never less than it assigned: of `v` at most what they owe is assigned (above).
  if (assigned < paid) {
    // Repaid beyond the purchases it names: waits to be assigned (what they owe is lower all the same).
    st.credit.push({ txId: t.id, date: t.date, amount: paid - assigned })
    f.unassigned += paid - assigned
  }
  return { paid, reserved }
}

const memo = new WeakMap<readonly Transaction[], Map<string, HouseholdLedger>>()

export interface LedgerOptions {
  /** A Warsaw date: the operations up to it (none = all). */
  until?: string
  /** The settlements' start (the budget's or later – D81): the balances are the members' openings then; none = the whole history counts. */
  from?: string | null
  /**
   * The budget's start, when the settlements start later (D81): the balances are zero then too – what was before it is
   * in the opening balances of the accounts, as in 1.3.0; an account's operations before its opening count from it.
   */
  reset?: string | null
  /** Each account's opening balance's date (the engine's: `fleet.ts` `householdOf`). */
  openings?: ReadonlyMap<string, string>
  /** The members' balances at `from` (D81). */
  members?: ReadonlyArray<Pick<HouseholdMember, 'id'> & { opening?: MemberOpening }>
  /**
   * The operations the members' balances at `from` take in (B14 – `settings.household.openingIds`): one dated before
   * `from` and not among them counts right after them. None = all of them are in (1.4.x).
   */
  covered?: readonly string[] | null
  /**
   * From this day a member's money pays back only the purchases it names (1.12.0, D91 – `settings.household.assignFrom`);
   * before it the oldest too. null = from the start; none (not set yet) = the oldest everywhere, as before 1.12.0.
   */
  assignFrom?: string | null
  /**
   * Only the operations before this one in the ledger's order (`fleet.ts` `householdBefore` – N40), the later ones still
   * known: an earlier payment naming a later purchase holds its money for it as the engine does then (D94, DOM-2). One
   * per operation – never kept in the memo.
   */
  before?: Pick<Transaction, 'id' | 'date' | 'time' | 'createdAt'>
}

/** A list of ids as a set and a number for the memo's key, once per list (the settings keep it while unchanged). */
const coveredSets = new WeakMap<readonly string[], { set: ReadonlySet<string>; n: number }>()
let coveredN = 0
function coveredOf(ids: readonly string[]): { set: ReadonlySet<string>; n: number } {
  let c = coveredSets.get(ids)
  if (!c) coveredSets.set(ids, (c = { set: new Set(ids), n: ++coveredN }))
  return c
}

/** The household's balances from the operations (`LedgerOptions`). */
export function settleHousehold(transactions: readonly Transaction[], opts: LedgerOptions = {}): HouseholdLedger {
  const { until, from, openings, assignFrom, before } = opts
  const clearAt = opts.reset && from && opts.reset < from ? opts.reset : null
  const opened = from ? (opts.members ?? []).filter((m) => m.opening && (m.opening.owed > 0 || m.opening.deposit > 0)) : []
  const covered = from && clearAt && opts.covered ? coveredOf(opts.covered) : null
  const key = [
    until ?? '',
    from ?? '',
    clearAt ?? '',
    covered?.n ?? '',
    assignFrom === undefined ? '-' : (assignFrom ?? '*'),
    openings ? [...openings].map(([id, date]) => `${id}:${date}`).sort().join(',') : '',
    opened.map((m) => `${m.id}:${m.opening!.owed}:${m.opening!.deposit}:${m.opening!.since ?? ''}`).join(',')
  ].join('|')
  const cached = before ? undefined : memo.get(transactions)?.get(key)
  if (cached) return cached
  const states = new Map<string, State>()
  const stateOf = (id: string) => states.get(id) ?? states.set(id, { owed: 0, deposit: 0, earmarked: 0, queue: [], credit: [], repaid: 0 }).get(id)!
  const purchases = new Map<string, PurchaseState[]>()
  // Cleared with the balances (a start of the settlements, of the budget): what was owed then is in the openings.
  const skipped: SkippedDebt[] = []
  // Each one's member's money repaid until it, and their free advance (not reserved – D94) at its lowest since (review 2
  // of N2): what it may still repay without changing a later operation (`SkippedDebt.open`).
  const tracks = new Map<string, Array<{ s: SkippedDebt; repaidAt: number; minFree: number }>>()
  const clearSkipped = () => {
    skipped.length = 0
    tracks.clear()
  }
  const touch = (memberId: string, st: State) => {
    for (const tr of tracks.get(memberId) ?? []) tr.minFree = Math.min(tr.minFree, st.deposit - st.earmarked)
  }
  const purchaseState = (txId: string, memberId: string, date: string): PurchaseState => {
    const list = purchases.get(txId) ?? purchases.set(txId, []).get(txId)!
    let p = list.find((x) => x.memberId === memberId)
    if (!p) list.push((p = { txId, memberId, date, lent: 0, fromDeposit: 0, paid: 0, by: [] }))
    return p
  }
  // Explicit (D91): the operation's day from `assignFrom` on.
  const explicitOn = (date: string) => assignsOn(assignFrom, date)
  // The settlements' start: what was owed or held before it is in the opening balances – the members' own (D81).
  const begin = () => {
    states.clear()
    purchases.clear()
    clearSkipped()
    for (const m of opened) {
      const { owed, deposit, since } = m.opening!
      // Dated by its oldest purchase when known (N41): a debt from June is not „from the settlements' start”.
      const date = since && since < from! ? since : from!
      states.set(m.id, { owed, deposit, earmarked: 0, queue: owed ? [{ txId: `${OPENING_TX}${m.id}`, date, amount: owed }] : [], credit: [], repaid: 0 })
      if (owed) purchaseState(`${OPENING_TX}${m.id}`, m.id, date).lent = owed
    }
  }
  const byTx = new Map<string, MemberFlow[]>()
  const budgetFrom = clearAt ?? from
  const insideOpening = (t: Transaction) => budgetFrom != null && t.date >= budgetFrom && t.date < (openings?.get(t.accountId) ?? '')
  const allTxs = transactions.filter((t) => settlesHousehold(t) && !insideOpening(t)).sort(ledgerOrder)
  const upTo = until == null ? allTxs : allTxs.filter((t) => t.date <= until)
  // Just before an operation (DOM-2): the ones after it are not counted – but known below (their purchases, D94).
  const txs = before ? upTo.filter((t) => t.id !== before.id && ledgerOrder(t, before) < 0) : upTo
  // Dated between the budget's start and the settlements', not taken in by the openings (B14): counted right after them.
  const isLate = (t: Transaction) => covered != null && t.date >= clearAt! && t.date < from! && !covered.set.has(t.id)
  const late = txs.filter(isLate)
  // Purchases that come after an inflow in the same settlement epoch (1.15.1): an inflow naming one in `covers` reserves
  // its advance for that purchase, so an earlier transfer can explicitly finance a later purchase.
  const futureLeft = new Map<string, number>()
  const futureDate = new Map<string, string>()
  const txEpoch = new Map<string, number>()
  const txRank = new Map<string, number>()
  const reservedBy = new Map<string, Repayment[]>()
  // Each purchase's members (`financersOf`): whose naming a purchase named in a transfer of several is (D138).
  const financers = new Map<string, string[]>()
  for (const [idx, t] of allTxs.entries()) {
    const ep = clearAt != null && t.date < clearAt ? 0 : from != null && t.date < from && !isLate(t) ? 1 : 2
    txEpoch.set(t.id, ep)
    txRank.set(t.id, ep === 2 && isLate(t) ? idx - allTxs.length : idx)
    if (t.kind === 'expense')
      for (const p of partsOf(t))
        if (p.refundable && !p.gift && p.amount < 0) {
          const memberId = financerOf(p)
          const k = `${t.id}:${memberId}`
          futureLeft.set(k, (futureLeft.get(k) ?? 0) - p.amount)
          futureDate.set(t.id, t.date)
          const who = financers.get(t.id) ?? financers.set(t.id, []).get(t.id)!
          if (!who.includes(memberId)) who.push(memberId)
        }
  }
  const financersOfTx = (txId: string): readonly string[] | undefined => financers.get(txId)
  // A later purchase a member's money may still hold money for (D94 – `reserveFuture` without reserving).
  const canHold = (t: Transaction, memberId: string, purchaseId: string): boolean =>
    txEpoch.get(purchaseId) === txEpoch.get(t.id) && (txRank.get(purchaseId) ?? -Infinity) > txRank.get(t.id)! && (futureLeft.get(`${purchaseId}:${memberId}`) ?? 0) > 0
  // D144 (P1, reviews R1–R3): does their money waiting pay the purchases a repayment names first (`repay`, „przypisuj od”)?
  // Only when it names a later purchase it may hold money for after an open bought one (or after their opening balance's
  // debt – paid first): paying that one first would take money from the later one. Naming bought ones only, or the later
  // one before them („Przypisz zwrot…” adds a purchase at the end), the money is the same – it pays them itself (who pays
  // is the user's choice).
  const waitingFirstFor = (t: Transaction, memberId: string, st: State): boolean => {
    const opening = t.coversOpeningMembers?.length ? t.coversOpeningMembers.includes(memberId) : !!t.coversOpening
    let bought = opening && st.queue.some((i) => isOpeningItem(i.txId))
    for (const id of t.covers) {
      if (st.queue.some((i) => i.txId === id)) bought = true
      else if (bought && canHold(t, memberId, id)) return true
    }
    return false
  }
  const reserveFuture = (t: Transaction, memberId: string, purchaseId: string, max: number): { amount: number; date: string } | null => {
    if (txEpoch.get(purchaseId) !== txEpoch.get(t.id) || (txRank.get(purchaseId) ?? -Infinity) <= txRank.get(t.id)!) return null
    const k = `${purchaseId}:${memberId}`
    const rem = futureLeft.get(k) ?? 0
    const x = Math.min(max, rem)
    if (x <= 0) return null
    futureLeft.set(k, rem - x)
    const list = reservedBy.get(k) ?? []
    const prev = list.find((r) => r.txId === t.id)
    if (prev) prev.amount += x
    else list.push({ txId: t.id, date: t.date, amount: x })
    reservedBy.set(k, list)
    return { amount: x, date: futureDate.get(purchaseId)! }
  }
  let cleared = !clearAt
  let started = !from
  const start = () => {
    started = true
    begin()
    for (const t of late) run(t)
  }
  const run = (t: Transaction) => {
    const flows = new Map<string, MemberFlow>()
    const flow = (id: string) => flows.get(id) ?? flows.set(id, flowOf(id)).get(id)!
    if (t.kind === 'expense') {
      for (const p of partsOf(t)) {
        if (!p.refundable || !p.amount) continue
        const id = financerOf(p)
        const st = stateOf(id)
        const f = flow(id)
        if (p.amount < 0) {
          const k = `${t.id}:${id}`
          const resList = reservedBy.get(k)
          let usedReserved = 0
          const takenBy: Repayment[] = []
          if (resList?.length && !p.gift) {
            let need = -p.amount
            for (const r of resList) {
              const x = Math.min(need, r.amount)
              if (x <= 0) continue
              r.amount -= x
              need -= x
              usedReserved += x
              takenBy.push({ txId: r.txId, date: r.date, amount: x })
            }
          }
          st.earmarked -= usedReserved
          const availDeposit = Math.max(0, st.deposit - usedReserved - st.earmarked)
          const fromGeneral = Math.min(-p.amount - usedReserved, availDeposit)
          const fromDeposit = usedReserved + fromGeneral
          st.deposit -= fromDeposit
          f.fromDeposit += fromDeposit
          touch(id, st)
          // Their gift (D83): what their advance does not cover the shields pay – nobody owes it.
          if (p.gift) {
            f.gift += -p.amount - fromDeposit
            continue
          }
          const lent = -p.amount - fromDeposit
          const ps = purchaseState(t.id, id, t.date)
          ps.lent += lent
          ps.fromDeposit += fromDeposit
          for (const r of takenBy) {
            const prev = ps.by.find((b) => b.txId === r.txId)
            if (prev) prev.amount += r.amount
            else ps.by.push(r)
          }
          if (lent) {
            st.owed += lent
            const last = st.queue.at(-1)
            if (last?.txId === t.id) last.amount += lent
            else st.queue.push({ txId: t.id, date: t.date, amount: lent })
          }
          f.lent += lent
        } else if (p.gift) {
          // A returned gift: back to the shields that paid it (or to me – it was given).
          f.gift -= p.amount
        } else {
          // A product return of a purchase they financed: their money – the purchase it names (D91). As a repayment (D144,
          // reviews R2–R3): naming a later purchase it may hold money for after a bought one, their money waiting pays the
          // bought ones first – else a later payment of theirs would become my income though they have something to pay back
          // (W-H1b); otherwise it pays them itself (`waitingFirstFor`).
          const explicit = explicitOn(t.date)
          const { paid: back, reserved } = repay(st, p.amount, t, f, {
            explicit,
            named: false,
            waitingFirst: explicit && waitingFirstFor(t, id, st),
            purchase: (x) => purchases.get(x)?.find((y) => y.memberId === id),
            takeFuture: (txId, max) => reserveFuture(t, id, txId, max),
            creditOf: (txId) => byTx.get(txId)?.find((x) => x.memberId === id)
          })
          st.deposit += p.amount - back
          st.earmarked += reserved
          st.repaid += back
          f.repaid += back
          f.advance += p.amount - back
          touch(id, st)
        }
      }
    } else {
      // Each member's part (D81: one transfer may carry the money of several); a part without a member is income.
      const shares = incomeShares(t)
      for (const share of shares) {
        if (!share.memberId) continue
        const memberId = share.memberId
        const st = stateOf(memberId)
        const f = flow(memberId)
        const plan = planOf(t, { ...share, memberId }, shares, financersOfTx)
        // An explicit kind naming purchases repays only its own naming (D138): another member's opening balance or purchase
        // named in the same transfer is theirs.
        const own = plan.repays === 'named' ? explicitNamesOf(t, memberId, shares, financersOfTx) : null
        const names = own ? { id: t.id, date: t.date, covers: own.covers, coversOpening: own.opening || undefined, coversOpeningMembers: own.opening ? [memberId] : undefined } : t
        const owedBefore = st.owed
        const explicit = explicitOn(t.date)
        // D144 (P1, reviews R1–R3): a repayment of the explicit way naming a later purchase it may hold money for after a
        // bought one – their money waiting pays the bought ones first, so more of it is held for the later one. Else (bought
        // ones only, or the later one before them – as „Przypisz zwrot…” writes it) it pays them itself, as before.
        const waitingFirst = explicit && plan.repays === 'debt' && waitingFirstFor(t, memberId, st)
        // Before 1.3.0 an income said how much of it repays (`repaid`); the rest was income.
        const { paid: back, reserved } =
          plan.repays === 'none'
            ? { paid: 0, reserved: 0 }
            : repay(st, share.limit ?? share.amount, names, f, {
                explicit,
                named: plan.repays === 'named',
                waitingFirst,
                purchase: (x) => purchases.get(x)?.find((y) => y.memberId === memberId),
                takeFuture: (txId, max) => reserveFuture(t, memberId, txId, max),
                creditOf: (txId) => byTx.get(txId)?.find((x) => x.memberId === memberId)
              })
        // An explicit advance for the future that paid back nothing while they owed (AP-4): the inbox asks.
        if (share.inflowKind === 'advance' && owedBefore > 0 && back === 0 && reserved === 0) {
          const s: SkippedDebt = { txId: t.id, memberId, date: t.date, amount: share.amount, owed: owedBefore, open: 0, whole: false, repaidLater: false }
          skipped.push(s)
          const list = tracks.get(memberId) ?? tracks.set(memberId, []).get(memberId)!
          list.push({ s, repaidAt: st.repaid, minFree: Infinity })
        }
        const rest = share.amount - back
        // A future purchase named holds its part as their advance whatever the rest is (1.15.1).
        const advance = plan.rest === 'advance' ? rest : reserved
        st.repaid += back
        f.repaid += back
        f.advance += advance
        f.income += rest - advance
        st.deposit += advance
        st.earmarked += reserved
        touch(memberId, st)
      }
    }
    if (flows.size) byTx.set(t.id, [...flows.values()])
  }
  for (const t of txs) {
    if (!cleared && t.date >= clearAt!) {
      cleared = true
      states.clear()
      purchases.clear()
      clearSkipped()
    }
    if (!started && t.date >= from!) start()
    if (!isLate(t)) run(t)
  }
  // No operation since the start (yet): the balances are the openings – a start still to come leaves none.
  if (!started) {
    if (from && (until == null || from <= until)) start()
    else {
      states.clear()
      purchases.clear()
      clearSkipped()
    }
  }
  // What each advance that skipped the debt leaves owed still (review 2 of N2), the member's earlier ones first – repaid
  // by them, a later one would find that much less owed and less of their advance.
  for (const [memberId, list] of tracks) {
    const st = states.get(memberId)
    let before = 0
    for (const { s, repaidAt, minFree } of list) {
      const later = (st?.repaid ?? 0) - repaidAt
      s.repaidLater = later > 0
      s.open = Math.max(0, Math.min(s.amount, s.owed - before - later, minFree - before, (st?.owed ?? 0) - before))
      s.whole = s.open >= Math.min(s.amount, s.owed - before)
      before += s.open
    }
  }
  const members: MemberBalance[] = [...states].map(([memberId, st]) => ({
    memberId,
    owed: st.owed,
    deposit: st.deposit,
    open: st.queue.map((i) => ({ ...i })),
    // Only with a debt (D91): paid back without naming purchases, the purchases stay open – they owe nothing all the same.
    since: st.owed > 0 ? (st.queue[0]?.date ?? null) : null,
    unassigned: st.credit.map((c) => ({ ...c }))
  }))
  const since = members.map((m) => m.since).filter((d): d is string => d != null).sort()[0] ?? null
  const counted = started ? late : []
  const out: HouseholdLedger = {
    members,
    byTx,
    owed: members.reduce((a, m) => a + m.owed, 0),
    deposit: members.reduce((a, m) => a + m.deposit, 0),
    since,
    late: counted.map((t) => t.id),
    lateDeposit: counted.reduce((a, t) => a + depositMove(byTx.get(t.id)), 0),
    purchases,
    skipped
  }
  if (before) return out
  const forList = memo.get(transactions) ?? new Map<string, HouseholdLedger>()
  forList.set(key, out)
  memo.set(transactions, forList)
  return out
}

/** What of an income's money stays with the members (repaid, held as advances): the rest is income – it docks. */
export const heldOf = (flows: readonly MemberFlow[] | undefined): number => sum((flows ?? []).map((f) => f.repaid + f.advance))

/** The deposit's change of one operation (advances in, advances spent). */
export const depositMove = (flows: readonly MemberFlow[] | undefined): number => (flows ?? []).reduce((a, f) => a + f.advance - f.fromDeposit, 0)

/**
 * A member's balance in a few words – the debt and the advance at once (AF-16: an advance beside a debt, possible since
 * an explicit advance may skip it – D99 S4, was seen nowhere, so the deposit was not the sum at the persons).
 */
export function balanceText(b: Pick<MemberBalance, 'owed' | 'deposit'>, money: (grosze: number) => string): string {
  return [b.owed > 0 ? `ma oddać ${money(b.owed)} zł` : '', b.deposit > 0 ? `zaliczka ${money(b.deposit)} zł` : ''].filter(Boolean).join(' · ') || 'rozliczony'
}

/** A member's balance (a member without one = all zero). */
export function balanceOf(ledger: HouseholdLedger, memberId: string): MemberBalance {
  return ledger.members.find((m) => m.memberId === memberId) ?? { memberId, owed: 0, deposit: 0, open: [], since: null, unassigned: [] }
}

/** A member's name for the screens: from the settings, else the first member's „Dom”, else an unknown one. */
export function memberName(memberId: string | null | undefined, members: ReadonlyArray<Pick<HouseholdMember, 'id' | 'name'>> | undefined): string {
  const id = memberId ?? HOUSE_MEMBER_ID
  return members?.find((m) => m.id === id)?.name ?? (id === HOUSE_MEMBER_ID ? 'Dom' : 'domownik spoza listy')
}

/**
 * Who pays a purchase, as the lists and exports say it (D80, D83): its members – a gift marked – and „ja” first when a
 * part is mine too (a shared purchase); '' = mine alone.
 */
export function financersText(t: Transaction, members: ReadonlyArray<Pick<HouseholdMember, 'id' | 'name'>> | undefined): string {
  if (t.kind !== 'expense') return ''
  const parts = partsOf(t)
  const theirs = parts.filter((p) => p.refundable)
  if (!theirs.length) return ''
  const names = [...new Set(theirs.map((p) => `${memberName(financerOf(p), members)}${p.gift ? ' (prezent)' : ''}`))]
  return [...(parts.some((p) => !p.refundable && p.amount !== 0) ? ['ja'] : []), ...names].join(', ')
}

/** What household members financed in some operations, by member, the most first (D80: the reports show it apart). */
export function financedBy(transactions: readonly Transaction[]): Array<{ memberId: string; amount: number }> {
  const out = new Map<string, number>()
  for (const t of transactions) for (const [id, v] of financedOf(t)) out.set(id, (out.get(id) ?? 0) + v)
  return [...out]
    .filter(([, amount]) => amount !== 0)
    .map(([memberId, amount]) => ({ memberId, amount }))
    .sort((a, b) => b.amount - a.amount || a.memberId.localeCompare(b.memberId))
}

// ------------------------------------------------------------------ the surplus of a transfer for several (D102)

/*
 * The surplus of one transfer repaying several household members (1.19.0, D102): what is beyond what each of them owes
 * – said in the editor's „Nadwyżka” panel and the quick entry's „W tym za”, given to a person „as” their income or
 * advance, or to repay a loan given (D100). No change of the format (`tests/unit/surplus-baseline.test.ts`): a member's
 * part = a line repaying their debt + a line of their surplus with its purpose (`inflowKind`); the sender's surplus –
 * the rest of the amount, as `advance` says; a loan's part – a `loanId` line. A member „pytaj” not answered yet keeps
 * their surplus on the repaying line (counted as income until chosen – asked, as the sender's rest is). Debts first,
 * always (D102). Pure – the editor's, the quick entry's and the import's (one split for all three – step 1 of 1.19.0).
 */

/** What a person's surplus is: their income or their advance. */
export type SurplusAs = 'income' | 'advance'

export interface SurplusInput {
  amount: number
  payerId: string
  /** The sender's rest as `advance` says (`t.advance`). */
  payerAdvance: boolean
  splits: readonly Split[]
  /** What each owed before this inflow (the ledger before it – `useLedgerBefore`). */
  owed: (memberId: string) => number
  /** A member's surplus by their setting (D80 b): null – „pytaj”, not answered yet. */
  defaultAs: (memberId: string) => SurplusAs | null
}

/** One person of the panel: the sender first, then the members with a part, in the lines' order. */
export interface SurplusPerson {
  memberId: string
  payer: boolean
  /** What they owed before this inflow. */
  owed: number
  /** What the operation repays of it now (their repaying lines – the sender: the rest of the amount). */
  repaid: number
  /** Their share of the surplus. */
  amount: number
  /** null – not chosen (a member „pytaj”: counted as income until chosen), or `mixed`. */
  as: SurplusAs | null
  /**
   * Not one „jako”: a member's surplus lines of both kinds (income and advance); the sender – lines of their own in the
   * split besides the rest (the panel sets the rest only – their lines are changed in the list of parts).
   */
  mixed: boolean
}

export interface SurplusView {
  people: SurplusPerson[]
  /** The parts repaying loans given (D100) – a part of the surplus, apart from the people. */
  loans: number
  /** Beyond what is repaid now: the people's shares and the loans' parts. */
  surplus: number
  /**
   * To split among the people once every debt is repaid in full (D102 – debts first) and the loans' parts kept; below 0
   * – the amount does not cover all the debts.
   */
  free: number
  /** The sender's surplus in the rest of the amount (no line of theirs) – what a loan's line may take of it. */
  payerRest: number
}

const isLoanLine = (s: Split): boolean => !!s.loanId
const repaysLine = (s: Split): boolean => !s.inflowKind || s.inflowKind === 'repay'
const memberLines = (splits: readonly Split[], memberId: string): Split[] => splits.filter((s) => !isLoanLine(s) && s.memberId === memberId)

/** The members with a part of the inflow other than the sender, in the order of their first line. */
function othersOf(splits: readonly Split[], payerId: string): string[] {
  const out: string[] = []
  for (const s of splits) if (!isLoanLine(s) && s.memberId && s.memberId !== payerId && !out.includes(s.memberId)) out.push(s.memberId)
  return out
}

/** The surplus of an inflow as its lines say it; null – no member's part besides the sender's (nothing to split). */
export function surplusView(input: SurplusInput): SurplusView | null {
  const { amount, payerId, splits, owed, defaultAs } = input
  const others = othersOf(splits, payerId)
  if (!others.length || amount <= 0) return null
  const mine = sum(splits.filter((s) => !isLoanLine(s) && !s.memberId).map((s) => s.amount))
  const loans = sum(splits.filter(isLoanLine).map((s) => s.amount))
  const rest = Math.max(0, amount - sum(splits.map((s) => s.amount)))
  // The sender: the rest of the amount (with any line of their own) repays what they owe, the rest as `advance` says.
  const payerLines = memberLines(splits, payerId)
  const payerOwed = Math.max(0, owed(payerId))
  const payerPool = rest + sum(payerLines.filter(repaysLine).map((s) => s.amount))
  const payerRepaid = Math.min(payerOwed, payerPool)
  const payerAs: SurplusAs | null = input.payerAdvance ? 'advance' : defaultAs(payerId) === null ? null : 'income'
  const payerExplicit = sum(payerLines.filter((s) => !repaysLine(s)).map((s) => s.amount))
  const people: SurplusPerson[] = [
    { memberId: payerId, payer: true, owed: payerOwed, repaid: payerRepaid, amount: payerPool - payerRepaid + payerExplicit, as: payerAs, mixed: payerLines.length > 0 }
  ]
  for (const id of others) {
    const lines = memberLines(splits, id)
    const o = Math.max(0, owed(id))
    const toRepay = sum(lines.filter(repaysLine).map((s) => s.amount))
    const repaid = Math.min(o, toRepay)
    const explicit = lines.filter((s) => !repaysLine(s))
    const beyond = toRepay - repaid
    const kinds = new Set([...explicit.map((s) => s.inflowKind), ...(beyond > 0 ? [lines.find(repaysLine)?.advance ? 'advance' : 'income'] : [])])
    const mixed = kinds.size > 1
    const kind = explicit[0]?.inflowKind
    // An explicit line says it; else the repaying line's rest (`advance`) – its income counts as chosen only for a
    // member not „pytaj” (D80 b: asked, not answered beforehand); with no surplus on the lines yet, their setting.
    const as: SurplusAs | null = mixed
      ? null
      : kind === 'income' || kind === 'advance'
        ? kind
        : lines.find(repaysLine)?.advance
          ? 'advance'
          : beyond > 0
            ? defaultAs(id) === null
              ? null
              : 'income'
            : defaultAs(id)
    people.push({ memberId: id, payer: false, owed: o, repaid, amount: beyond + sum(explicit.map((s) => s.amount)), as, mixed })
  }
  // What the members' shares may take: the amount less mine, the loans', the sender's own lines, every member's debt in
  // full and what the rest of the amount must still repay of the sender's.
  const othersOwed = sum(people.filter((p) => !p.payer).map((p) => p.owed))
  const payerRepayLines = sum(payerLines.filter(repaysLine).map((s) => s.amount))
  const free = amount - mine - loans - sum(payerLines.map((s) => s.amount)) - othersOwed - Math.max(0, payerOwed - payerRepayLines)
  return { people, loans, surplus: sum(people.map((p) => p.amount)) + loans, free, payerRest: Math.max(0, Math.min(rest, payerPool - payerRepaid)) }
}

/** A member's share as the panel sets it (the sender's is the rest – never set). */
export interface SurplusShare {
  amount: number
  as: SurplusAs | null
}

/** The shares as they are now (`surplusView`), each member's – the starting point of a change. */
export const sharesOf = (view: SurplusView): Map<string, SurplusShare> => new Map(view.people.filter((p) => !p.payer).map((p) => [p.memberId, { amount: p.amount, as: p.as }]))

/** „Po równo”: the free surplus in equal parts, the grosze left over – the sender's (the last part, T3). */
export function evenShares(view: SurplusView): Map<string, SurplusShare> {
  const parts = splitEvenly(Math.max(0, view.free), view.people.length)
  return new Map(view.people.filter((p) => !p.payer).map((p, i) => [p.memberId, { amount: parts[i] ?? 0, as: p.as }]))
}

/**
 * „Proporcjonalnie do długów”: the free surplus by what each owed (the sender too), each member's part rounded down –
 * the grosze left the sender's; null – nobody owed.
 */
export function debtShares(view: SurplusView): Map<string, SurplusShare> | null {
  const total = sum(view.people.map((p) => p.owed))
  if (total <= 0) return null
  const free = Math.max(0, view.free)
  return new Map(view.people.filter((p) => !p.payer).map((p) => [p.memberId, { amount: Math.floor((free * p.owed) / total), as: p.as }]))
}

/** The most a member's share may be: the free surplus less the other members' shares (the sender keeps the rest). */
export function shareMax(view: SurplusView, shares: ReadonlyMap<string, SurplusShare>, memberId: string): number {
  let others = 0
  for (const [id, s] of shares) if (id !== memberId) others += s.amount
  return Math.max(0, view.free - others)
}

/**
 * The shares changed (`changed` – only these members' lines are rewritten) fitted into the free surplus with the other
 * members' shares as they are: each cut to what is left, in the people's order. `cut` – who was cut, from how much to
 * how much (said by the panel – AP-15); `raised` – the members whose part is lifted to their whole debt (D102 – debts
 * first: the sender's rest pays for it). The amount not covering every debt – nothing fitted, nothing raised.
 */
export function fitShares(view: SurplusView, changed: ReadonlyMap<string, SurplusShare>): { shares: Map<string, SurplusShare>; cut: Array<{ memberId: string; from: number; to: number }>; raised: string[] } {
  const shares = new Map(changed)
  const cut: Array<{ memberId: string; from: number; to: number }> = []
  if (view.free < 0) return { shares, cut, raised: [] }
  let left = view.free
  for (const p of view.people) if (!p.payer && !changed.has(p.memberId)) left -= p.amount
  for (const p of view.people) {
    const s = shares.get(p.memberId)
    if (p.payer || !s) continue
    const to = Math.max(0, Math.min(s.amount, left))
    if (to < s.amount) cut.push({ memberId: p.memberId, from: s.amount, to })
    shares.set(p.memberId, { ...s, amount: to })
    left -= to
  }
  const raised = view.people.filter((p) => !p.payer && shares.has(p.memberId) && p.repaid < p.owed).map((p) => p.memberId)
  return { shares, cut, raised }
}

/** A line without the keys left `undefined` (the record keeps no `inflowKind: undefined`). */
function cleanLine(s: Split): Split {
  const out: Record<string, unknown> = { ...s }
  for (const k of ['inflowKind', 'loanId']) if (out[k] === undefined) delete out[k]
  return out as Split
}

/**
 * The lines with the shares of the members in `shares` set (debts first – D102; fit them first – `fitShares`): each such
 * member's lines become one repaying all they owed (it keeps its id, note and `advance`) and one of their surplus with
 * its purpose; a member „pytaj” not answered – the surplus stays on the repaying line, counted as income until chosen.
 * A zero line goes, unless it is the member's only one (they stay in the split); a member owing nothing keeps the id of
 * their line on their surplus's (T519 – history, links). The other members' lines, the sender's, mine and the loans'
 * stay as they are, in their places. The amount not covering every debt – what the lines repay stays (a change of
 * „jako” only).
 */
export function writeSurplus(input: SurplusInput, shares: ReadonlyMap<string, SurplusShare>): Split[] {
  const { splits, payerId, owed } = input
  // The amount not covering every debt: a change of „jako” only – what the lines repay stays (never taken silently from
  // the sender's rest).
  const covered = (surplusView(input)?.free ?? 0) >= 0
  const out: Split[] = []
  const done = new Set<string>()
  for (const s of splits) {
    const id = s.memberId
    if (isLoanLine(s) || !id || id === payerId) {
      out.push(s)
      continue
    }
    if (done.has(id)) continue
    done.add(id)
    const lines = memberLines(splits, id)
    const share = shares.get(id)
    if (!share) {
      out.push(...lines)
      continue
    }
    const asked = share.as === null
    const repayBase = lines.find(repaysLine)
    const extraBase = lines.find((x) => !repaysLine(x))
    const repayLine: Split = {
      ...(repayBase ?? extraBase ?? s),
      // A line turned from the surplus into the repayment keeps its id only when no surplus line takes it.
      id: repayBase?.id ?? (asked || share.amount <= 0 ? (extraBase ?? s).id : newId()),
      memberId: id,
      amount: (covered ? Math.max(0, owed(id)) : Math.min(Math.max(0, owed(id)), sum(lines.filter(repaysLine).map((x) => x.amount)))) + (asked ? share.amount : 0),
      inflowKind: undefined,
      advance: false,
      loanId: undefined
    }
    const extra: Split | null =
      !asked && share.amount > 0
        ? {
            ...(extraBase ?? (repayLine.amount <= 0 ? repayLine : { id: newId(), categoryId: null, refundable: false, note: '' })),
            // Its own line's id; else the repaying line's (and its note), when that one goes (nothing owed – T519).
            id: extraBase && extraBase.id !== repayLine.id ? extraBase.id : repayLine.amount <= 0 ? repayLine.id : newId(),
            memberId: id,
            amount: share.amount,
            inflowKind: share.as ?? undefined,
            advance: share.as === 'advance',
            loanId: undefined
          }
        : null
    if (repayLine.amount > 0 || !extra) out.push(repayLine)
    if (extra) out.push(extra)
  }
  return out.map(cleanLine)
}

/**
 * A person's surplus given to repay a loan given (D100, „jako: spłata pożyczki”): up to what the loan has open; what is
 * beyond it stays the person's. A member's share gets smaller (`writeSurplus` – their lines only, T520: the other
 * members' lines stay as they are, no debt of theirs lifted silently), the sender's – the rest – by itself. `moved` –
 * how much went to the loan (0 – nothing given, the lines as they were).
 */
export function loanPart(input: SurplusInput, view: SurplusView, memberId: string, loan: { id: string; open: number }): { splits: Split[]; moved: number } {
  const person = view.people.find((p) => p.memberId === memberId)
  const moved = person ? Math.max(0, Math.min(person.payer ? view.payerRest : person.amount, loan.open)) : 0
  if (!person || moved <= 0) return { splits: [...input.splits], moved: 0 }
  const line: Split = { id: newId(), amount: moved, categoryId: null, refundable: false, memberId: null, advance: false, loanId: loan.id, note: '' }
  if (person.payer) return { splits: [...input.splits, line], moved }
  return { splits: [...writeSurplus(input, new Map([[memberId, { amount: person.amount - moved, as: person.as }]])), line], moved }
}

/** One line of a member's part (`memberPartLines`): repaying (no `inflowKind`) or their surplus with its purpose. */
export interface MemberPartLine {
  amount: number
  advance: boolean
  inflowKind?: SurplusAs
}

/**
 * A member's part of someone's transfer as lines (D81, D102 – debts first; the quick entry's „W tym za”): what they owe
 * repaid by a line of its own, what is beyond it their surplus – a line with its purpose (`as`); not chosen (a member
 * „pytaj”, null) – left on the repaying line, counted as income until chosen (the quick entry asks before saving). A
 * part not over the debt – one repaying line (a part of the debt repays that part only – no debt lifted); nothing
 * owed – the surplus line alone. Nothing for a part of 0.
 */
export function memberPartLines(amount: number, owed: number, as: SurplusAs | null): MemberPartLine[] {
  if (amount <= 0) return []
  const repaid = Math.min(amount, Math.max(0, owed))
  const beyond = amount - repaid
  if (beyond <= 0 || as === null) return [{ amount, advance: false }]
  return [...(repaid > 0 ? [{ amount: repaid, advance: false }] : []), { amount: beyond, advance: as === 'advance', inflowKind: as }]
}
