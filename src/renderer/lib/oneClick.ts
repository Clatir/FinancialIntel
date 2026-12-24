import { useContext } from 'react'
import { CompactContext } from '../components/compact'
import { tapOnce } from './tapGuard'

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
