// bug WAR-1: zasięg minionych miesięcy (bufor i fundusz – 12 miesięcy) pomija dług pożyczki wziętej, gdy ją zamknięto dopiero później
import { expect, it } from 'vitest'
import { cushionMonths, cushionTrend } from '../../../src/shared/calc/cushion'
import { averageCosts, computeFleet, rangeMonths, type FleetInput } from '../../../src/shared/calc/fleet'
import { costsByMonth } from '../../../src/shared/calc/plan'
import { createDefaultSettings } from '../../../src/shared/defaults'
import { balanceSchema, defaultCategoryId, loanSchema, MBANK_ACCOUNT_ID, monthPlanSchema, SCHEMA_VERSION, transactionSchema, type Loan, type Settings, type Transaction } from '../../../src/shared/schema'

const zl = (v: number) => Math.round(v * 100)
const AT = '2026-01-01T00:00:00.000Z'
let seq = 0
const nextId = () => `01K7WAR1000000000000000${String(++seq).padStart(3, '0')}`
const base = () => ({ schemaVersion: SCHEMA_VERSION, id: nextId(), createdAt: AT, updatedAt: AT })
const FOOD = defaultCategoryId(1)
const LOAN_ID = '01K7WAR1AAAN00000000000001'
const tx = (date: string, amount: number, over: Partial<Transaction> = {}): Transaction => transactionSchema.parse({ ...base(), date, accountId: MBANK_ACCOUNT_ID, amount, ...over })
const s0 = createDefaultSettings(AT).settings
const settings: Settings = { ...s0, budget: { ...s0.budget, start: '2026-01-01' }, layers: { ...s0.layers, assumedCosts: zl(5000) } }

// A loan of 10 000 zł taken on 01.03.2026 (no schedule), 1 000 zł repaid on 01.04 and on 01.05 (by 31.05: 8 000 zł
// owed), the rest (8 000 zł) on 10.09 – the user clicks „Zamknij” then. Today 22.12.2026.
const loanOf = (closedAt: string | null): Loan =>
  loanSchema.parse({ ...base(), id: LOAN_ID, name: 'Pożyczka', direction: 'taken', amount: zl(10000), date: '2026-03-01', schedule: [], closedAt })
const months = ['2026-01', '2026-02', '2026-03', '2026-04', '2026-05', '2026-06', '2026-07', '2026-08', '2026-09', '2026-10', '2026-11']
const transactions: Transaction[] = [
  ...months.flatMap((m) => [tx(`${m}-10`, zl(6000), { kind: 'income', categoryId: null }), tx(`${m}-12`, -zl(5000), { categoryId: FOOD })]),
  tx('2026-03-01', zl(10000), { kind: 'loan', loanId: LOAN_ID, categoryId: null }),
  tx('2026-04-01', -zl(1000), { kind: 'loan', loanId: LOAN_ID, categoryId: null }),
  tx('2026-05-01', -zl(1000), { kind: 'loan', loanId: LOAN_ID, categoryId: null }),
  tx('2026-09-10', -zl(8000), { kind: 'loan', loanId: LOAN_ID, categoryId: null })
]
const inputOf = (loan: Loan): FleetInput => ({
  settings,
  balances: [balanceSchema.parse({ ...base(), date: '2026-01-01', accountId: MBANK_ACCOUNT_ID, kind: 'opening', amount: zl(30000) })],
  months: [monthPlanSchema.parse({ ...base(), month: '2026-01', salary: zl(5000), envelopes: {} })],
  loans: [loan],
  transactions,
  now: '2026-12-22T12:00:00+01:00'
})
const pointOf = (loan: Loan, month: string) => {
  const f = computeFleet(inputOf(loan))
  const p = cushionTrend({ fleet: f, transactions, loans: [loan], containers: [], assumedCosts: settings.layers.assumedCosts, months: cushionMonths(f.month) }).find((x) => x.month === month)
  if (!p) throw new Error(`no point for ${month}`)
  return { p, average: averageCosts(f.historyMonths, costsByMonth(transactions), settings.layers.assumedCosts, month).average }
}

it.fails('WAR-1: zasięg 31.05.2026 liczy 8 000 zł długu także po zamknięciu pożyczki 10.09.2026 (jak Mostek tego dnia i majątek netto – T293)', () => {
  const open = pointOf(loanOf(null), '2026-05')
  const closed = pointOf(loanOf('2026-09-10T10:00:00.000Z'), '2026-05')
  // The same layers either way (the loan was fully repaid on 10.09 – the engine now is the same).
  expect([closed.p.shields, closed.p.hull]).toEqual([open.p.shields, open.p.hull])
  // Without closedAt: the debt of 31.05 is 8 000 zł.
  expect(open.p.range).toBeCloseTo(rangeMonths(open.p.shields, open.p.hull, open.average, zl(8000))!, 10)
  // Closed only on 10.09: on 31.05 it was still open – the range of that day keeps the 8 000 zł of debt.
  expect(closed.p.range).toBeCloseTo(rangeMonths(closed.p.shields, closed.p.hull, closed.average, zl(8000))!, 10)
})
