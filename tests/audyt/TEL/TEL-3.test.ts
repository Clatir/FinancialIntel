// bug TEL-3: nieczytelny fi.json na telefonie – `loadCurrent` rzuca (wyjątek `SettingsFileError` z `DataStore.open()`), zamiast
// odpowiedzieć `{ ok: false, … }` jak komputer; `boot()` okna go nie łapie, więc telefon zostaje w „Wczytywanie folderu…”.
import { expect, it } from 'vitest'
import { PhoneHost, type KeyValue, type Notifications } from '../../../src/mobile/host/host'
import { useVfs } from '../../../src/mobile/node/fs'
import { MemoryPersistence, Vfs } from '../../../src/mobile/vfs/vfs'
import { MIRROR } from '../../../src/mobile/sync/engine'
import { createDefaultSettings } from '@shared/defaults'
import { serializeRecord } from '@shared/records'
import { SCHEMA_VERSION } from '@shared/schema'

const CREATED = '2026-12-01T00:00:00.000Z'
const enc = new TextEncoder()

function memoryKv(): KeyValue {
  const d = new Map<string, string>()
  return { get: async (k) => d.get(k) ?? null, set: async (k, v) => void d.set(k, v), remove: async (k) => void d.delete(k) }
}
const notifications = (): Notifications => ({ show: async () => undefined, onTap: () => undefined })

it.fails('TEL-3: fi.json nowszej wersji, którego schemat telefonu nie przyjmuje – loadCurrent odpowiada { ok: false } z powodem', async () => {
  const vfs = new Vfs(new MemoryPersistence())
  await vfs.load()
  useVfs(vfs)
  // A computer with a newer version wrote fi.json in a form this (older, AltStore-updated by hand) phone's schema refuses.
  const fi = JSON.parse(serializeRecord('fi', createDefaultSettings(CREATED))) as Record<string, unknown>
  fi.schemaVersion = SCHEMA_VERSION + 1
  fi.settings = 'nowy-format'
  await vfs.mkdir(MIRROR, { recursive: true })
  await vfs.writeFile(`${MIRROR}/fi.json`, enc.encode(`${JSON.stringify(fi, null, 2)}\n`))

  const host = new PhoneHost({ version: '1.26.0', kv: memoryKv(), notifications: notifications(), openUrl: async () => undefined })
  // The window's `boot()` → `loadCurrent()`: an answer the window can show (`phase: 'setup'` with the message), as the computer's
  // `openFolder` gives (`{ ok: false, reason, message }`) – never a rejection that leaves `phase` at 'boot'.
  const res = await host.api.loadCurrent().catch((e: unknown) => ({ rejected: e instanceof Error ? e.message : String(e) }))
  expect(res).toMatchObject({ ok: false })
  expect(res && 'message' in res ? res.message : '').toMatch(/fi\.json/)
})
