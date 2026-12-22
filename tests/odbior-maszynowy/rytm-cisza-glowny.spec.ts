// Group „rytm”, run 8 – SY.16 (repeat of a finding of rytm-kopie): a notification of the main process in the quiet hours.
// The backup folder is a file from the start (no copy can be written), the computer sleeps 3 days and wakes at 23:30 –
// inside the quiet hours (23:00–05:00) – „Kopie zapasowe nie powstają” is shown at once.
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { startMachine, useState } from './lab'
import { dumper, fmtNotes, hide } from './rytm-pomoc'

test('rytm – powiadomienie procesu głównego w ciszy nocnej', async () => {
  test.setTimeout(10 * 60_000)
  const st = useState('rok', 'rytm-cisza-glowny')
  const dump = dumper('rytm-cisza-glowny')
  const file = join(mkdtempSync(join(tmpdir(), 'fi-rytm-plik-')), 'E')
  writeFileSync(file, 'not a folder')
  const m = await startMachine({ dataDir: st.dataDir, clock: '2026-12-28 22:30:00', env: st.ictjDir ? { FI_ICTJ_DIR: st.ictjDir } : {}, config: { prefs: { sounds: { enabled: false } }, backupDirOverride: file } })
  try {
    await m.page.getByTestId('page-bridge').waitFor({ timeout: 90_000 })
    await m.page.waitForTimeout(5000)
    await hide(m)
    await m.clearNotes()
    await m.app.evaluate(({ powerMonitor }) => void powerMonitor.emit('suspend'))
    m.setClock('2026-12-31 23:30:00')
    await m.page.waitForTimeout(2000)
    await m.app.evaluate(({ powerMonitor }) => void powerMonitor.emit('resume'))
    await expect.poll(async () => (await m.notes()).length, { timeout: 30_000 }).toBeGreaterThan(0).catch(() => undefined)
    const notes = await m.notes()
    dump('2331', { notes: fmtNotes(notes), czasWarszawa: await m.page.evaluate(() => new Date().toLocaleString('pl-PL', { timeZone: 'Europe/Warsaw' })) })
    // The finding: a notification at 23:30, inside the quiet hours (the window's own notifier stays silent then).
    expect(notes.some((n) => n.title === 'Kopie zapasowe nie powstają')).toBe(true)
  } finally {
    await m.stop()
  }
})
