import { mkdtempSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test, type ElectronApplication } from '@playwright/test'
import { addDays, addMonths, warsawNow } from '../../src/shared/calc/dates'
import { intelTab, launch, openIntel } from './app'
import { seedFolder, zl } from './seed'

const MBANK = '01KDEFACC00000000000000001'
const FOOD = '01KDEFCAT00000000000000100'
const AUTO = '01KDEFCAT00000000000000300'

/** The next save dialog answers with this path. */
const saveTo = (app: ElectronApplication, path: string) =>
  app.evaluate(({ dialog }, p) => {
    dialog.showSaveDialog = async () => ({ canceled: false, filePath: p })
  }, path)

test('Wywiad i Raporty: krzywa majątku, Killzones, FVG, zasięg, dziennik; raport wachty, debriefing do PDF, eksport CSV i Excel', async () => {
  const { date: today, month } = warsawNow()
  const start = `${addMonths(month, -3)}-01`
  const last = addMonths(month, -1)
  const out = mkdtempSync(join(tmpdir(), 'fi-intel-out-'))
  const dataDir = join(mkdtempSync(join(tmpdir(), 'fi-intel-')), 'FinancialIntel')
  // Spending every few days over three months, on Friday evenings with a time; a planned envelope over last month.
  const transactions = []
  for (let d = start; d < today; d = addDays(d, 3)) transactions.push({ date: d, accountId: MBANK, amount: -zl(60), categoryId: FOOD, time: '19:10', counterparty: 'Sklep' })
  transactions.push({ date: `${last}-10`, accountId: MBANK, amount: -zl(700), categoryId: AUTO, counterparty: 'Serwis', impulse: 'impulse' })
  transactions.push({ date: `${last}-15`, accountId: MBANK, amount: zl(2500), kind: 'income', counterparty: 'Wpływ' })
  seedFolder(dataDir, {
    settings: (s) => ({ ...s, budget: { ...s.budget, start }, layers: { ...s.layers, assumedCosts: zl(2500) } }),
    records: {
      balances: [{ date: start, accountId: MBANK, kind: 'opening', amount: zl(20000) }],
      months: [{ month: addMonths(month, -3), salary: zl(3000), envelopes: { [FOOD]: zl(1200), [AUTO]: zl(400) } }],
      containers: [{ name: 'Czynsz', amount: zl(900), dueMonth: start.slice(0, 7), dueDay: 10 }],
      transactions
    }
  })
  const { app, page, errors } = await launch({ dataDir })
  try {
    await expect(page.getByTestId('page-bridge')).toBeVisible()
    await openIntel(page, 'structure')
    await expect.poll(async () => Number(await page.getByTestId('intel-wealth-chart').getAttribute('data-points'))).toBeGreaterThan(10)
    // D119: the legend names the lines (the second one muted, not dashed); no list of events, no „Struktura” and „Szczyt”.
    await expect(page.getByTestId('intel-wealth-legend')).toContainText('Rezerwy netto')
    await expect(page.getByTestId('intel-wealth-legend')).toContainText('spadek od szczytu')
    await expect(page.getByTestId('intel-marks')).toHaveCount(0)
    await expect(page.getByTestId('intel-trend')).toHaveCount(0)
    await expect(page.getByTestId('intel-wealth-change')).toContainText('zł')
    await expect(page.getByTestId('intel-wealth-drop-max')).toBeVisible()
    // The SVG chart: the first month's label stands whole inside the chart, the axis' words are 12 px, the hover says a week.
    const chartBox = (await page.getByTestId('intel-wealth-chart').boundingBox())!
    const firstMonth = (await page.getByTestId('intel-wealth-month').first().boundingBox())!
    expect(firstMonth.x).toBeGreaterThanOrEqual(chartBox.x - 0.5)
    expect(await page.getByTestId('intel-wealth-chart').locator('svg text').first().evaluate((el) => el.ownerDocument.defaultView!.getComputedStyle(el).fontSize)).toBe('12px')
    await page.mouse.move(chartBox.x + chartBox.width * 0.4, chartBox.y + chartBox.height * 0.4)
    await expect(page.getByTestId('intel-wealth-bubble')).toContainText('tydzień do')
    await expect(page.getByTestId('intel-wealth-cursor')).toHaveCount(1)
    await page.mouse.move(5, 5)
    await expect(page.getByTestId('intel-wealth-bubble')).toHaveCount(0)
    await intelTab(page, 'spending')
    await expect(page.getByTestId('killzone-cell').first()).toBeVisible()
    await expect(page.getByTestId('intel-killzones-legend')).toBeVisible()
    // W2 (D119): the cells on the ramp of 5 greens – every purchase is at 19, the dearest cells take the darkest step; the words
    // under the map name it; an empty cell is the colour of a selected row, with no outline.
    await expect(page.getByTestId('intel-killzones-top')).toHaveText(/^najwięcej: \S+ 19–20$/)
    const cell = page.getByTestId('killzone-cell').first()
    await expect(cell).toHaveAttribute('data-hour', '19')
    await expect(page.locator('[data-testid="killzone-cell"][fill="#1F6B4A"]').first()).toBeVisible()
    await expect(cell).toHaveAttribute('rx', '4')
    const emptyCell = page.locator('[data-testid="intel-killzones"] rect:not([data-testid])').first()
    await expect(emptyCell).toHaveAttribute('fill', '#F1EEE6')
    await expect(emptyCell).not.toHaveAttribute('stroke', /.+/)
    await expect(page.getByTestId('intel-order-block')).toContainText('Stałe koszty')
    await page.getByTestId('intel-fvg-month').selectOption(last)
    await expect(page.locator('[data-testid="intel-fvg-row"]', { hasText: 'Auto' })).toContainText('−300,00 zł')
    await intelTab(page, 'forecasts')
    await expect(page.getByTestId('intel-range-text')).toContainText('Bez żadnej wypłaty starczy na')
    // W2: the bars 8 px, the month with nothing left says „0,00 zł” in the minus colour.
    const rows = page.getByTestId('intel-range-row')
    await expect(rows.last().getByTestId('intel-range-amount')).toHaveText('0,00 zł')
    await expect(rows.last().getByTestId('intel-range-amount')).toHaveClass(/text-down/)
    expect((await rows.first().getByTestId('intel-range-bar').locator('..').boundingBox())!.height).toBe(8)
    await intelTab(page, 'log')
    await expect(page.getByTestId('intel-log-row').first()).toBeVisible()

    // D106 pt 6: the 3 / 6 / 12 months switch only on the tabs that read it – with what it reads said beside it.
    await expect(page.getByTestId('intel-log-row')).toHaveCount(6)
    await expect(page.getByTestId('intel-period-note')).toContainText('dziennika')
    await page.getByRole('radio', { name: '3 mies.' }).click()
    await expect(page.getByTestId('intel-log-row')).toHaveCount(3)
    for (const tab of ['structure', 'forecasts'] as const) {
      await intelTab(page, tab)
      await expect(page.getByTestId('intel-period')).toHaveCount(0)
    }
    // UX-74: a killzone cell lists its purchases, each opening its operation.
    await intelTab(page, 'spending')
    await expect(page.getByTestId('intel-period')).toBeVisible()
    await page.getByTestId('killzone-cell').first().click()
    await expect(page.getByTestId('intel-killzone-ops')).toBeVisible()
    await expect(page.getByTestId('intel-killzone-op').first()).toContainText('Sklep')
    // The last tab is remembered: away and back, Wywiad opens on it.
    await intelTab(page, 'log')
    await page.keyboard.press('Control+1')
    await expect(page.getByTestId('page-bridge')).toBeVisible()
    await page.keyboard.press('Control+9')
    await expect(page.getByTestId('intel-tabpanel')).toHaveAttribute('data-tab', 'log')

    await page.keyboard.press('Control+0')
    await expect(page.getByTestId('page-reports')).toBeVisible()
    await expect(page.getByTestId('reports-watch-costs')).not.toBeEmpty()
    // The days of the watch report in złoty as everywhere (1.6.6, N33).
    await expect(page.getByTestId('reports-watch-day').first()).toContainText('zł')
    await page.getByRole('radio', { name: 'Podsumowanie miesiąca' }).click()
    await page.getByTestId('reports-debrief-month').selectOption(last)
    await expect(page.getByTestId('reports-debrief')).toContainText('Plan a wykonanie')
    // The gap on the plus with its sign, as in Plan miesiąca and Wywiad (1.6.6, N33).
    await expect(page.locator('[data-testid="report-section"]', { hasText: 'Plan a wykonanie' })).toContainText(/\+\d/)
    // The first file: the dialog; the next ones go to its folder by themselves under their own names (O4).
    const pdf = join(out, 'podsumowanie.pdf')
    await saveTo(app, pdf)
    await page.getByTestId('reports-debrief-pdf').click()
    await expect.poll(async () => (await readFile(pdf).catch(() => Buffer.alloc(0))).subarray(0, 4).toString()).toBe('%PDF')

    await page.getByRole('radio', { name: 'Eksport' }).click()
    const file = (what: string, ext: string, from: string, to: string) => join(out, `financial-intel_${what}_${from}_${to}.${ext}`)
    const iso = async (id: string) => (await page.getByTestId(id).inputValue()).split('.').reverse().join('-')
    const csv = file('operacje', 'csv', await iso('export-from'), await iso('export-to'))
    await page.getByTestId('export-operations-csv').click()
    await expect.poll(async () => (await readFile(csv, 'utf8').catch(() => '')).split('\r\n')[0]).toBe('﻿Data;Godzina;Konto;Rodzaj;Kwota (zł);Kategoria;Kontrahent;Tytuł;Finansuje;Dziennik;Notatka;Tagi;Kwota w walucie;Waluta')
    const xlsx = file('budzet', 'xlsx', await iso('export-from'), await iso('export-to'))
    await page.getByTestId('export-xlsx').click()
    await expect.poll(async () => (await readFile(xlsx).catch(() => Buffer.alloc(0))).subarray(0, 2).toString()).toBe('PK')

    // AP-29: the period kept – another tab and back – and the receipt's lines with their amounts.
    const from = `${addMonths(month, -2)}-01`
    const plFrom = `${from.slice(8, 10)}.${from.slice(5, 7)}.${from.slice(0, 4)}`
    await page.getByTestId('export-from').fill(plFrom)
    await page.getByTestId('export-from').press('Enter')
    await expect(page.getByTestId('export-from')).toHaveValue(plFrom)
    await page.getByRole('radio', { name: 'Podsumowanie miesiąca' }).click()
    await page.getByRole('radio', { name: 'Eksport' }).click()
    await expect(page.getByTestId('export-from')).toHaveValue(plFrom)
    const parts = file('czesci', 'csv', from, await iso('export-to'))
    await page.getByTestId('export-parts-csv').click()
    await expect.poll(async () => (await readFile(parts, 'utf8').catch(() => '')).split('\r\n')[0]).toBe('﻿Nr operacji;Data;Konto;Rodzaj;Kontrahent;Tytuł;Część;Kwota części (zł);Kategoria;Finansuje;Opis;Tagi')
    // Only the operations of the period: none before its first day.
    const days = (await readFile(parts, 'utf8')).trim().split('\r\n').slice(1).map((l) => l.split(';')[1]!)
    expect(days.length).toBeGreaterThan(0)
    expect(days.every((d) => d >= from)).toBe(true)
    // A month before the first operation: no operations, but its month – the Excel (operacje + miesiące) is written.
    const empty = addMonths(month, -5)
    await page.getByTestId('export-from').click()
    await page.getByTestId('export-from').fill(`${empty}-01`)
    await page.getByTestId('export-from').press('Tab')
    await page.getByTestId('export-to').click()
    await page.getByTestId('export-to').fill(`${empty}-10`)
    await page.getByTestId('export-to').press('Tab')
    await page.getByTestId('export-operations-csv').click()
    await expect(page.getByRole('status').filter({ hasText: 'Brak operacji w okresie.' })).toBeVisible()
    const months = file('budzet', 'xlsx', await iso('export-from'), await iso('export-to'))
    await page.getByTestId('export-xlsx').click()
    await expect.poll(async () => (await readFile(months).catch(() => Buffer.alloc(0))).subarray(0, 2).toString()).toBe('PK')
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
