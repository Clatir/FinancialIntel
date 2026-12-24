/** The category's hints shared by the import, Operacje and the quick entry (D3, T993): the best first, each with where from. */
import { describe, expect, it } from 'vitest'
import { categoryIndex } from '@shared/calc/operations'
import { createDefaultSettings } from '@shared/defaults'
import { buildHintIndex, categoryHints, hintEntryOf, officerData, officerHint, type HintEntry } from '@shared/import/officer'
import { CASH_CATEGORY_ID, defaultCategoryId, importRuleSchema, MBANK_ACCOUNT_ID, SCHEMA_VERSION, transactionSchema, type ImportRule, type Transaction } from '@shared/schema'

const NOW = '2026-12-20T09:00:00.000Z'
const TODAY = '2026-12-20'
const settings = createDefaultSettings(NOW).settings
const FOOD = defaultCategoryId(1, 1)
const EAT = defaultCategoryId(1, 2)
const COFFEE = defaultCategoryId(1, 3)
const HOME = defaultCategoryId(2, 3)
const FUN = defaultCategoryId(6, 1)
const GIFTS = defaultCategoryId(9, 1)

let seq = 0
const makeId = () => `01KH3${String(++seq).padStart(21, '0')}`
const tx = (counterparty: string, categoryId: string | null, over: Partial<Transaction> = {}): Transaction =>
  transactionSchema.parse({ schemaVersion: SCHEMA_VERSION, id: makeId(), createdAt: NOW, updatedAt: NOW, date: '2026-12-01', accountId: MBANK_ACCOUNT_ID, amount: -1000, counterparty, categoryId, ...over })
const bank = (counterparty: string, over: Partial<NonNullable<Transaction['bank']>> = {}) => ({ format: 'mbank' as const, key: `mbank:${++seq}`, description: counterparty, counterparty, operation: 'ZAKUP PRZY UŻYCIU KARTY W KRAJU', category: '', pending: false, importedAt: NOW, ...over })
const rule = (over: Partial<ImportRule>): ImportRule => importRuleSchema.parse({ id: makeId(), match: 'sklepikpodlipa', mode: 'exact', direction: 'out', label: 'SKLEPIK POD LIPĄ', kind: 'expense', categoryId: HOME, learned: true, hits: 1, updatedAt: NOW, ...over })

const hints = (entry: HintEntry, txs: readonly Transaction[], over: { rules?: ImportRule[]; archived?: string[]; limit?: number } = {}) =>
  categoryHints(
    entry,
    buildHintIndex(txs, {}, TODAY),
    { rules: over.rules ?? [], aliases: {}, categories: categoryIndex(settings.categories.map((c) => (over.archived?.includes(c.id) ? { ...c, archived: true } : c))) },
    over.limit
  )
const ids = (hs: ReturnType<typeof hints>) => hs.map((h) => h.categoryId)
const short = (hs: ReturnType<typeof hints>) => hs.map((h) => `${h.reason}: ${h.text}`)

/** The categories used most of late: groceries, eating out, gifts. */
const habit = [tx('Kram A', FOOD), tx('Kram B', FOOD), tx('Kram C', FOOD), tx('Kram D', EAT), tx('Kram E', EAT), tx('Kram F', GIFTS)]

describe('categoryHints: do trzech różnych kategorii, najlepsza pierwsza, każda z powodem (T993)', () => {
  it('kolejność: historia sklepu → reguła → sieć → słowo z nazwy → słowo z tytułu → kategoria mBanku → najczęstsze', () => {
    const entry = { counterparty: 'LIDL KAWIARNIA', title: 'BILETY KINO', category: 'Prezenty i wsparcie', amount: -3000 }
    const all = hints(entry, [...habit, tx('Lidl', HOME, { date: '2026-11-30' })], { rules: [rule({ match: 'lidl', categoryId: defaultCategoryId(8, 1) })], limit: 10 })
    expect(all.map((h) => h.reason)).toEqual(['history', 'rule', 'brand', 'keyword', 'keyword', 'bank', 'frequent'])
    expect(ids(all)).toEqual([HOME, defaultCategoryId(8, 1), FOOD, COFFEE, FUN, GIFTS, EAT])
    expect(short(all)).toEqual(['history: jak ostatnio', 'rule: Twoja reguła', 'brand: znana sieć', 'keyword: słowo „kawiarnia” w nazwie', 'keyword: słowo „kino” w tytule', 'bank: kategoria mBanku', 'frequent: często wybierana'])
    // Three by default.
    expect(ids(hints(entry, [...habit, tx('Lidl', HOME, { date: '2026-11-30' })]))).toEqual([HOME, FOOD, COFFEE])
  })

  it('dwie ostatnie kategorie sklepu stoją pierwsze; każda kategoria raz', () => {
    const txs = [...habit, tx('Pod Lipą', GIFTS, { date: '2026-12-10' }), tx('Pod Lipą', FOOD, { date: '2026-12-08' }), tx('Pod Lipą', FOOD, { date: '2026-12-02' })]
    expect(short(hints({ counterparty: 'POD LIPĄ 7', category: 'Żywność i chemia domowa', amount: -3000 }, txs))).toEqual(['history: jak ostatnio', 'history: jak ostatnio', 'frequent: często wybierana'])
    expect(ids(hints({ counterparty: 'POD LIPĄ 7', amount: -3000 }, txs))).toEqual([GIFTS, FOOD, EAT])
  })

  it('operacja bez rozpoznania („BLIK 48501”): słowo z tytułu, potem najczęstsze; bez niczego – same najczęstsze', () => {
    const blik = hints({ counterparty: 'BLIK 48501', title: 'PIZZERIA ROMA WARSZAWA', amount: -3500 }, [...habit, tx('BLIK 77120', HOME, { date: '2026-12-18' })])
    // Never the category of another BLIK as „jak ostatnio” – its number tells nobody.
    expect(short(blik)).toEqual(['keyword: słowo „pizzeria” w tytule', 'frequent: często wybierana', 'frequent: często wybierana'])
    expect(ids(blik)).toEqual([EAT, FOOD, HOME])
    expect(ids(hints({ counterparty: 'KRYSZTAL 7', amount: -9900 }, habit))).toEqual([FOOD, EAT, GIFTS])
    expect(hints({ counterparty: '', amount: null }, [])).toEqual([])
  })

  it('najczęstsze: 60 dni, zgodne ze znakiem kwoty, bez stałych opłat i Gotówki; z części paragonu', () => {
    const old = Array.from({ length: 5 }, () => tx('Stare', COFFEE, { date: '2026-10-01' }))
    const later = tx('Jutro', COFFEE, { date: '2026-12-24' })
    const fees = Array.from({ length: 5 }, () => tx('Czynsz', defaultCategoryId(2, 1), { containerId: makeId() }))
    const cash = Array.from({ length: 5 }, () => tx('Bankomat', CASH_CATEGORY_ID))
    const line = (categoryId: string) => ({ id: makeId(), amount: -100, categoryId, refundable: false, memberId: null, advance: false, note: '' })
    const receipts = Array.from({ length: 4 }, () => tx('Hala', null, { splits: [line(FUN), line(FUN), line(HOME)], amount: -300 }))
    const back = tx('Kram', HOME, { amount: 500 })
    const txs = [...habit, ...old, later, ...fees, ...cash, ...receipts, back]
    expect(ids(hints({ counterparty: 'KRYSZTAL 7', amount: -9900 }, txs, { limit: 10 }))).toEqual([HOME, FUN, FOOD, EAT, GIFTS])
    // Money back: the categories of money back.
    expect(ids(hints({ counterparty: 'KRYSZTAL 7', amount: 9900 }, txs, { limit: 10 }))).toEqual([HOME])
  })

  it('kategoria zarchiwizowana, także przez główną, nie jest podpowiadana z żadnego źródła', () => {
    const txs = [...habit, tx('Lidl', HOME, { date: '2026-12-10' })]
    expect(ids(hints({ counterparty: 'Lidl', category: 'Prezenty i wsparcie', amount: -100 }, txs, { archived: [defaultCategoryId(1), HOME] }))).toEqual([GIFTS])
  })

  it('przelew: słowo z tytułu przed historią innych płatności tej osoby; opłata banku bez kategorii mBanku', () => {
    const paid = tx('ANNA NOWAK', FUN, { title: 'BILETY', bank: bank('ANNA NOWAK', { operation: 'PRZELEW ZEWNĘTRZNY WYCHODZĄCY' }) })
    const next = { counterparty: 'ANNA NOWAK', title: 'KOLACJA', operation: 'PRZELEW ZEWNĘTRZNY WYCHODZĄCY', amount: -5000 }
    expect(hints(next, [paid]).map((h) => [h.reason, h.categoryId])).toEqual([['keyword', EAT], ['history', FUN]])
    expect(hints({ counterparty: '', operation: 'PROWIZJA', category: 'Opłaty i odsetki', amount: -100 }, [])).toEqual([])
  })

  it('operacja z banku podpowiada się po nazwie banku (`hintEntryOf`), a zwrot towaru – kategorią zakupów', () => {
    const t = tx('Mój fryzjer', null, { title: '', bank: bank('SALON XENA 12', { category: 'Zdrowie i uroda' }) })
    expect(hintEntryOf(t)).toMatchObject({ counterparty: 'SALON XENA 12', category: 'Zdrowie i uroda', amount: -1000, accountId: MBANK_ACCOUNT_ID })
    expect(hints(hintEntryOf(t), [])).toMatchObject([{ reason: 'bank', categoryId: defaultCategoryId(5) }])
    expect(hintEntryOf(tx('Piekarnia', null))).toMatchObject({ counterparty: 'Piekarnia' })
    expect(ids(hints({ counterparty: 'Pod Lipą', operation: 'ZWROT ZAKUPU', amount: 5000 }, [tx('Pod Lipą', GIFTS)]))).toEqual([GIFTS])
    expect(ids(hints({ counterparty: 'Sklepik pod Lipą', amount: 5000 }, [], { rules: [rule({})] }))).toEqual([HOME])
  })

  it('pierwsza podpowiedź to kategoria oficera, gdy oficer ją ma', () => {
    const txs = [...habit, tx('Lidl', HOME, { date: '2026-12-10' })]
    const usable = (id: string) => settings.categories.some((c) => c.id === id && !c.archived)
    for (const [counterparty, rules] of [['Lidl', []], ['Orlen', []], ['Sklepik pod Lipą', [rule({})]]] as Array<[string, ImportRule[]]>) {
      const officer = officerHint({ counterparty, amount: -100 }, officerData(txs, {}), { rules, aliases: {}, usable })!
      expect(hints({ counterparty, amount: -100 }, txs, { rules })[0]!.categoryId).toBe(officer.categoryId)
    }
  })

  it('150 tys. operacji: indeks raz na listę, lista 100 wierszy nie liczy historii 100 razy', () => {
    const base = tx('x', FOOD)
    const many = Array.from({ length: 150_000 }, (_, i): Transaction => ({
      ...base,
      id: `01KH4${String(i).padStart(21, '0')}`,
      date: `20${17 + (i % 10)}-${String(1 + (i % 12)).padStart(2, '0')}-${String(1 + (i % 28)).padStart(2, '0')}`,
      counterparty: `KRAM ${String.fromCharCode(97 + (i % 26), 97 + ((i >> 3) % 26), 97 + ((i >> 6) % 26))}`,
      categoryId: [FOOD, EAT, COFFEE, HOME, FUN, GIFTS][(i >> 4) % 6]!
    }))
    const aliases = {}
    const first = buildHintIndex(many, aliases, TODAY)
    expect(buildHintIndex(many, aliases, TODAY)).toBe(first)
    expect(buildHintIndex(many, aliases, '2026-12-21')).not.toBe(first)
    const ctx = { rules: [], aliases, categories: categoryIndex(settings.categories) }
    const t0 = performance.now()
    for (let i = 0; i < 100; i++) expect(categoryHints({ counterparty: many[i]!.counterparty, amount: -100 }, buildHintIndex(many, aliases, TODAY), ctx)).toHaveLength(3)
    // A hundred rows read the index only – far below one pass over the operations each.
    expect(performance.now() - t0).toBeLessThan(150)
  })
})
