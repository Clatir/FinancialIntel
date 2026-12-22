// adapted from RegulatedDay tests/mobile/sync-push-after-pull-error.test.ts, phone-background.test.ts @ eb54cd3
// T575: going to the background sends first (iOS may suspend the app any moment – RD P-13); a pull that failed still sends the
// changes made here (RD P-12) – not without a connection; a run asked for during another is done once the one after it ended.
// T573: the files a pull could not fetch are told in the status.
import { beforeEach, describe, expect, it } from 'vitest'
import { useVfs } from '../../src/mobile/node/fs'
import { MemoryPersistence, Vfs } from '../../src/mobile/vfs/vfs'
import { MemorySyncPersistence } from '../../src/mobile/sync/state'
import { GraphClient } from '../../src/mobile/sync/graph'
import { NetworkError, type Http, type HttpRequest } from '../../src/mobile/sync/http'
import { MIRROR, SyncEngine, absOf } from '../../src/mobile/sync/engine'
import { SyncScheduler, failedText, type SchedulerOptions } from '../../src/mobile/sync/scheduler'
import { FakeDrive } from './fakeGraph'

const FOLDER = 'FinancialIntel'
const REC = 'goals/g1.json'
const record = (note: string) => `${JSON.stringify({ id: 'g1', name: note })}\n`
const synced = (p: string) => p.startsWith(`${MIRROR}/`)

let drive: FakeDrive
let vfs: Vfs
let log: string[]
/** What the next delta request meets (null – the fake OneDrive answers). */
let deltaFails: (() => never) | 'http500' | null
/** The next delta request waits for this (a run held at its pull). */
let deltaHold: Promise<void> | null

const kind = (req: HttpRequest): string => {
  const u = new URL(req.url)
  if (/\/delta$/.test(u.pathname)) return 'pull'
  if (req.method === 'PUT') return 'push'
  return 'other'
}

const http: Http = async (req) => {
  const k = kind(req)
  if (k !== 'other') log.push(k)
  if (k === 'pull' && deltaFails === 'http500') return { status: 500, headers: { 'content-type': 'application/json' }, json: { error: { code: 'generalException', message: 'boom' } } }
  if (k === 'pull' && typeof deltaFails === 'function') deltaFails()
  if (k === 'pull' && deltaHold) {
    const hold = deltaHold
    deltaHold = null
    await hold
  }
  return drive.http(req)
}

async function scheduler(o: SchedulerOptions = {}): Promise<{ engine: SyncEngine; sched: SyncScheduler }> {
  const graph = new GraphClient({ http, token: async () => drive.token, renew: async () => false, base: drive.base, sleep: async () => undefined })
  const engine = new SyncEngine({ vfs, graph, state: new MemorySyncPersistence(), rootId: drive.find(FOLDER)!.id })
  await engine.init()
  await engine.pull()
  return { engine, sched: new SyncScheduler(engine, { backoffMs: [3_600_000], ...o }) }
}

beforeEach(async () => {
  drive = new FakeDrive()
  drive.put(`${FOLDER}/fi.json`, '{"settings":{}}')
  drive.put(`${FOLDER}/${REC}`, record('a'))
  vfs = new Vfs(new MemoryPersistence(), { synced })
  await vfs.load()
  useVfs(vfs)
  log = []
  deltaFails = null
  deltaHold = null
})

describe('T575: przejście w tło – najpierw wysyłanie', () => {
  it('syncNow(true): zmiana z telefonu idzie na OneDrive przed pobraniem', async () => {
    const { sched } = await scheduler()
    await vfs.writeFile(absOf(REC), record('telefon'))
    log = []
    await sched.syncNow(true)
    expect(log.indexOf('push')).toBeGreaterThanOrEqual(0)
    expect(log.indexOf('push')).toBeLessThan(log.indexOf('pull'))
    expect(drive.read(`${FOLDER}/${REC}`)).toBe(record('telefon'))
    expect(sched.status).toMatchObject({ state: 'idle', pending: 0 })
  })

  it('kontrola: zwykły przebieg pobiera, potem wysyła', async () => {
    const { sched } = await scheduler()
    await vfs.writeFile(absOf(REC), record('telefon'))
    log = []
    await sched.syncNow()
    expect(log).toEqual(['pull', 'push'])
  })

  it('przejście w tło w trakcie przebiegu: zmiana zrobiona w jego trakcie wysłana, zanim syncNow(true) się skończy', async () => {
    const { sched } = await scheduler()
    let release!: () => void
    deltaHold = new Promise<void>((r) => (release = r))
    // In front (asking regularly): the run of the start holds at its pull.
    sched.start()
    const slow = sched.syncNow()
    await new Promise((r) => setTimeout(r, 0))
    // The run in progress holds at its pull: a change is made meanwhile, then the app goes to the background.
    await vfs.writeFile(absOf(REC), record('w trakcie'))
    let done = false
    const bg = sched.syncNow(true).then(() => (done = true))
    await new Promise((r) => setTimeout(r, 0))
    expect(done).toBe(false)
    log = []
    release()
    await slow
    await bg
    // The run after the held one: sends first.
    expect(log.slice(0, 2)).toEqual(['push', 'pull'])
    expect(drive.read(`${FOLDER}/${REC}`)).toBe(record('w trakcie'))
    expect(sched.status.pending).toBe(0)
    await sched.stop()
  })
})

describe('T575: pobieranie się nie udało – zmiany z telefonu idą mimo to', () => {
  it('OneDrive odpowiada 500 na deltę (po ponowieniach): zmiana wysłana, przebieg kończy się błędem pobierania', async () => {
    const { engine, sched } = await scheduler()
    await vfs.writeFile(absOf(REC), record('telefon'))
    deltaFails = 'http500'
    log = []
    await sched.syncNow()
    expect(drive.read(`${FOLDER}/${REC}`)).toBe(record('telefon'))
    expect(engine.pending()).toBe(0)
    expect(sched.status).toMatchObject({ state: 'error', pending: 0 })
    // In Polish by the status (RD 2dd542cf – `graphErrorText`), never Graph's own text („boom”).
    expect(sched.status.message).toBe('OneDrive chwilowo nie działa (błąd 500) – telefon spróbuje ponownie.')
  })

  it('brak połączenia przy pobieraniu: nic nie jest wysyłane, stan „offline”', async () => {
    const { engine, sched } = await scheduler()
    await vfs.writeFile(absOf(REC), record('telefon'))
    deltaFails = () => {
      throw new NetworkError()
    }
    log = []
    await sched.syncNow()
    expect(log).toEqual(['pull'])
    expect(drive.read(`${FOLDER}/${REC}`)).toBe(record('a'))
    expect(engine.pending()).toBe(1)
    expect(sched.status.state).toBe('offline')
  })

  it('przejście w tło bez połączenia: wysyłanie nie rusza pobierania ani drugiego wysyłania', async () => {
    const { sched } = await scheduler()
    await vfs.writeFile(absOf(REC), record('telefon'))
    const was = drive.offline
    drive.offline = true
    log = []
    await sched.syncNow(true)
    drive.offline = was
    expect(log.filter((k) => k === 'pull')).toEqual([])
    expect(sched.status.state).toBe('offline')
  })
})

describe('T573: pliki, których pobranie się nie udało, w stanie synchronizacji', () => {
  it('jedna linia: liczba, pierwszy plik z powodem, reszta zliczona', () => {
    expect(failedText([])).toBeNull()
    expect(failedText([{ rel: REC, message: 'OneDrive nie podał treści pliku' }])).toBe('Nie udało się pobrać 1 pliku: goals/g1.json – OneDrive nie podał treści pliku')
    expect(failedText([
      { rel: REC, message: 'x' },
      { rel: 'goals/g2.json', message: 'y' },
      { rel: 'goals/g3.json', message: 'z' }
    ])).toBe('Nie udało się pobrać 3 plików: goals/g1.json – x (i 2 więcej)')
  })

  it('przebieg z plikiem odmówionym: stan „idle” z komunikatem; następny udany przebieg go czyści', async () => {
    const { sched } = await scheduler()
    drive.put(`${FOLDER}/${REC}`, record('komputer'))
    drive.failWhen(/__download/, 403, 2)
    await sched.syncNow()
    expect(sched.status.state).toBe('idle')
    expect(sched.status.message).toMatch(/^Nie udało się pobrać 1 pliku: goals\/g1\.json – /)
    await sched.syncNow()
    expect(sched.status.message).toBeNull()
    expect(new TextDecoder().decode(vfs.get(absOf(REC))!.data!)).toBe(record('komputer'))
  })
})

// The review R2 of G1-5 (T626): right before each push the run asks `beforePush` (the phone: its data folder still outside ICTTJ's) – its
// refusal fails the run with its reason, nothing more sent nor pulled in it.
describe('przegląd R2 G1-5 (T626): beforePush – tuż przed każdym wysłaniem', () => {
  /** The check before a push: logged; `refuse` – it fails so. */
  let refuse: Error | null
  const beforePush = async (): Promise<void> => {
    log.push('check')
    if (refuse) throw refuse
  }

  beforeEach(() => {
    refuse = null
  })

  it('każde wysłanie przebiegu po sprawdzeniu – także wysłanie przed pobraniem (zejście w tło)', async () => {
    const { sched } = await scheduler({ beforePush })
    await vfs.writeFile(absOf(REC), record('telefon'))
    log = []
    await sched.syncNow()
    expect(log).toEqual(['pull', 'check', 'push'])
    await vfs.writeFile(absOf(REC), record('tło'))
    log = []
    await sched.syncNow(true)
    expect(log).toEqual(['check', 'push', 'pull', 'check'])
    expect(drive.read(`${FOLDER}/${REC}`)).toBe(record('tło'))
    expect(sched.status).toMatchObject({ state: 'idle', pending: 0 })
  })

  it('sprawdzenie odmawia po pobraniu: nic nie wysłane, przebieg kończy się jego powodem', async () => {
    const { sched } = await scheduler({ beforePush })
    await vfs.writeFile(absOf(REC), record('telefon'))
    refuse = new Error('Folder w folderze ICTTJ')
    log = []
    await sched.syncNow()
    expect(log).toEqual(['pull', 'check'])
    expect(drive.read(`${FOLDER}/${REC}`)).toBe(record('a'))
    expect(sched.status).toMatchObject({ state: 'error', message: 'Folder w folderze ICTTJ', pending: 1 })
  })

  it('sprawdzenie odmawia przy zejściu w tło: ani wysłania, ani pobrania', async () => {
    const { sched } = await scheduler({ beforePush })
    await vfs.writeFile(absOf(REC), record('telefon'))
    refuse = new Error('Folder w folderze ICTTJ')
    log = []
    await sched.syncNow(true)
    expect(log).toEqual(['check'])
    expect(drive.read(`${FOLDER}/${REC}`)).toBe(record('a'))
    expect(sched.status).toMatchObject({ state: 'error', message: 'Folder w folderze ICTTJ', pending: 1 })
  })

  it('pobieranie się nie udało (500), a sprawdzenie odmawia: nic nie wysłane, przebieg kończy się powodem sprawdzenia, nie pobierania', async () => {
    const { sched } = await scheduler({ beforePush })
    await vfs.writeFile(absOf(REC), record('telefon'))
    deltaFails = 'http500'
    refuse = new Error('Folder w folderze ICTTJ')
    log = []
    await sched.syncNow()
    expect(log.filter((k) => k !== 'pull')).toEqual(['check'])
    expect(drive.read(`${FOLDER}/${REC}`)).toBe(record('a'))
    expect(sched.status).toMatchObject({ state: 'error', message: 'Folder w folderze ICTTJ', pending: 1 })
  })
})
