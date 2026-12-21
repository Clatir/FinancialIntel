/**
 * Property tests (fast-check) of the forecast for years (`calc/forecast.ts` – T485–T489, T828): deterministic, whole
 * grosze, the first year the course (T485), the net worth by its formula (T487), the year's amounts rounded once from
 * today's (T489), the months one after another across the years' boundaries. The invariants come from the decisions,
 * never from the code: each `it` names its source.
 */
import * as fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { COURSE_MONTHS, course, type CourseInput } from '@shared/calc/course'
import { addMonths } from '@shared/calc/dates'
import { forecast, forecasts, FORECAST_SCENARIOS, FORECAST_YEARS, type ForecastAssumptions, type ForecastInput } from '@shared/calc/forecast'
import { arbAmount, arbCourseInput, notWhole } from './arb-plan'

const RUNS = { numRuns: 100 }

/** The scenario's assumptions within the schema's range (T488: −50 … 100 % a year, grosze ≥ 0). */
const arbAssumptions: fc.Arbitrary<ForecastAssumptions> = fc.record({
  wages: fc.oneof(fc.constant(0), fc.integer({ min: -5000, max: 10000 }).map((x) => x / 100)),
  inflation: fc.oneof(fc.constant(0), fc.integer({ min: -5000, max: 10000 }).map((x) => x / 100)),
  deliveries: fc.oneof(fc.constant(0), arbAmount(100_000_000)),
  oneOff: fc.oneof(fc.constant(0), arbAmount(100_000_000))
})

/** The forecast's input over the course's one: the money outside the layers, the household, the loans given. */
const arbInput = (o: { goals?: boolean } = {}): fc.Arbitrary<ForecastInput> =>
  arbCourseInput(o).chain((c) =>
    fc
      .record({
        work: arbAmount(10_000_000),
        outside: fc.integer({ min: 0, max: 10_000_000 }),
        tanksNow: fc.nat(1_000_000),
        taxHold: fc.nat(1_000_000),
        household: fc.integer({ min: -1_000_000, max: 1_000_000 }),
        given: fc.array(fc.tuple(fc.integer({ min: 0, max: 40 }), fc.integer({ min: 1, max: 500_000 })), { maxLength: 4 }),
        later: fc.array(fc.tuple(fc.integer({ min: 13, max: 120 }), fc.integer({ min: -2_000_000, max: 2_000_000 })), { maxLength: 4 })
      })
      .map((r): ForecastInput => {
        const repayments = r.given.map(([k, amount]) => ({ month: addMonths(c.month, k), amount }))
        const later = new Map<string, { out: number; in: number }>()
        for (const [k, v] of r.later) {
          if (!v) continue
          const m = addMonths(c.month, k)
          const f = later.get(m) ?? { out: 0, in: 0 }
          if (v < 0) f.out -= v
          else f.in += v
          later.set(m, f)
        }
        const layers = c.shields + c.hull + c.goals.reduce((a, g) => a + g.amount, 0)
        return {
          course: c,
          work: r.work,
          total: layers + r.outside + r.tanksNow + r.taxHold,
          tanksNow: r.tanksNow,
          taxHold: r.taxHold,
          household: r.household,
          given: { open: repayments.reduce((a, x) => a + x.amount, 0), repayments },
          later
        }
      })
  )

const arbYears = fc.oneof(fc.integer({ min: 1, max: FORECAST_YEARS }), fc.constantFrom(0, -3, 2.7, 15, Number.NaN))

describe('prognoza wieloletnia (T485–T489) – własności', () => {
  it('liczby: całkowite grosze, skończone; deterministyczna (to samo wejście – ten sam wynik); trzy scenariusze = trzy prognozy', async () => {
    await fc.assert(
      fc.property(arbInput(), arbAssumptions, arbYears, (input, a, years) => {
        const f = forecast(input, 'base', a, years)
        // `range` is months of costs (a ratio) and the assumptions are percents – not grosze.
        expect(notWhole(f, (p) => p.endsWith('.range') || p.startsWith('$.assumptions'))).toBeNull()
        expect(forecast(input, 'base', a, years)).toEqual(f)
        const all = forecasts(input, { cautious: a, base: a, optimistic: a }, years)
        expect(all.map((x) => x.scenario)).toEqual([...FORECAST_SCENARIOS])
        for (const x of all) expect({ ...x, scenario: 'base' }).toEqual(f)
      }),
      RUNS
    )
  })

  it('lata i miesiące: 1–10 lat (poza zakresem – najbliższe), 12 miesięcy w roku, miesiące po kolei przez granice lat; ostatni miesiąc roku = rok (T485, T828)', async () => {
    await fc.assert(
      fc.property(arbInput(), arbAssumptions, arbYears, (input, a, years) => {
        const f = forecast(input, 'base', a, years)
        const count = Number.isNaN(years) ? 1 : Math.max(1, Math.min(FORECAST_YEARS, Math.floor(years) || 1))
        expect(f.years).toHaveLength(count)
        expect(f.months).toHaveLength(COURSE_MONTHS * count)
        expect(f.monthsNet).toHaveLength(f.months.length)
        f.months.forEach((m, i) => expect(m.month).toBe(addMonths(input.course.month, i + 1)))
        f.years.forEach((y, i) => {
          expect(y.year).toBe(i + 1)
          expect(y.month).toBe(addMonths(input.course.month, COURSE_MONTHS * (i + 1)))
          expect(f.monthsNet[COURSE_MONTHS * (i + 1) - 1]).toBe(y.net)
          const end = f.months[COURSE_MONTHS * (i + 1) - 1]!
          expect([y.shields, y.hull]).toEqual([end.shields, end.hull])
        })
      }),
      RUNS
    )
  })

  it('rok 1 to kurs na 12 miesięcy z tym samym wejściem – wpływy z pracy i dostawy ÷ 12 (T485)', async () => {
    await fc.assert(
      fc.property(arbInput(), arbAssumptions, (input, a) => {
        const f = forecast(input, 'base', { ...a, oneOff: 0 }, 2)
        const c = course({ ...input.course, income: { work: input.work, trading: Math.round(a.deliveries / 12) }, horizon: COURSE_MONTHS }, 'noXtb')
        expect(f.months.slice(0, COURSE_MONTHS)).toEqual(c.months)
      }),
      RUNS
    )
  })

  it('krótsza prognoza to początek dłuższej – rok nie zależy od lat po nim', async () => {
    await fc.assert(
      fc.property(arbInput(), arbAssumptions, fc.integer({ min: 1, max: 4 }), fc.integer({ min: 1, max: 4 }), (input, a, n, more) => {
        const short = forecast(input, 'base', a, n)
        const long = forecast(input, 'base', a, n + more)
        expect(long.years.slice(0, n)).toEqual(short.years)
        expect(long.months.slice(0, COURSE_MONTHS * n)).toEqual(short.months)
        expect(long.monthsNet.slice(0, COURSE_MONTHS * n)).toEqual(short.monthsNet)
      }),
      { numRuns: 60 }
    )
  })

  it('siła floty netto (T487): pieniądze + należności − dług − wszystkie braki dotąd; pieniądze poza warstwami kursu stałe (T486); „teraz” = konta + należności − dług', async () => {
    await fc.assert(
      fc.property(arbInput(), arbAssumptions, fc.integer({ min: 1, max: 5 }), (input, a, years) => {
        const f = forecast(input, 'base', a, years)
        const c = input.course
        expect(f.now).toBe(input.total + input.household + input.given.open - c.debt)
        let lacked = 0
        let other: number | null = null
        for (const y of f.years) {
          lacked += y.short
          expect(y.short).toBeGreaterThanOrEqual(0)
          expect(y.net).toBe(y.money + y.receivables - y.debt - lacked)
          const outside = y.money - y.shields - y.hull - y.goals
          if (other == null) other = outside
          expect(outside).toBe(other)
          expect(y.debt).toBe(Math.max(0, c.debt - (c.installments ?? []).filter((i) => i.month <= y.month).reduce((s, i) => s + i.amount, 0)))
          expect(y.debt).toBeGreaterThanOrEqual(0)
          expect(y.receivables).toBe(input.household + Math.max(0, input.given.open - input.given.repayments.filter((r) => r.month <= y.month).reduce((s, r) => s + r.amount, 0)))
        }
      }),
      RUNS
    )
  })

  it('osłony nigdy poniżej zera (T385), kadłub też; brak tylko jako `short` ≥ 0; „brakuje od” i „osłony do zera” spójne z miesiącami (T487)', async () => {
    await fc.assert(
      fc.property(arbInput(), arbAssumptions, fc.integer({ min: 1, max: 5 }), (input, a, years) => {
        const f = forecast(input, 'base', a, years)
        for (const m of f.months) {
          expect(m.shields).toBeGreaterThanOrEqual(0)
          expect(m.hull).toBeGreaterThanOrEqual(0)
          expect(m.low).toBeGreaterThanOrEqual(0)
          expect(m.short).toBeGreaterThanOrEqual(0)
        }
        const firstShort = f.months.find((m) => m.short > 0)?.month ?? null
        if (f.shortFrom == null) {
          expect(firstShort).toBeNull()
          expect(f.years.every((y) => y.short === 0)).toBe(true)
        } else expect(f.shortFrom === input.course.month || f.shortFrom === firstShort).toBe(true)
        const firstLow = f.months.find((m) => m.low <= 0)?.month ?? null
        if (f.shieldsEmpty == null) expect(firstLow).toBeNull()
        else expect(f.shieldsEmpty === input.course.month || f.shieldsEmpty === firstLow).toBe(true)
      }),
      RUNS
    )
  })

  it('zaokrąglenia roku (T489): każda kwota raz od dzisiejszej – wpływy 12 × (praca × wzrost^(r−1) + dostawy ÷ 12), koszty 12 × (koszty bez rat × inflacja^(r−1)), jednorazowy × inflacja^(r−1)', async () => {
    await fc.assert(
      fc.property(arbInput(), arbAssumptions, fc.integer({ min: 1, max: FORECAST_YEARS }), (input, a, years) => {
        const f = forecast(input, 'base', a, years)
        const c = input.course
        f.years.forEach((y, i) => {
          const infl = (1 + a.inflation / 100) ** i
          const growth = (1 + a.wages / 100) ** i
          expect(y.income).toBe(COURSE_MONTHS * (Math.round(input.work * growth) + Math.round(a.deliveries / 12)))
          expect(y.oneOff).toBe(Math.round(a.oneOff * infl))
          expect(y.costs).toBe(c.costs == null ? null : COURSE_MONTHS * Math.max(0, Math.round((c.costs - (c.loanCosts ?? 0)) * infl)))
        })
      }),
      RUNS
    )
  })

  it('kolejność map wejścia (boje, pieniądze pożyczek, spłaty udzielonych) nie zmienia prognozy', async () => {
    await fc.assert(
      fc.property(arbInput(), arbAssumptions, (input, a) => {
        const rev = <K, V>(m: ReadonlyMap<K, V> | undefined) => new Map([...(m ?? new Map<K, V>())].reverse())
        const c: CourseInput = { ...input.course, extras: rev(input.course.extras), loanFlows: rev(input.course.loanFlows), installments: [...(input.course.installments ?? [])].reverse() }
        const other: ForecastInput = { ...input, course: c, later: rev(input.later), given: { ...input.given, repayments: [...input.given.repayments].reverse() } }
        expect(forecast(other, 'base', a, 3)).toEqual(forecast(input, 'base', a, 3))
      }),
      RUNS
    )
  })

  it('bez celów z terminem: większy przychód z pracy – siła floty netto żadnego roku nie mniejsza; większy wydatek jednorazowy – nie większa', async () => {
    await fc.assert(
      fc.property(arbInput({ goals: false }), arbAssumptions, fc.integer({ min: 1, max: 1_000_000 }), fc.integer({ min: 1, max: 5 }), (input, a, more, years) => {
        const base = forecast(input, 'base', a, years)
        const richer = forecast({ ...input, work: input.work + more }, 'base', a, years)
        richer.years.forEach((y, i) => expect(y.net, `rok ${i + 1}`).toBeGreaterThanOrEqual(base.years[i]!.net))
        const spent = forecast(input, 'base', { ...a, oneOff: a.oneOff + more }, years)
        spent.years.forEach((y, i) => expect(y.net, `rok ${i + 1}`).toBeLessThanOrEqual(base.years[i]!.net))
      }),
      RUNS
    )
  })
})
