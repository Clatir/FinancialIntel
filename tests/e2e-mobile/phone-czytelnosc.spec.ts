// The phone's readability (G5-4, X-4…X-9, D112 Q12): one count of the reports from one source (Mostek, the menu,
// „Do zrobienia”); the headers of Plan miesiąca and Operacje scroll away with the content (the title, the arrows and the
// search stay); the dimmed texts at least 4.5 : 1; the top bar's pill and „zł” taken by a finger in 44 pt (their look the
// same); the tables of Wywiad opened at the newest month with a sign that they scroll; the charts' words at least 11 px,
// the Killzones cells 44 pt, the first label of the wealth curve's axis whole.
import type { Page } from '@playwright/test'
import { expect, test } from './page-errors'
import { startPhoneServer, type PhoneServer } from './server'
import { seedReadability } from './czytelnosc-fixture'
import { monthLabel } from '../../src/renderer/lib/format'
import { warsawNow } from '../../src/shared/calc/dates'

const CLIENT = '0a1b2c3d-1111-2222-3333-444455556666'

let srv: PhoneServer

test.beforeEach(async ({ page }) => {
  srv = await startPhoneServer()
  seedReadability(srv.drive)
  await page.addInitScript((cfg) => {
    window.__FI_PHONE_TEST__ = cfg
  }, { graphBase: `${srv.url}/v1.0`, authority: `${srv.url}/v1.0`, version: '1.24.5-test' })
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

async function openMore(page: Page, item: string): Promise<void> {
  // Plan miesiąca is a tab of its own (6a, T765); the rest – rows of „Więcej”.
  if (item === 'month') await page.getByTestId('phone-nav-month').click()
  else {
    await page.getByTestId('phone-nav-more').click()
    await page.getByTestId(`phone-more-${item}`).click()
  }
  await expect(page.getByTestId(`page-${item}`)).toBeVisible()
}

/** What a finger takes around a control: how far from its middle a tap still lands on it (up, down, left, right). */
async function hitBox(page: Page, testId: string): Promise<{ width: number; height: number; drawn: { width: number; height: number } }> {
  return page.evaluate((id) => {
    const el = document.querySelector<HTMLElement>(`[data-testid="${id}"]`)!
    const r = el.getBoundingClientRect()
    const cx = r.left + r.width / 2
    const cy = r.top + r.height / 2
    const hits = (x: number, y: number) => {
      const at = document.elementFromPoint(x, y)
      return !!at && (at === el || el.contains(at))
    }
    const reach = (dx: number, dy: number) => {
      let d = 0
      while (d < 60 && hits(cx + dx * (d + 1), cy + dy * (d + 1))) d++
      return d
    }
    return { width: reach(-1, 0) + reach(1, 0) + 1, height: reach(0, -1) + reach(0, 1) + 1, drawn: { width: Math.round(r.width), height: Math.round(r.height) } }
  }, testId)
}

/** WCAG's contrast of two CSS colours (`rgb(…)`). */
function contrast(a: string, b: string): number {
  const lum = (c: string) => {
    const [r, g, bl] = (c.match(/\d+(\.\d+)?/g) ?? []).slice(0, 3).map((v) => Number(v) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
    return 0.2126 * r! + 0.7152 * g! + 0.0722 * bl!
  }
  const [x, y] = [lum(a), lum(b)]
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
}

/** The texts of the charts (SVG) under 11 px as drawn – their size times the drawing's scale. */
async function tinySvgTexts(page: Page, root: string): Promise<string[]> {
  return page.evaluate((sel) => {
    const out: string[] = []
    for (const t of document.querySelectorAll<SVGTextElement>(`${sel} svg text`)) {
      const svg = t.ownerSVGElement
      if (!svg || !t.textContent?.trim()) continue
      const scale = svg.getScreenCTM()?.a ?? 1
      const px = parseFloat(getComputedStyle(t).fontSize) * scale
      if (px < 10.95) out.push(`${t.textContent} ${px.toFixed(1)}`)
    }
    return out
  }, root)
}

test('X-4: Pulpit, menu i „Do zrobienia” mówią tę samą liczbę spraw – podział wpływu na komputerze osobno, bez licznika', async ({ page }) => {
  await connect(page)
  // The count on „Więcej” (6a, T765) and on its row „Do zrobienia”.
  const badge = page.getByTestId('phone-nav-more')
  await expect(badge).toHaveAttribute('data-badge', /\d+/)
  const n = Number(await badge.getAttribute('data-badge'))
  const card = page.getByTestId('bridge-briefing')
  await expect(card).toContainText(`Do zrobienia (${n})`)
  await badge.click()
  await expect(page.getByTestId('phone-nav-inbox')).toHaveAttribute('data-badge', String(n))
  await page.getByTestId('phone-nav-inbox').click()
  await expect(page.getByTestId('inbox-count')).toHaveText(new RegExp(`^${n} spraw`))
  await expect(page.locator('[data-testid="inbox-item"][data-group="todo"]')).toHaveCount(n)
  // The split without ICTTJ's folder: said, without a button, not counted.
  const elsewhere = page.getByTestId('inbox-info').locator('[data-kind="dock"]')
  await expect(elsewhere).toHaveCount(1)
  await expect(elsewhere).toContainText('na komputerze')
  await expect(elsewhere.getByRole('button')).toHaveCount(0)
  await page.getByTestId('phone-nav-bridge').click()
  await expect(card).toContainText(`Do zrobienia (${n})`)
})

test('X-7: „zsynchronizowano” i „zł” w pasku u góry – pole dotyku 44 pt, wygląd bez zmian', async ({ page }) => {
  await connect(page)
  for (const [id, h] of [['phone-sync', 24], ['phone-hide-amounts', 28]] as const) {
    const box = await hitBox(page, id)
    expect(box.drawn.height, id).toBe(h)
    expect(box.height, id).toBeGreaterThanOrEqual(44)
    expect(box.width, id).toBeGreaterThanOrEqual(44)
  }
  // The two fields do not take each other's taps: the pill's right edge is the pill's, „zł”'s left edge is „zł”'s.
  const sync = (await page.getByTestId('phone-sync').boundingBox())!
  const zl = (await page.getByTestId('phone-hide-amounts').boundingBox())!
  const at = (x: number, y: number) => page.evaluate(([px, py]) => document.elementFromPoint(px!, py!)?.closest('[data-testid]')?.getAttribute('data-testid') ?? null, [x, y])
  expect(await at(sync.x + sync.width - 1, sync.y + sync.height / 2)).toBe('phone-sync')
  expect(await at(zl.x + 1, zl.y + zl.height / 2)).toBe('phone-hide-amounts')
  await page.getByTestId('phone-hide-amounts').click({ position: { x: 17, y: -6 } })
  await expect(page.getByTestId('phone-hide-amounts')).toHaveAttribute('aria-pressed', 'true')
})

test('X-6: przygaszony tekst z instrukcją ma kontrast co najmniej 4,5 : 1 – zwykły wygląd i wyższy kontrast, tryb jasny i ciemny według systemu', async ({ page }) => {
  await connect(page)
  await openMore(page, 'month')
  const pairs = async () =>
    page.evaluate(() => {
      const bgOf = (el: Element | null): string => {
        for (let p = el; p; p = p.parentElement) {
          const c = getComputedStyle(p).backgroundColor
          if (c && c !== 'rgba(0, 0, 0, 0)' && c !== 'transparent') return c
        }
        return getComputedStyle(document.body).backgroundColor
      }
      return [...document.querySelectorAll('main .text-dim')].filter((el) => el.textContent?.trim()).slice(0, 40).map((el) => [getComputedStyle(el).color, bgOf(el), el.textContent!.slice(0, 30)] as const)
    })
  const check = async () => {
    const list = await pairs()
    expect(list.length).toBeGreaterThan(0)
    for (const [fg, bg, text] of list) expect(contrast(fg, bg), `${text}: ${fg} na ${bg}`).toBeGreaterThanOrEqual(4.5)
  }
  await check()
  await page.evaluate(() => (document.documentElement.dataset.contrast = 'high'))
  await check()
  // The dark mode of the system (W1, D114): the phone follows it at once – the same contrast there.
  await page.evaluate(() => delete document.documentElement.dataset.contrast)
  await page.emulateMedia({ colorScheme: 'dark' })
  await expect.poll(() => page.evaluate(() => document.documentElement.dataset.theme)).toBe('dark')
  await check()
  await page.evaluate(() => (document.documentElement.dataset.contrast = 'high'))
  await check()
  await page.emulateMedia({ colorScheme: 'light' })
  await expect.poll(() => page.evaluate(() => document.documentElement.dataset.theme)).toBe('light')
})

test('X-5: Plan miesiąca i Operacje – nagłówek zwija się przy przewijaniu, treść ma co najmniej 65 % ekranu (375×667)', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 })
  await connect(page)
  /** The largest scrolling part of the screen: its height to the window's. */
  const share = (root: string) =>
    page.evaluate((sel) => {
      let best: HTMLElement | null = null
      for (const el of document.querySelectorAll<HTMLElement>(`${sel}, ${sel} *`)) {
        const oy = getComputedStyle(el).overflowY
        if ((oy === 'auto' || oy === 'scroll') && (!best || el.clientHeight > best.clientHeight)) best = el
      }
      return best ? best.clientHeight / window.innerHeight : 0
    }, root)

  await openMore(page, 'month')
  await expect(page.getByTestId('month-inherited')).toBeVisible()
  expect(await share('[data-testid="page-month"]')).toBeGreaterThanOrEqual(0.65)
  // The title and the month's arrows stay; „Plan kampanii” and the inherited plan's note leave with the content.
  const scroller = page.getByTestId('month-scroll')
  await scroller.evaluate((el) => el.scrollBy(0, 400))
  await expect(page.getByTestId('month-next')).toBeInViewport()
  await expect(page.getByTestId('month-inherited')).not.toBeInViewport()
  await expect(page.getByTestId('month-year-toggle')).not.toBeInViewport()
  await scroller.evaluate((el) => el.scrollTo(0, 0))
  await page.getByTestId('month-year-toggle').click()
  await expect(page.getByTestId('month-year-toggle')).toHaveAttribute('aria-pressed', 'true')

  await page.getByTestId('phone-nav-operations').click()
  await expect(page.getByTestId('operations-list')).toBeVisible()
  expect(await share('[data-testid="page-operations"]')).toBeGreaterThanOrEqual(0.65)
  await page.getByTestId('operations-list').evaluate((el) => el.scrollBy(0, 400))
  await expect(page.getByTestId('operations-search')).toBeInViewport()
  await expect(page.getByTestId('operations-period')).not.toBeInViewport()
  // Back at the top: the month, the sums and „Zaznacz” where they were; the list still taps.
  await page.getByTestId('operations-list').evaluate((el) => el.scrollTo(0, 0))
  await expect(page.getByTestId('operations-period')).toBeInViewport()
  await page.getByTestId('phone-operations-pick').click()
  await expect(page.getByTestId('phone-operations-pick')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByTestId('phone-operations-pick')).toHaveText('Zakończ zaznaczanie')
})

test('X-8: tabela „Wydatki w czasie” otwarta przy bieżącym miesiącu, znak przewijania po stronie, gdzie jest więcej', async ({ page }) => {
  await connect(page)
  await openMore(page, 'intel')
  await page.getByTestId('intel-tab-spending').click()
  const table = page.getByTestId('intel-spending').locator('table')
  await expect(table).toBeVisible()
  const current = monthLabel(warsawNow().month).slice(0, 3)
  const head = table.locator('thead th').last()
  await expect(head).toHaveText(current)
  // The newest month in the table's own view (right of its sticky first column), more of it to the left.
  await expect.poll(async () => {
    const [t, h] = [(await table.boundingBox())!, (await head.boundingBox())!]
    return h.x >= t.x && h.x + h.width <= t.x + t.width + 1
  }).toBe(true)
  await expect(table).toHaveAttribute('data-more', 'left')
  // Scrolled to its start: the sign moves to the right.
  await table.evaluate((el) => el.scrollTo({ left: 0 }))
  await expect(table).toHaveAttribute('data-more', 'right')
  // 12 months (other columns): at the newest one again.
  await page.getByRole('radio', { name: '12 mies.' }).click()
  await expect(table.locator('thead th')).toHaveCount(13)
  await expect.poll(async () => table.evaluate((el) => el.scrollWidth - el.clientWidth - el.scrollLeft)).toBeLessThanOrEqual(1)
  await expect(table).toHaveAttribute('data-more', 'left')
  // A table of the forecasts wider than the screen says there is more to the right.
  await page.getByTestId('intel-tab-forecasts').click()
  const years = page.getByTestId('intel-forecast-years')
  await expect(years).toBeVisible()
  if (await years.evaluate((el) => el.scrollWidth > el.clientWidth + 1)) await expect(years).toHaveAttribute('data-more', 'right')
})

test('X-9: opisy wykresów co najmniej 11 px, pola Killzones 44 pt, pierwsza etykieta osi krzywej majątku cała', async ({ page }) => {
  await connect(page)
  // Mostek (D119): the small chart has no axis words; the edge dates under it are the page's.
  const bridgeChart = page.getByTestId('bridge-wealth-chart')
  await bridgeChart.scrollIntoViewIfNeeded()
  await expect.poll(async () => Number(await bridgeChart.getAttribute('data-points'))).toBeGreaterThan(2)
  expect(await tinySvgTexts(page, '[data-testid="page-bridge"]')).toEqual([])

  await openMore(page, 'intel')
  // The curve's first month label stands whole inside the chart (never cut at its left edge, nor beyond the right one).
  const intelChart = page.getByTestId('intel-wealth-chart')
  await expect(intelChart.getByTestId('intel-wealth-month').first()).toBeVisible()
  const chartBox = (await intelChart.boundingBox())!
  const monthBoxes = await intelChart.getByTestId('intel-wealth-month').evaluateAll((els) => els.map((el) => el.getBoundingClientRect()).map((r) => [r.left, r.right]))
  expect(monthBoxes.length).toBeGreaterThan(1)
  expect(monthBoxes[0]![0]).toBeGreaterThanOrEqual(chartBox.x - 0.5)
  expect(monthBoxes.at(-1)![1]).toBeLessThanOrEqual(chartBox.x + chartBox.width + 0.5)
  await page.getByTestId('intel-tab-spending').click()
  await expect(page.getByTestId('intel-killzones')).toBeVisible()
  expect(await tinySvgTexts(page, '[data-testid="page-intel"]')).toEqual([])
  const cells = await page.getByTestId('killzone-cell').evaluateAll((els) => els.map((el) => el.getBoundingClientRect()).map((r) => [Math.round(r.width), Math.round(r.height)]))
  expect(cells.length).toBeGreaterThan(0)
  // The parts of the day across, the days down (W2): every cell 44 × 44 px for a finger (telefon-ekrany.md).
  expect(cells.filter(([w, h]) => w! < 44 || h! < 44)).toEqual([])
  // The map fits the screen's width, a tapped cell lists its purchases.
  const map = (await page.getByTestId('intel-killzones').boundingBox())!
  expect(map.x + map.width).toBeLessThanOrEqual(page.viewportSize()!.width)
  await page.getByTestId('killzone-cell').first().click()
  await expect(page.getByTestId('intel-killzone-ops')).toBeVisible()

  await page.getByTestId('intel-tab-forecasts').click()
  await expect(page.getByTestId('intel-forecast-chart')).toBeVisible()
  expect(await tinySvgTexts(page, '[data-testid="page-intel"]')).toEqual([])
  // The axis's labels inside the chart (the last year is not cut at the right edge).
  const out = await page.getByTestId('intel-forecast-chart').evaluate((svg) => {
    const box = svg.getBoundingClientRect()
    return [...svg.querySelectorAll('text')].map((t) => t.getBoundingClientRect()).filter((r) => r.left < box.left - 0.5 || r.right > box.right + 0.5).length
  })
  expect(out).toBe(0)
})
