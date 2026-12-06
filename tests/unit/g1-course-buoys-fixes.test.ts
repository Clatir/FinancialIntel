/**
 * G1 (1.24.1) – E3-1 of the review after 1.24.0 (T622, T623):
 * - T622: the course, the maneuvers and the forecast's first year count a buoy of money in (a bonus, a tax refund) – in
 *   its month, docked by the order (D13), as the Radar's „osłony po” does. Since 1.15.7 (`cb8ee7b`, N3) `courseInputOf`
 *   zeroed every one: `Math.min(rest, -amount)` with no envelope took the whole amount back. Only money out is spent from
 *   a planned envelope (T390).
 * - T623: the buoys' money out and in apart in each month (`BuoyFlow`, as the loans' `LoanFlow`) – an expense never
 *   cancels an income of the same month: the payments first, the month's low point after them, then the money in.
 * The examples are counted by hand in their comments (the reviewer's probe `_proba-E3-course-income-buoy` and the
 * verifier's `_proba-W4-e3` among them).
 */
import { describe, expect, it } from 'vitest'
import { course, courseIncome, courseInputOf, maneuver } from '@shared/calc/course'
import { computeFleet, layersSum } from '@shared/calc/fleet'
import { forecast, forecastInputOf, type ForecastAssumptions } from '@shared/calc/forecast'
import { createDefaultSettings } from '@shared/defaults'
import { balanceSchema, defaultCategoryId, MBANK_ACCOUNT_ID, monthPlanSchema, SCHEMA_VERSION, scheduledSchema, transactionSchema, type Scheduled, type Settings, type Transaction } from '@shared/schema'

const zl = (v: number) => Math.round(v * 100)
const AT = '2026-01-01T00:00:00.000Z'
let seq = 0
const nextId = () => `01K9G1E3000000000000000${String(++seq).padStart(3, '0')}`
const base = () => ({ schemaVersion: SCHEMA_VERSION, id: nextId(), createdAt: AT, updatedAt: AT })
const HOME = defaultCategoryId(2)
const GIFTS = defaultCategoryId(9)
const NOW = '2026-11-04T12:00:00+01:00'
const tx = (date: string, amount: number, over: Partial<Transaction> = {}): Transaction => transactionSchema.parse({ ...base(), date, accountId: MBANK_ACCOUNT_ID, amount, ...over })
const buoy = (over: Partial<Scheduled> & { name: string; date: string }): Scheduled => scheduledSchema.parse({ ...base(), ...over })
const opening = (amount: number) => balanceSchema.parse({ ...base(), date: '2026-11-01', accountId: MBANK_ACCOUNT_ID, kind: 'opening', amount })
const flat: ForecastAssumptions = { wages: 0, inflation: 0, deliveries: 0, oneOff: 0 }

/**
 * The reviewer's probe: start 2026-11-01, 20 000 zł on mBank, the salary 4 000 zł, the assumed costs 3 000 zł, −100 zł of
 * Dom on 2.11, now 4.11 – the engine: 8 000 zł of shields, 8 000 zł of hull. `history` – full months before the start,
 * each −3 000 zł of costs and +5 000 zł of work (2 – the income's median 5 000 zł a month, the costs still the assumed
 * ones). The course „mediana”.
 */
function run(scheduled: Scheduled[], history = 0) {
  const s0 = createDefaultSettings(AT).settings
  const settings: Settings = { ...s0, budget: { ...s0.budget, start: '2026-11-01' }, layers: { ...s0.layers, assumedCosts: zl(3000) } }
  const months = [monthPlanSchema.parse({ ...base(), month: '2026-11', salary: zl(4000), envelopes: {} })]
  const transactions: Transaction[] = [tx('2026-11-02', -zl(100), { categoryId: HOME })]
  for (let i = 14 - history; i < 14; i++) {
    const month = `${2025 + Math.floor((8 + i) / 12)}-${String(((8 + i) % 12) + 1).padStart(2, '0')}`
    transactions.push(tx(`${month}-05`, -zl(3000), { categoryId: HOME }), tx(`${month}-10`, zl(5000), { kind: 'income', categoryId: null }))
  }
  const f = computeFleet({ settings, balances: [opening(zl(20000))], months, transactions, now: NOW })
  expect(layersSum(f)).toBe(f.total)
  const ci = courseInputOf(f, { settings, plans: months, goals: [], scheduled, transactions })!
  const fi = forecastInputOf(f, ci, { scheduled, transactions })
  return { f, ci, fi, c: course({ ...ci, income: courseIncome(f.incomeStats, 'median') }, 'median') }
}

const inMonth = <T extends { month: string }>(months: readonly T[], month: string): T => months.find((m) => m.month === month)!

describe('E3-1 (T622): boja wpływu w kursie – w swoim miesiącu, dokowana (od 1.15.7 zerowana)', () => {
  it('wpływ +5 000 zł w marcu 2027, w tym miesiącu (20.11) i zaległy (2.11, dziś 4.11) – w extras swojego miesiąca; wydatek jak dotąd', () => {
    expect(run([buoy({ name: 'Premia roczna', date: '2027-03-10', amount: zl(5000) })]).ci.extras.get('2027-03')).toEqual({ out: 0, in: zl(5000) })
    expect(run([buoy({ name: 'Premia', date: '2026-11-20', amount: zl(5000) })]).ci.extras.get('2026-11')).toEqual({ out: 0, in: zl(5000) })
    expect(run([buoy({ name: 'Zwrot kaucji', date: '2026-11-02', amount: zl(5000) })]).ci.extras.get('2026-11')).toEqual({ out: 0, in: zl(5000) })
    // The control – worked before too.
    expect(run([buoy({ name: 'Wesele', date: '2027-03-10', amount: -zl(5000) })]).ci.extras.get('2027-03')).toEqual({ out: zl(5000), in: 0 })
  })

  it('kurs: marzec z premią +5 000 zł – 5 000 zł więcej w osłonach i kadłubie, miesiące przed nim bez zmian; manewry też ją liczą', () => {
    const a = run([buoy({ name: 'Premia roczna', date: '2027-03-10', amount: zl(5000) })], 2)
    const b = run([], 2)
    // March without it: the salary 4 000 zł from 13 000 zł of shields (9 000), the costs 3 000 zł from it, 5 000 zł in
    // docked – 3 000 zł to the shields (their target 3 × 4 000), 2 000 zł to the hull (9 000 → 11 000) –, 1 000 zł of the
    // salary back to the shields: 13 000 / 11 000 zł. With it 10 000 zł docked: the hull 9 000 → 16 000 zł (its target
    // 6 × 3 000 = 18 000).
    expect([inMonth(b.c.months, '2027-03').shields, inMonth(b.c.months, '2027-03').hull]).toEqual([zl(13000), zl(11000)])
    expect(inMonth(a.c.months, '2027-03')).toMatchObject({ extras: zl(5000), low: inMonth(b.c.months, '2027-03').low, shields: zl(13000), hull: zl(16000) })
    expect(a.c.months.slice(0, 3)).toEqual(b.c.months.slice(0, 3))
    // The maneuvers' simulator (F35) changes the same input: the bonus is in its course too.
    const m = course(maneuver({ ...a.ci, income: courseIncome(a.f.incomeStats, 'median') }, { noXtbMonths: 2 }), 'median')
    expect(inMonth(m.months, '2027-03').extras).toBe(zl(5000))
  })

  it('resztka miesiąca: wpływ tego miesiąca dokowany – zasięg po resztce 7,0 zamiast 5,33; „teraz” (Mostek) i najniższy punkt resztki bez niego', () => {
    const a = run([buoy({ name: 'Premia', date: '2026-11-20', amount: zl(5000) })], 2)
    const b = run([], 2)
    // 8 000 + 8 000 zł now, the costs 3 000 zł: 5,33 months. The 5 000 zł docked by this month's targets (the salary
    // 4 000 zł): the shields 8 000 → 12 000, the hull 8 000 → 9 000 – (12 000 + 9 000) ÷ 3 000 = 7,0.
    expect(b.c.rangeRest).toBeCloseTo(16 / 3)
    expect(a.c.rangeRest).toBeCloseTo(7)
    expect([a.c.rangeNow, a.c.restLow]).toEqual([b.c.rangeNow, b.c.restLow])
    expect(a.c.months[0]!.shields + a.c.months[0]!.hull).toBe(b.c.months[0]!.shields + b.c.months[0]!.hull + zl(5000))
  })

  it('prognoza: rok 1 = kurs z premią; premia roczna (krótka historia) w każdym roku – siła floty +5 000 zł na rok', () => {
    const bonus = [buoy({ name: 'Premia roczna', date: '2027-03-10', amount: zl(5000), yearly: true })]
    const a = run(bonus, 2)
    const b = run([], 2)
    expect(a.f.costs.source).toBe('assumed')
    // Year 1 is the course „bez wypłat z XTB” – the bonus in its March.
    const f = forecast(a.fi, 'base', flat, 5)
    expect(f.months.slice(0, 12)).toEqual(course({ ...a.ci, income: courseIncome(a.f.incomeStats, 'noXtb') }, 'noXtb').months)
    expect(inMonth(f.months, '2027-03').extras).toBe(zl(5000))
    // Before: [0, 5 000, 10 000, 15 000, 20 000] zł – year 1 without it, the later years with it.
    const nets = (x: ReturnType<typeof run>) => forecast(x.fi, 'base', flat, 5).years.map((y) => y.net)
    expect(nets(a).map((v, i) => v - nets(b)[i]!)).toEqual([1, 2, 3, 4, 5].map((n) => n * zl(5000)))
  })
})

describe('T623: boje wychodzące i przychodzące osobno – wydatek i wpływ jednego miesiąca się nie znoszą (jak pożyczki)', () => {
  it('wejście kursu: +5 000 zł i −2 000 zł w marcu – osobno (dotąd −2 000 zł, po samej poprawce linii +3 000 zł)', () => {
    const { ci } = run([buoy({ name: 'Zwrot PIT-37', date: '2027-03-10', amount: zl(5000) }), buoy({ name: 'Wesele', date: '2027-03-20', amount: -zl(2000) })])
    expect(ci.extras.get('2027-03')).toEqual({ out: zl(2000), in: zl(5000) })
  })

  it('kurs: wesele −6 000 zł 5 marca i premia +6 000 zł 25 marca – najniższy punkt po wydatku (3 000 zł, poniżej minimum), koniec marca jak bez obu', () => {
    const a = run([buoy({ name: 'Wesele', date: '2027-03-05', amount: -zl(6000) }), buoy({ name: 'Premia', date: '2027-03-25', amount: zl(6000) })], 2)
    const b = run([], 2)
    // March: the salary 4 000 zł from 13 000 zł of shields (9 000), the costs 3 000 zł from it, the wedding out of the
    // shields – 3 000 zł at the low point, under the minimum (one salary); then 5 000 + 6 000 zł docked (the shields
    // 3 000 → 12 000, the hull 9 000 → 11 000) and 1 000 zł of the salary back: 13 000 / 11 000 zł – as without both.
    // Netted (0) the low point would stay at 9 000 zł.
    expect(inMonth(b.c.months, '2027-03').low).toBe(zl(9000))
    expect(inMonth(a.c.months, '2027-03')).toMatchObject({ low: zl(3000), belowMin: true, extras: 0, short: 0, shields: zl(13000), hull: zl(11000) })
    expect(a.c.belowMin).toEqual(['2027-03'])
    expect(a.c.months.filter((m) => m.month !== '2027-03')).toEqual(b.c.months.filter((m) => m.month !== '2027-03'))
  })

  it('resztka miesiąca: naprawa −3 000 zł 10.11 i zwrot +3 000 zł 25.11 – najniższy punkt resztki po wydatku, dalej jak bez obu', () => {
    const a = run([buoy({ name: 'Naprawa auta', date: '2026-11-10', amount: -zl(3000) }), buoy({ name: 'Zwrot PIT-37', date: '2026-11-25', amount: zl(3000) })], 2)
    const b = run([], 2)
    // 8 000 zł of shields now: the repair out of them – 5 000 zł at the rest's low point; the refund docked back (the
    // shields' target 12 000).
    expect(a.ci.extras.get('2026-11')).toEqual({ out: zl(3000), in: zl(3000) })
    expect([a.c.restLow, b.c.restLow]).toEqual([zl(5000), zl(8000)])
    expect(a.c.rangeRest).toBeCloseTo(b.c.rangeRest!)
    expect(a.c.months).toEqual(b.c.months)
  })

  it('prognoza: roczny wydatek i wpływ w jednym miesiącu – osobno także od roku 2 (`later`), najniższy punkt każdego marca po wydatku', () => {
    const both = [buoy({ name: 'Ubezpieczenie', date: '2027-03-05', amount: -zl(3000), yearly: true }), buoy({ name: 'Premia roczna', date: '2027-03-25', amount: zl(3000), yearly: true })]
    const a = run(both, 2)
    const b = run([], 2)
    expect(a.fi.later.get('2028-03')).toEqual({ out: zl(3000), in: zl(3000) })
    const fa = forecast(a.fi, 'base', flat, 3)
    const fb = forecast(b.fi, 'base', flat, 3)
    // Every March: 3 000 zł lower at the low point, the same at its end – the money in refills the shields first (in years
    // 2 and 3 they are over their target: it stays in them).
    for (const month of ['2027-03', '2028-03', '2029-03']) {
      const x = inMonth(fa.months, month)
      const y = inMonth(fb.months, month)
      expect([x.low, x.shields, x.hull]).toEqual([y.low - zl(3000), y.shields, y.hull])
    }
    expect(fa.years.map((y) => y.net)).toEqual(fb.years.map((y) => y.net))
  })

  it('koperta planowa (N3, T390): wpływ z boi nie idzie do koperty i jej reszty nie zmienia – wydatek tej kategorii bierze resztę', () => {
    // November: Prezenty 500 zł unspent, Dom took the whole salary (the month's energy 0). +200 zł (Prezenty, 20.11) and
    // −800 zł (Prezenty, 25.11): 500 zł of the expense from the envelope's rest, 300 zł out of the shields, 200 zł in.
    const s0 = createDefaultSettings(AT).settings
    const settings: Settings = { ...s0, budget: { ...s0.budget, start: '2026-11-01' }, layers: { ...s0.layers, assumedCosts: zl(3000) } }
    const months = [monthPlanSchema.parse({ ...base(), month: '2026-11', salary: zl(4000), envelopes: { [GIFTS]: zl(500) } })]
    const transactions = [tx('2026-11-02', -zl(4000), { categoryId: HOME })]
    const f = computeFleet({ settings, balances: [opening(zl(20000))], months, transactions, now: NOW })
    expect(f.energy).toBe(0)
    const scheduled = [buoy({ name: 'Zwrot za prezent', date: '2026-11-20', amount: zl(200), categoryId: GIFTS }), buoy({ name: 'Prezent', date: '2026-11-25', amount: -zl(800), categoryId: GIFTS })]
    const ci = courseInputOf(f, { settings, plans: months, goals: [], scheduled, transactions })!
    expect(ci.energy).toEqual({ left: 0, needs: zl(500) })
    expect(ci.extras.get('2026-11')).toEqual({ out: zl(300), in: zl(200) })
  })
})
