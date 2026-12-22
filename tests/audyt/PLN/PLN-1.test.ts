// bug PLN-1: salda kont naprzód liczą dwa razy ratę pożyczki wziętej wpisaną z wyprzedzeniem (pozycja Radaru z `left` i sama operacja)
import { expect, it } from 'vitest'
import { accountsAhead } from '../../../src/shared/calc/ahead'
import { loanStates } from '../../../src/shared/calc/loans'
import { radar } from '../../../src/shared/calc/radar'
import { MBANK_ACCOUNT_ID } from '../../../src/shared/schema/budget'
import { loanSchema, transactionSchema, SCHEMA_VERSION, type Transaction } from '../../../src/shared/schema'

const zl = (v: number) => Math.round(v * 100)
const AT = '2026-11-01T00:00:00.000Z'
let seq = 0
const nextId = () => `01KPQN100000000000000000${String(++seq).padStart(2, '0')}`
const base = () => ({ schemaVersion: SCHEMA_VERSION, id: nextId(), createdAt: AT, updatedAt: AT })
const money = (g: number) => `${(g / 100).toFixed(2)} zł`

const TODAY = '2026-12-22'
/** A taken loan: 2 000 zł, two installments of 1 000 zł on 05.01 and 05.02.2027, paid from mBank. */
const loan = loanSchema.parse({
  ...base(),
  name: 'Kredyt',
  direction: 'taken',
  counterparty: 'Bank',
  amount: zl(2000),
  date: '2026-11-05',
  accountId: MBANK_ACCOUNT_ID,
  schedule: [
    { id: nextId(), date: '2027-01-05', amount: zl(1000) },
    { id: nextId(), date: '2027-02-05', amount: zl(1000) }
  ]
})
const loanOp = (date: string, amount: number, title: string): Transaction =>
  transactionSchema.parse({ ...base(), date, accountId: MBANK_ACCOUNT_ID, kind: 'loan', amount, title, loanId: loan.id })
// The loan's money came in on 05.11; January's installment written ahead (date 05.01.2027) – a planned transfer.
const transactions = [loanOp('2026-11-05', zl(2000), 'Pożyczka otrzymana: Kredyt'), loanOp('2027-01-05', -zl(1000), 'Rata stycznia')]

it.fails('PLN-1: rata 05.01 wpisana z wyprzedzeniem liczy się w saldach naprzód raz – mBank 1 500 zł wystarcza na nią', () => {
  const loans = loanStates([loan], transactions, [], TODAY)
  const items = radar({ today: TODAY, plans: [], containers: [], tanks: [], loans, money })
  const ahead = accountsAhead({
    today: TODAY,
    balances: [{ id: MBANK_ACCOUNT_ID, balance: zl(1500) }],
    accounts: [{ id: MBANK_ACCOUNT_ID, name: 'mBank', archived: false, kind: 'bank' }],
    items,
    transactions,
    end: '2027-03-22'
  })
  const mbank = ahead[0]!
  // 05.01: one installment of 1 000 zł (the operation written ahead), never two.
  const jan = mbank.moves.filter((m) => m.date === '2027-01-05')
  expect(jan.reduce((a, m) => a + m.amount, 0)).toBe(-zl(1000))
  // After January's installment 500 zł stay; only February's installment (05.02) lacks 500 zł.
  expect(mbank.short).toEqual({ date: '2027-02-05', amount: zl(500), cause: 'Rata: Kredyt' })
})
