/**
 * Properties of the layers (`calc/fleet.ts`) on random folders of records (fast-check):
 * - spec „Pieniądze: konta, warstwy i przepływy”: every złoty on the budget's accounts belongs to exactly one layer – the
 *   layers' sum equals the accounts' balances (`layersSum === total`), and `total` is the balances as the spec counts
 *   them (the opening balance at the start of its day plus the operations up to today, each side of a transfer on its
 *   account and day – F10);
 * - spec „Dane i synchronizacja – Zasady” + `.claude/rules/silnik.md`: the states are a pure function of the records –
 *   the same records give the same state, whatever the order of the lists (T658, E1-1), each computer the same;
 * - spec „Zasady”: amounts are whole grosze – no NaN, no Infinity, no fractions in the money of the state;
 * - T492: the information-only `foreign` amount changes nothing in the engine;
 * - D13 (docking order): `dockAmount` neither loses nor makes money, fills the layers in their order up to their targets;
 * - D11/D14 (the salary): `paySalary` pays from the shields first, the hull for the rest, never more than either has.
 */
import * as fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { computeFleet, dockAmount, fitSplit, layersSum, paySalary, sinkingSchedule, type FleetInput, type FleetState } from '@shared/calc/fleet'
import { amountOn, dateOn, touchesAccount } from '@shared/calc/operations'
import { balanceAt, confirmedChanges, doubleCorrections, DOUBLE_CORRECTION_DAYS, lastConfirmation, openingOf, openingsOf, planConfirmation } from '@shared/calc/balances'
import { addDays, daysBetween } from '@shared/calc/dates'
import { createDefaultSettings } from '@shared/defaults'
import { balanceSchema, foreignAmountSchema, MBANK_ACCOUNT_ID, SCHEMA_VERSION, transactionSchema, type Balance, type Transaction } from '@shared/schema'
import { ACCOUNTS, DAYS, dayOf, numbersOf, shuffled, shuffledInput, ulid, worldArb } from './arb-fleet'

const RUNS = { numRuns: 150 }

/** The balances as the spec counts them – an oracle written from the spec, not from the engine. */
function balancesOracle(input: FleetInput, today: string): number {
  const openings = new Map<string, Balance>()
  for (const b of input.balances ?? []) {
    if (b.kind !== 'opening' || b.date > today) continue
    const prev = openings.get(b.accountId)
    // The latest opening in force; of one day the one edited last.
    if (!prev || b.date > prev.date || (b.date === prev.date && b.updatedAt > prev.updatedAt)) openings.set(b.accountId, b)
  }
  const accounts = new Set<string>([...input.settings.accounts.map((a) => a.id), ...openings.keys()])
  for (const t of input.transactions) {
    accounts.add(t.accountId)
    if (t.counterAccountId) accounts.add(t.counterAccountId)
  }
  let total = 0
  for (const id of accounts) {
    const o = openings.get(id)
    total += o?.amount ?? 0
    for (const t of input.transactions) {
      if (!touchesAccount(t, id)) continue
      const d = dateOn(t, id)
      if (d <= today && (!o || d >= o.date)) total += amountOn(t, id)
    }
  }
  return total
}

/** Two opening balances of one account, of one day, edited at the same moment (bug W-F1). */
const openingTie = (balances: readonly Balance[]): boolean =>
  balances.some((a, i) => balances.some((b, j) => j > i && a.kind === 'opening' && b.kind === 'opening' && a.accountId === b.accountId && a.date === b.date && a.updatedAt === b.updatedAt))

/** The layers of a state – what the spec's sum is made of. */
const layersOf = (s: FleetState) => ({
  total: s.total,
  shields: s.shields.amount,
  hull: s.hull.amount,
  goals: s.goals.map((g) => [g.id, g.amount]),
  energy: s.energy,
  tanks: s.tanks.map((t) => [t.containerId, t.amount]),
  taxHold: s.taxHold,
  deposit: s.deposit,
  loot: s.loot.amount
})

/** A state with its lists that carry no order of their own sorted (the accounts – a set of balances). */
const canonical = (s: FleetState) => ({
  ...s,
  accounts: [...s.accounts].sort((a, b) => (a.id < b.id ? -1 : 1)),
  // excluded until bug W-F2 is fixed: the corrections' alarms come in the list's order – compared as a set.
  alarms: [...s.alarms].sort((a, b) => (a.kind === 'correction' && b.kind === 'correction' ? ((a.txId ?? '') < (b.txId ?? '') ? -1 : 1) : 0))
})

/** Numbers of a state that are not grosze: ratios and months shown (the range in months, percentages). */
const NOT_MONEY = /^\$\.(range|cargo\.pct|cargo\.limitPct)$/

describe('warstwy: suma warstw = salda kont (spec „Pieniądze: konta, warstwy i przepływy”)', () => {
  it('layersSum === total dla dowolnego folderu rekordów, a total = salda kont ze specyfikacji', async () => {
    await fc.assert(
      fc.property(worldArb, ({ input, today }) => {
        const s = computeFleet(input)
        expect(s.today).toBe(today)
        expect(s.total).toBe(balancesOracle(input, today))
        if (s.started) expect(layersSum(s)).toBe(s.total)
      }),
      RUNS
    )
  })

  it('plik edytowany ręcznie – linie paragonu nie sumują się do kwoty: suma warstw nadal = salda (salda liczą kwotę)', async () => {
    await fc.assert(
      fc.property(worldArb, fc.integer({ min: -50_000, max: 50_000 }), ({ input, today }, delta) => {
        const transactions = input.transactions.map((t) => (t.splits.length ? { ...t, splits: [{ ...t.splits[0]!, amount: t.splits[0]!.amount + delta }, ...t.splits.slice(1)] } : t))
        const s = computeFleet({ ...input, transactions })
        expect(s.total).toBe(balancesOracle(input, today))
        if (s.started) expect(layersSum(s)).toBe(s.total)
      }),
      { numRuns: 80 }
    )
  })

  it('każdy dzień: suma warstw = saldom także w dniach między startem a dziś (licznik przesuwany po dniach)', async () => {
    await fc.assert(
      fc.property(worldArb, fc.array(fc.integer({ min: 0, max: DAYS - 1 }), { minLength: 1, maxLength: 4 }), ({ input }, days) => {
        for (const d of days) {
          const now = `${dayOf(d)}T11:00:00.000Z`
          const s = computeFleet({ ...input, now })
          expect(s.total).toBe(balancesOracle(input, dayOf(d)))
          if (s.started) expect(layersSum(s)).toBe(s.total)
        }
      }),
      { numRuns: 60 }
    )
  })
})

describe('log silnika (silnik.md, T388–T389: każdy ruch osłon i kadłuba ma wpis w logu)', () => {
  it('suma ruchów osłon i kadłuba z logu = osłony i kadłub stanu', async () => {
    await fc.assert(
      fc.property(worldArb, ({ input }) => {
        const s = computeFleet(input)
        if (!s.started) return
        let shields = 0
        let hull = 0
        for (const e of s.log) {
          shields += e.moves.shields ?? 0
          hull += e.moves.hull ?? 0
        }
        expect(shields).toBe(s.shields.amount)
        expect(hull).toBe(s.hull.amount)
      }),
      RUNS
    )
  })
})

describe('determinizm (spec „Zasady”: stany liczy czysta funkcja z rekordów; T658)', () => {
  it('te same rekordy dwa razy (także kopia głęboka) → identyczny stan', async () => {
    await fc.assert(
      fc.property(worldArb, ({ input }) => {
        const a = computeFleet(input)
        const b = computeFleet(input)
        const c = computeFleet(structuredClone(input))
        expect(b).toEqual(a)
        expect(c).toEqual(a)
      }),
      { numRuns: 80 }
    )
  })

  it('permutacja każdej listy wejścia → ten sam stan', async () => {
    await fc.assert(
      fc.property(worldArb, fc.integer(), ({ input }, seed) => {
        // excluded until bug W-F1 is fixed
        fc.pre(!openingTie(input.balances ?? []))
        const a = computeFleet(input)
        const b = computeFleet(shuffledInput(input, seed))
        expect(canonical(b)).toEqual(canonical(a))
      }),
      RUNS
    )
  })

  // bug W-F1: two opening balances of one account of one day with the same `updatedAt` (two computers, a hand-edited
  // file) – the one listed first wins (`laterOpening`, calc/balances.ts), so the order the folder's files come in decides
  // the balance and the layers: another computer, another total. A tie needs a rule of its own (the id).
  it.fails('W-F1: saldo otwarcia nie zależy od kolejności plików przy remisie dnia i updatedAt', () => {
    const at = '2026-01-01T00:00:00.000Z'
    const opening = (n: number, amount: number) =>
      balanceSchema.parse({ schemaVersion: SCHEMA_VERSION, id: ulid('B', n), createdAt: at, updatedAt: at, date: '2026-10-30', accountId: MBANK_ACCOUNT_ID, kind: 'opening', amount })
    const settings = { ...createDefaultSettings(at).settings }
    const input: FleetInput = { settings, transactions: [], balances: [opening(0, 0), opening(1, 100)], now: '2026-11-16T10:00:00.000Z' }
    const a = computeFleet(input)
    const b = computeFleet({ ...input, balances: [...input.balances!].reverse() })
    expect(b.total).toBe(a.total)
    expect(openingOf(MBANK_ACCOUNT_ID, [...input.balances!].reverse())?.id).toBe(openingOf(MBANK_ACCOUNT_ID, input.balances!)?.id)
  })

  // bug W-F2: the yellow alarms „korekta salda” are listed in the order of the operations' list (`for (const t of txs)`
  // in computeFleet, calc/fleet.ts – not `sortedOps`): the same folder shows them in another order on another computer
  // or after „Cofnij” (the window's list puts a restored record at its end – E1-1).
  it.fails('W-F2: kolejność alarmów korekty nie zależy od kolejności listy operacji', () => {
    const at = '2026-01-01T00:00:00.000Z'
    const correction = (n: number, amount: number) =>
      transactionSchema.parse({ schemaVersion: SCHEMA_VERSION, id: ulid('T', n), createdAt: at, updatedAt: at, date: '2026-08-01', accountId: MBANK_ACCOUNT_ID, kind: 'correction', amount })
    const settings = { ...createDefaultSettings(at).settings, budget: { start: '2026-08-01', initial: null } }
    const transactions = [correction(0, 100), correction(1, -200)]
    const input: FleetInput = { settings, transactions, now: '2026-08-21T10:00:00.000Z' }
    const ids = (s: FleetState) => s.alarms.filter((a) => a.kind === 'correction').map((a) => a.txId)
    expect(ids(computeFleet({ ...input, transactions: [...transactions].reverse() }))).toEqual(ids(computeFleet(input)))
  })

  it('chwila jako Date i jako tekst ISO → ten sam stan', async () => {
    await fc.assert(
      fc.property(worldArb, ({ input }) => {
        expect(computeFleet({ ...input, now: new Date(input.now as string) })).toEqual(computeFleet(input))
      }),
      { numRuns: 50 }
    )
  })
})

describe('kwoty: całe grosze, nic nieskończonego (spec „Zasady”, T3)', () => {
  it('każda liczba stanu jest skończona; pieniądze – liczby całkowite', async () => {
    await fc.assert(
      fc.property(worldArb, ({ input }) => {
        const s = computeFleet(input)
        for (const [path, v] of numbersOf(s)) {
          expect(Number.isFinite(v), path).toBe(true)
          if (!NOT_MONEY.test(path)) expect(Number.isInteger(v), `${path} = ${v}`).toBe(true)
        }
      }),
      RUNS
    )
  })

  it('T492: pole `foreign` (tylko informacja) nie zmienia stanu silnika', async () => {
    const foreign = fc.record({ amount: fc.integer({ min: 1, max: 10_000_000 }), currency: fc.constantFrom('EUR', 'USD', 'JPY', 'CHF') })
    await fc.assert(
      fc.property(worldArb, fc.array(foreign, { maxLength: 30 }), ({ input }, fs) => {
        const withForeign = { ...input, transactions: input.transactions.map((t, i) => (fs[i] ? { ...t, foreign: foreignAmountSchema.parse(fs[i]) } : t)) }
        expect(computeFleet(withForeign)).toEqual(computeFleet(input))
      }),
      { numRuns: 60 }
    )
  })

  it('operacje z datą po dziś nie ruszają warstw ani sald (salda i silnik liczą do dziś)', async () => {
    await fc.assert(
      fc.property(worldArb, fc.array(fc.tuple(fc.integer({ min: 1, max: 40 }), fc.integer({ min: -300_000, max: 300_000 })), { minLength: 1, maxLength: 5 }), ({ input, today }, extra) => {
        const later = extra.map(([lag, amount], i) => ({ ...input.transactions[0]!, ...futureTx(i, today, lag, amount) }))
        if (!input.transactions.length) return
        const a = computeFleet(input)
        const b = computeFleet({ ...input, transactions: [...input.transactions, ...later] })
        expect(layersOf(b)).toEqual(layersOf(a))
      }),
      { numRuns: 80 }
    )
  })
})

/** An operation `lag` days after today (its own fields only – the rest copied from a generated one). */
function futureTx(i: number, today: string, lag: number, amount: number) {
  const date = new Date(Date.parse(`${today}T00:00:00Z`) + lag * 86_400_000).toISOString().slice(0, 10)
  return { id: ulid('F', i), date, amount: amount || 1, counterDate: null, splits: [], kind: amount > 0 ? ('income' as const) : ('expense' as const) }
}

// ------------------------------------------------------------------ the small rules

const amountArb = fc.integer({ min: -1_000_000, max: 5_000_000 })
const layerArb = fc.integer({ min: -1_000_000, max: 5_000_000 })
const targetArb = fc.option(fc.integer({ min: 0, max: 5_000_000 }), { nil: null })
const goalsArb = fc.uniqueArray(fc.record({ id: fc.constantFrom('A', 'B', 'C', 'D'), amount: fc.integer({ min: 0, max: 2_000_000 }), target: fc.integer({ min: 0, max: 2_000_000 }) }), { selector: (g) => g.id, maxLength: 4 })

describe('dokowanie (D13): bufor → fundusz awaryjny → cele → wolne', () => {
  it('nic nie ginie ani nie powstaje: osłony + kadłub + cele = wpływ (ujemny – 0); wolne to część osłon', async () => {
    await fc.assert(
      fc.property(amountArb, layerArb, layerArb, goalsArb, targetArb, targetArb, (amount, shields, hull, goals, ts, th) => {
        const split = dockAmount(amount, { shields, hull, goals }, { shields: ts, hull: th })
        const goalsSum = Object.values(split.goals).reduce((a, b) => a + b, 0)
        expect(split.shields + split.hull + goalsSum).toBe(Math.max(0, amount))
        for (const v of [split.shields, split.hull, split.free, ...Object.values(split.goals)]) {
          expect(Number.isInteger(v)).toBe(true)
          expect(v).toBeGreaterThanOrEqual(0)
        }
        expect(split.free).toBeLessThanOrEqual(split.shields)
      }),
      { numRuns: 300 }
    )
  })

  it('kolejność: kadłub dostaje dopiero przy pełnych osłonach, cele dopiero przy pełnym kadłubie, każda warstwa do celu', async () => {
    await fc.assert(
      fc.property(amountArb, layerArb, layerArb, goalsArb, targetArb, targetArb, (amount, shields, hull, goals, ts, th) => {
        const split = dockAmount(amount, { shields, hull, goals }, { shields: ts, hull: th })
        const goalsSum = Object.values(split.goals).reduce((a, b) => a + b, 0)
        if (ts == null || th == null) {
          // Unknown targets: everything in the shields, nothing free.
          expect(split.hull + goalsSum).toBe(0)
        }
        if (ts != null) {
          const shieldsGap = Math.max(0, ts - shields)
          if (split.hull > 0 || goalsSum > 0) expect(split.shields - split.free).toBe(shieldsGap)
          expect(split.shields - split.free).toBeLessThanOrEqual(shieldsGap)
        }
        if (th != null) {
          const hullGap = Math.max(0, th - hull)
          expect(split.hull).toBeLessThanOrEqual(hullGap)
          if (goalsSum > 0) expect(split.hull).toBe(hullGap)
        }
        // Goals by priority (the list's order): a later goal only when the earlier ones are full; none over its target.
        let earlierFull = true
        for (const g of goals) {
          const take = split.goals[g.id] ?? 0
          expect(take).toBeLessThanOrEqual(Math.max(0, g.target - g.amount))
          if (take > 0) expect(earlierFull).toBe(true)
          if ((split.goals[g.id] ?? 0) < Math.max(0, g.target - g.amount)) earlierFull = false
        }
        // „Wolne” only when every layer before it is full (an unknown hull target: the goals get nothing, the rest of the
        // shields above their target is free – the spec's example in fleet.test.ts).
        if (split.free > 0 && th != null) expect(earlierFull).toBe(true)
      }),
      { numRuns: 300 }
    )
  })

  it('fitSplit (B59): części okna dopasowane do kwoty – suma = kwota, żadna część ujemna ani większa od zapisanej', async () => {
    await fc.assert(
      fc.property(amountArb, fc.record({ hull: layerArb, taxHold: layerArb, goals: fc.dictionary(fc.constantFrom('A', 'B', 'C'), layerArb) }), (amount, split) => {
        const fit = fitSplit(amount, split)
        const goalsSum = Object.values(fit.goals).reduce((a, b) => a + b, 0)
        expect(fit.shields + fit.hull + fit.taxHold + goalsSum).toBe(Math.max(0, amount))
        expect(fit.shields).toBeGreaterThanOrEqual(0)
        expect(fit.hull).toBeLessThanOrEqual(Math.max(0, split.hull))
        expect(fit.taxHold).toBeLessThanOrEqual(Math.max(0, split.taxHold))
        for (const [id, v] of Object.entries(fit.goals)) expect(v).toBeLessThanOrEqual(Math.max(0, (split.goals as Record<string, number>)[id]!))
      }),
      { numRuns: 300 }
    )
  })
})

describe('pensja (D11, D14) i odkładki (T29)', () => {
  it('paySalary: najpierw z osłon, reszta z kadłuba, nigdy więcej niż mają; alarm żółty / czerwony', async () => {
    await fc.assert(
      fc.property(fc.integer({ min: 0, max: 2_000_000 }), layerArb, layerArb, (salary, shields, hull) => {
        const p = paySalary(salary, shields, hull)
        expect(p.paid).toBe(p.fromShields + p.fromHull)
        expect(p.paid).toBeLessThanOrEqual(salary)
        expect(p.fromShields).toBe(Math.min(salary, Math.max(0, shields)))
        expect(p.fromHull).toBeLessThanOrEqual(Math.max(0, hull))
        expect(p.fromShields).toBeGreaterThanOrEqual(0)
        expect(p.fromHull).toBeGreaterThanOrEqual(0)
        if (p.paid < salary) expect(p.alarm).toBe('red')
        else expect(p.alarm).toBe(p.fromHull > 0 ? 'yellow' : null)
      }),
      { numRuns: 300 }
    )
  })

  it('sinkingSchedule: raty cyklu w groszach sumują się do opłaty, różnią najwyżej resztą w ostatniej', async () => {
    await fc.assert(
      fc.property(fc.integer({ min: 0, max: 10_000_000 }), fc.integer({ min: 1, max: 60 }), (amount, cycle) => {
        const s = sinkingSchedule(amount, cycle)
        expect(s).toHaveLength(cycle)
        expect(s.reduce((a, b) => a + b, 0)).toBe(amount)
        for (const v of s) expect(Number.isInteger(v)).toBe(true)
        const head = s.slice(0, -1)
        for (const v of head) expect(v).toBe(Math.floor(amount / cycle))
      }),
      { numRuns: 300 }
    )
  })
})

// ------------------------------------------------------------------ the balances (calc/balances.ts)

/** The money an account's operations moved in (from, to] – each side of a transfer on its account and day (F10). */
function movedBetween(input: FleetInput, accountId: string, from: string, to: string): number {
  let moved = 0
  for (const t of input.transactions) if (touchesAccount(t, accountId) && dateOn(t, accountId) > from && dateOn(t, accountId) <= to) moved += amountOn(t, accountId)
  return moved
}

const accountArb = fc.constantFrom(...ACCOUNTS)
const dayArb = fc.integer({ min: 0, max: DAYS + 10 }).map(dayOf)

describe('salda kont (spec „Potwierdzanie sald”: saldo otwarcia na początek dnia, potwierdzenie na koniec dnia)', () => {
  it('balanceAt = saldo otwarcia + operacje od jego dnia do dnia salda; różnica dwóch dni = operacje między nimi', async () => {
    await fc.assert(
      fc.property(worldArb, accountArb, dayArb, dayArb, ({ input }, accountId, d1, d2) => {
        const balances = input.balances ?? []
        const opening = openingOf(accountId, balances)
        const [a, b] = d1 <= d2 ? [d1, d2] : [d2, d1]
        if (opening && a < opening.date) return
        const at = balanceAt(accountId, b, input.transactions, balances)
        expect(Number.isInteger(at)).toBe(true)
        const from = opening ? addDays(opening.date, -1) : '0000-00-00'
        expect(at).toBe((opening?.amount ?? 0) + movedBetween(input, accountId, from, b))
        expect(at - balanceAt(accountId, a, input.transactions, balances)).toBe(movedBetween(input, accountId, a, b))
      }),
      RUNS
    )
  })

  it('kolejność operacji i sald nie zmienia salda (bez remisu W-F1)', async () => {
    await fc.assert(
      fc.property(worldArb, accountArb, dayArb, fc.integer(), ({ input }, accountId, day, seed) => {
        const balances = input.balances ?? []
        // excluded until bug W-F1 is fixed
        fc.pre(!openingTie(balances))
        const s = shuffledInput(input, seed)
        expect(balanceAt(accountId, day, s.transactions, s.balances ?? [])).toBe(balanceAt(accountId, day, input.transactions, balances))
        expect(openingsOf(s.balances ?? [], day)).toEqual(openingsOf(balances, day))
      }),
      RUNS
    )
  })

  it('potwierdzenie salda: po zastosowaniu planu (saldo otwarcia albo korekta) saldo z dnia = saldo z banku', async () => {
    await fc.assert(
      fc.property(worldArb, accountArb, dayArb, fc.integer({ min: -5_000_000, max: 20_000_000 }), ({ input }, accountId, date, bank) => {
        const balances = input.balances ?? []
        const plan = planConfirmation(accountId, bank, date, input.transactions, balances)
        const stamp = '2026-12-20T10:00:00.000Z'
        switch (plan.kind) {
          case 'before-opening':
            expect(date < plan.opening).toBe(true)
            return
          case 'match':
            expect(balanceAt(accountId, date, input.transactions, balances)).toBe(bank)
            return
          case 'opening': {
            expect(Number.isInteger(plan.amount)).toBe(true)
            const opening = balanceSchema.parse({ schemaVersion: SCHEMA_VERSION, id: ulid('B', 999), createdAt: stamp, updatedAt: stamp, date: plan.date, accountId, kind: 'opening', amount: plan.amount })
            expect(plan.date <= date).toBe(true)
            expect(balanceAt(accountId, date, input.transactions, [...balances, opening])).toBe(bank)
            return
          }
          case 'correction': {
            expect(plan.diff).toBe(bank - plan.computed)
            expect(plan.diff).not.toBe(0)
            const fix = transactionSchema.parse({ schemaVersion: SCHEMA_VERSION, id: ulid('K', 1), createdAt: stamp, updatedAt: stamp, date, accountId, kind: 'correction', amount: plan.diff })
            expect(balanceAt(accountId, date, [...input.transactions, fix], balances)).toBe(bank)
          }
        }
      }),
      RUNS
    )
  })

  it('F12: confirmedChanges = zmiana salda w dniu ostatniego potwierdzenia po edycjach (dodanie, usunięcie, zmiana kwoty)', async () => {
    await fc.assert(
      fc.property(worldArb, fc.array(fc.tuple(fc.nat(), fc.constantFrom('delete', 'amount', 'move'), fc.integer({ min: -300_000, max: 300_000 }), fc.integer({ min: -20, max: 20 })), { maxLength: 4 }), ({ input }, ops) => {
        const balances = input.balances ?? []
        fc.pre(input.transactions.length > 0)
        const edits: Array<readonly [Transaction | null, Transaction | null]> = []
        const touched = new Set<string>()
        for (const [n, what, amount, lag] of ops) {
          const before = input.transactions[n % input.transactions.length]!
          if (touched.has(before.id)) continue
          touched.add(before.id)
          const after = what === 'delete' ? null : what === 'amount' ? { ...before, amount, splits: [] } : { ...before, date: addDays(before.date, lag), counterDate: null }
          edits.push([before, after])
        }
        const afterList = input.transactions.flatMap((t) => {
          const e = edits.find(([b]) => b!.id === t.id)
          return e ? (e[1] ? [e[1]] : []) : [t]
        })
        const changes = confirmedChanges(edits, balances)
        for (const accountId of ACCOUNTS) {
          const confirmed = lastConfirmation(accountId, balances)
          const change = changes.find((c) => c.accountId === accountId)
          if (!confirmed) {
            expect(change).toBeUndefined()
            continue
          }
          const opening = openingOf(accountId, balances)
          // A confirmation before the opening counts nothing (balanceAt would answer the opening's amount there).
          if (opening && confirmed.date < opening.date) continue
          const delta = balanceAt(accountId, confirmed.date, afterList, balances) - balanceAt(accountId, confirmed.date, input.transactions, balances)
          expect(change?.delta ?? 0).toBe(delta)
          if (change) expect(change.date).toBe(confirmed.date)
        }
      }),
      RUNS
    )
  })

  it('B129: podwójne korekty – ta sama kwota i konto, ≤ 7 dni, różne komputery; wynik nie zależy od kolejności', async () => {
    const correction = fc.record({ account: fc.integer({ min: 0, max: 1 }), day: fc.integer({ min: 0, max: 20 }), amount: fc.constantFrom(-500, 0, 700, 1200), by: fc.constantFrom(null, 'PC-A', 'PC-B'), createdAt: fc.constantFrom('2026-09-01T10:00:00.000Z', '2026-09-02T10:00:00.000Z') })
    await fc.assert(
      fc.property(fc.array(correction, { maxLength: 8 }), fc.integer(), (specs, seed) => {
        const list = specs.map((c, i) =>
          transactionSchema.parse({ schemaVersion: SCHEMA_VERSION, id: ulid('K', i), createdAt: c.createdAt, updatedAt: c.createdAt, updatedBy: c.by, date: dayOf(c.day), accountId: ACCOUNTS[c.account], kind: 'correction', amount: c.amount })
        )
        const pairs = doubleCorrections(list)
        for (const { later, earlier } of pairs) {
          expect(later.accountId).toBe(earlier.accountId)
          expect(later.amount).toBe(earlier.amount)
          expect(later.amount).not.toBe(0)
          expect(daysBetween(earlier.date, later.date)).toBeGreaterThanOrEqual(0)
          expect(daysBetween(earlier.date, later.date)).toBeLessThanOrEqual(DOUBLE_CORRECTION_DAYS)
          expect(earlier.updatedBy && later.updatedBy && earlier.updatedBy !== later.updatedBy).toBeTruthy()
        }
        const key = (ps: typeof pairs) => ps.map((p) => `${p.later.id}<${p.earlier.id}`).sort()
        expect(key(doubleCorrections(shuffled(list, seed)))).toEqual(key(pairs))
      }),
      { numRuns: 300 }
    )
  })
})
