// adapted from RegulatedDay src/mobile/app/SignOut.tsx @ eb54cd3
/**
 * „Wyloguj” of the phone (T576) – the same in the phone's settings and on the folder's screen: the first touch asks
 * („Wyloguj – N zmian przepadnie”, the number at that moment; none – „kopia folderu zniknie z telefonu”) with „Anuluj” beside
 * it, the second signs out (a run first sends what it can). More changes left after that run than the question said: asked
 * again with their number. No copy on the phone yet (the first connection) – one touch. A sign-out that fails says its cause.
 */
import { useState } from 'react'
import { plural } from '@shared/format'
import { toast } from '@renderer/store/ui'
import { pendingChanges, signOut, signOutFailed, usePhone } from '../phone'

/** What signing out would lose: the changes waiting, or the copy alone. */
export const lostText = (pending: number): string => (pending > 0 ? `${pending} ${plural(pending, 'zmiana przepadnie', 'zmiany przepadną', 'zmian przepadnie')}` : 'kopia folderu zniknie z telefonu')

export function SignOutButton({ testId, className, danger, cancel, label = 'Wyloguj' }: { testId: string; className: string; danger: string; cancel: string; label?: string }) {
  const hasCopy = usePhone((s) => !!s.folder)
  const [asked, setAsked] = useState<number | null>(null)
  const [going, setGoing] = useState(false)
  const out = async (lose: number): Promise<void> => {
    setGoing(true)
    try {
      const more = await signOut({ lose })
      if (more != null) setAsked(more)
    } catch (e) {
      toast(signOutFailed(e), 'error')
    } finally {
      setGoing(false)
    }
  }
  if (asked == null)
    return (
      <button
        className={className}
        disabled={going}
        onClick={() => {
          if (!hasCopy) void out(0)
          else setAsked(pendingChanges())
        }}
        data-testid={testId}
      >
        {label}
      </button>
    )
  return (
    <>
      <button className={danger} disabled={going} onClick={() => void out(asked)} data-testid={`${testId}-confirm`}>
        {going ? 'Wylogowanie…' : `Wyloguj – ${lostText(asked)}`}
      </button>
      <button className={cancel} disabled={going} onClick={() => setAsked(null)} data-testid={`${testId}-cancel`}>
        Anuluj
      </button>
    </>
  )
}
