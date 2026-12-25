import { useCallback, useContext, useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { defaultKeyExtractor, useVirtualizer } from '@tanstack/react-virtual'
import { addMonths, warsawNow, weekdayOf } from '@shared/calc/dates'
import { notesOf } from '@shared/calc/operations'
import { tagsText } from '@shared/calc/tags'
import { useMarkFlags } from '../sensors/state'
import { MARK_LABEL, OPERATION_MARKS, amountTone, asideOfOperations, isUncategorized, marksOf, matchesFilter, needsLog, noteLineOf, noNarrowing, sortOperations, sumOperations, type MarkFlags, type OperationMark, type OperationsFilter, type PeriodFilter } from '@shared/operationsView'
import { useDuplicateCount } from '../import/DuplicatesPanel'
import { budgetStartOf } from '@shared/calc/fleet'
import { BulkBar } from './BulkBar'
import { BulkPreviewHost } from './BulkChange'
import { OperationsMenu, openOperationsMenu } from './OperationsMenu'
import { tickedIn } from './rangeSelect'
import { previewBulk } from './bulkPreview'
import { emptyChoices, nextAfterLeave, worksUncategorized } from './listFlow'
import { sameShopOffer } from './sameShop'
import { CompactContext } from '../../components/compact'
import { ColumnsMenu, ExportVisible, FILTER_BUTTON, MoreFilters, SortHeader, ViewsBar, viewable } from './ListTools'
import { columnsTemplate, useOperationColumns, type OperationColumn } from './columns'
import { TX_KIND_LABEL, TX_KINDS, type Transaction, type TxKind } from '@shared/schema'
import { canWrite, discardDraft, listOf, useData, useFolderLocked } from '../../store/data'
import { useFleet, useMinute } from '../../store/fleet'
import { navigate, toast, useUi } from '../../store/ui'
import { showPanel } from '../../store/layout'
import { usePanels } from '../../store/panels'
import { DateField, plnText, signedPln } from '../../components/fields'
import { foreignText, rateText } from '@shared/foreign'
import { IconChevronDown, IconSearch, IconSidebarRight } from '../../components/icons'
import { PaneEdge, usePaneWidth } from '../../components/layout'
import { Popover } from '../../components/Popover'
import { Badge, Kbd, cx } from '../../components/ui'
import { WEEKDAY_PL, periodLabel, plDate, plural } from '../../lib/format'
import { AMOUNT_TONE_CLASS } from '../../lib/amountTone'
import { useEchoGuard } from '../../lib/afterClose'
import { OperationEditor, operationLabel } from './OperationEditor'
import { CompleteSwitch } from './CompleteSwitch'
import { CategoryButton, DETAILS_KEY, QUEUE_GRID, QueueRow } from './QueueRow'
import { focusRow, rowEvents } from './rowEvents'
import { RowTick } from './RowTick'
import { chooseCategory, countWaiting, earlierPeriod, isQueue, keepShown, leaveQueue, refreshHints, rowHints, setQueueCursor, shownIn, takesHint, useQueueCursor } from './queue'
import { operationRowText } from './rowText'
import { useAccounts, useCategories } from './pickers'
import { clearTicked, extendTickFromCursor, followCurrentMonth, removeOperation, resetFilter, selectOperation, setFilter, showFilter, showStoredFilter, tickAllVisible, tickOnly, tickOperations, useOperationsUi } from './state'
import { useMembers } from '../household/actions'
import { useRecordList } from '../../store/records'
import { useUnusual } from '../../store/shops'
import { EveningReport } from '../evening/EveningReport'
import { openDocking, useDeliveries } from '../dock/state'

/**
 * Below 1200 px the details lie over the list as a sliding panel, the list keeps the page's width (the amount never cut).
 * The classes of the panel say the same: Tailwind's `max-[1200px]:` is `width < 1200px`, `min-[1200px]:` is the rest – no
 * width between them (a zoomed window has fractions of a pixel).
 */
const NARROW_QUERY = '(width < 1200px)'
const ROW = 45
/** A row of „Do uzupełnienia” (W4) – measured: narrow, its categories go under the name. */
const QUEUE_ROW = 52
/** The guesses of „Wszystkie” are counted anew this long after the last change (0,1 s at 150 tys. operacji). */
const GUESSES_AFTER_MS = 1500

const TONE_CLASS = AMOUNT_TONE_CLASS

/** Is the row of the virtual list on the screen (not only drawn beyond its edge)? */
const inSight = (v: { start: number; end: number }, el: HTMLElement | null): boolean => !!el && v.end > el.scrollTop && v.start < el.scrollTop + el.clientHeight

/**
 * The period of the list as a menu (6a): the month's moves ‹ › are the page bar's (`PageBar` – while the period is a month);
 * here the current month, the whole history and a range „od – do”.
 */
function PeriodMenu({ period }: { period: PeriodFilter }) {
  return (
    <Popover
      buttonClassName={FILTER_BUTTON}
      label={
        <>
          <span data-testid="operations-period">{periodLabel(period)}</span>
          <IconChevronDown size={14} />
        </>
      }
      width={250}
      testId="operations-period-menu"
    >
      {(close) => (
        <div className="flex flex-col gap-1">
          <button
            type="button"
            className="btn justify-start"
            onClick={() => {
              setFilter({ period: { kind: 'month', month: warsawNow().month } })
              close()
            }}
          >
            Bieżący miesiąc
          </button>
          <button
            type="button"
            className="btn justify-start"
            onClick={() => {
              setFilter({ period: { kind: 'all' } })
              close()
            }}
            data-testid="operations-period-all"
          >
            Cała historia
          </button>
          <label className="mt-1 flex items-center gap-2 text-muted">
            od
            <DateField
              allowEmpty
              placeholder="dd.mm.rrrr"
              value={period.kind === 'range' ? period.from : null}
              onChange={(from) => setFilter({ period: { kind: 'range', from, to: period.kind === 'range' ? period.to : null } })}
              aria-label="Okres od"
              data-testid="operations-period-from"
            />
          </label>
          <label className="flex items-center gap-2 text-muted">
            do
            <DateField
              allowEmpty
              placeholder="dd.mm.rrrr"
              value={period.kind === 'range' ? period.to : null}
              onChange={(to) => setFilter({ period: { kind: 'range', from: period.kind === 'range' ? period.from : null, to } })}
              aria-label="Okres do"
              data-testid="operations-period-to"
            />
          </label>
        </div>
      )}
    </Popover>
  )
}

/**
 * The category menu: the main categories with their subcategories under them (F18 – a main one takes its
 * subcategories, a subcategory alone too); one of the filter archived or unknown since (B82) shown, so it can be unticked.
 */
function categoryOptions(cats: ReturnType<typeof useCategories>, picked: readonly string[]): Array<{ value: string; label: string }> {
  const live = cats.mains
    .filter((c) => !c.archived)
    .flatMap((c) => [{ value: c.id, label: c.name }, ...cats.childrenOf(c.id).filter((x) => !x.archived).map((x) => ({ value: x.id, label: `\u00a0\u00a0\u00a0· ${x.name}` }))])
  const gone = picked.filter((id) => id && !live.some((o) => o.value === id)).map((id) => ({ value: id, label: cats.byId.has(id) ? `${cats.label(id)} (archiwum)` : 'nieznana kategoria' }))
  return [...live, ...gone, { value: '', label: 'bez kategorii' }]
}

function CheckMenu<T extends string>({
  label,
  options,
  value,
  onChange,
  testId,
  note
}: {
  label: string
  options: Array<{ value: T; label: string }>
  value: T[]
  onChange: (v: T[]) => void
  testId: string
  note?: string
}) {
  // A subcategory's label without its indent (F18).
  const summary = value.length === 0 ? 'wszystkie' : value.length <= 2 ? value.map((v) => (options.find((o) => o.value === v)?.label ?? v).replace(/^[\s\u00a0·]+/, '')).join(', ') : `${value.length} z ${options.length}`
  return (
    <Popover
      buttonClassName={FILTER_BUTTON}
      pressed={value.length > 0}
      width={240}
      testId={testId}
      panelTestId={`${testId}-menu`}
      label={
        <>
          {label}: <span className="ml-1">{summary}</span>
          <IconChevronDown size={14} />
        </>
      }
    >
      {() => (
        <div className="flex max-h-[320px] flex-col gap-1 overflow-y-auto">
          {options.map((o) => (
            <label key={o.value} className="flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={value.includes(o.value)}
                onChange={() => onChange(value.includes(o.value) ? value.filter((x) => x !== o.value) : [...value, o.value])}
                data-testid={`${testId}-${o.value || 'none'}`}
              />
              {o.label}
            </label>
          ))}
          <button type="button" className="mt-1 self-start text-dim hover:text-fg-strong" onClick={() => onChange([])}>
            wszystkie
          </button>
          {note && <span className="text-[12px] text-muted">{note}</span>}
        </div>
      )}
    </Popover>
  )
}

/** Where a new entry says „nowa operacja” (D89): the first of these shown. */
const DRAFT_COLUMNS: readonly OperationColumn[] = ['counterparty', 'note', 'category', 'account', 'tags']

/** The columns shown (D89): the list's grid and which cells a row draws. */
interface Columns {
  template: string
  shown: (c: OperationColumn) => boolean
}

function Row({ t, selected, tabbable, top, view, filter, flags, columns, getOrder, dock }: { t: Transaction; selected: boolean; tabbable: boolean; top: number; view: string | null; filter: OperationsFilter; flags: MarkFlags; columns: Columns; getOrder: () => readonly string[]; dock: string | null }) {
  const cats = useCategories()
  const accounts = useAccounts()
  const orders = useData((s) => s.fi?.settings.orders)
  const draft = useData((s) => !!s.drafts[t.id])
  const unusual = useUnusual()
  const marks = orders ? marksOf(t, orders, flags) : []
  const tone = amountTone(t)
  const members = useMembers()
  const loans = useRecordList('loans')
  // The category, the accounts of a transfer (F10), the money on the list's account – as on the phone's cards.
  const { name, category, shown: categoryShown, none, uncategorized, account, amount } = operationRowText(t, { categories: cats, accounts, members, view, loans })
  // A member's purchase says in its one badge how much of it is paid back (D91): „domownik · oddane”.
  const repaid = marks.find((m) => m === 'owed' || m === 'partlyRepaid' || m === 'repaid')
  const shownMarks = marks.filter((m): m is Exclude<OperationMark, 'bank' | 'manual' | 'uncategorized' | 'split'> => !['bank', 'manual', 'uncategorized', 'split', 'owed', 'partlyRepaid', 'repaid'].includes(m))
  const ticked = useOperationsUi((s) => !!s.ticked[t.id])
  // The menu under the right button is the desktop's (D105) – the phone has no right button.
  const compact = useContext(CompactContext)
  const { shown } = columns
  const tags = shown('tags') ? tagsText(t) : ''
  // A new entry says so in the first text column shown (the counterparty's – hidden, the next one; none – the date).
  const draftIn = draft ? (DRAFT_COLUMNS.find(shown) ?? null) : null
  const NEW = <span className="text-accent">nowa operacja</span>
  // „Do uzupełnienia” (6a): an expense without a category or an inflow of the trading account waiting for its split – the cell
  // says so with a button, the name in bold.
  const needsCategory = !draft && uncategorized
  const needsAction = needsCategory || (!draft && !!dock)
  return (
    <div
      data-testid="operation-row"
      data-key={t.id}
      data-ticked={ticked ? '1' : undefined}
      // One row takes the Tab stop (the selected one, else the first): the keys work on the row in focus (UX-71).
      tabIndex={tabbable ? 0 : -1}
      {...rowEvents(t, { draft, menu: !compact, getOrder })}
      className={cx(
        'absolute left-0 grid w-full items-center gap-x-2 border-b border-line px-3 text-[14px]',
        selected ? 'bg-selected' : ticked ? 'bg-tint hover:bg-hover' : 'hover:bg-hover'
      )}
      style={{ top, height: ROW, gridTemplateColumns: columns.template }}
    >
      <RowTick id={t.id} draft={draft} getOrder={getOrder} />
      <span className={cx('num truncate', draft && !draftIn ? 'text-accent' : 'text-fg')} title={draft && !draftIn ? 'nowa operacja' : undefined}>
        {t.date.slice(8, 10)}.{t.date.slice(5, 7)} <span className="text-[13px] text-muted">{WEEKDAY_PL[weekdayOf(t.date)]}</span>
      </span>
      {shown('time') && <span className="num text-muted">{t.time ?? '–'}</span>}
      {shown('counterparty') && (
        <span className={cx('min-w-0 truncate', needsAction ? 'font-semibold text-fg-strong' : 'text-fg-strong')} title={draft ? undefined : name}>
          {draftIn === 'counterparty' ? NEW : name}
        </span>
      )}
      {shown('category') && (
        <span className={cx('min-w-0 truncate', none ? 'text-muted' : 'text-fg')} title={category || undefined}>
          {draftIn === 'category' ? (
            NEW
          ) : dock ? (
            <button
              type="button"
              className="btn h-7 text-accent"
              onClick={(e) => {
                e.stopPropagation()
                openDocking(dock)
              }}
              title="Podziel ten wpływ z konta maklerskiego (okno podziału wpływu)"
              data-testid="operation-row-dock"
            >
              Podziel wpływ
            </button>
          ) : needsCategory ? (
            <CategoryButton t={t} name={name} filter={filter} />
          ) : (
            categoryShown
          )}
        </span>
      )}
      {shown('account') && (
        <span className="min-w-0 truncate text-muted" title={account} data-testid="operation-row-account">
          {draftIn === 'account' ? NEW : account}
        </span>
      )}
      {/* D89: what the operation is – its note (the receipt lines' without one), the whole in the hint. */}
      {shown('note') && (
        <span className="min-w-0 truncate text-[13px] text-muted" title={notesOf(t).join('\n') || undefined} data-testid="operation-row-note">
          {draftIn === 'note' ? NEW : noteLineOf(t)}
        </span>
      )}
      {/* F17: the operation's tags and its lines'. */}
      {shown('tags') && (
        <span className="min-w-0 truncate text-[13px] text-muted" title={tags || undefined} data-testid="operation-row-tags">
          {draftIn === 'tags' ? NEW : tags}
        </span>
      )}
      {shown('marks') && (
        <span className="flex min-w-0 items-center justify-end gap-1 overflow-hidden">
          {shownMarks.map((m) => (
            <Badge key={m} tone={m === 'impulse' || m === 'night' || m === 'pending' || m === 'anomaly' ? 'warn' : 'default'}>
              {m === 'refundable' && repaid ? `${MARK_LABEL[m]} · ${MARK_LABEL[repaid]}` : MARK_LABEL[m]}
            </Badge>
          ))}
          {/* AP-48 (T493): the amount in its currency – information beside the złoty, the rate in the hint. */}
          {t.foreign && (
            <Badge title={`Kwota w walucie: ${foreignText(t.foreign, plnText)}${rateText(amount, t.foreign) ? ` · ${rateText(amount, t.foreign)}` : ''}`} data-testid="operation-row-foreign">
              {foreignText(t.foreign, plnText)}
            </Badge>
          )}
          {orders && needsLog(t, orders, unusual) && (
            <Badge tone="warn" title="Nietypowy zakup od progu: plan czy impuls?" data-testid="operation-row-asks">
              ?
            </Badge>
          )}
        </span>
      )}
      <span className={cx('num text-right', TONE_CLASS[tone])} title={t.foreign ? `w walucie: ${foreignText(t.foreign, plnText)}` : undefined} data-testid="operation-amount-cell">
        {signedPln(amount)}
      </span>
    </div>
  )
}

/** The ways out of a list that shows nothing (UX-14): the month before, the whole history, no filters. */
function EmptyChoices({ filter }: { filter: OperationsFilter }) {
  const choices = emptyChoices(filter)
  const month = filter.period.kind === 'month' ? filter.period.month : null
  return (
    <div className="flex items-center gap-2" data-testid="operations-empty">
      {choices.includes('prev') && month && (
        <button type="button" className="btn" onClick={() => setFilter({ period: { kind: 'month', month: addMonths(month, -1) } })} data-testid="operations-empty-prev">
          Poprzedni miesiąc
        </button>
      )}
      {choices.includes('all') && (
        <button type="button" className="btn" onClick={() => setFilter({ period: { kind: 'all' } })} data-testid="operations-empty-all">
          Cała historia
        </button>
      )}
      {choices.includes('clear') && (
        <button type="button" className="btn" onClick={resetFilter} data-testid="operations-empty-clear">
          Wyczyść filtry
        </button>
      )}
    </div>
  )
}

/** Duplicates waiting (D77): to the import screen, where they are merged. */
function DuplicatesLink() {
  const n = useDuplicateCount()
  if (!n) return null
  return (
    <button type="button" className="text-accent hover:underline" onClick={() => navigate({ page: 'import' })} title="Ta sama operacja dwa razy – scal na ekranie Import" data-testid="operations-duplicates">
      Możliwe duplikaty: {n}
    </button>
  )
}

/** Tick every operation the filters and the search show (or none). */
function TickAll({ rows }: { rows: readonly Transaction[] }) {
  const drafts = useData((s) => s.drafts)
  // A new entry being written is no operation yet.
  const ids = useMemo(() => rows.filter((t) => !drafts[t.id]).map((t) => t.id), [rows, drafts])
  const all = useOperationsUi((s) => ids.length > 0 && ids.every((id) => s.ticked[id]))
  return (
    <input
      type="checkbox"
      checked={all}
      disabled={!ids.length}
      onChange={(e) => tickOperations(ids, e.currentTarget.checked)}
      title="Zaznacz wszystkie widoczne (wynik wyszukiwania i filtrów)"
      aria-label="Zaznacz wszystkie widoczne"
      data-testid="operations-tick-all"
    />
  )
}

/** A figure over the list (6a): its name in 13 px, the value 16 px / 600 under it. */
function Figure({ label, title, children }: { label: string; title?: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-1" title={title}>
      <span className="text-[13px] text-muted">{label}</span>
      <span className="flex flex-wrap items-baseline gap-x-3 text-[16px]">{children}</span>
    </div>
  )
}

export function OperationsPage() {
  const records = useData((s) => s.records.transactions)
  const drafts = useData((s) => s.drafts)
  const fi = useData((s) => s.fi)
  const filter = useOperationsUi((s) => s.filter)
  const selectedId = useOperationsUi((s) => s.selectedId)
  const shown = useOperationsUi((s) => s.shown)
  // A new month in Warsaw moves the list's current month on (B81 – the app lives in the tray for weeks).
  const minute = useMinute()
  const today = warsawNow(new Date(minute)).date
  useEffect(() => followCurrentMonth(warsawNow(new Date(minute)).month), [minute])
  const locked = useFolderLocked()
  const cats = useCategories()
  const accounts = useAccounts()
  const fleet = useFleet()
  const detailsHidden = usePanels((s) => !!s[DETAILS_KEY]?.hidden)
  const details = usePaneWidth('szczegoly', 400, 320, 640)
  const scrollRef = useRef<HTMLDivElement>(null)
  const searchRef = useRef<HTMLInputElement>(null)
  const deferred = useDeferredValue(filter)
  const hidden = useOperationColumns((s) => s.hidden)
  const columns = useMemo<Columns>(() => ({ template: columnsTemplate(hidden), shown: (c) => !hidden.includes(c) }), [hidden])

  const all = useMemo(() => listOf(records), [records])
  // The marks „nietypowa” and „czeka na zwrot” (F31, F34).
  const flags = useMarkFlags()
  const keptId = useOperationsUi((s) => s.keptId)
  // „Do uzupełnienia” (W4): its own rows; the ones it has shown stay once they have a category.
  const queue = isQueue(deferred)
  const rows = useMemo(() => {
    if (!fi) return []
    const kept = queue ? shownIn(deferred) : null
    const ctx = { categories: cats, accounts, orders: fi.settings.orders, aliases: fi.settings.import.aliases, flags }
    // A new entry being written always shows, whatever the filters – and once written while the filter stays (AP-34:
    // Ctrl+N keeps the search); the list in the order chosen (F18).
    return sortOperations(
      all.filter((t) => drafts[t.id] || t.id === keptId || kept?.has(t.id) || matchesFilter(t, deferred, ctx)),
      deferred.sort
    )
  }, [all, deferred, queue, cats, accounts, fi, drafts, flags, keptId])
  useLayoutEffect(() => {
    if (queue) keepShown(deferred, rows.filter((t) => !drafts[t.id]).map((t) => t.id))
  }, [queue, deferred, rows, drafts])
  useEffect(() => leaveQueue, [])
  // The settled rows are in sight only: the figures, the export and „zaznacz wszystkie” take the ones still waiting.
  const waiting = useMemo(() => (queue ? rows.filter((t) => drafts[t.id] || isUncategorized(t)) : rows), [queue, rows, drafts])
  // The rows a range is taken in (D105): as shown, a new entry left out; read at click time, so a row needs no new props.
  const order = useMemo(() => rows.filter((t) => !drafts[t.id]).map((t) => t.id), [rows, drafts])
  const orderRef = useRef(order)
  orderRef.current = order
  const getOrder = useCallback(() => orderRef.current, [])
  const flow = useMemo(() => (waiting === rows ? order : waiting.filter((t) => !drafts[t.id]).map((t) => t.id)), [waiting, rows, order, drafts])
  const sums = useMemo(() => sumOperations(waiting), [waiting])
  // „Do uzupełnienia” (6a): the expenses of the period without a category (the same meaning as the mark and the filter
  // „bez kategorii”, N50) – whatever the other filters say; and the inflows of the trading account waiting for their split.
  // „wcześniej” (O4) – the months before the list's one, from the budget's start.
  const period = deferred.period
  const balanceRecords = useRecordList('balances')
  const start = useMemo(() => (fi ? budgetStartOf(fi.settings, balanceRecords) : null), [fi, balanceRecords])
  const { now: toComplete, earlier } = useMemo(() => countWaiting(all, drafts, period, start), [all, drafts, period, start])
  const deliveries = useDeliveries()
  const docks = useMemo(() => new Map(deliveries.flatMap((d) => (d.transaction && (d.state === 'pending' || d.state === 'waiting') ? [[d.transaction.id, d.key] as const] : []))), [deliveries])
  const view = deferred.accounts.length === 1 ? deferred.accounts[0]! : null
  const aside = useMemo(() => asideOfOperations(waiting, view), [waiting, view])
  const queueKey = useCallback((i: number) => rows[i]?.id ?? i, [rows])
  const virtualizer = useVirtualizer({ count: rows.length, getScrollElement: () => scrollRef.current, estimateSize: () => (queue ? QUEUE_ROW : ROW), overscan: 20, getItemKey: queue ? queueKey : defaultKeyExtractor })
  // Without an operation chosen the editor is hidden and the list takes the width (UX-77).
  const hasSelected = !!selectedId && !!records[selectedId]
  // The row the keys work on: the operation open; in the queue with none open – its own cursor, at first the first to complete.
  const queueCursor = useQueueCursor((s) => s.id)
  const cursorId = !queue || hasSelected ? selectedId : queueCursor && order.includes(queueCursor) ? queueCursor : (flow[0] ?? order[0] ?? null)
  const cursorIndex = rows.findIndex((t) => t.id === cursorId)
  useEffect(() => {
    if (queue && selectedId) setQueueCursor(selectedId)
  }, [queue, selectedId])
  const showDetails = hasSelected && !detailsHidden

  // UX-15: in a list of operations without a category the one just given a category leaves it – the cursor goes on to the
  // next one (the focus with it, when it was in the editor or the list) and the toast says how many are left.
  const trail = useRef<{ order: readonly string[]; selectedId: string | null; filter: unknown } | null>(null)
  const wantFocus = useRef(false)
  useEffect(() => {
    const prev = trail.current
    trail.current = { order, selectedId, filter: deferred }
    if (!prev || !selectedId || prev.selectedId !== selectedId || prev.filter !== deferred) return
    // Only a change of the data moves the cursor: not a new filter, not a deleted operation, not a new entry.
    if (queue || !worksUncategorized(deferred) || !prev.order.includes(selectedId) || order.includes(selectedId)) return
    const data = useData.getState()
    if (!data.records.transactions[selectedId] || data.drafts[selectedId]) return
    const next = nextAfterLeave(prev.order, selectedId, order)
    const active = document.activeElement
    wantFocus.current = !!active && (active === document.body || !!active.closest('[data-panel="operations:Szczegóły"], [data-testid="operations-list"]'))
    selectOperation(next)
    const at = next ? order.indexOf(next) : -1
    if (at >= 0) virtualizer.scrollToIndex(at, { align: 'auto' })
    // The editor shows the next one already: the shop's others are offered here (T998).
    const same = sameShopOffer(selectedId, cats)
    toast(next ? `Zostało do skategoryzowania: ${order.length}.` : 'Wszystkie operacje z tej listy mają kategorię.', 'info', 3200, same ? { label: same.text, run: same.run } : undefined)
  }, [order, selectedId, deferred, queue, virtualizer, cats])

  // The queue: the row stays, the cursor goes on from the one just settled (or deleted) to the next to complete – and the
  // open editor with it; after the last one it closes.
  const queueTrail = useRef<{ flow: readonly string[]; cursorId: string | null; filter: unknown } | null>(null)
  useEffect(() => {
    const prev = queueTrail.current
    queueTrail.current = queue ? { flow, cursorId, filter: deferred } : null
    const id = prev?.cursorId
    if (!queue || !id || prev.filter !== deferred || !prev.flow.includes(id) || flow.includes(id)) return
    // Still on the list, but the cursor has gone elsewhere meanwhile: it stays there.
    const here = order.includes(id)
    if (here && cursorId !== id) return
    const next = nextAfterLeave(prev.flow, id, flow)
    const active = document.activeElement
    wantFocus.current = !!active && (active === document.body || !!active.closest('[data-panel="operations:Szczegóły"], [data-testid="operations-list"]'))
    if (selectedId === id) selectOperation(next)
    setQueueCursor(next ?? (here ? id : null))
    const at = next ? rows.findIndex((t) => t.id === next) : -1
    if (at >= 0) virtualizer.scrollToIndex(at, { align: 'auto' })
  }, [queue, flow, order, rows, cursorId, selectedId, deferred, virtualizer])
  const choose = useCallback(
    (id: string, categoryId: string): boolean => {
      // Its cursor moves on from the row just settled; with an operation open the cursor is that one's.
      if (!hasSelected) setQueueCursor(id)
      return chooseCategory(id, categoryId)
    },
    [hasSelected]
  )
  // „Wszystkie”: the guesses („sport?”) follow the operations a while after the last change – never while one works.
  const [, drawGuesses] = useState(0)
  useEffect(() => {
    if (queue) return
    const timer = setTimeout(() => refreshHints(deferred) && drawGuesses((n) => n + 1), GUESSES_AFTER_MS)
    return () => clearTimeout(timer)
  }, [queue, records, deferred])

  // UX-71: the focus follows the cursor when it is on the list (the arrows move the cursor, not the focus).
  useEffect(() => {
    if (!cursorId) return
    const active = document.activeElement
    if (!wantFocus.current && !(active instanceof HTMLElement && active.closest('[data-testid="operation-row"]'))) return
    wantFocus.current = false
    focusRow(cursorId)
  }, [cursorId])

  // Leaving the page drops an untouched new entry.
  useEffect(
    () => () => {
      const id = useOperationsUi.getState().selectedId
      if (id && useData.getState().drafts[id]) discardDraft('transactions', id)
    },
    []
  )

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // Ctrl+N is the app's (App.tsx – every screen, B64).
      if (useUi.getState().paletteOpen || document.querySelector('[role="dialog"]')) return
      const el = document.activeElement as HTMLElement | null
      const typing = !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT')
      // A box (the tick of a row) is no text field: the selection keys work with it in focus.
      const inText = typing && !(el instanceof HTMLInputElement && ['checkbox', 'radio', 'button'].includes(el.type))
      if (!inText && !e.altKey) {
        const mod = e.ctrlKey || e.metaKey
        // D105: Ctrl+A ticks the rows shown; Esc clears the ticks; Shift+arrows extend them from the cursor.
        if (mod && !e.shiftKey && e.key.toLowerCase() === 'a') {
          e.preventDefault()
          tickAllVisible(flow)
          return
        }
        if (e.key === 'Escape' && !mod && !e.shiftKey) {
          // Only what the list shows counts (as in the menu and the bar): with none of it ticked Esc is left to others.
          if (tickedIn(order, useOperationsUi.getState().ticked).length) {
            e.preventDefault()
            clearTicked()
          } else if (window.matchMedia(NARROW_QUERY).matches && el?.closest('[data-panel="operations:Szczegóły"], [data-testid="operations-list"]') && !usePanels.getState()[DETAILS_KEY]?.hidden) {
            // The panel over the list closes as other things over the screen do – with the focus in it or on the list.
            e.preventDefault()
            selectOperation(null)
          }
          return
        }
        if (e.shiftKey && !mod && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
          e.preventDefault()
          const cursor = extendTickFromCursor(order, e.key === 'ArrowDown' ? 1 : -1, cursorId)
          const at = cursor ? rows.findIndex((t) => t.id === cursor) : -1
          if (cursor && at >= 0) {
            goTo(cursor)
            virtualizer.scrollToIndex(at, { align: 'auto' })
          }
          return
        }
      }
      if (e.key === '/' && !typing) {
        e.preventDefault()
        searchRef.current?.focus()
        return
      }
      if ((typing && el !== searchRef.current) || e.ctrlKey || e.altKey || e.metaKey) return
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault()
        const next = Math.min(rows.length - 1, Math.max(0, (cursorIndex < 0 ? -1 : cursorIndex) + (e.key === 'ArrowDown' ? 1 : -1)))
        const t = rows[next]
        if (t) {
          goTo(t.id)
          virtualizer.scrollToIndex(next, { align: 'auto' })
        }
        return
      }
      // „Do uzupełnienia”: 1, 2, 3 – the likely category of the current row (never under an open menu or list).
      if (queue && !typing && !e.repeat && !e.shiftKey && ['1', '2', '3'].includes(e.key) && !document.querySelector('[role="menu"], [role="listbox"]')) {
        const t = rows[cursorIndex]
        const hint = t && takesHint(t) ? rowHints(t, deferred, cats)[Number(e.key) - 1] : undefined
        if (!t || !hint) return
        e.preventDefault()
        // Off the screen (the list scrolled by the wheel): first seen, then chosen.
        if (!virtualizer.getVirtualItems().some((v) => v.index === cursorIndex && inSight(v, scrollRef.current))) virtualizer.scrollToIndex(cursorIndex, { align: 'auto' })
        else choose(t.id, hint.categoryId)
      }
    }
    // With no operation open the arrows of the queue only move its cursor: the buttons are in the row.
    const goTo = (id: string) => (queue && !hasSelected ? setQueueCursor(id) : selectOperation(id))
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [rows, order, flow, cursorId, cursorIndex, queue, hasSelected, deferred, cats, choose, virtualizer])

  // The second click of a double click on the bin of the details lands on the list that took their place: not a choice.
  const echo = useEchoGuard()
  if (!fi) return null
  const active = viewable(filter)
  const balances = fleet?.accounts.filter((a) => accounts.some((x) => x.id === a.id && !x.archived) || a.balance !== 0) ?? []
  const completing = filter.marks.includes('uncategorized')
  const showToComplete = () => setFilter({ marks: completing ? filter.marks : [...filter.marks, 'uncategorized'] })
  const showEarlier = () => {
    const before = earlierPeriod(filter.period, start)
    if (before) showFilter({ period: before, ...noNarrowing(), marks: ['uncategorized'] })
  }
  const showAll = () => setFilter({ marks: filter.marks.filter((m) => m !== 'uncategorized') })

  return (
    <div className="relative flex h-full min-h-0" data-testid="page-operations" {...echo}>
      {/* From 1200 px the column leaves the details' width free at the right. */}
      <div className={cx('flex min-w-0 flex-1 flex-col', showDetails && 'min-[1200px]:mr-[var(--operations-details)]')} style={{ '--operations-details': `${details.width}px` } as CSSProperties}>
        <EveningReport />
        {/* A short window (1024 × 690, filters in three rows, the bar of the ticked): the column scrolls itself, the list
            keeps its 260 px – never the whole window under the menu (T777). */}
        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-8 pb-6 max-[1100px]:px-4" data-testid="operations-column">
          {/* Four figures (6a): the list's count, what came in, what went out and what waits for a category. */}
          <div className="grid shrink-0 grid-cols-4 gap-6 max-[900px]:grid-cols-2" data-testid="operations-sums">
            <Figure label="Operacje">
              <span className="num font-semibold text-fg-strong">{waiting.length === all.length ? all.length : `${waiting.length} / ${all.length}`}</span>
            </Figure>
            <Figure label="Wpływy" title="Wpływy na konta – razem z oddanymi przez domowników, zwrotami i pożyczkami; to nie przychód (Raporty, panel Przychody)">
              <span className="num font-semibold text-up">{signedPln(sums.inflow)} zł</span>
            </Figure>
            <Figure label="Wydatki" title="Wydatki minus zwroty towaru (bez przelewów własnych, XTB i wydatków finansowanych przez domowników) to koszty">
              <span className="num font-semibold text-fg-strong" data-testid="operations-outflow">
                {plnText(-sums.outflow)} zł
              </span>
              <span className="num text-[13px] font-normal text-muted">koszty {plnText(sums.costs)} zł</span>
            </Figure>
            <Figure label="Do uzupełnienia">
              <span className="num font-semibold text-fg-strong" data-testid="operations-to-complete">
                {toComplete}
              </span>
            </Figure>
          </div>
          {toComplete > 0 && !completing && (
            <section aria-label="Do uzupełnienia" className="flex shrink-0 items-center gap-4 rounded-lg bg-tint py-3 pr-4 pl-5" data-testid="operations-complete-banner">
              <span className="min-w-0 flex-1">
                <span className="font-semibold">
                  {toComplete} {plural(toComplete, 'operacja', 'operacje', 'operacji')} do uzupełnienia:
                </span>{' '}
                {plural(toComplete, 'wydatek', 'wydatki', 'wydatków')} bez kategorii.
              </span>
              <button type="button" className="btn font-semibold text-accent" onClick={showToComplete} data-testid="operations-complete-show">
                Pokaż tylko te
              </button>
            </section>
          )}
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <div role="group" aria-label="Pokaż" className="flex gap-0.5 rounded-lg border border-line bg-side p-0.5" data-testid="operations-complete-switch">
              <button type="button" aria-pressed={!completing} className={cx('h-7 rounded-md px-3 text-[13px]', !completing ? 'bg-panel font-semibold text-fg-strong' : 'text-fg hover:bg-hover')} onClick={showAll} data-testid="operations-show-all">
                Wszystkie
              </button>
              <CompleteSwitch on={completing} now={toComplete} earlier={earlier} onShow={showToComplete} onEarlier={showEarlier} />
            </div>
            <PeriodMenu period={filter.period} />
            <div className="relative w-[260px] shrink-0">
              <IconSearch size={14} className="absolute top-1/2 left-2.5 -translate-y-1/2 text-dim" />
              <input
                ref={searchRef}
                className="input pl-8"
                placeholder="Szukaj: kontrahent, notatka, kwota…  ( / )"
                value={filter.query}
                onChange={(e) => setFilter({ query: e.currentTarget.value })}
                data-testid="operations-search"
              />
            </div>
            <CheckMenu label="Konto" options={accounts.map((a) => ({ value: a.id, label: a.name }))} value={filter.accounts} onChange={(v) => setFilter({ accounts: v })} testId="operations-accounts" />
            <CheckMenu<TxKind> label="Rodzaj" options={TX_KINDS.map((k) => ({ value: k, label: TX_KIND_LABEL[k] }))} value={filter.kinds} onChange={(v) => setFilter({ kinds: v })} testId="operations-kinds" />
            <CheckMenu
              label="Kategoria"
              options={categoryOptions(cats, filter.categories)}
              value={filter.categories}
              onChange={(v) => setFilter({ categories: v })}
              testId="operations-categories"
            />
            <CheckMenu<OperationMark>
              label="Oznaczenia"
              options={OPERATION_MARKS.map((m) => ({ value: m, label: MARK_LABEL[m] }))}
              value={filter.marks}
              onChange={(v) => setFilter({ marks: v })}
              testId="operations-marks"
              note="Z banku / nierozliczona / wpisana ręcznie oraz plan / impuls – dowolne z zaznaczonych; między grupami – wszystkie naraz."
            />
            <MoreFilters filter={filter} />
            {shown && (
              <button type="button" className="shrink-0 text-[13px] font-semibold text-accent hover:underline" onClick={showStoredFilter} title="Filtry zapamiętane na tym komputerze. Ten widok otworzył inny ekran – zmiany w nim nie zapisują się jako Twój filtr." data-testid="operations-stored-filter">
                mój filtr
              </button>
            )}
            {active && (
              <button type="button" className="shrink-0 text-[13px] text-muted hover:text-fg-strong hover:underline" onClick={resetFilter} data-testid="operations-clear">
                wyczyść filtry
              </button>
            )}
            <div className="ml-auto flex shrink-0 items-center gap-2">
              <ExportVisible rows={waiting} view={view} />
              {/* The queue has columns of its own. */}
              {!queue && <ColumnsMenu />}
              <button
                className={cx('btn w-8 justify-center px-0', !detailsHidden && 'border-accent/60 text-accent')}
                aria-pressed={!detailsHidden}
                title={detailsHidden ? 'Pokaż szczegóły zaznaczonej operacji' : 'Ukryj szczegóły – lista na całą szerokość'}
                aria-label="Szczegóły operacji"
                onClick={() => showPanel(DETAILS_KEY, detailsHidden)}
                data-testid="toggle-details"
              >
                <IconSidebarRight size={16} />
              </button>
            </div>
          </div>

          {/* In the queue no empty „Widoki: brak” over its rows (W4). */}
          {(!completing || !!fi.settings.operationViews.length) && <ViewsBar filter={filter} active={active} />}
          <OperationsMenu order={order} />
          {/* The one preview of the screen: the bar's, the menu's and the editor's title rule (T535 – nothing ticked) open it. */}
          <BulkPreviewHost />
          {/* The list with the bar of the ticked and the foot under it. Its area – what the details lie over below 1200 px: never
              the figures, the filters (D149), the bar or the foot. With the details open it keeps a height the editor can be
              worked in (440 px) – in a short window the column scrolls further. */}
          <div className={cx('flex min-h-[260px] min-w-0 flex-1 flex-col rounded-lg border border-line bg-panel', showDetails && 'max-[1200px]:min-h-[490px] max-[1200px]:has-[[data-testid=operations-bulk]]:min-h-[580px]')}>
            <div className="flex min-h-0 min-w-0 flex-1 flex-col max-[1200px]:relative" data-testid="operations-area">
              <div className="@container flex min-h-0 min-w-0 flex-1 flex-col">
                {queue ? (
                  <div className="shrink-0 rounded-t-lg border-b border-line">
                    <div className={cx('h-9 overflow-hidden text-[13px] text-muted', QUEUE_GRID)} data-testid="operations-header">
                      <TickAll rows={waiting} />
                      <SortHeader sort={filter.sort} by="date">
                        Operacja
                      </SortHeader>
                      <span className="min-w-0 truncate @max-[756px]:hidden">Kategoria</span>
                      <SortHeader sort={filter.sort} by="amount" className="justify-end">
                        Kwota, zł
                      </SortHeader>
                    </div>
                  </div>
                ) : (
                <div className="grid h-9 shrink-0 items-center gap-x-2 overflow-hidden border-b border-line px-3 text-[13px] text-muted" style={{ gridTemplateColumns: columns.template }} data-testid="operations-header">
                  <TickAll rows={rows} />
                  <SortHeader sort={filter.sort} by="date">
                    Data
                  </SortHeader>
                  {columns.shown('time') && <span>Godzina</span>}
                  {columns.shown('counterparty') && (
                    <SortHeader sort={filter.sort} by="counterparty">
                      Kontrahent
                    </SortHeader>
                  )}
                  {columns.shown('category') && <span className="min-w-0 truncate">Kategoria</span>}
                  {columns.shown('account') && <span className="min-w-0 truncate">Konto</span>}
                  {columns.shown('note') && <span className="min-w-0 truncate">Notatka</span>}
                  {columns.shown('tags') && <span className="min-w-0 truncate">Tagi</span>}
                  {columns.shown('marks') && <span />}
                  <SortHeader sort={filter.sort} by="amount" className="justify-end">
                    Kwota, zł
                  </SortHeader>
                </div>
                )}
                <div ref={scrollRef} className="relative min-h-0 flex-1 overflow-x-hidden overflow-y-auto" data-testid="operations-list">
                  {rows.length === 0 ? (
                    <div className="flex h-full flex-col items-center justify-center gap-2 text-muted">
                      {all.length === 0 ? (
                        <>
                          <span>Brak operacji.</span>
                          <span>
                            <Kbd>Ctrl N</Kbd> dodaje operację; historię z mBanku wczytasz na ekranie Import.
                          </span>
                        </>
                      ) : (
                        <>
                          <span>{queue ? 'Tu nie ma nic do uzupełnienia.' : 'Brak operacji dla wybranych filtrów.'}</span>
                          <EmptyChoices filter={filter} />
                        </>
                      )}
                    </div>
                  ) : (
                    <div style={{ height: virtualizer.getTotalSize(), position: 'relative' }}>
                      {virtualizer.getVirtualItems().map((v) => {
                        const t = rows[v.index] as Transaction
                        // One Tab stop in the list: the current row, else the first.
                        const tabbable = cursorIndex >= 0 ? t.id === cursorId : v.index === 0
                        if (queue && !drafts[t.id])
                          return <QueueRow key={t.id} t={t} index={v.index} top={v.start} measure={virtualizer.measureElement} current={t.id === cursorId} tabbable={tabbable} view={view} today={today} filter={deferred} onChoose={choose} getOrder={getOrder} />
                        return <Row key={t.id} t={t} top={v.start} selected={t.id === selectedId} tabbable={tabbable} view={view} filter={deferred} flags={flags} columns={columns} getOrder={getOrder} dock={docks.get(t.id) ?? null} />
                      })}
                    </div>
                  )}
                </div>
              </div>
              {showDetails && (
                // Below 1200 px over the list, from the right. From 1200 px the list's area is not positioned: the same element
                // stands at the page's right edge, beside the column (its margin) – one editor, a resize never remounts it.
                <div className="absolute inset-y-0 right-0 z-30 flex max-[1200px]:max-w-[calc(100%-48px)] max-[1200px]:animate-fade-in" data-testid="operations-details">
                  <PaneEdge pane={details} side="right" />
                  <aside className="flex min-h-0 shrink-0 flex-col overflow-y-auto border-l border-line bg-panel max-[1200px]:min-w-0 max-[1200px]:shrink max-[1200px]:rounded-tr-lg max-[1200px]:border max-[1200px]:border-line-strong" style={{ width: details.width }} data-panel={DETAILS_KEY}>
                    <OperationEditor key={selectedId} id={selectedId} onClose={() => selectOperation(null)} />
                  </aside>
                </div>
              )}
            </div>
            <BulkBar visible={rows} />
            <div className="flex min-h-11 shrink-0 flex-wrap items-center gap-x-5 gap-y-1 border-t border-line px-4 py-2 text-[13px] text-muted" data-testid="operations-foot">
              {queue && rows.length > 0 && (
                <span data-testid="operations-queue-hint">{!flow.length ? 'Wszystkie operacje z tej listy mają kategorię.' : locked ? null : 'Klawisz 1, 2 albo 3 wybiera kategorię podświetlonej operacji'}</span>
              )}
              {aside.count > 0 && (
                <span
                  title={`${aside.corrections ? 'Przelewy własne i korekty' : 'Przelewy własne'} (${aside.count}) nie liczą się do Wpływów ani Wydatków – w eksporcie są, więc suma kwot pliku = Wpływy − Wydatki ${aside.amount < 0 ? '−' : '+'} ${plnText(Math.abs(aside.amount))} zł`}
                  data-testid="operations-aside"
                >
                  poza sumami: {aside.corrections ? 'przelewy własne i korekty' : 'przelewy własne'} <span className="num">{signedPln(aside.amount)} zł</span>
                </span>
              )}
              <DuplicatesLink />
              <span className="flex-1" />
              {balances.map((a) => (
                <span key={a.id} title={a.opening ? `Saldo otwarcia ${plnText(a.opening.amount)} zł na początek ${plDate(a.opening.date)}` : 'Bez salda otwarcia – suma operacji (Ustawienia → Konta)'}>
                  {a.name}{' '}
                  <span className={cx('num font-semibold', a.balance < 0 ? 'text-down' : 'text-fg-strong')} data-testid={`balance-${a.name}`}>
                    {plnText(a.balance)} zł
                  </span>
                  {!a.opening && <span> *</span>}
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>

      {!showDetails && <aside hidden data-panel={DETAILS_KEY} data-hidden={detailsHidden ? '1' : undefined} />}
    </div>
  )
}
