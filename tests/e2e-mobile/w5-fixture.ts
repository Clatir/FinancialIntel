// The phone in the look 6a (W5): one data folder for the spec and the screenshots – a budget like the mock-ups' (six
// envelopes, a week of purchases on several days, one without a category, a salary, an inflow from XTB to split, two goals).
// Synthetic data only (CLAUDE.md).
import { addDays, addMonths, warsawNow } from '../../src/shared/calc/dates'
import { defaultCategoryId } from '../../src/shared/schema'
import type { FakeDrive } from '../mobile/fakeGraph'
import { seedDrive, zl } from './server'

export const FOLDER = 'FinancialIntel'
export const MBANK = '01KDEFACC00000000000000001'
const WALLET = '01KDEFACC00000000000000002'

/** The days back of this month's purchases (clamped at the month's first). */
export const BACK = [0, 1, 2, 3, 4] as const

export function seed6a(drive: FakeDrive): void {
  const { date: today, month } = warsawNow()
  const start = `${addMonths(month, -3)}-01`
  const food = defaultCategoryId(1, 1)
  const home = defaultCategoryId(2, 3)
  const car = defaultCategoryId(3, 1)
  const fun = defaultCategoryId(6, 1)
  const gifts = defaultCategoryId(9, 1)
  const day = (back: number) => {
    const d = addDays(today, -back)
    return d < `${month}-01` ? `${month}-01` : d
  }
  const pay = (back: number, time: string, counterparty: string, amount: number, categoryId: string | null, accountId = MBANK) => ({ date: day(back), time, accountId, kind: 'expense', amount: -zl(amount), counterparty, ...(categoryId ? { categoryId } : {}) })
  seedDrive(drive, FOLDER, {
    settings: (s) => ({ ...s, shipName: 'Dom', budget: { ...s.budget, start } }),
    records: {
      balances: [
        { date: start, accountId: MBANK, kind: 'opening', amount: zl(18000) },
        { date: start, accountId: WALLET, kind: 'opening', amount: zl(1500) }
      ],
      months: [
        {
          month: addMonths(month, -3),
          salary: zl(6000),
          envelopes: { [defaultCategoryId(1)]: zl(1200), [defaultCategoryId(2)]: zl(650), [defaultCategoryId(3)]: zl(400), [defaultCategoryId(6)]: zl(300), [defaultCategoryId(5)]: zl(200), [defaultCategoryId(9)]: zl(500) }
        }
      ],
      transactions: [
        pay(0, '18:30', 'Biedronka', 41.2, food),
        pay(0, '12:10', 'Żabka', 50.2, food),
        { date: day(0), accountId: MBANK, kind: 'trading', amount: zl(1000), counterparty: 'XTB S.A.' },
        pay(1, '19:45', 'Lidl', 63.8, food),
        { date: day(1), time: '08:00', accountId: MBANK, kind: 'income', amount: zl(6000), counterparty: 'Pracodawca' },
        pay(2, '20:15', 'Orlen', 212.4, car, WALLET),
        pay(2, '14:00', 'Castorama', 702.1, home),
        pay(3, '21:30', 'Kino Helios', 96, fun, WALLET),
        pay(3, '16:20', 'Allegro', 180, gifts),
        pay(4, '13:05', 'Przelew BLIK na telefon', 35, null),
        ...[1, 2, 3].map((m) => ({ date: `${addMonths(month, -m)}-10`, accountId: MBANK, kind: 'income', amount: zl(6000), counterparty: 'Pracodawca' })),
        ...[1, 2, 3].flatMap((m) =>
          [5, 12, 19, 26].map((d) => ({ date: `${addMonths(month, -m)}-${String(d).padStart(2, '0')}`, time: '17:00', accountId: MBANK, kind: 'expense', amount: -zl(180), counterparty: 'Biedronka', categoryId: food }))
        )
      ],
      goals: [
        { name: 'Wakacje', target: zl(6000), priority: 1, source: 'own', activeFrom: `${start}T00:00:00.000Z` },
        { name: 'Rower', target: zl(2500), priority: 2, source: 'own', activeFrom: `${start}T00:00:00.000Z` }
      ]
    }
  })
}

/** The distinct days of this month's purchases above (the list's day headers). */
export function seededDays(): string[] {
  const { date: today, month } = warsawNow()
  return [...new Set(BACK.map((b) => addDays(today, -b)).map((d) => (d < `${month}-01` ? `${month}-01` : d)))]
}
