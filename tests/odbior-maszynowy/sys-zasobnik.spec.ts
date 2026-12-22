// Machine acceptance, group `sys`: the tray (SY.10, PR.6, SY.11) and the quick entry over other windows (SY.13 – what
// a script can see). Persona `rok`, the day after the anchor (22.12.2026 – no entry yet that day).
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { json } from '../e2e/files'
import { log, sleep, startMachine, useState } from './lab'
import { mainState, plain, pulpitEnergy, quickExpense, quickPage, quickState, todayTx, trayAmount } from './sys-pomoc'

const P = 'sys-zasobnik'
const DAY = '2026-12-22'
const NEXT = '2026-12-23'

test('SY.10 / PR.6 / SY.13 / SY.11: dymek, menu, szybki wpis, wieczorne dopisanie, ukryte kwoty, nowy dzień', async () => {
  const { dataDir } = useState('rok', P)
  const userData = join(mkdtempSync(join(tmpdir(), 'fi-sys-ud-')), 'userData')
  const m = await startMachine({ dataDir, userData, clock: `${DAY} 10:00:00` })
  const ls = (key: string) => m.page.evaluate((k) => localStorage.getItem(k), key)
  try {
    await expect(m.page.getByTestId('page-bridge')).toBeVisible({ timeout: 60_000 })

    // PR.6 before the day's first expense: the tooltip = Pulpit.
    const e0 = await pulpitEnergy(m.page)
    await expect.poll(() => m.tooltip()).toContain('Na dziś:')
    const t0 = plain(await m.tooltip())
    log(P, `przed wydatkiem: Pulpit „${e0}”, dymek „${t0.replace('\n', ' | ')}”`)
    expect(t0.split('\n')[0]).toBe('Financial Intel')
    expect(`${trayAmount(t0)} zł`).toBe(e0)
    expect(t0).not.toContain('przydział')

    // SY.10: the menu in its order.
    const menu = await m.menuLabels()
    log(P, `menu: ${JSON.stringify(menu)}`)
    expect(menu).toEqual(['Szybki wpis', 'Otwórz', 'Wieczorne dopisanie', 'Dziś bez wydatków', 'Przypomnij za 30 min', '---', 'Zakończ'])

    // A stored filter of Operacje (amount from 10) – „Wieczorne dopisanie” must not change it (B88).
    await m.page.getByTestId('nav-operations').click()
    await m.page.getByTestId('operations-more').click()
    const min = m.page.getByTestId('operations-amount-min')
    await min.click()
    await min.fill('10')
    await min.press('Tab')
    await expect.poll(() => ls('fi.operations.filter')).toContain('"amountMin":1000')
    const stored = await ls('fi.operations.filter')
    log(P, `zapisany filtr: ${stored}`)
    await m.page.getByTestId('nav-bridge').click()

    // SY.10: X – the balloon of the first hide, once.
    await m.closeToTray()
    await expect.poll(async () => (await mainState(m))?.visible).toBe(false)
    const balloon = async () => (await m.notes()).filter((n) => n.body.includes('działa w zasobniku'))
    await expect.poll(async () => (await balloon()).length).toBe(1)
    log(P, `pierwsze ukrycie – wszystkie powiadomienia: ${JSON.stringify(await m.notes())}`)
    const hidden = await balloon()
    expect(hidden[0]!.body).toBe('Financial Intel działa w zasobniku – przypomnienia i powiadomienia pracują dalej. Ikona przy zegarze: Otwórz / Zakończ.')
    await expect.poll(async () => (await json(join(userData, 'config.json'))).tray?.notified).toBe(true)

    // „Przypomnij za 30 min” with the window hidden: answered by a notification, the window stays hidden.
    log(P, `okno ukryte – document.visibilityState: ${await m.page.evaluate(() => document.visibilityState)}`)
    await m.clickMenu('Przypomnij za 30 min')
    await expect.poll(() => ls('fi.evening.snooze')).toContain(DAY)
    await sleep(1500)
    log(P, `„Przypomnij za 30 min” (okno ukryte): powiadomienia ${JSON.stringify((await m.notes()).map((n) => `${n.title}: ${n.body}`).filter((x) => x.startsWith('Wieczorne')))}, toasty ${JSON.stringify(await m.page.getByTestId('toast').allInnerTexts())}`)
    expect((await mainState(m))?.visible).toBe(false)
    const snooze = JSON.parse((await ls('fi.evening.snooze')) ?? 'null')
    log(P, `odłożone: ${JSON.stringify(snooze)}`)
    expect(snooze).toMatchObject({ date: DAY, until: expect.stringMatching(/^10:3\d$/), n: 1 })

    // Click shows, X again: no second balloon.
    await m.trayClick()
    await expect.poll(async () => (await mainState(m))?.visible).toBe(true)
    await m.clearNotes()
    await m.closeToTray()
    await expect.poll(async () => (await mainState(m))?.visible).toBe(false)
    await sleep(1500)
    expect((await m.notes()).filter((n) => n.body.includes('działa w zasobniku'))).toEqual([])

    // SY.13: the shortcut in the tray – the quick window at once, over the others, on the cursor's display.
    const t1 = Date.now()
    expect(await m.pressShortcut('Control+Alt+B')).toBe(true)
    await expect.poll(async () => (await quickState(m))?.visible, { intervals: [20] }).toBe(true)
    const ms = Date.now() - t1
    const q = (await quickState(m))!
    log(P, `szybki wpis: widoczny po ${ms} ms, ${JSON.stringify(q)}`)
    expect(ms).toBeLessThan(1000)
    expect(q.alwaysOnTop).toBe(true)
    expect(q.display).toEqual(q.cursorDisplay)
    expect((await mainState(m))?.visible).toBe(false)
    const quick = await quickPage(m)
    await quickExpense(quick, '12,50')
    await expect.poll(async () => (await quickState(m))?.visible, { timeout: 10_000 }).toBe(false)
    await expect.poll(async () => (await todayTx(dataDir, DAY)).map((t) => t.amount)).toEqual([-1250])
    expect((await mainState(m))?.visible).toBe(false)

    // PR.6 after the expense: X = Pulpit, „(przydział Y − dziś 12,50)”.
    await expect.poll(async () => plain(await m.tooltip())).toContain('− dziś 12,50)')
    const t2 = plain(await m.tooltip())
    await m.trayClick()
    const e2 = await pulpitEnergy(m.page)
    log(P, `po wydatku 12,50: Pulpit „${e2}”, dymek „${t2.replace('\n', ' | ')}”`)
    expect(`${trayAmount(t2)} zł`).toBe(e2)
    expect(t2).toMatch(/\(przydział [\d ]+,\d\d − dziś 12,50\)$/)
    await m.shot('SY10-pulpit-po-wpisie')

    // PR.6 / SY.11: Ctrl+$ – the tooltip without amounts.
    await m.page.keyboard.press('Control+Shift+Digit4')
    await expect.poll(async () => plain(await m.tooltip())).toContain('•••')
    const masked = plain(await m.tooltip())
    log(P, `ukryte: „${masked.replace('\n', ' | ')}”`)
    expect(masked.split('\n')[1]).not.toMatch(/\d/)
    await m.page.keyboard.press('Control+Shift+Digit4')
    await expect.poll(async () => plain(await m.tooltip())).toBe(t2)

    // SY.10: „Wieczorne dopisanie” from the tray (window hidden): Operacje on today, the stored filter untouched.
    await m.closeToTray()
    await expect.poll(async () => (await mainState(m))?.visible).toBe(false)
    await m.clickMenu('Wieczorne dopisanie')
    await expect.poll(async () => (await mainState(m))?.visible).toBe(true)
    await expect(m.page.getByTestId('page-operations')).toBeVisible()
    await expect(m.page.getByTestId('operation-row')).toHaveCount(1)
    const period = plain(await m.page.getByTestId('operations-period').innerText().catch(() => ''))
    log(P, `wieczorne dopisanie: wiersze 1, okres „${period}”, filtr w pamięci: ${await ls('fi.operations.filter')}`)
    expect(await ls('fi.operations.filter')).toBe(stored)
    await m.shot('SY10-wieczorne-dopisanie')
    // Back to the stored view: amount from 10 again.
    await m.page.getByTestId('nav-bridge').click()
    await m.page.getByTestId('nav-operations').click()
    await m.page.getByTestId('operations-more').click().catch(() => undefined)
    const back = await m.page.getByTestId('operations-amount-min').inputValue().catch(() => '?')
    log(P, `po powrocie do Operacji: kwota od „${back}”`)

    // „Dziś bez wydatków” with today's expense: saved with the word that it is no day without spending (AP-30).
    await m.clickMenu('Dziś bez wydatków')
    await expect(m.page.getByTestId('toast').filter({ hasText: 'dziś jest już wydatek 12,50 zł' })).toBeVisible()
    await expect.poll(async () => Object.keys((await json(join(dataDir, 'fi.json'))).settings.game.noSpend)).toContain(DAY)

    // SY.11: 23:55 – hidden amounts in the tray; then shown, the app in the tray over midnight.
    m.setClock(`${DAY} 23:55:00`)
    await m.page.keyboard.press('Control+Shift+Digit4')
    await m.closeToTray()
    await expect.poll(async () => plain(await m.tooltip())).toContain('Na dziś: ••• zł')
    log(P, `23:55 ukryte: „${plain(await m.tooltip()).replace('\n', ' | ')}”`)
    await m.trayClick()
    await m.page.keyboard.press('Control+Shift+Digit4')
    await expect.poll(async () => plain(await m.tooltip())).not.toContain('•••')
    const before = plain(await m.tooltip())
    await m.closeToTray()
    await expect.poll(async () => (await mainState(m))?.visible).toBe(false)
    m.setClock(`${NEXT} 00:03:00`)
    const tMid = Date.now()
    await expect.poll(async () => plain(await m.tooltip()), { timeout: 150_000, intervals: [2000] }).not.toBe(before)
    const after = plain(await m.tooltip())
    log(P, `po północy (${Math.round((Date.now() - tMid) / 1000)} s po zmianie zegara, okno w zasobniku): „${before.replace('\n', ' | ')}” → „${after.replace('\n', ' | ')}”`)
    expect(after).not.toContain('dziś 12,50')
    await m.trayClick()
    const e3 = await pulpitEnergy(m.page)
    log(P, `nowy dzień: Pulpit „${e3}”`)
    expect(`${trayAmount(after)} zł`).toBe(e3)
    await m.shot('SY11-nowy-dzien')
  } finally {
    log(P, `błędy okna: ${JSON.stringify(m.errors)}`)
    await m.stop()
  }

  // SY.10: after a restart on the same computer the first-hide balloon does not come again.
  const m2 = await startMachine({ dataDir, userData, clock: `${NEXT} 10:00:00` })
  try {
    await expect(m2.page.getByTestId('page-bridge')).toBeVisible({ timeout: 60_000 })
    await m2.closeToTray()
    await sleep(2000)
    const n = await m2.notes()
    log(P, `drugi start, X: ${JSON.stringify(n)}`)
    expect(n.filter((x) => x.body.includes('działa w zasobniku'))).toEqual([])
  } finally {
    await m2.stop()
  }
})
