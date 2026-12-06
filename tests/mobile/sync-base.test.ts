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
import { sha1Hex } from '../../src/mobile/node/crypto'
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

const engineFor = async (http?: Http, sleep: (ms: number) => Promise<void> = async () => undefined): Promise<SyncEngine> => {
  const graph = new GraphClient({ http: http ?? drive.http, token: async () => drive.token, renew: async () => false, base: drive.base, sleep })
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

describe('T637 (przegląd 1.24.0 T-1 = S-3): wysłanie zapisane na OneDrive, odpowiedź 5xx, ponowienie w kliencie', () => {
  /** The client waits before it tries the upload again: `meanwhile` runs in the first wait (the user edits, a computer saves). */
  const waiting = (meanwhile: () => Promise<unknown>) => {
    const slept: number[] = []
    return {
      slept,
      sleep: async (ms: number) => {
        slept.push(ms)
        if (slept.length === 1) await meanwhile()
      }
    }
  }
  const copiesAnywhere = () => [...mirrorFiles(), ...drive.files(FOLDER)].filter((f) => f.includes('-telefon-'))

  it('504 po zapisie, ponowienie dostaje 412; poprawka tego rekordu w czasie czekania: bez kopii, na OneDrive najnowsza wersja', async () => {
    await (await engineFor()).pull()
    await vfs.writeFile(absOf(REC), record('telefon 1'))
    drive.failAfter(/^PUT .*goals\/g1\.json/, 504)
    const w = waiting(() => vfs.writeFile(absOf(REC), record('telefon 2')))
    const engine = await engineFor(undefined, w.sleep)
    const pushed = await engine.push()
    expect(w.slept.length).toBeGreaterThan(0)
    expect(pushed.copies).toEqual([])
    expect(pushed.failed).toEqual([])
    expect(local(REC)).toBe(record('telefon 2'))
    expect(drive.read(`${FOLDER}/${REC}`)).toBe(record('telefon 2'))
    expect(engine.pending()).toBe(0)
    // The next run has nothing to say either.
    const pulled = await engine.pull()
    expect(pulled.copies).toEqual([])
    expect(copiesAnywhere()).toEqual([])
  })

  it('503 z Retry-After po zapisie (S-3): to samo – czeka, ile każe OneDrive, bez kopii', async () => {
    await (await engineFor()).pull()
    await vfs.writeFile(absOf(REC), record('telefon 1'))
    drive.failAfter(/^PUT .*goals\/g1\.json/, 503, 1, 5)
    const w = waiting(() => vfs.writeFile(absOf(REC), record('telefon 2')))
    const engine = await engineFor(undefined, w.sleep)
    const pushed = await engine.push()
    expect(w.slept[0]).toBe(5000)
    expect(pushed.copies).toEqual([])
    expect(drive.read(`${FOLDER}/${REC}`)).toBe(record('telefon 2'))
    expect(local(REC)).toBe(record('telefon 2'))
    expect(copiesAnywhere()).toEqual([])
  })

  it('nowy rekord telefonu: pierwsze wysłanie zapisane, odpowiedź 502, ponowienie dostaje 409; poprawka w czasie czekania: bez kopii', async () => {
    const R2 = 'goals/g2.json'
    await (await engineFor()).pull()
    await vfs.writeFile(absOf(R2), record('telefon 1', 'g2'))
    drive.failAfter(/^PUT .*goals\/g2\.json/, 502)
    const w = waiting(() => vfs.writeFile(absOf(R2), record('telefon 2', 'g2')))
    const engine = await engineFor(undefined, w.sleep)
    const pushed = await engine.push()
    expect(pushed.copies).toEqual([])
    expect(local(R2)).toBe(record('telefon 2', 'g2'))
    expect(drive.read(`${FOLDER}/${R2}`)).toBe(record('telefon 2', 'g2'))
    expect(engine.pending()).toBe(0)
    expect(copiesAnywhere()).toEqual([])
  })

  it('ponowione wysłanie odrzucone, a odczyt wersji z OneDrive przerwany: skrót pierwszego zostaje – następny przebieg bez kopii', async () => {
    await (await engineFor()).pull()
    await vfs.writeFile(absOf(REC), record('telefon 1'))
    drive.failAfter(/^PUT .*goals\/g1\.json/, 504)
    const w = waiting(() => vfs.writeFile(absOf(REC), record('telefon 2')))
    let cut = false
    const engine = await engineFor(async (req) => {
      if (!cut && req.method === 'GET' && req.url.includes('g1.json')) {
        cut = true
        throw new NetworkError('przerwane')
      }
      return drive.http(req)
    }, w.sleep)
    await expect(engine.push()).rejects.toBeInstanceOf(NetworkError)
    expect(vfs.get(absOf(REC))!.sent).toContain(sha1Hex(new TextEncoder().encode(record('telefon 1'))))
    const next = await engineFor()
    const pushed = await next.push()
    expect(pushed.copies).toEqual([])
    expect(drive.read(`${FOLDER}/${REC}`)).toBe(record('telefon 2'))
    expect(copiesAnywhere()).toEqual([])
  })

  it('kontrola: bez poprawki w czasie czekania – wysłane, nic nie czeka, bez kopii', async () => {
    await (await engineFor()).pull()
    await vfs.writeFile(absOf(REC), record('telefon 1'))
    drive.failAfter(/^PUT .*goals\/g1\.json/, 504)
    const engine = await engineFor()
    const pushed = await engine.push()
    expect(pushed.copies).toEqual([])
    expect(drive.read(`${FOLDER}/${REC}`)).toBe(record('telefon 1'))
    expect(engine.pending()).toBe(0)
  })

  it('kontrola: komputer zapisał rekord w czasie czekania – wersja komputera zostaje, telefonu obok jako kopia', async () => {
    await (await engineFor()).pull()
    await vfs.writeFile(absOf(REC), record('telefon 1'))
    drive.failAfter(/^PUT .*goals\/g1\.json/, 504)
    const w = waiting(async () => drive.put(`${FOLDER}/${REC}`, record('komputer')))
    const engine = await engineFor(undefined, w.sleep)
    const pushed = await engine.push()
    expect(pushed.copies).toEqual(['goals/g1-telefon-20261021T101500Z.json'])
    expect(local(REC)).toBe(record('komputer'))
    expect(local('goals/g1-telefon-20261021T101500Z.json')).toBe(record('telefon 1'))
    expect(drive.read(`${FOLDER}/${REC}`)).toBe(record('komputer'))
  })

  it('kontrola: usunięcie zapisane, odpowiedź 504, ponowienie dostaje 404 – usunięty, nie wraca', async () => {
    const engine = await engineFor()
    await engine.pull()
    await vfs.rm(absOf(REC))
    drive.failAfter(/^DELETE /, 504)
    await engine.push()
    expect(drive.read(`${FOLDER}/${REC}`)).toBeNull()
    expect(engine.pending()).toBe(0)
    await engine.pull()
    expect(local(REC)).toBeNull()
  })
})

describe('T639 (przegląd 1.24.0 S-7): kopia sprzed 1.22.0 bez skrótu `base`', () => {
  /** The item's eTag changes, its content (cTag) does not – a rename on OneDrive there and back. */
  const renameThereAndBack = (): void => {
    drive.rename(`${FOLDER}/${REC}`, `${FOLDER}/goals/g1x.json`)
    drive.rename(`${FOLDER}/goals/g1x.json`, `${FOLDER}/${REC}`)
  }
  /** The mirror as a build before 1.22.0 kept it: the content and the item, no hash of the content. */
  const beforeBases = async (): Promise<void> => {
    await (await engineFor()).pull()
    for (const rel of [REC, 'fi.json']) {
      const e = vfs.get(absOf(rel))!
      await vfs.applyRemote(absOf(rel), e.data!, e.meta!)
      expect(vfs.get(absOf(rel))!.base ?? null).toBeNull()
    }
  }

  it('po starcie nowej wersji: usunięcie z telefonu dochodzi mimo zmiany samego eTag na OneDrive', async () => {
    await beforeBases()
    const engine = await engineFor()
    renameThereAndBack()
    await vfs.rm(absOf(REC))
    await engine.push()
    expect(drive.read(`${FOLDER}/${REC}`)).toBeNull()
    expect(local(REC)).toBeNull()
    expect(engine.pending()).toBe(0)
  })

  it('po starcie nowej wersji: zmiana z telefonu po zmianie samego eTag – bez kopii, na OneDrive wersja telefonu', async () => {
    await beforeBases()
    const engine = await engineFor()
    renameThereAndBack()
    await vfs.writeFile(absOf(REC), record('telefon'))
    const pushed = await engine.push()
    expect(pushed.copies).toEqual([])
    expect(drive.read(`${FOLDER}/${REC}`)).toBe(record('telefon'))
    expect(mirrorFiles().filter((f) => f.includes('-telefon-'))).toEqual([])
  })

  it('skrót liczony raz, tylko dla niezmienionych plików danych, i zapisany (następny start go ma)', async () => {
    await beforeBases()
    // A change made before the update: its base is OneDrive's content, not known here – none made up.
    await vfs.writeFile(absOf('fi.json'), '{"settings":{"zmiana":1}}')
    await vfs.mkdir(absOf('.presence'), { recursive: true })
    await vfs.applyRemote(absOf('.presence/DOM-PC.json'), new TextEncoder().encode('{}'), { id: 'p1', eTag: 'e', cTag: null })
    await engineFor()
    expect(vfs.get(absOf(REC))!.base).toBe(sha1Hex(vfs.get(absOf(REC))!.data!))
    expect(vfs.get(absOf('fi.json'))!.base ?? null).toBeNull()
    expect(vfs.get(absOf('.presence/DOM-PC.json'))!.base ?? null).toBeNull()
    await vfs.flushed()
    const again = new Vfs(persistence, { synced })
    await again.load()
    expect(again.get(absOf(REC))!.base).toBe(sha1Hex(again.get(absOf(REC))!.data!))
  })
})
