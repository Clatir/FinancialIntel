/**
 * The address that opens the quick entry (1.29.0, T2): a shortcut on the iPhone's lock screen, its action button or a triple
 * tap on its back opens `financialintel://wpis` (`Info.plist` has the scheme for the sign-in already). It says one thing –
 * open the entry: no amount, no name is read from it and nothing is ever saved by it. Any other address, the sign-in's
 * `financialintel://auth?…` too, is not it.
 */
export const ENTRY_URL = 'financialintel://wpis'

export const isEntryUrl = (url: string): boolean => /^financialintel:\/\/wpis\/?$/i.test(url)

/** The launch's address taken (this run of the app): iOS says it again after the page's reload (signing out). */
const TAKEN_KEY = 'fi.phone.launchUrl'
/** The same address by both ways within this is one opening. */
const SAME_OPENING_MS = 3000

/** Capacitor's `App`, as much of it as the addresses need. */
export interface UrlSource {
  addListener(event: 'appUrlOpen', cb: (e: { url: string }) => void): unknown
  getLaunchUrl(): Promise<{ url: string } | undefined>
}

/**
 * Every address the app is opened with, once: the event (Capacitor keeps the one of a cold start until the first listener)
 * and the launch's address for a shell whose event came too early. The launch's address stays in iOS for the whole run – it is
 * taken only by the first page of it.
 */
export function listenUrls(app: UrlSource, cb: (url: string) => void, session: Pick<Storage, 'getItem' | 'setItem'> | null = storage(), now: () => number = Date.now): void {
  let last: { url: string; at: number } | null = null
  const taken = () => {
    try {
      return session?.getItem(TAKEN_KEY) != null
    } catch {
      return false
    }
  }
  const take = (url: string) => {
    try {
      session?.setItem(TAKEN_KEY, '1')
    } catch {
      /* storage unavailable: after a reload it may open once more */
    }
    if (last && last.url === url && now() - last.at < SAME_OPENING_MS) return
    last = { url, at: now() }
    cb(url)
  }
  app.addListener('appUrlOpen', ({ url }) => take(url))
  void app.getLaunchUrl().then(
    (r) => {
      if (r?.url && !taken()) take(r.url)
    },
    (e: unknown) => console.warn('adres startu', e)
  )
}

function storage(): Storage | null {
  try {
    return globalThis.sessionStorage ?? null
  } catch {
    return null
  }
}
