/**
 * D3 (T991, T992): a shop's category chosen once works in every import – by the brand, „jak ostatnio”; a constant sender
 * is no more „do decyzji”. The plan is made as the app makes it (`planFor` of a `PlanSource`).
 */
import { describe, expect, it } from 'vitest'
import { createDefaultSettings } from '@shared/defaults'
import { answer, analysisFromWire, planFor, type AnalyzeMessage, type PlanSource } from '@shared/import/analyze'
import type { MbankFile, MbankRow } from '@shared/import/mbank'
import { buildImport, importGroups, type ImportChoices, type ImportPlan } from '@shared/import/reconcile'
import type { ImportDecision } from '@shared/import/classify'
import {
  defaultCategoryId,
  householdMemberSchema,
  importRuleSchema,
  loanSchema,
  containerSchema,
  MBANK_ACCOUNT_ID,
  SCHEMA_VERSION,
  transactionSchema,
  XTB_WALLET_ACCOUNT_ID,
  type ImportRule,
  type Transaction
} from '@shared/schema'

const NOW = '2026-12-01T09:00:00.000Z'
const LATER = '2026-12-20T09:00:00.000Z'
const fi = createDefaultSettings(NOW).settings
const FOOD = defaultCategoryId(1, 1)
const EAT = defaultCategoryId(1, 2)
const COFFEE = defaultCategoryId(1, 3)
const RENT = defaultCategoryId(2, 1)
const BILLS = defaultCategoryId(2, 2)
const HOME = defaultCategoryId(2, 3)
const FUN = defaultCategoryId(6, 1)
const GIFTS = defaultCategoryId(9, 1)
const CARD = 'ZAKUP PRZY UŻYCIU KARTY W KRAJU'
const TRANSFER_OUT = 'PRZELEW ZEWNĘTRZNY WYCHODZĄCY'
const TRANSFER_IN = 'PRZELEW ZEWNĘTRZNY PRZYCHODZĄCY'

let seq = 0
const makeId = () => `01KD3${String(++seq).padStart(21, '0')}`
const emptyChoices = (): ImportChoices => ({ themes: {}, rememberThemes: {}, groups: {}, rows: {}, remember: {}, noMerge: {}, removeVanished: {}, restoreDeleted: {}, skip: {}, moveHere: {} })

const row = (counterparty: string, amount: number, over: Partial<MbankRow> = {}): MbankRow =>
  ({
    line: 1,
    date: '2026-12-18',
    description: `${counterparty} ${over.title ?? ''} ${over.operation ?? CARD}`,
    operation: CARD,
    counterparty,
    title: '',
    accountNo: '',
    category: '',
    amount,
    pending: false,
    ...over
  }) as MbankRow

const fileOf = (rows: MbankRow[]): MbankFile => ({ format: 'lista', client: 'JAN KAPITAN', account: null, period: { from: '2026-12-15', to: '2026-12-20' }, rows, skipped: [] }) as unknown as MbankFile

/** An operation typed by hand. */
const typed = (counterparty: string, amount: number, over: Partial<Transaction> = {}): Transaction =>
  transactionSchema.parse({ schemaVersion: SCHEMA_VERSION, id: makeId(), createdAt: NOW, updatedAt: NOW, date: '2026-12-01', accountId: MBANK_ACCOUNT_ID, amount, counterparty, ...over })

/** An operation an import made (its category – by the import itself, or changed since). */
function imported(counterparty: string, amount: number, over: Partial<Transaction> & { operation?: string } = {}): Transaction {
  const { operation = CARD, ...rest } = over
  const description = `${counterparty} ${rest.title ?? ''} ${operation}`
  return typed(counterparty, amount, { ...rest, bank: { format: 'mbank', key: `mbank:${++seq}`, description, counterparty, operation, category: '', pending: false, importedAt: NOW, source: 'lista' } })
}

const source = (transactions: Transaction[], over: Partial<PlanSource> = {}): PlanSource => ({
  transactions,
  containers: [],
  loans: [],
  accounts: fi.accounts,
  categories: fi.categories,
  rules: [],
  aliases: {},
  members: [],
  ownNames: ['JAN KAPITAN'],
  accountNumbers: {},
  locked: new Set(),
  docked: new Set(),
  ...over
})

const planned = (rows: MbankRow[], transactions: Transaction[], over: Partial<PlanSource> = {}): ImportPlan =>
  planFor({ file: fileOf(rows), accountId: MBANK_ACCOUNT_ID, source: source(transactions, over), deletedKeys: new Set(), deletedRows: [] })

/** The decision of one row of the file. */
function decide(r: MbankRow, transactions: Transaction[], over: Partial<PlanSource> = {}): ImportDecision {
  const p = planned([r], transactions, over).rows[0]!
  if (p.status !== 'new') throw new Error(`wiersz ${p.status}`)
  return p.decision
}

const rule = (over: Partial<ImportRule>): ImportRule =>
  importRuleSchema.parse({ id: makeId(), match: 'werandagorna', mode: 'exact', direction: 'out', label: 'WERANDA GORNA', kind: 'expense', categoryId: HOME, learned: true, hits: 1, updatedAt: NOW, ...over })

describe('D3: kategoria sklepu wybrana raz działa w każdym imporcie (T991)', () => {
  it('sklep spoza słownika z kategorią w historii: „jak ostatnio”, operacja dostaje kategorię – wpisany ręcznie, zaimportowany z decyzją, poprawiony', () => {
    for (const before of [typed('Weranda Górna', -5800, { categoryId: EAT }), imported('WERANDA GORNA', -5800, { categoryId: EAT })]) {
      const plan = planned([row('WERANDA GORNA', -3100, { category: 'Jedzenie poza domem' })], [before])
      const p = plan.rows[0]!
      expect(p).toMatchObject({ status: 'new', decision: { kind: 'expense', categoryId: EAT, source: 'history', byTitle: false } })
      expect(importGroups(plan)[0]).toMatchObject({ source: 'history', proposed: { categoryId: EAT } })
      expect(buildImport(plan, emptyChoices(), { now: LATER, makeId, rules: [] }).create[0]).toMatchObject({ categoryId: EAT, counterparty: 'WERANDA GORNA' })
    }
    // Nothing chosen before – the user decides; the bank's category only hints.
    expect(decide(row('WERANDA GORNA', -3100, { category: 'Jedzenie poza domem' }), [typed('WERANDA GORNA', -5800)])).toMatchObject({ source: 'none', categoryId: null })
  })

  it('reguła użytkownika przed historią; historia przed siecią i słowem z nazwy', () => {
    const past = [typed('Weranda Górna', -5800, { categoryId: EAT })]
    expect(decide(row('WERANDA GORNA', -3100), past, { rules: [rule({})] })).toMatchObject({ source: 'rule', categoryId: HOME })
    // A chain (Biedronka – groceries) and a keyword (kawiarnia – coffee) the user keeps elsewhere.
    expect(decide(row('BIEDRONKA 4412 WARSZAWA', -3100), [])).toMatchObject({ source: 'brand', categoryId: FOOD })
    expect(decide(row('BIEDRONKA 4412 WARSZAWA', -3100), [typed('Biedronka', -4000, { categoryId: HOME })])).toMatchObject({ source: 'history', categoryId: HOME })
    expect(decide(row('KAWIARNIA MOKKA', -1200), [])).toMatchObject({ source: 'keyword', categoryId: COFFEE })
    expect(decide(row('KAWIARNIA MOKKA', -1200), [imported('KAWIARNIA MOKKA', -1500, { categoryId: EAT })])).toMatchObject({ source: 'history', categoryId: EAT })
  })

  it('dwie różne ostatnie kategorie marki: import nie zgaduje, pokazuje obie – także gdy jedną wpisał słownik (jednorazowy prezent w sieci)', () => {
    const two = [typed('Weranda Górna', -5800, { categoryId: EAT, date: '2026-12-02' }), typed('Weranda Górna', -9900, { categoryId: GIFTS, date: '2026-12-10' }), typed('Weranda Górna', -5000, { categoryId: EAT, date: '2026-11-02' })]
    const d = decide(row('WERANDA GORNA', -3100), two)
    expect(d).toMatchObject({ source: 'none', kind: 'expense', categoryId: null })
    expect(d.reason).toContain('Jedzenie · na mieście')
    expect(d.reason).toContain('Prezenty i inne · prezenty')
    // Groceries the dictionary gave, then a gift bought there: asked, never every next shopping a gift.
    const chain = [imported('BIEDRONKA 4412 WARSZAWA', -9900, { categoryId: GIFTS, date: '2026-12-10' }), imported('BIEDRONKA 1234', -5000, { categoryId: FOOD, date: '2026-12-08' }), imported('BIEDRONKA 1234', -5100, { categoryId: FOOD, date: '2026-12-02' })]
    expect(decide(row('BIEDRONKA 4412 WARSZAWA', -3100), chain)).toMatchObject({ source: 'none', categoryId: null })
    // The next one groceries again: the two last alike – the dictionary's as before.
    expect(decide(row('BIEDRONKA 4412 WARSZAWA', -3100), [...chain, imported('BIEDRONKA 9', -100, { categoryId: FOOD, date: '2026-12-11' }), imported('BIEDRONKA 9', -200, { categoryId: FOOD, date: '2026-12-12' })])).toMatchObject({ source: 'brand', categoryId: FOOD })
    // Corrected twice in a row: the user's.
    expect(decide(row('BIEDRONKA 4412 WARSZAWA', -3100), [...chain, imported('BIEDRONKA 9', -100, { categoryId: GIFTS, date: '2026-12-11' })])).toMatchObject({ source: 'history', categoryId: GIFTS })
  })

  it('kategoria wpisana przez sam słownik to nie wybór użytkownika: zostaje „sieć”', () => {
    expect(decide(row('BIEDRONKA 4412 WARSZAWA', -3100), [imported('BIEDRONKA 1234', -5000, { categoryId: FOOD }), imported('BIEDRONKA 1234', -5100, { categoryId: FOOD, date: '2026-12-02' })])).toMatchObject({ source: 'brand', categoryId: FOOD })
  })

  it('kategoria zarchiwizowana (albo jej główna) i usunięta nie liczy się: bierze wcześniejszą, bez żadnej – jak dotąd', () => {
    const past = [typed('Weranda Górna', -5800, { categoryId: HOME, date: '2026-12-05' }), typed('Weranda Górna', -5900, { categoryId: EAT, date: '2026-12-03' }), typed('Weranda Górna', -5900, { categoryId: EAT, date: '2026-12-02' })]
    const archived = (ids: string[]) => ({ categories: fi.categories.map((c) => (ids.includes(c.id) ? { ...c, archived: true } : c)) })
    expect(decide(row('WERANDA GORNA', -3100), past)).toMatchObject({ source: 'none' })
    expect(decide(row('WERANDA GORNA', -3100), past, archived([HOME]))).toMatchObject({ source: 'history', categoryId: EAT })
    expect(decide(row('WERANDA GORNA', -3100), past, archived([defaultCategoryId(2)]))).toMatchObject({ source: 'history', categoryId: EAT })
    expect(decide(row('WERANDA GORNA', -3100), past, { categories: fi.categories.filter((c) => c.id !== HOME) })).toMatchObject({ source: 'history', categoryId: EAT })
    expect(decide(row('WERANDA GORNA', -3100), past, archived([HOME, EAT]))).toMatchObject({ source: 'none', categoryId: null, reason: 'zakup' })
  })

  it('płatność stałej opłaty, paragon podzielony na kategorie i zwrot towaru nie mówią, jaka jest kategoria sklepu', () => {
    const fee = typed('Weranda Górna', -5800, { categoryId: HOME, containerId: makeId(), date: '2026-12-09' })
    const receipt = typed('Weranda Górna', -5800, { categoryId: HOME, date: '2026-12-09', splits: [{ id: makeId(), amount: -2000, categoryId: FOOD, refundable: false, memberId: null, advance: false, note: '' }] })
    const back = typed('Weranda Górna', 5800, { categoryId: GIFTS, date: '2026-12-09' })
    const eat = typed('Weranda Górna', -5900, { categoryId: EAT, date: '2026-12-03' })
    for (const t of [fee, receipt, back]) expect(decide(row('WERANDA GORNA', -3100), [t, eat])).toMatchObject({ source: 'history', categoryId: EAT })
    // The payee of a fee stays the fee's, whatever was bought there.
    const container = containerSchema.parse({ schemaVersion: SCHEMA_VERSION, id: makeId(), createdAt: NOW, updatedAt: NOW, name: 'Weranda – karnet', amount: 5800, dueMonth: '2026-01', dueDay: 5, counterparty: 'WERANDA GORNA', categoryId: FUN })
    expect(decide(row('WERANDA GORNA', -3100), [eat], { containers: [container] })).toMatchObject({ source: 'builtin', categoryId: FUN, containerId: container.id })
  })

  it('zwrot towaru dostaje kategorię zakupów „jak ostatnio”; przy dwóch różnych czeka na decyzję', () => {
    const back = row('WERANDA GORNA', 3100, { operation: 'ZWROT ZAKUPU' })
    expect(decide(back, [typed('Weranda Górna', -5800, { categoryId: EAT })])).toMatchObject({ kind: 'expense', source: 'history', categoryId: EAT })
    expect(decide(back, [typed('Weranda Górna', -5800, { categoryId: EAT }), typed('Weranda Górna', -5800, { categoryId: GIFTS, date: '2026-12-02' })])).toMatchObject({ kind: 'expense', source: 'none', categoryId: null })
    expect(decide(back, [])).toMatchObject({ kind: 'expense', source: 'builtin', categoryId: null, reason: 'zwrot towaru' })
  })

  it('nazwa, która nikogo nie mówi („BLIK 48501”, „SKLEP”, PayU, bez nazwy), nie bierze kategorii innego sklepu; opłata banku – swoją', () => {
    for (const [was, now] of [['BLIK 48501', 'BLIK 77120'], ['SKLEP', 'SKLEP 7'], ['PAYU S.A.', 'PAYU'], ['', '']] as const)
      expect(decide(row(now, -3100), [imported(was, -5800, { categoryId: EAT })])).toMatchObject({ source: 'none', categoryId: null })
    // Short names of nobody else still count.
    expect(decide(row('4F', -3100), [typed('4F', -5800, { categoryId: GIFTS })])).toMatchObject({ source: 'history', categoryId: GIFTS })
    const fee = { operation: 'PROWIZJA - PRZELEW EKSPRESOWY' }
    expect(decide(row('', -500, fee), [imported('', -500, { ...fee, categoryId: BILLS })])).toMatchObject({ source: 'history', categoryId: BILLS })
  })

  it('przelew do osoby: słowo z tytułu mówi o tej płatności – chyba że przy tym samym słowie użytkownik wybrał już inaczej', () => {
    const pay = (title: string, over: Partial<Transaction>) => imported('ANNA NOWAK', -5000, { operation: TRANSFER_OUT, title, ...over })
    const next = (title: string) => row('ANNA NOWAK', -7000, { operation: TRANSFER_OUT, title })
    // A friend: tickets once, a dinner now.
    expect(decide(next('KOLACJA'), [pay('BILETY', { categoryId: FUN })])).toMatchObject({ source: 'keyword', categoryId: EAT, byTitle: true })
    expect(decide(next('BILETY'), [pay('BILETY', { categoryId: FUN })])).toMatchObject({ source: 'history', categoryId: FUN })
    // The landlord: „czynsz” is rent for the dictionary, the user keeps it among the bills.
    expect(decide(next('CZYNSZ'), [])).toMatchObject({ source: 'keyword', categoryId: RENT })
    expect(decide(next('CZYNSZ'), [pay('CZYNSZ', { categoryId: BILLS })])).toMatchObject({ source: 'history', categoryId: BILLS })
    // The category of that word – no rule of all her payments is learned from it.
    expect(decide(next('CZYNSZ'), [pay('CZYNSZ', { categoryId: BILLS }), pay('PREZENT DLA MAMY', { categoryId: FUN, date: '2026-12-05' })])).toMatchObject({ source: 'history', categoryId: BILLS, byTitle: true })
    expect(decide(next('KOLACJA'), [typed('Anna Nowak', -5000, { title: 'kolacja', categoryId: EAT }), pay('BILETY', { categoryId: FUN, date: '2026-12-05' })])).toMatchObject({ source: 'keyword', categoryId: EAT })
    // Rent by the word of the title only (imported so, typed so) – no choice for her other payments.
    expect(decide(next('BILETY'), [pay('CZYNSZ', { categoryId: RENT })])).toMatchObject({ source: 'none', categoryId: null })
    expect(decide(next('BILETY'), [typed('Anna Nowak', -5000, { title: 'czynsz', categoryId: RENT })])).toMatchObject({ source: 'none', categoryId: null })
    // Money lent her of late: another kind – asked, never the category of the other payment.
    for (const days of [
      ['2026-12-01', '2026-12-05'],
      ['2026-12-05', '2026-12-01']
    ] as const)
      expect(decide(next('BILETY'), [pay('BILETY', { categoryId: FUN, date: days[0] }), pay('POZYCZKA', { kind: 'loan', date: days[1] })])).toMatchObject({ source: 'none', categoryId: null })
  })

  it('połączone nazwy i ponowny import tego samego pliku: jedna marka, nic podwójnie', () => {
    const aliases = { mokkabar: { to: 'werandagorna', label: 'MOKKABAR', toLabel: 'WERANDA GORNA', at: NOW } }
    expect(decide(row('MOKKABAR', -3100), [typed('Weranda Górna', -5800, { categoryId: EAT })], { aliases })).toMatchObject({ source: 'history', categoryId: EAT })
    const rows = [row('WERANDA GORNA', -3100), row('WERANDA GORNA', -3100), row('BIEDRONKA 1', -900)]
    const past = [typed('Weranda Górna', -5800, { categoryId: EAT })]
    const first = buildImport(planned(rows, past), emptyChoices(), { now: LATER, makeId, rules: [] })
    expect(first.create.map((t) => t.categoryId).sort()).toEqual([FOOD, EAT, EAT].sort())
    const again = planned(rows, [...past, ...first.create])
    expect(again.rows.map((p) => p.status)).toEqual(['known', 'known', 'known'])
    expect(buildImport(again, emptyChoices(), { now: LATER, makeId, rules: [] })).toMatchObject({ create: [], update: [], remove: [] })
  })

  it('Worker daje ten sam plan z historii co okno', () => {
    const past = [typed('Weranda Górna', -5800, { categoryId: EAT }), typed('Pracodawca Sp. z o.o.', 720000, { kind: 'income' })]
    const input = { parsed: fileOf([row('WERANDA GORNA', -3100), row('PRACODAWCA SP Z O O', 720000, { operation: TRANSFER_IN })]), chosen: MBANK_ACCOUNT_ID, fallback: MBANK_ACCOUNT_ID, source: source(past), deletedKeys: new Set<string>(), deletedRows: [] }
    const messages: AnalyzeMessage[] = []
    answer(structuredClone({ id: 1, input }), (m) => messages.push(structuredClone(m)))
    const done = messages.at(-1)!
    if (done.type !== 'done') throw new Error('bez planu')
    const analysis = analysisFromWire(done.analysis, past)
    if (analysis.kind !== 'plan') throw new Error('bez planu')
    expect(analysis.plan.rows.map((p) => (p.status === 'new' ? p.decision.source : p.status))).toEqual(['history', 'history'])
    expect(analysis.plan).toEqual(planFor({ file: input.parsed, accountId: MBANK_ACCOUNT_ID, source: input.source, deletedKeys: new Set(), deletedRows: [] }))
  })
})

describe('D3: stały nadawca przestaje być „do decyzji” (T992)', () => {
  const salary = row('PRACODAWCA SP Z O O', 720000, { operation: TRANSFER_IN, title: 'WYNAGRODZENIE' })
  const before = (over: Partial<Transaction> = {}) => imported('PRACODAWCA SP Z O O', 720000, { operation: TRANSFER_IN, kind: 'income', ...over })

  it('pracodawca: wpływ taki jak ostatnio – wpisany ręcznie albo dwa razy z pliku', () => {
    expect(decide(salary, [])).toMatchObject({ kind: 'income', source: 'none' })
    expect(decide(salary, [typed('Pracodawca Sp. z o.o.', 720000, { kind: 'income' })])).toMatchObject({ kind: 'income', source: 'history', household: false, memberId: null })
    expect(decide(salary, [before(), before({ date: '2026-11-01' })])).toMatchObject({ kind: 'income', source: 'history' })
    // One earlier import alone may have left it undecided (it is an income then too): asked once more.
    expect(decide(salary, [before()])).toMatchObject({ kind: 'income', source: 'none' })
  })

  it('ostatnio przelew własny albo zwrot kosztów: ten sam rodzaj, konto i kategoria; dwa różne ostatnio – pytanie', () => {
    const own = before({ kind: 'transfer', counterAccountId: XTB_WALLET_ACCOUNT_ID })
    expect(decide(salary, [own])).toMatchObject({ kind: 'transfer', source: 'history', counterAccountId: XTB_WALLET_ACCOUNT_ID })
    // The other account closed since: asked, no money moved from it.
    expect(decide(salary, [own], { accounts: fi.accounts.map((a) => (a.id === XTB_WALLET_ACCOUNT_ID ? { ...a, archived: true } : a)) })).toMatchObject({ source: 'none' })
    // From an account outside the budget (his own savings elsewhere).
    expect(decide(salary, [before({ kind: 'transfer' })])).toMatchObject({ kind: 'transfer', source: 'history', counterAccountId: null })
    expect(decide(salary, [before({ kind: 'expense', categoryId: BILLS })])).toMatchObject({ kind: 'expense', source: 'history', categoryId: BILLS })
    expect(decide(salary, [before({ kind: 'expense', categoryId: BILLS })], { categories: fi.categories.map((c) => (c.id === BILLS ? { ...c, archived: true } : c)) })).toMatchObject({ source: 'none' })
    expect(decide(salary, [before({ kind: 'expense', categoryId: BILLS }), before({ date: '2026-11-01' })])).toMatchObject({ kind: 'income', source: 'none' })
  })

  it('nigdy z historii: pieniądze domownika, pożyczka, XTB, podatek, wpływ z częściami innych osób', () => {
    const ola = householdMemberSchema.parse({ id: makeId(), name: 'Ola', bankNames: ['ALEKSANDRA TESTOWA'], inflow: 'ask' })
    const line = { id: makeId(), amount: 10000, categoryId: null, refundable: false, memberId: ola.id, advance: false, note: '' }
    for (const over of [{ memberId: ola.id }, { kind: 'loan' }, { kind: 'trading' }, { kind: 'tax' }, { splits: [line] }] as Array<Partial<Transaction>>)
      expect(decide(salary, [before({ ...over, date: '2026-12-02' }), before(), before({ date: '2026-11-01' })])).toMatchObject({ kind: 'income', source: 'none' })
    // The member's transfer, whatever came from them before they were one of the household.
    const fromOla = row('ALEKSANDRA TESTOWA', 15000, { operation: TRANSFER_IN })
    const past = [typed('ALEKSANDRA TESTOWA', 5000, { kind: 'income' }), typed('ALEKSANDRA TESTOWA', 6000, { kind: 'income', date: '2026-12-03' })]
    expect(decide(fromOla, past)).toMatchObject({ source: 'history', household: false })
    expect(decide(fromOla, past, { members: [ola] })).toMatchObject({ source: 'none', household: true, memberId: ola.id })
    // Also under a type of operation the recognition of a member does not read.
    expect(decide({ ...fromOla, operation: 'WPŁYW ZEWNĘTRZNY' }, past, { members: [ola] })).toMatchObject({ source: 'none' })
    const loan = loanSchema.parse({ schemaVersion: SCHEMA_VERSION, id: makeId(), createdAt: NOW, updatedAt: NOW, name: 'Ola', direction: 'given', counterparty: 'ALEKSANDRA TESTOWA', amount: 50000, date: '2026-01-01' })
    expect(decide(fromOla, past, { loans: [loan] })).toMatchObject({ kind: 'loan', source: 'builtin' })
    expect(decide({ ...fromOla, operation: 'WPŁYW ZEWNĘTRZNY' }, past, { loans: [loan] })).toMatchObject({ source: 'none' })
    expect(decide(row('XTB S.A.', 100000, { operation: TRANSFER_IN }), [typed('XTB S.A.', 5000, { kind: 'income' })])).toMatchObject({ kind: 'trading', source: 'builtin' })
  })
})
