// Group „rytm”, run 5 – DA.16 part 1: the app only in the tray (started hidden, the window never shown) through midnight;
// the daily copy of the new date within the hour (the main process's hourly check – real time), nothing notified in
// the quiet hours (SY.16), the tray's tooltip of the new day. About 65 min of real time.
import { test } from '@playwright/test'
import { startMachine, useState } from './lab'
import { backups, dumper, fmtNotes } from './rytm-pomoc'

test('rytm – kopia dzienna w zasobniku przez północ (godzina)', async () => {
  test.setTimeout(80 * 60_000)
  const st = useState('rok', 'rytm-godzina')
  const dump = dumper('rytm-godzina')
  const m = await startMachine({ dataDir: st.dataDir, clock: '2026-12-21 23:52:00', hidden: true, env: st.ictjDir ? { FI_ICTJ_DIR: st.ictjDir } : {} })
  const t0 = Date.now()
  const dir = `${st.dataDir}/backups`
  try {
    await m.page.waitForTimeout(20_000)
    dump('start', { daily: backups(dir, 'daily'), notes: fmtNotes(await m.notes()), tooltip: await m.tooltip(), okna: (await m.windows()).map((w) => w.visible) })
    let seen: number | null = null
    let tooltipAfter: string | null = null
    while (Date.now() - t0 < 66 * 60_000) {
      await m.page.waitForTimeout(30_000)
      const d = backups(dir, 'daily')
      const min = Math.round((Date.now() - t0) / 60_000)
      if (min >= 12 && !tooltipAfter) {
        tooltipAfter = await m.tooltip()
        dump('po-polnocy', { min, tooltip: tooltipAfter, daily: d, notes: fmtNotes(await m.notes()) })
      }
      if (d.includes('2026-12-22.zip')) {
        seen = min
        break
      }
    }
    dump('wynik', { kopia2212PoMinutach: seen, daily: backups(dir, 'daily'), notes: fmtNotes(await m.notes()), tooltip: await m.tooltip(), okna: (await m.windows()).map((w) => w.visible) })
  } finally {
    await m.stop()
  }
})
