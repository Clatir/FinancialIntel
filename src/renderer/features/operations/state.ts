import { create } from 'zustand'
import { inClockWindow, warsawNow } from '@shared/calc/dates'
import { effectOf, monthsEffectOf, noEffect, pairsLost, type Effect, type LostPair, type MonthEffect } from '@shared/calc/effect'
import { pendingPairsOf } from '@shared/calc/dock'
import { budgetStartOf, computeFleet } from '@shared/calc/fleet'
import { kindUndone, unlinkedBy, withKind } from '@shared/calc/kinds'
import { entryAccount } from '@shared/calc/quick'
import { followShop, noFill, shopHint, shopKey, type ShopFill, type ShopKnowledge } from '@shared/calc/shops'
import { confirmedChanges } from '@shared/calc/balances'
import { newId } from '@shared/ids'
import { brandKeyOf, emptyFilter, filterOf, inPeriod, LIST_KEYS, narrows, noNarrowing, OPERATION_MARKS, refundablesFilter, showsView, viewFilter, type OperationsFilter, type PeriodFilter } from '@shared/operationsView'
import type { BrandAliases } from '@shared/import/aliases'
import { shareOf, withShare } from '@shared/calc/share'
import { stripDeletedCovers } from '@shared/calc/repayments'
import { deepEqual, sameContentAs } from '@shared/merge'
import { MBANK_ACCOUNT_ID, SCHEMA_VERSION, TX_KIND_LABEL, TX_KINDS, transactionSchema, type OperationView, type Share, type Transaction, type TxKind } from '@shared/schema'
import { addRecord, canWrite, deleteRecords, discardDraft, listOf, replaceRecords, updateRecord, updateSettings, useData, type RecordMaps } from '../../store/data'
import { askGuard, dropAsks } from '../../store/guard'
import { fleetInputNow, fleetNow } from '../../store/fleet'
import { deliveriesFor, deliveriesOfLists } from '../../store/deliveries'
import { useIctj } from '../../store/ictj'
import { shopKnowledge, shopsNow } from '../../store/shops'
import { plural } from '../../lib/format'
import { commitActiveField, navigate, toast } from '../../store/ui'
import { closedNow } from '../../lib/afterClose'
import { deleteManyWithUndo, deleteWithUndo, restoreDeleted } from '../history/actions'
import { rememberBrands, saveKeywordRule, undoRules } from '../import/rules'
import { clickTick, extendTick, pruneTicked, tickAll, type Modifiers } from './rangeSelect'
import { changedBy, tagUndone, type BulkChange } from './bulkModel'

/** Filters of this computer (the search starts fresh; the period – when it is the whole history or a range, AP-34). */
const FILTER_KEY = 'fi.operations.filter'
const ACCOUNT_KEY = 'fi.operations.account'

/**
 * The period kept for the next start (AP-34, OP sp. 9): „cała historia” and „od – do” are chosen to stay; a month is
 * where one looks now – the list opens on the current one (B81).
 */
const keptPeriod = (p: PeriodFilter): PeriodFilter | null => (p.kind === 'month' ? null : p)

function readStored(): Partial<OperationsFilter> {
  try {
    const f = filterOf(JSON.parse(localStorage.getItem(FILTER_KEY) ?? '{}'), currentMonth)
    // None stored – the current month (`filterOf`), which is not kept.
    const period = keptPeriod(f.period)
    return { ...Object.fromEntries(STORED_KEYS.map((k) => [k, f[k]])), ...(period ? { period } : {}) }
  } catch {
    return {}
  }
}

function store(f: OperationsFilter): void {
  try {
    const period = keptPeriod(f.period)
    localStorage.setItem(FILTER_KEY, JSON.stringify({ ...Object.fromEntries(STORED_KEYS.map((k) => [k, f[k]])), ...(period ? { period } : {}) }))
  } catch {
    /* storage unavailable: the filter lives for the session */
  }
}

interface OperationsUi {
  filter: OperationsFilter
  selectedId: string | null
  /** Operations ticked for a bulk change (D76); another filter clears them – nothing hidden is changed. */
  ticked: Record<string, true>
  /** The row a Shift+click range starts from (D105): the last one clicked or ticked with its box; cleared with `ticked`. */
  tickAnchor: string | null
  /**
   * A view asked from elsewhere (B88: a notification, the bridge, the inbox, a jump to an operation, a new entry) that
   * hides the filter stored on this computer: changes made in it stay the view's – the stored filter is one click away
   * (`showStoredFilter`), and changes after it are stored again.
   */
  shown: boolean
  /**
   * The operation added with Ctrl+N (AP-34, IN.3): on the list while the filter stays as it was – the search kept, the
   * new entry not hidden by it once written. Another filter lets it go.
   */
  keptId: string | null
  /**
   * The new entry in the editor (D1): who filled its category and account – its shop or the user –, the shops as they were
   * when it began (its own record is no history of its shop). null – another operation is shown.
   */
  entryFill: { id: string; fill: ShopFill; shops: Pick<ShopKnowledge, 'lastByBrand' | 'accounts'> } | null
}

/** The month the list's default period was last set to (B81): the app lives in the tray for weeks. */
let currentMonth = warsawNow().month

/** The parts of the filter remembered on this computer (the period and the search start fresh). */
const STORED_KEYS: ReadonlyArray<keyof OperationsFilter> = [...LIST_KEYS, 'amountMin', 'amountMax', 'sort']

export const useOperationsUi = create<OperationsUi>(() => ({
  filter: { ...emptyFilter(currentMonth), ...readStored() },
  selectedId: null,
  ticked: {},
  tickAnchor: null,
  shown: false,
  keptId: null,
  entryFill: null
}))

export function setFilter(patch: Partial<OperationsFilter>): void {
  useOperationsUi.setState((s) => {
    const filter = { ...s.filter, ...patch }
    // In a view asked from elsewhere the change is the view's (B88): the stored filter stays as it was.
    if (!s.shown) store(filter)
    return { filter, ticked: {}, tickAnchor: null, keptId: sameValue(filter, s.filter) ? s.keptId : null }
  })
}

const sameValue = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b)

/**
 * A view of the list asked from elsewhere (B88): set now, never stored over the user's own filter. Only a view that
 * hides a part of the stored filter is one (`shown`) – a period moved or a search cleared is not.
 */
export function showFilter(patch: Partial<OperationsFilter>): void {
  useOperationsUi.setState((s) => {
    const filter = { ...s.filter, ...patch }
    return {
      filter,
      ticked: {},
      tickAnchor: null,
      shown: s.shown || STORED_KEYS.some((k) => k in patch && !sameValue(patch[k], s.filter[k])),
      keptId: sameValue(filter, s.filter) ? s.keptId : null
    }
  })
}

/**
 * The filter stored on this computer again (after a view asked from elsewhere): changes are stored from now on. Its
 * period too (AP-34, AF-56): the one kept, else the current month – never the period of the view left.
 */
export function showStoredFilter(): void {
  useOperationsUi.setState((s) => {
    const empty = emptyFilter(currentMonth)
    return { filter: { ...s.filter, ...Object.fromEntries(STORED_KEYS.map((k) => [k, empty[k]])), period: empty.period, ...readStored() }, ticked: {}, tickAnchor: null, shown: false, keptId: null }
  })
}

/** „Wyczyść filtry”: the stored filter too – but in a view asked from elsewhere only the view (B88). */
export function resetFilter(): void {
  const filter = emptyFilter(warsawNow().month)
  const { shown } = useOperationsUi.getState()
  if (!shown) store(filter)
  useOperationsUi.setState({ filter, ticked: {}, tickAnchor: null, keptId: null })
}

/**
 * A new month in Warsaw (B81): the list showing the month that was the current one moves on to the new one; a month
 * the user chose stays. Called by the page every minute.
 */
export function followCurrentMonth(now: string = warsawNow().month): void {
  if (now === currentMonth) return
  const was = currentMonth
  currentMonth = now
  const p = useOperationsUi.getState().filter.period
  if (p.kind === 'month' && p.month === was) useOperationsUi.setState((s) => ({ filter: { ...s.filter, period: { kind: 'month', month: now } }, ticked: {}, tickAnchor: null }))
}

export function tickOperations(ids: readonly string[], on: boolean): void {
  useOperationsUi.setState((s) => {
    const ticked = { ...s.ticked }
    for (const id of ids) if (on) ticked[id] = true
    else delete ticked[id]
    return { ticked }
  })
}

export const clearTicked = () => useOperationsUi.setState({ ticked: {}, tickAnchor: null })

/** The box of one row: ticks or unticks it and makes it the anchor of a range (D105). */
export function tickRow(id: string, on: boolean): void {
  tickOperations([id], on)
  useOperationsUi.setState({ tickAnchor: id })
}

/** A row outside the ticked ones becomes the only one ticked (as under the right button and for Delete, UX-71). */
export function tickOnly(id: string): void {
  if (!useOperationsUi.getState().ticked[id]) useOperationsUi.setState({ ticked: { [id]: true }, tickAnchor: id })
}

/** A plain click on a row: the anchor moves, the ticked set stays as it is (D105). */
export function anchorTick(id: string): void {
  if (useOperationsUi.getState().tickAnchor !== id) useOperationsUi.setState({ tickAnchor: id })
}

/** Ctrl+click toggles a row, Shift+click adds the range from the anchor; `order` = the rows shown, no drafts. */
export function clickTickRow(order: readonly string[], id: string, mods: Modifiers): void {
  const { ticked, tickAnchor } = useOperationsUi.getState()
  const next = clickTick({ ticked, anchor: tickAnchor }, order, id, mods)
  useOperationsUi.setState({ ticked: next.ticked as Record<string, true>, tickAnchor: next.anchor })
}

/** Shift+arrow: the cursor (the selected row, the queue's own) moves one row and the rows it left and reached are ticked; returns the new cursor. */
export function extendTickFromCursor(order: readonly string[], dir: 1 | -1, from = useOperationsUi.getState().selectedId): string | null {
  const { ticked, tickAnchor } = useOperationsUi.getState()
  const next = extendTick({ ticked, anchor: tickAnchor }, order, from, dir)
  useOperationsUi.setState({ ticked: next.ticked as Record<string, true>, tickAnchor: next.anchor })
  return next.cursor
}

/**
 * The ticked rows a change hid from the list (a tag taken off a list filtered by it) are no longer ticked – nothing
 * hidden is changed (D76); `order` = the rows shown. `only` – just these ids (the rows the change touched). The same
 * `ticked` when none went – no render for nothing.
 */
export function pruneTickedTo(order: readonly string[], only?: Iterable<string>): void {
  const { ticked } = useOperationsUi.getState()
  const next = pruneTicked(ticked, order, only)
  if (next !== ticked) useOperationsUi.setState({ ticked: next as Record<string, true> })
}

/** Ctrl+A: every row shown is ticked. */
export function tickAllVisible(order: readonly string[]): void {
  const { ticked } = useOperationsUi.getState()
  const next = tickAll(ticked, order)
  if (next !== ticked) useOperationsUi.setState({ ticked: next as Record<string, true> })
}

/**
 * One category for the ticked expenses the list shows (D76; operations split into parts and other kinds stay –
 * counted), with „Cofnij” – of the operations and of the import rules written with them. `remember`: 'brands' = a rule
 * of each brand for the import, 'keyword' = the search as a keyword rule.
 */
export function categorizeTicked(visibleIds: readonly string[], categoryId: string, remember: 'none' | 'brands' | 'keyword', label: string): void {
  // A read-only folder: one message, never a success with „Cofnij” for nothing (N2).
  if (!canWrite()) return
  const { ticked, filter } = useOperationsUi.getState()
  const data = useData.getState()
  const ops = visibleIds
    .filter((id) => ticked[id] && !data.drafts[id])
    .map((id) => data.records.transactions[id]?.record)
    .filter((t): t is Transaction => !!t)
  // Written by a newer version of the app (B67): this one changes none of them – counted apart, never as changed.
  const newer = ops.filter((t) => data.records.transactions[t.id]?.readOnly).length
  // One category: an expense without lines, or a shared purchase (D83 – its lines take the category with it).
  const fit = ops.filter((t) => t.kind === 'expense' && (!t.splits.length || shareOf(t)) && !data.records.transactions[t.id]?.readOnly)
  const before = fit.filter((t) => t.categoryId !== categoryId)
  const rulesBefore = data.fi?.settings.import.rules ?? null
  replaceRecords(
    'transactions',
    before.map((t) => {
      const share = shareOf(t)
      return share ? withShare({ ...t, categoryId }, share) : { ...t, categoryId }
    })
  )
  let note = ''
  if (remember === 'brands') note = ` · reguły importu: ${rememberBrands(fit, categoryId)}`
  if (remember === 'keyword') {
    // Purchases and their returns alike: the keyword holds for both directions when both are ticked.
    const direction = fit.some((t) => t.amount > 0) ? null : 'out'
    const err = saveKeywordRule({ keyword: filter.query, direction, kind: 'expense', categoryId })
    note = err ? ` · słowo kluczowe: ${err}` : ` · słowo kluczowe „${filter.query.trim()}”`
  }
  const skipped = ops.length - fit.length - newer
  const rulesAfter = useData.getState().fi?.settings.import.rules ?? null
  clearTicked()
  // „Cofnij” takes back what the action set and nothing else (B66): a category still the one set (a change made since –
  // here or on the other computer – stays), the rules the action wrote.
  const undo = () => {
    const now = useData.getState().records.transactions
    const back = before.flatMap((t) => {
      const cur = now[t.id]?.record
      if (!cur || cur.categoryId !== categoryId) return []
      const share = shareOf(cur)
      return [share ? withShare({ ...cur, categoryId: t.categoryId }, share) : { ...cur, categoryId: t.categoryId }]
    })
    replaceRecords('transactions', back)
    if (remember !== 'none' && rulesBefore && rulesAfter) undoRules(rulesBefore, rulesAfter)
    undoneNote(back.length, before.length)
  }
  toast(
    `${label}: ${before.length} ${plural(before.length, 'operacja', 'operacje', 'operacji')}${skipped ? `, pominięte (nie wydatek albo podział): ${skipped}` : ''}${newerNote(newer)}${note}.`,
    'success',
    7000,
    before.length || remember !== 'none' ? { label: 'Cofnij', run: undo } : undefined
  )
}

/** Who finances the ticked (D80 g, D83): me (`memberId` null), a household member or their gift, or several people. */
export type FinanceChoice = { memberId: string | null; gift?: boolean } | { share: Share }

/** What of an operation the financing is: compared before a bulk change (an unchanged one is not written). */
const financing = (t: Transaction) => JSON.stringify([t.refundable, t.refundable ? t.memberId : null, !!t.gift, t.share ?? null, t.splits.map((s) => [s.amount, s.refundable, s.memberId, !!s.gift])])

/**
 * Who finances an operation, without its amounts (B66): a shared purchase is its description – its lines follow the
 * amount, so an amount changed after a bulk change leaves the financing the one set.
 */
const financers = (t: Transaction): unknown => [t.refundable, t.refundable ? t.memberId : null, !!t.gift, t.share ?? null, t.share ? null : t.splits.map((s) => [s.refundable, s.memberId, !!s.gift])]

/** Ticked operations a newer version of the app wrote (B67): left as they are, said in the toast. */
const newerNote = (n: number): string => (n ? `, bez zmian (zapisane przez nowszą wersję aplikacji): ${n}` : '')

const undoChanged = () => toast('Nie cofnięto – wpis został w międzyczasie zmieniony.', 'info', 6000)

/** „Cofnij” of a bulk change that left out operations changed since (B66): said, never a silent half. */
function undoneNote(done: number, of: number): void {
  if (done === 0 && of === 1) {
    undoChanged()
    return
  }
  if (done < of) toast(`Cofnięto ${done} z ${of} – ${of - done === 1 ? 'jedna zmieniła' : 'pozostałe zmieniły'} się w międzyczasie i ${of - done === 1 ? 'zostaje' : 'zostają'} bez zmian.`, 'info', 6000)
}

/**
 * A bulk change's „Cofnij” that left operations docked since with their kind (T657): counted apart from those changed
 * since (`undoKept`'s words), with the editor's reason. One alone, nothing else – the editor's refusal itself.
 */
function dockedKindKept(back: number, docked: number, changed: number): void {
  if (!back && !changed && docked === 1) return toast(DOCKED_KIND_REFUSAL, 'error')
  const more = changed ? `; zmienione od tego czasu zostają, jak są: ${changed}` : ''
  toast(`${back ? `Cofnięte operacje: ${back}; ` : 'Nic nie cofnięto – '}podzielone od tego czasu zostają, jak są: ${docked}${more}. ${DOCKED_KIND_REFUSAL}`, 'info', 8000)
}

/**
 * Who finances the ticked expenses (D80 g, D83): a household member (not my cost, not the energy's), their gift, several
 * people (each operation's amount split so) or me again. A split receipt keeps its lines (each says it) – skipped, as
 * other kinds of operations; a shared purchase takes the new financing.
 */
export function financeTicked(visibleIds: readonly string[], choice: FinanceChoice, label: string): void {
  if (!canWrite()) return
  const { ticked } = useOperationsUi.getState()
  const data = useData.getState()
  const ops = visibleIds
    .filter((id) => ticked[id] && !data.drafts[id])
    .map((id) => data.records.transactions[id]?.record)
    .filter((t): t is Transaction => !!t)
  const newer = ops.filter((t) => data.records.transactions[t.id]?.readOnly).length
  const fit = ops.filter((t) => t.kind === 'expense' && (!t.splits.length || shareOf(t)) && !data.records.transactions[t.id]?.readOnly)
  const next = (t: Transaction): Transaction => {
    if ('share' in choice) return withShare(t, choice.share)
    const plain = shareOf(t) ? withShare(t, null) : t
    return { ...plain, refundable: !!choice.memberId, memberId: choice.memberId, gift: choice.memberId && choice.gift ? true : undefined }
  }
  const pairs = fit.map((t) => [t, next(t)] as const).filter(([a, b]) => financing(a) !== financing(b))
  const before = pairs.map(([a]) => a)
  replaceRecords(
    'transactions',
    pairs.map(([, b]) => b)
  )
  const skipped = ops.length - fit.length - newer
  clearTicked()
  // Only the financing, and only while it is still the one set (B66): an amount or a note changed since stays.
  const undo = () => {
    const now = useData.getState().records.transactions
    const back = pairs.flatMap(([b, a]) => {
      const cur = now[b.id]?.record
      if (!cur || !deepEqual(financers(cur), financers(a))) return []
      const base = { ...cur, refundable: b.refundable, memberId: b.memberId, gift: b.gift }
      const share = shareOf(b)
      // A shared purchase's lines made again for the amount it has now.
      return [share ? withShare(base, share) : { ...base, share: null, splits: [] }]
    })
    replaceRecords('transactions', back)
    undoneNote(back.length, pairs.length)
  }
  toast(
    `${label}: ${before.length} ${plural(before.length, 'operacja', 'operacje', 'operacji')}${skipped ? `, pominięte (nie wydatek albo podział paragonu): ${skipped}` : ''}${newerNote(newer)}.`,
    'success',
    7000,
    before.length ? { label: 'Cofnij', run: undo } : undefined
  )
}

/** Select an operation; an untouched new entry left behind is dropped (it was never written). */
export function selectOperation(id: string | null): void {
  // The field being typed in saves first: a new entry with a typed amount is no longer untouched.
  commitActiveField()
  const prev = useOperationsUi.getState().selectedId
  if (prev && prev !== id && useData.getState().drafts[prev]) discardDraft('transactions', prev)
  useOperationsUi.setState((s) => ({ selectedId: id, entryFill: s.entryFill?.id === id ? s.entryFill : null }))
}

const lastAccount = (): string | null => {
  try {
    return localStorage.getItem(ACCOUNT_KEY)
  } catch {
    return null
  }
}

export function rememberAccount(id: string): void {
  try {
    localStorage.setItem(ACCOUNT_KEY, id)
  } catch {
    /* ignore */
  }
}

/**
 * A new operation as a draft (written on the first change – leaving it untouched drops it): an expense now, on the
 * account used last in the folder (AP-20 – the other computer's entries too), else on this computer. `fill` – who filled the
 * category and the account of an entry brought from the quick entry („Pełny formularz”).
 */
export function newOperation(over: Partial<Transaction> = {}, fill?: ShopFill): string {
  const state = useData.getState()
  const fi = state.fi
  const accounts = fi?.settings.accounts.filter((a) => !a.archived) ?? []
  const account = entryAccount(accounts, lastAccount(), listOf(state.records.transactions), listOf(state.records.scheduled)) ?? MBANK_ACCOUNT_ID
  const now = new Date().toISOString()
  const { date, time: clock } = warsawNow()
  // Written in the quiet hours, it is most likely a purchase of the day written down at night (N10): no time – a night
  // time is typed (and confirmed in the log) only for a purchase made then.
  const quiet = fi?.settings.orders.quietHours
  const time = quiet && inClockWindow(clock, quiet.from, quiet.to) ? null : clock
  const record = transactionSchema.parse({ schemaVersion: SCHEMA_VERSION, id: newId(), createdAt: now, updatedAt: now, date, time, accountId: account, amount: 0, ...over })
  const { lastByBrand, accounts: shopAccounts } = shopsNow()
  addRecord('transactions', record, { draft: true })
  navigate({ page: 'operations' })
  // A new entry is always visible: its month when the period does not hold its day (B77 – a range too), without filters
  // that could hide it (F18's too) – a view, the stored filters stay (B88). The search stays as typed (AP-34, IN.3): the
  // entry is kept on the list (`keptId`) while the filter stays.
  const f = useOperationsUi.getState().filter
  if (!inPeriod(record.date, f.period)) showFilter({ period: { kind: 'month', month: record.date.slice(0, 7) } })
  if (narrows(f)) showFilter({ ...noNarrowing(), query: f.query })
  useOperationsUi.setState({ keptId: record.id })
  selectOperation(record.id)
  // What the entry was opened with is as chosen by hand (the shop never changes it).
  useOperationsUi.setState({
    entryFill: {
      id: record.id,
      fill: fill ?? { ...noFill(record.accountId), ...(over.categoryId !== undefined ? { category: 'hand' as const } : {}), ...(over.accountId ? { account: 'hand' as const } : {}) },
      shops: { lastByBrand, accounts: shopAccounts }
    }
  })
  return record.id
}

/** The category or the account of the new entry chosen by the user ('hand' – the shop leaves it from now on) or taken from a hint. */
export function markEntry(id: string, by: Partial<Pick<ShopFill, 'category' | 'account'>>): void {
  useOperationsUi.setState((s) => (s.entryFill?.id === id ? { entryFill: { ...s.entryFill, fill: { ...s.entryFill.fill, ...by } } } : s))
}

/**
 * An edit of what a shop is known by (the name, the title, the amount) in the editor (D1): a new entry's category and
 * account follow the shop in the same write (`followShop`), one of a rule „także dla wpisów ręcznych” too; any other
 * operation – the edit alone (`updateOperation`). `lastCategory` – the category last used with a name taken from the
 * list, when the shop says none. An account whose balance is confirmed is never changed unasked: it stays.
 */
export function updateShopOf(id: string, fn: (r: Transaction) => Transaction, direct: boolean, lastCategory?: string | null): boolean {
  const entry = useOperationsUi.getState().entryFill
  if (entry?.id !== id) return updateOperation(id, fn, direct)
  const know = shopKnowledge(entry.shops)
  let filled = entry.fill
  const follow = (t: Transaction): Transaction => {
    const r = fn(t)
    // Another kind has no shop: the account a shop gave goes back to the one the entry began on.
    if (r.kind !== 'expense' || r.bank) {
      if (entry.fill.account !== 'history') return r
      filled = { ...entry.fill, account: null }
      return { ...r, accountId: entry.fill.baseAccount }
    }
    const share = shareOf(r)
    const byHand = entry.fill.account === 'hand'
    const shop = shopKey(r.counterparty, know.aliases)
    let hint = shopHint({ counterparty: r.counterparty, title: r.title, amount: r.amount, accountId: byHand ? r.accountId : entry.fill.baseAccount, accountByHand: byHand, direction: r.amount > 0 ? 'in' : 'out' }, know)
    const remembered = !hint.category && !!lastCategory && know.usable(lastCategory)
    if (remembered) hint = { ...hint, category: { id: lastCategory!, source: 'history' } }
    let next = followShop(r, entry.fill, hint, shop)
    if (!direct && next.accountId !== r.accountId && confirmedChanges([[r, { ...r, accountId: next.accountId }]], listOf(useData.getState().records.balances ?? {})).length)
      next = { ...next, accountId: r.accountId, fill: { ...next.fill, account: entry.fill.account } }
    filled = remembered ? { ...next.fill, given: shop } : next.fill
    // A receipt's lines have their own categories; a shared purchase's take the operation's.
    if (r.splits.length && !share) return { ...r, accountId: next.accountId }
    const made = { ...r, categoryId: next.categoryId, accountId: next.accountId }
    return share ? withShare(made, share) : made
  }
  return updateOperation(id, follow, direct, () => useOperationsUi.setState((s) => (s.entryFill?.id === id ? { entryFill: { ...s.entryFill, fill: filled } } : s)))
}

/**
 * A docked operation keeps its kind (T657, D112 Q3 – as in a bulk change, T265): the docking is about it – the engine
 * reads it by the kind (XTB's money split by its pool, an income's by its split), another kind leaves it docking nothing
 * while Mostek still shows the delivery docked. Said where the kind would change, and beside the editor's kind field.
 */
export const DOCKED_KIND_REFUSAL = 'Podzielona operacja zachowuje rodzaj – najpierw cofnij jej podział (Pulpit → Podział wpływu).'

/** Does a docking name the operation (any of its records – as the bulk change's `dockedIds`)? */
export const dockedIn = (dockings: RecordMaps['dockings'] | undefined, id: string): boolean => Object.values(dockings ?? {}).some((e) => e.record.transactionId === id)

/** The edit would change the kind of a docked operation (T657): refused, said – checked again when it is written. */
function keepsDockedKind(id: string, fn: (r: Transaction) => Transaction): boolean {
  const { records } = useData.getState()
  const t = records.transactions[id]?.record
  if (!t || !dockedIn(records.dockings, id) || fn(t).kind === t.kind) return false
  toast(DOCKED_KIND_REFUSAL, 'error')
  return true
}

/**
 * An edit of an operation in its editor: written at once – or asked first when it changes a confirmed balance or the
 * bank's amount (F12; the question waits in `store/guard.ts` – AP-8). `direct` – a new entry being written (the user's own
 * first writing: nothing to ask). `done` runs once the edit is written: at once or after „Zmień mimo to”. false = not
 * written now. Another kind of a docked operation is never written (T657): refused before the question, and at
 * „Zmień mimo to” when it was docked meanwhile.
 */
export function updateOperation(id: string, fn: (r: Transaction) => Transaction, direct: boolean, done?: () => void): boolean {
  const write = () => {
    if (keepsDockedKind(id, fn)) return false
    const ok = updateRecord('transactions', id, fn)
    if (ok) done?.()
    return ok
  }
  const { records } = useData.getState()
  const t = records.transactions[id]?.record
  if (direct || !t) return write()
  if (keepsDockedKind(id, fn)) return false
  const next = fn(t)
  const changes = confirmedChanges([[t, next]], listOf(records.balances ?? {}))
  // The bank's amount of either side.
  const bank = (!!t.bank || !!t.counterBank) && next.amount !== t.amount
  if (!changes.length && !bank) return write()
  askGuard({ id, run: () => void write(), changes, bankAmount: bank ? t.amount : null })
  return false
}

/**
 * Another kind of an operation (N-PC-4, T362): only an expense is paid from a goal or a container of the cargo – a change
 * that unlinks one says so once it is written (after „Zmień mimo to” too – przegląd N2), with „Cofnij”: the fields the
 * change set, back while the operation still has the new kind; an edit made since stays (`kindUndone`). A docked one
 * keeps its kind (T657 – `updateOperation`); docked since the change, its „Cofnij” is refused the same way.
 */
export function changeKind(id: string, kind: TxKind, direct: boolean): boolean {
  let before: Transaction | null = null
  let after: Transaction | null = null
  const change = (r: Transaction) => {
    before = r
    after = withKind(r, kind)
    return after
  }
  return updateOperation(id, change, direct, () => {
    const was = before!
    const made = after!
    const lost = unlinkedBy(was, made)
    if (!lost.goals.length && !lost.containers.length) return
    const { records } = useData.getState()
    const names = [
      ...lost.goals.map((g) => `cel „${records.goals?.[g]?.record.name ?? '?'}”`),
      ...lost.containers.map((c) => `stała opłata „${records.containers?.[c]?.record.name ?? '?'}”`)
    ]
    toast(`Rodzaj „${TX_KIND_LABEL[kind]}” nie bierze pieniędzy z celu ani ze stałej opłaty – operację odpięto: ${names.join(', ')}.`, 'info', 8000, {
      label: 'Cofnij',
      run: () => {
        const cur = useData.getState().records.transactions[id]?.record
        if (!cur || cur.kind !== made.kind) return undoChanged()
        if (dockedIn(useData.getState().records.dockings, id)) return toast(DOCKED_KIND_REFUSAL, 'error')
        void updateRecord('transactions', id, (r) => kindUndone(r, was, made))
      }
    })
  })
}

export async function deleteOperation(t: Transaction, label: string): Promise<void> {
  if (useOperationsUi.getState().selectedId === t.id) {
    // The list comes in the editor's place, under the click that deleted it.
    closedNow()
    useOperationsUi.setState({ selectedId: null })
  }
  const state = useData.getState()
  // Its dockings go with it (B15): the ICTTJ payout docked on it docks again – with another operation, or Portfel XTB;
  // „Cofnij” brings them back too, along with any `covers` links from repayments (N-PC-14).
  const dockings = Object.values(state.records.dockings ?? {})
    .map((e) => e.record)
    .filter((d) => d.transactionId === t.id)
    .map((d) => d.id)
  const stripped = stripDeletedCovers(listOf(state.records.transactions), new Set([t.id]))
  const undoMore =
    dockings.length || stripped.length || t.covers.length
      ? async () => {
          if (dockings.length) await restoreDeleted('dockings', dockings)
          // A purchase it paid back deleted since: not named by the payment that came back (T642).
          const came = useData.getState().records.transactions
          const cur = came[t.id]?.record
          if (cur?.covers.some((c) => !came[c])) replaceRecords('transactions', [{ ...cur, covers: cur.covers.filter((c) => came[c]) }])
          if (stripped.length) {
            const now = useData.getState().records.transactions
            const back = stripped.flatMap(({ before, after }) => {
              const cur = now[before.id]?.record
              return cur && deepEqual(cur.covers, after.covers) ? [{ ...cur, covers: before.covers }] : []
            })
            if (back.length) replaceRecords('transactions', back)
          }
        }
      : undefined
  const ok = await deleteWithUndo('transactions', t.id, label, `Usunięto: ${label}.`, undefined, undoMore)
  if (ok) {
    if (dockings.length) await deleteRecords('dockings', dockings)
    if (stripped.length) replaceRecords('transactions', stripped.map((s) => s.after))
  }
}

/**
 * One operation deleted at once (P5, T1042): the editor's bin, the key Delete, the menu of one – „Cofnij” takes it back.
 * Asked first only when it changes a confirmed balance: the same question as an edit of the amount (F12). `label` – its name,
 * or how to write it: the editor's field typed in gives its value first.
 */
export function removeOperation(id: string, label: string | ((t: Transaction) => string)): void {
  if (!canWrite()) return
  // The phone's bin takes no focus from the field: left under the question, it would put its own over it.
  commitActiveField()
  const { records } = useData.getState()
  const t = records.transactions[id]?.record
  if (!t) return
  const run = () => {
    // As it is at the answer: a sync may have changed or taken it meanwhile.
    const cur = useData.getState().records.transactions[id]?.record
    if (!cur) return
    // Not ticked when „Cofnij” brings it back.
    tickOperations([id], false)
    dropAsks(id)
    void deleteOperation(cur, typeof label === 'string' ? label : label(cur))
  }
  const changes = confirmedChanges([[t, null]], listOf(records.balances ?? {}))
  if (changes.length) askGuard({ id, run, changes, bankAmount: null, deletes: true })
  else run()
}

/**
 * A change of the menu for one operation (P5, T1042): written at once, with the bulk change's „Cofnij” – no preview; the
 * question when it changes a confirmed balance. false – it does not fit the operation (the preview says why).
 */
export function changeOne(id: string, change: BulkChange, what: string, label: string): boolean {
  if (!canWrite()) return true
  const plan = bulkPlanOf([id], change)
  const [before] = plan.before
  if (!before) return false
  if (change.kind === 'delete') {
    removeOperation(id, label)
    return true
  }
  const changes = confirmedChanges([[before, plan.after[0] ?? null]], listOf(useData.getState().records.balances ?? {}))
  const run = () => void applyBulk(plan, what)
  if (changes.length) askGuard({ id, run, changes, bankAmount: null })
  else run()
  return true
}

/** One operation open in Operacje: its month, no filters hiding it (the bank's balances – F5, the rules – F22). */
export function openOperation(t: Pick<Transaction, 'id' | 'date'>): void {
  showFilter({ period: { kind: 'month', month: t.date.slice(0, 7) }, ...noNarrowing() })
  navigate({ page: 'operations' })
  selectOperation(t.id)
}

/** Every operation of this counterparty (F18: its brand, the whole history) – a view: the stored filter stays (B88). */
export function showBrand(t: Transaction, aliases?: BrandAliases): void {
  showFilter({ period: { kind: 'all' }, ...noNarrowing(), brands: [brandKeyOf(t, aliases)] })
}

/**
 * Operacje with the purchases household members finance, of the whole history (the bridge, the radar – D80); one
 * member's – their purchases still to be paid back (AP-19, AF-58).
 */
export function openRefundables(memberId?: string | null): void {
  showFilter({ period: { kind: 'all' }, ...noNarrowing(), ...refundablesFilter(memberId) })
  navigate({ page: 'operations' })
}

// ------------------------------------------------------------------ saved views (1.7.0, F18)

/** A saved view chosen: its filter on the list – the list's period stays unless the view keeps one. */
export function applyView(view: OperationView): void {
  const f = filterOf(view.filter, currentMonth)
  setFilter({ ...f, period: view.withPeriod ? f.period : useOperationsUi.getState().filter.period })
}

/** Is the list showing this view now (its chip marked). */
export const isShownView = (filter: OperationsFilter, view: OperationView): boolean => showsView(filter, view, currentMonth)

export const saveCurrentView = (name: string, withPeriod = false): boolean => saveView(name, withPeriod)

/** The list's filter saved as a view of the folder (F18): a chip on every computer; a view of the same name is replaced. */
export function saveView(name: string, withPeriod: boolean): boolean {
  const n = name.trim().slice(0, 80)
  if (!n || !canWrite()) return false
  const filter = viewFilter(useOperationsUi.getState().filter, withPeriod)
  return updateSettings((f) => {
    const views = f.settings.operationViews
    const same = views.find((v) => v.name.toLowerCase() === n.toLowerCase())
    const view: OperationView = { id: same?.id ?? newId(), name: n, filter, withPeriod }
    return { ...f, settings: { ...f.settings, operationViews: same ? views.map((v) => (v === same ? view : v)) : [...views, view] } }
  })
}

/** A view deleted – „Cofnij” puts it back in its place. */
export function deleteView(id: string): void {
  const views = useData.getState().fi?.settings.operationViews ?? []
  const at = views.findIndex((v) => v.id === id)
  const view = views[at]
  if (!view) return
  const without = (list: readonly OperationView[]) => list.filter((v) => v.id !== id)
  if (!updateSettings((f) => ({ ...f, settings: { ...f.settings, operationViews: without(f.settings.operationViews) } }))) return
  toast(`Widok „${view.name}” usunięty.`, 'info', 7000, {
    label: 'Cofnij',
    run: () => {
      const curViews = useData.getState().fi?.settings.operationViews ?? []
      if (curViews.some((v) => v.id === view.id || v.name.toLowerCase() === view.name.toLowerCase())) return undoChanged()
      void updateSettings((f) => {
        const list = without(f.settings.operationViews)
        list.splice(Math.min(at, list.length), 0, view)
        return { ...f, settings: { ...f.settings, operationViews: list } }
      })
    }
  })
}

// ------------------------------------------------------------------ bulk changes (1.7.0, F11)

export type { BulkChange, OpState } from './bulkModel'

export interface BulkPlan {
  change: BulkChange
  /** The operations the change takes, as they are now… */
  before: Transaction[]
  /** …and as it makes them (none for a deletion). */
  after: Transaction[]
  /**
   * Left as they are: the change does not fit them (a docked one's kind, a transfer onto its own other account, an
   * outflow of the bank made an income – T656).
   */
  skipped: number
  /** Written by a newer version of the app (B67). */
  newer: number
}

/** The ticked operations shown (no drafts), as their entries – `readOnly`: written by a newer version (B67). */
function tickedEntries(visibleIds: readonly string[]) {
  const { ticked } = useOperationsUi.getState()
  const data = useData.getState()
  return visibleIds.filter((id) => ticked[id] && !data.drafts[id]).flatMap((id) => (data.records.transactions[id] ? [data.records.transactions[id]!] : []))
}

/** The operations docked (their kind stays – `changedBy`). */
const dockedIds = (): ReadonlySet<string> => new Set(listOf(useData.getState().records.dockings).map((d) => d.transactionId))

/**
 * The ticked operations shown that a bulk change may write (no drafts, none of a newer version) and the docked ones – what
 * the menu reads for its marks and groups (`opState`, `bulkApplies` of `bulkModel.ts`); read when it opens, nothing kept.
 */
export function bulkTargets(visibleIds: readonly string[]): { records: Transaction[]; docked: ReadonlySet<string> } {
  return { records: tickedEntries(visibleIds).flatMap((e) => (e.readOnly ? [] : [e.record])), docked: dockedIds() }
}

/** The ticked operations shown that a change takes (F11) and what it makes of them – nothing written yet. */
export function bulkPlan(visibleIds: readonly string[], change: BulkChange): BulkPlan {
  return planOf(tickedEntries(visibleIds), change)
}

/**
 * A change of these operations (no drafts), ticked or not – „Ustaw regułę dla tytułu” takes the ones its title fits
 * (T535), „Ustaw też w N innych” the ones of the shop (T998); the same plan, preview and „Cofnij” as of the ticked ones.
 */
export function bulkPlanOf(ids: readonly string[], change: BulkChange): BulkPlan {
  const data = useData.getState()
  return planOf(
    ids.flatMap((id) => (data.records.transactions[id] && !data.drafts[id] ? [data.records.transactions[id]!] : [])),
    change
  )
}

function planOf(entries: ReadonlyArray<{ record: Transaction; readOnly: boolean }>, change: BulkChange): BulkPlan {
  const docked = dockedIds()
  const plan: BulkPlan = { change, before: [], after: [], skipped: 0, newer: entries.filter((e) => e.readOnly).length }
  for (const e of entries) {
    if (e.readOnly) continue
    const next = changedBy(e.record, change, docked)
    if (!next) plan.skipped++
    else if (next !== e.record) {
      plan.before.push(e.record)
      if (change.kind !== 'delete') plan.after.push(next)
    }
  }
  return plan
}

/** The preview's effect (F11, AP-38): the engine's now against with the change, the months gone by it moves, the pairs lost. */
export interface BulkEffect extends Effect {
  months: MonthEffect[]
  pairs: LostPair[]
}

/** Does the preview have nothing to show? */
export const noBulkEffect = (e: BulkEffect): boolean => noEffect(e) && !e.months.length && !e.pairs.length

/**
 * What the change does to today's energy, the envelopes, the balances, the shields and the goals; the loot and the
 * envelopes of the months it leaves (AP-38); the ICTTJ payouts losing their pair: the state the screens show (the
 * engine's, computed once) against the engine run with the change – its pairs not docked yet as the change leaves them.
 */
export function bulkEffect(plan: BulkPlan): BulkEffect | null {
  const input = fleetInputNow()
  const now = fleetNow()
  if (!input || !now || !plan.before.length) return null
  const gone = new Set(plan.change.kind === 'delete' ? plan.before.map((t) => t.id) : [])
  const stripped = gone.size ? new Map(stripDeletedCovers(input.transactions, gone).map((s) => [s.before.id, s.after])) : null
  const changed = new Map(plan.after.map((t) => [t.id, t]))
  const transactions = input.transactions.flatMap((t) => (gone.has(t.id) ? [] : [changed.get(t.id) ?? stripped?.get(t.id) ?? t]))
  const dockings = (input.dockings ?? []).filter((d) => !gone.has(d.transactionId))
  // The ICTTJ payouts and their pairs (T341): as now and as the change leaves them – the same list the panel Dokowanie reads.
  const { fi, records } = useData.getState()
  const snap = useIctj.getState().snap
  const start = fi ? budgetStartOf(fi.settings, listOf(records.balances), now.today) : null
  const ictj = fi && snap.status === 'ok' && snap.entries.length && start && start <= now.today
  const deliveriesBefore = ictj ? deliveriesFor(records, fi.settings.ictj.skipped, snap, start, now.today, fi.settings.import.coveredTo) : []
  const deliveriesAfter = ictj ? deliveriesOfLists(transactions, dockings, fi.settings.ictj.skipped, snap, start, now.today, fi.settings.import.coveredTo, listOf(records.balances)) : []
  const after = computeFleet({ ...input, transactions, dockings, ...(ictj ? { pendingPairs: pendingPairsOf(deliveriesAfter) } : {}) })
  return {
    ...effectOf(now, after),
    months: monthsEffectOf(now, after, {
      categories: input.settings.categories,
      plans: input.months ?? [],
      containers: input.containers,
      transactionsBefore: input.transactions,
      transactionsAfter: transactions,
      changed: [...plan.before, ...plan.after]
    }),
    pairs: pairsLost(deliveriesBefore, deliveriesAfter)
  }
}

/** The fields a change set (F11): „Cofnij” takes back these, while they are still the ones set (B66). */
function setFields(before: Transaction, after: Transaction): string[] {
  const keys = new Set([...Object.keys(before), ...Object.keys(after)])
  return [...keys].filter((k) => k !== 'updatedAt' && k !== 'updatedBy' && !deepEqual((before as Record<string, unknown>)[k], (after as Record<string, unknown>)[k]))
}

const BULK_LABEL: Record<BulkChange['kind'], string> = {
  delete: 'Usunięto',
  account: 'Przeniesiono na konto',
  kind: 'Zmieniono rodzaj',
  shift: 'Przesunięto datę',
  day: 'Zmieniono datę',
  tag: 'Dodano tag',
  tagsClear: 'Wyczyszczono tagi',
  impulse: 'Oznaczono jako impuls',
  explained: 'Oznaczono korekty jako wyjaśnione',
  category: 'Ustawiono kategorię',
  container: 'Przypisano do stałej opłaty',
  goal: 'Rozliczono z celu',
  loan: 'Przypisano do pożyczki',
  titleRule: 'Zastosowano regułę dla tytułu'
}

/** The toast's words of a change applied: the ones taking a field off say so. */
function bulkLabel(c: BulkChange): string {
  if (c.kind === 'tag' && !c.on) return 'Zdjęto tag'
  if (c.kind === 'impulse') return c.to === 'plan' ? 'Oznaczono jako plan' : c.to ? BULK_LABEL.impulse : 'Wyczyszczono plan / impuls'
  if (c.kind === 'explained' && !c.on) return 'Zdjęto oznaczenie „wyjaśniona” z korekt'
  if (c.kind === 'container' && !c.containerId) return 'Zdjęto ze stałej opłaty'
  if (c.kind === 'goal' && !c.goalId) return 'Zdjęto rozliczenie z celu'
  if (c.kind === 'loan' && !c.loanId) return 'Odłączono od pożyczki'
  return BULK_LABEL[c.kind]
}

export interface BulkApplyOptions {
  /**
   * The ticked operations stay ticked: the menu's toggles, which stay open on the same ones (D105), and a change of
   * operations not ticked (the title rule – T535, the shop's others – T998); a deletion clears them anyway.
   */
  keepTicked?: boolean
  /** Words of the toast after the count (the title rule: its rule remembered). */
  note?: string
  /** Taken back by the same „Cofnij”, after the operations (the title rule's rule – T535); not for a deletion. */
  undoMore?: () => void
}

/**
 * The plan's operations still as it read them (T549): the preview stays open while a sync, the autosave or another window
 * may change them – one changed since (or deleted) is left as it is, never written over with what the preview showed;
 * `changed` – how many, said by the toast (`undoKept`'s words). One a newer version of the app wrote since is left too,
 * counted with the plan's `newer` (as `SaveResult.newer` – T550), not as changed; `newerSince` – how many of them.
 */
function stillAsRead(plan: BulkPlan): { plan: BulkPlan; changed: number; newerSince: number } {
  const now = useData.getState().records.transactions
  const state = plan.before.map((b): 'keep' | 'changed' | 'newer' => {
    const cur = now[b.id]
    if (cur?.readOnly) return 'newer'
    return !!cur && sameContentAs(cur.record, b) ? 'keep' : 'changed'
  })
  const changed = state.filter((s) => s === 'changed').length
  const newerSince = state.filter((s) => s === 'newer').length
  if (!changed && !newerSince) return { plan, changed, newerSince }
  const keep = (_: unknown, i: number) => state[i] === 'keep'
  return {
    plan: { ...plan, before: plan.before.filter(keep), after: plan.after.filter(keep), newer: plan.newer + newerSince },
    changed,
    newerSince
  }
}

/**
 * Nothing of the plan written: every one of its operations changed since the preview read them (T549) or a newer version
 * of the app wrote it since (T550) – said which.
 */
function allChangedNote(changed: number, newer: number): void {
  const text = !newer
    ? changed === 1
      ? 'Nic nie zapisano – operacja zmieniła się od podglądu i zostaje, jak jest.'
      : `Nic nie zapisano – operacje zmieniły się od podglądu i zostają, jak są (${changed}).`
    : !changed
      ? newer === 1
        ? 'Nic nie zapisano – operację od podglądu zapisała nowsza wersja aplikacji; zostaje, jak jest.'
        : `Nic nie zapisano – operacje od podglądu zapisała nowsza wersja aplikacji; zostają, jak są (${newer}).`
      : `Nic nie zapisano – zmienione od podglądu zostają, jak są: ${changed}, zapisane przez nowszą wersję aplikacji: ${newer}.`
  toast(text, 'info', 7000)
}

/**
 * The change applied (F11), with one „Cofnij”: the deleted come back (with their dockings), the rest gets back its fields.
 * The operations changed since the plan was read stay as they are (`stillAsRead`). false – nothing written (a read-only
 * folder, nothing to change, all of them changed since).
 */
export async function applyBulk(read: BulkPlan, what = '', opts: BulkApplyOptions = {}): Promise<boolean> {
  if (!read.before.length || !canWrite()) return false
  const { plan, changed, newerSince } = stillAsRead(read)
  if (!plan.before.length) {
    allChangedNote(changed, newerSince)
    return false
  }
  const n = plan.before.length
  const tail = `${plan.skipped ? `, pominięte (zmiana do nich nie pasuje): ${plan.skipped}` : ''}${changed ? `, zmienione od podglądu zostają, jak są: ${changed}` : ''}${newerNote(plan.newer)}`
  if (!opts.keepTicked || plan.change.kind === 'delete') clearTicked()
  if (plan.change.kind === 'delete') {
    const ids = plan.before.map((t) => t.id)
    if (ids.includes(useOperationsUi.getState().selectedId ?? '')) useOperationsUi.setState({ selectedId: null })
    // Their dockings and `covers` references go with them (B15, N-PC-14) and come back with them – of the operations the disk
    // took off only, and at „Cofnij” of those that came back only (T642 – a restore refused midway: never a docking or a
    // `covers` naming an operation that is not there; a payment deleted with them comes back without those that did not).
    const state = useData.getState()
    const all = listOf(state.records.dockings)
    const allTxs = listOf(state.records.transactions)
    let dockings: typeof all = []
    let stripped: Array<{ before: Transaction; after: Transaction }> = []
    const deleted = new Set(
      await deleteManyWithUndo('transactions', ids, 'operacje', (k) => `Usunięto ${k} ${plural(k, 'operację', 'operacje', 'operacji')}${tail}.`, () => ({
        back: async (came) => {
          const now = useData.getState().records.transactions
          const here = (id: string) => came.has(id) || !!now[id]
          const back = stripped.flatMap(({ before, after }) => {
            const cur = now[before.id]?.record
            if (!cur || !deepEqual(cur.covers, after.covers)) return []
            const covers = before.covers.filter((id) => after.covers.includes(id) || came.has(id))
            return deepEqual(covers, after.covers) ? [] : [{ ...cur, covers }]
          })
          for (const id of came) {
            const cur = now[id]?.record
            if (cur?.covers.some((c) => !here(c))) back.push({ ...cur, covers: cur.covers.filter(here) })
          }
          if (back.length) replaceRecords('transactions', back)
          const again = dockings.filter((d) => came.has(d.transactionId)).map((d) => d.id)
          if (again.length) await restoreDeleted('dockings', again)
        }
      }))
    )
    dockings = all.filter((d) => deleted.has(d.transactionId))
    if (dockings.length) await deleteRecords('dockings', dockings.map((d) => d.id))
    stripped = stripDeletedCovers(allTxs, deleted)
    if (stripped.length) replaceRecords('transactions', stripped.map((s) => s.after))
    return deleted.size > 0
  }
  if (!replaceRecords('transactions', plan.after)) return false
  const pairs = plan.before.map((b, i) => ({ before: b, after: plan.after[i]!, fields: setFields(b, plan.after[i]!) }))
  const change = plan.change
  const undo = () => {
    const now = useData.getState().records.transactions
    // Docked since the change (T657): its kind is never taken back – it stays, counted and said (`dockedKindKept`).
    let docked: ReadonlySet<string> | null = null
    let refused = 0
    const back = pairs.flatMap(({ before, after, fields }) => {
      // Written by a newer version since (B67): this one never writes it – it stays, counted with the ones changed since.
      if (now[before.id]?.readOnly) return []
      // One tag is the change's field (the menu's toggles one after another): the other tags – set since too – stay.
      if (change.kind === 'tag') {
        const cur = now[before.id]?.record
        // Rewritten since into another kind: no longer the operation the change left (`undoKept` – it stays).
        const out = cur && cur.kind === after.kind ? tagUndone(cur, before, change) : null
        return out ? [out] : []
      }
      const cur = now[before.id]?.record as Record<string, unknown> | undefined
      if (!cur || !fields.every((k) => deepEqual(cur[k], (after as Record<string, unknown>)[k]))) return []
      if (fields.includes('kind') && (docked ??= dockedIds()).has(before.id)) {
        refused++
        return []
      }
      const out: Record<string, unknown> = { ...cur }
      for (const k of fields) {
        const v = (before as Record<string, unknown>)[k]
        if (v === undefined) delete out[k]
        else out[k] = v
      }
      return [out as Transaction]
    })
    replaceRecords('transactions', back)
    if (refused) dockedKindKept(back.length, refused, pairs.length - back.length - refused)
    else undoneNote(back.length, pairs.length)
    opts.undoMore?.()
  }
  toast(`${bulkLabel(plan.change)}${what ? ` ${what}` : ''}: ${n} ${plural(n, 'operacja', 'operacje', 'operacji')}${tail}${opts.note ?? ''}.`, 'success', 8000, { label: 'Cofnij', run: undo })
  return true
}
