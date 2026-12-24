/**
 * The phone's platform (T307): on the iPhone Capacitor's plugins (Preferences, LocalNotifications, App, Browser, the
 * native HTTP for the token) and the app's own (`native.ts` – the keychain, T579); in the browser of the tests and of
 * `npm run dev:mobile` their stand-ins (localStorage, a list of notices, a fake sign-in, `fetch` to the fake OneDrive –
 * `window.__FI_PHONE_TEST__`) and no keychain.
 */
import { App } from '@capacitor/app'
import { Browser } from '@capacitor/browser'
import { Capacitor, CapacitorHttp } from '@capacitor/core'
import { Directory, Filesystem } from '@capacitor/filesystem'
import { Share } from '@capacitor/share'
import { LocalNotifications } from '@capacitor/local-notifications'
import { Preferences } from '@capacitor/preferences'
import type { PlannedNotice } from '@shared/notifyPlan'
import type { KeyValue, Notifications, PhoneNotice } from './host/host'
import { AUTHORITY, REDIRECT_URI } from './sync/auth'
import { fiNative } from './native'
import { listenUrls } from './openUrl'
import { GRAPH_BASE } from './sync/graph'
import { capacitorHttp, fetchHttp, type Http } from './sync/http'

/** The tests' and the browser's settings (set before the app's script runs). */
export interface PhoneTestConfig {
  graphBase?: string
  authority?: string
  /** The redirect the fake sign-in answers with ('code-1' by default). */
  code?: string
  clientId?: string
  version?: string
  /** The address the app was started by (`financialintel://…`). */
  launchUrl?: string
}

/** A file given to the sharing in the browser (tests read them). */
export interface SharedFile {
  name: string
  mime: string
  size: number
  /** The text of a text file (CSV). */
  text: string | null
}

declare global {
  interface Window {
    __FI_PHONE_TEST__?: PhoneTestConfig
    /** The notices shown or planned in the browser (tests read them). */
    __FI_NOTICES__?: { shown: PhoneNotice[]; planned: PlannedNotice[] }
    __FI_SHARED__?: SharedFile[]
  }
}

export interface Platform {
  native: boolean
  version: string
  kv: KeyValue
  /** The sign-in's token (T579): the iOS keychain (`FiNative`); none – the phone's values (`kv`; the browser and the tests). */
  secret?: KeyValue
  notifications: Notifications & {
    /** The planned ones replaced by these. */
    plan(list: readonly PlannedNotice[]): Promise<void>
    /** The ones iOS showed already removed from the lock screen and the notification centre (signing out – review R1 of G5). */
    clearDelivered(): Promise<void>
    permission(): Promise<boolean>
  }
  openUrl(url: string): Promise<void>
  /** A file to iOS's sharing (T311): written to the app's cache, offered to Pliki, AirDrop, mail; false = cancelled. */
  shareFile(name: string, data: Uint8Array, mime: string): Promise<boolean>
  /** Graph and the downloads: `fetch` (Graph allows the browser's CORS; the files' links too). */
  graphHttp: Http
  /** The token endpoint: native on the phone (a web page's request for an app's code is refused by Microsoft). */
  tokenHttp: Http
  graphBase: string
  authority: string
  /** Microsoft's sign-in page shown; resolves with the redirect (`financialintel://auth?…`). */
  signIn(url: string): Promise<string>
  onForeground(cb: (front: boolean) => void): void
  /** Every address the app is opened with (`financialintel://…`), the one that started it too (`openUrl.ts` says which means what). */
  onOpenUrl(cb: (url: string) => void): void
  /** The client id built into the app (`VITE_FI_CLIENT_ID`), else the one the user types. */
  builtInClientId: string
}

function base64Of(bytes: Uint8Array): string {
  let s = ''
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(s)
}

/** A number for a notification from its key (iOS wants integers). */
export function noticeId(key: string): number {
  let h = 0
  for (let i = 0; i < key.length; i++) h = (Math.imul(31, h) + key.charCodeAt(i)) | 0
  return Math.abs(h) % 2_000_000_000
}

/** The iOS keychain (this device only, readable after the first unlock – `FiNative.swift`). */
const keychain: KeyValue = {
  get: async (key) => (await fiNative().secretGet({ key })).value ?? null,
  set: async (key, value) => void (await fiNative().secretSet({ key, value })),
  remove: async (key) => void (await fiNative().secretRemove({ key }))
}

function nativePlatform(version: string): Platform {
  const kv: KeyValue = {
    get: async (key) => (await Preferences.get({ key })).value,
    set: async (key, value) => void (await Preferences.set({ key, value })),
    remove: async (key) => void (await Preferences.remove({ key }))
  }
  // The host listens from its start – before a tap can come over the bridge (it keeps one for the window).
  let tap: ((tag: string) => void) | null = null
  void LocalNotifications.addListener('localNotificationActionPerformed', (a) => {
    const tag = (a.notification.extra as { tag?: string } | undefined)?.tag
    if (tag) tap?.(tag)
  })
  const notifications: Platform['notifications'] = {
    show: async (n) => {
      if (!(await notifications.permission())) return
      // The same one planned for later (the morning briefing at an early opening): not shown again.
      if (n.key) await LocalNotifications.cancel({ notifications: [{ id: noticeId(n.key) }] }).catch(() => undefined)
      await LocalNotifications.schedule({ notifications: [{ id: noticeId(`now:${n.key ?? n.tag}:${Date.now()}`), title: n.title, body: n.body, extra: { tag: n.tag, key: n.key ?? null } }] })
    },
    onTap: (cb) => {
      tap = cb
    },
    plan: async (list) => {
      // Every planned one is the app's: all replaced by the new list.
      const pending = (await LocalNotifications.getPending()).notifications.map((x) => ({ id: x.id }))
      if (pending.length) await LocalNotifications.cancel({ notifications: pending })
      if (!list.length || !(await notifications.permission())) return
      await LocalNotifications.schedule({
        notifications: list.map((n) => ({ id: noticeId(n.key), title: n.title, body: n.body, schedule: { at: new Date(n.at), allowWhileIdle: true }, extra: { tag: n.tag, key: n.key } }))
      })
    },
    clearDelivered: async () => {
      await LocalNotifications.removeAllDeliveredNotifications()
    },
    permission: async () => {
      const cur = await LocalNotifications.checkPermissions()
      if (cur.display === 'granted') return true
      if (cur.display === 'denied') return false
      return (await LocalNotifications.requestPermissions()).display === 'granted'
    }
  }
  return {
    native: true,
    version,
    kv,
    secret: keychain,
    notifications,
    openUrl: async (url) => void (await Browser.open({ url })),
    shareFile: async (name, data) => {
      // The exports shared before removed first – not right after the sharing, which a target may still be reading.
      await Filesystem.rmdir({ path: 'export', directory: Directory.Cache, recursive: true }).catch(() => undefined)
      const file = await Filesystem.writeFile({ path: `export/${name}`, data: base64Of(data), directory: Directory.Cache, recursive: true })
      try {
        await Share.share({ title: name, dialogTitle: name, files: [file.uri] })
        return true
      } catch (e) {
        // Closed without a choice: nothing shared, no error.
        if (/cancel/i.test(e instanceof Error ? e.message : String(e))) return false
        throw e
      }
    },
    graphHttp: fetchHttp,
    tokenHttp: capacitorHttp((opts) => CapacitorHttp.request(opts as unknown as Parameters<typeof CapacitorHttp.request>[0]) as Promise<{ status: number; headers: Record<string, string>; data: unknown }>),
    graphBase: GRAPH_BASE,
    authority: AUTHORITY,
    signIn: (url) =>
      new Promise<string>((resolve, reject) => {
        let done = false
        const handles: Array<Promise<{ remove: () => Promise<void> }>> = []
        const finish = (fn: () => void) => {
          if (done) return
          done = true
          for (const h of handles) void h.then((x) => x.remove())
          fn()
        }
        handles.push(
          App.addListener('appUrlOpen', ({ url: back }) => {
            if (!back.startsWith(REDIRECT_URI)) return
            void Browser.close().catch(() => undefined)
            finish(() => resolve(back))
          })
        )
        handles.push(Browser.addListener('browserFinished', () => setTimeout(() => finish(() => reject(new Error('Logowanie przerwane – zamknięto okno Microsoft.'))), 800)))
        void Browser.open({ url, presentationStyle: 'popover' }).catch((e: unknown) => finish(() => reject(e instanceof Error ? e : new Error(String(e)))))
      }),
    onForeground: (cb) => {
      void App.addListener('appStateChange', ({ isActive }) => cb(isActive))
    },
    onOpenUrl: (cb) => listenUrls(App, cb),
    builtInClientId: import.meta.env.VITE_FI_CLIENT_ID ?? ''
  }
}

function webPlatform(cfg: PhoneTestConfig, version: string): Platform {
  const notices = (window.__FI_NOTICES__ ??= { shown: [], planned: [] })
  const kv: KeyValue = {
    get: async (key) => localStorage.getItem(key),
    set: async (key, value) => localStorage.setItem(key, value),
    remove: async (key) => localStorage.removeItem(key)
  }
  let tap: ((tag: string) => void) | null = null
  // The tests tap a notice by its tag.
  window.addEventListener('fi:notice-tap', (e) => tap?.((e as CustomEvent<string>).detail))
  return {
    native: false,
    version,
    kv,
    notifications: {
      show: async (n) => {
        notices.shown.push(n)
        if (n.key) notices.planned = notices.planned.filter((p) => p.key !== n.key)
      },
      onTap: (cb) => {
        tap = cb
      },
      plan: async (list) => {
        notices.planned = [...list]
      },
      // The browser keeps none shown (the tests read `shown` – what the app showed).
      clearDelivered: async () => undefined,
      permission: async () => true
    },
    openUrl: async (url) => void window.open(url, '_blank'),
    shareFile: async (name, data, mime) => {
      ;(window.__FI_SHARED__ ??= []).push({ name, mime, size: data.length, text: mime.startsWith('text/') ? new TextDecoder().decode(data) : null })
      return true
    },
    graphHttp: fetchHttp,
    tokenHttp: fetchHttp,
    graphBase: cfg.graphBase ?? GRAPH_BASE,
    authority: cfg.authority ?? AUTHORITY,
    signIn: async (url) => {
      const state = new URL(url).searchParams.get('state') ?? ''
      return `${REDIRECT_URI}?code=${encodeURIComponent(cfg.code ?? 'code-1')}&state=${encodeURIComponent(state)}`
    },
    onForeground: (cb) => document.addEventListener('visibilitychange', () => cb(document.visibilityState === 'visible')),
    // The tests open the app with an address: running – by an event, started by it – in the settings.
    onOpenUrl: (cb) => {
      window.addEventListener('fi:open-url', (e) => cb((e as CustomEvent<string>).detail))
      if (cfg.launchUrl) cb(cfg.launchUrl)
    },
    builtInClientId: cfg.clientId ?? import.meta.env.VITE_FI_CLIENT_ID ?? ''
  }
}

export function createPlatform(): Platform {
  const version = window.__FI_PHONE_TEST__?.version ?? __APP_VERSION__
  return Capacitor.isNativePlatform() ? nativePlatform(version) : webPlatform(window.__FI_PHONE_TEST__ ?? {}, version)
}
