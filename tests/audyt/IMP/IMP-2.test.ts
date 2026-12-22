// bug IMP-2: audyt reguł (i „Zastosuj do historii”) stosuje zarchiwizowaną kategorię reguły, której import już nie nadaje (N86)
import { expect, it } from 'vitest'
import { categoryIndex } from '../../../src/shared/calc/operations'
import { createDefaultSettings } from '../../../src/shared/defaults'
import { auditRules } from '../../../src/shared/import/audit'
import { classifyRow, ruleTargetOf } from '../../../src/shared/import/classify'
import type { MbankRow } from '../../../src/shared/import/mbank'
import { defaultCategoryId, importRuleSchema, MBANK_ACCOUNT_ID, SCHEMA_VERSION, transactionSchema, type ImportRule, type Transaction } from '../../../src/shared/schema'

const AT = '2026-01-01T00:00:00.000Z'
let seq = 0
const nextId = () => `01K4V00000000000000000${String(++seq).padStart(4, '0')}`

// „Jedzenie” (the rule's category, archived since) and „Spożywcze” (where the user moved the purchases by hand).
const OLD = defaultCategoryId(1, 3)
const NEW = defaultCategoryId(1, 1)
const base = createDefaultSettings(AT).settings
const categories = categoryIndex(base.categories.map((c) => (c.id === OLD ? { ...c, archived: true } : c)))

const SHOP = 'ZABKA Z1234 WARSZAWA'
const { target } = ruleTargetOf({ counterparty: SHOP, title: '' })
const rule: ImportRule = importRuleSchema.parse({ id: nextId(), match: target.key, mode: 'exact', direction: 'out', label: 'Żabka', kind: 'expense', categoryId: OLD, learned: true, hits: 3, updatedAt: AT })

const bankRow = (date: string, amount: number): MbankRow => ({ line: 1, date, description: SHOP, operation: 'ZAKUP PRZY UŻYCIU KARTY', counterparty: SHOP, title: '', accountNo: '', category: '', amount, pending: false, balanceAfter: null })

const tx = (date: string, amount: number): Transaction =>
  transactionSchema.parse({
    schemaVersion: SCHEMA_VERSION,
    id: nextId(),
    createdAt: AT,
    updatedAt: AT,
    date,
    accountId: MBANK_ACCOUNT_ID,
    amount,
    kind: 'expense',
    categoryId: NEW,
    counterparty: 'Żabka',
    bank: { key: `k-${date}-${amount}`, description: SHOP, counterparty: SHOP, operation: 'ZAKUP PRZY UŻYCIU KARTY', importedAt: AT }
  })

it.fails('IMP-2: audyt nie proponuje przeniesienia operacji do kategorii zarchiwizowanej, której import już nie nadaje', () => {
  // The import (N86, T232): the rule's archived category is not given – the user is asked for a new one.
  const imported = classifyRow(bankRow('2026-12-10', -1250), { rules: [rule], ownNames: [], categories, accountId: MBANK_ACCOUNT_ID })
  expect(imported.decision.ruleId).toBe(rule.id)
  expect(imported.decision.categoryId).toBeNull()

  // The purchases the user moved to „Spożywcze” after archiving „Jedzenie”: the same rule in the audit.
  const ops = [tx('2026-12-01', -1250), tx('2026-12-05', -890)]
  const audit = auditRules([rule], ops, {})
  expect(audit.hits.get(rule.id)).toHaveLength(2)
  // Correct: nothing „niespójne” and nothing for „Zastosuj do historii” to write into the archived category.
  const toArchived = (audit.differ.get(rule.id) ?? []).filter((d) => d.after.categoryId === OLD)
  expect(toArchived).toEqual([])
})
