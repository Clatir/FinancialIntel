/**
 * Import from a screenshot on the computer (D118, 1.26.0, T797–T799): the session of „Sprawdź odczytane operacje”, apart
 * from the import's own (`useImport`) – the image recognized (Tesseract, loaded only now – never with the window's first
 * code), its rows to check and correct, the account they go to; then `screenToImport` hands the rows taken to the import
 * as a file of the format `zrzut` (`loadScreenFile`), and the ordinary session – the preview, „Importuj”, „Cofnij import” –
 * goes on from there. Nothing here touches the DOM beyond the image's address: the phone's list (Z4) reuses it.
 *
 * The iPhone (D118 (7), Z4 – T800–T809): the same list, then „Dodaj N operacji” in place of the import's screen – the rows
 * taken planned against the budget as soon as the list changes (`planScreen`: what is new, what is in the budget already –
 * `screenPreview`), then imported with the decisions a computer's „Importuj” takes when nothing was decided (`addScreen`).
 */
import { create } from 'zustand'
import { warsawNow } from '@shared/calc/dates'
import { MBANK_ACCOUNT_ID } from '@shared/schema'
import type { MbankFile } from '@shared/import/mbank'
import { createsRow, importGroups, joins, maybeJoins, type ImportChoices, type ImportPlan } from '@shared/import/reconcile'
import { isUncategorized } from '@shared/operationsView'
import { readScreen } from '@shared/import/screen/layout'
import { screenFile } from '@shared/import/screen/file'
import type { ScreenRead, ScreenRow, ScreenSource } from '@shared/import/screen/types'
import { errorMessage } from '../../lib/api'
import { countLabel } from '../../lib/format'
import { useData } from '../../store/data'
import { toast } from '../../store/ui'
import { undoImport } from './batches'
import { uncategorizedIn } from './counts'
import { discardImportSession, dropImportFile, IMPORT_BUSY, loadScreenFile, replaceRestoreDeleted, runImport, useImport } from './state'

/** A row of the review list: what was read, whether it is taken into the import, and its own id (the list's key). */
export type ReviewRow = ScreenRow & { take: boolean; id: string }

export type ScreenSession =
  | { phase: 'idle' }
  /** The recognition running: `progress` 0–1. */
  | { phase: 'reading'; name: string; progress: number }
  | { phase: 'review'; name: string; source: ScreenSource; rows: ReviewRow[]; accountId: string; imageUrl: string }
  | { phase: 'error'; name: string; message: string }

/** What the phone's „Dodaj” wrote last (Z4): said on its screen until closed or another image is read. */
export interface ScreenAdded {
  /** Its import's batch – „Cofnij” takes it back (`undoImport`); null – the folder refused it (`partial`). */
  batchId: string | null
  created: number
  accountId: string
  accountName: string
  /** The expenses of it without a category (Powiadomienia → „Bez kategorii”, Operacje). */
  uncategorized: number
  /** What the folder refused after the operations (T812, `ImportDone.partial`): the addition is not whole. */
  partial?: string
}

export const useScreen = create<{
  session: ScreenSession
  /**
   * The rows of the list the import's session holds the plan of (the phone, `planScreen`): the list's signature, the file
   * made of it and the list's row of each of its rows (`ids[line - 1]`); null – none (the summary before „Dodaj” waits for it).
   */
  planned: { sig: string; file: MbankFile; ids: string[] } | null
  /**
   * The phone's „To inna operacja – dodaj” (T810, T819): the list's rows (ids) said to be new though maybe in the budget –
   * kept by the row, never by a plan's key (a plan again – the list or the data changed – gives the rows other keys).
   */
  picks: Record<string, true>
  added: ScreenAdded | null
}>(() => ({ session: { phase: 'idle' }, planned: null, picks: {}, added: null }))

const sessionNow = (): ScreenSession => useScreen.getState().session
const setSession = (session: ScreenSession): void => useScreen.setState({ session })

/** The latest image wins over an earlier one still being read (and over a folder that changed meanwhile). */
let seq = 0
let rowSeq = 0

/** The service as the review's heading says it. */
export const SERVICE_TEXT: Record<ScreenSource, string> = { xtb: 'XTB', mbank: 'mBank', inny: 'Zrzut ekranu' }

const fold = (s: string): string => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

/**
 * The account a screenshot goes to by default (D118 (5)): XTB – the first account not archived with „xtb” in its name,
 * mBank – the account of the mBank import, any other service – the account chosen in the import; else the first one
 * not archived. The user changes it on the list.
 */
export function defaultScreenAccount(source: ScreenSource, chosen: string): string {
  const accounts = (useData.getState().fi?.settings.accounts ?? []).filter((a) => !a.archived)
  const ids = new Set(accounts.map((a) => a.id))
  if (source === 'xtb') {
    const xtb = accounts.find((a) => fold(a.name).includes('xtb'))
    if (xtb) return xtb.id
  }
  if (source === 'mbank' && ids.has(MBANK_ACCOUNT_ID)) return MBANK_ACCOUNT_ID
  if (chosen && ids.has(chosen)) return chosen
  return ids.has(MBANK_ACCOUNT_ID) ? MBANK_ACCOUNT_ID : (accounts[0]?.id ?? '')
}

/** A row is taken by default when it is not crossed out and has a date and an amount (0 zł is none – `screenProblems`, T814). */
export const takenByDefault = (r: ScreenRow): boolean => !r.cancelled && !!r.date && !!r.amount

function release(session: ScreenSession): void {
  if (session.phase === 'review') URL.revokeObjectURL(session.imageUrl)
}

/** The review closed or replaced: its image's address freed, nothing kept. */
export function discardScreen(): void {
  seq++
  release(sessionNow())
  useScreen.setState({ session: { phase: 'idle' }, planned: null, picks: {} })
}

/**
 * The phone's „Odrzuć”: the list given up and the import's session of its plan closed – nothing to bring back (T819: the
 * session was the list's plan, its choices the list's; the phone opens no other file).
 */
export function discardScreenImport(): void {
  discardScreen()
  discardImportSession()
}

/** The phone's note of what was added closed (its „×”). */
export const closeScreenAdded = (): void => useScreen.setState({ added: null })

/** The rows read of an image, as the review list (the session's start). */
function startReview(name: string, blob: Blob, read: ScreenRead): void {
  const rows: ReviewRow[] = read.rows.map((r) => ({ ...r, take: takenByDefault(r), id: `screen-row-${++rowSeq}` }))
  release(sessionNow())
  useScreen.setState({
    session: { phase: 'review', name, source: read.source, rows, accountId: defaultScreenAccount(read.source, useImport.getState().accountId), imageUrl: URL.createObjectURL(blob) },
    planned: null,
    picks: {}
  })
}

/**
 * Read an image: recognized (the bar shows how far), its rows read (`readScreen`, the dates without a year counted from
 * today – D118 (4)) and shown to be checked. Never while an import is written. A failure is said (`error`).
 */
export async function openScreenshot(name: string, blob: Blob): Promise<void> {
  if (useImport.getState().busy) {
    toast(IMPORT_BUSY, 'info', 4000)
    return
  }
  const mine = ++seq
  release(sessionNow())
  // Another image: the note of the one added before goes (its „Cofnij” stays in Ostatnie importy on a computer).
  useScreen.setState({ session: { phase: 'reading', name, progress: 0 }, planned: null, picks: {}, added: null })
  try {
    // Tesseract (WebAssembly, some MB of script) is loaded with the first image, not with the window.
    const { recognizeImage } = await import('../../lib/ocr/recognize')
    const found = await recognizeImage(blob, (progress) => {
      if (mine === seq) setSession({ phase: 'reading', name, progress })
    })
    if (mine !== seq) return
    startReview(name, blob, readScreen(found.lines, found.strokes, warsawNow().date))
  } catch (e) {
    if (mine === seq) setSession({ phase: 'error', name, message: errorMessage(e) })
  }
}

/** A file (chosen, dropped, pasted) read as a screenshot. */
export const openScreenFile = (f: File): Promise<void> => openScreenshot(f.name || 'Zrzut ekranu', f)

/**
 * Is the file an image the recognition reads (PNG, JPEG, WebP)? By its type, else by its first bytes (a dropped file may
 * have none). One that cannot be read (a folder dropped, a file gone – T815) is none: the bank's file's way says so (B94).
 */
export async function isImageFile(f: Blob): Promise<boolean> {
  if (f.type.startsWith('image/')) return true
  let b: Uint8Array
  try {
    b = new Uint8Array(await f.slice(0, 12).arrayBuffer())
  } catch {
    return false
  }
  const at = (i: number, text: string) => [...text].every((c, k) => b[i + k] === c.charCodeAt(0))
  return (b[0] === 0x89 && at(1, 'PNG')) || (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) || (at(0, 'RIFF') && at(8, 'WEBP'))
}

/** A file dropped on the import's panel: an image is a screenshot (D118) – recognized, its rows checked; any other is a bank's (B93, B94). */
export async function openDroppedFile(f: File): Promise<void> {
  if (await isImageFile(f)) await openScreenFile(f)
  else await dropImportFile(f)
}

/** The first image of a paste (a screenshot copied to the clipboard), or null. */
export function imageOfPaste(data: Pick<DataTransfer, 'files'> | null | undefined): File | null {
  for (const f of Array.from(data?.files ?? [])) if (f.type.startsWith('image/')) return f
  return null
}

/** Change a row (the user's edit): the field edited is no longer in doubt. */
export function editScreenRow(id: string, patch: Partial<Pick<ReviewRow, 'take' | 'date' | 'name' | 'amount'>>): void {
  const cur = sessionNow()
  if (cur.phase !== 'review') return
  setSession({
    ...cur,
    rows: cur.rows.map((r) => {
      if (r.id !== id) return r
      const doubt = ('date' in patch && r.doubt === 'date') || ('name' in patch && r.doubt === 'name') || ('amount' in patch && r.doubt === 'amount') ? null : r.doubt
      return { ...r, ...patch, doubt }
    })
  })
}

export function setScreenAccount(accountId: string): void {
  const cur = sessionNow()
  if (cur.phase === 'review') setSession({ ...cur, accountId })
}

/** The numbers of the heading: rows read, crossed out, taken. */
export const screenCounts = (rows: readonly ReviewRow[]): { all: number; cancelled: number; taken: number } => ({
  all: rows.length,
  cancelled: rows.filter((r) => r.cancelled).length,
  taken: rows.filter((r) => r.take).length
})

/** What a row taken lacks: its date, its name or its amount (≠ 0) – the import takes no row without them. */
export type ScreenField = 'date' | 'name' | 'amount'
export function screenProblems(rows: readonly ReviewRow[]): Array<{ id: string; field: ScreenField }> {
  const out: Array<{ id: string; field: ScreenField }> = []
  for (const r of rows) {
    if (!r.take) continue
    const field: ScreenField | null = !r.date ? 'date' : !r.name.trim() ? 'name' : !r.amount ? 'amount' : null
    if (field) out.push({ id: r.id, field })
  }
  return out
}

/**
 * The rows taken as the import's file, on the account chosen: the preview of the ordinary session opens and the review
 * closes. False when nothing is taken, a row taken lacks a field, an import is being written or the file did not open (its
 * error is the import's) – the review stays as it is.
 */
export async function screenToImport(): Promise<boolean> {
  const cur = sessionNow()
  if (cur.phase !== 'review') return false
  if (useImport.getState().busy) {
    toast(IMPORT_BUSY, 'info', 4000)
    return false
  }
  const taken = cur.rows.filter((r) => r.take)
  if (!taken.length || screenProblems(cur.rows).length) return false
  // The rows not taken too: their days are not whole in the file (T817).
  const opened = await loadScreenFile(cur.name, screenFile(cur.rows), cur.accountId)
  const now = sessionNow()
  if (opened && now.phase === 'review' && now.imageUrl === cur.imageUrl) discardScreen()
  return opened
}

// ------------------------------------------------------------------ the phone's „Dodaj N operacji” (D118 (7), Z4)

/** The rows of the list the import takes: ticked, with a date and an amount (`screenFile` numbers them so – `row.line`). */
const fileRows = (rows: readonly ReviewRow[]): ReviewRow[] => rows.filter((r) => r.take && !!r.date && !!r.amount)

/** The list as the import would read it now – its image, account, rows taken and the days of the others (T817); null – no list. */
export function screenSig(s: ScreenSession): string | null {
  if (s.phase !== 'review') return null
  const taken = s.rows.filter((r) => r.take).map((r) => `${r.id}|${r.date ?? ''}|${r.name.replace(/\s+/g, ' ').trim()}|${r.amount ?? ''}`)
  return [s.imageUrl, s.accountId, ...taken, `~${screenFile(s.rows).notTakenDays?.join(',') ?? ''}`].join('\n')
}

/**
 * Is the import's plan the one of the list as it is now (the summary before „Dodaj” is of these rows, on this account)?
 * Its re-plans against the data now (a sync, the import's own before it writes) keep it so.
 */
export function screenPlanned(): boolean {
  const { session, planned } = useScreen.getState()
  const imp = useImport.getState()
  const sig = screenSig(session)
  return !!sig && !!planned && planned.sig === sig && imp.file === planned.file && !!imp.plan
}

/**
 * The rows taken planned against the budget (the phone – before „Dodaj”): the import's session opened with them on the
 * account chosen, as `screenToImport` does, the list staying. False – nothing to plan (no row taken, a row taken lacking
 * a field: the list says it), an import being written, the file not opened (its error is the import's), or the list
 * changed meanwhile (the next plan is of it).
 */
export async function planScreen(): Promise<boolean> {
  const cur = sessionNow()
  if (cur.phase !== 'review') return false
  const sig = screenSig(cur)!
  const taken = cur.rows.filter((r) => r.take)
  if (!taken.length || screenProblems(cur.rows).length) {
    useScreen.setState({ planned: null })
    return false
  }
  if (useImport.getState().busy) return false
  const ids = fileRows(cur.rows).map((r) => r.id)
  // The import's session starts afresh with each plan of the list – its own, nothing of the user's to bring back (T819):
  // the rows said to be new („To inna operacja – dodaj”) are the list's (`picks`), laid over each plan.
  if (!(await loadScreenFile(cur.name, screenFile(cur.rows), cur.accountId, { quiet: true }))) return false
  // The session's file now is this load's (the latest load wins – `openFile`), as the Worker sent it back: its own copy,
  // never the object given.
  const file = useImport.getState().file
  if (screenSig(sessionNow()) !== sig || !file) return false
  useScreen.setState({ planned: { sig, file, ids } })
  syncPicks()
  return true
}

/**
 * The phone's „To inna operacja – dodaj” at a row of the list (T810, T819): kept by the row, laid over the plan of the
 * list now and over every plan after it.
 */
export function setScreenMaybe(id: string, on: boolean): void {
  const picks = { ...useScreen.getState().picks }
  if (on) picks[id] = true
  else delete picks[id]
  useScreen.setState({ picks })
  syncPicks()
}

/**
 * The rows said to be new laid over the import's plan of the list (the phone): its rows maybe in the budget of a row
 * picked are taken (`restoreDeleted` – the phone offers nothing else of it), the others not. Only the session holding the
 * list's plan (`planned`); nothing when it is as it should be.
 */
function syncPicks(): void {
  const { session, planned, picks } = useScreen.getState()
  const imp = useImport.getState()
  if (session.phase !== 'review' || !planned || imp.file !== planned.file || !imp.plan) return
  const want: Record<string, boolean> = {}
  for (const p of imp.plan.rows) if (p.status === 'maybe' && picks[planned.ids[p.row.line - 1] ?? '']) want[p.key] = true
  const now = imp.choices.restoreDeleted
  const same = Object.keys(want).length === Object.keys(now).length && Object.keys(want).every((k) => now[k] === true)
  if (!same) replaceRestoreDeleted(want)
}

// The list's plan again against the data now (a sync, the import's own before it writes – keys of the rows maybe in the
// budget may move on): the picks laid over it at once.
useImport.subscribe((s, prev) => {
  if (s.plan !== prev.plan) syncPicks()
})

/**
 * What becomes of a row taken: a new operation, one in the budget already, its typed entry's, apart from a similar one,
 * left out (deleted before); maybe in the budget (T810) – left out, or added as new when the user says so, or joined to
 * the typed entry it surely is then (T818).
 */
export type ScreenFate = 'new' | 'known' | 'merged' | 'apart' | 'deleted' | 'maybe' | 'maybeAdded' | 'maybeMerged'

export interface ScreenPreview {
  /** New operations („Dodaj N”) – a row kept apart from a similar entry too. */
  created: number
  /** In the budget already (imported before – from this screen, a bank's file, another account). */
  known: number
  /** An entry typed by hand the row joins (it takes the row's data, keeps its category) – a row maybe in the budget ticked too (T818). */
  merged: number
  /** Maybe in the budget already (T810), left out: the user ticks the new ones. */
  maybe: number
  /** Rows ticked „To inna operacja” that fill a hand-typed entry in – „Dodaj” writes them too (R3). */
  joined: number
  /** Of the new ones, expenses without a category. */
  uncategorized: number
  /** By the review's row id; a row not taken – none. */
  fate: Record<string, ScreenFate>
  /** The plan's key of a row maybe in the budget, by the review's row id („To inna operacja – dodaj” – `setRestoreDeleted`). */
  maybeKey: Record<string, string>
}

/**
 * The summary before „Dodaj” (the phone): what the import of `plan` does with each row taken, with the decisions as they
 * are (`choices` – none on the phone: the proposals). Pure: the import's session gives the plan.
 */
export function screenPreview(session: ScreenSession, plan: ImportPlan | null, choices: ImportChoices): ScreenPreview | null {
  if (session.phase !== 'review' || !plan) return null
  const ids = fileRows(session.rows).map((r) => r.id)
  const fate: Record<string, ScreenFate> = {}
  const maybeKey: Record<string, string> = {}
  for (const p of plan.rows) {
    const id = ids[p.row.line - 1]
    if (!id) continue
    if (p.status === 'maybe') {
      maybeKey[id] = p.key
      fate[id] = maybeJoins(p, choices) ? 'maybeMerged' : createsRow(p, choices) ? 'maybeAdded' : 'maybe'
      continue
    }
    fate[id] = createsRow(p, choices) ? (p.status === 'merge' ? 'apart' : 'new') : p.status === 'merge' && joins(p, choices) ? 'merged' : p.status === 'deleted' ? 'deleted' : 'known'
  }
  const n = (f: ScreenFate) => Object.values(fate).filter((x) => x === f).length
  return {
    created: n('new') + n('apart') + n('maybeAdded'),
    known: n('known'),
    merged: n('merged') + n('maybeMerged'),
    /** Rows ticked „To inna operacja” that fill a hand-typed entry in (R3: „Dodaj” writes them too). */
    joined: n('maybeMerged'),
    maybe: n('maybe'),
    uncategorized: uncategorizedIn(plan, choices, importGroups(plan, choices.restoreDeleted)),
    fate,
    maybeKey
  }
}

/**
 * „Dodaj N operacji” (the phone, D118 (7)): the rows of the summary shown imported – the proposals taken (the user's rules,
 * the app's recognition), a row without one an expense without a category, no rule learned, no backup before it (the
 * computers make them – `importOnPhone`), its batch kept for „Cofnij”. Only with something new (nothing new – nothing
 * written, not even the import's time) and the summary of the list as it is. „Dodano …” with „Cofnij” said; the list
 * closed. Null – nothing written: refused (said by the import), asked first (`reimportAsk` – `anyway` its „Dodaj mimo
 * to”), or nothing to write.
 */
export async function addScreen(opts: { anyway?: boolean } = {}): Promise<ScreenAdded | null> {
  const cur = sessionNow()
  if (cur.phase !== 'review' || !screenPlanned()) return null
  const imp = useImport.getState()
  if (imp.busy) {
    toast(IMPORT_BUSY, 'info', 4000)
    return null
  }
  const view = screenPreview(cur, imp.plan, imp.choices)
  if (!view || view.created + view.joined === 0) return null
  const done = await runImport({ anyway: opts.anyway, quiet: true })
  // Written also when the folder refused a part after the operations (T812): what is in is said, with „Cofnij” while its
  // batch is there; the import's own toast says what was not saved.
  if (!done || (!done.batchId && !done.partial)) return null
  const batchId = done.batchId
  const s = useData.getState()
  // Of the operations it made and the typed entries it joined (T995) – its batch may be the part the folder refused (review R2 8).
  const uncategorized = [...done.created, ...done.joined].filter((id) => {
    const t = s.records.transactions[id]?.record
    return !!t && isUncategorized(t)
  }).length
  const accountName = s.fi?.settings.accounts.find((a) => a.id === done.accountId)?.name ?? ''
  const added: ScreenAdded = { batchId, created: done.counts.created, accountId: done.accountId, accountName, uncategorized, ...(done.partial ? { partial: done.partial } : {}) }
  const now = sessionNow()
  if (now.phase === 'review' && now.imageUrl === cur.imageUrl) discardScreen()
  useScreen.setState({ added })
  const text = `Dodano ${countLabel(added.created, 'operację', 'operacje', 'operacji')}${accountName ? ` z konta ${accountName}` : ''}.`
  if (batchId) toast(text, done.partial ? 'info' : 'success', 10000, { label: 'Cofnij', run: () => void undoImport(batchId) })
  return added
}

// Another folder: the accounts of the list are the old folder's – the review (and an image being read) goes; so does the
// note of what was added there.
useData.subscribe((s, prev) => {
  if (s.status?.dataDir === prev.status?.dataDir) return
  if (sessionNow().phase !== 'idle') discardScreen()
  if (useScreen.getState().added) closeScreenAdded()
})
