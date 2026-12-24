// 1.29.0 (D167) on the phone: a tap in the selected amount leaves it selected, a tile and another kind keep the cursor (and
// the keyboard) in the amount, the category and the account follow the shop, a receipt's rest counts itself.
import type { Locator, Page } from '@playwright/test'
import { expect, test } from './page-errors'
import { addDays, addMonths, warsawNow } from '../../src/shared/calc/dates'
import { startPhoneServer, seedDrive, zl, type PhoneServer } from './server'

const FOLDER = 'FinancialIntel'
const CLIENT = '0a1b2c3d-1111-2222-3333-444455556666'
const MBANK = '01KDEFACC00000000000000001'
const WALLET = '01KDEFACC00000000000000002'
const GROCERIES = '01KDEFCAT00000000000000101'

let srv: PhoneServer

test.beforeEach(async ({ page }) => {
  srv = await startPhoneServer()
  const { month, date: today } = warsawNow()
  const start = `${addMonths(month, -1)}-01`
  seedDrive(srv.drive, FOLDER, {
    settings: (s) => ({ ...s, budget: { ...s.budget, start }, orders: { ...s.orders, impulseThreshold: zl(200), quietHours: { from: '00:00', to: '00:00' } } }),
    records: {
      balances: [{ date: start, accountId: MBANK, kind: 'opening', amount: zl(5000) }],
      transactions: [
        { date: addDays(today, -3), accountId: WALLET, amount: -zl(40), categoryId: GROCERIES, counterparty: 'Żabka' },
        { date: addDays(today, -2), accountId: WALLET, amount: -zl(41), categoryId: GROCERIES, counterparty: 'Żabka' },
        { date: addDays(today, -1), accountId: MBANK, amount: -zl(480), categoryId: GROCERIES, counterparty: 'Lidl', createdAt: new Date(Date.now() - 60_000).toISOString() }
      ]
    }
  })
  await page.addInitScript((cfg) => {
    window.__FI_PHONE_TEST__ = cfg
  }, { graphBase: `${srv.url}/v1.0`, authority: `${srv.url}/v1.0`, version: '1.29.0-test' })
})

test.afterEach(async () => {
  await srv.close()
})

async function openQuick(page: Page): Promise<Locator> {
  await page.goto(`${srv.url}/index.html`)
  await page.getByTestId('phone-client-id').fill(CLIENT)
  await page.getByTestId('phone-signin').click()
  await page.getByTestId('phone-folder-connect').click()
  await expect(page.getByTestId('page-bridge')).toBeVisible()
  await page.getByTestId('phone-nav-quick').click()
  const sheet = page.getByTestId('phone-quick-sheet')
  await expect(sheet).toHaveAttribute('data-open', '1')
  await expect(sheet.getByTestId('quick-amount')).toBeFocused()
  return sheet
}

const driveTransactions = (): Array<Record<string, unknown>> =>
  srv.drive
    .files(FOLDER)
    .filter((f) => f.startsWith('transactions/'))
    .map((f) => JSON.parse(srv.drive.read(`${FOLDER}/${f}`)!) as Record<string, unknown>)
const selection = (field: Locator) => field.evaluate((el) => [(el as HTMLInputElement).selectionStart, (el as HTMLInputElement).selectionEnd])

test('dotknięcie podświetlonej kwoty, kafel i zmiana rodzaju: kursor zostaje w kwocie, pierwsza cyfra nie ginie', async ({ page }) => {
  const sheet = await openQuick(page)
  const amount = sheet.getByTestId('quick-amount')
  await sheet.getByTestId('quick-repeat').tap()
  await expect(amount).toHaveValue('480,00')
  await expect(amount).toBeFocused()
  await amount.tap()
  await expect.poll(() => selection(amount)).toEqual([0, 6])
  await page.keyboard.type('50')
  await expect(amount).toHaveValue('50')
  // Without an amount a tile gives the shop alone (with one it saves – `phone-quick-entry.spec.ts`).
  await amount.fill('')
  await sheet.getByTestId('quick-template').filter({ hasText: 'Żabka' }).tap()
  await expect(amount).toBeFocused()
  await page.keyboard.type('12')
  await expect(amount).toHaveValue('12')
  // The shop's account and category; the switch keeps the keyboard and a finger's height.
  await expect(sheet.getByTestId('quick-account')).toHaveValue(WALLET)
  await expect(sheet.getByTestId('quick-category')).toHaveAttribute('data-value', GROCERIES)
  for (const kind of ['Wpływ', 'Za: Dom', 'Wydatek']) {
    const radio = sheet.getByRole('radio', { name: kind })
    expect((await radio.boundingBox())!.height).toBeGreaterThanOrEqual(44)
    await radio.tap()
    await expect(amount).toBeFocused()
    await expect(amount).toHaveValue('12,00')
  }
  expect(await selection(amount)).toEqual([0, 5])
})

test('podział na kategorie na telefonie: kursor w drugiej części, pierwsza liczy resztę, zapis z częściami', async ({ page }) => {
  const sheet = await openQuick(page)
  await page.keyboard.type('86,40')
  await sheet.getByTestId('quick-counterparty').fill('Lidl')
  await sheet.getByTestId('quick-counterparty').press('Tab')
  await expect(sheet.getByTestId('quick-category')).toHaveAttribute('data-value', GROCERIES)
  await sheet.getByTestId('quick-split-menu').tap()
  await page.getByTestId('quick-split').tap()
  await expect(sheet.getByLabel('Część 2')).toBeFocused()
  await page.keyboard.type('23,90')
  await expect(sheet.getByLabel('Część 1')).toHaveValue('62,50')
  // „reszta” beside the amount, both whole.
  const field = sheet.getByLabel('Część 1')
  expect(await field.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true)
  await expect(sheet.getByTestId('split-rest-mark')).toBeVisible()
  await page.keyboard.press('Enter')
  await expect(sheet).not.toHaveAttribute('data-open', '1')
  await expect
    .poll(() => driveTransactions().filter((t) => t.amount === -zl(86.4)).map((t) => (t.splits as Array<Record<string, unknown>>).map((s) => [s.amount, s.categoryId])), { timeout: 20_000 })
    .toEqual([[[-zl(62.5), GROCERIES], [-zl(23.9), null]]])
})

test('przełącznik rodzaju przy małym ekranie i klawiaturze: pełna wysokość palca, „Wpływ” daje się wybrać (miał 2 pt)', async ({ page }) => {
  // 390 × 844 less the keyboard's 336: the form scrolls, nothing of it squeezes.
  await page.setViewportSize({ width: 390, height: 508 })
  const sheet = await openQuick(page)
  const radio = sheet.getByRole('radio', { name: 'Wpływ' })
  expect((await sheet.getByRole('radiogroup', { name: 'Rodzaj' }).boundingBox())!.height).toBeGreaterThanOrEqual(44)
  await radio.tap()
  await expect(radio).toHaveAttribute('aria-checked', 'true')
  await expect(sheet.getByTestId('quick-amount')).toBeFocused()
})
