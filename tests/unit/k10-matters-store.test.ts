/**
 * W1, A2, the fees and the defect of the phone (k10): what the rows of „Do zrobienia” do in the window's stores – the list
 * as every screen reads it (`useMatters`), a button clicked, what it wrote, the toast and its one „Cofnij”; a click on a
 * matter changed meanwhile writes nothing; the phone has every button the computer has.
 */
import * as React from 'react'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { StateCreator } from 'zustand'
import type { FolderStatus, Snapshot } from '@shared/api'
import { balanceAt } from '@shared/calc/balances'
import type { Matter, Matters } from '@shared/calc/matters'
import { walletOperationId } from '@shared/calc/undock'
import { createDefaultSettings } from '@shared/defaults'
import { EMPTY_ICTJ, type IctjEntry } from '@shared/ictj'
import { idAt } from '@shared/ids'
import { feePayeeKey } from '@shared/import/feePayee'
import { COLLECTIONS } from '@shared/paths'
import {
  balanceSchema,
  CASH_ACCOUNT_ID,
  containerSchema,
  defaultCategoryId,
  loanSchema,
  MBANK_ACCOUNT_ID,
  monthPlanSchema,
  scheduledSchema,
  SCHEMA_VERSION,
  transactionSchema,
  XTB_WALLET_ACCOUNT_ID,
  type Container,
  type HouseholdMember,
  type SettingsFile,
  type Transaction
} from '@shared/schema'

const api = {
  saveRecord: vi.fn(async (_c: string, record: { id: string }) => ({ record, relPath: `${record.id}.json`, readOnly: false })),
  saveRecords: vi.fn(async (_c: string, list: Array<{ id: string }>) => list.map((record) => ({ id: record.id, entry: { record, relPath: `${record.id}.json`, readOnly: false } }))),
  saveSettings: vi.fn(async (f: SettingsFile) => f),
  deleteRecord: vi.fn(async (_c: string): Promise<void> => undefined),
  deleteRecords: vi.fn(async (_c: string, ids: readonly string[]) => ids.map((id) => ({ id }))),
  historyKeep: vi.fn(async () => undefined),
  showGhostFolder: vi.fn(async () => undefined)
}
vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => undefined, removeItem: () => undefined })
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

// The day of the approved mock-ups: Wednesday 23 December 2026, 10:00 in Warsaw.
const NOW = new Date('2026-12-23T09:00:00.000Z')
vi.useFakeTimers({ toFake: ['Date'] })
vi.setSystemTime(NOW)
afterAll(() => vi.useRealTimers())

const data = await import('../../src/renderer/store/data')
const ui = await import('../../src/renderer/store/ui')
const fleet = await import('../../src/renderer/store/fleet')
const { useMachine } = await import('../../src/renderer/store/machine')
const { useIctj } = await import('../../src/renderer/store/ictj')
const { CompactContext } = await import('../../src/renderer/components/ui')
const { setAmountsHidden } = await import('../../src/renderer/components/fields')
const { useMatters } = await import('../../src/renderer/features/inbox/state')
const { matterButtons } = await import('../../src/renderer/features/inbox/matterActions')
const { mergeDuplicateGroup, useDuplicatesKnown } = await import('../../src/renderer/features/import/DuplicatesPanel')
const { confirmShown } = await import('../../src/renderer/features/balances/actions')
const { deliveriesNow } = await import('../../src/renderer/features/dock/state')
const { dockDelivery } = await import('../../src/renderer/features/dock/actions')
const household = await import('../../src/renderer/features/household/actions')
const cargo = await import('../../src/renderer/features/cargo/actions')
const { cargoStatusesNow } = await import('../../src/renderer/features/cargo/status')
const radar = await import('../../src/renderer/features/radar/actions')
const { findDuplicates } = await import('@shared/import/duplicates')

const TODAY = '2026-12-23'
const START = '2026-05-01'
const TATA = '01K9K10TATA000000000000001'
const zl = (v: number) => Math.round(v * 100)
let seq = 0
const nextId = () => `01K9K10TX${String(++seq).padStart(17, '0')}`
const base = (createdAt = '2026-05-01T08:00:00.000Z') => ({ schemaVersion: SCHEMA_VERSION, id: nextId(), createdAt, updatedAt: createdAt })
const op = (date: string, amount: number, over: Partial<Transaction> = {}): Transaction =>
  transactionSchema.parse({ ...base(`${date}T09:00:00.000Z`), date, accountId: MBANK_ACCOUNT_ID, kind: 'expense', amount: zl(amount), ...over })
const fee = (name: string, amount: number, dueDay: number): Container => containerSchema.parse({ ...base(), name, amount: zl(amount), dueMonth: '2026-05', dueDay, accountId: MBANK_ACCOUNT_ID })
const MONTHS = ['2026-05', '2026-06', '2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12']
const paid = (c: Container, last: string) => MONTHS.filter((m) => m <= last).map((m) => op(`${m}-${String(c.dueDay).padStart(2, '0')}`, -c.amount / 100, { containerId: c.id }))

interface World {
  transactions?: Transaction[]
  containers?: Container[]
  scheduled?: object[]
  loans?: object[]
  envelopes?: Record<string, number>
  members?: HouseholdMember[]
  entries?: IctjEntry[]
  readOnly?: boolean
  /** Records written by a newer version of the app: read only here. */
  newer?: string[]
  /** mBank's opening balance (zł). */
  opening?: number
}

let folder = 0
function open(w: World = {}): void {
  const fi: SettingsFile = createDefaultSettings('2026-01-01T00:00:00.000Z')
  fi.settings = {
    ...fi.settings,
    budget: { ...fi.settings.budget, start: START },
    household: { ...fi.settings.household, members: w.members ?? [] },
    // Imported and confirmed yesterday: no reminder of either.
    import: { ...fi.settings.import, lastImport: Object.fromEntries(fi.settings.accounts.map((a) => [a.id, '2026-12-22T10:00:00.000Z'])) }
  }
  const records = Object.fromEntries(COLLECTIONS.map((c) => [c, []])) as unknown as Record<string, object[]>
  const put = (c: string, list: readonly { id: string }[]) => (records[c] = [...(records[c] ?? []), ...list.map((record) => ({ record, relPath: `${c}/${record.id}.json`, readOnly: !!w.newer?.includes(record.id) }))])
  const income = MONTHS.map((m) => op(`${m}-01`, 7200, { kind: 'income', counterparty: 'PRACODAWCA' }))
  put('transactions', [...income, ...(w.transactions ?? [])])
  put('containers', w.containers ?? [])
  put('scheduled', (w.scheduled ?? []) as { id: string }[])
  put('loans', (w.loans ?? []) as { id: string }[])
  put('months', [monthPlanSchema.parse({ ...base(), month: '2026-05', salary: zl(6000), envelopes: Object.fromEntries(Object.entries(w.envelopes ?? { [defaultCategoryId(1)]: 3100 }).map(([k, v]) => [k, zl(v)])) })])
  const accounts = fi.settings.accounts.map((a) => a.id)
  put('balances', [
    ...accounts.map((accountId) => balanceSchema.parse({ ...base(), date: START, accountId, kind: 'opening', amount: accountId === MBANK_ACCOUNT_ID ? zl(w.opening ?? 60000) : accountId === CASH_ACCOUNT_ID ? 0 : zl(1442) })),
    ...accounts.map((accountId) => balanceSchema.parse({ ...base(), date: '2026-12-22', accountId, kind: 'confirmation', amount: 0 }))
  ])
  const status: FolderStatus = { dataDir: `/dane-k10-${++folder}`, available: true, readOnly: !!w.readOnly, readOnlyReason: w.readOnly ? 'Tylko do odczytu.' : null, folderSchemaVersion: 1, appSchemaVersion: 1, otherMachines: [], migratedFrom: null, backupPath: null }
  data.applySnapshot({ fi, records: records as unknown as Snapshot['records'], problems: [], conflicts: [], status, loadMs: 0 })
  useIctj.setState({ snap: w.entries ? { ...EMPTY_ICTJ, dir: '/ictj', status: 'ok', entries: w.entries, readAt: '2026-12-23T08:00:00.000Z' } : EMPTY_ICTJ })
  useDuplicatesKnown.setState(null)
  ui.useUi.setState({ toasts: [] })
}

/** The list as the screens read it now – the computer's, or the phone's. */
function list(phone = false): Matters {
  let out: Matters | null = null
  const Probe = () => {
    out = useMatters()
    return null
  }
  renderToStaticMarkup(createElement(CompactContext.Provider, { value: phone }, createElement(Probe)))
  return out!
}
const row = (kind: Matter['kind'], phone = false): Matter => {
  const found = list(phone).rows.find((m) => m.kind === kind)
  if (!found) throw new Error(`no row of ${kind}: ${list(phone).rows.map((m) => `${m.kind} ${m.name}`).join(', ')}`)
  return found
}
const windows = { pairs: vi.fn(), cover: vi.fn() }
const labels = (m: Matter) => {
  const b = matterButtons(m)
  return [b.shown.map((x) => x.label), b.more.map((x) => x.label)]
}
/** Clicks a button of the row by its words. */
function click(m: Matter, label: string): unknown {
  const b = matterButtons(m)
  const found = [...b.shown, ...b.more].find((x) => x.label === label)
  if (!found) throw new Error(`no „${label}” in ${JSON.stringify(labels(m))}`)
  return found.run(windows)
}
const toasts = () => ui.useUi.getState().toasts
/** Without the thousands' separators (no-break spaces). */
const plain = (text: string) => text.replace(/(\d)\s(?=\d{3})/g, '$1')
const said = () => plain(toasts().at(-1)!.text)
const undo = () => toasts().find((t) => t.action?.label === 'Cofnij')!.action!.run()
const records = <C extends 'transactions' | 'containers' | 'dockings' | 'scheduled' | 'months' | 'loans' | 'balances'>(c: C) => Object.values(data.useData.getState().records[c]).map((e) => e.record)
const txOf = (id: string) => data.useData.getState().records.transactions[id]?.record
/** Everything the user would lose or gain, to compare before and after. */
const money = () => JSON.stringify([records('transactions'), records('dockings')].map((l) => l.map(({ updatedAt: _u, updatedBy: _b, ...r }) => r).sort((a, b) => (a.id < b.id ? -1 : 1))))
const GONE = 'Ta sprawa zmieniła się przed chwilą – nic nie zapisano.'

/** „Cofnij” of the last toast; `next` clicked before the disk answers the deletion of a `collection` file, then its answer. */
const beforeTheDisk = async (collection: string, next: () => unknown, refusal?: string) => {
  let answer: (() => void) | null = null
  const held = () => new Promise<void>((resolve, reject) => (answer = refusal ? () => reject(new Error(refusal)) : resolve))
  api.deleteRecord.mockImplementation((c: string) => (c === collection && !answer ? held() : Promise.resolve()))
  try {
    toasts().at(-1)!.action!.run()
    await vi.waitFor(() => expect(answer).not.toBeNull())
    expect(next()).not.toBe(false)
    answer!()
    for (let i = 0; i < 20; i++) await Promise.resolve()
  } finally {
    api.deleteRecord.mockImplementation(async () => undefined)
  }
}

/** Ctrl+$, as the window does it. */
function hideAmounts(on: boolean): void {
  useMachine.setState((s) => ({ prefs: { ...s.prefs, hideAmounts: on } }))
  setAmountsHidden(on)
}

beforeEach(() => {
  vi.setSystemTime(NOW)
  hideAmounts(false)
  windows.pairs.mockClear()
  windows.cover.mockClear()
})

describe('zaległa opłata: „Zapłacone dziś”, „Połącz”, odpowiedzi „anulowana?” w jednym wierszu', () => {
  const phone = fee('Telefon', 45, 15)
  const world = (over: World = {}) => open({ containers: [phone], transactions: paid(phone, '2026-10'), ...over })

  it('dwa terminy: dwie płatności z dzisiejszą datą, jeden toast i jedno „Cofnij”', () => {
    world()
    const m = row('fees')
    expect(labels(m)).toEqual([['Zapłacone dziś', 'Zrezygnowano'], ['Zapłacone poza budżetem', 'Płacę dalej', 'Pokaż w Stałych kosztach']])
    const before = money()
    const was = records('transactions').length
    expect(click(m, 'Zapłacone dziś')).toBe(true)
    const added = records('transactions').filter((t) => t.date === TODAY)
    expect(added.map((t) => [t.amount, t.containerId, t.accountId])).toEqual([
      [-4500, phone.id, MBANK_ACCOUNT_ID],
      [-4500, phone.id, MBANK_ACCOUNT_ID]
    ])
    expect(list().rows).toEqual([])
    expect(toasts().map((t) => t.text)).toEqual(['Zapisano 2 płatności: Telefon, razem 90,00 zł (dziś).'])
    undo()
    expect(records('transactions')).toHaveLength(was)
    expect(money()).toBe(before)
    expect(list().count).toBe(1)
  })

  it('„Cofnij” zostawia płatność zmienioną od tego czasu, a drugą zabiera', () => {
    world()
    click(row('fees'), 'Zapłacone dziś')
    const [first, second] = records('transactions').filter((t) => t.date === TODAY)
    data.updateRecord('transactions', first!.id, (t) => ({ ...t, note: 'sprawdzona' }))
    undo()
    expect([!!txOf(first!.id), !!txOf(second!.id)]).toEqual([true, false])
    expect(said()).toBe('Cofnięte płatności: 1; zmienione od tego czasu zostają, jak są: 1.')
  })

  it('wydatek o tej samej kwocie pod inną nazwą: „Połącz” zamiast drugiej płatności, z „Cofnij”', () => {
    const rent = fee('Czynsz', 1450, 5)
    const found = op('2026-12-07', -1450, { counterparty: 'JAN KOWALSKI', categoryId: defaultCategoryId(2) })
    open({ envelopes: { [defaultCategoryId(1)]: 3100, [defaultCategoryId(2)]: 2000 }, containers: [rent], transactions: [...paid(rent, '2026-11'), found] })
    const m = row('fees')
    expect(m.also).toEqual(['w budżecie jest JAN KOWALSKI, 07.12, ta sama kwota'])
    expect(labels(m)).toEqual([['Połącz'], ['Zapłacone dziś', 'Pokaż w Stałych kosztach']])
    const was = records('transactions').length
    click(m, 'Połącz')
    expect(txOf(found.id)!.containerId).toBe(rent.id)
    expect(records('transactions')).toHaveLength(was)
    expect(list().rows).toEqual([])
    expect(said()).toBe('Połączono z opłatą Czynsz: wydatek 1450,00 zł z 07.12.2026.')
    undo()
    expect(txOf(found.id)!.containerId).toBeNull()
    expect(list().count).toBe(1)
  })

  it('przy imporcie padło „Nie” (to nie ta opłata): wiersz tego wydatku nie proponuje', () => {
    const rent = fee('Czynsz', 1450, 5)
    const found = op('2026-12-07', -1450, { counterparty: 'JAN KOWALSKI' })
    open({ containers: [rent], transactions: [...paid(rent, '2026-11'), found] })
    expect(row('fees').also).toHaveLength(1)
    data.updateSettings((f) => ({ ...f, settings: { ...f.settings, import: { ...f.settings.import, notDuplicates: { [feePayeeKey(rent.id, 'Jan Kowalski')]: '2026-12-08T10:00:00.000Z' } } } }))
    const m = row('fees')
    expect(m.also).toEqual([])
    expect(labels(m)).toEqual([['Zapłacone dziś'], ['Pokaż w Stałych kosztach']])
  })

  it('wydatek połączony już gdzie indziej albo usunięty: nic nie jest zapisane i jest o tym słowo', () => {
    const rent = fee('Czynsz', 1450, 5)
    const other = fee('Garaż', 1450, 28)
    const found = op('2026-12-07', -1450, { counterparty: 'JAN KOWALSKI' })
    open({ containers: [rent, other], transactions: [...paid(rent, '2026-11'), ...paid(other, '2026-11'), found] })
    const m = row('fees')
    data.updateRecord('transactions', found.id, (t) => ({ ...t, containerId: other.id }))
    const before = money()
    expect(click(m, 'Połącz')).toBe(false)
    expect(money()).toBe(before)
    expect(said()).toBe('Ten wydatek zmienił się przed chwilą – nic nie połączono.')
  })

  it('„Zrezygnowano” zamyka cały wiersz; „Płacę dalej” zostawia termin tego miesiąca do zapłaty (T375)', () => {
    world()
    click(row('fees'), 'Zrezygnowano')
    expect(records('containers')[0]!.archived).toBe(true)
    expect(list().rows).toEqual([])
    undo()
    expect(records('containers')[0]!.archived).toBe(false)
    ui.useUi.setState({ toasts: [] })
    click(row('fees'), 'Płacę dalej')
    expect(list().rows.map((m) => [m.name, m.amount, m.detail])).toEqual([['Telefon', 4500, 'termin minął 15.12']])
    undo()
    expect(row('fees').amount).toBe(9000)
  })

  it('„Zapłacone poza budżetem” zamyka terminy wcześniejszych miesięcy bez operacji; „Cofnij” je przywraca', () => {
    world()
    const was = records('transactions').length
    click(row('fees'), 'Zapłacone poza budżetem')
    expect(records('transactions')).toHaveLength(was)
    expect(list().rows.map((m) => [m.name, m.amount, m.detail])).toEqual([['Telefon', 4500, 'termin minął 15.12']])
    undo()
    expect(row('fees').amount).toBe(9000)
  })

  it('opłata usunięta w międzyczasie: słowo, nic nie zapisane', () => {
    world()
    const m = row('fees')
    void data.deleteOrSay('containers', phone.id)
    const { containers } = data.useData.getState().records
    data.useData.setState((s) => ({ records: { ...s.records, containers: Object.fromEntries(Object.entries(containers).filter(([id]) => id !== phone.id)) } }))
    const before = money()
    for (const label of ['Zapłacone dziś', 'Zrezygnowano', 'Płacę dalej', 'Zapłacone poza budżetem']) expect(click(m, label), label).toBe(false)
    expect(money()).toBe(before)
    expect(said()).toBe(GONE)
  })

  it('opłata zapisana przez nowszą wersję aplikacji: powód zamiast „zapisano”', () => {
    world({ newer: [phone.id] })
    expect(click(row('fees'), 'Zrezygnowano')).toBe(false)
    expect(records('containers')[0]!.archived).toBe(false)
    expect(toasts().map((t) => t.kind)).toEqual(['error'])
  })
})

describe('A2: „Podziel” w wierszu wpływu z XTB', () => {
  const inflow = op('2026-12-22', 2500, { kind: 'trading', counterparty: 'XTB S.A.' })
  const payout: IctjEntry = { id: '01K9K10ICTJ000000000000001', kind: 'withdrawal', date: '2026-12-21', amount: zl(2500), pool: 'current', note: '', updatedAt: null }

  it('pewna para: jeden klik zapisuje podział z wiersza, bez okna; „Cofnij” go zabiera', () => {
    open({ transactions: [inflow], entries: [payout] })
    const m = row('dock')
    expect(plain(m.detail)).toBe('22.12: 2500,00 zł do bufora')
    expect(labels(m)).toEqual([['Podziel', 'Inaczej…'], []])
    const before = money()
    expect(click(m, 'Podziel')).toBe(true)
    expect(records('dockings').map((d) => [d.transactionId, d.ictjEntryId, d.pool, d.split, d.countedFrom])).toEqual([[inflow.id, payout.id, 'current', null, inflow.createdAt]])
    expect(list().rows).toEqual([])
    expect(said()).toMatch(/^Podzielono 2500,00 zł/)
    undo()
    expect(records('dockings')).toEqual([])
    expect(money()).toBe(before)
    expect(list().count).toBe(1)
  })

  it('podział zmieniony od tego czasu: „Cofnij” go nie zabiera i mówi to', () => {
    open({ transactions: [inflow], entries: [payout] })
    click(row('dock'), 'Podziel')
    const [docking] = records('dockings')
    data.updateRecord('dockings', docking!.id, (d) => ({ ...d, split: { shields: zl(2000), hull: zl(500), goals: {}, taxHold: 0 } }))
    undo()
    expect(records('dockings')).toHaveLength(1)
    expect(said()).toMatch(/zmieniło się od tego czasu/)
  })

  it('wpis zmieniony w ICTTJ, zanim padł klik: nic nie zapisane', () => {
    open({ transactions: [inflow], entries: [payout] })
    const m = row('dock')
    useIctj.setState({ snap: { ...EMPTY_ICTJ, dir: '/ictj', status: 'ok', entries: [{ ...payout, amount: zl(1000) }], readAt: null } })
    expect(click(m, 'Podziel')).toBe(false)
    expect(records('dockings')).toEqual([])
    expect(said()).toBe(GONE)
  })

  it('bez wpisu w ICTTJ i bez jego folderu: tylko okno, żadnego zapisu z wiersza', () => {
    open({ transactions: [inflow] })
    expect(labels(row('dock'))).toEqual([['Podziel'], []])
    expect(matterButtons(row('dock')).shown[0]!.writes).toBeFalsy()
  })
})

describe('przekroczona koperta: „Pokryj z …”', () => {
  const [HOME, CAR] = [defaultCategoryId(2), defaultCategoryId(3)]
  const world = () => open({ envelopes: { [defaultCategoryId(1)]: 3100, [HOME]: 250, [CAR]: 400 }, transactions: [op('2026-12-10', -380, { categoryId: HOME })] })

  it('przenosi limit z pierwszej koperty z zapasem; „Cofnij” oddaje oba limity', () => {
    world()
    const m = row('alarm')
    const cover = m.cover!
    expect([cover.amount, cover.to]).toEqual([zl(130), HOME])
    expect(labels(m)[0]).toEqual([`Pokryj z ${cover.fromName}`, 'Inna koperta'])
    expect(m.group).toBe('warn')
    const limits = () => [HOME, cover.from].map((id) => fleet.fleetNow()!.envelopes.find((e) => e.categoryId === id)!.limit)
    expect(limits()).toEqual([zl(250), zl(400)])
    expect(click(m, `Pokryj z ${cover.fromName}`)).toBe(true)
    expect(limits()).toEqual([zl(380), zl(270)])
    expect(list().rows).toEqual([])
    undo()
    expect(limits()).toEqual([zl(250), zl(400)])
    expect(list().rows).toHaveLength(1)
  })

  it('przekroczenie zmieniło się od narysowania wiersza: nic nie zapisane', () => {
    world()
    const m = row('alarm')
    data.addRecord('transactions', op('2026-12-20', -40, { categoryId: HOME }))
    const months = records('months').length
    expect(click(m, `Pokryj z ${m.cover!.fromName}`)).toBe(false)
    expect(records('months')).toHaveLength(months)
    expect(said()).toBe(GONE)
  })

  it('„Inna koperta” otwiera okno wyboru dla tej koperty', () => {
    world()
    click(row('alarm'), 'Inna koperta')
    expect(windows.cover).toHaveBeenCalledWith(HOME)
  })
})

describe('korekty, plan, raty, duplikaty, zwroty', () => {
  it('„Wyjaśniona”: korekta zostaje, sprawa znika, „Cofnij” ją przywraca', () => {
    const c = op('2026-12-20', -3.2, { kind: 'correction' })
    open({ transactions: [c] })
    const m = row('correction')
    expect([m.name, m.amount, m.detail]).toEqual(['Korekta salda', -320, 'mBank, 20.12, do wyjaśnienia'])
    click(m, 'Wyjaśniona')
    expect([txOf(c.id)!.explained, txOf(c.id)!.amount]).toEqual([true, -320])
    expect(list().rows).toEqual([])
    undo()
    expect(txOf(c.id)!.explained).toBeUndefined()
    expect(list().count).toBe(1)
  })

  it('pozycja planowana po terminie: „Wykonaj teraz” zapisuje ją dziś, drugi klik na starym wierszu nic nie dopisuje', () => {
    const plan = scheduledSchema.parse({ ...base(), name: 'Zaliczka dentysta', date: '2026-12-21', amount: -zl(80), yearly: false, accountId: MBANK_ACCOUNT_ID, categoryId: defaultCategoryId(1, 1), counterparty: '', remind: [], note: '' })
    open({ scheduled: [plan] })
    const m = row('plan')
    expect(labels(m)).toEqual([['Wykonaj teraz', 'Odhacz'], ['Pokaż w Nadchodzących']])
    const before = money()
    click(m, 'Wykonaj teraz')
    expect(records('transactions').filter((t) => t.date === TODAY).map((t) => [t.title, t.amount])).toEqual([['Zaliczka dentysta', -zl(80)]])
    expect(list().rows).toEqual([])
    expect(click(m, 'Wykonaj teraz')).toBe(false)
    expect(click(m, 'Odhacz')).toBe(false)
    expect(records('transactions').filter((t) => t.date === TODAY)).toHaveLength(1)
    toasts().find((t) => t.text.startsWith('Zapisano operację'))!.action!.run()
    expect(money()).toBe(before)
    expect(list().count).toBe(1)
  })

  it('zaległa rata pożyczki: „Wykonaj teraz” zapisuje kwotę z wiersza raz', () => {
    const loan = loanSchema.parse({ ...base(), name: 'Kredyt', direction: 'taken', amount: zl(1200), date: '2026-05-10', schedule: MONTHS.slice(1).map((m) => ({ id: nextId(), date: `${m}-15`, amount: zl(100) })), note: '' })
    const back = MONTHS.slice(1, -1).map((m) => op(`${m}-15`, -100, { kind: 'loan', loanId: loan.id }))
    open({ loans: [loan], transactions: back })
    const m = row('loan')
    expect([m.amount, labels(m)[0]]).toEqual([zl(100), ['Wykonaj teraz', 'Pokaż']])
    expect(click(m, 'Wykonaj teraz')).toBe(true)
    expect(records('transactions').filter((t) => t.date === TODAY && t.loanId === loan.id).map((t) => t.amount)).toEqual([-zl(100)])
    expect(list().rows).toEqual([])
    expect(click(m, 'Wykonaj teraz')).toBe(false)
    expect(records('transactions').filter((t) => t.date === TODAY)).toHaveLength(1)
  })

  it('możliwy duplikat: „Dwie różne” i „Ta sama, scal”, oba z „Cofnij”', async () => {
    const hand = op('2026-12-18', -156.7, { counterparty: 'Lidl', categoryId: defaultCategoryId(1, 1) })
    const bank = op('2026-12-18', -156.7, { counterparty: 'LIDL WARSZAWA', categoryId: defaultCategoryId(1, 1), bank: { key: 'lidl-1812', source: 'lista', importedAt: '2026-12-22T10:00:00.000Z', counterparty: 'LIDL WARSZAWA', title: 'LIDL WARSZAWA' } as never })
    open({ transactions: [hand, bank] })
    const groups = findDuplicates(data.listOf(data.useData.getState().records.transactions), [])
    expect(groups).toHaveLength(1)
    useDuplicatesKnown.setState({ groups, dir: data.useData.getState().status!.dataDir })
    const m = row('duplicates')
    expect([m.name, m.detail, m.also]).toEqual(['Możliwy duplikat: Lidl', '18.12, wpis ręczny', ['LIDL WARSZAWA 156,70 zł, 18.12, z banku']])
    expect(labels(m)).toEqual([['Ta sama, scal', 'Dwie różne'], ['Wszystkie możliwe duplikaty']])
    click(m, 'Dwie różne')
    expect(list().rows).toEqual([])
    undo()
    expect(list().rows.map((r) => r.kind)).toEqual(['duplicates'])
    ui.useUi.setState({ toasts: [] })
    await click(row('duplicates'), 'Ta sama, scal')
    expect([!!txOf(hand.id), !!txOf(bank.id)].filter(Boolean)).toHaveLength(1)
    expect(list().rows).toEqual([])
    // The stale row answers nothing more.
    expect(await click(m, 'Ta sama, scal')).toBe(false)
  })

  it('możliwy duplikat, w którym po policzeniu listy zmieniono kategorię: „Ta sama, scal” nic nie scala, wiersz prosi o sprawdzenie', async () => {
    const hand = op('2026-12-18', -156.7, { counterparty: 'Lidl' })
    const bank = op('2026-12-18', -156.7, { counterparty: 'LIDL WARSZAWA', categoryId: defaultCategoryId(1, 1), bank: { key: 'lidl-1812', source: 'lista', importedAt: '2026-12-22T10:00:00.000Z', counterparty: 'LIDL WARSZAWA', title: 'LIDL WARSZAWA' } as never })
    open({ transactions: [hand, bank] })
    useDuplicatesKnown.setState({ groups: findDuplicates(data.listOf(data.useData.getState().records.transactions), []), dir: data.useData.getState().status!.dataDir })
    const m = row('duplicates')
    expect(labels(m)[0]).toEqual(['Ta sama, scal', 'Dwie różne'])
    data.updateRecord('transactions', hand.id, (t) => ({ ...t, categoryId: defaultCategoryId(2, 1) }))
    expect(labels(row('duplicates'))[0]).toEqual(['Ta sama, scal', 'Dwie różne'])
    expect(await click(m, 'Ta sama, scal')).toBe(false)
    expect([txOf(hand.id)?.categoryId, txOf(bank.id)?.categoryId]).toEqual([defaultCategoryId(2, 1), defaultCategoryId(1, 1)])
    await vi.waitFor(() => expect(labels(row('duplicates'))[0]).toEqual(['Sprawdź', 'Dwie różne']))
  })

  it('wątpliwy duplikat (panel go nie zaznacza): „Sprawdź” zamiast „Ta sama, scal”, a scalenie wprost odmawia ze słowem', async () => {
    const rent = fee('Czynsz', 1450, 5)
    const bank = (key: string, counterparty: string) => ({ key, source: 'lista', importedAt: '2026-12-22T10:00:00.000Z', counterparty, title: counterparty }) as never
    // The same amount under another name two days apart; the fee's payment typed by hand and one of the bank's two weeks before it.
    const doubtful: Array<[string, Transaction[]]> = [
      ['Prezent', [op('2026-12-16', -156.7, { counterparty: 'Prezent' }), op('2026-12-18', -156.7, { counterparty: 'ALLEGRO', bank: bank('all-1812', 'ALLEGRO') })]],
      ['Czynsz', [op('2026-12-21', -1450, { counterparty: 'Czynsz', containerId: rent.id }), op('2026-12-07', -1450, { counterparty: 'JAN KOWALSKI', bank: bank('jan-0712', 'JAN KOWALSKI') })]]
    ]
    for (const [name, pair] of doubtful) {
      open({ containers: [rent], transactions: [...paid(rent, '2026-11'), ...pair] })
      const groups = findDuplicates(records('transactions'), [], {}, undefined, { containers: [rent], start: START })
      expect(groups.map((g) => [g.ask, g.conflict, g.accountUnsure]), name).toEqual([[true, false, undefined]])
      useDuplicatesKnown.setState({ groups, dir: data.useData.getState().status!.dataDir })
      const m = row('duplicates')
      expect([m.name, labels(m)]).toEqual([`Możliwy duplikat: ${name}`, [['Sprawdź', 'Dwie różne'], []]])
      const before = money()
      expect(await mergeDuplicateGroup(m.ref!)).toBe(false)
      expect(money()).toBe(before)
      expect(said()).toBe('Nie ma pewności, że to ta sama operacja – nic nie scalono. Porównaj je przyciskiem „Sprawdź”.')
    }
  })

  it('folder tylko do odczytu: żaden przycisk nic nie zapisuje', () => {
    const rent = fee('Czynsz', 1450, 5)
    const c = op('2026-12-20', -3.2, { kind: 'correction' })
    open({ containers: [rent], transactions: [...paid(rent, '2026-11'), c], readOnly: true })
    const before = money()
    for (const m of list().rows) {
      const b = matterButtons(m)
      for (const x of [...b.shown, ...b.more]) if (x.writes) void x.run(windows)
    }
    expect(money()).toBe(before)
    expect(records('containers')[0]!.archived).toBe(false)
    expect(api.saveRecord).not.toHaveBeenCalledWith('transactions', expect.objectContaining({ explained: true }))
  })

  it('ukryte kwoty: przyciski i podpowiedzi ich nie zdradzają', () => {
    const phone = fee('Telefon', 45, 15)
    const rent = fee('Czynsz', 1450, 5)
    open({
      containers: [phone, rent],
      envelopes: { [defaultCategoryId(1)]: 3100, [defaultCategoryId(2)]: 250, [defaultCategoryId(3)]: 400 },
      transactions: [...paid(phone, '2026-10'), ...paid(rent, '2026-11'), op('2026-12-07', -1450, { counterparty: 'JAN KOWALSKI' }), op('2026-12-10', -380, { categoryId: defaultCategoryId(2) }), op('2026-12-22', 2500, { kind: 'trading', counterparty: 'XTB S.A.' })],
      entries: [{ id: '01K9K10ICTJ000000000000002', kind: 'withdrawal', date: '2026-12-21', amount: zl(2500), pool: 'current', note: '', updatedAt: null }]
    })
    hideAmounts(true)
    const rows = list().rows
    expect(rows.map((m) => m.kind)).toEqual(expect.arrayContaining(['fees', 'dock', 'alarm']))
    for (const m of rows) {
      const b = matterButtons(m)
      for (const text of [m.name, m.detail, m.said, ...m.also, ...[...b.shown, ...b.more].flatMap((x) => [x.label, x.hint ?? ''])]) expect(text).not.toMatch(/\d,\d\d/)
    }
  })
})

describe('usterka: na telefonie brakowało przycisków komputera', () => {
  const tata: HouseholdMember = { id: TATA, name: 'Tata', bankNames: [], inflow: 'income', archived: false, via: null, opening: { owed: 0, deposit: 0 } }

  it('te same wiersze i przyciski – także „Zapłacone poza budżetem” przy opłacie i „Rozlicz” przy długu', () => {
    const phone = fee('Telefon', 45, 15)
    open({
      containers: [phone],
      members: [tata],
      transactions: [...paid(phone, '2026-10'), op('2026-11-21', -480, { counterparty: 'IKEA', refundable: true, memberId: TATA, categoryId: defaultCategoryId(2) }), op('2026-12-20', -3.2, { kind: 'correction' })],
      entries: []
    })
    const both = [false, true].map((phoneApp) => list(phoneApp).rows.map((m) => [m.kind, m.name, ...labels(m)]))
    expect(both[1]).toEqual(both[0])
    const of = (kind: string) => both[1]!.find((r) => r[0] === kind)!
    expect(of('fees')[3]).toContain('Zapłacone poza budżetem')
    expect(of('refunds')[3]).toContain('Rozlicz')
    expect(list(true).count).toBe(list().count)
  })

  it('telefon bez folderu ICTTJ: wpływ z XTB pod „Do wiadomości”, bez przycisku i poza licznikiem', () => {
    open({ transactions: [op('2026-12-22', 2500, { kind: 'trading', counterparty: 'XTB S.A.' })] })
    expect(list().rows.map((m) => m.kind)).toEqual(['dock'])
    const there = list(true)
    expect([there.count, there.rows, there.info.map((m) => [m.kind, m.elsewhere, labels(m)])]).toEqual([0, [], [['dock', true, [[], []]]]])
    // With the folder read there the phone splits it as the computer does.
    useIctj.setState({ snap: { ...EMPTY_ICTJ, dir: '/ictj', status: 'ok', readAt: '2026-12-23T08:00:00.000Z' } })
    expect(list(true).rows.map((m) => m.kind)).toEqual(['dock'])
  })
})

describe('jeden wynik dla wszystkich ekranów', () => {
  it('ta sama lista, dopóki nic z jej danych się nie zmienia; zmiana ukrycia kwot pisze ją od nowa', () => {
    open({ containers: [fee('Czynsz', 1450, 5)] })
    const first = list()
    expect(list()).toBe(first)
    hideAmounts(true)
    expect(list()).not.toBe(first)
  })

  it('duplikaty z ostatniego liczenia: usunięta operacja i para „dwie różne” znikają bez nowego liczenia', () => {
    const pair = (n: number) => [op(`2026-12-1${n}`, -10 - n, { counterparty: `SKLEP ${n}` }), op(`2026-12-1${n}`, -10 - n, { counterparty: `Sklep ${n}` })] as const
    const [a, b] = [pair(1), pair(2)]
    open({ transactions: [...a, ...b] })
    const group = (p: readonly [Transaction, Transaction], key: string) => ({ key, kind: 'hand' as const, keep: p[0].id, remove: [p[1].id], conflict: false }) as never
    useDuplicatesKnown.setState({ groups: [group(a, 'A'), group(b, 'B')], dir: data.useData.getState().status!.dataDir })
    expect(list().rows.filter((m) => m.kind === 'duplicates').map((m) => m.ref)).toEqual(['A', 'B'])
    data.useData.setState((s) => ({ records: { ...s.records, transactions: Object.fromEntries(Object.entries(s.records.transactions).filter(([id]) => id !== a[1].id)) } }))
    expect(list().rows.filter((m) => m.kind === 'duplicates').map((m) => m.ref)).toEqual(['B'])
    data.updateSettings((f) => ({ ...f, settings: { ...f.settings, import: { ...f.settings.import, notDuplicates: { B: '2026-12-23T09:00:00.000Z' } } } }))
    expect(list().rows.filter((m) => m.kind === 'duplicates')).toEqual([])
  })

  it('wpływ na Portfel XTB bez wpisu w ICTTJ nie jest pewną parą (konto maklerskie zostaje w ICTTJ)', () => {
    open({ transactions: [op('2026-12-22', 2500, { kind: 'trading', counterparty: 'XTB', accountId: XTB_WALLET_ACCOUNT_ID })], entries: [] })
    for (const m of list().rows.filter((x) => x.kind === 'dock')) expect(m.split).toBeUndefined()
  })
})

// The review of the group (p1): „Zapłacone dziś” 2 000 zł, then the balance confirmed with it, then „Cofnij” of the first
// toast – the payment went and the confirmed balance was off by it without a word.
describe('„Cofnij” operacji dodanej jednym kliknięciem, gdy saldo konta potwierdzono już z nią', () => {
  const tata: HouseholdMember = { id: TATA, name: 'Tata', bankNames: [], inflow: 'income', archived: false, via: null, opening: { owed: 0, deposit: 0 } }
  const [rent, phone] = [fee('Czynsz', 2000, 5), fee('Telefon', 45, 15)]
  const plan = scheduledSchema.parse({ ...base(), name: 'Zaliczka dentysta', date: '2026-12-21', amount: -zl(80), yearly: false, accountId: MBANK_ACCOUNT_ID, categoryId: defaultCategoryId(1, 1), counterparty: '', remind: [], note: '' })
  const loan = loanSchema.parse({ ...base(), name: 'Kredyt', direction: 'taken', amount: zl(100), date: '2026-12-01', accountId: MBANK_ACCOUNT_ID, schedule: [{ id: nextId(), date: '2026-12-15', amount: zl(100) }], note: '' })
  const short = { accountId: MBANK_ACCOUNT_ID, name: 'mBank', balance: 0, low: { date: '2026-12-28', amount: -zl(100) }, short: { date: '2026-12-28', amount: zl(100), cause: 'Czynsz' }, source: { accountId: XTB_WALLET_ACCOUNT_ID, name: 'Portfel XTB' }, moves: [] }
  const newLoan = { direction: 'taken' as const, name: 'Rower', counterparty: 'Marek', amount: zl(300), total: zl(300), date: TODAY, accountId: MBANK_ACCOUNT_ID, installments: 3, firstDue: '2027-01-15', withOperation: true }
  const WALLET: IctjEntry = { id: '01K9K10ICTJ000000000000003', kind: 'withdrawal', date: '2026-12-21', amount: zl(700), pool: 'current', note: '', updatedAt: null }
  const ONE = 'Nic nie cofnięto – saldo konta z tego dnia jest już potwierdzone. Popraw ten wpis w Operacjach.'
  const later = (minutes: number) => vi.setSystemTime(new Date(NOW.getTime() + minutes * 60_000))
  /** „Zgadza się” of the account as it is now. */
  const confirm = (accountId: string) => expect(confirmShown(accountId, balanceAt(accountId, TODAY, records('transactions'), records('balances')), 'Konto')).toBe('done')
  /** Everything the actions below write. */
  const all = () => JSON.stringify((['transactions', 'dockings', 'scheduled', 'loans', 'containers'] as const).map((c) => (records(c) as { id: string; updatedAt: string }[]).map(({ updatedAt: _u, ...r }) => r).sort((a, b) => (a.id < b.id ? -1 : 1))))

  const cases: Array<[string, World, () => unknown, string, string]> = [
    ['„Zapłacone dziś”', { containers: [rent], transactions: paid(rent, '2026-11') }, () => click(row('fees'), 'Zapłacone dziś'), MBANK_ACCOUNT_ID, ONE],
    ['„Zapłacone dziś” dwóch terminów', { containers: [phone], transactions: paid(phone, '2026-10') }, () => click(row('fees'), 'Zapłacone dziś'), MBANK_ACCOUNT_ID, ONE.replace('ten wpis', 'te wpisy')],
    ['pieniądze oddane gotówką', { members: [tata], transactions: [op('2026-11-21', -480, { counterparty: 'IKEA', refundable: true, memberId: TATA })] }, () => household.repayDebtInCash(TATA, zl(480)), CASH_ACCOUNT_ID, ONE],
    ['rata pożyczki', { loans: [loan] }, () => click(row('loan'), 'Wykonaj teraz'), MBANK_ACCOUNT_ID, ONE],
    ['pozycja planowana', { scheduled: [plan] }, () => click(row('plan'), 'Wykonaj teraz'), MBANK_ACCOUNT_ID, ONE],
    ['przelew na płatność, konto obciążone', {}, () => radar.planTransfer(short), XTB_WALLET_ACCOUNT_ID, ONE],
    ['przelew na płatność, konto zasilone', {}, () => radar.planTransfer(short), MBANK_ACCOUNT_ID, ONE],
    ['nowa pożyczka z operacją', {}, () => radar.addLoan(newLoan), MBANK_ACCOUNT_ID, ONE],
    ['podział wypłaty z operacją na Portfelu XTB', { entries: [WALLET] }, () => dockDelivery(deliveriesNow()[0]!, null), XTB_WALLET_ACCOUNT_ID, 'Nic nie cofnięto – saldo Portfela XTB z tego dnia jest już potwierdzone. Podział cofniesz w jego oknie („Cofnij podział”).']
  ]
  it.each(cases)('%s: potwierdzone po niej – zostaje ze słowem; potwierdzone przed nią – „Cofnij” jak zawsze', async (_name, world, act, accountId, words) => {
    open(world)
    const before = all()
    confirm(accountId)
    later(1)
    expect(act()).not.toBe(false)
    expect(all()).not.toBe(before)
    toasts().at(-1)!.action!.run()
    await vi.waitFor(() => expect(all()).toBe(before))

    open(world)
    expect(act()).not.toBe(false)
    const back = toasts().at(-1)!.action!.run
    later(2)
    confirm(accountId)
    const after = all()
    back()
    for (let i = 0; i < 20; i++) await Promise.resolve()
    expect(all()).toBe(after)
    expect(said()).toBe(words)
  })

  // A file held by another program (B9): its record comes back – the rest of the same „Cofnij” with it, never a half.
  const halves: Array<[string, string, World, () => unknown]> = [
    ['pozycja planowana', 'transactions', { scheduled: [plan] }, () => click(row('plan'), 'Wykonaj teraz')],
    ['podział, plik podziału', 'dockings', { entries: [WALLET] }, () => dockDelivery(deliveriesNow()[0]!, null)],
    ['podział, plik operacji', 'transactions', { entries: [WALLET] }, () => dockDelivery(deliveriesNow()[0]!, null)],
    ['podział wpływu wpisanego ręcznie', 'dockings', { entries: [WALLET], transactions: [op('2026-12-21', 700, { kind: 'income', accountId: XTB_WALLET_ACCOUNT_ID, counterparty: 'Przelew' })] }, () => dockDelivery(deliveriesNow()[0]!, null)],
    // Another computer wrote its operation (B17) and OneDrive has not brought its split yet: never this „Cofnij”'s.
    ['podział, operacja z drugiego komputera', 'dockings', { entries: [WALLET], transactions: [op('2026-12-21', 700, { id: walletOperationId(WALLET.id), kind: 'trading', accountId: XTB_WALLET_ACCOUNT_ID, counterparty: 'XTB' })] }, () => dockDelivery(deliveriesNow()[0]!, null)]
  ]
  it.each(halves)('odmowa dysku w trakcie „Cofnij” (%s): wszystko zostaje, jak było', async (_name, collection, world, act) => {
    open(world)
    const before = all()
    act()
    const back = toasts().at(-1)!.action!.run
    const after = all()
    api.deleteRecord.mockImplementation(async (c: string) => {
      if (c === collection) throw new Error('Plik jest używany przez inny program.')
    })
    try {
      back()
      for (let i = 0; i < 20; i++) await Promise.resolve()
      expect(all()).toBe(after)
      expect(said()).toBe('Plik jest używany przez inny program.')
    } finally {
      api.deleteRecord.mockImplementation(async () => undefined)
    }
    back()
    await vi.waitFor(() => expect(all()).toBe(before))
  })

  /** What is there and what of it points to an operation in the folder. */
  const there = () => ({
    operations: records('transactions').map((t) => [t.id, t.kind]).sort(),
    days: records('scheduled').map((s) => Object.entries(s.done).flatMap(([date, id]) => (txOf(id) ? [date] : []))),
    splits: records('dockings').map((x) => [x.id, !!txOf(x.transactionId)])
  })
  const SPLITS = halves.filter(([name]) => name.startsWith('podział'))
  const WAITS = 'Cofanie tego podziału jeszcze trwa – podziel za chwilę.'
  /** Split again before the disk's answer: refused with a word. */
  const refusedAgain = (act: () => unknown) => () => {
    expect(act()).toBe(false)
    expect(said()).toBe(WAITS)
  }
  it.each(halves.filter((h) => !SPLITS.includes(h)))('drugi klik, zanim dysk odpowie na „Cofnij” (%s): zapisane znowu zostaje w całości, a jego „Cofnij” też cofa całość', async (_name, collection, world, act) => {
    open(world)
    const before = there()
    act()
    const after = there()
    await beforeTheDisk(collection, act)
    expect(there()).toEqual(after)
    toasts().at(-1)!.action!.run()
    for (let i = 0; i < 20; i++) await Promise.resolve()
    expect(there()).toEqual(before)
    // Both „Cofnij” before the disk's first answer.
    act()
    await beforeTheDisk(collection, () => {
      act()
      toasts().at(-1)!.action!.run()
    })
    expect(there()).toEqual(before)
  })

  it.each(SPLITS)('dzielone znowu, zanim dysk odpowie na „Cofnij” (%s): dopiero po nim, a „Cofnij” drugiego też cofa całość', async (_name, collection, world, act) => {
    open(world)
    const before = there()
    act()
    const after = there()
    await beforeTheDisk(collection, refusedAgain(act))
    expect(there()).toEqual(before)
    expect(act()).toBe(true)
    expect(there()).toEqual(after)
    toasts().at(-1)!.action!.run()
    for (let i = 0; i < 20; i++) await Promise.resolve()
    expect(there()).toEqual(before)
  })

  it('saldo Portfela XTB potwierdzone, zanim dysk odpowie na „Cofnij” podziału (albo odmówi): podział zostaje ze słowem, saldo się zgadza', async () => {
    for (const refusal of [undefined, 'Plik jest używany przez inny program.']) {
      open({ entries: [WALLET] })
      dockDelivery(deliveriesNow()[0]!, null)
      const after = there()
      await beforeTheDisk('dockings', () => confirm(XTB_WALLET_ACCOUNT_ID), refusal)
      expect(there()).toEqual(after)
      expect(said()).toBe(refusal ?? 'Nic nie cofnięto – saldo Portfela XTB z tego dnia jest już potwierdzone. Podział cofniesz w jego oknie („Cofnij podział”).')
      const confirmed = records('balances').filter((b) => b.accountId === XTB_WALLET_ACCOUNT_ID && b.date === TODAY)
      expect(confirmed.map((b) => b.amount)).toEqual([balanceAt(XTB_WALLET_ACCOUNT_ID, TODAY, records('transactions'), records('balances'))])
    }
  })

  it('operacja podziału poprawiona, zanim dysk odpowie na jego „Cofnij”: zostaje z podziałem, ze słowem', async () => {
    open({ entries: [WALLET] })
    dockDelivery(deliveriesNow()[0]!, null)
    const after = there()
    await beforeTheDisk('dockings', () => data.updateRecord('transactions', walletOperationId(WALLET.id), (t) => ({ ...t, note: 'poprawka' })))
    expect(there()).toEqual(after)
    expect(txOf(walletOperationId(WALLET.id))?.note).toBe('poprawka')
    expect(said()).toMatch(/^Nic nie cofnięto/)
  })

  it.each(['dockings', 'transactions'])('dzielone znowu inaczej, zanim dysk odmówi „Cofnij” (plik z %s): zostaje pierwszy podział ze swoją operacją', async (collection) => {
    open({ entries: [WALLET] })
    dockDelivery(deliveriesNow()[0]!, null)
    const after = money()
    later(1)
    await beforeTheDisk(collection, refusedAgain(() => dockDelivery(deliveriesNow()[0]!, { hull: zl(700), goals: {}, taxHold: 0 })), 'Plik jest używany przez inny program.')
    expect(money()).toBe(after)
  })

  // Two devices split the same payout: both splits have one id (B17), the other's comes while the disk is still asked.
  it.each([
    ['dockings', undefined],
    ['transactions', undefined],
    ['transactions', 'Plik jest używany przez inny program.']
  ])('podział z drugiego urządzenia, zanim dysk odpowie na „Cofnij” (plik z %s, odmowa: %s): zostaje on, ze swoją operacją', async (collection, refusal) => {
    open({ entries: [WALLET] })
    dockDelivery(deliveriesNow()[0]!, null)
    const mine = records('dockings')[0]!
    const theirs = { ...mine, split: { shields: 0, hull: zl(700), goals: {}, taxHold: 0 } }
    await beforeTheDisk(collection, () => data.addRecord('dockings', theirs), refusal)
    expect(records('dockings').map((x) => x.split)).toMatchObject([{ hull: zl(700) }])
    expect(txOf(theirs.transactionId)).toBeTruthy()
    expect(said()).toMatch(refusal ? /^Plik jest używany/ : /^Nic nie cofnięto/)
  })

  it('operacja podziału przestaje być wypłatą z XTB, zanim dysk odpowie na „Cofnij”: podział do niej nie wraca', async () => {
    open({ entries: [WALLET] })
    dockDelivery(deliveriesNow()[0]!, null)
    await beforeTheDisk('dockings', () => data.updateRecord('transactions', walletOperationId(WALLET.id), (t) => ({ ...t, kind: 'income' })))
    expect(records('dockings')).toEqual([])
    expect(txOf(walletOperationId(WALLET.id))?.kind).toBe('income')
    expect(said()).toMatch(/^Nic nie cofnięto/)
  })

  it('wpływ wpisany ręcznie poprawiony, zanim dysk odpowie na „Cofnij” jego podziału: poprawka zostaje, reszta jak przed podziałem', async () => {
    const typed = op('2026-12-21', 700, { kind: 'income', accountId: XTB_WALLET_ACCOUNT_ID, counterparty: 'Przelew', categoryId: null })
    open({ entries: [WALLET], transactions: [typed] })
    dockDelivery(deliveriesNow()[0]!, null)
    expect(txOf(typed.id)).toMatchObject({ kind: 'trading' })
    await beforeTheDisk('dockings', () => data.updateRecord('transactions', typed.id, (t) => ({ ...t, counterparty: 'XTB wypłata' })))
    expect(txOf(typed.id)).toMatchObject({ kind: 'income', counterparty: 'XTB wypłata' })
    expect(records('dockings')).toEqual([])
  })

  it('pozycja odhaczona, zanim dysk odpowie na „Cofnij” jej operacji: zostaje odhaczona', async () => {
    open({ scheduled: [plan] })
    click(row('plan'), 'Wykonaj teraz')
    await beforeTheDisk('transactions', () => click(row('plan'), 'Odhacz'))
    expect(records('scheduled')[0]!.done).toEqual({ '2026-12-21': '' })
    expect(records('transactions').filter((t) => t.date === TODAY)).toEqual([])
  })
})

// The review of the group (p1): one matter answered on the phone and on the computer before OneDrive brought the other's
// write – two payments after the sync, and no panel tells it (neither is the bank's).
describe('ta sama sprawa załatwiona na dwóch urządzeniach przed synchronizacją', () => {
  const tata: HouseholdMember = { id: TATA, name: 'Tata', bankNames: [], inflow: 'income', archived: false, via: null, opening: { owed: 0, deposit: 0 } }
  const [rent, phone] = [fee('Czynsz', 2000, 5), fee('Telefon', 45, 15)]
  const plan = scheduledSchema.parse({ ...base(), name: 'Zaliczka dentysta', date: '2026-12-21', amount: -zl(80), yearly: false, accountId: MBANK_ACCOUNT_ID, categoryId: defaultCategoryId(1, 1), counterparty: '', remind: [], note: '' })
  const loan = loanSchema.parse({ ...base(), name: 'Kredyt', direction: 'taken', amount: zl(200), date: '2026-11-01', accountId: MBANK_ACCOUNT_ID, schedule: ['2026-12-10', '2027-01-10'].map((date) => ({ id: nextId(), date, amount: zl(100) })), note: '' })
  const lent = loanSchema.parse({ ...base(), name: 'Pożyczka dla Ani', direction: 'given', amount: zl(600), date: '2026-12-01', accountId: MBANK_ACCOUNT_ID, note: '' })
  const ikea = op('2026-11-21', -480, { counterparty: 'IKEA', refundable: true, memberId: TATA })
  const loanNow = (id: string) => fleet.fleetNow()!.loans.find((l) => l.loan.id === id)!
  /** „Zapłacone (kwota, dziś)” of the due a payment today pays, as Stałe koszty shows it. */
  const payInFees = (c: Container) => {
    const s = cargoStatusesNow().find((x) => x.containerId === c.id && x.payToday)!
    return cargo.payContainer(c, s.amount, s.due)
  }
  /** Clicked here at that hour: what it added, in the order the fee's payments are counted. */
  const device = (world: World, act: () => unknown, minutes = 0): Transaction[] => {
    open(world)
    vi.setSystemTime(new Date(NOW.getTime() + minutes * 60_000))
    return doing(act)
  }
  const doing = (act: () => unknown): Transaction[] => {
    const was = new Set(records('transactions').map((t) => t.id))
    expect(act()).toBeTruthy()
    return records('transactions').filter((t) => !was.has(t.id)).sort((a, b) => (a.id < b.id ? -1 : 1))
  }
  /** What the folder keeps of them, without the moment of the click. */
  const kept = (list: readonly Transaction[]) => list.map(({ createdAt: _c, updatedAt: _u, time: _t, ...r }) => r)

  const cases: Array<[string, World, () => unknown, number]> = [
    ['„Zapłacone dziś”', { containers: [rent], transactions: paid(rent, '2026-11') }, () => click(row('fees'), 'Zapłacone dziś'), 1],
    ['„Zapłacone dziś” dwóch terminów', { containers: [phone], transactions: paid(phone, '2026-10') }, () => click(row('fees'), 'Zapłacone dziś'), 2],
    ['„Zapłacone” w Stałych kosztach', { containers: [phone], transactions: paid(phone, '2026-10') }, () => payInFees(phone), 1],
    ['pozycja planowana', { scheduled: [plan] }, () => click(row('plan'), 'Wykonaj teraz'), 1],
    ['zaległa rata', { loans: [loan] }, () => click(row('loan'), 'Wykonaj teraz'), 1],
    ['oddana pożyczka bez harmonogramu', { loans: [lent], transactions: [op('2026-12-01', -600, { kind: 'loan', loanId: lent.id })] }, () => radar.recordPayment(loanNow(lent.id), zl(600), TODAY), 1],
    ['cały dług oddany gotówką', { members: [tata], transactions: [ikea] }, () => household.repayDebtInCash(TATA, zl(480)), 1],
    ['część długu oddana gotówką', { members: [tata], transactions: [ikea] }, () => household.repayPartInCash(TATA, zl(200)), 1],
    ['jeden zakup oddany gotówką', { members: [tata], transactions: [ikea] }, () => household.repayInCash(ikea, TATA, zl(480)), 1]
  ]
  it.each(cases)('%s: na obu ten sam zapis, więc po synchronizacji jeden', (_name, world, act, n) => {
    const here = device(world, act)
    expect(here).toHaveLength(n)
    const there = device(world, act, 7)
    expect(kept(there)).toEqual(kept(here))
    expect(there[0]!.createdAt).not.toBe(here[0]!.createdAt)
  })

  it.each(cases)('%s: „Cofnij” i drugi klik – znowu ten sam zapis, raz', async (_name, world, act, n) => {
    const first = device(world, act)
    const before = records('transactions').length
    toasts().at(-1)!.action!.run()
    await vi.waitFor(() => expect(records('transactions')).toHaveLength(before - n))
    expect(doing(act).map((t) => t.id)).toEqual(first.map((t) => t.id))
    expect(records('transactions')).toHaveLength(before)
  })

  it.each(cases)('%s: drugi klik, zanim dysk odpowie na „Cofnij” (albo odmówi) – ten sam zapis, raz, i cofa się cały', async (_name, world, act, n) => {
    for (const refusal of [undefined, 'Plik jest używany przez inny program.']) {
      const first = device(world, act)
      const was = records('transactions').length - n
      await beforeTheDisk('transactions', act, refusal)
      expect(records('transactions')).toHaveLength(was + n)
      expect(kept(first.map((t) => txOf(t.id)!))).toEqual(kept(first))
      toasts().findLast((t) => t.action)!.action!.run()
      for (let i = 0; i < 20; i++) await Promise.resolve()
      expect(records('transactions')).toHaveLength(was)
    }
  })

  it('oba terminy jednym kliknięciem na telefonie, każdy osobno na komputerze: te same dwie płatności', () => {
    const world = { containers: [phone], transactions: paid(phone, '2026-10') }
    const [november, december] = device(world, () => click(row('fees'), 'Zapłacone dziś'))
    // Stałe koszty: a payment today pays this month's due first, the next one the month's before.
    const [first] = device(world, () => payInFees(phone), 7)
    expect(first!.id).toBe(december!.id)
    expect(doing(() => payInFees(phone)).map((t) => t.id)).toEqual([november!.id])
    expect(cargoStatusesNow().filter((s) => s.state !== 'paid')).toEqual([])
  })

  it('zapłacone wieczorem na telefonie, rano na komputerze: nadal jedna sprawa', () => {
    for (const [world, act] of [cases[0]!, cases[3]!, cases[4]!].map((c) => [c[1], c[2]] as const)) {
      const [phoneOne] = device(world, act)
      const [computerOne] = device(world, act, 24 * 60)
      expect([computerOne!.id, computerOne!.date]).toEqual([phoneOne!.id, '2026-12-24'])
    }
  })

  it('druga prawdziwa taka sama wpłata tego dnia zapisuje się obok pierwszej', () => {
    // An advance of 33 zł given twice; the same part of an installment twice; a payment that turned out to be another fee's.
    open({ members: [tata] })
    const cash = [1, 2].flatMap(() => doing(() => household.repayPartInCash(TATA, zl(33))))
    open({ loans: [loan] })
    const parts = [1, 2].flatMap(() => doing(() => radar.recordPayment(loanNow(loan.id), zl(20), TODAY)))
    open({ containers: [rent, phone], transactions: [...paid(rent, '2026-11'), ...paid(phone, '2026-12')] })
    const [wrong] = doing(() => click(row('fees'), 'Zapłacone dziś'))
    data.updateRecord('transactions', wrong!.id, (t) => ({ ...t, containerId: null }))
    const [right] = doing(() => click(row('fees'), 'Zapłacone dziś'))
    for (const [a, b] of [cash, parts, [wrong!, right!]]) {
      expect(a!.id).not.toBe(b!.id)
      expect(a!.amount).toBe(b!.amount)
    }
    expect(txOf(wrong!.id)).toMatchObject({ amount: -zl(2000), containerId: null })
    expect(txOf(right!.id)).toMatchObject({ amount: -zl(2000), containerId: rent.id })
  })

  it('dwie różne części raty z dwóch urządzeń to dwie wpłaty, a cała rata – jedna', () => {
    const pay = (amount: number) => () => radar.recordPayment(loanNow(loan.id), amount, TODAY)
    const [here] = device({ loans: [loan] }, pay(zl(20)))
    const [there] = device({ loans: [loan] }, pay(zl(30)), 7)
    expect(there!.id).not.toBe(here!.id)
    const [whole] = device({ loans: [loan] }, pay(zl(100)))
    const [listed] = device({ loans: [loan] }, () => click(row('loan'), 'Wykonaj teraz'), 7)
    expect(listed!.id).toBe(whole!.id)
  })

  // The payments of one day pay the dues in their ids' order: one typed by hand today stays before the ones clicked.
  it.each([
    ['dwa terminy', { dueDay: 15, amounts: [40, 45, 40], hand: [40, 40, 20] }, ['2026-10-15', '2026-11-15']],
    ['jeden termin', { dueDay: 3, amounts: [40, 50, 40], hand: [40, 40, 50] }, ['2026-11-03']]
  ])('inne kwoty tej opłaty wpisane dziś ręcznie (%s): „Zapłacone dziś” nadal zamyka to, co pokazało', (_name, w, dues) => {
    vi.setSystemTime(new Date('2026-12-17T09:00:00.000Z'))
    const [old, last, now] = w.amounts.map(zl)
    const gas = containerSchema.parse({ ...fee('Gaz', now! / 100, w.dueDay), past: [{ until: '2026-10', amount: old }, { until: '2026-11', amount: last }] })
    const day = String(w.dueDay).padStart(2, '0')
    const before = ['2026-05', '2026-06', '2026-07', '2026-08'].map((m) => op(`${m}-${day}`, -old! / 100, { containerId: gas.id }))
    const hand = w.hand.map((v, i) => op('2026-12-17', -v, { id: idAt(Date.now() - 3_600_000 + i), containerId: gas.id }))
    open({ containers: [gas], transactions: [...before, ...hand] })
    const m = row('fees')
    expect(m.pay!.today!.map((d) => d.due)).toEqual(dues)
    const added = doing(() => click(m, 'Zapłacone dziś'))
    expect(added.map((t) => -t.amount)).toEqual(m.pay!.today!.map((d) => d.amount))
    expect(cargoStatusesNow().filter((s) => s.containerId === gas.id && dues.includes(s.due) && s.state !== 'paid')).toEqual([])
  })
})
