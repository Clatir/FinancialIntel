// TEL-2 (correctness review 22.12.2026): zmiana z synchronizacji w trakcie `PhoneHost.open()` (magazyn jeszcze nieprzypisany) idzie prosto do lustra,
// z pominięciem kolejki magazynu – plik dodany po listowaniu i plik zmieniony po odczycie zostają poza oknem na stałe.
import { afterEach, expect, it, vi } from 'vitest'
import { PhoneHost, type KeyValue, type Notifications } from '../../src/mobile/host/host'
import { DataStore, SettingsFileError } from '../../src/main/datastore/store'
import { useVfs } from '../../src/mobile/node/fs'
import { MemoryPersistence, Vfs } from '../../src/mobile/vfs/vfs'
import { MIRROR } from '../../src/mobile/sync/engine'
import { createDefaultSettings } from '@shared/defaults'
import { newId } from '@shared/ids'
import { recordRelPath } from '@shared/paths'
import { serializeRecord } from '@shared/records'
import { MBANK_ACCOUNT_ID, SCHEMA_VERSION, transactionSchema, type Transaction } from '@shared/schema'

const CREATED = '2026-12-01T00:00:00.000Z'
const enc = new TextEncoder()

function memoryKv(): KeyValue {
  const d = new Map<string, string>()
  return { get: async (k) => d.get(k) ?? null, set: async (k, v) => void d.set(k, v), remove: async (k) => void d.delete(k) }
}
const notifications = (): Notifications => ({ show: async () => undefined, onTap: () => undefined })

function tx(over: Partial<Transaction> = {}): Transaction {
  return transactionSchema.parse({ schemaVersion: SCHEMA_VERSION, id: newId(), createdAt: CREATED, updatedAt: CREATED, updatedBy: 'DOM-PC', date: '2026-12-20', accountId: MBANK_ACCOUNT_ID, amount: -4599, note: '', ...over })
}

it('TEL-2: zmiany pobrane w trakcie otwierania magazynu trafiają do okna (dodany wydatek i nowa kwota)', async () => {
  const vfs = new Vfs(new MemoryPersistence(), { synced: (p) => p.startsWith(`${MIRROR}/`) })
  await vfs.load()
  useVfs(vfs)
  const a = tx({ amount: -1000 })
  const others = Array.from({ length: 5 }, () => tx())
  await vfs.mkdir(`${MIRROR}/transactions/2026`, { recursive: true })
  await vfs.writeFile(`${MIRROR}/fi.json`, enc.encode(serializeRecord('fi', createDefaultSettings(CREATED))))
  for (const t of [a, ...others]) await vfs.writeFile(`${MIRROR}/${recordRelPath('transactions', t)}`, enc.encode(serializeRecord('transactions', t)))

  const host = new PhoneHost({ version: '1.26.0', kv: memoryKv(), notifications: notifications(), openUrl: async () => undefined })

  // The computer's evening: a new expense (250,00 zł) and operation A changed to −20,00 zł – the sync's pull lays both in the
  // mirror through `host.applyExternal` (as `SyncEngine.write` does) while the window's `loadCurrent` → `open()` reads the folder.
  const added = tx({ amount: -25000, date: '2026-12-21' })
  const aChanged = { ...a, amount: -2000, updatedAt: '2026-12-21T20:00:00.000Z' }
  const aPath = `${MIRROR}/${recordRelPath('transactions', a)}`
  let pulled: Promise<void> | null = null
  const read = vfs.readFile.bind(vfs)
  vfs.readFile = async (path: string): Promise<Uint8Array> => {
    const bytes = await read(path)
    if (path === aPath && !pulled) {
      // The store has listed the folder and just read A: the pull's files land now (not awaited here – a store that queues
      // them behind its open must not hang the test).
      pulled = host.applyExternal([recordRelPath('transactions', added), recordRelPath('transactions', a)], async () => {
        await vfs.writeFile(`${MIRROR}/${recordRelPath('transactions', added)}`, enc.encode(serializeRecord('transactions', added)))
        await vfs.writeFile(aPath, enc.encode(serializeRecord('transactions', aChanged)))
      })
    }
    return bytes
  }

  await host.open()
  expect(pulled).not.toBeNull()
  await pulled
  vfs.readFile = read
  // Later: the heartbeat's refresh and another pull of an unrelated file – nothing reads the two files again.
  await host.beat(true)
  const later = tx({ amount: -100, date: '2026-12-22' })
  await host.applyExternal([recordRelPath('transactions', later)], () =>
    vfs.writeFile(`${MIRROR}/${recordRelPath('transactions', later)}`, enc.encode(serializeRecord('transactions', later)))
  )
  await host.store!.idle()
  const snap = await host.store!.snapshot()
  await host.close()
  const amounts = new Map(snap.records.transactions.map((e) => [e.record.id, e.record.amount]))
  // The mirror has both changes …
  expect(vfs.get(`${MIRROR}/${recordRelPath('transactions', added)}`)?.data).toBeTruthy()
  // … and so must the window (Pulpit, Operacje).
  expect(amounts.get(added.id)).toBe(-25000)
  expect(amounts.get(a.id)).toBe(-2000)
})

afterEach(() => {
  vi.restoreAllMocks()
})

async function seeded() {
  const vfs = new Vfs(new MemoryPersistence(), { synced: (p) => p.startsWith(`${MIRROR}/`) })
  await vfs.load()
  useVfs(vfs)
  await vfs.mkdir(`${MIRROR}/transactions/2026`, { recursive: true })
  await vfs.writeFile(`${MIRROR}/fi.json`, enc.encode(serializeRecord('fi', createDefaultSettings(CREATED))))
  const host = new PhoneHost({ version: '1.26.0', kv: memoryKv(), notifications: notifications(), openUrl: async () => undefined })
  return { vfs, host }
}

/** `DataStore.open` with its calls counted: the first fails (`failFirst`), the others wait for `release`. */
function holdOpens(failFirst: boolean) {
  const original = DataStore.prototype.open
  let release!: () => void
  const gate = new Promise<void>((resolve) => (release = resolve))
  const state = { calls: 0 }
  vi.spyOn(DataStore.prototype, 'open').mockImplementation(async function (this: DataStore, ...args: Parameters<DataStore['open']>) {
    state.calls++
    if (failFirst && state.calls === 1) throw new SettingsFileError('broken', 'Nie można wczytać fi.json: Uszkodzony JSON')
    await gate
    return original.apply(this, args)
  })
  return { state, release }
}

const settle = async () => {
  for (let i = 0; i < 20; i++) await new Promise((resolve) => setTimeout(resolve, 0))
}

it('TEL-2: po nieudanym otwarciu czekające otwarcia robią jedno nowe, a zmiana z synchronizacji czeka na nie (nie pisze obok magazynu)', async () => {
  const { vfs, host } = await seeded()
  const { state, release } = holdOpens(true)
  const first = host.open().then(
    () => 'ok',
    () => 'failed'
  )
  const second = host.open()
  const third = host.open()
  const added = tx({ amount: -25000, date: '2026-12-21' })
  let applied = false
  const pulled = host
    .applyExternal([recordRelPath('transactions', added)], () => vfs.writeFile(`${MIRROR}/${recordRelPath('transactions', added)}`, enc.encode(serializeRecord('transactions', added))))
    .then(() => void (applied = true))
  expect(await first).toBe('failed')
  await settle()
  // The next open is under way: the sync's file waits for it, never into the mirror behind its back.
  expect(applied).toBe(false)
  release()
  const [a, b] = await Promise.all([second, third])
  await pulled
  // One data store for both waiting opens.
  expect(state.calls).toBe(2)
  expect(a.generation).not.toBe(b.generation)
  await host.store!.idle()
  const snap = await host.store!.snapshot()
  expect(snap.records.transactions.map((e) => e.record.id)).toContain(added.id)
  await host.close()
})

it('TEL-2: zamknięcie w trakcie otwierania czeka na nie, a otwarcie niczego nie zostawia (magazyn, puls obecności)', async () => {
  const { host } = await seeded()
  const { release } = holdOpens(false)
  const opened = host.open().then(
    () => 'ok',
    (e: unknown) => (e instanceof Error ? e.message : String(e))
  )
  await settle()
  let closed = false
  const closing = host.close().then(() => void (closed = true))
  await settle()
  expect(closed).toBe(false)
  release()
  await closing
  expect(await opened).toMatch(/zamknięty w trakcie wczytywania/)
  expect(host.store).toBeNull()
})
