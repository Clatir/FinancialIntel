// The phone's hold and star map (iD, IP16, IP17): Ładownia – containers as cards, a new one and an edited one in sheets
// with „×”, a payment written once whatever the taps, the archive; Mapa gwiezdna – a goal added, the order by ↑ ↓, an
// archived goal's money moved once; the hold's report (a new price, a container gone quiet) decided on the phone.
import type { Page } from '@playwright/test'
import { expect, test } from './page-errors'
import { startPhoneServer, zl, type PhoneServer } from './server'
import { BIKE, FOLDER, GYM, LAPTOP, NETFLIX, RENT, TRIP, seedHold } from './id-fixture'

const CLIENT = '0a1b2c3d-1111-2222-3333-444455556666'

let srv: PhoneServer

/** The words a phone never says: keys and the mouse. */
const NO_KEYS = /Ctrl|Esc\b|Enter|Shift|Kliknij|kliknij|przeciąg|Przeciąg|dwuklik|Dwuklik|myszk|PPM/

test.beforeEach(async ({ page }) => {
  srv = await startPhoneServer()
  seedHold(srv.drive)
  await page.addInitScript((cfg) => {
    window.__FI_PHONE_TEST__ = cfg
  }, { graphBase: `${srv.url}/v1.0`, authority: `${srv.url}/v1.0`, version: '1.23.0-test' })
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
const record = (dir: string, rid: string) => driveRecords(dir).find((r) => r.id === rid)

async function openMore(page: Page, item: 'cargo' | 'starmap'): Promise<void> {
  // Cele is a tab of its own (6a, T765); Stałe koszty – a row of „Więcej”.
  if (item === 'starmap') await page.getByTestId('phone-nav-starmap').click()
  else {
    await page.getByTestId('phone-nav-more').click()
    await page.getByTestId(`phone-more-${item}`).click()
  }
  await expect(page.getByTestId(`page-${item}`)).toBeVisible()
}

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

test('Ładownia: karty zamiast tabeli, nowy kontener i zmiana kwoty w arkuszach, płatność zapisana raz, archiwizacja', async ({ page }) => {
  await connect(page)
  await openMore(page, 'cargo')
  const row = (name: string) => page.locator(`[data-testid="cargo-row"][data-name="${name}"]`)
  await expect(row('Czynsz')).toBeVisible()
  await expect(row('OC auta')).toBeVisible()
  // Cards, not a table: no header of columns; the load line and the tanks on the screen.
  await expect(page.getByTestId('cargo-columns')).toHaveCount(0)
  await expect(page.getByTestId('cargo-mass')).toBeVisible()
  await expect(page.getByTestId('cargo-tank')).toHaveCount(1)
  expect(await smallTargets(page, '[data-testid="page-cargo"]')).toEqual([])
  expect(await page.getByTestId('page-cargo').innerText()).not.toMatch(NO_KEYS)
  await fitsWidth(page)

  // A new container: a sheet with „×” (the draft stays while it is closed) and „Anuluj”.
  await page.getByTestId('cargo-add').click()
  const sheet = page.getByTestId('cargo-new')
  await expect(sheet).toBeVisible()
  await page.getByTestId('cargo-new-close').click()
  await expect(sheet).toHaveCount(0)
  await page.getByTestId('cargo-add').click()
  await expect(sheet).toBeVisible()
  await sheet.getByTestId('container-name').fill('Basen')
  await sheet.getByTestId('container-amount').click()
  await sheet.getByTestId('container-amount').fill('95')
  await sheet.getByTestId('container-amount').blur()
  // Three fields, the rest folded (D167).
  await expect(sheet.getByTestId('container-day')).toBeVisible()
  await expect(sheet.getByTestId('container-cycle')).toBeHidden()
  expect(await smallTargets(page, '[data-testid="cargo-new"]')).toEqual([])
  expect(await sheet.innerText()).not.toMatch(NO_KEYS)
  await fitsWidth(page)
  await sheet.getByTestId('cargo-new-save').click()
  await expect(sheet).toHaveCount(0)
  await expect(row('Basen')).toBeVisible()
  await expect.poll(() => driveRecords('containers').filter((c) => c.name === 'Basen').map((c) => [c.amount, c.cycleMonths]), { timeout: 20_000 }).toEqual([[zl(95), 1]])

  // The amount changed in the container's sheet.
  await row('Czynsz').click()
  const editor = page.getByTestId('cargo-editor')
  await expect(editor).toBeVisible()
  expect(await smallTargets(page, '[data-testid="cargo-editor"]')).toEqual([])
  expect(await editor.innerText()).not.toMatch(NO_KEYS)
  await fitsWidth(page)
  await editor.getByTestId('container-amount').click()
  await editor.getByTestId('container-amount').fill('2100')
  await editor.getByTestId('container-amount').press('Enter')
  await expect.poll(() => record('containers', RENT)?.amount, { timeout: 20_000 }).toBe(zl(2100))

  // „Zapłacone” tapped twice at once: one payment (a payment is money – never written twice).
  await editor.getByTestId('container-paid').evaluate((el: HTMLElement) => {
    el.click()
    el.click()
  })
  await expect.poll(() => driveRecords('transactions').filter((t) => t.containerId === RENT).length, { timeout: 20_000 }).toBe(1)
  await page.waitForTimeout(1500)
  expect(driveRecords('transactions').filter((t) => t.containerId === RENT).map((t) => t.amount)).toEqual([-zl(2100)])

  // Archived: gone from the list, back with „zarchiwizowane”.
  await editor.getByTestId('container-archived').click()
  await expect.poll(() => record('containers', RENT)?.archived, { timeout: 20_000 }).toBe(true)
  await page.getByTestId('cargo-editor-close').click()
  await expect(editor).toHaveCount(0)
  await expect(row('Czynsz')).toHaveCount(0)
  await page.getByTestId('cargo-show-archived').check()
  await expect(row('Czynsz')).toBeVisible()
})

test('Ładownia: nowa cena zaktualizowana raz, propozycja z historii jako karta', async ({ page }) => {
  await connect(page)
  await openMore(page, 'cargo')
  const proposal = page.locator('[data-testid="cargo-proposal"][data-name="WODOCIĄGI"]')
  await expect(proposal).toBeVisible()
  expect(await smallTargets(page, '[data-testid="cargo-proposals"]')).toEqual([])
  await proposal.getByTestId('cargo-proposal-edit').click()
  const sheet = page.getByTestId('cargo-new')
  await expect(sheet).toBeVisible()
  await expect(sheet.getByTestId('container-name')).toHaveValue('WODOCIĄGI')
  await sheet.getByTestId('cargo-new-cancel').click()
  await expect(sheet).toHaveCount(0)

  await page.locator('[data-testid="cargo-row"][data-name="Netflix"]').click()
  const price = page.getByTestId('container-price')
  await expect(price).toContainText('43,00 zł → 49,00 zł')
  await price.getByTestId('container-price-update').evaluate((el: HTMLElement) => {
    el.click()
    el.click()
  })
  await expect.poll(() => (record('containers', NETFLIX)?.past as unknown[] | undefined)?.length, { timeout: 20_000 }).toBe(1)
  await page.waitForTimeout(1500)
  expect(record('containers', NETFLIX)).toMatchObject({ amount: zl(49) })
  expect((record('containers', NETFLIX)?.past as unknown[]).length).toBe(1)
})

test('„Do zrobienia”: stałe koszty załatwiane na telefonie w wierszu – nowa cena i opłata bez płatności', async ({ page }) => {
  await connect(page)
  await page.getByTestId('phone-nav-more').click()
  await page.getByTestId('phone-nav-inbox').click()
  const price = page.locator('[data-testid="inbox-item"][data-kind="cargo"]')
  await expect(price).toHaveCount(1)
  await expect(price).toContainText('Netflix: nowa cena')
  // The gym overdue and gone quiet: one row with the answers of both (it was two).
  const gym = page.locator('[data-testid="inbox-item"][data-kind="fees"]').filter({ hasText: 'Siłownia' })
  await expect(gym).toHaveCount(1)
  await expect(page.getByTestId('page-inbox')).not.toContainText('na komputerze')
  expect(await smallTargets(page, '[data-testid="page-inbox"]')).toEqual([])
  // The new price: one tap in the row – a double tap writes it once.
  await price.getByTestId('inbox-price').evaluate((el: HTMLElement) => {
    el.click()
    el.click()
  })
  await expect(price).toHaveCount(0)
  await expect.poll(() => record('containers', NETFLIX)?.amount, { timeout: 20_000 }).toBe(zl(49))
  expect((record('containers', NETFLIX)?.past as unknown[]).length).toBe(1)
  // „Zrezygnowano”: the fee leaves the fixed costs; the row's text leads to its editor.
  await gym.getByTestId('inbox-lead').click()
  await expect(page.getByTestId('cargo-editor')).toContainText('Siłownia')
  await page.getByTestId('cargo-editor-close').click()
  await page.getByTestId('phone-nav-more').click()
  await page.getByTestId('phone-nav-inbox').click()
  await gym.getByTestId('inbox-drop').click()
  await expect(gym).toHaveCount(0)
  await expect.poll(() => record('containers', GYM)?.archived, { timeout: 20_000 }).toBe(true)
})

test('Mapa gwiezdna: kolejność przyciskami ↑ ↓, nowy cel w arkuszu, archiwizacja z przeniesieniem pieniędzy raz', async ({ page }) => {
  await connect(page)
  await openMore(page, 'starmap')
  const names = () => page.locator('[data-testid="starmap-goal"]').evaluateAll((els) => els.map((e) => e.getAttribute('data-name')))
  await expect.poll(names).toEqual(['Wakacje', 'Rower', 'Laptop'])
  expect(await smallTargets(page, '[data-testid="page-starmap"]')).toEqual([])
  expect(await page.getByTestId('page-starmap').innerText()).not.toMatch(NO_KEYS)
  await fitsWidth(page)
  // The goals are not draggable on the phone (the finger scrolls).
  await expect(page.locator('[data-testid="starmap-goal"]').first()).toHaveAttribute('draggable', 'false')

  // ↑ ↓: one place each, saved on OneDrive.
  const goal = (name: string) => page.locator(`[data-testid="starmap-goal"][data-name="${name}"]`)
  await goal('Wakacje').getByTestId('starmap-down').click()
  await expect.poll(names).toEqual(['Rower', 'Wakacje', 'Laptop'])
  await goal('Laptop').getByTestId('starmap-up').click()
  await expect.poll(names).toEqual(['Rower', 'Laptop', 'Wakacje'])
  await expect.poll(() => [BIKE, LAPTOP, TRIP].map((g) => record('goals', g)?.priority), { timeout: 20_000 }).toEqual([1, 2, 3])
  await expect(goal('Rower').getByTestId('starmap-up')).toBeDisabled()
  await expect(goal('Wakacje').getByTestId('starmap-down')).toBeDisabled()

  // A new goal: a sheet with „×” (the typed words stay) and „Dodaj cel” at the end of the list.
  await page.getByTestId('starmap-new-open').click()
  const sheet = page.getByTestId('starmap-new')
  await expect(sheet).toBeVisible()
  await sheet.getByTestId('starmap-new-name').fill('Aparat')
  await page.getByTestId('starmap-new-close').click()
  await expect(sheet).toHaveCount(0)
  await page.getByTestId('starmap-new-open').click()
  await expect(sheet.getByTestId('starmap-new-name')).toHaveValue('Aparat')
  await sheet.getByTestId('starmap-new-target').click()
  await sheet.getByTestId('starmap-new-target').fill('2500')
  await sheet.getByTestId('starmap-new-target').blur()
  expect(await smallTargets(page, '[data-testid="starmap-new"]')).toEqual([])
  expect(await sheet.innerText()).not.toMatch(NO_KEYS)
  await sheet.getByTestId('starmap-new-add').click()
  await expect(sheet).toHaveCount(0)
  await expect.poll(names).toEqual(['Rower', 'Laptop', 'Wakacje', 'Aparat'])
  await expect.poll(() => driveRecords('goals').filter((g) => g.name === 'Aparat').map((g) => [g.target, g.priority]), { timeout: 20_000 }).toEqual([[zl(2500), 4]])

  // Archived with its money to another goal: the sheet asks, the transfer is written once whatever the taps.
  await expect(goal('Wakacje').getByTestId('starmap-amount')).toHaveText('2 500,00 zł')
  await goal('Wakacje').getByTestId('starmap-archive').click()
  const money = page.getByTestId('starmap-money')
  await expect(money).toBeVisible()
  expect(await smallTargets(page, '[data-testid="starmap-money"]')).toEqual([])
  expect(await money.innerText()).not.toMatch(NO_KEYS)
  await fitsWidth(page)
  await money.getByTestId('starmap-money-goal').check()
  await money.getByLabel('Cel', { exact: true }).selectOption({ label: 'Laptop' })
  await money.getByTestId('starmap-money-ok').evaluate((el: HTMLElement) => {
    el.click()
    el.click()
  })
  await expect.poll(() => (record('goals', TRIP)?.transfers as unknown[] | undefined)?.length, { timeout: 20_000 }).toBe(1)
  await page.waitForTimeout(1500)
  expect(record('goals', TRIP)).toMatchObject({ archived: true })
  expect((record('goals', TRIP)?.transfers as Array<{ to: string; amount: number }>).map((t) => [t.to, t.amount])).toEqual([[LAPTOP, zl(2500)]])
  await expect(page.getByTestId('starmap-archived-row')).toHaveCount(1)
  await expect(goal('Laptop').getByTestId('starmap-amount')).toHaveText('2 500,00 zł')
})

test('„Do zrobienia” na telefonie: zaległa opłata z „Zapłacone poza budżetem” i „Płacę dalej” pod „…”, jak na komputerze', async ({ page }) => {
  await connect(page)
  await page.getByTestId('phone-nav-more').click()
  await page.getByTestId('phone-nav-inbox').click()
  const gym = page.locator('[data-testid="inbox-item"][data-kind="fees"]').filter({ hasText: 'Siłownia' })
  await expect(gym.getByTestId('inbox-pay')).toHaveText('Zapłacone dziś')
  await gym.getByTestId('inbox-more').click()
  const menu = page.getByTestId('inbox-more-list')
  await expect(menu.getByRole('menuitem')).toHaveText(['Zapłacone poza budżetem', 'Płacę dalej', 'Pokaż w Stałych kosztach'])
  expect(await smallTargets(page, '[data-testid="inbox-more-list"]')).toEqual([])
  // The earlier months' dues settled, nothing written as paid; „Cofnij” brings them back.
  await menu.getByRole('menuitem', { name: 'Zapłacone poza budżetem' }).click()
  await expect.poll(() => record('containers', GYM)?.aliveAt ?? null, { timeout: 20_000 }).not.toBeNull()
  expect(driveRecords('transactions').filter((t) => t.containerId === GYM)).toHaveLength(4)
  await page.getByTestId('toast').filter({ hasText: 'Siłownia' }).getByTestId('toast-action').click()
  await expect.poll(() => record('containers', GYM)?.aliveAt ?? null, { timeout: 20_000 }).toBeNull()
  await expect(gym).toContainText('terminy bez płatności')
  await gym.getByTestId('inbox-more').click()
  await page.getByRole('menuitem', { name: 'Pokaż w Stałych kosztach' }).click()
  await expect(page.getByTestId('cargo-editor')).toContainText('Siłownia')
})

test('Ładownia: podwójne dotknięcie nie odpowiada na własne pytanie (kosz) i nie dodaje opłaty ponad limit dwa razy', async ({ page }) => {
  await connect(page)
  await openMore(page, 'cargo')
  // The bin: the question takes its place; the second tap of a double tap is not „Usuń na pewno”.
  await page.locator('[data-testid="cargo-row"][data-name="Czynsz"]').click()
  const editor = page.getByTestId('cargo-editor')
  await editor.getByTestId('container-delete').click()
  await editor.getByTestId('container-delete-confirm').click()
  await expect(editor.getByTestId('container-delete-ask')).toBeVisible()
  await page.waitForTimeout(1500)
  expect(record('containers', RENT)).toBeTruthy()
  await expect(editor).toBeVisible()
  // A tap after the time answers.
  await editor.getByTestId('container-delete-confirm').click()
  await expect.poll(() => record('containers', RENT), { timeout: 20_000 }).toBeFalsy()
  await expect(editor).toHaveCount(0)

  // A fee over the limit: said above the button, no second question – a double tap adds it once (D167).
  await page.getByTestId('cargo-add').click()
  const sheet = page.getByTestId('cargo-new')
  await sheet.getByTestId('container-name').fill('Kredyt')
  await sheet.getByTestId('container-amount').click()
  await sheet.getByTestId('container-amount').fill('5000')
  await sheet.getByTestId('container-amount').blur()
  await expect(sheet.getByTestId('cargo-over-warning')).toContainText('Ponad limit stałych kosztów')
  await sheet.getByTestId('cargo-new-save').evaluate((el: HTMLElement) => {
    el.click()
    el.click()
  })
  await expect(sheet).toHaveCount(0)
  await expect.poll(() => driveRecords('containers').filter((c) => c.name === 'Kredyt').length, { timeout: 20_000 }).toBe(1)
  await page.waitForTimeout(1500)
  expect(driveRecords('containers').filter((c) => c.name === 'Kredyt')).toHaveLength(1)
})

test('Ładownia: szkic ukryty „×” nie otwiera się sam po powrocie na ekran', async ({ page }) => {
  await connect(page)
  await openMore(page, 'cargo')
  await page.getByTestId('cargo-add').click()
  const sheet = page.getByTestId('cargo-new')
  await sheet.getByTestId('container-name').fill('Szkic')
  await page.getByTestId('cargo-new-close').click()
  await expect(sheet).toHaveCount(0)
  await page.getByTestId('phone-nav-bridge').click()
  await expect(page.getByTestId('page-bridge')).toBeVisible()
  await openMore(page, 'cargo')
  await expect(sheet).toHaveCount(0)
  // The hint brings it back with what was typed.
  await page.getByTestId('cargo-add').click()
  await expect(sheet.getByTestId('container-name')).toHaveValue('Szkic')
})
