/**
 * The evening report (F13): is the day done, and „Przypomnij za 30 min” (this computer's). The notifier, the tray's menu,
 * Pulpit and Operacje use them. Since 1.29.0 (D167, P2) nothing here writes to the folder: an expense of the day closes it.
 */
import { warsawNow } from '@shared/calc/dates'
import { eveningAt, eveningDay, eveningState, LATE_EVENING_UNTIL, lateEvening, type EveningState } from '@shared/notify'
import { listOf, useData } from '../../store/data'
import { useMachine } from '../../store/machine'
import { toast } from '../../store/ui'

const SNOOZE_KEY = 'fi.evening.snooze'
/** „Przypomnij za 30 min”. */
export const SNOOZE_MINUTES = 30

/**
 * The day whose evening it is now (D142 – `eveningDay`): with the reminder after midnight (this computer's hour, the
 * folder's quiet hours) up to 05:00 the day before – what the snooze and the report are about.
 */
export function eveningDayNow(now: Date = new Date()): string {
  const { date, time } = warsawNow(now)
  return eveningDay(date, time, eveningHour())
}

/** This computer's evening reminder as it comes (`eveningAt` – its hour, the folder's quiet hours). */
function eveningHour(): string {
  const quiet = useData.getState().fi?.settings.orders.quietHours
  const eveningTime = useMachine.getState().prefs.notify.eveningTime
  return quiet ? eveningAt(eveningTime, quiet) : eveningTime
}

/** The reminder put off on this computer for the evening of `today` (null = not put off, or another day's). */
export function eveningSnooze(today: string): EveningState['snooze'] {
  try {
    const s = JSON.parse(localStorage.getItem(SNOOZE_KEY) ?? 'null') as { date?: string; until?: string; n?: number } | null
    return s && s.date === today && typeof s.until === 'string' && typeof s.n === 'number' ? { until: s.until, n: s.n } : null
  } catch {
    return null
  }
}

/**
 * Put the reminder off for 30 minutes (at most until the day's end); returns the time it comes again. With the evening after
 * midnight (D142) the times compared are its night's (00:00–04:59): put off before it has begun (from 05:00 on – the tray's
 * „Przypomnij za 30 min” in the day, or before midnight) – to its hour, or past it after midnight; never a time before
 * midnight, which every time of that night would read as „not yet” till 05:00. Within it – the real time.
 */
export function snoozeEvening(): string {
  const now = new Date(Date.now() + SNOOZE_MINUTES * 60_000)
  const { date: today, time } = warsawNow()
  const later = warsawNow(now)
  const at = eveningHour()
  const until = !lateEvening(at)
    ? later.date === today
      ? later.time
      : '23:59'
    : time >= LATE_EVENING_UNTIL
      ? later.date !== today && later.time > at
        ? later.time
        : at
      : later.time
  // Kept under the day of the evening (D142: after midnight the day before's).
  const day = eveningDayNow()
  const n = (eveningSnooze(day)?.n ?? 0) + 1
  try {
    localStorage.setItem(SNOOZE_KEY, JSON.stringify({ date: day, until, n }))
  } catch {
    /* storage unavailable: it comes again with the next check */
  }
  toast(`Przypomnę o ${until}.`, 'info', 3000)
  return until
}

/** The evening's report back before the snooze ends (N-PC-20). */
export function reopenEvening(): void {
  try {
    localStorage.removeItem(SNOOZE_KEY)
  } catch {
    /* storage unavailable */
  }
  toast('Wznowiono wieczorne dopisanie.', 'info', 3000)
}

/** The tray's „Przypomnij za 30 min”: put off – or, the evening done already, that no reminder comes at all; what was said. */
export function snoozeFromTray(): string {
  if (!eveningNow()?.done) {
    snoozeEvening()
    return 'Przypomnę za 30 minut.'
  }
  const text = 'Wieczorne dopisanie jest już zrobione – przypomnienie nie przyjdzie.'
  toast(text, 'info', 5000)
  return text
}

/** The evening's report as it is now – of the evening's day (`eveningDayNow`, D142; the notifier, outside React). */
export function eveningNow(): EveningState | undefined {
  const s = useData.getState()
  if (!s.fi) return undefined
  const today = eveningDayNow()
  return eveningState(listOf(s.records.transactions), today, s.fi.settings.game.noSpend, eveningSnooze(today))
}
