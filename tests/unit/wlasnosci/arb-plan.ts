/**
 * Shared generators of the property tests of the month's plan, the loans' payoff and the forecast (fast-check): valid
 * inputs only – amounts in whole grosze (0 and very large ones too), months and days that exist, rates 0–100 %.
 */
import * as fc from 'fast-check'
import { addMonths, daysInMonth } from '@shared/calc/dates'
import type { CourseGoal, CourseInput } from '@shared/calc/course'
import type { PayoffDebt } from '@shared/calc/payoff'
import { splitEvenly } from '@shared/calc/operations'
import { containerSchema, loanSchema, MBANK_ACCOUNT_ID, monthPlanSchema, SCHEMA_VERSION, transactionSchema, type Container, type Loan, type MonthPlan, type Transaction } from '@shared/schema'

export const AT = '2026-01-01T00:00:00.000Z'
/** Up to 10 million zł – far over any household's money, still exact in a double. */
export const BIG = 1_000_000_000

/** A ULID of a number (the same number – the same id): ids sort as their numbers. */
export const ulid = (n: number, prefix = '01KW'): string => `${prefix}${String(n).padStart(26 - prefix.length, '0')}`

const base = (id: string) => ({ schemaVersion: SCHEMA_VERSION, id, createdAt: AT, updatedAt: AT })

export const tx = (id: string, date: string, amount: number, over: Partial<Transaction> = {}): Transaction =>
  transactionSchema.parse({ ...base(id), date, accountId: MBANK_ACCOUNT_ID, amount, ...over })
export const container = (id: string, over: Partial<Container>): Container => containerSchema.parse({ ...base(id), name: 'X', amount: 0, dueMonth: '2026-01', ...over })
export const loan = (id: string, over: Partial<Loan>): Loan => loanSchema.parse({ ...base(id), name: 'L', direction: 'taken', amount: 0, date: '2026-01-01', ...over })
export const monthPlan = (id: string, month: string, salary: number, envelopes: Record<string, number> = {}): MonthPlan =>
  monthPlanSchema.parse({ ...base(id), month, salary, envelopes })

/** A month of 2024–2033. */
export const arbMonth = fc.integer({ min: 0, max: 119 }).map((k) => addMonths('2024-01', k))
/** A day of a month (the 29th–31st only where the month has them). */
export const dayIn = (month: string, day: number): string => `${month}-${String(Math.min(day, daysInMonth(month))).padStart(2, '0')}`

/** An amount in grosze: mostly ordinary, sometimes 0 or very large. */
export const arbAmount = (max = BIG): fc.Arbitrary<number> =>
  fc.oneof({ weight: 6, arbitrary: fc.integer({ min: 1, max: Math.min(max, 5_000_000) }) }, { weight: 1, arbitrary: fc.constant(0) }, { weight: 2, arbitrary: fc.integer({ min: 0, max }) })

/** A yearly rate as the loan's field holds it: not known, 0 %, or 0,01–100 % (two decimals, T481). */
export const arbRate: fc.Arbitrary<number | null> = fc.oneof(fc.constant(null), fc.constant(0), fc.integer({ min: 1, max: 10_000 }).map((x) => x / 100), fc.integer({ min: 100, max: 3_600 }).map((x) => x / 100))

/**
 * A taken loan as the payoff reads it (`payoffDebtsOf` of a `LoanState`): with a schedule its installments not covered
 * yet sum to what is open (`LoanState.left` / `open` – the schedule's sum less what was paid), the last with the rest of
 * the grosze; installments before the plan's month too (late), a month without one inside (`gap`); without a schedule
 * nothing but what is open (an amount lent without installments).
 */
export const arbDebt = (id: string, month: string): fc.Arbitrary<PayoffDebt> =>
  fc
    .record({
      rate: arbRate,
      open: fc.oneof({ weight: 5, arbitrary: fc.integer({ min: 1, max: 20_000_000 }) }, { weight: 1, arbitrary: fc.integer({ min: 1, max: BIG }) }),
      scheduled: fc.oneof({ weight: 4, arbitrary: fc.constant(true) }, { weight: 1, arbitrary: fc.constant(false) }),
      count: fc.integer({ min: 1, max: 36 }),
      first: fc.integer({ min: -3, max: 6 }),
      gap: fc.integer({ min: 0, max: 40 }),
      day: fc.integer({ min: 1, max: 31 }),
      opened: fc.integer({ min: 0, max: 900 })
    })
    .map(({ rate, open, scheduled, count, first, gap, day, opened }) => {
      const amounts = scheduled ? splitEvenly(open, count) : []
      const installments = amounts.map((amount, k) => ({ date: dayIn(addMonths(month, first + k + (k >= gap ? 1 : 0)), day), amount }))
      const date = addMonths('2023-01', Math.floor(opened / 30))
      return { id, name: id, open, installments, rate, date: dayIn(date, (opened % 28) + 1) }
    })

/** 1–4 taken loans with distinct ids. */
export const arbDebts = (month: string): fc.Arbitrary<PayoffDebt[]> =>
  fc.integer({ min: 1, max: 4 }).chain((n) => fc.tuple(...Array.from({ length: n }, (_, i) => arbDebt(`L${i}`, month))))

const arbGoal = (i: number, month: string): fc.Arbitrary<CourseGoal> =>
  fc
    .record({
      target: arbAmount(50_000_000),
      saved: fc.integer({ min: 0, max: 100 }),
      deadline: fc.option(fc.integer({ min: 0, max: 72 }), { nil: null }),
      rated: fc.boolean()
    })
    .map(({ target, saved, deadline, rated }) => ({
      id: `G${i}`,
      name: `Cel ${i}`,
      amount: Math.floor((target * saved) / 100),
      target,
      deadline: deadline == null ? null : addMonths(month, deadline),
      ...(rated ? { rates: [{ from: month, until: null }] } : {})
    }))

/**
 * The course's input (`courseInputOf` – the engine's state now): the layers, the goals, the plan's salary, the average
 * costs (null – not known) with the taken loans' part of them, the buoys and the loans' money, the debt and its
 * installments, this month's energy (or none). `goals: false` – no goals (a goal bought spends its money – T498).
 */
export const arbCourseInput = (o: { goals?: boolean } = {}): fc.Arbitrary<CourseInput> =>
  arbMonth.chain((month) =>
    fc
      .record({
        shields: arbAmount(),
        hull: arbAmount(),
        goals: o.goals === false ? fc.constant([] as CourseGoal[]) : fc.integer({ min: 0, max: 3 }).chain((n) => fc.tuple(...Array.from({ length: n }, (_, i) => arbGoal(i, month)))),
        salary: fc.option(arbAmount(10_000_000), { nil: null }),
        costs: fc.option(arbAmount(10_000_000), { nil: null }),
        loanShare: fc.integer({ min: 0, max: 100 }),
        shieldSalaries: fc.integer({ min: 0, max: 6 }),
        hullMonths: fc.integer({ min: 0, max: 12 }),
        minShield: fc.integer({ min: 0, max: 3 }),
        work: arbAmount(10_000_000),
        trading: fc.constant(0),
        buoys: fc.array(fc.tuple(fc.integer({ min: 0, max: 30 }), fc.integer({ min: -5_000_000, max: 5_000_000 })), { maxLength: 4 }),
        loanFlows: fc.array(fc.tuple(fc.integer({ min: 0, max: 30 }), fc.nat(500_000), fc.nat(500_000), fc.nat(500_000)), { maxLength: 4 }),
        debtInstallments: fc.array(fc.tuple(fc.integer({ min: 0, max: 30 }), fc.integer({ min: 1, max: 500_000 })), { maxLength: 6 }),
        energy: fc.option(fc.record({ left: fc.integer({ min: -100_000, max: 1_000_000 }), needs: fc.nat(1_000_000) }), { nil: undefined })
      })
      .map((r): CourseInput => {
        const extras = new Map<string, { out: number; in: number }>()
        for (const [k, v] of r.buoys) {
          if (!v) continue
          const m = addMonths(month, k)
          const f = extras.get(m) ?? { out: 0, in: 0 }
          if (v < 0) f.out -= v
          else f.in += v
          extras.set(m, f)
        }
        const loanFlows = new Map<string, { out: number; cargo: number; back: number }>()
        for (const [k, out, cargo, back] of r.loanFlows) {
          const m = addMonths(month, k)
          const f = loanFlows.get(m) ?? { out: 0, cargo: 0, back: 0 }
          loanFlows.set(m, { out: f.out + out, cargo: f.cargo + cargo, back: f.back + back })
        }
        const installments = r.debtInstallments.map(([k, amount]) => ({ month: addMonths(month, k), amount }))
        return {
          month,
          shields: r.shields,
          hull: r.hull,
          goals: r.goals,
          salaryOf: () => r.salary,
          costs: r.costs,
          loanCosts: r.costs == null ? 0 : Math.floor((r.costs * r.loanShare) / 100),
          layers: { shieldSalaries: r.shieldSalaries, hullMonths: r.hullMonths },
          minShieldSalaries: Math.min(r.minShield, r.shieldSalaries),
          income: { work: r.work, trading: r.trading },
          extras,
          loanFlows,
          debt: installments.reduce((a, i) => a + i.amount, 0),
          installments,
          energy: r.energy
        }
      })
  )

/** A permutation of a list (fast-check shrinks it towards the list itself). */
export const arbShuffled = <T>(list: readonly T[]): fc.Arbitrary<T[]> =>
  fc.array(fc.nat(), { minLength: list.length, maxLength: list.length }).map((keys) =>
    list
      .map((x, i) => ({ x, k: keys[i]!, i }))
      .sort((a, b) => a.k - b.k || a.i - b.i)
      .map((e) => e.x)
  )

/** Every number of a structure (nested objects, arrays, maps) – for „finite and whole grosze”. */
export function numbersOf(v: unknown, path = '$', out: Array<[string, number]> = []): Array<[string, number]> {
  if (typeof v === 'number') out.push([path, v])
  else if (v instanceof Map) for (const [k, x] of v) numbersOf(x, `${path}.${String(k)}`, out)
  else if (Array.isArray(v)) v.forEach((x, i) => numbersOf(x, `${path}[${i}]`, out))
  else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) numbersOf(x, `${path}.${k}`, out)
  return out
}

/** The first number of a structure that is not a whole, finite one (null – none). */
export const notWhole = (v: unknown, skip: (path: string) => boolean = () => false): string | null => {
  const bad = numbersOf(v).find(([p, x]) => !skip(p) && !(Number.isFinite(x) && Number.isInteger(x)))
  return bad ? `${bad[0]} = ${bad[1]}` : null
}
