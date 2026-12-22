// bug DOK-3: dostawy liczą „policzone” tylko od startu budżetu, silnik od salda otwarcia konta – dokowanie pieniędzy z salda otwarcia bez skutku
import { expect, it } from 'vitest'
import { deliveries, pendingPairsOf, type DeliveriesInput } from '../../../src/shared/calc/dock'
import { computeFleet, type FleetInput } from '../../../src/shared/calc/fleet'
import { dockingIdOf, walletOperationId } from '../../../src/shared/calc/undock'
import { createDefaultSettings } from '../../../src/shared/defaults'
import type { IctjEntry } from '../../../src/shared/ictj'
import {
  balanceSchema,
  dockingSchema,
  goalSchema,
  MBANK_ACCOUNT_ID,
  monthPlanSchema,
  SCHEMA_VERSION,
  transactionSchema,
  XTB_WALLET_ACCOUNT_ID,
  type Account,
  type Settings,
  type Transaction
} from '../../../src/shared/schema'

const zl = (v: number) => Math.round(v * 100)
const AT = '2026-01-01T00:00:00.000Z'
let seq = 0
const nextId = () => `01K5F00000000000000000${String(++seq).padStart(4, '0')}`
const base = () => ({ schemaVersion: SCHEMA_VERSION, id: nextId(), createdAt: AT, updatedAt: AT })
const entry = (date: string, amount: number, over: Partial<IctjEntry> = {}): IctjEntry => ({ id: nextId(), kind: 'withdrawal', date, amount, pool: 'current', note: '', updatedAt: null, ...over })
const opening = (accountId: string, date: string, amount: number) => balanceSchema.parse({ ...base(), date, accountId, kind: 'opening', amount })

function settingsWith(accounts: Account[] = []): Settings {
  const s = createDefaultSettings(AT).settings
  return {
    ...s,
    accounts: [...s.accounts, ...accounts],
    budget: { ...s.budget, start: '2026-10-01', initial: { shields: zl(12640), hull: zl(15000), goals: {} } },
    layers: { ...s.layers, assumedCosts: zl(3650) }
  }
}
const ship = (extra: Partial<FleetInput>, accounts: Account[] = []): FleetInput => ({
  settings: settingsWith(accounts),
  months: [monthPlanSchema.parse({ ...base(), month: '2026-10', salary: zl(4000) }), monthPlanSchema.parse({ ...base(), month: '2026-11', salary: zl(4000) })],
  transactions: [],
  now: '2026-11-20T12:00:00+01:00',
  ...extra
})

it.fails('DOK-3: wypłata na Portfel XTB sprzed jego salda otwarcia nie jest do podziału – albo jej dokowanie liczy się w warstwach', () => {
  // Budget from 01.10; Portfel XTB joins on 20.11 with 1 000 zł (the money of 03.11 is in that balance).
  const balances = [opening(MBANK_ACCOUNT_ID, '2026-10-01', zl(27640)), opening(XTB_WALLET_ACCOUNT_ID, '2026-11-20', zl(1000))]
  const e = entry('2026-11-03', zl(1000), { pool: 'goals' })
  const input: DeliveriesInput = { entries: [e], transactions: [], dockings: [], start: '2026-10-01', today: '2026-11-20', skipped: [], ictjOn: true, entriesComplete: true, coveredTo: '2026-11-19' }
  const d = deliveries(input).find((x) => x.key === `ictj:${e.id}`)!
  // What the docking window writes for it (`walletOperation`, `dockingOf`): an operation on Portfel XTB of 03.11, pool Cele.
  const wallet: Transaction = transactionSchema.parse({ ...base(), id: walletOperationId(e.id), date: e.date, accountId: XTB_WALLET_ACCOUNT_ID, kind: 'trading', amount: e.amount, counterparty: 'XTB' })
  const docking = dockingSchema.parse({ ...base(), id: dockingIdOf(e.id), date: wallet.date, transactionId: wallet.id, ictjEntryId: e.id, entryDate: e.date, pool: 'goals' })
  const goal = goalSchema.parse({ ...base(), name: 'Wakacje', target: zl(5000), priority: 1 })
  const s = computeFleet(ship({ balances, transactions: [wallet], dockings: [docking], goals: [goal] }))
  const counted = s.log.some((x) => x.txId === wallet.id)
  // Offered to dock, the docking must do something – else the list must not offer it (the money is in the balance, B19).
  expect(d.state === 'pending' && !counted).toBe(false)
})

it.fails('DOK-3: para z operacją sprzed salda otwarcia konta nie jest „do podziału” – albo silnik liczy ją według puli', () => {
  // A second bank account the XTB money comes to, joining on 10.11 (its operations before are in its balance).
  const other: Account = { id: nextId(), name: 'Inny bank', kind: 'bank', importFormat: 'csv', archived: false }
  const balances = [opening(MBANK_ACCOUNT_ID, '2026-10-01', zl(27640)), opening(other.id, '2026-11-10', zl(2000))]
  const t = transactionSchema.parse({ ...base(), date: '2026-11-05', accountId: other.id, kind: 'trading', amount: zl(2000), counterparty: 'XTB S.A.' })
  const e = entry('2026-11-04', zl(2000), { pool: 'goals' })
  const input: DeliveriesInput = { entries: [e], transactions: [t], dockings: [], start: '2026-10-01', today: '2026-11-20', skipped: [], ictjOn: true, entriesComplete: true, coveredTo: '2026-11-19' }
  const list = deliveries(input)
  const d = list.find((x) => x.key === `ictj:${e.id}`)!
  const s = computeFleet(ship({ balances, transactions: [t], pendingPairs: pendingPairsOf(list) }, [other]))
  // The list says „do podziału”, the engine counts nothing of it.
  expect(d.state === 'pending' && s.toDock.count === 0).toBe(false)
})
