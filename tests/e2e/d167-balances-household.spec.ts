// 1.29.0 (D167, W8 and A5): an account's balance compared with the bank in its row – „Zgadza się” (the amount shown), „Inna
// kwota” (one field, Enter) – and a household member's money given back by hand in one click, on Pulpit and in Nadchodzące;
// both with „Cofnij”. And the amount field: the first click in a selected amount keeps it selected (480, never 4 800).
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { addDays, addMonths, warsawNow } from '../../src/shared/calc/dates'
import { CASH_ACCOUNT_ID, MBANK_ACCOUNT_ID, XTB_WALLET_ACCOUNT_ID } from '../../src/shared/schema/budget'
import { launch } from './app'
import { records } from './files'
import { seedFolder, writeRecords, zl } from './seed'

const GROCERIES = '01KDEFCAT00000000000000101'
const TATA = '01KD167PERS000000000000001'
const OLA = '01KD167PERS000000000000002'
const id = (n: number) => `01KD167E2E${String(n).padStart(16, '0')}`
const IKEA = id(1)
const BIEDRONKA = id(2)
const APTEKA = id(3)
const WAITING = id(4)

type Row = Record<string, unknown> & { id: string; kind: string; amount: number; accountId: string; covers: string[] }

const { date: today, month } = warsawNow()
const start = `${addMonths(month, -1)}-01`
const day = (n: number) => addDays(today, -n)
const folder = (name: string) => join(mkdtempSync(join(tmpdir(), `fi-${name}-`)), 'FinancialIntel')
const toast = (page: Page, text: string) => page.getByTestId('toast').filter({ hasText: text })

/** mBank with an opening balance: 4 957,50 zł in the app; Portfel XTB without one; Gotówka never in the weekly list. */
function seedBalances(dataDir: string): void {
  seedFolder(dataDir, {
    settings: (s) => ({ ...s, budget: { ...s.budget, start } }),
    records: {
      balances: [{ date: start, accountId: MBANK_ACCOUNT_ID, kind: 'opening', amount: zl(5000) }],
      transactions: [{ date: start, accountId: MBANK_ACCOUNT_ID, amount: -zl(42.5), categoryId: GROCERIES, counterparty: 'Sklep' }]
    }
  })
}

test('Klik w zaznaczoną kwotę zostawia ją zaznaczoną: wpisane 480 to 480 zł, nie 4 800; drugi klik ustawia kursor', async () => {
  const { app, page, dataDir, errors } = await launch()
  try {
    await expect(page.getByTestId('page-bridge')).toBeVisible()
    await page.keyboard.press('Control+2')
    await page.keyboard.press('Control+n')
    const amount = page.getByTestId('operation-amount')
    const selected = () => amount.evaluate((e) => {
      const f = e as unknown as { value: string; selectionStart: number; selectionEnd: number }
      return f.value.slice(f.selectionStart, f.selectionEnd)
    })
    await expect(amount).toBeFocused()
    await expect.poll(selected).toBe('0,00')
    await amount.click()
    await expect.poll(selected).toBe('0,00')
    await page.keyboard.type('480')
    await expect(amount).toHaveValue('480')
    // The cursor goes where it is clicked once something is typed.
    await amount.click()
    expect(await selected()).toBe('')
    await page.keyboard.press('Enter')
    await expect.poll(async () => (await records(dataDir, 'transactions')).map((t) => t.amount)).toEqual([-zl(480)])
    // Entered again with a click: the whole amount – the second click sets the cursor.
    await amount.click()
    await expect.poll(selected).toBe('480,00')
    await amount.click()
    expect(await selected()).toBe('')
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('W8: saldo konta na Pulpicie – „Zgadza się”, „Inna kwota” z Enterem i Esc, pytanie przy różnicy, konto bez salda otwarcia, „Cofnij”, ukryte kwoty', async () => {
  const dataDir = folder('d167-salda')
  seedBalances(dataDir)
  const { app, page, errors } = await launch({ dataDir })
  const balances = async () => ((await records(dataDir, 'balances')) as Row[]).filter((b) => b.accountId === MBANK_ACCOUNT_ID && b.kind === 'confirmation').map((b) => b.amount)
  const corrections = async () => ((await records(dataDir, 'transactions')) as Row[]).filter((t) => t.kind === 'correction').map((t) => t.amount)
  const row = (name: string) => page.locator(`[data-testid="bridge-balance-row"][data-name="${name}"]`)
  const bank = row('mBank')
  try {
    await expect(page.getByTestId('page-bridge')).toBeVisible()
    await expect(page.getByTestId('bridge-balance-row')).toHaveCount(2)
    await expect(page.getByTestId('bridge-briefing')).toContainText('Sprawdź salda z bankiem')
    await expect(bank.getByTestId('bridge-balance-now')).toHaveText('4 957,50 zł')

    // „Zgadza się”: the amount shown, no typing, no other screen; „Cofnij” takes it back.
    await bank.getByTestId('bridge-balance-match').click()
    await expect(toast(page, 'mBank: saldo potwierdzone (4 957,50 zł).')).toBeVisible()
    await expect(bank).toHaveCount(0)
    await expect.poll(balances).toEqual([zl(4957.5)])
    await toast(page, 'mBank: saldo potwierdzone').getByTestId('toast-action').click()
    await expect(bank).toBeVisible()
    await expect.poll(balances).toEqual([])

    // „Inna kwota”: the field in the buttons' place, in focus; Esc – and leaving it empty – brings them back.
    const amount = bank.getByTestId('bridge-balance-amount')
    await bank.getByTestId('bridge-balance-other').click()
    await expect(amount).toBeFocused()
    await expect(bank.getByTestId('bridge-balance-match')).toHaveCount(0)
    await page.keyboard.type('12')
    await page.keyboard.press('Escape')
    await expect(amount).toHaveCount(0)
    await expect(bank.getByTestId('bridge-balance-other')).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(amount).toBeFocused()
    await expect(amount).toHaveValue('')
    await page.getByTestId('bridge-briefing').getByText('Sprawdź salda z bankiem').click()
    await expect(bank.getByTestId('bridge-balance-match')).toBeVisible()

    // Another amount: Enter; a difference asks first (B83), its correction goes with „Cofnij” too.
    await bank.getByTestId('bridge-balance-other').click()
    await page.keyboard.type('4900')
    await page.keyboard.press('Enter')
    await expect(bank.getByTestId('confirm-ask')).toContainText('−57,50 zł')
    expect(await balances()).toEqual([])
    await bank.getByTestId('confirm-ask-yes').click()
    await expect(bank).toHaveCount(0)
    await expect.poll(corrections).toEqual([-zl(57.5)])
    await expect.poll(balances).toEqual([zl(4900)])
    await toast(page, 'mBank: rozbieżność salda').getByTestId('toast-action').click()
    await expect(bank.getByTestId('bridge-balance-now')).toHaveText('4 957,50 zł')
    await expect.poll(corrections).toEqual([])
    await expect.poll(balances).toEqual([])

    // Without an opening balance: nothing to agree with – the bank's balance sets it.
    const wallet = row('Portfel XTB')
    await expect(wallet).toContainText('brak salda otwarcia – wpisz saldo z banku')
    await expect(wallet.getByTestId('bridge-balance-match')).toHaveCount(0)
    await wallet.getByTestId('bridge-balance-amount').click()
    await page.keyboard.type('120')
    await page.keyboard.press('Enter')
    await expect(wallet.getByTestId('bridge-balance-now')).toHaveText('120,00 zł')
    await toast(page, 'Portfel XTB: saldo otwarcia ustawione').getByTestId('toast-action').click()
    await expect(wallet).toContainText('brak salda otwarcia')

    // Hidden amounts: nothing to compare – „Zgadza się” off, with the reason beside.
    await page.keyboard.press('Control+Shift+Digit4')
    await expect(bank.getByTestId('bridge-balance-now')).toHaveText('••• zł')
    await expect(bank.getByTestId('bridge-balance-match')).toBeDisabled()
    await expect(bank).toContainText('Kwoty są ukryte – pokaż je, żeby porównać saldo.')
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('W8: dwuklik w „Zgadza się” potwierdza jedno konto – następne, które wjeżdża pod wskaźnik, czeka na swój klik', async () => {
  const dataDir = folder('d167-dwuklik')
  seedFolder(dataDir, {
    settings: (s) => ({ ...s, budget: { ...s.budget, start } }),
    records: {
      balances: [
        { date: start, accountId: MBANK_ACCOUNT_ID, kind: 'opening', amount: zl(5000) },
        { date: start, accountId: XTB_WALLET_ACCOUNT_ID, kind: 'opening', amount: zl(300) }
      ]
    }
  })
  const { app, page, errors } = await launch({ dataDir })
  const rows = page.getByTestId('bridge-balance-row')
  try {
    await expect(rows).toHaveCount(2)
    const at = (await rows.first().getByTestId('bridge-balance-match').boundingBox())!
    await page.mouse.dblclick(at.x + at.width / 2, at.y + at.height / 2)
    await expect(rows).toHaveCount(1)
    await expect(rows.first()).toHaveAttribute('data-name', 'Portfel XTB')
    await expect.poll(async () => ((await records(dataDir, 'balances')) as Row[]).filter((b) => b.kind === 'confirmation').map((b) => b.accountId)).toEqual([MBANK_ACCOUNT_ID])
    // Under the pointer now – with a click of its own.
    const next = (await rows.first().getByTestId('bridge-balance-match').boundingBox())!
    expect(Math.abs(next.y - at.y)).toBeLessThan(at.height)
    await rows.first().getByTestId('bridge-balance-match').click()
    await expect(rows).toHaveCount(0)
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('W8: saldo zmienione przez dane z folderu przed kliknięciem „Zgadza się” – nic się nie zapisuje, nowa kwota i słowo przy koncie', async () => {
  const dataDir = folder('d167-zmiana')
  seedBalances(dataDir)
  const { app, page, errors } = await launch({ dataDir })
  const confirmed = async () => ((await records(dataDir, 'balances')) as Row[]).filter((b) => b.kind === 'confirmation').map((b) => b.amount)
  const bank = page.locator('[data-testid="bridge-balance-row"][data-name="mBank"]')
  try {
    await expect(bank.getByTestId('bridge-balance-now')).toHaveText('4 957,50 zł')
    // Another computer's expense, brought by OneDrive while the balance is compared with the bank.
    writeRecords(dataDir, 'transactions', [{ date: today, accountId: MBANK_ACCOUNT_ID, amount: -zl(40), categoryId: GROCERIES, counterparty: 'Kiosk' }])
    await expect(bank.getByTestId('bridge-balance-now')).toHaveText('4 917,50 zł', { timeout: 30_000 })
    await expect(bank.getByTestId('bridge-balance-word')).toHaveText('Saldo zmieniło się przed chwilą – było 4 957,50 zł.')
    // Refused – the double click's second one does not confirm the new amount either.
    await bank.getByTestId('bridge-balance-match').dblclick()
    await expect(bank.getByTestId('bridge-balance-word')).toHaveText('Nie potwierdzono – saldo zmieniło się przed chwilą (było 4 957,50 zł). Porównaj je z bankiem jeszcze raz.')
    expect(await confirmed()).toEqual([])
    // Seen now: the new amount is confirmed.
    await bank.getByTestId('bridge-balance-match').click()
    await expect(bank).toHaveCount(0)
    await expect.poll(confirmed).toEqual([zl(4917.5)])
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

/** Tata owes 480 zł for IKEA; Ola 80 + 40 zł, 25 zł of hers waits to be assigned (`waiting`). */
function seedDebts(dataDir: string, waiting: boolean): void {
  const person = (pid: string, name: string) => ({ id: pid, name, bankNames: [], inflow: 'advance', archived: false, via: null, opening: { owed: 0, deposit: 0 } })
  const purchase = (pid: string, date: string, amount: number, counterparty: string, memberId: string) => ({ id: pid, date, accountId: MBANK_ACCOUNT_ID, amount: -zl(amount), categoryId: GROCERIES, counterparty, refundable: true, memberId })
  seedFolder(dataDir, {
    settings: (s) => ({
      ...s,
      budget: { ...s.budget, start },
      household: { ...s.household, since: start, assignFrom: start, members: [...s.household.members, person(TATA, 'Tata'), person(OLA, 'Ola')] }
    }),
    records: {
      balances: [{ date: start, accountId: MBANK_ACCOUNT_ID, kind: 'opening', amount: zl(5000) }],
      transactions: [
        purchase(IKEA, day(6), 480, 'IKEA', TATA),
        purchase(BIEDRONKA, day(5), 80, 'Biedronka', OLA),
        purchase(APTEKA, day(4), 40, 'Apteka', OLA),
        ...(waiting ? [{ id: WAITING, date: day(1), accountId: MBANK_ACCOUNT_ID, kind: 'income', amount: zl(25), counterparty: 'OLA', memberId: OLA, inflowKind: 'repay' }] : [])
      ]
    }
  })
}
const cashOf = async (dataDir: string) =>
  ((await records(dataDir, 'transactions')) as Row[]).filter((t) => t.accountId === CASH_ACCOUNT_ID).map((t) => ({ amount: t.amount, memberId: t.memberId, title: t.title, covers: t.covers.slice().sort() }))

test('A5: „Oddał(a) 480,00 zł gotówką” na Pulpicie jednym kliknięciem, „Inna kwota…” w miejscu z pewnym zakupem, „Cofnij”; w Nadchodzących to samo', async () => {
  const dataDir = folder('d167-gotowka')
  seedDebts(dataDir, false)
  const { app, page, errors } = await launch({ dataDir })
  const person = (name: string) => page.getByTestId('bridge-member').filter({ hasText: name })
  try {
    await expect(page.getByTestId('page-bridge')).toBeVisible()
    await expect(person('Tata').getByTestId('bridge-member-cash')).toHaveText('Oddał(a) 480,00 zł gotówką')
    await person('Tata').getByTestId('bridge-member-cash').click()
    await expect(toast(page, 'Oddane gotówką (Tata): 480,00 zł.')).toBeVisible()
    await expect(person('Tata')).toHaveCount(0)
    await expect.poll(() => cashOf(dataDir)).toEqual([{ amount: zl(480), memberId: TATA, title: 'Zwrot gotówką: Tata', covers: [IKEA] }])
    await toast(page, 'Oddane gotówką (Tata)').getByTestId('toast-action').click()
    await expect(person('Tata').getByTestId('bridge-member-cash')).toBeVisible()
    await expect.poll(() => cashOf(dataDir)).toEqual([])

    // „Inna kwota…”: Esc gives the buttons back; 40 zł of Ola's is surely Apteka.
    await person('Ola').getByTestId('bridge-member-other').click()
    const amount = person('Ola').getByTestId('bridge-member-amount')
    await expect(amount).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(person('Ola').getByTestId('bridge-member-other')).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(amount).toBeFocused()
    await page.keyboard.type('40')
    await page.keyboard.press('Enter')
    await expect.poll(() => cashOf(dataDir)).toEqual([{ amount: zl(40), memberId: OLA, title: 'Zwrot gotówką: Ola', covers: [APTEKA] }])
    await expect(person('Ola').getByTestId('bridge-member-cash')).toHaveText('Oddał(a) 80,00 zł gotówką')

    // Hidden amounts: the button without a number.
    await page.keyboard.press('Control+Shift+Digit4')
    await expect(person('Ola').getByTestId('bridge-member-cash')).toHaveText('Oddał(a) całość gotówką')
    await page.keyboard.press('Control+Shift+Digit4')

    // Nadchodzące: the same buttons; everybody settled.
    await page.keyboard.press('Control+7')
    const block = (name: string) => page.locator(`[data-testid="radar-member"][data-member="${name}"]`)
    await block('Ola').getByTestId('radar-member-cash').click()
    await expect(block('Ola')).toHaveCount(0)
    // The ids of one debt's repayment are its own (T1083), not the time's: in the order of the purchases.
    await expect.poll(async () => (await cashOf(dataDir)).map((t) => t.covers).sort()).toEqual([[APTEKA], [BIEDRONKA]].sort())
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('A5: pieniądze osoby czekają na przypisanie – zostaje edytor, a wpisana kwota sama wskazuje pewny zakup', async () => {
  const dataDir = folder('d167-edytor')
  seedDebts(dataDir, true)
  const { app, page, errors } = await launch({ dataDir })
  const ola = page.getByTestId('bridge-member').filter({ hasText: 'Ola' })
  try {
    await expect(ola.getByTestId('bridge-member-repay')).toHaveText('Oddał(a) gotówką…')
    await expect(ola.getByTestId('bridge-member-cash')).toHaveCount(0)
    // The editor: her inflow on the cash – nothing written until the amount is typed.
    await ola.getByTestId('bridge-member-repay').click()
    await expect(page.getByTestId('page-operations')).toBeVisible()
    await expect(page.getByTestId('operation-payer')).toHaveValue(OLA)
    await expect(page.getByTestId('operation-account')).toHaveValue(CASH_ACCOUNT_ID)
    expect(await cashOf(dataDir)).toEqual([])
    await expect(page.getByTestId('operation-amount')).toBeFocused()
    await page.keyboard.type('80')
    await page.keyboard.press('Enter')
    await expect.poll(() => cashOf(dataDir)).toEqual([{ amount: zl(80), memberId: OLA, title: 'Zwrot gotówką: Ola', covers: [BIEDRONKA] }])
    await expect(page.locator('[data-testid="repayment-member"][data-member="Ola"] label', { hasText: 'Biedronka' }).getByTestId('operation-cover')).toBeChecked()
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
