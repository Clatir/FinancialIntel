// The phone's quick entry under two quick taps and a field that keeps the focus (1.29.0, review of the group): a tap on
// a button takes no focus from the field on iOS – the taps here are clicks without the mouse's own events, the field
// stays active –, and a second tap in the same place decides nothing nobody has looked at. „Ze zrzutu ekranu”: a photo
// chosen, the sheet says it is being read and takes no entry that would vanish with it.
import { readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import type { Locator, Page } from '@playwright/test'
import { expect, test } from './page-errors'
import { addDays, addMonths, warsawNow } from '../../src/shared/calc/dates'
import { startPhoneServer, seedDrive, zl, type PhoneServer } from './server'

const FOLDER = 'FinancialIntel'
const CLIENT = '0a1b2c3d-1111-2222-3333-444455556666'
const MBANK = '01KDEFACC00000000000000001'
const GROCERIES = '01KDEFCAT00000000000000101'
const IMAGE = join(resolve(__dirname, '../fixtures/zrzuty'), 'xtb-ciemny.png')
/** Longer than the guard of a double tap. */
const LOOKED = 1000

let srv: PhoneServer

test.beforeEach(async ({ page }) => {
  srv = await startPhoneServer()
  const { month, date: today } = warsawNow()
  const start = `${addMonths(month, -1)}-01`
  const shop = (counterparty: string, times: number, amount: number) => Array.from({ length: times }, (_, i) => ({ date: addDays(today, -2 - i), accountId: MBANK, amount: -zl(amount), categoryId: GROCERIES, counterparty }))
  seedDrive(srv.drive, FOLDER, {
    settings: (s) => ({ ...s, budget: { ...s.budget, start }, orders: { ...s.orders, impulseThreshold: zl(200), quietHours: { from: '00:00', to: '00:00' } } }),
    records: {
      balances: [{ date: start, accountId: MBANK, kind: 'opening', amount: zl(5000) }],
      transactions: [...shop('Lidl', 6, 60), ...shop('Żabka', 5, 14), ...shop('Orlen', 4, 90), ...shop('Biedronka', 3, 50), ...shop('Rossmann', 2, 40)]
    }
  })
  await page.addInitScript((cfg) => {
    window.__FI_PHONE_TEST__ = cfg
  }, { graphBase: `${srv.url}/v1.0`, authority: `${srv.url}/v1.0`, version: '1.29.0-test' })
})

test.afterEach(async () => {
  await srv.close()
})

async function openQuick(page: Page): Promise<Locator> {
  await page.goto(`${srv.url}/index.html`)
  await page.getByTestId('phone-client-id').fill(CLIENT)
  await page.getByTestId('phone-signin').click()
  await page.getByTestId('phone-folder-connect').click()
  await expect(page.getByTestId('page-bridge')).toBeVisible()
  return reopen(page)
}
async function reopen(page: Page): Promise<Locator> {
  await page.getByTestId('phone-nav-quick').tap()
  const sheet = page.getByTestId('phone-quick-sheet')
  await expect(sheet).toHaveAttribute('data-open', '1')
  await expect(sheet.getByTestId('quick-amount')).toBeFocused()
  return sheet
}

/** The entries of today on the drive: amount and shop. */
const written = () =>
  srv.drive
    .files(FOLDER)
    .filter((f) => f.startsWith('transactions/'))
    .map((f) => JSON.parse(srv.drive.read(`${FOLDER}/${f}`)!) as Record<string, unknown>)
    .filter((t) => t.date === warsawNow().date)
    .map((t) => [t.amount, t.counterparty])
/** An iPhone's tap: the click alone – the field typed in keeps the focus. */
const tap = (l: Locator) => l.evaluate((el: HTMLElement) => el.click())
/** Two quick taps of a finger in one place, whatever stands there at the second one. */
async function tapTwice(page: Page, l: Locator): Promise<void> {
  const box = (await l.boundingBox())!
  const at = [box.x + box.width / 2, box.y + box.height / 2] as const
  await page.touchscreen.tap(...at)
  await page.waitForTimeout(120)
  await page.touchscreen.tap(...at)
}
const tile = (sheet: Locator, name: string) => sheet.locator(`[data-testid="quick-template"][data-name="${name}"]`)
/** Lidl 86,40 zł saved by „Zapisz i następny” – the row „Ostatnio: …” is there, the next amount is typed as `next`. */
async function savedThen(page: Page, sheet: Locator, next: string): Promise<void> {
  const amount = sheet.getByTestId('quick-amount')
  await tap(tile(sheet, 'Lidl'))
  await expect(amount).toBeFocused()
  await page.keyboard.type('86,40')
  await sheet.getByTestId('quick-save-next').tap()
  await expect(sheet.getByTestId('quick-last')).toContainText('Ostatnio: Lidl 86,40 zł')
  await expect(amount).toBeFocused()
  await expect(amount).toHaveValue('')
  await page.keyboard.type(next)
}

test('dwa dotknięcia kafla nie zapisują kwoty z porzuconego szkicu', async ({ page }) => {
  let sheet = await openQuick(page)
  await tap(tile(sheet, 'Żabka'))
  await page.keyboard.type('52')
  await tap(sheet.getByTestId('quick-close'))
  await expect(sheet).not.toHaveAttribute('data-open', '1')

  sheet = await reopen(page)
  await expect(sheet.getByTestId('quick-restored')).toBeVisible()
  await expect(sheet.getByTestId('quick-amount')).toHaveValue('52,00')
  await tapTwice(page, tile(sheet, 'Lidl'))
  await expect(sheet.getByTestId('quick-message')).toContainText('Kwota jest ze szkicu – sprawdź ją i zapisz.')
  await page.waitForTimeout(LOOKED)
  await expect(sheet).toHaveAttribute('data-open', '1')
  // A tap looked at – the amount is still the draft's.
  await tile(sheet, 'Żabka').tap()
  await expect(sheet.getByTestId('quick-counterparty')).toHaveValue('Żabka')
  await expect(sheet.getByTestId('quick-message')).toContainText('Kwota jest ze szkicu – sprawdź ją i zapisz.')
  await page.waitForTimeout(LOOKED)
  expect(written()).toEqual([])
})

test('„Popraw” przy „Ostatnio”, gdy pisze się następną kwotę: wpis otwiera się ze swoją kwotą, następna czeka i wraca', async ({ page }) => {
  const sheet = await openQuick(page)
  const amount = sheet.getByTestId('quick-amount')
  await savedThen(page, sheet, '7')
  await expect(amount).toBeFocused()
  await tap(sheet.getByTestId('quick-last-edit'))
  await expect(sheet.getByTestId('quick-editing')).toContainText('Poprawiasz: Lidl 86,40 zł')
  await expect(amount).toBeFocused()
  await expect(amount).toHaveValue('86,40')
  await page.keyboard.type('68,40')
  await page.waitForTimeout(LOOKED)
  await sheet.getByTestId('quick-save-next').tap()
  await expect(sheet.getByTestId('quick-last')).toContainText('Ostatnio: Lidl 68,40 zł')
  await expect(amount).toHaveValue('7,00')
  await expect.poll(written, { timeout: 20_000 }).toEqual([[-zl(68.4), 'Lidl']])
})

test('po poprawce dwa dotknięcia „Zapisz i następny” nie zapisują odłożonego wpisu, dwa dotknięcia „Cofnij” nie usuwają poprawionego', async ({ page }) => {
  const sheet = await openQuick(page)
  const amount = sheet.getByTestId('quick-amount')
  await savedThen(page, sheet, '7')
  await sheet.getByTestId('quick-last-edit').tap()
  await expect(sheet.getByTestId('quick-editing')).toBeVisible()
  await amount.fill('68,40')
  await page.waitForTimeout(LOOKED)
  await tapTwice(page, sheet.getByTestId('quick-save-next'))
  await expect(sheet.getByTestId('quick-last')).toContainText('Ostatnio: Lidl 68,40 zł')
  await page.waitForTimeout(LOOKED)
  await expect(amount).toHaveValue('7,00')
  await expect.poll(written, { timeout: 20_000 }).toEqual([[-zl(68.4), 'Lidl']])

  await tapTwice(page, sheet.getByTestId('quick-last-undo'))
  await expect(sheet.getByTestId('quick-message')).toHaveText('Cofnięto poprawkę: Lidl 86,40 zł.')
  await page.waitForTimeout(LOOKED)
  await expect(sheet.getByTestId('quick-last')).toContainText('Ostatnio: Lidl 86,40 zł')
  await expect.poll(written, { timeout: 20_000 }).toEqual([[-zl(86.4), 'Lidl']])
})

/** The button at a point of the screen. */
const under = (page: Page, [x, y]: readonly [number, number]) => page.evaluate(([a, b]) => document.elementFromPoint(a!, b!)?.closest<HTMLElement>('button')?.dataset.testid ?? '', [x, y])
/** The middle of a control – where the finger taps again, whatever stands there by then. */
async function middle(l: Locator): Promise<readonly [number, number]> {
  const box = (await l.boundingBox())!
  return [box.x + box.width / 2, box.y + box.height / 2]
}

test('dwa dotknięcia „Popraw” przy „Ostatnio”: wiersz znika, a kafel sklepu, który wchodzi pod palec, nie zapisuje wpisu ze swoim sklepem', async ({ page }) => {
  // The room over the keyboard: there the tiles come where the row was.
  await page.setViewportSize({ width: 390, height: 372 })
  const sheet = await openQuick(page)
  await savedThen(page, sheet, '7')
  const at = await middle(sheet.getByTestId('quick-last-edit'))
  await page.touchscreen.tap(...at)
  await expect(sheet.getByTestId('quick-editing')).toContainText('Poprawiasz: Lidl 86,40 zł')
  expect(await under(page, at)).toBe('quick-template')
  await page.touchscreen.tap(...at)
  await page.waitForTimeout(LOOKED)
  await expect(sheet.getByTestId('quick-editing')).toContainText('Poprawiasz: Lidl 86,40 zł')
  await expect(sheet.getByTestId('quick-counterparty')).toHaveValue('Lidl')
  await expect.poll(written, { timeout: 20_000 }).toEqual([[-zl(86.4), 'Lidl']])
})

test('dwa dotknięcia „Cofnij” przy „Ostatnio”: „Powtórz ostatni”, które wchodzi pod palec, niczego nie zapisuje', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 372 })
  const sheet = await openQuick(page)
  await savedThen(page, sheet, '7')
  const box = (await sheet.getByTestId('quick-last-undo').boundingBox())!
  // The upper part of the button: the lower one ends in the line under the tiles.
  const at = [box.x + box.width / 2, box.y + 6] as const
  await page.touchscreen.tap(...at)
  await expect(sheet.getByTestId('quick-last')).toHaveCount(0)
  expect(await under(page, at)).toBe('quick-repeat')
  await page.touchscreen.tap(...at)
  await page.waitForTimeout(LOOKED)
  await expect(sheet).toHaveAttribute('data-open', '1')
  await expect(sheet.getByTestId('quick-amount')).toHaveValue('7,00')
  await expect(sheet.getByTestId('quick-counterparty')).toHaveValue('')
  await expect.poll(written, { timeout: 20_000 }).toEqual([])
})

test('dwa dotknięcia „Anuluj”, „Wyczyść” i podpowiedzi nie wybierają tego, co wchodzi w ich miejsce: rodzaju ani dnia', async ({ page }) => {
  const sheet = await openQuick(page)
  const mine = sheet.getByTestId('quick-kind-expense')
  await savedThen(page, sheet, '7')
  await sheet.getByTestId('quick-last-edit').tap()
  await expect(sheet.getByTestId('quick-editing')).toBeVisible()
  await tapTwice(page, sheet.getByTestId('quick-edit-cancel'))
  await expect(sheet.getByTestId('quick-editing')).toHaveCount(0)
  await expect(sheet.getByTestId('quick-amount')).toHaveValue('7,00')
  await expect(mine).toHaveAttribute('aria-checked', 'true')
  await sheet.getByTestId('quick-close').tap()
  // „+” is where „×” was.
  await page.waitForTimeout(LOOKED)
  await reopen(page)
  await tapTwice(page, sheet.getByTestId('quick-clear'))
  await expect(sheet.getByTestId('quick-restored')).toHaveCount(0)
  await expect(mine).toHaveAttribute('aria-checked', 'true')
  await page.waitForTimeout(LOOKED)

  // A hint taken goes too: the day of the entry stays today.
  await page.keyboard.type('52')
  await tap(sheet.getByTestId('quick-category'))
  await page.getByTestId('quick-category-list').locator('[data-label="Auto · paliwo"]').first().tap()
  await sheet.getByTestId('quick-counterparty').fill('Lidl')
  await sheet.getByTestId('quick-counterparty').blur()
  const day = await sheet.getByTestId('quick-when').innerText()
  await tapTwice(page, sheet.getByTestId('quick-officer'))
  await expect(sheet.getByTestId('quick-category')).toHaveValue('Jedzenie · zakupy spożywcze')
  await page.waitForTimeout(LOOKED)
  await expect(sheet.getByTestId('quick-when')).toHaveText(day)
  await sheet.getByTestId('quick-yesterday').tap()
  await expect(sheet.getByTestId('quick-when')).not.toHaveText(day)
})

test('kwota części wpisana przed „bez podziału” nie wraca w następnym podziale', async ({ page }) => {
  const sheet = await openQuick(page)
  await tap(tile(sheet, 'Lidl'))
  await page.keyboard.type('100')
  const split = async () => {
    await sheet.getByTestId('quick-split-menu').tap()
    await page.getByTestId('quick-split').tap()
    await expect(sheet.getByTestId('quick-line')).toHaveCount(2)
  }
  const parts = sheet.getByTestId('quick-line').locator('input[data-field="amount"]')
  await split()
  await expect(parts.nth(1)).toBeFocused()
  await page.keyboard.type('30')
  await expect(parts.nth(0)).toHaveValue('70,00')
  await tap(sheet.getByRole('button', { name: 'bez podziału' }))
  await expect(sheet.getByTestId('quick-line')).toHaveCount(0)

  await split()
  await expect(parts.nth(1)).toHaveValue('')
  await expect(parts.nth(0)).toHaveValue('100,00')

  // The same by the kind: money in has no parts.
  await page.keyboard.type('40')
  await expect(parts.nth(0)).toHaveValue('60,00')
  await tap(sheet.getByRole('radio', { name: 'Wpływ' }))
  await expect(sheet.getByTestId('quick-line')).toHaveCount(0)
  await tap(sheet.getByTestId('quick-kind-expense'))
  await split()
  await expect(parts.nth(1)).toHaveValue('')
  await expect(parts.nth(0)).toHaveValue('100,00')
})

/** The shell with the system's photos (`FiNative.pickImage`): each choice waits until the test gives its image. */
async function nativePhotos(page: Page): Promise<{ choose: (n?: number) => Promise<void>; opened: () => Promise<number> }> {
  await page.evaluate(() => {
    const cap = (window as unknown as { Capacitor: Record<string, unknown> }).Capacitor
    const calls: Array<(r: unknown) => void> = []
    ;(window as unknown as { __photos: typeof calls }).__photos = calls
    cap.isNativePlatform = () => true
    cap.PluginHeaders = [{ name: 'FiNative', methods: [{ name: 'pickImage', rtype: 'promise' }] }]
    cap.nativePromise = () => new Promise((done) => calls.push(done))
  })
  const data = readFileSync(IMAGE).toString('base64')
  return {
    choose: (n = 0) => page.evaluate(([i, d]) => (window as unknown as { __photos: Array<(r: unknown) => void> }).__photos[i as number]!({ data: d, mime: 'image/png', name: 'zrzut' }), [n, data] as const),
    opened: () => page.evaluate(() => (window as unknown as { __photos: unknown[] }).__photos.length)
  }
}

test('„Ze zrzutu ekranu”: wybrane zdjęcie wczytuje się pod wpisem – arkusz to mówi i nie przyjmuje wpisu, który by zniknął; szkic czeka', async ({ page }) => {
  test.setTimeout(120_000)
  const sheet = await openQuick(page)
  const amount = sheet.getByTestId('quick-amount')
  await page.keyboard.type('52')
  const photos = await nativePhotos(page)
  await tap(sheet.getByTestId('quick-screenshot'))
  const reading = sheet.getByTestId('quick-reading')
  await expect(reading).toHaveText('Wczytywanie zdjęcia…')
  // Nothing is typed, chosen or saved now; the sheet closes.
  await expect(sheet.getByTestId('quick-save')).toBeDisabled()
  await expect(sheet.getByTestId('quick-save-next')).toBeDisabled()
  await expect(sheet.getByTestId('quick-screenshot')).toBeDisabled()
  await expect(amount).not.toBeFocused()
  const box = (await tile(sheet, 'Lidl').boundingBox())!
  await page.touchscreen.tap(box.x + 20, box.y + 20)
  await page.keyboard.press('Enter')
  await page.waitForTimeout(300)
  await expect(sheet).toHaveAttribute('data-open', '1')
  await expect(sheet.getByTestId('quick-counterparty')).toHaveValue('')
  await expect(sheet.getByTestId('quick-close')).toBeEnabled()

  await photos.choose()
  await expect(sheet).not.toHaveAttribute('data-open', '1')
  await expect(page.getByTestId('phone-screenshot')).toBeVisible()
  expect(written()).toEqual([])
  // The draft waits as it was typed, the form takes an entry again.
  await reopen(page)
  await expect(amount).toHaveValue('52,00')
  await expect(reading).toHaveCount(0)
  await expect(sheet.getByTestId('quick-save')).toBeEnabled()
})

test('„×” w trakcie wczytywania zdjęcia porzuca je: arkusz znowu przyjmuje wpis, spóźnione zdjęcie nic nie robi, nowe da się wybrać', async ({ page }) => {
  test.setTimeout(120_000)
  const sheet = await openQuick(page)
  const amount = sheet.getByTestId('quick-amount')
  await page.keyboard.type('52')
  const photos = await nativePhotos(page)
  const reading = sheet.getByTestId('quick-reading')
  await tap(sheet.getByTestId('quick-screenshot'))
  await expect(reading).toBeVisible()
  await sheet.getByTestId('quick-close').tap()
  await expect(sheet).not.toHaveAttribute('data-open', '1')
  await page.waitForTimeout(LOOKED)

  await reopen(page)
  await expect(reading).toHaveCount(0)
  await expect(amount).toHaveValue('52,00')
  await expect(sheet.getByTestId('quick-save')).toBeEnabled()
  // The photo of iCloud comes at last: nobody waits for it any more.
  await photos.choose(0)
  await page.waitForTimeout(500)
  await expect(sheet).toHaveAttribute('data-open', '1')
  await expect(page.getByTestId('phone-screenshot')).toHaveCount(0)

  // Another one: the photos open again, its image is read.
  await tap(sheet.getByTestId('quick-screenshot'))
  await expect(reading).toBeVisible()
  expect(await photos.opened()).toBe(2)
  await photos.choose(1)
  await expect(sheet).not.toHaveAttribute('data-open', '1')
  await expect(page.getByTestId('phone-screenshot')).toBeVisible()
  expect(written()).toEqual([])
})
