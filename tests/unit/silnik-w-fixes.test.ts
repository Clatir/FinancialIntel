/**
 * The engine's fixes after the property tests (W-F1–W-F3, W-H1–W-H4; T890–T897), each on an example of the spec – every
 * test fails without its fix. The property tests themselves: `tests/unit/wlasnosci/`.
 */
import { describe, expect, it } from 'vitest'
import { balanceAt, lastConfirmation, openingOf } from '@shared/calc/balances'
import { deliveries, preStartTaxOf, type DeliveriesInput } from '@shared/calc/dock'
import { computeFleet, layersSum, type FleetInput, type FleetState } from '@shared/calc/fleet'
import { settleHousehold } from '@shared/calc/household'
import { balancesAt } from '@shared/calc/intel'
import { awaitedReturns } from '@shared/calc/returns'
import { createDefaultSettings } from '@shared/defaults'
import type { IctjEntry } from '@shared/ictj'
import { balanceSchema, CASH_ACCOUNT_ID, HOUSE_MEMBER_ID, MBANK_ACCOUNT_ID, monthPlanSchema, SCHEMA_VERSION, transactionSchema, XTB_WALLET_ACCOUNT_ID, type Balance, type HouseholdMember, type Settings, type Transaction } from '@shared/schema'

const zl = (v: number) => Math.round(v * 100)
const AT = '2026-01-01T00:00:00.000Z'
let seq = 0
const nextId = () => `01K1000000000000000000${String(++seq).padStart(4, '0')}`
const base = () => ({ schemaVersion: SCHEMA_VERSION, id: nextId(), createdAt: AT, updatedAt: AT })
const MAMA = `01KMEM${'0'.repeat(19)}1`
const START = '2026-10-01'
const NOW = '2026-10-20T12:00:00+02:00'

const tx = (date: string, amount: number, over: Partial<Transaction> = {}): Transaction => transactionSchema.parse({ ...base(), date, accountId: MBANK_ACCOUNT_ID, amount, ...over })
const balance = (date: string, accountId: string, kind: Balance['kind'], amount: number, over: Partial<Balance> = {}): Balance => balanceSchema.parse({ ...base(), date, accountId, kind, amount, ...over })
const member = (id: string, name: string): HouseholdMember => ({ id, name, bankNames: [], inflow: 'ask', archived: false, via: null, opening: { owed: 0, deposit: 0 } })

function settings(household: Partial<Settings['household']> = {}): Settings {
  const s = createDefaultSettings(AT).settings
  return { ...s, budget: { start: START, initial: null }, household: { ...s.household, members: [...s.household.members, member(MAMA, 'Mama')], ...household } }
}

function fleet(over: Partial<FleetInput>): FleetState {
  const state = computeFleet({ settings: settings(), balances: [balance(START, MBANK_ACCOUNT_ID, 'opening', zl(10_000))], transactions: [], now: NOW, ...over })
  expect(layersSum(state)).toBe(state.total)
  return state
}

describe('W-F1 (T890): saldo otwarcia i potwierdzenie przy remisie dnia i chwili – nie kolejność plików', () => {
  it('dwa salda otwarcia mBanku z jednego dnia zapisane w tej samej chwili (dwa komputery): liczy się to z wyższym id – na każdym komputerze to samo', () => {
    // Spec „Potwierdzanie sald”: the opening balance at the start of its day; of one day the last edited – here a tie.
    const first = balance(START, MBANK_ACCOUNT_ID, 'opening', zl(1000))
    const second = balance(START, MBANK_ACCOUNT_ID, 'opening', zl(1200))
    for (const balances of [
      [first, second],
      [second, first]
    ]) {
      expect(openingOf(MBANK_ACCOUNT_ID, balances)?.id).toBe(second.id)
      expect(balanceAt(MBANK_ACCOUNT_ID, '2026-10-20', [], balances)).toBe(zl(1200))
      expect(fleet({ balances }).total).toBe(zl(1200))
      // The wealth curve (Wywiad) reads the same opening – one rule (`openingsOf`).
      expect(balancesAt(['2026-10-20'], [], balances, [MBANK_ACCOUNT_ID], '2026-10-20')).toEqual([zl(1200)])
    }
  })

  it('dwa potwierdzenia salda z jednego dnia i jednej chwili: „ostatnio potwierdzone” pokazuje kwotę tego z wyższym id', () => {
    const a = balance('2026-10-15', MBANK_ACCOUNT_ID, 'confirmation', zl(900))
    const b = balance('2026-10-15', MBANK_ACCOUNT_ID, 'confirmation', zl(950))
    expect(lastConfirmation(MBANK_ACCOUNT_ID, [a, b])?.amount).toBe(zl(950))
    expect(lastConfirmation(MBANK_ACCOUNT_ID, [b, a])?.amount).toBe(zl(950))
  })
})

describe('W-F2 (T891): alarmy „korekta salda” w porządku operacji silnika', () => {
  it('korekta z 05.10 wpisana przed korektą z 03.10 (np. przywrócona „Cofnij” na koniec listy): alarmy po dacie', () => {
    // Spec „Potwierdzanie sald”: a difference makes a correction to explain – a yellow alarm each.
    const later = tx('2026-10-05', zl(50), { kind: 'correction' })
    const earlier = tx('2026-10-03', -zl(20), { kind: 'correction' })
    const ids = (s: FleetState) => s.alarms.filter((a) => a.kind === 'correction').map((a) => a.txId)
    expect(ids(fleet({ transactions: [later, earlier] }))).toEqual([earlier.id, later.id])
    expect(ids(fleet({ transactions: [earlier, later] }))).toEqual([earlier.id, later.id])
  })
})

describe('W-F3 (T895): konta dołączające tego samego dnia – log po id konta', () => {
  it('Portfel XTB i Gotówka z saldem otwarcia 10.10 (po starcie): ich wpisy w logu w kolejności kont, nie plików sald', () => {
    const opening = balance(START, MBANK_ACCOUNT_ID, 'opening', zl(10_000))
    const wallet = balance('2026-10-10', XTB_WALLET_ACCOUNT_ID, 'opening', zl(300))
    const cash = balance('2026-10-10', CASH_ACCOUNT_ID, 'opening', zl(50))
    const joined = (s: FleetState) => s.log.filter((e) => e.kind === 'account').map((e) => e.amount)
    const ordered = [XTB_WALLET_ACCOUNT_ID, CASH_ACCOUNT_ID].sort().map((id) => (id === XTB_WALLET_ACCOUNT_ID ? zl(300) : zl(50)))
    expect(joined(fleet({ balances: [opening, cash, wallet] }))).toEqual(ordered)
    expect(joined(fleet({ balances: [opening, wallet, cash] }))).toEqual(ordered)
  })
})

describe('W-H1 (T894): wpłata wskazująca zakup i przyszły zakup przy zwrocie do przypisania (D91, D94)', () => {
  // Spec „Rozliczenia z domownikami”: Mama's payment first evens out what she owes, the rest is her advance; D94: a payment
  // naming a later purchase holds the rest for it. „Przypisuj od” (D91) changes which purchases are paid – never the money.
  const purchase = tx('2026-10-03', -zl(50), { refundable: true, memberId: MAMA })
  const waiting = tx('2026-10-05', zl(10), { kind: 'income', memberId: MAMA })
  const later = tx('2026-10-09', -zl(80), { refundable: true, memberId: MAMA })
  const pay = tx('2026-10-07', zl(100), { kind: 'income', memberId: MAMA, covers: [purchase.id, later.id] })
  const txs = [purchase, waiting, pay, later]

  it('Mama: zakup 50 zł, przelew 10 zł bez wskazania, przelew 100 zł na ten zakup i przyszły 80 zł → ma oddać 20 zł, z przelewu nic nie jest moim przychodem', () => {
    for (const assignFrom of [undefined, null, '2026-10-05']) {
      const l = settleHousehold(txs, { assignFrom })
      expect(l.members.find((m) => m.memberId === MAMA), String(assignFrom)).toMatchObject({ owed: zl(20), deposit: 0 })
      // 40 zł repays what she owed (50 − 10), 60 zł waits for the purchase of 80 zł as her advance – none of it is income.
      expect(l.byTx.get(pay.id)![0], String(assignFrom)).toMatchObject({ repaid: zl(40), advance: zl(60), income: 0 })
      expect(l.byTx.get(later.id)![0], String(assignFrom)).toMatchObject({ fromDeposit: zl(60), lent: zl(20) })
    }
  })

  it('warstwy z „przypisuj od” i bez niego te same (depozyt, osłony, energia)', () => {
    const layers = (s: FleetState) => ({ shields: s.shields.amount, hull: s.hull.amount, energy: s.energy, deposit: s.deposit, owed: s.receivables.house })
    const months = [monthPlanSchema.parse({ ...base(), month: '2026-10', salary: zl(2000) })]
    const old = fleet({ transactions: txs, months })
    const explicit = fleet({ settings: settings({ assignFrom: null }), transactions: txs, months })
    expect(layers(explicit)).toEqual(layers(old))
    expect(explicit.receivables.house).toBe(zl(20))
  })
})

describe('W-H2 (T892): zwrot w drodze – wpływy równie bliskie kwocie', () => {
  // T289: the earliest purchase first, the closest amount (±10 %); 95 and 105 zł are as close to 100 zł – the one no later
  // purchase awaits goes to it, so 112 zł takes the 105 zł (95 zł is not within 10 % of it) – whichever came in first.
  const first = tx('2026-10-01', -zl(100), { counterparty: 'Allegro', awaitReturn: { amount: zl(100), until: '2026-10-15', closedAt: null } })
  const second = tx('2026-10-02', -zl(112), { counterparty: 'Allegro', awaitReturn: { amount: zl(112), until: '2026-10-16', closedAt: null } })
  const pairs = (list: Transaction[]) => awaitedReturns(list, '2026-10-20').map((r) => [r.tx.id, r.refund?.id ?? null, r.state])

  const refund = (amount: number) => tx('2026-10-06', zl(amount), { kind: 'income', counterparty: 'Allegro' })
  for (const lowerId of [95, 105] as const)
    it(`Allegro: zakupy 100 zł i 112 zł czekają na zwrot, wpływy 95 zł i 105 zł tego samego dnia (niższe id: ${lowerId} zł): oba przyszły, w każdej kolejności listy`, () => {
      // Made in this order – the first one gets the lower id.
      const made = lowerId === 95 ? [refund(95), refund(105)] : [refund(105), refund(95)]
      const below = made.find((t) => t.amount === zl(95))!
      const above = made.find((t) => t.amount === zl(105))!
      const expected = [
        [first.id, below.id, 'arrived'],
        [second.id, above.id, 'arrived']
      ]
      expect(pairs([first, second, below, above])).toEqual(expected)
      expect(pairs([first, second, above, below])).toEqual(expected)
      expect(pairs([above, below, second, first])).toEqual(expected)
    })

  it('dwa wpływy równie bliskie, żaden nie pasuje do późniejszego zakupu: wcześniejszy dzień – w każdej kolejności', () => {
    const one = tx('2026-10-06', zl(95), { kind: 'income', counterparty: 'Allegro' })
    const other = tx('2026-10-05', zl(105), { kind: 'income', counterparty: 'Allegro' })
    expect(pairs([first, one, other])).toEqual([[first.id, other.id, 'arrived']])
    expect(pairs([first, other, one])).toEqual([[first.id, other.id, 'arrived']])
  })

  for (const lowerId of [95, 105] as const)
    it(`dwa wpływy równie bliskie z jednego dnia, żaden nie pasuje do późniejszego zakupu (niższe id: ${lowerId} zł): bierze ten z niższym id – w każdej kolejności`, () => {
      const made = lowerId === 95 ? [refund(95), refund(105)] : [refund(105), refund(95)]
      const lower = made[0]!
      expect(pairs([first, made[0]!, made[1]!])).toEqual([[first.id, lower.id, 'arrived']])
      expect(pairs([first, made[1]!, made[0]!])).toEqual([[first.id, lower.id, 'arrived']])
    })
})

const entry = (date: string, amount: number, over: Partial<IctjEntry> = {}): IctjEntry => ({ id: nextId(), kind: 'withdrawal', date, amount, pool: 'current', note: '', updatedAt: null, ...over })
const input = (over: Partial<DeliveriesInput>): DeliveriesInput => ({ entries: [], transactions: [], dockings: [], start: START, today: '2026-10-20', skipped: [], ictjOn: true, coveredTo: null, ...over })

describe('W-H3 (T893): para „prawie tej kwoty” sprzed startu (B22, B19)', () => {

  it('wpis z dnia startu 1 188,12 zł, w mBanku 1 200,00 zł dzień wcześniej: sprzed startu (w saldach otwarcia), oznaczony jako inna kwota', () => {
    const e = entry(START, 118_812)
    const t = tx('2026-09-30', zl(1200), { kind: 'trading', counterparty: 'XTB S.A.' })
    const [d] = deliveries(input({ entries: [e], transactions: [t] }))
    expect(d).toMatchObject({ state: 'before-start', transaction: { id: t.id }, near: true, mismatch: true, walletTyped: false })
  })

  it('para tej samej kwoty sprzed startu – bez oznaczeń; wypłata wpisana na Portfelu XTB (B69) – oznaczona jako taka', () => {
    const exact = entry(START, zl(500))
    const bank = tx('2026-09-30', zl(500), { kind: 'trading', counterparty: 'XTB S.A.' })
    const typedEntry = entry('2026-09-29', zl(700))
    const typed = tx('2026-09-28', zl(700), { kind: 'income', accountId: XTB_WALLET_ACCOUNT_ID })
    const out = deliveries(input({ entries: [exact, typedEntry], transactions: [bank, typed] }))
    expect(out.find((d) => d.entry?.id === exact.id)).toMatchObject({ state: 'before-start', near: false, mismatch: false, walletTyped: false })
    expect(out.find((d) => d.entry?.id === typedEntry.id)).toMatchObject({ state: 'before-start', transaction: { id: typed.id }, near: false, walletTyped: true })
  })

  it('pula Podatek: para „prawie tej kwoty” sprzed startu dalej nie jest przychodem (N38)', () => {
    const e = entry(START, 118_812, { pool: 'tax' })
    const t = tx('2026-09-30', zl(1200), { kind: 'trading', counterparty: 'XTB S.A.' })
    expect(preStartTaxOf({ entries: [e], transactions: [t], dockings: [], start: START, skipped: [] })).toEqual(new Map([[t.id, zl(1200)]]))
  })
})

describe('W-H4 (T897): dokowanie – operacje z jednego importu (ta sama chwila)', () => {
  it('dwa wpisy z jednego dnia i kwoty (pule Cele i Bieżące), dwie operacje z jednego importu (ta sama chwila): pary nie zależą od kolejności listy', () => {
    const goals = entry('2026-10-09', zl(500), { pool: 'goals' })
    const current = entry('2026-10-09', zl(500), { pool: 'current' })
    const moment = '2026-10-10T08:00:00.000Z'
    const t1 = tx('2026-10-09', zl(500), { kind: 'trading', counterparty: 'XTB S.A.', createdAt: moment, updatedAt: moment })
    const t2 = tx('2026-10-09', zl(500), { kind: 'trading', counterparty: 'XTB S.A.', createdAt: moment, updatedAt: moment })
    const pairsOf = (transactions: Transaction[]) => deliveries(input({ entries: [goals, current], transactions })).map((d) => [d.entry?.id, d.transaction?.id])
    // The older entry (lower id – both of one day) takes the lower id of the import's rows.
    const expected = [
      [goals.id, t1.id],
      [current.id, t2.id]
    ]
    expect(pairsOf([t1, t2])).toEqual(expected)
    expect(pairsOf([t2, t1])).toEqual(expected)
  })

  it('para „prawie tej kwoty” (B22): wpis 500 zł, dwie operacje 504 zł z jednego importu – możliwa para to ta z niższym id, w każdej kolejności', () => {
    const e = entry('2026-10-09', zl(500))
    const moment = '2026-10-10T08:00:00.000Z'
    const n1 = tx('2026-10-09', zl(504), { kind: 'trading', counterparty: 'XTB S.A.', createdAt: moment, updatedAt: moment })
    const n2 = tx('2026-10-09', zl(504), { kind: 'trading', counterparty: 'XTB S.A.', createdAt: moment, updatedAt: moment })
    const pairOf = (transactions: Transaction[]) => deliveries(input({ entries: [e], transactions })).find((d) => d.entry?.id === e.id)
    expect(pairOf([n1, n2])).toMatchObject({ near: true, transaction: { id: n1.id } })
    expect(pairOf([n2, n1])).toMatchObject({ near: true, transaction: { id: n1.id } })
  })
})

// The members of the default settings: „Dom” (the house) stays first.
it('ustawienia testu: Dom i Mama', () => {
  expect(settings().household.members.map((m) => m.id)).toEqual([HOUSE_MEMBER_ID, MAMA])
})
