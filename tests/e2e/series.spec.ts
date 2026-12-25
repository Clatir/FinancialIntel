import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { addDays, warsawNow } from '../../src/shared/calc/dates'
import { launch, quickWindow } from './app'
import { json, records } from './files'
import { seedFolder } from './seed'
import { eveningDueNow } from './evening'
import { moreFields, pickCategory } from './forms'

const GROCERIES = '01KDEFCAT00000000000000101'

const visible = (app: ElectronApplication) => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().filter((w) => w.isVisible()).length)

test('szybki wpis seriami (1.6.0, F7): Ctrl+Enter – zapisz i następny, działanie w kwocie, szablon, „wczoraj”, „Powtórz ostatni”, szkic po Esc', async () => {
  const { app, page, dataDir, errors } = await launch()
  try {
    await expect(page.getByTestId('page-bridge')).toBeVisible()
    let quick = await quickWindow(app, page)
    await quick.getByTestId('quick-amount').fill('12,50+8,30')
    await quick.getByTestId('quick-counterparty').fill('Kawiarnia Mokka')
    await pickCategory(quick, 'quick-category', GROCERIES)
    // A daytime hour: the default one (now) falls in the quiet hours when the suite runs at night.
    await moreFields(quick)
    await quick.getByTestId('quick-time').fill('12:00')
    await quick.getByTestId('quick-time').press('Tab')
    await quick.getByTestId('quick-counterparty').press('Control+Enter')
    // Saved, and the window stays for the next one: a fresh form, the series counted, the pair as a template.
    await expect(quick.getByTestId('quick-series')).toContainText('Dopisano: 1')
    await expect(quick.getByTestId('quick-amount')).toHaveValue('')
    await expect.poll(async () => (await records(dataDir, 'transactions')).map((t) => [t.amount, t.counterparty, t.categoryId])).toEqual([[-2080, 'Kawiarnia Mokka', GROCERIES]])
    expect(await visible(app)).toBe(2)
    await quick.getByTestId('quick-template').filter({ hasText: 'Kawiarnia Mokka' }).click()
    await expect(quick.getByTestId('quick-counterparty')).toHaveValue('Kawiarnia Mokka')
    await expect(quick.getByTestId('quick-category')).toHaveAttribute('data-value', GROCERIES)
    await quick.getByTestId('quick-amount').fill('3*4')
    await quick.getByTestId('quick-yesterday').click()
    await quick.getByTestId('quick-amount').press('Enter')
    // Enter saves and closes (D70).
    await expect.poll(() => visible(app)).toBe(1)
    const yesterday = addDays(warsawNow().date, -1)
    await expect
      .poll(async () => (await records(dataDir, 'transactions')).filter((t) => t.amount === -1200).map((t) => [t.date, t.time]))
      .toEqual([[yesterday, null]])

    // „Powtórz ostatni”: the last one typed, today.
    quick = await quickWindow(app, page)
    await quick.getByTestId('quick-repeat').click()
    await expect(quick.getByTestId('quick-amount')).toHaveValue('12,00')
    await expect(quick.getByTestId('quick-counterparty')).toHaveValue('Kawiarnia Mokka')
    await moreFields(quick)
    await expect(quick.getByTestId('quick-date')).toHaveValue(warsawNow().date.split('-').reverse().join('.'))
    // Esc: the draft waits for the next opening (30 min); „Wyczyść” starts afresh.
    await quick.keyboard.press('Escape')
    await expect.poll(() => visible(app)).toBe(1)
    quick = await quickWindow(app, page)
    await expect(quick.getByTestId('quick-restored')).toBeVisible()
    await expect(quick.getByTestId('quick-amount')).toHaveValue('12,00')
    await quick.getByTestId('quick-clear').click()
    await expect(quick.getByTestId('quick-amount')).toHaveValue('')
    await expect(quick.getByTestId('quick-restored')).toHaveCount(0)
    expect((await records(dataDir, 'transactions')).length).toBe(2)
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('wieczorne dopisanie (F13, 1.29.0 – D167): pasek od godziny przypomnienia, „Przypomnij za 30 min” i „Wznów”, też z zasobnika; zamyka je pierwszy wydatek dnia, bez pytania o dzień bez wydatków', async () => {
  // The quiet hours of one minute before midnight: the evening's hour (00:00 or 05:00) is not moved before them (N104).
  const folder = join(mkdtempSync(join(tmpdir(), 'fi-evening-')), 'FinancialIntel')
  seedFolder(folder, { settings: (s) => ({ ...s, orders: { ...s.orders, quietHours: { from: '23:59', to: '00:00' } } }) })
  // The evening's hour due now on this computer, at any hour of the run (D142: after midnight the evening of yesterday –
  // its report is about that day).
  const { eveningTime, day: today } = await eveningDueNow()
  const { app, page, dataDir, errors } = await launch({ dataDir: folder })
  const tray = (tag: string) => app.evaluate(({ BrowserWindow }, t) => BrowserWindow.getAllWindows().find((w) => !w.webContents.getURL().includes('quick='))!.webContents.send('fi:notificationClick', t), tag)
  try {
    await expect(page.getByTestId('page-bridge')).toBeVisible()
    await page.evaluate((t) => (globalThis as unknown as { fi: { setMachinePrefs(p: unknown): Promise<unknown> } }).fi.setMachinePrefs({ notify: { eveningTime: t } }), eveningTime)
    // Over the briefing on Pulpit (UX-5) and in Operacje.
    await expect(page.getByTestId('page-bridge').getByTestId('evening-report')).toBeVisible()
    await page.keyboard.press('Control+2')
    await expect(page.getByTestId('page-operations')).toBeVisible()
    const report = page.getByTestId('evening-report')
    const closed = page.getByTestId('evening-closed')
    await expect(report).toContainText('Dziś nie dopisano jeszcze żadnego wydatku')
    await expect(report.getByRole('button')).toHaveText(['Dopisz', 'Przypomnij za 30 min'])
    // Put off on this computer; „Wznów” brings it back.
    await page.getByTestId('evening-snooze').click()
    await expect(report).toHaveCount(0)
    await expect(closed).toContainText('Wieczorne dopisanie odłożone do')
    await page.getByTestId('watch-reopen').click()
    await expect(report).toBeVisible()
    // The tray's „Przypomnij za 30 min” (the window does it, whatever screen it shows).
    await tray('evening:snooze')
    await expect(page.getByRole('status').filter({ hasText: 'Przypomnę o' }).first()).toBeVisible()

    // The day's first expense, whatever its hour: the evening closes on its own – no bar, no answer, nothing in the folder.
    const quick = await quickWindow(app, page)
    await quick.getByTestId('quick-amount').fill('9,50')
    await quick.getByTestId('quick-counterparty').fill('Piekarnia')
    await pickCategory(quick, 'quick-category', GROCERIES)
    await moreFields(quick)
    await quick.getByTestId('quick-date').fill(today.split('-').reverse().join('.'))
    await quick.getByTestId('quick-date').press('Tab')
    await quick.getByTestId('quick-time').fill('08:10')
    await quick.getByTestId('quick-time').press('Tab')
    await quick.getByTestId('quick-counterparty').press('Enter')
    await expect.poll(async () => (await records(dataDir, 'transactions')).map((t) => [t.date, t.amount])).toEqual([[today, -950]])
    await expect(report).toHaveCount(0)
    await expect(closed).toHaveCount(0)
    await tray('evening:snooze')
    await expect(page.getByRole('status').filter({ hasText: 'Wieczorne dopisanie jest już zrobione – przypomnienie nie przyjdzie.' }).first()).toBeVisible()
    expect((await json(join(dataDir, 'fi.json'))).settings.game.noSpend).toEqual({})
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
