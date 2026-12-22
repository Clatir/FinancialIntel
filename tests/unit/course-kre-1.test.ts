// KRE-1 (przegląd poprawności 22.12.2026, T486) – było: zasięg po resztce miesiąca odejmuje ratę pożyczki z bufora, a dług zostawia cały (rata liczona dwa razy)
import { expect, it } from 'vitest'
import { course, type CourseInput } from '@shared/calc/course'
import { rangeMonths } from '@shared/calc/fleet'

const zl = (v: number) => Math.round(v * 100)

// Today in December 2026: the buffer 10 000 zł, the fund 6 000 zł, the average costs 3 000 zł. A taken loan of 4 000 zł
// in two installments of 2 000 zł (20.12 and 20.01), paid by the loan's operation (from the buffer).
const input = (): CourseInput => ({
  month: '2026-12',
  shields: zl(10000),
  hull: zl(6000),
  goals: [],
  salaryOf: () => zl(3000),
  costs: zl(3000),
  layers: { shieldSalaries: 3, hullMonths: 6 },
  minShieldSalaries: 1,
  income: { work: zl(3000), trading: 0 },
  extras: new Map(),
  loanFlows: new Map([
    ['2026-12', { out: zl(2000), cargo: 0, back: 0 }],
    ['2027-01', { out: zl(2000), cargo: 0, back: 0 }]
  ]),
  debt: zl(4000),
  installments: [
    { month: '2026-12', amount: zl(2000) },
    { month: '2027-01', amount: zl(2000) }
  ]
})

it('KRE-1: rata zapłacona w resztce miesiąca zmniejsza też dług – zasięg po resztce = (bufor po racie + fundusz − dług po racie) ÷ koszty', () => {
  const c = course(input(), 'noXtb')
  // Now: (16 000 − 4 000) ÷ 3 000 = 4,0 – Mostek's.
  expect(c.rangeNow).toBeCloseTo(4)
  // The rest pays the December installment from the buffer: 8 000 zł of buffer, 2 000 zł of debt left.
  expect(c.restLow).toBe(zl(8000))
  // The engine after that payment: (8 000 + 6 000 − 2 000) ÷ 3 000 = 4,0 – the installment moves money and debt alike.
  expect(c.rangeRest).toBeCloseTo(rangeMonths(zl(8000), zl(6000), zl(3000), zl(2000))!)
  expect(c.rangeRest).toBeCloseTo(4)
})
