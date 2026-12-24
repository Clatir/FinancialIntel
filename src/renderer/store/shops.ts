/**
 * The shops as the entries read them (D167): one index per change of the operations (as the sensors see them – a note typed
 * counts nothing) – for the quick entry, the editor of a new operation and „Plan czy impuls?”.
 */
import { warsawNow } from '@shared/calc/dates'
import { shopFacts, shopIndex, unusualIn, withTypedNames, type ShopFacts, type ShopIndex, type ShopKnowledge, type Unusual } from '@shared/calc/shops'
import type { BrandAliases } from '@shared/import/aliases'
import type { OfficerData } from '@shared/import/officer'
import { sensorTransactions } from '../features/sensors/inputs'
import { useData } from './data'
import { officerNow } from './officer'

const NO_ALIASES: BrandAliases = {}
const NO_ACCOUNTS: string[] = []

const read = () => {
  const s = useData.getState()
  return { transactions: sensorTransactions(s.records.transactions), aliases: s.fi?.settings.import.aliases ?? NO_ALIASES, settings: s.fi?.settings }
}

let namesMemo: { of: object; index: object; lastByBrand: OfficerData['lastByBrand'] } | null = null

/** What the shops are known by now: the category used last with each (the typed names too), the account, what is usual. */
export function shopsNow(): ShopFacts & Pick<ShopKnowledge, 'lastByBrand'> & { index: ShopIndex } {
  const { transactions, aliases, settings } = read()
  const open = settings?.accounts.filter((a) => !a.archived).map((a) => a.id) ?? NO_ACCOUNTS
  const index = shopIndex(transactions, aliases)
  const of = officerNow().lastByBrand
  if (namesMemo?.of !== of || namesMemo.index !== index) namesMemo = { of, index, lastByBrand: withTypedNames(of, index) }
  return { ...shopFacts(transactions, aliases, warsawNow().date, open), lastByBrand: namesMemo.lastByBrand, index }
}

/** What an entry's shop is known by (`shopHint`): `facts` – the shops as they were when the entry began, the rest as it is now. */
export function shopKnowledge(facts: Pick<ShopKnowledge, 'lastByBrand' | 'accounts'>): ShopKnowledge {
  const s = useData.getState().fi?.settings
  const usable = new Set(s?.categories.filter((c) => !c.archived).map((c) => c.id))
  return { ...facts, rules: s?.import.rules ?? [], aliases: s?.import.aliases ?? NO_ALIASES, members: s?.household.members.filter((m) => !m.archived) ?? [], usable: (id) => usable.has(id) }
}

/** Is an operation unlike the other purchases at its shop (P3) – the same function until the operations change for the sensors. */
export function useUnusual(): Unusual {
  const map = useData((s) => s.records.transactions)
  const aliases = useData((s) => s.fi?.settings.import.aliases) ?? NO_ALIASES
  return unusualIn(sensorTransactions(map), aliases)
}
