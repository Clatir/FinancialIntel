import { create } from 'zustand'
import { warsawNow } from '@shared/calc/dates'
import { containerRecord, draftFromPayment, linkPayments } from '../cargo/actions'
import { startAccountIds, startOpenings } from '@shared/calc/start'
import { openingOf } from '@shared/calc/balances'
import { counterpartyKey } from '@shared/import/classify'
import type { RecurringPayment } from '@shared/calc/plan'
import { balanceSchema, budgetNameOf, SCHEMA_VERSION, type Balance, type Container, type MonthPlan, type Orders, type SettingsFile } from '@shared/schema'
import { DEFAULT_QUICK_SHORTCUT } from '@shared/machine'
import { newId } from '@shared/ids'
import { api, errorMessage } from '../../lib/api'
import { monthLabel, plDate } from '../../lib/format'
import { addRecord, canWrite, listOf, saveFirst, unsavedNote, unsavedOf, updateRecord, updateSettings, useData, writeStart, type StartAnswer, type StartLeft, type StartRecord } from '../../store/data'
import { setMachinePrefs, useMachine } from '../../store/machine'
import { setTrayPrefs } from '../../store/tray'
import { navigate, toast } from '../../store/ui'
import { editPlan, plannedOf } from '../month/actions'
import { playSound } from '../../lib/sounds'
import { folderIsEmpty } from './quick'

export const WIZARD_STEPS = ['Konta i salda', 'Historia z mBanku', 'Pensja i warstwy', 'Stałe koszty i koperty', 'ICTTJ i cele', 'Podział środków', 'Limity i ostrzeżenia'] as const

/** The start wizard's answers (spec, „Kreator startu”); applied together at the end. */
export interface WizardState {
  /** The wizard runs (the import page offers the way back). */
  active: boolean
  step: number
  /**
   * „Szybki start” (UX-79): the balances, the salary and the daily envelopes on one screen – every other answer as the
   * wizard proposes it (or as typed in its steps before); started by the same „Uruchom budżet”.
   */
  quick: boolean
  /** Balance in the bank now, per account (null = not typed). */
  balances: Record<string, number | null>
  salary: number | null
  shieldSalaries: number
  hullMonths: number
  /** Average costs assumed while the history is shorter than 3 full months. */
  assumedCosts: number | null
  /**
   * The first month's envelopes typed by hand, over the proposals (B75: a change of the cargo proposes the rest again, never
   * these); null = cleared by hand.
   */
  envelopes: Record<string, number | null>
  /** Recurring payments chosen for the cargo (by key). */
  cargo: Record<string, RecurringPayment>
  /** The hull at the start (null = the docking order's proposal). */
  hull: number | null
  /** The goals' money at the start (null = the docking order's proposal – N7). */
  goals: Record<string, number> | null
  /** Initial money in periodic cargo tanks at the start (N-PC-7), keyed by container id or chosen proposal key. */
  tanks: Record<string, number> | null
  shipName: string
  orders: Orders | null
  shortcut: string
  autostart: boolean
  /** What the wizard has already written into the folder (members, goals): it stays when the wizard is broken off (AP-22). */
  traces: string[]
}

const initial = (): WizardState => ({
  active: false,
  step: 0,
  quick: false,
  balances: {},
  salary: null,
  shieldSalaries: 3,
  hullMonths: 6,
  assumedCosts: null,
  envelopes: {},
  cargo: {},
  hull: null,
  goals: null,
  tanks: null,
  shipName: '',
  orders: null,
  shortcut: DEFAULT_QUICK_SHORTCUT,
  autostart: true,
  traces: []
})

export const useWizard = create<WizardState>(() => initial())

/**
 * The wizard's answers kept on this computer (AP-8, AF-11): typed and not applied yet, they live through a restart – one
 * draft per data folder (its accounts, its goals), until the budget starts or the wizard is broken off.
 */
const DRAFT_KEY = 'fi.wizard.draft:'
/** The same folder whatever the case and the trailing separator (Windows paths). */
const folderKey = (dir: string) => dir.replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase()
const draftKey = (dir: string) => `${DRAFT_KEY}${folderKey(dir)}`
/** The folder's wizard has opened by itself once on this computer (UX-79): never again by itself there. */
const AUTO_KEY = 'fi.wizard.auto:'

function storage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage
  } catch {
    return null
  }
}

/** The draft of the folder shown; null = none (or one this version cannot read – started afresh). */
export function wizardDraftOf(dir: string): WizardState | null {
  try {
    const raw = storage()?.getItem(draftKey(dir))
    if (!raw) return null
    const kept = JSON.parse(raw) as { v?: unknown; state?: unknown }
    if (kept.v !== 1 || !kept.state || typeof kept.state !== 'object') return null
    const state = { ...initial(), ...(kept.state as Partial<WizardState>), active: true }
    return Number.isInteger(state.step) && state.step >= 0 && state.step < WIZARD_STEPS.length ? state : { ...state, step: 0 }
  } catch {
    return null
  }
}

function keepDraft(dir: string, w: WizardState): void {
  try {
    storage()?.setItem(draftKey(dir), JSON.stringify({ v: 1, at: new Date().toISOString(), state: w }))
  } catch {
    /* a full or blocked storage: the answers stay for this session */
  }
}

function dropDraft(dir: string | undefined): void {
  if (!dir) return
  try {
    storage()?.removeItem(draftKey(dir))
  } catch {
    /* ignore */
  }
}

const shownDir = () => useData.getState().status?.dataDir

// The answers kept as they change, while the wizard runs.
useWizard.subscribe((w) => {
  const dir = shownDir()
  if (w.active && dir) keepDraft(dir, w)
})

/** „Uruchom budżet” of this window on its way (`finishWizard`): the start coming to the window is its own. */
let finishing = false

const leftText = (traces: readonly string[]) => (traces.length ? ` Zostaje w folderze: ${traces.join(', ')}.` : '')

/** The budget started on another computer while the wizard ran here (T51, T633): what is said, and what the wizard left. */
export function startedElsewhereText(start: string, by: string | null, traces: readonly string[]): string {
  const where = by ? `na komputerze ${by}` : 'na drugim komputerze'
  return `Budżet uruchomiono ${where} (działa od ${plDate(start)}) – kreator tutaj zamknięty, jego odpowiedzi nie zostały użyte.${leftText(traces)}`
}

/**
 * The start in fi.json stamped by this computer while the wizard ran (T633): brought back from the history or a backup – or
 * another computer's start in a conflict's copy kept or merged in „Synchronizacja” – a neutral word, no source named.
 */
export function startSignedHereText(start: string, traces: readonly string[]): string {
  return `Budżet ma już start (działa od ${plDate(start)}) – kreator zamknięty, jego odpowiedzi nie zostały użyte.${leftText(traces)}`
}

/**
 * A running budget's wizard closed (T51, T633): a start already there never replaced by this one's answers – the draft
 * goes, the wizard closes with a word (once: closed already – said already). WizardPage shows „Budżet działa od…”.
 * fi.json stamped by this computer (`updatedBy` – its main process writes the versions brought back: `historyRestore`,
 * `backupRecover`, their „Cofnij” – and a conflict's copy kept or merged, `resolveConflict` / `mergeConflict`) gets a
 * neutral word – the start may be another computer's; any other stamp – or one this window cannot tell – is another
 * computer's start.
 */
function closeStartedElsewhere(start: string, by: string | null): void {
  dropDraft(shownDir())
  const w = useWizard.getState()
  if (!w.active) return
  const me = useData.getState().appInfo?.machineName
  useWizard.setState(initial())
  toast(me && by === me ? startSignedHereText(start, w.traces) : startedElsewhereText(start, by, w.traces), 'info', 12_000)
}

// A folder shown (the start, another folder): its own draft, if the budget is not running yet; a running budget's goes.
// The start coming while the folder is shown – another computer's or a restore here (not this window's „Uruchom budżet”):
// the wizard closes.
useData.subscribe((s, prev) => {
  const dir = s.status?.dataDir
  const shown = s.phase === 'ready' && (prev.phase !== 'ready' || dir !== prev.status?.dataDir)
  const start = s.fi?.settings.budget.start
  if (shown && dir) {
    if (start) {
      dropDraft(dir)
      if (useWizard.getState().active) useWizard.setState(initial())
    } else useWizard.setState(wizardDraftOf(dir) ?? initial())
  } else if (dir && start && !prev.fi?.settings.budget.start) {
    if (finishing) dropDraft(dir)
    else closeStartedElsewhere(start, s.fi?.updatedBy ?? null)
  }
})

export function startWizard(): void {
  const fi = useData.getState().fi
  // A running budget is never restarted from here: the start would reset the layers' history.
  if (fi?.settings.budget.start) {
    useWizard.setState(initial())
    navigate({ page: 'wizard' })
    return
  }
  // Already running (the banner, the palette – AF-11): back to it with every answer, never from the start.
  if (useWizard.getState().active) {
    navigate({ page: 'wizard' })
    return
  }
  useWizard.setState({
    ...initial(),
    active: true,
    shipName: budgetNameOf(fi?.settings.shipName),
    shieldSalaries: fi?.settings.layers.shieldSalaries ?? 3,
    hullMonths: fi?.settings.layers.hullMonths ?? 6,
    assumedCosts: fi?.settings.layers.assumedCosts ?? null,
    orders: fi?.settings.orders ?? null,
    // This computer's own choices (N100): its shortcut, its start with Windows – on unless switched off here before.
    shortcut: useMachine.getState().prefs.quickShortcut || DEFAULT_QUICK_SHORTCUT
  })
  void api.trayPrefs().then(
    (p) => {
      if (useWizard.getState().active) useWizard.setState({ autostart: p.launchAtLogin || !p.autostartAsked })
    },
    () => undefined
  )
  navigate({ page: 'wizard' })
}

/**
 * The mark of a wizard opened by itself, set before it opens (UX-79, T546): false – this computer keeps no mark (storage
 * blocked), and then the wizard never opens by itself – it would at every opening of the folder.
 */
function markAutoOpened(dir: string): boolean {
  const s = storage()
  if (!s) return false
  try {
    const key = `${AUTO_KEY}${folderKey(dir)}`
    if (s.getItem(key)) return false
    s.setItem(key, new Date().toISOString())
    return s.getItem(key) != null
  } catch {
    return false
  }
}

let autoOpenInstalled = false

/**
 * The folder shown while it could not be written – only to read, or brought by a switch from Settings still holding the
 * window (`switchFolder` shows it with `switching` on, then takes it off): looked at once it can (T546). Never marked
 * while it waits; another folder shown – that one instead.
 */
let autoOpenWaiting: string | null = null

/**
 * A new empty folder opens the start wizard by itself (UX-79, D106 pkt 11, T546) – once per folder on this computer: the
 * mark is kept the moment it opens, so a wizard left without „Uruchom budżet” (another screen, „Przerwij kreator”, the
 * window closed) never comes back by itself; the banner stays the way to it. Only a folder shown with no record and no
 * problem file, its budget not running, writable (one only to read, or shown during a switch from Settings, waits – it is
 * looked at once the folder takes writes and the switch is over), and not in the test runs that switch it off
 * (`AppInfo.wizardAuto`). The main window only – the phone never installs it. After the wizard's own subscription above:
 * a draft of the folder is in place before `startWizard` looks at it.
 */
export function initWizardAutoOpen(): void {
  if (autoOpenInstalled) return
  autoOpenInstalled = true
  useData.subscribe((s, prev) => {
    const dir = s.status?.dataDir
    if (s.phase !== 'ready' || !dir) return
    if (prev.phase !== 'ready' || dir !== prev.status?.dataDir) autoOpenWaiting = dir
    else if (autoOpenWaiting !== dir) return
    if (s.status?.readOnly || s.switching) return
    autoOpenWaiting = null
    if (!s.fi || s.fi.settings.budget.start || s.appInfo?.wizardAuto === false) return
    if (!folderIsEmpty(s.records) || s.problems.length || s.conflicts.length) return
    if (markAutoOpened(dir)) startWizard()
  })
}

export const patchWizard = (p: Partial<WizardState>) => useWizard.setState(p)

/** Something the wizard wrote at once (a member, a goal): said when it is broken off, for it stays in the folder. */
export const noteTrace = (text: string): void => useWizard.setState((w) => (w.traces.includes(text) ? w : { traces: [...w.traces, text] }))

/** The traces the wizard knows of besides its members and goals (AP-25): ICTTJ's folder chosen, an import made meanwhile. */
export const ICTJ_TRACE = 'cele prognozy ICT Trade Journal (folder ICTTJ zostaje wybrany na tym komputerze)'
export const IMPORT_TRACE = 'operacje z importu'

/** An import done (its batch `after`, none before it or another) while the wizard runs: a trace of it (AP-25, KR sp. 6). */
export function noteImportTrace(before: string | null, after: string | null): void {
  if (after && after !== before && useWizard.getState().active) noteTrace(IMPORT_TRACE)
}

/**
 * The question when the wizard is broken off (AP-22, KR.30): what is lost and what stays – and where it goes away. The
 * answers are all that is lost: „Uruchom budżet” writes nothing of the start before the folder took fi.json (T446).
 */
export function cancelWizardText(traces: readonly string[]): string {
  const where = ['w Ustawieniach', 'w Celach', ...(traces.includes(IMPORT_TRACE) ? ['w Imporcie („Cofnij import”)'] : [])]
  const whereText = `${where.slice(0, -1).join(', ')} albo ${where.at(-1)}`
  return `Odpowiedzi kreatora (salda, plan, wybór stałych opłat) przepadną, budżet się nie uruchomi.${traces.length ? ` Zostaje w folderze: ${traces.join(', ')} – usuniesz to ${whereText}.` : ''}`
}

export function cancelWizard(): void {
  useWizard.setState(initial())
  dropDraft(shownDir())
  navigate({ page: 'bridge' })
}

export { blockedSteps, finishBlockers, quickBlockers } from './blockers'

/** How long the start waits for fi.json on the disk before it says the folder is slow (and waits on – T446). */
const START_WRITE_MS = 15_000
/** A slow folder at „Uruchom budżet” (T446): the start waits for fi.json – nothing of it is written before the folder took it. */
export const SLOW_START_TEXT = 'Folder zapisuje wolno – start czeka, aż przyjmie ustawienia budżetu; salda otwarcia, plan i stałe opłaty zapiszą się zaraz po nich.'

/** The wizard's answers kept for the folder shown again (a start the folder refused – they must outlive a restart). */
function keepShownDraft(): void {
  const dir = shownDir()
  const w = useWizard.getState()
  if (dir && w.active) keepDraft(dir, w)
}

/** The budget did not start (AF-14): said with the reason, the answers kept for „Uruchom budżet” once more. */
function notStarted(text: string): false {
  keepShownDraft()
  toast(`Budżet nie wystartował – ${text.charAt(0).toLowerCase()}${text.slice(1)}`, 'error', 12_000)
  return false
}

/** What the last steps give „Uruchom budżet”: the first month's salary and envelopes, the split of the money at the start. */
interface StartInput {
  salary: number
  hull: number
  goals: Record<string, number>
  tanks?: Record<string, number>
  envelopes: Record<string, number>
}

/** A chosen proposal at the start: the container of its payee there already (`id` only) or a new one (`record`). */
interface StartContainer {
  proposal: RecurringPayment
  id: string
  record: Container | null
}

/** The start's records, built and checked by their schemas before fi.json leaves the window (T446, przegląd 4 N5). */
interface BuiltStart {
  openings: Balance[]
  plan: MonthPlan
  containers: StartContainer[]
  /** The initial money of the periodic fees' tanks, by container id (N-PC-7). */
  tanks: Record<string, number>
}

/** An active container of the payee in the window now – another than `except` (the start's own). */
const containerOfPayee = (key: string, except?: string): Container | undefined =>
  listOf(useData.getState().records.containers).find((c) => !c.archived && c.id !== except && counterpartyKey(c.counterparty) === key)

/** A record of the start that the schema refuses, by name – the start writes nothing then (T446). */
class StartRecordError extends Error {}

function checked<T>(what: string, build: () => T): T {
  try {
    return build()
  } catch (e) {
    const issue = (e as { issues?: Array<{ path?: PropertyKey[] }> }).issues?.[0]
    throw new StartRecordError(`nie da się zapisać rekordu startu: ${what}${issue?.path?.length ? ` (pole ${issue.path.map(String).join('.')})` : ''}`)
  }
}

/**
 * The start's records before fi.json (T446): the openings at the start of today (an opening typed before the wizard gets
 * the new amount and day), this month's plan, a container for each chosen proposal (one of its payee there already – that
 * one; a new one with its id known, so fi.json keeps its tank). Each checked by its schema: one refused throws – nothing
 * written.
 */
function buildStart(w: WizardState, o: StartInput, today: string, month: string): BuiltStart {
  const s = useData.getState()
  const now = new Date().toISOString()
  const txs = listOf(s.records.transactions)
  const balances = listOf(s.records.balances)
  const name = (accountId: string) => s.fi?.settings.accounts.find((a) => a.id === accountId)?.name ?? 'konto'
  // Step 6's rule (`startOpenings`, WAR-2): an empty cash field gets its 0 zł too – never its history in the start's money.
  const amounts = startOpenings(startAccountIds(s.fi?.settings.accounts ?? [], w.balances), w.balances, today, txs, balances)
  const openings = [...amounts].map(([accountId, amount]) => {
    const current = openingOf(accountId, balances)
    const raw = current ? { ...current, amount, date: today } : { schemaVersion: SCHEMA_VERSION, id: newId(), createdAt: now, updatedAt: now, date: today, accountId, kind: 'opening', amount }
    return checked(`saldo otwarcia „${name(accountId)}”`, () => balanceSchema.parse(raw))
  })
  const plan = checked(`plan miesiąca (${monthLabel(month)})`, () => plannedOf(month, (p) => ({ ...p, salary: o.salary, envelopes: { ...o.envelopes } }), now))
  const containers = Object.values(w.cargo).map((proposal): StartContainer => {
    const there = containerOfPayee(proposal.key)
    if (there) return { proposal, id: there.id, record: null }
    const record = checked(`stała opłata „${proposal.label}”`, () => containerRecord(draftFromPayment(proposal), newId(), now))
    return { proposal, id: record.id, record }
  })
  const tanks: Record<string, number> = {}
  for (const [k, v] of Object.entries(o.tanks ?? {})) if (v > 0 && s.records.containers[k]) tanks[k] = v
  for (const c of containers) if ((o.tanks?.[c.proposal.key] ?? 0) > 0) tanks[c.id] = o.tanks![c.proposal.key]!
  return { openings, plan, containers, tanks }
}

/** The records of a start as kept on this computer until each is in the folder (T446). */
const startRecordsOf = (b: BuiltStart): StartRecord[] => [
  ...b.openings.map((record): StartRecord => ({ collection: 'balances', record })),
  { collection: 'months', record: b.plan },
  ...b.containers.flatMap((c): StartRecord[] => (c.record ? [{ collection: 'containers', record: c.record }] : []))
]

/** The tank of a start's container moved to the container of its payee used instead (fi.json – T446). */
function moveTank(from: string, to: string): void {
  updateSettings((f) => {
    const initial = f.settings.budget.initial
    const v = initial?.tanks?.[from]
    if (!initial?.tanks || v == null || from === to) return f
    const { [from]: _gone, ...rest } = initial.tanks
    return { ...f, settings: { ...f.settings, budget: { ...f.settings.budget, initial: { ...initial, tanks: { ...rest, [to]: (rest[to] ?? 0) + v } } } } }
  })
}

/**
 * A container of the start in the window (T446): one of its payee there now (made meanwhile – przegląd 4 N5) is that one,
 * its tank moved to it – never a second; else this one. Its payments linked from the month before the start (T379 – the
 * cargo, not an envelope; a fee paid early for this month's due is paid).
 */
function placeContainer(proposalKey: string, id: string, record: Container | null): void {
  const there = useData.getState().records.containers[id]?.record
  const other = containerOfPayee(proposalKey, id)
  const used = there ?? other ?? null
  if (!used && record) addRecord('containers', record)
  const c = used ?? record
  if (!c) return
  if (c.id !== id) moveTank(id, c.id)
  linkPayments(c.id, c.counterparty, true)
}

/** The start's records in the window, once fi.json is on the disk (T446) – containers matched to their payees now. */
function applyStart(b: BuiltStart, o: StartInput, month: string): void {
  const s = useData.getState()
  for (const opening of b.openings) {
    const current = openingOf(opening.accountId, listOf(s.records.balances))
    if (current) updateRecord('balances', current.id, (x) => ({ ...x, amount: opening.amount, date: opening.date }))
    else addRecord('balances', opening)
  }
  editPlan(month, (p) => ({ ...p, salary: o.salary, envelopes: { ...o.envelopes } }))
  for (const c of b.containers) placeContainer(c.proposal.key, c.id, c.record)
}

/** The budget started in a folder no longer shown (T446): true – its records wait for it on this computer. */
const ELSEWHERE_TEXT =
  'Budżet wystartował w poprzednim folderze (ustawienia zapisane), ale w trakcie pokazano inny folder – salda otwarcia, plan i stałe opłaty startu dopisze baner „Dokończ” po ponownym otwarciu tamtego folderu.'

/**
 * Start the budget: the opening balances at the start of today (the balance now without today's operations), the
 * settings (the ship, the layers, the orders, the start and its split), this month's plan, the chosen containers, the
 * shortcut and the start with Windows (D64: the wizard asks about it).
 *
 * fi.json first (AF-14, KR.29 – T446, przeglądy 3 i 4 N5): what waited from before is written first (a folder that refuses
 * it refuses the start – nothing of it written), the start's records built and checked (one refused – nothing written),
 * then fi.json with `budget.start` – the mark of a running budget – and the folder's answer awaited (a slow folder: said,
 * and awaited on – `writeStart`). Refused: nothing of the start is in the folder nor in the window, nothing to take back;
 * the answers stay, the next „Uruchom budżet” starts afresh. Taken: the window gets the start together with its records,
 * written as every change (a write refused is said below and retried by itself); until they are in the folder no
 * background write starts, and they stay on this computer – a window closed before finds them („Dokończ”).
 */
export async function finishWizard(o: StartInput): Promise<boolean> {
  const s0 = useData.getState()
  if (!s0.fi || s0.status?.readOnly || s0.switching) {
    toast(s0.switching ? 'Trwa otwieranie innego folderu – budżetu nie można teraz uruchomić.' : `${s0.status?.readOnlyReason ?? 'Folder jest tylko do odczytu.'} Budżetu nie można uruchomić.`, 'error', 8000)
    return false
  }
  // The budget runs already (T51, T633 – another computer's start came): never started again from here.
  const running = s0.fi.settings.budget.start
  if (running) {
    closeStartedElsewhere(running, s0.fi.updatedBy ?? null)
    return false
  }
  const w = useWizard.getState()
  const { date: today, month } = warsawNow()
  // The cash (D83) needs no balance: empty = 0 zł – written as its opening (`startOpenings`), never its ATM history (WAR-2).
  const missing = s0.fi.settings.accounts.filter((a) => !a.archived && a.kind !== 'cash' && w.balances[a.id] == null && !openingOf(a.id, listOf(s0.records.balances)))
  if (missing.length) {
    toast(`Wpisz saldo teraz (krok 1): ${missing.map((a) => a.name).join(', ')} – 0, jeśli konto jest puste.`, 'error', 6000)
    useWizard.setState({ step: 0 })
    return false
  }
  // 1. What waited from before (a member, a goal of the wizard, any change): the folder takes it, or nothing starts.
  try {
    await saveFirst('start budżetu')
  } catch (e) {
    return notStarted(errorMessage(e))
  }
  const s = useData.getState()
  if (!s.fi || s.status?.readOnly || s.switching) return notStarted(s.status?.readOnlyReason ?? 'folder jest tylko do odczytu.')
  if (s.fi.settings.budget.start) {
    closeStartedElsewhere(s.fi.settings.budget.start, s.fi.updatedBy ?? null)
    return false
  }
  // 2. The start's records built and checked – before anything leaves the window.
  let built: BuiltStart
  try {
    built = buildStart(w, o, today, month)
  } catch (e) {
    return notStarted(`${e instanceof StartRecordError ? e.message : errorMessage(e)}. Nic ze startu nie trafiło do folderu – odpowiedzi kreatora zostają.`)
  }
  // 3. fi.json with the start; 4. once the folder took it – the start's records, with it in the window.
  finishing = true
  let r: StartAnswer
  try {
    r = await writeStart({
      update: (f) => startSettings(f, w, o, today, built.tanks),
      start: today,
      records: startRecordsOf(built),
      apply: () => applyStart(built, o, month),
      limitMs: START_WRITE_MS,
      slow: () => toast(SLOW_START_TEXT, 'info', 12_000)
    })
  } finally {
    finishing = false
  }
  // Another computer's start came on the way (T633): nothing of this one written, the wizard closes.
  if (r.kind === 'running') {
    closeStartedElsewhere(r.start, r.by)
    return false
  }
  if (r.kind === 'refused') return notStarted(`${r.reason}. Nic ze startu nie trafiło do folderu – odpowiedzi kreatora zostają, ponowne „Uruchom budżet” zacznie od nowa.`)
  if (r.kind === 'elsewhere') {
    toast(ELSEWHERE_TEXT, 'error', 15_000)
    return false
  }
  await setMachinePrefs({ quickShortcut: w.shortcut })
  try {
    // The closing to the tray stays this computer's choice (N100): the wizard asks only about the start with Windows.
    await setTrayPrefs({ launchAtLogin: w.autostart })
  } catch {
    /* applied at once in the system; a refused write of config.json is retried by itself (T433) – said by the tray store */
  }
  const note = await unsavedNote()
  useWizard.setState(initial())
  dropDraft(shownDir())
  navigate({ page: 'bridge' })
  playSound('docking')
  toast(note ? `Budżet uruchomiony – ${note}.` : 'Budżet uruchomiony – działa od dziś.', note ? 'info' : 'success', note ? 9000 : 5000)
  return true
}

/** fi.json of the running budget: the ship, the layers' targets, the orders, the start and its split. */
function startSettings(f: SettingsFile, w: WizardState, o: StartInput, today: string, tanks: Record<string, number>): SettingsFile {
  return {
    ...f,
    settings: {
      ...f.settings,
      shipName: w.shipName.trim() || f.settings.shipName,
      layers: { ...f.settings.layers, shieldSalaries: w.shieldSalaries, hullMonths: w.hullMonths, assumedCosts: w.assumedCosts },
      orders: w.orders ?? f.settings.orders,
      household:
        f.settings.household.since === undefined && f.settings.household.members.some((m) => m.opening.owed > 0 || m.opening.deposit > 0)
          ? { ...f.settings.household, since: today }
          : f.settings.household,
      budget: {
        start: today,
        // The cash's balance settled by this start (`startOpenings` – an empty field is 0 zł, T928): with the start in one write
        // of fi.json, so no device proposes „Saldo Gotówki na start: 0 zł” (D143) over the start's records still on their way.
        cashStart: 'wizard',
        initial: {
          shields: 0,
          hull: o.hull,
          goals: Object.fromEntries(Object.entries(o.goals).filter(([, v]) => v > 0)),
          ...(Object.keys(tanks).length ? { tanks: { ...tanks } } : {})
        }
      }
    }
  }
}

// ------------------------------------------------------------------ a start not whole in the folder (T446)

/** The name of a record of the start for the banner: „saldo otwarcia „mBank””, „plan miesiąca (listopad 2026)”… */
function startRecordLabel(r: StartRecord): string {
  const fi = useData.getState().fi
  if (r.collection === 'balances') {
    const accountId = (r.record as Balance).accountId
    return `saldo otwarcia „${fi?.settings.accounts.find((a) => a.id === accountId)?.name ?? 'konto'}”`
  }
  if (r.collection === 'months') return `plan miesiąca (${monthLabel((r.record as MonthPlan).month)})`
  if (r.collection === 'containers') return `stała opłata „${(r.record as Container).name}”`
  return 'płatności połączone ze stałymi opłatami'
}

/** The banner of a start the folder does not have whole (T446): what it lacks, and why when the folder refused it. */
export function startLeftText(left: StartLeft, missing: readonly string[]): string {
  const keys = new Set(missing)
  const records = left.records.filter((r) => keys.has(`${r.collection}:${r.record.id}`))
  const labels = [...new Set(records.map(startRecordLabel))]
  const why = records.map((r) => unsavedOf(r.collection, r.record.id)).find((x) => x != null)
  return `Start budżetu niedokończony – w folderze brakuje: ${labels.join(', ')}${why ? ` (${why})` : ''}. Do ich zapisu cele ICTTJ i rozliczenia czekają.`
}

/**
 * „Dokończ” (T446): the start's records the folder lacks written – only those not in it (one there is the folder's: never
 * written over); a container's payee with a container of its own meanwhile – that one, its tank moved to it. The payments
 * of the start's containers linked again (only those not linked yet). What the folder refused before – written again now.
 */
export async function finishStart(): Promise<void> {
  const left = useData.getState().startLeft
  if (!left || !canWrite()) return
  for (const r of left.records) {
    const there = (useData.getState().records[r.collection] as Record<string, unknown>)[r.record.id]
    if (r.collection === 'containers') {
      const c = r.record as Container
      placeContainer(counterpartyKey(c.counterparty), c.id, there ? null : c)
    } else if (!there && r.collection === 'balances') addRecord('balances', r.record as Balance)
    else if (!there && r.collection === 'months') addRecord('months', r.record as MonthPlan)
  }
  const note = await unsavedNote()
  toast(note ? `Start budżetu – ${note}.` : 'Start budżetu dokończony – salda otwarcia, plan i stałe opłaty są w folderze.', note ? 'info' : 'success', 8000)
}
