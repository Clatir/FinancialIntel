// bug DOM-5: zwrot towaru domownika jako dodatnia linia paragonu z ujemną sumą – silnik spłaca nim dług, ale repaymentShares go nie widzi (brak wskazania zakupu)
import { expect, it } from 'vitest'
import { householdOf, type FleetInput } from '../../../src/shared/calc/fleet'
import { balanceOf, purchaseOf } from '../../../src/shared/calc/household'
import { linkRepayments, repaymentShares } from '../../../src/shared/calc/repayments'
import { createDefaultSettings } from '../../../src/shared/defaults'
import { balanceSchema, defaultCategoryId, MBANK_ACCOUNT_ID, monthPlanSchema, SCHEMA_VERSION, transactionSchema, type HouseholdMember, type Settings, type Transaction } from '../../../src/shared/schema'

const zl = (v: number) => Math.round(v * 100)
const AT = '2026-01-01T00:00:00.000Z'
let seq = 0
const nextId = () => `01KD0M5000000000000000${String(++seq).padStart(4, '0')}`
const GROCERIES = defaultCategoryId(1, 1)
const MAMA = `01KMEM${'0'.repeat(19)}1`
const TODAY = '2026-10-20'
const member = (id: string, name: string): HouseholdMember => ({ id, name, bankNames: [], inflow: 'ask', archived: false, via: null, opening: { owed: 0, deposit: 0 } })
const tx = (date: string, amount: number, over: Partial<Transaction> = {}): Transaction =>
  transactionSchema.parse({ schemaVersion: SCHEMA_VERSION, id: nextId(), createdAt: AT, updatedAt: AT, date, accountId: MBANK_ACCOUNT_ID, amount, ...over })

function settings(): Settings {
  const s = createDefaultSettings(AT).settings
  return {
    ...s,
    budget: { start: '2026-10-01', initial: { shields: zl(12640), hull: zl(15000), goals: {} } },
    household: { members: [...s.household.members, member(MAMA, 'Mama')], assignFrom: null }
  }
}
const input = (transactions: Transaction[]): FleetInput => ({
  settings: settings(),
  balances: [balanceSchema.parse({ schemaVersion: SCHEMA_VERSION, id: nextId(), createdAt: AT, updatedAt: AT, date: '2026-10-01', accountId: MBANK_ACCOUNT_ID, kind: 'opening', amount: zl(27640) })],
  months: [monthPlanSchema.parse({ schemaVersion: SCHEMA_VERSION, id: nextId(), createdAt: AT, updatedAt: AT, month: '2026-10', salary: zl(4000) })],
  transactions,
  now: '2026-10-20T12:00:00+02:00'
})

// Mama's purchase P 50 zł at „Sklep”; later a receipt there of −80 zł: my line −100 zł, Mama's +20 zł (her goods returned).
const p = tx('2026-10-02', -zl(50), { categoryId: GROCERIES, refundable: true, memberId: MAMA, counterparty: 'Sklep' })
const receipt = tx('2026-10-10', -zl(80), {
  categoryId: GROCERIES,
  counterparty: 'Sklep',
  splits: [
    { id: nextId(), amount: -zl(100), categoryId: GROCERIES, refundable: false, memberId: null, advance: false, note: '' },
    { id: nextId(), amount: zl(20), categoryId: GROCERIES, refundable: true, memberId: MAMA, advance: false, note: '' }
  ]
})

it('DOM-5: silnik czyta linię +20 zł jako zwrot towaru Mamy – spłaca jej dług, czeka na przypisanie (stan wyjściowy)', () => {
  const ledger = householdOf(input([p, receipt]), TODAY)
  expect(balanceOf(ledger, MAMA)).toMatchObject({ owed: zl(30), unassigned: [{ txId: receipt.id, amount: zl(20) }] })
  expect(purchaseOf(ledger, p.id)?.paid).toBe(0)
})

it.fails('DOM-5: repaymentShares widzi zwrot towaru Mamy w paragonie z ujemną sumą (jak silnik)', () => {
  expect(repaymentShares(receipt)).toEqual([{ memberId: MAMA, amount: zl(20), isReturn: true }])
})

it.fails('DOM-5: szybki wpis / import (linkRepayments) wiąże zwrot z jedynym otwartym zakupem Mamy w tym sklepie', () => {
  const links = linkRepayments(input([p, receipt]), new Set([receipt.id]), TODAY)
  expect(links.get(receipt.id)?.covers).toEqual([p.id])
})
