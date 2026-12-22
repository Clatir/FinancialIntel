// PLN-1 (przegląd poprawności 22.12.2026, T398 dla pożyczek) – było: salda kont naprzód liczą dwa razy ratę pożyczki wziętej wpisaną z wyprzedzeniem (pozycja Radaru z `left` i sama operacja)
import { expect, it } from 'vitest'
import { accountsAhead } from '@shared/calc/ahead'
import { computeFleet } from '@shared/calc/fleet'
import { loanStates } from '@shared/calc/loans'
import { radar } from '@shared/calc/radar'
import { createDefaultSettings } from '@shared/defaults'
import { MBANK_ACCOUNT_ID } from '@shared/schema/budget'
import { balanceSchema, containerSchema, defaultCategoryId, loanSchema, monthPlanSchema, transactionSchema, SCHEMA_VERSION, type Container, type Transaction } from '@shared/schema'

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

it('PLN-1: rata 05.01 wpisana z wyprzedzeniem liczy się w saldach naprzód raz – mBank 1 500 zł wystarcza na nią', () => {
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

/**
 * The window's path (`features/radar/future.ts`): the engine's loans (`FleetState.loans` – their payments written ahead,
 * `ahead`), the Radar and the balances ahead – an installment written ahead as the loan's operation, or as a payment of
 * its container in the hold (the cargo's one rule, T650), counts once.
 */
it('PLN-1: przez silnik – rata wpisana z wyprzedzeniem (operacja pożyczki albo płatność jej kontenera) raz w saldach naprzód', () => {
  const s0 = createDefaultSettings(AT).settings
  const settings = { ...s0, budget: { ...s0.budget, start: '2026-11-01' } }
  const rata: Container = containerSchema.parse({ ...base(), name: 'Rata', type: 'installment', amount: zl(1000), dueMonth: '2027-01', dueDay: 5, from: '2027-01', until: '2027-02', loanId: loan.id, accountId: MBANK_ACCOUNT_ID })
  const food = transactionSchema.parse({ ...base(), date: '2026-12-01', accountId: MBANK_ACCOUNT_ID, amount: -zl(500), categoryId: defaultCategoryId(1) })
  const byContainer = transactionSchema.parse({ ...base(), date: '2027-01-05', accountId: MBANK_ACCOUNT_ID, amount: -zl(1000), containerId: rata.id, title: 'Rata stycznia' })
  for (const [why, txs, containers] of [
    ['operacja pożyczki', [...transactions, food], []],
    ['płatność kontenera pożyczki', [transactions[0]!, food, byContainer], [rata]]
  ] as const) {
    const fleet = computeFleet({
      settings,
      balances: [balanceSchema.parse({ ...base(), date: '2026-11-01', accountId: MBANK_ACCOUNT_ID, kind: 'opening', amount: 0 })],
      months: [monthPlanSchema.parse({ ...base(), month: '2026-11', salary: 0, envelopes: {} })],
      loans: [loan],
      containers: [...containers],
      transactions: [...txs],
      now: `${TODAY}T12:00:00+01:00`
    })
    const state = fleet.loans[0]!
    // The state up to today: both installments still to pay; January's written ahead – its own day's.
    expect(state.left.map((l) => l.date), why).toEqual(['2027-01-05', '2027-02-05'])
    expect(state.ahead, why).toEqual([{ date: '2027-01-05', amount: zl(1000) }])
    expect(fleet.accounts.find((a) => a.id === MBANK_ACCOUNT_ID)!.balance, why).toBe(zl(1500))
    const items = radar({ today: TODAY, plans: [], containers: [...containers], tanks: fleet.tanks, loans: fleet.loans, money })
    expect(items.filter((i) => i.ref === loan.id).map((i) => [i.date, i.amount]), why).toEqual([['2027-02-05', zl(1000)]])
    const mbank = accountsAhead({ today: TODAY, balances: fleet.accounts, accounts: settings.accounts, items, transactions: [...txs], end: '2027-03-22' }).find((a) => a.accountId === MBANK_ACCOUNT_ID)!
    expect(mbank.moves.filter((m) => m.date === '2027-01-05').reduce((a, m) => a + m.amount, 0), why).toBe(-zl(1000))
    expect(mbank.short, why).toEqual({ date: '2027-02-05', amount: zl(500), cause: 'Rata: Kredyt' })
  }
})

it('PLN-1: pożyczka udzielona – spłata wpisana z wyprzedzeniem nie jest drugą oczekiwaną spłatą Radaru ani drugim wpływem w saldach', () => {
  // Lent 1 000 zł on 10.11, back in two parts of 500 zł (10.01, 10.02.2027); the first one written ahead (10.01).
  const lent = loanSchema.parse({
    ...base(),
    name: 'Dla Jana',
    direction: 'given',
    counterparty: 'Jan',
    amount: zl(1000),
    date: '2026-11-10',
    accountId: MBANK_ACCOUNT_ID,
    schedule: [
      { id: nextId(), date: '2027-01-10', amount: zl(500) },
      { id: nextId(), date: '2027-02-10', amount: zl(500) }
    ]
  })
  const op = (date: string, amount: number): Transaction => transactionSchema.parse({ ...base(), date, accountId: MBANK_ACCOUNT_ID, kind: 'loan', amount, loanId: lent.id })
  const txs = [op('2026-11-10', -zl(1000)), op('2027-01-10', zl(500))]
  const [state] = loanStates([lent], txs, [], TODAY)
  // Up to today nothing came back: both parts open; the one written ahead is its own day's.
  expect([state!.open, state!.left.length, state!.ahead]).toEqual([zl(1000), 2, [{ date: '2027-01-10', amount: zl(500) }]])
  const items = radar({ today: TODAY, plans: [], containers: [], tanks: [], loans: [state!], money })
  expect(items.filter((i) => i.ref === lent.id).map((i) => [i.kind, i.date, i.amount])).toEqual([['repayment', '2027-02-10', zl(500)]])
  const [mbank] = accountsAhead({ today: TODAY, balances: [{ id: MBANK_ACCOUNT_ID, balance: 0 }], accounts: [{ id: MBANK_ACCOUNT_ID, name: 'mBank', archived: false, kind: 'bank' }], items, transactions: txs, end: '2027-03-22' })
  expect(mbank!.moves.map((m) => [m.date, m.amount])).toEqual([
    ['2027-01-10', zl(500)],
    ['2027-02-10', zl(500)]
  ])
})
