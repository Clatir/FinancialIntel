/**
 * Property tests of the returns on the way (`calc/returns.ts`, F34 – T289), invariants from the decision, not the code:
 * - only a purchase (an expense, money out) marked „czekam na zwrot” awaits; money coming in never does (T289);
 * - money back of the same brand – an income or an expense of a positive amount (goods returned) – of the awaited amount
 *   ±10%, on the purchase's day or later, closes it; one money back – one purchase (T289);
 * - a purchase without its money takes any such money nobody took (the earliest purchase first – T289); one closed by
 *   hand awaits nothing – the open ones pair as if it were not there, it takes only money no open purchase takes (E2-6);
 * - closed by hand → „closed”, past its day → „late”, else „waiting”; days in whole numbers;
 * - the order of the records never matters (silnik.md), whole grosze only.
 */
import * as fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { daysBetween } from '@shared/calc/dates'
import { awaitedReturns, defaultReturn, onTheWay, RETURN_DAYS, RETURN_TOLERANCE, type AwaitedReturn } from '@shared/calc/returns'
import { brandKeyOf } from '@shared/operationsView'
import type { Transaction } from '@shared/schema'
import { addDays } from '@shared/calc/dates'
import { allIntegers, dayOf, shuffled, txOf } from './arb-household'

const RUNS = 200
const BRANDS = ['Allegro', 'Zalando', 'Booking.com', 'Media Expert'] as const
const AMOUNTS = [10_000, 9_500, 10_500, 9_000, 11_000, 9_091, 11_001, 25_000] as const

type Spec =
  | { k: 'purchase'; brand: number; amount: number; awaited: number | null; day: number; until: number; closed: boolean }
  | { k: 'back'; brand: number; amount: number; day: number; income: boolean }
  | { k: 'noise'; brand: number; amount: number; day: number; kind: 'income-awaiting' | 'plain' | 'transfer' }

const amountArb = fc.oneof({ arbitrary: fc.constantFrom(...AMOUNTS), weight: 3 }, { arbitrary: fc.integer({ min: 1, max: 60_000 }), weight: 1 })
const specArb: fc.Arbitrary<Spec> = fc.oneof(
  {
    arbitrary: fc.record({
      k: fc.constant('purchase' as const),
      brand: fc.nat(BRANDS.length - 1),
      amount: amountArb,
      awaited: fc.option(amountArb, { nil: null }),
      day: fc.nat(30),
      until: fc.nat(20),
      closed: fc.constantFrom(false, false, false, true)
    }),
    weight: 3
  },
  { arbitrary: fc.record({ k: fc.constant('back' as const), brand: fc.nat(BRANDS.length - 1), amount: amountArb, day: fc.nat(40), income: fc.boolean() }), weight: 3 },
  { arbitrary: fc.record({ k: fc.constant('noise' as const), brand: fc.nat(BRANDS.length - 1), amount: amountArb, day: fc.nat(40), kind: fc.constantFrom('income-awaiting' as const, 'plain' as const, 'transfer' as const) }), weight: 1 }
)

function build(specs: readonly Spec[]): Transaction[] {
  return specs.map((s, i) => {
    const n = i + 1
    const date = dayOf(s.day)
    const counterparty = BRANDS[s.brand]!
    if (s.k === 'purchase') {
      const amount = s.awaited ?? s.amount
      return txOf(n, { date, amount: -s.amount, counterparty, awaitReturn: { amount, until: addDays(date, s.until), closedAt: s.closed ? '2026-10-20T10:00:00.000Z' : null } })
    }
    if (s.k === 'back') return txOf(n, { date, amount: s.amount, counterparty, kind: s.income ? 'income' : 'expense' })
    if (s.kind === 'income-awaiting') return txOf(n, { date, amount: s.amount, counterparty, kind: 'income', awaitReturn: { amount: s.amount, until: addDays(date, 14), closedAt: null } })
    if (s.kind === 'transfer') return txOf(n, { date, amount: s.amount, counterparty, kind: 'transfer' })
    return txOf(n, { date, amount: -s.amount, counterparty })
  })
}

const listArb = fc.array(specArb, { minLength: 1, maxLength: 16 }).map(build)
const todayArb = fc.nat(50).map(dayOf)
/**
 * Ties of W-H2 beside closed purchases (przegląd R1 of E2-6): one brand, awaited amounts whose ±10% overlap the money
 * backs' – 95 zł and 105 zł are as close to 100 zł, 90 zł takes only the first, 110 zł only the second.
 */
const tieSpecArb: fc.Arbitrary<Spec> = fc.oneof(
  fc.record({ k: fc.constant('purchase' as const), brand: fc.constant(0), amount: fc.constantFrom(9_000, 10_000, 11_000), awaited: fc.constant(null), day: fc.nat(10), until: fc.nat(20), closed: fc.boolean() }),
  fc.record({ k: fc.constant('back' as const), brand: fc.constant(0), amount: fc.constantFrom(9_500, 10_500), day: fc.nat(15), income: fc.boolean() })
)
const tieListArb = fc.array(tieSpecArb, { minLength: 5, maxLength: 9 }).map(build)

/** A money back fits a purchase (T289): the same brand, money in of an income or an expense, ±10%, its day or later. */
const fits = (b: Transaction, t: Transaction): boolean =>
  b.amount > 0 && (b.kind === 'income' || b.kind === 'expense') && b.date >= t.date && brandKeyOf(b) !== '' && brandKeyOf(b) === brandKeyOf(t) && Math.abs(b.amount - t.awaitReturn!.amount) <= t.awaitReturn!.amount * RETURN_TOLERANCE

const pairsOf = (list: readonly AwaitedReturn[]) => Object.fromEntries(list.map((r) => [r.tx.id, { refund: r.refund?.id ?? null, state: r.state, days: r.days, amount: r.amount, until: r.until }]))

describe('zwroty w drodze – własności (F34, T289)', () => {
  it('generator: marki testu to różne, niepuste marki (inaczej własności parowania byłyby puste)', () => {
    const keys = BRANDS.map((counterparty, i) => brandKeyOf(txOf(700 + i, { counterparty, amount: -100 })))
    expect(keys.every((k) => k !== '')).toBe(true)
    expect(new Set(keys).size).toBe(BRANDS.length)
  })

  it('czeka tylko zakup (wydatek, pieniądze wychodzą) oznaczony „czekam na zwrot” – każdy dokładnie raz, wpływ nigdy', async () => {
    await fc.assert(
      fc.property(listArb, todayArb, (txs, today) => {
        const out = awaitedReturns(txs, today)
        const expected = txs.filter((t) => t.awaitReturn && t.kind === 'expense' && t.amount < 0).map((t) => t.id)
        expect(out.map((r) => r.tx.id).sort()).toEqual([...expected].sort())
        for (const r of out) {
          expect(r.tx.amount).toBeLessThan(0)
          expect(r.amount).toBe(r.tx.awaitReturn!.amount)
        }
      }),
      { numRuns: RUNS }
    )
  })

  it('jeden wpływ zamyka najwyżej jeden zakup, tylko tej samej marki, ±10%, w dniu zakupu albo później', async () => {
    await fc.assert(
      fc.property(listArb, todayArb, (txs, today) => {
        const out = awaitedReturns(txs, today)
        const used = out.flatMap((r) => (r.refund ? [r.refund.id] : []))
        expect(new Set(used).size).toBe(used.length)
        for (const r of out) {
          if (!r.refund) continue
          expect(fits(r.refund, r.tx), `${r.tx.id} ← ${r.refund.id}`).toBe(true)
          // A purchase never closes itself (T289: money in never awaits – it would be its own return).
          expect(r.refund.id).not.toBe(r.tx.id)
        }
      }),
      { numRuns: RUNS }
    )
  })

  it('zakup bez zwrotu: każdy pasujący wpływ wziął już inny zakup (nic pasującego nie leży wolne)', async () => {
    await fc.assert(
      fc.property(listArb, todayArb, (txs, today) => {
        const out = awaitedReturns(txs, today)
        const used = new Set(out.flatMap((r) => (r.refund ? [r.refund.id] : [])))
        for (const r of out) if (!r.refund) for (const b of txs) if (fits(b, r.tx)) expect(used.has(b.id), `${r.tx.id}: ${b.id} wolny`).toBe(true)
      }),
      { numRuns: RUNS }
    )
  })

  it('zamknięty ręcznie nie zabiera pieniędzy otwartemu: przy otwartym zakupie bez zwrotu żaden zamknięty nie ma wpływu, który do niego pasuje (E2-6)', async () => {
    await fc.assert(
      fc.property(fc.oneof(listArb, tieListArb), todayArb, (txs, today) => {
        const out = awaitedReturns(txs, today)
        const heldByClosed = out.flatMap((r) => (r.refund && r.tx.awaitReturn!.closedAt ? [r.refund] : []))
        for (const r of out) if (!r.refund && !r.tx.awaitReturn!.closedAt) for (const b of heldByClosed) expect(fits(b, r.tx), `${r.tx.id}: ${b.id} u zamkniętego`).toBe(false)
      }),
      { numRuns: RUNS }
    )
  })

  it('otwarte zakupy parują się tak, jakby zamkniętych nie było – te same wpływy, stany i dni (E2-6, przegląd R1)', async () => {
    await fc.assert(
      fc.property(fc.oneof(listArb, tieListArb), todayArb, (txs, today) => {
        const closedPurchase = (t: Transaction) => !!t.awaitReturn?.closedAt && t.kind === 'expense' && t.amount < 0
        const open = awaitedReturns(txs, today).filter((r) => !closedPurchase(r.tx))
        expect(pairsOf(open)).toEqual(pairsOf(awaitedReturns(txs.filter((t) => !closedPurchase(t)), today)))
      }),
      { numRuns: RUNS }
    )
  })

  it('stan: przyszedł ⇔ jest wpływ; inaczej zamknięty ręcznie, po terminie – spóźniony (dni po terminie), przed – czeka (dni do terminu)', async () => {
    await fc.assert(
      fc.property(listArb, todayArb, (txs, today) => {
        const out = awaitedReturns(txs, today)
        for (const r of out) {
          const a = r.tx.awaitReturn!
          const state = r.refund ? 'arrived' : a.closedAt ? 'closed' : today > a.until ? 'late' : 'waiting'
          expect(r.state).toBe(state)
          expect(r.days).toBe(state === 'late' ? daysBetween(a.until, today) : state === 'waiting' ? daysBetween(today, a.until) : 0)
          expect(r.days).toBeGreaterThanOrEqual(0)
        }
        expect(onTheWay(out).every((r) => r.state === 'waiting' || r.state === 'late')).toBe(true)
        expect(onTheWay(out).length).toBe(out.filter((r) => !r.refund && !r.tx.awaitReturn!.closedAt).length)
        expect(allIntegers(pairsOf(out))).toBeNull()
      }),
      { numRuns: RUNS }
    )
  })

  it('domyślnie cała kwota zakupu i 14 dni (T289)', async () => {
    await fc.assert(
      fc.property(fc.integer({ min: -10_000_000, max: -1 }), fc.nat(400).map(dayOf), (amount, date) => {
        const d = defaultReturn({ amount, date })
        expect(d).toEqual({ amount: -amount, until: addDays(date, RETURN_DAYS), closedAt: null })
        expect(Number.isInteger(d.amount)).toBe(true)
      }),
      { numRuns: RUNS }
    )
  })

  it('kolejność rekordów nie zmienia, który wpływ zamyka który zakup (silnik.md)', async () => {
    await fc.assert(
      fc.property(listArb.chain((txs) => fc.tuple(fc.constant(txs), shuffled(txs))), todayArb, ([txs, perm], today) => {
        // Two money backs equally close to a purchase's amount – one above it, one below, or of one amount and day – too
        // (W-H2, T892: the closest amount, then the one no purchase awaiting later fits, then the earlier day, the lower id).
        expect(pairsOf(awaitedReturns(perm, today))).toEqual(pairsOf(awaitedReturns(txs, today)))
      }),
      { numRuns: RUNS }
    )
  })

  // W-H2 (fixed – T892): of two money backs as close to the awaited amount (100 zł: 95 zł and 105 zł), the purchase took
  // the one first on the list – the input's order decided which purchase got which money, so a later purchase (awaiting
  // 112 zł, only 105 zł fits it) was „arrived” or „late” depending on how the records were listed.
  it('W-H2: wybór między wpływami równie bliskimi kwocie nie zależy od kolejności listy', () => {
    const first = txOf(801, { date: dayOf(0), amount: -10_000, counterparty: 'Allegro', awaitReturn: { amount: 10_000, until: dayOf(14), closedAt: null } })
    const second = txOf(802, { date: dayOf(1), amount: -11_200, counterparty: 'Allegro', awaitReturn: { amount: 11_200, until: dayOf(15), closedAt: null } })
    const below = txOf(803, { date: dayOf(5), amount: 9_500, counterparty: 'Allegro', kind: 'income' })
    const above = txOf(804, { date: dayOf(5), amount: 10_500, counterparty: 'Allegro', kind: 'income' })
    const today = dayOf(20)
    const a = awaitedReturns([first, second, below, above], today)
    const b = awaitedReturns([first, second, above, below], today)
    expect(pairsOf(b)).toEqual(pairsOf(a))
  })
})
