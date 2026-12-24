/**
 * Analizy in tabs (D106 pt 6, T539): Struktura / Wydatki / Prognozy / Plan czy impuls (D117). The 3 / 6 / 12 months switch
 * belongs only to the tabs whose panels read it. The last tab and period are kept on this device (O4) and outside the page
 * – Ctrl+K opens a tab with the page open already.
 */
import { create } from 'zustand'
import { addMonths, monthRange } from '@shared/calc/dates'

export type IntelTab = 'structure' | 'spending' | 'forecasts' | 'log'

export const INTEL_TABS: ReadonlyArray<{
  id: IntelTab
  label: string
  title: string
}> = [
  {
    id: 'structure',
    label: 'Struktura',
    title: 'Krzywa majątku, bilans miesiąca, bufor i fundusz'
  },
  {
    id: 'spending',
    label: 'Wydatki',
    title: 'Plan a wykonanie, porównanie miesiąca, wydatki w czasie, namierzone cele, kiedy wydajesz najwięcej, wyprawy, osobista inflacja'
  },
  {
    id: 'forecasts',
    label: 'Prognozy',
    title: 'Prognoza zasięgu, prognoza na 12 miesięcy, prognoza wieloletnia, symulator zmian'
  },
  {
    id: 'log',
    label: 'Plan czy impuls',
    title: 'Plan czy impuls: trafność planów i wpisy'
  }
]

export const TAB_KEY = 'fi.intel.tab'

/** Whether the panels of the tab read the page's period (3 / 6 / 12 months). */
export const tabReadsPeriod = (tab: IntelTab): boolean => tab === 'spending' || tab === 'log'

/** The page's period: 3 / 6 / 12 months. */
export type Period = '3' | '6' | '12'
export const PERIODS: ReadonlyArray<{ value: Period; label: string }> = [
  { value: '3', label: '3 mies.' },
  { value: '6', label: '6 mies.' },
  { value: '12', label: '12 mies.' }
]

/** The months of the period, ending with the current one. */
export const periodMonths = (month: string, period: Period): string[] => monthRange(addMonths(month, -(Number(period) - 1)), month)

export function readIntelTab(): IntelTab {
  try {
    const v = localStorage.getItem(TAB_KEY)
    return INTEL_TABS.some((t) => t.id === v) ? (v as IntelTab) : 'structure'
  } catch {
    return 'structure'
  }
}

export function storeIntelTab(tab: IntelTab): void {
  try {
    localStorage.setItem(TAB_KEY, tab)
  } catch {
    /* storage unavailable: the choice lives for the session */
  }
}

export const PERIOD_KEY = 'fi.intel.period'

export function readIntelPeriod(): Period {
  try {
    const v = localStorage.getItem(PERIOD_KEY)
    return PERIODS.some((p) => p.value === v) ? (v as Period) : '6'
  } catch {
    return '6'
  }
}

export function storeIntelPeriod(period: Period): void {
  try {
    localStorage.setItem(PERIOD_KEY, period)
  } catch {
    /* storage unavailable: the choice lives for the session */
  }
}

/** What the page shows now, as last chosen on this device. */
export const useIntelUi = create<{ tab: IntelTab; period: Period }>(() => ({ tab: readIntelTab(), period: readIntelPeriod() }))

export function setIntelTab(tab: IntelTab): void {
  useIntelUi.setState({ tab })
  storeIntelTab(tab)
}

export function setIntelPeriod(period: Period): void {
  useIntelUi.setState({ period })
  storeIntelPeriod(period)
}
