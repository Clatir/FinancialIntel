import type { NotifyPrefs } from '@shared/machine'

/**
 * The switches of the notifications (UX-45): the `NotifyPrefs` keys that hold on / off – not the hours, nor the two of
 * Sunday that „Podsumowanie tygodnia” replaced (kept in the file for an older version).
 */
export type NotifyKey = Exclude<keyof NotifyPrefs, 'briefingTime' | 'eveningTime' | 'balances' | 'watch'>

export interface NotifyGroup {
  id: string
  label: string
  rows: ReadonlyArray<[NotifyKey, string]>
}

/** The notifications by what they are about; each row keeps its text. */
export const NOTIFY_GROUPS: readonly NotifyGroup[] = [
  {
    id: 'day',
    label: 'Dzień i miesiąc',
    rows: [
      ['briefing', 'Poranne podsumowanie dnia – przed innymi powiadomieniami'],
      ['evening', 'Wieczorne dopisanie – tylko w dniu bez żadnego wydatku'],
      ['low', 'Na dziś poniżej 20% przydziału albo koperta powyżej 80%'],
      ['overrun', 'Przekroczenie przydziału albo koperty'],
      ['debriefing', 'Podsumowanie miesiąca – 1. dnia miesiąca'],
      ['week', 'Podsumowanie tygodnia – w niedzielę od 18:00: wydatki tygodnia i salda do sprawdzenia'],
      ['yearReview', 'Przegląd roczny – w styczniu, za rok zamknięty']
    ]
  },
  {
    id: 'payments',
    label: 'Płatności i terminy',
    rows: [
      ['asteroid', 'Opłata okresowa – 14 i 3 dni przed terminem'],
      ['cargo', 'Stała opłata niezapłacona – 3 dni po terminie bez płatności'],
      ['plans', 'Pozycje planowane i terminy (dni przed, ustawione w pozycji), pozycja po terminie, koniec stałej opłaty – 14 dni przed'],
      ['accounts', 'Za mało na koncie przed płatnością (salda kont za 90 dni)'],
      ['loans', 'Rata pożyczki 3 dni po terminie (własna albo spłata od dłużnika)'],
      ['pit38', 'PIT-38 – 14 i 3 dni przed 30 kwietnia']
    ]
  },
  {
    id: 'data',
    label: 'Dane i rozliczenia',
    rows: [
      ['importOverdue', 'Zaległy import z mBanku – jedno przypomnienie'],
      ['house', 'Domownik nie oddał za zakupy – po 30 dniach od najstarszego'],
      ['returns', 'Zwrot pieniędzy, który nie dotarł w terminie'],
      ['ictj', 'Nowa wypłata w ICTTJ do podziału']
    ]
  },
  {
    id: 'sensors',
    label: 'Czujniki',
    rows: [
      ['cargoWatch', 'Stałe koszty: opłata w nowej cenie, opłata bez płatności, nowa opłata w historii'],
      ['anomalies', 'Nieznany sygnał: nietypowa kwota, nowy kontrahent, możliwe podwójne obciążenie']
    ]
  }
]

export const NOTIFY_KEYS: readonly NotifyKey[] = NOTIFY_GROUPS.flatMap((g) => g.rows.map(([k]) => k))

/** How many of `keys` are on, and how many there are. */
export function notifyCount(n: NotifyPrefs, keys: readonly NotifyKey[] = NOTIFY_KEYS): { on: number; all: number } {
  return { on: keys.filter((k) => n[k]).length, all: keys.length }
}

/** The switches of `keys` as they were in `before`; what was changed since in the others (and the hours) stays as it is in `current`. */
export function notifyRestore(current: NotifyPrefs, before: NotifyPrefs, keys: readonly NotifyKey[]): NotifyPrefs {
  const next = { ...current }
  for (const k of keys) next[k] = before[k]
  return next
}

/** The switches of `keys` all set to `on`; the rest (the hours) as they were. */
export function notifySetAll(n: NotifyPrefs, keys: readonly NotifyKey[], on: boolean): NotifyPrefs {
  const next = { ...n }
  for (const k of keys) next[k] = on
  return next
}
