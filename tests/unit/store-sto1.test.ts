// STO-1 (przegląd poprawności 22.12.2026): „Pomiń wpis” / „przywróć” of an ICTTJ entry changes only `settings.ictj.skipped`,
// which the engine does not read itself – but its pairs not docked yet and the pool „Podatek” before the start are counted
// without the skipped entries. The screens (`useFleet`) count the budget again then, as `fleetNow` (the quick entry, the
// notifications) and the docking's list do – one budget everywhere (`useEngineParts` follows `skipped`).
import * as React from 'react'
import { afterAll, describe, expect, it, vi } from 'vitest'
import type { Snapshot } from '@shared/api'
import { createDefaultSettings } from '@shared/defaults'
import { EMPTY_ICTJ, type IctjEntry, type IctjSnapshot } from '@shared/ictj'
import { COLLECTIONS } from '@shared/paths'
import { balanceSchema, dockingSchema, MBANK_ACCOUNT_ID, monthPlanSchema, SCHEMA_VERSION, transactionSchema, type Transaction } from '@shared/schema'
import type { FleetState } from '@shared/calc/fleet'

// The renderer's stores talk to the main process through window.fi (preload); here a mock writing nothing.
const api = {
  saveRecord: vi.fn(async (_c: string, record: { id: string }) => ({ record, relPath: `${record.id}.json`, readOnly: false })),
  saveRecords: vi.fn(async () => []),
  saveSettings: vi.fn(async (f: unknown) => f),
  deleteRecord: vi.fn(async () => undefined),
  deleteRecords: vi.fn(async () => []),
  historyKeep: vi.fn(async () => undefined)
}
vi.stubGlobal('window', { fi: api })
// The engine's day is now's: 20 October 2026, noon in Warsaw.
vi.useFakeTimers({ toFake: ['Date'] })
vi.setSystemTime(new Date('2026-10-20T10:00:00.000Z'))
afterAll(() => vi.useRealTimers())
const data = await import('../../src/renderer/store/data')
const fleet = await import('../../src/renderer/store/fleet')
const { useIctj } = await import('../../src/renderer/store/ictj')
const { skipEntry } = await import('../../src/renderer/features/dock/actions')

/**
 * A minimal hooks runtime (no DOM in this environment): React's current dispatcher swapped for one that keeps the
 * hooks' slots between "renders" – useMemo / useCallback by their deps, useRef once, useSyncExternalStore reads the
 * store's snapshot now, effects not run. A re-render of the same component = calling the returned function again.
 */
type Slot = { deps?: readonly unknown[]; value: unknown }
const internals = (React as unknown as { __CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE: { H: unknown } })
  .__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE
function component<T>(hook: () => T): () => T {
  const slots: Slot[] = []
  const same = (a?: readonly unknown[], b?: readonly unknown[]) => !!a && !!b && a.length === b.length && a.every((x, j) => Object.is(x, b[j]))
  return () => {
    let i = 0
    const dispatcher = {
      useMemo<V>(create: () => V, deps?: readonly unknown[]): V {
        const at = i++
        const s = slots[at]
        if (s && same(s.deps, deps)) return s.value as V
        const value = create()
        slots[at] = { deps, value }
        return value
      },
      useCallback<F>(fn: F, deps?: readonly unknown[]): F {
        return dispatcher.useMemo(() => fn, deps)
      },
      useRef<V>(init: V): { current: V } {
        const at = i++
        const s = slots[at]
        if (s) return s.value as { current: V }
        const value = { current: init }
        slots[at] = { value }
        return value
      },
      useEffect(): void {
        i++
      },
      useSyncExternalStore<V>(_subscribe: unknown, getSnapshot: () => V): V {
        i++
        return getSnapshot()
      },
      useDebugValue(): void {}
    }
    const prev = internals.H
    internals.H = dispatcher
    try {
      return hook()
    } finally {
      internals.H = prev
    }
  }
}

const zl = (v: number) => Math.round(v * 100)
const AT = '2026-01-01T00:00:00.000Z'
let seq = 0
const nextId = () => `01K5400000000000000000${String(++seq).padStart(4, '0')}`
const base = () => ({ schemaVersion: SCHEMA_VERSION, id: nextId(), createdAt: AT, updatedAt: AT })
const tx = (date: string, amount: number): Transaction => transactionSchema.parse({ ...base(), date, accountId: MBANK_ACCOUNT_ID, kind: 'trading', amount, counterparty: 'XTB S.A.' })
const entry = (date: string, amount: number, over: Partial<IctjEntry>): IctjEntry => ({ id: nextId(), kind: 'withdrawal', date, amount, pool: 'current', note: '', updatedAt: null, ...over })

const W = entry('2026-10-05', zl(800), { pool: 'tax' })
const RET = entry('2026-10-15', zl(300), { kind: 'return', pool: 'tax' })
const TAX_IN = tx('2026-10-05', zl(800))
const BACK = tx('2026-10-15', -zl(300))

/** A payout of the pool Podatek docked, its return in the bank paired with the ICTTJ entry and not docked yet (AP-12). */
function open(): void {
  const fi = createDefaultSettings(AT)
  const records = Object.fromEntries(COLLECTIONS.map((c) => [c, []])) as unknown as Snapshot['records']
  const at = <T extends { id: string }>(dir: string, record: T) => ({ record, relPath: `${dir}/${record.id}.json`, readOnly: false })
  records.balances = [at('balances', balanceSchema.parse({ ...base(), date: '2026-10-01', accountId: MBANK_ACCOUNT_ID, kind: 'opening', amount: zl(27640) }))]
  records.months = [at('months', monthPlanSchema.parse({ ...base(), month: '2026-10', salary: zl(4000), envelopes: {} }))]
  records.transactions = [at('transactions', TAX_IN), at('transactions', BACK)]
  records.dockings = [at('dockings', dockingSchema.parse({ ...base(), date: TAX_IN.date, transactionId: TAX_IN.id, ictjEntryId: W.id, pool: 'tax' }))]
  data.applySnapshot({
    fi: { ...fi, settings: { ...fi.settings, budget: { ...fi.settings.budget, start: '2026-10-01', initial: { shields: 0, hull: zl(15000), goals: {} } }, layers: { ...fi.settings.layers, assumedCosts: zl(3650) } } },
    records,
    problems: [],
    conflicts: [],
    status: { dataDir: '/dane-sto1', available: true, readOnly: false, readOnlyReason: null, folderSchemaVersion: 1, appSchemaVersion: 1, otherMachines: [], migratedFrom: null, backupPath: null },
    loadMs: 0
  })
}
const snapshot = (entries: IctjEntry[]): IctjSnapshot => ({ ...EMPTY_ICTJ, dir: 'C:\\ICTJ', status: 'ok', entries, readAt: '2026-10-20T09:59:00.000Z' })
const numbers = (f: FleetState) => [f.taxHold, f.shields.amount, f.toDock.count, f.toDock.outflow]

describe('STO-1: ekran a „Pomiń wpis” ICTTJ', () => {
  it('STO-1: po pominięciu wpisu ekran (useFleet) liczy to samo co fleetNow (szybki wpis, powiadomienia)', () => {
    open()
    useIctj.setState({ snap: snapshot([W, RET]) })
    const screen = component(() => fleet.useFleet())
    const before = screen()!
    expect(numbers(before)).toEqual(numbers(fleet.fleetNow()!))
    expect(before.toDock.count).toBe(1)

    // „Pomiń wpis” in the docking window: only settings.ictj.skipped changes.
    expect(skipEntry(RET.id, true)).toBe(true)
    const now = fleet.fleetNow()!
    // The engine outside React counts the pair no more (precondition: the skip changes the budget).
    expect(numbers(now)).not.toEqual(numbers(before))

    // The screen re-renders (the dialog closed, a toast…): it must show the same budget.
    const after = screen()!
    expect(numbers(after)).toEqual(numbers(now))
  })

  it('STO-1: „przywróć” (i „Cofnij” pominięcia) – ekran wraca do pary liczonej według puli wpisu, jak fleetNow', () => {
    open()
    useIctj.setState({ snap: snapshot([W, RET]) })
    expect(skipEntry(RET.id, true)).toBe(true)
    const screen = component(() => fleet.useFleet())
    const skipped = screen()!
    expect(numbers(skipped)).toEqual(numbers(fleet.fleetNow()!))
    expect(skipped.toDock.count).toBe(0)
    // „przywróć” in the list of the skipped (`skipEntry(id, false)` – the same as „Cofnij” in the toast).
    expect(skipEntry(RET.id, false)).toBe(true)
    const back = screen()!
    expect(back.toDock.count).toBe(1)
    expect(numbers(back)).toEqual(numbers(fleet.fleetNow()!))
  })
})
