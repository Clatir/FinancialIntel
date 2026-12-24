import { useContext, useState } from 'react'
import { memberName } from '@shared/calc/household'
import { cashDebtOf } from '@shared/calc/repayments'
import { AmountAsk } from '../../components/AmountAsk'
import { amountsHidden, plnText } from '../../components/fields'
import { CompactContext, cx } from '../../components/ui'
import { useOneClick } from '../../lib/oneClick'
import { useData, useFolderLocked } from '../../store/data'
import { useDraft } from '../../store/drafts'
import { useFleet } from '../../store/fleet'
import { toast } from '../../store/ui'
import { openOperation } from '../operations/state'
import { repaysInCash, startRepayment } from '../radar/settlements'
import { repayDebtInCash, repayPartInCash, useMembers } from './actions'

/** The clicks that write money given back – one guard for every person (`useOneClick`): one with nothing left to pay leaves the list. */
const CASH_CLICKS = 'cash-repay'
const NONE_KEPT = {}

/**
 * A household member gave the money back by hand (A5) – the same buttons at the person on Pulpit, in Nadchodzące and on the
 * lists of matters: „Oddał(a) 480,00 zł gotówką” writes their whole debt at once, „Inna kwota…” takes one amount in place.
 * A debt that is not plain (`cashDebtOf`), a budget without an active cash account – the operation's editor, as before.
 * Nothing in a read-only folder.
 */
export function CashRepay({ memberId, testId }: { memberId: string; /** `<testId>-cash`, `-other`, `-amount`, `-confirm`; the editor's button `-repay`. */ testId: string }) {
  const compact = useContext(CompactContext)
  const members = useMembers()
  const accounts = useData((s) => s.fi?.settings.accounts)
  const kept = useData((s) => s.fi?.settings.import.notDuplicates ?? NONE_KEPT)
  const ledger = useFleet()?.household
  const locked = useFolderLocked()
  const once = useOneClick(CASH_CLICKS)
  const [typed, setTyped, clearTyped] = useDraft<number | null>(`cash-repay:${memberId}`, () => null)
  const [asked, setAsked] = useState(false)
  const [backByKey, setBackByKey] = useState(false)
  if (!accounts || !ledger || locked) return null
  const name = memberName(memberId, members)
  const cash = repaysInCash(accounts)
  const debt = cash ? cashDebtOf(ledger, memberId, kept) : null
  if (!debt)
    return (
      <button
        type="button"
        className="btn"
        onClick={() => startRepayment(memberId)}
        title={cash ? `Nowy wpływ od: ${name} na koncie gotówki – wpisz kwotę; edytor podpowie, które zakupy spłaca` : `Nowy wpływ od: ${name} – wpisz kwotę i konto; edytor podpowie, które zakupy spłaca`}
        data-testid={`${testId}-repay`}
      >
        {repayLabel(cash)}
      </button>
    )
  const back = () => {
    clearTyped()
    setAsked(false)
  }
  if (asked || typed != null)
    return (
      <div className={compact ? 'w-full' : 'w-fit'}>
        <AmountAsk
          value={typed}
          onChange={setTyped}
          onSubmit={(amount) => {
            if (amount <= 0) {
              toast('Wpisz kwotę większą od zera.', 'info')
              return false
            }
            const done = repayPartInCash(memberId, amount)
            if (!done) return false
            back()
            // Money beyond the debt of a person „pytaj”: the editor asks whether it is an advance or income.
            const t = done.ask ? useData.getState().records.transactions[done.id]?.record : undefined
            if (t) openOperation(t)
            return true
          }}
          onBack={(byKey) => {
            back()
            setBackByKey(byKey)
          }}
          submit="Zapisz"
          enter="Enter zapisuje"
          beside
          title={`Wpływ od: ${name} na konto gotówki`}
          label={`Kwota oddana gotówką: ${name}`}
          placeholder="kwota"
          autoFocus={asked}
          group={CASH_CLICKS}
          testId={testId}
        />
      </div>
    )
  const whole = amountsHidden() ? 'Oddał(a) całość gotówką' : `Oddał(a) ${plnText(debt.amount)} zł gotówką`
  return (
    <div className={cx('flex flex-wrap gap-2', compact && 'w-full')}>
      <button
        type="button"
        className={cx('btn justify-center border-accent font-semibold text-accent', compact && 'flex-1')}
        onClick={(e) => once(e, () => repayDebtInCash(memberId, debt.amount) != null)}
        aria-label={`${whole}: ${name}`}
        title="Wpływ na konto gotówki, od razu połączony z zakupami tej osoby"
        data-testid={`${testId}-cash`}
      >
        {whole}
      </button>
      <button type="button" className="btn justify-center" autoFocus={backByKey} onClick={() => setAsked(true)} aria-label={`Inna kwota: ${name}`} data-testid={`${testId}-other`}>
        Inna kwota…
      </button>
    </div>
  )
}

/** The editor's button: onto the cash account when the budget has one (D83). */
export const repayLabel = (cash: boolean) => (cash ? 'Oddał(a) gotówką…' : 'Oddał(a)…')
