/**
 * Fixes carried over from ICTTJ to the screens (drift report of 21.12.2026, items 15–18): files waiting for OneDrive apart
 * from damaged ones; Enter on a refused number said like leaving the field; a detached window with its own error boundary;
 * the „Układ” menu scrolling instead of running off the window.
 */
import * as React from 'react'
import { createElement, type ReactElement, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { StateCreator } from 'zustand'
import type { Problem } from '@shared/api'
import { createDefaultSettings } from '@shared/defaults'
import { COLLECTIONS } from '@shared/paths'

const api = { onDetachProps: vi.fn(), detachReady: vi.fn(async () => null), openLogs: vi.fn(async () => undefined), setTrayStatus: vi.fn(async () => undefined) }
vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => undefined, removeItem: () => undefined })
const close = vi.fn()
vi.stubGlobal('window', Object.assign(new EventTarget(), { fi: api, close }))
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

const data = await import('../../src/renderer/store/data')
const ui = await import('../../src/renderer/store/ui')
const { Banners } = await import('../../src/renderer/app/Banners')
const { useInbox } = await import('../../src/renderer/features/inbox/state')
const { NumberField } = await import('../../src/renderer/components/ui')
const { ErrorBoundary } = await import('../../src/renderer/app/ErrorBoundary')
const { DetachedApp } = await import('../../src/renderer/features/detach/DetachedApp')
const { Toasts } = await import('../../src/renderer/components/Toasts')

const waiting = (name: string): Problem => ({ relPath: `transactions/${name}.json`, kind: 'corrupt', message: 'Nie można odczytać pliku', unreadable: true })
const damaged: Problem = { relPath: 'transactions/zly.json', kind: 'corrupt', message: 'Uszkodzony JSON' }
const unknown: Problem = { relPath: 'notatki.json', kind: 'unknown-file', message: 'Nieznany plik JSON' }

function open(problems: Problem[]): void {
  const records = Object.fromEntries(COLLECTIONS.map((c) => [c, []])) as never
  data.applySnapshot({
    fi: createDefaultSettings('2026-01-01T00:00:00.000Z'),
    records,
    problems,
    conflicts: [],
    status: { dataDir: '/dane', available: true, readOnly: true, readOnlyReason: null, folderSchemaVersion: 1, appSchemaVersion: 1, otherMachines: [], migratedFrom: null, backupPath: null },
    loadMs: 0
  })
}

describe('pliki czekające na OneDrive osobno od uszkodzonych', () => {
  it('same nieczytelne: łagodny baner, bez „Pliki z błędami” i „Rozstrzygnij”', () => {
    open([waiting('a'), waiting('b')])
    const html = renderToStaticMarkup(createElement(Banners))
    expect(html).toContain('data-testid="banner-pending"')
    expect(html).toContain('Pliki czekają na pobranie z OneDrive: 2.')
    expect(html).not.toContain('banner-sync')
    expect(html).not.toContain('Pliki z błędami')
    expect(html).not.toContain('Rozstrzygnij')
    expect(html).not.toContain('btn-accent')
    expect(html).not.toContain('text-down')
    expect(html).not.toContain('text-accent')
  })

  it('razem: błędy liczone bez czekających i bez nieznanych plików', () => {
    open([waiting('a'), waiting('b'), damaged, unknown])
    const html = renderToStaticMarkup(createElement(Banners))
    expect(html).toContain('Pliki z błędami: 1.')
    expect(html).toContain('Rozstrzygnij')
    expect(html).toContain('Pliki czekają na pobranie z OneDrive: 2.')
  })

  it('Powiadomienia (komputer i telefon): czekający plik nie jest meldunkiem o błędzie', () => {
    const Probe = () => createElement('i', null, useInbox(0).map((i) => i.text).join('|'))
    open([waiting('a')])
    expect(renderToStaticMarkup(createElement(Probe))).not.toContain('z błędem')
    open([waiting('a'), damaged])
    expect(renderToStaticMarkup(createElement(Probe))).toContain('1 plik z błędem')
  })
})

type Input = ReactElement<{ onChange: (e: unknown) => void; onKeyDown: (e: unknown) => void; onBlur: () => void }>

/** The field with `typed` in it, not yet left: its input's handlers as the next key would find them. */
function typedField(props: Record<string, unknown>, typed: string): Input['props'] {
  const render = (NumberField as unknown as { render: (p: unknown, ref: null) => Input }).render
  let input: Input | null = null
  const Probe = () => {
    input = render(props, null)
    const done = React.useRef(false)
    if (!done.current) {
      done.current = true
      input.props.onChange({ currentTarget: { value: typed } })
    }
    return null
  }
  renderToStaticMarkup(createElement(Probe))
  return input!.props
}

const enter = { key: 'Enter', shiftKey: false, preventDefault: () => undefined, currentTarget: { blur: () => undefined } }

describe('Enter w polu liczbowym z odrzuconym tekstem', () => {
  beforeEach(() => ui.useUi.setState({ toasts: [] }))

  it('pole „na żywo” mówi to samo co przy wyjściu z pola', () => {
    const onChange = vi.fn()
    typedField({ value: 7, onChange }, '12,,5').onKeyDown(enter)
    expect(ui.useUi.getState().toasts.map((t) => t.text)).toEqual(['To nie jest liczba – zostaje poprzednia.'])
    expect(onChange).not.toHaveBeenCalled()
  })

  it('z onReject – woła je zamiast toastu', () => {
    const onReject = vi.fn()
    typedField({ value: 7, onChange: vi.fn(), onReject, isValid: (v: number | null) => v != null && v <= 24 }, '30').onKeyDown(enter)
    expect(onReject).toHaveBeenCalledWith(30)
    expect(ui.useUi.getState().toasts).toEqual([])
  })

  it('wyjście z pola przed przerysowaniem (Ctrl+Enter, szybki wpis) nie mówi drugi raz', () => {
    const onReject = vi.fn()
    const field = typedField({ value: 7, onChange: vi.fn(), onReject }, 'abc')
    field.onKeyDown(enter)
    field.onBlur()
    expect(onReject).toHaveBeenCalledTimes(1)
  })

  it('przyjęty tekst: Enter milczy', () => {
    const onReject = vi.fn()
    typedField({ value: 7, onChange: vi.fn(), onReject }, '8').onKeyDown(enter)
    expect(onReject).not.toHaveBeenCalled()
    expect(ui.useUi.getState().toasts).toEqual([])
  })
})

/** Every element of a tree, the props' children walked (nothing rendered). */
function elements(node: ReactNode): ReactElement<Record<string, unknown>>[] {
  if (Array.isArray(node)) return node.flatMap(elements)
  if (!React.isValidElement<Record<string, unknown>>(node)) return []
  return [node, ...elements(node.props.children as ReactNode)]
}

describe('okno odłączonego panelu', () => {
  it('panel stoi w granicy błędów, z powrotem do okna głównego', () => {
    let tree: ReactNode = null
    const Probe = () => {
      tree = DetachedApp()
      return null
    }
    renderToStaticMarkup(createElement(Probe))
    const boundary = elements(tree).find((e) => e.type === ErrorBoundary)
    expect(boundary?.props.detached).toBe(true)
    // The boundary's „Folder logów” says its failure in a toast – this window draws them.
    expect(elements(tree).some((e) => e.type === Toasts)).toBe(true)
  })

  it('granica w tym oknie: „Wróć do okna głównego” zamyka okno', () => {
    const boundary = new ErrorBoundary({ detached: true, children: null })
    boundary.state = { error: new Error('x') }
    boundary.setState = () => undefined
    const view = boundary.render() as ReactElement
    const html = renderToStaticMarkup(view)
    expect(html).toContain('Wróć do okna głównego')
    expect(html).toContain('albo wrócić do okna głównego.')
    expect(html).not.toContain('Pulpit')
    const back = elements(view).find((e) => e.props['data-testid'] === 'error-boundary-close')
    ;(back!.props.onClick as () => void)()
    expect(close).toHaveBeenCalledTimes(1)
  })
})
