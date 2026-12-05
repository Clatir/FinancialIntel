// 1.22.0 (T577, T578): the keyboard and the text size on the phone. The iOS keyboard is not in a browser: `visualViewport` is a stand-in
// (shorter by what the keyboard covers – as an iPhone's; the hook's fallback path without the native plugin), the plugin's events are
// checked by `tests/mobile/keyboard-inset.test.ts`. „Rozmiar tekstu” – the layout narrower by the size, kept on the phone.
// After `npm run build:mobile:e2e`. Adapted from RegulatedDay tests/e2e-mobile/belka-klawiatura.spec.ts @ eb54cd3.
import { expect, test, type Locator, type Page } from '@playwright/test'
import { warsawNow } from '../../src/shared/calc/dates'
import { startPhoneServer, seedDrive, zl, type PhoneServer } from './server'

const FOLDER = 'FinancialIntel'
const CLIENT = '0a1b2c3d-1111-2222-3333-444455556666'
const KB = 336
const FOOD = '01KDEFCAT00000000000000100'
const AUTO = '01KDEFCAT00000000000000300'

let srv: PhoneServer

test.beforeEach(async ({ page }) => {
  srv = await startPhoneServer()
  // This month's plan: Plan miesiąca has its envelopes' amount fields (a long form).
  const { month } = warsawNow()
  seedDrive(srv.drive, FOLDER, {
    settings: (s) => ({ ...s, shipName: 'Sokół', budget: { ...s.budget, start: `${month}-01` } }),
    records: { months: [{ month, salary: zl(4000), envelopes: { [FOOD]: zl(1500), [AUTO]: zl(300) } }] }
  })
  await page.addInitScript((cfg) => {
    window.__FI_PHONE_TEST__ = cfg
  }, { graphBase: `${srv.url}/v1.0`, authority: `${srv.url}/v1.0`, version: '1.22.0-test' })
  // The keyboard of the test: a `visualViewport` that is shorter by what the keyboard covers (the real one of an iPhone does the same).
  await page.addInitScript(() => {
    const vv = new EventTarget() as EventTarget & Record<string, unknown>
    let kb = 0
    Object.defineProperties(vv, {
      height: { get: () => window.innerHeight - kb },
      width: { get: () => window.innerWidth },
      offsetTop: { value: 0 },
      offsetLeft: { value: 0 },
      pageTop: { value: 0 },
      pageLeft: { value: 0 },
      scale: { value: 1 }
    })
    Object.defineProperty(window, 'visualViewport', { value: vv, configurable: true })
    ;(window as unknown as { __setKb: (px: number) => void }).__setKb = (px) => {
      kb = px
      vv.dispatchEvent(new Event('resize'))
    }
  })
  page.on('pageerror', (e) => console.error('pageerror', e))
})

test.afterEach(async () => {
  await srv.close()
})

async function connect(page: Page): Promise<void> {
  await page.goto(`${srv.url}/index.html`)
  await page.getByTestId('phone-client-id').fill(CLIENT)
  await page.getByTestId('phone-signin').click()
  await expect(page.getByTestId('phone-folder')).toHaveValue(FOLDER)
  await page.getByTestId('phone-folder-connect').click()
  await expect(page.getByTestId('phone-shell')).toBeVisible()
  await expect(page.getByTestId('page-bridge')).toBeVisible()
}

const setKeyboard = (page: Page, px: number) => page.evaluate((h) => (window as unknown as { __setKb: (px: number) => void }).__setKb(h), px)
const vh = (page: Page) => page.evaluate(() => window.innerHeight)
const bottomOf = async (loc: Locator) => {
  const b = (await loc.boundingBox())!
  return Math.round(b.y + b.height)
}

test('szybki wpis nad klawiaturą: arkusz kończy się na jej górnej krawędzi, kwota i „Zapisz” widoczne; klawiatura schodzi – arkusz do dołu ekranu', async ({ page }) => {
  await connect(page)
  await page.getByTestId('phone-nav-quick').click()
  const sheet = page.getByTestId('phone-quick-sheet')
  await expect(sheet).toHaveAttribute('data-open', '1')
  const amount = sheet.getByTestId('quick-amount')
  await amount.click()
  const h = await vh(page)
  expect(await bottomOf(sheet)).toBe(h)
  await setKeyboard(page, KB)
  await expect.poll(() => bottomOf(sheet)).toBe(h - KB)
  expect(await bottomOf(sheet.getByTestId('quick-save'))).toBeLessThanOrEqual(h - KB)
  expect(await bottomOf(amount)).toBeLessThanOrEqual(h - KB)
  await expect(page.locator('html')).toHaveAttribute('data-kb', '')
  // Under the sheet the window does not move (the screen's end is the keyboard's only without a sheet).
  expect(await page.getByTestId('phone-shell').evaluate((el) => getComputedStyle(el).paddingBottom)).toBe('0px')
  // The form is typed into above the keyboard and saved.
  await amount.fill('12,50')
  await expect(amount).toHaveValue(/12,50/)
  await setKeyboard(page, 0)
  await expect.poll(() => bottomOf(sheet)).toBe(h)
  await expect(page.locator('html')).not.toHaveAttribute('data-kb', '')
})

test('ekran z polami kwot bez arkusza (Plan miesiąca): ekran kończy się nad klawiaturą, pole z kursorem przewinięte nad nią', async ({ page }) => {
  await connect(page)
  await page.getByTestId('phone-nav-more').click()
  await page.getByTestId('phone-more-month').click()
  const field = page.getByTestId('month-envelope-input').last()
  await field.click()
  const h = await vh(page)
  await setKeyboard(page, KB)
  await expect.poll(() => page.getByTestId('phone-shell').evaluate((el) => getComputedStyle(el).paddingBottom)).toBe(`${KB}px`)
  // The menu at the bottom lies on the keyboard, the field is above both.
  await expect.poll(() => bottomOf(page.getByTestId('phone-nav'))).toBeLessThanOrEqual(h - KB)
  await expect.poll(() => bottomOf(field)).toBeLessThanOrEqual(h - KB)
  await expect(field).toBeFocused()
  await setKeyboard(page, 0)
  await expect.poll(() => page.getByTestId('phone-shell').evaluate((el) => getComputedStyle(el).paddingBottom)).toBe('0px')
})

test('„Rozmiar tekstu” 130 %: cały ekran większy (układ węższy o rozmiar), zostaje po ponownym starcie; 100 % – jak było', async ({ page }) => {
  await connect(page)
  const width = () => page.evaluate(() => window.innerWidth)
  const viewport = page.viewportSize()!.width
  expect(await width()).toBe(viewport)
  await page.getByTestId('phone-nav-more').click()
  await page.getByTestId('phone-nav-settings').click()
  const pick = page.getByTestId('phone-text-size-pick')
  await expect(pick.getByRole('radio')).toHaveText(['100 %', '115 %', '130 %'])
  await expect(pick.getByRole('radio', { name: '100 %' })).toHaveAttribute('aria-checked', 'true')
  await pick.getByRole('radio', { name: '130 %' }).click()
  await expect.poll(width).toBe(Math.round(viewport / 1.3))
  await expect(pick.getByRole('radio', { name: '130 %' })).toHaveAttribute('aria-checked', 'true')
  // Nothing wider than the screen – also the quick entry's rows of the amount and the date (their links wrap).
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  await page.getByTestId('phone-nav-quick').click()
  const sheet = page.getByTestId('phone-quick-sheet')
  await expect(sheet).toHaveAttribute('data-open', '1')
  for (const id of ['quick-amount', 'quick-foreign-open', 'quick-date', 'quick-yesterday', 'quick-save']) {
    const b = (await sheet.getByTestId(id).boundingBox())!
    expect(Math.round(b.x + b.width), id).toBeLessThanOrEqual(await width())
  }
  await sheet.getByTestId('quick-close').click()
  await expect(sheet).not.toHaveAttribute('data-open', '1')
  // Kept on the phone (its own values, not the data folder): the next start has it before the first screen.
  expect(await page.evaluate(() => localStorage.getItem('fi.phone.textSize'))).toBe('1.3')
  expect(srv.drive.files(FOLDER).filter((f) => /textSize/i.test(f))).toEqual([])
  await page.reload()
  await expect(page.getByTestId('phone-shell')).toBeVisible()
  expect(await width()).toBe(Math.round(viewport / 1.3))
  await page.getByTestId('phone-nav-more').click()
  await page.getByTestId('phone-nav-settings').click()
  await page.getByTestId('phone-text-size-pick').getByRole('radio', { name: '100 %' }).click()
  await expect.poll(width).toBe(viewport)
  expect(await page.locator('meta[name="viewport"]').getAttribute('content')).toBe('width=device-width, initial-scale=1, maximum-scale=1, viewport-fit=cover')
})
