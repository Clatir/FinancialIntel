/**
 * W6 (k12): the card „Nowy miesiąc” – when it is there and what it takes off „Do zrobienia”, the amounts it shows against the
 * budget counted after „Zatwierdź miesiąc”, one save and one „Cofnij” of it all, a write refused, a part changed since,
 * another computer's approval, „Ukryj do jutra” of this device alone.
 */
import * as React from 'react'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { StateCreator } from 'zustand'
import type { FolderStatus, Snapshot } from '@shared/api'
import { approvedAmounts, type NewMonth } from '@shared/calc/newMonth'
import type { LootSplitChoice } from '@shared/calc/lootAgain'
import type { Matters } from '@shared/calc/matters'
import { createDefaultSettings } from '@shared/defaults'
import { EMPTY_ICTJ, type IctjEntry } from '@shared/ictj'
import { COLLECTIONS } from '@shared/paths'
import { balanceSchema, defaultCategoryId, goalSchema, MBANK_ACCOUNT_ID, monthPlanSchema, SCHEMA_VERSION, transactionSchema, type MonthPlan, type SettingsFile, type Transaction } from '@shared/schema'

const api = {
  saveRecord: vi.fn(async (_c: string, record: { id: string }) => ({ record, relPath: `${record.id}.json`, readOnly: false })),
  saveRecords: vi.fn(async (_c: string, list: Array<{ id: string }>) => list.map((record) => ({ id: record.id, entry: { record, relPath: `${record.id}.json`, readOnly: false } }))),
  saveSettings: vi.fn(async (f: SettingsFile) => f),
  deleteRecord: vi.fn(async (_c: string): Promise<void> => undefined),
  deleteRecords: vi.fn(async (_c: string, ids: readonly string[]) => ids.map((id) => ({ id }))),
  historyKeep: vi.fn(async () => undefined)
}
const storage = new Map<string, string>()
vi.stubGlobal('localStorage', { getItem: (k: string) => storage.get(k) ?? null, setItem: (k: string, v: string) => void storage.set(k, v), removeItem: (k: string) => void storage.delete(k) })
vi.stubGlobal('window', Object.assign(new EventTarget(), { fi: api }))
;(globalThis as { React?: unknown }).React = React

// `renderToStaticMarkup` reads a zustand store through its server snapshot – here the state of now.
vi.mock('zustand', async (importOriginal) => {
  const z = await importOriginal<typeof import('zustand')>()
  const { useSyncExternalStore } = await import('react')
  const create = (init: StateCreator<unknown>) => {
    const store = z.createStore(init)
    const hook = (selector: (s: unknown) => unknown = (s) => s) => useSyncExternalStore(store.subscribe, () => selector(store.getState()), () => selector(store.getState()))
    return Object.assign(hook, store)
  }
  return { ...z, create }
})

vi.useFakeTimers({ toFake: ['Date'] })
afterAll(() => vi.useRealTimers())

const data = await import('../../src/renderer/store/data')
const ui = await import('../../src/renderer/store/ui')
const fleet = await import('../../src/renderer/store/fleet')
const { useIctj } = await import('../../src/renderer/store/ictj')
const { CompactContext } = await import('../../src/renderer/components/ui')
const { useMatters } = await import('../../src/renderer/features/inbox/state')
const { useNewMonth, useNewMonthKeys, putOffNewMonth } = await import('../../src/renderer/features/bridge/newMonthState')
const { approveMonth, dailyBaseWith, inflowRowText, laterNewMonth, lootRowText, newMonthDraftKey, newMonthPreview } = await import('../../src/renderer/features/bridge/newMonthActions')
const { deliveriesNow } = await import('../../src/renderer/features/dock/state')
const { dockDelivery } = await import('../../src/renderer/features/dock/actions')
const { useLootOptions } = await import('../../src/renderer/features/month/LootChoice')
const { lootDraftKey, lootOtherKey } = await import('../../src/renderer/features/month/LootForm')
const { setDraft, useDraft } = await import('../../src/renderer/store/drafts')
const { envelopeChanges } = await import('../../src/renderer/features/month/averages')

const START = '2026-10-01'
const zl = (v: number) => Math.round(v * 100)
const TRIP = '01K9K12TRPP000000000000001'
const BIKE = '01K9K12BKEE000000000000001'
/** The shields' start that leaves them 1 000 zł short of their target with an inflow of 2 500 zł in them. */
const SHORT = 16_500
const [FOOD, HOME] = [defaultCategoryId(1), defaultCategoryId(2)]
let seq = 0
const nextId = () => `01K9K12TX${String(++seq).padStart(17, '0')}`
const base = (createdAt = `${START}T08:00:00.000Z`) => ({ schemaVersion: SCHEMA_VERSION, id: nextId(), createdAt, updatedAt: createdAt })
const op = (date: string, amount: number, over: Partial<Transaction> = {}): Transaction => transactionSchema.parse({ ...base(`${date}T09:00:00.000Z`), date, accountId: MBANK_ACCOUNT_ID, kind: 'expense', amount: zl(amount), ...over })

interface World {
  /** The payouts from XTB: the bank's operation and its entry in ICTTJ (the day before). */
  inflows?: Array<{ date: string; time?: string; amount: number }>
  /** false – ICTTJ's folder is not read here. */
  ictj?: boolean
  shields?: number
  hull?: number
  trip?: number
  november?: MonthPlan['loot']
  /** December spent all of its salary: no surplus. */
  spentAll?: boolean
  transactions?: Transaction[]
  january?: boolean
  approved?: string
  readOnly?: boolean
  dir?: string
}

let folder = 0
/** January 2027 with December's surplus of 1 500 zł; at 10:00 of `at`. */
function open(w: World = {}, at = '2027-01-03'): void {
  vi.setSystemTime(new Date(`${at}T09:00:00.000Z`))
  const shields = zl(w.shields ?? 20_000)
  const hull = zl(w.hull ?? 14_000)
  const fi: SettingsFile = createDefaultSettings('2026-01-01T00:00:00.000Z')
  fi.settings = {
    ...fi.settings,
    budget: { ...fi.settings.budget, start: START, initial: { shields, hull, goals: {} }, ...(w.approved ? { monthApproved: w.approved } : {}) },
    layers: { ...fi.settings.layers, assumedCosts: zl(3000) },
    import: { ...fi.settings.import, lastImport: Object.fromEntries(fi.settings.accounts.map((a) => [a.id, `${at}T08:00:00.000Z`])) }
  }
  const records = Object.fromEntries(COLLECTIONS.map((c) => [c, []])) as unknown as Record<string, object[]>
  const put = (c: string, list: readonly { id: string }[]) => (records[c] = [...(records[c] ?? []), ...list.map((record) => ({ record, relPath: `${c}/${record.id}.json`, readOnly: false }))])
  const paid = (w.inflows ?? []).map((i) => op(i.date, i.amount, { kind: 'trading', counterparty: 'XTB S.A.', ...(i.time ? { time: i.time } : {}) }))
  const entries = paid.map((t, i): IctjEntry => ({ id: `01K9K12ICTJ${String(i + 1).padStart(15, '0')}`, kind: 'withdrawal', date: t.date, amount: t.amount, pool: 'current', note: '', updatedAt: null }))
  const spent = (month: string, amount: number) => op(`${month}-12`, -amount, { categoryId: defaultCategoryId(1, 1), counterparty: 'Market' })
  put('transactions', [spent('2026-10', 3000), spent('2026-11', 2000), spent('2026-12', w.spentAll ? 3000 : 1500), ...paid, ...(w.transactions ?? [])])
  const plan = (month: string, over: object = {}) => monthPlanSchema.parse({ ...base(), month, salary: zl(3000), envelopes: { [FOOD]: zl(2400), [HOME]: zl(600) }, ...over })
  put('months', [plan('2026-10'), plan('2026-11', { loot: w.november ?? { decidedAt: '2026-12-02T10:00:00.000Z', shields: zl(1000), nextMonth: 0, goals: {}, envelopes: {} } }), plan('2026-12'), ...(w.january ? [plan('2027-01', { envelopes: { [FOOD]: zl(2000) } })] : [])])
  put('goals', [
    goalSchema.parse({ ...base(), id: TRIP, name: 'Wakacje', target: zl(w.trip ?? 6000), priority: 1, source: 'own', activeFrom: `${START}T00:00:00.000Z` }),
    goalSchema.parse({ ...base(), id: BIKE, name: 'Rower', target: zl(90_000), priority: 2, source: 'own', activeFrom: `${START}T00:00:00.000Z` })
  ])
  put('balances', fi.settings.accounts.map((a) => balanceSchema.parse({ ...base(), date: START, accountId: a.id, kind: 'opening', amount: a.id === MBANK_ACCOUNT_ID ? shields + hull : 0 })))
  const status: FolderStatus = { dataDir: w.dir ?? `/dane-k12-${++folder}`, available: true, readOnly: !!w.readOnly, readOnlyReason: w.readOnly ? 'Tylko do odczytu.' : null, folderSchemaVersion: 1, appSchemaVersion: 1, otherMachines: [], migratedFrom: null, backupPath: null }
  data.applySnapshot({ fi, records: records as unknown as Snapshot['records'], problems: [], conflicts: [], status, loadMs: 0 })
  useIctj.setState({ snap: w.ictj === false ? EMPTY_ICTJ : { ...EMPTY_ICTJ, dir: '/ictj', status: 'ok', entries, readAt: `${at}T08:00:00.000Z` } })
  ui.useUi.setState({ toasts: [] })
}

function read<T>(hook: () => T, phone = false): T {
  let out: T | undefined
  const Probe = () => {
    out = hook()
    return null
  }
  renderToStaticMarkup(createElement(CompactContext.Provider, { value: phone }, createElement(Probe)))
  return out as T
}
const card = (phone = false): NewMonth | null => read(useNewMonth, phone)
const list = (phone = false): Matters => read(useMatters, phone)
const kinds = (phone = false) => list(phone).rows.map((m) => m.kind)
const names = { goal: (id: string) => ({ [TRIP]: 'Wakacje', [BIKE]: 'Rower' })[id] ?? '?', envelope: (id: string) => (id === FOOD ? 'Jedzenie' : 'Dom') }
const ALL: LootSplitChoice = { nextMonth: 0, goals: {}, envelopes: {} }
const HALF: MonthPlan['loot'] = { decidedAt: '2026-12-02T10:00:00.000Z', shields: zl(500), nextMonth: 0, goals: { [BIKE]: zl(500) }, envelopes: {} }

/** „Zatwierdź miesiąc” of the card as it is now with this split of the surplus. */
function approve(choice: LootSplitChoice = ALL) {
  const c = card()!
  const picked = c.loot > 0 ? choice : null
  const shown = newMonthPreview(c, picked)!
  return { card: c, shown, done: approveMonth({ card: c, choice: picked, shown, names }) }
}
const records = <C extends 'transactions' | 'dockings' | 'months'>(c: C) => Object.values(data.useData.getState().records[c]).map((e) => e.record)
const approved = () => data.useData.getState().fi!.settings.budget.monthApproved
const toasts = () => ui.useUi.getState().toasts
const plain = (text: string) => text.replace(/(\d)\s(?=\d{3})/g, '$1').replace(/[\u00a0\u202f]/g, ' ')
const said = () => plain(toasts().at(-1)!.text)
const undo = () => toasts().find((t) => t.action?.label === 'Cofnij')!.action!.run()
const settle = () => new Promise<void>((done) => setTimeout(done, 0))
/** The records without their stamps, to compare before and after. */
const content = () => JSON.stringify([records('months'), records('dockings'), records('transactions')].map((l) => l.map(({ updatedAt: _u, updatedBy: _b, ...r }) => r).sort((a, b) => (a.id < b.id ? -1 : 1))))
const XTB = { date: '2027-01-02', amount: 2500 }

beforeEach(() => {
  storage.clear()
  putOffNewMonth(false)
})

describe('kiedy jest karta i co zabiera z „Do zrobienia”', () => {
  it('nadwyżka i pewny wpływ: karta je ma, listy i licznika nie ma; po „Później” wracają, na innym folderze i jutro karta jest', () => {
    open({ inflows: [XTB], dir: 'C:\\Dane\\FI' })
    const c = card()!
    expect(c).toMatchObject({ month: '2027-01', prev: '2026-12', loot: zl(1500), elsewhere: [] })
    expect(c.inflows.map((d) => d.amount)).toEqual([zl(2500)])
    expect(kinds()).not.toContain('loot')
    expect(kinds()).not.toContain('dock')
    const without = list().count
    // The same set while its matters are the same, so the list is not counted again for it.
    const keys = read(useNewMonthKeys)
    data.addRecord('transactions', op('2027-01-03', -10, { categoryId: defaultCategoryId(1, 1), counterparty: 'Market' }))
    expect(read(useNewMonthKeys)).toBe(keys)

    laterNewMonth(c, '2027-01-03')
    expect(card()).toBeNull()
    expect(kinds().filter((k) => k === 'loot' || k === 'dock')).toEqual(['dock', 'loot'])
    expect(list().count).toBe(without + 2)
    expect(said()).toBe('Nadwyżka i wpływ z XTB czekają w „Do zrobienia”. Karta wróci jutro.')
    expect(approved()).toBeUndefined()
    // The same folder, opened again and written another way; then another folder.
    open({ inflows: [XTB], dir: 'c:/dane/fi/' })
    expect(card()).toBeNull()
    open({ inflows: [XTB], dir: 'C:\\Dane\\Inny' })
    expect(card()).not.toBeNull()
    // Tomorrow in the same one.
    open({ inflows: [XTB], dir: 'C:\\Dane\\FI' }, '2027-01-04')
    expect(card()).not.toBeNull()
  })

  it('„Cofnij” po „Później” przywraca kartę; bez pamięci przeglądarki karta też chowa się do jutra', () => {
    const broken = vi.spyOn(storage, 'set').mockImplementation(() => {
      throw new Error('QuotaExceeded')
    })
    open()
    laterNewMonth(card()!, '2027-01-03')
    expect(card()).toBeNull()
    undo()
    expect(card()).not.toBeNull()
    broken.mockRestore()
  })

  it('siódmy dzień jeszcze jest, ósmego nie ma: nadwyżka poszła do bufora', () => {
    open({}, '2027-01-07')
    expect(card()?.loot).toBe(zl(1500))
    open({ inflows: [XTB] }, '2027-01-08')
    expect(card()).toBeNull()
    expect(kinds()).toContain('dock')
  })

  it('bez sprawy nie ma karty; sam wpływ albo sama nadwyżka wystarcza; miesiąc zatwierdzony – nie ma', () => {
    open({ spentAll: true })
    expect(card()).toBeNull()
    open({ spentAll: true, inflows: [XTB] })
    expect(card()).toMatchObject({ loot: 0, inflows: [{ amount: zl(2500) }] })
    open()
    expect(card()).toMatchObject({ loot: zl(1500), inflows: [] })
    open({ inflows: [XTB], approved: '2027-01' })
    expect(card()).toBeNull()
    expect(kinds()).toContain('loot')
    open({ approved: '2026-12' })
    expect(card()).not.toBeNull()
  })

  it('niepewny wpływ (inna kwota w ICTTJ) zostaje na liście', () => {
    open({ inflows: [XTB] })
    useIctj.setState((s) => ({ snap: { ...s.snap, entries: s.snap.entries.map((e) => ({ ...e, amount: zl(2499) })) } }))
    expect(card()).toMatchObject({ loot: zl(1500), inflows: [] })
    expect(kinds()).toContain('dock')
  })

  it('telefon bez folderu ICTTJ: wpływ tylko do wiadomości na karcie nadwyżki; bez nadwyżki karty nie ma', () => {
    open({ inflows: [XTB], ictj: false })
    expect(card(true)).toMatchObject({ loot: zl(1500), inflows: [], elsewhere: [{ amount: zl(2500) }] })
    expect(list(true).info.map((m) => m.kind)).not.toContain('dock')
    expect(kinds(true)).not.toContain('loot')
    open({ inflows: [XTB], ictj: false, spentAll: true })
    expect(card(true)).toBeNull()
    expect(list(true).info.map((m) => m.kind)).toContain('dock')
  })
})

describe('kwoty na karcie to kwoty po zapisie, co do grosza', () => {
  const again: LootSplitChoice = { nextMonth: 0, goals: { [BIKE]: zl(750) }, envelopes: {} }
  const mixed: LootSplitChoice = { nextMonth: zl(100.01), goals: { [BIKE]: zl(333.33), [TRIP]: zl(50) }, envelopes: { [HOME]: zl(200) } }
  const worlds: Array<[string, World, LootSplitChoice]> = [
    ['bufor pełny, wpływ dzień przed decyzją', { inflows: [XTB], shields: 20_000 }, ALL],
    ['bufor niepełny: wpływ go dopełnia, nadwyżka cała do bufora', { inflows: [XTB], shields: SHORT }, ALL],
    ['wpływ dzisiaj bez godziny', { inflows: [{ date: '2027-01-03', amount: 2500 }], shields: SHORT }, ALL],
    ['wpływ dzisiaj przed zatwierdzeniem', { inflows: [{ date: '2027-01-03', time: '08:15', amount: 2500 }], shields: SHORT }, ALL],
    ['wpływ dzisiaj z godziną po zatwierdzeniu: nadwyżka dopełnia bufor pierwsza', { inflows: [{ date: '2027-01-03', time: '18:00', amount: 2500 }], shields: SHORT }, ALL],
    ['bufor poniżej minimum', { inflows: [XTB], shields: 2_500, hull: 0 }, ALL],
    ['cel prawie pełny', { inflows: [XTB], trip: 40 }, ALL],
    ['cel prawie pełny i podział na cele', { inflows: [XTB], trip: 40 }, mixed],
    ['jak ostatnio', { inflows: [XTB], november: HALF }, again],
    ['własny podział: cele, zapas koperty, styczeń', { inflows: [XTB], shields: SHORT }, mixed],
    ['własny podział i wpływ z godziną po zatwierdzeniu', { inflows: [{ date: '2027-01-03', time: '23:10', amount: 2500 }], shields: SHORT }, mixed],
    ['dwa wpływy', { inflows: [{ date: '2027-01-01', amount: 700.07 }, { date: '2027-01-03', time: '12:00', amount: 1200.5 }], shields: SHORT }, again],
    ['sam wpływ', { inflows: [XTB], spentAll: true, shields: SHORT }, ALL]
  ]
  for (const [name, world, choice] of worlds)
    it(name, () => {
      open(world)
      const before = fleet.fleetNow()!
      const { card: c, shown, done } = approve(choice)
      expect(done).toBe('saved')
      const after = fleet.fleetNow()!
      expect(approvedAmounts(after, c)).toEqual(shown)
      expect(after.total).toBe(before.total)
      expect(after.loot.amount).toBe(0)
      for (const d of c.inflows) {
        const s = shown.inflows[d.key]!
        expect(s.shields + s.hull + s.taxHold + Object.values(s.goals).reduce((a, b) => a + b, 0)).toBe(d.transaction!.amount)
      }
    })

  it('wpływ z godziną po zatwierdzeniu: karta pokazuje podział po zapisie, nie dzisiejszy', () => {
    open({ inflows: [{ date: '2027-01-03', time: '18:00', amount: 2500 }], shields: SHORT })
    const c = card()!
    const { key } = c.inflows[0]!
    expect(approvedAmounts(fleet.fleetNow()!, c).inflows[key]).toEqual({ shields: zl(2500), hull: 0, goals: {}, taxHold: 0 })
    expect(newMonthPreview(c, ALL)!.inflows[key]).toEqual({ shields: zl(2000), hull: 0, goals: { [TRIP]: zl(500) }, taxHold: 0 })
  })

  it('kwoty zmieniły się od pokazania: nic nie zapisano', () => {
    open({ inflows: [XTB], shields: SHORT })
    const c = card()!
    const shown = newMonthPreview(c, ALL)!
    const before = content()
    data.addRecord('transactions', op('2027-01-03', 1000, { kind: 'income', counterparty: 'Premia' }))
    const now = content()
    expect(now).not.toBe(before)
    expect(approveMonth({ card: c, choice: ALL, shown, names })).toBe('stale')
    expect(content()).toBe(now)
    expect(approved()).toBeUndefined()
    expect(said()).toBe('Kwoty na karcie zmieniły się przed chwilą – nic nie zapisano. Sprawdź je i zatwierdź jeszcze raz.')
  })

  it('teksty wierszy', () => {
    open({ inflows: [XTB], shields: SHORT })
    const c = card()!
    const all = newMonthPreview(c, ALL)!
    expect(plain(lootRowText(all, c.month, names))).toBe('cała do bufora płynności, będzie w nim 9500,00 zł')
    expect(plain(lootRowText(newMonthPreview(c, mixed)!, c.month, names))).toBe('333,33 zł na Rower, 50,00 zł na Wakacje, 200,00 zł zostaje w kopercie Dom, 100,01 zł na styczeń, 816,66 zł do bufora, będzie w nim 8816,66 zł')
    expect(plain(inflowRowText(all, c.inflows[0]!.key, names))).toBe('2500,00 zł do bufora')
  })
})

describe('jeden zapis i jedno „Cofnij”', () => {
  it('zatwierdzenie: nadwyżka, wpływ i znacznik miesiąca, jeden toast; „Cofnij” przywraca wszystko i kartę', async () => {
    open({ inflows: [XTB] })
    const before = content()
    const { done } = approve()
    expect(done).toBe('saved')
    expect(records('months').find((p) => p.month === '2026-12')!.loot).toMatchObject({ shields: zl(1500), nextMonth: 0, goals: {} })
    expect(records('dockings').map((d) => [d.pool, d.split])).toEqual([['current', null]])
    expect(approved()).toBe('2027-01')
    expect(toasts()).toHaveLength(1)
    expect(said()).toBe('Styczeń zatwierdzony: nadwyżka 1500,00 zł do bufora, wpływ z XTB 2500,00 zł podzielony.')
    expect(card()).toBeNull()
    expect(kinds().filter((k) => k === 'loot' || k === 'dock')).toEqual([])
    // A new inflow this month is a matter of the list: the card does not come back.
    data.addRecord('transactions', op('2027-01-03', 900, { kind: 'trading', counterparty: 'XTB S.A.' }))
    expect(card()).toBeNull()
    expect(kinds()).toContain('dock')
    const added = records('transactions').at(-1)!.id
    data.useData.setState((s) => ({ records: { ...s.records, transactions: Object.fromEntries(Object.entries(s.records.transactions).filter(([id]) => id !== added)) } }))

    undo()
    await settle()
    expect(content()).toBe(before)
    expect(approved()).toBeUndefined()
    expect('monthApproved' in data.useData.getState().fi!.settings.budget).toBe(false)
    expect(card()).toMatchObject({ loot: zl(1500), inflows: [{ amount: zl(2500) }] })
  })

  it('„Cofnij” oddaje też wybór na karcie i wpisany podział z Planu miesiąca; wpisany od nowa zostaje', () => {
    const split = { next: zl(100), goals: { [BIKE]: zl(400) }, envelopes: {} }
    const drafts = () => [newMonthDraftKey('2027-01'), lootDraftKey('2026-12'), lootOtherKey('2026-12')].map((k) => read(() => useDraft<unknown>(k, () => null))[0])
    open()
    setDraft(newMonthDraftKey('2027-01'), { pick: 'shields', open: 'loot' })
    setDraft(lootDraftKey('2026-12'), split)
    setDraft(lootOtherKey('2026-12'), true)
    approve()
    expect(drafts()).toEqual([null, null, null])
    undo()
    expect(drafts()).toEqual([{ pick: 'shields', open: 'loot' }, split, true])

    ui.useUi.setState({ toasts: [] })
    approve()
    setDraft(lootDraftKey('2026-12'), { ...split, next: zl(200) })
    undo()
    expect(drafts()).toEqual([{ pick: 'shields', open: 'loot' }, { ...split, next: zl(200) }, true])
  })

  it('„Cofnij” po otwarciu innego folderu niczego w nim nie rusza; po „Później” oddaje kartę w swoim', () => {
    open({ inflows: [XTB], dir: '/dane-a' })
    approve()
    const cofnij = toasts().at(-1)!.action!
    open({ inflows: [XTB], dir: '/dane-b', approved: '2027-01' })
    const other = content()
    cofnij.run()
    expect(said()).toBe('Nic nie cofnięto – otwarty jest inny folder danych.')
    expect(approved()).toBe('2027-01')
    expect(content()).toBe(other)

    open({ dir: '/dane-a' })
    laterNewMonth(card()!, '2027-01-03')
    const later = toasts().at(-1)!.action!
    open({ dir: '/dane-b' })
    putOffNewMonth(true)
    later.run()
    expect(card()).toBeNull()
    open({ dir: '/dane-a' })
    expect(card()).not.toBeNull()
  })

  it('podzielona nadwyżka i dwa wpływy w toaście', () => {
    open({ inflows: [XTB, { date: '2027-01-01', amount: 100 }] })
    approve({ nextMonth: 0, goals: { [BIKE]: zl(750) }, envelopes: {} })
    expect(said()).toBe('Styczeń zatwierdzony: nadwyżka 1500,00 zł podzielona (750,00 zł na Rower, 750,00 zł do bufora), 2 wpływy z XTB na 2600,00 zł podzielone.')
  })

  it('zmieniona potem decyzja o nadwyżce zostaje ze słowem, wpływ wraca na kartę', async () => {
    open({ inflows: [XTB] })
    approve()
    const plan = records('months').find((p) => p.month === '2026-12')!
    data.updateRecord('months', plan.id, (p) => ({ ...p, loot: { ...p.loot!, shields: zl(500), nextMonth: zl(1000) } }))
    undo()
    await settle()
    expect(records('months').find((p) => p.month === '2026-12')!.loot!.nextMonth).toBe(zl(1000))
    expect(records('dockings')).toEqual([])
    expect(said()).toBe('Cofnięte zapisy: 1; zmienione od tego czasu zostają, jak są: 1.')
    expect(card()).toMatchObject({ loot: 0, inflows: [{ amount: zl(2500) }] })
  })

  it('wszystko zmienione od tego czasu: nic nie cofnięto, miesiąc zostaje zatwierdzony', async () => {
    open()
    approve()
    const plan = records('months').find((p) => p.month === '2026-12')!
    data.updateRecord('months', plan.id, (p) => ({ ...p, loot: { ...p.loot!, shields: zl(500), nextMonth: zl(1000) } }))
    undo()
    await settle()
    expect(said()).toBe('Nic nie cofnięto – zmieniło się od tego czasu i zostaje, jak jest.')
    expect(approved()).toBe('2027-01')
  })

  it('dysk odmówił cofnięcia: co zostało zapisane, zostaje; karta wraca tylko, gdy coś się cofnęło', async () => {
    const refuse = (collection: string) =>
      api.deleteRecord.mockImplementation(async (c: string) => {
        if (c === collection) throw new Error('Plik jest używany przez inny program.')
      })
    try {
      // The inflow alone: nothing went back – the month stays approved, never a card without anything to approve.
      open({ spentAll: true, inflows: [XTB] })
      approve()
      refuse('dockings')
      undo()
      await settle()
      expect(records('dockings')).toHaveLength(1)
      expect(approved()).toBe('2027-01')
      expect(said()).toBe('Plik jest używany przez inny program.')
      // With the surplus: it is back on the card, the inflow stays split.
      open({ inflows: [XTB] })
      approve()
      undo()
      await settle()
      expect(records('months').find((p) => p.month === '2026-12')!.loot ?? null).toBeNull()
      expect(records('dockings')).toHaveLength(1)
      expect(card()).toMatchObject({ loot: zl(1500), inflows: [] })
    } finally {
      api.deleteRecord.mockImplementation(async () => undefined)
    }
  })

  it('wpływ dzielony znowu z listy, zanim dysk odpowie na „Cofnij”: nic się nie zapisuje, a po odpowiedzi karta wraca', async () => {
    open({ spentAll: true, inflows: [XTB] })
    approve()
    let answer = () => {}
    api.deleteRecord.mockImplementationOnce(() => new Promise<void>((done) => (answer = done)))
    undo()
    await settle()
    expect(dockDelivery(deliveriesNow().find((d) => d.state === 'pending')!, null)).toBe(false)
    answer()
    await settle()
    expect(records('dockings')).toHaveLength(0)
    expect(approved()).toBeUndefined()
    expect(card()).not.toBeNull()
  })

  it('zatwierdzony znowu, zanim dysk odpowie na „Cofnij” podziału: nic się nie zapisuje, a po odpowiedzi zapisuje się wszystko', async () => {
    open({ inflows: [XTB] })
    approve()
    let answer = () => {}
    api.deleteRecord.mockImplementationOnce(() => new Promise<void>((done) => (answer = done)))
    undo()
    await settle()
    expect(card()).toMatchObject({ loot: zl(1500), inflows: [{}] })
    expect(approve().done).toBe('failed')
    expect(said()).toBe('Cofanie podziału jeszcze trwa – zatwierdź za chwilę. Nic nie zapisano.')
    expect(records('months').find((p) => p.month === '2026-12')!.loot ?? null).toBeNull()
    answer()
    await settle()
    expect(approve().done).toBe('saved')
    expect(records('months').find((p) => p.month === '2026-12')!.loot).toBeTruthy()
    expect(records('dockings')).toHaveLength(1)
  })

  it('wpływu nie dało się zapisać: toast mówi, co zapisano, miesiąc niezatwierdzony; „Cofnij” cofa zapisane', async () => {
    open({ inflows: [XTB] })
    const before = content()
    // The operation of the inflow is before its account's opening meanwhile: the split is refused with its own word.
    const c = card()!
    const shown = newMonthPreview(c, ALL)!
    const broken = { ...c, inflows: c.inflows.map((d) => ({ ...d, state: 'before-start' as const })) }
    expect(approveMonth({ card: broken, choice: ALL, shown, names })).toBe('failed')
    expect(said()).toBe('Nie zatwierdzono całego miesiąca. Zapisano: nadwyżka 1500,00 zł do bufora. Bez zapisu: wpływ z XTB 2500,00 zł.')
    expect(approved()).toBeUndefined()
    expect(records('dockings')).toEqual([])
    expect(card()).toMatchObject({ loot: 0, inflows: [{ amount: zl(2500) }] })
    toasts().at(-1)!.action!.run()
    await settle()
    expect(content()).toBe(before)
  })

  it('nadwyżki nie dało się zapisać (plan grudnia z nowszej wersji): nic nie zapisano', () => {
    open({ inflows: [XTB] })
    const plan = records('months').find((p) => p.month === '2026-12')!
    data.useData.setState((s) => ({ records: { ...s.records, months: { ...s.records.months, [plan.id]: { ...s.records.months[plan.id]!, readOnly: true } } } }))
    expect(approve().done).toBe('failed')
    expect(said()).toBe('Nie zatwierdzono miesiąca – nic nie zapisano.')
    expect(records('dockings')).toEqual([])
    expect(approved()).toBeUndefined()
  })

  it('folder tylko do odczytu: karta jest, zapis odmówiony', () => {
    open({ inflows: [XTB], readOnly: true })
    const before = content()
    expect(card()).not.toBeNull()
    expect(approve().done).toBe('failed')
    expect(content()).toBe(before)
  })

  it('drugi komputer zatwierdził miesiąc: karta znika', () => {
    open({ inflows: [XTB] })
    expect(card()).not.toBeNull()
    data.useData.setState((s) => ({ fi: { ...s.fi!, settings: { ...s.fi!.settings, budget: { ...s.fi!.settings.budget, monthApproved: '2027-01' } } } }))
    expect(card()).toBeNull()
  })

  it('„Jak ostatnio” pierwsze, gdy ostatnia decyzja nie dała wszystkiego do bufora; bez decyzji – bufor', () => {
    open({ november: HALF })
    expect(read(useLootOptions)).toMatchObject({ primary: 'again', again: { choice: { goals: { [BIKE]: zl(750) } } } })
    open()
    expect(read(useLootOptions)).toMatchObject({ primary: 'shields', again: null })
  })
})

describe('„Porównaj ze średnimi”: skutek na przydziale dnia', () => {
  it('tylko koperty, które średnie zmieniłyby, od największej różnicy; bez średniej koperta zostaje', () => {
    expect(envelopeChanges({ a: 100, b: 200, c: 300, d: 50 }, { a: 100, b: 150, c: 400, e: 60 })).toEqual([
      { categoryId: 'c', now: 300, average: 400 },
      { categoryId: 'e', now: null, average: 60 },
      { categoryId: 'b', now: 200, average: 150 }
    ])
  })

  it('liczy go silnik z kopertami planu, nic nie zapisuje', () => {
    open()
    const before = content()
    expect(dailyBaseWith('2027-01', { [FOOD]: zl(2400) - 31_00 })).toEqual({ now: Math.floor(zl(2400) / 31), then: Math.floor((zl(2400) - 31_00) / 31) })
    expect(content()).toBe(before)
  })
})
