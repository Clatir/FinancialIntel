// RAP-2 (przegląd poprawności 22.12.2026, AP-36, T421) – było: „Porównanie – miesiąc” liczy w miesiącu w toku wydatek z datą po dziś (inaczej niż „Wydatki w czasie” obok) – fałszywe ▲ ponad średnią
import * as React from 'react'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterAll, beforeAll, expect, it, vi } from 'vitest'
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
const { spendingByMonth } = await import('../../src/shared/calc/intel')
const { upToDay } = await import('../../src/shared/calc/operations')
const { SCHEMA_VERSION, transactionSchema, defaultCategoryId, MBANK_ACCOUNT_ID } = await import('../../src/shared/schema')
const { COLLECTIONS } = await import('../../src/shared/paths')
const data = await import('../../src/renderer/store/data')
const { ComparisonPanel } = await import('../../src/renderer/features/intel/Drill')

const zl = (v: number) => Math.round(v * 100)
const AT = '2026-08-01T00:00:00.000Z'
let seq = 0
const nextId = () => `01KRAP2000000000000000${String(++seq).padStart(4, '0')}`
const HOME = defaultCategoryId(2)
const spend = (date: string, amount: number) =>
  transactionSchema.parse({ schemaVersion: SCHEMA_VERSION, id: nextId(), createdAt: AT, updatedAt: AT, date, accountId: MBANK_ACCOUNT_ID, amount: -amount, categoryId: HOME })

const TODAY = '2026-12-10'
const MONTH = '2026-12'
// Dom: 1 000 zł in each of the 3 months before; December up to today 900 zł; a purchase written ahead – 1 500 zł on 28.12.
const transactions = [spend('2026-09-05', zl(1000)), spend('2026-10-05', zl(1000)), spend('2026-11-05', zl(1000)), spend('2026-12-05', zl(900)), spend('2026-12-28', zl(1500))]
const covered = ['2026-09', '2026-10', '2026-11']

beforeAll(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-10T12:00:00+01:00'))
  const fi = createDefaultSettings(AT)
  const records = Object.fromEntries(COLLECTIONS.map((c) => [c, {}])) as Record<string, Record<string, unknown>>
  for (const t of transactions) records.transactions![t.id] = { record: t, relPath: `transactions/${t.id}.json`, readOnly: false }
  data.useData.setState({ fi, records } as never)
})
afterAll(() => vi.useRealTimers())

it('RAP-2: miesiąc w toku w porównaniu liczony do dziś – jak „Wydatki w czasie”, bez fałszywego ▲', () => {
  // „Wydatki w czasie” beside it (SpendingTab): December's Dom up to today – 900 zł.
  const months = ['2026-09', '2026-10', '2026-11', MONTH]
  const table = spendingByMonth(upToDay(transactions, TODAY), data.useData.getState().fi!.settings.categories, months)
  expect(table.rows.find((r) => r.id === HOME)!.values[3]).toBe(zl(900))

  // The budget started this month: the panel opens on the month in progress (the only one in its list).
  const html = renderToStaticMarkup(createElement(ComparisonPanel, { month: MONTH, start: '2026-12-01', covered, today: TODAY }))
  expect(html).toContain('Porównanie – grudzień 2026')
  const row = html.match(new RegExp(`<tr[^>]*data-testid="intel-comparison-row"[^>]*data-id="${HOME}"[^>]*>`))?.[0]
  expect(row).toBeDefined()
  // 900 zł against an average of 1 000 zł: no overrun – the 1 500 zł of 28.12 have not been spent yet.
  expect(row).toContain('data-over="false"')
})
