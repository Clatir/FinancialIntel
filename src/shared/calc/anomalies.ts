/**
 * The radar of anomalies (1.9.0, F31 – „Nieznany sygnał na radarze”): after each import and entry, the recent expenses
 * looked at against the history – an amount well above the usual at that brand, a category far above its average in the
 * month, a new payee from the log's threshold, two charges from the bank of one brand and amount on one day or the next
 * (a possible double charge – only to check, never merged). „To w porządku” is remembered (`settings.anomalies.ok`).
 * Pure; the briefing, the inbox and Operacje (the mark „nietypowa”) read it.
 */
import type { Orders } from '../schema/budget'
import type { Transaction } from '../schema/records'
import type { BrandAliases } from '../import/aliases'
import { addDays, addMonths, daysBetween, firstDayOf, monthOf } from './dates'
import type { EnvelopeState } from './fleet'
import type { CategoryIndex } from './operations'
import { monthSpending, monthToDate } from './plan'
import { isUnusual, shopIndex, usualBefore } from './shops'
import { dm } from '../format'

/** The days of operations looked at (older ones were seen already). */
export const ANOMALY_DAYS = 60
/** A category this many times over its average of the 3 months before (F31 b), from this average on. */
export const CATEGORY_FACTOR = 2
export const CATEGORY_MIN_AVERAGE = 50_00
/** A new payee counts only with this much history before it (the first import has only new ones). */
export const NEW_PAYEE_HISTORY_DAYS = 90

export type AnomalyKind = 'brand' | 'category' | 'new' | 'double'

export interface Anomaly {
  kind: AnomalyKind
  /** The key „to w porządku” remembers. */
  key: string
  /** The operations it is about: one, two for a double charge, none for a category. */
  txIds: string[]
  /** Its day: the operation's (the later of two), a category's – today (its month counted up to it). */
  date: string
  /** The amount (grosze, positive): the purchase, a category's spending in the month. */
  amount: number
  /** What is usual: the brand's 90th percentile, the category's average; null – none (a new payee, a double charge). */
  usual: number | null
  /** Who or what: the counterparty, the category's id. */
  name: string
  /** The main category: the category's (kind 'category'); a purchase's, when it has one (AP-16). */
  categoryId?: string
}

export interface AnomalyInput {
  transactions: readonly Transaction[]
  today: string
  categories: CategoryIndex
  orders: Pick<Orders, 'impulseThreshold'>
  /** Anomalies said „w porządku” to (`settings.anomalies.ok`). */
  ok?: ReadonlySet<string>
  /** Names merged in the import (1.2.2): one brand. */
  aliases?: BrandAliases
  /** The containers' ids: their payments are the cargo's (watched by the hold – F9), no shop's. */
  containerIds?: ReadonlySet<string>
}

/** The same row of the bank – its key, or a key of it in the other format (B5) – in two operations. */
function sameBankRow(a: NonNullable<Transaction['bank']>, b: NonNullable<Transaction['bank']>): boolean {
  const keys = new Set([a.key, ...(a.altKeys ?? [])])
  return keys.has(b.key) || (b.altKeys ?? []).some((k) => keys.has(k))
}

const pairKey = (a: Transaction, b: Transaction) => (a.id < b.id ? `${a.id}:${b.id}` : `${b.id}:${a.id}`)

export function anomalies(o: AnomalyInput): Anomaly[] {
  const from = addDays(o.today, -ANOMALY_DAYS)
  const ok = o.ok ?? new Set<string>()
  const cargo = o.containerIds ?? new Set<string>()
  const out: Anomaly[] = []
  // The brands: their purchases and their first day ever (any expense); one dated after today is planned – no signal yet.
  const { purchases, firstSeen, historyFrom } = shopIndex(o.transactions, o.aliases)
  const name = (t: Transaction) => t.counterparty || t.title || 'operacja'
  // The purchase's main category (AP-16): the signal of a category is of a main one – `signalsOf` tells the two as one matter.
  const cat = (t: Transaction) => {
    const main = o.categories.mainOf(t.categoryId)
    return main ? { categoryId: main.id } : {}
  }
  for (const [key, list] of purchases) {
    for (let i = 0; i < list.length; i++) {
      const t = list[i]!
      if (t.date > o.today) break
      if (t.date < from) continue
      const cost = -t.amount
      // (a) Well above the usual at the brand: its purchases of the year before.
      if (!cargo.has(t.containerId ?? '')) {
        const usual = usualBefore(list, t.date)
        if (usual != null && isUnusual(cost, usual)) out.push({ kind: 'brand', key: `brand:${t.id}`, txIds: [t.id], date: t.date, amount: cost, usual, name: name(t), ...cat(t) })
        // (c) A new payee from the log's threshold – with a history of 90 days before it (not the first import's).
        const threshold = o.orders.impulseThreshold
        if (threshold > 0 && cost >= threshold && firstSeen.get(key) === t.date && historyFrom != null && historyFrom <= addDays(t.date, -NEW_PAYEE_HISTORY_DAYS) && list.findIndex((x) => x.date === t.date) === i)
          out.push({ kind: 'new', key: `new:${t.id}`, txIds: [t.id], date: t.date, amount: cost, usual: null, name: name(t), ...cat(t) })
      }
      // (d) Two charges from the bank of one brand and amount, the same day or the next: a possible double charge.
      if (!t.bank || t.bank.pending) continue
      for (let j = i + 1; j < list.length; j++) {
        const u = list[j]!
        if (u.date > o.today || daysBetween(t.date, u.date) > 1) break
        if (!u.bank || u.bank.pending || u.amount !== t.amount) continue
        // One row of the bank saved twice is a duplicate to merge (the duplicates' panel), never two charges (AP-34, ME.8).
        if (sameBankRow(t.bank, u.bank)) continue
        out.push({ kind: 'double', key: `double:${pairKey(t, u)}`, txIds: [t.id, u.id], date: u.date, amount: cost, usual: null, name: name(t) })
      }
    }
  }
  // (b) A category far above its average of the 3 months before – this month's spending up to today (the cargo's aside;
  // T421 – T654, E3-4: one typed ahead is planned, its signal comes on its day, as the brands' above).
  const month = monthOf(o.today)
  const spentIn = (m: string) => monthSpending(monthToDate(o.transactions, m, o.today), o.categories, cargo).spent
  const now = spentIn(month)
  const before = [1, 2, 3].map((n) => spentIn(addMonths(month, -n)))
  // Only with the 3 months seen (the history starting before them).
  if (historyFrom && historyFrom <= firstDayOf(addMonths(month, -3)))
    for (const [categoryId, spent] of now) {
      const average = Math.round(before.reduce((s, m) => s + (m.get(categoryId) ?? 0), 0) / 3)
      if (average < CATEGORY_MIN_AVERAGE || spent <= average * CATEGORY_FACTOR) continue
      out.push({ kind: 'category', key: `category:${categoryId}:${month}`, txIds: [], date: o.today, amount: spent, usual: average, name: o.categories.label(categoryId), categoryId })
    }
  return out.filter((a) => !ok.has(a.key)).sort((a, b) => b.date.localeCompare(a.date) || a.key.localeCompare(b.key))
}

/** An unusual purchase leaves the list of matters after this many days (P6); a possible double charge stays. */
export const SIGNAL_DAYS = 14

/** One matter of the list: a signal with the ones that say the same – one „to w porządku” answers them all. */
export interface Signal extends Anomaly {
  /** The signals told with it (its purchase's own category, a big purchase charged twice). */
  also: Anomaly[]
}

/**
 * The signals as the list of matters says them (P6, D167) – each matter once; Operacje keeps every mark of `anomalies`:
 * - a category within its envelope is none; one over it is said once: a planned envelope's alarm says it itself
 *   (`alarmed` – the categories with one), a daily one has no warning of its own;
 * - a category above its average because of one purchase signalled already goes with that purchase, whatever its age;
 * - an unusual purchase of a possible double charge goes with the double charge;
 * - an unusual purchase or a new payee is listed for `SIGNAL_DAYS` days, a possible double charge as long as it is one.
 */
export function signalsOf(list: readonly Anomaly[], o: { today: string; envelopes: ReadonlyArray<Pick<EnvelopeState, 'categoryId' | 'limit' | 'spent'>>; alarmed: ReadonlySet<string> }): Signal[] {
  const envelopes = new Map(o.envelopes.map((e) => [e.categoryId, e]))
  const month = monthOf(o.today)
  const told = new Map<string, Anomaly[]>()
  const tell = (host: Anomaly, a: Anomaly) => void told.set(host.key, [...(told.get(host.key) ?? []), a])
  const purchases = list.filter((a) => a.kind === 'brand' || a.kind === 'new')
  const gone = new Set<string>()
  for (const p of purchases) {
    const host = list.find((a) => a.kind === 'double' && a.txIds.includes(p.txIds[0]!))
    if (!host) continue
    tell(host, p)
    gone.add(p.key)
  }
  for (const c of list) {
    if (c.kind !== 'category' || !c.categoryId) continue
    const e = envelopes.get(c.categoryId)
    if ((e && e.spent <= e.limit) || o.alarmed.has(c.categoryId)) {
      gone.add(c.key)
      continue
    }
    // Without this purchase the category would be no signal: the purchase is the matter.
    const cause = purchases
      .filter((p) => p.categoryId === c.categoryId && monthOf(p.date) === month && c.amount - p.amount <= (c.usual ?? 0) * CATEGORY_FACTOR)
      .sort((a, b) => b.amount - a.amount)[0]
    if (!cause) continue
    gone.add(c.key)
    tell(list.find((a) => a.kind === 'double' && a.txIds.includes(cause.txIds[0]!)) ?? cause, c)
  }
  return list
    .filter((a) => !gone.has(a.key) && ((a.kind !== 'brand' && a.kind !== 'new') || daysBetween(a.date, o.today) <= SIGNAL_DAYS))
    .map((a) => ({ ...a, also: told.get(a.key) ?? [] }))
}

/** The operations an anomaly is about (the mark „nietypowa” in Operacje). */
export const anomalousIds = (list: readonly Anomaly[]): Set<string> => new Set(list.flatMap((a) => a.txIds))

/** An anomaly in words (F31). */
export function anomalyText(a: Anomaly, zl: (grosze: number) => string): string {
  switch (a.kind) {
    case 'brand':
      return `${a.name} ${zl(a.amount)} (${dm(a.date)}) – zwykle do ${zl(a.usual ?? 0)}.`
    case 'new':
      return `Nowy kontrahent: ${a.name} ${zl(a.amount)} (${dm(a.date)}).`
    case 'double':
      return `Dwa obciążenia z banku: ${a.name} ${zl(a.amount)} – możliwe podwójne pobranie (sprawdź; nie są łączone).`
    case 'category': {
      const ratio = a.usual ? (a.amount / a.usual).toFixed(1).replace('.', ',') : '—'
      return `${a.name}: ${zl(a.amount)} w tym miesiącu – ${ratio}× średniej z 3 miesięcy (${zl(a.usual ?? 0)}).`
    }
  }
}
