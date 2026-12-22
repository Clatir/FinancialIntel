/**
 * Przegląd R1 i R2 grupy 2 (przegląd poprawności 22.12.2026 – PLN-1, WAR-1/KRE-2):
 * 1. a loan given's repayment written ahead is no item of the Radar (PLN-1), yet it comes back to the shields on its day
 *    (the engine's, T70) – „osłony po” see it as they saw the installment before; for a taken loan PLN-1 changes nothing
 *    in the line (written ahead or not, the same line); R2: the money lent written ahead leaves the line on its day;
 * 2. a loan of a later day is no debt nor receivable yet (D72 – as the range of a month's end, `cushionTrend`, and the net
 *    worth count it): the engine on a day before it – one closed later too (WAR-1 counts a loan closed from its day);
 *    R2: a loan counts from its record's day or its first own operation, the earlier (`LoanState.counts`) – the engine,
 *    the course, the forecast, the payoff plan, the range of a month's end and the net worth alike.
 */
import { describe, expect, it } from 'vitest'
import { course, courseInputOf, loanFlowsOf } from '@shared/calc/course'
import { cushionMonths, cushionTrend } from '@shared/calc/cushion'
import { warsawEndOf } from '@shared/calc/dates'
import { averageCosts, computeFleet, rangeMonths, type FleetInput } from '@shared/calc/fleet'
import { forecastInputOf } from '@shared/calc/forecast'
import { loanStates } from '@shared/calc/loans'
import { netAdjustments } from '@shared/calc/netWorth'
import { payoffDebtsOf } from '@shared/calc/payoff'
import { costsByMonth } from '@shared/calc/plan'
import { radar, type RadarItem } from '@shared/calc/radar'
import { createDefaultSettings } from '@shared/defaults'
import { balanceSchema, containerSchema, defaultCategoryId, loanSchema, MBANK_ACCOUNT_ID, monthPlanSchema, SCHEMA_VERSION, transactionSchema, type Loan, type Settings, type Transaction } from '@shared/schema'

const zl = (v: number) => Math.round(v * 100)
const AT = '2026-01-01T00:00:00.000Z'
let seq = 0
const nextId = () => `01KG2R1000000000000000${String(++seq).padStart(4, '0')}`
const base = () => ({ schemaVersion: SCHEMA_VERSION, id: nextId(), createdAt: AT, updatedAt: AT })
const money = (g: number) => `${(g / 100).toFixed(2)} zł`
const TODAY = '2026-12-22'

describe('1: spłata pożyczki udzielonej wpisana z wyprzedzeniem w linii osłon Radaru', () => {
  const loanOf = (direction: 'given' | 'taken'): Loan =>
    loanSchema.parse({
      ...base(),
      name: direction === 'given' ? 'Dla Jana' : 'Kredyt',
      direction,
      counterparty: 'Jan',
      amount: zl(1000),
      date: '2026-11-10',
      accountId: MBANK_ACCOUNT_ID,
      schedule: [
        { id: nextId(), date: '2027-01-10', amount: zl(500) },
        { id: nextId(), date: '2027-02-10', amount: zl(500) }
      ]
    })
  const op = (l: Loan, date: string, amount: number): Transaction => transactionSchema.parse({ ...base(), date, accountId: MBANK_ACCOUNT_ID, kind: 'loan', amount, loanId: l.id })
  // The salary of 1 000 zł from the shields on each 1st – the line's other events.
  const plans = [monthPlanSchema.parse({ ...base(), month: '2027-01', salary: zl(1000), envelopes: {} })]
  const layers = { shields: zl(10000), hull: 0, goals: [], targets: { shields: null, hull: null } }
  const lineOf = (l: Loan, txs: Transaction[]): RadarItem[] => radar({ today: TODAY, plans, containers: [], tanks: [], loans: loanStates([l], txs, [], TODAY), money, layers })
  const after = (items: RadarItem[], kind: RadarItem['kind'], date: string) => items.find((i) => i.kind === kind && i.date === date)?.shieldsAfter

  it('„Dla Jana”: spłata 10.01 wpisana z góry (+500 zł) – osłony po od 10.01 jak przy racie z harmonogramu, raz', () => {
    const jan = loanOf('given')
    const items = lineOf(jan, [op(jan, '2026-11-10', -zl(1000)), op(jan, '2027-01-10', zl(500))])
    // No item of the repayment written ahead (PLN-1); February's still one.
    expect(items.filter((i) => i.ref === jan.id).map((i) => i.date)).toEqual(['2027-02-10'])
    // 01.01: 10 000 − 1 000; 10.01: + 500 (written ahead); 01.02: − 1 000; 10.02: + 500; 01.03: − 1 000.
    expect(after(items, 'salary', '2027-01-01')).toBe(zl(9000))
    expect(after(items, 'salary', '2027-02-01')).toBe(zl(8500))
    expect(after(items, 'repayment', '2027-02-10')).toBe(zl(9000))
    expect(after(items, 'salary', '2027-03-01')).toBe(zl(8000))
    // The same line as with the repayment only scheduled (an item on 10.01): the money comes back on its day either way.
    const scheduled = lineOf(jan, [op(jan, '2026-11-10', -zl(1000))])
    for (const date of ['2027-01-01', '2027-02-01', '2027-03-01']) expect(after(items, 'salary', date), date).toBe(after(scheduled, 'salary', date))
  })

  it('wpisana z góry na inny dzień niż rata (05.01 za ratę 10.01) – osłony rosną w dniu operacji', () => {
    const jan = loanOf('given')
    const items = lineOf(jan, [op(jan, '2026-11-10', -zl(1000)), op(jan, '2027-01-05', zl(500))])
    expect(items.filter((i) => i.ref === jan.id).map((i) => i.date)).toEqual(['2027-02-10'])
    expect(after(items, 'salary', '2027-02-01')).toBe(zl(8500))
  })

  it('pożyczka wzięta: zmiana PLN-1 nie zmienia jej linii osłon – rata wpisana z góry albo nie, linia ta sama', () => {
    const loan = loanOf('taken')
    const written = lineOf(loan, [op(loan, '2026-11-10', zl(1000)), op(loan, '2027-01-10', -zl(500))])
    const plain = lineOf(loan, [op(loan, '2026-11-10', zl(1000))])
    const salaries = (items: RadarItem[]) => items.filter((i) => i.kind === 'salary').map((i) => [i.date, i.shieldsAfter])
    expect(salaries(written)).toHaveLength(3)
    expect(salaries(written)).toEqual(salaries(plain))
  })

  it('R2 – „Dla Ani”: pożyczenie wpisane z góry (−1 000 zł 05.01) schodzi z linii osłon w swoim dniu, spłaty (+500 05.02, 05.03) wracają', () => {
    const ania = loanSchema.parse({ ...base(), name: 'Dla Ani', direction: 'given', counterparty: 'Ania', amount: zl(1000), date: '2027-01-05', accountId: MBANK_ACCOUNT_ID, schedule: [] })
    const line = (txs: Transaction[], l: Loan = ania) => radar({ today: TODAY, plans, containers: [], tanks: [], loans: loanStates([l], txs, [], TODAY), money, layers, days: 120 })
    const salaries = (items: RadarItem[]) => items.filter((i) => i.kind === 'salary').map((i) => [i.date, i.shieldsAfter])
    // 01.01: −1 000 (salary) → 9 000; 05.01: lent −1 000; 01.02: −1 000 → 7 000; 05.02: +500; 01.03: → 6 500; 05.03: +500;
    // 01.04: → 6 000 – the money lent and back cancel out, as in the engine.
    const written = line([op(ania, '2027-01-05', -zl(1000)), op(ania, '2027-02-05', zl(500)), op(ania, '2027-03-05', zl(500))])
    expect(salaries(written)).toEqual([
      ['2027-01-01', zl(9000)],
      ['2027-02-01', zl(7000)],
      ['2027-03-01', zl(6500)],
      ['2027-04-01', zl(6000)]
    ])
    // With its repayments scheduled (items) instead: the money lent written ahead leaves the line too.
    const scheduled = loanSchema.parse({ ...ania, schedule: [{ id: nextId(), date: '2027-02-05', amount: zl(500) }, { id: nextId(), date: '2027-03-05', amount: zl(500) }] })
    expect(salaries(line([op(scheduled, '2027-01-05', -zl(1000))], scheduled))).toEqual(salaries(written))
  })
})

describe('2: pożyczka z późniejszym dniem nie jest jeszcze długiem ani należnością – silnik na dzień sprzed niej (D72)', () => {
  const FOOD = defaultCategoryId(1)
  const s0 = createDefaultSettings(AT).settings
  const settings: Settings = { ...s0, budget: { ...s0.budget, start: '2026-01-01' }, layers: { ...s0.layers, assumedCosts: zl(3000) } }
  const tx = (date: string, amount: number, over: Partial<Transaction> = {}): Transaction => transactionSchema.parse({ ...base(), date, accountId: MBANK_ACCOUNT_ID, amount, ...over })
  // Taken on 01.09.2026 (6 000 zł), repaid on 10.11, closed on 15.11; lent 2 000 zł on 01.09 to Jan, still open. Today 22.12.
  const taken = loanSchema.parse({ ...base(), name: 'Kredyt', direction: 'taken', amount: zl(6000), date: '2026-09-01', schedule: [], closedAt: '2026-11-15T10:00:00.000Z' })
  const lent = loanSchema.parse({ ...base(), name: 'Dla Jana', direction: 'given', counterparty: 'Jan', amount: zl(2000), date: '2026-09-01', schedule: [], closedAt: null })
  const months = ['2026-01', '2026-02', '2026-03', '2026-04', '2026-05', '2026-06', '2026-07', '2026-08', '2026-09', '2026-10', '2026-11']
  const input: FleetInput = {
    settings,
    balances: [balanceSchema.parse({ ...base(), date: '2026-01-01', accountId: MBANK_ACCOUNT_ID, kind: 'opening', amount: zl(20000) })],
    months: [monthPlanSchema.parse({ ...base(), month: '2026-01', salary: zl(3000), envelopes: {} })],
    loans: [taken, lent],
    transactions: [
      ...months.flatMap((m) => [tx(`${m}-10`, zl(4000), { kind: 'income', categoryId: null }), tx(`${m}-12`, -zl(3000), { categoryId: FOOD })]),
      tx('2026-09-01', zl(6000), { kind: 'loan', loanId: taken.id, categoryId: null }),
      tx('2026-09-01', -zl(2000), { kind: 'loan', loanId: lent.id, categoryId: null }),
      tx('2026-11-10', -zl(6000), { kind: 'loan', loanId: taken.id, categoryId: null })
    ],
    now: `${TODAY}T12:00:00+01:00`
  }
  const at = (date: string) => computeFleet({ ...input, now: warsawEndOf(date).toISOString() })

  it('30.06 (przed wzięciem obu): dług 0, bez należności z pożyczki – zasięg jak ścieżka logu', () => {
    const f = at('2026-06-30')
    expect(f.debt).toBe(0)
    expect(f.receivables.loans).toEqual({})
    expect(f.range).toBeCloseTo(rangeMonths(f.shields.amount, f.hull.amount, f.costs.average, 0)!, 10)
  })

  it('30.09 (obie otwarte): dług 6 000 zł, należność 2 000 zł; dziś (wzięta zamknięta): dług 0, należność zostaje', () => {
    const sep = at('2026-09-30')
    expect(sep.debt).toBe(zl(6000))
    expect(sep.receivables.loans).toEqual({ [lent.id]: zl(2000) })
    const now = computeFleet(input)
    expect(now.debt).toBe(0)
    expect(now.receivables.loans).toEqual({ [lent.id]: zl(2000) })
  })

  it('kurs: rata pożyczki z późniejszym dniem nie zmniejsza długu innej pożyczki (raty tych samych pożyczek co dług)', () => {
    // Today: a loan taken on 01.12 (2 400 zł, 1 200 zł on 15.01 and 15.02) and one written for 01.02.2027 (3 000 zł,
    // 1 000 zł on 01.03, 01.04, 01.05) – the course's debt is the first one's, its installments the first one's only.
    const now = loanSchema.parse({ ...base(), name: 'Teraz', direction: 'taken', amount: zl(2400), date: '2026-12-01', schedule: [{ id: nextId(), date: '2027-01-15', amount: zl(1200) }, { id: nextId(), date: '2027-02-15', amount: zl(1200) }] })
    const later = loanSchema.parse({ ...base(), name: 'Później', direction: 'taken', amount: zl(3000), date: '2027-02-01', schedule: ['2027-03-01', '2027-04-01', '2027-05-01'].map((date) => ({ id: nextId(), date, amount: zl(1000) })) })
    const transactions = [...input.transactions, tx('2026-12-01', zl(2400), { kind: 'loan', loanId: now.id, categoryId: null })]
    const f = computeFleet({ ...input, loans: [now, later], transactions })
    expect(f.debt).toBe(zl(2400))
    const c = courseInputOf(f, { settings, plans: input.months ?? [], goals: [], scheduled: [], transactions })!
    expect(c.debt).toBe(zl(2400))
    expect(c.installments).toEqual([
      { month: '2027-01', amount: zl(1200) },
      { month: '2027-02', amount: zl(1200) }
    ])
    // March: the first loan is paid off – no debt; „Później”'s installments never take a debt they are not in.
    const march = course(c, 'noXtb').months.find((m) => m.month === '2027-03')!
    expect(march.range).toBeCloseTo(rangeMonths(march.shields, march.hull, c.costs, 0)!, 10)
  })
})

describe('3 (R2): pożyczka liczy się od dnia rekordu albo od pierwszej własnej operacji – co wcześniej (`LoanState.counts`)', () => {
  const FOOD = defaultCategoryId(1)
  const s0 = createDefaultSettings(AT).settings
  const settings: Settings = { ...s0, budget: { ...s0.budget, start: '2026-01-01' }, layers: { ...s0.layers, assumedCosts: zl(5000) } }
  const tx = (date: string, amount: number, over: Partial<Transaction> = {}): Transaction => transactionSchema.parse({ ...base(), date, accountId: MBANK_ACCOUNT_ID, amount, ...over })
  const months = ['2026-01', '2026-02', '2026-03', '2026-04', '2026-05', '2026-06', '2026-07', '2026-08', '2026-09', '2026-10', '2026-11']
  const history = months.flatMap((m) => [tx(`${m}-10`, zl(6000), { kind: 'income', categoryId: null }), tx(`${m}-12`, -zl(5000), { categoryId: FOOD })])
  const inputOf = (loans: Loan[], transactions: Transaction[], now: string): FleetInput => ({
    settings,
    balances: [balanceSchema.parse({ ...base(), date: '2026-01-01', accountId: MBANK_ACCOUNT_ID, kind: 'opening', amount: zl(10000) })],
    months: [monthPlanSchema.parse({ ...base(), month: '2026-01', salary: zl(5000), envelopes: {} })],
    loans,
    transactions: [...history, ...transactions],
    now
  })

  // Today 29.12.2026. „Kredyt” 6 000 zł written for 02.01.2027 – the bank paid it out on 28.12 already (imported, linked);
  // „Dla Ewy” 1 500 zł written for 03.01 – lent on 27.12. „Później” (3 000 zł, 10.01.2027) and „Dla Jana” (2 000 zł,
  // 10.01.2027) – no money yet.
  const schedule = (dates: string[], amount: number) => dates.map((date) => ({ id: nextId(), date, amount }))
  const kredyt = loanSchema.parse({ ...base(), name: 'Kredyt', direction: 'taken', amount: zl(6000), date: '2027-01-02', schedule: schedule(['2027-02-05', '2027-03-05', '2027-04-05'], zl(2000)) })
  const ewa = loanSchema.parse({ ...base(), name: 'Dla Ewy', direction: 'given', counterparty: 'Ewa', amount: zl(1500), date: '2027-01-03', schedule: [] })
  const later = loanSchema.parse({ ...base(), name: 'Później', direction: 'taken', amount: zl(3000), date: '2027-01-10', schedule: schedule(['2027-02-10', '2027-03-10', '2027-04-10'], zl(1000)) })
  const jan = loanSchema.parse({ ...base(), name: 'Dla Jana', direction: 'given', counterparty: 'Jan', amount: zl(2000), date: '2027-01-10', schedule: schedule(['2027-02-10', '2027-03-10'], zl(1000)) })
  const money = [tx('2026-12-28', zl(6000), { kind: 'loan', loanId: kredyt.id, categoryId: null }), tx('2026-12-27', -zl(1500), { kind: 'loan', loanId: ewa.id, categoryId: null })]
  const fleet = computeFleet(inputOf([kredyt, ewa, later, jan], money, '2026-12-29T12:00:00+01:00'))
  const state = (l: Loan) => fleet.loans.find((s) => s.loan.id === l.id)!

  it('silnik: dług „Kredytu” od wypłaty 28.12 (zasięg z nim), należność „Dla Ewy” od pożyczenia 27.12; bez pieniędzy – nic', () => {
    expect([state(kredyt).counts, state(kredyt).first, state(ewa).counts, state(later).counts, state(jan).counts]).toEqual([true, '2026-12-28', true, false, false])
    expect(fleet.debt).toBe(zl(6000))
    expect(fleet.receivables.loans).toEqual({ [ewa.id]: zl(1500) })
    expect(fleet.range).toBeCloseTo(rangeMonths(fleet.shields.amount, fleet.hull.amount, fleet.costs.average, zl(6000))!, 10)
  })

  it('kurs, prognoza i plan spłaty: te same pożyczki co silnik', () => {
    const c = courseInputOf(fleet, { settings, plans: [], goals: [], scheduled: [], transactions: [...history, ...money] })!
    expect(c.debt).toBe(zl(6000))
    expect(c.installments).toEqual(['2027-02', '2027-03', '2027-04'].map((month) => ({ month, amount: zl(2000) })))
    // „Później” and „Dla Jana” move no money in the course (no debt, no receivable of theirs either).
    expect(loanFlowsOf(fleet).get('2027-02')).toEqual({ out: zl(2000), cargo: 0, back: 0 })
    const f = forecastInputOf(fleet, c, { scheduled: [], transactions: [...history, ...money] })
    expect(f.given).toEqual({ open: zl(1500), repayments: [] })
    expect(payoffDebtsOf(fleet.loans).map((d) => d.id)).toEqual([kredyt.id])
  })

  it('zasięg na koniec miesiąca i majątek netto: dług od wypłaty sprzed dnia rekordu (jak pożyczka zapisana na dzień wypłaty)', () => {
    // „Kredyt listopadowy” written for 02.12.2026, paid out on 28.11 – the end of November holds its 6 000 zł of debt.
    const nov = (date: string) => loanSchema.parse({ ...base(), id: '01KG2R1N0V000000000000000A', name: 'Kredyt listopadowy', direction: 'taken', amount: zl(6000), date, schedule: [] })
    const paid = [tx('2026-11-28', zl(6000), { kind: 'loan', loanId: '01KG2R1N0V000000000000000A', categoryId: null })]
    const pointOf = (l: Loan) => {
      const f = computeFleet(inputOf([l], paid, `${TODAY}T12:00:00+01:00`))
      const transactions = [...history, ...paid]
      const p = cushionTrend({ fleet: f, transactions, loans: [l], containers: [], assumedCosts: settings.layers.assumedCosts, months: cushionMonths(f.month) }).find((x) => x.month === '2026-11')!
      return { p, average: averageCosts(f.historyMonths, costsByMonth(transactions), settings.layers.assumedCosts, '2026-11').average }
    }
    const recorded = pointOf(nov('2026-12-02'))
    expect(recorded.p.range).toBeCloseTo(rangeMonths(recorded.p.shields, recorded.p.hull, recorded.average, zl(6000))!, 10)
    expect(recorded.p.range).toBeCloseTo(pointOf(nov('2026-11-28')).p.range!, 10)
    const net = (l: Loan) => netAdjustments(['2026-11-27', '2026-11-30'], { loans: [l], transactions: [...history, ...paid], containers: [], household: { owed: 0, deposit: 0, byTx: new Map() }, today: TODAY })
    expect(net(nov('2026-12-02'))).toEqual([0, -zl(6000)])
  })
})

describe('4 (R3): koszty przyjęte – rata kontenera pożyczki, która jeszcze się nie liczy, nie schodzi z kosztów miesięcy', () => {
  const s0 = createDefaultSettings(AT).settings
  // Under 3 months of history: the months spend the assumed costs (5 000 zł).
  const settings: Settings = { ...s0, budget: { ...s0.budget, start: '2026-11-01' }, layers: { ...s0.layers, assumedCosts: zl(5000) } }
  const tx = (date: string, amount: number, over: Partial<Transaction> = {}): Transaction => transactionSchema.parse({ ...base(), date, accountId: MBANK_ACCOUNT_ID, amount, ...over })
  const schedule = (dates: string[]) => dates.map((date) => ({ id: nextId(), date, amount: zl(1000) }))
  // „Później”: 3 000 zł written for 10.01.2027, 3 × 1 000 zł in February–April, its container „Rata: Później” in the hold.
  const later = loanSchema.parse({ ...base(), name: 'Później', direction: 'taken', amount: zl(3000), date: '2027-01-10', schedule: schedule(['2027-02-10', '2027-03-10', '2027-04-10']) })
  const rataOf = (l: Loan, from: string, until: string) => containerSchema.parse({ ...base(), name: `Rata: ${l.name}`, type: 'installment', amount: zl(1000), dueMonth: from, dueDay: 10, from, until, loanId: l.id, accountId: MBANK_ACCOUNT_ID })
  const history = [tx('2026-11-10', zl(6000), { kind: 'income', categoryId: null }), tx('2026-11-12', -zl(4000), { categoryId: defaultCategoryId(1) })]
  const courseOf = (loans: Loan[], containers: ReturnType<typeof rataOf>[], transactions: Transaction[]) => {
    const fleet = computeFleet({
      settings,
      balances: [balanceSchema.parse({ ...base(), date: '2026-11-01', accountId: MBANK_ACCOUNT_ID, kind: 'opening', amount: zl(20000) })],
      months: [monthPlanSchema.parse({ ...base(), month: '2026-11', salary: zl(5000), envelopes: {} })],
      loans,
      containers,
      transactions: [...history, ...transactions],
      now: '2026-12-29T12:00:00+01:00'
    })
    expect(fleet.costs.source).toBe('assumed')
    return courseInputOf(fleet, { settings, plans: [], goals: [], scheduled: [], transactions: [...history, ...transactions], containers })!
  }

  it('„Później” z datą 10.01.2027: bez części rat w kosztach i bez rat – miesiące II–IV wydają 5 000 zł, jak bez tej pożyczki', () => {
    const withLater = courseOf([later], [rataOf(later, '2027-02', '2027-04')], [])
    expect(withLater.loanCosts ?? 0).toBe(0)
    expect(withLater.loanFlows?.get('2027-02')).toBeUndefined()
    const without = courseOf([], [], [])
    expect(course(withLater, 'noXtb').months).toEqual(course(without, 'noXtb').months)
  })

  it('kontrola: pożyczka, która się liczy (pieniądze 01.12), zdejmuje swoją ratę z kosztów i płaci ją w swoim miesiącu', () => {
    const now = loanSchema.parse({ ...base(), name: 'Teraz', direction: 'taken', amount: zl(3000), date: '2026-12-01', schedule: schedule(['2027-02-10', '2027-03-10', '2027-04-10']) })
    const c = courseOf([now], [rataOf(now, '2027-02', '2027-04')], [tx('2026-12-01', zl(3000), { kind: 'loan', loanId: now.id, categoryId: null })])
    expect(c.loanCosts).toBe(zl(1000))
    expect(c.loanFlows?.get('2027-02')).toEqual({ out: 0, cargo: zl(1000), back: 0 })
  })
})
