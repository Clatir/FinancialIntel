// bug EKS-1: kolejność wierszy eksportu (i „Nr operacji” w „Częściach”) zależy od kolejności rekordów w pamięci
import { expect, it } from 'vitest'
import { operationRows, operationsOfPeriod, partRowsOf } from '../../../src/shared/export/budget'
import { createDefaultSettings } from '../../../src/shared/defaults'
import { defaultCategoryId, MBANK_ACCOUNT_ID, SCHEMA_VERSION, transactionSchema, type Transaction } from '../../../src/shared/schema'

const zl = (v: number) => Math.round(v * 100)
// One import: every operation has the import's `now` as `createdAt` and no time (reconcile.ts).
const IMPORTED = '2026-12-12T08:00:00.000Z'
let seq = 0
const nextId = () => `01K6E00000000000000000${String(++seq).padStart(4, '0')}`
const FOOD = defaultCategoryId(1)
const tx = (date: string, amount: number, over: Partial<Transaction> = {}): Transaction =>
  transactionSchema.parse({ schemaVersion: SCHEMA_VERSION, id: nextId(), createdAt: IMPORTED, updatedAt: IMPORTED, date, time: null, accountId: MBANK_ACCOUNT_ID, amount, categoryId: FOOD, ...over })
const s = createDefaultSettings('2026-01-01T00:00:00.000Z').settings

// Five operations of one statement, 10.12, in the statement's order (ids ascending).
const ops = [1, 2, 3, 4, 5].map((n) => tx('2026-12-10', -zl(10 * n), { counterparty: `Sklep ${n}` }))
// After „Cofnij” of the second one's delete the window's list (`listOf`) has it at the end (E1-1).
const afterUndo = [ops[0]!, ops[2]!, ops[3]!, ops[4]!, ops[1]!]

it.fails('EKS-1: ten sam zestaw operacji daje ten sam porządek eksportu i te same „Nr operacji” niezależnie od kolejności listy', () => {
  const before = operationsOfPeriod(ops, '2026-12-01', '2026-12-31').map((t) => t.id)
  const after = operationsOfPeriod(afterUndo, '2026-12-01', '2026-12-31').map((t) => t.id)
  expect(after).toEqual(before)
  // „Operacje – CSV”: the same rows in the same order.
  const csvBefore = operationRows(ops, s.categories, s.accounts, '2026-12-01', '2026-12-31').map((r) => r.counterparty)
  const csvAfter = operationRows(afterUndo, s.categories, s.accounts, '2026-12-01', '2026-12-31').map((r) => r.counterparty)
  expect(csvAfter).toEqual(csvBefore)
  // „Części”: the operation „Sklep 2” keeps its „Nr operacji”.
  const nr = (list: Transaction[]) => partRowsOf(operationsOfPeriod(list, '2026-12-01', '2026-12-31'), s.categories, s.accounts).find((r) => r.counterparty === 'Sklep 2')!.operation
  expect(nr(afterUndo)).toBe(nr(ops))
})
