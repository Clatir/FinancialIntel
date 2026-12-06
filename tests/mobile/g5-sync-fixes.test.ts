// G5-2 (1.24.5) – the review of 1.24.0, area S: S-1 (the token's requests over Capacitor's native HTTP had no limit of time – a run,
// „Wyloguj” and „Inny folder” waited up to 10 minutes), S-4 (the pauses after failures: the tick of 30 s and every change went around
// them, a `Retry-After` over 120 s was not honored). Each rule a case that fails without its fix.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useVfs } from '../../src/mobile/node/fs'
import { MemoryPersistence, Vfs } from '../../src/mobile/vfs/vfs'
import { MemorySyncPersistence } from '../../src/mobile/sync/state'
import { GraphClient, GraphError, RETRY_WAIT_MAX_S, SCREEN_WAIT_MAX_S } from '../../src/mobile/sync/graph'
import { REPLY_MS, TimeoutError, capacitorHttp, type Http, type HttpRequest, type HttpResponse } from '../../src/mobile/sync/http'
import { TokenSource, exchangeCode, type AuthStore, type SavedAuth } from '../../src/mobile/sync/auth'
import { MIRROR, RootGoneError, SyncEngine, absOf } from '../../src/mobile/sync/engine'
import { RETRY_AFTER_MAX_MS, SyncScheduler, type SchedulerOptions } from '../../src/mobile/sync/scheduler'
import { FakeDrive } from './fakeGraph'

const FOLDER = 'FinancialIntel'
const REC = 'goals/g1.json'
const record = (note: string) => `${JSON.stringify({ id: 'g1', name: note })}\n`
const synced = (p: string) => p.startsWith(`${MIRROR}/`)

type Native = (opts: Record<string, unknown>) => Promise<{ status: number; headers: Record<string, string>; data: unknown }>

/** Capacitor's native HTTP over the fake OneDrive (its token endpoint): the answer's JSON as text, as the plugin gives it. */
const nativeOver =
  (drive: FakeDrive): Native =>
  async (opts) => {
    const res = await drive.http({ method: opts.method as HttpRequest['method'], url: String(opts.url), headers: opts.headers as Record<string, string>, body: opts.data as string | undefined })
    return { status: res.status, headers: res.headers, data: res.json === undefined ? '' : JSON.stringify(res.json) }
  }

/** A native request that never answers (a half-open connection – Capacitor's own limit is 600 s when none is given). */
const never: Native = () => new Promise(() => undefined)

let drive: FakeDrive
let vfs: Vfs
/** What a delta request meets instead of the fake OneDrive (null – the fake answers). */
let deltaAnswer: (() => HttpResponse) | null
/** The next delta request waits for this first (a run held at its pull). */
let deltaHold: Promise<void> | null
/** The times (ms since the start of the fake clock) the delta was asked for (a run after a failed one may ask twice – one entry). */
let asked: number[]
let t0: number
/** The times runs asked for the delta. */
const deltas = (): number[] => [...new Set(asked)]

const http: Http = async (req) => {
  if (/\/delta$/.test(new URL(req.url).pathname)) {
    asked.push(Date.now() - t0)
    if (deltaHold) {
      const hold = deltaHold
      deltaHold = null
      await hold
    }
    if (deltaAnswer) return deltaAnswer()
  }
  return drive.http(req)
}

const answer = (status: number, retryAfter?: number) => (): HttpResponse => ({
  status,
  headers: { 'content-type': 'application/json', ...(retryAfter != null ? { 'retry-after': String(retryAfter) } : {}) },
  json: { error: { code: status === 429 ? 'activityLimitReached' : 'generalException', message: 'busy' } }
})

/** A change of the record made here (the mirror's write waits for a timer of 0 ms – the fake clock moves it). */
async function change(note: string): Promise<void> {
  const write = vfs.writeFile(absOf(REC), record(note))
  await vi.advanceTimersByTimeAsync(0)
  await write
}

async function scheduler(o: SchedulerOptions = {}, retries = 0): Promise<{ engine: SyncEngine; sched: SyncScheduler }> {
  const graph = new GraphClient({ http, token: async () => drive.token, renew: async () => false, base: drive.base, sleep: async () => undefined, retries })
  const engine = new SyncEngine({ vfs, graph, state: new MemorySyncPersistence(), rootId: drive.find(FOLDER)!.id })
  await engine.init()
  await engine.pull()
  vi.useFakeTimers()
  t0 = Date.now()
  asked = []
  return { engine, sched: new SyncScheduler(engine, o) }
}

beforeEach(async () => {
  drive = new FakeDrive()
  drive.put(`${FOLDER}/fi.json`, '{"settings":{}}')
  drive.put(`${FOLDER}/${REC}`, record('a'))
  vfs = new Vfs(new MemoryPersistence(), { synced })
  await vfs.load()
  useVfs(vfs)
  deltaAnswer = null
  deltaHold = null
  asked = []
})

afterEach(() => {
  vi.useRealTimers()
})

describe('S-1: zapytania o token (natywny HTTP Capacitora) z limitem czasu', () => {
  it('natywny HTTP dostaje connectTimeout i readTimeout = REPLY_MS (bez nich Capacitor czeka 600 s)', async () => {
    let seen: Record<string, unknown> | null = null
    const native = capacitorHttp(async (opts) => {
      seen = opts
      return { status: 200, headers: { 'content-type': 'application/json' }, data: '{}' }
    })
    await native({ method: 'POST', url: 'https://login.example/token', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'grant_type=refresh_token' })
    expect(seen).toMatchObject({ connectTimeout: REPLY_MS, readTimeout: REPLY_MS })
  })

  it('natywne zapytanie bez odpowiedzi: TimeoutError po REPLY_MS + 1 s (formularz poniżej 4 KiB, jak fetchHttp) – nie wcześniej (limit nie zależy od wtyczki)', async () => {
    vi.useFakeTimers()
    let outcome: unknown = 'w toku'
    void capacitorHttp(never)({ method: 'POST', url: 'https://login.example/token', body: 'grant_type=refresh_token' }).then(
      () => (outcome = 'odpowiedź'),
      (e: unknown) => (outcome = e)
    )
    await vi.advanceTimersByTimeAsync(REPLY_MS + 1000 - 1)
    expect(outcome).toBe('w toku')
    await vi.advanceTimersByTimeAsync(1)
    expect(outcome).toBeInstanceOf(TimeoutError)
  })

  it('duża treść zapytania: sekunda więcej na każde 4 KiB (jak fetchHttp)', async () => {
    vi.useFakeTimers()
    let outcome: unknown = 'w toku'
    void capacitorHttp(never)({ method: 'PUT', url: 'https://x.example/a', body: new Uint8Array(40 * 1024) }).then(
      () => (outcome = 'odpowiedź'),
      (e: unknown) => (outcome = e)
    )
    await vi.advanceTimersByTimeAsync(REPLY_MS + 10_000 - 1)
    expect(outcome).toBe('w toku')
    await vi.advanceTimersByTimeAsync(1)
    expect(outcome).toBeInstanceOf(TimeoutError)
  })

  it('odpowiedź natywna po limicie (także odmowa) nic nie zmienia i nie jest nieobsłużonym błędem', async () => {
    vi.useFakeTimers()
    let fail!: (e: Error) => void
    const late = capacitorHttp(() => new Promise((_, reject) => (fail = reject)))
    let outcome: unknown = 'w toku'
    void late({ method: 'POST', url: 'https://login.example/token', body: 'x' }).then(
      () => (outcome = 'odpowiedź'),
      (e: unknown) => (outcome = e)
    )
    await vi.advanceTimersByTimeAsync(REPLY_MS + 1000)
    expect(outcome).toBeInstanceOf(TimeoutError)
    fail(new Error('The request timed out.'))
    await vi.advanceTimersByTimeAsync(0)
    expect(outcome).toBeInstanceOf(TimeoutError)
  })

  it('„Zaloguj w Microsoft” (wymiana kodu) przy martwym połączeniu: odmowa po REPLY_MS + 1 s, nie po 10 minutach', async () => {
    vi.useFakeTimers()
    let outcome: unknown = 'w toku'
    void exchangeCode(capacitorHttp(never), `${drive.base}/token`, 'client', 'code-1', 'verifier').then(
      () => (outcome = 'zalogowano'),
      (e: unknown) => (outcome = e)
    )
    await vi.advanceTimersByTimeAsync(REPLY_MS + 1000)
    expect(outcome).toBeInstanceOf(TimeoutError)
  })

  it('odnowienie tokenu bez odpowiedzi: przebieg kończy się „brak połączenia” po limicie, stop() („Wyloguj”, „Inny folder”) wraca w nim; sieć wróciła – token i przebieg', async () => {
    let saved: SavedAuth | null = { clientId: 'c', refreshToken: 'refresh-1', account: null, accountId: null }
    const store: AuthStore = { get: async () => saved, set: async (a) => void (saved = a) }
    let hang = false
    const native: Native = (opts) => (hang ? never(opts) : nativeOver(drive)(opts))
    let now = Date.parse('2026-12-06T10:00:00.000Z')
    const tokens = new TokenSource(capacitorHttp(native), `${drive.base}/token`, store, () => now)
    const graph = new GraphClient({ http: drive.http, token: () => tokens.token(), renew: () => tokens.renew(), base: drive.base })
    const engine = new SyncEngine({ vfs, graph, state: new MemorySyncPersistence(), rootId: drive.find(FOLDER)!.id })
    await engine.init()
    await engine.pull()
    // An hour later (the access token expired): the renewal meets a dead connection.
    now += 3_600_000
    hang = true
    vi.useFakeTimers()
    const sched = new SyncScheduler(engine)
    sched.start()
    await vi.advanceTimersByTimeAsync(REPLY_MS + 1000 - 1)
    expect(sched.status.state).toBe('syncing')
    await vi.advanceTimersByTimeAsync(1)
    expect(sched.status.state).toBe('offline')
    // Signing out or another folder while such a renewal is under way: stop() waits for the run – within the same limit.
    void sched.syncNow()
    await vi.advanceTimersByTimeAsync(0)
    expect(sched.status.state).toBe('syncing')
    let stopped = false
    void sched.stop().then(() => (stopped = true))
    await vi.advanceTimersByTimeAsync(REPLY_MS + 1000)
    expect(stopped).toBe(true)
    // The network back: the token renewed, the run goes through.
    hang = false
    const run = sched.syncNow()
    await vi.advanceTimersByTimeAsync(100)
    await run
    expect(sched.status.state).toBe('idle')
    expect(saved?.refreshToken).toBe('refresh-1')
  })
})

describe('S-4: przerwy po porażkach – takt 30 s i zmiana ich nie omijają', () => {
  it('5 minut awarii OneDrive (500): przebiegi po przerwach 10 / 30 / 60 / 120 s – w 0, 10, 40, 100 i 220 s, nie co 30 s', async () => {
    const { sched } = await scheduler()
    deltaAnswer = answer(500)
    sched.start()
    await vi.advanceTimersByTimeAsync(300_000)
    await sched.stop()
    expect(deltas()).toEqual([0, 10_000, 40_000, 100_000, 220_000])
    expect(sched.status.state).toBe('error')
  })

  it('zmiana w czasie przerwy idzie z przebiegiem na jej końcu, nie po 1,5 s', async () => {
    const { sched } = await scheduler({ backoffMs: [60_000] })
    deltaAnswer = answer(500)
    sched.start()
    await vi.advanceTimersByTimeAsync(5_000)
    expect(deltas()).toEqual([0])
    deltaAnswer = null
    await change('telefon')
    sched.kick()
    await vi.advanceTimersByTimeAsync(54_999)
    expect(deltas()).toEqual([0])
    expect(drive.read(`${FOLDER}/${REC}`)).toBe(record('a'))
    await vi.advanceTimersByTimeAsync(1)
    expect(deltas()).toEqual([0, 60_000])
    await vi.advanceTimersByTimeAsync(100)
    expect(drive.read(`${FOLDER}/${REC}`)).toBe(record('telefon'))
    expect(sched.status).toMatchObject({ state: 'idle', pending: 0 })
    await sched.stop()
  })

  it('zmiana w czasie przebiegu, który się nie uda: nie ponawia zaraz po nim – czeka przerwa', async () => {
    const { sched } = await scheduler({ backoffMs: [60_000] })
    let release!: () => void
    deltaHold = new Promise<void>((r) => (release = r))
    deltaAnswer = answer(500)
    sched.start()
    await vi.advanceTimersByTimeAsync(0)
    // The run's pull holds; a change is made and its moment (1,5 s) passes meanwhile; then the pull fails.
    await change('telefon')
    sched.kick()
    await vi.advanceTimersByTimeAsync(2_000)
    release()
    await vi.advanceTimersByTimeAsync(30_000)
    expect(deltas()).toEqual([0])
    expect(sched.status.state).toBe('error')
    await sched.stop()
  })

  it('takt w czasie długiego przebiegu, który się nie uda: nie ponawia zaraz po nim – czeka przerwa', async () => {
    const { sched } = await scheduler({ backoffMs: [60_000] })
    let release!: () => void
    deltaHold = new Promise<void>((r) => (release = r))
    deltaAnswer = answer(500)
    sched.start()
    // The run's pull holds past the tick of 30 s, then fails.
    await vi.advanceTimersByTimeAsync(35_000)
    release()
    await vi.advanceTimersByTimeAsync(59_999)
    expect(deltas()).toEqual([0])
    await vi.advanceTimersByTimeAsync(1)
    expect(deltas()).toEqual([0, 95_000])
    await sched.stop()
  })

  it('kontrola: zmiana w czasie przebiegu, który się udał – następny przebieg zaraz po nim (jak dotąd)', async () => {
    const { sched } = await scheduler()
    let release!: () => void
    deltaHold = new Promise<void>((r) => (release = r))
    sched.start()
    await vi.advanceTimersByTimeAsync(0)
    await change('telefon')
    sched.kick()
    await vi.advanceTimersByTimeAsync(2_000)
    release()
    await vi.advanceTimersByTimeAsync(0)
    expect(deltas()).toEqual([0, 2_000])
    expect(drive.read(`${FOLDER}/${REC}`)).toBe(record('telefon'))
    expect(sched.status).toMatchObject({ state: 'idle', pending: 0 })
    await sched.stop()
  })

  it('„Synchronizuj teraz” w czasie przerwy: przebieg od razu (prośba użytkownika)', async () => {
    const { sched } = await scheduler({ backoffMs: [60_000] })
    deltaAnswer = answer(500)
    sched.start()
    await vi.advanceTimersByTimeAsync(5_000)
    deltaAnswer = null
    await sched.syncNow()
    expect(deltas()).toEqual([0, 5_000])
    expect(sched.status.state).toBe('idle')
    await sched.stop()
  })

  it('powrót z tła w czasie przerwy po zwykłej porażce: przebieg od razu (sieć mogła wrócić)', async () => {
    const { sched } = await scheduler({ backoffMs: [60_000] })
    deltaAnswer = answer(500)
    sched.start()
    await vi.advanceTimersByTimeAsync(5_000)
    await sched.stop()
    deltaAnswer = null
    sched.start()
    await vi.advanceTimersByTimeAsync(0)
    expect(deltas()).toEqual([0, 5_000])
    expect(sched.status.state).toBe('idle')
    await sched.stop()
  })

  it('folder danych zniknął (RootGoneError – bez własnego ponowienia): takt czeka przerwy, nie pyta co 30 s', async () => {
    const { sched } = await scheduler()
    await change('telefon')
    drive.remove(FOLDER)
    sched.start()
    await vi.advanceTimersByTimeAsync(0)
    expect(sched.status.message).toBe(new RootGoneError().message)
    await vi.advanceTimersByTimeAsync(300_000)
    await sched.stop()
    // Pauses of 10, 30, 60, 120 s – asked by the tick once each ended: 0, 30, 60, 120, 240 s (not 11 runs).
    expect(deltas()).toEqual([0, 30_000, 60_000, 120_000, 240_000])
  })
})

describe('S-4: Retry-After OneDrive honorowane w całości', () => {
  it('klient Graph: Retry-After ponad RETRY_WAIT_MAX_S – bez czekania w zapytaniu, odpowiedź od razu, błąd niesie czas', async () => {
    const waits: number[] = []
    let calls = 0
    const graph = new GraphClient({
      http: async (req) => (calls++ === 0 ? answer(429, 300)() : drive.http(req)),
      token: async () => drive.token,
      renew: async () => false,
      base: drive.base,
      sleep: async (ms) => void waits.push(ms)
    })
    const e = await graph.me().catch((x: unknown) => x)
    expect(waits).toEqual([])
    expect(calls).toBe(1)
    expect(e).toBeInstanceOf(GraphError)
    expect(e).toMatchObject({ status: 429, retryAfterMs: 300_000 })
  })

  it('klient Graph: Retry-After do RETRY_WAIT_MAX_S – czekanie w zapytaniu i ponowienie (jak dotąd)', async () => {
    const waits: number[] = []
    let calls = 0
    const graph = new GraphClient({
      http: async (req) => (calls++ === 0 ? answer(429, RETRY_WAIT_MAX_S)() : drive.http(req)),
      token: async () => drive.token,
      renew: async () => false,
      base: drive.base,
      sleep: async (ms) => void waits.push(ms)
    })
    await expect(graph.me()).resolves.toBeTruthy()
    expect(waits).toEqual([RETRY_WAIT_MAX_S * 1000])
  })

  it('429 z Retry-After 300 s: ani zmiana, ani takt nie pytają wcześniej; przebieg po 300 s (dłużej niż przerwa 120 s)', async () => {
    const { sched } = await scheduler({ backoffMs: [120_000] })
    deltaAnswer = answer(429, 300)
    sched.start()
    await vi.advanceTimersByTimeAsync(100)
    expect(sched.status.state).toBe('error')
    deltaAnswer = null
    await change('telefon')
    sched.kick()
    await vi.advanceTimersByTimeAsync(299_899)
    expect(deltas()).toEqual([0])
    await vi.advanceTimersByTimeAsync(1)
    expect(deltas()).toEqual([0, 300_000])
    await vi.advanceTimersByTimeAsync(100)
    expect(drive.read(`${FOLDER}/${REC}`)).toBe(record('telefon'))
    expect(sched.status.state).toBe('idle')
    await sched.stop()
  })

  it('429 z Retry-After 300 s: powrót z tła przed jego końcem nie pyta – pyta po nim', async () => {
    const { sched } = await scheduler({ backoffMs: [10_000] })
    deltaAnswer = answer(429, 300)
    sched.start()
    await vi.advanceTimersByTimeAsync(60_000)
    await sched.stop()
    deltaAnswer = null
    sched.start()
    await vi.advanceTimersByTimeAsync(239_999)
    expect(deltas()).toEqual([0])
    await vi.advanceTimersByTimeAsync(1)
    expect(deltas()).toEqual([0, 300_000])
    await vi.advanceTimersByTimeAsync(100)
    expect(sched.status.state).toBe('idle')
    await sched.stop()
  })

  it('Retry-After absurdalnie długi (doba): przerwa najwyżej RETRY_AFTER_MAX_MS', async () => {
    const { sched } = await scheduler({ backoffMs: [10_000] })
    deltaAnswer = answer(503, 86_400)
    sched.start()
    await vi.advanceTimersByTimeAsync(RETRY_AFTER_MAX_MS - 1)
    expect(deltas()).toEqual([0])
    deltaAnswer = null
    await vi.advanceTimersByTimeAsync(1)
    expect(deltas()).toEqual([0, RETRY_AFTER_MAX_MS])
    await vi.advanceTimersByTimeAsync(100)
    expect(sched.status.state).toBe('idle')
    await sched.stop()
  })

  it('po udanym przebiegu przerwy znikają: takt znowu co 30 s', async () => {
    const { sched } = await scheduler({ backoffMs: [10_000] })
    deltaAnswer = answer(429, 300)
    sched.start()
    await vi.advanceTimersByTimeAsync(0)
    deltaAnswer = null
    await sched.syncNow()
    asked = []
    t0 = Date.now()
    await vi.advanceTimersByTimeAsync(61_000)
    expect(deltas().length).toBe(2)
    await sched.stop()
  })
})

describe('przegląd R1 G5: Retry-After poza 429 / 503, terminy harmonogramu', () => {
  it('pkt 3: klient Graph – 500 / 502 / 504 z Retry-After ponad RETRY_WAIT_MAX_S ponawiane jak dawniej (czekanie najwyżej RETRY_WAIT_MAX_S), nie odpowiedź od razu', async () => {
    for (const status of [500, 502, 504]) {
      const waits: number[] = []
      let calls = 0
      const graph = new GraphClient({
        http: async (req) => (calls++ === 0 ? answer(status, 300)() : drive.http(req)),
        token: async () => drive.token,
        renew: async () => false,
        base: drive.base,
        sleep: async (ms) => void waits.push(ms)
      })
      await expect(graph.me()).resolves.toBeTruthy()
      expect(waits).toEqual([RETRY_WAIT_MAX_S * 1000])
      expect(calls).toBe(2)
    }
  })

  it('pkt 3 kontrola: 503 z Retry-After ponad RETRY_WAIT_MAX_S – odpowiedź od razu, błąd niesie czas', async () => {
    const waits: number[] = []
    let calls = 0
    const graph = new GraphClient({
      http: async (req) => (calls++ === 0 ? answer(503, 300)() : drive.http(req)),
      token: async () => drive.token,
      renew: async () => false,
      base: drive.base,
      sleep: async (ms) => void waits.push(ms)
    })
    const e = await graph.me().catch((x: unknown) => x)
    expect(waits).toEqual([])
    expect(calls).toBe(1)
    expect(e).toMatchObject({ status: 503, retryAfterMs: 300_000 })
  })

  it('pkt 4: kolejne zmiany nie odsuwają przebiegu – idzie 1,5 s po pierwszej (wcześniejszy termin zostaje)', async () => {
    const { sched } = await scheduler()
    sched.start()
    await vi.advanceTimersByTimeAsync(100)
    expect(deltas()).toEqual([0])
    // A change each second (a form saving as the user types).
    for (let i = 0; i < 3; i++) {
      await change(`telefon ${i}`)
      sched.kick()
      await vi.advanceTimersByTimeAsync(1_000)
    }
    await vi.advanceTimersByTimeAsync(1_000)
    expect(deltas()).toEqual([0, 1_600, 3_600])
    expect(drive.read(`${FOLDER}/${REC}`)).toBe(record('telefon 2'))
    await sched.stop()
  })

  it('pkt 4: zmiana tuż przed porażką przebiegu (jej chwila nie minęła) – przebieg na końcu przerwy, nie w przerwie', async () => {
    const { sched } = await scheduler({ backoffMs: [60_000] })
    let release!: () => void
    deltaHold = new Promise<void>((r) => (release = r))
    deltaAnswer = answer(500)
    sched.start()
    await vi.advanceTimersByTimeAsync(500)
    await change('telefon')
    sched.kick()
    await vi.advanceTimersByTimeAsync(500)
    // The run fails at 1 s – the change's moment (2 s) not yet passed.
    release()
    await vi.advanceTimersByTimeAsync(0)
    expect(sched.status.state).toBe('error')
    deltaAnswer = null
    await vi.advanceTimersByTimeAsync(59_999)
    expect(deltas()).toEqual([0])
    await vi.advanceTimersByTimeAsync(1)
    expect(deltas()).toEqual([0, 61_000])
    await vi.advanceTimersByTimeAsync(100)
    expect(drive.read(`${FOLDER}/${REC}`)).toBe(record('telefon'))
    await sched.stop()
  })

  it('pkt 4: udany przebieg („Synchronizuj teraz”) w czasie przerwy – zmiana czekająca na jej koniec idzie po debounceMs, nie po przerwie', async () => {
    const { sched } = await scheduler({ backoffMs: [60_000] })
    deltaAnswer = answer(500)
    sched.start()
    await vi.advanceTimersByTimeAsync(5_000)
    deltaAnswer = null
    let release!: () => void
    deltaHold = new Promise<void>((r) => (release = r))
    const user = sched.syncNow()
    await vi.advanceTimersByTimeAsync(1_000)
    // A change while the user's run pulls: in the pause – planned for its end (60 s).
    await change('telefon')
    sched.kick()
    await vi.advanceTimersByTimeAsync(1_000)
    release()
    await vi.advanceTimersByTimeAsync(0)
    await user
    expect(sched.status.state).toBe('idle')
    // The run went through at 7 s: the pause is gone – the change's run 1,5 s later.
    await vi.advanceTimersByTimeAsync(2_000)
    expect(asked).toEqual([0, 5_000, 8_500])
    await sched.stop()
  })

  it('pkt 4: ponowne zalogowanie (resume) zeruje przerwę – zmiana w trakcie jego przebiegu idzie zaraz po nim, nie po przerwie', async () => {
    const { sched } = await scheduler({ backoffMs: [60_000] })
    deltaAnswer = () => ({ status: 401, headers: { 'content-type': 'application/json' }, json: { error: { code: 'InvalidAuthenticationToken', message: 'expired' } } })
    sched.start()
    await vi.advanceTimersByTimeAsync(100)
    expect(sched.status.state).toBe('auth')
    deltaAnswer = null
    let release!: () => void
    deltaHold = new Promise<void>((r) => (release = r))
    sched.resume()
    await vi.advanceTimersByTimeAsync(1_000)
    await change('telefon')
    sched.kick()
    await vi.advanceTimersByTimeAsync(2_000)
    release()
    await vi.advanceTimersByTimeAsync(100)
    expect(asked).toEqual([0, 100, 3_100])
    expect(sched.status.state).toBe('idle')
    await sched.stop()
  })
})

describe('przegląd R2 G5: łączne czekanie zapytania bez przerywalnego snu, plan po porażce logowania i zniknięciu folderu', () => {
  /** A client over answers of `status` with `Retry-After` `after` (s) – every request; its waits and requests counted. */
  function failing(status: number, after: number | null, o: { maxWaitS?: number } = {}): { graph: GraphClient; waits: number[]; calls: () => number } {
    const waits: number[] = []
    let calls = 0
    const graph = new GraphClient({
      http: async () => {
        calls++
        return answer(status, after ?? undefined)()
      },
      token: async () => drive.token,
      renew: async () => false,
      base: drive.base,
      sleep: async (ms) => void waits.push(ms),
      ...o
    })
    return { graph, waits, calls: () => calls }
  }

  it('pkt 1: klient bez przerywalnego snu (maxWaitS – wybór folderu, logowanie) – 500 / 502 / 504 z Retry-After ponad RETRY_WAIT_MAX_S: odpowiedź od razu, nie 4 × 120 s', async () => {
    for (const status of [500, 502, 504]) {
      const { graph, waits, calls } = failing(status, 300, { maxWaitS: SCREEN_WAIT_MAX_S })
      expect(await graph.me().catch((x: unknown) => x)).toMatchObject({ status })
      expect(waits).toEqual([])
      expect(calls()).toBe(1)
    }
  })

  it('pkt 1: czekania jednego zapytania liczą się razem – Retry-After 10 s: trzy czekania (30 s), czwarte ponad limit kończy zapytanie', async () => {
    const { graph, waits, calls } = failing(500, 10, { maxWaitS: SCREEN_WAIT_MAX_S })
    expect(await graph.me().catch((x: unknown) => x)).toMatchObject({ status: 500 })
    expect(waits).toEqual([10_000, 10_000, 10_000])
    expect(waits.reduce((a, b) => a + b, 0)).toBeLessThanOrEqual(SCREEN_WAIT_MAX_S * 1000)
    expect(calls()).toBe(4)
  })

  it('pkt 1 kontrola: przerwy bez Retry-After (1 + 2 + 4 + 8 s) mieszczą się w limicie – cztery ponowienia jak dotąd', async () => {
    const { graph, waits, calls } = failing(503, null, { maxWaitS: SCREEN_WAIT_MAX_S })
    expect(await graph.me().catch((x: unknown) => x)).toMatchObject({ status: 503 })
    expect(waits).toEqual([1_000, 2_000, 4_000, 8_000])
    expect(calls()).toBe(5)
  })

  it('pkt 1 kontrola: klient synchronizacji (withSleep – Sleeper przerywa) bez limitu sumy – 500 z Retry-After 300 s czeka RETRY_WAIT_MAX_S i ponawia (jak dotąd)', async () => {
    const waits: number[] = []
    let calls = 0
    const graph = new GraphClient({
      http: async (req) => (calls++ === 0 ? answer(500, 300)() : drive.http(req)),
      token: async () => drive.token,
      renew: async () => false,
      base: drive.base,
      maxWaitS: SCREEN_WAIT_MAX_S
    }).withSleep(async (ms) => void waits.push(ms))
    await expect(graph.me()).resolves.toBeTruthy()
    expect(waits).toEqual([RETRY_WAIT_MAX_S * 1000])
  })

  it('pkt 3: folder danych zniknął (RootGoneError) – zmiana zaplanowana w trakcie przebiegu nie pyta w przerwie; pyta takt po niej', async () => {
    const { sched } = await scheduler()
    let release!: () => void
    deltaHold = new Promise<void>((r) => (release = r))
    drive.remove(FOLDER)
    sched.start()
    await vi.advanceTimersByTimeAsync(500)
    // A change while the run pulls: its moment (2 s) not passed when the run fails (1 s).
    await change('telefon')
    sched.kick()
    await vi.advanceTimersByTimeAsync(500)
    release()
    await vi.advanceTimersByTimeAsync(0)
    expect(sched.status.message).toBe(new RootGoneError().message)
    await vi.advanceTimersByTimeAsync(28_999)
    expect(deltas()).toEqual([0])
    await vi.advanceTimersByTimeAsync(1)
    expect(deltas()).toEqual([0, 30_000])
    await sched.stop()
  })

  it('pkt 3: logowanie wygasło (AuthError) – zmiana zaplanowana w trakcie przebiegu nie zostaje w zegarze (został tylko takt)', async () => {
    const { sched } = await scheduler()
    let release!: () => void
    deltaHold = new Promise<void>((r) => (release = r))
    deltaAnswer = () => ({ status: 401, headers: { 'content-type': 'application/json' }, json: { error: { code: 'InvalidAuthenticationToken', message: 'expired' } } })
    sched.start()
    await vi.advanceTimersByTimeAsync(500)
    await change('telefon')
    sched.kick()
    await vi.advanceTimersByTimeAsync(500)
    release()
    await vi.advanceTimersByTimeAsync(0)
    expect(sched.status.state).toBe('auth')
    expect(vi.getTimerCount()).toBe(1)
    await sched.stop()
  })
})
