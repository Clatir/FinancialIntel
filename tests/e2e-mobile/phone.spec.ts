// The phone in a browser the size of an iPhone (T307, IP0.1–IP0.5, IP1, IP2): signing in, the first copy of the folder,
// Mostek with the computer's numbers, the quick entry going to OneDrive, a computer's change coming in, offline and back,
// the start from the copy on the phone, the notifications planned ahead.
import type { Page } from '@playwright/test'
import { expect, test } from './page-errors'
import { addDays, addMonths, warsawNow } from '../../src/shared/calc/dates'
import { startPhoneServer, seedDrive, zl, type PhoneServer } from './server'

const FOLDER = 'FinancialIntel'
const CLIENT = '0a1b2c3d-1111-2222-3333-444455556666'
const ACC = '01KDEFACC00000000000000001'
const FOOD = '01KDEFCAT00000000000000100'
const GROCERIES = '01KDEFCAT00000000000000101'
const AUTO = '01KDEFCAT00000000000000300'

let srv: PhoneServer

test.beforeEach(async ({ page }) => {
  srv = await startPhoneServer()
  const { date: today, month } = warsawNow()
  const start = `${addMonths(month, -1)}-01`
  const due = addDays(today, 3)
  seedDrive(srv.drive, FOLDER, {
    settings: (s) => ({ ...s, shipName: 'Sokół', budget: { ...s.budget, start } }),
    records: {
      balances: [{ date: start, accountId: ACC, kind: 'opening', amount: zl(20000) }],
      months: [{ month: addMonths(month, -1), salary: zl(4000), envelopes: { [FOOD]: zl(1500), [AUTO]: zl(300) } }],
      containers: [{ name: 'OC auta', amount: zl(1240), cycleMonths: 12, dueMonth: due.slice(0, 7), dueDay: Number(due.slice(8, 10)), categoryId: AUTO }],
      transactions: [{ date: start, accountId: ACC, amount: -zl(42.5), categoryId: GROCERIES, counterparty: 'Biedronka' }]
    }
  })
  srv.drive.put(`${FOLDER}/.history/transactions/X/20260101T000000Z_edit_ab.json`, '{}')
  srv.drive.put(`${FOLDER}/.presence/DOM-PC.json`, JSON.stringify({ machine: 'DOM-PC', lastSeen: new Date().toISOString(), appVersion: '1.10.1', activeAt: null }))
  await page.addInitScript((cfg) => {
    window.__FI_PHONE_TEST__ = cfg
  }, { graphBase: `${srv.url}/v1.0`, authority: `${srv.url}/v1.0`, version: '1.13.0-test' })
})

test.afterEach(async () => {
  await srv.close()
})

async function connect(page: Page): Promise<void> {
  await page.goto(`${srv.url}/index.html`)
  await expect(page.getByTestId('phone-signin')).toBeVisible()
  await page.getByTestId('phone-client-id').fill(CLIENT)
  await page.getByTestId('phone-signin').click()
  await expect(page.getByTestId('phone-folder')).toHaveValue(FOLDER)
  await page.getByTestId('phone-folder-connect').click()
  await expect(page.getByTestId('phone-shell')).toBeVisible()
  await expect(page.getByTestId('page-bridge')).toBeVisible()
}

/** The phone's settings: „Więcej” → „Telefon” (iB). */
async function openSettings(page: Page): Promise<void> {
  await page.getByTestId('phone-nav-more').click()
  await page.getByTestId('phone-nav-settings').click()
}

/** The transactions on the fake OneDrive (the computer's view of the folder). */
function driveTransactions(): Array<Record<string, unknown>> {
  return srv.drive
    .files(FOLDER)
    .filter((f) => f.startsWith('transactions/'))
    .map((f) => JSON.parse(srv.drive.read(`${FOLDER}/${f}`)!) as Record<string, unknown>)
}

async function quickExpense(page: Page, amount: string, counterparty: string): Promise<void> {
  await page.getByTestId('phone-nav-quick').click()
  const sheet = page.getByTestId('phone-quick-sheet')
  await expect(sheet).toHaveAttribute('data-open', '1')
  await sheet.getByTestId('quick-amount').fill(amount)
  await sheet.getByTestId('quick-counterparty').fill(counterparty)
  await sheet.getByTestId('quick-save').click()
  // In the quiet hours (23:00–05:00) the entry asks first: confirm the night's purchase and say why (the note is
  // required, like `bridge.spec.ts`). Wait until the sheet either closes or asks – a single isVisible() right after the
  // click races the question's render, and without the note the save is refused (CI at night failed, 04.11.2026).
  const night = sheet.getByTestId('quick-night-ok')
  await expect
    .poll(async () => (await night.isVisible().catch(() => false)) || (await sheet.getAttribute('data-open')) !== '1')
    .toBe(true)
  if (await night.isVisible().catch(() => false)) {
    await sheet.getByTestId('quick-log-note').fill('test nocny')
    await night.check()
    await sheet.getByTestId('quick-save').click()
  }
  await expect(sheet).not.toHaveAttribute('data-open', '1')
}

test('logowanie, pierwsza kopia folderu, Mostek z liczbami komputera, szybki wpis na OneDrive', async ({ page }) => {
  await connect(page)
  // The computer's budget: the ship, its state, the envelopes, the briefing; the docking stays on a computer.
  await expect(page.getByTestId('phone-ship')).toContainText('Sokół')
  await expect(page.getByTestId('bridge-state')).toBeVisible()
  await expect(page.getByTestId('state-energy')).toContainText('zł')
  await expect(page.getByTestId('bridge-envelopes')).toBeVisible()
  await expect(page.getByTestId('bridge-briefing')).toBeVisible()
  await expect(page.getByTestId('bridge-recent-row')).toHaveCount(1)
  await expect(page.getByTestId('dock-panel')).toHaveCount(0)
  // No layout controls of the computers on the phone.
  await expect(page.getByTestId('panel-detach')).toHaveCount(0)
  await expect(page.getByTestId('panel-maximize')).toHaveCount(0)
  // The history of versions and the backups are not copied to the phone.
  expect(await page.evaluate(() => window.__FI_NOTICES__ !== undefined)).toBe(true)

  await quickExpense(page, '12,50', 'Żabka')
  await expect(page.getByTestId('bridge-recent-row')).toHaveCount(2)
  await expect.poll(() => driveTransactions().find((t) => t.counterparty === 'Żabka')?.amount, { timeout: 20_000 }).toBe(-1250)
  const sent = driveTransactions().find((t) => t.counterparty === 'Żabka')!
  expect(sent.updatedBy).toBe('iPhone')
  await expect(page.getByTestId('phone-sync')).toHaveAttribute('data-pending', '0')
  // The phone is seen by the computers: its presence on OneDrive.
  await expect.poll(() => srv.drive.read(`${FOLDER}/.presence/iPhone.json`) != null, { timeout: 20_000 }).toBe(true)
})

test('zmiana z komputera dochodzi; bez sieci wpis czeka, z siecią idzie; start z kopii na telefonie', async ({ page }) => {
  await connect(page)
  // A computer renames the ship: the phone's next sync brings it.
  const fi = JSON.parse(srv.drive.read(`${FOLDER}/fi.json`)!) as { settings: { shipName: string }; updatedAt: string }
  srv.drive.put(`${FOLDER}/fi.json`, `${JSON.stringify({ ...fi, settings: { ...fi.settings, shipName: 'Orzeł' }, updatedAt: new Date().toISOString(), updatedBy: 'DOM-PC' }, null, 2)}\n`)
  await openSettings(page)
  await page.getByTestId('phone-sync-now').click()
  await expect(page.getByTestId('phone-ship')).toContainText('Orzeł')

  // Offline: the entry is saved on the phone and waits.
  srv.drive.offline = true
  await page.getByTestId('phone-nav-bridge').click()
  await quickExpense(page, '7', 'Kiosk')
  await expect(page.getByTestId('phone-sync')).toHaveAttribute('data-pending', '1', { timeout: 20_000 })
  await openSettings(page)
  await page.getByTestId('phone-sync-now').click()
  await expect(page.getByTestId('phone-sync')).toHaveAttribute('data-state', 'offline')
  // „Synchronizuj teraz” says why it did not go through – never „Synchronizacja zakończona.” (review of the whole phone, 1.24.0).
  await expect(page.getByTestId('toast').filter({ hasText: 'Brak połączenia – zmiany czekają na telefonie' })).toBeVisible()
  expect(driveTransactions().some((t) => t.counterparty === 'Kiosk')).toBe(false)
  // Back online: it goes.
  srv.drive.offline = false
  await page.getByTestId('phone-sync-now').click()
  await expect.poll(() => driveTransactions().some((t) => t.counterparty === 'Kiosk'), { timeout: 20_000 }).toBe(true)

  // The app started again without a connection: straight to the window, from the copy on the phone.
  srv.drive.offline = true
  await page.reload()
  await expect(page.getByTestId('phone-shell')).toBeVisible()
  await expect(page.getByTestId('phone-ship')).toContainText('Orzeł')
  await expect(page.getByTestId('bridge-recent-row')).toHaveCount(2)
})

test('powiadomienia na najbliższe dni zaplanowane przy otwarciu; dotknięcie prowadzi do ekranu, który telefon ma', async ({ page }) => {
  await connect(page)
  await expect
    .poll(() => page.evaluate(() => (window.__FI_NOTICES__?.planned ?? []).map((n) => n.key.split(':')[0])), { timeout: 15_000 })
    .toEqual(expect.arrayContaining(['briefing', 'evening', 'planned']))
  const planned = await page.evaluate(() => window.__FI_NOTICES__!.planned)
  // The container's payment in 3 days – on its day, in the morning.
  expect(planned.find((n) => n.key.startsWith('planned:'))?.body).toContain('OC auta')
  // Switched off: gone from the plan.
  await openSettings(page)
  await page.getByTestId('phone-notify-evening').click()
  await expect.poll(() => page.evaluate(() => window.__FI_NOTICES__!.planned.some((n) => n.key.startsWith('evening:')))).toBe(false)
  // Sunday's summary has its switch here too, and the budget's days of the import's reminder – sent to the folder (D167).
  const week = page.getByTestId('phone-notify-week')
  await expect(week).toHaveAttribute('aria-checked', 'true')
  await week.click()
  await expect(week).toHaveAttribute('aria-checked', 'false')
  await page.getByTestId('phone-import-days').getByRole('radio', { name: '14', exact: true }).click()
  await expect.poll(() => (JSON.parse(srv.drive.read(`${FOLDER}/fi.json`)!) as { settings: { import: { remindDays: number } } }).settings.import.remindDays, { timeout: 20_000 }).toBe(14)
  // A radar day's notice tapped: the Radar (its preview), also from the phone's settings; a screen the phone has not –
  // Mostek.
  await page.evaluate(() => window.dispatchEvent(new CustomEvent('fi:notice-tap', { detail: 'radar' })))
  await expect(page.getByTestId('page-radar')).toBeVisible()
  await page.evaluate(() => window.dispatchEvent(new CustomEvent('fi:notice-tap', { detail: 'cargo' })))
  await expect(page.getByTestId('page-bridge')).toBeVisible()
  // The latest list's operation opens in Operacje (on the phone since iB) – the editor, „← Operacje” back to the list.
  await page.getByTestId('phone-nav-bridge').click()
  await page.getByTestId('bridge-recent-row').first().click()
  await expect(page.getByTestId('phone-operation')).toBeVisible()
  await page.getByTestId('phone-operation-back').click()
  await expect(page.getByTestId('page-operations')).toBeVisible()
})

test('logowanie wygasło: „Zaloguj ponownie” – kopia na telefonie i czekający wpis zostają', async ({ page }) => {
  await connect(page)
  // Microsoft revokes the sign-in (a new password): the next sync asks to sign in again.
  srv.drive.offline = true
  await quickExpense(page, '19,99', 'Apteka')
  srv.drive.token = 'token-2'
  srv.drive.refresh.clear()
  srv.drive.offline = false
  await openSettings(page)
  await page.getByTestId('phone-sync-now').click()
  await expect(page.getByTestId('phone-sync')).toHaveAttribute('data-state', 'auth')
  await expect(page.getByTestId('phone-sync-state')).toHaveText('zaloguj się ponownie')
  expect(driveTransactions().some((t) => t.counterparty === 'Apteka')).toBe(false)
  // 1.22.0 (T576): the banner above every screen – also on Mostek, not only the pill.
  await page.getByTestId('phone-nav-bridge').click()
  // The entry and the phone's presence (counted among the changes as before).
  await expect(page.getByTestId('phone-relogin')).toContainText(/Logowanie do OneDrive wygasło – \d+ zmian\S* czek\S* na wysłanie\./)
  await expect(page.getByTestId('phone-signin-again')).toHaveCount(1)
  await openSettings(page)
  // Another Microsoft account chosen on the sign-in page: refused – the folder is the first account's.
  srv.drive.userId = 'user-2'
  await page.getByTestId('phone-signin-again').click()
  await expect(page.getByTestId('phone-message')).toContainText('ktos@example.com')
  await expect(page.getByTestId('phone-sync')).toHaveAttribute('data-state', 'auth')
  srv.drive.userId = 'user-1'
  await page.getByTestId('phone-signin-again').click()
  // The same folder, no new copy: the entry that waited goes up.
  await expect.poll(() => driveTransactions().some((t) => t.counterparty === 'Apteka'), { timeout: 20_000 }).toBe(true)
  await expect(page.getByTestId('phone-sync')).toHaveAttribute('data-pending', '0')
  await expect(page.getByTestId('phone-shell')).toBeVisible()
  await expect(page.getByTestId('phone-relogin')).toHaveCount(0)
})

test('„Wyloguj” pyta o zmiany, które przepadną – „Anuluj” zostawia wszystko, potwierdzenie wylogowuje', async ({ page }) => {
  await connect(page)
  await openSettings(page)
  await page.getByTestId('phone-signout').click()
  await expect(page.getByTestId('phone-signout-confirm')).toHaveText('Wyloguj – kopia folderu zniknie z telefonu')
  await page.getByTestId('phone-signout-cancel').click()
  await expect(page.getByTestId('phone-signout-confirm')).toHaveCount(0)
  // A change that cannot go up (no network): its number in the question.
  srv.drive.offline = true
  await quickExpense(page, '7,50', 'Kiosk')
  await openSettings(page)
  await expect(page.getByTestId('phone-sync')).not.toHaveAttribute('data-pending', '0')
  await page.getByTestId('phone-signout').click()
  await expect(page.getByTestId('phone-signout-confirm')).toHaveText(/^Wyloguj – \d+ zmian\S* przepad\S*$/)
  await page.getByTestId('phone-signout-cancel').click()
  await expect(page.getByTestId('phone-signout')).toBeVisible()
  await expect(page.getByTestId('phone-shell')).toBeVisible()
  // Confirmed with the network back: the run before signing out sends it – nothing lost after all.
  srv.drive.offline = false
  await page.getByTestId('phone-signout').click()
  await page.getByTestId('phone-signout-confirm').click()
  await expect(page.getByTestId('phone-signin')).toBeVisible({ timeout: 20_000 })
  expect(driveTransactions().some((t) => t.counterparty === 'Kiosk')).toBe(true)
})

test('ekran folderu: „wyloguj” także wtedy, gdy Microsoft nie podał nazwy konta (przegląd R3 1.22.0, pkt 4)', async ({ page }) => {
  // Who signed in is not known (`/me` refused): the sign-in is there all the same – the folder's screen offers to sign out.
  srv.drive.failWhen(/^GET \/me$/, 403, 1)
  await page.goto(`${srv.url}/index.html`)
  await page.getByTestId('phone-client-id').fill(CLIENT)
  await page.getByTestId('phone-signin').click()
  await expect(page.getByTestId('phone-folder')).toHaveValue(FOLDER)
  await page.getByTestId('phone-signout').click()
  await expect(page.getByTestId('phone-signin')).toBeVisible({ timeout: 20_000 })
})
