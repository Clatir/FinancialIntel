/**
 * Import from a screenshot on the computer (D118, 1.26.0, T797–T799): the session of „Sprawdź odczytane operacje”, apart
 * from the import's own (`useImport`) – the image recognized (Tesseract, loaded only now – never with the window's first
 * code), its rows to check and correct, the account they go to; then `screenToImport` hands the rows taken to the import
 * as a file of the format `zrzut` (`loadScreenFile`), and the ordinary session – the preview, „Importuj”, „Cofnij import” –
 * goes on from there. Nothing here touches the DOM beyond the image's address: the phone's list (Z4) reuses it.
 */
import { create } from 'zustand'
import { warsawNow } from '@shared/calc/dates'
import { MBANK_ACCOUNT_ID } from '@shared/schema'
import { readScreen } from '@shared/import/screen/layout'
import { screenFile } from '@shared/import/screen/file'
import type { ScreenRead, ScreenRow, ScreenSource } from '@shared/import/screen/types'
import { errorMessage } from '../../lib/api'
import { useData } from '../../store/data'
import { toast } from '../../store/ui'
import { IMPORT_BUSY, loadScreenFile, useImport } from './state'

/** A row of the review list: what was read, whether it is taken into the import, and its own id (the list's key). */
export type ReviewRow = ScreenRow & { take: boolean; id: string }

export type ScreenSession =
  | { phase: 'idle' }
  /** The recognition running: `progress` 0–1. */
  | { phase: 'reading'; name: string; progress: number }
  | { phase: 'review'; name: string; source: ScreenSource; rows: ReviewRow[]; accountId: string; imageUrl: string }
  | { phase: 'error'; name: string; message: string }

export const useScreen = create<{ session: ScreenSession }>(() => ({ session: { phase: 'idle' } }))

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

/** A row is taken by default when it is not crossed out and has a date and an amount. */
const takenByDefault = (r: ScreenRow): boolean => !r.cancelled && !!r.date && r.amount != null

function release(session: ScreenSession): void {
  if (session.phase === 'review') URL.revokeObjectURL(session.imageUrl)
}

/** The review closed or replaced: its image's address freed, nothing kept. */
export function discardScreen(): void {
  seq++
  release(sessionNow())
  setSession({ phase: 'idle' })
}

/** The rows read of an image, as the review list (the session's start). */
function startReview(name: string, blob: Blob, read: ScreenRead): void {
  const rows: ReviewRow[] = read.rows.map((r) => ({ ...r, take: takenByDefault(r), id: `screen-row-${++rowSeq}` }))
  release(sessionNow())
  setSession({ phase: 'review', name, source: read.source, rows, accountId: defaultScreenAccount(read.source, useImport.getState().accountId), imageUrl: URL.createObjectURL(blob) })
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
  setSession({ phase: 'reading', name, progress: 0 })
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

/** Is the file an image the recognition reads (PNG, JPEG, WebP)? By its type, else by its first bytes (a dropped file may have none). */
export async function isImageFile(f: Blob): Promise<boolean> {
  if (f.type.startsWith('image/')) return true
  const b = new Uint8Array(await f.slice(0, 12).arrayBuffer())
  const at = (i: number, text: string) => [...text].every((c, k) => b[i + k] === c.charCodeAt(0))
  return (b[0] === 0x89 && at(1, 'PNG')) || (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) || (at(0, 'RIFF') && at(8, 'WEBP'))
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
  const opened = await loadScreenFile(cur.name, screenFile(taken), cur.accountId)
  const now = sessionNow()
  if (opened && now.phase === 'review' && now.imageUrl === cur.imageUrl) discardScreen()
  return opened
}

// Another folder: the accounts of the list are the old folder's – the review (and an image being read) goes.
useData.subscribe((s, prev) => {
  if (s.status?.dataDir !== prev.status?.dataDir && sessionNow().phase !== 'idle') discardScreen()
})
