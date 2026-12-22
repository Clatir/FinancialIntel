// bug IMR-3: scalenie duplikatu usuwa kopię razem z jej tagami i oczekiwanym zwrotem (`awaitReturn`) – zostająca ich nie przejmuje
import { expect, it } from 'vitest'
import { findDuplicates, mergeDuplicate } from '../../../src/shared/import/duplicates'
import { defaultCategoryId, MBANK_ACCOUNT_ID, SCHEMA_VERSION, transactionSchema, type Transaction } from '../../../src/shared/schema'

const NOW = '2026-10-17T12:00:00.000Z'
const LATER = '2026-10-17T13:00:00.000Z'
let seq = 0
const id = () => `01K5C00000000000000000${String(++seq).padStart(4, '0')}`
const NET = defaultCategoryId(1, 1)

const tx = (over: Partial<Transaction>): Transaction =>
  transactionSchema.parse({ schemaVersion: SCHEMA_VERSION, id: id(), createdAt: NOW, updatedAt: NOW, date: '2026-10-10', accountId: MBANK_ACCOUNT_ID, amount: -40000, ...over })
const bank = (key: string, counterparty: string) => ({ format: 'mbank' as const, key, description: counterparty, counterparty, operation: 'ZAKUP PRZY UŻYCIU KARTY W KRAJU', category: '', pending: false, importedAt: NOW })

it.fails('IMR-3: zostająca operacja przejmuje z usuwanej kopii tagi i oczekiwany zwrot', () => {
  // The same row imported on two computers (same-row). Computer A: the category, a return awaited and a tax-relief tag;
  // computer B: the category and a note – more of the user's data by `userContent`, so B stays and A goes.
  const row = bank('mbank:net:0', 'SKLEP INTERNETOWY')
  const awaitReturn = { amount: 20000, until: '2027-01-10', closedAt: null }
  const a = tx({ categoryId: NET, awaitReturn, tags: ['ulga-internet'], bank: row, updatedAt: LATER })
  const b = tx({ categoryId: NET, note: 'router', bank: row })
  const [g] = findDuplicates([a, b], [])
  // The same decision – no conflict, ticked by default.
  expect(g).toMatchObject({ kind: 'same-row', keep: b.id, remove: [a.id], conflict: false })

  const merged = mergeDuplicate(b, [a], 'same-row', NOW)
  expect(merged.note).toBe('router')
  expect(merged.awaitReturn).toEqual(awaitReturn)
  expect(merged.tags).toEqual(['ulga-internet'])
})
