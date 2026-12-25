import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { addDays, addMonths, warsawNow } from '../../src/shared/calc/dates'
import { dm, plDate } from '../../src/shared/format'
import { launch } from './app'
import { json, records } from './files'
import { seedFolder, zl } from './seed'
import { pickCategory } from './forms'

const MBANK = '01KDEFACC00000000000000001'
const WALLET = '01KDEFACC00000000000000002'

test('„Do zrobienia” (1.6.0, F6; W1): licznik w menu, na Pulpicie i na ekranie ten sam, wydatek bez kategorii z filtrem w Operacjach, saldo potwierdzone w wierszu, Ctrl+Shift+M', async () => {
  const { date: today, month } = warsawNow()
  // The budget from two months ago: the mBank's opening balance is never confirmed; its file imported today, the wallet checked.
  const start = `${addMonths(month, -2)}-01`
  const dataDir = join(mkdtempSync(join(tmpdir(), 'fi-inbox-')), 'FinancialIntel')
  seedFolder(dataDir, {
    settings: (s) => ({ ...s, budget: { ...s.budget, start }, import: { ...s.import, lastImport: { [MBANK]: new Date().toISOString() }, coveredTo: { [MBANK]: addDays(today, -1) } } }),
    records: {
      balances: [
        { date: start, accountId: MBANK, kind: 'opening', amount: zl(5000) },
        { date: start, accountId: WALLET, kind: 'opening', amount: zl(300) },
        { date: today, accountId: WALLET, kind: 'confirmation', amount: zl(300) }
      ],
      transactions: [
        { date: addDays(today, -1), accountId: MBANK, amount: -zl(42.5), counterparty: 'Sklep bez kategorii' },
        // Before the budget's start: history, no report.
        { date: addDays(start, -10), accountId: MBANK, amount: -zl(7), counterparty: 'Sprzed startu' }
      ]
    }
  })
  const { app, page, dataDir: dir, errors } = await launch({ dataDir })
  try {
    await expect(page.getByTestId('page-bridge')).toBeVisible()
    const nav = page.getByTestId('nav-inbox')
    await expect(nav).toHaveText(/^Do zrobienia\s*2$/)
    await expect(nav).toHaveAttribute('data-badge', '2')
    await expect(page.getByTestId('bridge-briefing')).toContainText('Do zrobienia (2)')
    await expect(page.getByTestId('briefing-item')).toHaveCount(2)
    await page.keyboard.press('Control+Shift+M')
    await expect(page.getByTestId('page-inbox')).toBeVisible()
    await expect(page.locator('h1')).toHaveText('Do zrobienia')
    await expect(page.getByTestId('inbox-count')).toHaveText('2 sprawy')
    const item = (kind: string) => page.locator(`[data-testid="inbox-item"][data-kind="${kind}"]`)
    await expect(page.getByTestId('inbox-item')).toHaveCount(2)
    await expect(item('uncategorized')).toContainText('1 wydatek bez kategorii 42,50 zł')
    await expect(item('uncategorized')).toContainText(`od ${plDate(start)}`)
    await expect(item('balances')).toContainText('mBank')
    await expect(item('balances').getByTestId('inbox-balance-now')).toHaveText('4 957,50 zł')

    // „Uzupełnij”: the operations filtered to them, from the budget's start.
    await expect(item('uncategorized').getByTestId('inbox-open')).toHaveText('Uzupełnij')
    await item('uncategorized').getByTestId('inbox-open').click()
    await expect(page.getByTestId('page-operations')).toBeVisible()
    await expect(page.getByTestId('operation-row')).toHaveCount(1)
    await page.getByTestId('operation-row').click()
    await pickCategory(page, 'operation-category', 'Jedzenie · zakupy spożywcze')
    await expect(nav).toHaveAttribute('data-badge', '1')

    // The balance: confirmed in its row – nothing left, the counter gone; „Cofnij” brings the row and the counter back.
    await nav.click()
    await expect(page.getByTestId('inbox-item')).toHaveCount(1)
    const confirmed = async () => (await records(dir, 'balances')).filter((b) => b.kind === 'confirmation' && b.accountId === MBANK).map((b) => b.amount)
    await item('balances').getByTestId('inbox-balance-match').click()
    await expect.poll(confirmed).toEqual([zl(4957.5)])
    await expect(nav).not.toHaveAttribute('data-badge')
    await expect(page.getByTestId('page-inbox')).toContainText('Nic nie czeka na decyzję.')
    await expect(page.getByTestId('inbox-count')).toHaveText('brak spraw')
    await page.getByTestId('toast').filter({ hasText: 'mBank: saldo potwierdzone' }).getByTestId('toast-action').click()
    await expect(item('balances')).toHaveCount(1)
    await expect(nav).toHaveAttribute('data-badge', '1')
    await expect.poll(confirmed).toEqual([])
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('podwójna korekta salda z dwóch komputerów (1.6.2, B129): jeden wiersz, „Pokaż korektę”, „To nie powtórzenie” na stałe, „Wyjaśniona” z „Cofnij”', async () => {
  const { date: today, month } = warsawNow()
  const start = `${addMonths(month, -1)}-01`
  // Both of this month: a correction asks to be explained in its own month (T57), on its first days too.
  const daysAgo = (n: number) => [addDays(today, -n), `${month}-01`].sort()[1]!
  const dataDir = join(mkdtempSync(join(tmpdir(), 'fi-corrections-')), 'FinancialIntel')
  seedFolder(dataDir, {
    settings: (s) => ({ ...s, budget: { ...s.budget, start } }),
    records: {
      balances: [{ date: start, accountId: MBANK, kind: 'opening', amount: zl(5000) }],
      transactions: [
        { date: daysAgo(3), accountId: MBANK, amount: zl(50), kind: 'correction', updatedBy: 'LAPTOP' },
        { date: daysAgo(2), accountId: MBANK, amount: zl(50), kind: 'correction', updatedBy: 'PC' }
      ]
    }
  })
  const { app, page, dataDir: dir, errors } = await launch({ dataDir })
  try {
    await expect(page.getByTestId('page-bridge')).toBeVisible()
    await page.keyboard.press('Control+Shift+M')
    const item = page.locator('[data-testid="inbox-item"][data-kind="corrections"]')
    await expect(item).toContainText('Powtórzona korekta salda +50,00 zł')
    await expect(item).toContainText(`mBank, ${dm(daysAgo(2))}, taka sama z ${dm(daysAgo(3))}`)
    await expect(item.getByTestId('inbox-lead')).toHaveAttribute('title', /wygląda na powtórzoną .*\(LAPTOP\)/)
    // The later one is told once – „Wyjaśniona” is there too; the earlier one asks for itself.
    const corrections = page.locator('[data-testid="inbox-item"][data-kind="correction"]')
    await expect(corrections).toHaveCount(1)
    await expect(item.getByTestId('inbox-explain')).toHaveText('Wyjaśniona')
    // „Pokaż korektę”: the later one in Operacje, open in the editor.
    await item.getByTestId('inbox-open').click()
    await expect(page.getByTestId('page-operations')).toBeVisible()
    await expect(page.getByTestId('operation-editor')).toBeVisible()
    // Both real: said once, the report goes for good – each still asks to be explained.
    await page.getByTestId('nav-inbox').click()
    await item.getByTestId('inbox-more').click()
    await page.getByRole('menuitem', { name: 'To nie powtórzenie' }).click()
    await expect(item).toHaveCount(0)
    await expect.poll(async () => Object.keys((await json(join(dir, 'fi.json'))).settings.import.notDuplicates ?? {}).filter((k) => k.startsWith('correction:')).length).toBe(1)
    await expect(corrections).toHaveCount(2)
    const explained = async () => (await records(dir, 'transactions')).filter((t) => t.explained === true).length
    await corrections.first().getByTestId('inbox-explain').click()
    await expect(corrections).toHaveCount(1)
    await expect.poll(explained).toBe(1)
    await page.getByTestId('toast').filter({ hasText: 'oznaczona jako wyjaśniona' }).getByTestId('toast-action').click()
    await expect(corrections).toHaveCount(2)
    await expect.poll(explained).toBe(0)
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
