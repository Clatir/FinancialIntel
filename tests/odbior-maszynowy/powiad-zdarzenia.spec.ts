/**
 * Group „powiad” – notifications of events with the app in the tray (DO.20, IM.37, ME.9; SY.17 – ICTTJ and mBank):
 * a new payout copied into the machine's ICTTJ folder (one, then three at once), a file of mBank in Pobrane, a double
 * charge imported. The persona `rok` on its anchor 21.12.2026; ICTTJ's folder only read (checksums before and after).
 */
import { copyFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { cp1250, listaCsv, type BankEvent } from '../audyt/persona'
import { startMachine, useState, sleep, text, type Machine } from './lab'
import { checksums, readJson, screenAfterClick, since, step, titles, waitNotes, started } from './powiad-pomoc'

const P = 'powiad-zdarzenia'

const results: Record<string, unknown> = {}
const note = (k: string, v: unknown) => {
  results[k] = v
  console.log(`[${P}] ${k}:`, JSON.stringify(v))
}

async function toTray(m: Machine): Promise<void> {
  await m.closeToTray()
  await expect.poll(() => m.windows().then((w) => w.filter((x) => x.visible).length), { timeout: 10_000 }).toBe(0)
}

function payout(ictjDir: string, id: string, date: string, amount: number): string {
  const p = { schemaVersion: 1, id, createdAt: `${date}T19:00:00.000Z`, updatedAt: `${date}T19:00:00.000Z`, kind: 'withdrawal', date, amount, pool: 'current', note: '', categoryId: null, goal: null }
  const dir = join(ictjDir, 'payouts', date.slice(0, 4))
  mkdirSync(dir, { recursive: true })
  const file = join(dir, `${date}_${id}.json`)
  writeFileSync(file, `${JSON.stringify(p, null, 2)}\n`)
  return file.slice(ictjDir.length)
}

async function pickFile(m: Machine, file: string): Promise<void> {
  await m.app.evaluate(({ dialog }, f) => {
    dialog.showOpenDialog = (async () => ({ canceled: false, filePaths: [f] })) as typeof dialog.showOpenDialog
  }, file)
  await m.page.getByTestId('import-pick').click()
}

async function runImport(m: Machine): Promise<void> {
  await expect(m.page.getByTestId('import-run')).toBeEnabled({ timeout: 60_000 })
  await m.page.getByTestId('import-run').click()
  await expect(m.page.getByTestId('import-done')).toBeVisible({ timeout: 60_000 })
}

test('powiadomienia o zdarzeniach – ICTTJ, plik mBanku, podwójne obciążenie', async () => {
  test.setTimeout(40 * 60_000)
  const { dataDir, ictjDir } = useState('rok', P)
  const config = { prefs: { sounds: { enabled: false }, notify: { briefing: false } } }
  const env = { FI_ICTJ_DIR: ictjDir!, FI_BANK_FILES_POLL_MS: '5000' }
  const sumsBefore = checksums(ictjDir!)
  let m = started(await startMachine({ dataDir, clock: '2026-12-21 10:00:00', config, env }), '2026-12-21 10:00:00')
  const userData = m.userData
  const added: string[] = []
  try {
    await expect.poll(() => m.notes().then((n) => n.length), { timeout: 90_000 }).toBeGreaterThan(0)
    await sleep(3000)
    note('start', (await m.notes()).map((n) => `${n.title} | ${n.body}`))
    await toTray(m)

    // DO.20 / SY.17: one new payout in the tray – a notification at once (the folder's watcher), not at the minute.
    let from = (await m.notes()).length
    const t0 = Date.now()
    added.push(payout(ictjDir!, '01KAZ70000000000000000P001', '2026-12-21', 2200))
    let fresh = await waitNotes(m, from, /ICTTJ/, 50_000)
    note('do20-one', { after_s: Math.round((Date.now() - t0) / 1000), notes: fresh.map((n) => `${n.title} | ${n.body}`) })
    expect.soft(fresh.map((n) => `${n.title} | ${n.body}`.replace(/\u00a0/g, ' '))).toEqual(['Nowa wypłata w ICTTJ do podziału | 2 200,00 zł · pula Bieżące · 21.12'])
    note('do20-one-click', await screenAfterClick(m, from))
    const dialog = m.page.getByTestId('docking-dialog')
    const opened = await dialog.waitFor({ timeout: 10_000 }).then(() => true, () => false)
    note('do20-one-dialog', opened ? (await dialog.innerText()).replace(/\s+/g, ' ').slice(0, 300) : '(brak okna)')
    note('do20-one-errors', m.errors.slice())
    await m.shot('powiad-DO20-klik-z-zasobnika')
    if (opened) await m.page.keyboard.press('Escape')
    // The same with the window on screen (not in the tray): a payout, its notification clicked.
    from = (await m.notes()).length
    added.push(payout(ictjDir!, '01KAZ70000000000000000P00A', '2026-12-21', 1100))
    fresh = await waitNotes(m, from, /ICTTJ/, 50_000)
    note('do20-visible', fresh.map((n) => `${n.title} | ${n.body}`))
    await m.clickNote(/1\s100,00/)
    const opened2 = await dialog.waitFor({ timeout: 10_000 }).then(() => true, () => false)
    note('do20-visible-dialog', opened2 ? (await dialog.innerText()).replace(/\s+/g, ' ').slice(0, 300) : '(brak okna)')
    await m.shot('powiad-DO20-klik-okno-widoczne')
    if (opened2) await m.page.keyboard.press('Escape')
    // The bridge's own row opens the window (the dialog itself works).
    const row = m.page.getByTestId('docking-row').first()
    if (await row.count()) {
      await row.click()
      note('do20-row-dialog', await dialog.waitFor({ timeout: 10_000 }).then(() => 'otwarte', () => '(brak okna)'))
      await m.page.keyboard.press('Escape')
    }
    await toTray(m)

    // Three at once: one notification.
    from = (await m.notes()).length
    added.push(payout(ictjDir!, '01KAZ70000000000000000P002', '2026-12-21', 300))
    added.push(payout(ictjDir!, '01KAZ70000000000000000P003', '2026-12-21', 400))
    added.push(payout(ictjDir!, '01KAZ70000000000000000P004', '2026-12-21', 500))
    const t3 = Date.now()
    fresh = await waitNotes(m, from, /ICTTJ/, 90_000)
    note('do20-three-after_s', Math.round((Date.now() - t3) / 1000))
    await sleep(8000)
    fresh = await since(m, from)
    note('do20-three', fresh.map((n) => `${n.title} | ${n.body}`))
    note('do20-three-click', await screenAfterClick(m, from))
    note('do20-three-dialog', await m.page.getByTestId('docking-dialog').waitFor({ timeout: 5_000 }).then(() => 'otwarte', () => '(brak okna)'))
    await m.shot('powiad-DO20-trzy-klik')
    await m.page.keyboard.press('Escape')
    await toTray(m)

    // IM.37 / SY.17: the bank's file in Pobrane.
    const downloads = await m.app.evaluate(() => process.env.FI_DOWNLOADS_DIR as string)
    from = (await m.notes()).length
    copyFileSync('/home/user/fi-lab/pliki/rok-nowe-lista.csv', join(downloads, 'lista_operacji_20261221.csv'))
    fresh = await waitNotes(m, from, /mBanku/, 90_000)
    note('im37', fresh.map((n) => `${n.title} | ${n.body}`))
    fresh = await step(m, P, '2026-12-21 10:30:00', null)
    note('im37-minute-later', titles(fresh))
    note('im37-click', await screenAfterClick(m, 'Nowy plik z mBanku'))
    await expect.soft(m.page.getByTestId('import-file')).toBeVisible({ timeout: 30_000 })
    note('im37-import-file', (await m.page.getByTestId('import-file').innerText().catch(() => '(brak)')).replace(/\s+/g, ' '))
    await m.shot('powiad-IM37-import')

    // The restart on the same computer: the file's notification and the payouts' are not repeated.
    await m.stop()
    m = started(await startMachine({ dataDir, userData, clock: '2026-12-21 11:00:00', hidden: true, config, env }), '2026-12-21 11:00:00')
    await sleep(85_000)
    note('restart', (await m.notes()).map((n) => `${n.title} | ${n.body}`))

    // ME.9: the file imported, then a double charge (ALLEGRO twice, two days in a row).
    await m.trayClick()
    await sleep(2000)
    await m.page.locator('nav').getByText('Import', { exact: true }).click()
    await pickFile(m, join(downloads, 'lista_operacji_20261221.csv'))
    await runImport(m)
    // The import's own notices (its new operations) come first – a notifier's minute in the tray.
    await toTray(m)
    fresh = await step(m, P, '2026-12-21 11:10:00', null)
    note('after-import', fresh.map((n) => `${n.title} | ${n.body}`))
    await m.trayClick()
    await sleep(2000)
    const card = (d: string, merchant: string, amount: number): BankEvent => ({ ref: merchant, date: d, op: 'ZAKUP PRZY UŻYCIU KARTY', title: `${merchant} /TESTOWO`, who: '  ', acct: "''", amount })
    const double = join(downloads, 'podwojne.csv')
    writeFileSync(double, cp1250(listaCsv([card('2026-12-18', 'ALLEGRO', -12999), card('2026-12-19', 'ALLEGRO', -12999)], '2026-12-18', '2026-12-19')))
    from = (await m.notes()).length
    await m.page.locator('nav').getByText('Pulpit', { exact: true }).click()
    await m.page.locator('nav').getByText('Import', { exact: true }).click()
    await pickFile(m, double)
    await runImport(m)
    await toTray(m)
    fresh = await waitNotes(m, from, /Nietypowa/, 90_000)
    note('me9', fresh.map((n) => `${n.title} | ${n.body}`))
    const signal = fresh.findIndex((n) => /Dwa obciążenia/.test(n.body))
    note('me9-click', signal < 0 ? '(brak powiadomienia o podwójnym obciążeniu)' : await screenAfterClick(m, from + signal))
    note('me9-screen', (await text(m.page)).split('\n').filter((l) => /ALLEGRO|Allegro|129,99/.test(l)).slice(0, 6))
    await m.shot('powiad-ME9-klik')
    await toTray(m)
    // The restart: the signal not repeated.
    await m.stop()
    m = started(await startMachine({ dataDir, userData, clock: '2026-12-21 12:30:00', hidden: true, config, env }), '2026-12-21 12:30:00')
    await sleep(85_000)
    note('me9-restart', (await m.notes()).map((n) => `${n.title} | ${n.body}`))
    fresh = await step(m, P, '2026-12-21 13:00:00', null)
    note('me9-again', titles(fresh))

    // Switched off: anomalies (another double charge) and ICTTJ (another payout) – nothing.
    await m.page.evaluate(() => (window as any).fi.setMachinePrefs({ notify: { anomalies: false, ictj: false } }))
    await m.trayClick()
    await sleep(2000)
    await m.page.locator('nav').getByText('Import', { exact: true }).click()
    const double2 = join(downloads, 'podwojne2.csv')
    writeFileSync(double2, cp1250(listaCsv([card('2026-12-20', 'ZOOPLUS', -8999), card('2026-12-21', 'ZOOPLUS', -8999)], '2026-12-20', '2026-12-21')))
    await pickFile(m, double2)
    await runImport(m)
    from = (await m.notes()).length
    await toTray(m)
    added.push(payout(ictjDir!, '01KAZ70000000000000000P005', '2026-12-21', 600))
    fresh = await step(m, P, '2026-12-21 14:00:00', null)
    note('off', fresh.map((n) => `${n.title} | ${n.body}`))
    note('sent', await m.page.evaluate(() => localStorage.getItem('fi.notify.sent')))
  } finally {
    await m.stop()
    // ICTTJ's folder only read: every file there before is unchanged, nothing else but the payouts copied in by the test.
    const after = checksums(ictjDir!)
    const changed = Object.keys(sumsBefore).filter((k) => after[k] !== sumsBefore[k])
    const extra = Object.keys(after).filter((k) => !(k in sumsBefore) && !added.includes(k))
    note('ictj-folder', { changed, extra, files: Object.keys(after).length })
    console.log(`[${P}] WYNIKI`, JSON.stringify(results, null, 1))
    void readJson
  }
})
