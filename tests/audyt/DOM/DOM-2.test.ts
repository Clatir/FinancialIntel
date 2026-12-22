// bug DOM-2: księga „przed operacją” (householdBefore) gubi rezerwację wcześniejszej wpłaty na późniejszy zakup (D94) – inny dług niż w silniku
import { expect, it } from 'vitest'
import { householdBefore, householdOf, type FleetInput } from '../../../src/shared/calc/fleet'
import { balanceOf } from '../../../src/shared/calc/household'
import { linkRepayments } from '../../../src/shared/calc/repayments'
import { createDefaultSettings } from '../../../src/shared/defaults'
import { balanceSchema, defaultCategoryId, MBANK_ACCOUNT_ID, monthPlanSchema, SCHEMA_VERSION, transactionSchema, type HouseholdMember, type Settings, type Transaction } from '../../../src/shared/schema'

const zl = (v: number) => Math.round(v * 100)
const AT = '2026-01-01T00:00:00.000Z'
let seq = 0
const nextId = () => `01KD0M2000000000000000${String(++seq).padStart(4, '0')}`
const GROCERIES = defaultCategoryId(1, 1)
const MAMA = `01KMEM${'0'.repeat(19)}1`
const TODAY = '2026-10-25'
const member = (id: string, name: string): HouseholdMember => ({ id, name, bankNames: [], inflow: 'ask', archived: false, via: null, opening: { owed: 0, deposit: 0 } })
const tx = (date: string, amount: number, over: Partial<Transaction> = {}): Transaction =>
  transactionSchema.parse({ schemaVersion: SCHEMA_VERSION, id: nextId(), createdAt: AT, updatedAt: AT, date, accountId: MBANK_ACCOUNT_ID, amount, ...over })
const bought = (date: string, amount: number, over: Partial<Transaction> = {}) => tx(date, -zl(amount), { categoryId: GROCERIES, refundable: true, memberId: MAMA, counterparty: 'Sklep', ...over })
const paid = (date: string, amount: number, over: Partial<Transaction> = {}) => tx(date, zl(amount), { kind: 'income', categoryId: null, memberId: MAMA, counterparty: 'Mama', ...over })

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
  now: '2026-10-25T12:00:00+02:00'
})

// A 50 zł (02.10); 100 zł (05.10) naming the later F and A (D94: 80 zł held for F, 20 zł pays A); 30 zł (10.10); F 80 zł (20.10).
const a = bought('2026-10-02', 50)
const f = bought('2026-10-20', 80)
const first = paid('2026-10-05', 100, { covers: [f.id, a.id] })
const second = paid('2026-10-10', 30)
const all = [a, first, second, f]

it('DOM-2: silnik tuż przed 10.10 – Mama ma oddać 30 zł, A otwarte na 30 zł, zaliczka 80 zł na F (stan wyjściowy)', () => {
  const engine = householdOf(input(all), TODAY, '2026-10-09')
  expect(balanceOf(engine, MAMA)).toMatchObject({ owed: zl(30), deposit: zl(80), open: [{ txId: a.id, amount: zl(30) }] })
})

it.fails('DOM-2: householdBefore dla wpłaty z 10.10 pokazuje ten sam dług co silnik tuż przed nią', () => {
  const before = householdBefore(input(all), second, TODAY)
  expect(balanceOf(before, MAMA)).toMatchObject({ owed: zl(30), deposit: zl(80), open: [{ txId: a.id, amount: zl(30) }] })
})

it.fails('DOM-2: import wiąże wpłatę 30 zł z 10.10 z otwartym na 30 zł zakupem A', () => {
  const links = linkRepayments(input(all), new Set([second.id]), TODAY)
  expect(links.get(second.id)?.covers).toEqual([a.id])
})
