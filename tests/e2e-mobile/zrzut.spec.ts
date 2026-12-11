// The phone's „Dodaj ze zrzutu ekranu” (D118 (7), 1.26.0, Z4 – T800–T809): „Więcej” → the screen, an image chosen (the
// synthetic list of XTB's phone app, `tests/fixtures/zrzuty/xtb-ciemny.png`), recognized by the real Tesseract of the
// built web app (its worker and words from `ocr/` beside the page), the rows as cards – the crossed-out ones not taken –,
// the plan's summary, „Dodaj 4 operacje” written once whatever the taps, the operations on the fake OneDrive; the same image
// again – nothing new, nothing written; „Cofnij” takes the whole addition back.
import { readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import type { Page } from '@playwright/test'
import { expect, test } from './page-errors'
import { warsawNow } from '../../src/shared/calc/dates'
import { dayWithYear } from '../../src/shared/import/screen/layout'
import { XTB_WALLET_ACCOUNT_ID } from '../../src/shared/schema/budget'
import { startPhoneServer, seedDrive, type PhoneServer } from './server'

const FOLDER = 'FinancialIntel'
const CLIENT = '0a1b2c3d-1111-2222-3333-444455556666'
const FIXTURES = resolve(__dirname, '../fixtures/zrzuty')
const IMAGE = join(FIXTURES, 'xtb-ciemny.png')
/** The recognition of a whole image, with the first start of its worker (WebAssembly compiled, the words read). */
const READ = { timeout: 120_000 }

/** The words a phone never says: keys and the mouse. */
const NO_KEYS = /Ctrl|Esc\b|Enter|Shift|Kliknij|kliknij|przeciąg|Przeciąg|upuść|Upuść|dwuklik|Dwuklik|myszk|PPM/

interface Expected {
  rows: Array<{ date: string; name: string; amount: number; cancelled: boolean }>
}
const expected = JSON.parse(readFileSync(join(FIXTURES, 'xtb-ciemny.expected.json'), 'utf8')) as Expected
/** XTB's list shows „20 listopada” – the year by D118 (4), as the app counts it today. */
const xtbDay = (iso: string): string => dayWithYear(Number(iso.slice(8, 10)), Number(iso.slice(5, 7)), warsawNow().date)!
/** A space or a letter's case the recognition may lose is the user's to mend on the list – names compared without them. */
const nameKey = (s: unknown): string => String(s).toLowerCase().replace(/\s+/g, '')

let srv: PhoneServer

test.beforeEach(async ({ page }) => {
  srv = await startPhoneServer()
  seedDrive(srv.drive, FOLDER, {})
  await page.addInitScript((cfg) => {
    window.__FI_PHONE_TEST__ = cfg
  }, { graphBase: `${srv.url}/v1.0`, authority: `${srv.url}/v1.0`, version: '1.26.0-test' })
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

function driveRecords(dir: string): Array<Record<string, unknown>> {
  return srv.drive
    .files(FOLDER)
    .filter((f) => f.startsWith(`${dir}/`))
    .map((f) => JSON.parse(srv.drive.read(`${FOLDER}/${f}`)!) as Record<string, unknown>)
}

/** What a finger would miss: a control (or the label around it) under 44 pt (as `phone-id.spec.ts`). */
async function smallTargets(page: Page, roots: string): Promise<string[]> {
  return page.evaluate((sel) => {
    const out: string[] = []
    for (const root of document.querySelectorAll(sel)) {
      for (const el of root.querySelectorAll<HTMLElement>('button, a[href], select, textarea, input, [role="switch"]')) {
        if ((el as HTMLInputElement).type === 'hidden' || getComputedStyle(el).visibility === 'hidden') continue
        const own = el.getBoundingClientRect()
        if (!own.width && !own.height) continue
        const box = (el.closest('label') ?? el).getBoundingClientRect()
        if (box.height < 43.5 || box.width < 43.5) out.push(`${el.getAttribute('data-testid') ?? el.tagName} ${Math.round(box.width)}x${Math.round(box.height)}`)
      }
    }
    return out
  }, roots)
}

/** No side scrolling: the screen and its sheets fit the phone's width. */
async function fitsWidth(page: Page): Promise<void> {
  const over = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('main, [role="dialog"]')].filter((el) => el.scrollWidth > el.clientWidth + 1).map((el) => el.getAttribute('data-testid') ?? el.tagName))
  expect(over).toEqual([])
}

async function openScreen(page: Page): Promise<void> {
  await page.getByTestId('phone-nav-more').click()
  await expect(page.getByTestId('phone-more-screenshot')).toContainText('Dodaj ze zrzutu ekranu')
  await page.getByTestId('phone-more-screenshot').click()
  await expect(page.getByTestId('phone-screenshot')).toBeVisible()
}

async function pick(page: Page): Promise<void> {
  await page.getByTestId('phone-screenshot-input').setInputFiles(IMAGE)
  await expect(page.getByTestId('screen-review')).toBeVisible(READ)
}

const taken = expected.rows.filter((r) => !r.cancelled)

test('zrzut XTB na telefonie: karty, przekreślone niebrane, „Dodaj 4 operacje” raz mimo dwóch dotknięć, drugi raz – nic nowego', async ({ page }) => {
  test.setTimeout(300_000)
  await connect(page)
  await openScreen(page)
  await expect(page.getByTestId('page-title')).toHaveText('Dodaj ze zrzutu ekranu')
  await expect(page.getByTestId('phone-nav-more')).toHaveAttribute('aria-current', 'page')
  expect(await smallTargets(page, '[data-testid="phone-screenshot"]')).toEqual([])
  expect(await page.getByTestId('phone-screenshot').innerText()).not.toMatch(NO_KEYS)

  await pick(page)
  const rows = page.getByTestId('screen-row')
  await expect(rows).toHaveCount(6)
  await expect(page.getByTestId('screen-summary')).toHaveText('XTB · 6 operacji, 2 anulowane')
  await expect(page.locator('[data-testid="screen-row"][data-cancelled="true"][data-take="false"]')).toHaveCount(2)
  await expect(page.getByTestId('screen-row-cancelled').first()).toHaveText('Anulowana – kwota przekreślona')
  // The account with „XTB” in its name (D118 (5)).
  await expect(page.getByTestId('screen-account')).toHaveValue(XTB_WALLET_ACCOUNT_ID)
  // The plan's summary before the write: four new, none in the budget.
  const summary = page.getByTestId('phone-screenshot-summary')
  await expect(summary).toHaveAttribute('data-created', '4')
  await expect(summary).toHaveAttribute('data-known', '0')
  const add = page.getByTestId('phone-screenshot-add')
  await expect(add).toHaveText('Dodaj 4 operacje')
  await expect(add).toBeEnabled()
  expect(await smallTargets(page, '[data-testid="phone-screenshot"]')).toEqual([])
  expect(await page.getByTestId('phone-screenshot').innerText()).not.toMatch(NO_KEYS)
  await fitsWidth(page)

  // Two taps at once: one addition (money – never written twice).
  await add.evaluate((el: HTMLElement) => {
    el.click()
    el.click()
  })
  await expect(page.getByTestId('phone-screenshot-added-text')).toHaveText('Dodano 4 operacje z konta Portfel XTB.')
  await expect(page.getByTestId('screen-review')).toHaveCount(0)
  await expect(page.getByTestId('toast').filter({ hasText: 'Dodano 4 operacje z konta Portfel XTB.' })).toBeVisible()
  expect(await page.getByTestId('phone-screenshot').innerText()).not.toMatch(NO_KEYS)
  expect(await smallTargets(page, '[data-testid="phone-screenshot"]')).toEqual([])
  const saved = () => driveRecords('transactions')
  await expect.poll(() => saved().length, { timeout: 20_000 }).toBe(4)
  expect(saved().map((t) => [t.date, nameKey(t.counterparty), t.amount, t.accountId]).sort()).toEqual(taken.map((r) => [xtbDay(r.date), nameKey(r.name), r.amount, XTB_WALLET_ACCOUNT_ID]).sort())
  expect(saved().every((t) => String((t.bank as { key: string }).key).startsWith('scr:'))).toBe(true)
  // Its batch for „Cofnij” (no backup – the phone has none to make; the mirror never holds `backups/`).
  await expect.poll(() => driveRecords('imports').length, { timeout: 20_000 }).toBe(1)
  expect(srv.drive.files(FOLDER).some((f) => f.startsWith('backups/'))).toBe(false)
  await page.waitForTimeout(1500)
  expect(saved()).toHaveLength(4)

  // The same image again: every row taken is in the budget – nothing to add, nothing written.
  await pick(page)
  await expect(summary).toHaveAttribute('data-created', '0')
  await expect(summary).toHaveAttribute('data-known', '4')
  await expect(page.locator('[data-testid="screen-row"][data-fate="known"]')).toHaveCount(4)
  await expect(page.getByTestId('screen-row-fate').first()).toHaveText('Już w budżecie')
  await expect(add).toBeDisabled()
  await expect(page.getByTestId('phone-screenshot-why')).toHaveText('Wszystkie zaznaczone operacje są już w budżecie – nie ma czego dodać.')
  await page.waitForTimeout(1500)
  expect(saved()).toHaveLength(4)
  expect(driveRecords('imports')).toHaveLength(1)
  await page.getByTestId('screen-discard').click()
  await expect(page.getByTestId('screen-review')).toHaveCount(0)
  await expect(page.getByTestId('phone-screenshot-choose')).toBeVisible()
})

test('„Cofnij” po dodaniu ze zrzutu usuwa całą paczkę; zdjęcie, którego telefon nie odczyta – komunikat z „×”', async ({ page }) => {
  test.setTimeout(300_000)
  await connect(page)
  await openScreen(page)

  // Not an image the phone decodes: said, with its „×”.
  await page.getByTestId('phone-screenshot-input').setInputFiles({ name: 'IMG_0001.HEIC', mimeType: 'image/heic', buffer: Buffer.from('not really a picture') })
  await expect(page.getByTestId('screen-error')).toContainText('Nie udało się odczytać obrazu')
  await expect(page.getByTestId('screen-error')).toContainText('HEIC')
  expect(await smallTargets(page, '[data-testid="phone-screenshot"]')).toEqual([])
  await page.getByTestId('screen-error-close').click()
  await expect(page.getByTestId('screen-error')).toHaveCount(0)

  await pick(page)
  // A name the app recognizes nothing by: an expense without a category – said before the write and after it, with where
  // to describe it (the budget not started yet: Operacje – its reports wait for the start).
  await page.getByTestId('screen-row').nth(3).getByTestId('screen-row-name').fill('Firma Qwerty')
  await expect(page.getByTestId('phone-screenshot-summary')).toContainText('bez kategorii: 1')
  await expect(page.getByTestId('phone-screenshot-add')).toHaveText('Dodaj 4 operacje')
  await page.getByTestId('phone-screenshot-add').click()
  await expect(page.getByTestId('phone-screenshot-added-text')).toHaveText('Dodano 4 operacje z konta Portfel XTB.')
  await expect(page.getByTestId('phone-screenshot-added-hint')).toHaveText('1 wydatek bez kategorii – opiszesz go w Operacjach (dotknij operacji i wybierz kategorię).')
  await expect(page.getByTestId('phone-screenshot-added-open')).toHaveText('Operacje')
  expect(await smallTargets(page, '[data-testid="phone-screenshot"]')).toEqual([])
  expect(await page.getByTestId('phone-screenshot').innerText()).not.toMatch(NO_KEYS)
  await expect.poll(() => driveRecords('transactions').length, { timeout: 20_000 }).toBe(4)
  expect(driveRecords('transactions').find((t) => t.counterparty === 'Firma Qwerty')).toMatchObject({ kind: 'expense', categoryId: null })

  await page.getByTestId('phone-screenshot-undo').click()
  await expect(page.getByTestId('phone-screenshot-added-text')).toHaveText('Dodanie cofnięte – operacje ze zrzutu usunięte.')
  await expect(page.getByTestId('phone-screenshot-undo')).toHaveCount(0)
  await expect.poll(() => driveRecords('transactions').length, { timeout: 20_000 }).toBe(0)
  await expect.poll(() => driveRecords('imports').map((b) => !!b.undoneAt), { timeout: 20_000 }).toEqual([true])
  await page.getByTestId('phone-screenshot-added-close').click()
  await expect(page.getByTestId('phone-screenshot-added')).toHaveCount(0)
})
