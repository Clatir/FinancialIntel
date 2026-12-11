import { weekdayOf } from '@shared/calc/dates'
import { costOf } from '@shared/calc/operations'
import type { Transaction } from '@shared/schema'

/**
 * The purchases behind a cell of the killzone map (UX-74): the same ones `killzoneGrid` counts into the weekday × hour
 * (a cost, with a time, in the window), the biggest first. Operacje has no weekday / hour filter – the list is shown in
 * Wywiad, each line opens its operation. A part of the day on the phone (W2, T790) is a range of hours: `hour` … `lastHour`.
 */
export function killzoneOperations(transactions: readonly Transaction[], from: string, to: string, weekday: number, hour: number, lastHour = hour): Transaction[] {
  return transactions
    .filter((t) => {
      const h = t.time == null ? -1 : Number(t.time.slice(0, 2))
      return t.date >= from && t.date <= to && h >= hour && h <= lastHour && weekdayOf(t.date) === weekday && costOf(t) > 0
    })
    .sort((a, b) => costOf(b) - costOf(a) || (a.date < b.date ? 1 : -1))
}

/** The chosen cell of the map: a weekday and an hour (`3:12`) or, on the phone, a part of the day – the hours of it (`3:12-14`). */
export interface KillzoneSelection {
  weekday: number
  hour: number
  /** The last hour of the part (the first one for a single hour). */
  lastHour: number
}

export const selectionKey = (weekday: number, hour: number, lastHour = hour): string => (lastHour > hour ? `${weekday}:${hour}-${lastHour}` : `${weekday}:${hour}`)

export function parseSelection(key: string | null): KillzoneSelection | null {
  const m = key == null ? null : /^(\d+):(\d+)(?:-(\d+))?$/.exec(key)
  return m ? { weekday: Number(m[1]), hour: Number(m[2]), lastHour: Number(m[3] ?? m[2]) } : null
}
