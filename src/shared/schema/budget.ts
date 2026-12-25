/**
 * The budget's settings in fi.json (shared by every computer): accounts, categories, layers, orders, the budget's
 * start and the import (rules learned from the user's decisions, D68). The defaults have fixed ids – the same in
 * every folder and on every computer – so a folder created from an older fi.json gets them on read.
 */
import { z } from 'zod'
import { clockTime, grosze, isoDate, isoDateTime, isoMonth, tagListSchema, ulidSchema } from './common'
import { shareSchema, TX_KINDS } from './records'

/** Fixed id of a default item: a valid ULID `01KDEF<kind><number>`. */
const fixedId = (kind: 'ACC' | 'CAT' | 'REG' | 'MEM', n: number) => `01KDEF${kind}${String(n).padStart(17, '0')}`

/**
 * A value of a known set that a newer version may extend (a new kind of account, a new system category): any string
 * is read and written back unchanged, so an older version on another computer never drops it; the code treats a value
 * it does not know as „none”.
 */
function openEnum<const T extends readonly string[]>(_values: T) {
  return z.custom<T[number] | (string & {})>((v) => typeof v === 'string' && v.length > 0 && v.length <= 60)
}

/** Drop a malformed item (no id, no name – a hand-edited fi.json) instead of failing the whole settings. */
function lenientList<T extends z.ZodType>(item: T) {
  return z.array(item.nullable().catch(null)).transform((xs) => xs.filter((x): x is NonNullable<z.output<T>> => x != null))
}

// ------------------------------------------------------------------ accounts

export const ACCOUNT_KINDS = ['bank', 'wallet', 'cash', 'other'] as const
export type AccountKind = (typeof ACCOUNT_KINDS)[number]

/** The cells' separators of a bank's CSV the mapping offers (AP-43). */
export const CSV_SEPARATORS = [';', ',', '\t', '|'] as const
/** How a bank's CSV is decoded: 'auto' – as mBank's (`decodeText`: BOM, UTF-8, else Windows-1250). */
export const CSV_ENCODINGS = ['auto', 'utf-8', 'windows-1250'] as const
/** The dates a bank writes (RRRR = year). */
export const CSV_DATE_FORMATS = ['RRRR-MM-DD', 'DD.MM.RRRR', 'DD-MM-RRRR', 'DD/MM/RRRR', 'MM/DD/RRRR', 'RRRR.MM.DD', 'RRRR/MM/DD'] as const
/** The decimal mark of the amounts: ',' – „1 234,56” (also „1.234,56”), '.' – „1,234.56” (also „1234.56”). */
export const CSV_DECIMALS = [',', '.'] as const

const csvColumn = z.number().int().min(0).max(199)

/**
 * What the columns of another bank's CSV are (AP-43, T460): set once in the import's wizard, kept at the account – its
 * next files are read by it. `credit` / `debit` – a bank writing money in and out in two columns instead of one signed
 * amount. A newer version's values (another separator, date format) are kept as they are (`openEnum`).
 */
export const csvColumnsSchema = z.looseObject({
  date: csvColumn,
  /** The day the bank booked it (its balance's place – `MbankRow.booked`). */
  booked: csvColumn.nullable().default(null),
  amount: csvColumn.nullable().default(null),
  credit: csvColumn.nullable().default(null),
  debit: csvColumn.nullable().default(null),
  description: csvColumn.nullable().default(null),
  counterparty: csvColumn.nullable().default(null),
  operation: csvColumn.nullable().default(null),
  balance: csvColumn.nullable().default(null),
  accountNo: csvColumn.nullable().default(null),
  currency: csvColumn.nullable().default(null)
})
export type CsvColumns = z.infer<typeof csvColumnsSchema>

export const csvMappingSchema = z.looseObject({
  separator: openEnum(CSV_SEPARATORS).default(';'),
  encoding: openEnum(CSV_ENCODINGS).default('auto'),
  /** Rows before the header (the bank's name, the account's data). */
  skipRows: z.number().int().min(0).max(200).default(0),
  /** The row after them names the columns; false – the operations start there. */
  header: z.boolean().default(true),
  /** The header's cells as the bank writes them: a file of the same layout is recognized by them. */
  headers: z.array(z.string().max(200)).max(200).default([]),
  dateFormat: openEnum(CSV_DATE_FORMATS).default('RRRR-MM-DD'),
  decimal: openEnum(CSV_DECIMALS).default(','),
  columns: csvColumnsSchema
})
export type CsvMapping = z.infer<typeof csvMappingSchema>

export const accountSchema = z.looseObject({
  id: ulidSchema,
  name: z.string().trim().min(1).max(40),
  kind: openEnum(ACCOUNT_KINDS).default('bank'),
  /** The bank export the import reads for this account (E2): mBank's, or another bank's CSV by `csvMapping` (AP-43). */
  importFormat: openEnum(['mbank', 'csv'] as const).nullable().default(null),
  /**
   * The columns of the account's CSV of another bank (AP-43, T460). One this version cannot read (a newer version's, a
   * broken one) stays in the file as it is – never erased by a write of fi.json (przegląd R1 9) – and the account with
   * it: the value may then be raw, so it is read only through `readCsvMapping` (null – the import asks for the columns).
   */
  csvMapping: csvMappingSchema.optional().catch((ctx) => ctx.input as CsvMapping),
  archived: z.boolean().default(false)
})
export type Account = z.infer<typeof accountSchema>

const mappingMemo = new WeakMap<object, CsvMapping | null>()
/**
 * An account's CSV mapping as this version reads it (przegląd R1 9): null – none, or one it cannot read (kept in the file
 * as it is, `accountSchema.csvMapping`) – the import asks for the columns again.
 */
export function readCsvMapping(a: Pick<Account, 'csvMapping'>): CsvMapping | null {
  const v: unknown = a.csvMapping
  if (v == null || typeof v !== 'object') return null
  let out = mappingMemo.get(v)
  if (out === undefined) {
    const parsed = csvMappingSchema.safeParse(v)
    mappingMemo.set(v, (out = parsed.success ? parsed.data : null))
  }
  return out
}

export const MBANK_ACCOUNT_ID = fixedId('ACC', 1)
export const XTB_WALLET_ACCOUNT_ID = fixedId('ACC', 2)
/** The cash in the wallet (D83, 1.5.0): money given back in cash comes onto it, cash expenses are typed from it. */
export const CASH_ACCOUNT_ID = fixedId('ACC', 3)

const cashAccount = (): Account => ({ id: CASH_ACCOUNT_ID, name: 'Gotówka', kind: 'cash', importFormat: null, archived: false })

/**
 * The cash of the budget (D83, D100 (1)): the active account of the kind 'cash' – the default one first. An ATM
 * withdrawal goes onto it as an own transfer (AP-33); null – none (the withdrawal is an expense „Gotówka”, as the spec).
 */
export function cashAccountOf<A extends Pick<Account, 'id' | 'kind' | 'archived'>>(accounts: readonly A[]): A | null {
  const live = accounts.filter((a) => a.kind === 'cash' && !a.archived)
  return live.find((a) => a.id === CASH_ACCOUNT_ID) ?? live[0] ?? null
}

/**
 * How the cash account comes when there is none (AP-33, T422 – offered, never done silently): an archived cash account
 * back ('restore'), else an account named „Gotówka” made the cash ('mark'), else a new one ('create' – the default id when
 * free). null – the budget has its cash.
 */
export function cashAccountOffer(accounts: readonly Account[], makeId: () => string): { kind: 'restore' | 'mark' | 'create'; account: Account } | null {
  if (cashAccountOf(accounts)) return null
  const old = accounts.find((a) => a.kind === 'cash' && a.id === CASH_ACCOUNT_ID) ?? accounts.find((a) => a.kind === 'cash')
  if (old) return { kind: 'restore', account: { ...old, archived: false } }
  const named = accounts.find((a) => a.name.trim().toLowerCase() === 'gotówka')
  if (named) return { kind: 'mark', account: { ...named, kind: 'cash', archived: false } }
  return { kind: 'create', account: { ...cashAccount(), id: accounts.some((a) => a.id === CASH_ACCOUNT_ID) ? makeId() : CASH_ACCOUNT_ID } }
}

/**
 * mBank (CSV import + quick entries), Portfel XTB (the bank account with a card, quick entries only – D9, D68) and the
 * cash (D83: what household members give back in cash, the expenses paid with it).
 */
export function defaultAccounts(): Account[] {
  return [
    { id: MBANK_ACCOUNT_ID, name: 'mBank', kind: 'bank', importFormat: 'mbank', archived: false },
    { id: XTB_WALLET_ACCOUNT_ID, name: 'Portfel XTB', kind: 'wallet', importFormat: null, archived: false },
    cashAccount()
  ]
}

// ------------------------------------------------------------------ categories

/** Whose envelope a main category's spending counts against (D16): today's energy, or a monthly limit. */
export const ENVELOPE_KINDS = ['daily', 'planned'] as const
export type EnvelopeKind = (typeof ENVELOPE_KINDS)[number]

export const categorySchema = z.looseObject({
  id: ulidSchema,
  name: z.string().trim().min(1).max(40),
  /** null = a main category. */
  parentId: ulidSchema.nullable().default(null),
  /** Main categories only (subcategories take their parent's); null = outside the envelopes. */
  envelope: openEnum(ENVELOPE_KINDS).nullable().default(null),
  /** A category the app relies on: 'cash' = an ATM withdrawal (spec, „Przypadki szczególne”). */
  system: openEnum(['cash'] as const).nullable().default(null),
  archived: z.boolean().default(false)
})
export type Category = z.infer<typeof categorySchema>

/** The envelope of a category as this version knows it (a value of a newer version = none). */
export function envelopeKind(c: Pick<Category, 'envelope'> | null | undefined): EnvelopeKind | null {
  const v = c?.envelope
  return v === 'daily' ? 'daily' : v === 'planned' ? 'planned' : null
}

export const CASH_CATEGORY_ID = fixedId('CAT', 10)

/** The starting categories (D25, D68): nine main ones with subcategories and the system „Gotówka”. */
const DEFAULT_CATEGORY_TREE: Array<{ n: number; name: string; envelope: EnvelopeKind; subs: string[] }> = [
  { n: 1, name: 'Jedzenie', envelope: 'daily', subs: ['zakupy spożywcze', 'na mieście', 'kawa i przekąski'] },
  { n: 2, name: 'Dom', envelope: 'planned', subs: ['czynsz i opłaty', 'media', 'wyposażenie', 'chemia'] },
  { n: 3, name: 'Auto', envelope: 'planned', subs: ['paliwo', 'serwis', 'ubezpieczenie', 'parking i opłaty', 'przejazdy'] },
  { n: 4, name: 'Zwierzęta', envelope: 'planned', subs: ['karma', 'weterynarz', 'akcesoria'] },
  { n: 5, name: 'Zdrowie', envelope: 'planned', subs: ['leki', 'lekarz', 'sport'] },
  { n: 6, name: 'Rozrywka i hobby', envelope: 'daily', subs: ['wyjścia', 'hobby', 'podróże'] },
  { n: 7, name: 'Subskrypcje i łączność', envelope: 'planned', subs: ['telefon', 'internet', 'streaming', 'aplikacje'] },
  { n: 8, name: 'Osobiste', envelope: 'daily', subs: ['ubrania', 'kosmetyki', 'fryzjer'] },
  { n: 9, name: 'Prezenty i inne', envelope: 'planned', subs: ['prezenty', 'inne'] }
]

/** Id of a default (sub)category: `n` main, `sub` 1… its subcategory (by the order above). */
export const defaultCategoryId = (n: number, sub = 0) => fixedId('CAT', n * 100 + sub)

export function defaultCategories(): Category[] {
  const out: Category[] = []
  for (const main of DEFAULT_CATEGORY_TREE) {
    const id = defaultCategoryId(main.n)
    out.push({ id, name: main.name, parentId: null, envelope: main.envelope, system: null, archived: false })
    main.subs.forEach((name, i) => out.push({ id: defaultCategoryId(main.n, i + 1), name, parentId: id, envelope: null, system: null, archived: false }))
  }
  out.push({ id: CASH_CATEGORY_ID, name: 'Gotówka', parentId: null, envelope: 'daily', system: 'cash', archived: false })
  return out
}

// ------------------------------------------------------------------ layers, orders, start

export const layersSchema = z.looseObject({
  /** Target of the shields in salaries (spec: 3). */
  shieldSalaries: z.number().int().min(1).max(24).catch(3).default(3),
  /** Target of the hull in months of average net costs (D12: 6). */
  hullMonths: z.number().int().min(1).max(36).catch(6).default(6),
  /** Average monthly net costs assumed while the history has fewer than 3 full months (start wizard, E3). */
  assumedCosts: grosze.min(0).nullable().catch(null).default(null)
})
export type LayersSettings = z.infer<typeof layersSchema>

/** The default orders (spec, „Rozkazy”); the game uses them from E7, the operations list shows the marks from E1. */
export const ordersSchema = z.looseObject({
  /** Minimum shields in salaries. */
  minShieldSalaries: z.number().min(0).max(24).catch(1).default(1),
  /** The load line: fixed costs at most this % of the salary. */
  cargoLimitPct: z.number().min(1).max(100).catch(40).default(40),
  /** Quiet hours (D40): a purchase in them needs a confirmation and a short entry. */
  quietHours: z
    .looseObject({ from: clockTime.catch('23:00').default('23:00'), to: clockTime.catch('05:00').default('05:00') })
    .catch({ from: '23:00', to: '05:00' })
    .prefault({}),
  /** From this amount the captain's log asks „plan czy impuls?” (D41). */
  impulseThreshold: grosze.min(0).catch(20000).default(20000),
  /** Top-ups of the XTB trading account only from the money free to decide (D23). */
  firewall: z.boolean().catch(true).default(true)
})
export type Orders = z.infer<typeof ordersSchema>

/**
 * How the start's balances of the accounts without their opening were settled (D143 – the cash, an archived account):
 * 'set' – the proposal „saldo na start: 0 zł” taken, 'kept' – refused, 'wizard' – by the start wizard itself (since 1.28.0,
 * with `budget.start`: every account's opening, an empty field 0 zł – T928).
 */
export const CASH_START_ANSWERS = ['set', 'kept', 'wizard'] as const
export type CashStartAnswer = (typeof CASH_START_ANSWERS)[number]

export const budgetStartSchema = z.looseObject({
  /** First day of the layers (the start wizard, E3); null = the earliest opening balance. */
  start: isoDate.nullable().catch(null).default(null),
  /** Split of the money at the start (wizard step 5); null = the docking order; the rest stays in the shields. */
  initial: z
    .looseObject({
      shields: grosze.min(0).default(0),
      hull: grosze.min(0).default(0),
      goals: z.record(ulidSchema, grosze.min(0)).default({}),
      /** Initial money already accumulated in periodic cargo tanks (`cycleMonths > 1`) on `start` (N-PC-7). */
      tanks: z.record(ulidSchema, grosze.min(0)).optional().catch(undefined)
    })
    .nullable()
    .catch(null)
    .default(null),
  /**
   * The one-time proposal „saldo na start: 0 zł” of a budget started without the openings of some accounts (D143, WAR-2 –
   * the cash, an archived account; one answer for them all – T986): 'set' – taken (the openings written), 'kept' –
   * refused (their history before the start stays in the start's money), 'wizard' – the start wizard set them (written with
   * `start` since 1.28.0 – never proposed); absent – a budget started before, not answered. Any value – never proposed
   * again (a newer version's value too).
   */
  cashStart: openEnum(CASH_START_ANSWERS).optional().catch(undefined),
  /** The last month approved in the card „Nowy miesiąc” (1.29.0, W6): on every device the card stays away in it. Absent – none yet. */
  monthApproved: isoMonth.optional().catch(undefined)
})
export type BudgetStart = z.infer<typeof budgetStartSchema>

// ------------------------------------------------------------------ import

/**
 * What a condition of a rule (1.16.0, AP-45) looks at; the direction is the rule's own `direction` – always with the
 * others („wpływy LUB …” would catch every inflow). A field this version does not know makes the rule inactive.
 */
export const RULE_CONDITION_FIELDS = ['counterparty', 'title', 'amount', 'account'] as const
export type RuleConditionField = (typeof RULE_CONDITION_FIELDS)[number]

/**
 * One condition of a rule of conditions (1.16.0, AP-45, T467): 'counterparty' – the name contains `value` (as a rule
 * „contains” – letters and digits, without the marks); 'title' – the title has the words of `value` (as a keyword – the
 * last word may go on); 'amount' – the amount without the sign from `min` to `max` (grosze, either may be absent);
 * 'account' – the operation's account `value`.
 */
export const ruleConditionSchema = z.looseObject({
  field: openEnum(RULE_CONDITION_FIELDS),
  value: z.string().max(200).optional(),
  min: grosze.min(0).nullable().optional(),
  max: grosze.min(0).nullable().optional()
})
export type RuleCondition = z.infer<typeof ruleConditionSchema>

/** At most this many conditions of one rule. */
export const MAX_RULE_CONDITIONS = 10

/** A rule's conditions as this version reads them (`conditionsOf`): at most `MAX_RULE_CONDITIONS`, each whole. */
export const ruleConditionsSchema = z.array(ruleConditionSchema).max(MAX_RULE_CONDITIONS)
/** How a rule's conditions join (`combineOf`). */
export const ruleCombineSchema = openEnum(['all', 'any'] as const)

/**
 * A field a newer version may write so that this one cannot read it (przegląd R1 9): kept as it is in the file – main
 * parses fi.json before every write, a value made `undefined` would be erased – and typed `unknown`: read only through
 * its schema (`conditionsOf`, `combineOf`); one it cannot read is „unknown” (the rule is not applied).
 */
const kept = <T extends z.ZodType>(schema: T) => z.union([schema, z.unknown()]).optional()

/**
 * A rule field a newer version may extend (T504): kept as-is in fi.json instead of being erased by `.catch(undefined)`,
 * while keeping its TypeScript type and format-folderu metadata (`_keptInner`). `readableRuleFields` tells whether all
 * such fields on a parsed rule are understood by this version; otherwise `unreadableRule` marks the rule read-only.
 */
const keptField = <T extends z.ZodType>(schema: T): z.ZodOptional<T> => {
  const union = z.union([schema, z.unknown()])
  ;(union as unknown as { _keptInner?: T })._keptInner = schema
  return union.optional() as unknown as z.ZodOptional<T>
}

const keptDefault = <T extends z.ZodType>(schema: T, def: z.output<T>): z.ZodDefault<T> => {
  const union = z.union([schema, z.unknown()])
  ;(union as unknown as { _keptInner?: T })._keptInner = schema
  return union.default(def) as unknown as z.ZodDefault<T>
}

/**
 * A rule of the import (E2): an operation of this counterparty becomes … Learned from the user's decisions (the
 * group categorization) or written in the settings. The bank's own categories are a weak hint only (D68).
 */
export const importRuleSchema = z.looseObject({
  id: ulidSchema,
  /**
   * 'exact': the brand key (`brandOf`, 1.2.1) or the whole name's key (`counterpartyKey`, rules learned before);
   * 'contains': a fragment of either; 'keyword': folded words in the name or the title (`normalizeKeyword`, the last
   * word may go on – „cukierni” = cukiernia). An older version ignores a mode it does not know. Up to the bank's name
   * (300, as `counterparty`): a key learned from a long name is never left out of the list on save (SCH-2) – a version
   * before it (200) does not see such a rule.
   */
  match: z.string().min(1).max(300),
  /**
   * 'amount' (1.5.1, F22): the brand key as 'exact', for an operation up to `maxAmount` – before the brand's 'exact' one
   * („Orlen do 40 zł → kawa”, the rest „paliwo”); an older version ignores it and takes the brand's plain rule.
   */
  mode: openEnum(['exact', 'contains', 'keyword', 'amount', 'conditions'] as const).default('exact'),
  /** The 'amount' rule's limit: the operation's amount up to it (grosze, without the sign). */
  maxAmount: keptField(z.number().int().positive().nullable()),
  /**
   * 'conditions' (1.16.0, AP-45, T467): the rule's conditions, joined by `combine` – 'all' (I), 'any' (LUB); `match` is
   * then only the rule's text for the search. The mode is the field of compatibility: a version before 1.16.0 does not
   * know it and applies no such rule (reading `match` alone, a rule of more conditions would catch too much).
   */
  conditions: kept(ruleConditionsSchema),
  combine: kept(ruleCombineSchema),
  /**
   * Also for the entries typed by hand (1.16.0, AP-45, T470): the quick entry and the operation's editor propose the
   * rule's decision (category, who pays) once the name or the title fits it – to accept, never saved by itself. Absent =
   * the import only.
   */
  manual: keptField(z.boolean()),
  /** Money in or out; null = both. */
  direction: openEnum(['in', 'out'] as const).nullable().default(null),
  /** An optional counterparty constraint for a keyword rule (e.g. transfer from person X with title Y). */
  counterparty: keptField(z.string().max(300)),
  /** The counterparty as the bank writes it (for the list of rules) – up to the bank's name, 300 (SCH-2, as `match`). */
  label: z.string().max(300).default(''),
  kind: openEnum(TX_KINDS).default('expense'),
  categoryId: ulidSchema.nullable().default(null),
  refundable: z.boolean().default(false),
  /** A household member (D20): money from them proposes repaying the house receivable first. */
  household: z.boolean().default(false),
  /** The household member (D80): who finances an expense („refundable”), whose money an income is („household”); null = the first. */
  memberId: keptDefault(ulidSchema.nullable(), null),
  /** Purpose of an incoming transfer: 'repay' (default), 'income' (independent income), 'advance' (deposit). */
  inflowKind: keptField(z.enum(['repay', 'income', 'advance'])),
  /**
   * Other household members whose debts an incoming repayment transfer also settles („w tym za”, D102): debts first,
   * without fixed PLN amounts. Absent = only `memberId`.
   */
  alsoFor: keptField(z.array(ulidSchema).max(20)),
  /**
   * How to split the surplus beyond all debts of `memberId` and `alsoFor` (D102): 'even' (equally), 'debts'
   * (proportionally to the debts settled by the transfer); absent = all surplus stays with `memberId`.
   */
  surplusSplit: keptField(z.enum(['even', 'debts'])),
  /** A purchase the member gives (D83, with `refundable`): nobody owes it. Absent = no. */
  gift: keptField(z.boolean()),
  /** A purchase financed by several people (D83): each row's amount split so (`calc/share.ts`). Absent / null = none. */
  share: keptField(shareSchema.nullable()),
  counterAccountId: ulidSchema.nullable().default(null),
  /**
   * A loan given of the Radar the money repays (D100, T358): of a rule of kind 'loan' – the whole inflow; of an income's
   * rule with `loanAmount` – that part of each inflow, the rest as the rule says. Only while the loan is open, from its
   * day (`loanFor`'s conditions); otherwise the rule gives way (its part is left out). Absent = none (an older version
   * reads a rule of kind 'loan' as a proposal of before 1.5.1, the part – not at all).
   */
  loanId: keptField(ulidSchema.nullable()),
  /** The part of each inflow repaying `loanId` (grosze, D100); absent = the whole inflow (a rule of kind 'loan'). */
  loanAmount: keptField(z.number().int().positive().nullable()),
  /** Tags the rule gives (1.10.0, F17 – „Netia → #ulga-internet”); absent = none. An older version ignores them. */
  tags: keptField(tagListSchema),
  /** false = written or edited by the user in the settings (never overwritten by learning). */
  learned: z.boolean().default(true),
  hits: z.number().int().min(0).default(0),
  updatedAt: isoDateTime
})
export type ImportRule = z.infer<typeof importRuleSchema>

const RULE_MODES: ReadonlySet<string> = new Set(['exact', 'contains', 'keyword', 'amount', 'conditions'])

/** Do all decision and match fields of a rule conform to this version's schema (T504)? */
export function readableRuleFields(rule: ImportRule): boolean {
  if (!RULE_MODES.has(rule.mode)) return false
  if (!(TX_KINDS as readonly string[]).includes(rule.kind)) return false
  if (rule.direction !== null && rule.direction !== 'in' && rule.direction !== 'out') return false
  if (rule.maxAmount !== undefined && rule.maxAmount !== null && (typeof rule.maxAmount !== 'number' || !Number.isInteger(rule.maxAmount) || rule.maxAmount <= 0)) return false
  if (rule.manual !== undefined && typeof rule.manual !== 'boolean') return false
  if (rule.counterparty !== undefined && (typeof rule.counterparty !== 'string' || rule.counterparty.length > 300)) return false
  if (rule.memberId !== null && !ulidSchema.safeParse(rule.memberId).success) return false
  if (rule.inflowKind !== undefined && rule.inflowKind !== 'repay' && rule.inflowKind !== 'income' && rule.inflowKind !== 'advance') return false
  if (rule.alsoFor !== undefined && !z.array(ulidSchema).max(20).safeParse(rule.alsoFor).success) return false
  if (rule.surplusSplit !== undefined && rule.surplusSplit !== 'even' && rule.surplusSplit !== 'debts') return false
  if (rule.gift !== undefined && typeof rule.gift !== 'boolean') return false
  if (rule.share !== undefined && rule.share !== null && !shareSchema.safeParse(rule.share).success) return false
  if (rule.loanId !== undefined && rule.loanId !== null && !ulidSchema.safeParse(rule.loanId).success) return false
  if (rule.loanAmount !== undefined && rule.loanAmount !== null && (typeof rule.loanAmount !== 'number' || !Number.isInteger(rule.loanAmount) || rule.loanAmount <= 0)) return false
  if (rule.tags !== undefined && !tagListSchema.safeParse(rule.tags).success) return false
  return true
}

const conditionsMemo = new WeakMap<object, RuleCondition[] | null>()
/**
 * A rule's conditions as this version reads them (AP-45, przegląd R1 9): null – none, or ones it cannot read (more than
 * `MAX_RULE_CONDITIONS`, a newer version's, broken – kept in the file as they are): such a rule is not applied.
 */
export function conditionsOf(rule: Pick<ImportRule, 'conditions'>): RuleCondition[] | null {
  const v: unknown = rule.conditions
  if (!Array.isArray(v)) return null
  let out = conditionsMemo.get(v)
  if (out === undefined) {
    const parsed = ruleConditionsSchema.safeParse(v)
    conditionsMemo.set(v, (out = parsed.success ? parsed.data : null))
  }
  return out
}

/** How a rule's conditions join: absent – „wszystkie”; a value this version cannot read – null (the rule not applied). */
export function combineOf(rule: Pick<ImportRule, 'combine'>): 'all' | 'any' | null {
  const v: unknown = rule.combine
  return v === undefined ? 'all' : v === 'all' || v === 'any' ? v : null
}

/** Names the user said are one counterparty (1.2.2, D78): this brand key is grouped and ruled as `to`. */
export const brandAliasSchema = z.looseObject({
  to: z.string().min(1).max(200),
  /** The merged name and the one it was merged into, as the bank wrote them (for the list in the settings). */
  label: z.string().max(200).catch('').default(''),
  toLabel: z.string().max(200).catch('').default(''),
  at: z.string().max(40).catch('').default('')
})
export type BrandAlias = z.infer<typeof brandAliasSchema>

/** A record of the settings one bad entry of which (a hand-edited fi.json) drops itself, not the others. */
const lenientRecord = <T extends z.ZodType>(value: T) => {
  const rec = z.record(z.string(), z.unknown())
  ;(rec as unknown as { _lenientValue?: T })._lenientValue = value
  const pipe = rec
    .catch({})
    .default({})
    .transform((r) => {
      const out: Record<string, z.infer<T>> = {}
      for (const [k, v] of Object.entries(r)) {
        const parsed = k.length > 0 && k.length <= 300 ? value.safeParse(v) : null
        if (parsed?.success) out[k] = parsed.data
      }
      return out
    })
  ;(pipe as unknown as { _lenientValue?: T })._lenientValue = value
  return pipe
}

const notDuplicatesRecord = () => {
  const rec = z.record(z.string(), z.unknown())
  ;(rec as unknown as { _lenientValue?: z.ZodString })._lenientValue = z.string()
  return rec
    .catch({})
    .default({})
    .transform((r) => Object.fromEntries(Object.entries(r).filter((e): e is [string, string] => e[0].length <= 300 && typeof e[1] === 'string')))
}

/** The days without an import after which it is recalled – the choices of Ustawienia → Powiadomienia (D167, P4). */
export const IMPORT_REMIND_CHOICES = [3, 7, 14] as const
export const IMPORT_REMIND_DEFAULT = 7

export const importSettingsSchema = z.looseObject({
  /** The account holder's names as the bank writes them: transfers to / from them are own transfers. */
  ownNames: z.array(z.string().trim().min(1).max(120)).catch([]).default([]),
  rules: lenientList(importRuleSchema).catch([]).default([]),
  /** Last import per account (a reminder of an overdue import, E4). */
  lastImport: z.record(ulidSchema, isoDateTime).catch({}).default({}),
  /**
   * The last day the files imported to each account cover (1.5.0, B18): the latest period's end – the money of the days
   * up to it is in the budget (the docking's „Portfel XTB?” waits for it, not for the moment of the import).
   */
  coveredTo: z.record(ulidSchema, isoDate).catch({}).default({}),
  /** An import is recalled from this day without one (1.29.0, P4) – the notice and the line of „Do zrobienia” alike. */
  remindDays: z.number().int().min(1).max(366).catch(IMPORT_REMIND_DEFAULT).default(IMPORT_REMIND_DEFAULT),
  /**
   * The imports (E7: the mission „Łączność z bazą”): time → account, the last 100. A record, so two computers' imports
   * merge key by key (an array would be one conflicting field).
   */
  log: z.record(isoDateTime, ulidSchema).catch({}).default({}),
  /**
   * The bank's account number of each account's files (1.5.1, F4): a file of another account is said before it is
   * imported. The last imported one (a new account at the bank says it once).
   */
  accountNumbers: lenientRecord(z.string().max(80)),
  /**
   * Groups of operations the user said are no duplicates (`duplicateKey` / `rowKey` → when, 1.2.1): not offered again.
   * One bad entry (a hand-edited fi.json) drops itself, not the others.
   */
  notDuplicates: notDuplicatesRecord(),
  /**
   * Names merged by the user (1.2.2, D78): a brand key → the key it is one with („MOKKA CAFE” = „KAWIARNIA MOKKA”) –
   * one group in the import, one rule. A record, so two computers' merges join key by key.
   */
  aliases: lenientRecord(brandAliasSchema).transform((r) => Object.fromEntries(Object.entries(r).filter(([k, a]) => a.to !== k))),
  /** Pairs of names the user said are not one (`pairKey` → when, 1.2.2): not offered again. */
  notSimilar: lenientRecord(z.string().max(40))
})
export type ImportSettings = z.infer<typeof importSettingsSchema>

// ------------------------------------------------------------------ the household (D80, 1.3.0)

/** What a member's money beyond what they owe is: asked once, then remembered (D80 b). */
export const MEMBER_INFLOWS = ['ask', 'advance', 'income'] as const
export type MemberInflow = (typeof MEMBER_INFLOWS)[number]

/** A member's balance when the settlements start (D81): what they owed then and what they had paid ahead (grosze). */
export const memberOpeningSchema = z.looseObject({
  owed: z.number().int().min(0).catch(0).default(0),
  deposit: z.number().int().min(0).catch(0).default(0),
  /**
   * The day of the oldest purchase the owed part comes from (N41): the reminder after 30 days and the lists count from
   * it. null = not known (typed by hand); absent = set before 1.6.2 (stamped once from the ledger as 1.3.0 counted it).
   */
  since: isoDate.nullable().optional().catch(undefined)
})
export type MemberOpening = z.infer<typeof memberOpeningSchema>

/** The most names in the bank a member keeps (beyond it the list would be read as empty – kept below by the screens). */
export const MAX_BANK_NAMES = 20

export const householdMemberSchema = z.looseObject({
  id: ulidSchema,
  name: z.string().trim().min(1).max(40),
  /** The member's names as the bank writes them: the import knows their transfers by them. */
  bankNames: z.array(z.string().trim().min(1).max(120)).max(MAX_BANK_NAMES).catch([]).default([]),
  inflow: openEnum(MEMBER_INFLOWS).catch('ask').default('ask'),
  archived: z.boolean().default(false),
  /**
   * Another member their money usually comes through (D81: no bank of their own) – a hint at that member's transfers
   * („+ także za …”), never applied by itself.
   */
  via: ulidSchema.nullable().catch(null).default(null),
  /** Their balance at the settlements' start (`HouseholdSettings.since`). */
  opening: memberOpeningSchema.catch({ owed: 0, deposit: 0 }).prefault({})
})
export type HouseholdMember = z.infer<typeof householdMemberSchema>

/**
 * The first member: the house of D21 („do zwrotu”, one receivable). Operations marked before 1.3.0 – and any without a
 * member – are theirs; renamed to the person who pays, they need no other change.
 */
export const HOUSE_MEMBER_ID = fixedId('MEM', 1)

export function defaultMembers(): HouseholdMember[] {
  return [{ id: HOUSE_MEMBER_ID, name: 'Dom', bankNames: [], inflow: 'ask', archived: false, via: null, opening: { owed: 0, deposit: 0 } }]
}

/** A member's inflow as this version knows it (a value of a newer version = ask). */
export function inflowOf(m: Pick<HouseholdMember, 'inflow'> | null | undefined): MemberInflow {
  const v = m?.inflow
  return v === 'advance' ? 'advance' : v === 'income' ? 'income' : 'ask'
}

export const householdSettingsSchema = z.looseObject({
  members: lenientList(householdMemberSchema).catch(defaultMembers).default(defaultMembers),
  /**
   * The settlements' start (D81): the members' balances count from it (their `opening` then); their money before it is
   * not income (the statistics). Absent = not chosen yet (1.4.0 sets the day it first opens the folder); null = from the
   * budget's start (as 1.3.0).
   */
  since: isoDate.nullable().optional().catch(undefined),
  /**
   * The operations the members' balances at `since` take in (1.5.0, B14): the household's operations dated from the
   * budget's start to the day before `since` when the balances were set (the seed, a new date; a folder of before 1.5.0
   * – its first start of 1.5.0). One dated before `since` and not among them – added later (a late import of the bank,
   * another computer), its date or its members changed since – counts right after them. Absent = all of them (1.4.x).
   */
  openingIds: z.array(z.string()).optional().catch(undefined),
  /**
   * From this day a member's money pays back only the purchases it names (1.12.0, D91 – `calc/household.ts`): what it
   * repays beyond them waits to be assigned; before it, the oldest purchases too (as before 1.12.0). Absent = not set
   * yet (1.12.0 sets the day it first opens the folder); null = from the start.
   */
  assignFrom: isoDate.nullable().optional().catch(undefined)
})
export type HouseholdSettings = z.infer<typeof householdSettingsSchema>

// ------------------------------------------------------------------ ICT Trade Journal (E5)

/** What the folder keeps of ICTTJ (the same on every computer; the folder's path is the computer's – T12). */
export const ictjSettingsSchema = z.looseObject({
  /** The forecast scenario whose goals are the ship's ICTTJ goals (null = the one changed last in ICTTJ). */
  forecastId: z.string().max(100).nullable().catch(null).default(null),
  /** ICTTJ entries that are not to be docked (the money went elsewhere). */
  skipped: z.array(z.string().max(100)).catch([]).default([])
})
export type IctjSettings = z.infer<typeof ictjSettingsSchema>

// ------------------------------------------------------------------ the game (E7)

/** The command's start and thresholds (D73): one for the folder, changed in Dowództwo. */
export const gameSettingsSchema = z.looseObject({
  /** The first rated day: the first full day after 1.2.0 ran (set once, by the first computer); null = not yet. */
  start: isoDate.nullable().catch(null).default(null),
  /** A promotion: this many compliant days within the last `windowDays`, counted since the last change of rank. */
  promoteDays: z.number().int().min(1).max(366).catch(30).default(30),
  windowDays: z.number().int().min(1).max(366).catch(35).default(35),
  /** A planned envelope over its limit by more than this % is a serious violation. */
  seriousEnvelopePct: z.number().int().min(0).max(500).catch(20).default(20),
  /** This many serious violations in a calendar month demote. */
  demoteSerious: z.number().int().min(1).max(31).catch(3).default(3),
  /** A mission done counts as this many compliant days. */
  missionDays: z.number().int().min(0).max(30).catch(3).default(3),
  /** Days confirmed without expenses in the evening report (F13): day → when. Written until 1.29.0 only (D167); they still close their evening. */
  noSpend: z.record(isoDate, isoDateTime).catch({}).default({})
})
export type GameSettings = z.infer<typeof gameSettingsSchema>

// ------------------------------------------------------------------ items added by later versions

const starterRule = (n: number, match: string, label: string, categoryId: string): ImportRule => ({
  id: fixedId('REG', n),
  match,
  mode: 'exact',
  direction: 'out',
  label,
  kind: 'expense',
  categoryId,
  refundable: false,
  household: false,
  memberId: null,
  counterAccountId: null,
  learned: true,
  hits: 0,
  updatedAt: '2026-10-17T00:00:00.000Z'
})

/**
 * Items a version adds to every folder once (D69): a new default category, a starter rule. `settings.seeded`
 * remembers what was added, so an archived category or a deleted rule never comes back.
 */
const SEEDS: ReadonlyArray<{ id: string; category?: () => Category; rule?: ImportRule; account?: () => Account }> = [
  { id: 'category:auto-przejazdy', category: () => defaultCategories().find((c) => c.id === defaultCategoryId(3, 5))! },
  // Taxi rides are going out, trains are travel (D69).
  { id: 'rule:bolt', rule: starterRule(1, 'bolt', 'Bolt', defaultCategoryId(6)) },
  { id: 'rule:koleo', rule: starterRule(2, 'koleo', 'KOLEO', defaultCategoryId(3, 5)) },
  // The cash account (D83, 1.5.0) – a name the folder has already (an account typed by hand) keeps it out.
  { id: 'account:gotowka', account: cashAccount }
]

type Seedable = { accounts: Account[]; categories: Category[]; import: ImportSettings; seeded: string[] }

/** The settings with the seeds not added yet (the same object when there is nothing to add). */
export function seedSettings<T extends Seedable>(s: T): T {
  const todo = SEEDS.filter((x) => !s.seeded.includes(x.id))
  if (!todo.length) return s
  let accounts = s.accounts
  let categories = s.categories
  let rules = s.import.rules
  for (const x of todo) {
    const a = x.account?.()
    if (a && !accounts.some((y) => y.id === a.id || y.name.toLowerCase() === a.name.toLowerCase())) accounts = [...accounts, a]
    const c = x.category?.()
    if (c && !categories.some((y) => y.id === c.id) && categories.some((y) => y.id === c.parentId)) categories = [...categories, c]
    const r = x.rule
    if (r && !rules.some((y) => y.id === r.id || (y.match === r.match && (y.direction ?? r.direction) === r.direction))) rules = [...rules, r]
  }
  return { ...s, accounts, categories, import: { ...s.import, rules }, seeded: [...s.seeded, ...todo.map((x) => x.id)] }
}

// ------------------------------------------------------------------ the cargo hold and the sensors (1.9.0)

export const cargoSettingsSchema = z.looseObject({
  /** The payees (`counterpartyKey`) whose recurring payments are not proposed for the hold (F23 – „Nie proponuj”). */
  ignored: z.array(z.string().max(300)).catch([]).default([])
})

export const anomalySettingsSchema = z.looseObject({
  /** The anomalies said „w porządku” to (F31): their keys – never reported again. */
  ok: z.array(z.string().max(200)).catch([]).default([])
})

// ------------------------------------------------------------------ the forecast for years (1.17.0)

/** The forecast's scenarios (AP-44): the cautious, the base and the optimistic one. */
export const FORECAST_SCENARIOS = ['cautious', 'base', 'optimistic'] as const
export type ForecastScenario = (typeof FORECAST_SCENARIOS)[number]

/**
 * One scenario's assumptions of the forecast for years (AP-44, T488) – typed by the captain, shared by the computers:
 * the income from work and the costs grow by % a year, the ICTTJ deliveries a year are the captain's assumption (never
 * read from ICTTJ – the trading is not FI's), the one-off expenses a year in today's prices. A field out of its range
 * (a hand-edited fi.json) – the scenario counts by its defaults and the screen says so (`unreadableScenarios`).
 */
export const FORECAST_PCT_RANGE = [-50, 100] as const
/** The most a scenario's amount a year may be: 100 000 000 zł (the fields refuse more with a message – AP-15). */
export const FORECAST_MAX_AMOUNT = 100_000_000_00
export const forecastAssumptionsSchema = z.looseObject({
  wages: z.number().min(FORECAST_PCT_RANGE[0]).max(FORECAST_PCT_RANGE[1]),
  inflation: z.number().min(FORECAST_PCT_RANGE[0]).max(FORECAST_PCT_RANGE[1]),
  deliveries: grosze.min(0).max(FORECAST_MAX_AMOUNT),
  oneOff: grosze.min(0).max(FORECAST_MAX_AMOUNT)
})
export type ForecastAssumptions = z.infer<typeof forecastAssumptionsSchema>

/**
 * The scenarios edited (AP-44): absent – the scenario's defaults. One that does not read is kept as it is in the file
 * (R2 review – never dropped on the next save, never silently the defaults): `calc/forecast.ts` reads it (`readScenario`).
 */
const savedScenario = z.union([forecastAssumptionsSchema, z.unknown()]).optional()
export const forecastSettingsSchema = z.looseObject({
  cautious: savedScenario,
  base: savedScenario,
  optimistic: savedScenario
})
export type ForecastSettings = z.infer<typeof forecastSettingsSchema>

// ------------------------------------------------------------------ the intelligence (1.10.0)

export const intelSettingsSchema = z.looseObject({
  /** A tag's goal of the star map (F17 – „Ekspedycja: wydano 4 320 z 5 000 zł celu”): the tag's key → the goal's id. */
  tagGoals: lenientRecord(ulidSchema),
  /**
   * The CPI of GUS typed by hand, month by month (F36, D87 – no network): the year-on-year change in % as published
   * („4,9”) – „Twoja inflacja” against it.
   */
  cpi: lenientRecord(z.number().min(-50).max(200)).transform((r) => Object.fromEntries(Object.entries(r).filter(([k]) => /^\d{4}-(0[1-9]|1[0-2])$/.test(k)))),
  /**
   * The forecast for years' assumptions (1.17.0, AP-44, T488 – additive, no `SCHEMA_VERSION` change): absent – every
   * scenario by its defaults; an older version keeps it (a loose object).
   */
  forecast: forecastSettingsSchema.optional().catch(undefined)
})

// ------------------------------------------------------------------ saved views of Operacje (1.7.0, F18)

export const operationViewSchema = z.looseObject({
  id: z.string().min(1).max(64),
  name: z.string().trim().min(1).max(80),
  /** The list's filter as Operacje keeps it – `shared/operationsView.ts` `filterOf` reads it (a newer version's fields kept). */
  filter: z.record(z.string(), z.unknown()).catch({}),
  /** The view's period comes with it; without it the list keeps the period it shows. */
  withPeriod: z.boolean().catch(false).default(false)
})
export type OperationView = z.infer<typeof operationViewSchema>

export const budgetSettingsShape = {
  accounts: lenientList(accountSchema).catch(defaultAccounts).default(defaultAccounts),
  categories: lenientList(categorySchema).catch(defaultCategories).default(defaultCategories),
  layers: layersSchema.prefault({}),
  orders: ordersSchema.prefault({}),
  budget: budgetStartSchema.prefault({}),
  import: importSettingsSchema.prefault({}),
  household: householdSettingsSchema.prefault({}),
  ictj: ictjSettingsSchema.prefault({}),
  game: gameSettingsSchema.prefault({}),
  /** `SEEDS` already added to this folder. */
  seeded: z.array(z.string().max(60)).catch([]).default([]),
  /** Saved views of Operacje (F18): chips over the list, shared by the computers. */
  operationViews: lenientList(operationViewSchema).catch([]).default([]),
  cargo: cargoSettingsSchema.prefault({}),
  anomalies: anomalySettingsSchema.prefault({}),
  intel: intelSettingsSchema.prefault({})
}
