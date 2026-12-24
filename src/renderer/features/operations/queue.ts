/**
 * Operacje → „Do uzupełnienia” (W4, T1040): the expenses without a category, each with its three likely ones to choose
 * from in the row. A row settled here stays in its place with „Cofnij” until the filter changes or the screen is left; the
 * hints of a row are counted once per view – no button moves under the pointer, and at 150 tys. operations a choice does
 * not count the whole history again. The computer's list and the phone's cards share it.
 */
import { create } from 'zustand'
import { addDays } from '@shared/calc/dates'
import type { CategoryIndex } from '@shared/calc/operations'
import { shareOf, withShare } from '@shared/calc/share'
import { categoryHints, hintEntryOf, type HintIndex, type HintReason } from '@shared/import/officer'
import { tellsWho } from '@shared/import/classify'
import { cleanBankName, operationName } from '@shared/import/names'
import { brandTargetOf, fold, hasOneCategory, inPeriod, isUncategorized, type OperationsFilter, type PeriodFilter } from '@shared/operationsView'
import type { Transaction } from '@shared/schema'
import { canWrite, updateRecord, useData } from '../../store/data'
import { hintIndexNow } from '../../store/officer'
import { toast } from '../../store/ui'
import { asLeft, leftNow, undoable } from '../../store/undo'
import { dayLabel } from '../../lib/format'

/** The list is the queue: the switch „Do uzupełnienia”, the inbox's and the import's view (the mark „bez kategorii”). */
export const isQueue = (f: OperationsFilter): boolean => f.marks.includes('uncategorized')

/** One guard for the whole list: the second click of a double click never lands on what came under the pointer. */
export const QUEUE_CLICKS = 'operations-queue'

// ------------------------------------------------------------------ what the view has shown

/** Memory of one view (its filter object): the rows it has shown, their hints, the history they were counted from. */
interface View {
  filter: OperationsFilter | null
  shown: Set<string>
  index: HintIndex | null
  hints: Map<string, { of: Transaction; cats: CategoryIndex; hints: RowHint[] }>
}
const newView = (filter: OperationsFilter | null): View => ({ filter, shown: new Set(), index: null, hints: new Map() })
let view = newView(null)
const viewOf = (filter: OperationsFilter): View => (view.filter === filter ? view : (view = newView(filter)))

const NONE: ReadonlySet<string> = new Set()
/** The rows this view has shown: they stay on its list once they have a category. Another filter – none. */
export const shownIn = (filter: OperationsFilter): ReadonlySet<string> => (view.filter === filter ? view.shown : NONE)

export function keepShown(filter: OperationsFilter, ids: Iterable<string>): void {
  const { shown } = viewOf(filter)
  for (const id of ids) shown.add(id)
}

/** The row the keys work on while no operation is open (with one open – that one). */
export const useQueueCursor = create<{ id: string | null }>(() => ({ id: null }))
export const setQueueCursor = (id: string | null): void => useQueueCursor.setState({ id })

/** The screen is left: the settled rows are gone from the queue at the next visit. */
export function leaveQueue(): void {
  view = newView(null)
  setQueueCursor(null)
}

// ------------------------------------------------------------------ the hints of a row

export interface RowHint {
  categoryId: string
  /** The category's own name – the button's; the whole one („Jedzenie · na mieście”) and where it comes from in the title. */
  name: string
  title: string
  reason: HintReason
}

const sameEntryOf = (a: Transaction, b: Transaction): boolean => a.counterparty === b.counterparty && a.title === b.title && a.amount === b.amount && a.accountId === b.accountId && a.bank?.counterparty === b.bank?.counterparty

function hintsOf(t: Transaction, cats: CategoryIndex, index: HintIndex): RowHint[] {
  const imp = useData.getState().fi?.settings.import
  return categoryHints(hintEntryOf(t), index, { rules: imp?.rules ?? [], aliases: imp?.aliases ?? {}, categories: cats }).map((h) => ({
    categoryId: h.categoryId,
    name: cats.byId.get(h.categoryId)?.name ?? '',
    title: `${cats.label(h.categoryId)} – ${h.text}`,
    reason: h.reason
  }))
}

/** The likely categories of a row (the first – the most likely), the same for as long as the view lasts. */
export function rowHints(t: Transaction, filter: OperationsFilter, cats: CategoryIndex): RowHint[] {
  const v = viewOf(filter)
  const memo = v.hints.get(t.id)
  if (memo && memo.cats === cats && sameEntryOf(memo.of, t)) return memo.hints
  v.index ??= hintIndexNow()
  const hints = hintsOf(t, cats, v.index)
  v.hints.set(t.id, { of: t, cats, hints })
  return hints
}

/**
 * The hints of the list „Wszystkie” follow the operations (its rows keep their place anyway): counted anew once the last
 * change is behind (`OperationsPage`), not at each. true – they differ, the rows are drawn again.
 */
export function refreshHints(filter: OperationsFilter): boolean {
  if (view.filter !== filter || !view.index || view.index === hintIndexNow()) return false
  view.index = null
  view.hints.clear()
  return true
}

/** A guess of the operation's own (its shop, its name, its title) – not only the user's most used category. */
export const isGuess = (h: RowHint | undefined): h is RowHint => !!h && h.reason !== 'frequent'

// ------------------------------------------------------------------ the rows

/** One category fits it: the row offers the hints. A receipt with a part left without one is opened instead. */
export const takesHint = (t: Transaction): boolean => isUncategorized(t) && hasOneCategory(t)

/** Its category was set and can be taken off the row („Cofnij”); a receipt's or another kind's – in its details. */
export const canTakeBack = (t: Transaction): boolean => hasOneCategory(t) && !!t.categoryId && !isUncategorized(t)

/**
 * The small line under the name: the day, the account, the bank's title when it says more. `short` (the phone) – one of
 * the two: the title of an operation whose name tells nobody („BLIK 48501”), else the account.
 */
export function rowDetail(t: Transaction, account: string, today: string, short = false): string {
  const day = t.date.slice(0, 4) === today.slice(0, 4) ? dayLabel(t.date) : `${dayLabel(t.date)} ${t.date.slice(0, 4)}`
  const own = t.bank ? cleanBankName(t.title) : t.title.trim()
  const title = own && !fold(own).includes(fold(operationName(t))) ? own : ''
  if (!short) return [day, account, title].filter(Boolean).join(' · ')
  const nameless = !!title && !tellsWho({ counterparty: t.bank ? t.bank.counterparty : t.counterparty, operation: t.bank?.operation }, brandTargetOf(t).brand)
  return `${day} · ${nameless ? title : account}`
}

// ------------------------------------------------------------------ how many wait

/** The months before the list's one, from the budget's start on (O4); null – the list shows no month or the first one. */
export function earlierPeriod(period: PeriodFilter, start: string | null): Extract<PeriodFilter, { kind: 'range' }> | null {
  if (period.kind !== 'month' || !start) return null
  const to = addDays(`${period.month}-01`, -1)
  return start <= to ? { kind: 'range', from: start, to } : null
}

/** „Do uzupełnienia (now, wcześniej earlier)”: the expenses without a category of the period and of the months before it. */
export function countWaiting(all: readonly Transaction[], drafts: Readonly<Record<string, unknown>>, period: PeriodFilter, start: string | null): { now: number; earlier: number } {
  const before = earlierPeriod(period, start)
  const out = { now: 0, earlier: 0 }
  for (const t of all) {
    const now = inPeriod(t.date, period)
    if (!now && !(before && inPeriod(t.date, before))) continue
    if (drafts[t.id] || !isUncategorized(t)) continue
    out[now ? 'now' : 'earlier']++
  }
  return out
}

// ------------------------------------------------------------------ the choice

const withCategory = (t: Transaction, categoryId: string | null): Transaction => {
  // A shared purchase's lines take the category with it (D83).
  const share = shareOf(t)
  return share ? withShare({ ...t, categoryId }, share) : { ...t, categoryId }
}

/** One click on a category: written at once. false – nothing written (a read-only folder or entry, already settled). */
export function chooseCategory(id: string, categoryId: string): boolean {
  if (!canWrite()) return false
  const t = useData.getState().records.transactions[id]?.record
  if (!t || !takesHint(t)) return false
  return updateRecord('transactions', id, (r) => withCategory(r, categoryId))
}

/**
 * „Cofnij” of the row: without a category again – of the operation as the row shows it (`seen`); changed since (the other
 * device's sync), it stays and is said.
 */
export function takeBackCategory(seen: Transaction): boolean {
  if (!canWrite() || !canTakeBack(seen)) return false
  if (!undoable([seen], (t) => asLeft('transactions', t.id, t)).length) return false
  return updateRecord('transactions', seen.id, (r) => withCategory(r, null))
}

/** The same choice in the list „Wszystkie”, where the row keeps no „Cofnij”: the message has it. */
export function chooseWithToast(id: string, categoryId: string, name: string, label: string): boolean {
  if (!chooseCategory(id, categoryId)) return false
  const left = leftNow('transactions', id)
  toast(`${name}: ${label}.`, 'success', 8000, {
    label: 'Cofnij',
    run: () => {
      // Only the category, while it is still the one chosen: a note written since stays (B66).
      const cur = leftNow('transactions', id)
      if (undoable([left], (l) => !!cur && !!l && cur.categoryId === l.categoryId && canTakeBack(cur)).length) updateRecord('transactions', id, (r) => withCategory(r, null))
    }
  })
  return true
}
