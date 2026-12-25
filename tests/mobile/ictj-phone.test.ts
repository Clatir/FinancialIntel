// The ICTTJ folder on the phone (IP15, 1.24.0 – T600–T603): found by the phone itself after the first sync, read with the
// sync's runs (economically), given to the window (`ictjState`, `onIctj`) and kept across a restart; chosen again by hand;
// gone from OneDrive – the snapshot stays with the reason, nothing else breaks. The boundary (CLAUDE.md, T600): over the
// whole run – the sync, a change made here, a conflict with a computer, another ICTTJ folder, another data folder, signing
// out – no request that writes reaches an ICTTJ folder, and no file of ICTTJ enters the mirror of the data folder or its
// pushes.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createDefaultSettings } from '@shared/defaults'
import type { IctjSnapshot } from '@shared/ictj'
import { serializeRecord } from '@shared/records'
import type * as PhoneModule from '../../src/mobile/phone'
import type * as FsModule from '../../src/mobile/node/fs'
import type * as IctjModule from '../../src/mobile/ictj/phoneIctj'
import type { PhoneHost } from '../../src/mobile/host/host'
import type { Platform } from '../../src/mobile/platform'
import type { HttpRequest, HttpResponse } from '../../src/mobile/sync/http'
import { AUTH_KEY } from '../../src/mobile/authStore'
import { REDIRECT_URI } from '../../src/mobile/sync/auth'
import { MIRROR } from '../../src/mobile/sync/engine'
import { ICTJ_MISSING_TEXT } from '../../src/mobile/ictj/copy'
import { FakeDrive } from './fakeGraph'
import { FakeIdb } from './fakeIdb'
import { ICTJ_FOLDER, W1, ictjFiles, payoutJson, seedIctj } from './ictjFixture'

const FOLDER = 'FinancialIntel'
const CLIENT = '0a1b2c3d-1111-2222-3333-444455556666'
const REC = 'goals/g1.json'
const FI = serializeRecord('fi', createDefaultSettings('2026-01-01T00:00:00.000Z'))
const record = (note: string, id = 'g1') => `${JSON.stringify({ id, name: note })}\n`
const SECOND = 'Dokumenty/ICTTJ drugi'

let drive: FakeDrive
let kv: Map<string, string>
let phone: typeof PhoneModule
let fs: typeof FsModule
let ictj: typeof IctjModule
let host: PhoneHost
let front: (f: boolean) => void
let reload: ReturnType<typeof vi.fn>
let generation = 0
/** The token endpoint taken over by a test (review R1 of 1.24.0 – a renewal answered late). */
let tokenHook: ((req: HttpRequest) => Promise<HttpResponse>) | null = null
/** Told of every removal from the phone's values (a test of the sign-out's order); a throw – the removal refused. */
let onRemove: ((key: string) => void) | null = null

function platform(): Platform {
  const gen = generation
  const alive = async () => {
    if (gen !== generation) throw new (await import('../../src/mobile/sync/http')).NetworkError('aplikacja zamknięta')
  }
  return {
    native: false,
    version: '1.24.0',
    kv: {
      get: async (k) => kv.get(k) ?? null,
      set: async (k, v) => void kv.set(k, v),
      remove: async (k) => {
        onRemove?.(k)
        kv.delete(k)
      }
    },
    notifications: { show: async () => undefined, onTap: () => undefined, plan: async () => undefined, clearDelivered: async () => undefined, permission: async () => true },
    openUrl: async () => undefined,
    shareFile: async () => true,
    graphHttp: async (req: HttpRequest) => {
      await alive()
      return drive.http(req)
    },
    tokenHttp: async (req: HttpRequest) => {
      await alive()
      return tokenHook ? tokenHook(req) : drive.http(req)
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

const state = () => phone.usePhone.getState()
const settled = () => vi.waitFor(() => expect(state().sync).toMatchObject({ state: 'idle', progress: null }), { timeout: 10_000 })
const snap = (): IctjSnapshot => host.ictjSnapshot
const ok = () => vi.waitFor(() => expect(snap().status).toBe('ok'), { timeout: 10_000 })

async function launch(): Promise<void> {
  vi.resetModules()
  phone = await import('../../src/mobile/phone')
  fs = await import('../../src/mobile/node/fs')
  ictj = await import('../../src/mobile/ictj/phoneIctj')
  const { PhoneHost } = await import('../../src/mobile/host/host')
  generation++
  const p = platform()
  host = new PhoneHost({ version: '1.24.0', kv: p.kv, notifications: p.notifications, openUrl: p.openUrl })
  await phone.startPhone(host, p)
}

async function connect(): Promise<void> {
  await launch()
  expect(await phone.signIn(CLIENT)).toBe(true)
  expect(await phone.chooseFolder(FOLDER)).toBe(true)
  await vi.waitFor(() => expect(vi.getTimerCount()).toBeGreaterThan(0))
  await settled()
}

/** Every file of the mirror (the phone's copy of the data folder), relative to it. */
async function mirrored(dir = MIRROR): Promise<string[]> {
  const out: string[] = []
  for (const name of (await fs.promises.readdir(dir)) as string[]) {
    const p = `${dir}/${name}`
    if ((await fs.promises.stat(p)).isDirectory()) out.push(...(await mirrored(p)))
    else out.push(p.slice(MIRROR.length + 1))
  }
  return out
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })
  vi.spyOn(console, 'warn').mockImplementation(() => undefined)
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
  vi.spyOn(console, 'log').mockImplementation(() => undefined)
  reload = vi.fn()
  tokenHook = null
  onRemove = null
  ;(globalThis as { document?: unknown }).document = { addEventListener: () => undefined, visibilityState: 'visible' }
  ;(globalThis as { location?: unknown }).location = { reload }
  ;(globalThis as { indexedDB?: unknown }).indexedDB = new FakeIdb()
  vi.stubGlobal('navigator', { storage: { persist: async () => true } })
  vi.stubGlobal('addEventListener', () => undefined)
  kv = new Map()
  drive = new FakeDrive()
  drive.put(`${FOLDER}/fi.json`, FI)
  drive.put(`${FOLDER}/${REC}`, record('a'))
})

afterEach(async () => {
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

describe('T601, T604: telefon sam znajduje folder ICTTJ i podaje go oknu', () => {
  it('po pierwszej synchronizacji: znaleziony, przeczytany, ictjState i onIctj z wpisami', async () => {
    seedIctj(drive)
    await launch()
    const seen: IctjSnapshot[] = []
    host.api.onIctj((s) => seen.push(s))
    expect(await phone.signIn(CLIENT)).toBe(true)
    expect(await phone.chooseFolder(FOLDER)).toBe(true)
    await settled()
    await ok()
    expect(ictj.usePhoneIctj.getState()).toMatchObject({ mode: 'folder', auto: true, folder: { path: ICTJ_FOLDER } })
    expect((await host.api.ictjState()).entries.map((e) => e.id)).toContain(W1)
    expect(seen.at(-1)?.status).toBe('ok')
    expect(JSON.parse(kv.get(ictj.ICTJ_CHOICE_KEY)!)).toMatchObject({ kind: 'folder', path: ICTJ_FOLDER })
  })

  it('brak folderu ICTTJ: tryb „nie znaleziono”, migawka „off” (dokowanie na komputerze)', async () => {
    await connect()
    await vi.waitFor(() => expect(ictj.usePhoneIctj.getState().mode).toBe('none'))
    expect(snap().status).toBe('off')
  })

  it('ponowny start bez sieci: kopia ICTTJ z pamięci telefonu, od razu', async () => {
    seedIctj(drive)
    await connect()
    await ok()
    await new Promise((r) => setTimeout(r, 50))
    vi.clearAllTimers()
    drive.offline = true
    await launch()
    expect(snap()).toMatchObject({ status: 'ok', dir: ICTJ_FOLDER })
    expect(snap().entries.map((e) => e.id)).toContain(W1)
  })

  it('folder wybrany ręcznie zamiast znalezionego; „Nie używaj” – migawka „off”', async () => {
    seedIctj(drive)
    seedIctj(drive, SECOND, { ...ictjFiles(), [`payouts/2026/2026-10-16_${W1}.json`]: payoutJson(W1, 'withdrawal', '2026-10-16', 7, 'current') })
    await connect()
    // Two folders: none chosen by itself – the list to pick from.
    await vi.waitFor(() => expect(ictj.usePhoneIctj.getState().candidates.map((c) => c.path)).toEqual([ICTJ_FOLDER, SECOND]))
    expect(await phone.phoneIctj().choose('dokumenty/ictTJ drugi')).toBe(true)
    await ok()
    expect(snap().entries.find((e) => e.id === W1)?.amount).toBe(700)
    expect(await phone.phoneIctj().choose('FinancialIntel')).toBe(false)
    expect(ictj.usePhoneIctj.getState().message).toMatch(/nie ma pliku journal\.json/)
    await phone.phoneIctj().turnOff()
    expect(snap().status).toBe('off')
    expect(ictj.usePhoneIctj.getState().mode).toBe('off')
  })
})

describe('T603: folder ICTTJ niedostępny – nic się nie psuje', () => {
  it('usunięty z OneDrive: migawka zostaje z powodem, tekst w stanie telefonu, synchronizacja danych działa dalej', async () => {
    seedIctj(drive)
    await connect()
    await ok()
    const before = snap().entries
    drive.remove(ICTJ_FOLDER)
    await phone.phoneIctj().refreshNow()
    expect(snap()).toMatchObject({ status: 'ok', entries: before })
    expect(snap().warnings.at(-1)).toContain(ICTJ_MISSING_TEXT)
    expect(ictj.usePhoneIctj.getState().problem).toBe(ICTJ_MISSING_TEXT)
    await fs.promises.writeFile(`${MIRROR}/${REC}`, record('telefon'))
    await phone.syncNow()
    await settled()
    expect(drive.read(`${FOLDER}/${REC}`)).toBe(record('telefon'))
  })
})

describe('T600: granica ICTTJ – cały przebieg telefonu bez zapisu w folderze ICTTJ', () => {
  it('synchronizacja, zmiana, konflikt, odczyty ICTTJ, inny folder ICTTJ, inny folder danych, wylogowanie: żadnego zapisu w folderach ICTTJ; pliki ICTTJ nie w lustrze ani w wysyłce', async () => {
    const OTHER = 'Dokumenty/FI drugi'
    drive.put(`${OTHER}/fi.json`, FI)
    drive.put(`${OTHER}/goals/g3.json`, record('drugi', 'g3'))
    seedIctj(drive)
    seedIctj(drive, SECOND)
    drive.guard(ICTJ_FOLDER)
    drive.guard(SECOND)
    await connect()
    await vi.waitFor(() => expect(ictj.usePhoneIctj.getState().candidates).toHaveLength(2))
    expect(await phone.phoneIctj().choose(ICTJ_FOLDER)).toBe(true)
    await ok()
    // A change made here and a conflict with a computer (the phone's version beside it as a copy).
    await fs.promises.writeFile(`${MIRROR}/goals/g2.json`, record('telefon', 'g2'))
    drive.put(`${FOLDER}/${REC}`, record('komputer'))
    await fs.promises.writeFile(`${MIRROR}/${REC}`, record('telefon'))
    await phone.syncNow()
    await settled()
    expect(drive.files(FOLDER).some((f) => f.includes('-telefon-'))).toBe(true)
    // The ICTTJ folder read again with the sync after a return to the front; then another one.
    drive.put(`${ICTJ_FOLDER}/payouts/2026/2026-10-16_${W1}.json`, payoutJson(W1, 'withdrawal', '2026-10-16', 1500, 'goals'))
    front(false)
    front(true)
    await vi.waitFor(() => expect(snap().entries.find((e) => e.id === W1)?.amount).toBe(150000), { timeout: 10_000 })
    expect(await phone.phoneIctj().choose(SECOND)).toBe(true)
    await vi.waitFor(() => expect(snap().dir).toBe(SECOND))
    // Nothing of ICTTJ in the mirror of the data folder, nor sent there.
    const mine = await mirrored()
    expect(mine).toContain(REC)
    expect(mine.filter((p) => /payouts|forecasts|journal\.json|trades|screens/.test(p))).toEqual([])
    expect(drive.files(FOLDER).filter((p) => /payouts|forecasts|journal\.json/.test(p))).toEqual([])
    // Another data folder („Inny folder”): the ICTTJ folder chosen stays and is read again – its files nowhere in the new copy.
    phone.changeFolder()
    expect(await phone.chooseFolder(OTHER)).toBe(true)
    await settled()
    await phone.phoneIctj().refreshNow()
    expect(snap()).toMatchObject({ status: 'ok', dir: SECOND })
    await fs.promises.writeFile(`${MIRROR}/goals/g4.json`, record('telefon', 'g4'))
    await phone.syncNow()
    await settled()
    expect(drive.read(`${OTHER}/goals/g4.json`)).toBe(record('telefon', 'g4'))
    const copy = await mirrored()
    expect(copy).toEqual(expect.arrayContaining(['goals/g3.json', 'goals/g4.json']))
    expect(copy).not.toContain(REC)
    expect(copy.filter((p) => /payouts|forecasts|journal\.json|trades|screens/.test(p))).toEqual([])
    expect(drive.files(OTHER).filter((p) => /payouts|forecasts|journal\.json/.test(p))).toEqual([])
    expect(await phone.signOut()).toBeNull()
    expect(kv.has(ictj.ICTJ_CHOICE_KEY)).toBe(false)
    expect(drive.writesInto).toEqual([])
    // The ICTTJ folders as the computer left them.
    expect(drive.files(ICTJ_FOLDER)).toEqual(Object.keys(ictjFiles()).sort())
    expect(drive.files(SECOND)).toEqual(Object.keys(ictjFiles()).sort())
  })
})

describe('przegląd R1 (1.24.0): telefon, folder ICTTJ i zapisy w tle', () => {
  const ictjListings = () => drive.log.filter((l) => l.includes(`/${drive.find(ICTJ_FOLDER)!.id}/children`))
  const pause = (ms = 20) => new Promise((r) => setTimeout(r, ms))

  it('pkt 1: przebieg, w którym pobranie pliku danych padło – kopia niepełna: zapisy w tle czekają; przebieg pełny – ruszają', async () => {
    await connect()
    await pause(5)
    const g2 = drive.put(`${FOLDER}/goals/g2.json`, record('komputer', 'g2'))
    drive.failWhen(new RegExp(`^GET /__download/${g2.id}`), 403, 2)
    const before = state().sync.lastSync
    front(true)
    await vi.waitFor(() => expect(state().sync).toMatchObject({ state: 'idle', message: expect.stringMatching(/Nie udało się pobrać 1 pliku: goals\/g2\.json/) }), { timeout: 10_000 })
    expect(state().sync.lastSync).not.toBe(before)
    // The run went through, but without g2 – not a copy of now.
    expect(state().pulledAt!).toBeLessThan(state().frontAt)
    await phone.syncNow()
    await settled()
    expect(state().sync.message).toBeNull()
    expect(state().pulledAt!).toBeGreaterThanOrEqual(state().frontAt)
  })

  it('pkt 2: wylogowanie w trakcie odczytu ICTTJ, który odnawia token – odczyt skończony, zanim zniknie logowanie; logowanie nie wraca', async () => {
    seedIctj(drive)
    await connect()
    await ok()
    // The access token expires: the next ICTTJ request is refused and renews it – Microsoft answers late, with a new refresh token.
    drive.token = 'token-2'
    drive.refresh.set('refresh-2', 'token-2')
    let answer: (() => void) | null = null
    tokenHook = () =>
      new Promise((resolve) => {
        answer = () => resolve({ status: 200, headers: {}, json: { access_token: 'token-2', refresh_token: 'refresh-2', expires_in: 3600 } })
      })
    let readingWhenRemoved: boolean | null = null
    onRemove = (key) => {
      if (key === AUTH_KEY) readingWhenRemoved = ictj.usePhoneIctj.getState().reading
    }
    const reading = phone.phoneIctj().refreshNow()
    await vi.waitFor(() => expect(answer).not.toBeNull())
    const out = phone.signOut()
    await pause()
    answer!()
    expect(await out).toBeNull()
    await reading
    await pause()
    expect(readingWhenRemoved).toBe(false)
    expect(kv.has(AUTH_KEY)).toBe(false)
    expect(reload).toHaveBeenCalled()
  })

  it('pkt 2 kontrola: usunięcie logowania odmówione (nic nie wylogowane) – folder ICTTJ czytany dalej', async () => {
    seedIctj(drive)
    await connect()
    await ok()
    onRemove = (key) => {
      if (key === AUTH_KEY) throw new Error('wartości telefonu odmawiają')
    }
    await expect(phone.signOut()).rejects.toThrow(/odmawiają/)
    expect(kv.has(AUTH_KEY)).toBe(true)
    onRemove = null
    drive.put(`${ICTJ_FOLDER}/payouts/2026/2026-10-16_${W1}.json`, payoutJson(W1, 'withdrawal', '2026-10-16', 1500, 'goals'))
    await phone.phoneIctj().refreshNow()
    expect(snap().entries.find((e) => e.id === W1)?.amount).toBe(150000)
  })

  it('pkt 3: wylogowanie, gdy odczyt ICTTJ czeka na OneDrive (Retry-After 120 s) – nie czeka minut', async () => {
    seedIctj(drive)
    await connect()
    await ok()
    drive.throttleNext(1, 120)
    const reading = phone.phoneIctj().refreshNow()
    await vi.waitFor(() => expect(ictjListings().length).toBeGreaterThan(1))
    const out = phone.signOut()
    expect(await Promise.race([out, pause(3_000).then(() => 'czeka')])).toBeNull()
    await reading
  })

  it('pkt 5: wypłata zmieniona w ICTTJ, a jej pobranie odmówione – migawka pokazana, ale czas „świeżego” odczytu bez zmian; pełny odczyt – przesunięty', async () => {
    seedIctj(drive)
    await connect()
    await ok()
    await vi.waitFor(() => expect(ictj.usePhoneIctj.getState().okAt).not.toBeNull())
    const okAt = ictj.usePhoneIctj.getState().okAt
    await pause(5)
    const file = drive.put(`${ICTJ_FOLDER}/payouts/2026/2026-10-16_${W1}.json`, payoutJson(W1, 'withdrawal', '2026-10-16', 1500, 'goals'))
    drive.failWhen(new RegExp(`^GET /__download/${file.id}`), 403, 2)
    await phone.phoneIctj().refreshNow()
    expect(snap().unread).toContain(W1)
    expect(ictj.usePhoneIctj.getState().okAt).toBe(okAt)
    await phone.phoneIctj().refreshNow()
    expect(snap().entries.find((e) => e.id === W1)?.amount).toBe(150000)
    expect(ictj.usePhoneIctj.getState().okAt).toBeGreaterThan(okAt!)
  })

  it('pkt 7: zejście w tło – przebieg przed uśpieniem nie czyta folderu ICTTJ; po powrocie – czyta', async () => {
    seedIctj(drive)
    await connect()
    await ok()
    const listed = ictjListings().length
    // A read due with the next run (as after a return to the front).
    phone.phoneIctj().noteFront()
    const before = state().sync.lastSync
    front(false)
    await vi.waitFor(() => expect(state().sync.lastSync).not.toBe(before), { timeout: 10_000 })
    await settled()
    await pause(50)
    expect(ictjListings().length).toBe(listed)
    expect(ictj.usePhoneIctj.getState().reading).toBe(false)
    front(true)
    await vi.waitFor(() => expect(ictjListings().length).toBeGreaterThan(listed), { timeout: 10_000 })
  })

  it('pkt 9: inny folder danych (stan synchronizacji wyczyszczony) – kopia ICTTJ zapisana od nowa przy następnym odczycie, także bez zmian', async () => {
    const OTHER = 'Dokumenty/FI drugi'
    drive.put(`${OTHER}/fi.json`, FI)
    seedIctj(drive)
    await connect()
    await ok()
    phone.changeFolder()
    expect(await phone.chooseFolder(OTHER)).toBe(true)
    await settled()
    await phone.phoneIctj().refreshNow()
    await pause(50)
    vi.clearAllTimers()
    // A start without a connection: the ICTTJ copy from the phone's storage, at once.
    drive.offline = true
    await launch()
    expect(snap()).toMatchObject({ status: 'ok', dir: ICTJ_FOLDER })
    expect(snap().entries.map((e) => e.id)).toContain(W1)
  })
})

describe('przegląd całości telefonu (1.24.0) pkt 3: folder ICTTJ wpisany ręcznie a wylogowanie', () => {
  /** A `PhoneIctj` of its own over the fake OneDrive; requests matching `gate` wait for its opening (`open`). */
  async function own(gate: RegExp) {
    const { PhoneIctj, ICTJ_CHOICE_KEY } = await import('../../src/mobile/ictj/phoneIctj')
    const { GraphClient } = await import('../../src/mobile/sync/graph')
    const { MemorySyncPersistence } = await import('../../src/mobile/sync/state')
    let open!: () => void
    const opened = new Promise<void>((r) => (open = r))
    const held = { n: 0 }
    const http = async (req: HttpRequest): Promise<HttpResponse> => {
      if (gate.test(req.url)) {
        held.n++
        await opened
      }
      return drive.http(req)
    }
    const graph = new GraphClient({ http, token: async () => 'token-1', renew: async () => false, base: drive.base, sleep: async () => undefined })
    const values = { get: async (k: string) => kv.get(k) ?? null, set: async (k: string, v: string) => void kv.set(k, v), remove: async (k: string) => void kv.delete(k) }
    const published: IctjSnapshot[] = []
    const p = new PhoneIctj({ kv: values, state: new MemorySyncPersistence(), drive: graph, publish: (s) => published.push(s) })
    await p.load()
    return { p, open, held, published, key: ICTJ_CHOICE_KEY }
  }

  it('wylogowanie, gdy sprawdzanie wpisanego folderu czeka na OneDrive – kończy się przed usunięciem wyboru; wybór nie wraca, nic więcej nie pytane', async () => {
    seedIctj(drive)
    const { p, open, held, key } = await own(/root:\//)
    const choosing = p.choose(ICTJ_FOLDER)
    await vi.waitFor(() => expect(held.n).toBe(1))
    let forgot = false
    const forgetting = p.forget().then(() => (forgot = true))
    await new Promise((r) => setTimeout(r, 20))
    // Signing out waits for the choice under way.
    expect(forgot).toBe(false)
    const asked = drive.log.length
    open()
    await forgetting
    expect(await choosing).toBe(false)
    expect(kv.has(key)).toBe(false)
    // Only the folder's own request (held) reached OneDrive: no check of journal.json, no read.
    expect(drive.log.length).toBe(asked + 1)
  })

  it('po zatrzymaniu wybór z listy, wpisany ani „Nie używaj” nic nie zapisują ani nie publikują', async () => {
    seedIctj(drive)
    const { p, open, published, key } = await own(/$^/)
    open()
    await p.stop()
    const shown = published.length
    expect(await p.choose(ICTJ_FOLDER)).toBe(false)
    await p.use({ id: drive.find(ICTJ_FOLDER)!.id.toLowerCase(), path: ICTJ_FOLDER })
    await p.turnOff()
    expect(kv.has(key)).toBe(false)
    expect(published.length).toBe(shown)
    expect(drive.log).toEqual([])
  })
})

describe('folder ICTTJ na telefonie: błąd OneDrive po polsku (RD 2dd542cf – graphErrorText)', () => {
  it('folder wpisany ręcznie, a OneDrive ogranicza zapytania (429): powód po polsku, nigdy kod ani tekst Graph', async () => {
    seedIctj(drive)
    await connect()
    await ok()
    drive.throttleNext(1, 300)
    expect(await phone.phoneIctj().choose(ICTJ_FOLDER)).toBe(false)
    expect(ictj.usePhoneIctj.getState().message).toBe('OneDrive ogranicza liczbę żądań – telefon spróbuje ponownie za chwilę.')
  })
})
