// 1.24.5 (G5-3, D112 Q8 / Q9): the phone's screens of the review after 1.24.0 – X-1 the bar of the ticked operations in one
// line, its fields in a sheet from the bottom (the list stays in sight on a small iPhone, also at 130 % text); X-2 the quiet
// hours' refusal in the quick entry said in full, the log's field and its confirmation scrolled into sight; U-3 / X-3 no
// words of a keyboard on the phone (the quick entry, Radar, the hidden amounts' toast) and „Zapisz i następny” as a button
// of the sheet's footer; U-7 the names and roles a screen reader says (switches, time fields, „zł”, the sheets as dialogs).
// After `npm run build:mobile:e2e`.
import type { Page } from '@playwright/test'
import { expect, test } from './page-errors'
import { addMonths, warsawNow } from '../../src/shared/calc/dates'
import { startPhoneServer, seedDrive, zl, type PhoneServer } from './server'
import { pickCategory } from '../e2e/forms'

const FOLDER = 'FinancialIntel'
const CLIENT = '0a1b2c3d-1111-2222-3333-444455556666'
const MBANK = '01KDEFACC00000000000000001'
const FOOD = '01KDEFCAT00000000000000100'
/** The words a phone never says: keys and the mouse (as `phone-id.spec.ts`). */
const NO_KEYS = /Ctrl|Esc\b|Enter|Shift|Alt\+|Kliknij|kliknij|przeciąg|Przeciąg|dwuklik|Dwuklik|myszk|PPM/
/** The list's card (`PhoneOperations.tsx` `CARD`). */
const CARD = 58

let srv: PhoneServer
let today: string

/** The instant of `hhmm` today in Warsaw (the zone's offset of the day). */
function warsawAt(date: string, hhmm: string): Date {
  for (const offset of ['+01:00', '+02:00']) {
    const at = new Date(`${date}T${hhmm}:00${offset}`)
    const w = warsawNow(at)
    if (w.date === date && w.time === hhmm) return at
  }
  throw new Error(`no ${hhmm} on ${date} in Warsaw`)
}

test.beforeEach(async ({ page }) => {
  srv = await startPhoneServer()
  ;({ date: today } = warsawNow())
  const { month } = warsawNow()
  seedDrive(srv.drive, FOLDER, {
    settings: (s) => ({ ...s, shipName: 'Sokół', budget: { ...s.budget, start: `${addMonths(month, -1)}-01` } }),
    records: {
      balances: [{ date: `${addMonths(month, -1)}-01`, accountId: MBANK, kind: 'opening', amount: zl(5000) }],
      months: [{ month, salary: zl(4000), envelopes: { [FOOD]: zl(1500) } }],
      // A day's receipts: more cards than a small screen holds.
      transactions: Array.from({ length: 12 }, (_, n) => ({ date: today, accountId: MBANK, amount: -zl(10 + n), counterparty: `Sklep ${String(n + 1).padStart(2, '0')}` }))
    }
  })
  await page.addInitScript((cfg) => {
    window.__FI_PHONE_TEST__ = cfg
  }, { graphBase: `${srv.url}/v1.0`, authority: `${srv.url}/v1.0`, version: '1.24.5-test' })
})

test.afterEach(async () => {
  await srv.close()
})

async function connect(page: Page, hhmm: string, textSize?: number): Promise<void> {
  // A fixed hour (never the CI's own): the evening's report and the quiet hours depend on it.
  await page.clock.install({ time: warsawAt(today, hhmm) })
  if (textSize) await page.addInitScript((v) => localStorage.setItem('fi.phone.textSize', String(v)), textSize)
  await page.goto(`${srv.url}/index.html`)
  await page.getByTestId('phone-client-id').fill(CLIENT)
  await page.getByTestId('phone-signin').click()
  await page.getByTestId('phone-folder-connect').click()
  await expect(page.getByTestId('page-bridge')).toBeVisible()
}

/** The height of the list of Operacje in sight (its box, the screen's bottom menu and the bar under it apart). */
const listHeight = async (page: Page) => (await page.getByTestId('operations-list').boundingBox())!.height

function driveTransactions(): Array<Record<string, unknown>> {
  return srv.drive
    .files(FOLDER)
    .filter((f) => f.startsWith('transactions/'))
    .map((f) => JSON.parse(srv.drive.read(`${FOLDER}/${f}`)!) as Record<string, unknown>)
}

test.describe('375×667', () => {
  // The screen too (T849): in Playwright 1.66 (not 1.63) a viewport alone keeps the device's screen (iPhone 13: 390 × 844), and
  // „Rozmiar tekstu” sizes the page from `screen.width` (`textSize.ts`) – an iPhone SE's screen is 375 wide.
  test.use({ viewport: { width: 375, height: 667 }, screen: { width: 375, height: 667 } })

  test('X-1: „Zaznacz” – pasek zaznaczonych w jednej linii, zmiany w arkuszu od dołu; lista widoczna (≥ 3 karty)', async ({ page }) => {
    await connect(page, '12:00')
    await page.getByTestId('phone-nav-operations').click()
    await expect(page.getByTestId('operation-row')).toHaveCount(12)
    await page.getByTestId('phone-operations-pick').click()
    await page.getByTestId('operation-row').first().click()
    await expect(page.locator('[data-testid="operation-row"][data-ticked="1"]')).toHaveCount(1)
    const bar = page.getByTestId('phone-bulk')
    await expect(bar).toBeVisible()
    await expect(bar.getByTestId('phone-bulk-count')).toHaveText(/^Zaznaczone: 1 · −\d+,\d\d zł$/)
    // One line (a 44 pt button and its padding): the count and „Zmień…”, no fields of the computer's bar.
    expect((await bar.boundingBox())!.height).toBeLessThanOrEqual(60)
    await expect(bar.getByTestId('operations-bulk-category')).toHaveCount(0)
    expect(await listHeight(page)).toBeGreaterThanOrEqual(3 * CARD)
    // Another operation ticked on the list in sight.
    await page.getByTestId('operation-row').nth(2).click()
    await expect(bar.getByTestId('phone-bulk-count')).toHaveText(/^Zaznaczone: 2 · /)

    // „Zmień…”: the fields in a sheet from the bottom; the category set to both – the ticks done (as on a computer), the
    // sheet and the bar go.
    await bar.getByTestId('phone-bulk-open').click()
    const sheet = page.getByTestId('phone-bulk-sheet')
    await expect(sheet.getByRole('dialog')).toBeVisible()
    await expect(sheet.getByTestId('operations-bulk-count')).toContainText('Zaznaczone: 2')
    await pickCategory(sheet, 'operations-bulk-category', FOOD)
    await sheet.getByTestId('operations-bulk-apply').click()
    await expect.poll(() => driveTransactions().filter((t) => t.categoryId === FOOD).length, { timeout: 20_000 }).toBe(2)
    await expect(sheet).toHaveCount(0)
    await expect(bar).toHaveCount(0)
    // „×” closes the sheet, the ticks stay; „Odznacz” in it – nothing ticked, the sheet and the bar go.
    await page.getByTestId('operation-row').nth(1).click()
    await bar.getByTestId('phone-bulk-open').click()
    await sheet.getByTestId('phone-bulk-sheet-close').click()
    await expect(sheet).toHaveCount(0)
    await expect(bar.getByTestId('phone-bulk-count')).toHaveText(/^Zaznaczone: 1 · /)
    await bar.getByTestId('phone-bulk-open').click()
    await sheet.getByTestId('operations-bulk-clear').click()
    await expect(sheet).toHaveCount(0)
    await expect(bar).toHaveCount(0)
  })

  test('X-1: przy tekście 130 % lista z zaznaczonymi zostaje widoczna (≥ 2 karty)', async ({ page }) => {
    await connect(page, '12:00', 1.3)
    await page.getByTestId('phone-nav-operations').click()
    await page.getByTestId('phone-operations-pick').click()
    await page.getByTestId('operation-row').first().click()
    await expect(page.getByTestId('phone-bulk-count')).toBeVisible()
    expect(await listHeight(page)).toBeGreaterThanOrEqual(2 * CARD)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  })

  test('X-2: cisza nocna – wpis bez godziny zapisuje się bez pytania; godzina wpisana ręcznie: odmowa w całości, pole notatki i potwierdzenie przewinięte do widoku', async ({ page }) => {
    await connect(page, '01:00')
    await page.getByTestId('phone-nav-quick').click()
    const sheet = page.getByTestId('phone-quick-sheet')
    await expect(sheet).toHaveAttribute('data-open', '1')
    // D167 P1: a purchase of the day written at night.
    await sheet.getByTestId('quick-when').click()
    await expect(sheet.getByTestId('quick-time')).toHaveValue('')
    await sheet.getByTestId('quick-amount').fill('11,20')
    await sheet.getByTestId('quick-counterparty').fill('Piekarnia')
    await sheet.getByTestId('quick-save').click()
    await expect(sheet).not.toHaveAttribute('data-open', '1')
    await expect.poll(() => driveTransactions().filter((t) => t.counterparty === 'Piekarnia').map((t) => [t.time, t.logNote]), { timeout: 20_000 }).toEqual([[null, '']])

    await page.getByTestId('phone-nav-quick').click()
    await expect(sheet).toHaveAttribute('data-open', '1')
    await sheet.getByTestId('quick-amount').fill('23,40')
    await sheet.getByTestId('quick-counterparty').fill('Żabka')
    await sheet.getByTestId('quick-when').click()
    await sheet.getByTestId('quick-time').fill('00:50')
    await sheet.getByTestId('quick-save').click()
    const message = sheet.getByTestId('quick-message')
    await expect(message).toHaveAttribute('data-kind', 'refusal')
    await expect(message).toContainText('Cisza nocna: potwierdź zakup i wpisz krótko, dlaczego teraz.')
    // Not cut: the whole sentence in its lines.
    expect(await message.evaluate((el) => el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight + 1)).toBe(true)
    await expect(sheet.getByTestId('quick-log-note')).toBeInViewport({ ratio: 1 })
    await expect(sheet.getByTestId('quick-night-ok')).toBeInViewport({ ratio: 1 })
    await expect(sheet.getByTestId('quick-log-note')).toBeFocused()
    await sheet.getByTestId('quick-log-note').fill('nocny sklep')
    await sheet.getByTestId('quick-night-ok').check()
    await sheet.getByTestId('quick-save').click()
    await expect(sheet).not.toHaveAttribute('data-open', '1')
    await expect.poll(() => driveTransactions().filter((t) => t.counterparty === 'Żabka').length, { timeout: 20_000 }).toBe(1)
  })
})

test('U-3 / X-3: szybki wpis bez słów klawiatury; „Zapisz i następny” w stopce – zapis, arkusz zostaje na kolejny', async ({ page }) => {
  await connect(page, '12:00')
  await page.getByTestId('phone-nav-quick').click()
  const sheet = page.getByTestId('phone-quick-sheet')
  await expect(sheet).toHaveAttribute('data-open', '1')
  // Over the log's threshold: „Plan czy impuls?” without its keys.
  await sheet.getByTestId('quick-amount').fill('250')
  await sheet.getByTestId('quick-counterparty').fill('Sklep A')
  await expect(sheet.getByTestId('quick-impulse')).toBeVisible()
  expect(await sheet.innerText()).not.toMatch(NO_KEYS)
  await expect(sheet.getByTestId('quick-close')).toHaveAccessibleName('Zamknij')
  await expect(sheet.getByTestId('quick-close')).not.toHaveAttribute('title', /Esc/)
  await sheet.getByRole('radio', { name: 'plan' }).click()
  await sheet.getByTestId('quick-save-next').click()
  await expect(sheet.getByTestId('quick-message')).toContainText('Dopisano: 1')
  await expect(sheet).toHaveAttribute('data-open', '1')
  await expect(sheet.getByTestId('quick-amount')).toBeFocused()
  await sheet.getByTestId('quick-amount').fill('12')
  await sheet.getByTestId('quick-counterparty').fill('Sklep B')
  await sheet.getByTestId('quick-save').click()
  await expect(sheet).not.toHaveAttribute('data-open', '1')
  await expect.poll(() => driveTransactions().filter((t) => String(t.counterparty).startsWith('Sklep ')).map((t) => t.counterparty).filter((c) => c === 'Sklep A' || c === 'Sklep B').sort(), { timeout: 20_000 }).toEqual(['Sklep A', 'Sklep B'])
})

test('U-3 / X-3: Radar (lista i kalendarz) i dymek „Ukryj kwoty” bez słów klawiatury', async ({ page }) => {
  await connect(page, '12:00')
  await page.getByTestId('phone-hide-amounts').click()
  await expect(page.getByTestId('toast').first()).toContainText('Kwoty ukryte')
  expect(await page.getByTestId('toast').first().innerText()).not.toMatch(NO_KEYS)
  await page.getByTestId('phone-nav-more').click()
  await page.getByTestId('phone-more-radar').click()
  await expect(page.getByTestId('page-radar')).toBeVisible()
  expect(await page.getByTestId('page-radar').innerText()).not.toMatch(NO_KEYS)
  await page.getByRole('radio', { name: 'kalendarz' }).click()
  // A month without a day chosen says how to choose one.
  await page.getByTestId('radar-calendar-next').click()
  await expect(page.getByTestId('radar-calendar')).toContainText('Dotknij dnia')
  expect(await page.getByTestId('page-radar').innerText()).not.toMatch(NO_KEYS)
})

test('U-7: przełączniki, pola godziny i „zł” z nazwą; arkusze filtrów i szybkiego wpisu to okna', async ({ page }) => {
  await connect(page, '12:00')
  await expect(page.getByRole('button', { name: 'Ukryj kwoty' })).toHaveAttribute('aria-pressed', 'false')
  await page.getByTestId('phone-nav-more').click()
  await page.getByTestId('phone-nav-settings').click()
  await expect(page.getByRole('switch', { name: /Wieczorne dopisanie/ })).toHaveCount(1)
  for (const name of ['Ukryj kwoty', 'Ukrywaj kwoty przy starcie', 'Poranne podsumowanie dnia', 'Płatności i opłaty z Nadchodzących', 'Raty pożyczek', 'Pozycje planowane (wydatki i terminy)', 'Przekroczenia i koniec przydziału na dziś']) {
    await expect(page.getByRole('switch', { name, exact: true })).toHaveCount(1)
  }
  await expect(page.getByTestId('phone-notify-evening-time')).toHaveAccessibleName('Godzina wieczornego dopisania')
  await expect(page.getByTestId('phone-briefing-time')).toHaveAccessibleName('Godzina porannego podsumowania dnia')

  await page.getByTestId('phone-nav-operations').click()
  await page.getByTestId('phone-operations-filters').click()
  const filters = page.getByRole('dialog', { name: 'Filtry operacji' })
  await expect(filters).toBeVisible()
  await expect(filters).toHaveAttribute('aria-modal', 'true')
  await expect(page.getByTestId('phone-filters')).toBeVisible()
  await page.getByTestId('phone-filters-done').click()
  await expect(filters).toHaveCount(0)

  await page.getByTestId('phone-nav-quick').click()
  const quick = page.getByRole('dialog', { name: 'Szybki wpis' })
  await expect(quick).toBeVisible()
  await expect(quick).toHaveAttribute('aria-modal', 'true')
  await expect(quick.getByTestId('quick-amount')).toBeFocused()
  await quick.getByTestId('quick-close').click()
  await expect(quick).toHaveCount(0)
})
