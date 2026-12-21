// Machine acceptance, group `sys`: windows and the system – a notification's click (SY.20), a window saved off every
// screen and a detached panel over midnight (IN.12), the start with the system hidden in the tray (SY.12) and Windows
// shutting down with a field being typed in (SY.23).
import { existsSync, mkdtempSync, readdirSync, writeFileSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { json, records } from '../e2e/files'
import { log, sleep, startMachine, useState } from './lab'
import { mainState, plain, pulpitEnergy } from './sys-pomoc'

const P = 'sys-okna'

const freshUserData = (config?: Record<string, unknown>) => {
  const ud = join(mkdtempSync(join(tmpdir(), 'fi-sys-ud-')), 'userData')
  if (config) {
    mkdirSync(ud, { recursive: true })
    writeFileSync(join(ud, 'config.json'), JSON.stringify(config, null, 2))
  }
  return ud
}

test('SY.20: klik powiadomienia przy oknie w zasobniku pokazuje okno na ekranie sprawy', async () => {
  const { dataDir } = useState('rok', `${P}-20`)
  const m = await startMachine({ dataDir, clock: '2026-12-23 10:00:00' })
  try {
    await expect(m.page.getByTestId('page-bridge')).toBeVisible({ timeout: 60_000 })
    await m.closeToTray()
    await expect.poll(async () => (await mainState(m))?.visible).toBe(false)
    log(P, `powiadomienia po ukryciu: ${JSON.stringify((await m.notes()).map((n) => n.title))}`)
    // A notification about an update (the tag the updater's „Aktualizacja czeka” has), sent through the app's own channel.
    await m.page.evaluate("window.fi.notify({ title: 'Aktualizacja czeka', body: 'test', tag: 'update' })")
    await expect.poll(async () => (await m.notes()).map((n) => n.title)).toContain('Aktualizacja czeka')
    await m.clickNote('Aktualizacja czeka')
    await expect.poll(async () => (await mainState(m))?.visible).toBe(true)
    await expect(m.page.getByTestId('settings-tab-updates')).toHaveAttribute('aria-current', /.+/).catch(() => undefined)
    const s = (await mainState(m))!
    const screen = await m.app.evaluate(({ screen }) => screen.getPrimaryDisplay().workArea)
    const where = plain(await m.page.locator('body').innerText()).includes('Aktualizacje z GitHuba')
    log(P, `klik „Aktualizacja czeka” przy oknie w zasobniku: okno widoczne i z fokusem=${s.focused}, Ustawienia → Aktualizacje=${where}, okno ${JSON.stringify(s.bounds)} na ekranie ${JSON.stringify(screen)}`)
    expect(where).toBe(true)
    // The briefing's notification leads to Pulpit.
    await m.closeToTray()
    await expect.poll(async () => (await mainState(m))?.visible).toBe(false)
    await m.clickNote('Podsumowanie dnia')
    await expect.poll(async () => (await mainState(m))?.visible).toBe(true)
    await expect(m.page.getByTestId('page-bridge')).toBeVisible()
    log(P, 'klik „Podsumowanie dnia”: Pulpit')
  } finally {
    await m.stop()
  }
})

test('IN.12: okno zapamiętane poza ekranem wraca na ekran; odłączony panel po północy pokazuje nowy dzień', async () => {
  const { dataDir } = useState('rok', `${P}-in12`)
  // The window closed on a second monitor right of this one (1280×1024 under Xvfb), bigger than this screen.
  const userData = freshUserData({ prefs: { sounds: { enabled: false } }, window: { x: 3000, y: 200, width: 1600, height: 1200, maximized: false } })
  const m = await startMachine({ dataDir, userData, clock: '2026-12-22 21:00:00' })
  try {
    await expect(m.page.getByTestId('page-bridge')).toBeVisible({ timeout: 60_000 })
    const s = (await mainState(m))!
    const screen = await m.app.evaluate(({ screen }) => screen.getPrimaryDisplay().workArea)
    log(P, `okno zapisane {x:3000,y:200,1600×1200}, ekran ${JSON.stringify(screen)} → okno ${JSON.stringify(s.bounds)}`)
    expect(s.bounds.x).toBeGreaterThanOrEqual(screen.x)
    expect(s.bounds.y).toBeGreaterThanOrEqual(screen.y)
    expect(s.bounds.x + s.bounds.width).toBeLessThanOrEqual(screen.x + screen.width)
    expect(s.bounds.y + s.bounds.height).toBeLessThanOrEqual(screen.y + screen.height)

    // The briefing's panel in its own window, the main one in the tray over midnight.
    const panel = m.page.locator('section[data-panel="bridge:Podsumowanie dnia"]')
    await expect(panel).toBeVisible()
    const [win] = await Promise.all([m.app.waitForEvent('window'), panel.getByTestId('panel-detach').click()])
    await win.waitForLoadState('domcontentloaded')
    await expect(win.getByTestId('detached-title')).toBeVisible()
    await sleep(1500)
    const before = plain(await win.locator('body').innerText())
    const e0 = await pulpitEnergy(m.page)
    log(P, `odłączony panel 22.12 21:00 (Pulpit ${e0}): „${before.slice(0, 300)}”`)
    await m.app.evaluate(({ BrowserWindow }) => {
      BrowserWindow.getAllWindows().find((x) => !/quick=1|detached=/.test(x.webContents.getURL()))?.close()
    })
    await expect.poll(async () => (await mainState(m))?.visible).toBe(false)
    m.setClock('2026-12-23 07:30:00')
    await expect.poll(async () => plain(await win.locator('body').innerText()), { timeout: 150_000, intervals: [3000] }).not.toBe(before)
    await sleep(2000)
    const after = plain(await win.locator('body').innerText())
    log(P, `odłączony panel po północy (23.12 07:30, okno główne w zasobniku): „${after.slice(0, 300)}”`)
    await win.screenshot({ path: join(process.env.FI_ODBIOR_WORK ?? join(tmpdir(), 'fi-odbior'), 'zrzuty', 'IN12-panel-rano.png') })
    await m.trayClick()
    const e1 = await pulpitEnergy(m.page)
    log(P, `Pulpit rano: ${e1}`)
    expect(after).toContain(e1.replace(' zł', ''))
  } finally {
    await m.stop()
  }
})

test('SY.12: start z systemem – tylko ikona, kopia dzienna i dymek bez okna, okno otwiera się zmaksymalizowane', async () => {
  const { dataDir } = useState('rok', `${P}-12`)
  const userData = freshUserData({ prefs: { sounds: { enabled: false } }, tray: { closeToTray: true, launchAtLogin: true, notified: true }, window: { x: 0, y: 0, width: 1200, height: 800, maximized: true } })
  const daily = join(dataDir, 'backups', 'daily')
  const dailyBefore = existsSync(daily) ? readdirSync(daily) : []
  const m = await startMachine({ dataDir, userData, clock: '2026-12-22 08:05:00', hidden: true })
  try {
    await expect.poll(() => m.tooltip(), { timeout: 60_000 }).toContain('Na dziś:')
    const s0 = (await mainState(m))!
    log(P, `start --hidden: okno widoczne=${s0.visible}, dymek „${plain(await m.tooltip()).replace('\n', ' | ')}”, menu ${JSON.stringify(await m.menuLabels())}`)
    expect(s0.visible).toBe(false)
    await expect.poll(() => (existsSync(daily) ? readdirSync(daily).filter((f) => !dailyBefore.includes(f)) : []), { timeout: 120_000, intervals: [2000] }).not.toEqual([])
    log(P, `kopia dzienna bez otwierania okna: ${JSON.stringify(readdirSync(daily).filter((f) => !dailyBefore.includes(f)))}`)
    expect((await mainState(m))!.visible).toBe(false)
    await m.trayClick()
    await expect.poll(async () => (await mainState(m))?.visible).toBe(true)
    await sleep(1000)
    const s1 = (await mainState(m))!
    log(P, `otwarte z ikony: ${JSON.stringify(s1)}`)
    // Xvfb has no window manager: is maximize() effective here at all?
    const probe = await m.app.evaluate(({ BrowserWindow }) => {
      const w = BrowserWindow.getAllWindows().find((x) => !/quick=1|detached=/.test(x.webContents.getURL()))!
      w.unmaximize()
      w.maximize()
      return new Promise((r) => setTimeout(() => r({ maximized: w.isMaximized(), bounds: w.getBounds() }), 1000))
    })
    log(P, `próba laboratorium – maximize() wprost: ${JSON.stringify(probe)}`)
    expect.soft(s1.maximized || !(probe as { maximized: boolean }).maximized, 'okno nie zmaksymalizowane, choć maximize() tu działa').toBe(true)
  } finally {
    await m.stop()
  }
})

async function openFirstOperation(page: Page) {
  await page.getByTestId('nav-operations').click()
  await page.getByTestId('operation-row').first().click()
  await expect(page.getByTestId('operation-editor')).toBeVisible()
}

test('SY.23: zamknięcie Windows z kwotą wpisywaną w polu – zapis przed wyjściem, bez blokowania', async () => {
  const { dataDir } = useState('rok', `${P}-23`)
  const userData = freshUserData()
  const m = await startMachine({ dataDir, userData, clock: '2026-12-21 18:00:00' })
  let id = ''
  try {
    await expect(m.page.getByTestId('page-bridge')).toBeVisible({ timeout: 60_000 })
    await openFirstOperation(m.page)
    const amount = m.page.getByTestId('operation-editor').getByTestId('operation-amount')
    const before = await amount.inputValue()
    await amount.click()
    await amount.fill('777,77')
    await expect(amount).toBeFocused()
    // The record being edited: the one whose amount is the field's before.
    const tx = (await records(dataDir, 'transactions')).filter((t) => t.date === '2026-12-21')
    log(P, `pole kwoty: „${before}” → wpisane 777,77 bez wyjścia z pola; operacje 21.12: ${tx.length}`)
    // Windows shuts down: WM_QUERYENDSESSION, WM_ENDSESSION, then the windows close (app.quit as Electron does it).
    const t0 = Date.now()
    await m.app
      .evaluate(({ app, BrowserWindow }) => {
      const w = BrowserWindow.getAllWindows().find((x) => !/quick=1|detached=/.test(x.webContents.getURL()))!
      w.emit('query-session-end', { preventDefault() {}, reasons: ['shutdown'] })
      w.emit('session-end', { preventDefault() {}, reasons: ['shutdown'] })
      setTimeout(() => app.quit(), 50)
    })
      .catch(() => undefined)
    const proc = m.app.process()
    await expect.poll(() => proc.exitCode !== null || proc.signalCode !== null, { timeout: 60_000 }).toBe(true)
    log(P, `wyjście procesu po ${Date.now() - t0} ms (kod ${proc.exitCode})`)
    const changed = (await records(dataDir, 'transactions')).filter((t) => t.amount === -77777 || t.amount === 77777)
    log(P, `po zamknięciu w folderze: operacje z kwotą 777,77: ${changed.length} ${JSON.stringify(changed.map((t) => ({ id: t.id, date: t.date, counterparty: t.counterparty })))}`)
    expect(changed.length).toBe(1)
    id = String(changed[0]!.id)
  } finally {
    const proc = (() => {
      try {
        return m.app.process()
      } catch {
        return null
      }
    })()
    if (proc && proc.exitCode === null && proc.signalCode === null) await m.stop()
  }
  const m2 = await startMachine({ dataDir, userData, clock: '2026-12-21 18:10:00' })
  try {
    await expect(m2.page.getByTestId('page-bridge')).toBeVisible({ timeout: 60_000 })
    const kept = (await records(dataDir, 'transactions')).find((t) => t.id === id)
    log(P, `po ponownym uruchomieniu: ${JSON.stringify({ id, amount: kept?.amount })}; config.json window ${JSON.stringify((await json(join(userData, 'config.json'))).window)}`)
    expect(Math.abs(Number(kept?.amount))).toBe(77777)
  } finally {
    await m2.stop()
  }
})
