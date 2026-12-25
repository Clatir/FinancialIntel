/**
 * Operations as the budget sees them: the lines of a (split) receipt, categories and their envelopes, what counts as a
 * net cost and as income, the captain's log marks. Pure; used by the layers' engine (fleet.ts) and the screens.
 */
import { CASH_CATEGORY_ID, envelopeKind, HOUSE_MEMBER_ID, type Category, type EnvelopeKind, type Orders } from '../schema/budget'
import type { Transaction } from '../schema/records'
import { inClockWindow } from './dates'

export interface Part {
  amount: number
  categoryId: string | null
  /** Financed by a household member (D80): not a cost of mine. */
  refundable: boolean
  /** Who finances it (a refundable part; null = the first member). */
  memberId: string | null
  /** A refundable part as the member's gift (D83): nobody owes it. */
  gift: boolean
  /** Paid from a container of the cargo (N-PC-13) on this line (or inherited from the operation). */
  containerId?: string | null
  /** Paid from a goal's money (N-PC-13) on this line (or inherited from the operation). */
  goalId?: string | null
}

export const sum = (xs: readonly number[]): number => xs.reduce((a, b) => a + b, 0)

/**
 * A transfer between two accounts of the budget in one operation (1.7.0, F10, D87): its other account gets the
 * opposite amount and the layers do not change.
 */
export const isTwoSided = (t: Pick<Transaction, 'kind' | 'accountId' | 'counterAccountId' | 'bothSides'>): boolean =>
  t.kind === 'transfer' && t.bothSides === true && !!t.counterAccountId && t.counterAccountId !== t.accountId

/** Is this account the other side of a two-sided transfer (F10)? */
const isOtherSide = (t: Transaction, accountId: string): boolean => t.accountId !== accountId && isTwoSided(t) && t.counterAccountId === accountId

/** The operation's money on this account (F10): its own account – `amount`, a two-sided transfer's other one – the opposite, else 0. */
export function amountOn(t: Transaction, accountId: string): number {
  if (t.accountId === accountId) return t.amount
  return isOtherSide(t, accountId) ? -t.amount : 0
}

/** The operation's day on this account (F10): the bank may book a transfer's other side a day or two later. */
export const dateOn = (t: Transaction, accountId: string): string => (isOtherSide(t, accountId) ? (t.counterDate ?? t.date) : t.date)

/** Does the operation move money on this account (its own, or the other one of a two-sided transfer)? */
export const touchesAccount = (t: Transaction, accountId: string): boolean => t.accountId === accountId || isOtherSide(t, accountId)

/** One account's side of an operation: the account, the money on it and its day. */
export type AccountSide = readonly [accountId: string, amount: number, date: string]

/** Each account the operation moves money on, with the amount and the day (F10): one, or two for a two-sided transfer. */
export function accountAmounts(t: Transaction): readonly AccountSide[] {
  return isTwoSided(t) ? [[t.accountId, t.amount, t.date], [t.counterAccountId!, -t.amount, t.counterDate ?? t.date]] : [[t.accountId, t.amount, t.date]]
}

type PartsSource = Pick<Transaction, 'amount' | 'categoryId' | 'refundable' | 'splits'> & {
  kind?: Transaction['kind']
  memberId?: string | null
  gift?: boolean
  containerId?: string | null
  goalId?: string | null
}

/** The lines of each operation object (W27): records are never changed in place – a change is a new object. */
const partsMemo = new WeakMap<PartsSource, readonly Part[]>()

/**
 * Lines of an operation: its split receipt (a sum that does not match the amount – a file edited by hand – leaves the
 * rest as one more line of the operation's own category), or the operation itself as one line. Read only: the same
 * lines for the same object.
 */
export function partsOf(t: PartsSource): readonly Part[] {
  const known = partsMemo.get(t)
  if (known) return known
  const expense = (t.kind ?? 'expense') === 'expense'
  const own = {
    refundable: t.refundable,
    memberId: t.refundable ? (t.memberId ?? null) : null,
    gift: t.refundable && !!t.gift,
    ...(expense && t.containerId ? { containerId: t.containerId } : {}),
    ...(t.goalId ? { goalId: t.goalId } : {})
  }
  let parts: Part[]
  if (!t.splits.length) parts = [{ amount: t.amount, categoryId: t.categoryId, ...own }]
  else {
    parts = t.splits.map((s) => {
      const containerId = expense ? (s.containerId ?? t.containerId ?? null) : null
      const goalId = s.goalId ?? t.goalId ?? null
      return {
        amount: s.amount,
        categoryId: s.categoryId,
        refundable: s.refundable,
        memberId: s.refundable ? (s.memberId ?? null) : null,
        gift: s.refundable && !!s.gift,
        ...(containerId ? { containerId } : {}),
        ...(goalId ? { goalId } : {})
      }
    })
    const rest = t.amount - sum(parts.map((p) => p.amount))
    if (rest !== 0) parts.push({ amount: rest, categoryId: t.categoryId, ...own })
  }
  partsMemo.set(t, parts)
  return parts
}

const NO_PAYMENTS: ReadonlyMap<string, number> = new Map()

/**
 * What an expense pays to each container of the cargo – the one rule of which payment pays a fee (T393): its parts linked
 * to a container (the part's own, else the operation's) summed by container, one payment per operation, money out
 * (grosze > 0); a container its parts pay nothing to on balance (a refund line as big) – none. A part paid from a goal or
 * financed by a household member pays too – the bill is paid. Another kind with a container (an old transfer, loan or XTB
 * operation from before T362) – none. The cargo's payments (`paymentsIndex`) and a taken loan's installments
 * (`forEachLoanOperation` – T650, E2-2: a loan's container on one line of a split expense) read only this.
 */
export function containerPaymentsOf(t: PartsSource & Pick<Transaction, 'kind'>): ReadonlyMap<string, number> {
  if (t.kind !== 'expense' || (!t.containerId && !t.splits.length)) return NO_PAYMENTS
  let byContainer: Map<string, number> | null = null
  for (const part of partsOf(t)) {
    if (!part.containerId) continue
    byContainer ??= new Map()
    byContainer.set(part.containerId, (byContainer.get(part.containerId) ?? 0) - part.amount)
  }
  if (!byContainer) return NO_PAYMENTS
  const out = new Map<string, number>()
  for (const [containerId, amount] of byContainer) if (amount > 0) out.set(containerId, amount)
  return out
}

/** The sum of an operation's own lines – not a household member's (D80, D83). */
function ownLines(t: PartsSource): number {
  if (!t.splits.length) return t.refundable ? 0 : t.amount
  let mine = 0
  for (const p of partsOf(t)) if (!p.refundable) mine += p.amount
  return mine
}

/** The household member of a part financed by one (D80): its own, else the first member („Dom”, D21). */
export const financerOf = (p: Pick<Part, 'memberId'>): string => p.memberId ?? HOUSE_MEMBER_ID

/**
 * What household members financed in an operation (D80), by member: money out of the purchases they finance less what
 * comes back of them (a product return). Not a cost of mine – the reports show it apart.
 */
export function financedOf(t: Transaction): Map<string, number> {
  const out = new Map<string, number>()
  if (t.kind !== 'expense') return out
  for (const p of partsOf(t)) if (p.refundable) out.set(financerOf(p), (out.get(financerOf(p)) ?? 0) - p.amount)
  return out
}

/** Split `amount` grosze into `n` parts: equal parts rounded down, the rest in the last one (T3). */
export function splitEvenly(amount: number, parts: number): number[] {
  // Whole parts only (B26): 2,5 parts would lose a half of the amount.
  const n = Math.floor(parts)
  if (n <= 0) return []
  const base = Math.trunc(amount / n)
  return Array.from({ length: n }, (_, i) => (i < n - 1 ? base : amount - base * (n - 1)))
}

// ------------------------------------------------------------------ categories

export interface CategoryIndex {
  byId: ReadonlyMap<string, Category>
  /** Main categories in their order (archived too). */
  mains: Category[]
  /** The main category of a (sub)category; null for an unknown id. */
  mainOf(id: string | null | undefined): Category | null
  /** Whose envelope a category's spending counts against (its main category's setting). */
  envelopeOf(id: string | null | undefined): EnvelopeKind | null
  childrenOf(id: string): Category[]
  /** „Jedzenie · zakupy spożywcze”; an unknown id = „(usunięta kategoria)”. */
  label(id: string | null | undefined): string
}

export function categoryIndex(categories: readonly Category[]): CategoryIndex {
  const byId = new Map(categories.map((c) => [c.id, c]))
  const mainOf = (id: string | null | undefined): Category | null => {
    const c = id ? byId.get(id) : undefined
    if (!c) return null
    return c.parentId ? (byId.get(c.parentId) ?? c) : c
  }
  return {
    byId,
    mains: categories.filter((c) => !c.parentId || !byId.has(c.parentId)),
    mainOf,
    envelopeOf: (id) => envelopeKind(mainOf(id)),
    childrenOf: (id) => categories.filter((c) => c.parentId === id),
    label: (id) => {
      if (!id) return ''
      const c = byId.get(id)
      if (!c) return '(usunięta kategoria)'
      const parent = c.parentId ? byId.get(c.parentId) : undefined
      return parent ? `${parent.name} · ${c.name}` : c.name
    }
  }
}

// ------------------------------------------------------------------ costs and income

const upToMemo = new WeakMap<readonly Transaction[], { day: string; list: readonly Transaction[] }>()

/**
 * The operations dated up to `day` (AP-36, T421: the month in progress counted up to today – an operation dated later is
 * planned, as the balances and the engine see it): the same list when none is later; once per list and day.
 */
export function upToDay(transactions: readonly Transaction[], day: string): readonly Transaction[] {
  const m = upToMemo.get(transactions)
  if (m && m.day === day) return m.list
  const list = transactions.some((t) => t.date > day) ? transactions.filter((t) => t.date <= day) : transactions
  upToMemo.set(transactions, { day, list })
  return list
}

/**
 * Net cost of an operation (grosze, > 0 = a cost, < 0 = a product return): expenses minus product returns, without
 * own transfers, XTB top-ups, purchases a household member finances (D80) and PIT-38 (spec). An expense paid from a
 * goal's money is not a monthly cost either (T24).
 */
export function costOf(t: Transaction): number {
  if (t.kind !== 'expense' || t.goalId) return 0
  if (!t.splits.length) return t.refundable ? 0 : -t.amount || 0
  let mine = 0
  for (const p of partsOf(t)) if (!p.refundable && !p.goalId) mine += p.amount
  return -mine || 0
}

/**
 * Money out of my own lines (grosze ≥ 0): what of a purchase is mine – not a household member's, financed or given
 * (D80, D83). Unlike `costOf` a purchase paid from a goal's money counts: it is still my decision (N5).
 */
export function ownSpent(t: Transaction): number {
  if (t.kind !== 'expense') return 0
  return Math.max(0, -ownLines(t))
}

/**
 * A payment of the cargo (B58, T393, T499): an expense linked to a container that exists. A payment of a container
 * deleted (on another computer, or before 1.5.2) is an ordinary expense – the engine takes it from the energy, so the
 * envelopes count it; another kind with a hidden container link is never a cargo payment.
 */
export const isCargoPayment = (t: { kind?: Transaction['kind']; containerId?: string | null }, containerIds: ReadonlySet<string>): boolean =>
  (t.kind == null || t.kind === 'expense') && t.containerId != null && containerIds.has(t.containerId)

/**
 * What an operation is (1.11.0, D89): its note, then its receipt lines' – the list's „Notatka” as a whole (the hint), the
 * export's column.
 */
export function notesOf(t: Pick<Transaction, 'note' | 'splits'>): string[] {
  return [t.note, ...t.splits.map((s) => s.note)].map((x) => x.trim()).filter(Boolean)
}

// ------------------------------------------------------------------ the captain's log marks

/** A purchase in the quiet hours (D40): only operations with a known time (an import has none). */
export function isNight(t: Pick<Transaction, 'time' | 'kind' | 'amount'>, orders: Pick<Orders, 'quietHours'>): boolean {
  return t.kind === 'expense' && t.amount < 0 && t.time != null && inClockWindow(t.time, orders.quietHours.from, orders.quietHours.to)
}

/**
 * A purchase in the quiet hours confirmed (D40, spec: „potwierdzony zakup w ciszy nocnej” – N10): its time in the
 * window and its short entry in the captain's log. The quick entry asks for both; an operation typed later in Operacje
 * with a night time and no entry is a purchase of the day written down at night – not the game's serious violation.
 * A planned/justified purchase (`impulse === 'plan'`, `explained === true`, or a fixed cargo container payment) with a
 * log entry is an explained necessity, not a quiet-hours violation (N-PC-19).
 */
export function isConfirmedNight(
  t: Pick<Transaction, 'time' | 'kind' | 'amount' | 'logNote'> & { impulse?: Transaction['impulse']; explained?: boolean; containerId?: string | null },
  orders: Pick<Orders, 'quietHours'>
): boolean {
  if (!isNight(t, orders) || t.logNote.trim() === '') return false
  if (t.impulse === 'plan' || t.explained || (t.kind === 'expense' && t.containerId != null)) return false
  return true
}

/**
 * What a confirmed purchase in the quiet hours is for the game (AF-23, T439 – as `isConfirmedNight` with `ownSpent` in
 * `game.ts`): justified (a plan, explained, a cargo payment – N-PC-19), not mine (a household member's purchase, D80 –
 * no violation) or the serious violation.
 */
export function nightVerdict(t: Transaction): 'justified' | 'member' | 'violation' {
  if (t.impulse === 'plan' || t.explained || (t.kind === 'expense' && t.containerId != null)) return 'justified'
  return ownSpent(t) > 0 ? 'violation' : 'member'
}

/**
 * What of a purchase the captain's log asks about (AP-19, T439; grosze ≥ 0): my own lines only – not a household member's,
 * financed or given (D80, D83 – AF-22) – and not what is planned by definition: a cargo payment (rent, an instalment, any
 * container – OP sp. 1) and an ATM withdrawal (the system category „Gotówka”). Lines as `partsOf` makes them (amounts
 * with the operation's sign – money out < 0).
 */
export function impulseAmount(parts: readonly Pick<Part, 'amount' | 'refundable' | 'categoryId' | 'containerId'>[]): number {
  let out = 0
  for (const p of parts) if (!p.refundable && !p.containerId && p.categoryId !== CASH_CATEGORY_ID) out -= p.amount
  return Math.max(0, out)
}

/** A purchase from the threshold (D41) by my own unplanned part (`impulseAmount`, AP-19); 0 – none is (N32). */
const fromThreshold = (own: number, orders: Pick<Orders, 'impulseThreshold'>): boolean => orders.impulseThreshold > 0 && own >= orders.impulseThreshold

/** Its details offer „plan / impuls” (D41): from the threshold, whether the log asks about it or not. */
export function offersImpulse(t: PartsSource & Pick<Transaction, 'kind'>, orders: Pick<Orders, 'impulseThreshold'>): boolean {
  return t.kind === 'expense' && t.amount < 0 && fromThreshold(impulseAmount(partsOf(t)), orders)
}

/**
 * The captain's log asks „plan czy impuls?” (D167 P3): from the threshold, of an unusual purchase only – `unusual`: at a
 * shop not known yet or well above the usual there (`unusualIn`, `calc/shops.ts`) –, never of a goal's money.
 */
export function asksImpulse<T extends PartsSource & Pick<Transaction, 'kind'>>(t: T, orders: Pick<Orders, 'impulseThreshold'>, unusual: (t: T) => boolean): boolean {
  return t.kind === 'expense' && t.amount < 0 && fromThreshold(impulseAmount(partsOf(t).filter((p) => !p.goalId)), orders) && unusual(t)
}
