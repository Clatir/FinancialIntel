/**
 * Property tests (fast-check) of the loans: the payoff plan (`calc/payoff.ts` – T480–T482), the loans' states and
 * schedules (`calc/loans.ts` – D72, E6, AF-51) and which purchases a repayment pays back (`calc/repayments.ts` – D91).
 * The invariants come from the spec and the decisions, never from the code: each `it` names its source.
 */
import * as fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { addMonths, daysInMonth, monthOf, monthsBetween } from '@shared/calc/dates'
import { amountIn } from '@shared/calc/fleet'
import { debtOf, installmentAmounts, loanBacksOf, loanStates, monthlySchedule } from '@shared/calc/loans'
import { OPENING_TX, type OpenPurchase } from '@shared/calc/household'
import { impliedLoanRate, payoff, payoffDebtsOf, payoffOrder, principalOf, PAYOFF_MAX_BALANCE, PAYOFF_MAX_MONTHS, type PayoffDebt, type PayoffInput, type PayoffPlan } from '@shared/calc/payoff'
import { coverFields, matchCovers, matchReturn, names, SET_DAYS, stripDeletedCovers } from '@shared/calc/repayments'
import { addDays, warsawNow } from '@shared/calc/dates'
import { arbDebts, arbShuffled, BIG, dayIn, loan, notWhole, tx, ulid } from './arb-plan'

const START = '2026-11'
const RUNS = { numRuns: 200 }

const arbAnyInput = (month = START): fc.Arbitrary<PayoffInput> =>
  fc.record({
    debts: arbDebts(month),
    month: fc.constant(month),
    extra: fc.oneof(fc.constant(0), fc.integer({ min: 1, max: 1_000_000 }), fc.integer({ min: 0, max: BIG })),
    once: fc.oneof(fc.constant(0), fc.integer({ min: 0, max: 5_000_000 }))
  })

/** Every number of a value at most `limit` in size (no paths built – a plan holds thousands of numbers). */
const within = (v: unknown, limit: number): boolean =>
  typeof v === 'number' ? Math.abs(v) <= limit : Array.isArray(v) ? v.every((x) => within(x, limit)) : v && typeof v === 'object' ? Object.values(v).every((x) => within(x, limit)) : true

/**
 * Every input counts in exact grosze (P2 – D145, T896 before it): a debt growing past 100 mld zł – millions at about 100 %
 * waiting up to 600 months – ends the plan as never (`PAYOFF_MAX_BALANCE`), so no number of it leaves the exact integers;
 * the extreme input's own property is below („skrajne wejście”).
 */
const arbInput = arbAnyInput

/** The schedule's installments by the plan's month (a late one – in the first, T481), written apart from the module. */
const duesOf = (d: PayoffDebt, start: string): Map<number, number> => {
  const out = new Map<number, number>()
  for (const i of d.installments) {
    const k = Math.max(0, monthsBetween(start, monthOf(i.date)))
    out.set(k, (out.get(k) ?? 0) + i.amount)
  }
  return out
}

/**
 * How far the schedule's last installment may be from what it pays (T481: the principal is the present value rounded to
 * the grosz each month, the interest rounded each month – the rest of the rounding in the last installment): each month's
 * two roundings (≤ 1 grosz together) grow with the interest up to the last month.
 */
const roundingSlack = (d: PayoffDebt, months: number): number => {
  const bp = d.rate == null ? 0 : Math.round(d.rate * 100)
  if (!bp) return 0
  const i = bp / 120_000
  let s = 0
  for (let k = 0; k < months; k++) s = s * (1 + i) + 1
  return Math.ceil(2 * s) + 1
}

const plans = (p: ReturnType<typeof payoff>): PayoffPlan[] => [p.none, p.avalanche, p.snowball]

describe('plan spłaty pożyczek (T480–T482) – własności', () => {
  it('skrajne wejście (P2 – D145): liczby planu to dokładne grosze, najwyżej 600 miesięcy; ponad 100 mld zł do spłaty plan kończy się na „nigdy”', async () => {
    await fc.assert(
      fc.property(arbAnyInput(), (input) => {
        const p = payoff(input)
        expect(within(p, Number.MAX_SAFE_INTEGER)).toBe(true)
        for (const plan of plans(p)) {
          expect(plan.months.length).toBeLessThanOrEqual(PAYOFF_MAX_MONTHS)
          // A month starts only with at most 100 mld zł left: every month but the last ends at or under it.
          plan.months.slice(0, -1).forEach((m) => expect(m.balance).toBeLessThanOrEqual(PAYOFF_MAX_BALANCE))
          if ((plan.months.at(-1)?.balance ?? 0) > PAYOFF_MAX_BALANCE) expect(plan.end).toBeNull()
        }
      }),
      RUNS
    )
  })

  it('liczby: całkowite grosze, skończone, nieujemne; miesiąc = suma linii; najwyżej 600 miesięcy (T481, PAYOFF_MAX_MONTHS)', async () => {
    await fc.assert(
      fc.property(arbInput(), (input) => {
        const p = payoff(input)
        expect(notWhole(p)).toBeNull()
        for (const plan of plans(p)) {
          expect(plan.months.length).toBeLessThanOrEqual(PAYOFF_MAX_MONTHS)
          plan.months.forEach((m, k) => {
            expect(m.month).toBe(addMonths(START, k))
            for (const l of m.lines) for (const v of [l.interest, l.installment, l.extra, l.balance]) expect(v).toBeGreaterThanOrEqual(0)
            expect(m.paid).toBe(m.lines.reduce((a, l) => a + l.installment + l.extra, 0))
            expect(m.balance).toBe(m.lines.reduce((a, l) => a + l.balance, 0))
          })
          expect(plan.interest).toBe(plan.debts.reduce((a, d) => a + d.interest, 0))
          expect(plan.paid).toBe(plan.debts.reduce((a, d) => a + d.paid, 0))
        }
      }),
      RUNS
    )
  })

  it('bilans pożyczki: kapitał + odsetki − wpłaty = saldo po ostatnim miesiącu; spłacona – saldo 0, potem już w planie jej nie ma (T481)', async () => {
    await fc.assert(
      fc.property(arbInput(), (input) => {
        const p = payoff(input)
        for (const plan of plans(p))
          for (const d of plan.debts) {
            const lines = plan.months.flatMap((m) => m.lines.filter((l) => l.id === d.id).map((l) => ({ ...l, month: m.month })))
            expect(lines.reduce((a, l) => a + l.interest, 0)).toBe(d.interest)
            expect(lines.reduce((a, l) => a + l.installment + l.extra, 0)).toBe(d.paid)
            const left = p.principal[d.id]! + d.interest - d.paid
            expect(left).toBeGreaterThanOrEqual(0)
            if (lines.length) expect(lines.at(-1)!.balance).toBe(left)
            if (d.paidOff != null) {
              expect(left).toBe(0)
              // Its last line is the month it was paid off; none after it.
              if (lines.length) expect(lines.at(-1)!.month).toBe(d.paidOff)
            } else expect(left).toBeGreaterThan(0)
          }
      }),
      RUNS
    )
  })

  it('koniec planu = ostatnia spłata; „nigdy” (null), gdy choć jedna pożyczka niespłacona (T480, T482)', async () => {
    await fc.assert(
      fc.property(arbInput(), (input) => {
        for (const plan of plans(payoff(input))) {
          const offs = plan.debts.map((d) => d.paidOff)
          expect(plan.end).toBe(offs.every((x) => x != null) ? [...(offs as string[])].sort().at(-1) ?? null : null)
        }
      }),
      RUNS
    )
  })

  it('bez nadpłaty i jednorazowej strategie to harmonogram – nic, także grosz reszty, nie przechodzi na inną pożyczkę (T482)', async () => {
    await fc.assert(
      fc.property(arbInput(), (input) => {
        const p = payoff({ ...input, extra: 0, once: 0 })
        const strip = (x: PayoffPlan) => ({ months: x.months, debts: x.debts, end: x.end, interest: x.interest, paid: x.paid })
        expect(strip(p.avalanche)).toEqual(strip(p.none))
        expect(strip(p.snowball)).toEqual(strip(p.none))
        for (const m of p.none.months) for (const l of m.lines) expect(l.extra).toBe(0)
      }),
      RUNS
    )
  })

  it('bez oprocentowania (nieznane albo 0 %): kapitał = do spłaty, raty harmonogramu co do grosza, odsetek brak, spłata w miesiącu ostatniej raty (T481)', async () => {
    await fc.assert(
      fc.property(arbInput(), (input) => {
        const debts = input.debts.map((d) => ({ ...d, rate: d.id === 'L0' ? null : 0 }))
        const p = payoff({ ...input, debts })
        for (const d of debts) {
          expect(principalOf(d, START)).toBe(d.open)
          const dues = duesOf(d, START)
          const r = p.none.debts.find((x) => x.id === d.id)!
          expect(r.interest).toBe(0)
          if (!dues.size) {
            expect(r).toMatchObject({ paidOff: null, paid: 0 })
            continue
          }
          expect(r).toMatchObject({ paid: d.open, paidOff: addMonths(START, Math.max(...dues.keys())) })
          p.none.months.forEach((m, k) => {
            const l = m.lines.find((x) => x.id === d.id)
            if (l) expect([l.installment, l.extra]).toEqual([dues.get(k) ?? 0, 0])
          })
        }
      }),
      RUNS
    )
  })

  it('kapitał (T481): wartość obecna rat – nie większa niż ich suma, im wyższe oprocentowanie, tym mniejsza (nigdy więcej)', async () => {
    await fc.assert(
      fc.property(arbInput(), fc.integer({ min: 0, max: 10_000 }), fc.integer({ min: 0, max: 10_000 }), (input, a, b) => {
        for (const d of input.debts) {
          if (!d.installments.length) continue
          const [lo, hi] = a <= b ? [a / 100, b / 100] : [b / 100, a / 100]
          const pLo = principalOf({ ...d, rate: lo }, START)
          const pHi = principalOf({ ...d, rate: hi }, START)
          expect(pLo).toBeLessThanOrEqual(d.open)
          expect(pHi).toBeLessThanOrEqual(pLo)
          expect(pHi).toBeGreaterThanOrEqual(0)
        }
      }),
      RUNS
    )
  })

  it('harmonogram z oprocentowaniem: ostatnia rata płaci resztę – różni się od harmonogramu tylko o zaokrąglenia (T481)', async () => {
    await fc.assert(
      fc.property(arbInput(), (input) => {
        const p = payoff({ ...input, extra: 0, once: 0 })
        for (const d of input.debts) {
          const dues = duesOf(d, START)
          if (!dues.size) continue
          const last = Math.max(...dues.keys())
          const r = p.none.debts.find((x) => x.id === d.id)!
          const l = p.none.months[last]?.lines.find((x) => x.id === d.id)
          // Paid off by its schedule, in its last month at the latest.
          expect(r.paidOff).not.toBeNull()
          expect(r.paidOff! <= addMonths(START, last)).toBe(true)
          if (l) expect(Math.abs(l.installment - dues.get(last)!)).toBeLessThanOrEqual(roundingSlack(d, last + 1))
        }
      }),
      RUNS
    )
  })

  it('plan nigdy nie chce w miesiącu więcej niż harmonogram + nadpłata (+ jednorazowa w pierwszym) – poza groszami zaokrągleń ostatniej raty (T482)', async () => {
    await fc.assert(
      fc.property(arbInput(), (input) => {
        const p = payoff(input)
        const dues = input.debts.map((d) => ({ d, dues: duesOf(d, START) }))
        for (const plan of plans(p))
          plan.months.forEach((m, k) => {
            const scheduled = dues.reduce((a, x) => a + (x.dues.get(k) ?? 0), 0)
            const over = plan.variant === 'none' ? 0 : input.extra + (k === 0 ? input.once : 0)
            const slack = dues.reduce((a, x) => a + (x.dues.size && Math.max(...x.dues.keys()) === k ? roundingSlack(x.d, k + 1) : 0), 0)
            expect(m.paid, `${plan.variant} ${m.month}`).toBeLessThanOrEqual(scheduled + over + slack)
          })
      }),
      RUNS
    )
  })

  it('kula się toczy (T482): z nadpłatą pieniądze ponad raty nie przepadają – dopóki coś zostaje do spłaty, miesiąc płaci co najmniej raty harmonogramu (także spłaconych) + nadpłatę', async () => {
    await fc.assert(
      fc.property(arbInput(), (input) => {
        const p = payoff(input)
        const dues = input.debts.map((d) => duesOf(d, START))
        for (const plan of [p.avalanche, p.snowball]) {
          if (input.extra + input.once === 0) continue
          plan.months.forEach((m, k) => {
            if (m.balance === 0) return
            const scheduled = dues.reduce((a, x) => a + (x.get(k) ?? 0), 0)
            expect(m.paid, `${plan.variant} ${m.month}`).toBeGreaterThanOrEqual(scheduled + input.extra + (k === 0 ? input.once : 0))
          })
        }
      }),
      RUNS
    )
  })

  it('kolejność pożyczek na wejściu nie zmienia planu żadnej z nich (T482: kolejność stała – oprocentowanie / do spłaty, data, id)', async () => {
    await fc.assert(
      fc.property(
        arbInput().chain((input) => fc.tuple(fc.constant(input), arbShuffled(input.debts))),
        ([input, shuffled]) => {
          const a = payoff(input)
          const b = payoff({ ...input, debts: shuffled })
          const byId = <T extends { id: string }>(xs: readonly T[]) => [...xs].sort((x, y) => x.id.localeCompare(y.id))
          expect(b.principal).toEqual(a.principal)
          for (const v of ['none', 'avalanche', 'snowball'] as const) {
            expect(b[v].order).toEqual(a[v].order)
            expect(byId(b[v].debts)).toEqual(byId(a[v].debts))
            expect(b[v].months.map((m) => ({ ...m, lines: byId(m.lines) }))).toEqual(a[v].months.map((m) => ({ ...m, lines: byId(m.lines) })))
            expect([b[v].end, b[v].interest, b[v].paid]).toEqual([a[v].end, a[v].interest, a[v].paid])
          }
        }
      ),
      RUNS
    )
  })

  it('kolejność strategii (T482): lawina – oprocentowanie nierosnąco; kula śnieżna – do spłaty niemalejąco; permutacja wszystkich pożyczek', async () => {
    await fc.assert(
      fc.property(arbInput(), (input) => {
        const bp = (d: PayoffDebt) => (d.rate == null ? 0 : Math.round(d.rate * 100))
        const by = new Map(input.debts.map((d) => [d.id, d]))
        const av = payoffOrder(input.debts, 'avalanche').map((id) => by.get(id)!)
        const sb = payoffOrder(input.debts, 'snowball').map((id) => by.get(id)!)
        expect([...av.map((d) => d.id)].sort()).toEqual([...by.keys()].sort())
        for (let i = 1; i < av.length; i++) expect(bp(av[i - 1]!)).toBeGreaterThanOrEqual(bp(av[i]!))
        for (let i = 1; i < sb.length; i++) expect(sb[i - 1]!.open).toBeLessThanOrEqual(sb[i]!.open)
      }),
      RUNS
    )
  })

  it('większa nadpłata co miesiąc: żadna pożyczka spłacona później, przy spłacie wszystkich – nie więcej odsetek (sens nadpłaty, T480 „krócej o”, „mniej odsetek”)', async () => {
    await fc.assert(
      fc.property(arbInput(), fc.integer({ min: 1, max: 2_000_000 }), (input, more) => {
        const a = payoff(input)
        const b = payoff({ ...input, extra: input.extra + more })
        for (const v of ['avalanche', 'snowball'] as const) {
          for (const d of a[v].debts) {
            const e = b[v].debts.find((x) => x.id === d.id)!
            if (d.paidOff != null) {
              expect(e.paidOff, `${v} ${d.id}`).not.toBeNull()
              expect(e.paidOff! <= d.paidOff, `${v} ${d.id}: ${e.paidOff} > ${d.paidOff}`).toBe(true)
            }
          }
          if (a[v].end != null) {
            expect(b[v].end).not.toBeNull()
            expect(b[v].interest, v).toBeLessThanOrEqual(a[v].interest)
          }
        }
      }),
      RUNS
    )
  })

  it('jednorazowa nadpłata tylko w pierwszym miesiącu; z nadpłatą strategia nigdy nie płaci dłużej ani więcej odsetek niż harmonogram (T480 „mniej odsetek”)', async () => {
    await fc.assert(
      fc.property(arbInput(), (input) => {
        const p = payoff(input)
        for (const v of ['avalanche', 'snowball'] as const) {
          if (p.none.end == null) continue
          expect(p[v].end).not.toBeNull()
          expect(p[v].end! <= p.none.end, v).toBe(true)
          expect(p[v].interest, v).toBeLessThanOrEqual(p.none.interest)
        }
      }),
      RUNS
    )
  })
})

describe('oprocentowanie z harmonogramu (impliedLoanRate, T509) – własności', () => {
  it('rata annuitetowa liczona z oprocentowania r: odczytane oprocentowanie daje tę ratę (±0,01 %, grosz), zawsze null albo (0, 100]', async () => {
    await fc.assert(
      fc.property(fc.integer({ min: 100_00, max: 1_000_000_00 }), fc.integer({ min: 50, max: 6_000 }), fc.integer({ min: 2, max: 120 }), (amount, bp, n) => {
        const i = bp / 120_000
        const each = Math.round((amount * i) / (1 - Math.pow(1 + i, -n)))
        const r = impliedLoanRate({ amount, total: each * n, installments: n })
        if (r == null) return
        expect(r).toBeGreaterThan(0)
        expect(r).toBeLessThanOrEqual(100)
        // The rate read, to 0,01 %: the installment it gives lies within a grosz of the schedule's one 0,01 % either side
        // (the installment rounded to the grosz moves the rate a little – a small loan's more).
        const annuity = (pct: number) => (pct <= 0 ? amount / n : (amount * (pct / 1200)) / (1 - Math.pow(1 + pct / 1200, -n)))
        expect(annuity(r - 0.01)).toBeLessThanOrEqual(each + 0.5)
        expect(annuity(r + 0.01)).toBeGreaterThanOrEqual(each - 0.5)
      }),
      RUNS
    )
  })

  it('suma rat nie większa niż kwota – null (brak odsetek do odczytania)', async () => {
    await fc.assert(
      fc.property(fc.integer({ min: 1, max: BIG }), fc.integer({ min: 1, max: 60 }), fc.integer({ min: 0, max: 100 }), (amount, n, pct) => {
        const total = Math.floor((amount * pct) / 100)
        expect(impliedLoanRate({ amount, total: Math.max(1, total), installments: n })).toBeNull()
      }),
      RUNS
    )
  })
})

// ---------------------------------------------------------------- loans (D72, E6)

/** Closed from the Warsaw day of its closing on (T293 – as the net worth counts it), open on the days before it. */
const closedBy = (l: { closedAt: string | null }, day: string): boolean => l.closedAt != null && warsawNow(l.closedAt).date <= day

const arbSchedule = fc.array(fc.tuple(fc.integer({ min: 0, max: 30 }), fc.integer({ min: 1, max: 28 }), fc.integer({ min: 0, max: 5_000_000 })), { minLength: 0, maxLength: 12 })

/** Loans with schedules, and the operations repaying them (some after today, some of an unknown loan). */
const arbLoans = fc
  .record({
    loans: fc.array(
      fc.record({ direction: fc.constantFrom('taken' as const, 'given' as const), amount: fc.integer({ min: 0, max: 50_000_000 }), schedule: arbSchedule, closed: fc.boolean(), rate: fc.option(fc.integer({ min: 0, max: 100 }), { nil: undefined }) }),
      { minLength: 1, maxLength: 3 }
    ),
    ops: fc.array(fc.tuple(fc.nat(2), fc.integer({ min: 0, max: 40 }), fc.integer({ min: 1, max: 5_000_000 })), { maxLength: 12 }),
    today: fc.integer({ min: 0, max: 40 })
  })
  .map(({ loans, ops, today }) => {
    let n = 0
    const records = loans.map((l, i) =>
      loan(ulid(100 + i), {
        direction: l.direction,
        amount: l.amount,
        date: '2026-01-10',
        schedule: l.schedule.map(([k, d, amount]) => ({ id: ulid(1000 + n++), date: dayIn(addMonths('2026-01', k), d), amount })),
        closedAt: l.closed && i % 2 ? '2026-06-01T00:00:00.000Z' : null,
        ...(l.rate != null ? { rate: l.rate } : {})
      })
    )
    const transactions = ops.map(([which, k, amount], j) => {
      const l = records[which % records.length]!
      // A taken loan's installment leaves the money, a given loan's repayment comes back.
      return tx(ulid(5000 + j), dayIn(addMonths('2026-01', k), 15), l.direction === 'taken' ? -amount : amount, { kind: 'loan', loanId: l.id })
    })
    return { loans: records, transactions, today: dayIn(addMonths('2026-01', today), 20) }
  })

describe('pożyczki – stan i harmonogram (D72, E6, AF-51) – własności', () => {
  it('do spłaty = razem − spłacone (nie mniej niż 0, zamknięta – 0 od dnia zamknięcia: T293, przegląd poprawności WAR-1); raty niepokryte: kolejne raty harmonogramu, pierwsza może być częścią; wzięta z harmonogramem – ich suma = do spłaty', async () => {
    await fc.assert(
      fc.property(arbLoans, ({ loans, transactions, today }) => {
        for (const s of loanStates(loans, transactions, [], today)) {
          expect(notWhole(s)).toBeNull()
          const closed = closedBy(s.loan, today)
          expect(s.open).toBe(closed ? 0 : Math.max(0, s.total - s.paid))
          const schedule = [...s.loan.schedule].sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id))
          const scheduled = schedule.reduce((a, x) => a + x.amount, 0)
          if (s.loan.direction === 'taken') expect(s.total).toBe(schedule.length ? scheduled : s.loan.amount)
          for (const l of s.left) expect(l.amount).toBeGreaterThan(0)
          // What the payments covered goes in the schedule's order: the rest is a suffix of it, its first maybe a part.
          const tail = schedule.filter((x) => x.amount > 0).slice(-s.left.length)
          if (s.left.length) {
            expect(s.left.map((l) => l.date)).toEqual(tail.map((x) => x.date))
            expect(s.left.slice(1).map((l) => l.amount)).toEqual(tail.slice(1).map((x) => x.amount))
            expect(s.left[0]!.amount).toBeLessThanOrEqual(tail[0]!.amount)
          }
          expect(s.left.reduce((a, l) => a + l.amount, 0)).toBe(closed ? 0 : Math.max(0, scheduled - s.paid))
          expect(s.next).toEqual(s.left[0] ?? null)
        }
      }),
      RUNS
    )
  })

  it('kolejność operacji i pożyczek nie zmienia stanu żadnej pożyczki; operacja po dziś nie zmienia stanu do dziś – jest tylko płatnością wpisaną z wyprzedzeniem (T398 dla pożyczki, przegląd poprawności PLN-1)', async () => {
    await fc.assert(
      fc.property(
        arbLoans.chain((x) => fc.tuple(fc.constant(x), arbShuffled(x.transactions), arbShuffled(x.loans))),
        ([{ loans, transactions, today }, txs, ls]) => {
          const a = loanStates(loans, transactions, [], today)
          const b = loanStates(ls, txs, [], today)
          const byId = (xs: typeof a) => [...xs].sort((x, y) => x.loan.id.localeCompare(y.loan.id))
          expect(byId(b)).toEqual(byId(a))
          const later = tx(ulid(9999), addDays(today, 1), loans[0]!.direction === 'taken' ? -12345 : 12345, { kind: 'loan', loanId: loans[0]!.id })
          const withLater = loanStates(loans, [...transactions, later], [], today)
          const upToToday = (xs: typeof a) => xs.map(({ ahead: _ahead, ...s }) => s)
          expect(upToToday(withLater)).toEqual(upToToday(a))
          const ahead = [...a[0]!.ahead, { date: later.date, amount: 12345 }].sort((x, y) => x.date.localeCompare(y.date) || x.amount - y.amount)
          expect(withLater[0]!.ahead).toEqual(closedBy(loans[0]!, today) ? [] : ahead)
          expect(debtOf(a)).toBe(a.filter((s) => s.loan.direction === 'taken').reduce((x, s) => x + s.open, 0))
        }
      ),
      RUNS
    )
  })

  it('plan spłaty czyta tylko wzięte, otwarte, do spłaty > 0 – ich raty niepokryte sumują się do „do spłaty” (T480)', async () => {
    await fc.assert(
      fc.property(arbLoans, ({ loans, transactions, today }) => {
        const states = loanStates(loans, transactions, [], today)
        const debts = payoffDebtsOf(states)
        for (const d of debts) {
          const s = states.find((x) => x.loan.id === d.id)!
          expect(s.loan.direction).toBe('taken')
          expect(s.loan.closedAt).toBeNull()
          expect(d.open).toBeGreaterThan(0)
          if (s.loan.schedule.length) expect(d.installments.reduce((a, i) => a + i.amount, 0)).toBe(d.open)
        }
        expect(debts.length).toBe(states.filter((s) => s.loan.direction === 'taken' && s.loan.closedAt == null && s.open > 0).length)
      }),
      RUNS
    )
  })

  it('zwrot pożyczki udzielonej (T70): na dług najwyżej kwota pożyczki – suma „back” = min(kwota, wpłaty); każda część 0 ≤ back ≤ wpłata', async () => {
    await fc.assert(
      fc.property(arbLoans, ({ loans, transactions, today }) => {
        const backs = loanBacksOf(loans, transactions, today)
        for (const l of loans) {
          if (l.direction !== 'given') continue
          const parts = [...backs.values()].flat().filter((b) => b.loanId === l.id)
          for (const b of parts) {
            expect(b.back).toBeGreaterThanOrEqual(0)
            expect(b.back).toBeLessThanOrEqual(b.amount)
          }
          const paid = transactions.filter((t) => t.loanId === l.id && t.date <= today && t.amount > 0).reduce((a, t) => a + t.amount, 0)
          expect(parts.reduce((a, b) => a + b.back, 0)).toBe(Math.min(l.amount, paid))
        }
      }),
      RUNS
    )
  })

  it('harmonogram miesięczny: tyle rat, ile wpisano, suma = kwota, reszta groszy w ostatniej; ten sam dzień w kolejnych miesiącach (ostatni dzień krótszego)', async () => {
    await fc.assert(
      fc.property(fc.integer({ min: 0, max: BIG }), fc.integer({ min: 1, max: 120 }), fc.integer({ min: 0, max: 119 }), fc.integer({ min: 1, max: 31 }), (total, count, k, day) => {
        const first = dayIn(addMonths('2024-01', k), day)
        let n = 0
        const s = monthlySchedule(total, count, first, () => ulid(++n))
        expect(s).toHaveLength(count)
        expect(s.reduce((a, x) => a + x.amount, 0)).toBe(total)
        expect(notWhole(s)).toBeNull()
        const each = s[0]!.amount
        for (const x of s.slice(0, -1)) expect(x.amount).toBe(each)
        expect(s.at(-1)!.amount - each).toBeGreaterThanOrEqual(0)
        expect(s.at(-1)!.amount - each).toBeLessThan(count)
        const d = Number(first.slice(8, 10))
        s.forEach((x, i) => {
          const m = addMonths(first.slice(0, 7), i)
          expect(x.date).toBe(`${m}-${String(Math.min(d, daysInMonth(m))).padStart(2, '0')}`)
        })
      }),
      RUNS
    )
  })

  it('raty jako kwoty kontenera (AF-51, F9): kwota kontenera w każdym miesiącu harmonogramu = raty tego miesiąca', async () => {
    await fc.assert(
      fc.property(arbSchedule.filter((s) => s.length > 0), (sched) => {
        const installments = sched.map(([k, d, amount]) => ({ date: dayIn(addMonths('2026-01', k), d), amount }))
        const c = installmentAmounts(installments)
        const byMonth = new Map<string, number>()
        for (const i of installments) byMonth.set(i.date.slice(0, 7), (byMonth.get(i.date.slice(0, 7)) ?? 0) + i.amount)
        for (const [m, v] of byMonth) expect(amountIn(c, m), m).toBe(v)
      }),
      RUNS
    )
  })
})

// ---------------------------------------------------------------- repayments (D91)

const DATE = '2026-10-31'

const arbOpen = fc
  .array(fc.tuple(fc.integer({ min: 0, max: 200 }), fc.oneof(fc.integer({ min: 1, max: 60 }).map((x) => x * 1000), fc.integer({ min: -100, max: 50_000 }))), { maxLength: 14 })
  .map((xs): OpenPurchase[] => xs.map(([back, amount], i) => ({ txId: ulid(200 + i), date: addDays(DATE, -back + 10), amount })))

/** The purchases D91 reads: of an amount, dated by the repayment, oldest first (date, then id). */
const eligible = (open: readonly OpenPurchase[]) => open.filter((i) => i.amount > 0 && i.date <= DATE).sort((a, b) => a.date.localeCompare(b.date) || a.txId.localeCompare(b.txId))

/** Sets of 2–3 of the last 40 purchases of the last 90 days summing to the amount (D91 b – written apart). */
function setsOf(items: readonly OpenPurchase[], amount: number): string[][] {
  const recent = items.filter((i) => i.date >= addDays(DATE, -SET_DAYS)).slice(-40)
  const out: string[][] = []
  for (let a = 0; a < recent.length; a++)
    for (let b = a + 1; b < recent.length; b++) {
      if (recent[a]!.amount + recent[b]!.amount === amount) out.push([recent[a]!.txId, recent[b]!.txId])
      for (let c = b + 1; c < recent.length; c++) if (recent[a]!.amount + recent[b]!.amount + recent[c]!.amount === amount) out.push([recent[a]!.txId, recent[b]!.txId, recent[c]!.txId])
    }
  return out
}

describe('zwroty przypisane do zakupów (D91) – własności', () => {
  /** An amount: one of a purchase, of two or three of them, of all of them, more, or any. */
  const arbCase = arbOpen.chain((open) => {
    const el = eligible(open)
    const sum = el.reduce((a, i) => a + i.amount, 0)
    const picks = el.length ? [fc.constantFrom(...el.map((i) => i.amount)), fc.tuple(fc.constantFrom(...el), fc.constantFrom(...el)).map(([x, y]) => x.amount + y.amount)] : []
    return fc.tuple(fc.constant(open), fc.oneof(fc.integer({ min: -1000, max: 200_000 }), fc.constant(sum), fc.integer({ min: sum, max: sum + 100_000 }), ...picks))
  })

  it('pewne dopasowanie (D91 b): kwota jednego zakupu, suma wszystkich (albo więcej – AP-7) albo jedyny zestaw 2–3 z 90 dni; inaczej żadne – i propozycje o dokładnie tej kwocie', async () => {
    await fc.assert(
      fc.property(arbCase, ([open, amount]) => {
        const m = matchCovers(open, amount, DATE)
        const el = eligible(open)
        const total = el.reduce((a, i) => a + i.amount, 0)
        const of = (ids: readonly string[]) => ids.reduce((a, id) => a + el.find((i) => i.txId === id)!.amount, 0)
        expect(m.options.length).toBeLessThanOrEqual(5)
        for (const o of m.options) expect(of(o)).toBe(amount)
        if (amount <= 0 || !el.length) { expect(m).toEqual({ sure: null, options: [] }); return }
        if (total <= amount) { expect(m).toEqual({ sure: el.map((i) => i.txId), options: [] }); return }
        const singles = el.filter((i) => i.amount === amount)
        if (singles.length === 1) { expect(m).toEqual({ sure: [singles[0]!.txId], options: [] }); return }
        if (singles.length > 1) { expect(m.sure).toBeNull(); return }
        const sets = setsOf(el, amount)
        if (sets.length === 1) { expect(m).toEqual({ sure: sets[0], options: [] }); return }
        expect(m.sure).toBeNull()
        expect(m.options.length).toBe(Math.min(5, sets.length))
      }),
      { numRuns: 300 }
    )
  })

  it('kolejność listy zakupów nie zmienia dopasowania (najstarsze pierwsze)', async () => {
    await fc.assert(
      fc.property(
        arbCase.chain(([open, amount]) => fc.tuple(fc.constant(open), fc.constant(amount), arbShuffled(open))),
        ([open, amount, shuffled]) => {
          expect(matchCovers(shuffled, amount, DATE)).toEqual(matchCovers(open, amount, DATE))
        }
      ),
      RUNS
    )
  })

  it('zwrot towaru (D91 e): pewny tylko zakup tego samego kontrahenta (bez wielkości liter i znaków), nigdy saldo na start; kolejność bez znaczenia', async () => {
    const names = ['Sklep A', 'sklep a', 'SKLEP Ą', 'Inny', '']
    await fc.assert(
      fc.property(
        arbOpen.chain((open) => fc.tuple(fc.constant(open), fc.array(fc.constantFrom(...names), { minLength: open.length, maxLength: open.length }), fc.constantFrom(...names), fc.integer({ min: 1, max: 60_000 }), arbShuffled(open), fc.boolean())),
        ([open0, who, name, amount, shuffled0, withOpening]) => {
          const opening = { txId: `${OPENING_TX}${ulid(1)}`, date: '2026-01-01', amount: 5000 }
          const open = withOpening ? [...open0, opening] : open0
          const shuffled = withOpening ? [opening, ...shuffled0] : shuffled0
          const cp = new Map(open0.map((o, i) => [o.txId, who[i]!]))
          const purchaseOf = (id: string) => (cp.has(id) ? { counterparty: cp.get(id)! } : undefined)
          const m = matchReturn(open, amount, name, purchaseOf)
          expect(matchReturn(shuffled, amount, name, purchaseOf)).toEqual(m)
          const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim()
          for (const id of [...(m.sure ?? []), ...m.options.flat()]) {
            expect(id.startsWith(OPENING_TX)).toBe(false)
            expect(fold(cp.get(id)!)).toBe(fold(name))
          }
          if (!name.trim()) expect(m).toEqual({ sure: null, options: [] })
        }
      ),
      RUNS
    )
  })

  it('pola wskazań (N-PC-12): każde wskazane id (operacja, saldo na start osoby) jest wskazane po zapisie; inna operacja – nie', async () => {
    await fc.assert(
      fc.property(fc.uniqueArray(fc.integer({ min: 1, max: 30 }), { maxLength: 6 }), fc.uniqueArray(fc.integer({ min: 1, max: 5 }), { maxLength: 3 }), fc.boolean(), (ops, members, multi) => {
        const ids = [...ops.map((n) => ulid(n)), ...members.map((n) => `${OPENING_TX}${ulid(900 + n)}`)]
        const f = coverFields(ids, multi)
        const t = { covers: f.covers, coversOpening: f.coversOpening, coversOpeningMembers: f.coversOpeningMembers }
        for (const id of ids) expect(names(t, id), id).toBe(true)
        expect(names(t, ulid(77))).toBe(false)
        expect(f.covers.every((id) => !id.startsWith(OPENING_TX))).toBe(true)
      }),
      RUNS
    )
  })

  it('usunięcie zakupu (N-PC-14): żadna operacja nie wskazuje już usuniętego id, reszta wskazań zostaje w tej samej kolejności', async () => {
    await fc.assert(
      fc.property(fc.array(fc.uniqueArray(fc.integer({ min: 1, max: 20 }), { maxLength: 6 }), { maxLength: 6 }), fc.uniqueArray(fc.integer({ min: 1, max: 20 }), { maxLength: 6 }), (covers, deleted) => {
        const txs = covers.map((c, i) => tx(ulid(300 + i), '2026-10-01', 1000, { kind: 'income', covers: c.map((n) => ulid(n)) }))
        const gone = new Set(deleted.map((n) => ulid(n)))
        const out = stripDeletedCovers(txs, gone)
        const changed = new Map(out.map((x) => [x.before.id, x.after]))
        for (const t of txs) {
          const after = changed.get(t.id) ?? t
          expect(after.covers).toEqual(t.covers.filter((id) => !gone.has(id)))
          expect(changed.has(t.id)).toBe(t.covers.some((id) => gone.has(id)))
        }
      }),
      RUNS
    )
  })
})
