/**
 * The evening report (F13): „Dziś bez wydatków” (a day confirmed without expenses – the folder's, every computer knows
 * it) and „Przypomnij za 30 min” (this computer's). The notifier, the tray's menu and Operacje use them.
 */
import { addDays, warsawNow } from '@shared/calc/dates'
import { costOn } from '@shared/calc/game'
import { eveningAt, eveningDay, eveningState, LATE_EVENING_UNTIL, lateEvening, type EveningState } from '@shared/notify'
import { listOf, updateSettings, useData } from '../../store/data'
import { useMachine } from '../../store/machine'
import { toast } from '../../store/ui'
import { plnText } from '../../components/fields'

const SNOOZE_KEY = 'fi.evening.snooze'
/** „Przypomnij za 30 min”. */
export const SNOOZE_MINUTES = 30
/** Confirmed days kept this long (the evening's answers of the days long past serve nothing). */
const KEEP_DAYS = 400

/**
 * The day whose evening it is now (D142 – `eveningDay`): with the reminder after midnight (this computer's hour, the
 * folder's quiet hours) up to 05:00 the day before – what „Dziś bez wydatków”, the snooze and the report are about.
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

/** Reopen the evening's report (its day – `eveningDayNow`) after a premature „Dziś bez wydatków” or 30-min snooze (N-PC-20). */
export function reopenEvening(): boolean {
  const today = eveningDayNow()
  try {
    localStorage.removeItem(SNOOZE_KEY)
  } catch {
    /* storage unavailable */
  }
  const s = useData.getState()
  if (s.fi?.settings.game.noSpend[today]) {
    updateSettings((f) => {
      const { [today]: _, ...rest } = f.settings.game.noSpend
      return { ...f, settings: { ...f.settings, game: { ...f.settings.game, noSpend: rest } } }
    })
  }
  toast('Wznowiono wieczorne dopisanie.', 'info', 3000)
  return true
}

/**
 * The evening's day's expense (`eveningDayNow`) when „Dziś bez wydatków” is said over it (AP-30, RY sp. 1): the evening
 * report closes, but the day is no day without spending – said so, never a silent „na zero”. Null – the day has no expense.
 */
export function noSpendWarning(): string | null {
  const today = eveningDayNow()
  const cost = costOn(listOf(useData.getState().records.transactions), today)
  return cost > 0 ? `Wieczorne dopisanie zamknięte, ale dziś jest już wydatek ${plnText(cost)} zł – to nie jest dzień bez wydatków.` : null
}

/**
 * „Dziś bez wydatków”: the evening's day confirmed (`eveningDayNow` – after midnight with the reminder then, the day that
 * ended, D142; no evening reminder of it any more); „Cofnij” takes it back.
 */
export function confirmNoSpend(): boolean {
  const today = eveningDayNow()
  const cut = addDays(today, -KEEP_DAYS)
  const ok = updateSettings((f) => {
    const kept = Object.fromEntries(Object.entries(f.settings.game.noSpend).filter(([d]) => d >= cut))
    return { ...f, settings: { ...f.settings, game: { ...f.settings.game, noSpend: { ...kept, [today]: new Date().toISOString() } } } }
  })
  const warning = ok ? noSpendWarning() : null
  if (ok)
    toast(warning ?? 'Dziś bez wydatków – zapisane.', warning ? 'info' : 'success', warning ? 10_000 : 6000, {
      label: 'Cofnij',
      run: () =>
        void updateSettings((f) => {
          const { [today]: _, ...rest } = f.settings.game.noSpend
          return { ...f, settings: { ...f.settings, game: { ...f.settings.game, noSpend: rest } } }
        })
    })
  return ok
}

/** The evening's report as it is now – of the evening's day (`eveningDayNow`, D142; the notifier, outside React). */
export function eveningNow(): EveningState | undefined {
  const s = useData.getState()
  if (!s.fi) return undefined
  const today = eveningDayNow()
  return eveningState(listOf(s.records.transactions), today, s.fi.settings.game.noSpend, eveningSnooze(today))
}
