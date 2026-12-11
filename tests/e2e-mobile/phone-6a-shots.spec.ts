// Screenshots of the phone in the look 6a (W5) for the owner, beside the mock-ups `6a-*-iphone-*` – only with FI_PHONE_SHOTS=1;
// they go outside the repository (FI_PHONE_SHOTS_DIR, by default /home/claude/shots/w5) named `<screen>-<mode>-<tag>.png`
// (FI_PHONE_SHOTS_TAG: `przed` / `po`), 390×844 at scale 1, light and dark as the system says, on the example data of `w5-fixture.ts`.
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import type { Page } from '@playwright/test'
import { expect, test } from './page-errors'
import { startPhoneServer, type PhoneServer } from './server'
import { seed6a } from './w5-fixture'

const DIR = process.env.FI_PHONE_SHOTS_DIR ?? '/home/claude/shots/w5'
const TAG = process.env.FI_PHONE_SHOTS_TAG ?? 'po'
const CLIENT = '0a1b2c3d-1111-2222-3333-444455556666'

test.skip(!process.env.FI_PHONE_SHOTS, 'screenshots only on request (FI_PHONE_SHOTS=1)')
test.use({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 })

let srv: PhoneServer

test.beforeEach(async ({ page }) => {
  srv = await startPhoneServer()
  seed6a(srv.drive)
  await page.addInitScript((cfg) => {
    window.__FI_PHONE_TEST__ = cfg
  }, { graphBase: `${srv.url}/v1.0`, authority: `${srv.url}/v1.0`, version: '1.25.0-test' })
  mkdirSync(DIR, { recursive: true })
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

/** Each screen of the mock-ups and the rest of the tabs, in one mode of the system. */
async function shots(page: Page, mode: 'jasny' | 'ciemny'): Promise<void> {
  await page.emulateMedia({ colorScheme: mode === 'ciemny' ? 'dark' : 'light' })
  await connect(page)
  await expect.poll(() => page.evaluate(() => document.documentElement.dataset.theme)).toBe(mode === 'ciemny' ? 'dark' : 'light')
  const shot = (name: string) => page.screenshot({ animations: 'disabled', path: join(DIR, `${name}-${mode}-${TAG}.png`) })
  await shot('pulpit')
  // The rest of Pulpit as a list: what is to do and the latest operations.
  await page.getByTestId('bridge-briefing').evaluate((el) => el.scrollIntoView({ block: 'start' }))
  await shot('pulpit-lista')
  await page.locator('[data-testid="phone-shell"] > main').evaluate((el) => el.scrollTo(0, 0))
  await page.getByTestId('phone-nav-operations').click()
  await expect(page.getByTestId('operations-list')).toBeVisible()
  await shot('operacje')
  const plan = page.getByTestId('phone-nav-month')
  if (await plan.count()) await plan.click()
  else {
    await page.getByTestId('phone-nav-more').click()
    await page.getByTestId('phone-more-month').click()
  }
  await expect(page.getByTestId('page-month')).toBeVisible()
  await shot('plan')
  const goals = page.getByTestId('phone-nav-starmap')
  if (await goals.count()) await goals.click()
  else {
    await page.getByTestId('phone-nav-more').click()
    await page.getByTestId('phone-more-starmap').click()
  }
  await expect(page.getByTestId('page-starmap')).toBeVisible()
  await shot('rezerwy')
  await page.getByTestId('phone-nav-more').click()
  await expect(page.getByTestId('phone-more')).toBeVisible()
  await shot('wiecej')
  await page.getByTestId('phone-more-budget-settings').click()
  await expect(page.getByTestId('phone-budget-settings')).toBeVisible()
  await shot('ustawienia')
  await page.getByTestId('phone-nav-more').click()
  await page.getByTestId('phone-nav-settings').click()
  await expect(page.getByTestId('phone-settings')).toBeVisible()
  await shot('telefon')
  await page.getByTestId('phone-nav-more').click()
  const inbox = page.getByTestId('phone-more-inbox')
  await ((await inbox.count()) ? inbox : page.getByTestId('phone-nav-inbox')).click()
  await expect(page.getByTestId('page-inbox')).toBeVisible()
  await shot('powiadomienia')
}

test('6a: ekrany telefonu w trybie jasnym', async ({ page }) => {
  await shots(page, 'jasny')
})

test('6a: ekrany telefonu w trybie ciemnym', async ({ page }) => {
  await shots(page, 'ciemny')
})
