// bug ICT-1: nieaktualna migawka ICTTJ (kopia telefonu z pamięci, ostatnia dobra po nieudanym odczycie) jest „pełna” –
// dokowanie wpisu nowszego niż migawka (zrobione na komputerze) pokazuje się jako „wpis usunięty – podziel ponownie”
import { beforeAll, describe, expect, it } from 'vitest'
import { SCHEMA_VERSION, MBANK_ACCOUNT_ID, dockingSchema, transactionSchema, type Docking, type Transaction } from '../../../src/shared/schema'
import type { IctjSnapshot } from '../../../src/shared/ictj'
import { IctjCopy, type IctjDrive, type IctjFolder } from '../../../src/mobile/ictj/copy'
import type { DriveItem } from '../../../src/mobile/sync/graph'
import { NetworkError } from '../../../src/mobile/sync/http'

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

let deliveriesOfLists: typeof import('../../../src/renderer/store/deliveries').deliveriesOfLists
beforeAll(async () => {
  // The renderer's store reads `window.fi` when it loads: an empty one is enough for a pure function.
  ;(globalThis as { window?: unknown }).window = { fi: {} }
  ;({ deliveriesOfLists } = await import('../../../src/renderer/store/deliveries'))
})

const deliveryOfTx = (snap: IctjSnapshot) => deliveriesOfLists([tx], [docking], [], snap, '2026-09-01', '2026-10-20', {}).find((d) => d.transaction?.id === TX)

describe('ICT-1', () => {
  it.fails('ICT-1: ostatnia dobra migawka po nieudanym odczycie (copy.ts:223) nie uznaje wpisu nowszego niż ona za usunięty w ICTTJ', async () => {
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

  it.fails('ICT-1: kopia ICTTJ wczytana przy starcie telefonu (phoneIctj.ts:136) nie uznaje wpisu nowszego niż ona za usunięty w ICTTJ', async () => {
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
})
