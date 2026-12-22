// Group „rytm”, run 4 – the backups in the tray and the computer's sleep (persona „rok”, a backup folder of its own):
// DA.16 (the weekly copy on Monday, the warning after 3 days with the folder away – once a day), SY.22 (sleep → the clock
// moved → wake: powerMonitor 'suspend' / 'resume' emitted – an approximation of Windows' sleep), SY.16 (a notification of
// the main process in the quiet hours?). The hourly copy without the window: rytm-kopie-godzina.spec.ts.
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { startMachine, useState, type Machine } from './lab'
import { backups, bridge, dumper, fmtNotes, go, hide, textOf, trayOpen, where } from './rytm-pomoc'

const emit = (m: Machine, ev: 'suspend' | 'resume') => m.app.evaluate(({ powerMonitor }, e) => void powerMonitor.emit(e as 'resume'), ev)

test('rytm – kopie w zasobniku i uśpienie', async () => {
  test.setTimeout(40 * 60_000)
  const st = useState('rok', 'rytm-kopie')
  const dump = dumper('rytm-kopie')
  const pendrive = join(mkdtempSync(join(tmpdir(), 'fi-rytm-pendrive-')), 'E')
  mkdirSync(pendrive, { recursive: true })
  const m = await startMachine({
    dataDir: st.dataDir,
    clock: '2026-12-27 20:50:00',
    env: st.ictjDir ? { FI_ICTJ_DIR: st.ictjDir } : {},
    config: { prefs: { sounds: { enabled: false } }, backupDirOverride: pendrive }
  })
  const dir = () => {
    const sub = existsSync(pendrive) && statSync(pendrive).isDirectory() ? readdirSync(pendrive) : []
    return sub.length ? join(pendrive, sub[0]!) : join(st.dataDir, 'backups')
  }
  const files = () => ({ dir: dir(), daily: backups(dir(), 'daily'), weekly: backups(dir(), 'weekly'), mtimes: backups(dir(), 'daily').map((f) => `${f} ${statSync(join(dir(), 'daily', f)).mtime.toISOString()}`) })
  try {
    await m.page.getByTestId('page-bridge').waitFor({ timeout: 90_000 })
    await m.page.waitForTimeout(8000)
    dump('2712-start', { files: files(), notes: fmtNotes(await m.notes()), tooltip: await m.tooltip() })
    await hide(m)
    // RY.17: the tray's evening answers with the window hidden – answered by a notification?
    dump('2712-ukryte', { visibility: await m.page.evaluate(() => document.visibilityState) })
    m.setClock('2026-12-27 21:00:10')
    await m.clearNotes()
    await m.clickMenu('Przypomnij za 30 min')
    await m.page.waitForTimeout(3000)
    dump('2712-przypomnij', { notes: fmtNotes(await m.notes()), snooze: await m.page.evaluate(() => Object.keys(localStorage).filter((k) => /evening|snooze/i.test(k)).map((k) => `${k}=${localStorage.getItem(k)}`)) })
    await m.clickMenu('Dziś bez wydatków')
    await m.page.waitForTimeout(3000)
    dump('2712-bez-wydatkow', { notes: fmtNotes(await m.notes()) })
    m.setClock('2026-12-27 22:00:00')
    await m.page.waitForTimeout(2000)
    await m.clearNotes()

    // ---- SY.22: sleep at 22:00, the clock moved to Monday 08:00, wake.
    await emit(m, 'suspend')
    m.setClock('2026-12-28 08:00:00')
    await m.page.waitForTimeout(3000)
    await emit(m, 'resume')
    await expect.poll(() => backups(dir(), 'daily').includes('2026-12-28.zip'), { timeout: 60_000 }).toBe(true).catch(() => undefined)
    dump('2812-0800-po-wybudzeniu', { files: files(), tooltip: await m.tooltip() })
    await m.page.waitForTimeout(75_000)
    dump('2812-0801-powiadomienia', { notes: fmtNotes(await m.notes()), tooltip: await m.tooltip() })
    await trayOpen(m)
    await m.page.waitForTimeout(3000)
    dump('2812-otwarcie', { ekran: await where(m.page), notes: fmtNotes(await m.notes()) })
    await go(m.page, '2', 'page-operations')
    dump('2812-operacje', { okres: await textOf(m.page, 'header-month-label') })

    // ---- DA.16: the backup folder away („pendrive” unplugged – the folder replaced by a file, no copy can be written).
    await hide(m)
    m.setClock('2026-12-28 09:00:00')
    rmSync(pendrive, { recursive: true, force: true })
    writeFileSync(pendrive, 'not a folder')
    await m.clearNotes()
    await emit(m, 'resume')
    await m.page.waitForTimeout(8000)
    dump('2812-0900-odlaczony', { notes: fmtNotes(await m.notes()) })
    m.setClock('2026-12-31 09:30:00')
    await emit(m, 'resume')
    await m.page.waitForTimeout(8000)
    dump('3112-0930-po-3-dniach', { notes: fmtNotes(await m.notes()) })
    await emit(m, 'resume')
    await m.page.waitForTimeout(8000)
    m.setClock('2026-12-31 10:45:00')
    await emit(m, 'resume')
    await m.page.waitForTimeout(8000)
    dump('3112-1045-znowu', { notes: fmtNotes(await m.notes()) })
    await trayOpen(m)
    await m.page.keyboard.press('Control+Comma')
    await m.page.getByTestId('settings-tab-folder').click({ timeout: 20_000 })
    await m.page.waitForTimeout(1500)
    dump('3112-ustawienia', { wiek: await textOf(m.page, 'backup-age'), calosc: (await m.page.locator('main').first().innerText()).replace(/\s*\n\s*/g, ' | ').slice(0, 3000) })
    await m.shot('DA.16-ustawienia-kopie')
    await go(m.page, '1', 'page-bridge')

    // ---- sleep across the month's end; wake in the quiet hours (02:00) – a notification of the main process then?
    await hide(m)
    m.setClock('2026-12-31 22:00:00')
    await m.page.waitForTimeout(2000)
    await m.clearNotes()
    await emit(m, 'suspend')
    m.setClock('2027-01-01 02:00:00')
    await m.page.waitForTimeout(2000)
    await emit(m, 'resume')
    await m.page.waitForTimeout(75_000)
    dump('0101-0200-w-ciszy', { notes: fmtNotes(await m.notes()), tooltip: await m.tooltip() })
    await emit(m, 'suspend')
    m.setClock('2027-01-01 08:00:00')
    await emit(m, 'resume')
    await m.page.waitForTimeout(75_000)
    dump('0101-0800', { notes: fmtNotes(await m.notes()), tooltip: await m.tooltip() })
    await trayOpen(m)
    await m.page.waitForTimeout(3000)
    dump('0101-0800-otwarcie', { ekran: await where(m.page), notes: fmtNotes(await m.notes()) })
    await go(m.page, '2', 'page-operations')
    dump('0101-operacje', { okres: await textOf(m.page, 'header-month-label') })
    dump('0101-pulpit', await bridge(m.page))
    dump('bledy', m.errors)
  } finally {
    await m.stop()
  }
})
