/**
 * The payee of a fixed fee added without one (A4, D167): the name typed told nobody of the history, so the first payment
 * of the file that looks like the fee's asks – the same amount in the window of an unpaid due, nothing else known of it.
 * „Tak” – the payment is the fee's and the fee remembers its payee; „Nie” – never asked again of the two. Nothing is
 * guessed: each fee and each payee is in one question at most, the nearest due first. What the import knows already goes
 * first – a fee with its payee (`classifyRow`), an entry typed by hand (`feePairs`): their rows are not new ones here. Pure.
 */
import { closedOnceLinked, feeDayOf, feeDuesOf, paymentsIndex } from '../calc/cargoStatus'
import { daysBetween, monthOf } from '../calc/dates'
import { amountIn } from '../calc/fleet'
import type { Transaction } from '../schema/records'
import { brandOf } from './brands'
import { inUse, tellsWho } from './classify'
import type { CategoryIndex } from '../calc/operations'
import type { Fees } from './fees'
import { counterpartyKey } from './names'
import type { ImportChoices, ImportPlan, NewRow, RowPlan } from './reconcile'

export interface PayeeAsk {
  /** The fee and the payee as one key (`feePayeeKey`): of the answer, and of „Nie” kept in `notDuplicates`. */
  id: string
  containerId: string
  /** The fee's name. */
  name: string
  /** The payee as the bank writes it – what the fee remembers. */
  payee: string
  /** The payment's amount (grosze, below zero). */
  amount: number
  /** The day of the due it is nearest to. */
  due: string
  /** The rows of the file it pays (`RowPlan.key`): one per due – most often one. */
  keys: string[]
}

/** The key of a fee and a payee: „Nie” said to them (`settings.import.notDuplicates`; its prefix in `REPORT_KEY_PREFIXES`). */
export const feePayeeKey = (containerId: string, payee: string): string => `feePayee:${containerId}:${counterpartyKey(payee).slice(0, 200)}`

/** The payee of a row, as `classifyRow` looks a fee up by it. */
const payeeOf = (p: NewRow): string => p.row.counterparty || p.row.title

/** Money out of my own that nothing took yet, under a name which tells whose it is. */
const waits = (p: RowPlan): p is NewRow => {
  if (p.status !== 'new' || p.direction !== 'out') return false
  const d = p.decision
  if (d.kind !== 'expense' || d.containerId || d.refundable || d.share) return false
  const payee = payeeOf(p)
  return !!counterpartyKey(payee) && tellsWho({ counterparty: payee }, brandOf(payee))
}

export interface PayeeAsksInput {
  plan: ImportPlan | null
  /** The budget's fixed fees (none a newer version wrote – its payee could not be kept). */
  fees: Fees
  transactions: readonly Transaction[]
  today: string
  /** Was a pair said „Nie” to before (`feePayeeKey`)? */
  refused?: (id: string) => boolean
}

/** A row and the unpaid due it would pay. */
interface Paying {
  p: NewRow
  month: string
  due: string
  days: number
}

export function payeeAsks({ plan, fees, transactions, today, refused }: PayeeAsksInput): PayeeAsk[] {
  const lacking = plan ? fees.containers.filter((c) => !c.archived && !c.loanId && c.amount > 0 && !c.counterparty.trim()) : []
  const rows = lacking.length ? plan!.rows.filter(waits) : []
  if (!rows.length) return []
  const month = monthOf(today)
  const found: Array<PayeeAsk & { days: number; payeeKey: string }> = []
  for (const c of lacking) {
    const linked = paymentsIndex(transactions).byContainer.get(c.id) ?? []
    const { dues, followed } = feeDuesOf(c, linked, feeDayOf(c, linked, month), { start: fees.start, month })
    // By the payee: of each unpaid due the row nearest to its day.
    const byPayee = new Map<string, Map<string, Paying>>()
    for (const p of rows) {
      const day = p.row.date
      const i = dues.findLastIndex((d) => d.from <= day)
      const due = dues[i]
      // The last one only bounds the one before.
      if (!due || i === dues.length - 1 || due.payments.length || !followed(due, day) || amountIn(c, due.month) !== -p.row.amount) continue
      const payeeKey = counterpartyKey(payeeOf(p))
      let ofPayee = byPayee.get(payeeKey)
      if (!ofPayee) byPayee.set(payeeKey, (ofPayee = new Map()))
      const days = Math.abs(daysBetween(due.date, day))
      const there = ofPayee.get(due.month)
      if (!there || days < there.days) ofPayee.set(due.month, { p, month: due.month, due: due.date, days })
    }
    /** What the rows close once „Tak” made them the fee's payments – its payment day counted from them too. */
    const closedBy = (list: readonly Paying[]) => closedOnceLinked(c, linked, list.map(({ p }) => ({ id: p.key, date: p.row.date, amount: -p.row.amount, accountId: '' })), { today, start: fees.start })
    const stay = (list: readonly Paying[]) => {
      const closed = closedBy(list)
      return !!closed && list.every((x) => closed.has(x.month))
    }
    for (const [payeeKey, ofPayee] of byPayee) {
      const all = [...ofPayee.values()]
      // Only the rows whose dues are paid then: all of them, else one by one, the oldest due first.
      let taken = stay(all) ? all : [...all].sort((a, b) => (a.month < b.month ? -1 : 1)).reduce<Paying[]>((kept, x) => (stay([...kept, x]) ? [...kept, x] : kept), [])
      if (!taken.length) {
        // The payee pays on quite another day: the nearest row still asks, with the due it does pay.
        const nearest = all.reduce((a, b) => (b.days < a.days ? b : a))
        const due = [...(closedBy([nearest])?.values() ?? [])].at(-1)
        if (!due) continue
        taken = [{ ...nearest, due }]
      }
      const nearest = taken.reduce((a, b) => (b.days < a.days ? b : a))
      const payee = payeeOf(nearest.p).slice(0, 300)
      const id = feePayeeKey(c.id, payee)
      if (refused?.(id)) continue
      found.push({ id, containerId: c.id, name: c.name, payee, amount: nearest.p.row.amount, due: nearest.due, keys: taken.map((x) => x.p.key), days: nearest.days, payeeKey })
    }
  }
  found.sort((a, b) => a.days - b.days || (a.due < b.due ? -1 : a.due > b.due ? 1 : 0) || a.name.localeCompare(b.name) || a.payee.localeCompare(b.payee))
  const fee = new Set<string>()
  const payees = new Set<string>()
  const out: PayeeAsk[] = []
  for (const { days: _days, payeeKey, ...ask } of found) {
    if (fee.has(ask.containerId) || payees.has(payeeKey)) continue
    fee.add(ask.containerId)
    payees.add(payeeKey)
    out.push(ask)
  }
  return out
}

/** The fee a row was said „Tak” to: linked by the import, its category – the fee's, unless the row has one of its own (`buildImport`). */
export interface FeeLink {
  containerId: string
  categoryId: string | null
}

/** The rows said „Tak” to, by their key. */
export function feeLinks(asks: readonly PayeeAsk[], choices: Pick<ImportChoices, 'fees'>, fees: Pick<Fees, 'containers'>, categories: CategoryIndex): Map<string, FeeLink> {
  const out = new Map<string, FeeLink>()
  for (const a of asks) {
    if (choices.fees?.[a.id] !== true) continue
    const own = fees.containers.find((c) => c.id === a.containerId)?.categoryId ?? null
    for (const key of a.keys) out.set(key, { containerId: a.containerId, categoryId: inUse(own, categories) ? own : null })
  }
  return out
}

/** The payees the fees remember from this import: of „Tak” with a payment the import made the fee's (none of one left out of it). */
export const payeesLearned = (asks: readonly PayeeAsk[], choices: Pick<ImportChoices, 'fees'>, created: readonly Transaction[]): PayeeAsk[] =>
  asks.filter((a) => choices.fees?.[a.id] === true && created.some((t) => t.containerId === a.containerId && !!t.bank && a.keys.includes(t.bank.key)))
