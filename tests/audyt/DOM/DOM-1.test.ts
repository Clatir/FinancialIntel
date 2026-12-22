// bug DOM-1: wskazanie salda na start jednej osoby (bez coversOpeningMembers) spłaca saldo na start innej osoby z jej jawnej zaliczki
import { expect, it } from 'vitest'
import { householdOf, type FleetInput } from '../../../src/shared/calc/fleet'
import { balanceOf, settleHousehold } from '../../../src/shared/calc/household'
import { linkRepayments, withNamed } from '../../../src/shared/calc/repayments'
import { createDefaultSettings } from '../../../src/shared/defaults'
import { balanceSchema, MBANK_ACCOUNT_ID, monthPlanSchema, SCHEMA_VERSION, transactionSchema, type HouseholdMember, type Settings, type Transaction } from '../../../src/shared/schema'

const zl = (v: number) => Math.round(v * 100)
const AT = '2026-01-01T00:00:00.000Z'
let seq = 0
const nextId = () => `01KD0M1000000000000000${String(++seq).padStart(4, '0')}`
const MAMA = `01KMEM${'0'.repeat(19)}1`
const TATA = `01KMEM${'0'.repeat(19)}2`
const TODAY = '2026-10-20'
const member = (id: string, name: string, opening: { owed: number; deposit: number }): HouseholdMember => ({ id, name, bankNames: [], inflow: 'ask', archived: false, via: null, opening })
const tx = (date: string, amount: number, over: Partial<Transaction> = {}): Transaction =>
  transactionSchema.parse({ schemaVersion: SCHEMA_VERSION, id: nextId(), createdAt: AT, updatedAt: AT, date, accountId: MBANK_ACCOUNT_ID, amount, ...over })

function settings(): Settings {
  const s = createDefaultSettings(AT).settings
  return {
    ...s,
    budget: { start: '2026-10-01', initial: { shields: zl(12640), hull: zl(15000), goals: {} } },
    household: { members: [...s.household.members, member(MAMA, 'Mama', { owed: zl(50), deposit: 0 }), member(TATA, 'Tata', { owed: zl(200), deposit: 0 })], since: '2026-10-01', assignFrom: null }
  }
}
const input = (transactions: Transaction[]): FleetInput => ({
  settings: settings(),
  balances: [balanceSchema.parse({ schemaVersion: SCHEMA_VERSION, id: nextId(), createdAt: AT, updatedAt: AT, date: '2026-10-01', accountId: MBANK_ACCOUNT_ID, kind: 'opening', amount: zl(27640) })],
  months: [monthPlanSchema.parse({ schemaVersion: SCHEMA_VERSION, id: nextId(), createdAt: AT, updatedAt: AT, month: '2026-10', salary: zl(4000) })],
  transactions,
  now: '2026-10-20T12:00:00+02:00'
})

// Tata's transfer 500 zł: a line of Mama's 100 zł „zaliczka na przyszłość” (D99 S4 – it skips her debt), the rest Tata's.
const transfer = () =>
  tx('2026-10-10', zl(500), {
    kind: 'income',
    categoryId: null,
    memberId: TATA,
    counterparty: 'Tata',
    splits: [{ id: nextId(), amount: zl(100), categoryId: null, refundable: false, memberId: MAMA, advance: true, inflowKind: 'advance', note: '' }]
  })

it('DOM-1: przed wskazaniem – Mama ma oddać 50 zł, zaliczka 100 zł, pytanie AP-4 (stan wyjściowy)', () => {
  const t = transfer()
  const ledger = householdOf(input([t]), TODAY)
  expect(balanceOf(ledger, MAMA)).toMatchObject({ owed: zl(50), deposit: zl(100) })
  expect(ledger.skipped.map((s) => s.memberId)).toEqual([MAMA])
})

it.fails('DOM-1: edytor – zaznaczenie salda na start Taty nie spłaca salda na start Mamy z jej jawnej zaliczki', () => {
  const t = transfer()
  const named = { ...t, ...withNamed(t, `opening:${TATA}`, true) } as Transaction
  const ledger = householdOf(input([named]), TODAY)
  expect(balanceOf(ledger, TATA).owed).toBe(0)
  // Only Tata's opening balance was ticked (Mama's part is an advance – the editor offers her nothing).
  expect(balanceOf(ledger, MAMA)).toMatchObject({ owed: zl(50), deposit: zl(100) })
  expect(ledger.skipped.map((s) => s.memberId)).toEqual([MAMA])
})

it.fails('DOM-1: import / szybki wpis (linkRepayments) – saldo na start Taty nie spłaca salda na start Mamy z jej zaliczki', () => {
  const t = transfer()
  const links = linkRepayments(input([t]), new Set([t.id]), TODAY)
  const fields = links.get(t.id)
  expect(fields).toBeDefined()
  const linked = { ...t, ...fields } as Transaction
  const ledger = householdOf(input([linked]), TODAY)
  expect(balanceOf(ledger, TATA).owed).toBe(0)
  expect(balanceOf(ledger, MAMA)).toMatchObject({ owed: zl(50), deposit: zl(100) })
  expect(ledger.skipped.map((s) => s.memberId)).toEqual([MAMA])
})

it.fails('DOM-1: wspólny zakup wskazany przez Tatę nie jest spłacany jawną zaliczką Mamy', () => {
  const joint = tx('2026-10-05', -zl(100), {
    counterparty: 'Sklep',
    splits: [
      { id: nextId(), amount: -zl(50), categoryId: null, refundable: true, memberId: MAMA, advance: false, note: '' },
      { id: nextId(), amount: -zl(50), categoryId: null, refundable: true, memberId: TATA, advance: false, note: '' }
    ]
  })
  const t = transfer()
  const named = { ...t, ...withNamed(t, joint.id, true) } as Transaction
  const ledger = settleHousehold([joint, named], { assignFrom: null })
  expect(balanceOf(ledger, TATA).owed).toBe(0)
  // Mama's part of the purchase stays owed – her line is an advance for the future.
  expect(balanceOf(ledger, MAMA)).toMatchObject({ owed: zl(50), deposit: zl(100) })
})
