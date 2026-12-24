// adapted from RegulatedDay tests/mobile/phone.test.ts, phone-background.test.ts, phone-first-copy.test.ts,
// phone-signout-folder.test.ts @ eb54cd3
// The phone's start over the fake OneDrive and the fake IndexedDB (1.22.0): going to the background sends first and stops
// the sync once its run ended (T575); the first copy is done only once a pull went through – one broken off is not opened
// as ready and goes on by itself (T576); the sign-in expired during the first copy – „Zaloguj ponownie” goes on with it;
// signing out sends what it can first and asks again when more is left (T576); the folder kept with its id in the old
// case is the same folder (T573); the storage asked to be kept (T570).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createDefaultSettings } from '@shared/defaults'
import { serializeRecord } from '@shared/records'
import type { ChangeSet } from '@shared/api'
import type * as PhoneModule from '../../src/mobile/phone'
import type * as FsModule from '../../src/mobile/node/fs'
import type { PhoneHost } from '../../src/mobile/host/host'
import type { Platform } from '../../src/mobile/platform'
import type { HttpRequest } from '../../src/mobile/sync/http'
import { REDIRECT_URI } from '../../src/mobile/sync/auth'
import { MIRROR } from '../../src/mobile/sync/engine'
import { FakeDrive } from './fakeGraph'
import { FakeIdb } from './fakeIdb'

const FOLDER = 'FinancialIntel'
const CLIENT = '0a1b2c3d-1111-2222-3333-444455556666'
const REC = 'goals/g1.json'
const FI = serializeRecord('fi', createDefaultSettings('2026-01-01T00:00:00.000Z'))
const record = (note: string, id = 'g1') => `${JSON.stringify({ id, name: note })}\n`

let drive: FakeDrive
let kv: Map<string, string>
let idb: FakeIdb
let phone: typeof PhoneModule
let fs: typeof FsModule
let host: PhoneHost
let front: (f: boolean) => void
let online: (() => void) | null
let reload: ReturnType<typeof vi.fn>
let persist: ReturnType<typeof vi.fn>
/** The notifications planned ahead given to iOS (H-4 of the review of 1.24.0). */
let plan: ReturnType<typeof vi.fn<(list: readonly unknown[]) => Promise<void>>>
/** The notifications iOS showed already removed from its list (review R1 of G5). */
let clearDelivered: ReturnType<typeof vi.fn<() => Promise<void>>>
/** A notification shown at once (the window's notifier – review R2 of G5). */
let show: ReturnType<typeof vi.fn<(n: unknown) => Promise<void>>>
/** Requests to OneDrive matching it (`<method> <url>`) answered 429 with `Retry-After` 300 s, once (review R1 of G5). */
let throttleMatch: RegExp | null
/** Requests to OneDrive matching `holdMatch` (`<method> <url>`) wait for `hold`. */
let hold: Promise<void> | null
let holdMatch: RegExp
/** The requests held so far (`hold`) – counted before they wait. */
let heldRequests: number
/** Downloads refused as no connection (the network gone mid-way of the first copy). */
let downloadsOffline: boolean
/** Requests to OneDrive matching it (`<method> <url>`) refused as no connection. */
let offlineMatch: RegExp | null
/** The phone's values refuse to remove this key (Preferences failing). */
let removeFails: string | null
/** The phone's values refuse to write this key (review R3). */
let setFails: string | null
/** The phone's values refuse to read this key (review R3). */
let getFails: string | null
/** The keychain refuses every read and removal (locked – review R3). */
let secretFails: boolean
/** The iOS keychain (`Platform.secret`); null – none (the browser). */
let secret: Map<string, string> | null
/** The app's starts counted: a restart ends the app before it – its requests to OneDrive find no connection (review R2). */
let generation = 0

/** The requests of an app a restart ended (`launch`) never reach OneDrive: they would write into the phone's database still. */
async function alive(gen: number): Promise<void> {
  if (gen !== generation) throw new (await import('../../src/mobile/sync/http')).NetworkError('aplikacja zamknięta')
}

function platform(): Platform {
  const gen = generation
  return {
    native: false,
    version: '1.22.0',
    kv: {
      get: async (k) => {
        if (k === getFails) throw new Error('Preferences: odczyt odmówiony')
        return kv.get(k) ?? null
      },
      set: async (k, v) => {
        if (k === setFails) throw new Error('Preferences: zapis odmówiony')
        kv.set(k, v)
      },
      remove: async (k) => {
        if (k === removeFails) throw new Error('Preferences: odmowa')
        kv.delete(k)
      }
    },
    ...(secret
      ? {
          secret: {
            get: async (k: string) => {
              if (secretFails) throw new Error('pęk kluczy zablokowany')
              return secret!.get(k) ?? null
            },
            set: async (k: string, v: string) => void secret!.set(k, v),
            remove: async (k: string) => {
              if (secretFails) throw new Error('pęk kluczy zablokowany')
              secret!.delete(k)
            }
          }
        }
      : {}),
    notifications: { show: (n) => show(n), onTap: () => undefined, plan: (list) => plan(list), clearDelivered: () => clearDelivered(), permission: async () => true },
    openUrl: async () => undefined,
    shareFile: async () => true,
    graphHttp: async (req: HttpRequest) => {
      await alive(gen)
      if (hold && holdMatch.test(`${req.method} ${req.url}`)) {
        heldRequests++
        await hold
      }
      if (downloadsOffline && /__download/.test(req.url)) throw new (await import('../../src/mobile/sync/http')).NetworkError()
      if (offlineMatch?.test(`${req.method} ${req.url}`)) throw new (await import('../../src/mobile/sync/http')).NetworkError()
      if (throttleMatch?.test(`${req.method} ${req.url}`)) {
        throttleMatch = null
        return { status: 429, headers: { 'content-type': 'application/json', 'retry-after': '300' }, json: { error: { code: 'activityLimitReached', message: 'Zbyt wiele zapytań' } } }
      }
      return drive.http(req)
    },
    tokenHttp: async (req: HttpRequest) => {
      await alive(gen)
      return drive.http(req)
    },
    graphBase: drive.base,
    authority: drive.base,
    signIn: async (url) => `${REDIRECT_URI}?code=code-1&state=${encodeURIComponent(new URL(url).searchParams.get('state') ?? '')}`,
    onForeground: (cb) => {
      front = cb
    },
    onOpenUrl: () => undefined,
    builtInClientId: CLIENT
  }
}

/** A gate for the requests matching `match`; its opening. */
function holdRequests(match: RegExp): () => void {
  let open!: () => void
  hold = new Promise<void>((r) => (open = r))
  holdMatch = match
  return () => {
    hold = null
    open()
  }
}

const state = () => phone.usePhone.getState()
const settled = () => vi.waitFor(() => expect(state().sync).toMatchObject({ state: 'idle', progress: null }), { timeout: 10_000 })
/** The start's first copy ended – through or broken off (it goes on beside the screens since H-1 of the review of 1.24.0). */
const copied = () => vi.waitFor(() => expect(state().phase === 'first-sync' && state().sync.state === 'syncing').toBe(false), { timeout: 10_000 })
const local = async (rel: string) => {
  try {
    return String(await fs.promises.readFile(`${MIRROR}/${rel}`, 'utf8'))
  } catch {
    return null
  }
}

/**
 * The app (again – the modules anew, the same IndexedDB and keys: a restart). `before` – after the modules are loaded, before
 * the start (a module's spy, fake timers).
 */
async function launch(before?: () => unknown): Promise<void> {
  vi.resetModules()
  phone = await import('../../src/mobile/phone')
  fs = await import('../../src/mobile/node/fs')
  const { PhoneHost } = await import('../../src/mobile/host/host')
  generation++
  const p = platform()
  host = new PhoneHost({ version: '1.22.0', kv: p.kv, notifications: p.notifications, openUrl: p.openUrl })
  await before?.()
  await phone.startPhone(host, p)
}

/** Signed in, the folder chosen, its first copy through. */
async function connect(): Promise<void> {
  await launch()
  expect(state().phase).toBe('signin')
  expect(await phone.signIn(CLIENT)).toBe(true)
  expect(state().phase).toBe('folder')
  expect(await phone.chooseFolder(FOLDER)).toBe(true)
  expect(state().phase).toBe('ready')
  // The sync of the folder asks regularly (its interval – the only one faked) once its engine is ready.
  await vi.waitFor(() => expect(vi.getTimerCount()).toBeGreaterThan(0))
  await settled()
}

/**
 * WebCrypto's digest (the sign-in's PKCE) runs on libuv's thread pool – outside the fake clock and outside the few real turns
 * `inFakeTime` gives: on a loaded machine it came back after the whole fake budget was spent (CI 13.12.2026, Node 22 and 26 –
 * the sign-in throttled by OneDrive „not done in 35 s”; locally under CPU load 17 of 25 runs, T850). The same SHA-256, settled
 * at once: whatever the code under test awaits is on the fake clock.
 */
function digestAtOnce(): void {
  const { createHash } = process.getBuiltinModule('node:crypto')
  vi.spyOn(globalThis.crypto.subtle, 'digest').mockImplementation(async (algorithm: AlgorithmIdentifier, data: BufferSource) => {
    const name = (typeof algorithm === 'string' ? algorithm : algorithm.name).replace('-', '').toLowerCase()
    const bytes = ArrayBuffer.isView(data) ? new Uint8Array(data.buffer, data.byteOffset, data.byteLength) : new Uint8Array(data)
    return new Uint8Array(createHash(name).update(bytes).digest()).buffer
  })
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })
  digestAtOnce()
  vi.spyOn(console, 'warn').mockImplementation(() => undefined)
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
  vi.spyOn(console, 'log').mockImplementation(() => undefined)
  reload = vi.fn()
  persist = vi.fn(async () => true)
  plan = vi.fn(async () => undefined)
  clearDelivered = vi.fn(async () => undefined)
  show = vi.fn(async () => undefined)
  throttleMatch = null
  online = null
  ;(globalThis as { document?: unknown }).document = { addEventListener: () => undefined, visibilityState: 'visible' }
  ;(globalThis as { location?: unknown }).location = { reload }
  ;(globalThis as { indexedDB?: unknown }).indexedDB = idb = new FakeIdb()
  vi.stubGlobal('navigator', { storage: { persist } })
  vi.stubGlobal('addEventListener', (type: string, fn: () => void) => {
    if (type === 'online') online = fn
  })
  kv = new Map()
  hold = null
  holdMatch = /$^/
  heldRequests = 0
  downloadsOffline = false
  offlineMatch = null
  removeFails = null
  setFails = null
  getFails = null
  secretFails = false
  secret = null
  drive = new FakeDrive()
  drive.put(`${FOLDER}/fi.json`, FI)
  drive.put(`${FOLDER}/${REC}`, record('a'))
  for (let i = 2; i <= 6; i++) drive.put(`${FOLDER}/goals/g${i}.json`, record('a', `g${i}`))
})

afterEach(async () => {
  hold = null
  try {
    await host?.close()
  } catch {
    /* no host */
  }
  delete (globalThis as { indexedDB?: unknown }).indexedDB
  vi.unstubAllGlobals()
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('T570: pamięć telefonu', () => {
  it('przy starcie aplikacja prosi o trwałą pamięć (iOS nie czyści jej pod presją miejsca)', async () => {
    await launch()
    expect(persist).toHaveBeenCalledTimes(1)
  })
})

describe('T575: przejście w tło', () => {
  it('najpierw wysyłanie zmiany z telefonu, potem pobieranie; synchronizacja staje po przebiegu', async () => {
    await connect()
    await fs.promises.writeFile(`${MIRROR}/${REC}`, record('telefon'))
    drive.log.length = 0
    front(false)
    await vi.waitFor(() => expect(drive.read(`${FOLDER}/${REC}`)).toBe(record('telefon')))
    await settled()
    const put = drive.log.findIndex((l) => l.startsWith('PUT '))
    const delta = drive.log.findIndex((l) => /\/delta$/.test(l))
    expect(put).toBeGreaterThanOrEqual(0)
    expect(put).toBeLessThan(delta)
    // Stopped: the interval asks no more.
    drive.log.length = 0
    await vi.advanceTimersByTimeAsync(120_000)
    // A run the interval would start goes over IndexedDB's own (real) timers: given the time to reach OneDrive.
    await new Promise((r) => setTimeout(r, 100))
    expect(drive.log.filter((l) => /\/delta$/.test(l))).toEqual([])
  })

  it('szybki powrót do przodu w trakcie przebiegu tła: synchronizacja pyta dalej', async () => {
    await connect()
    const release = holdRequests(/\/delta/)
    front(false)
    front(true)
    release()
    await settled()
    drive.log.length = 0
    await vi.advanceTimersByTimeAsync(31_000)
    await vi.waitFor(() => expect(drive.log.filter((l) => /\/delta$/.test(l)).length).toBeGreaterThan(0))
  })
})

describe('T576: pierwsza kopia przerwana', () => {
  /**
   * Signed in, the folder chosen, a part of the copy in the mirror (fi.json – the fake lists it first), the network gone for the rest.
   * The part written once the folder is chosen (review R2: a copy with no folder chosen and a change in it is never cleared unseen).
   */
  async function brokenOff(): Promise<void> {
    await launch()
    expect(await phone.signIn(CLIENT)).toBe(true)
    downloadsOffline = true
    expect(await phone.chooseFolder(FOLDER)).toBe(false)
    expect(state()).toMatchObject({ phase: 'first-sync', sync: { state: 'offline' } })
    await fs.promises.mkdir(MIRROR, { recursive: true })
    await fs.promises.writeFile(`${MIRROR}/fi.json`, FI)
    // Its IndexedDB write done before the restart (the fake's own timers).
    await new Promise((r) => setTimeout(r, 50))
  }

  it('przerwana po pobraniu fi.json i ponowny start bez sieci: ekran pobierania, nie folder „gotowy” bez reszty plików', async () => {
    await brokenOff()
    // The restart: fi.json is in the mirror, but no pull went through.
    await launch()
    await copied()
    expect(state().phase).toBe('first-sync')
    expect(state().sync.state).toBe('offline')
    expect(await local(REC)).toBeNull()
  })

  it('ponowny start z siecią: kopia dokończona, potem folder otwarty', async () => {
    await brokenOff()
    downloadsOffline = false
    await launch()
    await copied()
    expect(state().phase).toBe('ready')
    expect(await local(REC)).toBe(record('a'))
    expect(await local('goals/g6.json')).toBe(record('a', 'g6'))
  })

  it('wznawia się sama po powrocie sieci (zdarzenie „online”)', async () => {
    await brokenOff()
    downloadsOffline = false
    expect(online).toBeTypeOf('function')
    online!()
    await vi.waitFor(() => expect(state().phase).toBe('ready'))
    expect(await local(REC)).toBe(record('a'))
  })

  it('wznawia się sama po powrocie aplikacji do przodu', async () => {
    await brokenOff()
    downloadsOffline = false
    front(false)
    front(true)
    await vi.waitFor(() => expect(state().phase).toBe('ready'))
    expect(await local(REC)).toBe(record('a'))
  })

  it('logowanie wygasło w trakcie pierwszej kopii: stan „auth” z „Zaloguj ponownie”; po zalogowaniu kopia dochodzi do końca', async () => {
    await launch()
    expect(await phone.signIn(CLIENT)).toBe(true)
    // The folder's listing held; meanwhile Microsoft revokes the sign-in (a new password) – the token is refused, its renewal too.
    const release = holdRequests(/\/delta/)
    const choosing = phone.chooseFolder(FOLDER)
    await vi.waitFor(() => expect(state().phase).toBe('first-sync'))
    drive.token = 'token-2'
    drive.refresh.clear()
    release()
    expect(await choosing).toBe(false)
    expect(state().phase).toBe('first-sync')
    expect(state().sync.state).toBe('auth')
    expect(state().message).toBe(phone.SIGN_IN_AGAIN_TEXT)
    drive.refresh.set('refresh-1', 'token-2')
    expect(await phone.signIn(CLIENT)).toBe(true)
    await vi.waitFor(() => expect(state().phase).toBe('ready'))
    expect(await local(REC)).toBe(record('a'))
  })
})

describe('T576: wylogowanie', () => {
  it('z czekającą zmianą: przebieg wysyła ją najpierw, potem wylogowuje (przeładowanie)', async () => {
    await connect()
    await fs.promises.writeFile(`${MIRROR}/${REC}`, record('telefon'))
    expect(phone.pendingChanges()).toBe(1)
    expect(await phone.signOut({ lose: 1 })).toBeNull()
    expect(drive.read(`${FOLDER}/${REC}`)).toBe(record('telefon'))
    expect(reload).toHaveBeenCalledTimes(1)
    expect(kv.has('fi.phone.folder')).toBe(false)
  })

  it('więcej zmian po przebiegu niż w pytaniu (bez sieci przybyła druga): nic nie wylogowane, liczba wraca do ponownego pytania', async () => {
    await connect()
    drive.offline = true
    await fs.promises.writeFile(`${MIRROR}/${REC}`, record('telefon'))
    const asked = phone.pendingChanges()
    expect(asked).toBe(1)
    await fs.promises.writeFile(`${MIRROR}/goals/g2.json`, record('telefon', 'g2'))
    expect(await phone.signOut({ lose: asked })).toBe(2)
    expect(reload).not.toHaveBeenCalled()
    expect(kv.has('fi.phone.folder')).toBe(true)
    expect(await local(REC)).toBe(record('telefon'))
    // Asked again with the number: signed out.
    expect(await phone.signOut({ lose: 2 })).toBeNull()
    expect(reload).toHaveBeenCalledTimes(1)
  })
})

describe('T573: folder zapisany przed 1.22.0 (id wielkimi literami)', () => {
  it('ten sam folder wybrany ponownie: kopia i czekająca zmiana zostają (nie „inny folder”)', async () => {
    await connect()
    const saved = JSON.parse(kv.get('fi.phone.folder')!) as { path: string; id: string }
    kv.set('fi.phone.folder', JSON.stringify({ ...saved, id: saved.id.toUpperCase() }))
    await launch()
    expect(state().phase).toBe('ready')
    drive.offline = true
    await fs.promises.writeFile(`${MIRROR}/${REC}`, record('telefon'))
    drive.offline = false
    phone.changeFolder()
    expect(await phone.chooseFolder(FOLDER)).toBe(true)
    // Sent by the folder's sync once its state is read (its first run – not before the screen says „ready”).
    await vi.waitFor(() => expect(drive.read(`${FOLDER}/${REC}`)).toBe(record('telefon')))
  })
})

describe('przegląd R1 (1.22.0): start, synchronizacja i wylogowanie telefonu', () => {
  it('pkt 2: wylogowanie, zanim stan synchronizacji się wczytał – zatrzymany harmonogram nie wstaje (nic nie pobiera do wyczyszczonej kopii)', async () => {
    await connect()
    // The sync of the app before the restart asks no more (its interval – the only faked timer).
    vi.clearAllTimers()
    await launch()
    expect(state().phase).toBe('ready')
    expect(await phone.signOut()).toBeNull()
    // A run of the stopped sync would pull the folder into the cleared copy; its interval would ask again.
    await new Promise((r) => setTimeout(r, 100))
    expect(vi.getTimerCount()).toBe(0)
    await expect(fs.promises.readdir(MIRROR)).rejects.toBeTruthy()
  })

  it('pkt 3: przebieg poproszony zaraz po starcie czeka na stan synchronizacji – zmiana z komputera w podfolderze przychodzi', async () => {
    await connect()
    vi.clearAllTimers()
    drive.put(`${FOLDER}/${REC}`, record('komputer'))
    await launch()
    // „Synchronizuj teraz” at once (or going to the background – the same run).
    await phone.syncNow()
    await phone.syncNow()
    await settled()
    expect(await local(REC)).toBe(record('komputer'))
  })

  it('pkt 7: stan synchronizacji się nie wczytał – stan „błąd” z powodem; następny przebieg próbuje ponownie', async () => {
    await connect()
    vi.clearAllTimers()
    await launch(async () => {
      const { SyncEngine } = await import('../../src/mobile/sync/engine')
      const real = SyncEngine.prototype.init
      let fails = 2
      vi.spyOn(SyncEngine.prototype, 'init').mockImplementation(async function (this: InstanceType<typeof SyncEngine>) {
        if (fails-- > 0) throw new Error('IndexedDB: brak odpowiedzi')
        return real.call(this)
      })
    })
    await vi.waitFor(() => expect(state().sync).toMatchObject({ state: 'error', message: 'Stan synchronizacji nie wczytał się: IndexedDB: brak odpowiedzi' }))
    drive.put(`${FOLDER}/${REC}`, record('komputer'))
    await phone.syncNow()
    await settled()
    expect(await local(REC)).toBe(record('komputer'))
    // The retry the failed run planned (a real timer) goes with the sync's stop.
    front(false)
    await vi.waitFor(() => expect(vi.getTimerCount()).toBe(0))
  })

  it('pkt 6: bez działającej synchronizacji (pierwsza kopia tego folderu przerwana) zmiany są liczone, a wylogowanie najpierw je wysyła', async () => {
    await connect()
    drive.offline = true
    await fs.promises.writeFile(`${MIRROR}/${REC}`, record('telefon'))
    drive.offline = false
    // The same folder chosen again: its pull finds no connection – no sync runs over the copy.
    offlineMatch = /\/delta/
    phone.changeFolder()
    expect(await phone.chooseFolder(FOLDER)).toBe(false)
    expect(state()).toMatchObject({ phase: 'first-sync', sync: { state: 'offline' } })
    expect(phone.pendingChanges()).toBe(1)
    offlineMatch = null
    expect(await phone.signOut({ lose: 1 })).toBeNull()
    expect(drive.read(`${FOLDER}/${REC}`)).toBe(record('telefon'))
    expect(reload).toHaveBeenCalledTimes(1)
  })

  it('pkt 12: plik obecności telefonu nie jest „zmianą, która przepadnie”', async () => {
    await connect()
    drive.offline = true
    await fs.promises.mkdir(`${MIRROR}/.presence`, { recursive: true })
    await fs.promises.writeFile(`${MIRROR}/.presence/IPHONE.json`, '{"machine":"IPHONE"}')
    expect(phone.pendingChanges()).toBe(0)
    await fs.promises.writeFile(`${MIRROR}/${REC}`, record('telefon'))
    expect(phone.pendingChanges()).toBe(1)
  })

  it('pkt 5: wartości telefonu odmawiają usunięcia logowania – nic nie wylogowane: kopia, zmiana i synchronizacja zostają', async () => {
    await connect()
    drive.offline = true
    await fs.promises.writeFile(`${MIRROR}/${REC}`, record('telefon'))
    removeFails = 'fi.phone.auth'
    await expect(phone.signOut({ lose: 1 })).rejects.toThrow('Preferences: odmowa')
    expect(reload).not.toHaveBeenCalled()
    expect(kv.has('fi.phone.folder')).toBe(true)
    expect(kv.has('fi.phone.auth')).toBe(true)
    expect(await local(REC)).toBe(record('telefon'))
    expect(state().phase).toBe('ready')
    removeFails = null
    drive.offline = false
    await phone.syncNow()
    await settled()
    expect(drive.read(`${FOLDER}/${REC}`)).toBe(record('telefon'))
  })

  it('pkt 5: pamięć telefonu nie czyści kopii przy wylogowaniu – pełny restart, a stara kopia znika przed pierwszą kopią następnego folderu', async () => {
    await connect()
    drive.offline = true
    await fs.promises.writeFile(`${MIRROR}/goals/g9.json`, record('tylko tu', 'g9'))
    const { IdbVfsPersistence } = await import('../../src/mobile/vfs/idb')
    const clear = vi.spyOn(IdbVfsPersistence.prototype, 'clear').mockRejectedValue(new Error('UnknownError'))
    expect(await phone.signOut({ lose: 1 })).toBeNull()
    expect(reload).toHaveBeenCalledTimes(1)
    expect(kv.has('fi.phone.folder')).toBe(false)
    expect(kv.has('fi.phone.auth')).toBe(false)
    clear.mockRestore()
    drive.offline = false
    vi.clearAllTimers()
    await launch()
    expect(state().phase).toBe('signin')
    expect(await phone.signIn(CLIENT)).toBe(true)
    expect(state().phase).toBe('folder')
    expect(await phone.chooseFolder(FOLDER)).toBe(true)
    expect(await local('goals/g9.json')).toBeNull()
    await phone.syncNow()
    await settled()
    expect(drive.read(`${FOLDER}/goals/g9.json`)).toBeNull()
  })

  it('pkt 9: baza telefonu nie odpowiada przy starcie – start nie wisi: kopia w pamięci, powiedziane na ekranie', async () => {
    idb.hangOpenFrom = 0
    let faked = false
    let done = false
    const started = launch(() => {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] })
      faked = true
    }).then(() => (done = true))
    for (let i = 0; i < 2000 && !done; i++) {
      await new Promise((r) => setImmediate(r))
      if (faked) await vi.advanceTimersByTimeAsync(100)
    }
    expect(done).toBe(true)
    await started
    expect(state().phase).toBe('signin')
    expect(state().memoryOnly).toBe(true)
  })

  it('pkt 9 kontrola: baza odpowiada – bez komunikatu o pamięci', async () => {
    await launch()
    expect(state().memoryOnly).toBe(false)
  })
})

/**
 * Fake time – `setTimeout` too (the waits OneDrive asks for, IndexedDB's fake) – moved on in steps up to `max` ms while `p` is not
 * settled: whether it settled in that time, and its value.
 */
/** The real `setImmediate` – taken before any test fakes the clock. */
const realImmediate = globalThis.setImmediate

async function inFakeTime<T>(p: Promise<T>, max: number, step = 500): Promise<{ done: boolean; value?: T; error?: unknown }> {
  const out: { done: boolean; value?: T; error?: unknown } = { done: false }
  p.then(
    (value) => Object.assign(out, { done: true, value }),
    (error: unknown) => Object.assign(out, { done: true, error })
  )
  for (let t = 0; t < max && !out.done; t += step) {
    await vi.advanceTimersByTimeAsync(step)
    // A real turn of the event loop too (CI under load, Node 26): work done outside the fake clock (the database's steps) catches up
    // before the clock moves on – never a budget spent while the step under test waited for it.
    await new Promise<void>((r) => realImmediate(() => r()))
  }
  // Off-clock work still in flight when the budget ran out (CI under load, Node 26): a few real turns, never more fake time (T837).
  for (let i = 0; i < 20 && !out.done; i++) await new Promise<void>((r) => realImmediate(() => r()))
  return out
}

const OTHER = 'Inny'
/** A second data folder on OneDrive. */
const otherFolder = () => {
  drive.put(`${OTHER}/fi.json`, FI)
  drive.put(`${OTHER}/goals/g8.json`, record('inny', 'g8'))
}
/** A change of the folder open now that never went up (no connection), kept in the phone's database. */
async function unsentChange(): Promise<void> {
  drive.offline = true
  await fs.promises.writeFile(`${MIRROR}/${REC}`, record('telefon'))
  expect(phone.pendingChanges()).toBe(1)
  // Its IndexedDB write done (the fake's own timers).
  await new Promise((r) => setTimeout(r, 50))
  drive.offline = false
}
/** The app started again with the phone's database not opening: the copy in memory only. */
async function launchMemoryOnly(): Promise<void> {
  vi.clearAllTimers()
  idb.failOpen = true
  await launch()
  idb.failOpen = false
  expect(state().memoryOnly).toBe(true)
  // The folder copied anew into memory.
  await copied()
}

describe('przegląd R2 (1.22.0): kopia w pamięci, porzucona kopia, wylogowanie', () => {

  it('pkt 1 (R3 pkt 3): kopia tylko w pamięci, zmiana folderu – po starcie z działającą bazą stara kopia nie jest brana za nowy folder ani kasowana po cichu (niewysłana zmiana – odmowa z liczbą)', async () => {
    otherFolder()
    await connect()
    await unsentChange()
    await launchMemoryOnly()
    // The folder chosen before copied anew into memory.
    expect(state().phase).toBe('ready')
    phone.changeFolder()
    expect(await phone.chooseFolder(OTHER)).toBe(true)
    expect(await local('goals/g8.json')).toBe(record('inny', 'g8'))
    // Nothing given up while the copy is in memory only (review R3): the database's copy and its change were never counted.
    expect(kv.has('fi.phone.dropCopy')).toBe(false)
    vi.clearAllTimers()
    await launch()
    // The database's copy is the first folder's: no folder taken as chosen – choosing one asks about that copy.
    expect(state()).toMatchObject({ memoryOnly: false, phase: 'folder', folder: null })
    expect(await local(REC)).toBe(record('telefon'))
    expect(await phone.chooseFolder(OTHER)).toBe(false)
    expect(state().message).toBe(phone.leftOverText(1))
    // The first folder's copy never read as the other's: its change never sent there, never cleared unseen.
    expect(await local(REC)).toBe(record('telefon'))
    expect(drive.files(OTHER)).toEqual(['fi.json', 'goals/g8.json'])
  })

  it('pkt 1 kontrola (R3 pkt 3): kopia tylko w pamięci, zmiana folderu, kopia w bazie bez niewysłanych zmian – po starcie wybór folderu zastępuje ją bez pytania', async () => {
    otherFolder()
    await connect()
    await launchMemoryOnly()
    phone.changeFolder()
    expect(await phone.chooseFolder(OTHER)).toBe(true)
    vi.clearAllTimers()
    await launch()
    expect(state()).toMatchObject({ memoryOnly: false, phase: 'folder', folder: null })
    expect(await phone.chooseFolder(OTHER)).toBe(true)
    await settled()
    expect(await local(REC)).toBeNull()
    expect(await local('goals/g8.json')).toBe(record('inny', 'g8'))
    expect(drive.files(OTHER)).toEqual(['fi.json', 'goals/g8.json'])
    // The database holds the other folder's copy now: the next start opens it.
    vi.clearAllTimers()
    await launch()
    expect(state()).toMatchObject({ phase: 'ready', folder: { path: OTHER } })
    expect(await local('goals/g8.json')).toBe(record('inny', 'g8'))
  })

  it('pkt 1 kontrola: kopia tylko w pamięci, ten sam folder – po starcie z bazą kopia w bazie zostaje, czekająca zmiana idzie', async () => {
    await connect()
    await unsentChange()
    await launchMemoryOnly()
    expect(state().phase).toBe('ready')
    vi.clearAllTimers()
    await launch()
    expect(state().phase).toBe('ready')
    expect(await local(REC)).toBe(record('telefon'))
    await phone.syncNow()
    await settled()
    expect(drive.read(`${FOLDER}/${REC}`)).toBe(record('telefon'))
  })

  it('pkt 1 (R3 pkt 3): wylogowanie przy kopii tylko w pamięci – zmiana w bazie (niepoliczona w pytaniu) nie znika przy następnym starcie: po zalogowaniu ten sam folder, zmiana idzie', async () => {
    await connect()
    await unsentChange()
    await launchMemoryOnly()
    // The question counts the copy in memory only: none of its changes – the database's one is not counted.
    expect(phone.pendingChanges()).toBe(0)
    expect(await phone.signOut({ lose: 0 })).toBeNull()
    expect(reload).toHaveBeenCalledTimes(1)
    expect(kv.has('fi.phone.dropCopy')).toBe(false)
    vi.clearAllTimers()
    await launch()
    expect(state()).toMatchObject({ phase: 'signin', memoryOnly: false })
    expect(await local(REC)).toBe(record('telefon'))
    expect(await phone.signIn(CLIENT)).toBe(true)
    expect(state()).toMatchObject({ phase: 'ready', folder: { path: FOLDER } })
    await phone.syncNow()
    await settled()
    expect(drive.read(`${FOLDER}/${REC}`)).toBe(record('telefon'))
  })

  it('pkt 3: kopia bez wybranego folderu z niewysłaną zmianą (nie porzucona wylogowaniem) – nie znika po cichu: wybór folderu odmówiony z liczbą', async () => {
    await connect()
    await unsentChange()
    // The folder's key lost (not a sign-out of this app – nothing gave the copy up).
    kv.delete('fi.phone.folder')
    vi.clearAllTimers()
    await launch()
    expect(state().phase).toBe('folder')
    expect(await phone.chooseFolder(FOLDER)).toBe(false)
    expect(state().message).toBe('Na telefonie została kopia folderu z 1 niewysłaną zmianą, a żaden folder nie jest wybrany. Wyloguj się, aby ją usunąć (1 zmiana przepadnie) – potem wybierz folder.')
    expect(await local(REC)).toBe(record('telefon'))
    expect(kv.has('fi.phone.folder')).toBe(false)
    // Signing out asks with the number, then the copy goes.
    expect(await phone.signOut({ lose: 0 })).toBe(1)
    expect(await phone.signOut({ lose: 1 })).toBeNull()
    vi.clearAllTimers()
    await launch()
    expect(await phone.signIn(CLIENT)).toBe(true)
    expect(await phone.chooseFolder(FOLDER)).toBe(true)
    expect(await local(REC)).toBe(record('a'))
  })

  it('pkt 3 kontrola: kopia bez wybranego folderu bez niewysłanych zmian – zastąpiona pierwszą kopią bez pytania', async () => {
    otherFolder()
    await connect()
    kv.delete('fi.phone.folder')
    vi.clearAllTimers()
    await launch()
    expect(await phone.chooseFolder(OTHER)).toBe(true)
    expect(await local(REC)).toBeNull()
    expect(await local('goals/g8.json')).toBe(record('inny', 'g8'))
  })

  it('pkt 4: usunięcie logowania zgłosiło błąd, ale logowania już nie ma – wylogowanie dokończone', async () => {
    secret = new Map()
    await connect()
    expect(secret.has('fi.phone.auth')).toBe(true)
    // The keychain's token removed, whose it was not (the phone's values refuse) – the sign-in is gone all the same.
    removeFails = 'fi.phone.account'
    expect(await phone.signOut()).toBeNull()
    expect(reload).toHaveBeenCalledTimes(1)
    expect(secret.has('fi.phone.auth')).toBe(false)
    expect(kv.has('fi.phone.folder')).toBe(false)
    await expect(fs.promises.readdir(MIRROR)).rejects.toBeTruthy()
  })

  it('pkt 5: wylogowanie, OneDrive ogranicza (Retry-After 120 s): przebieg przed wylogowaniem trwa najwyżej termin, potem liczba zmian wraca; czekanie synchronizacji działa dalej', async () => {
    await connect()
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] })
    expect((await inFakeTime(fs.promises.writeFile(`${MIRROR}/${REC}`, record('telefon')), 2_000)).done).toBe(true)
    drive.throttleNext(1000, 120)
    const out = await inFakeTime(phone.signOut({ lose: 0 }), phone.SIGN_OUT_WAIT_MS + 5_000)
    expect(out).toMatchObject({ done: true, value: 1 })
    expect(reload).not.toHaveBeenCalled()
    // OneDrive answers again: the runs under way end, the change goes.
    drive.throttleNext(0)
    expect((await inFakeTime(phone.syncNow(), 10_000)).done).toBe(true)
    expect(drive.read(`${FOLDER}/${REC}`)).toBe(record('telefon'))
    // The sync's own waits for OneDrive are allowed again: a short Retry-After is waited for, the next change goes.
    expect((await inFakeTime(fs.promises.writeFile(`${MIRROR}/${REC}`, record('telefon 2')), 2_000)).done).toBe(true)
    drive.throttleNext(1, 1)
    expect((await inFakeTime(phone.syncNow(), 10_000)).done).toBe(true)
    expect(drive.read(`${FOLDER}/${REC}`)).toBe(record('telefon 2'))
  })

  it('pkt 5: wylogowanie bez działającej synchronizacji (pierwsza kopia przerwana), OneDrive ogranicza: najwyżej termin, potem liczba zmian', async () => {
    await connect()
    drive.offline = true
    await fs.promises.writeFile(`${MIRROR}/${REC}`, record('telefon'))
    drive.offline = false
    offlineMatch = /\/delta/
    phone.changeFolder()
    expect(await phone.chooseFolder(FOLDER)).toBe(false)
    offlineMatch = null
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] })
    drive.throttleNext(1000, 120)
    const out = await inFakeTime(phone.signOut({ lose: 0 }), phone.SIGN_OUT_WAIT_MS + 5_000)
    expect(out).toMatchObject({ done: true, value: 1 })
    expect(reload).not.toHaveBeenCalled()
  })
})

describe('przegląd R3 (1.22.0): czyja jest kopia w bazie, wylogowanie przy nieczytelnym pęku kluczy, start', () => {
  it('pkt 3: zmiana folderu, czyszczenie starej kopii zawiodło – znak „kopia folderu …” niezmieniony: po starcie ten sam folder z kopią i zmianą (nie „kopia innego folderu”)', async () => {
    otherFolder()
    await connect()
    await unsentChange()
    const { IdbVfsPersistence } = await import('../../src/mobile/vfs/idb')
    const clear = vi.spyOn(IdbVfsPersistence.prototype, 'clear').mockRejectedValue(new Error('UnknownError'))
    phone.changeFolder()
    expect(await phone.chooseFolder(OTHER)).toBe(false)
    clear.mockRestore()
    vi.clearAllTimers()
    await launch()
    expect(state()).toMatchObject({ phase: 'ready', folder: { path: FOLDER } })
    expect(await local(REC)).toBe(record('telefon'))
    await phone.syncNow()
    await settled()
    expect(drive.read(`${FOLDER}/${REC}`)).toBe(record('telefon'))
    expect(drive.files(OTHER)).toEqual(['fi.json', 'goals/g8.json'])
  })

  it('pkt 3: kopia z wersji bez znaku „czyja kopia” – brana za kopię wybranego folderu (jak dotąd), znak zapisany', async () => {
    await connect()
    const folderId = (JSON.parse(kv.get('fi.phone.folder')!) as { id: string }).id
    expect(kv.get('fi.phone.copyOf')).toBe(folderId)
    kv.delete('fi.phone.copyOf')
    vi.clearAllTimers()
    await launch()
    expect(state()).toMatchObject({ phase: 'ready', folder: { path: FOLDER } })
    expect(kv.get('fi.phone.copyOf')).toBe(folderId)
  })

  it('pkt 5: usunięcie logowania odmówione, a pęk kluczy nieczytelny – logowanie mogło zostać: nic nie wylogowane', async () => {
    secret = new Map()
    await connect()
    // The keychain locked (its token neither removed nor read), the phone's values refuse the mark of a sign-out.
    secretFails = true
    setFails = 'fi.phone.signedOut'
    await expect(phone.signOut()).rejects.toThrow('Preferences: zapis odmówiony')
    expect(reload).not.toHaveBeenCalled()
    expect(secret.has('fi.phone.auth')).toBe(true)
    expect(kv.has('fi.phone.folder')).toBe(true)
    expect(kv.has('fi.phone.dropCopy')).toBe(false)
    expect(state().phase).toBe('ready')
  })

  it('pkt 5 kontrola: pęk kluczy usunął logowanie, wartości telefonu odmawiają reszty – wylogowanie dokończone', async () => {
    secret = new Map()
    await connect()
    setFails = 'fi.phone.signedOut'
    removeFails = 'fi.phone.auth'
    expect(await phone.signOut()).toBeNull()
    expect(reload).toHaveBeenCalledTimes(1)
    expect(secret.has('fi.phone.auth')).toBe(false)
  })

  it('pkt 8: wartości telefonu nie dają odczytać znaku porzuconej kopii – start nie pada: kopia w pamięci, powiedziane na ekranie', async () => {
    await connect()
    getFails = 'fi.phone.dropCopy'
    vi.clearAllTimers()
    await launch()
    await copied()
    expect(state()).toMatchObject({ memoryOnly: true, phase: 'ready' })
    expect(await local(REC)).toBe(record('a'))
  })
})

describe('przegląd całości telefonu (1.24.0): synchronizacja, folder, start', () => {
  it('pkt 1: przebieg nieudany (brak sieci, wygasłe logowanie) – zapisy w tle czekają na następny udany przebieg, nie wracają z samym „trwa” ani po zalogowaniu', async () => {
    await connect()
    await vi.waitFor(() => expect(state().pulledAt).not.toBeNull())
    expect(state().pulledAt!).toBeGreaterThanOrEqual(state().frontAt)
    drive.offline = true
    await phone.syncNow()
    await vi.waitFor(() => expect(state().sync.state).toBe('offline'))
    expect(state().pulledAt).toBeNull()
    drive.offline = false
    // The next run under way: still no copy of now (a computer may have written meanwhile).
    let release = holdRequests(/\/delta/)
    let run = phone.syncNow()
    await vi.waitFor(() => expect(heldRequests).toBe(1))
    expect(state().sync.state).toBe('syncing')
    expect(state().pulledAt).toBeNull()
    release()
    await run
    await settled()
    expect(state().pulledAt!).toBeGreaterThanOrEqual(state().frontAt)
    // The sign-in expired: the same – also once signed in again (`resume`) until a run went through.
    drive.token = 'token-2'
    drive.refresh.clear()
    await phone.syncNow()
    await vi.waitFor(() => expect(state().sync.state).toBe('auth'))
    expect(state().pulledAt).toBeNull()
    drive.refresh.set('refresh-1', 'token-2')
    release = holdRequests(/\/delta/)
    expect(await phone.signIn(CLIENT)).toBe(true)
    await vi.waitFor(() => expect(heldRequests).toBe(2))
    expect(state().sync.state).toBe('syncing')
    expect(state().pulledAt).toBeNull()
    release()
    run = phone.syncNow()
    await run
    await settled()
    await vi.waitFor(() => expect(state().pulledAt).not.toBeNull())
  })

  it('pkt 1: inny folder – czas pobrania synchronizacji poprzedniego folderu nie liczy się dla nowej kopii (zapisy w tle czekają na jej przebieg)', async () => {
    otherFolder()
    await connect()
    await vi.waitFor(() => expect(state().pulledAt).not.toBeNull())
    const release = holdRequests(/\/delta/)
    phone.changeFolder()
    const choosing = phone.chooseFolder(OTHER)
    await vi.waitFor(() => expect(heldRequests).toBe(1))
    expect(state().phase).toBe('first-sync')
    expect(state().pulledAt).toBeNull()
    release()
    expect(await choosing).toBe(true)
    await vi.waitFor(() => expect(state().pulledAt).not.toBeNull())
  })

  it('pkt 5: inny folder, a zmiana z telefonu nie dociera na OneDrive – najpierw wysyłanie; co zostało – odmowa z liczbą, folder i kopia bez zmian; potem zmiana idzie i folder się zmienia', async () => {
    otherFolder()
    await connect()
    offlineMatch = /^PUT /
    await fs.promises.writeFile(`${MIRROR}/${REC}`, record('telefon'))
    phone.changeFolder()
    expect(await phone.chooseFolder(OTHER)).toBe(false)
    expect(state().message).toBe('1 zmiana nie dotarła na OneDrive – folder się nie zmienił. Połącz się z siecią i spróbuj ponownie albo wyloguj się, aby ją porzucić.')
    expect(state().folder?.path).toBe(FOLDER)
    expect((JSON.parse(kv.get('fi.phone.folder')!) as { path: string }).path).toBe(FOLDER)
    expect(await local(REC)).toBe(record('telefon'))
    expect(drive.files(OTHER)).toEqual(['fi.json', 'goals/g8.json'])
    offlineMatch = null
    expect(await phone.chooseFolder(OTHER)).toBe(true)
    // Sent to the folder it was made in, before its copy went.
    expect(drive.read(`${FOLDER}/${REC}`)).toBe(record('telefon'))
    expect(await local(REC)).toBeNull()
    expect(await local('goals/g8.json')).toBe(record('inny', 'g8'))
  })

  it('pkt 5: tekst odmowy z liczbą', () => {
    expect(phone.unsentText(2)).toBe('2 zmiany nie dotarły na OneDrive – folder się nie zmienił. Połącz się z siecią i spróbuj ponownie albo wyloguj się, aby je porzucić.')
    expect(phone.unsentText(5)).toBe('5 zmian nie dotarło na OneDrive – folder się nie zmienił. Połącz się z siecią i spróbuj ponownie albo wyloguj się, aby je porzucić.')
  })

  it('R3 G2-4 pkt 4: inny folder, a zmiana ustawień czeka na fi.json komputera (zniknął z OneDrive) – odmowa mówi dlaczego, nie „połącz się z siecią”; po nowym fi.json folder się zmienia', async () => {
    otherFolder()
    await connect()
    // The ship renamed here; a computer replaces fi.json – the phone sees the old one gone, the new one not there yet.
    const fi = createDefaultSettings('2026-01-01T00:00:00.000Z')
    await fs.promises.writeFile(`${MIRROR}/fi.json`, serializeRecord('fi', { ...fi, settings: { ...fi.settings, shipName: 'Orzeł' } }))
    drive.remove(`${FOLDER}/fi.json`)
    await phone.syncNow()
    expect(phone.pendingChanges()).toBe(1)
    phone.changeFolder()
    expect(await phone.chooseFolder(OTHER)).toBe(false)
    expect(state().message).toBe(
      '1 zmiana nie dotarła na OneDrive – folder się nie zmienił. Na OneDrive brakuje pliku ustawień fi.json: zmiana czeka na telefonie, aż komputer zapisze go ponownie (otwórz tam Financial Intel z tym folderem danych) – albo wyloguj się, aby ją porzucić.'
    )
    expect(state().folder?.path).toBe(FOLDER)
    expect(drive.read(`${FOLDER}/fi.json`)).toBeNull()
    expect(phone.unsentText(3, null, true)).toBe(
      '3 zmiany nie dotarły na OneDrive – folder się nie zmienił. Na OneDrive brakuje pliku ustawień fi.json: zmiany czekają na telefonie, aż komputer zapisze go ponownie (otwórz tam Financial Intel z tym folderem danych) – albo wyloguj się, aby je porzucić.'
    )
    // The computer's new fi.json: the phone's change a copy beside it (sent first), then the folder changes.
    drive.put(`${FOLDER}/fi.json`, serializeRecord('fi', { ...fi, settings: { ...fi.settings, shipName: 'Komputer' } }))
    expect(await phone.chooseFolder(OTHER)).toBe(true)
    expect(drive.files(FOLDER).filter((f) => f.startsWith('fi-telefon-'))).toHaveLength(1)
    expect(await local('goals/g8.json')).toBe(record('inny', 'g8'))
  })

  it('pkt 6: baza telefonu otwiera się, ale kopia się nie wczytuje – start nie pada: kopia w pamięci (powiedziane), baza nietknięta; następny start z bazą – zmiana jest i idzie', async () => {
    await connect()
    await unsentChange()
    vi.clearAllTimers()
    await launch(async () => {
      const { IdbVfsPersistence } = await import('../../src/mobile/vfs/idb')
      vi.spyOn(IdbVfsPersistence.prototype, 'load').mockRejectedValueOnce(new Error('UnknownError'))
    })
    await copied()
    expect(state()).toMatchObject({ memoryOnly: true, phase: 'ready', folder: { path: FOLDER } })
    // The folder copied anew into memory: OneDrive's version.
    expect(await local(REC)).toBe(record('a'))
    expect(kv.has('fi.phone.dropCopy')).toBe(false)
    vi.clearAllTimers()
    await launch()
    expect(state()).toMatchObject({ memoryOnly: false, phase: 'ready' })
    expect(await local(REC)).toBe(record('telefon'))
    await phone.syncNow()
    await settled()
    expect(drive.read(`${FOLDER}/${REC}`)).toBe(record('telefon'))
  })

  it('pkt 7: ten sam folder wybrany ponownie przy otwartym oknie – zmiana z komputera z pierwszej kopii dochodzi do okna (nie stare dane)', async () => {
    await connect()
    const changes: ChangeSet[] = []
    host.api.onChange((c) => changes.push(c))
    const res = await host.api.loadCurrent()
    await host.api.folderShown((res && res.ok ? res.snapshot : null)!.generation!)
    const fi = JSON.parse(FI) as { settings: { shipName: string } }
    drive.put(`${FOLDER}/fi.json`, `${JSON.stringify({ ...fi, settings: { ...fi.settings, shipName: 'Orzeł' }, updatedAt: new Date().toISOString(), updatedBy: 'DOM-PC' }, null, 2)}\n`)
    phone.changeFolder()
    expect(await phone.chooseFolder(FOLDER)).toBe(true)
    expect(changes.some((c) => c.fi?.settings.shipName === 'Orzeł')).toBe(true)
  })

  it('pkt 8: zastąpiony harmonogram nie pisze już stanu – ekran pierwszej kopii nie dostaje stanu starego przebiegu', async () => {
    await connect()
    const release = holdRequests(/\/delta/)
    const running = phone.syncNow()
    await vi.waitFor(() => expect(state().sync.state).toBe('syncing'))
    phone.changeFolder()
    const seen: string[] = []
    const unsubscribe = phone.usePhone.subscribe((s) => seen.push(`${s.phase} ${s.sync.state}`))
    const choosing = phone.chooseFolder(FOLDER)
    await vi.waitFor(() => expect(state().phase).toBe('first-sync'))
    release()
    expect(await choosing).toBe(true)
    await running
    unsubscribe()
    expect(seen).toContain('ready idle')
    expect(seen.filter((s) => s.startsWith('first-sync ') && s !== 'first-sync syncing')).toEqual([])
  })

  it('pkt 8: ponowienie w trakcie pierwszej kopii z wyboru folderu – jedna pierwsza kopia, nie dwie naraz', async () => {
    await launch()
    expect(await phone.signIn(CLIENT)).toBe(true)
    const release = holdRequests(/\/delta/)
    const choosing = phone.chooseFolder(FOLDER)
    await vi.waitFor(() => expect(heldRequests).toBe(1))
    const again = phone.retryFirstSync()
    await new Promise((r) => setTimeout(r, 50))
    expect(heldRequests).toBe(1)
    release()
    expect(await choosing).toBe(true)
    expect(await again).toBe(true)
    expect(state().phase).toBe('ready')
  })

  it('pkt 8 kontrola: inny folder w trakcie pierwszej kopii – kopia poprzedniego kończy się, jej synchronizacja nie startuje nad czyszczoną kopią', async () => {
    otherFolder()
    await launch()
    expect(await phone.signIn(CLIENT)).toBe(true)
    const rootId = drive.find(FOLDER)!.id
    const release = holdRequests(/__download/)
    const first = phone.chooseFolder(FOLDER)
    await vi.waitFor(() => expect(heldRequests).toBeGreaterThan(0))
    phone.changeFolder()
    const choosing = phone.chooseFolder(OTHER)
    await new Promise((r) => setTimeout(r, 20))
    release()
    expect(await first).toBe(true)
    expect(await choosing).toBe(true)
    // Only the first copy asked the former folder's delta – no sync of it ran after.
    expect(drive.log.filter((l) => l.includes(`/items/${rootId}/delta`))).toHaveLength(1)
    expect(state()).toMatchObject({ phase: 'ready', folder: { path: OTHER } })
    expect(await local(REC)).toBeNull()
    expect(await local('goals/g8.json')).toBe(record('inny', 'g8'))
  })

  it('uwagi: wylogowanie w trakcie pierwszej kopii, gdy OneDrive ogranicza (Retry-After 120 s) – nie czeka minut', async () => {
    await launch()
    expect(await phone.signIn(CLIENT)).toBe(true)
    const release = holdRequests(/\/delta/)
    const choosing = phone.chooseFolder(FOLDER)
    await vi.waitFor(() => expect(heldRequests).toBe(1))
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] })
    drive.throttleNext(1000, 120)
    release()
    const out = await inFakeTime(phone.signOut({ lose: 0 }), phone.SIGN_OUT_WAIT_MS + 5_000)
    expect(out).toMatchObject({ done: true, value: null })
    expect(reload).toHaveBeenCalledTimes(1)
    expect((await inFakeTime(choosing, 5_000)).value).toBe(false)
  })

  it('pkt 9: „Synchronizuj teraz” – sukces tylko, gdy przebieg się udał; inaczej powód', async () => {
    await connect()
    expect(phone.syncNowText(state().sync)).toEqual({ text: 'Synchronizacja zakończona.', kind: 'success' })
    drive.offline = true
    await phone.syncNow()
    // (A run a change of the phone's presence asked for may follow at once – „trwa”: its end is waited for.)
    await vi.waitFor(() => expect(state().sync.state).toBe('offline'))
    expect(phone.syncNowText(state().sync)).toEqual({ text: 'Brak połączenia – zmiany czekają na telefonie i pójdą, gdy wróci sieć.', kind: 'error' })
    drive.offline = false
    drive.token = 'token-2'
    drive.refresh.clear()
    await phone.syncNow()
    await vi.waitFor(() => expect(state().sync.state).toBe('auth'))
    expect(phone.syncNowText(state().sync).kind).toBe('error')
    expect(phone.syncNowText({ ...state().sync, state: 'error', message: null })).toEqual({ text: 'Synchronizacja nie udała się.', kind: 'error' })
    expect(phone.syncNowText({ ...state().sync, state: 'syncing', message: null })).toEqual({ text: 'Synchronizacja trwa…', kind: 'info' })
  })
})

describe('G5-1 (przegląd 1.24.0): start z przerwaną kopią, kopia zniknęła, wylogowanie i powiadomienia, „Inny folder” → „Wróć”', () => {
  /** A first copy broken off after fi.json (no pull went through) – as `T576` above. */
  async function brokenOff(): Promise<void> {
    await launch()
    expect(await phone.signIn(CLIENT)).toBe(true)
    downloadsOffline = true
    expect(await phone.chooseFolder(FOLDER)).toBe(false)
    await fs.promises.mkdir(MIRROR, { recursive: true })
    await fs.promises.writeFile(`${MIRROR}/fi.json`, FI)
    await new Promise((r) => setTimeout(r, 50))
  }
  /** Whether `p` settled within `ms` (real time). */
  const within = (p: Promise<unknown>, ms: number) => Promise.race([p.then(() => true), new Promise<boolean>((r) => setTimeout(() => r(false), ms))])

  it('H-1: ponowny start z przerwaną pierwszą kopią wraca od razu – faza pierwszej kopii z postępem na ekranie, kopia dochodzi w tle', async () => {
    await brokenOff()
    downloadsOffline = false
    vi.clearAllTimers()
    // OneDrive slow (a big folder, Retry-After): the downloads of the resumed copy wait.
    const release = holdRequests(/__download/)
    const starting = launch()
    await vi.waitFor(() => expect(heldRequests).toBeGreaterThan(0))
    // The start ended – the screens (mounted beside it) show the copy's progress, not a blank page.
    expect(await within(starting, 200)).toBe(true)
    expect(state().phase).toBe('first-sync')
    expect(state().sync).toMatchObject({ state: 'syncing', progress: { total: expect.any(Number) } })
    expect(state().sync.progress!.total).toBeGreaterThan(0)
    release()
    await vi.waitFor(() => expect(state().phase).toBe('ready'))
    expect(await local('goals/g6.json')).toBe(record('a', 'g6'))
  })

  it('H-4: wylogowanie zdejmuje zaplanowane powiadomienia (nazwy płatności, kwoty) i ich ślad w pamięci okna', async () => {
    const storage = new Map<string, string>([
      ['fi.phone.planned', '{"radar:x":"2026-12-07T08:00:00.000Z"}'],
      ['fi.notify.sent', '{"briefing:2026-12-06":"2026-12-06"}'],
      ['fi.other', 'zostaje']
    ])
    vi.stubGlobal('localStorage', { getItem: (k: string) => storage.get(k) ?? null, setItem: (k: string, v: string) => void storage.set(k, v), removeItem: (k: string) => void storage.delete(k) })
    await connect()
    expect(await phone.signOut({})).toBeNull()
    expect(plan).toHaveBeenLastCalledWith([])
    expect(storage.has('fi.phone.planned')).toBe(false)
    expect(storage.has('fi.notify.sent')).toBe(false)
    expect(storage.get('fi.other')).toBe('zostaje')
    // The window's planner asking once more before the reload: nothing planned.
    const calls = plan.mock.calls.length
    await phone.planNotifications([{ key: 'radar:x', tag: 'radar', title: 'Radar', body: 'OC auta 1 240,00 zł', at: new Date().toISOString() }] as never)
    expect(plan.mock.calls.length).toBe(calls)
  })

  it('H-4 kontrola: wylogowanie odmówione (logowanie zostaje) – powiadomienia zostają', async () => {
    await connect()
    removeFails = 'fi.phone.auth'
    await expect(phone.signOut({})).rejects.toThrow('Preferences: odmowa')
    expect(plan).not.toHaveBeenCalled()
  })

  it('T-4 (D112 Q10): baza telefonu wyczyszczona (iOS), folder zapamiętany – start mówi „kopia zniknęła” i czeka na „Pobierz ponownie”, nic nie pobiera po cichu', async () => {
    await connect()
    expect(kv.get('fi.phone.copied')?.toLowerCase()).toBe(drive.find(FOLDER)!.id.toLowerCase())
    vi.clearAllTimers()
    // iOS cleared the web app's storage; the phone's values (Preferences) stayed.
    ;(globalThis as { indexedDB?: unknown }).indexedDB = idb = new FakeIdb()
    drive.log.length = 0
    await launch()
    expect(state()).toMatchObject({ phase: 'first-sync', copyGone: true, folder: { path: FOLDER } })
    expect(phone.copyGoneText(FOLDER)).toBe(
      'Kopia folderu „FinancialIntel” zniknęła z pamięci telefonu – iOS mógł ją usunąć, np. przy braku miejsca. Zmiany z telefonu, które nie dotarły na OneDrive, przepadły; to, co jest na OneDrive, zostaje.'
    )
    // Not resumed by itself – neither now nor at a return to the front or of the network.
    front(false)
    front(true)
    online?.()
    await new Promise((r) => setTimeout(r, 50))
    expect(drive.log.filter((l) => /delta|__download/.test(l))).toEqual([])
    // „Pobierz ponownie”.
    expect(await phone.retryFirstSync()).toBe(true)
    expect(state()).toMatchObject({ phase: 'ready', copyGone: false })
    expect(await local(REC)).toBe(record('a'))
    vi.clearAllTimers()
    await launch()
    expect(state()).toMatchObject({ phase: 'ready', copyGone: false })
  })

  it('T-4: kopia z wersji przed znakiem – znak zapisany przy starcie z pełną kopią; potem wyczyszczona baza – komunikat', async () => {
    await connect()
    kv.delete('fi.phone.copied')
    vi.clearAllTimers()
    await launch()
    expect(state().phase).toBe('ready')
    await vi.waitFor(() => expect(kv.get('fi.phone.copied')?.toLowerCase()).toBe(drive.find(FOLDER)!.id.toLowerCase()))
    vi.clearAllTimers()
    ;(globalThis as { indexedDB?: unknown }).indexedDB = idb = new FakeIdb()
    await launch()
    expect(state()).toMatchObject({ phase: 'first-sync', copyGone: true })
  })

  it('T-4 kontrola: pierwsza kopia przerwana (nigdy pełna) – bez komunikatu, wznawia się sama', async () => {
    await brokenOff()
    expect(kv.has('fi.phone.copied')).toBe(false)
    vi.clearAllTimers()
    await launch()
    await copied()
    expect(state()).toMatchObject({ phase: 'first-sync', copyGone: false, sync: { state: 'offline' } })
  })

  it('T-4 kontrola: „Pobierz ponownie” przerwane (bez sieci) – następny start wznawia kopię bez komunikatu (już powiedziany)', async () => {
    await connect()
    vi.clearAllTimers()
    ;(globalThis as { indexedDB?: unknown }).indexedDB = idb = new FakeIdb()
    await launch()
    expect(state().copyGone).toBe(true)
    downloadsOffline = true
    expect(await phone.retryFirstSync()).toBe(false)
    expect(state()).toMatchObject({ phase: 'first-sync', copyGone: false, sync: { state: 'offline' } })
    expect(kv.has('fi.phone.copied')).toBe(false)
    vi.clearAllTimers()
    await launch()
    await copied()
    expect(state()).toMatchObject({ phase: 'first-sync', copyGone: false, sync: { state: 'offline' } })
    // The network back: it goes on by itself and the whole copy is marked again.
    downloadsOffline = false
    online!()
    await vi.waitFor(() => expect(state().phase).toBe('ready'))
    await vi.waitFor(() => expect(kv.get('fi.phone.copied')?.toLowerCase()).toBe(drive.find(FOLDER)!.id.toLowerCase()))
  })

  it('T-4 kontrola: po wylogowaniu znak znika – ten sam folder wybrany znowu, kopia przerwana przed pierwszym plikiem: start wznawia ją bez komunikatu', async () => {
    await connect()
    expect(await phone.signOut({})).toBeNull()
    expect(kv.has('fi.phone.copied')).toBe(false)
    vi.clearAllTimers()
    await launch()
    expect(await phone.signIn(CLIENT)).toBe(true)
    offlineMatch = /\/delta/
    expect(await phone.chooseFolder(FOLDER)).toBe(false)
    vi.clearAllTimers()
    await launch()
    await copied()
    expect(state()).toMatchObject({ phase: 'first-sync', copyGone: false, sync: { state: 'offline' } })
  })

  it('T-4 kontrola: inny folder wybrany, jego kopia przerwana przed pierwszym plikiem – znak poprzedniego zniknął z jego kopią: start wznawia kopię bez komunikatu', async () => {
    otherFolder()
    await connect()
    phone.changeFolder()
    offlineMatch = /\/delta/
    expect(await phone.chooseFolder(OTHER)).toBe(false)
    expect(kv.has('fi.phone.copied')).toBe(false)
    vi.clearAllTimers()
    await launch()
    await copied()
    expect(state()).toMatchObject({ phase: 'first-sync', copyGone: false, folder: { path: OTHER }, sync: { state: 'offline' } })
    offlineMatch = null
    online!()
    await vi.waitFor(() => expect(state().phase).toBe('ready'))
    await vi.waitFor(() => expect(kv.get('fi.phone.copied')?.toLowerCase()).toBe(drive.find(OTHER)!.id.toLowerCase()))
  })

  it('U-4: „Inny folder” → „Wróć” bez sieci – ten sam folder, okno i synchronizacja jak były', async () => {
    await connect()
    phone.changeFolder()
    expect(state()).toMatchObject({ phase: 'folder', folderBack: 'ready' })
    drive.offline = true
    expect(await phone.chooseFolder(FOLDER)).toBe(false)
    expect(state().message).toMatch(/Brak połączenia/)
    phone.backFromFolder()
    expect(state()).toMatchObject({ phase: 'ready', folderBack: null, message: null, folder: { path: FOLDER } })
    // The sync of the folder runs on: a change made here goes up once the network is back.
    await fs.promises.writeFile(`${MIRROR}/${REC}`, record('telefon'))
    drive.offline = false
    await phone.syncNow()
    await vi.waitFor(() => expect(drive.read(`${FOLDER}/${REC}`)).toBe(record('telefon')))
  })

  it('U-4: „Inny folder” z ekranu przerwanej kopii → „Wróć” – z powrotem do pobierania przerwanego', async () => {
    await brokenOff()
    phone.changeFolder()
    expect(state().folderBack).toBe('first-sync')
    phone.backFromFolder()
    expect(state()).toMatchObject({ phase: 'first-sync', sync: { state: 'offline' }, folderBack: null })
  })

  it('U-4: wybór odmówiony przed usunięciem kopii (ten sam folder, wartości telefonu odmawiają) – „Wróć” zostaje; po usunięciu kopii (inny folder) – już nie', async () => {
    otherFolder()
    await connect()
    phone.changeFolder()
    setFails = 'fi.phone.folder'
    expect(await phone.chooseFolder(FOLDER)).toBe(false)
    expect(state()).toMatchObject({ phase: 'folder', folderBack: 'ready' })
    phone.backFromFolder()
    expect(state()).toMatchObject({ phase: 'ready', folder: { path: FOLDER } })
    expect(await local(REC)).toBe(record('a'))
    // Another folder: its copy goes before the choice is written – no way back to a window over a cleared copy.
    phone.changeFolder()
    expect(await phone.chooseFolder(OTHER)).toBe(false)
    expect(state()).toMatchObject({ phase: 'folder', folderBack: null })
    phone.backFromFolder()
    expect(state().phase).toBe('folder')
  })

  it('U-4 kontrola: pierwszy wybór folderu (po zalogowaniu) – bez „Wróć”; folder wybrany – „Wróć” znika', async () => {
    await launch()
    expect(await phone.signIn(CLIENT)).toBe(true)
    expect(state()).toMatchObject({ phase: 'folder', folderBack: null })
    phone.backFromFolder()
    expect(state().phase).toBe('folder')
    expect(await phone.chooseFolder(FOLDER)).toBe(true)
    phone.changeFolder()
    expect(await phone.chooseFolder(FOLDER)).toBe(true)
    expect(state()).toMatchObject({ phase: 'ready', folderBack: null })
  })
})

describe('przegląd R1 G5: wylogowanie i powiadomienia, pierwsza kopia wstrzymana przez OneDrive, start bez logowania', () => {
  const NOTICE = { key: 'radar:x', tag: 'radar', title: 'Radar', body: 'OC auta 1 240,00 zł', at: new Date(Date.now() + 86_400_000).toISOString() }
  /** The window's storage (`fi.phone.planned`, `fi.notify.sent`). */
  function windowStorage(): Map<string, string> {
    const storage = new Map<string, string>()
    vi.stubGlobal('localStorage', { getItem: (k: string) => storage.get(k) ?? null, setItem: (k: string, v: string) => void storage.set(k, v), removeItem: (k: string) => void storage.delete(k) })
    return storage
  }
  /** The window's planner (`app/notices.ts` – its data store reads `window.fi` when loaded). */
  async function importNotices(): Promise<typeof import('../../src/mobile/app/notices')> {
    vi.stubGlobal('window', { fi: host })
    return import('../../src/mobile/app/notices')
  }
  /** iOS's plan as the plugin keeps it: a plan of a list waits for `open` (the plugin's `getPending` / `cancel` under way). */
  function slowPlugin(): { planned: () => readonly unknown[]; open: () => void } {
    let planned: readonly unknown[] = []
    let open!: () => void
    const gate = new Promise<void>((r) => (open = r))
    plan.mockImplementation(async (list) => {
      if (list.length) await gate
      planned = list
    })
    return { planned: () => planned, open }
  }

  it('pkt 1: plan okna rozpoczęty przed wylogowaniem – anulowanie idzie po nim: nic nie zostaje zaplanowane', async () => {
    await connect()
    const plugin = slowPlugin()
    const planning = phone.planNotifications([NOTICE] as never)
    const out = phone.signOut({})
    await new Promise((r) => setTimeout(r, 50))
    // The cancelling waits for the plan under way (one at a time) – never overtaken by it.
    expect(plan).toHaveBeenCalledTimes(1)
    plugin.open()
    expect(await out).toBeNull()
    expect(await planning).toBe(false)
    expect(plan).toHaveBeenLastCalledWith([])
    expect(plugin.planned()).toEqual([])
  })

  it('pkt 1: plan okna kończy się po wylogowaniu – jego ślad nie wraca do pamięci okna (fi.phone.planned)', async () => {
    const storage = windowStorage()
    await connect()
    const notices = await importNotices()
    const plugin = slowPlugin()
    const planning = notices.planAhead([NOTICE] as never)
    const out = phone.signOut({})
    await new Promise((r) => setTimeout(r, 50))
    plugin.open()
    await out
    await planning
    expect(storage.has('fi.phone.planned')).toBe(false)
    expect(plugin.planned()).toEqual([])
  })

  it('pkt 1: plan okna po wylogowaniu (przed przeładowaniem) – nic nie planuje i nie udaje sukcesu: ślad nie wraca do pamięci okna', async () => {
    const storage = windowStorage()
    await connect()
    const notices = await importNotices()
    expect(await phone.signOut({})).toBeNull()
    const calls = plan.mock.calls.length
    expect(await phone.planNotifications([NOTICE] as never)).toBe(false)
    await notices.planAhead([NOTICE] as never)
    expect(plan.mock.calls.length).toBe(calls)
    expect(storage.has('fi.phone.planned')).toBe(false)
  })

  it('pkt 1 kontrola: plan bez wylogowania – zaplanowany i zapamiętany', async () => {
    const storage = windowStorage()
    await connect()
    const notices = await importNotices()
    await notices.planAhead([NOTICE] as never)
    expect(plan).toHaveBeenLastCalledWith([NOTICE])
    expect(JSON.parse(storage.get('fi.phone.planned') ?? '{}')).toHaveProperty('radar:x')
  })

  it('pkt 2: wylogowanie zdejmuje też powiadomienia już dostarczone (ekran blokady, centrum powiadomień)', async () => {
    await connect()
    expect(await phone.signOut({})).toBeNull()
    // Right after the cancelling and again last before the reload (review R3 of G5).
    expect(clearDelivered).toHaveBeenCalledTimes(2)
  })

  it('pkt 2 kontrola: wylogowanie odmówione – dostarczone powiadomienia zostają', async () => {
    await connect()
    removeFails = 'fi.phone.auth'
    await expect(phone.signOut({})).rejects.toThrow('Preferences: odmowa')
    expect(clearDelivered).not.toHaveBeenCalled()
  })

  it('pkt 2: dostarczone nie znikają (wtyczka odmawia) – wylogowanie idzie dalej', async () => {
    await connect()
    clearDelivered.mockRejectedValue(new Error('LocalNotifications: odmowa'))
    expect(await phone.signOut({})).toBeNull()
    expect(reload).toHaveBeenCalledTimes(1)
  })

  it('pkt 5: pierwsza kopia – OneDrive prosi o przerwę (429, Retry-After 300 s): ani powrót, ani sieć nie pytają przed jej końcem; po końcu – pytają', async () => {
    await launch()
    expect(await phone.signIn(CLIENT)).toBe(true)
    throttleMatch = /\/delta/
    const before = Date.now()
    expect(await phone.chooseFolder(FOLDER)).toBe(false)
    expect(state()).toMatchObject({ phase: 'first-sync', sync: { state: 'error' } })
    const until = state().throttledUntil!
    expect(until).toBeGreaterThanOrEqual(before + 300_000)
    expect(until).toBeLessThanOrEqual(Date.now() + 300_000)
    drive.log.length = 0
    front(false)
    front(true)
    online!()
    await new Promise((r) => setTimeout(r, 50))
    expect(drive.log.filter((l) => /delta|__download/.test(l))).toEqual([])
    // Its end passed: the network's return asks again – the copy goes on.
    const now = Date.now()
    vi.spyOn(Date, 'now').mockImplementation(() => now + 301_000)
    online!()
    await vi.waitFor(() => expect(state().phase).toBe('ready'))
    expect(state().throttledUntil).toBeNull()
  })

  it('pkt 5: tekst przy „Spróbuj ponownie” – godzina (warszawska) końca przerwy, w górę do pełnej minuty', () => {
    expect(phone.throttledText(Date.parse('2026-12-07T09:04:30.000Z'))).toBe('OneDrive prosi o przerwę – spróbuj po 10:05.')
    expect(phone.throttledText(Date.parse('2026-12-07T09:05:00.000Z'))).toBe('OneDrive prosi o przerwę – spróbuj po 10:05.')
  })

  it('pkt 5 kontrola: pierwsza kopia przerwana bez Retry-After (brak sieci) – bez przerwy, sieć wznawia od razu', async () => {
    await launch()
    expect(await phone.signIn(CLIENT)).toBe(true)
    offlineMatch = /\/delta/
    expect(await phone.chooseFolder(FOLDER)).toBe(false)
    expect(state()).toMatchObject({ phase: 'first-sync', sync: { state: 'offline' }, throttledUntil: null })
    offlineMatch = null
    online!()
    await vi.waitFor(() => expect(state().phase).toBe('ready'))
  })

  it('pkt 8: start bez logowania przy znaku pełnej kopii, a baza wyczyszczona (nowy iPhone z kopii zapasowej) – po zalogowaniu „Kopia folderu zniknęła”, nic nie pobiera po cichu', async () => {
    await connect()
    vi.clearAllTimers()
    // The phone's values came back with the backup (the folder, the mark); the keychain's sign-in and the web app's storage did not.
    kv.delete('fi.phone.auth')
    ;(globalThis as { indexedDB?: unknown }).indexedDB = idb = new FakeIdb()
    await launch()
    expect(state().phase).toBe('signin')
    drive.log.length = 0
    expect(await phone.signIn(CLIENT)).toBe(true)
    expect(state()).toMatchObject({ phase: 'first-sync', copyGone: true, folder: { path: FOLDER } })
    await new Promise((r) => setTimeout(r, 50))
    expect(drive.log.filter((l) => /delta|__download/.test(l))).toEqual([])
    // „Pobierz ponownie”.
    expect(await phone.retryFirstSync()).toBe(true)
    expect(state()).toMatchObject({ phase: 'ready', copyGone: false })
    expect(await local(REC)).toBe(record('a'))
  })

  it('pkt 8 kontrola: start bez logowania, kopia w bazie cała – po zalogowaniu folder otwarty jak dotąd', async () => {
    await connect()
    vi.clearAllTimers()
    kv.delete('fi.phone.auth')
    await launch()
    expect(state()).toMatchObject({ phase: 'signin', copyGone: false })
    expect(await phone.signIn(CLIENT)).toBe(true)
    expect(state()).toMatchObject({ phase: 'ready', copyGone: false })
  })
})

describe('przegląd R3 G5: wylogowanie i wznowienie po przerwie', () => {
  const NOTICE = { key: 'radar:x', tag: 'radar', title: 'Radar', body: 'OC auta 1 240,00 zł', at: new Date(Date.now() + 86_400_000).toISOString() }
  const FAKE = { toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'] } as Parameters<typeof vi.useFakeTimers>[0]

  it('plan w toku trwa dłużej niż SIGN_OUT_WAIT_MS – anulowanie ma własny limit i kończy się przed przeładowaniem', async () => {
    await connect()
    let cancelledBeforeReload = false
    plan.mockImplementation(async (list) => {
      await new Promise((r) => setTimeout(r, list.length ? phone.SIGN_OUT_WAIT_MS + 1_000 : 2_000))
      if (!list.length) cancelledBeforeReload = reload.mock.calls.length === 0
    })
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] })
    void phone.planNotifications([NOTICE] as never)
    const out = await inFakeTime(phone.signOut({}), 4 * phone.SIGN_OUT_WAIT_MS)
    expect(out).toMatchObject({ done: true, value: null })
    expect(cancelledBeforeReload).toBe(true)
  })

  it('dostarczone zdejmowane też od razu po anulowaniu – zanim ruszy czyszczenie kopii', async () => {
    await connect()
    const seen: Array<string | null> = []
    clearDelivered.mockImplementation(async () => {
      seen.push(await local(REC))
    })
    expect(await phone.signOut({})).toBeNull()
    expect(seen.length).toBe(2)
    expect(seen[0]).not.toBeNull()
    expect(seen[1]).toBeNull()
  })

  it('koniec przerwy OneDrive na ekranie folderu – „Wróć” wznawia pierwszą kopię', async () => {
    await launch()
    expect(await phone.signIn(CLIENT)).toBe(true)
    vi.useFakeTimers(FAKE)
    throttleMatch = /\/delta/
    expect(await inFakeTime(phone.chooseFolder(FOLDER), 5_000)).toMatchObject({ done: true, value: false })
    const until = state().throttledUntil!
    throttleMatch = null
    phone.changeFolder()
    expect(state().phase).toBe('folder')
    await vi.advanceTimersByTimeAsync(until - Date.now() + 5_000)
    expect(state().phase).toBe('folder')
    phone.backFromFolder()
    for (let t = 0; t < 20_000 && state().phase !== 'ready'; t += 500) await vi.advanceTimersByTimeAsync(500)
    expect(state().phase).toBe('ready')
  })
})

describe('przegląd R2 G5: czekanie bez anulowania, powiadomienia przy wylogowaniu, pierwsza kopia po przerwie OneDrive', () => {
  const NOTICE = { key: 'radar:x', tag: 'radar', title: 'Radar', body: 'OC auta 1 240,00 zł', at: new Date(Date.now() + 86_400_000).toISOString() }
  const FAKE = { toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'] } as Parameters<typeof vi.useFakeTimers>[0]
  /** The fake clock moved in steps till `done` (or `max` ms) – the requests and the phone's database answer meanwhile. */
  async function fakeUntil(done: () => boolean, max: number): Promise<boolean> {
    for (let t = 0; t < max && !done(); t += 500) await vi.advanceTimersByTimeAsync(500)
    return done()
  }
  /** Signed in; the folder's first copy refused by OneDrive (429, `Retry-After` 300 s) – on the fake clock. */
  async function throttledFirstCopy(): Promise<number> {
    await launch()
    expect(await phone.signIn(CLIENT)).toBe(true)
    vi.useFakeTimers(FAKE)
    throttleMatch = /\/delta/
    expect(await inFakeTime(phone.chooseFolder(FOLDER), 5_000)).toMatchObject({ done: true, value: false })
    expect(state()).toMatchObject({ phase: 'first-sync', sync: { state: 'error' } })
    return state().throttledUntil!
  }

  it('pkt 1: wybór folderu, a OneDrive odpowiada 500 z Retry-After 300 s – odmowa po najwyżej SCREEN_WAIT_MAX_S, nie po 4 × 120 s', async () => {
    await launch()
    expect(await phone.signIn(CLIENT)).toBe(true)
    const { SCREEN_WAIT_MAX_S } = await import('../../src/mobile/sync/graph')
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] })
    drive.throttleNext(1000, 300, 500)
    const out = await inFakeTime(phone.chooseFolder(FOLDER), SCREEN_WAIT_MAX_S * 1000 + 5_000)
    expect(out).toMatchObject({ done: true, value: false })
    expect(state()).toMatchObject({ phase: 'folder', busy: false })
    expect(state().message).toContain('OneDrive')
  })

  it('pkt 1: logowanie, a OneDrive odpowiada 500 z Retry-After 300 s na „kto się zalogował” – zalogowane po najwyżej SCREEN_WAIT_MAX_S', async () => {
    await launch()
    const { SCREEN_WAIT_MAX_S } = await import('../../src/mobile/sync/graph')
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] })
    drive.throttleNext(1000, 300, 500)
    const out = await inFakeTime(phone.signIn(CLIENT), SCREEN_WAIT_MAX_S * 1000 + 5_000)
    expect(out).toMatchObject({ done: true, value: true })
    expect(state()).toMatchObject({ phase: 'folder', account: null })
  })

  it('pkt 2: powiadomienie okna w trakcie wylogowania (logowanie już usunięte) – nic nie pokazuje', async () => {
    await connect()
    // A plan under way holds the sign-out right after the sign-in went (one plan at a time – review R1).
    let open!: () => void
    const gate = new Promise<void>((r) => (open = r))
    plan.mockImplementation(async (list) => {
      if (list.length) await gate
    })
    const planning = phone.planNotifications([NOTICE] as never)
    const out = phone.signOut({})
    await vi.waitFor(() => expect(kv.has('fi.phone.auth')).toBe(false))
    await host.api.notify({ title: 'Raport wachty', body: 'Wydano dziś 1 240,00 zł', tag: 'watch', key: 'watch:x' })
    expect(show).not.toHaveBeenCalled()
    open()
    expect(await out).toBeNull()
    await planning
    expect(show).not.toHaveBeenCalled()
  })

  it('pkt 2 kontrola: powiadomienie okna bez wylogowania – pokazane', async () => {
    await connect()
    await host.api.notify({ title: 'Raport wachty', body: 'Wydano dziś 1 240,00 zł', tag: 'watch', key: 'watch:x' })
    expect(show).toHaveBeenCalledTimes(1)
  })

  it('pkt 2: dostarczone zdejmowane na końcu – po wyczyszczeniu folderu i kopii, tuż przed przeładowaniem', async () => {
    await connect()
    let seen: { folder: boolean; copy: string | null; reloaded: boolean } | null = null
    clearDelivered.mockImplementation(async () => {
      seen = { folder: kv.has('fi.phone.folder'), copy: await local(REC), reloaded: reload.mock.calls.length > 0 }
    })
    expect(await phone.signOut({})).toBeNull()
    expect(seen).toEqual({ folder: false, copy: null, reloaded: false })
    expect(reload).toHaveBeenCalledTimes(1)
  })

  it('pkt 4: plan w toku nie odpowiada (wtyczka) – wylogowanie czeka na niego najwyżej SIGN_OUT_WAIT_MS, potem anuluje i tak', async () => {
    await connect()
    plan.mockImplementation(async (list) => {
      if (list.length) await new Promise(() => undefined)
    })
    void phone.planNotifications([NOTICE] as never)
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] })
    const out = await inFakeTime(phone.signOut({}), phone.SIGN_OUT_WAIT_MS + 5_000)
    expect(out).toMatchObject({ done: true, value: null })
    expect(plan).toHaveBeenLastCalledWith([])
    expect(reload).toHaveBeenCalledTimes(1)
  })

  it('pkt 6: pierwsza kopia wstrzymana przez OneDrive (429, Retry-After 300 s) wznawia się sama po końcu przerwy – bez powrotu i sieci', async () => {
    const until = await throttledFirstCopy()
    drive.log.length = 0
    await vi.advanceTimersByTimeAsync(until - Date.now() - 1_000)
    expect(drive.log.filter((l) => /delta|__download/.test(l))).toEqual([])
    expect(await fakeUntil(() => state().phase === 'ready', 20_000)).toBe(true)
    expect(state().throttledUntil).toBeNull()
    expect(await local(REC)).toBe(record('a'))
  })

  it('pkt 6 kontrola: wylogowanie w czasie przerwy kasuje zegar wznowienia – po jej końcu żadna kopia nie rusza', async () => {
    const until = await throttledFirstCopy()
    expect(await inFakeTime(phone.signOut({}), 5_000)).toMatchObject({ done: true, value: null })
    const sync = state().sync
    drive.log.length = 0
    await vi.advanceTimersByTimeAsync(until - Date.now() + 10_000)
    expect(state().sync).toEqual(sync)
    expect(drive.log).toEqual([])
  })

  it('pkt 6 kontrola: inny folder w czasie przerwy kasuje zegar wznowienia poprzedniego – kopia nowego folderu jedna, poprzedni nie wraca', async () => {
    drive.put(`Inny/fi.json`, FI)
    drive.put(`Inny/goals/g8.json`, record('inny', 'g8'))
    const until = await throttledFirstCopy()
    phone.changeFolder()
    expect(await inFakeTime(phone.chooseFolder('Inny'), 10_000)).toMatchObject({ done: true, value: true })
    drive.log.length = 0
    await vi.advanceTimersByTimeAsync(until - Date.now() + 10_000)
    expect(state()).toMatchObject({ phase: 'ready', folder: { path: 'Inny' } })
    expect(drive.log.filter((l) => /__download/.test(l))).toEqual([])
  })

  it('pkt 7: ten sam folder wybrany ponownie w czasie przerwy – OneDrive nie pytany, komunikat przerwy zostaje', async () => {
    await launch()
    expect(await phone.signIn(CLIENT)).toBe(true)
    throttleMatch = /\/delta/
    expect(await phone.chooseFolder(FOLDER)).toBe(false)
    const until = state().throttledUntil!
    phone.changeFolder()
    drive.log.length = 0
    expect(await phone.chooseFolder(` ${FOLDER.toLowerCase()}/`)).toBe(false)
    expect(drive.log).toEqual([])
    expect(state()).toMatchObject({ phase: 'folder', busy: false, message: phone.throttledText(until), throttledUntil: until })
    // Its end passed: the same folder is copied.
    const now = Date.now()
    vi.spyOn(Date, 'now').mockImplementation(() => now + 301_000)
    expect(await phone.chooseFolder(FOLDER)).toBe(true)
    expect(state().phase).toBe('ready')
  })
})

describe('błąd OneDrive na ekranie telefonu po polsku (RD 2dd542cf – graphErrorText)', () => {
  it('wybór folderu, a OneDrive odmawia dostępu (403): komunikat po polsku, tekst Graph tylko w konsoli', async () => {
    await launch()
    expect(await phone.signIn(CLIENT)).toBe(true)
    drive.failWhen(/^GET \/me\/drive\/root:\/FinancialIntel$/, 403)
    expect(await phone.chooseFolder(FOLDER)).toBe(false)
    expect(state()).toMatchObject({ phase: 'folder', busy: false, message: 'OneDrive odmówił dostępu – sprawdź, czy folder jest dalej udostępniony temu kontu.' })
    // The fake's own text of the error („fail403”) – in the console, never on the screen.
    expect(state().message).not.toContain('fail403')
    expect(vi.mocked(console.warn).mock.calls.flat().join(' ')).toContain('fail403')
  })
})
