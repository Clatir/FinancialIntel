/**
 * The day of the approved mock-ups of „Nowy miesiąc” (1.29.0, k12 – W6): Sunday 3.01.2027 – December's surplus, an inflow from
 * XTB the day before with its payout in ICTTJ, the plan inherited from December. One world for the computer's tests and the
 * phone's; synthetic data only, the tests fix the clock.
 */
import { defaultCategoryId, MBANK_ACCOUNT_ID as MBANK } from '../../src/shared/schema'
import { zl, type seedFolder } from './seed'

export const DAY = '2027-01-03'
export const [FOOD, HOME, CAR] = [defaultCategoryId(1), defaultCategoryId(2), defaultCategoryId(3)]
const id = (n: number) => `01K9K1200000000000000${String(n).padStart(5, '0')}`
export const TRIP = id(1)
export const BIKE = id(2)
export const INFLOW = id(3)
export const PAYOUT = id(4)
export const DECEMBER = '2026-12'

type World = Parameters<typeof seedFolder>[1]
const spent = (date: string, amount: number, counterparty: string, categoryId: string) => ({ date, accountId: MBANK, kind: 'expense', amount: -zl(amount), counterparty, categoryId })

/** October–December alike: 4 000 zł of the salary spent 1 500 zł – 2 500 zł left; the averages: Jedzenie 1 200, Dom 300. */
export function january(o: { again?: boolean; approved?: string; inflow?: { date: string; time: string } } = {}): World {
  const plan = { salary: zl(4000), envelopes: { [FOOD]: zl(1500), [HOME]: zl(500) } }
  return {
    settings: (s) => ({
      ...s,
      budget: { ...s.budget, start: '2026-10-01', initial: { shields: zl(22_680), hull: zl(18_000), goals: {} }, ...(o.approved ? { monthApproved: o.approved } : {}) },
      layers: { ...s.layers, assumedCosts: zl(1500) }
    }),
    records: {
      balances: [{ date: '2026-10-01', accountId: MBANK, kind: 'opening', amount: zl(40_680) }],
      goals: [
        { id: TRIP, name: 'Wakacje', target: zl(6000), priority: 1, source: 'own', activeFrom: '2026-10-01T00:00:00.000Z' },
        { id: BIKE, name: 'Rower', target: zl(90_000), priority: 2, source: 'own', activeFrom: '2026-10-01T00:00:00.000Z' }
      ],
      months: [
        { month: '2026-10', ...plan, loot: { decidedAt: '2026-11-02T10:00:00.000Z', shields: zl(2500), nextMonth: 0, goals: {} } },
        { month: '2026-11', ...plan, loot: { decidedAt: '2026-12-02T10:00:00.000Z', shields: o.again ? zl(1250) : zl(2500), nextMonth: 0, goals: o.again ? { [BIKE]: zl(1250) } : {} } },
        { month: DECEMBER, ...plan }
      ],
      transactions: [
        ...['2026-10', '2026-11', '2026-12'].flatMap((m) => [spent(`${m}-08`, 1200, 'Biedronka', defaultCategoryId(1, 1)), spent(`${m}-15`, 300, 'Castorama', HOME)]),
        { id: INFLOW, date: '2027-01-02', accountId: MBANK, kind: 'trading', amount: zl(2500), counterparty: 'XTB S.A.', ...o.inflow }
      ]
    }
  }
}

/** ICTTJ's folder with the payout of `INFLOW` (relative path → content). */
export const payoutFile = (): Record<string, string> => {
  const at = '2027-01-01T10:00:00.000Z'
  const file = (data: unknown) => `${JSON.stringify(data, null, 2)}\n`
  return {
    'journal.json': file({ schemaVersion: 1, settings: {} }),
    [`payouts/2027/2027-01-01_${PAYOUT}.json`]: file({ schemaVersion: 1, id: PAYOUT, createdAt: at, updatedAt: at, kind: 'withdrawal', date: '2027-01-01', amount: 2500, pool: 'current', note: '', categoryId: null, goal: null })
  }
}
