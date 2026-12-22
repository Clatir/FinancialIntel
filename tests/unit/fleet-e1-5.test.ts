/**
 * E1-5 (review after 1.24.0): one bill with two lines of the same periodic fee – the engine's log kept only the last
 * line's move of the tank (the later line overwrote the earlier), so the log's sum of a tank's moves was not its state.
 * The moves of one operation are summed by tank, as a goal's are (`addGoal`).
 */
import { describe, expect, it } from 'vitest'
import { computeFleet, layersSum } from '@shared/calc/fleet'
import { createDefaultSettings } from '@shared/defaults'
import { balanceSchema, containerSchema, defaultCategoryId, MBANK_ACCOUNT_ID, monthPlanSchema, SCHEMA_VERSION, transactionSchema, type Settings, type Transaction } from '@shared/schema'

const zl = (v: number) => Math.round(v * 100)
const AT = '2026-01-01T00:00:00.000Z'
let seq = 0
const nextId = () => `01K9E15000000000000000${String(++seq).padStart(4, '0')}`
const base = () => ({ schemaVersion: SCHEMA_VERSION, id: nextId(), createdAt: AT, updatedAt: AT })
const FOOD = defaultCategoryId(1)

describe('E1-5: log silnika – dwie linie tej samej opłaty okresowej w jednej operacji', () => {
  // OC 1 200 zł a year due on 15.10; 1 100 zł in its tank at the start (01.09), the installments fill the rest.
  const oc = containerSchema.parse({ ...base(), name: 'OC', amount: zl(1200), cycleMonths: 12, dueMonth: '2026-10', dueDay: 15 })
  const s0 = createDefaultSettings(AT).settings
  const settings: Settings = { ...s0, budget: { ...s0.budget, start: '2026-09-01', initial: { shields: 0, hull: 0, goals: {}, tanks: { [oc.id]: zl(1100) } } } }
  const run = (bill: Transaction) => {
    const f = computeFleet({
      now: '2026-10-20T10:00:00.000Z',
      settings,
      transactions: [bill],
      balances: [balanceSchema.parse({ ...base(), date: '2026-09-01', accountId: MBANK_ACCOUNT_ID, kind: 'opening', amount: zl(20000) })],
      months: [monthPlanSchema.parse({ ...base(), month: '2026-09', salary: zl(4000), envelopes: {} })],
      containers: [oc]
    })
    expect(layersSum(f)).toBe(f.total)
    const tank = f.tanks.find((t) => t.containerId === oc.id)?.amount
    const logged = f.log.reduce((a, e) => a + (e.moves.tanks?.[oc.id] ?? 0), 0)
    return { tank, logged, bill: f.log.find((e) => e.txId === bill.id)?.moves.tanks?.[oc.id] }
  }
  const line = (amount: number) => ({ id: nextId(), amount, categoryId: FOOD, containerId: oc.id })

  it('rachunek 1 200 zł w liniach 700 i 500 zł: log mówi −1 200 zł, suma logu = stan zbiornika (0)', () => {
    const bill = transactionSchema.parse({ ...base(), date: '2026-10-10', accountId: MBANK_ACCOUNT_ID, amount: -zl(1200), kind: 'expense', categoryId: FOOD, splits: [line(-zl(700)), line(-zl(500))] })
    // Before the fix: the bill's move −500 zł, the log's sum 700 zł against an empty tank.
    expect(run(bill)).toEqual({ tank: 0, logged: 0, bill: -zl(1200) })
  })

  it('linia wydatku i linia zwrotu tej samej opłaty: ruch netto −600 zł, suma logu = stan zbiornika', () => {
    const bill = transactionSchema.parse({ ...base(), date: '2026-10-10', accountId: MBANK_ACCOUNT_ID, amount: -zl(600), kind: 'expense', categoryId: FOOD, splits: [line(-zl(700)), line(zl(100))] })
    // Before the fix: the refund line's +100 zł overwrote the −700 zł.
    expect(run(bill)).toEqual({ tank: zl(600), logged: zl(600), bill: -zl(600) })
  })
})
