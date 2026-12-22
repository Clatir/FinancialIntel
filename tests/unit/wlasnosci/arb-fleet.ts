/**
 * Generators of the engine's records for the property tests of the layers (`calc/fleet.ts`) and the balances
 * (`calc/balances.ts`): every record goes through its zod schema (the schemas are the source of the types), the ids are
 * valid ULIDs, distinct and assigned before any list is shuffled – a permutation changes the order only.
 */
import * as fc from 'fast-check'
import type { FleetInput, PendingPair } from '@shared/calc/fleet'
import { addDays, addMonths } from '@shared/calc/dates'
import { createDefaultSettings } from '@shared/defaults'
import {
  balanceSchema,
  CASH_ACCOUNT_ID,
  containerSchema,
  defaultCategoryId,
  dockingSchema,
  goalSchema,
  HOUSE_MEMBER_ID,
  ICTJ_POOLS,
  MBANK_ACCOUNT_ID,
  monthPlanSchema,
  SCHEMA_VERSION,
  transactionSchema,
  TX_KINDS,
  XTB_WALLET_ACCOUNT_ID,
  type Balance,
  type Container,
  type Docking,
  type Goal,
  type MonthPlan,
  type Settings,
  type Transaction
} from '@shared/schema'

/** The first day the generated records may fall on; `DAYS` days after it the last. */
export const DAY0 = '2026-08-01'
export const DAYS = 184
export const MONTHS = ['2026-08', '2026-09', '2026-10', '2026-11', '2026-12', '2027-01'] as const

/** An account outside the settings (deleted): the engine still counts its balance – „(usunięte konto)”. */
export const GONE_ACCOUNT_ID = '01KQA000000000000000000009'
export const ACCOUNTS = [MBANK_ACCOUNT_ID, XTB_WALLET_ACCOUNT_ID, CASH_ACCOUNT_ID, GONE_ACCOUNT_ID] as const

const CATEGORIES = [null, defaultCategoryId(1), defaultCategoryId(1, 1), defaultCategoryId(2), defaultCategoryId(3, 1), defaultCategoryId(6), defaultCategoryId(9, 2)] as const
const ENVELOPE_CATEGORIES = [defaultCategoryId(1), defaultCategoryId(2), defaultCategoryId(3), defaultCategoryId(6)] as const

/** A ULID of a kind letter and a number (Crockford alphabet: no I, L, O, U). */
export const ulid = (kind: string, n: number): string => `01KQ${kind}${String(n).padStart(21, '0')}`

/** A few moments only – ties of `createdAt` / `updatedAt` are on purpose (the engine breaks them by id). */
const STAMPS = ['2026-01-01T00:00:00.000Z', '2026-07-01T08:00:00.000Z', '2026-09-15T12:30:00.000Z', '2026-12-01T06:00:00.000Z'] as const
const stamp = fc.constantFrom(...STAMPS)

export const dayOf = (off: number): string => addDays(DAY0, off)
const dayOff = fc.integer({ min: 0, max: DAYS - 1 })
const clock = fc.option(
  fc.tuple(fc.integer({ min: 0, max: 23 }), fc.integer({ min: 0, max: 59 })).map(([h, m]) => `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`),
  { nil: null }
)
/** Grosze of one operation: up to 5 000 zł either way. */
export const groszeArb = fc.integer({ min: -500_000, max: 500_000 })

const base = (id: string, createdAt: string, updatedAt = createdAt) => ({ schemaVersion: SCHEMA_VERSION, id, createdAt, updatedAt })

// ------------------------------------------------------------------ operations

interface TxSpec {
  kind: (typeof TX_KINDS)[number]
  amount: number
  day: number
  time: string | null
  account: number
  category: number
  refundable: boolean
  member: boolean
  counter: number | null
  bothSides: boolean
  counterLag: number | null
  container: number | null
  goal: number | null
  split: number | null
  createdAt: string
}

const txSpec: fc.Arbitrary<TxSpec> = fc.record({
  kind: fc.oneof({ arbitrary: fc.constant('expense' as const), weight: 4 }, { arbitrary: fc.constantFrom(...TX_KINDS), weight: 3 }),
  amount: groszeArb,
  day: dayOff,
  time: clock,
  account: fc.oneof({ arbitrary: fc.constant(0), weight: 5 }, { arbitrary: fc.integer({ min: 0, max: ACCOUNTS.length - 1 }), weight: 2 }),
  category: fc.integer({ min: 0, max: CATEGORIES.length - 1 }),
  refundable: fc.constantFrom(false, false, false, true),
  member: fc.boolean(),
  counter: fc.option(fc.integer({ min: 0, max: ACCOUNTS.length - 1 }), { nil: null }),
  bothSides: fc.boolean(),
  counterLag: fc.option(fc.integer({ min: 0, max: 3 }), { nil: null }),
  container: fc.option(fc.integer({ min: 0, max: 2 }), { nil: null, freq: 4 }),
  goal: fc.option(fc.integer({ min: 0, max: 2 }), { nil: null, freq: 6 }),
  split: fc.option(fc.integer({ min: 0, max: 100 }), { nil: null, freq: 4 }),
  createdAt: stamp
})

function buildTx(s: TxSpec, i: number, goals: readonly Goal[], containers: readonly Container[]): Transaction {
  const id = ulid('T', i)
  const date = dayOf(s.day)
  const amount = s.kind === 'correction' || s.amount !== 0 ? s.amount : 100
  const raw: Record<string, unknown> = {
    ...base(id, s.createdAt),
    date,
    time: s.time,
    accountId: ACCOUNTS[s.account],
    kind: s.kind,
    amount,
    categoryId: s.kind === 'expense' ? CATEGORIES[s.category] : null
  }
  if (s.kind === 'expense' && s.refundable) Object.assign(raw, { refundable: true, memberId: HOUSE_MEMBER_ID })
  if (s.kind === 'income' && s.member) raw.memberId = HOUSE_MEMBER_ID
  if (s.kind === 'transfer' && s.counter != null) {
    raw.counterAccountId = ACCOUNTS[s.counter]
    raw.bothSides = s.bothSides
    if (s.counterLag != null) raw.counterDate = addDays(date, s.counterLag)
  }
  if (s.kind === 'expense' && s.container != null && containers[s.container]) raw.containerId = containers[s.container]!.id
  if (s.kind === 'expense' && s.goal != null && goals[s.goal]) raw.goalId = goals[s.goal]!.id
  if (s.kind === 'expense' && s.split != null && !s.refundable) {
    // Two lines summing to the amount (the receipt's rule): one of them a household member's when `member`.
    const first = Math.trunc((amount * s.split) / 100)
    raw.splits = [
      { id: ulid('S', i * 2), amount: first, categoryId: CATEGORIES[s.category] ?? defaultCategoryId(1) },
      { id: ulid('S', i * 2 + 1), amount: amount - first, categoryId: defaultCategoryId(2), ...(s.member ? { refundable: true, memberId: HOUSE_MEMBER_ID } : {}) }
    ]
  }
  return transactionSchema.parse(raw)
}

// ------------------------------------------------------------------ the other records

const goalSpec = fc.record({
  target: fc.integer({ min: 0, max: 3_000_000 }),
  priority: fc.integer({ min: 1, max: 3 }),
  archived: fc.constantFrom(false, false, false, false, true),
  deadline: fc.option(fc.constantFrom(...MONTHS), { nil: null }),
  createdAt: stamp
})
const containerSpec = fc.record({
  amount: fc.integer({ min: 0, max: 300_000 }),
  cycleMonths: fc.constantFrom(1, 1, 2, 3, 6, 12),
  dueMonth: fc.constantFrom(...MONTHS),
  dueDay: fc.integer({ min: 1, max: 31 }),
  createdAt: stamp
})
const planSpec = fc.record({
  salary: fc.integer({ min: 0, max: 900_000 }),
  envelopes: fc.dictionary(fc.constantFrom(...ENVELOPE_CATEGORIES), fc.integer({ min: 0, max: 300_000 }), { maxKeys: 3 })
})
const balanceSpec = fc.record({
  kind: fc.constantFrom('opening' as const, 'opening' as const, 'confirmation' as const),
  account: fc.integer({ min: 0, max: ACCOUNTS.length - 1 }),
  day: dayOff,
  amount: fc.integer({ min: -2_000_000, max: 10_000_000 }),
  updatedAt: stamp
})
const dockingSpec = fc.record({
  tx: fc.nat(),
  pool: fc.constantFrom(null, 'current', 'surplus', 'goals', 'tax'),
  split: fc.option(fc.record({ hull: fc.integer({ min: 0, max: 200_000 }), taxHold: fc.integer({ min: 0, max: 100_000 }), goal: fc.integer({ min: 0, max: 200_000 }) }), { nil: null }),
  createdAt: stamp
})

export interface World {
  input: FleetInput
  /** The budget's day of `input.now` (Warsaw). */
  today: string
}

function settingsOf(o: { start: number | null; initial: { shields: number; hull: number } | null; assumedCosts: number | null; minShield: number; shieldSalaries: number; hullMonths: number; cargoLimitPct: number; firewall: boolean }): Settings {
  const s = createDefaultSettings(STAMPS[0]).settings
  return {
    ...s,
    budget: { ...s.budget, start: o.start == null ? null : dayOf(o.start), initial: o.initial ? { shields: o.initial.shields, hull: o.initial.hull, goals: {} } : null },
    layers: { ...s.layers, assumedCosts: o.assumedCosts, shieldSalaries: o.shieldSalaries, hullMonths: o.hullMonths },
    orders: { ...s.orders, minShieldSalaries: o.minShield, cargoLimitPct: o.cargoLimitPct, firewall: o.firewall }
  }
}

/** A whole folder of records and a moment to count it at (Warsaw: a `Z` moment of any hour). */
export const worldArb: fc.Arbitrary<World> = fc
  .record({
    settings: fc.record({
      start: fc.option(fc.integer({ min: 0, max: 90 }), { nil: null }),
      initial: fc.option(fc.record({ shields: fc.integer({ min: 0, max: 2_000_000 }), hull: fc.integer({ min: 0, max: 2_000_000 }) }), { nil: null, freq: 3 }),
      assumedCosts: fc.option(fc.integer({ min: 0, max: 600_000 }), { nil: null }),
      minShield: fc.constantFrom(0, 0.5, 1, 1.5, 2.25),
      shieldSalaries: fc.integer({ min: 1, max: 4 }),
      hullMonths: fc.integer({ min: 1, max: 8 }),
      cargoLimitPct: fc.constantFrom(1, 33.3, 40, 55, 100),
      firewall: fc.boolean()
    }),
    goals: fc.array(goalSpec, { maxLength: 3 }),
    containers: fc.array(containerSpec, { maxLength: 3 }),
    plans: fc.subarray([...MONTHS.keys()]).chain((ms) => fc.tuple(fc.constant(ms), fc.array(planSpec, { minLength: ms.length, maxLength: ms.length }))),
    balances: fc.array(balanceSpec, { maxLength: 5 }),
    txs: fc.array(txSpec, { maxLength: 30 }),
    dockings: fc.array(dockingSpec, { maxLength: 3 }),
    pairs: fc.array(fc.record({ tx: fc.nat(), pool: fc.constantFrom(...ICTJ_POOLS), lag: fc.integer({ min: 0, max: 3 }) }), { maxLength: 3 }),
    nowDay: fc.integer({ min: 20, max: DAYS - 1 }),
    nowMinute: fc.integer({ min: 0, max: 24 * 60 - 1 })
  })
  .map((w) => {
    const goals = w.goals.map((g, i) => goalSchema.parse({ ...base(ulid('G', i), g.createdAt), name: `Cel ${i}`, target: g.target, priority: g.priority, archived: g.archived, deadline: g.deadline }))
    const containers = w.containers.map((c, i) =>
      containerSchema.parse({ ...base(ulid('C', i), c.createdAt), name: `Opłata ${i}`, amount: c.amount, cycleMonths: c.cycleMonths, dueMonth: c.dueMonth, dueDay: c.dueDay })
    )
    const [planMonths, planSpecs] = w.plans
    const months: MonthPlan[] = planMonths.map((m, i) => monthPlanSchema.parse({ ...base(ulid('M', i), STAMPS[0]), month: MONTHS[m], salary: planSpecs[i]!.salary, envelopes: planSpecs[i]!.envelopes }))
    const balances: Balance[] = w.balances.map((b, i) =>
      balanceSchema.parse({ ...base(ulid('B', i), STAMPS[0], b.updatedAt), date: dayOf(b.day), accountId: ACCOUNTS[b.account], kind: b.kind, amount: b.amount })
    )
    const transactions = w.txs.map((s, i) => buildTx(s, i, goals, containers))
    const incomes = transactions.filter((t) => t.amount > 0)
    const dockings: Docking[] = incomes.length
      ? w.dockings.map((d, i) => {
          const t = incomes[d.tx % incomes.length]!
          const goal = goals[0]
          const split = d.split ? { hull: d.split.hull, taxHold: d.split.taxHold, goals: goal ? { [goal.id]: d.split.goal } : {} } : null
          return dockingSchema.parse({ ...base(ulid('D', i), d.createdAt), date: t.date, transactionId: t.id, pool: d.pool, split })
        })
      : []
    // ICTTJ payouts paired and not docked yet (AP-12, T341): an inflow's or a trading operation's id → its entry's pool.
    const poolable = transactions.filter((t) => t.kind === 'income' || t.kind === 'trading')
    const pendingPairs = new Map<string, PendingPair>()
    if (poolable.length) for (const p of w.pairs) pendingPairs.set(poolable[p.tx % poolable.length]!.id, { pool: p.pool, entryDate: addDays(poolable[p.tx % poolable.length]!.date, -p.lag) })
    const minutes = w.nowMinute
    const nowDate = dayOf(w.nowDay)
    // A UTC moment: before 22:00/23:00 UTC the Warsaw day is the same, after it the next one.
    const now = `${nowDate}T${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}:00.000Z`
    const input: FleetInput = { settings: settingsOf(w.settings), transactions, goals, containers, months, balances, dockings, now, ...(pendingPairs.size ? { pendingPairs } : {}) }
    return { input, today: '' }
  })
  .map((w) => ({ ...w, today: warsawDay(w.input.now as string) }))

/** The Warsaw day of a UTC moment, without the engine's helper (CET +1 h, CEST +2 h – the EU rule). */
export function warsawDay(isoZ: string): string {
  const d = new Date(isoZ)
  const y = d.getUTCFullYear()
  const lastSunday = (month: number) => {
    const last = new Date(Date.UTC(y, month + 1, 0))
    return last.getUTCDate() - last.getUTCDay()
  }
  const summerFrom = Date.UTC(y, 2, lastSunday(2), 1)
  const summerTo = Date.UTC(y, 9, lastSunday(9), 1)
  const offset = d.getTime() >= summerFrom && d.getTime() < summerTo ? 2 : 1
  return new Date(d.getTime() + offset * 3_600_000).toISOString().slice(0, 10)
}

// ------------------------------------------------------------------ helpers

/** A deterministic shuffle of a list by a seed (a small LCG – fast-check gives the seed, so it shrinks and replays). */
export function shuffled<T>(list: readonly T[], seed: number): T[] {
  const out = [...list]
  let s = seed >>> 0 || 1
  for (let i = out.length - 1; i > 0; i--) {
    s = (Math.imul(s, 1_664_525) + 1_013_904_223) >>> 0
    const j = s % (i + 1)
    ;[out[i], out[j]] = [out[j]!, out[i]!]
  }
  return out
}

/**
 * The input with each of its record lists shuffled – the collections whose files a computer lists in any order. The
 * settings are one file (`fi.json`): their lists (accounts, categories) are the user's order, the same everywhere.
 */
export function shuffledInput(input: FleetInput, seed: number): FleetInput {
  return {
    ...input,
    transactions: shuffled(input.transactions, seed),
    goals: shuffled(input.goals ?? [], seed + 1),
    containers: shuffled(input.containers ?? [], seed + 2),
    months: shuffled(input.months ?? [], seed + 3),
    balances: shuffled(input.balances ?? [], seed + 4),
    dockings: shuffled(input.dockings ?? [], seed + 5),
    ...(input.pendingPairs ? { pendingPairs: new Map(shuffled([...input.pendingPairs], seed + 6)) } : {})
  }
}

/** Every number of a value with its path – the money must be finite whole grosze. */
export function numbersOf(value: unknown, path = '$', out: Array<[string, number]> = []): Array<[string, number]> {
  if (typeof value === 'number') out.push([path, value])
  else if (Array.isArray(value)) value.forEach((v, i) => numbersOf(v, `${path}[${i}]`, out))
  else if (value instanceof Map) for (const [k, v] of value) numbersOf(v, `${path}<${String(k)}>`, out)
  else if (value && typeof value === 'object') for (const [k, v] of Object.entries(value)) numbersOf(v, `${path}.${k}`, out)
  return out
}

export const MONTH_AFTER = (m: string): string => addMonths(m, 1)
