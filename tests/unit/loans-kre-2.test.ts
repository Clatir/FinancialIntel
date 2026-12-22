// KRE-2 (przegląd poprawności 22.12.2026, duplikat WAR-1 – ta sama przyczyna w `stateOf`; T293, T388) – było: pożyczka zamknięta później liczy się jak zamknięta także w dniach sprzed zamknięcia (zasięg na koniec miesięcy)
import { expect, it } from 'vitest'
import { cushionMonths, cushionTrend } from '@shared/calc/cushion'
import { computeFleet, rangeMonths, type FleetInput } from '@shared/calc/fleet'
import { createDefaultSettings } from '@shared/defaults'
import { balanceSchema, defaultCategoryId, loanSchema, MBANK_ACCOUNT_ID, monthPlanSchema, SCHEMA_VERSION, transactionSchema, type Loan, type Settings, type Transaction } from '@shared/schema'

const zl = (v: number) => Math.round(v * 100)
const AT = '2026-01-01T00:00:00.000Z'
let seq = 0
const nextId = () => `01K7KRE2000000000000000${String(++seq).padStart(3, '0')}`
const base = () => ({ schemaVersion: SCHEMA_VERSION, id: nextId(), createdAt: AT, updatedAt: AT })
const FOOD = defaultCategoryId(1)
const tx = (date: string, amount: number, over: Partial<Transaction> = {}): Transaction => transactionSchema.parse({ ...base(), date, accountId: MBANK_ACCOUNT_ID, amount, ...over })
const s0 = createDefaultSettings(AT).settings
const settings: Settings = { ...s0, budget: { ...s0.budget, start: '2026-01-01' }, layers: { ...s0.layers, assumedCosts: zl(3000) } }

// A loan of 6 000 zł taken on 05.01.2026, three installments of 2 000 zł (05.06, 05.07, 05.08), each paid on its day.
// The user closes it (paid off) only on 15.12.2026; today is 22.12.2026.
const loanOf = (closedAt: string | null): Loan =>
  loanSchema.parse({
    ...base(),
    id: '01K7KRE2AAAN00000000000001',
    name: 'Kredyt',
    direction: 'taken',
    amount: zl(6000),
    date: '2026-01-05',
    schedule: ['2026-06-05', '2026-07-05', '2026-08-05'].map((date, i) => ({ id: `01K7KRE2RATA0000000000000${i + 1}`, date, amount: zl(2000) })),
    closedAt
  })
const months = ['2026-01', '2026-02', '2026-03', '2026-04', '2026-05', '2026-06', '2026-07', '2026-08', '2026-09', '2026-10', '2026-11']
const transactions: Transaction[] = [
  ...months.flatMap((m) => [tx(`${m}-10`, zl(5000), { kind: 'income', categoryId: null }), tx(`${m}-12`, -zl(2800), { categoryId: FOOD })]),
  tx('2026-01-05', zl(6000), { kind: 'loan', loanId: '01K7KRE2AAAN00000000000001', categoryId: null }),
  ...['2026-06-05', '2026-07-05', '2026-08-05'].map((d) => tx(d, -zl(2000), { kind: 'loan', loanId: '01K7KRE2AAAN00000000000001', categoryId: null }))
]
const inputOf = (loan: Loan): FleetInput => ({
  settings,
  balances: [balanceSchema.parse({ ...base(), date: '2026-01-01', accountId: MBANK_ACCOUNT_ID, kind: 'opening', amount: zl(25000) })],
  months: [monthPlanSchema.parse({ ...base(), month: '2026-01', salary: zl(4000), envelopes: {} })],
  loans: [loan],
  transactions,
  now: '2026-12-22T12:00:00+01:00'
})
const trendOf = (loan: Loan) => {
  const input = inputOf(loan)
  const f = computeFleet(input)
  return cushionTrend({ fleet: f, transactions, loans: [loan], containers: [], assumedCosts: settings.layers.assumedCosts, months: cushionMonths(f.month) })
}

it('KRE-2: zasięg na koniec czerwca 2026 liczy dług tego dnia (4 000 zł) także po zamknięciu pożyczki 15.12.2026 – zamknięcie nie zmienia historii', () => {
  const open = trendOf(loanOf(null)).find((p) => p.month === '2026-06')!
  const closed = trendOf(loanOf('2026-12-15T10:00:00.000Z')).find((p) => p.month === '2026-06')!
  // The layers of that day are the same either way; on 30.06 one installment (2 000 zł) of 6 000 was paid – 4 000 owed.
  expect([closed.shields, closed.hull]).toEqual([open.shields, open.hull])
  const costs = zl(2800)
  expect(open.range).toBeCloseTo(rangeMonths(open.shields, open.hull, costs, zl(4000))!, 10)
  // The loan was closed only in December: the range of 30.06 – as Mostek showed it that day and as the net worth counts
  // it (closed from `closedAt`, T293) – still holds the 4 000 zł of debt.
  expect(closed.range).toBeCloseTo(open.range!, 10)
})
