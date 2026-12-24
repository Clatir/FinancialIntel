import { create } from 'zustand'
import { newId } from '@shared/ids'
import type { MbankFile } from '@shared/import/mbank'
import { contextFor, ownNamesWith, type AnalyzeInput, type AnalyzePhase, type PlanSource } from '@shared/import/analyze'
import { accountMapping, columnsFor, completeMapping, draftOf, guessCsv, previewRows, withHeaders, type CsvDraft, type CsvRole } from '@shared/import/csv'
import type { Rows } from '@shared/import/text'
import {
  buildImport,
  importGroups,
  joins,
  keysOnly,
  maybeJoins,
  owedWithFile,
  planImport,
  reimportSuspicion,
  rememberKept,
  remembersByDefault,
  rowShares,
  sameChoice,
  shareWho,
  type Choice,
  type DeletedRow,
  type ImportChoices,
  type ImportCounts,
  type ImportGroup,
  type ImportPlan,
  type ImportResult,
  type ImportTheme,
  type ReimportDoubt,
  type RowCopy,
  type SharePart,
  type SharesSpread
} from '@shared/import/reconcile'
import { balanceOf, type HouseholdLedger } from '@shared/calc/household'
import { categoryIndex } from '@shared/calc/operations'
import { budgetStartOf } from '@shared/calc/fleet'
import type { LoanState } from '@shared/calc/loans'
import { returnedKey } from '@shared/import/deleted'
import { warsawNow } from '@shared/calc/dates'
import { linkRepayments } from '@shared/calc/repayments'
import { duplicateKey } from '@shared/import/duplicates'
import { feeLinks, payeeAsks, payeesLearned, type FeeLink, type PayeeAsk } from '@shared/import/feePayee'
import { IMPORT_MAX_BYTES } from '@shared/import/text'
import { shareComplete } from '@shared/calc/share'
import { deepEqual } from '@shared/merge'
import { batchesToDrop, importBatch, type BatchFacts } from '@shared/import/batch'
import { accountMismatch, accountNumberOf } from '@shared/import/mbank'
import { memberRests } from '@shared/import/rests'
import { statementCheck, statementOf, waitingOf, type Statement } from '@shared/import/statement'
import { countLabel } from '../../lib/format'
import { openingOf } from '@shared/calc/balances'
import { balanceSchema, HOUSE_MEMBER_ID, MBANK_ACCOUNT_ID, SCHEMA_VERSION, type Balance, type CsvMapping, type HouseholdMember, type ImportBatchSettings, type ImportSettings, type Share, type Transaction } from '@shared/schema'
import { api, errorMessage } from '../../lib/api'
import { addRecord, addRecords, deleteRecords, flushSaves, holdFolder, listOf, replaceRecords, saveFirst, SWITCHING_MESSAGE, unsavedNote, updateRecord, updateSettings, useData } from '../../store/data'
import { toast } from '../../store/ui'
import { fleetInputNow, fleetNow } from '../../store/fleet'
import { bulkKeeps, choiceFor, fits, linesKey, type Option } from './options'
import { rememberInflows } from '../household/actions'
import { previewCounts } from './counts'
import { checkedWithImport, importsMark, readDeletedBank } from './returned'
import { AnalysisCancelled, analyzeFile, cancelAnalysis, hasWorker, replanInWorker, type AnalyzedVia } from './analysis'

export interface ImportDone {
  counts: ImportCounts
  backup: string
  accountId: string
  rules: number
  /** Its batch (F4 „Cofnij import”; null = nothing changed – no batch). */
  batchId: string | null
  /** The operations it created (ids) – also when its batch was refused (`partial`: the phone counts them – review R2 8). */
  created: string[]
  /** The entries typed by hand it joined with the bank's rows (ids): one the file gave no category waits for it too (T995). */
  joined: string[]
  /** The bank's balances of an account history (F5; null = the list of operations has none). */
  statement: Statement | null
  /** The balance the file confirmed by itself (F5): its day. */
  confirmed: string | null
  /**
   * What the folder refused once the operations were in (T636, T812 – the settings, the batch): the import is done, not
   * whole – said in a toast; the phone's note says it too.
   */
  partial?: string
}

/** The wizard of another bank's CSV (AP-43, T460): a file no mapping fits, waiting for its columns. */
export interface CsvSetup {
  name: string
  ref: string | null
  bytes: Uint8Array
  draft: CsvDraft
  /** The account the mapping is kept at; '' – a new one (`newName`). */
  accountId: string
  newName: string
  /** The account whose mapping read the open file („Zmień kolumny”): its own columns changed – no question (przegląd R1 3). */
  editing: string | null
  /** The file's first rows split by the draft (the preview). */
  rows: Rows
}

/** A file being read (AP-35): its name and how far it is – the bar (`phase` null – not started, or in the window). */
export interface ImportLoading {
  name: string
  phase: AnalyzePhase | null
  done: number
  total: number
}

interface ImportSession {
  fileName: string | null
  /** The open file's id in the main process (F14 – found in the downloads or chosen): moved to the Recycle Bin after the import. */
  fileRef: string | null
  file: MbankFile | null
  /** The open file's bytes – of another bank's CSV only (its columns set again: `editCsvMapping`). */
  bytes: Uint8Array | null
  /** The mapping the open file was read by (AP-43); null – mBank's file. */
  mapping: CsvMapping | null
  /** The account that mapping is kept at (przegląd R1 10 – „Zmień kolumny” changes it there, whatever account is chosen now). */
  mappingAccountId: string | null
  /** Where the open file was analyzed (AP-35): the Worker, or the window. */
  via: AnalyzedVia | null
  /** A file being read (AP-35, T463). */
  loading: ImportLoading | null
  /** The wizard of another bank's CSV (AP-43). */
  csvSetup: CsvSetup | null
  error: string | null
  /** The file the error is about (another than the open one – N12: a wrong file never closes the open one). */
  errorName: string | null
  /** The budget's account of the file; '' = not chosen yet (the account with the mBank import). */
  accountId: string
  /** The keys of the rows of the operations the user deleted (from the history – `bank.key`, `altKeys`): their rows stay out. */
  deletedKeys: ReadonlySet<string>
  /** The ones of them matched without a key (B96 pending, AF-1 booked of the other format): their rows stay out too. */
  deletedRows: readonly DeletedRow[]
  /**
   * The history of the deleted could not be read (review I2-3, T674): why. The preview says so, the import waits – the
   * deleted ones unknown, their rows would come back as new.
   */
  deletedUnread: string | null
  plan: ImportPlan | null
  choices: ImportChoices
  /** The search of the categorization (1.2.1). */
  query: string
  /** Groups (`ImportGroup.group`) and single rows (`RowPlan.key`) ticked for a bulk action. */
  selected: { groups: Record<string, true>; rows: Record<string, true> }
  /**
   * What the plan was made with: another one now (a keyword added, a rule deleted, names merged – 1.2.2; the holder's
   * names, a category, a container, a loan, the operations – B38) = plan again.
   */
  planInputs: PlanInputs | null
  /** The group the user decided last by itself (1.2.2): a keyword rule is proposed for it, until closed (`noProposal`). */
  lastDecided: string | null
  noProposal: Record<string, true>
  /**
   * Themes – and, after a re-plan, groups – decided by accepting what was offered (the bank's hint): a new proposal (a
   * keyword added) wins over them on a re-plan; the user's own choice does not change.
   */
  accepted: { themes: Record<string, true>; groups: Record<string, true> }
  busy: boolean
  done: ImportDone | null
  /**
   * The import stopped before anything was written (I1-3, D112 Q6, T666): more than half of the file's rows look
   * imported already under other keys – „Importuj mimo to” / „Anuluj”. Asked of `plan` only: another plan (the data
   * changed, another file) asks again at the next „Importuj”.
   */
  reimportAsk: { doubt: ReimportDoubt; plan: ImportPlan } | null
  /** „Szczegóły pliku” open (W3, D167): by itself when the file needs a look at all of it (`fullReason`), else by the user. */
  details: boolean
}

const noSelection = (): ImportSession['selected'] => ({ groups: {}, rows: {} })

const emptyChoices = (): ImportChoices => ({ themes: {}, rememberThemes: {}, groups: {}, rows: {}, remember: {}, noMerge: {}, removeVanished: {}, restoreDeleted: {}, skip: {}, moveHere: {}, removeCopies: {}, implicit: {}, fees: {} })

export const useImport = create<ImportSession>(() => ({
  fileName: null,
  fileRef: null,
  file: null,
  bytes: null,
  mapping: null,
  mappingAccountId: null,
  via: null,
  loading: null,
  csvSetup: null,
  error: null,
  errorName: null,
  accountId: '',
  deletedKeys: new Set(),
  deletedRows: [],
  deletedUnread: null,
  plan: null,
  choices: emptyChoices(),
  query: '',
  selected: noSelection(),
  planInputs: null,
  lastDecided: null,
  noProposal: {},
  accepted: { themes: {}, groups: {} },
  busy: false,
  done: null,
  reimportAsk: null,
  details: false
}))

/** What a plan reads (as the store keeps it – compared by reference). */
export interface PlanInputs {
  rules: unknown
  aliases: unknown
  members: unknown
  ownNames: unknown
  categories: unknown
  containers: unknown
  loans: unknown
  transactions: unknown
  accountNumbers: unknown
  /** The accounts (AP-33: the cash account an ATM withdrawal goes onto). */
  accounts: unknown
  /** The budget's first day: the fees' dues are followed from it (T994). */
  budgetStart: unknown
}

/** The budget's first day (`budgetStartOf`), once per map of the balances – the duplicates' inputs ask at every change of the store. */
const startsByBalances = new WeakMap<object, string | null>()
export function budgetStartIn(s: Pick<ReturnType<typeof useData.getState>, 'fi' | 'records'>): string | null {
  const balances = s.records.balances
  if (!s.fi || s.fi.settings.budget?.start || !balances) return s.fi?.settings.budget?.start ?? null
  if (!startsByBalances.has(balances)) startsByBalances.set(balances, budgetStartOf(s.fi.settings, listOf(balances), warsawNow().date))
  return startsByBalances.get(balances) ?? null
}

/** The plan's inputs as the store has them now. */
export function planInputsNow(): PlanInputs | null {
  const s = useData.getState()
  if (!s.fi) return null
  const { rules, aliases, ownNames } = s.fi.settings.import
  return { rules, aliases, members: s.fi.settings.household.members, ownNames, categories: s.fi.settings.categories, containers: s.records.containers, loans: s.records.loans, transactions: s.records.transactions, accountNumbers: s.fi.settings.import.accountNumbers, accounts: s.fi.settings.accounts, budgetStart: budgetStartIn(s) }
}

/**
 * The groups of a plan, once for every panel showing them (themes, similar names, the bulk bar) and the re-plan; rows of
 * deleted operations brought back are in them (N90).
 */
let groupsMemo: { plan: ImportPlan | null; restored: Readonly<Record<string, boolean>> | null; groups: ImportGroup[] } = { plan: null, restored: null, groups: [] }
function groupsOf(plan: ImportPlan | null, restored: Readonly<Record<string, boolean>> = useImport.getState().choices.restoreDeleted): ImportGroup[] {
  if (groupsMemo.plan !== plan || groupsMemo.restored !== restored) groupsMemo = { plan, restored, groups: importGroups(plan, restored) }
  return groupsMemo.groups
}
export const useImportGroups = (): ImportGroup[] => groupsOf(useImport((s) => s.plan), useImport((s) => s.choices.restoreDeleted))

/** Operations a newer version wrote – read only here (B95): never joined nor settled by a plan. Once per map of records. */
const lockedMemo = new WeakMap<object, ReadonlySet<string>>()
function lockedOf(map: Record<string, { record: { id: string }; readOnly?: boolean }>): ReadonlySet<string> {
  let set = lockedMemo.get(map)
  if (!set) {
    const ids = new Set<string>()
    for (const e of Object.values(map)) if (e.readOnly) ids.add(e.record.id)
    lockedMemo.set(map, (set = ids))
  }
  return set
}

/** Docked operations (AF-9: a copy of one is never removed by the import). Once per map of dockings. */
const dockedMemo = new WeakMap<object, ReadonlySet<string>>()
const NO_DOCKINGS: Record<string, { record: { transactionId: string } }> = {}
function dockedOf(map: Record<string, { record: { transactionId: string } }>): ReadonlySet<string> {
  let set = dockedMemo.get(map)
  if (!set) dockedMemo.set(map, (set = new Set(Object.values(map).map((e) => e.record.transactionId))))
  return set
}

export { ownNamesWith }

/**
 * What a plan reads of the budget as the store has it now (`PlanSource`): the store's lists (W18) – the same while the
 * records are, so a plan again after a keyword reads their indexes as they are.
 */
function sourceNow(): PlanSource | null {
  const s = useData.getState()
  if (!s.fi) return null
  const { rules, aliases, ownNames, accountNumbers } = s.fi.settings.import
  return {
    transactions: listOf(s.records.transactions),
    containers: listOf(s.records.containers),
    loans: listOf(s.records.loans ?? {}),
    accounts: s.fi.settings.accounts,
    categories: s.fi.settings.categories,
    rules,
    aliases,
    members: s.fi.settings.household.members,
    ownNames,
    accountNumbers,
    locked: lockedOf(s.records.transactions),
    docked: dockedOf(s.records.dockings ?? NO_DOCKINGS),
    budgetStart: budgetStartIn(s)
  }
}

/** The plan of `file` against the operations in memory now (rules, merged names and the holder's names from the settings). */
function planNow(file: MbankFile, accountId: string, deletedKeys: ReadonlySet<string>, deletedRows: readonly DeletedRow[] = useImport.getState().deletedRows): ImportPlan | null {
  const source = sourceNow()
  if (!source) return null
  useImport.setState({ planInputs: planInputsNow() })
  return planImport(file, accountId, source.transactions, contextFor(source, file), deletedKeys, deletedRows)
}

/**
 * What a plan does, as one text: another one at the moment of the import = the data changed after it was shown (B38 – a
 * deletion synced from another computer, an operation changed meanwhile).
 */
export function planSignature(plan: ImportPlan | null): string {
  if (!plan) return ''
  const rows = plan.rows.map((p) => {
    // A copy on another account (AF-9): which one, whether it may be removed and is by default, and why not – another
    // decision, purchases it pays back that the operation here would not (review N1 2: the default changes with them).
    const flags = (c: RowCopy) => `${c.blocked ?? ''}:${c.remove ? 'r' : ''}${c.conflict ? 'c' : ''}${c.otherCovers ? 'o' : ''}${c.dropsCovers ? 'd' : ''}`
    const copy = p.status === 'known' && p.copy ? `/${p.copy.tx.id}:${flags(p.copy)}` : ''
    const what =
      p.status === 'new' || p.status === 'deleted'
        ? p.group
        : p.status === 'merge'
          ? `${p.tx.id}${p.ask ? '?' : ''}/${p.planned.group}`
          : p.status === 'maybe'
            ? `${p.tx.id}/${p.group}${p.join ? `/${p.join.tx.id}` : ''}`
            : `${p.tx.id}${copy}`
    return `${p.status}:${p.key}:${what}`
  })
  return [...rows, ...plan.vanished.map((t) => `-${t.id}`)].join('|')
}

/** Why a copy on another account stays (AF-9, `RowCopy.blocked`). */
const COPY_BLOCKED = {
  docked: 'podzielona – zostaje (usuń ją sam po przeniesieniu podziału)',
  covered: 'spłaca ją wpłata domownika – zostaje',
  locked: 'zapisana przez nowszą wersję aplikacji – zostaje'
} as const

/**
 * The preview's notes at a copy on another account (AF-9): why it is not ticked, what removing it does, why it stays.
 * One whose purchases the operation here would not take back is not ticked (review N1 2) – its note says what removing it
 * would do, whether ticked or not (review N1 3: before, „usunięta – …” at a copy not removed).
 */
export function copyNotes(copy: Pick<RowCopy, 'conflict' | 'otherCovers' | 'dropsCovers' | 'blocked'>): string[] {
  const out: string[] = []
  if (copy.conflict) out.push('inna decyzja w kopii')
  if (copy.otherCovers) out.push('kopia spłaca inne zakupy niż operacja tutaj')
  else if (copy.dropsCovers) out.push('po usunięciu spłacane przez nią zakupy będą znów do oddania')
  if (copy.blocked) out.push(COPY_BLOCKED[copy.blocked])
  return out
}

/**
 * The operations of the bank the user deleted (their last versions in the history – `shared/import/deleted.ts`): not
 * those taken back with their import (F4, T39: the next import brings their rows); the pending ones (B96) and the booked
 * ones with their format (AF-1) matched without a key too. The history not readable – why (`deletedUnread`, T674).
 */
async function deletedBankRows(): Promise<{ deletedKeys: ReadonlySet<string>; deletedRows: readonly DeletedRow[]; deletedUnread: string | null }> {
  const { keys, rows, unread } = await readDeletedBank()
  return { deletedKeys: keys, deletedRows: rows, deletedUnread: unread ?? null }
}

/** What to do when the history of the deleted cannot be read (T674) – the preview's and the import's word. */
const DELETED_UNREAD_TODO = 'Sprawdź, czy folder danych jest dostępny na tym komputerze (OneDrive włączony, pliki zsynchronizowane)'

/**
 * The import run on the iPhone (D118 (7), Z4 – T801): the phone's window says so by its platform (`PhoneHost.appInfo`).
 * There the import makes no backup before it (the backups are a computer's – `importBackup` is not the phone's) and its
 * words are a finger's: the phone starts it with „Dodaj …” of the screenshot's list (no „Importuj”, no click).
 */
export const importOnPhone = (): boolean => useData.getState().appInfo?.platform === 'ios'

/** How the import is started again – the computer's button or the phone's. */
const again = (): string => (importOnPhone() ? 'dotknij „Dodaj” jeszcze raz' : 'kliknij „Importuj” jeszcze raz')

/** Why an import waits (review I2-3, T674): the history of the deleted not read – `reason` its error. */
export const deletedUnreadRefusal = (reason: string): string =>
  `Import wstrzymany: nie udało się odczytać historii usuniętych operacji (${reason}) – operacje z banku usunięte przez Ciebie wróciłyby jako nowe. ${importOnPhone() ? 'Sprawdź synchronizację z OneDrive (Więcej → Telefon)' : DELETED_UNREAD_TODO}, i ${again()}.`

/** The preview's warning of the history not read (T674): what it means and what to do. */
export const deletedUnreadWarning = (reason: string): string =>
  `Nie udało się odczytać historii usuniętych operacji (${reason}). Bez niej operacje z banku usunięte przez Ciebie wróciłyby z tym plikiem jako nowe – import jest wstrzymany. ${DELETED_UNREAD_TODO}, i odczytaj historię jeszcze raz.`

/** The history read at the import after it was not (T674): the preview changed with the deleted ones – shown first. */
const deletedReadNow = (): string =>
  `Historia usuniętych operacji jest już odczytana – podgląd się zmienił (operacje z banku usunięte przez Ciebie zostają poza importem). Sprawdź go i ${again()}.`

/** The data changed after the preview was shown (B38): imported only once the new one is seen. */
const changedMeanwhile = (): string =>
  importOnPhone()
    ? `Operacje albo reguły zmieniły się w trakcie (synchronizacja z komputerem, zmiana na telefonie) – sprawdź listę i ${again()}.`
    : `Operacje albo reguły zmieniły się w trakcie (Operacje, Ustawienia, drugi komputer) – sprawdź podgląd i ${again()}.`

/**
 * „Odczytaj historię jeszcze raz” (review I2-3, T674): the deleted ones read again for the open file and its plan made
 * with them (the decisions stay) – given up when the file, the folder or an import changed meanwhile.
 */
export async function rereadDeletedBank(): Promise<void> {
  const st = useImport.getState()
  if (!st.file || st.busy) return
  const dir = useData.getState().status?.dataDir ?? null
  const deleted = await deletedBankRows()
  const now = useImport.getState()
  if (now.file !== st.file || now.busy || (useData.getState().status?.dataDir ?? null) !== dir) return
  useImport.setState(deleted)
  replanImport()
  openDetailsIfNeeded()
  if (deleted.deletedUnread) toast(`Nadal nie udało się odczytać historii usuniętych operacji (${deleted.deletedUnread}).`, 'error', 7000)
  else toast('Historia usuniętych operacji odczytana – podgląd ją uwzględnia.', 'success', 5000)
}

/** What of a session the user decided (N12): never thrown away without „Cofnij”. */
function hasDecisions(s: ImportSession): boolean {
  const c = s.choices
  return [c.themes, c.groups, c.rows, c.skip, c.noMerge, c.removeVanished, c.restoreDeleted, c.moveHere, c.removeCopies ?? {}, c.fees ?? {}].some((m) => Object.keys(m).length > 0)
}

/** The open file and its decisions, as they are (N12: „Cofnij” brings them back). */
type Snapshot = Pick<
  ImportSession,
  | 'fileName'
  | 'fileRef'
  | 'file'
  | 'bytes'
  | 'mapping'
  | 'mappingAccountId'
  | 'via'
  | 'accountId'
  | 'deletedKeys'
  | 'deletedRows'
  | 'deletedUnread'
  | 'plan'
  | 'planInputs'
  | 'choices'
  | 'query'
  | 'selected'
  | 'accepted'
  | 'lastDecided'
  | 'noProposal'
>
/** The file with its reference too (przegląd R1 2): „Przenieś do Kosza” after „Cofnij” moves the file brought back. */
function snapshot(s: ImportSession): Snapshot {
  const { fileName, fileRef, file, bytes, mapping, mappingAccountId, via, accountId, deletedKeys, deletedRows, deletedUnread, plan, planInputs, choices, query, selected, accepted, lastDecided, noProposal } = s
  return { fileName, fileRef, file, bytes, mapping, mappingAccountId, via, accountId, deletedKeys, deletedRows, deletedUnread, plan, planInputs, choices, query, selected, accepted, lastDecided, noProposal }
}

/** The session before an action back, re-planned against the data now (it may have changed meanwhile). */
function restore(snap: Snapshot): void {
  useImport.setState({ ...snap, error: null, errorName: null, done: null })
  replanImport()
  useImport.setState({ details: fullReason() != null })
}

/** The load of a file running (AP-35): a later one – another file, „Zamknij plik”, another folder – wins over it. */
let loadSeq = 0

/** An import being written (T635): why another folder waits, a file opened or dropped meanwhile, a button off (review R1 7). */
export const IMPORT_BUSY = 'Trwa import – poczekaj, aż się skończy.'

/** A file's error beside the open one (N12: a wrong file never closes the open one). */
export function fileError(name: string, error: string): void {
  if (useImport.getState().file) useImport.setState({ error, errorName: name })
  else useImport.setState({ fileName: name, file: null, plan: null, error, errorName: name, done: null })
}

/** An account's name at most (`accountSchema`). */
const NAME_MAX = 40

/**
 * A new account's name not taken yet („Drugi bank”, „Drugi bank 2”…) within the limit of a name – a longer one shortened
 * before its number (przegląd R1 5: a name past it made the account unreadable – its operations without it).
 */
export function freeAccountName(base: string, accounts: ReadonlyArray<{ name: string }> = useData.getState().fi?.settings.accounts ?? []): string {
  const taken = new Set(accounts.map((a) => a.name.toLowerCase()))
  const clean = base.trim().slice(0, NAME_MAX).trim() || 'Drugi bank'
  let name = clean
  for (let i = 2; taken.has(name.toLowerCase()); i++) name = `${clean.slice(0, NAME_MAX - String(i).length - 1).trimEnd()} ${i}`
  return name
}

/**
 * What an open file is read from: a bank's bytes (mBank's, or another bank's CSV by an account's mapping – `mapping`, the
 * wizard's), or the rows of a screenshot read already (D118, T797 – `parsed`, no bytes, no mapping).
 */
type FileFrom = { bytes: Uint8Array; mapping: { accountId: string; mapping: CsvMapping } | null } | { parsed: MbankFile }

/**
 * Open a file as the import's session (AP-35, T463: read and planned in the Worker, the bar shows how far): the guards
 * of every file – the latest load wins (`loadSeq`), an import being written keeps its session (`busy`), the decisions of
 * the file it replaces are one „Cofnij” away (`snapshot`), the deleted ones read first, a plan again when the budget
 * changed meanwhile. `chosen` – the account chosen before ('' – none). `quiet` – the session replaced is the caller's own
 * plan of a list (the phone's screenshot, T819: its choices are kept by the list's rows) – no „Cofnij” back to it. True
 * when the file is open now.
 */
async function openFile(name: string, ref: string | null, from: FileFrom, chosen: string, quiet = false): Promise<boolean> {
  const mine = ++loadSeq
  useImport.setState({ loading: { name, phase: null, done: 0, total: 0 } })
  try {
    const { deletedKeys, deletedRows, deletedUnread } = await deletedBankRows()
    const source = mine === loadSeq ? sourceNow() : null
    if (!source) return false
    const inputs = planInputsNow()
    const common = { chosen, fallback: MBANK_ACCOUNT_ID, source, deletedKeys, deletedRows }
    const input: AnalyzeInput = 'parsed' in from ? { ...common, parsed: from.parsed } : { ...common, bytes: from.bytes, mapping: from.mapping }
    const { analysis, via } = await analyzeFile(input, (phase, done, total) => {
      if (mine === loadSeq) useImport.setState({ loading: { name, phase, done, total } })
    })
    if (mine !== loadSeq) return false
    if (analysis.kind === 'error') {
      fileError(name, analysis.message)
      return false
    }
    if (analysis.kind === 'csv') {
      // Another bank's CSV no account reads yet (AP-43): its columns asked – the open file stays as it is (N12). (Never of a
      // screenshot's rows – they are read already.)
      if (!('bytes' in from)) return false
      const guess = guessCsv(from.bytes)
      if (!guess) {
        fileError(name, 'To nie jest plik CSV z banku: nie widać w nim kolumn. Pobierz w banku historię operacji jako CSV (w mBanku: lista operacji albo historia rachunku).')
        return false
      }
      // No account's mapping reads it – another bank, or a bank's new layout: a new account by default (przegląd R1 3); an
      // account chosen whose columns these would replace is asked about (`csvReplaces`).
      useImport.setState({ csvSetup: { name, ref, bytes: from.bytes, draft: guess.draft, accountId: '', newName: freeAccountName('Drugi bank'), editing: null, rows: guess.rows }, error: null, errorName: null })
      return false
    }
    const cur = useImport.getState()
    // An import being written (B93): its session stays until it is done.
    if (cur.busy) {
      toast(IMPORT_BUSY, 'info', 4000)
      return false
    }
    const prev = !quiet && cur.file && hasDecisions(cur) ? snapshot(cur) : null
    const { file, accountId, mapping, plan } = analysis
    // Nothing is ticked by itself: pending operations the list no longer shows may only be filtered out of it.
    useImport.setState({
      fileName: name,
      fileRef: ref,
      file,
      bytes: file.format === 'csv' && 'bytes' in from ? from.bytes : null,
      mapping,
      mappingAccountId: mapping ? accountId : null,
      via,
      loading: null,
      csvSetup: null,
      error: null,
      errorName: null,
      accountId,
      deletedKeys,
      deletedRows,
      deletedUnread,
      plan,
      planInputs: inputs,
      choices: emptyChoices(),
      query: '',
      selected: noSelection(),
      accepted: { themes: {}, groups: {} },
      lastDecided: null,
      noProposal: {},
      done: null
    })
    useImport.setState({ details: fullReason() != null })
    // Another file over decisions not imported yet (N12): one click back to them.
    if (prev) toast(`Otwarto „${name}” – decyzje pliku „${prev.fileName}” nie zostały zaimportowane.`, 'info', 10000, { label: 'Cofnij', run: () => restore(prev) })
    // What changed while the file was analyzed (a save here, a change from another computer – B38): planned again.
    replanIfChanged(planInputsNow())
    return true
  } catch (e) {
    if (e instanceof AnalysisCancelled || mine !== loadSeq) return false
    fileError(name, `Nie udało się odczytać pliku: ${errorMessage(e)}`)
    return false
  } finally {
    if (mine === loadSeq) useImport.setState({ loading: null })
  }
}

/**
 * Open a bank's file (AP-35, T463): mBank's, another bank's CSV whose account's mapping fits it (AP-43), or – of neither –
 * the wizard of its columns. `mapping` – read by it onto its account (the wizard's „Zapisz i wczytaj”).
 */
export async function loadImportFile(name: string, bytes: Uint8Array, ref: string | null = null, opts: { mapping?: { accountId: string; mapping: CsvMapping } } = {}): Promise<void> {
  await openFile(name, ref, { bytes, mapping: opts.mapping ?? null }, useImport.getState().accountId)
}

/**
 * The rows of a screenshot taken from its review list (`screenFile`, D118, T797) as the import's session on `accountId`:
 * the same plan, preview and „Cofnij import” as any file, no bytes, no mapping. The phone's list uses it too (Z4) – no
 * DOM here; its plans again of the list replace their own session (`quiet`, T819). True when the file is open now.
 */
export const loadScreenFile = (name: string, file: MbankFile, accountId: string, opts: { quiet?: boolean } = {}): Promise<boolean> =>
  openFile(name, null, { parsed: file }, accountId, !!opts.quiet)

// ------------------------------------------------------------------ the wizard of another bank's CSV (AP-43)

/** A change of the wizard's draft: the preview read again when the separator or the encoding changed, the header's cells too. */
export function setCsvDraft(patch: Partial<Omit<CsvDraft, 'columns'>>): void {
  const setup = useImport.getState().csvSetup
  if (!setup) return
  let draft: CsvDraft = { ...setup.draft, ...patch }
  const reread = patch.separator !== undefined || patch.encoding !== undefined
  const rows = reread ? previewRows(setup.bytes, draft) : setup.rows
  // Another separator – other columns (przegląd R1 11): the roles beyond them go, the user's within them stay; another
  // encoding moves no column – the roles stay (drugi przegląd R1, 4).
  if (patch.separator !== undefined) draft = { ...draft, columns: columnsFor(draft, rows) }
  if (reread || patch.skipRows !== undefined || patch.header !== undefined) draft = withHeaders(draft, rows)
  useImport.setState({ csvSetup: { ...setup, draft, rows } })
}

/** A column's role (null – none): a column has one role at most – the role it had before is given up. */
export function setCsvColumn(role: CsvRole, column: number | null): void {
  const setup = useImport.getState().csvSetup
  if (!setup) return
  const columns = { ...setup.draft.columns }
  if (column != null) for (const r of Object.keys(columns) as CsvRole[]) if (columns[r] === column) columns[r] = null
  columns[role] = column
  // One signed amount or two columns (money in and out) – never both.
  if (role === 'amount' && column != null) columns.credit = columns.debit = null
  if ((role === 'credit' || role === 'debit') && column != null) columns.amount = null
  useImport.setState({ csvSetup: { ...setup, draft: { ...setup.draft, columns } } })
}

export function setCsvAccount(accountId: string): void {
  const setup = useImport.getState().csvSetup
  if (setup) useImport.setState({ csvSetup: { ...setup, accountId } })
}

export function setCsvNewName(newName: string): void {
  const setup = useImport.getState().csvSetup
  if (setup) useImport.setState({ csvSetup: { ...setup, newName } })
}

/** The wizard closed without its file (the open one stays). */
export const cancelCsvSetup = (): void => useImport.setState({ csvSetup: null })

/**
 * The account whose own columns saving the wizard would replace (przegląd R1 3): an existing account with a mapping –
 * another than these, read or not by this version – and not the one whose mapping read the open file („Zmień kolumny”).
 * null – nothing replaced.
 */
export function csvReplaces(setup: CsvSetup | null): { name: string } | null {
  if (!setup?.accountId || setup.accountId === setup.editing) return null
  const account = useData.getState().fi?.settings.accounts.find((a) => a.id === setup.accountId)
  if (!account || account.csvMapping == null) return null
  const done = completeMapping(setup.draft)
  const mine = accountMapping(account)
  return mine && 'mapping' in done && deepEqual(mine, done.mapping) ? null : { name: account.name }
}

/**
 * „Zapisz i wczytaj” (AP-43, T460): the mapping kept at the account (a new one made – `kind` 'bank'; an account with
 * mBank's import keeps it: its files are mBank's still, the reminders of its import too), then the file read by it.
 * Another account's own columns only with `replace` (the question „Zastąp kolumny” – przegląd R1 3). false – not saved
 * (a column missing, a question not answered – said; a folder read only).
 */
export async function saveCsvSetup(opts: { replace?: boolean } = {}): Promise<boolean> {
  const setup = useImport.getState().csvSetup
  if (!setup) return false
  const done = completeMapping(setup.draft)
  if (!('mapping' in done)) {
    toast(done.missing, 'error', 6000)
    return false
  }
  const replaces = csvReplaces(setup)
  if (replaces && !opts.replace) {
    toast(`Konto „${replaces.name}” ma już kolumny innego pliku – potwierdź „Zastąp kolumny” albo wybierz nowe konto.`, 'error', 7000)
    return false
  }
  const { mapping } = done
  const accountId = setup.accountId || newId()
  const wanted = setup.newName.trim() || 'Drugi bank'
  const name = freeAccountName(wanted)
  const saved = updateSettings((f) => ({
    ...f,
    settings: {
      ...f.settings,
      accounts: setup.accountId
        ? f.settings.accounts.map((a) => (a.id === accountId ? { ...a, importFormat: a.importFormat === 'mbank' ? 'mbank' : 'csv', csvMapping: mapping } : a))
        : [...f.settings.accounts, { id: accountId, name, kind: 'bank', importFormat: 'csv', csvMapping: mapping, archived: false }]
    }
  }))
  if (!saved) return false
  // Nothing renamed by itself without a word (AP-15).
  if (!setup.accountId && name !== wanted) toast(`Konto nazwane „${name}” – „${wanted.slice(0, NAME_MAX)}” jest już zajęte albo za długie.`, 'info', 6000)
  await loadImportFile(setup.name, setup.bytes, setup.ref, { mapping: { accountId, mapping } })
  return true
}

/**
 * „Zmień kolumny”: the open CSV's wizard again, with the mapping it was read by – kept at the account it is of (przegląd
 * R1 10), not the one chosen for the file since.
 */
export function editCsvMapping(): void {
  const { file, bytes, mapping, mappingAccountId, fileName, fileRef, accountId } = useImport.getState()
  if (!file || file.format !== 'csv' || !bytes || !mapping) return
  const draft = draftOf(mapping)
  const owner = mappingAccountId ?? accountId
  useImport.setState({ csvSetup: { name: fileName ?? 'plik.csv', ref: fileRef, bytes, draft, accountId: owner, newName: freeAccountName('Drugi bank'), editing: owner, rows: previewRows(bytes, draft) } })
}

/** A file dropped on the panel (B94): within the limit of a chosen one, read here – a folder or a file gone is said. */
export async function dropImportFile(f: File): Promise<void> {
  if (useImport.getState().busy) {
    toast(IMPORT_BUSY, 'info', 4000)
    return
  }
  if (f.size > IMPORT_MAX_BYTES) {
    const msg = `„${f.name}” ma ${Math.round(f.size / 1024 / 1024)} MB – to nie wygląda na plik z mBanku (najwyżej ${IMPORT_MAX_BYTES / 1024 / 1024} MB).`
    fileError(f.name, msg)
    toast(msg, 'error', 7000)
    return
  }
  try {
    await loadImportFile(f.name, new Uint8Array(await f.arrayBuffer()))
  } catch (e) {
    const msg = `Nie udało się odczytać pliku „${f.name}”: ${errorMessage(e)}`
    fileError(f.name, msg)
    toast(msg, 'error', 7000)
  }
}

export async function pickImportFile(): Promise<void> {
  try {
    const picked = await api.pickImportFile()
    if (picked) await loadImportFile(picked.name, picked.bytes, picked.ref ?? null)
  } catch (e) {
    toast(errorMessage(e), 'error', 7000)
  }
}

/** Another account: the plan again; the decisions of themes and groups (by brand) stay, those of single rows go (their keys change). */
export function setImportAccount(accountId: string): void {
  const { file, deletedKeys, choices } = useImport.getState()
  useImport.setState({
    accountId,
    plan: file ? planNow(file, accountId, deletedKeys) : null,
    choices: {
      ...emptyChoices(),
      themes: choices.themes,
      rememberThemes: choices.rememberThemes,
      rememberThemesBeforeLoan: choices.rememberThemesBeforeLoan,
      groups: choices.groups,
      remember: choices.remember,
      rememberBeforeLoan: choices.rememberBeforeLoan
    },
    selected: { groups: useImport.getState().selected.groups, rows: {} }
  })
  openDetailsIfNeeded()
}

/** From this many operations to save a file is big (W3): grouped in themes and brands at once, not a short list. */
export const BIG_IMPORT = 150

/**
 * Why a file is shown with all its details at once, as before the short list (W3, D167) – null: the short list is enough.
 * The deleted ones unknown (T674), a file of another account (F4), rows in the budget already (the file read
 * again, or under other keys – I1-3), rows not read, the account's first file, a very big one.
 */
export type FullReason = 'deleted' | 'account' | 'again' | 'skipped' | 'first' | 'big'
export function fullReason(): FullReason | null {
  const { plan, file, accountId, choices, deletedUnread } = useImport.getState()
  const { fi, records } = useData.getState()
  if (!plan || !file || !fi) return null
  if (deletedUnread != null) return 'deleted'
  if (accountMismatch(file.account, accountId, fi.settings.import.accountNumbers)) return 'account'
  const transactions = listOf(records.transactions)
  const counts = previewCounts(plan, choices)
  if ((counts.nothing && counts.known > 0) || readBefore(plan, counts.known) || reimportSuspicion(plan, transactions, choices)) return 'again'
  if (file.skipped.length) return 'skipped'
  if (!fi.settings.import.lastImport[accountId] && !transactions.some((t) => t.bank && t.accountId === accountId)) return 'first'
  return counts.total > BIG_IMPORT ? 'big' : null
}

/** A file read a second time: its days are all within one earlier import's, most of its rows known already. */
function readBefore(plan: ImportPlan, known: number): boolean {
  const { period } = plan
  if (!period || known * 2 <= plan.rows.length) return false
  return listOf(useData.getState().records.imports).some((b) => !b.undoneAt && b.accountId === plan.accountId && !!b.period && b.period.from <= period.from && period.to <= b.period.to)
}

export const setDetails = (details: boolean): void => useImport.setState({ details })

/** A reason come meanwhile (another account chosen, the deleted ones not read) opens the details; none ever closes them. */
function openDetailsIfNeeded(): void {
  if (!useImport.getState().details && fullReason()) setDetails(true)
}

/**
 * Plan again when what the plan read is not what it was made with (a keyword added, names merged, a member added, the
 * holder's names, a category, a container, a loan, the operations – B38; here, in the settings, on another computer).
 */
export function replanIfChanged(inputs: PlanInputs | null): void {
  const { plan, planInputs, busy } = useImport.getState()
  // The import writing its own records: planned once more by it (and after it, when the file stays open).
  if (!plan || !inputs || !planInputs || busy) return
  const changed = inputsChanged(inputs, planInputs)
  if (changed === 'none') return
  // The settings' parts in new objects of the same content (W18: the settings saved here or on another computer, another
  // of their parts changed): nothing to plan again – the new objects kept, so the next look is by reference again.
  if (changed === 'same') return void useImport.setState({ planInputs: inputs })
  // In the Worker when the window has one (przegląd R1 15): a save or a change from another computer never stops it.
  if (hasWorker()) return void replanAsync()
  replanImport()
}

/** How what a plan reads changed: not at all, only into new objects of the same content (`BY_CONTENT`), or really. */
function inputsChanged(inputs: PlanInputs, planInputs: PlanInputs): 'none' | 'same' | 'changed' {
  const changed = (Object.keys(inputs) as Array<keyof PlanInputs>).filter((k) => inputs[k] !== planInputs[k])
  if (!changed.length) return 'none'
  return changed.every((k) => BY_CONTENT.has(k) && deepEqual(inputs[k], planInputs[k])) ? 'same' : 'changed'
}

/** The plan again in the Worker running (przegląd R1 15): one at a time – what changed meanwhile is planned after it. */
let replanning: { again: boolean } | null = null

/**
 * The open file planned again in the Worker, the decisions carried over when it comes (`replanImport` with its plan –
 * also the ones made meanwhile). Given up when the file, its account or the folder changed meanwhile, or the import
 * writes (it plans itself); the Worker not answering – the window plans it, as before.
 */
async function replanAsync(): Promise<void> {
  if (replanning) {
    replanning.again = true
    return
  }
  const me = { again: false }
  replanning = me
  try {
    for (;;) {
      const st = useImport.getState()
      const source = sourceNow()
      if (!st.file || !st.plan || !source || st.busy || st.loading) return
      const inputs = planInputsNow()
      const { file, accountId, deletedKeys, deletedRows } = st
      const plan = await replanInWorker({ file, accountId, source, deletedKeys, deletedRows })
      const now = useImport.getState()
      if (now.file !== file || now.accountId !== accountId || now.deletedKeys !== deletedKeys || now.busy || !now.plan) return
      if (plan) replanImport(plan, inputs ?? undefined)
      else replanImport()
      const later = planInputsNow()
      const planned = useImport.getState().planInputs
      if (!me.again || !later || !planned || inputsChanged(later, planned) !== 'changed') return
      me.again = false
    }
  } catch (e) {
    if (!(e instanceof AnalysisCancelled)) toast(`Nie udało się przeliczyć podglądu importu: ${errorMessage(e)}`, 'error', 7000)
  } finally {
    if (replanning === me) replanning = null
  }
}

/** What a plan reads from the settings (small, compared by content); the records' maps change only with their content. */
const BY_CONTENT: ReadonlySet<keyof PlanInputs> = new Set(['rules', 'aliases', 'members', 'ownNames', 'categories', 'accountNumbers', 'accounts'])

/**
 * The plan once more (the rules changed – a keyword added, a rule deleted – or the operations did): the decisions stay;
 * a group whose proposal changed (another key) keeps its decision under the group of the same brand and direction.
 * `planned` – the plan made in the Worker with `inputs` (przegląd R1 15); none – made here now.
 */
export function replanImport(planned?: ImportPlan, inputs?: PlanInputs): void {
  const { file, accountId, deletedKeys, plan: old, choices, selected, accepted } = useImport.getState()
  if (!file || !old) return
  const plan = planned ?? planNow(file, accountId, deletedKeys)
  if (!plan) return
  if (planned && inputs) useImport.setState({ planInputs: inputs })
  const before = groupsOf(old)
  const fresh = groupsOf(plan)
  const keys = new Set(fresh.map((g) => g.group))
  // A theme keeps its decision while no operation joined it from outside (B39): its groups still follow it. Else the
  // decision becomes its groups' own – themes are keyed by the proposal, so other groups may join a theme now and must
  // not take a decision the user never saw for them.
  const rowsOf = (gs: readonly ImportGroup[], theme: string) => gs.filter((g) => g.theme === theme).flatMap((g) => g.rows.map((p) => p.key))
  const kept = new Set<string>()
  for (const theme of Object.keys(choices.themes)) {
    const was = new Set(rowsOf(before, theme))
    const now = rowsOf(fresh, theme)
    if (now.length && now.every((k) => was.has(k))) kept.add(theme)
  }
  const groups: Record<string, Choice> = {}
  const remember: Record<string, boolean> = {}
  const weak = new Set<string>()
  for (const g of before) {
    const own = choices.groups[g.group]
    // A group of a kept theme follows it still – unless it left it (another key): its operations carry the decision.
    const c = own ?? (kept.has(g.theme) && keys.has(g.group) ? undefined : choices.themes[g.theme])
    if (!c) continue
    groups[g.group] = c
    remember[g.group] = own ? (choices.remember[g.group] ?? true) : (choices.rememberThemes[g.theme] ?? true)
    if (own ? accepted.groups[g.group] : accepted.themes[g.theme]) weak.add(g.group)
  }
  // A group whose proposal changed (another key) passes the user's decision on by its operations: a new group whose
  // every operation had the same decision takes it as its own, the others row by row; an accepted offer gives way to
  // the new proposal. The ticks follow the operations the same way.
  const rows = { ...choices.rows }
  // A new member's money decided by the app (N85) stays so in its new group: the question is not answered by a replan.
  const implicit: Record<string, true> = {}
  for (const g of before) if (choices.implicit?.[g.group] && keys.has(g.group)) implicit[g.group] = true
  const carried = new Map<string, { c: Choice; remember: boolean; implicit: boolean }>()
  const tickedRows = { ...selected.rows }
  const fromGroups = new Set<string>()
  for (const g of before) {
    if (keys.has(g.group)) continue
    const c = groups[g.group]
    const app = !!choices.implicit?.[g.group] && !!choices.groups[g.group]
    if (c && !weak.has(g.group)) for (const p of g.rows) carried.set(p.key, { c, remember: remember[g.group]!, implicit: app })
    if (selected.groups[g.group])
      for (const p of g.rows) {
        tickedRows[p.key] = true
        fromGroups.add(p.key)
      }
    delete groups[g.group]
    delete remember[g.group]
  }
  for (const n of fresh) {
    if (groups[n.group]) continue
    const got = n.rows.map((p) => carried.get(p.key))
    const first = got[0]
    if (first && got.every((x) => x && sameChoice(x.c, first.c))) {
      groups[n.group] = first.c
      remember[n.group] = first.remember
      if (got.some((x) => x!.implicit)) implicit[n.group] = true
    } else
      n.rows.forEach((p, i) => {
        const x = got[i]
        // A row of the app's decision takes its new group's (no answer of the user's for it alone).
        if (x && !x.implicit && !rows[p.key]) rows[p.key] = x.c
      })
  }
  const tickedGroups: Record<string, true> = {}
  for (const g of before) if (selected.groups[g.group] && keys.has(g.group)) tickedGroups[g.group] = true
  for (const n of fresh)
    if (!tickedGroups[n.group] && n.rows.every((p) => fromGroups.has(p.key))) {
      tickedGroups[n.group] = true
      for (const p of n.rows) delete tickedRows[p.key]
    }
  const stillWeak = Object.fromEntries([...weak].filter((g) => keys.has(g)).map((g) => [g, true as const]))
  const keptOf = <T,>(m: Record<string, T>) => Object.fromEntries(Object.entries(m).filter(([t]) => kept.has(t)))
  const { lastDecided } = useImport.getState()
  // A question about a fee's payee gone with the change (the fee has one now) takes its answer along.
  const asked = new Set(payeeAsksOf(plan).map((a) => a.id))
  useImport.setState({
    plan,
    choices: {
      ...choices,
      fees: Object.fromEntries(Object.entries(choices.fees ?? {}).filter(([id]) => asked.has(id))),
      themes: keptOf(choices.themes),
      rememberThemes: keptOf(choices.rememberThemes),
      rememberThemesBeforeLoan: keptOf(choices.rememberThemesBeforeLoan ?? {}),
      groups,
      remember,
      // Of the groups decided still (a decision carried to a new group by its operations – the default there).
      rememberBeforeLoan: Object.fromEntries(Object.entries(choices.rememberBeforeLoan ?? {}).filter(([g]) => groups[g])),
      rows,
      implicit
    },
    selected: { groups: tickedGroups, rows: tickedRows },
    accepted: { themes: keptOf(accepted.themes), groups: stillWeak },
    lastDecided: lastDecided && keys.has(lastDecided) ? lastDecided : null
  })
}

const NO_ASKS: readonly PayeeAsk[] = []
const NO_LINKS: ReadonlyMap<string, FeeLink> = new Map()
let asksMemo: { of: readonly unknown[]; asks: readonly PayeeAsk[] } | null = null

/**
 * The fixed fees without a payee the open file may tell (A4, D167 – `payeeAsks`): once per plan and what it is asked of.
 * A fee a newer version wrote is read only here – never asked about.
 */
export function payeeAsksOf(plan: ImportPlan | null): readonly PayeeAsk[] {
  const s = useData.getState()
  if (!plan || !s.fi) return NO_ASKS
  const { notDuplicates } = s.fi.settings.import
  const today = warsawNow().date
  const of = [plan, s.records.containers, s.records.transactions, s.records.balances, s.fi.settings.budget, notDuplicates, today]
  if (asksMemo?.of.every((x, i) => x === of[i])) return asksMemo.asks
  const locked = lockedOf(s.records.containers)
  const containers = listOf(s.records.containers).filter((c) => !locked.has(c.id))
  const asks = payeeAsks({ plan, fees: { containers, start: budgetStartIn(s) }, transactions: listOf(s.records.transactions), today, refused: (id) => id in notDuplicates })
  asksMemo = { of, asks }
  return asks
}

/** The questions about the fees' payees of the open file. */
export function usePayeeAsks(): readonly PayeeAsk[] {
  useData((s) => s.records.containers)
  useData((s) => s.fi?.settings.import.notDuplicates)
  return payeeAsksOf(useImport((s) => s.plan))
}

/** The rows said to be a fixed fee's payment: the fee and its category (`feeLinks`). */
export function feeLinksOf(plan: ImportPlan | null, choices: ImportChoices): ReadonlyMap<string, FeeLink> {
  if (!Object.values(choices.fees ?? {}).includes(true)) return NO_LINKS
  const { fi, records } = useData.getState()
  return feeLinks(payeeAsksOf(plan), choices, { containers: listOf(records.containers) }, categoryIndex(fi?.settings.categories ?? []))
}

/**
 * „Przenieś plik do Kosza” (F14, D5 of D167): the file just imported – it holds the account's number and operations –
 * moved to the system's Recycle Bin at once (it may be taken back from there).
 */
export async function trashImportFile(): Promise<void> {
  const { fileRef, fileName } = useImport.getState()
  if (!fileRef) return
  try {
    const ok = await api.trashBankFile(fileRef)
    if (ok) useImport.setState({ fileRef: null })
    toast(ok ? `„${fileName}” jest teraz w Koszu systemu – stamtąd możesz go przywrócić.` : `Nie ma już pliku „${fileName}” – nic nie przeniesiono.`, ok ? 'success' : 'info', 5000)
  } catch (e) {
    toast(`Nie udało się przenieść „${fileName}” do Kosza: ${errorMessage(e)}`, 'error', 7000)
  }
}

/** „Zamknij plik”: the session closed, its decisions not imported one „Cofnij” away (N12). */
export function closeImport(): void {
  closeSession(true)
}

/**
 * The session closed with nothing to bring back: the phone's list given up (T819) – the session was the plan of the list,
 * its choices are the list's (`useScreen`), nothing of a file's.
 */
export function discardImportSession(): void {
  closeSession(false)
}

function closeSession(keep: boolean): void {
  const before = useImport.getState()
  // An import being written (B93): the file stays until it is done.
  if (before.busy) return
  const prev = keep && before.file && hasDecisions(before) ? snapshot(before) : null
  // A file being read goes too (AP-35): nothing opens after „Zamknij plik”.
  loadSeq++
  cancelAnalysis()
  useImport.setState({
    fileName: null,
    fileRef: null,
    file: null,
    bytes: null,
    mapping: null,
    mappingAccountId: null,
    via: null,
    loading: null,
    csvSetup: null,
    error: null,
    errorName: null,
    plan: null,
    choices: emptyChoices(),
    query: '',
    selected: noSelection(),
    accepted: { themes: {}, groups: {} },
    lastDecided: null,
    noProposal: {},
    done: null
  })
  // Decisions not imported (N12): back in one click.
  if (prev) toast(`Zamknięto „${prev.fileName}” bez importu.`, 'info', 10000, { label: 'Cofnij', run: () => restore(prev) })
}

function patchChoices(fn: (c: ImportChoices) => ImportChoices): void {
  useImport.setState((s) => ({ choices: fn(s.choices) }))
}

type GroupsState = Pick<ImportSession, 'choices' | 'accepted' | 'lastDecided'>

/** „zapamiętaj” kept before a loan's repayment (`rememberKept`): set, or gone (undefined). */
function setKept(m: Record<string, boolean>, key: string, v: boolean | undefined): Record<string, boolean> {
  if (v === undefined) delete m[key]
  else m[key] = v
  return m
}

/**
 * Groups decided, one state for all (W32) – every way a group's decision is set or taken back goes through it (przegląd
 * N1 5). A choice: the user's own – remembered as a rule by default (its `remember` given: as given – per group, a bulk
 * decision's differs by what each showed; after an accepted hint remembered as any of theirs – B97; a loan's repayment
 * over a decision that repaid none – not unless asked, D100 T358: `remembersByDefault`), no longer a new member's open
 * question (`implicit`, N85) nor an accepted offer. Null: back to its theme's decision (or the proposal) – its decision,
 * remembering, question and offer gone, and the keyword proposed for it (D78) with them. `closesProposal` – a decision of
 * several groups at once proposes no keyword: the one proposed for one of them closes.
 */
function groupsDecided(s: GroupsState, decided: Iterable<readonly [group: string, choice: Choice | null, remember?: boolean]>, opts: { closesProposal?: boolean } = {}): GroupsState {
  const groups = { ...s.choices.groups }
  const remember = { ...s.choices.remember }
  const beforeLoan = { ...s.choices.rememberBeforeLoan }
  const implicit = { ...s.choices.implicit }
  const accepted = { ...s.accepted.groups }
  let lastDecided = s.lastDecided
  for (const [group, choice, given] of decided) {
    if (choice) {
      const [prev, was, kept] = [s.choices.groups[group], s.choices.remember[group], beforeLoan[group]]
      groups[group] = choice
      remember[group] = given ?? (accepted[group] ? true : remembersByDefault(choice, prev, was, kept))
      // The user's own „zapamiętaj” while a loan's repayment is chosen (przegląd N2 3.1): back without it.
      setKept(beforeLoan, group, rememberKept(choice, prev, was, kept))
    } else {
      delete groups[group]
      delete remember[group]
      delete beforeLoan[group]
    }
    delete implicit[group]
    delete accepted[group]
    if (group === lastDecided && (!choice || opts.closesProposal)) lastDecided = null
  }
  return { choices: { ...s.choices, groups, remember, rememberBeforeLoan: beforeLoan, implicit }, accepted: { ...s.accepted, groups: accepted }, lastDecided }
}

/**
 * A decision for a whole group: the user's own is remembered as a rule by default (they can untick it); `remember`
 * false = not by default (the bank's hints taken in one click are no decision of the user – D68).
 */
export function chooseGroup(group: string, choice: Choice, remember?: boolean): void {
  // A loan's repayment (D100, T358): a rule of it only when asked – „zapamiętaj” starts off (`groupsDecided`).
  useImport.setState((s) => groupsDecided(s, [[group, choice, remember]]))
}

/**
 * A new household member's group (N85, „+ domownik”): their money – the user's decision, a rule of the sender as any –,
 * the rest beyond their debt as income for now: no answer („zaliczka czy przychód?” still asked, never remembered for
 * the person until answered).
 */
export function decideNewMember(group: string, choice: Choice): void {
  patchChoices((c) => ({ ...c, groups: { ...c.groups, [group]: choice }, implicit: { ...c.implicit, [group]: true } }))
  unaccept('groups', group)
}

/**
 * The user's decision for one group on its own (not a bulk one): a keyword rule may be proposed for it (1.2.2, D78) –
 * a new decision opens the proposal again.
 */
export function decideGroup(group: string, choice: Choice): void {
  chooseGroup(group, choice)
  useImport.setState((s) => {
    const noProposal = { ...s.noProposal }
    delete noProposal[group]
    return { lastDecided: group, noProposal }
  })
}

export const closeProposal = (group: string) => useImport.setState((s) => ({ noProposal: { ...s.noProposal, [group]: true } }))

/** The bank's hint taken for one group: an offer accepted, not the user's decision – no rule (D68). */
export function acceptGroupHint(group: string, choice: Choice): void {
  chooseGroup(group, choice, false)
  useImport.setState((s) => ({ accepted: { ...s.accepted, groups: { ...s.accepted.groups, [group]: true } } }))
}

/** The user's own choice: no longer an accepted offer. */
function unaccept(kind: 'themes' | 'groups', key: string): void {
  const { accepted } = useImport.getState()
  if (!accepted[kind][key]) return
  const next = { ...accepted[kind] }
  delete next[key]
  useImport.setState({ accepted: { ...accepted, [kind]: next } })
}

/** A group back to its theme's decision (or the proposal) – a new member's question with its decision (N85). */
export function clearGroup(group: string): void {
  useImport.setState((s) => groupsDecided(s, [[group, null]]))
}

/**
 * A decision for a whole theme (1.2.1): every group of it without its own decision; remembered by brand like a group's.
 * `accepted` = what was offered taken as it is (a new proposal wins over it on a re-plan).
 */
export function chooseTheme(theme: string, choice: Choice, remember?: boolean, accepted = false): void {
  // The user's own choice after an accepted hint (B97): remembered by default.
  const wasHint = !accepted && !!useImport.getState().accepted.themes[theme]
  patchChoices((c) => {
    const [prev, was, kept] = [c.themes[theme], c.rememberThemes[theme], c.rememberThemesBeforeLoan?.[theme]]
    const on = remember ?? (wasHint ? true : remembersByDefault(choice, prev, was, kept))
    // As a group's (przegląd N2 3.1): the user's own „zapamiętaj” back after a loan's repayment.
    const beforeLoan = setKept({ ...c.rememberThemesBeforeLoan }, theme, rememberKept(choice, prev, was, kept))
    return { ...c, themes: { ...c.themes, [theme]: choice }, rememberThemes: { ...c.rememberThemes, [theme]: on }, rememberThemesBeforeLoan: beforeLoan }
  })
  if (accepted) useImport.setState((s) => ({ accepted: { ...s.accepted, themes: { ...s.accepted.themes, [theme]: true } } }))
  else unaccept('themes', theme)
}

/**
 * A decision for a theme whose brands were each decided the same, without „w tym za” of an amount (`themeShows` 'same' –
 * shown as the theme's, `themeCommon`): theirs give way – the theme decides them all, as the screen shows.
 */
function chooseThemeOverGroups(t: ImportTheme, choice: Choice): void {
  useImport.setState((s) => groupsDecided(s, t.groups.map((g) => [g.group, null] as const)))
  chooseTheme(t.theme, choice)
}

/**
 * A change on a theme's row (N78, T336): of its own decision or its proposal – the theme's decision; of its brands' common
 * decision ('same') – the theme's decision of them all; of their common decision with „w tym za” ('brands') – each
 * brand's own: the change in each, the lines as each brand has them (none to edit on the theme's row). Never one theme
 * decision of brands with lines: its amount is for all the theme's rows together, a brand's for its rows – one amount
 * made of theirs (one brand's, the sum, what they give now) was never what each brand typed (reviews N1 2–4).
 */
export function chooseThemeRow(t: ImportTheme, next: Choice): void {
  const shows = themeShows(t, useImport.getState().choices)
  if (shows === 'brands') chooseBrandsAlike(t, next)
  else if (shows === 'same') chooseThemeOverGroups(t, next)
  else chooseTheme(t.theme, next)
}

/**
 * A change of the brands' common decision with „w tym za” or a loan's part (`chooseThemeRow`): every brand takes it as the
 * user's own (as `chooseGroup`, one state for all – W32), its lines as typed (of 0 zł too) unless the change itself
 * changed the lines (another kind or member – `choiceFor` – has none: as that change in each brand; the same member's
 * money keeps them – `listChoice`, T351).
 */
function chooseBrandsAlike(t: ImportTheme, next: Choice): void {
  useImport.setState((s) => {
    const keepsLines = linesKey(next.shares) === linesKey(s.choices.groups[t.groups[0]!.group]?.shares)
    const decided = t.groups.map((g) => [g.group, keepsLines ? { ...next, shares: s.choices.groups[g.group]?.shares } : next] as const)
    // A decision of several brands proposes no keyword (D78): the one proposed for a brand decided apart closes.
    return groupsDecided(s, decided, { closesProposal: true })
  })
}

export function chooseRow(key: string, choice: Choice | null): void {
  patchChoices((c) => {
    const rows = { ...c.rows }
    if (choice) rows[key] = choice
    else delete rows[key]
    return { ...c, rows }
  })
}

export const setRemember = (group: string, on: boolean) => patchChoices((c) => ({ ...c, remember: { ...c.remember, [group]: on } }))
export const setRememberTheme = (theme: string, on: boolean) => patchChoices((c) => ({ ...c, rememberThemes: { ...c.rememberThemes, [theme]: on } }))
/** A map with `key` set, or without it (null – nothing said). */
function answered(map: Record<string, boolean>, key: string, on: boolean | null): Record<string, boolean> {
  const out = { ...map }
  if (on == null) delete out[key]
  else out[key] = on
  return out
}

export const setNoMerge = (key: string, on: boolean | null) => patchChoices((c) => ({ ...c, noMerge: answered(c.noMerge, key, on) }))
export const setRemoveVanished = (id: string, on: boolean) => patchChoices((c) => ({ ...c, removeVanished: { ...c.removeVanished, [id]: on } }))
export const setRestoreDeleted = (key: string, on: boolean | null) => patchChoices((c) => ({ ...c, restoreDeleted: answered(c.restoreDeleted, key, on) }))
/** „To stała opłata …?” answered (`PayeeAsk.id`): „Tak”, „Nie”, or asked again (null). */
export const answerFee = (id: string, yes: boolean | null) => patchChoices((c) => ({ ...c, fees: answered(c.fees ?? {}, id, yes) }))
/** All the rows left out to take after all at once (the phone's „To inna operacja – dodaj” of its list's rows, T819). */
export const replaceRestoreDeleted = (keys: Record<string, boolean>) => patchChoices((c) => ({ ...c, restoreDeleted: keys }))
export const setMoveHere = (key: string, on: boolean) => patchChoices((c) => ({ ...c, moveHere: { ...c.moveHere, [key]: on } }))
export const setRemoveCopy = (key: string, on: boolean) => patchChoices((c) => ({ ...c, removeCopies: { ...c.removeCopies, [key]: on } }))

// ------------------------------------------------------------------ search and selection (1.2.1)

export const setImportQuery = (query: string) => useImport.setState({ query })

/** Tick or untick groups and rows (a theme's tick = its groups). */
export function selectImport(target: { groups?: readonly string[]; rows?: readonly string[] }, on: boolean): void {
  useImport.setState((s) => {
    // A map not touched stays the same object (W17).
    const groups = target.groups?.length ? { ...s.selected.groups } : s.selected.groups
    const rows = target.rows?.length ? { ...s.selected.rows } : s.selected.rows
    for (const g of target.groups ?? []) if (on) groups[g] = true
    else delete groups[g]
    for (const r of target.rows ?? []) if (on) rows[r] = true
    else delete rows[r]
    return { selected: { groups, rows } }
  })
}

export const clearImportSelection = () => useImport.setState({ selected: noSelection() })

/** The ticked rows (of the plan): of the ticked groups and the ticked ones apart, each once. */
export function selectedRowKeys(groups: readonly ImportGroup[], selected = useImport.getState().selected): string[] {
  const keys = new Set<string>()
  for (const g of groups) for (const p of g.rows) if (selected.groups[g.group] || selected.rows[p.key]) keys.add(p.key)
  return [...keys]
}

/**
 * One decision for everything ticked: a ticked group takes it as its own (remembered), a row ticked apart as the
 * row's; where it does not fit the money (income for a purchase) nothing changes – nor where the group or the row is a
 * loan, PIT-38, XTB or a member's money and the decision another kind (AP-6, `bulkKeeps`: counted as not fitting,
 * `kept` of them). Returns how many took it, and not.
 */
function withKeptShares(current: Choice, next: Choice): Choice {
  if (current.memberId && current.memberId === next.memberId && current.shares?.length && !next.shares?.length) {
    return { ...next, shares: current.shares }
  }
  return next
}

export function chooseSelected(groups: readonly ImportGroup[], option: Option, categoryId: string | null, share: Share | null = null): { applied: number; unfit: number; kept: number } {
  const { selected, lastDecided, choices, accepted } = useImport.getState()
  const choice = choiceFor(option, { kind: 'expense', categoryId }, share)
  let applied = 0
  let unfit = 0
  let kept = 0
  // What a group shows now: its own decision, its theme's, else the proposal.
  const shown = (g: ImportGroup): Choice => choices.groups[g.group] ?? choices.themes[g.theme] ?? g.proposed
  const takes = (direction: ImportGroup['direction'], current: Choice): boolean => {
    if (!fits(option, direction)) return false
    if (!bulkKeeps(option, current)) return true
    kept++
    return false
  }
  // One state for all (W32): copies made once, not one per group – each copy and each listener for every group.
  const decided: Array<readonly [string, Choice, boolean]> = []
  const rows = { ...choices.rows }
  const rowGroup = new Map(groups.flatMap((g) => g.rows.map((p) => [p.key, g] as const)))
  for (const g of groups) {
    if (!selected.groups[g.group]) continue
    const cur = shown(g)
    if (takes(g.direction, cur)) {
      // Remembered – a loan's repayment over what did not repay one: no rule of it unless asked (D100, T358).
      const c = withKeptShares(cur, choice)
      decided.push([g.group, c, remembersByDefault(c, cur, true)])
      applied++
    } else unfit++
  }
  for (const key of Object.keys(selected.rows)) {
    const g = rowGroup.get(key)
    if (!g || selected.groups[g.group]) continue
    const cur = choices.rows[key] ?? shown(g)
    if (takes(g.direction, cur)) {
      rows[key] = withKeptShares(cur, choice)
      applied++
    } else unfit++
  }
  // The ticked groups' own, remembered as above; a bulk decision proposes no keyword (D78) – the one proposed for a group
  // decided apart closes when it changes.
  useImport.setState(groupsDecided({ choices: { ...choices, rows }, accepted, lastDecided }, decided, { closesProposal: true }))
  return { applied, unfit, kept }
}

export function pruneStaleAccountNumbers(
  current: Readonly<Record<string, string>>,
  transactions: readonly Transaction[],
  targetAcc: string,
  number: string
): Record<string, string> {
  const result: Record<string, string> = { ...current, [targetAcc]: number }
  for (const [accId, num] of Object.entries(current)) {
    if (accId === targetAcc) continue
    if (num === number) {
      const hasTx = transactions.some((t) => t.accountId === accId && !!t.bank)
      if (!hasTx) {
        delete result[accId]
      }
    }
  }
  return result
}

export const setSkip = (keys: readonly string[], on: boolean) =>
  patchChoices((c) => {
    const skip = { ...c.skip }
    for (const k of keys) if (on) skip[k] = true
    else delete skip[k]
    return { ...c, skip }
  })

/** The ticked rows out of this import (or back in). Returns how many. */
export function skipSelected(groups: readonly ImportGroup[], on: boolean): number {
  const keys = selectedRowKeys(groups)
  setSkip(keys, on)
  return keys.length
}

/**
 * Where a theme stands: 'todo' – groups without any proposal wait for the user, or a member's money with a rest nobody
 * answered about (`restsAsked`); 'check' – recognized (a chain, a keyword, the app), the user may confirm or change;
 * 'done' – the user decided it, or every group is decided or the user's rule.
 */
export type ThemeStatus = 'todo' | 'check' | 'done'

function hasUnansweredAskSurplus(t: Pick<ImportTheme, 'groups'>, c: ImportChoices): boolean {
  const plan = useImport.getState().plan
  const members = useData.getState().fi?.settings.household.members
  if (!plan || !members?.length) return false
  const askIds = new Set(members.filter((m) => m.inflow === 'ask').map((m) => m.id))
  if (!askIds.size) return false
  const fleet = fleetNow()
  const view = sharesView(plan, c, fleet?.household ?? null, members, fleet?.loans)
  if (!view) return false
  for (const g of t.groups)
    for (const p of g.rows) {
      if (c.skip[p.key]) continue
      const parts = view.parts.get(p.key)
      if (!parts?.length) continue
      const rowOwed = new Map<string, number>()
      const rowRepay = new Map<string, number>()
      for (const x of parts) {
        if (x.loanId || !askIds.has(x.memberId)) continue
        if (x.surplus && !x.inflowKind) return true
        if (!x.inflowKind || x.inflowKind === 'repay') {
          if (!rowOwed.has(x.memberId)) rowOwed.set(x.memberId, owedLeftOfRow(view, p.key, p.row.amount, x.memberId))
          const next = (rowRepay.get(x.memberId) ?? 0) + x.amount
          rowRepay.set(x.memberId, next)
          if (!x.advance && !x.advanceChosen && next > (rowOwed.get(x.memberId) ?? 0)) return true
        }
      }
    }
  return false
}

/** The groups with a rest of others' money („w tym za”) nobody answered about (D102): the answer is at their lines. */
export const surplusAsked = (groups: readonly ImportGroup[], c: ImportChoices): ReadonlySet<string> =>
  new Set(groups.filter((g) => g.direction === 'in' && hasUnansweredAskSurplus({ groups: [g] }, c)).map((g) => g.group))

/** Does nobody answer yet what the rest of a group's money is (D80 b): of an „ask” member's, of a new member's (N85)? */
const asksRest = (g: ImportGroup, c: ImportChoices): boolean => !!c.implicit?.[g.group] || (g.source === 'none' && g.proposed.household && !c.groups[g.group] && !c.themes[g.theme])

const NO_RESTS: ReadonlyMap<string, number> = new Map()
let restsMemo: { of: readonly unknown[]; rests: ReadonlyMap<string, number> } | null = null

/**
 * „Zaliczka czy przychód?” by the group (T996): what of its money is beyond what the member owes (`memberRests`, grosze) –
 * 0: all of it repays them, nothing to ask. A group answered already is not here; of its rows only the ones coming in
 * without a decision of their own count. Once per plan, decisions and what the household's ledger reads.
 */
export function restsAsked(plan: ImportPlan | null, c: ImportChoices): ReadonlyMap<string, number> {
  const { fi, records } = useData.getState()
  if (!plan || !fi) return NO_RESTS
  const of = [plan, c, records.transactions, records.balances, fi.settings.household, fi.settings.budget]
  if (restsMemo?.of.every((x, i) => x === of[i])) return restsMemo.rests
  const groups = groupsOf(plan, c.restoreDeleted)
  const asking = groups.filter((g) => asksRest(g, c))
  const input = asking.length ? fleetInputNow() : null
  const fleet = input ? fleetNow() : null
  const spread = input ? sharesView(plan, c, fleet?.household ?? null, fi.settings.household.members, fleet?.loans) : null
  let rests = NO_RESTS
  if (input && spread) {
    const rows = memberRests(plan, c, groups, spread, input, { today: warsawNow().date, now: new Date().toISOString() })
    rests = new Map(asking.map((g) => [g.group, g.rows.reduce((sum, p) => sum + (c.rows[p.key] ? 0 : (rows.get(p.key) ?? 0)), 0)]))
  }
  restsMemo = { of, rests }
  return rests
}

/** The rest a group (a theme – its groups together) still asks about; undefined – it asks nothing (`restsAsked`). */
export function restOf(groups: readonly ImportGroup[], s: Pick<ImportSession, 'plan' | 'choices'>): number | undefined {
  const rests = groups.flatMap((g) => (asksRest(g, s.choices) ? (restsAsked(s.plan, s.choices).get(g.group) ?? []) : []))
  return rests.length ? rests.reduce((a, b) => a + b, 0) : undefined
}

export function themeStatus(t: ImportTheme, c: ImportChoices): ThemeStatus {
  const rests = restsAsked(useImport.getState().plan, c)
  // The rest of a member's money nobody answered about – a new member's too (N85), an „ask” member's in „w tym za” (D102).
  if (t.groups.some((g) => (rests.get(g.group) ?? 0) > 0) || hasUnansweredAskSurplus(t, c)) return 'todo'
  if (c.themes[t.theme]) return 'done'
  const open = t.groups.filter((g) => !c.groups[g.group] && g.source !== 'rule')
  if (!open.length) return 'done'
  return open.some((g) => g.source === 'none' && !rests.has(g.group)) ? 'todo' : 'check'
}

/** Themes of expenses the bank's category hints at, still without a decision. */
export const hintable = (themes: readonly ImportTheme[], c: ImportChoices) => themes.filter((t) => t.basis.kind === 'hint' && t.direction === 'out' && themeStatus(t, c) === 'todo')

/** „Przyjmij podpowiedzi mBanku”: the bank's category for the expense themes it hints at – no rules (D68). */
export function acceptHints(themes: readonly ImportTheme[]): number {
  const { choices, accepted } = useImport.getState()
  const todo = hintable(themes, choices)
  // One state for all the themes (W32).
  const next = { ...choices.themes }
  const remember = { ...choices.rememberThemes }
  const acceptedThemes = { ...accepted.themes }
  for (const t of todo)
    if (t.basis.kind === 'hint') {
      next[t.theme] = { kind: 'expense', categoryId: t.basis.categoryId, refundable: false, household: false, memberId: null, advance: false, counterAccountId: null }
      remember[t.theme] = false
      acceptedThemes[t.theme] = true
    }
  if (todo.length) useImport.setState({ choices: { ...choices, themes: next, rememberThemes: remember }, accepted: { ...accepted, themes: acceptedThemes } })
  return todo.length
}

/** The members' parts of the open file as the import writes them (AF-27), with what each member owes with its purchases. */
export interface SharesView extends SharesSpread {
  owed: Map<string, number>
}

/** The engine's loans (`FleetState.loans`): their open amounts cap the loans' parts of the file (D100). */
export type LoanStates = readonly Pick<LoanState, 'loan' | 'open'>[] | null | undefined

let sharesMemo: { plan: ImportPlan; choices: ImportChoices; ledger: HouseholdLedger | null; members: readonly HouseholdMember[]; loans: LoanStates; view: SharesView } | null = null

const openMemo = new WeakMap<object, Map<string, number>>()
/** The loans given open now by id (D100) – once per engine's list. */
function openLoans(states: LoanStates): Map<string, number> | undefined {
  if (!states) return undefined
  let out = openMemo.get(states)
  if (!out) openMemo.set(states, (out = new Map(states.filter((s) => s.loan.direction === 'given' && s.loan.closedAt == null).map((s) => [s.loan.id, s.open]))))
  return out
}

/**
 * The parts of other members each row of the file carries (D81 – „w tym za X”, AF-27: a group's spread over its rows,
 * never beyond what they owe) and of the loans given (D100 – never beyond what each owes, `loans` – the engine's), and
 * what each member owes once the file's purchases are in (`ledger` – the engine's now). Once per plan, decisions, ledger,
 * members and loans.
 */
export function sharesView(plan: ImportPlan | null, choices: ImportChoices, ledger: HouseholdLedger | null, members: readonly HouseholdMember[], loans?: LoanStates): SharesView | null {
  if (!plan) return null
  const m = sharesMemo
  if (m && m.plan === plan && m.choices === choices && m.ledger === ledger && m.members === members && m.loans === loans) return m.view
  const owed = owedWithFile(
    plan,
    choices,
    (id) => (ledger ? balanceOf(ledger, id) : { owed: 0, deposit: 0 }),
    members.map((x) => x.id),
    openLoans(loans)
  )
  const view: SharesView = { ...rowShares(plan, choices, owed), owed }
  sharesMemo = { plan, choices, ledger, members, loans, view }
  return view
}

const partsSum = (lines: readonly SharePart[]) => lines.reduce((a, x) => a + Math.max(0, x.amount), 0)

/**
 * The import's decision a „w tym za” is of (AF-27): its key (`g:<group>`, `t:<theme>`) – or the keys of a theme's groups
 * when the theme shows their common decision without lines of an amount (N78 – a new line there starts at what the member
 * owes beyond their rows' parts, and is the theme's decision then: `chooseThemeRow`).
 */
export type DecisionKeys = string | readonly string[]
const keysOf = (from: DecisionKeys): readonly string[] => (typeof from === 'string' ? [from] : from)

/**
 * What a theme's row shows (N78): its own decision; its groups' common one (each decided alike – `sameChoice`): 'same',
 * or – of more groups with „w tym za” of an amount – 'brands' (their lines are each brand's: said on the theme's row,
 * edited in the brand; a change there goes to each brand – `chooseThemeRow`, T336); theirs that differ; or none.
 */
export type ThemeShows = 'theme' | 'same' | 'brands' | 'mixed' | 'open'
export function themeShows(t: Pick<ImportTheme, 'theme' | 'groups'>, c: Pick<ImportChoices, 'themes' | 'groups'>): ThemeShows {
  if (c.themes[t.theme]) return 'theme'
  const own = t.groups.map((g) => c.groups[g.group])
  if (!own.every(Boolean)) return 'open'
  if (!own.every((x) => sameChoice(x!, own[0]!))) return 'mixed'
  // Alike, so each has the same lines of an amount (`sameChoice` – lines of 0 zł aside).
  return own.length > 1 && own[0]!.shares?.some((x) => x.amount > 0) ? 'brands' : 'same'
}

/** The decision a theme row's „w tym za” is of: its groups' when it shows their common one (of one group – its key), else its own. */
export const themeSharesFrom = (t: Pick<ImportTheme, 'theme' | 'groups'>, shows: ThemeShows): DecisionKeys =>
  shows === 'same' || shows === 'brands' ? (t.groups.length === 1 ? `g:${t.groups[0]!.group}` : t.groups.map((g) => `g:${g.group}`)) : `t:${t.theme}`

/**
 * The decision a theme's row shows when each of its groups decided alike (N78 – `themeShows` 'same' or 'brands'; none
 * otherwise): the first group's, as it is (their lines of an amount are the same – a reference, nothing summed).
 */
export function themeCommon(t: Pick<ImportTheme, 'theme' | 'groups'>, c: Pick<ImportChoices, 'themes' | 'groups'>): Choice | undefined {
  const shows = themeShows(t, c)
  return shows === 'same' || shows === 'brands' ? c.groups[t.groups[0]!.group] : undefined
}

/** What a member still owes back beyond their own money of the file and its parts given by others than `from` (the decision). */
export function owedLeftOfDecision(view: SharesView, from: DecisionKeys, memberId: string): number {
  let given = 0
  for (const k of keysOf(from)) for (const l of view.spread.get(k) ?? []) if (l.memberId === memberId) given += l.given.reduce((s, g) => s + g.amount, 0)
  return Math.max(0, (view.owed.get(memberId) ?? 0) - ((view.total.get(memberId) ?? 0) - given))
}

/** A line's spread over the rows of a group or a theme (AF-27): typed, given row by row, cut at what the member owes. */
export interface LineSpread {
  typed: number
  given: Array<{ date: string; amount: number }>
  /** Less than typed because the member owes no more (else: the rows' money ran out). */
  capped: boolean
  /** A rule's loan part of each inflow (T358): that amount (`typed` – for all the rows). */
  each?: number
}

/**
 * The „w tym za” lines of one decision (`g:<group>`, `t:<theme>` – AF-27) spread over its rows, by the line (its place
 * in the decision's own lines, of 0 zł too): what was typed, where it went, and whether less because the member owes no
 * more – the note at the line („X z Y zł (tyle … ma oddać)”, „… nie ma nic do oddania”). Never of several decisions
 * together: the brands' lines shown by their theme stay each brand's (T336).
 */
export function lineSpreads(view: SharesView, from: string): Record<number, LineSpread> {
  const out: Record<number, LineSpread> = {}
  for (const l of view.spread.get(from) ?? []) {
    const total = l.given.reduce((a, g) => a + g.amount, 0)
    // Whose (`SpreadLine.memberId`): a member's id or a loan's key (`loanKey`, D100) – its debt the loan's open amount.
    out[l.line] = {
      typed: l.typed,
      given: l.given.map((g) => ({ date: g.date, amount: g.amount })),
      capped: total < l.typed && (view.total.get(l.memberId) ?? 0) >= (view.owed.get(l.memberId) ?? 0),
      ...(l.each != null ? { each: l.each } : {})
    }
  }
  return out
}

/** …beyond the parts of the other rows than `key` (`memberId` – a member's id or a loan's key, `loanKey`). */
export function owedLeftOfRow(view: SharesView, key: string, amount: number, memberId: string): number {
  let mine = 0
  let money = amount
  for (const x of view.parts.get(key) ?? []) {
    const v = Math.min(x.amount, money)
    money -= v
    if (shareWho(x) === memberId && !x.surplus && (!x.inflowKind || x.inflowKind === 'repay')) mine += v
  }
  return Math.max(0, (view.owed.get(memberId) ?? 0) - ((view.total.get(memberId) ?? 0) - mine))
}

/**
 * Where a new „w tym za X” starts (D81 – „z kwotą tego, co X ma oddać”, AF-27): what X still owes back, at most the money
 * its rows have left beyond the other lines – of a group's or a theme's decision (`from`)…
 */
export const decisionStart = (view: SharesView, from: DecisionKeys, memberId: string, lines: readonly SharePart[]): number =>
  Math.max(0, Math.min(owedLeftOfDecision(view, from, memberId), keysOf(from).reduce((a, k) => a + (view.rows.get(k)?.sum ?? 0), 0) - partsSum(lines)))

/** …or of one row (`key`, its `amount`). */
export const rowStart = (view: SharesView, key: string, amount: number, memberId: string, lines: readonly SharePart[]): number =>
  Math.max(0, Math.min(owedLeftOfRow(view, key, amount, memberId), amount - partsSum(lines)))

/**
 * The household members' answers „zaliczka / przychód” of an import (N84): one per operation that comes in with the
 * user's own decision (its row's, its group's, its theme's) – not a proposal, not „+ domownik” alone (N85), not one left
 * out of the import.
 */
export function inflowVotes(groups: readonly ImportGroup[], c: ImportChoices): Array<{ kind: 'income'; memberId: string; advance: boolean }> {
  const out: Array<{ kind: 'income'; memberId: string; advance: boolean }> = []
  for (const g of groups)
    for (const p of g.rows) {
      if (c.skip[p.key]) continue
      const own = c.rows[p.key] ?? (c.groups[g.group] ? (c.implicit?.[g.group] ? undefined : c.groups[g.group]) : c.themes[g.theme])
      // The question is the rest beyond their debt (D80 b): an explicit independent income or advance for the future
      // answers nothing of it (AP-4 – it skips the debt).
      if (own && own.kind === 'income' && own.household) {
        const senderId = own.memberId ?? HOUSE_MEMBER_ID
        if ((own.inflowKind ?? 'repay') === 'repay') out.push({ kind: 'income', memberId: senderId, advance: own.advance })
        // Other members' surplus answers in „w tym za” (D102): one per member per operation.
        const voted = new Set<string>([senderId])
        for (const x of own.shares ?? []) {
          if (x.loanId || !x.memberId || voted.has(x.memberId) || (x.amount <= 0 && !x.each)) continue
          if (x.inflowKind === 'income' || x.inflowKind === 'advance') {
            voted.add(x.memberId)
            out.push({ kind: 'income', memberId: x.memberId, advance: x.inflowKind === 'advance' })
          } else if (!x.surplus && (x.advance || x.advanceChosen)) {
            voted.add(x.memberId)
            out.push({ kind: 'income', memberId: x.memberId, advance: x.advance })
          }
        }
      }
    }
  return out
}

/**
 * Import: everything saved first, the backup (spec: a backup before every import), the plan once more against the
 * operations now, the records, the rules learned, the holder's name remembered, the time of the import.
 */
/**
 * The balance the bank's file says, confirmed when the budget is the same at the end of its last day (F5): a confirmation
 * of that day – none when the account has no opening balance yet (the wizard sets it) or the day is confirmed so already.
 * Apart only by entries the bank has not booked yet (T997) – of the last day before them, unless a later one is confirmed.
 */
function confirmFromStatement(st: Statement, format: MbankFile['format']): Balance | null {
  const s = useData.getState()
  const input = { transactions: listOf(s.records.transactions), balances: listOf(s.records.balances), tx: (id: string) => s.records.transactions[id]?.record }
  const { balances } = input
  const opening = openingOf(st.accountId, balances)
  if (!opening || st.end.date < opening.date) return null
  const check = statementCheck(st, input)
  const at = check.diff === 0 ? st.end : waitingOf(st, check, { ...input, today: warsawNow().date })?.agreed
  if (!at) return null
  if (balances.some((b) => b.kind === 'confirmation' && b.accountId === st.accountId && ((b.date === at.date && b.amount === at.balance) || (check.diff !== 0 && b.date > at.date)))) return null
  const now = new Date().toISOString()
  // Its moment of confirming (T383): „Inwentaryzacja” counts the day of the import, not the file's last day.
  const record = balanceSchema.parse({ schemaVersion: SCHEMA_VERSION, id: newId(), createdAt: now, updatedAt: now, confirmedAt: now, date: at.date, accountId: st.accountId, kind: 'confirmation', amount: at.balance, correctionId: null, note: format === 'csv' ? 'Saldo z pliku banku (CSV)' : 'Saldo z pliku banku (historia rachunku)' })
  // The folder not taking it (T636): no confirmation – never one shown that is not there.
  return addRecord('balances', record) ? record : null
}

/**
 * The purchases the members' money of the file surely pays back (1.12.0, D91): named before it is written, with what
 * the import changes – a member's transfer finding its purchase in the same file too. None sure – it waits to be assigned.
 */
function withRepayments(result: ImportResult): ImportResult {
  const input = fleetInputNow()
  if (!input || !result.create.length) return result
  const changed = new Map([...result.update, ...result.create].map((t) => [t.id, t]))
  const gone = new Set(result.remove)
  const transactions = [...input.transactions.filter((t) => !gone.has(t.id) && !changed.has(t.id)), ...changed.values()]
  const links = linkRepayments({ ...input, transactions }, new Set(result.create.map((t) => t.id)), warsawNow().date)
  return links.size ? { ...result, create: result.create.map((t) => (links.has(t.id) ? { ...t, ...links.get(t.id)! } : t)) } : result
}

/**
 * The import's batch (F4 „Cofnij import”), written after its records: what it created, changed and deleted, its rules
 * and settings before and after it. Keeps the last ten. Returns its id; null – the folder did not take it (T636).
 */
function writeBatch(
  f: Omit<BatchFacts, 'id' | 'savedAt' | 'machine' | 'after'> & { membersBefore: readonly HouseholdMember[]; importAfter: ImportSettings; membersAfter: readonly HouseholdMember[] }
): string | null {
  const inflowsBefore: Record<string, string> = {}
  const inflowsAfter: Record<string, string> = {}
  for (const m of f.membersAfter) {
    const was = f.membersBefore.find((x) => x.id === m.id)
    if (was && was.inflow !== m.inflow) {
      inflowsBefore[m.id] = was.inflow
      inflowsAfter[m.id] = m.inflow
    }
  }
  const imp = f.importAfter
  const batch = importBatch({
    ...f,
    id: newId(),
    savedAt: new Date().toISOString(),
    machine: null,
    before: { ...f.before, inflows: inflowsBefore },
    after: { lastImport: imp.lastImport[f.accountId] ?? null, coveredTo: imp.coveredTo[f.accountId] ?? null, accountNumber: imp.accountNumbers[f.accountId] ?? null, inflows: inflowsAfter }
  })
  if (!addRecord('imports', batch)) return null
  // The oldest beyond ten: no version kept in the history (only this list knows them).
  const drop = batchesToDrop(listOf(useData.getState().records.imports))
  if (drop.length) void deleteRecords('imports', drop, { reason: 'drop' })
  return batch.id
}

/** Why an import is not done (T636): the folder read only – with its reason. */
const readOnlyRefusal = (status: { readOnlyReason: string | null }): string => `Folder jest tylko do odczytu${status.readOnlyReason ? ` (${status.readOnlyReason})` : ''} – import niemożliwy.`
/** The folder changed during an import (I2-1, T636): before its first write – nothing of it anywhere. */
const FOLDER_LEFT = 'Import przerwany: w trakcie zmienił się folder danych – nic nie zaimportowano.'
/** … and during its writes: a part of it may be in the folder it began in, nothing more goes to the other one. */
const FOLDER_LEFT_WRITING = 'Import przerwany: w trakcie zapisu zmienił się folder danych – część importu mogła zostać w poprzednim folderze; otwórz go i sprawdź operacje.'

/** „Anuluj” of the question of rows already in the budget (I1-3): nothing imported, the file stays open. */
export const cancelReimport = (): void => useImport.setState({ reimportAsk: null })

/**
 * Is the question of rows already in the budget (`reimportAsk`, T666) still of the plan shown (review R1 5)? The same
 * plan, or one of the same content (`planSignature`) – a re-plan makes a new object (a save stamping records, the
 * settings in new objects), and the question went at each of them.
 */
export function reimportAskFits(ask: { plan: ImportPlan } | null, plan: ImportPlan | null): boolean {
  return !!ask && !!plan && (ask.plan === plan || planSignature(ask.plan) === planSignature(plan))
}

// The plan really other (the data changed, another file, the file closed): its question goes – „Importuj” asks again.
useImport.subscribe((s, prev) => {
  if (s.reimportAsk && s.plan !== prev.plan && !reimportAskFits(s.reimportAsk, s.plan)) useImport.setState({ reimportAsk: null })
})

/**
 * The import of the open file. `anyway` – the answer „Importuj mimo to” to the question of rows already in the budget
 * under other keys (`reimportAsk`, I1-3). `quiet` – no „Zaimportowano: …” of its own: the caller says what was done (the
 * phone's „Dodano …” – Z4, T802). Returns what was done once the operations are in – `partial` what the folder refused
 * after them (said; T812: the phone keeps its note and „Cofnij” then); null – nothing imported (refused, said in a toast;
 * the question asked).
 */
export async function runImport(opts: { anyway?: boolean; quiet?: boolean } = {}): Promise<ImportDone | null> {
  const st = useImport.getState()
  if (!st.file || st.busy) return null
  // Another file being read (AP-35): its plan would take the session's place under the import.
  if (st.loading) {
    toast(`Trwa wczytywanie pliku „${st.loading.name}” – poczekaj, aż się skończy.`, 'info', 5000)
    return null
  }
  // The file is this folder's (I2-1, T635): never imported while another folder opens, and no other folder opens until
  // the import ends.
  const endHold = holdFolder(IMPORT_BUSY)
  if (!endHold) {
    toast(SWITCHING_MESSAGE, 'error', 5000)
    return null
  }
  const dir = useData.getState().status?.dataDir ?? null
  // After each wait (T636): still the folder the import began in, and no other one opening – else nothing more is
  // written; what of it already is, said.
  let writing = false
  const stay = (): void => {
    const now = useData.getState()
    if (now.switching || (now.status?.dataDir ?? null) !== dir) throw new Error(writing ? FOLDER_LEFT_WRITING : FOLDER_LEFT)
  }
  useImport.setState({ busy: true, reimportAsk: null })
  try {
    const status = useData.getState().status
    if (status?.readOnly) throw new Error(readOnlyRefusal(status))
    // A shared purchase's percents not summing to 100 % (D83): said before anything is written.
    const choices = [...Object.values(st.choices.themes), ...Object.values(st.choices.groups), ...Object.values(st.choices.rows)]
    if (choices.some((c) => c.kind === 'expense' && c.share && !shareComplete(c.share, null))) throw new Error('Wspólny zakup: procenty osób muszą dać razem 100 % – popraw podział i importuj jeszcze raz.')
    await saveFirst('import')
    stay()
    // The plan once more against what there is now – the operations deleted meanwhile too (B38) – with the decisions
    // carried over; another one than shown is shown first and imported on the next click.
    // The answers to the fees' questions too: one of a question gone is no longer there (`replanImport`).
    const signature = () => `${planSignature(useImport.getState().plan)}#${Object.keys(useImport.getState().choices.fees ?? {}).join()}`
    const shown = signature()
    const deleted = await deletedBankRows()
    stay()
    useImport.setState(deleted)
    replanImport()
    openDetailsIfNeeded()
    // The deleted ones unknown (review I2-3, T674): never imported as if none were deleted – nothing written, what to do said.
    if (deleted.deletedUnread) throw new Error(deletedUnreadRefusal(deleted.deletedUnread))
    const cur = useImport.getState()
    const plan = cur.plan
    const s = useData.getState()
    if (!plan || !s.fi) throw new Error('Brak danych do importu.')
    if (signature() !== shown) throw new Error(st.deletedUnread ? deletedReadNow() : changedMeanwhile())
    // More than half of the file's rows already in the budget under other keys (I1-3, D112 Q6, T666): a question before
    // anything is written – the backup, the records, the batch.
    const doubt = opts.anyway ? null : reimportSuspicion(plan, listOf(s.records.transactions), cur.choices)
    if (doubt) {
      useImport.setState({ reimportAsk: { doubt, plan } })
      return null
    }
    const now = new Date().toISOString()
    const acc = st.accountId
    const rulesBefore = s.fi.settings.import.rules
    // What each member owes with the file's purchases (AF-27): a group's „w tym za” never beyond it – as the preview showed;
    // a loan's part never beyond its debt (D100).
    const fleet = fleetNow()
    const owed = sharesView(plan, cur.choices, fleet?.household ?? null, s.fi.settings.household.members, fleet?.loans)?.owed
    const result = withRepayments(buildImport(plan, cur.choices, { now, makeId: newId, rules: rulesBefore, accounts: s.fi.settings.accounts.map((a) => a.id), owed, fees: feeLinksOf(plan, cur.choices) }))
    // The fees said to be the file's payments (A4, D167): the payee of each – and the pairs said „Nie” to.
    const asks = payeeAsksOf(plan)
    const learnedPayees = payeesLearned(asks, cur.choices, result.create)
    const refusals = asks.flatMap((a) => (cur.choices.fees?.[a.id] === false ? [a.id] : []))
    const txBefore = useData.getState().records.transactions
    // Nothing new (N13): no backup, no records – only the time of the import and what the file covers; the other
    // format's keys remembered only (AF-63) are nothing new either – written, but no backup and no import to take back.
    const changes = result.create.length + result.remove.length > 0 || result.update.some((t) => !keysOnly(txBefore[t.id]?.record, t)) || result.rules !== rulesBefore
    // The phone makes no backup (D118 (7), T801): the computers do – `importBackup` is theirs; its batch („Cofnij”) is kept all the same.
    const backup = changes && !importOnPhone() ? await api.importBackup() : ''
    stay()
    // The folder read only since (gone, no right to write – T636): nothing written, the file stays open.
    const statusNow = useData.getState().status
    if (statusNow?.readOnly) throw new Error(readOnlyRefusal(statusNow))
    // What the import changes, as it was (F4: its batch – „Cofnij import”).
    const updated = result.update.flatMap((t) => (txBefore[t.id] ? [{ before: txBefore[t.id]!.record, after: t as Transaction }] : []))
    const membersBefore = s.fi.settings.household.members
    const imp = s.fi.settings.import
    const number = accountNumberOf(st.file.account)
    const before: ImportBatchSettings = { lastImport: imp.lastImport[acc] ?? null, coveredTo: imp.coveredTo[acc] ?? null, accountNumber: imp.accountNumbers[acc] ?? null, inflows: {} }
    // Both refused or both taken (T636): the folder checked just above, nothing changes it in between – no write yet.
    if (!addRecords('transactions', result.create) || !replaceRecords('transactions', result.update as Transaction[])) throw new Error('Import przerwany: folder nie przyjął zmian – nic nie zaimportowano.')
    writing = true
    // What the folder did not take from here on (T636): said instead of „Zaimportowano”.
    const refused: string[] = []
    // One call for all (W1); a file the disk refused stays – said after the rest is done. Deleted as the import's own
    // (T331): its versions in the history are no deletion of the user's, whether its batch is kept or not.
    const removal = result.remove.length ? await deleteRecords('transactions', result.remove, { reason: 'import' }) : null
    stay()
    const removed = (removal?.deleted ?? []).flatMap((id) => (txBefore[id] ? [txBefore[id]!.record] : []))
    const client = st.file.client
    const ownName = client && !imp.ownNames.some((n) => n.toLowerCase() === client.toLowerCase()) ? client : null
    const learned = result.rules.length - rulesBefore.length
    // What the file covers (B18): its period, else its latest row – never less than an earlier file did.
    // A screenshot shows a few operations, not a period (D118, T798): it covers no days and is no import of the account – the
    // reminder to import the bank's file goes on.
    const shot = st.file.format === 'zrzut'
    const covered = shot ? null : (plan.period?.to ?? plan.rows.reduce<string | null>((m, p) => (m == null || p.row.date > m ? p.row.date : m), null))
    // A hand-typed operation the user kept apart from its row (N88): the pair is no duplicate for the panel either.
    const createdKey = new Map(result.create.map((t) => [t.bank?.key ?? '', t.id]))
    const apart = plan.rows.flatMap((p) => (p.status === 'merge' && cur.choices.noMerge[p.key] === true && createdKey.has(p.key) ? [duplicateKey([p.tx.id, createdKey.get(p.key)!])] : []))
    // A row of an operation deleted in the other format brought back on purpose („importuj mimo to”, AF-1): never
    // reported as one that came back after its deletion.
    const restored = plan.rows.flatMap((p) => (p.status === 'deleted' && p.other && cur.choices.restoreDeleted[p.key] && createdKey.has(p.key) ? [returnedKey(createdKey.get(p.key)!)] : []))
    // A payee known since (a change from elsewhere) stays; only what is written goes to the batch.
    const feePayees = learnedPayees.flatMap((a) => {
      const was = useData.getState().records.containers[a.containerId]?.record.counterparty
      if (was == null || was.trim()) return []
      if (updateRecord('containers', a.containerId, (c) => ({ ...c, counterparty: a.payee }))) return [{ id: a.containerId, before: was, after: a.payee }]
      refused.push('odbiorcy stałej opłaty')
      return []
    })
    // The folder's imports until this one (T332): the check holds with it only when they are as checked.
    const imports = importsMark(useData.getState().fi)
    const settingsTaken = updateSettings((f) => ({
      ...f,
      settings: {
        ...f.settings,
        import: {
          ...f.settings.import,
          rules: result.rules,
          ownNames: ownName && !f.settings.import.ownNames.includes(ownName) ? [...f.settings.import.ownNames, ownName] : f.settings.import.ownNames,
          lastImport: shot ? f.settings.import.lastImport : { ...f.settings.import.lastImport, [acc]: now },
          coveredTo: covered && covered > (f.settings.import.coveredTo[acc] ?? '') ? { ...f.settings.import.coveredTo, [acc]: covered } : f.settings.import.coveredTo,
          // The account's number (F4): a file of another account is said before its import.
          accountNumbers: number ? pruneStaleAccountNumbers(f.settings.import.accountNumbers, listOf(useData.getState().records.transactions), acc, number) : f.settings.import.accountNumbers,
          // The imports' times (the mission „Łączność z bazą”, E7): the last 100. A screenshot is no import of the bank's file
          // (T813) – no entry (its „Cofnij” and the „Cofnij” of that put none back – `settingsRedone`).
          log: shot
            ? f.settings.import.log
            : Object.fromEntries(
                Object.entries({ ...f.settings.import.log, [now]: acc })
                  .sort(([a], [b]) => a.localeCompare(b))
                  .slice(-100)
              ),
          notDuplicates: apart.length + restored.length + refusals.length ? { ...f.settings.import.notDuplicates, ...Object.fromEntries([...apart, ...restored, ...refusals].map((k) => [k, now])) } : f.settings.import.notDuplicates
        }
      }
    }))
    if (!settingsTaken) refused.push('reguł i ustawień importu')
    // Run with the deleted ones just read: nothing came back with it – no reading of the history at the next opening (T332).
    checkedWithImport(imports)
    // A household member's money the user decided here (zaliczka / przychód): asked once, remembered for them (D80 b) –
    // one answer per operation (N84).
    rememberInflows(inflowVotes(groupsOf(plan, cur.choices.restoreDeleted), cur.choices))
    // What the import set, read at once (a change from elsewhere during the saves below is not the import's – F4).
    const fiAfter = useData.getState().fi!
    const importAfter = fiAfter.settings.import
    const membersAfter = fiAfter.settings.household.members
    const note = await unsavedNote()
    stay()
    // The bank's balances (F5): the budget the same at the end of the file = the balance confirmed by itself.
    const createdByKey = new Map(result.create.map((t) => [t.bank?.key ?? '', t.id]))
    const rowByKey = new Map(plan.rows.map((p) => [p.key, p]))
    const statement = statementOf(plan.rows, acc, (key) => {
      const p = rowByKey.get(key)
      if (!p) return null
      if (p.status === 'known' || p.status === 'settle' || p.status === 'elsewhere' || (p.status === 'merge' && joins(p, cur.choices))) return p.tx.id
      if (maybeJoins(p, cur.choices)) return p.join.tx.id
      return createdByKey.get(key) ?? null
    })
    const confirmation = statement ? confirmFromStatement(statement, plan.format) : null
    // Its batch even when the folder did not take the saves yet (they are retried): the stack of imports stays whole.
    const batchId =
      changes || confirmation
        ? writeBatch({ at: now, accountId: acc, fileName: st.fileName ?? '', period: plan.period, counts: result.counts, created: result.create, updated, removed, rulesBefore, rulesAfter: result.rules, before, membersBefore, importAfter, membersAfter, ownName, confirmations: confirmation ? [confirmation.id] : [], feePayees, feeRefusals: refusals })
        : null
    if ((changes || confirmation) && !batchId) refused.push('paczki „Cofnij import”')
    if (batchId) await flushSaves()
    stay()
    // The import is done in memory (its records, rules and batch): the folder taking the saves later is said, the file
    // closed with its result all the same (B95 – never a second import of the same rows with no decisions left).
    if (note) toast(`Import: ${note}.`, 'error', 10000)
    if (removal?.error) toast(`Nie udało się usunąć części operacji (nierozliczonych, których bank już nie pokazuje, albo kopii z innego konta): ${removal.error}`, 'error', 10000)
    const done: ImportDone = {
      counts: result.counts,
      backup,
      accountId: acc,
      rules: learned,
      batchId,
      created: result.create.map((t) => t.id),
      joined: updated.flatMap((u) => (!u.before.bank && u.after.bank ? [u.after.id] : [])),
      statement,
      confirmed: confirmation?.date ?? null,
      ...(refused.length ? { partial: refused.join(' ani ') } : {})
    }
    useImport.setState({
      done,
      file: null,
      plan: null,
      choices: emptyChoices(),
      query: '',
      selected: noSelection(),
      accepted: { themes: {}, groups: {} },
      lastDecided: null,
      noProposal: {}
    })
    // „Zaimportowano” only with all of it in memory (T636): a part the folder refused meanwhile (gone, read only) is said.
    if (refused.length) toast(`Import niepełny: folder przestał przyjmować zmiany w trakcie – operacje z pliku są zaimportowane, ale nie zapisano ${refused.join(' ani ')}.`, 'error', 10000)
    else if (!opts.quiet)
      toast(
        `Zaimportowano: ${countLabel(result.counts.created, 'nowa operacja', 'nowe operacje', 'nowych operacji')}; połączone z wpisami: ${result.counts.merged}, rozliczone: ${result.counts.settled}${result.counts.sides ? `, drugie strony przelewów: ${result.counts.sides}` : ''}.`,
        'success',
        6000
      )
    return done
  } catch (e) {
    toast(errorMessage(e), 'error', 8000)
    return null
  } finally {
    endHold()
    useImport.setState({ busy: false })
    // Another folder opened meanwhile (T235, B101 – T636): the file was the old folder's – its session goes as at any
    // change of the folder; else the file still open (the import stopped) is planned against what was written meanwhile.
    const dirNow = useData.getState().status?.dataDir ?? null
    if (dir && dirNow && dirNow !== dir) leaveFolderSession()
    else replanIfChanged(planInputsNow())
  }
}

/**
 * Another folder opened (B101): the open file's plan, decisions and deleted rows were the old folder's – the session goes
 * (an import being written stops at its next check and closes it then – T636).
 */
useData.subscribe((s, prev) => {
  if (!prev.status || !s.status || s.status.dataDir === prev.status.dataDir || useImport.getState().busy) return
  leaveFolderSession()
})

/** The open file's session of a folder no longer open (B101, T235): gone, a file being read for it too. */
function leaveFolderSession(): void {
  // A file being read for the old folder (AP-35): given up.
  loadSeq++
  cancelAnalysis()
  useImport.setState({
    fileName: null,
    file: null,
    bytes: null,
    mapping: null,
    mappingAccountId: null,
    via: null,
    loading: null,
    csvSetup: null,
    error: null,
    errorName: null,
    accountId: '',
    deletedKeys: new Set(),
    deletedRows: [],
    deletedUnread: null,
    plan: null,
    choices: emptyChoices(),
    query: '',
    selected: noSelection(),
    planInputs: null,
    accepted: { themes: {}, groups: {} },
    lastDecided: null,
    noProposal: {},
    done: null,
    reimportAsk: null
  })
}
