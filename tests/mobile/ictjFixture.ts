// An ICT Trade Journal data folder for the phone's tests (IP15, 1.24.0): what ICTTJ writes and FI reads – `journal.json`,
// `payouts/RRRR/<data>_<id>.json`, `forecasts/<id>.json` – plus what FI must not take (an expense, a copy of a sync tool, a
// broken file, the trades). Synthetic data only (no user's data – CLAUDE.md).
import type { FakeDrive } from './fakeGraph'

export const ICTJ_FOLDER = 'ICT Trade Journal'
export const W1 = '01KPAY00000000000000000001'
export const W2 = '01KPAY00000000000000000002'
export const R1 = '01KPAY00000000000000000003'
export const X1 = '01KPAY00000000000000000004'
export const BROKEN = '01KPAY00000000000000000005'
export const F1 = '01KPRGN0000000000000000001'
export const G1 = '01KG0000000000000000000001'

/** One payout file as ICTTJ 1.20.0 writes it (amounts in złote, as ICTTJ keeps them). */
export function payoutJson(id: string, kind: string, date: string, amount: number, pool: string, extra: Record<string, unknown> = {}): string {
  return `${JSON.stringify(
    { schemaVersion: 1, id, createdAt: `${date}T10:00:00.000Z`, updatedAt: `${date}T10:00:00.000Z`, kind, date, amount, pool, note: '', categoryId: null, goal: null, ...extra },
    null,
    2
  )}\n`
}

export function forecastJson(id: string, name: string, firstMonth: string, goals: Array<{ id: string; name: string; month: number; amount: number | null }>, updatedAt = '2026-10-05T10:00:00.000Z'): string {
  return `${JSON.stringify({ schemaVersion: 1, id, createdAt: '2026-09-01T10:00:00.000Z', updatedAt, name, currency: 'PLN', firstMonth, goals: goals.map((g) => ({ ...g, enabled: true, flexible: false })), draws: { rate: [0.1, 0.2] } }, null, 2)}\n`
}

/** The files of the example folder (path → content), relative to the folder. */
export function ictjFiles(): Record<string, string> {
  return {
    'journal.json': `${JSON.stringify({ schemaVersion: 1, settings: {} }, null, 2)}\n`,
    [`payouts/2026/2026-10-16_${W1}.json`]: payoutJson(W1, 'withdrawal', '2026-10-16', 1200, 'current'),
    [`payouts/2026/2026-10-02_${W2}.json`]: payoutJson(W2, 'withdrawal', '2026-10-02', 333.33, 'goals'),
    [`payouts/2026/2026-10-10_${R1}.json`]: payoutJson(R1, 'return', '2026-10-10', 500, 'surplus'),
    [`payouts/2026/2026-10-11_${X1}.json`]: payoutJson(X1, 'expense', '2026-10-11', 80, 'current', { categoryId: '01KPAY00000000000000000009' }),
    // A copy of a sync tool (not ICTTJ's name) and a broken file: left out / a warning.
    [`payouts/2026/2026-10-16_${W1}-PC.json`]: payoutJson(W1, 'withdrawal', '2026-10-16', 9999, 'current'),
    [`payouts/2026/2026-10-12_${BROKEN}.json`]: '{ zepsuty',
    [`forecasts/${F1}.json`]: forecastJson(F1, 'Plan', '2026-10', [{ id: G1, name: 'Wakacje', month: 4, amount: 3000 }]),
    // What FI never reads.
    'trades/2026/2026-10-16_01KTRADE0000000000000001.json': '{"schemaVersion":1}\n',
    'screens/zrzut.json': '{}\n'
  }
}

/** The example folder written on the fake OneDrive (by ICTTJ on a computer); `folder` – its place. */
export function seedIctj(drive: FakeDrive, folder = ICTJ_FOLDER, files: Record<string, string> = ictjFiles()): void {
  for (const [rel, content] of Object.entries(files)) drive.put(`${folder}/${rel}`, content)
}
