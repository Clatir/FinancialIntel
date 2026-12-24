/**
 * What of a household member's money in the open file is beyond what they owe (T996) – all „zaliczka czy przychód?” is
 * about: with nothing left either answer writes the same money. Counted as the import will write it (`buildImport`) and the
 * ledger read it (`householdOf`), never „the debt less the sum”: the ledger goes by days, so money from before the purchase
 * repays nothing of it, however much they owe today. Pure.
 */
import { householdOf, type FleetInput } from '../calc/fleet'
import { incomeShares, payerOf, settlesHousehold } from '../calc/household'
import { newId } from '../ids'
import type { Transaction } from '../schema/records'
import { buildImport, createsRow, rowDecision, type Choice, type ImportChoices, type ImportGroup, type ImportPlan, type RowPlan, type SharesSpread } from './reconcile'

/** The operations of the household, all its ledger reads (W27) – once per list. */
const ofHousehold = new WeakMap<readonly Transaction[], Transaction[]>()
function householdIn(transactions: readonly Transaction[]): Transaction[] {
  let list = ofHousehold.get(transactions)
  if (!list) ofHousehold.set(transactions, (list = transactions.filter(settlesHousehold)))
  return list
}

/** Does the row change an operation of the household the budget has: joined, settled, moved, its copy removed? */
const changesHousehold = (p: RowPlan): boolean =>
  p.status === 'new' || p.status === 'deleted' ? false : p.status === 'maybe' ? !!p.join && settlesHousehold(p.join.tx) : settlesHousehold(p.tx) || (p.status === 'known' && !!p.copy && settlesHousehold(p.copy.tx))

/**
 * The rest of each new row of a member's money (by its key; grosze): what the ledger gives their advance or my income of
 * it, the parts of others aside. A row the ledger does not count (before its account's opening balance) – all of it.
 * `groups` – the plan's (`importGroups`), `spread` – the parts of others as the import writes them (`rowShares`).
 */
export function memberRests(
  plan: ImportPlan,
  choices: ImportChoices,
  groups: readonly ImportGroup[],
  spread: SharesSpread,
  input: Pick<FleetInput, 'settings' | 'balances' | 'transactions'>,
  { today, now }: { today: string; now: string }
): Map<string, number> {
  const themeOf = new Map(groups.map((g) => [g.group, g.theme]))
  const rows: RowPlan[] = []
  // Each row's decision as its own: the rows left out (most of a file) may be what its group's theme comes from.
  const decided: Record<string, Choice> = {}
  for (const p of plan.rows) {
    if (createsRow(p, choices)) {
      const { c } = rowDecision(p, choices, themeOf)
      if (c.kind === 'expense' ? !c.refundable && !c.share : c.kind !== 'income' || !c.household) continue
      decided[p.key] = c
    } else if (!changesHousehold(p)) continue
    rows.push(p)
  }
  const { create, update, remove } = buildImport(
    { ...plan, rows, vanished: plan.vanished.filter(settlesHousehold) },
    { ...choices, themes: {}, groups: {}, rows: decided },
    { now, makeId: newId, rules: [], spread }
  )
  const changed = new Set([...remove, ...update.map((t) => t.id)])
  const transactions = [...householdIn(input.transactions).filter((t) => !changed.has(t.id)), ...update, ...create]
  const ledger = householdOf({ ...input, transactions }, today, create.reduce((last, t) => (t.date > last ? t.date : last), today))
  const out = new Map<string, number>()
  for (const t of create) {
    const payer = payerOf(t)
    if (!payer) continue
    const flow = ledger.byTx.get(t.id)?.find((f) => f.memberId === payer)
    out.set(t.bank!.key, flow ? flow.income + flow.advance : (incomeShares(t).find((s) => s.line === undefined)?.amount ?? 0))
  }
  return out
}
