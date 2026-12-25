/**
 * 1.29.0, k4 (D167): the loot in one click („Do bufora”, „Jak ostatnio” – A1), a fee, a goal, a loan and a planned item
 * added by Enter with „Cofnij” (A4), the history's proposals sure and less sure, their names never squeezed out.
 */
import * as React from 'react'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { StateCreator } from 'zustand'
import type { RecordEntry, Snapshot } from '@shared/api'
import type { RecurringPayment } from '@shared/calc/plan'
import { createDefaultSettings } from '@shared/defaults'
import { COLLECTIONS } from '@shared/paths'
import {
  balanceSchema,
  containerSchema,
  defaultCategoryId,
  goalSchema,
  MBANK_ACCOUNT_ID,
  monthPlanSchema,
  scheduledSchema,
  SCHEMA_VERSION,
  transactionSchema,
  type MonthPlan,
  type Transaction
} from '@shared/schema'

const saved = <T,>(r: T): RecordEntry<T> => ({ record: r, relPath: 'x.json', readOnly: false })
const api = {
  saveRecord: vi.fn(async (_c: string, r: unknown) => saved(r)),
  saveRecords: vi.fn(async (_c: string, rs: Array<{ id: string }>) => rs.map((r) => ({ id: r.id, entry: saved(r) }))),
  saveSettings: vi.fn(async (f: unknown) => f),
  deleteRecord: vi.fn(async (_c: string, _id: string) => undefined),
  deleteRecords: vi.fn(async () => []),
  historyKeep: vi.fn(async () => undefined),
  setTrayStatus: vi.fn(async () => undefined)
}
vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => undefined, removeItem: () => undefined })
vi.stubGlobal('window', Object.assign(new EventTarget(), { fi: api }))
;(globalThis as { React?: unknown }).React = React
vi.useFakeTimers({ toFake: ['Date'] })
afterAll(() => vi.useRealTimers())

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

const data = await import('../../src/renderer/store/data')
const ui = await import('../../src/renderer/store/ui')
const cargo = await import('../../src/renderer/features/cargo/actions')
const fee = await import('../../src/renderer/features/cargo/newFee')
const radar = await import('../../src/renderer/features/radar/actions')
const scheduled = await import('../../src/renderer/features/radar/scheduled')
const starmap = await import('../../src/renderer/features/starmap/actions')
const { enterSaves } = await import('../../src/renderer/lib/enterSave')
const { LootChoice, saveLoot, useLootOptions } = await import('../../src/renderer/features/month/LootChoice')
const { CargoPage } = await import('../../src/renderer/features/cargo/CargoPage')
const { setAmountsHidden } = await import('../../src/renderer/components/fields')
const { CompactContext } = await import('../../src/renderer/components/compact')

const zl = (v: number) => Math.round(v * 100)
const AT = '2026-10-01T00:00:00.000Z'
let seq = 0
const nextId = () => `01KK400000000000000000${String(++seq).padStart(4, '0')}`
const base = () => ({ schemaVersion: SCHEMA_VERSION, id: nextId(), createdAt: AT, updatedAt: AT })
const BIKE = '01KGQAAA000000000000000001'
const FOOD = defaultCategoryId(1)
const AUTO = defaultCategoryId(3)
const FUEL = defaultCategoryId(3, 1)

interface World {
  opening?: number
  bike?: { target: number }
  october?: MonthPlan['loot']
  transactions?: Transaction[]
  readOnly?: boolean
}
const spent = (date: string, amount: number, counterparty: string, categoryId: string | null) => transactionSchema.parse({ ...base(), date, accountId: MBANK_ACCOUNT_ID, amount: -amount, counterparty, categoryId })

/** 3 December 2026: November's loot of 2 000,00 zł waits; October's decision as given. */
function open(w: World = {}): void {
  vi.setSystemTime(new Date('2026-12-03T10:00:00.000Z'))
  const records = Object.fromEntries(COLLECTIONS.map((c) => [c, []])) as unknown as Snapshot['records']
  const entry = <T extends { id: string }>(dir: string, record: T) => ({ record, relPath: `${dir}/${record.id}.json`, readOnly: false })
  records.balances = [entry('balances', balanceSchema.parse({ ...base(), date: '2026-10-01', accountId: MBANK_ACCOUNT_ID, kind: 'opening', amount: w.opening ?? zl(20_000) }))]
  records.goals = [entry('goals', goalSchema.parse({ ...base(), id: BIKE, name: 'Rower', target: w.bike?.target ?? zl(90_000), priority: 1, source: 'own', activeFrom: AT }))]
  records.months = [
    entry('months', monthPlanSchema.parse({ ...base(), month: '2026-10', salary: zl(3000), envelopes: { [FOOD]: zl(3000) }, loot: w.october ?? null })),
    entry('months', monthPlanSchema.parse({ ...base(), month: '2026-11', salary: zl(3000), envelopes: { [FOOD]: zl(1500) } }))
  ]
  records.transactions = [spent('2026-10-10', zl(3000), 'Market', defaultCategoryId(1, 1)), spent('2026-11-10', zl(1000), 'Market', defaultCategoryId(1, 1)), ...(w.transactions ?? [])].map((t) => entry('transactions', t))
  const fi = createDefaultSettings(AT)
  data.applySnapshot({
    fi: { ...fi, settings: { ...fi.settings, budget: { ...fi.settings.budget, start: '2026-10-01' } } },
    records,
    problems: [],
    conflicts: [],
    status: { dataDir: '/dane', available: true, readOnly: w.readOnly ?? false, readOnlyReason: null, folderSchemaVersion: 1, appSchemaVersion: 1, otherMachines: [], migratedFrom: null, backupPath: null },
    loadMs: 0
  })
  ui.useUi.setState({ toasts: [] })
  api.deleteRecord.mockReset()
  api.deleteRecord.mockResolvedValue(undefined)
}
const rec = () => data.useData.getState().records
const count = (c: 'containers' | 'transactions' | 'goals' | 'loans' | 'scheduled') => Object.keys(rec()[c]).length
const toasts = () => ui.useUi.getState().toasts
const lastToast = () => toasts().at(-1)!
/** Amounts as on the screen, without the no-break spaces. */
const plain = (s: string) => s.replace(/[\u00a0\u202f]/g, ' ')
const settle = () => new Promise<void>((done) => setTimeout(done, 0))
const half = { decidedAt: AT, shields: zl(100), nextMonth: 0, goals: { [BIKE]: zl(100) }, envelopes: {} }

describe('A1: nadwyżka jednym kliknięciem', () => {
  let options: ReturnType<typeof useLootOptions> = null
  const View = ({ compact = false, readOnly = false }: { compact?: boolean; readOnly?: boolean }) => {
    options = useLootOptions()
    return options && createElement(LootChoice, { options, readOnly, compact, onOther: () => undefined })
  }
  const html = (o: { compact?: boolean; readOnly?: boolean } = {}) => plain(renderToStaticMarkup(createElement(View, o)))
  const november = () => Object.values(rec().months).map((e) => e.record).find((p) => p.month === '2026-11')!

  it('„Jak ostatnio” pokazuje kwoty przed kliknięciem, zapisuje je i cofa', () => {
    open({ october: half })
    for (const compact of [false, true]) {
      const page = html({ compact })
      expect(page).toContain(`data-variant="${compact ? 'compact' : 'full'}"`)
      expect(page).toContain('połowa na Rower, reszta do bufora')
      expect(page).toContain('1 000,00 zł i 1 000,00 zł')
      for (const id of ['loot-shields', 'loot-again', 'loot-other']) expect(page).toContain(`data-testid="${id}"`)
      expect(page).not.toContain('Tak samo co miesiąc')
    }
    expect(saveLoot(options!, 'again')).toBe(true)
    expect(november().loot).toMatchObject({ goals: { [BIKE]: zl(1000) }, shields: zl(1000), nextMonth: 0 })
    expect(lastToast().action?.label).toBe('Cofnij')
    lastToast().action!.run()
    expect(november().loot).toBeNull()
  })

  it('bez wcześniejszej decyzji nie ma „Jak ostatnio”; „Do bufora” zapisuje całość', () => {
    open()
    const page = html()
    expect(page).not.toContain('loot-again')
    expect(page).toContain('cała nadwyżka')
    expect(options!.primary).toBe('shields')
    expect(saveLoot(options!, 'again')).toBe(false)
    expect(saveLoot(options!, 'shields')).toBe(true)
    expect(november().loot).toMatchObject({ goals: {}, shields: zl(2000), nextMonth: 0 })
  })

  it('ostatnio wszystko do bufora: jeden przycisk, który to mówi', () => {
    open({ october: { ...half, shields: zl(200), goals: {} } })
    expect(html()).toContain('cała nadwyżka, jak ostatnio')
    expect(options!.again).toBeNull()
  })

  it('bufor poniżej minimum: całość do bufora i zdanie dlaczego', () => {
    open({ october: half, opening: zl(10_000) })
    const page = html()
    expect(page).toContain('Bufor jest poniżej minimum 3 000,00 zł – całość trafi do bufora.')
    expect(page).toContain('w buforze będzie 3 000,00 zł')
    expect(options!.again!.choice).toEqual({ nextMonth: 0, goals: {}, envelopes: {} })
  })

  it('cel, któremu brakuje mniej niż jego część: tyle, ile brakuje, reszta do bufora – powiedziane', () => {
    open({ october: half, bike: { target: zl(500) } })
    const page = html()
    expect(page).toContain('Rower do pełna, reszta do bufora')
    expect(page).toContain('500,00 zł i 1 500,00 zł')
    expect(page).toContain('Celowi Rower brakuje tylko 500,00 zł – reszta jego części trafi do bufora.')
    expect(saveLoot(options!, 'again')).toBe(true)
    expect(november().loot).toMatchObject({ goals: { [BIKE]: zl(500) }, shields: zl(1500) })
  })

  it('folder tylko do odczytu: przyciski wyłączone, nic nie zapisują', () => {
    open({ october: half, readOnly: true })
    const page = html({ readOnly: true })
    expect(page.match(/<button[^>]*disabled/g)).toHaveLength(3)
    expect(saveLoot(options!, 'again')).toBe(false)
    expect(november().loot).toBeNull()
  })

  it('ukryte kwoty: żadnej cyfry kwoty na przyciskach ani w opisach', () => {
    open({ october: half })
    setAmountsHidden(true)
    const text = html().replace(/<[^>]+>/g, ' ')
    setAmountsHidden(false)
    expect(text).toContain('połowa na Rower')
    expect(text).not.toMatch(/\d,\d\d/)
  })
})

describe('A4: krótki formularz stałej opłaty', () => {
  const draft = (over: Partial<ReturnType<typeof cargo.emptyDraft>> = {}) => ({ ...cargo.emptyDraft(), name: 'Siłownia', amount: zl(139), ...over })

  it('pierwsza płatność: dzień tego miesiąca, gdy jest przed nami (i dziś), inaczej następnego; 31. w krótszym miesiącu', () => {
    expect(fee.firstPayment(10, '2026-12-03')).toBe('2026-12-10')
    expect(fee.firstPayment(3, '2026-12-03')).toBe('2026-12-03')
    expect(fee.firstPayment(2, '2026-12-03')).toBe('2027-01-02')
    expect(fee.firstPayment(31, '2027-02-01')).toBe('2027-02-28')
    expect(fee.firstPayment(30, '2027-01-31')).toBe('2027-02-28')
    expect(fee.firstPayment(5, '2026-12-03', '2027-03')).toBe('2027-03-05')
  })

  it('miesięczna z minionym dniem liczy się od następnego miesiąca, gdy nie ma jej płatności w historii', () => {
    open()
    expect(fee.feeToSave(draft({ dueDay: 2 }), { today: '2026-12-03', payments: 0 })).toMatchObject({ dueMonth: '2027-01', dueDay: 2, from: '2027-01' })
    expect(fee.feeToSave(draft({ dueDay: 2 }), { today: '2026-12-03', payments: 3 })).toMatchObject({ from: null })
    expect(fee.feeToSave(draft({ dueDay: 10 }), { today: '2026-12-03', payments: 0 })).toMatchObject({ dueMonth: '2026-12', from: null })
    // A period set by hand and another cycle stay as typed.
    expect(fee.feeToSave(draft({ dueDay: 2, from: '2026-12' }), { today: '2026-12-03', payments: 0 })).toMatchObject({ from: '2026-12' })
    const yearly = draft({ cycleMonths: 12, dueMonth: '2027-04', dueDay: 2 })
    expect(fee.feeToSave(yearly, { today: '2026-12-03', payments: 0 })).toBe(yearly)
    // It would end before it begins: as typed.
    expect(fee.feeToSave(draft({ dueDay: 2, until: '2026-12' }), { today: '2026-12-03', payments: 0 })).toMatchObject({ from: null })
  })

  it('dodana opłata: jeden komunikat z „Cofnij”, który usuwa ją i rozłącza jej płatności', async () => {
    const pay = spent('2026-11-20', zl(43), 'NETFLIX.COM', null)
    open({ transactions: [pay] })
    const id = cargo.addContainer(draft({ name: 'Netflix', amount: zl(43), counterparty: 'NETFLIX.COM' }), 'Liczy się od stycznia 2027.')!
    expect(rec().transactions[pay.id]!.record.containerId).toBe(id)
    expect(toasts()).toHaveLength(1)
    expect(plain(lastToast().text)).toBe('Dodano stałą opłatę: Netflix 43,00 zł. Połączone płatności: 1. Liczy się od stycznia 2027.')
    lastToast().action!.run()
    await settle()
    expect(rec().containers[id]).toBeUndefined()
    expect(rec().transactions[pay.id]!.record.containerId).toBeNull()
  })

  it('dysk odmówił usunięcia dodanej opłaty: zostaje z połączonymi płatnościami, nigdy bez nich', async () => {
    const pay = spent('2026-11-20', zl(43), 'NETFLIX.COM', null)
    open({ transactions: [pay] })
    const id = cargo.addContainer(draft({ name: 'Netflix', amount: zl(43), counterparty: 'NETFLIX.COM' }))!
    const undo = lastToast().action!.run
    api.deleteRecord.mockRejectedValueOnce(new Error('Plik jest używany przez inny program.'))
    undo()
    await settle()
    expect(rec().containers[id]).toBeDefined()
    expect(rec().transactions[pay.id]!.record.containerId).toBe(id)
    expect(lastToast().text).toBe('Plik jest używany przez inny program.')
    // The next click takes all of it back.
    undo()
    await settle()
    expect(rec().containers[id]).toBeUndefined()
    expect(rec().transactions[pay.id]!.record.containerId).toBeNull()
  })

  it('opłata zmieniona po dodaniu zostaje – „Cofnij” mówi dlaczego', async () => {
    open()
    const id = cargo.addContainer(draft())!
    cargo.patchContainer(id, { note: 'karnet' })
    toasts()[0]!.action!.run()
    await settle()
    expect(rec().containers[id]).toBeDefined()
    expect(lastToast().text).toContain('zmieniło się od tego czasu')
  })

  it('bez zapisu w folderze tylko do odczytu', () => {
    open({ readOnly: true })
    expect(cargo.addContainer(draft())).toBeNull()
    expect(count('containers')).toBe(0)
  })
})

describe('A4: „Z historii” – pewne i mniej pewne', () => {
  const recurring = (over: Partial<RecurringPayment>): RecurringPayment =>
    ({ key: 'x', label: 'X', cycleMonths: 1, amount: zl(10), dueMonth: '2026-12', dueDay: 8, accountId: MBANK_ACCOUNT_ID, categoryId: null, schedule: [], variable: false, fresh: false, ...over }) as RecurringPayment
  const categories = () => data.useData.getState().fi!.settings.categories

  it('koperta codzienna i paliwo – mniej pewne; planowa i bez kategorii – pewne', () => {
    open()
    const less = (categoryId: string | null) => fee.lessSure({ categoryId }, categories())
    expect(less(defaultCategoryId(1, 1))).toBe(true)
    expect(less(FOOD)).toBe(true)
    expect(less(FUEL)).toBe(true)
    expect(less(AUTO)).toBe(false)
    expect(less(null)).toBe(false)
    expect(less('01KGQAAA000000000000000099')).toBe(false)
  })

  it('nazwa rozpoznaje odbiorcę z historii tylko dokładnie, bez adresu sklepu', () => {
    const sure = [recurring({ key: 'netflix.com', label: 'NETFLIX.COM' }), recurring({ key: 'spotify', label: 'Spotify' })]
    expect(fee.payeeNamed('Netflix', sure)?.label).toBe('NETFLIX.COM')
    expect(fee.payeeNamed('spotify', sure)?.label).toBe('Spotify')
    expect(fee.payeeNamed('Net', sure)).toBeNull()
    expect(fee.payeeNamed('', sure)).toBeNull()
  })

  it('cykl z dniem i lista nazw zwiniętych', () => {
    expect(fee.cycleDayText(recurring({}))).toBe('co miesiąc, 8. dnia')
    expect(fee.cycleDayText(recurring({ cycleMonths: 12, dueMonth: '2027-04', dueDay: 14 }))).toBe('co rok, 14 kwietnia')
    const names = ['Orlen', 'Allegro', 'Rossmann', 'Biedronka', 'Żabka'].map((label) => ({ label }))
    expect(fee.namesOf(names)).toBe('Orlen, Allegro, Rossmann i 2 inne')
    expect(fee.namesOf(names.slice(0, 2))).toBe('Orlen, Allegro')
  })

  const monthly = (counterparty: string, amount: number, categoryId: string | null) => ['2026-07-08', '2026-08-08', '2026-09-08', '2026-10-08', '2026-11-08'].map((d) => spent(d, amount, counterparty, categoryId))
  const history = () => [...monthly('NETFLIX.COM', zl(43), null), ...monthly('Orlen', zl(200), FUEL)]

  it('nazwa każdej propozycji w osobnej linii nad przyciskami, „Mniej pewne” zwinięte, na komputerze i telefonie', () => {
    open({ transactions: history() })
    for (const compact of [false, true]) {
      const page = plain(renderToStaticMarkup(createElement(CompactContext.Provider, { value: compact }, createElement(CargoPage))))
      expect(page).toMatch(/data-testid="cargo-proposal-name">NETFLIX\.COM</)
      expect(page).toContain('Mniej pewne (1)')
      const less = page.slice(page.indexOf('data-testid="cargo-proposals-less"'))
      expect(less).toContain('Orlen')
      expect(less).not.toContain('NETFLIX')
      expect(page).not.toMatch(/<details[^>]*open[^>]*data-testid="cargo-proposals-less"/)
      // The name's line holds the name and the amount only; the buttons stand in the next one.
      const row = page.slice(page.indexOf('data-testid="cargo-proposal"'), page.indexOf('data-testid="cargo-proposal-add"'))
      expect(row.indexOf('cargo-proposal-name')).toBeLessThan(row.indexOf('43,00 zł'))
      expect(row.indexOf('43,00 zł')).toBeLessThan(row.indexOf('cargo-proposal-cycle'))
    }
  })

  it('„Dodaj” zapisuje od razu, ponad limitem też – z „Cofnij”', async () => {
    open({ transactions: history() })
    const p = recurring({ key: 'netflix.com', label: 'NETFLIX.COM', amount: zl(2900) })
    const [id] = cargo.addProposals([p])
    expect(rec().containers[id!]!.record).toMatchObject({ name: 'NETFLIX.COM', type: 'subscription', amount: zl(2900) })
    expect(plain(lastToast().text)).toBe('Dodano stałą opłatę: NETFLIX.COM 2 900,00 zł. Połączone płatności: 3.')
    lastToast().action!.run()
    await settle()
    expect(count('containers')).toBe(0)
    expect(Object.values(rec().transactions).every((e) => e.record.containerId === null)).toBe(true)
  })
})

describe('A4: Enter zapisuje formularz', () => {
  const key = { key: 'Enter', shiftKey: false, altKey: false, ctrlKey: false, metaKey: false, defaultPrevented: false }
  const input = { tagName: 'INPUT', type: 'text' }

  it('zwykły Enter w jednowierszowym polu', () => {
    expect(enterSaves(key, input)).toBe(true)
    expect(enterSaves({ ...key, key: 'a' }, input)).toBe(false)
    for (const mod of ['shiftKey', 'altKey', 'ctrlKey', 'metaKey', 'repeat', 'composing', 'defaultPrevented']) expect(enterSaves({ ...key, [mod]: true }, input), mod).toBe(false)
  })

  it('pole wielowierszowe, otwarta lista, lista wyboru, przycisk i znacznik mają własny Enter', () => {
    expect(enterSaves(key, { tagName: 'TEXTAREA' })).toBe(false)
    expect(enterSaves(key, { ...input, expanded: true })).toBe(false)
    expect(enterSaves(key, { tagName: 'SELECT' })).toBe(false)
    expect(enterSaves(key, { tagName: 'BUTTON' })).toBe(false)
    expect(enterSaves(key, { tagName: 'INPUT', type: 'checkbox' })).toBe(false)
  })
})

describe('A4: „Cofnij” nowego celu, pożyczki i pozycji planowanej', () => {
  it('nowy cel znika; użyty w międzyczasie zostaje', async () => {
    open()
    const first = starmap.addGoal({ name: 'Narty', target: zl(1000), deadline: null })
    starmap.takeBackGoal(first)
    await settle()
    expect(rec().goals[first.id]).toBeUndefined()
    const second = starmap.addGoal({ name: 'Narty', target: zl(1000), deadline: null })
    data.updateRecord('months', Object.keys(rec().months)[0]!, (p) => ({ ...p, loot: { ...half, goals: { [second.id]: zl(5) } } }))
    starmap.takeBackGoal(second)
    await settle()
    expect(rec().goals[second.id]).toBeDefined()
    expect(lastToast().text).toContain('zmieniło się od tego czasu')
  })

  const loan = (direction: 'given' | 'taken') => ({
    direction,
    name: 'Dla Ani',
    counterparty: 'Ania',
    amount: zl(500),
    total: zl(500),
    date: '2026-12-03',
    accountId: MBANK_ACCOUNT_ID,
    installments: 2,
    firstDue: '2027-01-03',
    withOperation: true,
    withContainer: true,
    rate: null
  })

  it('nowa pożyczka: cofa ją z operacją i stałą opłatą', async () => {
    for (const direction of ['given', 'taken'] as const) {
      open()
      const before = [count('loans'), count('transactions'), count('containers')]
      radar.addLoan(loan(direction))
      expect([count('loans'), count('transactions'), count('containers')]).toEqual([1, before[1]! + 1, direction === 'taken' ? 1 : 0])
      expect(lastToast().action?.label).toBe('Cofnij')
      lastToast().action!.run()
      await settle()
      await settle()
      expect([count('loans'), count('transactions'), count('containers')]).toEqual(before)
    }
  })

  it('pożyczka ze spłatą albo zmieniona zostaje w całości', async () => {
    open()
    const l = radar.addLoan(loan('given'))
    const undo = lastToast().action!
    data.addRecord('transactions', transactionSchema.parse({ ...base(), date: '2026-12-03', accountId: MBANK_ACCOUNT_ID, amount: zl(100), kind: 'loan', loanId: l.id }))
    undo.run()
    await settle()
    expect(count('loans')).toBe(1)
    expect(count('transactions')).toBe(4)
    expect(lastToast().text).toContain('Nie cofnięto')
  })

  it('zmieniona pozycja planowana wraca jednym „Cofnij”; zmieniona znowu – zostaje', () => {
    open()
    const s = scheduledSchema.parse({ ...base(), name: 'Przegląd auta', date: '2026-12-20', amount: -zl(400) })
    data.addRecord('scheduled', s)
    const now = () => rec().scheduled[s.id]!.record
    scheduled.changeScheduled(now(), { name: 'Przegląd', amount: -zl(450) })
    expect(now()).toMatchObject({ name: 'Przegląd', amount: -zl(450) })
    expect(lastToast().text).toBe('Pozycja planowana „Przegląd” zmieniona.')
    const undo = lastToast().action!
    undo.run()
    expect(now()).toMatchObject({ name: 'Przegląd auta', amount: -zl(400) })
    scheduled.changeScheduled(now(), { amount: -zl(500) })
    const second = lastToast().action!
    scheduled.patchScheduled(s.id, { note: 'u Marka' })
    second.run()
    expect(now()).toMatchObject({ amount: -zl(500), note: 'u Marka' })
    // Nothing changed: nothing said.
    ui.useUi.setState({ toasts: [] })
    scheduled.changeScheduled(now(), { amount: -zl(500) })
    expect(toasts()).toHaveLength(0)
  })
})

it('wzór stałej opłaty z formularza przechodzi schemat', () => {
  open()
  const { from, dueMonth, dueDay } = containerSchema.parse({ ...base(), ...fee.feeToSave({ ...cargo.emptyDraft(), name: 'Siłownia', amount: zl(139), dueDay: 1 }, { today: '2026-12-03', payments: 0 }) })
  expect({ from, dueMonth, dueDay }).toEqual({ from: '2027-01', dueMonth: '2027-01', dueDay: 1 })
})
