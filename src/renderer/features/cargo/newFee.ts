/**
 * The short form of a new fee and the history's proposals (A4, D167) – pure: the first payment of a day of the month, the
 * draft as it is saved, the payee known from the history, the less sure proposals.
 */
import { addMonths, daysInMonth, monthOf } from '@shared/calc/dates'
import { cycleText } from '@shared/calc/cargoWatch'
import { scheduleOf } from '@shared/calc/fleet'
import type { RecurringPayment } from '@shared/calc/plan'
import { counterpartyKey } from '@shared/import/names'
import { fold } from '@shared/fold'
import { defaultCategoryId, envelopeKind, type Category } from '@shared/schema'
import { dayLabel, plural } from '../../lib/format'
import type { ContainerDraft } from './actions'

const dayIn = (month: string, day: number): string => `${month}-${String(Math.min(day, daysInMonth(month))).padStart(2, '0')}`

/** A new monthly fee's first payment: its day of this month when still ahead (today too), else the next month's; `from` – never before it. */
export function firstPayment(day: number, today: string, from: string | null = null): string {
  const now = monthOf(today)
  if (from && from > now) return dayIn(from, day)
  return dayIn(now, day) >= today ? dayIn(now, day) : dayIn(addMonths(now, 1), day)
}

/**
 * A new fee's draft as it is saved. A monthly one whose day has passed this month and whose payee has no payments in the
 * history (`payments`) begins with the next month – as the form says („pierwsza 10.01.2027”): from this month on it would
 * be „po terminie” at once, for a payment nobody waits for. A period set by hand stays.
 */
export function feeToSave(d: ContainerDraft, o: { today: string; payments: number }): ContainerDraft {
  if (d.cycleMonths > 1) return d
  const month = monthOf(firstPayment(d.dueDay, o.today, d.from))
  const begins = d.from == null && !o.payments && month > monthOf(o.today) && !(d.until && d.until < month)
  return { ...d, dueMonth: month, ...(begins ? { from: month } : {}) }
}

/** The history's payee a typed name means („Netflix” – NETFLIX.COM): only one of the recurring payments surely a fee. */
export function payeeNamed(name: string, sure: readonly RecurringPayment[]): RecurringPayment | null {
  const key = counterpartyKey(name)
  return key ? (sure.find((p) => p.key === key || counterpartyKey(withoutDomain(p.label)) === key) ?? null) : null
}

/** „NETFLIX.COM” → „NETFLIX”: a shop's internet address at the end of its name says no more than the name. */
const withoutDomain = (label: string): string => label.replace(/\.(com|pl|eu|net|org|io|tv)(\/.*)?$/i, '')

const FUEL = defaultCategoryId(3, 1)

/**
 * A proposal less surely a fixed fee (A4): a payee of a daily envelope's category (food, going out) or of fuel – paid
 * every month, but shopping. A payee without a category stays among the sure ones.
 */
export function lessSure(p: Pick<RecurringPayment, 'categoryId'>, categories: readonly Category[]): boolean {
  if (!p.categoryId) return false
  const c = categories.find((x) => x.id === p.categoryId)
  if (!c) return false
  const main = c.parentId ? categories.find((x) => x.id === c.parentId) : c
  return envelopeKind(main) === 'daily' || c.id === FUEL || fold(c.name).includes('paliw')
}

/** „co miesiąc, 8. dnia”, „co rok, 14 kwietnia”, „w miesiącach: mar, maj, 15. dnia”. */
export function cycleDayText(p: Pick<RecurringPayment, 'cycleMonths' | 'schedule' | 'dueMonth' | 'dueDay'>): string {
  return p.cycleMonths === 12 && !scheduleOf(p) ? `${cycleText(p)}, ${dayLabel(dayIn(p.dueMonth, p.dueDay))}` : `${cycleText(p)}, ${p.dueDay}. dnia`
}

/** „Orlen, Allegro, Rossmann i 2 inne” – the first three by name, the rest counted. */
export function namesOf(list: readonly { label: string }[]): string {
  const rest = list.length - 3
  const first = list.slice(0, 3).map((p) => p.label)
  return rest > 0 ? `${first.join(', ')} i ${rest} ${plural(rest, 'inny', 'inne', 'innych')}` : first.join(', ')
}
