// Group „rytm”, run 3 – the year further on (persona „rok”): 31.01.2027 (Sunday) 18:05 → 23:55 → 1.02 10:00, 28.02, 1.03,
// 15.03 15:35 / 16:05 (US on summer time, Poland not yet), 16.04, 27.04, 30.04, 1.05, 31.05 → 1.06. RY.11, SY.19 (part),
// RA.9, PM.14 (part), RY.7 (Silver Bullet gone – D117). Each step „Zakończ” → clock → start (the same userData).
import { test } from '@playwright/test'
import { startMachine, useState, type Machine } from './lab'
import { bridge, dumper, fmtNotes, go, month, report, textOf, trayOpen, waitNote, where } from './rytm-pomoc'

async function radar(m: Machine): Promise<Record<string, string>> {
  await go(m.page, '7', 'page-radar')
  const body = (await m.page.getByTestId('page-radar').innerText()).replace(/\s*\n\s*/g, ' | ')
  const i = body.indexOf('PIT-38')
  return { pit: await textOf(m.page, 'radar-pit38'), wokol: i < 0 ? '(brak PIT-38 na ekranie)' : body.slice(Math.max(0, i - 300), i + 300) }
}

test('rytm – rok dalej (31.01 → 1.06.2027)', async () => {
  test.setTimeout(80 * 60_000)
  const st = useState('rok', 'rytm-rok')
  const dump = dumper('rytm-rok')
  const env: Record<string, string> = st.ictjDir ? { FI_ICTJ_DIR: st.ictjDir } : {}
  let userData: string | undefined
  const run = async (clock: string, fn: (m: Machine) => Promise<void>) => {
    const m = await startMachine({ dataDir: st.dataDir, userData, clock, env })
    userData = m.userData
    try {
      await m.page.getByTestId('page-bridge').waitFor({ timeout: 90_000 })
      await m.page.waitForTimeout(6000)
      await fn(m)
      dump(`bledy-${clock}`, m.errors)
    } finally {
      await m.stop()
    }
  }
  const day = (tag: string) => async (m: Machine) => {
    dump(`${tag}-notes`, fmtNotes(await m.notes()))
    dump(`${tag}-pulpit`, await bridge(m.page))
    dump(`${tag}-plan`, await month(m.page))
  }

  await run('2027-01-31 18:05:00', async (m) => {
    dump('3101-1805-notes', fmtNotes(await m.notes()))
    await m.closeToTray()
    await waitNote(m, /Raport tygodnia/, 90_000)
    dump('3101-1805-notes-po', fmtNotes(await m.notes()))
    if ((await m.notes()).some((n) => /Raport tygodnia/.test(n.title))) {
      await m.clickNote(/Raport tygodnia/)
      await m.page.waitForTimeout(2500)
      dump('3101-1805-klik', await where(m.page))
    }
    if (!(await m.windows()).some((w) => w.visible && !/quick/.test(w.url))) await trayOpen(m)
    const w = await report(m.page, 'Raport tygodnia', 'page-reports')
    dump('3101-1805-raport-tygodnia', w)
    await m.shot('RY.11-3101-raport')
    dump('3101-1805-pulpit', await bridge(m.page))
    dump('3101-1805-plan', await month(m.page))
    dump('3101-1805-radar', await radar(m))
    m.setClock('2027-01-31 23:55:00')
    await m.page.waitForTimeout(3000)
    dump('3101-2355-radar', await radar(m))
  })
  await run('2027-02-01 10:00:00', async (m) => {
    await day('0102')(m)
    dump('0102-radar', await radar(m))
    await m.shot('RA.9-0102-radar')
  })
  await run('2027-02-28 10:00:00', day('2802'))
  await run('2027-03-01 10:00:00', day('0103'))
  await run('2027-03-15 15:35:00', async (m) => {
    const look = async (tag: string) => {
      await go(m.page, '1', 'page-bridge')
      const body = await m.page.locator('body').innerText()
      dump(`RY.7-${tag}`, { silver: /silver|bullet/i.test(body), ny: /\bNY\b|Nowego Jorku/.test(body), podsumowanie: (await bridge(m.page)).podsumowanie })
    }
    await look('1535')
    await go(m.page, '0', 'page-reports')
    dump('RY.7-1535-raporty', { silver: /silver|bullet/i.test(await m.page.locator('body').innerText()) })
    m.setClock('2027-03-15 16:05:00')
    await m.page.waitForTimeout(2000)
    await look('1605')
    await m.shot('RY.7-1605-pulpit')
  })
  for (const [clock, tag] of [
    ['2027-04-16 10:00:00', '1604'],
    ['2027-04-27 10:00:00', '2704'],
    ['2027-04-30 10:00:00', '3004'],
    ['2027-05-01 10:00:00', '0105']
  ] as const)
    await run(clock, async (m) => {
      await m.closeToTray()
      await m.page.waitForTimeout(70_000)
      dump(`${tag}-notes`, fmtNotes(await m.notes()))
      await trayOpen(m)
      dump(`${tag}-radar`, await radar(m))
      if (tag === '3004' || tag === '0105') {
        dump(`${tag}-pulpit`, await bridge(m.page))
        dump(`${tag}-plan`, await month(m.page))
      }
      if (tag === '1604') await m.shot('RA.9-1604-radar')
    })
  await run('2027-05-31 10:00:00', async (m) => {
    await day('3105')(m)
    m.setClock('2027-06-01 10:00:00')
    await go(m.page, '1', 'page-bridge')
    await m.page.waitForTimeout(80_000)
    dump('0106-bez-restartu', await bridge(m.page))
    dump('0106-plan', await month(m.page))
    dump('0106-notes', fmtNotes(await m.notes()))
  })
})
