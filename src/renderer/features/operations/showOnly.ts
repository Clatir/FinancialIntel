/** „Pokaż tylko: Jedzenie” / „Pokaż tylko: Lidl” (O4, T1044): what the list can be narrowed to from one of its operations. */
import type { CategoryIndex } from '@shared/calc/operations'
import type { BrandAliases } from '@shared/import/aliases'
import { brandTargetOf, hasOneCategory, noNarrowing, type OperationsFilter } from '@shared/operationsView'
import type { Transaction } from '@shared/schema'
import { bankNameOf } from '../import/rules'

export interface ShowOnly {
  by: 'category' | 'shop'
  name: string
  /** For `showFilter`: the other filters off, the period of the list stays. */
  filter: Partial<OperationsFilter>
}

/** Its main category (with the subcategories, as the filter takes them) and its shop – those it has. */
export function showOnlyOf(t: Transaction, cats: CategoryIndex, aliases?: BrandAliases): ShowOnly[] {
  const out: ShowOnly[] = []
  const main = hasOneCategory(t) ? cats.mainOf(t.categoryId) : undefined
  if (main) out.push({ by: 'category', name: main.name, filter: { ...noNarrowing(), categories: [main.id] } })
  const { brand } = brandTargetOf(t, aliases)
  const name = brand.brand?.label ?? (t.counterparty.trim() || bankNameOf(t))
  if (name && brand.key) out.push({ by: 'shop', name, filter: { ...noNarrowing(), brands: [brand.key] } })
  return out
}
