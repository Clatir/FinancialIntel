/**
 * Loans and receivables (E6, D72; spec: „Pożyczka udzielona to należność, a jej spłata nie jest przychodem. Własna rata
 * to kontener w ładowni.”):
 * - a loan given: the money leaves the shields, each installment of its schedule comes back to them; one not paid
 *   3 days after its date is overdue (a reminder);
 * - a loan taken: the money comes into the shields, its installments are a container of the cargo hold for the time of
 *   the repayment, and the range counts the shields less the debt still to pay;
 * - what a household member owes (the purchases they finance – `calc/household.ts`, D80) is recalled 30 days after
 *   their oldest purchase still owed.
 * - a loan given is repaid by its operations of kind 'loan' and by the parts of any inflow naming it (D100, T355 –
 *   `Split.loanId`, whoever sent it): both read here (`forEachLoanOperation`), each with who paid (`payments`, T356).
 */
import type { HouseholdMember } from '../schema/budget'
import type { Container, Loan, Transaction } from '../schema/records'
import { addMonths, daysBetween, daysInMonth, warsawNow } from './dates'
import { incomeShares, memberName, memberOf, nameIn } from './household'
import { containerPaymentsOf, splitEvenly, sum } from './operations'

/** An installment unpaid this many days after its date is overdue (D72). */
export const OVERDUE_DAYS = 3
/** What a household member owes is recalled when their oldest purchase still owed is older than this (D72, D80). */
export const HOUSE_DAYS = 30

export interface LoanState {
  loan: Loan
  /** Given: lent; taken: to pay back (the schedule's sum, else the amount). */
  total: number
  /** Given: repaid by the borrower; taken: the installments paid. */
  paid: number
  /** total − paid (0 once closed – from the Warsaw day of `closedAt`, as the net worth counts it: T293). */
  open: number
  /**
   * The installments not covered by the payments 3 days after their date: the earliest (`date`, `days` late), the
   * latest (`last` – a new one makes a new reminder) and their sum.
   */
  overdue: { date: string; last: string; amount: number; days: number } | null
  /** The earliest installment not covered by the payments yet. */
  next: { date: string; amount: number } | null
  /** Installments not covered yet, in order (what is left of each). */
  left: Array<{ date: string; amount: number }>
  /** A given loan's repayments, oldest first, each with who sent it (D100, T356); a taken loan – none. */
  payments: LoanPayment[]
  /**
   * Its payments written ahead (dated after today – a taken loan's installments, a given one's repayments), by day: they
   * pay only from their day (T398's rule, for a loan) – `paid`, `open` and `left` count up to today, as the engine. The
   * Radar covers `left` with the ones of its window (przegląd poprawności PLN-1): the balances ahead count each such
   * operation on its day, once. Closed – none.
   */
  ahead: Array<{ date: string; amount: number }>
  /**
   * A loan given's money lent written ahead (dated after today), by day: the Radar's line of the shields takes it on its
   * day, as the engine will (przegląd R2 grupy 2). A taken loan, closed – none.
   */
  lentAhead: Array<{ date: string; amount: number }>
  /** The day of its first own operation up to today (its money, a payment, a part of an inflow); null – none yet. */
  first: string | null
  /**
   * It counts today – a debt, a receivable, installments ahead (D72): from its record's day, or from its first own
   * operation when that came earlier (money paid out before the record's day – przegląd R2 grupy 2). `loanCounts` for
   * another day.
   */
  counts: boolean
}

/** A loan counts on `day` (`LoanState.counts` on another day): from its record's day or its first own operation, the earlier. */
export const loanCounts = (s: Pick<LoanState, 'loan' | 'first'>, day: string): boolean => s.loan.date <= day || (s.first != null && s.first <= day)

/** One repayment of a loan given (D100): its operation – whole, or a part of an inflow – and who sent it. */
export interface LoanPayment {
  txId: string
  date: string
  amount: number
  /** The household member whose inflow it was (an income's `memberId`), else null. */
  memberId: string | null
  /** The operation's counterparty: the sender as the bank (or the user) wrote it. */
  counterparty: string
  /** A part of an inflow (`Split.loanId`), not a whole operation of the loan. */
  part: boolean
}

interface Flows {
  out: number
  in: number
  payments: LoanPayment[]
  /** The payments dated after the day (`LoanState.ahead`), a loan given's money lent after it (`LoanState.lentAhead`). */
  ahead: Array<{ date: string; amount: number }>
  lentAhead: Array<{ date: string; amount: number }>
  /** Its first operation up to the day (`LoanState.first`). */
  first: string | null
}

const NO_PARTS: ReadonlyArray<{ loanId: string; amount: number }> = []

/**
 * The parts of an inflow repaying loans (D100, T355 – `Split.loanId`): as `incomeShares` cuts them at its money, in the
 * lines' order. Whose the rest is – the household's (`calc/household.ts`).
 */
export function loanParts(t: Pick<Transaction, 'kind' | 'amount' | 'memberId' | 'repaid' | 'advance' | 'inflowKind' | 'splits'>): ReadonlyArray<{ loanId: string; amount: number }> {
  if (t.kind !== 'income' || t.amount <= 0 || !t.splits.some((s) => s.loanId)) return NO_PARTS
  return incomeShares(t).flatMap((s) => (s.loanId ? [{ loanId: s.loanId, amount: s.amount }] : []))
}

/** The loans an operation pays into – a loan's own operation, the parts of an inflow (D100): for the filters. */
export const loanIdsOf = (t: Pick<Transaction, 'kind' | 'amount' | 'memberId' | 'repaid' | 'advance' | 'inflowKind' | 'splits' | 'loanId'>): string[] => [
  ...(t.loanId ? [t.loanId] : []),
  ...loanParts(t).map((x) => x.loanId)
]

/**
 * The money of the loans' operations, by loan, in one pass over the operations (W27): out of the budget (< 0) and into
 * it (> 0) – the loan's own operations, the payments of its container (an installment of a taken loan is the cargo's)
 * and the parts of inflows repaying a given one (D100); a given loan's money in with who sent it.
 */
function flowsByLoan(loans: readonly Loan[], transactions: readonly Transaction[], containers: readonly Container[], today: string): Map<string, Flows> {
  const flows = new Map<string, Flows>()
  for (const l of loans) flows.set(l.id, { out: 0, in: 0, payments: [], ahead: [], lentAhead: [], first: null })
  const given = new Set(loans.filter((l) => l.direction === 'given').map((l) => l.id))
  eachLoanOperation(loans, transactions, containers, (id, t, amount) => {
    const f = flows.get(id)!
    if (t.date > today) {
      // Written ahead: a payment from its day only (T398's rule, for a loan) – apart, for the Radar (PLN-1).
      const pays = given.has(id) ? amount : -amount
      if (pays > 0) f.ahead.push({ date: t.date, amount: pays })
      else if (pays < 0 && given.has(id)) f.lentAhead.push({ date: t.date, amount: -pays })
      return
    }
    if (amount && (f.first == null || t.date < f.first)) f.first = t.date
    if (amount < 0) f.out += -amount
    else if (amount > 0) {
      f.in += amount
      if (given.has(id)) f.payments.push({ txId: t.id, date: t.date, amount, memberId: t.kind === 'income' ? t.memberId : null, counterparty: t.counterparty, part: t.kind === 'income' })
    }
  })
  return flows
}

/**
 * Each operation of the loans up to `today` with its loan and its money (signed): the loan's own operations, its
 * container's payments (an installment of a taken loan is the cargo's – money out, by the cargo's one rule
 * `containerPaymentsOf`: the lines of a split expense with the container, T650) and the parts of inflows repaying a given
 * one (D100, `loanParts` – each part apart) – the one reading of them, for the loans' states and the net worth (F24).
 */
export function forEachLoanOperation(
  loans: readonly Loan[],
  transactions: readonly Transaction[],
  containers: readonly Container[],
  today: string,
  each: (loanId: string, t: Transaction, amount: number) => void
): void {
  eachLoanOperation(loans, transactions, containers, (id, t, amount) => {
    if (t.date <= today) each(id, t, amount)
  })
}

/** The same reading of the loans' operations whatever their day – the ones written ahead too (`LoanState.ahead`). */
function eachLoanOperation(loans: readonly Loan[], transactions: readonly Transaction[], containers: readonly Container[], each: (loanId: string, t: Transaction, amount: number) => void): void {
  const known = new Set(loans.map((l) => l.id))
  const given = new Set(loans.filter((l) => l.direction === 'given').map((l) => l.id))
  const loanOfContainer = new Map<string, string>()
  for (const c of containers) if (c.loanId != null && known.has(c.loanId)) loanOfContainer.set(c.id, c.loanId)
  const ofLoan = (containerId: string | null | undefined): boolean => containerId != null && loanOfContainer.has(containerId)
  for (const t of transactions) {
    if (t.kind === 'loan') {
      if (t.loanId != null && known.has(t.loanId)) each(t.loanId, t, t.amount)
    } else if (t.kind === 'expense' && (ofLoan(t.containerId) || t.splits.some((s) => ofLoan(s.containerId)))) {
      // An installment paid from the loan's container (E2-2): what Ładownia counts as its payment – the lines with it (a
      // line's own container, else the operation's) as one payment, money out; a line with another container is that
      // one's, never the loan's. A refund of the container's own (money in) pays nothing – a taken loan never counted it.
      for (const [containerId, paid] of containerPaymentsOf(t)) {
        const id = loanOfContainer.get(containerId)
        if (id != null) each(id, t, -paid)
      }
    }
    // A part of an inflow (D100): of a given loan only – of another one the engine docks it as income (as an older version).
    for (const x of loanParts(t)) if (given.has(x.loanId)) each(x.loanId, t, x.amount)
  }
}

/** One repayment of a loan given (T70, T355 – whole or a part of an inflow): its money and what of it repays the debt. */
export interface LoanBack {
  loanId: string
  amount: number
  /** Back to the shields (up to what is owed); the rest of `amount` – interest – is income. */
  back: number
}

/**
 * What of each repayment of a loan given repays its debt (T70, T355; review 2 of N2): over the whole history up to `today`
 * in the engine's order (`sorted`), each up to the loan's amount less what was repaid before it – before the budget's start
 * and inside an account's opening balance too (repaid, though not in the run); the rest – interest – is income: the engine
 * docks it, the income statistics count it (AF-5). By operation, its repayments in `loanParts`' order (whole – one); a
 * loan unknown or taken – none (its part is income, its own operations move the shields only).
 */
export function loanBacksOf(loans: readonly Loan[], sorted: readonly Transaction[], today: string): Map<string, LoanBack[]> {
  const out = new Map<string, LoanBack[]>()
  const byId = new Map(loans.map((l) => [l.id, l]))
  if (![...byId.values()].some((l) => l.direction === 'given')) return out
  const repaid = new Map<string, number>()
  const add = (t: Transaction, loanId: string, amount: number) => {
    const loan = byId.get(loanId)
    if (loan?.direction !== 'given' || amount <= 0) return
    const before = repaid.get(loanId) ?? 0
    const back = Math.min(amount, Math.max(0, loan.amount - before))
    repaid.set(loanId, before + back)
    const list = out.get(t.id) ?? out.set(t.id, []).get(t.id)!
    list.push({ loanId, amount, back })
  }
  for (const t of sorted) {
    if (t.date > today) continue
    if (t.kind === 'loan') {
      if (t.loanId) add(t, t.loanId, t.amount)
    } else for (const x of loanParts(t)) add(t, x.loanId, x.amount)
  }
  return out
}

export function loanState(loan: Loan, transactions: readonly Transaction[], containers: readonly Container[], today: string): LoanState {
  return stateOf(loan, flowsByLoan([loan], transactions, containers, today).get(loan.id)!, today)
}

function stateOf(loan: Loan, flows: Flows, today: string): LoanState {
  const schedule = [...loan.schedule].sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id))
  const total = loan.direction === 'taken' && schedule.length ? sum(schedule.map((s) => s.amount)) : loan.amount
  const paid = loan.direction === 'given' ? flows.in : flows.out
  // Closed from the day it was closed (T293, as the net worth): on a day before it – the range of a month's end (T388),
  // the engine at a past day – it was open, its debt as that day's (przegląd poprawności WAR-1, KRE-2).
  const closed = loan.closedAt != null && warsawNow(loan.closedAt).date <= today
  const open = closed ? 0 : Math.max(0, total - paid)
  // The payments cover the installments in their order.
  let cover = closed ? Infinity : paid
  const left: LoanState['left'] = []
  for (const s of schedule) {
    const take = Math.min(cover, s.amount)
    cover -= take
    if (s.amount - take > 0) left.push({ date: s.date, amount: s.amount - take })
  }
  const due = left.filter((s) => daysBetween(s.date, today) >= OVERDUE_DAYS)
  const overdue = due.length ? { date: due[0]!.date, last: due.at(-1)!.date, amount: sum(due.map((s) => s.amount)), days: daysBetween(due[0]!.date, today) } : null
  const payments = [...flows.payments].sort((a, b) => a.date.localeCompare(b.date) || a.txId.localeCompare(b.txId))
  const byDay = (list: ReadonlyArray<{ date: string; amount: number }>) => (closed ? [] : [...list].sort((a, b) => a.date.localeCompare(b.date) || a.amount - b.amount))
  const first = flows.first
  return { loan, total, paid, open, overdue, next: left[0] ?? null, left, payments, ahead: byDay(flows.ahead), lentAhead: byDay(flows.lentAhead), first, counts: loanCounts({ loan, first }, today) }
}

/** A payer of a loan given (D100, T356): their name, what they paid together, whether they are the borrower. */
export interface LoanPayer {
  name: string
  amount: number
  /**
   * The loan's own person: all the words of the loan's counterparty (its name when it has none) in the sender's name, as
   * `loanFor` reads it; a repayment naming nobody (the Radar's own „Spłata” copies the loan's counterparty – none when it
   * has none); a loan without its person's name – its own repayments too (review 2: nobody to tell them apart from).
   */
  borrower: boolean
}

/**
 * Who paid a loan given (D100, T356 – the Radar's row „kto zapłacił”): each payer once, in the order they first paid,
 * with their sum – a household member by their name (their inflow, or their name in the bank), anyone else by the name
 * the operation has (the borrower's repayment naming nobody – by the loan's counterparty, else „pożyczkobiorca”).
 */
export function loanPayers(s: Pick<LoanState, 'loan' | 'payments'>, members: ReadonlyArray<Pick<HouseholdMember, 'id' | 'name' | 'bankNames'>> = []): LoanPayer[] {
  const person = s.loan.counterparty.trim()
  const borrower = (p: LoanPayment): boolean =>
    (!p.memberId && !p.counterparty.trim()) || nameIn(person || s.loan.name, p.counterparty) || (!person && !p.part)
  const out = new Map<string, LoanPayer>()
  for (const p of s.payments) {
    const member = p.memberId ? null : memberOf(p.counterparty, members)
    const name = p.memberId ? memberName(p.memberId, members) : (member?.name ?? (p.counterparty.trim() || person || 'pożyczkobiorca'))
    const key = p.memberId ? `m:${p.memberId}` : member ? `m:${member.id}` : `n:${name.toLowerCase()}`
    const prev = out.get(key)
    if (prev) prev.amount += p.amount
    else out.set(key, { name, amount: p.amount, borrower: borrower(p) })
  }
  return [...out.values()]
}

export function loanStates(loans: readonly Loan[], transactions: readonly Transaction[], containers: readonly Container[], today: string): LoanState[] {
  if (!loans.length) return []
  const flows = flowsByLoan(loans, transactions, containers, today)
  return loans.map((l) => stateOf(l, flows.get(l.id)!, today))
}

/** A loan given an inflow's part may repay (D100): its name and what is still open (the engine's state). */
export interface LoanChoice {
  id: string
  name: string
  /** Open now (closed – 0). */
  open: number
  /** Closed already: offered only because something names it (it stays as it was). */
  closed: boolean
  /** Open without one operation's repayment of it – what it owed for that operation (the editor of a saved one). */
  openWithout: (txId: string) => number
}

/**
 * The loans given an inflow's part may repay (D100, T359 – the quick entry, the editor, the import): the open ones of
 * the Radar, oldest first, and the ones named already (`keep` – a closed one stays as it was).
 */
export function loanChoices(
  loans: readonly Pick<Loan, 'id' | 'name' | 'direction' | 'date' | 'closedAt'>[],
  states: readonly Pick<LoanState, 'loan' | 'open' | 'total' | 'paid' | 'payments'>[] | null | undefined,
  keep: readonly string[] = []
): LoanChoice[] {
  const byId = new Map((states ?? []).map((s) => [s.loan.id, s]))
  return loans
    .filter((l) => l.direction === 'given' && (!l.closedAt || keep.includes(l.id)))
    .sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id))
    .map((l) => {
      const s = byId.get(l.id)
      const closed = l.closedAt != null
      return {
        id: l.id,
        name: l.name,
        open: s?.open ?? 0,
        closed,
        openWithout: (txId: string) => (closed || !s ? 0 : Math.max(0, s.total - s.paid + sum(s.payments.filter((p) => p.txId === txId).map((p) => p.amount))))
      }
    })
}

/** The debt of the taken loans still to pay (the range counts the shields less it – D72). */
export function debtOf(states: readonly LoanState[]): number {
  return sum(states.filter((s) => s.loan.direction === 'taken').map((s) => s.open))
}

/** A schedule of `count` monthly installments of `total` from `first` (the day kept, the month's last day at most). */
export function monthlySchedule(total: number, count: number, first: string, makeId: () => string): Loan['schedule'] {
  const amounts = splitEvenly(total, Math.max(1, count))
  const day = Number(first.slice(8, 10))
  return amounts.map((amount, i) => {
    const month = addMonths(first.slice(0, 7), i)
    return { id: makeId(), date: `${month}-${String(Math.min(day, daysInMonth(month))).padStart(2, '0')}`, amount }
  })
}

/**
 * A taken loan's installments as its container's amounts (AP-11, AF-51 – amends T72): each month the schedule's – its
 * `amount` the last month's, the months before as its amount history (`past`, F9 – `amountIn`), so the cargo and the
 * month's plan count 33,33 / 33,33 / 33,34 zł of 100 zł in 3, the rest in the last as the schedule has it.
 */
export function installmentAmounts(installments: ReadonlyArray<{ date: string; amount: number }>): Pick<Container, 'amount' | 'past'> {
  const byMonth = new Map<string, number>()
  for (const s of [...installments].sort((a, b) => a.date.localeCompare(b.date))) byMonth.set(s.date.slice(0, 7), (byMonth.get(s.date.slice(0, 7)) ?? 0) + s.amount)
  const months = [...byMonth]
  const past: Container['past'] = []
  for (const [i, [month, amount]] of months.entries()) if (i < months.length - 1 && months[i + 1]![1] !== amount) past.push({ until: month, amount })
  return { amount: months.at(-1)?.[1] ?? 0, past }
}
