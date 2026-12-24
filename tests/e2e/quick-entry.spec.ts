// The quick entry's short form (1.29.0 – W2 „Krótki”, P5, D6, A5): two purchases in 17 keys, a tile that saves at once, a
// name completed after three letters, a new shop's category, „wczoraj” and „Więcej pól”; „Popraw” and „Cofnij” of the entry
// just saved; „Nowa operacja” over every screen, „Pełny formularz”; „Tata oddaje …” in one click.
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { addDays, addMonths, warsawNow } from '../../src/shared/calc/dates'
import type { Settings, Transaction } from '../../src/shared/schema'
import { launch, quickWindow } from './app'
import { records } from './files'
import { seedFolder, zl } from './seed'

const MBANK = '01KDEFACC00000000000000001'
const WALLET = '01KDEFACC00000000000000002'
const GROCERIES = '01KDEFCAT00000000000000101'
const EATING_OUT = '01KDEFCAT00000000000000102'
const FUEL = '01KDEFCAT00000000000000301'
const OUTINGS = '01KDEFCAT00000000000000601'
const person = (n: number) => `01KDEFMEM0000000000000000${n}`
const TATA = person(7)
const { date: today, month } = warsawNow()
const start = `${addMonths(month, -1)}-01`

type Launched = Awaited<ReturnType<typeof launch>>
const saved = async (dir: string) => (await records(dir, 'transactions')) as unknown as Transaction[]
const last = async (dir: string, counterparty: string) => (await saved(dir)).filter((t) => t.counterparty === counterparty && t.date >= addDays(today, -1)).map((t) => [t.amount, t.categoryId, t.accountId])
const visible = (app: Launched['app']) => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().filter((w) => w.isVisible()).length)
const toastOf = (page: Page, text: string) => page.getByTestId('toast').filter({ hasText: text })

/** Żabka, Lidl and Biedronka bought at most (the tiles 1–3 of five); the members named, Tata owing 480 zł. */
function seed(members: string[] = ['Ola', 'Tata']): string {
  const dataDir = join(mkdtempSync(join(tmpdir(), 'fi-quick-entry-')), 'FinancialIntel')
  const shop = (counterparty: string, accountId: string, times: number, amount: number) =>
    Array.from({ length: times }, (_, i) => ({ date: addDays(today, -3 - i), accountId, amount: -zl(amount), categoryId: GROCERIES, counterparty }))
  const settings = (s: Settings): Settings => ({
    ...s,
    budget: { ...s.budget, start },
    // No quiet hours: the suite may run at night.
    orders: { ...s.orders, impulseThreshold: zl(200), quietHours: { from: '00:00', to: '00:00' } },
    household: {
      since: start,
      members: members.map((name, i) => ({ id: name === 'Tata' ? TATA : person(i + 1), name, bankNames: [], inflow: 'ask' as const, archived: false, via: null, opening: { owed: name === 'Tata' ? zl(480) : 0, deposit: 0 } }))
    }
  })
  seedFolder(dataDir, {
    settings,
    records: {
      balances: [{ date: start, accountId: MBANK, kind: 'opening', amount: zl(20000) }],
      transactions: [
        ...shop('Żabka', WALLET, 6, 14),
        ...shop('Lidl', MBANK, 5, 90),
        ...shop('Biedronka', MBANK, 4, 60),
        // Bought once each: the other categories of the last weeks.
        ...[EATING_OUT, FUEL, OUTINGS].map((categoryId, i) => ({ date: addDays(today, -5), accountId: MBANK, amount: -zl(20 + i), categoryId, counterparty: ['Bufet', 'Stacja paliw', 'Kino Testowe'][i] }))
      ]
    }
  })
  return dataDir
}

/** The app on the seeded budget; no error of the windows at the end. */
async function withApp(run: (o: Launched) => Promise<void>, dataDir = seed()): Promise<void> {
  const l = await launch({ dataDir })
  try {
    await expect(l.page.getByTestId('page-bridge')).toBeVisible()
    await run(l)
    expect(l.errors).toEqual([])
  } finally {
    await l.app.close()
  }
}

test('dwa zakupy w 17 uderzeniach: „86,40”, Alt+2, Ctrl+Enter; „14,50”, Tab, „żab”, Enter', () =>
  withApp(async ({ app, page, dataDir }) => {
    const quick = await quickWindow(app, page)
    let keys = 0
    const press = async (...all: string[]) => {
      for (const k of all) {
        // A Polish letter is no key of Playwright's: typed.
        await (k.length === 1 ? quick.keyboard.type(k) : quick.keyboard.press(k))
        keys++
      }
    }
    const tiles = quick.getByTestId('quick-template')
    expect(await tiles.evaluateAll((all) => all.map((x) => x.getAttribute('data-name')))).toEqual(['Żabka', 'Lidl', 'Biedronka', 'Kino Testowe', 'Stacja paliw'])
    await expect(quick.getByTestId('quick-template-key')).toHaveText(['1', '2', '3', '4', '5'])

    await press(...'86,40')
    await press('Alt+2')
    // The shop is in, nothing saved yet: Enter does it.
    await expect(quick.getByTestId('quick-counterparty')).toHaveValue('Lidl')
    await expect(tiles.nth(1)).toHaveClass(/border-accent/)
    await expect(quick.getByTestId('quick-amount')).toBeFocused()
    await press('Control+Enter')
    // Saved, the window waits for the next one – with the entry just saved in its footer.
    await expect(quick.getByTestId('quick-last')).toContainText('Ostatnio: Lidl 86,40 zł')
    await expect(quick.getByTestId('quick-series')).toContainText('Dopisano: 1')
    await expect(quick.getByTestId('quick-amount')).toBeFocused()
    await expect(quick.getByTestId('quick-amount')).toHaveValue('')

    await press(...'14,50')
    await press('Tab')
    const name = quick.getByTestId('quick-counterparty')
    await expect(name).toBeFocused()
    await press(...'żab')
    // Three letters: the whole name, its rest marked.
    await expect(name).toHaveValue('Żabka')
    await expect(name).toHaveAttribute('data-completed', '1')
    expect(await name.evaluate((el) => [(el as unknown as { selectionStart: number }).selectionStart, (el as unknown as { selectionEnd: number }).selectionEnd])).toEqual([3, 5])
    await press('Enter')
    expect(keys).toBe(17)
    await expect.poll(() => visible(app)).toBe(1)
    await expect.poll(() => last(dataDir, 'Lidl')).toEqual([[-zl(86.4), GROCERIES, MBANK]])
    await expect.poll(() => last(dataDir, 'Żabka')).toEqual([[-zl(14.5), GROCERIES, WALLET]])
  }))

test('dopisana reszta nazwy ustępuje dalszym literom i Backspace; wybór z listy zostaje, jak był', () =>
  withApp(async ({ app, page }) => {
    const quick = await quickWindow(app, page)
    const name = quick.getByTestId('quick-counterparty')
    await quick.keyboard.type('5')
    await quick.keyboard.press('Tab')
    await quick.keyboard.type('lid')
    await expect(name).toHaveValue('Lidl')
    await quick.keyboard.type('ka')
    await expect(name).toHaveValue('lidka')
    await expect(name).not.toHaveAttribute('data-completed', '1')
    for (let i = 0; i < 5; i++) await quick.keyboard.press('Backspace')
    await quick.keyboard.type('bie')
    await expect(name).toHaveValue('Biedronka')
    await quick.keyboard.press('Backspace')
    await expect(name).toHaveValue('bie')
    await quick.keyboard.press('ArrowDown')
    await expect(quick.getByTestId('quick-counterparty-option').first()).toHaveAttribute('data-active', '1')
    await quick.keyboard.press('Enter')
    await expect(name).toHaveValue('Biedronka')
    await expect(quick.getByTestId('quick-category')).toHaveAttribute('data-value', GROCERIES)
  }))

test('kafel z wpisaną kwotą zapisuje od razu; bez kwoty uzupełnia sklep i wraca do kwoty; nietypowy zakup najpierw do sprawdzenia', () =>
  withApp(async ({ app, page, dataDir }) => {
    let quick = await quickWindow(app, page)
    const tile = (name: string) => quick.locator(`[data-testid="quick-template"][data-name="${name}"]`)
    await quick.keyboard.type('52')
    await tile('Biedronka').click()
    await expect.poll(() => visible(app)).toBe(1)
    await expect.poll(() => last(dataDir, 'Biedronka')).toEqual([[-zl(52), GROCERIES, MBANK]])

    // Without an amount: the shop in, the cursor in the amount.
    quick = await quickWindow(app, page)
    await tile('Żabka').click()
    await expect(quick.getByTestId('quick-counterparty')).toHaveValue('Żabka')
    await expect(quick.getByTestId('quick-amount')).toBeFocused()
    // Five times the usual there and over the threshold: the question first, nothing saved by the tile.
    await quick.keyboard.type('450')
    await tile('Lidl').click()
    await expect(quick.getByTestId('quick-message')).toHaveText('Nietypowy zakup – zaznacz, czy był w planie, i zapisz.')
    await expect(quick.getByTestId('quick-impulse')).toBeVisible()
    await expect(quick.getByTestId('quick-counterparty')).toHaveValue('Lidl')
    expect(await last(dataDir, 'Lidl')).toEqual([])
    await quick.keyboard.press('Alt+p')
    await quick.keyboard.press('Enter')
    await expect.poll(async () => (await saved(dataDir)).filter((t) => t.amount === -zl(450)).map((t) => [t.counterparty, t.accountId, t.impulse])).toEqual([['Lidl', MBANK, 'plan']])
  }))

test('nowy sklep: cztery kategorie i „Inna…”; „wczoraj” wraca do pustego pola; „Więcej pól” pamięta to urządzenie', () =>
  withApp(async ({ app, page, dataDir }) => {
    let quick = await quickWindow(app, page)
    const amount = quick.getByTestId('quick-amount')
    // „wczoraj” with no amount yet: the cursor comes back to it.
    await quick.getByTestId('quick-yesterday').click()
    await expect(quick.getByTestId('quick-yesterday')).toHaveAttribute('aria-pressed', 'true')
    await expect(amount).toBeFocused()
    await quick.keyboard.type('38,50')
    await quick.getByTestId('quick-yesterday').click()
    await quick.getByTestId('quick-yesterday').click()
    // The amount is in: the empty field is the shop's.
    await expect(amount).toHaveValue('38,50')
    await expect(quick.getByTestId('quick-counterparty')).toBeFocused()
    await quick.keyboard.type('Kebab u Alego')
    await expect(quick.getByTestId('quick-templates')).toHaveCount(0)
    await expect(quick.getByTestId('quick-offers')).toContainText('Nowy sklep: wybierz kategorię')
    const offers = quick.getByTestId('quick-offer')
    await expect(offers).toHaveCount(4)
    // What the name says of itself first, then the ones used most often.
    expect(await offers.evaluateAll((all) => all.map((x) => x.getAttribute('data-id')))).toEqual([EATING_OUT, GROCERIES, FUEL, OUTINGS])
    await offers.nth(1).click()
    await expect(offers.nth(1)).toHaveAttribute('aria-pressed', 'true')
    const chosen = await offers.nth(1).getAttribute('data-id')
    await expect(quick.getByTestId('quick-category')).toHaveAttribute('data-value', chosen!)
    // „Inna…” opens the whole list.
    await quick.getByTestId('quick-offer-other').click()
    await expect(quick.getByTestId('quick-category-list')).toBeVisible()
    await quick.keyboard.type('paliw')
    await quick.keyboard.press('Enter')
    await expect(quick.getByTestId('quick-category')).toHaveAttribute('data-value', FUEL)
    await quick.keyboard.press('Enter')
    await expect.poll(async () => (await saved(dataDir)).filter((t) => t.counterparty === 'Kebab u Alego').map((t) => [t.date, t.time, t.amount, t.categoryId])).toEqual([[addDays(today, -1), null, -zl(38.5), FUEL]])

    // The rarer fields are away until asked for – and stay after the window is loaded anew.
    quick = await quickWindow(app, page)
    await expect(quick.getByTestId('quick-more-fields')).toHaveCount(0)
    await expect(quick.getByTestId('quick-date')).toHaveCount(0)
    await quick.getByTestId('quick-more').click()
    for (const id of ['quick-note', 'quick-tags', 'quick-foreign-open', 'quick-date', 'quick-time']) await expect(quick.getByTestId(id)).toBeVisible()
    await quick.reload()
    quick = await quickWindow(app, page)
    await expect(quick.getByTestId('quick-note')).toBeVisible()
    await quick.getByTestId('quick-more').click()
    await expect(quick.getByTestId('quick-more-fields')).toHaveCount(0)
  }))

test('po zapisie: „Popraw” zmienia ten sam wpis, „Cofnij” cofa poprawkę, potem wpis; komunikat okna głównego też ma „Cofnij”', () =>
  withApp(async ({ app, page, dataDir }) => {
    let quick = await quickWindow(app, page)
    await quick.keyboard.type('86,40')
    await quick.keyboard.press('Alt+2')
    await quick.keyboard.press('Control+Enter')
    await expect(quick.getByTestId('quick-last')).toContainText('Ostatnio: Lidl 86,40 zł')
    await expect(toastOf(page, 'Zapisano: Lidl 86,40 zł')).toBeVisible()
    const id = (await saved(dataDir)).find((t) => t.amount === -zl(86.4))!.id
    const now = async () => (await saved(dataDir)).filter((t) => t.id === id).map((t) => [t.amount, t.counterparty])

    // Another entry begun: it waits while the saved one is corrected.
    await quick.keyboard.type('7')
    await quick.getByTestId('quick-last-edit').click()
    await expect(quick.getByTestId('quick-editing')).toHaveText('Poprawiasz: Lidl 86,40 złAnuluj')
    await expect(quick.getByTestId('quick-amount')).toHaveValue('86,40')
    await expect(quick.getByTestId('quick-amount')).toBeFocused()
    await quick.keyboard.type('68,40')
    await quick.keyboard.press('Control+Enter')
    await expect.poll(now).toEqual([[-zl(68.4), 'Lidl']])
    await expect(quick.getByTestId('quick-last')).toContainText('Ostatnio: Lidl 68,40 zł')
    // The same entry: the series still counts one.
    await expect(quick.getByTestId('quick-message')).toHaveText('Poprawiono. Dopisano: 1')
    await expect(quick.getByTestId('quick-amount')).toHaveValue('7,00')
    // The first message is no longer so: gone with the correction's.
    await expect(toastOf(page, 'Poprawiono: Lidl 68,40 zł')).toBeVisible()
    await expect(toastOf(page, 'Zapisano: Lidl 86,40 zł')).toHaveCount(0)

    await quick.getByTestId('quick-last-undo').click()
    await expect(quick.getByTestId('quick-message')).toHaveText('Cofnięto poprawkę: Lidl 86,40 zł.')
    await expect.poll(now).toEqual([[-zl(86.4), 'Lidl']])
    await quick.getByTestId('quick-last-undo').click()
    await expect.poll(now).toEqual([])
    await expect(quick.getByTestId('quick-last')).toHaveCount(0)
    await expect(quick.getByTestId('quick-amount')).toHaveValue('7,00')
    await quick.keyboard.press('Escape')

    // The main window's message takes it back too; an entry changed meanwhile stays.
    quick = await quickWindow(app, page)
    await quick.getByTestId('quick-clear').click()
    await quick.keyboard.type('12')
    await quick.keyboard.press('Alt+1')
    await quick.keyboard.press('Enter')
    await expect.poll(() => visible(app)).toBe(1)
    await expect.poll(() => last(dataDir, 'Żabka')).toEqual([[-zl(12), GROCERIES, WALLET]])
    await toastOf(page, 'Zapisano: Żabka 12,00 zł').getByRole('button', { name: 'Cofnij' }).click()
    await expect.poll(() => last(dataDir, 'Żabka')).toEqual([])
  }))

test('„Nowa operacja” nad każdym ekranem otwiera szybki wpis, w Operacjach edytor; „Pełny formularz” przenosi wartości do edytora', () =>
  withApp(async ({ app, page, dataDir }) => {
    const opened = async (how: () => Promise<void>) => {
      await how()
      await expect.poll(() => visible(app)).toBe(2)
      const find = () => app.windows().find((w) => w.url().includes('quick=1'))
      await expect.poll(() => !!find()).toBe(true)
      const quick = find()!
      await expect(quick.getByTestId('quick-amount')).toBeFocused()
      return quick
    }
    let quick = await opened(() => page.getByTestId('header-new-operation').click())
    await expect(page.getByTestId('page-bridge')).toBeVisible()
    await quick.getByTestId('quick-close').click()
    await expect.poll(() => visible(app)).toBe(1)
    await page.keyboard.press('Control+7')
    await expect(page.getByTestId('page-radar')).toBeVisible()
    quick = await opened(() => page.keyboard.press('Control+n'))
    await expect(page.getByTestId('page-radar')).toBeVisible()

    await quick.keyboard.type('86,40')
    await quick.keyboard.press('Tab')
    await quick.keyboard.type('Orlen')
    await quick.getByTestId('quick-category').fill('paliw')
    await quick.getByTestId('quick-category').press('Enter')
    await quick.getByTestId('quick-full').click()
    await expect(page.getByTestId('page-operations')).toBeVisible()
    await expect.poll(() => visible(app)).toBe(1)
    await expect(page.getByTestId('operation-amount')).toHaveValue('86,40')
    await expect(page.getByTestId('operation-counterparty')).toHaveValue('Orlen')
    await expect(page.getByTestId('operation-category')).toHaveAttribute('data-value', FUEL)
    // Typed: an operation as any other, also when the screen is left.
    await expect.poll(() => last(dataDir, 'Orlen')).toEqual([[-zl(86.4), FUEL, MBANK]])

    // In Operacje itself: the editor, no quick entry; the next opening of it is empty.
    await page.keyboard.press('Control+n')
    await expect(page.getByTestId('operation-counterparty')).toHaveValue('')
    expect(await visible(app)).toBe(1)
    quick = await quickWindow(app, page)
    await expect(quick.getByTestId('quick-amount')).toHaveValue('')
    await expect(quick.getByTestId('quick-restored')).toHaveCount(0)
  }))

test('„Tata oddaje 480,00 zł” po wybraniu „Wpływ”: kwota i osoba jednym kliknięciem; przy ukrytych kwotach bez liczby', () =>
  withApp(async ({ app, page, dataDir }) => {
    let quick = await quickWindow(app, page)
    await quick.getByRole('radio', { name: 'Wpływ' }).click()
    const back = quick.getByTestId('quick-pay-back')
    // One button: Ola owes nothing.
    await expect(back).toHaveText(['Tata oddaje 480,00 zł'])
    await page.keyboard.press('Control+Shift+Digit4')
    await expect(back).toHaveText(['Tata oddaje całość'])
    await expect(quick.getByTestId('quick-entry')).not.toContainText('480')
    await page.keyboard.press('Control+Shift+Digit4')
    await expect(back).toHaveText(['Tata oddaje 480,00 zł'])
    await back.click()
    await expect(quick.getByTestId('quick-amount')).toHaveValue('480,00')
    await expect(quick.getByTestId('quick-payer')).toHaveValue(TATA)
    await quick.getByTestId('quick-save').click()
    await expect.poll(async () => (await saved(dataDir)).filter((t) => t.kind === 'income').map((t) => [t.amount, t.memberId, t.repaid])).toEqual([[zl(480), TATA, 0]])
    // Nothing owed any more: no button.
    await expect.poll(() => visible(app)).toBe(1)
    quick = await quickWindow(app, page)
    await quick.getByRole('radio', { name: 'Wpływ' }).click()
    await expect(quick.getByTestId('quick-pay-back')).toHaveCount(0)
    // „Za: Tata”: the purchase is his at once.
    await quick.getByRole('radio', { name: 'Za: Tata' }).click()
    await quick.keyboard.type('30')
    await quick.keyboard.press('Tab')
    await expect(quick.getByTestId('quick-preview-financed')).toContainText('Kupione dla: Tata (30,00 zł)')
    await quick.keyboard.type('Apteka')
    await quick.keyboard.press('Enter')
    await expect.poll(async () => (await saved(dataDir)).filter((t) => t.counterparty === 'Apteka').map((t) => [t.amount, t.refundable, t.memberId])).toEqual([[-zl(30), true, TATA]])
  }))

test('więcej niż trzy osoby: jedno „Za: …” z listą', () =>
  withApp(
    async ({ app, page }) => {
      const quick = await quickWindow(app, page)
      await expect(quick.getByTestId('quick-kind').getByRole('radio')).toHaveText(['Wydatek', 'Wpływ', 'Za: …'])
      await quick.getByTestId('quick-kind-for').click()
      const list = quick.getByTestId('quick-kind-list')
      await expect(list.getByRole('menuitemradio')).toHaveText(['Ola', 'Tata', 'Mama', 'Babcia'])
      // The keys of a menu; Esc closes the list alone.
      await quick.keyboard.press('ArrowDown')
      await quick.keyboard.press('Escape')
      await expect(list).toHaveCount(0)
      expect(await visible(app)).toBe(2)
      await quick.getByTestId('quick-kind-for').click()
      await list.getByRole('menuitemradio', { name: 'Tata' }).click()
      await expect(quick.getByRole('radio', { name: 'Za: Tata' })).toHaveAttribute('aria-checked', 'true')
      await expect(quick.getByTestId('quick-amount')).toBeFocused()
    },
    seed(['Ola', 'Tata', 'Mama', 'Babcia'])
  ))
