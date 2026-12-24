// The phone's screens of iE (IP18–IP22): Wywiad and Ustawienia of the budget from „Więcej” (Dowództwo gone with the
// game's layer – B3, T728); the start of the budget stays on the computer (IP21) and says so; Ustawienia without the
// folder, the backups, ICTTJ's program and the updates (a computer's).
import type { Page } from '@playwright/test'
import { expect, test } from './page-errors'
import { addDays, addMonths, warsawNow } from '../../src/shared/calc/dates'
import { startPhoneServer, seedDrive, zl, type PhoneServer } from './server'

const FOLDER = 'FinancialIntel'
const CLIENT = '0a1b2c3d-1111-2222-3333-444455556666'
const MBANK = '01KDEFACC00000000000000001'
const FOOD = '01KDEFCAT00000000000000100'
const GROCERIES = '01KDEFCAT00000000000000101'

let srv: PhoneServer
let today: string
let month: string

/** The seed: a running budget three months old, the game started 40 days ago by an earlier version (nothing frozen). */
function seed(running: boolean): void {
  const start = `${addMonths(month, -3)}-01`
  const gameStart = addDays(today, -40)
  const transactions = []
  for (let d = start; d < today; d = addDays(d, 4)) transactions.push({ date: d, accountId: MBANK, amount: -zl(60), categoryId: GROCERIES, time: '19:10', counterparty: 'Sklep' })
  seedDrive(srv.drive, FOLDER, {
    settings: (s) => ({
      ...s,
      shipName: 'Sokół',
      budget: { ...s.budget, start: running ? start : null },
      layers: { ...s.layers, assumedCosts: zl(2500) },
      game: { ...s.game, start: running ? gameStart : null }
    }),
    records: running
      ? {
          balances: [{ date: start, accountId: MBANK, kind: 'opening', amount: zl(20000) }],
          months: [{ month: addMonths(month, -3), salary: zl(4000), envelopes: { [FOOD]: zl(1200) } }],
          transactions
        }
      : {}
  })
}

test.beforeEach(async ({ page }) => {
  srv = await startPhoneServer()
  ;({ date: today, month } = warsawNow())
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

const openMore = async (page: Page, item: string) => {
  await page.getByTestId('phone-nav-more').click()
  await page.getByTestId(`phone-more-${item}`).click()
}

/** Nothing of the screen sticks out of the phone's width – but what scrolls on its own (a table) may be wider inside. */
async function expectNoSideScroll(page: Page): Promise<void> {
  const over = await page.evaluate(() => {
    const main = document.querySelector('main')!
    const w = window.innerWidth
    const scrolls = (el: Element): boolean => {
      for (let p = el.parentElement; p && p !== main; p = p.parentElement) {
        const ox = getComputedStyle(p).overflowX
        if (ox === 'auto' || ox === 'scroll' || ox === 'hidden') return true
      }
      return false
    }
    const wide = [...main.querySelectorAll<HTMLElement>('*')].filter((el) => {
      const r = el.getBoundingClientRect()
      return r.width > 0 && r.right > w + 1 && !scrolls(el) && getComputedStyle(el).position !== 'fixed'
    })
    return { scroll: main.scrollWidth - main.clientWidth, wide: wide.slice(0, 5).map((e) => `${e.tagName}.${e.getAttribute('data-testid') ?? e.className.toString().slice(0, 40)}`) }
  })
  expect(over).toEqual({ scroll: 0, wide: [] })
}

/** The words of a keyboard and a mouse (none on a phone). */
const KEYS = /(Ctrl|Esc\b|PPM|[Kk]likn|[Kk]lawisz|[Nn]ajedź|[Dd]wuklik)/
const expectNoKeyWords = async (page: Page) => expect(await page.locator('main').innerText()).not.toMatch(KEYS)

/** The controls of the screen a finger takes: none under 44 pt in height. */
async function smallControls(page: Page, root: string): Promise<string[]> {
  return page.evaluate((sel) => {
    const out: string[] = []
    for (const el of document.querySelectorAll<HTMLElement>(`${sel} button, ${sel} select, ${sel} input:not([type=checkbox])`)) {
      const r = el.getBoundingClientRect()
      if (r.width === 0 || r.height === 0) continue
      if (el.getAttribute('role') === 'switch') continue
      if (r.height < 43.5) out.push(`${el.tagName} ${el.getAttribute('data-testid') ?? el.getAttribute('aria-label') ?? el.textContent?.slice(0, 20)} ${Math.round(r.height)}`)
    }
    return out
  }, root)
}

function fiJson(): { settings: Record<string, any> } {
  return JSON.parse(srv.drive.read(`${FOLDER}/fi.json`)!) as { settings: Record<string, any> }
}

test('Więcej: Wywiad, Ustawienia i Telefon obok siebie (bez Dowództwa), każdy ekran się otwiera', async ({ page }) => {
  seed(true)
  await connect(page)
  await page.getByTestId('phone-nav-more').click()
  // Plan miesiąca is a tab (6a, T765) – not a row here too; „Do zrobienia” is a row.
  for (const id of ['phone-more-cargo', 'phone-more-radar', 'phone-more-intel', 'phone-nav-inbox', 'phone-more-budget-settings', 'phone-nav-settings']) await expect(page.getByTestId(id)).toBeVisible()
  await expect(page.getByTestId('phone-more-month')).toHaveCount(0)
  await expect(page.getByTestId('phone-more-command')).toHaveCount(0)
  // „Ustawienia” (the budget's) and „Telefon” (this phone's) are named apart.
  await expect(page.getByTestId('phone-more-budget-settings')).toContainText('Ustawienia')
  await expect(page.getByTestId('phone-nav-settings')).toContainText('Telefon')
  expect(await smallControls(page, '[data-testid=phone-more]')).toEqual([])
  await page.getByTestId('phone-more-intel').click()
  await expect(page.getByTestId('page-intel')).toBeVisible()
  await page.getByTestId('phone-nav-more').click()
  await page.getByTestId('phone-more-budget-settings').click()
  await expect(page.getByTestId('phone-budget-settings')).toBeVisible()
  // „Telefon” – this phone's own settings, as before.
  await page.getByTestId('phone-nav-more').click()
  await page.getByTestId('phone-nav-settings').click()
  await expect(page.getByTestId('phone-settings')).toBeVisible()
})

test('Rezerwy i limity: alert koperty zapisuje się na OneDrive, bez progów gry; gra niczego nie zapisuje (B3)', async ({ page }) => {
  seed(true)
  await connect(page)
  await openMore(page, 'budget-settings')
  await page.getByTestId('settings-tab-layers').click()
  await expect(page.getByTestId('settings-limits')).toContainText('Limity i ostrzeżenia')
  for (const id of ['settings-game', 'game-promote-days', 'game-window-days', 'game-demote', 'game-mission-days']) await expect(page.getByTestId(id)).toHaveCount(0)
  await expectNoSideScroll(page)
  await expectNoKeyWords(page)
  expect(await smallControls(page, '[data-testid=settings-limits]')).toEqual([])
  const pct = page.getByTestId('game-serious-pct')
  await pct.click()
  await pct.fill('35')
  await pct.press('Tab')
  await expect.poll(() => fiJson().settings.game.seriousEnvelopePct, { timeout: 20_000 }).toBe(35)
  // The game's start stays as the earlier version wrote it; no file of the game appears.
  expect(fiJson().settings.game.start).toBe(addDays(today, -40))
  expect(srv.drive.files(FOLDER).filter((f) => f.startsWith('game/'))).toEqual([])
})

test('Wywiad: krzywa majątku w szerokości telefonu, dotyk zamiast najechania, mapa Killzones i okres', async ({ page }) => {
  seed(true)
  await connect(page)
  await openMore(page, 'intel')
  const width = page.viewportSize()!.width
  await expect.poll(async () => Number(await page.getByTestId('intel-wealth-chart').getAttribute('data-points'))).toBeGreaterThan(10)
  const chart = (await page.getByTestId('intel-wealth-chart').boundingBox())!
  expect(chart.x).toBeGreaterThanOrEqual(0)
  expect(chart.x + chart.width).toBeLessThanOrEqual(width)
  // The chart's readout (a finger instead of the pointer): the latest week until a touch moves it.
  await expect(page.getByTestId('intel-wealth-readout')).toContainText('tydzień do')
  await expect(page.getByTestId('intel-wealth-readout')).toContainText('spadek od szczytu')
  // A finger dragged along the chart moves the readout to the week under it (pointer events, `touch-action: pan-y`).
  const latest = await page.getByTestId('intel-wealth-readout').getAttribute('data-date')
  await page.mouse.move(chart.x + chart.width * 0.3, chart.y + chart.height * 0.5)
  await page.mouse.down()
  await page.mouse.move(chart.x + chart.width * 0.35, chart.y + chart.height * 0.5, { steps: 4 })
  await page.mouse.up()
  await expect(page.getByTestId('intel-wealth-cursor')).toHaveCount(1)
  expect(await page.getByTestId('intel-wealth-readout').getAttribute('data-date')).not.toBe(latest)
  expect(await page.getByTestId('intel-wealth-chart').evaluate((el) => el.ownerDocument.defaultView!.getComputedStyle(el.querySelector('svg')!).touchAction)).toBe('pan-y')
  // What the computer says on hover (a title) a tap says in a note above the menu – the shields of a month.
  await page.getByTestId('intel-cushion-amount').first().scrollIntoViewIfNeeded()
  await page.getByTestId('intel-cushion-amount').first().click()
  await expect(page.getByTestId('phone-tip')).toContainText('Bufor')
  await page.getByTestId('phone-tip-close').click()
  await expect(page.getByTestId('phone-tip')).toHaveCount(0)
  await expectNoSideScroll(page)
  await expectNoKeyWords(page)

  await page.getByTestId('intel-tab-spending').click()
  await expect(page.getByTestId('intel-period')).toBeVisible()
  expect(await smallControls(page, '[data-testid=intel-tabs]')).toEqual([])
  expect(await smallControls(page, '[data-testid=intel-period]')).toEqual([])
  // The Killzones map fits the width; a cell tapped lists its purchases.
  const map = (await page.getByTestId('intel-killzones').boundingBox())!
  expect(map.x + map.width).toBeLessThanOrEqual(width)
  await page.getByTestId('killzone-cell').first().scrollIntoViewIfNeeded()
  await page.getByTestId('killzone-cell').first().click()
  await expect(page.getByTestId('intel-killzone-ops')).toBeVisible()
  await expect(page.getByTestId('intel-spend-toggle').first()).toBeVisible()
  await expectNoSideScroll(page)
  await expectNoKeyWords(page)
  // The period of 3 months: the switch is a finger's size and works.
  await page.getByRole('radio', { name: '3 mies.' }).click()
  await expect(page.getByRole('radio', { name: '3 mies.' })).toHaveAttribute('aria-checked', 'true')
  for (const tab of ['forecasts', 'log'] as const) {
    await page.getByTestId(`intel-tab-${tab}`).click()
    await expect(page.getByTestId('intel-tabpanel')).toHaveAttribute('data-tab', tab)
    await expectNoSideScroll(page)
    await expectNoKeyWords(page)
  }
})

test('Ustawienia: tylko zakładki budżetu, zmiany zapisują się na OneDrive, podwójne dotknięcie dodaje jedno konto', async ({ page }) => {
  seed(true)
  await connect(page)
  await openMore(page, 'budget-settings')
  const tabs = page.getByTestId('settings-tabs').getByRole('tab')
  await expect(tabs).toHaveText(['Ogólne', 'Konta', 'Kategorie', 'Rezerwy i limity', 'Domownicy'])
  // The computer's tabs (the folder, the backups, ICTTJ, the import's rules, the tray, the updates) are not here.
  for (const id of ['folder', 'ictj', 'import', 'system', 'updates', 'notify', 'view']) await expect(page.getByTestId(`settings-tab-${id}`)).toHaveCount(0)
  await expect(page.getByTestId('settings-computer-note')).toContainText('na komputerze')
  expect(await smallControls(page, '[data-testid=phone-budget-settings]')).toEqual([])
  await expectNoKeyWords(page)

  // The budget's name: saved when the field is left, sent to OneDrive, shown in the bar.
  const name = page.getByTestId('ship-name-input')
  await name.click()
  await name.fill('Orzeł')
  await name.press('Tab')
  await expect.poll(() => fiJson().settings.shipName, { timeout: 20_000 }).toBe('Orzeł')
  await expect(page.getByTestId('phone-ship')).toContainText('Orzeł')

  // The layers' target.
  await page.getByTestId('settings-tab-layers').click()
  const shields = page.getByTestId('layers-shields')
  await shields.click()
  await shields.fill('4')
  await shields.press('Tab')
  await expect.poll(() => fiJson().settings.layers.shieldSalaries, { timeout: 20_000 }).toBe(4)
  await expectNoSideScroll(page)

  // „+ Konto” tapped twice at once adds one account.
  await page.getByTestId('settings-tab-accounts').click()
  const before = await page.getByTestId('account-row').count()
  await page.getByTestId('account-add').dispatchEvent('click')
  await page.getByTestId('account-add').dispatchEvent('click')
  await expect(page.getByTestId('account-row')).toHaveCount(before + 1)
  await expect.poll(() => (fiJson().settings.accounts as unknown[]).length, { timeout: 20_000 }).toBe(before + 1)
  await expectNoSideScroll(page)

  // Categories: a subcategory removed – with „Cofnij” over the menu, a finger's size.
  await page.getByTestId('settings-tab-categories').click()
  await expectNoSideScroll(page)
  await page.getByTestId('category-add-sub').first().click()
  const fresh = page.locator('[data-testid="subcategory"][data-name="nowa"]')
  await expect(fresh).toHaveCount(1)
  await fresh.getByTestId('subcategory-delete').click()
  const gone = page.getByTestId('toast').filter({ hasText: 'Usunięto: podkategoria' })
  const undo = gone.getByTestId('toast-action')
  await expect(undo).toBeVisible()
  expect((await undo.boundingBox())!.height).toBeGreaterThanOrEqual(43.5)
  const nav = (await page.getByTestId('phone-nav').boundingBox())!
  const toastBox = (await gone.boundingBox())!
  expect(toastBox.y + toastBox.height).toBeLessThanOrEqual(nav.y + 1)

  await page.getByTestId('settings-tab-household').click()
  await expectNoSideScroll(page)
  await expectNoKeyWords(page)
})

test('Start budżetu jest na komputerze: Mostek przed startem mówi to bez kreatora, pusty folder też', async ({ page }) => {
  seed(false)
  await connect(page)
  const note = page.getByTestId('bridge-not-started')
  await expect(note).toContainText('Budżet jeszcze nie wystartował')
  await expect(note).toContainText('na komputerze')
  await expect(page.getByTestId('bridge-wizard')).toHaveCount(0)
})

test('Pusty folder na OneDrive: telefon mówi, że budżet startuje na komputerze', async ({ page }) => {
  srv.drive.put(`${FOLDER}/readme.json`, '{}')
  await page.goto(`${srv.url}/index.html`)
  await page.getByTestId('phone-client-id').fill(CLIENT)
  await page.getByTestId('phone-signin').click()
  await page.getByTestId('phone-folder-connect').click()
  await expect(page.getByTestId('phone-message')).toContainText('Budżet startuje na komputerze')
})
