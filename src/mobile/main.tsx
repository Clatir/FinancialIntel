/**
 * The phone's start (T307): the host (`window.fi`) first – the computers' renderer reads it when its modules load –,
 * then the mirror, the account and the folder (`phone.ts`) and the screens beside it – with the phone's „Rozmiar tekstu” on
 * the page before the first of them (T578).
 *
 * H-1 of the review of 1.24.0 (T680, as RegulatedDay src/mobile/main.tsx): the screens are mounted beside the start, never after
 * it – a start that takes long (the phone's database slow to open, a first copy broken off going on) shows its phase („Uruchamianie…”,
 * the first copy's progress), not a blank page; the window's own parts wait for the start's end (`mount`).
 */
import { installClickEcho } from '@renderer/lib/clickEcho'
import { installHeldEnter } from '@renderer/lib/heldEnter'
import { createPlatform } from './platform'
import { isEntryUrl } from './openUrl'
import { startKeyboard } from './keyboard'
import { PhoneHost } from './host/host'
import { setPhoneHost } from './hostRef'
import { startPhone, usePhone } from './phone'
import { loadTextSize } from './textSize'

const platform = createPlatform()
// The system's bar over the keyboard (◀ ▶ ✓) stays – before the first screen with a field (T577).
startKeyboard()
// A keyboard joined to the phone repeats a held Enter, as a computer's does.
installHeldEnter()
installClickEcho()
const host = new PhoneHost({ version: platform.version, kv: platform.kv, notifications: platform.notifications, openUrl: platform.openUrl, shareFile: platform.shareFile })
setPhoneHost(host)
;(window as unknown as { fi: typeof host.api }).fi = host.api
// The quick entry's address (T2) – listened to from the start: the one that started the app comes to the first listener.
platform.onOpenUrl((url) => {
  if (isEntryUrl(url)) host.openEntry()
})

void (async () => {
  // Read beside the start, waited for a moment at most: a read of the phone's values that does not answer never keeps the page blank.
  const textSize = loadTextSize(platform.kv)
  // Never rejected: a start that failed is said on the sign-in's screen.
  const started = startPhone(host, platform).catch((e: unknown) => {
    console.error('start', e)
    usePhone.setState({ phase: 'signin', message: e instanceof Error ? e.message : String(e) })
  })
  const [{ mount }] = await Promise.all([import('./app/PhoneApp'), textSize])
  mount(started)
})()
