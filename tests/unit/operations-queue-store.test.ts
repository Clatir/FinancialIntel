import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { RecordEntry, Snapshot } from '@shared/api'
import { warsawNow } from '@shared/calc/dates'
import { withShare } from '@shared/calc/share'
import { createDefaultSettings } from '@shared/defaults'
import { categoryIndex } from '@shared/calc/operations'
import { noNarrowing, type OperationsFilter } from '@shared/operationsView'
import { COLLECTIONS } from '@shared/paths'
import { balanceSchema, defaultCategoryId, MBANK_ACCOUNT_ID, SCHEMA_VERSION, transactionSchema, XTB_WALLET_ACCOUNT_ID, type Balance, type Transaction } from '@shared/schema'

// „Do uzupełnienia” (W4), one operation deleted and changed at once (P5) and „wcześniej” (O4) – over the renderer's
// stores, with a main process that takes every write and keeps what was deleted.
const saved = <T,>(r: T): RecordEntry<T> => ({ record: r, relPath: 'x.json', readOnly: false })
const kept = new Map<string, unknown>()
const api = {
  saveRecord: vi.fn(async (_c: string, r: unknown) => saved(r)),
  saveRecords: vi.fn(async (_c: string, rs: unknown[]) => rs.map((r) => ({ ok: true, entry: saved(r) }))),
  saveSettings: vi.fn(async (f: unknown) => f),
  deleteRecord: vi.fn(async (_c: string, id: string) => void kept.set(id, data.useData.getState().records.transactions[id]?.record)),
  deleteRecords: vi.fn(async (_c: string, ids: string[]) => ids.map((id) => ({ id, ok: true }))),
  historyKeep: vi.fn(),
  historyList: vi.fn(async (_c: string, id: string) => (kept.has(id) ? [{ file: `${id}.json`, reason: 'delete', at: '2026-10-01T10:00:00.000Z' }] : []) as unknown[]),
  historyRestore: vi.fn(async (_c: string, id: string) => saved(kept.get(id)))
}
const storage = new Map<string, string>()
vi.stubGlobal('localStorage', { getItem: (k: string) => storage.get(k) ?? null, setItem: (k: string, v: string) => void storage.set(k, v), removeItem: (k: string) => void storage.delete(k) })
vi.stubGlobal('window', { fi: api })
const data = await import('../../src/renderer/store/data')
const ui = await import('../../src/renderer/store/ui')
const guard = await import('../../src/renderer/store/guard')
const ops = await import('../../src/renderer/features/operations/state')
const q = await import('../../src/renderer/features/operations/queue')
const { showOnlyOf } = await import('../../src/renderer/features/operations/showOnly')
const { closedNow, isEchoClick } = await import('../../src/renderer/lib/afterClose')
const { PHONE_UNDO_MS } = await import('../../src/renderer/features/history/actions')

const FOOD = defaultCategoryId(1)
const FUN = defaultCategoryId(6)
const AT = '2026-10-01T10:00:00.000Z'
let seq = 0
const nextId = () => `01K8Q00000000000000000${String(++seq).padStart(4, '0')}`
const base = () => ({ schemaVersion: SCHEMA_VERSION, id: nextId(), createdAt: AT, updatedAt: AT })
const tx = (over: Partial<Transaction> = {}): Transaction => transactionSchema.parse({ ...base(), date: '2026-10-14', accountId: MBANK_ACCOUNT_ID, amount: -1000, ...over })
const confirmed = (date: string, accountId = MBANK_ACCOUNT_ID): Balance => balanceSchema.parse({ ...base(), date, accountId, kind: 'confirmation', amount: 100000 })

function load(txs: Transaction[], o: { balances?: Balance[]; readOnly?: boolean; newer?: string[] } = {}): void {
  const records = Object.fromEntries(COLLECTIONS.map((c) => [c, []])) as unknown as Snapshot['records']
  records.transactions = txs.map((t) => ({ record: t, relPath: `transactions/2026/2026-10-14_${t.id}.json`, readOnly: !!o.newer?.includes(t.id) }))
  records.balances = (o.balances ?? []).map((b) => ({ record: b, relPath: `balances/${b.id}.json`, readOnly: false }))
  data.applySnapshot({
    fi: createDefaultSettings('2026-01-01T00:00:00.000Z'),
    records,
    problems: [],
    conflicts: [],
    status: { dataDir: '/dane', available: true, readOnly: !!o.readOnly, readOnlyReason: o.readOnly ? 'newer' : null, folderSchemaVersion: 1, appSchemaVersion: 1, otherMachines: [], migratedFrom: null, backupPath: null },
    loadMs: 0
  } as Snapshot)
}
const current = (id: string) => data.useData.getState().records.transactions[id]?.record
const toasts = () => ui.useUi.getState().toasts
const queue = (): OperationsFilter => {
  ops.showFilter({ period: { kind: 'month', month: '2026-10' }, ...noNarrowing(), marks: ['uncategorized'] })
  return ops.useOperationsUi.getState().filter
}
/** The question of a confirmed balance on the screen, and its answer. */
const asked = () => guard.useGuard.getState().asks[0]
const answer = (yes: boolean) => guard.answerGuard(asked()!.seq, yes)
const flush = () => new Promise((r) => setTimeout(r, 0))

beforeEach(() => {
  storage.clear()
  kept.clear()
  guard.clearGuards()
  ui.useUi.setState({ toasts: [] })
  ops.showStoredFilter()
  ops.resetFilter()
  q.leaveQueue()
  load([])
})

describe('„Do uzupełnienia”: kategoria jednym kliknięciem w wierszu (W4)', () => {
  it('trzy podpowiedzi wiersza: sklep z historii pierwszy, z powodem w dymku; te same do końca widoku', () => {
    const past = [1, 2, 3].map((d) => tx({ counterparty: 'Decathlon', categoryId: FUN, date: `2026-09-0${d}` }))
    const t = tx({ counterparty: 'Decathlon' })
    load([...past, tx({ counterparty: 'Lidl', categoryId: FOOD }), t])
    const cats = categoryIndex(data.useData.getState().fi!.settings.categories)
    const filter = queue()
    const hints = q.rowHints(t, filter, cats)
    expect(hints[0]).toMatchObject({ categoryId: FUN, name: cats.byId.get(FUN)!.name })
    expect(hints[0]!.title).toContain(cats.label(FUN))
    expect(q.isGuess(hints[0])).toBe(true)
    expect(hints.length).toBeLessThanOrEqual(3)
    // A choice in another row changes the history – not the buttons of this one, they stay under the pointer.
    data.updateRecord('transactions', past[0]!.id, (r) => ({ ...r, categoryId: FOOD }))
    data.updateRecord('transactions', past[1]!.id, (r) => ({ ...r, categoryId: FOOD }))
    data.updateRecord('transactions', past[2]!.id, (r) => ({ ...r, categoryId: FOOD }))
    expect(q.rowHints(t, filter, cats)).toBe(hints)
    // Another view counts anew.
    expect(q.rowHints(t, queue(), cats)[0]).toMatchObject({ categoryId: FOOD })
  })

  it('wybór zapisuje od razu, wiersz zostaje w tym widoku; inny filtr i wyjście z ekranu już go nie mają', () => {
    const t = tx({ counterparty: 'Decathlon' })
    load([t])
    const filter = queue()
    q.keepShown(filter, [t.id])
    expect(q.chooseCategory(t.id, FUN)).toBe(true)
    expect(current(t.id)!.categoryId).toBe(FUN)
    expect(toasts()).toHaveLength(0)
    expect(q.shownIn(filter).has(t.id)).toBe(true)
    expect(q.shownIn({ ...filter, query: 'x' }).has(t.id)).toBe(false)
    q.leaveQueue()
    expect(q.shownIn(filter).size).toBe(0)
  })

  it('drugie kliknięcie na załatwionej nic nie zmienia; „Cofnij” w wierszu zdejmuje kategorię, a notatka zostaje', () => {
    const t = tx({ counterparty: 'Decathlon', note: 'buty' })
    load([t])
    q.chooseCategory(t.id, FUN)
    expect(q.chooseCategory(t.id, FOOD)).toBe(false)
    expect(current(t.id)!.categoryId).toBe(FUN)
    expect(q.takeBackCategory(current(t.id)!)).toBe(true)
    expect(current(t.id)).toMatchObject({ categoryId: null, note: 'buty' })
  })

  it('„Cofnij” w wierszu: operacja zmieniona w międzyczasie na innym urządzeniu zostaje – ze słowem', () => {
    const t = tx({ counterparty: 'Decathlon' })
    load([t])
    q.chooseCategory(t.id, FUN)
    const seen = current(t.id)!
    data.updateRecord('transactions', t.id, (r) => ({ ...r, categoryId: FOOD }))
    expect(q.takeBackCategory(seen)).toBe(false)
    expect(current(t.id)!.categoryId).toBe(FOOD)
    expect(toasts().at(-1)!.text).toMatch(/zmieni/)
  })

  it('folder tylko do odczytu i wpis nowszej wersji – bez zapisu', () => {
    const t = tx({ counterparty: 'Decathlon' })
    load([t], { readOnly: true })
    expect(q.chooseCategory(t.id, FUN)).toBe(false)
    load([t], { newer: [t.id] })
    expect(q.chooseCategory(t.id, FUN)).toBe(false)
    expect(current(t.id)!.categoryId).toBeNull()
  })

  it('zakup wspólny: kategoria idzie na linie domowników; „Cofnij” ją zdejmuje, udziały zostają', () => {
    const share = { mode: 'equal' as const, lines: [{ memberId: null, value: 0 }, { memberId: nextId(), value: 0 }] }
    const t = withShare(tx({ counterparty: 'Decathlon' }), share as never)
    load([t])
    expect(q.takesHint(t)).toBe(true)
    q.chooseCategory(t.id, FUN)
    const lines = () => current(t.id)!.splits.map((l) => [l.amount, l.categoryId, l.memberId])
    const [mine, theirs] = share.lines.map((l) => l.memberId)
    expect(lines()).toEqual([
      [-500, FUN, mine],
      [-500, FUN, theirs]
    ])
    expect(q.canTakeBack(current(t.id)!)).toBe(true)
    q.takeBackCategory(current(t.id)!)
    expect(lines()).toEqual([
      [-500, null, mine],
      [-500, null, theirs]
    ])
  })

  it('paragon z podziałem: bez podpowiedzi (jedna kategoria nie pasuje) i bez „Cofnij” w wierszu', () => {
    const t = tx({
      counterparty: 'Lidl',
      splits: [
        { id: nextId(), amount: -400, categoryId: FOOD },
        { id: nextId(), amount: -600, categoryId: null }
      ] as Transaction['splits']
    })
    load([t])
    expect(q.takesHint(t)).toBe(false)
    expect(q.canTakeBack(t)).toBe(false)
    expect(q.chooseCategory(t.id, FUN)).toBe(false)
  })

  it('lista „Wszystkie”: komunikat z „Cofnij” – cofa tylko wybraną kategorię, późniejszą zostawia', () => {
    const t = tx({ counterparty: 'Decathlon' })
    load([t])
    expect(q.chooseWithToast(t.id, FUN, 'Decathlon', 'Rozrywka')).toBe(true)
    const undo = toasts().at(-1)!
    expect(undo.text).toBe('Decathlon: Rozrywka.')
    data.updateRecord('transactions', t.id, (r) => ({ ...r, note: 'później' }))
    undo.action!.run()
    expect(current(t.id)).toMatchObject({ categoryId: null, note: 'później' })
    q.chooseWithToast(t.id, FUN, 'Decathlon', 'Rozrywka')
    const second = toasts().at(-1)!
    data.updateRecord('transactions', t.id, (r) => ({ ...r, categoryId: FOOD }))
    second.action!.run()
    expect(current(t.id)!.categoryId).toBe(FOOD)
  })

  it('mały wiersz: dzień, konto i tytuł, który mówi więcej niż nazwa; telefon – jedno z dwojga', () => {
    const blik = tx({ counterparty: 'BLIK 48501', title: 'PIZZERIA ROMA', date: '2026-12-22', bank: { key: 'b', description: 'x', counterparty: 'BLIK 48501', operation: 'BLIK ZAKUP E-COMMERCE', category: '', importedAt: AT } as Transaction['bank'] })
    expect(q.rowDetail(blik, 'mBank', '2026-12-24')).toBe('22 grudnia · mBank · PIZZERIA ROMA')
    expect(q.rowDetail(blik, 'mBank', '2026-12-24', true)).toBe('22 grudnia · PIZZERIA ROMA')
    const shop = tx({ counterparty: 'Decathlon', date: '2025-12-17' })
    expect(q.rowDetail(shop, 'mBank', '2026-12-24')).toBe('17 grudnia 2025 · mBank')
    expect(q.rowDetail(shop, 'mBank', '2026-12-24', true)).toBe('17 grudnia 2025 · mBank')
  })
})

describe('„Do uzupełnienia (2, wcześniej 4)” (O4)', () => {
  const none = {}
  it('miesiąc listy i miesiące przed nim od startu budżetu; sprzed startu, z kategorią i szkice – nie', () => {
    const draft = tx({ date: '2026-10-05' })
    const all = [tx({ date: '2026-10-01' }), tx({ date: '2026-10-31' }), tx({ date: '2026-09-30' }), tx({ date: '2026-08-15' }), tx({ date: '2026-08-14' }), tx({ date: '2026-09-01', categoryId: FOOD }), tx({ date: '2026-11-01' }), draft]
    expect(q.countWaiting(all, { [draft.id]: true }, { kind: 'month', month: '2026-10' }, '2026-08-15')).toEqual({ now: 2, earlier: 2 })
    expect(q.earlierPeriod({ kind: 'month', month: '2026-10' }, '2026-08-15')).toEqual({ kind: 'range', from: '2026-08-15', to: '2026-09-30' })
  })

  it('bez startu budżetu, w miesiącu startu i poza widokiem miesiąca – bez „wcześniej”', () => {
    const all = [tx({ date: '2026-10-20' }), tx({ date: '2026-09-30' })]
    expect(q.countWaiting(all, none, { kind: 'month', month: '2026-10' }, null)).toEqual({ now: 1, earlier: 0 })
    expect(q.countWaiting(all, none, { kind: 'month', month: '2026-10' }, '2026-10-10')).toEqual({ now: 1, earlier: 0 })
    expect(q.countWaiting(all, none, { kind: 'all' }, '2026-01-01')).toEqual({ now: 2, earlier: 0 })
  })
})

describe('jedna operacja: usunięcie i zmiana od razu, z „Cofnij” (P5)', () => {
  it('usunięcie: bez pytania, komunikat z „Cofnij” przez co najmniej 8 s; „Cofnij” przywraca', async () => {
    const t = tx({ counterparty: 'Lidl' })
    load([t])
    ops.tickOperations([t.id], true)
    ops.removeOperation(t.id, 'Lidl')
    expect(asked()).toBeUndefined()
    await flush()
    expect(current(t.id)).toBeUndefined()
    expect(ops.useOperationsUi.getState().ticked[t.id]).toBeUndefined()
    const said = toasts().at(-1)!
    expect(said.action!.label).toBe('Cofnij')
    said.action!.run()
    await flush()
    // The main process brings the kept version back.
    expect(api.historyRestore).toHaveBeenCalledWith('transactions', t.id, `${t.id}.json`)
  })

  it('na telefonie „Cofnij” zostaje 12 s', async () => {
    const timer = vi.spyOn(globalThis, 'setTimeout')
    vi.stubGlobal('document', { documentElement: { dataset: { phone: '' } } })
    try {
      const t = tx({ counterparty: 'Lidl' })
      load([t])
      ops.removeOperation(t.id, 'Lidl')
      await flush()
      expect(PHONE_UNDO_MS).toBe(12000)
      expect(timer.mock.calls.map((c) => c[1])).toContain(12000)
    } finally {
      vi.unstubAllGlobals()
      vi.stubGlobal('localStorage', { getItem: (k: string) => storage.get(k) ?? null, setItem: (k: string, v: string) => void storage.set(k, v), removeItem: (k: string) => void storage.delete(k) })
      vi.stubGlobal('window', { fi: api })
      timer.mockRestore()
    }
  })

  it('operacja z potwierdzonego salda: najpierw pytanie, usunięcie dopiero po odpowiedzi (usterka kosza)', async () => {
    const t = tx({ counterparty: 'Lidl', date: '2026-10-14', amount: -1000 })
    load([t], { balances: [confirmed('2026-10-31')] })
    ops.removeOperation(t.id, 'Lidl')
    const ask = asked()!
    expect(ask).toMatchObject({ id: t.id, deletes: true, changes: [{ accountId: MBANK_ACCOUNT_ID, date: '2026-10-31', delta: 1000 }] })
    expect(current(t.id)).toBeDefined()
    answer(false)
    await flush()
    expect(current(t.id)).toBeDefined()
    ops.removeOperation(t.id, 'Lidl')
    answer(true)
    await flush()
    expect(current(t.id)).toBeUndefined()
  })

  it('kosz przy wpisywanej kwocie: pole oddaje wartość pierwsze, pytanie o usunięcie stoi przed pytaniem o zmianę; usunięta nie zostawia żadnego', async () => {
    const bank = { key: 'b', description: 'x', counterparty: 'LIDL', operation: '', category: '', importedAt: AT } as Transaction['bank']
    const typed = (id: string, amount: number) => ({ tagName: 'INPUT', blur: () => void ops.updateOperation(id, (r) => ({ ...r, amount }), false) })
    const page = { activeElement: null as unknown, documentElement: { dataset: {} } }
    vi.stubGlobal('document', page)
    try {
      const t = tx({ counterparty: 'Lidl', bank })
      load([t], { balances: [confirmed('2026-10-31')] })
      page.activeElement = typed(t.id, -1900)
      ops.removeOperation(t.id, 'Lidl')
      expect(guard.useGuard.getState().asks.map((a) => !!a.deletes)).toEqual([true, false])
      answer(true)
      await flush()
      expect(current(t.id)).toBeUndefined()
      expect(asked()).toBeUndefined()

      // Nothing confirmed: the bank's amount changed asks, the deletion does not – and takes that question with it.
      const later = tx({ counterparty: 'Lidl', bank, date: '2026-11-02' })
      load([later], { balances: [confirmed('2026-10-31')] })
      page.activeElement = typed(later.id, -1900)
      ops.removeOperation(later.id, 'Lidl')
      await flush()
      expect(current(later.id)).toBeUndefined()
      expect(asked()).toBeUndefined()

      // An amount taken at once: the message names the operation as it was deleted.
      const own = tx({ counterparty: 'Lidl', date: '2026-11-02' })
      load([own])
      page.activeElement = typed(own.id, -1900)
      ops.removeOperation(own.id, (r) => `Lidl ${r.amount}`)
      await flush()
      expect(toasts().at(-1)!.text).toContain('Lidl -1900')
    } finally {
      vi.unstubAllGlobals()
      vi.stubGlobal('localStorage', { getItem: (k: string) => storage.get(k) ?? null, setItem: (k: string, v: string) => void storage.set(k, v), removeItem: (k: string) => void storage.delete(k) })
      vi.stubGlobal('window', { fi: api })
    }
  })

  it('operacja po dniu potwierdzenia – bez pytania; folder tylko do odczytu – nic', async () => {
    const t = tx({ date: '2026-11-02' })
    load([t], { balances: [confirmed('2026-10-31')] })
    ops.removeOperation(t.id, 'x')
    expect(asked()).toBeUndefined()
    await flush()
    expect(current(t.id)).toBeUndefined()
    const other = tx()
    load([other], { readOnly: true })
    ops.removeOperation(other.id, 'x')
    await flush()
    expect(current(other.id)).toBeDefined()
  })

  it('data i konto z menu: od razu, bez podglądu; „Cofnij” przywraca; z potwierdzonego salda – pytanie', async () => {
    const t = tx({ counterparty: 'Lidl', date: '2026-11-02' })
    load([t], { balances: [confirmed('2026-10-31')] })
    expect(ops.changeOne(t.id, { kind: 'account', accountId: XTB_WALLET_ACCOUNT_ID }, '„Portfel XTB”', 'Lidl')).toBe(true)
    await flush()
    expect(current(t.id)!.accountId).toBe(XTB_WALLET_ACCOUNT_ID)
    toasts().at(-1)!.action!.run()
    await flush()
    expect(current(t.id)!.accountId).toBe(MBANK_ACCOUNT_ID)
    // Into the confirmed month: the same question as in the editor.
    expect(ops.changeOne(t.id, { kind: 'day', date: '2026-10-20' }, 'na 20.10.2026', 'Lidl')).toBe(true)
    expect(asked()).toMatchObject({ id: t.id, changes: [{ delta: -1000 }] })
    expect(current(t.id)!.date).toBe('2026-11-02')
    answer(true)
    await flush()
    expect(current(t.id)!.date).toBe('2026-10-20')
  })

  it('zmiana, która do operacji nie pasuje – false (menu otwiera podgląd z powodem)', () => {
    const t = tx({ kind: 'transfer', counterAccountId: XTB_WALLET_ACCOUNT_ID, amount: -1000 })
    load([t])
    expect(ops.changeOne(t.id, { kind: 'account', accountId: XTB_WALLET_ACCOUNT_ID }, 'x', 'x')).toBe(false)
    expect(current(t.id)!.accountId).toBe(MBANK_ACCOUNT_ID)
  })
})

describe('odświeżenie zgadywań listy „Wszystkie”', () => {
  it('po zmianie historii liczone na nowo – raz; bez zmian zostają', () => {
    const month = warsawNow().month
    const past = tx({ counterparty: 'Decathlon', categoryId: FUN, date: `${month}-01` })
    const t = tx({ counterparty: 'Decathlon', date: `${month}-02` })
    load([past, t])
    const cats = categoryIndex(data.useData.getState().fi!.settings.categories)
    const { filter } = ops.useOperationsUi.getState()
    expect(q.rowHints(t, filter, cats)[0]!.categoryId).toBe(FUN)
    expect(q.refreshHints(filter)).toBe(false)
    data.updateRecord('transactions', past.id, (r) => ({ ...r, categoryId: FOOD }))
    expect(q.refreshHints(filter)).toBe(true)
    expect(q.rowHints(t, filter, cats)[0]!.categoryId).toBe(FOOD)
  })
})

describe('„Pokaż tylko: …” w menu operacji (O4)', () => {
  const cats = () => categoryIndex(data.useData.getState().fi!.settings.categories)
  it('kategoria główna (z podkategoriami) i kontrahent – bez innych filtrów, okres listy zostaje', () => {
    const t = tx({ counterparty: 'LIDL WARSZAWA', categoryId: cats().childrenOf(FOOD)[0]!.id })
    const [category, shop] = showOnlyOf(t, cats())
    expect(category).toMatchObject({ by: 'category', name: cats().byId.get(FOOD)!.name, filter: { categories: [FOOD], accounts: [], marks: [], query: '' } })
    expect(shop).toMatchObject({ by: 'shop', name: 'Lidl' })
    expect(shop!.filter.brands).toHaveLength(1)
    expect(category!.filter).not.toHaveProperty('period')
  })

  it('bez kategorii – sam kontrahent; przelew bez nazwy – nic', () => {
    expect(showOnlyOf(tx({ counterparty: 'Kwiaciarnia Róża' }), cats()).map((s) => s.name)).toEqual(['Kwiaciarnia Róża'])
    expect(showOnlyOf(tx({ kind: 'transfer', counterAccountId: XTB_WALLET_ACCOUNT_ID, counterparty: '' }), cats())).toEqual([])
  })
})

describe('kliknięcie, które zamknęło edytor (P5)', () => {
  it('drugie z dwukliku (komputer) i dotknięcie w tym czasie (telefon) nie działają na to, co przyszło pod kursor', () => {
    closedNow(1000)
    expect(isEchoClick(2, false, 1200)).toBe(true)
    // A click of its own elsewhere on the list: on a computer it always works.
    expect(isEchoClick(1, false, 1200)).toBe(false)
    expect(isEchoClick(1, true, 1200)).toBe(true)
    expect(isEchoClick(1, true, 3000)).toBe(false)
    expect(isEchoClick(2, false, 3000)).toBe(false)
  })
})
