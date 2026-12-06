// U-1 (review of 1.24.0, T620): the quick entry's sheet is mounted all the time on the phone (`Shell.tsx` – `QuickSheet`)
// and keeps a draft closed with „×” (T582). Its keys (Enter saves, Esc closes, Alt+P / Alt+I) are its own only while the
// sheet is open: an Enter in another screen's field never saves the hidden draft, an Esc there is the field's own.
import { expect, test, type Page } from '@playwright/test'
import { addMonths, warsawNow } from '../../src/shared/calc/dates'
import { startPhoneServer, seedDrive, zl, type PhoneServer } from './server'

const FOLDER = 'FinancialIntel'
const CLIENT = '0a1b2c3d-1111-2222-3333-444455556666'
const ACC = '01KDEFACC00000000000000001'
const GROCERIES = '01KDEFCAT00000000000000101'

let srv: PhoneServer

test.beforeEach(async ({ page }) => {
  srv = await startPhoneServer()
  const { month } = warsawNow()
  const start = `${addMonths(month, -1)}-01`
  seedDrive(srv.drive, FOLDER, {
    // No quiet hours: the suite may run at night (the quick entry would ask for a note and a confirmation – and an Enter
    // refused by them would let the first test pass for the wrong reason).
    settings: (s) => ({ ...s, shipName: 'Sokół', budget: { ...s.budget, start }, orders: { ...s.orders, quietHours: { from: '00:00', to: '00:00' } } }),
    records: {
      balances: [{ date: start, accountId: ACC, kind: 'opening', amount: zl(5000) }],
      transactions: [{ date: start, accountId: ACC, amount: -zl(42.5), categoryId: GROCERIES, counterparty: 'Biedronka' }]
    }
  })
  await page.addInitScript((cfg) => {
    window.__FI_PHONE_TEST__ = cfg
  }, { graphBase: `${srv.url}/v1.0`, authority: `${srv.url}/v1.0`, version: '1.24.1-test' })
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
  await expect(page.getByTestId('page-bridge')).toBeVisible()
}

const driveTransactions = (): Array<Record<string, unknown>> =>
  srv.drive
    .files(FOLDER)
    .filter((f) => f.startsWith('transactions/'))
    .map((f) => JSON.parse(srv.drive.read(`${FOLDER}/${f}`)!) as Record<string, unknown>)

test('U-1: Enter w wyszukiwarce Operacji nie zapisuje szkicu zamkniętego „×”; w otwartym arkuszu Enter go zapisuje', async ({ page }) => {
  await connect(page)
  const before = driveTransactions().length
  // A quick entry begun and closed with „×”: the draft stays for the next opening (T582).
  await page.getByTestId('phone-nav-quick').click()
  const sheet = page.getByTestId('phone-quick-sheet')
  await expect(sheet).toHaveAttribute('data-open', '1')
  await sheet.getByTestId('quick-amount').fill('45')
  await sheet.getByTestId('quick-counterparty').fill('Żabka')
  await sheet.getByTestId('quick-close').click()
  await expect(sheet).not.toHaveAttribute('data-open', '1')

  // Every toast shown from now on (one may come and go between two reads).
  await page.evaluate(() => {
    const w = window as unknown as { __seenToasts: string[] }
    w.__seenToasts = []
    new MutationObserver(() => {
      for (const t of document.querySelectorAll('[data-testid="toast"]')) {
        const text = t.textContent ?? ''
        if (!w.__seenToasts.includes(text)) w.__seenToasts.push(text)
      }
    }).observe(document.body, { childList: true, subtree: true, characterData: true })
  })
  const seenToasts = () => page.evaluate(() => (window as unknown as { __seenToasts: string[] }).__seenToasts)

  // Operacje: a search and the keyboard's „Szukaj” (Enter) – the search's, nothing saved.
  await page.getByTestId('phone-nav-operations').click()
  const search = page.getByTestId('operations-search')
  await search.fill('lidl')
  await search.press('Enter')
  await expect(search).toHaveValue('lidl')
  // Nothing to wait for when nothing happens: the hidden save (before T620) went at once – on the drive within a moment,
  // with its toast „Szybki wpis: Żabka.”.
  await page.waitForTimeout(1500)
  expect((await seenToasts()).filter((t) => t.includes('Szybki wpis'))).toEqual([])
  expect(driveTransactions().length).toBe(before)

  // The sheet opened again: the draft is still there, and the sheet's own Enter saves it – once.
  await page.getByTestId('phone-nav-quick').click()
  await expect(sheet).toHaveAttribute('data-open', '1')
  await expect(sheet.getByTestId('quick-amount')).toHaveValue('45,00')
  await expect(sheet.getByTestId('quick-counterparty')).toHaveValue('Żabka')
  await sheet.getByTestId('quick-amount').press('Enter')
  await expect(sheet).not.toHaveAttribute('data-open', '1')
  await expect.poll(() => driveTransactions().filter((t) => t.counterparty === 'Żabka').map((t) => t.amount), { timeout: 20_000 }).toEqual([-zl(45)])
  expect(driveTransactions().length).toBe(before + 1)
})

test('U-1: Esc w polu ekranu przy zamkniętym arkuszu cofa wpis pola; w otwartym arkuszu zamyka arkusz', async ({ page }) => {
  await connect(page)
  // Ustawienia → Okręt: Esc takes the typed name back (the field's own Esc), never applies it.
  await page.getByTestId('phone-nav-more').click()
  await page.getByTestId('phone-more-budget-settings').click()
  const name = page.getByTestId('ship-name-input')
  await expect(name).toHaveValue('Sokół')
  await name.fill('Jastrząb')
  await name.press('Escape')
  await expect(name).toHaveValue('Sokół')

  // The sheet open: Esc is its „×” – closed, the draft kept.
  await page.getByTestId('phone-nav-quick').click()
  const sheet = page.getByTestId('phone-quick-sheet')
  await expect(sheet).toHaveAttribute('data-open', '1')
  await sheet.getByTestId('quick-amount').fill('12')
  await sheet.getByTestId('quick-amount').press('Escape')
  await expect(sheet).not.toHaveAttribute('data-open', '1')
  await page.getByTestId('phone-nav-quick').click()
  await expect(sheet.getByTestId('quick-amount')).toHaveValue('12,00')
  // The name typed and taken back never reached the folder.
  expect((JSON.parse(srv.drive.read(`${FOLDER}/fi.json`)!) as { settings: { shipName: string } }).settings.shipName).toBe('Sokół')
})
