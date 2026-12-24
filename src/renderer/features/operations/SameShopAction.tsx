import { useMemo } from 'react'
import { useData, useFolderLocked } from '../../store/data'
import { useCategories } from './pickers'
import { sameShopOffer } from './sameShop'

/** „Ustaw też w N innych: <sklep>” under the category in the operation's editor (T998). */
export function SameShopAction({ id }: { id: string }) {
  const cats = useCategories()
  // What the offer reads – counted again only when it changes.
  const transactions = useData((s) => s.records.transactions)
  const drafts = useData((s) => s.drafts)
  const aliases = useData((s) => s.fi?.settings.import.aliases)
  const locked = useFolderLocked()
  const offer = useMemo(() => sameShopOffer(id, cats), [id, cats, transactions, drafts, aliases, locked])
  if (!offer) return null
  return (
    <button
      type="button"
      className="self-start text-left text-[13px] text-accent hover:underline"
      onClick={offer.run}
      title="Pozostałe operacje tego sklepu bez kategorii (cała historia) dostaną tę samą kategorię"
      data-testid="operation-same-shop"
    >
      {offer.text}
    </button>
  )
}
