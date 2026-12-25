/** The quick entry's templates (F7): what „Powtórz ostatni” and the template buttons fill. Pure. */
import type { QuickTemplate } from '../api'
import type { BrandAliases } from '../import/aliases'
import { isAtmOperation, isFeeOperation, isTransferOperation, ruleTargetOf } from '../import/classify'
import { operationName, readableName } from '../import/names'
import { brandTargetOf } from '../operationsView'
import { CASH_CATEGORY_ID } from '../schema/budget'
import type { Scheduled, Transaction } from '../schema/records'
import { addDays } from './dates'
import { partsOf } from './operations'
import { shopIndex, type ShopIndex } from './shops'
import { CASH_REPAY_TITLE, memberPartLines, type MemberPartLine, type SurplusAs, type SurplusInput } from './household'

/**
 * The rest of a household member's money beyond what they owe, still to be called income or their advance (D80 b, AP-19 –
 * SW sp. 3, T439): a member „pytaj” is asked – no answer is given beforehand, so the quick entry does not save until
 * it is chosen; 0 – nothing to ask (an answer remembered, chosen in the window, or all of it repays what they owe).
 */
export function restToChoose(amount: number, member: { owed: number; inflow: string } | undefined, chosen: boolean): number {
  if (!member || member.inflow !== 'ask' || chosen) return 0
  return Math.max(0, amount - Math.max(0, member.owed))
}

/**
 * The sender's own part of a member's inflow in the quick entry (D81, D100): the amount less the others' parts in it
 * („w tym za …” – `shares`) and the part repaying a loan (`loan`) – as the operation's lines save it. What they owe comes
 * out of it first, a member „pytaj” chooses what is left (`restToChoose`). Below 0 – the parts are over the amount.
 */
export function senderOwn(amount: number, senderId: string, members: ReadonlyArray<{ id: string; via?: string | null }>, shares: Readonly<Record<string, number>>, loan: number): number {
  return amount - members.filter((m) => m.via === senderId).reduce((a, m) => a + Math.max(0, shares[m.id] ?? 0), 0) - Math.max(0, loan)
}

/** A member as the quick entry knows them (`QuickData.members`). */
type QuickMember = { id: string; owed: number; inflow: string }
/** A member's surplus „as” chosen in the quick entry's „W tym za” (D102). */
export type QuickShareAs = Readonly<Record<string, { as: SurplusAs; chosen: boolean } | undefined>>

/** A member's surplus „as” in the quick entry: chosen in the window, else their setting (D80 b); null – „pytaj”. */
export function quickShareAs(m: QuickMember, chosen: QuickShareAs): SurplusAs | null {
  return chosen[m.id]?.as ?? (m.inflow === 'ask' ? null : m.inflow === 'advance' ? 'advance' : 'income')
}

/**
 * The quick entry's „W tym za” as the split of 1.19.0 sees it (D102, `surplusView`): a line of each member passing money
 * through the sender – their part typed, else their whole debt (what „po równo” and „proporcjonalnie do długów” start
 * from) – with `advance` of their surplus „as” (T521: a member „zaliczka” by their setting keeps it through „po równo”),
 * and the part repaying a loan when its amount is typed (`loan` – one not typed takes what the others leave, after the
 * split). null – nothing to split (not a member's inflow, nobody through them).
 */
export function quickSurplusInput(
  q: { amount: number; payerId: string | null; payerAdvance: boolean; loan: { id: string; amount: number } | null },
  through: readonly QuickMember[],
  members: readonly QuickMember[],
  shares: Readonly<Record<string, number>>,
  chosen: QuickShareAs
): SurplusInput | null {
  if (!q.payerId || !through.length || q.amount <= 0) return null
  const line = { categoryId: null, refundable: false, note: '' }
  return {
    amount: q.amount,
    payerId: q.payerId,
    payerAdvance: q.payerAdvance,
    splits: [
      ...through.map((m) => ({ ...line, id: m.id, amount: shares[m.id] ?? Math.max(0, m.owed), memberId: m.id, advance: quickShareAs(m, chosen) === 'advance' })),
      ...(q.loan && q.loan.amount > 0 ? [{ ...line, id: `loan:${q.loan.id}`, amount: q.loan.amount, memberId: null, advance: false, loanId: q.loan.id }] : [])
    ],
    owed: (id) => members.find((m) => m.id === id)?.owed ?? 0,
    defaultAs: (id) => {
      const m = members.find((x) => x.id === id)
      return m ? quickShareAs(m, chosen) : 'income'
    }
  }
}

/**
 * The quick entry's „W tym za” parts as saved (D81, D102 – `memberPartLines`): each member's debt repaid first, what is
 * beyond it their surplus with its „as” – remembered for a member „pytaj” when chosen in the window (`advanceChosen`).
 */
export function quickPartLines(through: readonly QuickMember[], shares: Readonly<Record<string, number>>, chosen: QuickShareAs): Array<MemberPartLine & { memberId: string; advanceChosen: boolean }> {
  return through.flatMap((m) => memberPartLines(shares[m.id] ?? 0, m.owed, quickShareAs(m, chosen)).map((l) => ({ memberId: m.id, ...l, advanceChosen: !!chosen[m.id]?.chosen })))
}

/**
 * A receipt's parts with the first one taking what the others leave of `total` (D2): the part marked `rest` – until its
 * amount is typed by hand. Grosze ≥ 0: parts over the receipt leave it 0 (the window says how much is over).
 */
export function withRest<L extends { amount: number; rest?: boolean }>(lines: readonly L[], total: number): readonly L[] {
  const at = lines.findIndex((l) => l.rest)
  if (at < 0) return lines
  const amount = Math.max(0, total - lines.reduce((a, l, i) => a + (i === at ? 0 : l.amount), 0))
  return lines[at]!.amount === amount ? lines : lines.map((l, i) => (i === at ? { ...l, amount } : l))
}

/** The shops offered with one tap (D167 W2): the most frequent of the last days, a chain once. */
export const QUICK_TEMPLATES = 5
export const QUICK_TEMPLATE_DAYS = 60

const NO_ALIASES: BrandAliases = {}

type Templates = { last: QuickTemplate | null; templates: QuickTemplate[] }
const recentMemo = new WeakMap<readonly Transaction[], { today: string; aliases: BrandAliases; found: Templates }>()

/** Typed later (the id breaks a tie). */
const newer = (a: Transaction, b: Transaction) => a.createdAt > b.createdAt || (a.createdAt === b.createdAt && a.id > b.id)

const templateOf = (t: Transaction): QuickTemplate => ({
  kind: t.kind === 'income' ? 'income' : t.refundable ? 'refundable' : 'expense',
  amount: Math.abs(t.amount),
  counterparty: t.counterparty,
  categoryId: t.kind === 'income' ? null : t.categoryId,
  accountId: t.accountId,
  // Whose money it was, as the quick entry writes it (D80, D83): a member's purchase or gift, a member's income.
  memberId: t.refundable || t.kind === 'income' ? t.memberId : null,
  gift: !!t.refundable && !!t.gift,
  advance: t.kind === 'income' && !!t.memberId && t.advance
})

const NO_IDS: ReadonlySet<string> = new Set()

/**
 * An operation the user typed (AP-20, SW sp. 8 – T441): a purchase or an income of the quick entry or the editor, with its
 * amount. No record says who made it, so the ones the app writes itself are told by their kind and known fields: the
 * bank's (`bank` – an import, a hand-typed one joined with its row too); a balance's correction, the Portfel XTB
 * operation of a docking, a transfer („Zaplanuj przelew własny”, a join), a loan's operations and a tax – not a purchase
 * nor an income (`correction`, `trading`, `transfer`, `loan`, `tax`); a cargo payment („Zapłacone”, a loan's installment –
 * `containerId`); a member's repayment in cash (`CASH_REPAY_TITLE`); a buoy's „Wykonaj teraz” (`byBuoy` – the operations
 * of the buoys' days done). An empty draft says nothing either.
 */
export function typedByHand(t: Transaction, byBuoy: ReadonlySet<string> = NO_IDS): boolean {
  if (t.bank || t.amount === 0 || (t.kind !== 'expense' && t.kind !== 'income') || t.containerId != null) return false
  if (t.kind === 'income' && t.title.startsWith(CASH_REPAY_TITLE)) return false
  return !byBuoy.has(t.id)
}

type BuoyDays = Pick<Scheduled, 'done'>
const NO_BUOYS: readonly BuoyDays[] = []
const accountMemo = new WeakMap<readonly Transaction[], { scheduled: readonly BuoyDays[]; newest: ReadonlyMap<string, Transaction> }>()

/** Each account's operation typed by hand latest (`typedByHand`) – once per list of operations and of buoys. */
function newestTypedOf(transactions: readonly Transaction[], scheduled: readonly BuoyDays[]): ReadonlyMap<string, Transaction> {
  const hit = accountMemo.get(transactions)
  if (hit && hit.scheduled === scheduled) return hit.newest
  const byBuoy = new Set<string>()
  for (const b of scheduled) for (const id of Object.values(b.done)) if (id) byBuoy.add(id)
  const newest = new Map<string, Transaction>()
  for (const t of transactions) {
    if (!typedByHand(t, byBuoy)) continue
    const was = newest.get(t.accountId)
    if (!was || newer(t, was)) newest.set(t.accountId, t)
  }
  accountMemo.set(transactions, { scheduled, newest })
  return newest
}

/**
 * The account used last in the folder (AP-20, AP-28, SW sp. 8): the account of the operation typed by hand latest
 * (`typedByHand`; its creation – on any computer of the folder), so the second computer and a new one propose it too.
 * `scheduled` – the buoys, whose „Wykonaj teraz” operations do not count; `open` – the accounts still open (one closed
 * since – the latest of the open ones). null – none typed.
 */
export function lastAccountOf(transactions: readonly Transaction[], scheduled: readonly BuoyDays[] = NO_BUOYS, open?: ReadonlySet<string>): string | null {
  let last: Transaction | null = null
  for (const [id, t] of newestTypedOf(transactions, scheduled)) if ((!open || open.has(id)) && (!last || newer(t, last))) last = t
  return last?.accountId ?? null
}

/**
 * A purchase of mine at a shop (W2) – typed or imported: no fixed fee (`containerId`), no member's whole purchase, no cash
 * withdrawal, no bank's fee. A transfer of the bank („PRZELEW”, „BLIK P2P”) is no shop, unless the entry it joined was
 * named by the user („Korepetycje” – their name, not the bank's).
 */
function shopPurchase(t: Transaction, aliases: BrandAliases): boolean {
  if (t.kind !== 'expense' || t.amount >= 0 || t.categoryId === CASH_CATEGORY_ID) return false
  const parts = partsOf(t)
  if (parts.some((p) => p.containerId) || parts.every((p) => p.refundable)) return false
  const op = t.bank?.operation ?? ''
  if (isAtmOperation(op) || isFeeOperation(op)) return false
  return !isTransferOperation(op, 'out') || namedByUser(t, aliases)
}

/** An operation of the bank under the user's own name: its brand is not the one the bank's name gives. */
const namedByUser = (t: Transaction, aliases: BrandAliases): boolean =>
  !!t.counterparty.trim() && ruleTargetOf({ counterparty: t.counterparty, title: t.title, operation: t.bank?.operation }, aliases).brand.key !== brandTargetOf(t, aliases).brand.key

/** My category of the purchase: its own, a receipt's – of the most money (no member's part). */
function ownCategory(t: Transaction): string | null {
  const by = new Map<string, number>()
  for (const p of partsOf(t)) if (!p.refundable && p.categoryId) by.set(p.categoryId, (by.get(p.categoryId) ?? 0) - p.amount)
  return [...by].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null
}

/** The most frequent of `newestFirst`; as many of two – the newer one. */
function mostOf(newestFirst: ReadonlyArray<string | null>): string | null {
  const n = new Map<string, number>()
  for (const x of newestFirst) if (x) n.set(x, (n.get(x) ?? 0) + 1)
  return [...n].reduce<[string, number] | null>((best, x) => (!best || x[1] > best[1] ? x : best), null)?.[0] ?? null
}

/**
 * The shops I buy at most often (W2): up to 5 brands of the last 60 days, the most purchases first (as many – the latest);
 * typed and imported alike. Named as the chain, else as the user typed it, else as the bank writes it; the category and the
 * account – the most frequent there of these days, the amount – of the latest purchase.
 */
function shopTemplates(transactions: readonly Transaction[], today: string, aliases: BrandAliases, typed: ShopIndex['typed']): QuickTemplate[] {
  const from = addDays(today, -QUICK_TEMPLATE_DAYS)
  const shops = new Map<string, Transaction[]>()
  for (const t of transactions) {
    if (t.date < from || t.date > today || !shopPurchase(t, aliases)) continue
    const own = brandTargetOf(t, aliases).brand.key
    if (!own) continue
    const key = typed.get(own) ?? own
    const list = shops.get(key)
    if (list) list.push(t)
    else shops.set(key, [t])
  }
  const later = (a: Transaction, b: Transaction) => (a.date !== b.date ? (a.date > b.date ? -1 : 1) : newer(a, b) ? -1 : 1)
  return [...shops.values()]
    .map((list) => list.sort(later))
    .sort((a, b) => b.length - a.length || later(a[0]!, b[0]!))
    .slice(0, QUICK_TEMPLATES)
    .map((list) => {
      const last = list[0]!
      const byHand = list.find((t) => t.counterparty.trim() && (!t.bank || namedByUser(t, aliases)))
      return {
        kind: 'expense',
        amount: -last.amount,
        counterparty: brandTargetOf(last, aliases).brand.brand?.label ?? (byHand?.counterparty.trim() || readableName(operationName(last))),
        categoryId: mostOf(list.map(ownCategory)),
        accountId: mostOf(list.map((t) => t.accountId))!,
        memberId: null,
        gift: false,
        advance: false
      }
    })
}

/**
 * What the quick entry offers with one tap (F7): the operation typed by hand last („Powtórz ostatni” – one line: a split
 * receipt or a shared purchase is no template) and the shops bought at most often (`shopTemplates`). Once per list, day and
 * merged names; `index` – the shops' index of the same operations counted already.
 */
export function quickTemplates(transactions: readonly Transaction[], today: string, aliases: BrandAliases = NO_ALIASES, index?: ShopIndex): Templates {
  const hit = recentMemo.get(transactions)
  if (hit?.today === today && hit.aliases === aliases) return hit.found
  let last: Transaction | null = null
  for (const t of transactions) {
    if (t.bank || t.splits.length || (t.kind !== 'expense' && t.kind !== 'income') || t.amount === 0) continue
    if (!last || newer(t, last)) last = t
  }
  const found: Templates = { last: last ? templateOf(last) : null, templates: shopTemplates(transactions, today, aliases, (index ?? shopIndex(transactions, aliases)).typed) }
  recentMemo.set(transactions, { today, aliases, found })
  return found
}

/**
 * The account a new entry starts on (the editor, Ctrl+N and the quick entry – AP-20, AP-28, SW sp. 8): the account used
 * last in the folder (`lastAccountOf` – an open one), so a new computer and the second one start where the budget is;
 * none typed by hand yet – the one used last on this computer (`mine`), else the first open one.
 */
export function entryAccount(accounts: ReadonlyArray<{ id: string }>, mine: string | null, transactions: readonly Transaction[], scheduled: readonly BuoyDays[] = NO_BUOYS): string | null {
  const open = new Set(accounts.map((a) => a.id))
  return lastAccountOf(transactions, scheduled, open) ?? (mine && open.has(mine) ? mine : null) ?? accounts[0]?.id ?? null
}
