# Przegląd całości Financial Intel po 1.24.0 – ustalenia i kolejka napraw

Przegląd wieloagentowy całej aplikacji (komputer i telefon), 06.12.2026, `main` @ 3748d62 (wersja 1.24.0). Zlecenie
użytkownika z 05.12.2026: przegląd nadzorowany przez Fable, w pełni autonomiczny, bez pytań; po nim osobna sesja z
Opusem jako orkiestratorem wdraża poprawki i zalecenia. **Ten dokument niczego nie naprawia** – jest wejściem dla
sesji napraw. Wzór metody: RegulatedDay `docs/przeglad-telefonu.md`.

Szczegóły każdego znaleziska (scenariusz krok po kroku, dowód, propozycja poprawki, test, który dziś pada) są w
`docs/przeglad-1.24.0/obszary/<OBSZAR>.md`, werdykty weryfikatorów w `docs/przeglad-1.24.0/weryfikacja/W1…W6.md`, testy
próbne w `docs/przeglad-1.24.0/proby/` (rozszerzenie `.txt`, żeby nie łapał ich vitest ani tsc – przy naprawie skopiuj
do `tests/…` jako `*.test.ts`). **Gdy ten dokument i plik obszaru się różnią, obowiązuje werdykt weryfikatora.**

## Metoda

- **16 recenzentów** (osobne agenty, każdy czyta całe pliki swojego obszaru, pisze testy próbne, niczego nie zmienia):

  | Obszar | Zakres | Model |
  | --- | --- | --- |
  | E1 | silnik: warstwy, dokowanie, schematy | Fable · max |
  | E2 | silnik: domownicy, spłaty, pożyczki, zwroty | Fable · max |
  | E3 | silnik: plan miesiąca, kurs, prognoza, analizy, eksport | Opus · max |
  | I1 | import: parsery, duplikaty, reguły (`src/shared/import`) | Opus · xhigh |
  | I2 | import: przepływ w oknie | Opus · xhigh |
  | D | folder danych na komputerze, scalanie, migracje | Fable · xhigh |
  | M | proces główny, IPC, aktualizacje, bezpieczeństwo | Opus · xhigh |
  | S | telefon: synchronizacja i lustro | Fable · xhigh |
  | H | telefon: gospodarz, logowanie, ICTTJ | Opus · max |
  | U | telefon: interfejs (kod) i regresje na komputerze | Opus · xhigh |
  | X | telefon: UX na uruchomionej aplikacji (zrzuty 390×844, 375×667) | Fable |
  | R1 | okno komputera: operacje, miesiąc, ładownia, szybki wpis, sklepy | Opus · xhigh |
  | R2 | okno komputera: pozostałe ekrany i komponenty | Opus · xhigh |
  | C | CI, budowa, wydanie | Opus · xhigh |
  | T | jakość testów i wierność atrap | Opus · xhigh |
  | Z | zgodność z dokumentami, lista kontrolna RegulatedDay → FI | Opus |

- **6 sceptycznych weryfikatorów** (W1–W6; Fable dla telefonu i silnika pieniędzy, Opus dla reszty) dostało każde
  znalezisko critical / high / medium z zadaniem obalenia: własna lektura kodu, ponowne uruchomienie próby, sprawdzenie
  osiągalności z interfejsu i rejestrów decyzji. Minor i nit nie były weryfikowane (wyjątki: M-3, M-7, S-7).
- Sesja główna (Fable) ułożyła obszary, pilnowała czystości drzewa i zebrała wyniki. Żaden plik `src/`, `tests/`,
  `scripts/`, `.github/` nie został zmieniony.

## Liczby

Zgłoszono 138 znalezisk. Po weryfikacji (wagi weryfikatorów):

| Waga | Liczba | Znaleziska |
| --- | --- | --- |
| critical | 1 | U-1 |
| high | 3 | E3-1, E2-1, U-2 |
| medium | 23 | I2-1, R2-1, R2-2, R1-1, R1-2, D-1, E2-2, E3-2, I1-1, I1-2, I1-3, I2-3, I2-4, I2-5, H-1, H-5, T-1 (= S-3), C-1, U-4, X-1, X-2, Z-1, Z-2 (Z-1 i Z-2 to sprawy do decyzji / wykonania, nie błędy kodu) |
| minor i nit | 111 | lista w sekcji „Minor i nit” |

Z 37 zweryfikowanych znalezisk **żadne nie zostało obalone w całości**; 8 dostało niższą wagę (R2-1 high → medium,
I2-1 high → medium, R2-4, R1-3, D-2, M-1, T-2, U-3 medium → minor), połowa T-2 została obalona, T-1 i S-3 okazały się
jednym błędem.

Co wyszło dobrze (to też wynik): niezmiennik „suma warstw = salda kont” na 4000 losowych folderach bez błędu (E1);
arytmetyka groszy w podziałach i spłatach (E2, 4000 zestawów); granica ICTTJ w silniku, czytniku komputera i kopii na
telefonie – zero zapisów do plików ICTTJ (E1, M, H, R2); zip-slip odrzucany; łańcuch aktualizacji (HTTPS, SHA-256);
ustawienia bezpieczeństwa okien i CSP; bramki werdyktu CI; brak sekretów i danych użytkownika w repozytorium; testy
zielone w 3 strefach czasu i na 4 datach brzegowych; brak regresji na komputerze po zmianach dla telefonu (U).

## Priorytet 0 – naprawić najpierw (critical i high)

| ID | Waga | Gdzie | Co się dzieje | Kierunek poprawki | Wykonawca · thinking | Decyzja D? |
| --- | --- | --- | --- | --- | --- | --- |
| **U-1** | critical | `src/renderer/features/quick/QuickApp.tsx` (nasłuch Enter na `window`), arkusz szybkiego wpisu w `src/mobile/app/` | **Telefon.** Arkusz szybkiego wpisu jest stale zamontowany; po zamknięciu „×” szkic zostaje (T582), a nasłuch Enter nie sprawdza, czy arkusz jest otwarty. Enter w dowolnym polu (np. „Szukaj” w Operacjach) zapisuje ukryty szkic jako wydatek – próba: „Żabka 45 zł” → transakcja −4500 gr, bez „Cofnij”, także po 31 min. Komputer nie jest dotknięty (osobne okno). | Nasłuch aktywny tylko przy otwartym arkuszu (albo podpięty do formularza zamiast `window`); test E2E telefonu: szkic → „×” → Enter w wyszukiwarce → brak nowej operacji. | `wykonawca-opus` · xhigh | nie |
| **E3-1** | high | `src/shared/calc/course.ts:310-314` (`courseInputOf`) | **Komputer i telefon, od 1.15.7.** Kurs, manewry i prognoza (rok 1) zerują każdą boję wpływu (premia, zwrot podatku): +5 000 zł w marcu liczy się jako 0. Radar i prognoza od roku 2 liczą go poprawnie. Regresja z `cb8ee7b` (N3), skutek uboczny `Math.min(rest, -amount)`, nie decyzja (T276, T485 każą wpływy liczyć). | Poprawka jednej linii dla kwot dodatnich + testy kursu z dodatnią boją. Uwaga: po poprawce wpływ i wydatek z jednego miesiąca się znoszą – opis w `obszary/E3.md`, zalecenie 1. | `wykonawca-opus` · **max** (silnik – D103) | nie (E3-2 – tak) |
| **E2-1** | high | `src/shared/calc/fleet.ts:532-548`, `556-564`; `src/renderer/features/household/actions.ts:311-322` | Przesunięcie „Rozliczenia od” na **wcześniejszą datę pośrednią** gubi operacje „spoza sald na start” (B14 / T159) sprzed nowej daty: dług domownika 100,00 zł → 0, zaliczka 200,00 zł przechodzi do osłon. Bez toastu, bez „Cofnij”; powrót do starej daty nic nie przywraca. „Od startu budżetu” jest bezpieczne. | `rebaseOpenings` ma zachować operacje `late` przy cofaniu daty; akcja `setHouseholdSince` z „Cofnij” i toastem. Test z próby `proby/E2/_proba-E2-rebase-late`. | `wykonawca-opus` · **max** | nie |
| **U-2** | high | reguła dotyku 44×44 (T585) w `src/mobile/phone.css`, przycisk „»” w planie rocznym (`YearPlan`) | **Telefon, Plan kampanii.** Niewidoczny przycisk „» kopiuj na resztę roku” urósł do 44×44 i zakrywa 61 % pola miesiąca: dotknięcie środka pola marca zmieniło lipiec z 900000 na 300000 gr. Ratuje tylko „Cofnij” przez 6 s. Bez późniejszych własnych planów pole tylko nie przyjmuje fokusu. | Na telefonie „»” jako widoczny, osobny przycisk poza polem (albo w menu wiersza); E2E w miesiącu innym niż grudzień. | `wykonawca-sonnet` · high, przegląd xhigh (zmiana zbiorcza pieniędzy) | kształt przycisku – tak (rekomendacja: widoczny przycisk obok pola) |

## Priorytet 1 – medium

Kolejność w grupach według ryzyka dla danych. „D?” = poprawka zmienia zachowanie widoczne i wymaga decyzji użytkownika
(lista pytań niżej).

### Pieniądze i silnik

| ID | Gdzie | Co się dzieje | Kierunek poprawki | D? |
| --- | --- | --- | --- | --- |
| E2-2 | `src/shared/calc/loans.ts:119-120`, `cargoStatus.ts:121-134`, `plan.ts:62-76` | Rata pożyczki wziętej zapłacona jako linia podzielonego wydatku nie spłaca pożyczki (dług zawyżony, fałszywa „Zaległa rata”); odwrotnie – operacja z kontenerem pożyczki liczy się cała, choć linia ma inny kontener. Warstwy są poprawne. | `forEachLoanOperation` po liniach; razem zmienić `containerCostsByMonth`, inaczej kurs policzy ratę dwa razy (z lektury, nie mierzone). max. | nie |
| E3-2 | reguła T497 w `course.ts` / `forecast.ts` | Przy ≥ 12 miesiącach historii roczna boja znika z prognozy (lata 2–10) jako „już w średniej” – także wpływ i także nowa, nigdy niezapłacona boja wydatku (kierunek optymistyczny). | Sprawdzać, czy boja naprawdę jest w średniej; osobno wpływy. max. | **tak** |
| R1-1 | `src/renderer/features/operations/bulkModel.ts:133-143`, `kinds.ts:14` | Zbiorcze „Zmień rodzaj” na Przelew / Podatek / Pożyczkę / XTB odwraca znak wpływów z banku (+X → −X) bez pytania; T549 naprawił to tylko dla reguły tytułu, a test `operations-state.test.ts:216-225` utrwala błąd. | Przenieść zasadę T549 („wpływ nigdy nie staje się wydatkiem”) na zmianę zbiorczą. | **tak** |
| R1-2 | `src/renderer/features/operations/OperationEditor.tsx:117-120`, `255-279` | Edytor zmienia rodzaj zadokowanej operacji bez pytania – rekord dokowania zostaje osierocony, pieniądze wypłaty nie trafiają do celu. Zmiana zbiorcza to odmawia (T265). | Ta sama osłona co T265 w edytorze (odmowa albo pytanie z oddokowaniem). xhigh / max (granica ICTTJ). | **tak** |

### Dane między urządzeniami

| ID | Gdzie | Co się dzieje | Kierunek poprawki | D? |
| --- | --- | --- | --- | --- |
| D-1 | `src/main/datastore/store.ts:1509-1515` (`preserveExternalChange`, `catch { return }`) | Gdy odczyt wersji z drugiego urządzenia chwilowo pada (plik OneDrive z nowymi metadanymi, treść niepobrana), zapis nadpisuje ją bez kopii `-zewnetrzna-`. Wersji nie ma potem w `.history/`, kopiach dziennych ani na telefonie – tylko w historii wersji OneDrive online. Luka we wdrożeniu T140 / B42. | Odczyt z `withRetry`; przy trwałym błędzie odmówić zapisu (albo oznaczyć `readError`) zamiast nadpisywać. xhigh. | nie |
| R2-1 | `src/renderer/features/wizard/state.ts:151`, `src/renderer/store/data.ts:1468` (`startOnDisk`) | Kreator otwarty na komputerze A (okno schowane do zasobnika, laptop uśpiony), start budżetu zrobiony na B: po „Uruchom budżet” na A start, salda otwarcia i podział z B są nadpisane. Sprzeczne z T51. | `finishWizard` / `startOnDisk` sprawdzają `budget.start` na dysku; kreator zamyka się, gdy start przyszedł. xhigh. | nie |
| R2-2 | `src/renderer/features/sync/RemoteChangesDialog.tsx:106-107,140,152-162,234` | Tryb „pytaj”: edycja zrobiona po kliknięciu „Później” jest domyślnie odrzucana (flaga `hadLocalEdits` z chwili kolejkowania), zostaje tylko w historii. | Liczyć `dirty` w chwili otwarcia okna. xhigh. | nie |
| I2-1 | `src/renderer/features/import/state.ts:1478-1571`, `src/renderer/store/data.ts:1059-1076` | Przełączenie folderu w trakcie „Importuj” (nic tego nie blokuje): operacje i reguły starego folderu trafiają do nowego albo nic się nie zapisuje przy toaście „Zaimportowano”; sesja pliku starego folderu zostaje otwarta w nowym (powrót B101, łamie T235). Okno czasowe wąskie. | `switchFolder` czeka na import (albo przyciski folderu wyłączone w trakcie); `runImport` sprawdza folder po każdym `await` i wyniki zapisów. xhigh. | nie |
| T-1 = S-3 | `src/mobile/sync/graph.ts` (ponawianie PUT), `engine.ts` | **Telefon.** Odpowiedź 5xx na PUT, który doszedł → klient ponawia → 412 → fałszywa kopia `-telefon-`; rekord cofa się do pierwszej zmiany, druga zostaje w kopii (nic nie ginie, ale komputer opisuje ją mylnie). Luka po T572; błąd jest też w RegulatedDay. | Nie ponawiać PUT w kliencie (z `retries: 0` problemu nie ma) albo po 412 porównać treść zdalną z wysłaną; atrapie dodać `failAfter` („zapisane, ale błąd”). xhigh. | nie |
| H-5 | `src/mobile/host/host.ts` (`chooseFolder`) wobec `src/main/index.ts:912-914` (`insideIctj`) | **Telefon, granica ICTTJ.** Telefon przyjmuje folder FI leżący wewnątrz folderu ICTTJ i wysyła do niego zmiany; komputer taki układ odrzuca. Żaden plik ICTTJ nie jest ruszany, układ powstaje tylko ręcznie. | Odpowiednik `insideIctj` w wyborze folderu na telefonie. Krok „max” (granica ICTTJ). Razem z M-3 (a) i M-4. | nie |
| Z-1 | `src/mobile/sync/engine.ts:362-369`, test `tests/mobile/sync.test.ts:290-301` | Rekord usunięty na komputerze, a zmieniony na telefonie, wraca po cichu (np. usunięty duplikat znów się liczy). Zachowanie zamierzone i przetestowane w FI; RegulatedDay zmienił je na kopię konfliktu (D885). | Tylko po decyzji. | **tak** |

### Import

| ID | Gdzie | Co się dzieje | Kierunek poprawki | D? |
| --- | --- | --- | --- | --- |
| I1-1 | `src/shared/import/conditions.ts:61-68`, `96-98` | Przycisk „wzorzec /…/” przy warunku „kontrahent” buduje wzorzec ze `\s+`, a dopasowanie idzie po kluczach bez spacji – reguła dla nazwy z ≥ 2 słów nigdy nie działa. Test T511 sprawdza tylko tekst wzorca. Przy okazji: T508 jest w kodzie, a nie ma go w rejestrze T. | Wzorzec i klucz w tej samej postaci; test na dopasowanie. | nie |
| I1-2 | `src/shared/import/reconcile.ts:544-567` | Dwa konta z importem CSV innego banku (bez numeru rachunku w pliku): ten sam wiersz na obu → import konta B przenosi operację konta A i dla B nic nie tworzy. Niezamierzony skutek T461. | Nie przenosić między kontami bez pewnego rozpoznania rachunku. | **tak** |
| I1-3 | `src/shared/import/mbank.ts:296-298`, `reconcile.ts:172` | Zmieniony opis wiersza mBanku (ten sam format) = nowa operacja; lista za 12 miesięcy podwaja cały okres, panel duplikatów nic nie znajduje. | Najpierw test-wzorzec kluczy wierszy (zamraża format klucza); siatka „pytaj przy masowym podwojeniu” – po decyzji. | siatka – **tak** |
| I2-3 | `src/renderer/features/import/returned.ts:94-118` | Nieczytelna historia usunięć (plik pominięty po cichu) → usunięte operacje banku wracają przy imporcie jako „nowe”, meldunek „Wróciły po usunięciu” ich nie zgłasza. | Błąd odczytu historii = ostrzeżenie i wstrzymanie, nie „brak usunięć”. | nie |
| I2-4 | `src/shared/import/reconcile.ts:350-370` (`proposalSig`) | Jedna grupa podglądu łączy wiersze o różnym „cel wpłaty” domownika – import zapisuje co innego, niż pokazano (reguła „spłata” dla części wierszy pominięta). | `inflowKind` w sygnaturze grupy. | nie |
| I2-5 | `src/renderer/features/import/RulesAudit.tsx:197-213` | „Zastosuj do historii” zmienia finansującego (zdejmuje należności domownika), a lista pokazuje tylko „Paliwo → Paliwo”. | Pokazać zmianę finansującego w wierszu i w podsumowaniu. | nie |

### Telefon – start i ekrany

| ID | Gdzie | Co się dzieje | Kierunek poprawki | D? |
| --- | --- | --- | --- | --- |
| H-1 | `src/mobile/main.tsx:24,30`, `src/mobile/phone.ts:244` | Ponowny start po przerwanej pierwszej kopii: pusty ekran przez całą resztę kopii (bez paska postępu, „Ponów”, „Wyloguj”). Z lektury kodu; na iPhonie nie sprawdzone. | `mount()` przed `startPhone`, `void runFirstSync` (jak w RD). | nie |
| U-4 | `src/mobile/app/Connect.tsx`, `SignOut` | „Inny folder” nie ma powrotu (offline – tylko restart); drugie dotknięcie „Wyloguj” trafia w „Inny folder”. Dane nie giną. | Przycisk „Wróć”; osłona drugiego dotknięcia do nowego układu ekranu. | nie |
| X-1 | `src/mobile/app/PhoneOperations.tsx:173,186` | „Zaznacz” w Operacjach: pasek zmian (`max-h-[45%]`) zostawia 70 px listy na 375×667, a na iPhonie 13 przy tekście 130 % – 41 px (mniej niż wiersz). | Fakt – oczywisty błąd; kształt paska (zwijany, jedna linia) – po decyzji. | kształt – **tak** |
| X-2 | `src/renderer/features/quick/QuickApp.tsx:550,1085,1100` | Cisza nocna w szybkim wpisie na 375×667: komunikat ucięty wielokropkiem, pole „Dziennik kapitański” i potwierdzenie pod ekranem, formularz się do nich nie przewija. | Komunikat w wielu liniach, przewinięcie do pola. | nie |

### Testy, CI, proces

| ID | Gdzie | Co się dzieje | Kierunek poprawki |
| --- | --- | --- | --- |
| C-1 | `playwright.config.ts:8-17`, `playwright.mobile.config.ts:11-26`, `playwright.update.config.ts:9-17` | Brak `forbidOnly`: zostawione `test.only` i pusty shard przechodzą CI na zielono (próba: exit 0 przy 3 padających testach). | `forbidOnly: !!process.env.CI`; pusty shard = błąd. |
| Z-2 | `.claude/rules/telefon.md:37-40` | Reguła wymaga skryptu kontrolnego na prawdziwym OneDrive przed wydaniem nowych ekranów; 1.23.0 i 1.24.0 wyszły bez niego. Na tym wyniku opiera się dokowanie na telefonie (`search`, `parentReference.path`, `$select` z `cTag`). | Napisać skrypt (wzór RD) i wykonać z użytkownikiem na jego koncie – **wymaga udziału użytkownika**. |

## Pytania do użytkownika (zachowanie widoczne) – z rekomendacją

Przegląd był autonomiczny, więc nikt nie pytał. Sesja napraw, jeśli też pracuje autonomicznie (D108), przyjmuje
rekomendacje i zapisuje je jako D „do potwierdzenia”; inaczej – pyta przed naprawą danego punktu.

| # | Sprawa | Rekomendacja |
| --- | --- | --- |
| Q1 | Z-1: rekord usunięty na komputerze i zmieniony na telefonie | Jak RD D885: nie przywracać po cichu, zrobić kopię konfliktu widoczną w Synchronizacji. |
| Q2 | R1-1: zbiorcza zmiana rodzaju dla wpływów z banku | Zachować znak z banku (zasada T549); gdy rodzaj tego nie dopuszcza – pominąć wiersz i powiedzieć ile pominięto. |
| Q3 | R1-2: zmiana rodzaju zadokowanej operacji w edytorze | Odmowa z komunikatem „najpierw oddokuj” (jak T265). |
| Q4 | E3-2: roczna boja a średnia kosztów (T497) | Pomijać boję tylko wtedy, gdy w ostatnich 12 miesiącach jest jej zapłata; wpływów nie pomijać nigdy. |
| Q5 | I1-2: ten sam wiersz CSV na dwóch kontach | Nie przenosić; utworzyć drugą operację i zgłosić w panelu duplikatów jako „do sprawdzenia”. |
| Q6 | I1-3: masowe podwojenie po zmianie formatu opisu | Gdy > 50 % wierszy pliku ma parę „ta sama data, kwota, konto” wśród istniejących – zatrzymać import z pytaniem. |
| Q7 | U-2: „» kopiuj na resztę roku” na telefonie | Widoczny przycisk obok pola, nie nakładka. |
| Q8 | X-1: pasek zmian zbiorczych na telefonie | Jedna linia z licznikiem i „Zmień…”, szczegóły w arkuszu. |
| Q9 | U-3 / X-3: napisy klawiatury na telefonie; „Zapisz i następny” | Ukryć skróty na telefonie (bez decyzji); dodać przycisk „Zapisz i następny” w stopce arkusza. |
| Q10 | T-4: komunikat „kopia zniknęła” z reguły `telefon-sync.md:31` – nie ma go w kodzie | Dodać komunikat z przyciskiem „Pobierz ponownie”. |
| Q11 | E1-6: „Przyjęte koszty” = 0 zł | Traktować 0 jak brak (jak kreator). |
| Q12 | X-4…X-9: liczba meldunków (10 / 9 / 9), stałe nagłówki, kontrast `text-dim` 2,7 : 1, tabele Wywiadu od najnowszego miesiąca, opisy wykresów 9 px | Jedna liczba meldunków z jednego źródła; kontrast ≥ 4,5 : 1 dla tekstu z instrukcją; tabele przewinięte do najnowszego; nagłówki zwijane przy przewijaniu. |
| Q13 | Decyzje T z 05–06.12 przyjęte bez pytania (lista w `obszary/Z.md`, „Zadanie 2”) – zwłaszcza **T603** (dokowanie z ostatniej migawki, gdy folder ICTTJ zniknął), T580 (dotknięcie obok arkusza nie zamyka), T582 („×” zachowuje szkic), T606, T607, T589 / T617 | Pokazać użytkownikowi jako jedną listę do potwierdzenia; T582 przemyśleć razem z U-1 (zachowany szkic jest źródłem błędu). **17.12.2026: potwierdzone – D122.** |
| Q14 | D109 IP15: założenie „folder ICTTJ leży na OneDrive” – nadal niepotwierdzone | Potwierdzić na iPhonie razem z Z-2. **17.12.2026: położenie potwierdzone (D122); sprawdzenie na iPhonie z Z-2.** |

## Minor i nit (bez weryfikacji, chyba że zaznaczono)

Pełne opisy w plikach obszarów. Pogrubione – warte zrobienia razem z sąsiednim medium.

- **Silnik (E1, E2, E3):** **E1-1** warstwy zależą od kolejności listy kontenerów (po restarcie liczby wracają; 23 z 300
  losowych ziaren) – posortować; E1-2 opłata sprzed startu na linii paragonu pomniejsza pierwszą pensję; **E1-3** linia
  zanurzenia: koszty równe limitowi liczone jako „ponad” (porównanie zmiennoprzecinkowe; 7, 14, 28, 55, 56 %); E1-4,
  E1-5, E1-6 (Q11); E2-3; E2-4; **E2-5** „Połącz płatności” bez „Cofnij”; E2-6; E2-7; E2-8; **E3-3**, **E3-4** plan
  roczny i anomalia liczą operacje z datą po dziś (inaczej niż T421); E3-5; E3-6 (PIT-38 bez dnia roboczego).
- **Import (I1, I2):** **I1-4** flaga `g`/`y` – dopasowanie co drugi wiersz, błędny wzorzec łapie prawie wszystko;
  **I1-5** niezamknięty cudzysłów zjada resztę pliku bez śladu; I1-6; I1-7; I2-2; I2-6; **I2-7** słowa kluczowe bez
  „Cofnij”; **I2-8** „Cofnij” scalenia nadpisuje późniejsze edycje (T418); I2-9; I2-10; I2-11.
- **Folder danych (D):** D-2 (zweryfikowane, minor) usunięcie / przywrócenie wersji nie patrzy na dysk; D-3; D-4; **D-5**
  folder z samym `.history/` uznany za pusty; **D-6** zmiana daty zostawia duplikat, gdy usunięcie starego pliku padnie;
  D-7; plus 15 zaleceń.
- **Proces główny (M):** **M-1** (zweryfikowane, minor – obrona w głąb) kanały historii bez walidacji `kind` – dodać
  zod / listę dozwolonych; M-2 `psLiteral` i apostrofy typograficzne; **M-3 (a)** folder z `fi.json` i `journal.json`
  otwiera się jako budżet (razem z H-5); M-4; M-5 `ELECTRON_RENDERER_URL` w spakowanej aplikacji; M-6; **M-7** `trash()`
  usuwa na stałe, a okno mówi „przeniesiony do Kosza”; M-8; M-9.
- **Okno komputera (R1, R2):** R1-3 (zweryfikowane, minor); **R1-4**, **R1-6**, **R2-12** „Cofnij” bez sprawdzenia
  późniejszych zmian (wspólna przyczyna z I2-8 – jedna poprawka wzorca T418); R1-5; **R1-7** najwyżej 3 toasty – toast z
  „Cofnij” może zniknąć; R1-8…R1-10; R2-3; **R2-4** (zweryfikowane, minor) `ErrorBoundary` nie obejmuje globalnych okien;
  R2-5…R2-11; R2-13.
- **Telefon – synchronizacja (S):** S-1 token bez limitu czasu (do 10 min); S-2 (znane); **S-4** przerwy po porażkach
  nie działają, `Retry-After` > 120 s obcinane; S-5 tło bez `beginBackgroundTask`; S-6 (RD P-8); **S-7** (zweryfikowane)
  kopia sprzed 1.22.0 bez `base` – ochrona T572 nie działa dla starych plików; S-8.
- **Telefon – gospodarz (H):** H-2 (RD A-6); H-3 (RD A-5); **H-4** wylogowanie zostawia powiadomienia z kwotami; H-6
  brak dziennika na telefonie (RD P-16).
- **Telefon – interfejs (U, X):** U-3 (zweryfikowane, minor; Q9); U-5; U-6; **U-7** dostępność (nazwy przełączników,
  role arkuszy); U-8; U-9; X-3…X-12 (Q12).
- **CI i wydanie (C):** **C-2** szkic wydania jako opublikowane, `.ipa` do wydania innego commita, źródło AltStore pod
  `latest` (RD naprawił: T4840, T4346, T4345); C-3; C-4 `ios-sim` na ścieżce wydania (wydanie 9–10 min zamiast 6);
  C-5 `check-node` przepuszcza Node 20; **C-6** akcje przypiąć do SHA, `permissions:` na poziomie workflow; C-7; C-8; C-9.
- **Testy (T):** T-2 (zweryfikowane, minor) `done()` w `idb.ts` gubi nazwę błędu – brak komunikatu „Brak miejsca”;
  **T-3** E2E telefonu nie padają na błędach strony (8 z 11 plików); T-4 (Q10); **T-5** atrapa Graph: tryb OneDrive
  Personal, „zapisane, ale błąd”, stronicowanie; T-6 `capacitorHttp` bez testu; T-7…T-9.
- **Dokumenty (Z):** Z-3; **Z-4** `postep.md` mówi „1.21.2 wydane”, CLAUDE.md „Etapy” kończy na 1.19.1, `plan.md` ma
  iD / iE jako 1.16.0 / 1.17.0; **Z-5** reguły sprzeczne z kodem (zapisy w tle, „Podpis ważny do…”, osłona 900 ms);
  **Z-6** `specyfikacja.md` nieprawdziwa w kilku miejscach (kopie 30 → 14 dziennych + 8 tygodniowych, układ folderu,
  sieć); Z-7; Z-8.

## Lista kontrolna RegulatedDay → FI

Pełna tabela: `obszary/Z.md` („Zadanie 1”) i `obszary/S.md`, `obszary/H.md`. Skrót: większość P-… z przeglądu telefonu
RD jest w FI naprawiona (T570–T619). **Otwarte w FI:** P-8 (S-6), P-13 w połowie (S-5), P-14 dla tokenu (S-1), P-16
(H-6), P-27, P-33, P-46 w części, A-5 (H-3), A-6 (H-2), A-7 (Z-7), X-18, D885 (Z-1), FS-11, FS-13, FS-15, FS-16, FV-8.
T-1 / S-3 i T-2 są do dziś błędami także w RegulatedDay – warto przenieść poprawkę w obie strony.

## Proponowany podział napraw (dla sesji z Opusem jako orkiestratorem)

Zasady repozytorium obowiązują (CLAUDE.md, skill `etap`): każda poprawka z testem, który na starym kodzie pada; kroki
silnika pieniędzy i granicy ICTTJ – max; jedna grupa = jeden PR i jedno wydanie; numery T przydzielać z góry (wolne od
T620 – sprawdzić w `docs/decyzje-techniczne.md`).

| Grupa | Zawartość | Wykonawca | Uwagi |
| --- | --- | --- | --- |
| G1 – pilne (wydanie poprawkowe 1.24.1) | U-1, U-2, E3-1, E2-1 | `wykonawca-opus` (U-1 xhigh; E3-1, E2-1 max), U-2 `wykonawca-sonnet` | bez decyzji D poza kształtem „»” (Q7 – przyjąć rekomendację) |
| G2 – dane między urządzeniami | D-1, R2-1, R2-2, I2-1, T-1 / S-3, H-5 + M-3 (a) + M-4, S-7, D-2, D-6, wzorzec „Cofnij” T418 (R1-4, R1-6, R2-12, I2-8) | `wykonawca-opus` · xhigh (H-5 max) | atrapie Graph dodać `failAfter` (T-5) w tym samym kroku co T-1 |
| G3 – pieniądze | E2-2, E3-2 (Q4), R1-1 (Q2), R1-2 (Q3), E1-1, E1-3, E3-3, E3-4, E2-5 | `wykonawca-opus` · max | po odpowiedziach albo przyjęciu rekomendacji |
| G4 – import | I1-1, I1-2 (Q5), I1-3 (Q6), I2-3, I2-4, I2-5, I1-4, I1-5, I2-7 | `wykonawca-opus` · xhigh | test-wzorzec kluczy wierszy mBanku jako pierwszy |
| G5 – telefon: ekrany i start | H-1, U-4, X-1 (Q8), X-2, U-3 / X-3 (Q9), H-4, S-1, S-4, U-7, X-4…X-9 (Q12), T-3 | `wykonawca-sonnet` · high; H-1, S-1, S-4 `wykonawca-opus` · xhigh | zrzuty przed / po; WebKit tylko w CI |
| G6 – CI, bezpieczeństwo, porządek | C-1, C-2, C-6, C-5, M-1, M-7, R2-4, dokumenty Z-4…Z-7 | `wykonawca-sonnet` (C-2, M-1 – opus), dokumenty `wykonawca-haiku` | bez wersji albo razem z G5 |
| Z użytkownikiem | Z-2 i Q14 (skrypt na prawdziwym OneDrive, folder ICTTJ na iPhonie), Q13 (potwierdzenie decyzji T z 05–06.12) | – | nie da się zrobić autonomicznie |

## Założenia i ograniczenia – czytać przed naprawą

1. **Nic nie było sprawdzane na prawdziwym iPhonie, w WebKit ani na prawdziwym OneDrive.** Próby telefonu biegły w
   Chromium z profilem iPhone'a. U-1 zakłada, że klawisz return klawiatury iOS daje `key = "Enter"` w WKWebView (wiedza
   ogólna, nie pomiar) – gdyby nie, U-1 ma wagę high. H-1 (pusty ekran) wynika z lektury kodu.
2. **Nic nie było sprawdzane na Windows.** Okna czasowe D-1 i D-2 opierają się na rozumowaniu o kliencie OneDrive i na
   atrapach błędów `fs` na Linuksie. M-2 (PowerShell) bez testu.
3. **Repozytorium ICTTJ nie było dostępne.** Nie sprawdzono limitu długości notatki w ICTTJ (R2-4) ani tego, czy ICTTJ
   przyjmuje folder z `fi.json` (M-3 – wtedy byłoby high).
4. **Pełny zestaw testów, typecheck i E2E komputera nie były uruchamiane** (recenzenci pracowali równolegle w jednym
   drzewie) – tylko pojedyncze pliki vitest i E2E telefonu. Stan wyjściowy: CI zielone na `main` @ 3748d62.
5. **Pokrycie niepełne** – nieprzeczytane w całości m.in.: `BridgePage`, `operationsMenuModel`, większość `CargoPage`,
   reszta `MonthPage`, `QuickApp` od linii 920, 15 plików `src/renderer/store/` (R1); większość `radar/`, `intel/`,
   `command/`, `StarMapPage`, część `settings/`, `sensors/`, `screens/`, `layout/`, `detach/` (R2); `audit.ts`,
   `reconcile.ts:1340-1600`, `learn.ts`, `InboxPage`, `TransferPairs`, E2E importu (I1, I2); `fleet.ts:1-439` i
   `575-835` w E2 (E1 czytał `fleet.ts` w całości), `effect.ts`, `undock.ts`; `docs/format-folderu.md` (D); próbka
   testów jednostkowych oceniona głównie po strukturze (T). Każdy plik obszaru ma sekcję „Pokrycie”. **Brak znalezisk
   w tych plikach nie znaczy, że są czyste** – przy okazji napraw w sąsiedztwie warto je doczytać.
6. Minor i nit nie przeszły weryfikacji sceptycznej – przed naprawą każdy potwierdzić testem.
7. Wagi po weryfikacji są oceną agentów, nie użytkownika. R2-1 i I2-1 leżą na granicy high.
8. Zrzuty ekranu obszaru X (23 MB) nie są w repozytorium; ścieżki `/tmp/przeglad/x/…` w `obszary/X.md` i
   `weryfikacja/W1.md` są martwe. Skrypty do ich odtworzenia: `docs/przeglad-1.24.0/skrypty-ux/` (po
   `npm run build:mobile:e2e`).
9. W plikach obszarów ID W3 dla I2-2…I2-5 odpowiadają numeracji z `obszary/I2.md` (I2-2 to minor „Cofnij” z toastu).
