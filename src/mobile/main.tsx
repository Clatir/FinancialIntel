/**
 * The phone's start (T307): the host (`window.fi`) first – the computers' renderer reads it when its modules load –,
 * then the mirror, the account and the folder (`phone.ts`), then the screens – with the phone's „Rozmiar tekstu” on the
 * page before the first of them (T578).
 */
import { createPlatform } from './platform'
import { startKeyboard } from './keyboard'
import { PhoneHost } from './host/host'
import { setPhoneHost } from './hostRef'
import { startPhone, usePhone } from './phone'
import { loadTextSize } from './textSize'

const platform = createPlatform()
// The system's bar over the keyboard (◀ ▶ ✓) stays – before the first screen with a field (T577).
startKeyboard()
const host = new PhoneHost({ version: platform.version, kv: platform.kv, notifications: platform.notifications, openUrl: platform.openUrl, shareFile: platform.shareFile })
setPhoneHost(host)
;(window as unknown as { fi: typeof host.api }).fi = host.api

void (async () => {
  // Read beside the start, waited for a moment at most: a read of the phone's values that does not answer never keeps the page blank.
  const textSize = loadTextSize(platform.kv)
  try {
    await startPhone(host, platform)
  } catch (e) {
    console.error('start', e)
    usePhone.setState({ phase: 'signin', message: e instanceof Error ? e.message : String(e) })
  }
  const [{ mount }] = await Promise.all([import('./app/PhoneApp'), textSize])
  mount()
})()
