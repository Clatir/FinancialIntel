/**
 * Record builders for the property tests of the money engine's settlements (household, returns, docking): one parsed
 * template spread over, so a run builds hundreds of records cheaply. Ids are valid ULIDs, unique per file.
 */
import * as fc from 'fast-check'
import { addDays } from '@shared/calc/dates'
import { MBANK_ACCOUNT_ID, SCHEMA_VERSION, transactionSchema, type Split, type Transaction } from '@shared/schema'

export const START = '2026-10-01'
export const AT = '2026-01-01T00:00:00.000Z'

/** A valid ULID from a number (26 characters, Crockford digits only). */
export const ulidOf = (prefix: string, n: number): string => `${prefix}${String(n).padStart(26 - prefix.length, '0')}`

const TEMPLATE: Transaction = transactionSchema.parse({ schemaVersion: SCHEMA_VERSION, id: ulidOf('01K', 1), createdAt: AT, updatedAt: AT, date: START, accountId: MBANK_ACCOUNT_ID, amount: 0 })

/** A creation moment `n` seconds after AT: unique per record, so the engine's order never falls back to the list's. */
export const createdAtOf = (n: number): string => new Date(Date.parse(AT) + n * 1000).toISOString()

/** A transaction: the schema's defaults with these fields. `n` – its id and creation (unique). */
export function txOf(n: number, over: Partial<Transaction>): Transaction {
  return { ...TEMPLATE, id: ulidOf('01KTX', n), createdAt: createdAtOf(n), updatedAt: createdAtOf(n), ...over }
}

/** A split line with the schema's defaults. */
export function splitOf(n: number, over: Partial<Split>): Split {
  return { id: ulidOf('01KSP', n), amount: 0, categoryId: null, refundable: false, memberId: null, advance: false, note: '', ...over } as Split
}

/** The day `n` days after the budget's start. */
export const dayOf = (n: number): string => addDays(START, n)

/** A permutation of a list (fast-check shrinks it toward the identity). */
export const shuffled = <T>(list: readonly T[]): fc.Arbitrary<T[]> =>
  fc.array(fc.nat(), { minLength: list.length, maxLength: list.length }).map((keys) =>
    list
      .map((v, i) => ({ v, k: keys[i]!, i }))
      .sort((a, b) => a.k - b.k || a.i - b.i)
      .map((x) => x.v)
  )

/** Every number of an object is a whole number (grosze, days): no NaN, no Infinity, no fractions. */
export function allIntegers(value: unknown, path = '$'): string | null {
  if (typeof value === 'number') return Number.isInteger(value) ? null : `${path} = ${value}`
  if (Array.isArray(value)) {
    for (const [i, v] of value.entries()) {
      const bad = allIntegers(v, `${path}[${i}]`)
      if (bad) return bad
    }
    return null
  }
  if (value instanceof Map) {
    for (const [k, v] of value) {
      const bad = allIntegers(v, `${path}.get(${String(k)})`)
      if (bad) return bad
    }
    return null
  }
  if (value && typeof value === 'object') {
    for (const [k, v] of Object.entries(value)) {
      const bad = allIntegers(v, `${path}.${k}`)
      if (bad) return bad
    }
  }
  return null
}
