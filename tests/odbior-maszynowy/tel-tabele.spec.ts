// Machine acceptance TEL-4: the tables of the year plan (`YearPlan`) and the loans' payoff plan (`Payoff`) on the phone,
// 390 × 844 at scale 1, light and dark – the table rule of `phone.css` (T580, X-8 / T699): a table scrolls sideways on
// its own (never the page), the edge with more of it is marked (`data-more`), its first column stays. Screenshots go to
// /tmp/fi-odbior/tel for a look; WebKit itself is the macOS CI's (`FI_PHONE_BROWSER=webkit`) and the device's.
import type { Page } from '@playwright/test'
import { devices } from '@playwright/test'
import { expect, test } from '../e2e-mobile/page-errors'
import { addMonths, warsawNow } from '../../src/shared/calc/dates'
import { startPhoneServer, seedDrive, zl, type PhoneServer } from '../e2e-mobile/server'

const FOLDER = 'FinancialIntel'
const CLIENT = '0a1b2c3d-1111-2222-3333-444455556666'
const ACC = '01KDEFACC00000000000000001'
const FOOD = '01KDEFCAT00000000000000100'
const LAPTOP = '01KR2PAYPH0000000000000001'
const CAR = '01KR2PAYPH0000000000000002'
const DIR = '/tmp/fi-odbior/tel'

test.use({ ...devices['iPhone 13'], viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, locale: 'pl-PL', timezoneId: 'Europe/Warsaw' })

let srv: PhoneServer

test.beforeEach(async ({ page }) => {
  srv = await startPhoneServer()
  const { month } = warsawNow()
  const start = `${addMonths(month, -1)}-01`
  const next = String(Number(month.slice(0, 4)) + 1)
  seedDrive(srv.drive, FOLDER, {
    settings: (s) => ({ ...s, budget: { ...s.budget, start }, orders: { ...s.orders, quietHours: { from: '00:00', to: '00:00' } } }),
    records: {
      balances: [{ date: start, accountId: ACC, kind: 'opening', amount: zl(20000) }],
      months: [
        { month: addMonths(month, -1), salary: zl(4000), envelopes: { [FOOD]: zl(800) }, loot: { decidedAt: new Date().toISOString() } },
        { month: `${next}-03`, salary: zl(4000), envelopes: { [FOOD]: zl(800) } },
        { month: `${next}-07`, salary: zl(9000), envelopes: { [FOOD]: zl(900) } }
      ],
      loans: [
        { id: LAPTOP, name: 'Kredyt na laptop', direction: 'taken', counterparty: 'Sklep', amount: zl(396.08), date: start, accountId: ACC, rate: 24, schedule: [0, 1].map((n) => ({ id: `01KR2PAYPHS00000000000000${n}`, date: `${addMonths(month, n)}-28`, amount: zl(204) })) },
        { id: CAR, name: 'Pożyczka na samochód od rodziny', direction: 'taken', counterparty: 'Rodzina', amount: zl(12000), date: start, accountId: ACC, rate: 8, schedule: Array.from({ length: 12 }, (_, n) => ({ id: `01KR2PAYPHT0000000000000${String(n).padStart(2, '0')}`, date: `${addMonths(month, n)}-15`, amount: zl(1050) })) }
      ]
    }
  })
  await page.addInitScript((cfg) => {
    ;(window as unknown as { __FI_PHONE_TEST__: unknown }).__FI_PHONE_TEST__ = cfg
  }, { graphBase: `${srv.url}/v1.0`, authority: `${srv.url}/v1.0`, version: '1.26.0-odbior' })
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

/** Amount fields inside a panel's tables whose text is wider than the field (cut on the screen): testid and value. */
async function cutFields(page: Page, panel: string): Promise<string[]> {
  return page.evaluate((sel) =>
    [...document.querySelectorAll<HTMLInputElement>(`[data-testid="${sel}"] table input`)]
      .filter((el) => el.value && el.scrollWidth > el.clientWidth + 1)
      .map((el) => `${el.getAttribute('data-testid') ?? el.name}=${el.value} (${el.scrollWidth}>${el.clientWidth})`), panel)
}

interface TableFacts {
  scrolls: boolean
  more: string | null
  overflowX: string
  firstSticky: string
  right: number
}

/** The tables inside a panel and the page's own width. */
async function facts(page: Page, panel: string): Promise<{ tables: TableFacts[]; pageWide: number; mainOver: boolean }> {
  return page.evaluate((sel) => {
    const tables = [...document.querySelectorAll<HTMLElement>(`[data-testid="${sel}"] table`)].map((t) => {
      const first = t.querySelector<HTMLElement>('tr > :first-child')
      return {
        scrolls: t.scrollWidth > t.clientWidth + 1,
        more: t.getAttribute('data-more'),
        overflowX: getComputedStyle(t).overflowX,
        firstSticky: first ? getComputedStyle(first).position : '',
        right: Math.round(t.getBoundingClientRect().right)
      }
    })
    const main = document.querySelector<HTMLElement>('[data-testid="phone-shell"] > main')
    return { tables, pageWide: document.documentElement.scrollWidth, mainOver: !!main && main.scrollWidth > main.clientWidth + 1 }
  }, panel)
}

for (const mode of ['jasny', 'ciemny'] as const) {
  test(`TEL-4: Plan roku i Plan spłaty na 390×844 (${mode}) – tabela przewija się sama, strona nie`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: mode === 'ciemny' ? 'dark' : 'light' })
    await connect(page)

    // Year plan: Plan → „Rok” → next year (12 months).
    await page.getByTestId('phone-nav-month').click()
    await page.getByTestId('month-year-toggle').click()
    await page.getByTestId('year-plan-next').click()
    const plan = page.getByTestId('year-plan')
    await expect(plan).toBeVisible()
    await plan.scrollIntoViewIfNeeded()
    await page.waitForTimeout(300)
    const y = await facts(page, 'year-plan')
    console.log(`TEL-4 ${mode} Plan roku: ${JSON.stringify(y)}`)
    const cut = await cutFields(page, 'year-plan')
    console.log(`TEL-4 ${mode} Plan roku – pola z uciętą kwotą: ${JSON.stringify(cut)}`)
    // The defect found (TEL-4, NIE_PRZECHODZI): at 16 px (the phone's field font) „4 000,00” needs 71 px of a 62 px field
    // (`min-w-[72px]`, YearPlan.tsx) – the state as it is; once fixed this line goes red and is to be turned around.
    expect(cut.length, 'kwoty ≥ 1 000 zł ucięte w polach Planu roku (stan faktyczny)').toBeGreaterThan(0)
    expect(y.pageWide).toBeLessThanOrEqual(390)
    expect(y.mainOver).toBe(false)
    expect(y.tables.length).toBeGreaterThan(0)
    for (const t of y.tables) expect(t.right).toBeLessThanOrEqual(390)
    await page.screenshot({ path: `${DIR}/TEL-4-plan-roku-${mode}.png`, animations: 'disabled' })
    // Scrolled to its end: the left edge marked.
    const wide = plan.locator('table').first()
    if (y.tables[0]?.scrolls) {
      await wide.evaluate((el) => (el.scrollLeft = el.scrollWidth))
      await expect(wide).toHaveAttribute('data-more', 'left')
      await page.screenshot({ path: `${DIR}/TEL-4-plan-roku-koniec-${mode}.png`, animations: 'disabled' })
    }

    // Payoff plan: Więcej → Analizy (radar) → „Plan spłaty pożyczek”, an overpayment typed for the comparison columns.
    await page.getByTestId('phone-nav-more').click()
    await page.getByTestId('phone-more-radar').click()
    const pay = page.getByTestId('radar-payoff')
    await pay.scrollIntoViewIfNeeded()
    const extra = pay.getByTestId('radar-payoff-extra')
    await extra.click()
    await extra.fill('300')
    await extra.press('Enter')
    await expect(pay.getByTestId('radar-payoff-less').locator('td')).toHaveCount(4)
    await pay.scrollIntoViewIfNeeded()
    await page.waitForTimeout(300)
    const p = await facts(page, 'radar-payoff')
    console.log(`TEL-4 ${mode} Plan spłaty: ${JSON.stringify(p)}`)
    console.log(`TEL-4 ${mode} Plan spłaty – pola z uciętą kwotą: ${JSON.stringify(await cutFields(page, 'radar-payoff'))}`)
    expect(p.pageWide).toBeLessThanOrEqual(390)
    expect(p.mainOver).toBe(false)
    for (const t of p.tables) expect(t.right).toBeLessThanOrEqual(390)
    await page.screenshot({ path: `${DIR}/TEL-4-plan-splaty-${mode}.png`, animations: 'disabled' })
    // The loans' table scrolled to its end: its other columns (the interest field, the schedule's link).
    const loans = page.getByTestId('radar-payoff-loans')
    await loans.evaluate((el) => {
      const t = el.tagName === 'TABLE' ? el : el.querySelector('table')
      if (t) t.scrollLeft = t.scrollWidth
    })
    await page.waitForTimeout(200)
    await page.screenshot({ path: `${DIR}/TEL-4-plan-splaty-pozyczki-koniec-${mode}.png`, animations: 'disabled' })
    await page.getByTestId('radar-payoff-months').scrollIntoViewIfNeeded()
    await page.screenshot({ path: `${DIR}/TEL-4-plan-splaty-miesiace-${mode}.png`, animations: 'disabled' })
  })
}
