import { useContext } from 'react'
import { CompactContext } from '../../components/compact'
import { cx } from '../../components/ui'

/**
 * The right half of the switch „Wszystkie | Do uzupełnienia (2, wcześniej 4)”: the expenses without a category of the
 * list's period and – a button of its own – the ones left from the months before it (O4, T1044).
 */
export function CompleteSwitch({ on, now, earlier, onShow, onEarlier }: { on: boolean; now: number; earlier: number; onShow: () => void; onEarlier: () => void }) {
  const compact = useContext(CompactContext)
  return (
    <span className={cx('flex min-w-0 items-stretch rounded-md', compact ? 'grow justify-center text-[14px]' : 'h-7 text-[13px]', on && 'bg-panel')}>
      <button
        type="button"
        aria-pressed={on}
        className={cx('rounded-md whitespace-nowrap', compact ? 'grow px-1' : 'px-3', earlier > 0 && (compact ? 'pr-0 text-right' : 'pr-0'), on ? 'font-semibold text-fg-strong' : 'text-fg hover:bg-hover')}
        onClick={onShow}
        data-testid="operations-show-complete"
      >
        Do uzupełnienia ({now}
        {earlier > 0 ? ',' : ')'}
      </button>
      {earlier > 0 && (
        <button
          type="button"
          className={cx('shrink-0 rounded-md pl-1 whitespace-nowrap text-accent hover:underline', compact ? 'pr-2 text-left' : 'pr-3')}
          onClick={onEarlier}
          title="Pokaż wydatki bez kategorii z wcześniejszych miesięcy, od startu budżetu"
          data-testid="operations-show-earlier"
        >
          wcześniej {earlier})
        </button>
      )}
    </span>
  )
}
