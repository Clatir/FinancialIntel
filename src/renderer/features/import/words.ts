/** The import's words and small formats shared by its screens: the short list (`TodoList`) and the file's details (`ImportPage`). */
import type { DecisionSource } from '@shared/import/classify'
import { memberName } from '@shared/calc/household'
import type { Choice } from '@shared/import/reconcile'
import { TX_KIND_LABEL, type HouseholdMember, type TxKind } from '@shared/schema'
import { plnText } from '../../components/fields'
import { useData } from '../../store/data'
import { useMachine } from '../../store/machine'
import { countLabel } from '../../lib/format'
import { financeLabelInline } from '../household/financeWords'
import { shareNames } from '../household/ShareEditor'
import { MEMBER_MONEY_TEXT, memberMoneyOf, type LoanPick } from './options'

export const day = (d: string) => `${d.slice(8, 10)}.${d.slice(5, 7)}`
export const fullDay = (d: string) => `${d.slice(8, 10)}.${d.slice(5, 7)}.${d.slice(0, 4)}`
/** „19.12” – or „19.12–22.12”. */
export const daySpan = (from: string, to: string) => (from === to ? day(from) : `${day(from)}–${day(to)}`)
export const operations = (n: number) => countLabel(n, 'operacja', 'operacje', 'operacji')

/** The mask of the amounts (Ctrl+$) is read while a row renders – a row in `memo` follows the switch by itself. */
export const useAmountsSwitch = () => useMachine((s) => s.prefs.hideAmounts)

export const SOURCE_LABEL: Record<DecisionSource, string> = { rule: 'reguła', builtin: 'rozpoznane', history: 'jak ostatnio', brand: 'sieć', keyword: 'słowo kluczowe', none: 'do decyzji' }

/** No decision of the user yet: an expense, money in – nothing more. */
export const nothing = (direction: 'in' | 'out'): Choice => ({ kind: direction === 'out' ? 'expense' : 'income', categoryId: null, refundable: false, household: false, memberId: null, advance: false, counterAccountId: null })

/** What a decision is, in a few words (a theme's name – `title` capitalized; a matched row's preview). */
export function choiceText(c: Choice, direction: 'in' | 'out', catLabel: (id: string | null) => string, members: readonly Pick<HouseholdMember, 'id' | 'name'>[], loans: readonly LoanPick[], title = false): string {
  if (c.kind === 'expense') {
    const cat = catLabel(c.categoryId) || 'bez kategorii'
    // Who (D80, D83): a member, their gift, several people; a product return – for whom (B40).
    const who = c.refundable ? (direction === 'in' ? `dla: ${memberName(c.memberId, members)}` : financeLabelInline(!!c.gift, memberName(c.memberId, members))) : c.share ? `wspólnie: ${shareNames(c.share, members)}` : ''
    if (direction === 'in') return `${title ? 'Zwroty' : 'zwrot towaru'}${who ? ` ${who}` : ''} · ${cat}`
    return who ? `${title ? who.charAt(0).toUpperCase() + who.slice(1) : who} · ${cat}` : cat
  }
  const text = (() => {
    if (c.kind === 'income') {
      const shares = c.household ? (c.shares ?? []).filter((s) => s.amount > 0 && !s.loanId) : []
      const via = shares.length ? ` (w tym za: ${shares.map((s) => `${memberName(s.memberId, members)} ${plnText(s.amount)} zł`).join(', ')})` : ''
      // Its parts repaying a loan (D100), of any income.
      const toLoans = (c.shares ?? []).filter((s) => s.amount > 0 && s.loanId)
      const loanText = toLoans.length ? ` (w tym spłata pożyczki: ${toLoans.map((s) => `${loans.find((l) => l.id === s.loanId)?.name ?? 'pożyczka'} ${plnText(s.amount)} zł`).join(', ')})` : ''
      // The list's name of the choice (AP-4: one name in the import).
      return `${c.household ? `od domownika: ${memberName(c.memberId, members)} – ${MEMBER_MONEY_TEXT[memberMoneyOf(c)]}${via}` : title ? 'wpływy (przychód)' : 'wpływ (przychód)'}${loanText}`
    }
    if (c.kind === 'transfer') {
      // To / from another account of the budget (F10): its name.
      const account = c.counterAccountId ? (useData.getState().fi?.settings.accounts.find((a) => a.id === c.counterAccountId)?.name ?? 'konto spoza listy') : null
      const own = title ? 'przelewy własne' : 'przelew własny'
      return account ? `${own} ${direction === 'out' ? '→' : '←'} ${account}` : own
    }
    if (c.kind === 'trading') return direction === 'out' ? 'XTB – dopłata do konta tradingowego' : 'XTB – wypłata z konta tradingowego'
    if (c.kind === 'loan') {
      const loan = c.loanId ? loans.find((l) => l.id === c.loanId) : undefined
      return loan ? `${direction === 'in' ? 'zwrot pożyczki' : 'pożyczka'}: ${loan.name}` : title ? 'pożyczki' : 'pożyczka'
    }
    if (c.kind === 'tax') return 'podatek PIT-38'
    return TX_KIND_LABEL[c.kind as TxKind] ?? c.kind
  })()
  return title ? text.charAt(0).toUpperCase() + text.slice(1) : text
}
