/**
 * The engine's answers of 22.12.2026 (paczka 1.28.0, krok w2 – D143, D145, D146, D147), each on an example – every test
 * fails without its change: the payoff plan stops as never over 100 mld zł left, in exact grosze (P2); „to nie ta para” of
 * a pair of nearly the amount, before the start too (P3); the goals' installments skipped for the layers say which layer
 * and what it had (P4); the budgets started without the cash's opening – what „Saldo Gotówki na start: 0 zł” would set
 * and change (WAR-2 in a running budget). The store's side (the actions, „Cofnij”): `odpowiedzi-silnik-store.test.ts`.
 */
import { describe, expect, it } from 'vitest'
import { addMonths } from '@shared/calc/dates'
import { deliveries, type DeliveriesInput } from '@shared/calc/dock'
import { cashStartEffect } from '@shared/calc/effect'
import { computeFleet, layersSum, type FleetInput, type FleetState } from '@shared/calc/fleet'
import { payoff, principalOf, PAYOFF_MAX_BALANCE, PAYOFF_MAX_MONTHS, type PayoffDebt } from '@shared/calc/payoff'
import { ratesOf, ratesShortOf, ratesShortText } from '@shared/calc/plan'
import { cashStartOpeningId, openingOf, openingsOf } from '@shared/calc/balances'
import { cashStartGaps } from '@shared/calc/start'
import { mergeDuplicate, takeUserData } from '@shared/import/copies'
import { fieldLabel, formatValue } from '@shared/merge'
import { createDefaultSettings } from '@shared/defaults'
import { formatPln } from '@shared/format'
import type { IctjEntry } from '@shared/ictj'
import {
  balanceSchema,
  CASH_ACCOUNT_ID,
  dockingSchema,
  goalSchema,
  MBANK_ACCOUNT_ID,
  monthPlanSchema,
  SCHEMA_VERSION,
  transactionSchema,
  type Account,
  type Balance,
  type Settings,
  type Transaction
} from '@shared/schema'

const zl = (v: number) => Math.round(v * 100)
const money = (g: number) => `${formatPln(g)} zł`
const AT = '2026-01-01T00:00:00.000Z'
let seq = 0
const nextId = () => `01K9W20000000000000000${String(++seq).padStart(4, '0')}`
const base = () => ({ schemaVersion: SCHEMA_VERSION, id: nextId(), createdAt: AT, updatedAt: AT })
const tx = (date: string, amount: number, over: Partial<Transaction> = {}): Transaction => transactionSchema.parse({ ...base(), date, accountId: MBANK_ACCOUNT_ID, amount, ...over })
const balance = (date: string, accountId: string, amount: number): Balance => balanceSchema.parse({ ...base(), date, accountId, kind: 'opening', amount })

/** Every number of a value – a whole number of grosze a number holds exactly (D145). */
const exact = (v: unknown): boolean =>
  typeof v === 'number' ? Number.isSafeInteger(v) : Array.isArray(v) ? v.every(exact) : v && typeof v === 'object' ? Object.values(v).every(exact) : true

// ------------------------------------------------------------------ P2

describe('P2 (D145): plan spłaty – „nigdy” ponad 100 mld zł, dokładne grosze', () => {
  const MONTH = '2026-12'
  // A schedule of 600 months keeps the plan going; 6,5 mln zł at 100 % a year without a schedule grows ~8,3 % a month.
  const long: PayoffDebt = { id: 'L1', name: 'Raty', open: zl(600), installments: Array.from({ length: 600 }, (_, k) => ({ date: `${addMonths(MONTH, k)}-10`, amount: 100 })), rate: null, date: '2024-01-10' }
  const growing: PayoffDebt = { id: 'L2', name: 'Bez harmonogramu', open: zl(6_500_000), installments: [], rate: 100, date: '2024-02-10' }

  it('dług przekracza 100 mld zł: plan kończy się na „nigdy” (koniec i ta pożyczka – null), miesiące do przekroczenia zostają, wszystkie liczby dokładne', () => {
    const p = payoff({ debts: [long, growing], month: MONTH, extra: 0, once: 0 })
    for (const plan of [p.none, p.avalanche, p.snowball]) {
      expect(plan.end).toBeNull()
      expect(plan.debts.find((d) => d.id === 'L2')!.paidOff).toBeNull()
      // 6,5 mln zł × (1 + 1/12)^121 > 100 mld zł: the 121st month starts above it – not counted (on before: 600 months).
      expect(plan.months).toHaveLength(121)
      expect(plan.months.at(-1)!.balance).toBeGreaterThan(PAYOFF_MAX_BALANCE)
      expect(plan.months.slice(0, -1).every((m) => m.balance <= PAYOFF_MAX_BALANCE)).toBe(true)
      expect(exact(plan)).toBe(true)
    }
  })

  it('kapitał ponad 100 mld zł już na początku: żadnego miesiąca, „nigdy”', () => {
    const huge: PayoffDebt = { ...growing, open: PAYOFF_MAX_BALANCE + 1, rate: 5 }
    const p = payoff({ debts: [huge], month: MONTH, extra: zl(1_000_000), once: 0 })
    for (const plan of [p.none, p.avalanche, p.snowball]) {
      expect(plan.months).toEqual([])
      expect(plan.end).toBeNull()
      expect(plan.debts[0]!.paidOff).toBeNull()
    }
  })

  it('odsetki miesiąca od salda tuż pod 100 mld zł – co do grosza (saldo × punkty bazowe nie wychodzi poza dokładne liczby)', () => {
    // 92 538 608 610,63 zł at 92,38 %: exactly 7 123 930 552,87 zł (BigInt) – the product in a double rounded it up a grosz.
    const big: PayoffDebt = { id: 'B', name: 'Duża', open: 9_253_860_861_063, installments: [], rate: 92.38, date: '2024-01-10' }
    const [m] = payoff({ debts: [big], month: MONTH, extra: 0, once: 0 }).none.months
    const want = (BigInt(big.open) * 9238n * 2n + 120_000n) / 240_000n
    expect(BigInt(m!.lines[0]!.interest)).toBe(want)
    expect(m!.lines[0]!.interest).toBe(712_393_055_287)
  })

  it('kapitał harmonogramu (wartość obecna rat) przy ratach ponad 750 mln zł – co do grosza', () => {
    const d: PayoffDebt = { id: 'K', name: 'Kredyt', open: 4_748_022_317_886, installments: [{ date: `${MONTH}-15`, amount: 4_748_022_317_886 }], rate: 87.12, date: '2024-01-10' }
    const D = 120_000n + 8712n
    const want = (BigInt(d.open) * 120_000n * 2n + D) / (2n * D)
    expect(BigInt(principalOf(d, MONTH))).toBe(want)
    expect(principalOf(d, MONTH)).toBe(4_426_647_695_213)
  })

  it('zwykły plan bez zmian: najwyżej 600 miesięcy, spłata w miesiącu ostatniej raty', () => {
    const p = payoff({ debts: [long], month: MONTH, extra: 0, once: 0 })
    expect(p.none.months.length).toBeLessThanOrEqual(PAYOFF_MAX_MONTHS)
    expect(p.none.end).toBe(addMonths(MONTH, 599))
  })
})

// ------------------------------------------------------------------ P3

const START = '2026-10-01'
const entry = (date: string, amount: number, over: Partial<IctjEntry> = {}): IctjEntry => ({ id: nextId(), kind: 'withdrawal', date, amount, pool: 'current', note: '', updatedAt: null, ...over })
// The bank's file reaches 19.10 and its history 01.09 – an entry past its window without a pair goes to Portfel XTB.
const input = (over: Partial<DeliveriesInput>): DeliveriesInput => ({ entries: [], transactions: [], dockings: [], start: START, today: '2026-10-20', skipped: [], ictjOn: true, coveredTo: '2026-10-19', bankFrom: '2026-09-01', ...over })
const xtb = (date: string, amount: number, over: Partial<Transaction> = {}) => tx(date, amount, { kind: 'trading', counterparty: 'XTB S.A.', ...over })

describe('P3 (D146): „to nie ta para” dla pary „prawie tej kwoty” – także sprzed startu', () => {
  it('para sprzed startu (wpis z dnia startu 1 188,12 zł, w banku 1 200,00 zł dzień wcześniej) – po „to nie ta para” wpis szuka dalej: Portfel XTB', () => {
    const e = entry(START, 118_812)
    const t = xtb('2026-09-30', zl(1200))
    expect(deliveries(input({ entries: [e], transactions: [t] }))[0]).toMatchObject({ state: 'before-start', near: true, transaction: { id: t.id } })
    const out = deliveries(input({ entries: [e], transactions: [{ ...t, notPairOf: [e.id] }] }))
    // The operation before the start stays in the opening balances (no row of its own); the payout – to split on Portfel XTB.
    expect(out).toHaveLength(1)
    expect(out[0]).toMatchObject({ key: `ictj:${e.id}`, state: 'pending', wallet: true, transaction: null, near: false })
  })

  it('para do podziału po starcie – po „to nie ta para” wpis bez pary (Portfel XTB), a operacja to wpływ z XTB bez wpisu', () => {
    const e = entry('2026-10-09', 118_812)
    const t = xtb('2026-10-12', zl(1200))
    expect(deliveries(input({ entries: [e], transactions: [t] }))[0]).toMatchObject({ state: 'pending', near: true, transaction: { id: t.id } })
    const out = deliveries(input({ entries: [e], transactions: [{ ...t, notPairOf: [e.id] }] }))
    expect(out.find((d) => d.entry?.id === e.id)).toMatchObject({ state: 'pending', wallet: true, transaction: null })
    expect(out.find((d) => d.key === `tx:${t.id}`)).toMatchObject({ state: 'pending', entry: null, missingEntry: true })
  })

  it('odrzucona para – wpis bierze następną operację „prawie tej kwoty”', () => {
    const e = entry('2026-10-09', zl(1200))
    const nearer = xtb('2026-10-12', zl(1195))
    const further = xtb('2026-10-13', zl(1190))
    expect(deliveries(input({ entries: [e], transactions: [nearer, further] })).find((d) => d.entry)?.transaction?.id).toBe(nearer.id)
    const out = deliveries(input({ entries: [e], transactions: [{ ...nearer, notPairOf: [e.id] }, further] }))
    expect(out.find((d) => d.entry)).toMatchObject({ near: true, transaction: { id: further.id } })
  })

  it('para tej samej kwoty nie jest odrzucana – ta sama kwota w oknie to para (kwota poprawiona w ICTTJ łączy je znowu)', () => {
    const e = entry('2026-10-09', zl(1200))
    const t = xtb('2026-10-12', zl(1200), { notPairOf: ['inny-wpis', 'x'] })
    expect(deliveries(input({ entries: [e], transactions: [{ ...t, notPairOf: [e.id] }] }))[0]).toMatchObject({ state: 'pending', near: false, transaction: { id: t.id } })
  })

  it('usuwana kopia (naprawa importu, panel duplikatów) oddaje „to nie ta para” – suma obu, ostatnie 50', () => {
    const keep = xtb('2026-10-12', zl(1200), { notPairOf: ['W-1'] })
    const copy = xtb('2026-10-12', zl(1200), { notPairOf: ['W-1', 'W-2'] })
    expect(takeUserData(keep, [copy], AT).notPairOf).toEqual(['W-1', 'W-2'])
    expect(takeUserData(xtb('2026-10-12', zl(1200)), [copy], AT).notPairOf).toEqual(['W-1', 'W-2'])
    expect(mergeDuplicate(xtb('2026-10-12', zl(1200)), [copy], 'same-row', AT).notPairOf).toEqual(['W-1', 'W-2'])
    // Neither said it: none written.
    expect(takeUserData(xtb('2026-10-12', zl(1200)), [xtb('2026-10-12', zl(1200))], AT)).not.toHaveProperty('notPairOf')
    const many = xtb('2026-10-12', zl(1200), { notPairOf: Array.from({ length: 50 }, (_, i) => `A-${i}`) })
    const out = takeUserData(many, [xtb('2026-10-12', zl(1200), { notPairOf: ['B-0'] })], AT).notPairOf!
    expect(out).toHaveLength(50)
    expect(out.at(-1)).toBe('B-0')
  })

  it('„to nie ta para” jednego wpisu nie odrzuca operacji dla innego wpisu', () => {
    const e = entry('2026-10-09', 118_812)
    const t = xtb('2026-10-12', zl(1200), { notPairOf: ['01K9W2INNYWPIS000000000001'] })
    expect(deliveries(input({ entries: [e], transactions: [t] }))[0]).toMatchObject({ near: true, transaction: { id: t.id } })
  })
})

// ------------------------------------------------------------------ N45 + B22 (odpowiedź 23.12.2026)

describe('„Pomiń wpis” zatrzymuje też parę „prawie tej kwoty” (N45, B22) – operacja bez przypominania o wpisie w ICTTJ', () => {
  it('pominięty wpis 1 188,12 zł i wpływ 1 200,00 zł – wpis zostaje z operacją, operacja nie jest „bez wpisu w ICTTJ”', () => {
    const e = entry('2026-10-09', 118_812)
    const t = xtb('2026-10-12', zl(1200))
    const out = deliveries(input({ entries: [e], transactions: [t], skipped: [e.id] }))
    expect(out.find((d) => d.entry?.id === e.id)).toMatchObject({ state: 'skipped', transaction: { id: t.id }, near: true, mismatch: true })
    expect(out.find((d) => d.key === `tx:${t.id}`)).toBeUndefined()
    // Brought back: the same pair of nearly the amount to split.
    expect(deliveries(input({ entries: [e], transactions: [t] })).find((d) => d.entry?.id === e.id)).toMatchObject({ state: 'pending', near: true, transaction: { id: t.id } })
  })

  it('„to nie ta para” przy pominiętym wpisie – operacja wraca jako wpływ bez wpisu; para dokładna pominiętego – bez „inna kwota”', () => {
    const e = entry('2026-10-09', 118_812)
    const t = xtb('2026-10-12', zl(1200), { notPairOf: [e.id] })
    const out = deliveries(input({ entries: [e], transactions: [t], skipped: [e.id] }))
    expect(out.find((d) => d.entry?.id === e.id)).toMatchObject({ state: 'skipped', transaction: null })
    expect(out.find((d) => d.key === `tx:${t.id}`)).toMatchObject({ missingEntry: true })
    const exactly = entry('2026-10-09', zl(1200))
    expect(deliveries(input({ entries: [exactly], transactions: [xtb('2026-10-12', zl(1200))], skipped: [exactly.id] }))[0]).toMatchObject({ state: 'skipped', near: false, mismatch: false })
  })

  it('pominięty wpis tylko rozpoznaje operację z dokowaniem (zadokowaną bez wpisu, z wpisem usuniętym w ICTTJ – DOK-2): jej wiersz zostaje, wiersz pominiętego ją nazywa', () => {
    const e = entry('2026-10-09', zl(1200))
    const near = entry('2026-10-09', 118_812)
    const t = xtb('2026-10-12', zl(1200))
    const docking = dockingSchema.parse({ ...base(), date: t.date, transactionId: t.id, ictjEntryId: null, pool: null, split: null })
    for (const skipped of [e, near]) {
      const out = deliveries(input({ entries: [skipped], transactions: [t], dockings: [docking], skipped: [skipped.id] }))
      expect(out.find((d) => d.entry?.id === skipped.id)).toMatchObject({ state: 'skipped', transaction: null, pairDocked: true })
      // Its row stays – without the reminder to add the payout in ICTTJ (the user said it is not the budget's – D162).
      expect(out.find((d) => d.key === `tx:${t.id}`)).toMatchObject({ state: 'docked', docking: { id: docking.id }, missingEntry: false })
      // Not a skipped entry's: the reminder as ever.
      expect(deliveries(input({ entries: [], transactions: [t], dockings: [docking] })).find((d) => d.key === `tx:${t.id}`)).toMatchObject({ missingEntry: true })
    }
    // Docked with an entry deleted in ICTTJ (read whole, past the grace): its row to dock again stays too.
    const gone = dockingSchema.parse({ ...base(), date: t.date, transactionId: t.id, ictjEntryId: '01K9W2USN1ETYWP1S000000001', pool: 'current', split: null })
    const out = deliveries(input({ entries: [e], transactions: [t], dockings: [gone], skipped: [e.id], entriesComplete: true, entriesReadAt: '2026-10-20T10:00:00.000Z' }))
    expect(out.find((d) => d.entry?.id === e.id)).toMatchObject({ state: 'skipped', transaction: null, pairDocked: true })
    expect(out.find((d) => d.key === `tx:${t.id}`)).toMatchObject({ entryGone: true, missingEntry: false })
  })

  it('kolejność pominiętych: najpierw pary dokładne wszystkich (zadokowana tylko rozpoznana), potem „prawie tej kwoty” dla reszty', () => {
    const docked = (t: Transaction) => dockingSchema.parse({ ...base(), date: t.date, transactionId: t.id, ictjEntryId: null, pool: null, split: null })
    // (a) E 1 200 zł; t1 1 200 zł docked without an entry, t2 1 195 zł without one: E recognizes t1, t2 a row of its own.
    const e = entry('2026-10-09', zl(1200))
    const t1 = xtb('2026-10-12', zl(1200))
    const t2 = xtb('2026-10-13', zl(1195))
    const a = deliveries(input({ entries: [e], transactions: [t1, t2], dockings: [docked(t1)], skipped: [e.id] }))
    expect(a.find((d) => d.entry?.id === e.id)).toMatchObject({ state: 'skipped', transaction: null, pairDocked: true, near: false })
    expect(a.find((d) => d.key === `tx:${t1.id}`)).toMatchObject({ state: 'docked', missingEntry: false })
    expect(a.find((d) => d.key === `tx:${t2.id}`)).toMatchObject({ state: 'pending', missingEntry: true })
    // (b) A 1 195 zł, B 1 200 zł skipped; t1 1 200 zł and t2 1 211,50 zł docked without an entry: B ↔ t1, t2 keeps its reminder.
    const A = entry('2026-10-08', zl(1195))
    const B = entry('2026-10-09', zl(1200))
    const u1 = xtb('2026-10-12', zl(1200))
    const u2 = xtb('2026-10-13', 121_150)
    const b = deliveries(input({ entries: [A, B], transactions: [u1, u2], dockings: [docked(u1), docked(u2)], skipped: [A.id, B.id] }))
    expect(b.find((d) => d.entry?.id === B.id)).toMatchObject({ transaction: null, pairDocked: true })
    expect(b.find((d) => d.entry?.id === A.id)).toMatchObject({ transaction: null })
    expect(b.find((d) => d.entry?.id === A.id)).not.toHaveProperty('pairDocked')
    expect(b.find((d) => d.key === `tx:${u1.id}`)).toMatchObject({ missingEntry: false })
    expect(b.find((d) => d.key === `tx:${u2.id}`)).toMatchObject({ missingEntry: true })
  })

  it('pominięty wpis nie skraca łaski wpisu usuniętego (ICT-1): zadokowana operacja zostaje zadokowana, nie „do podziału · wpis usunięty”', () => {
    const e = entry('2026-10-09', zl(1200))
    const t = xtb('2026-10-12', zl(1200))
    const docking = dockingSchema.parse({ ...base(), date: t.date, transactionId: t.id, ictjEntryId: '01K9W2USN1ETYWP1S000000002', pool: 'current', split: null, updatedAt: '2026-10-20T09:55:00.000Z' })
    // Read 5 minutes after the docking was first seen: within the grace.
    const out = deliveries(input({ entries: [e], transactions: [t], dockings: [docking], skipped: [e.id], entriesComplete: true, entriesReadAt: '2026-10-20T10:00:00.000Z' }))
    expect(out.find((d) => d.transaction?.id === t.id && d.state === 'docked')).toMatchObject({ fromDocking: true, docking: { id: docking.id } })
    expect(out.find((d) => d.key === `tx:${t.id}`)).toBeUndefined()
  })

  it('para pominiętego wpisu sprzed startu – „w saldach otwarcia” (nie zwykła kolejność podziału)', () => {
    const e = entry(START, 118_812)
    const t = xtb('2026-09-30', zl(1200))
    expect(deliveries(input({ entries: [e], transactions: [t], skipped: [e.id] }))[0]).toMatchObject({ state: 'skipped', near: true, transaction: { id: t.id }, pairInOpenings: 'start' })
    // After the start, before mBank's opening balance: in that balance.
    const late = entry('2026-10-09', 118_812)
    const tLate = xtb('2026-10-12', zl(1200))
    expect(deliveries(input({ entries: [late], transactions: [tLate], skipped: [late.id], openings: new Map([[MBANK_ACCOUNT_ID, '2026-10-15']]) }))[0]).toMatchObject({ state: 'skipped', pairInOpenings: 'opening' })
    const after = entry('2026-10-09', 118_812)
    expect(deliveries(input({ entries: [after], transactions: [xtb('2026-10-12', zl(1200))], skipped: [after.id] }))[0]).not.toHaveProperty('pairInOpenings')
  })

  it('pominięte biorą najpierw pary dokładne, potem „prawie tej kwoty”; nigdy operacji innego wpisu', () => {
    // S1 (1 195 zł) and S2 (1 200 zł) skipped, one operation of 1 200 zł: S2's exact pair – S1 none.
    const s1 = entry('2026-10-08', zl(1195))
    const s2 = entry('2026-10-09', zl(1200))
    const t = xtb('2026-10-12', zl(1200))
    const out = deliveries(input({ entries: [s1, s2], transactions: [t], skipped: [s1.id, s2.id] }))
    expect(out.find((d) => d.entry?.id === s2.id)).toMatchObject({ state: 'skipped', transaction: { id: t.id }, near: false })
    expect(out.find((d) => d.entry?.id === s1.id)).toMatchObject({ state: 'skipped', transaction: null })
    // A pair of nearly the amount taken by an entry not skipped stays its own.
    const open = entry('2026-10-09', 118_812)
    const skipped = entry('2026-10-09', 118_900)
    const both = deliveries(input({ entries: [open, skipped], transactions: [t], skipped: [skipped.id] }))
    expect(both.find((d) => d.entry?.id === open.id)).toMatchObject({ state: 'pending', transaction: { id: t.id } })
    expect(both.find((d) => d.entry?.id === skipped.id)).toMatchObject({ state: 'skipped', transaction: null })
  })
})

// ------------------------------------------------------------------ P4

const SEPT = '2026-09-01'
function settingsWith(shields: number, hull: number, over: Partial<Settings['budget']> = {}): Settings {
  const s = createDefaultSettings(AT).settings
  // Targets: shields 3 × 3 000 = 9 000 zł, hull 6 × 2 000 = 12 000 zł.
  return { ...s, budget: { ...s.budget, start: SEPT, initial: { shields, hull, goals: {} }, ...over }, layers: { ...s.layers, assumedCosts: zl(2000) } }
}
const plan = (month: string, salary: number) => monthPlanSchema.parse({ ...base(), month, salary, envelopes: {} })
const goal = (rated = true) => goalSchema.parse({ ...base(), name: 'Wakacje', target: zl(6000), priority: 1, deadline: '2027-02', ...(rated ? { rates: [{ from: '2026-09', until: null }] } : {}) })
function fleet(input: Partial<FleetInput> & { now: string; settings: Settings }): FleetState {
  const state = computeFleet({ transactions: [], ...input })
  expect(layersSum(state)).toBe(state.total)
  return state
}

describe('P4 (D147): „Raty celów: 0,00 zł” mówi, która warstwa i ile miała na początku miesiąca', () => {
  it('fundusz awaryjny o grosz poniżej celu – w logu silnika warstwa, kwota i cel; komunikat planu je podaje', () => {
    const s = fleet({ settings: settingsWith(zl(9000), zl(12000) - 1), balances: [balance(SEPT, MBANK_ACCOUNT_ID, zl(21000) - 1)], months: [plan('2026-09', zl(3000))], goals: [goal()], now: '2026-09-15T12:00:00+02:00' })
    expect(ratesOf(s.log, '2026-09').size).toBe(0)
    expect(s.log.find((e) => e.kind === 'salary')?.short).toEqual({ hull: { amount: zl(12000) - 1, target: zl(12000) } })
    const short = ratesShortOf(s.log, '2026-09')
    expect(short).toEqual({ short: { hull: { amount: zl(12000) - 1, target: zl(12000) } }, date: SEPT })
    expect(ratesShortText(short!, money)).toBe(`Raty celów: ${money(0)} – na początku miesiąca nie był pełny fundusz awaryjny: ${money(zl(12000) - 1)} z ${money(zl(12000))}.`)
  })

  it('bufor i fundusz poniżej celu – obie warstwy; bufor sprzed pensji (pensja z bufora tego dnia go nie zmienia)', () => {
    const s = fleet({ settings: settingsWith(zl(8000), zl(1000)), balances: [balance(SEPT, MBANK_ACCOUNT_ID, zl(9000))], months: [plan('2026-09', zl(3000))], goals: [goal()], now: '2026-09-15T12:00:00+02:00' })
    const short = ratesShortOf(s.log, '2026-09')!
    expect(short.short).toEqual({ shields: { amount: zl(8000), target: zl(9000) }, hull: { amount: zl(1000), target: zl(12000) } })
    expect(ratesShortText(short, money)).toBe(
      `Raty celów: ${money(0)} – na początku miesiąca nie były pełne bufor płynności: ${money(zl(8000))} z ${money(zl(9000))} i fundusz awaryjny: ${money(zl(1000))} z ${money(zl(12000))}.`
    )
  })

  it('warstwy pełne – raty wzięte, bez komunikatu; cel bez rat z pensji – raty 0 zł nie z powodu warstw, bez komunikatu', () => {
    const full = fleet({ settings: settingsWith(zl(9000), zl(12000)), balances: [balance(SEPT, MBANK_ACCOUNT_ID, zl(21000))], months: [plan('2026-09', zl(3000))], goals: [goal()], now: '2026-09-15T12:00:00+02:00' })
    expect(ratesOf(full.log, '2026-09').size).toBe(1)
    expect(ratesShortOf(full.log, '2026-09')).toBeNull()
    const unrated = fleet({ settings: settingsWith(zl(9000), zl(1000)), balances: [balance(SEPT, MBANK_ACCOUNT_ID, zl(10000))], months: [plan('2026-09', zl(3000))], goals: [goal(false)], now: '2026-09-15T12:00:00+02:00' })
    expect(ratesShortOf(unrated.log, '2026-09')).toBeNull()
  })

  it('bez pensji – raty nie z powodu warstw, bez komunikatu', () => {
    const s = fleet({ settings: settingsWith(zl(9000), zl(1000)), balances: [balance(SEPT, MBANK_ACCOUNT_ID, zl(10000))], months: [plan('2026-09', 0)], goals: [goal()], now: '2026-09-15T12:00:00+02:00' })
    expect(ratesShortOf(s.log, '2026-09')).toBeNull()
  })

  it('kolejny miesiąc – stan z 1. dnia; start w połowie miesiąca – „w dniu startu budżetu”; cel funduszu nieznany – powiedziane', () => {
    const later = fleet({ settings: settingsWith(zl(9000), zl(1000)), balances: [balance(SEPT, MBANK_ACCOUNT_ID, zl(10000))], months: [plan('2026-09', zl(3000))], goals: [goal()], now: '2026-10-05T12:00:00+02:00' })
    expect(ratesShortOf(later.log, '2026-10')?.date).toBe('2026-10-01')
    const mid = fleet({
      settings: { ...settingsWith(zl(9000), zl(1000)), budget: { start: '2026-09-15', initial: { shields: zl(9000), hull: zl(1000), goals: {} } } },
      balances: [balance('2026-09-15', MBANK_ACCOUNT_ID, zl(10000))],
      months: [plan('2026-09', zl(3000))],
      goals: [goal()],
      now: '2026-09-20T12:00:00+02:00'
    })
    const short = ratesShortOf(mid.log, '2026-09')!
    expect(short.date).toBe('2026-09-15')
    expect(ratesShortText(short, money)).toContain('w dniu startu budżetu (15.09.2026) nie był pełny fundusz awaryjny')
    expect(ratesShortText({ short: { hull: { amount: zl(500), target: null } }, date: '2026-10-01' }, money)).toBe(
      `Raty celów: ${money(0)} – na początku miesiąca nie był pełny fundusz awaryjny: ${money(zl(500))} – cel jeszcze nieznany (za krótka historia kosztów).`
    )
  })
})

// ------------------------------------------------------------------ D143 (WAR-2 in a running budget)

describe('D143: pole w Synchronizacji i Historii – co ustawiło salda kont na start', () => {
  it('nazwa pola mówi o saldach kont, nie o propozycji – także przy wartości kreatora; wartości po polsku', () => {
    const path = ['settings', 'budget', 'cashStart']
    expect(fieldLabel(path)).toBe('Start budżetu – salda kont na start')
    expect(formatValue('wizard', 80, { path })).toBe('ustawione przez kreator startu')
    expect(formatValue('set', 80, { path })).toBe('ustawione 0 zł')
    expect(formatValue('kept', 80, { path })).toBe('zostawione bez zmian')
  })
})

describe('D143: „Saldo Gotówki na start: 0 zł” – tylko gdy dotyczy, z podglądem skutku', () => {
  const TODAY = '2026-10-20'
  const CASH_START = '2026-10-15'
  // The mBank history imported before the start: two ATM withdrawals as transfers to „Gotówka” (T422), both sides.
  const atm = (date: string, amount: number, to = CASH_ACCOUNT_ID): Transaction =>
    tx(date, -amount, { kind: 'transfer', categoryId: null, counterAccountId: to, bothSides: true, counterparty: 'WYPŁATA W BANKOMACIE' })
  const history = [atm('2026-08-03', zl(500)), atm('2026-09-07', zl(400))]
  const accounts = createDefaultSettings(AT).settings.accounts
  const mbank = balance(CASH_START, MBANK_ACCOUNT_ID, zl(10000))

  it('budżet uruchomiony bez salda Gotówki, z jej historią sprzed startu – propozycja: 900,00 zł z 2 operacji', () => {
    expect(cashStartGaps(accounts, CASH_START, TODAY, history, [mbank])).toEqual([{ accountId: CASH_ACCOUNT_ID, name: 'Gotówka', label: 'Gotówka', kind: 'cash', archived: false, before: zl(900), count: 2 }])
  })

  it('nie dotyczy: Gotówka z saldem otwarcia, bez historii sprzed startu (albo razem 0 zł), bez startu, start po dziś', () => {
    expect(cashStartGaps(accounts, CASH_START, TODAY, history, [mbank, balance(CASH_START, CASH_ACCOUNT_ID, 0)])).toEqual([])
    expect(cashStartGaps(accounts, CASH_START, TODAY, [atm('2026-10-16', zl(500))], [mbank])).toEqual([])
    // The start's own day is not before the start (the engine's start counts it after the split).
    expect(cashStartGaps(accounts, CASH_START, TODAY, [atm(CASH_START, zl(500))], [mbank])).toEqual([])
    const spent = tx('2026-09-10', -zl(900), { accountId: CASH_ACCOUNT_ID, kind: 'expense' })
    expect(cashStartGaps(accounts, CASH_START, TODAY, [...history, spent], [mbank])).toEqual([])
    expect(cashStartGaps(accounts, null, TODAY, history, [mbank])).toEqual([])
    expect(cashStartGaps(accounts, '2026-10-21', TODAY, history, [mbank])).toEqual([])
  })

  it('każde konto bez salda otwarcia z historią sprzed startu (D161) – Gotówka, zarchiwizowane konto bankowe; konto z saldem albo bez historii – nie', () => {
    const OTHER = '01K9W2ACC00000000000000009'
    const list: Account[] = accounts.map((a) => (a.id === CASH_ACCOUNT_ID ? { ...a, archived: true } : a))
    const withOther: Account[] = [...list, { id: OTHER, name: 'Stare konto', kind: 'bank', importFormat: null, archived: true }]
    const out = cashStartGaps(withOther, CASH_START, TODAY, [...history, atm('2026-09-08', zl(300), OTHER)], [mbank])
    // mBank has its opening, Portfel XTB no history: neither of them.
    expect(out).toEqual([
      { accountId: CASH_ACCOUNT_ID, name: 'Gotówka', label: 'Gotówka', kind: 'cash', archived: true, before: zl(900), count: 2 },
      { accountId: OTHER, name: 'Stare konto', label: 'Stare konto', kind: 'bank', archived: true, before: zl(300), count: 1 }
    ])
    expect(cashStartGaps(withOther, CASH_START, TODAY, [atm('2026-09-08', zl(300), OTHER)], [mbank, balance('2026-09-01', OTHER, zl(50))])).toEqual([])
  })

  it('aktywne konto też (D161): dodane po starcie z historią sprzed startu, mBank bez salda (saldo startu jeszcze w drodze – przegra remis, gdy przyjdzie)', () => {
    const NEW = '01K9W2ACC00000000000000010'
    const withNew: Account[] = [...accounts, { id: NEW, name: 'Nowe konto', kind: 'bank', importFormat: null, archived: false }]
    const history2 = [...history, atm('2026-09-08', zl(300), NEW)]
    expect(cashStartGaps(withNew, CASH_START, TODAY, history2, [mbank]).map((g) => g.accountId)).toEqual([CASH_ACCOUNT_ID, NEW])
    expect(cashStartGaps(withNew, CASH_START, TODAY, history2, []).map((g) => g.accountId)).toEqual([MBANK_ACCOUNT_ID, CASH_ACCOUNT_ID, NEW])
  })

  it('nietknięte saldo z propozycji przegrywa z każdym innym saldem otwarcia konta, jakiegokolwiek dnia (saldo startu z kreatora, saldo z marca sprzed startu – B8) – późniejszy stempel ani dzień nie wystarcza', () => {
    const typed = { ...balance(CASH_START, CASH_ACCOUNT_ID, zl(500)), updatedAt: '2026-10-15T10:00:00.000Z' }
    const proposal = { ...balance(CASH_START, CASH_ACCOUNT_ID, 0), id: cashStartOpeningId(CASH_ACCOUNT_ID, CASH_START), updatedAt: '2026-12-23T09:00:00.000Z' }
    for (const list of [[typed, proposal], [proposal, typed]]) {
      expect(openingOf(CASH_ACCOUNT_ID, list)?.amount).toBe(zl(500))
      expect(openingsOf(list, TODAY).get(CASH_ACCOUNT_ID)?.amount).toBe(zl(500))
    }
    // Alone – in force.
    expect(openingOf(CASH_ACCOUNT_ID, [proposal])?.id).toBe(proposal.id)
    // B8: an opening of before the start (a balance confirmed in March) comes after „Ustaw 0 zł” – 5 000 zł counts.
    const march = { ...balance('2026-03-02', CASH_ACCOUNT_ID, zl(5000)), updatedAt: '2026-03-02T10:00:00.000Z' }
    for (const list of [[march, proposal], [proposal, march]]) {
      expect(openingOf(CASH_ACCOUNT_ID, list)?.amount).toBe(zl(5000))
      expect(openingsOf(list, TODAY).get(CASH_ACCOUNT_ID)?.amount).toBe(zl(5000))
    }
    // Corrected since in Ustawienia → Konta (another amount): an opening like any other – the later edit wins the day.
    const corrected = { ...proposal, amount: zl(300), updatedAt: '2026-12-23T10:00:00.000Z' }
    for (const list of [[typed, corrected], [corrected, typed]]) expect(openingOf(CASH_ACCOUNT_ID, list)?.amount).toBe(zl(300))
    // The engine's start: the amount typed, never the 0 zł.
    const s0 = createDefaultSettings(AT).settings
    const settings: Settings = { ...s0, budget: { start: CASH_START, initial: { shields: 0, hull: 0, goals: {} } } }
    const start = computeFleet({ settings, transactions: history, balances: [mbank, proposal, typed], now: '2026-10-20T12:00:00+02:00' }).log.find((e) => e.kind === 'start')!.amount
    expect(start).toBe(zl(10500))
    const withMarch = computeFleet({ settings, transactions: history, balances: [mbank, proposal, march], now: '2026-10-20T12:00:00+02:00' })
    expect(withMarch.accounts.find((a) => a.id === CASH_ACCOUNT_ID)?.opening).toEqual({ date: '2026-03-02', amount: zl(5000) })
  })

  it('podgląd: zarchiwizowane konto bankowe – pieniądze startu bez jego historii, jego saldo teraz → 0 zł – jak silnik po zapisie salda 0 zł', () => {
    const OTHER = '01K9W2ACC00000000000000009'
    const s0 = createDefaultSettings(AT).settings
    const settings: Settings = {
      ...s0,
      accounts: [...s0.accounts, { id: OTHER, name: 'Stare konto', kind: 'bank', importFormat: null, archived: true }],
      budget: { start: CASH_START, initial: { shields: 0, hull: 0, goals: {} } }
    }
    const transactions = [atm('2026-09-08', zl(300), OTHER)]
    const run = (balances: Balance[]) => computeFleet({ settings, transactions, balances, now: '2026-10-20T12:00:00+02:00' })
    const gaps = cashStartGaps(settings.accounts, CASH_START, TODAY, transactions, [mbank])
    expect(gaps).toEqual([{ accountId: OTHER, name: 'Stare konto', label: 'Stare konto', kind: 'bank', archived: true, before: zl(300), count: 1 }])
    const lines = cashStartEffect(run([mbank]), run([mbank, balance(CASH_START, OTHER, 0)]), [OTHER])
    expect(lines.find((l) => l.key === 'start')).toMatchObject({ before: zl(10300), after: zl(10000) })
    expect(lines.find((l) => l.key === `account:${OTHER}`)).toEqual({ key: `account:${OTHER}`, label: 'Stare konto – saldo teraz', before: zl(300), after: 0 })
  })

  it('podgląd skutku: pieniądze startu 10 900 → 10 000 zł, Gotówka 900 → 0 zł, bufor płynności o 900 zł mniej – jak silnik po zapisie salda 0 zł', () => {
    const s0 = createDefaultSettings(AT).settings
    const settings: Settings = { ...s0, budget: { start: CASH_START, initial: { shields: 0, hull: 0, goals: {} } } }
    const months = [monthPlanSchema.parse({ ...base(), month: '2026-10', salary: zl(4000), envelopes: {} })]
    const run = (balances: Balance[]) => computeFleet({ settings, transactions: history, balances, months, now: '2026-10-20T12:00:00+02:00' })
    const before = run([mbank])
    const after = run([mbank, balance(CASH_START, CASH_ACCOUNT_ID, 0)])
    const lines = cashStartEffect(before, after, [CASH_ACCOUNT_ID])
    const at = (label: string) => lines.find((l) => l.label === label)
    expect(at('Pieniądze startu')).toEqual({ key: 'start', label: 'Pieniądze startu', before: zl(10900), after: zl(10000) })
    expect(at('Gotówka – saldo teraz')).toEqual({ key: `account:${CASH_ACCOUNT_ID}`, label: 'Gotówka – saldo teraz', before: zl(900), after: 0 })
    expect(at('Bufor płynności')!.before! - at('Bufor płynności')!.after!).toBe(zl(900))
    // Nothing else of the cash's: an account without a change is not a line.
    expect(lines.some((l) => l.label.startsWith('mBank'))).toBe(false)
  })

  it('podgląd: dwa konta gotówkowe o tej samej nazwie (zarchiwizowane i bieżące) – osobne linie, klucze po id konta', () => {
    const OLD_CASH = '01K9W2ACC00000000000000008'
    const s0 = createDefaultSettings(AT).settings
    const settings: Settings = {
      ...s0,
      accounts: [...s0.accounts, { id: OLD_CASH, name: 'Gotówka', kind: 'cash', importFormat: null, archived: true }],
      budget: { start: CASH_START, initial: { shields: 0, hull: 0, goals: {} } }
    }
    const transactions = [...history, atm('2026-09-09', zl(300), OLD_CASH)]
    const run = (balances: Balance[]) => computeFleet({ settings, transactions, balances, now: '2026-10-20T12:00:00+02:00' })
    const gaps = cashStartGaps(settings.accounts, CASH_START, TODAY, transactions, [mbank])
    expect(gaps.map((g) => g.accountId)).toEqual([CASH_ACCOUNT_ID, OLD_CASH])
    // The archived namesake – named so wherever the proposal speaks of it.
    expect(gaps.map((g) => g.label)).toEqual(['Gotówka', 'Gotówka (zarchiwizowane)'])
    const lines = cashStartEffect(run([mbank]), run([mbank, ...gaps.map((g) => balance(CASH_START, g.accountId, 0))]), gaps.map((g) => g.accountId))
    const keys = lines.map((l) => l.key)
    expect(new Set(keys).size).toBe(keys.length)
    expect(keys).toEqual(expect.arrayContaining([`account:${CASH_ACCOUNT_ID}`, `account:${OLD_CASH}`]))
  })
})
