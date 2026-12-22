// ICT-1 (przegląd poprawności 22.12.2026, przegląd R1): the computer's ICTTJ source gives the windows the time of a newer
// read even when nothing in ICTTJ changed – at most every ICTJ_READ_SHOWN_MS (the screens are not woken at every read of
// 30 s). The docking's list judges a docking written since the folder last changed by the time of the read it has
// (`DeliveriesInput.entriesReadAt`): before, a snapshot published only on a change kept the time of that change, and a
// docking of an entry deleted in ICTTJ before it – made on a phone offline on an older copy – stayed „docked” with its
// pool until the next change in ICTTJ.
import { promises as fs } from 'node:fs'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { deliveries } from '@shared/calc/dock'
import { ICTJ_READ_SHOWN_MS, type IctjSnapshot } from '@shared/ictj'
import { dockingSchema, MBANK_ACCOUNT_ID, SCHEMA_VERSION, transactionSchema } from '@shared/schema'
import { IctjSource } from '../../src/main/ictj/source'

// Synthetic data only.
const A = '01KPAY00000000000000000001'
const W = '01KPAY00000000000000000009' // deleted in ICTTJ at 09:00, docked on a phone at 10:00
const TX = '01KTXN00000000000000000009'
const payout = (id: string, date: string, amount: number) => ({
  schemaVersion: 1,
  id,
  createdAt: `${date}T10:00:00.000Z`,
  updatedAt: `${date}T10:00:00.000Z`,
  kind: 'withdrawal',
  date,
  amount,
  pool: 'current',
  note: '',
  categoryId: null,
  goal: null
})

async function write(root: string, rel: string, data: unknown): Promise<void> {
  const file = join(root, rel)
  await fs.mkdir(join(file, '..'), { recursive: true })
  await fs.writeFile(file, `${JSON.stringify(data, null, 2)}\n`)
}

const temps: string[] = []
const sources: IctjSource[] = []
afterEach(async () => {
  for (const s of sources.splice(0)) s.stop()
  vi.useRealTimers()
  for (const d of temps.splice(0)) await rm(d, { recursive: true, force: true })
})

const tx = transactionSchema.parse({
  schemaVersion: SCHEMA_VERSION,
  id: TX,
  createdAt: '2026-10-19T08:00:00.000Z',
  updatedAt: '2026-10-19T08:00:00.000Z',
  date: '2026-10-19',
  accountId: MBANK_ACCOUNT_ID,
  kind: 'trading',
  amount: 100000,
  counterparty: 'XTB S.A.',
  bank: { key: 'xtb-w', description: 'XTB S.A.', importedAt: '2026-10-19T08:00:00.000Z' }
})
const docking = dockingSchema.parse({
  schemaVersion: SCHEMA_VERSION,
  id: '01KDCK00000000000000000009',
  createdAt: '2026-10-20T10:00:00.000Z',
  updatedAt: '2026-10-20T10:00:00.000Z',
  date: '2026-10-19',
  transactionId: TX,
  ictjEntryId: W,
  entryDate: '2026-10-19',
  pool: 'goals',
  split: null
})

/** The docking's list of a window with the snapshot it has (`deliveriesOfLists` – the same input). */
const listOf = (shown: IctjSnapshot) =>
  deliveries({
    entries: shown.entries,
    transactions: [tx],
    dockings: [docking],
    start: '2026-10-01',
    today: '2026-10-20',
    skipped: [],
    ictjOn: true,
    entriesComplete: shown.complete !== false,
    unreadEntries: shown.unread,
    entriesReadAt: shown.readAt,
    coveredTo: null
  }).find((d) => d.transaction?.id === TX)

describe('ICT-1 (przegląd R1): czas nowszego odczytu ICTTJ dochodzi do okna bez zmiany w ICTTJ', () => {
  it('ICT-1: odczyt o minutę późniejszy – bez nowej migawki; o 2 min – nowa, a dokowanie sprzed niej jest wpisu usuniętego', async () => {
    const base = await mkdtemp(join(tmpdir(), 'fi-ict1-'))
    temps.push(base)
    const root = join(base, 'ICTJ')
    await write(root, 'journal.json', { schemaVersion: 1, settings: {} })
    await write(root, `payouts/2026/2026-10-16_${A}.json`, payout(A, '2026-10-16', 500))
    vi.useFakeTimers({ toFake: ['Date'] })
    // W was deleted at 09:00: the read of 09:00:05 is the last change the windows got.
    vi.setSystemTime(new Date('2026-10-20T09:00:05.000Z'))
    const seen: IctjSnapshot[] = []
    const src = new IctjSource({ onSnapshot: (s) => seen.push(s), log: () => undefined })
    sources.push(src)
    expect((await src.setDir(root)).entries.map((e) => e.id)).toEqual([A])
    expect(seen.map((s) => s.readAt)).toEqual(['2026-10-20T09:00:05.000Z'])
    // A minute later, nothing changed: no new snapshot for the screens.
    vi.setSystemTime(new Date('2026-10-20T09:01:05.000Z'))
    await src.refresh()
    expect(seen).toHaveLength(1)
    // The phone's docking of 10:00 synced: with the snapshot of 09:00:05 it cannot be judged – before: never, until ICTTJ changed.
    expect(listOf(seen.at(-1)!)).toMatchObject({ state: 'docked', entryGone: false })
    // The reads go on: one ICTJ_READ_SHOWN_MS after the docking (and long after the last one the windows got) goes to them.
    vi.setSystemTime(new Date(Date.parse('2026-10-20T10:00:00.000Z') + ICTJ_READ_SHOWN_MS))
    await src.refresh()
    expect(seen).toHaveLength(2)
    expect(seen.at(-1)!.readAt).toBe(new Date(Date.parse('2026-10-20T10:00:00.000Z') + ICTJ_READ_SHOWN_MS).toISOString())
    expect(listOf(seen.at(-1)!)).toMatchObject({ key: `tx:${TX}`, state: 'pending', entryGone: true })
  })
})
