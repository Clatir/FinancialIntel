// The phone's start and its folder (G5-1, the review of 1.24.0): a first copy broken off goes on with its screen (H-1, T680), the copy
// gone from the phone's storage is said with „Pobierz ponownie” (T-4, D112 Q10, T682), „Inny folder” has its way back – also
// offline (U-4, T683) – and a double tap on „Wyloguj” never lands on „Inny folder” (U-4, T684).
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

test.beforeEach(async ({ page }) => {
  srv = await startPhoneServer()
  errors = []
  gate = null
  held = null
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
  await expect(page.getByTestId('phone-folder')).toHaveValue(FOLDER)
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
