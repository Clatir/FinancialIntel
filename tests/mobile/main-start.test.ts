// The phone's start (H-1 of the review of 1.24.0, T680 – as RegulatedDay src/mobile/main.tsx): the screens are mounted beside
// the start, never after it – a start that takes long (a first copy broken off going on, a database slow to open) shows its
// phase, not a blank page. The page's modules stubbed: only the order of `main.tsx` is tested here.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const startPhone = vi.fn<() => Promise<void>>()
const setState = vi.fn()
const mount = vi.fn()
const openEntry = vi.fn()
/** The app opened with an address (the platform's listener). */
let opened: (url: string) => void = () => undefined

vi.mock('../../src/mobile/platform', () => ({
  createPlatform: () => ({ version: 't', kv: { get: async () => null, set: async () => undefined, remove: async () => undefined }, notifications: {}, openUrl: async () => undefined, shareFile: async () => true, onOpenUrl: (cb: (url: string) => void) => void (opened = cb) })
}))
vi.mock('../../src/mobile/keyboard', () => ({ startKeyboard: () => undefined }))
vi.mock('../../src/renderer/lib/heldEnter', () => ({ installHeldEnter: () => undefined }))
vi.mock('../../src/renderer/lib/clickEcho', () => ({ installClickEcho: () => undefined }))
vi.mock('../../src/mobile/host/host', () => ({
  PhoneHost: class {
    api = {}
    openEntry = openEntry
  }
}))
vi.mock('../../src/mobile/hostRef', () => ({ setPhoneHost: () => undefined }))
vi.mock('../../src/mobile/phone', () => ({ startPhone: () => startPhone(), usePhone: { setState: (s: unknown) => setState(s) } }))
vi.mock('../../src/mobile/textSize', () => ({ loadTextSize: async () => undefined }))
vi.mock('../../src/mobile/app/PhoneApp', () => ({ mount: (started: Promise<void>) => mount(started) }))

beforeEach(() => {
  vi.resetModules()
  startPhone.mockReset()
  setState.mockReset()
  mount.mockReset()
  openEntry.mockReset()
  vi.stubGlobal('window', {})
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('H-1: ekrany telefonu montowane obok startu', () => {
  it('start trwa (pierwsza kopia przerwana dochodzi, baza wolno się otwiera) – ekrany już są; dostają obietnicę końca startu', async () => {
    let finish!: () => void
    startPhone.mockReturnValue(new Promise<void>((r) => (finish = r)))
    await import('../../src/mobile/main')
    await vi.waitFor(() => expect(mount).toHaveBeenCalledTimes(1))
    expect(startPhone).toHaveBeenCalledTimes(1)
    const started = mount.mock.calls[0]![0] as Promise<void>
    let done = false
    void started.then(() => (done = true))
    await new Promise((r) => setTimeout(r, 20))
    expect(done).toBe(false)
    finish()
    await vi.waitFor(() => expect(done).toBe(true))
  })

  it('start padł – ekran logowania z powodem; ekrany i tak zamontowane, koniec startu nie odrzuca', async () => {
    startPhone.mockRejectedValue(new Error('pamięć zablokowana'))
    await import('../../src/mobile/main')
    await vi.waitFor(() => expect(mount).toHaveBeenCalledTimes(1))
    await expect(mount.mock.calls[0]![0]).resolves.toBeUndefined()
    expect(setState).toHaveBeenCalledWith({ phase: 'signin', message: 'pamięć zablokowana' })
  })
})

describe('adres szybkiego wpisu (1.29.0, T2)', () => {
  it('nasłuch od początku startu, jeszcze przed końcem startu; tylko adres wpisu go otwiera – powrót z logowania i obce adresy nic nie robią', async () => {
    startPhone.mockReturnValue(new Promise<void>(() => undefined))
    await import('../../src/mobile/main')
    for (const url of ['financialintel://auth?code=1&state=2', 'financialintel://auth', 'financialintel://wpis?kwota=100', 'financialintel://wpis/lidl', 'financialintel://', 'https://wpis', 'financialintel://wpisy']) opened(url)
    expect(openEntry).not.toHaveBeenCalled()
    for (const url of ['financialintel://wpis', 'financialintel://wpis/', 'FinancialIntel://WPIS']) opened(url)
    expect(openEntry).toHaveBeenCalledTimes(3)
  })
})
