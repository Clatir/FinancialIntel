/**
 * B3 (1.25.0, D113, T715, T728–T735): the game's layer hidden on the computer and the phone – no Dowództwo in the menu,
 * the palette, the shortcuts and the routes (an old `page: 'command'` lands on Pulpit), nothing of the game frozen or
 * written (`game/*.json` and `settings.game.start` untouched), no rank, class, streak, mission, achievement, violation
 * nor watch log on any screen; Ustawienia → „Rezerwy i limity” with „Limity i ostrzeżenia” and without the game's own
 * thresholds. The warnings that help with the budget stay (envelope, buffer under its minimum, firewall, quiet hours).
 * The scan of the sources (no screen, no window, no write of the game left): `b3-game-hidden-sources.test.ts`.
 */
import * as React from 'react'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterAll, describe, expect, it, vi } from 'vitest'
import type { StateCreator } from 'zustand'
import type { Snapshot } from '@shared/api'
import { createDefaultSettings } from '@shared/defaults'
import { COLLECTIONS } from '@shared/paths'
import { newGameMonth } from '@shared/calc/game'
import { balanceSchema, MBANK_ACCOUNT_ID, monthPlanSchema, SCHEMA_VERSION, transactionSchema, type Transaction } from '@shared/schema'

// The renderer's stores talk to the main process through window.fi (preload); here a mock writing nothing.
const api = {
  saveRecord: vi.fn(async (_c: string, record: { id: string }) => ({ record, relPath: `${record.id}.json`, readOnly: false })),
  saveRecords: vi.fn(async () => []),
  saveSettings: vi.fn(async (f: unknown) => f),
  deleteRecord: vi.fn(async () => undefined),
  deleteRecords: vi.fn(async () => []),
  historyKeep: vi.fn(async () => undefined),
  setTrayStatus: vi.fn(async () => undefined)
}
const storage = new Map<string, string>()
vi.stubGlobal('localStorage', { getItem: (k: string) => storage.get(k) ?? null, setItem: (k: string, v: string) => void storage.set(k, v), removeItem: (k: string) => void storage.delete(k) })
vi.stubGlobal('window', Object.assign(new EventTarget(), { fi: api }))
// The tsx files of the app use the automatic JSX runtime; Vitest's own transform wants `React` in scope.
;(globalThis as { React?: unknown }).React = React
vi.useFakeTimers({ toFake: ['Date'] })
vi.setSystemTime(new Date('2026-11-04T11:00:00.000Z'))
afterAll(() => vi.useRealTimers())

// `renderToStaticMarkup` reads a zustand store through its server snapshot – the initial state; here the state of now
// (the stores' own `create`, its hook reading `getState()` on the server too).
vi.mock('zustand', async (importOriginal) => {
  const z = await importOriginal<typeof import('zustand')>()
  const { useSyncExternalStore } = await import('react')
  const create = (init: StateCreator<unknown>) => {
    const api = z.createStore(init)
    const hook = (selector: (s: unknown) => unknown = (s) => s) => useSyncExternalStore(api.subscribe, () => selector(api.getState()), () => selector(api.getState()))
    return Object.assign(hook, api)
  }
  return { ...z, create }
})

const data = await import('../../src/renderer/store/data')
const ui = await import('../../src/renderer/store/ui')
const { PAGES } = await import('../../src/renderer/features/screens/pages')
const { SETTINGS_TABS } = await import('../../src/renderer/features/settings/settingsNav')
const { SETTINGS_ITEMS } = await import('../../src/renderer/features/palette/settingsItems')
const { LayersTab, NotifyTab } = await import('../../src/renderer/features/settings/MachineTabs')
const evening = await import('../../src/renderer/features/evening/state')
const { openTag } = await import('../../src/renderer/store/notifier')

const zl = (v: number) => Math.round(v * 100)
const AT = '2026-01-01T00:00:00.000Z'
let seq = 0
const nextId = () => `01KB300000000000000000${String(++seq).padStart(4, '0')}`
const base = () => ({ schemaVersion: SCHEMA_VERSION, id: nextId(), createdAt: AT, updatedAt: AT })

/** A running budget from 1 June, the game started on 1 September, one frozen month of it in the folder; `transactions`. */
function open(transactions: Transaction[] = []): void {
  const fi = createDefaultSettings(AT)
  const records = Object.fromEntries(COLLECTIONS.map((c) => [c, []])) as unknown as Snapshot['records']
  const entry = <T extends { id: string }>(dir: string, record: T) => ({ record, relPath: `${dir}/${record.id}.json`, readOnly: false })
  records.balances = [entry('balances', balanceSchema.parse({ ...base(), date: '2026-06-01', accountId: MBANK_ACCOUNT_ID, kind: 'opening', amount: zl(20000) }))]
  records.months = [entry('months', monthPlanSchema.parse({ ...base(), month: '2026-06', salary: zl(4000), envelopes: {} }))]
  records.game = [entry('game', newGameMonth('2026-09', AT))]
  records.transactions = transactions.map((t) => entry('transactions', t))
  const s = fi.settings
  data.applySnapshot({
    fi: { ...fi, settings: { ...s, budget: { ...s.budget, start: '2026-06-01' }, layers: { ...s.layers, assumedCosts: zl(3000) }, game: { ...s.game, start: '2026-09-01' } } },
    records,
    problems: [],
    conflicts: [],
    status: { dataDir: '/dane-b3', available: true, readOnly: false, readOnlyReason: null, folderSchemaVersion: 1, appSchemaVersion: 1, otherMachines: [], migratedFrom: null, backupPath: null },
    loadMs: 0
  })
}

describe('B3 (T716, T728): bez Dowództwa w menu, palecie, skrótach i trasach', () => {
  it('menu: Pulpit … Raporty bez Dowództwa; Ctrl+8 wolne, reszta skrótów bez zmian', () => {
    expect(PAGES.map((p) => p.page)).toEqual(['bridge', 'operations', 'import', 'month', 'cargo', 'starmap', 'radar', 'intel', 'reports'])
    expect(PAGES.map((p) => p.key)).toEqual(['1', '2', '3', '4', '5', '6', '7', '9', '0'])
    expect(PAGES.map((p) => `${p.label} ${p.sub}`).join(' | ')).not.toMatch(/Dowództw|stopni|rozkaz/i)
  })

  it('stary stan `page: \'command\'` (trasa z dawnej wersji, „wstecz”) trafia na Pulpit', () => {
    ui.useUi.setState({ route: { page: 'operations' }, history: [], forward: [] })
    ui.navigate({ page: 'command' } as unknown as Parameters<typeof ui.navigate>[0])
    expect(ui.useUi.getState().route).toEqual({ page: 'bridge' })
    // „Wstecz” from there goes back where the user was – never to the screen that is gone.
    ui.goBack()
    expect(ui.useUi.getState().route).toEqual({ page: 'operations' })
    // A route that came into the history some other way is passed over as well.
    ui.useUi.setState({ route: { page: 'month' }, history: [{ page: 'command' } as never], forward: [] })
    ui.goBack()
    expect(ui.useUi.getState().route).toEqual({ page: 'bridge' })
  })
})

describe('B3 (T715, T729): gra nie zamraża dni i nie zapisuje game/*.json', () => {
  it('pliki gry w folderze zostają – wczytane jak każdy rekord, nikt ich nie zmienia', () => {
    api.saveRecord.mockClear()
    api.saveRecords.mockClear()
    api.saveSettings.mockClear()
    open()
    expect(data.listOf(data.useData.getState().records.game).map((g) => g.month)).toEqual(['2026-09'])
    expect(data.useData.getState().fi!.settings.game.start).toBe('2026-09-01')
    expect(api.saveRecord).not.toHaveBeenCalled()
    expect(api.saveRecords).not.toHaveBeenCalled()
    expect(api.saveSettings).not.toHaveBeenCalled()
  })
})

describe('B3 (T730, T731): Ustawienia → Rezerwy i limity, rozkazy jako „Limity i ostrzeżenia”', () => {
  it('zakładki: „Ogólne” i „Rezerwy i limity” (identyfikatory bez zmian)', () => {
    const label = Object.fromEntries(SETTINGS_TABS.map((t) => [t.id, t.label]))
    expect(label.general).toBe('Ogólne')
    expect(label.layers).toBe('Rezerwy i limity')
  })

  it('paleta: bez progów gry; limity znalezione po swoich słowach', () => {
    expect(SETTINGS_ITEMS.map((i) => i.id)).not.toContain('game')
    const all = SETTINGS_ITEMS.map((i) => `${i.label} ${i.words ?? ''}`).join(' | ')
    expect(all).not.toMatch(/awans|degradac|misj|dowództw|Progi gry/i)
    expect(SETTINGS_ITEMS.find((i) => i.id === 'envelope-alert')).toMatchObject({ tab: 'layers' })
  })

  it('zakładka: „Limity i ostrzeżenia” z progiem alertu koperty, bez progów samej gry i bez metafor gry', () => {
    open()
    const html = renderToStaticMarkup(createElement(LayersTab))
    const text = html.replace(/<[^>]+>/g, ' ')
    const must = ['Limity i ostrzeżenia', 'data-testid="settings-limits"', 'Alert koperty', 'Cisza nocna', ...['orders-min-shields', 'orders-cargo', 'orders-firewall', 'game-serious-pct'].map((id) => `data-testid="${id}"`)]
    expect(must.filter((s) => !html.includes(s))).toEqual([])
    const gone = ['settings-game', 'game-promote-days', 'game-window-days', 'game-demote', 'game-mission-days'].map((id) => `data-testid="${id}"`)
    expect(gone.filter((s) => html.includes(s))).toEqual([])
    expect(text.match(/[^.;]*(Rozkazy|Progi gry|awans|degradac|misj|naruszen|w grze|kapitań|okręt)[^.;]*/gi) ?? []).toEqual([])
  })

  it('dźwięki: bez „Awansu”; zostają wpis, dokowanie, alarm i „Miesiąc zamknięty na plus”', () => {
    open()
    const html = renderToStaticMarkup(createElement(NotifyTab))
    expect(html.includes('Awans')).toBe(false)
    expect(html.includes('Miesiąc zamknięty na plus')).toBe(true)
  })
})

describe('1.29.0 (D167, P4): dokąd prowadzi podsumowanie tygodnia na komputerze', () => {
  it('salda do sprawdzenia – Pulpit z ich wierszami (nie Ustawienia → Konta); bez nich – „Raport tygodnia” w Raportach', () => {
    open()
    ui.navigate({ page: 'settings', tab: 'accounts' })
    openTag('balances')
    expect(ui.useUi.getState().route).toEqual({ page: 'bridge' })
    openTag('reports')
    expect(ui.useUi.getState().route.page).toBe('reports')
  })
})

describe('1.29.0 (D167, P2): „Przypomnij za 30 min” z zasobnika mówi prawdę, a wieczór nie zapisuje nic w folderze', () => {
  const lastToast = () => ui.useUi.getState().toasts.at(-1)
  const withSpend = (date: string) => open([transactionSchema.parse({ ...base(), date, accountId: MBANK_ACCOUNT_ID, amount: -zl(12), counterparty: 'Mokka' })])

  it('wydatek z dziś: przypomnienie nie przyjdzie – nic nie jest odkładane', () => {
    withSpend('2026-11-04')
    expect(evening.snoozeFromTray()).toBe('Wieczorne dopisanie jest już zrobione – przypomnienie nie przyjdzie.')
    expect(lastToast()!.text).toBe('Wieczorne dopisanie jest już zrobione – przypomnienie nie przyjdzie.')
    expect(evening.eveningNow()).toEqual({ done: true, snooze: null })
  })

  it('bez wydatku z dziś (wczorajszy się nie liczy): odłożone; dni bez wydatków w danych nietknięte', () => {
    withSpend('2026-11-03')
    expect(evening.snoozeFromTray()).toBe('Przypomnę za 30 minut.')
    expect(evening.eveningNow()).toMatchObject({ done: false, snooze: { n: 1 } })
    expect(data.useData.getState().fi!.settings.game.noSpend).toEqual({})
  })
})
