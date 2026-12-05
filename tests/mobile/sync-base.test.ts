// adapted from RegulatedDay tests/mobile/sync-base.test.ts, sync-copy-race.test.ts @ eb54cd3
// T572 (RD P-2): the phone knows its own upload whose answer was lost (`sent`) and the content its change was made on
// (`base`) – neither is another device's change: no false copy `-telefon-`, the newest change goes up; a removal after a lost
// answer does not bring the record back. RD P-10: the copy and OneDrive's version are laid in memory in one turn.
import { beforeEach, describe, expect, it } from 'vitest'
import { useVfs } from '../../src/mobile/node/fs'
import { MemoryPersistence, Vfs, type StoredEntry } from '../../src/mobile/vfs/vfs'
import { MemorySyncPersistence } from '../../src/mobile/sync/state'
import { GraphClient } from '../../src/mobile/sync/graph'
import { NetworkError, type Http } from '../../src/mobile/sync/http'
import { MIRROR, SyncEngine, absOf } from '../../src/mobile/sync/engine'
import { FakeDrive } from './fakeGraph'

const FOLDER = 'FinancialIntel'
const REC = 'goals/g1.json'
const NOW = new Date('2026-10-21T10:15:00.000Z')
const dec = new TextDecoder()
const synced = (p: string) => p.startsWith(`${MIRROR}/`)

let drive: FakeDrive
let persistence: MemoryPersistence
let vfs: Vfs
let state: MemorySyncPersistence
let rootId: string

const engineFor = async (http?: Http): Promise<SyncEngine> => {
  const graph = new GraphClient({ http: http ?? drive.http, token: async () => drive.token, renew: async () => false, base: drive.base, sleep: async () => undefined })
  const engine = new SyncEngine({ vfs, graph, state, rootId, now: () => NOW })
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

const record = (note: string, id = 'g1') => `${JSON.stringify({ id, name: note })}\n`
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
  drive = new FakeDrive()
  drive.put(`${FOLDER}/fi.json`, '{"settings":{}}')
  drive.put(`${FOLDER}/${REC}`, record('a'))
  persistence = new MemoryPersistence()
  vfs = new Vfs(persistence, { synced })
  await vfs.load()
  useVfs(vfs)
  state = new MemorySyncPersistence()
  rootId = drive.find(FOLDER)!.id
})

describe('T572 (RD P-2): własne wysłanie i treść bazowa rekordu', () => {
  it('PUT doszedł, odpowiedź zginęła, druga zmiana przed pobraniem: bez kopii, na OneDrive najnowsza wersja telefonu', async () => {
    await (await engineFor()).pull()
    await vfs.writeFile(absOf(REC), record('telefon 1'))
    await expect((await lossy('g1.json')).push()).rejects.toBeInstanceOf(NetworkError)
    expect(drive.read(`${FOLDER}/${REC}`)).toBe(record('telefon 1'))
    // Still offline: the user goes on editing the same record.
    await vfs.writeFile(absOf(REC), record('telefon 2'))
    // Back online: the scheduler's run – pull, then push.
    const engine = await engineFor()
    const pulled = await engine.pull()
    const pushed = await engine.push()
    expect([...pulled.copies, ...pushed.copies]).toEqual([])
    expect(local(REC)).toBe(record('telefon 2'))
    expect(drive.read(`${FOLDER}/${REC}`)).toBe(record('telefon 2'))
    expect(mirrorFiles().filter((f) => f.includes('-telefon-'))).toEqual([])
  })

  it('jak wyżej, ale od razu wysłanie (zejście w tło – 412 na starym znaczniku): bez kopii, jedna runda wystarcza', async () => {
    await (await engineFor()).pull()
    await vfs.writeFile(absOf(REC), record('telefon 1'))
    await expect((await lossy('g1.json')).push()).rejects.toBeInstanceOf(NetworkError)
    await vfs.writeFile(absOf(REC), record('telefon 2'))
    const engine = await engineFor()
    const pushed = await engine.push()
    expect(pushed.copies).toEqual([])
    expect(local(REC)).toBe(record('telefon 2'))
    expect(drive.read(`${FOLDER}/${REC}`)).toBe(record('telefon 2'))
    expect(engine.pending()).toBe(0)
  })

  it('kontrola: komputer zmienił rekord po wysłaniu telefonu – kopia telefonu obok, wersja komputera zostaje', async () => {
    await (await engineFor()).pull()
    await vfs.writeFile(absOf(REC), record('telefon 1'))
    await expect((await lossy('g1.json')).push()).rejects.toBeInstanceOf(NetworkError)
    await vfs.writeFile(absOf(REC), record('telefon 2'))
    drive.put(`${FOLDER}/${REC}`, record('komputer'))
    const engine = await engineFor()
    const pulled = await engine.pull()
    expect(pulled.copies).toEqual(['goals/g1-telefon-20261021T101500Z.json'])
    expect(local(REC)).toBe(record('komputer'))
  })

  it('OneDrive Personal: komputer zapisuje między listą delty a pobraniem, telefon zmienia pobraną treść: bez kopii', async () => {
    drive.personal = true
    await (await engineFor()).pull()
    let raced = false
    const id = drive.find(`${FOLDER}/${REC}`)!.id.toLowerCase()
    const engine = await engineFor(async (req) => {
      const u = new URL(req.url)
      // The item read for its link (the delta of Personal has none): the computer saves just before it is read.
      if (!raced && req.method === 'GET' && u.pathname.toLowerCase().endsWith(`/me/drive/items/${id}`)) {
        raced = true
        drive.put(`${FOLDER}/${REC}`, record('komputer 2'))
      }
      return drive.http(req)
    })
    drive.put(`${FOLDER}/${REC}`, record('komputer 1'))
    await engine.pull()
    expect(raced).toBe(true)
    expect(local(REC)).toBe(record('komputer 2'))
    // The phone edits exactly the content it has from OneDrive.
    await vfs.writeFile(absOf(REC), record('telefon na komputer 2'))
    const pulled = await engine.pull()
    const pushed = await engine.push()
    expect([...pulled.copies, ...pushed.copies]).toEqual([])
    expect(drive.read(`${FOLDER}/${REC}`)).toBe(record('telefon na komputer 2'))
  })
})

describe('T572 (RD P-2): usunięcie po zgubionej odpowiedzi wysłania', () => {
  async function removedAfterLostAnswer(): Promise<void> {
    await (await engineFor()).pull()
    await vfs.writeFile(absOf(REC), record('telefon 1'))
    await expect((await lossy('g1.json')).push()).rejects.toBeInstanceOf(NetworkError)
    expect(drive.read(`${FOLDER}/${REC}`)).toBe(record('telefon 1'))
    await vfs.rm(absOf(REC))
  }

  it('pobranie, potem wysłanie: rekord nie wraca – usunięcie idzie na wersję, którą wysłał telefon', async () => {
    await removedAfterLostAnswer()
    const engine = await engineFor()
    const pulled = await engine.pull()
    expect(local(REC)).toBeNull()
    const pushed = await engine.push()
    expect([...pulled.copies, ...pushed.copies]).toEqual([])
    expect(drive.read(`${FOLDER}/${REC}`)).toBeNull()
    expect(engine.pending()).toBe(0)
  })

  it('od razu wysłanie (412 na starym znaczniku): rekord nie wraca – usunięcie powtórzone na wersji telefonu', async () => {
    await removedAfterLostAnswer()
    const engine = await engineFor()
    await engine.push()
    expect(drive.read(`${FOLDER}/${REC}`)).toBeNull()
    expect(local(REC)).toBeNull()
    expect(engine.pending()).toBe(0)
  })

  it('kontrola: komputer zmienił rekord po wysłaniu telefonu – usunięcie z telefonu nie kasuje jego wersji (wraca)', async () => {
    await removedAfterLostAnswer()
    drive.put(`${FOLDER}/${REC}`, record('komputer'))
    const engine = await engineFor()
    await engine.push()
    expect(drive.read(`${FOLDER}/${REC}`)).toBe(record('komputer'))
    expect(local(REC)).toBe(record('komputer'))
  })
})

describe('T572 (RD P-2): nowy rekord telefonu – pierwsze wysłanie doszło, odpowiedź zginęła', () => {
  const R2 = 'goals/g2.json'
  const fresh = (note: string) => record(note, 'g2')

  async function createdWithLostAnswer(): Promise<void> {
    await (await engineFor()).pull()
    await vfs.writeFile(absOf(R2), fresh('telefon 1'))
    await expect((await lossy('g2.json')).push()).rejects.toBeInstanceOf(NetworkError)
    expect(drive.read(`${FOLDER}/${R2}`)).toBe(fresh('telefon 1'))
  }

  it('druga zmiana przed pobraniem: bez kopii, na OneDrive najnowsza wersja telefonu', async () => {
    await createdWithLostAnswer()
    await vfs.writeFile(absOf(R2), fresh('telefon 2'))
    const engine = await engineFor()
    const pulled = await engine.pull()
    const pushed = await engine.push()
    expect([...pulled.copies, ...pushed.copies]).toEqual([])
    expect(local(R2)).toBe(fresh('telefon 2'))
    expect(drive.read(`${FOLDER}/${R2}`)).toBe(fresh('telefon 2'))
  })

  it('druga zmiana, od razu wysłanie (plik już jest – 409): bez kopii, na OneDrive najnowsza wersja telefonu', async () => {
    await createdWithLostAnswer()
    await vfs.writeFile(absOf(R2), fresh('telefon 2'))
    const engine = await engineFor()
    const pushed = await engine.push()
    expect(pushed.copies).toEqual([])
    expect(local(R2)).toBe(fresh('telefon 2'))
    expect(drive.read(`${FOLDER}/${R2}`)).toBe(fresh('telefon 2'))
    expect(engine.pending()).toBe(0)
  })

  it('usunięty tu przed pobraniem: nie wraca – usunięty też na OneDrive', async () => {
    await createdWithLostAnswer()
    await vfs.rm(absOf(R2))
    const engine = await engineFor()
    const pulled = await engine.pull()
    expect(local(R2)).toBeNull()
    const pushed = await engine.push()
    expect([...pulled.copies, ...pushed.copies]).toEqual([])
    expect(drive.read(`${FOLDER}/${R2}`)).toBeNull()
    expect(engine.pending()).toBe(0)
    await engine.pull()
    expect(local(R2)).toBeNull()
  })

  it('usunięty tu, od razu wysłanie: usunięty na OneDrive, nie wraca', async () => {
    await createdWithLostAnswer()
    await vfs.rm(absOf(R2))
    const engine = await engineFor()
    await engine.push()
    expect(drive.read(`${FOLDER}/${R2}`)).toBeNull()
    expect(engine.pending()).toBe(0)
    await engine.pull()
    expect(local(R2)).toBeNull()
  })

  it('kontrola: komputer zmienił nowy rekord po wysłaniu telefonu – usunięcie z telefonu go nie kasuje (wraca)', async () => {
    await createdWithLostAnswer()
    await vfs.rm(absOf(R2))
    drive.put(`${FOLDER}/${R2}`, fresh('komputer'))
    const engine = await engineFor()
    await engine.push()
    expect(drive.read(`${FOLDER}/${R2}`)).toBe(fresh('komputer'))
    expect(local(R2)).toBe(fresh('komputer'))
  })
})

describe('RD P-10: zmiana telefonu w przerwie zapisu kopii -telefon- nie ginie', () => {
  it('pobranie, konflikt rekordu: „telefon 2” zapisany w czasie zapisu kopii zostaje w lustrze', async () => {
    const engine = await engineFor()
    await engine.pull()
    await vfs.writeFile(absOf(REC), record('telefon 1'))
    drive.put(`${FOLDER}/${REC}`, record('komputer'))
    // While IndexedDB keeps the copy, the data store writes the record again.
    let fired = false
    const write = persistence.write.bind(persistence)
    persistence.write = async (puts: readonly StoredEntry[], deletes: readonly string[]) => {
      if (!fired && puts.some((p) => p.path.includes('-telefon-'))) {
        fired = true
        // Its memory at once (its own IndexedDB write waits for this one – never awaited here).
        await new Promise<void>((r) =>
          setTimeout(() => {
            void vfs.writeFile(absOf(REC), record('telefon 2'))
            r()
          }, 0)
        )
      }
      return write(puts, deletes)
    }
    const res = await engine.pull()
    expect(fired).toBe(true)
    expect(res.copies).toEqual(['goals/g1-telefon-20261021T101500Z.json'])
    expect(vfs.files().some((p) => vfs.get(p)!.data && dec.decode(vfs.get(p)!.data!) === record('telefon 2'))).toBe(true)
  })
})
