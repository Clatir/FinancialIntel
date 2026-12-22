// bug EKS-2: linia reszty w „Częściach” ma innego właściciela („Finansuje”) niż liczy silnik (`incomeShares` / `partsOf`)
import { expect, it } from 'vitest'
import { operationRows, partRowsOf } from '../../../src/shared/export/budget'
import { incomeShares } from '../../../src/shared/calc/household'
import { partsOf } from '../../../src/shared/calc/operations'
import { createDefaultSettings } from '../../../src/shared/defaults'
import { defaultCategoryId, MBANK_ACCOUNT_ID, SCHEMA_VERSION, transactionSchema, type Transaction } from '../../../src/shared/schema'

const zl = (v: number) => Math.round(v * 100)
const AT = '2026-01-01T00:00:00.000Z'
let seq = 0
const nextId = () => `01K6F00000000000000000${String(++seq).padStart(4, '0')}`
const FOOD = defaultCategoryId(1)
const tx = (date: string, amount: number, over: Partial<Transaction> = {}): Transaction =>
  transactionSchema.parse({ schemaVersion: SCHEMA_VERSION, id: nextId(), createdAt: AT, updatedAt: AT, date, accountId: MBANK_ACCOUNT_ID, amount, categoryId: FOOD, ...over })
const line = (amount: number, over: Record<string, unknown> = {}) => ({ id: nextId(), amount, categoryId: null, refundable: false, memberId: null, advance: false, note: '', ...over })
const s = createDefaultSettings(AT).settings
const ANIA = '01K6FMEMBER000000000000001'
const BARTEK = '01K6FMEMBER000000000000002'
const members = [...s.household.members, { id: ANIA, name: 'Ania' }, { id: BARTEK, name: 'Bartek' }]

it.fails('EKS-2: wpłata Ani za siebie i za Bartka (D102) – reszta kwoty to pieniądze Ani („od: Ania”), jak w `incomeShares` i w wierszu „Operacje”', () => {
  // Ania sends 300 zł: Bartek's line 100 zł, the rest (200 zł) is the sender's – her surplus (writeSurplus: „the sender's
  // surplus – the rest of the amount”).
  const income = tx('2026-12-10', zl(300), { kind: 'income', categoryId: null, memberId: ANIA, splits: [line(zl(100), { memberId: BARTEK })] })
  // The engine: the rest is Ania's.
  expect(incomeShares(income).map((x) => [x.memberId, x.amount])).toEqual([
    [BARTEK, zl(100)],
    [ANIA, zl(200)]
  ])
  // „Operacje” of the same export names both.
  expect(operationRows([income], s.categories, s.accounts, '2026-12-01', '2026-12-31', members)[0]!.financed).toBe('od: Bartek, Ania')
  const rows = partRowsOf([income], s.categories, s.accounts, members)
  expect(rows.map((r) => [r.part, r.amount, r.financed])).toEqual([
    ['1 z 2', zl(100), 'od: Bartek'],
    ['2 z 2', zl(200), 'od: Ania']
  ])
})

it.fails('EKS-2: wydatek finansowany przez Anię z linią nieobejmującą kwoty – reszta (jak w `partsOf`) finansowana przez Anię', () => {
  // A file edited by hand: 100 zł financed by Ania, one line of 60 zł – the rest 40 zł is the operation's own part.
  const expense = tx('2026-12-11', -zl(100), { refundable: true, memberId: ANIA, splits: [line(-zl(60), { categoryId: FOOD })] })
  const rest = partsOf(expense)[1]!
  expect([rest.amount, rest.refundable, rest.memberId]).toEqual([-zl(40), true, ANIA])
  expect(operationRows([expense], s.categories, s.accounts, '2026-12-01', '2026-12-31', members)[0]!.financed).toBe('ja, Ania')
  const rows = partRowsOf([expense], s.categories, s.accounts, members)
  expect(rows.map((r) => [r.part, r.amount, r.financed])).toEqual([
    ['1 z 2', -zl(60), ''],
    ['2 z 2', -zl(40), 'Ania']
  ])
})
