import { useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { AmountAsk } from '../../components/AmountAsk'
import { amountsHidden, plnText } from '../../components/fields'
import { CompactContext, cx } from '../../components/ui'
import { useOneClick } from '../../lib/oneClick'
import { useData, useLockedReason } from '../../store/data'
import { useDraft } from '../../store/drafts'
import { useFleet } from '../../store/fleet'
import { confirmShown } from './actions'
import { BALANCE_CLICKS, ConfirmTodayAsk, useConfirmToday } from './ConfirmToday'

/**
 * One account's balance compared with the bank (W8) – the same row on the list of matters (Pulpit, „Do zrobienia”), after
 * an import and in Ustawienia → Konta: „Zgadza się” confirms the amount shown, „Inna kwota” takes the bank's in place (a
 * difference asks first – `ConfirmTodayAsk`). An account without an opening balance – the field alone. No padding or line
 * of its own: the list around it draws them.
 */
export function BalanceCheck({
  accountId,
  testId,
  bare = false,
  place,
  mark
}: {
  accountId: string
  /** The screen's prefix: `<testId>-now`, `-match`, `-other`, `-amount`, `-confirm`, `-word`. */
  testId: string
  /** Without the account's name – the row around it says it. */
  bare?: boolean
  /**
   * On the list of matters: its narrow card (as on the phone: the buttons under the text, over the width) or its page
   * (the buttons at the right). The phone has one look for all.
   */
  place?: 'card' | 'page'
  /** Before the name: the list's level dot. */
  mark?: ReactNode
}) {
  const compact = useContext(CompactContext)
  const stacked = compact || place === 'card'
  const line = place === 'page' && !compact
  const account = useData((s) => s.fi?.settings.accounts.find((a) => a.id === accountId))
  const at = useFleet()?.accounts.find((a) => a.id === accountId)
  const locked = useLockedReason()
  const once = useOneClick(BALANCE_CLICKS)
  // Typed from the bank and not confirmed yet (AP-8): the same on every screen, there after another one and back.
  const [typed, setTyped, clearTyped] = useDraft<number | null>(`account-bank:${accountId}`, () => null)
  const [asked, setAsked] = useState(false)
  const [backByKey, setBackByKey] = useState(false)
  const shown = at?.opening ? at.balance : null
  const changed = useChangedBalance(shown, compact)
  const check = useConfirmToday(accountId, account?.name ?? '', () => {
    clearTyped()
    setAsked(false)
    changed.clear()
  })
  if (!account || !at) return null
  const cash = account.kind === 'cash'
  const hidden = amountsHidden()
  const agree = () => {
    if (shown == null) return false
    const written = changed.unseen() ? 'changed' : confirmShown(accountId, shown, account.name)
    if (written === 'changed') changed.refuse(shown)
    if (written === 'done') changed.clear()
    // Refused – a click used all the same: the double click's second one would confirm the new amount.
    return written !== 'no'
  }
  const asking = shown == null || asked || typed != null
  const actions = asking ? (
    <AmountAsk
      value={typed}
      onChange={setTyped}
      // The question was about the balance typed before.
      onTyping={check.later}
      onSubmit={check.confirm}
      onBack={
        shown == null
          ? undefined
          : (byKey) => {
              clearTyped()
              check.later()
              setAsked(false)
              setBackByKey(byKey)
            }
      }
      submit={shown == null ? 'Ustaw saldo' : 'Potwierdź'}
      enter={shown == null ? 'Enter ustawia' : 'Enter potwierdza'}
      beside={bare}
      title={locked ?? (shown == null ? 'Saldo otwarcia zostanie wyliczone z tej kwoty i operacji' : undefined)}
      label={`Saldo ${account.name} ${cash ? 'policzone' : 'z banku'}`}
      placeholder={cash ? 'policzone' : 'saldo z banku'}
      allowNegative
      autoFocus={asked}
      disabled={!!locked}
      group={BALANCE_CLICKS}
      testId={testId}
    />
  ) : (
    <div className={stacked ? cx('grid grid-cols-2', compact ? 'gap-2' : 'gap-1.5') : 'flex gap-2'}>
      <button
        type="button"
        className="btn justify-center border-accent font-semibold text-accent"
        disabled={!!locked || hidden}
        title={locked ?? undefined}
        aria-label={`Zgadza się: ${account.name}`}
        onClick={(e) => once(e, agree)}
        data-testid={`${testId}-match`}
      >
        Zgadza się
      </button>
      <button
        type="button"
        className="btn justify-center"
        disabled={!!locked}
        title={locked ?? undefined}
        aria-label={`Inna kwota: ${account.name}`}
        autoFocus={backByKey}
        onClick={() => setAsked(true)}
        data-testid={`${testId}-other`}
      >
        Inna kwota
      </button>
    </div>
  )
  const label = <span className="min-w-0 text-muted">{shown == null ? `brak salda otwarcia – wpisz ${cash ? 'policzoną gotówkę' : 'saldo z banku'}` : 'saldo w aplikacji'}</span>
  const now = shown != null && (
    <span className={cx('num shrink-0 font-semibold whitespace-nowrap', line ? 'ml-1 text-[14px]' : 'text-[16px]', shown < 0 && !hidden ? 'text-down' : 'text-fg-strong')} data-testid={`${testId}-now`}>
      {plnText(shown)} zł
    </span>
  )
  // The lines under the name, beside the dot.
  const under = mark ? 'pl-4' : undefined
  return (
    <div role="group" aria-label={`Saldo: ${account.name}`} className="flex w-full min-w-0 flex-col gap-1.5 text-[13px]" data-testid={`${testId}-row`} data-name={account.name}>
      {line ? (
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
          <span className="flex min-w-0 flex-1 basis-[240px] gap-2.5">
            {mark && <span className="mt-[7px] flex shrink-0 self-start">{mark}</span>}
            <span className="flex min-w-0 flex-col gap-px">
              <span className="text-[14px] leading-5">
                <span className="font-semibold text-fg-strong">{account.name}</span> {now}
              </span>
              <span className="leading-[17px]">{label}</span>
            </span>
          </span>
          <div className="ml-auto">{actions}</div>
        </div>
      ) : bare && !compact ? (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
          {label}
          {now}
          {actions}
        </div>
      ) : (
        <>
          <div className={cx('flex items-center justify-between gap-3', !!mark && 'leading-5')}>
            {bare ? (
              label
            ) : (
              <span className="flex min-w-0 items-center gap-2.5">
                {mark}
                <span className={cx('truncate font-semibold text-fg-strong', mark && compact ? 'text-[15px]' : 'text-[14px]')}>{account.name}</span>
              </span>
            )}
            {now}
          </div>
          {stacked ? (
            <>
              {!bare && <div className={cx('-mt-[5px] pb-0.5 leading-[17px]', under)}>{label}</div>}
              {actions}
            </>
          ) : (
            <div className={cx('flex flex-wrap items-center gap-x-3 gap-y-1.5', under)}>
              {label}
              <div className="ml-auto">{actions}</div>
            </div>
          )}
        </>
      )}
      {hidden && !asking && <span className={cx('text-[12px] text-muted', under)}>Kwoty są ukryte – pokaż je, żeby porównać saldo.</span>}
      {changed.word && (
        <span className={cx('text-[12px] text-warn', under)} role="status" data-testid={`${testId}-word`}>
          {changed.word}
        </span>
      )}
      <div className={cx('empty:hidden', !compact && under)}>
        <ConfirmTodayAsk c={check} />
      </div>
    </div>
  )
}

/** A click this soon after the balance changed is one on the amount before it. */
const LOOKED_MS = 5000
/** How long the change is said at the row. */
const SAID_MS = 120_000
/** A phone shows one app at a time, and its page may have no focus until it is touched. */
const inFront = (phone: boolean) => document.visibilityState === 'visible' && (phone || document.hasFocus())

/**
 * The balance shown changed by data read from the folder – another device's, brought by OneDrive – perhaps while it is
 * being compared with the bank (W8): said at the row (`word`), and a click made before anybody could see it (`unseen`) is
 * refused, the next one is not. `at` – since when it has been in front of the user: the return to the window, when it
 * changed behind it. An operation added in the app itself is no such change.
 */
function useChangedBalance(balance: number | null, phone: boolean) {
  const externalAt = useData((s) => s.externalAt)
  const last = useRef({ balance, externalAt })
  const [change, setChange] = useState<{ was: number; at: number; seen: boolean; refused: boolean } | null>(null)
  useLayoutEffect(() => {
    const before = last.current
    last.current = { balance, externalAt }
    if (balance === before.balance) return
    const read = externalAt > before.externalAt
    setChange((c) => {
      const was = c?.was ?? (read ? before.balance : null)
      if (was == null || balance == null || was === balance) return null
      return read ? { was, at: Date.now(), seen: inFront(phone), refused: false } : c
    })
  }, [balance, externalAt, phone])
  useEffect(() => {
    if (!change) return
    if (change.seen) {
      const t = setTimeout(() => setChange(null), SAID_MS)
      return () => clearTimeout(t)
    }
    const back = () => {
      if (inFront(phone)) setChange((c) => c && { ...c, at: Date.now(), seen: true })
    }
    window.addEventListener('focus', back)
    document.addEventListener('visibilitychange', back)
    return () => {
      window.removeEventListener('focus', back)
      document.removeEventListener('visibilitychange', back)
    }
  }, [change, phone])
  return {
    unseen: () => !!change && !change.refused && Date.now() - change.at < LOOKED_MS,
    refuse: (shown: number) => setChange((c) => ({ was: c?.was ?? shown, at: Date.now(), seen: true, refused: true })),
    clear: () => setChange(null),
    word: !change
      ? null
      : change.refused
        ? `Nie potwierdzono – saldo zmieniło się przed chwilą (było ${plnText(change.was)} zł). Porównaj je z bankiem jeszcze raz.`
        : `Saldo zmieniło się przed chwilą – było ${plnText(change.was)} zł.`
  }
}
