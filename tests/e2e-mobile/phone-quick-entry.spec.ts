// The quick entry's short form on the phone (1.29.0 – W2, P5, A5): all of it above the keyboard at once, a tap on a shop
// saves, the message with „Popraw” and „Cofnij”, „Tata oddaje …” in one tap; the bar holds its „×” whole.
import type { Locator, Page } from '@playwright/test'
import { expect, test } from './page-errors'
import { addDays, addMonths, warsawNow } from '../../src/shared/calc/dates'
import { startPhoneServer, seedDrive, zl, type PhoneServer } from './server'

const FOLDER = 'FinancialIntel'
const CLIENT = '0a1b2c3d-1111-2222-3333-444455556666'
const MBANK = '01KDEFACC00000000000000001'
const GROCERIES = '01KDEFCAT00000000000000101'
const TATA = '01KDEFMEM00000000000000007'
const KEYBOARD = 336

let srv: PhoneServer

test.beforeEach(async ({ page }) => {
  srv = await startPhoneServer()
  const { month, date: today } = warsawNow()
  const start = `${addMonths(month, -1)}-01`
  const shop = (counterparty: string, times: number, amount: number) => Array.from({ length: times }, (_, i) => ({ date: addDays(today, -2 - i), accountId: MBANK, amount: -zl(amount), categoryId: GROCERIES, counterparty }))
  const member = (id: string, name: string, owed: number) => ({ id, name, bankNames: [], inflow: 'ask' as const, archived: false, via: null, opening: { owed, deposit: 0 } })
  seedDrive(srv.drive, FOLDER, {
    settings: (s) => ({
      ...s,
      budget: { ...s.budget, start },
      orders: { ...s.orders, impulseThreshold: zl(200), quietHours: { from: '00:00', to: '00:00' } },
      household: { since: start, members: [member('01KDEFMEM00000000000000001', 'Ola', 0), member(TATA, 'Tata', zl(480))] }
    }),
    records: {
      balances: [{ date: start, accountId: MBANK, kind: 'opening', amount: zl(5000) }],
      months: [{ month: addMonths(month, -1), salary: zl(3000), envelopes: { '01KDEFCAT00000000000000100': zl(1500) } }],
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
  await page.getByTestId('phone-nav-quick').tap()
  const sheet = page.getByTestId('phone-quick-sheet')
  await expect(sheet).toHaveAttribute('data-open', '1')
  await expect(sheet.getByTestId('quick-amount')).toBeFocused()
  return sheet
}

const driveTransactions = (): Array<Record<string, unknown>> =>
  srv.drive
    .files(FOLDER)
    .filter((f) => f.startsWith('transactions/'))
    .map((f) => JSON.parse(srv.drive.read(`${FOLDER}/${f}`)!) as Record<string, unknown>)
/** What stands of the short form, from its top: each a finger's height, all on the screen. */
const PARTS = ['quick-kind', 'quick-amount', 'quick-today', 'quick-templates', 'quick-counterparty', 'quick-category', 'quick-chips', 'quick-save-next', 'quick-save']

test('390 × 844 z klawiaturą: cały formularz ze stopką w górnych 508 px, bez przewijania; „×” mieści się w pasku', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 - KEYBOARD })
  const sheet = await openQuick(page)
  await page.keyboard.type('86,40')
  await expect(sheet.getByTestId('quick-template')).toHaveCount(5)
  for (const id of PARTS) {
    await expect(sheet.getByTestId(id), id).toBeInViewport({ ratio: 1 })
    if (id !== 'quick-today' && id !== 'quick-templates') expect((await sheet.getByTestId(id).boundingBox())!.height, id).toBeGreaterThanOrEqual(44)
  }
  expect(await sheet.evaluate((el) => Array.from(el.querySelectorAll('*')).filter((x) => x.scrollHeight > x.clientHeight + 1 && getComputedStyle(x).overflowY === 'auto').length)).toBe(0)
  // The bar and its „×”: 44 px of it and none out of the bar (it stood 10 px out of a 34 px one).
  const close = sheet.getByTestId('quick-close')
  const [x, bar] = [(await close.boundingBox())!, (await close.locator('..').boundingBox())!]
  expect(x.height).toBeGreaterThanOrEqual(44)
  expect(x.width).toBeGreaterThanOrEqual(44)
  expect(x.y).toBeGreaterThanOrEqual(bar.y)
  expect(x.y + x.height).toBeLessThanOrEqual(bar.y + bar.height)
})

test('375 × 667: nic nie znika; z klawiaturą formularz się przewija, stopka zostaje nad nią', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 })
  const sheet = await openQuick(page)
  for (const id of PARTS) await expect(sheet.getByTestId(id), id).toBeInViewport({ ratio: 1 })
  await page.setViewportSize({ width: 375, height: 667 - KEYBOARD })
  await expect(sheet.getByTestId('quick-save')).toBeInViewport({ ratio: 1 })
  expect((await sheet.getByRole('radio', { name: 'Wpływ' }).boundingBox())!.height).toBeGreaterThanOrEqual(43)
  await sheet.getByTestId('quick-chips').scrollIntoViewIfNeeded()
  await expect(sheet.getByTestId('quick-chips')).toBeInViewport({ ratio: 1 })
  await sheet.getByTestId('quick-more').tap()
  await sheet.getByTestId('quick-note').scrollIntoViewIfNeeded()
  await expect(sheet.getByTestId('quick-note')).toBeInViewport({ ratio: 1 })
})

test('dotknięcie sklepu z wpisaną kwotą zapisuje od razu; „Popraw” w komunikacie zmienia ten sam wpis, „Cofnij” go zabiera', async ({ page }) => {
  const sheet = await openQuick(page)
  await expect(sheet.getByTestId('quick-hint')).toHaveText('Wpisz kwotę i dotknij sklepu – wpis zapisze się od razu')
  await page.keyboard.type('86,40')
  await expect(sheet.getByTestId('quick-hint')).toHaveText('Dotknięcie sklepu od razu zapisuje wpis')
  await sheet.getByTestId('quick-template').filter({ hasText: 'Lidl' }).tap()
  await expect(sheet).not.toHaveAttribute('data-open', '1')
  const mine = () => driveTransactions().filter((t) => [-zl(86.4), -zl(68.4)].includes(t.amount as number))
  await expect.poll(() => mine().map((t) => [t.counterparty, t.categoryId]), { timeout: 20_000 }).toEqual([['Lidl', GROCERIES]])
  const id = mine()[0]!.id
  const toast = (text: string) => page.getByTestId('toast').filter({ hasText: text })
  await expect(toast('Zapisano: Lidl 86,40 zł')).toBeVisible()
  for (const name of ['Popraw', 'Cofnij']) expect((await toast('Zapisano: Lidl 86,40 zł').getByRole('button', { name }).boundingBox())!.height, name).toBeGreaterThanOrEqual(44)

  await toast('Zapisano: Lidl 86,40 zł').getByRole('button', { name: 'Popraw' }).tap()
  await expect(sheet).toHaveAttribute('data-open', '1')
  await expect(sheet.getByTestId('quick-editing')).toContainText('Poprawiasz: Lidl 86,40 zł')
  await sheet.getByTestId('quick-amount').fill('68,40')
  await sheet.getByTestId('quick-save').tap()
  await expect(sheet).not.toHaveAttribute('data-open', '1')
  await expect.poll(() => mine().map((t) => [t.id, t.amount]), { timeout: 20_000 }).toEqual([[id, -zl(68.4)]])

  // The correction taken back, the entry before it is there again.
  await toast('Poprawiono: Lidl 68,40 zł').getByRole('button', { name: 'Cofnij' }).tap()
  await expect.poll(() => mine().map((t) => [t.id, t.amount]), { timeout: 20_000 }).toEqual([[id, -zl(86.4)]])

  // Another one, taken back whole.
  await page.getByTestId('phone-nav-quick').tap()
  await expect(sheet).toHaveAttribute('data-open', '1')
  await expect(sheet.getByTestId('quick-editing')).toHaveCount(0)
  await page.keyboard.type('9')
  await sheet.getByTestId('quick-template').filter({ hasText: 'Żabka' }).tap()
  await expect(sheet).not.toHaveAttribute('data-open', '1')
  await toast('Zapisano: Żabka 9,00 zł').getByRole('button', { name: 'Cofnij' }).tap()
  await expect(toast('Cofnięto')).toBeVisible()
  await expect.poll(() => driveTransactions().filter((t) => t.amount === -zl(9)).length, { timeout: 20_000 }).toBe(0)
})

test('„Wpływ”, „Tata oddaje 480,00 zł”: kwota i osoba w jednym dotknięciu', async ({ page }) => {
  const sheet = await openQuick(page)
  await sheet.getByRole('radio', { name: 'Wpływ' }).tap()
  const back = sheet.getByTestId('quick-pay-back')
  await expect(back).toHaveText(['Tata oddaje 480,00 zł'])
  expect((await back.boundingBox())!.height).toBeGreaterThanOrEqual(44)
  await back.tap()
  await expect(sheet.getByTestId('quick-amount')).toHaveValue('480,00')
  await sheet.getByTestId('quick-save').tap()
  await expect(sheet).not.toHaveAttribute('data-open', '1')
  await expect.poll(() => driveTransactions().filter((t) => t.kind === 'income').map((t) => [t.amount, t.memberId]), { timeout: 20_000 }).toEqual([[zl(480), TATA]])
})
