// DOM-3 (D139) in Ustawienia → Domownicy (computer and phone – the phone draws the same `HouseholdTab`), review R1: a member's
// balance at the settlements' start shows both parts – the debt and the advance – and typing one leaves the other. Before:
// one field with „ma oddać / zaliczka” – the advance shown alone, typing zeroed the debt (or turned the advance into one).
// The renderer is loaded by a path in a variable (no type check of the window's files here – as `gc-ui-fixes.test.ts`).
import { describe, expect, it, vi } from 'vitest'
import type { FolderStatus, Snapshot } from '@shared/api'
import { createDefaultSettings } from '@shared/defaults'
import { COLLECTIONS } from '@shared/paths'
import type { HouseholdMember, MemberOpening, SettingsFile } from '@shared/schema'

// React and the stores only by a path in a variable: their types stay out of this project's (the node one's) program.
const loadModule = (p: string): Promise<Record<string, unknown>> => import(p) as Promise<Record<string, unknown>>
type Store = { subscribe: (fn: () => void) => () => void; getState: () => unknown }

vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => undefined, removeItem: () => undefined })
vi.stubGlobal('window', Object.assign(new EventTarget(), { fi: {} }))

// `renderToStaticMarkup` reads a zustand store through its server snapshot – here the state of now.
vi.mock('zustand', async (importOriginal) => {
  const z = (await importOriginal()) as { createStore: (init: unknown) => Store }
  const reactPath = 'react'
  const { useSyncExternalStore } = (await import(reactPath)) as { useSyncExternalStore: (subscribe: Store['subscribe'], get: () => unknown, server: () => unknown) => unknown }
  const create = (init: unknown) => {
    const store = z.createStore(init)
    const hook = (selector: (s: unknown) => unknown = (s) => s) => useSyncExternalStore(store.subscribe, () => selector(store.getState()), () => selector(store.getState()))
    return Object.assign(hook, store)
  }
  return { ...z, create }
})

const React = (await loadModule('react')) as { createElement: (type: unknown, props: unknown) => unknown }
// The tsx files of the app use the automatic JSX runtime; Vitest's own transform wants `React` in scope.
;(globalThis as { React?: unknown }).React = React
const { renderToStaticMarkup } = (await loadModule('react-dom/server')) as { renderToStaticMarkup: (element: unknown) => string }
const data = (await loadModule('@renderer/store/data')) as { applySnapshot: (snapshot: Snapshot) => void }
const { HouseholdTab } = (await loadModule('@renderer/features/settings/HouseholdTab')) as { HouseholdTab: unknown }
const { withOpeningPart } = (await loadModule('@renderer/features/household/actions')) as {
  withOpeningPart: (o: MemberOpening, part: 'owed' | 'deposit', amount: number) => MemberOpening
}

const MAMA = `01KMEM${'0'.repeat(19)}1`
const person = (opening: MemberOpening): HouseholdMember => ({ id: MAMA, name: 'Mama', bankNames: [], inflow: 'ask', archived: false, via: null, opening })

function open(opening: MemberOpening): void {
  const fi: SettingsFile = createDefaultSettings('2026-01-01T00:00:00.000Z')
  const records = Object.fromEntries(COLLECTIONS.map((c) => [c, []])) as unknown as Snapshot['records']
  const status: FolderStatus = { dataDir: '/dane-dom-3', available: true, readOnly: false, readOnlyReason: null, folderSchemaVersion: 1, appSchemaVersion: 1, otherMachines: [], migratedFrom: null, backupPath: null }
  const settings = { ...fi.settings, household: { ...fi.settings.household, since: '2026-11-01', members: [...fi.settings.household.members, person(opening)] } }
  data.applySnapshot({ fi: { ...fi, settings }, records, problems: [], conflicts: [], status, loadMs: 0 })
}
/** The value of Mama's field of the rendered tab by its `data-testid` (the first member, „Dom”, has its own row). */
const field = (html: string, testId: string): string | null => {
  const tag = [...html.matchAll(/<input[^>]*>/g)].map((m) => m[0]).find((t) => t.includes(`data-testid="${testId}"`) && t.includes('aria-label="Mama '))
  return tag ? (tag.match(/value="([^"]*)"/)?.[1] ?? null) : null
}

describe('DOM-3 (D139) w Ustawieniach → Domownicy: saldo na start – dług i zaliczka osobno', () => {
  it('oba pola naraz: ma oddać 50 zł i zaliczka 100 zł', () => {
    open({ owed: 5000, deposit: 10000, since: '2026-10-05' })
    const html = renderToStaticMarkup(React.createElement(HouseholdTab, {}))
    expect(field(html, 'member-opening')).toBe('50,00')
    expect(field(html, 'member-opening-deposit')).toBe('100,00')
  })

  it('wpisanie jednej części zostawia drugą (dług wpisany ręcznie – bez dnia najstarszego zakupu)', () => {
    const both: MemberOpening = { owed: 5000, deposit: 10000, since: '2026-10-05' }
    expect(withOpeningPart(both, 'owed', 7000)).toEqual({ owed: 7000, deposit: 10000, since: null })
    expect(withOpeningPart(both, 'deposit', 3000)).toEqual({ owed: 5000, deposit: 3000, since: '2026-10-05' })
    expect(withOpeningPart(both, 'deposit', 0)).toEqual({ owed: 5000, deposit: 0, since: '2026-10-05' })
    expect(withOpeningPart(both, 'owed', -1)).toEqual({ owed: 0, deposit: 10000, since: null })
  })
})
