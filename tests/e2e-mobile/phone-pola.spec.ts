// TEL-4 (T904): the phone's fields show their value whole at its 16 px font – the year plan (a next year's month with its
// own amounts), the loans' payoff (24 %) and the other screens with fields of amounts, numbers, dates, months and times.
import type { Page } from '@playwright/test'
import { expect, test } from './page-errors'
import { addMonths, warsawNow } from '../../src/shared/calc/dates'
import { expectFieldsWhole } from './field-fit'
import { startPhoneServer, seedDrive, zl, type PhoneServer } from './server'

const FOLDER = 'FinancialIntel'
const CLIENT = '0a1b2c3d-1111-2222-3333-444455556666'
const ACC = '01KDEFACC00000000000000001'
const FOOD = '01KDEFCAT00000000000000100'
const LAPTOP = '01KR2PAYPH0000000000000001'

let srv: PhoneServer

test.beforeEach(async ({ page }) => {
  srv = await startPhoneServer()
  const { month, date } = warsawNow()
  const start = `${addMonths(month, -1)}-01`
  const next = String(Number(month.slice(0, 4)) + 1)
  seedDrive(srv.drive, FOLDER, {
    settings: (s) => ({ ...s, budget: { ...s.budget, start }, orders: { ...s.orders, quietHours: { from: '00:00', to: '00:00' } } }),
    records: {
      balances: [{ date: start, accountId: ACC, kind: 'opening', amount: zl(50000) }],
      months: [
        { month: addMonths(month, -1), salary: zl(12345.67), envelopes: { [FOOD]: zl(4000) }, loot: { decidedAt: new Date().toISOString() } },
        { month: `${next}-03`, salary: zl(12345.67), envelopes: { [FOOD]: zl(4000) } }
      ],
      loans: [{ id: LAPTOP, name: 'Kredyt na laptop', direction: 'taken', counterparty: 'Sklep', amount: zl(10000), date: start, accountId: ACC, rate: 24, schedule: [0, 1, 2].map((n) => ({ id: `01KR2PAYPHS00000000000000${n}`, date: `${addMonths(month, n)}-28`, amount: zl(3500) })) }],
      transactions: [{ date, time: '23:15', accountId: ACC, amount: -zl(12345.67), categoryId: FOOD, counterparty: 'Sklep' }]
    }
  })
  await page.addInitScript((cfg) => {
    window.__FI_PHONE_TEST__ = cfg
  }, { graphBase: `${srv.url}/v1.0`, authority: `${srv.url}/v1.0`, version: '1.27.0-test' })
})

test.afterEach(async () => {
  await srv.close()
})

async function connect(page: Page): Promise<void> {
  await page.goto(`${srv.url}/index.html`)
  await page.getByTestId('phone-client-id').fill(CLIENT)
  await page.getByTestId('phone-signin').click()
  await page.getByTestId('phone-folder-connect').click()
  await expect(page.getByTestId('page-bridge')).toBeVisible()
}

async function openMore(page: Page, item: string): Promise<void> {
  await page.getByTestId('phone-nav-more').click()
  await page.getByTestId(`phone-more-${item}`).click()
  await expect(page.getByTestId(`page-${item}`)).toBeVisible()
}

/** The sheet on top closed by its „×” (the bar under it is not reachable while it is open). */
async function closeSheet(page: Page): Promise<void> {
  const sheets = page.locator('.phone-sheet:visible')
  if (await sheets.count()) await sheets.last().getByRole('button', { name: 'Zamknij' }).first().click()
  await expect(sheets).toHaveCount(0)
}

test('Plan roku i Plan spłaty: każde pole pokazuje całą wartość przy czcionce 16 px', async ({ page }) => {
  await connect(page)
  await page.getByTestId('phone-nav-month').click()
  await page.getByTestId('month-year-toggle').click()
  await page.getByTestId('year-plan-next').click()
  await expect(page.getByTestId('year-cell-input').first()).toBeVisible()
  await expectFieldsWhole(page, 'Plan roku')

  await openMore(page, 'radar')
  await page.getByTestId('radar-payoff').scrollIntoViewIfNeeded()
  await expect(page.getByTestId('radar-payoff-rate')).toHaveValue('24,00')
  await expectFieldsWhole(page, 'Plan spłaty')
})

test('Pozostałe ekrany i arkusze: pola mieszczą najdłuższą zwykłą wartość', async ({ page }) => {
  await connect(page)
  await page.getByTestId('phone-nav-month').click()
  await expectFieldsWhole(page, 'Plan miesiąca')

  await page.getByTestId('phone-nav-operations').click()
  await page.getByTestId('operation-row').first().click()
  await expect(page.getByTestId('operation-date')).toBeVisible()
  await expectFieldsWhole(page, 'edytor operacji')
  // The split lines (przegląd R1 P-2): the line's amount track is as wide as the field – nothing covers its figures.
  await page.getByTestId('operation-split-menu').click()
  await page.getByTestId('operation-split').click()
  await expect(page.getByTestId('split-line').first()).toBeVisible()
  await expectFieldsWhole(page, 'edytor operacji – linie podziału')

  await page.getByTestId('phone-nav-starmap').click()
  await expectFieldsWhole(page, 'Cele')

  await openMore(page, 'cargo')
  await page.getByTestId('cargo-add').click()
  await expect(page.getByTestId('container-amount')).toBeVisible()
  await expectFieldsWhole(page, 'Stałe koszty – nowa opłata')
  await closeSheet(page)

  await openMore(page, 'radar')
  await page.getByTestId('radar-new-loan-open').click()
  await expectFieldsWhole(page, 'Nadchodzące – nowa pożyczka')
  await closeSheet(page)
  await page.getByTestId('radar-new-buoy-open').click()
  await expectFieldsWhole(page, 'Nadchodzące – nowa pozycja')
  await closeSheet(page)

  await openMore(page, 'intel')
  await page.getByTestId('intel-tab-forecasts').click()
  await expectFieldsWhole(page, 'Analizy – prognozy')

  await page.getByTestId('phone-nav-more').click()
  await page.getByTestId('phone-more-budget-settings').click()
  await expect(page.getByTestId('page-settings')).toBeVisible()
  for (const tab of await page.locator('[data-testid^="settings-tab-"]').all()) {
    await tab.click()
    await expectFieldsWhole(page, `Ustawienia – ${await tab.innerText()}`)
  }

  await page.getByTestId('phone-nav-quick').click()
  await expect(page.getByTestId('quick-amount')).toBeVisible()
  await expectFieldsWhole(page, 'szybki wpis')
  await page.getByTestId('quick-amount').fill('1234,56')
  // Out of the field first: its commit moves the sheet, and a tap on „Podziel…” in the same moment misses it.
  await page.getByTestId('quick-counterparty').click()
  await page.getByTestId('quick-split-menu').click()
  await page.getByTestId('quick-split').click()
  await expect(page.getByTestId('quick-lines')).toBeVisible()
  await expectFieldsWhole(page, 'szybki wpis – linie podziału')
})

test('Linie podziału na wąskim ekranie (375 pt przy tekście 130 %): kwota, kategoria i tagi całe', async ({ page }) => {
  await page.setViewportSize({ width: 288, height: 620 })
  await connect(page)
  await page.getByTestId('phone-nav-operations').click()
  await page.getByTestId('operation-row').first().click()
  await page.getByTestId('operation-split-menu').click()
  await page.getByTestId('operation-split').click()
  await page.getByTestId('split-tags-open').first().click()
  await expect(page.getByTestId('split-tags').first()).toBeVisible()
  await expectFieldsWhole(page, 'edytor – linie podziału, 288 px')
  // The tags row starts where the line does (the computer's 100 px indent matched its own amount track only).
  const line = (await page.getByTestId('split-line').first().boundingBox())!
  const tags = (await page.getByTestId('split-tags').first().boundingBox())!
  expect(tags.x - line.x).toBeLessThan(8)
  await closeSheet(page)

  await page.getByTestId('phone-nav-quick').click()
  await page.getByTestId('quick-amount').fill('1234,56')
  await page.getByTestId('quick-counterparty').click()
  await page.getByTestId('quick-split-menu').click()
  await page.getByTestId('quick-split').click()
  const quickLine = page.getByTestId('quick-lines').locator(':scope > div').first()
  await expect(quickLine).toBeVisible()
  await quickLine.getByRole('combobox').first().click()
  await page.getByRole('option', { name: 'Jedzenie' }).first().click()
  await expectFieldsWhole(page, 'szybki wpis – linie podziału, 288 px')
  // The category keeps room for a name: not squeezed between the amount and who pays.
  const pick = (await quickLine.getByRole('combobox').first().boundingBox())!
  expect(pick.width).toBeGreaterThan(100)
})

