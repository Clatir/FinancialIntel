// The phone's docking (1.24.0, IP15, IP24): FI's data folder and ICT Trade Journal's folder on the fake OneDrive – one for
// the spec and the screenshots. Synthetic data only (CLAUDE.md): ICTTJ's folder holds what ICTTJ writes and FI reads
// (`journal.json`, the payouts of the days around today, a scenario of the forecast) and what FI never reads (the trades).
import { addDays, addMonths, warsawNow } from '../../src/shared/calc/dates'
import type { FakeDrive } from '../mobile/fakeGraph'
import { ICTJ_FOLDER, forecastJson, payoutJson } from '../mobile/ictjFixture'
import { seedDrive, zl } from './server'

export { ICTJ_FOLDER }
export const FOLDER = 'FinancialIntel'
export const MBANK = '01KDEFACC00000000000000001'
export const WALLET = '01KDEFACC00000000000000002'
/** The mBank inflow from XTB today (1 000 zł) – the pair of `PAID`. */
export const INFLOW = '01KPHDK0000000000000000001'
/** Today's payout of the pool Bieżące with its mBank inflow. */
export const PAID = '01KPAYD0000000000000000001'
/** A payout of the pool Cele 10 days ago without a pair in mBank: past its 3 working days – Portfel XTB. */
export const OLD = '01KPAYD0000000000000000002'
/** Today's payout without a pair: within its 3 working days – it waits for the bank. */
export const FRESH = '01KPAYD0000000000000000003'
export const PLAN = '01KPRGND000000000000000001'
/** The scenario's goal (its id is FI's goal's – the computers' and the phone's alike). */
export const TRIP = '01KGD000000000000000000001'

/** The days of the example: today and the old payout's (10 days before – past its 3 working days, holidays or not). */
export function dockDays(): { today: string; old: string; month: string } {
  const { date: today, month } = warsawNow()
  return { today, old: addDays(today, -10), month }
}

/**
 * FI's folder: the budget from the month before (the hull with a target – the pool Bieżące stays in the shields unless
 * split), the mBank inflow from XTB today; `forecast` – the scenario of ICTTJ chosen on a computer (its goal is the ship's).
 */
export function seedBudget(drive: FakeDrive, o: { forecast?: boolean } = {}): void {
  const { today, month } = dockDays()
  const start = `${addMonths(month, -1)}-01`
  seedDrive(drive, FOLDER, {
    settings: (s) => ({
      ...s,
      shipName: 'Sokół',
      // The month approved: on days 1–7 „Nowy miesiąc” would ask about the paired inflow instead of the list.
      budget: { ...s.budget, start, monthApproved: month },
      layers: { ...s.layers, assumedCosts: zl(3000) },
      ictj: { ...s.ictj, forecastId: o.forecast ? PLAN : null }
    }),
    records: {
      balances: [{ date: start, accountId: MBANK, kind: 'opening', amount: zl(20000) }],
      months: [{ month: addMonths(month, -1), salary: zl(4000), envelopes: {} }],
      transactions: [{ id: INFLOW, date: today, accountId: MBANK, kind: 'trading', amount: zl(1000), counterparty: 'XTB S.A.' }]
    }
  })
}

/** ICTTJ's files (relative to its folder): three payouts, one scenario, a trade FI never reads. */
export function ictjDockFiles(): Record<string, string> {
  const { today, old, month } = dockDays()
  const at = (day: string, id: string) => `payouts/${day.slice(0, 4)}/${day}_${id}.json`
  return {
    'journal.json': `${JSON.stringify({ schemaVersion: 1, settings: {} }, null, 2)}\n`,
    [at(today, PAID)]: payoutJson(PAID, 'withdrawal', today, 1000, 'current'),
    [at(old, OLD)]: payoutJson(OLD, 'withdrawal', old, 500, 'goals'),
    [at(today, FRESH)]: payoutJson(FRESH, 'withdrawal', today, 300, 'current'),
    [`forecasts/${PLAN}.json`]: forecastJson(PLAN, 'Plan wakacyjny', month, [{ id: TRIP, name: 'Wakacje', month: 3, amount: 3000 }]),
    [`trades/${today.slice(0, 4)}/${today}_01KTRADED000000000000001.json`]: '{"schemaVersion":1}\n'
  }
}

/** ICTTJ's folder written on OneDrive (by ICTTJ on a computer); `folder` – its place from the drive's root. */
export function seedIctjDock(drive: FakeDrive, folder = ICTJ_FOLDER, files: Record<string, string> = ictjDockFiles()): void {
  for (const [rel, content] of Object.entries(files)) drive.put(`${folder}/${rel}`, content)
}

/** ICTTJ's folder as it is (path → content): the phone never changes it. */
export function ictjState(drive: FakeDrive, folder = ICTJ_FOLDER): Record<string, string | null> {
  return Object.fromEntries(drive.files(folder).map((f) => [f, drive.read(`${folder}/${f}`)]))
}
