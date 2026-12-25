// The quick entry from outside the app and what stands beside it (1.29.0 – T2, T3, T4): the address of a shortcut
// (`financialintel://wpis`, `src/mobile/openUrl.ts`) – over any screen, at a cold start, never saving anything –, the evening
// reminder's tap (the entry of its day, no hour, „Przypomnij za 30 min” above the amount), „Ze zrzutu ekranu” under „+” with
// „Dodaj” at the screen's bottom, the steps in „Telefon”; and the buttons with an icon alone, their icon in the middle.
// After `npm run build:mobile:e2e`.
import { join, resolve } from 'node:path'
import type { Locator, Page } from '@playwright/test'
import { expect, test } from './page-errors'
import { addDays, addMonths, warsawNow } from '../../src/shared/calc/dates'
import { startPhoneServer, seedDrive, seedId, zl, type PhoneServer } from './server'
import { pickCategory } from '../e2e/forms'

const FOLDER = 'FinancialIntel'
const CLIENT = '0a1b2c3d-1111-2222-3333-444455556666'
const MBANK = '01KDEFACC00000000000000001'
const GROCERIES = '01KDEFCAT00000000000000101'
const FUEL = '01KDEFCAT00000000000000301'
const KEYBOARD = 336
const IMAGE = join(resolve(__dirname, '../fixtures/zrzuty'), 'xtb-ciemny.png')
/** The recognition of a whole image, with the first start of its worker. */
const READ = { timeout: 120_000 }
/** The words a phone never says: keys and the mouse (as `phone-id.spec.ts`). */
const NO_KEYS = /Ctrl|Esc\b|Enter|Shift|Alt\+|Kliknij|kliknij|przeciąg|Przeciąg|dwuklik|Dwuklik|myszk|PPM/

let srv: PhoneServer
let today: string

/** The instant of `hhmm` on `date` in Warsaw (the zone's offset of the day). */
function warsawAt(date: string, hhmm: string): Date {
  for (const offset of ['+01:00', '+02:00']) {
    const at = new Date(`${date}T${hhmm}:00${offset}`)
    const w = warsawNow(at)
    if (w.date === date && w.time === hhmm) return at
  }
  throw new Error(`no ${hhmm} on ${date} in Warsaw`)
}

const config = () => ({ graphBase: `${srv.url}/v1.0`, authority: `${srv.url}/v1.0`, version: '1.29.0-test' })

/** Four divided purchases at Lidl, the first `ago` days ago: an evening needs a day without an expense. */
function seed(ago: number): void {
  const start = `${addMonths(today.slice(0, 7), -1)}-01`
  seedDrive(srv.drive, FOLDER, {
    settings: (s) => ({
      ...s,
      shipName: 'Sokół',
      budget: { ...s.budget, start },
      orders: { ...s.orders, quietHours: { from: '23:00', to: '07:00' } },
      household: { since: start, members: [{ id: '01KDEFMEM00000000000000001', name: 'Ola', bankNames: [], inflow: 'ask' as const, archived: false, via: null, opening: { owed: 0, deposit: 0 } }] }
    }),
    records: {
      balances: [{ date: start, accountId: MBANK, kind: 'opening', amount: zl(5000) }],
      months: [{ month: start.slice(0, 7), salary: zl(3000), envelopes: { '01KDEFCAT00000000000000100': zl(1500) } }],
      containers: [{ name: 'Czynsz', amount: zl(2000), cycleMonths: 1, dueMonth: start.slice(0, 7), dueDay: 10, categoryId: GROCERIES, accountId: MBANK }],
      transactions: Array.from({ length: 4 }, (_, i) => ({
        date: addDays(today, -ago - i),
        accountId: MBANK,
        amount: -zl(60),
        counterparty: 'Lidl',
        tags: ['zakupy'],
        foreign: { amount: 1500, currency: 'EUR' },
        splits: [{ id: seedId(), categoryId: GROCERIES, amount: -zl(40) }, { id: seedId(), categoryId: FUEL, amount: -zl(20) }]
      }))
    }
  })
}

test.beforeEach(async ({ page }) => {
  srv = await startPhoneServer()
  today = warsawNow().date
  seed(2)
  await page.addInitScript((cfg) => {
    window.__FI_PHONE_TEST__ = cfg
  }, config())
})

test.afterEach(async () => {
  await srv.close()
})

async function signIn(page: Page): Promise<void> {
  await page.getByTestId('phone-client-id').fill(CLIENT)
  await page.getByTestId('phone-signin').click()
  await page.getByTestId('phone-folder-connect').click()
  await expect(page.getByTestId('page-bridge')).toBeVisible()
}

/** The window connected; `at` – a fixed hour (the evening and the quiet hours depend on it), never the CI's own. */
async function connect(page: Page, at?: Date): Promise<void> {
  if (at) await page.clock.install({ time: at })
  await page.goto(`${srv.url}/index.html`)
  await signIn(page)
}

/** The app opened with an address while it runs (iOS' `appUrlOpen`). */
const openUrl = (page: Page, url: string) => page.evaluate((u) => void window.dispatchEvent(new CustomEvent('fi:open-url', { detail: u })), url)
const tapNotice = (page: Page, tag: string) => page.evaluate((t) => void window.dispatchEvent(new CustomEvent('fi:notice-tap', { detail: t })), tag)
const sheetOf = (page: Page) => page.getByTestId('phone-quick-sheet')
const transactions = () => srv.drive.files(FOLDER).filter((f) => f.startsWith('transactions/'))
const planned = (page: Page) => page.evaluate(() => (window.__FI_NOTICES__?.planned ?? []).map((n) => ({ key: n.key, at: n.at, tag: n.tag })))
/** Is the element the one a finger meets at its middle? */
const onTop = (loc: Locator) =>
  loc.evaluate((el) => {
    const b = el.getBoundingClientRect()
    const hit = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2)
    return !!hit && (hit === el || el.contains(hit))
  })

/** What a finger would miss: a control (or the label around it) under 44 pt (as `phone-id.spec.ts`). */
async function smallTargets(page: Page, roots: string): Promise<string[]> {
  return page.evaluate((sel) => {
    const out: string[] = []
    for (const root of document.querySelectorAll(sel)) {
      for (const el of root.querySelectorAll<HTMLElement>('button, a[href], select, textarea, input, [role="switch"]')) {
        if (getComputedStyle(el).visibility === 'hidden') continue
        const own = el.getBoundingClientRect()
        if (!own.width && !own.height) continue
        const box = (el.closest('label') ?? el).getBoundingClientRect()
        if (box.height < 43.5 || box.width < 43.5) out.push(`${el.getAttribute('data-testid') ?? el.tagName} ${Math.round(box.width)}x${Math.round(box.height)}`)
      }
    }
    return out
  }, roots)
}

test('T2: adres otwiera szybki wpis nad otwartym ekranem i oknem; szkic zostaje, nic się nie zapisuje; inne adresy nic nie robią', async ({ page }) => {
  await connect(page)
  const sheet = sheetOf(page)
  const before = transactions().length

  // Any other address – the sign-in's too, another host, words after the address – is not the entry's.
  await page.getByTestId('phone-nav-operations').click()
  await expect(page.getByTestId('page-operations')).toBeVisible()
  for (const url of ['financialintel://auth?code=x&state=y', 'financialintel://wpis?kwota=100', 'financialintel://wpis/zapisz', 'financialintel://inne', 'https://wpis']) await openUrl(page, url)
  await page.waitForTimeout(500)
  await expect(sheet).not.toHaveAttribute('data-open', '1')

  await openUrl(page, 'financialintel://wpis')
  await expect(sheet).toHaveAttribute('data-open', '1')
  const amount = sheet.getByTestId('quick-amount')
  await expect(amount).toBeFocused()
  // Today and now, as „+”: no evening's button.
  await expect(sheet.getByTestId('quick-snooze')).toHaveCount(0)

  // Opened again twice while an amount is being typed: the draft stays.
  await page.keyboard.type('12,5')
  await openUrl(page, 'financialintel://wpis')
  await openUrl(page, 'financialintel://wpis')
  await expect(amount).toHaveValue('12,50')
  await sheet.getByTestId('quick-close').click()
  await expect(sheet).not.toHaveAttribute('data-open', '1')
  // The screen under it is where it was.
  await expect(page.getByTestId('page-operations')).toBeVisible()

  // Over a window open on a screen: the entry is on top, what is typed in the window waits under it.
  await page.getByTestId('phone-nav-more').click()
  await page.getByTestId('phone-more-cargo').click()
  await page.getByTestId('cargo-add').click()
  await page.getByTestId('cargo-new').getByTestId('container-name').fill('Basen')
  await openUrl(page, 'financialintel://wpis')
  await expect(sheet).toHaveAttribute('data-open', '1')
  await expect(amount).toHaveValue('12,50')
  await expect(amount).toBeFocused()
  await page.keyboard.type('13')
  await expect(amount).toHaveValue('13')
  expect(await onTop(amount)).toBe(true)
  expect(await onTop(sheet.getByTestId('quick-save'))).toBe(true)
  // A list of the entry's opens over both.
  await sheet.getByTestId('quick-category').click()
  expect(await onTop(page.getByTestId('quick-category-list').getByRole('option').nth(1))).toBe(true)
  await page.keyboard.press('Escape')
  await sheet.getByTestId('quick-close').click()
  await expect(sheet).not.toHaveAttribute('data-open', '1')
  await expect(page.getByTestId('cargo-new').getByTestId('container-name')).toHaveValue('Basen')
  expect(await onTop(page.getByTestId('cargo-new').getByTestId('container-name'))).toBe(true)

  await page.waitForTimeout(1500)
  expect(transactions().length).toBe(before)
})

test('T2: aplikacja uruchomiona adresem – wpis otwiera się, gdy budżet jest wczytany; bez folderu nie wyskakuje po logowaniu', async ({ page }) => {
  await page.clock.install({ time: warsawAt(today, '12:00') })
  await page.addInitScript((cfg) => {
    window.__FI_PHONE_TEST__ = cfg
  }, { ...config(), launchUrl: 'financialintel://wpis' })
  // The first start: no sign-in yet. The entry asked for a while ago does not come out over the window opened for the first time.
  await page.goto(`${srv.url}/index.html`)
  await expect(page.getByTestId('phone-client-id')).toBeVisible()
  await page.clock.fastForward(61_000)
  await signIn(page)
  const sheet = sheetOf(page)
  await page.waitForTimeout(700)
  await expect(sheet).not.toHaveAttribute('data-open', '1')

  // Signed in: the start by the address ends in the entry, the cursor in the amount.
  const before = transactions().length
  await page.reload()
  await expect(sheet).toHaveAttribute('data-open', '1')
  await expect(sheet.getByTestId('quick-amount')).toBeFocused()
  await page.keyboard.type('7')
  await sheet.getByTestId('quick-counterparty').fill('Kiosk')
  await expect(sheet.getByTestId('quick-save')).toBeEnabled()
  expect(transactions().length).toBe(before)
})

test('T2: dotknięcie wieczornego przypomnienia – wpis z pustą godziną, „Przypomnij za 30 min” nad kwotą planuje je od razu', async ({ page }) => {
  await connect(page, warsawAt(today, '21:05'))
  await expect.poll(async () => (await planned(page)).filter((n) => n.key.startsWith('evening:')).map((n) => n.tag)).toContain(`evening:${addDays(today, 1)}`)
  const sheet = sheetOf(page)
  // The bar's „Dopisz” is the same entry: the day's, without an hour.
  await page.getByTestId('phone-nav-operations').click()
  await page.getByTestId('evening-quick').click()
  await expect(sheet).toHaveAttribute('data-open', '1')
  await expect(sheet.getByTestId('quick-snooze')).toBeVisible()
  await sheet.getByTestId('quick-close').click()
  await expect(sheet).not.toHaveAttribute('data-open', '1')

  await tapNotice(page, `evening:${today}`)
  await expect(sheet).toHaveAttribute('data-open', '1')
  const [amount, snooze] = [sheet.getByTestId('quick-amount'), sheet.getByTestId('quick-snooze')]
  await expect(amount).toBeFocused()
  await expect(snooze).toHaveText('Przypomnij za 30 min')
  const [s, a] = [(await snooze.boundingBox())!, (await amount.boundingBox())!]
  expect(s.y + s.height).toBeLessThanOrEqual(a.y)
  expect(s.height).toBeGreaterThanOrEqual(44)
  // No hour: nobody knows when the purchase of the day was.
  await sheet.getByTestId('quick-more').tap()
  await expect(sheet.getByTestId('quick-time')).toHaveValue('')

  // Put off with an amount typed: said, closed, planned in iOS for the time it said.
  await amount.fill('23')
  await snooze.tap()
  await expect(sheet.getByTestId('quick-entry')).toContainText('Przypomnę o 21:3')
  await expect(sheet).not.toHaveAttribute('data-open', '1')
  await expect.poll(async () => (await planned(page)).filter((n) => n.tag === `evening:${today}`).map((n) => warsawNow(new Date(n.at)).time), { timeout: 5_000 }).toEqual([expect.stringMatching(/^21:3\d$/)])
  await expect(page.getByTestId('evening-report')).toHaveCount(0)

  // The reminder comes: the draft is still there.
  await page.clock.fastForward('31:00')
  await tapNotice(page, `evening:${today}`)
  await expect(sheet).toHaveAttribute('data-open', '1')
  await expect(amount).toHaveValue('23,00')
  await sheet.getByTestId('quick-counterparty').fill('Kiosk')
  await pickCategory(sheet, 'quick-category', GROCERIES)
  await sheet.getByTestId('quick-save').tap()
  await expect(sheet).not.toHaveAttribute('data-open', '1')
  const kiosk = () => transactions().map((f) => JSON.parse(srv.drive.read(`${FOLDER}/${f}`)!) as Record<string, unknown>).filter((t) => t.counterparty === 'Kiosk')
  await expect.poll(() => kiosk().map((t) => [t.amount, t.date, t.time ?? null]), { timeout: 20_000 }).toEqual([[-zl(23), today, null]])

  // The day has its expense: the entry opened by an old notification has nothing to put off.
  await tapNotice(page, `evening:${today}`)
  await expect(sheet).toHaveAttribute('data-open', '1')
  await expect(snooze).toHaveCount(0)
})

test('T2: powiadomienie z wczorajszego wieczoru dotknięte po północy – wpis na wczoraj, bez godziny i bez przypominania', async ({ page }) => {
  await connect(page, warsawAt(today, '00:20'))
  await tapNotice(page, `evening:${addDays(today, -1)}`)
  const sheet = sheetOf(page)
  await expect(sheet).toHaveAttribute('data-open', '1')
  await expect(sheet.getByTestId('quick-snooze')).toHaveCount(0)
  await sheet.getByTestId('quick-more').tap()
  await expect(sheet.getByTestId('quick-time')).toHaveValue('')
  await sheet.getByTestId('quick-amount').fill('9')
  await sheet.getByTestId('quick-counterparty').fill('Kiosk')
  await pickCategory(sheet, 'quick-category', GROCERIES)
  await sheet.getByTestId('quick-save').tap()
  await expect.poll(() => transactions().map((f) => JSON.parse(srv.drive.read(`${FOLDER}/${f}`)!) as Record<string, unknown>).filter((t) => t.counterparty === 'Kiosk').map((t) => [t.date, t.time ?? null]), { timeout: 20_000 }).toEqual([[addDays(today, -1), null]])
})

test.describe('375×667', () => {
  // The screen too (T849): an iPhone SE's.
  test.use({ viewport: { width: 375, height: 667 }, screen: { width: 375, height: 667 } })

  test('T3: „Ze zrzutu ekranu” pod „+” – zdjęcie, lista, „Dodaj” na dole ekranu; szkic wpisu i niedodana lista zostają', async ({ page }) => {
    test.setTimeout(300_000)
    await connect(page)
    await page.getByTestId('phone-nav-quick').click()
    const sheet = sheetOf(page)
    await expect(sheet).toHaveAttribute('data-open', '1')
    await page.keyboard.type('15')
    const shot = sheet.getByTestId('quick-screenshot')
    await expect(shot).toHaveText('Ze zrzutu ekranu')
    expect(await smallTargets(page, '[data-testid="quick-bar"]')).toEqual([])
    const chooser = page.waitForEvent('filechooser')
    await shot.click()
    await (await chooser).setFiles(IMAGE)
    await expect(sheet).not.toHaveAttribute('data-open', '1')
    await expect(page.getByTestId('phone-screenshot')).toBeVisible()
    await expect(page.getByTestId('screen-review')).toBeVisible(READ)

    // The list is longer than the screen: „Dodaj” is at its bottom at once, on top of the list, and stays there scrolled.
    const add = page.getByTestId('phone-screenshot-add')
    await expect(add).toBeEnabled()
    const list = page.getByTestId('screen-row')
    await expect(list.last()).not.toBeInViewport()
    for (const at of [0, 300, 100_000]) {
      await add.evaluate((el, top) => {
        let box: HTMLElement | null = el as HTMLElement
        while (box && !(box.scrollHeight > box.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(box).overflowY))) box = box.parentElement
        box!.scrollTop = top
      }, at)
      await expect(add).toBeInViewport({ ratio: 1 })
      expect(await onTop(add)).toBe(true)
    }
    // At the list's end nothing is left under the bar: „Odrzuć” is over it.
    expect(await onTop(page.getByTestId('screen-discard'))).toBe(true)
    expect(await smallTargets(page, '[data-testid="phone-screenshot"]')).toEqual([])

    // Another image asked for: the list not added yet is shown first, said why – in sight though the list was scrolled down; the
    // entry's draft is where it was.
    await page.getByTestId('phone-nav-quick').click()
    await expect(sheet.getByTestId('quick-amount')).toHaveValue('15,00')
    await shot.click()
    await expect(sheet).not.toHaveAttribute('data-open', '1')
    await expect(page.getByTestId('phone-screenshot-earlier')).toHaveText('Ta lista z poprzedniego zrzutu nie jest jeszcze dodana. Dodaj ją albo odrzuć – potem wybierzesz nowy zrzut.')
    await expect(page.getByTestId('phone-screenshot-earlier')).toBeInViewport({ ratio: 1 })
    await expect(list).toHaveCount(6)
    const before = transactions().length
    await add.click()
    await expect(page.getByTestId('phone-screenshot-added-text')).toHaveText('Dodano 4 operacje z konta Portfel XTB.')
    await expect.poll(() => transactions().length, { timeout: 20_000 }).toBe(before + 4)
    await page.getByTestId('phone-nav-quick').click()
    await expect(sheet.getByTestId('quick-amount')).toHaveValue('15,00')
    await sheet.getByTestId('quick-close').click()
    // The next image's list is not the earlier one.
    await page.getByTestId('phone-screenshot-input').setInputFiles(IMAGE)
    await expect(page.getByTestId('screen-review')).toBeVisible(READ)
    await expect(page.getByTestId('phone-screenshot-earlier')).toHaveCount(0)
  })
})

test('T2, T4: instrukcje w „Telefon” – kroki po dotknięciu, adres skopiowany jednym dotknięciem', async ({ page, context, browserName }) => {
  if (browserName === 'chromium') await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await connect(page)
  await page.getByTestId('phone-nav-more').click()
  await page.getByTestId('phone-nav-settings').click()
  const [entry, signature] = [page.getByTestId('phone-entry-guide'), page.getByTestId('phone-signature-guide')]
  await expect(page.getByTestId('phone-entry-address')).toHaveText('financialintel://wpis')
  await page.getByTestId('phone-entry-copy').tap()
  await expect(page.getByTestId('toast').filter({ hasText: 'Skopiowano adres.' })).toBeVisible()
  if (browserName === 'chromium') expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('financialintel://wpis')

  for (const id of ['phone-entry-shortcut', 'phone-entry-lock', 'phone-entry-action', 'phone-entry-back', 'phone-signature-auto', 'phone-signature-notify', 'phone-signature-needs']) {
    const head = page.getByTestId(id)
    const steps = page.getByTestId(`${id}-steps`)
    await expect(steps, id).toBeHidden()
    // The page scrolls the next heading under the last tap: not a double tap's second one (`lib/clickEcho.ts`).
    await page.waitForTimeout(500)
    await head.tap()
    await expect(steps, id).toBeVisible()
    await expect(head).toHaveAttribute('aria-expanded', 'true')
  }
  for (const guide of [entry, signature]) {
    expect(await guide.innerText()).not.toMatch(NO_KEYS)
    expect(await guide.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true)
  }
  expect(await smallTargets(page, '[data-testid="phone-entry-guide"], [data-testid="phone-signature-guide"]')).toEqual([])
  await expect(signature).toContainText('Refresh All Apps')
  // No day of the signature's end: the app does not know it.
  expect(await signature.innerText()).not.toMatch(/ważny do/i)
})

/** The buttons in sight whose content is a single icon or sign, with the icon more than 1.5 px off the button's middle. */
const offCentre = (page: Page) =>
  page.evaluate(() => {
    const out: string[] = []
    for (const el of document.querySelectorAll<HTMLElement>('button')) {
      const box = el.getBoundingClientRect()
      if (!box.width || !box.height || getComputedStyle(el).visibility === 'hidden') continue
      const text = (el.textContent ?? '').trim()
      const icons = el.querySelectorAll('svg')
      if (icons.length + (text ? 1 : 0) !== 1 || text.length > 2) continue
      let ink: DOMRect
      if (icons.length) ink = icons[0]!.getBoundingClientRect()
      else {
        const range = document.createRange()
        range.selectNodeContents(el)
        ink = range.getBoundingClientRect()
      }
      const dx = ink.x + ink.width / 2 - (box.x + box.width / 2)
      const dy = ink.y + ink.height / 2 - (box.y + box.height / 2)
      if (Math.abs(dx) > 1.5 || Math.abs(dy) > 1.5) out.push(`${el.getAttribute('data-testid') ?? el.getAttribute('aria-label') ?? el.outerHTML.slice(0, 80)}: ${dx.toFixed(1)}, ${dy.toFixed(1)}`)
    }
    return out
  })

test('przyciski z samą ikoną (kosz, „×”, ‹ ›): ikona na środku', async ({ page }) => {
  // One of today: in Operacje on the first days of a month too.
  seed(0)
  await connect(page)
  const off: Record<string, string[]> = {}
  const look = async (where: string) => {
    const list = await offCentre(page)
    if (list.length) off[where] = list
  }
  await look('Pulpit')
  await page.getByTestId('phone-nav-month').click()
  await expect(page.getByTestId('page-month')).toBeVisible()
  await look('Plan')
  await page.getByTestId('phone-nav-starmap').click()
  await look('Cele')
  // The fee's sheet: its bin, and „×” of its question.
  await page.getByTestId('phone-nav-more').click()
  await page.getByTestId('phone-more-cargo').click()
  await page.locator('[data-testid="cargo-row"][data-name="Czynsz"]').first().click()
  const editor = page.getByTestId('cargo-editor')
  await expect(editor.getByTestId('container-delete')).toBeVisible()
  await look('Stałe koszty – opłata')
  await editor.getByTestId('container-delete').click()
  await expect(editor.getByTestId('container-delete-ask')).toBeVisible()
  await look('Stałe koszty – pytanie')
  await page.getByTestId('cargo-editor-close').click()
  // An operation divided: the „×” of its parts.
  await page.getByTestId('phone-nav-operations').click()
  await page.getByTestId('operation-row').first().click()
  await expect(page.getByTestId('phone-operation')).toBeVisible()
  await look('Operacja')
  await page.getByTestId('phone-nav-more').click()
  await page.getByTestId('phone-more-budget-settings').click()
  for (const tab of await page.getByTestId('page-settings').getByRole('tab').all()) {
    await tab.click()
    await look(`Ustawienia – ${await tab.innerText()}`)
  }
  await page.getByTestId('phone-nav-quick').click()
  await expect(sheetOf(page)).toHaveAttribute('data-open', '1')
  await look('Szybki wpis')
  expect(off).toEqual({})
})
