import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test, type Locator, type Page } from '@playwright/test'
import { addDays, warsawNow } from '../../src/shared/calc/dates'
import { launch, quickWindow } from './app'
import { records } from './files'
import { closeDetails, moreFields, splitOperation, splitQuick } from './forms'
import { seedFolder, seedId, zl } from './seed'

// 1.29.0 (D167), the logic of the quick entry and of a new operation: the amount entered whole selected (a click too), the
// category and the account of the shop (D1), the rest of a receipt in its first part (D2), the night (P1), „Plan czy
// impuls?” of unusual purchases (P3), and the defects of the old window.
const MBANK = '01KDEFACC00000000000000001'
const WALLET = '01KDEFACC00000000000000002'
const GROCERIES = '01KDEFCAT00000000000000101'
const EATING_OUT = '01KDEFCAT00000000000000102'
const FUEL = '01KDEFCAT00000000000000301'
const FUN = '01KDEFCAT00000000000000600'

type Op = { id: string; date: string; time: string | null; amount: number; accountId: string; categoryId: string | null; counterparty: string; note: string; tags?: string[]; memberId: string | null; impulse: string | null; logNote: string; splits: Array<{ amount: number; categoryId: string | null }> }
const operations = async (dataDir: string) => (await records(dataDir, 'transactions')) as unknown as Op[]
const saved = async (dataDir: string, counterparty: string) => (await operations(dataDir)).filter((t) => t.counterparty === counterparty)

const { date: today, month } = warsawNow()
const bank = (counterparty: string, key: string) => ({ format: 'mbank', key, description: counterparty, counterparty, operation: 'ZAKUP PRZY UŻYCIU KARTY', category: '', pending: false, importedAt: '2026-01-01T00:00:00.000Z' })

/** Żabka paid with the wallet (six times – a shop known well, 40 zł each), Orlen from mBank last, a fridge for 480 zł. */
function seed(over: { quiet?: { from: string; to: string }; time?: string | null } = {}): string {
  const dataDir = join(mkdtempSync(join(tmpdir(), 'fi-d167-')), 'FinancialIntel')
  const op = (daysAgo: number, amount: number, counterparty: string, categoryId: string, more: Record<string, unknown> = {}) => ({ id: seedId(), date: addDays(today, -daysAgo), accountId: MBANK, amount: -zl(amount), counterparty, categoryId, ...more })
  seedFolder(dataDir, {
    // No quiet hours unless a test is about them: the suite may run at night.
    settings: (s) => ({ ...s, budget: { ...s.budget, start: `${month}-01` }, orders: { ...s.orders, impulseThreshold: zl(200), quietHours: over.quiet ?? { from: '00:00', to: '00:00' } } }),
    records: {
      balances: [{ date: `${month}-01`, accountId: MBANK, kind: 'opening', amount: zl(20000) }],
      transactions: [
        ...[20, 17, 14, 11, 8, 5].map((d) => op(d, 40, 'Żabka', GROCERIES, { accountId: WALLET, bank: bank('ZABKA Z1234 WARSZAWA', `k${d}`) })),
        op(4, 200, 'Orlen', FUEL),
        op(3, 480, 'Kebab Roma', EATING_OUT, { createdAt: new Date(Date.now() - 60_000).toISOString() })
      ]
    }
  })
  return dataDir
}

const visible = (app: Awaited<ReturnType<typeof launch>>['app']) => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().filter((w) => w.isVisible()).length)
const selection = (field: Locator) => field.evaluate((el) => [(el as unknown as { selectionStart: number }).selectionStart, (el as unknown as { selectionEnd: number }).selectionEnd])
/** A new opening of the window with nothing kept from the last one. */
async function openQuick(app: Awaited<ReturnType<typeof launch>>['app'], page: Page): Promise<Page> {
  await expect.poll(() => visible(app)).toBe(1)
  return quickWindow(app, page)
}

test('pole kwoty: klik w podświetloną kwotę nadal ją zastępuje, drugi klik stawia kursor – szybki wpis, edytor, część paragonu (D167; „Oddał(a) gotówką…” – z13-settlements)', async () => {
  const { app, page, errors } = await launch({ dataDir: seed() })
  try {
    await expect(page.getByTestId('page-bridge')).toBeVisible()
    const quick = await quickWindow(app, page)
    const amount = quick.getByTestId('quick-amount')
    // „Powtórz ostatni”: the amount is in, selected – and the user clicks it before typing the new one (480 → 4 800 before).
    await quick.getByTestId('quick-repeat').click()
    await expect(amount).toHaveValue('480,00')
    await expect(amount).toBeFocused()
    await amount.click()
    expect(await selection(amount)).toEqual([0, 6])
    await quick.keyboard.type('50')
    await expect(amount).toHaveValue('50')
    // Left and entered with a click: whole selected; the second click sets the cursor, digits go in there.
    await amount.press('Tab')
    await expect(amount).toHaveValue('50,00')
    await amount.click()
    expect(await selection(amount)).toEqual([0, 5])
    await amount.click({ position: { x: 126, y: 16 } })
    const at = await selection(amount)
    expect(at[0]).toBe(at[1])
    // Typed in: a click corrects a digit, nothing is selected again.
    await quick.keyboard.press('End')
    await quick.keyboard.type('5')
    await amount.click()
    expect((await selection(amount))[0]).toBe((await selection(amount))[1])
    await amount.press('Escape')

    // The editor of an operation: its amount, a part of a receipt.
    await page.keyboard.press('Control+2')
    await page.keyboard.press('Control+n')
    const operation = page.getByTestId('operation-amount')
    await operation.fill('86,40')
    await operation.press('Tab')
    await operation.click()
    expect(await selection(operation)).toEqual([0, 5])
    await page.keyboard.type('90')
    await expect(operation).toHaveValue('90')
    await operation.press('Tab')
    await splitOperation(page, 'categories')
    const first = page.getByTestId('split-amount').first()
    await first.click()
    expect(await selection(first)).toEqual([0, 5])
    await page.keyboard.type('70')
    await expect(first).toHaveValue('70')
    await first.press('Tab')
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

/** The app on the seeded budget with the quick entry open. */
async function withQuick(run: (o: { app: Awaited<ReturnType<typeof launch>>['app']; page: Page; dataDir: string; quick: Page }) => Promise<void>, over: Parameters<typeof seed>[0] = {}): Promise<void> {
  const { app, page, dataDir, errors } = await launch({ dataDir: seed(over) })
  try {
    await expect(page.getByTestId('page-bridge')).toBeVisible()
    await run({ app, page, dataDir, quick: await quickWindow(app, page) })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
}

test('kategoria i konto za sklepem: pierwsze zgadnięcie nie zostaje („uber” → „uber eats”), nieznany sklep – puste, ręczny wybór zostaje', () =>
  withQuick(async ({ quick }) => {
    const category = quick.getByTestId('quick-category')
    const account = quick.getByTestId('quick-account')
    const name = quick.getByTestId('quick-counterparty')
    const base = await account.inputValue()
    await quick.keyboard.type('30')
    await quick.keyboard.press('Tab')
    await quick.keyboard.type('uber')
    await expect(category).toHaveAttribute('data-value', FUN)
    await quick.keyboard.type(' eats')
    await expect(category).toHaveAttribute('data-value', EATING_OUT)
    await expect(quick.getByTestId('quick-category-source')).toHaveText('ze słownika')
    await expect(quick.getByTestId('quick-account-source')).toHaveCount(0)
    // A shop of the history (its bank's name): the category and the account as last time.
    await name.fill('żabka')
    await expect(category).toHaveAttribute('data-value', GROCERIES)
    await expect(account).toHaveValue(WALLET)
    await expect(quick.getByTestId('quick-category-source')).toHaveText('jak ostatnio')
    await expect(quick.getByTestId('quick-account-source')).toHaveText('jak ostatnio')
    // An unknown one: no category, the account the entry began on.
    await name.fill('Kwiaty u Basi')
    await expect(category).toHaveAttribute('data-value', '')
    await expect(account).toHaveValue(base)
    // Chosen by hand: it stays with every other shop.
    await account.selectOption(MBANK)
    await category.fill('paliw')
    await category.press('Enter')
    await name.fill('żabka')
    await expect(category).toHaveAttribute('data-value', FUEL)
    await expect(account).toHaveValue(MBANK)
    await expect(quick.getByTestId('quick-category-source')).toHaveCount(0)
    await expect(quick.getByTestId('quick-officer')).toHaveText('podpowiedź: Jedzenie · zakupy spożywcze')
  }))

test('Enter po kategorii z listy zapisuje – nie otwiera listy drugi raz', () =>
  withQuick(async ({ dataDir, quick }) => {
    await quick.keyboard.type('30')
    await quick.keyboard.press('Tab')
    await quick.keyboard.type('Myjnia')
    await quick.keyboard.press('Tab')
    await quick.keyboard.type('paliw')
    await quick.keyboard.press('Enter')
    await expect(quick.getByTestId('quick-category')).toHaveAttribute('data-value', FUEL)
    await expect(quick.getByTestId('quick-category-list')).toHaveCount(0)
    await quick.keyboard.press('Enter')
    await expect.poll(async () => (await saved(dataDir, 'Myjnia')).map((t) => [t.amount, t.categoryId])).toEqual([[-zl(30), FUEL]])
  }))

test('szkic po Esc oddany innemu sklepowi („castorama” → „żabka”): kategoria, notatka i tagi pierwszego znikają, ze słowem', () =>
  withQuick(async ({ app, page, dataDir, quick: first }) => {
    await first.keyboard.type('55')
    await first.keyboard.press('Tab')
    await first.keyboard.type('castorama')
    await expect(first.getByTestId('quick-category')).not.toHaveAttribute('data-value', '')
    await moreFields(first)
    await first.getByTestId('quick-note').fill('farba')
    await first.getByTestId('quick-tags').getByRole('combobox').or(first.getByTestId('quick-tags').getByRole('textbox')).first().fill('remont')
    await first.keyboard.press('Tab')
    await first.keyboard.press('Escape')
    const quick = await openQuick(app, page)
    await expect(quick.getByTestId('quick-restored')).toBeVisible()
    await expect(quick.getByTestId('quick-amount')).toHaveValue('55,00')
    await moreFields(quick)
    await expect(quick.getByTestId('quick-tags')).toContainText('remont')
    await quick.getByTestId('quick-counterparty').fill('żabka')
    await expect(quick.getByTestId('quick-category')).toHaveAttribute('data-value', GROCERIES)
    await quick.getByTestId('quick-counterparty').press('Tab')
    await expect(quick.getByTestId('quick-note')).toHaveValue('')
    await expect(quick.getByTestId('quick-tags')).not.toContainText('remont')
    await expect(quick.getByTestId('quick-message')).toHaveText('Inny sklep niż w szkicu – usunięte ze szkicu: notatka, tagi.')
    await expect(quick.getByTestId('quick-restored')).toHaveCount(0)
    await quick.keyboard.press('Enter')
    await expect.poll(async () => (await saved(dataDir, 'żabka')).map((t) => [t.categoryId, t.accountId, t.note, t.tags ?? []])).toEqual([[GROCERIES, WALLET, '', []]])
  }))

test('kafle: sklep, którego wpisy połączył import, zostaje pierwszym kaflem – raz, najczęstsze pierwsze', () =>
  withQuick(async ({ quick }) => {
    // Six purchases joined with the bank's rows.
    const tiles = quick.getByTestId('quick-template')
    await expect(tiles.first()).toHaveAttribute('data-name', 'Żabka')
    expect(await tiles.evaluateAll((all) => all.map((x) => x.getAttribute('data-name')))).toEqual(['Żabka', 'Kebab Roma', 'Orlen'])
    await tiles.first().click()
    await expect(quick.getByTestId('quick-counterparty')).toHaveValue('Żabka')
    await expect(quick.getByTestId('quick-account')).toHaveValue(WALLET)
    await expect(quick.getByTestId('quick-category')).toHaveAttribute('data-value', GROCERIES)
    await expect(quick.getByTestId('quick-amount')).toHaveValue('')
  }))

test('cyfra wpisana w chwili kliknięcia kafla nie ginie: kursor jest w kwocie jeszcze w tym kliknięciu', () =>
  withQuick(async ({ quick }) => {
    const focused = await quick
      .getByTestId('quick-template')
      .first()
      .evaluate((el) => {
        const doc = el.ownerDocument
        ;(doc.activeElement as unknown as { blur(): void }).blur()
        ;(el as unknown as { click(): void }).click()
        return doc.activeElement?.getAttribute('data-testid')
      })
    expect(focused).toBe('quick-amount')
    await quick.keyboard.type('12')
    await expect(quick.getByTestId('quick-amount')).toHaveValue('12')
  }))

test('„Wpływ” / „Za: Dom” w trakcie wpisywania kwoty nie zabiera kursora; z innego pola – kursor zostaje przy wyborze', () =>
  withQuick(async ({ quick }) => {
    const amount = quick.getByTestId('quick-amount')
    await quick.keyboard.type('12')
    for (const kind of ['Wpływ', 'Za: Dom', 'Wydatek']) {
      await quick.getByRole('radio', { name: kind }).click()
      await expect(quick.getByRole('radio', { name: kind })).toHaveAttribute('aria-checked', 'true')
      await expect(amount).toBeFocused()
      await expect(amount).toHaveValue('12,00')
    }
    await quick.getByTestId('quick-counterparty').click()
    await quick.getByRole('radio', { name: 'Wpływ' }).click()
    await expect(amount).not.toBeFocused()
  }))

test('przełącznik rodzaju w długim formularzu zostaje pełnej wysokości (był ściśnięty do 2 px)', () =>
  withQuick(
    async ({ quick }) => {
      await quick.keyboard.type('250')
      // A receipt of three parts, „Plan czy impuls?”, the night's question.
      await splitQuick(quick, 'categories')
      await quick.getByRole('button', { name: '+ część' }).click()
      await moreFields(quick)
      await quick.getByTestId('quick-time').fill('23:40')
      await quick.getByTestId('quick-time').press('Tab')
      await expect(quick.getByTestId('quick-log-note')).toBeVisible()
      for (const kind of ['Wydatek', 'Wpływ', 'Za: Dom']) expect((await quick.getByRole('radio', { name: kind }).boundingBox())!.height).toBeGreaterThanOrEqual(24)
      const group = (await quick.getByRole('radiogroup', { name: 'Rodzaj' }).boundingBox())!
      expect(group.height).toBeGreaterThanOrEqual(24)
    },
    { quiet: { from: '23:00', to: '05:00' } }
  ))

test('podział na kategorie: kursor w drugiej części, pierwsza to „reszta”, wpisana ręcznie zostaje – szybki wpis i edytor', async () => {
  const { app, page, dataDir, errors } = await launch({ dataDir: seed() })
  try {
    await expect(page.getByTestId('page-bridge')).toBeVisible()
    let quick = await quickWindow(app, page)
    const part = (n: number) => quick.getByLabel(`Część ${n}`)
    await quick.keyboard.type('86,40')
    await quick.keyboard.press('Tab')
    await quick.keyboard.type('Lidl')
    await splitQuick(quick, 'categories')
    await expect(part(2)).toBeFocused()
    await expect(part(1)).toHaveValue('86,40')
    await expect(quick.getByTestId('split-rest-mark')).toHaveText('reszta')
    // The rest follows the digits typed, before the field is left.
    await quick.keyboard.type('23,90')
    await expect(part(1)).toHaveValue('62,50')
    // A third part: the cursor in it, the rest again – and after the total has changed.
    await quick.getByRole('button', { name: '+ część' }).click()
    await expect(part(3)).toBeFocused()
    await expect(part(2)).toHaveValue('23,90')
    await quick.keyboard.type('10')
    await expect(part(1)).toHaveValue('52,50')
    await quick.getByTestId('quick-amount').click()
    await quick.keyboard.type('100')
    await quick.keyboard.press('Tab')
    await expect(part(1)).toHaveValue('66,10')
    // The first part has the category of the shop.
    await quick.getByTestId('quick-counterparty').press('Enter')
    await expect.poll(async () => (await saved(dataDir, 'Lidl')).map((t) => [t.amount, t.splits.map((s) => [s.amount, s.categoryId])])).toEqual([[-zl(100), [[-zl(66.1), GROCERIES], [-zl(23.9), null], [-zl(10), null]]]])

    // „reszta” never covers the figures nor cuts them: beside the amount, under it at 1 000 zł and more.
    quick = await openQuick(app, page)
    await splitQuick(quick, 'categories')
    for (const [typed, shown] of [['999,99', /^999,99$/], ['9999,99', /^9\s999,99$/], ['12345,67', /^12\s345,67$/], ['123456,78', /^123\s456,78$/]] as const) {
      await quick.getByTestId('quick-amount').click()
      await quick.keyboard.type(typed)
      await quick.keyboard.press('Tab')
      await expect(part(1)).toHaveValue(shown)
      expect(await part(1).evaluate((el) => el.scrollWidth <= el.clientWidth), typed).toBe(true)
      await expect(quick.getByTestId('split-rest-mark')).toBeVisible()
    }
    await quick.getByRole('button', { name: 'bez podziału' }).click()
    await quick.getByTestId('quick-amount').fill('')
    await quick.getByTestId('quick-amount').press('Tab')
    await quick.getByTestId('quick-close').click()

    // Typed by hand it stays; the parts over the amount: the warning, no save.
    quick = await openQuick(app, page)
    await quick.keyboard.type('50')
    await splitQuick(quick, 'categories')
    await quick.keyboard.type('60')
    await expect(part(1)).toHaveValue('')
    await expect(quick.getByTestId('quick-split-left')).toHaveText('nierozdzielone: −10,00 zł')
    await quick.keyboard.press('Enter')
    await expect(quick.getByTestId('quick-message')).toHaveText('Części paragonu nie sumują się do kwoty.')
    await part(1).click()
    await quick.keyboard.type('20')
    await quick.keyboard.press('Tab')
    await expect(quick.getByTestId('split-rest-mark')).toHaveCount(0)
    await part(2).click()
    await quick.keyboard.type('5')
    await expect(part(1)).toHaveValue('20,00')
    await expect(quick.getByTestId('quick-split-left')).toHaveText('nierozdzielone: 25,00 zł')
    await quick.keyboard.press('Tab')
    await quick.getByRole('button', { name: 'bez podziału' }).click()
    // The very number of the rest typed by hand is an amount typed too.
    await splitQuick(quick, 'categories')
    await part(1).click()
    await quick.keyboard.type('50')
    await part(2).click()
    await expect(quick.getByTestId('split-rest-mark')).toHaveCount(0)
    await quick.keyboard.type('5')
    await expect(part(1)).toHaveValue('50,00')
    await quick.keyboard.press('Tab')
    await quick.getByRole('button', { name: 'bez podziału' }).click()
    await quick.getByTestId('quick-close').click()

    // The editor of a new operation: the same.
    await expect.poll(() => visible(app)).toBe(1)
    await page.keyboard.press('Control+2')
    await page.keyboard.press('Control+n')
    await page.getByTestId('operation-amount').fill('86,40')
    await page.getByTestId('operation-amount').press('Tab')
    await page.getByTestId('operation-counterparty').fill('Paragon')
    await splitOperation(page, 'categories')
    const line = (n: number) => page.getByTestId('split-amount').nth(n - 1)
    await expect(line(2)).toBeFocused()
    await page.keyboard.type('23,90')
    await expect(line(1)).toHaveValue('62,50')
    await expect(page.getByTestId('split-rest-mark')).toHaveText('reszta')
    await page.getByTestId('split-add').click()
    await expect(line(3)).toBeFocused()
    await page.keyboard.type('10')
    await expect(line(1)).toHaveValue('52,50')
    await page.keyboard.press('Enter')
    await expect.poll(async () => (await saved(dataDir, 'Paragon')).map((t) => t.splits.map((s) => s.amount))).toEqual([[-zl(52.5), -zl(23.9), -zl(10)]])
    await page.getByTestId('operation-amount').click()
    await page.keyboard.type('100')
    await page.keyboard.press('Enter')
    await expect.poll(async () => (await saved(dataDir, 'Paragon')).map((t) => t.splits.map((s) => s.amount))).toEqual([[-zl(66.1), -zl(23.9), -zl(10)]])
    // By hand: it stays, the rest is said beside.
    await line(1).click()
    await page.keyboard.type('60')
    await page.keyboard.press('Tab')
    await expect(page.getByTestId('split-rest-mark')).toHaveCount(0)
    await line(2).click()
    await page.keyboard.type('30')
    await page.keyboard.press('Tab')
    await expect(line(1)).toHaveValue('60,00')
    await expect.poll(async () => (await saved(dataDir, 'Paragon')).map((t) => t.splits.map((s) => s.amount))).toEqual([[-zl(60), -zl(30), -zl(10)]])
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('noc: pusta godzina i zapis bez pytania; godzina wpisana ręcznie w ciszy nocnej pyta tymi samymi słowami w szybkim wpisie i w edytorze', async () => {
  const dataDir = seed({ quiet: { from: '23:00', to: '05:00' } })
  const { app, page, errors } = await launch({ dataDir })
  try {
    // 23:30 of today for both windows (Europe/Warsaw, the app's day).
    const night = new Date(Date.now())
    const offset = Number(warsawNow().time.slice(0, 2)) * 60 + Number(warsawNow().time.slice(3))
    night.setMinutes(night.getMinutes() + (23 * 60 + 30 - offset))
    await page.clock.setFixedTime(night)
    await expect(page.getByTestId('page-bridge')).toBeVisible()
    let quick = await quickWindow(app, page)
    await moreFields(quick)
    await expect(quick.getByTestId('quick-time')).toHaveValue('')
    await quick.getByTestId('quick-amount').click()
    await quick.keyboard.type('42,50')
    await quick.keyboard.press('Tab')
    await quick.keyboard.type('Zakupy z dnia')
    await expect(quick.getByTestId('quick-log')).toHaveCount(0)
    await quick.keyboard.press('Enter')
    await expect.poll(async () => (await saved(dataDir, 'Zakupy z dnia')).map((t) => [t.date, t.time, t.logNote])).toEqual([[today, null, '']])

    quick = await openQuick(app, page)
    await quick.keyboard.type('80')
    await quick.keyboard.press('Tab')
    await quick.keyboard.type('Apteka nocna')
    await quick.getByTestId('quick-time').fill('23:10')
    await quick.keyboard.press('Enter')
    await expect(quick.getByTestId('quick-message')).toHaveText('Cisza nocna: potwierdź zakup i wpisz krótko, dlaczego teraz.')
    await expect(quick.getByTestId('quick-log-note')).toHaveAttribute('placeholder', 'Zakup w ciszy nocnej – dlaczego teraz?')
    await quick.getByTestId('quick-log-note').fill('gorączka')
    await quick.getByTestId('quick-night-ok').check()
    // A series: the next one says its own hour – none again.
    await quick.keyboard.press('Control+Enter')
    await expect(quick.getByTestId('quick-series')).toContainText('Dopisano: 1')
    await expect(quick.getByTestId('quick-time')).toHaveValue('')
    await quick.keyboard.press('Escape')
    await expect.poll(async () => (await saved(dataDir, 'Apteka nocna')).map((t) => [t.time, t.logNote])).toEqual([['23:10', 'gorączka']])

    await page.keyboard.press('Control+2')
    await page.keyboard.press('Control+n')
    await expect(page.getByTestId('operation-time')).toHaveValue('')
    await expect(page.getByTestId('operation-log')).toHaveCount(0)
    await page.getByTestId('operation-amount').fill('15')
    await page.getByTestId('operation-amount').press('Tab')
    await page.getByTestId('operation-time').fill('23:10')
    await page.getByTestId('operation-time').press('Tab')
    await expect(page.getByTestId('operation-log')).toHaveAttribute('placeholder', 'Zakup w ciszy nocnej – dlaczego teraz?')
    await expect(page.getByTestId('operation-night-confirm')).toContainText('Cisza nocna (23:00–05:00): potwierdź zakup')
    await page.getByTestId('operation-night-clear').click()
    await expect(page.getByTestId('operation-log')).toHaveCount(0)
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('„Plan czy impuls?” tylko przy nietypowym zakupie – szybki wpis, edytor, lista; bez pola „skąd ten zakup?”', async () => {
  const { app, page, dataDir, errors } = await launch({ dataDir: seed() })
  try {
    await expect(page.getByTestId('page-bridge')).toBeVisible()
    let quick = await quickWindow(app, page)
    const question = () => quick.getByTestId('quick-impulse')
    // Known (6 purchases of 40 zł) and well above the usual: asked. Not while the shop is being named.
    await quick.keyboard.type('250')
    await quick.keyboard.press('Tab')
    await expect(question()).toHaveCount(0)
    // A shop of the history typed whole is saved as the history writes it.
    await quick.keyboard.type('żabka')
    await expect(question()).toBeVisible()
    await expect(quick.getByTestId('quick-log-note')).toHaveCount(0)
    await expect(quick.getByText('Notatka do zakupu')).toHaveCount(0)
    await quick.getByRole('radio', { name: 'plan' }).click()
    await quick.getByTestId('quick-save').click()
    await expect.poll(async () => (await saved(dataDir, 'Żabka')).filter((t) => t.amount === -zl(250)).map((t) => [t.amount, t.impulse, t.logNote])).toEqual([[-zl(250), 'plan', '']])
    // Below the threshold: never. A shop with fewer than five purchases a year: from the threshold.
    quick = await openQuick(app, page)
    await quick.keyboard.type('199')
    await quick.keyboard.press('Tab')
    await quick.keyboard.type('Nowy sklep')
    await quick.keyboard.press('Tab')
    await expect(question()).toHaveCount(0)
    await quick.getByTestId('quick-amount').click()
    await quick.keyboard.type('201')
    await quick.keyboard.press('Tab')
    await quick.keyboard.press('Tab')
    await expect(question()).toBeVisible()
    await quick.keyboard.press('Alt+i')
    await quick.keyboard.press('Enter')
    await expect.poll(async () => (await saved(dataDir, 'Nowy sklep')).map((t) => t.impulse)).toEqual(['impulse'])

    // The list: „?” at the unusual one alone; the editor – the buttons at every purchase from the threshold.
    await page.keyboard.press('Control+2')
    await expect(page.getByTestId('page-operations')).toBeVisible()
    await page.keyboard.press('Control+n')
    await page.getByTestId('operation-amount').fill('300')
    await page.getByTestId('operation-amount').press('Tab')
    await page.getByTestId('operation-counterparty').fill('Meble Testowe')
    await page.getByTestId('operation-counterparty').press('Enter')
    await expect(page.getByTestId('operation-asks')).toHaveText('nietypowy zakup od 200,00 zł')
    await expect(page.getByTestId('operation-log')).toHaveCount(0)
    await expect(page.getByPlaceholder('Krótko: skąd ten zakup?')).toHaveCount(0)
    await expect(page.getByTestId('operation-row-asks')).toHaveCount(3) // the fridge of 480 zł, Orlen of 200 zł, this one
    await closeDetails(page)
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
