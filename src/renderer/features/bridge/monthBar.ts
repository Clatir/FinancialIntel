/**
 * The month's bar over the briefing (UX-32): how this month goes – the daily envelopes spent of their limit, the day of
 * the month, today's spending against today's allowance. Only the engine's numbers (`FleetState.daily` – the same
 * „Energia dziś” and „skąd ta liczba?” read); pure, so tested in node.
 */
import { addMonths, dayOfMonth, daysInMonth } from '@shared/calc/dates'
import { dailyAllowance, type FleetState } from '@shared/calc/fleet'
import { planFor, salarySplit } from '@shared/calc/plan'
import type { Category, Container, MonthPlan } from '@shared/schema'

export interface MonthBar {
  /** Spent from the daily envelopes this month (before today and today). */
  spent: number
  /** The daily envelopes' limit this month (the plan and the loot kept in them). */
  limit: number
  /** The day of the month and its number of days. */
  day: number
  days: number
  /** Spent today, and today's allowance (before today's spending). */
  today: number
  allowance: number
}

/** The bar's numbers; null – the budget not started or no plan this month (no daily envelopes to count). */
export function monthBarOf(f: Pick<FleetState, 'started' | 'today' | 'month' | 'daily'>): MonthBar | null {
  const d = f.daily
  if (!f.started || !d) return null
  return { spent: d.spentBefore + d.spentToday, limit: d.limit, day: dayOfMonth(f.today), days: daysInMonth(f.month), today: d.spentToday, allowance: d.allowance }
}

/**
 * „Od jutra dziennie” of the day's strip: the allowance tomorrow will have – the engine's `dailyAllowance` of the next
 * day over what is spent by the end of today (today's refunds of earlier purchases return to the days' pool, T370).
 * null – the last day of the month (`nextMonthAllowance` speaks then), no plan or the budget not started.
 */
export function tomorrowAllowance(f: Pick<FleetState, 'started' | 'today' | 'month' | 'daily'>): number | null {
  const d = f.daily
  if (!f.started || !d) return null
  const day = dayOfMonth(f.today)
  const days = daysInMonth(f.month)
  if (day >= days) return null
  return dailyAllowance({ limit: d.limit, spentBefore: d.spentBefore + d.spentToday - d.returned, spentToday: 0, day: day + 1, daysInMonth: days }).allowance
}

/**
 * „Od jutra dziennie” on the month's last day (D149): the new month's „Podstawowy przydział” – the plan in force for it
 * (`planFor`) split as the month's plan screen shows a month ahead (`salarySplit`); no loot yet (decided only after this
 * month ends). null – not the last day, the budget not started, no daily envelopes this month.
 */
export function nextMonthAllowance(
  f: Pick<FleetState, 'started' | 'today' | 'month' | 'daily'>,
  plans: readonly MonthPlan[],
  containers: readonly Container[],
  categories: readonly Category[]
): number | null {
  if (!f.started || !f.daily || dayOfMonth(f.today) < daysInMonth(f.month)) return null
  const month = addMonths(f.month, 1)
  const plan = planFor(plans, month)
  return plan ? salarySplit(plan, month, containers, categories).dailyBase : null
}
