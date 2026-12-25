// Operacje on the phone, 1.29.0 (D167): „Do uzupełnienia” as cards with the likely categories to tap (W4) – a settled one
// folds with „Cofnij”, a second tap never reaches the next one –, „Inna…”, the ones left from the months before (O4), the
// bin at once with „Cofnij” and the question of a confirmed balance (P5).
import type { Locator, Page } from '@playwright/test'
import { expect, test } from './page-errors'
import { addMonths, warsawNow } from '../../src/shared/calc/dates'
import { startPhoneServer, seedDrive, zl, type PhoneServer } from './server'

const FOLDER = 'FinancialIntel'
const CLIENT = '0a1b2c3d-1111-2222-3333-444455556666'
const MBANK = '01KDEFACC00000000000000001'
const GROCERIES = '01KDEFCAT00000000000000101'
const EATING = '01KDEFCAT00000000000000102'
const FUEL = '01KDEFCAT00000000000000301'
/** Longer than the guard of a double tap. */
const LOOKED = 1000

let srv: PhoneServer

test.beforeEach(async ({ page }) => {
  srv = await startPhoneServer()
  const { date: today, month } = warsawNow()
  const before = addMonths(month, -1)
  const past = (counterparty: string, categoryId: string) => [3, 4, 5].map((d) => ({ date: `${before}-0${d}`, accountId: MBANK, amount: -zl(20 + d), counterparty, categoryId }))
  seedDrive(srv.drive, FOLDER, {
    settings: (s) => ({ ...s, budget: { ...s.budget, start: `${before}-01` } }),
    records: {
      balances: [
        { date: `${before}-01`, accountId: MBANK, kind: 'opening', amount: zl(5000) },
        { date: `${before}-20`, accountId: MBANK, kind: 'confirmation', amount: zl(4700) }
      ],
      transactions: [
        ...past('Sklep Alfa', GROCERIES),
        ...past('Bar Beta', EATING),
        ...past('Stacja Eta', FUEL),
        { date: `${before}-10`, accountId: MBANK, amount: -zl(9), counterparty: 'Kiosk Gamma' },
        { date: today, accountId: MBANK, amount: -zl(11), counterparty: 'Sklep Alfa' },
        { date: today, accountId: MBANK, amount: -zl(12), counterparty: 'Bar Beta' },
        { date: today, accountId: MBANK, amount: -zl(13), counterparty: 'Stacja Eta' }
      ]
    }
  })
  await page.addInitScript((cfg) => {
    window.__FI_PHONE_TEST__ = cfg
  }, { graphBase: `${srv.url}/v1.0`, authority: `${srv.url}/v1.0`, version: '1.29.0-test' })
})

test.afterEach(async () => {
  await srv.close()
})

async function openOperations(page: Page): Promise<void> {
  await page.goto(`${srv.url}/index.html`)
  await page.getByTestId('phone-client-id').fill(CLIENT)
  await page.getByTestId('phone-signin').click()
  await page.getByTestId('phone-folder-connect').click()
  await expect(page.getByTestId('page-bridge')).toBeVisible()
  await page.getByTestId('phone-nav-operations').click()
}
const box = async (l: Locator) => (await l.boundingBox())!
const card = (page: Page, name: string) => page.getByTestId('operations-queue-card').filter({ hasText: name })
const categoryOf = (amount: number) =>
  srv.drive
    .files(FOLDER)
    .filter((f) => f.startsWith('transactions/'))
    .map((f) => JSON.parse(srv.drive.read(`${FOLDER}/${f}`)!) as Record<string, unknown>)
    .find((t) => t.amount === -zl(amount))?.categoryId ?? null

test('„Do uzupełnienia” na telefonie: kategoria jednym dotknięciem, „Cofnij” w karcie, drugie dotknięcie nie rusza następnej, „Inna…”', async ({ page }) => {
  await openOperations(page)
  const show = page.getByTestId('operations-show-complete')
  await show.click()
  await expect(page.getByTestId('operations-queue-card')).toHaveCount(3)
  // The cards start right under the switch: no figures, no „Zaznacz”, no export, no days.
  for (const id of ['operations-sums', 'phone-operations-pick', 'operations-day']) await expect(page.getByTestId(id)).toHaveCount(0)
  // The 2 × 2 grid: three likely ones and „Inna…”, a finger's size.
  const alfa = card(page, 'Sklep Alfa')
  await expect(alfa.getByTestId('operation-row-hint')).toHaveCount(3)
  await expect(alfa.getByTestId('operation-row-hint').first()).toHaveText('zakupy spożywcze')
  for (const b of [...(await alfa.getByTestId('operation-row-hint').all()), alfa.getByTestId('operation-row-other')]) expect((await box(b)).height).toBeGreaterThanOrEqual(44)
  const [one, two, three] = await Promise.all([0, 1, 2].map((i) => box(alfa.getByTestId('operation-row-hint').nth(i))))
  expect(Math.round(one!.y)).toBe(Math.round(two!.y))
  expect(three!.y).toBeGreaterThan(one!.y + one!.height)
  await expect(alfa).toContainText('· mBank')

  // Two quick taps in one place (the first card): one choice; the card folds in its place, the next ones move up.
  const first = page.getByTestId('operations-queue-card').first()
  const name = (await first.getByTestId('operation-row').locator('span').first().innerText()).split('\n')[0]!
  const hint = await box(first.getByTestId('operation-row-hint').first())
  await page.touchscreen.tap(hint.x + 20, hint.y + 20)
  await page.touchscreen.tap(hint.x + 20, hint.y + 20)
  await expect(first).toHaveAttribute('data-settled', '1')
  await expect(first).toContainText(name)
  await page.waitForTimeout(LOOKED)
  await expect(page.locator('[data-testid="operations-queue-card"][data-settled="1"]')).toHaveCount(1)
  await expect(page.getByTestId('page-operations')).toBeVisible()
  await expect(show).toHaveText('Do uzupełnienia (2,')
  const folded = await box(first)
  expect(folded.height).toBeLessThanOrEqual(64)
  expect((await box(page.getByTestId('operations-queue-card').nth(1))).y).toBeLessThan(folded.y + folded.height + 20)
  await expect(page.getByTestId('toast')).toHaveCount(0)

  // „Cofnij” in the card: the grid is back.
  await first.getByTestId('operation-row-undo').tap()
  await expect(first.getByTestId('operation-row-hint')).toHaveCount(3)
  await expect(show).toHaveText('Do uzupełnienia (3,')
  await page.waitForTimeout(LOOKED)

  // „Inna…”: the whole tree in a sheet, one tap takes it – and it goes to the drive.
  await alfa.getByTestId('operation-row-other').tap()
  const sheet = page.getByTestId('operation-category-sheet')
  await expect(sheet).toContainText('Kategoria: Sklep Alfa')
  await page.waitForTimeout(LOOKED)
  await sheet.locator(`[data-category="${FUEL}"]`).last().tap()
  await expect(sheet).toHaveCount(0)
  await expect(alfa).toHaveAttribute('data-settled', '1')
  await expect(alfa).toContainText('Auto · paliwo')
  await expect.poll(() => categoryOf(11), { timeout: 20_000 }).toBe(FUEL)

  // A settled card opens the operation; back – it is still there; „Wszystkie” and back – gone.
  await page.waitForTimeout(LOOKED)
  await alfa.getByTestId('operation-row').tap()
  await expect(page.getByTestId('phone-operation')).toBeVisible()
  await page.getByTestId('phone-operation-back').tap()
  await expect(alfa).toHaveAttribute('data-settled', '1')
  await page.getByTestId('operations-show-all').tap()
  await show.tap()
  await expect(page.getByTestId('operations-queue-card')).toHaveCount(2)
  // Nothing wider than the screen.
  expect(await page.evaluate<number>('document.documentElement.scrollWidth - window.innerWidth')).toBeLessThanOrEqual(0)
})

test('„wcześniej” otwiera zaległe z wcześniejszych miesięcy; kosz usuwa od razu z „Cofnij”, z potwierdzonego salda pyta', async ({ page }) => {
  await openOperations(page)
  await expect(page.getByTestId('operations-complete-switch')).toHaveText(/Do uzupełnienia \(3,\s*wcześniej 1\)$/)
  const earlier = page.getByTestId('operations-show-earlier')
  expect((await box(earlier)).height).toBeGreaterThanOrEqual(44)
  await earlier.tap()
  await expect(page.getByTestId('operations-queue-card')).toHaveCount(1)
  const kiosk = card(page, 'Kiosk Gamma')
  await expect(kiosk).toBeVisible()

  // In the confirmed balance: the question first.
  await kiosk.getByTestId('operation-row').tap()
  await page.getByTestId('operation-delete').tap()
  const guard = page.getByTestId('operation-guard')
  await expect(guard).toContainText('Usunąć operację?')
  await page.getByTestId('operation-guard-cancel').tap()
  await expect(page.getByTestId('phone-operation')).toBeVisible()
  await page.getByTestId('phone-operation-back').tap()

  // The user's own list again; the bin at once – the second tap does not reach what came under the finger.
  await page.getByTestId('operations-stored-filter').tap()
  await page.getByTestId('operation-row').filter({ hasText: 'Bar Beta' }).tap()
  const bin = await box(page.getByTestId('operation-delete'))
  await page.touchscreen.tap(bin.x + bin.width / 2, bin.y + bin.height / 2)
  await page.touchscreen.tap(bin.x + bin.width / 2, bin.y + bin.height / 2)
  await expect(page.getByTestId('page-operations')).toBeVisible()
  await expect(guard).toHaveCount(0)
  await expect(page.getByTestId('phone-operation')).toHaveCount(0)
  await expect(page.getByTestId('operations-period')).toHaveText(/^[A-ZŁŚ]\S+ \d{4}$/)
  await expect(page.getByTestId('operation-row').filter({ hasText: 'Bar Beta' })).toHaveCount(0)
  await page.getByTestId('toast').getByRole('button', { name: 'Cofnij', exact: true }).tap()
  await expect(page.getByTestId('operation-row').filter({ hasText: 'Bar Beta' })).toHaveCount(1)
})

test('dwa dotknięcia kategorii: karta składa się pod palcem, „Ustaw też w innych” się nie wykonuje; w edytorze tak samo', async ({ page }) => {
  // Two more of the shop beside the one of „11,00”.
  const { date: today, month } = warsawNow()
  seedDrive(srv.drive, FOLDER, { settings: (s) => ({ ...s, budget: { ...s.budget, start: `${addMonths(month, -1)}-01` } }), records: { transactions: [42, 43].map((n) => ({ date: today, accountId: MBANK, amount: -zl(n), counterparty: 'Sklep Alfa' })) } })
  await openOperations(page)
  await page.getByTestId('operations-show-complete').click()
  const alfa = card(page, '11,00')
  // Where the line of the folded card comes: under a button of the open one.
  await alfa.getByTestId('operation-row-hint').first().tap()
  const offer = await box(alfa.getByTestId('operation-row-same-shop'))
  await page.waitForTimeout(LOOKED)
  await alfa.getByTestId('operation-row-undo').tap()
  await expect(alfa.getByTestId('operation-row-hint')).toHaveCount(3)
  const hint = await box(alfa.getByTestId('operation-row-hint').first())
  const y = Math.max(hint.y, offer.y) + 2
  expect(y).toBeLessThan(Math.min(hint.y + hint.height, offer.y + offer.height))
  await page.waitForTimeout(LOOKED)
  await page.touchscreen.tap(hint.x + 20, y)
  await page.waitForTimeout(120)
  await page.touchscreen.tap(hint.x + 20, y)
  await expect(alfa.getByTestId('operation-row-same-shop')).toContainText('Ustaw też w 2 innych')
  await page.waitForTimeout(LOOKED)
  await expect(alfa.getByTestId('operation-row-same-shop')).toContainText('Ustaw też w 2 innych')
  expect([categoryOf(42), categoryOf(43)]).toEqual([null, null])

  // The editor: a category of the list, then a tap on what came under it.
  await card(page, '42,00').getByTestId('operation-row').tap()
  await page.getByTestId('operation-category').tap()
  await page.getByTestId('operation-category-list').locator(`[data-id="${FUEL}"]`).first().evaluate((el: HTMLElement) => el.click())
  const same = page.getByTestId('operation-same-shop')
  await same.tap()
  await page.waitForTimeout(LOOKED)
  expect(categoryOf(43)).toBeNull()
  // Looked at – it does what it says.
  await same.tap()
  await expect.poll(() => categoryOf(43), { timeout: 20_000 }).toBe(FUEL)
})

test('kosz przy niezatwierdzonej kwocie: pytanie „Usunąć operację?” zostaje sobą, po „Usuń mimo to” nic już nie pyta', async ({ page }) => {
  await openOperations(page)
  await page.getByTestId('operations-show-earlier').tap()
  const kiosk = card(page, 'Kiosk Gamma')
  await kiosk.getByTestId('operation-row').tap()
  // An amount typed and not left: on iOS the bin takes no focus from it.
  const amount = page.getByTestId('operation-amount')
  await amount.tap()
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.type('19')
  await page.getByTestId('operation-delete').evaluate((el: HTMLElement) => el.click())
  const guard = page.getByTestId('operation-guard')
  await expect(guard).toBeVisible()
  await page.waitForTimeout(LOOKED)
  await expect(guard).toContainText('Usunąć operację?')
  await page.getByTestId('operation-guard-confirm').tap()
  await expect(guard).toHaveCount(0)
  await expect(page.getByTestId('phone-operation')).toHaveCount(0)
  const kiosks = () => srv.drive.files(FOLDER).filter((f) => f.startsWith('transactions/') && srv.drive.read(`${FOLDER}/${f}`)!.includes('Kiosk Gamma')).length
  await expect.poll(kiosks, { timeout: 20_000 }).toBe(0)
})

test('dwa dotknięcia „Zapamiętaj…”: „Ustaw też w innych”, które wchodzi w to miejsce, niczego nie zmienia', async ({ page }) => {
  const { date: today, month } = warsawNow()
  const bank = { format: 'mbank', key: 'mbank:e2e00000000000c1:0', description: 'SKLEP ALFA', counterparty: 'SKLEP ALFA', operation: '', category: '', pending: false, importedAt: `${addMonths(month, -1)}-20T09:00:00.000Z`, source: 'lista' }
  seedDrive(srv.drive, FOLDER, {
    settings: (s) => ({ ...s, budget: { ...s.budget, start: `${addMonths(month, -1)}-01` } }),
    records: { transactions: [42, 43, 44].map((n) => ({ date: today, accountId: MBANK, amount: -zl(n), counterparty: 'Sklep Alfa', ...(n === 42 ? { bank } : {}) })) }
  })
  await openOperations(page)
  await page.getByTestId('operations-show-complete').click()
  await card(page, '42,00').getByTestId('operation-row').tap()
  await page.getByTestId('operation-category').tap()
  await page.getByTestId('operation-category-list').locator(`[data-id="${FUEL}"]`).first().tap()
  const [remember, same] = [page.getByTestId('operation-remember'), page.getByTestId('operation-same-shop')]
  await expect(same).toContainText('Ustaw też w')
  await remember.evaluate((el) => el.scrollIntoView({ block: 'center' }))
  await page.waitForTimeout(LOOKED)
  const at = await box(remember)
  const [x, y] = [at.x + 20, at.y + Math.min(at.height, 30) / 2]
  await page.touchscreen.tap(x, y)
  await expect(remember).toHaveCount(0)
  expect(await page.evaluate(([a, b]) => document.elementFromPoint(a!, b!)?.closest<HTMLElement>('[data-testid]')?.dataset.testid, [x, y])).toBe('operation-same-shop')
  await page.touchscreen.tap(x, y)
  await page.waitForTimeout(LOOKED)
  expect([categoryOf(43), categoryOf(44)]).toEqual([null, null])
  await expect(same).toContainText('Ustaw też w')
})

test('dwa dotknięcia „Anuluj” w „Usunąć operację?”: pytanie o wpisaną kwotę, które wchodzi w to miejsce, zostaje', async ({ page }) => {
  await openOperations(page)
  await page.getByTestId('operations-show-earlier').tap()
  await card(page, 'Kiosk Gamma').getByTestId('operation-row').tap()
  await page.getByTestId('operation-amount').tap()
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.type('19')
  await page.getByTestId('operation-delete').evaluate((el: HTMLElement) => el.click())
  const guard = page.getByTestId('operation-guard')
  await expect(guard).toContainText('Usunąć operację?')
  const cancel = guard.getByTestId('operation-guard-cancel')
  const at = await box(cancel)
  const point = [at.x + at.width / 2, at.y + at.height / 2] as const
  await page.waitForTimeout(LOOKED)
  await page.touchscreen.tap(...point)
  await expect(guard).toContainText('Zmienić operację?')
  await page.touchscreen.tap(...point)
  await page.waitForTimeout(LOOKED)
  await expect(guard).toContainText('Zmienić operację?')
  // Read – it does what it says.
  await guard.getByTestId('operation-guard-confirm').tap()
  await expect(guard).toHaveCount(0)
  const kiosk = () => srv.drive.files(FOLDER).filter((f) => f.startsWith('transactions/')).map((f) => JSON.parse(srv.drive.read(`${FOLDER}/${f}`)!) as Record<string, unknown>).find((t) => t.counterparty === 'Kiosk Gamma')?.amount
  await expect.poll(kiosk, { timeout: 20_000 }).toBe(-zl(19))
})
