/**
 * What Ctrl+K opens beside the screens and the commands (O3, D167): the sub-screens – tabs of Raporty and Analizy, their
 * panels, lists of Operacje, panels of Plan miesiąca, Nadchodzące and Synchronizacja. Offered only once something is typed;
 * Enter opens the right tab at once, scrolls to the panel and marks it (`focusPlace`). Nothing is changed from here:
 * deleting and moving money keep their own windows.
 */
import { noNarrowing, type OperationMark } from '@shared/operationsView'
import { panelKey, panelName } from '@shared/panels'
import { focusPlace, navigate, type Page } from '../../store/ui'
import { setDraft } from '../../store/drafts'
import { useData, listOf } from '../../store/data'
import { lastCurrencyOf } from '@shared/foreign'
import { INTEL_TABS, setIntelTab, type IntelTab } from '../intel/tabs'
import { newOperation, showFilter } from '../operations/state'
import { openSettlements, SETTLEMENTS_PANEL } from '../radar/settlements'
import { setReportTab, type ReportTab } from '../reports/state'

export interface Place {
  id: string
  label: string
  /** The screen it is on, said on the right. */
  at: string
  /** More words it is found by. */
  words?: string
  /** The panel it shows – its name on the page (`Panel` `name` / title). */
  panel?: string
  run: () => void
}

/** A panel's key by its name or title as in the code (`Panel` leaves the numbers out). */
export const placePanel = (page: Page, title: string): string => panelKey(page, panelName(title) ?? title)

const onPage = (page: Page, at: string) => (id: string, label: string, title: string, words?: string): Place => {
  const panel = placePanel(page, title)
  return { id: `place-${id}`, label, at, words, panel, run: () => focusPlace({ panel, label }, { page }) }
}

const report = (tab: ReportTab, label: string, panel: string, words?: string): Place => ({
  ...onPage('reports', 'Raporty')(`report-${tab}`, label, panel, words),
  run: () => {
    setReportTab(tab)
    focusPlace({ panel: placePanel('reports', panel), label }, { page: 'reports' })
  }
})

const analysis = (tab: IntelTab, id: string, label: string, panel: string, words?: string): Place => ({
  ...onPage('intel', `Analizy · ${INTEL_TABS.find((t) => t.id === tab)!.label}`)(`intel-${id}`, label, panel, words),
  run: () => {
    setIntelTab(tab)
    focusPlace({ panel: placePanel('intel', panel), label }, { page: 'intel' })
  }
})

/** Operacje narrowed to one mark, over the whole history – a view (the stored filters stay). */
const marked = (mark: OperationMark, label: string, words?: string): Place => ({
  id: `place-list-${mark}`,
  label,
  at: 'Operacje',
  words,
  run: () => {
    showFilter({ period: { kind: 'all' }, ...noNarrowing(), marks: [mark] })
    navigate({ page: 'operations' })
  }
})

const sync = onPage('sync', 'Synchronizacja')
const month = onPage('month', 'Plan miesiąca')
const radar = onPage('radar', 'Nadchodzące')
const cargo = onPage('cargo', 'Stałe koszty')

/** The screens' own rows of the palette, found by more words than their names. */
export const ACTION_WORDS: Readonly<Record<string, string>> = {
  'page-import': 'importuj wyciąg bank mbank plik',
  sync: 'konflikty pliki z problemami onedrive',
  // The screen's name until 1.29.0.
  inbox: 'powiadomienia',
  updates: 'zaktualizuj aktualizuj aktualizacja nowa wersja',
  backup: 'backup kopia zapasowa zip'
}

export const PLACES: readonly Place[] = [
  sync('deleted', 'Usunięte wpisy', 'Usunięte wpisy', 'kosz przywróć odzyskaj skasowane historia'),
  sync('changelog', 'Dziennik zmian', 'Dziennik zmian', 'historia zmian kto kiedy zmienił komputer'),

  report('briefing', 'Podsumowanie dnia', 'Podsumowanie dnia', 'raport'),
  report('watch', 'Raport tygodnia', 'Raport tygodnia', 'podsumowanie tygodnia'),
  report('debrief', 'Podsumowanie miesiąca', 'Podsumowanie miesiąca', 'pdf raport wydruk zapisz'),
  report('year', 'Przegląd roczny', 'Przegląd roczny', 'pdf raport roku wydruk zapisz podsumowanie'),
  report('export', 'Eksport do pliku: CSV, Excel, pełna kopia ZIP', 'Eksport', 'pdf xlsx arkusz eksportuj export pobierz zapisz plik'),

  analysis('structure', 'wealth', 'Krzywa majątku', 'Krzywa majątku', 'rezerwy historia majątek wykres'),
  analysis('structure', 'balance', 'Bilans miesiąca', 'Bilans miesiąca', 'przychody koszty stopa oszczędności nadwyżka'),
  analysis('structure', 'cushion', 'Bufor i fundusz – 12 miesięcy', 'Bufor i fundusz – 12 miesięcy', 'rezerwy historia'),
  analysis('spending', 'spending', 'Wydatki w czasie', 'Wydatki w czasie', 'historia kategorie miesiące trendy'),
  analysis('spending', 'when', 'Kiedy wydajesz najwięcej', 'Kiedy wydajesz najwięcej', 'godziny dni tygodnia pora'),
  analysis('spending', 'plan', 'Plan a wykonanie', 'Plan a wykonanie', 'koperty limit'),
  analysis('spending', 'comparison', 'Porównanie miesiąca', 'Porównanie miesiąca', 'średnia zeszły miesiąc'),
  analysis('spending', 'inflation', 'Osobista inflacja', 'Osobista inflacja', 'ceny drożej wzrost cen'),
  analysis('forecasts', 'range', 'Prognoza zasięgu', 'Prognoza zasięgu', 'na ile wystarczy'),
  analysis('forecasts', 'course', 'Prognoza na 12 miesięcy', 'Prognoza na 12 miesięcy', 'rok'),
  analysis('forecasts', 'years', 'Prognoza wieloletnia', 'Prognoza wieloletnia', 'lata cele'),
  analysis('forecasts', 'simulator', 'Symulator zmian', 'Symulator zmian', 'prognoza co jeśli'),
  analysis('log', 'log', 'Plan czy impuls – trafność', 'Plan czy impuls', 'impulsy dziennik'),

  marked('uncategorized', 'Operacje bez kategorii', 'do uzupełnienia nieprzypisane brak kategorii'),
  marked('anomaly', 'Nietypowe operacje', 'podejrzane kwota podwójne obciążenie'),
  marked('awaiting', 'Zakupy czekające na zwrot pieniędzy', 'reklamacja zwroty'),
  marked('owed', 'Zakupy domowników do oddania', 'dług domownik rozliczenie'),
  {
    id: 'place-foreign',
    label: 'Zakup w obcej walucie',
    at: 'Nowa operacja',
    words: 'waluta kwota w walucie euro eur dolar usd kurs zagranica',
    run: () => {
      const id = newOperation()
      setDraft(`operation-foreign:${id}`, { currency: lastCurrencyOf(listOf(useData.getState().records.transactions)) })
    }
  },

  month('envelopes', 'Koperty miesiąca', 'Koperty', 'limit budżet'),
  month('cover', 'Pokryj przekroczoną kopertę', 'Koperty', 'pokryj z innej koperty przesuń przekroczenie limit'),
  month('surplus', 'Nadwyżka miesiąca', 'Podsumowanie miesiąca', 'podział nadwyżki reszta pieniądze zostało'),
  month('salary', 'Podział pensji', 'Podział pensji', 'wypłata'),

  radar('loans', 'Pożyczki i długi', 'Pożyczki', 'dług kredyt rata spłata pożyczka'),
  radar('payoff', 'Plan spłaty pożyczek', 'Plan spłaty', 'dług nadpłata'),
  radar('planned', 'Pozycje planowane', 'Pozycje planowane', 'przypomnienie termin zaplanuj'),
  radar('accounts', 'Prognoza sald kont', 'Salda kont', 'za mało na koncie zabraknie'),
  radar('returns', 'Zwroty w drodze', 'Zwroty w drodze', 'zwrot pieniędzy reklamacja'),
  radar('pit38', 'PIT-38', 'PIT-38', 'podatek rozliczenie roczne'),
  // The rule of the link on Pulpit (`settlementsShown`) is the palette's: no panel – no row.
  { id: 'place-settlements', label: SETTLEMENTS_PANEL, at: 'Nadchodzące', words: 'dług domownik oddał kto ile winien', panel: placePanel('radar', SETTLEMENTS_PANEL), run: () => openSettlements() },

  cargo('proposals', 'Stałe opłaty znalezione w historii', 'Z historii – propozycje', 'abonament subskrypcja')
]
