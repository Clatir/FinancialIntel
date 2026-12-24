/**
 * What was under the pointer closed by a click (the editor after its bin): the list comes in its place, and the second
 * click of a double click – on the phone any tap within the time – would act on a row nobody has looked at (T1042).
 */
import { useContext, type MouseEvent } from 'react'
import { CompactContext } from '../components/compact'
import { isArmEcho } from './tapGuard'

let closedAt: number | null = null

/** Called by the action that closed it. */
export const closedNow = (at = Date.now()): void => {
  closedAt = at
}

/** Is this click the echo of the one that closed what was here? */
export const isEchoClick = (detail: number, compact: boolean, at = Date.now()): boolean => isArmEcho(closedAt, at) && (compact || detail > 1)

/** For the box that comes in its place: drops the echo before any control in it hears it. */
export function useEchoGuard(): { onClickCapture: (e: MouseEvent) => void } {
  const compact = useContext(CompactContext)
  return {
    onClickCapture: (e) => {
      if (!isEchoClick(e.detail, compact)) return
      e.preventDefault()
      e.stopPropagation()
    }
  }
}
