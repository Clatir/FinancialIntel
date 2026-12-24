import { useContext, useLayoutEffect, useRef, type MouseEvent } from 'react'
import { CompactContext } from '../components/compact'
import { TAP_GUARD_MS, tapOnce } from './tapGuard'

/**
 * For the buttons of a list whose row goes once clicked (a balance confirmed, a debt paid back): the next row comes under
 * the pointer, so the second click of a double click – on the phone any second tap (`tapOnce`) – never acts on a row
 * nobody has looked at. `group` – one guard for the whole list; an action that wrote nothing returns `false`.
 */
export function useOneClick(group: string): (e: { detail: number }, run: () => unknown) => void {
  const compact = useContext(CompactContext)
  return (e, run) => {
    // `detail` counts the clicks made at once in one place: a single one on a computer always runs.
    tapOnce(group, run, compact || e.detail > 1 ? undefined : 0)
  }
}

/**
 * For the list itself (its `onClickCapture`): when its rows change by themselves or by a click on another button – a row
 * answered, one brought by the folder – a click made for the row that was there would hit the one that took its place. So
 * for a moment after `rows` (their keys) changed, the second click of a double click – on the phone every tap – goes nowhere.
 */
export function useRowsMoved(rows: string): (e: MouseEvent) => void {
  const compact = useContext(CompactContext)
  const last = useRef({ rows, moved: Number.NEGATIVE_INFINITY })
  useLayoutEffect(() => {
    if (last.current.rows !== rows) last.current = { rows, moved: Date.now() }
  }, [rows])
  return (e) => {
    // A key's click counts no clicks (`detail` 0): the focus was seen where it is.
    if (e.detail <= (compact ? 0 : 1) || Date.now() - last.current.moved >= TAP_GUARD_MS) return
    e.preventDefault()
    e.stopPropagation()
  }
}
