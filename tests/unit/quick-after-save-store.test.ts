// After a quick entry (P5, D6, A5 – k7): „Popraw” changes the same record, „Cofnij” takes it back only as it was saved,
// „Pełny formularz” goes on in the editor, the data carries the whole debt of a member and the most used categories.
import * as React from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { QuickAction, QuickData, QuickResult, Snapshot } from '@shared/api'
import { addDays, warsawNow } from '@shared/calc/dates'
import { monthPlanId } from '@shared/calc/plan'
import { createDefaultSettings } from '@shared/defaults'
import { DEFAULT_MACHINE_PREFS } from '@shared/machine'
import { COLLECTIONS } from '@shared/paths'
import { balanceSchema, defaultCategoryId, MBANK_ACCOUNT_ID, monthPlanSchema, transactionSchema, type Balance, type Transaction } from '@shared/schema'

/** What the main window listens to (`initQuickHost`). */
const heard: { request?: () => void; act?: (a: QuickAction) => void } = {}
const api = {
  saveRecord: vi.fn(async (_c: string, record: { id: string }) => ({ record, relPath: `${record.id}.json`, readOnly: false })),
  saveRecords: vi.fn(async (_c: string, records: Array<{ id: string }>) => records.map((record) => ({ record, relPath: `${record.id}.json`, readOnly: false }))),
  saveSettings: vi.fn(async (f: unknown) => f),
  deleteRecord: vi.fn(async () => undefined),
  deleteRecords: vi.fn(async () => []),
  restoreRecord: vi.fn(async () => undefined),
  historyKeep: vi.fn(async () => undefined),
  setTrayStatus: vi.fn(async () => undefined),
  quickOpen: vi.fn(async () => undefined),
  quickData: vi.fn(async (_d: QuickData | null) => undefined),
  quickUpdate: vi.fn(async (_d: QuickData | null) => undefined),
  quickResult: vi.fn(async (_r: QuickResult) => undefined),
  onQuickRequest: vi.fn((cb: () => void) => ((heard.request = cb), () => undefined)),
  onQuickVisible: vi.fn((_cb: (on: boolean) => void) => () => undefined),
  onQuickAdd: vi.fn((_cb: (raw: unknown) => void) => () => undefined),
  onQuickAct: vi.fn((cb: (action: QuickAction) => void) => ((heard.act = cb), () => undefined))
}
const storage = new Map<string, string>()
vi.stubGlobal('localStorage', { getItem: (k: string) => storage.get(k) ?? null, setItem: (k: string, v: string) => void storage.set(k, v), removeItem: (k: string) => void storage.delete(k) })
vi.stubGlobal('window', Object.assign(new EventTarget(), { fi: api }))
vi.stubGlobal('document', { querySelector: () => null, activeElement: null })
;(globalThis as { React?: unknown }).React = React

const data = await import('../../src/renderer/store/data')
const { useMachine } = await import('../../src/renderer/store/machine')
const { useUi } = await import('../../src/renderer/store/ui')
const { useOperationsUi } = await import('../../src/renderer/features/operations/state')
const quick = await import('../../src/renderer/store/quickHost')
const { draftOf, partsOfDraft } = await import('../../src/renderer/features/quick/draftOf')
const { quickPartLines, restToChoose } = await import('@shared/calc/quick')

const { date: TODAY, month: MONTH } = warsawNow()
const AT = '2026-01-01T00:00:00.000Z'
/** A fixed ULID for the tests' records. */
const fixedId = (kind: string, n: number) => `01KDEF${kind}${String(n).padStart(17, '0')}`
const GROCERIES = defaultCategoryId(1, 1)
const TATA = fixedId('MEM', 7)
const OLA = fixedId('MEM', 8)
const zl = (n: number) => Math.round(n * 100)
let n = 0
const tx = (o: Partial<Transaction>): Transaction =>
  transactionSchema.parse({ schemaVersion: 1, id: fixedId('TST', ++n), createdAt: AT, updatedAt: AT, date: TODAY, time: null, accountId: MBANK_ACCOUNT_ID, kind: 'expense', amount: -zl(10), ...o })

const entry = <T extends { id: string }>(record: T) => ({ record, relPath: `${record.id}.json`, readOnly: false })

function open(transactions: Transaction[] = [], o: { platform?: string; readOnly?: boolean; balances?: Balance[]; food?: number } = {}): void {
  const plan = o.food === undefined ? [] : [monthPlanSchema.parse({ schemaVersion: 1, id: monthPlanId(MONTH), createdAt: AT, updatedAt: AT, month: MONTH, salary: zl(4000), envelopes: { [defaultCategoryId(1)]: o.food } })]
  const fi = createDefaultSettings(AT)
  const s = fi.settings
  const member = (id: string, name: string) => ({ ...s.household.members[0]!, id, name })
  data.applySnapshot({
    fi: { ...fi, settings: { ...s, budget: { ...s.budget, start: `${MONTH}-01` }, orders: { ...s.orders, quietHours: { from: '00:00', to: '00:00' } }, household: { ...s.household, members: [member(OLA, 'Ola'), member(TATA, 'Tata')] } } },
    records: { ...(Object.fromEntries(COLLECTIONS.map((c) => [c, []])) as unknown as Snapshot['records']), transactions: transactions.map(entry), balances: (o.balances ?? []).map(entry), months: plan.map(entry) } as Snapshot['records'],
    problems: [],
    conflicts: [],
    status: { dataDir: '/dane-k7', available: true, readOnly: !!o.readOnly, readOnlyReason: o.readOnly ? 'Folder jest tylko do odczytu.' : null, folderSchemaVersion: 1, appSchemaVersion: 1, otherMachines: [], migratedFrom: null, backupPath: null },
    loadMs: 0
  })
  data.useData.setState({ appInfo: { platform: o.platform ?? 'win32' } as never })
  useMachine.setState({ prefs: { ...DEFAULT_MACHINE_PREFS } })
  useUi.setState({ toasts: [], route: { page: 'bridge' } })
}
type Draft = Parameters<typeof quick.quickAdd>[0]
const draft = (o: Partial<Draft> = {}): Draft => ({
  id: fixedId('DRF', ++n), folder: '/dane-k7', kind: 'expense', amount: zl(86.4), categoryId: GROCERIES, accountId: MBANK_ACCOUNT_ID, date: TODAY, time: '17:40', counterparty: 'Lidl', note: '', impulse: null, logNote: '', household: false, memberId: null, advance: false, splits: [], ...o
})
const all = () => Object.values(data.useData.getState().records.transactions).map((e) => e.record)
const answer = () => api.quickResult.mock.calls.at(-1)![0]
const act = async (a: QuickAction) => {
  heard.act!(a)
  await vi.waitFor(() => expect(answer().act).toBe(a.do))
  const r = answer()
  api.quickResult.mockClear()
  return r
}
quick.initQuickHost()
beforeEach(() => {
  api.quickResult.mockClear()
  api.quickOpen.mockClear()
})

describe('po zapisie: „Popraw” i „Cofnij” (P5)', () => {
  it('zapis mówi, co zapisał, a okno główne ma „Cofnij” przez co najmniej 12 s; „Ostatnio” w danych okna', async () => {
    open()
    const d = draft()
    await quick.quickAdd(d)
    expect(answer()).toMatchObject({ ok: true, message: 'Zapisano: Lidl 86,40 zł.', data: { lastEntry: { id: d.id, name: 'Lidl', amount: zl(86.4), day: null }, editing: null } })
    const t = useUi.getState().toasts.at(-1)!
    expect(t).toMatchObject({ text: 'Zapisano: Lidl 86,40 zł', action: { label: 'Cofnij' } })
    // „Popraw” of a computer is in the quick window itself.
    expect(t.also).toBeUndefined()
  })

  it('„Popraw”: ten sam rekord, dane liczone bez niego, „Cofnij” oddaje wpis sprzed poprawki', async () => {
    open()
    const d = draft()
    await quick.quickAdd(d)
    const saved = all()[0]!
    const r = await act({ do: 'edit', id: d.id! })
    expect(r).toMatchObject({ ok: true, data: { editing: { id: d.id, name: 'Lidl', amount: zl(86.4) } } })
    const back = r.data!.editing!.draft as Draft
    expect(back).toMatchObject({ editOf: d.id, amount: zl(86.4), counterparty: 'Lidl', categoryId: GROCERIES, time: '17:40' })

    await quick.quickAdd({ ...back, amount: zl(68.4), counterparty: 'Biedronka', folder: '/dane-k7' })
    expect(answer()).toMatchObject({ ok: true, message: 'Poprawiono: Biedronka 68,40 zł.', data: { editing: null, lastEntry: { name: 'Biedronka' } } })
    expect(all()).toHaveLength(1)
    expect(all()[0]).toMatchObject({ id: d.id, amount: -zl(68.4), counterparty: 'Biedronka', createdAt: saved.createdAt })
    // The word about the first save is gone from the screen: its „Cofnij” would take back something else.
    expect(useUi.getState().toasts.map((x) => x.text)).toEqual(['Poprawiono: Biedronka 68,40 zł'])

    expect(await act({ do: 'undo', id: d.id! })).toMatchObject({ ok: true, message: 'Cofnięto poprawkę: Lidl 86,40 zł.' })
    expect(all()).toHaveLength(1)
    expect(all()[0]).toMatchObject({ id: d.id, amount: -zl(86.4), counterparty: 'Lidl' })
    // Again: the entry itself.
    expect(await act({ do: 'undo', id: d.id! })).toMatchObject({ ok: true, message: 'Cofnięto: Lidl 86,40 zł.', data: { lastEntry: null } })
    expect(all()).toEqual([])
  })

  it('drugie „Cofnij” tego samego wpisu przed odpowiedzią na pierwsze nic nie robi: po poprawce wpis zostaje – z okna i z komunikatu', async () => {
    open()
    const d = draft()
    await quick.quickAdd(d)
    await quick.quickAdd({ ...d, editOf: d.id, amount: zl(68.4) })
    api.quickResult.mockClear()
    // The double click of „Ostatnio: …”: both asked for before the first one is on the disk.
    heard.act!({ do: 'undo', id: d.id! })
    heard.act!({ do: 'undo', id: d.id! })
    await vi.waitFor(() => expect(answer()?.act).toBe('undo'))
    await new Promise((r) => setTimeout(r, 20))
    expect(all()).toEqual([expect.objectContaining({ id: d.id, amount: -zl(86.4) })])
    // Answered once: the series of the window goes back by one entry at most.
    expect(api.quickResult.mock.calls.map(([r]) => r.message)).toEqual(['Cofnięto poprawkę: Lidl 86,40 zł.'])
    // Answered – the next one is another decision.
    api.quickResult.mockClear()
    expect(await act({ do: 'undo', id: d.id! })).toMatchObject({ ok: true, message: 'Cofnięto: Lidl 86,40 zł.' })
    expect(all()).toEqual([])

    // The same in the message of the main window.
    const other = draft({ counterparty: 'Żabka' })
    await quick.quickAdd(other)
    await quick.quickAdd({ ...other, editOf: other.id, amount: zl(9) })
    const undo = useUi.getState().toasts.at(-1)!.action!
    undo.run()
    undo.run()
    await vi.waitFor(() => expect(useUi.getState().toasts.at(-1)?.text).toMatch(/^Cofnięto poprawkę: Żabka/))
    await new Promise((r) => setTimeout(r, 20))
    expect(all()).toEqual([expect.objectContaining({ id: other.id, amount: -zl(86.4) })])
  })

  it('kwota na dziś przy poprawce nie liczy poprawianego wpisu drugi raz', async () => {
    open([tx({ kind: 'income', amount: zl(5000), date: `${MONTH}-01`, counterparty: 'Pensja' })], { food: zl(1000) })
    const before = quick.quickData()!.energyLeft
    const d = draft()
    await quick.quickAdd(d)
    const after = quick.quickData()!.energyLeft
    const r = await act({ do: 'edit', id: d.id! })
    expect(r.data!.energyLeft).toBe(before)
    expect(r.data!.daily).toEqual(expect.objectContaining({ spentToday: 0 }))
    // Given up: counted again.
    expect((await act({ do: 'keep' })).data).toMatchObject({ editing: null, energyLeft: after })
  })

  it('wpis zmieniony od zapisu zostaje: ani „Cofnij”, ani „Popraw”', async () => {
    open()
    const d = draft()
    await quick.quickAdd(d)
    data.updateRecord('transactions', d.id!, (t) => ({ ...t, note: 'zmienione w Operacjach' }))
    expect(quick.quickData()!.lastEntry).toBeNull()
    for (const a of ['undo', 'edit'] as const) expect(await act({ do: a, id: d.id! })).toMatchObject({ ok: false, message: expect.stringMatching(/zmienił się od zapisu/) })
    await quick.quickAdd(draft({ id: d.id, editOf: d.id, amount: zl(1) }))
    expect(answer()).toMatchObject({ ok: false })
    expect(all()).toEqual([expect.objectContaining({ amount: -zl(86.4), note: 'zmienione w Operacjach' })])
    // Deleted meanwhile: said so.
    data.deleteRecord('transactions', d.id!)
    await vi.waitFor(() => expect(all()).toEqual([]))
    expect(await act({ do: 'edit', id: d.id! })).toMatchObject({ ok: false, message: 'Tego wpisu już nie ma.' })
  })

  it('saldo potwierdzone po zapisie: ani poprawka, ani jej cofnięcie nie zmienia kwoty po cichu; potwierdzone przed zapisem nie przeszkadza', async () => {
    const confirmed = (at: string) => balanceSchema.parse({ schemaVersion: 1, id: fixedId('BAK', ++n), createdAt: at, updatedAt: at, date: TODAY, accountId: MBANK_ACCOUNT_ID, kind: 'confirmation', amount: zl(100), confirmedAt: at })
    open([], { balances: [confirmed(AT)] })
    const d = draft()
    await quick.quickAdd(d)
    await quick.quickAdd({ ...d, editOf: d.id, amount: zl(50) })
    expect(all()).toEqual([expect.objectContaining({ amount: -zl(50) })])

    data.addRecord('balances', confirmed(new Date(Date.now() + 60_000).toISOString()))
    const refusal = 'Saldo konta z tego dnia jest już potwierdzone – popraw ten wpis w Operacjach.'
    await quick.quickAdd({ ...d, editOf: d.id, amount: zl(40) })
    expect(answer()).toMatchObject({ ok: false, message: refusal })
    api.quickResult.mockClear()
    expect(await act({ do: 'undo', id: d.id! })).toMatchObject({ ok: false, message: refusal })
    expect(all()).toEqual([expect.objectContaining({ amount: -zl(50) })])
    // What moves no money is corrected still.
    await quick.quickAdd({ ...d, editOf: d.id, amount: zl(50), note: 'chleb' })
    expect(answer()).toMatchObject({ ok: true })
    expect(all()).toEqual([expect.objectContaining({ amount: -zl(50), note: 'chleb' })])
  })

  it('„Cofnij” nowego wpisu: saldo potwierdzone po zapisie zostaje z odmową, potwierdzone przed zapisem nie przeszkadza', async () => {
    const confirmed = (at: string) => balanceSchema.parse({ schemaVersion: 1, id: fixedId('BAK', ++n), createdAt: at, updatedAt: at, date: TODAY, accountId: MBANK_ACCOUNT_ID, kind: 'confirmation', amount: zl(100), confirmedAt: at })
    open([], { balances: [confirmed(AT)] })
    const first = draft()
    await quick.quickAdd(first)
    expect(await act({ do: 'undo', id: first.id! })).toMatchObject({ ok: true })
    expect(all()).toEqual([])

    const d = draft()
    await quick.quickAdd(d)
    data.addRecord('balances', confirmed(new Date(Date.now() + 60_000).toISOString()))
    expect(await act({ do: 'undo', id: d.id! })).toMatchObject({ ok: false, message: 'Saldo konta z tego dnia jest już potwierdzone – popraw ten wpis w Operacjach.' })
    expect(all()).toEqual([expect.objectContaining({ id: d.id })])
  })

  it('ten sam wpis wysłany drugi raz nie zmienia tego, co cofa „Cofnij”; w folderze tylko do odczytu nic się nie dzieje', async () => {
    open()
    const d = draft()
    await quick.quickAdd(d)
    await quick.quickAdd({ ...d, editOf: d.id, amount: zl(50) })
    await quick.quickAdd({ ...d, editOf: d.id, amount: zl(50) })
    expect(all()).toEqual([expect.objectContaining({ amount: -zl(50) })])
    data.useData.setState((s) => ({ status: { ...s.status!, readOnly: true, readOnlyReason: 'Folder jest tylko do odczytu.' } }))
    expect(await act({ do: 'undo', id: d.id! })).toMatchObject({ ok: false, message: 'Folder jest tylko do odczytu.' })
    data.useData.setState((s) => ({ status: { ...s.status!, readOnly: false, readOnlyReason: null } }))
    await act({ do: 'undo', id: d.id! })
    expect(all()).toEqual([expect.objectContaining({ amount: -zl(86.4) })])
  })

  it('poprawka na telefonie zaczyna się od „Popraw” w komunikacie: okno otwiera się od razu z wpisem', async () => {
    open([], { platform: 'ios' })
    const d = draft()
    await quick.quickAdd(d)
    const t = useUi.getState().toasts.at(-1)!
    expect(t).toMatchObject({ also: { label: 'Popraw' }, action: { label: 'Cofnij' } })
    t.also!.run()
    expect(api.quickOpen).toHaveBeenCalledTimes(1)
    heard.request!()
    expect(api.quickData.mock.calls.at(-1)![0]).toMatchObject({ editNow: true, editing: { id: d.id } })
    // The next opening: the correction is still there, yet nobody asks for it.
    heard.request!()
    expect(api.quickData.mock.calls.at(-1)![0]?.editNow).toBeUndefined()
    await act({ do: 'keep' })
  })
})

describe('wpis wczytany do poprawki jest tym samym wpisem', () => {
  const same = (o: Partial<Draft>) => {
    const t = quick.quickTransaction(draft(o))
    if (typeof t === 'string') throw new Error(t)
    const again = quick.quickTransaction({ ...draftOf(t), id: t.id }, t.createdAt)
    if (typeof again === 'string') throw new Error(again)
    const bare = (x: Transaction) => ({ ...x, splits: x.splits.map((s) => ({ ...s, id: '' })) })
    expect(bare(again)).toEqual(bare(t))
  }
  it('zwykły, z notatką, tagami i walutą, za domownika, prezent', () => {
    same({})
    same({ note: 'na urodziny', tags: ['wakacje'], foreign: { amount: 2000, currency: 'EUR' }, impulse: 'impulse' })
    same({ kind: 'refundable', memberId: TATA })
    same({ kind: 'refundable', memberId: TATA, gift: true })
  })
  it('podzielony na kategorie i na osoby', () => {
    same({ splits: [{ amount: zl(60), categoryId: GROCERIES, refundable: false }, { amount: zl(26.4), categoryId: null, refundable: true, memberId: TATA }] })
    same({ share: { mode: 'equal', lines: [{ memberId: null, value: null, gift: false }, { memberId: TATA, value: null, gift: false }] } as never })
  })
  it('wpłata domownika z częścią innej osoby i ze spłatą pożyczki', () => {
    same({ kind: 'income', categoryId: null, household: true, memberId: TATA, advance: true, shares: [{ memberId: OLA, amount: zl(20), advance: false, inflowKind: 'income' }], loanPart: { loanId: fixedId('LON', 1), amount: zl(10) } })
  })
  it('część innej osoby ponad jej dług: formularz ma ją w całości (dług i nadwyżka to dwie linie wpisu)', () => {
    const through = [{ id: OLA, owed: zl(100), inflow: 'ask' }]
    const lines = quickPartLines(through, { [OLA]: zl(175) }, { [OLA]: { as: 'advance', chosen: true } })
    expect(lines.map((l) => [l.amount, l.inflowKind])).toEqual([[zl(100), undefined], [zl(75), 'advance']])
    const t = quick.quickTransaction(draft({ kind: 'income', amount: zl(400), categoryId: null, household: true, memberId: TATA, shares: lines })) as Transaction
    const form = partsOfDraft(draftOf(t).shares)
    expect(form).toEqual({ shares: { [OLA]: zl(175) }, shareAs: { [OLA]: { as: 'advance', chosen: true } } })
    // Saved again unchanged: the same lines.
    expect(quickPartLines(through, form.shares, form.shareAs)).toEqual(lines)
  })
  it('oddany sam dług: nikt nie wybierał, czym jest reszta – większa kwota w poprawce o to pyta', () => {
    const t = quick.quickTransaction(draft({ kind: 'income', amount: zl(480), categoryId: null, household: true, memberId: TATA, shares: [{ memberId: OLA, amount: zl(100), advance: false }] })) as Transaction
    const d = draftOf(t)
    expect(restToChoose(zl(500), { owed: zl(480), inflow: 'ask' }, !!d.advanceChosen)).toBe(zl(20))
    expect(partsOfDraft(d.shares).shareAs).toEqual({})
  })
})

describe('„Nowa operacja” i „Pełny formularz” (D6)', () => {
  it('na każdym ekranie szybki wpis, w Operacjach edytor', () => {
    open()
    quick.newEntry()
    expect(api.quickOpen).toHaveBeenCalledTimes(1)
    expect(useUi.getState().route.page).toBe('bridge')
    useUi.setState({ route: { page: 'operations' } })
    quick.newEntry()
    expect(api.quickOpen).toHaveBeenCalledTimes(1)
    expect(useOperationsUi.getState().selectedId).not.toBeNull()
  })

  it('wpisane wartości przechodzą do edytora; kategoria i konto dalej idą za sklepem', async () => {
    open()
    const d = draft({ amount: zl(12), note: 'bilet' })
    expect(await act({ do: 'full', draft: d, fill: { category: 'history', account: null, baseAccount: MBANK_ACCOUNT_ID } })).toMatchObject({ ok: true })
    expect(useUi.getState().route.page).toBe('operations')
    expect(useOperationsUi.getState()).toMatchObject({ selectedId: d.id, entryFill: { id: d.id, fill: { category: 'history', account: null } } })
    expect(all()).toEqual([expect.objectContaining({ id: d.id, amount: -zl(12), counterparty: 'Lidl', note: 'bilet', categoryId: GROCERIES })])
  })

  it('pusty formularz otwiera pusty wpis; w folderze tylko do odczytu – odmowa', async () => {
    open()
    expect(await act({ do: 'full', draft: draft({ amount: 0, counterparty: '', categoryId: null }), fill: { category: null, account: null, baseAccount: MBANK_ACCOUNT_ID } })).toMatchObject({ ok: true })
    expect(useOperationsUi.getState().selectedId).not.toBeNull()
    open([], { readOnly: true })
    expect(await act({ do: 'full', draft: draft(), fill: {} })).toMatchObject({ ok: false, message: 'Folder jest tylko do odczytu.' })
    expect(all()).toEqual([])
  })
})

describe('dane okna', () => {
  it('„Tata oddaje…”: cały prosty dług (A5); bez długu nic', () => {
    open([tx({ amount: -zl(480), refundable: true, memberId: TATA, counterparty: 'Media Expert' })])
    const members = quick.quickData()!.members
    expect(members.find((m) => m.id === TATA)?.back).toBe(zl(480))
    expect(members.find((m) => m.id === OLA)?.back).toBeNull()
  })

  it('najczęstsze kategorie wydatków z ostatnich dni', () => {
    const day = addDays(TODAY, 0)
    open([tx({ categoryId: defaultCategoryId(1, 2), date: day }), tx({ categoryId: GROCERIES, date: day }), tx({ categoryId: GROCERIES, date: day })])
    expect(quick.quickData()!.frequentCategories).toEqual([GROCERIES, defaultCategoryId(1, 2)])
  })
})
