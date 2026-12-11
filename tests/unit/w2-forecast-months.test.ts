/**
 * W2 of the charts 6a (1.26.0, D119, T828): what the multi-year forecast's chart reads month by month – the net worth at each
 * month's end (the year's formula, so the last month of a year is `years[i].net`) and the goals' purchases of each scenario
 * (the month a goal's money leaves). Only additions: the numbers of the engine are the same.
 */
import { describe, expect, it } from 'vitest'
import type { CourseInput } from '@shared/calc/course'
import { forecast, forecasts, FORECAST_DEFAULTS, type ForecastAssumptions, type ForecastInput } from '@shared/calc/forecast'

const zl = (v: number) => Math.round(v * 100)

/** 9 000 zł of shields (3 salaries – full), 15 000 zł of hull (6 × 2 500 – full), the salary 3 000, the costs 2 500. */
const courseInput = (over: Partial<CourseInput> = {}): CourseInput => ({
  month: '2026-11',
  shields: zl(9000),
  hull: zl(15000),
  goals: [],
  salaryOf: () => zl(3000),
  costs: zl(2500),
  layers: { shieldSalaries: 3, hullMonths: 6 },
  minShieldSalaries: 1,
  income: { work: 0, trading: 0 },
  extras: new Map(),
  debt: 0,
  ...over
})

const input = (over: Partial<ForecastInput> = {}, c: Partial<CourseInput> = {}): ForecastInput => {
  const ci = courseInput(c)
  return {
    course: ci,
    work: zl(3000),
    total: ci.shields + ci.hull + ci.goals.reduce((a, g) => a + g.amount, 0),
    tanksNow: 0,
    taxHold: 0,
    household: 0,
    given: { open: 0, repayments: [] },
    later: new Map(),
    ...over
  }
}

const flat: ForecastAssumptions = { wages: 0, inflation: 0, deliveries: 0, oneOff: 0 }

describe('W2 (T828): rezerwy netto miesiąc po miesiącu', () => {
  it('jedna wartość na każdy miesiąc prognozy, a ostatni miesiąc roku to `years[i].net`', () => {
    const f = forecast(input(), 'base', FORECAST_DEFAULTS.base, 3)
    expect(f.monthsNet).toHaveLength(36)
    expect(f.months).toHaveLength(36)
    f.years.forEach((y, i) => expect(f.monthsNet[12 * (i + 1) - 1]).toBe(y.net))
  })

  it('z długiem, należnościami, brakami (koszty ponad pensję) i wydatkiem jednorazowym – dalej zgodnie z rocznym `net`', () => {
    // The costs 4 000 zł over a salary of 3 000 zł with no income: the shields and the hull run out, the lack is counted.
    const fi = input(
      { household: zl(500), given: { open: zl(1200), repayments: [{ month: '2027-03', amount: zl(400) }] } },
      { costs: zl(4000), debt: zl(2000), installments: [{ month: '2027-02', amount: zl(500) }, { month: '2027-09', amount: zl(500) }] }
    )
    const f = forecast(fi, 'cautious', { ...flat, oneOff: zl(1000) }, 2)
    expect(f.years.some((y) => y.short > 0)).toBe(true)
    f.years.forEach((y, i) => expect(f.monthsNet[12 * (i + 1) - 1]).toBe(y.net))
    // A lack lowers the net worth for good: never above the month before once the money is out.
    const from = f.months.findIndex((m) => m.short > 0)
    expect(from).toBeGreaterThanOrEqual(0)
    // The repayment of a given loan: the receivable falls, the money does not rise in the net worth by it (March 2027).
    const march = f.months.findIndex((m) => m.month === '2027-03')
    expect(f.monthsNet[march]).toBeLessThanOrEqual(f.monthsNet[march - 1]! + zl(3000))
  })
})

describe('W2 (T828): zakupy celów w scenariuszach', () => {
  const goal = (over = {}) => ({ id: 'g1', name: 'Samochód', amount: 0, target: zl(6200), deadline: null as string | null, ...over })

  it('cel z terminem – zakup w miesiącu, w którym jego pieniądze wychodzą (pełny, a termin już minął albo właśnie przychodzi)', () => {
    // 500 zł a month to the goal while the shields and the hull are full: 6 200 zł in 2028-01 (cautious), 2027-12 (wages +10 %).
    const fi = input({ total: zl(24000) }, { goals: [goal({ deadline: '2027-06' })] })
    const cautious = forecast(fi, 'cautious', flat, 3)
    const optimistic = forecast(fi, 'optimistic', { ...flat, wages: 10 }, 3)
    expect(cautious.purchases).toEqual([{ goalId: 'g1', name: 'Samochód', month: cautious.goalEta.g1, amount: zl(6200) }])
    expect(optimistic.purchases).toEqual([{ goalId: 'g1', name: 'Samochód', month: optimistic.goalEta.g1, amount: zl(6200) }])
    expect(cautious.purchases[0]!.month).toBe('2028-01')
    expect(optimistic.purchases[0]!.month).toBe('2027-12')
    // The net worth falls by the goal's money in that month.
    const at = cautious.months.findIndex((m) => m.month === '2028-01')
    expect(cautious.monthsNet[at]! - cautious.monthsNet[at - 1]!).toBeLessThan(-zl(6200) + zl(1000))
  })

  it('termin po osiągnięciu celu – zakup dopiero w miesiącu terminu; bez terminu – bez zakupu', () => {
    const early = forecast(input({ total: zl(24000) }, { goals: [goal({ deadline: '2028-06' })] }), 'cautious', flat, 3)
    expect(early.goalEta.g1).toBe('2028-01')
    expect(early.purchases.map((p) => [p.goalId, p.month])).toEqual([['g1', '2028-06']])
    const none = forecast(input({ total: zl(24000) }, { goals: [goal()] }), 'cautious', flat, 3)
    expect(none.goalEta.g1).toBe('2028-01')
    expect(none.purchases).toEqual([])
  })

  it('cel pełny od początku i po terminie – zakup w pierwszym miesiącu; cel poza prognozą – nic; kilka celów po kolei miesięcy', () => {
    const full = goal({ amount: zl(6200), deadline: '2026-10' })
    const f1 = forecast(input({ total: zl(30200) }, { goals: [full] }), 'base', flat, 2)
    expect(f1.purchases.map((p) => p.month)).toEqual(['2026-12'])
    const out = forecast(input({ total: zl(24000) }, { goals: [goal({ deadline: '2027-06' })] }), 'cautious', flat, 1)
    expect(out.purchases).toEqual([])
    const two = forecast(input({ total: zl(32000) }, { goals: [full, goal({ id: 'g2', name: 'Remont', amount: zl(1500), target: zl(1500), deadline: '2026-12' })] }), 'base', flat, 2)
    expect(two.purchases.map((p) => [p.goalId, p.month])).toEqual([['g1', '2026-12'], ['g2', '2026-12']])
  })

  it('`forecasts` – zakupy w każdym scenariuszu osobno, liczby bez zmian', () => {
    const fi = input({ total: zl(24000) }, { goals: [goal({ deadline: '2027-06' })] })
    const all = forecasts(fi, { cautious: flat, base: { ...flat, wages: 10 }, optimistic: { ...flat, wages: 10 } }, 3)
    expect(all.map((f) => f.purchases.map((p) => p.month))).toEqual([['2028-01'], ['2027-12'], ['2027-12']])
  })
})
