/**
 * Operacje on the phone → „Do uzupełnienia” (W4, T1040): every expense without a category a card of its own with its three
 * likely ones and „Inna…” to tap; once chosen the card folds to one line with „Cofnij” and keeps its place. What a row
 * offers and what stays on the list – `features/operations/queue.ts`, as on a computer.
 */
import { useCallback, useState, type RefObject } from 'react'
import { useVirtualizer } from '@tanstack/react-virtual'
import { amountTone, isUncategorized, type OperationsFilter } from '@shared/operationsView'
import { TX_KIND_LABEL, type Transaction } from '@shared/schema'
import { operationName } from '@shared/import/names'
import { useOneClick } from '@renderer/lib/oneClick'
import { AMOUNT_TONE_CLASS } from '@renderer/lib/amountTone'
import { listOf, useData, useEntryNewer, useFolderLocked } from '@renderer/store/data'
import { useRecordList } from '@renderer/store/records'
import { signedPln } from '@renderer/components/fields'
import { Modal } from '@renderer/components/Modal'
import { cx } from '@renderer/components/ui'
import { useMembers } from '@renderer/features/household/actions'
import { categoryChoices, RECENT_CATEGORIES, recentCategoryIds } from '@renderer/features/operations/pick'
import { useAccounts, useCategories } from '@renderer/features/operations/pickers'
import { canTakeBack, chooseCategory, QUEUE_CLICKS, rowDetail, rowHints, takeBackCategory, takesHint } from '@renderer/features/operations/queue'
import { operationRowText } from '@renderer/features/operations/rowText'
import { SameShopAction } from '@renderer/features/operations/SameShopAction'
import { selectOperation } from '@renderer/features/operations/state'

/** A folded card, a card with its buttons (measured once drawn) and the room between them. */
const FOLDED = 58
const FULL = 172
const GAP = 12

export function PhoneQueue({ rows, filter, scrollRef, listTop, today, view }: { rows: readonly Transaction[]; filter: OperationsFilter; scrollRef: RefObject<HTMLDivElement | null>; listTop: number; today: string; view: string | null }) {
  const key = useCallback((i: number) => rows[i]?.id ?? i, [rows])
  const virtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: (i) => (rows[i] && isUncategorized(rows[i]) ? FULL : FOLDED) + GAP,
    overscan: 6,
    scrollMargin: listTop,
    getItemKey: key
  })
  // The operation whose „Inna…” is open.
  const [picking, setPicking] = useState<string | null>(null)
  const once = useOneClick(QUEUE_CLICKS)
  const picked = picking ? rows.find((t) => t.id === picking && takesHint(t)) : undefined
  return (
    <>
      <div style={{ height: virtualizer.getTotalSize(), position: 'relative' }} data-testid="operations-queue">
        {virtualizer.getVirtualItems().map((v) => {
          const t = rows[v.index] as Transaction
          return (
            <div key={t.id} ref={virtualizer.measureElement} data-index={v.index} className="absolute left-0 w-full px-4 pb-3" style={{ top: v.start - listTop }}>
              <QueueCard t={t} filter={filter} today={today} view={view} once={once} onOther={() => setPicking(t.id)} />
            </div>
          )
        })}
      </div>
      {picked && (
        <CategorySheet
          t={picked}
          onClose={() => setPicking(null)}
          onPick={(e, id) =>
            once(e, () => {
              const ok = chooseCategory(picked.id, id)
              setPicking(null)
              return ok
            })
          }
        />
      )}
    </>
  )
}

type Once = ReturnType<typeof useOneClick>

function QueueCard({ t, filter, today, view, once, onOther }: { t: Transaction; filter: OperationsFilter; today: string; view: string | null; once: Once; onOther: () => void }) {
  const cats = useCategories()
  const accounts = useAccounts()
  const members = useMembers()
  const loans = useRecordList('loans')
  const draft = useData((s) => !!s.drafts[t.id])
  const locked = useFolderLocked()
  const newer = useEntryNewer('transactions', t.id)
  const fixed = locked || newer || draft
  const { name, category, shown, account, amount } = operationRowText(t, { categories: cats, accounts, members, view, loans })
  const waits = isUncategorized(t)
  const open = (e: { detail: number }) => once(e, () => selectOperation(t.id))
  return (
    <div className="rounded-lg border border-line bg-panel" data-testid="operations-queue-card" data-key={t.id} data-settled={waits ? undefined : '1'}>
      <div className="flex items-stretch">
        <button type="button" className={cx('flex min-w-0 flex-1 flex-col justify-center gap-0.5 rounded-lg pl-3.5 text-left active:bg-hover', waits ? 'pt-3 pb-1.5' : 'py-2 pr-1')} onClick={open} data-testid="operation-row" data-key={t.id}>
          <span className="flex w-full min-w-0 items-baseline gap-3">
            <span className={cx('min-w-0 flex-1 truncate text-[16px]', draft ? 'text-accent' : 'text-fg-strong', waits && 'font-semibold')}>{draft ? 'nowa operacja' : name}</span>
            {waits && <span className={cx('num shrink-0 pr-3.5 text-[16px]', AMOUNT_TONE_CLASS[amountTone(t)])}>{signedPln(amount)} zł</span>}
          </span>
          <span className="w-full truncate text-[13px] text-muted" data-testid="operation-row-detail">
            {waits ? rowDetail(t, account, today, true) : category || shown}
          </span>
        </button>
        {!waits && (
          <>
            {canTakeBack(t) && !fixed && (
              <button type="button" className="shrink-0 rounded-lg px-2 text-[14px] font-semibold text-accent active:bg-hover" onClick={(e) => once(e, () => takeBackCategory(t))} data-testid="operation-row-undo">
                Cofnij
              </button>
            )}
            <span className={cx('num flex shrink-0 items-center pr-3.5 pl-1.5 text-[16px]', AMOUNT_TONE_CLASS[amountTone(t)])}>{signedPln(amount)} zł</span>
          </>
        )}
      </div>
      {!waits && canTakeBack(t) && !fixed && <SameShopAction id={t.id} className="w-full truncate px-3.5" testId="operation-row-same-shop" />}
      {waits && !fixed && (
        <div className="grid grid-cols-2 gap-2 px-3.5 pt-0.5 pb-3">
          {takesHint(t) ? (
            <>
              {rowHints(t, filter, cats).map((h, i) => (
                <button
                  key={h.categoryId}
                  type="button"
                  className={cx('btn min-w-0 justify-center px-2 text-[14px]', i === 0 && 'border-accent bg-tint font-semibold text-accent')}
                  onClick={(e) => once(e, () => chooseCategory(t.id, h.categoryId))}
                  aria-label={h.title}
                  data-testid="operation-row-hint"
                  data-category={h.categoryId}
                >
                  <span className="truncate">{h.name}</span>
                </button>
              ))}
              <button type="button" className="rounded-lg text-[14px] text-muted active:bg-hover" onClick={(e) => once(e, onOther)} data-testid="operation-row-other">
                Inna…
              </button>
            </>
          ) : (
            <button type="button" className="btn col-span-2 justify-center text-[14px]" onClick={open} data-testid="operation-row-open">
              Otwórz – brakuje kategorii części
            </button>
          )}
        </div>
      )}
    </div>
  )
}

/** „Inna…”: the whole tree in a sheet, the last used ones on top (as in the category field) – one tap takes it. */
function CategorySheet({ t, onPick, onClose }: { t: Transaction; onPick: (e: { detail: number }, categoryId: string) => void; onClose: () => void }) {
  const cats = useCategories()
  const recent = useData((s) => recentCategoryIds(listOf(s.records.transactions)))
  const tree = categoryChoices(cats, null)
  const known = new Map(tree.map((c) => [c.id, c]))
  const last = recent.flatMap((id) => known.get(id) ?? []).slice(0, RECENT_CATEGORIES)
  const row = (id: string, label: string, className?: string) => (
    <button key={id} type="button" className={cx('flex w-full items-center rounded-lg px-3 text-left text-[15px] text-fg active:bg-hover', className)} onClick={(e) => onPick(e, id)} data-testid="operation-category-pick" data-category={id}>
      {label}
    </button>
  )
  return (
    <Modal title={`Kategoria: ${operationName(t) || TX_KIND_LABEL[t.kind]}`} onClose={onClose} testId="operation-category-sheet">
      {last.length > 0 && (
        <>
          <h2 className="px-3 pt-1 pb-0.5 text-[13px] text-muted">Ostatnie</h2>
          {last.map((c) => row(c.id, c.label))}
          <h2 className="px-3 pt-3 pb-0.5 text-[13px] text-muted">Wszystkie</h2>
        </>
      )}
      {tree.map((c) => row(c.id, c.main ? c.label : (cats.byId.get(c.id)?.name ?? c.label), c.main ? 'font-semibold text-fg-strong' : 'pl-7'))}
    </Modal>
  )
}
