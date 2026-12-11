/**
 * Operacje on the phone grouped by days (6a, W5 – T768): a view of the list only, no logic of its own. A row knows whether
 * it opens its day (the header above it) and whether it closes it (the card's bottom edge). The header lives in the first
 * row of its day – the virtual list counts operations, never headers (its overscan and the rows on the screen stay).
 */
import { longDateLabel } from '@renderer/lib/format'

/** A row's place in its day: `head` – the day it opens (null inside a day), `last` – the day's last row. */
export interface DayEdge {
  head: string | null
  last: boolean
}

/**
 * The edges of the days of `rows` in their order; `grouped` false (a list sorted by the amount or the name): one card
 * without headers.
 */
export function dayEdges(rows: ReadonlyArray<{ date: string }>, grouped: boolean): DayEdge[] {
  return rows.map((t, i) => {
    const prev = rows[i - 1]
    const next = rows[i + 1]
    if (!grouped) return { head: null, last: !next }
    return { head: !prev || prev.date !== t.date ? t.date : null, last: !next || next.date !== t.date }
  })
}

/** The header of a day: „Piątek, 11 grudnia” – with the year when it is not this one („Środa, 31 grudnia 2025”). */
export function dayHeading(date: string, today: string): string {
  const text = longDateLabel(date)
  const shown = date.slice(0, 4) === today.slice(0, 4) ? text.replace(/ \d{4}$/, '') : text
  return shown.charAt(0).toUpperCase() + shown.slice(1)
}
