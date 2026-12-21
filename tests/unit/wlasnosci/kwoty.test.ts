/**
 * Properties of the money in the schemas (`src/shared/schema`): spec „Dane i synchronizacja – Zasady” and
 * `.claude/rules/dane.md` – amounts are whole grosze, only PLN (T3); the only exception is the information-only
 * `foreign` amount of an operation (T492: three capital letters and whole hundredths above zero, otherwise dropped with
 * the operation kept). Every money field of the records:
 * - takes any whole number of grosze (in its range) exactly as written – nothing rounded;
 * - never takes a fraction, NaN, ±Infinity, a number beyond the safe integers or a number in a string: the record is
 *   refused, or – a field the schema tolerates (`catch`) – falls back to its default, never to the bad value;
 * - a parsed record read back from its JSON is the same record (what is written is what is read).
 */
import * as fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import {
  balanceSchema,
  containerSchema,
  dockingSchema,
  goalSchema,
  grosze,
  loanSchema,
  MBANK_ACCOUNT_ID,
  monthPlanSchema,
  scheduledSchema,
  SCHEMA_VERSION,
  settingsFileSchema,
  transactionSchema
} from '@shared/schema'
import type { z } from 'zod'

const AT = '2026-10-01T10:00:00.000Z'
const ID = (n: number) => `01KQW${String(n).padStart(21, '0')}`
const base = (n = 0) => ({ schemaVersion: SCHEMA_VERSION, id: ID(n), createdAt: AT, updatedAt: AT })
const CAT = '01KDEFCAT00000000000000100'

/** Not a whole number of grosze: fractions, NaN, ±Infinity, beyond the safe integers, a number written as text. */
const notGrosze: fc.Arbitrary<unknown> = fc.oneof(
  fc.double({ noNaN: true, noDefaultInfinity: true, min: -1e12, max: 1e12 }).filter((v) => !Number.isInteger(v)),
  fc.constantFrom(Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, 2 ** 53, -(2 ** 53), 1e21, 0.1 + 0.2, 12.5),
  fc.integer({ min: -1_000_000, max: 1_000_000 }).map(String),
  fc.bigInt({ min: 0n, max: 10n ** 12n })
)
const safeInt = fc.oneof(fc.integer({ min: -100_000_000, max: 100_000_000 }), fc.constantFrom(0, Number.MAX_SAFE_INTEGER, -Number.MAX_SAFE_INTEGER))

type Path = ReadonlyArray<string | number>
function setAt(obj: Record<string, unknown>, path: Path, value: unknown): Record<string, unknown> {
  const out = structuredClone(obj) as Record<string, unknown>
  let cur: Record<string | number, unknown> = out
  for (const k of path.slice(0, -1)) cur = cur[k] as Record<string | number, unknown>
  cur[path.at(-1)!] = value
  return out
}
function getAt(obj: unknown, path: Path): unknown {
  let cur = obj as Record<string | number, unknown> | undefined
  for (const k of path) cur = cur?.[k] as Record<string | number, unknown> | undefined
  return cur
}

/**
 * A money field: its schema, a valid record holding it, its path and how the schema meets a bad value – 'refuse' (the
 * record is not read), or a fallback: `fallback` at `fallbackPath` (the field or the object it is in).
 */
interface Field {
  name: string
  schema: z.ZodType
  record: Record<string, unknown>
  path: Path
  min: number | null
  /** The field's upper bound (T492: the foreign amount at most 1e15); none = the safe integers. */
  max?: number
  bad: { kind: 'refuse' } | { kind: 'fallback'; at: Path; value: unknown }
}

const tx = { ...base(1), date: '2026-10-01', accountId: MBANK_ACCOUNT_ID, amount: -1234 }
const settingsFile = { ...base(2), settings: { budget: { start: '2026-09-01', initial: { shields: 100, hull: 200, goals: {} } }, layers: { assumedCosts: 365_000 }, orders: { impulseThreshold: 20_000 } } }

const FIELDS: Field[] = [
  { name: 'operacja.amount', schema: transactionSchema, record: tx, path: ['amount'], min: null, bad: { kind: 'refuse' } },
  { name: 'operacja.splits[].amount', schema: transactionSchema, record: { ...tx, splits: [{ id: ID(10), amount: -1000 }, { id: ID(11), amount: -234 }] }, path: ['splits', 0, 'amount'], min: null, bad: { kind: 'refuse' } },
  { name: 'operacja.repaid', schema: transactionSchema, record: { ...tx, amount: 5000, kind: 'income', repaid: 100 }, path: ['repaid'], min: 0, bad: { kind: 'refuse' } },
  // Tolerated fields (`catch`): a broken value drops the field, the operation stays.
  { name: 'operacja.awaitReturn.amount', schema: transactionSchema, record: { ...tx, awaitReturn: { amount: 1234, until: '2026-11-01', closedAt: null } }, path: ['awaitReturn', 'amount'], min: 1, bad: { kind: 'fallback', at: ['awaitReturn'], value: undefined } },
  { name: 'operacja.foreign.amount (T492)', schema: transactionSchema, record: { ...tx, foreign: { amount: 4500, currency: 'EUR' } }, path: ['foreign', 'amount'], min: 1, max: 1e15, bad: { kind: 'fallback', at: ['foreign'], value: undefined } },
  { name: 'saldo.amount', schema: balanceSchema, record: { ...base(3), date: '2026-10-01', accountId: MBANK_ACCOUNT_ID, kind: 'opening', amount: 10_000 }, path: ['amount'], min: null, bad: { kind: 'refuse' } },
  { name: 'kontener.amount', schema: containerSchema, record: { ...base(4), name: 'OC', amount: 124_000, cycleMonths: 12, dueMonth: '2027-01' }, path: ['amount'], min: 0, bad: { kind: 'refuse' } },
  { name: 'cel.target', schema: goalSchema, record: { ...base(5), name: 'Wakacje', target: 500_000, priority: 1 }, path: ['target'], min: 0, bad: { kind: 'refuse' } },
  { name: 'plan.salary', schema: monthPlanSchema, record: { ...base(6), month: '2026-10', salary: 400_000, envelopes: { [CAT]: 120_000 } }, path: ['salary'], min: 0, bad: { kind: 'refuse' } },
  { name: 'plan.envelopes[kat]', schema: monthPlanSchema, record: { ...base(6), month: '2026-10', salary: 400_000, envelopes: { [CAT]: 120_000 } }, path: ['envelopes', CAT], min: 0, bad: { kind: 'refuse' } },
  { name: 'plan.loot.shields', schema: monthPlanSchema, record: { ...base(6), month: '2026-10', salary: 0, loot: { decidedAt: AT, shields: 100 } }, path: ['loot', 'shields'], min: 0, bad: { kind: 'refuse' } },
  { name: 'dokowanie.split.hull', schema: dockingSchema, record: { ...base(7), date: '2026-10-01', transactionId: ID(1), split: { hull: 100, taxHold: 0, shields: 0, goals: {} } }, path: ['split', 'hull'], min: 0, bad: { kind: 'refuse' } },
  { name: 'dokowanie.split.taxHold', schema: dockingSchema, record: { ...base(7), date: '2026-10-01', transactionId: ID(1), split: { hull: 0, taxHold: 100, shields: 0, goals: {} } }, path: ['split', 'taxHold'], min: 0, bad: { kind: 'refuse' } },
  { name: 'pożyczka.amount', schema: loanSchema, record: { ...base(8), name: 'Jan', direction: 'given', amount: 100_000, date: '2026-10-01' }, path: ['amount'], min: 0, bad: { kind: 'refuse' } },
  { name: 'pożyczka.schedule[].amount', schema: loanSchema, record: { ...base(8), name: 'Jan', direction: 'taken', amount: 100_000, date: '2026-10-01', schedule: [{ id: ID(12), date: '2026-11-01', amount: 10_000 }] }, path: ['schedule', 0, 'amount'], min: 0, bad: { kind: 'refuse' } },
  { name: 'boja.amount', schema: scheduledSchema, record: { ...base(9), name: 'OC', date: '2027-01-15', amount: -124_000 }, path: ['amount'], min: null, bad: { kind: 'fallback', at: ['amount'], value: null } },
  { name: 'ustawienia.budget.initial.shields', schema: settingsFileSchema, record: settingsFile, path: ['settings', 'budget', 'initial', 'shields'], min: 0, bad: { kind: 'fallback', at: ['settings', 'budget', 'initial'], value: null } },
  { name: 'ustawienia.layers.assumedCosts', schema: settingsFileSchema, record: settingsFile, path: ['settings', 'layers', 'assumedCosts'], min: 0, bad: { kind: 'fallback', at: ['settings', 'layers', 'assumedCosts'], value: null } },
  { name: 'ustawienia.orders.impulseThreshold', schema: settingsFileSchema, record: settingsFile, path: ['settings', 'orders', 'impulseThreshold'], min: 0, bad: { kind: 'fallback', at: ['settings', 'orders', 'impulseThreshold'], value: 20_000 } }
]

describe('grosze (T3): liczba całkowita, i tylko ona', () => {
  it('przyjmuje każdą bezpieczną liczbę całkowitą bez zmiany', async () => {
    await fc.assert(
      fc.property(safeInt, (v) => {
        expect(grosze.parse(v)).toBe(v)
      }),
      { numRuns: 300 }
    )
  })

  it('odrzuca ułamki, NaN, ±Infinity, liczby poza bezpiecznym zakresem i liczby zapisane tekstem', async () => {
    await fc.assert(
      fc.property(notGrosze, (v) => {
        expect(grosze.safeParse(v).success).toBe(false)
      }),
      { numRuns: 300 }
    )
  })
})

describe.each(FIELDS)('pole kwoty $name', (f) => {
  it('poprawny rekord wzorcowy', () => {
    expect(f.schema.safeParse(f.record).success).toBe(true)
  })

  it('każda kwota w groszach w zakresie pola – zapisana dokładnie', async () => {
    await fc.assert(
      fc.property(safeInt, (v) => {
        fc.pre((f.min == null || v >= f.min) && (f.max == null || v <= f.max))
        const parsed = f.schema.parse(setAt(f.record, f.path, v))
        expect(getAt(parsed, f.path)).toBe(v)
      }),
      { numRuns: 100 }
    )
  })

  it('nie-grosze: rekord odrzucony albo pole wraca do domyślnego – nigdy zła wartość', async () => {
    await fc.assert(
      fc.property(notGrosze, (v) => {
        const r = f.schema.safeParse(setAt(f.record, f.path, v))
        if (f.bad.kind === 'refuse') {
          expect(r.success).toBe(false)
          // The error names the field.
          expect(r.error?.issues.some((i) => i.path.join('.') === f.path.join('.'))).toBe(true)
        } else {
          expect(r.success).toBe(true)
          expect(getAt(r.data, f.bad.at)).toEqual(f.bad.value)
        }
      }),
      { numRuns: 100 }
    )
  })

  const min = f.min
  if (min != null) {
    it(`poniżej minimum (${min}) – tak samo jak nie-grosze`, async () => {
      await fc.assert(
        fc.property(fc.integer({ min: -10_000_000, max: min - 1 }), (v) => {
          const r = f.schema.safeParse(setAt(f.record, f.path, v))
          if (f.bad.kind === 'refuse') expect(r.success).toBe(false)
          else expect(getAt(r.data, f.bad.at)).toEqual(f.bad.value)
        }),
        { numRuns: 50 }
      )
    })
  }
})

describe('waluta (T492): tylko PLN w kwotach, `foreign` wyłącznie informacyjnie', () => {
  const foreignOk = fc.record({ amount: fc.integer({ min: 1, max: 1e15 }), currency: fc.stringMatching(/^[A-Z]{3}$/) })
  const foreignBad = fc.oneof(
    fc.record({ amount: fc.integer({ min: 1, max: 1e9 }), currency: fc.oneof(fc.stringMatching(/^[a-z]{3}$/), fc.stringMatching(/^[A-Z]{1,2}$/), fc.stringMatching(/^[A-Z]{4,6}$/), fc.constant(''), fc.constant('zł')) }),
    fc.record({ amount: fc.oneof(fc.integer({ min: -1e9, max: 0 }), notGrosze, fc.constant(1e15 + 1)), currency: fc.constant('EUR') }),
    fc.constantFrom('EUR', 4500, true, [])
  )

  it('poprawna kwota w walucie zostaje bez zmian; kwota operacji w złotych nietknięta', async () => {
    await fc.assert(
      fc.property(foreignOk, safeInt, (foreign, amount) => {
        const t = transactionSchema.parse({ ...tx, amount, foreign })
        expect(t.foreign).toEqual(foreign)
        expect(t.amount).toBe(amount)
      }),
      { numRuns: 200 }
    )
  })

  it('zła kwota w walucie jest pomijana, operacja zostaje (z kwotą w złotych bez zmian)', async () => {
    await fc.assert(
      fc.property(foreignBad, safeInt, (foreign, amount) => {
        const r = transactionSchema.safeParse({ ...tx, amount, foreign })
        expect(r.success).toBe(true)
        expect(r.data?.foreign).toBeUndefined()
        expect(r.data?.amount).toBe(amount)
      }),
      { numRuns: 200 }
    )
  })
})

describe('zapis = odczyt: rekord przeczytany z własnego JSON to ten sam rekord', () => {
  const recordArb = fc.record({
    amount: safeInt,
    kind: fc.constantFrom('expense', 'income', 'transfer', 'trading', 'tax', 'loan', 'correction'),
    lines: fc.array(fc.integer({ min: -1_000_000, max: 1_000_000 }), { maxLength: 4 }),
    foreign: fc.option(fc.record({ amount: fc.integer({ min: 1, max: 1e12 }), currency: fc.constantFrom('EUR', 'USD', 'JPY') }), { nil: undefined }),
    extra: fc.option(fc.record({ currency: fc.constantFrom('PLN', 'EUR'), future: fc.integer() }), { nil: undefined })
  })

  it('operacja: parse(JSON(parse(x))) = parse(x); nieznane pola zachowane (looseObject)', async () => {
    await fc.assert(
      fc.property(recordArb, (r) => {
        const raw = {
          ...tx,
          kind: r.kind,
          amount: r.amount,
          splits: r.lines.map((a, i) => ({ id: ID(100 + i), amount: a })),
          ...(r.foreign ? { foreign: r.foreign } : {}),
          ...(r.extra ?? {})
        }
        const once = transactionSchema.parse(raw)
        const twice = transactionSchema.parse(JSON.parse(JSON.stringify(once)))
        expect(twice).toEqual(once)
        if (r.extra) expect((twice as Record<string, unknown>).future).toBe(r.extra.future)
      }),
      { numRuns: 200 }
    )
  })
})
