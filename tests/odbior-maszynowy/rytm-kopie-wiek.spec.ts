// Group „rytm”, run 7 – DA.16, the Settings' warning of an old newest copy: the persona's copies (today's daily and this
// week's weekly already there – nothing new is written) dated 5 days back on the disk (the lab's libfaketime does not move
// the files' times), Ustawienia → Folder i kopie. Then 2 days back – no warning.
import { readdirSync, utimesSync } from 'node:fs'
import { join } from 'node:path'
import { test } from '@playwright/test'
import { startMachine, useState } from './lab'
import { dumper, textOf } from './rytm-pomoc'

function age(dir: string, days: number): void {
  const t = new Date(Date.parse('2026-12-21T09:00:00Z') - days * 86_400_000)
  for (const sub of readdirSync(dir)) for (const f of readdirSync(join(dir, sub))) utimesSync(join(dir, sub, f), t, t)
}

test('rytm – ostrzeżenie o starej kopii w Ustawieniach', async () => {
  test.setTimeout(10 * 60_000)
  const dump = dumper('rytm-kopie-wiek')
  for (const days of [5, 2]) {
    const st = useState('rok', `rytm-wiek-${days}`)
    age(join(st.dataDir, 'backups'), days)
    const m = await startMachine({ dataDir: st.dataDir, clock: '2026-12-21 10:00:00', env: st.ictjDir ? { FI_ICTJ_DIR: st.ictjDir } : {} })
    try {
      await m.page.getByTestId('page-bridge').waitFor({ timeout: 90_000 })
      await m.page.waitForTimeout(4000)
      await m.page.keyboard.press('Control+Comma')
      await m.page.getByTestId('settings-tab-folder').click({ timeout: 20_000 })
      await m.page.waitForTimeout(1500)
      dump(`${days}-dni`, { wiek: await textOf(m.page, 'backup-age'), stale: await m.page.getByTestId('backup-age').getAttribute('data-stale').catch(() => null), pliki: readdirSync(join(st.dataDir, 'backups', 'daily')) })
      if (days === 5) {
        await m.page.getByTestId('backup-age').scrollIntoViewIfNeeded()
        await m.shot('DA.16-starsza-niz-3-dni')
      }
    } finally {
      await m.stop()
    }
  }
})
