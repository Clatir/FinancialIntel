import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { warsawNow } from '../../src/shared/calc/dates'
import { dayWithYear } from '../../src/shared/import/screen/layout'
import { MBANK_ACCOUNT_ID, XTB_WALLET_ACCOUNT_ID } from '../../src/shared/schema/budget'
import { importDone, launch } from './app'
import { records } from './files'
import { listaCsv } from './mbank-csv'
import { seedFolder } from './seed'

/**
 * Import from a screenshot on the computer (D118, 1.26.0, T797–T799): the image chosen / pasted → „Sprawdź odczytane
 * operacje” → the ordinary preview → the import. The images are the synthetic fixtures (`tests/fixtures/zrzuty/`),
 * recognized by the real Tesseract of the built window. The operations are read from the folder, not the list: the
 * fixtures' days are of 2026, the list shows the current month.
 */
const FIXTURES = resolve('tests/fixtures/zrzuty')
/** The recognition of a whole image in the built window, with the first start of its worker. */
const READ = { timeout: 120_000 }

interface Expected {
  rows: Array<{ date: string; name: string; amount: number; category: string; cancelled: boolean }>
}
const expected = (name: string): Expected => JSON.parse(readFileSync(join(FIXTURES, `${name}.expected.json`), 'utf8')) as Expected

/** XTB's list shows „20 listopada” – the year by D118 (4), as the app counts it today. */
const xtbDay = (iso: string): string => dayWithYear(Number(iso.slice(8, 10)), Number(iso.slice(5, 7)), warsawNow().date)!

async function seeded(): Promise<{ dataDir: string; userData: string }> {
  const dir = mkdtempSync(join(tmpdir(), 'fi-zrzut-'))
  const dataDir = join(dir, 'FinancialIntel')
  seedFolder(dataDir, {})
  return { dataDir, userData: join(dir, 'userData') }
}

async function pickScreenshot(page: Page, name: string): Promise<void> {
  await page.getByTestId('import-screenshot').setInputFiles(join(FIXTURES, `${name}.png`))
  await expect(page.getByTestId('screen-review')).toBeVisible(READ)
}

/** A space or a letter's case the recognition loses („Zwrotod”) is the user's to mend on the list – names compared without them. */
const nameKey = (s: unknown): string => String(s).toLowerCase().replace(/\s+/g, '')

const operations = (dataDir: string) => records(dataDir, 'transactions')

test('zrzut XTB: panel z przekreślonymi niebranymi, konto XTB, poprawka nazwy → podgląd → import; ten sam zrzut drugi raz – nic nowego', async () => {
  const { dataDir, userData } = await seeded()
  const exp = expected('xtb-szeroki')
  const { app, page, errors } = await launch({ dataDir, userData })
  try {
    await expect(page.getByTestId('page-bridge')).toBeVisible()
    await page.keyboard.press('Control+3')
    await pickScreenshot(page, 'xtb-szeroki')

    const rows = page.getByTestId('screen-row')
    await expect(rows).toHaveCount(5)
    await expect(page.getByTestId('screen-summary')).toHaveText('XTB · 5 operacji, 2 anulowane')
    await expect(page.locator('[data-testid="screen-row"][data-cancelled="true"]')).toHaveCount(2)
    await expect(page.locator('[data-testid="screen-row"][data-cancelled="true"][data-take="false"]')).toHaveCount(2)
    await expect(page.getByTestId('screen-row-cancelled')).toHaveCount(2)
    await expect(page.getByTestId('screen-row-cancelled').first()).toHaveText('Anulowana – kwota przekreślona')
    await expect(page.getByTestId('screen-to-import')).toHaveText('Wczytaj do podglądu (3)')
    // The account with „XTB” in its name (D118 (5)).
    await expect(page.getByTestId('screen-account')).toHaveValue(XTB_WALLET_ACCOUNT_ID)
    // The hours are shown, small – not saved.
    await expect(rows.first().getByTestId('screen-row-notes')).toContainText('godz. 14:03')

    // The first row taken (the bookshop) corrected.
    const bookshop = rows.nth(2)
    await expect(bookshop.getByTestId('screen-row-name')).toHaveValue('Księgarnia Słowo')
    await bookshop.getByTestId('screen-row-name').fill('Księgarnia Słowa')
    await page.getByTestId('screen-to-import').click()

    await expect(page.getByTestId('screen-review')).toHaveCount(0)
    await expect(page.getByTestId('import-file')).toHaveAttribute('data-format', 'zrzut')
    await expect(page.getByTestId('import-file')).toContainText('zrzut ekranu · 3 operacje')
    await expect(page.getByTestId('import-account')).toHaveValue(XTB_WALLET_ACCOUNT_ID)
    await expect(page.getByTestId('import-count-new')).toHaveText('3')
    await page.getByTestId('import-run').click()
    await importDone(page, userData)

    const saved = await operations(dataDir)
    const taken = exp.rows.filter((r) => !r.cancelled)
    expect(saved.map((t) => [t.date, nameKey(t.counterparty), t.amount, t.accountId]).sort()).toEqual(
      taken.map((r) => [xtbDay(r.date), nameKey(r.name === 'Księgarnia Słowo' ? 'Księgarnia Słowa' : r.name), r.amount, XTB_WALLET_ACCOUNT_ID]).sort()
    )
    expect(saved.map((t) => t.counterparty)).toContain('Księgarnia Słowa')
    expect(saved.every((t) => String((t.bank as { key: string }).key).startsWith('scr:'))).toBe(true)

    // The same screenshot again: all known, nothing new.
    await pickScreenshot(page, 'xtb-szeroki')
    await page.getByTestId('screen-to-import').click()
    await expect(page.getByTestId('import-already')).toContainText('Wszystkie operacje z tego zrzutu ekranu są już w budżecie')
    await expect(page.getByTestId('import-count-new')).toHaveText('0')
    await expect(page.getByTestId('import-count-known')).toHaveText('3')
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('wklejony obraz (Ctrl+V) otwiera panel; w polu tekstowym wklejenie jest zwykłe', async () => {
  const { dataDir, userData } = await seeded()
  const { app, page, errors } = await launch({ dataDir, userData })
  const base64 = readFileSync(join(FIXTURES, 'xtb-ciemny.png')).toString('base64')
  // In the page (plain JavaScript – the tests' types have no DOM): a PNG on a clipboard event at `selector`.
  const paste = (selector: string) =>
    page.evaluate(`(() => {
      const bytes = Uint8Array.from(atob(${JSON.stringify(base64)}), (c) => c.charCodeAt(0))
      const dt = new DataTransfer()
      dt.items.add(new File([bytes], 'image.png', { type: 'image/png' }))
      document.querySelector(${JSON.stringify(selector)}).dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }))
    })()`)
  try {
    await expect(page.getByTestId('page-bridge')).toBeVisible()
    await page.keyboard.press('Control+3')
    await expect(page.getByTestId('page-import')).toBeVisible()
    // A text field (here one added to the page): the paste is its own.
    await page.evaluate(`(() => {
      const input = document.createElement('input')
      input.id = 'z3-probe'
      document.body.appendChild(input)
    })()`)
    await paste('#z3-probe')
    await expect(page.getByTestId('screen-review')).toHaveCount(0)
    await expect(page.getByTestId('screen-progress')).toHaveCount(0)

    await paste('body')
    await expect(page.getByTestId('screen-review')).toBeVisible(READ)
    await expect(page.getByTestId('screen-row')).toHaveCount(6)
    await expect(page.getByTestId('screen-summary')).toHaveText('XTB · 6 operacji, 2 anulowane')
    await expect(page.getByTestId('screen-account')).toHaveValue(XTB_WALLET_ACCOUNT_ID)
    // „Odrzuć” closes it.
    await page.getByTestId('screen-discard').click()
    await expect(page.getByTestId('screen-review')).toHaveCount(0)
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

async function answerFileDialog(app: ElectronApplication, path: string): Promise<void> {
  await app.evaluate(({ dialog }, file) => {
    dialog.showOpenDialog = (async () => ({ canceled: false, filePaths: [file] })) as typeof dialog.showOpenDialog
  }, path)
}

test('zrzut mBanku: konto mBank, kategoria banku jako podpowiedź; potem lista operacji z tych dni – te same operacje, zero nowych („ze zrzutu ekranu”)', async () => {
  const { dataDir, userData } = await seeded()
  const exp = expected('mbank-jasny')
  const { app, page, errors } = await launch({ dataDir, userData })
  try {
    await expect(page.getByTestId('page-bridge')).toBeVisible()
    await page.keyboard.press('Control+3')
    await pickScreenshot(page, 'mbank-jasny')
    await expect(page.getByTestId('screen-summary')).toHaveText('mBank · 5 operacji')
    await expect(page.getByTestId('screen-account')).toHaveValue(MBANK_ACCOUNT_ID)
    await expect(page.getByTestId('screen-row-category').first()).toHaveText('Kategoria w banku: Wpływy - inne')
    await expect(page.getByTestId('screen-row')).toHaveCount(5)
    await page.getByTestId('screen-to-import').click()
    await expect(page.getByTestId('import-file')).toHaveAttribute('data-format', 'zrzut')
    await expect(page.getByTestId('import-count-new')).toHaveText('5')
    // The bank's category is the hint of the preview.
    await expect(page.getByTestId('import-accept-hints')).toBeVisible()
    await page.getByTestId('import-run').click()
    await importDone(page, userData)
    const saved = await operations(dataDir)
    expect(saved.map((t) => [t.date, nameKey(t.counterparty), t.amount]).sort()).toEqual(exp.rows.map((r) => [r.date, nameKey(r.name), r.amount]).sort())

    // The bank's list of the same days: the three purchases are the screenshot's (the B5 measure) – said so.
    const dir = mkdtempSync(join(tmpdir(), 'fi-zrzut-lista-'))
    const lista = join(dir, 'lista_operacji.csv')
    const buys = exp.rows.filter((r) => r.amount < 0).map((r) => ({ date: r.date, amount: -r.amount / 100, name: r.name.toUpperCase() }))
    writeFileSync(lista, listaCsv(buys, { from: '2026-12-01', to: '2026-12-06' }))
    await answerFileDialog(app, lista)
    await page.getByTestId('import-pick').click()
    await expect(page.getByTestId('import-file')).toHaveAttribute('data-format', 'lista')
    await expect(page.getByTestId('import-count-new')).toHaveText('0')
    await expect(page.getByTestId('import-count-other-format')).toHaveText('3')
    await expect(page.getByTestId('import-summary')).toContainText('w tym ze zrzutu ekranu')
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('plik, który nie jest zrzutem, i błąd odczytu: komunikat po polsku, bez zmiany stanu', async () => {
  const { dataDir, userData } = await seeded()
  const { app, page, errors } = await launch({ dataDir, userData })
  try {
    await expect(page.getByTestId('page-bridge')).toBeVisible()
    await page.keyboard.press('Control+3')
    await page.getByTestId('import-screenshot').setInputFiles({ name: 'cos.png', mimeType: 'image/png', buffer: Buffer.from('to nie jest obraz') })
    await expect(page.getByTestId('screen-error')).toContainText('Nie udało się odczytać obrazu', READ)
    await page.getByTestId('screen-error-close').click()
    await expect(page.getByTestId('screen-error')).toHaveCount(0)
    expect(errors.filter((e) => !/createImageBitmap|decode/i.test(e))).toEqual([])
  } finally {
    await app.close()
  }
})
