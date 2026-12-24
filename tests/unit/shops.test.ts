import { describe, expect, it } from 'vitest'
import { quickTemplates, withRest } from '@shared/calc/quick'
import { addDays } from '@shared/calc/dates'
import { asksImpulse, offersImpulse } from '@shared/calc/operations'
import { followShop, noFill, shopFacts, shopHint, shopIndex, shopKey, unusualIn, withTypedNames, type ShopKnowledge } from '@shared/calc/shops'
import { anomalies } from '@shared/calc/anomalies'
import { categoryIndex } from '@shared/calc/operations'
import { createDefaultSettings } from '@shared/defaults'
import { officerData } from '@shared/import/officer'
import { needsLog } from '@shared/operationsView'
import { CASH_CATEGORY_ID, defaultCategoryId, importRuleSchema, MBANK_ACCOUNT_ID, SCHEMA_VERSION, transactionSchema, type Transaction } from '@shared/schema'

const zl = (v: number) => Math.round(v * 100)
const AT = '2026-01-01T00:00:00.000Z'
const TODAY = '2026-10-20'
let seq = 0
const nextId = () => `01K9T000000000000000000${String(++seq).padStart(3, '0')}`
const FOOD = defaultCategoryId(1)
const EATING_OUT = defaultCategoryId(1, 1)
const FUEL = defaultCategoryId(3)
const HOME = defaultCategoryId(2)
const XTB = '01K9ACC0000000000000000XTB'
const CASH = '01K9ACC000000000000000CASH'
const ANNA = '01K9MEM000000000000000ANNA'
const orders = { impulseThreshold: zl(200) }
const bank = (counterparty: string, operation = '') => ({ format: 'mbank' as const, key: `k${++seq}`, description: counterparty, counterparty, operation, category: '', pending: false, importedAt: AT })
const tx = (date: string, amount: number, counterparty: string, over: Record<string, unknown> = {}): Transaction =>
  transactionSchema.parse({ schemaVersion: SCHEMA_VERSION, id: nextId(), createdAt: `${date}T10:00:00.000Z`, updatedAt: AT, date, accountId: MBANK_ACCOUNT_ID, amount: -zl(amount), counterparty, categoryId: FOOD, ...over })
const names = (list: Transaction[], aliases = {}) => quickTemplates(list, TODAY, aliases).templates.map((t) => t.counterparty)

describe('kafle szybkiego wpisu – najczęstsze sklepy z 60 dni (D167 W2)', () => {
  it('wpis połączony z bankiem dalej jest kaflem, a „Lidl” i „LIDL WARSZAWA” to jeden kafel', () => {
    const list = [
      tx('2026-10-01', 40, 'Lidl', { bank: bank('LIDL WARSZAWA') }),
      tx('2026-10-05', 30, 'LIDL WARSZAWA'),
      tx('2026-10-10', 20, 'Lidl'),
      tx('2026-10-02', 10, 'biedronka', { bank: bank('BIEDRONKA 1234 WARSZAWA') }),
      tx('2026-10-03', 10, 'BIEDRONKA 77 KRAKÓW', { bank: bank('BIEDRONKA 77 KRAKÓW') }),
      tx('2026-10-12', 5, 'Bilet')
    ]
    expect(names(list)).toEqual(['Lidl', 'Biedronka', 'Bilet'])
  })

  it('najczęstsze pierwsze, przy równej liczbie – nowszy; najwyżej 5; starsze niż 60 dni i z datą po dziś się nie liczą', () => {
    const many = ['A', 'B', 'C', 'D', 'E', 'F', 'G'].map((n, i) => tx(`2026-10-0${i + 1}`, 10, `Sklep ${n}x`))
    expect(names([...many, tx('2026-09-01', 10, 'Sklep Ax'), tx('2026-10-19', 10, 'Sklep Bx'), tx('2026-10-18', 10, 'Sklep Bx')])).toEqual(['Sklep Bx', 'Sklep Ax', 'Sklep Gx', 'Sklep Fx', 'Sklep Ex'])
    const old = [1, 2, 3].map((n) => tx(addDays(TODAY, -60 - n), 10, 'Dawny'))
    expect(names([...old, tx('2026-11-02', 10, 'Zaplanowany'), tx(addDays(TODAY, -60), 10, 'Nowszy')])).toEqual(['Nowszy'])
  })

  it('bez stałych opłat, przelewów, wypłat z bankomatu, opłat banku, zakupów domownika, zwrotów i wpływów', () => {
    const list = [
      tx('2026-10-01', 1450, 'WSPÓLNOTA', { containerId: nextId() }),
      tx('2026-10-02', 500, 'JAN KOWALSKI', { bank: bank('JAN KOWALSKI', 'PRZELEW ZEWNĘTRZNY WYCHODZĄCY') }),
      tx('2026-10-03', 200, 'BANKOMAT', { bank: bank('EURONET', 'WYPŁATA W BANKOMACIE') }),
      tx('2026-10-03', 200, 'Euronet', { categoryId: CASH_CATEGORY_ID }),
      tx('2026-10-04', 7, 'mBank', { bank: bank('', 'OPŁATA ZA KARTĘ') }),
      tx('2026-10-05', 90, 'Dla Anny', { refundable: true, memberId: ANNA }),
      tx('2026-10-06', -30, 'Zwrot towaru'),
      tx('2026-10-07', 1, 'Pensja', { kind: 'income', amount: zl(5000), categoryId: null }),
      tx('2026-10-08', 100, 'Przelew', { kind: 'transfer', categoryId: null }),
      tx('2026-10-08', 100, 'Korekta', { kind: 'correction', categoryId: null })
    ]
    expect(names(list)).toEqual([])
    // The user's own name of a transfer stays a tile after the import joined it.
    expect(names([tx('2026-10-02', 100, 'Korepetycje', { bank: bank('JAN KOWALSKI', 'BLIK P2P-WYCHODZĄCY') })])).toEqual(['Korepetycje'])
  })

  it('kategoria i konto najczęstsze w tych dniach, kwota z ostatniego zakupu; paragon – kategoria największej własnej części', () => {
    const split = (amount: number, categoryId: string, over = {}) => ({ id: nextId(), amount: -zl(amount), categoryId, refundable: false, memberId: null, advance: false, note: '', ...over })
    const list = [
      tx('2026-10-01', 40, 'Lidl', { accountId: XTB }),
      tx('2026-10-05', 30, 'Lidl', { accountId: XTB }),
      tx('2026-10-10', 120, 'Lidl', { categoryId: null, splits: [split(20, FOOD), split(30, HOME), split(70, FUEL, { refundable: true, memberId: ANNA })] })
    ]
    expect(quickTemplates(list, TODAY).templates).toEqual([{ kind: 'expense', amount: zl(120), counterparty: 'Lidl', categoryId: FOOD, accountId: XTB, memberId: null, gift: false, advance: false }])
    // As many of two: the newer one.
    expect(quickTemplates([tx('2026-10-01', 40, 'Lidl', { accountId: XTB }), tx('2026-10-05', 30, 'Lidl', { categoryId: HOME })], TODAY).templates[0]).toMatchObject({ categoryId: HOME, accountId: MBANK_ACCOUNT_ID })
  })

  it('nazwa: wpisana ręcznie przed nazwą z banku, jeden kafel sklepu wpisanego i połączonego', () => {
    const list = [
      tx('2026-10-01', 12, 'Mokka', { bank: bank('MOKKA CAFE TESTOWO') }),
      tx('2026-10-10', 14, 'MOKKA CAFE TESTOWO', { bank: bank('MOKKA CAFE TESTOWO') }),
      tx('2026-10-12', 15, 'Mokka')
    ]
    expect(names(list)).toEqual(['Mokka'])
    expect(names([tx('2026-10-10', 14, 'KEBAB ROMA', { bank: bank('KEBAB ROMA') })])).toEqual(['Kebab Roma'])
  })
})

const settings = createDefaultSettings(AT).settings
const members = [{ id: ANNA }]
function know(list: Transaction[], over: Partial<ShopKnowledge> = {}): ShopKnowledge {
  const aliases = over.aliases ?? {}
  const index = shopIndex(list, aliases)
  return {
    lastByBrand: withTypedNames(officerData(list, aliases).lastByBrand, index),
    accounts: shopFacts(list, aliases, TODAY, [MBANK_ACCOUNT_ID, XTB]).accounts,
    rules: [],
    aliases,
    members,
    usable: () => true,
    ...over
  }
}

describe('konto i kategoria dobierają się do sklepu (D1)', () => {
  const list = [
    tx('2026-10-01', 40, 'BIEDRONKA 1234 WARSZAWA', { accountId: MBANK_ACCOUNT_ID, bank: bank('BIEDRONKA 1234 WARSZAWA') }),
    tx('2026-10-02', 9, 'kiosk', { accountId: XTB, categoryId: HOME }),
    tx('2026-10-03', 20, 'Mokka', { accountId: XTB, categoryId: EATING_OUT, bank: bank('MOKKA CAFE TESTOWO') })
  ]

  it('konto ostatniej płatności w tej sieci, w nieznanym sklepie żadne; konto zamknięte i płatność z datą po dziś się nie liczą', () => {
    expect(shopHint({ counterparty: 'biedronka', accountId: XTB }, know(list))).toEqual({ category: { id: FOOD, source: 'history' }, accountId: MBANK_ACCOUNT_ID })
    expect(shopHint({ counterparty: 'zupełnie nowy', accountId: XTB }, know(list))).toEqual({ category: null, accountId: null })
    const later = [...list, tx('2026-10-10', 5, 'biedronka', { accountId: CASH }), tx('2026-11-10', 5, 'biedronka', { accountId: XTB })]
    expect(shopHint({ counterparty: 'Biedronka', accountId: XTB }, know(later)).accountId).toBe(MBANK_ACCOUNT_ID)
  })

  it('nazwa wpisana ręcznie i połączona z bankiem prowadzi do sklepu z banku; jedna nazwa dwóch sklepów – do żadnego', () => {
    expect(shopHint({ counterparty: 'mokka', accountId: MBANK_ACCOUNT_ID }, know(list))).toEqual({ category: { id: EATING_OUT, source: 'history' }, accountId: XTB })
    const two = [...list, tx('2026-10-04', 20, 'Mokka', { categoryId: HOME, bank: bank('INNA KAWIARNIA') })]
    expect(shopHint({ counterparty: 'mokka', accountId: MBANK_ACCOUNT_ID }, know(two))).toEqual({ category: null, accountId: null })
  })

  it('reguła „także dla wpisów ręcznych” przed historią; jej warunek konta czyta konto sklepu', () => {
    const rule = (over: Record<string, unknown>) => importRuleSchema.parse({ id: nextId(), match: 'biedronka', label: 'Biedronka', kind: 'expense', categoryId: HOME, manual: true, createdAt: AT, updatedAt: AT, ...over })
    expect(shopHint({ counterparty: 'biedronka', accountId: XTB }, know(list, { rules: [rule({})] })).category).toEqual({ id: HOME, source: 'manual' })
    const onAccount = (accountId: string) => know(list, { rules: [rule({ mode: 'conditions', combine: 'all', conditions: [{ field: 'counterparty', value: 'biedronka' }, { field: 'account', value: accountId }] })] })
    expect(shopHint({ counterparty: 'biedronka', accountId: XTB }, onAccount(MBANK_ACCOUNT_ID)).category).toEqual({ id: HOME, source: 'manual' })
    expect(shopHint({ counterparty: 'biedronka', accountId: XTB }, onAccount(XTB)).category).toEqual({ id: FOOD, source: 'history' })
    // The account chosen by hand is the entry's.
    expect(shopHint({ counterparty: 'biedronka', accountId: XTB, accountByHand: true }, onAccount(XTB)).category).toEqual({ id: HOME, source: 'manual' })
  })

  it('zgadnięte zmienia się ze sklepem i znika w nieznanym, wybrane ręcznie zostaje (usterki „uber eats”, „castorama”)', () => {
    const k = know([...list, tx('2026-09-01', 25, 'uber', { categoryId: HOME }), tx('2026-09-02', 60, 'uber eats', { categoryId: EATING_OUT })])
    const type = (counterparty: string, x: { categoryId: string | null; accountId: string }, fill = noFill(MBANK_ACCOUNT_ID)) => followShop(x, fill, shopHint({ counterparty, accountId: fill.baseAccount }, k), shopKey(counterparty))
    const uber = type('uber', { categoryId: null, accountId: MBANK_ACCOUNT_ID })
    expect(uber).toMatchObject({ categoryId: HOME, fill: { category: 'history', account: 'history' } })
    const eats = type('uber eats', uber, uber.fill)
    expect(eats.categoryId).toBe(EATING_OUT)
    const kiosk = type('kiosk', eats, eats.fill)
    expect(kiosk).toMatchObject({ categoryId: HOME, accountId: XTB })
    const unknown = type('kiosk ruchu', kiosk, kiosk.fill)
    expect(unknown).toMatchObject({ categoryId: null, accountId: MBANK_ACCOUNT_ID, fill: { category: null, account: null } })
    // Chosen by hand – also „bez kategorii”.
    const hand = { ...noFill(MBANK_ACCOUNT_ID), category: 'hand' as const, account: 'hand' as const }
    expect(type('kiosk', { categoryId: FUEL, accountId: CASH }, hand)).toMatchObject({ categoryId: FUEL, accountId: CASH, fill: hand })
    expect(type('kiosk', { categoryId: null, accountId: CASH }, hand).categoryId).toBeNull()
    // A tile's category and account (the most frequent there) stay while the shop is the same, then follow the next one.
    const tile = { category: 'history' as const, account: 'history' as const, baseAccount: MBANK_ACCOUNT_ID, given: shopKey('kiosk') }
    expect(type('Kiosk', { categoryId: FUEL, accountId: CASH }, tile)).toMatchObject({ categoryId: FUEL, accountId: CASH })
    expect(type('uber eats', { categoryId: FUEL, accountId: CASH }, tile)).toMatchObject({ categoryId: EATING_OUT, accountId: MBANK_ACCOUNT_ID, fill: { category: 'history', account: 'history' } })
  })
})

describe('reszta paragonu liczy się sama (D2)', () => {
  const l = (amount: number, rest?: boolean) => ({ amount, ...(rest ? { rest } : {}) })
  it('pierwsza część bierze resztę, także przy trzech i po zmianie kwoty; część ponad paragon zostawia 0', () => {
    expect(withRest([l(zl(120), true), l(zl(35))], zl(120)).map((x) => x.amount)).toEqual([zl(85), zl(35)])
    expect(withRest([l(zl(85), true), l(zl(35)), l(zl(10))], zl(120)).map((x) => x.amount)).toEqual([zl(75), zl(35), zl(10)])
    expect(withRest([l(zl(85), true), l(zl(35))], zl(200)).map((x) => x.amount)).toEqual([zl(165), zl(35)])
    expect(withRest([l(zl(85), true), l(zl(150))], zl(120)).map((x) => x.amount)).toEqual([0, zl(150)])
  })
  it('wpisana ręcznie nie przelicza się; bez zmian – ta sama lista', () => {
    const typed = [l(zl(50)), l(zl(35))]
    expect(withRest(typed, zl(120))).toBe(typed)
    const same = [l(zl(85), true), l(zl(35))]
    expect(withRest(same, zl(120))).toBe(same)
  })
})

describe('„Plan czy impuls?” tylko przy nietypowych zakupach (P3)', () => {
  const monthly = (name: string, amounts: number[], over: Record<string, unknown> = {}) => amounts.map((a, i) => tx(addDays('2026-03-01', i * 30), a, name, over))
  const orlen = monthly('ORLEN', [220, 240, 230, 235, 245, 238, 237])
  const asks = (t: Transaction, list: Transaction[] = orlen) => asksImpulse(t, orders, unusualIn(list))

  it('zwykłe tankowanie bez pytania i bez „?”, wyraźnie droższe i nowy sklep – z pytaniem; poniżej progu nigdy', () => {
    expect(asks(tx(TODAY, 244.1, 'Orlen'))).toBe(false)
    expect(needsLog(tx(TODAY, 244.1, 'Orlen'), orders, unusualIn(orlen))).toBe(false)
    expect(asks(tx(TODAY, 380, 'Orlen'))).toBe(true)
    expect(asks(tx(TODAY, 250, 'Sklep rowerowy'))).toBe(true)
    expect(asks(tx(TODAY, 250, ''))).toBe(true)
    expect(asks(tx(TODAY, 199.99, 'Sklep rowerowy'))).toBe(false)
    expect(asks(orlen[3]!)).toBe(true) // The fourth purchase there: fewer than 5 before it.
    expect(asks(orlen[6]!)).toBe(false)
    expect(asksImpulse(tx(TODAY, 900, 'Sklep rowerowy'), { impulseThreshold: 0 }, () => true)).toBe(false)
  })

  it('jedna miara z anomaliami: granica 90. percentyl × 1,5 ta sama', () => {
    const edge = (a: number) => {
      const t = tx(TODAY, a, 'ORLEN')
      const signal = anomalies({ transactions: [...orlen, t], today: TODAY, categories: categoryIndex(settings.categories), orders }).some((x) => x.kind === 'brand' && x.txIds[0] === t.id)
      return [asks(t, [...orlen, t]), signal]
    }
    // p90 of these is 245: 367,50 is still usual.
    expect(edge(367.5)).toEqual([false, false])
    expect(edge(367.51)).toEqual([true, true])
  })

  it('zakup z pieniędzy celu bez pytania; w szczegółach przyciski od progu zostają', () => {
    const goal = tx(TODAY, 900, 'Sklep rowerowy', { goalId: nextId() })
    expect(asks(goal)).toBe(false)
    expect(offersImpulse(goal, orders)).toBe(true)
    expect(offersImpulse(tx(TODAY, 244.1, 'Orlen'), orders)).toBe(true)
    expect(offersImpulse(tx(TODAY, 199, 'Orlen'), orders)).toBe(false)
    // A receipt partly of a goal's money: my part outside it counts.
    const part = (amount: number, over = {}) => ({ id: nextId(), amount: -zl(amount), categoryId: FOOD, refundable: false, memberId: null, advance: false, note: '', ...over })
    expect(asks(tx(TODAY, 900, 'Sklep rowerowy', { splits: [part(700, { goalId: nextId() }), part(200)] }))).toBe(true)
    expect(asks(tx(TODAY, 900, 'Sklep rowerowy', { splits: [part(701, { goalId: nextId() }), part(199)] }))).toBe(false)
  })

  it('sklep wpisywany swoją nazwą zna zakupy z banku', () => {
    const joined = monthly('Ogrodnik', [220, 240, 230, 235, 245], { bank: bank('ZIELEN ROSLINY TESTOWO') })
    expect(asks(tx(TODAY, 240, 'ogrodnik'), joined)).toBe(false)
    expect(shopFacts(joined, {}, TODAY, [MBANK_ACCOUNT_ID]).usual).toMatchObject({ ogrodnik: zl(245) })
  })
})
