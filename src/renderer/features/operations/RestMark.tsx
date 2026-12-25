import type { ReactNode } from 'react'
import { cx } from '../../components/ui'

/** From this amount (grosze) the word no longer fits beside it in the part's narrow field. */
const LONG = 100_000

/**
 * The amount of a receipt's part (`children`): „reszta” in its box – under it at 1 000 zł and more – while it takes what
 * the other parts leave (D2).
 */
export function RestMark({ on, amount, children }: { on: boolean; amount: number; children: ReactNode }) {
  const under = Math.abs(amount) >= LONG
  return (
    <span data-field-box className={cx('relative block', on && !under && '[&>input]:pl-[46px]')} title={on ? 'Liczy się sama: kwota całości bez pozostałych części. Wpisana ręcznie – zostaje.' : undefined}>
      {on && !under && <Mark className="pointer-events-none absolute inset-y-0 left-2.5 flex items-center" />}
      {children}
      {on && under && <Mark className="mt-0.5 block pl-2.5" />}
    </span>
  )
}

const Mark = ({ className }: { className: string }) => (
  <span className={cx('text-[12px] text-muted', className)} data-testid="split-rest-mark">
    reszta
  </span>
)
