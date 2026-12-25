// Group „rytm”, run 1 – the evening, the night and the mornings a day after the persona's anchor (D1+1 = Tue 22.12.2026 –
// the persona's entries of 21.12 were made after 21:00, so its evening report counts as done):
// SY.16, RY.17, SW.20, MO.16, RY.3, MO.19 / RY.7 (Silver Bullet gone – D117), DW.5 (no freeze – T729), SY.11-like day turn.
// One start, the clock moved forward while the app runs; a restart for the 04:30 start (RY.3 c).
import { existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { moreFields, pickCategory } from '../e2e/forms'
import { startMachine, useState, type Machine } from './lab'
import { bridge, cat, dumper, fmtNotes, go, hide, textOf, trayOpen, waitNote, where } from './rytm-pomoc'

const FILTER_KEY = 'fi.operations.filter'

async function quick(m: Machine) {
  const before = m.app.windows().length
  const accel = (await m.shortcuts()).find((s) => s.ok === true)?.accel
  const open = (await m.windows()).some((w) => /quick/.test(w.url) && w.visible)
  if (accel && !open) await m.pressShortcut(accel)
  else await m.page.evaluate('window.fi.quickOpen()')
  let q = m.app.windows().find((w) => w.url().includes('quick=1'))
  for (let i = 0; i < 150 && !q; i++) {
    await m.page.waitForTimeout(100)
    q = m.app.windows().find((w) => w.url().includes('quick=1'))
  }
  if (!q) throw new Error(`brak okna szybkiego wpisu (${before})`)
  await q.getByTestId('quick-amount').waitFor({ state: 'visible', timeout: 15_000 })
  return { q, accel }
}

test('rytm – wieczór, noc, poranki (D1 21.12.2026)', async () => {
  test.setTimeout(60 * 60_000)
  const st = useState('rok', 'rytm-dzien')
  const dump = dumper('rytm-dzien')
  let m = await startMachine({ dataDir: st.dataDir, clock: '2026-12-22 20:55:00', env: st.ictjDir ? { FI_ICTJ_DIR: st.ictjDir } : {} })
  const userData = m.userData
  try {
    await m.page.getByTestId('page-bridge').waitFor({ timeout: 90_000 })
    await m.page.waitForTimeout(4000)
    dump('start', { notes: fmtNotes(await m.notes()), menu: await m.menuLabels(), tooltip: await m.tooltip(), shortcuts: await m.shortcuts() })
    // A filter of Operations stored on this computer (B88): expenses only.
    await m.page.evaluate((k) => localStorage.setItem(k, JSON.stringify({ kinds: ['expense'] })), FILTER_KEY)
    await m.page.reload()
    await m.page.getByTestId('page-bridge').waitFor({ timeout: 60_000 })
    await go(m.page, '2', 'page-operations')
    const storedBefore = await m.page.evaluate((k) => localStorage.getItem(k), FILTER_KEY)
    dump('operacje-przed', { stored: storedBefore, sums: await textOf(m.page, 'operations-sums') })
    await go(m.page, '1', 'page-bridge')
    dump('pulpit-2055', await bridge(m.page))
    await m.clearNotes()
    await hide(m)

    // ---- 21:00 – the evening report (SY.16 part 1, RY.17).
    const ev = await waitNote(m, /Wieczorne dopisanie/, 360_000)
    dump('2100-wieczorne', { note: ev, all: fmtNotes(await m.notes()) })
    if (ev) await m.clickNote(/Wieczorne dopisanie/)
    else await m.clickMenu('Wieczorne dopisanie')
    await expect.poll(() => where(m.page), { timeout: 15_000 }).toContain('page-operations')
    await m.page.waitForTimeout(1500)
    dump('2100-klik', {
      ekran: await where(m.page),
      okres: await textOf(m.page, 'header-month-label'),
      baner: (await m.page.locator('main').first().innerText()).slice(0, 600).replace(/\s*\n\s*/g, ' | '),
      stored: await m.page.evaluate((k) => localStorage.getItem(k), FILTER_KEY),
      wiersze: await m.page.getByTestId('operation-row').count()
    })
    await m.shot('RY.17-klik-wieczorne')
    await go(m.page, '1', 'page-bridge')
    await hide(m)
    await m.clearNotes()
    await m.clickMenu('Wieczorne dopisanie')
    await m.page.waitForTimeout(3000)
    dump('menu-wieczorne', { okna: await m.windows(), ekran: await where(m.page), stored: await m.page.evaluate((k) => localStorage.getItem(k), FILTER_KEY) })
    await hide(m)
    await m.clickMenu('Przypomnij za 30 min')
    await m.page.waitForTimeout(3000)
    dump('menu-przypomnij', { notes: fmtNotes(await m.notes()), okna: (await m.windows()).map((w) => w.visible) })
    await m.clickMenu('Dziś bez wydatków')
    await m.page.waitForTimeout(3000)
    dump('menu-bez-wydatkow', { notes: fmtNotes(await m.notes()), okna: (await m.windows()).map((w) => w.visible) })

    // ---- 23:30 – the quiet hours (SW.20, SY.16 part 2).
    m.setClock('2026-12-22 23:30:00')
    await m.page.waitForTimeout(2000)
    await m.clearNotes()
    const cases: Array<{ id: string; kind: 'refundable' | 'expense'; amount: string; name: string; category: string; plan?: boolean }> = [
      { id: 'a', kind: 'refundable', amount: '60', name: 'Nocny domownik RYTM', category: cat(101) },
      { id: 'b', kind: 'expense', amount: '250', name: 'Nocny plan RYTM', category: cat(602), plan: true },
      { id: 'c', kind: 'expense', amount: '50', name: 'Nocny impuls RYTM', category: cat(101) }
    ]
    for (const c of cases) {
      const { q, accel } = await quick(m)
      await moreFields(q)
      const first = { accel, godzina: await q.getByTestId('quick-time').inputValue(), cisza: await q.getByText('cisza nocna', { exact: true }).count() }
      if (c.kind === 'refundable') await q.getByRole('radio', { name: /^Za: / }).first().click()
      await q.getByTestId('quick-amount').click()
      await q.getByTestId('quick-amount').fill(c.amount)
      await q.getByTestId('quick-counterparty').fill(c.name)
      await pickCategory(q, 'quick-category', c.category)
      // An entry opened at night has no hour (D167 P1): only one typed is asked about.
      await q.getByTestId('quick-time').fill('23:30')
      await q.getByTestId('quick-time').press('Tab')
      await q.waitForTimeout(500)
      const log = await q.getByTestId('quick-log').innerText().catch(() => '(brak)')
      // Enter without the confirmation first: refused?
      await q.getByTestId('quick-amount').press('Enter')
      await q.waitForTimeout(800)
      const refusal = q.isClosed() ? '(zamknięte)' : await q.getByTestId('quick-message').innerText().catch(() => '')
      if (!q.isClosed()) {
        if (c.plan) await q.getByTestId('quick-log').getByRole('radio', { name: 'plan' }).click()
        if (await q.getByTestId('quick-log-note').count()) await q.getByTestId('quick-log-note').fill(`notka ${c.id}`)
        if (await q.getByTestId('quick-night-ok').count()) await q.getByTestId('quick-night-ok').check()
        await q.getByTestId('quick-amount').press('Enter')
        await m.page.waitForTimeout(1500)
      }
      const quickVisible = async () => (await m.windows()).some((w) => /quick/.test(w.url) && w.visible)
      const msg = q.isClosed() ? '' : await q.getByTestId('quick-message').innerText().catch(() => '')
      let after = `komunikat: ${msg}`
      try {
        await expect.poll(quickVisible, { timeout: 10_000 }).toBe(false)
      } catch {
        after += ` || okno zostało otwarte: ${await q.getByTestId('quick-message').innerText().catch(() => '')}`
        await q.getByTestId('quick-close').click().catch(() => undefined)
        await m.page.waitForTimeout(1500)
      }
      dump(`2330-${c.id}`, { first, log: log.replace(/\n/g, ' | '), odmowa: refusal, poZapisie: after })
    }
    // The verdicts of the operation editor for the three.
    await trayOpen(m)
    await go(m.page, '2', 'page-operations')
    for (const c of cases) {
      const row = m.page.getByTestId('operation-row').filter({ hasText: c.name }).first()
      const found = await row.count()
      let editor = '(brak wiersza)'
      if (found) {
        const rowText = (await row.innerText()).replace(/\s*\n\s*/g, ' | ')
        await row.click()
        await m.page.getByTestId('operation-editor').waitFor({ timeout: 15_000 })
        await m.page.waitForTimeout(600)
        editor = `${rowText} ## ${await textOf(m.page, 'operation-night-status')} ## ${await textOf(m.page, 'operation-night')}`
        if (c.id === 'c') await m.shot('SW.20-edytor-c')
        await m.page.keyboard.press('Escape')
        await m.page.waitForTimeout(500)
      }
      dump(`2330-edytor-${c.id}`, editor)
    }
    await go(m.page, '1', 'page-bridge')
    dump('2330-pulpit', await bridge(m.page))
    await hide(m)
    await m.page.waitForTimeout(75_000)
    dump('2330-powiadomienia-w-ciszy', fmtNotes(await m.notes()))

    // ---- through midnight with the window open (the day's turn).
    m.setClock('2026-12-22 23:58:40')
    await trayOpen(m)
    await go(m.page, '1', 'page-bridge')
    dump('2358-pulpit', { ...(await bridge(m.page)), tooltip: await m.tooltip() })
    await m.page.waitForTimeout(110_000)
    dump('0000-pulpit-bez-restartu', { subtitle: await textOf(m.page, 'page-subtitle'), dzien: await textOf(m.page, 'bridge-day'), tooltip: await m.tooltip(), notes: fmtNotes(await m.notes()) })
    await go(m.page, '2', 'page-operations')
    await hide(m)
    m.setClock('2026-12-23 04:30:00')
    await m.page.waitForTimeout(65_000)
    await m.clearNotes()
    await trayOpen(m)
    await m.page.waitForTimeout(3000)
    dump('0430-otwarcie', { ekran: await where(m.page), notes: fmtNotes(await m.notes()) })
    await hide(m)
    m.setClock('2026-12-23 05:02:00')
    await m.page.waitForTimeout(70_000)
    dump('0502-ukryte-przed-otwarciem', fmtNotes(await m.notes()))
    await trayOpen(m)
    await m.page.waitForTimeout(3000)
    dump('0502-otwarcie', { ekran: await where(m.page), notes: fmtNotes(await m.notes()) })
    await m.shot('RY.3-0502-pulpit')
    await go(m.page, '2', 'page-operations')
    await hide(m)
    await trayOpen(m)
    await m.page.waitForTimeout(3000)
    dump('0502-drugie-otwarcie', { ekran: await where(m.page), notes: fmtNotes(await m.notes()) })
    const briefings = (await m.notes()).filter((n) => n.title === 'Podsumowanie dnia')
    if (briefings.length) {
      await go(m.page, '2', 'page-operations')
      await m.clickNote(briefings.length - 1)
      await m.page.waitForTimeout(2000)
      dump('0502-klik-podsumowania', await where(m.page))
    }

    // ---- MO.19: 16:30 Warsaw = 10:30 New York (EST) – the Silver Bullet frame is gone (D117).
    for (const t of ['2026-12-23 16:31:00', '2026-12-23 17:06:00']) {
      m.setClock(t)
      await m.page.waitForTimeout(2000)
      await go(m.page, '1', 'page-bridge')
      const body = await m.page.locator('body').innerText()
      dump(`MO.19-${t.slice(11, 16)}`, { silver: /silver|bullet/i.test(body), ny: /\bNY\b|Nowego Jorku/.test(body), podsumowanie: (await bridge(m.page)).podsumowanie })
    }
    await m.shot('MO.19-1631-pulpit')
    dump('DW.5-folder-game', existsSync(join(st.dataDir, 'game')) ? readdirSync(join(st.dataDir, 'game')) : '(brak folderu game)')

    // ---- RY.3 b / MO.16 variant: the window left on screen through the night, the first mouse move after 05:00.
    m.setClock('2026-12-23 22:00:00')
    await go(m.page, '2', 'page-operations')
    await m.page.mouse.move(300, 300)
    await m.page.waitForTimeout(65_000)
    await m.clearNotes()
    m.setClock('2026-12-24 05:10:00')
    await m.page.waitForTimeout(70_000)
    dump('2312-0510-bez-ruchu', { ekran: await where(m.page), notes: fmtNotes(await m.notes()) })
    await m.page.mouse.move(400, 350)
    await m.page.mouse.move(420, 360)
    await m.page.waitForTimeout(3000)
    dump('2312-0510-pierwszy-ruch', { ekran: await where(m.page), notes: fmtNotes(await m.notes()) })
    await go(m.page, '2', 'page-operations')
    await m.page.waitForTimeout(40_000)
    await m.page.mouse.move(200, 200)
    await m.page.waitForTimeout(3000)
    dump('2312-0510-drugi-ruch', { ekran: await where(m.page), notes: fmtNotes(await m.notes()) })

  } finally {
    await m.stop()
  }

  // ---- RY.3 d (own start) and RY.3 c: the start at 04:30 hidden (in the quiet hours), the opening at 05:05.
  m = await startMachine({ dataDir: st.dataDir, userData, clock: '2026-12-26 04:30:00', hidden: true, env: st.ictjDir ? { FI_ICTJ_DIR: st.ictjDir } : {} })
  try {
    await m.page.waitForTimeout(80_000)
    dump('2512-0430-start-ukryty', { notes: fmtNotes(await m.notes()), okna: (await m.windows()).map((w) => w.visible) })
    m.setClock('2026-12-26 05:05:00')
    await m.page.waitForTimeout(70_000)
    dump('2512-0505-ukryty', fmtNotes(await m.notes()))
    await trayOpen(m)
    await m.page.waitForTimeout(3000)
    dump('2512-0505-otwarcie', { ekran: await where(m.page), notes: fmtNotes(await m.notes()) })
    // RY.3 d: next morning, the evening notification of the day before clicked while hidden.
    await go(m.page, '1', 'page-bridge')
    m.setClock('2026-12-26 21:00:30')
    await hide(m)
    await waitNote(m, /Wieczorne dopisanie/, 150_000)
    m.setClock('2026-12-27 05:20:00')
    await m.page.waitForTimeout(70_000)
    const before = fmtNotes(await m.notes())
    if ((await m.notes()).some((n) => n.title === 'Wieczorne dopisanie')) await m.clickNote(/Wieczorne dopisanie/)
    await m.page.waitForTimeout(4000)
    dump('2612-0520-klik-starego', { przed: before, ekran: await where(m.page), po: fmtNotes(await m.notes()) })
    await m.shot('RY.3-d-klik')
  } finally {
    await m.stop()
  }
})
