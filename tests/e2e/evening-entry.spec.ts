// The evening on the computer opens the quick entry at once (1.29.0, T2): the bar's „Dopisz” and the notification's click – on the
// evening's day, without an hour; „Przypomnij za 30 min” stands above the amount, the amount typed waits for the reminder.
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { launch, quickWindow } from './app'
import { records } from './files'
import { seedFolder } from './seed'
import { eveningDueNow } from './evening'
import { moreFields, pickCategory } from './forms'

const GROCERIES = '01KDEFCAT00000000000000101'

const quickShown = (app: ElectronApplication) => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().some((w) => w.webContents.getURL().includes('quick=1') && w.isVisible()))
/** The quick window as opened by the app itself (no opening of the test's). */
async function opened(app: ElectronApplication): Promise<Page> {
  await expect.poll(() => quickShown(app)).toBe(true)
  const quick = app.windows().find((w) => w.url().includes('quick=1'))!
  await expect(quick.getByTestId('quick-amount')).toBeFocused()
  return quick
}

test('wieczorne „Dopisz” i powiadomienie otwierają szybki wpis z pustą godziną; „Przypomnij za 30 min” u góry, szkic czeka', async () => {
  // The quiet hours of one minute before midnight: the evening's hour (00:00 or 05:00) is not moved before them (N104).
  const folder = join(mkdtempSync(join(tmpdir(), 'fi-evening-entry-')), 'FinancialIntel')
  seedFolder(folder, { settings: (s) => ({ ...s, orders: { ...s.orders, quietHours: { from: '23:59', to: '00:00' } } }) })
  const { eveningTime, day } = await eveningDueNow()
  const { app, page, dataDir, errors } = await launch({ dataDir: folder })
  const clicked = (tag: string) => app.evaluate(({ BrowserWindow }, t) => BrowserWindow.getAllWindows().find((w) => !w.webContents.getURL().includes('quick='))!.webContents.send('fi:notificationClick', t), tag)
  try {
    await expect(page.getByTestId('page-bridge')).toBeVisible()
    await page.evaluate((t) => (globalThis as unknown as { fi: { setMachinePrefs(p: unknown): Promise<unknown> } }).fi.setMachinePrefs({ notify: { eveningTime: t } }), eveningTime)
    // Opened as always (the shortcut, „Nowa operacja”): now, with its hour, and nothing of the evening.
    let quick = await quickWindow(app, page)
    await moreFields(quick)
    await expect(quick.getByTestId('quick-time')).toHaveValue(/^\d\d:\d\d$/)
    await expect(quick.getByTestId('quick-snooze')).toHaveCount(0)
    await quick.keyboard.press('Escape')
    await expect.poll(() => quickShown(app)).toBe(false)

    // The bar's „Dopisz”: the day's entry without an hour, „Przypomnij za 30 min” above the amount.
    await page.getByTestId('evening-quick').click()
    quick = await opened(app)
    await moreFields(quick)
    await expect(quick.getByTestId('quick-date')).toHaveValue(day.split('-').reverse().join('.'))
    await expect(quick.getByTestId('quick-time')).toHaveValue('')
    const snooze = quick.getByTestId('quick-snooze')
    await expect(snooze).toHaveText('Przypomnij za 30 min')
    const [s, a] = [(await snooze.boundingBox())!, (await quick.getByTestId('quick-amount').boundingBox())!]
    expect(s.y + s.height).toBeLessThanOrEqual(a.y)
    // Put off with an amount typed: said in the window, which closes; the bar says it too.
    await quick.getByTestId('quick-amount').fill('23')
    await snooze.click()
    await expect(quick.getByTestId('quick-entry')).toContainText('Przypomnę o')
    await expect.poll(() => quickShown(app)).toBe(false)
    await expect(page.getByTestId('evening-closed')).toContainText('Wieczorne dopisanie odłożone do')

    // The notification's click: the quick entry at once – the screen of the window stays, the draft is where it was.
    await clicked(`evening:${day}`)
    quick = await opened(app)
    await expect(page.getByTestId('page-bridge')).toBeVisible()
    await expect(quick.getByTestId('quick-amount')).toHaveValue('23,00')
    await expect(snooze).toBeVisible()
    await quick.getByTestId('quick-counterparty').fill('Kiosk')
    await pickCategory(quick, 'quick-category', GROCERIES)
    await quick.getByTestId('quick-save').click()
    await expect.poll(async () => (await records(dataDir, 'transactions')).map((t) => [t.date, t.time, t.amount])).toEqual([[day, null, -2300]])
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
