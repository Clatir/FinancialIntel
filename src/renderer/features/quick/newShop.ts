/** The categories offered to a shop that has none yet (W2, „Nowy sklep: wybierz kategorię”): `categoryHints` over the quick window's lists. */
import type { QuickData } from '@shared/api'
import { categoryIndex, type CategoryIndex } from '@shared/calc/operations'
import { categoryHints, type HintIndex } from '@shared/import/officer'
import type { Category } from '@shared/schema'

export const NEW_SHOP_CATEGORIES = 4

export interface CategoryOffer {
  id: string
  /** The category's own name („na mieście”). */
  name: string
  /** With its main one („Jedzenie · na mieście”). */
  label: string
}

const SEP = ' · '
const own = (label: string) => label.slice(label.lastIndexOf(SEP) + (label.includes(SEP) ? SEP.length : 0))

const indexes = new WeakMap<QuickData['categories'], CategoryIndex>()
/** The window has the categories in use, in their tree's order – as much of the tree as the hints read. */
function indexOf(categories: QuickData['categories']): CategoryIndex {
  let index = indexes.get(categories)
  if (!index) indexes.set(categories, (index = categoryIndex(categories.map((c) => ({ id: c.id, name: own(c.label), parentId: c.mainId === c.id ? null : c.mainId, archived: false }) as Category))))
  return index
}

type Lists = Pick<QuickData, 'categories' | 'frequentCategories' | 'rules' | 'aliases'>

/** Up to four: what the name says of itself (a rule, a word – „pizzeria”), then the ones used most often. */
export function newShopCategories(e: { counterparty: string; title?: string; amount: number }, data: Lists): CategoryOffer[] {
  // The shop's own history gives a category by itself (`shopHint`) – here there is none.
  const index: HintIndex = { history: { out: new Map(), in: new Map() }, frequent: { out: data.frequentCategories ?? [], in: [] } }
  const labels = new Map(data.categories.map((c) => [c.id, c.label]))
  return categoryHints({ counterparty: e.counterparty, title: e.title, amount: e.amount ? -e.amount : null }, index, { rules: data.rules, aliases: data.aliases, categories: indexOf(data.categories) }, NEW_SHOP_CATEGORIES).map(
    ({ categoryId: id }) => ({ id, name: own(labels.get(id) ?? ''), label: labels.get(id) ?? '' })
  )
}
