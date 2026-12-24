/**
 * „Nowy miesiąc” (W6): in the first week of a month one card of Pulpit asks what several matters did – the surplus of the
 * month that ended and the inflows from XTB, saved with one click; the salary and the envelopes stay as they are. Here: when
 * the card is there, what it approves, and what the engine makes of it – the amounts shown are those counted with
 * everything saved, never a sum of their own. Pure.
 */
import type { Docking, MonthPlan } from '../schema'
import { addMonths } from './dates'
import { splitOf, surePair, type Delivery, type DockSplit } from './dock'
import { computeFleet, type FleetInput, type FleetState } from './fleet'
import { lootDeadline } from './plan'

export interface NewMonth {
  /** The month that began, and the one whose surplus it is. */
  month: string
  prev: string
  /** The surplus waiting for its decision; 0 – none. */
  loot: number
  /** The inflows from XTB the engine has split already (sure pairs): the approval confirms them. */
  inflows: Delivery[]
  /** Inflows this device cannot split (the phone without ICTTJ's folder): only told. */
  elsewhere: Delivery[]
  /** The matters of „Do zrobienia” asked here instead, by their keys. */
  keys: string[]
}

export interface NewMonthInput {
  fleet: Pick<FleetState, 'today' | 'started' | 'loot' | 'log'>
  deliveries: readonly Delivery[]
  /** The last month approved (`settings.budget.monthApproved`). */
  approved?: string
  /** The day the card was put off on this device. */
  putOff?: string
  /** This device reads no ICTTJ entries and leaves the inflows to a computer. */
  noEntries?: boolean
}

/** How the engine split a sure pair's money; null – it has not counted it (then the pair's window asks). */
function splitIn(log: FleetState['log'], d: Delivery): DockSplit | null {
  const moves = log.findLast((e) => e.txId === d.transaction?.id)?.moves
  if (!moves || !d.transaction || !Object.keys(moves).length) return null
  const split = splitOf(moves, d.transaction.amount)
  return split.shields >= 0 ? split : null
}

/**
 * The card now, or null: from the 1st to the 7th (`lootDeadline` – the surplus' last day), in a budget that runs, not
 * approved this month, not put off today, with something to approve here.
 */
export function newMonthOf(o: NewMonthInput): NewMonth | null {
  const { today, started, loot, log } = o.fleet
  const month = today.slice(0, 7)
  const prev = addMonths(month, -1)
  if (!started || today > lootDeadline(prev) || o.approved === month || o.putOff === today) return null
  const waiting = loot.month === prev ? Math.max(0, loot.amount) : 0
  const inflows = o.noEntries ? [] : o.deliveries.filter((d) => surePair(d) && splitIn(log, d))
  if (!waiting && !inflows.length) return null
  const elsewhere = o.noEntries ? o.deliveries.filter((d) => d.state === 'pending' && d.direction === 'in' && d.transaction) : []
  return { month, prev, loot: waiting, inflows, elsewhere, keys: [...(waiting ? [`loot:${prev}`] : []), ...[...inflows, ...elsewhere].map((d) => `dock:${d.key}`)] }
}

/** The budget as the engine counts it with the approval saved: the plan holding the surplus' decision, the dockings. */
export function withApproval(input: FleetInput, saved: { plan: MonthPlan | null; dockings: readonly Docking[] }): FleetState {
  const { plan, dockings } = saved
  return computeFleet({
    ...input,
    months: plan ? [...(input.months ?? []).filter((p) => p.month !== plan.month), plan] : input.months,
    dockings: [...(input.dockings ?? []), ...dockings]
  })
}

export interface ApprovedAmounts {
  /** Where the surplus went; null – none was split. */
  loot: { amount: number; shields: number; nextMonth: number; goals: Record<string, number>; envelopes: Record<string, number> } | null
  /** Each inflow's split, by its delivery's key. */
  inflows: Record<string, DockSplit | null>
  /** The shields after it all. */
  shields: number
}

/** The card's amounts read from a state of the budget: before the save – from `withApproval`, after it – from the budget itself. */
export function approvedAmounts(state: Pick<FleetState, 'log' | 'shields'>, m: Pick<NewMonth, 'prev' | 'inflows'>): ApprovedAmounts {
  const event = state.log.findLast((e) => e.kind === 'loot' && e.ref === m.prev)
  const envelopes = event?.moves.envelopes ?? {}
  const kept = Object.values(envelopes).reduce((a, b) => a + b, 0)
  return {
    loot: event ? { amount: event.amount, shields: event.moves.shields ?? 0, nextMonth: (event.moves.energy ?? 0) - kept, goals: event.moves.goals ?? {}, envelopes } : null,
    inflows: Object.fromEntries(m.inflows.map((d) => [d.key, splitIn(state.log, d)])),
    shields: state.shields.amount
  }
}

/** The salary and the envelopes of two months alike (an envelope of 0 zł is none). */
export function samePlan(a: MonthPlan | null, b: MonthPlan | null): boolean {
  if (!a || !b) return false
  const limits = (p: MonthPlan) => Object.entries(p.envelopes).filter(([, v]) => v > 0)
  return a.salary === b.salary && limits(a).length === limits(b).length && limits(a).every(([id, v]) => b.envelopes[id] === v)
}
