/**
 * What the reports show (E8): the tab and the watch report's week – kept outside the page, so the Sunday notification
 * opens this week's watch report even when the page is open on another tab or week.
 */
import { create } from 'zustand'
import { warsawNow } from '@shared/calc/dates'
import { defaultWatchMonday } from '@shared/calc/intel'
import { exportPeriodOf, exportPeriodText } from '@shared/export/budget'
import { navigate } from '../../store/ui'

export type ReportTab = 'briefing' | 'watch' | 'debrief' | 'year' | 'export'

/** A week chosen with the week due when it was chosen (N71): once another week is due, the choice is old – gone. */
export interface WatchChoice {
  monday: string
  base: string
}

/** A month chosen in the debriefing with the budget's current month when it was chosen: once a new month starts, the default returns. */
export interface DebriefChoice {
  month: string
  base: string
}

export const useReportsUi = create<{ tab: ReportTab; watch: WatchChoice | null; debrief: DebriefChoice | null }>(() => ({
  tab: 'watch',
  watch: null,
  debrief: null
}))

export const setReportTab = (tab: ReportTab): void => useReportsUi.setState({ tab })

/** The week due now (the Sunday from 18:00 – T83). */
export const dueWatchMonday = (): string => {
  const { date, time } = warsawNow()
  return defaultWatchMonday(date, time)
}

export const setWatchMonday = (monday: string): void => useReportsUi.setState({ watch: { monday, base: dueWatchMonday() } })

/** The week shown: the one chosen while it is still the same week due, else the week due now. */
export const watchMondayOf = (watch: WatchChoice | null, due: string): string => (watch && watch.base === due ? watch.monday : due)

export const setDebriefMonth = (month: string, base: string = warsawNow().month): void =>
  useReportsUi.setState({ debrief: { month, base } })

/** The month shown in the debriefing: the one chosen in this session while `current` is the same and in `months`, else the last closed month (`months[1] ?? months[0]`). */
export const debriefMonthOf = (debrief: DebriefChoice | null, months: readonly string[], current: string): string =>
  debrief && debrief.base === current && months.includes(debrief.month) ? debrief.month : (months[1] ?? months[0] ?? current)

/** The files of the reports printed (O4): plain names, no word of the code. */
export const monthPdfName = (month: string): string => `podsumowanie_${month}.pdf`
export const yearPdfName = (year: string): string => `przeglad_${year}.pdf`

/** The year's review (the January notification's click – AP-24): in January the year just closed is its default. */
export function openYearReview(): void {
  useReportsUi.setState({ tab: 'year' })
  navigate({ page: 'reports' })
}

/** The watch report of the week due now (the notification's click). */
export function openWatchReport(): void {
  useReportsUi.setState({ tab: 'watch', watch: null })
  navigate({ page: 'reports' })
}

/** The export's period kept on this computer (AP-29, `exportPeriodOf`): a choice of this desk, not of the folder. */
const EXPORT_PERIOD_KEY = 'fi.reports.exportPeriod'

export function readExportPeriod(today: string): { from: string; to: string } {
  try {
    return exportPeriodOf(localStorage.getItem(EXPORT_PERIOD_KEY), today)
  } catch {
    return exportPeriodOf(null, today)
  }
}

export function storeExportPeriod(from: string, to: string, today: string): void {
  try {
    localStorage.setItem(EXPORT_PERIOD_KEY, exportPeriodText(from, to, today))
  } catch {
    /* storage unavailable: the period lives while the panel is open */
  }
}
