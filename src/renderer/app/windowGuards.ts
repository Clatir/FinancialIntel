/**
 * The window's global parts outside the screen's boundary and what closes each of them after a rendering error (review R2-4,
 * T707) – and what gives each up when it fails again at once (`onGiveUp`, none – its close; R2 of G6): the computer's
 * window (`App.tsx`) and the phone's (`Shell.tsx`) draw each inside `WindowBoundary` with these.
 */
import { closeDocking } from '../features/dock/state'
import { api } from '../lib/api'
import { dismissFreezeAsk, useCelebrations } from '../store/game'
import { answerGuard, useGuard } from '../store/guard'
import { setRemoteDialog } from '../store/remote'
import { closeToast, setPalette, useUi } from '../store/ui'
import type { WindowGuard } from './WindowBoundary'

export const WINDOW_GUARDS = {
  pageBar: { closed: 'Pasek nad ekranem ukryty' },
  banners: { closed: 'Paski komunikatów nad ekranem ukryte' },
  palette: { closed: 'Paleta poleceń zamknięta', onClose: () => setPalette(false) },
  docking: { closed: 'Okno podziału wpływu zamknięte', onClose: closeDocking },
  // The promotion's screen shown first: the next one in the queue comes after it, as after „Zamknij”.
  celebration: { closed: 'Okno awansu zamknięte', onClose: () => useCelebrations.setState((s) => ({ queue: s.queue.slice(1) })) },
  // As the dialog's own close: the days keep waiting, no question again while the window lives.
  freeze: { closed: 'Pytanie o dni bez danych z banku zamknięte', onClose: dismissFreezeAsk },
  // The icon's tooltip would go on saying an old number: cleared (a failed call – nothing more to do; R1 of G6), then drawn
  // again – the number said anew; given up, it stays cleared.
  tray: {
    closed: 'Kwota „Na dziś” przy ikonie w zasobniku odświeżona',
    hidden: 'Kwota „Na dziś” przy ikonie w zasobniku wyłączona',
    onClose: () => void api.setTrayStatus(null).catch(() => undefined)
  },
  detached: { closed: 'Panele Pulpitu w osobnych oknach wstrzymane' },
  // Its open state lives in it: drawn again, it starts closed.
  shortcuts: { closed: 'Ściągawka skrótów zamknięta', onClose: () => undefined },
  // „Później”: the changes stay waiting – the bar over the screen shows them.
  remote: { closed: 'Okno zmian z drugiego komputera zamknięte', onClose: () => setRemoteDialog(false) },
  // As „Anuluj” (and Esc): the edit is not made. Given up (R2 of G6) – every question waiting so: none left unanswered
  // until the end of the session (the window's close would wait on it – `ASK_WAITING`).
  guard: {
    closed: 'Pytanie „Zmienić operację?” zamknięte',
    after: 'Zmiana operacji nie została wprowadzona.',
    hidden: 'Pytania „Zmienić operację?” wyłączone',
    gaveUp: 'Czekające zmiany operacji nie zostały wprowadzone (jak po „Anuluj”).',
    onClose: () => {
      const ask = useGuard.getState().asks[0]
      if (ask) answerGuard(ask.seq, false)
    },
    onGiveUp: () => {
      for (const ask of useGuard.getState().asks) answerGuard(ask.seq, false)
    }
  },
  toasts: {
    closed: 'Komunikaty w rogu zamknięte',
    onClose: () => {
      for (const t of useUi.getState().toasts) closeToast(t.id)
    }
  }
} satisfies Record<string, WindowGuard>
