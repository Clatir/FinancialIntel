// 1.29.0 (D167, P4): „do kiedy są dane z banku” under today's amount – on Pulpit and in its own window; the budget's number
// of days of the import's reminder, the same for its line in „Do zrobienia”; a click on Sunday's summary with balances to
// check – Pulpit, where their lines are.
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { addDays, addMonths, warsawNow } from '../../src/shared/calc/dates'
import { bankToText } from '../../src/shared/import/bankFiles'
import { launch } from './app'
import { json } from './files'
import { seedFolder, zl } from './seed'

const ACC = '01KDEFACC00000000000000001'
const FOOD = '01KDEFCAT00000000000000100'

test('Pulpit mówi, do kiedy wczytano bank; próg przypomnienia o imporcie z Ustawień; niedzielne salda prowadzą na Pulpit', async () => {
  const { date: today, month } = warsawNow()
  const start = `${addMonths(month, -1)}-01`
  const covered = addDays(today, -5)
  const dataDir = join(mkdtempSync(join(tmpdir(), 'fi-d167-')), 'FinancialIntel')
  seedFolder(dataDir, {
    // The last import five days ago: not due at 7 days, due at 3.
    settings: (s) => ({ ...s, budget: { ...s.budget, start }, import: { ...s.import, lastImport: { [ACC]: `${covered}T10:00:00.000Z` }, coveredTo: { [ACC]: covered } } }),
    records: {
      balances: [
        { date: start, accountId: ACC, kind: 'opening', amount: zl(20000) },
        // Checked a week ago: due again from the 7th day.
        { date: addDays(today, -7), accountId: ACC, kind: 'confirmation', amount: zl(20000) }
      ],
      months: [{ month: addMonths(month, -1), salary: zl(4000), envelopes: { [FOOD]: zl(1500) } }]
    }
  })
  const { app, page, errors } = await launch({ dataDir })
  try {
    await expect(page.getByTestId('page-bridge')).toBeVisible()
    const note = bankToText([{ name: 'mBank', to: covered }], today)
    await expect(page.getByTestId('bridge-day').getByTestId('bridge-bank-to')).toHaveText(note)
    const line = (kind: string) => page.locator(`[data-testid="briefing-item"][data-kind="${kind}"]`)
    await expect(line('balances')).not.toHaveCount(0)
    await expect(line('import')).toHaveCount(0)

    // The day's window on a second monitor says it too.
    const [win] = await Promise.all([app.waitForEvent('window'), page.getByTestId('bridge-briefing').getByTestId('panel-detach').click()])
    await expect(win.getByTestId('bridge-bank-to')).toHaveText(note)
    await Promise.all([win.waitForEvent('close'), win.getByTestId('detached-attach').click().catch(() => undefined)])

    // Ustawienia → Powiadomienia: 3 days – in fi.json, for every computer; the line of „Do zrobienia” at once.
    await page.keyboard.press('Control+,')
    await page.getByTestId('settings-tab-notify').click()
    const days = page.getByTestId('notify-import-days')
    await expect(days.getByRole('radio')).toHaveText(['3', '7', '14'])
    await expect(days.getByRole('radio', { name: '7', exact: true })).toHaveAttribute('aria-checked', 'true')
    await days.getByRole('radio', { name: '3', exact: true }).click()
    await expect(days.getByRole('radio', { name: '3', exact: true })).toHaveAttribute('aria-checked', 'true')
    await expect.poll(async () => (await json(join(dataDir, 'fi.json'))).settings.import.remindDays).toBe(3)

    // A click on Sunday's summary while a balance is due: Pulpit with the lines, not Ustawienia → Konta.
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find((w) => !w.webContents.getURL().includes('quick='))!.webContents.send('fi:notificationClick', 'balances'))
    await expect(page.getByTestId('page-bridge')).toBeVisible()
    await expect(line('balances')).not.toHaveCount(0)
    await expect(line('import')).toContainText('ostatni import 5 dni temu')
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
