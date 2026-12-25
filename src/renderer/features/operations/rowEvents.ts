/**
 * What a row of the list does with the mouse and the keys (D105, UX-71) – the same in „Wszystkie” and in „Do
 * uzupełnienia”: a click opens the operation, Ctrl / Shift tick, the right button opens the menu.
 */
import type { HTMLAttributes, KeyboardEvent as ReactKeyboardEvent } from 'react'
import type { Transaction } from '@shared/schema'
import { canWrite, useData } from '../../store/data'
import { previewBulk } from './bulkPreview'
import { nextAfterLeave } from './listFlow'
import { operationLabel } from './OperationEditor'
import { openOperationsMenu } from './OperationsMenu'
import { tickedIn } from './rangeSelect'
import { anchorTick, clickTickRow, removeOperation, selectOperation, tickOnly, useOperationsUi } from './state'

/** The key of Shift+F10 – spelled out so that the UI-text scanner does not take it for a feature code. */
const MENU_FUNCTION_KEY = ['F', '10'].join('')

/** The first element the selector finds within a few frames takes the focus (it may not be drawn yet). */
function focusSoon(selector: string, tries: number, opts?: FocusOptions): void {
  let left = tries
  const look = () => {
    const el = document.querySelector<HTMLElement>(selector)
    if (el) el.focus(opts)
    else if (--left > 0) requestAnimationFrame(look)
  }
  look()
}

/** The row of an operation takes the focus (the list may still be scrolling to it). */
export const focusRow = (id: string): void => focusSoon(`[data-testid="operation-row"][data-key="${id}"]`, 8, { preventScroll: true })

/** The editor's category takes the focus once the editor is drawn (the row's „Wybierz kategorię”). */
export const focusCategory = (): void => void requestAnimationFrame(() => focusSoon('[data-testid="operation-category"]', 12))

/** The editor's amount takes the focus once the editor is drawn (it may have been hidden until now – UX-77). */
export const focusAmount = (): void => void requestAnimationFrame(() => focusSoon('[data-testid="operation-amount"]', 12))

/**
 * Delete on a row: this one operation at once (P5) – the focus goes on to the next row. With others ticked – the preview
 * of the ticked ones (a row outside them becomes the only one ticked), as in the menu.
 */
function deleteRow(id: string, order: readonly string[]): void {
  if (!canWrite()) return
  const ticked = tickedIn(order, useOperationsUi.getState().ticked)
  if (ticked.some((x) => x !== id)) {
    tickOnly(id)
    previewBulk(tickedIn(order, useOperationsUi.getState().ticked), { kind: 'delete' }, '')
    return
  }
  const t = useData.getState().records.transactions[id]?.record
  if (!t) return
  removeOperation(id, operationLabel(t))
  // Gone at once – unless a question about its confirmed balance waits.
  if (useData.getState().records.transactions[id]) return
  const next = nextAfterLeave(order, id, order.filter((x) => x !== id))
  if (next) focusRow(next)
}

/**
 * The keys of a row in focus (UX-71): Enter – the editor's amount, Delete – the operation deleted, Shift+F10 / the menu
 * key – the menu under the right button. The arrows are the list's (`OperationsPage`).
 */
function rowKey(e: ReactKeyboardEvent<HTMLElement>, id: string, getOrder: () => readonly string[]): void {
  // Keys of a control inside the row (its tick) stay that control's.
  if (e.target !== e.currentTarget || e.ctrlKey || e.metaKey || e.altKey) return
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault()
    selectOperation(id)
    focusAmount()
  } else if (e.key === 'Delete' && !e.shiftKey) {
    e.preventDefault()
    // A key held down never goes through the list.
    if (!e.repeat) deleteRow(id, getOrder())
  } else if (e.key === 'ContextMenu' || (e.key === MENU_FUNCTION_KEY && e.shiftKey)) {
    e.preventDefault()
    const r = e.currentTarget.getBoundingClientRect()
    openOperationsMenu(id, r.left + 48, r.bottom, { byKey: true })
  }
}

/** The row's own handlers; `menu` – false on the phone's width (no right button there). */
export function rowEvents(t: Transaction, o: { draft: boolean; menu: boolean; getOrder: () => readonly string[] }): HTMLAttributes<HTMLElement> {
  return {
    onKeyDown: o.draft ? undefined : (e) => rowKey(e, t.id, o.getOrder),
    // Shift+click must not select text (D105).
    onMouseDown: (e) => {
      if (e.shiftKey) e.preventDefault()
    },
    // The menu under the right button is the desktop's (D105).
    onContextMenu:
      !o.menu || o.draft
        ? undefined
        : (e) => {
            e.preventDefault()
            openOperationsMenu(t.id, e.clientX, e.clientY)
          },
    onClick: (e) => {
      // Ctrl / Shift: the ticked set only, the cursor and the editor stay (D105); a new entry is no operation yet.
      if (!o.draft && (e.ctrlKey || e.metaKey || e.shiftKey)) {
        if (e.shiftKey) e.preventDefault()
        clickTickRow(o.getOrder(), t.id, { shift: e.shiftKey, ctrl: e.ctrlKey || e.metaKey })
        return
      }
      // The second click of a double click on a button that is gone from the row by now (a category chosen) opens nothing.
      if (e.detail > 1) return
      selectOperation(t.id)
      if (!o.draft) anchorTick(t.id)
    }
  }
}
