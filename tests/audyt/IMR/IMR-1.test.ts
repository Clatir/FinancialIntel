// bug IMR-1: scalenie duplikatu (wpis bez decyzji + kopia z decyzją „prezent domownika”) gubi `gift` – zakup staje się długiem domownika
import { expect, it } from 'vitest'
import { partsOf } from '../../../src/shared/calc/operations'
import { findDuplicates, mergeDuplicate } from '../../../src/shared/import/duplicates'
import { defaultCategoryId, MBANK_ACCOUNT_ID, SCHEMA_VERSION, transactionSchema, type Transaction } from '../../../src/shared/schema'

const NOW = '2026-10-17T12:00:00.000Z'
let seq = 0
const id = () => `01K5A00000000000000000${String(++seq).padStart(4, '0')}`
const FUN = defaultCategoryId(1, 1)
const ANNA = id()

const tx = (over: Partial<Transaction>): Transaction =>
  transactionSchema.parse({ schemaVersion: SCHEMA_VERSION, id: id(), createdAt: NOW, updatedAt: NOW, date: '2026-10-10', accountId: MBANK_ACCOUNT_ID, amount: -4000, ...over })
const bank = (key: string, counterparty: string) => ({ format: 'mbank' as const, key, description: counterparty, counterparty, operation: 'ZAKUP PRZY UŻYCIU KARTY W KRAJU', category: '', pending: false, importedAt: NOW })

it.fails('IMR-1: scalona operacja zachowuje decyzję kopii w całości – także „prezent” domownika (gift)', () => {
  // A quick entry without a category (no decision) and the bank's copy decided: Anna's purchase as her gift (D83).
  const quick = tx({ counterparty: 'Kino' })
  const copy = tx({ counterparty: 'KINO', bank: bank('mbank:kino:0', 'KINO'), categoryId: FUN, refundable: true, memberId: ANNA, gift: true })

  // The panel's group: a sure pair, no conflict – ticked by default.
  const groups = findDuplicates([quick, copy], [])
  expect(groups).toHaveLength(1)
  expect(groups[0]).toMatchObject({ kind: 'manual', keep: quick.id, remove: [copy.id], conflict: false })
  expect(groups[0]!.ask).toBeFalsy()

  const merged = mergeDuplicate(quick, [copy], 'manual', NOW)
  // The copy's decision taken: Anna finances it…
  expect(merged).toMatchObject({ categoryId: FUN, refundable: true, memberId: ANNA })
  // …as her gift – nobody owes it.
  expect(merged.gift).toBe(true)
  expect(partsOf(merged).every((p) => p.gift)).toBe(true)
})
