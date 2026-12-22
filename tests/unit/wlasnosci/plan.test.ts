/**
 * Property tests (fast-check) of the month's plan (`calc/plan.ts`): the proposals of the wizard and the plan (D70), the
 * salary's split (spec „Podział pensji”), the tanks' installments (spec: „OC 1 240 zł rocznie = 11 × 103,33 zł +
 * 103,37 zł”, T29), the month ahead (T346, T658), the debriefing (N6, N11, AP-36) and the loot's decision (D18).
 * The invariants come from the spec and the decisions, never from the code: each `it` names its source.
 */
import * as fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { envelopeKind, type Category } from '@shared/schema/budget'
import { addMonths, daysInMonth, monthOf } from '@shared/calc/dates'
import { costOf } from '@shared/calc/operations'
import {
  debriefing,
  lootChange,
  lootDecision,
  monthAhead,
  monthToDate,
  percentile,
  planFor,
  proposeEnvelopes,
  proposeSalary,
  salarySplit,
  simulateCargo,
  tankRate,
  transactionsOfMonth,
  ENVELOPE_STEP
} from '@shared/calc/plan'
import { createDefaultSettings } from '@shared/defaults'
import { goalSchema, SCHEMA_VERSION, type Container, type Goal, type Transaction } from '@shared/schema'
import { AT, arbAmount, arbMonth, arbShuffled, container, dayIn, monthPlan, notWhole, tx, ulid } from './arb-plan'

const RUNS = { numRuns: 200 }
const categories: Category[] = createDefaultSettings(AT).settings.categories
const mains = categories.filter((c) => !c.parentId)
const subs = categories.filter((c) => c.parentId)
const zl = (v: number) => Math.round(v * 100)

/** Expenses (some split into lines, refundable, of a container, without a category) of a few months from `from`. */
const arbExpenses = (from: string, months: number, ids = 0): fc.Arbitrary<Transaction[]> =>
  fc
    .array(
      fc.record({
        k: fc.integer({ min: 0, max: months - 1 }),
        day: fc.integer({ min: 1, max: 31 }),
        amount: fc.oneof(fc.integer({ min: 1, max: 200_000 }), fc.integer({ min: 1, max: 100_000_000 })),
        cat: fc.option(fc.constantFrom(...categories.map((c) => c.id)), { nil: null }),
        refundable: fc.boolean(),
        kind: fc.constantFrom('expense' as const, 'expense' as const, 'expense' as const, 'income' as const, 'transfer' as const),
        container: fc.option(fc.integer({ min: 1, max: 3 }), { nil: null }),
        split: fc.option(fc.tuple(fc.integer({ min: 1, max: 99 }), fc.constantFrom(...subs.map((c) => c.id)), fc.boolean()), { nil: null })
      }),
      { maxLength: 30 }
    )
    .map((rows) =>
      rows.map((r, i) => {
        const date = dayIn(addMonths(from, r.k), r.day)
        const amount = r.kind === 'income' ? r.amount : -r.amount
        const over: Partial<Transaction> = { kind: r.kind, categoryId: r.kind === 'expense' ? r.cat : null, refundable: r.kind === 'expense' && r.refundable && !r.split, containerId: r.kind === 'expense' && r.container ? ulid(r.container, '01KC') : null }
        if (r.kind === 'expense' && r.split) {
          const first = -Math.floor((r.amount * r.split[0]) / 100)
          over.splits = [
            { id: ulid(ids + 2 * i + 1, '01KS'), amount: first, categoryId: r.cat, refundable: false },
            { id: ulid(ids + 2 * i + 2, '01KS'), amount: amount - first, categoryId: r.split[1], refundable: r.split[2] }
          ] as Transaction['splits']
        }
        return tx(ulid(ids + i + 1), date, amount, over)
      })
    )

describe('propozycje kreatora i planu (D70) – własności', () => {
  it('pensja: średnie koszty netto z pełnych miesięcy w górę do pełnych 100 zł (co najmniej 100 zł); kolejność operacji bez znaczenia', async () => {
    await fc.assert(
      fc.property(
        arbExpenses('2026-01', 8).chain((txs) => fc.tuple(fc.constant(txs), arbShuffled(txs), fc.integer({ min: 1, max: 6 }))),
        ([txs, shuffled, count]) => {
          const covered = Array.from({ length: count }, (_, i) => addMonths('2026-01', i + 8 - count))
          const p = proposeSalary(txs, '2026-09', covered)!
          expect(p).not.toBeNull()
          expect(p.months).toEqual(covered.slice(-6))
          const costs = p.months.map((m) => txs.filter((t) => monthOf(t.date) === m).reduce((a, t) => a + costOf(t), 0))
          expect(p.average).toBe(Math.round(costs.reduce((a, c) => a + c, 0) / p.months.length))
          expect(p.amount % zl(100)).toBe(0)
          expect(p.amount).toBeGreaterThanOrEqual(zl(100))
          expect(p.amount).toBeGreaterThanOrEqual(p.average)
          if (p.average > 0) expect(p.amount - p.average).toBeLessThan(zl(100))
          expect(proposeSalary(shuffled, '2026-09', covered)).toEqual(p)
        }
      ),
      RUNS
    )
  })

  it('koperty: średnie wydatki kategorii głównej z 3 pełnych miesięcy do 10 zł, nigdy poniżej 0; tylko kategorie z kopertą; kolejność operacji bez znaczenia', async () => {
    await fc.assert(
      fc.property(
        arbExpenses('2026-05', 4).chain((txs) => fc.tuple(fc.constant(txs), arbShuffled(txs))),
        ([txs, shuffled]) => {
          const covered = ['2026-05', '2026-06', '2026-07', '2026-08']
          const p = proposeEnvelopes(txs, categories, '2026-09', [], covered)
          expect(p.months).toEqual(covered.slice(-3))
          expect(notWhole(p)).toBeNull()
          for (const e of p.envelopes) {
            const main = mains.find((c) => c.id === e.categoryId)!
            expect(envelopeKind(main)).toBe(e.kind)
            expect(e.limit % ENVELOPE_STEP).toBe(0)
            expect(e.limit).toBeGreaterThanOrEqual(0)
            expect(Math.abs(e.limit - Math.max(0, e.average))).toBeLessThanOrEqual(ENVELOPE_STEP / 2)
          }
          expect(p.envelopes.map((e) => e.categoryId)).toEqual(mains.filter((c) => envelopeKind(c) && !c.archived).map((c) => c.id))
          expect(proposeEnvelopes(shuffled, categories, '2026-09', [], covered)).toEqual(p)
        }
      ),
      RUNS
    )
  })

  it('percentyl (F23 – p75 rachunku zmiennego): jedna z kwot, rośnie z q, kolejność kwot bez znaczenia', async () => {
    await fc.assert(
      fc.property(fc.array(fc.integer({ min: 0, max: 1_000_000_000 }), { minLength: 1, maxLength: 30 }), fc.double({ min: 0, max: 1, noNaN: true }), fc.double({ min: 0, max: 1, noNaN: true }), (values, a, b) => {
        const [lo, hi] = a <= b ? [a, b] : [b, a]
        expect(values).toContain(percentile(values, lo))
        expect(percentile(values, lo)).toBeLessThanOrEqual(percentile(values, hi))
        expect(percentile([...values].reverse(), lo)).toBe(percentile(values, lo))
      }),
      RUNS
    )
  })
})

describe('podział pensji (spec „Podział pensji”) – własności', () => {
  const arbContainers = fc.array(
    fc.record({ amount: arbAmount(50_000_000), cycle: fc.constantFrom(1, 1, 2, 3, 6, 12, 24), due: fc.integer({ min: 0, max: 30 }), from: fc.option(fc.integer({ min: 0, max: 20 }), { nil: null }) }),
    { maxLength: 6 }
  )
  const build = (rows: ReadonlyArray<{ amount: number; cycle: number; due: number; from: number | null }>): Container[] =>
    rows.map((r, i) => container(ulid(i + 1, '01KC'), { amount: r.amount, cycleMonths: r.cycle, dueMonth: addMonths('2026-01', r.due), from: r.from == null ? null : addMonths('2026-01', r.from) }))

  it('przydzielone = stałe koszty + odkładki + raty celów + koperty; nieprzydzielone = pensja − przydzielone; dzienny przydział = koperty codzienne ÷ dni miesiąca; kolejność kontenerów nie zmienia sum', async () => {
    await fc.assert(
      fc.property(
        arbContainers.chain((rows) => fc.tuple(fc.constant(rows), arbShuffled(rows))),
        fc.integer({ min: 0, max: 30 }),
        arbAmount(20_000_000),
        fc.dictionary(fc.constantFrom(...mains.map((c) => c.id)), arbAmount(5_000_000)),
        fc.nat(1_000_000),
        ([rows, shuffled], k, salary, envelopes, loot) => {
          const month = addMonths('2026-01', k)
          const cs = build(rows)
          const split = salarySplit({ salary, envelopes }, month, cs, categories, undefined, loot)
          expect(notWhole(split)).toBeNull()
          const env = split.envelopes.planned.total + split.envelopes.daily.total
          expect(split.allocated).toBe(split.cargo.total + split.tanks.total + split.rates.total + env)
          expect(split.unallocated).toBe(salary - split.allocated)
          expect(split.cargo.total).toBe(split.cargo.items.reduce((a, x) => a + x.amount, 0))
          expect(split.tanks.total).toBe(split.tanks.items.reduce((a, x) => a + x.amount, 0))
          // Each envelope of the plan once, in its kind; the limits are the plan's.
          const listed = [...split.envelopes.planned.items, ...split.envelopes.daily.items]
          for (const it of listed) expect(it.limit).toBe(envelopes[it.categoryId] ?? 0)
          expect(env).toBe(Object.entries(envelopes).filter(([id]) => envelopeKind(mains.find((c) => c.id === id))).reduce((a, [, v]) => a + v, 0))
          expect(split.dailyBase).toBe(Math.floor((split.envelopes.daily.total + loot) / daysInMonth(month)))
          const other = salarySplit({ salary, envelopes }, month, build(shuffled), categories, undefined, loot)
          expect([other.cargo.total, other.tanks.total, other.allocated, other.unallocated, other.dailyBase]).toEqual([split.cargo.total, split.tanks.total, split.allocated, split.unallocated, split.dailyBase])
        }
      ),
      RUNS
    )
  })
})

describe('odkładki (spec „Odkładki”, T3, T29) – własności', () => {
  it('przykład ze specyfikacji: OC 1 240 zł rocznie = 11 × 103,33 zł + 103,37 zł', () => {
    const oc = container(ulid(1, '01KC'), { amount: zl(1240), cycleMonths: 12, dueMonth: '2027-03' })
    const rates = Array.from({ length: 12 }, (_, i) => tankRate(oc, addMonths('2026-04', i)).nominal)
    expect(rates).toEqual([...Array(11).fill(zl(103.33)), zl(103.37)])
  })

  it('raty planu w jednym cyklu sumują się do opłaty, ostatnia z resztą groszy (różnica < długość cyklu)', async () => {
    await fc.assert(
      fc.property(arbAmount(), fc.integer({ min: 2, max: 60 }), fc.integer({ min: 0, max: 60 }), (amount, cycle, due) => {
        const c = container(ulid(1, '01KC'), { amount, cycleMonths: cycle, dueMonth: addMonths('2026-01', due) })
        const dueMonth = addMonths('2026-01', due + cycle)
        const rates = Array.from({ length: cycle }, (_, i) => tankRate(c, addMonths(dueMonth, i - cycle + 1)).nominal)
        expect(rates.reduce((a, x) => a + x, 0)).toBe(amount)
        for (const r of rates.slice(0, -1)) expect(r).toBe(rates[0])
        expect(rates.at(-1)! - rates[0]!).toBeGreaterThanOrEqual(0)
        expect(rates.at(-1)! - rates[0]!).toBeLessThan(cycle)
      }),
      RUNS
    )
  })

  it('opłata dodana w trakcie cyklu (zbiornik poniżej planu): raty nadrabiają – zbiornik w miesiącu płatności ma dokładnie opłatę; żadna rata nie jest ujemna (T29)', async () => {
    await fc.assert(
      fc.property(arbAmount(), fc.integer({ min: 2, max: 24 }), fc.nat(), fc.nat(100), (amount, cycle, at, fill) => {
        const dueMonth = '2027-06'
        const c = container(ulid(1, '01KC'), { amount, cycleMonths: cycle, dueMonth })
        const index = at % cycle
        // What the plan's installments would have collected by now – the tank holds at most that.
        const expected = Array.from({ length: index }, (_, i) => tankRate(c, addMonths(dueMonth, i - cycle + 1)).nominal).reduce((a, x) => a + x, 0)
        let tank = Math.floor((expected * fill) / 100)
        for (let i = index; i < cycle; i++) {
          const r = tankRate(c, addMonths(dueMonth, i - cycle + 1), { tank }).rate
          expect(r).toBeGreaterThanOrEqual(0)
          expect(Number.isInteger(r)).toBe(true)
          tank += r
        }
        expect(tank).toBe(amount)
      }),
      RUNS
    )
  })
})

describe('miesiąc naprzód (monthAhead – T346, T658, F15, C20) – własności', () => {
  const arbAhead = fc.record({
    fees: fc.array(fc.record({ amount: arbAmount(20_000_000), cycle: fc.integer({ min: 2, max: 24 }), due: fc.integer({ min: 0, max: 30 }), tank: fc.nat(10_000_000), paid: fc.boolean() }), { maxLength: 5 }),
    monthly: fc.array(arbAmount(5_000_000), { maxLength: 2 }),
    goals: fc.array(fc.record({ target: arbAmount(50_000_000), saved: fc.nat(100), deadline: fc.integer({ min: 0, max: 24 }), priority: fc.integer({ min: 1, max: 5 }) }), { maxLength: 3 }),
    // One plan a month (B46 – `monthPlanId`: the month's id).
    salaries: fc.uniqueArray(fc.tuple(fc.integer({ min: -3, max: 6 }), arbAmount(20_000_000)), { maxLength: 3, selector: ([k]) => k }),
    ahead: fc.integer({ min: 1, max: 6 })
  })
  const NOW = '2026-10'
  const setup = (r: typeof arbAhead extends fc.Arbitrary<infer T> ? T : never) => {
    const containers = [
      ...r.fees.map((f, i) => container(ulid(10 + i, '01KC'), { amount: f.amount, cycleMonths: f.cycle, dueMonth: addMonths('2026-01', f.due) })),
      ...r.monthly.map((amount, i) => container(ulid(30 + i, '01KC'), { amount, cycleMonths: 1, dueMonth: '2026-01' }))
    ]
    const goals: Goal[] = r.goals.map((g, i) =>
      goalSchema.parse({ schemaVersion: SCHEMA_VERSION, id: ulid(50 + i, '01KG'), createdAt: AT, updatedAt: AT, name: `Cel ${i}`, target: g.target, priority: g.priority, deadline: addMonths(NOW, g.deadline), rates: [{ from: '2026-01', until: null }] })
    )
    const plans = r.salaries.map(([k, salary], i) => monthPlan(ulid(70 + i, '01KP'), addMonths(NOW, k), salary))
    const fleet = {
      month: NOW,
      tanks: r.fees.map((f, i) => ({ containerId: ulid(10 + i, '01KC'), name: 'X', amount: f.tank, dueMonth: addMonths('2026-01', f.due), paidDue: f.paid ? NOW : null, due: f.amount })),
      goals: r.goals.map((g, i) => ({ id: ulid(50 + i, '01KG'), amount: Math.floor((g.target * g.saved) / 100) }))
    } as unknown as Parameters<typeof monthAhead>[0]['fleet']
    return { containers, goals, plans, fleet, month: addMonths(NOW, r.ahead) }
  }

  it('odkładki i raty celów najwyżej z pensji miesiąca: każda odkładka ≤ tego, czego zbiornik chce; razem ≤ pensja; bez pensji nic (C20)', async () => {
    await fc.assert(
      fc.property(arbAhead, (r) => {
        const s = setup(r)
        const a = monthAhead(s)
        expect(notWhole(a)).toBeNull()
        const salary = planFor(s.plans, s.month)?.salary ?? 0
        let taken = 0
        for (const [, t] of a.tanks) {
          expect(t.amount).toBeGreaterThanOrEqual(0)
          expect(t.amount).toBeLessThanOrEqual(t.want)
          taken += t.amount
        }
        for (const [, v] of a.rates) {
          expect(v).toBeGreaterThan(0)
          taken += v
        }
        expect(taken).toBeLessThanOrEqual(salary)
        if (!salary) {
          expect([...a.tanks.values()].every((t) => t.amount === 0)).toBe(true)
          expect(a.rates.size).toBe(0)
        }
        // A goal never gets more than it lacks.
        for (const g of s.goals) expect(a.rates.get(g.id) ?? 0).toBeLessThanOrEqual(g.target)
      }),
      RUNS
    )
  })

  it('kolejność kontenerów, celów i planów na liście nie zmienia miesiąca naprzód (T658: kolejność silnika – po id)', async () => {
    await fc.assert(
      fc.property(
        arbAhead.chain((r) => {
          const s = setup(r)
          return fc.tuple(fc.constant(s), arbShuffled(s.containers), arbShuffled(s.goals), arbShuffled(s.plans))
        }),
        ([s, containers, goals, plans]) => {
          const flat = (a: ReturnType<typeof monthAhead>) => ({ tanks: [...a.tanks].sort(), rates: [...a.rates].sort() })
          expect(flat(monthAhead({ ...s, containers, goals, plans }))).toEqual(flat(monthAhead(s)))
        }
      ),
      RUNS
    )
  })

  it('plan w mocy: ostatni plan nie późniejszy niż miesiąc, kolejność planów bez znaczenia', async () => {
    await fc.assert(
      fc.property(fc.uniqueArray(fc.integer({ min: 0, max: 40 }), { maxLength: 8 }).chain((ks) => fc.tuple(fc.constant(ks), arbShuffled(ks))), fc.integer({ min: -2, max: 44 }), ([ks, shuffled], at) => {
        const make = (xs: number[]) => xs.map((k) => monthPlan(ulid(100 + k, '01KP'), addMonths('2026-01', k), k * 100))
        const month = addMonths('2026-01', at)
        const p = planFor(make(ks), month)
        const best = ks.filter((k) => k <= at).sort((a, b) => b - a)[0]
        expect(p?.month ?? null).toBe(best == null ? null : addMonths('2026-01', best))
        expect(planFor(make(shuffled), month)).toEqual(p)
      }),
      RUNS
    )
  })
})

describe('debriefing miesiąca (N6, N11, AP-36 – T421) – własności', () => {
  const MONTH = '2026-09'
  const arbCase = fc.record({
    txs: arbExpenses('2026-08', 3),
    salary: fc.option(arbAmount(20_000_000), { nil: null }),
    envelopes: fc.dictionary(fc.constantFrom(...mains.map((c) => c.id)), arbAmount(5_000_000)),
    today: fc.integer({ min: 0, max: 75 })
  })

  it('miesiąc do dziś: koszty + zaplanowane = koszty netto całego miesiąca; luka koperty = limit − wydane; pula dzienna = limit − wydane; „na plus” tylko po końcu miesiąca (N65)', async () => {
    await fc.assert(
      fc.property(arbCase, ({ txs, salary, envelopes, today }) => {
        const day = addMonths('2026-08', Math.floor(today / 25)) + `-${String((today % 25) + 1).padStart(2, '0')}`
        const plans = salary == null ? [] : [monthPlan(ulid(1, '01KP'), '2026-01', salary, envelopes)]
        const d = debriefing(MONTH, { transactions: txs, categories, plans, today: day })
        expect(notWhole(d)).toBeNull()
        const month = transactionsOfMonth(txs, MONTH)
        expect(d.costs + d.planned).toBe(month.reduce((a, t) => a + costOf(t), 0))
        expect(d.costs).toBe(monthToDate(txs, MONTH, day).reduce((a, t) => a + costOf(t), 0))
        for (const e of d.envelopes) expect(e.gap).toBe(e.limit - e.spent)
        if (d.daily) expect(d.daily.gap).toBe(d.daily.limit - d.daily.spent)
        expect(d.ended).toBe(day >= '2026-10-01')
        if (!d.ended) expect(d.plus).toBeNull()
        // Without the engine's log: net costs not above the salary (spec „Miesiąc zamknięty na plus”).
        else if (salary != null && salary > 0) expect(d.plus).toBe(d.costs <= salary)
        expect(d.energy).toBeNull()
      }),
      RUNS
    )
  })

  it('kolejność operacji nie zmienia debriefingu', async () => {
    await fc.assert(
      fc.property(
        arbCase.chain((c) => fc.tuple(fc.constant(c), arbShuffled(c.txs))),
        ([{ txs, salary, envelopes }, shuffled]) => {
          const plans = salary == null ? [] : [monthPlan(ulid(1, '01KP'), '2026-01', salary, envelopes)]
          const input = { categories, plans, today: '2026-09-17' }
          expect(debriefing(MONTH, { ...input, transactions: shuffled })).toEqual(debriefing(MONTH, { ...input, transactions: txs }))
        }
      ),
      RUNS
    )
  })

  it('operacje miesiąca do dziś: tylko z miesiąca i nie po dziś; miesiąc miniony – cały (AP-36)', async () => {
    await fc.assert(
      fc.property(arbExpenses('2026-08', 3), fc.integer({ min: 0, max: 100 }), (txs, at) => {
        const today = dayIn(addMonths('2026-07', Math.floor(at / 25)), (at % 25) + 1)
        const list = monthToDate(txs, MONTH, today)
        for (const t of list) {
          expect(monthOf(t.date)).toBe(MONTH)
          expect(t.date <= today).toBe(true)
        }
        if (today >= '2026-10-01') expect(list).toEqual(transactionsOfMonth(txs, MONTH))
        else expect(list.length).toBe(transactionsOfMonth(txs, MONTH).filter((t) => t.date <= today).length)
      }),
      RUNS
    )
  })
})

describe('podział łupów (D18, B10) – własności', () => {
  it('cele, koperty i następny miesiąc dostają najwyżej to, co jest; reszta do osłon – razem dokładnie łup (nie mniej niż 0); decyzja = zastosowanie (brak zmiany)', async () => {
    await fc.assert(
      fc.property(
        fc.integer({ min: -1_000_000, max: 1_000_000_000 }),
        fc.dictionary(fc.constantFrom('G1', 'G2', 'G3'), fc.integer({ min: -100_000, max: 500_000_000 })),
        fc.dictionary(fc.constantFrom(...mains.map((c) => c.id)), fc.integer({ min: -100_000, max: 500_000_000 })),
        fc.integer({ min: -100_000, max: 500_000_000 }),
        (loot, goals, envelopes, nextMonth) => {
          const d = lootDecision(loot, { goals, envelopes, nextMonth }, AT)
          expect(notWhole(d)).toBeNull()
          const parts = [d.shields, d.nextMonth, ...Object.values(d.goals), ...Object.values(d.envelopes ?? {})]
          for (const v of parts) expect(v).toBeGreaterThanOrEqual(0)
          expect(parts.reduce((a, v) => a + v, 0)).toBe(Math.max(0, loot))
          for (const [id, v] of Object.entries(d.goals)) expect(v).toBeLessThanOrEqual(Math.max(0, (goals as Record<string, number>)[id]!))
          for (const [id, v] of Object.entries(d.envelopes ?? {})) expect(v).toBeLessThanOrEqual(Math.max(0, envelopes[id]!))
          expect(d.nextMonth).toBeLessThanOrEqual(Math.max(0, nextMonth))
          // The goals first (the engine's order): what they asked for, when the loot has it, is theirs whole.
          const asked = Object.values(goals).reduce((a, v) => a + Math.max(0, v), 0)
          if (asked <= Math.max(0, loot)) for (const [id, v] of Object.entries(goals)) expect(d.goals[id] ?? 0).toBe(Math.max(0, v))
          expect(lootChange(d, { amount: Math.max(0, loot) })).toBeNull()
        }
      ),
      RUNS
    )
  })
})

describe('symulacja ładowni (F9, spec „Nowa stała opłata ponad limit”) – własności', () => {
  it('nowa opłata nie zmniejsza masy ani nie wydłuża zasięgu; usunięta nie zwiększa masy', async () => {
    await fc.assert(
      fc.property(
        fc.array(fc.record({ amount: arbAmount(20_000_000), cycle: fc.constantFrom(1, 2, 3, 6, 12) }), { minLength: 1, maxLength: 5 }),
        fc.record({ amount: arbAmount(20_000_000), cycleMonths: fc.constantFrom(1, 2, 3, 6, 12) }),
        arbAmount(),
        arbAmount(),
        fc.option(arbAmount(20_000_000), { nil: null }),
        fc.option(arbAmount(20_000_000), { nil: null }),
        fc.integer({ min: 1, max: 100 }),
        (rows, add, shields, hull, costs, salary, limitPct) => {
          const containers = rows.map((r, i) => container(ulid(i + 1, '01KC'), { amount: r.amount, cycleMonths: r.cycle, dueMonth: '2026-01' }))
          const o = { shields, hull, costs, salary, limitPct, month: '2026-10', containers }
          const added = simulateCargo(o, { add })
          expect(added.after.monthly).toBeGreaterThanOrEqual(added.before.monthly)
          if (added.rangeBefore != null && added.rangeAfter != null) expect(added.rangeAfter).toBeLessThanOrEqual(added.rangeBefore)
          const dropped = simulateCargo(o, { drop: containers[0]!.id })
          expect(dropped.after.monthly).toBeLessThanOrEqual(dropped.before.monthly)
          if (added.after.over === false) expect(added.before.over).toBe(false)
        }
      ),
      RUNS
    )
  })
})
