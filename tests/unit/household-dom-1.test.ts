// DOM-1 (correctness review 22.12.2026, D138): naming one person's opening balance or purchase concerns that person only –
// an explicit advance of another person in the same operation stays an advance and their debt waits with „Spłać / zostaw”
// (D99 S4). Before: the record got `coversOpening: true` without `coversOpeningMembers` (the operation counted as one
// person's – `repaymentShares` skips explicit kinds), and the ledger read it – and a jointly financed purchase in `covers` –
// as Mama's naming too: her advance paid her debt silently.
import { describe, expect, it } from 'vitest'
import { householdOf, type FleetInput } from '../../src/shared/calc/fleet'
import { balanceOf, financersOf, incomeShares, planOf, settleHousehold } from '../../src/shared/calc/household'
import { linkRepayments, repayingAdvancesOf, withNamed } from '../../src/shared/calc/repayments'
import { createDefaultSettings } from '../../src/shared/defaults'
import { balanceSchema, defaultCategoryId, MBANK_ACCOUNT_ID, monthPlanSchema, SCHEMA_VERSION, transactionSchema, type HouseholdMember, type Settings, type Transaction } from '../../src/shared/schema'

const zl = (v: number) => Math.round(v * 100)
const AT = '2026-01-01T00:00:00.000Z'
let seq = 0
const nextId = () => `01KD0M1000000000000000${String(++seq).padStart(4, '0')}`
const GROCERIES = defaultCategoryId(1, 1)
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
const advanceLine = () => ({ id: nextId(), amount: zl(100), categoryId: null, refundable: false, memberId: MAMA, advance: true, inflowKind: 'advance' as const, note: '' })
const transfer = (over: Partial<Transaction> = {}) => tx('2026-10-10', zl(500), { kind: 'income', categoryId: null, memberId: TATA, counterparty: 'Tata', splits: [advanceLine()], ...over })
// A purchase of 100 zł financed by Mama and Tata, 50 zł each.
const joint = () =>
  tx('2026-10-05', -zl(100), {
    counterparty: 'Sklep',
    splits: [
      { id: nextId(), amount: -zl(50), categoryId: null, refundable: true, memberId: MAMA, advance: false, note: '' },
      { id: nextId(), amount: -zl(50), categoryId: null, refundable: true, memberId: TATA, advance: false, note: '' }
    ]
  })

describe('DOM-1 (D138): wskazanie jednej osoby dotyczy tylko jej – jawna zaliczka innej osoby zostaje zaliczką', () => {
  it('przed wskazaniem – Mama ma oddać 50 zł, zaliczka 100 zł, pytanie „Spłać / zostaw” (stan wyjściowy)', () => {
    const ledger = householdOf(input([transfer()]), TODAY)
    expect(balanceOf(ledger, MAMA)).toMatchObject({ owed: zl(50), deposit: zl(100) })
    expect(ledger.skipped.map((s) => s.memberId)).toEqual([MAMA])
  })

  it('edytor – zaznaczenie salda na start Taty nie spłaca salda na start Mamy z jej jawnej zaliczki', () => {
    const t = transfer()
    const named = { ...t, ...withNamed(t, `opening:${TATA}`, true) } as Transaction
    // Named for Tata alone – the record says so (another computer of an older version reads it right too).
    expect(named).toMatchObject({ coversOpening: true, coversOpeningMembers: [TATA] })
    const ledger = householdOf(input([named]), TODAY)
    expect(balanceOf(ledger, TATA).owed).toBe(0)
    // Only Tata's opening balance was ticked (Mama's part is an advance – the editor offers her nothing).
    expect(balanceOf(ledger, MAMA)).toMatchObject({ owed: zl(50), deposit: zl(100) })
    expect(ledger.skipped.map((s) => s.memberId)).toEqual([MAMA])
    // Ticked off again: nothing named.
    expect(withNamed(named, `opening:${TATA}`, false)).toMatchObject({ coversOpening: undefined, coversOpeningMembers: undefined })
  })

  it('import / szybki wpis (linkRepayments) – saldo na start Taty nie spłaca salda na start Mamy z jej zaliczki', () => {
    const t = transfer()
    const links = linkRepayments(input([t]), new Set([t.id]), TODAY)
    const fields = links.get(t.id)
    expect(fields).toEqual({ covers: [], coversOpening: true, coversOpeningMembers: [TATA] })
    const linked = { ...t, ...fields } as Transaction
    const ledger = householdOf(input([linked]), TODAY)
    expect(balanceOf(ledger, TATA).owed).toBe(0)
    expect(balanceOf(ledger, MAMA)).toMatchObject({ owed: zl(50), deposit: zl(100) })
    expect(ledger.skipped.map((s) => s.memberId)).toEqual([MAMA])
  })

  it('zapis starszej wersji (saldo na start bez listy osób) czytany jak wskazanie Taty – osoby spłacającej w tej operacji', () => {
    const old = transfer({ coversOpening: true })
    const ledger = householdOf(input([old]), TODAY)
    expect(balanceOf(ledger, TATA).owed).toBe(0)
    expect(balanceOf(ledger, MAMA)).toMatchObject({ owed: zl(50), deposit: zl(100) })
    expect(ledger.skipped.map((s) => s.memberId)).toEqual([MAMA])
  })

  it('wspólny zakup wskazany przez Tatę nie jest spłacany jawną zaliczką Mamy', () => {
    const purchase = joint()
    const t = transfer()
    const named = { ...t, ...withNamed(t, purchase.id, true) } as Transaction
    const ledger = settleHousehold([purchase, named], { assignFrom: null })
    expect(balanceOf(ledger, TATA).owed).toBe(0)
    // Mama's part of the purchase stays owed – her line is an advance for the future.
    expect(balanceOf(ledger, MAMA)).toMatchObject({ owed: zl(50), deposit: zl(100) })
    expect(ledger.skipped.map((s) => s.memberId)).toEqual([MAMA])
    // The old way (no „przypisuj od”) the same – which purchases, never whose money.
    expect(balanceOf(settleHousehold([purchase, named]), MAMA)).toMatchObject({ owed: zl(50), deposit: zl(100) })
  })

  it('„Spłać” z meldunku: wtedy jej zaliczka spłaca jej dług (wspólny zakup – jej część, saldo na start)', () => {
    const purchase = joint()
    const t = transfer()
    const named = { ...t, ...withNamed(t, purchase.id, true) } as Transaction
    const now = input([purchase, named])
    // She owes her opening balance 50 zł and her part of the purchase 50 zł; her 100 zł held as her advance.
    expect(balanceOf(householdOf(now, TODAY), MAMA)).toMatchObject({ owed: zl(100), deposit: zl(100) })
    const repaid = repayingAdvancesOf(now, MAMA, {}, TODAY)
    expect(repaid.map((x) => x.id)).toEqual([named.id])
    const after = householdOf({ ...now, transactions: [purchase, repaid[0]!] }, TODAY)
    // Now her money repays: the purchase named, the rest waits to be assigned (her opening balance – „przypisuj od”).
    expect(balanceOf(after, MAMA)).toMatchObject({ owed: 0, deposit: 0, unassigned: [{ txId: named.id, amount: zl(50) }] })
    expect(after.purchases.get(purchase.id)?.find((p) => p.memberId === MAMA)).toMatchObject({ paid: zl(50) })
    expect(after.skipped).toEqual([])
  })

  it('„Spłać” z meldunku przy saldzie na start Taty: zaliczka Mamy spłaca jej dług – nic nie znika ani nie przybywa', () => {
    const t = transfer({ coversOpening: true, coversOpeningMembers: [TATA] })
    const now = input([t])
    const repaid = repayingAdvancesOf(now, MAMA, {}, TODAY)
    expect(repaid).toHaveLength(1)
    const after = householdOf({ ...now, transactions: repaid }, TODAY)
    expect(balanceOf(after, MAMA)).toMatchObject({ owed: 0, deposit: zl(50) })
    expect(balanceOf(after, TATA).owed).toBe(0)
    expect(after.skipped).toEqual([])
  })
})

describe('DOM-1 (D138): wskazania jawnego rodzaju sprzed 1.15.6 (AP-4, T350) – nadal spłacają swoje', () => {
  it('jedna osoba: jawna zaliczka ze wskazanym saldem na start spłaca je (bez listy osób)', () => {
    const own = tx('2026-10-10', zl(100), { kind: 'income', categoryId: null, memberId: MAMA, advance: true, inflowKind: 'advance', coversOpening: true })
    const ledger = householdOf(input([own]), TODAY)
    expect(balanceOf(ledger, MAMA)).toMatchObject({ owed: 0, deposit: zl(50) })
    expect(ledger.skipped).toEqual([])
  })

  it('jawna zaliczka nadawcy wskazująca jego własny zakup spłaca go także przy linii spłaty innej osoby', () => {
    const tatas = tx('2026-10-05', -zl(80), { categoryId: GROCERIES, refundable: true, memberId: TATA, counterparty: 'Sklep' })
    const mamaLine = { id: nextId(), amount: zl(50), categoryId: null, refundable: false, memberId: MAMA, advance: false, note: '' }
    const old = tx('2026-10-10', zl(300), { kind: 'income', categoryId: null, memberId: TATA, advance: true, inflowKind: 'advance', counterparty: 'Tata', splits: [mamaLine], covers: [tatas.id] })
    const ledger = settleHousehold([tatas, old], { assignFrom: null })
    expect(ledger.purchases.get(tatas.id)?.[0]).toMatchObject({ paid: zl(80) })
    expect(balanceOf(ledger, TATA)).toMatchObject({ owed: 0, deposit: zl(170) })
    // Mama's line repays: nothing of hers named – it waits to be assigned („przypisuj od”).
    expect(ledger.byTx.get(old.id)?.find((f) => f.memberId === MAMA)).toMatchObject({ repaid: 0, income: zl(50) })
  })

  it('uwaga edytora „poza wskazanymi wcześniej zakupami: te spłaca” jak księga (planOf): tylko własne wskazanie osoby', () => {
    const purchase = joint()
    const financers = (id: string) => (id === purchase.id ? financersOf(purchase) : undefined)
    expect(financersOf(purchase)).toEqual([MAMA, TATA])
    // Mama sends 300 zł as her advance, with Tata's line repaying, the joint purchase named (Tata's naming – he repays).
    const tataLine = { id: nextId(), amount: zl(100), categoryId: null, refundable: false, memberId: TATA, advance: false, note: '' }
    const t = tx('2026-10-10', zl(300), { kind: 'income', categoryId: null, memberId: MAMA, advance: true, inflowKind: 'advance', splits: [tataLine], covers: [purchase.id] })
    const shares = incomeShares(t)
    const own = shares.find((s) => s.memberId === MAMA && s.line === undefined)!
    expect(planOf(t, { ...own, memberId: MAMA }, shares, financers).repays).toBe('none')
    // A list-less opening balance mark is Tata's too; listed for Mama – hers.
    expect(planOf({ ...t, covers: [], coversOpening: true }, { ...own, memberId: MAMA }, shares, financers).repays).toBe('none')
    expect(planOf({ ...t, covers: [], coversOpening: true, coversOpeningMembers: [MAMA] }, { ...own, memberId: MAMA }, shares, financers).repays).toBe('named')
    // Alone in the operation (no repaying part): the purchase she finances is hers.
    const alone = { ...t, splits: [] }
    expect(planOf(alone, { ...incomeShares(alone)[0]!, memberId: MAMA }, incomeShares(alone), financers).repays).toBe('named')
  })
})
