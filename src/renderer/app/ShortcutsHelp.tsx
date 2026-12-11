// adapted from ICTTJ src/renderer/app/ShortcutsHelp.tsx @ 84a8339
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { shortcutLabel } from '@shared/machine'
import { GLOSSARY, ICT_GLOSSARY } from '@shared/glossary'
import { IconClose } from '../components/icons'
import { useFocusTrap } from '../components/trap'
import { Kbd } from '../components/ui'
import { PAGES } from '../features/screens/pages'
import { api } from '../lib/api'
import { useMachine } from '../store/machine'
import { KEYS, pageKeys } from '../components/shortcuts'

/** The quick entry's row: its shortcut of this computer (N37), not a fixed one. */
const QUICK_ROW = '\u0000quick'

const GROUPS: Array<{ title: string; items: Array<[string, string]> }> = [
  {
    title: 'Ogólne',
    items: [
      [KEYS.palette, 'paleta komend'],
      [KEYS.save, 'zapisz teraz (zapis i tak jest automatyczny)'],
      [KEYS.newOperation, 'nowa operacja'],
      [QUICK_ROW, 'szybki wpis – w całym systemie (zmiana: Ustawienia → Zasobnik i start)'],
      [KEYS.hideAmounts, 'ukryj / pokaż kwoty'],
      ['Ctrl+Plus / Ctrl+Minus', 'większy / mniejszy interfejs (90–150 %)'],
      ['Ctrl+Shift+0', 'interfejs 100 %'],
      ['Alt+← / Alt+→', 'wstecz / dalej po ekranach (też przyciski myszy)'],
      ['Esc', 'wstecz z Ustawień, Synchronizacji i Powiadomień'],
      [KEYS.help, 'ta ściąga']
    ]
  },
  {
    title: 'Ekrany',
    items: [
      ...PAGES.map((p): [string, string] => [pageKeys(p.key), p.label.toLowerCase()]),
      [KEYS.sync, 'synchronizacja i problemy'],
      [KEYS.inbox, 'powiadomienia do rozpatrzenia'],
      [KEYS.settings, 'ustawienia']
    ]
  },
  {
    // UX-53: the panels' controls were in tooltips only.
    title: 'Panele',
    items: [
      ['dwuklik tytułu', 'zwiń / rozwiń panel'],
      ['× w nagłówku', 'ukryj panel – przywrócisz go w menu „Układ” nad stroną'],
      ['przycisk w nagłówku', 'odłącz do osobnego okna (panele Pulpitu) albo powiększ'],
      ['↑ ↓ na uchwycie (Shift: × 5)', 'wysokość panelu'],
      ['Home / Esc na uchwycie, dwuklik', 'naturalna wysokość'],
      ['Esc', 'zamknij powiększenie panelu'],
      ['F11', 'pełny ekran osobnego okna (Esc – wyjście)']
    ]
  },
  {
    // UX-63: the quick entry's keys were told nowhere.
    title: 'Szybki wpis',
    items: [
      ['Enter', 'zapisz i zamknij okno'],
      ['Ctrl+Enter', 'zapisz i zostaw okno na kolejny wpis'],
      ['Esc', 'zamknij okno (wpisane zostaje)'],
      ['Alt+P / Alt+I', 'plan / impuls (dziennik zakupów)']
    ]
  },
  {
    // D105: the ticked operations and the menu under the right button.
    title: 'Lista operacji',
    items: [
      ['/', 'szukaj'],
      ['↑ ↓', 'poprzednia / następna operacja'],
      ['Ctrl klik', 'zaznacz / odznacz operację'],
      ['Shift klik', 'zaznacz zakres od ostatnio klikniętej'],
      ['Shift ↑ ↓', 'rozszerz zaznaczenie'],
      ['Ctrl+A', 'zaznacz wszystkie widoczne'],
      ['Esc', 'odznacz wszystkie'],
      ['prawy przycisk', 'zmień zaznaczone (menu)']
    ]
  }
]

export function ShortcutsHelp() {
  const [open, setOpen] = useState(false)
  const quickShortcut = useMachine((s) => s.prefs.quickShortcut)
  // Taken by another program: the shortcut shown does nothing – said here too.
  const [registered, setRegistered] = useState(true)
  useEffect(() => {
    if (!open) return
    let alive = true
    void api.quickShortcutState().then((st) => alive && setRegistered(st.registered || !st.accelerator), () => undefined)
    return () => {
      alive = false
    }
  }, [open, quickShortcut])
  const quickKeys = quickShortcut ? shortcutLabel(quickShortcut) : 'brak skrótu'
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = document.activeElement
      const typing = el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT')
      if (e.key === 'F1' || (e.key === '?' && !typing && !e.ctrlKey)) {
        e.preventDefault()
        setOpen((o) => !o)
      } else if (e.key === 'Escape' && open) {
        e.preventDefault()
        e.stopPropagation()
        setOpen(false)
      }
    }
    const onOpen = () => setOpen(true)
    window.addEventListener('keydown', onKey, true)
    window.addEventListener('fi:shortcuts', onOpen)
    return () => {
      window.removeEventListener('keydown', onKey, true)
      window.removeEventListener('fi:shortcuts', onOpen)
    }
  }, [open])
  if (!open) return null
  return (
    <div className="fixed inset-0 z-50 flex animate-fade-in items-center justify-center scrim" onMouseDown={() => setOpen(false)} data-testid="shortcuts">
      <HelpBox>
        <div className="flex h-12 items-center border-b border-line pr-2 pl-4">
          <span className="flex-1 text-[16px] font-semibold text-fg-strong">Skróty klawiszowe i słowniczek</span>
          <button className="btn btn-ghost px-1.5" onClick={() => setOpen(false)} aria-label="Zamknij">
            <IconClose />
          </button>
        </div>
        <div className="grid max-h-[calc(100vh-120px)] grid-cols-3 gap-x-6 gap-y-4 overflow-y-auto p-4">
          {GROUPS.map((g) => (
            <div key={g.title} className="flex flex-col gap-1">
              <span className="mb-1 text-[14px] font-semibold text-fg-strong">{g.title}</span>
              {g.items.map(([keys, what]) => (
                <div key={keys} className="flex items-baseline justify-between gap-3 text-[12px]">
                  <span className="text-fg">
                    {what}
                    {keys === QUICK_ROW && !registered && quickShortcut && <span className="block text-[12px] text-warn">zajęty przez inny program – zmień go w Ustawieniach</span>}
                  </span>
                  <Kbd>{keys === QUICK_ROW ? quickKeys : keys}</Kbd>
                </div>
              ))}
            </div>
          ))}
          {/* F29: the metaphor's glossary – each ship's word with its real meaning. */}
          <div className="col-span-3 flex flex-col gap-1 border-t border-line pt-3" data-testid="shortcuts-glossary">
            <span className="mb-1 text-[14px] font-semibold text-fg-strong">Słowniczek pojęć</span>
            <div className="grid grid-cols-2 gap-x-6 gap-y-1">
              {GLOSSARY.map((g) => (
                <div key={g.term} className="text-[12px]" data-testid="glossary-term">
                  <span className="text-fg-strong">{g.term}</span> <span className="text-muted">– {g.meaning}</span>
                </div>
              ))}
            </div>
          </div>
          {/* AP-23: the ICT terms of the screens – the term stays in English, what it means for the money in Polish. */}
          <div className="col-span-3 flex flex-col gap-1 border-t border-line pt-3" data-testid="shortcuts-ict-glossary">
            <span className="label mb-1 text-accent">Terminy ICT</span>
            <div className="grid grid-cols-2 gap-x-6 gap-y-1">
              {ICT_GLOSSARY.map((g) => (
                <div key={g.term} className="text-[12px]" data-testid="ict-term">
                  <span className="text-fg-strong">{g.term}</span> <span className="text-muted">– {g.meaning}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </HelpBox>
    </div>
  )
}

/** The help's box (AP-34, IN.28): the focus inside while it is open, back where it was after. */
function HelpBox({ children }: { children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null)
  useFocusTrap(box)
  return (
    <div ref={box} tabIndex={-1} role="dialog" aria-modal aria-label="Skróty klawiszowe" className="w-[860px] animate-pop-in rounded-lg border border-line-strong bg-panel outline-none" onMouseDown={(e) => e.stopPropagation()}>
      {children}
    </div>
  )
}
