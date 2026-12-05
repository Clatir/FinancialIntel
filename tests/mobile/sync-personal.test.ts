// adapted from RegulatedDay tests/mobile/sync.test.ts (T4373–T4375), sync-delta-repeat.test.ts, sync-failed-pull.test.ts @ eb54cd3
// T573: the real OneDrive Personal – ids in two cases (the delta's lower, the item's upper), no download link in the delta,
// the same item twice in one delta, a file moved out of the folder without a word; a file OneDrive refuses to give is the
// file's error, never „removed”, and comes in a later pull.
import { beforeEach, describe, expect, it } from 'vitest'
import { useVfs } from '../../src/mobile/node/fs'
import { MemoryPersistence, Vfs } from '../../src/mobile/vfs/vfs'
import { MemorySyncPersistence } from '../../src/mobile/sync/state'
import { GraphClient, idOf } from '../../src/mobile/sync/graph'
import type { Http, HttpRequest, HttpResponse } from '../../src/mobile/sync/http'
import { FULL_EVERY_MS, MIRROR, SyncEngine, absOf, sameTag } from '../../src/mobile/sync/engine'
import { FakeDrive } from './fakeGraph'

const FOLDER = 'FinancialIntel'
const REC = 'goals/g1.json'
const REC2 = 'goals/g2.json'
const dec = new TextDecoder()
const record = (note: string, id = 'g1') => `${JSON.stringify({ id, name: note })}\n`
const synced = (p: string) => p.startsWith(`${MIRROR}/`)

let drive: FakeDrive
let vfs: Vfs
let state: MemorySyncPersistence
let rootId: string
let now: Date

function engineFor(http: Http = drive.http): Promise<SyncEngine> {
  const graph = new GraphClient({ http, token: async () => drive.token, renew: async () => false, base: drive.base, sleep: async () => undefined })
  const engine = new SyncEngine({ vfs, graph, state, rootId, now: () => now })
  return engine.init().then(() => engine)
}

const mirrorFiles = () =>
  vfs
    .files()
    .map((p) => p.slice(MIRROR.length + 1))
    .sort()
const local = (rel: string) => {
  const e = vfs.get(absOf(rel))
  return e?.data ? dec.decode(e.data) : null
}

beforeEach(async () => {
  now = new Date('2026-10-21T10:15:00.000Z')
  drive = new FakeDrive()
  drive.put(`${FOLDER}/fi.json`, '{"settings":{}}')
  drive.put(`${FOLDER}/${REC}`, record('a'))
  drive.put(`${FOLDER}/.presence/DOM-PC.json`, '{"machine":"DOM-PC"}')
  vfs = new Vfs(new MemoryPersistence(), { synced })
  await vfs.load()
  useVfs(vfs)
  state = new MemorySyncPersistence()
  rootId = drive.find(FOLDER)!.id
})

describe('T573: OneDrive Personal', () => {
  it('identyfikatory delty małymi literami, bez linków pobrania – pełna kopia, potem zmiany w obie strony bez kopii -telefon-', async () => {
    drive.personal = true
    const engine = await engineFor()
    await engine.pull()
    expect(mirrorFiles()).toEqual(['.presence/DOM-PC.json', 'fi.json', REC])
    expect(local('fi.json')).toBe('{"settings":{}}')
    drive.put(`${FOLDER}/${REC}`, record('b'))
    await engine.pull()
    expect(local(REC)).toBe(record('b'))
    await vfs.writeFile(absOf(REC), record('c'))
    await engine.push()
    await engine.pull()
    expect(drive.read(`${FOLDER}/${REC}`)).toBe(record('c'))
    expect(mirrorFiles().filter((f) => f.includes('-telefon-'))).toEqual([])
    expect(vfs.dirtyEntries()).toEqual([])
  })

  it('folder danych wybrany z id wielkimi literami (element), delta mówi małymi: ten sam folder', async () => {
    drive.personal = true
    rootId = rootId.toUpperCase()
    await (await engineFor()).pull()
    expect(mirrorFiles()).toEqual(['.presence/DOM-PC.json', 'fi.json', REC])
  })

  it('stan zapisany przed 1.22.0 (identyfikatory jak przyszły): link delty skasowany, zmiany, przeniesienia i usunięcia dalej trafiają', async () => {
    drive.put(`${FOLDER}/transactions/2026/a.json`, '{}')
    await (await engineFor()).pull()
    // The ids the old version kept as they came (the item's upper case) – a form the new one never gives.
    const folders = await state.loadFolders()
    await state.saveFolders(
      folders.map((f) => ({ ...f, id: f.id.toUpperCase(), parentId: f.parentId && f.parentId.toUpperCase() })),
      folders.map((f) => f.id)
    )
    for (const e of vfs.entriesUnder(MIRROR)) if (e.meta) await vfs.setMeta(e.path, { ...e.meta, id: e.meta.id.toUpperCase() })
    expect(await state.get('deltaLink')).toBeTruthy()
    drive.personal = true
    const engine = await engineFor()
    expect(await state.get('deltaLink')).toBeUndefined()
    expect((await state.loadFolders()).every((f) => f.id === idOf(f.id) && (f.parentId == null || f.parentId === idOf(f.parentId)))).toBe(true)
    drive.put(`${FOLDER}/transactions/2026/a.json`, '{"b":1}')
    drive.rename(`${FOLDER}/${REC}`, `${FOLDER}/${REC2}`)
    drive.remove(`${FOLDER}/.presence/DOM-PC.json`)
    await engine.pull()
    expect(local('transactions/2026/a.json')).toBe('{"b":1}')
    expect(local(REC2)).toBe(record('a'))
    expect(local(REC)).toBeNull()
    expect(local('.presence/DOM-PC.json')).toBeNull()
  })

  it('znacznik wersji OneDrive Personal (a + base64 „id.wersja”): ten sam przy innej wielkości liter id; inna wersja – inny', () => {
    const tag = (text: string) => `a${btoa(text)}`
    expect(sameTag(tag('D4648F06C91D9D3D!54927.3'), tag('d4648f06c91d9d3d!54927.3'))).toBe(true)
    expect(sameTag(tag('D4648F06C91D9D3D!54927.3'), tag('d4648f06c91d9d3d!54927.4'))).toBe(false)
    expect(sameTag(tag('t:0D4648F06C91D9D3!12.637'), tag('t:0d4648f06c91d9d3!12.637'))).toBe(true)
    expect(sameTag('"c:{AC2EB2D3-11AA-4F00-9B1C-0123456789AB},5"', '"c:{ac2eb2d3-11aa-4f00-9b1c-0123456789ab},5"')).toBe(true)
    expect(sameTag('"{ITEM-1},2"', '"{item-1},2"')).toBe(false)
    expect(idOf('D4648F06C91D9D3D!123')).toBe(idOf('d4648f06c91d9d3d!123'))
  })

  it('plik przeniesiony poza folder danych (Personal milczy): znika najpóźniej przy dobowej pełnej liście', async () => {
    drive.personal = true
    const engine = await engineFor()
    await engine.pull()
    drive.rename(`${FOLDER}/${REC}`, `Inne/${REC}`)
    await engine.pull()
    // The delta of Personal said nothing: the file still here.
    expect(local(REC)).toBe(record('a'))
    now = new Date(now.getTime() + FULL_EVERY_MS)
    await engine.pull()
    expect(local(REC)).toBeNull()
    expect(mirrorFiles()).toEqual(['.presence/DOM-PC.json', 'fi.json'])
  })

  it('kontrola: konto firmowe zgłasza plik wyniesiony z folderu jako usunięty – znika od razu', async () => {
    const engine = await engineFor()
    await engine.pull()
    drive.rename(`${FOLDER}/${REC}`, `Inne/${REC}`)
    await engine.pull()
    expect(local(REC)).toBeNull()
  })

  it('strona delty bez listy: przebieg staje, nic nie znika z kopii', async () => {
    await (await engineFor()).pull()
    const before = mirrorFiles()
    const empty: Http = async (req) => (/\/delta$/.test(new URL(req.url).pathname) ? { status: 200, headers: { 'content-type': 'application/json' }, json: {} } : drive.http(req))
    await state.set('deltaLink', undefined)
    await expect((await engineFor(empty)).pull()).rejects.toMatchObject({ code: 'badDelta' })
    expect(mirrorFiles()).toEqual(before)
  })
})

describe('T573 (RD P-34): ten sam element dwa razy w delcie', () => {
  /** The incremental delta: before the last occurrence of `name` – its earlier form under the name `was` (another eTag). */
  const repeatEarlier =
    (name: string, was: string): Http =>
    async (req) => {
      const res = await drive.http(req)
      const url = new URL(req.url)
      if (!/\/delta$/.test(url.pathname) || !url.searchParams.get('token') || url.searchParams.get('token') === 'latest-full') return res
      const j = res.json as { value?: Array<Record<string, unknown>> } | undefined
      const at = j?.value?.findIndex((v) => v.name === name) ?? -1
      if (j?.value && at >= 0) {
        const last = j.value[at]!
        j.value.splice(at, 0, { ...last, name: was, eTag: `${String(last.eTag)}-earlier` })
      }
      return res
    }

  it('zmieniony i przemianowany (wcześniejsze wystąpienie pod starą nazwą): jeden plik pod ostatnią ścieżką, także po pełnej liście', async () => {
    const engine = await engineFor(repeatEarlier('g2.json', 'g1.json'))
    await engine.pull()
    drive.put(`${FOLDER}/${REC}`, record('b'))
    drive.rename(`${FOLDER}/${REC}`, `${FOLDER}/${REC2}`)
    await engine.pull()
    expect(local(REC2)).toBe(record('b'))
    expect(mirrorFiles().filter((f) => f.startsWith('goals/'))).toEqual([REC2])
    drive.expireBefore = Number.MAX_SAFE_INTEGER
    await engine.pull()
    expect(mirrorFiles().filter((f) => f.startsWith('goals/'))).toEqual([REC2])
  })
})

describe('T573: plik, którego OneDrive nie dał pobrać', () => {
  /** The content of the items matching `refuse` is refused: no download link and its `/content` redirect refused (CORS). */
  function refusing(refuse: () => string | null): Http {
    return async (req: HttpRequest): Promise<HttpResponse> => {
      const id = refuse()
      const u = new URL(req.url)
      if (id && u.pathname.toLowerCase().includes(`/__download/${id.toLowerCase()}`)) return { status: 404, headers: { 'content-type': 'application/json' }, json: { error: { code: 'itemNotFound' } } }
      if (id && u.pathname.toLowerCase().endsWith(`/me/drive/items/${id.toLowerCase()}`)) {
        const res = await drive.http(req)
        const json = { ...(res.json as Record<string, unknown>) }
        delete json['@microsoft.graph.downloadUrl']
        return { ...res, json }
      }
      if (id && u.pathname.toLowerCase().endsWith(`/me/drive/items/${id.toLowerCase()}/content`)) throw new (await import('../../src/mobile/sync/http')).NetworkError('Load failed')
      return drive.http(req)
    }
  }

  it('element bez linku pobrania także w pełnym odczycie: treść przez /items/{id}/content', async () => {
    drive.personal = true
    const noLinks: Http = async (req) => {
      const res = await drive.http(req)
      if (!/\/me\/drive\/items\/[^/]+$/i.test(new URL(req.url).pathname) || !res.json) return res
      const json = { ...(res.json as Record<string, unknown>) }
      delete json['@microsoft.graph.downloadUrl']
      return { ...res, json }
    }
    const res = await (await engineFor(noLinks)).pull()
    expect(res.failed).toEqual([])
    expect(local('fi.json')).toBe('{"settings":{}}')
    expect(local(REC)).toBe(record('a'))
  })

  it('zmiana z komputera, której treści OneDrive nie daje: plik zostaje w starej wersji (nie „usunięty”), zgłoszony, przychodzi w następnym pobraniu', async () => {
    const id = drive.find(`${FOLDER}/${REC}`)!.id
    let refused: string | null = null
    const engine = await engineFor(refusing(() => refused))
    await engine.pull()
    drive.put(`${FOLDER}/${REC}`, record('komputer'))
    refused = id
    const res = await engine.pull()
    expect(res.failed).toEqual([{ rel: REC, message: 'OneDrive nie podał treści pliku' }])
    expect(local(REC)).toBe(record('a'))
    // The delta does not bring it again (it did not change since) – asked for all the same.
    refused = null
    const again = await engine.pull()
    expect(again.failed).toEqual([])
    expect(local(REC)).toBe(record('komputer'))
  })

  it('pierwsza kopia: plik bez treści nie jest pomijany na zawsze – następny przebieg go dociąga', async () => {
    drive.personal = true
    const id = drive.find(`${FOLDER}/fi.json`)!.id
    let refused: string | null = id
    const engine = await engineFor(refusing(() => refused))
    const res = await engine.pull()
    expect(res.failed.map((f) => f.rel)).toEqual(['fi.json'])
    expect(mirrorFiles()).toEqual(['.presence/DOM-PC.json', REC])
    refused = null
    await engine.pull()
    expect(mirrorFiles()).toEqual(['.presence/DOM-PC.json', 'fi.json', REC])
  })

  it('plik zastąpiony nowym elementem, którego treści OneDrive nie daje: stary zostaje do czasu nowego', async () => {
    let refused: string | null = null
    const engine = await engineFor(refusing(() => refused))
    await engine.pull()
    drive.remove(`${FOLDER}/${REC}`)
    const fresh = drive.put(`${FOLDER}/${REC}`, record('nowy'))
    refused = fresh.id
    await engine.pull()
    expect(local(REC)).toBe(record('a'))
    refused = null
    await engine.pull()
    expect(local(REC)).toBe(record('nowy'))
  })
})
