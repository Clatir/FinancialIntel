// The quick entry's address (1.29.0, T2 – `openUrl.ts`): each opening of the app handed on once, whichever of Capacitor's two
// ways it came by – its event (kept until the first listener) or the launch's address, which iOS repeats for the whole run (also
// after the page's reload at signing out); a tap or an address before the window listens waits for it, but not for ever.
import { describe, expect, it, vi } from 'vitest'
import { ENTRY_URL, isEntryUrl, listenUrls, type UrlSource } from '../../src/mobile/openUrl'
import { PhoneHost, phoneTapTag, type KeyValue, type Notifications } from '../../src/mobile/host/host'
import { REDIRECT_URI } from '../../src/mobile/sync/auth'

const AUTH = `${REDIRECT_URI}?code=x&state=y`

/** Capacitor's `App` of one run of the application: its pages (reloads) share the launch's address and the session. */
function run(launch: string | null) {
  const listeners = new Set<(e: { url: string }) => void>()
  const session = new Map<string, string>()
  let clock = 1_000_000
  return {
    session: { getItem: (k: string) => session.get(k) ?? null, setItem: (k: string, v: string) => void session.set(k, v) },
    now: () => clock,
    pass: (ms: number) => void (clock += ms),
    event: (url: string) => listeners.forEach((cb) => cb({ url })),
    /** A page of the app: what it was opened with. */
    page(): { urls: string[] } {
      listeners.clear()
      const urls: string[] = []
      const app: UrlSource = { addListener: (_e, cb) => void listeners.add(cb), getLaunchUrl: async () => (launch ? { url: launch } : undefined) }
      listenUrls(app, (u) => urls.push(u), this.session, this.now)
      return { urls }
    }
  }
}
const settled = () => new Promise((r) => setTimeout(r, 0))

describe('adresy, którymi otwarto aplikację', () => {
  it('zimny start: raz, choć adres przychodzi i zdarzeniem, i jako adres startu – w dowolnej kolejności', async () => {
    const first = run(ENTRY_URL)
    const a = first.page()
    first.event(ENTRY_URL)
    await settled()
    expect(a.urls).toEqual([ENTRY_URL])

    const second = run(ENTRY_URL)
    const b = second.page()
    await settled()
    second.event(ENTRY_URL)
    expect(b.urls).toEqual([ENTRY_URL])
  })

  it('zimny start bez zdarzenia (starsza powłoka): adres startu wystarcza', async () => {
    const app = run(ENTRY_URL)
    const p = app.page()
    await settled()
    expect(p.urls).toEqual([ENTRY_URL])
  })

  it('przeładowanie strony (wylogowanie) nie otwiera wpisu drugi raz', async () => {
    const app = run(ENTRY_URL)
    app.page()
    await settled()
    const again = app.page()
    await settled()
    expect(again.urls).toEqual([])
    app.pass(60_000)
    app.event(ENTRY_URL)
    expect(again.urls).toEqual([ENTRY_URL])
  })

  it('dwa szybkie otwarcia to jedno, późniejsze – nowe; powrót z logowania to inny adres', async () => {
    const app = run(null)
    const p = app.page()
    await settled()
    app.event(ENTRY_URL)
    app.pass(500)
    app.event(ENTRY_URL)
    app.pass(4000)
    app.event(ENTRY_URL)
    app.event(AUTH)
    expect(p.urls).toEqual([ENTRY_URL, ENTRY_URL, AUTH])
    expect(p.urls.map(isEntryUrl)).toEqual([true, true, false])
  })

  it('brak pamięci sesji i odmowa wtyczki nie psują startu', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const urls: string[] = []
    const broken = { getItem: () => { throw new Error('brak') }, setItem: () => { throw new Error('brak') } }
    listenUrls({ addListener: () => undefined, getLaunchUrl: async () => ({ url: ENTRY_URL }) }, (u) => urls.push(u), broken)
    listenUrls({ addListener: () => undefined, getLaunchUrl: async () => { throw new Error('brak wtyczki') } }, (u) => urls.push(u), null)
    await settled()
    expect(urls).toEqual([ENTRY_URL])
    expect(warn).toHaveBeenCalledTimes(1)
    warn.mockRestore()
  })
})

describe('otwarcie, zanim okno słucha', () => {
  const kv: KeyValue = { get: async () => null, set: async () => undefined, remove: async () => undefined }
  function host() {
    let clock = 5_000_000
    let tap: (tag: string) => void = () => undefined
    const notifications: Notifications = { show: async () => undefined, onTap: (cb) => void (tap = cb) }
    const h = new PhoneHost({ version: 't', kv, notifications, openUrl: async () => undefined, shareFile: async () => true, now: () => clock })
    return { h, tap: (t: string) => tap(t), pass: (ms: number) => void (clock += ms) }
  }
  async function heard(h: PhoneHost): Promise<string[]> {
    const tags: string[] = []
    h.api.onNotificationClick((t) => tags.push(t))
    await settled()
    return tags
  }

  it('adres i wieczorne powiadomienie czekają na okno; działające okno dostaje je od razu', async () => {
    const a = host()
    a.h.openEntry()
    expect(await heard(a.h)).toEqual(['quick'])
    const b = host()
    b.tap('evening:2026-12-21')
    b.pass(20_000)
    const tags = await heard(b.h)
    expect(tags).toEqual(['evening:2026-12-21'])
    b.h.openEntry()
    expect(tags).toEqual(['evening:2026-12-21', 'quick'])
  })

  it('po minucie (logowanie, wybór folderu) wpis już nie wyskakuje; inne powiadomienia – jak dotąd', async () => {
    const a = host()
    a.h.openEntry()
    a.pass(61_000)
    expect(await heard(a.h)).toEqual([])
    const b = host()
    b.tap('evening:2026-12-21')
    b.pass(61_000)
    expect(await heard(b.h)).toEqual([])
    const c = host()
    c.tap('radar')
    c.pass(600_000)
    expect(await heard(c.h)).toEqual(['radar'])
  })

  it('znaczniki telefonu: dzień wieczoru przechodzi, „evening:snooze” zasobnika – nie', () => {
    expect(phoneTapTag('evening:2026-12-21')).toBe('evening:2026-12-21')
    expect(phoneTapTag('evening')).toBe('evening')
    expect(phoneTapTag('evening:snooze')).toBe('briefing')
    expect(phoneTapTag('quick')).toBe('briefing')
  })
})
