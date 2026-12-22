// bug DOM-3: zmiana „Rozliczenia od” na późniejszą datę zapisuje saldo netto (deposit − owed) – dług osoby znika w jej zaliczce
import { expect, it } from 'vitest'
import { householdOf, openingIdsOf, rebaseOpenings, type FleetInput } from '../../../src/shared/calc/fleet'
import { balanceOf } from '../../../src/shared/calc/household'
import { createDefaultSettings } from '../../../src/shared/defaults'
import { balanceSchema, defaultCategoryId, MBANK_ACCOUNT_ID, monthPlanSchema, SCHEMA_VERSION, transactionSchema, type HouseholdMember, type Settings, type Transaction } from '../../../src/shared/schema'

const zl = (v: number) => Math.round(v * 100)
const AT = '2026-01-01T00:00:00.000Z'
let seq = 0
const nextId = () => `01KD0M3000000000000000${String(++seq).padStart(4, '0')}`
const GROCERIES = defaultCategoryId(1, 1)
const MAMA = `01KMEM${'0'.repeat(19)}1`
const TODAY = '2026-11-05'
const member = (id: string, name: string): HouseholdMember => ({ id, name, bankNames: [], inflow: 'ask', archived: false, via: null, opening: { owed: 0, deposit: 0 } })
const tx = (date: string, amount: number, over: Partial<Transaction> = {}): Transaction =>
  transactionSchema.parse({ schemaVersion: SCHEMA_VERSION, id: nextId(), createdAt: AT, updatedAt: AT, date, accountId: MBANK_ACCOUNT_ID, amount, ...over })

function settings(): Settings {
  const s = createDefaultSettings(AT).settings
  return {
    ...s,
    budget: { start: '2026-10-01', initial: { shields: zl(12640), hull: zl(15000), goals: {} } },
    household: { members: [...s.household.members, member(MAMA, 'Mama')] }
  }
}
const input = (transactions: Transaction[]): FleetInput => ({
  settings: settings(),
  balances: [balanceSchema.parse({ schemaVersion: SCHEMA_VERSION, id: nextId(), createdAt: AT, updatedAt: AT, date: '2026-10-01', accountId: MBANK_ACCOUNT_ID, kind: 'opening', amount: zl(27640) })],
  months: ['2026-10', '2026-11'].map((month) => monthPlanSchema.parse({ schemaVersion: SCHEMA_VERSION, id: nextId(), createdAt: AT, updatedAt: AT, month, salary: zl(4000) })),
  transactions,
  now: '2026-11-05T12:00:00+01:00'
})

/** What `setHouseholdSince` writes (`features/household/actions.ts`): the start, the operations its balances take in, the balances. */
function move(at: FleetInput, to: string | null): FleetInput {
  const openings = rebaseOpenings(at, TODAY, to)
  const openingIds = openingIdsOf(at, TODAY, to)
  const h = at.settings.household
  return { ...at, settings: { ...at.settings, household: { ...h, since: to, openingIds, members: h.members.map((m) => (openings?.has(m.id) ? { ...m, opening: openings.get(m.id)! } : m)) } } }
}

// Mama's purchase 50 zł (05.10), then her 100 zł „zaliczka na przyszłość” (10.10 – D99 S4: it skips her debt).
const purchase = tx('2026-10-05', -zl(50), { categoryId: GROCERIES, refundable: true, memberId: MAMA, counterparty: 'Sklep' })
const advance = tx('2026-10-10', zl(100), { kind: 'income', categoryId: null, memberId: MAMA, advance: true, inflowKind: 'advance', counterparty: 'Mama' })

it('DOM-3: przed zmianą daty – Mama ma oddać 50 zł i ma zaliczkę 100 zł naraz (stan wyjściowy, T354)', () => {
  const now = input([purchase, advance])
  const ledger = householdOf(now, TODAY)
  expect(balanceOf(ledger, MAMA)).toMatchObject({ owed: zl(50), deposit: zl(100) })
  expect(ledger.skipped.map((s) => s.memberId)).toEqual([MAMA])
})

it.fails('DOM-3: „Rozliczenia od” 01.11 – saldo na start Mamy zachowuje dług 50 zł i zaliczkę 100 zł', () => {
  const now = input([purchase, advance])
  expect(rebaseOpenings(now, TODAY, '2026-11-01')?.get(MAMA)).toMatchObject({ owed: zl(50), deposit: zl(100) })
  const after = householdOf(move(now, '2026-11-01'), TODAY)
  // Moving the settlements' start settles nothing: the same debt and the same advance as before.
  expect(balanceOf(after, MAMA)).toMatchObject({ owed: zl(50), deposit: zl(100) })
})
