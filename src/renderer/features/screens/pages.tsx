import type { ReactNode } from 'react'
import { IconBars, IconBox, IconDoc, IconEnvelope, IconGrid, IconImport, IconList, IconRadar, IconStar } from '../../components/icons'
import type { Page } from '../../store/ui'

export interface PageDef {
  page: Exclude<Page, 'settings' | 'sync' | 'wizard' | 'inbox'>
  label: string
  /** What the screen holds: the tooltip of its menu row (6a: no subtitles under the names). */
  sub: string
  icon: (size: number) => ReactNode
  /** Ctrl + this key opens the screen (Ctrl+1…0 in the menu's order). */
  key: string
}

/** Screens of the side menu in their order (docs/specyfikacja.md, „Ekrany”); Ctrl+8 free since Dowództwo went (T716, T728). */
export const PAGES: readonly PageDef[] = [
  { page: 'bridge', label: 'Pulpit', sub: 'stan budżetu', icon: (s) => <IconGrid size={s} />, key: '1' },
  { page: 'operations', label: 'Operacje', sub: 'wydatki i wpływy', icon: (s) => <IconList size={s} />, key: '2' },
  { page: 'import', label: 'Import', sub: 'CSV z mBanku', icon: (s) => <IconImport size={s} />, key: '3' },
  { page: 'month', label: 'Plan miesiąca', sub: 'pensja i koperty', icon: (s) => <IconEnvelope size={s} />, key: '4' },
  { page: 'cargo', label: 'Stałe koszty', sub: 'cykliczne opłaty', icon: (s) => <IconBox size={s} />, key: '5' },
  { page: 'starmap', label: 'Cele', sub: 'oszczędzanie', icon: (s) => <IconStar size={s} />, key: '6' },
  { page: 'radar', label: 'Nadchodzące', sub: '90 dni', icon: (s) => <IconRadar size={s} />, key: '7' },
  { page: 'intel', label: 'Analizy', sub: 'wskaźniki i trendy', icon: (s) => <IconBars size={s} />, key: '9' },
  { page: 'reports', label: 'Raporty', sub: 'podsumowania i eksport', icon: (s) => <IconDoc size={s} />, key: '0' }
]

export const pageDef = (page: Page): PageDef | undefined => PAGES.find((p) => p.page === page)
