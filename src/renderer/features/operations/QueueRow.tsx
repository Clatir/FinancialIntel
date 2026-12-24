/**
 * Operacje on a computer: a category in one click from the list (W4, T1040). `QueueRow` – a row of „Do uzupełnienia”: the
 * three likely categories and „Inna…” (keys 1, 2, 3 on the current one), once chosen the category with „Cofnij” in the
 * same place. `CategoryButton` – the one button of a row of „Wszystkie”: „sport?” opens the same choices.
 */
import { useContext, useEffect, useId, useRef, useState } from 'react'
import { amountTone, isUncategorized, type OperationsFilter } from '@shared/operationsView'
import type { Transaction } from '@shared/schema'
import { foreignText } from '@shared/foreign'
import { AnchoredList } from '../../components/AnchoredList'
import { CompactContext } from '../../components/compact'
import { plnText, signedPln } from '../../components/fields'
import { IconChevronDown } from '../../components/icons'
import { cx } from '../../components/ui'
import { AMOUNT_TONE_CLASS } from '../../lib/amountTone'
import { useOneClick } from '../../lib/oneClick'
import { useEntryNewer, useFolderLocked } from '../../store/data'
import { showPanel } from '../../store/layout'
import { useRecordList } from '../../store/records'
import { useMembers } from '../household/actions'
import { CategoryField, useAccounts, useCategories } from './pickers'
import { canTakeBack, chooseWithToast, isGuess, rowDetail, rowHints, takeBackCategory, takesHint, type RowHint } from './queue'
import { focusCategory, focusRow, rowEvents } from './rowEvents'
import { RowTick } from './RowTick'
import { operationRowText } from './rowText'
import { SameShopAction } from './SameShopAction'
import { selectOperation, useOperationsUi } from './state'

/** One guard for the whole list: the second click of a double click never lands on what came under the pointer. */
export const QUEUE_CLICKS = 'operations-queue'

/** The details pane can be hidden like a panel: the list takes its width. */
export const DETAILS_KEY = 'operations:Szczegóły'

/**
 * The row's grid; under 756 px of the list (the details open beside it) the category goes under the name and may take
 * two lines. The header has the same one.
 */
export const QUEUE_GRID = 'grid grid-cols-[16px_minmax(148px,1fr)_minmax(0,clamp(430px,60%,560px))_96px] items-center gap-x-3 px-4 @max-[756px]:grid-cols-[16px_minmax(0,1fr)_96px]'
const UNDER_NAME = '@max-[756px]:col-start-2 @max-[756px]:col-span-2 @max-[756px]:row-start-2 @max-[756px]:flex-wrap @max-[756px]:pb-2'

/** „Inna…”: the category field in the place of the buttons, its list open at once. */
function PickCategory({ id, onPick, onClose }: { id: string; onPick: (categoryId: string) => void; onClose: () => void }) {
  return (
    <span className="w-full max-w-[300px]" onClick={(e) => e.stopPropagation()}>
      <CategoryField
        autoOpen
        value={null}
        emptyLabel="wybierz kategorię"
        onChange={(c) => c && onPick(c)}
        onClose={() => {
          // Closed by a key: the focus back on the row (a click elsewhere has taken it already).
          if (document.activeElement?.closest('[data-testid="operation-row"]')) focusRow(id)
          onClose()
        }}
        data-testid="operation-row-category"
      />
    </span>
  )
}

export interface QueueRowProps {
  t: Transaction
  index: number
  top: number
  /** The virtual list measures the row: with the category under the name it is higher. */
  measure: (el: HTMLElement | null) => void
  /** The keys work on it. */
  current: boolean
  tabbable: boolean
  view: string | null
  today: string
  filter: OperationsFilter
  onChoose: (id: string, categoryId: string) => boolean
  getOrder: () => readonly string[]
}

export function QueueRow({ t, index, top, measure, current, tabbable, view, today, filter, onChoose, getOrder }: QueueRowProps) {
  const cats = useCategories()
  const accounts = useAccounts()
  const members = useMembers()
  const loans = useRecordList('loans')
  const compact = useContext(CompactContext)
  const ticked = useOperationsUi((s) => !!s.ticked[t.id])
  const { name, category, shown, account, amount } = operationRowText(t, { categories: cats, accounts, members, view, loans })
  const detail = rowDetail(t, account, today)
  return (
    <div
      ref={measure}
      data-testid="operation-row"
      data-key={t.id}
      data-index={index}
      data-current={current ? '1' : undefined}
      data-ticked={ticked ? '1' : undefined}
      tabIndex={tabbable ? 0 : -1}
      {...rowEvents(t, { draft: false, menu: !compact, getOrder })}
      className={cx('absolute left-0 min-h-[52px] w-full border-b border-line text-[14px]', QUEUE_GRID, current ? 'bg-selected' : ticked ? 'bg-tint' : 'hover:bg-hover/50')}
      style={{ top }}
    >
      <RowTick id={t.id} getOrder={getOrder} />
      <span className="flex min-w-0 flex-col py-1.5 leading-[19px]">
        <span className="truncate font-semibold text-fg-strong" title={name}>
          {name}
        </span>
        <span className="truncate text-[13px] text-muted" title={detail} data-testid="operation-row-detail">
          {detail}
        </span>
      </span>
      <span className={cx('flex min-w-0 items-center gap-1.5', UNDER_NAME)} data-testid="operation-row-choice">
        <Choice t={t} current={current} filter={filter} text={category || shown} onChoose={onChoose} />
      </span>
      <span
        className={cx('num text-right @max-[756px]:row-start-1 @max-[756px]:col-start-3', AMOUNT_TONE_CLASS[amountTone(t)])}
        title={t.foreign ? `w walucie: ${foreignText(t.foreign, plnText)}` : undefined}
        data-testid="operation-amount-cell"
      >
        {signedPln(amount)}
      </span>
    </div>
  )
}

function Choice({ t, current, filter, text, onChoose }: { t: Transaction; current: boolean; filter: OperationsFilter; text: string; onChoose: (id: string, categoryId: string) => boolean }) {
  const cats = useCategories()
  const once = useOneClick(QUEUE_CLICKS)
  const locked = useFolderLocked()
  const newer = useEntryNewer('transactions', t.id)
  const [picking, setPicking] = useState(false)
  // The buttons of the current row only take the Tab: the arrows go through the rows.
  const tab = current ? 0 : -1
  if (canTakeBack(t))
    return (
      <>
        <span className="min-w-0 truncate" title={text} data-testid="operation-row-chosen">
          {text}
        </span>
        {!locked && !newer && (
          <>
            <button
              type="button"
              tabIndex={tab}
              className="btn btn-ghost shrink-0 px-2 font-semibold text-accent"
              onClick={(e) => {
                e.stopPropagation()
                once(e, () => takeBackCategory(t))
              }}
              data-testid="operation-row-undo"
            >
              Cofnij
            </button>
            <SameShopAction id={t.id} className="min-w-0 truncate" testId="operation-row-same-shop" />
          </>
        )}
      </>
    )
  // Settled another way (a fixed cost, a goal, another kind) – what the list „Wszystkie” says.
  if (!takesHint(t)) {
    const parts = isUncategorized(t)
    return (
      <>
        <span className={cx('min-w-0 truncate', parts && 'text-muted')} title={parts ? 'Podzielony paragon: kategorii brakuje przy jednej z części' : undefined}>
          {text}
        </span>
        {parts && !locked && !newer && (
          <button
            type="button"
            tabIndex={tab}
            className="btn shrink-0"
            onClick={(e) => {
              e.stopPropagation()
              once(e, () => {
                showPanel(DETAILS_KEY, true)
                selectOperation(t.id)
              })
            }}
            title="Otwórz szczegóły i wybierz kategorię części paragonu"
            data-testid="operation-row-open"
          >
            Otwórz
          </button>
        )}
      </>
    )
  }
  if (locked || newer) return <span className="text-muted">bez kategorii</span>
  if (picking) return <PickCategory id={t.id} onPick={(c) => onChoose(t.id, c)} onClose={() => setPicking(false)} />
  return (
    <>
      {rowHints(t, filter, cats).map((h, i) => (
        <button
          key={h.categoryId}
          type="button"
          tabIndex={tab}
          className={cx('btn min-w-0 px-2.5 @max-[860px]:gap-1 @max-[860px]:px-2', i === 0 && 'border-accent bg-tint font-semibold text-accent')}
          onClick={(e) => {
            e.stopPropagation()
            once(e, () => onChoose(t.id, h.categoryId))
          }}
          title={h.title}
          aria-keyshortcuts={current ? String(i + 1) : undefined}
          data-testid="operation-row-hint"
          data-category={h.categoryId}
        >
          {current && (
            <span className="font-normal text-muted" aria-hidden data-testid="operation-row-key">
              {i + 1}
            </span>
          )}
          <span className="truncate">{h.name}</span>
        </button>
      ))}
      <button
        type="button"
        tabIndex={tab}
        className="btn btn-ghost ml-auto shrink-0 px-2 text-muted @max-[860px]:px-1.5"
        onClick={(e) => {
          e.stopPropagation()
          once(e, () => setPicking(true))
        }}
        title="Wybierz z listy wszystkich kategorii"
        data-testid="operation-row-other"
      >
        Inna…
      </button>
    </>
  )
}

/** The one button of a row of „Wszystkie” without a category: the guess („sport?”) or „Wybierz kategorię”, with the choices under it. */
export function CategoryButton({ t, name, filter }: { t: Transaction; name: string; filter: OperationsFilter }) {
  const cats = useCategories()
  const once = useOneClick(QUEUE_CLICKS)
  const locked = useFolderLocked()
  const newer = useEntryNewer('transactions', t.id)
  const [open, setOpen] = useState(false)
  const [picking, setPicking] = useState(false)
  const button = useRef<HTMLButtonElement>(null)
  const listId = useId()
  useEffect(() => {
    if (!open) return
    const list = document.getElementById(listId)
    list?.querySelector<HTMLElement>('[role="menuitem"]')?.focus({ preventScroll: true })
    const away = (e: MouseEvent) => {
      if (e.target instanceof Node && (list?.contains(e.target) || button.current?.contains(e.target))) return
      setOpen(false)
    }
    window.addEventListener('mousedown', away)
    return () => window.removeEventListener('mousedown', away)
  }, [open, listId])
  const pick = (categoryId: string): boolean => {
    if (!chooseWithToast(t.id, categoryId, name, cats.label(categoryId))) return false
    // The button is gone with the focus it had: the keys stay on the row.
    focusRow(t.id)
    return true
  }
  if (locked || newer) return <>bez kategorii</>
  if (picking) return <PickCategory id={t.id} onPick={pick} onClose={() => setPicking(false)} />
  const hints = rowHints(t, filter, cats)
  const guess = isGuess(hints[0]) ? hints[0] : null
  const close = (back: boolean) => {
    setOpen(false)
    if (back) button.current?.focus()
  }
  const item = (key: string, label: string, title: string | undefined, run: (e: { detail: number }) => void, testId: string, h?: RowHint) => (
    <button
      key={key}
      type="button"
      role="menuitem"
      title={title}
      className={cx('flex h-8 w-full items-center px-2.5 text-left text-[13px] outline-none hover:bg-hover focus:bg-hover', h ? 'text-fg' : 'text-muted')}
      onClick={(e) => {
        // The list is in a portal: its click still goes up to the row.
        e.stopPropagation()
        run(e)
      }}
      data-category={h?.categoryId}
      data-testid={testId}
    >
      <span className="truncate">{label}</span>
    </button>
  )
  return (
    <>
      <button
        ref={button}
        type="button"
        className="btn h-[30px] max-w-full gap-1 px-2 font-semibold text-accent"
        aria-haspopup={hints.length ? 'menu' : undefined}
        aria-expanded={hints.length ? open : undefined}
        aria-controls={open ? listId : undefined}
        onClick={(e) => {
          e.stopPropagation()
          // A double click opens the choices, it does not close them again.
          if (e.detail > 1) return
          if (hints.length) return setOpen((o) => !o)
          // Nothing to propose yet (no history, no known name): the category field of the details.
          selectOperation(t.id)
          focusCategory()
        }}
        onKeyDown={(e) => {
          // Open with the focus still here (a double click): the arrow goes into the list, Esc closes it.
          if (!hints.length || !(e.key === 'ArrowDown' || (open && e.key === 'Escape'))) return
          e.preventDefault()
          e.stopPropagation()
          if (e.key === 'Escape') setOpen(false)
          else if (open) document.getElementById(listId)?.querySelector<HTMLElement>('[role="menuitem"]')?.focus()
          else setOpen(true)
        }}
        title={guess ? `Podpowiedź: ${guess.title}` : hints.length ? 'Wybierz kategorię' : 'Otwórz szczegóły i wybierz kategorię'}
        data-testid="operation-row-categorize"
      >
        <span className="truncate">{guess ? `${guess.name}?` : 'Wybierz kategorię'}</span>
        {hints.length > 0 && <IconChevronDown size={14} className="shrink-0" />}
      </button>
      {open && (
        <AnchoredList anchor={button} id={listId} role="menu" minWidth={230} label="Kategoria" testId="operation-row-choices">
          <div
            onKeyDown={(e) => {
              const row = Array.from(e.currentTarget.querySelectorAll<HTMLElement>('[role="menuitem"]'))
              const i = row.indexOf(document.activeElement as HTMLElement)
              if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                // The list of operations behind keeps its arrows for itself.
                e.preventDefault()
                e.stopPropagation()
                row[(i + (e.key === 'ArrowDown' ? 1 : -1) + row.length) % row.length]?.focus()
              } else if (e.key === 'Escape') {
                e.preventDefault()
                e.stopPropagation()
                close(true)
              } else if (e.key === 'Tab') close(true)
            }}
          >
            {hints.map((h) =>
              item(h.categoryId, cats.label(h.categoryId), h.title, (e) => once(e, () => pick(h.categoryId)), 'operation-row-choice-hint', h)
            )}
            {item(
              'other',
              'Inna…',
              'Wybierz z listy wszystkich kategorii',
              () => {
                setOpen(false)
                setPicking(true)
              },
              'operation-row-choice-other'
            )}
          </div>
        </AnchoredList>
      )}
    </>
  )
}
