/**
 * A fixed fee's payment typed by hand and the bank's one of the same due, whatever days apart (T994): „Zapłacone” writes
 * it with the day it was pressed on, while the bank may have taken the money weeks before – beyond the import's ±3 days
 * both stayed and the fee counted twice, said nowhere. The import joins such a row (`planImport`), the duplicates panel
 * finds the pairs already in the budget (`findDuplicates`). Which due a payment pays is the hold's one rule (`feeDuesOf`,
 * T393): the typed one beside the payments there without the bank's; the bank's beside them without the typed ones it may
 * be. Pure.
 */
import { byPaymentDay, EARLY_DAYS, feeDayOf, feeDuesOf, paymentsIndex, type FeeDue, type Linked } from '../calc/cargoStatus'
import { addDays, addMonths, daysBetween, monthOf, warsawNow } from '../calc/dates'
import { amountIn, cyclePosition } from '../calc/fleet'
import { containerPaymentsOf } from '../calc/operations'
import { plDate } from '../format'
import type { Container, Transaction } from '../schema/records'
import { brandOf } from './brands'
import { tellsWho } from './classify'
import { counterpartyKey } from './names'
// The plan reads the pairs from here and this module the names' measure from it – a cycle of functions only.
import { counterpartySimilarity, joinable, MATCH_DAYS } from './reconcile'

/**
 * Why a pair is only asked about, never joined by itself: more payments of the amount in the due, an entry written when
 * the bank's payment was in the budget already, maybe another due of the fee (one more is unpaid – one of the two may pay
 * it), the entry on another account than the bank's, another amount (a bill of a varying one), a name of the bank's that
 * does not tell the fee. The likeliest first.
 */
const DOUBTS = ['two', 'late', 'due', 'account', 'amount', 'name'] as const
export type FeeDoubt = (typeof DOUBTS)[number]

/** The fee and the due the bank's payment is of ('' – none known); `doubt` null – surely one payment, of one due. */
export interface FeeMatch {
  name: string
  due: string
  doubt: FeeDoubt | null
}

/** What a pair is, for the screens: the fee and its due. */
export const feeMatchText = (m: FeeMatch): string => `stała opłata „${m.name}”${m.due ? `, termin ${plDate(m.due)}` : ''}`

/** Why it is only asked about (the amounts – the screen's own: they may be hidden). */
export const FEE_DOUBT_TEXT: Readonly<Record<FeeDoubt, string>> = {
  two: 'kilka płatności tej kwoty w tym terminie',
  late: 'wpis dodany już po imporcie',
  due: 'wpis może być za inny termin',
  account: 'wpis na innym koncie',
  amount: 'inna kwota',
  name: 'inna nazwa'
}

/** The budget's fixed fees: the containers and the budget's first day (`FleetState.start` – the dues followed from it). */
export interface Fees {
  containers: readonly Container[]
  start: string | null
}

/** The bank's side of a pair: a row of the file, or an operation of the bank in the budget (`containerId` – linked to its fee). */
export interface BankPayment {
  id: string
  date: string
  /** Grosze, negative – money out. */
  amount: number
  accountId: string
  /** The payee as a fee's is compared (`classifyRow`): the counterparty, else the title. */
  name: string
  containerId?: string | null
}

export interface FeePair {
  tx: Transaction
  bank: BankPayment
  fee: FeeMatch
}

/** The fee a hand-typed operation pays with all its money, waiting for the bank's row; null – none. */
export function feeTyped(t: Transaction): string | null {
  if (!joinable(t) || t.kind !== 'expense' || t.amount >= 0) return null
  const paid = [...containerPaymentsOf(t)]
  return paid.length === 1 && paid[0]![1] === -t.amount ? paid[0]![0] : null
}

/** Another amount of one bill: the smaller at least a third of the other – a top-up of 50 zł beside a rent is no copy of it. */
const oneBill = (a: number, b: number): boolean => Math.min(Math.abs(a), Math.abs(b)) * 3 >= Math.max(Math.abs(a), Math.abs(b))

/** Payments counted to two dues may still be one („due”) this many days apart at most: fewer than between two dues (5.02 and 5.03). */
const NEAR_DAYS = 27

/** A due and the day its window ends: the next one's begins (`from`). */
type Due = FeeDue & { to: string }

interface Candidate extends FeePair {
  days: number
  oneDue: boolean
}

export interface FeePairsInput {
  fees: Fees
  /** The budget's operations: the payments of each fee (`paymentsIndex`). */
  transactions: readonly Transaction[]
  /** The typed payments without the bank's row (`feeTyped`). */
  typed: readonly Transaction[]
  /** The bank's payments not taken yet: the ones linked to a fee are in `transactions` too, the others are read by their name. */
  bank: readonly BankPayment[]
  /** The pairs joined already (with a row of the file, with a copy in the budget). */
  joined?: ReadonlyArray<Pick<FeePair, 'tx' | 'bank'>>
  /** Was a payment in the budget when the typed one was written? None given – all the budget's were, a file's rows not. */
  known?: (paymentId: string, typed: Transaction) => boolean
  /** May the bank's payment of a name that tells no fee be this one's (nothing else recognized in it)? None – such ones are left out. */
  unnamed?: (b: BankPayment, c: Container) => boolean
  /** A pair the user said is none. */
  dismissed?: (typed: Transaction, b: BankPayment) => boolean
}

/** A fee with entries waiting for the bank's payment. */
interface Waiting {
  c: Container
  /** Its payments in the budget – an entry joined already as the bank's it is joined with. */
  linked: readonly Linked[]
  typed: readonly Transaction[]
  joined: readonly Transaction[]
  /** The due each entry was counted to when it was written, the ones joined already too. */
  dueOf: Map<string, Due | null>
  /** The bank's payments that may be theirs: telling the fee – and the ones of its amount only. */
  told: BankPayment[]
  others: BankPayment[]
}

/**
 * The pairs of the typed payments and the bank's (each side once): of one fee, in one due. Surely one payment (`doubt`
 * null) – the same amount on the same account, the bank's name telling the fee, and no other payment of it in the due on
 * either side; every other pair is only a possible duplicate (`DOUBTS`).
 */
export function feePairs(o: FeePairsInput): FeePair[] {
  if (!o.bank.length) return []
  const typedOf = new Map<string, Transaction[]>()
  for (const t of o.typed) {
    const id = feeTyped(t)
    if (!id) continue
    const list = typedOf.get(id)
    if (list) list.push(t)
    else typedOf.set(id, [t])
  }
  const fees = o.fees.containers.flatMap((c) => (typedOf.has(c.id) ? [entriesOf(o, c, typedOf.get(c.id)!)] : []))
  if (!fees.length) return []
  readBank(o, fees)
  return matched(fees.flatMap((w) => candidatesOf(o, w)))
}

function entriesOf(o: FeePairsInput, c: Container, typed: readonly Transaction[]): Waiting {
  const payments = paymentsIndex(o.transactions).byContainer.get(c.id) ?? []
  const pairs = (o.joined ?? []).filter((x) => feeTyped(x.tx) === c.id)
  const joined = pairs.map((x) => x.tx)
  const mine = new Set(typed.map((t) => t.id))
  const all = o.known ? null : duesOf(c, payments, o.fees.start)
  const countedTo = (t: Transaction): Due | null => {
    const p = payments.find((x) => x.id === t.id)
    return p ? (all ?? duesOf(c, payments.filter((x) => mine.has(x.id) || o.known!(x.id, t)), o.fees.start))(p, t.date, plannedOn(t) != null) : null
  }
  const bankOf = new Map(pairs.map((x) => [x.tx.id, x.bank]))
  const copies = new Set(pairs.map((x) => x.bank.id))
  const linked = payments.flatMap((p) => (copies.has(p.id) ? [] : [bankOf.has(p.id) ? paymentOf(bankOf.get(p.id)!, p.id) : p]))
  return { c, linked, typed, joined, dueOf: new Map([...typed, ...joined].map((t) => [t.id, countedTo(t)])), told: [], others: [] }
}

const paymentOf = (b: BankPayment, id = b.id): Linked => ({ id, date: b.date, amount: -b.amount, accountId: b.accountId })

/** Each payment of the bank to the fees it may pay: by its link, else by its name – each name read once (a history repeats them). */
function readBank(o: FeePairsInput, fees: readonly Waiting[]): void {
  const named = new Map<string, BankPayment[]>()
  for (const b of o.bank) {
    if (b.containerId) fees.find((w) => w.c.id === b.containerId)?.told.push(b)
    else {
      const list = named.get(b.name)
      if (list) list.push(b)
      else named.set(b.name, [b])
    }
  }
  const asked = fees.map((w) => ({ w, amounts: new Set(w.typed.map((t) => t.amount)), names: namesOf(w.c, w.typed), fits: fitsOf(w) }))
  for (const [name, list] of named)
    for (const { w, amounts, names, fits } of asked) {
      // A name is read only when one of its payments may be an entry's – by the amount, the day and the account.
      if (!list.some((b) => amounts.has(b.amount) || fits(b))) continue
      if (tells(name, w.c, names)) {
        // Of more fees of one payee (two contracts of one operator) another amount is the one's whose is the closest.
        const rivals = o.fees.containers.filter((x) => x.id !== w.c.id && !x.archived && tells(name, x, namesOf(x)))
        w.told.push(...list.filter((b) => amounts.has(b.amount) || rivals.every((x) => offBy(b, w.c) <= offBy(b, x))))
      } else if (o.unnamed) w.others.push(...list.filter((b) => amounts.has(b.amount) && o.unnamed!(b, w.c)))
    }
}

/** May a payment of another amount be an entry's: on an account of theirs, a bill like theirs, from the first of their dues on? */
function fitsOf({ typed, joined, dueOf }: Waiting): (b: BankPayment) => boolean {
  const accounts = new Set(typed.map((t) => t.accountId))
  const amounts = typed.map((t) => t.amount).sort((x, y) => x - y)
  const from = [...typed, ...joined].flatMap((t) => [addDays(t.date, -NEAR_DAYS), dueOf.get(t.id)?.from ?? t.date]).sort()[0]!
  return (b) => b.date >= from && accounts.has(b.accountId) && b.amount >= amounts[0]! * 3 && b.amount * 3 <= amounts.at(-1)!
}

/** The pairs of one fee: its entries and the bank's payments of one due, or less than a month apart. */
function candidatesOf(o: FeePairsInput, { c, linked, typed, joined, dueOf, told, others }: Waiting): Candidate[] {
  if (!told.length && !others.length) return []
  const read = (payments: readonly Linked[]) => duesOf(c, [...payments].sort(byPaymentDay), o.fees.start)
  // The bank's payments beside the ones there – without an entry whose due has one of them: they may be one payment. Any
  // other entry (a month paid in cash, the months typed before the first file) pays its due, never left to the bank's.
  const waits = new Set(typed.filter((t) => !paysAlone(dueOf.get(t.id), told)).map((t) => t.id))
  const rest = linked.filter((p) => !waits.has(p.id))
  const there = new Map(rest.map((p) => [p.id, p]))
  const paid = told.map((b) => there.get(b.id) ?? paymentOf(b))
  const beside = [...rest, ...paid.filter((p) => !there.has(p.id))]
  const dueIn = read(beside)
  const paidOf = new Map(told.map((b, i) => [b.id, paid[i]!]))
  // Which of the entries pays which of their dues is only their order: one joined with the bank's payment of another due
  // leaves its own to the entry of that one – else both stay (four dues marked paid on one day, the last row 2 days before).
  for (const t of joined) {
    const own = dueOf.get(t.id)
    const p = there.get(t.id)
    const due = p && dueIn(p, t.date)
    const other = own && due && own.month !== due.month && typed.find((x) => dueOf.get(x.id)?.month === due.month)
    if (other) dueOf.set(other.id, own)
  }
  const besideWithout = (t: Transaction) => beside.filter((x) => x.id !== t.id)
  /**
   * The due of the bank's payment as of the pair's later day, and as of its own: the fee's payment day – a median – may
   * have moved in between, then it is sure of neither. One of a name that tells nothing is read in the entry's place.
   */
  const duesOfBank = (b: BankPayment, t: Transaction): [Due | null, Due | null] => {
    const p = paidOf.get(b.id) ?? paymentOf(b)
    const due = paidOf.has(b.id) ? dueIn : read([...besideWithout(t), p])
    return [due(p, t.date), due(p, b.date)]
  }
  /**
   * Has the entry a later due of its own beside the bank's – paid by nothing else, its day come or at most 3 days ahead?
   * It was counted to the older one as the bank's payment of that was not in the budget yet.
   */
  const hasLater = (t: Transaction, own: Due): boolean => {
    // The last of its day: of two dues marked paid at once each has its own.
    const p = { ...linked.find((x) => x.id === t.id)!, id: '~' }
    const due = read([...besideWithout(t), p])(p, t.date)
    return !!due && due.month > own.month && due.payments.length === 1 && due.date <= addDays(t.date, MATCH_DAYS)
  }
  const out: Candidate[] = []
  for (const t of typed) {
    const planned = plannedOn(t)
    const own = dueOf.get(t.id)
    // A payment of its due comes from the month before that on (no window begins earlier), at most two weeks a month of
    // its cycle after the entry.
    const from = own && addMonths(own.month, -1)
    const until = own && addDays(t.date, EARLY_DAYS * cyclePosition(c, own.month).length)
    let later: boolean | undefined
    for (const b of [...told, ...others]) {
      const after = daysBetween(t.date, b.date)
      const days = Math.abs(after)
      if (days > NEAR_DAYS && !(from && until && monthOf(b.date) >= from && b.date <= until)) continue
      const dues = duesOfBank(b, t)
      const agree = own ? dues.filter((d) => d?.month === own.month).length : 0
      const same = agree > 0
      // Of another due: only less than a month apart, and never planned after the bank had taken the money.
      if (!same && (days > NEAR_DAYS || (planned && b.date < planned))) continue
      // The bank takes the money days after the entry, not weeks, and not once the next due's payments have begun: such
      // a one may pay the next due (asked).
      const oneDue = !!own && agree === dues.length && (after <= 0 || (after <= EARLY_DAYS && b.date < own.to))
      const doubt = doubtOf(t, b, { told: paidOf.has(b.id), late: !!o.known?.(b.id, t), oneDue, hasLater: () => (later ??= !!own && hasLater(t, own)) })
      if (doubt !== undefined && !o.dismissed?.(t, b)) out.push({ tx: t, bank: b, fee: { name: c.name, due: dues[0]?.date ?? '', doubt }, days, oneDue })
    }
  }
  return out
}

/** Does an entry pay its due by itself: none of the bank's payments fall in that one's window? */
const paysAlone = (own: Due | null | undefined, bank: readonly BankPayment[]): boolean => !!own && !bank.some((b) => b.date >= own.from && b.date < own.to)

/**
 * Why an entry and a payment of the bank – of one due, or less than a month apart – may be one payment only: null –
 * surely one, unless there are more of them; undefined – they are two.
 */
function doubtOf(t: Transaction, b: BankPayment, o: { told: boolean; late: boolean; oneDue: boolean; hasLater: () => boolean }): FeeDoubt | null | undefined {
  const exact = b.amount === t.amount
  const account = b.accountId === t.accountId
  // The due was paid by the bank's when the entry was written: another payment – or the same one, typed on a device
  // which did not have that import yet.
  if (o.late && b.containerId) return exact && account && o.oneDue ? 'late' : undefined
  // Under a name that tells nothing or on another account only the same amount says it may be this one.
  if (!o.told) return exact && account ? 'name' : undefined
  if (!account) return exact ? 'account' : undefined
  if (!exact) return oneBill(b.amount, t.amount) ? 'amount' : undefined
  if (!o.oneDue || o.hasLater()) return 'due'
  return o.late ? 'late' : null
}

/** Each side once: the sure pairs, then the likeliest doubt, one due, the closest amount and day – as many pairs as can be. */
function matched(found: readonly Candidate[]): FeePair[] {
  // More payments of the amount in the due – two rows for an entry, or two entries for a row: which one is it?
  const alike = (p: Candidate) => !p.fee.doubt || p.fee.doubt === 'late'
  const count = (key: (p: Candidate) => string) => {
    const n = new Map<string, number>()
    for (const p of found) if (alike(p)) n.set(key(p), (n.get(key(p)) ?? 0) + 1)
    return n
  }
  const ofTx = count((p) => p.tx.id)
  const ofBank = count((p) => p.bank.id)
  const pairs = found.map((p): Candidate => (alike(p) && (ofTx.get(p.tx.id)! > 1 || ofBank.get(p.bank.id)! > 1) ? { ...p, fee: { ...p.fee, doubt: 'two' } } : p))
  const rank = (p: Candidate) => (p.fee.doubt ? DOUBTS.indexOf(p.fee.doubt) : -1)
  const apart = (p: Candidate) => Math.abs(p.bank.amount - p.tx.amount)
  pairs.sort((a, b) => rank(a) - rank(b) || Number(b.oneDue) - Number(a.oneDue) || apart(a) - apart(b) || a.days - b.days || byPaymentDay(a.tx, b.tx) || byPaymentDay(a.bank, b.bank))
  const byTx = new Map<string, Candidate>()
  const byBank = new Map<string, Candidate>()
  const put = (p: Candidate) => {
    byTx.set(p.tx.id, p)
    byBank.set(p.bank.id, p)
  }
  const choices = new Map<string, Candidate[]>()
  for (const p of pairs) {
    if (!byTx.has(p.tx.id) && !byBank.has(p.bank.id)) put(p)
    const list = choices.get(p.tx.id)
    if (list) list.push(p)
    else choices.set(p.tx.id, [p])
  }
  // An entry left over takes the bank's payment of one that has another to take – never of a sure pair.
  const place = (txId: string, seen: Set<string>): boolean =>
    choices.get(txId)!.some((p) => {
      if (seen.has(p.bank.id)) return false
      seen.add(p.bank.id)
      const there = byBank.get(p.bank.id)
      if (there && (!there.fee.doubt || !place(there.tx.id, seen))) return false
      put(p)
      return true
    })
  for (const id of choices.keys()) if (!byTx.has(id)) place(id, new Set())
  return [...byTx.values()].map(({ tx, bank, fee }) => ({ tx, bank, fee }))
}

/** The day a payment dated ahead was planned on; null – written on its day or later. */
function plannedOn(t: Transaction): string | null {
  const written = warsawNow(t.createdAt).date
  return t.date > written ? written : null
}

/**
 * The due each payment of the list pays, as Ładownia shows it in the month of its day – or of `at`, when later (once per
 * month of the list): the payment day is read from the payments before the month, two are compared in one. A planned one
 * – the due its day is of: the one before, unpaid when it was planned, may only wait for the bank's file.
 */
function duesOf(c: Container, payments: readonly Linked[], start: string | null): (p: Linked, at: string, planned?: boolean) => Due | null {
  const byMonth = new Map<string, FeeDue[]>()
  return (p, at, planned = false) => {
    const month = monthOf(at > p.date ? at : p.date)
    let dues = byMonth.get(month)
    if (!dues) byMonth.set(month, (dues = feeDuesOf(c, payments, feeDayOf(c, payments, month), { start, month }).dues))
    const i = planned ? dues.findLastIndex((d) => d.from <= p.date) : dues.findIndex((d) => d.payments.includes(p))
    // The last one only bounds the one before.
    const next = dues[i + 1]
    return i >= 0 && next ? { ...dues[i]!, to: next.from } : null
  }
}

/** The names a fee's payment may go by: its payee, its own name, the payees its entries were written with. */
const namesOf = (c: Container, typed: readonly Transaction[] = []): string[] => [...new Set([c.counterparty, c.name, ...typed.map((t) => t.counterparty)])]

/** Does the bank's name tell the fee: its payee (as the import links it) or one of its names, beyond a common word? */
function tells(name: string, c: Container, names: readonly string[]): boolean {
  const key = counterpartyKey(name)
  if (!key) return false
  if (key === counterpartyKey(c.counterparty)) return true
  // „BLIK 77112” is no more the fee's than „BLIK 48501”.
  if (!tellsWho({ counterparty: name }, brandOf(name))) return false
  return names.some((n) => {
    const how = counterpartySimilarity(n, name)
    return how === 'key' || how === 'words'
  })
}

/** How far a payment is from the fee's amount in its month. */
const offBy = (b: BankPayment, c: Container): number => Math.abs(amountIn(c, monthOf(b.date)) + b.amount)
