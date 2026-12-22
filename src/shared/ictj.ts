/**
 * What FI reads from the ICT Trade Journal's data folder (D60, D72): the payouts (withdrawals with their pool, returns to
 * the trading capital) and the goals of the forecast scenarios – nothing else, and never writing there. The schemas
 * know only the fields FI uses, so a newer ICTTJ keeps being read (a warning, not an error – T14).
 */
import { z } from 'zod'
import { addMonths } from './calc/dates'
import { ICTJ_POOLS, type IctjPool } from './schema/records'
import { stripBom } from './json'

/** The ICTTJ format this FI knows (ICTTJ 1.20.0, `SCHEMA_VERSION` 1). */
export const ICTJ_KNOWN_SCHEMA = 1

/** A payout of ICTTJ as FI uses it: amounts in grosze; expenses are left out (FI is the place of expenses). */
export interface IctjEntry {
  id: string
  /** 'withdrawal' = money from the trading account to the bank, 'return' = from the bank back to the trading capital. */
  kind: 'withdrawal' | 'return'
  /** Warsaw date. */
  date: string
  amount: number
  pool: IctjPool
  note: string
  updatedAt: string | null
}

/** A goal of a forecast scenario: its amount in the scenario's currency (× 100), its month from the scenario's start. */
export interface IctjGoal {
  id: string
  name: string
  /** RRRR-MM; null = the goal has no month yet. */
  month: string | null
  /** null = the goal takes everything set aside in its month (no price). */
  amount: number | null
  enabled: boolean
}

export interface IctjForecast {
  id: string
  name: string
  currency: string
  goals: IctjGoal[]
  updatedAt: string | null
}

/** 'off' = no folder chosen on this computer; 'missing' = the folder is gone (OneDrive not started, a drive away). */
export type IctjStatus = 'off' | 'ok' | 'missing' | 'not-ictj' | 'error'

/** The ICTTJ folder as read by the main process (sent to the windows on every change). */
export interface IctjSnapshot {
  dir: string | null
  status: IctjStatus
  message: string | null
  entries: IctjEntry[]
  forecasts: IctjForecast[]
  /** Read with a reservation: a newer format, files that could not be read. */
  warnings: string[]
  /** Payout files not read (ids from their names – a file still syncing, a broken one): none of them is deleted (B21). */
  unread?: string[]
  /** Every folder of the payouts listed (else no entry can be told deleted – B21). Absent = yes. */
  complete?: boolean
  readAt: string | null
}

export const EMPTY_ICTJ: IctjSnapshot = { dir: null, status: 'off', message: null, entries: [], forecasts: [], warnings: [], readAt: null }

/**
 * The chosen scenario not among the ones read (AP-28, US.13): missing in ICTTJ only when ICTTJ was read – with ICTTJ off
 * on this computer or out of reach the scenario is still the budget's (fi.json), just not read here.
 */
export function missingForecastText(status: IctjStatus): string {
  if (status === 'ok') return '(scenariusza nie ma w ICTTJ)'
  if (status === 'off') return '(wybrany scenariusz – ICTTJ nie jest czytany na tym komputerze)'
  return '(wybrany scenariusz – ICTTJ teraz niedostępny)'
}

const ULID = /^[0-9A-HJKMNP-TV-Z]{26}$/

/** Canonical files of ICTTJ (`src/shared/paths.ts` there): copies of sync tools do not match and stay ICTTJ's business. */
export const ICTJ_PAYOUT_FILE = /^(\d{4}-\d{2}-\d{2})_([0-9A-HJKMNP-TV-Z]{26})\.json$/
export const ICTJ_FORECAST_FILE = /^([0-9A-HJKMNP-TV-Z]{26})\.json$/

const version = z.number().int().nonnegative().catch(0).default(0)
const optText = z.string().catch('').default('')
const optStamp = z.string().max(40).nullable().catch(null).default(null)

const payoutSchema = z.looseObject({
  schemaVersion: version,
  id: z.string().regex(ULID),
  kind: z.string().max(40),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  amount: z.number().positive().max(1e12),
  pool: z.string().max(40),
  note: optText,
  updatedAt: optStamp
})

export interface ParsedPayout {
  /** null = not a payout FI uses (an expense) or unreadable. */
  entry: IctjEntry | null
  schemaVersion: number
  /** What FI could not take as it is (a newer kind or pool, a broken file). */
  problem: string | null
}

/** One file of `payouts/`: a withdrawal or a return in grosze; an expense is skipped quietly. */
export function parseIctjPayout(raw: unknown): ParsedPayout {
  const r = payoutSchema.safeParse(raw)
  if (!r.success) return { entry: null, schemaVersion: 0, problem: 'nieczytelny wpis' }
  const p = r.data
  if (p.kind === 'expense') return { entry: null, schemaVersion: p.schemaVersion, problem: null }
  if (p.kind !== 'withdrawal' && p.kind !== 'return') return { entry: null, schemaVersion: p.schemaVersion, problem: `nieznany rodzaj wpisu „${p.kind}”` }
  const known = (ICTJ_POOLS as readonly string[]).includes(p.pool)
  return {
    entry: { id: p.id, kind: p.kind, date: p.date, amount: Math.round(p.amount * 100), pool: known ? (p.pool as IctjPool) : 'current', note: p.note, updatedAt: p.updatedAt },
    schemaVersion: p.schemaVersion,
    // A pool of a newer ICTTJ: docks the usual way (shields first).
    problem: known ? null : `nieznana pula „${p.pool}” – dzieli się zwykłą kolejnością`
  }
}

const goalSchema = z.looseObject({
  id: z.string().regex(ULID),
  name: optText,
  month: z.number().int().min(1).max(1200).nullable().catch(null).default(null),
  amount: z.number().positive().max(1e12).nullable().catch(null).default(null),
  enabled: z.boolean().catch(true).default(true)
})

const forecastSchema = z.looseObject({
  schemaVersion: version,
  id: z.string().regex(ULID),
  name: z.string().max(200).catch('Scenariusz').default('Scenariusz'),
  currency: z.string().regex(/^[A-Z]{3}$/).catch('PLN').default('PLN'),
  firstMonth: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),
  goals: z.array(goalSchema.nullable().catch(null)).catch([]).default([]),
  updatedAt: optStamp
})

/** One scenario of `forecasts/`: its goals with their months (null when the scenario cannot be read). */
export function parseIctjForecast(raw: unknown): { forecast: IctjForecast | null; schemaVersion: number } {
  const r = forecastSchema.safeParse(raw)
  if (!r.success) return { forecast: null, schemaVersion: 0 }
  const f = r.data
  const goals = f.goals
    .filter((g): g is NonNullable<typeof g> => g != null)
    .map((g) => ({
      id: g.id,
      name: g.name.trim() || 'Cel',
      month: g.month == null ? null : addMonths(f.firstMonth, g.month - 1),
      amount: g.amount == null ? null : Math.round(g.amount * 100),
      enabled: g.enabled
    }))
  return { forecast: { id: f.id, name: f.name, currency: f.currency, goals, updatedAt: f.updatedAt }, schemaVersion: f.schemaVersion }
}

/** What one scenario's file held (`parseIctjForecast`). */
export type ParsedForecast = ReturnType<typeof parseIctjForecast>

/** A payout or a scenario is a few kilobytes; anything far bigger is not one (the computer's and the phone's reading). */
export const ICTJ_MAX_FILE_BYTES = 2 * 1024 * 1024

/** The file ICT Trade Journal's data folder is known by (its settings; FI's own are in `fi.json`). */
export const ICTJ_JOURNAL = 'journal.json'

/** ICTTJ's folders beside its journal: a folder holding one of them is ICTTJ's whatever its journal holds (T628). */
const ICTJ_DIRS: readonly string[] = ['trades', 'payouts', 'forecasts']

/**
 * A `journal.json` surely of another app (T628, the review of 1.24.0 – M-4): JSON that is not an object, or an object with fields
 * but neither `schemaVersion` nor `settings` (ICTTJ writes both – `{ schemaVersion: 1, settings: … }`; to ICTTJ a file without
 * `schemaVersion` is version 0, written by hand). Anything else may be ICTTJ's – the boundary first: the text not read (`null` –
 * too big, refused, locked), not JSON (a write cut off, a file still coming from the cloud), an empty object.
 */
export function foreignJournal(text: string | null): boolean {
  if (text == null) return false
  let raw: unknown
  try {
    // A byte-order mark (a file saved by Notepad) is no reason to take the file for ICTTJ's or not.
    raw = JSON.parse(stripBom(text))
  } catch {
    return false
  }
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) return true
  const keys = Object.keys(raw)
  return keys.length > 0 && !keys.includes('schemaVersion') && !keys.includes('settings')
}

/**
 * A folder holding a `journal.json` is ICT Trade Journal's data folder (T628) – one rule for the computer (`main/ictj/boundary.ts`)
 * and the phone (`mobile/ictj/boundary.ts`): FI never writes in it nor in a folder in it (CLAUDE.md). Not ICTTJ's only when its
 * journal is surely another app's (`foreignJournal`) and none of ICTTJ's folders is beside it. `text` – the journal's text (null –
 * not read); `names` – the folder's entries, asked only then (null – not listed: ICTTJ's).
 */
export async function isIctjFolder(text: () => Promise<string | null>, names: () => Promise<readonly string[] | null>): Promise<boolean> {
  if (!foreignJournal(await text())) return true
  const list = await names()
  return list == null || list.some((name) => ICTJ_DIRS.includes(name.toLowerCase()))
}

/**
 * The refusal of a folder that is ICT Trade Journal's or lies in one (T626–T628): the computer's words and the phone's alike. The
 * journal found is named – a file of another app taken for ICTTJ's is seen for what it is (M-4). `inside` – the journal is in a
 * folder above; `next` – what to do.
 */
export function ictjFolderText(journal: string, inside: boolean, next = 'Wybierz inny folder.'): string {
  return `${inside ? 'Ten folder leży w folderze danych ICT Trade Journal' : 'To folder danych ICT Trade Journal'} (${journal}) – Financial Intel nigdy w nim nie zapisuje. ${next}`
}

/** The warning of a read that failed after a good one (B73): the good one stays, with it. */
export const ICTJ_LAST_READ_FAILED = 'Ostatni odczyt folderu ICTTJ nieudany – FI pokazuje poprzedni:'

/**
 * How much newer a good read of the same content must be to go to the windows anyway (ICT-1): the docking's list tells a
 * docking of an entry deleted in ICTTJ only by the time of a read `ENTRY_GONE_GRACE_MS` after the window first saw the
 * docking (`DeliveriesInput.entriesReadAt` = the snapshot's `readAt`) – a window's read is never older than this and a read
 * interval, yet the screens do not count again at every read of an unchanged folder (the computer reads every 30 s).
 */
export const ICTJ_READ_SHOWN_MS = 2 * 60_000

/**
 * A snapshot of what a window has already (the same content) to go to it all the same (ICT-1): a good read of the same
 * folder at least `ICTJ_READ_SHOWN_MS` newer than the window's – the computer's source and the phone's host alike. A
 * snapshot kept after a failed read keeps its own time: never newer.
 */
export function ictjNewerRead(shown: Pick<IctjSnapshot, 'dir' | 'status' | 'readAt'>, next: Pick<IctjSnapshot, 'dir' | 'status' | 'readAt'>): boolean {
  if (next.status !== 'ok' || shown.status !== 'ok' || next.dir !== shown.dir || !next.readAt || !shown.readAt) return false
  return Date.parse(next.readAt) - Date.parse(shown.readAt) >= ICTJ_READ_SHOWN_MS
}

/** One file of `payouts/` as read: its path in the folder, the id of its name, what it held – null: not readable. */
export interface IctjPayoutRead {
  path: string
  id: string
  parsed: ParsedPayout | null
}

/** One file of `forecasts/` as read – null: not readable. */
export interface IctjForecastRead {
  path: string
  parsed: ParsedForecast | null
}

/**
 * One entry per id (B71): an entry moved by a change of its date sits in two files while OneDrive brings the change – the
 * newer one counts (`updatedAt`, none = oldest), then the one of the smaller path, as ICTTJ itself resolves it.
 */
function oneEntryPerId(found: ReadonlyArray<{ entry: IctjEntry; path: string }>): { entries: IctjEntry[]; twice: Array<{ left: string; kept: string }> } {
  const best = new Map<string, { entry: IctjEntry; path: string }>()
  // The files left out (the older of each pair) – the warning names them, with the one taken (DO sp. 7).
  const left: Array<{ id: string; path: string }> = []
  for (const x of found) {
    const cur = best.get(x.entry.id)
    if (!cur) {
      best.set(x.entry.id, x)
      continue
    }
    const a = x.entry.updatedAt ?? ''
    const b = cur.entry.updatedAt ?? ''
    if (a > b || (a === b && x.path < cur.path)) {
      best.set(x.entry.id, x)
      left.push({ id: x.entry.id, path: cur.path })
    } else left.push({ id: x.entry.id, path: x.path })
  }
  return { entries: [...best.values()].map((x) => x.entry), twice: left.map((l) => ({ left: l.path, kept: best.get(l.id)!.path })) }
}

/**
 * The snapshot of an ICTTJ folder whose files were read (T605): the computer's reader (`main/ictj/reader.ts` – the disk) and
 * the phone's copy (`mobile/ictj/copy.ts` – OneDrive) give it the same files in the same order (the years and the names
 * sorted) and get the same entries, scenarios and warnings. `forecastsUnlisted` – the scenarios' folder not listed (its
 * problem, said as a warning); `complete` – every folder of the payouts listed (B21).
 */
export function ictjSnapshotOf(
  base: { dir: string; readAt: string },
  payouts: readonly IctjPayoutRead[],
  forecastFiles: readonly IctjForecastRead[],
  o: { complete: boolean; forecastsUnlisted?: string | null }
): IctjSnapshot {
  const found: Array<{ entry: IctjEntry; path: string }> = []
  const problems: string[] = []
  // Read with a remark (DO sp. 7): a pool of a newer ICTTJ – the entry docks the usual way, its file is not left out.
  const remarks: string[] = []
  // The payouts not read (their ids from the files' names): no entry of them is deleted (B21).
  const unread: string[] = []
  let newest = 0
  for (const r of payouts) {
    const p = r.parsed
    if (!p) {
      unread.push(r.id)
      problems.push(`${r.path}: nieczytelny plik`)
      continue
    }
    newest = Math.max(newest, p.schemaVersion)
    if (p.entry) found.push({ entry: p.entry, path: r.path })
    else if (p.problem) unread.push(r.id)
    if (p.problem) (p.entry ? remarks : problems).push(`${r.path}: ${p.problem}`)
  }
  // The scenarios not listed: their goals stay as they are (no scenario to follow changes nothing) – a warning.
  if (o.forecastsUnlisted) problems.push(o.forecastsUnlisted)
  const forecasts: IctjForecast[] = []
  for (const r of forecastFiles) {
    const f = r.parsed
    if (!f) {
      problems.push(`${r.path}: nieczytelny plik`)
      continue
    }
    newest = Math.max(newest, f.schemaVersion)
    if (f.forecast) forecasts.push(f.forecast)
    else problems.push(`${r.path}: nieczytelny scenariusz`)
  }
  const warnings: string[] = []
  if (newest > ICTJ_KNOWN_SCHEMA) warnings.push(`ICTTJ zapisał dane w nowszym formacie (wersja ${newest}) – FI czyta pola, które zna; zaktualizuj Financial Intel.`)
  if (problems.length) warnings.push(`Pominięte pliki ICTTJ (${problems.length}): ${problems.slice(0, 3).join('; ')}${problems.length > 3 ? '; …' : ''}`)
  if (remarks.length) warnings.push(`Wpisy ICTTJ z nieznaną pulą (${remarks.length}) – FI je czyta: ${remarks.slice(0, 3).join('; ')}${remarks.length > 3 ? '; …' : ''}`)
  const { entries, twice } = oneEntryPerId(found)
  // The file FI takes and the one it leaves out (DO sp. 7): never only the older one's path after „bierze nowszy”.
  if (twice.length) warnings.push(`Wpis ICTTJ w dwóch plikach (konflikt do rozstrzygnięcia w ICTTJ → Synchronizacja) – FI bierze nowszy, pomija: ${twice.slice(0, 3).map((t) => `${t.left} (bierze ${t.kept})`).join('; ')}${twice.length > 3 ? '; …' : ''}`)
  entries.sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id))
  return { dir: base.dir, entries, forecasts, warnings, readAt: base.readAt, status: 'ok', message: null, unread, complete: o.complete }
}

/** The scenario whose goals FI shows: the one chosen in the settings, else the one changed last in ICTTJ. */
export function chosenForecast(forecasts: readonly IctjForecast[], chosenId: string | null): IctjForecast | null {
  if (chosenId) return forecasts.find((f) => f.id === chosenId) ?? null
  return [...forecasts].sort((a, b) => (b.updatedAt ?? '').localeCompare(a.updatedAt ?? '') || a.id.localeCompare(b.id))[0] ?? null
}

/** Pools as ICTTJ names them. */
export const ICTJ_POOL_LABEL: Record<IctjPool, string> = { goals: 'Cele', current: 'Bieżące', surplus: 'Nadwyżka z konta maklerskiego', tax: 'Podatek' }
