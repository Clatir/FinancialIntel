/**
 * „Do zrobienia” (W1) in the window: the one list of matters (`shared/calc/matters.ts`), counted once for everything that
 * shows it – the menu's counter, Pulpit's card, the whole screen, the detached window, the reports, the spoken briefing
 * and the phone. What each row's buttons do: `matterActions.ts`.
 */
import { useContext, useEffect } from 'react'
import { shallow } from 'zustand/shallow'
import { doubleCorrections } from '@shared/calc/balances'
import { confirmationsOf, importsOf } from '@shared/calc/briefing'
import type { FleetState } from '@shared/calc/fleet'
import { dockingsByTx } from '@shared/calc/fleet'
import { skippedDebtsOf } from '@shared/calc/household'
import { DUPLICATES_LISTED, inboxStarted, topUpsToConfirm, uncategorizedOf, type DuplicatePair, type ReturnedOperation, type Uncategorized } from '@shared/calc/inbox'
import { matters, type MatterKind, type Matters } from '@shared/calc/matters'
import type { CategoryIndex } from '@shared/calc/operations'
import type { DuplicateGroup } from '@shared/import/duplicates'
import { feePayeeKey } from '@shared/import/feePayee'
import type { SettingsFile } from '@shared/schema'
import { fileErrorCount } from '../../app/syncNotices'
import { plnText } from '../../components/fields'
import { CompactContext } from '../../components/ui'
import { useNewBankFiles } from '../../store/bankFiles'
import { canWrite, listOf, updateRecord, updateSettings, useData, type RecordMaps } from '../../store/data'
import { useFleet } from '../../store/fleet'
import { useGhosts } from '../../store/ghosts'
import { useIctj } from '../../store/ictj'
import { publishInboxCount, stageInboxCount } from '../../store/inboxCount'
import { useMachine } from '../../store/machine'
import { toast } from '../../store/ui'
import { asLeft, leftNow, undoable } from '../../store/undo'
import { useCargoDays, useCargoPlanned, useCargoStatuses, useCargoWatch } from '../cargo/status'
import { useDeliveries } from '../dock/state'
import { duplicateBlocked, useFirstDuplicateCount, useKnownDuplicates } from '../import/DuplicatesPanel'
import { useFirstDeletedRead, useReturned } from '../import/returned'
import { useCategories } from '../operations/pickers'
import { transferIssuesNow, transferIssuesOf, transferKey } from '../operations/transfers'
import { useFuture } from '../radar/future'
import { useAnomalies, useReturns } from '../sensors/state'

/** The whole list counts the duplicates a while after the last change (0,6 s at 150 tys. operacji – never while typing). */
export const DUPLICATES_AFTER_MS = 3000

const zl = (grosze: number) => `${plnText(grosze)} zł`

/** Counted once per its arguments: the same objects give the same result to every screen that asks. */
function remembered<A extends readonly unknown[], R>(count: (...args: A) => R): (...args: A) => R {
  let last: { args: A; out: R } | null = null
  return (...args) => {
    if (last && last.args.length === args.length && last.args.every((x, i) => Object.is(x, args[i]))) return last.out
    const out = count(...args)
    last = { args, out }
    return out
  }
}

type Data = ReturnType<typeof useData.getState>
type Dismissed = SettingsFile['settings']['import']['notDuplicates']

// The passes over all the operations, each only when what it reads changes – never with every other part of the list.
const uncategorizedIn = remembered((transactions: RecordMaps['transactions'], from: string | null, drafts: Data['drafts']) => uncategorizedOf(listOf(transactions), from, drafts))
// A balance confirmed twice on two computers before the sync (B129) – not the pairs said to be two corrections.
const correctionsIn = remembered((transactions: RecordMaps['transactions'], dismissed: Dismissed) => doubleCorrections(listOf(transactions)).filter((c) => !dismissed[correctionKey(c.later.id)]))
// Transfers of before 1.7.0 (F10): two sides of one move, a side twice, a side missing – not a side twice a confirmation's
// correction made up for (the operation's editor still offers joining it, asking first – F12). The balances and the
// accounts are read inside, from the store's state of now.
const transfersIn = remembered((transactions: RecordMaps['transactions'], _balances: RecordMaps['balances'], _accounts: SettingsFile['settings']['accounts'], _dismissed: Dismissed) =>
  transferIssuesOf(listOf(transactions), useData.getState())
    .filter((issue) => !(issue.kind === 'double' && issue.settled))
    .map((issue) => ({ issue, key: transferKey(issue) }))
)
const returnedIn = remembered((back: ReturnType<typeof useReturned>) =>
  back.map(({ tx, deleted, format }): ReturnedOperation => ({ id: tx.id, accountId: tx.accountId, date: tx.date, amount: tx.amount, name: tx.counterparty || tx.bank?.counterparty || tx.title, deletedAt: deleted.deletedAt, cameWith: format }))
)
// The top-ups of XTB against the firewall found only in the bank, to confirm (DO sp. 12): not the ones with a docking.
const topUpsIn = remembered((fleet: FleetState, deliveries: ReturnType<typeof useDeliveries>, dockings: RecordMaps['dockings']) => {
  const docked = dockingsByTx(listOf(dockings))
  return topUpsToConfirm(fleet.alarms, deliveries, (id) => docked.has(id), fleet.today)
})
// A member's advances for the future that left their debt unpaid (AP-4) – not those said „zostaw”.
const advancesIn = remembered((fleet: FleetState, dismissed: Dismissed) => skippedDebtsOf(fleet.household, fleet.receivables.members, dismissed))

/**
 * The possible duplicates as last counted (W4) which are still there: an operation deleted or merged since, a pair said
 * „dwie różne” – no longer. A few of them come with their operations, the one typed by hand first: the user knows it.
 */
const duplicatesIn = remembered((groups: readonly DuplicateGroup[], transactions: RecordMaps['transactions'], dismissed: Dismissed): { count: number; pairs: DuplicatePair[] } => {
  const left = groups.filter((g) => !dismissed[g.key] && [g.keep, ...g.remove].every((id) => transactions[id]))
  if (left.length > DUPLICATES_LISTED) return { count: left.length, pairs: [] }
  return {
    count: left.length,
    pairs: left.map((g) => ({
      key: g.key,
      operations: [g.keep, ...g.remove]
        .map((id) => transactions[id]!.record)
        .sort((a, b) => Number(!!a.bank) - Number(!!b.bank))
        .map((t) => ({ name: t.counterparty || t.bank?.counterparty || t.title || 'bez nazwy', amount: t.amount, date: t.date, bank: !!t.bank })),
      ...(g.conflict || g.accountUnsure || duplicateBlocked(g, transactions) ? { check: true } : {})
    }))
  }
})

/** What the list is counted from: each the same object while its content is the same. */
interface Parts {
  fleet: FleetState
  fi: SettingsFile
  transactions: RecordMaps['transactions']
  containers: RecordMaps['containers']
  balances: RecordMaps['balances']
  dockings: RecordMaps['dockings']
  drafts: Data['drafts']
  conflicts: number
  problems: number
  cats: CategoryIndex
  deliveries: ReturnType<typeof useDeliveries>
  ictjProblem: string | null
  cargo: ReturnType<typeof useCargoStatuses>
  payDays: ReturnType<typeof useCargoDays>
  planned: ReturnType<typeof useCargoPlanned>
  watch: ReturnType<typeof useCargoWatch>
  future: ReturnType<typeof useFuture>
  bankFiles: ReturnType<typeof useNewBankFiles>
  anomalies: ReturnType<typeof useAnomalies>
  returns: ReturnType<typeof useReturns>
  back: ReturnType<typeof useReturned>
  ghosts: ReturnType<typeof useGhosts.getState>['list']
  groups: readonly DuplicateGroup[]
  hidden: ReadonlySet<string> | undefined
  elsewhere: ReadonlySet<MatterKind> | undefined
  /** The texts carry amounts: written again when they are masked or shown (Ctrl+$). */
  hideAmounts: boolean
}

const NOTHING: Uncategorized = { count: 0, amount: 0, from: null }

function count(p: Parts): Matters {
  const { fleet, fi } = p
  const s = fi.settings
  const dismissed = s.import.notDuplicates
  const containers = listOf(p.containers)
  const names = new Map(containers.map((c) => [c.id, c.name]))
  const accounts = new Map(s.accounts.map((a) => [a.id, a.name]))
  // The data's tasks from the wizard's start on (AP-25, ME sp. 3) – not from an opening balance alone.
  const started = inboxStarted(fleet.started, s.budget.start)
  const duplicates = duplicatesIn(p.groups, p.transactions, dismissed)
  return matters({
    fleet,
    started,
    containers,
    transactions: listOf(p.transactions),
    ...importsOf(s),
    confirmations: confirmationsOf(s.accounts, listOf(p.balances)),
    label: (id) => names.get(id) ?? p.cats.label(id),
    accountName: (id) => accounts.get(id) ?? 'Konto',
    accountOf: (id) => p.transactions[id]?.record.accountId,
    feeRefused: (id, payee) => !!dismissed[feePayeeKey(id, payee)],
    money: zl,
    members: s.household.members,
    deliveries: p.deliveries,
    ictjProblem: p.ictjProblem,
    cargo: p.cargo,
    payDays: p.payDays,
    planned: p.planned,
    scheduled: p.future.reminders,
    accounts: p.future.accounts,
    watch: p.watch,
    bankFiles: p.bankFiles,
    anomalies: p.anomalies,
    returns: p.returns,
    firewallOff: !s.orders.firewall,
    topUps: topUpsIn(fleet, p.deliveries, p.dockings),
    conflicts: p.conflicts,
    problems: p.problems,
    uncategorized: started ? uncategorizedIn(p.transactions, fleet.start, p.drafts) : NOTHING,
    duplicates: duplicates.count,
    pairs: duplicates.pairs,
    corrections: correctionsIn(p.transactions, dismissed),
    transfers: transfersIn(p.transactions, p.balances, s.accounts, dismissed),
    returned: returnedIn(p.back),
    advances: advancesIn(fleet, dismissed),
    ghosts: p.ghosts,
    hidden: p.hidden,
    elsewhere: p.elsewhere
  })
}

let last: { parts: Parts; out: Matters } | null = null

function mattersOf(parts: Parts): Matters {
  if (last && shallow(last.parts, parts)) return last.out
  const out = count(parts)
  last = { parts, out }
  return out
}

/** The list as last counted: a click made in the detached window finds its matter in it (`matterActions.ts`). */
export const lastMatters = (): Matters | null => last?.out ?? null

const NO_MATTERS: Matters = { rows: [], info: [], count: 0 }

/**
 * What a phone leaves to a computer: the folder's conflicts (their comparison is there) – and, while it does not read
 * ICTTJ's folder, the split of an inflow from XTB and a top-up to confirm: their entries are not known here.
 */
const ON_COMPUTER: ReadonlySet<MatterKind> = new Set<MatterKind>(['folder'])
const ON_COMPUTER_NO_ICTJ: ReadonlySet<MatterKind> = new Set<MatterKind>(['folder', 'dock', 'firewall'])

/** The one list of matters now – the same object for every screen that shows it while nothing it reads changes. */
export function useMatters(): Matters {
  const fleet = useFleet()
  const fi = useData((s) => s.fi)
  const transactions = useData((s) => s.records.transactions)
  const containers = useData((s) => s.records.containers)
  const balances = useData((s) => s.records.balances)
  const dockings = useData((s) => s.records.dockings)
  const drafts = useData((s) => s.drafts)
  const conflicts = useData((s) => s.conflicts.length)
  const problems = useData((s) => fileErrorCount(s.problems))
  const cats = useCategories()
  const deliveries = useDeliveries()
  const ictjProblem = useIctj((s) => (s.snap.dir && s.snap.status !== 'ok' ? s.snap.message : null))
  const ictjRead = useIctj((s) => s.snap.status === 'ok')
  const cargo = useCargoStatuses()
  const payDays = useCargoDays()
  const planned = useCargoPlanned()
  const watch = useCargoWatch()
  const future = useFuture()
  const bankFiles = useNewBankFiles()
  const anomalies = useAnomalies()
  const returns = useReturns()
  const back = useReturned()
  const ghosts = useGhosts((g) => g.list)
  const groups = useKnownDuplicates()
  const phone = useContext(CompactContext)
  const hideAmounts = useMachine((s) => s.prefs.hideAmounts)
  // The matters another card of Pulpit asks about now, by their keys (`loot:<miesiąc>`, `dock:<dostawa>`): neither listed
  // nor counted anywhere. Give the same Set while its keys are the same. No such card yet.
  const hidden: ReadonlySet<string> | undefined = undefined
  if (!fleet || !fi) return NO_MATTERS
  return mattersOf({
    fleet,
    fi,
    transactions,
    containers,
    balances,
    dockings,
    drafts,
    conflicts,
    problems,
    cats,
    deliveries,
    ictjProblem,
    cargo,
    payDays,
    planned,
    watch,
    future,
    bankFiles,
    anomalies,
    returns,
    back,
    ghosts,
    groups,
    hidden,
    elsewhere: phone ? (ictjRead ? ON_COMPUTER : ON_COMPUTER_NO_ICTJ) : undefined,
    hideAmounts
  })
}

/**
 * How many matters wait – the host of the counter: the side menu, the phone's watcher. It alone starts the first count of
 * the duplicates and the first read of the deleted operations after a folder opens, and publishes the count for the
 * phone's bar (`store/inboxCount`).
 */
export function useInboxCountHost(): number {
  useFirstDuplicateCount()
  useFirstDeletedRead()
  const count = useMatters().count
  stageInboxCount(count)
  useEffect(() => publishInboxCount(count), [count])
  return count
}

/** A transfer's report (F10) as it is now – the list may have changed since it was shown. */
export const transferIssueOf = (ref: string | undefined): ReturnType<typeof transferIssuesNow>[number] | null => (ref ? (transferIssuesNow().find((i) => transferKey(i) === ref) ?? null) : null)

/** The key of a correction said to be no repeat (B129) – in the list of the import's „no duplicates”. */
const correctionKey = (id: string) => `correction:${id}`

function markCorrection(id: string, on: boolean): boolean {
  return updateSettings((f) => {
    const { [correctionKey(id)]: _gone, ...rest } = f.settings.import.notDuplicates
    return { ...f, settings: { ...f.settings, import: { ...f.settings.import, notDuplicates: on ? { ...rest, [correctionKey(id)]: new Date().toISOString() } : rest } } }
  })
}

/** „To nie powtórzenie”: the two corrections are both real – the report goes for good. */
export function dismissCorrection(id: string): void {
  if (!markCorrection(id, true)) return
  // Like „to w porządku” and „zostaje” (AP-22, ME sp. 1): said, with „Cofnij” – the report comes back.
  toast('Korekty zostają – nie będzie zgłaszana.', 'info', 7000, { label: 'Cofnij', run: () => void markCorrection(id, false) })
}

/**
 * „Wyjaśniona”: a balance correction raises no warning any more, as in the operation's editor. `repeated` – it looks
 * repeated too (`Matter.explains`): the one answer says it is not. One „Cofnij” takes back all of it.
 */
export function explainCorrection(id: string, repeated = false): boolean {
  if (!canWrite() || !updateRecord('transactions', id, (t) => ({ ...t, explained: true }))) return false
  const left = leftNow('transactions', id)
  if (repeated) markCorrection(id, true)
  toast('Korekta salda oznaczona jako wyjaśniona.', 'success', 8000, {
    label: 'Cofnij',
    run: () => {
      if (!canWrite() || !undoable([id], (x) => asLeft('transactions', x, left), 'korekty').length) return
      updateRecord('transactions', id, ({ explained: _gone, ...t }) => t)
      if (repeated) markCorrection(id, false)
    }
  })
  return true
}
