/**
 * The card „Nowy miesiąc” (W6) on Pulpit, days 1–7: the surplus of the month that ended, the inflows from XTB, the salary and
 * the envelopes in three rows, each with „Zmień”, saved with one „Zatwierdź miesiąc” and one „Cofnij”; „Później” and „×” – till
 * tomorrow. No `Panel`: it cannot be detached, folded or hidden – its matters are nowhere else while it is there.
 */
import { useContext, useMemo, useRef, useState, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { deliveryDay } from '@shared/calc/dock'
import { samePlan, type NewMonth } from '@shared/calc/newMonth'
import { debriefing, lootDeadline, planFor } from '@shared/calc/plan'
import type { FleetState } from '@shared/calc/fleet'
import { dm } from '@shared/format'
import type { MonthPlan } from '@shared/schema'
import { CompactContext } from '../../components/compact'
import { plnText, signedPln } from '../../components/fields'
import { IconClose } from '../../components/icons'
import { cx } from '../../components/ui'
import { countLabel, dayLabel, monthGenName, monthLabel, monthLocName, monthName, plural } from '../../lib/format'
import { useOneClick } from '../../lib/oneClick'
import { useRefusedAmount } from '../../lib/refusedAmount'
import { revealField } from '../../lib/reveal'
import { NEWER_RECORD_MESSAGE, useData, useLockedReason } from '../../store/data'
import { useDraft } from '../../store/drafts'
import { useEngineParts, useFleet } from '../../store/fleet'
import { useRecordList } from '../../store/records'
import { commitActiveField, navigate } from '../../store/ui'
import { openDocking } from '../dock/state'
import { setProposedEnvelopes, usePlanNewer, usePlans } from '../month/actions'
import { averageEnvelopes, envelopeChanges } from '../month/averages'
import { useLootOptions, type LootOptions } from '../month/LootChoice'
import { LootFields, lootOverText, lootTyped, useLootDraft } from '../month/LootForm'
import { useCategories } from '../operations/pickers'
import { approveMonth, capital, dailyBaseWith, envelopesOf, inflowRowText, laterNewMonth, lootRowText, newMonthDraftKey, newMonthPreview, type Approval, type NewMonthDraft } from './newMonthActions'
import { useNewMonth } from './newMonthState'

const zl = (grosze: number) => `${plnText(grosze)} zł`

export function NewMonthCard() {
  const card = useNewMonth()
  const fleet = useFleet()
  return card && fleet ? <Card key={card.month} card={card} fleet={fleet} /> : null
}

function Card({ card, fleet }: { card: NewMonth; fleet: FleetState }) {
  const compact = useContext(CompactContext)
  const { month, prev } = card
  const plans = usePlans()
  const cats = useCategories()
  const goals = useRecordList('goals')
  const transactions = useRecordList('transactions')
  const containers = useRecordList('containers')
  const categories = useData((s) => s.fi?.settings.categories)
  const parts = useEngineParts()
  const brief = useMemo(
    () => (categories && (!fleet.start || prev >= fleet.start.slice(0, 7)) ? debriefing(prev, { transactions, categories, plans, log: fleet.log, alarms: fleet.alarms, containers, today: fleet.today }) : null),
    [prev, transactions, categories, plans, fleet, containers]
  )
  const names = useMemo(() => ({ goal: (id: string) => goals.find((g) => g.id === id)?.name ?? 'cel', envelope: (id: string) => cats.label(id) }), [goals, cats])

  const [draft, setDraft] = useDraft<NewMonthDraft>(newMonthDraftKey(month), () => ({}))
  const [typed] = useLootDraft(prev)
  const unfold = (part: NonNullable<NewMonthDraft['open']>) => setDraft((d) => ({ ...d, open: d.open === part ? undefined : part }))
  const options = useLootOptions(brief)
  const pick = draft.pick === 'other' || draft.pick === 'shields' || (draft.pick === 'again' && options?.again) ? draft.pick : (options?.primary ?? 'shields')
  const split = lootTyped(typed, card.loot, fleet.goals, brief?.envelopes ?? [])
  const over = card.loot > 0 && pick === 'other' ? split.over : 0
  const picked = pick === 'other' ? split.choice : (pick === 'again' ? options?.again : options?.shields)?.choice
  const choice = (card.loot > 0 && picked) || null
  const choiceKey = JSON.stringify(choice)
  // Counted again on a click that found other amounts (`approveMonth` – 'stale').
  const [again, setAgain] = useState(0)
  const amounts = useMemo(() => newMonthPreview(card, choice), [card, parts, choiceKey, again])

  const locked = useLockedReason()
  const planNewer = usePlanNewer(prev)
  const reason = locked ?? (card.loot > 0 && planNewer ? NEWER_RECORD_MESSAGE : null)
  const ready = !reason && !over && !!amounts
  const latest = useRef<{ ready: boolean; approval: Approval | null }>({ ready, approval: null })
  latest.current = { ready, approval: amounts && { card, choice, shown: amounts, names } }
  const fields = useRefusedAmount()
  const once = useOneClick('new-month')
  // `false` only when nothing changed on the card: the second tap of a double tap never saves the amounts the first one has
  // just brought (counted again, the field's amount before, what is left after a part refused).
  const approve = (): boolean => {
    // The amount typed and not left yet (on the phone a tap on a button keeps the field's focus): counted first.
    flushSync(() => commitActiveField())
    const refused = fields.refused()
    if (refused) {
      refused.focus()
      return true
    }
    const now = latest.current
    if (!now.ready || !now.approval) return false
    if (approveMonth(now.approval) === 'stale') setAgain((n) => n + 1)
    return true
  }
  const later = () => laterNewMonth(card, fleet.today)
  const hide = fleet.today < lootDeadline(prev) ? 'Ukryj do jutra' : 'Ukryj'

  const plan = planFor(plans, month)
  const envelopes = envelopesOf(plan?.envelopes ?? {})
  const planned = !!plan && plan.salary > 0 && envelopes.count > 0
  const asBefore = samePlan(plan, planFor(plans, prev))
  const toPlan = () => {
    navigate({ page: 'month' })
    revealField('month-salary')
  }
  const total = card.elsewhere.reduce((a, d) => a + Math.abs(d.transaction?.amount ?? d.amount), 0)
  const compare = planned && (
    <LinkButton onClick={() => unfold('averages')} expanded={draft.open === 'averages'} testId="bridge-new-month-compare">
      Porównaj ze średnimi
    </LinkButton>
  )

  return (
    <section {...fields.on} aria-label="Nowy miesiąc" className={cx('flex min-w-0 flex-col rounded-lg border border-line bg-panel', compact ? 'mx-4 mb-4' : 'mb-6')} data-testid="bridge-new-month" data-month={month}>
      <div className="flex items-start gap-3 px-4 pt-3 pb-[11px]">
        <div className="min-w-0 flex-1">
          <h2 className="text-[16px] leading-6 font-semibold text-fg-strong">Nowy miesiąc: {monthLabel(month)}</h2>
          {brief && brief.plus !== null && (
            <p className="text-[13px] leading-5 text-muted" data-testid="bridge-new-month-result">
              {capital(monthName(prev))} zamknięty na {brief.plus ? 'plus' : 'minus'}.
            </p>
          )}
        </div>
        <button
          type="button"
          className={compact ? '-my-1 -mr-3 flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-muted active:bg-hover' : 'btn btn-ghost -mr-2 w-[32px] shrink-0 justify-center px-0'}
          onClick={(e) => once(e, later)}
          aria-label={hide}
          title={compact ? undefined : hide}
          data-testid="bridge-new-month-close"
        >
          <IconClose size={14} />
        </button>
      </div>

      {card.loot > 0 && (
        <Row
          title={`Nadwyżka z ${monthGenName(prev)}`}
          amount={zl(card.loot)}
          text={over ? lootOverText(over) : amounts ? lootRowText(amounts, month, names, !compact) : ''}
          wrong={over > 0}
          action={
            <LinkButton onClick={() => unfold('loot')} expanded={draft.open === 'loot'} disabled={!!reason} testId="bridge-new-month-loot-change">
              {draft.open === 'loot' ? 'Zwiń' : 'Zmień'}
            </LinkButton>
          }
          testId="bridge-new-month-loot"
        >
          {draft.open === 'loot' && !reason && options && (
            <LootPick options={options} loot={card.loot} pick={pick} onPick={(p) => setDraft((d) => ({ ...d, pick: p }))} month={month}>
              <LootFields month={prev} loot={card.loot} goals={fleet.goals} envelopes={brief?.envelopes ?? []} nextLabel={`na ${monthName(month)}`} />
            </LootPick>
          )}
          {/* The row has no room for it on the phone. */}
          {draft.open === 'loot' && compact && !over && amounts && (
            <p className="mt-2 text-[13px] text-muted" data-testid="bridge-new-month-shields">
              Po zatwierdzeniu w buforze będzie {zl(amounts.shields)}.
            </p>
          )}
        </Row>
      )}
      {card.inflows.map((d) => (
        <Row
          key={d.key}
          title="Wpływ z XTB"
          note={dm(deliveryDay(d))}
          amount={zl(Math.abs(d.transaction!.amount))}
          text={amounts ? inflowRowText(amounts, d.key, names) : ''}
          action={
            <LinkButton onClick={() => openDocking(d.key)} testId="bridge-new-month-inflow-change">
              Zmień
            </LinkButton>
          }
          testId="bridge-new-month-inflow"
        />
      ))}
      {card.elsewhere.length > 0 && (
        <Row
          title={card.elsewhere.length === 1 ? 'Wpływ z XTB' : `${card.elsewhere.length} ${plural(card.elsewhere.length, 'wpływ', 'wpływy', 'wpływów')} z XTB`}
          note={card.elsewhere.length === 1 ? dm(deliveryDay(card.elsewhere[0]!)) : undefined}
          amount={zl(total)}
          text="zatwierdzisz na komputerze"
          testId="bridge-new-month-elsewhere"
        />
      )}
      <Row
        title="Pensja i koperty"
        amount={plan && plan.salary > 0 ? zl(plan.salary) : undefined}
        text={
          !plan || plan.salary <= 0
            ? 'wpisz pensję'
            : !envelopes.count
              ? 'wpisz koperty'
              : `${countLabel(envelopes.count, 'koperta', 'koperty', 'kopert')} na ${zl(envelopes.total)}${asBefore ? `, jak w ${monthLocName(prev)}` : plan.month === month ? `, własny plan ${monthGenName(month)}` : ''}`
        }
        action={
          <span className="flex items-baseline justify-end gap-4">
            {!compact && compare}
            <LinkButton onClick={toPlan} testId="bridge-new-month-plan-change">
              Zmień
            </LinkButton>
          </span>
        }
        under={compact && compare}
        testId="bridge-new-month-plan"
      >
        {draft.open === 'averages' && planned && categories && <Averages month={month} plan={plan} fleet={fleet} locked={locked} onClose={() => setDraft((d) => ({ ...d, open: undefined }))} />}
      </Row>

      <div className={cx('flex flex-col border-t border-line px-4', compact ? 'gap-2 py-3' : 'gap-3 py-3.5')}>
        <div className={cx('flex', compact ? 'flex-col gap-2' : 'flex-wrap items-center gap-2')}>
          <button
            type="button"
            className="btn btn-accent justify-center"
            disabled={!ready}
            // The field keeps the focus until the click (as on the phone): left by the press, its amount may make the surplus' row
            // a line taller – the button would move from under the pointer and the click be lost.
            onMouseDown={(e) => e.preventDefault()}
            onClick={(e) => once(e, approve)}
            title={compact ? undefined : 'Zapisuje podział nadwyżki i wpływów z XTB. Pensja i koperty zostają bez zmian.'}
            data-testid="bridge-new-month-approve"
          >
            Zatwierdź miesiąc
          </button>
          <button type="button" className="btn justify-center" onClick={(e) => once(e, later)} title={compact ? undefined : hide} data-testid="bridge-new-month-later">
            Później
          </button>
          {(reason || over > 0) && (
            <span className={cx('text-[13px]', over && !reason ? 'text-down' : 'text-warn')} data-testid="bridge-new-month-why">
              {reason ?? lootOverText(over)}
            </span>
          )}
        </div>
        <p className="text-[13px] leading-[18px] text-muted" data-testid="bridge-new-month-deadline">
          {deadlineText(card, plan, asBefore, compact)}
        </p>
      </div>
    </section>
  )
}

/** What happens without a decision. */
function deadlineText(card: NewMonth, plan: MonthPlan | null, asBefore: boolean, compact: boolean): string {
  const until = `Bez decyzji do ${dayLabel(lootDeadline(card.prev))}`
  if (!card.loot) return `${until} ${card.inflows.length > 1 ? 'wpływy z XTB wrócą' : 'wpływ z XTB wróci'} do „Do zrobienia”.`
  const stays = asBefore ? `jak w ${monthLocName(card.prev)}` : 'bez zmian'
  if (compact) return `${until} nadwyżka trafi do bufora${plan ? `, a plan zostanie ${stays}` : ''}.`
  return `${until}: nadwyżka do bufora${plan ? `, plan ${stays}` : ''}.`
}

/** A row's quiet button: on the phone the finger's 44 pt around the words, the row's lines as close as on a computer. */
function LinkButton({ onClick, expanded, disabled, testId, children }: { onClick: () => void; expanded?: boolean; disabled?: boolean; testId: string; children: ReactNode }) {
  const compact = useContext(CompactContext)
  return (
    <button
      type="button"
      className={cx('shrink-0 text-[13px] leading-5 font-semibold text-accent hover:underline disabled:cursor-not-allowed disabled:text-dim disabled:no-underline', compact && 'phone-hit')}
      data-dense={compact ? '' : undefined}
      onClick={onClick}
      aria-expanded={expanded}
      disabled={disabled}
      data-testid={testId}
    >
      {children}
    </button>
  )
}

/** Two lines: what and how much, then where it goes and „Zmień”; what „Zmień” unfolds – under them. */
function Row({ title, note, amount, text, wrong, action, under, testId, children }: { title: string; note?: string; amount?: string; text: string; wrong?: boolean; action?: ReactNode; under?: ReactNode; testId: string; children?: ReactNode }) {
  const compact = useContext(CompactContext)
  return (
    <div className={cx('flex flex-col border-t border-line px-4', compact ? 'py-[9px]' : 'py-2.5')} data-testid={testId}>
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-3 gap-y-0.5">
        <span className="text-[14px] leading-5 font-semibold text-fg-strong">
          {title}
          {note && <span className="num text-[13px] font-normal text-muted"> {note}</span>}
        </span>
        <span className="num text-right text-[14px] leading-5 font-semibold text-fg-strong">{amount}</span>
        <span className={cx('text-[13px] leading-5', wrong ? 'text-down' : 'text-muted')} data-testid={`${testId}-text`}>
          {text}
        </span>
        <span className="text-right">{action}</span>
      </div>
      {under && <div className="mt-0.5 flex">{under}</div>}
      {children}
    </div>
  )
}

type Pick = NonNullable<NewMonthDraft['pick']>

/** The surplus' splits to choose from – nothing is saved until „Zatwierdź miesiąc”; `children` – the fields of „Inaczej…”. */
function LootPick({ options, loot, pick, onPick, month, children }: { options: LootOptions; loot: number; pick: Pick; onPick: (p: Pick) => void; month: string; children: ReactNode }) {
  const { shields, again } = options
  const lines: Array<{ id: Pick; label: string; what: string; notes?: string[] }> = [
    { id: 'shields', label: shields.what.endsWith('jak ostatnio') ? 'Cała do bufora, jak ostatnio' : 'Cała do bufora', what: zl(loot) },
    ...(again ? [{ id: 'again' as const, label: again.label, what: `${again.what} (${again.amounts})`, notes: again.notes }] : []),
    { id: 'other', label: 'Inaczej…', what: `kwoty na cele, koperty i na ${monthName(month)}` }
  ]
  return (
    <div className="mt-3 flex flex-col gap-2 text-[14px]" data-testid="bridge-new-month-pick">
      <div role="radiogroup" aria-label="Podział nadwyżki" className="flex flex-col gap-2">
        {lines.map((l) => (
          <label key={l.id} className="flex items-start gap-2.5">
            <input type="radio" name="new-month-loot" className="mt-1" checked={pick === l.id} onChange={() => onPick(l.id)} data-testid={`bridge-new-month-pick-${l.id}`} />
            <span className="flex min-w-0 flex-col">
              <span className="text-fg-strong">{l.label}</span>
              <span className="text-[13px] text-muted">{l.what}</span>
              {l.notes?.map((n) => (
                <span key={n} className="text-[13px] text-warn">
                  {n}
                </span>
              ))}
            </span>
          </label>
        ))}
      </div>
      {pick === 'other' && (
        <div className="flex flex-col gap-1.5" data-testid="bridge-new-month-fields">
          {children}
        </div>
      )}
    </div>
  )
}

/** „Porównaj ze średnimi”: what the averages would change in the envelopes – a look; „Ustaw te koperty” saves them (with its own „Cofnij”). */
function Averages({ month, plan, fleet, locked, onClose }: { month: string; plan: MonthPlan; fleet: FleetState; locked: string | null; onClose: () => void }) {
  const compact = useContext(CompactContext)
  const cats = useCategories()
  const transactions = useRecordList('transactions')
  const containers = useRecordList('containers')
  const categories = useData((s) => s.fi!.settings.categories)
  const parts = useEngineParts()
  const newer = usePlanNewer(month)
  const averages = useMemo(() => averageEnvelopes(transactions, categories, month, containers, fleet.historyMonths), [transactions, categories, month, containers, fleet.historyMonths])
  const changes = envelopeChanges(plan.envelopes, averages.limits)
  const daily = useMemo(() => (changes.length ? dailyBaseWith(month, averages.limits) : null), [parts, averages, month, changes.length])
  const now = envelopesOf(plan.envelopes).total
  const then = envelopesOf({ ...plan.envelopes, ...averages.limits }).total
  const from = `${averages.months.length} mies. (${averages.months.map(monthLabel).join(', ')})`
  const reason = locked ?? (newer ? NEWER_RECORD_MESSAGE : null)
  const close = (
    <button type="button" className="btn justify-center" onClick={onClose} data-testid="bridge-new-month-averages-close">
      Zamknij
    </button>
  )
  if (averages.nothing || !changes.length)
    return (
      <div className="mt-3 flex flex-col items-start gap-3 text-[14px]" data-testid="bridge-new-month-averages">
        <p>{averages.nothing ?? `Koperty są już takie jak średnie z ${from}.`}</p>
        {close}
      </div>
    )
  const rows = [
    ...changes.map((c) => ({ key: c.categoryId, name: cats.label(c.categoryId), was: c.now == null ? 'brak' : zl(c.now), will: zl(c.average), diff: c.average - (c.now ?? 0), sum: false })),
    { key: 'sum', name: 'Wszystkie koperty', was: zl(now), will: zl(then), diff: then - now, sum: true }
  ]
  return (
    <div className="mt-3 flex flex-col gap-3 text-[14px]" data-testid="bridge-new-month-averages">
      <p className="text-[13px] text-muted">Średnie z {from} zmieniłyby te koperty:</p>
      <div role="table" aria-label="Koperty dziś i ze średnich" className="flex flex-col">
        {!compact && (
          <div role="row" className="grid grid-cols-[minmax(0,1fr)_repeat(3,104px)] gap-x-3 pb-1 text-[13px] text-muted">
            <span role="columnheader">Koperta</span>
            <span role="columnheader" className="text-right">
              Dziś
            </span>
            <span role="columnheader" className="text-right">
              Ze średnich
            </span>
            <span role="columnheader" className="text-right">
              Różnica
            </span>
          </div>
        )}
        {rows.map((r) => (
          <div
            key={r.key}
            role="row"
            className={cx('grid items-baseline gap-x-3 border-t border-line py-1.5', compact ? 'grid-cols-[minmax(0,1fr)_auto]' : 'grid-cols-[minmax(0,1fr)_repeat(3,104px)]', r.sum && 'font-semibold text-fg-strong')}
            data-testid={r.sum ? 'bridge-new-month-averages-sum' : 'bridge-new-month-averages-row'}
          >
            <span role="cell" className={compact ? undefined : 'truncate'}>
              {r.name}
            </span>
            {compact ? (
              <>
                <span role="cell" className="num text-right">
                  {signedPln(r.diff)} zł
                </span>
                <span role="cell" className="num col-span-2 text-[13px] font-normal text-muted">
                  {r.was} → {r.will}
                </span>
              </>
            ) : (
              <>
                <span role="cell" className="num text-right">
                  {r.was}
                </span>
                <span role="cell" className="num text-right">
                  {r.will}
                </span>
                <span role="cell" className="num text-right">
                  {signedPln(r.diff)} zł
                </span>
              </>
            )}
          </div>
        ))}
      </div>
      {daily && (
        <p className="text-[13px] text-muted" data-testid="bridge-new-month-averages-daily">
          Podstawowy przydział dnia: {daily.now === daily.then ? `bez zmian, ${zl(daily.now)}` : `${zl(daily.now)} → ${zl(daily.then)}`}.
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          className="btn justify-center"
          disabled={!!reason}
          onClick={() => {
            if (setProposedEnvelopes(month, averages.limits, averages.text)) onClose()
          }}
          data-testid="bridge-new-month-averages-set"
        >
          Ustaw te koperty
        </button>
        {close}
        {reason && <span className="text-[13px] text-warn">{reason}</span>}
      </div>
    </div>
  )
}
