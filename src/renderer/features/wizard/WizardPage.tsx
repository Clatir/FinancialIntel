import { cycleText } from '@shared/calc/cargoWatch'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { addDays, daysInMonth, warsawNow } from '@shared/calc/dates'
import { balanceAt } from '@shared/calc/balances'
import { amountIn, assumedCostsOf, startMonthSpentOf } from '@shared/calc/fleet'
import { byPriority } from '@shared/calc/goals'
import { sum } from '@shared/calc/operations'
import { costsByMonth, firstFullMonth, fullMonthsBefore, monthlyShare, payeeKey, proposeEnvelopes, proposeSalary, recurringPayments } from '@shared/calc/plan'
import { fitEnvelopes, shieldsMinimum, startAccountIds, startEffect, startMoney, startPaidDays, startSplit, startTankItems, startTanks, startTargets } from '@shared/calc/start'
import { countLabel, plural, salariesText } from '@shared/format'
import { envelopeKind, type Goal, type Orders } from '@shared/schema'
import { api } from '../../lib/api'
import { READ_ONLY_MESSAGE, SWITCHING_MESSAGE, useData, useFolderLocked } from '../../store/data'
import { useFleet } from '../../store/fleet'
import { setIctjDir, useIctj } from '../../store/ictj'
import { useRecordList } from '../../store/records'
import { navigate } from '../../store/ui'
import { AmountField, TimeField, plnText } from '../../components/fields'
import { Meter } from '../../components/meters'
import { ShortcutField } from '../../components/ShortcutField'
import { Badge, Empty, Field, NumberField, TextField, Toggle, cx } from '../../components/ui'
import { IconCheck } from '../../components/icons'
import { plDate } from '../../lib/format'
import { useAccounts, useCategories } from '../operations/pickers'
import { addMember, patchMember, useMembers } from '../household/actions'
import { addGoal } from '../starmap/actions'
import { ConfirmButton } from '../../components/ConfirmButton'
import { blockedSteps, cancelWizard, cancelWizardText, finishBlockers, finishWizard, ICTJ_TRACE, noteTrace, patchWizard, quickBlockers, useWizard, WIZARD_STEPS } from './state'
import { quickEnvelopes, quickRestLines } from './quick'

const zl = (grosze: number) => `${plnText(grosze)} zł`
const HULL_MONTHS = 12

function Note({ children }: { children: ReactNode }) {
  return <p className="text-[12px] text-muted">{children}</p>
}

/**
 * Kreator startu (spec, „Kreator startu”, D70): from an empty folder to a running budget – the balances now, the
 * history from mBank, the salary and the layers' targets, the cargo and the envelopes, the split of the money at the
 * start, the ship and its orders. Everything is applied together at „Uruchom budżet”.
 */
export function WizardPage() {
  const w = useWizard()
  const fi = useData((s) => s.fi)
  const started = useData((s) => s.fi?.settings.budget.start ?? null)
  const readOnly = useFolderLocked()
  // Why nothing can be started now (AF-14): the folder's own reason, not the steps' – they may all be filled in.
  const lockedReason = useData((s) => (s.switching ? SWITCHING_MESSAGE : (s.status?.readOnlyReason ?? READ_ONLY_MESSAGE)))
  const saveError = useData((s) => s.save.error)
  const transactions = useRecordList('transactions')
  const containers = useRecordList('containers')
  const allAccounts = useAccounts()
  const accounts = allAccounts.filter((a) => !a.archived)
  const balanceRecords = useRecordList('balances')
  const openings = useMemo(() => new Set(balanceRecords.filter((b) => b.kind === 'opening').map((b) => b.accountId)), [balanceRecords])
  const goalRecords = useRecordList('goals')
  const goals = useMemo(() => byPriority(goalRecords.filter((g) => !g.archived)), [goalRecords])
  const cats = useCategories()
  const fleet = useFleet()
  const { month, date: today } = warsawNow()
  // The months the engine's averages will read (B23, B25): the same proposals as the month's plan later.
  const history = fleet?.historyMonths

  const salaryProposal = useMemo(() => proposeSalary(transactions, month, history), [transactions, month, history])
  const costs = useMemo(() => {
    const months = fullMonthsBefore(transactions, month, HULL_MONTHS, history)
    const by = costsByMonth(transactions)
    return { months: months.length, average: months.length ? Math.round(sum(months.map((m) => by.get(m) ?? 0)) / months.length) : null }
  }, [transactions, month, history])
  const proposals = useMemo(() => recurringPayments(transactions, month, containers, history), [transactions, month, containers, history])
  const chosen = useMemo(() => Object.values(w.cargo), [w.cargo])
  // T45: what this month spent before the start came out of its salary already – a periodic fee's payment is its
  // tank's, never the salary's (N9): of a container now (the operation's link or its line's, in the fee's life – E1-2),
  // or of a proposal chosen (its payments get linked at the start).
  const spentThisMonth = useMemo(() => {
    const chosenKeys = new Set(chosen.filter((p) => p.cycleMonths > 1).map((p) => p.key))
    // The engine's rule (B126): the start is today; the chosen proposals' payments get linked to their containers.
    return startMonthSpentOf(transactions, today, containers, (t) => chosenKeys.has(payeeKey(t)))
  }, [transactions, month, today, containers, chosen])
  // The payments of each periodic fee before the start, as the engine and Ładownia will count them (AP-5, T345, T393 –
  // one rule, `paymentsIndex`): a container's linked payments, a chosen proposal's of its payee from the 1st of the month
  // before (linked to it at the start – T379: paid the month before its due month, T135) – a cycle they paid is paid.
  const paidDays = useMemo(() => startPaidDays(transactions, today, containers, chosen), [transactions, today, containers, chosen])
  // Operations dated after today by account (B127): not in the bank's balance now – the engine takes them on their day.
  const aheadBy = useMemo(() => {
    const out = new Map<string, number>()
    for (const t of transactions) if (t.date > today) out.set(t.accountId, (out.get(t.accountId) ?? 0) + 1)
    return out
  }, [transactions, today])
  const envelopeProposals = useMemo(
    () => proposeEnvelopes(transactions, cats.mains.length ? [...cats.byId.values()] : [], month, [...containers, ...chosen.map((p) => ({ counterparty: p.label, archived: false }))], history),
    [transactions, cats, month, containers, chosen, history]
  )
  if (!fi) return <Empty>Wczytywanie…</Empty>
  if (started && !w.active)
    return (
      <div className="flex h-full items-center justify-center" data-testid="page-wizard">
        <Empty>Budżet działa od {plDate(started)}. Kreator startu jest potrzebny tylko raz.</Empty>
      </div>
    )

  const salary = w.salary ?? salaryProposal?.amount ?? null
  // The engine's rule (T655 – D112 Q11): „Średnie koszty” 0 zł is none – the history's average, as the field left empty.
  const usedCosts = costs.months >= 3 ? costs.average : (assumedCostsOf(w.assumedCosts) ?? costs.average)
  const targets = startTargets(salary, usedCosts, w)
  // An account with its opening balance and the field left empty (B8): what the engine will take at the start – the
  // opening and the operations up to yesterday.
  const fromOpening = (id: string) => balanceAt(id, addDays(today, -1), transactions, balanceRecords)
  // The money at the start of today (R-4, T51): a balance typed „now” less today's operations – what the engine splits;
  // the accounts „Uruchom budżet” writes the openings of (an archived one too, an empty cash field 0 zł – WAR-2).
  const total = startMoney(startAccountIds(allAccounts, w.balances), w.balances, today, transactions, balanceRecords)
  const proposedSplit = startSplit(total, targets, goals)
  const hull = Math.min(Math.max(0, w.hull ?? proposedSplit.hull), Math.max(0, total))
  const goalsSplit = Object.fromEntries(goals.map((g) => [g.id, Math.max(0, w.goals?.[g.id] ?? proposedSplit.goals[g.id] ?? 0)]))
  const goalsTotal = sum(Object.values(goalsSplit))
  // Periodic cargo items (N-PC-7): existing periodic containers and periodic proposals chosen in step 4 – as the engine
  // counts them (a variable bill too – przegląd 2 N3).
  const periodicItems = startTankItems(containers, chosen)
  const tanksSplit = Object.fromEntries(periodicItems.map((item) => [item.key, Math.max(0, w.tanks?.[item.key] ?? 0)]))
  // The first month's tanks and „do planu” by the engine's rule (AP-5): a cycle paid before the start wants nothing.
  const tankPlan = new Map(startTanks(periodicItems.map((item) => ({ ...item, paid: paidDays.get(item.key) ?? [] })), today, tanksSplit).map((t) => [t.key, t]))
  const tanksTotal = sum(Object.values(tanksSplit))
  const overSplit = hull + goalsTotal + tanksTotal > Math.max(0, total)
  const cargoMonthly = sum(containers.filter((c) => !c.archived && c.cycleMonths <= 1).map((c) => amountIn(c, month))) + sum(chosen.filter((p) => p.cycleMonths === 1).map((p) => p.amount))
  // The tanks of the first month as the engine fills them (N9, T29, N-PC-7): a fee due soon catches up unless funded at start.
  const tanksMonthly = sum([...tankPlan.values()].map((t) => t.installment))
  // The proposals with what was typed over them (B75): choosing the cargo again never drops a typed envelope (null –
  // cleared by hand). The proposals fitted to what the salary leaves (KR sp. 5): the averages of 3 months never put the
  // first month's plan over the salary by themselves.
  const typedEnvelopes = Object.fromEntries(Object.entries(w.envelopes).filter((e): e is [string, number] => e[1] != null))
  const proposed = Object.fromEntries(envelopeProposals.envelopes.filter((e) => e.limit > 0 && !(e.categoryId in w.envelopes)).map((e) => [e.categoryId, e.limit]))
  const fit = fitEnvelopes(proposed, salary != null && salary > 0 ? salary - cargoMonthly - tanksMonthly - sum(Object.values(typedEnvelopes)) : Infinity)
  const envelopes: Record<string, number> = { ...Object.fromEntries(Object.entries(fit.envelopes).filter(([, v]) => v > 0)), ...typedEnvelopes }
  const tanksLater = sum(containers.filter((c) => !c.archived && c.cycleMonths > 1).map(monthlyShare)) + sum(chosen.filter((p) => p.cycleMonths > 1).map(monthlyShare))
  const envelopesTotal = sum(Object.values(envelopes))
  const unallocated = (salary ?? 0) - cargoMonthly - tanksMonthly - envelopesTotal
  const dailyTotal = sum(cats.mains.filter((c) => envelopeKind(c) === 'daily').map((c) => envelopes[c.id] ?? 0))
  const orders: Orders = w.orders ?? fi.settings.orders
  // What the start's day does after the split (AF-10, KR.12): the first salary from the shields to the energy, the
  // members' advances into their deposit – the shields on the bridge after „Uruchom budżet”.
  const effect = startEffect({
    total,
    hull,
    goals: goalsTotal,
    tanks: tanksTotal,
    salary,
    spentBefore: spentThisMonth,
    deposit: sum(fi.settings.household.members.map((m) => m.opening?.deposit ?? 0)),
    min: shieldsMinimum(salary, orders.minShieldSalaries, w.shieldSalaries)
  })
  const setOrders = (p: Partial<Orders>) => patchWizard({ orders: { ...orders, ...p } })
  // The averages' first month as the engine reads it (B25).
  const first = history?.[0] ?? firstFullMonth(transactions)
  const chosenCount = proposals.filter((p) => !!w.cargo[p.key]).length
  const allChosen = proposals.length > 0 && chosenCount === proposals.length
  const last = w.step === WIZARD_STEPS.length - 1
  // What „Uruchom budżet” still lacks – and the step each missing thing belongs to (UX-49): its tick says „passed”, the „!” „incomplete”.
  const missing = accounts.filter((a) => a.kind !== 'cash' && w.balances[a.id] == null && !openings.has(a.id)).map((a) => a.name)
  const blocked = blockedSteps({ missing, salary, overSplit })

  // The balances now and the salary: the same fields in their steps and in „Szybki start” (UX-79) – one answer each.
  const balanceFields = (
    <>
      {!accounts.length && (
        <div className="flex flex-col items-start gap-1.5 border-l-2 border-warn pl-2" data-testid="wizard-no-accounts">
          <Note>Budżet nie ma jeszcze żadnego konta – bez kont nie ma czego policzyć. Dodaj konto (np. mBank, gotówkę), potem wróć tu po salda.</Note>
          <button className="btn" onClick={() => navigate({ page: 'settings', tab: 'accounts' })} data-testid="wizard-no-accounts-add">
            Dodaj konto w Ustawieniach
          </button>
        </div>
      )}
      {accounts.map((a) => {
        const opened = openings.has(a.id)
        const ahead = aheadBy.get(a.id) ?? 0
        return (
          <Field
            key={a.id}
            label={a.name}
            labelWidth={140}
            hint={
              opened && w.balances[a.id] == null
                ? `Ma już saldo otwarcia – puste pole: ${zl(fromOpening(a.id))} (saldo otwarcia i operacje do wczoraj).`
                : w.balances[a.id] == null
                  ? a.kind === 'cash'
                    ? 'Gotówka w portfelu – puste = 0 zł.'
                    : 'Potrzebne – 0, jeśli konto jest puste.'
                  : ahead
                    ? `Na koncie ${countLabel(ahead, 'operacja', 'operacje', 'operacji')} z datą po dziś – saldo „teraz” ${ahead === 1 ? 'jej nie obejmuje, budżet odejmie ją w jej dniu' : 'ich nie obejmuje, budżet odejmie je w ich dniu'}.`
                    : undefined
            }
          >
            <div className="flex items-center gap-2">
              <AmountField
                className="w-[140px]"
                value={w.balances[a.id] ?? null}
                allowEmpty
                allowNegative
                onChange={(v) => patchWizard({ balances: { ...w.balances, [a.id]: v } })}
                aria-label={`Saldo ${a.name}`}
                data-testid="wizard-balance"
              />
              <span className="text-muted">zł</span>
            </div>
          </Field>
        )
      })}
    </>
  )
  const salaryField = (
    <Field label="Pensja miesięczna" labelWidth={190} wrapLabel hint={salaryProposal ? `Średnie koszty netto z ${salaryProposal.months.length} pełnych mies.: ${zl(salaryProposal.average)} → propozycja ${zl(salaryProposal.amount)}.` : 'Brak pełnego miesiąca historii – wpisz kwotę.'}>
      <div className="flex items-center gap-2">
        <AmountField className="w-[140px]" value={salary} allowEmpty onChange={(v) => patchWizard({ salary: v })} aria-label="Pensja" data-testid="wizard-salary" />
        <span className="text-muted">zł · z bufora 1. dnia miesiąca</span>
      </div>
    </Field>
  )
  // „Szybki start” (UX-79): the daily envelopes only – the planned ones stay as proposed (the averages, else none).
  const quickCats = quickEnvelopes(cats.mains)
  const planned = Object.entries(envelopes).filter(([id, v]) => v > 0 && envelopeKind(cats.byId.get(id)) === 'planned')
  // Shown in step 4 and in „Szybki start” – never both on the screen.
  const noDailyNote = dailyTotal === 0 && (salary ?? 0) > 0 && (
    <p className="text-[12px] text-warn" data-testid="wizard-no-daily">
      Bez kopert codziennych „Na dziś” będzie od startu 0,00 zł i każdy codzienny wydatek przekroczy przydział. Wpisz koperty codzienne (np. Jedzenie, Transport)
      {unallocated > 0 ? ` – do rozdzielenia zostaje ${zl(unallocated)}` : ''}.
    </p>
  )
  const unallocatedRow = (
    <div className="flex justify-between" data-testid="wizard-unallocated">
      <span className="text-muted">{unallocated < 0 ? 'Plan przekracza pensję o' : 'Niezaplanowane (nadwyżka miesiąca)'}</span>
      <span className={cx('num', unallocated < 0 && 'text-down')}>{zl(Math.abs(unallocated))}</span>
    </div>
  )

  const steps: ReactNode[] = [
    // 0 – the balances now
    <div key="0" className="flex flex-col gap-2">
      {/* The way of three fields (UX-79): the rest of the start as the wizard proposes it. */}
      <div className="flex items-center gap-3 rounded-lg border border-line bg-tint px-3 py-2" data-testid="wizard-quick-offer">
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="text-[13px] text-fg-strong">Szybki start – trzy rzeczy zamiast siedmiu kroków</span>
          <Note>Salda kont, pensja i koperty codzienne; resztę kreator ustawi z wartości domyślnych – zmienisz ją później w Ustawieniach, Planie miesiąca i Stałych kosztach.</Note>
        </div>
        <button className="btn btn-accent shrink-0" onClick={() => patchWizard({ quick: true })} data-testid="wizard-quick-start">
          Szybki start
        </button>
      </div>
      <Note>Saldo każdego konta tak, jak widzisz je teraz w banku (z dzisiejszymi operacjami). Od dziś suma kont = warstwy budżetu.</Note>
      {balanceFields}
      <Note>Konto tradingowe XTB nie należy do budżetu – prowadzi je ICT Trade Journal. Konta zmienisz w Ustawienia → Konta.</Note>
      <WizardHouseholdSection readOnly={readOnly} />
    </div>,
    // 1 – the history
    <div key="1" className="flex flex-col gap-2">
      <Note>Cała dostępna historia z mBanku (lista operacji, CSV) – z niej kreator policzy średnie koszty, pensję, koperty i stałe opłaty. Operacje kategoryzujesz grupami po kontrahencie.</Note>
      <div className="text-[13px]" data-testid="wizard-history">
        {transactions.length ? (
          <>
            W budżecie: <span className="num text-fg-strong">{transactions.length}</span> {plural(transactions.length, 'operacja', 'operacje', 'operacji')}
            {first && <>, pełne miesiące od {first}</>} (do średnich: {Math.min(costs.months, HULL_MONTHS)} mies.).
          </>
        ) : (
          'Brak operacji.'
        )}
      </div>
      <div className="flex items-center gap-2">
        <button className="btn btn-accent" onClick={() => navigate({ page: 'import' })} data-testid="wizard-import">
          Importuj plik z mBanku
        </button>
        <span className="text-[12px] text-dim">Po imporcie wróć przyciskiem „Wróć do kreatora”.</span>
      </div>
      {!transactions.length && <Note>Bez historii kreator nie zaproponuje pensji ani kopert – wpiszesz je sam; możesz to pominąć.</Note>}
    </div>,
    // 2 – the salary and the layers
    <div key="2" className="flex flex-col gap-2.5">
      {salaryField}
      {spentThisMonth > 0 && salary != null && (
        <Note>
          W tym miesiącu wydano już {zl(spentThisMonth)}: pierwsza pensja na resztę miesiąca to {zl(Math.max(0, salary - spentThisMonth))} (pełna od 1.
          następnego miesiąca).
        </Note>
      )}
      <Field label="Bufor płynności (na pensje) – cel w pensjach" labelWidth={190} wrapLabel hint={targets.shields != null ? `Cel bufora: ${zl(targets.shields)}.` : undefined}>
        {/* Never under the minimum of the orders (B84): the shields would stay below it for good. */}
        <NumberField className="w-[70px]" value={w.shieldSalaries} decimals={0} step={1} range={[Math.max(1, orders.minShieldSalaries), 24]} isValid={(v) => v != null && v >= 1 && v <= 24 && v >= orders.minShieldSalaries} onChange={(v) => v != null && patchWizard({ shieldSalaries: v })} aria-label="Bufor w pensjach" />
      </Field>
      <Field
        label="Fundusz awaryjny – cel w miesiącach"
        labelWidth={190} wrapLabel
        hint={targets.hull != null ? `Cel funduszu: ${zl(targets.hull)} (średnie koszty ${zl(usedCosts ?? 0)} × ${w.hullMonths}).` : 'Fundusz potrzebuje średnich kosztów.'}
      >
        <NumberField className="w-[70px]" value={w.hullMonths} decimals={0} step={1} range={[1, 36]} isValid={(v) => v != null && v >= 1 && v <= 36} onChange={(v) => v != null && patchWizard({ hullMonths: v })} aria-label="Fundusz w miesiącach" />
      </Field>
      {costs.months < 3 && (
        <Field label="Średnie koszty miesięczne" labelWidth={190} wrapLabel hint="Historia ma mniej niż 3 pełne miesiące: przyjęta kwota posłuży do celu funduszu i zasięgu, dopóki historia nie urośnie.">
          <AmountField className="w-[140px]" value={w.assumedCosts} allowEmpty onChange={(v) => patchWizard({ assumedCosts: v })} aria-label="Średnie koszty" data-testid="wizard-assumed-costs" />
        </Field>
      )}
    </div>,
    // 3 – the cargo and the envelopes
    <div key="3" className="flex flex-col gap-2.5">
      <div className="flex flex-col">
        <div className="flex items-baseline gap-2">
          <span className="label flex-1">Stałe koszty – powtarzające się płatności z historii</span>
          {proposals.length > 0 && (
            <button
              className="text-[12px] text-accent hover:underline"
              onClick={() => patchWizard({ cargo: allChosen ? Object.fromEntries(Object.entries(w.cargo).filter(([key]) => !proposals.some((p) => p.key === key))) : { ...w.cargo, ...Object.fromEntries(proposals.map((p) => [p.key, p])) } })}
              data-testid="wizard-cargo-all"
            >
              {allChosen ? 'Odznacz wszystkie' : 'Zaznacz stałe płatności'}
            </button>
          )}
        </div>
        {!proposals.length ? (
          <Note>Brak propozycji. Stałe opłaty dodasz w Stałych kosztach.</Note>
        ) : (
          <Note>
            {chosenCount
              ? `Wybrano ${chosenCount} z ${proposals.length} – tylko wybrane staną się stałymi opłatami.`
              : 'Żadna propozycja nie jest jeszcze wybrana – zaznacz te, które mają stać się stałymi opłatami (resztę dodasz później w Stałych kosztach).'}
          </Note>
        )}
        {proposals.length > 0 &&
          proposals.map((p) => (
            <label key={p.key} className="flex items-center gap-2 border-b border-line/60 py-1 last:border-b-0" data-testid="wizard-cargo" data-name={p.label}>
              <input
                type="checkbox"
                checked={!!w.cargo[p.key]}
                onChange={(e) => {
                  const cargo = { ...w.cargo }
                  if (e.currentTarget.checked) cargo[p.key] = p
                  else delete cargo[p.key]
                  patchWizard({ cargo })
                }}
              />
              <span className="min-w-0 flex-1 truncate">{p.label}</span>
              <span className="text-[12px] text-muted">
                {cycleText(p)}
                {p.variable ? ' · zmienna' : ''}
              </span>
              <span className="num w-[90px] text-right">{zl(p.amount)}</span>
            </label>
          ))}
      </div>
      <div className="flex flex-col">
        <span className="label" data-testid="wizard-envelopes-title">
          {envelopeProposals.months.length
            ? `Koperty pierwszego miesiąca – średnie z ${envelopeProposals.months.length} pełnych mies., do 10 zł`
            : 'Koperty pierwszego miesiąca – bez historii: wpisz je sam'}
        </span>
        {cats.mains
          .filter((c) => !c.archived && envelopeKind(c))
          .map((c) => (
            <div key={c.id} className="flex items-center gap-2 py-0.5" data-testid="wizard-envelope" data-name={c.name}>
              <span className="min-w-0 flex-1 truncate">{c.name}</span>
              <span className="text-[12px] text-dim">{envelopeKind(c) === 'daily' ? 'codzienna' : 'planowa'}</span>
              <AmountField
                className="w-[110px]"
                value={envelopes[c.id] ?? null}
                allowEmpty
                placeholder="—"
                onChange={(v) => patchWizard({ envelopes: { ...w.envelopes, [c.id]: v } })}
                aria-label={`Koperta ${c.name}`}
              />
            </div>
          ))}
        {envelopeProposals.uncategorized > 0 && <Note>Bez kategorii średnio {zl(envelopeProposals.uncategorized)} miesięcznie – liczy się do dziennego przydziału.</Note>}
        {fit.fitted && (
          <p className="text-[12px] text-muted" data-testid="wizard-envelopes-fitted">
            Średnie wydatki ({zl(fit.asked)}) są wyższe niż to, co pensja zostawia na koperty – propozycje zmniejszone proporcjonalnie, do 10 zł. Każdą możesz zmienić.
          </p>
        )}
        {noDailyNote}
      </div>
      <div className="border-t border-line pt-1.5 text-[12px]">
        <div className="flex justify-between">
          <span className="text-muted">Pensja</span>
          <span className="num">{zl(salary ?? 0)}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-muted">Stałe koszty + odkładki + koperty</span>
          <span className="num">{zl(cargoMonthly + tanksMonthly + envelopesTotal)}</span>
        </div>
        {tanksMonthly !== tanksLater && (
          <Note>
            {/* Less than later with a cycle paid before the start (AP-5): no catching up – that fee is not set aside again. */}
            Odkładki w tym miesiącu: {zl(tanksMonthly)} –{' '}
            {tanksMonthly < tanksLater && [...tankPlan.values()].some((t) => t.paid) ? 'opłaty zapłacone przed startem nie odkładają się drugi raz' : 'odkładki nadrabiają do terminów opłat'}; potem ok.{' '}
            {zl(tanksLater)} miesięcznie.
          </Note>
        )}
        {unallocatedRow}
        <Note>Podstawowy przydział dzienny: {zl(Math.floor(dailyTotal / daysInMonth(month)))}.</Note>
      </div>
    </div>,
    // 4 – ICTTJ and the goals (D84 C8, N7): short, to skip
    <IctjGoalsStep key="4" goals={goals} />,
    // 5 – the split of the money at the start
    <div key="5" className="flex flex-col gap-2.5">
      <Note>
        Środki na początek dnia startu: <span className="num text-fg-strong" data-testid="wizard-total">{zl(total)}</span> na kontach budżetu (salda z kroku 1 bez dzisiejszych
        operacji – te pójdą z dziennego przydziału). Podział jak przy podziale wpływu: najpierw bufor do celu, potem fundusz, potem cele w kolejności z Celów, reszta zostaje w
        buforze jako „wolne do decyzji”.
      </Note>
      <div className="flex flex-col gap-1">
        <div className="flex items-baseline gap-2">
          <span className="w-[170px] text-muted">Bufor płynności · na pensje</span>
          <span className={cx('num', overSplit ? 'text-down' : 'text-fg-strong')} data-testid="wizard-split-shields">
            {zl(total - hull - goalsTotal - tanksTotal)}
          </span>
          {targets.shields != null && <span className="text-[12px] text-dim">cel {zl(targets.shields)}</span>}
        </div>
        <Meter value={total - hull - goalsTotal - tanksTotal} max={targets.shields} />
        <div className="mt-1 flex items-center gap-2">
          <span className="w-[170px] text-muted">Fundusz awaryjny</span>
          <AmountField className="w-[130px]" value={hull} onChange={(v) => patchWizard({ hull: v ?? 0 })} aria-label="Fundusz na start" data-testid="wizard-split-hull" />
          {targets.hull != null && <span className="text-[12px] text-dim">cel {zl(targets.hull)}</span>}
          {w.hull != null && (
            <button className="text-[12px] text-accent hover:underline" onClick={() => patchWizard({ hull: null })}>
              propozycja
            </button>
          )}
        </div>
        <Meter value={hull} max={targets.hull} />
        {goals.map((g) => (
          <div key={g.id} className="mt-1 flex items-center gap-2" data-testid="wizard-split-goal" data-name={g.name}>
            <span className="w-[170px] truncate text-muted" title={g.name}>
              cel: {g.name}
            </span>
            <AmountField
              className="w-[130px]"
              value={goalsSplit[g.id] ?? 0}
              onChange={(v) => patchWizard({ goals: { ...goalsSplit, [g.id]: Math.max(0, v ?? 0) } })}
              aria-label={`Cel ${g.name} na start`}
              data-testid="wizard-split-goal-input"
            />
            <span className="text-[12px] text-dim">cel {zl(g.target)}</span>
          </div>
        ))}
        {w.goals != null && goals.length > 0 && (
          <button className="self-start text-[12px] text-accent hover:underline" onClick={() => patchWizard({ goals: null })}>
            cele – propozycja
          </button>
        )}
        {periodicItems.map((item) => {
          // A cycle paid before the start (AP-5) has nothing to fill: its tank collects for the next one.
          const planAmount = tankPlan.get(item.key)?.planAmount ?? 0
          return (
            <div key={item.key} className="mt-1 flex items-center gap-2" data-testid="wizard-split-tank" data-name={item.name}>
              <span className="w-[170px] truncate text-muted" title={item.name}>
                odkładka: {item.name}
              </span>
              <AmountField
                className="w-[130px]"
                value={tanksSplit[item.key] ?? 0}
                onChange={(v) => patchWizard({ tanks: { ...tanksSplit, [item.key]: Math.max(0, v ?? 0) } })}
                aria-label={`Odkładka ${item.name} na start`}
                data-testid="wizard-split-tank-input"
              />
              <span className="text-[12px] text-dim">opłata {zl(item.amount)}</span>
              {planAmount > 0 && (tanksSplit[item.key] ?? 0) !== planAmount && (
                <button
                  type="button"
                  className="text-[12px] text-accent hover:underline"
                  onClick={() => patchWizard({ tanks: { ...tanksSplit, [item.key]: planAmount } })}
                  title="Tyle przypada za miesiące cyklu przed startem budżetu – po uzupełnieniu rata odkładki nie musi nadrabiać"
                  data-testid="wizard-split-tank-plan"
                >
                  do planu ({zl(planAmount)})
                </button>
              )}
            </div>
          )
        })}
        {overSplit && (
          <p className="text-[12px] text-down" data-testid="wizard-split-over">
            Fundusz, cele i odkładki ({zl(hull + goalsTotal + tanksTotal)}) przekraczają środki na początek dnia ({zl(Math.max(0, total))}) – zmniejsz je.
          </p>
        )}
      </div>
      <StartEffectRows effect={effect} />
    </div>,
    // 6 – the ship and its orders
    <div key="6" className="flex flex-col gap-2">
      <Field label="Nazwa budżetu" labelWidth={190} wrapLabel>
        <TextField value={w.shipName} onChange={(shipName) => patchWizard({ shipName })} maxLength={40} data-testid="wizard-ship" />
      </Field>
      <span className="label mt-1">Limity i ostrzeżenia (zmienisz je później)</span>
      <Field label="Minimalny bufor (pensje)" labelWidth={190} wrapLabel hint={`Najwyżej cel bufora (${salariesText(w.shieldSalaries)}).`}>
        <NumberField className="w-[70px]" value={orders.minShieldSalaries} decimals={1} step={0.5} isValid={(v) => v != null && v >= 0 && v <= 24 && v <= w.shieldSalaries} onChange={(v) => v != null && setOrders({ minShieldSalaries: v })} />
      </Field>
      <Field label="Limit stałych kosztów (% pensji)" labelWidth={190} wrapLabel>
        <NumberField className="w-[70px]" value={orders.cargoLimitPct} decimals={0} step={5} range={[1, 100]} isValid={(v) => v != null && v >= 1 && v <= 100} onChange={(v) => v != null && setOrders({ cargoLimitPct: v })} />
      </Field>
      <Field label="Cisza nocna" labelWidth={190} wrapLabel hint="Zakup z wpisaną godziną w tym oknie wymaga potwierdzenia i krótkiego wpisu. Ta sama godzina „od” i „do” wyłącza ciszę.">
        <div className="flex items-center gap-2">
          <TimeField className="w-[70px]" value={orders.quietHours.from} onChange={(from) => from && setOrders({ quietHours: { ...orders.quietHours, from } })} aria-label="Cisza od" data-testid="wizard-quiet-from" />
          –
          <TimeField className="w-[70px]" value={orders.quietHours.to} onChange={(to) => to && setOrders({ quietHours: { ...orders.quietHours, to } })} aria-label="Cisza do" data-testid="wizard-quiet-to" />
        </div>
      </Field>
      <Field label="Dziennik od kwoty" labelWidth={190} wrapLabel hint="Od niej nowy sklep albo zakup wyraźnie droższy niż zwykle pyta: plan czy impuls. 0 albo puste – bez pytania.">
        <AmountField className="w-[110px]" value={orders.impulseThreshold} onChange={(v) => setOrders({ impulseThreshold: v ?? 0 })} aria-label="Próg dziennika" />
      </Field>
      <Toggle checked={orders.firewall} onChange={(firewall) => setOrders({ firewall })} label="Firewall: dopłaty do XTB tylko z „wolnego do decyzji”" />
      <span className="label mt-1">Ten komputer</span>
      <Field label="Szybki wpis – skrót" labelWidth={190} wrapLabel hint="Działa w całym systemie; zmień, jeśli koliduje z platformą tradingową.">
        <ShortcutField value={w.shortcut} onChange={(shortcut) => patchWizard({ shortcut })} data-testid="wizard-shortcut" />
      </Field>
      <Toggle checked={w.autostart} onChange={(autostart) => patchWizard({ autostart })} label="Uruchamiaj z Windows (ukryty w zasobniku)" data-testid="wizard-autostart" />
    </div>
  ]

  // „Szybki start” (UX-79, T546): three answers on one screen – everything else the steps' own values (their proposals
  // untouched), counted above as for the steps; „Uruchom budżet” the same.
  const quickScreen = (
    <div className="flex flex-col gap-3" data-testid="wizard-quick">
      <Note>Trzy rzeczy na start budżetu. Resztę kreator weźmie z wartości domyślnych – każdą zmienisz później albo we wszystkich krokach kreatora.</Note>
      <div className="flex flex-col gap-2">
        <span className="label">Salda kont teraz – z dzisiejszymi operacjami</span>
        {balanceFields}
      </div>
      <div className="flex flex-col gap-2">
        <span className="label">Pensja</span>
        {salaryField}
      </div>
      <div className="flex flex-col">
        <span className="label">Koperty codzienne – z nich „Na dziś”</span>
        {quickCats.map((c) => (
          <div key={c.id} className="flex items-center gap-2 py-0.5" data-testid="wizard-quick-envelope" data-name={c.name}>
            <span className="min-w-0 flex-1 truncate">{c.name}</span>
            <AmountField
              className="w-[110px]"
              value={envelopes[c.id] ?? null}
              allowEmpty
              placeholder="—"
              onChange={(v) => patchWizard({ envelopes: { ...w.envelopes, [c.id]: v } })}
              aria-label={`Koperta ${c.name}`}
            />
          </div>
        ))}
        <Note>Podstawowy przydział dzienny: {zl(Math.floor(dailyTotal / daysInMonth(month)))}.</Note>
        {noDailyNote}
      </div>
      <div className="border-t border-line pt-1.5 text-[12px]">{unallocatedRow}</div>
      <div className="flex flex-col gap-0.5" data-testid="wizard-quick-rest">
        <span className="label">Pozostałe ustawienia startu</span>
        {quickRestLines(
          {
            shieldSalaries: w.shieldSalaries,
            hullMonths: w.hullMonths,
            shields: total - hull - goalsTotal - tanksTotal,
            hull,
            others: goalsTotal + tanksTotal,
            planned: { count: planned.length, total: sum(planned.map(([, v]) => v)) },
            containers: chosen.length,
            autostart: w.autostart
          },
          zl
        ).map((line) => (
          <Note key={line}>{line}</Note>
        ))}
      </div>
      <StartEffectRows effect={effect} />
    </div>
  )

  return (
    <div className="flex h-full min-h-0" data-testid="page-wizard">
      <aside className="flex w-[240px] shrink-0 flex-col gap-1 border-r border-line bg-side p-3">
        <div className="px-2.5 pt-1 pb-3">
          <div className="text-[14px] font-semibold text-fg-strong">Kreator startu</div>
          <div className="text-[12px] text-muted">od pustego folderu do działającego budżetu</div>
        </div>
        {w.quick && (
          <div className="flex h-8 items-center gap-2 rounded-lg bg-selected px-2.5 text-[14px] font-semibold text-fg-strong" aria-current="step" data-testid="wizard-step-quick">
            <span className="w-[16px]" />
            Szybki start
          </div>
        )}
        {/* A step chosen leaves „Szybki start” – its answers stay. */}
        {WIZARD_STEPS.map((title, i) => (
          <button
            key={title}
            onClick={() => patchWizard({ step: i, quick: false })}
            className={cx('flex h-8 items-center gap-2 rounded-lg px-2.5 text-left text-[14px]', i === w.step && !w.quick ? 'bg-selected font-semibold text-fg-strong' : 'text-fg hover:bg-selected')}
            title={blocked.get(i)}
            data-testid={`wizard-step-${i}`}
            data-state={blocked.has(i) ? 'blocked' : i < w.step ? 'passed' : undefined}
          >
            {/* A step passed with something missing is marked „!”, not ticked (UX-49). */}
            <span className={cx('num w-[16px] text-[12px]', blocked.has(i) ? 'text-warn' : i < w.step ? 'text-accent' : 'text-dim')}>
              {blocked.has(i) && i < w.step ? '!' : i < w.step ? <IconCheck size={12} /> : i + 1}
            </span>
            {title}
          </button>
        ))}
        <div className="flex-1" />
        <div className="flex flex-col gap-1.5 px-2.5 pb-1">
          <ConfirmButton className="text-left text-[12px] text-dim hover:text-fg-strong" confirmLabel="Przerwij kreator" message={cancelWizardText(w.traces)} onConfirm={cancelWizard} testId="wizard-cancel">
            Przerwij kreator
          </ConfirmButton>
        </div>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="min-h-0 flex-1 overflow-auto">
          <div className="mx-auto flex max-w-[704px] flex-col gap-3 px-8 py-6">
            <h1 className="text-[16px] font-semibold text-fg-strong">{w.quick ? 'Szybki start' : `${w.step + 1}. ${WIZARD_STEPS[w.step]}`}</h1>
            {w.quick ? quickScreen : steps[w.step]}
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2 border-t border-line px-8 py-3">
          {w.quick ? (
            <button className="btn" onClick={() => patchWizard({ quick: false, step: 0 })} title="Pełny kreator – siedem kroków, odpowiedzi zostają" data-testid="wizard-quick-full">
              Wszystkie kroki
            </button>
          ) : (
            <button className="btn" disabled={w.step === 0} onClick={() => patchWizard({ step: w.step - 1 })} data-testid="wizard-back">
              Wstecz
            </button>
          )}
          <span className="flex-1" />
          {!last && !w.quick ? (
            <button className="btn btn-accent" onClick={() => patchWizard({ step: w.step + 1 })} data-testid="wizard-next">
              Dalej
            </button>
          ) : (
            <FinishButton
              locked={readOnly ? lockedReason : null}
              needs={(w.quick ? quickBlockers : finishBlockers)({
                missing,
                salary,
                overSplit
              })}
              saveError={saveError}
              onFinish={() => finishWizard({ salary: salary ?? 0, hull, goals: goalsSplit, tanks: tanksSplit, envelopes })}
            />
          )}
        </div>
      </div>
    </div>
  )
}

/**
 * What „Uruchom budżet” does on its day after the split (AF-10, KR.12): the first salary from the shields to the energy
 * (short – from the hull), the members' advances into their deposit – the shields after them are the bridge's.
 */
function StartEffectRows({ effect }: { effect: ReturnType<typeof startEffect> }) {
  const { salary, deposit } = effect
  if (!salary.due && !deposit.amount) return null
  const from = (shields: number, hull: number) => (hull ? ` (z bufora ${zl(shields)}, z funduszu ${zl(hull)})` : '')
  return (
    <div className="flex flex-col gap-0.5 border-t border-line pt-1.5 text-[12px]" data-testid="wizard-effect">
      <span className="label">W dniu startu</span>
      {salary.due > 0 && (
        <div className="flex items-baseline gap-2" data-testid="wizard-effect-salary">
          <span className="min-w-0 flex-1 text-muted">Pierwsza pensja do budżetu{from(salary.fromShields, salary.fromHull)}</span>
          <span className="num">−{zl(salary.paid)}</span>
        </div>
      )}
      {deposit.amount > 0 && (
        <div className="flex items-baseline gap-2" data-testid="wizard-effect-deposit">
          <span className="min-w-0 flex-1 text-muted">Depozyt domowników – ich zaliczki z kroku 1{from(deposit.fromShields, deposit.fromHull)}</span>
          <span className="num">−{zl(deposit.amount)}</span>
        </div>
      )}
      <div className="flex items-baseline gap-2">
        <span className="min-w-0 flex-1 text-fg">Bufor po starcie (na Pulpicie)</span>
        {/* Red only for an amount below zero (green / red only for plus / minus – przegląd N5 11); below the orders' minimum
            the accent, as the course paints it, with the warning under it. */}
        <span className={cx('num', effect.shields < 0 ? 'text-down' : effect.belowMin ? 'text-warn' : 'text-fg-strong')} data-testid="wizard-effect-shields" data-state={effect.shields < 0 ? 'minus' : effect.belowMin ? 'below-min' : undefined}>
          {zl(effect.shields)}
        </span>
      </div>
      {salary.alarm === 'red' && (
        <p className="text-[12px] text-down" data-testid="wizard-effect-partial">
          Na pierwszą pensję brakuje {zl(salary.due - salary.paid)} – zmniejsz fundusz, cele albo odkładki.
        </p>
      )}
      {salary.alarm === 'yellow' && <p className="text-[12px] text-warn">Bufor nie starcza na pierwszą pensję – brak ({zl(salary.fromHull)}) weźmie fundusz (Ostrzeżenie).</p>}
      {effect.belowMin && salary.alarm !== 'red' && (
        <p className="text-[12px] text-warn" data-testid="wizard-effect-below-min">
          Bufor po starcie jest poniżej minimum z limitów – podsumowanie dnia od pierwszego dnia pokaże ostrzeżenie. Zmniejsz fundusz albo cele, jeśli bufor ma być pełniejszy.
        </p>
      )}
    </div>
  )
}

/**
 * „Uruchom budżet” with its reason beside it (AP-15, AF-14): the folder's own reason when nothing can be written, else
 * what the steps still need; a write the folder refuses now – said before the click (the start waits for it).
 */
function FinishButton({ locked, needs, saveError, onFinish }: { locked: string | null; needs: readonly string[]; saveError: string | null; onFinish: () => Promise<boolean> }) {
  const [busy, setBusy] = useState(false)
  const why = locked ?? (needs.length ? `Potrzebne: ${needs.join('; ')}.` : null)
  return (
    <>
      {why ? (
        <span className="max-w-[420px] text-right text-[12px] text-muted" data-testid="wizard-finish-why">
          {why}
        </span>
      ) : (
        saveError && (
          <span className="max-w-[420px] text-right text-[12px] text-warn" data-testid="wizard-finish-save-error">
            Zapis w folderze teraz się nie udaje ({saveError}) – budżet wystartuje dopiero, gdy folder przyjmie zmiany.
          </span>
        )
      )}
      <button
        className="btn btn-accent"
        disabled={!!why || busy}
        title={why ?? undefined}
        onClick={() => {
          setBusy(true)
          void onFinish().finally(() => setBusy(false))
        }}
        data-testid="wizard-finish"
      >
        Uruchom budżet
      </button>
    </>
  )
}

/** A member's balance at the start is one of the two (UX-6): the tooltip of the field off while the other has an amount. */
const OPENING_EITHER = 'Albo ma oddać, albo zaliczka'

function WizardHouseholdSection({ readOnly }: { readOnly: boolean }) {
  const members = useMembers().filter((m) => !m.archived)
  const [name, setName] = useState('')
  const add = () => {
    if (readOnly || !name.trim()) return
    if (addMember(name)) noteTrace(`domownik „${name.trim()}”`)
    setName('')
  }
  return (
    <div className="mt-2 flex flex-col gap-2 border-t border-line pt-2.5 text-[12px]" data-testid="wizard-household">
      <span className="label">Domownicy i rozliczenia na start (opcjonalnie)</span>
      <Note>Osoby, z którymi dzielisz wydatki. Jeśli na start ktoś ma Ci oddać za wcześniejsze zakupy albo trzymasz jego zaliczkę na koncie, wpisz kwotę.</Note>
      <div className="flex flex-col gap-1.5">
        {members.map((m) => {
          // Either owed or a deposit (UX-6): the empty field is off while the other has an amount – never one zeroed
          // without a word. Both set (an older record): both stay open, a change of one clears the other as before.
          const owedOff = !m.opening.owed && m.opening.deposit > 0
          const depositOff = !m.opening.deposit && m.opening.owed > 0
          return (
            <div key={m.id} className="flex flex-wrap items-center gap-2" data-testid="wizard-member-row" data-name={m.name}>
              <span className="w-[120px] truncate text-fg-strong" title={m.name}>
                {m.name}
              </span>
              <label className={cx('flex items-center gap-1.5 text-muted', owedOff && 'opacity-60')} title={owedOff ? `${OPENING_EITHER} – żeby wpisać „ma oddać”, wyczyść zaliczkę.` : undefined} data-testid="wizard-member-owed-label">
                <span>ma oddać</span>
                <AmountField
                  className="w-[100px]"
                  value={m.opening.owed || null}
                  allowEmpty
                  placeholder="0,00"
                  disabled={readOnly || owedOff}
                  onChange={(v) => patchMember(m.id, { opening: { owed: Math.max(0, v ?? 0), deposit: 0, since: null } })}
                  aria-label={`${m.name} ma oddać`}
                  data-testid="wizard-member-owed"
                />
              </label>
              <label className={cx('flex items-center gap-1.5 text-muted', depositOff && 'opacity-60')} title={depositOff ? `${OPENING_EITHER} – żeby wpisać zaliczkę, wyczyść „ma oddać”.` : undefined} data-testid="wizard-member-deposit-label">
                <span>zaliczka</span>
                <AmountField
                  className="w-[100px]"
                  value={m.opening.deposit || null}
                  allowEmpty
                  placeholder="0,00"
                  disabled={readOnly || depositOff}
                  onChange={(v) => patchMember(m.id, { opening: { owed: 0, deposit: Math.max(0, v ?? 0), since: null } })}
                  aria-label={`${m.name} zaliczka`}
                  data-testid="wizard-member-deposit"
                />
              </label>
            </div>
          )
        })}
      </div>
      <div className="flex items-center gap-2">
        <TextField className="w-[180px]" value={name} onChange={setName} placeholder="Imię domownika, np. Ania" maxLength={40} data-testid="wizard-member-name" />
        <button type="button" className="btn" disabled={readOnly || !name.trim()} onClick={add} data-testid="wizard-member-add">
          Dodaj domownika
        </button>
      </div>
    </div>
  )
}

/**
 * The step „ICTTJ i cele” (D84 C8, N7): the ICT Trade Journal folder of this computer (its own path proposed) – the
 * goals of its forecast become the ship's – and own goals added quickly. Both can wait: Ustawienia → ICTTJ, Mapa
 * gwiezdna.
 */
function IctjGoalsStep({ goals }: { goals: Goal[] }) {
  const snap = useIctj((s) => s.snap)
  const readOnly = useFolderLocked()
  const [suggested, setSuggested] = useState<string | null>(null)
  const [name, setName] = useState('')
  const [target, setTarget] = useState<number | null>(null)
  useEffect(() => {
    void api.ictjSuggest().then(setSuggested, () => setSuggested(null))
  }, [])
  // The folder of ICTTJ stays this computer's when the wizard is broken off – and the goals of its forecast in the data.
  const use = async (dir: string) => {
    await setIctjDir(dir)
    noteTrace(ICTJ_TRACE)
  }
  const pick = async () => {
    const dir = await api.ictjPickDir()
    if (dir) await use(dir)
  }
  const add = () => {
    if (readOnly || !name.trim() || !target || target <= 0) return
    addGoal({ name, target, deadline: null })
    noteTrace(`cel „${name.trim()}”`)
    setName('')
    setTarget(null)
  }
  return (
    <div className="flex flex-col gap-2.5">
      <Note>Folder ICT Trade Journal (opcjonalnie): FI czyta z niego wypłaty z konta tradingowego i cele scenariusza prognozy. Bez ICTTJ – pomiń ten krok.</Note>
      <div className="flex items-center gap-2 text-[12px]" data-testid="wizard-ictj">
        <span className="num min-w-0 flex-1 truncate text-fg-strong" title={snap.dir ?? ''}>
          {snap.dir ?? '—'}
        </span>
        <Badge tone={snap.status === 'ok' ? 'up' : 'default'}>{snap.status === 'ok' ? 'czytany' : snap.dir ? 'niedostępny' : 'nie wybrano'}</Badge>
        {suggested && suggested !== snap.dir && (
          <button className="btn btn-accent" disabled={readOnly} onClick={() => void use(suggested)} data-testid="wizard-ictj-suggested" title={suggested}>
            Użyj folderu ICTTJ z tego komputera
          </button>
        )}
        <button className="btn" disabled={readOnly} onClick={() => void pick()} data-testid="wizard-ictj-pick">
          Wybierz folder…
        </button>
      </div>
      <div className="flex flex-col">
        <span className="label">Cele – w kolejności priorytetów</span>
        {!goals.length ? (
          <Note>Brak celów. Cele ze scenariusza ICTTJ pojawią się po wybraniu folderu; własny dodasz niżej albo później w Celach.</Note>
        ) : (
          goals.map((g) => (
            <div key={g.id} className="flex items-center gap-2 border-b border-line/60 py-1 last:border-b-0" data-testid="wizard-goal" data-name={g.name}>
              <span className="min-w-0 flex-1 truncate">{g.name}</span>
              {g.source === 'ictj' && <Badge tone="accent">ICTTJ</Badge>}
              <span className="num w-[110px] text-right">{zl(g.target)}</span>
            </div>
          ))
        )}
      </div>
      <div className="flex items-center gap-2">
        <TextField className="w-[200px]" value={name} onChange={setName} placeholder="Nazwa celu" data-testid="wizard-goal-name" />
        <AmountField className="w-[120px]" value={target} allowEmpty onChange={setTarget} aria-label="Kwota celu" data-testid="wizard-goal-target" />
        <button className="btn" disabled={readOnly || !name.trim() || !target || target <= 0} onClick={add} data-testid="wizard-goal-add">
          Dodaj cel
        </button>
      </div>
      <Note>Kolejność celów, terminy i archiwizację zmienisz w Celach.</Note>
    </div>
  )
}
