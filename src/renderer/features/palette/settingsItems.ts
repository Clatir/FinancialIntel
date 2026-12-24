import type { SettingsItem } from '@shared/search'

/**
 * The settings found by what they set (F19: „cisza nocna” → Rezerwy i limity). Every panel of Ustawienia that holds a
 * setting has a line here (UX-19), on the tab where the panel is; `panel` / `field` – what Enter scrolls to and marks (O3): a
 * field takes the focus with its value selected. The game's thresholds are gone with the game (B3, T730).
 */
export const SETTINGS_ITEMS: readonly SettingsItem[] = [
  { id: 'ship-name', label: 'Nazwa budżetu', tab: 'general', field: 'ship-name-input' },
  { id: 'opening', label: 'Saldo otwarcia konta', tab: 'accounts', words: 'konta saldo potwierdzenie salda korekta', panel: 'Konta budżetu' },
  { id: 'accounts', label: 'Konta budżetu', tab: 'accounts', words: 'konto dodaj archiwum', panel: 'Konta budżetu' },
  { id: 'categories', label: 'Kategorie i koperty', tab: 'categories', words: 'podkategoria koperta archiwizacja', panel: 'Kategorie' },
  { id: 'shields', label: 'Bufor płynności – cel (pensje)', tab: 'layers', words: 'bufor warstwy rezerwy', field: 'layers-shields' },
  { id: 'hull', label: 'Fundusz awaryjny – cel (miesiące)', tab: 'layers', words: 'fundusz awaryjny warstwy rezerwy', field: 'layers-hull' },
  { id: 'assumed-costs', label: 'Przyjęte średnie koszty', tab: 'layers', words: 'fundusz awaryjny koszty', field: 'layers-assumed-costs' },
  { id: 'min-shields', label: 'Minimalny bufor', tab: 'layers', words: 'limity ostrzeżenia', field: 'orders-min-shields' },
  { id: 'cargo-line', label: 'Limit stałych kosztów (% pensji)', tab: 'layers', words: 'stałe koszty udział limity ostrzeżenia', field: 'orders-cargo' },
  { id: 'quiet', label: 'Cisza nocna', tab: 'layers', words: 'noc limity zakupy w nocy powiadomienia', field: 'orders-quiet-from' },
  { id: 'impulse', label: '„Plan czy impuls?” od kwoty', tab: 'layers', words: 'próg dziennika impuls limity ostrzeżenia', field: 'orders-impulse' },
  { id: 'firewall', label: 'Firewall dopłat do XTB', tab: 'layers', words: 'limity ostrzeżenia xtb', field: 'orders-firewall' },
  { id: 'envelope-alert', label: 'Alert koperty (% ponad limit)', tab: 'layers', words: 'koperta przekroczona ostrzeżenie alert próg limity', field: 'game-serious-pct' },
  { id: 'members', label: 'Domownicy i rozliczenia', tab: 'household', words: 'domownik osoba dodaj data rozliczeń saldo na start depozyt', panel: 'Domownicy' },
  { id: 'import-rules', label: 'Reguły importu z banku', tab: 'import', words: 'słowa kluczowe połączone nazwy nazwiska duplikaty mbank', panel: 'Słowa kluczowe' },
  { id: 'bank-files', label: 'Pliki z mBanku w Pobranych', tab: 'import', words: 'pobrane download szukaj nowych plików csv', field: 'settings-bank-files' },
  { id: 'ictj', label: 'Folder ICTTJ i scenariusz prognozy', tab: 'ictj', words: 'ict trade journal cele', panel: 'Folder ICT Trade Journal' },
  { id: 'notifications', label: 'Powiadomienia', tab: 'notify', words: 'wieczorne dopisanie przypomnienie podsumowanie tygodnia salda włącz wyłącz wszystkie', panel: 'Powiadomienia' },
  { id: 'import-remind', label: 'Przypomnienie o imporcie', tab: 'notify', words: 'mbank po ilu dniach zaległy import plik', field: 'notify-import-days' },
  { id: 'sounds', label: 'Dźwięki i głośność', tab: 'notify', panel: 'Dźwięki' },
  { id: 'theme', label: 'Tryb jasny i ciemny', tab: 'view', words: 'wygląd motyw systemowy jasny ciemny kolory', field: 'settings-theme' },
  { id: 'zoom', label: 'Rozmiar interfejsu', tab: 'view', words: 'skala powiększenie zoom', field: 'settings-zoom' },
  { id: 'contrast', label: 'Wyższy kontrast', tab: 'view', words: 'wygląd', field: 'settings-contrast' },
  { id: 'hide', label: 'Ukrywanie kwot', tab: 'view', words: 'prywatność bezczynność blokada ekranu', panel: 'Prywatność kwot' },
  { id: 'shortcut', label: 'Skrót szybkiego wpisu', tab: 'system', words: 'globalny skrót klawisz', panel: 'Szybki wpis' },
  { id: 'tray', label: 'Zasobnik i autostart', tab: 'system', words: 'start z windows zamykanie', panel: 'Zasobnik i start z Windows (ten komputer)' },
  { id: 'folder', label: 'Folder danych', tab: 'folder', words: 'onedrive zmiana folderu', panel: 'Bieżący folder danych' },
  { id: 'merge-mode', label: 'Praca na kilku komputerach: scalaj zmiany / zawsze pytaj', tab: 'folder', words: 'tryb scalania scalaj zawsze pytaj synchronizacja zmiany z drugiego komputera onedrive konflikt', panel: 'Praca na kilku komputerach' },
  { id: 'machine-setup', label: 'Ustaw na tym komputerze', tab: 'folder', words: 'nowy komputer pierwszy start ustawienia komputera', field: 'machine-setup-open' },
  { id: 'backups', label: 'Kopie zapasowe i odzyskanie z kopii', tab: 'folder', words: 'backup kopia zip', panel: 'Kopie zapasowe' },
  { id: 'updates', label: 'Aktualizacje i token GitHub', tab: 'updates', words: 'wersja zaktualizuj aktualizuj automatycznie', panel: 'Aktualizacje z GitHuba' },
  { id: 'whats-new', label: 'Co nowego', tab: 'updates', words: 'nowości zmiany w wersji lista zmian historia wersji', panel: 'Co nowego' }
]
