// Helpers of the `sys` group (tray, global shortcut, windows, system) of the machine acceptance.
import { expect, type Page } from '@playwright/test'
import { records } from '../e2e/files'
import type { Machine } from './lab'

/** Visible text with ordinary spaces (amounts use hard spaces). */
export const plain = (s: string | null | undefined) => (s ?? '').replace(/[\u00a0\u202f]/g, ' ').trim()

/** The quick entry window (the second BrowserWindow, `?quick=1`) once visible with its amount field. */
export async function quickPage(m: Machine): Promise<Page> {
  let found: Page | undefined
  await expect.poll(() => (found = m.app.windows().find((w) => w.url().includes('quick=1'))), { timeout: 20_000 }).toBeTruthy()
  await expect(found!.getByTestId('quick-amount')).toBeVisible()
  return found!
}

/** State of the quick entry BrowserWindow as the main process has it. */
export function quickState(m: Machine) {
  return m.app.evaluate(({ BrowserWindow, screen }) => {
    const w = BrowserWindow.getAllWindows().find((x) => /quick=1/.test(x.webContents.getURL()))
    if (!w) return null
    const cursor = screen.getCursorScreenPoint()
    return {
      visible: w.isVisible(),
      focused: w.isFocused(),
      alwaysOnTop: w.isAlwaysOnTop(),
      // Electron has no getter for skipTaskbar on Linux; the option is read from the window's construction in quick.ts.
      bounds: w.getBounds(),
      display: screen.getDisplayMatching(w.getBounds()).workArea,
      cursorDisplay: screen.getDisplayNearestPoint(cursor).workArea,
      title: w.getTitle()
    }
  })
}

/** The main window's state. */
export function mainState(m: Machine) {
  return m.app.evaluate(({ BrowserWindow }) => {
    const w = BrowserWindow.getAllWindows().find((x) => !/quick=1|detached=/.test(x.webContents.getURL()))
    return w ? { visible: w.isVisible(), focused: w.isFocused(), maximized: w.isMaximized(), minimized: w.isMinimized(), bounds: w.getBounds() } : null
  })
}

/** Types an expense in the quick window and presses Enter (outside the quiet hours: no note asked). */
export async function quickExpense(quick: Page, amount: string, counterparty = 'Sklep testowy'): Promise<void> {
  const field = quick.getByTestId('quick-amount')
  await field.click()
  await field.fill(amount)
  const cp = quick.getByTestId('quick-counterparty')
  if (await cp.count()) await cp.fill(counterparty)
  await field.click()
  await field.press('Enter')
}

/** Pulpit's „Na dziś zostało” amount as shown (e.g. „1 234,56 zł”). */
export async function pulpitEnergy(page: Page): Promise<string> {
  await page.getByTestId('nav-bridge').click().catch(() => undefined)
  const el = page.getByTestId('bridge-energy')
  await expect(el).toBeVisible()
  return plain(await el.innerText())
}

/** The amount in the tray's second line („Na dziś: X zł …”). */
export function trayAmount(tooltip: string | null): string | null {
  const m = /Na dziś: (.+?) zł/.exec(plain(tooltip))
  return m ? m[1]! : null
}

export async function todayTx(dataDir: string, date: string) {
  return (await records(dataDir, 'transactions')).filter((t) => t.date === date)
}
