/**
 * The switches Ctrl+K turns by itself (O3, D167): only this computer's – each notification, the mode, the contrast, the start
 * with hidden amounts – with the state shown and „Cofnij”. The budget's settings and amounts are only led to
 * (`settingsItems.ts`): they reach every computer.
 */
import type { MachinePrefs } from '@shared/machine'
import { THEME_PREFS, type ThemePref } from '@shared/theme'
import { setMachinePrefs, useMachine } from '../../store/machine'
import { toast, undoKept } from '../../store/ui'
import type { NotifyKey } from '../settings/notifyGroups'

export interface PaletteToggle {
  id: string
  label: string
  words?: string
  /** „włączone” of a notification, „włączony” of a mode. */
  form: 'e' | 'y'
  isOn: (p: MachinePrefs) => boolean
  patch: (p: MachinePrefs, on: boolean) => Partial<MachinePrefs>
}

/** A notification's own name – the row of Ustawienia is a sentence with its rule. */
const NOTIFY_NAME: Readonly<Record<NotifyKey, [label: string, words?: string]>> = {
  briefing: ['Poranne podsumowanie dnia', 'rano'],
  evening: ['Wieczorne dopisanie wydatków', 'wieczór dziś bez wydatków przypomnienie'],
  low: ['Ostrzeżenie, gdy na dziś zostało mało', 'przydział koperta powyżej 80%'],
  overrun: ['Ostrzeżenie o przekroczeniu', 'przydział dnia koperta limit'],
  debriefing: ['Przypomnienie o zamknięciu miesiąca', 'podsumowanie miesiąca 1. dnia'],
  week: ['Podsumowanie tygodnia w niedzielę', 'raport tygodnia salda do sprawdzenia'],
  yearReview: ['Przypomnienie o roku do przejrzenia', 'przegląd roczny styczeń'],
  asteroid: ['Przypomnienie o opłacie okresowej', 'termin'],
  cargo: ['Przypomnienie o niezapłaconej stałej opłacie', 'stałe koszty po terminie'],
  plans: ['Przypomnienie o pozycjach planowanych', 'termin koniec stałej opłaty'],
  accounts: ['Ostrzeżenie, gdy na koncie zabraknie na płatność', 'saldo za mało na koncie'],
  loans: ['Przypomnienie o racie po terminie', 'pożyczka dług spłata'],
  pit38: ['Przypomnienie o PIT-38', 'podatek 30 kwietnia'],
  importOverdue: ['Przypomnienie o zaległym imporcie', 'mbank plik bank'],
  house: ['Przypomnienie, gdy domownik nie oddał', 'dług za zakupy rozliczenie'],
  returns: ['Przypomnienie o zwrocie, który nie dotarł', 'reklamacja pieniądze'],
  ictj: ['Powiadomienie o nowej wypłacie w ICTTJ', 'ict trade journal podział wpływu xtb'],
  cargoWatch: ['Ostrzeżenie o zmianie stałej opłaty', 'stałe koszty nowa cena'],
  anomalies: ['Ostrzeżenie o nietypowej operacji', 'nieznany sygnał podwójne obciążenie']
}

const notifyToggle = (key: NotifyKey): PaletteToggle => ({
  id: `notify-${key}`,
  label: NOTIFY_NAME[key][0],
  words: `powiadomienie powiadomienia ${NOTIFY_NAME[key][1] ?? ''}`,
  form: 'e',
  isOn: (p) => p.notify[key],
  // Only its own switch: the others and the hours as they are now.
  patch: (p, on) => ({ notify: { ...p.notify, [key]: on } })
})

export const PALETTE_TOGGLES: readonly PaletteToggle[] = [
  ...(Object.keys(NOTIFY_NAME) as NotifyKey[]).map(notifyToggle),
  { id: 'contrast', label: 'Wyższy kontrast', words: 'wygląd czytelność', form: 'y', isOn: (p) => p.highContrast, patch: (_, highContrast) => ({ highContrast }) },
  { id: 'hide-start', label: 'Start z ukrytymi kwotami', words: 'prywatność ukrywanie kwot', form: 'y', isOn: (p) => p.hideOnStart, patch: (_, hideOnStart) => ({ hideOnStart }) }
]

export const toggleState = (t: Pick<PaletteToggle, 'form'>, on: boolean): string => `${on ? 'włączon' : 'wyłączon'}${t.form}`

/** Turn a switch the other way and say so; „Cofnij” only while it is still as turned here (it may be changed in Ustawienia since). */
export async function turn(t: PaletteToggle): Promise<void> {
  const prefs = () => useMachine.getState().prefs
  const on = !t.isOn(prefs())
  await setMachinePrefs(t.patch(prefs(), on))
  toast(`${t.label}: ${toggleState(t, on)}.`, 'success', 8000, {
    label: 'Cofnij',
    run: () => (t.isOn(prefs()) === on ? void setMachinePrefs(t.patch(prefs(), !on)) : undoKept(0, 1))
  })
}

const THEME_NAME: Readonly<Record<ThemePref, string>> = { system: 'Tryb systemowy', light: 'Tryb jasny', dark: 'Tryb ciemny' }

/** The mode: one of three – chosen, not switched. */
export const PALETTE_THEMES: ReadonlyArray<{ id: string; label: string; words: string; theme: ThemePref }> = THEME_PREFS.map((theme) => ({
  id: `theme-${theme}`,
  label: THEME_NAME[theme],
  words: `wygląd motyw kolory ${theme === 'system' ? 'jak w windows jasny ciemny' : theme === 'dark' ? 'noc' : 'dzień'}`,
  theme
}))

export async function chooseTheme(theme: ThemePref): Promise<void> {
  const before = useMachine.getState().prefs.theme
  if (before === theme) return toast(`${THEME_NAME[theme]} jest już wybrany.`)
  await setMachinePrefs({ theme })
  toast(`${THEME_NAME[theme]}: wybrany.`, 'success', 8000, {
    label: 'Cofnij',
    run: () => (useMachine.getState().prefs.theme === theme ? void setMachinePrefs({ theme: before }) : undoKept(0, 1))
  })
}
