// 1.29.0, k12 (W6) on the phone: the card „Nowy miesiąc” over „Ten miesiąc” – one tap saves the surplus and the inflow from
// XTB when the phone reads ICTTJ's folder; without it the inflow is only told („zatwierdzisz na komputerze”) and the surplus
// is saved. The clock is fixed at the mock-ups' day.
import type { Page } from '@playwright/test'
import { BIKE, DAY, DECEMBER, INFLOW, january, payoutFile, PAYOUT } from '../e2e/k12-fixture'
import { ICTJ_FOLDER } from '../mobile/ictjFixture'
import { expect, test } from './page-errors'
import { seedDrive, startPhoneServer, zl, type PhoneServer } from './server'

const FOLDER = 'FinancialIntel'
let srv: PhoneServer

async function open(page: Page, ictj: boolean, world?: Parameters<typeof january>[0]): Promise<void> {
  seedDrive(srv.drive, FOLDER, january(world))
  if (ictj) for (const [rel, content] of Object.entries(payoutFile())) srv.drive.put(`${ICTJ_FOLDER}/${rel}`, content)
  srv.drive.guard(ICTJ_FOLDER)
  await page.clock.install({ time: new Date(`${DAY}T10:00:00+01:00`) })
  await page.addInitScript((cfg) => {
    window.__FI_PHONE_TEST__ = cfg
  }, { graphBase: `${srv.url}/v1.0`, authority: `${srv.url}/v1.0`, version: '1.29.0-test' })
  await page.goto(`${srv.url}/index.html`)
  await page.getByTestId('phone-client-id').fill('0a1b2c3d-1111-2222-3333-444455556666')
  await page.getByTestId('phone-signin').click()
  await page.getByTestId('phone-folder-connect').click()
  await expect(card(page).getByTestId(ictj ? 'bridge-new-month-inflow' : 'bridge-new-month-elsewhere')).toBeVisible({ timeout: 20_000 })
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

const card = (page: Page) => page.getByTestId('bridge-new-month')
const toast = (page: Page, text: string) => page.getByTestId('toast').filter({ hasText: text })
/** What came or went moved the rest: for 0,9 s a tap is taken as meant for what was there. */
const settled = (page: Page) => page.clock.fastForward(1000)
async function doubleTap(page: Page, testId: string): Promise<void> {
  const button = card(page).getByTestId(testId)
  await button.scrollIntoViewIfNeeded()
  const at = (await button.boundingBox())!
  await page.touchscreen.tap(at.x + at.width / 2, at.y + at.height / 2)
  await page.touchscreen.tap(at.x + at.width / 2, at.y + at.height / 2)
}
const drive = (dir: string) =>
  srv.drive
    .files(FOLDER)
    .filter((f) => f.startsWith(`${dir}/`))
    .map((f) => JSON.parse(srv.drive.read(`${FOLDER}/${f}`)!) as Record<string, unknown>)
const loot = () => drive('months').find((p) => p.month === DECEMBER)!.loot ?? null
const approved = () => (JSON.parse(srv.drive.read(`${FOLDER}/fi.json`)!) as { settings: { budget: { monthApproved?: string } } }).settings.budget.monthApproved ?? null

/** Buttons a finger would miss: 44 pt around the middle of each must be its own – and nothing wider than the phone. */
async function misfits(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const root = document.querySelector<HTMLElement>('[data-testid="bridge-new-month"]')!
    const out = [...root.querySelectorAll<HTMLElement>('button, label')].flatMap((b) => {
      b.scrollIntoView({ block: 'center' })
      const box = b.getBoundingClientRect()
      const x = box.left + box.width / 2
      const y = box.top + box.height / 2
      const own = ([dx, dy]: [number, number]) => {
        const at = document.elementFromPoint(x + dx, y + dy)
        return at === b || b.contains(at)
      }
      const fits = ([[0, -21], [0, 21], [-21, 0], [21, 0]] as Array<[number, number]>).every(own)
      return fits && box.right <= window.innerWidth ? [] : [`${b.dataset.testid ?? b.innerText} ${Math.round(box.width)}x${Math.round(box.height)}`]
    })
    window.scrollTo(0, 0)
    return document.documentElement.scrollWidth > window.innerWidth ? [...out, `szerokość ${document.documentElement.scrollWidth}`] : out
  })
}

test('Karta z folderem ICTTJ: jedno dotknięcie zapisuje nadwyżkę i wpływ, „Cofnij” przywraca; folder ICTTJ bez zmian', async ({ page }) => {
  await open(page, true)
  await expect(card(page).getByTestId('bridge-new-month-loot')).toHaveText(/^Nadwyżka z grudnia2\s500,00\szłcała do bufora płynnościZmień$/)
  await expect(card(page).getByTestId('bridge-new-month-inflow')).toHaveText(/^Wpływ z XTB 02\.012\s500,00\szł320,00\szł do bufora, 2\s180,00\szł na WakacjeZmień$/)
  await expect(card(page).getByTestId('bridge-new-month-deadline')).toHaveText('Bez decyzji do 7 stycznia nadwyżka trafi do bufora, a plan zostanie jak w grudniu.')
  await expect(page.locator('[data-testid="briefing-item"]:is([data-kind="loot"], [data-kind="dock"])')).toHaveCount(0)
  expect(await misfits(page)).toEqual([])
  // Two quick taps: the second one is not for what came under the finger.
  await doubleTap(page, 'bridge-new-month-approve')
  await expect(card(page)).toHaveCount(0)
  await expect(page.getByTestId('page-bridge')).toBeVisible()
  await expect(toast(page, 'Styczeń zatwierdzony')).toContainText(/nadwyżka 2\s500,00\szł do bufora, wpływ z XTB 2\s500,00\szł podzielony\./)
  await expect.poll(() => drive('dockings').map((d) => [d.transactionId, d.ictjEntryId, d.pool, d.split]), { timeout: 20_000 }).toEqual([[INFLOW, PAYOUT, 'current', null]])
  await expect.poll(loot, { timeout: 20_000 }).toMatchObject({ shields: zl(2500) })
  await expect.poll(approved, { timeout: 20_000 }).toBe('2027-01')
  await settled(page)
  await toast(page, 'Styczeń zatwierdzony').getByTestId('toast-action').tap()
  await expect(card(page).getByTestId('bridge-new-month-inflow')).toBeVisible()
  await expect.poll(() => [loot(), drive('dockings').length, approved()], { timeout: 20_000 }).toEqual([null, 0, null])
})

test('Bez folderu ICTTJ: wpływ „zatwierdzisz na komputerze”; „Zmień” z kwotą i „Zatwierdź miesiąc” bez wyjścia z pola', async ({ page }) => {
  await open(page, false)
  const elsewhere = card(page).getByTestId('bridge-new-month-elsewhere')
  await expect(elsewhere).toHaveText(/^Wpływ z XTB 02\.012\s500,00\szłzatwierdzisz na komputerze$/)
  await expect(elsewhere.getByRole('button')).toHaveCount(0)
  await expect(page.getByTestId('briefing-info').locator('[data-kind="dock"]')).toHaveCount(0)

  // „Później”: the surplus on the list, the inflow only told there again.
  await card(page).getByTestId('bridge-new-month-later').tap()
  await expect(card(page)).toHaveCount(0)
  await expect(page.locator('[data-testid="briefing-item"][data-kind="loot"]')).toHaveCount(1)
  await expect(page.getByTestId('briefing-info').locator('[data-kind="dock"]')).toHaveCount(1)
  await settled(page)
  await toast(page, 'Karta wróci jutro.').getByTestId('toast-action').tap()
  await expect(card(page)).toBeVisible()
  await settled(page)

  await card(page).getByTestId('bridge-new-month-loot-change').tap()
  await card(page).getByTestId('bridge-new-month-pick-other').tap()
  await expect(card(page).getByTestId('bridge-new-month-shields')).toHaveText(/^Po zatwierdzeniu w buforze będzie 14\s500,00\szł\.$/)
  expect(await misfits(page)).toEqual([])
  const goal = card(page).getByRole('textbox', { name: 'Cel Rower' })
  await goal.tap()
  await goal.fill('400')
  await card(page).getByTestId('bridge-new-month-approve').tap()
  await expect(card(page)).toHaveCount(0)
  await expect.poll(loot, { timeout: 20_000 }).toMatchObject({ shields: zl(2100), goals: { [BIKE]: zl(400) } })
  await expect.poll(approved, { timeout: 20_000 }).toBe('2027-01')
  expect(drive('dockings')).toEqual([])
  await expect(toast(page, 'Styczeń zatwierdzony')).not.toContainText('XTB')
})

test('Kwoty zmieniły się przed dotknięciem: dwa szybkie dotknięcia pokazują nowe i nic nie zapisują, dopiero następne zatwierdza', async ({ page }) => {
  // The inflow of today at 10:05: until then the surplus fills the buffer first, later the inflow does.
  await open(page, true, { inflow: { date: DAY, time: '10:05' } })
  const inflow = card(page).getByTestId('bridge-new-month-inflow-text')
  await expect(inflow).toHaveText(/^2\s500,00\szł na Wakacje$/)
  // No timer runs: the phone does not read the folder again, the card still shows the amounts of 10:00.
  await page.clock.setSystemTime(new Date(`${DAY}T10:10:00+01:00`))
  await doubleTap(page, 'bridge-new-month-approve')
  await expect(toast(page, 'Kwoty na karcie zmieniły się przed chwilą')).toBeVisible()
  await expect(inflow).toHaveText(/^320,00\szł do bufora, 2\s180,00\szł na Wakacje$/)
  await expect(toast(page, 'Styczeń zatwierdzony')).toHaveCount(0)
  await settled(page)
  expect([loot(), drive('dockings').length, approved()]).toEqual([null, 0, null])
  await card(page).getByTestId('bridge-new-month-approve').tap()
  await expect(toast(page, 'Styczeń zatwierdzony')).toBeVisible()
  await expect.poll(approved, { timeout: 20_000 }).toBe('2027-01')
})

test('Kwota nie do odczytania: „Zatwierdź miesiąc” nic nie zapisuje, także drugim dotknięciem, i wraca do pola', async ({ page }) => {
  await open(page, false)
  await card(page).getByTestId('bridge-new-month-loot-change').tap()
  await card(page).getByTestId('bridge-new-month-pick-other').tap()
  const goal = card(page).getByRole('textbox', { name: 'Cel Rower' })
  await goal.tap()
  await goal.fill('')
  await doubleTap(page, 'bridge-new-month-approve')
  await expect(toast(page, 'Kwota nie może być pusta – zostaje poprzednia.')).toBeVisible()
  await expect(goal).toBeFocused()
  await expect(card(page)).toBeVisible()
  await settled(page)
  expect([loot(), approved()]).toEqual([null, null])
  await goal.fill('400')
  await card(page).getByTestId('bridge-new-month-approve').tap()
  await expect.poll(loot, { timeout: 20_000 }).toMatchObject({ goals: { [BIKE]: zl(400) } })
})

test('„Porównaj ze średnimi” na telefonie: różnice w dwóch liniach, przyciski na palec; pod „Zmień” Plan miesiąca', async ({ page }) => {
  await open(page, false)
  await card(page).getByTestId('bridge-new-month-compare').tap()
  const look = card(page).getByTestId('bridge-new-month-averages')
  await expect(look.getByTestId('bridge-new-month-averages-row').first()).toHaveText(/^Jedzenie[^\d]*300,00\szł1\s500,00\szł → 1\s200,00\szł$/)
  await expect(look.getByTestId('bridge-new-month-averages-sum')).toContainText(/2\s000,00\szł → 1\s500,00\szł/)
  expect(await misfits(page)).toEqual([])
  await look.getByTestId('bridge-new-month-averages-close').tap()
  await expect(look).toHaveCount(0)
  await card(page).getByTestId('bridge-new-month-plan-change').tap()
  await expect(page.getByTestId('page-month')).toBeVisible()
  expect(drive('months').map((p) => p.month).sort()).toEqual(['2026-10', '2026-11', '2026-12'])
})
