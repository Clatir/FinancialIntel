/**
 * A fixed fee's payment typed by hand and the bank's one of the same due, whatever days apart (T994): „Zapłacone” writes
 * it with the day it was pressed on, while the bank may have taken the money weeks before – beyond the import's ±3 days
 * both stayed and the fee counted twice, said nowhere. The import joins such a row (`planImport`), the duplicates panel
 * finds the pairs already in the budget (`findDuplicates`). Which due a payment pays is the hold's one rule (`feeDuesOf`,
 * T393): the typed one beside the payments there without the bank's, the bank's beside them without the typed ones. Pure.
 */
import { byPaymentDay, feeDayOf, feeDuesOf, paymentsIndex, type FeeDue, type Linked } from '../calc/cargoStatus'
import { daysBetween, monthOf } from '../calc/dates'
import { amountIn } from '../calc/fleet'
import { containerPaymentsOf } from '../calc/operations'
import { plDate } from '../format'
import type { Container, Transaction } from '../schema/records'
import { brandOf } from './brands'
import { tellsWho } from './classify'
import { counterpartyKey } from './names'
// The plan reads the pairs from here and this module the names' measure from it – a cycle of functions only.
import { counterpartySimilarity, joinable } from './reconcile'

/**
 * Why a pair is only asked about, never joined by itself: more payments of the amount in the due, the entry on another
 * account than the bank's, another amount (a bill of a varying one), another due of the fee (an older one is unpaid – one
 * of the two may pay it), a name of the bank's that does not tell the fee. The likeliest first.
 */
const DOUBTS = ['two', 'account', 'amount', 'due', 'name'] as const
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
  account: 'wpis na innym koncie',
  amount: 'inna kwota',
  due: 'wpis liczy się do innego terminu',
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

/** Payments of two dues this many days apart at most may still be one („due”): fewer than between two dues. */
const NEAR_DAYS = 28

interface Candidate extends FeePair {
  days: number
}

/**
 * The pairs of the typed payments and the bank's (each side once): of one fee, in one due. Surely one payment (`doubt`
 * null) – the same amount on the same account, the bank's name telling the fee, and no other payment of it in the due on
 * either side; every other pair is only a possible duplicate (`DOUBTS`). The sure ones first, then by the doubt, the
 * closest amount and day.
 */
export function feePairs(o: {
  fees: Fees
  /** The budget's operations: the payments of each fee (`paymentsIndex`). */
  transactions: readonly Transaction[]
  /** The typed payments without the bank's row (`feeTyped`). */
  typed: readonly Transaction[]
  /** The bank's payments not taken yet – the operations of the bank linked to a fee are in `transactions` too. */
  bank: readonly BankPayment[]
  /**
   * Was a payment in the budget when the typed one was written – the entry is another payment then? None given – all the
   * budget's (a file's rows are not there yet).
   */
  known?: (paymentId: string, typed: Transaction) => boolean
  /** May the bank's payment of a name that tells no fee be this one's (nothing else recognized in it)? None – such ones are left out. */
  unnamed?: (b: BankPayment, c: Container) => boolean
  /** A pair the user said is none. */
  dismissed?: (typed: Transaction, b: BankPayment) => boolean
}): FeePair[] {
  const byFee = new Map<string, Transaction[]>()
  for (const t of o.typed) {
    const id = feeTyped(t)
    if (!id) continue
    const list = byFee.get(id)
    if (list) list.push(t)
    else byFee.set(id, [t])
  }
  if (!byFee.size || !o.bank.length) return []
  const { containers, start } = o.fees
  const index = paymentsIndex(o.transactions).byContainer
  const found: Candidate[] = []
  for (const [id, typed] of byFee) {
    const c = containers.find((x) => x.id === id)
    if (!c) continue
    const amounts = new Set(typed.map((t) => t.amount))
    const names = typed.map((t) => t.counterparty)
    const told = o.bank.filter((b) => tells(b, c, names) && (amounts.has(b.amount) || nearestFee(b, c, containers)))
    const unnamed = o.unnamed
    const others = unnamed ? o.bank.filter((b) => amounts.has(b.amount) && !b.containerId && !told.includes(b) && unnamed(b, c)) : []
    if (!told.length && !others.length) continue
    const linked = index.get(id) ?? []
    const mine = new Set(typed.map((t) => t.id))
    // The bank's payments beside the ones there – without the typed ones, which may be the same payments.
    const rest = linked.filter((p) => !mine.has(p.id))
    const there = new Map(rest.map((p) => [p.id, p]))
    const payment = (b: BankPayment): Linked => there.get(b.id) ?? { id: b.id, date: b.date, amount: -b.amount, accountId: b.accountId }
    const toldPayments = told.map((b) => ({ b, p: payment(b) }))
    const beside = [...rest, ...toldPayments.filter((x) => !there.has(x.b.id)).map((x) => x.p)].sort(byPaymentDay)
    const dueIn = duesOf(c, beside, start)
    const sides = [
      ...toldPayments.map(({ b, p }) => ({ b, told: true, due: dueIn(p) })),
      ...others.map((b) => {
        const p = payment(b)
        return { b, told: false, due: duesOf(c, [...beside, p].sort(byPaymentDay), start)(p) }
      })
    ]
    const dueInAll = o.known ? null : duesOf(c, linked, start)
    for (const t of typed) {
      const p = linked.find((x) => x.id === t.id)
      if (!p) continue
      const own = (dueInAll ?? duesOf(c, linked.filter((x) => mine.has(x.id) || o.known!(x.id, t)), start))(p)
      for (const s of sides) {
        if (o.known?.(s.b.id, t) || o.dismissed?.(t, s.b)) continue
        const days = Math.abs(daysBetween(t.date, s.b.date))
        const doubt = doubtOf(t, s.b, s.told, !!own && own.month === s.due?.month, days)
        if (doubt !== undefined) found.push({ tx: t, bank: s.b, fee: { name: c.name, due: s.due?.date ?? '', doubt }, days })
      }
    }
  }
  // More payments of the amount in the due – two rows for an entry, or two entries for a row: which one is it?
  const count = (key: (c: Candidate) => string) => {
    const n = new Map<string, number>()
    for (const c of found) if (!c.fee.doubt) n.set(key(c), (n.get(key(c)) ?? 0) + 1)
    return n
  }
  const ofTyped = count((c) => c.tx.id)
  const ofBank = count((c) => c.bank.id)
  const pairs = found.map((c): Candidate => (!c.fee.doubt && (ofTyped.get(c.tx.id)! > 1 || ofBank.get(c.bank.id)! > 1) ? { ...c, fee: { ...c.fee, doubt: 'two' } } : c))
  const rank = (c: Candidate) => (c.fee.doubt ? DOUBTS.indexOf(c.fee.doubt) : -1)
  const apart = (c: Candidate) => Math.abs(c.bank.amount - c.tx.amount)
  pairs.sort((a, b) => rank(a) - rank(b) || apart(a) - apart(b) || a.days - b.days || byPaymentDay(a.tx, b.tx) || byPaymentDay(a.bank, b.bank))
  const used = new Set<string>()
  const out: FeePair[] = []
  for (const { tx, bank, fee } of pairs) {
    if (used.has(tx.id) || used.has(bank.id)) continue
    used.add(tx.id)
    used.add(bank.id)
    out.push({ tx, bank, fee })
  }
  return out
}

/** Why an entry and a payment of the bank may be one payment only (null – surely one, unless there are more); undefined – they are two. */
function doubtOf(t: Transaction, b: BankPayment, told: boolean, oneDue: boolean, days: number): FeeDoubt | null | undefined {
  const exact = b.amount === t.amount
  const account = b.accountId === t.accountId
  // Under a name that tells nothing, on another account or of another due: only the same amount says it may be this one.
  if (!told) return exact && account && (oneDue || days <= NEAR_DAYS) ? 'name' : undefined
  if (!oneDue) return exact && account && days <= NEAR_DAYS ? 'due' : undefined
  if (!account) return exact ? 'account' : undefined
  if (!exact) return oneBill(b.amount, t.amount) ? 'amount' : undefined
  return null
}

/** The due each payment of the list pays, as Ładownia shows it in the month of its day (once per month of the list). */
function duesOf(c: Container, payments: readonly Linked[], start: string | null): (p: Linked) => FeeDue | null {
  const byMonth = new Map<string, FeeDue[]>()
  return (p) => {
    const month = monthOf(p.date)
    let dues = byMonth.get(month)
    // The last due only bounds the one before.
    if (!dues) byMonth.set(month, (dues = feeDuesOf(c, payments, feeDayOf(c, payments, month), { start, month }).dues.slice(0, -1)))
    return dues.find((d) => d.payments.includes(p)) ?? null
  }
}

/** Does the bank's name tell the fee: its payee (as the import links it), its name or the typed payments' one, beyond a common word? */
function tells(b: BankPayment, c: Container, names: readonly string[]): boolean {
  if (b.containerId) return b.containerId === c.id
  const key = counterpartyKey(b.name)
  if (!key) return false
  if (key === counterpartyKey(c.counterparty)) return true
  // „BLIK 77112” is no more the fee's than „BLIK 48501”.
  if (!tellsWho({ counterparty: b.name }, brandOf(b.name))) return false
  return [c.counterparty, c.name, ...names].some((n) => {
    const how = counterpartySimilarity(n, b.name)
    return how === 'key' || how === 'words'
  })
}

/** Of more fees of one payee (two contracts of one operator) a payment is the one's whose amount is the closest. */
function nearestFee(b: BankPayment, c: Container, containers: readonly Container[]): boolean {
  if (b.containerId) return b.containerId === c.id
  const off = (x: Container) => Math.abs(amountIn(x, monthOf(b.date)) + b.amount)
  return containers.every((x) => x.id === c.id || x.archived || !tells(b, x, []) || off(c) <= off(x))
}
