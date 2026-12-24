// adapted from tests/mobile/phone.test.ts (its harness – the probe of the review of 1.24.0, area H)
// The phone's data folder never in ICT Trade Journal's (T626, H-5 – the computer refuses such a folder): the folder chosen, the
// folder kept from before (the start), a sync's run in progress (its push – review R2 of G1-5) and the sending with no sync running –
// the folder itself or one above it up to OneDrive's main folder holding ICTTJ's journal is refused with the computer's words, nothing
// is written there (`FakeDrive.guard`).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createDefaultSettings } from '@shared/defaults'
import { ictjFolderText } from '@shared/ictj'
import { serializeRecord } from '@shared/records'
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
const ICTJ = 'ICT Trade Journal'
const NESTED = `${ICTJ}/${FOLDER}`
/** Another budget's folder, outside ICTTJ's. */
const OTHER = 'Budżet domowy'
const CLIENT = '0a1b2c3d-1111-2222-3333-444455556666'
const REC = 'goals/g1.json'
const FI = serializeRecord('fi', createDefaultSettings('2026-01-01T00:00:00.000Z'))
/** ICTTJ's journal as ICTTJ 1.20.0 writes it (the fields FI knows it by). */
const JOURNAL = `${JSON.stringify({ schemaVersion: 1, settings: {} }, null, 2)}\n`
/** A `journal.json` of another app (an unpacked export of a diary): FI's budget under it is no ICTTJ's (T628, M-4). */
const FOREIGN = `${JSON.stringify({ metadata: { version: '1.0' }, entries: [{ text: 'Dzień 1' }] })}\n`
const record = (note: string, id = 'g1') => `${JSON.stringify({ id, name: note })}\n`

let drive: FakeDrive
let kv: Map<string, string>
let phone: typeof PhoneModule
let fs: typeof FsModule
let host: PhoneHost
let front: (f: boolean) => void
let reload: ReturnType<typeof vi.fn>
/** Requests to OneDrive matching it (`<method> <url>`) refused as no connection. */
let offlineMatch: RegExp | null
/** Requests to OneDrive matching it wait (answered as the drive is then) – a check in flight while the app leaves the front and comes back. */
let held: { match: RegExp; seen: number; gate: Promise<void>; release: () => void } | null
/** The app's starts counted: a restart ends the app before it – its requests to OneDrive find no connection. */
let generation = 0

async function alive(gen: number): Promise<void> {
  if (gen !== generation) throw new (await import('../../src/mobile/sync/http')).NetworkError('aplikacja zamknięta')
}

function platform(): Platform {
  const gen = generation
  return {
    native: false,
    version: '1.24.1',
    kv: {
      get: async (k) => kv.get(k) ?? null,
      set: async (k, v) => void kv.set(k, v),
      remove: async (k) => void kv.delete(k)
    },
    notifications: { show: async () => undefined, onTap: () => undefined, plan: async () => undefined, clearDelivered: async () => undefined, permission: async () => true },
    openUrl: async () => undefined,
    shareFile: async () => true,
    graphHttp: async (req: HttpRequest) => {
      await alive(gen)
      if (offlineMatch?.test(`${req.method} ${req.url}`)) throw new (await import('../../src/mobile/sync/http')).NetworkError()
      if (held?.match.test(`${req.method} ${req.url}`)) {
        held.seen++
        await held.gate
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

const state = () => phone.usePhone.getState()
const settled = () => vi.waitFor(() => expect(state().sync).toMatchObject({ state: 'idle', progress: null }), { timeout: 10_000 })
const local = async (rel: string) => {
  try {
    return String(await fs.promises.readFile(`${MIRROR}/${rel}`, 'utf8'))
  } catch {
    return null
  }
}

/** The app (again – the modules anew, the same IndexedDB and keys: a restart). */
async function launch(): Promise<void> {
  vi.resetModules()
  phone = await import('../../src/mobile/phone')
  fs = await import('../../src/mobile/node/fs')
  const { PhoneHost } = await import('../../src/mobile/host/host')
  generation++
  const p = platform()
  host = new PhoneHost({ version: '1.24.1', kv: p.kv, notifications: p.notifications, openUrl: p.openUrl })
  await phone.startPhone(host, p)
}

/** Signed in, `folder` chosen; the first copy through, its sync asking (`ok`) – or the choice refused. */
async function choose(folder: string): Promise<boolean> {
  await launch()
  expect(await phone.signIn(CLIENT)).toBe(true)
  const ok = await phone.chooseFolder(folder)
  if (ok) {
    // The sync of the folder asks regularly (its interval – the only one faked) once its engine is ready.
    await vi.waitFor(() => expect(vi.getTimerCount()).toBeGreaterThan(0))
    await settled()
  }
  return ok
}

/** The requests matching `match` wait from now until `release()` (then none waits). */
function hold(match: RegExp): NonNullable<typeof held> {
  let open!: () => void
  const gate = new Promise<void>((r) => (open = r))
  held = {
    match,
    seen: 0,
    gate,
    release: () => {
      held = null
      open()
    }
  }
  return held
}

/** The budget's folder and its record on OneDrive (written by a computer). */
function budget(folder: string): void {
  drive.put(`${folder}/fi.json`, FI)
  drive.put(`${folder}/${REC}`, record('a'))
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })
  vi.spyOn(console, 'warn').mockImplementation(() => undefined)
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
  vi.spyOn(console, 'log').mockImplementation(() => undefined)
  reload = vi.fn()
  offlineMatch = null
  held = null
  ;(globalThis as { document?: unknown }).document = { addEventListener: () => undefined, visibilityState: 'visible' }
  ;(globalThis as { location?: unknown }).location = { reload }
  ;(globalThis as { indexedDB?: unknown }).indexedDB = new FakeIdb()
  vi.stubGlobal('navigator', { storage: { persist: async () => true } })
  vi.stubGlobal('addEventListener', () => undefined)
  kv = new Map()
  drive = new FakeDrive()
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

describe('H-5 (T626): folder FI wewnątrz folderu ICTTJ – wybór folderu', () => {
  // The probe of the review (`docs/przeglad-1.24.0/proby/H/tests.part`) as it was: its ICTTJ journal `{}` – no field to tell another app's
  // file by, so ICTTJ's (T628).
  it('folder FI w folderze ICTTJ (próba H-5): odmowa, nic nie zapisane w folderze ICTTJ', async () => {
    drive.put(`${ICTJ}/journal.json`, '{}\n')
    budget(NESTED)
    drive.guard(ICTJ)
    await launch()
    expect(await phone.signIn(CLIENT)).toBe(true)
    const ok = await phone.chooseFolder(NESTED)
    if (ok) {
      await vi.waitFor(() => expect(vi.getTimerCount()).toBeGreaterThan(0))
      await settled()
      await fs.promises.writeFile(`${MIRROR}/${REC}`, record('telefon'))
      await phone.syncNow()
      await settled()
    }
    expect(ok).toBe(false)
    expect(drive.writesInto).toEqual([])
    // Nothing chosen, nothing copied: the folder's screen with the reason.
    expect(state()).toMatchObject({ phase: 'folder', folder: null })
    expect(state().message).toBe(ictjFolderText(`${ICTJ}/journal.json`, true))
    expect(state().message).toBe(
      'Ten folder leży w folderze danych ICT Trade Journal (ICT Trade Journal/journal.json) – Financial Intel nigdy w nim nie zapisuje. Wybierz inny folder.'
    )
    expect(kv.has('fi.phone.folder')).toBe(false)
    expect(await local('fi.json')).toBeNull()
  })

  it('folder FI dwa poziomy niżej w folderze ICTTJ (dziennik zapisany przez ICTTJ): odmowa', async () => {
    drive.put(`${ICTJ}/journal.json`, JOURNAL)
    budget(`${ICTJ}/Budżet/${FOLDER}`)
    drive.guard(ICTJ)
    expect(await choose(`${ICTJ}/Budżet/${FOLDER}`)).toBe(false)
    expect(drive.writesInto).toEqual([])
    expect(state().message).toBe(ictjFolderText(`${ICTJ}/journal.json`, true))
  })

  it('M-3 (a): folder z fi.json i dziennikiem ICTTJ naraz – odmowa (sam folder też jest sprawdzany)', async () => {
    budget(FOLDER)
    drive.put(`${FOLDER}/journal.json`, JOURNAL)
    drive.guard(FOLDER)
    expect(await choose(FOLDER)).toBe(false)
    expect(drive.writesInto).toEqual([])
    expect(state().message).toBe(
      'To folder danych ICT Trade Journal (FinancialIntel/journal.json) – Financial Intel nigdy w nim nie zapisuje. Wybierz inny folder.'
    )
    expect(kv.has('fi.phone.folder')).toBe(false)
  })

  it('M-4 (T628): obcy journal.json w głównym folderze OneDrive – folder FI przyjęty jak zwykle', async () => {
    drive.put('journal.json', FOREIGN)
    budget(FOLDER)
    expect(await choose(FOLDER)).toBe(true)
    expect(state().phase).toBe('ready')
    await fs.promises.writeFile(`${MIRROR}/${REC}`, record('telefon'))
    await phone.syncNow()
    await settled()
    expect(drive.read(`${FOLDER}/${REC}`)).toBe(record('telefon'))
  })

  it('T628: plik wyglądający na obcy, ale obok foldery ICTTJ (trades/) – to folder ICTTJ: odmowa', async () => {
    drive.put(`${ICTJ}/journal.json`, FOREIGN)
    drive.put(`${ICTJ}/trades/2026/2026-10-16_01KTRADE0000000000000001.json`, '{"schemaVersion":1}\n')
    budget(NESTED)
    drive.guard(ICTJ)
    expect(await choose(NESTED)).toBe(false)
    expect(drive.writesInto).toEqual([])
    expect(state().message).toBe(ictjFolderText(`${ICTJ}/journal.json`, true))
  })
})

describe('H-5 (T626): zapamiętany folder FI znalazł się w folderze ICTTJ', () => {
  /** Connected to the budget's folder, then on a computer the folder moved into ICTTJ's (its id the same) – the phone restarted. */
  async function movedIn(): Promise<void> {
    budget(FOLDER)
    expect(await choose(FOLDER)).toBe(true)
    // The sync of the app before the restart asks no more (its interval – the only faked timer).
    vi.clearAllTimers()
    drive.put(`${ICTJ}/journal.json`, JOURNAL)
    drive.rename(FOLDER, NESTED)
    drive.guard(ICTJ)
    await launch()
  }

  it('start: kopia na telefonie zostaje, zmiany nie są wysyłane (także przy zejściu w tło), komunikat w stanie synchronizacji', async () => {
    await movedIn()
    expect(state().phase).toBe('ready')
    await vi.waitFor(() => expect(state().sync.state).toBe('error'))
    expect(state().sync.message).toBe(ictjFolderText(`${ICTJ}/journal.json`, true))
    await fs.promises.writeFile(`${MIRROR}/${REC}`, record('telefon'))
    await phone.syncNow()
    await vi.waitFor(() => expect(state().sync.state).toBe('error'))
    front(false)
    await new Promise((r) => setTimeout(r, 100))
    expect(drive.writesInto).toEqual([])
    expect(drive.read(`${NESTED}/${REC}`)).toBe(record('a'))
    // The copy kept, the change waiting.
    expect(await local(REC)).toBe(record('telefon'))
    expect(phone.pendingChanges()).toBe(1)
  })

  it('folder przeniesiony z powrotem poza folder ICTTJ: synchronizacja wraca, czekająca zmiana idzie', async () => {
    await movedIn()
    await vi.waitFor(() => expect(state().sync.state).toBe('error'))
    await fs.promises.writeFile(`${MIRROR}/${REC}`, record('telefon'))
    drive.rename(NESTED, FOLDER)
    await phone.syncNow()
    await settled()
    expect(drive.read(`${FOLDER}/${REC}`)).toBe(record('telefon'))
    expect(drive.writesInto).toEqual([])
  })

  it('powrót do przodu: folder przeniesiony do folderu ICTTJ, gdy aplikacja była w tle – sprawdzony od nowa, nic nie idzie', async () => {
    budget(FOLDER)
    expect(await choose(FOLDER)).toBe(true)
    // Checked while in front (the choice); then the app in the background – meanwhile on a computer the folder moved into ICTTJ's.
    front(false)
    await vi.waitFor(() => expect(vi.getTimerCount()).toBe(0))
    drive.put(`${ICTJ}/journal.json`, JOURNAL)
    drive.rename(FOLDER, NESTED)
    drive.guard(ICTJ)
    front(true)
    await vi.waitFor(() => expect(state().sync.state).toBe('error'))
    expect(state().sync.message).toBe(ictjFolderText(`${ICTJ}/journal.json`, true))
    await fs.promises.writeFile(`${MIRROR}/${REC}`, record('telefon'))
    await phone.syncNow()
    await vi.waitFor(() => expect(state().sync.state).toBe('error'))
    expect(drive.writesInto).toEqual([])
    expect(drive.read(`${NESTED}/${REC}`)).toBe(record('a'))
    expect(phone.pendingChanges()).toBe(1)
  })

  it('sprawdzenie w toku, gdy aplikacja schodzi w tło i wraca (iOS ją wstrzymuje): folder przeniesiony w tym czasie – pytany od nowa, nic nie idzie', async () => {
    budget(FOLDER)
    expect(await choose(FOLDER)).toBe(true)
    front(false)
    await vi.waitFor(() => expect(vi.getTimerCount()).toBe(0))
    // A change made here waits (no sync in the background).
    await fs.promises.writeFile(`${MIRROR}/${REC}`, record('telefon'))
    // Back in front: the run asks where the folder is – its last answer (the journal under the folder) in flight while the app
    // leaves the front again; meanwhile on a computer the folder moved into ICTTJ's; the app back in front, then the answer.
    const gate = hold(/journal\.json/)
    front(true)
    await vi.waitFor(() => expect(gate.seen).toBe(1))
    front(false)
    drive.put(`${ICTJ}/journal.json`, JOURNAL)
    drive.rename(FOLDER, NESTED)
    drive.guard(ICTJ)
    front(true)
    gate.release()
    await vi.waitFor(() => expect(state().sync.state).toBe('error'))
    expect(state().sync.message).toBe(ictjFolderText(`${ICTJ}/journal.json`, true))
    await phone.syncNow()
    expect(drive.writesInto).toEqual([])
    expect(drive.read(`${NESTED}/${REC}`)).toBe(record('a'))
    expect(phone.pendingChanges()).toBe(1)
  })

  it('wysyłanie bez działającej synchronizacji (wylogowanie po przerwanej kopii): nic nie idzie do folderu ICTTJ', async () => {
    budget(FOLDER)
    expect(await choose(FOLDER)).toBe(true)
    drive.offline = true
    await fs.promises.writeFile(`${MIRROR}/${REC}`, record('telefon'))
    drive.offline = false
    // The same folder chosen again: its pull finds no connection – no sync runs over the copy.
    offlineMatch = /\/delta/
    phone.changeFolder()
    expect(await phone.chooseFolder(FOLDER)).toBe(false)
    expect(state()).toMatchObject({ phase: 'first-sync', sync: { state: 'offline' } })
    offlineMatch = null
    // Meanwhile on a computer the folder moved into ICTTJ's.
    drive.put(`${ICTJ}/journal.json`, JOURNAL)
    drive.rename(FOLDER, NESTED)
    drive.guard(ICTJ)
    expect(phone.pendingChanges()).toBe(1)
    // The question said 1 change would be lost: signed out, the change not sent into ICTTJ's folder.
    expect(await phone.signOut({ lose: 1 })).toBeNull()
    expect(drive.writesInto).toEqual([])
    expect(drive.read(`${NESTED}/${REC}`)).toBe(record('a'))
    expect(reload).toHaveBeenCalledTimes(1)
  })

  // The review R1 of G1-5: the answer „outside” kept while the app is in front (`Ctx.outside`) – a folder found in ICTTJ's forgets it.
  it('ten sam folder wybrany ponownie, gdy już leży w folderze ICTTJ: odmowa, a synchronizacja nie wysyła tam na dawnej odpowiedzi „poza”', async () => {
    budget(FOLDER)
    // Checked while in front (the choice): the sync's runs of this stay ask no more.
    expect(await choose(FOLDER)).toBe(true)
    // On a computer the folder moved into ICTTJ's; on the phone „Zmień folder” – the same folder (its id) at its new place.
    drive.put(`${ICTJ}/journal.json`, JOURNAL)
    drive.rename(FOLDER, NESTED)
    drive.guard(ICTJ)
    phone.changeFolder()
    expect(await phone.chooseFolder(NESTED)).toBe(false)
    expect(state().message).toBe(ictjFolderText(`${ICTJ}/journal.json`, true))
    expect(state()).toMatchObject({ phase: 'folder', folder: { path: FOLDER } })
    // A change made here: the sync's run (still of that folder) asks OneDrive again – nothing sent into ICTTJ's folder.
    await fs.promises.writeFile(`${MIRROR}/${REC}`, record('telefon'))
    await phone.syncNow()
    expect(drive.writesInto).toEqual([])
    await vi.waitFor(() => expect(state().sync).toMatchObject({ state: 'error', message: ictjFolderText(`${ICTJ}/journal.json`, true) }))
    expect(drive.read(`${NESTED}/${REC}`)).toBe(record('a'))
    expect(await local(REC)).toBe(record('telefon'))
    expect(phone.pendingChanges()).toBe(1)
  })

  it('sprawdzenie w toku, gdy wybór tego folderu znalazł go już w folderze ICTTJ: jego odpowiedź „poza” nie zostaje – pytany od nowa, nic nie idzie', async () => {
    budget(FOLDER)
    expect(await choose(FOLDER)).toBe(true)
    front(false)
    await vi.waitFor(() => expect(vi.getTimerCount()).toBe(0))
    // A change made here waits (no sync in the background).
    await fs.promises.writeFile(`${MIRROR}/${REC}`, record('telefon'))
    // Back in front: the run asks where the folder is – its last question (a journal in OneDrive's main folder) in flight while on a
    // computer the folder moves into ICTTJ's and the phone's choice of it (the same folder) finds it there.
    const gate = hold(/\/items\/drive-root:\/journal\.json/i)
    front(true)
    await vi.waitFor(() => expect(gate.seen).toBe(1))
    drive.put(`${ICTJ}/journal.json`, JOURNAL)
    drive.rename(FOLDER, NESTED)
    drive.guard(ICTJ)
    phone.changeFolder()
    expect(await phone.chooseFolder(NESTED)).toBe(false)
    expect(state().message).toBe(ictjFolderText(`${ICTJ}/journal.json`, true))
    // The run's answer comes („no journal over the folder” – asked before it moved), then one more run.
    gate.release()
    await phone.syncNow()
    expect(drive.writesInto).toEqual([])
    await vi.waitFor(() => expect(state().sync).toMatchObject({ state: 'error', message: ictjFolderText(`${ICTJ}/journal.json`, true) }))
    expect(drive.read(`${NESTED}/${REC}`)).toBe(record('a'))
    expect(phone.pendingChanges()).toBe(1)
  })

  // The review R2 of G1-5: a run whose check passed (`beforeRun`) asks again right before it sends (`beforePush`) when meanwhile the
  // folder was found in ICTTJ's or the app went to the background (and back) – its pull may wait minutes for OneDrive (`Retry-After`).
  it('przebieg w toku (pobieranie wstrzymane), a wybór tego samego folderu znalazł go w folderze ICTTJ: przed wysłaniem pyta od nowa, nic nie idzie', async () => {
    budget(FOLDER)
    // Checked while in front (the choice): the sync's runs of this stay ask no more before they pull.
    expect(await choose(FOLDER)).toBe(true)
    await fs.promises.writeFile(`${MIRROR}/${REC}`, record('telefon'))
    // „Synchronizuj teraz”: its check passed on the answer kept, its pull waits for OneDrive.
    const gate = hold(/\/delta/)
    const run = phone.syncNow()
    await vi.waitFor(() => expect(gate.seen).toBe(1))
    // On a computer the folder moved into ICTTJ's; on the phone „Zmień folder” – the same folder at its new place: refused.
    drive.put(`${ICTJ}/journal.json`, JOURNAL)
    drive.rename(FOLDER, NESTED)
    drive.guard(ICTJ)
    phone.changeFolder()
    expect(await phone.chooseFolder(NESTED)).toBe(false)
    expect(state().message).toBe(ictjFolderText(`${ICTJ}/journal.json`, true))
    // The pull answered: the run sends nothing into ICTTJ's folder – it fails with the reason.
    gate.release()
    await run
    expect(drive.writesInto).toEqual([])
    await vi.waitFor(() => expect(state().sync).toMatchObject({ state: 'error', message: ictjFolderText(`${ICTJ}/journal.json`, true) }))
    expect(drive.read(`${NESTED}/${REC}`)).toBe(record('a'))
    expect(await local(REC)).toBe(record('telefon'))
    expect(phone.pendingChanges()).toBe(1)
  })

  it('przebieg w toku (pobieranie wstrzymane), a aplikacja zeszła w tło i wróciła – folder przeniesiony w tym czasie do folderu ICTTJ: przed wysłaniem pyta od nowa, nic nie idzie', async () => {
    budget(FOLDER)
    expect(await choose(FOLDER)).toBe(true)
    await fs.promises.writeFile(`${MIRROR}/${REC}`, record('telefon'))
    const gate = hold(/\/delta/)
    const run = phone.syncNow()
    await vi.waitFor(() => expect(gate.seen).toBe(1))
    // The app leaves the front in the middle of the pull (iOS suspends it); meanwhile on a computer the folder moved into ICTTJ's;
    // the app back in front, then OneDrive's answer.
    front(false)
    drive.put(`${ICTJ}/journal.json`, JOURNAL)
    drive.rename(FOLDER, NESTED)
    drive.guard(ICTJ)
    front(true)
    gate.release()
    await run
    expect(drive.writesInto).toEqual([])
    await vi.waitFor(() => expect(state().sync).toMatchObject({ state: 'error', message: ictjFolderText(`${ICTJ}/journal.json`, true) }))
    expect(drive.read(`${NESTED}/${REC}`)).toBe(record('a'))
    expect(await local(REC)).toBe(record('telefon'))
    expect(phone.pendingChanges()).toBe(1)
  })

  it('przebieg w toku (pobieranie wstrzymane), a aplikacja zeszła w tło (iOS ją wstrzymał) – folder przeniesiony w tym czasie do folderu ICTTJ: przed wysłaniem pyta od nowa, nic nie idzie', async () => {
    budget(FOLDER)
    expect(await choose(FOLDER)).toBe(true)
    await fs.promises.writeFile(`${MIRROR}/${REC}`, record('telefon'))
    const gate = hold(/\/delta/)
    const run = phone.syncNow()
    await vi.waitFor(() => expect(gate.seen).toBe(1))
    // The app leaves the front in the middle of the pull; the folder moves into ICTTJ's while iOS holds the app – OneDrive's answer
    // comes before the app is back in front (the answer „outside” of the stay in front still kept).
    front(false)
    drive.put(`${ICTJ}/journal.json`, JOURNAL)
    drive.rename(FOLDER, NESTED)
    drive.guard(ICTJ)
    gate.release()
    await run
    expect(drive.writesInto).toEqual([])
    await vi.waitFor(() => expect(state().sync).toMatchObject({ state: 'error', message: ictjFolderText(`${ICTJ}/journal.json`, true) }))
    expect(drive.read(`${NESTED}/${REC}`)).toBe(record('a'))
    expect(phone.pendingChanges()).toBe(1)
  })

  it('inny folder, a zmiana czeka, bo folder budżetu leży w folderze ICTTJ: odmowa mówi, na co zmiana czeka – nie o sieci', async () => {
    drive.put(`${OTHER}/fi.json`, FI)
    await movedIn()
    await vi.waitFor(() => expect(state().sync.state).toBe('error'))
    await fs.promises.writeFile(`${MIRROR}/${REC}`, record('telefon'))
    phone.changeFolder()
    expect(await phone.chooseFolder(OTHER)).toBe(false)
    expect(state().message).toBe(
      '1 zmiana nie dotarła na OneDrive – folder się nie zmienił. Zmiana czeka na telefonie, aż folder budżetu zostanie przeniesiony poza folder ICT Trade Journal na komputerze – albo wyloguj się, aby ją porzucić.'
    )
    // The folder and the copy as they were; nothing sent into ICTTJ's folder.
    expect(state().folder?.path).toBe(FOLDER)
    expect(await local(REC)).toBe(record('telefon'))
    expect(drive.writesInto).toEqual([])
    expect(drive.files(OTHER)).toEqual(['fi.json'])
  })

  it('inny folder bez działającej synchronizacji (przerwana kopia), a folder budżetu leży w folderze ICTTJ: ta sama odmowa', async () => {
    budget(FOLDER)
    drive.put(`${OTHER}/fi.json`, FI)
    expect(await choose(FOLDER)).toBe(true)
    await fs.promises.writeFile(`${MIRROR}/${REC}`, record('telefon'))
    // The same folder chosen again: its pull finds no connection – no sync runs over the copy.
    offlineMatch = /\/delta/
    phone.changeFolder()
    expect(await phone.chooseFolder(FOLDER)).toBe(false)
    expect(state()).toMatchObject({ phase: 'first-sync', sync: { state: 'offline' } })
    offlineMatch = null
    // Meanwhile on a computer the folder moved into ICTTJ's.
    drive.put(`${ICTJ}/journal.json`, JOURNAL)
    drive.rename(FOLDER, NESTED)
    drive.guard(ICTJ)
    phone.changeFolder()
    expect(await phone.chooseFolder(OTHER)).toBe(false)
    expect(state().message).toBe(
      '1 zmiana nie dotarła na OneDrive – folder się nie zmienił. Zmiana czeka na telefonie, aż folder budżetu zostanie przeniesiony poza folder ICT Trade Journal na komputerze – albo wyloguj się, aby ją porzucić.'
    )
    expect(state().folder?.path).toBe(FOLDER)
    expect(drive.writesInto).toEqual([])
    expect(drive.read(`${NESTED}/${REC}`)).toBe(record('a'))
  })

  // The review R2 of G1-5 (M-3 a): ICTTJ's journal in the budget's folder itself – moving that folder out of ICTTJ's would not help.
  it('inny folder, a zmiana czeka, bo dziennik ICTTJ leży w samym folderze budżetu: odmowa mówi, że czeka na przeniesienie danych ICTTJ z folderu budżetu', async () => {
    drive.put(`${OTHER}/fi.json`, FI)
    budget(FOLDER)
    expect(await choose(FOLDER)).toBe(true)
    // The sync of the app before the restart asks no more (its interval – the only faked timer).
    vi.clearAllTimers()
    // On a computer ICTTJ's data folder set to the budget's (its journal beside fi.json) – the phone restarted.
    drive.put(`${FOLDER}/journal.json`, JOURNAL)
    drive.guard(FOLDER)
    await launch()
    await vi.waitFor(() => expect(state().sync.state).toBe('error'))
    expect(state().sync.message).toBe(ictjFolderText(`${FOLDER}/journal.json`, false))
    await fs.promises.writeFile(`${MIRROR}/${REC}`, record('telefon'))
    phone.changeFolder()
    expect(await phone.chooseFolder(OTHER)).toBe(false)
    expect(state().message).toBe(
      '1 zmiana nie dotarła na OneDrive – folder się nie zmienił. Zmiana czeka na telefonie, aż dane ICT Trade Journal (journal.json) zostaną przeniesione z folderu budżetu na komputerze – albo wyloguj się, aby ją porzucić.'
    )
    // The folder and the copy as they were; nothing sent into the folder.
    expect(state().folder?.path).toBe(FOLDER)
    expect(await local(REC)).toBe(record('telefon'))
    expect(drive.writesInto).toEqual([])
    expect(drive.files(OTHER)).toEqual(['fi.json'])
  })

  it('tekst odmowy z liczbą, gdy zmiany czekają na folder budżetu poza folderem ICTTJ albo na dane ICTTJ poza folderem budżetu (inne powody – jak dotąd)', async () => {
    const { unsentText } = await import('../../src/mobile/phone')
    expect(unsentText(2, { inside: true })).toBe(
      '2 zmiany nie dotarły na OneDrive – folder się nie zmienił. Zmiany czekają na telefonie, aż folder budżetu zostanie przeniesiony poza folder ICT Trade Journal na komputerze – albo wyloguj się, aby je porzucić.'
    )
    expect(unsentText(5, { inside: true })).toBe(
      '5 zmian nie dotarło na OneDrive – folder się nie zmienił. Zmiany czekają na telefonie, aż folder budżetu zostanie przeniesiony poza folder ICT Trade Journal na komputerze – albo wyloguj się, aby je porzucić.'
    )
    expect(unsentText(2, { inside: false })).toBe(
      '2 zmiany nie dotarły na OneDrive – folder się nie zmienił. Zmiany czekają na telefonie, aż dane ICT Trade Journal (journal.json) zostaną przeniesione z folderu budżetu na komputerze – albo wyloguj się, aby je porzucić.'
    )
    expect(unsentText(2)).toBe('2 zmiany nie dotarły na OneDrive – folder się nie zmienił. Połącz się z siecią i spróbuj ponownie albo wyloguj się, aby je porzucić.')
  })
})
