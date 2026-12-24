import { describe, expect, it } from 'vitest'
import { computeFleet } from '@shared/calc/fleet'
import { lootAgain, lootAgainText, lootNoteText, type LootAgainInput, type LootNames } from '@shared/calc/lootAgain'
import { lootDecision } from '@shared/calc/plan'
import { createDefaultSettings } from '@shared/defaults'
import { balanceSchema, defaultCategoryId, goalSchema, MBANK_ACCOUNT_ID, monthPlanSchema, SCHEMA_VERSION, transactionSchema, type MonthPlan } from '@shared/schema'
import { formatPln } from '@shared/format'

const zl = (v: number) => Math.round(v * 100)
const BIKE = '01KGQAAA000000000000000001'
const TRIP = '01KGQAAA000000000000000002'
const AUTO = defaultCategoryId(3)
type Loot = NonNullable<MonthPlan['loot']>

const decided = (over: Partial<Loot>): Loot => ({ decidedAt: '2026-12-02T10:00:00.000Z', shields: 0, nextMonth: 0, goals: {}, envelopes: {}, ...over })
const goal = (id: string, over: Partial<LootAgainInput['goals'][number]> = {}) => ({ id, amount: 0, target: zl(100_000), priority: 1, takes: true, ...over })
const input = (last: Partial<Loot> | null, over: Partial<LootAgainInput> = {}): LootAgainInput => ({
  month: '2026-12',
  loot: zl(2430.29),
  plans: last ? [{ month: '2026-11', loot: decided(last) }] : [],
  shields: { amount: zl(16_800), min: zl(5_600) },
  goals: [goal(BIKE), goal(TRIP, { priority: 2 })],
  envelopes: [],
  ...over
})
const names: LootNames = { goal: (id) => ({ [BIKE]: 'Rower', [TRIP]: 'Wakacje' })[id] ?? null, envelope: () => 'Auto' }
const text = (o: LootAgainInput) => lootAgainText(lootAgain(o)!, names)
const total = (o: LootAgainInput) => {
  const a = lootAgain(o)!
  const d = lootDecision(o.loot, a.choice, '2027-01-02T10:00:00.000Z')
  expect(d.shields, 'the shields said = the shields saved').toBe(a.shields)
  return d.shields + d.nextMonth + Object.values(d.goals).reduce((x, y) => x + y, 0) + Object.values(d.envelopes).reduce((x, y) => x + y, 0)
}

describe('„Jak ostatnio” – the shares of the last decision (A1)', () => {
  it('połowa na Rower, reszta do bufora: 1 215,14 zł i 1 215,15 zł – no grosz lost', () => {
    const o = input({ goals: { [BIKE]: zl(900) }, shields: zl(900) })
    const a = lootAgain(o)!
    expect(a.choice).toEqual({ nextMonth: 0, goals: { [BIKE]: zl(1215.14) }, envelopes: {} })
    expect(a.shields).toBe(zl(1215.15))
    expect(a.notes).toEqual([])
    expect(text(o)).toBe('połowa na Rower, reszta do bufora')
    expect(total(o)).toBe(o.loot)
  })

  it('a half stays a half however many months it is repeated (the rounding never adds up)', () => {
    let plans: LootAgainInput['plans'] = [{ month: '2026-01', loot: decided({ goals: { [BIKE]: zl(450.02) }, shields: zl(450.03) }) }]
    for (let i = 2; i <= 12; i++) {
      const month = `2026-${String(i).padStart(2, '0')}`
      const o = input(null, { month, plans, loot: zl(1000) + i * 37 + 1 })
      expect(text(o), month).toBe('połowa na Rower, reszta do bufora')
      const a = lootAgain(o)!
      plans = [...plans, { month, loot: lootDecision(o.loot, a.choice, '2027-01-02T10:00:00.000Z') }]
    }
  })

  it('no decision before, or none that split anything: null; the same and later months do not count', () => {
    expect(lootAgain(input(null))).toBeNull()
    expect(lootAgain(input({}))).toBeNull()
    const later = decided({ goals: { [BIKE]: zl(10) } })
    expect(lootAgain(input(null, { plans: [{ month: '2026-12', loot: later }, { month: '2027-01', loot: later }, { month: '2026-10', loot: null }] }))).toBeNull()
    expect(lootAgain(input({ goals: { [BIKE]: zl(10) } }, { loot: 0 }))).toBeNull()
  })

  it('the latest decision counts, one of a month without a split passed over', () => {
    const o = input(null, {
      plans: [
        { month: '2026-11', loot: decided({}) },
        { month: '2026-09', loot: decided({ goals: { [TRIP]: zl(300) }, shields: zl(100) }) },
        { month: '2026-10', loot: decided({ nextMonth: zl(300), shields: zl(600) }) }
      ]
    })
    expect(lootAgain(o)!.month).toBe('2026-10')
    expect(text(o)).toBe('jedna trzecia na następny miesiąc, reszta do bufora')
  })

  it('a full goal, an archived one, one gone: their part to the shields, said', () => {
    const last = { goals: { [BIKE]: zl(500) }, shields: zl(500) }
    for (const [goals, why, said] of [
      [[goal(BIKE, { amount: zl(2500), target: zl(2500) })], 'goal-full', 'Cel Rower jest pełny – jego część trafi do bufora.'],
      [[goal(BIKE, { takes: false })], 'goal-gone', 'Cel Rower nie przyjmuje teraz pieniędzy – jego część trafi do bufora.'],
      [[], 'goal-gone', 'Celu z ostatniego podziału już nie ma – jego część trafi do bufora.']
    ] as const) {
      const o = input(last, { goals })
      const a = lootAgain(o)!
      expect(a.choice.goals).toEqual({})
      expect(a.shields).toBe(o.loot)
      expect(a.notes.map((n) => n.why)).toEqual([why])
      expect(lootNoteText(a.notes[0]!, goals.length ? names : { ...names, goal: () => null }, (v) => `${formatPln(v, false)} zł`)).toBe(said)
      expect(text(o)).toBe('całość do bufora')
      expect(total(o)).toBe(o.loot)
    }
  })

  it('a goal lacking less than its part takes only that; the other goal keeps its share', () => {
    const o = input({ goals: { [BIKE]: zl(500), [TRIP]: zl(250) }, shields: zl(250) }, { goals: [goal(BIKE, { amount: zl(2200), target: zl(2500) }), goal(TRIP, { priority: 2 })] })
    const a = lootAgain(o)!
    expect(a.choice.goals).toEqual({ [BIKE]: zl(300), [TRIP]: zl(607.57) })
    expect(a.shields).toBe(o.loot - zl(907.57))
    expect(text(o)).toBe('Rower do pełna, jedna czwarta na Wakacje, reszta do bufora')
    expect(lootNoteText(a.notes[0]!, names, (v) => `${formatPln(v, false)} zł`)).toBe('Celowi Rower brakuje tylko 300,00 zł – reszta jego części trafi do bufora.')
    expect(total(o)).toBe(o.loot)
  })

  it('an ICTTJ goal without a price takes its share (N46)', () => {
    const o = input({ goals: { [BIKE]: zl(500) }, shields: zl(500) }, { goals: [goal(BIKE, { amount: zl(5000), target: 0 })] })
    expect(lootAgain(o)!.choice.goals).toEqual({ [BIKE]: zl(1215.14) })
  })

  it('the shields under their minimum: the whole to them, with the reason', () => {
    const o = input({ goals: { [BIKE]: zl(500) }, shields: zl(500) }, { shields: { amount: zl(5599.99), min: zl(5600) } })
    const a = lootAgain(o)!
    expect(a.parts).toEqual([])
    expect(a.shields).toBe(o.loot)
    expect(lootNoteText(a.notes[0]!, names, (v) => `${formatPln(v, false)} zł`)).toBe('Bufor jest poniżej minimum 5600,00 zł – całość trafi do bufora.')
    // At the minimum, or without one (no salary): the shares as they were.
    expect(lootAgain(input({ goals: { [BIKE]: zl(500) }, shields: zl(500) }, { shields: { amount: zl(5600), min: zl(5600) } }))!.parts).toHaveLength(1)
    expect(lootAgain(input({ goals: { [BIKE]: zl(500) }, shields: zl(500) }, { shields: { amount: -1, min: null } }))!.parts).toHaveLength(1)
  })

  it('an envelope takes at most what it has left; without a reserve its part goes to the shields', () => {
    const last = { envelopes: { [AUTO]: zl(100) }, shields: zl(300) }
    const short = input(last, { envelopes: [{ categoryId: AUTO, gap: zl(40) }] })
    expect(lootAgain(short)!.choice.envelopes).toEqual({ [AUTO]: zl(40) })
    expect(text(short)).toBe('cały zapas koperty Auto, reszta do bufora')
    expect(lootAgain(short)!.notes).toEqual([{ why: 'envelope-short', id: AUTO, left: zl(40) }])
    expect(total(short)).toBe(short.loot)
    expect(text(input(last, { envelopes: [{ categoryId: AUTO, gap: zl(5000) }] }))).toBe('jedna czwarta zostaje w kopercie Auto, reszta do bufora')
    for (const envelopes of [[], [{ categoryId: AUTO, gap: -zl(20) }]]) {
      const o = input(last, { envelopes })
      expect(lootAgain(o)!.notes).toEqual([{ why: 'envelope-empty', id: AUTO }])
      expect(lootAgain(o)!.shields).toBe(o.loot)
    }
  })

  it('the shields given nothing last time get nothing now – the grosze of the rounding go to the last part', () => {
    const third = input({ goals: { [BIKE]: zl(100), [TRIP]: zl(100) }, nextMonth: zl(100) }, { loot: zl(100) })
    const a = lootAgain(third)!
    expect(a.choice).toEqual({ goals: { [BIKE]: 3333, [TRIP]: 3333 }, envelopes: {}, nextMonth: 3334 })
    expect(a.shields).toBe(0)
    expect(text(third)).toBe('jedna trzecia na Rower, jedna trzecia na Wakacje, jedna trzecia na następny miesiąc')
    expect(text(input({ nextMonth: zl(400) }))).toBe('całość na następny miesiąc')
  })

  it('odd shares are said in per cent; the whole of any loot is always split', () => {
    expect(text(input({ goals: { [BIKE]: zl(410) }, shields: zl(590) }))).toBe('41% na Rower, reszta do bufora')
    expect(text(input({ goals: { [BIKE]: zl(1000) }, shields: zl(1430.29) }))).toBe('ok. 41% na Rower, reszta do bufora')
    expect(text(input({ goals: { [BIKE]: zl(1) }, shields: zl(2430.29) }))).toBe('mniej niż 1% na Rower, reszta do bufora')
    for (const loot of [1, 2, 3, 99, 1001, 243_029, 99_999_999_999]) {
      const o = input({ goals: { [BIKE]: 33_333, [TRIP]: 12_345 }, nextMonth: 7_777, shields: 54_321 }, { loot, goals: [goal(BIKE, { target: 10 ** 13 }), goal(TRIP, { target: 10 ** 13 })] })
      expect(total(o), String(loot)).toBe(loot)
    }
  })

  it('a decision before the last loot was all to the shields: no part, no note (the same as „Do bufora”)', () => {
    const a = lootAgain(input({ shields: zl(900) }))!
    expect(a.parts).toEqual([])
    expect(a.notes).toEqual([])
  })
})

describe('„w buforze będzie …” – the shields after the decision as the engine makes them', () => {
  it('the whole loot to the shields, and half to the goal', () => {
    const AT = '2026-10-01T00:00:00.000Z'
    let seq = 0
    const base = () => ({ schemaVersion: SCHEMA_VERSION, id: `01K1000000000000000000${String(++seq).padStart(4, '0')}`, createdAt: AT, updatedAt: AT })
    const d = createDefaultSettings(AT).settings
    const fleetOf = (loot: MonthPlan['loot']) =>
      computeFleet({
        now: new Date('2026-12-03T10:00:00Z'),
        settings: { ...d, budget: { ...d.budget, start: '2026-11-01' } },
        balances: [balanceSchema.parse({ ...base(), date: '2026-11-01', accountId: MBANK_ACCOUNT_ID, kind: 'opening', amount: zl(20_000) })],
        transactions: [transactionSchema.parse({ ...base(), date: '2026-11-10', accountId: MBANK_ACCOUNT_ID, amount: -zl(1000), categoryId: defaultCategoryId(1, 1) })],
        containers: [],
        goals: [goalSchema.parse({ ...base(), id: BIKE, name: 'Rower', target: zl(9000), priority: 1, source: 'own', activeFrom: AT })],
        months: [monthPlanSchema.parse({ ...base(), month: '2026-11', salary: zl(3000), envelopes: { [defaultCategoryId(1)]: zl(1500) }, loot })]
      })
    const before = fleetOf(null)
    expect(before.loot).toEqual({ month: '2026-11', amount: zl(2000) })
    const all = fleetOf(lootDecision(before.loot.amount, { nextMonth: 0, goals: {} }, '2026-12-03T09:00:00.000Z'))
    expect(all.shields.amount).toBe(before.shields.amount + zl(2000))
    const half = lootAgain({ month: '2026-11', loot: before.loot.amount, plans: [{ month: '2026-10', loot: decided({ goals: { [BIKE]: 1500 }, shields: 1500 }) }], shields: before.shields, goals: before.goals, envelopes: [] })!
    const split = fleetOf(lootDecision(before.loot.amount, half.choice, '2026-12-03T09:00:00.000Z'))
    expect(split.shields.amount).toBe(before.shields.amount + half.shields)
    expect(split.goals.find((g) => g.id === BIKE)!.amount).toBe(before.goals.find((g) => g.id === BIKE)!.amount + zl(1000))
  })
})
