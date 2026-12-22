/**
 * Property tests of the docking of ICTTJ payouts (`calc/dock.ts` `deliveries`, `calc/undock.ts`, the split in
 * `calc/fleet.ts`), invariants from the specification and decisions (D55, D56, D72, T15, B17–B22, B69, T341), not the
 * code:
 * - each ICTTJ entry docks at most once and is on the list once (T15); each operation of the bank pairs with one entry at
 *   most (D72);
 * - a pair: the same amount in grosze (in for a withdrawal, out for a return) from 3 days before the entry to 3 working
 *   days after it (D72); one of nearly the amount (≤ max(5 zł, 1%)) a few days further on only as a possible pair (B22);
 * - no pair past the window – Portfel XTB to confirm (D56); before the budget's start – in the opening balances (D72);
 * - an XTB inflow without an entry still docks (D56): nothing coming from XTB after the start is lost;
 * - the ICTTJ boundary: only the trading account's operations (and an inflow typed on Portfel XTB – B69) are deliveries;
 *   „Wycofaj dokowanie” removes only what a docking made on Portfel XTB – never an operation of the bank (T360);
 * - a docking's split never takes more than the money nor leaves any of it undocked (D13, B59);
 * - the order of the records never matters, nothing of the input changes, whole grosze only (silnik.md).
 */
import * as fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { addDays } from '@shared/calc/dates'
import { addWorkingDays, deliveries, deliveryDay, isWalletTyped, NEAR_EXTRA_DAYS, nearAmount, PAIR_DAYS_BEFORE, PAIR_WORKING_DAYS, pendingPairDays, pendingPairsOf, previewDocking, type DeliveriesInput, type Delivery } from '@shared/calc/dock'
import { dockAmount, dockingsByTx, fitSplit, type FleetInput } from '@shared/calc/fleet'
import { undockingOf } from '@shared/calc/undock'
import { createDefaultSettings } from '@shared/defaults'
import type { IctjEntry } from '@shared/ictj'
import { balanceSchema, dockingSchema, ICTJ_POOLS, MBANK_ACCOUNT_ID, monthPlanSchema, SCHEMA_VERSION, XTB_WALLET_ACCOUNT_ID, type Docking, type IctjPool, type Transaction } from '@shared/schema'
import { allIntegers, AT, createdAtOf, dayOf, shuffled, START, txOf, ulidOf } from './arb-household'

const RUNS = 200
const AMOUNTS = [100_000, 50_000, 120_000, 70_000, 33_333] as const

// ---------------------------------------------------------------- records

type TxSpec = {
  k: 'bank' | 'wallet' | 'typed' | 'income' | 'expense'
  base: number
  delta: number
  out: boolean
  day: number
}
type DockSpec = { tx: number; entry: number | null; pool: IctjPool | null; missingTx: boolean }
interface World {
  entries: IctjEntry[]
  transactions: Transaction[]
  dockings: Docking[]
  skipped: string[]
  unread: string[]
  today: string
  coveredTo: string | null
  bankFrom: string | null
  ictjOn: boolean
  complete: boolean
  /** The accounts' opening balances after the start (an account that joined later – T106, DOK-3): id → its day. */
  openings: Map<string, string>
}

const amountArb = fc.oneof({ arbitrary: fc.constantFrom(...AMOUNTS), weight: 4 }, { arbitrary: fc.integer({ min: 1, max: 300_000 }), weight: 1 })
const entryArb = fc.record({ withdrawal: fc.constantFrom(true, true, true, false), amount: amountArb, day: fc.integer({ min: -8, max: 35 }), pool: fc.constantFrom(...ICTJ_POOLS) })
const txArb: fc.Arbitrary<TxSpec> = fc.record({
  k: fc.constantFrom('bank', 'bank', 'bank', 'wallet', 'typed', 'income', 'expense'),
  base: amountArb,
  // A pair of nearly the amount (B22) now and then.
  delta: fc.oneof({ arbitrary: fc.constant(0), weight: 4 }, { arbitrary: fc.integer({ min: -1_500, max: 1_500 }), weight: 1 }),
  out: fc.constantFrom(false, false, false, true),
  day: fc.integer({ min: -10, max: 40 })
})
const dockArb: fc.Arbitrary<DockSpec> = fc.record({
  tx: fc.nat(40),
  entry: fc.option(fc.nat(40), { nil: null, freq: 3 }),
  pool: fc.option(fc.constantFrom(...ICTJ_POOLS), { nil: null }),
  missingTx: fc.constantFrom(false, false, false, false, true)
})

const DOCKING: Docking = dockingSchema.parse({ schemaVersion: SCHEMA_VERSION, id: ulidOf('01KDK', 1), createdAt: AT, updatedAt: AT, date: START, transactionId: ulidOf('01KTX', 1) })

const worldArb: fc.Arbitrary<World> = fc
  .record({
    entries: fc.array(entryArb, { maxLength: 8 }),
    txs: fc.array(txArb, { maxLength: 10 }),
    // Operations made after an entry (its amount, a few days around it – or nearly its amount): pairs to find.
    mirrors: fc.array(fc.record({ entry: fc.nat(40), shift: fc.integer({ min: -4, max: 9 }), near: fc.constantFrom(0, 0, 0, -800, 400, 1_100), k: fc.constantFrom<TxSpec['k']>('bank', 'bank', 'bank', 'wallet', 'typed') }), { maxLength: 6 }),
    docks: fc.array(dockArb, { maxLength: 5 }),
    skipped: fc.array(fc.nat(40), { maxLength: 2 }),
    unread: fc.array(fc.nat(40), { maxLength: 1 }),
    today: fc.integer({ min: 0, max: 50 }),
    coveredTo: fc.option(fc.integer({ min: -5, max: 50 }), { nil: null }),
    bankFrom: fc.option(fc.integer({ min: -30, max: 5 }), { nil: null }),
    ictjOn: fc.constantFrom(true, true, true, false),
    complete: fc.boolean(),
    // The bank's operations of one import share their moment (`createdAt` – the import's `now`): ties broken by id (T897).
    oneImport: fc.boolean(),
    // mBank or Portfel XTB joining after the start now and then (T106): the money before its opening is in it (DOK-3).
    bankOpening: fc.option(fc.integer({ min: -5, max: 30 }), { nil: null, freq: 2 }),
    walletOpening: fc.option(fc.integer({ min: -5, max: 30 }), { nil: null, freq: 2 })
  })
  .map((w) => {
    const entries: IctjEntry[] = w.entries.map((e, i) => ({ id: ulidOf('01KEN', i + 1), kind: e.withdrawal ? 'withdrawal' : 'return', date: dayOf(e.day), amount: e.amount, pool: e.pool, note: '', updatedAt: null }))
    const mirrored: TxSpec[] = w.entries.length
      ? w.mirrors.map((m) => {
          const e = w.entries[m.entry % w.entries.length]!
          return { k: m.k, base: e.amount, delta: m.near, out: !e.withdrawal, day: e.day + m.shift }
        })
      : []
    const transactions: Transaction[] = [...w.txs, ...mirrored].map((s, i) => {
      const n = i + 1
      const amount = Math.max(1, s.base + s.delta)
      const date = dayOf(s.day)
      const bank = { format: 'mbank' as const, key: `row-${n}`, description: '', counterparty: 'XTB S.A.', operation: '', category: '', pending: false, importedAt: AT }
      switch (s.k) {
        case 'bank':
          return txOf(n, { date, kind: 'trading', amount: s.out ? -amount : amount, counterparty: 'XTB S.A.', bank, ...(w.oneImport ? { createdAt: AT, updatedAt: AT } : {}) })
        case 'wallet':
          return txOf(n, { date, kind: 'trading', amount: s.out ? -amount : amount, counterparty: 'XTB', accountId: XTB_WALLET_ACCOUNT_ID })
        case 'typed':
          // An inflow typed on Portfel XTB by hand (B69).
          return txOf(n, { date, kind: 'income', amount, accountId: XTB_WALLET_ACCOUNT_ID })
        case 'income':
          // An ordinary income of the bank from a name like XTB's: never a delivery (only the trading account's are).
          return txOf(n, { date, kind: 'income', amount, counterparty: 'XTB S.A.', bank })
        case 'expense':
          return txOf(n, { date, kind: 'expense', amount: -amount, counterparty: 'XTB S.A.', bank })
      }
    })
    // A docking is made for an inflow of the trading account or one typed on Portfel XTB (B69); the editor refuses to change
    // a docked operation's kind (`DOCKED_KIND_REFUSAL`).
    const dockable = transactions.filter((t) => t.kind === 'trading' || isWalletTyped(t))
    const dockings: Docking[] = w.docks.map((d, i) => {
      const t = dockable.length ? dockable[d.tx % dockable.length]! : null
      const e = d.entry != null && entries.length ? entries[d.entry % entries.length]! : null
      return {
        ...DOCKING,
        id: ulidOf('01KDK', i + 1),
        createdAt: createdAtOf(1000 + i),
        updatedAt: createdAtOf(1000 + i),
        date: t?.date ?? START,
        transactionId: d.missingTx || !t ? ulidOf('01KTX', 900 + i) : t.id,
        ictjEntryId: e?.id ?? (d.entry != null ? ulidOf('01KEN', 900 + d.entry) : null),
        pool: d.pool ?? e?.pool ?? null
      }
    })
    const pick = (list: number[]) => (entries.length ? [...new Set(list.map((x) => entries[x % entries.length]!.id))] : [])
    return {
      entries,
      transactions,
      dockings,
      skipped: pick(w.skipped),
      unread: pick(w.unread),
      today: dayOf(w.today),
      coveredTo: w.coveredTo == null ? null : dayOf(w.coveredTo),
      bankFrom: w.bankFrom == null ? null : dayOf(w.bankFrom),
      ictjOn: w.ictjOn,
      complete: w.complete,
      openings: new Map([
        ...(w.bankOpening == null ? [] : [[MBANK_ACCOUNT_ID, dayOf(w.bankOpening)] as const]),
        ...(w.walletOpening == null ? [] : [[XTB_WALLET_ACCOUNT_ID, dayOf(w.walletOpening)] as const])
      ])
    }
  })

const inputOf = (w: World): DeliveriesInput => ({
  entries: w.entries,
  transactions: w.transactions,
  dockings: w.dockings,
  start: START,
  today: w.today,
  skipped: w.skipped,
  ictjOn: w.ictjOn,
  entriesComplete: w.complete,
  unreadEntries: w.unread,
  coveredTo: w.coveredTo,
  bankFrom: w.bankFrom,
  openings: w.openings
})

/** The engine runs an operation from its account's opening balance on (T106) – a delivery before it is in that balance. */
const opened = (w: World, accountId: string, date: string) => date >= (w.openings.get(accountId) ?? '')

/** A delivery's essence, independent of object identity. */
const essence = (d: Delivery) => ({ ...d, transaction: d.transaction?.id ?? null, docking: d.docking?.id ?? null, extra: d.extra.map((x) => [x.docking.id, x.transaction.id]), orphans: d.orphans.map((o) => o.id).sort() })

const windowOf = (e: IctjEntry) => ({ from: addDays(e.date, -PAIR_DAYS_BEFORE), until: addWorkingDays(e.date, PAIR_WORKING_DAYS) })

// ---------------------------------------------------------------- properties

describe('dokowanie wypłat z ICTTJ – własności (D55, D56, D72, T15, B17–B22, B69)', () => {
  it('każdy wpis ICTTJ na liście dokładnie raz (dokuje najwyżej raz – T15), klucze bez powtórzeń, operacja w jednej dostawie', async () => {
    await fc.assert(
      fc.property(worldArb, (w) => {
        const out = deliveries(inputOf(w))
        const keys = out.map((d) => d.key)
        expect(new Set(keys).size).toBe(keys.length)
        for (const e of w.entries) expect(keys.filter((k) => k === `ictj:${e.id}`), e.id).toHaveLength(1)
        // D72: each operation pairs with one entry at most – the extra dockings of an entry (B17) are the only others.
        const used = out.flatMap((d) => [...(d.transaction ? [d.transaction.id] : []), ...d.extra.map((x) => x.transaction.id)])
        expect(new Set(used).size).toBe(used.length)
      }),
      { numRuns: RUNS }
    )
  })

  it('granica ICTTJ: dostawą jest tylko operacja konta tradingowego albo wpływ wpisany na Portfelu XTB (B69) – nigdy zwykły przychód ani wydatek', async () => {
    await fc.assert(
      fc.property(worldArb, (w) => {
        const out = deliveries(inputOf(w))
        for (const d of out) {
          const t = d.transaction
          if (t) expect(t.kind === 'trading' || (isWalletTyped(t) && t.accountId === XTB_WALLET_ACCOUNT_ID), `${d.key}: ${t.kind} ${t.accountId}`).toBe(true)
          // D56: an XTB inflow without an entry – money in from the trading account; money out only docked with an entry
          // deleted in ICTTJ since (B21, DOK-2: its pool still counts – to split again).
          if (!d.entry) {
            expect(t?.kind).toBe('trading')
            expect(Math.abs(t!.amount)).toBe(d.amount)
            expect(d.direction).toBe(t!.amount > 0 ? 'in' : 'out')
            if (d.direction === 'out') expect(d.entryGone).toBe(true)
          }
        }
      }),
      { numRuns: RUNS }
    )
  })

  it('para wpisu: ta sama kwota w oknie −3 dni … +3 dni robocze (D72); para innej kwoty tylko „prawie tyle” i trochę dalej (B22)', async () => {
    await fc.assert(
      fc.property(worldArb, (w) => {
        for (const d of deliveries(inputOf(w))) {
          const e = d.entry
          const t = d.transaction
          if (!e || !t || d.state === 'docked') continue
          const sign = e.kind === 'withdrawal' ? 1 : -1
          const { from, until } = windowOf(e)
          expect(d.direction).toBe(sign > 0 ? 'in' : 'out')
          // A pair of nearly the amount says so in every state – before the start too (W-H3, T893).
          expect(d.mismatch).toBe(d.near)
          if (d.near) {
            expect(t.kind).toBe('trading')
            expect(Math.sign(t.amount)).toBe(sign)
            expect(nearAmount(Math.abs(t.amount), e.amount)).toBe(true)
            expect(t.date >= from && t.date <= addDays(until, NEAR_EXTRA_DAYS), `${t.date} poza ${from}…${until}+${NEAR_EXTRA_DAYS}`).toBe(true)
          } else {
            expect(t.amount).toBe(sign * e.amount)
            expect(t.date >= from && t.date <= until, `${t.date} poza ${from}…${until}`).toBe(true)
          }
          expect(d.walletTyped).toBe(t.kind !== 'trading')
          // D72 / B19: the money in the bank before the start – in the opening balances; after it – to dock. Before its
          // account's opening balance – in that one (T106, DOK-3).
          if (d.state === 'pending') expect(t.date >= START && opened(w, t.accountId, t.date)).toBe(true)
          if (d.state === 'before-start') expect(t.date < START || (!!d.opening && !opened(w, t.accountId, t.date))).toBe(true)
          if (d.state === 'skipped') expect(w.skipped).toContain(e.id)
        }
      }),
      { numRuns: RUNS }
    )
  })

  it('wpis bez pary: po oknie Portfel XTB do potwierdzenia (D56), sprzed startu w saldach otwarcia (D72), inaczej czeka', async () => {
    await fc.assert(
      fc.property(worldArb, (w) => {
        for (const d of deliveries(inputOf(w))) {
          if (!d.entry || d.transaction) continue
          if (d.wallet) {
            expect(d.state).toBe('pending')
            expect(w.today > windowOf(d.entry).until).toBe(true)
            expect(d.entry.date >= START).toBe(true)
          }
          // Its money on Portfel XTB before that account's opening balance – in it (T106, DOK-3).
          if (d.state === 'before-start') expect(d.entry.date < START || (!!d.opening && !opened(w, XTB_WALLET_ACCOUNT_ID, d.entry.date))).toBe(true)
          if (d.state === 'pending') expect(d.wallet).toBe(true)
          if (d.state === 'waiting') expect(d.wallet).toBe(false)
          expect(d.state).not.toBe('docked')
        }
      }),
      { numRuns: RUNS }
    )
  })

  it('nic nie ginie (D56): każdy wpływ z konta tradingowego od startu jest na liście dokładnie raz – z wpisem albo bez', async () => {
    await fc.assert(
      fc.property(worldArb, (w) => {
        const out = deliveries(inputOf(w))
        for (const t of w.transactions) {
          if (t.kind !== 'trading' || t.amount <= 0 || t.date < START || !opened(w, t.accountId, t.date)) continue
          const n = out.filter((d) => d.transaction?.id === t.id || d.extra.some((x) => x.transaction.id === t.id)).length
          expect(n, t.id).toBe(1)
        }
      }),
      { numRuns: RUNS }
    )
  })

  it('nic nie ginie (B21, DOK-2): każda operacja konta tradingowego od startu zadokowana z wpisem ICTTJ jest na liście dokładnie raz – z wpisem, z rekordu dokowania albo jako „wpis usunięty”', async () => {
    await fc.assert(
      fc.property(worldArb, (w) => {
        const out = deliveries(inputOf(w))
        // The docking that counts for an operation (the engine's – T64): its pool decides, so the list shows it.
        const counting = dockingsByTx(w.dockings)
        for (const t of w.transactions) {
          if (t.kind !== 'trading' || t.amount === 0 || t.date < START || !opened(w, t.accountId, t.date) || !counting.get(t.id)?.ictjEntryId) continue
          const n = out.filter((d) => d.transaction?.id === t.id || d.extra.some((x) => x.transaction.id === t.id)).length
          expect(n, t.id).toBe(1)
        }
      }),
      { numRuns: RUNS }
    )
  })

  it('policzone jak w silniku (DOK-3): nic do podziału sprzed salda otwarcia konta – ani para, ani wpływ bez wpisu, ani „Portfel XTB?”', async () => {
    await fc.assert(
      fc.property(worldArb, (w) => {
        for (const d of deliveries(inputOf(w))) {
          if (d.state === 'pending' && d.transaction) expect(opened(w, d.transaction.accountId, d.transaction.date), d.key).toBe(true)
          if (d.wallet) {
            expect(opened(w, XTB_WALLET_ACCOUNT_ID, d.entry!.date), d.key).toBe(true)
            // The window's first day seen: from mBank's opening balance (a pair before it is in that balance), or the bank's
            // history from it (AF-47, DOK-3).
            const { from } = windowOf(d.entry!)
            expect((from >= START && opened(w, MBANK_ACCOUNT_ID, from)) || (w.bankFrom != null && w.bankFrom <= from), d.key).toBe(true)
          }
          // „W saldzie otwarcia konta” – only after the budget's start, never to split.
          if (d.opening) expect([d.state, deliveryDay(d) >= START]).toEqual(['before-start', true])
        }
      }),
      { numRuns: RUNS }
    )
  })

  it('kolejność wpisów, operacji i dokowań nie zmienia listy; wejście bez zmian; całe grosze', async () => {
    await fc.assert(
      fc.property(
        worldArb.chain((w) => fc.tuple(fc.constant(w), shuffled(w.entries), shuffled(w.transactions), shuffled(w.dockings), shuffled(w.skipped))),
        ([w, entries, transactions, dockings, skipped]) => {
          const input = inputOf(w)
          const copy = structuredClone(input)
          const a = deliveries(input)
          expect(input).toEqual(copy)
          const b = deliveries({ ...input, entries, transactions, dockings, skipped })
          expect(b.map(essence)).toEqual(a.map(essence))
          expect(allIntegers(a.map((d) => ({ amount: d.amount, extra: d.extra.length })))).toBeNull()
          for (const d of a) expect(d.amount).toBeGreaterThan(0)
        }
      ),
      { numRuns: RUNS }
    )
  })

  it('para do zadokowania liczona według puli wpisu (T341): tylko niezadokowana para wpisu, z jego pulą i dniem', async () => {
    await fc.assert(
      fc.property(worldArb, (w) => {
        const out = deliveries(inputOf(w))
        const pairs = pendingPairsOf(out)
        for (const [txId, p] of pairs) {
          const d = out.find((x) => x.transaction?.id === txId)!
          expect(d.state).toBe('pending')
          expect(d.docking).toBeNull()
          expect(p).toEqual({ pool: d.entry!.pool, entryDate: d.entry!.date })
        }
        const days = pendingPairDays(out)
        expect(days).toEqual([...new Set(days)].sort())
      }),
      { numRuns: RUNS }
    )
  })

  it('„Wycofaj dokowanie” usuwa dokowania wpisu i tylko operacje zrobione przez dokowanie na Portfelu XTB – nigdy operacji banku (T360)', async () => {
    await fc.assert(
      fc.property(worldArb, (w) => {
        for (const d of deliveries(inputOf(w))) {
          const u = undockingOf(d)
          if (d.state !== 'docked' || !d.docking || !d.transaction) {
            expect(u).toBeNull()
            continue
          }
          expect(u!.dockings.map((x) => x.id)).toEqual([d.docking.id, ...d.extra.map((x) => x.docking.id)])
          for (const t of u!.transactions) {
            expect(t.accountId).toBe(XTB_WALLET_ACCOUNT_ID)
            expect(t.bank).toBeNull()
            expect(t.kind).toBe('trading')
          }
        }
      }),
      { numRuns: RUNS }
    )
  })

  // W-H3 (fixed – T893): an entry of the start day whose possible pair of nearly the amount (B22: 1 200,00 zł in the bank,
  // 1 188,12 zł in ICTTJ) came the day before the start went „sprzed startu” with that operation as if it were its pair –
  // without `near` / `mismatch` (nor `walletTyped` for an inflow typed on Portfel XTB), so the list never said the
  // amounts differ (B22: a possible pair is to confirm). It stays before the start (B19: the money of the bank decides).
  it('W-H3: para „prawie tej kwoty” sprzed startu jest oznaczona jako inna kwota', () => {
    const e: IctjEntry = { id: ulidOf('01KEN', 801), kind: 'withdrawal', date: START, amount: 118_812, pool: 'current', note: '', updatedAt: null }
    const t = txOf(801, { date: dayOf(-1), kind: 'trading', amount: 120_000, counterparty: 'XTB S.A.' })
    const [d] = deliveries({ entries: [e], transactions: [t], dockings: [], start: START, today: dayOf(10), skipped: [], ictjOn: true, coveredTo: null })
    expect(d).toMatchObject({ state: 'before-start', transaction: { id: t.id } })
    expect(d).toMatchObject({ near: true, mismatch: true })
  })

  it('kolejność dokowania (D13): osłony, kadłub i cele razem = cały wpływ, nikt nie dostaje ponad swój brak', async () => {
    const layer = fc.record({ amount: fc.integer({ min: -100_000, max: 3_000_000 }), target: fc.nat(3_000_000) })
    await fc.assert(
      fc.property(
        fc.integer({ min: -100_000, max: 5_000_000 }),
        layer,
        layer,
        fc.array(layer, { maxLength: 4 }),
        fc.boolean(),
        (amount, sh, hu, goals, noTargets) => {
          const gs = goals.map((g, i) => ({ id: ulidOf('01KGO', i + 1), ...g }))
          const split = dockAmount(amount, { shields: sh.amount, hull: hu.amount, goals: gs }, noTargets ? { shields: null, hull: null } : { shields: sh.target, hull: hu.target })
          const goalSum = Object.values(split.goals).reduce((a, v) => a + v, 0)
          expect(split.shields + split.hull + goalSum).toBe(Math.max(0, amount))
          expect(split.hull).toBeGreaterThanOrEqual(0)
          expect(split.free).toBeGreaterThanOrEqual(0)
          expect(split.free).toBeLessThanOrEqual(split.shields)
          if (!noTargets) expect(split.hull).toBeLessThanOrEqual(Math.max(0, hu.target - hu.amount))
          for (const g of gs) expect(split.goals[g.id] ?? 0).toBeLessThanOrEqual(Math.max(0, g.target - g.amount))
          expect(allIntegers(split)).toBeNull()
        }
      ),
      { numRuns: RUNS }
    )
  })

  it('podział z okna dopasowany do kwoty (B59): części razem = cały wpływ, żadna ponad zapisaną, reszta w osłonach', async () => {
    await fc.assert(
      fc.property(fc.integer({ min: -10_000, max: 2_000_000 }), fc.nat(1_000_000), fc.nat(1_000_000), fc.array(fc.nat(1_000_000), { maxLength: 4 }), (amount, hull, taxHold, goals) => {
        const saved = { hull, taxHold, goals: Object.fromEntries(goals.map((g, i) => [ulidOf('01KGO', i + 1), g])) }
        const fit = fitSplit(amount, saved)
        const goalSum = Object.values(fit.goals).reduce((a, v) => a + v, 0)
        expect(fit.hull + fit.taxHold + goalSum + fit.shields).toBe(Math.max(0, amount))
        expect(fit.shields).toBeGreaterThanOrEqual(0)
        expect(fit.hull).toBeLessThanOrEqual(hull)
        expect(fit.taxHold).toBeLessThanOrEqual(taxHold)
        for (const [id, g] of Object.entries(fit.goals)) expect(g).toBeLessThanOrEqual(saved.goals[id]!)
      }),
      { numRuns: RUNS }
    )
  })

  it('podgląd dokowania (silnik): wpływ z XTB rozchodzi się po warstwach co do grosza – z podziałem z okna albo według puli', async () => {
    const s = createDefaultSettings(AT).settings
    const ship: FleetInput = {
      settings: { ...s, budget: { ...s.budget, start: START, initial: { shields: 1_264_000, hull: 1_500_000, goals: {} } }, layers: { ...s.layers, assumedCosts: 365_000 } },
      balances: [balanceSchema.parse({ schemaVersion: SCHEMA_VERSION, id: ulidOf('01KBA', 1), createdAt: AT, updatedAt: AT, date: START, accountId: MBANK_ACCOUNT_ID, kind: 'opening', amount: 2_764_000 })],
      months: [monthPlanSchema.parse({ schemaVersion: SCHEMA_VERSION, id: ulidOf('01KMP', 1), createdAt: AT, updatedAt: AT, month: '2026-10', salary: 400_000 })],
      transactions: [],
      now: '2026-10-20T12:00:00+02:00'
    }
    await fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 2_000_000 }),
        fc.integer({ min: 0, max: 18 }),
        fc.constantFrom<IctjPool | null>(null, ...ICTJ_POOLS),
        fc.option(fc.record({ hull: fc.nat(1_500_000), taxHold: fc.nat(1_500_000) }), { nil: null }),
        fc.boolean(),
        (amount, day, pool, split, wallet) => {
          const t = txOf(1, { date: dayOf(day), kind: 'trading', amount, counterparty: 'XTB', ...(wallet ? { accountId: XTB_WALLET_ACCOUNT_ID } : {}) })
          const d: Docking = { ...DOCKING, transactionId: t.id, date: t.date, pool, split: split ? { shields: 0, hull: split.hull, taxHold: split.taxHold, goals: {} } : null }
          const m = previewDocking(ship, t, d)
          const goals = Object.values(m.goals ?? {}).reduce((a, v) => a + v, 0)
          expect((m.shields ?? 0) + (m.hull ?? 0) + (m.taxHold ?? 0) + goals, JSON.stringify(m)).toBe(amount)
          // No money of it the household's, the energy's or a loan's.
          expect(m.energy ?? 0).toBe(0)
          expect(m.deposit ?? 0).toBe(0)
          expect(m.house ?? 0).toBe(0)
          if (!split && pool === 'tax') expect(m).toEqual({ taxHold: amount })
        }
      ),
      { numRuns: 25 }
    )
  })
})
