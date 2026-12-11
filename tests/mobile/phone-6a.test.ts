// The phone in the look 6a (W5, T764–T768): its tabs, the large title of a screen and Operacje grouped by days.
import * as React from 'react'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeAll, describe, expect, it } from 'vitest'
import { PHONE_TABS, currentTab } from '../../src/mobile/app/tabs'
import { dayEdges, dayHeading } from '../../src/mobile/app/opsDays'

let header: typeof import('../../src/renderer/components/PageHeader')
beforeAll(async () => {
  // The tsx files of the app use the automatic JSX runtime; Vitest's own transform wants `React` in scope.
  ;(globalThis as { React?: unknown }).React = React
  header = await import('../../src/renderer/components/PageHeader')
})

describe('tabs of the phone (T765)', () => {
  it('Pulpit, Operacje, Plan, Cele, Więcej – no tab of Powiadomienia', () => {
    expect(PHONE_TABS.map((t) => t.label)).toEqual(['Pulpit', 'Operacje', 'Plan', 'Cele', 'Więcej'])
    expect(PHONE_TABS.map((t) => t.page)).toEqual(['bridge', 'operations', 'month', 'starmap', null])
    expect((PHONE_TABS as ReadonlyArray<{ page: string | null }>).some((t) => t.page === 'inbox')).toBe(false)
  })

  it('a screen with a tab lights it; every other screen – „Więcej”', () => {
    expect(currentTab('main', 'bridge')).toBe('bridge')
    expect(currentTab('main', 'operations')).toBe('operations')
    expect(currentTab('main', 'month')).toBe('month')
    expect(currentTab('main', 'starmap')).toBe('starmap')
    for (const page of ['inbox', 'radar', 'cargo', 'intel', 'settings', 'import', 'wizard', 'reports']) expect(currentTab('main', page), page).toBe('more')
    expect(currentTab('more', 'bridge')).toBe('more')
    expect(currentTab('settings', 'operations')).toBe('more')
  })
})

describe('the large title (T764)', () => {
  it('a heading of 28 px / 600 with its line under it', () => {
    const html = renderToStaticMarkup(createElement(header.CompactTitle, { title: 'Pulpit', subtitle: 'piątek, 11 grudnia 2026 · dzień 11 z 31' }))
    expect(html).toMatch(/<h1 class="[^"]*text-\[28px\][^"]*font-semibold[^"]*" data-testid="page-title">Pulpit<\/h1>/)
    expect(html).toContain('data-testid="page-subtitle">piątek, 11 grudnia 2026 · dzień 11 z 31</span>')
    expect(renderToStaticMarkup(createElement(header.CompactTitle, { title: 'Cele' }))).not.toContain('page-subtitle')
  })
})

describe('Operacje grouped by days (T768)', () => {
  const rows = [{ date: '2026-12-11' }, { date: '2026-12-11' }, { date: '2026-12-10' }, { date: '2026-12-08' }, { date: '2026-12-08' }]

  it('the first row of a day carries its header, the last one closes its card', () => {
    expect(dayEdges(rows, true)).toEqual([
      { head: '2026-12-11', last: false },
      { head: null, last: true },
      { head: '2026-12-10', last: true },
      { head: '2026-12-08', last: false },
      { head: null, last: true }
    ])
  })

  it('not sorted by the date: one card without headers', () => {
    expect(dayEdges(rows, false)).toEqual([
      { head: null, last: false },
      { head: null, last: false },
      { head: null, last: false },
      { head: null, last: false },
      { head: null, last: true }
    ])
    expect(dayEdges([], true)).toEqual([])
  })

  it('the header: the weekday with a capital, the year only when it is not this one', () => {
    expect(dayHeading('2026-12-11', '2026-12-11')).toBe('Piątek, 11 grudnia')
    expect(dayHeading('2026-12-09', '2026-12-11')).toBe('Środa, 9 grudnia')
    expect(dayHeading('2025-12-31', '2026-01-02')).toBe('Środa, 31 grudnia 2025')
  })
})
