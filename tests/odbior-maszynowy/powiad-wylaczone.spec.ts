/**
 * Group „powiad” – the switches of Ustawienia → Powiadomienia i dźwięki (every point's „wyłączone – nie przychodzi”):
 * the persona's copy prepared as for powiad-terminy (the return late, Ola's purchase, the fees, the import 6 days old)
 * plus ICTTJ, a fresh computer (nothing remembered) on Sunday 27.12 18:05 with the switches off in its config.json –
 * everything due at once would come; with them off only the morning briefing may come, naming nothing switched off.
 * The control with the switches on is the same start in powiad-terminy (its bundle names them all).
 */
import { expect, test } from '@playwright/test'
import { startMachine, sleep } from './lab'
import { prepareTerminy } from './powiad-pomoc'

const OFF = ['low', 'overrun', 'asteroid', 'cargo', 'importOverdue', 'balances', 'watch', 'ictj', 'loans', 'house', 'plans', 'accounts', 'cargoWatch', 'anomalies', 'returns', 'debriefing']

for (const on of [false, true]) {
  test(`przełączniki powiadomień ${on ? 'włączone (kontrola)' : 'wyłączone'}`, async () => {
    test.setTimeout(10 * 60_000)
    const { dataDir, ictjDir } = prepareTerminy(`powiad-wylaczone-${on ? 'on' : 'off'}`)
    const notify = Object.fromEntries(OFF.map((k) => [k, on]))
    const m = await startMachine({ dataDir, clock: '2026-12-27 18:05:00', env: { FI_ICTJ_DIR: ictjDir! }, config: { prefs: { sounds: { enabled: false }, notify } } })
    try {
      await expect.poll(() => m.notes().then((n) => n.length), { timeout: 90_000 }).toBeGreaterThan(0)
      await sleep(5000)
      await m.closeToTray()
      // A notifier's minute more in the tray (nothing waiting for the window's opening).
      await sleep(70_000)
      const notes = await m.notes()
      console.log(`[powiad-wylaczone ${on}]`, JSON.stringify(notes.map((n) => `${n.title} | ${n.body}`), null, 1))
      const said = notes.map((n) => `${n.title}\n${n.body}`).join('\n')
      const named = ['Zwrot nie dotarł', 'Rozliczenie z domownikiem', 'Opłata okresowa', 'Stała opłata', 'Zaległy import', 'Nadchodzących', 'Potwierdzenie sald', 'Raport tygodnia', 'ICTTJ', 'Nietypowa', 'Koperta', 'Budżet na dziś', 'Przydział dnia', 'Rata pożyczki']
      const present = named.filter((t) => said.includes(t))
      console.log(`[powiad-wylaczone ${on}] obecne:`, JSON.stringify(present))
      if (on) expect.soft(present.length).toBeGreaterThan(8)
      else expect.soft(present).toEqual([])
    } finally {
      await m.stop()
    }
  })
}
