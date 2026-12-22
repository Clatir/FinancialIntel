/**
 * The household in the operation's editor (D80): who finances a purchase (a line of a receipt), whose money an income
 * is – the rest beyond their debt as income or their advance, the purchases it pays back – and what the ledger made of
 * it.
 */
import { balanceOf, balanceText, financersOf, incomeShares, memberName, payerOf, planOf } from '@shared/calc/household'
import { assignsOn, keptCovers, moreSureCovers } from '@shared/calc/repayments'
import { newId } from '@shared/ids'
import { HOUSE_MEMBER_ID, inflowOf, type HouseholdMember, type Split, type Transaction } from '@shared/schema'
import { useData } from '../../store/data'
import { useHousehold } from '../../store/fleet'
import { AmountField, plnText } from '../../components/fields'
import { IconClose, IconPlus } from '../../components/icons'
import { Segmented, cx } from '../../components/ui'
import { rememberInflows, sureCoversOf, useMembers } from './actions'
import { financerOptionLabel } from './financeWords'
import { RepaymentPicker, useLedgerBefore } from './Repayments'
import { loanToName, useLoanChoices } from '../radar/loanChoices'
import { SurplusPanel, surplusInputOf } from './SurplusPanel'

/** The members offered: the active ones and the one already chosen (archived or unknown – it stays as it was). */
function useOffered(current: string | null) {
  const members = useMembers()
  const out = members.filter((m) => !m.archived || m.id === current).map((m) => ({ id: m.id, name: m.name }))
  if (current && !out.some((m) => m.id === current)) out.push({ id: current, name: memberName(current, members) })
  return out
}

/** What „Finansuje” sets: me (a cost of mine), a household member (not my cost, D80) – or their gift (nobody owes it, D83). */
export type Financer = {
  refundable: boolean
  memberId: string | null
  /** Absent = no (the record keeps no `gift: false`). */
  gift?: boolean
}

/** „Finansuje”: me (a cost of mine), a household member (not my cost, D80) or their gift (D83: nobody owes it). */
export function FinancerSelect({
  refundable,
  memberId,
  gift,
  onChange,
  compact,
  testId,
  back = false
}: {
  refundable: boolean
  memberId: string | null
  gift?: boolean
  onChange: (p: Financer) => void
  compact?: boolean
  testId: string
  /** A product return (money in): whose purchase comes back – the options say „zwrot dla”, not „finansuje” (DM sp. 6). */
  back?: boolean
}) {
  const current = refundable ? (memberId ?? HOUSE_MEMBER_ID) : null
  const offered = useOffered(current)
  return (
    <select
      className={cx('input py-0', compact ? ' w-[110px] text-[12px]' : ' min-w-0 flex-1')}
      value={current ? `${gift ? 'gift' : 'pay'}:${current}` : ''}
      onChange={(e) => {
        const [how, id] = e.currentTarget.value.split(':')
        onChange(id ? { refundable: true, memberId: id, gift: how === 'gift' ? true : undefined } : { refundable: false, memberId: null, gift: undefined })
      }}
      aria-label="Kto finansuje"
      title="Wydatek, który finansuje domownik: nie obciąża budżetu i nie jest Twoim kosztem – najpierw z jego zaliczki, resztę pożycza bufor (ma oddać); prezent – nikt nic nie jest winien, resztę pokrywa bufor"
      data-testid={testId}
    >
      <option value="">{compact ? 'ja' : back ? '— ja (mój zakup) —' : '— ja (mój wydatek) —'}</option>
      {offered.map((m) => (
        <option key={m.id} value={`pay:${m.id}`}>
          {financerOptionLabel(m.name, { gift: false, compact, back })}
        </option>
      ))}
      {offered.map((m) => (
        <option key={`gift:${m.id}`} value={`gift:${m.id}`}>
          {financerOptionLabel(m.name, { gift: true, compact, back })}
        </option>
      ))}
    </select>
  )
}

/** What the ledger made of a financed purchase: from their advance, lent by the shields. */
export function FinancedNote({ t }: { t: Transaction }) {
  const ledger = useHousehold()
  const members = useMembers()
  const flows = ledger?.byTx.get(t.id) ?? []
  if (!flows.length) return null
  return (
    <div className="text-[12px] text-muted" data-testid="operation-financed">
      {flows.map((f) => {
        const parts = [
          f.fromDeposit ? `z zaliczki ${plnText(f.fromDeposit)} zł` : '',
          f.lent ? `pożyczone z bufora ${plnText(f.lent)} zł (ma oddać)` : '',
          f.gift > 0 ? `prezent – z bufora ${plnText(f.gift)} zł (nikt nic nie jest winien)` : '',
          f.gift < 0 ? `zwrot prezentu do bufora ${plnText(-f.gift)} zł` : '',
          f.repaid ? `spłaca ${plnText(f.repaid)} zł` : '',
          f.advance ? `do zaliczki ${plnText(f.advance)} zł` : ''
        ]
        return (
          <div key={f.memberId}>
            {memberName(f.memberId, members)}: {parts.filter(Boolean).join(' · ') || '—'}
          </div>
        )
      })}
    </div>
  )
}


/** An explicit kind still naming purchases (AP-4 – a record of an older version): those it pays back all the same. */
const NAMED_NOTE = ' – poza wskazanymi wcześniej zakupami: te spłaca.'

const INCOME_REST = [
  { value: 'income', label: 'przychód' },
  { value: 'advance', label: 'zaliczka' }
] as const

/**
 * An income from household members (D80, D81): whose money (the sender – „Od domownika”), its parts of other members
 * (one transfer carrying the money of several: „+ także za …” for whom the sender passes money, or any split) and of
 * loans given (D100 – „+ spłata pożyczki”, whoever sent it), the rest beyond what each owes as income or their advance,
 * the purchases it pays back – and what the ledger made of it.
 */
export function MemberIncome({ t, patch }: { t: Transaction; patch: (p: Partial<Transaction>) => void }) {
  const members = useMembers()
  const ledger = useHousehold()
  // Chosen before the amount is typed (0 zł) – it stays chosen.
  const payer = t.memberId ?? payerOf(t)
  const offered = useOffered(payer)
  const flows = ledger?.byTx.get(t.id) ?? []
  const before = useLedgerBefore(t)
  const records = useData((s) => s.records.transactions)
  const assignFrom = useData((s) => s.fi?.settings.household.assignFrom)
  const parts = t.splits
  const partsSum = parts.reduce((a, x) => a + x.amount, 0)
  // An explicit kind naming purchases (AP-4: an older version's record) pays them back – as the ledger reads it (`planOf`,
  // przegląd N2 2.10): only its own naming, never another member's opening balance or purchase named here (D138).
  const shares = incomeShares(t)
  const own = payer ? shares.find((s) => s.memberId === payer && s.line === undefined) : undefined
  const namedBefore =
    !!payer &&
    !!own &&
    planOf(t, { ...own, memberId: payer }, shares, (id) => {
      const r = records[id]?.record
      return r ? financersOf(r) : undefined
    }).repays === 'named'
  const rest = t.amount - partsSum
  // Who passes money through the sender (D81): a hint, one click each – never applied by itself.
  const through = payer ? members.filter((m) => !m.archived && m.via === payer && !parts.some((x) => x.memberId === m.id)) : []
  const shareMembers = [...new Set(incomeShares({ ...t, amount: Math.max(t.amount, partsSum) }).map((x) => x.memberId).filter((x): x is string => !!x))]
  // The sender „pytaj” with a rest beyond what they owe (AP-19, SW sp. 3): asked, not answered beforehand.
  const askRest = !!payer && inflowOf(members.find((m) => m.id === payer)) === 'ask' && flows.some((f) => f.memberId === payer && (f.income > 0 || f.advance > 0))
  const setMember = (id: string) => {
    const m = members.find((x) => x.id === id)
    const inflow = inflowOf(m)
    const next: Partial<Transaction> = id
      ? { memberId: id, repaid: 0, inflowKind: t.inflowKind ?? 'repay', advance: inflow === 'advance', covers: [], coversOpening: undefined, coversOpeningMembers: undefined }
      : { memberId: null, repaid: 0, inflowKind: undefined, advance: false, covers: [], coversOpening: undefined, coversOpeningMembers: undefined }
    // The purchase it surely pays back (D91), named at once – the list below changes it.
    patch(id ? { ...next, ...sureCoversOf({ ...t, ...next }) } : next)
  }
  const setParts = (splits: Split[]) => {
    const next = { ...t, splits, repaid: 0 }
    // A member's part taken off takes their purchases off; each part's sure purchase named at once (D91 b, AP-7 – as for
    // one person; the list below changes it).
    const kept = before ? keptCovers(next, before, ledger) : null
    const more = before && assignsOn(assignFrom, t.date) ? moreSureCovers({ ...next, ...kept }, before, ledger, (id) => records[id]?.record) : null
    patch({ splits, repaid: 0, ...kept, ...more })
  }
  const addPart = (m: Pick<HouseholdMember, 'id' | 'inflow'> | null, amount: number) =>
    setParts([...parts, { id: newId(), amount, categoryId: null, refundable: false, memberId: m?.id ?? null, advance: !!m && inflowOf(m) === 'advance', note: '' }])
  const setPart = (id: string, p: Partial<Split>) => setParts(parts.map((x) => (x.id === id ? { ...x, ...p } : x)))
  // The loans given its parts may repay (D100): the open ones and the ones named – a part starts at what is open, at most
  // what the inflow has left.
  const loans = useLoanChoices(parts.flatMap((x) => (x.loanId ? [x.loanId] : [])))
  // A new part – of an open loan not named yet only (przegląd N2 2.11).
  const toName = loanToName(loans, parts)
  const addLoanPart = () => {
    if (toName) setParts([...parts, { id: newId(), amount: Math.max(0, Math.min(toName.open, rest)), categoryId: null, refundable: false, memberId: null, advance: false, loanId: toName.id, note: '' }])
  }
  // The surplus of a transfer for several members (D102) – a „spłata” only (an explicit kind repays nothing).
  const surplus = surplusInputOf(t, payer, before, members)
  // A line's „whose”: mine, a member's, a loan's (D100 – no member's money).
  const setWhose = (x: Split, value: string) => {
    if (value.startsWith('loan:')) return setPart(x.id, { memberId: null, advance: false, inflowKind: undefined, loanId: value.slice('loan:'.length) })
    const m = members.find((y) => y.id === value)
    setPart(x.id, { memberId: m?.id ?? null, advance: !!m && inflowOf(m) === 'advance', loanId: undefined })
  }
  return (
    <div className="flex flex-col gap-1.5 border-t border-line pt-2" data-testid="operation-member-income">
      <span className="label">Od domownika</span>
      <select className="input w-[240px] py-0" value={payer ?? ''} onChange={(e) => setMember(e.currentTarget.value)} aria-label="Od domownika" data-testid="operation-payer">
        <option value="">— nie, zwykły wpływ —</option>
        {offered.map((m) => (
          <option key={m.id} value={m.id}>
            {m.name}
          </option>
        ))}
      </select>
      {payer && (
        <div className="flex flex-col gap-1.5 pt-1 text-[12px] text-muted">
          <span>Cel wpłaty:</span>
          <Segmented
            size="sm"
            className="w-full"
            value={t.inflowKind ?? 'repay'}
            onChange={(inflowKind) => {
              if (inflowKind === 'repay') {
                const next = { memberId: payer, inflowKind: 'repay' as const }
                patch({ ...next, ...sureCoversOf({ ...t, ...next }) })
              } else {
                patch({
                  memberId: payer,
                  inflowKind,
                  covers: [],
                  coversOpening: undefined,
                  coversOpeningMembers: undefined,
                  advance: inflowKind === 'advance'
                })
              }
            }}
            options={[
              { value: 'repay', label: 'spłata zakupów', title: 'Wpłata najpierw spłaca to, co domownik ma oddać' },
              { value: 'income', label: 'niezależny przychód', title: 'Przychód do budżetu od tego domownika – nie spłaca zakupów' },
              { value: 'advance', label: 'zaliczka na przyszłość', title: 'Zaliczka do depozytu – nie spłaca dotychczasowych zakupów' }
            ]}
            aria-label="Cel wpłaty domownika"
          />
        </div>
      )}
      {payer && (t.inflowKind === 'repay' || !t.inflowKind) && (
        <div className="flex flex-wrap items-center gap-2 pt-2 text-[12px] text-muted">
          <span>{parts.length ? `Reszta (${memberName(payer, members)}) ponad to, co ma oddać:` : 'Reszta ponad to, co ma oddać:'}</span>
          <Segmented
            size="sm"
            // A member „pytaj” (D80 b, AP-19): no answer shown beforehand – the first click answers and is remembered.
            value={askRest ? null : t.memberId && t.advance ? 'advance' : 'income'}
            onChange={(v) => {
              const advance = v === 'advance'
              patch({ memberId: payer, repaid: 0, advance })
              // Asked once, remembered for the member (D80 b).
              rememberInflows([{ kind: 'income', memberId: payer, advance }])
            }}
            options={[...INCOME_REST]}
            aria-label="Reszta wpłaty domownika"
          />
          {askRest && (
            <span className="text-warn" data-testid="operation-inflow-ask">
              {memberName(payer, members)} – pytaj: wybierz (do wyboru liczona jako przychód)
            </span>
          )}
        </div>
      )}
      {payer && t.inflowKind === 'income' && (
        <div className="pt-1.5 text-[12px] text-dim" data-testid="inflow-kind-note">
          Niezależny przychód do budżetu od {memberName(payer, members)} – nie spłaca zakupów, dług domownika pozostaje bez zmian{namedBefore ? NAMED_NOTE : '.'}
        </div>
      )}
      {payer && t.inflowKind === 'advance' && (
        <div className="pt-1.5 text-[12px] text-dim" data-testid="inflow-kind-note">
          Zaliczka na przyszłe zakupy od {memberName(payer, members)} – zasila depozyt, nie spłaca dotychczasowych zakupów{namedBefore ? NAMED_NOTE : '.'}
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2 text-[12px]">
        {through.map((m) => {
          const owed = before ? balanceOf(before, m.id).owed : 0
          return (
            <button
              key={m.id}
              type="button"
              className="text-accent hover:underline"
              onClick={() => addPart(m, Math.max(0, Math.min(owed, rest)))}
              title={`${m.name} przekazuje pieniądze przez: ${memberName(payer, members)} – część tej wpłaty jako jej / jego`}
              data-testid="operation-also-for"
            >
              + także za {m.name}
              {owed ? ` (ma oddać ${plnText(owed)} zł)` : ''}
            </button>
          )
        })}
        <button type="button" className="flex items-center gap-1 text-dim hover:text-fg-strong" onClick={() => addPart(members.find((m) => !m.archived && m.id !== payer) ?? null, 0)} data-testid="operation-income-split">
          <IconPlus size={11} /> podziel na osoby
        </button>
        {toName && (
          <button
            type="button"
            className="flex items-center gap-1 text-dim hover:text-fg-strong"
            onClick={addLoanPart}
            title="Część tej wpłaty spłaca pożyczkę udzieloną w Nadchodzących – także gdy płaci ktoś inny niż pożyczkobiorca"
            data-testid="operation-loan-part"
          >
            <IconPlus size={11} /> spłata pożyczki
          </button>
        )}
      </div>
      {parts.length > 0 && (
        <div className="flex flex-col gap-1 border-l-2 border-line-strong pl-2" data-testid="income-split">
          {parts.map((x, i) => {
            const loan = x.loanId ? loans.find((l) => l.id === x.loanId) : undefined
            return (
            <div key={x.id} className="flex flex-wrap items-center gap-1.5" data-testid="income-split-line">
              <AmountField className="w-[96px]" value={x.amount} onChange={(v) => setPart(x.id, { amount: Math.max(0, v ?? 0) })} aria-label={`Kwota części ${i + 1}`} data-testid="income-split-amount" />
              <select
                className="input w-[160px] py-0 text-[12px]"
                value={x.loanId ? `loan:${x.loanId}` : (x.memberId ?? '')}
                onChange={(e) => setWhose(x, e.currentTarget.value)}
                aria-label="Czyja część"
                data-testid="income-split-member"
              >
                <option value="">mój przychód</option>
                {members
                  .filter((m) => !m.archived || m.id === x.memberId)
                  .map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                {loans.map((l) => (
                  <option key={l.id} value={`loan:${l.id}`}>
                    spłata pożyczki: {l.name}
                  </option>
                ))}
                {x.loanId && !loan && <option value={`loan:${x.loanId}`}>spłata pożyczki spoza Nadchodzących</option>}
              </select>
              {x.loanId &&
                (() => {
                  // What the loan owed for this inflow; beyond it the part is income (T70).
                  const owes = loan && !loan.closed ? loan.openWithout(t.id) : 0
                  const over = loan && !loan.closed ? x.amount - owes : 0
                  return (
                    <span className={cx('text-[12px]', over > 0 ? 'text-warn' : 'text-dim')} data-testid="income-split-loan-note">
                      {!loan ? 'pożyczki nie ma w Nadchodzących – liczy się jako przychód' : loan.closed ? 'pożyczka zamknięta' : `do spłaty ${plnText(owes)} zł${over > 0 ? ` · ponad dług ${plnText(over)} zł – przychód` : ''}`}
                    </span>
                  )
                })()}
              {x.memberId && !x.loanId && (
                <Segmented
                  size="sm"
                  value={x.inflowKind ?? 'repay'}
                  onChange={(v) => setPart(x.id, { inflowKind: v, advance: v === 'advance' })}
                  options={[
                    { value: 'repay', label: 'spłata' },
                    { value: 'income', label: 'przychód' },
                    { value: 'advance', label: 'zaliczka' }
                  ]}
                  aria-label="Cel części domownika"
                />
              )}
              {x.memberId && !x.loanId && (!x.inflowKind || x.inflowKind === 'repay') && (
                <Segmented size="sm" value={x.advance ? 'advance' : 'income'} onChange={(v) => setPart(x.id, { advance: v === 'advance' })} options={[...INCOME_REST]} aria-label="Reszta części domownika" />
              )}
              <button type="button" className="btn btn-ghost px-1" title="Usuń część" onClick={() => setParts(parts.filter((y) => y.id !== x.id))} data-testid="income-split-remove">
                <IconClose size={12} />
              </button>
            </div>
            )
          })}
          <div className={cx('text-[12px]', rest < 0 ? 'text-down' : 'text-muted')} data-testid="income-split-rest">
            {rest < 0 ? `Części przekraczają kwotę o ${plnText(-rest)} zł.` : `Reszta ${plnText(rest)} zł – ${payer ? memberName(payer, members) : 'mój przychód'}.`}
          </div>
        </div>
      )}
      {/* D102: one transfer repaying several members – the surplus beyond all the debts, whose „as” what. */}
      {surplus && rest >= 0 && <SurplusPanel input={surplus} members={members} loanToName={toName} setParts={setParts} patch={patch} />}
      {flows.length > 0 && (
        <div className="flex flex-col text-[12px] text-muted" data-testid="operation-member-flow">
          {flows.map((f) => (
            <span key={f.memberId}>
              {flows.length > 1 || parts.length ? `${memberName(f.memberId, members)}: ` : ''}
              {[f.repaid ? `spłaca ${plnText(f.repaid)} zł` : '', f.advance ? `zaliczka ${plnText(f.advance)} zł` : '', f.income ? `przychód ${plnText(f.income)} zł` : ''].filter(Boolean).join(' · ') || 'nic do rozliczenia'}
            </span>
          ))}
        </div>
      )}
      {ledger &&
        shareMembers.map((id) => {
          const balance = balanceOf(ledger, id)
          return (
            <div key={id} className="text-[12px] text-dim" data-testid="operation-member-balance">
              {/* Both at once (AF-16). */}
              {memberName(id, members)} teraz: {balanceText(balance, plnText)}
            </div>
          )
        })}
      {/* D91: the purchases it pays back, per member. */}
      <RepaymentPicker t={t} patch={patch} before={before} />
    </div>
  )
}
