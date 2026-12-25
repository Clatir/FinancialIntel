import { useState } from 'react'
import { warsawNow } from '@shared/calc/dates'
import { signedPln } from '../../components/fields'
import { useOneClick } from '../../lib/oneClick'
import { confirmBalance, planToday } from './actions'

/** The clicks that write a confirmation – one guard for every row (`useOneClick`): a confirmed one leaves the list. */
export const BALANCE_CLICKS = 'balance-check'

export interface ConfirmToday {
  /** A difference waiting for the answer „are today's operations written?”; null = none. */
  ask: { amount: number; diff: number } | null
  /** The bank's balance now: confirmed at once when it matches (or sets the opening); a difference asks first (false – nothing written). */
  confirm: (amount: number) => boolean
  /** „Tak – zapisz korektę”: the difference as a correction to explain – another one by now asks again. */
  yes: () => boolean
  /** „Dopiszę i potwierdzę później” (or the typed balance changed): nothing written. */
  later: () => void
}

/**
 * „Inna kwota” of today (B83, doprecyzowuje T25): the bank's balance now is compared with the operations to the end of
 * the day – one confirmed before the day's expenses are written down (the evening's ritual) would add a wrong
 * correction. A difference asks first whether today's operations are all written. `onDone` – the balance written (the
 * typed value can go); until then it stays for the next „Potwierdź”.
 */
export function useConfirmToday(accountId: string, accountName: string, onDone?: () => void): ConfirmToday {
  const [ask, setAsk] = useState<{ amount: number; diff: number } | null>(null)
  /** `agreed` – the difference answered „Tak”: only that one is written without a question. */
  const settle = (amount: number, agreed?: number) => {
    const plan = planToday(accountId, amount)
    if (plan.kind === 'correction' && plan.diff !== agreed) {
      setAsk({ amount, diff: plan.diff })
      return false
    }
    setAsk(null)
    const done = confirmBalance(accountId, amount, warsawNow().date, accountName, plan)
    const written = !!done && done.kind !== 'before-opening'
    if (written) onDone?.()
    return written
  }
  return {
    ask,
    confirm: (amount) => settle(amount),
    yes: () => !!ask && settle(ask.amount, ask.diff),
    later: () => setAsk(null)
  }
}

/** The question of a difference (B83). */
export function ConfirmTodayAsk({ c }: { c: ConfirmToday }) {
  const once = useOneClick(BALANCE_CLICKS)
  if (!c.ask) return null
  return (
    <div className="flex w-full flex-wrap items-center gap-2 text-[12px]" data-testid="confirm-ask">
      <span className="text-warn" role="alert">
        Różnica {signedPln(c.ask.diff)} zł wobec operacji do końca dnia. Dzisiejsze operacje są już dopisane?
      </span>
      <button type="button" className="btn" onClick={(e) => once(e, c.yes)} data-testid="confirm-ask-yes">
        Tak – zapisz korektę
      </button>
      <button type="button" className="btn btn-ghost" onClick={c.later} data-testid="confirm-ask-later">
        Dopiszę i potwierdzę później
      </button>
    </div>
  )
}
