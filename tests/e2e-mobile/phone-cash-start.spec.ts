// D143 (WAR-2 in a budget started before 1.27.1) on the phone: the Pulpit's one-time proposal „Saldo Gotówki na start:
// 0 zł” is the computer's line over the panels – a finger's targets, the preview as a sheet with „×”, „Ustaw 0 zł” writes
// the cash's opening of 0 zł at the start's day and the answer in fi.json (to OneDrive), once whatever the taps.
import type { Page } from '@playwright/test'
import { expect, test } from './page-errors'
import { addDays } from '../../src/shared/calc/dates'
import { startPhoneServer, seedDrive, zl, type PhoneServer } from './server'

const FOLDER = 'FinancialIntel'
const CLIENT = '0a1b2c3d-1111-2222-3333-444455556666'
const MBANK = '01KDEFACC00000000000000001'
const CASH = '01KDEFACC00000000000000003'
/** The words a phone never says: keys and the mouse. */
const NO_KEYS = /Ctrl|Esc\b|Enter|Shift|Kliknij|kliknij|przeciąg|Przeciąg|dwuklik|Dwuklik|myszk|PPM/

let srv: PhoneServer
let start: string

test.beforeEach(async ({ page }) => {
  srv = await startPhoneServer()
  // A budget started before 1.27.1 came out (`CASH_WIZARD_SINCE`): a fixed day – one counted from today would pass it.
  start = '2026-12-01'
  const atm = (date: string, amount: number) => ({ date, accountId: MBANK, amount: -amount, kind: 'transfer', categoryId: null, counterAccountId: CASH, bothSides: true, counterparty: 'WYPŁATA W BANKOMACIE' })
  seedDrive(srv.drive, FOLDER, {
    settings: (s) => ({ ...s, budget: { ...s.budget, start, initial: { shields: 0, hull: 0, goals: {} } } }),
    records: {
      balances: [{ date: start, accountId: MBANK, kind: 'opening', amount: zl(10000) }],
      transactions: [atm(addDays(start, -40), zl(500)), atm(addDays(start, -10), zl(400))]
    }
  })
  await page.addInitScript((cfg) => {
    window.__FI_PHONE_TEST__ = cfg
  }, { graphBase: `${srv.url}/v1.0`, authority: `${srv.url}/v1.0`, version: '1.28.0-test' })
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

function driveRecords(dir: string): Array<Record<string, unknown>> {
  return srv.drive
    .files(FOLDER)
    .filter((f) => f.startsWith(`${dir}/`))
    .map((f) => JSON.parse(srv.drive.read(`${FOLDER}/${f}`)!) as Record<string, unknown>)
}

/** What a finger would miss: a control under 44 pt in the line or the sheet. */
async function smallTargets(page: Page, roots: string): Promise<string[]> {
  return page.evaluate((sel) => {
    const out: string[] = []
    for (const root of document.querySelectorAll(sel))
      for (const el of root.querySelectorAll<HTMLElement>('button, a[href], select, textarea, input')) {
        const box = el.getBoundingClientRect()
        if (!box.width && !box.height) continue
        if (box.height < 43.5 || box.width < 43.5) out.push(`${el.getAttribute('data-testid') ?? el.textContent} ${Math.round(box.width)}x${Math.round(box.height)}`)
      }
    return out
  }, roots)
}

test('Saldo Gotówki na start na telefonie: linia nad panelami Pulpitu, podgląd w arkuszu, „Ustaw 0 zł” idzie na OneDrive', async ({ page }) => {
  await connect(page)
  const offer = page.getByTestId('bridge-cash-start')
  await expect(offer).toContainText('Gotówka nie ma salda na start')
  await expect(offer).toContainText(/\+900,00\szł/)
  await expect(offer.getByTestId('bridge-cash-start-close')).toHaveAttribute('aria-label', 'Zamknij')
  expect(await smallTargets(page, '[data-testid="bridge-cash-start"]')).toEqual([])

  await offer.getByTestId('bridge-cash-start-show').click()
  const sheet = page.getByTestId('cash-start-dialog')
  await expect(sheet.locator('[data-testid="cash-start-line"][data-label="Pieniądze startu"]')).toContainText(/10\s900,00\szł.*10\s000,00\szł/)
  expect(await sheet.innerText()).not.toMatch(NO_KEYS)
  expect(await smallTargets(page, '[data-testid="cash-start-dialog"]')).toEqual([])
  // A double tap writes once (the second tap before the sheet reads the change).
  await sheet.getByTestId('cash-start-set').evaluate((el: HTMLElement) => {
    el.click()
    el.click()
  })
  await expect(sheet).toHaveCount(0)
  await expect(offer).toHaveCount(0)
  await expect(page.getByTestId('toast').filter({ hasText: 'Saldo Gotówki na start: 0 zł – ustawione' })).toHaveCount(1)
  await expect.poll(() => driveRecords('balances').filter((b) => b.accountId === CASH).map((b) => [b.kind, b.date, b.amount])).toEqual([['opening', start, 0]])
  await expect.poll(() => (JSON.parse(srv.drive.read(`${FOLDER}/fi.json`)!) as { settings: { budget: { cashStart?: string } } }).settings.budget.cashStart).toBe('set')
})

test('telefon bez synchronizacji od otwarcia (kopia sprzed – komputer mógł już ustawić saldo Gotówki): bez propozycji; po przebiegu synchronizacji – jest', async ({ page }) => {
  await connect(page)
  const offer = page.getByTestId('bridge-cash-start')
  await expect(offer).toBeVisible()

  // Opened again without a connection: the Pulpit from the copy on the phone, the proposal not over it.
  srv.drive.offline = true
  await page.reload()
  await expect(page.getByTestId('page-bridge')).toBeVisible()
  await expect(page.getByTestId('phone-sync')).toHaveAttribute('data-state', 'offline', { timeout: 20_000 })
  await expect(page.getByTestId('bridge-energy')).toBeVisible()
  await expect(offer).toHaveCount(0)

  // A run goes through: the copy is of now – the proposal is back.
  srv.drive.offline = false
  await page.getByTestId('phone-nav-more').click()
  await page.getByTestId('phone-nav-settings').click()
  await page.getByTestId('phone-sync-now').click()
  await expect(page.getByTestId('phone-sync')).toHaveAttribute('data-state', 'idle', { timeout: 20_000 })
  await page.getByTestId('phone-nav-bridge').click()
  await expect(offer).toBeVisible()
  expect(driveRecords('balances').filter((b) => b.accountId === CASH)).toEqual([])
})
