// The phone's sync with OneDrive (T306, IP0.1, IP0.5): the first copy of the folder, the computers' changes in, the
// phone's changes out with the version they replace, conflicts kept as copies, folders, links and failures.
import { beforeEach, describe, expect, it } from 'vitest'
import { DataStore } from '../../src/main/datastore/store'
import { useVfs } from '../../src/mobile/node/fs'
import { MemoryPersistence, Vfs } from '../../src/mobile/vfs/vfs'
import { MemorySyncPersistence } from '../../src/mobile/sync/state'
import { GraphClient } from '../../src/mobile/sync/graph'
import { NetworkError, type Http } from '../../src/mobile/sync/http'
import { MIRROR, RootGoneError, SETTINGS_GONE_MS, SettingsGoneError, SyncEngine, mirrored, settingsWaitingIn } from '../../src/mobile/sync/engine'
import { SyncScheduler } from '../../src/mobile/sync/scheduler'
import type { ChangeSet } from '@shared/api'
import { dockingIdOf, walletOperationId } from '@shared/calc/undock'
import { createDefaultSettings } from '@shared/defaults'
import { answerId, newId } from '@shared/ids'
import { detectConflictName, recordRelPath } from '@shared/paths'
import { serializeRecord } from '@shared/records'
import { MBANK_ACCOUNT_ID, SCHEMA_VERSION, dockingSchema, goalSchema, monthPlanSchema, transactionSchema, type Goal, type Transaction } from '@shared/schema'
import { FakeDrive } from './fakeGraph'

const CREATED = '2026-01-01T00:00:00.000Z'
const FOLDER = 'FinancialIntel'
const dec = new TextDecoder()

function tx(over: Partial<Transaction> = {}): Transaction {
  return transactionSchema.parse({ schemaVersion: SCHEMA_VERSION, id: newId(), createdAt: CREATED, updatedAt: CREATED, updatedBy: 'DOM-PC', date: '2026-03-16', accountId: MBANK_ACCOUNT_ID, amount: -4599, note: '', ...over })
}

function goal(over: Partial<Goal> = {}): Goal {
  return goalSchema.parse({ schemaVersion: SCHEMA_VERSION, id: newId(), createdAt: CREATED, updatedAt: CREATED, name: 'Wakacje', target: 500000, ...over })
}

interface Setup {
  drive: FakeDrive
  vfs: Vfs
  persistence: MemoryPersistence
  state: MemorySyncPersistence
  engine: SyncEngine
  rootId: string
  t: Transaction
  slept: number[]
  renewals: number
}

let s: Setup

async function engineFor(o: Pick<Setup, 'drive' | 'vfs' | 'state' | 'rootId'>, apply?: (rels: string[], write: () => Promise<void>) => Promise<void>, hooks: { slept: number[]; renew?: () => Promise<boolean>; now?: () => Date } = { slept: [] }) {
  const graph = new GraphClient({ http: o.drive.http, token: async () => o.drive.token, renew: hooks.renew ?? (async () => false), base: o.drive.base, sleep: async (ms) => void hooks.slept.push(ms) })
  const engine = new SyncEngine({ vfs: o.vfs, graph, state: o.state, rootId: o.rootId, apply, now: hooks.now ?? (() => new Date('2026-10-21T10:15:00.000Z')) })
  await engine.init()
  return engine
}

beforeEach(async () => {
  const drive = new FakeDrive()
  const t = tx()
  drive.put(`${FOLDER}/fi.json`, serializeRecord('fi', createDefaultSettings(CREATED)))
  drive.put(`${FOLDER}/${recordRelPath('transactions', t)}`, serializeRecord('transactions', t))
  drive.put(`${FOLDER}/.history/transactions/${t.id}/20260101T000000Z_edit_ab.json`, '{}')
  drive.put(`${FOLDER}/backups/daily/2026-10-20.zip`, 'zip')
  drive.put(`${FOLDER}/.presence/DOM-PC.json`, JSON.stringify({ machine: 'DOM-PC', lastSeen: '2026-10-21T10:00:00.000Z', activeAt: '2026-10-21T10:00:00.000Z' }))
  drive.put(`${FOLDER}/transactions/2026/.2026-03-16_X.json.tmp-1a2b`, 'half')
  drive.put('Inne/plik.json', '{}')
  const persistence = new MemoryPersistence()
  const vfs = new Vfs(persistence, { synced: (p) => p.startsWith(`${MIRROR}/`) })
  await vfs.load()
  useVfs(vfs)
  const state = new MemorySyncPersistence()
  const rootId = drive.find(FOLDER)!.id
  const slept: number[] = []
  s = { drive, vfs, persistence, state, rootId, t, slept, renewals: 0, engine: undefined as unknown as SyncEngine }
  s.engine = await engineFor(s, undefined, { slept, renew: async () => (s.renewals++, true) })
})

const local = (rel: string) => {
  const e = s.vfs.get(`${MIRROR}/${rel}`)
  return e?.data ? dec.decode(e.data) : null
}
const mirrorFiles = () =>
  s.vfs
    .files()
    .map((p) => p.slice(MIRROR.length + 1))
    .sort()

describe('telefon: pierwsza kopia folderu z OneDrive', () => {
  it('tylko dane folderu i obecność komputerów – bez historii wersji, kopii zapasowych i plików tymczasowych', async () => {
    const progress: Array<[number, number]> = []
    const res = await s.engine.pull((done, total) => progress.push([done, total]))
    expect(mirrorFiles()).toEqual(['.presence/DOM-PC.json', 'fi.json', recordRelPath('transactions', s.t)])
    expect(res.changed.sort()).toEqual(mirrorFiles())
    expect(progress.at(-1)).toEqual([3, 3])
    expect(local(recordRelPath('transactions', s.t))).toBe(s.drive.read(`${FOLDER}/${recordRelPath('transactions', s.t)}`))
    expect(s.vfs.dirtyEntries()).toEqual([])
    // The data store of the computers opens it as it is.
    const snap = await new DataStore(MIRROR, { machineName: 'iPhone' }).open()
    expect(snap.records.transactions.map((e) => e.record.id)).toEqual([s.t.id])
    expect(snap.fi.settings.shipName).toBe('Flagowiec')
  })

  it('wybór plików: dane, ustawienia i obecność tak; historia, kopie, ukryte i nie-JSON nie', () => {
    expect(mirrored('fi.json')).toBe(true)
    expect(mirrored('transactions/2026/2026-03-16_X.json')).toBe(true)
    expect(mirrored('.presence/DOM-PC.json')).toBe(true)
    expect(mirrored('.history/transactions/X/a.json')).toBe(false)
    expect(mirrored('backups/daily/a.json')).toBe(false)
    expect(mirrored('transactions/2026/.a.json.tmp-12')).toBe(false)
    expect(mirrored('transactions/.ukryty/a.json')).toBe(false)
    expect(mirrored('notatki.txt')).toBe(false)
  })

  it('strony delty i kolejność (dziecko przed nowym rodzicem) nie mają znaczenia', async () => {
    s.drive.pageSize = 2
    await s.engine.pull()
    s.drive.reverseDelta = true
    const later = tx({ date: '2027-01-05' })
    s.drive.put(`${FOLDER}/${recordRelPath('transactions', later)}`, serializeRecord('transactions', later))
    const res = await s.engine.pull()
    expect(res.changed).toEqual([recordRelPath('transactions', later)])
    expect(local(recordRelPath('transactions', later))).not.toBeNull()
  })
})

describe('telefon: zmiany z komputera', () => {
  it('nowy, zmieniony i usunięty plik; bez zmian nic się nie pobiera', async () => {
    await s.engine.pull()
    const g = goal()
    s.drive.put(`${FOLDER}/goals/${g.id}.json`, serializeRecord('goals', g))
    const changed = { ...s.t, amount: -100, updatedAt: '2026-10-21T09:00:00.000Z' }
    s.drive.put(`${FOLDER}/${recordRelPath('transactions', s.t)}`, serializeRecord('transactions', changed))
    s.drive.remove(`${FOLDER}/.presence/DOM-PC.json`)
    const res = await s.engine.pull()
    expect(res.changed.sort()).toEqual(['.presence/DOM-PC.json', `goals/${g.id}.json`, recordRelPath('transactions', s.t)].sort())
    expect(JSON.parse(local(recordRelPath('transactions', s.t))!)).toMatchObject({ amount: -100 })
    expect(local('.presence/DOM-PC.json')).toBeNull()
    s.drive.log.length = 0
    expect((await s.engine.pull()).changed).toEqual([])
    expect(s.drive.log.filter((l) => l.includes('__download'))).toEqual([])
  })

  it('przeniesiony plik i przemianowany folder idą za swoim id', async () => {
    const g = goal()
    s.drive.put(`${FOLDER}/goals/${g.id}.json`, serializeRecord('goals', g))
    await s.engine.pull()
    s.drive.rename(`${FOLDER}/goals/${g.id}.json`, `${FOLDER}/goals/${g.id}-DOM-PC.json`)
    await s.engine.pull()
    expect(local(`goals/${g.id}.json`)).toBeNull()
    expect(local(`goals/${g.id}-DOM-PC.json`)).not.toBeNull()
    s.drive.rename(`${FOLDER}/transactions/2026`, `${FOLDER}/transactions/2025`)
    await s.engine.pull()
    const rel = recordRelPath('transactions', s.t)
    expect(local(rel)).toBeNull()
    expect(local(rel.replace('/2026/', '/2025/'))).not.toBeNull()
  })

  it('usunięty cały folder usuwa jego pliki (delta zgłasza tylko folder)', async () => {
    const g = goal()
    s.drive.put(`${FOLDER}/goals/${g.id}.json`, serializeRecord('goals', g))
    await s.engine.pull()
    s.drive.remove(`${FOLDER}/goals`)
    await s.engine.pull()
    expect(local(`goals/${g.id}.json`)).toBeNull()
  })

  it('przeterminowany link delty (410) – cały folder porównany od nowa, usunięte w międzyczasie znikają', async () => {
    await s.engine.pull()
    s.drive.remove(`${FOLDER}/${recordRelPath('transactions', s.t)}`)
    s.drive.expireBefore = Number.MAX_SAFE_INTEGER
    const res = await s.engine.pull()
    expect(res.changed).toContain(recordRelPath('transactions', s.t))
    expect(local(recordRelPath('transactions', s.t))).toBeNull()
    expect(local('fi.json')).not.toBeNull()
  })

  it('zmiany idą do magazynu danych w jego kolejce – okno dostaje zmianę z zewnątrz', async () => {
    await s.engine.pull()
    const store = new DataStore(MIRROR, { machineName: 'iPhone' })
    await store.open()
    const changes: ChangeSet[] = []
    const engine = await engineFor(s, async (rels, write) => {
      const c = await store.applyExternal(rels, write)
      if (c) changes.push(c)
    })
    const other = tx({ amount: -777 })
    s.drive.put(`${FOLDER}/${recordRelPath('transactions', other)}`, serializeRecord('transactions', other))
    await engine.pull()
    expect(changes.flatMap((c) => c.upserts.map((u) => u.entry.record.id))).toEqual([other.id])
    expect(changes[0]!.origin).toBe('external')
  })
})

describe('telefon: zmiany z telefonu na OneDrive', () => {
  it('nowa operacja idzie w całości, bez ponownego pobrania przy następnej delcie', async () => {
    await s.engine.pull()
    const store = new DataStore(MIRROR, { machineName: 'iPhone' })
    await store.open()
    const t = tx({ amount: -1234 })
    const { entry } = await store.saveRecord('transactions', t)
    expect(s.engine.pending()).toBe(1)
    const res = await s.engine.push()
    expect(res.sent).toBe(1)
    expect(s.drive.read(`${FOLDER}/${entry.relPath}`)).toBe(local(entry.relPath))
    expect(s.engine.pending()).toBe(0)
    s.drive.log.length = 0
    expect((await s.engine.pull()).changed).toEqual([])
    expect(s.drive.log.some((l) => l.includes('__download'))).toBe(false)
  })

  it('zmiana pliku zastępuje dokładnie wersję wczytaną (If-Match)', async () => {
    await s.engine.pull()
    const store = new DataStore(MIRROR, { machineName: 'iPhone' })
    await store.open()
    await store.saveRecord('transactions', { ...s.t, amount: -1 })
    await s.engine.push()
    expect(JSON.parse(s.drive.read(`${FOLDER}/${recordRelPath('transactions', s.t)}`)!)).toMatchObject({ amount: -1, updatedBy: 'iPhone' })
  })

  it('ta sama operacja zmieniona na komputerze i na telefonie: komputer zostaje, telefon obok jako kopia', async () => {
    await s.engine.pull()
    const store = new DataStore(MIRROR, { machineName: 'iPhone' })
    await store.open()
    const engine = await engineFor(s, async (rels, write) => void (await store.applyExternal(rels, write)))
    const rel = recordRelPath('transactions', s.t)
    await store.saveRecord('transactions', { ...s.t, amount: -2 })
    s.drive.put(`${FOLDER}/${rel}`, serializeRecord('transactions', { ...s.t, amount: -3, updatedAt: '2026-10-21T09:00:00.000Z' }))
    const first = await engine.push()
    expect(first.copies).toEqual([rel.replace(/\.json$/, '-telefon-20261021T101500Z.json')])
    expect(JSON.parse(local(rel)!)).toMatchObject({ amount: -3 })
    expect(JSON.parse(local(first.copies[0]!)!)).toMatchObject({ amount: -2 })
    await engine.push()
    expect(JSON.parse(s.drive.read(`${FOLDER}/${first.copies[0]!}`)!)).toMatchObject({ amount: -2 })
    expect(JSON.parse(s.drive.read(`${FOLDER}/${rel}`)!)).toMatchObject({ amount: -3 })
    // The data store shows the conflict: Synchronizacja on a computer decides.
    const snap = await store.snapshot()
    expect(snap.conflicts.map((c) => [c.canonical.relPath, c.source])).toEqual([[rel, 'zmiana z telefonu w tym samym czasie co na komputerze']])
  })

  it('zmiana na telefonie bez sieci, w tym czasie inna na komputerze: delta robi kopię, a ta sama treść kopii nie robi', async () => {
    await s.engine.pull()
    const store = new DataStore(MIRROR, { machineName: 'iPhone' })
    await store.open()
    const rel = recordRelPath('transactions', s.t)
    await store.saveRecord('transactions', { ...s.t, amount: -5 })
    s.drive.put(`${FOLDER}/${rel}`, serializeRecord('transactions', { ...s.t, amount: -6, updatedAt: '2026-10-21T09:00:00.000Z' }))
    const res = await s.engine.pull()
    expect(res.copies).toHaveLength(1)
    expect(JSON.parse(local(rel)!)).toMatchObject({ amount: -6 })
    // The same bytes on both sides: no copy, the mark goes.
    const g = goal()
    const text = serializeRecord('goals', g)
    await s.vfs.writeFile(`${MIRROR}/goals/${g.id}.json`, text).catch(async () => {
      await s.vfs.mkdir(`${MIRROR}/goals`, { recursive: true })
      await s.vfs.writeFile(`${MIRROR}/goals/${g.id}.json`, text)
    })
    s.drive.put(`${FOLDER}/goals/${g.id}.json`, text)
    const again = await s.engine.pull()
    expect(again.copies).toEqual([])
    expect(s.vfs.get(`${MIRROR}/goals/${g.id}.json`)!.dirty).toBe(0)
  })

  it('nowy plik o nazwie, którą w tym czasie zapisał komputer (plan miesiąca z dwóch miejsc) – kopia, nie nadpisanie', async () => {
    await s.engine.pull()
    await s.vfs.mkdir(`${MIRROR}/months`, { recursive: true })
    await s.vfs.writeFile(`${MIRROR}/months/2026-10.json`, '{"z":"telefon"}\n')
    s.drive.put(`${FOLDER}/months/2026-10.json`, '{"z":"komputer"}\n')
    const res = await s.engine.push()
    expect(res.copies).toHaveLength(1)
    expect(s.drive.read(`${FOLDER}/months/2026-10.json`)).toBe('{"z":"komputer"}\n')
    await s.engine.push()
    expect(s.drive.files(FOLDER).filter((f) => f.startsWith('months/'))).toEqual(['months/2026-10-telefon-20261021T101500Z.json', 'months/2026-10.json'])
  })

  it('usunięcie z telefonu trafia do Kosza OneDrive; zmienione w tym czasie na komputerze wraca', async () => {
    await s.engine.pull()
    const store = new DataStore(MIRROR, { machineName: 'iPhone' })
    await store.open()
    const engine = await engineFor(s, async (rels, write) => void (await store.applyExternal(rels, write)))
    const g = goal()
    const { entry } = await store.saveRecord('goals', g)
    await engine.push()
    await store.deleteRecord('goals', g.id)
    await engine.push()
    expect(s.drive.read(`${FOLDER}/${entry.relPath}`)).toBeNull()
    // Removed here, changed on a computer before the removal went: the computer's version comes back.
    const rel = recordRelPath('transactions', s.t)
    await store.deleteRecord('transactions', s.t.id)
    s.drive.put(`${FOLDER}/${rel}`, serializeRecord('transactions', { ...s.t, amount: -9, updatedAt: '2026-10-21T09:00:00.000Z' }))
    await engine.push()
    expect(JSON.parse(local(rel)!)).toMatchObject({ amount: -9 })
    expect((await store.snapshot()).records.transactions.map((e) => e.record.id)).toEqual([s.t.id])
  })

  it('usunięty na komputerze, zmieniony na telefonie (D112 Q1): nie wraca – zmiana telefonu obok jako kopia (więcej niżej)', async () => {
    await s.engine.pull()
    const store = new DataStore(MIRROR, { machineName: 'iPhone' })
    await store.open()
    const rel = recordRelPath('transactions', s.t)
    await store.saveRecord('transactions', { ...s.t, amount: -11 })
    s.drive.remove(`${FOLDER}/${rel}`)
    const pulled = await s.engine.pull()
    const copy = rel.replace(/\.json$/, '-telefon-20261021T101500Z.json')
    expect(pulled.copies).toEqual([copy])
    expect(local(rel)).toBeNull()
    await s.engine.push()
    expect(s.drive.read(`${FOLDER}/${rel}`)).toBeNull()
    expect(JSON.parse(s.drive.read(`${FOLDER}/${copy}`)!)).toMatchObject({ id: s.t.id, amount: -11 })
  })

  it('obecność telefonu zawsze nadpisuje swój plik; folder nowego roku powstaje, gdy go brak', async () => {
    await s.engine.pull()
    await s.vfs.mkdir(`${MIRROR}/.presence`, { recursive: true })
    s.drive.put(`${FOLDER}/.presence/iPhone.json`, '{"stary":true}')
    await s.vfs.writeFile(`${MIRROR}/.presence/iPhone.json`, '{"machine":"iPhone"}')
    await s.engine.push()
    expect(s.drive.read(`${FOLDER}/.presence/iPhone.json`)).toBe('{"machine":"iPhone"}')
    s.drive.autoFolders = false
    const store = new DataStore(MIRROR, { machineName: 'iPhone' })
    await store.open()
    const t = tx({ date: '2028-02-02' })
    const { entry } = await store.saveRecord('transactions', t)
    await s.engine.push()
    expect(s.drive.read(`${FOLDER}/${entry.relPath}`)).not.toBeNull()
  })

  it('usunięty na telefonie w trakcie wysyłania – usunięty i na OneDrive', async () => {
    await s.engine.pull()
    await s.vfs.mkdir(`${MIRROR}/goals`, { recursive: true })
    const g = goal()
    await s.vfs.writeFile(`${MIRROR}/goals/${g.id}.json`, serializeRecord('goals', g))
    const http = s.drive.http
    const graph = new GraphClient({
      http: async (req) => {
        const res = await http(req)
        if (req.method === 'PUT' && req.url.includes(g.id)) await s.vfs.rm(`${MIRROR}/goals/${g.id}.json`)
        return res
      },
      token: async () => s.drive.token,
      renew: async () => false,
      base: s.drive.base,
      sleep: async () => undefined
    })
    const engine = new SyncEngine({ vfs: s.vfs, graph, state: s.state, rootId: s.rootId })
    await engine.init()
    await engine.push()
    expect(s.drive.read(`${FOLDER}/goals/${g.id}.json`)).toBeNull()
    expect(s.vfs.get(`${MIRROR}/goals/${g.id}.json`)).toBeUndefined()
  })
})

describe('telefon: sieć i Graph', () => {
  it('ograniczenie (429) czeka tyle, ile każe Retry-After, i próbuje ponownie', async () => {
    s.drive.throttleNext(2, 7)
    await s.engine.pull()
    expect(s.slept).toEqual([7000, 7000])
    expect(local('fi.json')).not.toBeNull()
  })

  it('wygasły token odnowiony raz, potem żądanie jeszcze raz', async () => {
    s.drive.token = 'token-2'
    const graph = new GraphClient({
      http: s.drive.http,
      token: async () => (s.renewals ? 'token-2' : 'token-1'),
      renew: async () => (s.renewals++, true),
      base: s.drive.base,
      sleep: async () => undefined
    })
    const engine = new SyncEngine({ vfs: s.vfs, graph, state: s.state, rootId: s.rootId })
    await engine.init()
    await engine.pull()
    expect(s.renewals).toBe(1)
    expect(local('fi.json')).not.toBeNull()
  })

  it('bez sieci – błąd sieci, nic nie zmienione; z siecią dokończone', async () => {
    s.drive.offline = true
    await expect(s.engine.pull()).rejects.toBeInstanceOf(NetworkError)
    expect(mirrorFiles()).toEqual([])
    s.drive.offline = false
    await s.engine.pull()
    expect(mirrorFiles()).toHaveLength(3)
  })

  it('stan synchronizacji zostaje między uruchomieniami: następna delta tylko od ostatniej', async () => {
    await s.engine.pull()
    const again = new Vfs(s.persistence, { synced: (p) => p.startsWith(`${MIRROR}/`) })
    await again.load()
    useVfs(again)
    const engine = await engineFor({ ...s, vfs: again })
    s.drive.log.length = 0
    expect((await engine.pull()).changed).toEqual([])
    expect(s.drive.log.filter((l) => l.includes('__download'))).toEqual([])
  })
})

describe('D112 Q1 (przegląd 1.24.0 Z-1, jak RegulatedDay D885): usunięty na komputerze, zmieniony na telefonie', () => {
  const STAMP = '20261021T101500Z'
  let store: DataStore
  let engine: SyncEngine
  let rel: string
  let copy: string

  beforeEach(async () => {
    await s.engine.pull()
    store = new DataStore(MIRROR, { machineName: 'iPhone' })
    await store.open()
    engine = await engineFor(s, async (rels, write) => void (await store.applyExternal(rels, write)))
    rel = recordRelPath('transactions', s.t)
    copy = rel.replace(/\.json$/, `-telefon-${STAMP}.json`)
  })

  /** The phone (offline): the operation changed. The computer: the operation removed (a duplicate after an import). */
  const changedHereRemovedThere = async (remove: () => void = () => s.drive.remove(`${FOLDER}/${rel}`)): Promise<void> => {
    await store.saveRecord('transactions', { ...s.t, amount: -11 })
    remove()
  }

  /** What the user sees after the runs: the record stays removed everywhere, the phone's change is a conflict copy beside it. */
  const removedWithCopy = async (): Promise<void> => {
    // OneDrive: no record, the copy beside its place – what the computer's Synchronizacja lists (`detectConflictName`).
    expect(s.drive.read(`${FOLDER}/${rel}`)).toBeNull()
    expect(JSON.parse(s.drive.read(`${FOLDER}/${copy}`)!)).toMatchObject({ id: s.t.id, amount: -11 })
    expect(detectConflictName(copy)).toMatchObject({ kind: 'transactions', canonicalPath: rel })
    // The phone: the operation no longer counts; one conflict – the copy without its original (as the computer shows it).
    const snap = await store.snapshot()
    expect(snap.records.transactions.map((e) => e.record.id)).not.toContain(s.t.id)
    expect(snap.conflicts).toHaveLength(1)
    expect(snap.conflicts[0]).toMatchObject({ type: 'copy', id: copy, canonical: { relPath: rel, record: null, error: 'Brak pliku oryginalnego' } })
    expect(snap.conflicts[0]!.copy.record).toMatchObject({ id: s.t.id, amount: -11 })
    expect(engine.pending()).toBe(0)
    // Nothing comes back with the next runs.
    const again = await engine.pull()
    expect(again.copies).toEqual([])
    expect((await engine.push()).copies).toEqual([])
    expect(s.drive.read(`${FOLDER}/${rel}`)).toBeNull()
    expect(local(rel)).toBeNull()
  }

  it('delta: pobranie robi kopię -telefon- (w wyniku – stan synchronizacji ją mówi), rekord znika z telefonu i nie wraca na OneDrive', async () => {
    await changedHereRemovedThere()
    const pulled = await engine.pull()
    expect(pulled.copies).toEqual([copy])
    expect(local(rel)).toBeNull()
    expect(JSON.parse(local(copy)!)).toMatchObject({ amount: -11 })
    const pushed = await engine.push()
    expect(pushed.failed).toEqual([])
    await removedWithCopy()
  })

  it('pełna lista (link delty wygasł – 410): to samo', async () => {
    await changedHereRemovedThere()
    s.drive.expireBefore = Number.MAX_SAFE_INTEGER
    const pulled = await engine.pull()
    expect(pulled.copies).toEqual([copy])
    s.drive.expireBefore = 0
    await engine.push()
    await removedWithCopy()
  })

  it('usunięty cały folder roku: kopia w swoim folderze, rekord nie wraca', async () => {
    await changedHereRemovedThere(() => s.drive.remove(`${FOLDER}/transactions/2026`))
    const pulled = await engine.pull()
    expect(pulled.copies).toEqual([copy])
    await engine.push()
    expect(s.drive.files(FOLDER).filter((f) => f.startsWith('transactions/'))).toEqual([copy])
    await removedWithCopy()
  })

  it('najpierw wysłanie (zejście w tło – usunięcia jeszcze nie pobrane): odmowa, kopia, rekord nie wraca', async () => {
    await changedHereRemovedThere()
    const pushed = await engine.push()
    expect(pushed.copies).toEqual([copy])
    expect(s.drive.read(`${FOLDER}/${rel}`)).toBeNull()
    expect(local(rel)).toBeNull()
    // The copy goes up with the next run.
    await engine.pull()
    await engine.push()
    await removedWithCopy()
  })

  it('kontrola: wysłanie odrzucone, a w tym czasie zniknął cały folder danych – nic nie uznane za usunięte, zmiana czeka', async () => {
    await store.saveRecord('transactions', { ...s.t, amount: -11 })
    // The computer saves the operation (the upload is refused), then the data folder goes to the bin before the phone looks.
    s.drive.put(`${FOLDER}/${rel}`, serializeRecord('transactions', { ...s.t, amount: -9, updatedAt: '2026-10-21T09:00:00.000Z' }))
    const graph = new GraphClient({
      http: async (req) => {
        const res = await s.drive.http(req)
        if (req.method === 'PUT' && res.status === 412 && s.drive.find(FOLDER)) s.drive.remove(FOLDER)
        return res
      },
      token: async () => s.drive.token,
      renew: async () => false,
      base: s.drive.base,
      sleep: async () => undefined
    })
    const gone = new SyncEngine({ vfs: s.vfs, graph, state: s.state, rootId: s.rootId, now: () => new Date('2026-10-21T10:15:00.000Z') })
    await gone.init()
    await expect(gone.push()).rejects.toBeInstanceOf(RootGoneError)
    expect(JSON.parse(local(rel)!)).toMatchObject({ amount: -11 })
    expect(mirrorFiles().filter((f) => f.includes('-telefon-'))).toEqual([])
    expect(gone.pending()).toBe(1)
  })

  it('kontrola: zapis tej samej treści na telefonie (nic nie zmienione) – rekord znika bez kopii', async () => {
    const abs = `${MIRROR}/${rel}`
    await s.vfs.writeFile(abs, s.vfs.get(abs)!.data!)
    expect(engine.pending()).toBe(1)
    s.drive.remove(`${FOLDER}/${rel}`)
    const pulled = await engine.pull()
    expect(pulled.copies).toEqual([])
    await engine.push()
    expect(s.drive.read(`${FOLDER}/${rel}`)).toBeNull()
    expect(mirrorFiles().filter((f) => f.includes('-telefon-'))).toEqual([])
    expect((await store.snapshot()).conflicts).toEqual([])
    expect(engine.pending()).toBe(0)
  })

  it('kontrola: niezmieniony na telefonie – znika razem z usunięciem, bez kopii', async () => {
    s.drive.remove(`${FOLDER}/${rel}`)
    const pulled = await engine.pull()
    expect(pulled.copies).toEqual([])
    expect(local(rel)).toBeNull()
    expect((await store.snapshot()).records.transactions).toEqual([])
  })

  /** The phone: the ship renamed (fi.json changed here, not sent yet). */
  const settingsChangedHere = async (): Promise<void> => {
    const fi = (await store.snapshot()).fi
    await store.writeSettings({ ...fi, settings: { ...fi.settings, shipName: 'Orzeł' } })
  }
  const shipOnDrive = () => (JSON.parse(s.drive.read(`${FOLDER}/fi.json`)!) as { settings: { shipName: string } }).settings.shipName

  const FI = `${FOLDER}/fi.json`
  /** The computer's fi.json – the ship named `name` (written by its atomic replacement: a new item there). */
  const computerSettings = (name: string): string => {
    const fi = createDefaultSettings(CREATED)
    return serializeRecord('fi', { ...fi, settings: { ...fi.settings, shipName: name }, updatedAt: '2026-10-21T10:10:00.000Z' })
  }
  const shipHere = async (): Promise<string> => (await store.snapshot()).fi.settings.shipName
  const phoneCopies = () => mirrorFiles().filter((f) => f.includes('-telefon-'))
  /** The settings saved here as they were (the content the phone has from OneDrive – its `base`). */
  const settingsSavedAsTheyWere = async (): Promise<void> => {
    const abs = `${MIRROR}/fi.json`
    await s.vfs.writeFile(abs, s.vfs.get(abs)!.data!)
    expect(engine.pending()).toBe(1)
  }

  it('R2 G2-4: fi.json usunięty na OneDrive (połowa podmiany przez komputer), zmieniony na telefonie – zostaje w lustrze, nigdy nie idzie jako nowy plik; nowa wersja komputera – zwykła kopia', async () => {
    await settingsChangedHere()
    s.drive.remove(FI)
    const pulled = await engine.pull()
    // Never a record's way: the settings stay here (a start offline has them), no copy `fi-telefon-…`.
    expect(pulled.copies).toEqual([])
    expect(await shipHere()).toBe('Orzeł')
    expect(engine.pending()).toBe(1)
    // Never a new fi.json there: it would meet the computer's own new one (a conflict on the computer, its settings lost).
    for (let i = 0; i < 2; i++) {
      expect(await engine.push()).toMatchObject({ copies: [], failed: [] })
      expect((await engine.pull()).copies).toEqual([])
    }
    expect(s.drive.read(FI)).toBeNull()
    expect(engine.pending()).toBe(1)
    expect(phoneCopies()).toEqual([])
    // The computer's new fi.json lands: the phone's change meets it as any change made at the same time – a copy beside it.
    s.drive.put(FI, computerSettings('Komputer'))
    const again = await engine.pull()
    expect(again.copies).toEqual([`fi-telefon-${STAMP}.json`])
    expect(await shipHere()).toBe('Komputer')
    expect(JSON.parse(local(`fi-telefon-${STAMP}.json`)!)).toMatchObject({ settings: { shipName: 'Orzeł' } })
    await engine.push()
    expect(shipOnDrive()).toBe('Komputer')
    expect(engine.pending()).toBe(0)
  })

  it('R2 G2-4: najpierw wysłanie (412 – fi.json niewidoczny przy podmianie przez komputer): ustawienia zostają, następne wysłania ich nie tworzą; nowa wersja komputera – zwykła kopia', async () => {
    await settingsChangedHere()
    s.drive.remove(FI)
    expect((await engine.push()).copies).toEqual([])
    expect(await shipHere()).toBe('Orzeł')
    expect((await engine.push()).copies).toEqual([])
    expect(s.drive.read(FI)).toBeNull()
    expect(phoneCopies()).toEqual([])
    expect(engine.pending()).toBe(1)
    s.drive.put(FI, computerSettings('Komputer'))
    const pulled = await engine.pull()
    expect(pulled.copies).toEqual([`fi-telefon-${STAMP}.json`])
    expect(await shipHere()).toBe('Komputer')
    await engine.push()
    expect(shipOnDrive()).toBe('Komputer')
    expect(engine.pending()).toBe(0)
  })

  it('R2 G2-4: ustawienia zapisane na telefonie bez zmiany treści (= base) – po zniknięciu fi.json i nowej wersji komputera bez kopii, wersja komputera', async () => {
    await settingsSavedAsTheyWere()
    s.drive.remove(FI)
    await engine.pull()
    s.drive.put(FI, computerSettings('Komputer'))
    const pulled = await engine.pull()
    expect(pulled.copies).toEqual([])
    expect(phoneCopies()).toEqual([])
    expect(await shipHere()).toBe('Komputer')
    expect(engine.pending()).toBe(0)
  })

  it('R2 G2-4: nowy fi.json komputera z treścią, na której telefon zrobił zmianę (base) – zmiana telefonu idzie na niego, bez kopii', async () => {
    const before = s.drive.read(FI)!
    await settingsChangedHere()
    s.drive.remove(FI)
    await engine.pull()
    s.drive.put(FI, before)
    expect((await engine.pull()).copies).toEqual([])
    expect((await engine.push()).copies).toEqual([])
    expect(shipOnDrive()).toBe('Orzeł')
    expect(phoneCopies()).toEqual([])
    expect(engine.pending()).toBe(0)
  })

  it('R2 G2-4: podmiana fi.json w jednej delcie (stary element usunięty, nowy już jest) – treść telefonu = base: bez kopii, wersja komputera', async () => {
    await settingsSavedAsTheyWere()
    s.drive.remove(FI)
    s.drive.put(FI, computerSettings('Komputer'))
    const pulled = await engine.pull()
    expect(pulled.copies).toEqual([])
    expect(phoneCopies()).toEqual([])
    expect(await shipHere()).toBe('Komputer')
    expect(engine.pending()).toBe(0)
  })

  it('R2 G2-4: fi.json niezmieniony na telefonie, usunięty na OneDrive – zostaje w lustrze (start bez sieci ma ustawienia), nic nie wysłane; nowa wersja komputera przyjęta', async () => {
    s.drive.remove(FI)
    expect((await engine.pull()).copies).toEqual([])
    expect(local('fi.json')).not.toBeNull()
    expect(await shipHere()).toBe('Flagowiec')
    expect(engine.pending()).toBe(0)
    await engine.push()
    expect(s.drive.read(FI)).toBeNull()
    // A start offline: the data store opens the mirror as it is.
    expect((await new DataStore(MIRROR, { machineName: 'iPhone' }).open()).fi.settings.shipName).toBe('Flagowiec')
    s.drive.put(FI, computerSettings('Komputer'))
    expect((await engine.pull()).copies).toEqual([])
    expect(await shipHere()).toBe('Komputer')
    expect(engine.pending()).toBe(0)
  })

  it('R2 G2-4: fi.json nie wraca przez SETTINGS_GONE_MS (licząc od pierwszego zniknięcia, także po ponownym starcie) – pobranie i wysłanie kończą się błędem, nic nie idzie; po nowej wersji komputera wszystko idzie', async () => {
    let clock = new Date('2026-10-21T10:15:00.000Z')
    const timed = () => engineFor(s, async (rels, write) => void (await store.applyExternal(rels, write)), { slept: [], now: () => clock })
    let phone = await timed()
    await settingsChangedHere()
    s.drive.remove(FI)
    await phone.pull()
    // Before the limit (the app started again meanwhile): the settings wait, the other changes go.
    await store.saveRecord('transactions', { ...s.t, amount: -11 })
    clock = new Date(clock.getTime() + SETTINGS_GONE_MS - 1000)
    phone = await timed()
    await phone.pull()
    await phone.push()
    expect(JSON.parse(s.drive.read(`${FOLDER}/${rel}`)!)).toMatchObject({ amount: -11 })
    expect(s.drive.read(FI)).toBeNull()
    // The limit passed: the pull says it, nothing is sent any more.
    clock = new Date(clock.getTime() + 1000)
    await expect(phone.pull()).rejects.toBeInstanceOf(SettingsGoneError)
    await store.saveRecord('transactions', { ...s.t, amount: -12 })
    await expect(phone.push()).rejects.toBeInstanceOf(SettingsGoneError)
    // The scheduler: the run fails with it – no push after the failed pull (its check before a push not even asked).
    let asked = 0
    const sched = new SyncScheduler(phone, { backoffMs: [3_600_000], beforePush: async () => void asked++ })
    s.drive.log.length = 0
    await sched.syncNow()
    expect(sched.status).toMatchObject({ state: 'error', pending: 2, message: new SettingsGoneError().message })
    expect(asked).toBe(0)
    await sched.syncNow(true)
    expect(sched.status).toMatchObject({ state: 'error', pending: 2, message: new SettingsGoneError().message })
    expect(s.drive.log.filter((l) => !l.startsWith('GET '))).toEqual([])
    expect(s.drive.read(FI)).toBeNull()
    expect(JSON.parse(s.drive.read(`${FOLDER}/${rel}`)!)).toMatchObject({ amount: -11 })
    // The computer writes fi.json again: taken (the phone's change a copy beside it), everything goes.
    s.drive.put(FI, computerSettings('Komputer'))
    const pulled = await phone.pull()
    expect(pulled.copies).toHaveLength(1)
    expect(pulled.copies[0]).toMatch(/^fi-telefon-/)
    await phone.push()
    expect(JSON.parse(s.drive.read(`${FOLDER}/${rel}`)!)).toMatchObject({ amount: -12 })
    expect(shipOnDrive()).toBe('Komputer')
    expect(phone.pending()).toBe(0)
  })

  it('R2 G2-4: wysłanie fi.json odrzucone (412), a w tym czasie zniknął cały folder danych – RootGoneError, nic nie zmienione (meta i sent zachowane)', async () => {
    await settingsChangedHere()
    s.drive.put(FI, computerSettings('Komputer'))
    const abs = `${MIRROR}/fi.json`
    const before = s.vfs.get(abs)!
    const graph = new GraphClient({
      http: async (req) => {
        const res = await s.drive.http(req)
        if (req.method === 'PUT' && req.url.includes('fi.json') && res.status === 412 && s.drive.find(FOLDER)) s.drive.remove(FOLDER)
        return res
      },
      token: async () => s.drive.token,
      renew: async () => false,
      base: s.drive.base,
      sleep: async () => undefined
    })
    const gone = new SyncEngine({ vfs: s.vfs, graph, state: s.state, rootId: s.rootId, now: () => new Date('2026-10-21T10:15:00.000Z') })
    await gone.init()
    await expect(gone.push()).rejects.toBeInstanceOf(RootGoneError)
    const after = s.vfs.get(abs)!
    expect(after.meta).toEqual(before.meta)
    expect(after.base).toBe(before.base)
    expect(after.sent ?? []).toEqual(before.sent ?? [])
    expect(after.dirty).toBeGreaterThan(0)
    expect(JSON.parse(local('fi.json')!)).toMatchObject({ settings: { shipName: 'Orzeł' } })
    expect(phoneCopies()).toEqual([])
    expect(gone.pending()).toBe(1)
  })

  /** The phone's engine over the data store with its clock (`clock` – moved by the test); `timed()` again – a start of the app. */
  const T0 = new Date('2026-10-21T10:15:00.000Z')
  let clock = T0
  const at = (ms: number) => (clock = new Date(T0.getTime() + ms))
  const timed = () => engineFor(s, async (rels, write) => void (await store.applyExternal(rels, write)), { slept: [], now: () => clock })
  beforeEach(() => void (clock = T0))

  it('R3 G2-4 pkt 1: fi.json nie wraca przez SETTINGS_GONE_MS, aplikacja startuje ponownie – wysłanie przed pobraniem (zejście w tło) nic nie wysyła', async () => {
    let phone = await timed()
    s.drive.remove(FI)
    await phone.pull()
    await store.saveRecord('transactions', { ...s.t, amount: -11 })
    // The app started again past the limit: the first push (the background's, before any pull) is refused as a pull's would be.
    at(SETTINGS_GONE_MS)
    phone = await timed()
    s.drive.log.length = 0
    await expect(phone.push()).rejects.toBeInstanceOf(SettingsGoneError)
    const sched = new SyncScheduler(phone, { backoffMs: [3_600_000] })
    await sched.syncNow(true)
    expect(sched.status).toMatchObject({ state: 'error', pending: 1, message: new SettingsGoneError().message })
    await sched.stop()
    expect(s.drive.log.filter((l) => !l.startsWith('GET '))).toEqual([])
    expect(JSON.parse(s.drive.read(`${FOLDER}/${rel}`)!)).toMatchObject({ amount: s.t.amount })
    // Control: started again before the limit – the change goes.
    at(SETTINGS_GONE_MS - 1000)
    phone = await timed()
    await phone.push()
    expect(JSON.parse(s.drive.read(`${FOLDER}/${rel}`)!)).toMatchObject({ amount: -11 })
  })

  it('R3 G2-4 pkt 2: pobranie, które przyjęło nowy fi.json komputera, pada później – następne krótkie zniknięcie fi.json liczy się od nowa (bez SettingsGoneError)', async () => {
    const phone = await timed()
    s.drive.remove(FI)
    await phone.pull()
    at(SETTINGS_GONE_MS)
    await expect(phone.pull()).rejects.toBeInstanceOf(SettingsGoneError)
    // The computer writes fi.json again; the pull takes it, then fails (the phone's storage refuses its last write).
    s.drive.put(FI, computerSettings('Komputer'))
    const set = s.state.set.bind(s.state)
    let refuse = true
    s.state.set = async (key, value) => {
      if (key === 'lastPull' && refuse) {
        refuse = false
        throw new Error('IndexedDB: zapis odmówiony')
      }
      return set(key, value)
    }
    at(SETTINGS_GONE_MS + 60_000)
    await expect(phone.pull()).rejects.toThrow('IndexedDB')
    expect(await shipHere()).toBe('Komputer')
    // The phone's settings changed, the computer replaces fi.json again (its old one seen gone): the push keeps them waiting,
    // the other changes go – fi.json is there again, the block of before is no more.
    await settingsChangedHere()
    s.drive.remove(FI)
    await phone.push()
    await store.saveRecord('transactions', { ...s.t, amount: -12 })
    await phone.push()
    expect(JSON.parse(s.drive.read(`${FOLDER}/${rel}`)!)).toMatchObject({ amount: -12 })
    // A pull a moment later: gone a moment, not since the first time.
    at(SETTINGS_GONE_MS + 120_000)
    await expect(phone.pull()).resolves.toMatchObject({ copies: [] })
    await store.saveRecord('transactions', { ...s.t, amount: -13 })
    await phone.push()
    expect(JSON.parse(s.drive.read(`${FOLDER}/${rel}`)!)).toMatchObject({ amount: -13 })
    expect(s.drive.read(FI)).toBeNull()
  })

  it('R3 G2-4 pkt 3: pobranie kończy się SettingsGoneError – jego kopie i pliki, których nie pobrało, są w stanie synchronizacji', async () => {
    const phone = await timed()
    s.drive.remove(FI)
    await phone.pull()
    await changedHereRemovedThere()
    const g = goal()
    const refused = s.drive.put(`${FOLDER}/${recordRelPath('goals', g)}`, serializeRecord('goals', g))
    s.drive.failWhen(new RegExp(`^GET /__download/${refused.id}`), 403, 100)
    at(SETTINGS_GONE_MS)
    // The scheduler's run: the pull's copy and its file not fetched told with the error (the pull's result in it).
    const errors: unknown[] = []
    const pull = phone.pull.bind(phone)
    phone.pull = (progress) => pull(progress).catch((e: unknown) => Promise.reject((errors.push(e), e)))
    const sched = new SyncScheduler(phone, { backoffMs: [3_600_000] })
    await sched.syncNow()
    await sched.stop()
    const copyNow = rel.replace(/\.json$/, '-telefon-20261021T102500Z.json')
    expect(sched.status).toMatchObject({
      state: 'error',
      copies: [copyNow],
      pullFailed: 1,
      message: `${new SettingsGoneError().message} · Nie udało się pobrać 1 pliku: ${recordRelPath('goals', g)} – OneDrive odmówił dostępu`
    })
    expect(errors).toHaveLength(1)
    expect(errors[0]).toBeInstanceOf(SettingsGoneError)
    expect((errors[0] as SettingsGoneError).pulled).toMatchObject({ copies: [copyNow], failed: [{ rel: recordRelPath('goals', g), message: 'OneDrive odmówił dostępu' }] })
    expect(local(copyNow)).not.toBeNull()
  })

  it('R3 G2-4 pkt 5: nowy fi.json jest na OneDrive, ale OneDrive odmawia jego pobrania – SettingsGoneError mówi powód odmowy, nie „nie ma pliku”', async () => {
    const phone = await timed()
    s.drive.remove(FI)
    await phone.pull()
    const fi = s.drive.put(FI, computerSettings('Komputer'))
    s.drive.failWhen(new RegExp(`^GET /__download/${fi.id}`), 403, 100)
    at(60_000)
    expect((await phone.pull()).failed).toEqual([{ rel: 'fi.json', message: 'OneDrive odmówił dostępu' }])
    at(SETTINGS_GONE_MS)
    const gone = (await phone.pull().catch((e: unknown) => e)) as SettingsGoneError
    expect(gone).toBeInstanceOf(SettingsGoneError)
    expect(gone.message).toBe(
      'Nie udało się pobrać pliku ustawień fi.json: OneDrive odmówił dostępu – telefon nic nie wysyła, dopóki go nie pobierze (spróbuje ponownie sam). Jeśli to nie minie, otwórz Financial Intel na komputerze z tym folderem danych.'
    )
    // The push and the scheduler say the same (the refusal once – not again as a file not fetched).
    await expect(phone.push()).rejects.toThrow(gone.message)
    const sched = new SyncScheduler(phone, { backoffMs: [3_600_000] })
    await sched.syncNow()
    expect(sched.status).toMatchObject({ state: 'error', message: gone.message })
    await sched.stop()
  })

  it('R3 G2-4 pkt 4: ustawienia czekające na fi.json komputera – widoczne dla wyboru folderu (`settingsWaitingIn`), zmienione czy nie', async () => {
    expect(settingsWaitingIn(s.vfs)).toBe(false)
    s.drive.remove(FI)
    await engine.pull()
    expect(settingsWaitingIn(s.vfs)).toBe(true)
    await settingsChangedHere()
    expect(settingsWaitingIn(s.vfs)).toBe(true)
    s.drive.put(FI, computerSettings('Komputer'))
    await engine.pull()
    expect(settingsWaitingIn(s.vfs)).toBe(false)
    // Changed here, not sent yet – no waiting.
    await settingsChangedHere()
    expect(settingsWaitingIn(s.vfs)).toBe(false)
  })

  it('obecność telefonu usunięta tu w trakcie pierwszego wysyłania: na OneDrive też jej nie ma', async () => {
    const file = '.presence/iPhone.json'
    await s.vfs.mkdir(`${MIRROR}/.presence`, { recursive: true })
    await s.vfs.writeFile(`${MIRROR}/${file}`, '{"machine":"iPhone"}')
    const http: Http = async (req) => {
      const res = await s.drive.http(req)
      if (req.method === 'PUT') await s.vfs.rm(`${MIRROR}/${file}`)
      return res
    }
    const sending = await engineFor({ ...s, drive: Object.assign(Object.create(s.drive) as FakeDrive, { http }) })
    await sending.push()
    expect(s.drive.read(`${FOLDER}/${file}`)).toBeNull()
    expect(s.vfs.get(`${MIRROR}/${file}`)).toBeUndefined()
  })

  it('kontrola: obecność telefonu (jego własny plik) usunięta na OneDrive – wraca, bez kopii', async () => {
    await s.vfs.mkdir(`${MIRROR}/.presence`, { recursive: true })
    await s.vfs.writeFile(`${MIRROR}/.presence/iPhone.json`, '{"machine":"iPhone"}')
    await engine.push()
    await s.vfs.writeFile(`${MIRROR}/.presence/iPhone.json`, '{"machine":"iPhone","n":2}')
    s.drive.remove(`${FOLDER}/.presence/iPhone.json`)
    const pulled = await engine.pull()
    expect(pulled.copies).toEqual([])
    await engine.push()
    expect(s.drive.read(`${FOLDER}/.presence/iPhone.json`)).toBe('{"machine":"iPhone","n":2}')
  })
})

// p1: what one click writes in answer to something has one id, whatever the device and the moment (`answerId`): „Cofnij” and
// another click write a file of the same name again, two devices write one file.
describe('p1: płatność o stałym id – cofnięta i zapisana znowu, zapisana na dwóch urządzeniach', () => {
  const [T1, T2, T3] = ['2026-10-21T10:00:00.000Z', '2026-10-21T10:00:20.000Z', '2026-10-21T10:00:40.000Z']
  const ID = answerId('fee:01K9P1FEE00000000000000001', '2026-10-01', {})
  const payment = (at: string, over: Partial<Transaction> = {}): Transaction => tx({ id: ID, createdAt: at, updatedAt: at, date: '2026-10-21', ...over })
  const rel = recordRelPath('transactions', payment(T1))
  const FILE = `${FOLDER}/${rel}`
  let store: DataStore
  let engine: SyncEngine

  const phone = (http: Http = s.drive.http) => engineFor({ ...s, drive: Object.assign(Object.create(s.drive) as FakeDrive, { http }) }, async (rels, write) => void (await store.applyExternal(rels, write)))
  const pay = (at: string) => store.saveRecord('transactions', payment(at))
  const takeBack = () => store.deleteRecord('transactions', ID)
  /** The payment's own file, not its versions in the history (a removal names the item alone). */
  const ofPayment = (url: string) => !url.includes('.history')
  /** Done there, but the answer of that request never comes back; the next runs are ordinary ones. */
  const answerLost = async (method: 'PUT' | 'DELETE'): Promise<void> => {
    const lossy = await phone(async (req) => {
      const res = await s.drive.http(req)
      if (req.method === method && res.status < 300 && ofPayment(req.url)) throw new NetworkError('odpowiedź zginęła')
      return res
    })
    await expect(lossy.push()).rejects.toBeInstanceOf(NetworkError)
    engine = await phone()
  }
  /** No connection: that request never reaches OneDrive. */
  const neverSent = async (method: 'PUT' | 'DELETE'): Promise<void> => {
    const offline = await phone(async (req) => {
      if (req.method === method) throw new NetworkError('brak połączenia')
      return s.drive.http(req)
    })
    await expect(offline.push()).rejects.toBeInstanceOf(NetworkError)
    engine = await phone()
  }
  /** The payment deleted on a computer: its version in the history there first, then the file. */
  const TRACE = `${FOLDER}/.history/transactions/${ID}/20261021T101200Z_delete_c0.json`
  const deletedThere = (): void => {
    s.drive.put(TRACE, '{"reason":"delete"}')
    s.drive.remove(FILE)
  }
  /** The window's payments of this id and the conflicts it lists – by the moment of their click. */
  const shown = async () => {
    const snap = await store.snapshot()
    return { paid: snap.records.transactions.filter((e) => e.record.id === ID).map((e) => e.record.createdAt), conflicts: snap.conflicts.map((c) => [c.type, (c.copy.record as Transaction | null)?.createdAt]) }
  }

  beforeEach(async () => {
    await s.engine.pull()
    store = new DataStore(MIRROR, { machineName: 'iPhone' })
    await store.open()
    engine = await phone()
  })

  /** Taken back: OneDrive removed the file, the phone never learned it; then clicked again. (An edit of a computer's is in its history.) */
  const removalAnswerLost = async (): Promise<void> => {
    await pay(T1)
    await engine.push()
    s.drive.put(TRACE.replace('_delete_', '_edit_'), '{"reason":"edit"}')
    await takeBack()
    await answerLost('DELETE')
    expect(s.drive.read(FILE)).toBeNull()
    await pay(T2)
  }

  /** Taken back while its upload ran: removed there at once, the phone never learned it; then clicked again (the same app). */
  const removedWhileSent = async (): Promise<void> => {
    let lost = 0
    engine = await phone(async (req) => {
      const res = await s.drive.http(req)
      if (lost) return res
      if (req.method === 'PUT' && ofPayment(req.url)) await takeBack()
      if (req.method === 'DELETE' && ++lost) throw new NetworkError('odpowiedź zginęła')
      return res
    })
    await pay(T1)
    await expect(engine.push()).rejects.toBeInstanceOf(NetworkError)
    expect(s.drive.read(FILE)).toBeNull()
    await pay(T2)
  }
  /** Made and removed between two pulls: OneDrive's delta need not say a word of it. */
  const forgotten = (): void => {
    for (const [id, it] of s.drive.items) if (it.deleted) s.drive.items.delete(id)
  }

  const ways: Array<[string, () => Promise<unknown>]> = [
    ['wysłane po każdym kroku', async () => {
      await pay(T1)
      await engine.push()
      await takeBack()
      await engine.push()
      await pay(T2)
      await engine.push()
    }],
    ['pobranie między cofnięciem a drugim zapisem', async () => {
      await pay(T1)
      await engine.push()
      await takeBack()
      await engine.push()
      await engine.pull()
      await pay(T2)
    }],
    ['nic nie wysłane pomiędzy', async () => {
      await pay(T1)
      await engine.push()
      await takeBack()
      await pay(T2)
    }],
    ['oba w trakcie wysyłania pierwszej', async () => {
      let once = true
      const busy = await phone(async (req) => {
        const res = await s.drive.http(req)
        if (once && req.method === 'PUT') {
          once = false
          await takeBack()
          await pay(T2)
        }
        return res
      })
      await pay(T1)
      await busy.push()
      engine = busy
    }],
    ['odpowiedź na pierwsze wysłanie zginęła', async () => {
      await pay(T1)
      await answerLost('PUT')
      await takeBack()
      await pay(T2)
    }],
    ['cofnięta w trakcie wysyłania, odpowiedź na usunięcie zginęła', removedWhileSent],
    ['cofnięta w trakcie wysyłania, odpowiedź na usunięcie zginęła, najpierw wysłanie', async () => {
      await removedWhileSent()
      await engine.push()
    }],
    ['cofnięta w trakcie wysyłania, delta o tym pliku milczy', async () => {
      await removedWhileSent()
      forgotten()
    }],
    ['cofnięta w trakcie wysyłania, delta o tym pliku milczy, najpierw wysłanie', async () => {
      await removedWhileSent()
      forgotten()
      await engine.push()
    }],
    ['usunięcie powtórzone na wersji telefonu, odpowiedź zginęła', async () => {
      await pay(T1)
      await engine.push()
      await store.saveRecord('transactions', payment(T1, { note: 'poprawka' }))
      await answerLost('PUT')
      await takeBack()
      await answerLost('DELETE')
      expect(s.drive.read(FILE)).toBeNull()
      await pay(T2)
    }],
    ['usunięcie doszło bez odpowiedzi, powtórzonego OneDrive odmówił', async () => {
      await pay(T1)
      await engine.push()
      await takeBack()
      await answerLost('DELETE')
      s.drive.failWhen(/^DELETE /, 403)
      expect((await engine.push()).failed).toHaveLength(1)
      await pay(T2)
    }],
    ['odpowiedź na usunięcie zginęła, najpierw pobranie', removalAnswerLost],
    ['odpowiedź na usunięcie zginęła, najpierw wysłanie', async () => {
      await removalAnswerLost()
      await engine.push()
    }]
  ]
  it.each(ways)('cofnięta i zapisana znowu (%s): jedna, ta ostatnia, bez kopii', async (_name, run) => {
    await run()
    await engine.pull()
    await engine.push()
    expect((await engine.pull()).changed).toEqual([])
    expect(s.drive.files(FOLDER).filter((f) => f.startsWith('transactions/') && f.includes(ID))).toEqual([rel])
    for (const text of [s.drive.read(FILE), local(rel)]) expect(JSON.parse(text!)).toMatchObject({ createdAt: T2 })
    expect(await shown()).toEqual({ paid: [T2], conflicts: [] })
    expect(engine.pending()).toBe(0)
  })

  it('po zgubionej odpowiedzi na usunięcie: zmieniona potem na telefonie, a usunięta na komputerze znika jak zawsze, zmiana zostaje kopią', async () => {
    await removalAnswerLost()
    await engine.pull()
    await engine.push()
    await pay(T3)
    s.drive.remove(FILE)
    const pulled = await engine.pull()
    await engine.push()
    expect(pulled.copies).toHaveLength(1)
    expect(s.drive.read(FILE)).toBeNull()
    expect(await shown()).toEqual({ paid: [], conflicts: [['copy', T3]] })
  })

  // The second review (p1b): the mark of the phone's own removal says it only when the file is gone by the phone's hand – a
  // payment deleted on the computer never comes back to the budget by it, the phone's version waits in Synchronizacja.
  const orders = [
    ['najpierw pobranie', ['pull', 'push']],
    ['najpierw wysłanie', ['push', 'pull', 'push']]
  ] as const
  const deletedStays = async (at = T2): Promise<void> => {
    expect(s.drive.read(FILE)).toBeNull()
    expect(await shown()).toEqual({ paid: [], conflicts: [['copy', at]] })
    expect(engine.pending()).toBe(0)
  }
  it.each(orders.flatMap(([order, runs]) => [423, 403, 409].map((status) => [status, order, runs] as const)))('OneDrive odmówił usunięcia (%i), zapisana znowu, potem usunięta na komputerze (%s): nie wraca', async (status, _order, runs) => {
    await pay(T1)
    await engine.push()
    await takeBack()
    s.drive.failWhen(/^DELETE /, status)
    expect((await engine.push()).failed).toHaveLength(1)
    await pay(T2)
    s.drive.remove(FILE)
    for (const run of runs) await engine[run]()
    await deletedStays()
  })

  it.each(orders)('usunięcie nie doszło (brak połączenia), zapisana znowu; po następnym połączeniu usunięta na komputerze (%s): nie wraca', async (_order, runs) => {
    await pay(T1)
    await engine.push()
    await takeBack()
    await neverSent('DELETE')
    await pay(T2)
    // The file is still there: the removal never landed – known from now on, though the new payment is refused for now.
    s.drive.failWhen(/^PUT /, 423)
    await engine.pull()
    expect((await engine.push()).failed).toHaveLength(1)
    s.drive.remove(FILE)
    for (const run of runs) await engine[run]()
    await deletedStays()
  })

  it.each(orders.flatMap(([order, runs]) => [true, false].map((confirmed) => [confirmed ? 'potwierdzone' : 'bez odpowiedzi', order, confirmed, runs] as const)))(
    'wysłanie %s, usunięcie nie doszło (brak połączenia), usunięta w tym czasie na komputerze (%s): mówi to jego historia – nie wraca',
    async (_sent, _order, confirmed, runs) => {
      await pay(T1)
      if (confirmed) await engine.push()
      else await answerLost('PUT')
      await takeBack()
      await neverSent('DELETE')
      await pay(T2)
      deletedThere()
      for (const run of runs) await engine[run]()
      await deletedStays()
    }
  )

  it.each(orders)('usunięcia OneDrive nie przyjął, bo zmienił ją komputer, a odczyt się urwał; zapisana znowu, potem usunięta na komputerze (%s): nie wraca', async (_order, runs) => {
    await pay(T1)
    await engine.push()
    s.drive.put(FILE, serializeRecord('transactions', payment(T1, { note: 'z komputera', updatedBy: 'DOM-PC' })))
    await takeBack()
    let refused = false
    engine = await phone(async (req) => {
      if (refused) throw new NetworkError('brak połączenia')
      const res = await s.drive.http(req)
      refused = res.status === 412
      return res
    })
    await expect(engine.push()).rejects.toBeInstanceOf(NetworkError)
    expect(refused).toBe(true)
    engine = await phone()
    await pay(T2)
    s.drive.remove(FILE)
    for (const run of runs) await engine[run]()
    await deletedStays()
  })

  it.each(orders)('pierwsze wysłanie doszło bez odpowiedzi, potem usunięta na komputerze (%s): nie wraca', async (_order, runs) => {
    await pay(T1)
    await answerLost('PUT')
    deletedThere()
    for (const run of runs) await engine[run]()
    await deletedStays(T1)
  })

  it.each(orders)('pierwsze wysłanie doszło bez odpowiedzi, cofnięta i zapisana znowu, a pierwsza usunięta na komputerze (%s): nie wraca', async (_order, runs) => {
    await pay(T1)
    await answerLost('PUT')
    await takeBack()
    await pay(T2)
    deletedThere()
    for (const run of runs) await engine[run]()
    await deletedStays()
  })

  it.each(orders.flatMap(([order, runs]) => [true, false].map((landed) => [landed ? 'doszło bez odpowiedzi' : 'jeszcze nie poszło', order, landed, runs] as const)))(
    'na komputerze zapłacona i cofnięta, na telefonie zapłacona: wysłanie %s (%s) – zostaje ta z telefonu',
    async (_sent, _order, landed, runs) => {
      s.drive.put(TRACE.replace('_delete_', '_undo_'), '{"reason":"undo"}')
      await pay(T1)
      if (landed) await answerLost('PUT')
      for (const run of runs) await engine[run]()
      expect(await shown()).toEqual({ paid: [T1], conflicts: [] })
      expect(JSON.parse(s.drive.read(FILE)!)).toMatchObject({ createdAt: T1 })
      expect(engine.pending()).toBe(0)
    }
  )

  it('kopia do wyboru, której wysłanie nie doszło, idzie na OneDrive raz i pod swoją nazwą', async () => {
    await pay(T1)
    await engine.push()
    await store.saveRecord('transactions', payment(T2))
    deletedThere()
    await engine.push()
    await neverSent('PUT')
    await engine.push()
    expect(s.drive.files(FOLDER).filter((f) => f.startsWith('transactions/') && f.includes(ID))).toEqual([rel.replace('.json', '-telefon-20261021T101500Z.json')])
    await engine.pull()
    await deletedStays()
  })

  it.each(orders)('usunięta i na telefonie, i na komputerze, zapisana znowu na telefonie (%s): do wyboru, nie w budżecie', async (_order, runs) => {
    await removalAnswerLost()
    s.drive.put(TRACE, '{"reason":"delete"}')
    for (const run of runs) await engine[run]()
    await deletedStays()
  })

  it.each(orders)('usunięta, zapisana znowu, a historii wpisu OneDrive nie daje przeczytać (%s): do wyboru, nie w budżecie', async (_order, runs) => {
    await removalAnswerLost()
    s.drive.failWhen(/^GET .*\.history/, 403)
    for (const run of runs) await engine[run]()
    await deletedStays()
  })

  it('cofnięta w trakcie wysyłania, a innego pliku OneDrive w tym przebiegu nie przyjął: usunięcie czeka jak każde i idzie w następnym', async () => {
    const other = tx()
    engine = await phone(async (req) => {
      const res = await s.drive.http(req)
      if (req.method === 'PUT' && req.url.includes(ID) && ofPayment(req.url)) await takeBack()
      return res
    })
    await pay(T1)
    await store.saveRecord('transactions', other)
    s.drive.failWhen(new RegExp(`^PUT .*${other.id}`), 423)
    expect(await engine.push()).toMatchObject({ failed: [{ message: 'plik zablokowany na OneDrive' }], held: 1 })
    expect(await engine.push()).toMatchObject({ failed: [], held: 0 })
    expect(s.drive.read(FILE)).toBeNull()
    expect(engine.pending()).toBe(0)
  })

  it('zapisana znowu i cofnięta, zanim nowa poszła na OneDrive: nie ma czego wysyłać ani usuwać', async () => {
    await removalAnswerLost()
    await engine.pull()
    await takeBack()
    expect(engine.pending()).toBe(0)
    await engine.push()
    expect(s.drive.read(FILE)).toBeNull()
    expect(await shown()).toEqual({ paid: [], conflicts: [] })
  })

  it('OneDrive nie mówi, czy usunięty plik jeszcze jest: nic nie przesądzone, rozstrzyga następne pobranie', async () => {
    await removalAnswerLost()
    const id = s.vfs.get(`${MIRROR}/${rel}`)!.meta!.id
    forgotten()
    s.drive.failWhen(new RegExp(`^GET .*/items/${id}$`, 'i'), 423)
    await engine.pull()
    expect(await shown()).toEqual({ paid: [T2], conflicts: [] })
    expect(s.vfs.get(`${MIRROR}/${rel}`)!.meta!.id).toBe(id)
    await engine.pull()
    await engine.push()
    expect(await shown()).toEqual({ paid: [T2], conflicts: [] })
    expect(JSON.parse(s.drive.read(FILE)!)).toMatchObject({ createdAt: T2 })
  })

  it.each(orders)('podział wypłaty i jego operacja cofnięte, odpowiedź na pierwsze usunięcie zginęła, podzielone znowu (%s): po jednym, bez kopii', async (_order, runs) => {
    const entry = '01K9P1ENTRY000000000000001'
    const operation = (at: string) => payment(at, { id: walletOperationId(entry), amount: 70000 })
    const docking = (at: string) => dockingSchema.parse({ schemaVersion: SCHEMA_VERSION, id: dockingIdOf(entry), createdAt: at, updatedAt: at, date: '2026-10-21', transactionId: walletOperationId(entry), ictjEntryId: entry })
    const split = async (at: string) => {
      await store.saveRecord('transactions', operation(at))
      await store.saveRecord('dockings', docking(at))
    }
    await split(T1)
    await engine.push()
    await store.deleteRecord('dockings', dockingIdOf(entry))
    await store.deleteRecord('transactions', walletOperationId(entry))
    await answerLost('DELETE')
    await split(T2)
    for (const run of runs) await engine[run]()
    const snap = await store.snapshot()
    expect(snap.records.dockings.map((e) => e.record.createdAt)).toEqual([T2])
    expect(snap.records.transactions.filter((e) => e.record.id === walletOperationId(entry)).map((e) => e.record.createdAt)).toEqual([T2])
    expect(snap.conflicts).toEqual([])
    for (const [collection, record] of [['dockings', docking(T2)], ['transactions', operation(T2)]] as const) expect(JSON.parse(s.drive.read(`${FOLDER}/${recordRelPath(collection, record)}`)!)).toMatchObject({ createdAt: T2 })
  })

  it.each(orders)('plan miesiąca usunięty, odpowiedź zginęła, „Cofnij” (%s): plan zostaje', async (_order, runs) => {
    const plan = monthPlanSchema.parse({ schemaVersion: SCHEMA_VERSION, id: newId(), createdAt: T1, updatedAt: T1, month: '2026-11', salary: 420000 })
    const there = `${FOLDER}/${recordRelPath('months', plan)}`
    await store.saveRecord('months', plan)
    await engine.push()
    await store.deleteRecord('months', plan.id)
    await answerLost('DELETE')
    expect(s.drive.read(there)).toBeNull()
    await store.saveRecord('months', plan)
    for (const run of runs) await engine[run]()
    expect(JSON.parse(s.drive.read(there)!)).toMatchObject({ id: plan.id, salary: 420000 })
    const snap = await store.snapshot()
    expect(snap.records.months.map((e) => e.record.id)).toEqual([plan.id])
    expect(snap.conflicts).toEqual([])
  })

  it.each([
    ['najpierw pobranie', ['pull', 'push']],
    ['najpierw wysłanie', ['push', 'pull']]
  ] as const)('zapisana na komputerze i na telefonie (%s): w budżecie jedna, druga czeka w Synchronizacji', async (_name, runs) => {
    s.drive.put(FILE, serializeRecord('transactions', payment(T1)))
    await pay(T2)
    for (const run of [...runs, ...runs]) await engine[run]()
    expect(await shown()).toEqual({ paid: [T1], conflicts: [['copy', T2]] })
    expect(JSON.parse(s.drive.read(FILE)!)).toMatchObject({ createdAt: T1 })
  })

  it('zapisana w różne dni: też jedna w budżecie i wybór w Synchronizacji', async () => {
    const other = payment(T1, { date: '2026-10-20' })
    s.drive.put(`${FOLDER}/${recordRelPath('transactions', other)}`, serializeRecord('transactions', other))
    await pay(T2)
    await engine.pull()
    await engine.push()
    const now = await shown()
    expect(now.paid).toHaveLength(1)
    expect(now.conflicts.map(([type]) => type)).toEqual(['duplicate'])
  })

  it('cofnięta i zapisana znowu na komputerze: telefon idzie za nim', async () => {
    const computer = (at: string) => s.drive.put(FILE, serializeRecord('transactions', payment(at)))
    computer(T1)
    await engine.pull()
    s.drive.remove(FILE)
    computer(T2)
    await engine.pull()
    expect(await shown()).toEqual({ paid: [T2], conflicts: [] })
    s.drive.remove(FILE)
    await engine.pull()
    expect(await shown()).toEqual({ paid: [], conflicts: [] })
    computer(T3)
    await engine.pull()
    expect(await shown()).toEqual({ paid: [T3], conflicts: [] })
  })
})
