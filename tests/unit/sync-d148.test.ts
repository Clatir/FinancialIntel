/**
 * D148 (dryf 21.12.2026, „Pytania na później” 2–4; T973–T975): in Synchronizacja the row of a file not readable now is
 * muted like its banner (D125) – no red mark nor red text; „Scal…” without a base says the merged version takes a list's
 * order from the copy; the lists of changes (Historia, the conflict card, the window of changes) say „kolejność
 * zmieniona” for a list whose order alone changed – not „N pozycji → N pozycji”. And the question of „Otwórz inny
 * folder…” (T972) as the window draws it.
 */
import * as React from 'react'
import { createElement, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import type { StateCreator } from 'zustand'
import type { Problem } from '@shared/api'
import { ORDER_CHANGED_TEXT, diffRecords, isOrderChange, isOrderOnly, merge3 } from '@shared/merge'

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
// The dialog's frame is a portal into the document (none here): its title, content and buttons in place.
vi.mock('../../src/renderer/components/Modal', () => ({
  Modal: ({ title, children, footer, testId }: { title: ReactNode; children: ReactNode; footer?: ReactNode; testId?: string }) =>
    createElement('div', { 'data-testid': testId }, createElement('h2', null, title), children, footer)
}))

const { ProblemRow, mergeOrderNote } = await import('../../src/renderer/features/sync/SyncPage')
const { ChangeList } = await import('../../src/renderer/features/history/HistoryDialog')
const { DiscardUnsavedDialog } = await import('../../src/renderer/app/DiscardUnsavedDialog')
const ask = await import('../../src/renderer/store/discardAsk')

const ruleA = { id: '01K6H3Z0W8Q4M2N5P7R9S1T3VA', mode: 'conditions', label: 'Allegro – prezenty', hits: 3 }
const ruleB = { id: '01K6H3Z0W8Q4M2N5P7R9S1T3VB', mode: 'conditions', label: 'Allegro – dom', hits: 7 }
const ruleC = { id: '01K6H3Z0W8Q4M2N5P7R9S1T3VC', mode: 'exact', label: 'Lidl', hits: 0 }
const fi = (rules: unknown[], updatedBy = 'PC-A', note = '') => ({ schemaVersion: 1, updatedAt: '2026-12-21T10:00:00.000Z', updatedBy, settings: { import: { rules }, note } })

const row = (p: Problem) => renderToStaticMarkup(createElement(ProblemRow, { p, locked: false }))
const changes = (a: unknown, b: unknown) => renderToStaticMarkup(createElement(ChangeList, { changes: diffRecords(a, b), beforeLabel: 'Oryginał', afterLabel: 'Kopia', testId: 'conflict-changes' }))

describe('Synchronizacja: wiersz pliku nieczytelnego wyciszony jak baner', () => {
  it('plik, którego OneDrive jeszcze nie pobrał: plakietka i opis bez czerwieni; uszkodzony – dalej na czerwono', () => {
    const waiting = row({ relPath: 'transactions/2026/a.json', kind: 'corrupt', message: 'Nie można odczytać pliku (OneDrive może go jeszcze pobierać): EBUSY', unreadable: true })
    expect(waiting).toContain('data-state="pending"')
    expect(waiting).toContain('zablokowany')
    expect(waiting).not.toMatch(/text-down|border-down/)
    expect(waiting).toMatch(/class="[^"]*text-muted[^"]*" title="Nie można odczytać pliku/)
    // Read again, never binned: its action stays.
    expect(waiting).toContain('data-testid="problem-reread"')
    const broken = row({ relPath: 'transactions/2026/b.json', kind: 'corrupt', message: 'Uszkodzony JSON' })
    expect(broken).toContain('data-state="error"')
    expect(broken).toContain('border-down/40 text-down')
    expect(broken).toMatch(/class="[^"]*text-down[^"]*" title="Uszkodzony JSON"/)
  })
})

describe('lista zmian: sama zmiana kolejności to „kolejność zmieniona”', () => {
  it('te same reguły w innej kolejności: jeden wiersz „Reguły importu – kolejność zmieniona”, bez „2 pozycje”', () => {
    const html = changes(fi([ruleA, ruleB]), fi([ruleB, ruleA], 'PC-B'))
    expect(html).toContain('Reguły importu')
    expect(html).toContain(`>${ORDER_CHANGED_TEXT}<`)
    expect(html).toContain('data-kind="order"')
    expect(html).not.toContain('pozycje')
  })

  it('kolejność i treść (pozycja dodana, zmieniona) – nie tylko kolejność: dalej liczby, nie „kolejność zmieniona”', () => {
    for (const after of [fi([ruleB, ruleA, ruleC]), fi([ruleB, { ...ruleA, hits: 4 }])]) {
      const html = changes(fi([ruleA, ruleB]), after)
      expect(html).not.toContain(ORDER_CHANGED_TEXT)
      expect(html).toMatch(/\d pozycj/)
    }
  })

  it('isOrderOnly / isOrderChange: tylko listy po id, kolejność wspólnych pozycji', () => {
    expect(isOrderOnly({ before: [ruleA, ruleB], after: [ruleB, ruleA] })).toBe(true)
    expect(isOrderOnly({ before: [ruleA, ruleB], after: [ruleA, ruleB] })).toBe(false)
    expect(isOrderOnly({ before: [ruleA, ruleB], after: [ruleB, { ...ruleA, hits: 4 }] })).toBe(false)
    expect(isOrderOnly({ before: [ruleA, ruleB, ruleA], after: [ruleB, ruleA, ruleA] })).toBe(false)
    expect(isOrderOnly({ before: ['a', 'b'], after: ['b', 'a'] })).toBe(false)
    expect(isOrderChange({ before: [ruleA, ruleB], after: [ruleB, ruleC, ruleA] })).toBe(true)
    expect(isOrderChange({ before: [ruleA, ruleB], after: [ruleA, ruleC, ruleB] })).toBe(false)
  })
})

describe('„Scal…” bez bazy przy zmianie kolejności', () => {
  it('same reguły w innej kolejności: bez pól do wyboru, zdanie o kolejności z kopii i o „Zachowaj tę wersję”', () => {
    const original = fi([ruleA, ruleB])
    const copy = fi([ruleB, ruleA], 'PC-B')
    expect(merge3(undefined, original, copy).conflicts).toEqual([])
    expect(mergeOrderNote(original, copy)).toBe(
      'Kolejność pozycji (Reguły importu) – scalona wersja weźmie ją z kopii; kolejność oryginału zachowasz przyciskiem „Zachowaj tę wersję”.'
    )
  })

  it('bez zmiany kolejności – bez zdania; kolejność obok innej różnicy – zdanie też (scalona wersja i tak bierze kolejność z kopii)', () => {
    expect(mergeOrderNote(fi([ruleA, ruleB]), fi([ruleA, ruleB], 'PC-B', 'inna'))).toBeNull()
    expect(mergeOrderNote(fi([ruleA, ruleB]), fi([ruleA, ruleC, ruleB], 'PC-B'))).toBeNull()
    expect(mergeOrderNote(fi([ruleA, ruleB]), fi([ruleB, ruleA], 'PC-B', 'inna'))).toMatch(/^Kolejność pozycji \(Reguły importu\) – scalona wersja weźmie ją z kopii/)
  })
})

describe('pytanie „Otwórz inny folder…” przy folderze niedostępnym', () => {
  it('liczba zmian, „Anuluj” i „Otwórz mimo to”; bez pytania – nic', () => {
    expect(renderToStaticMarkup(createElement(DiscardUnsavedDialog))).toBe('')
    void ask.askDiscardUnsaved(3)
    const html = renderToStaticMarkup(createElement(DiscardUnsavedDialog))
    expect(html).toContain('data-testid="discard-dialog"')
    expect(html).toContain('3 niezapisane zmiany przepadną – folder danych jest niedostępny.')
    expect(html).toMatch(/data-testid="discard-cancel">Anuluj</)
    expect(html).toMatch(/data-testid="discard-confirm">Otwórz mimo to</)
    ask.answerDiscard(false)
    expect(renderToStaticMarkup(createElement(DiscardUnsavedDialog))).toBe('')
  })
})
