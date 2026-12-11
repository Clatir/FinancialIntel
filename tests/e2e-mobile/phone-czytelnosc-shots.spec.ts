// Screenshots of the phone's readability (G5-4, X-4…X-9) for the owner – only with FI_PHONE_SHOTS=1; they go outside the
// repository (FI_PHONE_SHOTS_DIR, by default /tmp/g5-shots) named `g5-4-<what>-<FI_PHONE_SHOTS_TAG>.png` (`przed` / `po`),
// on the example data of `czytelnosc-fixture.ts`.
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import type { Page } from '@playwright/test'
import { expect, test } from './page-errors'
import { startPhoneServer, type PhoneServer } from './server'
import { seedReadability } from './czytelnosc-fixture'

const DIR = process.env.FI_PHONE_SHOTS_DIR ?? '/tmp/g5-shots'
const TAG = process.env.FI_PHONE_SHOTS_TAG ?? 'po'
const CLIENT = '0a1b2c3d-1111-2222-3333-444455556666'

test.skip(!process.env.FI_PHONE_SHOTS, 'screenshots only on request (FI_PHONE_SHOTS=1)')
test.use({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 })

let srv: PhoneServer

test.beforeEach(async ({ page }) => {
  srv = await startPhoneServer()
  seedReadability(srv.drive)
  await page.addInitScript((cfg) => {
    window.__FI_PHONE_TEST__ = cfg
  }, { graphBase: `${srv.url}/v1.0`, authority: `${srv.url}/v1.0`, version: '1.24.5-test' })
  mkdirSync(DIR, { recursive: true })
})

test.afterEach(async () => {
  await srv.close()
})

const shot = (page: Page, name: string) => page.screenshot({ animations: 'disabled', path: join(DIR, `g5-4-${name}-${TAG}.png`) })

async function connect(page: Page): Promise<void> {
  await page.goto(`${srv.url}/index.html`)
  await page.getByTestId('phone-client-id').fill(CLIENT)
  await page.getByTestId('phone-signin').click()
  await page.getByTestId('phone-folder-connect').click()
  await expect(page.getByTestId('page-bridge')).toBeVisible()
}

async function openMore(page: Page, item: string): Promise<void> {
  // Plan miesiąca is a tab of its own (6a, T765); the rest – rows of „Więcej”.
  if (item === 'month') await page.getByTestId('phone-nav-month').click()
  else {
    await page.getByTestId('phone-nav-more').click()
    await page.getByTestId(`phone-more-${item}`).click()
  }
  await expect(page.getByTestId(`page-${item}`)).toBeVisible()
}

test('Meldunki: Mostek, menu i ekran; pasek u góry', async ({ page }) => {
  await connect(page)
  await expect(page.getByTestId('briefing-reports')).toBeVisible()
  await shot(page, 'meldunki-mostek')
  await page.getByTestId('phone-nav-more').click()
  await page.getByTestId('phone-nav-inbox').click()
  await expect(page.getByTestId('page-inbox')).toBeVisible()
  await shot(page, 'meldunki-ekran')
})

test('Nagłówki: Plan miesiąca i Operacje – na starcie i po przewinięciu', async ({ page }) => {
  await connect(page)
  await openMore(page, 'month')
  await shot(page, 'naglowek-plan')
  await page.getByTestId('page-month').locator('[data-testid="month-scroll"], .overflow-auto').first().evaluate((el) => el.scrollBy(0, 300))
  await shot(page, 'naglowek-plan-przewiniety')
  await page.getByTestId('phone-nav-operations').click()
  await expect(page.getByTestId('operations-list')).toBeVisible()
  await shot(page, 'naglowek-operacje')
  await page.getByTestId('operations-list').evaluate((el) => el.scrollBy(0, 400))
  await shot(page, 'naglowek-operacje-przewiniety')
})

test('Wywiad: tabela „Wydatki w czasie”, Killzones, wykresy', async ({ page }) => {
  await connect(page)
  await page.getByTestId('bridge-wealth').scrollIntoViewIfNeeded()
  await shot(page, 'wykres-mostek')
  await openMore(page, 'intel')
  await expect(page.getByTestId('intel-wealth-chart')).toBeVisible()
  await shot(page, 'wykres-wywiad')
  await page.getByTestId('intel-tab-spending').click()
  await page.getByTestId('intel-spending').scrollIntoViewIfNeeded()
  await shot(page, 'wywiad-tabela')
  await page.getByTestId('intel-killzones').scrollIntoViewIfNeeded()
  await shot(page, 'wykres-killzones')
  await page.getByTestId('intel-tab-forecasts').click()
  const chart = page.getByTestId('intel-forecast-chart')
  if (await chart.count()) {
    await chart.scrollIntoViewIfNeeded()
    await shot(page, 'wykres-prognoza')
  }
})
