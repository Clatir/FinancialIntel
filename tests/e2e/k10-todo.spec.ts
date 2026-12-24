import { createHash } from 'node:crypto'
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { launch } from './app'
import { records } from './files'
import { CAR, DAY, dearer, december, FILMS, FOOD, FOUND, HOME, INFLOW, MBANK, PAYOUT, payoutFile, POWER, RENT, spent, TATA, TEL, TRIP, type World } from './k10-fixture'
import { seedFolder, zl } from './seed'

/**
 * 1.29.0, k10 (W1, P6, A2): „Do zrobienia” – one list of matters on Pulpit, on the whole screen, in the menu's counter and in
 * the detached window, each matter answered in its row with „Cofnij”. The renderer's clock is fixed at the day of the
 * approved mock-ups: how many dues of a fee are overdue depends on the day of the month.
 */
async function open(world: World, o: { env?: Record<string, string>; prepare?: (dir: string) => void } = {}) {
  const dataDir = join(mkdtempSync(join(tmpdir(), 'fi-k10-')), 'FinancialIntel')
  seedFolder(dataDir, world)
  o.prepare?.(dataDir)
  const l = await launch({ dataDir, env: o.env })
  await l.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.setContentSize(1280, 860))
  await l.page.clock.install({ time: new Date(`${DAY}T10:00:00+01:00`) })
  await l.page.reload()
  await expect(l.page.getByTestId('page-bridge')).toBeVisible()
  return l
}
const kinds = (page: Page, item: string) => page.getByTestId(item).evaluateAll((els) => els.map((e) => e.getAttribute('data-kind')))
const row = (page: Page, item: string, kind: string, text?: string) => page.locator(`[data-testid="${item}"][data-kind="${kind}"]`).filter(text ? { hasText: text } : {})
const toast = (page: Page, text: string | RegExp) => page.getByRole('status').filter({ hasText: text })
const today = async (dir: string) => (await records(dir, 'transactions')).filter((t) => t.date === DAY)
/** The same number everywhere: the menu, Pulpit's card. */
async function counted(page: Page, n: number) {
  await expect(page.getByTestId('nav-inbox')).toHaveAttribute('data-badge', String(n))
  await expect(page.getByTestId('bridge-briefing')).toContainText(`Do zrobienia (${n})`)
}
/** What a folder holds, byte for byte; `records` – without what the app keeps for itself (the settings, the history, the copies). */
function contentOf(dir: string, only?: 'records'): Record<string, string> {
  return Object.fromEntries(
    readdirSync(dir, { recursive: true, withFileTypes: true })
      .filter((e) => e.isFile())
      .map((e) => join(e.parentPath, e.name))
      .filter((f) => !only || !/[\\/](\.[^\\/]+|backups)[\\/]|fi\.json$/.test(f))
      .sort()
      .map((f) => [f, createHash('sha1').update(readFileSync(f)).digest('hex')])
  )
}

test('Jedna lista: 8 spraw na Pulpicie i „Pokaż wszystkie (10)”, te same na całym ekranie i w osobnym oknie, które tylko prowadzi', async () => {
  const { app, page, dataDir, errors } = await open(december())
  try {
    // Pulpit: the order and the words of the mock-up; the same number in the menu.
    await counted(page, 10)
    expect(await kinds(page, 'briefing-item')).toEqual(['fees', 'fees', 'fees', 'fees', 'dock', 'import', 'balances', 'balances'])
    await expect(page.getByTestId('briefing-lead')).toHaveText([
      /^Telefon90,00\szł2 terminy bez płatności \(lis i gru\)$/,
      /^Czynsz1\s450,00\szłtermin minął 05\.12$/,
      /^Internet79,00\szłtermin minął 12\.12$/,
      /^Prąd180,00\szłtermin minął 20\.12$/,
      /^Wpływ z XTB2\s500,00\szł22\.12, do podziału$/,
      'mBankjeszcze bez importu z banku'
    ])
    // At most two answers of a matter are seen, the rest is under „…”.
    const phone = row(page, 'briefing-item', 'fees', 'Telefon')
    await expect(phone.getByRole('button')).toHaveText([/^Telefon/, 'Zapłacone dziś', 'Zrezygnowano', ''])
    await phone.getByTestId('briefing-more').click()
    await expect(page.getByRole('menuitem')).toHaveText(['Zapłacone poza budżetem', 'Płacę dalej', 'Pokaż w Stałych kosztach'])
    await page.keyboard.press('Escape')
    await expect(page.getByRole('menuitem')).toHaveCount(0)

    // Its own window: the whole list as text, no answers there; a click leads the main window.
    const before = contentOf(dataDir, 'records')
    const [win] = await Promise.all([app.waitForEvent('window'), page.getByTestId('bridge-briefing').getByTestId('panel-detach').click()])
    await expect(win.getByTestId('briefing-all')).toHaveText('Do zrobienia (10)')
    await expect(win.locator('[data-testid="briefing-item"][data-group="todo"]')).toHaveCount(10)
    await expect(win.getByTestId('briefing-info').getByTestId('briefing-item')).toHaveText([/^Przegląd auta/])
    await expect(win.getByRole('button', { name: /Zapłacone|Podziel|Zgadza się|Oddał/ })).toHaveCount(0)
    await win.getByTestId('briefing-lead').filter({ hasText: 'Czynsz' }).click()
    await expect(page.getByTestId('page-cargo')).toBeVisible()
    await win.close()
    expect(contentOf(dataDir, 'records')).toEqual(before)

    // The whole screen: every matter, then what is only to come – outside the number.
    await page.keyboard.press('Control+1')
    await page.getByTestId('briefing-all').filter({ hasText: 'Pokaż wszystkie (10)' }).click()
    await expect(page.getByTestId('page-inbox')).toBeVisible()
    await expect(page.getByTestId('inbox-count')).toHaveText('10 spraw')
    await expect(page.getByTestId('inbox-todo').getByTestId('inbox-item')).toHaveCount(10)
    expect((await kinds(page, 'inbox-item')).slice(8)).toEqual(['uncategorized', 'refunds', 'plan'])
    await expect(row(page, 'inbox-item', 'uncategorized')).toContainText(/6 wydatków bez kategorii 512,19\szł/)
    await expect(row(page, 'inbox-item', 'refunds')).toContainText(/Tata 480,00\szł/)
    await expect(row(page, 'inbox-item', 'refunds')).toContainText('do oddania, zakup z 21.11 (32 dni)')
    await expect(page.getByTestId('inbox-info').getByTestId('inbox-lead')).toHaveText([/^Przegląd auta za 12 dni 350,00\szłplanowany wydatek, 04\.01$/])

    // Masked amounts (Ctrl+$): no number of money left in the rows, their buttons or tooltips.
    await page.keyboard.press('Control+Shift+Digit4')
    await expect(row(page, 'inbox-item', 'fees', 'Czynsz')).not.toContainText('450,00')
    const shown = await page.getByTestId('page-inbox').evaluate((el) => [el.innerText, ...[...el.querySelectorAll('[title],[aria-label]')].flatMap((e) => [e.getAttribute('title') ?? '', e.getAttribute('aria-label') ?? ''])].join('\n'))
    expect(shown).not.toMatch(/\d,\d\d/)
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('Zaległe opłaty w wierszu: dwa terminy – dwie płatności i jedno „Cofnij”; podwójny klik płaci raz; wydatek pod inną nazwą – „Połącz”', async () => {
  // The electricity went out under another name: the row links that expense instead of adding a second one.
  const { app, page, dataDir, errors } = await open(december({ transactions: [spent('2026-12-19', 180, 'JAN KOWALSKI', null, { id: FOUND })] }))
  try {
    await counted(page, 10)
    const phone = row(page, 'briefing-item', 'fees', 'Telefon')
    await phone.getByTestId('briefing-pay').click()
    await expect(phone).toHaveCount(0)
    await expect(toast(page, 'Zapisano 2 płatności: Telefon')).toBeVisible()
    await counted(page, 9)
    await expect.poll(async () => (await today(dataDir)).map((t) => [t.containerId, t.amount])).toEqual([[TEL, -zl(45)], [TEL, -zl(45)]])
    await toast(page, 'Zapisano 2 płatności: Telefon').getByRole('button', { name: 'Cofnij' }).click()
    await expect(phone).toHaveCount(1)
    await counted(page, 10)
    await expect.poll(async () => (await today(dataDir)).length).toBe(0)

    // The row goes and the next one comes under the pointer: the second click of a double click pays nothing.
    await row(page, 'briefing-item', 'fees', 'Czynsz').getByTestId('briefing-pay').dblclick()
    await counted(page, 9)
    await expect.poll(async () => (await today(dataDir)).map((t) => t.containerId)).toEqual([RENT])
    await expect(row(page, 'briefing-item', 'fees', 'Internet')).toHaveCount(1)

    const power = row(page, 'briefing-item', 'fees', 'Prąd')
    await expect(power.getByTestId('briefing-item-also')).toHaveText('w budżecie jest JAN KOWALSKI, 19.12, ta sama kwota')
    await expect(power.getByTestId('briefing-pay')).toHaveCount(0)
    await power.getByTestId('briefing-link').click()
    await expect(power).toHaveCount(0)
    await expect.poll(async () => (await records(dataDir, 'transactions')).find((t) => t.id === FOUND)?.containerId).toBe(POWER)
    expect(await today(dataDir)).toHaveLength(1)
    await toast(page, 'Połączono z opłatą Prąd').getByRole('button', { name: 'Cofnij' }).click()
    await expect(power).toHaveCount(1)
    await expect.poll(async () => (await records(dataDir, 'transactions')).find((t) => t.id === FOUND)?.containerId ?? null).toBeNull()

    // „Zrezygnowano”: the whole matter answered, both dues.
    await phone.getByTestId('briefing-drop').click()
    await expect(phone).toHaveCount(0)
    await expect.poll(async () => (await records(dataDir, 'containers')).find((c) => c.id === TEL)?.archived).toBe(true)
    await toast(page, 'Telefon').filter({ has: page.getByRole('button', { name: 'Cofnij' }) }).last().getByRole('button', { name: 'Cofnij' }).click()
    await expect(phone).toHaveCount(1)
    await expect.poll(async () => (await records(dataDir, 'containers')).find((c) => c.id === TEL)?.archived).toBe(false)
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('Wpływ z XTB z pewną parą: kwoty i „Podziel” w wierszu; przekroczona koperta: „Pokryj z Auto” poza licznikiem', async () => {
  const tmp = mkdtempSync(join(tmpdir(), 'fi-k10-ictj-'))
  const ictj = join(tmp, 'ICTJ')
  for (const [rel, content] of Object.entries(payoutFile())) {
    mkdirSync(dirname(join(ictj, rel)), { recursive: true })
    writeFileSync(join(ictj, rel), content)
  }
  const world: World = {
    // The buffer 320 zł short of its target, the emergency fund full: the rest goes to the goal.
    settings: (s) => ({ ...s, budget: { ...s.budget, start: '2026-11-01', initial: { shields: zl(19_680), hull: zl(18_000), goals: {} } }, layers: { ...s.layers, assumedCosts: zl(3000) } }),
    records: {
      balances: [{ date: '2026-11-01', accountId: MBANK, kind: 'opening', amount: zl(37_680) }],
      months: [{ month: '2026-11', salary: zl(5000), envelopes: { [FOOD]: zl(1000), [HOME]: zl(250), [CAR]: zl(400) } }],
      goals: [{ id: TRIP, name: 'Wakacje', target: zl(6000), priority: 1, source: 'own', activeFrom: '2026-11-01T00:00:00.000Z' }],
      transactions: [spent('2026-12-10', 380, 'Castorama', HOME), { id: INFLOW, date: '2026-12-22', accountId: MBANK, kind: 'trading', amount: zl(2500), counterparty: 'XTB S.A.' }]
    }
  }
  const { app, page, dataDir, errors } = await open(world, { env: { FI_ICTJ_DIR: ictj, FI_ICTJ_LAUNCH: 'dry' } })
  try {
    const theirs = contentOf(ictj)
    const dock = row(page, 'briefing-item', 'dock')
    await expect(dock.getByTestId('briefing-lead')).toHaveText(/^Wpływ z XTB2\s500,00\szł22\.12: 320,00\szł do bufora, 2\s180,00\szł na Wakacje$/)
    const n = Number(await page.getByTestId('nav-inbox').getAttribute('data-badge'))
    await dock.getByTestId('briefing-split').click()
    await expect(dock).toHaveCount(0)
    await counted(page, n - 1)
    // The docking written is the one the window would write: the entry's pool, no split typed by hand.
    await expect.poll(async () => (await records(dataDir, 'dockings')).map((d) => [d.transactionId, d.ictjEntryId, d.pool, d.split])).toEqual([[INFLOW, PAYOUT, 'current', null]])
    await expect(page.getByTestId('docking-dialog')).toHaveCount(0)
    await toast(page, 'Podzielono').getByRole('button', { name: 'Cofnij' }).click()
    await expect(dock).toHaveCount(1)
    await counted(page, n)
    await expect.poll(async () => (await records(dataDir, 'dockings')).length).toBe(0)
    // „Inaczej…” – today's window.
    await dock.getByTestId('briefing-open').click()
    await expect(page.getByTestId('docking-confirm')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.getByTestId('docking-confirm')).toHaveCount(0)
    expect(contentOf(ictj)).toEqual(theirs)

    // A warning: on the list, never in the number.
    const over = row(page, 'briefing-item', 'alarm', 'ponad limit')
    await expect(over).toHaveAttribute('data-group', 'warn')
    await expect(over).toHaveAttribute('data-level', 'red')
    await expect(over.getByTestId('briefing-lead')).toHaveText(/^Koperta Dom[^\d]* ponad limit o 130,00\szłNa dziś bez zmian: \d+,\d\d\szł$/)
    const plans = async () => (await records(dataDir, 'months')).find((m) => m.month === '2026-12')?.covers ?? (await records(dataDir, 'months')).find((m) => m.month === '2026-12')?.envelopes ?? null
    expect(await plans()).toBeNull()
    await over.getByTestId('briefing-cover').click()
    await expect(over).toHaveCount(0)
    await counted(page, n)
    await expect.poll(plans).not.toBeNull()
    await toast(page, /Dom/).getByRole('button', { name: 'Cofnij' }).click()
    await expect(over).toHaveCount(1)
    // „Inna koperta” – the choice of every envelope with a reserve.
    await over.getByTestId('briefing-cover-other').click()
    await expect(page.getByRole('dialog')).toContainText('Dom')
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(over).toHaveCount(1)
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('Folder tylko do odczytu: lista ta sama, przyciski zapisu wyłączone z powodem, przejścia działają', async () => {
  const { app, page, dataDir, errors } = await open(december(), {
    // Written by a newer version of the app: this one only looks.
    prepare: (dir) => {
      const fi = JSON.parse(readFileSync(join(dir, 'fi.json'), 'utf8'))
      writeFileSync(join(dir, 'fi.json'), `${JSON.stringify({ ...fi, schemaVersion: fi.schemaVersion + 1 }, null, 2)}\n`)
    }
  })
  try {
    await expect(page.getByTestId('banner-ro')).toContainText('tylko do odczytu')
    await counted(page, 10)
    const before = contentOf(dataDir)
    const rent = row(page, 'briefing-item', 'fees', 'Czynsz')
    await expect(rent.getByTestId('briefing-pay')).toBeDisabled()
    await expect(rent.getByTestId('briefing-pay')).toHaveAttribute('title', /tylko do odczytu|nowsz/)
    await expect(row(page, 'briefing-item', 'balances').first().getByRole('button', { name: /Zgadza się/ })).toBeDisabled()
    await row(page, 'briefing-item', 'fees', 'Telefon').getByTestId('briefing-more').click()
    await expect(page.getByRole('menuitem', { name: 'Zapłacone poza budżetem' })).toBeDisabled()
    await page.getByRole('menuitem', { name: 'Pokaż w Stałych kosztach' }).click()
    await expect(page.getByTestId('page-cargo')).toBeVisible()
    expect(contentOf(dataDir)).toEqual(before)
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('Najmniejsze okno (1024 px): przyciski i pola kwot mieszczą się w wąskiej karcie na Pulpicie', async () => {
  // The longest words and the amounts typed in place, all among the card's eight rows: no overdue fee, no inflow from XTB.
  const world = december({ ...dearer(), transactions: [...dearer()!.transactions!, spent('2026-11-20', 12_480, 'Biuro podróży', HOME, { refundable: true, memberId: TATA })] })
  const { containers, transactions } = world.records!
  const { app, page, errors } = await open({ ...world, records: { ...world.records, containers: containers!.filter((c) => c.id === FILMS), transactions: transactions!.filter((t) => t.id !== INFLOW) } })
  try {
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.setContentSize(1024, 700))
    await expect.poll(() => page.evaluate('window.innerWidth')).toBe(1024)
    const card = page.getByTestId('bridge-briefing')
    await expect(row(page, 'briefing-item', 'cargo').getByTestId('briefing-price')).toHaveText(/^Zaktualizuj do 1\s189,00 zł$/)
    await expect(row(page, 'briefing-item', 'refunds').getByTestId('briefing-refund-cash')).toHaveText(/^Oddał\(a\) 12\s960,00 zł gotówką$/)
    /** Controls out of the card, words out of their button. */
    const misfits = () =>
      card.evaluate((el) => {
        const edge = el.getBoundingClientRect()
        return [...el.querySelectorAll('button, input')].flatMap((b) => {
          const box = b.getBoundingClientRect()
          const words = el.ownerDocument.createRange()
          words.selectNodeContents(b)
          const text = words.getBoundingClientRect()
          const out = box.left < edge.left || box.right > edge.right || (text.width > 0 && (text.left < box.left || text.right > box.right || text.top < box.top || text.bottom > box.bottom))
          return out ? [`${b.textContent || b.getAttribute('data-testid')}: ${Math.round(box.left - edge.left)}–${Math.round(box.right - edge.left)} z ${Math.round(edge.width)}`] : []
        })
      })
    expect(await misfits()).toEqual([])
    for (const [other, amount] of [['Inna kwota: mBank', 'bridge-balance-amount'], ['Inna kwota: Tata', 'briefing-refund-amount']] as const) {
      await card.getByRole('button', { name: other }).click()
      await expect(card.getByTestId(amount).first()).toBeFocused()
      expect(await misfits()).toEqual([])
    }
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
