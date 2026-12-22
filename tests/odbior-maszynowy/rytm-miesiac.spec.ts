// Group „rytm”, run 2 – the turn of the month and of the year (persona „rok”, anchor 21.12.2026): 31.12.2026 23:00 →
// through midnight → 1.01.2027 05:01 / 09:00 → 2.01 → 7.01 23:50 → 8.01. MO.4, PR.11, RY.22, RY.21 (part), SY.19 (part),
// PM.14 (part), PM.19, RY.25. Each step „Zakończ” → clock → start (the same userData), the midnight ones with the app running.
import { test } from '@playwright/test'
import { startMachine, useState, type Machine } from './lab'
import { bridge, dumper, fmtNotes, go, inbox, month, monthsCsv, report, textOf, where } from './rytm-pomoc'

test('rytm – przełom miesiąca i roku (31.12.2026 → 8.01.2027)', async () => {
  test.setTimeout(60 * 60_000)
  const st = useState('rok', 'rytm-miesiac')
  const dump = dumper('rytm-miesiac')
  const env: Record<string, string> = st.ictjDir ? { FI_ICTJ_DIR: st.ictjDir } : {}
  let userData: string | undefined
  const run = async (clock: string, fn: (m: Machine) => Promise<void>) => {
    const m = await startMachine({ dataDir: st.dataDir, userData, clock, env })
    userData = m.userData
    try {
      await m.page.getByTestId('page-bridge').waitFor({ timeout: 90_000 })
      await m.page.waitForTimeout(5000)
      await fn(m)
      dump(`bledy-${clock}`, m.errors)
    } finally {
      await m.stop()
    }
  }

  await run('2026-12-31 23:00:00', async (m) => {
    dump('3112-2300-notes', fmtNotes(await m.notes()))
    dump('3112-2300-pulpit', await bridge(m.page))
    dump('3112-2300-plan', await month(m.page))
    dump('3112-2300-meldunki', await inbox(m.page))
    await m.shot('MO.4-3112-2300-pulpit')
    m.setClock('2026-12-31 23:59:20')
    await go(m.page, '1', 'page-bridge')
    await m.page.waitForTimeout(1500)
    dump('3112-2359-pulpit', await bridge(m.page))
    await m.page.waitForTimeout(100_000)
    // No restart, no navigation: what the bridge shows by itself after midnight.
    dump('0101-0001-pulpit-sam', { subtitle: await textOf(m.page, 'page-subtitle'), dzien: await textOf(m.page, 'bridge-day'), tooltip: await m.tooltip(), notes: fmtNotes(await m.notes()) })
    await m.shot('MO.4-0101-0001-pulpit')
    dump('0101-0001-pulpit', await bridge(m.page))
    dump('0101-0001-plan', await month(m.page))
    // RY.22: the block must not be there before 05:00? (the month ended at midnight – the spec: after the month's end)
    m.setClock('2027-01-01 05:01:00')
    await m.page.waitForTimeout(3000)
    await m.page.mouse.move(300, 300)
    await m.page.waitForTimeout(3000)
    dump('0101-0501-plan', await month(m.page))
    await m.shot('RY.22-0101-plan')
    dump('0101-0501-notes', fmtNotes(await m.notes()))
  })

  await run('2027-01-01 09:00:00', async (m) => {
    await m.page.waitForTimeout(5000)
    dump('0101-0900-notes', fmtNotes(await m.notes()))
    dump('0101-0900-pulpit', await bridge(m.page))
    const plan = await month(m.page)
    dump('0101-0900-plan', plan)
    await m.shot('PM.14-0101-plan')
    dump('0101-0900-meldunki', await inbox(m.page))
    dump('0101-0900-raport-mies', await report(m.page, 'Podsumowanie miesiąca', 'reports-debrief'))
    dump('0101-0900-rok', { select: await m.page.getByRole('radio', { name: 'Przegląd roczny' }).click().then(() => m.page.waitForTimeout(800)).then(() => m.page.getByTestId('reports-year-select').inputValue()), opcje: await m.page.getByTestId('reports-year-select').locator('option').allInnerTexts() })
    dump('0101-0900-csv', await monthsCsv(m, '2026-11-01', '2027-01-01'))
    // Clicks of the notifications.
    const notes = await m.notes()
    for (const re of [/Podsumowanie miesiąca/, /Przegląd roczny/, /Podsumowanie dnia/]) {
      const n = notes.find((x) => re.test(`${x.title}\n${x.body}`))
      if (!n) {
        dump(`klik-${re.source}`, '(brak powiadomienia osobno – może w zbiorczym)')
        continue
      }
      await go(m.page, '2', 'page-operations')
      await m.clickNote(re)
      await m.page.waitForTimeout(2500)
      dump(`klik-${re.source}`, { ekran: await where(m.page), rok: await m.page.getByTestId('reports-year-select').inputValue().catch(() => null) })
    }
  })

  await run('2027-01-02 10:00:00', async (m) => {
    dump('0201-1000-notes', fmtNotes(await m.notes()))
    await go(m.page, '0', 'page-reports')
    await m.page.getByRole('radio', { name: 'Przegląd roczny' }).click()
    await m.page.waitForTimeout(1000)
    dump('0201-1000-rok', { select: await m.page.getByTestId('reports-year-select').inputValue(), opcje: await m.page.getByTestId('reports-year-select').locator('option').allInnerTexts(), tekst: (await textOf(m.page, 'reports-year')).slice(0, 1500) })
    await m.shot('RY.25-0201-przeglad')
    dump('0201-1000-plan', await month(m.page))
  })

  await run('2027-01-07 23:50:00', async (m) => {
    dump('0701-2350-pulpit', await bridge(m.page))
    const p = await month(m.page)
    dump('0701-2350-plan', p)
    dump('0701-2350-meldunki', await inbox(m.page))
    m.setClock('2027-01-08 00:00:20')
    await go(m.page, '1', 'page-bridge')
    await m.page.waitForTimeout(100_000)
    dump('0801-0002-pulpit', await bridge(m.page))
    dump('0801-0002-plan', await month(m.page))
    dump('0801-0002-meldunki', await inbox(m.page))
  })

  await run('2027-01-08 10:00:00', async (m) => {
    dump('0801-1000-notes', fmtNotes(await m.notes()))
    dump('0801-1000-pulpit', await bridge(m.page))
    dump('0801-1000-plan', await month(m.page))
    await m.page.getByTestId('header-month-prev').click()
    await m.page.waitForTimeout(1200)
    dump('0801-1000-plan-grudzien', { podsumowanie: await textOf(m.page, 'month-debrief'), calosc: (await m.page.getByTestId('page-month').innerText()).replace(/\s*\n\s*/g, ' | ').slice(0, 5000) })
    await m.shot('PM.19-0801-grudzien')
    dump('0801-1000-raport-mies', await report(m.page, 'Podsumowanie miesiąca', 'reports-debrief'))
    dump('0801-1000-csv', await monthsCsv(m, '2026-11-01', '2027-01-08'))
  })
})
