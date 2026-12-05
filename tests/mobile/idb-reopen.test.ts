// adapted from RegulatedDay tests/mobile/idb-reopen.test.ts @ eb54cd3
// T570 (RD P-1): the connection to the phone's IndexedDB lost (iOS killed WebKit's network process while the app was in the
// background – every transaction of the held connection fails, a new `open` works): the mirror's storage opens the database
// again by itself (`PhoneDb`) – a write of the data folder after the loss is kept; no new connection – a Polish `StorageError`.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { IdbSyncPersistence, IdbVfsPersistence, PHONE_DB, PhoneDb, StorageError, openPhoneDb } from '../../src/mobile/vfs/idb'
import { Vfs } from '../../src/mobile/vfs/vfs'
import { MIRROR } from '../../src/mobile/sync/engine'
import { FakeIdb } from './fakeIdb'

const LOST = 'Connection to Indexed Database server lost. Refresh the page to try again'
const synced = (p: string) => p.startsWith(`${MIRROR}/`)

/** The connection held since the start; `lose()` – every transaction on it throws (as WebKit after its network process died). */
function holdable(db: IDBDatabase): { db: IDBDatabase; lose: () => void } {
  let lost = false
  const held = new Proxy(db, {
    get(target, prop, receiver) {
      if (prop === 'transaction')
        return (...a: Parameters<IDBDatabase['transaction']>) => {
          if (lost) throw Object.assign(new Error(LOST), { name: 'UnknownError' })
          return target.transaction(...a)
        }
      const v = Reflect.get(target, prop, receiver)
      return typeof v === 'function' ? v.bind(target) : v
    },
    set(target, prop, value) {
      return Reflect.set(target, prop, value)
    }
  })
  return { db: held, lose: () => void (lost = true) }
}

const entry = (path: string) => ({ path, data: new TextEncoder().encode('b'), mtimeMs: 1, dirty: 1, meta: null })

afterEach(() => vi.restoreAllMocks())

describe('T570 (RD P-1): połączenie z IndexedDB utracone (iOS)', () => {
  it('zapis folderu po utracie połączenia trafia do bazy po ponownym otwarciu; stan synchronizacji też', async () => {
    const factory = new FakeIdb() as unknown as IDBFactory
    const { db, lose } = holdable(await openPhoneDb(PHONE_DB, factory))
    // As phone.ts storage(): the mirror and the sync's state over one connection, opened again when lost.
    const handle = new PhoneDb(db, () => openPhoneDb(PHONE_DB, factory))
    const vfs = new Vfs(new IdbVfsPersistence(handle), { synced })
    const state = new IdbSyncPersistence(handle)
    await vfs.load()
    await vfs.mkdir(MIRROR, { recursive: true })
    await vfs.writeFile(`${MIRROR}/a.json`, 'a')

    lose()
    // A record saved by the data store after the return from the background.
    await expect(vfs.writeFile(`${MIRROR}/b.json`, 'b')).resolves.toBeUndefined()
    await expect(vfs.flushed()).resolves.toBeUndefined()
    await state.set('deltaLink', 'https://link')

    // The app closed and opened again (a new connection works).
    const again = new Vfs(new IdbVfsPersistence(await openPhoneDb(PHONE_DB, factory)), { synced })
    await again.load()
    expect(again.files().sort()).toEqual([`${MIRROR}/a.json`, `${MIRROR}/b.json`])
    expect(await new IdbSyncPersistence(await openPhoneDb(PHONE_DB, factory)).get('deltaLink')).toBe('https://link')
  })

  it('połączenie zamknięte przez przeglądarkę (onclose): następny zapis idzie przez nowe', async () => {
    const factory = new FakeIdb() as unknown as IDBFactory
    const raw = await openPhoneDb(PHONE_DB, factory)
    const { db, lose } = holdable(raw)
    let opened = 0
    const handle = new PhoneDb(db, () => (opened++, openPhoneDb(PHONE_DB, factory)))
    lose()
    ;(raw as unknown as { onclose: (() => void) | null }).onclose?.()
    await new IdbVfsPersistence(handle).write([entry('/fi/b.json')], [])
    expect(opened).toBe(1)
    expect((await new IdbVfsPersistence(await openPhoneDb(PHONE_DB, factory)).load()).map((e) => e.path)).toEqual(['/fi/b.json'])
  })

  it('nowe połączenie też nie działa albo się nie otwiera: polski StorageError („lost”), bez tekstu WebKit', async () => {
    const factory = new FakeIdb() as unknown as IDBFactory
    const first = holdable(await openPhoneDb(PHONE_DB, factory))
    const second = holdable(await openPhoneDb(PHONE_DB, factory))
    second.lose()
    first.lose()
    const write = new IdbVfsPersistence(new PhoneDb(first.db, async () => second.db)).write([entry('/fi/b.json')], [])
    await expect(write).rejects.toBeInstanceOf(StorageError)
    await expect(write).rejects.toMatchObject({ lost: true, message: expect.stringMatching(/^Pamięć telefonu/) })
    // No answer to the open within the time: lost too.
    const hanging = new PhoneDb(first.db, () => new Promise<IDBDatabase>(() => undefined), 20)
    await expect(new IdbVfsPersistence(hanging).write([entry('/fi/c.json')], [])).rejects.toMatchObject({ name: 'StorageError', lost: true })
  })

  it('nowe połączenie się nie otwiera: pamiętane – kolejne prace odmawiają od razu; retry() albo czas – jedna nowa próba', async () => {
    const factory = new FakeIdb() as unknown as IDBFactory
    const { db, lose } = holdable(await openPhoneDb(PHONE_DB, factory))
    let opened = 0
    let works = false
    const handle = new PhoneDb(db, () => (opened++, works ? openPhoneDb(PHONE_DB, factory) : new Promise<IDBDatabase>(() => undefined)), 20, 60_000)
    lose()
    const files = new IdbVfsPersistence(handle)
    await expect(files.write([entry('/fi/a.json')], [])).rejects.toMatchObject({ name: 'StorageError', lost: true })
    expect(opened).toBe(1)
    // Every later work of the mirror and of the sync's state: refused at once (no 5 s each – the background has ~30 s).
    await expect(files.write([entry('/fi/b.json')], [])).rejects.toMatchObject({ name: 'StorageError', lost: true })
    await expect(new IdbSyncPersistence(handle).set('deltaLink', 'x')).rejects.toMatchObject({ name: 'StorageError', lost: true })
    expect(opened).toBe(1)
    // The next run of the sync (the return to the front) tries once more – the storage works again.
    works = true
    handle.retry()
    await expect(files.write([entry('/fi/c.json')], [])).resolves.toBeUndefined()
    expect(opened).toBe(2)
    // Without `retry()`: a new try once the pause is over.
    const timed = holdable(await openPhoneDb(PHONE_DB, factory))
    let again = 0
    const later = new PhoneDb(timed.db, () => (again++, new Promise<IDBDatabase>(() => undefined)), 5, 30)
    timed.lose()
    await expect(new IdbVfsPersistence(later).write([entry('/fi/d.json')], [])).rejects.toMatchObject({ lost: true })
    await expect(new IdbVfsPersistence(later).write([entry('/fi/d.json')], [])).rejects.toMatchObject({ lost: true })
    expect(again).toBe(1)
    await new Promise((r) => setTimeout(r, 40))
    await expect(new IdbVfsPersistence(later).write([entry('/fi/d.json')], [])).rejects.toMatchObject({ lost: true })
    expect(again).toBe(2)
  })

  it('zapis przerwany bez utraty połączenia (brak miejsca): StorageError bez „lost”, bez ponownego otwierania', async () => {
    const fake = new FakeIdb()
    const factory = fake as unknown as IDBFactory
    let opened = 0
    const handle = new PhoneDb(await openPhoneDb(PHONE_DB, factory), () => (opened++, openPhoneDb(PHONE_DB, factory)))
    fake.abortNext = Object.assign(new Error('quota'), { name: 'QuotaExceededError' })
    await expect(new IdbVfsPersistence(handle).write([entry('/fi/b.json')], [])).rejects.toMatchObject({ name: 'StorageError', lost: false, message: expect.stringMatching(/Brak miejsca/) })
    expect(opened).toBe(0)
    // Aborted with no error of its own (iOS suspended the app): said so, waiting to be written again.
    fake.abortNext = true
    await expect(new IdbVfsPersistence(handle).write([entry('/fi/c.json')], [])).rejects.toMatchObject({ name: 'StorageError', lost: false, message: expect.stringMatching(/przerwany/) })
  })

  it('lustro mówi o nieudanym zapisie (onPersistError) – także o zapisie, którego nikt nie czekał', async () => {
    const fake = new FakeIdb()
    const factory = fake as unknown as IDBFactory
    const errors: unknown[] = []
    const vfs = new Vfs(new IdbVfsPersistence(new PhoneDb(await openPhoneDb(PHONE_DB, factory), () => openPhoneDb(PHONE_DB, factory))), { synced, onPersistError: (e) => errors.push(e) })
    await vfs.load()
    await vfs.mkdir(MIRROR, { recursive: true })
    fake.abortNext = Object.assign(new Error('quota'), { name: 'QuotaExceededError' })
    await expect(vfs.writeFile(`${MIRROR}/a.json`, 'a')).rejects.toBeInstanceOf(StorageError)
    expect(errors).toHaveLength(1)
    expect(errors[0]).toBeInstanceOf(StorageError)
  })
})
