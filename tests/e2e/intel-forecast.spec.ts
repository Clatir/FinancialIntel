/**
 * R2 (1.17.0), AP-44: the forecast for years in Wywiad – three scenarios, the table of the years, the assumptions edited
 * and kept in fi.json („domyślne” with „Cofnij”), the years shown, the note „prognoza – nie gwarancja”, Ctrl+$.
 */
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { addMonths, monthRange, warsawNow } from '../../src/shared/calc/dates'
import { launch, openIntel } from './app'
import { json } from './files'
import { seedFolder, zl } from './seed'

const MBANK = '01KDEFACC00000000000000001'
const FOOD = '01KDEFCAT00000000000000100'
/** „27 500,00” / „−1 200,00” → grosze. */
const grosze = (text: string | null) => Math.round(Number((text ?? '').replace(/\s/g, '').replace('−', '-').replace(',', '.')) * 100)

test('AP-44: prognoza wieloletnia – scenariusze, założenia zapisane w fi.json, lata, podpis, ukryte kwoty', async () => {
  const { month } = warsawNow()
  const first = addMonths(month, -3)
  const ended = monthRange(first, addMonths(month, -1))
  const dataDir = join(mkdtempSync(join(tmpdir(), 'fi-forecast-')), 'FinancialIntel')
  // 5 000 zł in from work and 3 000 zł of costs each month: the median and the average the forecast starts from.
  seedFolder(dataDir, {
    settings: (s) => ({ ...s, budget: { ...s.budget, start: `${first}-01`, initial: { shields: 0, hull: zl(10000), goals: {} } } }),
    records: {
      balances: [{ date: `${first}-01`, accountId: MBANK, kind: 'opening', amount: zl(30000) }],
      months: [{ month: first, salary: zl(4000), envelopes: {} }],
      transactions: ended.flatMap((m) => [
        { date: `${m}-10`, accountId: MBANK, kind: 'income', amount: zl(5000), counterparty: 'Pracodawca', categoryId: null },
        { date: `${m}-15`, accountId: MBANK, kind: 'expense', amount: -zl(3000), counterparty: 'Sklep', categoryId: FOOD }
      ])
    }
  })
  const { app, page, errors } = await launch({ dataDir })
  try {
    await expect(page.getByTestId('page-bridge')).toBeVisible()
    await openIntel(page, 'forecasts')
    const panel = page.getByTestId('intel-forecast')
    await expect(panel).toBeVisible()
    const rows = panel.getByTestId('intel-forecast-year')
    // 5 years by default; the first ends with the course's 12th month.
    await expect(rows).toHaveCount(5)
    await expect(rows.first()).toHaveAttribute('data-month', addMonths(month, 12))
    await expect(rows.first().locator('td').first()).toContainText('za 1 rok')
    await expect(panel.getByTestId('intel-forecast-chart')).toHaveAttribute('data-years', '5')
    await expect(panel.getByTestId('intel-forecast-line')).toHaveCount(3)
    const note = panel.getByTestId('intel-forecast-note')
    await expect(note).toContainText('Prognoza – nie gwarancja. Założenia: ostrożny – wpływy z pracy 0,0%/rok, koszty +5,0%/rok, wpływy z XTB bez wpływów z XTB')
    await expect(note).toContainText('nie czyta wyników tradingu')
    await expect(note).toContainText('bez IKE, IKZE, PPK i inwestycji')
    await expect(panel.getByTestId('intel-forecast-short')).toContainText('nie')

    // The base scenario: the wages +10 % a year, the costs flat – year 2 adds 12 × (5 500 − 3 000), year 3 12 × (6 050 − 3 000).
    await panel.getByTestId('intel-forecast-wages-base').fill('10')
    await panel.getByTestId('intel-forecast-inflation-base').click()
    await panel.getByTestId('intel-forecast-inflation-base').fill('0')
    await panel.getByTestId('intel-forecast-inflation-base').press('Tab')
    await expect.poll(async () => (await json(join(dataDir, 'fi.json'))).settings.intel.forecast?.base).toEqual({ wages: 10, inflation: 0, deliveries: 0, oneOff: 0 })
    const base = (year: number) => panel.locator(`[data-testid="intel-forecast-year"][data-year="${year}"] [data-testid="intel-forecast-net"][data-scenario="base"]`)
    await expect(base(2)).not.toHaveText('')
    await expect.poll(async () => grosze(await base(2).textContent()) - grosze(await base(1).textContent())).toBe(zl(30000))
    expect(grosze(await base(3).textContent()) - grosze(await base(2).textContent())).toBe(zl(36600))
    await expect(note).toContainText('bazowy – wpływy z pracy +10,0%/rok, koszty 0,0%/rok')

    // The deliveries of ICTTJ – only the captain's assumption: 12 000 zł a year in the optimistic one.
    const deliveries = panel.getByTestId('intel-forecast-deliveries-optimistic')
    await deliveries.click()
    await deliveries.fill('12000')
    await deliveries.press('Tab')
    await expect.poll(async () => (await json(join(dataDir, 'fi.json'))).settings.intel.forecast?.optimistic?.deliveries).toBe(zl(12000))
    await expect(note).toContainText('wpływy z XTB 12 000,00 zł/rok')
    // Over the file's bound (R2 review – AP-15): refused at the field with a message, nothing saved.
    await deliveries.click()
    await deliveries.fill('200000000')
    await deliveries.press('Tab')
    await expect(page.getByText('Najwyżej 100 000 000,00 zł rocznie – zostaje poprzednia.')).toBeVisible()
    await expect(deliveries).toHaveValue(/^12\s000,00$/)
    expect((await json(join(dataDir, 'fi.json'))).settings.intel.forecast?.optimistic?.deliveries).toBe(zl(12000))

    // 10 years – kept on this computer.
    await panel.getByRole('radio', { name: '10 lat' }).click()
    await expect(rows).toHaveCount(10)
    await expect(panel.getByTestId('intel-forecast-chart')).toHaveAttribute('data-years', '10')
    await panel.screenshot({ path: join('test-results', 'screens', 'forecast.png') })
    await note.scrollIntoViewIfNeeded()
    await panel.getByTestId('intel-forecast-assumptions').screenshot({ path: join('test-results', 'screens', 'forecast-assumptions.png') })
    await note.screenshot({ path: join('test-results', 'screens', 'forecast-note.png') })

    // „domyślne” with „Cofnij”.
    await panel.getByTestId('intel-forecast-reset-base').click()
    await expect.poll(async () => (await json(join(dataDir, 'fi.json'))).settings.intel.forecast?.base ?? null).toBeNull()
    await expect(panel.getByTestId('intel-forecast-wages-base')).toHaveValue('4')
    await page.getByRole('button', { name: 'Cofnij', exact: true }).click()
    await expect.poll(async () => (await json(join(dataDir, 'fi.json'))).settings.intel.forecast?.base).toEqual({ wages: 10, inflation: 0, deliveries: 0, oneOff: 0 })
    await expect(panel.getByTestId('intel-forecast-wages-base')).toHaveValue('10')

    // Ctrl+$: the amounts hidden – the table, the facts, the fields and the chart's axis.
    await page.keyboard.press('Control+Shift+Digit4')
    await expect(base(1)).toHaveText('•••')
    await expect(panel.getByTestId('intel-forecast-now')).toHaveText('••• zł')
    await expect(deliveries).toHaveValue('•••')
    await expect(panel.getByTestId('intel-forecast-chart').locator('text').first()).toHaveText('•••')
    await page.keyboard.press('Control+Shift+Digit4')
    await expect(base(1)).not.toHaveText('•••')
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('R2 przegląd: scenariusz nieczytelny zostaje w pliku i jest nazwany; „domyślne” i „Cofnij” zachowują pola nowszej wersji', async () => {
  const { month } = warsawNow()
  const first = addMonths(month, -3)
  const ended = monthRange(first, addMonths(month, -1))
  const dataDir = join(mkdtempSync(join(tmpdir(), 'fi-forecast-raw-')), 'FinancialIntel')
  const cautious = { wages: 500, inflation: 2, deliveries: 0, oneOff: 0 }
  const base = { wages: 8, inflation: 1, deliveries: 0, oneOff: 0, later: 'x' }
  seedFolder(dataDir, {
    settings: (s) => ({ ...s, budget: { ...s.budget, start: `${first}-01`, initial: { shields: 0, hull: zl(10000), goals: {} } }, intel: { ...s.intel, forecast: { cautious, base } } }),
    records: {
      balances: [{ date: `${first}-01`, accountId: MBANK, kind: 'opening', amount: zl(30000) }],
      months: [{ month: first, salary: zl(4000), envelopes: {} }],
      transactions: ended.map((m) => ({ date: `${m}-15`, accountId: MBANK, kind: 'expense', amount: -zl(3000), counterparty: 'Sklep', categoryId: FOOD }))
    }
  })
  const { app, page, errors } = await launch({ dataDir })
  const saved = async () => (await json(join(dataDir, 'fi.json'))).settings.intel.forecast
  try {
    await expect(page.getByTestId('page-bridge')).toBeVisible()
    await openIntel(page, 'forecasts')
    const panel = page.getByTestId('intel-forecast')
    // 500 % – unreadable: named, counted by its defaults, never dropped.
    await expect(panel.getByTestId('intel-forecast-unreadable')).toContainText('Scenariusz ostrożny: zapis w folderze danych nieczytelny')
    await expect(panel.getByTestId('intel-forecast-wages-cautious')).toHaveValue('0')
    // Another scenario's edit saves fi.json: the unreadable one stays as it was, the newer version's field of the base too.
    await panel.getByTestId('intel-forecast-wages-optimistic').fill('6')
    await panel.getByTestId('intel-forecast-wages-optimistic').press('Tab')
    await expect.poll(async () => (await saved())?.optimistic?.wages).toBe(6)
    expect((await saved())?.cautious).toEqual(cautious)
    await panel.getByTestId('intel-forecast-inflation-base').fill('2')
    await panel.getByTestId('intel-forecast-inflation-base').press('Tab')
    await expect.poll(async () => (await saved())?.base).toEqual({ ...base, inflation: 2 })

    // „domyślne”: the defaults written beside the newer version's field; „Cofnij” – the scenario whole again.
    await panel.getByTestId('intel-forecast-reset-base').click()
    await expect.poll(async () => (await saved())?.base).toEqual({ later: 'x', wages: 4, inflation: 3, deliveries: 0, oneOff: 0 })
    await page.getByRole('button', { name: 'Cofnij', exact: true }).click()
    await expect.poll(async () => (await saved())?.base).toEqual({ ...base, inflation: 2 })

    // The unreadable one: „domyślne” takes it away (nothing of a newer version in it) – the note goes.
    await panel.getByTestId('intel-forecast-reset-cautious').click()
    await expect.poll(async () => (await saved())?.cautious ?? null).toBeNull()
    await expect(panel.getByTestId('intel-forecast-unreadable')).toHaveCount(0)
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('W2 (D118): prognoza wieloletnia – punkty miesięczne, zakup celu jako znacznik, podpisy końców, najechanie, ukryte kwoty', async () => {
  const { month } = warsawNow()
  const first = addMonths(month, -3)
  const ended = monthRange(first, addMonths(month, -1))
  const dataDir = join(mkdtempSync(join(tmpdir(), 'fi-forecast-w2-')), 'FinancialIntel')
  const buy = addMonths(month, 20)
  seedFolder(dataDir, {
    settings: (s) => ({ ...s, budget: { ...s.budget, start: `${first}-01`, initial: { shields: 0, hull: zl(10000), goals: {} } } }),
    records: {
      balances: [{ date: `${first}-01`, accountId: MBANK, kind: 'opening', amount: zl(30000) }],
      months: [{ month: first, salary: zl(4000), envelopes: {} }],
      goals: [{ id: '01KSEEDGA0000000000000000A', name: 'Samochód', target: zl(6000), priority: 1, source: 'own', deadline: buy, activeFrom: `${first}-01T00:00:00.000Z` }],
      transactions: ended.flatMap((m) => [
        { date: `${m}-10`, accountId: MBANK, kind: 'income', amount: zl(5000), counterparty: 'Pracodawca', categoryId: null },
        { date: `${m}-15`, accountId: MBANK, kind: 'expense', amount: -zl(3000), counterparty: 'Sklep', categoryId: FOOD }
      ])
    }
  })
  const { app, page, errors } = await launch({ dataDir })
  try {
    await expect(page.getByTestId('page-bridge')).toBeVisible()
    await openIntel(page, 'forecasts')
    const panel = page.getByTestId('intel-forecast')
    const chart = panel.getByTestId('intel-forecast-chart')
    await expect(panel.getByTestId('intel-forecast-line')).toHaveCount(3)
    // An SVG of the box's own size (no viewBox that scales the words), 12 px words, a point a month.
    const svg = chart.locator('svg').first()
    expect(await svg.getAttribute('viewBox')).toBeNull()
    expect(await svg.locator('text').first().evaluate((el) => el.ownerDocument.defaultView!.getComputedStyle(el).fontSize)).toBe('12px')
    const base = panel.locator('[data-testid="intel-forecast-line"][data-scenario="base"]')
    expect(((await base.getAttribute('d')) ?? '').split('L')).toHaveLength(61)
    // The facts above, the short legend and the one sentence under the chart; the long note stays below the assumptions.
    await expect(panel.getByTestId('intel-forecast-now')).toContainText('zł')
    await expect(panel.getByTestId('intel-forecast-legend')).toContainText('rozpiętość scenariuszy')
    await expect(panel.getByTestId('intel-forecast-caption-note')).toHaveText('Zakup celu obniża rezerwy netto w miesiącu zakupu.')
    await expect(panel.getByTestId('intel-forecast-note')).toContainText('Prognoza – nie gwarancja.')
    // The goal's purchase: a dashed line in its month and the goal's name with its amount.
    const marker = panel.locator('[data-testid="intel-forecast-marker"][data-main="true"]')
    await expect(marker).toHaveCount(1)
    await expect(marker).toHaveAttribute('data-month', buy)
    await expect(marker).toHaveAttribute('stroke-dasharray', '6 4')
    await expect(panel.getByTestId('intel-forecast-purchase')).toContainText('zakup: Samochód')
    await expect(panel.getByTestId('intel-forecast-purchase')).toContainText('−6 000,00 zł')
    // The ends named (the computer): three scenarios.
    await expect(panel.getByTestId('intel-forecast-end-label')).toHaveCount(3)
    // Hover: the line and the bubble with the month and the base's amount; in the purchase's month – its name.
    await svg.scrollIntoViewIfNeeded()
    const box = (await svg.boundingBox())!
    const markerX = (await marker.boundingBox())!.x
    await page.mouse.move(markerX + 1, box.y + box.height * 0.5)
    await expect(panel.getByTestId('intel-forecast-bubble')).toContainText('bazowy')
    await expect(panel.getByTestId('intel-forecast-bubble')).toContainText('zakup: Samochód')
    await expect(panel.getByTestId('intel-forecast-cursor')).toHaveAttribute('data-month', buy)
    await page.mouse.move(box.x + 2, box.y + box.height * 0.5)
    await expect(panel.getByTestId('intel-forecast-cursor')).toHaveAttribute('data-month', 'now')
    await expect(panel.getByTestId('intel-forecast-bubble')).toContainText('dziś')
    await page.mouse.move(5, 5)
    await expect(panel.getByTestId('intel-forecast-bubble')).toHaveCount(0)
    // Ctrl+$: the axis, the ends' amounts and the purchase's amount are masked; the shape stays.
    await page.keyboard.press('Control+Shift+Digit4')
    await expect(panel.getByTestId('intel-forecast-purchase')).toContainText('•••')
    await expect(panel.getByTestId('intel-forecast-purchase')).not.toContainText('6 000')
    await expect(panel.getByTestId('intel-forecast-end-label').first()).toContainText('•••')
    await expect(marker).toHaveCount(1)
    await page.keyboard.press('Control+Shift+Digit4')
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
