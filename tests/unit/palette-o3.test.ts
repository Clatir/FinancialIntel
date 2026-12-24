import { readdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_MACHINE_PREFS, patchMachinePrefs, type MachinePrefs } from '@shared/machine'
import { panelKey, panelName } from '@shared/panels'
import { byWords } from '@shared/search'

// O3 (D167): Ctrl+K finds what one types – the panels, lists, exports, single notifications, the mode – and turns by itself
// only this computer's switches, with „Cofnij”. The renderer modules are loaded by a path in a variable (as
// `settings-z9.test.ts`): the files stay in the node project.
const store = new Map<string, string>()
vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) })
let prefsOnMain: MachinePrefs = DEFAULT_MACHINE_PREFS
const setMachinePrefs = vi.fn(async (patch: Partial<MachinePrefs>) => (prefsOnMain = patchMachinePrefs(prefsOnMain, patch)))
vi.stubGlobal('window', Object.assign(new EventTarget(), { fi: { setMachinePrefs } }))

type Row = { id: string; label: string; words?: string }
interface Toggle extends Row {
  isOn: (p: MachinePrefs) => boolean
}
const load = <T,>(p: string): Promise<T> => import(p) as Promise<T>
const places = await load<{ PLACES: ReadonlyArray<Row & { panel?: string; at: string }>; ACTION_WORDS: Record<string, string> }>('@renderer/features/palette/places')
const toggles = await load<{
  PALETTE_TOGGLES: readonly Toggle[]
  PALETTE_THEMES: ReadonlyArray<Row & { theme: MachinePrefs['theme'] }>
  turn: (t: Toggle) => Promise<void>
  chooseTheme: (t: MachinePrefs['theme']) => Promise<void>
}>('@renderer/features/palette/toggles')
const items = await load<{ SETTINGS_ITEMS: ReadonlyArray<Row & { tab: string; panel?: string; field?: string }> }>('@renderer/features/palette/settingsItems')
const notify = await load<{ NOTIFY_KEYS: readonly string[] }>('@renderer/features/settings/notifyGroups')
const nav = await load<{ SETTINGS_TABS: ReadonlyArray<{ id: string; label: string }> }>('@renderer/features/settings/settingsNav')
const { useMachine } = await load<{ useMachine: { getState: () => { prefs: MachinePrefs }; setState: (s: { prefs: MachinePrefs }) => void } }>('@renderer/store/machine')
const { useUi } = await load<{ useUi: { getState: () => { toasts: Array<{ text: string; action?: { label: string; run: () => void } }> }; setState: (s: Record<string, unknown>) => void } }>('@renderer/store/ui')

const root = resolve(__dirname, '../..')
const sources = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? sources(join(dir, e.name)) : e.name.endsWith('.tsx') ? [readFileSync(join(dir, e.name), 'utf8')] : []))
const renderer = sources(resolve(root, 'src/renderer')).join('\n')
const palette = readFileSync(resolve(root, 'src/renderer/features/palette/CommandPalette.tsx'), 'utf8')

/** The palette's own commands by their labels in the source (the component needs a window). */
const commands: Row[] = [...palette.matchAll(/id: '([a-z0-9-]+)',\s*label: '([^']+)'/g)].map((m) => ({ id: m[1]!, label: m[2]!, words: places.ACTION_WORDS[m[1]!] }))
const pages: Row[] = [{ id: 'page-import', label: 'Import – CSV z mBanku', words: places.ACTION_WORDS['page-import'] }]
const everything: Row[] = [...commands, ...pages, ...places.PLACES, ...nav.SETTINGS_TABS.map((t) => ({ id: `settings-${t.id}`, label: `Ustawienia: ${t.label}` })), ...toggles.PALETTE_THEMES, ...toggles.PALETTE_TOGGLES, ...items.SETTINGS_ITEMS]
const find = (q: string): string[] => byWords(q, everything).map((x) => x.id)

describe('Ctrl+K znajduje to, co się wpisuje (O3)', () => {
  it.each([
    ['pdf', 'place-report-debrief'],
    ['podsumowanie miesiąca', 'place-report-debrief'],
    ['excel', 'place-report-export'],
    ['usunięte', 'place-deleted'],
    ['importuj', 'page-import'],
    ['bez kategorii', 'place-list-uncategorized'],
    ['dług', 'place-loans'],
    ['nadwyżka', 'place-surplus'],
    ['prognoza', 'place-intel-range'],
    ['historia', 'place-changelog'],
    ['co nowego', 'whats-new'],
    ['zaktualizuj', 'updates'],
    ['domownik', 'members'],
    ['dziś bez wydatków', 'notify-evening'],
    ['pokryj', 'place-cover'],
    ['inflacja', 'place-intel-inflation'],
    ['waluta', 'place-foreign'],
    // „Do zrobienia” by the name it had until 1.29.0.
    ['powiadomienia', 'inbox']
  ])('„%s” – dotąd nic nie znajdowało, teraz prowadzi do %s', (q, id) => {
    expect(find(q)).toContain(id)
  })

  it.each(['eksport', 'konflikt', 'saldo', 'mbank', 'cisza', 'ciemny', 'firewall', 'kosz', 'pożyczka', 'token'])('„%s” – znajdowane jak dotąd', (q) => {
    expect(find(q).length).toBeGreaterThan(0)
  })

  it('nazwane tak najpierw, potem znalezione po słowach; bez polskich znaków też', () => {
    expect(find('wieczorne').slice(0, 1)).toEqual(['notify-evening'])
    expect(find('usuniete')[0]).toBe('place-deleted')
    // A word begun by what is typed before one that only holds it.
    expect(find('historia')[0]).toBe('place-deleted')
    expect(find('eksport')[0]).toBe('place-report-export')
    expect(find('saldo')[0]).toBe('opening')
    // A name of a member or a shop is not hidden under a piece of another word („dolar”).
    expect(find('ola')).toEqual([])
    expect(byWords('pit', [{ label: 'Pulpit' }, { label: 'PIT-38' }]).map((x) => x.label)).toEqual(['PIT-38', 'Pulpit'])
  })

  it('identyfikatory bez powtórzeń (cmdk rozróżnia wiersze po nich)', () => {
    for (const list of [places.PLACES, items.SETTINGS_ITEMS, [...toggles.PALETTE_THEMES, ...toggles.PALETTE_TOGGLES]]) expect(new Set(list.map((x) => x.id)).size).toBe(list.length)
  })
})

describe('nazwy plików raportów (O4)', () => {
  it('podsumowanie_RRRR-MM.pdf i przeglad_RRRR.pdf – nigdzie w oknie nazwy pliku ze słowem „debriefing”', async () => {
    const reports = await load<{ monthPdfName: (m: string) => string; yearPdfName: (y: string) => string }>('@renderer/features/reports/state')
    expect(reports.monthPdfName('2026-11')).toBe('podsumowanie_2026-11.pdf')
    expect(reports.yearPdfName('2026')).toBe('przeglad_2026.pdf')
    expect(renderer).not.toMatch(/debriefing[^\s'"`]*\.(pdf|csv|xlsx)/)
  })
})

describe('miejsca istnieją w oknie', () => {
  const titles = new Set([...renderer.matchAll(/(?:title|name|SETTLEMENTS_PANEL)\s*=\s*\{?["'`]([^"'`$]+)/g)].map((m) => m[1]!.trim()))
  const known = (page: string) => new Set([...titles].flatMap((t) => [panelKey(page, t), panelKey(page, panelName(t) ?? t)]))

  it('każdy panel z listy ma swój tytuł albo nazwę w kodzie', () => {
    for (const p of places.PLACES) if (p.panel) expect([...known(p.panel.split(':')[0]!)], p.id).toContain(p.panel)
  })

  it('każde ustawienie prowadzi do panelu albo pola, które jest w kodzie', () => {
    for (const x of items.SETTINGS_ITEMS) {
      expect(!!x.panel !== !!x.field, x.id).toBe(true)
      if (x.field) expect(renderer, x.id).toMatch(new RegExp(`(data-testid|testId)="${x.field}"`))
      if (x.panel) expect([...titles], x.id).toContain(x.panel)
    }
  })
})

describe('przełączniki tego komputera (O3)', () => {
  beforeEach(() => {
    prefsOnMain = DEFAULT_MACHINE_PREFS
    useMachine.setState({ prefs: DEFAULT_MACHINE_PREFS })
    useUi.setState({ toasts: [] })
    setMachinePrefs.mockClear()
  })
  const prefs = () => useMachine.getState().prefs
  const last = () => useUi.getState().toasts.at(-1)
  const evening = toggles.PALETTE_TOGGLES.find((t) => t.id === 'notify-evening')!

  it('każde powiadomienie ma swój przełącznik; każdy zmienia tylko siebie', () => {
    expect(toggles.PALETTE_TOGGLES.filter((t) => t.id.startsWith('notify-')).map((t) => t.id.slice(7)).sort()).toEqual([...notify.NOTIFY_KEYS].sort())
  })

  it('Enter przełącza, mówi i daje „Cofnij”; inne powiadomienia zostają', async () => {
    expect(prefs().notify.evening).toBe(true)
    await toggles.turn(evening)
    expect(setMachinePrefs).toHaveBeenCalledTimes(1)
    expect(prefs().notify).toEqual({ ...DEFAULT_MACHINE_PREFS.notify, evening: false })
    expect(last()).toMatchObject({ text: 'Wieczorne dopisanie wydatków: wyłączone.', action: { label: 'Cofnij' } })
    // Another switch meanwhile: „Cofnij” takes back its own only.
    useMachine.setState({ prefs: { ...prefs(), notify: { ...prefs().notify, briefing: false } } })
    prefsOnMain = prefs()
    last()!.action!.run()
    await vi.waitFor(() => expect(prefs().notify).toEqual({ ...DEFAULT_MACHINE_PREFS.notify, briefing: false }))
  })

  it('„Cofnij” po zmianie w Ustawieniach nie nadpisuje jej – mówi o tym', async () => {
    await toggles.turn(evening)
    const undo = last()!.action!.run
    useMachine.setState({ prefs: DEFAULT_MACHINE_PREFS })
    setMachinePrefs.mockClear()
    undo()
    expect(setMachinePrefs).not.toHaveBeenCalled()
    expect(last()!.text).toMatch(/^Nic nie cofnięto/)
  })

  it('tryb: wybór z „Cofnij”; wybrany już – samo słowo, bez zapisu', async () => {
    await toggles.chooseTheme('dark')
    expect(prefs().theme).toBe('dark')
    expect(last()).toMatchObject({ text: 'Tryb ciemny: wybrany.', action: { label: 'Cofnij' } })
    setMachinePrefs.mockClear()
    await toggles.chooseTheme('dark')
    expect(setMachinePrefs).not.toHaveBeenCalled()
    expect(last()!.text).toBe('Tryb ciemny jest już wybrany.')
  })

  it('z palety nie zmienia się nic w budżecie: przełączniki to tylko ustawienia komputera, bez kasowania i kwot', () => {
    const src = readFileSync(resolve(root, 'src/renderer/features/palette/toggles.ts'), 'utf8') + readFileSync(resolve(root, 'src/renderer/features/palette/places.ts'), 'utf8')
    expect(src).not.toMatch(/updateSettings|updateOperation|deleteWithUndo|deleteRecord/)
  })
})
