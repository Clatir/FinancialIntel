import { expect, test } from '@playwright/test'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { defaultCategoryId, MBANK_ACCOUNT_ID as MBANK } from '../../src/shared/schema'
import { launch } from './app'
import { records } from './files'
import { openForm } from './forms'
import { seedFolder } from './seed'

/**
 * 1.29.0, k4 (D167): the loot in one click (A1), a fee in three fields and Enter, the history's proposals added at once
 * (A4), the salary accepted with „Cofnij”, the cover from a planned envelope first. The renderer's clock is fixed: the
 * loot waits for a decision only to the 7th.
 */
const zl = (v: number) => Math.round(v * 100)
const BIKE = '01KGQAAA000000000000000001'
const FOOD = defaultCategoryId(1)
const HOME = defaultCategoryId(2)
const AUTO = defaultCategoryId(3)

const paid = (day: string, v: number, counterparty: string, categoryId: string | null) => ({ date: day, accountId: MBANK, kind: 'expense', amount: -zl(v), counterparty, categoryId })
const MONTHS = ['2026-07', '2026-08', '2026-09', '2026-10', '2026-11']

test.describe('3.12.2026', () => {
  async function open() {
    const dataDir = join(mkdtempSync(join(tmpdir(), 'fi-d167-')), 'FinancialIntel')
    const plan = { salary: zl(5000), envelopes: { [FOOD]: zl(1200), [HOME]: zl(300), [AUTO]: zl(400) } }
    seedFolder(dataDir, {
      settings: (s) => ({ ...s, budget: { ...s.budget, start: '2026-10-01', initial: { shields: zl(15_000), hull: zl(25_000), goals: {} } } }),
      records: {
        balances: [{ date: '2026-10-01', accountId: MBANK, kind: 'opening', amount: zl(70_000) }],
        goals: [{ id: BIKE, name: 'Rower', target: zl(90_000), priority: 1, source: 'own', activeFrom: '2026-10-01T00:00:00.000Z' }],
        months: [
          { month: '2026-10', ...plan, loot: { decidedAt: '2026-11-02T10:00:00.000Z', shields: zl(1000), nextMonth: 0, goals: { [BIKE]: zl(1000) } } },
          { month: '2026-11', ...plan }
        ],
        transactions: [
          ...MONTHS.flatMap((m) => [paid(`${m}-08`, 43, 'NETFLIX.COM', null), paid(`${m}-12`, 700, 'Biedronka', defaultCategoryId(1, 1))]),
          // This month: Dom 50 zł over its limit.
          paid('2026-12-02', 350, 'Castorama', HOME)
        ]
      }
    })
    const l = await launch({ dataDir })
    await l.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.setContentSize(1280, 860))
    await l.page.clock.install({ time: new Date('2026-12-03T10:00:00+01:00') })
    await l.page.reload()
    await expect(l.page.getByTestId('page-bridge')).toBeVisible()
    return l
  }
  const toast = (l: Awaited<ReturnType<typeof open>>, text: string) => l.page.getByRole('status').filter({ hasText: text })

  test('Nadwyżka: „Jak ostatnio” jednym kliknięciem z „Cofnij”, „Inaczej…” – formularz; pensja z propozycji z „Cofnij”; „Pokryj z koperty” z planowej', async () => {
    const l = await open()
    const { app, page, dataDir, errors } = l
    try {
      await page.keyboard.press('Control+4')
      const loot = page.getByTestId('month-debrief').getByTestId('loot')
      await expect(loot.getByTestId('loot-choice')).toBeVisible()
      await expect(loot.getByTestId('loot-next')).toHaveCount(0)
      await expect(loot.getByTestId('loot-again-what')).toContainText('połowa na Rower, reszta do bufora')
      const saved = async () => (await records(dataDir, 'months')).find((p) => p.month === '2026-11')!.loot as { shields: number; goals: Record<string, number> } | null
      // November: 5 000 − 743 = 4 257,00 zł.
      await expect(loot.getByTestId('loot-again-what')).toContainText('2 128,50 zł i 2 128,50 zł')
      await loot.getByTestId('loot-again').click()
      await expect.poll(saved).toMatchObject({ shields: zl(2128.5), goals: { [BIKE]: zl(2128.5) } })
      await toast(l, 'Podział nadwyżki zatwierdzony').getByTestId('toast-action').click()
      await expect.poll(saved).toBeNull()
      await expect(loot.getByTestId('loot-choice')).toBeVisible()
      // „Inaczej…”: today's form, its first field ready; „Anuluj” – the buttons again.
      await loot.getByTestId('loot-other').click()
      await expect(loot.getByTestId('loot-next')).toBeFocused()
      await loot.getByTestId('loot-cancel').click()
      await loot.getByTestId('loot-shields').click()
      await expect.poll(saved).toMatchObject({ shields: zl(4257), goals: {} })

      // The cover: Auto (planned, 400 zł left) before Jedzenie (daily, 1 200 zł left).
      const home = page.getByTestId('month-envelopes').locator('[data-testid="envelope-state"][data-name="Dom"]')
      await home.getByTestId('envelope-cover').click()
      await expect(page.getByTestId('cover-dialog').getByTestId('cover-from')).toHaveValue(AUTO)
      await page.keyboard.press('Escape')

      // The proposed salary: said with what it was, one „Cofnij”.
      const salary = page.getByTestId('month-salary')
      await expect(salary).toHaveValue('5\u00a0000,00')
      const own = async () => (await records(dataDir, 'months')).find((p) => p.month === '2026-12')?.salary ?? null
      await page.getByTestId('month-salary-propose').click()
      await expect(toast(l, 'Pensja na grudzień:')).toContainText('zamiast 5 000,00 zł.')
      await expect(salary).not.toHaveValue('5\u00a0000,00')
      await expect.poll(own).not.toBeNull()
      await toast(l, 'Pensja na grudzień:').getByTestId('toast-action').click()
      await expect(salary).toHaveValue('5\u00a0000,00')
      await expect.poll(own).toBeNull()
      expect(errors).toEqual([])
    } finally {
      await app.close()
    }
  })

  test('Stała opłata: nazwa, kwota, dzień i Enter z „Cofnij”; „Dodaj” z historii od razu; Enter w celu, pozycji planowanej i pożyczce', async () => {
    const l = await open()
    const { app, page, dataDir, errors } = l
    try {
      await page.keyboard.press('Control+5')
      await expect(page.getByTestId('page-cargo')).toBeVisible()
      const fees = async () => (await records(dataDir, 'containers')).map((c) => [c.name, c.amount, c.dueMonth, c.dueDay, c.from])
      await page.getByTestId('cargo-add').click()
      await expect(page.getByTestId('container-name')).toBeFocused()
      // Nothing typed yet: Enter goes to what is missing, saves nothing.
      await page.keyboard.type('Siłownia')
      await page.keyboard.press('Enter')
      await expect(page.getByTestId('container-amount')).toBeFocused()
      await page.keyboard.type('139')
      await page.keyboard.press('Tab')
      await expect(page.getByTestId('container-day')).toBeFocused()
      await page.keyboard.type('10')
      await expect(page.getByTestId('cargo-new-first')).toHaveText('co miesiąc, pierwsza 10.12.2026')
      await page.keyboard.press('Enter')
      await expect(page.getByTestId('cargo-new')).toHaveCount(0)
      await expect.poll(fees).toEqual([['Siłownia', zl(139), '2026-12', 10, null]])
      await toast(l, 'Dodano stałą opłatę: Siłownia 139,00 zł.').getByTestId('toast-action').click()
      await expect.poll(fees).toEqual([])

      // The name has the focus in the same click: what is typed at once goes there.
      expect(await page.evaluate(`document.querySelector('[data-testid="cargo-add"]').click(), document.activeElement.dataset.testid`)).toBe('container-name')
      // A wrong day saves nothing: said, the field keeps the focus. A day gone by – from the next month.
      await page.keyboard.type('Basen')
      await page.keyboard.press('Tab')
      await page.keyboard.type('4000')
      await page.keyboard.press('Tab')
      await page.keyboard.type('45')
      await page.keyboard.press('Enter')
      await expect(page.getByTestId('cargo-new')).toBeVisible()
      await expect(page.getByTestId('container-day')).toBeFocused()
      expect(await fees()).toEqual([])
      await page.getByTestId('container-day').fill('2')
      await expect(page.getByTestId('cargo-new-first')).toHaveText('co miesiąc, pierwsza 02.01.2027')
      // Over the limit: said above the button, no second question.
      await expect(page.getByTestId('cargo-over-warning')).toContainText('limit 40%')
      await page.getByTestId('cargo-new-save').click()
      await expect.poll(fees).toEqual([['Basen', zl(4000), '2027-01', 2, '2027-01']])
      await toast(l, 'Liczy się od stycznia 2027.').getByTestId('toast-action').click()
      await expect.poll(fees).toEqual([])

      // The history's proposals: the name whole beside the amount at 1280 px, the shop folded.
      const netflix = page.locator('[data-testid="cargo-proposal"][data-name="NETFLIX.COM"]')
      expect(await netflix.getByTestId('cargo-proposal-name').evaluate((e) => [e.clientWidth > 60, e.scrollWidth - e.clientWidth])).toEqual([true, 0])
      const shop = page.locator('[data-testid="cargo-proposal"][data-name="Biedronka"]')
      await expect(shop).toBeHidden()
      await page.getByTestId('cargo-proposals-less').locator('summary').click()
      await expect(shop).toBeVisible()
      // A double click adds one – the next proposal comes under the pointer.
      await netflix.getByTestId('cargo-proposal-add').dblclick()
      await expect(netflix).toHaveCount(0)
      await expect.poll(async () => (await fees()).map((f) => f[0])).toEqual(['NETFLIX.COM'])

      // Enter in the goal's form.
      await page.keyboard.press('Control+6')
      await openForm(page, 'goal')
      await page.getByTestId('starmap-new-name').fill('Narty')
      await page.getByTestId('starmap-new-target').click()
      await page.keyboard.type('1500')
      await page.keyboard.press('Enter')
      await expect.poll(async () => (await records(dataDir, 'goals')).filter((g) => g.name === 'Narty').map((g) => g.target)).toEqual([zl(1500)])
      await toast(l, 'Nowy cel „Narty”').getByTestId('toast-action').click()
      await expect.poll(async () => (await records(dataDir, 'goals')).length).toBe(1)

      // The planned item's; the loan's – with its operation.
      await page.keyboard.press('Control+7')
      await openForm(page, 'buoy')
      await page.getByTestId('buoy-name').fill('Przegląd auta')
      await page.getByTestId('buoy-amount').click()
      await page.keyboard.type('400')
      await page.keyboard.press('Enter')
      await expect(page.locator('[data-testid="buoy-day"][data-name="Przegląd auta"]')).toBeVisible()
      await openForm(page, 'loan')
      await page.getByTestId('loan-name').fill('Pożyczka dla Ani')
      await page.getByTestId('loan-amount').click()
      await page.keyboard.type('500')
      await page.keyboard.press('Enter')
      await expect(page.locator('[data-testid="loan-row"][data-name="Pożyczka dla Ani"]').getByTestId('loan-pay-quick')).toHaveText('Oddał(a) 500,00 zł dziś')
      await expect.poll(async () => (await records(dataDir, 'loans')).length).toBe(1)
      await toast(l, 'Pożyczka „Pożyczka dla Ani” zapisana').getByTestId('toast-action').click()
      await expect.poll(async () => [(await records(dataDir, 'loans')).length, (await records(dataDir, 'transactions')).filter((t) => t.kind === 'loan').length]).toEqual([0, 0])
      expect(errors).toEqual([])
    } finally {
      await app.close()
    }
  })
})
