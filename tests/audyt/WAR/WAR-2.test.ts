// bug WAR-2: start budżetu – puste saldo Gotówki to 0 zł w kreatorze, a silnik dzieli całą historię konta (wypłaty z bankomatu)
import { expect, it } from 'vitest'
import { computeFleet, layersSum, type FleetInput } from '../../../src/shared/calc/fleet'
import { openingFromNow, startMoney } from '../../../src/shared/calc/start'
import { createDefaultSettings } from '../../../src/shared/defaults'
import { balanceSchema, CASH_ACCOUNT_ID, MBANK_ACCOUNT_ID, monthPlanSchema, SCHEMA_VERSION, transactionSchema, XTB_WALLET_ACCOUNT_ID, type Settings, type Transaction } from '../../../src/shared/schema'

const zl = (v: number) => Math.round(v * 100)
const AT = '2026-01-01T00:00:00.000Z'
let seq = 0
const nextId = () => `01K7WAR2000000000000000${String(++seq).padStart(3, '0')}`
const base = () => ({ schemaVersion: SCHEMA_VERSION, id: nextId(), createdAt: AT, updatedAt: AT })
const today = '2026-10-15'

// The mBank history imported before the wizard: two ATM withdrawals, as the import writes them since T422 – a transfer
// of the file's account to „Gotówka”, both sides (one operation for both accounts).
const atm = (date: string, amount: number): Transaction =>
  transactionSchema.parse({ ...base(), date, accountId: MBANK_ACCOUNT_ID, amount: -amount, kind: 'transfer', categoryId: null, counterAccountId: CASH_ACCOUNT_ID, bothSides: true, counterparty: 'WYPŁATA W BANKOMACIE' })
const transactions: Transaction[] = [atm('2026-08-03', zl(500)), atm('2026-09-07', zl(400))]

// The wizard on 15.10: mBank 10 000 zł, Portfel XTB 0 zł, Gotówka left empty („Gotówka w portfelu – puste = 0 zł”).
const typed: Record<string, number | null> = { [MBANK_ACCOUNT_ID]: zl(10000), [XTB_WALLET_ACCOUNT_ID]: 0, [CASH_ACCOUNT_ID]: null }

it.fails('WAR-2: silnik po „Uruchom budżet” dzieli tyle, ile pokazał kreator (puste saldo Gotówki = 0 zł) – 10 000 zł, nie 10 900 zł', () => {
  const s0 = createDefaultSettings(AT).settings
  expect(s0.accounts.map((a) => a.id)).toContain(CASH_ACCOUNT_ID)
  const accountIds = s0.accounts.filter((a) => !a.archived).map((a) => a.id)
  const wizardTotal = startMoney(accountIds, typed, today, transactions, [])
  expect(wizardTotal).toBe(zl(10000))

  // What „Uruchom budżet” writes (`buildStart`): an opening for each typed field only – none for the empty Gotówka.
  const balances = Object.entries(typed).flatMap(([accountId, now]) =>
    now == null ? [] : [balanceSchema.parse({ ...base(), date: today, accountId, kind: 'opening', amount: openingFromNow(accountId, now, today, transactions) })]
  )
  const settings: Settings = { ...s0, budget: { start: today, initial: { shields: 0, hull: 0, goals: {} } } }
  const input: FleetInput = {
    settings,
    transactions,
    balances,
    months: [monthPlanSchema.parse({ ...base(), month: '2026-10', salary: zl(4000), envelopes: {} })],
    now: '2026-10-15T12:00:00+02:00'
  }
  const f = computeFleet(input)
  expect(layersSum(f)).toBe(f.total)
  // Nothing happened on the start's day: the engine's money is the money the wizard split.
  expect(f.total).toBe(wizardTotal)
  expect(f.accounts.find((a) => a.id === CASH_ACCOUNT_ID)?.balance ?? 0).toBe(0)
})
