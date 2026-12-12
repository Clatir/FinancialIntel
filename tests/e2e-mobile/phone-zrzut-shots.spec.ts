// Screenshots of the phone's „Dodaj ze zrzutu ekranu” (D118 (7), Z4) for the owner – only with FI_PHONE_SHOTS=1; they go
// outside the repository (FI_PHONE_SHOTS_DIR, by default /home/claude/shots/zrzut) named `zrzut-<step>-<mode>.png`, 390×844
// at scale 1 (375×667 too for the list), light and dark as the system says, on the synthetic list of XTB's phone app.
import { mkdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import type { Page } from '@playwright/test'
import { expect, test } from './page-errors'
import { startPhoneServer, seedDrive, type PhoneServer } from './server'

const DIR = process.env.FI_PHONE_SHOTS_DIR ?? '/home/claude/shots/zrzut'
const FOLDER = 'FinancialIntel'
const CLIENT = '0a1b2c3d-1111-2222-3333-444455556666'
const IMAGE = resolve(__dirname, '../fixtures/zrzuty/xtb-ciemny.png')

test.skip(!process.env.FI_PHONE_SHOTS, 'screenshots only on request (FI_PHONE_SHOTS=1)')
test.use({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 })

let srv: PhoneServer

test.beforeEach(async ({ page }) => {
  srv = await startPhoneServer()
  // A running budget (its reports – Powiadomienia – are on): the note after the write points there.
  seedDrive(srv.drive, FOLDER, { settings: (s) => ({ ...s, shipName: 'Dom', budget: { ...s.budget, start: '2026-11-01' } }) })
  await page.addInitScript((cfg) => {
    window.__FI_PHONE_TEST__ = cfg
  }, { graphBase: `${srv.url}/v1.0`, authority: `${srv.url}/v1.0`, version: '1.26.0-test' })
  mkdirSync(DIR, { recursive: true })
})

test.afterEach(async () => {
  await srv.close()
})

async function shots(page: Page, mode: 'jasny' | 'ciemny'): Promise<void> {
  test.setTimeout(240_000)
  await page.emulateMedia({ colorScheme: mode === 'ciemny' ? 'dark' : 'light' })
  await page.goto(`${srv.url}/index.html`)
  await page.getByTestId('phone-client-id').fill(CLIENT)
  await page.getByTestId('phone-signin').click()
  await page.getByTestId('phone-folder-connect').click()
  await expect(page.getByTestId('page-bridge')).toBeVisible()
  const main = page.locator('[data-testid="phone-shell"] > main')
  const shot = (name: string) => page.screenshot({ animations: 'disabled', path: join(DIR, `zrzut-${name}-${mode}.png`) })
  await page.getByTestId('phone-nav-more').click()
  await shot('wiecej')
  await page.getByTestId('phone-more-screenshot').click()
  await expect(page.getByTestId('phone-screenshot-choose')).toBeVisible()
  await shot('wybor')
  await page.getByTestId('phone-screenshot-input').setInputFiles(IMAGE)
  await expect(page.getByTestId('screen-review')).toBeVisible({ timeout: 120_000 })
  await expect(page.getByTestId('phone-screenshot-summary')).toHaveAttribute('data-created', '4')
  await shot('lista')
  await main.evaluate((el) => el.scrollTo(0, el.scrollHeight))
  await shot('lista-dol')
  await page.setViewportSize({ width: 375, height: 667 })
  await main.evaluate((el) => el.scrollTo(0, 0))
  await shot('lista-375')
  await page.setViewportSize({ width: 390, height: 844 })
  await page.getByTestId('phone-screenshot-add').click()
  await expect(page.getByTestId('phone-screenshot-added')).toBeVisible()
  await main.evaluate((el) => el.scrollTo(0, 0))
  await shot('dodano')
  await page.getByTestId('phone-screenshot-input').setInputFiles(IMAGE)
  await expect(page.getByTestId('phone-screenshot-summary')).toHaveAttribute('data-created', '0', { timeout: 120_000 })
  await main.evaluate((el) => el.scrollTo(0, el.scrollHeight))
  await shot('nic-nowego')
}

test('zrzuty: jasny', async ({ page }) => shots(page, 'jasny'))
test('zrzuty: ciemny', async ({ page }) => shots(page, 'ciemny'))
