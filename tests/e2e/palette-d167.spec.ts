import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { readdir, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { addDays, addMonths, warsawNow } from '../../src/shared/calc/dates'
import { transactionSchema } from '../../src/shared/schema'
import { launch, openIntel } from './app'
import { seedFolder, seedId, zl } from './seed'

// O3 and O4 (1.29.0, D167): Ctrl+K leads to the panels, lists and fields, turns this computer's switches with „Cofnij”; the
// exports go without a dialog to the folder remembered here; Analizy keep the period; the newest deleted ones are there at once.
const MBANK = '01KDEFACC00000000000000001'
const FOOD = '01KDEFCAT00000000000000100'
const AUTO = '01KDEFCAT00000000000000300'

function folder(prefix: string, loan = true): string {
  const { date: today, month } = warsawNow()
  const start = `${addMonths(month, -3)}-01`
  const dataDir = join(mkdtempSync(join(tmpdir(), prefix)), 'FinancialIntel')
  const transactions: Array<Record<string, unknown>> = []
  for (let d = start; d < today; d = addDays(d, 4)) transactions.push({ date: d, accountId: MBANK, amount: -zl(60), categoryId: FOOD, time: '19:10', counterparty: 'Sklep' })
  transactions.push({ date: today, accountId: MBANK, amount: -zl(900), categoryId: AUTO, counterparty: 'Serwis' })
  transactions.push({ date: today, accountId: MBANK, amount: -zl(12), counterparty: 'Kiosk nieznany' })
  seedFolder(dataDir, {
    settings: (s) => ({ ...s, budget: { ...s.budget, start } }),
    records: {
      balances: [{ date: start, accountId: MBANK, kind: 'opening', amount: zl(20000) }],
      months: [{ month: addMonths(month, -3), salary: zl(3000), envelopes: { [FOOD]: zl(1200), [AUTO]: zl(400) } }],
      loans: loan ? [{ name: 'Rower na raty', direction: 'taken', date: start, amount: zl(1000) }] : [],
      transactions
    }
  })
  return dataDir
}

/** Ctrl+K, the text typed, the row of this name first and chosen, Enter. */
async function go(page: Page, query: string, name: string): Promise<void> {
  await page.keyboard.press('Control+k')
  await page.getByTestId('palette-input').fill(query)
  await expect(page.getByTestId('palette').locator('[cmdk-item][data-selected="true"]')).toContainText(name)
  await page.keyboard.press('Enter')
  await expect(page.getByTestId('palette')).toHaveCount(0)
}

const countDialogs = (app: ElectronApplication, path: string) =>
  app.evaluate(({ dialog, shell }, p) => {
    const g = globalThis as unknown as { asked: Array<{ title?: string; defaultPath?: string }>; opened: string[]; shown: string[] }
    g.asked ??= []
    g.opened ??= []
    g.shown ??= []
    dialog.showSaveDialog = (async (_w: unknown, o: { title?: string; defaultPath?: string }) => {
      g.asked.push({ title: o.title, defaultPath: o.defaultPath })
      return { canceled: false, filePath: p }
    }) as never
    shell.openPath = async (x: string) => {
      g.opened.push(x)
      return ''
    }
    shell.showItemInFolder = (x: string) => void g.shown.push(x)
  }, path)
const seen = (app: ElectronApplication) => app.evaluate(() => globalThis as unknown as { asked: Array<{ title?: string; defaultPath?: string }>; opened: string[]; shown: string[] }).then((g) => ({ asked: g.asked, opened: g.opened, shown: g.shown }))

test('Ctrl+K: panele, listy i pola ekranów – przewinięte i podświetlone; przełącznik komputera ze stanem i „Cofnij”', async () => {
  test.setTimeout(150_000)
  const { app, page, errors, userData } = await launch({ dataDir: folder('fi-o3-') })
  try {
    await expect(page.getByTestId('page-bridge')).toBeVisible()
    // The tab, the panel, the mark – also a panel folded by hand, on a page open already.
    for (const [query, name, panel] of [
      ['usunięte', 'Usunięte wpisy', 'sync:Usunięte wpisy'],
      ['historia zmian', 'Dziennik zmian', 'sync:Dziennik zmian'],
      ['pdf', 'Podsumowanie miesiąca', 'reports:Podsumowanie miesiąca'],
      ['przegląd roczny', 'Przegląd roczny', 'reports:Przegląd roczny'],
      ['excel', 'Eksport do pliku', 'reports:Eksport'],
      ['inflacja', 'Osobista inflacja', 'intel:Osobista inflacja'],
      ['prognoza na 12', 'Prognoza na 12 miesięcy', 'intel:Prognoza na miesięcy'],
      ['wieloletnia', 'Prognoza wieloletnia', 'intel:Prognoza wieloletnia'],
      ['bilans', 'Bilans miesiąca', 'intel:Bilans miesiąca'],
      ['pokryj', 'Pokryj przekroczoną kopertę', 'month:Koperty'],
      ['nadwyżka', 'Nadwyżka miesiąca', 'month:Podsumowanie miesiąca'],
      ['dług', 'Pożyczki i długi', 'radar:Pożyczki'],
      ['podsumowanie dnia', 'Podsumowanie dnia', 'reports:Podsumowanie dnia'],
      ['raport tygodnia', 'Raport tygodnia', 'reports:Raport tygodnia'],
      ['krzywa', 'Krzywa majątku', 'intel:Krzywa majątku'],
      ['bufor i fundusz', 'Bufor i fundusz – 12 miesięcy', 'intel:Bufor i fundusz – miesięcy'],
      ['wydatki w czasie', 'Wydatki w czasie', 'intel:Wydatki w czasie'],
      ['kiedy wydajesz', 'Kiedy wydajesz najwięcej', 'intel:Kiedy wydajesz najwięcej'],
      ['plan a wykonanie', 'Plan a wykonanie', 'intel:Plan a wykonanie'],
      ['porównanie', 'Porównanie miesiąca', 'intel:Porównanie miesiąca'],
      ['prognoza zasięgu', 'Prognoza zasięgu', 'intel:Prognoza zasięgu'],
      ['symulator', 'Symulator zmian', 'intel:Symulator zmian'],
      ['trafność', 'Plan czy impuls', 'intel:Plan czy impuls'],
      ['podział pensji', 'Podział pensji', 'month:Podział pensji'],
      ['plan spłaty', 'Plan spłaty pożyczek', 'radar:Plan spłaty'],
      ['pozycje planowane', 'Pozycje planowane', 'radar:Pozycje planowane'],
      ['prognoza sald', 'Prognoza sald kont', 'radar:Salda kont'],
      ['pit', 'PIT-38', 'radar:PIT'],
      ['co nowego', 'Co nowego', 'settings:Co nowego'],
      ['konta budżetu', 'Konta budżetu', 'settings:Konta budżetu'],
      ['zasobnik i autostart', 'Zasobnik i autostart', 'settings:Zasobnik i start z Windows (ten komputer)'],
      ['praca na kilku', 'Praca na kilku komputerach', 'settings:Praca na kilku komputerach']
    ] as const) {
      await go(page, query, name)
      const target = page.locator(`section:not([hidden])[data-panel="${panel}"]`)
      await expect(target, query).toHaveClass(/focus-mark/)
      await expect(target, query).toBeInViewport()
    }
    await go(page, 'inflacja', 'Osobista inflacja')
    const inflation = page.locator('[data-panel="intel:Osobista inflacja"]')
    await inflation.getByTestId('panel-collapse').click()
    await expect(inflation).toHaveAttribute('data-collapsed', '1')
    await go(page, 'inflacja', 'Osobista inflacja')
    await expect(inflation).not.toHaveAttribute('data-collapsed', '1')

    // A list: the operations without a category only.
    await go(page, 'bez kategorii', 'Operacje bez kategorii')
    await expect(page.getByTestId('operation-row')).toHaveText([/Kiosk nieznany/])

    // The budget's amount: led to, its value selected – typed over at once.
    await go(page, 'plan czy impuls od kwoty', '„Plan czy impuls?” od kwoty')
    await expect(page.getByTestId('orders-impulse')).toBeFocused()
    await page.keyboard.type('77')
    await page.keyboard.press('Tab')
    await expect(page.getByTestId('orders-impulse')).toHaveValue('77,00')

    // This computer's switch: the state shown, turned at once where one is, „Cofnij”.
    const evening = async () => (JSON.parse(await readFile(join(userData, 'config.json'), 'utf8').catch(() => '{}')) as { prefs?: { notify?: { evening?: boolean } } }).prefs?.notify?.evening
    await page.keyboard.press('Control+1')
    await page.keyboard.press('Control+k')
    await page.getByTestId('palette-input').fill('wieczorne')
    const row = page.getByTestId('palette-toggle')
    await expect(row).toHaveCount(1)
    await expect(row).toHaveAttribute('data-state', 'on')
    await expect(row).toContainText('włączone')
    await expect(row).toHaveAttribute('data-selected', 'true')
    await page.keyboard.press('Enter')
    await expect(page.getByTestId('page-bridge')).toBeVisible()
    const told = page.getByTestId('toast').filter({ hasText: 'Wieczorne dopisanie wydatków: wyłączone.' })
    await expect(told).toBeVisible()
    await expect.poll(evening).toBe(false)
    await told.getByRole('button', { name: 'Cofnij' }).click()
    await expect.poll(evening).toBe(true)

    // The mode, chosen at once.
    await go(page, 'tryb ciemny', 'Tryb ciemny')
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('eksport bez okna: folder zapamiętany, istniejący plik zostaje, „Otwórz” i „Pokaż w folderze”, „Zapisz jako…”, folder zniknął', async () => {
  const last = addMonths(warsawNow().month, -1)
  const out = mkdtempSync(join(tmpdir(), 'fi-o4-out-'))
  const first = join(out, 'raporty')
  const second = join(out, 'inne')
  mkdirSync(first)
  mkdirSync(second)
  const { app, page, errors } = await launch({ dataDir: folder('fi-o4-') })
  try {
    await expect(page.getByTestId('page-bridge')).toBeVisible()
    const name = `podsumowanie_${last}.pdf`
    await countDialogs(app, join(first, name))
    await go(page, 'pdf', 'Podsumowanie miesiąca')
    await page.getByTestId('reports-debrief-pdf').click()
    // The first time: the dialog, with the plain name of the file.
    const toast = page.getByTestId('toast').filter({ hasText: 'Zapisano:' })
    await expect(toast.filter({ hasText: join(first, name) })).toBeVisible()
    expect((await seen(app)).asked).toEqual([{ title: undefined, defaultPath: name }])
    await toast.getByRole('button', { name: 'Otwórz' }).click()
    await expect.poll(async () => (await seen(app)).opened).toEqual([join(first, name)])

    // The next one: no dialog, the file there stays.
    const again = join(first, `podsumowanie_${last} (2).pdf`)
    await expect(async () => {
      await page.getByTestId('reports-debrief-pdf').click()
      await expect(toast.filter({ hasText: again })).toBeVisible({ timeout: 4000 })
    }).toPass()
    expect((await seen(app)).asked).toHaveLength(1)
    for (const file of [join(first, name), again]) expect((await readFile(file)).subarray(0, 4).toString()).toBe('%PDF')
    await toast.getByRole('button', { name: 'Pokaż w folderze' }).click()
    await expect.poll(async () => (await seen(app)).shown).toEqual([again])

    // „Zapisz jako…”: the dialog in the remembered folder; the one chosen is remembered.
    await page.getByRole('radio', { name: 'Eksport' }).click()
    await expect(page.getByTestId('export-dir')).toContainText(first)
    await countDialogs(app, join(second, 'moje.csv'))
    await page.getByTestId('export-as').click()
    await page.getByTestId('export-as-operations-csv').click()
    await expect(toast.filter({ hasText: join(second, 'moje.csv') })).toBeVisible()
    await expect(page.getByTestId('export-dir')).toContainText(second)
    await page.getByTestId('export-months-csv').click()
    await expect.poll(async () => (await readdir(second)).length).toBe(2)
    expect((await seen(app)).asked).toHaveLength(2)

    // The folder gone: the dialog says so, nothing is made in its place.
    await rm(second, { recursive: true })
    await countDialogs(app, join(first, 'budzet.xlsx'))
    await page.getByTestId('export-xlsx').click()
    await expect(toast.filter({ hasText: join(first, 'budzet.xlsx') })).toBeVisible()
    expect((await seen(app)).asked.at(-1)?.title).toBe('Nie ma zapamiętanego folderu – wybierz miejsce')
    expect((await readdir(out)).sort()).toEqual(['raporty'])
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('okres Analiz zostaje na urządzeniu; dziesięć ostatnio usuniętych od razu, reszta pod „Pokaż wszystkie”', async () => {
  const dataDir = folder('fi-o4-del-', false)
  const { date: today } = warsawNow()
  // Twelve operations deleted, a minute after another – as the history keeps them.
  for (let i = 1; i <= 12; i++) {
    const id = seedId()
    const at = `2026-01-05T10:${String(i).padStart(2, '0')}:00.000Z`
    const record = transactionSchema.parse({ schemaVersion: 1, id, createdAt: at, updatedAt: at, date: today, accountId: MBANK, amount: -zl(i), counterparty: `Usunięty ${i}.` })
    const dir = join(dataDir, '.history', 'transactions', id)
    mkdirSync(dir, { recursive: true })
    writeFileSync(join(dir, `${at.replace(/[-:.]/g, '')}_delete_ab12.json`), JSON.stringify({ savedAt: at, savedBy: 'E2E-PC', reason: 'delete', record }))
  }
  const { app, page, errors } = await launch({ dataDir })
  try {
    await expect(page.getByTestId('page-bridge')).toBeVisible()
    await openIntel(page, 'spending')
    const period = page.getByTestId('intel-period')
    await expect(period.getByRole('radio', { name: '6 mies.' })).toHaveAttribute('aria-checked', 'true')
    await period.getByRole('radio', { name: '12 mies.' }).click()
    await page.keyboard.press('Control+1')
    await expect(page.getByTestId('page-bridge')).toBeVisible()
    await page.reload()
    await expect(page.getByTestId('page-bridge')).toBeVisible()
    await openIntel(page, 'spending')
    await expect(period.getByRole('radio', { name: '12 mies.' })).toHaveAttribute('aria-checked', 'true')

    // A panel shown only with its data: said, the screen open.
    await go(page, 'plan spłaty', 'Plan spłaty pożyczek')
    await expect(page.getByTestId('page-radar')).toBeVisible()
    await expect(page.getByTestId('toast').filter({ hasText: 'nie ma teraz czego pokazać' })).toBeVisible()

    await go(page, 'usunięte', 'Usunięte wpisy')
    const rows = page.getByTestId('deleted-row')
    await expect(rows).toHaveCount(10)
    await expect(rows.first()).toContainText('Usunięty 12.')
    await expect(rows.first()).toBeInViewport()
    await expect(page.getByTestId('deleted-more')).toContainText('10 z 12')
    await expect(page.getByTestId('deleted-search')).toHaveCount(0)
    await rows.first().getByTestId('deleted-restore').click()
    await expect(rows).toHaveCount(9)
    await expect(page.getByTestId('deleted-more')).toContainText('9 z 11')
    await page.getByTestId('deleted-load').click()
    await expect(rows).toHaveCount(11)
    await expect(page.getByTestId('deleted-more')).toHaveCount(0)
    await page.getByTestId('deleted-search').fill('usunięty 3.')
    await expect(rows).toHaveCount(1)
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
