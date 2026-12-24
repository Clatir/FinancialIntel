/**
 * The officer's knowledge of the budget's brands (F8): computed once per change of the operations or the merged names
 * (W15), for the quick entry and the operation's editor.
 */
import { warsawNow } from '@shared/calc/dates'
import { buildHintIndex, officerData, type HintIndex, type OfficerData } from '@shared/import/officer'
import { listOf, useData } from './data'

let memo: { map: object; aliases: object | undefined; data: OfficerData } | null = null

export function officerNow(): OfficerData {
  const s = useData.getState()
  const map = s.records.transactions
  const aliases = s.fi?.settings.import.aliases
  if (memo?.map === map && memo.aliases === aliases) return memo.data
  memo = { map, aliases, data: officerData(listOf(map), aliases ?? {}) }
  return memo.data
}

let hintMemo: { map: object; aliases: object | undefined; today: string; index: HintIndex } | null = null

/** The index `categoryHints` read (D3, T993): once per change of the operations or the merged names, and per day. */
export function hintIndexNow(): HintIndex {
  const s = useData.getState()
  const map = s.records.transactions
  const aliases = s.fi?.settings.import.aliases
  const today = warsawNow().date
  if (hintMemo?.map === map && hintMemo.aliases === aliases && hintMemo.today === today) return hintMemo.index
  hintMemo = { map, aliases, today, index: buildHintIndex(listOf(map), aliases ?? {}, today) }
  return hintMemo.index
}
