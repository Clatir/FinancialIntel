// The phone's docking (1.24.0, IP15, IP24 – D109): ICT Trade Journal's folder on OneDrive found by the phone itself and
// only read – the payouts on Pulpit and in „Do zrobienia”, the docking window as a sheet with „×”, a split saved once whatever
// the taps, Portfel XTB after 3 working days, the scenario's goal on Mapa gwiezdna (written in the background as a
// computer writes it); nothing ever sent into ICTTJ's folder. Without the folder: „Dokowanie na komputerze”, then a folder
// typed in „Telefon”.
import type { Page } from '@playwright/test'
import { expect, test } from './page-errors'
import { startPhoneServer, zl, type PhoneServer } from './server'
import { FOLDER, ICTJ_FOLDER, INFLOW, OLD, PAID, TRIP, WALLET, dockDays, ictjState, seedBudget, seedIctjDock } from './dok-fixture'

const CLIENT = '0a1b2c3d-1111-2222-3333-444455556666'
/** The words a phone never says: keys and the mouse. */
const NO_KEYS = /Ctrl|Esc\b|Enter|Shift|Kliknij|kliknij|przeciąg|Przeciąg|dwuklik|Dwuklik|myszk|PPM/

let srv: PhoneServer

test.beforeEach(async ({ page }) => {
  srv = await startPhoneServer()
  await page.addInitScript((cfg) => {
    window.__FI_PHONE_TEST__ = cfg
  }, { graphBase: `${srv.url}/v1.0`, authority: `${srv.url}/v1.0`, version: '1.24.0-test' })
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

/** ICTTJ's files in FI's folder: never (the phone's copy of ICTTJ's folder is its own – never pushed). */
const ictjInFi = () => srv.drive.files(FOLDER).filter((f) => /^(payouts|forecasts|trades)\/|^journal\.json$/.test(f))

/** What a finger would miss: a control (or the label around it) under 44 pt in a screen or a sheet. */
async function smallTargets(page: Page, roots: string): Promise<string[]> {
  return page.evaluate((sel) => {
    const out: string[] = []
    for (const root of document.querySelectorAll(sel)) {
      for (const el of root.querySelectorAll<HTMLElement>('button, a[href], select, textarea, input, [role="switch"]')) {
        if ((el as HTMLInputElement).type === 'hidden' || getComputedStyle(el).visibility === 'hidden') continue
        const own = el.getBoundingClientRect()
        if (!own.width && !own.height) continue
        const box = (el.closest('label') ?? el).getBoundingClientRect()
        if (box.height < 43.5 || box.width < 43.5) out.push(`${el.getAttribute('data-testid') ?? el.tagName} ${Math.round(box.width)}x${Math.round(box.height)}`)
      }
    }
    return out
  }, roots)
}

/** No side scrolling: the screen and its sheets fit the phone's width. */
async function fitsWidth(page: Page): Promise<void> {
  const over = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('main, [role="dialog"]')].filter((el) => el.scrollWidth > el.clientWidth + 1).map((el) => el.getAttribute('data-testid') ?? el.tagName))
  expect(over).toEqual([])
}

test('Dokowanie: folder ICTTJ znaleziony sam, wypłata z podziałem, Portfel XTB po 3 dniach roboczych zapisany raz, cel ze scenariusza – w folderze ICTTJ nic', async ({ page, pageErrors }) => {
  seedBudget(srv.drive, { forecast: true })
  seedIctjDock(srv.drive)
  srv.drive.guard(ICTJ_FOLDER)
  const ictjBefore = ictjState(srv.drive)
  const { old } = dockDays()
  await connect(page)

  // Found after the first sync and read: the three payouts on Mostek.
  const panel = page.getByTestId('bridge-docking')
  const rows = panel.getByTestId('docking-row')
  await expect(rows).toHaveCount(3, { timeout: 30_000 })
  const paid = rows.filter({ hasText: '1 000,00' })
  const late = rows.filter({ hasText: '500,00' })
  const fresh = rows.filter({ hasText: '300,00' })
  await expect(paid).toHaveAttribute('data-state', 'pending')
  // 3 working days: the payout of 10 days ago without a pair in mBank → Portfel XTB; today's waits for the bank.
  await expect(late).toHaveAttribute('data-state', 'pending')
  await expect(late).toContainText('Portfel XTB?')
  await expect(fresh).toHaveAttribute('data-state', 'waiting')
  await expect(fresh).not.toContainText('Portfel XTB?')
  await expect(page.getByTestId('docking-ictj-state')).toHaveCount(0)
  expect(await smallTargets(page, '[data-testid="bridge-docking"]')).toEqual([])
  expect(await panel.innerText()).not.toMatch(NO_KEYS)
  await fitsWidth(page)

  // „Do zrobienia”: the split decided on the phone – the two payouts to dock (the waiting one is only announced).
  await page.getByTestId('phone-nav-more').click()
  await page.getByTestId('phone-nav-inbox').click()
  const reports = page.locator('[data-testid="inbox-item"][data-kind="dock"][data-group="todo"]')
  await expect(reports).toHaveCount(2)
  await expect(page.locator('[data-testid="inbox-item"][data-kind="dock"][data-group="info"]')).toHaveCount(1)
  await expect(page.getByTestId('page-inbox')).not.toContainText('na komputerze')
  expect(await smallTargets(page, '[data-testid="page-inbox"]')).toEqual([])
  // The sure pair with its split said; „Inaczej…”: the docking sheet; „×” closes it, nothing written.
  await expect(reports.filter({ hasText: '1 000,00' })).toContainText('do bufora')
  await reports.filter({ hasText: '1 000,00' }).getByTestId('inbox-open').click()
  const sheet = page.getByTestId('docking-dialog')
  await expect(sheet).toBeVisible()
  await expect(sheet.getByTestId('docking-account')).toContainText('mBank')
  await page.getByTestId('docking-dialog-close').click()
  await expect(sheet).toHaveCount(0)
  expect(driveRecords('dockings')).toEqual([])

  // The paired payout split on Mostek: 100 zł to the hull, the rest to the shields.
  await page.getByTestId('phone-nav-bridge').click()
  await paid.click()
  await expect(sheet).toBeVisible()
  await expect(sheet.getByTestId('docking-source')).toContainText('Bieżące')
  await expect(sheet.getByTestId('docking-shields')).toHaveText('1 000,00 zł')
  expect(await smallTargets(page, '[data-testid="docking-dialog"]')).toEqual([])
  expect(await sheet.innerText()).not.toMatch(NO_KEYS)
  await fitsWidth(page)
  const hull = sheet.getByTestId('docking-hull')
  await hull.click()
  await hull.fill('100')
  await hull.press('Enter')
  await expect(sheet.getByTestId('docking-shields')).toHaveText('900,00 zł')
  await sheet.getByTestId('docking-confirm').click()
  await expect(sheet).toHaveCount(0)
  await expect(paid).toHaveAttribute('data-state', 'docked')
  await expect
    .poll(() => driveRecords('dockings').map((d) => [d.ictjEntryId, d.pool, d.transactionId, d.split]), { timeout: 20_000 })
    .toEqual([[PAID, 'current', INFLOW, { shields: zl(900), hull: zl(100), goals: {}, taxHold: 0 }]])

  // The scenario chosen on a computer: its goal written by the phone too (the same id – never a second goal).
  await expect.poll(() => driveRecords('goals').map((g) => [g.id, g.name, g.target, g.source]), { timeout: 30_000 }).toEqual([[TRIP, 'Wakacje', zl(3000), 'ictj']])

  // Portfel XTB, the pool Cele straight into the scenario's goal: a double tap docks once – „Cofnij” takes it all back.
  await late.click()
  await expect(sheet.getByTestId('docking-account')).toContainText('Portfel XTB')
  await expect(sheet.getByTestId('docking-goal')).toHaveValue('500,00')
  await sheet.getByTestId('docking-confirm').evaluate((el: HTMLElement) => {
    el.click()
    el.click()
  })
  await expect(sheet).toHaveCount(0)
  await expect(late).toHaveAttribute('data-state', 'docked')
  const docked = page.getByTestId('toast').filter({ hasText: 'Podzielono 500,00' })
  await expect(docked).toHaveCount(1)
  await expect(docked).toContainText('na Portfelu XTB')
  await docked.getByTestId('toast-action').click()
  await expect(late).toHaveAttribute('data-state', 'pending')
  await expect
    .poll(() => [driveRecords('dockings').filter((d) => d.ictjEntryId === OLD).length, driveRecords('transactions').filter((t) => t.accountId === WALLET).length], { timeout: 20_000 })
    .toEqual([0, 0])
  // Docked again: one operation on Portfel XTB on the payout's day, one docking.
  await late.click()
  await sheet.getByTestId('docking-confirm').click()
  await expect(sheet).toHaveCount(0)
  await expect(late).toHaveAttribute('data-state', 'docked')
  await expect
    .poll(() => driveRecords('transactions').filter((t) => t.accountId === WALLET).map((t) => [t.kind, t.amount, t.date]), { timeout: 20_000 })
    .toEqual([['trading', zl(500), old]])
  await expect.poll(() => driveRecords('dockings').filter((d) => d.ictjEntryId === OLD).map((d) => d.pool), { timeout: 20_000 }).toEqual(['goals'])

  // Mapa gwiezdna: the scenario read on the phone, its goal with the docked money.
  await page.getByTestId('phone-nav-starmap').click()
  await expect(page.getByTestId('starmap-scenario')).toHaveText('Plan wakacyjny')
  await expect(page.locator('[data-testid="starmap-goal"][data-name="Wakacje"]').getByTestId('starmap-amount')).toHaveText('500,00 zł')
  await expect(page.getByTestId('starmap-ictj-phone')).toHaveCount(0)

  // „Telefon”: the folder found by the phone, what it read; read again by hand.
  await page.getByTestId('phone-nav-more').click()
  await page.getByTestId('phone-nav-settings').click()
  await expect(page.getByTestId('phone-ictj-path')).toHaveText('ICT Trade Journal (znaleziony)')
  await expect(page.getByTestId('phone-ictj-state')).toContainText('3 wpisy, 1 scenariusz')
  expect(await smallTargets(page, '[data-testid="phone-ictj"]')).toEqual([])
  expect(await page.getByTestId('phone-ictj').innerText()).not.toMatch(NO_KEYS)
  await page.getByTestId('phone-ictj-refresh').click()
  await expect(page.getByTestId('phone-ictj-refresh')).toBeEnabled()
  await expect(page.getByTestId('phone-ictj-problem')).toHaveCount(0)

  // ICTTJ's folder untouched: no request wrote into it, its files as they were; none of them in FI's folder.
  await expect(page.getByTestId('phone-sync')).toHaveAttribute('data-pending', '0', { timeout: 20_000 })
  expect(srv.drive.writesInto).toEqual([])
  expect(ictjState(srv.drive)).toEqual(ictjBefore)
  expect(ictjInFi()).toEqual([])
  expect(pageErrors).toEqual([])
})

test('Bez folderu ICTTJ na OneDrive: „Dokowanie na komputerze”, podział na liście tylko do wiadomości; folder wpisany w Telefon – dokowanie na telefonie', async ({ page, pageErrors }) => {
  seedBudget(srv.drive)
  await connect(page)
  // Looked for after the first sync – none: the docking stays on a computer (Mostek says so; the inflow's report too).
  const state = page.getByTestId('docking-ictj-state')
  await expect(state).toContainText('Podział wpływu na komputerze')
  await expect(page.getByTestId('docking-row')).toHaveCount(0)
  expect(await smallTargets(page, '[data-testid="bridge-docking"]')).toEqual([])
  await page.getByTestId('phone-nav-more').click()
  await page.getByTestId('phone-nav-inbox').click()
  const split = page.locator('[data-testid="inbox-item"][data-kind="dock"]')
  await expect(split).toHaveCount(1)
  await expect(split).toHaveAttribute('data-group', 'info')
  await expect(split).toContainText('na komputerze')
  await expect(split.getByRole('button')).toHaveCount(0)

  // Its words lead to „Telefon” → Folder ICT Trade Journal: none found.
  await page.getByTestId('phone-nav-bridge').click()
  await state.click()
  await expect(page.getByTestId('phone-ictj')).toBeVisible()
  await expect(page.getByTestId('phone-ictj-path')).toHaveText('nie znaleziono')

  // ICTTJ's folder made later one level below the main folder: typed by hand (a wrong name refused with its reason).
  const place = 'Dokumenty/Dziennik'
  seedIctjDock(srv.drive, place)
  srv.drive.guard(place)
  const ictjBefore = ictjState(srv.drive, place)
  await page.getByTestId('phone-ictj-change').click()
  await page.getByTestId('phone-ictj-input').fill('Dokumenty/Nie ma')
  await page.getByTestId('phone-ictj-use').click()
  await expect(page.getByTestId('phone-ictj-message')).toContainText('Na OneDrive nie ma folderu „Dokumenty/Nie ma”')
  await page.getByTestId('phone-ictj-input').fill('dokumenty/dziennik')
  await page.getByTestId('phone-ictj-use').click()
  await expect(page.getByTestId('phone-ictj-path')).toHaveText(place)
  await expect(page.getByTestId('phone-ictj-state')).toContainText('3 wpisy')
  await expect(page.getByTestId('phone-ictj-message')).toHaveCount(0)

  // Read: the docking on the phone – the inflow paired with its payout.
  await page.getByTestId('phone-nav-bridge').click()
  await expect(page.getByTestId('docking-ictj-state')).toHaveCount(0)
  const rows = page.getByTestId('bridge-docking').getByTestId('docking-row')
  await expect(rows).toHaveCount(3)
  await expect(rows.filter({ hasText: '1 000,00' })).toHaveAttribute('data-state', 'pending')
  await page.getByTestId('phone-nav-more').click()
  await page.getByTestId('phone-nav-inbox').click()
  await expect(page.locator('[data-testid="inbox-item"][data-kind="dock"][data-group="todo"]')).toHaveCount(2)
  await expect(page.getByTestId('page-inbox')).not.toContainText('na komputerze')
  // No scenario chosen on a computer: the phone never chooses one (no goal written).
  expect(driveRecords('goals')).toEqual([])
  expect(srv.drive.writesInto).toEqual([])
  expect(ictjState(srv.drive, place)).toEqual(ictjBefore)
  expect(ictjInFi()).toEqual([])
  expect(pageErrors).toEqual([])
})
