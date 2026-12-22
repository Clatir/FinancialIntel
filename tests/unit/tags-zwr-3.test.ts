/**
 * ZWR-3 (correctness review 22.12.2026): a tag's name on an expedition's card and in the suggestions came from the first
 * operation of the input list – the window's list puts a record brought back by „Cofnij” or come from OneDrive at its
 * end, so the same history showed „Wakacje” on one computer and „wakacje” on the other. The first spelling is the one
 * of the earliest operation (the engine's order: date, time, creation, id); the quick entry's last tag of one day and
 * moment – the higher id.
 */
import { expect, it } from 'vitest'
import { knownTags, lastTag, tagSummaries } from '@shared/calc/tags'
import { categoryIndex } from '@shared/calc/operations'
import { createDefaultSettings } from '@shared/defaults'
import { defaultCategoryId, MBANK_ACCOUNT_ID, SCHEMA_VERSION, transactionSchema, type Transaction } from '@shared/schema'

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

it('ZWR-3: karta wyprawy ma tę samą nazwę tagu niezależnie od kolejności listy (pisownia z 01.07)', () => {
  // Computer 1: files read in date order. Computer 2 / after „Cofnij” of the 01.07 operation: it is last on the list.
  const a = tagSummaries([first, second], cats)
  const b = tagSummaries([second, first], cats)
  expect(a).toHaveLength(1)
  expect(b).toHaveLength(1)
  expect(a[0]!.spent).toBe(b[0]!.spent)
  expect(b[0]!.label).toBe(a[0]!.label)
  expect(a[0]!.label).toBe('Wakacje')
  // Of one day: the one written first (its creation), whatever the list – the categories and months in one order too.
  const early = tx('2026-07-03', -zl(30), { tags: ['Wyjazd'], createdAt: '2026-07-03T08:00:00.000Z' })
  const late = tx('2026-07-03', -zl(40), { tags: ['WYJAZD'], categoryId: defaultCategoryId(2), createdAt: '2026-07-03T09:00:00.000Z' })
  const c = tagSummaries([late, early], cats)
  expect(c.map((s) => s.label)).toEqual(['Wyjazd'])
  expect(c).toEqual(tagSummaries([early, late], cats))
  expect([...c[0]!.byCategory.keys()]).toEqual([...tagSummaries([early, late], cats)[0]!.byCategory.keys()])
})

it('ZWR-3: podpowiedzi tagów są te same niezależnie od kolejności listy', () => {
  expect(knownTags([second, first])).toEqual(knownTags([first, second]))
  expect(knownTags([second, first])).toEqual(['Wakacje'])
})

it('ZWR-3: ostatni tag szybkiego wpisu – ten sam dzień i ta sama chwila zmiany: wyższe id, nie kolejność listy', () => {
  const a = tx('2026-07-05', -zl(10), { tags: ['Remont'] })
  const b = tx('2026-07-05', -zl(20), { tags: ['Działka'] })
  expect(lastTag([a, b], '2026-07-06')).toBe('Działka')
  expect(lastTag([b, a], '2026-07-06')).toBe('Działka')
  // A later change still decides first (the tag used last).
  const edited = { ...a, updatedAt: '2026-07-05T12:00:00.000Z' }
  expect(lastTag([b, edited], '2026-07-06')).toBe('Remont')
  expect(lastTag([edited, b], '2026-07-06')).toBe('Remont')
})
