/**
 * The start wizard's numbers (spec, „Kreator startu”): the opening balance of an account from its balance now, the
 * targets of the layers from the salary and the costs, and the proposed split of the money at the start (the docking
 * order – D70).
 */
import type { Account } from '../schema/budget'
import type { Balance, Container, Transaction } from '../schema/records'
import { balanceAt, openingOf, openingsOf } from './balances'
import { paymentsIndex, type FeeDuesOf, type Linked } from './cargoStatus'
import { addDays, monthOf } from './dates'
import { activeIn, cyclePosition, dockAmount, paidBeforeStart, paySalary, sinkingSchedule, tankWant, type SalaryPayment } from './fleet'
import { accountAmounts, amountOn, dateOn, sum } from './operations'
import { ENVELOPE_STEP, linkFromOf, unlinkedPayments, type RecurringPayment } from './plan'

/**
 * The opening balance at the start of `today` from the balance read in the bank now: the operations of today already in
 * the budget are part of that balance, so they come off. One dated later (a payment planned ahead) is not in the bank's
 * balance yet (B127) – the engine takes it on its day.
 */
export function openingFromNow(accountId: string, balanceNow: number, today: string, transactions: readonly Transaction[]): number {
  // The other side of a transfer in one operation (F10) is in the bank's balance too.
  return balanceNow - sum(transactions.filter((t) => dateOn(t, accountId) === today).map((t) => amountOn(t, accountId)))
}

/**
 * The accounts of the start (T51, WAR-2): every account of the budget – an archived one too, the engine counts it at the
 * start – and one typed in step 1 that is gone since (its balance written as typed). One list for step 6's money
 * (`startMoney`) and the openings „Uruchom budżet” writes (`startOpenings`).
 */
export function startAccountIds(accounts: ReadonlyArray<{ id: string }>, typed: Readonly<Record<string, number | null | undefined>>): string[] {
  return [...new Set([...accounts.map((a) => a.id), ...Object.keys(typed).filter((id) => typed[id] != null)])]
}

/**
 * The opening balances „Uruchom budżet” writes (T51, T158): an account's balance typed „now” – that less today's operations
 * (`openingFromNow`); an empty field of an account without an opening balance – 0 at the start of today („puste = 0 zł”:
 * the cash, an archived account), so the engine never splits that account's history before the start (the ATM withdrawals
 * the import writes as transfers to the cash since T422 – WAR-2); an empty field of an account with its opening balance –
 * none (that one stays, B8). Account id → the opening's amount.
 */
export function startOpenings(accountIds: readonly string[], typed: Readonly<Record<string, number | null | undefined>>, today: string, transactions: readonly Transaction[], balances: readonly Balance[]): Map<string, number> {
  const out = new Map<string, number>()
  for (const id of accountIds) {
    const now = typed[id]
    if (now != null) out.set(id, openingFromNow(id, now, today, transactions))
    else if (!openingOf(id, balances)) out.set(id, 0)
  }
  return out
}

/**
 * The money the start splits (R-4, T51): every account's balance at the start of the start's day, as „Uruchom budżet”
 * writes it (`startOpenings` – one rule) and the engine splits it – a balance typed „now” less today's operations, an
 * empty field of an account with its opening balance – that opening and the operations up to yesterday, else 0. Never
 * the balance now with today's purchases: the engine takes those from the day's energy after the split.
 */
export function startMoney(accountIds: readonly string[], typed: Readonly<Record<string, number | null | undefined>>, today: string, transactions: readonly Transaction[], balances: readonly Balance[]): number {
  const written = startOpenings(accountIds, typed, today, transactions, balances)
  return sum(accountIds.map((id) => written.get(id) ?? balanceAt(id, addDays(today, -1), transactions, balances)))
}

/**
 * An account whose empty opening the start's money reads as its whole history (WAR-2 in a running budget – D143; every
 * account, not only the cash – the user's answer of 23.12.2026, D161).
 */
export interface CashStartGap {
  accountId: string
  name: string
  /**
   * The name the proposal says: the account's own; an archived one whose name another account of the budget has too –
   * „Gotówka (zarchiwizowane)”.
   */
  label: string
  /** The account's kind – the cash's own words („Gotówka”, its ATM withdrawals). */
  kind: Account['kind']
  /** Archived – with the cash, an account the wizard before 1.27.1 read as 0 zł without writing it (the proposal says so). */
  archived: boolean
  /** What its operations before the budget's start add to the start's money (grosze, never 0). */
  before: number
  /** How many of its operations (a transfer's side on it – one) come before the start. */
  count: number
}

/**
 * WAR-2 in a budget started before 1.27.1 (D143, D161): every account of the budget (any kind, an archived one too – the
 * engine counts every account) without an opening balance in force today, whose operations before the budget's start the
 * engine adds to the start's money (`computeFleet` – an account without an opening counts its whole history): the cash's
 * ATM withdrawals the import writes as transfers to it (T422), an archived account's history (the wizard did not show it),
 * an account archived on the start's day and brought back, one added after the start. „Uruchom budżet” writes every
 * account's opening since (`startOpenings`, T928). An active account's gap may be its start's opening still on its way
 * (no wizard started without it – `missing`): the proposal's 0 zł gives way to it once it comes, whatever its day
 * (`laterOpening`, T989). One whose history before the start adds up to 0 – none (0 zł changes nothing). Empty – nothing to
 * propose: no start set (the wizard to come writes it), a start after today, every account with its opening.
 */
export function cashStartGaps(accounts: readonly Pick<Account, 'id' | 'name' | 'kind' | 'archived'>[], start: string | null, today: string, transactions: readonly Transaction[], balances: readonly Balance[]): CashStartGap[] {
  if (!start || start > today) return []
  const openings = openingsOf(balances, today)
  const without = accounts.filter((a) => !openings.has(a.id))
  if (!without.length) return []
  const ids = new Set(without.map((a) => a.id))
  const found = new Map<string, { before: number; count: number }>()
  for (const t of transactions)
    for (const [id, amount, date] of accountAmounts(t)) {
      // As the engine's start (`movedBeforeStart`): each side on its own account and day, before the start's day.
      if (!ids.has(id) || date >= start) continue
      const f = found.get(id) ?? { before: 0, count: 0 }
      f.before += amount
      f.count++
      found.set(id, f)
    }
  const named = (n: string) => n.trim().toLowerCase()
  const labelOf = (a: Pick<Account, 'id' | 'name' | 'archived'>) =>
    a.archived && accounts.some((o) => o.id !== a.id && named(o.name) === named(a.name)) ? `${a.name} (zarchiwizowane)` : a.name
  return without.flatMap((a) => {
    const f = found.get(a.id)
    return f && f.before !== 0 ? [{ accountId: a.id, name: a.name, label: labelOf(a), kind: a.kind, archived: a.archived, before: f.before, count: f.count }] : []
  })
}

export interface StartTargets {
  /** The shields' target: salaries × the setting (spec: 3). */
  shields: number | null
  /** The hull's target: months × the average costs (spec: 6). */
  hull: number | null
}

export function startTargets(salary: number | null, costs: number | null, layers: { shieldSalaries: number; hullMonths: number }): StartTargets {
  return {
    shields: salary != null && salary > 0 ? layers.shieldSalaries * salary : null,
    hull: costs != null && costs > 0 ? layers.hullMonths * costs : null
  }
}

/**
 * The money at the start split as a delivery would dock (D13, D70): the shields to their target, the hull to its, the
 * goals by priority (`goals` in that order, N7), the rest stays in the shields as „wolne do decyzji”.
 */
export function startSplit(
  total: number,
  targets: StartTargets,
  goals: ReadonlyArray<{ id: string; target: number }> = []
): { shields: number; hull: number; goals: Record<string, number>; free: number } {
  if (total <= 0) return { shields: total, hull: 0, goals: {}, free: 0 }
  const split = dockAmount(total, { shields: 0, hull: 0, goals: goals.map((g) => ({ id: g.id, amount: 0, target: g.target })) }, targets)
  return { shields: split.shields, hull: split.hull, goals: split.goals, free: split.free }
}

/**
 * A periodic fee the start finds (a container, or a proposal chosen in the wizard) with its payments – their days (each
 * the fee's amount then) or the payments – and its payment day (none: its latest payment's, T376); counted as the fees'
 * state counts it (`FeeDuesOf` – a variable bill too, F23).
 */
export type StartTankItem = FeeDuesOf & { key: string; paid: ReadonlyArray<string | { date: string; amount: number }> }

/** A proposal of the wizard's step 4 (D70, F23) as the start makes it a container. */
export type StartProposal = Pick<RecurringPayment, 'key' | 'label' | 'amount' | 'cycleMonths' | 'dueMonth' | 'dueDay' | 'schedule' | 'variable'>

/**
 * The periodic fees of the start (N-PC-7): the hold's containers (not archived) and the proposals chosen in step 4 – each
 * as the engine counts it after the start (AP-5, T393, przegląd 2 N3): a container whole – its amounts, calendar and life,
 * a bill of a varying amount (F23: any second payment of a window pays an older due), the month it came into the hold,
 * the dues settled outside the budget; a proposal as the container the start makes of it.
 */
export function startTankItems(containers: readonly Container[], chosen: readonly StartProposal[]): Array<Omit<StartTankItem, 'paid'> & { name: string }> {
  return [
    ...containers.filter((c) => !c.archived && c.cycleMonths > 1).map((c) => ({ ...c, key: c.id })),
    ...chosen
      .filter((p) => p.cycleMonths > 1)
      .map((p) => ({ key: p.key, name: p.label, amount: p.amount, cycleMonths: p.cycleMonths, dueMonth: p.dueMonth, dueDay: p.dueDay, schedule: p.schedule, variable: p.variable, archived: false, from: null, until: null }))
  ]
}

/**
 * The payments of each periodic fee before the start, as the engine and Ładownia will count them (AP-5, T345, T393 – the
 * one rule, `paymentsIndex`): a container's; a chosen proposal's – its payee's payments not linked yet from the 1st of the
 * month before the start's (T379), which the start links to it (`linkPayments`). Container id or proposal key → payments
 * by day.
 */
export function startPaidDays(
  transactions: readonly Transaction[],
  start: string,
  containers: ReadonlyArray<Pick<Container, 'id' | 'cycleMonths'>>,
  proposals: ReadonlyArray<{ key: string; label: string; cycleMonths: number }>
): Map<string, Linked[]> {
  const before = (list: readonly Linked[] | undefined): Linked[] => (list ?? []).filter((p) => p.date < start)
  const linked = paymentsIndex(transactions).byContainer
  const out = new Map<string, Linked[]>(containers.filter((c) => c.cycleMonths > 1).map((c) => [c.id, before(linked.get(c.id))] as const))
  const ids = new Set(containers.map((c) => c.id))
  for (const p of proposals) {
    if (p.cycleMonths <= 1) continue
    const found = unlinkedPayments(transactions, p.label, linkFromOf(start), ids).map((t) => ({ ...t, containerId: p.key }))
    out.set(p.key, before(paymentsIndex(found).byContainer.get(p.key)))
  }
  return out
}

/**
 * The tanks of the start's month as the engine fills them (N9, N-PC-7, AP-5): each fee's installment (`tankWant` – with
 * the money set in its tank at the start, `tanks`) and what the plan wants in the tank for the months of its cycle
 * before the start (`planAmount` – „do planu”). A cycle its payments before the start paid (`paidBeforeStart` – the
 * hold's rule, T135, T393 – `paid`) wants neither: its tank collects for the next one; a fee out of its life that month
 * neither.
 */
export function startTanks(items: readonly StartTankItem[], start: string, tanks: Readonly<Record<string, number>>): Array<{ key: string; installment: number; planAmount: number; paid: boolean }> {
  const month = monthOf(start)
  return items.map((item) => {
    if (!activeIn(item, month)) return { key: item.key, installment: 0, planAmount: 0, paid: false }
    const paidDues = paidBeforeStart(item, item.paid, start)
    const pos = cyclePosition(item, month)
    const paid = paidDues.has(pos.dueMonth)
    const planAmount = pos.index > 0 && !paid ? sum(sinkingSchedule(item.amount, pos.length).slice(0, pos.index)) : 0
    return { key: item.key, installment: tankWant(item, month, tanks[item.key] ?? 0, paidDues), planAmount, paid }
  })
}

/** What the start does to the layers on its day after the split (AP-25, AF-10): the rows of the wizard's step 6. */
export interface StartEffect {
  /** The shields right after the split (the money at the start of the day less the hull, the goals and the tanks). */
  split: number
  /** The first salary into the energy: its month's salary less what the month spent before the start (T45). */
  salary: SalaryPayment & { due: number }
  /** The household members' opening advances into their deposit (D81): from the shields, short – from the hull. */
  deposit: { amount: number; fromShields: number; fromHull: number }
  /** The shields and the hull after the start's moves – what the bridge shows after „Uruchom budżet”. */
  shields: number
  hull: number
  /** The shields after the start below the orders' minimum (`min`): the briefing's alarm from the first day. */
  belowMin: boolean
}

/**
 * The start's day as the engine runs it (`computeFleet`: the start's event with its salary, then the settlements' start
 * – D81): the money at the start of the day split (`total` – the opening balances, never the balances now with today's
 * operations – R-4), the first salary paid from the shields (short – from the hull, `paySalary`), the members' advances
 * drawn into their deposit (the engine's `drawShields`). `spentBefore` – `startMonthSpentOf`; `deposit` – the members'
 * opening advances.
 */
export function startEffect(o: { total: number; hull: number; goals: number; tanks: number; salary: number | null; spentBefore: number; deposit: number; min?: number | null }): StartEffect {
  const split = o.total - o.hull - o.goals - o.tanks
  const due = o.salary != null && o.salary > 0 ? Math.max(0, o.salary - o.spentBefore) : 0
  const pay = paySalary(due, split, o.hull)
  let shields = split - pay.fromShields
  let hull = o.hull - pay.fromHull
  const amount = Math.max(0, o.deposit)
  const fromShields = Math.min(amount, Math.max(0, shields))
  const fromHull = Math.min(amount - fromShields, Math.max(0, hull))
  hull -= fromHull
  shields -= amount - fromHull
  return { split, salary: { ...pay, due }, deposit: { amount, fromShields, fromHull }, shields, hull, belowMin: o.min != null && o.min > 0 && shields < o.min }
}

/**
 * The shields' minimum of the orders (D11 – as the engine's alarm counts it): `minShieldSalaries` salaries, never more
 * than the shields' target in salaries; null without a salary.
 */
export const shieldsMinimum = (salary: number | null, minShieldSalaries: number, shieldSalaries: number): number | null =>
  salary != null && salary > 0 ? Math.round(Math.min(minShieldSalaries, shieldSalaries) * salary) : null

/**
 * The envelopes' proposals fitted to the salary (AP-25, KR sp. 5): the averages of 3 months (T47) may ask more than the
 * salary of 6 months leaves after the cargo, the tanks and the envelopes typed by hand (`room`) – then each proposal
 * shrinks in proportion, down to whole tens of złoty, so the first month's plan never starts over the salary by itself.
 * What the tens leave stays unplanned (the loot). Proposals that fit come back as they are (`fitted` false) – also none
 * at all with nothing left (przegląd N5 9: nothing proposed is nothing made smaller).
 */
export function fitEnvelopes(proposals: Readonly<Record<string, number>>, room: number): { envelopes: Record<string, number>; fitted: boolean; asked: number } {
  const asked = sum(Object.values(proposals))
  const left = Math.max(0, room)
  if (asked <= left) return { envelopes: { ...proposals }, fitted: false, asked }
  const envelopes: Record<string, number> = {}
  for (const [id, limit] of Object.entries(proposals)) envelopes[id] = Math.floor((limit * left) / asked / ENVELOPE_STEP) * ENVELOPE_STEP
  return { envelopes, fitted: true, asked }
}
