// The phone in the look 6a (W5, T764–T769): the bar at the bottom (Pulpit, Operacje, Plan, Cele, Więcej) with 1.5 px icons,
// „+” at the top right (the quick entry), the large title that scrolls with the screen, cards 16 px from the edges, Operacje
// grouped by days with the search kept at the top, Plan miesiąca with its month switcher under the title – light and dark
// as the system says, nothing wider than the screen.
import type { Locator, Page } from '@playwright/test'
import { THEME_TOKENS } from '../../src/shared/theme'
import { expect, test } from './page-errors'
import { startPhoneServer, type PhoneServer } from './server'
import { seed6a, seededDays } from './w5-fixture'

const CLIENT = '0a1b2c3d-1111-2222-3333-444455556666'

let srv: PhoneServer

test.beforeEach(async ({ page }) => {
  srv = await startPhoneServer()
  seed6a(srv.drive)
  await page.addInitScript((cfg) => {
    window.__FI_PHONE_TEST__ = cfg
  }, { graphBase: `${srv.url}/v1.0`, authority: `${srv.url}/v1.0`, version: '1.25.0-test' })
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

const box = async (l: Locator) => (await l.boundingBox())!

/** `#rrggbb` as the browser computes it. */
const rgb = (hex: string) => `rgb(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(', ')})`

/** The drawn line of an icon: its `stroke-width` in the 16 px grid times its scale on the screen. */
const iconLines = (nav: Locator) =>
  nav.locator('svg').evaluateAll((svgs) => svgs.map((s) => (Number(s.getAttribute('stroke-width')) * s.getBoundingClientRect().width) / 16))

test('pasek zakładek 6a: Pulpit, Operacje, Plan, Cele, Więcej – ikony 1,5 px, cele dotyku 44 pt, „Do zrobienia” w „Więcej” z licznikiem', async ({ page }) => {
  await connect(page)
  const nav = page.getByTestId('phone-nav')
  const tabs = nav.locator(':scope > button')
  // „Więcej” carries the count of „Do zrobienia” (a badge of its own).
  await expect(tabs).toHaveText(['Pulpit', 'Operacje', 'Plan', 'Cele', /^Więcej\d*$/])
  for (const b of await tabs.all()) {
    const r = await box(b)
    expect(r.height).toBeGreaterThanOrEqual(44)
    expect(r.width).toBeGreaterThanOrEqual(44)
  }
  for (const w of await iconLines(nav)) expect(w).toBeCloseTo(1.5, 1)
  await expect(page.getByTestId('phone-nav-bridge')).toHaveAttribute('aria-current', 'page')
  // No tab of its own for „Do zrobienia”: the count is on „Więcej”, the screen is a row of it.
  await expect(nav.getByTestId('phone-nav-inbox')).toHaveCount(0)
  const badge = await page.getByTestId('phone-nav-more').getAttribute('data-badge')
  await page.getByTestId('phone-nav-more').click()
  const inbox = page.getByTestId('phone-more').getByTestId('phone-nav-inbox')
  await expect(inbox).toBeVisible()
  if (badge) await expect(inbox).toHaveAttribute('data-badge', badge)
  // Plan miesiąca and Cele are tabs – not rows of „Więcej” too.
  await expect(page.getByTestId('phone-more-month')).toHaveCount(0)
  await expect(page.getByTestId('phone-more-starmap')).toHaveCount(0)
  await inbox.click()
  await expect(page.getByTestId('page-inbox')).toBeVisible()
  await expect(page.getByTestId('page-title')).toHaveText('Do zrobienia')
  await expect(page.getByTestId('phone-nav-more')).toHaveAttribute('aria-current', 'page')

  await page.getByTestId('phone-nav-month').click()
  await expect(page.getByTestId('page-month')).toBeVisible()
  await expect(page.getByTestId('phone-nav-month')).toHaveAttribute('aria-current', 'page')
  await page.getByTestId('phone-nav-starmap').click()
  await expect(page.getByTestId('page-starmap')).toBeVisible()
  await expect(page.getByTestId('page-title')).toHaveText('Cele')
  await expect(page.getByTestId('phone-nav-starmap')).toHaveAttribute('aria-current', 'page')
})

test('„+” w prawym górnym rogu otwiera szybki wpis; duży tytuł 28 px z datą i dniem miesiąca przewija się z ekranem', async ({ page }) => {
  await connect(page)
  const plus = page.getByTestId('phone-nav-quick')
  await expect(plus).toHaveAttribute('aria-label', 'Nowa operacja')
  const p = await box(plus)
  const width = page.viewportSize()!.width
  expect(p.width).toBeGreaterThanOrEqual(44)
  expect(p.height).toBeGreaterThanOrEqual(44)
  expect(p.x + p.width).toBeGreaterThanOrEqual(width - 12)
  expect(p.y).toBeLessThan(60)
  await expect(page.getByTestId('phone-top').getByTestId('phone-nav-quick')).toHaveCount(1)
  // The bar keeps the budget's name, the sync and „zł”.
  await expect(page.getByTestId('phone-ship')).toContainText('Dom')
  await expect(page.getByTestId('phone-top').getByTestId('phone-sync')).toBeVisible()
  await expect(page.getByTestId('phone-top').getByTestId('phone-hide-amounts')).toBeVisible()

  const title = page.getByTestId('page-title')
  await expect(title).toHaveText('Pulpit')
  expect(await title.evaluate((el) => [getComputedStyle(el).fontSize, getComputedStyle(el).fontWeight, el.tagName])).toEqual(['28px', '600', 'H1'])
  await expect(page.getByTestId('page-subtitle')).toContainText(/dzień \d+ z \d+/)
  // Under the bar, above the strip of the day.
  expect((await box(title)).y).toBeGreaterThan(p.y + p.height - 1)
  expect((await box(title)).y).toBeLessThan((await box(page.getByTestId('bridge-day'))).y)
  // The large title scrolls away with the screen (iOS); the bar and „+” stay.
  await page.locator('[data-testid="phone-shell"] > main').evaluate((el) => el.scrollBy(0, 300))
  await expect(title).not.toBeInViewport()
  await expect(plus).toBeInViewport()

  await plus.click()
  await expect(page.getByTestId('phone-quick-sheet')).toHaveAttribute('data-open', '1')
})

test('karty: panele 16 px od krawędzi, linia 1 px dookoła, promień 8 px; tryb ciemny według systemu', async ({ page }) => {
  await connect(page)
  const width = page.viewportSize()!.width
  const panels = page.locator('[data-testid="phone-shell"] main [data-panel]:not([hidden])')
  expect(await panels.count()).toBeGreaterThan(3)
  for (const panel of (await panels.all()).slice(0, 4)) {
    const r = await box(panel)
    expect(Math.round(r.x)).toBe(16)
    expect(Math.round(r.x + r.width)).toBe(width - 16)
    expect(await panel.evaluate((el) => ['borderLeftWidth', 'borderRightWidth', 'borderTopWidth', 'borderTopLeftRadius'].map((k) => getComputedStyle(el)[k as 'borderLeftWidth']))).toEqual(['1px', '1px', '1px', '8px'])
  }
  // The strip of the day too: 16 px from the edges, its three figures in one row.
  const strip = await box(page.getByTestId('bridge-day'))
  expect(Math.round(strip.x)).toBe(16)
  const figures = await page.getByTestId('bridge-day').locator('[data-figure]').evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().bottom)))
  expect(figures).toHaveLength(3)
  expect(new Set(figures).size).toBe(1)

  const nav = page.getByTestId('phone-nav')
  expect(await nav.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe(rgb(THEME_TOKENS.light.side))
  await page.emulateMedia({ colorScheme: 'dark' })
  await expect.poll(() => page.evaluate(() => document.documentElement.dataset.theme)).toBe('dark')
  expect(await nav.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe(rgb(THEME_TOKENS.dark.side))
  expect(await page.getByTestId('phone-shell').evaluate((el) => getComputedStyle(el).backgroundColor)).toBe(rgb(THEME_TOKENS.dark.bg))
  expect(await page.getByTestId('page-title').evaluate((el) => getComputedStyle(el).color)).toBe(rgb(THEME_TOKENS.dark.fg))
})

test('Operacje: tytuł, lista grupowana po dniach, szukanie zostaje u góry, Wszystkie / Do uzupełnienia', async ({ page }) => {
  await connect(page)
  await page.getByTestId('phone-nav-operations').click()
  const list = page.getByTestId('operations-list')
  await expect(list).toBeVisible()
  await expect(page.getByTestId('page-title')).toHaveText('Operacje')
  // One header a day (the newest first), its operations under it.
  const days = seededDays()
  await expect(page.getByTestId('operations-day')).toHaveCount(days.length)
  expect(await page.getByTestId('operations-day').evaluateAll((els) => els.map((e) => e.getAttribute('data-day')))).toEqual(days)
  const first = page.getByTestId('operations-day').first()
  expect(await first.textContent()).toMatch(/^[A-ZŚŻŹŁ]/)
  // 6a: the time in the second line of a row (the day is the header's).
  await expect(page.locator('[data-testid="operation-row"]', { hasText: 'Biedronka' }).first()).toContainText('18:30')
  await expect(page.getByTestId('operation-row')).toHaveCount(10)

  // The switch of 6a: the expenses without a category only, and back.
  await page.getByTestId('operations-show-complete').click()
  await expect(page.getByTestId('operations-show-complete')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByTestId('operation-row')).toHaveCount(1)
  await expect(page.getByTestId('operation-row')).toContainText('Przelew BLIK')
  await page.getByTestId('operations-show-all').click()
  await expect(page.getByTestId('operation-row')).toHaveCount(10)

  // Scrolled: the title leaves, the search stays at the top.
  await list.evaluate((el) => el.scrollBy(0, 300))
  await expect(page.getByTestId('page-title')).not.toBeInViewport()
  await expect(page.getByTestId('operations-search')).toBeInViewport()
  const search = await box(page.getByTestId('operations-search'))
  const top = await box(page.getByTestId('phone-top'))
  expect(search.y).toBeGreaterThanOrEqual(top.y + top.height - 1)
  expect(search.y).toBeLessThan(top.y + top.height + 24)
})

test('Plan miesiąca: tytuł, pod nim ‹ miesiąc › (zostaje przy przewijaniu, strzałki 44 pt), koperty przed pensją', async ({ page }) => {
  await connect(page)
  await page.getByTestId('phone-nav-month').click()
  const month = page.getByTestId('page-month')
  await expect(month.getByTestId('page-title')).toHaveText('Plan miesiąca')
  const title = await box(month.getByTestId('page-title'))
  const prev = await box(page.getByTestId('month-prev'))
  const next = await box(page.getByTestId('month-next'))
  expect(prev.y).toBeGreaterThan(title.y)
  for (const r of [prev, next]) {
    expect(r.width).toBeGreaterThanOrEqual(44)
    expect(r.height).toBeGreaterThanOrEqual(44)
  }
  expect(Math.round(prev.y)).toBe(Math.round(next.y))
  expect((await box(page.getByTestId('month-envelopes'))).y).toBeLessThan((await box(page.getByTestId('month-salary-panel'))).y)
  await page.getByTestId('month-scroll').evaluate((el) => el.scrollBy(0, 500))
  await expect(month.getByTestId('page-title')).not.toBeInViewport()
  await expect(page.getByTestId('month-next')).toBeInViewport()
  await page.getByTestId('month-prev').click()
  await expect(page.getByTestId('month-current')).toBeVisible()
})

test('375×667: żaden ekran nie jest szerszy niż telefon, w trybie jasnym i ciemnym', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 })
  await connect(page)
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme })
    for (const tab of ['bridge', 'operations', 'month', 'starmap', 'more']) {
      await page.getByTestId(`phone-nav-${tab}`).click()
      await expect(page.getByTestId(tab === 'more' ? 'phone-more' : `page-${tab}`)).toBeVisible()
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `${scheme} ${tab}`).toBe(true)
      expect(await page.locator('[data-testid="phone-shell"] > main').evaluate((el) => el.scrollWidth <= el.clientWidth + 1), `${scheme} ${tab}`).toBe(true)
    }
  }
})

test('Analizy w karcie 16 px od krawędzi: mapa Killzones (pola 44 pt) i wykres prognozy mieszczą się w swojej karcie (390 pt)', async ({ page }) => {
  await connect(page)
  await page.getByTestId('phone-nav-more').click()
  await page.getByTestId('phone-more-intel').click()
  await page.getByTestId('intel-tab-spending').click()
  // The map's own strip does not scroll sideways: its 7 days stand in the card's width.
  const map = page.getByTestId('intel-killzones')
  await expect(map).toBeVisible()
  expect(await map.evaluate((svg) => svg.parentElement!.scrollWidth <= svg.parentElement!.clientWidth)).toBe(true)
  const card = await box(page.getByTestId('intel-killzones-panel'))
  const m = await box(map)
  expect(m.x).toBeGreaterThanOrEqual(card.x)
  expect(m.x + m.width).toBeLessThanOrEqual(card.x + card.width)
  await page.getByTestId('intel-tab-forecasts').click()
  const chart = page.getByTestId('intel-forecast-chart')
  await expect(chart).toBeVisible()
  // Drawn no smaller than its 11 px words: an SVG of the card's own width (W2 – no `viewBox` that scales the words), inside it.
  const drawing = chart.locator('svg').first()
  await expect(drawing).toBeVisible()
  expect(await drawing.evaluate((svg) => svg.getAttribute('viewBox') === null && svg.getBoundingClientRect().width <= svg.parentElement!.getBoundingClientRect().width + 0.5)).toBe(true)
  expect(await drawing.evaluate((svg) => getComputedStyle(svg.querySelector('text')!).fontSize)).toBe('11px')
})

test('W2 wykresów 6a: Kiedy wydajesz – pory dnia × 7 dni (komórki 44 pt wysokości), dotknięcie wybiera godziny pory; prognoza bez viewBox, odczyt palcem', async ({ page }) => {
  await connect(page)
  await page.getByTestId('phone-nav-more').click()
  await page.getByTestId('phone-more-intel').click()
  await page.getByTestId('intel-tab-spending').click()
  const map = page.getByTestId('intel-killzones')
  await expect(map).toBeVisible()
  await expect(map).toHaveAttribute('data-layout', 'parts-across')
  // The parts of the day across (6 columns), the 7 days down.
  const labels = await map.locator('text').allTextContents()
  expect(labels).toEqual(expect.arrayContaining(['pon', 'wt', 'śr', 'czw', 'pt', 'sob', 'nd', '06–09', '09–12', '12–15', '15–18', '18–21', '21–24']))
  const cells = page.getByTestId('killzone-cell')
  await expect(cells.first()).toBeVisible()
  const sizes = await cells.evaluateAll((els) => els.map((el) => el.getBoundingClientRect()).map((r) => [r.width, r.height]))
  expect(sizes.length).toBeGreaterThan(0)
  expect(sizes.every(([w, h]) => w! >= 44 && h! >= 44)).toBe(true)
  // The seed's purchases are at 17:00 – the part 15–18 (hours 15 … 17): `data-hour` the first, `data-hours` the range.
  const part = page.locator('[data-testid="killzone-cell"][data-hours="15-17"]').first()
  await expect(part).toHaveAttribute('data-hour', '15')
  const day = await part.getAttribute('data-weekday')
  await part.scrollIntoViewIfNeeded()
  await part.click()
  const ops = page.getByTestId('intel-killzone-ops')
  await expect(ops).toHaveAttribute('data-cell', `${day}:15-17`)
  await expect(ops).toContainText('15:00–18:00')
  // The cell lists the largest first; the seed's Allegro (180 zł, 16:20, three days back) ties with Biedronka on the weekday
  // three days back (a Monday when the test runs on a Thursday) – so Biedronka is in the list, not necessarily first.
  await expect(page.getByTestId('intel-killzone-op').filter({ hasText: 'Biedronka' }).first()).toBeVisible()
  await expect(page.getByTestId('killzone-selected')).toHaveCount(1)
  await expect(page.getByTestId('intel-killzones-top')).toContainText('najwięcej:')

  await page.getByTestId('intel-tab-forecasts').click()
  const chart = page.getByTestId('intel-forecast-chart')
  await chart.scrollIntoViewIfNeeded()
  const svg = chart.locator('svg').first()
  await expect(svg).toBeVisible()
  expect(await svg.getAttribute('viewBox')).toBeNull()
  expect(await svg.locator('text').first().evaluate((el) => getComputedStyle(el).fontSize)).toBe('11px')
  // No end labels on the phone (the dots and the legend), a finger on the chart says a month under it.
  await expect(page.getByTestId('intel-forecast-end-label')).toHaveCount(0)
  await expect(page.getByTestId('intel-forecast-readout')).toHaveAttribute('data-month', /^\d{4}-\d{2}$/)
  const b = await box(svg)
  await page.mouse.move(b.x + b.width * 0.3, b.y + b.height * 0.5)
  await page.mouse.down()
  await page.mouse.up()
  await expect(page.getByTestId('intel-forecast-cursor')).toHaveCount(1)
  await expect(page.getByTestId('intel-forecast-readout')).toContainText('bazowy')
})
