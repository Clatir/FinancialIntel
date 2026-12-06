/**
 * G3 (1.24.3) – E1-6 of the review after 1.24.0 (D112 Q11; T655): „Przyjęte koszty” typed as 0 zł is no assumption – as
 * the field left empty, as the start's wizard counts it. The engine took 0 as the average costs: the hull's target 0 zł
 * (full – „wolne do decyzji” and a top-up of XTB let through by the firewall at 0 zł of hull), the range unknown. One rule:
 * `assumedCostsOf` – the engine's `averageCosts` (the state, the hull's target, the range at each month's end – T27) and
 * the wizard read it. The reviewer's probe `_proba-E1-koszty0` (start 1.09.2026, 5 000 zł, the salary 4 000 zł, 15 000 zł
 * paid out of XTB on 5.09, 2 000 zł topped up on 10.09).
 */
import { describe, expect, it } from 'vitest'
import { assumedCostsOf, averageCosts, computeFleet, layersSum } from '@shared/calc/fleet'
import { startTargets } from '@shared/calc/start'
import { createDefaultSettings } from '@shared/defaults'
import { balanceSchema, defaultCategoryId, MBANK_ACCOUNT_ID, monthPlanSchema, SCHEMA_VERSION, transactionSchema, type Settings, type Transaction } from '@shared/schema'

const zl = (v: number) => Math.round(v * 100)
const AT = '2026-01-01T00:00:00.000Z'
let seq = 0
const nextId = () => `01K9G3E1600000000000000${String(++seq).padStart(3, '0')}`
const base = () => ({ schemaVersion: SCHEMA_VERSION, id: nextId(), createdAt: AT, updatedAt: AT })
const HOME = defaultCategoryId(2)
const s0 = createDefaultSettings(AT).settings

// The same records for every run (the alarms and the log name them).
const xtb = [
  transactionSchema.parse({ ...base(), date: '2026-09-05', accountId: MBANK_ACCOUNT_ID, amount: zl(15000), kind: 'trading' }),
  transactionSchema.parse({ ...base(), date: '2026-09-10', accountId: MBANK_ACCOUNT_ID, amount: -zl(2000), kind: 'trading' })
]
const balances = [balanceSchema.parse({ ...base(), date: '2026-09-01', accountId: MBANK_ACCOUNT_ID, kind: 'opening', amount: zl(5000) })]
const months = [monthPlanSchema.parse({ ...base(), month: '2026-09', salary: zl(4000), envelopes: {} })]
const august = [transactionSchema.parse({ ...base(), date: '2026-08-01', accountId: MBANK_ACCOUNT_ID, amount: -zl(2500), categoryId: HOME })]

function run(assumedCosts: number | null, history: Transaction[] = []) {
  const settings: Settings = { ...s0, budget: { ...s0.budget, start: '2026-09-01' }, layers: { ...s0.layers, assumedCosts } }
  const f = computeFleet({ now: new Date('2026-09-20T10:00:00.000Z'), settings, transactions: [...history, ...xtb], balances, months })
  expect(layersSum(f)).toBe(f.total)
  return f
}

describe('E1-6 (D112 Q11, T655): „Przyjęte koszty” 0 zł = brak założenia', () => {
  it('assumedCostsOf: 0 i puste – brak; kwota dodatnia – ona', () => {
    expect([assumedCostsOf(0), assumedCostsOf(null), assumedCostsOf(undefined), assumedCostsOf(zl(3000))]).toEqual([null, null, null, zl(3000)])
  })

  it('silnik bez historii: 0 zł jak puste pole – cel kadłuba nieznany (dotąd 0 zł), „wolne” 0, czerwony firewall 2 000 zł; jak kreator', () => {
    const zero = run(0)
    const empty = run(null)
    expect(zero.costs).toEqual({ average: null, months: 0, source: null })
    expect(zero.hull).toEqual(empty.hull)
    expect(zero.hull.target).toBeNull()
    expect(zero.hull.target).toBe(startTargets(zl(4000), 0, s0.layers).hull)
    expect(zero.shields).toEqual(empty.shields)
    expect(zero.shields.free).toBe(0)
    expect(zero.range).toBeNull()
    expect(zero.alarms.filter((a) => a.kind === 'firewall')).toMatchObject([{ level: 'red', date: '2026-09-10', amount: zl(2000) }])
    expect(zero.alarms).toEqual(empty.alarms)
    expect(zero.log).toEqual(empty.log)
  })

  it('silnik z 1 pełnym miesiącem historii: 0 zł jak puste – średnia z historii (dotąd 0 zł „przyjęte”); kwota dodatnia – przyjęta', () => {
    expect(run(0, august).costs).toEqual({ average: zl(2500), months: 1, source: 'history' })
    expect(run(0, august).hull).toEqual(run(null, august).hull)
    expect(run(0, august).hull.target).toBe(6 * zl(2500))
    expect(run(zl(3000), august).costs).toEqual({ average: zl(3000), months: 1, source: 'assumed' })
  })

  it('averageCosts (stan, cel kadłuba, zasięg na koniec miesięcy – Osłony i kadłub): 0 jak brak', () => {
    const costs = new Map([['2026-08', zl(2500)]])
    expect(averageCosts([], costs, 0, '2026-09')).toEqual({ average: null, months: 0, source: null })
    expect(averageCosts(['2026-08'], costs, 0, '2026-09')).toEqual(averageCosts(['2026-08'], costs, null, '2026-09'))
    expect(averageCosts(['2026-08'], costs, zl(3000), '2026-09')).toEqual({ average: zl(3000), months: 1, source: 'assumed' })
  })
})
