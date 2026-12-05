// adapted from RegulatedDay tests/mobile/vfs-persist-retry.test.ts, vfs-persist-isolate.test.ts, vfs-persist-delta.test.ts,
// vfs-persist-pull.test.ts @ eb54cd3
// T571 (RD P-3): a batch of IndexedDB that failed (a transaction aborted when iOS suspends the app, a full phone) goes again –
// in a transaction of its own, with the next writes a few times, then when `flushed()` asks; a pull never saves the delta
// link while a file of it is not kept – after a restart the mirror has what OneDrive has. T570 (RD P-1): a mark that cannot be
// kept never stops a push – every change goes up, the push fails only at its end.
import { beforeEach, describe, expect, it } from 'vitest'
import { useVfs } from '../../src/mobile/node/fs'
import { MemoryPersistence, Vfs, type StoredEntry } from '../../src/mobile/vfs/vfs'
import { MemorySyncPersistence } from '../../src/mobile/sync/state'
import { GraphClient } from '../../src/mobile/sync/graph'
import { MIRROR, SyncEngine, absOf } from '../../src/mobile/sync/engine'
import { FakeDrive } from './fakeGraph'

const FOLDER = 'FinancialIntel'
const REC = 'goals/g1.json'
const REC2 = 'goals/g2.json'
const NOW = new Date('2026-10-21T10:15:00.000Z')
const dec = new TextDecoder()
const record = (note: string, id = 'g1') => `${JSON.stringify({ id, name: note })}\n`
const synced = (p: string) => p.startsWith(`${MIRROR}/`)
const tick = () => new Promise<void>((r) => setTimeout(r, 0))

/** IndexedDB refusing every transaction that holds one path (the rest it keeps) – `bad` null: none refused. */
class Refusing extends MemoryPersistence {
  refused = 0
  constructor(public bad: string | null) {
    super()
  }
  override async write(puts: readonly StoredEntry[], deletes: readonly string[]): Promise<void> {
    if (this.bad && (puts.some((p) => p.path === this.bad) || deletes.includes(this.bad))) {
      this.refused++
      throw new Error('QuotaExceededError')
    }
    return super.write(puts, deletes)
  }
}

/** The mirror's store refusing once the batch that touches one path, or every write while `broken` (a full iPhone). */
class Flaky extends MemoryPersistence {
  failPath: string | null = null
  broken = false
  failures = 0
  override async write(puts: readonly StoredEntry[], deletes: readonly string[]): Promise<void> {
    if (this.broken || (this.failPath && (puts.some((p) => p.path === this.failPath) || deletes.includes(this.failPath)))) {
      if (!this.broken) this.failPath = null
      this.failures++
      throw new Error('QuotaExceededError')
    }
    return super.write(puts, deletes)
  }
}

describe('T571 (RD P-3): nieudana paczka zapisu do IndexedDB – Vfs', () => {
  it('nieudana paczka wraca do kolejki – po następnym udanym zapisie baza ma oba pliki', async () => {
    const p = new MemoryPersistence()
    const vfs = new Vfs(p, { synced })
    await vfs.load()
    await vfs.mkdir(MIRROR, { recursive: true })
    p.failNext = new Error('QuotaExceededError')
    await expect(vfs.writeFile('/fi/a.json', '1')).rejects.toThrow('QuotaExceededError')
    await vfs.writeFile('/fi/b.json', '2')
    await vfs.flushed()
    expect([...p.entries.keys()].sort()).toEqual(['/fi/a.json', '/fi/b.json'])
  })

  it('jeden odrzucany wpis nie blokuje zapisu innych plików – trafiają do bazy, flushed() mówi tylko o nim', async () => {
    const p = new Refusing('/fi/big.json')
    const vfs = new Vfs(p, { synced })
    await vfs.load()
    await vfs.mkdir(MIRROR, { recursive: true })
    await expect(vfs.writeFile('/fi/big.json', 'x'.repeat(100))).rejects.toThrow('QuotaExceededError')
    await expect(vfs.writeFile('/fi/a.json', '1')).resolves.toBeUndefined()
    await expect(vfs.writeFile('/fi/b.json', '2')).resolves.toBeUndefined()
    await expect(vfs.flushed()).rejects.toThrow('QuotaExceededError')
    expect([...p.entries.keys()].sort()).toEqual(['/fi/a.json', '/fi/b.json'])
  })

  it('ponawiany kilka razy z kolejnymi zapisami, potem tylko na żądanie (flushed)', async () => {
    const p = new Refusing('/fi/big.json')
    const vfs = new Vfs(p, { synced })
    await vfs.load()
    await vfs.mkdir(MIRROR, { recursive: true })
    void vfs.writeFile('/fi/big.json', 'x').catch(() => undefined)
    await tick()
    await tick()
    for (let i = 0; i < 10; i++) await vfs.writeFile(`/fi/f${i}.json`, String(i))
    // The first write and two more tries – not one per later write.
    expect(p.refused).toBe(3)
    expect(p.entries.size).toBe(10)
    // Asked for: tried again (the storage may work now).
    await expect(vfs.flushed()).rejects.toThrow('QuotaExceededError')
    expect(p.refused).toBeGreaterThan(3)
    const before = p.refused
    p.bad = null
    await vfs.flushed()
    expect(p.entries.has('/fi/big.json')).toBe(true)
    expect(p.refused).toBe(before)
  })

  it('reset() czeka na zapisy bez odrzucenia (wylogowanie przy niedziałającej pamięci)', async () => {
    const p = new Refusing('/fi/big.json')
    const vfs = new Vfs(p, { synced })
    await vfs.load()
    await vfs.mkdir(MIRROR, { recursive: true })
    await vfs.writeFile('/fi/big.json', 'x').catch(() => undefined)
    await expect(vfs.reset()).resolves.toBeUndefined()
    expect(vfs.files()).toEqual([])
    await expect(vfs.flushed()).resolves.toBeUndefined()
  })
})

describe('T571 (RD P-3): pobranie a link delty', () => {
  let drive: FakeDrive
  let persistence: Flaky
  let state: MemorySyncPersistence
  let rootId: string

  async function start(): Promise<{ vfs: Vfs; engine: SyncEngine }> {
    const vfs = new Vfs(persistence, { synced })
    await vfs.load()
    useVfs(vfs)
    const graph = new GraphClient({ http: drive.http, token: async () => drive.token, renew: async () => false, base: drive.base, sleep: async () => undefined })
    const engine = new SyncEngine({ vfs, graph, state, rootId, now: () => NOW })
    await engine.init()
    return { vfs, engine }
  }
  const text = (vfs: Vfs, rel: string) => {
    const e = vfs.get(absOf(rel))
    return e?.data ? dec.decode(e.data) : null
  }
  const files = (vfs: Vfs) =>
    vfs
      .files()
      .map((p) => p.slice(MIRROR.length + 1))
      .sort()

  beforeEach(() => {
    drive = new FakeDrive()
    drive.put(`${FOLDER}/fi.json`, '{"settings":{}}')
    persistence = new Flaky()
    state = new MemorySyncPersistence()
    rootId = drive.find(FOLDER)!.id
  })

  it('zapis nowego pliku padł raz: pobranie zapisuje go ponownie przed linkiem – po restarcie plik jest w lustrze', async () => {
    const a = await start()
    await a.engine.pull()
    drive.put(`${FOLDER}/${REC}`, record('a'))
    persistence.failPath = absOf(REC)
    // The write fails; the pull goes on in memory and writes it again at its end – only then the link.
    await a.engine.pull()
    expect(persistence.failures).toBe(1)
    expect(await state.get('deltaLink')).toBeTruthy()
    const b = await start()
    await b.engine.pull()
    expect(files(b.vfs)).toEqual(['fi.json', REC])
  })

  it('zapis usunięcia padł raz: po restarcie plik-duch nie wraca', async () => {
    drive.put(`${FOLDER}/${REC}`, record('a'))
    const a = await start()
    await a.engine.pull()
    expect(files(a.vfs)).toEqual(['fi.json', REC])
    drive.remove(`${FOLDER}/${REC}`)
    persistence.failPath = absOf(REC)
    await a.engine.pull()
    expect(persistence.failures).toBe(1)
    const b = await start()
    await b.engine.pull()
    expect(files(b.vfs)).toEqual(['fi.json'])
  })

  it('pamięć odmawia całe pobranie: link delty nie idzie dalej – po naprawie i restarcie lustro ma wersję z OneDrive', async () => {
    drive.put(`${FOLDER}/${REC}`, record('a'))
    const a = await start()
    await a.engine.pull()
    const link = await state.get('deltaLink')
    drive.put(`${FOLDER}/${REC}`, record('komputer'))
    persistence.broken = true
    await expect(a.engine.pull()).rejects.toThrow('QuotaExceededError')
    expect(await state.get('deltaLink')).toBe(link)
    // The next run while still refused: the record in memory has OneDrive's version – still no link past it.
    await expect(a.engine.pull()).rejects.toThrow('QuotaExceededError')
    expect(await state.get('deltaLink')).toBe(link)
    persistence.broken = false
    await a.engine.pull()
    expect(text(a.vfs, REC)).toBe(record('komputer'))
    // iOS ends the app; the next start reads the store.
    const b = await start()
    await b.engine.pull()
    expect(text(b.vfs, REC)).toBe(record('komputer'))
  })

  it('pamięć odmawia, iOS kończy aplikację przed naprawą: po restarcie zmiana z komputera i tak przychodzi', async () => {
    drive.put(`${FOLDER}/${REC}`, record('a'))
    const a = await start()
    await a.engine.pull()
    drive.put(`${FOLDER}/${REC}`, record('komputer'))
    persistence.broken = true
    await expect(a.engine.pull()).rejects.toThrow('QuotaExceededError')
    await expect(a.engine.pull()).rejects.toThrow('QuotaExceededError')
    persistence.broken = false
    const b = await start()
    expect(text(b.vfs, REC)).toBe(record('a'))
    await b.engine.pull()
    expect(text(b.vfs, REC)).toBe(record('komputer'))
  })

  it('T570 (RD P-1): jedno wysłanie niesie wszystkie zmiany – nieudany zapis znaku po wysłaniu nie zatrzymuje następnych', async () => {
    const a = await start()
    await a.engine.pull()
    await a.vfs.mkdir(absOf('goals'), { recursive: true })
    await a.vfs.writeFile(absOf(REC), record('telefon'))
    await a.vfs.writeFile(absOf(REC2), record('drugi', 'g2'))
    // The phone's storage gone: every write of a mark fails (memory has it).
    persistence.broken = true
    await expect(a.engine.push()).rejects.toThrow('QuotaExceededError')
    expect(drive.read(`${FOLDER}/${REC}`)).toBe(record('telefon'))
    expect(drive.read(`${FOLDER}/${REC2}`)).toBe(record('drugi', 'g2'))
    expect(a.engine.pending()).toBe(0)
  })
})
