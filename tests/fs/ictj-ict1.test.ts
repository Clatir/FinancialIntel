// ICT-1 (przegląd poprawności 22.12.2026, przeglądy R1–R2): the computer's ICTTJ source gives the windows the time of a
// newer read even when nothing in ICTTJ changed – at most every ICTJ_READ_SHOWN_MS (the screens are not woken at every read
// of 30 s). The docking's list takes a docking for one of an entry deleted in ICTTJ only for a read ENTRY_GONE_GRACE_MS
// after the window first saw the docking (`DeliveriesInput.dockingSeenAt` – the window's memory): the entry's file was on
// OneDrive before the docking, yet may come here after it (a laptop woken after hours – R2: the newer read without it made
// the inflow „do podziału” again and „Podziel” wrote a docking without its entry and pool). A docking of an entry deleted
// before it – made on a phone offline on an older copy – is said so after the grace (R1: before, never until ICTTJ changed).
import { promises as fs } from 'node:fs'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { deliveries, ENTRY_GONE_GRACE_MS } from '@shared/calc/dock'
import { ICTJ_READ_SHOWN_MS, type IctjSnapshot } from '@shared/ictj'
import { dockingSchema, MBANK_ACCOUNT_ID, SCHEMA_VERSION, transactionSchema } from '@shared/schema'
import { IctjSource } from '../../src/main/ictj/source'

// Synthetic data only.
const A = '01KPAY00000000000000000001'
const W = '01KPAY00000000000000000009' // deleted in ICTTJ at 09:00, docked on a phone at 10:00
const X = '01KPAY00000000000000000007' // added in ICTTJ at 08:00, docked on a phone at 08:10 – its file late on a laptop
const TX = '01KTXN00000000000000000009'
const TX_X = '01KTXN00000000000000000007'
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

const txX = transactionSchema.parse({ ...tx, id: TX_X, date: '2026-10-20', amount: 70000, bank: { key: 'xtb-x', description: 'XTB S.A.', importedAt: '2026-10-20T08:05:00.000Z' } })
const dockingX = dockingSchema.parse({
  ...docking,
  id: '01KDCK00000000000000000007',
  createdAt: '2026-10-20T08:10:00.000Z',
  updatedAt: '2026-10-20T08:10:00.000Z',
  date: '2026-10-20',
  transactionId: TX_X,
  ictjEntryId: X,
  entryDate: '2026-10-20',
  pool: 'current'
})

/**
 * The docking's list of a window with the snapshot it has (`deliveriesOfLists` – the same input), the window having first
 * seen the docking at `seen`.
 */
const listOf = (shown: IctjSnapshot, seen: string, d = docking, t = tx) =>
  deliveries({
    entries: shown.entries,
    transactions: [t],
    dockings: [d],
    start: '2026-10-01',
    today: '2026-10-20',
    skipped: [],
    ictjOn: true,
    entriesComplete: shown.complete !== false,
    unreadEntries: shown.unread,
    entriesReadAt: shown.readAt,
    dockingSeenAt: () => Date.parse(seen),
    coveredTo: null
  }).find((x) => x.transaction?.id === t.id)

const at = (iso: string, plusMs = 0) => new Date(Date.parse(iso) + plusMs)

async function ictjFolder(): Promise<string> {
  const base = await mkdtemp(join(tmpdir(), 'fi-ict1-'))
  temps.push(base)
  const root = join(base, 'ICTJ')
  await write(root, 'journal.json', { schemaVersion: 1, settings: {} })
  await write(root, `payouts/2026/2026-10-16_${A}.json`, payout(A, '2026-10-16', 500))
  return root
}

describe('ICT-1 (przeglądy R1–R2): czas nowszego odczytu ICTTJ dochodzi do okna, a wpis usunięty dopiero po okresie łaski', () => {
  it('ICT-1: odczyt o minutę późniejszy – bez nowej migawki; o 2 min – nowa; dokowanie zrobione po usunięciu wpisu – „wpis usunięty” dopiero po okresie łaski od jego przyjścia', async () => {
    const root = await ictjFolder()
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
    // The phone's docking of 10:00 came here at 10:00:30: the snapshot of 09:00:05 cannot judge it.
    const came = '2026-10-20T10:00:30.000Z'
    expect(listOf(seen.at(-1)!, came)).toMatchObject({ state: 'docked', entryGone: false })
    // A read ICTJ_READ_SHOWN_MS after it goes to the window – still within the grace: docked.
    vi.setSystemTime(at(came, ICTJ_READ_SHOWN_MS))
    await src.refresh()
    expect(seen).toHaveLength(2)
    expect(seen.at(-1)!.readAt).toBe(at(came, ICTJ_READ_SHOWN_MS).toISOString())
    expect(listOf(seen.at(-1)!, came)).toMatchObject({ state: 'docked', entryGone: false })
    // The reads go on: one the grace after the docking came – the entry deleted, the inflow to split again.
    vi.setSystemTime(at(came, ENTRY_GONE_GRACE_MS))
    await src.refresh()
    expect(seen).toHaveLength(3)
    expect(listOf(seen.at(-1)!, came)).toMatchObject({ key: `tx:${TX}`, state: 'pending', entryGone: true })
  })

  it('ICT-1 (przegląd R2): laptop budzi się po godzinach, OneDrive przynosi dokowanie przed plikiem wpisu – nowszy odczyt bez wpisu nie jest usunięciem; plik przychodzi – zadokowany z nim', async () => {
    const root = await ictjFolder()
    vi.useFakeTimers({ toFake: ['Date'] })
    // The laptop's last read before sleep (07:00): X not in ICTTJ yet. X added at 08:00, docked on the phone at 08:10.
    vi.setSystemTime(new Date('2026-10-20T07:00:00.000Z'))
    const seen: IctjSnapshot[] = []
    const src = new IctjSource({ onSnapshot: (s) => seen.push(s), log: () => undefined })
    sources.push(src)
    await src.setDir(root)
    // Woken at 12:00: dockings/ synced first – the window sees the docking at 12:00:10; payouts/…X.json still on the way.
    const came = '2026-10-20T12:00:10.000Z'
    vi.setSystemTime(new Date('2026-10-20T12:00:30.000Z'))
    await src.refresh()
    // The same content, a newer read: sent to the window (ICTJ_READ_SHOWN_MS) – without X.
    expect(seen).toHaveLength(2)
    expect(seen.at(-1)!.entries.map((e) => e.id)).toEqual([A])
    // Before: the docking older than the read – „wpis usunięty”, the inflow „do podziału”. Now: within the grace, docked.
    expect(listOf(seen.at(-1)!, came, dockingX, txX)).toMatchObject({ state: 'docked', entryGone: false })
    // X's file comes: the next read has it – docked with ICTTJ's entry.
    await write(root, `payouts/2026/2026-10-20_${X}.json`, payout(X, '2026-10-20', 70000))
    vi.setSystemTime(new Date('2026-10-20T12:01:00.000Z'))
    await src.refresh()
    expect(seen.at(-1)!.entries.map((e) => e.id)).toEqual([A, X])
    expect(listOf(seen.at(-1)!, came, dockingX, txX)).toMatchObject({ key: `ictj:${X}`, state: 'docked', entryGone: false, entry: { id: X } })
  })
})
