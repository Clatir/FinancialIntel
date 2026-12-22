// Machine acceptance TEL-1 / TEL-2 (the phone's „Dodaj ze zrzutu ekranu”, D118 (7), T800–T809): what Chromium can say
// about a big screenshot (an iPhone Pro Max size, its recognition, the page's memory), the limits (side > 8000 px,
// > 25 MB – a message, never a crash) and a real HEIC file (encoded from the synthetic fixture). WebKit, `capacitor://`
// and the iPhone's memory limit are not here – the report says what is left for the device.
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import type { Page } from '@playwright/test'
import { devices } from '@playwright/test'
import { expect, test } from '../e2e-mobile/page-errors'
import { startPhoneServer, seedDrive, type PhoneServer } from '../e2e-mobile/server'

const FOLDER = 'FinancialIntel'
const CLIENT = '0a1b2c3d-1111-2222-3333-444455556666'
const PNG = resolve(__dirname, '../fixtures/zrzuty/xtb-ciemny.png')
const HEIC = resolve(__dirname, 'tel-fixtures/xtb-ciemny.heic')

// Runnable under the Electron lab's config too: the phone's device and browser set here.
test.use({ ...devices['iPhone 13'], viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, locale: 'pl-PL', timezoneId: 'Europe/Warsaw' })

let srv: PhoneServer

test.beforeEach(async ({ page }) => {
  srv = await startPhoneServer()
  seedDrive(srv.drive, FOLDER, {})
  await page.addInitScript((cfg) => {
    ;(window as unknown as { __FI_PHONE_TEST__: unknown }).__FI_PHONE_TEST__ = cfg
  }, { graphBase: `${srv.url}/v1.0`, authority: `${srv.url}/v1.0`, version: '1.26.0-odbior' })
})

test.afterEach(async () => {
  await srv.close()
})

async function openScreen(page: Page): Promise<void> {
  await page.goto(`${srv.url}/index.html`)
  await page.getByTestId('phone-client-id').fill(CLIENT)
  await page.getByTestId('phone-signin').click()
  await page.getByTestId('phone-folder-connect').click()
  await expect(page.getByTestId('page-bridge')).toBeVisible()
  await page.getByTestId('phone-nav-more').click()
  await page.getByTestId('phone-more-screenshot').click()
  await expect(page.getByTestId('phone-screenshot')).toBeVisible()
}

/** A PNG drawn in the page: the fixture scaled `scale` times and repeated `tiles` times down, `height` cut/padded. */
async function bigPng(page: Page, scale: number, tiles: number, height?: number): Promise<Buffer> {
  const src = `data:image/png;base64,${readFileSync(PNG).toString('base64')}`
  const b64 = await page.evaluate(
    async ({ src, scale, tiles, height }) => {
      const img = new Image()
      img.src = src
      await img.decode()
      const w = img.width * scale
      const h = img.height * scale
      const c = document.createElement('canvas')
      c.width = w
      c.height = height ?? h * tiles
      const ctx = c.getContext('2d')!
      ctx.fillStyle = '#000'
      ctx.fillRect(0, 0, c.width, c.height)
      ctx.imageSmoothingEnabled = true
      for (let i = 0; i < tiles; i++) ctx.drawImage(img, 0, i * h, w, h)
      const blob: Blob = await new Promise((r) => c.toBlob((b) => r(b!), 'image/png'))
      const bytes = new Uint8Array(await blob.arrayBuffer())
      let s = ''
      for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
      return btoa(s)
    },
    { src, scale, tiles, height }
  )
  return Buffer.from(b64, 'base64')
}

/** The page's JS heap now (CDP, Chromium only) in MB – the worker's WebAssembly memory is not in it. */
async function heapMb(page: Page): Promise<number> {
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Performance.enable')
  const { metrics } = await cdp.send('Performance.getMetrics')
  await cdp.detach()
  return Math.round((metrics.find((m) => m.name === 'JSHeapUsedSize')?.value ?? 0) / 1024 / 1024)
}

test('TEL-1: zrzut wielkości iPhone’a Pro Max (1266×2844) rozpoznany; za długi (9000 px) i za ciężki (26 MB) – komunikat, bez awarii', async ({ page }) => {
  await openScreen(page)
  const before = await heapMb(page)

  // 1266 × 2844 px (an iPhone 15/16 Pro Max screenshot is 1290 × 2796): the XTB list three times bigger, twice down.
  const big = await bigPng(page, 3, 2)
  const t0 = Date.now()
  await page.getByTestId('phone-screenshot-input').setInputFiles({ name: 'IMG_1001.PNG', mimeType: 'image/png', buffer: big })
  await expect(page.getByTestId('screen-review')).toBeVisible({ timeout: 180_000 })
  const seconds = Math.round((Date.now() - t0) / 100) / 10
  const rows = await page.getByTestId('screen-row').count()
  const summary = await page.getByTestId('screen-summary').innerText()
  const after = await heapMb(page)
  console.log(`TEL-1 duży zrzut: ${big.length} B, ${seconds} s, wierszy ${rows}, „${summary}”, sterta strony ${before} → ${after} MB`)
  expect(rows).toBeGreaterThanOrEqual(6)
  await page.screenshot({ path: '/tmp/fi-odbior/tel/TEL-1-duzy-zrzut.png', animations: 'disabled' })
  await page.getByTestId('screen-discard').click()
  await expect(page.getByTestId('screen-review')).toHaveCount(0)

  // Longer than 8000 px (a scrolled „long screenshot”): refused with its reason.
  const tall = await bigPng(page, 3, 1, 9000)
  await page.getByTestId('phone-screenshot-input').setInputFiles({ name: 'dlugi.png', mimeType: 'image/png', buffer: tall })
  await expect(page.getByTestId('screen-error')).toContainText('Obraz jest za duży (1266 × 9000 px) – najwyżej 8000 px na bok.')
  console.log(`TEL-1 za długi: „${await page.getByTestId('screen-error').innerText()}”`)
  await page.getByTestId('screen-error-close').click()

  // Over 25 MB: refused before it is decoded.
  const heavy = Buffer.alloc(26 * 1024 * 1024, 7)
  await page.getByTestId('phone-screenshot-input').setInputFiles({ name: 'ciezki.png', mimeType: 'image/png', buffer: heavy })
  await expect(page.getByTestId('screen-error')).toContainText('Obraz jest za duży (26 MB) – najwyżej 25 MB.')
  console.log(`TEL-1 za ciężki: „${await page.getByTestId('screen-error').innerText()}”`)
  await page.getByTestId('screen-error-close').click()

  // After all that the screen still reads the ordinary screenshot (the worker alive, nothing stuck).
  await page.getByTestId('phone-screenshot-input').setInputFiles(PNG)
  await expect(page.getByTestId('screen-review')).toBeVisible({ timeout: 120_000 })
  await expect(page.getByTestId('screen-row')).toHaveCount(6)
})

test('TEL-2: prawdziwy plik HEIC w Chromium – komunikat z nazwą formatu i „×”, potem zwykły PNG działa', async ({ page }) => {
  await openScreen(page)
  const accept = await page.getByTestId('phone-screenshot-input').getAttribute('accept')
  console.log(`TEL-2 accept pola: ${accept}`)
  await page.getByTestId('phone-screenshot-input').setInputFiles({ name: 'IMG_2002.HEIC', mimeType: 'image/heic', buffer: readFileSync(HEIC) })
  const error = page.getByTestId('screen-error')
  await expect(error).toContainText('Nie udało się odczytać obrazu')
  await expect(error).toContainText('HEIC')
  console.log(`TEL-2 komunikat: „${await error.innerText()}”`)
  await page.screenshot({ path: '/tmp/fi-odbior/tel/TEL-2-heic.png', animations: 'disabled' })
  await page.getByTestId('screen-error-close').click()
  await expect(error).toHaveCount(0)
  await page.getByTestId('phone-screenshot-input').setInputFiles(PNG)
  await expect(page.getByTestId('screen-review')).toBeVisible({ timeout: 120_000 })
  await expect(page.getByTestId('screen-row')).toHaveCount(6)
})
