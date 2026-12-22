// RAP-3 (przegląd poprawności 22.12.2026, AP-36, T421) – było: „Plan czy impuls” liczy w miesiącu w toku zakup z datą po dziś (oznaczony impuls albo bez oznaczenia) – inaczej niż wpisy dziennika obok (do dziś)
import * as React from 'react'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeAll, expect, it, vi } from 'vitest'
import type { StateCreator } from 'zustand'

vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => undefined, removeItem: () => undefined })
vi.stubGlobal('window', Object.assign(new EventTarget(), { fi: {} }))
;(globalThis as { React?: unknown }).React = React

// `renderToStaticMarkup` reads a zustand store through its server snapshot – here the state of now.
vi.mock('zustand', async (importOriginal) => {
  const z = await importOriginal<typeof import('zustand')>()
  const { useSyncExternalStore } = await import('react')
  const create = (init: StateCreator<unknown>) => {
    const store = z.createStore(init)
    const hook = (selector: (s: unknown) => unknown = (s) => s) => useSyncExternalStore(store.subscribe, () => selector(store.getState()), () => selector(store.getState()))
    return Object.assign(hook, store)
  }
  return { ...z, create }
})

const { createDefaultSettings } = await import('../../src/shared/defaults')
const { SCHEMA_VERSION, transactionSchema, defaultCategoryId, MBANK_ACCOUNT_ID } = await import('../../src/shared/schema')
const { COLLECTIONS } = await import('../../src/shared/paths')
const data = await import('../../src/renderer/store/data')
const { LogTab } = await import('../../src/renderer/features/intel/LogTab')

const zl = (v: number) => Math.round(v * 100)
const AT = '2026-08-01T00:00:00.000Z'
let seq = 0
const nextId = () => `01KRAP3000000000000000${String(++seq).padStart(4, '0')}`
const FUN = defaultCategoryId(5)
const purchase = (date: string, amount: number, impulse: 'plan' | 'impulse' | null, logNote = '') =>
  transactionSchema.parse({ schemaVersion: SCHEMA_VERSION, id: nextId(), createdAt: AT, updatedAt: AT, date, accountId: MBANK_ACCOUNT_ID, amount: -amount, categoryId: FUN, impulse, logNote })

const TODAY = '2026-12-05'
const MONTH = '2026-12'
// Written ahead: an 800 zł purchase on 20.12 marked „impuls” and a 600 zł one on 22.12 without a mark (over the threshold).
const transactions = [purchase('2026-12-20', zl(800), 'impulse', 'wyprzedaż'), purchase('2026-12-22', zl(600), null)]

let settings: ReturnType<typeof createDefaultSettings>['settings']
beforeAll(() => {
  const fi = createDefaultSettings(AT)
  settings = { ...fi.settings, orders: { ...fi.settings.orders, impulseThreshold: zl(200) } }
  const records = Object.fromEntries(COLLECTIONS.map((c) => [c, {}])) as Record<string, Record<string, unknown>>
  for (const t of transactions) records.transactions![t.id] = { record: t, relPath: `transactions/${t.id}.json`, readOnly: false }
  data.useData.setState({ fi: { ...fi, settings }, records } as never)
})

it('RAP-3: miesiąc w toku w „Plan czy impuls” liczony do dziś – zakupy z datą po dziś jeszcze nie są impulsem ani „bez oznaczenia”', () => {
  const html = renderToStaticMarkup(createElement(LogTab, { fleet: { today: TODAY, month: MONTH } as never, settings, period: '3' }))
  // The notes beside it count up to today: the 20.12 note is not there.
  expect(html).not.toContain('intel-log-entries')
  const rows = [...html.matchAll(/<tr data-testid="intel-log-row">(.*?)<\/tr>/g)].map((m) => [...m[1]!.matchAll(/<td[^>]*>(.*?)<\/td>/g)].map((c) => c[1]!.replace(/<!-- -->/g, '')))
  const december = rows.at(-1)!
  expect(december[0]).toContain('grudzień')
  // impuls: 0, bez oznaczenia: 0 – nothing of December has been bought yet.
  expect(december[2]).toMatch(/^0 · /)
  expect(december[3]).toBe('0')
  expect(html).toContain('Impulsy łącznie: 0 na ')
})
