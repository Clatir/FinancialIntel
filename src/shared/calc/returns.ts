/**
 * Returns on the way (1.9.0, F34 – Turtle Soup „w drodze”): a purchase marked „czekam na zwrot” (goods sent back, a
 * complaint, a booking cancelled) waits for its money until its day. An incoming operation of the same brand – the
 * bank's „ZWROT”, „POS ZWROT TOWARU”, a transfer back – of the amount ±10%, on the purchase's day or later, closes it by
 * itself; one past its day is late (the briefing says so, the Radar shows it). Pure.
 */
import type { Transaction } from '../schema/records'
import type { BrandAliases } from '../import/aliases'
import { brandKeyOf } from '../operationsView'
import { addDays, daysBetween } from './dates'
import { dm } from '../format'

/** The default wait for a return: 14 days from the purchase. */
export const RETURN_DAYS = 14
/** The money back may differ by this share of the awaited amount (a fee kept, a currency). */
export const RETURN_TOLERANCE = 0.1

export type ReturnState = 'waiting' | 'late' | 'arrived' | 'closed'

export interface AwaitedReturn {
  /** The purchase awaiting its money. */
  tx: Transaction
  amount: number
  until: string
  state: ReturnState
  /** Days past its day (late); days left (waiting). */
  days: number
  /** The operation that brought the money (arrived). */
  refund: Transaction | null
}

/** The default return of a purchase: its whole amount, 14 days after it. */
export const defaultReturn = (t: Pick<Transaction, 'amount' | 'date'>) => ({ amount: Math.abs(t.amount), until: addDays(t.date, RETURN_DAYS), closedAt: null })

/** Money coming in that may be a return: an income, or an expense of a positive amount (goods returned). */
const isMoneyBack = (t: Transaction) => t.amount > 0 && (t.kind === 'expense' || t.kind === 'income')

/** A money back fits a purchase awaiting it (T289): its brand, on the purchase's day or later, the awaited amount ±10%. */
const fits = (b: Transaction, t: Transaction, key: string, aliases?: BrandAliases): boolean =>
  b.date >= t.date && Math.abs(b.amount - t.awaitReturn!.amount) <= t.awaitReturn!.amount * RETURN_TOLERANCE && brandKeyOf(b, aliases) === key

/**
 * Every purchase awaiting a return, with its state: each money back pairs with one purchase only – the earliest
 * awaiting first, the closest amount. Of two as close (one above it, one below, or one amount) the one no purchase
 * awaiting later would take, then the earlier day, then the lower id – never the list's order, and no purchase left „late”
 * while money that fits it waits (W-H2, T892). A purchase closed by hand („Zamknij” – its money came another way, or it
 * will not) awaits nothing (E2-6 – it took the refund of a later purchase of the same brand, which turned „late”): the
 * open purchases pair as if no closed one were there, then the closed ones – the same way – take only the money left.
 * Only a purchase (money out) awaits: never money coming in – it would be its own return. The list in the purchases'
 * order (day, id).
 */
export function awaitedReturns(transactions: readonly Transaction[], today: string, aliases?: BrandAliases): AwaitedReturn[] {
  const byDay = transactions.filter((t) => t.awaitReturn && t.kind === 'expense' && t.amount < 0).sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id))
  if (!byDay.length) return []
  const back = transactions.filter(isMoneyBack)
  const used = new Set<string>()
  const refunds = new Map<string, Transaction>()
  /** One pass: its purchases by day, each the closest money left – of two as close, the one no later purchase of this pass would take. */
  const pair = (awaiting: readonly Transaction[]) => {
    const keys = awaiting.map((t) => brandKeyOf(t, aliases))
    for (const [i, t] of awaiting.entries()) {
      const r = t.awaitReturn!
      const key = keys[i]!
      if (!key) continue
      let refund: Transaction | null = null
      const off = (b: Transaction) => Math.abs(b.amount - r.amount)
      const wanted = (b: Transaction) => awaiting.some((u, j) => j > i && !!keys[j] && fits(b, u, keys[j]!, aliases))
      const before = (b: Transaction, c: Transaction) => {
        if (off(b) !== off(c)) return off(b) < off(c)
        const wb = wanted(b)
        if (wb !== wanted(c)) return !wb
        return b.date < c.date || (b.date === c.date && b.id < c.id)
      }
      for (const b of back) {
        if (used.has(b.id) || !fits(b, t, key, aliases)) continue
        if (!refund || before(b, refund)) refund = b
      }
      if (!refund) continue
      used.add(refund.id)
      refunds.set(t.id, refund)
    }
  }
  pair(byDay.filter((t) => !t.awaitReturn!.closedAt))
  pair(byDay.filter((t) => !!t.awaitReturn!.closedAt))
  return byDay.map((t) => {
    const r = t.awaitReturn!
    const refund = refunds.get(t.id) ?? null
    const state: ReturnState = refund ? 'arrived' : r.closedAt ? 'closed' : today > r.until ? 'late' : 'waiting'
    return { tx: t, amount: r.amount, until: r.until, state, days: state === 'late' ? daysBetween(r.until, today) : state === 'waiting' ? daysBetween(today, r.until) : 0, refund }
  })
}

/** The ones still on the way (waiting or late) – the Radar's and the mark's („czeka na zwrot”). */
export const onTheWay = (list: readonly AwaitedReturn[]): AwaitedReturn[] => list.filter((r) => r.state === 'waiting' || r.state === 'late')


/** „Allegro: 249,00 zł zwrotu nie dotarło od 12 dni.” – a late return in words (F34). */
export function lateReturnText(r: AwaitedReturn, zl: (grosze: number) => string): string {
  const name = r.tx.counterparty || r.tx.title || 'zakup'
  return `${name}: ${zl(r.amount)} zwrotu nie dotarło od ${r.days} ${r.days === 1 ? 'dnia' : 'dni'} (termin ${dm(r.until)}, zakup ${dm(r.tx.date)}).`
}
