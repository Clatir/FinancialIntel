// The quick entry under a double click and a held key (1.29.0, review of the group): the second click of a double click and
// an Enter still held decide nothing – neither the amount of a left draft, nor the entry put aside for a correction, nor
// the entry whose correction alone was taken back.
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test, type Locator, type Page } from '@playwright/test'
import { addDays, addMonths, warsawNow } from '../../src/shared/calc/dates'
import type { Transaction } from '../../src/shared/schema'
import type { Settings } from '../../src/shared/schema/settings'
import { launch, quickWindow } from './app'
import { records } from './files'
import { seedFolder, zl } from './seed'

const MBANK = '01KDEFACC00000000000000001'
const GROCERIES = '01KDEFCAT00000000000000101'
const PRESENTS = '01KDEFCAT00000000000000901'
const TATA = '01KQC0000000000000000000M1'
const { date: today, month } = warsawNow()
const start = `${addMonths(month, -1)}-01`

type Launched = Awaited<ReturnType<typeof launch>>

/** A florist's rule „także dla wpisów ręcznych”: shared equally with Tata. */
const florist = (s: Settings) => ({
  household: { ...s.household, since: start, members: [{ id: TATA, name: 'Tata', bankNames: [], inflow: 'advance' as const, archived: false, via: null, opening: { owed: 0, deposit: 0 } }] },
  import: {
    ...s.import,
    rules: [
      ...s.import.rules,
      {
        id: '01KQC0000000000000000000R1', match: 'kwiaciarnia', label: 'Kwiaty', mode: 'conditions', combine: 'all', conditions: [{ field: 'counterparty', value: 'kwiaciarnia' }], manual: true, direction: 'out', kind: 'expense',
        updatedAt: '2026-01-01T00:00:00.000Z', categoryId: PRESENTS, refundable: false, household: false, memberId: null, share: { mode: 'equal', lines: [{ memberId: null, value: 0, gift: false }, { memberId: TATA, value: 0, gift: false }] }
      } as unknown as Settings['import']['rules'][number]
    ]
  }
})
/** Five shops, Lidl and Żabka the first tiles; no quiet hours: the suite may run at night. */
function seed(): string {
  const dataDir = join(mkdtempSync(join(tmpdir(), 'fi-quick-clicks-')), 'FinancialIntel')
  const shop = (counterparty: string, times: number, amount: number) => Array.from({ length: times }, (_, i) => ({ date: addDays(today, -3 - i), accountId: MBANK, amount: -zl(amount), categoryId: GROCERIES, counterparty }))
  seedFolder(dataDir, {
    settings: (s) => ({ ...s, budget: { ...s.budget, start }, orders: { ...s.orders, impulseThreshold: zl(200), quietHours: { from: '00:00', to: '00:00' } }, ...florist(s) }),
    records: { balances: [{ date: start, accountId: MBANK, kind: 'opening', amount: zl(20000) }], transactions: [...shop('Lidl', 6, 90), ...shop('Żabka', 5, 14), ...shop('Orlen', 4, 80), ...shop('Biedronka', 3, 60), ...shop('Rossmann', 2, 40)] }
  })
  return dataDir
}

async function withApp(run: (o: Launched) => Promise<void>): Promise<void> {
  const l = await launch({ dataDir: seed() })
  try {
    await expect(l.page.getByTestId('page-bridge')).toBeVisible()
    await run(l)
    expect(l.errors).toEqual([])
  } finally {
    await l.app.close()
  }
}

/** The operations of today, newest writing last: amount and shop. */
const written = async (dir: string) => ((await records(dir, 'transactions')) as unknown as Transaction[]).filter((t) => t.date === today).map((t) => [t.amount, t.counterparty])
const visible = (app: Launched['app']) => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().filter((w) => w.isVisible()).length)
const tile = (quick: Page, name: string) => quick.locator(`[data-testid="quick-template"][data-name="${name}"]`)
/** A key held down: its first press and the repeats of the keyboard. */
async function hold(page: Page, key: string, times = 12): Promise<void> {
  for (let i = 0; i < times; i++) {
    await page.keyboard.down(key)
    await page.waitForTimeout(40)
  }
  await page.keyboard.up(key)
}
/** Long enough for a write nobody asked for to reach the disk. */
const settleDown = (page: Page) => page.waitForTimeout(800)
/** One entry saved in a series and corrected – with `next` typed as the amount of the entry begun meanwhile. */
async function corrected(quick: Page, next: string): Promise<Locator> {
  await quick.keyboard.type('86,40')
  await quick.keyboard.press('Alt+1')
  await quick.keyboard.press('Control+Enter')
  await expect(quick.getByTestId('quick-last')).toContainText('Ostatnio: Lidl 86,40 zł')
  // The row may come a moment before the save's answer, which empties the fields.
  await expect(quick.getByTestId('quick-amount')).toHaveValue('')
  await quick.keyboard.type(next)
  await quick.getByTestId('quick-last-edit').click()
  await expect(quick.getByTestId('quick-amount')).toHaveValue('86,40')
  await quick.keyboard.type('68,40')
  return quick.getByTestId('quick-last-undo')
}

test('dwuklik kafla nie zapisuje kwoty z porzuconego szkicu; kwota wpisana na nowo zapisuje się jednym kliknięciem', () =>
  withApp(async ({ app, page, dataDir }) => {
    let quick = await quickWindow(app, page)
    await quick.keyboard.type('52')
    await quick.keyboard.press('Alt+2')
    await expect(quick.getByTestId('quick-counterparty')).toHaveValue('Żabka')
    await quick.keyboard.press('Escape')
    await expect.poll(() => visible(app)).toBe(1)

    quick = await quickWindow(app, page)
    await expect(quick.getByTestId('quick-restored')).toBeVisible()
    const message = quick.getByTestId('quick-message')
    // The words about the draft go with the first click: the second row of the tiles comes under the pointer.
    await tile(quick, 'Lidl').dblclick()
    await expect(message).toContainText('Kwota jest ze szkicu – sprawdź ją i zapisz.')
    await expect(quick.getByTestId('quick-counterparty')).toHaveValue('Lidl')
    // Another tile a moment later: the amount is still the draft's.
    await tile(quick, 'Żabka').click()
    await expect(quick.getByTestId('quick-counterparty')).toHaveValue('Żabka')
    await expect(message).toContainText('Kwota jest ze szkicu – sprawdź ją i zapisz.')
    await settleDown(quick)
    expect(await written(dataDir)).toEqual([])

    // The same number typed by hand is no draft's any more.
    await quick.getByTestId('quick-amount').click()
    await quick.keyboard.type('52')
    await tile(quick, 'Lidl').click()
    await expect.poll(() => written(dataDir)).toEqual([[-zl(52), 'Lidl']])
  }))

test('przytrzymany Ctrl+Enter po poprawce zapisuje tylko poprawkę – odłożony wpis czeka', () =>
  withApp(async ({ app, page, dataDir }) => {
    const quick = await quickWindow(app, page)
    await corrected(quick, '7')
    await quick.keyboard.down('Control')
    await hold(quick, 'Enter')
    await quick.keyboard.up('Control')
    await expect(quick.getByTestId('quick-last')).toContainText('Ostatnio: Lidl 68,40 zł')
    await settleDown(quick)
    await expect(quick.getByTestId('quick-amount')).toHaveValue('7,00')
    expect(await written(dataDir)).toEqual([[-zl(68.4), 'Lidl']])
  }))

test('„Cofnij” po poprawce: dwuklik i przytrzymany Enter cofają samą poprawkę, wpis zostaje', () =>
  withApp(async ({ app, page, dataDir }) => {
    const quick = await quickWindow(app, page)
    const undo = await corrected(quick, '7')
    const message = quick.getByTestId('quick-message')
    await quick.keyboard.press('Control+Enter')
    await expect(quick.getByTestId('quick-last')).toContainText('Ostatnio: Lidl 68,40 zł')
    await undo.dblclick()
    await expect(message).toHaveText('Cofnięto poprawkę: Lidl 86,40 zł.')
    await settleDown(quick)
    expect(await written(dataDir)).toEqual([[-zl(86.4), 'Lidl']])

    // The same by the keyboard – the amount comes with the cursor already in it: a digit typed at once is not lost.
    await quick.evaluate(`{
      const field = document.querySelector('[data-testid="quick-amount"]')
      new MutationObserver((_, watch) => {
        if (field.value !== '86,40') return
        watch.disconnect()
        window.entered = document.activeElement === field
      }).observe(field, { attributes: true, attributeFilter: ['value'] })
    }`)
    await quick.getByTestId('quick-last-edit').click()
    await expect(quick.getByTestId('quick-amount')).toHaveValue('86,40')
    expect(await quick.evaluate('window.entered')).toBe(true)
    await quick.keyboard.type('60')
    await quick.keyboard.press('Control+Enter')
    await expect(quick.getByTestId('quick-last')).toContainText('Ostatnio: Lidl 60,00 zł')
    await undo.focus()
    await hold(quick, 'Enter')
    await expect(message).toHaveText('Cofnięto poprawkę: Lidl 86,40 zł.')
    await settleDown(quick)
    expect(await written(dataDir)).toEqual([[-zl(86.4), 'Lidl']])
  }))

test('dwuklik „Wyczyść” i „Anuluj” nie wybiera rodzaju, który wchodzi w miejsce ich paska', () =>
  withApp(async ({ app, page }) => {
    let quick = await quickWindow(app, page)
    await quick.keyboard.type('52')
    await quick.keyboard.press('Escape')
    await expect.poll(() => visible(app)).toBe(1)
    quick = await quickWindow(app, page)
    const mine = quick.getByTestId('quick-kind-expense')
    await quick.getByTestId('quick-clear').dblclick()
    await expect(quick.getByTestId('quick-restored')).toHaveCount(0)
    await expect(quick.getByTestId('quick-amount')).toHaveValue('')
    await expect(mine).toHaveAttribute('aria-checked', 'true')
    // The entry put aside for a correction comes back as it was.
    await quick.getByTestId('quick-amount').click()
    await corrected(quick, '7')
    await quick.getByTestId('quick-edit-cancel').dblclick()
    await expect(quick.getByTestId('quick-editing')).toHaveCount(0)
    await expect(quick.getByTestId('quick-amount')).toHaveValue('7,00')
    await expect(mine).toHaveAttribute('aria-checked', 'true')
    // A click of its own chooses.
    await quick.getByTestId('quick-kind-income').click()
    await expect(quick.getByTestId('quick-kind-income')).toHaveAttribute('aria-checked', 'true')
  }))

test('dwuklik podpowiedzi z reguły: „Wspólnie”, które wchodzi w jej miejsce, zostaje takie, jak dała reguła', () =>
  withApp(async ({ app, page }) => {
    const quick = await quickWindow(app, page)
    await quick.keyboard.type('90')
    await quick.getByTestId('quick-counterparty').fill('Kwiaciarnia')
    const hint = quick.getByTestId('quick-rule-hint')
    await expect(hint).toContainText('z reguły „Kwiaty”')
    const joint = quick.getByTestId('quick-joint')
    const under = (x: number, y: number) => quick.evaluate<string>(`document.elementFromPoint(${x}, ${y})?.closest('button')?.innerText ?? ''`)
    // Where a control of „Wspólnie” comes once the hint is taken.
    const box = (await hint.boundingBox())!
    await hint.click({ position: { x: 4, y: box.height / 2 } })
    await expect(joint).toBeVisible()
    const y = box.y + box.height / 2
    let x = box.x + 2
    while (x < box.x + box.width && !['procenty', 'kwoty', 'bez podziału'].includes(await under(x, y))) x += 6
    expect(['procenty', 'kwoty', 'bez podziału']).toContain(await under(x, y))
    await joint.getByTestId('quick-joint-clear').click()
    await expect(hint).toBeVisible()
    await quick.waitForTimeout(1000)
    await quick.mouse.dblclick(x, y)
    await settleDown(quick)
    await expect(joint).toBeVisible()
    await expect(joint.getByRole('radio', { name: 'równo' })).toHaveAttribute('aria-checked', 'true')
  }))

test('„Cofnij” w komunikacie okna głównego: dwuklik nie trafia w „Cofnij” następnego komunikatu', () =>
  withApp(async ({ app, page, dataDir }) => {
    const quick = await quickWindow(app, page)
    await quick.keyboard.type('12')
    await quick.keyboard.press('Alt+2')
    await quick.keyboard.press('Enter')
    await expect.poll(() => visible(app)).toBe(1)
    const saved = page.getByTestId('toast').filter({ hasText: 'Zapisano: Żabka 12,00 zł' })
    await expect(saved).toBeVisible()
    const box = (await saved.getByTestId('toast-action').boundingBox())!
    const at = [box.x + box.width / 2, box.y + box.height / 2] as const
    // The hand's double click: the message that says the entry is gone comes between the two.
    await page.mouse.move(...at)
    await page.mouse.down()
    await page.mouse.up()
    await expect(page.getByTestId('toast').filter({ hasText: 'Usunięto' })).toBeVisible()
    await page.mouse.down({ clickCount: 2 })
    await page.mouse.up({ clickCount: 2 })
    await settleDown(page)
    expect(await written(dataDir)).toEqual([])
  }))
