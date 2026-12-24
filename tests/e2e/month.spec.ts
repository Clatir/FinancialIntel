import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { addDays, addMonths, dayOfMonth, monthOf, warsawNow } from '../../src/shared/calc/dates'
import { monthLabel } from '../../src/renderer/lib/format'
import { launch } from './app'
import { json, records } from './files'
import { seedFolder, zl } from './seed'

const ACC = '01KDEFACC00000000000000001'
const FOOD = '01KDEFCAT00000000000000100'
const GROCERIES = '01KDEFCAT00000000000000101'
const FUN = '01KDEFCAT00000000000000600'
const RENT = '01KDEFCAT00000000000000201'
const STREAMING = '01KDEFCAT00000000000000703'

/** Seven months of history before this one (the first is not full): the same costs every month – 2 479,99 zł. */
function history(month: string) {
  const out: Array<Record<string, unknown>> = []
  for (let i = 7; i >= 1; i--) {
    const m = addMonths(month, -i)
    const t = (day: string, v: number, categoryId: string, counterparty: string) => ({ date: `${m}-${day}`, accountId: ACC, amount: -zl(v), categoryId, counterparty })
    out.push(t('02', 1500, RENT, 'WSPOLNOTA'), t('05', 400, GROCERIES, 'Biedronka'), t('06', 100, GROCERIES, 'Biedronka'), t('12', 280, GROCERIES, 'Lidl'), t('07', 49.99, STREAMING, 'NETFLIX.COM'), t('15', 150, FUN, 'Bolt'))
  }
  return out
}

test('Kreator startu: salda, historia, pensja ze średnich, ładownia i koperty, podział środków, okręt → plan miesiąca i ładownia', async () => {
  const { date: today, month } = warsawNow()
  const dataDir = join(mkdtempSync(join(tmpdir(), 'fi-month-')), 'FinancialIntel')
  seedFolder(dataDir, { records: { transactions: history(month) } })
  const { app, page, errors } = await launch({ dataDir })
  try {
    await expect(page.getByTestId('page-bridge')).toBeVisible()
    await page.getByTestId('banner-wizard-start').click()
    await expect(page.getByTestId('page-wizard')).toBeVisible()

    // A step passed with a balance missing is marked „!”, not ticked (UX-49).
    await page.getByTestId('wizard-next').click()
    await expect(page.getByTestId('wizard-step-0')).toHaveAttribute('data-state', 'blocked')
    await expect(page.getByTestId('wizard-step-0')).toContainText('!')
    await page.getByTestId('wizard-step-0').click()
    // 1. The balance now.
    await page.getByTestId('wizard-balance').first().fill('25000')
    await page.getByTestId('wizard-balance').first().press('Enter')
    // Every account needs its balance (an empty one: 0) – otherwise its history would count from zero.
    await page.getByTestId('wizard-balance').nth(1).fill('0')
    await page.getByTestId('wizard-balance').nth(1).press('Enter')
    await page.getByTestId('wizard-next').click()
    await expect(page.getByTestId('wizard-step-0')).toHaveAttribute('data-state', 'passed')
    // 2. The history (imported before).
    await expect(page.getByTestId('wizard-history')).toContainText('42')
    await page.getByTestId('wizard-next').click()
    // 3. The salary: the average costs of 6 full months (2 479,99 zł) up to 2 500 zł (D70).
    await expect(page.getByTestId('wizard-salary')).toHaveValue('2 500,00')
    await page.getByTestId('wizard-next').click()
    // 4. The rent as a container; the envelopes from the averages without it.
    await expect(page.getByTestId('wizard-cargo')).toHaveCount(4)
    // The proposals start unchecked; one click takes them all (UX-49), the next gives them back.
    await expect(page.locator('[data-testid="wizard-cargo"] input:checked')).toHaveCount(0)
    await page.getByTestId('wizard-cargo-all').click()
    await expect(page.locator('[data-testid="wizard-cargo"] input:checked')).toHaveCount(4)
    await page.getByTestId('wizard-cargo-all').click()
    await expect(page.locator('[data-testid="wizard-cargo"] input:checked')).toHaveCount(0)
    await page.locator('[data-testid="wizard-cargo"][data-name="WSPOLNOTA"] input').check()
    await expect(page.locator('[data-testid="wizard-envelope"][data-name="Jedzenie"] input')).toHaveValue('780,00')
    await expect(page.locator('[data-testid="wizard-envelope"][data-name="Rozrywka i hobby"] input')).toHaveValue('150,00')
    await page.getByTestId('wizard-next').click()
    // 5. ICTTJ and the goals (D84 C8, N7): no ICTTJ here – an own goal added.
    await expect(page.getByTestId('wizard-ictj')).toBeVisible()
    await page.getByTestId('wizard-goal-name').fill('Rower')
    await page.getByTestId('wizard-goal-target').fill('1000')
    await page.getByTestId('wizard-goal-target').press('Enter')
    await page.getByTestId('wizard-goal-add').click()
    await expect(page.locator('[data-testid="wizard-goal"][data-name="Rower"]')).toBeVisible()
    await page.getByTestId('wizard-next').click()
    // 6. The split: the shields to 3 salaries, the hull to 6 × 2 479,99 zł, the goal, the rest free in the shields.
    await expect(page.getByTestId('wizard-split-hull')).toHaveValue('14 879,94')
    await expect(page.getByTestId('wizard-split-goal-input')).toHaveValue('1 000,00')
    await expect(page.getByTestId('wizard-split-shields')).toContainText('9 120,06')
    // The start's day (AP-25, AF-10): the first salary goes from the shields to the energy – the bridge's shields.
    await expect(page.getByTestId('wizard-effect-salary')).toContainText('2 500,00')
    await expect(page.getByTestId('wizard-effect-shields')).toHaveText('6 620,06 zł')
    // Below the orders' minimum (1 salary – 2 500 zł) with the hull 20 000 zł: the warning in the accent – 1 500 zł is no
    // minus, never red (przegląd N5 11: before – red).
    await page.getByTestId('wizard-split-hull').click()
    await page.getByTestId('wizard-split-hull').fill('20000')
    await page.getByTestId('wizard-split-hull').press('Enter')
    await expect(page.getByTestId('wizard-effect-shields')).toHaveText('1 500,00 zł')
    await expect(page.getByTestId('wizard-effect-shields')).toHaveAttribute('data-state', 'below-min')
    await expect(page.getByTestId('wizard-effect-shields')).toHaveClass(/text-warn/)
    await expect(page.getByTestId('wizard-effect-shields')).not.toHaveClass(/text-down/)
    await expect(page.getByTestId('wizard-effect-below-min')).toBeVisible()
    await page.getByTestId('wizard-split-hull').click()
    await page.getByTestId('wizard-split-hull').fill('14879,94')
    await page.getByTestId('wizard-split-hull').press('Enter')
    await expect(page.getByTestId('wizard-effect-shields')).toHaveText('6 620,06 zł')
    await expect(page.getByTestId('wizard-effect-below-min')).toHaveCount(0)
    await page.getByTestId('wizard-next').click()
    // 7. The ship – the quiet hours are fields (UX-49).
    await expect(page.getByTestId('wizard-quiet-from')).toBeVisible()
    await expect(page.getByTestId('wizard-quiet-to')).toBeVisible()
    await page.getByTestId('wizard-ship').fill('Sokół')
    await page.getByTestId('wizard-finish').click()
    await expect(page.getByTestId('page-bridge')).toBeVisible()
    await expect(page.getByTestId('banner-wizard')).toHaveCount(0)
    await expect(page.getByTestId('bridge-state')).toContainText('6 620,06')

    await expect.poll(async () => (await json(join(dataDir, 'fi.json'))).settings.budget.start).toBe(today)
    const fi = await json(join(dataDir, 'fi.json'))
    expect(fi.settings.shipName).toBe('Sokół')
    expect(fi.settings.budget.initial).toMatchObject({ hull: 1487994 })
    const goal = (await records(dataDir, 'goals')).find((g) => g.name === 'Rower')!
    expect(fi.settings.budget.initial.goals).toEqual({ [goal.id as string]: zl(1000) })
    await expect.poll(async () => (await json(join(dataDir, 'months', `${month}.json`))).salary).toBe(zl(2500))
    const plan = await json(join(dataDir, 'months', `${month}.json`))
    expect(plan.envelopes).toMatchObject({ [FOOD]: zl(780), [FUN]: zl(150) })
    const containers = await records(dataDir, 'containers')
    expect(containers).toHaveLength(1)
    expect(containers[0]!.counterparty).toBe('WSPOLNOTA')
    expect((await records(dataDir, 'balances')).find((b) => b.accountId === ACC)).toMatchObject({ kind: 'opening', date: today, amount: zl(25000) })

    // Plan miesiąca: the salary and an envelope changed; the split follows.
    await page.getByTestId('nav-month').click()
    await expect(page.getByTestId('month-salary')).toHaveValue('2 500,00')
    // The average costs stay in sight with the salary equal to the proposal (AP-24, PM sp. 5).
    await expect(page.getByTestId('month-salary-average')).toContainText('Średnie koszty z 6 mies.: 2 479,99 zł')
    await expect(page.getByTestId('month-salary-propose')).toHaveCount(0)
    await expect(page.getByTestId('split-cargo')).toContainText('1 500,00')
    const fun = page.locator('[data-testid="month-envelope"][data-name="Rozrywka i hobby"] input')
    await fun.fill('200')
    await fun.press('Enter')
    await expect.poll(async () => (await json(join(dataDir, 'months', `${month}.json`))).envelopes[FUN]).toBe(zl(200))
    // 2 500 − 1 500 (rent) − 780 − 200 − 50 = −30: the plan is over the salary.
    await expect(page.getByTestId('month-unallocated')).toContainText('30,00')
    await expect(page.getByTestId('month-unallocated')).toContainText('przekracza')
    await expect(page.getByTestId('month-debrief')).toContainText('Pierwsze podsumowanie miesiąca')

    // Ładownia: a yearly fee with its tank; over the load line it says so above the button, one click adds it (D167).
    await page.getByTestId('nav-cargo').click()
    await expect(page.locator('[data-testid="cargo-row"][data-name="WSPOLNOTA"]')).toBeVisible()
    await page.getByTestId('cargo-add').click()
    await page.getByTestId('container-name').fill('OC auta')
    await page.getByTestId('container-amount').fill('1240')
    await page.getByTestId('container-amount').press('Tab')
    await page.getByTestId('cargo-new-more').locator('summary').click()
    await page.getByTestId('container-cycle').selectOption('12')
    // Another cycle than a month: the whole date.
    await expect(page.getByTestId('container-due')).toBeVisible()
    await expect(page.getByTestId('cargo-sim')).toContainText('Zasięg po dodaniu')
    // Rent 1 500 + 103,33 a month = 64,1% of 2 500 zł: over the 40% line.
    await expect(page.getByTestId('cargo-over-warning')).toBeVisible()
    await page.getByTestId('cargo-new-save').click()
    await expect(page.locator('[data-testid="cargo-row"][data-name="OC auta"]')).toBeVisible()
    await expect(page.locator('[data-testid="cargo-tank"][data-name="OC auta"]')).toBeVisible()
    await expect.poll(async () => (await records(dataDir, 'containers')).length).toBe(2)

    // The editor (B1): a month saved on leaving the field – a half-typed one never, back to the saved one; „inny…”
    // cycle typed whole; the name never empty.
    // The new container is open in the editor already.
    await expect(page.getByTestId('cargo-editor')).toContainText('OC auta')
    const oc = async () => (await records(dataDir, 'containers')).find((c) => c.name === 'OC auta')!
    const until = page.getByTestId('container-until')
    await until.fill('2027-06')
    await until.press('Enter')
    await expect.poll(async () => (await oc()).until).toBe('2027-06')
    await until.fill('2027-')
    await expect.poll(async () => (await oc()).until).toBe('2027-06')
    await until.press('Enter')
    await expect(page.getByRole('status').filter({ hasText: 'Nieprawidłowy miesiąc' })).toBeVisible()
    await expect(until).toHaveValue('czerwiec 2027')
    // Escape throws the typed month away – the editor stays open.
    await until.fill('2030-01')
    await until.press('Escape')
    await expect(until).toHaveValue('czerwiec 2027')
    await expect(page.getByTestId('cargo-editor')).toBeVisible()
    expect((await oc()).until).toBe('2027-06')
    await page.getByTestId('container-cycle').selectOption('0')
    expect((await oc()).cycleMonths).toBe(12)
    const cycle = page.getByTestId('container-cycle-months')
    await cycle.fill('1')
    await expect(page.getByTestId('container-cycle')).toHaveValue('0')
    await cycle.fill('18')
    await cycle.press('Enter')
    await expect.poll(async () => (await oc()).cycleMonths).toBe(18)
    const name = page.getByTestId('container-name')
    await name.fill('')
    await name.press('Enter')
    await expect(page.getByRole('status').filter({ hasText: 'Stała opłata musi mieć nazwę' })).toBeVisible()
    await expect(name).toHaveValue('OC auta')
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('Plan miesiąca (1.4.2): zmiana minionego miesiąca nie zmienia bieżącego (B11), podział łupów taki, jak go zrobił silnik (B10)', async () => {
  const { month } = warsawNow()
  const m1 = addMonths(month, -1)
  const m2 = addMonths(month, -2)
  const dataDir = join(mkdtempSync(join(tmpdir(), 'fi-month-')), 'FinancialIntel')
  seedFolder(dataDir, {
    settings: (s) => ({ ...s, budget: { ...s.budget, start: `${m2}-01` } }),
    records: {
      balances: [{ date: `${m2}-01`, accountId: ACC, kind: 'opening', amount: zl(20000) }],
      // The loot of m2 (4 000 zł – nothing spent) decided when it was 1 900 zł: 900 for the next month, 1 000 to the shields.
      months: [{ month: m2, salary: zl(4000), envelopes: { [FUN]: zl(300) }, loot: { decidedAt: `${m1}-02T10:00:00.000Z`, shields: zl(1000), nextMonth: zl(900), goals: {} } }]
    }
  })
  const { app, page, errors } = await launch({ dataDir })
  try {
    await expect(page.getByTestId('page-bridge')).toBeVisible()
    await page.keyboard.press('Control+4')
    await page.getByTestId('header-month-prev').click()
    await page.getByTestId('header-month-prev').click()
    await expect(page.getByTestId('header-month-label')).toHaveText(new RegExp(`^${monthLabel(m2)}$`, 'i'))
    await expect(page.getByTestId('loot-decided')).toContainText('bufor 3 100,00 zł, następny miesiąc 900,00 zł')
    await expect(page.getByTestId('loot-changed')).toContainText('było 1 900,00 zł, jest 4 000,00 zł')

    // Last month's salary changed: this month keeps the plan it lived on (its own copy now).
    await page.getByTestId('header-month-next').click()
    await expect(page.getByTestId('header-month-label')).toHaveText(new RegExp(`^${monthLabel(m1)}$`, 'i'))
    // No plan of its own yet: said at the top, with the month it comes from (UX-48); the strip is only for this month.
    await expect(page.getByTestId('month-inherited')).toContainText('Ten miesiąc korzysta z planu')
    await expect(page.getByTestId('month-inherited')).toHaveAttribute('data-from', m2)
    await expect(page.getByTestId('month-start-strip')).toHaveCount(0)
    const salary = page.getByTestId('month-salary')
    // Focused first: the field puts its draft in on focus (a fill racing it would type after it). Escape throws the
    // typed amount away.
    await salary.click()
    await salary.fill('9999')
    await salary.press('Escape')
    await expect(salary).toHaveValue('4 000,00')
    await salary.click()
    await salary.fill('3000')
    await salary.press('Enter')
    const plans = async () => Object.fromEntries((await records(dataDir, 'months')).map((p) => [p.month, [p.salary, (p.envelopes as Record<string, number>)[FUN] ?? null]]))
    await expect.poll(plans).toEqual({ [m2]: [zl(4000), zl(300)], [m1]: [zl(3000), zl(300)], [month]: [zl(4000), zl(300)] })
    await page.getByTestId('header-month-next').click()
    await expect(page.getByTestId('header-month-label')).toHaveText(new RegExp(`^${monthLabel(month)}$`, 'i'))
    await expect(salary).toHaveValue('4 000,00')
    // „Na początek miesiąca” up to the 7th – in the order of the salary day (UX-48); later days it is gone.
    if (dayOfMonth(warsawNow().date) <= 7) {
      await expect(page.locator('[data-testid="month-start-step"]')).toHaveCount(4)
      expect(await page.locator('[data-testid="month-start-step"]').evaluateAll((els) => els.map((e) => e.getAttribute('data-step')))).toEqual(['debrief', 'loot', 'plan', 'dock'])
    } else {
      await expect(page.getByTestId('month-start-strip')).toHaveCount(0)
    }
    // This month's page beside last month's debriefing (AP-24, PM sp. 4): said which month it is.
    await expect(page.getByTestId('month-debrief')).toContainText(`Podsumowanie miesiąca – ${monthLabel(m1)} (ostatni zamknięty miesiąc)`)
    await expect(page.getByTestId('month-debrief-other')).toContainText('trwa')
    // The reports' debriefing says the loot changed after its decision too (AP-24, RY sp. 3).
    await page.keyboard.press('Control+0')
    await page.getByRole('radio', { name: 'Podsumowanie miesiąca' }).click()
    await page.getByTestId('reports-debrief-month').selectOption(m2)
    await expect(page.getByTestId('reports-debrief')).toContainText('Nadwyżka miesiąca zmieniła się po decyzji (było 1 900,00 zł, jest 4 000,00 zł')
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('Plan miesiąca = silnik (AP-11): odkładki kolejnych miesięcy z wyrównaniem, przy pensji 0 pobrane 0 i wymagana obok', async () => {
  const { month } = warsawNow()
  const [next, after] = [addMonths(month, 1), addMonths(month, 2)]
  const dataDir = join(mkdtempSync(join(tmpdir(), 'fi-month-')), 'FinancialIntel')
  seedFolder(dataDir, {
    settings: (s) => ({ ...s, budget: { ...s.budget, start: `${month}-01`, initial: { shields: 0, hull: 0, goals: {} } } }),
    records: {
      balances: [{ date: `${month}-01`, accountId: ACC, kind: 'opening', amount: zl(60000) }],
      // No salary next month (C20), then 4 000 zł again.
      months: [
        { month, salary: zl(4000), envelopes: {} },
        { month: next, salary: 0, envelopes: {} },
        { month: after, salary: zl(4000), envelopes: {} }
      ],
      // 1 200 zł a year due in 3 months, its tank empty at the start: 100 zł a month + 800 zł behind over 4 months.
      containers: [{ name: 'OC', amount: zl(1200), cycleMonths: 12, dueMonth: addMonths(month, 3), dueDay: 15 }]
    }
  })
  const { app, page, errors } = await launch({ dataDir })
  try {
    await expect(page.getByTestId('page-bridge')).toBeVisible()
    await page.keyboard.press('Control+4')
    const tanks = page.getByTestId('split-tanks').locator('.num')
    await expect(tanks).toHaveText('300,00 zł')
    await expect(page.getByTestId('split-tanks-short')).toHaveCount(0)
    // Next month without a salary: nothing taken, the installment wanted beside it (the plan said 100,00 zł before).
    await page.getByTestId('header-month-next').click()
    await expect(tanks).toHaveText('0,00 zł')
    await expect(page.getByTestId('split-tanks-short')).toHaveAttribute('data-state', 'no-salary')
    await expect(page.getByTestId('split-tanks-short')).toContainText('Brak pensji: odkładki nie są pobierane – odkładki będą za planem o 300,00 zł.')
    await page.getByTestId('split-tanks').getByRole('button').click()
    await expect(page.getByTestId('split-tank')).toContainText('wymagana 300,00 zł')
    // The month after catches up: 100 + 700 zł behind over its 2 months left – as the engine will take it.
    await page.getByTestId('header-month-next').click()
    await expect(tanks).toHaveText('450,00 zł')
    await expect(page.getByTestId('split-tanks-short')).toHaveCount(0)
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('Kreator startu (AP-5): opłata zapłacona wczoraj nie odkłada się drugi raz – kroki 4 i 6, Mostek bez asteroidy, Ładownia „zapłacona”', async () => {
  const { date: today, month } = warsawNow()
  const yesterday = addDays(today, -1)
  test.skip(monthOf(yesterday) !== month, 'pierwszy dzień miesiąca – w tym miesiącu nie ma dnia przed startem')
  const PZU = '01KSEEDN2C0000000000000001'
  const dataDir = join(mkdtempSync(join(tmpdir(), 'fi-month-')), 'FinancialIntel')
  // The OC of PZU, 1 240 zł a year due today, paid yesterday (KR.16) – the budget starts today.
  seedFolder(dataDir, {
    records: {
      containers: [{ id: PZU, name: 'PZU SA', amount: zl(1240), cycleMonths: 12, dueMonth: month, dueDay: dayOfMonth(today), counterparty: 'PZU SA' }],
      transactions: [{ date: yesterday, accountId: ACC, amount: -zl(1240), counterparty: 'PZU SA', containerId: PZU }]
    }
  })
  const { app, page, errors } = await launch({ dataDir })
  try {
    await expect(page.getByTestId('page-bridge')).toBeVisible()
    await page.getByTestId('banner-wizard-start').click()
    await page.getByTestId('wizard-balance').first().fill('25000')
    await page.getByTestId('wizard-balance').first().press('Enter')
    await page.getByTestId('wizard-balance').nth(1).fill('0')
    await page.getByTestId('wizard-balance').nth(1).press('Enter')
    await page.getByTestId('wizard-next').click()
    await page.getByTestId('wizard-next').click()
    const salary = page.getByTestId('wizard-salary')
    await salary.click()
    await salary.fill('4000')
    await salary.press('Enter')
    await page.getByTestId('wizard-next').click()
    // Step 4: this month's tanks – nothing for the OC paid yesterday (it was 1 240,00 zł, „zbiorniki nadrabiają”).
    await expect(page.getByText('Odkładki w tym miesiącu:')).toContainText('0,00 zł – opłaty zapłacone przed startem nie odkładają się drugi raz; potem ok. 103,33 zł miesięcznie.')
    await page.getByTestId('wizard-next').click()
    await page.getByTestId('wizard-next').click()
    // Step 6: its tank has nothing to fill „do planu” (it offered 1 136,63 zł).
    await expect(page.locator('[data-testid="wizard-split-tank"][data-name="PZU SA"]')).toBeVisible()
    await expect(page.getByTestId('wizard-split-tank-plan')).toHaveCount(0)
    await page.getByTestId('wizard-next').click()
    await page.getByTestId('wizard-finish').click()
    await expect(page.getByTestId('banner-wizard')).toHaveCount(0)
    // The first month's energy is the salary whole, no asteroid „dziś”; Ładownia – paid, the tank for the next due.
    await expect(page.getByTestId('state-energy')).toContainText(/4\s000,00 zł/)
    await expect(page.locator('[data-testid="briefing-item"]').first()).toBeVisible()
    await expect(page.locator('[data-testid="briefing-item"][data-kind="asteroid"]')).toHaveCount(0)
    await page.getByTestId('nav-cargo').click()
    await expect(page.locator('[data-testid="cargo-tank"][data-name="PZU SA"]').getByTestId('cargo-tank-paid')).toBeVisible()
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
