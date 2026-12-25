import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { launch } from './app'
import { json, records } from './files'
import { BIKE, DAY, DECEMBER, FOOD, HOME, INFLOW, january, payoutFile, PAYOUT } from './k12-fixture'
import { seedFolder, zl } from './seed'

/**
 * 1.29.0, k12 (W6): the card „Nowy miesiąc” on Pulpit in the first week of a month – the surplus and the inflow from XTB
 * saved with one click and one „Cofnij”, asked nowhere else meanwhile; „Zmień”, „Później”, „Porównaj ze średnimi”. The
 * renderer's clock is fixed at the day of the approved mock-ups.
 */
async function open(o: Parameters<typeof january>[0] & { day?: string } = {}) {
  const base = mkdtempSync(join(tmpdir(), 'fi-k12-'))
  const dataDir = join(base, 'FinancialIntel')
  seedFolder(dataDir, january(o))
  const ictj = join(base, 'ICTJ')
  for (const [rel, content] of Object.entries(payoutFile())) {
    mkdirSync(dirname(join(ictj, rel)), { recursive: true })
    writeFileSync(join(ictj, rel), content)
  }
  const l = await launch({ dataDir, env: { FI_ICTJ_DIR: ictj, FI_ICTJ_LAUNCH: 'dry' } })
  await l.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.setContentSize(1280, 860))
  await l.page.clock.install({ time: new Date(`${o.day ?? DAY}T10:00:00+01:00`) })
  await l.page.reload()
  await expect(l.page.getByTestId('page-bridge')).toBeVisible()
  return l
}
const card = (page: Page) => page.getByTestId('bridge-new-month')
const toast = (page: Page, text: string | RegExp) => page.getByRole('status').filter({ hasText: text })
const listed = (page: Page, kind: string) => page.locator(`[data-testid="briefing-item"][data-kind="${kind}"]`)
const badge = async (page: Page) => Number((await page.getByTestId('nav-inbox').getAttribute('data-badge')) ?? 0)
const loot = async (dir: string) => (await records(dir, 'months')).find((p) => p.month === DECEMBER)?.loot ?? null
const dockings = async (dir: string) => (await records(dir, 'dockings')).map((d) => [d.transactionId, d.ictjEntryId, d.pool, d.split])
const approved = async (dir: string) => (await json(join(dir, 'fi.json'))).settings.budget.monthApproved ?? null

test('Karta jak na makiecie; „Zatwierdź miesiąc” zapisuje nadwyżkę i wpływ jednym kliknięciem, jedno „Cofnij” przywraca wszystko', async () => {
  const { app, page, dataDir, errors } = await open()
  try {
    await expect(card(page).getByRole('heading')).toHaveText('Nowy miesiąc: styczeń 2027')
    await expect(card(page).getByTestId('bridge-new-month-result')).toHaveText('Grudzień zamknięty na plus.')
    const surplus = card(page).getByTestId('bridge-new-month-loot')
    await expect(surplus).toHaveText(/^Nadwyżka z grudnia2\s500,00\szłcała do bufora płynności, będzie w nim 14\s500,00\szłZmień$/)
    const inflow = card(page).getByTestId('bridge-new-month-inflow')
    await expect(inflow).toHaveText(/^Wpływ z XTB 02\.012\s500,00\szł320,00\szł do bufora, 2\s180,00\szł na WakacjeZmień$/)
    await expect(card(page).getByTestId('bridge-new-month-plan')).toHaveText(/^Pensja i koperty4\s000,00\szł2 koperty na 2\s000,00\szł, jak w grudniuPorównaj ze średnimiZmień$/)
    await expect(card(page).getByTestId('bridge-new-month-deadline')).toHaveText('Bez decyzji do 7 stycznia: nadwyżka do bufora, plan jak w grudniu.')
    // Over „Ten miesiąc”, under the day's strip; no window of its own, no folding.
    const [strip, box, month] = await Promise.all([page.getByTestId('bridge-day').boundingBox(), card(page).boundingBox(), page.getByTestId('bridge-month').boundingBox()])
    expect(strip!.y + strip!.height).toBeLessThan(box!.y)
    expect(box!.y + box!.height).toBeLessThan(month!.y)
    await expect(card(page).getByTestId('panel-detach')).toHaveCount(0)
    // Asked here, so not on the list and not in the counter.
    await expect(listed(page, 'loot')).toHaveCount(0)
    await expect(listed(page, 'dock')).toHaveCount(0)
    const without = await badge(page)

    // Reached by the keyboard alone: „×”, the three „Zmień” (and the comparison), then the main button.
    await card(page).getByTestId('bridge-new-month-close').focus()
    for (const next of ['loot-change', 'inflow-change', 'compare', 'plan-change', 'approve']) {
      await page.keyboard.press('Tab')
      await expect(card(page).getByTestId(`bridge-new-month-${next}`)).toBeFocused()
    }
    // A double click: „Ten miesiąc” moves up under the pointer, nothing opens.
    await card(page).getByTestId('bridge-new-month-approve').dblclick()
    await expect(card(page)).toHaveCount(0)
    await expect(page.getByTestId('page-bridge')).toBeVisible()
    const done = toast(page, 'Styczeń zatwierdzony')
    await expect(done).toContainText(/Styczeń zatwierdzony: nadwyżka 2\s500,00\szł do bufora, wpływ z XTB 2\s500,00\szł podzielony\./)
    await expect(done).toHaveCount(1)
    await expect.poll(() => loot(dataDir)).toMatchObject({ shields: zl(2500), nextMonth: 0, goals: {} })
    await expect.poll(() => dockings(dataDir)).toEqual([[INFLOW, PAYOUT, 'current', null]])
    await expect.poll(() => approved(dataDir)).toBe('2027-01')
    // What the card said is what the budget has.
    await expect(page.getByTestId('bridge-state')).toContainText(/14\s500,00\szł/)
    expect(await badge(page)).toBe(without)
    await expect(listed(page, 'loot')).toHaveCount(0)

    await done.getByRole('button', { name: 'Cofnij' }).click()
    await expect(card(page)).toBeVisible()
    await expect(inflow).toHaveText(/320,00\szł do bufora/)
    await expect.poll(() => loot(dataDir)).toBeNull()
    await expect.poll(() => dockings(dataDir)).toEqual([])
    await expect.poll(() => approved(dataDir)).toBeNull()
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('„Zmień”: „Jak ostatnio” i własne kwoty w karcie, za duże blokują przycisk; wpływ – okno podziału, pensja – Plan miesiąca', async () => {
  const { app, page, dataDir, errors } = await open({ again: true })
  try {
    const surplus = card(page).getByTestId('bridge-new-month-loot-text')
    // The last decision split it: that first.
    await expect(surplus).toHaveText(/^1\s250,00\szł na Rower, 1\s250,00\szł do bufora, będzie w nim \d+\s?\d+,\d\d\szł$/)
    await card(page).getByTestId('bridge-new-month-loot-change').click()
    await expect(card(page).getByTestId('bridge-new-month-pick')).toContainText('połowa na Rower, reszta do bufora')
    await expect(card(page).getByTestId('bridge-new-month-pick')).not.toContainText('co miesiąc')
    await expect(card(page).getByTestId('bridge-new-month-pick-again')).toBeChecked()
    await card(page).getByTestId('bridge-new-month-pick-shields').check()
    await expect(surplus).toHaveText(/^cała do bufora płynności, będzie w nim/)
    await card(page).getByTestId('bridge-new-month-pick-other').check()
    const goal = card(page).getByRole('textbox', { name: 'Cel Rower' })
    await goal.click()
    await goal.fill('3000')
    await page.keyboard.press('Tab')
    await expect(card(page).getByTestId('bridge-new-month-approve')).toBeDisabled()
    await expect(card(page).getByTestId('bridge-new-month-why')).toHaveText(/^Podział przekracza nadwyżkę o 500,00\szł – zmniejsz kwoty\.$/)
    await expect(card(page).getByTestId('loot-confirm')).toHaveCount(0)
    // Kept while another screen is looked at; nothing saved by it.
    await page.keyboard.press('Control+2')
    await expect(page.getByTestId('page-operations')).toBeVisible()
    await page.keyboard.press('Control+1')
    await expect(goal).toHaveValue(/^3\s000,00$/)
    expect(await loot(dataDir)).toBeNull()
    // The amount typed and not left: counted by the button itself.
    await goal.click()
    await goal.fill('400')
    await page.keyboard.press('Tab')
    const next = card(page).getByRole('textbox', { name: 'Na następny miesiąc' })
    await next.click()
    await next.fill('100')
    await expect(card(page).getByTestId('bridge-new-month-approve')).toBeEnabled()
    await card(page).getByTestId('bridge-new-month-approve').click()
    await expect.poll(() => loot(dataDir)).toMatchObject({ shields: zl(2000), nextMonth: zl(100), goals: { [BIKE]: zl(400) } })
    await expect(toast(page, 'Styczeń zatwierdzony')).toContainText(/nadwyżka 2\s500,00\szł podzielona \(400,00\szł na Rower, 100,00\szł na styczeń, 2\s000,00\szł do bufora\)/)
    await toast(page, 'Styczeń zatwierdzony').getByRole('button', { name: 'Cofnij' }).click()
    // The amounts typed come back with the card.
    await expect(goal).toHaveValue('400,00')
    await expect(surplus).toHaveText(/^400,00\szł na Rower, 100,00\szł na styczeń/)
    await expect.poll(() => loot(dataDir)).toBeNull()

    // The inflow: today's window, saved by itself – its row goes, the rest of the card stays.
    await card(page).getByTestId('bridge-new-month-inflow-change').click()
    await page.getByTestId('docking-confirm').click()
    await expect(card(page).getByTestId('bridge-new-month-inflow')).toHaveCount(0)
    await expect.poll(async () => (await dockings(dataDir)).length).toBe(1)
    await expect(card(page).getByTestId('bridge-new-month-loot')).toBeVisible()

    await card(page).getByTestId('bridge-new-month-plan-change').click()
    await expect(page.getByTestId('page-month')).toBeVisible()
    await expect(page.getByTestId('month-salary')).toBeFocused()
    // The strip of Plan miesiąca stays.
    await expect(page.getByTestId('month-start-strip')).toBeVisible()
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('Kwota nie do odczytania zatrzymuje „Zatwierdź miesiąc”: nic nie zapisano, fokus wraca do pola; Esc i drugie kliknięcie – zapis', async () => {
  const { app, page, dataDir, errors } = await open()
  try {
    await card(page).getByTestId('bridge-new-month-loot-change').click()
    await card(page).getByTestId('bridge-new-month-pick-other').check()
    const goal = card(page).getByRole('textbox', { name: 'Cel Rower' })
    const next = card(page).getByRole('textbox', { name: 'Na następny miesiąc' })
    const approve = card(page).getByTestId('bridge-new-month-approve')
    await goal.fill('400')
    await page.keyboard.press('Tab')
    // A double click: the second one saves nothing either.
    await goal.fill('4oo')
    await approve.dblclick()
    await expect(toast(page, 'Nieprawidłowa kwota – zostaje poprzednia')).toBeVisible()
    await expect(goal).toBeFocused()
    await expect(goal).toHaveValue('400,00')
    // The next field typed in meanwhile does not clear it – the amount before was never looked at. Its amount makes the
    // surplus' row a line taller: the click still lands on the button.
    await goal.fill('')
    await next.click()
    await next.fill('100')
    await approve.click()
    await expect(goal).toBeFocused()
    expect([await loot(dataDir), await approved(dataDir)]).toEqual([null, null])
    // Left with Esc: the amount before, asked for.
    await goal.fill('4o')
    await page.keyboard.press('Escape')
    await expect(goal).toHaveValue('400,00')
    await approve.click()
    await expect.poll(() => loot(dataDir)).toMatchObject({ nextMonth: zl(100), goals: { [BIKE]: zl(400) } })
    await expect.poll(() => approved(dataDir)).toBe('2027-01')
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('„Później” i „×”: sprawy wracają na listę i do licznika do jutra; po ponownym otwarciu okna też', async () => {
  const { app, page, dataDir, errors } = await open()
  try {
    await expect(card(page)).toBeVisible()
    const without = await badge(page)
    await card(page).getByTestId('bridge-new-month-later').click()
    await expect(card(page)).toHaveCount(0)
    await expect(listed(page, 'loot')).toHaveCount(1)
    await expect(listed(page, 'dock')).toHaveCount(1)
    await expect(page.getByTestId('nav-inbox')).toHaveAttribute('data-badge', String(without + 2))
    await expect(page.getByTestId('bridge-briefing')).toContainText(`Do zrobienia (${without + 2})`)
    await toast(page, 'Karta wróci jutro.').getByRole('button', { name: 'Cofnij' }).click()
    await expect(card(page)).toBeVisible()
    await card(page).getByRole('button', { name: 'Ukryj do jutra' }).click()
    await expect(card(page)).toHaveCount(0)
    await page.reload()
    await expect(listed(page, 'loot')).toHaveCount(1)
    await expect(card(page)).toHaveCount(0)
    // Tomorrow it is back.
    await page.clock.setFixedTime(new Date('2027-01-04T09:00:00+01:00'))
    await page.reload()
    await expect(card(page)).toBeVisible()
    await expect(listed(page, 'loot')).toHaveCount(0)
    expect([await loot(dataDir), await dockings(dataDir), await approved(dataDir)]).toEqual([null, [], null])
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('„Porównaj ze średnimi”: podgląd różnic i przydziału dnia; zapisuje dopiero „Ustaw te koperty”, z „Cofnij”; ukryte kwoty', async () => {
  const { app, page, dataDir, errors } = await open()
  const plans = async () => (await records(dataDir, 'months')).find((p) => p.month === '2027-01')?.envelopes ?? null
  try {
    await card(page).getByTestId('bridge-new-month-compare').click()
    const look = card(page).getByTestId('bridge-new-month-averages')
    await expect(look).toContainText('Średnie z 3 mies. (październik 2026, listopad 2026, grudzień 2026) zmieniłyby te koperty:')
    await expect(look.getByTestId('bridge-new-month-averages-row')).toHaveText([/^Jedzenie[^\d]*1\s500,00\szł1\s200,00\szł−300,00\szł$/, /^Dom[^\d]*500,00\szł300,00\szł−200,00\szł$/])
    await expect(look.getByTestId('bridge-new-month-averages-sum')).toHaveText(/^Wszystkie koperty2\s000,00\szł1\s500,00\szł−500,00\szł$/)
    await expect(look.getByTestId('bridge-new-month-averages-daily')).toHaveText(/^Podstawowy przydział dnia: \d+,\d\d\szł → \d+,\d\d\szł\.$/)
    await look.getByTestId('bridge-new-month-averages-close').click()
    await expect(look).toHaveCount(0)
    expect(await plans()).toBeNull()

    // Masked amounts: no number of money in the card, its buttons and tooltips.
    await card(page).getByTestId('bridge-new-month-compare').click()
    await card(page).getByTestId('bridge-new-month-loot-change').click()
    await card(page).getByTestId('bridge-new-month-compare').click()
    await page.keyboard.press('Control+Shift+Digit4')
    await expect(look).not.toContainText('500,00')
    const shown = await card(page).evaluate((el) => [el.innerText, ...[...el.querySelectorAll('[title],[aria-label]')].flatMap((e) => [e.getAttribute('title') ?? '', e.getAttribute('aria-label') ?? ''])].join('\n'))
    expect(shown).not.toMatch(/\d,\d\d/)
    await page.keyboard.press('Control+Shift+Digit4')

    await look.getByTestId('bridge-new-month-averages-set').click()
    await expect(look).toHaveCount(0)
    await expect.poll(plans).toMatchObject({ [FOOD]: zl(1200), [HOME]: zl(300) })
    await expect(card(page).getByTestId('bridge-new-month-plan-text')).toHaveText(/^2 koperty na 1\s500,00\szł, własny plan stycznia$/)
    await expect(card(page).getByTestId('bridge-new-month-deadline')).toHaveText('Bez decyzji do 7 stycznia: nadwyżka do bufora, plan bez zmian.')
    await card(page).getByTestId('bridge-new-month-compare').click()
    await expect(look).toContainText('Koperty są już takie jak średnie z 3 mies.')
    await toast(page, 'Koperty ze średnich').getByRole('button', { name: 'Cofnij' }).click()
    await expect.poll(plans).toBeNull()
    await expect(card(page).getByTestId('bridge-new-month-plan-text')).toContainText('jak w grudniu')
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('Ósmego dnia i w miesiącu zatwierdzonym na innym komputerze karty nie ma – wpływ jest na liście', async () => {
  for (const o of [{ day: '2027-01-08' }, { approved: '2027-01' }]) {
    const { app, page, errors } = await open(o)
    try {
      await expect(listed(page, 'dock')).toHaveCount(1)
      await expect(card(page)).toHaveCount(0)
      expect(errors).toEqual([])
    } finally {
      await app.close()
    }
  }
})
