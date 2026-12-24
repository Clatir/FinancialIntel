/**
 * Operacje on the phone (IP3, IP4, IP11): the computers' list as cards – the search, the month, the accounts, the
 * categories and the marks of the list's filter (`features/operations/state.ts`, stored on this phone like on a
 * computer), the sums; a tap opens the computers' editor over the whole screen, „+ Nowa” a new operation in it.
 * „Zaznacz” ticks with a tap: the ticked in one line under the list, the computer's bar of changes in a sheet from the
 * bottom (T311, X-1 – D112 Q8); the saved views in the filters' sheet; the visible list's export goes to iOS's sharing.
 */
import { useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useVirtualizer } from '@tanstack/react-virtual'
import { addMonths, warsawNow } from '@shared/calc/dates'
import { budgetStartOf } from '@shared/calc/fleet'
import { MARK_LABEL, OPERATION_MARKS, amountTone, isUncategorized, marksOf, matchesFilter, narrows, noNarrowing, sortOperations, sumOperations, type OperationsFilter } from '@shared/operationsView'
import type { Transaction } from '@shared/schema'
import { foreignText } from '@shared/foreign'
import { listOf, useData } from '@renderer/store/data'
import { useRecordList } from '@renderer/store/records'
import { useMinute } from '@renderer/store/fleet'
import { plnText, signedPln } from '@renderer/components/fields'
import { Empty, cx } from '@renderer/components/ui'
import { Modal } from '@renderer/components/Modal'
import { useFocusTrap } from '@renderer/components/trap'
import { periodLabel } from '@renderer/lib/format'
import { AMOUNT_TONE_CLASS } from '@renderer/lib/amountTone'
import { CompactTitle } from '@renderer/components/PageHeader'
import { IconBack, IconNext, IconSearch } from '@renderer/components/icons'
import { useMarkFlags } from '@renderer/features/sensors/state'
import { useMembers } from '@renderer/features/household/actions'
import { OperationEditor } from '@renderer/features/operations/OperationEditor'
import { BulkBar } from '@renderer/features/operations/BulkBar'
import { BulkPreviewHost } from '@renderer/features/operations/BulkChange'
import { CompleteSwitch } from '@renderer/features/operations/CompleteSwitch'
import { ExportVisible, ViewsBar, viewable } from '@renderer/features/operations/ListTools'
import { countWaiting, earlierPeriod, isQueue, keepShown, leaveQueue, shownIn } from '@renderer/features/operations/queue'
import { operationRowText } from '@renderer/features/operations/rowText'
import { useAccounts, useCategories } from '@renderer/features/operations/pickers'
import { EveningReport } from '@renderer/features/evening/EveningReport'
import { clearTicked, followCurrentMonth, newOperation, resetFilter, selectOperation, setFilter, showFilter, showStoredFilter, tickOperations, useOperationsUi } from '@renderer/features/operations/state'
import { useEchoGuard } from '@renderer/lib/afterClose'
import { dayEdges, dayHeading, type DayEdge } from './opsDays'
import { PhoneQueue } from './PhoneQueue'

const CARD = 58
/** A day's header over its first row and the room after its card's last one (6a, T768). */
const DAY_HEAD = 32
const DAY_GAP = 12
const TONE = AMOUNT_TONE_CLASS

const toggle = <T,>(list: readonly T[], v: T): T[] => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v])


/** The filters set beyond the phone's own (amounts, members, brands, tags… – a computer's), the search apart. */
const otherFilters = (f: OperationsFilter): boolean => narrows({ ...f, accounts: [], categories: [], marks: [], query: '' })

/** The list, or the operation open over it (leaving Operacje closes it – `Shell.tsx`). */
export function PhoneOperations() {
  const selectedId = useOperationsUi((s) => s.selectedId)
  // Settled in „Do uzupełnienia”: on the list while Operacje are on the screen (an operation opened over it too).
  useEffect(() => leaveQueue, [])
  // The bin closed the editor (P5): the second tap of a double tap would take the month's arrow or a card.
  const echo = useEchoGuard()
  return (
    <>
      <div className="contents" {...echo}>
        {selectedId ? <EditorSheet id={selectedId} /> : <OperationsList />}
      </div>
      {/* The one preview of the screen (T535): the bar's changes and the editor's title rule open it. */}
      <BulkPreviewHost />
    </>
  )
}

/** The computers' editor over the screen; „← Operacje” back to the list (an untouched new entry dropped). */
function EditorSheet({ id }: { id: string }) {
  const draft = useData((s) => !!s.drafts[id])
  const exists = useData((s) => !!s.records.transactions[id])
  // Deleted (here or on a computer): back to the list.
  useEffect(() => {
    if (!exists) selectOperation(null)
  }, [exists])
  return (
    <div className="flex min-h-full flex-col" data-testid="phone-operation">
      <div className="sticky top-0 z-10 flex h-[44px] items-center gap-2 border-b border-line bg-panel px-2">
        <button className="btn btn-ghost h-[36px] px-2 text-[13px]" onClick={() => selectOperation(null)} data-testid="phone-operation-back">
          ← Operacje
        </button>
        <span className="text-[12px] text-muted">{draft ? 'nowa operacja – zapis po pierwszej zmianie' : 'zapis po wyjściu z pola'}</span>
      </div>
      {exists && <OperationEditor key={id} id={id} />}
    </div>
  )
}

function OperationsList() {
  const records = useData((s) => s.records.transactions)
  const drafts = useData((s) => s.drafts)
  const fi = useData((s) => s.fi)
  const filter = useOperationsUi((s) => s.filter)
  const shown = useOperationsUi((s) => s.shown)
  const minute = useMinute()
  useEffect(() => followCurrentMonth(warsawNow(new Date(minute)).month), [minute])
  const cats = useCategories()
  const accounts = useAccounts()
  const flags = useMarkFlags()
  const deferred = useDeferredValue(filter)
  const all = useMemo(() => listOf(records), [records])
  // „Do uzupełnienia” (W4): cards of its own; the ones it has shown stay once they have a category.
  const queue = isQueue(deferred)
  const rows = useMemo(() => {
    if (!fi) return []
    const kept = queue ? shownIn(deferred) : null
    const ctx = { categories: cats, accounts, orders: fi.settings.orders, aliases: fi.settings.import.aliases, flags }
    return sortOperations(
      all.filter((t) => drafts[t.id] || kept?.has(t.id) || matchesFilter(t, deferred, ctx)),
      deferred.sort
    )
  }, [all, deferred, queue, cats, accounts, fi, drafts, flags])
  useLayoutEffect(() => {
    if (queue) keepShown(deferred, rows.filter((t) => !drafts[t.id]).map((t) => t.id))
  }, [queue, deferred, rows, drafts])
  const sums = useMemo(() => sumOperations(rows), [rows])
  // „Do uzupełnienia” (6a): the expenses of the period without a category – the computer's count and switch (the mark of the
  // filter „bez kategorii”, N50), whatever the other filters say.
  // „wcześniej” (O4) – the months before the list's one, from the budget's start.
  const period = deferred.period
  const balances = useRecordList('balances')
  const start = useMemo(() => (fi ? budgetStartOf(fi.settings, balances) : null), [fi, balances])
  const { now: toComplete, earlier } = useMemo(() => countWaiting(all, drafts, period, start), [all, drafts, period, start])
  // 6a (T768): grouped by days while the list goes by the date – the header in the first row of its day.
  const today = warsawNow(new Date(minute)).date
  const grouped = deferred.sort === 'date'
  const edges = useMemo(() => dayEdges(rows, grouped), [rows, grouped])
  const scrollRef = useRef<HTMLDivElement>(null)
  // The title, the month, the figures, „Zaznacz” and the evening's report scroll away with the list (X-5, T696; 6a – T768),
  // the search stays at the top (sticky): the cards start below them in the same scroll – the virtual list counts from there.
  const topRef = useRef<HTMLDivElement>(null)
  const searchRef = useRef<HTMLDivElement>(null)
  const headRef = useRef<HTMLDivElement>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const [listTop, setListTop] = useState(0)
  useLayoutEffect(() => {
    const parts = [topRef.current, searchRef.current, headRef.current].filter((el): el is HTMLDivElement => !!el)
    const measure = () => setListTop(listRef.current?.offsetTop ?? 0)
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const watch = new ResizeObserver(measure)
    for (const el of parts) watch.observe(el)
    return () => watch.disconnect()
  }, [])
  const sizeOf = (i: number) => CARD + (edges[i]?.head ? DAY_HEAD : 0) + (edges[i]?.last ? DAY_GAP : 0)
  const virtualizer = useVirtualizer({ count: queue ? 0 : rows.length, getScrollElement: () => scrollRef.current, estimateSize: sizeOf, overscan: 12, scrollMargin: listTop })
  // The rows' sizes follow the days (a header, a card's end): measured again when the grouping changes.
  useLayoutEffect(() => virtualizer.measure(), [edges, virtualizer])
  const [filters, setFilters] = useState(false)
  // Ticking (F11 on the phone): a tap ticks instead of opening; the computer's bar of changes under the list.
  const [picks, setPicking] = useState(false)
  // The cards of „Do uzupełnienia” are not ticked: „Wszystkie” has it.
  const picking = picks && !queue
  // „wszystkie / żadna” of what the list shows (a new entry being written is no operation yet), as the computer's box.
  const tickable = useMemo(() => rows.filter((t) => !drafts[t.id]).map((t) => t.id), [rows, drafts])
  const allTicked = useOperationsUi((s) => tickable.length > 0 && tickable.every((id) => s.ticked[id]))
  // The list gone (an operation opened, another screen): no ticks left behind.
  useEffect(() => () => clearTicked(), [])
  const pick = (on: boolean) => {
    setPicking(on)
    if (!on) clearTicked()
  }
  const view = deferred.accounts.length === 1 ? deferred.accounts[0]! : null
  const month = filter.period.kind === 'month' ? filter.period.month : null
  const active = filter.accounts.length + filter.categories.length + filter.marks.length + (otherFilters(filter) ? 1 : 0)
  const completing = filter.marks.includes('uncategorized')
  const showToComplete = () => {
    pick(false)
    setFilter({ marks: completing ? filter.marks : [...filter.marks, 'uncategorized'] })
  }
  const showEarlier = () => {
    const before = earlierPeriod(filter.period, start)
    if (before) showFilter({ period: before, ...noNarrowing(), marks: ['uncategorized'] })
  }
  const showAll = () => setFilter({ marks: filter.marks.filter((m) => m !== 'uncategorized') })
  return (
    <div className="flex h-full min-h-0 flex-col" data-testid="page-operations">
      <div ref={scrollRef} className="relative min-h-0 flex-1 overflow-y-auto" data-testid="operations-list">
        <div ref={topRef}>
          <CompactTitle title="Operacje" />
          {/* The month under the title (6a: „Grudzień 2026”), its arrows a finger's size. */}
          <div className="-mt-2 flex items-center gap-1 px-2 pb-2" data-testid="operations-tools-month">
            <button type="button" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-accent active:bg-hover" aria-label="Poprzedni miesiąc" onClick={() => setFilter({ period: { kind: 'month', month: addMonths(month ?? warsawNow().month, -1) } })} data-testid="operations-prev-month">
              <IconBack size={20} strokeWidth={1.2} />
            </button>
            <button type="button" className="min-w-0 flex-1 truncate rounded-lg px-2 text-center text-[16px] font-semibold text-fg-strong active:bg-hover" onClick={() => setFilter({ period: month ? { kind: 'all' } : { kind: 'month', month: warsawNow().month } })} data-testid="operations-period" title="Cała historia albo bieżący miesiąc">
              {capitalized(periodLabel(filter.period))}
            </button>
            <button type="button" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-accent active:bg-hover" aria-label="Następny miesiąc" onClick={() => setFilter({ period: { kind: 'month', month: addMonths(month ?? warsawNow().month, 1) } })} data-testid="operations-next-month">
              <IconNext size={20} strokeWidth={1.2} />
            </button>
          </div>
        </div>
        {/* The search, the filters and „+ Nowa” stay at the top of the list (X-5): sticky in its scroll, over the cards. */}
        <div ref={searchRef} className="sticky top-0 z-10 flex items-center gap-2 bg-bg px-4 py-2" data-testid="operations-head">
          <span className="relative min-w-0 flex-1">
            <IconSearch size={16} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted" />
            <input
              type="search"
              className="input h-[40px] w-full bg-side pl-9 text-[14px]"
              placeholder="Szukaj: nazwa, notatka, kwota, #tag"
              value={filter.query}
              onChange={(e) => setFilter({ query: e.target.value })}
              data-testid="operations-search"
            />
          </span>
          <button className={cx('btn h-[36px] px-3 text-[13px]', active > 0 && 'border-accent/60 text-accent')} onClick={() => setFilters(true)} data-testid="phone-operations-filters">
            Filtry{active ? ` · ${active}` : ''}
          </button>
          <button className="btn btn-accent h-[36px] px-3 text-[13px]" onClick={() => newOperation()} data-testid="operation-new">
            + Nowa
          </button>
        </div>
        <div ref={headRef}>
          <div className="flex flex-col gap-3 px-4 pt-1 pb-3" data-testid="operations-tools">
            {/* The switch of 6a (the computer's): all, or the expenses without a category only. With the ones from before it is
                longer: on the narrowest screen its right half goes under the left one. */}
            <div role="group" aria-label="Pokaż" className={cx('gap-0.5 rounded-lg border border-line bg-side p-0.5', earlier > 0 ? 'flex flex-wrap' : 'grid grid-cols-2')} data-testid="operations-complete-switch">
              <button type="button" aria-pressed={!completing} className={cx('grow rounded-md px-2 text-[14px]', !completing ? 'bg-panel font-semibold text-fg-strong' : 'text-fg')} onClick={showAll} data-testid="operations-show-all">
                Wszystkie
              </button>
              <CompleteSwitch on={completing} now={toComplete} earlier={earlier} onShow={showToComplete} onEarlier={showEarlier} />
            </div>
            {/* „Do uzupełnienia” (W4): its cards start right under the switch – no figures, no ticking, no export. */}
            {queue && shown && (
              <button className="self-start px-1 text-left text-[13px] text-accent underline-offset-2 hover:underline" onClick={showStoredFilter} data-testid="operations-stored-filter">
                mój filtr
              </button>
            )}
            {!queue && (
            <>
            <div className="flex flex-wrap items-start gap-x-6 gap-y-2 px-1" data-testid="operations-sums">
              <Figure label="Wpływy">
                <span className="num text-up">{signedPln(sums.inflow)} zł</span>
              </Figure>
              <Figure label="Wydatki">
                <span className="num text-fg-strong" data-testid="operations-outflow">
                  {plnText(-sums.outflow)} zł
                </span>
              </Figure>
              <Figure label="Operacje">
                <span className="num text-fg-strong">{rows.length}</span>
              </Figure>
              {shown && (
                <button className="self-end text-[13px] text-accent underline-offset-2 hover:underline" onClick={showStoredFilter} data-testid="operations-stored-filter">
                  mój filtr
                </button>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2 text-[12px]">
              <button className={cx('btn h-[30px] px-3 text-[12.5px]', picking && 'border-accent/60 text-accent')} onClick={() => pick(!picking)} aria-pressed={picking} data-testid="phone-operations-pick">
                {picking ? 'Zakończ zaznaczanie' : 'Zaznacz'}
              </button>
              {picking && (
                <button className="btn h-[30px] px-3 text-[12.5px]" disabled={!tickable.length} onClick={() => tickOperations(tickable, !allTicked)} data-testid="phone-operations-pick-all">
                  {allTicked ? 'żadna' : 'wszystkie'}
                </button>
              )}
              {/* X-1: while ticking the export steps aside – the header in one row less, the list stays in sight. */}
              {!picking && (
                <>
                  <span className="flex-1" />
                  <ExportVisible rows={rows} view={view} />
                </>
              )}
            </div>
            </>
            )}
          </div>
          {/* The evening's report (F13): „Dopisz”, „Przypomnij” – the evening notice's tap leads here. */}
          <EveningReport />
        </div>
        <div ref={listRef}>
          {rows.length === 0 ? (
            <Empty>{queue ? 'Tu nie ma nic do uzupełnienia.' : all.length ? 'Brak operacji dla wybranych filtrów.' : 'Brak operacji – dodaj szybkim wpisem albo „+ Nowa”.'}</Empty>
          ) : queue ? (
            <PhoneQueue rows={rows} filter={deferred} scrollRef={scrollRef} listTop={listTop} today={today} view={view} />
          ) : (
            <div style={{ height: virtualizer.getTotalSize(), position: 'relative' }}>
              {virtualizer.getVirtualItems().map((v) => {
                const t = rows[v.index] as Transaction
                const edge = edges[v.index] ?? { head: null, last: false }
                return <Card key={t.id} t={t} top={v.start - listTop} size={v.size} first={v.index === 0 || !!edge.head} edge={edge} grouped={grouped} today={today} view={view} picking={picking} />
              })}
            </div>
          )}
        </div>
      </div>
      {picking && <TickedBar visible={rows} />}
      {filters && <FiltersSheet onClose={() => setFilters(false)} />}
    </div>
  )
}

/** A figure of the list (6a): its name over its value. */
function Figure({ label, children }: { label: string; children: ReactNode }) {
  return (
    <span className="flex min-w-0 flex-col gap-0.5">
      <span className="text-[13px] text-muted">{label}</span>
      <span className="text-[16px] font-semibold">{children}</span>
    </span>
  )
}

const capitalized = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1)

/**
 * X-1 (D112 Q8, T689): the ticked under the list in one line – their count and sum, „Zmień…”; the computer's bar of changes
 * (category, who finances, account, kind, date, delete, „Odznacz”) in a sheet from the bottom. The list keeps the screen
 * on a small iPhone (375×667, also at 130 % text) – the bar of fields under it left it one card.
 */
function TickedBar({ visible }: { visible: readonly Transaction[] }) {
  const ticked = useOperationsUi((s) => s.ticked)
  const [open, setOpen] = useState(false)
  // Only what the list shows (as the computer's bar): an operation that left it is not counted.
  const shown = visible.filter((t) => ticked[t.id])
  const n = shown.length
  // Nothing ticked any more („Odznacz”, a change that left the list): the sheet goes, the next tick does not reopen it.
  useEffect(() => {
    if (!n) setOpen(false)
  }, [n])
  if (!n) return null
  const sum = shown.reduce((s, t) => s + t.amount, 0)
  return (
    <>
      <div className="flex shrink-0 items-center gap-2 border-t border-accent/50 bg-raised px-3 py-1" data-testid="phone-bulk">
        <span className="min-w-0 flex-1 text-[12.5px] leading-tight text-fg-strong" data-testid="phone-bulk-count">
          Zaznaczone: {n} · <span className="num whitespace-nowrap">{signedPln(sum)} zł</span>
        </span>
        <button className="btn btn-accent h-[36px] shrink-0 px-4 text-[13px]" onClick={() => setOpen(true)} data-testid="phone-bulk-open">
          Zmień…
        </button>
      </div>
      {open && (
        <Modal title="Zmień zaznaczone" onClose={() => setOpen(false)} testId="phone-bulk-sheet">
          <BulkBar visible={visible} />
        </Modal>
      )}
    </>
  )
}

/**
 * A row of the list in its day's card (6a, T768): the name over the category and the account; the amount at the right (an
 * inflow in the accent), the hour under it. The first row of a day carries its header, the last one closes the card; not
 * grouped (a list by the amount or the name) – one card, the day with the hour under the amount.
 */
function Card({ t, top, size, first, edge, grouped, today, view, picking }: { t: Transaction; top: number; size: number; first: boolean; edge: DayEdge; grouped: boolean; today: string; view: string | null; picking: boolean }) {
  const ticked = useOperationsUi((s) => !!s.ticked[t.id])
  const cats = useCategories()
  const accounts = useAccounts()
  const members = useMembers()
  const loans = useRecordList('loans')
  const orders = useData((s) => s.fi?.settings.orders)
  const draft = useData((s) => !!s.drafts[t.id])
  const flags = useMarkFlags()
  const marks = orders ? marksOf(t, orders, flags) : []
  // What the computer's row says: the category (a member's money, a shared purchase), the transfer's accounts, the
  // money on the list's account; „bez kategorii” in the accent.
  const { name, shown: what, uncategorized, account, amount } = operationRowText(t, { categories: cats, accounts, members, view, loans })
  const tone = amountTone(t)
  const shownMarks = marks.filter((m) => m === 'impulse' || m === 'anomaly' || m === 'awaiting' || m === 'pending' || m === 'owed')
  const day = `${t.date.slice(8, 10)}.${t.date.slice(5, 7)}`
  return (
    <div className="absolute left-0 w-full px-4" style={{ top, height: size }}>
      {edge.head && (
        <div className="flex h-[32px] items-end px-1 pb-2 text-[13px] text-muted" data-testid="operations-day" data-day={edge.head}>
          {dayHeading(edge.head, today)}
        </div>
      )}
      <button
        type="button"
        onClick={() => (picking ? !draft && tickOperations([t.id], !ticked) : selectOperation(t.id))}
        className={cx(
          'flex w-full items-stretch border-x border-line text-left active:bg-hover',
          ticked ? 'bg-accent-soft' : 'bg-panel',
          first && 'rounded-t-lg border-t',
          edge.last && 'rounded-b-lg border-b'
        )}
        style={{ height: CARD }}
        data-testid="operation-row"
        data-key={t.id}
        data-ticked={ticked ? '1' : undefined}
      >
        {/* The line between the rows of a card starts at the text (6a), not at the card's edge. */}
        <span className={cx('ml-4 flex min-w-0 flex-1 items-center gap-3 pr-4', !first && 'border-t border-line')}>
          {picking && <input type="checkbox" readOnly tabIndex={-1} checked={ticked} disabled={draft} className="pointer-events-none h-[18px] w-[18px] shrink-0" aria-hidden data-testid="operation-tick" />}
          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className={cx('truncate text-[16px]', draft ? 'text-accent' : 'text-fg-strong')}>{draft ? 'nowa operacja' : name}</span>
            <span className="truncate text-[13px] text-muted">
              <span className={cx(uncategorized && 'font-semibold text-accent')}>{what}</span> · {account}
              {/* AP-48: the amount in its currency (information). */}
              {t.foreign && <span data-testid="operation-row-foreign"> · {foreignText(t.foreign, plnText)}</span>}
              {shownMarks.map((m) => (
                <span key={m} className="text-accent">
                  {' '}
                  · {MARK_LABEL[m]}
                </span>
              ))}
            </span>
          </span>
          <span className="flex shrink-0 flex-col items-end gap-0.5">
            <span className={cx('num text-[16px]', TONE[tone])}>{signedPln(amount)} zł</span>
            {/* The hour (the day is the header's); a list not by the date – the day too. A long category never hides it. */}
            {(!grouped || t.time) && (
              <span className="num text-[12px] text-muted">
                {grouped ? t.time : `${day}${t.time ? ` ${t.time}` : ''}`}
              </span>
            )}
          </span>
        </span>
      </button>
    </div>
  )
}

function Check({ on, label, onClick, testId }: { on: boolean; label: string; onClick: () => void; testId: string }) {
  return (
    <label className="flex min-h-[40px] items-center gap-3 border-b border-line/50 text-[14px] text-fg">
      <input type="checkbox" className="h-[18px] w-[18px]" checked={on} onChange={onClick} data-testid={testId} />
      {label}
    </label>
  )
}

/** The phone's filters: accounts, categories (main ones), marks; „Wyczyść” clears the stored filter too. */
function FiltersSheet({ onClose }: { onClose: () => void }) {
  const filter = useOperationsUi((s) => s.filter)
  const cats = useCategories()
  const accounts = useAccounts().filter((a) => !a.archived || filter.accounts.includes(a.id))
  const mains = cats.mains.filter((c) => !c.archived || filter.categories.includes(c.id))
  const others = otherFilters(filter)
  // U-7 (T693): a dialog for a screen reader, the focus inside while it is open and back on „Filtry” after.
  const box = useRef<HTMLDivElement>(null)
  useFocusTrap(box)
  return (
    <div ref={box} tabIndex={-1} className="phone-sheet fixed inset-0 z-40 flex flex-col bg-bg outline-none" role="dialog" aria-modal aria-labelledby="phone-filters-title" data-testid="phone-filters">
      <div className="flex h-[48px] shrink-0 items-center gap-2 border-b border-line bg-panel px-3">
        <span id="phone-filters-title" className="flex-1 text-[15px] font-semibold text-fg-strong">
          Filtry operacji
        </span>
        <button
          className="btn h-[36px] px-3 text-[13px]"
          onClick={() => {
            resetFilter()
            onClose()
          }}
          data-testid="phone-filters-clear"
        >
          Wyczyść
        </button>
        <button className="btn btn-accent h-[36px] px-4 text-[13px]" onClick={onClose} data-testid="phone-filters-done">
          Gotowe
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-6">
        <div className="-mx-3">
          <ViewsBar filter={filter} active={viewable(filter)} />
        </div>
        <h2 className="label mt-3 mb-1">Konto</h2>
        {accounts.map((a) => (
          <Check key={a.id} on={filter.accounts.includes(a.id)} label={a.name} onClick={() => setFilter({ accounts: toggle(filter.accounts, a.id) })} testId={`phone-filter-account-${a.name}`} />
        ))}
        <h2 className="label mt-4 mb-1">Kategoria</h2>
        <Check on={filter.categories.includes('')} label="bez kategorii" onClick={() => setFilter({ categories: toggle(filter.categories, '') })} testId="phone-filter-category-none" />
        {mains.map((c) => (
          <Check key={c.id} on={filter.categories.includes(c.id)} label={c.name} onClick={() => setFilter({ categories: toggle(filter.categories, c.id) })} testId={`phone-filter-category-${c.name}`} />
        ))}
        <h2 className="label mt-4 mb-1">Oznaczenia</h2>
        {OPERATION_MARKS.map((m) => (
          <Check key={m} on={filter.marks.includes(m)} label={MARK_LABEL[m]} onClick={() => setFilter({ marks: toggle(filter.marks, m) })} testId={`phone-filter-mark-${m}`} />
        ))}
        {others && (
          <div className="mt-4 flex items-center gap-2 text-[12px] text-muted">
            <span className="flex-1">Filtry ustawione na komputerze (kwota, domownik, marka, tagi…) też działają.</span>
            <button className="btn h-[32px] px-2 text-[12px]" onClick={() => setFilter({ ...noNarrowing(), accounts: filter.accounts, categories: filter.categories, marks: filter.marks, query: filter.query })} data-testid="phone-filters-others">
              Zdejmij
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
