// Machine acceptance, group `sys`: the global shortcut – its change, the old one released, „brak skrótu”, a shortcut
// taken by another program, the cheat sheet and the foot menu, after a restart (SY.14, SW.2; SY.3's shortcut).
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { json } from '../e2e/files'
import { log, sleep, startMachine, useState, type Machine } from './lab'
import { mainState, plain, quickExpense, quickPage, quickState, todayTx } from './sys-pomoc'

const P = 'sys-skrot'
const DAY = '2026-12-22'

async function openSystemTab(page: Page) {
  await page.getByTestId('nav-settings').click()
  await page.getByTestId('settings-tab-system').click()
  await expect(page.getByTestId('settings-shortcut')).toBeVisible()
}

async function setShortcut(page: Page, keys: string) {
  const field = page.getByTestId('settings-shortcut')
  await field.click()
  await expect(field).toHaveText('Naciśnij skrót…')
  await page.keyboard.press(keys)
  await expect(field).not.toHaveText('Naciśnij skrót…')
}

async function cheatSheet(page: Page): Promise<string> {
  await page.keyboard.press('F1')
  const sheet = page.getByTestId('shortcuts')
  await expect(sheet).toBeVisible()
  const row = plain(await sheet.innerText())
  await page.keyboard.press('Escape')
  await expect(sheet).toBeHidden()
  return row
}

async function footQuickKeys(page: Page): Promise<string> {
  await page.getByTestId('account-menu').click()
  const row = page.getByTestId('menu-quick')
  await expect(row).toBeVisible()
  const t = plain(await row.innerText())
  await page.keyboard.press('Escape')
  return t
}

const registered = async (m: Machine) => {
  const list = await m.shortcuts()
  // The last state of each accelerator (register / unregister).
  const last = new Map<string, boolean | string>()
  for (const s of list) {
    if (s.accel === '*') last.clear()
    else last.set(s.accel, s.ok)
  }
  return [...last].filter(([, ok]) => ok === true).map(([a]) => a)
}

test('SY.14 / SW.2: zmiana skrótu, stary zwolniony, zajęty, brak skrótu, ściągawka, po ponownym uruchomieniu', async () => {
  const { dataDir } = useState('rok', P)
  const userData = join(mkdtempSync(join(tmpdir(), 'fi-sys-ud-')), 'userData')
  const m = await startMachine({ dataDir, userData, clock: `${DAY} 11:00:00` })
  try {
    await expect(m.page.getByTestId('page-bridge')).toBeVisible({ timeout: 60_000 })
    expect(await registered(m)).toEqual(['Control+Alt+B'])
    expect(await cheatSheet(m.page)).toContain('Ctrl+Alt+B')

    // SW.2: the quick entry from the tray's menu, Enter saves and hides; the main window does not pop up.
    await m.closeToTray()
    await expect.poll(async () => (await mainState(m))?.visible).toBe(false)
    await m.clickMenu('Szybki wpis')
    await expect.poll(async () => (await quickState(m))?.visible).toBe(true)
    await quickExpense(await quickPage(m), '12,50')
    await expect.poll(async () => (await quickState(m))?.visible, { timeout: 10_000 }).toBe(false)
    await expect.poll(async () => (await todayTx(dataDir, DAY)).length).toBe(1)
    expect((await mainState(m))?.visible).toBe(false)
    await m.trayClick()

    // SY.14: Ctrl+Shift+F9 – the new one works, Ctrl+Alt+B no more.
    await openSystemTab(m.page)
    await setShortcut(m.page, 'Control+Shift+F9')
    await expect(m.page.getByTestId('settings-shortcut')).toHaveText('Ctrl+Shift+F9')
    await expect(m.page.getByTestId('settings-shortcut-state')).toHaveText('działa')
    await expect.poll(() => registered(m)).toEqual(['Control+Shift+F9'])
    log(P, `po zmianie na Ctrl+Shift+F9: zarejestrowane ${JSON.stringify(await registered(m))}, dziennik ${JSON.stringify(await m.shortcuts())}`)
    expect(await m.pressShortcut('Control+Alt+B')).toBe(false)
    expect(await m.pressShortcut('Control+Shift+F9')).toBe(true)
    await expect.poll(async () => (await quickState(m))?.visible).toBe(true)
    const q = await quickPage(m)
    await q.keyboard.press('Escape')
    await expect.poll(async () => (await quickState(m))?.visible).toBe(false)
    expect((await json(join(userData, 'config.json'))).prefs.quickShortcut).toBe('Control+Shift+F9')
    const sheet = await cheatSheet(m.page)
    log(P, `ściągawka F1 po zmianie: ${sheet.slice(0, 300)}`)
    expect(sheet).toContain('Ctrl+Shift+F9')
    expect(sheet).not.toContain('Ctrl+Alt+B')
    const foot = await footQuickKeys(m.page)
    log(P, `menu „Folder i synchronizacja” → Szybki wpis: „${foot}”`)
    expect(foot).toContain('Ctrl+Shift+F9')

    // SW.2: Ctrl+Shift+Spacja.
    await openSystemTab(m.page)
    await setShortcut(m.page, 'Control+Shift+Space')
    await expect.poll(() => registered(m)).toEqual(['Control+Shift+Space'])
    expect(await m.pressShortcut('Control+Shift+F9')).toBe(false)
    expect(await m.pressShortcut('Control+Shift+Space')).toBe(true)
    await expect.poll(async () => (await quickState(m))?.visible).toBe(true)
    await (await quickPage(m)).keyboard.press('Escape')
    await expect.poll(async () => (await quickState(m))?.visible).toBe(false)
    log(P, `Ctrl+Shift+Spacja: pole „${plain(await m.page.getByTestId('settings-shortcut').innerText())}”, zarejestrowane ${JSON.stringify(await registered(m))}`)

    // SW.2: a shortcut another program holds (Windows' RegisterHotKey refuses: register() gives false) – said in Settings and F1.
    await m.app.evaluate(({ globalShortcut }) => {
      const orig = globalShortcut.register.bind(globalShortcut)
      ;(globalShortcut as any).register = (a: string, cb: () => void) => (a === 'Control+Shift+F10' ? false : orig(a, cb))
    })
    await setShortcut(m.page, 'Control+Shift+F10')
    await expect(m.page.getByTestId('settings-shortcut-state')).toHaveText('zajęty przez inny program – wybierz inny niż Ctrl+Shift+F10')
    await m.shot('SW2-skrot-zajety')
    expect(await registered(m)).toEqual([])
    const busySheet = await cheatSheet(m.page)
    log(P, `zajęty Ctrl+Shift+F10: ściągawka „${busySheet.match(/.{0,60}zajęty.{0,60}/)?.[0]}”`)
    expect(busySheet).toContain('zajęty przez inny program – zmień go w Ustawieniach')

    // SY.14: back to Ctrl+Shift+F9, then Backspace – „brak skrótu”: nothing registered, the cheat sheet says so.
    await openSystemTab(m.page)
    await setShortcut(m.page, 'Control+Shift+F9')
    await expect.poll(() => registered(m)).toEqual(['Control+Shift+F9'])
    await setShortcut(m.page, 'Backspace')
    await expect(m.page.getByTestId('settings-shortcut')).toHaveText('brak')
    await expect.poll(() => registered(m)).toEqual([])
    const none = await cheatSheet(m.page)
    log(P, `brak skrótu: pole „brak”, ściągawka „${none.match(/.{0,40}brak skrótu.{0,40}/)?.[0]}”, menu stopki „${await footQuickKeys(m.page)}”`)
    expect(none).toContain('brak skrótu')
    expect((await json(join(userData, 'config.json'))).prefs.quickShortcut).toBe('')

    // Ctrl+Shift+F9 again for the restart.
    await openSystemTab(m.page)
    await setShortcut(m.page, 'Control+Shift+F9')
    await expect.poll(() => registered(m)).toEqual(['Control+Shift+F9'])
  } finally {
    log(P, `błędy okna: ${JSON.stringify(m.errors)}`)
    await m.stop()
  }

  // SY.14: after a restart (the same computer) the shortcut stays.
  const m2 = await startMachine({ dataDir, userData, clock: `${DAY} 12:00:00` })
  try {
    await expect(m2.page.getByTestId('page-bridge')).toBeVisible({ timeout: 60_000 })
    await expect.poll(() => registered(m2)).toEqual(['Control+Shift+F9'])
    expect(await m2.pressShortcut('Control+Alt+B')).toBe(false)
    expect(await m2.pressShortcut('Control+Shift+F9')).toBe(true)
    await expect.poll(async () => (await quickState(m2))?.visible).toBe(true)
    log(P, `po ponownym uruchomieniu: zarejestrowane ${JSON.stringify(await registered(m2))}`)
    await sleep(300)
  } finally {
    await m2.stop()
  }
})
