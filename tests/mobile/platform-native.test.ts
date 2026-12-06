// 1.22.0 (T579): the iPhone's platform over the app's own plugin `FiNative` (ios/App/App/FiNative.swift – its Swift is built only by
// CI's `ios` job): `secret` is the iOS keychain; the browser of the tests and of `dev:mobile` has none (the token stays in the values).
// Capacitor's modules are stand-ins. Adapted from RegulatedDay tests/mobile/platform-native.test.ts @ eb54cd3.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const native = vi.hoisted(() => ({
  isNative: true,
  keychain: new Map<string, string>(),
  /** The plugin's own (English) rejection – a build without `FiNative`. */
  reject: null as string | null,
  registered: [] as string[],
  /** iOS's delivered notifications removed (review R1 of G5 – signing out). */
  clearedDelivered: 0
}))

vi.mock('@capacitor/core', () => ({
  Capacitor: { isNativePlatform: () => native.isNative },
  CapacitorHttp: { request: async () => ({ status: 200, headers: {}, data: null }) },
  registerPlugin: (name: string) => {
    native.registered.push(name)
    if (name !== 'FiNative') throw new Error(`unknown plugin ${name}`)
    const guard = () => {
      if (native.reject) throw new Error(native.reject)
    }
    return {
      secretGet: async ({ key }: { key: string }) => (guard(), native.keychain.has(key) ? { value: native.keychain.get(key) } : {}),
      secretSet: async ({ key, value }: { key: string; value: string }) => (guard(), void native.keychain.set(key, value)),
      secretRemove: async ({ key }: { key: string }) => (guard(), void native.keychain.delete(key))
    }
  }
}))
vi.mock('@capacitor/local-notifications', () => ({
  LocalNotifications: { addListener: async () => ({ remove: async () => undefined }), removeAllDeliveredNotifications: async () => void native.clearedDelivered++ }
}))
vi.mock('@capacitor/app', () => ({ App: { addListener: async () => ({ remove: async () => undefined }) } }))
vi.mock('@capacitor/browser', () => ({ Browser: { open: async () => undefined, close: async () => undefined, addListener: async () => ({ remove: async () => undefined }) } }))
vi.mock('@capacitor/filesystem', () => ({ Directory: { Cache: 'CACHE' }, Filesystem: {} }))
vi.mock('@capacitor/share', () => ({ Share: {} }))
vi.mock('@capacitor/preferences', () => ({ Preferences: { get: async () => ({ value: null }), set: async () => undefined, remove: async () => undefined } }))

beforeEach(() => {
  // The plugin is registered once per module (lazily): each test starts the platform's modules afresh.
  vi.resetModules()
  native.isNative = true
  native.keychain = new Map()
  native.reject = null
  native.registered = []
  native.clearedDelivered = 0
  vi.stubGlobal('window', { __FI_PHONE_TEST__: { version: '1.22.0' }, addEventListener: () => undefined })
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => undefined, removeItem: () => undefined })
  vi.stubGlobal('document', { addEventListener: () => undefined })
})
afterEach(() => vi.unstubAllGlobals())

const platform = async () => (await import('../../src/mobile/platform')).createPlatform()

describe('pęk kluczy przez FiNative', () => {
  it('secret – pęk kluczy (odczyt, zapis, usunięcie)', async () => {
    const p = await platform()
    expect(await p.secret!.get('fi.phone.auth')).toBeNull()
    await p.secret!.set('fi.phone.auth', '{"refreshToken":"r"}')
    expect(native.keychain.get('fi.phone.auth')).toBe('{"refreshToken":"r"}')
    expect(await p.secret!.get('fi.phone.auth')).toBe('{"refreshToken":"r"}')
    await p.secret!.remove('fi.phone.auth')
    expect(native.keychain.size).toBe(0)
  })

  it('wtyczka zarejestrowana dopiero przy pierwszym użyciu – start aplikacji bez pęku kluczy jej nie woła', async () => {
    const p = await platform()
    expect(native.registered).toEqual([])
    await p.secret!.get('fi.phone.auth')
    await p.secret!.get('fi.phone.auth')
    expect(native.registered).toEqual(['FiNative'])
  })

  it('odmowa wtyczki to odrzucona obietnica (magazyn logowania ją łapie), nie wyjątek przy starcie', async () => {
    const p = await platform()
    native.reject = '"FiNative" plugin is not implemented on ios'
    await expect(p.secret!.get('fi.phone.auth')).rejects.toThrow(/FiNative/)
  })

  it('przeglądarka (testy E2E, dev:mobile) – bez pęku kluczy', async () => {
    native.isNative = false
    const p = await platform()
    expect(p.secret).toBeUndefined()
  })
})

describe('powiadomienia dostarczone (przegląd R1 G5 – wylogowanie)', () => {
  it('iPhone: clearDelivered zdejmuje wszystkie dostarczone (LocalNotifications.removeAllDeliveredNotifications)', async () => {
    const p = await platform()
    await p.notifications.clearDelivered()
    expect(native.clearedDelivered).toBe(1)
  })

  it('przeglądarka: clearDelivered nic nie robi', async () => {
    native.isNative = false
    const p = await platform()
    await expect(p.notifications.clearDelivered()).resolves.toBeUndefined()
    expect(native.clearedDelivered).toBe(0)
  })
})
