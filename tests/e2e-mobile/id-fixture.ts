// The hold and the star map of the phone's tests (iD): one data folder for the specs and for the screenshots.
import { addMonths, warsawNow } from '../../src/shared/calc/dates'
import type { FakeDrive } from '../mobile/fakeGraph'
import { seedDrive, zl } from './server'

export const FOLDER = 'FinancialIntel'
export const MBANK = '01KDEFACC00000000000000001'
const id = (n: number) => `01KPHD${String(n).padStart(20, '0')}`
export const NETFLIX = id(1)
export const GYM = id(2)
export const RENT = id(3)
export const OC = id(4)
export const TRIP = id(11)
export const BIKE = id(12)
export const LAPTOP = id(13)
const PAYOUT = id(21)

/** A payment of the history: an expense of the main account on its day. */
const pay = (date: string, counterparty: string, amount: number, more: Record<string, unknown> = {}) => ({ date, accountId: MBANK, kind: 'expense', amount: -zl(amount), counterparty, ...more })

/** Containers (a new price, one gone quiet, a fee due, a periodic one with its tank), a proposal from the history, three goals with money. */
export function seedHold(drive: FakeDrive): void {
  const { date: today, month } = warsawNow()
  const start = `${addMonths(month, -7)}-01`
  const day = (m: number, d: number) => `${addMonths(month, -m)}-${String(d).padStart(2, '0')}`
  // A fee due 3 days ago (overdue) or tomorrow – paid with „Zapłacone”, added this month (no dues of the months before).
  const dayNow = Number(today.slice(8, 10))
  const rentDay = dayNow >= 4 ? dayNow - 3 : dayNow + 1
  seedDrive(drive, FOLDER, {
    settings: (s) => ({ ...s, shipName: 'Sokół', budget: { ...s.budget, start } }),
    records: {
      balances: [{ date: start, accountId: MBANK, kind: 'opening', amount: zl(20000) }],
      months: [{ month: addMonths(month, -7), salary: zl(8000), envelopes: {} }],
      containers: [
        { id: NETFLIX, name: 'Netflix', amount: zl(43), cycleMonths: 1, dueMonth: addMonths(month, -7), dueDay: 10, counterparty: 'NETFLIX' },
        { id: GYM, name: 'Siłownia', amount: zl(120), cycleMonths: 1, dueMonth: addMonths(month, -7), dueDay: 5, counterparty: 'CITYFIT' },
        { id: RENT, name: 'Czynsz', amount: zl(2000), cycleMonths: 1, dueMonth: start.slice(0, 7), dueDay: rentDay, counterparty: 'SPÓŁDZIELNIA', createdAt: new Date().toISOString() },
        { id: OC, name: 'OC auta', amount: zl(1240), cycleMonths: 12, dueMonth: addMonths(month, 5), dueDay: 15 }
      ],
      transactions: [
        // Netflix: 43 zł, its last two payments at 49 zł – a new price. The gym: paid until 4 months ago – gone quiet.
        ...[6, 5, 4, 3].map((m) => pay(day(m, 10), 'NETFLIX', 43, { containerId: NETFLIX })),
        ...[2, 1].map((m) => pay(day(m, 10), 'NETFLIX', 49, { containerId: NETFLIX })),
        ...[7, 6, 5, 4].map((m) => pay(day(m, 5), 'CITYFIT', 120, { containerId: GYM })),
        // A bill every 2 months: a proposal from the history.
        ...[5, 3, 1].map((m) => pay(day(m, 15), 'WODOCIĄGI', 90)),
        // A withdrawal from ICTTJ's pool „Cele”: straight to the goals.
        { id: PAYOUT, date: day(5, 2), accountId: MBANK, kind: 'trading', amount: zl(2500), counterparty: 'XTB S.A.' }
      ],
      dockings: [{ date: day(5, 2), transactionId: PAYOUT, pool: 'goals' }],
      goals: [
        { id: TRIP, name: 'Wakacje', target: zl(3000), priority: 1, source: 'own', activeFrom: `${start}T00:00:00.000Z` },
        { id: BIKE, name: 'Rower', target: zl(1000), priority: 2, source: 'own', activeFrom: `${start}T00:00:00.000Z` },
        { id: LAPTOP, name: 'Laptop', target: zl(5000), priority: 3, source: 'own', activeFrom: `${start}T00:00:00.000Z` }
      ]
    }
  })
}
