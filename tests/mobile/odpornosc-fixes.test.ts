// The review R1 of the group 1.22.0 „Odporność telefonu” – the sync engine, its scheduler, the mirror and the phone's database
// (the phone's start and sign-out: `phone.test.ts`, „przegląd R1”). Each finding a case that fails without its fix.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useVfs } from '../../src/mobile/node/fs'
import { sha1Hex } from '../../src/mobile/node/crypto'
import { MemoryPersistence, Vfs, type StoredEntry } from '../../src/mobile/vfs/vfs'
import { MemorySyncPersistence } from '../../src/mobile/sync/state'
import { GraphClient, Sleeper } from '../../src/mobile/sync/graph'
import { NetworkError, type Http } from '../../src/mobile/sync/http'
import { FULL_EVERY_MS, MAX_SENT, MIRROR, RootGoneError, SyncEngine, absOf, pendingIn } from '../../src/mobile/sync/engine'
import { SyncScheduler, failedText, heldText } from '../../src/mobile/sync/scheduler'
import { PHONE_DB, PhoneDb, StorageError } from '../../src/mobile/vfs/idb'
import { FakeDrive } from './fakeGraph'
import { FakeIdb } from './fakeIdb'

const FOLDER = 'FinancialIntel'
const REC = 'goals/g1.json'
const REC2 = 'goals/g2.json'
const dec = new TextDecoder()
const enc = new TextEncoder()
const record = (note: string, id = 'g1') => `${JSON.stringify({ id, name: note })}\n`
const synced = (p: string) => p.startsWith(`${MIRROR}/`)

/** The mirror's store: every write refused while `broken` (a full iPhone, the storage taken away). */
class Flaky extends MemoryPersistence {
  broken = false
  override async write(puts: readonly StoredEntry[], deletes: readonly string[]): Promise<void> {
    if (this.broken) throw new Error('QuotaExceededError')
    return super.write(puts, deletes)
  }
}

let drive: FakeDrive
let persistence: Flaky
let vfs: Vfs
let state: MemorySyncPersistence
let rootId: string
let now: Date

const graphOf = (http: Http = drive.http, sleep: (ms: number) => Promise<void> = async () => undefined) =>
  new GraphClient({ http, token: async () => drive.token, renew: async () => false, base: drive.base, sleep })

async function engineFor(http?: Http): Promise<SyncEngine> {
  const engine = new SyncEngine({ vfs, graph: graphOf(http), state, rootId, now: () => now })
  await engine.init()
  return engine
}

/** The upload of `name` lands on OneDrive, its answer never comes back (signal lost, the app suspended). */
const lossy = (name: string): Promise<SyncEngine> =>
  engineFor(async (req) => {
    const res = await drive.http(req)
    if (req.method === 'PUT' && req.url.includes(name)) throw new NetworkError('odpowiedź zginęła')
    return res
  })

/** The app started again: the mirror read from its store. */
async function restart(): Promise<void> {
  vfs = new Vfs(persistence, { synced })
  await vfs.load()
  useVfs(vfs)
}

const local = (rel: string) => {
  const e = vfs.get(absOf(rel))
  return e?.data ? dec.decode(e.data) : null
}
const mirrorFiles = () =>
  vfs
    .files()
    .map((p) => p.slice(MIRROR.length + 1))
    .sort()

beforeEach(async () => {
  now = new Date('2026-10-21T10:15:00.000Z')
  drive = new FakeDrive()
  drive.put(`${FOLDER}/fi.json`, '{"settings":{}}')
  drive.put(`${FOLDER}/${REC}`, record('a'))
  persistence = new Flaky()
  state = new MemorySyncPersistence()
  rootId = drive.find(FOLDER)!.id
  await restart()
})

afterEach(() => vi.restoreAllMocks())

describe('T572 (przegląd R1, pkt 1): kilka wysłań bez odpowiedzi', () => {
  it('H1 doszło (odpowiedź zginęła), H2 bez sieci, potem H3: wersja H1 na OneDrive to nie zmiana innego urządzenia – bez kopii', async () => {
    await (await engineFor()).pull()
    await vfs.writeFile(absOf(REC), record('telefon 1'))
    await expect((await lossy('g1.json')).push()).rejects.toBeInstanceOf(NetworkError)
    expect(drive.read(`${FOLDER}/${REC}`)).toBe(record('telefon 1'))
    // Still no answer: the next change goes out and never reaches OneDrive (no connection).
    await vfs.writeFile(absOf(REC), record('telefon 2'))
    drive.offline = true
    await expect((await engineFor()).push()).rejects.toBeInstanceOf(NetworkError)
    drive.offline = false
    await vfs.writeFile(absOf(REC), record('telefon 3'))
    const engine = await engineFor()
    const pulled = await engine.pull()
    const pushed = await engine.push()
    expect([...pulled.copies, ...pushed.copies]).toEqual([])
    expect(mirrorFiles().filter((f) => f.includes('-telefon-'))).toEqual([])
    expect(drive.read(`${FOLDER}/${REC}`)).toBe(record('telefon 3'))
    expect(engine.pending()).toBe(0)
  })

  it('jak wyżej, od razu wysłanie (412 na starym znaczniku): bez kopii, na OneDrive najnowsza wersja telefonu', async () => {
    await (await engineFor()).pull()
    await vfs.writeFile(absOf(REC), record('telefon 1'))
    await expect((await lossy('g1.json')).push()).rejects.toBeInstanceOf(NetworkError)
    await vfs.writeFile(absOf(REC), record('telefon 2'))
    drive.offline = true
    await expect((await engineFor()).push()).rejects.toBeInstanceOf(NetworkError)
    drive.offline = false
    const engine = await engineFor()
    const pushed = await engine.push()
    expect(pushed.copies).toEqual([])
    expect(drive.read(`${FOLDER}/${REC}`)).toBe(record('telefon 2'))
    expect(engine.pending()).toBe(0)
  })

  it('odmowa (412 – komputer zmienił plik) dowodzi, że to wysłanie nie doszło: jego skrót znika z listy, wcześniejszy zostaje', async () => {
    await (await engineFor()).pull()
    await vfs.writeFile(absOf(REC), record('telefon 1'))
    await expect((await lossy('g1.json')).push()).rejects.toBeInstanceOf(NetworkError)
    expect(vfs.get(absOf(REC))!.sent).toEqual([sha1Hex(enc.encode(record('telefon 1')))])
    await vfs.writeFile(absOf(REC), record('telefon 2'))
    drive.put(`${FOLDER}/${REC}`, record('komputer'))
    // The conflict's look at OneDrive's version breaks off: the push stops right after the refusal.
    const engine = await engineFor(async (req) => {
      if (req.method === 'GET' && req.url.includes('g1.json')) throw new NetworkError('przerwane')
      return drive.http(req)
    })
    await expect(engine.push()).rejects.toBeInstanceOf(NetworkError)
    expect(vfs.get(absOf(REC))!.sent).toEqual([sha1Hex(enc.encode(record('telefon 1')))])
  })

  it('lista niepotwierdzonych wysłań ma granicę – najstarsze odpadają', async () => {
    await (await engineFor()).pull()
    for (let i = 1; i <= MAX_SENT + 4; i++) {
      await vfs.writeFile(absOf(REC), record(`telefon ${i}`))
      drive.offline = true
      await expect((await engineFor()).push()).rejects.toBeInstanceOf(NetworkError)
      drive.offline = false
    }
    const sent = vfs.get(absOf(REC))!.sent!
    expect(sent).toHaveLength(MAX_SENT)
    expect(sent.at(-1)).toBe(sha1Hex(enc.encode(record(`telefon ${MAX_SENT + 4}`))))
    expect(sent[0]).toBe(sha1Hex(enc.encode(record('telefon 5'))))
  })

  it('potwierdzone wysłanie czyści listę', async () => {
    await (await engineFor()).pull()
    await vfs.writeFile(absOf(REC), record('telefon 1'))
    await expect((await lossy('g1.json')).push()).rejects.toBeInstanceOf(NetworkError)
    await vfs.writeFile(absOf(REC), record('telefon 2'))
    await (await engineFor()).push()
    expect(vfs.get(absOf(REC))).toMatchObject({ dirty: 0, sent: null })
  })
})

describe('przegląd R1, pkt 4: foldery po nieudanym pobraniu', () => {
  it('nowy folder z komputera, pobranie padło na zapisie pamięci: folder zapisany przy następnym udanym – po restarcie jego pliki dalej przychodzą', async () => {
    const engine = await engineFor()
    await engine.pull()
    drive.put(`${FOLDER}/plans/p1.json`, '{"a":1}')
    persistence.broken = true
    await expect(engine.pull()).rejects.toThrow('QuotaExceededError')
    persistence.broken = false
    await engine.pull()
    expect((await state.loadFolders()).map((f) => f.name)).toContain('plans')
    // iOS ends the app; the next start reads the store.
    await restart()
    const again = await engineFor()
    drive.put(`${FOLDER}/plans/p1.json`, '{"a":2}')
    await again.pull()
    expect(local('plans/p1.json')).toBe('{"a":2}')
  })

  it('przemianowany folder, pobranie padło: po restarcie zmiany pod nową nazwą przychodzą', async () => {
    drive.put(`${FOLDER}/plans/p1.json`, '{"a":1}')
    const engine = await engineFor()
    await engine.pull()
    drive.rename(`${FOLDER}/plans`, `${FOLDER}/plany`)
    persistence.broken = true
    await expect(engine.pull()).rejects.toThrow('QuotaExceededError')
    persistence.broken = false
    await engine.pull()
    expect(local('plany/p1.json')).toBe('{"a":1}')
    await restart()
    const again = await engineFor()
    drive.put(`${FOLDER}/plany/p1.json`, '{"a":2}')
    await again.pull()
    expect(local('plany/p1.json')).toBe('{"a":2}')
    expect(local('plans/p1.json')).toBeNull()
  })
})

describe('przegląd R1, pkt 11: pełna lista raz na dobę także przy pełnej pamięci', () => {
  it('pamięć odmawia zapisu: po pełnej liście następne pobranie jest przyrostowe (nie pełna lista co 30 s)', async () => {
    const urls: string[] = []
    const http: Http = async (req) => {
      if (/\/delta/.test(req.url)) urls.push(req.url)
      return drive.http(req)
    }
    const engine = await engineFor(http)
    await engine.pull()
    now = new Date(now.getTime() + FULL_EVERY_MS + 60_000)
    persistence.broken = true
    drive.put(`${FOLDER}/${REC}`, record('komputer'))
    urls.length = 0
    await expect(engine.pull()).rejects.toThrow('QuotaExceededError')
    // Due: the whole folder listed.
    expect(urls.length).toBeGreaterThan(0)
    expect(urls.every((u) => !u.includes('token='))).toBe(true)
    urls.length = 0
    await expect(engine.pull()).rejects.toThrow('QuotaExceededError')
    expect(urls.length).toBeGreaterThan(0)
    expect(urls.every((u) => u.includes('token='))).toBe(true)
  })
})

describe('przegląd R1, pkt 7: stan sprzed 1.22.0 – znaczniki lustra w pamięci od razu, jeden zapis', () => {
  async function staleIds(): Promise<void> {
    drive.put(`${FOLDER}/${REC2}`, record('b', 'g2'))
    await (await engineFor()).pull()
    for (const e of vfs.entriesUnder(MIRROR)) if (e.meta) await vfs.setMeta(e.path, { ...e.meta, id: e.meta.id.toUpperCase() })
    await vfs.flushed()
  }
  const allLower = () => vfs.entriesUnder(MIRROR).every((e) => !e.meta || e.meta.id === e.meta.id.toLowerCase())

  it('trzy pliki: jeden zapis do IndexedDB (nie po kolei)', async () => {
    await staleIds()
    const before = persistence.writes
    await engineFor()
    expect(allLower()).toBe(true)
    expect(persistence.writes - before).toBe(1)
  })

  it('zapis odrzucony raz (transakcja przerwana): init się kończy – zapis ponowiony', async () => {
    await staleIds()
    persistence.failNext = new Error('AbortError')
    await expect(engineFor()).resolves.toBeInstanceOf(SyncEngine)
    expect(allLower()).toBe(true)
    await restart()
    expect(allLower()).toBe(true)
  })

  it('pamięć odmawia: init odrzuca z błędem pamięci, ale wszystkie znaczniki są już poprawione w pamięci; następny init przechodzi', async () => {
    await staleIds()
    persistence.broken = true
    await expect(engineFor()).rejects.toThrow('QuotaExceededError')
    expect(allLower()).toBe(true)
    persistence.broken = false
    const engine = await engineFor()
    drive.put(`${FOLDER}/${REC}`, record('komputer'))
    await engine.pull()
    expect(local(REC)).toBe(record('komputer'))
  })
})

describe('przegląd R1, pkt 8: błąd jednego pliku przy wysyłaniu nie zatrzymuje reszty', () => {
  it('plik zablokowany (423): następne zmiany idą, on zgłoszony w „failed” i czeka na następny przebieg', async () => {
    const engine = await engineFor()
    await engine.pull()
    await vfs.writeFile(absOf(REC), record('telefon'))
    await vfs.writeFile(absOf(REC2), record('drugi', 'g2'))
    drive.failWhen(/^PUT .*g1\.json/, 423, 1)
    const res = await engine.push()
    expect(drive.read(`${FOLDER}/${REC2}`)).toBe(record('drugi', 'g2'))
    expect(res.failed).toEqual([{ rel: REC, message: 'plik zablokowany na OneDrive' }])
    expect(res.sent).toBe(1)
    expect(engine.pending()).toBe(1)
    const again = await engine.push()
    expect(again.failed).toEqual([])
    expect(drive.read(`${FOLDER}/${REC}`)).toBe(record('telefon'))
  })

  it('usunięcie odmówione (403): następne zmiany idą', async () => {
    const engine = await engineFor()
    await engine.pull()
    await vfs.rm(absOf(REC))
    await vfs.writeFile(absOf(REC2), record('drugi', 'g2'))
    drive.failWhen(/^DELETE /, 403, 1)
    const res = await engine.push()
    expect(res.failed).toEqual([{ rel: REC, message: 'OneDrive odmówił dostępu' }])
    expect(drive.read(`${FOLDER}/${REC2}`)).toBe(record('drugi', 'g2'))
    expect(drive.read(`${FOLDER}/${REC}`)).toBe(record('a'))
  })

  it('konflikt, którego wersji OneDrive nie daje pobrać (403): następne zmiany idą', async () => {
    const engine = await engineFor()
    await engine.pull()
    await vfs.writeFile(absOf(REC), record('telefon'))
    await vfs.writeFile(absOf(REC2), record('drugi', 'g2'))
    drive.put(`${FOLDER}/${REC}`, record('komputer'))
    drive.failWhen(/__download/, 403, 2)
    const res = await engine.push()
    expect(res.failed.map((f) => f.rel)).toEqual([REC])
    expect(drive.read(`${FOLDER}/${REC2}`)).toBe(record('drugi', 'g2'))
    expect(drive.read(`${FOLDER}/${REC}`)).toBe(record('komputer'))
    expect(local(REC)).toBe(record('telefon'))
  })

  it('brak połączenia nadal zatrzymuje wysyłanie (to nie błąd pliku)', async () => {
    const engine = await engineFor()
    await engine.pull()
    await vfs.writeFile(absOf(REC), record('telefon'))
    drive.offline = true
    await expect(engine.push()).rejects.toBeInstanceOf(NetworkError)
  })

  it('harmonogram: przebieg kończy się „idle” z linią „Nie udało się wysłać…”; następny udany ją czyści', async () => {
    const engine = await engineFor()
    await engine.pull()
    const sched = new SyncScheduler(engine, { backoffMs: [3_600_000] })
    await vfs.writeFile(absOf(REC), record('telefon'))
    drive.failWhen(/^PUT .*g1\.json/, 423, 1)
    await sched.syncNow()
    expect(sched.status).toMatchObject({ state: 'idle', pending: 1 })
    expect(sched.status.message).toBe('Nie udało się wysłać 1 pliku: goals/g1.json – plik zablokowany na OneDrive')
    await sched.syncNow()
    expect(sched.status).toMatchObject({ state: 'idle', pending: 0, message: null })
  })

  it('tło (najpierw wysyłanie, potem jeszcze raz): ten sam plik w linii raz', async () => {
    const engine = await engineFor()
    await engine.pull()
    const sched = new SyncScheduler(engine, { backoffMs: [3_600_000] })
    await vfs.writeFile(absOf(REC), record('telefon'))
    drive.failWhen(/^PUT .*g1\.json/, 423, 2)
    await sched.syncNow(true)
    expect(sched.status.message).toBe('Nie udało się wysłać 1 pliku: goals/g1.json – plik zablokowany na OneDrive')
  })

  it('jedna linia dla pobrania i wysłania', () => {
    expect(failedText([{ rel: REC, message: 'x' }], 'wysłać')).toBe('Nie udało się wysłać 1 pliku: goals/g1.json – x')
  })
})

describe('przegląd R1, pkt 12: obecność telefonu to nie zmiana do wysłania', () => {
  it('plik .presence/ zapisany tu: pending() go nie liczy, pliki danych – tak; obecność i tak idzie na OneDrive', async () => {
    const engine = await engineFor()
    await engine.pull()
    await vfs.mkdir(absOf('.presence'), { recursive: true })
    await vfs.writeFile(absOf('.presence/IPHONE.json'), '{"machine":"IPHONE"}')
    expect(engine.pending()).toBe(0)
    expect(pendingIn(vfs)).toBe(0)
    await vfs.writeFile(absOf(REC), record('telefon'))
    expect(engine.pending()).toBe(1)
    expect(pendingIn(vfs)).toBe(1)
    await engine.push()
    expect(drive.read(`${FOLDER}/.presence/IPHONE.json`)).toBe('{"machine":"IPHONE"}')
    expect(drive.read(`${FOLDER}/${REC}`)).toBe(record('telefon'))
  })
})

describe('przegląd R1, pkt 3 i 7: stan silnika niewczytany (beforeRun)', () => {
  it('pamięć telefonu (StorageError): bez pobierania, zmiany i tak idą; przebieg kończy się błędem z polskim tekstem', async () => {
    const engine = await engineFor()
    await engine.pull()
    await vfs.writeFile(absOf(REC), record('telefon'))
    drive.log.length = 0
    const sched = new SyncScheduler(engine, {
      backoffMs: [3_600_000],
      beforeRun: async () => {
        throw new StorageError(Object.assign(new Error('x'), { name: 'UnknownError' }), true)
      },
      sendsUnready: (e) => e instanceof StorageError
    })
    await sched.syncNow()
    expect(drive.log.some((l) => /\/delta$/.test(l))).toBe(false)
    expect(drive.read(`${FOLDER}/${REC}`)).toBe(record('telefon'))
    expect(sched.status.state).toBe('error')
    expect(sched.status.message).toMatch(/^Pamięć telefonu/)
  })

  it('inny błąd: nic nie wysłane, nic nie pobrane', async () => {
    const engine = await engineFor()
    await engine.pull()
    await vfs.writeFile(absOf(REC), record('telefon'))
    drive.log.length = 0
    const sched = new SyncScheduler(engine, {
      backoffMs: [3_600_000],
      beforeRun: async () => {
        throw new Error('Stan synchronizacji nie wczytał się: x')
      },
      sendsUnready: (e) => e instanceof StorageError
    })
    await sched.syncNow(true)
    expect(drive.log.filter((l) => /\/delta$|^PUT /.test(l))).toEqual([])
    expect(sched.status).toMatchObject({ state: 'error', message: 'Stan synchronizacji nie wczytał się: x', pending: 1 })
  })
})

describe('przegląd R1, pkt 10: stop() nie czeka minut na Retry-After', () => {
  it('OneDrive ogranicza (429, Retry-After 120 s): stop() kończy się od razu, przebieg z błędem; po start() czekanie znowu działa', async () => {
    const engine = await engineFor()
    await engine.pull()
    const sleeper = new Sleeper()
    const slow = new SyncEngine({ vfs, graph: graphOf(drive.http, sleeper.sleep), state, rootId, now: () => now })
    await slow.init()
    const sched = new SyncScheduler(slow, { backoffMs: [3_600_000], sleeper })
    drive.throttleNext(5, 120)
    drive.log.length = 0
    sched.start()
    await vi.waitFor(() => expect(drive.log.some((l) => /\/delta$/.test(l))).toBe(true))
    const t0 = Date.now()
    await sched.stop()
    expect(Date.now() - t0).toBeLessThan(1000)
    expect(sched.status.state).toBe('error')
    // Started again: a wait is a wait.
    drive.throttleNext(0)
    sched.start()
    await expect(sleeper.sleep(20)).resolves.toBeUndefined()
    await sched.stop()
  })

  it('zatrzymany: nowe czekanie kończy się od razu (odmową), nie po czasie', async () => {
    const sleeper = new Sleeper()
    sleeper.halt()
    const t0 = Date.now()
    await expect(sleeper.sleep(60_000)).rejects.toBeTruthy()
    expect(Date.now() - t0).toBeLessThan(1000)
    sleeper.resume()
    await expect(sleeper.sleep(1)).resolves.toBeUndefined()
  })
})

describe('przegląd R1, pkt 9: pierwsze otwarcie bazy telefonu z limitem czasu', () => {
  const hang = (ms: number) => new Promise<never>((_, reject) => setTimeout(() => reject(new Error('wisi')), ms))

  it('IndexedDB nie odpowiada na otwarcie: StorageError („lost”) po czasie, nie wisi', async () => {
    const idb = new FakeIdb()
    idb.hangOpenFrom = 0
    const t0 = Date.now()
    const opened = PhoneDb.open(PHONE_DB, idb as unknown as IDBFactory, 50)
    const err = await Promise.race([opened, hang(1000)]).catch((e: unknown) => e)
    expect(err).toBeInstanceOf(StorageError)
    expect((err as StorageError).lost).toBe(true)
    expect(Date.now() - t0).toBeLessThan(1000)
  })

  it('kontrola: odpowiada – otwarta jak zwykle', async () => {
    const db = await PhoneDb.open(PHONE_DB, new FakeIdb() as unknown as IDBFactory, 50)
    expect(db).toBeInstanceOf(PhoneDb)
  })
})

// The review R2 of 1.22.0 – the push's isolation of a file's failure (the phone's start and sign-out: `phone.test.ts`, „przegląd R2”).
describe('przegląd R2, pkt 2: przeniesiony rekord – nowa ścieżka odrzucona, stara zostaje na OneDrive', () => {
  it('wysłanie nowej ścieżki odrzucone (403): usunięcie starej czeka do następnego przebiegu – rekord nie znika z OneDrive', async () => {
    const engine = await engineFor()
    await engine.pull()
    // A record moved here (a date change moves its file: the new path written first, the old one removed after it).
    await vfs.rename(absOf(REC), absOf('goals/g7.json'))
    // A change made after it still goes.
    await vfs.writeFile(absOf(REC2), record('drugi', 'g2'))
    drive.failWhen(/^PUT .*g7\.json/, 403, 1)
    const res = await engine.push()
    expect(res.failed).toEqual([{ rel: 'goals/g7.json', message: 'OneDrive odmówił dostępu' }])
    expect(drive.read(`${FOLDER}/${REC}`)).toBe(record('a'))
    expect(drive.read(`${FOLDER}/${REC2}`)).toBe(record('drugi', 'g2'))
    expect(engine.pending()).toBe(2)
    // The next run: the new path, then the old one's removal.
    const again = await engine.push()
    expect(again.failed).toEqual([])
    expect(drive.read(`${FOLDER}/goals/g7.json`)).toBe(record('a'))
    expect(drive.read(`${FOLDER}/${REC}`)).toBeNull()
    expect(engine.pending()).toBe(0)
  })

  it('kontrola: bez odrzuconego wysłania przeniesienie idzie w jednym przebiegu', async () => {
    const engine = await engineFor()
    await engine.pull()
    await vfs.rename(absOf(REC), absOf('goals/g7.json'))
    const res = await engine.push()
    expect(res).toMatchObject({ sent: 2, failed: [] })
    expect(drive.read(`${FOLDER}/goals/g7.json`)).toBe(record('a'))
    expect(drive.read(`${FOLDER}/${REC}`)).toBeNull()
  })
})

describe('przegląd R2, pkt 6: folder danych zniknął z OneDrive – wysyłanie przerwane od razu', () => {
  const dirtyThree = async (engine: SyncEngine): Promise<void> => {
    await engine.pull()
    await vfs.writeFile(absOf(REC), record('t1'))
    await vfs.writeFile(absOf(REC2), record('t2', 'g2'))
    await vfs.writeFile(absOf('fi.json'), '{"settings":{"x":1}}')
  }

  it('trzy zmiany (w podfolderze i w głównym): push kończy się błędem folderu danych po pierwszym pliku, bez zapytań o resztę', async () => {
    const engine = await engineFor()
    await dirtyThree(engine)
    drive.remove(FOLDER)
    drive.log.length = 0
    await expect(engine.push()).rejects.toBeInstanceOf(RootGoneError)
    expect(drive.log.filter((l) => l.startsWith('PUT '))).toHaveLength(1)
    expect(drive.log.length).toBeLessThanOrEqual(2)
    expect(engine.pending()).toBe(3)
  })

  it('harmonogram, tło (wysyłanie przed pobraniem): jedno wysłanie na przebieg, stan „błąd” z powodem', async () => {
    const engine = await engineFor()
    await dirtyThree(engine)
    const sched = new SyncScheduler(engine, { backoffMs: [3_600_000] })
    drive.remove(FOLDER)
    drive.log.length = 0
    await sched.syncNow(true)
    expect(drive.log.filter((l) => l.startsWith('PUT '))).toHaveLength(1)
    expect(sched.status).toMatchObject({ state: 'error', pending: 3, message: new RootGoneError().message })
    // The pull first (an ordinary run): the same.
    drive.log.length = 0
    await sched.syncNow()
    expect(drive.log.filter((l) => l.startsWith('PUT '))).toHaveLength(1)
    expect(sched.status).toMatchObject({ state: 'error', pending: 3 })
  })

  it('kontrola: 404 jednego pliku przy istniejącym folderze danych – błąd tego pliku, reszta idzie', async () => {
    const engine = await engineFor()
    await dirtyThree(engine)
    drive.failWhen(/^PUT .*g1\.json/, 404, 2)
    const res = await engine.push()
    expect(res.failed).toEqual([{ rel: REC, message: 'brak folderu albo pliku na OneDrive' }])
    expect(drive.read(`${FOLDER}/${REC2}`)).toBe(record('t2', 'g2'))
    expect(drive.read(`${FOLDER}/fi.json`)).toBe('{"settings":{"x":1}}')
  })

  it('kontrola: brak podfolderu na OneDrive (nowy rok) – folder zrobiony, plik wysłany', async () => {
    const engine = await engineFor()
    await engine.pull()
    drive.autoFolders = false
    await vfs.mkdir(absOf('goals/archiwum'), { recursive: true })
    await vfs.writeFile(absOf('goals/archiwum/g5.json'), record('nowy', 'g5'))
    const res = await engine.push()
    expect(res.failed).toEqual([])
    expect(drive.read(`${FOLDER}/goals/archiwum/g5.json`)).toBe(record('nowy', 'g5'))
  })
})

// The review R3 of 1.22.0 – the push's order and its refusals, the run before signing out (the phone's start and sign-out: `phone.test.ts`,
// „przegląd R3”).
describe('przegląd R3, pkt 1: przeniesiony i ponownie zmieniony rekord – usunięcia dopiero po wysłaniach', () => {
  it('g1 → g7, potem zmiana g7 (nagrobek g1 starszy niż zmiana g7), wysłanie g7 odrzucone (403): g1 zostaje na OneDrive; następny przebieg – g7, potem usunięcie g1', async () => {
    const engine = await engineFor()
    await engine.pull()
    await vfs.rename(absOf(REC), absOf('goals/g7.json'))
    await vfs.writeFile(absOf('goals/g7.json'), record('zmieniony'))
    drive.failWhen(/^PUT .*g7\.json/, 403, 1)
    const res = await engine.push()
    expect(drive.read(`${FOLDER}/${REC}`)).toBe(record('a'))
    expect(drive.read(`${FOLDER}/goals/g7.json`)).toBeNull()
    expect(res.failed).toEqual([{ rel: 'goals/g7.json', message: 'OneDrive odmówił dostępu' }])
    expect(res.held).toBe(1)
    expect(engine.pending()).toBe(2)
    const again = await engine.push()
    expect(again).toMatchObject({ failed: [], held: 0 })
    expect(drive.read(`${FOLDER}/goals/g7.json`)).toBe(record('zmieniony'))
    expect(drive.read(`${FOLDER}/${REC}`)).toBeNull()
    expect(engine.pending()).toBe(0)
  })
})

describe('przegląd R3, pkt 2: usunięcia wstrzymane tylko po odrzuconym pliku danych – i powiedziane', () => {
  it('odrzucone wysłanie obecności telefonu (403): usunięcie rekordu idzie w tym samym przebiegu', async () => {
    const engine = await engineFor()
    await engine.pull()
    await vfs.mkdir(absOf('.presence'), { recursive: true })
    await vfs.writeFile(absOf('.presence/IPHONE.json'), '{"machine":"IPHONE"}')
    await vfs.rm(absOf(REC))
    drive.failWhen(/^PUT .*\.presence/, 403, 1)
    const res = await engine.push()
    expect(drive.read(`${FOLDER}/${REC}`)).toBeNull()
    expect(res.failed).toEqual([{ rel: '.presence/IPHONE.json', message: 'OneDrive odmówił dostępu' }])
    expect(res.held).toBe(0)
  })

  it('odrzucone wysłanie pliku danych (423): usunięcie czeka – w wyniku (held) i w linii stanu; następny przebieg wysyła oba', async () => {
    drive.put(`${FOLDER}/${REC2}`, record('b', 'g2'))
    const engine = await engineFor()
    await engine.pull()
    const sched = new SyncScheduler(engine, { backoffMs: [3_600_000] })
    await vfs.writeFile(absOf(REC), record('telefon'))
    await vfs.rm(absOf(REC2))
    drive.failWhen(/^PUT .*g1\.json/, 423, 1)
    await sched.syncNow()
    expect(drive.read(`${FOLDER}/${REC2}`)).toBe(record('b', 'g2'))
    expect(sched.status).toMatchObject({ state: 'idle', pending: 2 })
    expect(sched.status.message).toBe('Nie udało się wysłać 1 pliku: goals/g1.json – plik zablokowany na OneDrive · 1 usunięcie czeka')
    await sched.syncNow()
    expect(sched.status).toMatchObject({ state: 'idle', pending: 0, message: null })
    expect(drive.read(`${FOLDER}/${REC}`)).toBe(record('telefon'))
    expect(drive.read(`${FOLDER}/${REC2}`)).toBeNull()
  })

  it('liczba wstrzymanych usunięć w linii stanu – odmiana', () => {
    expect(heldText(0)).toBeNull()
    expect(heldText(1)).toBe('1 usunięcie czeka')
    expect(heldText(3)).toBe('3 usunięcia czekają')
    expect(heldText(5)).toBe('5 usunięć czeka')
  })
})

describe('przegląd R3, pkt 6: 404 wysłania – skrót tego wysłania znika zawsze', () => {
  it('sprawdzenie folderu danych po 404 bez połączenia: push przerwany, skrót tego wysłania nie zostaje na liście niepotwierdzonych', async () => {
    await (await engineFor()).pull()
    await vfs.writeFile(absOf(REC), record('telefon'))
    drive.failWhen(/^PUT .*g1\.json/, 404, 1)
    const engine = await engineFor(async (req) => {
      // The data folder's own item (its id in `idOf`'s form – T573).
      if (req.method === 'GET' && new URL(req.url).pathname.toLowerCase().endsWith(`/items/${rootId.toLowerCase()}`)) throw new NetworkError('przerwane')
      return drive.http(req)
    })
    await expect(engine.push()).rejects.toBeInstanceOf(NetworkError)
    expect(vfs.get(absOf(REC))!.sent ?? []).toEqual([])
  })

  it('kontrola: 404, folder ścieżki zrobiony, drugie wysłanie bez odpowiedzi – jego skrót na liście (wersja na OneDrive to wysłanie telefonu)', async () => {
    await (await engineFor()).pull()
    drive.autoFolders = false
    await vfs.mkdir(absOf('goals/archiwum'), { recursive: true })
    await vfs.writeFile(absOf('goals/archiwum/g5.json'), record('nowy', 'g5'))
    let puts = 0
    const engine = await engineFor(async (req) => {
      const res = await drive.http(req)
      if (req.method === 'PUT' && ++puts === 2) throw new NetworkError('odpowiedź zginęła')
      return res
    })
    await expect(engine.push()).rejects.toBeInstanceOf(NetworkError)
    expect(drive.read(`${FOLDER}/goals/archiwum/g5.json`)).toBe(record('nowy', 'g5'))
    expect(vfs.get(absOf('goals/archiwum/g5.json'))!.sent).toEqual([sha1Hex(enc.encode(record('nowy', 'g5')))])
  })
})

describe('przegląd R3, pkt 7: syncWithin ma limit także bez Sleepera', () => {
  it('harmonogram bez sleepera, OneDrive każe czekać (Retry-After), a czekanie silnika się nie kończy: syncWithin wraca po terminie', async () => {
    await (await engineFor()).pull()
    await vfs.writeFile(absOf(REC), record('telefon'))
    const never = () => new Promise<void>(() => undefined)
    const slow = new SyncEngine({ vfs, graph: graphOf(drive.http, never), state, rootId, now: () => now })
    await slow.init()
    const sched = new SyncScheduler(slow, { backoffMs: [3_600_000] })
    drive.throttleNext(5, 120)
    const t0 = Date.now()
    const done = await Promise.race([sched.syncWithin(50).then(() => true), new Promise<boolean>((r) => setTimeout(() => r(false), 2000))])
    expect(done).toBe(true)
    expect(Date.now() - t0).toBeLessThan(1000)
  })
})
