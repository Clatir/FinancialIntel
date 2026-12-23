// P1 (docs/silnik-poprawki-raport.md, rozdz. 5) answered – D144, variant B: with „przypisuj od” (D91) a payment naming
// purchases first assigns to them the member's money waiting to be assigned, the oldest first, and pays the rest itself –
// so what it does not need stays the member's (held for a later purchase it names – D94 – or waiting to be assigned), never
// my income while they still owe. Before: it paid the named purchases whole itself, the waiting money kept waiting. Only
// a payment – or a product return (review R2) – holding money for a later purchase it names after a bought one (where it
// changes the money – reviews R1, R3): one naming bought purchases only („Przypisz zwrot…”, a return of its purchase), or
// the later one before them („Przypisz zwrot…” adds a purchase at the end), pays them itself, as before.
import { describe, expect, it } from 'vitest'
import { computeFleet, type FleetInput } from '../../src/shared/calc/fleet'
import { balanceOf, OPENING_TX, purchaseOf, settleHousehold } from '../../src/shared/calc/household'
import { withNamed } from '../../src/shared/calc/repayments'
import { createDefaultSettings } from '../../src/shared/defaults'
import { balanceSchema, defaultCategoryId, MBANK_ACCOUNT_ID, monthPlanSchema, SCHEMA_VERSION, transactionSchema, type HouseholdMember, type Settings, type Transaction } from '../../src/shared/schema'

const zl = (v: number) => Math.round(v * 100)
const AT = '2026-01-01T00:00:00.000Z'
let seq = 0
const nextId = () => `01KD0P1000000000000000${String(++seq).padStart(4, '0')}`
const GROCERIES = defaultCategoryId(1, 1)
const MAMA = `01KMEM${'0'.repeat(19)}1`
const member = (id: string, name: string): HouseholdMember => ({ id, name, bankNames: [], inflow: 'income', archived: false, via: null, opening: { owed: 0, deposit: 0 } })
const tx = (date: string, amount: number, over: Partial<Transaction> = {}): Transaction =>
  transactionSchema.parse({ schemaVersion: SCHEMA_VERSION, id: nextId(), createdAt: AT, updatedAt: AT, date, accountId: MBANK_ACCOUNT_ID, amount, ...over })
const bought = (date: string, amount: number, over: Partial<Transaction> = {}) => tx(date, -zl(amount), { categoryId: GROCERIES, refundable: true, memberId: MAMA, counterparty: 'Sklep', ...over })
const paid = (date: string, amount: number, over: Partial<Transaction> = {}) => tx(date, zl(amount), { kind: 'income', categoryId: null, memberId: MAMA, counterparty: 'Mama', ...over })

function settings(assignFrom?: string | null): Settings {
  const s = createDefaultSettings(AT).settings
  return {
    ...s,
    budget: { start: '2026-10-01', initial: { shields: zl(12640), hull: zl(15000), goals: {} } },
    household: { members: [...s.household.members, member(MAMA, 'Mama')], ...(assignFrom !== undefined ? { assignFrom } : {}) }
  }
}
const input = (transactions: Transaction[], assignFrom?: string | null): FleetInput => ({
  settings: settings(assignFrom),
  balances: [balanceSchema.parse({ schemaVersion: SCHEMA_VERSION, id: nextId(), createdAt: AT, updatedAt: AT, date: '2026-10-01', accountId: MBANK_ACCOUNT_ID, kind: 'opening', amount: zl(27640) })],
  months: [monthPlanSchema.parse({ schemaVersion: SCHEMA_VERSION, id: nextId(), createdAt: AT, updatedAt: AT, month: '2026-10', salary: zl(4000) })],
  transactions,
  now: '2026-10-20T12:00:00+02:00'
})

describe('P1 (D144, wariant B): wpłata wskazująca zakup najpierw przypisuje czekające pieniądze osoby, sama dopłaca resztę', () => {
  // Purchases A and B 100 zł each; 50 zł naming nothing; 100 zł naming A and the later F; 100 zł naming nothing; F 100 zł
  // – 250 zł paid for 300 zł bought.
  const a = bought('2026-10-02', 100)
  const b = bought('2026-10-02', 100)
  const waiting = paid('2026-10-03', 50)
  const pay = paid('2026-10-04', 100)
  const next = paid('2026-10-05', 100)
  const f = bought('2026-10-06', 100)
  const named = { ...pay, covers: [a.id, f.id] }
  const txs = [a, b, waiting, named, next, f]

  it('ma oddać 50 zł, przychód 0 – budżet ten sam z „przypisuj od” i bez', () => {
    const explicit = computeFleet(input(txs, null))
    const old = computeFleet(input(txs))
    expect(balanceOf(explicit.household, MAMA)).toMatchObject({ owed: zl(50), deposit: 0 })
    for (const t of [waiting, named, next]) expect(explicit.household.byTx.get(t.id)?.[0]?.income, t.id).toBe(0)
    expect([explicit.shields.amount, explicit.hull.amount, explicit.deposit, explicit.receivables.house, explicit.total]).toEqual([old.shields.amount, old.hull.amount, old.deposit, old.receivables.house, old.total])
  })

  it('zakup A: czekające 50 zł i 50 zł tej wpłaty; F: 50 zł zaliczki tej wpłaty, reszta do oddania', () => {
    const l = settleHousehold(txs, { assignFrom: null })
    expect(purchaseOf(l, a.id)).toMatchObject({ lent: zl(100), paid: zl(100), by: [{ txId: waiting.id, amount: zl(50) }, { txId: named.id, amount: zl(50) }] })
    expect(purchaseOf(l, f.id)).toMatchObject({ lent: zl(50), fromDeposit: zl(50), paid: 0, by: [{ txId: named.id, amount: zl(50) }] })
    // The waiting money is assigned now – „do przypisania” gone from its operation too.
    expect(l.byTx.get(waiting.id)?.[0]).toMatchObject({ repaid: zl(50), paidFor: [{ txId: a.id, amount: zl(50) }], unassigned: 0 })
    expect(l.byTx.get(named.id)?.[0]).toMatchObject({ repaid: zl(50), advance: zl(50), income: 0, unassigned: 0 })
  })

  it('„Przypisz zwrot…”: wybrana wpłata płaci zakup swoimi pieniędzmi – wcześniejsze czekające czekają dalej (jak w komunikacie)', () => {
    const p = bought('2026-10-02', 50)
    const q = bought('2026-10-02', 70)
    const w1 = paid('2026-10-03', 30)
    const u = paid('2026-10-04', 50)
    // „Przypisz zwrot…” at P picked u: u names P (a bought purchase only – D144 is for a payment holding money for a later one).
    const l = settleHousehold([p, q, w1, { ...u, covers: [p.id] }], { assignFrom: null })
    expect(purchaseOf(l, p.id)).toMatchObject({ paid: zl(50), by: [{ txId: u.id, amount: zl(50) }] })
    expect(l.byTx.get(u.id)?.[0]).toMatchObject({ repaid: zl(50), paidFor: [{ txId: p.id, amount: zl(50) }], unassigned: 0 })
    expect(balanceOf(l, MAMA)).toMatchObject({ owed: zl(40), open: [{ txId: q.id, amount: zl(70) }], unassigned: [{ txId: w1.id, amount: zl(30) }] })
  })

  it('zwrot towaru wskazujący zakup płaci go sam: zwrot 40 zł przy czekających 30 zł nie zostawia „do przypisania”', () => {
    const p = bought('2026-10-02', 50)
    const q = bought('2026-10-02', 70)
    const w1 = paid('2026-10-03', 30)
    const back = tx('2026-10-04', zl(40), { categoryId: GROCERIES, refundable: true, memberId: MAMA, counterparty: 'Sklep', covers: [p.id] })
    const l = settleHousehold([p, q, w1, back], { assignFrom: null })
    expect(purchaseOf(l, p.id)).toMatchObject({ paid: zl(40), by: [{ txId: back.id, amount: zl(40) }] })
    expect(l.byTx.get(back.id)?.[0]).toMatchObject({ repaid: zl(40), paidFor: [{ txId: p.id, amount: zl(40) }], unassigned: 0 })
    expect(balanceOf(l, MAMA)).toMatchObject({ owed: zl(50), unassigned: [{ txId: w1.id, amount: zl(30) }] })
  })

  it('zwrot towaru wskazujący kupiony i późniejszy zakup: czekające najpierw – ma oddać 20 zł, przychód 0 (przegląd R2)', () => {
    // Mama: P 50 zł (01.10), Q 100 zł (02.10); 30 zł naming nothing (03.10); her goods returned 40 zł naming P and the later
    // F (04.10); 100 zł naming nothing (05.10); F 40 zł (06.10) – 170 zł back for 190 zł bought.
    const p = bought('2026-10-01', 50)
    const q = bought('2026-10-02', 100)
    const w1 = paid('2026-10-03', 30)
    const f = bought('2026-10-06', 40)
    const back = tx('2026-10-04', zl(40), { categoryId: GROCERIES, refundable: true, memberId: MAMA, counterparty: 'Sklep', covers: [p.id, f.id] })
    const u = paid('2026-10-05', 100)
    const l = settleHousehold([p, q, w1, back, u, f], { assignFrom: null })
    // P: the waiting 30 zł first, the return 20 zł; its other 20 zł held for F (before: P from the return, 20 zł of u my income).
    expect(purchaseOf(l, p.id)).toMatchObject({ paid: zl(50), by: [{ txId: w1.id, amount: zl(30) }, { txId: back.id, amount: zl(20) }] })
    expect(purchaseOf(l, f.id)).toMatchObject({ lent: zl(20), fromDeposit: zl(20), by: [{ txId: back.id, amount: zl(20) }] })
    expect(balanceOf(l, MAMA)).toMatchObject({ owed: zl(20), deposit: 0 })
    for (const t of [w1, back, u]) expect(l.byTx.get(t.id)?.[0]?.income, t.id).toBe(0)
    // The old way (no „przypisuj od”) – the same money.
    expect(balanceOf(settleHousehold([p, q, w1, back, u, f]), MAMA)).toMatchObject({ owed: zl(20), deposit: 0 })
  })

  it('„Przypisz zwrot…” dopisuje kupiony zakup za późniejszym ([F, P]): wpłata płaci go sama, jak w komunikacie – pieniądze te same (przegląd R3)', () => {
    // Mama: P 50 zł (01.10), Q 100 zł (02.10); 30 zł naming nothing (03.10); R 100 zł naming the later F 40 zł (04.10, F
    // 06.10). „Przypisz zwrot…” at P picked R: P named after F.
    const p = bought('2026-10-01', 50)
    const q = bought('2026-10-02', 100)
    const w1 = paid('2026-10-03', 30)
    const f = bought('2026-10-06', 40)
    const r = paid('2026-10-04', 100, { covers: [f.id] })
    const assigned = { ...r, ...withNamed(r, p.id, true) }
    expect(assigned.covers).toEqual([f.id, p.id])
    const l = settleHousehold([p, q, w1, assigned, f], { assignFrom: null })
    // F's money held first (named first) – what paying P takes changes nothing for it: R pays P, the waiting 30 zł waits.
    expect(purchaseOf(l, p.id)).toMatchObject({ paid: zl(50), by: [{ txId: r.id, amount: zl(50) }] })
    expect(purchaseOf(l, f.id)).toMatchObject({ lent: 0, fromDeposit: zl(40), by: [{ txId: r.id, amount: zl(40) }] })
    expect(l.byTx.get(r.id)?.[0]).toMatchObject({ repaid: zl(60), advance: zl(40), income: 0, unassigned: zl(10) })
    expect(balanceOf(l, MAMA)).toMatchObject({ owed: zl(60), deposit: 0, unassigned: [{ txId: w1.id, amount: zl(30) }, { txId: r.id, amount: zl(10) }] })
    // Named the other way round (P before F) the money is the same – there paying P first would take money from F, so the
    // waiting money pays P first (D144).
    const other = settleHousehold([p, q, w1, { ...r, covers: [p.id, f.id] }, f], { assignFrom: null })
    expect(purchaseOf(other, p.id)).toMatchObject({ paid: zl(50), by: [{ txId: w1.id, amount: zl(30) }, { txId: r.id, amount: zl(20) }] })
    expect(l.byTx.get(r.id)?.[0]?.repaid).toBe(other.byTx.get(r.id)?.[0]?.repaid)
    expect(balanceOf(other, MAMA)).toMatchObject({ owed: zl(60), deposit: 0 })
  })

  it('wpłata wskazująca saldo na start i późniejszy zakup: czekające najpierw płacą saldo – ma oddać 0 zł, przychód 0 (przegląd R3)', () => {
    // Mama owes 50 zł at the settlements' start (01.10); Q 100 zł (02.10); 30 zł naming nothing (03.10); 60 zł naming her
    // opening balance and the later F 40 zł (04.10, F 06.10); 100 zł naming nothing (05.10).
    const q = bought('2026-10-02', 100)
    const w1 = paid('2026-10-03', 30)
    const f = bought('2026-10-06', 40)
    const r = paid('2026-10-04', 60, { coversOpening: true, covers: [f.id] })
    const u = paid('2026-10-05', 100)
    const l = settleHousehold([q, w1, r, u, f], { from: '2026-10-01', members: [{ id: MAMA, opening: { owed: zl(50), deposit: 0 } }], assignFrom: null })
    // The opening balance's debt is paid first – paid by R it would leave 10 zł for F (30 zł of u my income, she owing 30 zł).
    expect(purchaseOf(l, `${OPENING_TX}${MAMA}`)).toMatchObject({ paid: zl(50), by: [{ txId: w1.id, amount: zl(30) }, { txId: r.id, amount: zl(20) }] })
    expect(purchaseOf(l, f.id)).toMatchObject({ lent: 0, fromDeposit: zl(40), by: [{ txId: r.id, amount: zl(40) }] })
    expect(l.byTx.get(u.id)?.[0]?.income).toBe(0)
    expect(balanceOf(l, MAMA)).toMatchObject({ owed: 0, deposit: 0 })
  })

  it('zwrot towaru wskazujący późniejszy zakup przed kupionym ([F, P]): kupiony płaci sam, czekające czekają dalej (przegląd R3)', () => {
    const p = bought('2026-10-01', 50)
    const q = bought('2026-10-02', 100)
    const w1 = paid('2026-10-03', 30)
    const f = bought('2026-10-06', 40)
    const back = tx('2026-10-04', zl(60), { categoryId: GROCERIES, refundable: true, memberId: MAMA, counterparty: 'Sklep', covers: [f.id, p.id] })
    const l = settleHousehold([p, q, w1, back, f], { assignFrom: null })
    expect(purchaseOf(l, p.id)).toMatchObject({ paid: zl(20), by: [{ txId: back.id, amount: zl(20) }] })
    expect(purchaseOf(l, f.id)).toMatchObject({ lent: 0, fromDeposit: zl(40), by: [{ txId: back.id, amount: zl(40) }] })
    expect(balanceOf(l, MAMA)).toMatchObject({ owed: zl(100), deposit: 0, unassigned: [{ txId: w1.id, amount: zl(30) }] })
  })

  it('wpłata wskazująca tylko kupione zakupy, gdy czekające pieniądze już je spłaciły: płacą je one (ich operacja), wpłata zostaje zaliczką', () => {
    const p = bought('2026-10-02', 50)
    const w1 = paid('2026-10-03', 50)
    const u = paid('2026-10-04', 50, { advance: true, covers: [p.id] })
    const l = settleHousehold([p, w1, u], { assignFrom: null })
    expect(purchaseOf(l, p.id)).toMatchObject({ paid: zl(50), by: [{ txId: w1.id, amount: zl(50) }] })
    expect(l.byTx.get(w1.id)?.[0]).toMatchObject({ paidFor: [{ txId: p.id, amount: zl(50) }], unassigned: 0 })
    expect(l.byTx.get(u.id)?.[0]).toMatchObject({ repaid: 0, advance: zl(50), paidFor: [] })
    expect(balanceOf(l, MAMA)).toMatchObject({ owed: 0, deposit: zl(50), unassigned: [] })
  })

  it('jawny przychód / zaliczka wskazujące zakup (AP-4, zapis starszej wersji) spłacają go jak dotąd swoimi pieniędzmi – nigdy mój przychód przy długu', () => {
    const p = bought('2026-10-02', 50)
    const q = bought('2026-10-02', 50)
    const w1 = paid('2026-10-03', 50)
    const income = paid('2026-10-04', 50, { inflowKind: 'income', covers: [p.id] })
    const l = settleHousehold([p, q, w1, income], { assignFrom: null })
    // Not the waiting money first (D144 is a repayment's): it would leave her 50 zł my income while she owes 50 zł.
    expect(l.byTx.get(income.id)?.[0]).toMatchObject({ repaid: zl(50), income: 0, paidFor: [{ txId: p.id, amount: zl(50) }] })
    expect(purchaseOf(l, p.id)).toMatchObject({ paid: zl(50), by: [{ txId: income.id, amount: zl(50) }] })
    expect(balanceOf(l, MAMA)).toMatchObject({ owed: 0, unassigned: [{ txId: w1.id, amount: zl(50) }] })
    // Beyond what she owes its money is not taken – the waiting money pays the rest of the purchase it names (its own
    // operation's flow says so).
    const advance = paid('2026-10-05', 50, { inflowKind: 'advance', advance: true, covers: [q.id] })
    const all = settleHousehold([p, q, w1, income, advance], { assignFrom: null })
    expect(all.byTx.get(advance.id)?.[0]).toMatchObject({ repaid: 0, advance: zl(50), paidFor: [] })
    expect(purchaseOf(all, q.id)).toMatchObject({ paid: zl(50), by: [{ txId: w1.id, amount: zl(50) }] })
    expect(all.byTx.get(w1.id)?.[0]).toMatchObject({ paidFor: [{ txId: q.id, amount: zl(50) }], unassigned: 0 })
    expect(balanceOf(all, MAMA)).toMatchObject({ owed: 0, deposit: zl(50), open: [], unassigned: [] })
  })

  it('przed dniem „przypisuj od” bez zmian: najpierw wskazane, potem najstarsze (D91 d)', () => {
    const p = bought('2026-10-02', 50)
    const q = bought('2026-10-02', 70)
    const w1 = paid('2026-10-03', 30)
    const u = paid('2026-10-04', 50, { covers: [q.id] })
    const l = settleHousehold([p, q, w1, u])
    // w1 paid the oldest (P) at once; u the named Q.
    expect(purchaseOf(l, p.id)).toMatchObject({ paid: zl(30), by: [{ txId: w1.id, amount: zl(30) }] })
    expect(purchaseOf(l, q.id)).toMatchObject({ paid: zl(50), by: [{ txId: u.id, amount: zl(50) }] })
  })
})
