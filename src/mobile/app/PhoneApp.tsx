/**
 * The phone's app (T307): the connecting screens until the folder is on the phone, then the window. Mounted beside the start (H-1, T680):
 * its phase from the first moment; the window only once the start ended and this phone's prefs are read (hidden amounts at the start).
 */
import '@fontsource/inter/latin-400.css'
import '@fontsource/inter/latin-ext-400.css'
import '@fontsource/inter/latin-500.css'
import '@fontsource/inter/latin-ext-500.css'
import '@fontsource/inter/latin-600.css'
import '@fontsource/inter/latin-ext-600.css'
import '@fontsource/jetbrains-mono/latin-400.css'
import '@fontsource/jetbrains-mono/latin-500.css'
import '../styles.css'
import '../phone.css'
import { StrictMode, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { installActivityReport } from '@renderer/store/presence'
import { installLook, loadMachinePrefs } from '@renderer/store/machine'
import { ErrorBoundary } from '@renderer/app/ErrorBoundary'
import { usePhone } from '../phone'
import { nativeKeyboard } from '../keyboard'
import { useKeyboardInset } from '../keyboardInset'
import { FirstSyncScreen, FolderScreen, SignInScreen, Splash } from './Connect'
import { Shell, goBridge } from './Shell'
import { installTableEdges } from './tableEdges'

function PhoneApp({ windowReady }: { windowReady: Promise<void> }) {
  const phase = usePhone((s) => s.phase)
  // The keyboard's height as `--kb-inset` for every screen (T577): the plugin's events, else the visual viewport (the browser).
  const [keyboard] = useState(nativeKeyboard)
  useKeyboardInset(keyboard)
  const [ready, setReady] = useState(false)
  useEffect(() => {
    let live = true
    void windowReady.then(() => {
      if (live) setReady(true)
    })
    return () => {
      live = false
    }
  }, [windowReady])
  if (phase === 'starting' || (phase === 'ready' && !ready)) return <Splash text="Uruchamianie…" />
  if (phase === 'signin') return <SignInScreen />
  if (phase === 'folder') return <FolderScreen />
  if (phase === 'first-sync') return <FirstSyncScreen />
  return (
    <ErrorBoundary onReset={goBridge}>
      <Shell />
    </ErrorBoundary>
  )
}

/**
 * The screens on the page – beside the start (`started`, never rejected – H-1, T680). The window's parts that ask the host wait for the
 * start's end (the host's values read): a touch counts the phone in use (D86), this phone's prefs (the hidden amounts, the contrast).
 */
export function mount(started: Promise<void>): void {
  // The finger's rules of `phone.css` reach the whole window (screens, sheets, toasts): one attribute on the root.
  document.documentElement.dataset.phone = ''
  // The look of this phone (contrast) – applied as its prefs come.
  installLook()
  // The tables' edges with more of them, the months' tables at the newest month (X-8).
  installTableEdges()
  const windowReady = started
    .then(async () => {
      installActivityReport()
      await loadMachinePrefs()
    })
    // Never kept from the window: the prefs' defaults then (as `loadMachinePrefs` itself falls back to them).
    .catch((e: unknown) => console.error('okno telefonu', e))
  createRoot(document.getElementById('root') as HTMLElement).render(
    <StrictMode>
      <PhoneApp windowReady={windowReady} />
    </StrictMode>
  )
  // The simulator's smoke test of the build (CI) waits for this line in the system log.
  console.info('FI_PHONE_BOOT_OK')
}
