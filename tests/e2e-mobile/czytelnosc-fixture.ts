// The phone's readability (G5-4, X-4…X-9): one data folder for the spec and the screenshots – a budget eight months old
// with purchases at their hours (Killzones, „Wydatki w czasie”, the wealth curve), a month of many operations, a plan
// inherited by this month and an inflow from XTB to dock while the phone reads no ICTTJ folder (a report „na komputerze”).
// Synthetic data only (CLAUDE.md).
import { addDays, addMonths, warsawNow } from '../../src/shared/calc/dates'
import type { FakeDrive } from '../mobile/fakeGraph'
import { seedDrive, zl } from './server'

export const FOLDER = 'FinancialIntel'
export const MBANK = '01KDEFACC00000000000000001'
const FOOD = '01KDEFCAT00000000000000100'
const GROCERIES = '01KDEFCAT00000000000000101'
/** The mBank inflow from XTB today: a delivery to dock – on a computer while the phone has no ICTTJ folder. */
export const INFLOW = '01KPHX40000000000000000001'
/** The months of the history (the budget starts this many months before the current one). */
export const HISTORY_MONTHS = 8

export function seedReadability(drive: FakeDrive): void {
  const { date: today, month } = warsawNow()
  const start = `${addMonths(month, -HISTORY_MONTHS)}-01`
  const transactions: Array<Record<string, unknown>> = []
  // Purchases every second day at a turning hour (06–21), more of them in the evening.
  let n = 0
  for (let d = start; d < `${month}-01`; d = addDays(d, 2), n++) {
    const hour = 6 + ((n * 5) % 16)
    transactions.push({ date: d, time: `${String(hour).padStart(2, '0')}:15`, accountId: MBANK, amount: -zl(40 + (n % 7) * 15), categoryId: GROCERIES, counterparty: 'Sklep' })
  }
  // The salary on each month's 10th.
  for (let m = -HISTORY_MONTHS; m < 0; m++) transactions.push({ date: `${addMonths(month, m)}-10`, accountId: MBANK, kind: 'income', amount: zl(6000), counterparty: 'PRACODAWCA' })
  // This month: 30 operations up to today (a list longer than the screen).
  const first = `${month}-01`
  for (let i = 0; i < 30; i++) {
    const day = addDays(first, i % Math.max(1, Number(today.slice(8, 10))))
    transactions.push({ date: day > today ? today : day, time: `${String(8 + (i % 12)).padStart(2, '0')}:30`, accountId: MBANK, amount: -zl(12 + i), categoryId: GROCERIES, counterparty: `Sklep ${i + 1}` })
  }
  transactions.push({ id: INFLOW, date: today, accountId: MBANK, kind: 'trading', amount: zl(1000), counterparty: 'XTB S.A.' })
  seedDrive(drive, FOLDER, {
    // The month approved: on days 1–7 „Nowy miesiąc” would tell of the inflow instead of the list.
    settings: (s) => ({ ...s, shipName: 'Sokół', budget: { ...s.budget, start, monthApproved: month }, layers: { ...s.layers, assumedCosts: zl(3000) } }),
    records: {
      balances: [{ date: start, accountId: MBANK, kind: 'opening', amount: zl(20000) }],
      // One plan, of the first month: this month inherits it („Ten miesiąc korzysta z planu…”).
      months: [{ month: addMonths(month, -HISTORY_MONTHS), salary: zl(6000), envelopes: { [FOOD]: zl(1200) } }],
      transactions
    }
  })
}
