// bug ZWR-3: nazwa tagu w podsumowaniu wypraw i w podpowiedziach zależy od kolejności listy operacji, nie od daty
import { expect, it } from 'vitest'
import { knownTags, tagSummaries } from '../../../src/shared/calc/tags'
import { categoryIndex } from '../../../src/shared/calc/operations'
import { createDefaultSettings } from '../../../src/shared/defaults'
import { defaultCategoryId, MBANK_ACCOUNT_ID, SCHEMA_VERSION, transactionSchema, type Transaction } from '../../../src/shared/schema'

const zl = (v: number) => Math.round(v * 100)
const AT = '2026-01-01T00:00:00.000Z'
let seq = 0
const nextId = () => `01K4V00000000000000000${String(++seq).padStart(4, '0')}`
const FOOD = defaultCategoryId(1)
const tx = (date: string, amount: number, over: Partial<Transaction> = {}): Transaction =>
  transactionSchema.parse({ schemaVersion: SCHEMA_VERSION, id: nextId(), createdAt: AT, updatedAt: AT, date, accountId: MBANK_ACCOUNT_ID, amount, categoryId: FOOD, ...over })
const cats = categoryIndex(createDefaultSettings(AT).settings.categories)

// „Wakacje” 01.07 written first, „wakacje” 02.07 – the same tag (one tagKey).
const first = tx('2026-07-01', -zl(120), { tags: ['Wakacje'] })
const second = tx('2026-07-02', -zl(80), { tags: ['wakacje'] })

it.fails('ZWR-3: karta wyprawy ma tę samą nazwę tagu niezależnie od kolejności listy (pisownia z 01.07)', () => {
  // Computer 1: files read in date order. Computer 2 / after „Cofnij” of the 01.07 operation: it is last on the list.
  const a = tagSummaries([first, second], cats)
  const b = tagSummaries([second, first], cats)
  expect(a).toHaveLength(1)
  expect(b).toHaveLength(1)
  expect(a[0]!.spent).toBe(b[0]!.spent)
  expect(b[0]!.label).toBe(a[0]!.label)
})

it.fails('ZWR-3: podpowiedzi tagów są te same niezależnie od kolejności listy', () => {
  expect(knownTags([second, first])).toEqual(knownTags([first, second]))
})
