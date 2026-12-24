import { useContext, useMemo, useState } from 'react'
import { CompactContext, cx } from '../../components/ui'
import { warsawNow } from '@shared/calc/dates'
import { EVENING_TEXT, eveningAt, eveningDay, eveningDue, eveningState } from '@shared/notify'
import { listOf, useData } from '../../store/data'
import { useMinute } from '../../store/fleet'
import { useMachine } from '../../store/machine'
import { quickOpenOn } from '../../store/quickHost'
import { eveningSnooze, reopenEvening, snoozeEvening } from './state'

const NO_DAYS: Record<string, string> = {}

/**
 * The evening report in Operacje and over the briefing on Mostek (F13, UX-5): from the evening reminder's hour, only on a
 * day without an expense (D167, P2) – gone with the first one or with the evening, no answer asked. „Dopisz” (the quick
 * entry), „Przypomnij za 30 min” (hidden here until then too, with „Wznów wieczorne dopisanie” – N-PC-20).
 */
export function EveningReport() {
  const minute = useMinute()
  // The phone's cards sit 16 px from the edges (T766): the desktop's 32 px gutter only on the computer.
  const gutter = useContext(CompactContext) ? 'mx-0' : 'mx-8'
  const eveningTime = useMachine((s) => s.prefs.notify.eveningTime)
  const quietFrom = useData((s) => s.fi?.settings.orders.quietHours.from)
  const quietTo = useData((s) => s.fi?.settings.orders.quietHours.to)
  const transactions = useData((s) => s.records.transactions)
  const noSpend = useData((s) => s.fi?.settings.game.noSpend ?? NO_DAYS)
  // A snooze taken here shows at once (the storage is not reactive).
  const [snoozed, setSnoozed] = useState(0)
  const { date, time } = warsawNow(new Date(minute))
  // Its hour in the quiet hours: the minute before them, as the notification (N104).
  const from = quietFrom && quietTo ? eveningAt(eveningTime, { from: quietFrom, to: quietTo }) : eveningTime
  // After midnight (D142): the evening of the day before – its report, up to 05:00.
  const today = eveningDay(date, time, from)
  const state = useMemo(() => eveningState(listOf(transactions), today, noSpend, eveningSnooze(today)), [transactions, today, noSpend, snoozed, minute])
  if (!eveningDue(time, from) || state.done) return null
  if (state.snooze && time < state.snooze.until)
    return (
      <div className={cx(gutter, 'mb-3 flex shrink-0 flex-wrap items-center gap-2 rounded-lg border border-line bg-selected px-4 py-1.5 text-[13px] text-muted')} data-testid="evening-closed">
        <span>Wieczorne dopisanie odłożone do {state.snooze.until}</span>
        <span className="flex-1" />
        <button
          className="btn btn-ghost px-2"
          onClick={() => {
            reopenEvening()
            setSnoozed((n) => n + 1)
          }}
          data-testid="watch-reopen"
        >
          Wznów wieczorne dopisanie
        </button>
      </div>
    )
  return (
    <div className={cx(gutter, 'mb-3 flex shrink-0 flex-wrap items-center gap-2 rounded-lg border border-line bg-tint px-4 py-1.5 text-[13px]')} data-testid="evening-report">
      <span className="text-fg-strong">Wieczorne dopisanie</span>
      <span className="text-muted">{EVENING_TEXT}</span>
      <span className="flex-1" />
      {/* After midnight (D142): a purchase of the day that ended – the quick entry on it, without an hour. */}
      <button className="btn" onClick={() => quickOpenOn(today !== date ? today : null)} data-testid="evening-quick">
        Dopisz
      </button>
      <button
        className="btn btn-ghost"
        onClick={() => {
          snoozeEvening()
          setSnoozed((n) => n + 1)
        }}
        data-testid="evening-snooze"
      >
        Przypomnij za 30 min
      </button>
    </div>
  )
}
