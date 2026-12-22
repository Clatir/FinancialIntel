// DOM-5 (correctness review 22.12.2026): a member's goods returned as a line of a receipt of a negative sum (my purchase
// there) – the ledger repays their debt with it (a product return, D91 e), but `repaymentShares` gave nothing for an
// expense below zero: the editor offered no purchase, the import and the quick entry named none, the copies (`copies.ts`)
// took it for nobody's money. Now the same line everywhere.
import { describe, expect, it } from 'vitest'
import { householdBefore, householdOf, type FleetInput } from '../../src/shared/calc/fleet'
import { balanceOf, purchaseOf } from '../../src/shared/calc/household'
import { choicesForRepayment, linkRepayments, repaymentShares, waitingForPurchase } from '../../src/shared/calc/repayments'
import { dropsCovers } from '../../src/shared/import/copies'
import { createDefaultSettings } from '../../src/shared/defaults'
import { balanceSchema, defaultCategoryId, MBANK_ACCOUNT_ID, monthPlanSchema, SCHEMA_VERSION, transactionSchema, type HouseholdMember, type Settings, type Split, type Transaction } from '../../src/shared/schema'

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
const mine = (): Split => ({ id: nextId(), amount: -zl(100), categoryId: GROCERIES, refundable: false, memberId: null, advance: false, note: '' })
const hers = (): Split => ({ id: nextId(), amount: zl(20), categoryId: GROCERIES, refundable: true, memberId: MAMA, advance: false, note: '' })
const receipt = tx('2026-10-10', -zl(80), { categoryId: GROCERIES, counterparty: 'Sklep', splits: [mine(), hers()] })

describe('DOM-5: zwrot towaru domownika linią paragonu z ujemną sumą – jak silnik wszędzie', () => {
  it('silnik czyta linię +20 zł jako zwrot towaru Mamy – spłaca jej dług, czeka na przypisanie (stan wyjściowy)', () => {
    const ledger = householdOf(input([p, receipt]), TODAY)
    expect(balanceOf(ledger, MAMA)).toMatchObject({ owed: zl(30), unassigned: [{ txId: receipt.id, amount: zl(20) }] })
    expect(purchaseOf(ledger, p.id)?.paid).toBe(0)
  })

  it('repaymentShares widzi zwrot towaru Mamy w paragonie z ujemną sumą (jak silnik); zwykły zakup – nic', () => {
    expect(repaymentShares(receipt)).toEqual([{ memberId: MAMA, amount: zl(20), isReturn: true }])
    expect(repaymentShares(p)).toEqual([])
  })

  it('szybki wpis / import (linkRepayments) wiąże zwrot z jedynym otwartym zakupem Mamy w tym sklepie', () => {
    const links = linkRepayments(input([p, receipt]), new Set([receipt.id]), TODAY)
    expect(links.get(receipt.id)?.covers).toEqual([p.id])
    const linked = householdOf(input([p, { ...receipt, ...links.get(receipt.id) }]), TODAY)
    expect(purchaseOf(linked, p.id)).toMatchObject({ paid: zl(20), by: [{ txId: receipt.id, amount: zl(20) }] })
    expect(balanceOf(linked, MAMA)).toMatchObject({ owed: zl(30), unassigned: [] })
  })

  it('„Przypisz zwrot…” przy późniejszym zakupie widzi wcześniejszy taki zwrot z zaliczką (pętla wpłat)', () => {
    // The return first (nothing owed – her advance), her purchase after it: the return's advance may pay it back.
    const early = tx('2026-10-01', -zl(80), { categoryId: GROCERIES, counterparty: 'Sklep', splits: [mine(), hers()] })
    const later = tx('2026-10-05', -zl(50), { categoryId: GROCERIES, refundable: true, memberId: MAMA, counterparty: 'Sklep' })
    const ledger = householdOf(input([early, later]), TODAY)
    const ps = purchaseOf(ledger, later.id)!
    const byId = new Map([early, later].map((t) => [t.id, t]))
    expect(waitingForPurchase(ledger, later, ps, (id) => byId.get(id))).toEqual([{ txId: early.id, date: '2026-10-01', amount: zl(20) }])
  })

  it('paragon z linią zakupu i linią zwrotu tej samej osoby: ani wybór zakupu, ani „Przypisz zwrot…” nie podsuwa tego samego paragonu', () => {
    // Mama's purchase P before; the receipt: my line −100 zł, Mama's purchase line −50 zł and her return line +20 zł.
    const both = tx('2026-10-10', -zl(130), {
      categoryId: GROCERIES,
      counterparty: 'Sklep',
      splits: [mine(), { id: nextId(), amount: -zl(50), categoryId: GROCERIES, refundable: true, memberId: MAMA, advance: false, note: '' }, hers()]
    })
    const now = input([p, both])
    const ledger = householdOf(now, TODAY)
    const choices = choicesForRepayment(householdBefore(now, both, TODAY), ledger, both, MAMA)
    expect(choices.map((c) => c.txId)).toEqual([p.id])
    // Its return line's money waits to be assigned – offered for P, never for its own purchase line.
    const byId = new Map([p, both].map((t) => [t.id, t]))
    expect(waitingForPurchase(ledger, both, purchaseOf(ledger, both.id, MAMA)!, (id) => byId.get(id))).toEqual([])
    expect(waitingForPurchase(ledger, p, purchaseOf(ledger, p.id, MAMA)!, (id) => byId.get(id)).map((w) => w.txId)).toEqual([both.id])
    // Named by itself already (an older record): shown, to be taken off.
    expect(choicesForRepayment(householdBefore(now, both, TODAY), ledger, { ...both, covers: [both.id] }, MAMA).map((c) => c.txId)).toEqual([p.id, both.id])
  })

  it('kopie (copies.ts): usunięcie kopii zwrotu, której zakupów zostająca nie przejmie, jest zgłaszane', () => {
    const copy = { ...receipt, covers: [p.id] }
    // The kept one decides otherwise: the line is mine – its money pays back nobody's purchases.
    const keep = { ...receipt, id: nextId(), splits: [mine(), { ...hers(), refundable: false, memberId: null }] }
    // Before: the copy's money was nobody's – removed silently, P owed again.
    expect(dropsCovers(keep, copy)).toBe(true)
  })
})
