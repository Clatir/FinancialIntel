// DOM-2 (correctness review 22.12.2026): the ledger just before an operation (`householdBefore`) cut the later operations
// off the list – also a later purchase an earlier payment named (D94) – so the payment repaid the old purchases instead of
// holding its money for the later one: the editor, the import, the quick entry and „Spłać” saw another debt than the
// engine. Now the later ones are known (their purchases), only not counted.
import { describe, expect, it } from 'vitest'
import { householdBefore, householdOf, type FleetInput } from '../../src/shared/calc/fleet'
import { balanceOf } from '../../src/shared/calc/household'
import { choicesForRepayment, linkRepayments } from '../../src/shared/calc/repayments'
import { createDefaultSettings } from '../../src/shared/defaults'
import { balanceSchema, defaultCategoryId, MBANK_ACCOUNT_ID, monthPlanSchema, SCHEMA_VERSION, transactionSchema, type HouseholdMember, type Settings, type Transaction } from '../../src/shared/schema'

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

describe('DOM-2: księga „przed operacją” jak silnik tuż przed nią – rezerwacja na późniejszy zakup (D94) zostaje', () => {
  it('silnik tuż przed 10.10 – Mama ma oddać 30 zł, A otwarte na 30 zł, zaliczka 80 zł na F (stan wyjściowy)', () => {
    const engine = householdOf(input(all), TODAY, '2026-10-09')
    expect(balanceOf(engine, MAMA)).toMatchObject({ owed: zl(30), deposit: zl(80), open: [{ txId: a.id, amount: zl(30) }] })
  })

  it('householdBefore dla wpłaty z 10.10 pokazuje ten sam dług co silnik tuż przed nią', () => {
    const before = householdBefore(input(all), second, TODAY)
    expect(balanceOf(before, MAMA)).toMatchObject({ owed: zl(30), deposit: zl(80), open: [{ txId: a.id, amount: zl(30) }] })
    // The editor lists A, open for 30 zł (before: „Mama nie ma zakupów do oddania”); F – paid by the advance held for it.
    expect(choicesForRepayment(before, householdOf(input(all), TODAY), second, MAMA)).toEqual([{ txId: a.id, date: '2026-10-02', amount: zl(30) }])
  })

  it('import wiąże wpłatę 30 zł z 10.10 z otwartym na 30 zł zakupem A', () => {
    const links = linkRepayments(input(all), new Set([second.id]), TODAY)
    expect(links.get(second.id)?.covers).toEqual([a.id])
  })

  it('tuż przed samym zakupem F: zaliczka 80 zł czeka na niego, jak w silniku dzień wcześniej; operacje tego samego dnia po nim nie liczą się', () => {
    const sameDay = paid('2026-10-20', 10, { createdAt: '2026-01-02T00:00:00.000Z' })
    const list = [...all, sameDay]
    expect(balanceOf(householdBefore(input(list), f, TODAY), MAMA)).toMatchObject({ owed: 0, deposit: zl(80) })
    expect(balanceOf(householdOf(input(list), TODAY, '2026-10-19'), MAMA)).toMatchObject({ owed: 0, deposit: zl(80) })
    // The operation of the same day after F (created later) – counted just before it only from its own place on.
    expect(balanceOf(householdBefore(input(list), sameDay, TODAY), MAMA)).toMatchObject({ owed: 0, deposit: 0 })
  })
})
