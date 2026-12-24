// Screenshots of the phone's docking for the owner (1.24.0, IP15) – only with FI_PHONE_SHOTS=1; they go outside the
// repository (FI_PHONE_SHOTS_DIR, by default /home/claude/shots/dok), on the example data of `dok-fixture.ts`.
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import type { Page } from '@playwright/test'
import { expect, test } from './page-errors'
import { startPhoneServer, type PhoneServer } from './server'
import { seedBudget, seedIctjDock } from './dok-fixture'

const DIR = process.env.FI_PHONE_SHOTS_DIR ?? '/home/claude/shots/dok'
const CLIENT = '0a1b2c3d-1111-2222-3333-444455556666'

test.skip(!process.env.FI_PHONE_SHOTS, 'screenshots only on request (FI_PHONE_SHOTS=1)')
test.use({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 })

let srv: PhoneServer

test.beforeEach(async ({ page }) => {
  srv = await startPhoneServer()
  await page.addInitScript((cfg) => {
    window.__FI_PHONE_TEST__ = cfg
  }, { graphBase: `${srv.url}/v1.0`, authority: `${srv.url}/v1.0`, version: '1.24.0-test' })
  mkdirSync(DIR, { recursive: true })
})

test.afterEach(async () => {
  await srv.close()
})

async function open(page: Page): Promise<void> {
  await page.goto(`${srv.url}/index.html`)
  await page.getByTestId('phone-client-id').fill(CLIENT)
  await page.getByTestId('phone-signin').click()
  await page.getByTestId('phone-folder-connect').click()
  await expect(page.getByTestId('page-bridge')).toBeVisible()
}

const shot = (page: Page, name: string) => page.screenshot({ animations: 'disabled', path: join(DIR, name) })

test('Dokowanie: Pulpit z panelem, arkusz z podziałem, Portfel XTB, „Do zrobienia”, Telefon → folder ICTTJ', async ({ page }) => {
  seedBudget(srv.drive, { forecast: true })
  seedIctjDock(srv.drive)
  await open(page)
  const panel = page.getByTestId('bridge-docking')
  const rows = panel.getByTestId('docking-row')
  await expect(rows).toHaveCount(3, { timeout: 30_000 })
  await panel.scrollIntoViewIfNeeded()
  await shot(page, '1-mostek-dokowanie.png')

  await rows.filter({ hasText: '1 000,00' }).click()
  const sheet = page.getByTestId('docking-dialog')
  await expect(sheet).toBeVisible()
  const hull = sheet.getByTestId('docking-hull')
  await hull.click()
  await hull.fill('100')
  await hull.press('Enter')
  await expect(sheet.getByTestId('docking-shields')).toHaveText('900,00 zł')
  await shot(page, '2-arkusz-dokowania.png')
  await page.getByTestId('docking-dialog-close').click()

  await rows.filter({ hasText: '500,00' }).click()
  await expect(sheet.getByTestId('docking-account')).toContainText('Portfel XTB')
  await shot(page, '3-portfel-xtb.png')
  await page.getByTestId('docking-dialog-close').click()

  await page.getByTestId('phone-nav-more').click()

  await page.getByTestId('phone-nav-inbox').click()
  await expect(page.locator('[data-testid="inbox-item"][data-kind="dock"]').first()).toBeVisible()
  await shot(page, '4-meldunki-dokowanie.png')

  await page.getByTestId('phone-nav-more').click()
  await page.getByTestId('phone-nav-settings').click()
  await expect(page.getByTestId('phone-ictj-state')).toContainText('3 wpisy')
  await page.getByTestId('phone-ictj').scrollIntoViewIfNeeded()
  await shot(page, '5-telefon-folder-ictj.png')
})

test('Bez folderu ICTTJ: Mostek – dokowanie na komputerze, Telefon – nie znaleziono', async ({ page }) => {
  seedBudget(srv.drive)
  await open(page)
  const state = page.getByTestId('docking-ictj-state')
  await expect(state).toContainText('Podział wpływu na komputerze')
  await state.scrollIntoViewIfNeeded()
  await shot(page, '6-bez-folderu-mostek.png')
  await state.click()
  await expect(page.getByTestId('phone-ictj-path')).toHaveText('nie znaleziono')
  await shot(page, '7-bez-folderu-telefon.png')
})
