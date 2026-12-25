/** What the entry being typed does, before it is saved: today's amount after it, and the notes of everything else it moves. */
import type { ReactNode } from 'react'
import type { QuickData } from '@shared/api'
import { dm } from '@shared/calc/briefing'
import { warsawNow } from '@shared/calc/dates'
import { energyAfter } from '@shared/calc/fleet'
import type { SurplusAs } from '@shared/calc/household'
import { quickShareAs, senderOwn } from '@shared/calc/quick'
import { HOUSE_MEMBER_ID } from '@shared/schema'
import { cx } from '../../components/ui'
import type { QuickDraft } from '../../store/quickHost'
import { financeLabel } from '../household/financeWords'

/** One line of the purchase as it is saved (grosze, > 0). */
export interface PreviewPart {
  amount: number
  categoryId: string | null
  refundable: boolean
  memberId: string | null
  gift?: boolean
}

export interface PreviewInput {
  data: QuickData
  /** The draft with the amount as typed so far. */
  d: Pick<QuickDraft, 'kind' | 'amount' | 'date' | 'household' | 'memberId' | 'advance'>
  parts: readonly PreviewPart[]
  /** A single purchase of a member with nobody chosen yet. */
  nobody: boolean
  /** A member's money: the others' parts of it, what each one's rest is, the sender's not chosen yet. */
  shares: Readonly<Record<string, number>>
  shareAs: Readonly<Record<string, { as: SurplusAs; chosen: boolean }>>
  restOpen: boolean
  loan: { loan: { name: string; open: number }; amount: number } | null
  money: (grosze: number) => string
}

/** Today's amount beside the entry's: what is left, or what will be left after it. */
export interface TodayAfter {
  label: string
  value: number
  /** What it was before the entry – when it changes. */
  before: number | null
}

export interface Preview {
  /** null – no plan of the month: no amount for today. */
  today: TodayAfter | null
  notes: ReactNode[]
}

/** The purchase's daily, planned and other parts, and the members' ones. */
function partsOf(x: PreviewInput) {
  /** The daily parts by main category ('' – none): today's refund of an earlier purchase of it is taken first (T370). */
  const daily = new Map<string, number>()
  const planned = new Map<string, number>()
  const financed = new Map<string, { amount: number; gift: boolean }>()
  // A category without an envelope (N3): the month's energy only – today's energy stays (unless that caps it – AP-13).
  let outside = 0
  const cats = new Map(x.data.categories.map((c) => [c.id, c]))
  for (const p of x.parts) {
    if (p.refundable) {
      // As the ledger reads it (`financerOf`): no member = the first one, „Dom”.
      const id = p.memberId ?? HOUSE_MEMBER_ID
      const was = financed.get(id)
      financed.set(id, { amount: (was?.amount ?? 0) + p.amount, gift: !!p.gift || !!was?.gift })
      continue
    }
    const c = p.categoryId ? cats.get(p.categoryId) : undefined
    // As the engine (T30): no category = a daily purchase (careful), a category without an envelope is neither.
    if (!c || c.envelope === 'daily') daily.set(c?.mainId ?? '', (daily.get(c?.mainId ?? '') ?? 0) + p.amount)
    else if (c.envelope === 'planned') planned.set(c.mainId, (planned.get(c.mainId) ?? 0) + p.amount)
    else outside += p.amount
  }
  return { daily, planned, financed, outside }
}

export function quickPreview(x: PreviewInput): Preview {
  const left = x.data.energyLeft == null ? null : { label: 'Na dziś zostało', value: x.data.energyLeft, before: null }
  if (x.d.amount <= 0) return { today: left, notes: [] }
  if (x.d.kind === 'income') return { today: left, notes: [incomeNote(x)] }
  const { data, d, money } = x
  const { daily: dailyBy, planned, financed, outside } = partsOf(x)
  let daily = 0
  for (const v of dailyBy.values()) daily += v
  const notes: ReactNode[] = []
  const today = data.daily?.today ?? warsawNow().date
  const otherMonth = d.date.slice(0, 7) !== today.slice(0, 7) || d.date > today
  // Today's energy as the engine counts it (N3, AP-13): never more than the month's energy – a planned purchase and one
  // outside the envelopes take that too, so they may lower today's energy.
  let otherTotal = outside
  for (const v of planned.values()) otherTotal += v
  const e = data.daily ? energyAfter(data.daily, d.date, dailyBy, otherTotal) : null
  const changes = !!e && e.after !== e.before
  const after: TodayAfter | null = changes ? { label: 'Na dziś po wpisie', value: e.after, before: e.before } : left && { ...left, label: 'Na dziś bez zmian' }
  if (data.daily) {
    const why = e
      ? daily > 0 && d.date < today
        ? `Wydatek z ${dm(d.date)} rozkłada się na pozostałe dni miesiąca.`
        : changes && !daily
          ? 'Na dziś zostaje nie więcej, niż zostanie w budżecie miesiąca.'
          : null
      : daily > 0
        ? d.date > today
          ? 'Data w przyszłości – „Na dziś” bez zmian.'
          : 'Wydatek z innego miesiąca – „Na dziś” bez zmian.'
        : null
    if (why)
      notes.push(
        <div key="daily" data-testid="quick-preview-energy">
          {why}
        </div>
      )
  }
  if (daily && !data.daily && data.energyLeft == null) notes.push(<div key="daily">Bez planu miesiąca – wydatek idzie z bufora.</div>)
  if (outside) {
    const mEnergy = !otherMonth ? data.monthEnergy : null
    notes.push(
      <div key="outside" data-testid="quick-preview-outside">
        Poza kopertami {money(outside)} – {changes ? 'zmniejsza budżet miesiąca' : '„Na dziś” bez zmian (zmniejsza budżet miesiąca'}
        {mEnergy != null && (
          <>
            : <span className="num">{money(mEnergy)}</span> →{' '}
            <span className={cx('num', mEnergy - outside < 0 ? 'text-down' : 'text-fg-strong')}>{money(Math.max(0, mEnergy - outside))}</span>
            {outside > Math.max(0, mEnergy) && <span className="text-down">; z bufora {money(outside - Math.max(0, mEnergy))}</span>}
          </>
        )}
        {changes ? '.' : ').'}
      </div>
    )
  }
  for (const [mainId, v] of otherMonth ? [] : planned) {
    const rest = data.envelopesLeft[mainId]
    const name = (data.categories.find((c) => c.id === mainId)?.label ?? 'koperta').split(' · ')[0]
    notes.push(
      <div key={mainId}>
        Koperta {name}:{' '}
        {rest == null ? (
          'bez limitu w tym miesiącu'
        ) : (
          <>
            <span className="num">{money(rest)}</span> → <span className={cx('num', rest - v < 0 ? 'text-down' : 'text-fg-strong')}>{money(rest - v)}</span>
          </>
        )}
      </div>
    )
  }
  // A purchase for a member with none chosen yet (SW.12): said so – never the first member's name and advance.
  if (x.nobody)
    notes.push(
      <div key="member:none" data-testid="quick-preview-financed">
        Za domownika: wybierz, kto finansuje zakup.
      </div>
    )
  // Financed by household members (D80): not my energy – their advance first, the rest the shields lend (a gift – pay, D83).
  else
    for (const [id, { amount: v, gift }] of financed) {
      const m = data.members.find((y) => y.id === id)
      const fromDeposit = Math.min(v, m?.deposit ?? 0)
      notes.push(
        <div key={`member:${id}`} data-testid="quick-preview-financed">
          {financeLabel(!!gift, m?.name ?? 'domownik')} ({money(v)}) – nie obciąża budżetu
          {fromDeposit ? `; z zaliczki ${money(fromDeposit)}` : ''}
          {v > fromDeposit ? (gift ? `; bufor ${money(v - fromDeposit)}, nikt nic nie jest winien` : `; pożycza bufor ${money(v - fromDeposit)}, ma oddać`) : ''}.
        </div>
      )
    }
  return { today: after, notes }
}

function incomeNote({ data, d, shares, shareAs, restOpen, loan, money }: PreviewInput): ReactNode {
  const m = d.household ? data.members.find((x) => x.id === d.memberId) : undefined
  // A loan's part (D100): back to the shields up to what it owes, beyond it income (T70).
  const toLoan = loan?.amount ?? 0
  const loanLine = loan && toLoan > 0 && (
    <span data-testid="quick-preview-loan">
      Spłata pożyczki {loan.loan.name}: {money(Math.min(toLoan, loan.loan.open))} wraca do bufora (zostało {money(loan.loan.open)} → {money(Math.max(0, loan.loan.open - toLoan))})
      {toLoan > loan.loan.open ? `; ponad dług ${money(toLoan - loan.loan.open)} jako przychód (do podziału)` : ''}.
    </span>
  )
  if (!m) {
    const rest = d.amount - toLoan
    return (
      <div key="income" className="flex flex-col">
        {rest < 0 ? <span className="text-down">Spłata pożyczki przekracza kwotę.</span> : loanLine}
        {rest > 0 && <span>{toLoan ? `Reszta ${money(rest)} – wpływ, trafia do warstw budżetu.` : 'Wpływ – trafia do warstw budżetu.'}</span>}
      </div>
    )
  }
  // Others' money in it first (D81), then the sender's: what each owes first, the rest their advance or income.
  const others = data.members.filter((x) => x.via === m.id && (shares[x.id] ?? 0) > 0)
  const own = senderOwn(d.amount, m.id, data.members, shares, toLoan)
  const line = (who: { name: string; owed: number }, amount: number, advance: boolean | null) => {
    const back = Math.min(amount, who.owed)
    const rest = amount - back
    const as = advance == null ? '– przychód czy zaliczka? Wybierz wyżej' : advance ? 'jako zaliczka (depozyt)' : 'jako przychód (do podziału)'
    return `${who.name}${back ? ` – wyrównuje ${money(back)} (ma oddać ${money(who.owed)})` : ''}${rest ? `${back ? ', reszta' : ' –'} ${money(rest)} ${as}` : ''}.`
  }
  const shareAdvance = (who: { id: string; owed: number; inflow: 'ask' | 'advance' | 'income' }, sh: number): boolean | null => {
    if (sh <= Math.max(0, who.owed)) return false
    const as = quickShareAs(who, shareAs)
    return as === null ? null : as === 'advance'
  }
  return (
    <div key="income" className="flex flex-col">
      {own < 0 ? <span className="text-down">Części innych osób przekraczają kwotę.</span> : own > 0 || !toLoan ? <span data-testid="quick-preview-member">Od: {line(m, own, restOpen ? null : d.advance)}</span> : null}
      {others.map((x) => (
        <span key={x.id} data-testid="quick-preview-share">
          W tym za: {line(x, shares[x.id]!, shareAdvance(x, shares[x.id]!))}
        </span>
      ))}
      {own >= 0 && loanLine}
    </div>
  )
}
