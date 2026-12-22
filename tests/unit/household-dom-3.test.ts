// DOM-3 (correctness review 22.12.2026, D139): moving „Rozliczenia od” keeps a member's debt and advance apart (both fields
// of the opening balance), never one paid from the other. Before: `rebaseOpenings` wrote the net (deposit − owed) – since
// AF-16 / T354 a member may have both (an explicit advance skips the debt – D99 S4), so the debt went silently.
import { describe, expect, it } from 'vitest'
import { householdOf, openingIdsOf, rebaseOpenings, type FleetInput } from '../../src/shared/calc/fleet'
import { balanceOf } from '../../src/shared/calc/household'
import { createDefaultSettings } from '../../src/shared/defaults'
import { balanceSchema, defaultCategoryId, MBANK_ACCOUNT_ID, monthPlanSchema, SCHEMA_VERSION, transactionSchema, type HouseholdMember, type MemberOpening, type Settings, type Transaction } from '../../src/shared/schema'

const zl = (v: number) => Math.round(v * 100)
const AT = '2026-01-01T00:00:00.000Z'
let seq = 0
const nextId = () => `01KD0M3000000000000000${String(++seq).padStart(4, '0')}`
const GROCERIES = defaultCategoryId(1, 1)
const MAMA = `01KMEM${'0'.repeat(19)}1`
const TODAY = '2026-11-05'
const member = (id: string, name: string, opening: MemberOpening = { owed: 0, deposit: 0 }): HouseholdMember => ({ id, name, bankNames: [], inflow: 'ask', archived: false, via: null, opening })
const tx = (date: string, amount: number, over: Partial<Transaction> = {}): Transaction =>
  transactionSchema.parse({ schemaVersion: SCHEMA_VERSION, id: nextId(), createdAt: AT, updatedAt: AT, date, accountId: MBANK_ACCOUNT_ID, amount, ...over })

function settings(since?: string | null, opening?: MemberOpening): Settings {
  const s = createDefaultSettings(AT).settings
  return {
    ...s,
    budget: { start: '2026-10-01', initial: { shields: zl(12640), hull: zl(15000), goals: {} } },
    household: { members: [...s.household.members, member(MAMA, 'Mama', opening)], ...(since !== undefined ? { since } : {}) }
  }
}
const input = (transactions: Transaction[], since?: string | null, opening?: MemberOpening): FleetInput => ({
  settings: settings(since, opening),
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
const openingOf = (at: FleetInput) => at.settings.household.members.find((m) => m.id === MAMA)!.opening
const mama = (at: FleetInput) => balanceOf(householdOf(at, TODAY), MAMA)

// Mama's purchase 50 zł (05.10), then her 100 zł „zaliczka na przyszłość” (10.10 – D99 S4: it skips her debt).
const purchase = tx('2026-10-05', -zl(50), { categoryId: GROCERIES, refundable: true, memberId: MAMA, counterparty: 'Sklep' })
const advance = tx('2026-10-10', zl(100), { kind: 'income', categoryId: null, memberId: MAMA, advance: true, inflowKind: 'advance', counterparty: 'Mama' })

describe('DOM-3 (D139): zmiana „Rozliczenia od” zachowuje dług i zaliczkę osoby osobno', () => {
  it('przed zmianą daty – Mama ma oddać 50 zł i ma zaliczkę 100 zł naraz (stan wyjściowy, T354)', () => {
    const now = input([purchase, advance])
    const ledger = householdOf(now, TODAY)
    expect(balanceOf(ledger, MAMA)).toMatchObject({ owed: zl(50), deposit: zl(100) })
    expect(ledger.skipped.map((s) => s.memberId)).toEqual([MAMA])
  })

  it('„Rozliczenia od” 01.11 – saldo na start Mamy zachowuje dług 50 zł i zaliczkę 100 zł', () => {
    const now = input([purchase, advance])
    expect(rebaseOpenings(now, TODAY, '2026-11-01')?.get(MAMA)).toEqual({ owed: zl(50), deposit: zl(100), since: '2026-10-05' })
    // Moving the settlements' start settles nothing: the same debt and the same advance as before.
    expect(mama(move(now, '2026-11-01'))).toMatchObject({ owed: zl(50), deposit: zl(100) })
  })

  it('tam i z powrotem: 01.11 → 15.10 → start budżetu – za każdym razem ten sam dług i ta sama zaliczka', () => {
    const now = input([purchase, advance])
    const nov = move(now, '2026-11-01')
    const oct15 = move(nov, '2026-10-15')
    // Earlier: the balance on 14.10 as the operations make it – both parts (before D139: { owed: 0, deposit: 50 }).
    expect(openingOf(oct15)).toEqual({ owed: zl(50), deposit: zl(100), since: '2026-10-05' })
    expect(mama(oct15)).toMatchObject({ owed: zl(50), deposit: zl(100) })
    const start = move(oct15, null)
    expect(openingOf(start)).toEqual({ owed: 0, deposit: 0, since: null })
    expect(mama(start)).toMatchObject({ owed: zl(50), deposit: zl(100) })
  })

  it('wcześniej z częścią wpisaną ręcznie: dopisany dług zostaje przy długu, zaliczka przy zaliczce', () => {
    // From 01.11 with 30 zł more typed to her debt (a purchase from before the operations).
    const typed = input([purchase, advance], '2026-11-01', { owed: zl(80), deposit: zl(100), since: null })
    expect(openingOf(move(typed, '2026-10-15'))).toEqual({ owed: zl(80), deposit: zl(100), since: '2026-10-05' })
    expect(mama(move(typed, '2026-10-15'))).toMatchObject({ owed: zl(80), deposit: zl(100) })
  })

  it('saldo na start zapisane dawniej jako różnica (zaliczka 50 zł) – wcześniej ta sama różnica, nic nie przybywa', () => {
    const netted = input([purchase, advance], '2026-11-01', { owed: 0, deposit: zl(50), since: null })
    // To the budget's start: both parts below zero – the net is all there is (the operations count again).
    expect(openingOf(move(netted, null))).toEqual({ owed: 0, deposit: 0, since: null })
    expect(mama(move(netted, null))).toMatchObject({ owed: zl(50), deposit: zl(100) })
    // To 15.10: the debt of the operations less what was netted, the advance the rest.
    expect(openingOf(move(netted, '2026-10-15'))).toEqual({ owed: 0, deposit: zl(50), since: null })
    expect(mama(move(netted, '2026-10-15'))).toMatchObject({ owed: 0, deposit: zl(50) })
  })
})
