import { useContext } from 'react'
import { CompactContext } from '../components/compact'
import { tapOnce } from './tapGuard'

/**
 * For the buttons whose click puts another one under the pointer (a balance confirmed, a debt paid back, a category
 * chosen: the row goes, the next one comes): the second click of a double click – on the phone any tap within the time
 * (`tapOnce`) – never acts on what nobody has looked at. `group` – one guard for the whole list; an action that wrote
 * nothing returns `false`. The one guard of such clicks (T1045).
 */
export function useOneClick(group: string): (e: { detail: number }, run: () => unknown) => void {
  const compact = useContext(CompactContext)
  return (e, run) => {
    // `detail` counts the clicks made at once in one place: on a computer the first one always runs, no other does.
    if (compact) tapOnce(group, run)
    else if (e.detail <= 1) run()
  }
}
