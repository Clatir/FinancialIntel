// ICT-1 (przegląd poprawności 22.12.2026, przeglądy R1–R2): an ICTTJ snapshot of before – the phone's copy from its storage
// at its start, the last good one kept after a failed read (the phone's and the computer's) – or a read soon after a docking
// came to this device never takes the docking for one of a deleted entry: the entry's file, older than the docking, may
// come from OneDrive after it (B21: an entry FI has not read is not deleted). The window remembers when it first saw each
// docking (`store/deliveries.ts`, after a start – the records' first count); a read ENTRY_GONE_GRACE_MS after that without
// the entry – deleted, as before (B21, T162). Before: „wpis usunięty – podziel ponownie”, and a new split wrote the docking
// without its entry and pool.
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { ENTRY_GONE_GRACE_MS } from '@shared/calc/dock'
import { ICTJ_LAST_READ_FAILED, ICTJ_READ_SHOWN_MS, type IctjEntry, type IctjSnapshot } from '@shared/ictj'
import { SCHEMA_VERSION, MBANK_ACCOUNT_ID, dockingSchema, transactionSchema, type Docking, type Transaction } from '@shared/schema'
import { PhoneHost } from '../../src/mobile/host/host'
import { IctjCopy, type IctjDrive, type IctjFolder } from '../../src/mobile/ictj/copy'
import type { DriveItem } from '../../src/mobile/sync/graph'
import { NetworkError } from '../../src/mobile/sync/http'

// Synthetic ids only.
const A = '01KPAY00000000000000000001' // read by the phone
const W = '01KPAY00000000000000000009' // written in ICTTJ after the phone's read, docked on a computer
const TX = '01KTXN00000000000000000009'
const DK = '01KDCK00000000000000000009'
const READ_AT = new Date('2026-10-20T10:00:00.000Z')

const enc = new TextEncoder()
const payout = (id: string, date: string, amount: number, pool: string) =>
  JSON.stringify({ schemaVersion: 1, id, createdAt: `${date}T09:00:00.000Z`, updatedAt: `${date}T09:00:00.000Z`, kind: 'withdrawal', date, amount, pool, note: '', categoryId: null, goal: null })

/** A tiny OneDrive of one ICTTJ folder (reading only), able to go offline. */
class TinyDrive implements IctjDrive {
  offline = false
  private readonly items = new Map<string, DriveItem>()
  private readonly kids = new Map<string, string[]>()
  private readonly content = new Map<string, string>()
  private n = 0
  constructor(files: Record<string, string>) {
    this.items.set('root', { id: 'root', name: 'ICT Trade Journal', folder: {} })
    for (const [rel, text] of Object.entries(files)) {
      let parent = 'root'
      const parts = rel.split('/')
      parts.forEach((name, i) => {
        const last = i === parts.length - 1
        const existing = (this.kids.get(parent) ?? []).map((id) => this.items.get(id)!).find((it) => it.name === name)
        if (existing) {
          parent = existing.id
          return
        }
        const id = `item${++this.n}`
        this.items.set(id, last ? { id, name, size: text.length, cTag: `c${this.n}`, file: {} } : { id, name, folder: {} })
        this.kids.set(parent, [...(this.kids.get(parent) ?? []), id])
        if (last) this.content.set(id, text)
        parent = id
      })
    }
  }
  async children(folderId: string): Promise<DriveItem[]> {
    if (this.offline) throw new NetworkError()
    return (this.kids.get(folderId) ?? []).map((id) => ({ ...this.items.get(id)! }))
  }
  async read(item: DriveItem): Promise<{ bytes: Uint8Array; item: DriveItem }> {
    if (this.offline) throw new NetworkError()
    return { bytes: enc.encode(this.content.get(item.id) ?? ''), item: this.items.get(item.id)! }
  }
}

class MemState {
  private readonly m = new Map<string, unknown>()
  async get<T>(key: string): Promise<T | undefined> {
    return this.m.get(key) as T | undefined
  }
  async set(key: string, value: unknown): Promise<void> {
    this.m.set(key, structuredClone(value))
  }
}

const FOLDER: IctjFolder = { id: 'root', path: 'ICT Trade Journal' }
const files = { 'journal.json': '{"schemaVersion":1,"settings":{}}', [`payouts/2026/2026-10-16_${A}.json`]: payout(A, '2026-10-16', 500, 'current') }

// The XTB inflow of W in mBank, and its docking made on a computer after the phone's read (synced to the phone in 30 s).
const tx: Transaction = transactionSchema.parse({
  schemaVersion: SCHEMA_VERSION,
  id: TX,
  createdAt: '2026-10-20T10:01:00.000Z',
  updatedAt: '2026-10-20T10:01:00.000Z',
  date: '2026-10-20',
  accountId: MBANK_ACCOUNT_ID,
  kind: 'trading',
  amount: 100000,
  counterparty: 'XTB S.A.',
  bank: { key: 'xtb-w', description: 'XTB S.A.', importedAt: '2026-10-20T10:01:00.000Z' }
})
const docking: Docking = dockingSchema.parse({
  schemaVersion: SCHEMA_VERSION,
  id: DK,
  createdAt: '2026-10-20T10:01:30.000Z',
  updatedAt: '2026-10-20T10:01:30.000Z',
  date: '2026-10-20',
  transactionId: TX,
  ictjEntryId: W,
  entryDate: '2026-10-20',
  pool: 'tax',
  split: null
})

let deliveriesOfLists: typeof import('../../src/renderer/store/deliveries').deliveriesOfLists
let forgetSeenDockings: typeof import('../../src/renderer/store/deliveries').forgetSeenDockings
beforeAll(async () => {
  // The renderer's store reads `window.fi` when it loads: an empty one is enough for a pure function.
  ;(globalThis as { window?: unknown }).window = { fi: {} }
  ;({ deliveriesOfLists, forgetSeenDockings } = await import('../../src/renderer/store/deliveries'))
})

// The window's clock: when it first sees a docking (a new window – nothing seen yet).
beforeEach(() => {
  forgetSeenDockings()
  vi.useFakeTimers({ toFake: ['Date'] })
  // The computer's docking of 10:01:30 synced to the phone at 10:02.
  vi.setSystemTime(new Date('2026-10-20T10:02:00.000Z'))
})
afterEach(() => {
  vi.useRealTimers()
})
const now = (iso: string) => vi.setSystemTime(new Date(iso))

const deliveryOfTx = (snap: IctjSnapshot, d: Docking = docking) => deliveriesOfLists([tx], [d], [], snap, '2026-09-01', '2026-10-20', {}).find((x) => x.transaction?.id === TX)

describe('ICT-1: migawka ICTTJ sprzed dokowania nie uznaje jego wpisu za usunięty', () => {
  it('ICT-1: ostatnia dobra migawka po nieudanym odczycie (copy.ts:223) nie uznaje wpisu nowszego niż ona za usunięty w ICTTJ', async () => {
    const drive = new TinyDrive(files)
    const copy = new IctjCopy({ drive, state: new MemState() })
    const good = await copy.refresh(FOLDER, READ_AT)
    expect(good.snap.status).toBe('ok')
    expect(good.snap.entries.map((e) => e.id)).toEqual([A])
    // The next read fails (no connection): the last good snapshot is kept, still 'ok' and complete.
    drive.offline = true
    const kept = await copy.refresh(FOLDER, new Date('2026-10-20T10:02:00.000Z'))
    expect(kept.problem).not.toBeNull()
    expect(kept.snap.status).toBe('ok')
    // W was never read by the phone – its docking must not be „wpis usunięty – podziel ponownie”.
    const d = deliveryOfTx(kept.snap)
    expect(d).toBeDefined()
    expect(d!.entryGone).toBe(false)
    expect(d!.state).toBe('docked')
  })

  it('ICT-1: kopia ICTTJ wczytana przy starcie telefonu (phoneIctj.ts:136) nie uznaje wpisu nowszego niż ona za usunięty w ICTTJ', async () => {
    const state = new MemState()
    await new IctjCopy({ drive: new TinyDrive(files), state }).refresh(FOLDER, READ_AT)
    // The phone started again: the copy from its storage is published before any read of the folder.
    const loaded = await new IctjCopy({ drive: new TinyDrive(files), state }).load(FOLDER)
    expect(loaded?.status).toBe('ok')
    const d = deliveryOfTx(loaded!)
    expect(d).toBeDefined()
    expect(d!.entryGone).toBe(false)
    expect(d!.state).toBe('docked')
  })

  it('ICT-1: udany odczyt sprzed 1,5 min (telefon czyta ICTTJ co 2 min, dane co 30 s) – dokowanie zrobione po nim stoi, z jego pulą', async () => {
    const fresh = await new IctjCopy({ drive: new TinyDrive(files), state: new MemState() }).refresh(FOLDER, new Date('2026-10-20T10:00:00.000Z'))
    expect(fresh.fresh).toBe(true)
    const d = deliveryOfTx(fresh.snap)
    // Listed as docked with the entry made of the docking (DO sp. 13): its pool and id stay – a split again keeps them.
    expect(d).toMatchObject({ key: `ictj:${W}`, state: 'docked', entryGone: false, fromDocking: true, entry: { id: W, pool: 'tax' } })
  })

  it('ICT-1: komputer – ostatnia dobra migawka po nieudanym odczycie (source.ts) zostaje ze swoim czasem odczytu', () => {
    const kept: IctjSnapshot = {
      dir: 'C:\\ICTJ',
      status: 'ok',
      message: null,
      entries: [{ id: A, kind: 'withdrawal', date: '2026-10-16', amount: 500, pool: 'current', note: '', updatedAt: null }],
      forecasts: [],
      warnings: [`${ICTJ_LAST_READ_FAILED} Nie udało się odczytać folderu ICTTJ – nie udało się odczytać payouts: EBUSY.`],
      unread: [],
      complete: true,
      readAt: READ_AT.toISOString()
    }
    expect(deliveryOfTx(kept)).toMatchObject({ state: 'docked', entryGone: false })
  })

  it('B21 bez zmian: dokowanie znane oknu dłużej niż okres łaski przed pełnym odczytem, którego wpisu w nim nie ma – wpis usunięty, do podziału', async () => {
    const older: Docking = { ...docking, createdAt: '2026-10-19T08:00:00.000Z', updatedAt: '2026-10-19T08:00:00.000Z' }
    // The window saw the docking the day before.
    now('2026-10-19T08:00:30.000Z')
    const before = await new IctjCopy({ drive: new TinyDrive({ ...files, [`payouts/2026/2026-10-20_${W}.json`]: payout(W, '2026-10-20', 100000, 'tax') }), state: new MemState() }).refresh(FOLDER, new Date('2026-10-19T08:00:20.000Z'))
    expect(deliveryOfTx(before.snap, older)).toMatchObject({ key: `ictj:${W}`, state: 'docked', entryGone: false })
    // W deleted in ICTTJ since: the read of the next day without it.
    now('2026-10-20T10:00:05.000Z')
    const read = await new IctjCopy({ drive: new TinyDrive(files), state: new MemState() }).refresh(FOLDER, READ_AT)
    expect(deliveryOfTx(read.snap, older)).toMatchObject({ key: `tx:${TX}`, state: 'pending', entryGone: true })
  })
})

describe('ICT-1 (przeglądy R1–R2): okno dostaje czas nowszego odczytu także bez zmiany w ICTTJ, a wpis usunięty dopiero po okresie łaski', () => {
  const entryA: IctjEntry = { id: A, kind: 'withdrawal', date: '2026-10-16', amount: 500, pool: 'current', note: '', updatedAt: null }
  const entryW: IctjEntry = { id: W, kind: 'withdrawal', date: '2026-10-20', amount: 100000, pool: 'tax', note: '', updatedAt: null }
  const at = (iso: string, entries: IctjEntry[] = [entryA]): IctjSnapshot => ({
    dir: 'ICT Trade Journal',
    status: 'ok',
    message: null,
    entries,
    forecasts: [],
    warnings: [],
    unread: [],
    complete: true,
    readAt: iso
  })
  const plus = (iso: string, ms: number) => new Date(Date.parse(iso) + ms).toISOString()
  const kv = () => {
    const data = new Map<string, string>()
    return { get: async (k: string) => data.get(k) ?? null, set: async (k: string, v: string) => void data.set(k, v), remove: async (k: string) => void data.delete(k) }
  }

  it('ICT-1: ten sam odczyt nie budzi okna, nowszy o 2 min – tak; dokowanie zrobione po usunięciu wpisu – „wpis usunięty” dopiero po okresie łaski od jego przyjścia', () => {
    // W deleted in ICTTJ at 09:00; the phone, offline on an older copy, docked W at 10:00 – here at 10:00:30.
    const late: Docking = { ...docking, createdAt: '2026-10-20T10:00:00.000Z', updatedAt: '2026-10-20T10:00:00.000Z' }
    const host = new PhoneHost({ version: '1.27.0', kv: kv(), notifications: { show: async () => undefined, onTap: () => undefined }, openUrl: async () => undefined })
    const seen: IctjSnapshot[] = []
    host.api.onIctj((x) => seen.push(x))
    host.setIctj(at('2026-10-20T09:00:05.000Z'))
    // A read a minute later, the same content: the screens are not woken.
    host.setIctj(at('2026-10-20T09:01:05.000Z'))
    expect(seen.map((x) => x.readAt)).toEqual(['2026-10-20T09:00:05.000Z'])
    const came = '2026-10-20T10:00:30.000Z'
    now(came)
    expect(deliveryOfTx(seen.at(-1)!, late)).toMatchObject({ state: 'docked', entryGone: false })
    // A read ICTJ_READ_SHOWN_MS newer goes to the window – within the grace after the docking came: docked.
    now(plus(came, ICTJ_READ_SHOWN_MS))
    host.setIctj(at(plus(came, ICTJ_READ_SHOWN_MS)))
    expect(seen).toHaveLength(2)
    expect(deliveryOfTx(seen.at(-1)!, late)).toMatchObject({ state: 'docked', entryGone: false })
    // The grace past: the entry deleted, the inflow to split again.
    now(plus(came, ENTRY_GONE_GRACE_MS))
    host.setIctj(at(plus(came, ENTRY_GONE_GRACE_MS)))
    expect(seen).toHaveLength(3)
    expect(deliveryOfTx(seen.at(-1)!, late)).toMatchObject({ key: `tx:${TX}`, state: 'pending', entryGone: true })
  })

  it('ICT-1 (przegląd R2): plik wpisu dochodzi z OneDrive po pliku dokowania – odczyt bez wpisu tuż po przyjściu dokowania nie jest usunięciem; wpis dochodzi – zadokowany z nim; nie dochodzi przez okres łaski – usunięty', () => {
    // W added in ICTTJ at 08:00, docked on another device at 08:10. This device woke at 12:00 with a copy of 07:00.
    const docked: Docking = { ...docking, createdAt: '2026-10-20T08:10:00.000Z', updatedAt: '2026-10-20T08:10:00.000Z' }
    const came = '2026-10-20T12:00:10.000Z'
    now(came)
    expect(deliveryOfTx(at('2026-10-20T07:00:00.000Z'), docked)).toMatchObject({ state: 'docked', entryGone: false })
    // The read of 12:00:30 – W's file not here yet. Before: the docking older than the read – „wpis usunięty”.
    now('2026-10-20T12:00:31.000Z')
    expect(deliveryOfTx(at('2026-10-20T12:00:30.000Z'), docked)).toMatchObject({ state: 'docked', entryGone: false })
    now('2026-10-20T12:09:01.000Z')
    expect(deliveryOfTx(at('2026-10-20T12:09:00.000Z'), docked)).toMatchObject({ state: 'docked', entryGone: false })
    // W's file came: docked with ICTTJ's entry.
    expect(deliveryOfTx(at('2026-10-20T12:09:30.000Z', [entryA, entryW]), docked)).toMatchObject({ key: `ictj:${W}`, state: 'docked', entryGone: false, entry: { id: W } })
    // Had it never come: the read the grace after the docking came without it – deleted.
    now('2026-10-20T12:10:11.000Z')
    expect(deliveryOfTx(at(plus(came, ENTRY_GONE_GRACE_MS)), docked)).toMatchObject({ key: `tx:${TX}`, state: 'pending', entryGone: true })
  })

  it('ICT-1 (przegląd R3): wpis W usunięty i wpisany ponownie jako Y (ta sama kwota i dzień) w okresie łaski – operacja dokowania W jest parą Y, nigdy „Podziel na Portfelu XTB” (pieniądze liczone dwa razy)', () => {
    // W docked on another device at 10:00, seen here at 10:00:30; W deleted in ICTTJ and written again as Y.
    const Y = '01KPAY00000000000000000008'
    const entryY: IctjEntry = { ...entryW, id: Y, pool: 'current' }
    const docked: Docking = { ...docking, createdAt: '2026-10-20T10:00:00.000Z', updatedAt: '2026-10-20T10:00:00.000Z' }
    now('2026-10-20T10:00:30.000Z')
    // A week on (Y's window over, mBank's file reaching past it) – a read a minute after the docking came: within the grace.
    const list = deliveriesOfLists([tx], [docked], [], at('2026-10-20T10:01:30.000Z', [entryA, entryY]), '2026-09-01', '2026-10-27', { [MBANK_ACCOUNT_ID]: '2026-10-26' })
    // Before: W's docking kept its operation (the grace), Y without a pair – „Portfel XTB?”, the 1 000 zł counted twice.
    expect(list.find((d) => d.key === `ictj:${Y}`)).toMatchObject({ state: 'pending', wallet: false, transaction: { id: TX }, docking: { id: DK } })
    // Only A (5 zł, no operation in the bank at all) goes to Portfel XTB.
    expect(list.filter((d) => d.wallet).map((d) => d.key)).toEqual([`ictj:${A}`])
    // No such entry (the late file of before): the grace keeps the docking, as above.
    expect(deliveriesOfLists([tx], [docked], [], at('2026-10-20T10:01:30.000Z'), '2026-09-01', '2026-10-27', { [MBANK_ACCOUNT_ID]: '2026-10-26' }).find((d) => d.transaction?.id === TX)).toMatchObject({
      state: 'docked',
      entryGone: false
    })
  })
})
