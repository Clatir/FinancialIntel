/**
 * What the budget knows of a shop (D167): its purchases, what is usual there, the account paid with last, and what a
 * name typed fills in a new entry. A shop is a brand (`brandKeyOf` – a chain in every town is one, the user's merged
 * names too); a name typed for an operation the bank's row joined later („Piekarnia” = „LUBASZKA 12 WARSZAWA”) leads to
 * the bank's brand. One index per list of operations and merged names. Pure.
 */
import type { Transaction } from '../schema/records'
import type { ImportRule } from '../schema'
import type { BrandAliases } from '../import/aliases'
import { ruleTargetOf } from '../import/classify'
import { manualRuleHint, officerHint, type OfficerSource } from '../import/officer'
import { brandKeyOf } from '../operationsView'
import { addDays } from './dates'
import { percentile } from './plan'

/** An expense this many times over the brand's 90th percentile of the year before is unusual (F31 a). */
export const BRAND_FACTOR = 1.5
/** The brand's purchases a year before needed for its usual amount. */
export const BRAND_MIN_HISTORY = 5

/** An expense of mine to look at: a purchase (no member's whole purchase, no payment of a goal), its cost positive. */
export const isPurchase = (t: Transaction): boolean => t.kind === 'expense' && t.amount < 0 && !t.goalId && !t.memberId

export interface ShopIndex {
  /** Each brand's purchases (`isPurchase`), the oldest first. */
  purchases: ReadonlyMap<string, readonly Transaction[]>
  /** Each brand's money out – a member's purchase and a goal's payment too –, the oldest first. */
  paid: ReadonlyMap<string, readonly Transaction[]>
  /** Each brand's first day ever (any expense), the first day of the history (any operation). */
  firstSeen: ReadonlyMap<string, string>
  historyFrom: string | null
  /** The names typed by hand of operations joined with the bank's row: the key of the name → the bank's brand (always one). */
  typed: ReadonlyMap<string, string>
}

const byDay = (a: Transaction, b: Transaction) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id)

const NO_ALIASES: BrandAliases = {}
const indexMemo = new WeakMap<readonly Transaction[], { aliases: BrandAliases; index: ShopIndex }>()

export function shopIndex(transactions: readonly Transaction[], aliases: BrandAliases = NO_ALIASES): ShopIndex {
  const hit = indexMemo.get(transactions)
  if (hit?.aliases === aliases) return hit.index
  const purchases = new Map<string, Transaction[]>()
  const paid = new Map<string, Transaction[]>()
  const firstSeen = new Map<string, string>()
  const typed = new Map<string, string | null>()
  let historyFrom: string | null = null
  const add = (map: Map<string, Transaction[]>, key: string, t: Transaction) => {
    const list = map.get(key)
    if (list) list.push(t)
    else map.set(key, [t])
  }
  for (const t of transactions) {
    if (!historyFrom || t.date < historyFrom) historyFrom = t.date
    if (t.kind !== 'expense') continue
    const key = brandKeyOf(t, aliases)
    if (!key) continue
    const seen = firstSeen.get(key)
    if (!seen || t.date < seen) firstSeen.set(key, t.date)
    if (t.amount < 0) add(paid, key, t)
    if (isPurchase(t)) add(purchases, key, t)
    if (t.bank && t.counterparty.trim()) {
      const own = ruleTargetOf({ counterparty: t.counterparty, title: '' }, aliases).brand
      // A chain's name is its brand already; one name joined with two brands („Kiosk”) says neither.
      if (own.key && !own.brand && own.key !== key) typed.set(own.key, typed.has(own.key) && typed.get(own.key) !== key ? null : key)
    }
  }
  for (const list of purchases.values()) list.sort(byDay)
  for (const list of paid.values()) list.sort(byDay)
  const index: ShopIndex = { purchases, paid, firstSeen, historyFrom, typed: new Map([...typed].filter((x): x is [string, string] => x[1] != null)) }
  indexMemo.set(transactions, { aliases, index })
  return index
}

/** The brand's operations of a map of the index – with those of the bank's brand the name typed stands for. */
function listOf(map: ReadonlyMap<string, readonly Transaction[]>, key: string, index: ShopIndex): readonly Transaction[] {
  const own = map.get(key) ?? []
  const to = index.typed.get(key)
  const joined = to ? (map.get(to) ?? []) : []
  return !joined.length ? own : !own.length ? joined : [...own, ...joined].sort(byDay)
}

/** What is usual at a shop on `date` (F31 a): the 90th percentile of its purchases of the year before; null – fewer than 5. */
export function usualBefore(purchases: readonly Transaction[], date: string): number | null {
  const from = addDays(date, -365)
  const before = purchases.filter((x) => x.date >= from && x.date < date).map((x) => -x.amount)
  return before.length >= BRAND_MIN_HISTORY ? percentile(before, 0.9) : null
}

/** A purchase unlike the others: well above the usual of its shop, or at a shop not known yet (`usual` null). */
export const isUnusual = (cost: number, usual: number | null): boolean => usual == null || cost > usual * BRAND_FACTOR

export type Unusual = (t: Transaction) => boolean
const unusualMemo = new WeakMap<ShopIndex, Unusual>()

/** `isUnusual` of an operation among these (P3) – one function per index; a purchase without a name is of no shop known. */
export function unusualIn(transactions: readonly Transaction[], aliases: BrandAliases = NO_ALIASES): Unusual {
  const index = shopIndex(transactions, aliases)
  let found = unusualMemo.get(index)
  if (!found) {
    // Counted once per operation as it is (the list draws its rows again with every scroll).
    const known = new WeakMap<Transaction, boolean>()
    found = (t) => {
      let is = known.get(t)
      if (is === undefined) {
        const key = brandKeyOf(t, aliases)
        is = isUnusual(-t.amount, key ? usualBefore(listOf(index.purchases, key, index), t.date) : null)
        known.set(t, is)
      }
      return is
    }
    unusualMemo.set(index, found)
  }
  return found
}

/** What the entries read of the shops, by the key of a name typed (`shopKey`). */
export interface ShopFacts {
  /** The account of the latest payment at the shop up to `today` – of the accounts still open. */
  accounts: Record<string, string>
  /** What is usual there today (`usualBefore`); a shop with fewer than 5 purchases a year has none. */
  usual: Record<string, number>
}

const factsMemo = new WeakMap<ShopIndex, { today: string; open: string; facts: ShopFacts }>()

export function shopFacts(transactions: readonly Transaction[], aliases: BrandAliases, today: string, openAccounts: readonly string[]): ShopFacts {
  const index = shopIndex(transactions, aliases)
  const openKey = openAccounts.join('|')
  const hit = factsMemo.get(index)
  if (hit?.today === today && hit.open === openKey) return hit.facts
  const open = new Set(openAccounts)
  const facts: ShopFacts = { accounts: {}, usual: {} }
  for (const key of new Set([...index.paid.keys(), ...index.typed.keys()])) {
    const last = listOf(index.paid, key, index).findLast((t) => t.date <= today && open.has(t.accountId))
    if (last) facts.accounts[key] = last.accountId
    const usual = usualBefore(listOf(index.purchases, key, index), today)
    if (usual != null) facts.usual[key] = usual
  }
  factsMemo.set(index, { today, open: openKey, facts })
  return facts
}

/** The categories used last with each brand (`officerData`) – the names typed by hand lead to the bank's brand too. */
export function withTypedNames(lastByBrand: Readonly<Record<string, string>>, index: ShopIndex): Record<string, string> {
  const out = { ...lastByBrand }
  for (const [key, to] of index.typed) if (!Object.hasOwn(out, key) && Object.hasOwn(lastByBrand, to)) out[key] = lastByBrand[to]!
  return out
}

/** The key of a shop's name typed by hand ('' – none). */
export const shopKey = (name: string, aliases: BrandAliases = NO_ALIASES): string => (name.trim() ? ruleTargetOf({ counterparty: name.trim(), title: '' }, aliases).brand.key : '')

// ------------------------------------------------------------------ a new entry filled from its shop (D1)

/** Where a guessed category comes from: a rule „także dla wpisów ręcznych”, else as the officer knows it. */
export type ShopSource = OfficerSource | 'manual'
export const SHOP_SOURCE_LABEL: Record<ShopSource, string> = { history: 'jak ostatnio', manual: 'z reguły importu', rule: 'z reguły importu', chain: 'ze słownika sklepów' }

export interface ShopKnowledge {
  lastByBrand: Readonly<Record<string, string>>
  accounts: Readonly<Record<string, string>>
  rules: readonly ImportRule[]
  aliases: BrandAliases
  members: ReadonlyArray<{ id: string }>
  /** A category the screen offers (not archived). */
  usable: (categoryId: string) => boolean
}

export interface ShopHint {
  category: { id: string; source: ShopSource } | null
  accountId: string | null
}

/**
 * What the shop of a purchase typed by hand gives it (D1): the account paid with last there, the category – of the rule
 * „także dla wpisów ręcznych”, else as the officer knows it (last time, the import's rule, the chain). `accountId` – the
 * entry's account when the shop has none (a rule may ask for it).
 */
export function shopHint(e: { counterparty: string; title?: string; amount?: number | null; accountId: string; accountByHand?: boolean; direction?: 'in' | 'out' }, know: ShopKnowledge): ShopHint {
  const key = shopKey(e.counterparty, know.aliases)
  const known = key && Object.hasOwn(know.accounts, key) ? know.accounts[key]! : null
  const accountId = e.accountByHand ? e.accountId : (known ?? e.accountId)
  const entry = { counterparty: e.counterparty.trim(), amount: e.amount || null, accountId }
  const rule = manualRuleHint({ ...entry, title: e.title ?? '', direction: e.direction ?? 'out' }, know)
  if (rule?.categoryId) return { category: { id: rule.categoryId, source: 'manual' }, accountId: known }
  const guess = officerHint(entry, know, know)
  return { category: guess && { id: guess.categoryId, source: guess.source }, accountId: known }
}

/** Who filled the category and the account of a new entry: the shop (its source), the user ('hand'), nobody yet (null). */
export interface ShopFill {
  category: ShopSource | 'hand' | null
  account: 'history' | 'hand' | null
  /** The account of an entry whose shop is not known: the one it started on. */
  baseAccount: string
  /** The shop (`shopKey`) whose tile or repeated entry gave both: they stay as given while it is the entry's shop. */
  given?: string
}

export const noFill = (baseAccount: string): ShopFill => ({ category: null, account: null, baseAccount })

/**
 * The category and the account following the shop (D1; `shop` – the key of the name typed): what the user chose stays; what
 * the shop gave changes with it – and goes with an unknown one.
 */
export function followShop(now: { categoryId: string | null; accountId: string }, fill: ShopFill, hint: ShopHint, shop: string): { categoryId: string | null; accountId: string; fill: ShopFill } {
  if (fill.given === shop) return { categoryId: now.categoryId, accountId: now.accountId, fill }
  const category = fill.category === 'hand' ? { id: now.categoryId, source: 'hand' as const } : (hint.category ?? { id: null, source: null })
  const account = fill.account === 'hand' ? { id: now.accountId, source: 'hand' as const } : hint.accountId ? { id: hint.accountId, source: 'history' as const } : { id: fill.baseAccount, source: null }
  return { categoryId: category.id, accountId: account.id, fill: { category: category.source, account: account.source, baseAccount: fill.baseAccount } }
}

/** An income's: a shop's hints are of purchases only. */
export const NO_HINT: ShopHint = { category: null, accountId: null }
