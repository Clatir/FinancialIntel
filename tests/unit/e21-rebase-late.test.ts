// E2-1 (review of 1.24.0, G1-4 – T624): the settlements' start moved earlier with an operation „outside the opening
// balances” (B14, T159) dated before the new start. The first three cases are the reviewer's probe
// (docs/przeglad-1.24.0/proby/E2/_proba-E2-rebase-late) – they failed on 1.24.0: the debt 100 zł → 0, the advance 200 zł
// → the shields, nothing back after returning to the old date.
import { describe, expect, it } from 'vitest'
import { computeFleet, layersSum, openingIdsOf, rebaseOpenings, type FleetInput, type FleetState } from '@shared/calc/fleet'
import { createDefaultSettings } from '@shared/defaults'
import { balanceSchema, defaultCategoryId, MBANK_ACCOUNT_ID, monthPlanSchema, SCHEMA_VERSION, transactionSchema, type HouseholdMember, type MemberOpening, type Settings, type Transaction } from '@shared/schema'

const zl = (v: number) => Math.round(v * 100)
const AT = '2026-01-01T00:00:00.000Z'
let seq = 0
const nextId = () => `01K1000000000000000000${String(++seq).padStart(4, '0')}`
const base = () => ({ schemaVersion: SCHEMA_VERSION, id: nextId(), createdAt: AT, updatedAt: AT })
const GROCERIES = defaultCategoryId(1, 1)
const MAMA = `01KMEM${'0'.repeat(19)}1`
const TATA = `01KMEM${'0'.repeat(19)}2`
const NOW = '2026-10-20T12:00:00+02:00'
const TODAY = '2026-10-20'
const member = (id: string, name: string, over: Partial<HouseholdMember> = {}): HouseholdMember => ({ id, name, bankNames: [], inflow: 'ask', archived: false, via: null, opening: { owed: 0, deposit: 0 }, ...over })
const tx = (date: string, amount: number, over: Partial<Transaction> = {}): Transaction => transactionSchema.parse({ ...base(), date, accountId: MBANK_ACCOUNT_ID, amount, ...over })

function settings(): Settings {
  const s = createDefaultSettings(AT).settings
  return {
    ...s,
    budget: { start: '2026-10-01', initial: { shields: zl(12640), hull: zl(15000), goals: {} } },
    layers: { ...s.layers, assumedCosts: zl(3650) },
    household: { members: [...s.household.members, member(MAMA, 'Mama', { inflow: 'advance' }), member(TATA, 'Tata', { inflow: 'advance' })] }
  }
}
function fleet(transactions: Transaction[], over: Partial<FleetInput> = {}): FleetState {
  const state = computeFleet({
    settings: settings(),
    balances: [balanceSchema.parse({ ...base(), date: '2026-10-01', accountId: MBANK_ACCOUNT_ID, kind: 'opening', amount: zl(27640) })],
    months: [monthPlanSchema.parse({ ...base(), month: '2026-10', salary: zl(4000) })],
    transactions,
    now: NOW,
    ...over
  })
  // The invariant (silnik.md): the layers hold exactly the accounts' money – on every state of these cases.
  expect(layersSum(state)).toBe(state.total)
  return state
}
const since = '2026-10-15'
const late = (date: string, amount: number, who = MAMA) => tx(date, -zl(amount), { categoryId: GROCERIES, refundable: true, memberId: who })
const advance = (date: string, amount: number, who = MAMA) => tx(date, zl(amount), { kind: 'income', memberId: who, advance: true })
const input = (txs: Transaction[], openingIds: string[] | undefined, opening = { owed: 0, deposit: 0 }, from: string | null = since): Partial<FleetInput> => {
  const s = settings()
  return { settings: { ...s, household: { ...s.household, since: from, openingIds, members: s.household.members.map((m) => (m.id === MAMA ? { ...m, opening } : m)) } }, transactions: txs }
}
const owed = (s: FleetState) => s.receivables.members.find((m) => m.memberId === MAMA)?.owed ?? 0
const dep = (s: FleetState) => s.household.members.find((m) => m.memberId === MAMA)?.deposit ?? 0

/** What `setHouseholdSince` writes (`features/household/actions.ts`): the start, the operations its balances take in, the balances. */
function move(at: Partial<FleetInput>, to: string | null): Partial<FleetInput> {
  const now = at as FleetInput
  const openings = rebaseOpenings(now, TODAY, to)
  const openingIds = openingIdsOf(now, TODAY, to)
  const h = now.settings.household
  return { ...at, settings: { ...now.settings, household: { ...h, since: to, openingIds, members: h.members.map((m) => (openings?.has(m.id) ? { ...m, opening: openings.get(m.id)! } : m)) } } }
}
/**
 * The money of a state – the layers, the accounts, each member's balance (not which purchase a debt is listed under);
 * `dated` – with the day of the oldest purchase of a debt (N41: a part typed by hand has none – it moves with the start).
 */
const money = (s: FleetState, dated = true) => ({
  total: s.total,
  layers: layersSum(s),
  shields: s.shields.amount,
  hull: s.hull.amount,
  energy: s.energy,
  deposit: s.deposit,
  loot: s.loot.amount,
  house: s.receivables.house,
  members: s.receivables.members
    .map((m) => ({ memberId: m.memberId, owed: m.owed, deposit: m.deposit, ...(dated ? { since: m.since } : {}) }))
    .sort((a, b) => a.memberId.localeCompare(b.memberId))
})
const opening = (at: Partial<FleetInput>, id = MAMA): MemberOpening => at.settings!.household.members.find((m) => m.id === id)!.opening

describe('E2-1 (próba recenzenta): wcześniejsza data rozliczeń a operacja „spoza sald” sprzed nowej daty', () => {
  it('zakup dopisany później z 03.10, rozliczenia 15.10 → 05.10 (jak setHouseholdSince): dług Mamy nie znika', () => {
    const t = late('2026-10-03', 100)
    const now = input([t], [])
    const before = fleet([], now)
    expect(owed(before)).toBe(zl(100))
    const rebased = rebaseOpenings(now as FleetInput, TODAY, '2026-10-05')
    const ids = openingIdsOf(now as FleetInput, TODAY, '2026-10-05')
    // The balance on the new start never took it in – it stays off the list and counts right after it, as before.
    expect(ids).toEqual([])
    const after = fleet([], input([t], ids, rebased?.get(MAMA) ?? { owed: 0, deposit: 0 }, '2026-10-05'))
    expect(owed(after)).toBe(zl(100))
    expect(after.household.late).toEqual([t.id])
    expect(after.shields.amount).toBe(before.shields.amount)
  })

  it('zaliczka dopisana później z 03.10 (200 zł), rozliczenia 15.10 → 05.10: zaliczka Mamy nie przechodzi do osłon', () => {
    const t = advance('2026-10-03', 200)
    const now = input([t], [])
    const before = fleet([], now)
    expect(dep(before)).toBe(zl(200))
    const rebased = rebaseOpenings(now as FleetInput, TODAY, '2026-10-05')
    const ids = openingIdsOf(now as FleetInput, TODAY, '2026-10-05')
    const after = fleet([], input([t], ids, rebased?.get(MAMA) ?? { owed: 0, deposit: 0 }, '2026-10-05'))
    expect(dep(after)).toBe(zl(200))
    expect(after.deposit).toBe(before.deposit)
    expect(after.shields.amount).toBe(before.shields.amount)
  })

  it('powrót do 15.10 po zmianie na 05.10 przywraca dług (operacja nie trafia na listę sald)', () => {
    const t = late('2026-10-03', 100)
    const first = input([t], [])
    const ids05 = openingIdsOf(first as FleetInput, TODAY, '2026-10-05')
    const open05 = rebaseOpenings(first as FleetInput, TODAY, '2026-10-05')?.get(MAMA) ?? { owed: 0, deposit: 0 }
    const at05 = input([t], ids05, open05, '2026-10-05')
    const back = rebaseOpenings(at05 as FleetInput, TODAY, '2026-10-15')
    const ids15 = openingIdsOf(at05 as FleetInput, TODAY, '2026-10-15')
    const again = fleet([], input([t], ids15, back?.get(MAMA) ?? open05, '2026-10-15'))
    expect(owed(again)).toBe(zl(100))
  })
})

describe('E2-1: wcześniej i z powrotem – ten sam stan pieniędzy (T624)', () => {
  it('zakup spoza sald: 15.10 → 05.10 → 15.10 – warstwy, salda kont i dług Mamy (z datą zakupu) jak przed zmianą', () => {
    const t = late('2026-10-03', 100)
    const start = input([t], [])
    const before = money(fleet([], start))
    expect(before.members.find((m) => m.memberId === MAMA)).toEqual({ memberId: MAMA, owed: zl(100), deposit: 0, since: '2026-10-03' })
    const earlier = move(start, '2026-10-05')
    expect(money(fleet([], earlier))).toEqual(before)
    const back = move(earlier, since)
    expect(money(fleet([], back))).toEqual(before)
    // The later start takes the operation in (T132): its balance holds the debt, dated by the purchase (N41).
    expect(opening(back)).toEqual({ owed: zl(100), deposit: 0, since: '2026-10-03' })
    expect(back.settings!.household.openingIds).toEqual([t.id])
    expect(fleet([], back).household.late).toEqual([])
  })

  it('zaliczka spoza sald: 15.10 → 05.10 → 15.10 – depozyt Mamy i osłony jak przed zmianą', () => {
    const t = advance('2026-10-03', 200)
    const start = input([t], [])
    const before = money(fleet([], start))
    expect(before.deposit).toBe(zl(200))
    const earlier = move(start, '2026-10-05')
    expect(money(fleet([], earlier))).toEqual(before)
    expect(money(fleet([], move(earlier, since)))).toEqual(before)
  })

  it('w saldzie na start i spoza niego naraz (wpisane saldo, zakupy przed i między datami): nic nie liczy się dwa razy ani nie ginie', () => {
    // Known when 15.10 was set: a purchase of 02.10 (in the balance), Tata's of 08.10 (in the balance); typed on top 50 zł.
    const known = late('2026-10-02', 40)
    const tata = late('2026-10-08', 70, TATA)
    // Added later, dated before 15.10: Mama's purchase of 04.10, Tata's advance of 09.10.
    const lateBuy = late('2026-10-04', 100)
    const lateAdvance = advance('2026-10-09', 30, TATA)
    const s = settings()
    const start: Partial<FleetInput> = {
      settings: {
        ...s,
        household: {
          ...s.household,
          since,
          openingIds: [known.id, tata.id].sort(),
          members: s.household.members.map((m) => (m.id === MAMA ? { ...m, opening: { owed: zl(90), deposit: 0, since: '2026-10-02' } } : m.id === TATA ? { ...m, opening: { owed: zl(70), deposit: 0, since: '2026-10-08' } } : m))
        }
      },
      transactions: [known, tata, lateBuy, lateAdvance]
    }
    // Mama's typed 50 zł has no day of its own (N41) – „od startu budżetu” dates it by the budget's start: money only.
    const before = money(fleet([], start), false)
    expect(before.members.find((m) => m.memberId === MAMA)).toMatchObject({ owed: zl(190) })
    expect(before.members.find((m) => m.memberId === TATA)).toMatchObject({ owed: zl(40) })
    for (const to of ['2026-10-05', '2026-10-03', '2026-10-09', '2026-10-10', null]) {
      const earlier = move(start, to)
      expect(money(fleet([], earlier), false), `→ ${to}`).toEqual(before)
      // Off the list stays only what is still dated before the new start and was outside the balances.
      const ids = earlier.settings!.household.openingIds ?? []
      expect(ids.includes(lateBuy.id) || ids.includes(lateAdvance.id), `→ ${to}`).toBe(false)
      expect(money(fleet([], move(earlier, since)), false), `→ ${to} → 15.10`).toEqual(before)
    }
  })

  it('ta sama data jeszcze raz: lista operacji salda na start bez operacji spoza niego – nic nie znika', () => {
    const t = late('2026-10-03', 100)
    const start = input([t], [])
    expect(openingIdsOf(start as FleetInput, TODAY, since)).toEqual([])
    expect(owed(fleet([], move(start, since)))).toBe(zl(100))
    // A folder of before 1.5.0 (no list – the balances hold everything): its list as before, all of them.
    expect(openingIdsOf(input([t], undefined) as FleetInput, TODAY, since)).toEqual([t.id])
  })

  it('każdy dzień między startem budżetu a 15.10 i „od startu budżetu”: suma warstw = salda kont, dług i zaliczka zostają', () => {
    const buy = late('2026-10-03', 100)
    const adv = advance('2026-10-07', 200)
    const start = input([buy, adv], [])
    const before = money(fleet([], start))
    expect(before.members.find((m) => m.memberId === MAMA)).toMatchObject({ owed: 0, deposit: zl(100) })
    const days: Array<string | null> = [null]
    for (let d = 1; d <= 15; d++) days.push(`2026-10-${String(d).padStart(2, '0')}`)
    for (const to of days) {
      const earlier = move(start, to)
      expect(money(fleet([], earlier)), `→ ${to}`).toEqual(before)
      expect(money(fleet([], move(earlier, since))), `→ ${to} → 15.10`).toEqual(before)
    }
  })
})
