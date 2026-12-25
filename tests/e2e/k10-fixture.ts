/**
 * The day of the approved mock-ups of „Do zrobienia” (1.29.0, k10 – W1, A2): Wednesday 23.12.2026, ten matters and one thing
 * to come – one world for the computer's tests and the phone's. Synthetic data only; the tests fix the clock at `DAY`.
 */
import { defaultCategoryId, MBANK_ACCOUNT_ID as MBANK } from '../../src/shared/schema'
import { zl, type seedFolder } from './seed'

export { MBANK }
export const DAY = '2026-12-23'
export const [FOOD, HOME, CAR] = [defaultCategoryId(1), defaultCategoryId(2), defaultCategoryId(3)]
const id = (n: number) => `01K9K1000000000000000${String(n).padStart(5, '0')}`
export const TEL = id(1)
export const RENT = id(2)
export const POWER = id(4)
export const TATA = id(5)
export const TRIP = id(6)
/** An expense of another name, of a fee's amount. */
export const FOUND = id(7)
/** 2 500 zł from XTB in mBank on 22.12 and its payout in ICTTJ the day before. */
export const INFLOW = id(8)
export const PAYOUT = id(9)
/** Tata's purchase, 32 days old. */
export const IKEA = id(10)
/** A fee paid at a new price twice (`dearer`). */
export const FILMS = id(11)
const MONTHS = ['2026-05', '2026-06', '2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12']

export type World = Parameters<typeof seedFolder>[1]
export const spent = (date: string, amount: number, counterparty: string, categoryId: string | null, over: Record<string, unknown> = {}) => ({ date, accountId: MBANK, kind: 'expense', amount: -zl(amount), counterparty, categoryId, ...over })
export const fee = (key: string, name: string, amount: number, dueDay: number) => ({ id: key, name, amount: zl(amount), dueMonth: '2026-05', dueDay, from: '2026-05', accountId: MBANK })
const paidTo = (key: string, name: string, amount: number, dueDay: number, last: string) => MONTHS.filter((m) => m <= last).map((m) => spent(`${m}-${String(dueDay).padStart(2, '0')}`, amount, name, null, { containerId: key }))

/** The day of the mock-ups: ten matters, and one thing to come; `over` – records besides. */
export function december(over: { transactions?: Array<Record<string, unknown>>; containers?: Array<Record<string, unknown>> } = {}): World {
  return {
    settings: (s) => ({
      ...s,
      budget: { ...s.budget, start: '2026-05-01' },
      household: { ...s.household, since: '2026-05-01', members: [{ id: TATA, name: 'Tata', bankNames: [], inflow: 'advance', archived: false, via: null, opening: { owed: 0, deposit: 0 } }] } as never
    }),
    records: {
      balances: [{ date: '2026-05-01', accountId: MBANK, kind: 'opening', amount: zl(40_000) }],
      months: MONTHS.slice(0, -1).map((month, i) => ({ month, salary: zl(6000), envelopes: { [FOOD]: zl(3000), [HOME]: zl(2500) }, loot: { decidedAt: `${MONTHS[i + 1]}-02T10:00:00.000Z`, shields: 0, nextMonth: 0, goals: {} } })),
      containers: [fee(TEL, 'Telefon', 45, 15), fee(RENT, 'Czynsz', 1450, 5), fee(id(3), 'Internet', 79, 12), fee(POWER, 'Prąd', 180, 20), ...(over.containers ?? [])],
      scheduled: [{ name: 'Przegląd auta', date: '2027-01-04', amount: -zl(350), accountId: MBANK, categoryId: CAR }],
      transactions: [
        ...MONTHS.map((m) => ({ date: `${m}-01`, accountId: MBANK, kind: 'income', amount: zl(7200), counterparty: 'Pracodawca' })),
        ...paidTo(TEL, 'Play', 45, 15, '2026-10'),
        ...paidTo(RENT, 'Spółdzielnia', 1450, 5, '2026-11'),
        ...paidTo(id(3), 'Orange', 79, 12, '2026-11'),
        ...paidTo(POWER, 'Tauron', 180, 20, '2026-11'),
        spent('2026-11-21', 480, 'IKEA', HOME, { id: IKEA, refundable: true, memberId: TATA }),
        { id: INFLOW, date: '2026-12-22', accountId: MBANK, kind: 'trading', amount: zl(2500), counterparty: 'XTB S.A.' },
        ...([['BLIK 48501', 35], ['PayU *Allegro', 129.99], ['SumUp *Kwiaciarnia', 60], ['Decathlon', 189], ['Bolt.eu', 23.4], ['Empik', 74.8]] as const).map(([name, amount], i) => spent(`2026-12-${String(12 + i)}`, amount, name, null)),
        ...(over.transactions ?? [])
      ]
    }
  }
}

/** Two rows with the longest words on their buttons: a fee's new price, an envelope over its limit. */
export const dearer = (): Parameters<typeof december>[0] => ({
  containers: [fee(FILMS, 'Filmy', 1079, 10)],
  transactions: [...MONTHS.map((m) => spent(`${m}-10`, m < '2026-11' ? 1079 : 1189, 'KINO DOMOWE', null, { containerId: FILMS })), spent('2026-12-10', 2630, 'Castorama', HOME)]
})

/** ICTTJ's folder with the payout of `INFLOW` (relative path → content): the engine splits a sure pair by its pool. */
export const payoutFile = (): Record<string, string> => {
  const at = '2026-12-21T10:00:00.000Z'
  const file = (data: unknown) => `${JSON.stringify(data, null, 2)}\n`
  return {
    'journal.json': file({ schemaVersion: 1, settings: {} }),
    [`payouts/2026/2026-12-21_${PAYOUT}.json`]: file({ schemaVersion: 1, id: PAYOUT, createdAt: at, updatedAt: at, kind: 'withdrawal', date: '2026-12-21', amount: 2500, pool: 'current', note: '', categoryId: null, goal: null })
  }
}
