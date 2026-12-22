/**
 * Property tests of the household settlements (`calc/household.ts` `settleHousehold`) – invariants from the
 * specification („Rozliczenia z domownikami”, D80, D81, D83, D91, D99 S4), never from the code:
 * - a financed purchase takes the member's advance first, the shields lend the rest (D80 c, d); a member's money repays
 *   what they owe first – never more – the rest is their advance or income (D80 b); a product return of their purchase is
 *   their money (D91 e); a gift is owed by nobody (D83);
 * - every grosz of an operation lands somewhere (lent / from the advance / gift, repaid / advance / income);
 * - each balance is what the flows made it: owed = openings + lent − repaid, deposit = openings + advances − spent;
 *   never below zero; the open purchases less the money waiting to be assigned are what they owe (D91 a);
 * - which purchases a payment names never changes the money (D91 a – „saldo osoby maleje”);
 * - deterministic, the order of the records never matters (silnik.md), whole grosze only.
 */
import * as fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { assignsOn, incomeShares, ledgerOrder, settleHousehold, type HouseholdLedger, type MemberFlow } from '@shared/calc/household'
import { financedOf, financerOf, partsOf } from '@shared/calc/operations'
import { HOUSE_MEMBER_ID, type Split, type Transaction } from '@shared/schema'
import { allIntegers, dayOf, shuffled, splitOf, START, txOf, ulidOf } from './arb-household'

const MAMA = ulidOf('01KMEM', 2)
const TATA = ulidOf('01KMEM', 3)
const MEMBERS = [HOUSE_MEMBER_ID, MAMA, TATA] as const
const RUNS = 200

// ---------------------------------------------------------------- operations

type Kind = 'repay' | 'income' | 'advance' | undefined
type Spec =
  | { k: 'buy'; m: number; amount: number; day: number; gift: boolean }
  | { k: 'splitBuy'; lines: Array<{ m: number | null; amount: number; gift: boolean }>; day: number }
  | { k: 'pay'; m: number; amount: number; day: number; advance: boolean; kind: Kind; covers: number[]; opening: boolean }
  | { k: 'splitPay'; lines: Array<{ m: number | null; amount: number; advance: boolean; kind: Kind }>; m: number | null; rest: number; day: number; covers: number[] }
  | { k: 'ret'; m: number; amount: number; day: number; covers: number[] }

const amountArb = fc.oneof(fc.integer({ min: 1, max: 50_000 }), fc.constantFrom(1000, 2500, 5000, 10_000))
const dayArb = fc.integer({ min: 0, max: 40 })
const memberArb = fc.integer({ min: 0, max: 2 })
const kindArb: fc.Arbitrary<Kind> = fc.constantFrom<Kind>(undefined, undefined, 'repay', 'income', 'advance')
const coversArb = fc.array(fc.nat(30), { maxLength: 3 })

const specArb = (o: { simple?: boolean } = {}): fc.Arbitrary<Spec> => {
  const buy = fc.record({ k: fc.constant('buy' as const), m: memberArb, amount: amountArb, day: dayArb, gift: o.simple ? fc.constant(false) : fc.constantFrom(false, false, false, false, true) })
  const pay = fc.record({
    k: fc.constant('pay' as const),
    m: memberArb,
    amount: amountArb,
    day: dayArb,
    advance: fc.boolean(),
    kind: o.simple ? fc.constant(undefined) : kindArb,
    covers: o.simple ? fc.constant<number[]>([]) : coversArb,
    opening: o.simple ? fc.constant(false) : fc.boolean()
  })
  const ret = fc.record({ k: fc.constant('ret' as const), m: memberArb, amount: amountArb, day: dayArb, covers: o.simple ? fc.constant<number[]>([]) : coversArb })
  if (o.simple) return fc.oneof({ arbitrary: buy, weight: 3 }, { arbitrary: pay, weight: 3 }, { arbitrary: ret, weight: 1 })
  const splitBuy = fc.record({
    k: fc.constant('splitBuy' as const),
    lines: fc.array(fc.record({ m: fc.option(memberArb, { nil: null }), amount: amountArb, gift: fc.boolean() }), { minLength: 1, maxLength: 4 }),
    day: dayArb
  })
  const splitPay = fc.record({
    k: fc.constant('splitPay' as const),
    lines: fc.array(fc.record({ m: fc.option(memberArb, { nil: null }), amount: amountArb, advance: fc.boolean(), kind: kindArb }), { minLength: 1, maxLength: 3 }),
    m: fc.option(memberArb, { nil: null }),
    rest: fc.oneof(fc.constant(0), amountArb),
    day: dayArb,
    covers: coversArb
  })
  return fc.oneof({ arbitrary: buy, weight: 4 }, { arbitrary: splitBuy, weight: 2 }, { arbitrary: pay, weight: 4 }, { arbitrary: splitPay, weight: 2 }, { arbitrary: ret, weight: 1 })
}

/** The records of a list of specs: ids in order; `covers` name purchases of the list (earlier or later, any member's). */
function build(specs: readonly Spec[]): Transaction[] {
  let n = 0
  let line = 0
  const purchaseIds = specs.map((s, i) => (s.k === 'buy' || s.k === 'splitBuy' ? ulidOf('01KTX', i + 1) : null)).filter((x): x is string => x != null)
  const named = (picks: readonly number[]) => (purchaseIds.length ? [...new Set(picks.map((p) => purchaseIds[p % purchaseIds.length]!))] : [])
  return specs.map((s) => {
    n++
    const date = dayOf(s.day)
    switch (s.k) {
      case 'buy':
        return txOf(n, { date, amount: -s.amount, refundable: true, memberId: s.m === 0 ? null : MEMBERS[s.m]!, ...(s.gift ? { gift: true } : {}) })
      case 'splitBuy': {
        const splits: Split[] = s.lines.map((l) =>
          splitOf(++line, { amount: -l.amount, refundable: l.m != null, memberId: l.m == null || l.m === 0 ? null : MEMBERS[l.m]!, ...(l.gift && l.m != null ? { gift: true } : {}) })
        )
        return txOf(n, { date, amount: splits.reduce((a, x) => a + x.amount, 0), splits })
      }
      case 'pay':
        return txOf(n, { date, kind: 'income', amount: s.amount, memberId: MEMBERS[s.m]!, advance: s.advance, ...(s.kind ? { inflowKind: s.kind } : {}), covers: named(s.covers), ...(s.opening ? { coversOpening: true } : {}) })
      case 'splitPay': {
        const splits: Split[] = s.lines.map((l) => splitOf(++line, { amount: l.amount, memberId: l.m == null ? null : MEMBERS[l.m]!, advance: l.advance, ...(l.kind ? { inflowKind: l.kind } : {}) }))
        return txOf(n, { date, kind: 'income', amount: splits.reduce((a, x) => a + x.amount, 0) + s.rest, splits, memberId: s.m == null ? null : MEMBERS[s.m]!, covers: named(s.covers) })
      }
      case 'ret':
        return txOf(n, { date, amount: s.amount, refundable: true, memberId: s.m === 0 ? null : MEMBERS[s.m]!, covers: named(s.covers) })
    }
  })
}

const opsArb = (o: { simple?: boolean } = {}) => fc.array(specArb(o), { minLength: 1, maxLength: 14 }).map(build)

/**
 * One member's purchases and payments, the payments naming earlier and later purchases or none (1.15.1, D91, D94): the
 * reservations' cases dense – money waiting to be assigned, then a payment for a purchase paid and one still to come (W-H1).
 */
const reservingArb = fc
  .array(
    fc.oneof(
      { arbitrary: fc.record({ k: fc.constant('buy' as const), m: fc.constant(1), amount: amountArb, day: dayArb, gift: fc.constant(false) }), weight: 2 },
      {
        arbitrary: fc.record({
          k: fc.constant('pay' as const),
          m: fc.constant(1),
          amount: amountArb,
          day: dayArb,
          advance: fc.constant(false),
          kind: fc.constant<Kind>(undefined),
          covers: fc.array(fc.nat(30), { maxLength: 3 }),
          opening: fc.constant(false)
        }),
        weight: 3
      }
    ),
    { minLength: 2, maxLength: 10 }
  )
  .map(build)

/**
 * The skeleton of W-H1 with any amounts and days, among other operations: a member's purchase, their money with no purchase
 * named (waiting to be assigned from „przypisuj od”), a payment naming that purchase and one still to come, that purchase.
 */
const waitingThenNamingArb = fc
  .record({
    open: amountArb,
    waiting: amountArb,
    pay: amountArb,
    later: amountArb,
    days: fc.array(dayArb, { minLength: 4, maxLength: 4 }).map((d) => [...d].sort((a, b) => a - b)),
    rest: fc.array(specArb({ simple: true }), { maxLength: 4 })
  })
  .map(({ open, waiting, pay, later, days: [d0, d1, d2, d3], rest }) =>
    build([
      { k: 'buy', m: 1, amount: open, day: d0!, gift: false },
      { k: 'pay', m: 1, amount: waiting, day: d1!, advance: false, kind: undefined, covers: [], opening: false },
      // The purchases of the list: the first is the open one, the second the one to come (`build` – `covers` by index).
      { k: 'pay', m: 1, amount: pay, day: d2!, advance: false, kind: undefined, covers: [0, 1], opening: false },
      { k: 'buy', m: 1, amount: later, day: d3!, gift: false },
      ...rest
    ])
  )

// ---------------------------------------------------------------- helpers

const NUMERIC: ReadonlyArray<keyof MemberFlow> = ['fromDeposit', 'lent', 'repaid', 'advance', 'income', 'gift']
/** The money of a ledger (what the members owe and hold, each operation's flows) – not which purchases are paid. */
const moneyOf = (l: HouseholdLedger) => ({
  members: Object.fromEntries(l.members.map((m) => [m.memberId, { owed: m.owed, deposit: m.deposit }])),
  flows: Object.fromEntries([...l.byTx].map(([id, fs]) => [id, Object.fromEntries(fs.map((f) => [f.memberId, Object.fromEntries(NUMERIC.map((k) => [k, f[k]]))]))]))
})
/** Everything a ledger says, in a form independent of the order of maps. */
const wholeOf = (l: HouseholdLedger) => ({
  members: l.members,
  owed: l.owed,
  deposit: l.deposit,
  since: l.since,
  byTx: [...l.byTx].sort(([a], [b]) => a.localeCompare(b)),
  purchases: [...l.purchases].sort(([a], [b]) => a.localeCompare(b)),
  skipped: l.skipped,
  late: l.late,
  lateDeposit: l.lateDeposit
})
const flowSums = (l: HouseholdLedger) => {
  const out = new Map<string, { lent: number; repaid: number; advance: number; fromDeposit: number }>()
  for (const fs of l.byTx.values())
    for (const f of fs) {
      const s = out.get(f.memberId) ?? { lent: 0, repaid: 0, advance: 0, fromDeposit: 0 }
      s.lent += f.lent
      s.repaid += f.repaid
      s.advance += f.advance
      s.fromDeposit += f.fromDeposit
      out.set(f.memberId, s)
    }
  return out
}

/** The members whose money an operation carries: an income's shares, a product return of a purchase they financed (D91 e). */
const moneyOfMembers = (t: Transaction): string[] =>
  t.kind === 'income' ? incomeShares(t).flatMap((s) => (s.memberId ? [s.memberId] : [])) : t.kind === 'expense' ? partsOf(t).filter((p) => p.refundable && !p.gift && p.amount > 0).map(financerOf) : []

/**
 * Does an operation name (`covers`) a purchase that comes after it in the engine's order (1.15.1) while its member's
 * earlier money of the explicit way (D91, from „przypisuj od”) may wait to be assigned? The old way gives that money to
 * the oldest purchase at once, the explicit way keeps it waiting until a payment names purchases – then it pays the named
 * ones first, the payment the rest (D144 – P1 answered, variant B). The oldest purchase is not always the named one, so
 * what is left of the payment for the purchase to come and, with one more payment before that purchase, my income and what
 * they owe may still differ (either way): the two ways' rules (D91 d), not a slip of the code – left out of the equality
 * below.
 */
function namesLaterWhileWaiting(txs: readonly Transaction[], assignFrom: string | null): boolean {
  const order = [...txs].sort(ledgerOrder)
  const rank = new Map(order.map((t, i) => [t.id, i]))
  return order.some((t, i) => {
    if (!t.covers.some((id) => (rank.get(id) ?? -1) > i)) return false
    const own = new Set(moneyOfMembers(t))
    return order.slice(0, i).some((e) => assignsOn(assignFrom, e.date) && moneyOfMembers(e).some((m) => own.has(m)))
  })
}

// ---------------------------------------------------------------- properties

describe('rozliczenia z domownikami – własności (D80, D81, D83, D91)', () => {
  it('każdy grosz operacji gdzieś trafia: zakup = z zaliczki + pożyczone + prezent, wpłata = spłata + zaliczka + przychód', async () => {
    await fc.assert(
      fc.property(opsArb(), (txs) => {
        const l = settleHousehold(txs)
        for (const t of txs) {
          const flows = l.byTx.get(t.id) ?? []
          if (t.kind === 'expense') {
            // D80 c, d + D83: what each member finances is their advance spent, the shields' loan or their gift; a
            // product return of theirs (D91 e) is their money – it repays or stays as their advance.
            for (const [memberId, financed] of financedOf(t)) {
              const f = flows.find((x) => x.memberId === memberId)
              const got = f ? f.fromDeposit + f.lent + f.gift - f.repaid - f.advance : 0
              expect(got, `${t.id} ${memberId}`).toBe(financed)
            }
          } else {
            // D81: each member's part of an income repays, stays as an advance or is income – nothing else.
            const byMember = new Map<string, number>()
            for (const s of incomeShares(t)) if (s.memberId) byMember.set(s.memberId, (byMember.get(s.memberId) ?? 0) + s.amount)
            for (const [memberId, amount] of byMember) {
              const f = flows.find((x) => x.memberId === memberId)!
              expect(f.repaid + f.advance + f.income, `${t.id} ${memberId}`).toBe(amount)
              expect(f.lent + f.fromDeposit + f.gift).toBe(0)
            }
          }
          for (const f of flows) for (const k of ['fromDeposit', 'lent', 'repaid', 'advance', 'income'] as const) expect(f[k], `${t.id} ${k}`).toBeGreaterThanOrEqual(0)
        }
      }),
      { numRuns: RUNS }
    )
  })

  it('saldo osoby = suma przepływów: ma oddać = pożyczone − spłacone, zaliczka = wpłacone − zużyte; nigdy poniżej zera', async () => {
    await fc.assert(
      fc.property(opsArb(), (txs) => {
        const l = settleHousehold(txs)
        const sums = flowSums(l)
        for (const m of l.members) {
          const s = sums.get(m.memberId) ?? { lent: 0, repaid: 0, advance: 0, fromDeposit: 0 }
          expect(m.owed, m.memberId).toBe(s.lent - s.repaid)
          expect(m.deposit, m.memberId).toBe(s.advance - s.fromDeposit)
          expect(m.owed).toBeGreaterThanOrEqual(0)
          expect(m.deposit).toBeGreaterThanOrEqual(0)
          // D91 a: what they owe = the open purchases less their money waiting to be assigned.
          expect(m.open.reduce((a, p) => a + p.amount, 0) - m.unassigned.reduce((a, u) => a + u.amount, 0)).toBe(m.owed)
          for (const p of m.open) expect(p.amount).toBeGreaterThan(0)
          for (const u of m.unassigned) expect(u.amount).toBeGreaterThan(0)
          expect(m.since).toBe(m.owed > 0 ? (m.open[0]?.date ?? null) : null)
        }
        expect(l.owed).toBe(l.members.reduce((a, m) => a + m.owed, 0))
        expect(l.deposit).toBe(l.members.reduce((a, m) => a + m.deposit, 0))
        // Each purchase: never paid back more than the shields lent for it; the lent parts are the flows'.
        const lentByMember = new Map<string, number>()
        for (const list of l.purchases.values())
          for (const p of list) {
            expect(p.paid, p.txId).toBeLessThanOrEqual(p.lent)
            expect(p.lent).toBeGreaterThanOrEqual(0)
            lentByMember.set(p.memberId, (lentByMember.get(p.memberId) ?? 0) + p.lent)
          }
        for (const [memberId, lent] of lentByMember) expect(lent).toBe(sums.get(memberId)?.lent ?? 0)
        for (const s of l.skipped) {
          expect(s.open).toBeGreaterThanOrEqual(0)
          expect(s.open).toBeLessThanOrEqual(s.amount)
        }
        expect(allIntegers(wholeOf(l))).toBeNull()
      }),
      { numRuns: RUNS }
    )
  })

  it('model z D80 (bez wskazań i podziałów): zakup bierze zaliczkę, resztę pożyczają osłony; wpłata spłaca najwyżej dług, reszta zaliczka albo przychód', async () => {
    await fc.assert(
      fc.property(opsArb({ simple: true }), (txs) => {
        const l = settleHousehold(txs)
        const st = new Map<string, { owed: number; deposit: number }>()
        const of = (id: string) => st.get(id) ?? st.set(id, { owed: 0, deposit: 0 }).get(id)!
        for (const t of [...txs].sort(ledgerOrder)) {
          const id = t.memberId ?? HOUSE_MEMBER_ID
          const s = of(id)
          const f = l.byTx.get(t.id)!.find((x) => x.memberId === id)!
          if (t.kind === 'expense' && t.amount < 0) {
            const fromDeposit = Math.min(-t.amount, s.deposit)
            s.deposit -= fromDeposit
            s.owed += -t.amount - fromDeposit
            expect({ fromDeposit: f.fromDeposit, lent: f.lent }).toEqual({ fromDeposit, lent: -t.amount - fromDeposit })
          } else {
            // An income of theirs, or a product return of their purchase (D91 e – always their advance after the debt).
            const back = Math.min(t.amount, s.owed)
            const advance = t.kind === 'expense' || t.advance ? t.amount - back : 0
            s.owed -= back
            s.deposit += advance
            expect({ repaid: f.repaid, advance: f.advance, income: f.income }).toEqual({ repaid: back, advance, income: t.amount - back - advance })
          }
        }
        for (const m of l.members) expect({ owed: m.owed, deposit: m.deposit }, m.memberId).toEqual(st.get(m.memberId) ?? { owed: 0, deposit: 0 })
      }),
      { numRuns: RUNS }
    )
  })

  it('jawny przychód albo zaliczka na przyszłość bez wskazanych zakupów omija dług (D99 S4): nic nie spłaca', async () => {
    await fc.assert(
      fc.property(opsArb(), (txs) => {
        const l = settleHousehold(txs)
        for (const t of txs) {
          if (t.kind !== 'income' || t.splits.length || t.covers.length || t.coversOpening) continue
          if (t.inflowKind !== 'income' && t.inflowKind !== 'advance') continue
          const f = l.byTx.get(t.id)!.find((x) => x.memberId === t.memberId)!
          expect(f.repaid).toBe(0)
          expect(t.inflowKind === 'advance' ? f.advance : f.income).toBe(t.amount)
        }
      }),
      { numRuns: RUNS }
    )
  })

  it('prezent (D83): nikt nie jest winien – zakup-prezent nie pożycza i nie tworzy należności', async () => {
    await fc.assert(
      fc.property(opsArb(), (txs) => {
        const l = settleHousehold(txs)
        for (const t of txs) {
          if (t.kind !== 'expense' || t.amount >= 0) continue
          const gifts = t.splits.length ? t.splits.filter((s) => s.refundable && s.gift && s.amount < 0) : t.refundable && t.gift ? [t] : []
          if (!gifts.length) continue
          // A member whose every part of this purchase is a gift is lent nothing for it.
          for (const f of l.byTx.get(t.id) ?? []) {
            const parts = t.splits.length ? t.splits.filter((s) => s.refundable && (s.memberId ?? HOUSE_MEMBER_ID) === f.memberId) : [t]
            if (parts.every((p) => p.gift)) {
              expect(f.lent).toBe(0)
              expect(l.purchases.get(t.id)?.find((p) => p.memberId === f.memberId)?.lent ?? 0).toBe(0)
            }
          }
        }
      }),
      { numRuns: RUNS }
    )
  })

  it('kolejność rekordów nie zmienia wyniku (silnik.md) i wynik jest deterministyczny', async () => {
    await fc.assert(
      fc.property(
        opsArb().chain((txs) => fc.tuple(fc.constant(txs), shuffled(txs))),
        fc.constantFrom<string | null | undefined>(undefined, null, dayOf(15)),
        ([txs, perm], assignFrom) => {
          const a = settleHousehold(txs, { assignFrom })
          const b = settleHousehold(perm, { assignFrom })
          expect(wholeOf(b)).toEqual(wholeOf(a))
          // The same list again (a fresh copy – no memo): the same.
          expect(wholeOf(settleHousehold([...txs], { assignFrom }))).toEqual(wholeOf(a))
        }
      ),
      { numRuns: RUNS }
    )
  })

  it('wskazywanie zakupów (D91 a, od dnia „przypisuj od”) nie zmienia pieniędzy – tylko stan zakupów', async () => {
    await fc.assert(
      fc.property(opsArb(), fc.constantFrom<string | null>(null, dayOf(10), dayOf(25)), (txs, assignFrom) => {
        // A payment naming a purchase that comes after it (the 1.15.1 reservation) – W-H1 fixed (T894); only while the
        // member's earlier money waits to be assigned the two ways may differ (W-H1b – D144: it pays the named purchases
        // first, the old way the oldest).
        fc.pre(!namesLaterWhileWaiting(txs, assignFrom))
        // D91's rule is the repaying money's (`repays: 'debt'`). An explicit kind naming purchases (AP-4 `named`, a record
        // contradictory in itself) repays the named purchase's open part – open or not by the day's own assignment of the
        // earlier money (D91 d) – so its money follows the purchases' state by design.
        const named = txs.some((t) => t.kind === 'income' && (t.covers.length > 0 || !!t.coversOpening) && (t.inflowKind === 'income' || t.inflowKind === 'advance' || t.splits.some((s) => s.inflowKind === 'income' || s.inflowKind === 'advance')))
        fc.pre(!named)
        const before = settleHousehold(txs)
        const explicit = settleHousehold(txs, { assignFrom })
        expect(moneyOf(explicit)).toEqual(moneyOf(before))
      }),
      { numRuns: RUNS }
    )
  })

  it('wpłata wskazująca późniejszy zakup (D94) trzyma dla niego to, czego nie spłaca: przychód z niej tylko, gdy zakup ma już całą kwotę', async () => {
    await fc.assert(
      fc.property(fc.oneof(opsArb(), reservingArb, waitingThenNamingArb), fc.constantFrom<string | null | undefined>(undefined, null, dayOf(10), dayOf(25)), (txs, assignFrom) => {
        const l = settleHousehold(txs, { assignFrom })
        const rank = new Map([...txs].sort(ledgerOrder).map((t, i) => [t.id, i]))
        for (const t of txs) {
          // One member's payment repaying their debt (an explicit kind naming purchases repays them only – AP-4).
          if (t.kind !== 'income' || t.splits.length || !t.memberId || t.inflowKind === 'income' || t.inflowKind === 'advance') continue
          const income = l.byTx.get(t.id)?.find((f) => f.memberId === t.memberId)?.income ?? 0
          if (!income) continue
          for (const id of t.covers) {
            if ((rank.get(id) ?? -1) <= rank.get(t.id)!) continue
            // Its money became my income: the purchase named after it holds the member's whole part from the payments before it.
            const x = txs.find((y) => y.id === id)!
            const part = partsOf(x)
              .filter((p) => p.refundable && !p.gift && p.amount < 0 && financerOf(p) === t.memberId)
              .reduce((a, p) => a - p.amount, 0)
            if (!part) continue
            const held = (l.purchases.get(id)?.find((p) => p.memberId === t.memberId)?.by ?? []).filter((b) => (rank.get(b.txId) ?? Infinity) < rank.get(id)!).reduce((a, b) => a + b.amount, 0)
            expect(held, `${t.id} → ${id}`).toBe(part)
          }
        }
      }),
      { numRuns: RUNS }
    )
  })

  it('czekające pieniądze (D91 a, D144): „do przypisania” przy osobie = suma jej operacji; spłacone = wskazane zakupy + do przypisania', async () => {
    await fc.assert(
      fc.property(fc.oneof(opsArb(), reservingArb, waitingThenNamingArb), fc.constantFrom<string | null | undefined>(undefined, null, dayOf(10), dayOf(25)), (txs, assignFrom) => {
        const l = settleHousehold(txs, { assignFrom })
        const waiting = new Map<string, number>()
        for (const fs of l.byTx.values())
          for (const f of fs) {
            expect(f.unassigned).toBeGreaterThanOrEqual(0)
            waiting.set(f.memberId, (waiting.get(f.memberId) ?? 0) + f.unassigned)
            // What it repaid is assigned to purchases – also by a later operation naming them (D144) – or waits; what it
            // names beyond that it holds from its advance for a later purchase (D94).
            const named = f.paidFor.reduce((a, r) => a + r.amount, 0)
            expect(named + f.unassigned, `${f.memberId}`).toBeGreaterThanOrEqual(f.repaid)
            expect(named + f.unassigned, `${f.memberId}`).toBeLessThanOrEqual(f.repaid + f.advance)
          }
        for (const m of l.members) expect(waiting.get(m.memberId) ?? 0, m.memberId).toBe(m.unassigned.reduce((a, u) => a + u.amount, 0))
        // Each purchase is paid back by the operations its `by` names (beside them its money held from the advance – D94).
        for (const list of l.purchases.values())
          for (const p of list) {
            const by = p.by.reduce((a, b) => a + b.amount, 0)
            expect(by, p.txId).toBeGreaterThanOrEqual(p.paid)
            expect(by - p.paid, p.txId).toBeLessThanOrEqual(p.fromDeposit)
          }
      }),
      { numRuns: RUNS }
    )
  })

  // W-H1 (fixed – T894): with „przypisuj od” set (D91 explicit), a member's money waiting to be assigned (here 1 gr) made a
  // later payment naming an open purchase and a purchase still to come spend its whole amount on the open one – the
  // earlier money is assigned there too – so the future purchase got no reservation (1.15.1, D94) and the grosz left over
  // became my income; without the day it stays the member's advance for that purchase.
  it('W-H1: zwrot do przypisania + wpłata wskazująca zakup otwarty i przyszły – pieniądze jak bez „przypisuj od”', () => {
    const open = txOf(901, { date: dayOf(0), amount: -1000, refundable: true, memberId: MAMA })
    const later = txOf(902, { date: dayOf(2), amount: -1000, refundable: true, memberId: MAMA })
    const unassigned = txOf(903, { date: dayOf(1), kind: 'income', amount: 1, memberId: MAMA })
    const pay = txOf(904, { date: dayOf(1), kind: 'income', amount: 1000, memberId: MAMA, covers: [open.id, later.id] })
    const txs = [open, later, unassigned, pay]
    const plain = settleHousehold(txs)
    // As the specification counts it: 1 001 gr paid for 2 000 gr of purchases – 999 gr owed, nothing of it income.
    expect(plain.members[0]).toMatchObject({ owed: 999, deposit: 0 })
    expect(plain.byTx.get(pay.id)![0]).toMatchObject({ repaid: 999, advance: 1, income: 0 })
    const explicit = settleHousehold(txs, { assignFrom: null })
    expect(moneyOf(explicit)).toEqual(moneyOf(plain))
  })

  // W-H1b (P1 answered – D144, variant B): with „przypisuj od” a payment naming purchases first assigns to them the
  // member's money waiting to be assigned, and pays the rest itself – so it holds as much for the purchase still to come as
  // the old way (which gave the waiting money to the oldest purchase – here the named one). Before D144 it paid the named
  // purchase whole itself and held less for the one to come.
  it('W-H1b: zwrot do przypisania z dawnym zakupem – wpłata wskazująca go najpierw przypisuje czekające pieniądze, resztę dopłaca sama (D144)', () => {
    const a = txOf(911, { date: dayOf(0), amount: -300, refundable: true, memberId: MAMA })
    const b = txOf(912, { date: dayOf(0), amount: -300, refundable: true, memberId: MAMA })
    const earlier = txOf(913, { date: dayOf(2), kind: 'income', amount: 100, memberId: MAMA })
    const later = txOf(915, { date: dayOf(4), amount: -1000, refundable: true, memberId: MAMA })
    const pay = txOf(914, { date: dayOf(3), kind: 'income', amount: 1000, memberId: MAMA, covers: [a.id, later.id] })
    const txs = [a, b, earlier, pay, later]
    const before = (assignFrom: string | null | undefined) => settleHousehold(txs, { assignFrom, until: dayOf(3) }).members[0]
    const flow = (assignFrom: string | null | undefined) => settleHousehold(txs, { assignFrom }).byTx.get(pay.id)![0]!
    // Before the purchase to come: the same either way – the waiting 100 gr pays A first (nothing waits any more).
    expect(before(undefined)).toMatchObject({ owed: 300, deposit: 800 })
    expect(before(null)).toMatchObject({ owed: 300, deposit: 800, unassigned: [] })
    expect(flow(undefined)).toMatchObject({ repaid: 200, advance: 800, income: 0 })
    expect(flow(null)).toMatchObject({ repaid: 200, advance: 800, income: 0, paidFor: [{ txId: a.id, amount: 200 }, { txId: later.id, amount: 800 }] })
    // A paid by both: the waiting money first (its flow says so – „do przypisania” goes), the payment the rest.
    const explicit = settleHousehold(txs, { assignFrom: null })
    expect(explicit.purchases.get(a.id)![0]).toMatchObject({ paid: 300, by: [{ txId: earlier.id, amount: 100 }, { txId: pay.id, amount: 200 }] })
    expect(explicit.byTx.get(earlier.id)![0]).toMatchObject({ repaid: 100, paidFor: [{ txId: a.id, amount: 100 }], unassigned: 0 })
    // After it: the same balance.
    expect(explicit.members[0]).toMatchObject({ owed: 500, deposit: 0 })
    expect(settleHousehold(txs).members[0]).toMatchObject({ owed: 500, deposit: 0 })
  })

  it('W-H1b z kolejną wpłatą przed przyszłym zakupem: z „przypisuj od” czekające pieniądze płacą wskazany zakup, wpłata trzyma resztę dla przyszłego – ma oddać 50 zł, przychód 0 (D144)', () => {
    // Mama: purchases A and B of 100 zł (day 0); 50 zł naming nothing (day 1); 100 zł naming A and F (day 2); 100 zł naming
    // nothing (day 3); F of 100 zł (day 4) – 250 zł paid for 300 zł bought.
    const a = txOf(921, { date: dayOf(0), amount: -10_000, refundable: true, memberId: MAMA })
    const b = txOf(922, { date: dayOf(0), amount: -10_000, refundable: true, memberId: MAMA })
    const waiting = txOf(923, { date: dayOf(1), kind: 'income', amount: 5_000, memberId: MAMA })
    const f = txOf(926, { date: dayOf(4), amount: -10_000, refundable: true, memberId: MAMA })
    const pay = txOf(924, { date: dayOf(2), kind: 'income', amount: 10_000, memberId: MAMA, covers: [a.id, f.id] })
    const next = txOf(925, { date: dayOf(3), kind: 'income', amount: 10_000, memberId: MAMA })
    const txs = [a, b, waiting, pay, next, f]
    const old = settleHousehold(txs)
    const explicit = settleHousehold(txs, { assignFrom: null })
    // The old way: 50 zł held for F, the next payment repays 100 zł – she owes 50 zł, none of it is my income.
    expect(old.byTx.get(pay.id)![0]).toMatchObject({ repaid: 5_000, advance: 5_000, income: 0 })
    expect(old.byTx.get(next.id)![0]).toMatchObject({ repaid: 10_000, income: 0 })
    expect(old.members[0]).toMatchObject({ owed: 5_000, deposit: 0 })
    // The explicit way (D144): the waiting 50 zł pays A first, the payment the other 50 zł of it and holds 50 zł for F; the
    // next payment repays 100 zł (waiting to be assigned) – she owes 50 zł, none of it is my income. Before D144: nothing
    // held for F, 50 zł of the next payment my income, she owed 100 zł.
    expect(explicit.byTx.get(pay.id)![0]).toMatchObject({ repaid: 5_000, advance: 5_000, income: 0 })
    expect(explicit.byTx.get(next.id)![0]).toMatchObject({ repaid: 10_000, income: 0, unassigned: 10_000 })
    expect(explicit.members[0]).toMatchObject({ owed: 5_000, deposit: 0, unassigned: [{ txId: next.id, amount: 10_000 }] })
    expect(explicit.purchases.get(a.id)![0]).toMatchObject({ paid: 10_000, by: [{ txId: waiting.id, amount: 5_000 }, { txId: pay.id, amount: 5_000 }] })
    expect(explicit.byTx.get(waiting.id)![0]).toMatchObject({ paidFor: [{ txId: a.id, amount: 5_000 }], unassigned: 0 })
    expect(explicit.purchases.get(f.id)![0]).toMatchObject({ lent: 5_000, fromDeposit: 5_000, by: [{ txId: pay.id, amount: 5_000 }] })
  })

  it('saldo na start osoby (D81): ma oddać i zaliczka zaczynają się od niego, dalej rosną i maleją tylko przepływami', async () => {
    await fc.assert(
      fc.property(opsArb(), fc.array(fc.record({ owed: fc.nat(20_000), deposit: fc.nat(20_000) }), { minLength: 3, maxLength: 3 }), (txs, openings) => {
        const members = MEMBERS.map((id, i) => ({ id, opening: openings[i]! }))
        const l = settleHousehold(txs, { from: START, members })
        const sums = flowSums(l)
        for (const [i, id] of MEMBERS.entries()) {
          const m = l.members.find((x) => x.memberId === id)
          const s = sums.get(id) ?? { lent: 0, repaid: 0, advance: 0, fromDeposit: 0 }
          expect(m?.owed ?? 0, id).toBe(openings[i]!.owed + s.lent - s.repaid)
          expect(m?.deposit ?? 0, id).toBe(openings[i]!.deposit + s.advance - s.fromDeposit)
          if (m) expect(m.open.reduce((a, p) => a + p.amount, 0) - m.unassigned.reduce((a, u) => a + u.amount, 0)).toBe(m.owed)
        }
      }),
      { numRuns: RUNS }
    )
  })

  it('stan na dzień (`until`) bez wskazań przyszłych zakupów = rozliczenie operacji do tego dnia', async () => {
    await fc.assert(
      fc.property(opsArb(), dayArb, (all, cut) => {
        // A payment naming a purchase after the day reserves its money for it (1.15.1) – known only from the whole list.
        const txs = all.map((t) => ({ ...t, covers: [] }))
        const until = dayOf(cut)
        expect(wholeOf(settleHousehold(txs, { until }))).toEqual(wholeOf(settleHousehold(txs.filter((t) => t.date <= until))))
      }),
      { numRuns: RUNS }
    )
  })
})
