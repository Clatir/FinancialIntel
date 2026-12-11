import type { ReactNode } from 'react'
import { IconBack, IconNext } from './icons'

/**
 * The head of a screen on the phone (6a, W5 – T764): the large title of iOS (28 px / 600) with its line under it, at the
 * top of the screen's scroll – it leaves with the content, the phone's bar and „+” stay. The phone's window (`Shell`)
 * draws it over a screen; a screen with a scroll of its own (Operacje, Plan miesiąca) draws it inside that scroll.
 */
export function CompactTitle({ title, subtitle }: { title: string; subtitle?: ReactNode }) {
  return (
    <header className="flex min-w-0 flex-col gap-0.5 px-4 pt-1 pb-4" data-testid="phone-title">
      <h1 className="text-[28px] leading-[34px] font-semibold text-fg-strong" data-testid="page-title">
        {title}
      </h1>
      {subtitle && (
        <span className="text-[13px] text-muted" data-testid="page-subtitle">
          {subtitle}
        </span>
      )}
    </header>
  )
}

/** The month switcher of the bar: ‹ Grudzień 2026 ›. */
export interface PageHeaderMonth {
  label: string
  onPrev: () => void
  onNext: () => void
  prevTitle?: string
  nextTitle?: string
}

/**
 * The head of a screen in 6a: the title (20 px / 600) with a line under it (the date, the day of the month), the month
 * switcher when the screen has a month, and the tools at the right (`children`: the search, the main button). It stands
 * at the top of the window's content with the page's 32 px gutter, so the page below it carries the same gutter.
 * The window's bar (`app/PageBar.tsx`) fills it for every screen; a screen never draws a title of its own.
 */
export function PageHeader({ title, subtitle, month, children }: { title: string; subtitle?: ReactNode; month?: PageHeaderMonth | null; children?: ReactNode }) {
  return (
    <header className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-3 px-8 pt-6 pb-4" data-testid="page-header">
      <div className="mr-auto flex min-w-0 flex-col">
        <h1 className="truncate text-[20px] leading-7 font-semibold text-fg-strong" data-testid="page-title">
          {title}
        </h1>
        {subtitle && (
          <span className="truncate text-[13px] text-muted" data-testid="page-subtitle">
            {subtitle}
          </span>
        )}
      </div>
      {month && (
        <div role="group" aria-label="Okres" className="flex items-center gap-1" data-testid="header-month">
          <button type="button" className="btn w-8 justify-center px-0 text-fg-strong" onClick={month.onPrev} title={month.prevTitle ?? 'Poprzedni miesiąc'} aria-label={month.prevTitle ?? 'Poprzedni miesiąc'} data-testid="header-month-prev">
            <IconBack size={16} />
          </button>
          <span className="num min-w-[112px] text-center text-[14px] font-semibold text-fg-strong" data-testid="header-month-label">
            {month.label.charAt(0).toUpperCase() + month.label.slice(1)}
          </span>
          <button type="button" className="btn w-8 justify-center px-0 text-fg-strong" onClick={month.onNext} title={month.nextTitle ?? 'Następny miesiąc'} aria-label={month.nextTitle ?? 'Następny miesiąc'} data-testid="header-month-next">
            <IconNext size={16} />
          </button>
        </div>
      )}
      {children}
    </header>
  )
}
