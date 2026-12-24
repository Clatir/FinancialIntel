// The phone's watch (iB, IP3–IP7): Operacje – the list with the search and the month, an operation edited and sent to
// OneDrive; Meldunki – without a category to Operacje, a balance confirmed in its report, the counter in the menu;
// Plan miesiąca and Radar on the phone.
import type { Page } from '@playwright/test'
import { expect, test } from './page-errors'
import { addDays, addMonths, daysBetween, warsawNow } from '../../src/shared/calc/dates'
import { startPhoneServer, seedDrive, zl, type PhoneServer } from './server'
import { pickCategory } from '../e2e/forms'

const FOLDER = 'FinancialIntel'
const CLIENT = '0a1b2c3d-1111-2222-3333-444455556666'
const ACC = '01KDEFACC00000000000000001'
const FOOD = '01KDEFCAT00000000000000100'
const GROCERIES = '01KDEFCAT00000000000000101'
const AUTO = '01KDEFCAT00000000000000300'

let srv: PhoneServer
let today: string
let month: string

test.beforeEach(async ({ page }) => {
  srv = await startPhoneServer()
  ;({ date: today, month } = warsawNow())
  // The opening balance is unconfirmed for over 30 days (a report in Meldunki): the first of the last month, unless
  // that is 30 days ago or less (the 1st after a 30-day month, after February the 1st–3rd, in a leap year the 1st–2nd)
  // – then a month earlier.
  // The grocery stays on the first of the last month (Operacje's month before).
  const lastMonth = `${addMonths(month, -1)}-01`
  const start = daysBetween(lastMonth, today) > 30 ? lastMonth : `${addMonths(month, -2)}-01`
  const due = addDays(today, 3)
  seedDrive(srv.drive, FOLDER, {
    settings: (s) => ({ ...s, shipName: 'Sokół', budget: { ...s.budget, start } }),
    records: {
      balances: [{ date: start, accountId: ACC, kind: 'opening', amount: zl(20000) }],
      // The last month's loot already split (to the shields): days 1–7 of a month would add the report „Łupy z
      // poprzedniego miesiąca” to Meldunki – their count must not depend on the day of the month.
      months: [{ month: addMonths(month, -1), salary: zl(4000), envelopes: { [FOOD]: zl(1500), [AUTO]: zl(300) }, loot: { decidedAt: new Date().toISOString() } }],
      containers: [{ name: 'OC auta', amount: zl(1240), cycleMonths: 12, dueMonth: due.slice(0, 7), dueDay: Number(due.slice(8, 10)), categoryId: AUTO }],
      transactions: [
        { date: lastMonth, accountId: ACC, amount: -zl(42.5), categoryId: GROCERIES, counterparty: 'Biedronka' },
        { date: today, accountId: ACC, amount: -zl(18), counterparty: 'Kiosk Ruch', note: 'gazeta' },
        { date: today, accountId: ACC, amount: zl(4000), kind: 'income', counterparty: 'Pracodawca SA', title: 'Wynagrodzenie' }
      ]
    }
  })
  await page.addInitScript((cfg) => {
    window.__FI_PHONE_TEST__ = cfg
  }, { graphBase: `${srv.url}/v1.0`, authority: `${srv.url}/v1.0`, version: '1.14.0-test' })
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

test('Operacje: miesiąc, wyszukiwanie, edycja kategorii i kwoty idzie na OneDrive', async ({ page }) => {
  await connect(page)
  await page.getByTestId('phone-nav-operations').click()
  const rows = page.getByTestId('operation-row')
  // This month: the kiosk and the salary; the month before – the grocery.
  await expect(rows).toHaveCount(2)
  await page.getByTestId('operations-prev-month').click()
  await expect(rows).toHaveCount(1)
  await expect(rows.first()).toContainText('Biedronka')
  await page.getByTestId('operations-next-month').click()
  await page.getByTestId('operations-search').fill('kiosk')
  await expect(rows).toHaveCount(1)
  await expect(rows.first()).toContainText('bez kategorii')
  await rows.first().click()
  // The computers' editor over the screen.
  const editor = page.getByTestId('phone-operation')
  await expect(editor.getByTestId('operation-editor')).toBeVisible()
  await pickCategory(editor, 'operation-category', GROCERIES)
  await editor.getByTestId('operation-amount').fill('19,50')
  await editor.getByTestId('operation-amount').press('Tab')
  await page.getByTestId('phone-operation-back').click()
  await expect(rows.first()).toContainText('19,50')
  await expect(rows.first()).not.toContainText('bez kategorii')
  await expect.poll(() => driveRecords('transactions').find((t) => t.counterparty === 'Kiosk Ruch')?.amount, { timeout: 20_000 }).toBe(-1950)
  const sent = driveRecords('transactions').find((t) => t.counterparty === 'Kiosk Ruch')!
  expect(sent.categoryId).toBe(GROCERIES)
  expect(sent.updatedBy).toBe('iPhone')

  // „+ Nowa”: a new operation in the editor; back without a change – dropped, nothing written.
  await page.getByTestId('operations-search').fill('')
  await page.getByTestId('operation-new').click()
  await expect(page.getByTestId('phone-operation')).toContainText('nowa operacja')
  await page.getByTestId('phone-operation-back').click()
  await expect(rows).toHaveCount(2)

  // A field typed in and the tab changed at once: the change is kept. On the iPhone a tap on a button does not take the
  // focus (WebKit) – no blur saves the field; the click without a focus change is that tap.
  await rows.filter({ hasText: 'Pracodawca' }).click()
  await page.getByTestId('phone-operation').getByTestId('operation-note').fill('premia')
  await page.getByTestId('phone-nav-more').dispatchEvent('click')
  await expect.poll(() => driveRecords('transactions').find((t) => t.counterparty === 'Pracodawca SA')?.note, { timeout: 20_000 }).toBe('premia')
  // „Operacje” from the menu: the list, not the operation left open.
  await page.getByTestId('phone-nav-operations').click()
  await expect(page.getByTestId('page-operations')).toBeVisible()
  await expect(rows).toHaveCount(2)
})

test('Meldunki: bez kategorii do Operacji, saldo potwierdzone w meldunku, licznik w menu', async ({ page }) => {
  await connect(page)
  // The count on „Więcej” (6a, T765), the screen its row.
  const more = page.getByTestId('phone-nav-more')
  const nav = page.getByTestId('phone-nav-inbox')
  // Without a category (the kiosk) and the balance unconfirmed since the opening (more than 30 days).
  await expect(more).toHaveAttribute('data-badge', '2')
  await more.click()
  await expect(nav).toHaveAttribute('data-badge', '2')
  await nav.click()
  await expect(page.getByTestId('inbox-item')).toHaveCount(2)
  await page.locator('[data-testid="inbox-item"][data-kind="uncategorized"]').getByTestId('inbox-open').click()
  await expect(page.getByTestId('page-operations')).toBeVisible()
  await expect(page.getByTestId('operation-row')).toHaveCount(1)
  await expect(page.getByTestId('operation-row')).toContainText('Kiosk Ruch')

  // The bank's balance: a difference asks first; the balance of the operations confirms at once.
  await more.click()
  await nav.click()
  const balance = page.locator('[data-testid="inbox-item"][data-kind="balances"]')
  await balance.getByTestId('inbox-balance-other').click()
  await balance.getByTestId('inbox-balance-amount').fill('23 900')
  await balance.getByTestId('inbox-balance-confirm').click()
  await expect(balance.getByTestId('confirm-ask')).toBeVisible()
  await balance.getByTestId('inbox-balance-amount').click()
  await balance.getByTestId('inbox-balance-amount').fill('23 939,50')
  await expect(balance.getByTestId('confirm-ask')).toHaveCount(0)
  await balance.getByTestId('inbox-balance-confirm').click()
  await expect(page.locator('[data-testid="inbox-item"][data-kind="balances"]')).toHaveCount(0)
  await expect(more).toHaveAttribute('data-badge', '1')
  await expect.poll(() => driveRecords('balances').filter((b) => b.kind === 'confirmation').map((b) => b.amount), { timeout: 20_000 }).toEqual([zl(23939.5)])
  // The Sunday's „Potwierdzenie sald” notice: Meldunki (on a computer – Ustawienia → Konta).
  await page.getByTestId('phone-nav-bridge').click()
  await page.evaluate(() => window.dispatchEvent(new CustomEvent('fi:notice-tap', { detail: 'balances' })))
  await expect(page.getByTestId('page-inbox')).toBeVisible()
})

test('Plan miesiąca i Radar – miesiące do przejrzenia, płatność kontenera na osi', async ({ page }) => {
  await connect(page)
  // The briefing's reminder of the import from mBank: the import stays on a computer (no duplicates here to merge).
  await page.locator('[data-testid="briefing-item"][data-kind="import"]').first().click()
  await expect(page.getByTestId('phone-not-here')).toHaveAttribute('data-page', 'import')
  await expect(page.getByTestId('phone-not-here')).toContainText('jest tylko na komputerze.')
  await page.getByTestId('phone-nav-month').click()
  await expect(page.getByTestId('page-month')).toBeVisible()
  // The salary of the plan before (the last earlier plan); the months can be looked through.
  await expect(page.getByTestId('month-salary')).toHaveValue(/^4\s000,00$/)
  const shown = (await page.getByTestId('month-label').textContent()) ?? ''
  await page.getByTestId('month-prev').click()
  await expect(page.getByTestId('month-label')).not.toHaveText(shown)

  await page.getByTestId('phone-nav-more').click()
  await page.getByTestId('phone-more-radar').click()
  await expect(page.getByTestId('page-radar')).toBeVisible()
  // The container's payment in 3 days on the radar – its name in sight on the narrow screen.
  await expect(page.getByTestId('radar-items')).toContainText('1 240,00')
  await expect(page.getByTestId('radar-item').filter({ hasText: 'OC auta' }).getByText('OC auta', { exact: true })).toBeVisible()

  // The month's calendar (AP-42) on the narrow screen: the week fits, the day tapped says its items under the grid.
  await page.getByRole('radio', { name: 'kalendarz' }).click()
  const calendar = page.getByTestId('radar-calendar')
  await expect(calendar).toHaveAttribute('data-month', month)
  const grid = (await calendar.getByRole('grid').boundingBox())!
  expect(grid.x + grid.width).toBeLessThanOrEqual(page.viewportSize()!.width)
  await expect(page.locator(`[data-testid="radar-calendar-cell"][data-date="${today}"]`)).toHaveAttribute('data-state', 'today')
  const due = addDays(today, 3)
  if (due.slice(0, 7) !== month) await page.getByTestId('radar-calendar-next').click()
  await page.locator(`[data-testid="radar-calendar-cell"][data-date="${due}"]`).click()
  await expect(page.getByTestId('radar-calendar-day')).toHaveAttribute('data-date', due)
  await expect(page.getByTestId('radar-calendar-day').getByTestId('radar-calendar-item')).toContainText('OC auta')
  await expect(page.getByTestId('radar-calendar-day').getByTestId('radar-calendar-item')).toContainText('1 240,00 zł')
})
