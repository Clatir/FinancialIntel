// adapted from ICTTJ src/renderer/features/detach/DetachedApp.tsx @ 84a8339
import { useEffect, useState, type ReactNode } from 'react'
import type { DetachPayload } from '@shared/api'
import { api } from '../../lib/api'
import { DetachedContext } from '../../components/Panel'
import { setAmountsHidden } from '../../components/fields'
import { IconClose, IconMaximize, IconRestore } from '../../components/icons'
import { Toasts } from '../../components/Toasts'
import { ErrorBoundary } from '../../app/ErrorBoundary'
import { useMachine } from '../../store/machine'
import { BridgeDetached, type BridgeDetachProps } from '../bridge/BridgePage'

/** Data of each kind of detached panel (sent by the main window as plain JSON). */
export interface DetachProps {
  /** A panel of the bridge (the briefing, the ship's state, the envelopes). */
  bridge: BridgeDetachProps
}

function view(payload: DetachPayload): ReactNode {
  switch (payload.kind) {
    case 'bridge':
      return <BridgeDetached props={payload.props as DetachProps['bridge']} />
    default:
      return <div className="text-muted">Nieznany rodzaj panelu: {payload.kind}</div>
  }
}

/**
 * A detached window (`?detached=<key>`, decision D45 – panels on a second monitor): the panel the main window sends,
 * full size, a bar with full screen on / off (F11, Esc leaves full screen) and "Przywróć do aplikacji" (closes the
 * window, the panel goes back).
 */
export function DetachedApp() {
  const [payload, setPayload] = useState<DetachPayload | null>(null)
  const [full, setFull] = useState(true)
  // The hidden amounts of this computer (Ctrl+$) mask this window too (its preferences read by main.tsx).
  setAmountsHidden(useMachine((s) => s.prefs.hideAmounts))

  useEffect(() => {
    const off = api.onDetachProps((p) => setPayload(p))
    void api.detachReady().then((p) => p && setPayload((cur) => cur ?? p))
    return off
  }, [])
  useEffect(() => {
    if (payload) document.title = `${payload.title} – Financial Intel`
  }, [payload?.title])

  const fullscreen = (on?: boolean) => void api.detachFullscreen(on).then(setFull)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'F11') {
        e.preventDefault()
        fullscreen()
      } else if (e.key === 'Escape' && !e.defaultPrevented && !document.querySelector('[role="dialog"], [aria-expanded="true"]')) fullscreen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return (
    <div className="flex h-screen flex-col bg-bg text-fg" data-testid="detached-app">
      <header className="flex h-12 shrink-0 items-center gap-2 border-b border-line bg-panel px-4">
        <h1 className="flex-1 truncate text-[16px] font-semibold text-fg-strong" data-testid="detached-title">
          {payload?.title ?? 'Wczytuję…'}
        </h1>
        <button className="btn gap-1.5 px-2.5" onClick={() => fullscreen()} title="F11" data-testid="detached-fullscreen">
          {full ? <IconRestore size={12} /> : <IconMaximize size={12} />}
          {full ? 'Okno' : 'Pełny ekran'}
        </button>
        <button className="btn gap-1.5 px-2.5" onClick={() => window.close()} title="Zamyka to okno – panel wraca do aplikacji" data-testid="detached-attach">
          <IconClose size={12} />
          Przywróć do aplikacji
        </button>
      </header>
      <DetachedContext.Provider value={true}>
        <main className="flex min-h-0 flex-1 flex-col p-4">
          {/* A rendering bug in the panel leaves the window with its way back. adapted from ICTTJ src/renderer/features/detach/DetachedApp.tsx @ 29f53ae */}
          <ErrorBoundary detached>{payload ? view(payload) : null}</ErrorBoundary>
        </main>
      </DetachedContext.Provider>
      <Toasts />
    </div>
  )
}
