/**
 * W6 (k12): „Nowy miesiąc” as pure rules – the days it is there, what it approves, two months with the same plan – and its
 * mark in `fi.json` merged with another computer's changes. With the app's stores: `k12-new-month-store.test.ts`.
 */
import { describe, expect, it } from 'vitest'
import type { Delivery } from '@shared/calc/dock'
import type { FleetEvent, FleetState } from '@shared/calc/fleet'
import { newMonthOf, samePlan, type NewMonthInput } from '@shared/calc/newMonth'
import { createDefaultSettings } from '@shared/defaults'
import { diffRecords } from '@shared/merge'
import { decideRemote } from '@shared/remoteChanges'
import { defaultCategoryId, MBANK_ACCOUNT_ID, monthPlanSchema, SCHEMA_VERSION, settingsFileSchema, transactionSchema, type SettingsFile } from '@shared/schema'

const stamp = { schemaVersion: SCHEMA_VERSION, createdAt: '2027-01-02T09:00:00.000Z', updatedAt: '2027-01-02T09:00:00.000Z' }

/** A payout from XTB with its entry in ICTTJ. */
function inflow(over: Partial<Delivery> = {}): Delivery {
  const transaction = transactionSchema.parse({ ...stamp, id: '01K9K12TXPP000000000000001', date: '2027-01-02', accountId: MBANK_ACCOUNT_ID, kind: 'trading', amount: 250_000 })
  const entry = { id: '01K9K12ENTRY00000000000001', kind: 'withdrawal' as const, date: '2027-01-02', amount: 250_000, pool: 'current' as const, note: '', updatedAt: null }
  return {
    key: `ictj:${entry.id}`,
    state: 'pending',
    direction: 'in',
    date: '2027-01-02',
    amount: 250_000,
    entry,
    transaction,
    docking: null,
    wallet: false,
    missingEntry: false,
    mismatch: false,
    near: false,
    poolChanged: false,
    extra: [],
    orphans: [],
    entryGone: false,
    ...over
  } as Delivery
}
const counted = (d: Delivery) => ({ kind: 'payout', txId: d.transaction!.id, moves: { shields: 50_000, hull: 200_000 } }) as unknown as FleetEvent
const world = (o: { today?: string; loot?: number; lootMonth?: string; started?: boolean; log?: FleetEvent[] } & Partial<NewMonthInput> = {}): NewMonthInput => {
  const { today = '2027-01-03', loot = 0, lootMonth = '2026-12', started = true, log = [], ...rest } = o
  return { fleet: { today, started, log, loot: { month: lootMonth, amount: loot } as unknown as FleetState['loot'] }, deliveries: [], ...rest }
}

describe('newMonthOf: kiedy karta jest', () => {
  it('od 1. do 7. dnia miesiąca, także na przełomie roku; poza nimi nie', () => {
    for (const today of ['2027-01-01', '2027-01-07']) expect(newMonthOf(world({ today, loot: 100 }))).toMatchObject({ month: '2027-01', prev: '2026-12', loot: 100, keys: ['loot:2026-12'] })
    for (const today of ['2027-01-08', '2027-01-31']) expect(newMonthOf(world({ today, loot: 100 }))).toBeNull()
  })

  it('nie ma jej przed startem budżetu, po zatwierdzeniu tego miesiąca i schowanej dziś; zatwierdzony grudzień i schowanie wczoraj nie przeszkadzają', () => {
    expect(newMonthOf(world({ loot: 100, started: false }))).toBeNull()
    expect(newMonthOf(world({ loot: 100, approved: '2027-01' }))).toBeNull()
    expect(newMonthOf(world({ loot: 100, putOff: '2027-01-03' }))).toBeNull()
    expect(newMonthOf(world({ loot: 100, approved: '2026-12', putOff: '2027-01-02' }))).not.toBeNull()
  })

  it('nadwyżka innego miesiąca ani miesiąc na minusie nie są sprawą karty', () => {
    expect(newMonthOf(world({ loot: 100, lootMonth: '2027-01' }))).toBeNull()
    expect(newMonthOf(world({ loot: -100 }))).toBeNull()
  })
})

describe('newMonthOf: co zatwierdza', () => {
  it('pewny wpływ policzony przez silnik – tak; niepewny, bez zapisu w ICTTJ albo niepoliczony – zostaje na liście', () => {
    const d = inflow()
    expect(newMonthOf(world({ deliveries: [d], log: [counted(d)] }))).toMatchObject({ loot: 0, inflows: [d], elsewhere: [], keys: [`dock:${d.key}`] })
    for (const other of [inflow({ near: true }), inflow({ entry: null, missingEntry: true }), inflow({ direction: 'out' }), inflow({ state: 'docked' })])
      expect(newMonthOf(world({ deliveries: [other], log: [counted(other)] }))).toBeNull()
    expect(newMonthOf(world({ deliveries: [d] }))).toBeNull()
  })

  it('telefon bez zapisów ICTTJ: wpływ tylko obok nadwyżki, do wiadomości, z kluczem sprawy', () => {
    const d = inflow({ key: 'tx:01K9K12TXPP000000000000001', entry: null })
    expect(newMonthOf(world({ noEntries: true, deliveries: [d] }))).toBeNull()
    expect(newMonthOf(world({ noEntries: true, deliveries: [d, inflow({ transaction: null })], loot: 100 }))).toMatchObject({ inflows: [], elsewhere: [d], keys: ['loot:2026-12', `dock:${d.key}`] })
  })
})

describe('samePlan', () => {
  const [food, home] = [defaultCategoryId(1), defaultCategoryId(2)]
  const plan = (salary: number, envelopes: Record<string, number>) => monthPlanSchema.parse({ ...stamp, id: '01K9K12PMAN000000000000001', month: '2027-01', salary, envelopes })
  it('pensja i koperty te same; koperta 0 zł jak brak koperty', () => {
    expect(samePlan(plan(100, { [food]: 50 }), plan(100, { [home]: 0, [food]: 50 }))).toBe(true)
    expect(samePlan(plan(100, { [food]: 50 }), plan(101, { [food]: 50 }))).toBe(false)
    expect(samePlan(plan(100, { [food]: 50 }), plan(100, { [food]: 51 }))).toBe(false)
    expect(samePlan(plan(100, { [food]: 50 }), plan(100, { [home]: 50 }))).toBe(false)
    expect(samePlan(plan(100, { [food]: 50 }), null)).toBe(false)
  })
})

describe('settings.budget.monthApproved w fi.json', () => {
  const fi = createDefaultSettings('2026-01-01T00:00:00.000Z')
  const file = (over: Partial<SettingsFile['settings']['budget']> = {}, assumedCosts = 0): SettingsFile => ({
    ...fi,
    settings: { ...fi.settings, budget: { ...fi.settings.budget, ...over }, layers: { ...fi.settings.layers, assumedCosts } }
  })
  const merged = (base: SettingsFile, mine: SettingsFile, theirs: SettingsFile): SettingsFile['settings'] => {
    const d = decideRemote({ mode: 'merge', dirty: true, base, mine, theirs: { ...theirs, updatedBy: 'PC-B' } })
    expect(d.action).toBe('merge')
    return (d as unknown as { merged: SettingsFile }).merged.settings
  }

  it('zatwierdzenie tutaj i inne ustawienie zmienione na drugim komputerze: oba zostają', () => {
    const s = merged(file(), file({ monthApproved: '2027-01' }), file({}, 300_000))
    expect([s.budget.monthApproved, s.layers.assumedCosts]).toEqual(['2027-01', 300_000])
  })

  it('cofnięte tutaj, inne ustawienie zmienione tam: miesiąc niezatwierdzony, zmiana zostaje', () => {
    const approved = file({ monthApproved: '2027-01' })
    const s = merged(approved, file(), file({ monthApproved: '2027-01' }, 300_000))
    expect([s.budget.monthApproved, s.layers.assumedCosts]).toEqual([undefined, 300_000])
  })

  it('pole przechodzi przez schemat; nieczytelna wartość to brak pola, nie błąd całego pliku', () => {
    expect(settingsFileSchema.parse(file({ monthApproved: '2027-01' })).settings.budget.monthApproved).toBe('2027-01')
    const odd = settingsFileSchema.parse(file({ monthApproved: 'styczeń' }))
    expect(odd.settings.budget.monthApproved).toBeUndefined()
    expect(diffRecords(file(), file({ monthApproved: '2027-01' })).map((c) => c.path.join('.'))).toEqual(['settings.budget.monthApproved'])
  })
})
