/**
 * The boundary of one of the window's global parts outside the screen's own (review R2-4, T707): the docking, the palette,
 * the questions, the toasts, the bar over the screen. Before, a rendering error in one of them – a docking of an ICTTJ
 * payout whose note is longer than an operation's – unmounted the whole window (React 19): a blank window until a restart.
 * Now the part is closed in its store (`onClose`) and drawn again – closed, it draws nothing; a part without a close is
 * hidden until `resetKey` changes (the screen). A toast says what was closed and why; the rest of the window goes on.
 * Failing again before a good drawing (R2 of G6): the part's queue given up (`onGiveUp`) and the part hidden, said once.
 */
import { Component, useEffect, type ReactNode } from 'react'
import { ZodError } from 'zod'
import { plainError } from '@shared/plainError'
import { formatZodError } from '@shared/records'
import { toast } from '../store/ui'

export interface WindowGuard {
  /** What happened to the part, its participle agreeing with the noun („Okno dokowania zamknięte”). */
  closed: string
  /** A sentence after the reason (what the close meant – „Zmiana operacji nie została wprowadzona.”). */
  after?: string
  /** Closes the part in its store; none – hidden until `resetKey` changes. */
  onClose?: () => void
  /**
   * Failing again at once after its close (R2 of G6): gives the part's whole queue up – nothing left waiting for an answer
   * from a part not drawn any more (the questions answered as „Anuluj”); none – `onClose`.
   */
  onGiveUp?: () => void
  /** The part given up, its participle agreeing with the noun („Pytania … wyłączone”); none – `closed`. */
  hidden?: string
  /** A sentence after the reason of the give-up (what it meant); none – nothing more. */
  gaveUp?: string
}

/** The reason of a rendering error in a line: a schema's issues and a system's text in Polish (AP-23). */
export function viewErrorReason(error: unknown): string {
  const text = error instanceof ZodError ? formatZodError(error) : plainError(error instanceof Error ? error.message : String(error))
  const line = text.split('\n')[0]!.trim()
  return line.length > 200 ? `${line.slice(0, 199)}…` : line
}

/** The toast of a part closed after a rendering error. */
export function windowErrorText(guard: WindowGuard, error: unknown): string {
  return `${guard.closed} po błędzie widoku (${viewErrorReason(error)}).${guard.after ? ` ${guard.after}` : ''} Dane na dysku nie zostały naruszone.`
}

/** The toast of a part given up – failing again right after it was closed and drawn again (R2 of G6). */
export function windowGiveUpText(guard: WindowGuard, error: unknown, untilScreen = false): string {
  return `${guard.hidden ?? guard.closed} do ${untilScreen ? 'zmiany ekranu' : 'ponownego uruchomienia aplikacji'} – widok pada znowu (${viewErrorReason(error)}).${guard.gaveUp ? ` ${guard.gaveUp}` : ''} Dane na dysku nie zostały naruszone.`
}

/**
 * Drawn after the part (R2 of G6): its effect runs after the part's own effects of the drawing – the boundary's
 * `componentDidUpdate` comes before them, and a part failing in its effect was taken for drawn well (a loop of closes and
 * toasts). React runs the effects left after one that throws: the mark waits for a timer, and an error caught meanwhile
 * hides the part – this unmounts and the timer goes.
 */
function Drawn({ drawn }: { drawn: () => () => void }): null {
  useEffect(drawn, [drawn])
  return null
}

interface Props extends WindowGuard {
  /** A hidden part is drawn again when this changes. */
  resetKey?: string
  children?: ReactNode
}

interface State {
  error: Error | null
  resetKey?: string
}

export class WindowBoundary extends Component<Props, State> {
  override state: State = { error: null, resetKey: this.props.resetKey }
  /**
   * Drawn again after a failure and not drawn well since (R1 of G6): failing now is failing again – given up and hidden,
   * never closed once more (no loop). A failure of the very first drawing is a first one – closed and drawn again once.
   * Both flags are cleared only by `Drawn` (R2 of G6).
   */
  private retried = false
  /** The failure since the last good drawing is said already (once – a part failing again at once is not said twice). */
  private told = false

  static getDerivedStateFromError(error: Error): Partial<State> {
    return { error }
  }

  static getDerivedStateFromProps(props: Props, state: State): Partial<State> | null {
    return props.resetKey !== state.resetKey ? { error: null, resetKey: props.resetKey } : null
  }

  /** The part drawn well – its effects ran, no error since (`Drawn`): a failure from now on is a first one again. */
  private drawn = (): (() => void) => {
    const timer = setTimeout(() => {
      if (this.state.error) return
      this.retried = false
      this.told = false
    }, 0)
    return () => clearTimeout(timer)
  }

  override componentDidCatch(error: Error): void {
    console.error(`Błąd widoku (${this.props.closed}):`, error)
    // Failing again before a good drawing (R2 of G6): its close would only take the next of the queue into the same failure –
    // the whole queue given up (nothing left waiting for an answer, e.g. „Zmienić operację?” blocking the window's close),
    // said once, and the part hidden (no loop).
    if (this.retried) {
      const giveUp = this.props.onGiveUp ?? this.props.onClose
      try {
        giveUp?.()
      } catch (e) {
        console.error('Porzucenie po błędzie widoku nie udało się:', e)
      }
      toast(windowGiveUpText(this.props, error, this.props.resetKey !== undefined), 'error')
      return
    }
    // Closed first: the toasts' own close must not take this toast with it.
    try {
      this.props.onClose?.()
    } catch (e) {
      console.error('Zamknięcie po błędzie widoku nie udało się:', e)
    }
    if (!this.told) {
      this.told = true
      toast(windowErrorText(this.props, error), 'error')
    }
    // Closed, it draws nothing: drawn again at once (once – failing before a good drawing is failing again).
    if (this.props.onClose) {
      this.retried = true
      this.setState({ error: null })
    }
  }

  override render(): ReactNode {
    if (this.state.error) return null
    return (
      <>
        {this.props.children}
        <Drawn drawn={this.drawn} />
      </>
    )
  }
}
