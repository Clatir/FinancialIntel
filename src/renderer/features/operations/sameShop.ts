/**
 * „Ustaw też w N innych: <sklep>” (D3, T998): once an expense has its category, the other ones of its shop still without
 * one take it at one click – a bulk change (`applyBulk`) with its „Cofnij”. The editor's button and the queue „bez
 * kategorii”, where the editor goes on to the next operation at once (UX-15) and only its toast can offer it.
 */
import type { CategoryIndex } from '@shared/calc/operations'
import { inUse } from '@shared/import/classify'
import { brandTargetOf, hasOneCategory, sameShopWaiting } from '@shared/operationsView'
import { listOf, useData } from '../../store/data'
import { plural } from '../../lib/format'
import { bankNameOf } from '../import/rules'
import { applyBulk, bulkPlanOf } from './state'

export interface SameShopOffer {
  /** The other operations that take the category. */
  n: number
  text: string
  run: () => void
}

/** What the shop's others can be given from the operation `id`; null – nothing to offer. */
export function sameShopOffer(id: string, cats: CategoryIndex): SameShopOffer | null {
  const { records, drafts, fi, status, switching } = useData.getState()
  const entry = records.transactions[id]
  if (!entry || entry.readOnly || drafts[id] || status?.readOnly || switching) return null
  const t = entry.record
  // A payment of a fixed cost says nothing of its shop (as in the import's history).
  if (!hasOneCategory(t) || t.containerId || !inUse(t.categoryId, cats)) return null
  const aliases = fi?.settings.import.aliases
  const others = sameShopWaiting(t, listOf(records.transactions), aliases)
  if (!others.length) return null
  const plan = bulkPlanOf(
    others.map((x) => x.id),
    { kind: 'category', categoryId: t.categoryId }
  )
  const n = plan.before.length
  if (!n) return null
  const shop = brandTargetOf(t, aliases).brand.brand?.label ?? (t.counterparty.trim() || bankNameOf(t))
  const what = `„${cats.label(t.categoryId)}”`
  return { n, text: `Ustaw też w ${n} ${plural(n, 'innej', 'innych', 'innych')}: ${shop}`, run: () => void applyBulk(plan, what, { keepTicked: true }) }
}
