// The phone's start and its folder (G5-1, the review of 1.24.0): a first copy broken off goes on with its screen (H-1, T680), the copy
// gone from the phone's storage is said with „Pobierz ponownie” (T-4, D112 Q10, T682), „Inny folder” has its way back – also
// offline (U-4, T683) – and a double tap on „Wyloguj” never lands on „Inny folder” (U-4, T684). The review R1 of G5: the folder's field
// named „Folder danych na OneDrive”; a first copy OneDrive asked to wait – „Spróbuj ponownie” off with the wait's end beside it. R2: the
// end said is of the page's clock at the failure; at the end the copy goes on by itself.
import type { Page } from '@playwright/test'
import { expect, test } from './page-errors'
import { addMonths, warsawNow } from '../../src/shared/calc/dates'
import type { Http, HttpRequest } from '../../src/mobile/sync/http'
import { startPhoneServer, seedDrive, zl, type PhoneServer } from './server'

const FOLDER = 'FinancialIntel'
const CLIENT = '0a1b2c3d-1111-2222-3333-444455556666'
const ACC = '01KDEFACC00000000000000001'
const GROCERIES = '01KDEFCAT00000000000000101'

let srv: PhoneServer
let errors: string[]
/**
 * The download of one file (`held` – its OneDrive id) waits for it: OneDrive slow, the copy not done. One request only – the browser's
 * few connections to the test's one server stay free for the page itself (a reload, its fonts).
 */
let gate: Promise<void> | null
let held: string | null
/** The next delta request answered 429 with this `Retry-After` (s) – OneDrive limiting the requests; null – none. */
let throttle: number | null

test.beforeEach(async ({ page }) => {
  srv = await startPhoneServer()
  errors = []
  gate = null
  held = null
  throttle = null
  const { month } = warsawNow()
  const start = `${addMonths(month, -1)}-01`
  seedDrive(srv.drive, FOLDER, {
    settings: (s) => ({ ...s, shipName: 'Sokół', budget: { ...s.budget, start } }),
    records: {
      balances: [{ date: start, accountId: ACC, kind: 'opening', amount: zl(20000) }],
      transactions: Array.from({ length: 6 }, (_, i) => ({ date: start, accountId: ACC, amount: -zl(10 + i), categoryId: GROCERIES, counterparty: `Sklep ${i}` }))
    }
  })
  const real = srv.drive.http
  ;(srv.drive as unknown as { http: Http }).http = async (req: HttpRequest) => {
    if (gate && held && req.url.includes(`/__download/${held}?`)) await gate
    if (throttle != null && /\/delta/.test(req.url)) {
      const after = throttle
      throttle = null
      return { status: 429, headers: { 'content-type': 'application/json', 'retry-after': String(after) }, json: { error: { code: 'activityLimitReached', message: 'Zbyt wiele zapytań.' } } }
    }
    return real(req)
  }
  await page.addInitScript((cfg) => {
    window.__FI_PHONE_TEST__ = cfg
  }, { graphBase: `${srv.url}/v1.0`, authority: `${srv.url}/v1.0`, version: '1.24.5-test' })
  page.on('pageerror', (e) => errors.push(String(e)))
})

test.afterEach(async () => {
  gate = null
  await srv.close()
  expect(errors).toEqual([])
})

async function signIn(page: Page): Promise<void> {
  await page.goto(`${srv.url}/index.html`)
  await page.getByTestId('phone-client-id').fill(CLIENT)
  await page.getByTestId('phone-signin').click()
  // Named for a screen reader (review R1 of G5).
  await expect(page.getByRole('textbox', { name: 'Folder danych na OneDrive' })).toHaveValue(FOLDER)
}

async function connect(page: Page): Promise<void> {
  await signIn(page)
  await page.getByTestId('phone-folder-connect').click()
  await expect(page.getByTestId('page-bridge')).toBeVisible()
}

async function openSettings(page: Page): Promise<void> {
  await page.getByTestId('phone-nav-more').click()
  await page.getByTestId('phone-nav-settings').click()
}

test('H-1: aplikacja zamknięta w trakcie pierwszej kopii – po ponownym otwarciu ekran pobierania z postępem, nie pusta strona', async ({ page }) => {
  await signIn(page)
  let open!: () => void
  gate = new Promise<void>((r) => (open = r))
  held = srv.drive.find(`${FOLDER}/fi.json`)!.id
  await page.getByTestId('phone-folder-connect').click()
  await expect(page.getByTestId('phone-first-sync')).toBeVisible()
  // iOS ends the app mid-copy; at the next start OneDrive is slow (fi.json does not come – the copy cannot end).
  await page.reload()
  await expect(page.getByTestId('phone-first-sync')).toBeVisible()
  await expect(page.getByTestId('phone-first-sync-count')).toHaveText(/^\d+ z \d+ plików$/)
  await expect(page.getByText('Pierwsza kopia folderu')).toBeVisible()
  open()
  gate = null
  await expect(page.getByTestId('page-bridge')).toBeVisible({ timeout: 30_000 })
})

test('T-4 (D112 Q10): kopia zniknęła z pamięci telefonu – komunikat i „Pobierz ponownie”, potem Mostek', async ({ page }) => {
  await connect(page)
  await expect(page.getByTestId('phone-sync')).toHaveAttribute('data-pending', '0', { timeout: 20_000 })
  // iOS clears the web app's storage (IndexedDB) – the phone's values stay.
  await page.addInitScript(() => {
    if (sessionStorage.getItem('fi-test-cleared')) return
    sessionStorage.setItem('fi-test-cleared', '1')
    indexedDB.deleteDatabase('fi-phone')
  })
  await page.reload()
  const gone = page.getByTestId('phone-copy-gone')
  await expect(gone).toContainText('Kopia folderu „FinancialIntel” zniknęła z pamięci telefonu')
  await expect(page.getByRole('heading', { name: 'Kopia folderu zniknęła' })).toBeVisible()
  await expect(page.getByTestId('phone-signout')).toBeVisible()
  await page.getByRole('button', { name: 'Pobierz ponownie' }).click()
  await expect(page.getByTestId('page-bridge')).toBeVisible({ timeout: 30_000 })
  await expect(page.getByTestId('phone-ship')).toContainText('Sokół')
})

test('U-4: podwójne dotknięcie „Wyloguj” nie trafia w „Inny folder”; „Inny folder” ma „Wróć” (także bez sieci)', async ({ page }) => {
  await connect(page)
  await openSettings(page)
  const out = page.getByTestId('phone-signout')
  await out.scrollIntoViewIfNeeded()
  const box = (await out.boundingBox())!
  // A finger's double tap on the right half of „Wyloguj”: the second tap lands where „Wyloguj” was.
  await page.mouse.click(box.x + box.width * 0.7, box.y + box.height / 2)
  await page.mouse.click(box.x + box.width * 0.7, box.y + box.height / 2)
  await expect(page.getByTestId('phone-signout-confirm')).toHaveText('Wyloguj – kopia folderu zniknie z telefonu')
  await expect(page.getByTestId('phone-settings')).toBeVisible()
  await expect(page.getByTestId('phone-folder')).toHaveCount(0)
  // „Inny folder” and „Wyloguj” kept their places and sizes while the question is asked.
  const other = page.getByRole('button', { name: 'Inny folder' })
  expect((await other.boundingBox())!.x + (await other.boundingBox())!.width).toBeLessThanOrEqual(box.x)
  expect(await out.boundingBox()).toEqual(box)
  await expect(out).toBeDisabled()
  await page.getByTestId('phone-signout-cancel').click()
  await expect(page.getByTestId('phone-signout-confirm')).toHaveCount(0)
  await expect(out).toBeEnabled()

  await other.click()
  await expect(page.getByTestId('phone-folder')).toBeVisible()
  const back = page.getByTestId('phone-folder-back')
  await expect(back).toHaveText('Wróć')
  // No network: „Połącz z folderem” fails – the way back stays.
  srv.drive.offline = true
  await page.getByTestId('phone-folder-connect').click()
  await expect(page.getByTestId('phone-message')).toContainText('Brak połączenia')
  await back.click()
  await expect(page.getByTestId('phone-settings')).toBeVisible()
  await expect(page.getByTestId('phone-sync-state')).toBeVisible()
  srv.drive.offline = false
})

test('przegląd R1 G5: pierwsza kopia – OneDrive prosi o przerwę (429, Retry-After): „Spróbuj ponownie” nieaktywny z godziną obok, po niej pobiera', async ({ page }) => {
  await page.clock.install()
  await signIn(page)
  throttle = 270
  // The wait's end said is of the page's clock when the copy failed (review R2 of G5 – not of the test's start: signing in takes seconds):
  // the failure between these two readings – the time said, rounded up to the full minute, is one of theirs.
  const pageNow = () => page.evaluate(() => Date.now())
  const said = (at: number) => `OneDrive prosi o przerwę – spróbuj po ${warsawNow(new Date(Math.ceil((at + 270_000) / 60_000) * 60_000)).time}.`
  const before = await pageNow()
  await page.getByTestId('phone-folder-connect').click()
  await expect(page.getByRole('heading', { name: 'Pobieranie przerwane' })).toBeVisible()
  const after = await pageNow()
  const retry = page.getByTestId('phone-retry')
  const wait = page.getByTestId('phone-retry-wait')
  await expect(retry).toBeDisabled()
  const texts = [...new Set([said(before), said(after)])]
  await expect(wait).toHaveText(texts.length === 1 ? texts[0]! : new RegExp(`^(${texts.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})$`))
  await expect(retry).toHaveAttribute('aria-describedby', 'phone-retry-wait')
  // The wait over: the copy goes on by itself (review R2 of G5 – its screen says so; no return to the app, no network event). It meets no
  // network now – its own failure says that, the button on, the wait's reason gone; the button goes on with it.
  srv.drive.offline = true
  await page.clock.fastForward(after + 270_000 - (await pageNow()) + 1_000)
  await expect(page.getByTestId('phone-message')).toContainText('Brak połączenia')
  await expect(retry).toBeEnabled()
  await expect(wait).toHaveCount(0)
  srv.drive.offline = false
  await retry.click()
  await expect(page.getByTestId('page-bridge')).toBeVisible({ timeout: 30_000 })
})
