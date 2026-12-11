// Screenshots of the phone's hold and star map for the owner (iD) – only with FI_PHONE_SHOTS=1; they go outside the
// repository (FI_PHONE_SHOTS_DIR, by default /home/claude/shots/id), on the example data of `id-fixture.ts`.
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import type { Page } from '@playwright/test'
import { expect, test } from './page-errors'
import { startPhoneServer, type PhoneServer } from './server'
import { seedHold } from './id-fixture'

const DIR = process.env.FI_PHONE_SHOTS_DIR ?? '/home/claude/shots/id'
const CLIENT = '0a1b2c3d-1111-2222-3333-444455556666'

test.skip(!process.env.FI_PHONE_SHOTS, 'screenshots only on request (FI_PHONE_SHOTS=1)')
test.use({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 })

let srv: PhoneServer

test.beforeEach(async ({ page }) => {
  srv = await startPhoneServer()
  seedHold(srv.drive)
  await page.addInitScript((cfg) => {
    window.__FI_PHONE_TEST__ = cfg
  }, { graphBase: `${srv.url}/v1.0`, authority: `${srv.url}/v1.0`, version: '1.23.0-test' })
  mkdirSync(DIR, { recursive: true })
})

test.afterEach(async () => {
  await srv.close()
})

async function open(page: Page, item: 'cargo' | 'starmap'): Promise<void> {
  await page.goto(`${srv.url}/index.html`)
  await page.getByTestId('phone-client-id').fill(CLIENT)
  await page.getByTestId('phone-signin').click()
  await page.getByTestId('phone-folder-connect').click()
  await expect(page.getByTestId('page-bridge')).toBeVisible()
  await page.getByTestId('phone-nav-more').click()
  await page.screenshot({ animations: 'disabled', path: join(DIR, '0-wiecej.png') })
  // Cele is a tab of its own (6a, T765).
  if (item === 'starmap') await page.getByTestId('phone-nav-starmap').click()
  else await page.getByTestId(`phone-more-${item}`).click()
  await expect(page.getByTestId(`page-${item}`)).toBeVisible()
}

test('Ładownia: ekran, karta kontenera, arkusz edycji, nowy kontener', async ({ page }) => {
  await open(page, 'cargo')
  await expect(page.locator('[data-testid="cargo-row"]').first()).toBeVisible()
  await page.screenshot({ animations: 'disabled', path: join(DIR, '1-ladownia.png') })
  await page.locator('[data-testid="cargo-row"][data-name="Netflix"]').screenshot({ animations: 'disabled', path: join(DIR, '2-karta-kontenera.png') })
  await page.locator('[data-testid="cargo-row"][data-name="Netflix"]').click()
  await expect(page.getByTestId('cargo-editor')).toBeVisible()
  await page.screenshot({ animations: 'disabled', path: join(DIR, '3-arkusz-edycji.png') })
  await page.getByTestId('cargo-editor-close').click()
  await page.getByTestId('cargo-add').click()
  await expect(page.getByTestId('cargo-new')).toBeVisible()
  await page.screenshot({ animations: 'disabled', path: join(DIR, '4-nowy-kontener.png') })
})

test('Mapa gwiezdna: ekran, cel z ↑ ↓, arkusz przeniesienia środków', async ({ page }) => {
  await open(page, 'starmap')
  await expect(page.locator('[data-testid="starmap-goal"]').first()).toBeVisible()
  await page.screenshot({ animations: 'disabled', path: join(DIR, '5-mapa-gwiezdna.png') })
  await page.locator('[data-testid="starmap-goal"][data-name="Wakacje"]').screenshot({ animations: 'disabled', path: join(DIR, '6-cel-strzalki.png') })
  await page.locator('[data-testid="starmap-goal"][data-name="Wakacje"]').getByTestId('starmap-archive').click()
  await expect(page.getByTestId('starmap-money')).toBeVisible()
  await page.screenshot({ animations: 'disabled', path: join(DIR, '7-archiwizacja-celu.png') })
})
