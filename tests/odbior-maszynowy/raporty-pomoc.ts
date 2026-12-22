// Helpers of the `raporty` group of the machine acceptance: the save / open dialogs answered in main, the files written,
// records added to a copy of the persona, checksums of a folder, the screens by their digit.
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { expect, type ElectronApplication, type Page } from '@playwright/test'
import { recordRelPath, type Collection } from '../../src/shared/paths'
import { SCHEMAS, serializeRecord } from '../../src/shared/records'
import { SCHEMA_VERSION } from '../../src/shared/schema/common'
import { WORK } from './lab'

export const MBANK = '01KDEFACC00000000000000001'
export const WALLET = '01KDEFACC00000000000000002'
export const MAREK = '01KAZ200000000000000000003'
export const cat = (n: string): string => `01KDEFCAT${n.padStart(17, '0')}`

/** The group's working folder (files exported, texts of the screens) – not committed. */
export const OUT = join(WORK, 'raporty')
mkdirSync(OUT, { recursive: true })

export const plain = (s: string | null | undefined): string => (s ?? '').replace(/[\u00a0\u202f]/g, ' ').trim()

/** A line of the group's log (WORK/raporty/<name>.log) and the console. */
export function say(name: string, label: string, value: unknown): void {
  const s = typeof value === 'string' ? value : JSON.stringify(value, null, 1)
  const line = `\n### ${label}\n${s}\n`
  console.log(line)
  writeFileSync(join(OUT, `${name}.log`), line, { flag: 'a' })
}

/** A step whose failure is logged and does not stop the run (a failing step is a result). */
export async function step(name: string, label: string, fn: () => Promise<unknown>): Promise<boolean> {
  try {
    await fn()
    return true
  } catch (e) {
    say(name, `KROK NIEUDANY: ${label}`, (e as Error).message.split('\n').slice(0, 8).join('\n'))
    return false
  }
}

/** Ctrl+digit to a screen and its testid. */
export async function go(page: Page, key: string, testId: string): Promise<void> {
  await page.keyboard.press(`Control+${key}`)
  await expect(page.getByTestId(testId)).toBeVisible({ timeout: 60_000 })
  await page.waitForTimeout(700)
}

/** The next save dialog answers with `file` (removed first, so a stale one is never read). */
export async function answerSave(app: ElectronApplication, file: string): Promise<void> {
  rmSync(file, { force: true })
  await app.evaluate(({ dialog }, f) => {
    const g = globalThis as unknown as { __saveOpts?: unknown[] }
    g.__saveOpts = g.__saveOpts ?? []
    ;(dialog as unknown as { showSaveDialog: unknown }).showSaveDialog = async (...a: unknown[]) => {
      g.__saveOpts!.push(a[a.length - 1])
      return { canceled: false, filePath: f }
    }
  }, file)
}

/** The options of the save dialogs asked so far (the name the app proposed). */
export const proposed = (app: ElectronApplication): Promise<Array<{ defaultPath?: string; filters?: unknown }>> =>
  app.evaluate(() => ((globalThis as unknown as { __saveOpts?: unknown[] }).__saveOpts ?? []) as Array<{ defaultPath?: string }>)

/** The next open dialog answers with `paths`. */
export async function answerOpen(app: ElectronApplication, paths: string[]): Promise<void> {
  await app.evaluate(({ dialog }, p) => {
    ;(dialog as unknown as { showOpenDialog: unknown }).showOpenDialog = async () => ({ canceled: false, filePaths: p })
  }, paths)
}

export function waitFile(file: string, ms = 60_000): Promise<boolean> {
  const t0 = Date.now()
  return new Promise((resolve) => {
    const tick = () => {
      if (existsSync(file) && statSync(file).size > 0) return resolve(true)
      if (Date.now() - t0 > ms) return resolve(false)
      setTimeout(tick, 250)
    }
    tick()
  })
}

export const toasts = (page: Page): Promise<string[]> => page.getByRole('status').allInnerTexts().catch(() => [])

/** sha256 + mtime of every file of a folder (relative paths). */
export function checksums(dir: string): Map<string, string> {
  const out = new Map<string, string>()
  const walk = (d: string) => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      const p = join(d, e.name)
      if (e.isDirectory()) walk(p)
      else out.set(relative(dir, p), `${createHash('sha256').update(readFileSync(p)).digest('hex').slice(0, 16)} ${statSync(p).mtimeMs}`)
    }
  }
  if (existsSync(dir)) walk(dir)
  return out
}
export function diff(a: Map<string, string>, b: Map<string, string>): { added: string[]; removed: string[]; changed: string[] } {
  return {
    added: [...b.keys()].filter((k) => !a.has(k)),
    removed: [...a.keys()].filter((k) => !b.has(k)),
    changed: [...a.keys()].filter((k) => b.has(k) && a.get(k) !== b.get(k))
  }
}

/** Every record of a collection in a data folder. */
export function recordsOf(dir: string, collection: string): Array<Record<string, any>> {
  const out: Array<Record<string, any>> = []
  const walk = (d: string) => {
    if (!existsSync(d)) return
    for (const e of readdirSync(d, { withFileTypes: true })) {
      const p = join(d, e.name)
      if (e.isDirectory()) walk(p)
      else if (e.name.endsWith('.json')) out.push(JSON.parse(readFileSync(p, 'utf8')))
    }
  }
  walk(join(dir, collection))
  return out
}

let seq = 0
const newId = (): string => `01KQRP1${String(++seq).padStart(19, '0')}`
export const fixedId = (n: number): string => `01KQRP0${String(n).padStart(19, '0')}`

export function addRecords(dataDir: string, collection: Collection, list: Array<Record<string, unknown>>): void {
  const at = '2026-12-10T08:00:00.000Z'
  for (const raw of list) {
    const record = SCHEMAS[collection].parse({ schemaVersion: SCHEMA_VERSION, id: newId(), createdAt: at, updatedAt: at, updatedBy: 'LAPTOP-KAPITANA', ...raw }) as unknown as Record<string, unknown>
    const file = join(dataDir, recordRelPath(collection, record))
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(file, serializeRecord(collection, record as never))
  }
}

/**
 * Operations with cells that look like formulas, a note with `;`, `"` and a line break, Polish letters, a receipt with
 * parts – on Portfel XTB (no confirmed balance there after the opening), dated 10.12.2026.
 */
export const SPECIAL_DATE = '2026-12-10'
export function special(dataDir: string): void {
  const tx = (o: Record<string, unknown>) => ({ accountId: WALLET, kind: 'expense', date: SPECIAL_DATE, categoryId: cat('0101'), ...o })
  addRecords(dataDir, 'transactions', [
    tx({ id: fixedId(1), time: '09:15', counterparty: '=SUMA(A1)', title: '=1+1', amount: -1234, note: 'a;b "cytat"\nnowa linia; koniec' }),
    tx({ id: fixedId(2), counterparty: '+48 600 100 200', amount: -500 }),
    tx({ id: fixedId(3), counterparty: '-rabat', amount: -700 }),
    tx({ id: fixedId(4), counterparty: '@firma', amount: -900 }),
    tx({ id: fixedId(5), counterparty: 'Zażółć gęślą jaźń', title: 'ĄĆĘŁŃÓŚŹŻ ąćęłńóśźż', amount: -1500 }),
    tx({ id: fixedId(6), counterparty: 'Tab\tw środku', title: '\tna początku', amount: -100 }),
    tx({
      id: fixedId(7),
      counterparty: 'Carrefour',
      amount: -13000,
      categoryId: null,
      note: 'zakupy',
      splits: [
        { id: newId(), amount: -10000, categoryId: cat('0101'), note: 'zakupy na tydzień' },
        { id: newId(), amount: -3000, categoryId: cat('0203'), note: 'kabel; HDMI "złoty"' }
      ]
    })
  ])
}

/** pdftotext -layout of a PDF. */
export const pdfText = (file: string): string => execFileSync('pdftotext', ['-layout', file, '-'], { encoding: 'utf8' })
export const pdfInfo = (file: string): string => execFileSync('pdfinfo', [file], { encoding: 'utf8' })
export const pdfFonts = (file: string): string => execFileSync('pdffonts', [file], { encoding: 'utf8' })
/** The first pages of a PDF as PNG (pdftoppm, 60 dpi) – the paths written. */
export function pdfPages(file: string, prefix: string, last = 2): string[] {
  execFileSync('pdftoppm', ['-png', '-r', '60', '-f', '1', '-l', String(last), file, prefix])
  const dir = dirname(prefix)
  return readdirSync(dir)
    .filter((f) => f.startsWith(prefix.slice(dir.length + 1)) && f.endsWith('.png'))
    .map((f) => join(dir, f))
}
/** A file of an XLSX (unzip -p). */
export const xlsxPart = (file: string, part: string): string => execFileSync('unzip', ['-p', file, part], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
export const xlsxList = (file: string): string[] =>
  execFileSync('unzip', ['-Z1', file], { encoding: 'utf8' })
    .split('\n')
    .filter(Boolean)

/** A CSV as the app writes it: `;`, quoted fields with doubled quotes and line breaks inside. */
export function parseCsv(raw: string): string[][] {
  const s = raw.replace(/^\uFEFF/, '')
  const rows: string[][] = []
  let row: string[] = []
  let cur = ''
  let q = false
  for (let i = 0; i < s.length; i++) {
    const c = s[i]!
    if (q) {
      if (c === '"') {
        if (s[i + 1] === '"') {
          cur += '"'
          i++
        } else q = false
      } else cur += c
    } else if (c === '"') q = true
    else if (c === ';') {
      row.push(cur)
      cur = ''
    } else if (c === '\r' && s[i + 1] === '\n') {
      row.push(cur)
      rows.push(row)
      row = []
      cur = ''
      i++
    } else if (c === '\n') {
      row.push(cur)
      rows.push(row)
      row = []
      cur = ''
    } else cur += c
  }
  if (cur || row.length) {
    row.push(cur)
    rows.push(row)
  }
  return rows
}
/** Grosze of a cell „-1234,56” / „-1 234,56” (NaN when not a Polish decimal). */
export function grosze(cell: string): number {
  const c = cell.replace(/[\s\u00a0]/g, '')
  if (!/^-?\d+,\d{2}$/.test(c)) return NaN
  return Math.round(Number(c.replace(',', '.')) * 100)
}
