// 1.22.0 (T579, RegulatedDay P-37): the refresh token (Files.ReadWrite – the whole OneDrive, up to 90 days) in the iOS keychain
// (`Platform.secret`, the app's own plugin `FiNative`), never in Capacitor's Preferences (`Platform.kv` – UserDefaults, a plist in iCloud and
// iTunes backups). Kept by a version before: moved at the first start, no sign-in again; a keychain left by a removed install (iOS keeps it,
// the Preferences go with the app): forgotten. A keychain that refuses a write – the values, as before. The browser and E2E – the values.
// The real `phone.ts` over the fake OneDrive; the keychain a map. Adapted from RegulatedDay tests/mobile/phone-auth-storage.test.ts @ eb54cd3.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type * as PhoneModule from '../../src/mobile/phone'
import type { KeyValue, PhoneHost } from '../../src/mobile/host/host'
import type { Platform } from '../../src/mobile/platform'
import { REDIRECT_URI } from '../../src/mobile/sync/auth'
import { FakeDrive } from './fakeGraph'

const FOLDER = 'FinancialIntel'
const CLIENT = '0a1b2c3d-1111-2222-3333-444455556666'
const AUTH = 'fi.phone.auth'
const MARK = 'fi.phone.secret'
const ACCOUNT = 'fi.phone.account'
const SIGNED_OUT = 'fi.phone.signedOut'

let drive: FakeDrive
let kv: Map<string, string>
let keychain: Map<string, string>
/** The keychain refuses writes (a build without its entitlement). */
let refuse: boolean
/** The keychain refuses to remove its item. */
let keychainRemoveFails: boolean
let phone: typeof PhoneModule
let host: PhoneHost

const values = (m: Map<string, string>): KeyValue => ({ get: async (k) => m.get(k) ?? null, set: async (k, v) => void m.set(k, v), remove: async (k) => void m.delete(k) })

function keychainKv(): KeyValue {
  return {
    ...values(keychain),
    set: async (k, v) => {
      if (refuse) throw new Error('Keychain write failed (-34018)')
      keychain.set(k, v)
    },
    remove: async (k) => {
      if (keychainRemoveFails) throw new Error('Keychain removal failed (-25308)')
      keychain.delete(k)
    }
  }
}

function platform(withSecret = true): Platform {
  return {
    native: withSecret,
    version: '1.22.0',
    kv: values(kv),
    ...(withSecret ? { secret: keychainKv() } : {}),
    notifications: { show: async () => undefined, onTap: () => undefined, plan: async () => undefined, clearDelivered: async () => undefined, permission: async () => true },
    openUrl: async () => undefined,
    shareFile: async () => true,
    graphHttp: (req) => drive.http(req),
    tokenHttp: (req) => drive.http(req),
    graphBase: drive.base,
    authority: drive.base,
    signIn: async (url) => `${REDIRECT_URI}?code=code-1&state=${encodeURIComponent(new URL(url).searchParams.get('state') ?? '')}`,
    onForeground: () => undefined,
    onOpenUrl: () => undefined,
    builtInClientId: CLIENT
  }
}

const saved = (refreshToken: string) => JSON.stringify({ clientId: CLIENT, refreshToken, account: 'kapitan@example.com', accountId: 'user-1' })
/** The phone's values holding a refresh token (in a backup's plist). */
const leaked = () => [...kv.entries()].filter(([, v]) => /refreshToken/.test(v)).map(([k]) => k)

async function freshHost(): Promise<PhoneHost> {
  const { PhoneHost } = await import('../../src/mobile/host/host')
  return new PhoneHost({ version: '1.22.0', kv: values(kv), notifications: platform().notifications, openUrl: async () => undefined })
}

beforeEach(async () => {
  vi.resetModules()
  vi.spyOn(console, 'warn').mockImplementation(() => undefined)
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
  vi.stubGlobal('location', { reload: vi.fn() })
  kv = new Map()
  keychain = new Map()
  refuse = false
  keychainRemoveFails = false
  drive = new FakeDrive()
  phone = await import('../../src/mobile/phone')
  host = await freshHost()
}, 60_000)

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('token odświeżania w pęku kluczy iOS, nie w Preferences', () => {
  it('po zalogowaniu żaden wpis Preferences nie ma tokenu – jest w pęku kluczy; konto i znak instalacji w Preferences', async () => {
    await phone.startPhone(host, platform())
    expect(phone.usePhone.getState().phase).toBe('signin')
    expect(await phone.signIn(CLIENT)).toBe(true)
    expect(leaked()).toEqual([])
    expect(JSON.parse(keychain.get(AUTH) ?? 'null')).toMatchObject({ clientId: CLIENT, refreshToken: 'refresh-1', accountId: 'user-1' })
    // Whose it is – in the phone's values: they come back with a restored backup, the keychain's item (this device only) does not.
    expect(JSON.parse(kv.get(ACCOUNT) ?? 'null')).toEqual({ account: 'kapitan@example.com', accountId: 'user-1' })
    // This install's mark: the next start keeps the keychain's sign-in.
    expect(kv.get(MARK)).toBe('1')
  })

  it('logowanie z wersji sprzed 1.22.0 (w Preferences) przechodzi do pęku kluczy przy pierwszym starcie – bez ponownego logowania', async () => {
    kv.set(AUTH, saved('refresh-1'))
    await phone.startPhone(host, platform())
    // Signed in still (the folder's screen, not the sign-in's).
    expect(phone.usePhone.getState()).toMatchObject({ phase: 'folder', account: 'kapitan@example.com', clientId: CLIENT })
    expect(leaked()).toEqual([])
    expect(JSON.parse(keychain.get(AUTH)!)).toMatchObject({ refreshToken: 'refresh-1', accountId: 'user-1' })
    expect(JSON.parse(kv.get(ACCOUNT)!)).toEqual({ account: 'kapitan@example.com', accountId: 'user-1' })
    expect(kv.get(MARK)).toBe('1')
  })

  it('przeniesione logowanie działa: token z pęku odnawia dostęp do OneDrive', async () => {
    kv.set(AUTH, saved('refresh-1'))
    await phone.startPhone(host, platform())
    // Another start (the values have no token now): the keychain's token is the sign-in.
    vi.resetModules()
    const again = (await import('../../src/mobile/phone')) as typeof PhoneModule
    await again.startPhone(await freshHost(), platform())
    expect(again.usePhone.getState()).toMatchObject({ phase: 'folder', account: 'kapitan@example.com' })
    expect(await again.chooseFolder('Nie-ma-takiego')).toBe(false)
    // Graph answered (the folder is not there) – the token worked; never „sign in again”.
    expect(again.usePhone.getState().message).toMatch(/nie ma folderu/)
    expect(drive.log).toContain('POST /token')
  })

  it('pęk kluczy po usuniętej instalacji (Preferences puste, bez znaku instalacji): logowanie zapomniane, aplikacja startuje wylogowana', async () => {
    keychain.set(AUTH, saved('refresh-old'))
    await phone.startPhone(host, platform())
    expect(phone.usePhone.getState()).toMatchObject({ phase: 'signin', account: null })
    expect(keychain.has(AUTH)).toBe(false)
    expect(kv.get(MARK)).toBe('1')
  })

  it('ta sama instalacja (znak w Preferences): logowanie z pęku kluczy zostaje', async () => {
    keychain.set(AUTH, saved('refresh-1'))
    kv.set(MARK, '1')
    await phone.startPhone(host, platform())
    expect(phone.usePhone.getState()).toMatchObject({ phase: 'folder', account: 'kapitan@example.com' })
    expect(keychain.has(AUTH)).toBe(true)
  })

  it('wylogowanie usuwa logowanie z pęku kluczy i konto z Preferences', async () => {
    await phone.startPhone(host, platform())
    expect(await phone.signIn(CLIENT)).toBe(true)
    await phone.signOut()
    expect(keychain.has(AUTH)).toBe(false)
    expect(kv.has(AUTH)).toBe(false)
    expect(kv.has(ACCOUNT)).toBe(false)
    expect(location.reload).toHaveBeenCalledOnce()
  })

  it('pęk kluczy odmawia zapisu: logowanie działa jak dotąd (Preferences), a następny start próbuje przenieść je jeszcze raz', async () => {
    refuse = true
    await phone.startPhone(host, platform())
    expect(await phone.signIn(CLIENT)).toBe(true)
    expect(leaked()).toEqual([AUTH])
    refuse = false
    vi.resetModules()
    const again = (await import('../../src/mobile/phone')) as typeof PhoneModule
    await again.startPhone(await freshHost(), platform())
    expect(leaked()).toEqual([])
    expect(keychain.has(AUTH)).toBe(true)
    expect(again.usePhone.getState()).toMatchObject({ phase: 'folder', account: 'kapitan@example.com' })
  })

  it('pęk kluczy nie odpowiada przy starcie (odczyt i zapis padają): token z Preferences zostaje, użytkownik nie jest wylogowany', async () => {
    kv.set(AUTH, saved('refresh-1'))
    const broken: KeyValue = { get: async () => Promise.reject(new Error('"FiNative" plugin is not implemented on ios')), set: async () => Promise.reject(new Error('x')), remove: async () => Promise.reject(new Error('x')) }
    await phone.startPhone(host, { ...platform(), secret: broken })
    expect(phone.usePhone.getState()).toMatchObject({ phase: 'folder', account: 'kapitan@example.com' })
    expect(leaked()).toEqual([AUTH])
  })

  it('bez pęku kluczy (przeglądarka, testy E2E) – logowanie w Preferences jak dotąd, bez znaku instalacji', async () => {
    await phone.startPhone(host, platform(false))
    expect(await phone.signIn(CLIENT)).toBe(true)
    expect(leaked()).toEqual([AUTH])
    expect(kv.has(MARK)).toBe(false)
    expect(kv.has(ACCOUNT)).toBe(false)
  })
})

describe('konto poza pękiem kluczy, kolejność zapisu, wylogowanie mimo odmowy pęku', () => {
  /** The app's start again (a reload, an update, a restored backup): the modules fresh, the values and the keychain as they are. */
  async function restart(): Promise<typeof PhoneModule> {
    await host.close()
    vi.resetModules()
    const again = (await import('../../src/mobile/phone')) as typeof PhoneModule
    host = await freshHost()
    await again.startPhone(host, platform())
    return again
  }

  it('kopia zapasowa przywrócona (folder w Preferences, pęk kluczy pusty): logowanie innym kontem odmówione – folder jest konta pierwszego', async () => {
    drive.put(`${FOLDER}/fi.json`, '{}')
    await phone.startPhone(host, platform())
    expect(await phone.signIn(CLIENT)).toBe(true)
    // The folder chosen (as `chooseFolder` keeps it).
    kv.set('fi.phone.folder', JSON.stringify({ path: FOLDER, id: drive.find(FOLDER)!.id }))
    // A backup restored on a new iPhone: the values (and the mark) come back, the keychain's item (this device only) does not.
    keychain.clear()
    const again = await restart()
    expect(again.usePhone.getState()).toMatchObject({ phase: 'signin', folder: { path: FOLDER } })
    drive.userId = 'user-2'
    expect(await again.signIn(CLIENT)).toBe(false)
    expect(again.usePhone.getState().message).toMatch(/folder „FinancialIntel” jest na koncie kapitan@example\.com/)
    // Nothing of the other account kept.
    expect(keychain.has(AUTH)).toBe(false)
    expect(JSON.parse(kv.get(ACCOUNT)!)).toEqual({ account: 'kapitan@example.com', accountId: 'user-1' })
  })

  it('kopia zapasowa przywrócona, to samo konto: logowanie przechodzi', async () => {
    drive.put(`${FOLDER}/fi.json`, '{}')
    await phone.startPhone(host, platform())
    expect(await phone.signIn(CLIENT)).toBe(true)
    kv.set('fi.phone.folder', JSON.stringify({ path: FOLDER, id: drive.find(FOLDER)!.id }))
    keychain.clear()
    const again = await restart()
    expect(await again.signIn(CLIENT)).toBe(true)
    expect(again.usePhone.getState().account).toBe('kapitan@example.com')
  })

  it('pęk kluczy odmawia zapisu nowszego tokenu: odczyt daje nowszy (z Preferences), nie stary z pęku', async () => {
    const { authStore } = await import('../../src/mobile/authStore')
    const store = authStore(values(kv), keychainKv())
    await store.set({ clientId: CLIENT, refreshToken: 'refresh-1', account: 'kapitan@example.com', accountId: 'user-1' })
    refuse = true
    // The token renewed (Microsoft rotates it) while the keychain refuses writes.
    await store.set({ clientId: CLIENT, refreshToken: 'refresh-2', account: 'kapitan@example.com', accountId: 'user-1' })
    expect(await store.get()).toMatchObject({ refreshToken: 'refresh-2', account: 'kapitan@example.com', accountId: 'user-1' })
  })

  it('pęk kluczy odmawia usunięcia przy wylogowaniu: po przeładowaniu aplikacja jest wylogowana, a start usuwa token z pęku', async () => {
    await phone.startPhone(host, platform())
    expect(await phone.signIn(CLIENT)).toBe(true)
    keychainRemoveFails = true
    await phone.signOut()
    expect(location.reload).toHaveBeenCalledOnce()
    // The keychain's item stayed (it refused) – the app still starts signed out.
    expect(keychain.has(AUTH)).toBe(true)
    keychainRemoveFails = false
    const again = await restart()
    expect(again.usePhone.getState()).toMatchObject({ phase: 'signin', account: null })
    // The keychain's item removed at that start (tried again).
    expect(keychain.has(AUTH)).toBe(false)
    expect(kv.has(SIGNED_OUT)).toBe(false)
  })
})

describe('przerwany zapis logowania, konto razem z tokenem', () => {
  const B = { clientId: CLIENT, refreshToken: 'refresh-B', account: 'ktos@example.com', accountId: 'user-2' }

  /**
   * The phone's values and the keychain whose `at`-th write (counted from 0 over both) ends the app: that write and every one after it
   * fail – nothing more is written (iOS ended the app there).
   */
  function ending(at: number): { values: KeyValue; secret: KeyValue; ended: () => boolean } {
    let n = 0
    let dead = false
    const step = (): void => {
      if (dead || n++ === at) {
        dead = true
        throw new Error('aplikacja zakończona')
      }
    }
    return {
      values: { get: async (k) => kv.get(k) ?? null, set: async (k, v) => (step(), void kv.set(k, v)), remove: async (k) => (step(), void kv.delete(k)) },
      secret: {
        get: async (k) => keychain.get(k) ?? null,
        set: async (k, v) => (step(), void keychain.set(k, v)),
        remove: async (k) => {
          step()
          if (keychainRemoveFails) throw new Error('Keychain removal failed (-25308)')
          keychain.delete(k)
        }
      },
      ended: () => dead
    }
  }

  it('logowanie po wylogowaniu z odmową pęku, przerwane w dowolnym miejscu: po starcie nigdy wylogowany token, a nowy – gdy już był w pęku', async () => {
    const { authStore, settleSecret } = await import('../../src/mobile/authStore')
    for (let at = 0; at < 8; at++) {
      kv.clear()
      keychain.clear()
      kv.set(MARK, '1')
      const plain = authStore(values(kv), keychainKv())
      await plain.set({ clientId: CLIENT, refreshToken: 'refresh-A', account: 'kapitan@example.com', accountId: 'user-1' })
      keychainRemoveFails = true
      await plain.set(null)
      keychainRemoveFails = false
      expect(await plain.get()).toBeNull()
      // Signed in again (another account) – the app ended at the `at`-th write.
      const io = ending(at)
      await authStore(io.values, io.secret)
        .set(B)
        .catch(() => undefined)
      const inKeychain = JSON.parse(keychain.get(AUTH) ?? 'null')?.refreshToken ?? null
      // The next start.
      await settleSecret(values(kv), keychainKv())
      const got = await authStore(values(kv), keychainKv()).get()
      expect([null, 'refresh-B'], `zakończona przy zapisie ${at}`).toContain(got?.refreshToken ?? null)
      if (inKeychain === 'refresh-B' || !io.ended()) expect(got, `zakończona przy zapisie ${at}`).toMatchObject({ refreshToken: 'refresh-B', accountId: 'user-2' })
      expect(leaked(), `zakończona przy zapisie ${at}`).toEqual([])
    }
  })

  it('nowe konto zapisane, token nie (pęk odmawia, zapis awaryjny przerwany): token i konto zostają jednego konta', async () => {
    const { authStore } = await import('../../src/mobile/authStore')
    kv.set(MARK, '1')
    const store = authStore(values(kv), keychainKv())
    await store.set({ clientId: CLIENT, refreshToken: 'refresh-A', account: 'kapitan@example.com', accountId: 'user-1' })
    refuse = true
    const io = ending(1)
    await expect(authStore(io.values, { ...io.secret, set: keychainKv().set }).set(B)).rejects.toThrow()
    const again = authStore(values(kv), keychainKv())
    expect(await again.get()).toMatchObject({ refreshToken: 'refresh-A', account: 'kapitan@example.com', accountId: 'user-1' })
    expect(await again.account()).toEqual({ account: 'kapitan@example.com', accountId: 'user-1' })
  })

  it('nowe konto zapisane, aplikacja zakończona przed tokenem: po starcie token i konto jednego konta, także w Preferences', async () => {
    const { authStore, settleSecret } = await import('../../src/mobile/authStore')
    kv.set(MARK, '1')
    await authStore(values(kv), keychainKv()).set({ clientId: CLIENT, refreshToken: 'refresh-A', account: 'kapitan@example.com', accountId: 'user-1' })
    const io = ending(1)
    await expect(authStore(io.values, io.secret).set(B)).rejects.toThrow()
    await settleSecret(values(kv), keychainKv())
    const again = authStore(values(kv), keychainKv())
    expect(await again.get()).toMatchObject({ refreshToken: 'refresh-A', accountId: 'user-1' })
    // A backup restored later (the keychain's item gone): whose the folder is stays the token's account.
    expect(JSON.parse(kv.get(ACCOUNT) ?? 'null')).toEqual({ account: 'kapitan@example.com', accountId: 'user-1' })
  })

  it('wylogowanie przerwane w dowolnym miejscu (nowszy token w Preferences, starszy w pęku): po starcie nigdy starszy token z pęku', async () => {
    const { authStore, settleSecret } = await import('../../src/mobile/authStore')
    for (let at = 0; at < 6; at++) {
      kv.clear()
      keychain.clear()
      kv.set(MARK, '1')
      // The keychain refused the newest write (Microsoft rotated the token): the values hold the newer one.
      keychain.set(AUTH, saved('refresh-old'))
      kv.set(AUTH, saved('refresh-new'))
      kv.set(ACCOUNT, JSON.stringify({ account: 'kapitan@example.com', accountId: 'user-1' }))
      const io = ending(at)
      await authStore(io.values, io.secret)
        .set(null)
        .catch(() => undefined)
      // The next start.
      await settleSecret(values(kv), keychainKv())
      const got = await authStore(values(kv), keychainKv()).get()
      expect([null, 'refresh-new'], `zakończona przy zapisie ${at}`).toContain(got?.refreshToken ?? null)
      if (!io.ended()) {
        expect(got, `zakończona przy zapisie ${at}`).toBeNull()
        // The keychain removed the token: no mark stays over it.
        expect(kv.has(SIGNED_OUT), `zakończona przy zapisie ${at}`).toBe(false)
      }
    }
  })

  it('wylogowanie, gdy pęk odmawia usunięcia: znak zostaje; usunięcie udane – znaku nie ma', async () => {
    const { authStore } = await import('../../src/mobile/authStore')
    kv.set(MARK, '1')
    const store = authStore(values(kv), keychainKv())
    await store.set({ clientId: CLIENT, refreshToken: 'refresh-A', account: 'kapitan@example.com', accountId: 'user-1' })
    keychainRemoveFails = true
    await store.set(null)
    expect(kv.get(SIGNED_OUT)).toBe('1')
    expect(await store.get()).toBeNull()
    keychainRemoveFails = false
    await store.set({ clientId: CLIENT, refreshToken: 'refresh-B', account: 'kapitan@example.com', accountId: 'user-1' })
    await store.set(null)
    expect(kv.has(SIGNED_OUT)).toBe(false)
    expect(keychain.has(AUTH)).toBe(false)
  })

  it('znak wylogowania nie zapisuje się, a pęk usuwa token: wylogowanie przechodzi', async () => {
    const { authStore } = await import('../../src/mobile/authStore')
    kv.set(MARK, '1')
    await authStore(values(kv), keychainKv()).set({ clientId: CLIENT, refreshToken: 'refresh-A', account: 'kapitan@example.com', accountId: 'user-1' })
    const noMark: KeyValue = {
      ...values(kv),
      set: async (k, v) => {
        if (k === SIGNED_OUT) throw new Error('Preferences: zapis nie powiódł się')
        kv.set(k, v)
      }
    }
    const store = authStore(noMark, keychainKv())
    await expect(store.set(null)).resolves.toBeUndefined()
    expect(keychain.has(AUTH)).toBe(false)
    expect(kv.has(AUTH)).toBe(false)
    expect(kv.has(ACCOUNT)).toBe(false)
    expect(await store.get()).toBeNull()
  })

  it('znak wylogowania nie zapisuje się i pęk odmawia usunięcia: wylogowanie pada, logowanie zostaje całe (konto, nowszy token z Preferences)', async () => {
    const { authStore } = await import('../../src/mobile/authStore')
    kv.set(MARK, '1')
    keychain.set(AUTH, saved('refresh-old'))
    kv.set(AUTH, saved('refresh-new'))
    kv.set(ACCOUNT, JSON.stringify({ account: 'kapitan@example.com', accountId: 'user-1' }))
    const noMark: KeyValue = {
      ...values(kv),
      set: async (k, v) => {
        if (k === SIGNED_OUT) throw new Error('Preferences: zapis nie powiódł się')
        kv.set(k, v)
      }
    }
    keychainRemoveFails = true
    const store = authStore(noMark, keychainKv())
    await expect(store.set(null)).rejects.toThrow(/Preferences/)
    // Never the keychain's older token: the sign-in stays as it was – the newer one, whose it is kept.
    expect((await store.get())?.refreshToken).toBe('refresh-new')
    expect(JSON.parse(kv.get(ACCOUNT) ?? 'null')).toEqual({ account: 'kapitan@example.com', accountId: 'user-1' })
  })

  it('wpis pęku z kontem, bez fi.phone.account w Preferences: start przepisuje konto', async () => {
    keychain.set(AUTH, saved('refresh-1'))
    kv.set(MARK, '1')
    await phone.startPhone(host, platform())
    expect(phone.usePhone.getState()).toMatchObject({ phase: 'folder', account: 'kapitan@example.com' })
    expect(JSON.parse(kv.get(ACCOUNT) ?? 'null')).toEqual({ account: 'kapitan@example.com', accountId: 'user-1' })
  })
})
