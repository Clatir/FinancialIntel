/**
 * The officer's category for a counterparty (1.5.1, F8, T168): what the budget knows of its brand – a chain in every
 * town and shop is one key („Biedronka” typed = „BIEDRONKA 1234 WARSZAWA” of the bank), the user's merged names too:
 * 1. the category used last with the brand (operations typed or imported),
 * 2. the user's rule of the import for it (exact, contains, keyword),
 * 3. the chain dictionary's category.
 */
import type { BrandAliases } from './aliases'
import { keywordIn } from './brands'
import { dictionaryPlace, findRule, hintFor, inUse, isFeeOperation, keywordText, ruleTargetOf, tellsWho, usesOf, type BrandHistory, type CategoryUse, type Direction, type InflowUse } from './classify'
import { operationName, readableName } from './names'
import { CASH_CATEGORY_ID, defaultCategoryId, HOUSE_MEMBER_ID, type ImportRule, type Share, type Transaction } from '../schema'
import { addDays } from '../calc/dates'
import { partsOf, type CategoryIndex } from '../calc/operations'
import { shareOf } from '../calc/share'
import { financeLabelInline } from '../financeWords'

export interface OfficerData {
  /** The category used last with each brand key (and each name's key), expenses only. */
  lastByBrand: Record<string, string>
  /** The counterparties used most of late, one per brand: the chain's name, else the latest one used. */
  counterparties: string[]
}

/** The latest operations the officer reads (W15: a cap, the newest first). */
const READ = 2000

type Target = ReturnType<typeof ruleTargetOf>
/** Each operation's brand, read once per version of it and of the merged names (records are never changed in place). */
const targets = new WeakMap<object, { aliases: BrandAliases; value: Target }>()

/** What an operation's brand is looked up by: the bank's name of it (the import reads its rows so), else its own. */
export function officerTarget(t: Pick<Transaction, 'bank' | 'counterparty' | 'title'>, aliases: BrandAliases): Target {
  const hit = targets.get(t)
  if (hit?.aliases === aliases) return hit.value
  const value = ruleTargetOf({ counterparty: t.bank ? t.bank.counterparty : t.counterparty, title: t.title, operation: t.bank?.operation, bankName: t.bank?.bankName }, aliases)
  targets.set(t, { aliases, value })
  return value
}

/**
 * The newest `n` of `xs` by day, then creation (then `tie` – one import's operations are created at once) – one pass for
 * the day they start from, a sort of those only (150k folders).
 */
function newest(xs: readonly Transaction[], n: number, tie: (a: Transaction, b: Transaction) => number = () => 0): Transaction[] {
  const perDay = new Map<string, number>()
  for (const t of xs) perDay.set(t.date, (perDay.get(t.date) ?? 0) + 1)
  let from = ''
  let count = 0
  for (const day of [...perDay.keys()].sort().reverse()) {
    from = day
    count += perDay.get(day)!
    if (count >= n) break
  }
  return xs
    .filter((t) => t.date >= from)
    .sort((a, b) => (a.date !== b.date ? (a.date < b.date ? 1 : -1) : a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : tie(a, b)))
    .slice(0, n)
}

/** The same order whatever the list's – in the window, the Worker and after a restart. */
const byId = (a: Transaction, b: Transaction): number => (a.id < b.id ? 1 : a.id > b.id ? -1 : 0)

export function officerData(transactions: readonly Transaction[], aliases: BrandAliases): OfficerData {
  const txs = newest(
    transactions.filter((t) => t.kind === 'expense' && (t.counterparty.trim() || t.bank?.counterparty)),
    READ
  )
  const lastByBrand: Record<string, string> = {}
  // The chain's name, else the latest name typed by hand, else the bank's latest one as a person writes it (AP-20).
  const uses = new Map<string, { name: string; typed: boolean; n: number }>()
  for (const t of txs) {
    const { target, brand } = officerTarget(t, aliases)
    if (!target.brand && !target.key) continue
    if (t.categoryId) for (const k of [target.brand, target.key]) if (k && !lastByBrand[k]) lastByBrand[k] = t.categoryId
    const key = target.brand || target.key
    const typed = !t.bank && !!t.counterparty.trim()
    const u = uses.get(key)
    if (u) {
      u.n++
      if (typed && !u.typed && !brand.brand) Object.assign(u, { name: t.counterparty.trim(), typed: true })
    } else uses.set(key, { name: brand.brand?.label ?? (typed ? t.counterparty.trim() : readableName(operationName(t))), typed, n: 1 })
  }
  return {
    lastByBrand,
    counterparties: [...uses.values()]
      .filter((u) => u.name)
      .sort((a, b) => b.n - a.n)
      .slice(0, 40)
      .map((u) => u.name)
  }
}

// ------------------------------------------------------------------ the history the import decides by (D3)

const histories = new WeakMap<readonly Transaction[], { aliases: BrandAliases; value: BrandHistory }>()

/** An operation an import made as it is still – not typed by hand, joined or settled since: its decision may be the import's alone. */
const madeByImport = (t: Transaction): boolean => !!t.bank && t.createdAt === t.bank.importedAt

/**
 * What the operations say of each brand (D3, T991, T992 – `classify.ts` `pastCategory`, `pastInflow`), under the same
 * keys as `lastByBrand`: of the newest expenses – never a payment of a fixed cost, a receipt of more categories, a
 * product return nor one without a category (they tell nothing of the shop's category) – and of the newest inflows.
 * Once per list. A bank's expense of the dictionary's own category is the dictionary's: the user's „yes” to it cannot be
 * told from no answer (the same category either way).
 */
export function brandHistory(transactions: readonly Transaction[], aliases: BrandAliases): BrandHistory {
  const memo = histories.get(transactions)
  if (memo?.aliases === aliases) return memo.value
  const out = new Map<string, CategoryUse[]>()
  const spent = (t: Transaction) => t.amount < 0 && t.kind !== 'correction' && !t.containerId && (t.kind !== 'expense' || (!!t.categoryId && (!t.splits.length || !!shareOf(t))))
  for (const t of newest(transactions.filter(spent), READ, byId)) {
    const keys = keysTelling(t, aliases)
    if (!keys.length) continue
    const { target, brand } = officerTarget(t, aliases)
    const said = dictionaryPlace(target, brand)
    const given = said ? defaultCategoryId(said.place[0], said.place[1]) : null
    const word = said?.byTitle ? given : null
    const categoryId = t.kind === 'expense' ? t.categoryId : null
    // A bank's operation of the dictionary's own category – made by the import, or typed by hand and given it when joined (T995).
    const own = categoryId !== null && categoryId !== (t.bank ? given : word)
    for (const k of keys) {
      const uses = out.get(k)
      if (!uses) out.set(k, [{ categoryId, own, word }])
      else if (uses.filter((u) => u.categoryId === categoryId && u.word === word).length < 2) uses.push({ categoryId, own, word })
    }
  }
  const back = new Map<string, InflowUse[]>()
  for (const t of newest(transactions.filter((t) => t.amount > 0 && t.kind !== 'correction' && !t.containerId), READ, byId)) {
    const use = inflowUse(t)
    for (const k of keysTelling(t, aliases)) {
      const uses = back.get(k)
      if (!uses) back.set(k, [use])
      else if (uses.length < 2) uses.push(use)
    }
  }
  const value: BrandHistory = { out, in: back }
  histories.set(transactions, { aliases, value })
  return value
}

/** The keys an operation's name is remembered by (its brand's, its own); none – the name tells nobody (`tellsWho`). */
function keysTelling(t: Transaction, aliases: BrandAliases): string[] {
  const { target, brand } = officerTarget(t, aliases)
  if (!tellsWho({ counterparty: t.bank ? t.bank.counterparty : t.counterparty, operation: t.bank?.operation }, brand)) return []
  return [...new Set([target.brand, target.key])].filter(Boolean)
}

/** An inflow as its sender's next one is decided by it (D3, T992). */
function inflowUse(t: Transaction): InflowUse {
  // Someone else's money or parts in it: their settlements decide each time.
  const plain = !t.memberId && !t.refundable && !t.splits.length && !t.repaid
  const kind = plain && (t.kind === 'income' || t.kind === 'transfer' || (t.kind === 'expense' && t.categoryId)) ? t.kind : null
  return {
    kind,
    categoryId: kind === 'expense' ? t.categoryId : null,
    counterAccountId: kind === 'transfer' ? t.counterAccountId : null,
    decided: t.kind !== 'income' || !madeByImport(t)
  }
}

export type OfficerSource = 'history' | 'rule' | 'chain'
export const OFFICER_SOURCE_LABEL: Record<OfficerSource, string> = { history: 'jak ostatnio', rule: 'reguła importu', chain: 'sieć ze słownika' }

/**
 * The category for an expense of `o` (a name typed, or an operation's bank data); `usable` = a category the screen
 * offers (not archived). null = the officer knows nothing.
 */
export function officerHint(
  o: { counterparty: string; title?: string; operation?: string; bankName?: string; amount?: number | null; accountId?: string | null },
  data: Pick<OfficerData, 'lastByBrand'>,
  ctx: { rules: readonly ImportRule[]; aliases: BrandAliases; usable: (categoryId: string) => boolean }
): { categoryId: string; source: OfficerSource } | null {
  if (!o.counterparty.trim() && !o.operation) return null
  const { target, brand } = ruleTargetOf({ counterparty: o.counterparty.trim(), title: o.title ?? '', operation: o.operation, bankName: o.bankName }, ctx.aliases)
  for (const k of [target.brand, target.key]) {
    const last = k ? data.lastByBrand[k] : undefined
    if (last && ctx.usable(last)) return { categoryId: last, source: 'history' }
  }
  // The entry's amount and account (AP-45): a rule's conditions of them (unknown – 0 zł not typed yet – do not hold).
  const rule = findRule(ctx.rules, target, 'out', o.amount || undefined, o.accountId)
  if (rule?.kind === 'expense' && rule.categoryId && ctx.usable(rule.categoryId)) return { categoryId: rule.categoryId, source: 'rule' }
  const place = brand.brand?.category
  const chain = place ? defaultCategoryId(place[0], place[1]) : null
  if (chain && ctx.usable(chain)) return { categoryId: chain, source: 'chain' }
  return null
}

// ------------------------------------------------------------------ a few categories to choose from (D3, T993)

/** Where a hinted category comes from: the shop's history, a rule, the chain, a keyword, the bank's category, the most used ones. */
export type HintReason = 'history' | 'rule' | 'brand' | 'keyword' | 'bank' | 'frequent'
export interface CategoryHint {
  categoryId: string
  reason: HintReason
  /** Where from, for the screen („jak ostatnio”, „słowo „pizzeria” w tytule”). */
  text: string
}

/** What the hints read of the budget's operations (`buildHintIndex`). */
export interface HintIndex {
  history: BrandHistory
  /** The categories used in the last 60 days, the most often first: of money out, of money back (product returns). */
  frequent: Record<Direction, readonly string[]>
}

const FREQUENT_DAYS = 60
const hintIndexes = new WeakMap<readonly Transaction[], { aliases: BrandAliases; today: string; value: HintIndex }>()

/** The hints' index of a list of operations – once per list, merged names and day (a list of a hundred rows reads it a hundred times). */
export function buildHintIndex(transactions: readonly Transaction[], aliases: BrandAliases, today: string): HintIndex {
  const memo = hintIndexes.get(transactions)
  if (memo?.aliases === aliases && memo.today === today) return memo.value
  const value: HintIndex = { history: brandHistory(transactions, aliases), frequent: frequentOf(transactions, today) }
  hintIndexes.set(transactions, { aliases, today, value })
  return value
}

/** The user's most used categories of late – without the fixed costs' payments and the cash (nobody chooses them for a shop). */
function frequentOf(transactions: readonly Transaction[], today: string): HintIndex['frequent'] {
  const from = addDays(today, -FREQUENT_DAYS)
  const used: Record<Direction, Map<string, { n: number; last: string }>> = { out: new Map(), in: new Map() }
  for (const t of transactions) {
    if (t.date < from || t.date > today || t.kind !== 'expense' || t.containerId || !t.amount) continue
    const of = used[t.amount < 0 ? 'out' : 'in']
    for (const id of new Set(t.splits.length ? partsOf(t).map((p) => p.categoryId) : [t.categoryId])) {
      if (!id || id === CASH_CATEGORY_ID) continue
      const u = of.get(id)
      if (!u) of.set(id, { n: 1, last: t.date })
      else {
        u.n++
        if (t.date > u.last) u.last = t.date
      }
    }
  }
  const sorted = (m: Map<string, { n: number; last: string }>) => [...m].sort(([a, x], [b, y]) => y.n - x.n || y.last.localeCompare(x.last) || a.localeCompare(b)).map(([id]) => id)
  return { out: sorted(used.out), in: sorted(used.in) }
}

/** What the hints are asked for: a row of a file (`MbankRow` fits), an operation (`hintEntryOf`), an entry being typed. */
export interface HintEntry {
  counterparty: string
  title?: string
  /** The bank's type of operation. */
  operation?: string
  bankName?: string
  /** The bank's own category (its name). */
  category?: string
  /** Grosze, signed: above zero – money back; none yet – a purchase. */
  amount?: number | null
  accountId?: string | null
}

/** An operation as the hints read it: by the bank's name of it, as the import does. */
export const hintEntryOf = (t: Pick<Transaction, 'bank' | 'counterparty' | 'title' | 'amount' | 'accountId'>): HintEntry => ({
  counterparty: t.bank ? t.bank.counterparty : t.counterparty,
  title: t.title,
  operation: t.bank?.operation,
  bankName: t.bank?.bankName,
  category: t.bank?.category,
  amount: t.amount,
  accountId: t.accountId
})

/**
 * Up to `limit` different categories to choose from for an expense, the best first (D3, T993): the last ones of the shop
 * (both, when its two last differ), the user's rule, the chain, a keyword of the name, then of the title, the bank's
 * category, and – when these are too few – the user's most used ones. A word of a transfer's title („KOLACJA” to a
 * friend) comes before the categories of that person's other payments, as in the import. Only categories in use.
 */
export function categoryHints(o: HintEntry, index: HintIndex, ctx: { rules: readonly ImportRule[]; aliases: BrandAliases; categories: CategoryIndex }, limit = 3): CategoryHint[] {
  const { target, brand } = ruleTargetOf({ counterparty: o.counterparty.trim(), title: o.title ?? '', operation: o.operation, bankName: o.bankName }, ctx.aliases)
  const out: CategoryHint[] = []
  const add = (categoryId: string | null, reason: HintReason, text: string) => {
    if (out.length < limit && inUse(categoryId, ctx.categories) && !out.some((h) => h.categoryId === categoryId)) out.push({ categoryId, reason, text })
  }
  const uses = tellsWho(o, brand) ? usesOf(index.history.out, target, (u) => inUse(u.categoryId, ctx.categories)) : []
  const inName = keywordIn(target.name)
  const inTitle = keywordIn(target.title)
  const chain = brand.brand?.category
  const titleWord = inTitle && !inName && !chain ? defaultCategoryId(...inTitle.keyword.category) : null
  const addTitle = () => inTitle && add(defaultCategoryId(...inTitle.keyword.category), 'keyword', `słowo „${keywordText(o.title ?? '', inTitle)}” w tytule`)
  if (titleWord) {
    for (const u of uses) if (u.own && u.word === titleWord) add(u.categoryId, 'history', 'jak ostatnio')
    addTitle()
  }
  for (const u of uses) add(u.categoryId, 'history', 'jak ostatnio')
  const back = (o.amount ?? 0) > 0
  // The entry's amount and account (AP-45): a rule's conditions of them. Money back – its own rule, else the purchases'.
  for (const direction of back ? (['in', 'out'] as const) : (['out'] as const)) {
    const rule = findRule(ctx.rules, target, direction, o.amount || undefined, o.accountId)
    if (rule?.kind === 'expense') add(rule.categoryId, 'rule', 'Twoja reguła')
  }
  if (chain) add(defaultCategoryId(...chain), 'brand', 'znana sieć')
  if (inName) add(defaultCategoryId(...inName.keyword.category), 'keyword', `słowo „${keywordText(o.counterparty, inName)}” w nazwie`)
  addTitle()
  // A bank's fee: never the bank's own category of it (AP-34).
  if (o.category && !isFeeOperation(o.operation ?? '')) add(hintFor(o.category, ctx.categories), 'bank', 'kategoria mBanku')
  for (const id of index.frequent[back ? 'in' : 'out']) {
    if (out.length >= limit) break
    add(id, 'frequent', 'często wybierana')
  }
  return out
}

// ------------------------------------------------------------------ rules for the entries typed by hand (AP-45)

const manualMemo = new WeakMap<readonly ImportRule[], ImportRule[]>()
/** The rules „także dla wpisów ręcznych” (`manual`), in their order – once per list. */
export function manualRules(rules: readonly ImportRule[]): readonly ImportRule[] {
  let out = manualMemo.get(rules)
  if (!out) manualMemo.set(rules, (out = rules.filter((r) => r.manual === true)))
  return out
}

/** An expense typed by hand as a rule reads it (the quick entry, the operation's editor). */
export interface ManualEntry {
  counterparty: string
  /** The title (the quick entry's note). */
  title?: string
  /** 'out' – a purchase, 'in' – its product return. */
  direction: 'in' | 'out'
  /** Grosze, with or without the sign; absent – a rule's condition of the amount does not hold. */
  amount?: number | null
  accountId?: string | null
}

/**
 * What a rule for the entries typed by hand proposes to an expense (AP-45, T470): its category (one the screen offers)
 * and who pays – me, a household member (their gift), several people. Accepted by the user, never written by itself.
 */
export interface RuleHint {
  rule: ImportRule
  /** null – the rule's category is not offered (archived since): the entry keeps its own. */
  categoryId: string | null
  /** false – the rule's „who pays” names a member gone since: the entry keeps its own. */
  pays: boolean
  refundable: boolean
  memberId: string | null
  gift: boolean
  share: Share | null
}

/**
 * The rule „także dla wpisów ręcznych” of an expense – once its name or title is typed, the first in the order of the
 * import (`findRule`) – and what it proposes; null = none, or nothing to propose (a rule of another kind; its category
 * archived and its member gone).
 */
export function manualRuleHint(
  e: ManualEntry,
  ctx: { rules: readonly ImportRule[]; aliases: BrandAliases; usable: (categoryId: string) => boolean; members: ReadonlyArray<{ id: string }> }
): RuleHint | null {
  const rules = manualRules(ctx.rules)
  if (!rules.length || (!e.counterparty.trim() && !e.title?.trim())) return null
  const { target } = ruleTargetOf({ counterparty: e.counterparty.trim(), title: e.title ?? '' }, ctx.aliases)
  const rule = findRule(rules, target, e.direction, e.amount ?? undefined, e.accountId)
  if (rule?.kind !== 'expense') return null
  const active = (id: string | null) => ctx.members.some((x) => x.id === (id ?? HOUSE_MEMBER_ID))
  const categoryId = rule.categoryId && ctx.usable(rule.categoryId) ? rule.categoryId : null
  const share = !rule.refundable && rule.share ? rule.share : null
  const pays = rule.refundable ? active(rule.memberId) : !share || share.lines.every((l) => !l.memberId || active(l.memberId))
  if (!categoryId && !pays) return null
  return pays
    ? { rule, categoryId, pays, refundable: rule.refundable, memberId: rule.refundable ? (rule.memberId ?? HOUSE_MEMBER_ID) : null, gift: rule.refundable && !!rule.gift, share }
    : { rule, categoryId, pays, refundable: false, memberId: null, gift: false, share: null }
}

/** An expense's decision as a hint reads it: its category, who pays. */
export interface HintedDecision {
  categoryId: string | null
  refundable: boolean
  memberId: string | null
  gift: boolean
  share: Share | null
}

/**
 * An operation's decision as a hint compares it (przegląd R1 12): a member's purchase of `memberId` null is the first
 * member's („Dom” – `HOUSE_MEMBER_ID`), as a rule's of `memberId` null.
 */
export function hintedOf(t: Pick<Transaction, 'kind' | 'amount' | 'categoryId' | 'splits' | 'share' | 'refundable' | 'memberId' | 'gift'>): HintedDecision {
  return { categoryId: t.categoryId, refundable: t.refundable, memberId: t.refundable ? (t.memberId ?? HOUSE_MEMBER_ID) : null, gift: t.refundable && !!t.gift, share: shareOf(t) }
}

/** The same split of a shared purchase: its mode and its people's lines, whatever else a record keeps. */
const sameShare = (a: Share | null, b: Share | null): boolean =>
  !a || !b
    ? a === b
    : a.mode === b.mode && a.lines.length === b.lines.length && a.lines.every((l, i) => l.memberId === b.lines[i]!.memberId && l.value === b.lines[i]!.value && !!l.gift === !!b.lines[i]!.gift)

/** Does the hint propose anything the entry does not have yet (else it is not shown)? */
export function hintChanges(now: HintedDecision, h: RuleHint): boolean {
  if (h.categoryId && h.categoryId !== now.categoryId) return true
  if (!h.pays) return false
  if (h.share || now.share) return !sameShare(now.share, h.share)
  return h.refundable !== now.refundable || (h.refundable && (h.memberId !== now.memberId || h.gift !== now.gift))
}

/** The hint in words („z reguły „…”: kategoria · kupione dla: …”). */
export function ruleHintText(h: RuleHint, names: { category: (id: string) => string; member: (id: string) => string }): string {
  const parts: string[] = []
  if (h.categoryId) parts.push(names.category(h.categoryId))
  if (h.pays) {
    if (h.refundable && h.memberId) parts.push(financeLabelInline(!!h.gift, names.member(h.memberId)))
    else if (h.share) parts.push(`wspólnie: ${h.share.lines.map((l) => (l.memberId ? names.member(l.memberId) : 'ja')).join(', ')}`)
    else parts.push('płacę ja')
  }
  return `z reguły „${h.rule.label || h.rule.match}”: ${parts.join(' · ')}`
}
