/**
 * What an imported row is for the budget (spec: „Import z mBanku”, steps 3–4): the rules learned from the user's
 * decisions first – except a rule of another kind on the name of a borrower, a household member or XTB (AP-6,
 * `ruleGivesWay`) –, then what the app recognizes by itself (a loan of the Radar, own transfers, members, XTB, ATM,
 * product returns, bank fees), then the user's last decision for the brand (D3, `BrandHistory`), then a chain of the
 * dictionary and a keyword of the name or the title (1.2.1, D75); the bank's category is only a hint, never applied by
 * itself (D68).
 */
import { fold } from '../fold'
import { cleanBankName, counterpartyKey } from './names'
import { resolveBrand, type BrandAliases } from './aliases'
import { brandById, brandOf, isGenericWord, keywordIn, keywordMatcher, keywordMatches, tokens, withoutProcessor, words, type BrandMatch, type CategoryPlace } from './brands'
import type { Account, Category, HouseholdMember, ImportRule } from '../schema/budget'
import type { Container, Loan, Share } from '../schema/records'
import { CASH_CATEGORY_ID, defaultCategoryId, HOUSE_MEMBER_ID, inflowOf } from '../schema/budget'
import { TX_KINDS, type TxKind } from '../schema/records'
import type { CategoryIndex } from '../calc/operations'
import { memberOf, nameIn } from '../calc/household'
import type { Fees } from './fees'
import type { MbankRow } from './mbank'
import { byTitleOf, compiledOf, goesFirst, holds, patternText, unreadableRule, type CompiledRule, type RuleFacts } from './conditions'

export { counterpartyKey }

export type Direction = 'in' | 'out'
export const directionOf = (row: Pick<MbankRow, 'amount'>): Direction => (row.amount < 0 ? 'out' : 'in')

/** What a decision remembered as a rule says (`upsertRule`). */
export type LearnedRule = Pick<ImportRule, 'match' | 'direction' | 'label' | 'kind' | 'categoryId' | 'refundable' | 'household' | 'memberId' | 'gift' | 'share' | 'counterAccountId'> &
  Partial<Pick<ImportRule, 'inflowKind' | 'loanId' | 'loanAmount' | 'alsoFor' | 'surplusSplit'>>

/**
 * A decision remembered as a rule (the import's „zapamiętaj”, „Zapamiętaj” in Operacje): the exact rule of that key and
 * direction changes (its id, `learned` and hits carried on), else a new one comes.
 */
export function upsertRule(rules: readonly ImportRule[], r: LearnedRule, opts: { now: string; makeId: () => string; hits: number }): ImportRule[] {
  return upsertRules(rules, [{ rule: r, hits: opts.hits }], opts)
}

/**
 * Decisions remembered at once, each as `upsertRule` would one after another – in one copy of the list, the exact rules
 * found by their key (W35: an import teaching hundreds of brands among thousands of rules).
 */
export function upsertRules(rules: readonly ImportRule[], items: ReadonlyArray<{ rule: LearnedRule; hits: number }>, opts: { now: string; makeId: () => string }): ImportRule[] {
  const out = [...rules]
  // The first exact rule of each key and direction, as a search from the start finds it.
  const at = new Map<string, number>()
  out.forEach((x, i) => {
    const k = `${x.direction}|${x.match}`
    if (x.mode === 'exact' && !unreadableRule(x) && !at.has(k)) at.set(k, i)
  })
  for (const { rule: r, hits } of items) {
    const k = `${r.direction}|${r.match}`
    const i = at.get(k)
    const prev = i == null ? undefined : out[i]
    const rule: ImportRule = {
      ...prev,
      ...r,
      // The decision is the new one whole: one remembered without a gift or a share has none (a rule's old split never stays),
      // nor a loan it repaid before (D100).
      gift: r.gift || undefined,
      share: r.share ?? undefined,
      loanId: r.loanId ?? undefined,
      loanAmount: r.loanAmount ?? undefined,
      ...(prev?.alsoFor || r.alsoFor?.length ? { alsoFor: r.alsoFor?.length ? r.alsoFor : undefined } : {}),
      ...(prev?.surplusSplit || (r.alsoFor?.length && r.surplusSplit) ? { surplusSplit: r.alsoFor?.length ? r.surplusSplit : undefined } : {}),
      id: prev?.id ?? opts.makeId(),
      mode: 'exact',
      learned: prev?.learned ?? true,
      hits: (prev?.hits ?? 0) + hits,
      updatedAt: opts.now
    }
    if (i == null) {
      at.set(k, out.length)
      out.push(rule)
    } else out[i] = rule
  }
  return out
}

/**
 * What a rule is looked up by: the brand key (with the user's merges – 1.2.2), the brand key as the name gives it, the
 * key of the whole name (rules before 1.2.1), the words of name and title.
 */
export interface RuleTarget {
  brand: string
  raw: string
  /** The keys of the name as the bank wrote it (with a date of the transaction…): rules learned before 1.2.3. */
  legacy?: readonly string[]
  key: string
  name: readonly string[]
  title: readonly string[]
  /** The name and the title as a pattern of a rule of conditions is tried on them (`patternText`, T670). */
  nameText: string
  titleText: string
}

/**
 * The rule for a row: a rule of conditions of „wszystkie” of two and more (AP-45, T467 – narrower than one match), then
 * an exact rule of the brand key, then of the brand the name was merged from (1.2.2), then of the whole name's key
 * (learned before 1.2.1), then the longest „contains” fragment, then the longest keyword of the user (in the name or the
 * title), then a rule of one condition or „którykolwiek”; a rule of the other direction does not count. `amount` and
 * `accountId` – of the row, for a rule's conditions of them (unknown – such a condition does not hold).
 */
export function findRule(rules: readonly ImportRule[], t: RuleTarget, direction: Direction, amount?: number, accountId?: string | null): ImportRule | null {
  const usable = ruleIndexOf(rules, direction)
  const facts: RuleFacts = { direction, amount, accountId }
  // 0. A rule of conditions „wszystkie” of two and more (AP-45): the more conditions, the earlier.
  for (const c of usable.first) if (holds(c, t, facts)) return c.rule
  return findOneMatch(usable, t, direction, amount) ?? usable.last.find((c) => holds(c, t, facts))?.rule ?? null
}

/** The rules of one match (all of them before AP-45), in their order of before (`findRule`). */
function findOneMatch(usable: RuleIndex, t: RuleTarget, direction: Direction, amount?: number): ImportRule | null {
  const keys = new Set([t.brand, t.raw, ...(t.legacy ?? []), t.key].filter(Boolean))

  // 1. A rule matching BOTH a specific counterparty and a title keyword (highest priority)
  for (const k of usable.keyword) {
    if (!k.rule.counterparty) continue
    const cpKey = counterpartyKey(k.rule.counterparty)
    if (!keys.has(cpKey) && !keys.has(k.rule.counterparty)) continue
    const matches = (k.matches ??= keywordMatcher(k.rule.match))
    if (matches(t.title)) return k.rule
  }

  // 2. A rule of the brand up to an amount (F22): the tightest one the amount fits, before the brand's plain rule.
  if (amount != null) {
    let best: ImportRule | null = null
    for (const r of usable.amount) if (keys.has(r.match) && Math.abs(amount) <= r.maxAmount! && (!best || r.maxAmount! < best.maxAmount!)) best = r
    if (best) return best
  }
  for (const k of keys) {
    const hits = usable.exact.get(k)
    if (hits) return hits.find((r) => r.direction === direction) ?? hits[0]!
  }
  let best: ImportRule | null = null
  for (const r of usable.contains) if ((t.key.includes(r.match) || t.brand.includes(r.match) || t.raw.includes(r.match)) && (!best || r.match.length > best.match.length)) best = r
  if (best) return best
  for (const k of usable.keyword) {
    if (k.rule.counterparty) continue
    const matches = (k.matches ??= keywordMatcher(k.rule.match))
    if ((matches(t.name) || matches(t.title)) && (!best || k.rule.match.length > best.match.length)) best = k.rule
  }
  return best
}

/** A rule of conditions after every rule of one match (`findRule`): one condition, or „którykolwiek” (AP-45). */
export const afterKeywords = (rule: ImportRule): boolean => {
  const c = compiledOf(rule)
  return !!c && !goesFirst(c)
}

/**
 * Was a rule's decision about the payment's title, not its counterparty (a keyword of the title, a rule of conditions by
 * its condition of the title – AP-45)? No rule for the counterparty is learned from it, nor does it give way to what the
 * app recognizes by the name (`ruleGivesWay`, T325).
 */
export function decidedByTitle(rule: ImportRule, t: RuleTarget, direction: Direction, amount?: number, accountId?: string | null): boolean {
  if (rule.mode === 'keyword') return !keywordMatches(t.name, rule.match)
  const c = compiledOf(rule)
  return !!c && byTitleOf(c, t, { direction, amount, accountId })
}

/**
 * The rules of one direction by how they are looked up, in their order (W20: one pass over the rules per list). A
 * keyword's pattern made at its first use – only when no exact or „contains” rule decides.
 */
interface RuleIndex {
  exact: Map<string, ImportRule[]>
  amount: ImportRule[]
  contains: ImportRule[]
  keyword: Array<{ rule: ImportRule; matches?: (ws: readonly string[]) => boolean }>
  /** Rules of conditions (AP-45): „wszystkie” of two and more – the more conditions first; the others after the rest. */
  first: CompiledRule[]
  last: CompiledRule[]
}

const ruleIndexes = new WeakMap<readonly ImportRule[], Partial<Record<Direction, RuleIndex>>>()

/** One direction at a time: a list made for one question (`keywordProposals`) builds only what it asks. */
function ruleIndexOf(rules: readonly ImportRule[], direction: Direction): RuleIndex {
  let byDirection = ruleIndexes.get(rules)
  if (!byDirection) ruleIndexes.set(rules, (byDirection = {}))
  let out = byDirection[direction]
  if (out) return out
  out = { exact: new Map(), amount: [], contains: [], keyword: [], first: [], last: [] }
  for (const r of rules) {
    if (unreadableRule(r) || !(r.direction == null || r.direction === direction) || !(TX_KINDS as readonly string[]).includes(r.kind)) continue
    if (r.mode === 'exact') {
      if (!r.match) continue
      const list = out.exact.get(r.match)
      if (list) list.push(r)
      else out.exact.set(r.match, [r])
    } else if (r.mode === 'amount') {
      if (r.maxAmount) out.amount.push(r)
    } else if (r.mode === 'contains') {
      if (r.match) out.contains.push(r)
    } else if (r.mode === 'keyword' && r.match) out.keyword.push({ rule: r })
    else if (r.mode === 'conditions') {
      const c = compiledOf(r)
      if (c) (goesFirst(c) ? out.first : out.last).push(c)
    }
  }
  // Stable: the list's order within the same number of conditions.
  out.first.sort((a, b) => b.tests.length - a.tests.length)
  byDirection[direction] = out
  return out
}

/** An ATM withdrawal (by the type of operation). */
const ATM = /WYPŁATA (W|Z) BANKOMA|WYPLATA (W|Z) BANKOMA|WYPŁATA GOTÓWKI|WYPLATA GOTOWKI|BLIK WYPŁATA|BLIK WYPLATA/

/**
 * A cash withdrawal (an ATM, BLIK's cash) by the type of operation: the import's offer of the cash account (AP-33), the
 * search by the type of operation (AP-34).
 */
export const isAtmOperation = (operation: string): boolean => ATM.test(operation)

/**
 * A decision of the old model of the cash (the spec before D100): an ATM withdrawal as my expense of the system category
 * „Gotówka”. A rule of it gives way to the own transfer onto the cash account, and none is learned while there is one
 * (AP-33, T422) – a rule the next import would not follow.
 */
export function isCashExpenseRule(rule: Pick<ImportRule, 'kind' | 'categoryId' | 'refundable'> & { share?: unknown }, categories?: CategoryIndex): boolean {
  if (rule.kind !== 'expense' || rule.refundable || rule.share || !rule.categoryId) return false
  return rule.categoryId === CASH_CATEGORY_ID || categories?.byId.get(rule.categoryId)?.system === 'cash'
}

/**
 * What the rule of an operation is looked up and remembered by: an imported row, or an operation in Operacje. A person
 * paid or paying by phone (BLIK P2P) and an ATM in a shop („BANKOMAT ŻABKA”) are no chain of the dictionary; the
 * other side of a transfer is one only by the start of its name, with no city cut (often a person). A name the user
 * merged into another (1.2.2) is that one – a chain's, when merged into a chain.
 */
/** A bank's fee, interest or tax (no shop, no person – `opKindOf` 'fee'). */
export const isFeeOperation = (operation: string): boolean => /^(PROWIZJA|OPŁATA|OPLATA|ODSETKI|PODATEK)/.test(operation)

/** A product's return by the type of operation (spec: a negative expense of the purchase's category). */
export const isReturnOperation = (operation: string): boolean => /^(POS )?ZWROT/.test(operation)

/**
 * A transfer between people by the type of operation, as the recognition reads it: out – an own transfer; in – also a
 * household member's money and a loan's repayment (D80, B34). Another bank's CSV gets its type in these words
 * (`csv.ts` `operationOf`, przegląd R1 2).
 */
export const isTransferOperation = (operation: string, direction: Direction): boolean =>
  (direction === 'in' ? /^(PRZELEW|BLIK P2P|WPŁATA|WPLATA|UZNANIE|ZLECENIE)/ : /^(PRZELEW|BLIK P2P|ZLECENIE)/).test(operation)

export function ruleTargetOf(o: { counterparty: string; title: string; operation?: string; bankName?: string }, aliases: BrandAliases = NO_ALIASES): { target: RuleTarget; brand: BrandMatch } {
  // Once per name, title and type of operation with these merged names (W20): a history repeats them thousands of
  // times. Read only – shared by the rows.
  let memo = targetMemo.get(aliases)
  if (!memo) targetMemo.set(aliases, (memo = new Map()))
  const id = `${o.counterparty}\u0000${o.title}\u0000${o.operation ?? ''}\u0000${o.bankName ?? '\u0001'}`
  let found = memo.get(id)
  if (!found) {
    if (memo.size >= TARGET_MEMO_MAX) memo.clear()
    memo.set(id, (found = targetOf(o, aliases)))
  }
  return found
}

const NO_ALIASES: BrandAliases = {}
const TARGET_MEMO_MAX = 50_000
const targetMemo = new WeakMap<BrandAliases, Map<string, { target: RuleTarget; brand: BrandMatch }>>()

function targetOf(o: { counterparty: string; title: string; operation?: string; bankName?: string }, aliases: BrandAliases): { target: RuleTarget; brand: BrandMatch } {
  const op = o.operation ?? ''
  const name = o.counterparty || op
  const opts = { dictionary: !/^BLIK P2P/.test(op) && !ATM.test(op), transfer: /^(PRZELEW|ZLECENIE|POLECENIE|WPŁATA|WPLATA|UZNANIE|PRZEKAZ|OBCIĄŻENIE|OBCIAZENIE)/.test(op) }
  const found = brandOf(name, opts)
  const key = resolveBrand(aliases, found.key)
  const brand = key === found.key ? found : { key, brand: brandById(key), words: found.words }
  // The name as versions before 1.2.3 read it – an import's row says it ('' = the type of operation named it), an
  // operation saved before still has it: their rules' keys (a chain's is the chain's either way).
  const shop = !opts.transfer && opts.dictionary
  // A bank's fee without a name tells of another operation in its title („PROWIZJA ZA ZAKUP” – the shop of the
  // purchase): no keyword of the title decides it (1.2.3).
  const fee = !o.counterparty && isFeeOperation(op)
  const before = o.bankName !== undefined ? o.bankName || op : name
  const legacy =
    before !== name || cleanBankName(before, { town: shop }) !== before
      ? [...(found.brand && before === name ? [] : [brandOf(before, { ...opts, raw: true }).key]), counterpartyKey(before, true)]
      : undefined
  return {
    brand,
    target: {
      brand: key,
      raw: found.key,
      ...(legacy ? { legacy } : {}),
      key: counterpartyKey(name),
      name: words(cleanBankName(o.counterparty, { town: shop })),
      title: fee ? [] : words(o.title),
      // What a pattern „/…/” of a rule of conditions is tried on – the words it is made of (T670).
      nameText: patternText(name),
      titleText: fee ? '' : patternText(o.title)
    }
  }
}

/** The rule for one key (exact, then „contains”) – `findRule` without the brand and the words. */
export const matchRule = (rules: readonly ImportRule[], key: string, direction: Direction): ImportRule | null => findRule(rules, { brand: key, raw: key, key, name: [], title: [], nameText: key, titleText: '' }, direction)

/** The bank's category → the starting category closest to it: a hint shown to the user, not applied by itself (D68). */
const MBANK_HINTS: Record<string, [number, number]> = {
  'zywnosc i chemia domowa': [1, 1],
  'jedzenie poza domem': [1, 2],
  alkohol: [1, 0],
  'wyjscia i wydarzenia': [6, 1],
  'podroze i wyjazdy': [6, 3],
  'rozrywka - inne': [6, 0],
  'zajecia dodatkowe': [6, 2],
  'sport i hobby': [6, 2],
  'multimedia, ksiazki i prasa': [6, 2],
  przejazdy: [3, 5],
  paliwo: [3, 1],
  'serwis i czesci': [3, 2],
  'ubezpieczenie auta': [3, 3],
  'parking i oplaty': [3, 4],
  'auto i transport - inne': [3, 0],
  zwierzeta: [4, 0],
  'zdrowie i uroda': [5, 0],
  'czynsz i wynajem': [2, 1],
  prad: [2, 2],
  gaz: [2, 2],
  ogrzewanie: [2, 2],
  'woda i kanalizacja': [2, 2],
  'remont i ogrod': [2, 3],
  'akcesoria i wyposazenie': [2, 3],
  elektronika: [2, 3],
  'tv, internet, telefon': [7, 0],
  'odziez i obuwie': [8, 1],
  'osobiste - inne': [8, 0],
  'prezenty i wsparcie': [9, 1],
  edukacja: [9, 2],
  'oplaty i odsetki': [9, 2]
}

/** The category the bank's category hints at – only an existing, not archived one (the user may have changed them). */
export function hintFor(bankCategory: string, categories: CategoryIndex): string | null {
  let memo = hintMemo.get(categories)
  if (!memo) hintMemo.set(categories, (memo = new Map()))
  if (memo.has(bankCategory)) return memo.get(bankCategory)!
  const hint = hintOf(bankCategory, categories)
  memo.set(bankCategory, hint)
  return hint
}

/** The bank's categories are few (W20): each one's hint once per category tree. */
const hintMemo = new WeakMap<CategoryIndex, Map<string, string | null>>()

function hintOf(bankCategory: string, categories: CategoryIndex): string | null {
  const key = fold(bankCategory.trim())
  if (key === 'wyplata gotowki') return usable(CASH_CATEGORY_ID, categories)
  const at = Object.hasOwn(MBANK_HINTS, key) ? MBANK_HINTS[key] : undefined
  return at ? usable(defaultCategoryId(at[0], at[1]), categories) : null
}

function usable(id: string, categories: CategoryIndex): string | null {
  const c: Category | undefined = categories.byId.get(id)
  return c && !c.archived ? id : null
}

/** A place of the starting tree → the category, while it exists and is not archived. */
const placed = (at: CategoryPlace, categories: CategoryIndex) => usable(defaultCategoryId(at[0], at[1]), categories)

/** A category in use: there, neither archived itself nor under an archived main one. */
export const inUse = (id: string | null, categories: CategoryIndex): id is string => !!id && !!usable(id, categories) && !categories.mainOf(id)?.archived

export type DecisionSource = 'rule' | 'builtin' | 'history' | 'brand' | 'keyword' | 'none'

export interface ImportDecision {
  kind: TxKind
  categoryId: string | null
  /** Financed by a household member (D80): not a cost of mine. */
  refundable: boolean
  /** Money from a household member: it repays what they owe first (D20, D80). */
  household: boolean
  /** The household member who finances (`refundable`) or whose money it is (`household`); null = the first one. */
  memberId: string | null
  /** A household member's money: what they do not owe is their advance (else income – D80 b). */
  advance: boolean
  /** Purpose of an incoming transfer: 'repay' (repay purchases), 'income' (independent income), 'advance' (deposit). */
  inflowKind?: 'repay' | 'income' | 'advance'
  /**
   * Other household members whose debts a rule of household repayment also settles („w tym za”, D102): debts first,
   * without fixed PLN amounts. Absent = none.
   */
  alsoFor?: ReadonlyArray<{ memberId: string; advance: boolean; ask?: true }>
  /** How a rule splits the surplus beyond all debts of `memberId` and `alsoFor` (D102). Absent = all to `memberId`. */
  surplusSplit?: 'even' | 'debts'
  /** A purchase the member gives (D83, with `refundable`): nobody owes it. */
  gift: boolean
  /** A purchase financed by several people (D83): the row's amount split so. */
  share: Share | null
  counterAccountId: string | null
  /** The loan of the Radar an operation of kind 'loan' belongs to (B34): its repayment, its money. */
  loanId: string | null
  /**
   * A rule's part of an income repaying a loan given (D100, T358): its loan (open, given by the row's day) and amount –
   * at most the row's money and the loan's debt (`rowShares`). Absent = none.
   */
  loanPart?: { loanId: string; amount: number }
  /** A payment of a container of the cargo (its counterparty): the cargo's, not an envelope's spending. */
  containerId: string | null
  /**
   * Where the decision came from: a rule of the user, the app's own recognition (XTB, own transfer, ATM…), the user's
   * last decision for the brand (D3), a chain of the dictionary, a keyword of the name or the title, or nothing yet (the
   * user decides).
   */
  source: DecisionSource
  ruleId: string | null
  /**
   * The decision comes from a keyword of the transfer's title, not of the name („KOLACJA” to a friend): it is about
   * that payment – no rule for the counterparty is learned from it, it would hide the next titles.
   */
  byTitle: boolean
  /** Why, in a few words, for the preview. */
  reason: string
}

export interface ClassifyContext {
  rules: readonly ImportRule[]
  /** The account holder's names: the file's `#Klient` and the ones in the settings. */
  ownNames: readonly string[]
  /** The account of the rows (the import's – `planImport` sets it): a rule's condition of the account (AP-45). */
  accountId?: string | null
  categories: CategoryIndex
  /** The cargo's containers: a payment to one of their counterparties belongs to it. */
  containers?: ReadonlyArray<Pick<Container, 'id' | 'name' | 'counterparty' | 'categoryId' | 'archived'>>
  /** Names the user merged (1.2.2): grouped and ruled as one. */
  aliases?: BrandAliases
  /** The household (D80): their transfers are their money, by their names in the bank. */
  members?: ReadonlyArray<Pick<HouseholdMember, 'id' | 'name' | 'bankNames' | 'inflow' | 'archived'>>
  /** The loans of the Radar (B34): money back from the person a loan was given to is its repayment. */
  loans?: ReadonlyArray<Pick<Loan, 'id' | 'name' | 'direction' | 'counterparty' | 'date' | 'closedAt'>>
  /** The bank's account numbers of the budget's accounts (`settings.import.accountNumbers`, F4). */
  accountNumbers?: Readonly<Record<string, string>>
  /** Operations a newer version wrote – read only here (B95): the plan never joins a row with them nor settles them. */
  locked?: ReadonlySet<string>
  /** Docked operations (their docking points at them, AF-9): a copy of one is never removed by the import. */
  docked?: ReadonlySet<string>
  /**
   * The budget's cash account (D100 (1), AP-33 – `cashAccountOf`; never the file's own account): an ATM withdrawal is an
   * own transfer onto it. None – an expense „Gotówka”, as the spec.
   */
  cash?: { id: string; name: string } | null
  /** What the budget's operations say of each brand (D3, `brandHistory`); none – the history decides nothing. */
  history?: BrandHistory
  /** The budget's accounts: an own transfer „jak ostatnio” only with one in use (D3). */
  accounts?: ReadonlyArray<Pick<Account, 'id' | 'archived'>>
  /** The fixed fees with their dues (T994): a payment typed by hand joins the bank's row of its due; none – by ±3 days only. */
  fees?: Fees
}

/** Money out of the budget's history, as the import reads a brand's category from it (D3, T991). */
export interface CategoryUse {
  /** Its category; null – money out of another kind (a loan, an own transfer…). */
  categoryId: string | null
  /** The user's choice for the brand – not what the dictionary gives this operation by itself. */
  own: boolean
  /** The category a word of its title gives by itself („CZYNSZ” of a transfer); null – none. */
  word: string | null
}

/** Money in from a sender, as the import reads the kind of their next inflow from it (D3, T992). */
export interface InflowUse {
  /** null – never decided from the history: a member's money, a loan, XTB, a tax, an inflow with others' parts. */
  kind: 'income' | 'transfer' | 'expense' | null
  categoryId: string | null
  counterAccountId: string | null
  /** Surely decided: a plain income an import made may be one the user left undecided. */
  decided: boolean
}

/** What the budget's operations say of each brand, by its key and the name's (`officer.ts` `brandHistory`), the newest first. */
export interface BrandHistory {
  /** At most the two newest of each category (and title's word): one archived since does not count, the ones before it do. */
  out: ReadonlyMap<string, readonly CategoryUse[]>
  /** The two newest. */
  in: ReadonlyMap<string, readonly InflowUse[]>
}

/**
 * Does a name tell whose operation it is (D3)? „BLIK 48501”, „SKLEP”, a payment operator alone or no name are of many
 * shops: a category chosen at one says nothing of the next. A bank's fee has no name – its type of operation tells.
 */
export function tellsWho(o: { counterparty: string; operation?: string }, brand: BrandMatch): boolean {
  if (!o.counterparty.trim()) return isFeeOperation(o.operation ?? '')
  if (brand.brand) return true
  if (PROCESSOR_ONLY.test(withoutProcessor(o.counterparty))) return false
  // „4F”, „H M” – short words only: a name of its own.
  return brand.words.some((w) => !isGenericWord(w)) || (brand.words.length > 0 && brand.words.every((w) => w.replace(/[^a-z?]/g, '').length < 3))
}

/** The category the dictionary by itself gives money out: a chain's, else a keyword's – of the title when the name has none. */
export function dictionaryPlace(target: Pick<RuleTarget, 'name' | 'title'>, brand: BrandMatch): { place: CategoryPlace; byTitle: boolean } | null {
  if (brand.brand?.category) return { place: brand.brand.category, byTitle: false }
  const inName = keywordIn(target.name)
  const word = inName ?? keywordIn(target.title)
  return word ? { place: word.keyword.category, byTitle: !inName } : null
}

/** A keyword as written in the name or the title it was found in („kręgle”). */
export const keywordText = (text: string, found: { at: number; length: number }): string =>
  tokens(text)
    .slice(found.at, found.at + found.length)
    .map((t) => t.text)
    .join(' ')

/** What the history says under the brand's key, else the name's (as `officerHint`), of the uses `counts` takes. */
export function usesOf<U>(of: ReadonlyMap<string, readonly U[]> | undefined, target: Pick<RuleTarget, 'brand' | 'key'>, counts: (u: U) => boolean): U[] {
  for (const k of [target.brand, target.key]) {
    const found = k ? (of?.get(k) ?? []).filter(counts) : []
    if (found.length) return found
  }
  return []
}

/**
 * The category of money out „jak ostatnio” (D3, T991): what the user chose last for the brand – never what the
 * dictionary by itself gave both times (it decides again, null). The two last of a brand differ (a gift bought once
 * where groceries are – also when one of them is the dictionary's): nothing is guessed, both are named. One of them of
 * another kind (a loan to a friend) – null, asked as before. `word` – the category a word of the transfer's title gives
 * („KOLACJA” to a friend is about this payment): only the uses at the same word count then.
 */
function pastCategory(row: MbankRow, target: RuleTarget, brand: BrandMatch, ctx: ClassifyContext, word: string | null = null): { categoryId: string | null; reason: string } | null {
  if (!ctx.history || !tellsWho(row, brand)) return null
  const last = usesOf(ctx.history.out, target, (u) => (!word || u.word === word) && (u.categoryId === null || inUse(u.categoryId, ctx.categories))).slice(0, 2)
  const [a, b] = last
  if (!a?.categoryId || b?.categoryId === null || !last.some((u) => u.own)) return null
  if (b && b.categoryId !== a.categoryId) return { categoryId: null, reason: `ostatnio raz „${ctx.categories.label(a.categoryId)}”, raz „${ctx.categories.label(b.categoryId)}” – wybierz` }
  return { categoryId: a.categoryId, reason: 'kategoria wybrana ostatnio' }
}

/**
 * The kind of a sender's money „jak ostatnio” (D3, T992): an income, an own transfer (from an account still in use, or
 * outside the budget), a return of costs with its category – when their two last inflows are alike; null – asked as
 * before. Never the money of a household member or a borrower, whatever type of operation the bank calls it.
 */
function pastInflow(row: MbankRow, target: RuleTarget, brand: BrandMatch, ctx: ClassifyContext): ImportDecision | null {
  if (!ctx.history || !tellsWho(row, brand) || memberOf(row.counterparty, ctx.members) || loanFor(row.counterparty, ctx.loans, row.date)) return null
  const [a, b] = usesOf(ctx.history.in, target, () => true)
  if (!a?.kind || (b ? a.kind !== b.kind || a.categoryId !== b.categoryId || a.counterAccountId !== b.counterAccountId : !a.decided)) return null
  if (a.kind === 'income') return decision('income', 'wpływ jak ostatnio od tego nadawcy', { source: 'history' })
  if (a.kind === 'expense') return inUse(a.categoryId, ctx.categories) ? decision('expense', 'zwrot kosztów jak ostatnio od tego nadawcy', { source: 'history', categoryId: a.categoryId }) : null
  const from = a.counterAccountId
  const there = from === null || (from !== ctx.accountId && ctx.accounts?.some((x) => x.id === from && !x.archived))
  return there ? decision('transfer', 'przelew własny jak ostatnio', { source: 'history', counterAccountId: from }) : null
}

/**
 * Kinds decided operation by operation (N14, T98): a loan, the tax, XTB – never learned as a rule; a rule of them from
 * before 1.5.1 is only proposed (the user checks it each time).
 */
export const PER_OPERATION_KINDS: readonly string[] = ['loan', 'tax', 'trading']

/**
 * The loan of the Radar a transfer from the person repays (B34): given to them by the transfer's day – a loan exists
 * only from the day it was given, the person's money before it is no repayment of it – and open now (a closed one takes
 * no more money back); the oldest when there are more. The import (`classifyRow`) and the rules' audit read the same
 * (review N1 2: the audit reports only what the import gives way to now).
 */
export function loanFor<L extends Pick<Loan, 'id' | 'name' | 'direction' | 'counterparty' | 'date' | 'closedAt'>>(counterparty: string, loans: readonly L[] | undefined, date: string): L | null {
  const open = (loans ?? []).filter((l) => repayableOn(l, date) && nameIn(l.counterparty || l.name, counterparty))
  return open.sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id))[0] ?? null
}

/** May money of a day repay a loan (B34, D100): given, open now, given by that day – `loanFor`'s conditions. */
const repayableOn = (l: Pick<Loan, 'direction' | 'date' | 'closedAt'>, date: string): boolean => l.direction === 'given' && !l.closedAt && l.date <= date

/**
 * The loan a rule names (D100, T358 – a rule of a loan's repayment, whole or a part): only while it may take the row's
 * money (`repayableOn`) – else none, and the rule gives way (a part is left out).
 */
export function ruleLoanFor<L extends Pick<Loan, 'id' | 'direction' | 'date' | 'closedAt'>>(rule: Pick<ImportRule, 'loanId'>, loans: readonly L[] | undefined, date: string): L | null {
  if (!rule.loanId) return null
  const l = (loans ?? []).find((x) => x.id === rule.loanId)
  return l && repayableOn(l, date) ? l : null
}

/**
 * What the app recognizes by a row's name before a rule of another kind (AP-6, AF-26): a loan of the Radar (money back
 * from the person it was given to – B34), a household member's money (D80), XTB (T37, B106). Other money than the
 * borrower's repays a loan by the user's choice or a rule naming it (D100, T358) – the recognition by name stays this one.
 */
export type Recognized = { kind: 'loan'; loanId: string } | { kind: 'member'; memberId: string } | { kind: 'trading' }

/**
 * Does a rule give way to the app's own recognition (AP-6, AF-26 – „Decyzja dla zaznaczonych” taught a rule of a product
 * return on a borrower's name, and it took every later repayment by itself)? A rule of another kind on the same name
 * does. A keyword of the title stays the rule's (it is about that payment: „ZA PIZZĘ” from a borrower), an own transfer
 * too for a member's and XTB's name (the user's own money moved so – the wallet at XTB; B106); a rule of the same kind
 * (a member named, a loan or XTB of before 1.5.1 – N14) is the rule's as before. A rule naming a loan (D100, T358) is a
 * loan's: it stays before the borrower's loan when it names that one (a part of the borrower's transfer), and before a
 * member's money when it repays a loan whole (the user said this person's money repays it).
 */
export function ruleGivesWay(rule: Pick<ImportRule, 'kind' | 'memberId'> & Partial<Pick<ImportRule, 'loanId'>>, recognized: Recognized | null, byTitle: boolean): boolean {
  if (!recognized || byTitle) return false
  if (recognized.kind === 'loan') return rule.kind !== 'loan' && rule.loanId !== recognized.loanId
  if (recognized.kind === 'trading') return rule.kind !== 'trading' && rule.kind !== 'transfer'
  return rule.kind !== 'transfer' && !(rule.kind === 'income' && rule.memberId) && !(rule.kind === 'loan' && rule.loanId)
}

const XTB = /\bxtb\b|x-trade brokers/i
const PIT38 = /\bpit[-\s]?38\b/i
/** A payment operator alone as the counterparty (its shop in the title). */
const PROCESSOR_ONLY = /^(payu|paypro|paypal|przelewy24|p24|dotpay|tpay|blue ?media|sumup|stripe)\b/i

/** A PIT-38 tax payment recognized by its title, description or counterparty (T507). */
export const isPit38Row = (row: Pick<MbankRow, 'title' | 'description' | 'counterparty'>): boolean =>
  PIT38.test(`${row.title} ${row.description} ${row.counterparty}`)

/**
 * XTB (T37, B106): by the counterparty – a processor's prefix aside („PAYU*XTB”); by the description only without a
 * counterparty of its own (none, or a payment operator). An own transfer „na portfel XTB” or a member's „zwrot za kurs
 * XTB” names another side – and is decided before it anyway.
 */
function isXtb(row: MbankRow): boolean {
  const who = withoutProcessor(row.counterparty)
  return who && !PROCESSOR_ONLY.test(who) ? XTB.test(who) : XTB.test(row.description)
}

/** All words of one of the holder's names in the counterparty („JAN KAPITAN” in „KAPITAN JAN”). */
export function isOwnName(counterparty: string, ownNames: readonly string[]): boolean {
  const who = fold(counterparty).split(/[^a-z0-9]+/).filter(Boolean)
  return ownNames.some((name) => {
    const parts = fold(name).split(/[^a-z0-9]+/).filter((w) => w.length >= 2)
    return parts.length >= 2 && parts.every((w) => who.includes(w))
  })
}

export { memberOf } from '../calc/household'

/** Does the bank say an own transfer (its kind, or a transfer to / from one of the holder's names)? */
export const isOwnTransferRow = (row: Pick<MbankRow, 'operation' | 'counterparty'>, ownNames: readonly string[]): boolean =>
  /^PRZELEW WŁASNY|^PRZELEW WLASNY/.test(row.operation) || (isTransferOperation(row.operation, 'out') && isOwnName(row.counterparty, ownNames))

const decision = (kind: TxKind, reason: string, over: Partial<ImportDecision> = {}): ImportDecision => ({
  kind,
  categoryId: null,
  refundable: false,
  household: false,
  memberId: null,
  advance: false,
  gift: false,
  share: null,
  counterAccountId: null,
  loanId: null,
  containerId: null,
  source: 'builtin',
  ruleId: null,
  byTitle: false,
  reason,
  ...over
})

export interface Classified {
  decision: ImportDecision
  /** The bank's category as one of ours: a hint only (D68). */
  hint: string | null
  /** The key of the whole name (`counterpartyKey`). */
  key: string
  /** The brand: the group of the import and the key a decision is remembered by (1.2.1). */
  brand: BrandMatch
  /** What its rule is looked up by (the keyword a decision proposes is tried on it – 1.2.2). */
  target: RuleTarget
  direction: Direction
}

/** The decision for one row and the bank's category as a hint. */
export function classifyRow(row: MbankRow, ctx: ClassifyContext): Classified {
  const out = decideRow(row, ctx)
  if (out.decision.kind !== 'expense' || out.direction !== 'out') return out
  // A payment of a container of the cargo (the same payee – the counterparty, else the title – as `plan.ts` names it):
  // paid from the cargo (a periodic fee from its tank).
  const payee = counterpartyKey(row.counterparty || row.title)
  const c = payee && ctx.containers?.length ? payeesOf(ctx.containers).get(payee) : undefined
  if (!c) return out
  const d = out.decision
  const known = d.source === 'rule' || d.source === 'builtin'
  return {
    ...out,
    decision: {
      ...d,
      containerId: c.id,
      categoryId: known ? d.categoryId ?? usable(c.categoryId ?? '', ctx.categories) : usable(c.categoryId ?? '', ctx.categories) ?? d.categoryId,
      source: known ? d.source : 'builtin',
      reason: known ? d.reason : `stała opłata: ${c.name}`
    }
  }
}

type PayeeContainer = NonNullable<ClassifyContext['containers']>[number]
const payees = new WeakMap<NonNullable<ClassifyContext['containers']>, Map<string, PayeeContainer>>()

/** The containers not archived by their payee's key – the first of a key (W20: once per list, not per row). */
function payeesOf(containers: NonNullable<ClassifyContext['containers']>): Map<string, PayeeContainer> {
  let map = payees.get(containers)
  if (!map) {
    map = new Map()
    for (const x of containers) {
      if (x.archived) continue
      const k = counterpartyKey(x.counterparty)
      if (!map.has(k)) map.set(k, x)
    }
    payees.set(containers, map)
  }
  return map
}

function decideRow(row: MbankRow, ctx: ClassifyContext): Classified {
  const { brand, target } = ruleTargetOf(row, ctx.aliases)
  const key = target.key
  const direction = directionOf(row)
  const hint = hintFor(row.category, ctx.categories)
  const op = row.operation
  const out = (d: ImportDecision): Classified => ({ key, brand, target, direction, hint, decision: d })
  // A household member's money (D80): by their names in the bank.
  const transferIn = direction === 'in' && isTransferOperation(op, 'in')
  const member = transferIn ? memberOf(row.counterparty, ctx.members) : null
  // Money back from the person a loan of the Radar was given to (B34): its repayment – only from the day it was given,
  // with a rule or without (`loanFor`, as the rules' audit): the person's money before it is no repayment of it.
  const lent = transferIn ? loanFor(row.counterparty, ctx.loans, row.date) : null
  const own = isOwnTransferRow(row, ctx.ownNames)
  // Recognized by the name before a rule of another kind (AP-6), in the app's own order: an own transfer and a member's
  // money before XTB (B106 – their title may name it).
  const recognized: Recognized | null = lent ? { kind: 'loan', loanId: lent.id } : own ? null : member ? { kind: 'member', memberId: member.id } : isXtb(row) ? { kind: 'trading' } : null
  const rule = findRule(ctx.rules, target, direction, row.amount, ctx.accountId)
  const byTitle = !!rule && decidedByTitle(rule, target, direction, row.amount, ctx.accountId)
  // A rule naming a loan given (D100, T358): only while the loan may take the row's money (open, given by its day) – a
  // rule of its whole repayment gives way otherwise (as no rule), a rule's part is left out.
  const ruleLoan = rule && direction === 'in' ? ruleLoanFor(rule, ctx.loans, row.date) : null
  const loanRuleGone = !!rule?.loanId && rule.kind === 'loan' && !ruleLoan
  // The cash kept on its account (D100 (1), AP-33): an ATM withdrawal moves the money there – an own transfer, no cost. A
  // rule of the old model (an expense „Gotówka” – T422) gives way to it.
  const cash = ATM.test(op) && ctx.cash ? ctx.cash : null
  const oldCashRule = !!cash && !!rule && isCashExpenseRule(rule, ctx.categories)
  // A rule of plain income naming no member (learned before the person became a member, or before 1.3.0) gives way to
  // the member: their money repays what they owe first.
  if (rule && !loanRuleGone && !oldCashRule && !(member && rule.kind === 'income' && !rule.memberId) && !ruleGivesWay(rule, recognized, byTitle)) {
    const kind = rule.kind as TxKind
    // The loan's whole repayment the rule names (D100): decided by it while the loan is open.
    if (kind === 'loan' && ruleLoan) return out(decision('loan', `reguła – zwrot pożyczki: ${ruleLoan.name}`, { source: 'rule', ruleId: rule.id, byTitle, loanId: ruleLoan.id }))
    // A loan, the tax, XTB from a rule of before 1.5.1 (N14): proposed only – the user checks it for each operation.
    if (PER_OPERATION_KINDS.includes(kind))
      return out(
        decision(kind, 'Twoja reguła – pożyczkę, podatek i XTB sprawdź przy każdej operacji', {
          ruleId: rule.id,
          byTitle,
          loanId: kind === 'loan' ? (lent?.id ?? null) : null
        })
      )
    // A member's purchase (D80) – its product return is theirs too (B40); a shared purchase (D83) is split the same way.
    const refundable = kind === 'expense' && rule.refundable
    const household = kind === 'income' && rule.household
    const memberId = refundable || household ? rule.memberId : null
    // A rule's category archived since (N86): the rule's decision without it – for the user to choose a new one (their
    // choice remembered changes the rule).
    const categoryId = kind === 'expense' && rule.categoryId ? usable(rule.categoryId, ctx.categories) : null
    const archived = kind === 'expense' && !!rule.categoryId && !categoryId
    // The rule's part repaying a loan (D100): while the loan is open – at most its debt (`rowShares`).
    const loanPart = kind === 'income' && ruleLoan && rule.loanAmount ? { loanId: ruleLoan.id, amount: rule.loanAmount } : null
    const senderId = memberId ?? HOUSE_MEMBER_ID
    const repay = household && (rule.inflowKind ?? 'repay') === 'repay'
    const alsoIds = repay && rule.alsoFor?.length ? [...new Set(rule.alsoFor.filter((id) => id !== senderId))] : []
    const alsoFor = alsoIds.flatMap((id) => {
      if (!ctx.members) return [{ memberId: id, advance: false }]
      const m = ctx.members.find((x) => x.id === id)
      return m && !m.archived ? [{ memberId: m.id, advance: inflowOf(m) === 'advance', ...(inflowOf(m) === 'ask' ? { ask: true as const } : {}) }] : []
    })
    const surplusSplit = alsoFor.length > 0 && (rule.surplusSplit === 'even' || rule.surplusSplit === 'debts') ? rule.surplusSplit : undefined
    const said = archived
      ? 'kategoria reguły zarchiwizowana – wybierz nową'
      : rule.mode === 'keyword'
        ? `Twoje słowo „${rule.label || rule.match}”${byTitle ? ' w tytule' : ''}`
        : rule.mode === 'conditions'
          ? `Twoja reguła „${rule.label || rule.match}”`
          : 'reguła'
    return out(
      decision(kind, loanPart ? `${said} – w tym spłata pożyczki: ${ruleLoan!.name}` : said, {
        ...(loanPart ? { loanPart } : {}),
        ...(alsoFor.length ? { alsoFor } : {}),
        ...(surplusSplit ? { surplusSplit } : {}),
        source: archived ? 'none' : 'rule',
        ruleId: rule.id,
        byTitle,
        categoryId,
        refundable,
        household,
        memberId,
        inflowKind: household ? (rule.inflowKind ?? 'repay') : undefined,
        gift: refundable && !!rule.gift,
        share: kind === 'expense' && !refundable ? (rule.share ?? null) : null,
        // What the member's money beyond their debt is, as the member's setting says (D80 b; „ask” = income, D20) – a rule
        // of „spłata” too (AP-4: a rule learned from „spłata, reszta jako zaliczka” of 1.15.3+ gave the rest as income);
        // an explicit advance for the future – all of it.
        advance: household && (rule.inflowKind === 'advance' || (rule.inflowKind !== 'income' && inflowOf(ctx.members?.find((m) => m.id === (memberId ?? HOUSE_MEMBER_ID))) === 'advance')),
        counterAccountId: kind === 'transfer' ? rule.counterAccountId : null
      })
    )
  }
  // No rule, or a rule that gave way to what was recognized: the loan's repayment (B34) – from its day only.
  if (lent) return out(decision('loan', `zwrot pożyczki: ${lent.name}`, { loanId: lent.id }))
  if (direction === 'out' && isPit38Row(row)) return out(decision('tax', 'Podatek PIT-38'))
  // An own transfer and a member's money before XTB (B106): their title may name it („na portfel XTB”).
  if (own) {
    // The other account by its number – the other side's first, then the description's – never the file's own account
    // (drugi przegląd R1, 6: a CSV's description is its whole row, the account's own number in it).
    const numbered = (text: string) => {
      const digits = text.replace(/\D/g, '')
      return ctx.accountNumbers && digits.length >= 10
        ? (Object.entries(ctx.accountNumbers).find(([id, n]) => id !== ctx.accountId && n && n.length >= 10 && digits.includes(n))?.[0] ?? null)
        : null
    }
    const counterAccountId = numbered(row.accountNo) ?? numbered(row.description)
    return out(decision('transfer', 'przelew własny', counterAccountId ? { counterAccountId } : {}))
  }
  // A member's money: asked once what the rest beyond their debt is (D80 b).
  if (member) {
    const inflow = inflowOf(member)
    return out(
      decision('income', inflow === 'ask' ? `od domownika: ${member.name} – zaliczka czy przychód?` : `od domownika: ${member.name}`, {
        household: true,
        memberId: member.id,
        inflowKind: 'repay',
        advance: inflow === 'advance',
        source: inflow === 'ask' ? 'none' : 'builtin'
      })
    )
  }
  if (recognized?.kind === 'trading') return out(decision('trading', direction === 'out' ? 'dopłata do konta tradingowego XTB' : 'wypłata z konta tradingowego XTB'))
  if (cash) return out(decision('transfer', `wypłata z bankomatu – przelew własny → ${cash.name}`, { counterAccountId: cash.id }))
  if (ATM.test(op))
    return out(decision('expense', 'wypłata z bankomatu → Gotówka', { categoryId: usable(CASH_CATEGORY_ID, ctx.categories) }))
  if (isReturnOperation(op) && direction === 'in') {
    // A product return: a negative expense of the purchase's category (spec) – the purchases' rule says which, else the
    // chain's category.
    const bought = findRule(ctx.rules, target, 'out', row.amount, ctx.accountId)
    if (bought) {
      // Of a purchase a member finances – their money (B40); of a shared one – split as the purchase (D83).
      const expense = bought.kind === 'expense'
      const refundable = expense && bought.refundable
      // The purchase's category archived since (N86): the return waits for the user's category too.
      const categoryId = expense && bought.categoryId ? usable(bought.categoryId, ctx.categories) : null
      const archived = expense && !!bought.categoryId && !categoryId
      return out(
        decision('expense', archived ? 'zwrot towaru – kategoria reguły zarchiwizowana, wybierz nową' : 'zwrot towaru', {
          categoryId,
          refundable,
          memberId: refundable ? bought.memberId : null,
          gift: refundable && !!bought.gift,
          share: expense && !refundable ? (bought.share ?? null) : null,
          source: archived ? 'none' : 'rule',
          ruleId: bought.id
        })
      )
    }
    const past = pastCategory(row, target, brand, ctx)
    if (past) return out(decision('expense', `zwrot towaru – ${past.reason}`, { categoryId: past.categoryId, source: past.categoryId ? 'history' : 'none' }))
    const chain = brand.brand?.category ? placed(brand.brand.category, ctx.categories) : null
    if (chain) return out(decision('expense', `zwrot towaru – sieć ${brand.brand!.label}`, { categoryId: chain, source: 'brand' }))
    return out(decision('expense', 'zwrot towaru'))
  }
  if (direction === 'in') {
    const past = pastInflow(row, target, brand, ctx)
    if (past) return out(past)
    return out(decision('income', /^(PRZELEW|BLIK P2P|WPŁATA|WPLATA|UZNANIE)/.test(op) ? 'wpływ – przychód, zwrot od domownika albo przelew własny?' : 'wpływ', { source: 'none' }))
  }
  // Money out: the user's last choice for the brand (D3), then a chain of the dictionary, a keyword of the name or the
  // title.
  const chain = brand.brand?.category ? placed(brand.brand.category, ctx.categories) : null
  const inName = keywordIn(target.name)
  const kw = inName ?? keywordIn(target.title)
  const byWord = kw ? placed(kw.keyword.category, ctx.categories) : null
  const titleWord = chain || inName ? null : byWord
  const past = pastCategory(row, target, brand, ctx, titleWord)
  if (past) return out(decision('expense', past.reason, past.categoryId ? { categoryId: past.categoryId, source: 'history', byTitle: !!titleWord } : { source: 'none' }))
  if (/^(PROWIZJA|OPŁATA|OPLATA|ODSETKI|PODATEK OD ODSETEK)/.test(op)) return out(decision('expense', 'opłata banku', { source: 'none' }))
  if (chain) return out(decision('expense', `sieć ${brand.brand!.label}`, { categoryId: chain, source: 'brand' }))
  if (kw && byWord) return out(decision('expense', `słowo „${keywordText(inName ? row.counterparty : row.title, kw)}”${inName ? '' : ' w tytule'}`, { categoryId: byWord, source: 'keyword', byTitle: !inName }))
  return out(decision('expense', /^(PRZELEW|BLIK P2P|ZLECENIE|POLECENIE)/.test(op) ? 'przelew wychodzący – wydatek, za domownika albo przelew własny?' : 'zakup', { source: 'none' }))
}
