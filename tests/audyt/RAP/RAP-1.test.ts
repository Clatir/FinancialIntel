// bug RAP-1: Radar pokazuje czynsz na 01.01 jako do zapłaty, choć zapłaciła go już płatność z 20.12 (14 dni przed terminem) – salda naprzód odejmują go drugi raz
import { expect, it } from 'vitest'
import { accountsAhead } from '../../../src/shared/calc/ahead'
import { cargoDays, cargoStatuses, plannedDues } from '../../../src/shared/calc/cargoStatus'
import { radar } from '../../../src/shared/calc/radar'
import { MBANK_ACCOUNT_ID } from '../../../src/shared/schema/budget'
import { containerSchema, transactionSchema, SCHEMA_VERSION, type Container, type Transaction } from '../../../src/shared/schema'

const zl = (v: number) => Math.round(v * 100)
const AT = '2026-08-01T00:00:00.000Z'
let seq = 0
const nextId = () => `01KRAP1000000000000000${String(++seq).padStart(4, '0')}`
const base = () => ({ schemaVersion: SCHEMA_VERSION, id: nextId(), createdAt: AT, updatedAt: AT })
const money = (g: number) => `${(g / 100).toFixed(2)} zł`

const START = '2026-08-15'
const TODAY = '2026-12-22'
/** Rent 2 000 zł on the 1st, from mBank. */
const rent: Container = containerSchema.parse({ ...base(), name: 'Czynsz', amount: zl(2000), dueMonth: '2026-01', dueDay: 1, accountId: MBANK_ACCOUNT_ID })
const pay = (date: string): Transaction => transactionSchema.parse({ ...base(), date, accountId: MBANK_ACCOUNT_ID, amount: -rent.amount, containerId: rent.id })
// Paid on the 1st each month; January's rent transferred on 20.12 (14 days before its due – that due's, T208/T375).
const transactions = [pay('2026-09-01'), pay('2026-10-01'), pay('2026-11-01'), pay('2026-12-01'), pay('2026-12-20')]
const containers = [rent]

it.fails('RAP-1: termin 01.01 zapłacony płatnością z 20.12 nie jest pozycją Radaru ani drugim odjęciem w saldach naprzód', () => {
  // The fees' own rule: on 01.01 January's due is paid by the 20.12 transfer.
  const onDue = cargoStatuses({ containers, transactions, today: '2027-01-01', coveredTo: {}, start: START })
  const jan = onDue.find((s) => s.containerId === rent.id && s.due === '2027-01-01')!
  expect(jan.state).toBe('paid')
  expect(jan.payments.map((p) => p.date)).toEqual(['2026-12-20'])

  const cargo = cargoStatuses({ containers, transactions, today: TODAY, coveredTo: {}, start: START })
  const items = radar({
    today: TODAY,
    plans: [],
    containers,
    tanks: [],
    loans: [],
    money,
    cargo,
    payDays: cargoDays({ containers, transactions, today: TODAY }),
    planned: plannedDues({ containers, transactions, today: TODAY, start: START })
  })
  // January's due is paid already: no item on the Radar for it (February's still comes).
  const fixed = items.filter((i) => i.kind === 'fixed' && i.ref === rent.id).map((i) => i.date)
  expect(fixed).not.toContain('2027-01-01')

  // The balance today already lacks the 2 000 zł: the balances ahead must not take them a second time on 01.01.
  const ahead = accountsAhead({
    today: TODAY,
    balances: [{ id: MBANK_ACCOUNT_ID, balance: zl(1000) }],
    accounts: [{ id: MBANK_ACCOUNT_ID, name: 'mBank', archived: false, kind: 'bank' }],
    items,
    transactions,
    end: '2027-01-15'
  })
  expect(ahead[0]!.short).toBeNull()
})
