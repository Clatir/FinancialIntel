// 1.29.0, k10 (W1, A2) on the phone: „Do zrobienia” is the computer's list – Pulpit's five first matters with their buttons
// and „Pokaż wszystkie (N)”, the same rows on the whole list – and has every button the computer has: „Rozlicz” of a member's
// debt was missing, like „Zapłacone poza budżetem” of a fee (`phone-id.spec.ts`). The clock is fixed at the mock-ups' day.
import type { Page } from '@playwright/test'
import { CASH_ACCOUNT_ID } from '../../src/shared/schema/budget'
import { DAY, dearer, december, IKEA, INFLOW, PAYOUT, payoutFile, RENT, TATA, TEL, type World } from '../e2e/k10-fixture'
import { ICTJ_FOLDER } from '../mobile/ictjFixture'
import { expect, test } from './page-errors'
import { seedDrive, startPhoneServer, zl, type PhoneServer } from './server'

const FOLDER = 'FinancialIntel'

let srv: PhoneServer

async function open(page: Page, world: World, matters: number): Promise<void> {
  seedDrive(srv.drive, FOLDER, world)
  for (const [rel, content] of Object.entries(payoutFile())) srv.drive.put(`${ICTJ_FOLDER}/${rel}`, content)
  srv.drive.guard(ICTJ_FOLDER)
  await page.clock.install({ time: new Date(`${DAY}T10:00:00+01:00`) })
  await page.addInitScript((cfg) => {
    window.__FI_PHONE_TEST__ = cfg
  }, { graphBase: `${srv.url}/v1.0`, authority: `${srv.url}/v1.0`, version: '1.29.0-test' })
  await page.goto(`${srv.url}/index.html`)
  await page.getByTestId('phone-client-id').fill('0a1b2c3d-1111-2222-3333-444455556666')
  await page.getByTestId('phone-signin').click()
  await page.getByTestId('phone-folder-connect').click()
  await expect(page.getByTestId('page-bridge')).toBeVisible()
  // ICTTJ's folder is found after the first sync: the inflow from XTB becomes a matter of this phone.
  await expect(page.getByTestId('bridge-briefing')).toContainText(`Do zrobienia (${matters})`, { timeout: 20_000 })
  await settled(page)
}

test.beforeEach(async () => {
  srv = await startPhoneServer()
})

test.afterEach(async () => {
  // Read only, whatever was tapped.
  expect(srv.drive.writesInto).toEqual([])
  await srv.close()
})

const drive = (dir: string) =>
  srv.drive
    .files(FOLDER)
    .filter((f) => f.startsWith(`${dir}/`))
    .map((f) => JSON.parse(srv.drive.read(`${FOLDER}/${f}`)!) as Record<string, unknown>)
const today = () => drive('transactions').filter((t) => t.date === DAY)
const toast = (page: Page, text: string) => page.getByTestId('toast').filter({ hasText: text })
const row = (page: Page, item: string, kind: string, text = '') => page.locator(`[data-testid="${item}"][data-kind="${kind}"]`).filter({ hasText: text })
/** A row that came or went moves the others: for 0,9 s a tap is taken as meant for what was there. */
const settled = (page: Page) => page.clock.fastForward(1000)
async function openList(page: Page) {
  await page.getByTestId('phone-nav-more').tap()
  await expect(page.getByTestId('phone-nav-inbox')).toContainText('Do zrobienia')
  await page.getByTestId('phone-nav-inbox').tap()
  await expect(page.getByTestId('page-inbox')).toBeVisible()
}

/** What a finger would miss (a control under 44 pt), words outside their button, and what is wider than the phone. */
async function misfits(page: Page, root: string): Promise<string[]> {
  return page.evaluate((sel) => {
    const el = document.querySelector<HTMLElement>(sel)!
    const small = [...el.querySelectorAll<HTMLElement>('button, input')].flatMap((b) => {
      const box = b.getBoundingClientRect()
      const words = document.createRange()
      words.selectNodeContents(b)
      const text = words.getBoundingClientRect()
      const out = text.width > 0 && (text.left < box.left || text.right > box.right || text.top < box.top || text.bottom > box.bottom)
      return out || box.height < 43.5 || box.width < 43.5 || box.right > window.innerWidth + 1 ? [`${b.innerText || b.dataset.testid} ${Math.round(box.width)}x${Math.round(box.height)}, słowa ${Math.round(text.width)}x${Math.round(text.height)}`] : []
    })
    return document.documentElement.scrollWidth > window.innerWidth ? [...small, `szerokość ${document.documentElement.scrollWidth}`] : small
  }, root)
}

test('Pulpit telefonu: 5 pierwszych spraw z przyciskami i „Pokaż wszystkie (10)”; wpływ z XTB dzielony w wierszu, folder ICTTJ bez zmian', async ({ page }) => {
  await open(page, december(), 10)
  const kinds = (item: string) => page.getByTestId(item).evaluateAll((els) => els.map((e) => e.getAttribute('data-kind')))
  expect(await kinds('briefing-item')).toEqual(['fees', 'fees', 'fees', 'fees', 'dock'])
  const phone = row(page, 'briefing-item', 'fees', 'Telefon')
  await expect(phone).toContainText('2 terminy bez płatności (lis i gru)')
  await expect(phone.getByRole('button')).toHaveText([/^Telefon/, 'Zapłacone dziś', 'Zrezygnowano', ''])
  expect(await misfits(page, '[data-testid="bridge-briefing"]')).toEqual([])

  // The split and its button in the row, no window (A2).
  const dock = row(page, 'briefing-item', 'dock')
  await expect(dock).toContainText(/22\.12: 2\s500,00\szł/)
  await dock.getByTestId('briefing-split').tap()
  await expect(dock).toHaveCount(0)
  await expect(page.getByTestId('docking-dialog')).toHaveCount(0)
  await expect.poll(() => drive('dockings').map((d) => [d.transactionId, d.ictjEntryId, d.pool, d.split]), { timeout: 20_000 }).toEqual([[INFLOW, PAYOUT, 'current', null]])
  await toast(page, 'Podzielono').getByTestId('toast-action').tap()
  await expect(dock).toHaveCount(1)
  await expect.poll(() => drive('dockings').length, { timeout: 20_000 }).toBe(0)

  // The whole list: every matter with the same number, then what is only to come.
  await page.getByTestId('briefing-all').filter({ hasText: 'Pokaż wszystkie (10)' }).tap()
  await expect(page.getByTestId('page-inbox')).toBeVisible()
  await expect(page.getByTestId('inbox-count')).toHaveText('10 spraw')
  expect(await kinds('inbox-item')).toEqual(['fees', 'fees', 'fees', 'fees', 'dock', 'import', 'balances', 'balances', 'uncategorized', 'refunds', 'plan'])
  await expect(page.getByTestId('inbox-info')).toContainText('Przegląd auta za 12 dni')
  expect(await misfits(page, '[data-testid="page-inbox"]')).toEqual([])
  await expect(page.getByTestId('page-inbox')).not.toContainText(/Ctrl|Enter|[Kk]likn/)
})

test('Usterka: dług domownika na telefonie ma „Oddał(a) … gotówką”, a pod „…” „Rozlicz” i „Pokaż zakupy”', async ({ page }) => {
  await open(page, december(), 10)
  await openList(page)
  const debt = row(page, 'inbox-item', 'refunds', 'Tata')
  await expect(debt).toContainText('do oddania, zakup z 21.11 (32 dni)')
  const cash = debt.getByTestId('inbox-refund-cash')
  await expect(cash).toHaveText('Oddał(a) 480,00 zł gotówką')
  await cash.tap()
  await expect(debt).toHaveCount(0)
  await expect(page.getByTestId('inbox-count')).toHaveText('9 spraw')
  await expect.poll(() => today().map((t) => [t.accountId, t.memberId, t.amount, t.covers]), { timeout: 20_000 }).toEqual([[CASH_ACCOUNT_ID, TATA, zl(480), [IKEA]]])
  await toast(page, 'Oddane gotówką (Tata): 480,00 zł.').getByTestId('toast-action').tap()
  await expect(debt).toHaveCount(1)
  await expect.poll(() => today().length, { timeout: 20_000 }).toBe(0)

  await debt.getByTestId('inbox-more').tap()
  await expect(page.getByRole('menuitem')).toHaveText(['Rozlicz', 'Pokaż zakupy'])
  expect(await misfits(page, '[data-testid="inbox-more-list"]')).toEqual([])
  await page.getByRole('menuitem', { name: 'Rozlicz' }).tap()
  await expect(page.locator('[data-testid="radar-member"][data-member="Tata"]')).toBeVisible()

  await openList(page)
  await debt.getByTestId('inbox-more').tap()
  await page.getByRole('menuitem', { name: 'Pokaż zakupy' }).tap()
  await expect(page.getByTestId('page-operations')).toBeVisible()
  await expect(page.getByTestId('operation-row')).toHaveCount(1)
  await expect(page.getByTestId('operation-row')).toContainText('IKEA')
})

test('Podwójne dotknięcie „Zapłacone dziś” załatwia jedną sprawę: wiersz, który wszedł pod palec, zostaje', async ({ page }) => {
  await open(page, december(), 10)
  await openList(page)
  const pay = row(page, 'inbox-item', 'fees', 'Telefon').getByTestId('inbox-pay')
  await pay.scrollIntoViewIfNeeded()
  const at = (await pay.boundingBox())!
  await page.touchscreen.tap(at.x + at.width / 2, at.y + at.height / 2)
  await page.touchscreen.tap(at.x + at.width / 2, at.y + at.height / 2)
  await expect(row(page, 'inbox-item', 'fees', 'Telefon')).toHaveCount(0)
  await expect(page.getByTestId('inbox-count')).toHaveText('9 spraw')
  await expect.poll(() => today().map((t) => t.containerId), { timeout: 20_000 }).toEqual([TEL, TEL])
  await settled(page)
  await row(page, 'inbox-item', 'fees', 'Czynsz').getByTestId('inbox-pay').tap()
  await expect(page.getByTestId('inbox-count')).toHaveText('8 spraw')
  await expect.poll(() => today().map((t) => t.containerId).sort(), { timeout: 20_000 }).toEqual([RENT, TEL, TEL].sort())
})

test('Najdłuższe słowa przycisków mieszczą się w nich – także przy „Rozmiar tekstu” 130 %', async ({ page }) => {
  // The ten, the new price and Castorama's sum; 11 is there only until ICTTJ's folder is read.
  await open(page, december(dearer()), 12)
  await openList(page)
  await expect(row(page, 'inbox-item', 'cargo').getByTestId('inbox-price')).toHaveText(/^Zaktualizuj do 1\s189,00 zł$/)
  await expect(row(page, 'inbox-item', 'alarm').getByTestId('inbox-cover')).toBeVisible()
  expect(await misfits(page, '[data-testid="page-inbox"]')).toEqual([])
  // 130 % is a layout narrower by as much (`textSize.ts`).
  await page.setViewportSize({ width: 300, height: 650 })
  expect(await misfits(page, '[data-testid="page-inbox"]')).toEqual([])
  await page.getByTestId('phone-nav-bridge').tap()
  expect(await misfits(page, '[data-testid="bridge-briefing"]')).toEqual([])
})
