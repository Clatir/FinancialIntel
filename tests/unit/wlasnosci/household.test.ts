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
import { incomeShares, ledgerOrder, settleHousehold, type HouseholdLedger, type MemberFlow } from '@shared/calc/household'
import { financedOf } from '@shared/calc/operations'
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

/** Does an operation name (`covers`) a purchase that comes after it in the engine's order? */
function namesLater(txs: readonly Transaction[]): boolean {
  const rank = new Map([...txs].sort(ledgerOrder).map((t, i) => [t.id, i]))
  return txs.some((t) => t.covers.some((id) => (rank.get(id) ?? -1) > rank.get(t.id)!))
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
        // excluded until bug W-H1 is fixed: a payment naming a purchase that comes after it (the 1.15.1 reservation).
        fc.pre(!namesLater(txs))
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

  // bug W-H1: with „przypisuj od” set (D91 explicit), a member's money waiting to be assigned (here 1 gr) makes a later
  // payment naming an open purchase and a purchase still to come spend its whole amount on the open one – the earlier
  // money is assigned there instead – so the future purchase gets no reservation (1.15.1) and the grosz left over becomes
  // my income; without the day it stays the member's advance for that purchase. The money must not depend on the day.
  it.fails('W-H1: zwrot do przypisania + wpłata wskazująca zakup otwarty i przyszły – pieniądze jak bez „przypisuj od”', () => {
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
