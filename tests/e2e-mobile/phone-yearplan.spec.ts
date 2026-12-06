// U-2 (review 1.24.0, G1-2, T621): the year plan on the phone. „»” (copy onto the rest of the year) is a visible button
// beside the field – never an overlay: a finger on the field's middle only edits it (a later month's own plan stays),
// a finger on „»” copies, with „Cofnij”.
import { expect, test, type Page } from '@playwright/test'
import { addMonths, warsawNow } from '../../src/shared/calc/dates'
import { startPhoneServer, seedDrive, zl, type PhoneServer } from './server'

const FOLDER = 'FinancialIntel'
const CLIENT = '0a1b2c3d-1111-2222-3333-444455556666'
const ACC = '01KDEFACC00000000000000001'
const FOOD = '01KDEFCAT00000000000000100'

let srv: PhoneServer

test.beforeEach(async ({ page }) => {
  srv = await startPhoneServer()
  const { month } = warsawNow()
  const start = `${addMonths(month, -1)}-01`
  const next = String(Number(month.slice(0, 4)) + 1)
  seedDrive(srv.drive, FOLDER, {
    // No quiet hours: the suite may run at night.
    settings: (s) => ({ ...s, budget: { ...s.budget, start }, orders: { ...s.orders, quietHours: { from: '00:00', to: '00:00' } } }),
    records: {
      balances: [{ date: start, accountId: ACC, kind: 'opening', amount: zl(5000) }],
      months: [
        { month: addMonths(month, -1), salary: zl(3000), envelopes: { [FOOD]: zl(800) } },
        // March and July of the next year: always editable, never December – a later month with its own plan exists.
        { month: `${next}-03`, salary: zl(3000), envelopes: { [FOOD]: zl(800) } },
        { month: `${next}-07`, salary: zl(9000), envelopes: { [FOOD]: zl(800) } }
      ]
    }
  })
  await page.addInitScript((cfg) => {
    window.__FI_PHONE_TEST__ = cfg
  }, { graphBase: `${srv.url}/v1.0`, authority: `${srv.url}/v1.0`, version: '1.24.1-test' })
  page.on('pageerror', (e) => console.error('pageerror', e))
})

test.afterEach(async () => {
  await srv.close()
})

async function openYearPlan(page: Page): Promise<string> {
  const next = String(Number(warsawNow().month.slice(0, 4)) + 1)
  await page.goto(`${srv.url}/index.html`)
  await page.getByTestId('phone-client-id').fill(CLIENT)
  await page.getByTestId('phone-signin').click()
  await expect(page.getByTestId('phone-folder')).toHaveValue(FOLDER)
  await page.getByTestId('phone-folder-connect').click()
  await expect(page.getByTestId('page-bridge')).toBeVisible()
  await page.getByTestId('phone-nav-more').click()
  await page.getByTestId('phone-more-month').click()
  await page.getByTestId('month-year-toggle').click()
  await page.getByTestId('year-plan-next').click()
  return next
}

const driveSalary = (month: string): number | undefined => {
  const file = srv.drive
    .files(FOLDER)
    .filter((f) => f.startsWith('months/'))
    .map((f) => srv.drive.read(`${FOLDER}/${f}`)!)
    .find((t) => t.includes(`"${month}"`))
  return file ? (JSON.parse(file) as { salary?: number }).salary : undefined
}

test('Plan kampanii na telefonie: „»” to widoczny przycisk obok pola – środek pola tylko edytuje, „»” kopiuje z „Cofnij”', async ({ page }) => {
  const next = await openYearPlan(page)
  const cell = page.locator(`[data-testid="year-row"][data-id="salary"] [data-testid="year-cell"][data-month="${next}-03"]`)
  await cell.scrollIntoViewIfNeeded()
  const input = cell.getByTestId('year-cell-input')
  const copy = cell.getByTestId('year-cell-copy')
  // Visible (not an invisible overlay), a finger's size, and clear of the field.
  await expect(copy).toBeVisible()
  expect(await copy.evaluate((el) => getComputedStyle(el).opacity)).toBe('1')
  const field = (await input.boundingBox())!
  const btn = (await copy.boundingBox())!
  expect(btn.width).toBeGreaterThanOrEqual(43.5)
  expect(btn.height).toBeGreaterThanOrEqual(43.5)
  expect(btn.x >= field.x + field.width - 0.5 || btn.x + btn.width <= field.x + 0.5 || btn.y >= field.y + field.height - 0.5 || btn.y + btn.height <= field.y + 0.5).toBe(true)
  // A finger on the field's middle: the field is edited, nothing is copied.
  await page.touchscreen.tap(field.x + field.width / 2, field.y + field.height / 2)
  await expect(input).toBeFocused()
  await expect(page.getByTestId('toast')).toHaveCount(0)
  await page.waitForTimeout(1500)
  expect(driveSalary(`${next}-07`)).toBe(zl(9000))
  // A finger on „»”: March's value onto the rest of the year, with „Cofnij”.
  await page.touchscreen.tap(btn.x + btn.width / 2, btn.y + btn.height / 2)
  const toast = page.getByTestId('toast').filter({ hasText: 'Pensja' })
  await expect(toast).toBeVisible()
  await expect.poll(() => driveSalary(`${next}-07`)).toBe(zl(3000))
  await toast.getByTestId('toast-action').click()
  await expect.poll(() => driveSalary(`${next}-07`)).toBe(zl(9000))
})
