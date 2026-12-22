// Helpers of the group „rytm” (the clock moved forward, the day's rituals, the turns of a day, a month and a year).
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, type Page } from '@playwright/test'
import { WORK, text, type Machine, type Note } from './lab'

export const MBANK = '01KDEFACC00000000000000001'
export const cat = (n: number | string): string => `01KDEFCAT${String(n).padStart(17, '0')}`

/** A dump of a run (JSON lines in WORK/rytm/<run>.jsonl) – read when writing the verdicts. */
export function dumper(run: string): (step: string, data: unknown) => void {
  const dir = join(WORK, 'rytm')
  mkdirSync(dir, { recursive: true })
  const file = join(dir, `${run}.jsonl`)
  writeFileSync(file, '')
  return (step, data) => {
    const line = JSON.stringify({ step, data })
    writeFileSync(file, `${line}\n`, { flag: 'a' })
    console.log(line.slice(0, 2000))
  }
}

/** The screen shown (its `page-…` test id). */
export const where = (page: Page): Promise<string> =>
  page.evaluate(() =>
    Array.from(document.querySelectorAll('[data-testid^="page-"]'))
      .filter((e) => (e as HTMLElement).offsetParent !== null)
      .map((e) => e.getAttribute('data-testid'))
      .filter((id) => id && !/page-(title|subtitle|header)/.test(id))
      .join(',')
  )

export async function go(page: Page, key: string, testId: string): Promise<void> {
  await page.keyboard.press(`Control+${key}`)
  await page.getByTestId(testId).first().waitFor({ state: 'visible', timeout: 30_000 })
  await page.waitForTimeout(800)
}

export async function textOf(page: Page, testId: string): Promise<string> {
  const l = page.getByTestId(testId).first()
  if (!(await l.count())) return '(brak)'
  return (await l.innerText()).replace(/\u00a0/g, ' ').replace(/\s*\n\s*/g, ' | ')
}

/** The bridge's numbers: today's strip, the header's subtitle, the state of the budget. */
export async function bridge(page: Page): Promise<Record<string, string>> {
  await go(page, '1', 'page-bridge')
  return {
    naglowek: await textOf(page, 'page-subtitle'),
    dzien: await textOf(page, 'bridge-day'),
    miesiac: await textOf(page, 'bridge-month'),
    stan: (await page.locator('[data-panel*="Stan"], section:has-text("Stan budżetu")').first().innerText().catch(() => '(brak)')).replace(/\u00a0/g, ' ').replace(/\s*\n\s*/g, ' | '),
    konta: (await page.getByTestId('bridge-account').allInnerTexts()).map((t) => t.replace(/\u00a0/g, ' ').replace(/\s*\n\s*/g, ' ')).join(' || '),
    podsumowanie: (await page.getByTestId('briefing-item').allInnerTexts()).map((t) => t.replace(/\s*\n\s*/g, ' ')).join(' || ')
  }
}

/** The month plan's main texts. */
export async function month(page: Page): Promise<Record<string, string>> {
  await go(page, '4', 'page-month')
  return {
    naglowek: await textOf(page, 'header-month-label'),
    podzial: await textOf(page, 'month-split'),
    podsumowanie: await textOf(page, 'month-debrief'),
    plus: await textOf(page, 'month-plus'),
    minus: await textOf(page, 'month-minus'),
    calosc: (await text(page, '[data-testid="page-month"]')).replace(/\s*\n\s*/g, ' | ').slice(0, 6000)
  }
}

export const fmtNotes = (n: Note[]): string[] => n.map((x) => `${x.at.slice(0, 19)}Z ${x.title}: ${x.body}`)

/** Waits until a notification matching appears (the window's notifier looks every 60 s – real time). */
export async function waitNote(m: Machine, re: RegExp, timeout = 150_000): Promise<Note | null> {
  try {
    await expect.poll(async () => (await m.notes()).some((n) => re.test(`${n.title}\n${n.body}`)), { timeout, intervals: [5000] }).toBe(true)
  } catch {
    return null
  }
  return (await m.notes()).find((n) => re.test(`${n.title}\n${n.body}`)) ?? null
}

/** Files of a backups' subfolder. */
export const backups = (dir: string, kind: 'daily' | 'weekly'): string[] => (existsSync(join(dir, kind)) ? readdirSync(join(dir, kind)).sort() : [])

/** Shows the window (as the tray's „Otwórz”) and waits until it is visible. */
export async function trayOpen(m: Machine): Promise<void> {
  await m.trayClick()
  await expect.poll(async () => (await m.windows()).some((w) => w.visible && !/quick/.test(w.url)), { timeout: 15_000 }).toBe(true)
  await m.page.waitForTimeout(2500)
}

export async function hide(m: Machine): Promise<void> {
  await m.closeToTray()
  await expect.poll(async () => (await m.windows()).some((w) => w.visible && !/quick/.test(w.url)), { timeout: 15_000 }).toBe(false)
  await m.page.waitForTimeout(1000)
}

export async function report(page: Page, tab: string, testId: string): Promise<string> {
  await go(page, '0', 'page-reports')
  await page.getByRole('radio', { name: tab }).click()
  await page.waitForTimeout(1000)
  return textOf(page, testId)
}

export async function inbox(page: Page): Promise<string> {
  await page.keyboard.press('Control+Shift+M')
  await page.waitForTimeout(1500)
  const t = (await page.locator('main').first().innerText().catch(() => '')).replace(/\s*\n\s*/g, ' | ').slice(0, 3000)
  await go(page, '1', 'page-bridge')
  return t
}

/** The months' CSV export (Raporty → Eksport) – the file's text. */
export async function monthsCsv(m: Machine, from?: string, to?: string): Promise<string> {
  const out = join(mkdtempSync(join(tmpdir(), 'fi-rytm-csv-')), 'miesiace.csv')
  await m.app.evaluate(({ dialog }, p) => {
    dialog.showSaveDialog = async () => ({ canceled: false, filePath: p })
  }, out)
  await go(m.page, '0', 'page-reports')
  await m.page.getByRole('radio', { name: 'Eksport' }).click()
  if (from && to) {
    for (const [id, v] of [['export-from', from], ['export-to', to]] as const) {
      await m.page.getByTestId(id).click()
      await m.page.getByTestId(id).fill(v)
      await m.page.getByTestId(id).press('Tab')
    }
    await m.page.waitForTimeout(500)
  }
  await m.page.getByTestId('export-months-csv').click()
  await expect.poll(() => { try { return readFileSync(out, 'utf8').length } catch { return 0 } }, { timeout: 20_000 }).toBeGreaterThan(0)
  return readFileSync(out, 'utf8')
}

