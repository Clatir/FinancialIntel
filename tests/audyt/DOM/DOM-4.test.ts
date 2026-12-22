// bug DOM-4: import i szybki wpis (linkRepayments) dopasowują zakupy osobno dla każdej linii, edytor (moreSureCovers) – dla sumy części osoby
import { expect, it } from 'vitest'
import { householdBefore, householdOf, type FleetInput } from '../../../src/shared/calc/fleet'
import { linkRepayments, moreSureCovers } from '../../../src/shared/calc/repayments'
import { createDefaultSettings } from '../../../src/shared/defaults'
import { balanceSchema, defaultCategoryId, MBANK_ACCOUNT_ID, monthPlanSchema, SCHEMA_VERSION, transactionSchema, type HouseholdMember, type Settings, type Transaction } from '../../../src/shared/schema'

const zl = (v: number) => Math.round(v * 100)
const AT = '2026-01-01T00:00:00.000Z'
let seq = 0
const nextId = () => `01KD0M4000000000000000${String(++seq).padStart(4, '0')}`
const GROCERIES = defaultCategoryId(1, 1)
const MAMA = `01KMEM${'0'.repeat(19)}1`
const TATA = `01KMEM${'0'.repeat(19)}2`
const TODAY = '2026-10-20'
const member = (id: string, name: string): HouseholdMember => ({ id, name, bankNames: [], inflow: 'ask', archived: false, via: null, opening: { owed: 0, deposit: 0 } })
const tx = (date: string, amount: number, over: Partial<Transaction> = {}): Transaction =>
  transactionSchema.parse({ schemaVersion: SCHEMA_VERSION, id: nextId(), createdAt: AT, updatedAt: AT, date, accountId: MBANK_ACCOUNT_ID, amount, ...over })

function settings(): Settings {
  const s = createDefaultSettings(AT).settings
  return {
    ...s,
    budget: { start: '2026-10-01', initial: { shields: zl(12640), hull: zl(15000), goals: {} } },
    household: { members: [...s.household.members, member(MAMA, 'Mama'), member(TATA, 'Tata')], assignFrom: null }
  }
}
const input = (transactions: Transaction[]): FleetInput => ({
  settings: settings(),
  balances: [balanceSchema.parse({ schemaVersion: SCHEMA_VERSION, id: nextId(), createdAt: AT, updatedAt: AT, date: '2026-10-01', accountId: MBANK_ACCOUNT_ID, kind: 'opening', amount: zl(27640) })],
  months: [monthPlanSchema.parse({ schemaVersion: SCHEMA_VERSION, id: nextId(), createdAt: AT, updatedAt: AT, month: '2026-10', salary: zl(4000) })],
  transactions,
  now: '2026-10-20T12:00:00+02:00'
})

// Mama's open purchases P 50 zł and P2 30 zł; Tata's transfer 100 zł with two lines of Mama's repayment: 30 zł and 20 zł.
const p = tx('2026-10-02', -zl(50), { categoryId: GROCERIES, refundable: true, memberId: MAMA, counterparty: 'Sklep' })
const p2 = tx('2026-10-03', -zl(30), { categoryId: GROCERIES, refundable: true, memberId: MAMA, counterparty: 'Sklep' })
const pay = tx('2026-10-10', zl(100), {
  kind: 'income',
  categoryId: null,
  memberId: TATA,
  counterparty: 'Tata',
  splits: [
    { id: nextId(), amount: zl(30), categoryId: null, refundable: false, memberId: MAMA, advance: false, note: '' },
    { id: nextId(), amount: zl(20), categoryId: null, refundable: false, memberId: MAMA, advance: false, note: '' }
  ]
})

it('DOM-4: edytor (moreSureCovers) wiąże zakup P – suma części Mamy 50 zł (stan wyjściowy)', () => {
  const now = input([p, p2, pay])
  const byId = new Map(now.transactions.map((t) => [t.id, t]))
  const editor = moreSureCovers(pay, householdBefore(now, pay, TODAY), householdOf(now, TODAY), (id) => byId.get(id))
  expect(editor?.covers).toEqual([p.id])
})

it.fails('DOM-4: import / szybki wpis (linkRepayments) wiąże ten sam zakup co edytor – każda osoba osobno (repaymentSharesByMember)', () => {
  const now = input([p, p2, pay])
  const links = linkRepayments(now, new Set([pay.id]), TODAY)
  expect(links.get(pay.id)?.covers).toEqual([p.id])
})
