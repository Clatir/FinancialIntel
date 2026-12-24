/**
 * What a row of the list of matters does (W1): its answers in place – the same actions, toasts and „Cofnij” as on the
 * screens that own the matter – and where its text leads. One set for every place of the list, a computer's and the
 * phone's; at most two buttons are seen, the rest is under „…”. Nothing is counted here: a click writes what the row shows.
 */
import type { RecordEntry } from '@shared/api'
import { surePair } from '@shared/calc/dock'
import type { Matter } from '@shared/calc/matters'
import { countLabel } from '@shared/format'
import { noNarrowing } from '@shared/operationsView'
import type { Collection } from '@shared/paths'
import type { RecordTypes } from '@shared/records'
import type { Container, Loan, Scheduled, Transaction } from '@shared/schema'
import { amountsHidden, plnText } from '../../components/fields'
import { api, errorMessage } from '../../lib/api'
import { openBankFile } from '../../store/bankFiles'
import { NEWER_RECORD_MESSAGE, useData } from '../../store/data'
import { fleetNow } from '../../store/fleet'
import { focusRecord, navigate, toast } from '../../store/ui'
import { addProposals, archiveContainer, ignorePrice, ignoreProposal, keepContainer, linkFoundPayments, payDues, settleDue, updatePrice } from '../cargo/actions'
import { cargoWatchNow } from '../cargo/status'
import { confirmTopUp, dockDelivery } from '../dock/actions'
import { deliveriesNow, openDocking } from '../dock/state'
import { keepAdvances, repayAdvances } from '../household/actions'
import { dismissDuplicate, mergeDuplicateGroup } from '../import/DuplicatesPanel'
import { keepReturned, removeReturned } from '../import/returned'
import { coverEnvelope } from '../month/actions'
import { showEnvelope } from '../month/EnvelopeBars'
import { openOperation, openRefundables, showFilter } from '../operations/state'
import { addOtherSide, dismissTransfer, joinTransfers } from '../operations/transfers'
import { planTransfer, recordPayment } from '../radar/actions'
import { futureNow } from '../radar/future'
import { executeDay, tickDay } from '../radar/scheduled'
import { openSettlements } from '../radar/settlements'
import { openSensor } from '../sensors/open'
import { closeReturn, dismissAnomalies } from '../sensors/state'
import { dismissCorrection, explainCorrection, transferIssueOf } from './state'

const zl = (grosze: number) => `${plnText(grosze)} zł`

/** The windows a list opens itself (`useMatterWindows`). */
export interface MatterUi {
  /** The pairs of transfers of before 1.7.0, before they are joined. */
  pairs: () => void
  /** „Pokryj z koperty…” of an envelope over its limit, the envelope to take from chosen there. */
  cover: (envelope: string) => void
}

export interface MatterButton {
  /** `<list's prefix>-<id>`. */
  id: string
  label: string
  /** The tooltip: what it does beyond its name. */
  hint?: string
  /** The answer that settles the matter: in the accent's frame. */
  main?: boolean
  /** Writes to the folder: off while the folder is only to read. */
  writes?: boolean
  /** `false` – nothing written: the next click is a new try, not a double click's second one. */
  run: (ui: MatterUi) => unknown
}

export interface MatterButtons {
  /** Seen in the row, two at most. */
  shown: MatterButton[]
  /** Under „…”. */
  more: MatterButton[]
}

const NO_BUTTONS: MatterButtons = { shown: [], more: [] }

/** What the button was for changed meanwhile (another computer, another window): said – never a click that does nothing. */
function gone(): false {
  toast('Ta sprawa zmieniła się przed chwilą – nic nie zapisano.', 'info', 6000)
  return false
}

const recordOf = <C extends Collection>(collection: C, id: string | undefined): RecordEntry<RecordTypes[C]> | undefined => (id ? useData.getState().records[collection][id] : undefined)

/** Runs with the matter's record as it is now; one a newer version wrote is only read here – nothing said as done. */
function changing<T>(entry: { record: T; readOnly?: boolean } | undefined, run: (record: T) => unknown): unknown {
  if (!entry) return gone()
  if (entry.readOnly) {
    toast(NEWER_RECORD_MESSAGE, 'error', 8000)
    return false
  }
  return run(entry.record)
}

const onFee = (m: Matter, run: (c: Container) => unknown) => () => changing(recordOf('containers', m.ref), run)
const onPlan = (m: Matter, run: (s: Scheduled) => unknown) => () => changing(recordOf('scheduled', m.ref), run)

function showOperation(id: string | undefined): void {
  const t = recordOf('transactions', id)?.record
  if (t) openOperation(t)
  else navigate({ page: 'operations' })
}

const showFee = (m: Matter) => (m.ref ? focusRecord('container', m.ref, { page: 'cargo' }) : navigate({ page: 'cargo' }))

/** The buttons of a matter, in the order they are shown; a warning without an answer and an announcement have none. */
export function matterButtons(m: Matter): MatterButtons {
  if (m.group === 'info' || m.elsewhere) return NO_BUTTONS
  // What opens the matter's own screen or window – its text does the same.
  const open = (label: string, main = false): MatterButton => ({ id: 'open', label, main, run: (ui) => openMatter(m, ui) })
  switch (m.kind) {
    case 'fees':
      return feeButtons(m)
    case 'cargo': {
      const show: MatterButton = { id: 'show', label: 'Pokaż w Stałych kosztach', run: () => showFee(m) }
      if (m.price == null) return { shown: [dropFee(m), keepFee(m)], more: [show] }
      const to = m.price
      return {
        shown: [
          { id: 'price', label: amountsHidden() ? 'Zaktualizuj cenę' : `Zaktualizuj do ${zl(to)}`, hint: 'Nowa kwota od tego miesiąca; wcześniejsze miesiące liczą się dotychczasową', main: true, writes: true, run: onFee(m, (c) => updatePrice(c, to)) },
          { id: 'price-no', label: 'To nie zmiana ceny', hint: 'Ta kwota nie będzie już proponowana', writes: true, run: onFee(m, (c) => ignorePrice(c, to)) }
        ],
        more: [show]
      }
    }
    case 'dock':
      if (m.group === 'warn') return NO_BUTTONS
      if (!m.split) return { shown: [open('Podziel')], more: [] }
      return { shown: [{ id: 'split', label: 'Podziel', hint: 'Zapisuje ten podział. Pieniądze są już w budżecie, nic się nie przesuwa', main: true, writes: true, run: () => splitNow(m) }, open('Inaczej…')], more: [] }
    case 'firewall':
      return {
        shown: [
          { id: 'open', label: 'Potwierdź', hint: 'To świadoma decyzja. Ostrzeżenie zostaje do końca miesiąca', main: true, writes: true, run: () => (m.ref ? confirmTopUp(m.ref) : gone()) },
          { id: 'firewall-show', label: 'Pokaż', run: () => showOperation(m.ref) }
        ],
        more: []
      }
    case 'folder':
      return { shown: [open(m.ref ? 'Pokaż folder' : 'Synchronizacja')], more: [] }
    case 'uncategorized':
      return { shown: [open('Uzupełnij')], more: [] }
    case 'duplicates': {
      const key = m.ref
      if (!key) return { shown: [open('Pokaż i scal')], more: [] }
      const different: MatterButton = { id: 'dismiss', label: 'Dwie różne', hint: 'Obie operacje zostają, ta para nie będzie zgłaszana', writes: true, run: () => dismissDuplicate(key) }
      if (m.check) return { shown: [open('Sprawdź'), different], more: [] }
      return { shown: [{ id: 'merge', label: 'Ta sama, scal', hint: 'Zostaje jedna operacja, z danymi z obu', main: true, writes: true, run: () => mergeDuplicateGroup(key) }, different], more: [open('Wszystkie możliwe duplikaty')] }
    }
    case 'returned':
      return {
        shown: [
          { id: 'open', label: 'Usuń', hint: 'Usuwa ją znowu z budżetu', main: true, writes: true, run: () => (recordOf('transactions', m.ref) ? removeReturned(m.ref!) : gone()) },
          { id: 'dismiss', label: 'Zostaw', hint: 'Zostaje w budżecie i nie będzie zgłaszana', writes: true, run: () => (recordOf('transactions', m.ref) ? keepReturned(m.ref!) : gone()) }
        ],
        more: [{ id: 'returned-show', label: 'Pokaż w Operacjach', run: () => showOperation(m.ref) }]
      }
    case 'transfers':
      return transferButtons(m, open)
    case 'corrections': {
      const later = m.ref ?? ''
      const real: MatterButton = { id: 'dismiss', label: 'To nie powtórzenie', hint: 'Obie korekty zostają, ta para nie będzie zgłaszana', writes: true, run: () => dismissCorrection(later) }
      if (!m.explains) return { shown: [open('Pokaż korektę'), real], more: [] }
      return { shown: [open('Pokaż korektę'), { id: 'explain', label: 'Wyjaśniona', hint: 'Korekta zostaje i nie będzie zgłaszana, także jako powtórzona', writes: true, run: () => explainCorrection(later, true) }], more: [real] }
    }
    case 'correction':
      return {
        shown: [
          { id: 'explain', label: 'Wyjaśniona', hint: 'Korekta zostaje w saldzie i nie będzie zgłaszana', main: true, writes: true, run: () => (recordOf('transactions', m.ref) ? explainCorrection(m.ref!) : gone()) },
          open('Pokaż')
        ],
        more: []
      }
    case 'anomalies':
      return { shown: [{ id: 'anomaly-ok', label: 'To w porządku', hint: 'Nie będzie zgłaszane', main: true, writes: true, run: () => dismissAnomalies(m.signals ?? (m.ref ? [m.ref] : [])) }, open('Pokaż')], more: [] }
    case 'repayments':
      return { shown: [open('Przypisz')], more: [] }
    case 'advances':
      return {
        shown: [
          { id: 'open', label: 'Spłać', hint: 'Wpłaty wyrównują najpierw to, co jest do oddania; reszta zostaje zaliczką', main: true, writes: true, run: () => (m.ref ? repayAdvances(m.ref) : gone()) },
          { id: 'dismiss', label: 'Zostaw', hint: 'Zostają zaliczką na przyszłość i nie będą zgłaszane', writes: true, run: () => (m.ref ? keepAdvances(m.ref) : gone()) }
        ],
        more: [{ id: 'settle', label: 'Pokaż rozliczenia', run: () => openSettlements(m.ref) }]
      }
    // Its answers are `CashRepay`'s; these stand under „…”.
    case 'refunds':
      return { shown: [], more: [{ id: 'settle', label: 'Rozlicz', hint: 'Zakupy, wpłaty i nadwyżki tej osoby w Nadchodzących', run: () => openSettlements(m.ref) }, open('Pokaż zakupy')] }
    case 'returns':
      return { shown: [open('Pokaż zakup'), { id: 'return-close', label: 'Zamknij', hint: 'Zwrot nie jest już oczekiwany', writes: true, run: () => changing(recordOf('transactions', m.ref), (t: Transaction) => closeReturn(t)) }], more: [] }
    case 'loan':
      if (!m.taken) return { shown: [open('Pokaż')], more: [] }
      return { shown: [{ id: 'pay', label: 'Wykonaj teraz', hint: `Zapisuje ratę ${zl(m.amount ?? 0)} z dzisiejszą datą`, main: true, writes: true, run: () => payInstallment(m) }, open('Pokaż')], more: [] }
    case 'plan':
      return planButtons(m, open('Pokaż w Nadchodzących'))
    case 'account': {
      const show = open('Pokaż w Nadchodzących')
      if (!m.source) return { shown: [show], more: [] }
      return { shown: [{ id: 'transfer', label: 'Zaplanuj przelew', hint: `Zapisuje dziś przelew z konta ${m.source} i otwiera go w Operacjach`, main: true, writes: true, run: () => coverAccount(m) }, show], more: [] }
    }
    case 'ictj':
      return { shown: [open('Ustawienia ICTTJ')], more: [] }
    case 'import':
      return { shown: [m.key.startsWith('bankfile:') ? open('Otwórz plik', true) : open('Otwórz Import')], more: [] }
    case 'recurring':
      return {
        shown: [
          { id: 'add', label: 'Dodaj do stałych kosztów', main: true, writes: true, run: () => onProposal(m, (p) => addProposals([p]).length > 0) },
          { id: 'dismiss', label: 'Nie proponuj', writes: true, run: () => onProposal(m, ignoreProposal) }
        ],
        more: [open('Pokaż w Stałych kosztach')]
      }
    case 'alarm':
      return coverButtons(m)
    // Their own parts (`BalanceCheck`, `LootChoice`), and what is only announced.
    default:
      return NO_BUTTONS
  }
}

/** „Zrezygnowano”: the fee is dropped – it still counts to the month's end. */
const dropFee = (m: Matter): MatterButton => ({ id: 'drop', label: 'Zrezygnowano', hint: 'Opłata znika ze stałych kosztów; do końca miesiąca jeszcze się liczy', writes: true, run: onFee(m, (c) => archiveContainer(c, true)) })
/** „Płacę dalej”: the earlier months' dues go, this month's stays to be paid (T375). */
const keepFee = (m: Matter): MatterButton => ({ id: 'keep', label: 'Płacę dalej', hint: 'Opłata zostaje. Zaległe terminy z wcześniejszych miesięcy znikają, termin tego miesiąca czeka na płatność', writes: true, run: onFee(m, keepContainer) })

/**
 * A fee overdue: one row answers all its dues. The money already in the budget under another name is linked instead of
 * paid again; a due today's payment would not close (`FeeToPay.today` null – it would pay another one) is not offered it.
 */
function feeButtons(m: Matter): MatterButtons {
  const today = m.pay?.today ?? null
  const found = m.pay?.found ?? []
  const pay: MatterButton[] = today?.length
    ? [
        {
          id: 'pay',
          label: 'Zapłacone dziś',
          hint: `Dopisuje ${today.length > 1 ? `${countLabel(today.length, 'płatność', 'płatności', 'płatności')} z dzisiejszą datą, razem ${zl(today.reduce((a, d) => a + d.amount, 0))}` : `płatność ${zl(today[0]!.amount)} z dzisiejszą datą`}`,
          main: !found.length,
          writes: true,
          run: () => {
            const c = recordOf('containers', m.ref)?.record
            return c ? payDues(c, today) : gone()
          }
        }
      ]
    : []
  const link: MatterButton[] = found.length
    ? [
        {
          id: 'link',
          label: 'Połącz',
          hint: `${found.length > 1 ? 'Te wydatki stają się' : 'Ten wydatek staje się'} płatnością opłaty; nic nie jest dopisywane`,
          main: true,
          writes: true,
          run: () => {
            const c = recordOf('containers', m.ref)?.record
            return c ? linkFoundPayments(c, found.map((x) => x.id)) : gone()
          }
        }
      ]
    : []
  const due = m.due
  const settle: MatterButton[] = due
    ? [
        {
          id: 'fees-settle',
          label: 'Zapłacone poza budżetem',
          hint: 'Gotówką albo z konta spoza budżetu, bez operacji tutaj. Zaległe terminy z wcześniejszych miesięcy znikają, termin tego miesiąca czeka na płatność',
          writes: true,
          run: onFee(m, (c) => settleDue(c, due))
        }
      ]
    : []
  const show: MatterButton = { id: 'show', label: 'Pokaż w Stałych kosztach', run: () => showFee(m) }
  const first = link.length ? link : pay.length ? pay : settle
  const rest = [...(link.length ? pay : []), ...(first === settle ? [] : settle), ...(m.quiet ? [keepFee(m)] : []), show]
  return { shown: [...first, ...(m.quiet ? [dropFee(m)] : [])], more: rest }
}

/** The split shown confirmed at once (A2): the same delivery, still a sure pair – `dockDelivery`, as the window's „Podziel”. */
function splitNow(m: Matter): boolean {
  const d = deliveriesNow().find((x) => x.key === m.ref)
  return d && surePair(d) ? dockDelivery(d, null) : gone()
}

function transferButtons(m: Matter, open: (label: string, main?: boolean) => MatterButton): MatterButtons {
  if (!m.ref) return { shown: [open('Połącz…')], more: [] }
  const issue = () => transferIssueOf(m.ref)
  const lone = m.ref.startsWith('transfer-lone:')
  return {
    shown: [
      {
        id: 'open',
        label: lone ? 'Dopisz drugą stronę' : 'Połącz',
        hint: lone ? 'Drugie konto dostaje kwotę tego przelewu' : 'Dwie operacje stają się jedną, saldo liczy ją raz',
        main: true,
        writes: true,
        run: () => {
          const i = issue()
          return !i ? gone() : i.kind === 'lone' ? addOtherSide(i.tx) : void joinTransfers([i])
        }
      },
      {
        id: 'dismiss',
        label: 'Zostaw tak',
        hint: lone ? 'Druga strona jest poza budżetem; przelew nie będzie zgłaszany' : 'To dwa różne przelewy; nie będą zgłaszane',
        writes: true,
        run: () => {
          const i = issue()
          return i ? dismissTransfer(i) : gone()
        }
      }
    ],
    more: [
      { id: 'transfer-show', label: 'Pokaż w Operacjach', run: () => openMatter(m) },
      { id: 'transfer-preview', label: 'Wszystkie takie przelewy', run: (ui) => ui.pairs() }
    ]
  }
}

/** An installment of a loan taken, late: what the row says, paid today. */
function payInstallment(m: Matter): boolean {
  const loan = fleetNow()?.loans.find((l) => l.loan.id === m.ref)
  if (!loan?.overdue || loan.overdue.amount !== m.amount) return gone()
  return recordPayment(loan, loan.overdue.amount, fleetNow()!.today) != null
}

function planButtons(m: Matter, show: MatterButton): MatterButtons {
  const day = m.day ?? ''
  // Done meanwhile (its operation came with an import or from the phone): never done twice.
  const waiting = (run: (s: Scheduled) => unknown) =>
    onPlan(m, (s) => (futureNow().reminders.some((d) => d.scheduled.id === s.id && d.date === day && (d.state === 'late' || d.state === 'today')) ? run(s) : gone()))
  const tick: MatterButton = { id: 'tick', label: 'Odhacz', hint: 'Zrobione, bez operacji w budżecie', main: m.amount == null, writes: true, run: waiting((s) => tickDay(s, day)) }
  if (m.amount == null) return { shown: [tick], more: [show] }
  return { shown: [{ id: 'pay', label: 'Wykonaj teraz', hint: `Zapisuje operację ${zl(m.amount)} z dzisiejszą datą`, main: true, writes: true, run: waiting((s) => executeDay(s, day, true) != null) }, tick], more: [show] }
}

/** „Zaplanuj przelew”: the money a payment lacks, from the account that has it (its operation opens – the day may be changed). */
function coverAccount(m: Matter): unknown {
  const a = futureNow().accounts.find((x) => x.accountId === m.ref)
  return a?.short && a.source ? planTransfer(a) : gone()
}

/** A fee found in the history, as proposed now. */
function onProposal(m: Matter, run: (p: ReturnType<typeof cargoWatchNow>['fresh'][number]) => unknown): unknown {
  const p = cargoWatchNow().fresh.find((x) => x.key === m.ref)
  return p ? run(p) : gone()
}

/** An envelope over its limit: covered from the one named, or from another chosen in the window. */
function coverButtons(m: Matter): MatterButtons {
  const c = m.cover
  if (!c) return NO_BUTTONS
  return {
    shown: [
      {
        id: 'cover',
        label: `Pokryj z ${c.fromName}`,
        hint: `Przenosi ${zl(c.amount)} limitu z tej koperty; razem limity się nie zmieniają`,
        main: true,
        writes: true,
        run: () => {
          const f = fleetNow()
          const [from, to] = [c.from, c.to].map((id) => f?.envelopes.find((e) => e.categoryId === id))
          // As the row said it: the reserve and the overrun may have changed since.
          if (!f || !from || !to || Math.min(to.spent - to.limit, from.left) !== c.amount) return gone()
          return coverEnvelope(f.month, c.from, c.to, c.amount, { from: c.fromName, to: c.toName })
        }
      },
      { id: 'cover-other', label: 'Inna koperta', writes: true, run: (ui) => ui.cover(c.to) }
    ],
    more: [{ id: 'show', label: 'Pokaż wydatki koperty', run: () => showEnvelope(fleetNow()?.month ?? '', c.to) }]
  }
}

/**
 * Where a matter is seen in full: the click on its text, a click in the detached window. Writes nothing. `ui` – the
 * list's own windows; without them (the detached window's click) the list on its screen has them.
 */
export function openMatter(m: Matter, ui?: MatterUi): void {
  switch (m.kind) {
    case 'fees':
    case 'cargo':
    case 'asteroid':
    case 'end':
      return showFee(m)
    case 'recurring':
      return navigate({ page: 'cargo' })
    case 'dock':
      return openDocking(m.ref ?? m.key.replace(/^dock:/, ''))
    case 'firewall':
    case 'correction':
    case 'corrections':
    case 'repayments':
    case 'returned':
      return showOperation(m.ref)
    case 'folder':
      if (m.ref) return void api.showGhostFolder(m.ref).catch((e: unknown) => toast(errorMessage(e), 'error', 6000))
      return navigate({ page: 'sync' })
    case 'uncategorized': {
      const f = fleetNow()
      showFilter({ period: f?.started && f.start ? { kind: 'range', from: f.start, to: null } : { kind: 'all' }, ...noNarrowing(), marks: ['uncategorized'] })
      return navigate({ page: 'operations' })
    }
    case 'duplicates':
      return navigate({ page: 'import' })
    case 'transfers': {
      if (!m.ref) return ui ? ui.pairs() : navigate({ page: 'inbox' })
      const issue = transferIssueOf(m.ref)
      return issue ? openOperation(issue.kind === 'lone' ? issue.tx : issue.keep) : navigate({ page: 'operations' })
    }
    // One member's purchases still to be paid back (AP-19, AF-58) – never everybody's of the whole history.
    case 'refunds':
      return openRefundables(m.ref)
    case 'advances':
      return openSettlements(m.ref)
    case 'anomalies':
      return openSensor(m.ref)
    case 'returns':
      return openSensor(`return:${m.ref ?? ''}`)
    case 'loan':
      return m.ref ? focusRecord('loan', m.ref, { page: 'radar' }) : navigate({ page: 'radar' })
    case 'plan':
      return m.ref ? focusRecord('buoy', m.ref, { page: 'radar' }) : navigate({ page: 'radar' })
    case 'account':
    case 'pit38':
      return navigate({ page: 'radar' })
    case 'ictj':
      return navigate({ page: 'settings', tab: 'ictj' })
    case 'import':
      return m.ref && m.key.startsWith('bankfile:') ? void openBankFile(m.ref) : navigate({ page: 'import' })
    case 'balances':
      return navigate({ page: 'settings', tab: 'accounts' })
    case 'alarm':
      return openAlarm(m)
    // The surplus of the month before, the envelopes: Plan miesiąca.
    default:
      return navigate({ page: 'month' })
  }
}

/** An alarm opens where it is decided (N28): the fees' share and a tank short in Stałe koszty, an operation, the month's plan. */
function openAlarm(m: Matter): void {
  if (m.alarm === 'sinking-short' && recordOf('containers', m.ref)) return showFee(m)
  if (m.alarm === 'cargo-over' || m.alarm === 'sinking-short') return navigate({ page: 'cargo' })
  // A top-up of XTB against the firewall, or with the firewall off: its operation.
  if (m.alarm === 'firewall' || !m.alarm) return showOperation(m.ref)
  navigate({ page: 'month' })
}
