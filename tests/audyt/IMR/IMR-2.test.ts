// bug IMR-2: `conflicting` nie widzi innego celu wpłaty domownika ani prezentu w kopii – grupa duplikatów zaznaczona, decyzja kopii przepada
import { expect, it } from 'vitest'
import { findDuplicates, mergeDuplicate } from '../../../src/shared/import/duplicates'
import { defaultCategoryId, MBANK_ACCOUNT_ID, SCHEMA_VERSION, transactionSchema, type Transaction } from '../../../src/shared/schema'

const NOW = '2026-10-17T12:00:00.000Z'
const LATER = '2026-10-17T13:00:00.000Z'
let seq = 0
const id = () => `01K5B00000000000000000${String(++seq).padStart(4, '0')}`
const FUN = defaultCategoryId(1, 1)
const ANNA = id()

const tx = (over: Partial<Transaction>): Transaction =>
  transactionSchema.parse({ schemaVersion: SCHEMA_VERSION, id: id(), createdAt: NOW, updatedAt: NOW, date: '2026-10-10', accountId: MBANK_ACCOUNT_ID, amount: -4000, ...over })
const bank = (key: string, counterparty: string, operation: string) => ({ format: 'mbank' as const, key, description: counterparty, counterparty, operation, category: '', pending: false, importedAt: NOW })

it.fails('IMR-2: kopia z innym celem wpłaty domownika (inflowKind) albo innym „prezentem” to konflikt – grupa niezaznaczona', () => {
  // The same row imported on two computers before the folder synced (same-row). Computer 1: Anna's own income; computer 2:
  // a repayment (no `inflowKind` = 'repay') with a note – it has more of the user's data, so it stays.
  const row = bank('mbank:anna:0', 'ANNA X', 'PRZELEW PRZYCHODZĄCY')
  const income = tx({ kind: 'income', amount: 50000, memberId: ANNA, inflowKind: 'income', bank: row, updatedAt: LATER })
  const repay = tx({ kind: 'income', amount: 50000, memberId: ANNA, note: 'od Ani', bank: row })
  const [g1] = findDuplicates([income, repay], [])
  expect(g1).toMatchObject({ kind: 'same-row', keep: repay.id, remove: [income.id] })
  // The kept one says a repayment, the copy Anna's income: another decision of her money.
  expect(mergeDuplicate(repay, [income], 'same-row', NOW).inflowKind).toBeUndefined()
  expect(g1!.conflict).toBe(true)

  // The same with a purchase Anna finances: her gift on one computer, to be paid back on the other.
  const card = bank('mbank:kino:0', 'KINO', 'ZAKUP PRZY UŻYCIU KARTY W KRAJU')
  const gift = tx({ categoryId: FUN, refundable: true, memberId: ANNA, gift: true, bank: card, updatedAt: LATER })
  const owed = tx({ categoryId: FUN, refundable: true, memberId: ANNA, note: 'kino z Anią', bank: card })
  const [g2] = findDuplicates([gift, owed], [])
  expect(g2).toMatchObject({ kind: 'same-row', keep: owed.id, remove: [gift.id] })
  expect(g2!.conflict).toBe(true)
})
