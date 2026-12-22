import { describe, expect, it } from 'vitest'
import { computeFleet, layersSum, type FleetInput, type FleetState } from '@shared/calc/fleet'
import { ratesOf } from '@shared/calc/plan'
import { createDefaultSettings } from '@shared/defaults'
import { balanceSchema, goalSchema, MBANK_ACCOUNT_ID, monthPlanSchema, SCHEMA_VERSION, transactionSchema, type Settings, type Transaction } from '@shared/schema'

/**
 * The goals' installments from the salary (F15, D87) want the shields and the hull full at the month's turn – before the
 * salary, which the shields pay on the 1st (D13). The machine acceptance of 22.12.2026 saw 0 zł of installments every
 * month in the persona `rok` (shields 3 salaries, its emergency fund below 6 months of costs) and asked whether a buffer
 * of exactly its target could ever be full on the 1st, the salary leaving it that day: it can – the check comes first.
 */

const zl = (v: number) => Math.round(v * 100)
const AT = '2026-01-01T00:00:00.000Z'
let seq = 0
const nextId = () => `01K7G100000000000000000${String(++seq).padStart(3, '0')}`
const base = () => ({ schemaVersion: SCHEMA_VERSION, id: nextId(), createdAt: AT, updatedAt: AT })
const tx = (date: string, amount: number, over: Partial<Transaction> = {}): Transaction => transactionSchema.parse({ ...base(), date, accountId: MBANK_ACCOUNT_ID, amount, ...over })
const plan = (month: string, salary: number) => monthPlanSchema.parse({ ...base(), month, salary, envelopes: {} })
const opening = (date: string, amount: number) => balanceSchema.parse({ ...base(), date, accountId: MBANK_ACCOUNT_ID, kind: 'opening', amount })

function settingsWith(shields: number, hull: number): Settings {
  const s = createDefaultSettings(AT).settings
  // Targets: shields 3 × 3 000 = 9 000 zł, hull 6 × 2 000 = 12 000 zł.
  return { ...s, budget: { ...s.budget, start: '2026-09-01', initial: { shields, hull, goals: {} } }, layers: { ...s.layers, assumedCosts: zl(2000) } }
}

const goal = () => goalSchema.parse({ ...base(), name: 'Wakacje', target: zl(6000), priority: 1, deadline: '2027-02', rates: [{ from: '2026-09', until: null }] })

function fleet(input: Partial<FleetInput> & { now: string; settings: Settings }): FleetState {
  const state = computeFleet({ transactions: [], ...input })
  expect(layersSum(state)).toBe(state.total)
  return state
}

describe('raty celów: bufor i fundusz pełne przed pensją (odbiór maszynowy 22.12.2026)', () => {
  it('bufor równo z celem 1. dnia – pensja z bufora go uszczupla, a rata i tak wchodzi (warunek przed pensją)', () => {
    const g = goal()
    const settings = settingsWith(zl(9000), zl(12000))
    const s = fleet({ settings, balances: [opening('2026-09-01', zl(21000))], months: [plan('2026-09', zl(3000))], goals: [g], now: '2026-09-15T12:00:00+02:00' })
    expect(ratesOf(s.log, '2026-09')).toEqual(new Map([[g.id, zl(1000)]]))
    // The salary came out of the shields that day: 9 000 → 6 000, below the target after the turn.
    expect(s.shields.amount).toBe(zl(6000))
  })

  it('kolejny miesiąc: wpływ dopełnia bufor do celu, 1. dnia znowu rata, choć pensja go uszczupla', () => {
    const g = goal()
    const settings = settingsWith(zl(9000), zl(12000))
    // September: the salary leaves the shields at 6 000; an income on the 20th fills them back to 9 000 first (D13).
    const s = fleet({
      settings,
      balances: [opening('2026-09-01', zl(21000))],
      months: [plan('2026-09', zl(3000))],
      goals: [g],
      transactions: [tx('2026-09-20', zl(3000), { kind: 'income' })],
      now: '2026-10-02T12:00:00+02:00'
    })
    expect(ratesOf(s.log, '2026-10').get(g.id)).toBe(zl(1000))
  })

  it('fundusz awaryjny o grosz poniżej celu – bez raty (kolejność D13: bufor i fundusz najpierw)', () => {
    const g = goal()
    const settings = settingsWith(zl(9000), zl(12000) - 1)
    const s = fleet({ settings, balances: [opening('2026-09-01', zl(21000) - 1)], months: [plan('2026-09', zl(3000))], goals: [g], now: '2026-09-15T12:00:00+02:00' })
    expect(ratesOf(s.log, '2026-09').size).toBe(0)
    expect(s.goals[0]!.amount).toBe(0)
  })
})
