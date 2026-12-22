/**
 * Group „powiad” – notifications of dates (SY.18, LA.19, OP.43, DM.16, IM.53, SA.9, RY.10): the persona `rok` (anchor
 * 21.12.2026, Monday) with cases added to its copy, the app in the tray, the clock moved day after day at 10:00.
 * The morning briefing is off on this machine (its notification comes only when the window opens) – the others are each
 * seen alone or in pairs (from 3 at once they come as one, AP-16).
 */
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { startMachine, useState, sleep, text, type Machine } from './lab'
import { MBANK, prepareTerminy, readJson, screenAfterClick, step, titles, started } from './powiad-pomoc'

const P = 'powiad-terminy'
const MONEY = /\d[\d\s\u00a0]*,\d\d zł/

async function toTray(m: Machine): Promise<void> {
  await m.closeToTray()
  await expect.poll(() => m.windows().then((w) => w.filter((x) => x.visible).length), { timeout: 10_000 }).toBe(0)
}

const results: Record<string, unknown> = {}
const note = (k: string, v: unknown) => {
  results[k] = v
  console.log(`[${P}] ${k}:`, JSON.stringify(v))
}

test('powiadomienia terminowe – dzień po dniu', async () => {
  test.setTimeout(45 * 60_000)
  const { dataDir } = prepareTerminy(P)
  const config = { prefs: { sounds: { enabled: false }, notify: { briefing: false } } }
  let m = started(await startMachine({ dataDir, clock: '2026-12-21 10:00:00', config }), '2026-12-21 10:00:00')
  const userData = m.userData
  try {
    // The start: everything due already comes as one (remembered – never again apart).
    await expect.poll(() => m.notes().then((n) => n.length), { timeout: 90_000 }).toBeGreaterThan(0)
    await sleep(3000)
    note('start', (await m.notes()).map((n) => `${n.title} | ${n.body}`))
    await toTray(m)

    // 22.12 10:00 – Ola's purchase day 31 (DM.16), the monthly fee 3 days late (SY.18/LA.19); no import reminder (day 1).
    let fresh = await step(m, P, '2026-12-22 10:00:00', /Ola/)
    note('d22', titles(fresh))
    const house = fresh.find((n) => n.title === 'Rozliczenie z domownikiem')
    expect.soft(house?.body).toMatch(/^Ola: do oddania 200,00 zł – najstarszy zakup z 21\.11 \(31 dni\)/)
    expect.soft(fresh.find((n) => n.title === 'Stała opłata niezapłacona')?.body).toBe('Stała opłata niezapłacona: Abonament parkingowy 40,00 zł – termin 19.12 minął, brak płatności.')
    expect.soft(fresh.some((n) => /prasowy/.test(n.body))).toBe(false)
    expect.soft(titles(fresh)).not.toContain('Zaległy import z mBanku')
    expect.soft(fresh.some((n) => /ALLEGRO/i.test(n.body))).toBe(false)
    // The click on the household one: Nadchodzące (the settlements) with the same amount.
    const before = (await m.notes()).length
    note('d22-house-click', await screenAfterClick(m, 'Rozliczenie z domownikiem'))
    const radar = await text(m.page)
    note('d22-radar-ola', radar.split('\n').filter((l) => /Ola/.test(l)).slice(0, 6))
    await m.shot('powiad-DM16-radar')
    note('d22-after-click-notes', titles((await m.notes()).slice(before)))
    await toTray(m)
    fresh = await step(m, P, '2026-12-22 10:05:00', null)
    note('d22-again', titles(fresh))
    note('d22-cargo-click', await screenAfterClick(m, 'Stała opłata niezapłacona'))
    await m.shot('powiad-LA19-stale-koszty')

    // The amounts hidden (Ctrl+$) before the return's day passes.
    await m.page.evaluate(() => (window as any).fi.setMachinePrefs({ hideAmounts: true }))
    // RY.10 part 1 (Wednesday 23.12): the watch report moved 3 weeks back.
    await toTray(m)

    // 23.12 10:00 – the return late (OP.43), with the amounts hidden.
    fresh = await step(m, P, '2026-12-23 10:00:00', /Zwrot nie dotarł/)
    note('d23', fresh.map((n) => `${n.title} | ${n.body}`))
    const ret = fresh.find((n) => n.title === 'Zwrot nie dotarł')
    expect.soft(ret?.body).toBeTruthy()
    expect.soft(ret?.body ?? '').not.toMatch(MONEY)
    expect.soft(titles(fresh)).not.toContain('Opłata okresowa wkrótce')
    note('d23-return-click', await screenAfterClick(m, 'Zwrot nie dotarł'))
    note('d23-return-editor', (await m.page.locator('[role="dialog"]').first().innerText().catch(() => '(brak okna)')).slice(0, 300))
    await m.shot('powiad-OP43-klik')
    await m.page.keyboard.press('Escape')
    await m.page.evaluate(() => (window as any).fi.setMachinePrefs({ hideAmounts: false }))
    // Raporty → Raport tygodnia, three weeks back (a choice the Sunday's report must not keep).
    await m.page.keyboard.press('Escape')
    await m.page.locator('nav').getByText('Raporty', { exact: true }).click()
    await m.page.getByTestId('page-reports').getByText('Raport tygodnia', { exact: true }).first().click()
    for (let i = 0; i < 3; i++) await m.page.getByTestId('reports-watch-prev').click()
    note('d23-watch-panel', (await m.page.getByTestId('reports-watch').locator('h2,h3,header').first().innerText().catch(() => '')).trim())
    await toTray(m)

    // 24.12 – the yearly fee 14 days before (SY.18, LA.19).
    fresh = await step(m, P, '2026-12-24 10:00:00', /kominiarski/)
    note('d24', fresh.map((n) => `${n.title} | ${n.body}`))
    expect.soft(fresh.find((n) => /kominiarski/.test(n.body))?.body).toMatch(/^Opłata okresowa: Przegląd kominiarski za 14 dni – 320,00 zł, w odkładce/)
    expect.soft(titles(fresh)).not.toContain('Zaległy import z mBanku')
    note('d24-click', await screenAfterClick(m, /kominiarski/))
    note('d24-cargo-line', (await text(m.page)).split('\n').filter((l) => /kominiarski/i.test(l)).slice(0, 4))
    await toTray(m)

    // 25.12 – the import's 4th day (IM.53) and the buoy 14 days before (SY.18).
    fresh = await step(m, P, '2026-12-25 10:00:00', /Zaległy import/)
    note('d25', fresh.map((n) => `${n.title} | ${n.body}`))
    expect.soft(fresh.find((n) => n.title === 'Zaległy import z mBanku')?.body).toMatch(/mBank: ostatni import 4 dni temu – zaimportuj nowy plik \(w mBanku: Historia/)
    note('d25-import-click', await screenAfterClick(m, 'Zaległy import z mBanku'))
    // The import of the last week's file (Pobrane – the bank's list): the reminder stops.
    await m.app.evaluate(({ dialog }, file) => {
      dialog.showOpenDialog = (async () => ({ canceled: false, filePaths: [file] })) as typeof dialog.showOpenDialog
    }, '/home/user/fi-lab/pliki/rok-nowe-lista.csv')
    await m.page.getByTestId('import-pick').click()
    await expect(m.page.getByTestId('import-run')).toBeEnabled({ timeout: 60_000 })
    await m.page.getByTestId('import-run').click()
    await expect(m.page.getByTestId('import-done')).toBeVisible({ timeout: 60_000 })
    note('d25-lastImport', readJson(join(dataDir, 'fi.json')).settings.import.lastImport[MBANK])
    await toTray(m)
    fresh = await step(m, P, '2026-12-25 16:00:00', null)
    note('d25-again', titles(fresh))

    // 26.12 – after the import: no reminder; the restart on the same computer repeats nothing.
    fresh = await step(m, P, '2026-12-26 10:00:00', null)
    note('d26', fresh.map((n) => `${n.title} | ${n.body}`))
    await m.stop()
    m = started(await startMachine({ dataDir, userData, clock: '2026-12-26 11:00:00', hidden: true, config }), '2026-12-26 11:00:00')
    await sleep(85_000)
    note('d26-restart', (await m.notes()).map((n) => `${n.title} | ${n.body}`))

    // Sunday 27.12 10:00 – the balances (SA.9): mBank (8 days), not Portfel XTB (2 days), never Gotówka.
    fresh = await step(m, P, '2026-12-27 10:00:00', /Potwierdzenie sald/)
    note('d27', fresh.map((n) => `${n.title} | ${n.body}`))
    expect.soft(fresh.filter((n) => n.title === 'Potwierdzenie sald').map((n) => n.body)).toEqual(['Niedziela: porównaj z bankiem saldo – mBank (Ustawienia → Konta).'])
    fresh = await step(m, P, '2026-12-27 12:00:00', null)
    note('d27-noon', titles(fresh))
    note('d27-balances-click', await screenAfterClick(m, 'Potwierdzenie sald'))
    // The switch off on the screen (Ustawienia → Powiadomienia i dźwięki) for the next Sunday.
    await m.page.evaluate(() => localStorage.setItem('fi.settings.tab', 'notify'))
    await m.page.locator('nav').getByText('Ustawienia', { exact: true }).click()
    await m.page.getByText('Powiadomienia i dźwięki', { exact: true }).first().click()
    const sw = m.page.getByTestId('notify-balances')
    await sw.click()
    await expect.poll(() => readJson(join(m.userData, 'config.json')).prefs.notify.balances, { timeout: 15_000 }).toBe(false)
    await m.shot('powiad-SA9-przelacznik')
    await toTray(m)

    // RY.10 – 17:58 nothing, 18:01 the week's report; its click and Raporty from the menu – this week.
    fresh = await step(m, P, '2026-12-27 17:58:00', null)
    note('d27-1758', titles(fresh))
    expect.soft(titles(fresh)).not.toContain('Raport tygodnia')
    fresh = await step(m, P, '2026-12-27 18:01:00', /Raport tygodnia/)
    note('d27-1801', fresh.map((n) => `${n.title} | ${n.body} | ${(n as any).at}`))
    note('d27-watch-click', await screenAfterClick(m, 'Raport tygodnia'))
    note('d27-watch-panel', (await m.page.getByTestId('reports-watch').innerText()).split('\n')[0])
    await m.shot('powiad-RY10-raport')
    await m.page.locator('nav').getByText('Pulpit', { exact: true }).click()
    await m.page.locator('nav').getByText('Raporty', { exact: true }).click()
    note('d27-watch-menu', (await m.page.getByTestId('reports-watch').innerText()).split('\n')[0])
    await toTray(m)
    fresh = await step(m, P, '2026-12-27 20:00:00', null)
    note('d27-2000', titles(fresh))

    // 31.12 – the parents' installment (28.12) 3 days late (SY.18).
    fresh = await step(m, P, '2026-12-31 10:00:00', /Rata pożyczki/)
    note('d31', fresh.map((n) => `${n.title} | ${n.body}`))
    // 3.01 (Sunday, the balances switched off) – no balances; no 3-day reminder yet.
    fresh = await step(m, P, '2027-01-03 10:00:00', null)
    note('j03', fresh.map((n) => `${n.title} | ${n.body}`))
    // 4.01 – the yearly fee 3 days before; 5.01 – the buoy 3 days before.
    fresh = await step(m, P, '2027-01-04 10:00:00', /kominiarski/)
    note('j04', fresh.map((n) => `${n.title} | ${n.body}`))
    fresh = await step(m, P, '2027-01-05 10:00:00', /Wesele/)
    note('j05', fresh.map((n) => `${n.title} | ${n.body}`))
    note('sent', await m.page.evaluate(() => localStorage.getItem('fi.notify.sent')))
  } finally {
    console.log(`[${P}] WYNIKI`, JSON.stringify(results, null, 1))
    await m.stop()
  }
})
