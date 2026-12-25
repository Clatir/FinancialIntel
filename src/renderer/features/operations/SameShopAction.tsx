import { useMemo } from 'react'
import { cx } from '../../components/ui'
import { useOneClick } from '../../lib/oneClick'
import { useData, useFolderLocked } from '../../store/data'
import { useCategories } from './pickers'
import { QUEUE_CLICKS } from './queue'
import { sameShopOffer } from './sameShop'

/** „Ustaw też w N innych: <sklep>” (T998) under the category in the operation's editor and in a settled row of „Do uzupełnienia”. */
export function SameShopAction({ id, className = 'self-start', testId = 'operation-same-shop' }: { id: string; className?: string; testId?: string }) {
  const cats = useCategories()
  // What the offer reads – counted again only when it changes.
  const transactions = useData((s) => s.records.transactions)
  const drafts = useData((s) => s.drafts)
  const aliases = useData((s) => s.fi?.settings.import.aliases)
  const locked = useFolderLocked()
  // It comes where the category's button was: the guard of the row's buttons is its own too.
  const once = useOneClick(QUEUE_CLICKS)
  const offer = useMemo(() => sameShopOffer(id, cats), [id, cats, transactions, drafts, aliases, locked])
  if (!offer) return null
  return (
    <button
      type="button"
      className={cx('text-left text-[13px] text-accent hover:underline', className)}
      onClick={(e) => {
        e.stopPropagation()
        once(e, offer.run)
      }}
      title="Pozostałe operacje tego sklepu bez kategorii (cała historia) dostaną tę samą kategorię"
      data-testid={testId}
    >
      {offer.text}
    </button>
  )
}
