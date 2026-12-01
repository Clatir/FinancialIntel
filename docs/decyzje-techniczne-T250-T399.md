# Financial Intel – decyzje techniczne T250–T399

Wydzielone z `docs/decyzje-techniczne.md` (T562, 30.11.2026); T1–T249 – `docs/decyzje-techniczne-T1-T249.md`, T400–T561 –
`docs/decyzje-techniczne-T400-T561.md`. Spis zakresów i nowe T – `docs/decyzje-techniczne.md`. Szukaj Grepem po numerze
w `docs/decyzje-techniczne*.md`.

### 1.6.2 – gra, ICTTJ, domownicy, cele, kreator (grupa N, 19.10.2026) – ciąg dalszy

- **T250** config.json tego komputera (B114): odczyt ponawiany; błąd inny niż brak pliku – ustawienia domyślne tylko w
  pamięci, zapisy wstrzymane (plik nigdy nie nadpisany domyślnymi), ponowna próba co 15 s, po udanej – folder, zasobnik,
  skrót, ICTTJ i sprawdzanie aktualizacji jak przy starcie; zmiany z tej chwili (pobrana aktualizacja, zasobnik, folder)
  dochodzą do odczytanego pliku pole po polu – nigdy wartości domyślne obok nich; uszkodzony JSON odsunięty jako
  `config.uszkodzony-<czas>.json`.
- **T251** System i okna (B116, B119, B122, B124, N98, N99, N100, W37): obecność po przełączeniu folderu nie pisze do
  starego; start ukryty pamięta maksymalizację; nieudane pobranie nowszej wersji zostawia gotową wcześniej pobraną (z
  komunikatem w Aktualizacjach); awaria okna szybkiego wpisu albo panelu odłączonego – okno tworzone od nowa przy
  następnym otwarciu. Kiedy zainstaluje się aktualizacja – według zamykania do zasobnika („po „Zakończ” w menu ikony”);
  pobrana aktualizacja czekająca przy oknie w zasobniku – powiadomienie raz. Dymek zasobnika z energią także po
  włączeniu zasobnika w trakcie pracy. Kreator nie zmienia skrótu ani zamykania do zasobnika; start z Windows proponuje
  (włączony, jeśli nie wybrano wcześniej), a drugi komputer z działającym budżetem pyta raz baner (`autostartAsked`).
  Przeładowane okno dostaje folder z pamięci procesu głównego, bez czytania dysku od nowa.
- **T252** Dwa komputery i Synchronizacja (N91, N92, N94, N95, N97): zachowana kopia konfliktu zapisana z czasem i
  komputerem rozstrzygnięcia; nazwy pól po polsku i nazwy zamiast identyfikatorów (kategorie, cele, kontenery, pożyczki,
  domownicy) w Historii, oknie zmian i na karcie konfliktu (ta sama lista zmian); plik z problemem: nieczytelny teraz –
  „Wczytaj ponownie”, nowszy format – „zaktualizuj aplikację”, uszkodzony – „Do Kosza” z potwierdzeniem; „Zaakceptuj
  nowsze” w obu miejscach, „z drugiego komputera” zamiast nazwy komputera, gdy jej brak.
- **T253** Przegląd grupy Q (`/code-review` high, 9 kandydatów – 8 poprawionych z testem, 1 bez zmian): zmiany ustawień
  komputera z chwili nieczytelnego config.json (także pobrana aktualizacja i sprawdzanie aktualizacji), powiadomienie o
  kopiach dopiero po 3 dniach także bez widocznych kopii, ostrzeżenie zdejmowane przez kopię ręczną i przy innym
  folderze, obecność przy ponownym otwarciu tego samego folderu, gra nie liczy się od nowa przy każdej zmianie folderu,
  Ctrl+S bez „Zapisano.” przy nieudanym zapisie, nowa awaria obserwatora po spokojnym okresie od razu w logu, zmiana
  folderu z niezapisywalnymi zmianami pyta („Zmień mimo to”). Bez zmian: komputer sprzed 1.6.5 bez zapisanej odpowiedzi o
  starcie z Windows dostaje pytanie raz (nie wiadomo, na którym komputerze kreator pytał – raz to mniej niż nigdy na
  drugim komputerze, N100).
- **T254** Teksty i formaty (N31, N33, N53, N57, N72): metafora zawsze z prawdziwą nazwą (D34) – alarmy („Pensja z kadłuba
  (funduszu awaryjnego)”, „Masa ładunku (stałe koszty X/mies.)”, „Rozbieżność salda: korekta”), Mostek („stałe koszty X/mies.
  · linia N%”), kreator, plan miesiąca, naruszenia i osiągnięcia gry, Wywiad; daty w oknie przez `plDate` (także podtytuł
  PDF i podpowiedź salda w Operacjach), nazwa eksportu ZIP z datą warszawską; FVG kopert w raportach i PDF ze znakiem
  „+” (jak Plan miesiąca i Wywiad), kwoty dni raportu wachty w zł, jedna nazwa „Ładownia (kontenery i opłaty okresowe)”
  w raporcie wachty, debriefingu i przeglądzie rocznym (warstwa „Order Block · ładownia” w Wywiadzie zostaje); stopień w
  dopełniaczu po „Do stopnia” (`RANK_GENITIVE`), misja „Rozliczenie z domownikami” (klucz `house` bez zmian); odmiana
  liczebników (`countLabel` / `plural`) w importie, kreatorze, ładowni, Radarze, Mostku, Dowództwie, powiadomieniu o
  dostawach i Ustawieniach; „Za planem o”, „Komu pożyczasz”, „bez tego, co wydano przed startem”; maska kwot szybkiego
  wpisu „••• zł”; Ustawienia → Zasobnik i start bez zapowiedzi funkcji działających od 1.0.0.
- **T255** Martwy kod (N34): usunięte nieużywane formatery z ICTTJ (`fmtNum`, `fmtPercent`, `fmtAmount`, `fmtPct`,
  `fmtPctShort`, `fmtPln` – format bez groszy sprzeczny z `formatPln` –, `toneClass`, `tone`), ekran-zaślepka
  `PlaceholderPage` z polami `stage` / `ready` i rodzajem okna 'placeholder', IPC `copyText`, `AppInfo.isPortable`,
  `DataStore.importRecords`; plan i Operacje biorą `activeIn` / `monthLabel` / `plDate` ze wspólnych modułów.
  `GameChange.events` zostaje świadomie (testy czytają z niego decyzje przebiegu; okno bierze świętowania z dziennika
  wachty – T80); menu „Układ” zna nazwy stron kreatora i meldunków, na kreatorze go nie ma (N61).
- **T256** Zamknięcie pożyczki z „Cofnij” (N35): raty wziętej pożyczki, które są w ładowni, schodzą z niej jak zrzucony
  kontener (B56 – masa liczy się do końca miesiąca) z czasem `closedAt` pożyczki; „otwórz” oddaje do ładowni tylko raty
  zdjęte tym zamknięciem (ten sam czas albo zamknięcie sprzed 1.6.6 – bez czasu), nigdy rat zarchiwizowanych osobno;
  „Cofnij” (zamknięcia i otwarcia) oddaje pożyczkę i tylko zmienione kontenery w stanie sprzed.
- **T257** Krzywa majątku na Mostku (N58, wybór z „Przed grupą R”): panel „Krzywa majątku” – ostatnie 26 tygodni, BOS /
  CHoCH ze struktury całej historii, „Wywiad →”; krzywa liczona raz na stan danych dla Mostka i Wywiadu (`wealthOf`), na
  Mostku tylko przy widocznym panelu (zwinięty albo ukryty nic nie liczy); radar i reszta wywiadu – przez odprawę i własne
  ekrany; wiersz Mostka w specyfikacji poprawiony.
- **T258** Kolory poza kwotami (N60): Daily Bias „Bearish” w kolorze akcentu (jak zaległości – T74), „Bullish” jasnym
  tekstem; ETA po terminie celu w akcencie już od 1.6.2; plakietka „zaszyfrowany” przy tokenie zostaje jak w ICTTJ.
- **T259** Rozmiar interfejsu i wyższy kontrast (F30, ustawienia tego komputera w config.json): `prefs.zoom` 0,9–1,5
  (krok 10 %, wartość spoza siatki dochodzi do niej) – proces główny ustawia `setZoomFactor` we wszystkich oknach (główne,
  szybki wpis, panele odłączone) przy zmianie i po każdym wczytaniu strony, okno szybkiego wpisu rośnie z nim w granicach
  ekranu (treść przewija się na małym laptopie), także przy Ctrl+Plus w nim samym; klawisze Ctrl+Plus (też Ctrl+= i plus
  z klawiatury numerycznej) / Ctrl+Minus / Ctrl+Shift+0 = 100 % (Ctrl+0 to Raporty) obsługuje każde okno w fazie
  przechwytywania (AltGr nigdy) – jedna droga dla klawiatury i testów; `prefs.highContrast` – atrybut `data-contrast`
  strony: przygaszone napisy jaśniejsze (AA na panelu), najmniejsze 12 px, style poza warstwami. Ustawienia → „Wygląd i
  prywatność” (suwak zapisuje po puszczeniu). Zmiany ustawień komputera z okna: odpowiedź (i echo) starszej zmiany nie
  cofa nowszej w drodze (dwa Ctrl+Plus pod rząd – dwa kroki).
- **T260** Ukrywanie kwot bez blokady (F40, D30): `prefs.hideIdleMin` (0 = nigdy – domyślnie; lista 1–60 min, inna
  wartość z pliku pokazana jak jest) – po tylu minutach bez ruchu w systemie (`powerMonitor`) albo po zablokowaniu ekranu
  proces główny ukrywa kwoty we wszystkich oknach, w dymku zasobnika i powiadomieniach; `prefs.hideOnStart` – przy każdym
  starcie (także gdy config.json da się odczytać dopiero później); przy ukrytych kwotach pasek u góry „Kwoty ukryte ·
  Pokaż na 5 min · do końca sesji” (i paleta): pokazanie na chwilę wraca do ukrycia po czasie, „do końca sesji” wyłącza
  ukrywanie po bezczynności do zamknięcia aplikacji; ukrycie ręczne (Ctrl+$) i zablokowany ekran kończą każde pokazanie;
  pokazanie na chwilę przy kwotach już widocznych nic nie zmienia. Zmienne testowe `FI_SYSTEM_IDLE`, `FI_IDLE_CHECK_MS`,
  `FI_CONFIG_RETRY_MS`.
- **T261** Przegląd grupy R (`/code-review` high, 10 kandydatów – wszystkie poprawione z testem): start z ukrytymi
  kwotami także po późnym odczycie config.json, „Pokaż …” z palety tylko przy ukrytych kwotach (pokazanie na chwilę nie
  ukrywa później kwot widocznych), zablokowany ekran chowa też po „do końca sesji”, okno szybkiego wpisu w granicach
  ekranu, „otwórz” pożyczki tylko dla rat zdjętych zamknięciem, „Cofnij” tylko zmienionych kontenerów, krzywa majątku raz
  na stan danych i tylko przy widocznym panelu, próg bezczynności spoza listy pokazany jak jest, jedno wczytanie ustawień
  komputera w oknie (odpowiedź nie cofa zmiany w drodze), przesunięte komentarze i T-decyzje.
- **T262** Przelew między kontami budżetu jako jedna operacja (F10, D87): operacja `transfer` z `bothSides: true` i
  `counterAccountId` = drugie konto budżetu ma kwotę na swoim koncie i przeciwną na drugim (`calc/operations.ts`
  `isTwoSided`, `accountAmounts`, `amountOn`, `dateOn`, `touchesAccount`); `counterBank` = wiersz z banku drugiego konta,
  `counterDate` = dzień drugiej strony, gdy bank zaksięgował ją innego dnia (pola addytywne – starsza wersja czyta taką
  operację jak jedną stronę). Salda, saldo na dzień, krzywa majątku, saldo „teraz” kreatora, telemetria z banku i
  potwierdzenia liczą każdą stronę na jej koncie i w jej dniu. Warstwy się nie zmieniają, póki obie strony są w biegu
  silnika; strona poza nim (przed startem budżetu – jest w pieniądzach startu, po dziś – nie ma jej w żadnym saldzie,
  przed saldem otwarcia swojego konta) zostawia drugą stronę jako ruch osłon w jej własnym dniu (przegląd S – suma warstw
  zawsze równa saldom). Nowy przelew (zmiana rodzaju na „Przelew”, `withKind`) jest jedną operacją; przelew sprzed 1.7.0
  (jedna strona, T31) zostaje jedną stroną także po wybraniu „Na konto” albo zmianie zbiorczej – jego druga strona może
  być osobną operacją, łączy je ramka w edytorze albo Meldunki (przegląd S).
- **T263** Import i przelew w jednej operacji (F10): plik drugiego konta dołącza wiersz o kwocie przelewu ±3 dni od strony
  tego konta do przelewu (`reconcile.ts` `sideOf` / `legacySideOf`, `budgetedOf.waiting`, `RowPlan.merge.side`), bez
  porównania nazwy (bank drugiego konta nazywa przelew po swojemu) – najbliższe dni najpierw, przelew w jednej operacji
  przed jednostronnym; przelew sprzed 1.7.0 bez wskazanego konta (import go nie oferował) tylko z wierszem, który bank
  nazywa przelewem własnym (`isOwnTransferRow`), i tylko gdy to konto nie ma swojej strony tej pary (T31). Nowy wiersz
  przelewu własnego na konto budżetu – jedna operacja dla obu stron (opcje `transfer:<konto>`), na konto spoza budżetu –
  jedna strona. Nierozliczona druga strona rozliczona z innym opisem zmienia tylko swój wiersz; zniknięta z listy nie
  jest proponowana do usunięcia (usunęłaby cały przelew). Licznik `sides` w podsumowaniu importu.
- **T264** Przelewy sprzed 1.7.0 w Meldunkach (F10): `calc/transfers.ts` `transferIssues` – para (dwie jednostronne
  operacje jednego ruchu: przeciwne kwoty na dwóch kontach, ±3 dni, żadna nie wskazuje trzeciego konta – połączenie nie
  zmienia sald), podwójna (przelew w jednej operacji i osobna strona jego drugiego konta – liczy się dwa razy), brakująca
  (jednostronna wskazująca konto budżetu bez drugiej strony – od dnia po ostatnim potwierdzonym saldzie tego konta, inaczej
  od salda otwarcia: wcześniej różnicę wyrównała korekta). Połączenie nigdy nie przenosi strony przez potwierdzone saldo
  (`joinedDay`); podwójna z obiema stronami przed potwierdzeniem (`settled`) nie jest meldunkiem – edytor dalej ją łączy,
  pytając (F12). Pary razem: najpierw lista z zaznaczeniem (`TransferPairs`, „Połącz…”) – para, której żadna strona nie
  wskazuje konta, oznaczona do sprawdzenia; „zostaw tak” (`notDuplicates`). Połączenie z jednym „Cofnij”; druga strona,
  której dysk nie usunął (nowsza wersja, plik zajęty), cofa połączenie swojej pary – pieniądze nigdy dwa razy na drugim
  koncie (przegląd S).
- **T265** Zmiana zaznaczonych operacji naraz (F11): usuń, inne konto, inny rodzaj (przelew – z kontem docelowym), data
  przesunięta o N dni (z dniem drugiej strony) – najpierw podgląd: ile operacji, pominięte (zadokowana zachowuje rodzaj,
  przelew na konto swojej drugiej strony), zapisane przez nowszą wersję (bez zmian), skutek – energia dziś, koperty,
  osłony, salda kont (`calc/effect.ts`: stan pokazywany na ekranach wobec silnika ze zmianą – przegląd S: stan „przed” z
  pamięci, liczony raz) i potwierdzone salda, które zmiana ruszy. Jedno „Cofnij”: usunięte wracają z historii (z
  dokowaniami – tylko operacji, które dysk usunął), reszta dostaje swoje pola, póki są takie, jak zmiana je ustawiła
  (B66).
- **T266** Ostrzeżenie w potwierdzonym okresie (F12, D28 – ostrzeżenie, nie blokada): `balances.ts` `confirmedChanges`
  (zmiana salda konta w dniu jego ostatniego potwierdzenia – suma zmian, przelew w jednej operacji obiema stronami, przed
  saldem otwarcia nic) i `confirmedPeriodOf` (znaczek „okres potwierdzony” w edytorze). Zmiana kwoty, daty albo konta,
  która ruszy potwierdzone saldo, i zmiana kwoty operacji z banku pyta „Zmienić operację?” z kwotą i dniem; zamrożone dni
  gry zostają bez zmian. Nowy wpis w trakcie pierwszego pisania nie pyta (`fresh` – data wsteczna zwykłego wpisu to nie
  zmiana potwierdzonego okresu). Połączenie i dopisanie strony przelewu w edytorze pytają tak samo; zmiana zbiorcza
  pokazuje to w podglądzie.
- **T267** Lista Operacji (F18): filtry „Więcej filtrów” – kwota od / do bez znaku (granice włącznie, „do” poniżej „od” =
  bez górnej granicy), domownik (finansuje zakup – także część, wpłata od niego), kontrahent po marce importu
  (`brandKeyOf` z połączonymi nazwami), kontener, cel, pożyczka, konto przelewu ('' = spoza budżetu; przelew w jednej
  operacji – oba konta); kategoria główna bierze podkategorie, podkategoria sama. Kolejność: data, kwota bez znaku od
  największej, kontrahent A–Z po polsku (bez nazwy na końcu). Widoki w fi.json (`settings.operationViews`, wspólne dla
  komputerów, ta sama nazwa – zastąpiony, okres tylko na życzenie; `filterOf` sprawdza każde pole – wartość nowszej wersji
  pominięta), filtr komputera pamięta też kwoty i kolejność. Eksport CSV / Excel widocznej listy w jej kolejności, na
  liście jednego konta z kwotą przelewu na tym koncie (przegląd S). Przejście do operacji z innego ekranu i nowa operacja
  zdejmują wszystkie filtry, które mogą ją ukryć (`noNarrowing`), a „wszystkie” w edytorze jest widokiem – zapisany filtr
  zostaje (przegląd S).
- **T268** Paleta szuka wpisów (F19): `shared/search.ts` `searchRecords` – operacje jak wyszukiwanie Operacji (najnowsze 30),
  kontenery, cele, pożyczki, domownicy i pozycje Ustawień (po 10; sama kwota nie szuka ustawień); cmdk bez własnego
  filtra (`shouldFilter={false}`), komendy po słowach bez polskich znaków. Wybrany wpis otwiera swój ekran
  (`focusRecord` + `useFocusRecord`: rozwinięcie szczegółów, przewinięcie, wyróżnienie `focus-mark` na 2 s), operacja –
  w Operacjach jak z Meldunków.
- **T269** Dziennik zmian folderu (F33, Synchronizacja): ostatni zapis każdego wpisu (`updatedAt` / `updatedBy`) z dziś,
  7 albo 30 dni, po komputerze i rodzaju, najnowsze najpierw (`shared/changeLog.ts`); „nowy” = utworzony w tym okresie
  (przegląd S – wpis pisany w edytorze zapisuje się wiele razy). „Zmiany” porównuje z najnowszą wersją z historii
  wpisu (odkładaną najwyżej co 10 min edycji tego komputera, zawsze przy zmianie z innego), „Weź poprzednią wersję”,
  „pokaż” – wpis na jego ekranie. Lista czyta znaczniki zapisu, które zapis wpisuje w miejscu (W26) – liczona ponownie po
  każdym zapisie.
- **T270** Przegląd grupy S (`/code-review` high, 10 kandydatów – 9 poprawionych z testem, 1 wydajnościowy bez testu):
  strony przelewu w dniach po dwóch stronach startu budżetu albo dzisiejszego dnia (T262), filtry 1.7.0 przy przejściu
  do operacji i „wszystkie” jako widok (T267), „Na konto” przelewu sprzed 1.7.0 (T262), połączenie pary bez usuniętej
  drugiej strony i błąd usunięcia pokazany (T264), lista par przed połączeniem (T264), scalenie duplikatów z przelewem w
  jednej operacji (cała decyzja: obie strony, wiersz i dzień drugiej; jedna strona to inna decyzja), eksport listy jednego
  konta (T267), podgląd zmiany zbiorczej bez drugiego liczenia stanu sprzed zmiany (T265), „nowy” w dzienniku zmian
  (T269). Mutacje: 64, 63 wykryte przez testy, 1 równoważna (zdarzenie drugiej strony przelewu, gdy obie są w biegu –
  ruch 0 zł, bez wpisu w dzienniku silnika).
- **T271** Ukrycie kwot w chwili zmiany (F40, CI na `main` po scaleniu 1.6.6): ukrycie (ręczne albo koniec pokazania)
  kończy pokazanie „na chwilę” i „do końca sesji” w chwili zmiany, nie po zapisie config.json – inaczej przy wolnym
  dysku ukrycie zapisywane dłużej kasowało nowsze „Pokaż na …” zamówione w międzyczasie, a bezczynność chowała kwoty od
  razu (job Windows na `main` – 1.6.6 bez wydania, wchodzi w 1.7.0). Zmienna testowa `FI_CONFIG_WRITE_DELAY_MS` (wolny
  zapis config.json) odtwarza to w E2E na każdym komputerze.

### 1.8.0 – przyszłość, funkcje (grupa T, 19.10.2026)

- **T272** Cel z terminem – potrzebna rata (F15, D87): `fleet.ts` `goalInstallment(brak, miesiąc, termin)` = brak
  podzielony po równo na miesiące do terminu (ten włącznie), w całych groszach w dół, reszta w miesiącu terminu; po
  terminie 0. Mapa gwiezdna pokazuje ją przy każdym celu z terminem zawsze („kurs przechwycenia: X/mies. do MM.RRRR”, obok
  tempo z ETA; akcent, gdy rata wyższa niż tempo). „Rata z pensji” to opcja celu: `goal.rates` [{from, until}] (addytywne,
  od następnego miesiąca; wyłączenie zamyka okres na bieżącym miesiącu – raty pobrane zostają w celu). Silnik bierze raty
  przy wypłacie pensji po zbiornikach, tylko gdy osłony i kadłub są pełne na przełomie miesiąca (przed pensją – kolejność
  D13 bez zmian), z energii miesiąca (najwyżej to, co jest), cele po priorytecie; zdarzenie dziennika `rate`. Termin celu
  jest w jego historii zmian (`past[].deadline`, `goalAt` – stan sprzed 1.8.0 bez terminu bierze najbliższy późniejszy
  znany): zmiana terminu nie zmienia rat miesięcy przed nią. Plan miesiąca: wiersz „Kurs przechwycenia – raty celów z
  terminem” (miesiąc przed silnikiem: raty planowe z dopiskiem „gdy osłony i kadłub pełne 1. dnia”), debriefing –
  „− raty celów” w energii miesiąca.
- **T273** Zaplanowane operacje – boje nawigacyjne (F16): kolekcja `scheduled/ULID.json` (układ 'id', addytywna –
  starsza wersja jej nie czyta): nazwa, dzień, kwota ze znakiem (null = termin bez kwoty), `yearly` (29 lutego – 28. w
  innych latach), konto, kategoria (wydatek), kontrahent, `remind` (dni przed terminem, domyślnie 14 i 3), `done`
  {dzień: id operacji | '' = odhaczone}, `notMatched`, notatka. Dzień zrobiony: operacja zrobiona z boi („Wykonaj
  teraz” – zapisuje operację dziś z kwotą, kategorią, kontem i kontrahentem boi i otwiera ją w Operacjach, „Cofnij”
  zdejmuje oba), odhaczenie albo operacja dopasowana jak wpis ręczny w imporcie (`looseMatch`: ta sama kwota ±3 dni,
  podobna nazwa przed samą kwotą, bliższy dzień; jedna operacja – jeden dzień, konto boi, gdy ustawione, nigdy przelew
  własny ani korekta; także operacja zapisana z wyprzedzeniem – prognoza sald kont liczy ją, a boi już nie); „to nie
  ta” wyklucza operację na stałe. Dzień po terminie zostaje „po terminie” przez 30
  dni (`LAPSE_DAYS`), potem znika (co roku – czeka na następny rok). Radar (rodzaj `plan`, konto płatności), odprawa
  (przypomnienia z `remind`, po terminie), powiadomienia (`notify.plans`); koniec kontenera z `until` (ostatnia płatność
  w 14 dniach – Radar `end`, odprawa, powiadomienie: „potem ładownia lżejsza o X/mies.”).
- **T274** Prognoza sald kont (F26): `calc/ahead.ts` `accountsAhead` – każde konto budżetu przez 90 dni Radaru od
  dzisiejszego salda: płatności Radaru z kontem (kontenery i pożyczki z kontem, boje z kontem – zaległa dziś) i operacje
  już zapisane z późniejszą datą (każda strona przelewu na swoim koncie). Brak = pierwszy dzień, w którym płatność schodzi
  poniżej zera przy dzisiejszym saldzie ≥ 0 (saldo ujemne już dziś to sprawa banku, nie prognozy); źródło = inne konto
  (nie gotówka), które do tego dnia zachowuje najwięcej i co najmniej brakującą kwotę. „Zaplanuj przelew własny” zapisuje
  jeden przelew (F10, obie strony) dziś na kwotę w górę do pełnych złotych i otwiera go w Operacjach („Cofnij”). Odprawa
  i powiadomienie (`notify.accounts`, alarm): „Na koncie X zabraknie … na płatność dd.mm (przyczyna) – przelej z konta Y”.
  Wydatki codzienne nie są prognozowane (bez dnia i konta).
- **T275** Osłony po zdarzeniu na Radarze (F27): od dzisiejszych warstw – pensja 1. dnia z osłon (z kadłuba, gdy brakuje
  – D14), boja-wydatek z osłon (kadłub, gdy brakuje), boja-wpływ dokowany w kolejności D13, spłata pożyczki udzielonej do
  osłon. Płatności ładowni i zbiorników idą z pensji (osłony ich nie widzą), wpływów bez dnia nie liczymy – linia z samych
  znanych zdarzeń.
- **T276** Kurs na 12 miesięcy (F27, Wywiad): `calc/course.ts` `course` – od dzisiejszych warstw miesiąc po miesiącu
  regułami silnika: pensja z osłon 1. dnia (kadłub, gdy brakuje), raty celów (T272) tylko przy pełnych osłonach i
  kadłubie, koszty po średniej z pensji (ponad nią – z osłon), boje i spodziewane spłaty w swoich miesiącach, wpływy
  dokowane D13, reszta energii do osłon (łupy). Trzy kursy wpływów: „bez wypłat z XTB” (mediana pracy), mediana, średnia
  z 12 miesięcy (panel Przychody). Wynik: osłony i kadłub pełne, ETA celów (akcent po terminie), miesiące poniżej
  minimum osłon i z pensją z kadłuba, tabela osłon i kadłuba. Nic nie jest zapisywane.
- **T277** Symulator manewrów (F35): manewr to zmienione wejście kursu (`maneuver`) – pensja od miesiąca, zakup w
  miesiącu (z osłon albo z pieniędzy celu – brak dopłacają osłony), N miesięcy bez wypłat z XTB, koszty wyższe o %, nowy
  cel (z opcją raty), nowy kontener (miesięczny udział kosztów); porównanie „teraz” / „po manewrze” na wybranym kursie.
  Jedyny zapis: „Zastosuj pensję od …” (plan miesiąca, jak zmiana pensji w Planie miesiąca).
- **T278** Reszta koperty planowej na następny miesiąc (F28, D87): decyzja łupów ma `envelopes` {kategoria: kwota}
  (addytywne; najwyżej to, czego koperta nie wydała – ekran), kolejność: cele → koperty planowe → koperty codzienne
  następnego miesiąca → osłony. Silnik dodaje kwotę do energii i do limitu koperty w miesiącu decyzji (`envelopeExtra`);
  podział pensji pokazuje „+X” przy kopercie, debriefing „w tym ±X zapasu i pokryć”. Starsza wersja oddaje tę część
  osłonom.
- **T279** „Pokryj z koperty…” (F28, D73 bez zmian): `monthPlan.envelopeCovers` [{id, from, to, amount, at}] (addytywne)
  – przesunięcie limitu w bieżącym miesiącu z koperty z zapasem na przekroczoną planową (domyślnie mniejsza z kwot:
  przekroczenie, zapas źródła); dwie zmiany planu w jednej, „Cofnij”. Gra ocenia dzień według limitów sprzed pokryć z
  tego dnia (`coversBefore` = początek dnia oceny) – pokrycie z wcześniejszego dnia już się liczy; dziennik wachty
  pokazuje każde pokrycie.
- **T280** Plan kampanii (F37): siatka 12 miesięcy roku w Planie miesiąca – pensja i limit każdej koperty (plan w mocy:
  własny miesiąca jasno, odziedziczony przygaszony), pod limitem fakt (wydatki jak w debriefingu: bez płatności
  kontenerów, pieniędzy celów i zakupów do zwrotu; pensja – koszty miesiąca), w podpowiedzi ten sam miesiąc rok wcześniej
  (sezon). Edycja bieżącego i dalszych miesięcy (miesiąc miniony zostaje – silnik go przeliczył); puste pole = bez
  koperty w tym miesiącu; „»” kopiuje wartość na dalsze miesiące roku z własnym planem (pozostałe biorą ją z planu
  wcześniejszego) z „Cofnij”. Wiersz kategorii zarchiwizowanej tylko, gdy plan roku daje jej limit.
- **T281** Teksty 1.8.0: miesiąc po „od / do / z” w dopełniaczu (`monthGenLabel` – „od stycznia 2027”), także w
  „+ łupy z …” planu miesiąca; konto nazwane wprost („Na koncie mBank zabraknie …”, „z konta Portfel XTB”) – metafora
  ładowni zostaje dla kontenerów (D34); „pensja / pensje / pensji” przez `countLabel`.
- **T282** Przegląd grupy T (`/code-review` high, 10 kandydatów – wszystkie poprawione): operacja zapisana z wyprzedzeniem
  zamyka boję (każdy dzień boi z kwotą szuka swojej operacji w ±3 dni, nie tylko dni do 3 dni naprzód – prognoza sald
  kont nie liczy tych pieniędzy dwa razy); przypomnienia boi dalej niż 90 dni (odprawa i powiadomienia czytają dni tak
  daleko, jak sięga najdłuższe przypomnienie – `remindReach`; Radar i panel boi zostają przy 90 dniach); symulator –
  koszty jeszcze nieznane zostają nieznane (zmiana kosztów i kontener bez skutku, z podpowiedzią), pensja manewru do
  następnego miesiąca z własnym planem (jak „Zastosuj pensję”), zasięg „teraz” z całym długiem (rata tego miesiąca i
  zaległa jeszcze niezapłacone); plan kampanii – przekroczenie według limitu silnika (zapas i pokrycia miesiąca –
  `extraOf`, „+” / „−” przy fakcie) i w akcencie (zieleń / czerwień tylko dla kwot na plus / minus); jedno liczenie
  wydatków kopert dla debriefingu i planu rocznego (`monthSpending`); klasa okrętu w symulatorze z `shipClass`; indeks
  operacji boi raz na listę.

### 1.9.0 – ładownia i czujniki, funkcje (grupa U, 19.10.2026)

- **T283** Historia kwot kontenera (F9): `container.past` [{until, amount}] (addytywne). Zmiana kwoty – w edytorze albo
  „Zaktualizuj” – liczy się od bieżącego miesiąca: miesiące wcześniejsze zostają przy starej kwocie (`pastAfterChange`:
  dotychczasowa kwota do poprzedniego miesiąca, chyba że kontener liczy się dopiero od tego miesiąca – `from`, inaczej
  miesiąc utworzenia – albo zmiana z tego miesiąca już zamknęła historię: druga zmiana w miesiącu ustawia tylko nową
  kwotę). `amountIn(c, miesiąc)` wszędzie, gdzie liczy się kwota w miesiącu (podział pensji, raty zbiorników, linia
  zanurzenia `monthlyWeight(c, miesiąc)`, Radar, odprawa, stan opłat). „Jedna kwota we wszystkich miesiącach”
  (`clearPast`) to poprawka pomyłki, nie podwyżka. Starsza wersja czyta samo `amount`.
- **T284** Nowa cena kontenera (F9): płatności liczone cyklami – suma płatności jednego terminu (płatność do 14 dni
  przed terminem należy do niego, jak w stanie opłat; czynsz w dwóch przelewach to jedna kwota), ostatni cykl dopiero
  cały (minęły jego dni albo ma tyle płatności co cykl przed nim). Opłata co miesiąc i co 2 miesiące – dwa ostatnie
  cykle po ostatniej zmianie kwoty (`amountAt`; cena ustawiona po nich to decyzja), każdy dalej od kwoty niż max(5%,
  2 zł) i zgodne ze sobą; opłata okresowa (co 3 miesiące i rzadziej, harmonogram) – ostatni cykl; rachunek zmienny –
  75. percentyl cykli z 12 miesięcy (co najmniej 3), w górę do pełnych złotych, dalej niż max(10%, 2 zł). Kontener pożyczki pomijany (raty są
  pożyczki). „Zaktualizuj od <miesiąca>” (T283, „Cofnij”), „To nie zmiana ceny” – `priceIgnored` = ta kwota (inna cena
  będzie proponowana). Odprawa (`price`, raz na nową cenę), powiadomienie (`notify.cargoWatch`), Meldunki („Ładownia”),
  Ładownia – znaczek „cięższy / lżejszy”, w edytorze płatności, symulacja linii zanurzenia i zasięgu z nową kwotą.
- **T285** Kontener bez płatności (F9): kontener z płatnościami, bez płatności w dwóch ostatnich terminach – termin w
  dniu płatności (`paymentDay`: środkowy z ostatnich płatności, inaczej dzień kontenera), po swoich 3 dniach
  (`OVERDUE_DAYS`) i w zasięgu plików z banku jego konta (`coveredTo` albo ostatni wiersz z banku; konto bez plików –
  dziś); płatność do 14 dni przed terminem należy do niego; po `until` kontenera terminów nie ma. „Zrzuć z ładowni”
  (archiwizacja, najpierw symulacja), „Nadal płacę” (`aliveAt` – liczy się jak płatność tego dnia). Odprawa (`dead`, klucz
  z drugim brakującym terminem), powiadomienie, Meldunki.
- **T286** Opłaty cykliczne (F23): `container.schedule` [miesiące 1–12] (addytywne) – opłata w zaznaczonych miesiącach
  (2–11; dzień z daty płatności; każda w kwocie płatności), `cycleMonths` = 12, więc starsza wersja czyta ją jak opłatę co
  rok (zbiornik zbiera na cały rok – bezpiecznie). Cykl = od poprzedniego zaznaczonego miesiąca do następnego
  (`cyclePosition` → `length`), raty zbiornika na tę długość, waga miesięczna = kwota × liczba miesięcy / 12.
  `container.variable` (addytywne) – rachunek o zmiennej kwocie (pilnowany wg T284). Rozpoznanie w historii
  (`recurringPayments`): co miesiąc – stała kwota (±15%) albo rachunek zmienny (±60% mediany, dzień miesiąca ±6 dni od
  środkowego; kwota = 75. percentyl roku w górę do złotych); co 2, 3, 6 miesięcy – co najmniej 3 ostatnie płatności w
  odstępie cyklu (±12 dni), stała kwota, następna nie przegapiona; co rok – jak dotąd; harmonogram – 3–11 płatności w 12
  miesiącach, każda w innym miesiącu, stała kwota, ten sam dzień (±6), historia z banku od co najmniej roku, następna nie
  przegapiona (najdłuższa przerwa). Nowa opłata (`fresh` – płatność poprzedniego miesiąca zrobiła z niej opłatę) –
  odprawa (`recurring`, raz w miesiącu) i powiadomienie. „Nie proponuj” → `settings.cargo.ignored` (klucze odbiorców,
  addytywne; „Ukryte propozycje: N – proponuj znowu”).
- **T287** Plik z mBanku w Pobranych (F14): main `BankFiles` obserwuje Pobrane (`app.getPath('downloads')`, w testach
  `FI_DOWNLOADS_DIR`) i folder pliku ostatnio wybranego w imporcie (`config.importDir`) – `fs.watch` i przegląd co minutę;
  plik CSV do 20 MB zmieniony w ostatnich 14 dniach czytany parserem importu (nagłówek, okres, numer rachunku, liczba
  wierszy). Okno może przeczytać albo przenieść do Kosza tylko plik, o którym dostało wiadomość (id = SHA-1 ścieżki).
  Nowy = nie ma importu tej nazwy i okresu (niecofniętego) ani importów jego konta obejmujących okres po zapisaniu
  pliku. Odprawa („Nowy meldunek z mBanku (dd.mm–dd.mm): nazwa w folderze Pobrane – importuj.”), powiadomienie (zawsze
  przy włączonej obserwacji), Import – „Nowe pliki z mBanku” z „Importuj”; po imporcie „Przenieś plik do Kosza”.
  Wyłącznik per komputer `prefs.bankFiles` (Ustawienia → Import z banku). Przypomnienie o zaległym imporcie podaje, jak
  pobrać plik w mBanku (`MBANK_EXPORT_HINT`).
- **T288** Radar anomalii (F31): wydatki z 60 dni (zakupy – wydatek bez pieniędzy celu i bez całego zakupu domownika;
  płatności kontenerów tylko w (d) – pilnuje ich Ładownia): (a) koszt > 1,5 × 90. percentyl zakupów marki z roku przed
  nim (co najmniej 5); (b) kategoria w tym miesiącu > 2 × średniej z 3 miesięcy przed (średnia ≥ 50 zł, historia sprzed
  tych 3 miesięcy, bez ładowni); (c) nowy kontrahent (marka pierwszy raz) od progu dziennika (`impulseThreshold`, 0 =
  wyłączone) przy co najmniej 90 dniach historii przed nim; (d) dwa wiersze z banku (nie nierozliczone) jednej marki i
  kwoty tego samego albo następnego dnia – możliwe podwójne pobranie (nigdy nie łączone; żółte). „To w porządku” →
  `settings.anomalies.ok` (klucze, ostatnie 1000, „Cofnij”). Odprawa – sygnały z 14 dni; Meldunki – wszystkie;
  Operacje – oznaczenie „nietypowa” (filtr); powiadomienie (`notify.anomalies`); edytor operacji – notatka z „To w
  porządku”.
- **T289** Zwroty w drodze (F34): operacja `awaitReturn` {amount, until, closedAt} (addytywne) – wydatek czekający na
  pieniądze; domyślnie cała kwota i 14 dni od zakupu. Wpływ tej samej marki (wpływ albo wydatek o dodatniej kwocie –
  zwrot towaru) ±10% kwoty, w dniu zakupu albo później, zamyka go sam (jeden wpływ – jeden zakup, najpierw
  najwcześniejszy zakup, najbliższa kwota). Po `until` – odprawa (żółta, codziennie do zwrotu albo zamknięcia),
  powiadomienie (`notify.returns`), Meldunki („Zwroty w drodze”); Radar – panel „Zwroty w drodze” i spodziewany wpływ w
  jego dniu (bez konta: prognoza sald kont na nim nie polega); Operacje – oznaczenie „czeka na zwrot”. „Zamknij”
  (`closedAt`, zostaje w historii), „Nie czekam na zwrot” zdejmuje; zmiana rodzaju operacji z wydatku i kierunku na
  wpływ zdejmuje też `awaitReturn` (wpływ nigdy nie czeka – byłby swoim własnym zwrotem); zakup bez kwoty – przycisk
  nieaktywny.
- **T290** Przegląd grupy U (`/code-review` high, 10 kandydatów – 9 poprawionych z testem, wersja 1.9.0 przed PR):
  cena kontenera płaconego kilkoma przelewami z sumy cyklu (T284 – wcześniej czynsz w dwóch przelewach dawał fałszywe
  „lżejszy 2 000 → 1 000 zł”); zwrot po zmianie kierunku na wpływ nie paruje się sam ze sobą (T289); otwarcie pliku z
  banku z powiadomienia albo odprawy czeka na koniec zapisu importu (jak upuszczenie pliku – B93); harmonogram i historia
  kwot kontenera zapisują chwilę zmiany masy (`amountAt` – ocena ładunku w grze); czujniki liczone tylko po zmianie
  pól, które czytają (`sensorTransactions` – lista operacji ta sama po wpisaniu notatki, dziennika, godziny; ładownia
  po treści miesięcy historii silnika, anomalie po swoich ustawieniach, nie całym fi.json): pomiar na 150 tys. operacji –
  propozycje z historii ≈ 170 ms i anomalie ≈ 130 ms na każdą zmianę, licznik menu bocznego jest zawsze zamontowany;
  oznaczenia wierszy Operacji z jednego liczenia strony; obserwacja Pobranych czyta najpierw 16 KB (nagłówek mBanku –
  inny CSV nigdy w całości); „Przenieś plik do Kosza” przy pliku już usuniętym – „nic nie przeniesiono” zamiast błędu;
  wspólne `dm` (`format.ts`), `percentile` (`plan.ts`), `SHORT_MONTHS`. Wersja w `package.json` – podbita przed PR.

### 1.10.0 – wywiad, funkcje (grupa V, 19.10.2026)

- **T291** Tagi i wyprawy (F17): `transaction.tags`, `split.tags` i `importRule.tags` (addytywne, `tagListSchema` – do
  20 tagów po 40 znaków; zły zapis – pole pominięte, nie rekord). Jeden tag różnie zapisany („#Wakacje”, „wakacje ”)
  to jeden (`tagKey` – bez wielkości liter i polskich znaków), zostaje pierwsza pisownia. Tag operacji dotyczy
  wszystkich jej części, część paragonu może mieć własny. Gdzie: edytor (pole „Tagi” przy wydatku i wpływie, „#” przy
  części paragonu; ostatnia część usunięta oddaje swoje tagi operacji), szybki wpis (pole, „+ #tag” ostatnich 7 dni –
  `LAST_TAG_DAYS`, „#słowo” w nazwie – wyjęte z nazwy, żeby marka była bez niego – albo w notatce – zostaje w niej;
  „Zapisz i następny” zachowuje tagi; „#” z cyfrą na początku to część nazwy, np. „Pizzeria #1”), reguła importu
  („zmień” → „Tagi operacji”; operacja z reguły dostaje jej tagi tylko wtedy, gdy decyzja wiersza jest decyzją
  reguły), filtr Operacji („Więcej filtrów” → „Tag” – klucze tagów, także w zapisanych widokach), wyszukiwanie (tekst
  operacji z „#tag”), wiersz listy, eksport CSV i Excel („Tagi”). Wywiad → „Wyprawy”: wydane netto (zwrot towaru i
  zaliczki odejmuje; część domownika nie jest moim kosztem; zakup z pieniędzy celu się liczy – wyprawa jest na niego),
  operacje, okres, karta po kategoriach głównych i miesiącach, cel z Mapy gwiezdnej (`settings.intel.tagGoals`: klucz
  tagu → id celu, „Ekspedycja „X”: wydano … z … celu”, ponad cel – akcent) i „Pokaż w Operacjach” (cała historia;
  widok – zapisany filtr zostaje, B88).
- **T292** Wywiad do szczegółu (F20): „Wydatki w czasie” – kategoria główna rozwija podkategorie (część na samej
  kategorii głównej – „bez podkategorii”), kwota w komórce otwiera Operacje (miesiąc, wydatki, ta kategoria; wiersz
  ładowni – jej kontenery). „Namierzone cele” – marki okresu strony (z połączonymi nazwami importu, 1.2.2): suma,
  kontakty, średni paragon, trend wobec tak samo długiego okresu wcześniej, główna kategoria i udział marki w niej,
  ostatnia wizyta (dymek „Rozpoznanie celu – …”); klik – Operacje tej marki z całej historii; bez opłat ładowni i
  zakupów z pieniędzy celu. „Porównanie – miesiąc” (domyślnie ostatni pełny): kategorie główne i ładownia wobec
  średniej z 3 i 12 miesięcy przed nim (tylko miesiące objęte historią) i tego samego miesiąca rok wcześniej; akcent
  (▲) tylko przy przekroczeniu o ponad 10% (`OVER_SHARE`). Edytor wydatku: „Rozpoznanie celu: u tego kontrahenta w RRRR
  – N zakupów, X zł, średnio Y zł” (od 2 zakupów w roku operacji; indeks marek liczony raz na listę operacji –
  `brandYears`).
- **T293** Majątek netto (F24, D87 – druga linia, D73 / T81 bez zmian): „Siła floty netto” = salda kont + należności −
  dług. Pożyczka udzielona: otwarta w danym dniu kwota (od dnia pożyczki, minus spłaty do tego dnia; zamknięta – 0 od
  dnia `closedAt`), wzięta – tak samo ze znakiem minus; domownicy – saldo teraz (należne − depozyt) minus przepływy
  operacji po danym dniu (pożyczone − oddane − (zaliczki − wzięte z depozytu)). Wykres Wywiadu: przełącznik „na kontach
  / siła floty netto” (na tym komputerze, `fi.intel.wealthBasis`) – struktura (BOS / CHoCH), szczyt i drawdown na
  wybranej linii, druga przerywana; przegląd roczny – siła floty netto na początku i końcu roku. Mostek bez zmian.
- **T294** Bilans paliwa (F25): przychód miesiąca (praca i trading netto, bez pieniędzy domowników – D81; miesiąc
  samych dopłat do XTB – 0, N4) minus koszty netto (jak debriefing) = ile miesiąc dołożył do okrętu; stopa
  oszczędności = bilans / przychód (jedno miejsce po przecinku; bez przychodu „—”); wariant bez tradingu (praca −
  koszty). Wywiad – 12 pełnych miesięcy objętych historią (bieżący w toku – pominięty), mediany 6 i 12 miesięcy,
  mediana bez tradingu, trend (mediana 3 ostatnich wobec 3 wcześniejszych); debriefing (Plan miesiąca, Raporty) –
  „Bilans paliwa …, stopa oszczędności X% (mediana 6 mies.: Y%)” (mediana z 6 miesięcy przed tym miesiącem); przegląd
  roczny – bilans i stopa roku; eksport „Miesiące” – kolumny „Bilans (zł)” i „Stopa oszczędności (%)”. Wykres
  przepływu (Sankey, w propozycji opcjonalny) – nie.
- **T295** „Skąd ta liczba?” (F29): Mostek – energia dziś rozbita (koperty codzienne miesiąca z łupami, wydane do
  wczoraj, zostało na N dni, podstawowy przydział, zaoszczędzone / przekroczone wcześniej na każdy dzień, przydział na
  dziś, wydane dziś = energia dziś), zasięg (osłony + kadłub − dług = paliwo, koszty miesiąca ze źródłem, zasięg), cele
  osłon i kadłuba (× pensja, × koszty), ostatnia dostawa (rezerwa PIT-38, osłony, kadłub, cele) – jedno rozbicie naraz,
  także w osobnym oknie (dane w `BridgeFleet`). Dymek zasobnika: „Energia dziś: X zł (przydział Y − dziś Z)” od
  pierwszego wydatku dnia. Słowniczek metafory (`shared/glossary.ts`) pod F1, „?” w nagłówkach paneli (`Panel hint`:
  Koperty, Pensja, Dzienny przydział, Linia zanurzenia, Odkładki, Kolejność wypełniania, Na radarze, Dokowanie, Wyprawy,
  Bilans paliwa) i dymki metafor stanu okrętu.
- **T296** Osobista inflacja (F36, D87 – CPI GUS wpisywane ręcznie, bez sieci): porównywane są te z 12 ostatnich
  pełnych miesięcy, które mają w historii swój miesiąc rok wcześniej; kategorie główne rok do roku (ceny i nawyki
  razem); średni paragon u tych samych marek (co najmniej 3 zakupy w obu latach – `INFLATION_MIN_PURCHASES`);
  kontenery – kwota sprzed roku i teraz (historia kwot, F9); „Twoja inflacja” = zmiany marek i kontenerów ważone
  pieniędzmi sprzed roku; CPI za miesiąc (`settings.intel.cpi` RRRR-MM → % rok do roku, −50…200, „4,9”; puste
  zdejmuje; domyślnie poprzedni miesiąc – GUS publikuje w połowie następnego), pokazywane ostatnie wpisane; cel kadłuba
  (miesiące × średnia kosztów 12 objętych miesięcy) rok temu i teraz.
- **T297** Wywiad w kodzie: panele w osobnych plikach (`features/intel/Drill.tsx`, `Expeditions.tsx`, `Fuel.tsx`,
  `Inflation.tsx`), obliczenia czyste (`calc/drill.ts`, `tags.ts`, `fuel.ts`, `netWorth.ts`, `inflation.ts`, `why.ts`,
  `shared/glossary.ts`), liczone raz na stan danych (tagi historii, podsumowania wypraw i indeks marek – WeakMap po
  liście operacji; panele – `useMemo`).
- **T298** Przegląd grupy V (`/code-review` high, 10 kandydatów – wszystkie poprawione, z testem tam, gdzie liczby):
  tagi wpisane po przecinku z „#” („#wakacje, #remont”) – bez „#” w drugim (`tagLabel` obcina spacje przed „#”); wpływ
  z tagiem odejmuje od wyprawy tylko moje pieniądze – przelew domownika i jego część wpłaty nie są „mniej wydanym”
  (D80, D81: `incomeShares` z numerem części – `line`, moja część ze swoimi tagami i kategorią); „bez podkategorii” w
  „Wydatkach w czasie” bez kliknięcia (filtr Operacji bierze kategorię główną z podkategoriami – pokazałby więcej niż
  kwota); udział marki w kategorii liczony od wszystkich zakupów kategorii w okresie, także bez nazwy (gotówka, wpis
  ręczny – wcześniej 100%); waga kontenera w „Twojej inflacji” z porównywanych miesięcy jak waga marek (wcześniej × 12
  przy krótszej historii); majątek netto czyta operacje pożyczek tym samym przejściem co stan pożyczek
  (`forEachLoanOperation`); zasięg w „Skąd ta liczba?” tekstem Mostka (`rangeText`); ostatni tag szybkiego wpisu liczony
  raz na listę operacji i dzień (`lastTagOf` – nie przy każdym otwarciu okna); bilans paliwa bez zieleni i czerwieni
  przy ukrytych kwotach (B61); usunięte nieużywane `brandYear`, `periodMonths`, `summaryTotal`. Poza przeglądem: „?”
  słowniczka obok tytułu panelu, nie w nim (nazwa panelu w menu „Układ” bez „?”).
- **T299** Zamykanie aplikacji w E2E (1.10.0, Windows CI): test zawiesił się na `app.close()` – proces główny czekał na
  synchroniczne pytanie o niezapisane zmiany, co blokuje też Playwright i sprzątanie workera (3 min + 90 s bez słowa o
  przyczynie). `launch()` (`tests/e2e/app.ts` `guardClose`) zamyka aplikację z limitem 40 s, po nim kończy proces
  (SIGKILL – na SIGTERM Electron sam się zamyka, czego zablokowany proces nie zrobi) i zgłasza błąd z końcem main.log;
  proces główny przed pytaniem zapisuje w logu jego przyczynę (decyzje o zmianach z drugiego komputera, wpisy nowszej
  wersji, błąd zapisu) – także dla użytkownika, który prześle main.log.
- **T300** Ustawienia komputera w oknach od razu, klawisze rozmiaru (F30) jako krok liczony w procesie głównym (1.10.0 –
  job Windows na `main` po PR #32): proces główny zmieniał ustawienia w pamięci od razu, ale stosował je i rozsyłał do
  okien dopiero po zapisie config.json – zapisy idą po kolei, każda zmiana czeka na swój (na Windows antywirus spowalnia
  każdy), a każde echo niosło stan z chwili swojej zmiany. Okno liczyło nowy rozmiar ze swojej kopii: Ctrl+Plus × 5 w
  oknie głównym i od razu Ctrl+Minus w szybkim wpisie – okno szybkiego wpisu miało jeszcze 130 % i wysłało 120 % (zamiast
  140 %), które proces główny zapisał jako ostatnie. Teraz `changePrefs` stosuje zmianę (rozmiar, skrót, pliki z banku)
  i rozsyła ją w chwili zmiany w pamięci, zapis po nim, odpowiedź = ustawienia po zapisie (najnowsze); okno wysyła tylko
  klawisz rozmiaru (`zoomKeyOf` → `'in'` / `'out'` / `'reset'`, IPC `zoomBy`), krok liczy proces główny od rozmiaru,
  który ma (`zoomByKey`; na granicy 90 / 150 % bez zapisu), okno niczego nie zgaduje (odpowiedź pokazana, gdy żadna
  zmiana tego okna nie jest w drodze). Nieudany zapis zostawia zmianę działającą (komunikat „działają, ale bez
  zapisu”), a okno bierze wtedy ustawienia procesu głównego (`loadMachinePrefs` – echa innych zmian nie były w tym
  czasie pokazane). Suwak i „100%” w Ustawieniach zostają rozmiarem wprost (wybrany, nie krok). E2E `look.spec.ts` z
  wolnym zapisem config.json (300 ms) – na starym kodzie pada za każdym razem (90 % zamiast 140 %); 11 mutacji – wszystkie
  wykryte.
- **T301** Zamknięcie bez fałszywego „zapis jeszcze trwa” (1.10.1, D88 – job Windows w PR #32 i #34): przy zamykaniu
  `flushSaves` wysyłał zapis każdego niezapisanego wpisu i czekał tylko na zapisy trwające w tej chwili. Wpis zmieniony
  w trakcie – na przykład pole zatwierdzone przy zamykaniu, zapis paczką zaczęty tuż przed albo zapis w tle (porcja dni
  gry, cele ICTTJ, data i salda rozliczeń) – zostawał niezapisany bez błędu, więc proces główny pytał „niezapisane
  zmiany (zapis jeszcze trwa)” i stawał na synchronicznym pytaniu (main.log z CI nie mówi, który wpis – poprawka działa
  po wersjach wpisów, więc obejmuje każde z tych źródeł). Teraz `flushSaves` pisze w rundach (najwyżej 10): każda wysyła
  wpisy, których wersja zmieniła się od wysłania w tym zapisie, i czeka na wszystkie trwające zapisy i usunięcia
  (`deletions` – `deleteRecord`, `deleteRecords`: wpis, którego pliku dysk nie oddał, jest znowu w pamięci z niezapisaną
  zmianą i ta zapisuje się przed odpowiedzią); zapis nieudany albo czekający na decyzję o zmianie z drugiego komputera
  nie jest wysyłany drugi raz (odpowiedzią jest jego błąd albo decyzja – bez pętli). Na czas każdego zapisu wszystkiego
  (zamykanie, Ctrl+S, „zapisz przed…” kopii, eksportu, importu, cofnięcia, aktualizacji; zmiana folderu – od zapisu do
  otwarcia innego) zapisy w tle nie ruszają (`backgroundHeld`, `holding`, warunek `writesInBackground` w
  `useGameAdvance`, `useIctjGoalSync`, `useHouseholdSinceSeed` – sprawdzany przy rysowaniu i jeszcze raz, gdy efekt
  rusza); po zamknięciu z zapisanym wszystkim – aż okno zniknie, najwyżej 10 s (gdyby proces główny okno zostawił:
  pytanie po minucie zapisu, „Anuluj”); nowy obraz folderu (`applySnapshot`) to wstrzymanie kończy. Świadomie bez zmian
  (przegląd): efekty zapisów w tle ruszają po każdym zapisie wszystkiego – gra bez dni do zamrożenia tylko przegląda
  zamrożone dni, cele ICTTJ i rozliczenia tylko porównują; paczka, której zapis nie wyszedł w trakcie zamykania,
  ponawiana po jednym wpisie – jak przed 1.10.1, z pytaniem procesu głównego po minucie. Testy jednostkowe: zmiana w
  trakcie zapisu, paczka zaczęta w trakcie zamykania, usunięcie jednego i kilku wpisów w drodze, zapis nieudany (jedna
  próba), wstrzymanie przy Ctrl+S, kopii i zmianie folderu, koniec wstrzymania z nowym folderem; 14 mutacji – 13
  wykrytych, jedna nieobserwowalna (zakończone usunięcie zostawione w zbiorze daje tylko puste rundy). CI na Windows:
  podsumowanie importu (269 operacji i kopia folderu) czeka jak kroki masowe (`MASS`, 30 s; lokalnie import przed zmianą
  i po niej trwa tyle samo), porażka pokazuje komunikaty okna i main.log; długi zapis wszystkiego (od 500 ms) zostawia w
  main.log rundy i liczbę niezapisanych. W PR #35 tylko test „Cofnij import”; PR #36 (sama dokumentacja) padł na tym
  samym czekaniu w teście „Oficer…”, więc `importDone` i `MASS` są w `tests/e2e/app.ts` dla każdego czekania na
  podsumowanie importu (import-tools, import, duplikaty, podobne nazwy, plik z Pobranych). Na 15 przebiegach joba
  Windows (1.8.0–1.10.1) czasy testów importu po 1.10.1 są takie jak przed nim – „Oficer…” ok. 7,5 s, „Cofnij import”
  17–39 s – a w przebiegu PR #36 sąsiednie testy importu szły w tej samej minucie 1,4–2,4 × wolniej: dysk runnera bywa
  chwilami wolniejszy, a 10 s domyślnego czekania nie wystarcza wtedy na zapis setek plików.
- **T302** E2E „kwoty ukryte po bezczynności” (1.6.6, F40) na wolnym dysku (CI na `main` po PR #36): „pokazane na
  chwilę” trwało w teście 0,6 s (`revealAmounts(0.01)`), a odpowiedź `revealAmounts` przychodzi po zapisie config.json
  – za zapisem ukrycia tuż przed nim (w teście wolny zapis 300 ms każdy, T271). Job Windows dostał odpowiedź, gdy 0,6 s
  już minęło, i kwot pokazanych nie zobaczył (24 sprawdzenia w 10 s); lokalnie to samo przy zapisie 500 ms. Teraz chwila
  trwa 3 s (`revealAmounts(0.05)`) – dłużej niż dwa wolne zapisy, a koniec chwili nadal mieści się w czekaniu na ukrycie
  (10 s); przy zapisie 500 ms test przechodzi. Aplikacja bez zmian.
- **T303** Opis wydatku i kolumny listy operacji (1.11.0, D89): opis części paragonu to istniejące pole `split.note`
  (schemat bez zmian, bez migracji; limit 500 znaków tylko w polu edytora). `calc/operations.ts` `notesOf` (notatka i
  opisy części, przycięte, niepuste – dymek kolumny), `operationsView.ts` `noteLineOf` (pierwsza linia notatki; bez niej
  opisy części z „ · ”), wyszukiwarka listy i paleta szukają też w opisach części (`searchTextOf`); eksport – kolumna
  „Notatka”: notatka operacji jak jest, potem opisy części z kategorią części („Rozrywka i hobby: kabel HDMI”), bo
  „Kategoria” wymienia wszystkie części, a opisy tylko opisane; duplikaty – opis części liczy się do treści użytkownika
  (kopia z nim zostaje). Usunięcie przedostatniej części: opis ostatniej przechodzi do notatki operacji (jak jej tagi).
  Kolumny: `features/operations/columns.ts` – w localStorage `fi.operations.columns` zapisane ukryte (kolumna nowszej
  wersji widoczna, dopóki jej nie ukryć; ukryte nieznane tej wersji zostają w zapisie, „Przywróć domyślne” czyści
  wszystko), `columnsTemplate` – siatka z widocznych kolumn; kolumny tekstowe `minmax(0, …fr)` (kontrahent najmniej
  64 px), odstęp 6 px zamiast 8 px – dziewięć kolumn ma najmniejszą szerokość taką jak siedem przed 1.11.0 (nagłówek nie
  wchodzi pod panel szczegółów w oknie 1024 px – E2E). Ukrycie kolumny „Kontrahent” przy kolejności po kontrahencie
  wraca do kolejności po dacie (jej nagłówek był jedynym znakiem kolejności); „nowa operacja” w pierwszej widocznej
  kolumnie tekstowej (bez żadnej – data w akcencie). Tagi wiersza i eksportu jednym `tags.ts` `tagsText`, liczone tylko
  przy widocznej kolumnie.
- **T304** Zwrot domownika przypisany do zakupu (1.12.0, D91). Pieniądze bez zmian: wpłata spłaca najwyżej to, co osoba
  ma oddać, reszta to zaliczka albo przychód – osłony, depozyt, przychody i warstwy liczą się jak przed 1.12.0 (test
  porównuje flotę „od najstarszego” i „wskazane”). Zmienia się tylko to, który zakup jest oddany: `calc/household.ts`
  `repay` – od dnia `settings.household.assignFrom` (`assignsOn`; brak = jak dotąd, null = od początku) tylko zakupy, które
  operacja wskazuje (`covers` w kolejności wskazania – przypisany później bierze to, co zostało; `coversOpening` – dług
  salda na start rozliczeń, który nie ma operacji: osobne pole, bo `covers` przyjmuje tylko id operacji, a zmiana formatu
  wyczyściłaby wskazania w starszej wersji), całą kwotą wpłaty; spłacone ponad wskazane czeka na przypisanie
  (`MemberBalance.unassigned`, `owed` = otwarte zakupy − to), wpłata za zakup już spłacony czekającymi pieniędzmi zużywa je
  (najstarsze najpierw). `since` tylko przy długu. Stan każdego zakupu `HouseholdLedger.purchases` (`PurchaseState`:
  pożyczone, z zaliczki, oddane, którymi operacjami), `purchaseStatus`, `repaidMarks` (oznaczenia listy, pamięć po
  mapie). Dopasowanie `calc/repayments.ts`: `matchCovers` (jeden zakup o tej kwocie, suma wszystkich – najwyżej
  `MAX_COVERS` 500 jak schemat, jedyny zestaw 2–3 z ostatnich 40 zakupów z 90 dni), `matchReturn` (ten sam kontrahent),
  `proposeCovers` (każda osoba przelewu osobno), `linkRepayments` (nowe operacje po kolei – każda widzi wcześniejsze;
  tylko operacje domowników, reszta historii odfiltrowana raz) – import (`withRepayments` przed zapisem), szybki wpis i
  wybór osoby w edytorze (`sureCoversOf`). `withKind` zostawia wskazania przy wydatku (zwrot towaru). Dzień przejścia
  ustawiany raz na folder (dziś – `useHouseholdSinceSeed`), zmiana w Ustawieniach → Domownicy z „Cofnij”.
- **T305** Folder danych na telefonie (iA, IP0.1): `DataStore` komputera (`src/main/datastore/`) działa na telefonie bez
  zmian nad wirtualnym systemem plików w pamięci (`src/mobile/vfs/vfs.ts`, `Vfs`) utrwalanym w IndexedDB (`fi-phone`:
  `entries`, `folders`, `kv`; zapisy grupowane). Moduły Node podmienia build telefonu i projekt Vitest `mobile`
  (`scripts/mobile-aliases.mjs`: `node:fs` → `src/mobile/node/fs.ts`, `node:path`, `node:crypto` – SHA-1 i losowe bajty;
  `zlib` / `stream` – „nie działa na telefonie – kopie zapasowe robi komputer”). Każdy plik lustra ma numer zmiany
  (`dirty` – kolejka do wysłania) i metadane OneDrive (`id`, `eTag`, `cTag`); usunięcie pliku znanego na OneDrive
  zostawia nagrobek do wysłania, pliki tymczasowe zapisu atomowego nie są utrwalane ani wysyłane. Lustro to tylko
  `.json` folderu bez `backups/` i `.history/` (historia wersji i kopie zostają na komputerze; historia zmian zrobionych
  na telefonie jest tylko w telefonie) i bez folderów ukrytych poza `.presence/`. Telefon ma system plików bez rozróżniania
  wielkości liter jak OneDrive (`process.platform` = `ios` w buildzie). Bez sieci aplikacja startuje z lustra.
- **T306** Synchronizacja z OneDrive i logowanie (iA, IP0.1, IP0.5): Microsoft Graph – zmiany folderu przez `delta` po
  identyfikatorach (drzewo folderów zapamiętane, więc przeniesienia i zmiany nazw folderów dochodzą), strony delty zebrane
  przed zastosowaniem, 410 = pełna lista od nowa (pliki, których nie ma, usuwane z lustra), pobieranie przez
  `@microsoft.graph.downloadUrl` (bez nagłówka autoryzacji – adresy działają z CORS; wygasły adres pobierany od nowa),
  paczki po 50 i 8 naraz. Wysyłanie: PUT `items/{folder}:/{ścieżka}:/content` z `If-Match` (eTag wersji, którą zmiana
  zastępuje) albo `conflictBehavior=fail` dla nowego pliku, 404 = brakujące foldery tworzone i jeszcze raz, usunięcie z
  `If-Match`; 429 / 503 z `Retry-After`, 401 = jedno odnowienie tokenu. Konflikt (412 / 409 – plik zmienił się na
  OneDrive): wersja z OneDrive zostaje w lustrze i w folderze, wersja z telefonu idzie obok jako
  `<nazwa>-telefon-<czas>.json`, którą komputer pokazuje w Synchronizacji jako kopię konfliktu („zmiana z telefonu w tym
  samym czasie co na komputerze”, `guessConflictSource`) – wybór albo „Scal…” na komputerze; usunięcie odrzucone przez
  412 przywraca wersję z OneDrive. Plik obecności telefonu nadpisywany bez `If-Match`. Zmiany z OneDrive trafiają do
  magazynu w jego kolejce (`DataStore.applyExternal`: zapis do lustra i odświeżenie tych ścieżek pod blokadą – okno
  dostaje je jak zmiany z drugiego komputera, z pytaniem przy własnych niezapisanych edycjach). Harmonogram: przy otwarciu,
  co 30 s przy otwartej aplikacji, 1,5 s po zmianie, przy przejściu do tła (najpierw zapis zmian okna); bez sieci –
  ponowienia po 10 / 30 / 60 / 120 s. Logowanie: kod autoryzacji z PKCE dla klienta publicznego (`consumers`,
  przekierowanie `financialintel://auth`, zakresy `Files.ReadWrite offline_access User.Read`, aplikacja zarejestrowana
  przez użytkownika – D92); żądanie tokenu natywnym HTTP Capacitora (żądanie z WebView dostaje od Microsoft
  AADSTS9002326 – wymiana kodu z innego originu tylko dla SPA), Graph i pobieranie przez `fetch`. Token odświeżania w
  Preferences (pamięć aplikacji, nie pęk kluczy – bez wtyczki spoza Capacitora), token dostępu tylko w pamięci, odnawiany
  5 min przed końcem, jedno odnowienie naraz; odrzucony token odświeżania = stan „zaloguj ponownie” (przycisk w
  Ustawieniach telefonu – lustro i czekające zmiany zostają; zapamiętany `me.id` konta: inne konto jest odrzucane, bo
  folder i czekające zmiany są pierwszego), chwilowa awaria Microsoft (429, 5xx) i brak sieci nie wylogowują.
- **T307** Aplikacja telefonu (iA, IP0.3, IP1, IP2): renderer komputera bez zmian nad `window.fi` z
  `src/mobile/host/host.ts` (`PhoneHost` – to, co na komputerze robi proces główny: magazyn nad lustrem, zmiany po
  pokazaniu folderu, obecność telefonu w `.presence/` i „w użyciu” jak na PC – D86, ustawienia telefonu w Preferences);
  błędy przechodzą w formacie IPC Electrona (`errorMessage` okna zdejmuje przedrostek), funkcje tylko komputera
  (import, kopie, eksport, ICTTJ, aktualizacje, pliki) odpowiadają „To zrobisz na komputerze”. Szybki wpis to okno
  komputera (`QuickApp`) w arkuszu nad aplikacją – ten sam protokół `quick*` w jednym oknie. Telefon: menu na dole
  (Mostek, „+ Szybki wpis”, Telefon), pasek z okrętem, stanem synchronizacji i ukryciem kwot, panele w `CompactContext`
  (bez odłączania, powiększania, ukrywania i zmiany rozmiaru), Mostek w jednej kolumnie (`BridgePanels single` – bez
  dokowania, które zostaje na PC), ekran spoza telefonu mówi, że jest na komputerze, i prowadzi na Mostek. Build
  `vite.mobile.config.mts` (`out/mobile`, Safari 16, CSP: tylko własne pliki i https), E2E `tests/e2e-mobile/`
  (Playwright, profil iPhone 13, Chromium na Linuksie i WebKit na macOS, udawany OneDrive `tests/mobile/fakeGraph.ts` na
  lokalnym serwerze razem z aplikacją).
- **T308** Powiadomienia z wyprzedzeniem (iA, IP0.4): iOS nie uruchamia aplikacji w tle, więc przy każdym otwarciu i
  chwilę po każdej zmianie danych aplikacja oddaje systemowi plan na 7 dni (`src/shared/notifyPlan.ts`
  `plannedNotices`): odprawa poranna po ciszy nocnej, nie przed 7:00 (domyślna cisza kończy się o 5:00), raport wachty o
  jego godzinie (w ciszy nocnej – minutę przed nią, jak na PC; zrobiony dziś – nie dziś), dni z Radaru o 9:00 (opłaty,
  raty, boje, PIT-38, zwroty – wg przełączników telefonu), nic w ciszy nocnej ani w przeszłości, najwyżej 60 (iOS trzyma
  64); plan od nowa także co 10 minut przy otwartej aplikacji, przy powrocie do niej i po „Dziś bez wydatków”. Klucze
  odprawy i raportu są kluczami powiadomień okna i żadne nie przychodzi dwa razy: plan jest zapamiętany
  (`fi.phone.planned` – `keepPlanned`: minione zostają dwa dni, anulowane znikają, nieudany plan nie liczy na stary), a
  klucze należne w ciągu 2 minut trafiają do `fi.notify.sent` przed sprawdzeniem okna (`installPlannedDue` przed
  `initNotifier`); powiadomienie pokazane przez okno (odprawa przy otwarciu o 6:00) zdejmuje zaplanowane z tym kluczem i
  plan go już nie dodaje (`notify` z kluczem, `PhoneHost.wasShown`, dwa dni). Dotknięcie powiadomienia, które uruchomiło
  aplikację, czeka, aż okno zacznie słuchać; w 1.13.0 każde prowadzi na Mostek (pozostałe ekrany dochodzą w iB–iE).
- **T309** Wydanie na iPhone'a (iA, IP0.2): Capacitor 8 (Swift Package Manager, wtyczki App, Browser, Preferences,
  LocalNotifications), projekt `ios/` w repozytorium (`app.financialintel.ios`, iOS 16+, tylko pion, ciemny wygląd,
  schemat URL `financialintel`), ikona i ekran startowy z `resources/icon.png` (`scripts/make-ios-assets.py`). CI:
  job macOS `ios` (PR, gałąź domyślna, ręcznie – jak Windows): E2E telefonu w WebKit, build aplikacji z opcjonalnym
  identyfikatorem klienta ze zmiennej repozytorium `FI_CLIENT_ID` (inaczej wpisywany przy pierwszym uruchomieniu),
  `xcodebuild` bez podpisu → `Financial-Intel.ipa` (AltStore podpisuje ją Apple ID użytkownika), uruchomienie w
  symulatorze (build Debug wypisuje konsolę aplikacji – czeka na `FI_PHONE_BOOT_OK`). Job `ios-release` po wydaniu z jobu
  Windows dołącza do niego `.ipa`, źródło AltStore `altstore.json` (`scripts/altstore-source.mjs`) i dopisuje sumę `.ipa`
  do `SHA256SUMS.txt` (aktualizator na Windows bierze tylko swoje pliki; na chwilę podmiany sumy ma też `digest`
  GitHuba). Wydanie dla Windows nie czeka na macOS – czerwony job `ios` nie wstrzymuje aktualizacji komputerów, a
  kolejne wypchnięcie tej samej wersji dołącza brakującą `.ipa`. Źródło AltStore:
  `https://github.com/Clatir/FinancialIntel/releases/latest/download/altstore.json`. Instrukcja: `docs/iphone.md`.
- **T310** Wachta na telefonie (iB, IP3–IP7): dolne menu – Mostek, Operacje, „+ Wpis”, Meldunki (licznik meldunków
  telefonu), Więcej (Plan miesiąca, Radar, Telefon); kolumny ekranów komputera w trybie telefonu jedna pod drugą
  (`Columns` w `CompactContext`, kontekst w `components/compact.ts` – bez cyklu `Panel` ↔ `layout`). Operacje
  (`src/mobile/app/PhoneOperations.tsx`): lista kart na filtrze listy komputera (`useOperationsUi` – zapisany filtr tego
  telefonu jak na komputerze): wyszukiwanie, miesiąc (‹ ›, „cała historia”), konta, kategorie główne, oznaczenia, sumy;
  filtry ustawione inaczej (kwota, domownik, marka, tagi) działają i można je zdjąć; karta mówi to, co wiersz komputera
  (`features/operations/rowText.ts` `operationRowText` – wspólne: kategoria, wspólny zakup, pieniądze domownika, konta
  przelewu, kwota na koncie listy); nad listą raport wieczorny („Dziś bez wydatków”); dotknięcie – edytor komputera na
  cały ekran (wszystkie pola, „Historia”, usunięcie z „Cofnij”), „+ Nowa” – szkic porzucany bez zmiany; wyjście z
  Operacji zamyka operację (następna wizyta – lista). Zmiana zakładki zapisuje najpierw pole w trakcie pisania
  (`setPhoneTab` → `commitActiveField`: na iPhonie dotknięcie przycisku nie zabiera fokusu, więc żadne wyjście z pola
  go nie zapisze). Meldunki (`PhoneInbox.tsx`): bez kategorii, podwójna korekta („to nie powtórzenie”), anomalie („to w
  porządku”), wpłaty domownika do przypisania, zakupy do zwrotu, zwroty w drodze i salda – saldo z banku wpisane w
  meldunku (`useConfirmToday`: różnica pyta, czy dzisiejsze operacje są dopisane); pozostałe rodzaje policzone, „na
  komputerze”; duplikatów telefon nie szuka (`useInbox(0)`); meldunki liczone raz (`PhoneInboxWatcher` → sklep, licznik
  menu i ekran czytają go). Plan miesiąca i Radar: `MonthPage` / `RadarPage` z `preview` – tylko do odczytu niezależnie od
  folderu (także „Historia” – wersje bez „Przywróć”), miesiące i plan kampanii do przejrzenia (edycja – iC). Dotknięcie
  powiadomienia prowadzi do Operacji (wieczór, operacja czujnika), Planu miesiąca (przydział, koperty, debriefing),
  Radaru i Meldunków (potwierdzenie sald – tag `inbox` w `openTag`); reszta – Mostek (`phoneTapTag`).
- **T311** Dziennik i kurs na telefonie (iC, IP11–IP14). Operacje: „Zaznacz” – dotknięcie karty zaznacza zamiast
  otwierać, „wszystkie / żadna”, pod listą pasek zmian zaznaczonych komputera (`BulkBar` z `OperationsPage` – kategoria z
  zapamiętaniem dla importu, finansujący, konto / rodzaj / data z podglądem skutku i jednym „Cofnij”), zaznaczenie
  zdjęte przy wyjściu z listy; zapisane widoki (`ViewsBar`, wspólne z komputerami) w arkuszu filtrów; eksport widocznej
  listy (`ExportVisible`) – CSV i Excel przez udostępnianie iOS (Pliki, AirDrop, poczta): `PhoneHost.saveTextFile` /
  `saveXlsx` → `HostDeps.shareFile` → `platform.ts` `shareFile` (oficjalne wtyczki Capacitora: Filesystem – plik w
  `Directory.Cache/export/`, Share – arkusz udostępniania; zamknięty bez wyboru = `null`, bez błędu); Excel składany w
  oknie (`host/zip.ts` `storedZip` – ZIP bez kompresji z `crc32`, części z `shared/export/xlsx.ts` `xlsxParts`) – bez
  `yazl` i modułów Node; w przeglądarce testów plik trafia do `window.__FI_SHARED__`. Przelew obiema stronami – edytor
  komputera (od iB). Meldunki: także łupy, duplikaty (`PhoneDuplicates.tsx` – panel duplikatów ekranu importu pod trasą
  `import`; liczone chwilę po zmianie jak na komputerze, przycisk „Pokaż i scal”) i pary przelewów (`TransferPairs`,
  „Pokaż”, „zostaw tak”); dokowanie i ładownia – z iD, konflikty folderu – na komputerze. Plan miesiąca i Radar: ekrany
  komputera do edycji (podgląd z iB usunięty – bez `preview` i `HistoryButton readOnly`); w trybie telefonu
  (`CompactContext`) plan kampanii ze stałą szerokością miesięcy i przypiętą kolumną „pozycja” (przewijanie w bok), wiersz
  Radaru w dwóch liniach (dzień, nazwa, kwota; rodzaj, opis, osłony po zdarzeniu – wcześniej nazwa nie mieściła się
  wcale). „»” planu kampanii widoczny także w trakcie edycji komórki (`group-focus-within`), a `copyOnward` najpierw
  zapisuje pole w trakcie pisania (`commitActiveField`) i kopiuje wartość planu miesiąca – na iPhonie dotknięcie „»” nie
  zabiera fokusu. `Popover` (każde okno): panel przesunięty tak, żeby mieścił się w oknie (właściwość `translate` – łączy
  się z animacją `transform`; 8 px od krawędzi, szerokość najwyżej okno − 16 px). Źródło AltStore: opis wersji jako
  tekst bez złamań wierszy CHANGELOG (pojedyncze złamanie w akapicie i w pozycji listy = spacja). Wtyczki
  `@capacitor/filesystem` 8.1.4 i `@capacitor/share` 8.0.3 (`ios/App/CapApp-SPM/Package.swift`).
- **T312** Wcześniejsza wpłata finansująca późniejszy zakup (1.15.1, D94): `calc/household.ts` w `settleHousehold` śledzi
  w obrębie tej samej epoki rozliczeń przyszłe zakupy (`futureLeft`, `reservedBy`, `reserveFuture`). Wpłata z `covers`
  rezerwuje kwotę w `f.advance`, `st.deposit` i `st.earmarked` oraz `f.paidFor`. Zakup zużywa zarezerwowaną zaliczkę
  (`usedReserved`), zdejmując `st.earmarked`, i zapisuje wpłatę w `PurchaseState.by`. Zarezerwowana zaliczka jest chroniona
  przed niepowiązanymi zakupami pośrednimi. `calc/repayments.ts`: funkcja `choicesForRepayment` uwzględnia późniejsze otwarte
  zakupy oraz zakupy z nieprzypisanej zaliczki; `waitingForPurchase` udostępnia wcześniejsze wpłaty z wolną kwotą
  (`unassigned`, `income`, `freeAdvance`). `features/household/Repayments.tsx`: `PurchaseLine` oblicza oddaną kwotę z `p.by`
  (`paidAmount = sum(p.by) || p.paid`), poprawnie opisując sfinansowany wydatek. Niezmiennik sumy warstw floty
  (`layersSum(state) === state.total`) zachowany każdego dnia.
- **T313** Implementacja audytu funkcjonalnego PC (1.15.2, D95): schematy `coversOpeningMembers` w `transactionSchema`,
  `goalId` i `containerId` w pozycjach podzielonego paragonu (`splitSchema`), obsługa transferów celów i elastycznego podziału
  łupów (`fleet.ts`), korekta dokowania bez naruszania powiązanych transakcji ręcznych (`dock.ts`), wygaszanie ciszy nocnej
  dla wydatków planowych lub kontenerowych (`operations.ts`) oraz wznawianie wachty wieczornej (`reopenEvening`). Pełna zgodność typów.
- **T314** Folder danych znika w trakcie pracy (1.15.5, AP-1, AF-2, AF-42): zapis nigdy nie zakłada samego folderu danych –
  `writeFileAtomic(cel, dane, within)` / `mkdirWithin` robią brakujące katalogi tylko pod istniejącym korzeniem (rekordy,
  kopie konfliktu, `.history/`, `.presence/`, kopie ZIP w `backups/` – `writeZipFile(…, within)`, kopia tygodniowa
  `mkdirOne`); folder kopii ustawiony na komputerze gdzie indziej – jak dotąd. `within` jest obowiązkowy (`string | null`,
  `mkdirFor`; po przeglądzie): `null` tylko poza folderem danych (`config.json`, eksport w okienku zapisu, folder kopii
  gdzie indziej) – pominięte miejsce zapisu to błąd kompilacji, nie folder-widmo; `zipFolder` sam podaje swój korzeń, gdy
  ZIP leży w nim (kopia przed migracją – folder przeniesiony w trakcie otwarcia: otwarcie pada, nic nie powstaje). Przed każdą paczką zapisów `ensureWritable`
  sprawdza `fi.json` (`rootPresent`, jeden `stat`): brak → `FolderUnavailableError` (podklasa `ReadOnlyError`, komunikat
  `FOLDER_UNAVAILABLE_MESSAGE` w `shared/api.ts`), `available = false` i od razu zestaw zmian do okna
  (`DataStoreOptions.onStatus`); pusty folder założony w starym miejscu (bez `fi.json`) też jest niedostępny. Brak pliku
  wpisu przy braku korzenia to nigdy `RemovedOutsideError` („usunięty na innym komputerze”) – pamięć bez zmian; paczka
  (`saveRecords`, `deleteRecords`) przerwana w połowie – reszta z tym samym błędem, stan folderu w zestawie zmian paczki.
- **T315** Sprawdzanie folderu w spoczynku i powrót (1.15.5, AP-1): `checkFolder` w `main/index.ts` co `FI_FOLDER_CHECK_MS`
  (domyślnie 5 s) woła `DataStore.stale()` (stat `fi.json`; przy blokadzie zapisu – próba); różnica → pełne odświeżenie w
  `RefreshQueue`. Przejście ocenia każde odświeżenie (`folderSeen` po każdym odświeżeniu w kolejce, także nieudanym –
  `finally`; po przeglądzie): powrót zauważony najpierw przez obserwatora, obecność, fokus okna czy Synchronizację też
  daje obserwatora od nowa (`watchFolder`; `DataStore.regained` liczy powroty – tylko odświeżenia, które folder
  przeczytały, T334) i wpis w logu („folder danych niedostępny” / „znów dostępny”).
  Okno: przejście `available` false → true w `applyChange` → `resumeSaves` – wszystko, co czekało, zapisane od razu
  (`saveBatch` po kolekcjach; bez wpisów czekających na decyzję z drugiego komputera i wpisów nowszej wersji). W czasie
  niedostępności folder jest tylko do odczytu jak dotąd: nowe zmiany odrzucane z powodem (`UNAVAILABLE_NOTICE`), zapisane
  wcześniej w pamięci czekają; pytanie przy zamknięciu z błędem folderu – własna gałąź `unsavedQuestion`.
- **T316** Tryb tylko do odczytu z próby zapisu (1.15.5, AP-1, AF-14): przy otwarciu (przed migracją) i po powrocie folderu
  `writeProbe` – `access(fi.json, W_OK)` (na Windows atrybut „tylko do odczytu” pliku, bez ponawiania), potem `fi.json`
  otwarty do zapisu (`r+`) i zamknięty bez zapisu (brak prawa zapisu – uprawnienia, udział albo dysk tylko do odczytu);
  EPERM / EACCES / EROFS → `writeBlocked` (`FOLDER_NOT_WRITABLE_MESSAGE`) i `status.readOnly` – bez migracji i bez
  połowicznego startu kreatora. Po przeglądzie: otwarcie ponawiane (chwilowa blokada antywirusa albo OneDrive to nie
  tryb tylko do odczytu; przy otwarciu i powrocie kilka prób, w spoczynku jedna – T335), zamknięcie o niczym nie
  decyduje, a próba nie zakłada własnego pliku (wcześniej `.fi-zapis.tmp-…` w korzeniu przy każdym otwarciu – wpis
  w koszu online OneDrive, przy blokadzie usuwania plik zostawał). Zakładanie nowych plików (każdy zapis to plik
  tymczasowy i zamiana) sprawdza zapis obecności tego komputera w `.presence/` (`DataStoreOptions.presence` =
  `presenceKept.write` w `main/index.ts`; przegląd 2) – zapis, który otwarcie i tak robi (zaraz po nim `heartbeat(true)`),
  więc folder, w którym wolno zmienić `fi.json`, a nie wolno zakładać plików (rzadkie uprawnienia), jest tylko do odczytu
  z powodem i bez migracji, której nie da się dokończyć (wcześniej: bez banera, każdy zapis z własnym błędem, migracja
  przerywała otwarcie). Po przeglądzie 3: z zapisu obecności o trybie tylko do odczytu decyduje tylko odmowa założenia
  nowego pliku – katalogu `.presence/` albo pliku tymczasowego (EPERM / EACCES / EROFS w tym kroku naszego zapisu, po
  próbach jak `fi.json` – T335; nowej nazwy nikt nie trzyma). Po przeglądzie 4 krok zna sam zapis (`atomicStep` –
  `writeFileAtomic` znaczy błąd krokiem, który padł: katalog, plik tymczasowy, zapis, zamiana), nie pole `syscall` błędu
  (wcześniej `mkdir` / `open` z błędu: błąd bez `syscall` albo z innym dawał tylko wpis w logu, a zamiana zgłoszona jako
  `open` – tryb tylko do odczytu). Plik obecności, którego nie da się zastąpić (blokada dłuższa niż próby; atrybut „tylko
  do odczytu” po przywróceniu kopii zapis obecności zdejmuje sam – T337), i każdy inny błąd obecności to tylko wpis
  w logu („write probe: presence not written (step: …)”) – folder przyjmuje zapisy, obecność zapisze heartbeat (wcześniej
  taki jeden plik dawał tryb tylko do odczytu przy każdym otwarciu, bez wyjścia). Przyjęte: uprawnienia odbierające zakładanie plików tylko
  w `.presence/` (nie w reszcie folderu) dałyby tryb tylko do odczytu – OneDrive uprawnień katalogów nie przenosi.
  Otwarcie nieudane albo ustępujące nowszemu po próbie usuwa tę obecność (`openFolder`, `finally`), chyba że ten folder
  jest otwarty albo otwiera go nowsze otwarcie (przegląd 3: `PresenceKeeper` w `main/datastore/presence.ts` – folder
  otwarty i foldery otwarć w toku trzymają obecność; tak samo zamknięcie magazynu i heartbeat magazynu sprzed zmiany;
  wcześniej spóźnione usunięcie zdejmowało obecność zapisaną już przez próbę nowszego otwarcia tego folderu i drugi
  komputer do końca tego otwarcia, także w trakcie migracji, nie widział tego komputera). Po przeglądzie 4 każdy zapis
  i każde usunięcie obecności tego komputera idzie przez `PresenceKeeper` po kolei w danym folderze (`write` – próba
  i heartbeat, `clear`; inne foldery nie czekają), a usunięcie sprawdza trzymanie dopiero w swojej kolejce, tuż przed
  `rm` (wcześniej przy wywołaniu: usunięcie ustępującego otwarcia, puszczone bez czekania, mogło na wolnym OneDrive dojść
  po zapisie próby nowszego otwarcia tego folderu, które zaczęło się w międzyczasie – drugi komputer nie widział tego do
  następnego heartbeatu, w zasobniku do 5 min). Po przeglądzie N1 5: kolejka `PresenceKeeper` uruchamia tylko jego
  własne zapisy i usunięcia – obecność zapisuje sam (`write(folder, próby)`, `beat(folder)`; wersja i ostatni ruch w oknie
  z `content`), nigdy operacji wołającego, więc żaden zapis nie czeka w niej na siebie (wcześniej pilnował tego tylko
  komentarz: operacja wołająca kolejkę zakleszczyłaby folder); zamknięcie folderu (zmiana folderu, wyjście) czeka na
  usunięcie obecności najwyżej 5 s (`PRESENCE_CLEAR_MS`, `clearWithin`; wcześniej bez limitu za wszystkimi zapisami
  obecności folderu – wolny OneDrive wstrzymywał wyjście i otwarcie następnego folderu), potem usunięcie idzie dalej
  w swojej kolejce i sprawdza trzymanie w swojej kolei – obecność nowszego otwarcia zostaje. Po przeglądzie N2 wyjście
  z aplikacji czeka na usunięcie w limicie wyjścia (`clearAtClose` z `quitBy` – koniec `QUIT_DRAIN_MS` po zapisach,
  najmniej 5 s): proces kończy się zaraz potem, więc usunięcie „dalej w tle” nigdy się nie odbywało, plik zostawał,
  a drugi komputer brał ten za uruchomiony do 11 min, choć log mówił, że usunięcie trwa; nieskończone w limicie – log
  mówi, że plik obecności zostaje. Zmiana folderu – jak wyżej. Krok zapisu niesie sam błąd:
  `writeFileAtomic` odrzuca `AtomicWriteError { step, cause }` z kodem i komunikatem błędu fs, `atomicFailure` /
  `atomicStep` znajdują go także w błędzie opakowanym (`cause`) – wcześniej krok w `WeakMap` po obiekcie błędu i
  opakowanie go gubiło (folder naprawdę tylko do odczytu nierozpoznany). Telefon (lustro folderu) i testy bez
  `presence` – tylko `fi.json`.
  W spoczynku sprawdzane znowu, dopóki blokada trwa. Telefon: `constants` i `open(…, 'r+')` w `mobile/node/fs.ts`. Kreator:
  podpowiedź „Uruchom budżet” podaje powód folderu, nie brakujące kroki.
- **T317** „Zapisano.” dopiero po zapisie (1.15.5, AP-1, AF-39, AF-75, AF-41): szybki wpis czeka na swój zapis (`writeNow`,
  najwyżej 5 s); niezapisany → `QuickResult.pending` („Wpis przyjęty, ale jeszcze niezapisany (powód) – zapisze się sam”,
  okno zostaje 4 s); szkic wysłany ponownie – według stanu na dysku (`unsavedOf`). `QuickData.folder` wraca ze szkicem:
  szkic z listami innego folderu (otwartego w międzyczasie) odrzucony; w trakcie zmiany folderu `readOnly` z powodem
  (otwarte okno szybkiego wpisu dostaje go od razu – `switching` w subskrypcji `initQuickHost`, po przeglądzie).
  Ctrl+S / „Zapisz teraz” w folderze tylko do odczytu – powód zamiast „Zapisano.”. Ekran brakującego zapamiętanego
  folderu ponawia otwarcie co 30 s jak przy niedostępnym (`features/setup/retry.ts` `retriesBySelf`).
- **T318** Folder-widmo starszej wersji (1.15.5, AP-1): `ghostFolders` w `main/index.ts` – zapamiętane foldery danych
  (`dataDir`, `recentDirs`, bez otwartego) rodzaju 'partial' z plikami wpisów (`DataStore.recordFiles`) → meldunek
  „Folder danych” („Folder-widmo …: n plików wpisów bez fi.json…”, „Pokaż folder” – `showGhostFolder` otwiera tylko folder z
  ostatniej listy); szukane raz po pokazaniu folderu (`store/ghosts.ts`). Komunikat ekranu wyboru przy 'partial' wspomina
  folder-widmo. Bez automatycznego przenoszenia wpisów.
- **T319** Zmiana czekająca na „Zmień mimo to” i szkice (1.15.5, AP-8, AF-3, AF-11, SA.4): pytanie „Zmienić operację?” w
  `store/guard.ts` (`askGuard`, `answerGuard`, jedno na operację – nowsze wpisanie zastępuje), pokazywane przez
  `GuardDialog` okna (komputer i telefon), nie przez edytor – zostaje po opuszczeniu edytora; liczy się jako niezapisana
  zmiana (`FlushResult.asks`, `unsavedReport`, `saveFirst`, Ctrl+S, pytanie przy zamknięciu „Niezapisana zmiana
  operacji”); inny folder je czyści. Kreator: `startWizard` w trakcie tylko wraca (baner „Wróć do kreatora” z numerem
  kroku); odpowiedzi jako szkic w `localStorage` komputera (`fi.wizard.draft:<folder>`, `v: 1`, po jednym na folder) –
  wracają po restarcie, znikają po starcie budżetu i po „Przerwij kreator”. „Saldo w banku teraz” w Kontach – `useDraft`.
- **T320** Usunięta operacja a drugi format pliku (AP-2, AF-1; doprecyzowuje T39, T134, T234): usunięte operacje z banku
  zna import z opisem – `shared/import/deleted.ts` `deletedBankRows` (z wersji usuniętych `.history/`): klucze wierszy
  (`bank.key` **i** `altKeys` – wiersz drugiego formatu zapamiętany przy B5) oraz wiersze dopasowywane bez klucza
  (`DeletedRow`): nierozliczone (B96, jak dotąd) i zaksięgowane z formatem pliku (`bank.source`, starsze – głos importu
  po `importedAt`, liczony z operacji w budżecie i usuniętych). Zaksięgowana usunięta zatrzymuje tylko wiersz **drugiego**
  formatu miarą B5 (ta sama kwota, ±3 dni, podobna nazwa, dzień objęty plikiem) – w swoim formacie wiersz ma jej klucz.
  Pary od najbliższej, każda usunięta i każdy wiersz raz; wiersz już w budżecie w formacie pliku (po kluczu) zabiera swoją
  usuniętą – kopia usunięta przy podwójnym imporcie sprzed 1.4.2 nie ukrywa innego zakupu tego sklepu. Usunięte przez
  import (zniknięte nierozliczone, kopie z innego konta – T321; znak `byImport` w historii – T331, wcześniejsze – paczka
  `imports/…removed`) to nie usunięcie użytkownika: tylko ich klucze. Wiersz ma status `deleted` z `other` („usunięta z historii rachunku” w podglądzie); „importuj mimo
  to” – jak przy T39.
- **T321** Ten sam rachunek na dwóch kontach budżetu (AP-2, AF-9): przejście B5 obejmuje też konta, na które trafiał numer
  rachunku pliku (oba numery znane i równe – inaczej dwa rachunki nigdy się nie mieszają, T166): wiersz drugiego formatu
  na innym koncie = `elsewhere` z `other`, domyślnie **nie** przenoszony (miara, nie klucz wiersza); przeniesiony – klucz
  swojego formatu na tym koncie, klucz wiersza pliku w `altKeys`. Import naprawczy: wiersz znaleziony na innym koncie po
  kluczu (B35), którego operacja jest tu w drugim formacie, to `known` z kopią (`RowCopy`) – „usuń duplikat” zamiast
  „przenieś” (`ImportChoices.removeCopies`): zaznaczony, gdy kopia przyszła tam z importu i nie ma innej decyzji
  (`conflicting`); nigdy, gdy zadokowana (`ClassifyContext.docked`), spłacana wpłatą domownika (`covers`) albo tylko do
  odczytu. Usunięta kopia oddaje operacji tutaj kategorię i notatki (`takeUserData`), a gdy operacja tutaj nic nie
  wskazuje, też to, co spłaca (`covers`, dług startowy, `repaid` – przegląd N1; także panel duplikatów) – przy tej samej
  decyzji albo pieniądzach tych samych domowników (T333); kopia, której spłacanych zakupów operacja tutaj nie przejmie, nie
  jest zaznaczona („kopia spłaca inne zakupy niż operacja tutaj”, `coversOtherwise`; T333). Usunięta jest w paczce importu („Cofnij import” ją przywraca), licznik `copies`. Wspólne „jedna operacja i jej kopie” (`userContent`, `conflicting`,
  `mergeDuplicate`, `takeUserData`) przeniesione z `duplicates.ts` do `shared/import/copies.ts` (bez cyklu importów).
- **T322** Konto importu po numerze rachunku (AP-2, IM sp. 2): plik otwiera się na koncie, na które trafiał jego numer
  (`accountForNumber`: otwarte konta z tym numerem – z kilku to z importem mBanku, potem wybrane wcześniej); numer nieznany
  albo plik bez numeru – konto wybrane wcześniej, inaczej pierwsze z importem mBanku. Ostrzeżenie o innym rachunku (F4)
  bez zmian.
- **T323** Klucze bez zmiany widocznej (AP-2, AF-28, AF-63): rozliczenie nierozliczonej zachowuje klucz jej wiersza
  w `altKeys` (starsza lista po rozliczeniu zna wiersz – nic drugi raz; operacje rozliczone przed 1.15.5 klucza nie mają –
  siatką zostaje panel duplikatów). Import, który tylko zapamiętuje klucze wierszy (`keysOnly` – różnica wyłącznie
  w `altKeys`), zapisuje je, ale bez kopii przed importem i bez paczki do cofnięcia (jak N13); panel wyniku nie pokazuje
  pustej ścieżki kopii.
- **T324** Meldunek „Wróciły po usunięciu” (AP-2, AF-1 – dane sprzed 1.15.5, bez migracji): operacja, którą zrobił import
  z jej wiersza (T330), zaksięgowana w innym formacie niż usunięta, to samo konto i kwota, ±3 dni, podobna nazwa, zaimportowana po usunięciu importem, którego
  dni (pierwsza i ostatnia operacja) obejmują dzień usuniętej (`returnedOf`; pary od najbliższej). Jeden meldunek na
  operację (rodzaj `returned`, po „Możliwych duplikatach”): „Usuń” – jak w Operacjach (z dokowaniami, „Cofnij”), „Pokaż”,
  „zostaw” – klucz `back:<id>` w `settings.import.notDuplicates` (z „Cofnij”); wiersz przywrócony świadomie („importuj
  mimo to” przy `deleted` z `other`) dostaje ten klucz sam. Usunięte czytane z historii 10 s po otwarciu folderu (gdy jest
  po co – T332), od razu na ekranie Meldunków i przy każdym pliku importu (`features/import/returned.ts`); telefon liczy je
  w „Na komputerze”. „zostaw” w folderze tylko do odczytu – odmowa bez komunikatu o sukcesie. Po przeglądzie N1 5
  Ustawienia → Import („Pary oznaczone „to nie duplikat”: N”, „pokazuj znowu”) liczą i zapominają tylko pary panelu
  duplikatów (`isDuplicatePairKey` w `shared/import/duplicates.ts` – klucz `row:…` albo id pary): klucze `back:<id>`,
  a także `correction:` (B129), `transfer:` i `transfer-lone:` (F10) zostają – wcześniej liczone jako pary, a „pokazuj
  znowu” przywracało meldunki operacji zostawionych i przywróconych świadomie oraz przelewów „zostaw tak”. Po przeglądzie
  N2 para panelu rozpoznana po tym, co panel zapisuje (`row:…` albo co najmniej dwa id połączone `|`), nie po kluczu bez
  dwukropka; przedrostki innych meldunków w rejestrze `REPORT_KEY_PREFIXES` (nowy meldunek dopisuje tam swój) – goły id
  przyszłego meldunku nie jest już parą. Zapisane klucze bez zmian.
- **T325** Rozpoznanie przed regułą innego rodzaju (AP-6, AF-26; doprecyzowuje T167 / N14 i wyjątek domownika z 1.3.0):
  reguła dopasowana po nazwie (marka, cała nazwa, „zawiera”, próg kwoty, słowo w nazwie) ustępuje temu, co aplikacja
  rozpoznaje sama (`ruleGivesWay`, `Recognized` w `classify.ts`) – otwartej pożyczce z Radaru udzielonej nadawcy do dnia
  przelewu (każda reguła poza regułą pożyczki; pożyczka istnieje od dnia udzielenia – przelew sprzed niego nigdy nie jest
  jej zwrotem: z regułą zostaje regułą, bez reguły zwykły wpływ (B34 – tylko od tego dnia), dawna reguła pożyczki
  proponuje pożyczkę bez rekordu; `loanFor`, ten sam w audycie – przegląd N1, N1 2), pieniądzom domownika (każda poza regułą wpływu z osobą i przelewem własnym) i XTB (każda
  poza regułą XTB i przelewem własnym – portfel XTB). Zostaje regułą: słowo kluczowe z tytułu (o tej płatności – „ZA
  PIZZĘ” od pożyczkobiorcy), reguła tego samego rodzaju (dawna reguła pożyczki / XTB – propozycja, N14), przelew własny
  (rozpoznanie domownika i XTB tylko, gdy bank nie mówi „przelew własny”). PIT-38 nie ma rozpoznania po nazwie – chroni
  go tylko decyzja zbiorcza (T326). Pożyczka zamknięta – reguła decyduje jak dotąd. Bez migracji: stare operacje
  zapisane regułą wskazuje audyt reguł (T326).
- **T326** Decyzja zbiorcza i reguły po AP-6 (AF-26, AF-62, AF-64; doprecyzowuje T90): „Decyzja dla zaznaczonych” nie
  zmienia grupy ani operacji, która teraz (własna decyzja, tematu albo propozycja) jest pożyczką, PIT-38, XTB albo
  pieniędzmi domownika, gdy decyzja jest innego rodzaju (`bulkKeeps`): ta sama pożyczka (bez rekordu – dowolna z Radaru),
  ten sam domownik – tak; reszta liczona jako „nie pasuje” z powodem w komunikacie. „+ domownik” tylko przy wpływie
  przelewem od osoby spoza listy z decyzją „wpływ (przychód)” – nigdy przy przelewie własnym (nazwy posiadacza), XTB,
  zwrocie pożyczki ani pieniądzach domownika (`offersNewMember`). Audyt reguł: reguła innego rodzaju niż pożyczka, która
  złapała wpływ od osoby z pożyczką z Radaru udzieloną do dnia wpływu i otwartą teraz (`loanFor` – ta, której import
  ustępuje dziś; zamknięta od tamtej pory – reguła zostaje, bez zgłoszenia, przegląd N1 2), zapisany jako rodzaj reguły – „N do poprawy” w „niespójne” (licznik razem z innymi), z listą operacji do otwarcia;
  słowo z tytułu nie (zostaje regułą – `ruleGivesWay`, przegląd N1);
  „bez trafień” = jego licznik (`inAuditView`, bez reguł pożyczki, PIT-38 i XTB).
- **T327** „+ w tym za X” w wierszu importu (AP-7, AF-27; D81): wiersz bez własnej decyzji pokazuje swoją część
  rozkładu grupy (`RowShares`); zmiana robi z tego własną decyzję wiersza, która zostaje w trakcie wpisu – także linia
  0 zł (porównanie z linią 0 zł, nie `sameChoice`, które linie 0 zł pomija – `rowSharesChoice`); do decyzji grupy wraca
  „jak grupa” albo usunięcie wszystkich linii, gdy grupa nie ma swoich. Nowa linia (wiersz, grupa, temat) startuje od
  tego, co X ma oddać – po zakupach pliku, po własnych wpłatach X w pliku i po częściach X w innych wierszach – najwyżej
  tyle, ile zostało w pieniądzach wiersza albo grupy (`rowStart`, `decisionStart`); przycisk mówi „(ma oddać … zł)”.
  Temat, który pokazuje wspólną decyzję swoich marek bez linii z kwotą (N78), liczy start nowej linii z ich wierszy
  (`themeSharesFrom`; przegląd N1), a linia wpisana tam to decyzja tematu (razem dla X, T328); linie marek z kwotą
  zostają w markach – T336. Własna część wiersza zostaje wpisana jak wpisana (także ponad dług – świadomie, za ten
  przelew).
- **T328** „w tym za X” grupy i tematu (AP-7, AF-27; D81): kwota decyzji wspólnej dla kilku wpłat to razem dla X, nie
  na każdą wpłatę – rozkładana po kolei od najstarszej (każda wpłata najwyżej swoją kwotą), a wszystkie spłaty X z grup
  i tematów pliku razem najwyżej to, co X ma oddać, pomniejszone o własne części wierszy i o własne wpłaty X w pliku,
  które spłacają (D80: najpierw, bez względu na dzień; wpłata X, której grupa albo temat daje części innym, liczy się
  cała, dopóki jej części nie są znane – po kolei; przegląd N1) (`rowShares`). „Ma oddać” =
  dług z księgi teraz plus części X zakupów, które ten import tworzy (zwrot towaru odejmuje), pomniejszone o jego zaliczkę
  (`owedWithFile`); część zaliczki / przychodu (`inflowKind` inny niż spłata) – bez tego limitu. Podgląd mówi przy linii
  jednej decyzji – grupy, tematu z własną decyzją, tematu jednej marki (`lineSpreads`) – z których wpłat poszła i dlaczego
  mniej niż wpisane („tyle X ma oddać” / „tyle zostało we wpłatach”, „X nie ma nic do oddania”); linii kilku decyzji
  razem nie składa (T336); import liczy to samo (`runImport` → `buildImport({ owed })`). Bez migracji: importy
  z „w tym za” w grupie kilku wpłat sprzed 1.15.5 mają zdublowane części – do poprawy w Operacjach.
- **T329** Pewne dopasowanie przy podziale na osoby (AP-7, D91 b – D99; DM sp. 1–2): w edytorze Operacji dopisana albo
  zmieniona część osoby („+ także za…”, „podziel na osoby”) wiąże sama pewny zakup tej osoby, gdy jej część nie wskazuje
  jeszcze żadnego (to samo, co edytor proponował jako „Pasuje: …” – `moreSureCovers`, `repaymentSharesByMember`); część
  usunięta zdejmuje wskazane zakupy tej osoby (`keptCovers`). Import i szybki wpis wiązały już każdą osobę osobno
  (`linkRepayments`). Pewne jest też wpłata co najmniej równa wszystkim otwartym zakupom osoby (do 500) – spłaca wszystkie
  (`matchCovers`; reszta jak dotąd: zaliczka albo przychód według osoby), zamiast „rozliczony” przy zakupach „do oddania”.
- **T330** „Wróciły po usunięciu” tylko dla kopii, którą zrobił import (przegląd N1; doprecyzowuje T324): kandydat to
  wyłącznie operacja utworzona przez import razem z jej wierszem i bez innego wiersza od tamtej pory (`madeByItsImport`:
  zaksięgowana, `createdAt` = `bank.importedAt`). Ręcznie wpisana połączona z wierszem (import – „połącz”, panel
  duplikatów – „scal”) i nierozliczona rozliczona późniejszym plikiem mają w `bank` czas i format tamtego pliku, ale to
  operacje użytkownika – nigdy meldunek (wcześniej „Usuń” mogło skasować jedyną prawdziwą kopię). „Usuń” sprawdza to
  jeszcze raz przy kliknięciu (inaczej komunikat, operacja zostaje). W razie wątpliwości bez meldunku – siatką zostaje panel
  duplikatów.
- **T331** Usunięcie przez sam import w historii (przegląd N1; doprecyzowuje T320, T321): nierozliczone, których bank już
  nie pokazuje, i kopie z innego konta (AF-9) import usuwa z powodem 'import' (`deleteRecords(…, { reason: 'import' })`):
  wersja w `.history/` ze znakiem `byImport: true`, plik dalej `_delete_` – starsza wersja aplikacji dalej trzyma klucze
  wiersza poza importem. `deletedBankRows` bierze z takich tylko klucze, niezależnie od tego, czy paczka importu jest
  jeszcze wśród 10 ostatnich (wcześniej po rotacji paczek liczyły się jako usunięcia użytkownika); usunięte przez import
  przed 1.15.5 – po paczkach, jak dotąd. „Cofnij” po „Cofnij import” usuwa przywrócone przez cofnięcie tak samo – z powodem
  'import' (`redoImport`, przegląd N1 2). Synchronizacja → Usunięte wpisy: „usunięty przez import”. Addytywnie, bez
  `SCHEMA_VERSION`.
- **T332** Koszt meldunku „Wróciły po usunięciu” (przegląd N1; doprecyzowuje T324): operacja wraca tylko z importem po
  usunięciu, więc usunięte czytane 10 s po otwarciu folderu tylko wtedy, gdy ostatnie sprawdzenie tego komputera coś
  zgłosiło albo od niego zmienił się którykolwiek import folderu (`settings.import.lastImport` wszystkich kont i dziennik
  importów `settings.import.log`, także z drugiego komputera – porównane, czy są takie same, nigdy „później niż”: zegar
  drugiego komputera może się spóźniać, przegląd N1 2; dziennik ma klucz na każdy import i scalenie `fi.json` zachowuje
  klucze obu komputerów, a ostatni import konta – tylko jeden czas, przegląd N1 3). Stan w `localStorage` komputera
  (`fi.returned.checked:<folder>` – importy folderu, z którymi nie było nic do zgłoszenia, `importsMark`; brak albo
  starsza postać – czytaj; nieudany odczyt historii go kasuje). Import na tym komputerze czyta usunięte sam; gdy importy
  folderu do jego zapisu są takie jak przy tym odczycie, sprawdzenie bierze importy folderu po zapisie
  (`checkedWithImport` – odczytane, nigdy dopisane tutaj; przegląd N1 3: czas tego komputera wpisany przy koncie zakrywał
  import drugiego komputera na tym koncie scalony pod tym czasem), inaczej czytane przy następnym otwarciu. Ekran
  Meldunków i import czytają jak dotąd. `returnedOf` przy każdej zmianie operacji ogląda tylko operacje kwoty usuniętej,
  dni i format liczy tylko dla importów kandydatów.
- **T333** Kopia z innego konta a zakupy, które spłaca (przegląd N1 2; doprecyzowuje T321): usuwana kopia (AF-9) nigdy po
  cichu nie zabiera spłaty zakupów domownika (D91). Operacja tutaj, która nic nie wskazuje, przejmuje to, co kopia spłaca
  (`covers`, dług startowy, `repaid`), przy tej samej decyzji albo przy innej, gdy jej pieniądze są spłatą każdego
  domownika, którego spłacają pieniądze kopii (`takesCovers` – np. ta sama wpłata Mamy z częścią „w tym za Tata”; także
  panel duplikatów; po przeglądzie 2 N2 pieniądze kopii spłacają według planu księgi – `planOf`, także jawna zaliczka albo
  przychód, które wskazują zakupy (AP-4, T350): wcześniej taka kopia 1.15.3–1.15.5 „nikogo nie spłacała”, nie była
  zaznaczona, a zakup po usunięciu był znów do oddania). Gdy nie przejmie – wskazuje inne zakupy (`coversOtherwise`), ma
  inną decyzję bez pieniędzy tych osób (zwykły wpływ) albo jej pieniądze nie spłacają ich tak, jak pieniądze kopii (spłatę
  kopii – ich przychód albo zaliczka tutaj, które spłaciłyby je tylko wbrew temu, co mówią; jawną zaliczkę kopii ze
  wskazanymi – spłata albo ta sama zaliczka tutaj wystarczy) – kopia nie jest zaznaczona,
  a podgląd mówi „po usunięciu spłacane przez nią zakupy będą znów do oddania” (`RowCopy.dropsCovers`, `copyNotes` –
  zaznaczona czy nie; przegląd N1 3: wcześniej „usunięta – …” przy kopii, której import nie usuwa); zaznaczona mimo to –
  operacja tutaj zostaje ze swoją decyzją, te zakupy znów do oddania (jak przy `otherCovers`). Kopia, której pieniądze
  nikogo nie spłacają, nic nie gubi. Podpis planu (B38, `planSignature`) obejmuje przy kopii też to, czy jest zaznaczona
  domyślnie, ma inną decyzję i czy gubi zakupy – zmiana między podglądem a importem zatrzymuje import („sprawdź podgląd”).
- **T334** Powrót folderu dopiero po jego przeczytaniu (przegląd 2 AP-1; doprecyzowuje T315): odświeżenie, które znalazło
  `fi.json`, ale folderu nie przeczytało (EBUSY – OneDrive dopiero sprowadza pliki), zostawia go niedostępnym (`available`
  z powrotem false w `refreshInQueue`) – sprawdzanie w spoczynku widzi różnicę i za kilka sekund próbuje znowu;
  `regained` podbija dopiero odświeżenie, które folder przeczytało, i to ono mówi oknu „dostępny”, a main obserwuje folder
  od nowa. Błąd już po przeczytaniu (próba zapisu, przepisanie pliku po migracji) powrotu nie cofa – `folderSeen`
  w `finally` kolejki i tak obserwuje folder od nowa. Wcześniej: `regained` podbite, odświeżenie padało przed
  `folderSeen`, a następne zastawało podbitą już liczbę – zostawał stary obserwator (zmiany z drugiego komputera dopiero
  co 5 min), okno nie wiedziało o powrocie.
- **T335** Ile prób w próbie zapisu (przegląd 2 AP-1; doprecyzowuje T316): `fi.json` otwierany do zapisu przy otwarciu
  folderu i przy jego powrocie najwyżej 4 razy (`PROBE_ATTEMPTS`, ok. 0,1 s czekania), w spoczynku (`stale()` co 5 s) i
  przy odświeżeniu w kolejce, dopóki blokada trwa – raz. Wcześniej `withRetry` 8 razy (EPERM / EACCES są w nim
  chwilowe): w folderze naprawdę tylko do odczytu ok. 1,4 s przy otwarciu, co 5 s w spoczynku i przy każdym odświeżeniu
  w kolejce magazynu (zapisy czekały). Blokada dłuższa niż próby przy otwarciu daje baner na kilka sekund – zdejmuje go
  następne sprawdzenie w spoczynku. Po przeglądzie 3 tyle samo prób ma każdy krok zapisu obecności w próbie
  (`writeFileAtomic(…, attempts)`: katalog, plik tymczasowy, zamiana): przy otwarciu i powrocie ok. 0,1 s na krok,
  w spoczynku i w kolejce jedna próba bez czekania. Wcześniej plik tymczasowy raz (jeden chwilowy EPERM na `.presence/`
  dawał tryb tylko do odczytu), a zamiana zawsze 8 razy (ok. 1,4 s co 5 s w spoczynku i w kolejce magazynu). Zwykłe
  zapisy bez zmian: katalog i plik tymczasowy raz, zamiana 8 razy. Po przeglądzie 4 naprawa pliku obecności tylko do
  odczytu (T337) to jeden `access`, `chmod` i drugi zapis z tymi samymi próbami – tylko gdy plik naprawdę nie ma prawa
  zapisu; plik trzymany nie dostaje drugiego zapisu (czas jak dotąd).
- **T336** Temat z jednakową decyzją marek z „w tym za” (przegląd N1 4; doprecyzowuje T235 – N78, T327, T328): gdy
  kilka marek tematu ma tę samą decyzję z liniami „w tym za” z kwotą (`themeShows` 'brands'), wiersz tematu pokazuje ich
  decyzję bez edytora linii – „w tym za – ustawione w markach”; linie, kwoty i uwagi rozkładu są przy każdej marce (jej
  klucz, `lineSpreads`). Zmiana w temacie (np. cel wpłaty) trafia do decyzji każdej marki jako jej własna, a linie marki
  zostają jak wpisane (także 0 zł); inny rodzaj zdejmuje linie w każdej marce, jak ta zmiana w marce (`chooseThemeRow`).
  Nigdy jedna decyzja tematu z kwotą policzoną z marek: kwota tematu jest dla wszystkich jego wierszy razem (T328), kwota
  marki – dla jej wierszy, więc żadna jedna kwota nie jest tym, co wpisała każda marka (przegląd N1 2: kwota jednej marki
  – suma o połowę mniejsza; N1 3: kwota razy liczba marek – X dostawał pieniądze, których nikt za niego nie wysłał; N1 4:
  to, co marki dają teraz – zmiana obok, np. kategorii, zapisywała kwotę obciętą do długu, a gdy dług potem rósł, X
  dostawał mniej, niż marki wpisały, albo nic). Jedna marka albo marki bez linii z kwotą – jak dotąd: zmiana w temacie to
  decyzja tematu (te same wiersze i kwoty). Wiersz tematu nie czyta rozkładu (`themeCommon` – decyzja pierwszej marki,
  bez sumowania), uwagi przy linii zawsze z jednej decyzji – kilku kluczy razem nikt nie składa. Po przeglądzie N1 5
  księgowanie decyzji grupy (B97 – własna po przyjętej podpowiedzi zapamiętana, pytanie „zaliczka czy przychód?” nowego
  domownika, przyjęta podpowiedź, propozycja słowa D78) jest w jednym miejscu (`groupsDecided` w
  `features/import/state.ts`) dla decyzji grupy, zbiorczej, tematu nad markami ('same'), marek z liniami ('brands') i
  „jak temat”; grupa wracająca do tematu traci też pytanie domownika i propozycję słowa (wcześniej „jak temat” po
  „+ domownik” zostawiał pytanie – plakietka i temat „do zrobienia”).
- **T337** Własny plik obecności, którego nie da się zastąpić (przegląd 4 AP-1; doprecyzowuje T316): zamiana
  `.presence/<komputer>.json` odmówiona (EPERM / EACCES w kroku zamiany – `atomicStep`), a plik bez prawa zapisu
  (`access(…, W_OK)`; na Windows atrybut „tylko do odczytu”, np. po przywróceniu kopii) → `writePresence` oddaje mu
  prawo zapisu (`chmod` z bitem zapisu właściciela, na Windows zdejmuje atrybut) i zapisuje raz jeszcze – zamiana
  zostaje atomowa, plik nie znika ani na chwilę. Plik trzymany (blokada antywirusa albo OneDrive) zostaje, jak jest –
  minie sama, ponawia następny heartbeat. Błąd zapisu obecności w heartbeacie nie jest połykany
  (`PresenceKeeper.beat`): wpis w logu, gdy zaczyna się nie udawać w danym folderze (z błędem), i gdy znów się udaje –
  nie przy każdej próbie (co minutę, w zasobniku co 5 min; tygodnie w zasobniku wypchnęłyby resztę z logu 1 MB).
  Seria kończy się bez wpisu, gdy folder zamknięto – obecność z niego usunięta albo heartbeat pisze w innym folderze:
  błąd w nim po powrocie to nowa seria z wpisem (przegląd N1 5; wcześniej jeden znacznik dla wszystkich folderów – po
  powrocie z B błąd w A bez wpisu, a potem mylące „presence written again”).
  Wcześniej plik tylko do odczytu zostawał na zawsze ze starym `lastSeen` (próba i heartbeat tylko odnotowywały albo
  połykały błąd) – drugi komputer po 11 min uznawał ten za niedziałający i oba robiły zapisy w tle naraz. Bez komunikatu
  w oknie: przyczynę trwałą naprawia sam zapis, chwilowa mija; zostaje wpis w logu.
- **T340** Przeniesienie środków celu w swojej chwili (1.15.6, AP-3, AF-4 K – MG.8, MG.10; **zastępuje „na koniec dnia”
  z T129**): wpis `transfers` {at, to, amount} silnik liczy w chwili `at` wśród zdarzeń jej dnia warszawskiego – przed
  pierwszym zdarzeniem dnia (w kolejności silnika), które przyszło do FI później niż przeniesienie (`cameIn`: utworzenie
  dokowania – dokowania pary liczonej według puli: utworzenie jej operacji, T363 –, inaczej operacji, nie wcześniej niż
  początek jej dnia; decyzja o łupach – `decidedAt`; druga strona
  przelewu – jej utworzenie), zawsze po początku dnia (start, przełom miesiąca, termin łupów); gdy tego dnia nic
  później nie przyszło – po ostatnim zdarzeniu dnia, przed następnym dniem. Przenosi `min(kwota, stan celu)`; czego cel
  w tej chwili silnika jeszcze nie ma (wpływ sprzed przeniesienia, który kolejność dnia liczy później – operacje bez
  godziny idą przed operacjami z godziną), przenosi na koniec dnia, nigdy więcej, niż cel ma. Skutek: wydatek z celu
  wpisany po przeniesieniu płaci z celu tyle, ile pokazuje ekran (T131), dostawa tego dnia zaimportowana albo zadokowana
  po przeniesieniu widzi cel po nim i dopełnia go tylko do jego kwoty (D13, spec „każdy do swojej kwoty”). Granica:
  operacja z dnia wcześniejszego liczy się w swoim dniu (kolejność dni) – przeniesienie z późniejszego dnia nie zmienia
  jej podziału. „Przenieś środki” ostrzega (bez blokady), gdy cel docelowy jest już pełny albo przeniesienie przekroczy
  to, czego mu brakuje (`overTarget`, przycisk „tylko brakujące”); cel bez kwoty (cel ICTTJ bez ceny – N46) bez
  ostrzeżenia. Rozważone i odrzucone: stały klucz przeniesienia wśród operacji (godzina albo utworzenie) – operacje
  z godziną i bez niej mają w dniu inne porządki, a zadokowana później dostawa ma chwilę dokowania, nie operacji. Bez
  migracji (stany liczone): dni z przeniesieniem i wydatkiem z celu albo dostawą tego samego dnia przeliczą się inaczej
  (notatka wydania); zamrożone dni gry bez zmian.
- **T341** Dostawa do zadokowania według puli wpisu (1.15.6, AP-12, AF-46, AF-48 – DO.5, DO sp. 1, MG sp. 1, PR sp. 2;
  D99 pkt 2; **zastępuje zdanie T163 o silniku**): para wpisu ICTTJ z operacją banku jeszcze niezadokowana (lista dostaw
  `deliveries` – stan „do zadokowania” z wpisem i operacją, bez dokowania; także para innej kwoty – B22, liczy się kwota
  banku – i wpływ wpisany na Portfelu XTB – B69; bez wpisu pominiętego, sprzed startu, czekającego na import,
  zadokowanego i wpływu z XTB bez wpisu) trafia do silnika jako `FleetInput.pendingPairs` (operacja → pula i dzień
  wpisu, `pendingPairsOf`; okno liczy je z migawki ICTTJ tego komputera tymi samymi danymi co panel Dokowanie –
  `store/fleet.ts` `pendingPairsFor`, mapa ta sama, póki treść ta sama; po przeglądzie N2 z tej samej listy co panel –
  jedna pamięć `store/deliveries.ts`, jedno przejście po operacjach) i liczy się od razu tak, jak jej dokowanie z tą
  pulą bez zmienionego podziału: Cele – prosto do celów (najpierw cele z prognozy ICTTJ; miesiąc celu bez ceny – dzień
  wpisu, N46), Podatek – rezerwa na PIT-38 poza budżetem i bez przychodu (`taxOfDockings` z parami), zwrot z puli
  Podatek – z rezerwy, bez firewalla (T65), pozostałe pule – kolejnością dokowania. Chwila pieniędzy dla celów –
  utworzenie operacji (T128), także po „Zadokuj” (`countedFrom`, T363), więc „Zadokuj” bez zmienionego podziału niczego
  nie przesuwa; dokowanie operacji decyduje nad parą (podział z okna). Gra ocenia dni tym samym wejściem (`gameInputOf`,
  klucz pamięci `engineParts`); dzień z parą dalej czeka na dokowanie najwyżej 7 dni (T163) i zamarza bez fałszywego
  naruszenia „dopłata wbrew firewallowi”. Granica: komputer bez odczytu ICTTJ (i telefon) nie zna puli niezadokowanego
  wpisu – liczy parę jak dotąd zwykłą kolejnością, aż do dokowania (pula jest wtedy w rekordzie dokowania); komputery
  czytające ten sam folder ICTTJ liczą to samo. Bez migracji (jedyne nowe pole – `countedFrom` dokowania, T363);
  zamrożonych dni gry z takim naruszeniem sprzed 1.15.6 nie da się poprawić.
- **T342** „Do zadokowania” na ekranach (1.15.6, AP-12; MG sp. 1, PR sp. 2, DO sp. 4): silnik zlicza pary liczone
  według puli wpisu (`FleetState.toDock` – ile, wpływ i wypływ liczone według puli – wpływ wpisany na Portfelu XTB bez
  części domownika, B69, i bez tego, co jego część spłaty pożyczki oddała osłonom, D100 – nadwyżka ponad dług dokuje
  z resztą (przegląd 2 N2: wcześniej „wpływ” liczył też część pożyczki, o tyle więcej, niż dokuje silnik) –, część wciąż
  w celach; zdarzenie dziennika z `pending`). Część w celach (przegląd N2 5):
  pieniądze pary wychodzą z celu ostatnie (wydatek z celu i przeniesienie biorą najpierw jego inne pieniądze),
  przeniesienie do innego celu zabiera je ze sobą, do osłon – wychodzą z celów; nigdy więcej, niż cele mają (wcześniej
  wszystko, co para włożyła – „w celach 400 zł (w tym do zadokowania 1 000 zł)”). Stan okrętu na Mostku – wiersz „Do
  zadokowania · N wpisów ICTTJ – już w warstwach według puli wpisu” z kwotą wpływu i wypływu (dymek: jak liczone i że
  „Zadokuj” potwierdza albo zmienia podział); „ostatnia dostawa (data, do zadokowania) – dokąd poszła?” i w rozbiciu
  „Dostawa do zadokowania (według puli wpisu ICTTJ)” – także wpływ wpisany na Portfelu XTB (B69; wcześniej pominięty –
  brany tylko rodzaj XTB), część domownika osobno („Domownicy – spłata i zaliczka”, nie w osłonach), część spłaty
  pożyczki też („Spłata pożyczki (do osłon)” – przegląd 2 N2; wcześniej w „Osłony”, jakby z puli); Mapa gwiezdna –
  „w celach … (w tym do zadokowania X zł)”; okno dokowania – „na stan warstw z dnia wpływu (data)” przy wpływie sprzed
  dziś (DO sp. 4) i „Do zadokowania: te pieniądze już są w warstwach według puli wpisu – „Zadokuj” potwierdzi ten
  podział.” (prawda także po zmianie celów – T363).
- **T345** Opłata okresowa zapłacona przed startem (AP-5, AF-12, KR.16; stosuje T135 także przed startem, T45 / T220 bez
  zmian): połączona z kontenerem płatność sprzed startu budżetu nie przechodzi przez przebieg (pieniądze wyszły przed
  saldem otwarcia), ale zamyka swój cykl tak samo jak płatność w przebiegu – `paidBeforeStart` przed przebiegiem silnika
  (`paidCycleOf`: miesiąc terminu, przy cyklu ≥ 3 także miesiąc przed terminem, gdy poprzedni zamknięty; płatność w życiu
  opłaty – `activeIn`; części paragonu jak w przebiegu, tylko wydatek – od 1.15.7 `paymentsIndex`, także z celu i „do
  zwrotu”, T393).
  Przed startem opłata jest śledzona od pierwszej widzianej płatności (przegląd N2 4): cykl przed nią zamknięty (nie
  śledzony – zapłata w miesiącu przed terminem jest wcześniejszą następnego), późniejszy – tylko zapłacony; spóźniona
  zapłata zamyka poprzedni cykl (T135), nigdy następny (wcześniej każdy cykl sprzed startu był zamknięty: luty zapłacony
  28.04 przy starcie 5.05 zamykał maj – bez odkładki, a płatność za maj z energii z alarmem „za mało w zbiorniku”). W
  praktyce to płatności z miesiąca startu (od jego 1. dnia łączy je kreator), przy cyklu ≥ 3 też z miesiąca przed nim,
  gdy były połączone wcześniej.
  Zapłacony cykl nie ma rat: miesiąc startu nie odkłada opłaty drugi raz (energia = pensja pomniejszona według T45 minus
  raty innych zbiorników), zbiornik zbiera na następny termin od miesiąca po zapłaconym cyklu, ma `paidDue` – odprawa
  i Radar pokazują następny termin (bez „Asteroida … dziś”), Ładownia „zapłacone”. Rata zbiornika – jedna funkcja silnika,
  kreatora i planu (T346): `tankWant` (zapłacony cykl 0, inaczej `sinkingInstallment`). Kreator (krok 4 „Odkładki w tym
  miesiącu”, krok 6 „do planu”) liczy przez `startTanks` z płatnościami tą samą regułą co silnik i Ładownia
  (`startPaidDays` – `paymentsIndex`, T393; przegląd N2 3: wcześniej kreator brał indeks Ładowni, a silnik nie liczył
  płatności z celu ani „do zwrotu” – kreator 0 zł, silnik cała rata): kontenera – połączonych, propozycji – tego
  odbiorcy od 1. dnia miesiąca przed miesiącem startu (T379; połączy je start), z kwotami – cykle regułą Ładowni
  (`paidBeforeStart` → `paidDuesOf`, T393; scalenie N2 z N3); opłata poza życiem w miesiącu startu – bez raty, jak
  w silniku. Notka kroku 4, gdy odkładki miesiąca są niższe niż później przez cykl zapłacony: „… – opłaty zapłacone
  przed startem nie odkładają się drugi raz; potem ok. …” (zamiast „zbiorniki nadrabiają do terminów opłat”). Płatność
  z dnia startu jest w przebiegu jak dotąd. Bez migracji: warstwy liczone z rekordów – pierwszy miesiąc przeliczy się sam
  (energia wyższa o opłatę odkładaną drugi raz, zbiornik niższy); zamrożone dni gry zostają.
- **T346** Plan miesiąca = silnik (AP-11, AF-44 / LA.8 = C17, AF-52 / C20 – D99 pkt 9, W5; doprecyzowuje T29, F15):
  miesiąc po bieżącym liczy `monthAhead` od stanu silnika teraz – zbiorniki (kwoty, `paidDue`) i cele (kwoty) – miesiąc
  po miesiącu regułą silnika: opłata z terminem w danym miesiącu, jeszcze niezapłacona, schodzi ze zbiornika w tym
  miesiącu (bieżący – gdy `paidDue` jej nie zamknął); na przełomie miesiąca pensja z planu w mocy daje zbiornikom
  `tankWant` (opłata dodana w trakcie cyklu nadrabia do terminu – 225 zł zamiast 75 zł), w kolejności kontenerów do
  wyczerpania pensji, potem celom z terminem według priorytetu `goalInstallment` od kwoty po wcześniejszych ratach
  („Kurs przechwycenia” stały, nie rosnący; przy założeniu pełnych osłon i kadłuba 1. dnia – podpis jak dotąd). Pensja
  przyjęta w całości (pensji częściowej z pustych osłon plan nie przewiduje). Bez pensji (0 albo brak planu – C20):
  nic nie pobrane, cele bez rat, następne miesiące nadrabiają. Podział pensji: przy odkładce pobrane i „wymagana”
  (`required` – rata według T29, gdy pensja dała mniej), pod nimi żółta notka „Brak pensji: odkładki nie są pobierane –
  zbiorniki będą za planem o X” albo „Pensja nie wystarcza na odkładki: X zamiast Y – …” (`split-tanks-short`).
  Bieżący miesiąc z silnika: pobrane – dziennik, wymagana – `FleetState.tanks[].want` (rata zbiornika z przełomu
  miesiąca, liczona także bez pensji; brak – silnik nie liczył tego miesiąca). „Rozdzielone” liczy pobrane. Miesiące
  minione bez zmian (dziennik, bez „wymagana”). Bez nowego alarmu silnika na Mostku i w odprawie – C20 dotyczy planu.
- **T347** Kontener raty pożyczki z kwotami harmonogramu (AP-11, AF-51 / PR.9; zmienia T72 „kwota pierwszej raty”):
  `installmentAmounts` – `amount` = rata ostatniego miesiąca, wcześniejsze miesiące w historii kwot (`past`, F9 –
  `amountIn`), każda do swojego miesiąca (100 zł w 3: 33,33 zł do grudnia, 33,34 zł w styczniu); kontener dodany
  w trakcie spłaty (`ensureLoanContainer`) – z tego, co zostało z rat. Ładownia pokazuje kwotę i część miesięczną
  bieżącego miesiąca (`amountIn`, `monthlyWeight` z miesiącem), masa ładunku i Plan – miesiąca, więc Ładownia, Plan
  i Radar mówią to samo. Istniejące kontenery bez zmian (grosz w ostatnim miesiącu – bez migracji). Addytywnie (pole
  `past` już jest), bez `SCHEMA_VERSION`. Po przeglądzie N2: „Kwota” zmieniona w Ładowni liczy się od tego miesiąca
  także przy historii sięgającej dalej (`pastAfterChange` kończy ją przed tym miesiącem, poprzedni zostaje przy swojej
  racie – wcześniej historia zostawała, a zmiana działała dopiero po ostatnim jej wpisie); kreator startu liczy Ładownię
  pierwszego miesiąca kwotą tego miesiąca (`amountIn`), nie ostatniej raty. „Termin … – kwota” i „Zapłacone (…)”
  w Ładowni kontenera raty nie dotyczą (`cargoStatuses` pomija kontenery pożyczki – bez zmian).
- **T350** Jeden plan części wpłaty domownika i naprawa zapisanych „zaliczek” przy odczycie (AP-4, AF-8 K, MG sp. 6; D99 S4):
  `incomeShares` mówi, czyje są pieniądze, `inflowPlanOf` – co robią: `debt` (spłata długu – wskazane, inaczej jak
  `assignFrom`; reszta wg `advance`), `named` (jawny niezależny przychód albo zaliczka na przyszłość, które mimo to wskazują
  zakupy – `covers`, dług startowy: spłacają tylko wskazane, także późniejsze jako rezerwacja D94, nigdy najstarsze, nic nie
  czeka na przypisanie; reszta – ich przychód / zaliczka), `none` (jawny rodzaj bez wskazanych – omija dług, jak 1.15.3).
  Zapisane `inflowKind: 'advance'` z wskazanym zakupem (opcja „reszta jako zaliczka” 1.15.3–1.15.5 i wskazanie z wersji
  sprzed 1.15.3) spłacają go deterministycznie, bez przepisywania rekordów – każdy komputer liczy to samo; `inflowKind:
  'income'` ze wskazanym tak samo (ten sam sprzeczny zapis starszej wersji: wskazanie zakupu = ta wpłata go spłaca).
  Po przeglądzie 2 N2 plan części czyta jedno `planOf`: wskazane zakupy są jawnego rodzaju (`named`) tylko wtedy, gdy ta
  osoba nie ma w tej samej operacji części „spłata” – inaczej należą do niej, a część jawna omija dług (zaliczka rozbita
  przez „Spłać” na „spłatę” i zaliczkę – T352: wskazany później zakup, np. „Przypisz” z meldunku, spłaciłaby też
  zaliczka). `repaymentShares` bez zmian – edytor nie proponuje jawnym rodzajom nowych zakupów; spłacający w kopiach
  (`repayersOf`, `copies.ts`) jak księga (`planOf` – także jawny rodzaj ze wskazanymi; spłaty kopii nie zastąpi jawny
  rodzaj operacji tutaj – T333). Addytywnie, bez `SCHEMA_VERSION`.
  Uwaga edytora wpłaty „poza wskazanymi wcześniej zakupami: te spłaca” – jak księga (`namesFor`):
  wskazany zakup albo dług startowy tej osoby, przy `coversOpeningMembers` – tylko wskazanych (`namesPurchases`; przegląd
  N2 2.10: przedtem zaliczka A z `coversOpeningMembers` [B] mówiła, że spłaca).
- **T351** „reszta jako zaliczka” w imporcie = spłata, reszta do depozytu (AP-4, AF-8, IM.23, IM sp. 4): opcja
  `household:<osoba>:advance` daje `inflowKind: 'repay'` i `advance: true` (wcześniej `inflowKind: 'advance'` – reguła
  uczyła się „całość jako zaliczka”); jawne rodzaje to osobne opcje `:all-income` i `:all-advance`; `optionOf`
  (`memberMoneyOf`) rozróżnia wszystkie cztery. Jedna nazwa wyboru w imporcie (`MEMBER_MONEY_TEXT`: „spłata, reszta jako
  przychód / zaliczka”, „niezależny przychód (bez spłaty)”, „zaliczka na przyszłość (bez spłaty)”) – lista, temat, podgląd,
  tekst reguły; przełącznik „spłata / niezależny przychód / zaliczka” obok listy usunięty. Jawny rodzaj przy długu osoby –
  uwaga w imporcie (`skipsDebtText`). Reguła „spłata” (`'repay'` albo brak) bierze resztę z ustawienia osoby (D80 b; od
  1.15.3 dawała zawsze przychód) – reguła reszty nie zapamiętuje, więc jej edytor pokazuje tylko resztę z ustawienia osoby
  (`restNotOfRule`, `choiceOfRule`). Na „zaliczka czy przychód?” odpowiada tylko wybór „spłata” (`inflowVotes`).
  Po scaleniu z T336 (N2): zmiana w liście między wyborami tej samej osoby (cel wpłaty i reszta – dawniej przełącznik
  obok listy) zostawia linie „w tym za” i części pożyczki jak wpisane (`listChoice`) – także w temacie marek, w każdej
  marce; inny rodzaj albo inna osoba – bez linii (`choiceFor`, jak dotąd).
- **T352** Meldunek „Zaliczki przy długu” (AP-4, naprawa danych): silnik zbiera `HouseholdLedger.skipped` – części
  `inflowKind: 'advance'`, które przy długu osoby nic nie spłaciły ani nie zarezerwowały (od ostatniego startu sald);
  meldunek na osobę, dopóki ma oddać (`skippedDebtsOf`) i tylko o tym, co z tamtego długu jest nadal do oddania przez nią
  (przegląd 2 N2 – `SkippedDebt.open`): najmniej z części, długu wtedy minus to, co osoba spłaciła po niej, jej wolnej
  zaliczki od tej chwili w najniższym punkcie i długu teraz, po kolei jej takich wpłat (wcześniejsza pierwsza); dług
  spłacony później inną wpłatą albo zaliczka zużyta na późniejsze zakupy – nic (wcześniej: zaliczka 100 zł przy długu
  100 zł, potem spłata 100 zł, zakup 150 zł – „ma oddać 50 zł. Spłacić?”, a „Spłać” spłacała dług z dnia zaliczki, spłata
  stawała się przychodem 100 zł, zakup cały do oddania: dług 50 → 150 zł). Gdy spłaci mniej, niż mogłyby wpłaty i dług,
  meldunek mówi ile („… – ma oddać 150,00 zł; ta wpłata spłaci z tego 50,00 zł. Spłacić?”). „Spłać” to jawna akcja
  z „Cofnij” (`repayingAdvancesOf`, po kolei, każda wobec księgi ze zmienionymi wcześniejszymi) i spłaca tylko to: część,
  która spłaci wszystko, co mogła wtedy – „spłata, reszta jako zaliczka” (`repayingAdvance`); inaczej linia „spłata” tej
  kwoty tej osoby, reszta zostaje jawną zaliczką (wskazane zakupy są wtedy części „spłata” – T350); pewne zakupy wskazane
  jak w imporcie (`linkRepayments`) tylko, gdy osoba nic nie spłaciła po tej wpłacie (inaczej mogłyby być zakupami
  późniejszej spłaty) – reszta czeka na przypisanie (D91 a); „Cofnij” przywraca tylko wpisy niezmienione od tamtej pory.
  „zostaw” (wpłaty z meldunku) – klucz
  `advanceKept:<operacja>:<osoba>` w `settings.import.notDuplicates` (z „Cofnij”); kolejna taka wpłata – pyta znowu (jawna
  zaliczka wolno omijać dług – D99 S4, meldunek tylko pyta). Klucze AP-4 nie są parami „to nie duplikat”
  (`isDuplicatePairKey`).
- **T353** Reguły z „zaliczką na przyszłość” do przeglądu (AP-4): audyt reguł (`review`) – reguły wpłaty domownika
  z `inflowKind: 'advance'`, poza słowami kluczowymi z Operacji (tam „zaliczka” obok „spłata zakupów” była wyborem
  jawnym), w „niespójne” po jednej, z „do przeglądu”: „Zmień na spłatę” (`repayingRule` – reguła „spłata”, reszta
  z ustawienia osoby; `editRule` z „Cofnij”) albo „zostaw zaliczkę na przyszłość” (klucz `advanceRule:<reguła>`). Do tego
  czasu import z taką regułą pokazuje jej jawną nazwę i uwagę o długu. Bez migracji reguł. Audyt czyta z
  `notDuplicates` tylko te klucze (`advanceRulesKept` – tekst, raz na mapę): inne „zostaw” i „to nie duplikat” nie liczą
  audytu wszystkich operacji od nowa (przegląd N2 2.14).
- **T354** Saldo osoby w obie strony (AF-16, AP-4): Mostek, Radar, Ustawienia → Domownicy i edytor wpłaty pokazują naraz
  „ma oddać” i „zaliczka” (`balanceText`), gdy osoba ma oba (jawna zaliczka może omijać dług – D99 S4; rezerwacja D94) –
  depozyt domowników to suma tego, co widać przy osobach.
- **T355** Spłata pożyczki częścią wpłaty – zapis i silnik (D100 (2); doprecyzowuje T70, T350): część dowolnego wpływu
  (`kind: 'income'`) spłacająca pożyczkę udzieloną to linia podziału z `loanId` bez domownika (`Split.loanId`,
  `memberId: null`) – pieniądze pożyczki, kimkolwiek jest nadawca; spłata całą wpłatą zostaje operacją rodzaju
  „Pożyczka” z `loanId` (import „Zwrot pożyczki – X”, Radar „spłata otrzymana”) – bez zmian. `incomeShares` daje linię
  jako część z `loanId` (ucięta kwotą wpłaty w kolejności linii, jak części domowników); księga domowników jej nie czyta
  (`repaymentShares`, `repayers` pomijają ją jawnie), reszta wpłaty jak dotąd – spłata domownika, depozyt albo przychód.
  Jedno czytanie spłat pożyczki – `loanParts` / `forEachLoanOperation` (stan pożyczki, wartość netto F24, filtr Operacji
  `loanIdsOf`); silnik (`fleet.ts` `repayLoanParts`): do osłon do wysokości długu (kwota pożyczki − spłacone, spłaty
  sprzed startu też – jak spłata całością), nadwyżka dokuje jako przychód z resztą wpłaty (T70). Ile każdej spłaty idzie
  na dług, liczy jedno `loanBacksOf` (`calc/loans.ts`): po kolei operacji przez całą historię do dziś – także spłaty
  w saldzie otwarcia konta po starcie budżetu (nie w przebiegu, ale spłacone; przegląd 2 N2: wcześniej tylko sprzed
  startu, więc późniejsza spłata wracała do osłon cała zamiast w części jako nadwyżka) – silnik i statystyki czytają tę
  samą liczbę. Linia pożyczki nieznanej albo wziętej – przychód (tak czyta ją starsza wersja). Statystyki przychodów
  (przegląd 2 N2, AF-5 – stosuje T70; wcześniej spłata pożyczki nigdy nie była przychodem, a linia każdej pożyczki była
  odejmowana): spłata pożyczki udzielonej do wysokości długu nie jest przychodem, całością ani częścią; nadwyżka ponad dług
  (odsetki) jest – jak dokuje silnik, także sprzed startu (historia); linia pożyczki nieznanej albo wziętej – przychód, jak
  w silniku; kontekst bez silnika (`plainIncomeContext` – domyślny raportów) bez podanych pożyczek nie zna długu: linia
  pożyczki nie jest wtedy przychodem (przegląd 3 N2 – wcześniej domyślnie liczona jako przychód); tagi (F17): to nie zwrot
  pieniędzy na wyprawie. Lista
  Operacji mówi „spłata pożyczki: X”; pożyczki z taką linią nie da się usunąć (linia stałaby się przychodem) – tylko
  zamknąć. Kopia z innego konta: linia pożyczki należy do decyzji (`copies.ts` – inna decyzja niż bez niej, operacja bez
  decyzji ją przejmuje). Addytywnie, bez `SCHEMA_VERSION`: starsza wersja czyta linię jako „mój przychód” (dokuje,
  pożyczka u niej zostaje otwarta).
- **T356** Kto zapłacił (D100 (2)): `LoanState.payments` – każda spłata pożyczki udzielonej (całością i częścią) z nadawcą
  operacji (`memberId` wpłaty domownika, inaczej kontrahent); `loanPayers` – po osobie z sumą, w kolejności pierwszej
  wpłaty: domownik po imieniu (jego wpłata albo jego nazwa w banku – `memberOf`), reszta po nazwie z operacji. Wiersz
  pożyczki na Radarze: „kto zapłacił: Mama 200,00 zł · EWA KOWALSKA 250,00 zł”, gdy zapłacił ktoś inny niż
  pożyczkobiorca (pożyczkobiorca – wszystkie słowa kontrahenta pożyczki w nazwie nadawcy, jak `loanFor`, wspólne `nameIn`);
  same spłaty pożyczkobiorcy – bez tej linii (mówi to „oddane … z …”). Po przeglądzie 2 N2 pożyczkobiorcy jest też spłata
  bez nadawcy (własna „Spłata” Radaru kopiuje kontrahenta pożyczki – pusty, gdy go nie ma), a przy pożyczce bez
  kontrahenta – jej własne spłaty (rodzaj „Pożyczka”, np. „Zwrot pożyczki” z banku: nikogo nie da się od nich odróżnić),
  część wpłaty – nadawcy (wcześniej każda pożyczka bez kontrahenta miała „kto zapłacił: bez nazwy …”); jego spłata bez
  nazwy – po kontrahencie pożyczki, inaczej „pożyczkobiorca”.
- **T357** Spłata pożyczki częścią w imporcie (D100 (2); doprecyzowuje T327, T328): linia „w tym spłata pożyczki” decyzji
  wpływu – pieniędzy domownika albo zwykłego przychodu (`SharePart.loanId`, `memberId` '') – w wierszu, grupie i temacie.
  W `rowShares` pożyczka stoi za domownika pod kluczem `loan:<id>` (`loanKey`, porównania linii po `shareWho`): jej dług
  to kwota otwarta teraz (silnik – `owedWithFile(…, loans)`, `sharesView(…, fleet.loans)` wszędzie tak samo), jej
  „własne pieniądze” w pliku – wiersze spłaty całością tej pożyczki. Własna linia wiersza – jak wpisana (nadwyżka to
  przychód, T70); linia grupy i tematu – razem dla pożyczki, po kolei od najstarszej wpłaty, nigdy ponad dług pomniejszony
  o spłaty całością z pliku i własne linie wierszy; pożyczka zamknięta – bez części. Nowa linia startuje od tego, co
  pożyczka ma jeszcze do spłaty, najwyżej to, co zostało we wpłatach – zawsze pożyczki jeszcze nienazwanej w tej decyzji
  (`loanToName`; wszystkie nazwane – bez przycisku, przegląd N2 2.11). Wiersz wpływu bez linii przy otwartej pożyczce
  pokazuje tylko „+ w tym spłata pożyczki” i czyta rozkład pliku dopiero przy kliknięciu (`rowPartsOf` 'add',
  `RowLoanPart`; przegląd N2 2.13 – setki wierszy pensji). Decyzja zbiorcza nie zmienia decyzji z częścią
  pożyczki (AP-6, `bulkKeeps` – tylko spłata całością tej samej pożyczki), „+ domownik” przy niej się nie pojawia, słowo
  kluczowe z niej się nie uczy. Spłata całością – jak dotąd („Zwrot pożyczki – X (Radar)”, każda otwarta pożyczka przy
  każdym wpływie). W temacie marek z liniami ('brands', T336) linie pożyczki jak linie domowników: zostają w markach
  (wiersz tematu: „w tym spłata pożyczki – ustawiona w markach”, `linesInBrands`), uwagi przy każdej marce z jej klucza
  (`lineSpreads` – dług pożyczki pod `loanKey`), nic nie sumowane.
- **T358** Reguła importu ze spłatą pożyczki (D100 (2); dla pożyczki z Radaru zmienia N14 / T98, doprecyzowuje T325):
  reguła może nazwać pożyczkę udzieloną – `loanId` przy regule rodzaju „Pożyczka” (cała wpłata) albo `loanId` +
  `loanAmount` przy regule wpływu (ta część każdej wpłaty, reszta jak mówi reguła). Działa tylko, gdy pożyczka jest
  otwarta i udzielona do dnia wiersza (`ruleLoanFor` – warunki `loanFor`); inaczej reguła spłaty całością ustępuje (jak
  bez reguły), a część reguły odpada. Część z reguły to propozycja wiersza: liczona dla każdego wiersza osobno, nigdy
  ponad dług (po kolei z innymi częściami pliku) – także w decyzji grupy albo tematu, która ją zostawia (linia z `each`:
  zmiana w liście w obrębie tej samej osoby – `listChoice`; uwaga przy linii „z każdej wpłaty … zł”; przegląd N2 2.2:
  przedtem np. „reszta jako zaliczka” robiła z 200 zł każdej z 3 wpłat 200 zł razem); zmieniona przy grupie (kwota albo
  pożyczka linii) staje się decyzją grupy (razem dla grupy – T328). Reguła uczy się części tylko jako kwoty każdej wpłaty
  – T368.
  Reguła z częścią pożyczki pożyczkobiorcy nie ustępuje rozpoznaniu tej pożyczki (czynsz i rata w jednym przelewie),
  reguła spłaty całością nie ustępuje pieniądzom domownika (użytkownik powiedział, że jego pieniądze spłacają pożyczkę);
  dawna reguła pożyczki bez `loanId` – jak dotąd (propozycja, ustępuje domownikowi). Uczy się tylko na życzenie:
  „zapamiętaj” przy decyzji ze spłatą pożyczki (całością albo częścią) wybranej w miejsce innej zaczyna wyłączone
  (`remembersByDefault`, także decyzja zbiorcza), a decyzja bez spłaty pożyczki wybrana w miejsce takiej wraca do tego,
  co użytkownik miał przed wyborem pożyczki (`rememberKept`, przegląd N2 3.1: jego własne „nie” zostaje), bez tego – do
  domyślnego włączonego (przegląd N2 2.9: „nie” było pożyczki, nie użytkownika). Edytor reguły w Ustawieniach oferuje dla wpływów „Zwrot pożyczki – X”
  otwartych pożyczek i jedną część pożyczki (części domowników reguła nie trzyma – nie pokazane). Audyt reguł bez zmian
  (reguły pożyczki poza „bez trafień” i „Zastosuj do historii”). Addytywnie: starsza wersja czyta regułę pożyczki jako
  propozycję sprzed 1.5.1, części nie widzi. „zapamiętaj” liczy jedno księgowanie decyzji grup (`groupsDecided`, T336):
  decyzja grupy, zbiorcza (każda grupa według tego, co pokazywała) i zmiana w temacie marek.
- **T359** Szybki wpis i edytor Operacji (D100 (2)): w szybkim wpisie przy wpływie „Spłata pożyczki” – otwarta pożyczka
  udzielona z listy (`QuickData.loans` z tym, co zostało) i kwota (pusta = to, co pożyczka ma do spłaty, najwyżej reszta
  wpłaty po częściach domowników; wyczyszczone pole wraca do niej – `typedLoan`, przegląd N2 2.12); zapis – linia pożyczki wpływu, także na całą kwotę (wpłata zostaje wpływem z nadawcą –
  domownikiem albo nazwą, więc „kto zapłacił” go zna); okno odmawia, gdy części przekraczają kwotę albo pożyczka została
  zamknięta lub usunięta w międzyczasie (lista okna starsza – jak przy domownikach, B125). Edytor wpływu: „+ spłata
  pożyczki” (linia z pierwszą otwartą pożyczką jeszcze nienazwaną – `loanToName`; wszystkie nazwane – bez przycisku, przegląd
  N2 2.11: druga linia tej samej pożyczki, każda porównana z całym długiem, ukrywała nadwyżkę; kwota – to, co ma do
  spłaty, najwyżej reszta), pożyczki w liście „czyja
  część” obok domowników, przy linii „do spłaty … zł” i nadwyżka jako przychód (dług bez tej operacji – `openWithout`).
- **T360** „Wycofaj dokowanie” (AP-9, AF-7 / MO.29 / DO.7; realizuje D95 N-PC-2, uzupełnia B15, B17, B69): przycisk
  w oknie zadokowanej dostawy (`docking-undock`) i „wycofaj” w jej wierszu na Mostku (`docking-row-undock`, obok
  przycisku wiersza, nie w nim). Zabiera (`calc/undock.ts` `undockingOf`): dokowanie dostawy i nadmiarowe dokowania
  tego samego wpisu ICTTJ (B17 – inaczej dostawa dalej byłaby zadokowana) oraz operacje Portfela XTB zrobione przez
  dokowanie (`madeByDocking`: rodzaj XTB, bez wiersza banku, id `walletOperationId` wpisu, a sprzed B17 – ten sam
  `createdAt` co dokowanie). Zostają: operacja z banku, wpływ wpisany ręcznie na Portfelu XTB (B69 – zostaje jako
  wypłata XTB i paruje się z wpisem znowu; dawnej kategorii nie odtwarzamy – „Cofnij” dokowania jej nie zna po 6 s)
  i operacja XTB z edytora. Dostawa wraca do „do zadokowania” (para z banku, Portfel XTB) albo „czeka na import”;
  okno się zamyka, toast z „Cofnij” (8 s) dodaje z powrotem te same rekordy (pominięte, gdy w międzyczasie zadokowano
  ponownie – te same id, a po przeglądzie N2 także inne dokowanie tego wpisu albo tej operacji: dokowanie bez stałego id –
  wpływ z XTB bez wpisu, sprzed B17 – dodawało się obok nowego, dwa rekordy na jedną operację). Rekord nowszej wersji (B67) – odmowa w całości, bez wycofania po połowie. Folder ICTTJ tylko
  czytany. Zamrożone dni gry bez zmian (jak przy edycji operacji). Bez zmian formatu.
- **T361** Usuwanie kategorii (AP-9, AF-37 / US.6; realizuje D95 N-PC-7): „usuń” przy kategorii głównej i ikona kosza
  przy podkategorii (Ustawienia → Kategorie); kategoria główna znika razem z podkategoriami. Tylko gdy nic jej nie używa
  (`calc/categoryUse.ts` `categoryUses`, na kategorię z podkategoriami): operacje (także szkice) i części paragonów,
  plany miesięcy (limit koperty – także 0 zł, łupy w kopercie, pokrycie z / do koperty), reguły importu, kontenery,
  boje, zapisane widoki Operacji (filtr kategorii), zamrożone dni gry (naruszenie koperty). Szablony szybkiego wpisu
  powstają z operacji – są w nich. W użyciu: odmowa z toastem „… jest w użyciu (2 operacje, 1 reguła importu) –
  usunąć można tylko nieużywaną; zarchiwizuj ją…” i akcją „Archiwizuj”; systemowej („Gotówka”) – nigdy. „Cofnij”
  (8 s) wstawia kategorie na ich miejsca w liście. Paczki importu (`imports/`) i historia `.history/` nie są
  sprawdzane: wersja przywrócona stamtąd z usuniętą kategorią pokazuje „(usunięta kategoria)” (`categoryIndex.label`),
  jak zmiana z drugiego komputera sprzed synchronizacji. Seed (`settings.seeded`) jej nie przywraca. Bez zmian formatu.
  Po przeglądzie N2 w użyciu także w decyzjach otwartego pliku importu (motywy, grupy, wiersze – „1 decyzja otwartego
  importu”): wcześniej usuwała się, a import zapisywał operacje z kategorią spoza drzewa.
- **T362** Zmiana rodzaju a cel i Ładownia (N-PC-4 z D95 – w 1.15.2 bez kodu): `withKind` zostawia `containerId`
  tylko wydatkowi (jak `goalId`, T24) – na przelewie / pożyczce / XTB powiązanie było ukryte: silnik go nie czytał,
  a Ładownia (`paymentsIndex`) brała taki przelew za zapłatę kontenera. Edytor operacji przy zmianie rodzaju, która
  odpina cel albo kontener (operacji albo części paragonu – `unlinkedBy`), mówi to toastem „Rodzaj „Przelew własny”
  nie bierze pieniędzy z celu ani z Ładowni – operację odpięto: kontener „Prąd”.” z „Cofnij” (pola, które zmiana
  ustawiła, wracają, dopóki operacja ma nowy rodzaj – `kindUndone`; pole zmienione od tej pory zostaje, po przeglądzie N2:
  wcześniej cały rekord sprzed zmiany cofał też kwotę czy kontrahenta wpisane w ciągu 8 s). Toast po zapisie zmiany –
  także po pytaniu o potwierdzone saldo i „Zmień mimo to” (`features/operations/state.ts` `changeKind` /
  `updateOperation`; wcześniej wtedy bez komunikatu i bez „Cofnij”). Zmiana kategorii nie rusza celu ani kontenera (jak
  dotąd). Zmiana zbiorcza rodzaju (F11) – przez `withKind`, z własnym „Cofnij”. Istniejące operacje z ukrytym
  `containerId` nie są poprawiane (bez migracji) – od 1.15.7 nie płacą terminu nigdzie, także w Ładowni (T393).
- **T363** Dokowanie pary liczonej według puli (1.15.6, przegląd N2 1; uzupełnia T341 i T128): „Zadokuj” na parze do
  zadokowania (wpis ICTTJ z operacją banku albo wpływem wpisanym na Portfelu XTB, bez dokowania – liczonej od razu według
  puli wpisu; tylko operacja rodzaju, który silnik tak liczy – `countsByPool`, ten sam warunek co `pairOf`, przegląd N2
  3.2) zapisuje w dokowaniu `countedFrom` = utworzenie operacji; silnik (`cameIn`) liczy takie dokowanie od tej
  chwili, jak liczył parę, nie od utworzenia dokowania. Przeniesienie środków celu (T340) i zmiana celów (C1 – nowy cel,
  kwota, priorytet, archiwizacja, synchronizacja celów ICTTJ) między wpływem a „Zadokuj” nie zmieniają już podziału:
  okno proponuje podział, który warstwy mają (podgląd też z `countedFrom`), „Zadokuj” bez zmian niczego nie przesuwa,
  zmieniony podział (`split`) liczy się od tej samej chwili. Wcześniej chwila dokowania: cel 500 / 1 000 zł, para Cele
  1 000 zł o 9:00 (cel +500, osłony +500), o 10:00 całe 1 000 zł celu do osłon, „Zadokuj” o 11:00 – przeniesienie
  przed wypłatą, cel 500 zł, osłony o 500 zł niżej, niż pokazywał Mostek. Dokowanie bez pola – sprzed 1.15.6, wpływu
  z XTB bez wpisu (zwykłe dokowanie), operacji Portfela XTB tworzonej przez dokowanie – od swojego utworzenia jak dotąd
  (T128), więc dawne dokowania się nie przeliczają; ponowne dokowanie zostawia pole i chwilę rekordu. Rozważone
  i odrzucone: chwila operacji dla każdego dokowania z wpisem ICTTJ (bez pola) – przeliczyłaby dawne dokowania, gdy cel
  zmienił się między importem a dokowaniem; samo ustawienie przeniesień T340 względem wpływu pary – zmiana celu (C1)
  dalej zmieniałaby podział. Pole addytywne (`z.looseObject`), bez `SCHEMA_VERSION` – starsza wersja liczy takie
  dokowanie od jego utworzenia; etykieta historii „Liczone od chwili”.
- **T367** Wyrocznia jako regresja silnika pieniędzy (AP-32, N2; raport audytu sek. 6 – W1, S1–S4, C19 / R-15, C24,
  PR sp. 9): wyrocznia (`tests/audyt/wyrocznia`, u3) zostaje ślepa – wymagania i kopia schematów `lib/schemat.mjs` (pola,
  wartości domyślne, brak ≠ null; `src/` nie czyta), zmiana reguły pieniędzy wchodzi do niej z tekstu T-decyzji, nigdy
  z kodu. Regresja `npm run test:wyrocznia` (`vitest.wyrocznia.config.mts`) – lokalnie, po każdej grupie silnika i przed
  jej PR: stany persony i migawki odczytów audytu z laboratorium (`FI_AUDIT_LAB`, domyślnie `C:\FI-audyt` – dane
  syntetyczne poza repozytorium, D97), wyrocznia i `computeFleet` (z parami ICTTJ jak okno, `monthAhead`) na tych samych
  plikach w tej samej chwili; każda liczba pieniędzy wyroczni = aplikacji, „ten sam stan – ta sama liczba na każdym
  ekranie”, kopia schematów = parsowanie aplikacji; ok. 2 min, poza CI (migawek nie ma w repozytorium). Znane rozbieżności
  – lista `KNOWN` z powodem i grupą naprawy; znana, która zniknęła, też zatrzymuje test. Szybka część w `npm test` (CI):
  `tests/unit/wyrocznia-ap32.test.ts` – scenariusze reguł N2 (wyrocznia = silnik) i ekrany; otwarty błąd jako `it.fails`
  (AF-15 – termin asteroidy w odprawie; naprawiony w N3 – AP-10, T376: po scaleniu N2 z N3 zwykły test, ekrany ze stanem
  opłat i dniami jak okno, `KNOWN` bez niego). Nowa rozbieżność rozstrzyga wymaganie: błąd aplikacji albo luka
  wyroczni – nigdy dopasowanie wyroczni do wyniku.
- **T368** Reguła uczy się części pożyczki tylko jako kwoty każdej wpłaty (przegląd N2 2.3; doprecyzowuje T358, T328):
  `loanAmount` reguły to część każdej wpłaty, linia grupy albo tematu – kwota razem dla jej wpłat (po kolei). Nauka
  (`buildImport` → `ruleDecisionOf(c, rows)`, `rows` – wpłaty, dla których linie decyzji są razem: `rowShares().rows`
  `g:` / `t:`) zapisuje część jako `loanAmount` tylko, gdy jest kwotą każdej wpłaty: część z reguły zostawiona w decyzji
  (`each`, T358) albo linia decyzji jednej wpłaty; linia grupy / tematu kilku wpłat – reguła uczy się decyzji bez części
  pożyczki (jak decyzja bez niej – `upsertRules`: wcześniejsza część reguły znika). Przedtem 600 zł „razem” dla 3 wpłat
  zapisywało 600 zł na każdą przyszłą wpłatę (do 3× więcej). Rozważone i odrzucone: kwota podzielona przez liczbę wpłat
  albo to, co rozkład dał każdej – „po kolei” daje wpłatom różne kwoty, żadna nie jest tym, co użytkownik wpisał. Edytor
  reguły w Ustawieniach – jedna wpłata (`rows` 1): kwota jak wpisana.
- **T370** Zwrot wcześniejszego zakupu nie do energii dziś (1.15.7, AP-13 – MO sp. 6; realizuje D99 pkt 4, doprecyzowuje
  T30 / T295): dzisiejsze części puli dziennej (koperty codzienne i bez kategorii) liczone osobno na kategorię główną (bez
  kategorii – jedna grupa); zwrot (dodatni wydatek) najpierw pomniejsza dzisiejsze zakupy swojej kategorii (towar oddany
  tego samego dnia), a to, co zwraca ponad nie (`daily.returned`, `returnedBy`), nie wchodzi do „wydane dziś” – od jutra
  jest w wydanych wcześniej (mniej), więc rozkłada się na kolejne dni (dziś bez udziału). Wydane dziś nigdy poniżej 0,
  kolejność w dniu bez znaczenia; suma miesiąca, koperty, debriefing i łupy bez zmian; energia miesiąca dostaje zwrot od
  razu (pieniądze na koncie, N-PC-3 bez zmian). Rozważone i odrzucone: (a) każdy dzisiejszy zwrot na kolejne dni – zwrot
  towaru kupionego dziś dawałby przekroczenie dnia, zamrażane w grze; (b) dopasowanie po kontrahencie – inna nazwa tego
  samego sklepu (wpis ręczny i bank) robiłaby z dzisiejszego zwrotu dawny; (c) cała pula jako jedna grupa – zwrot butów
  pokrywałby dzisiejszą kawę. Gra: dzień ze zwrotem dawnego zakupu i wydatkami ponad przydział łamie przydział (przedtem
  zwrot to zasłaniał); dni zamrożone bez zmian. „Skąd ta liczba?” (przegląd N3): wiersz zwrotu stoi obok sumy, w nawiasie
  (`WhyLine.aside`) – nie jest w niej: przydział na dziś − wydane dziś = energia dziś. Bez zmian formatu.
- **T371** Energia dziś nie większa niż energia miesiąca (1.15.7, AP-13 – S6, PM sp. 1, PM.3, MO sp. 5, PM sp. 6;
  realizuje D99 pkt 4, potwierdza T295): `daily.energy` = `min(daily.left, energia miesiąca)` (`cappedEnergy`), gdy warstwy
  się liczą (`started`); `daily.left` (przydział − wydane dziś, T295) zostaje miarą przekroczenia dnia – alarm
  `daily-over`, naruszenie gry i jego kwota (energia miesiąca nigdy < 0, więc energia dziś < 0 dokładnie wtedy, gdy
  `left` < 0); znacznik gry „Liquidity sweep” liczy dalej z `left`. Powód (`daily.cap`): `partial` – pensja częściowa
  (D14), `none` – bez wypłaconej pensji w tym miesiącu (plan 0 zł), `spent` – pensja wypłacona, energię wzięły koperty
  planowe, ładownia, odkładki, raty celów. `energy` czytają: Mostek (z dopiskiem „pensja częściowa – energia miesiąca
  0,00 zł”), Plan miesiąca, „Skąd ta liczba?” (wiersze „Przydział po dzisiejszych wydatkach” i „Energia miesiąca …
  – powód”), odsłuch, Silver Bullet, dymek zasobnika, Raporty, powiadomienia (odprawa; „na wyczerpaniu” z powodem),
  Daily Bias (MO sp. 5: Bearish przy 0 zł miesiąca, nie Neutral), podgląd zmian zbiorczych (F11). Podgląd szybkiego wpisu
  (`energyAfter`) liczy tak samo: zakup bierze energię miesiąca (przy wypłaconej pensji), więc także zakup z koperty
  planowej albo spoza kopert może obniżyć energię dziś – podgląd to mówi; zakup kategorii z dzisiejszym zwrotem dawnego
  zakupu najpierw bierze ten zwrot (T370). „Pokryj z koperty…” (PM sp. 6) mówi skutek dla energii dziś
  (`energyAfterLimit`: koperta codzienna oddaje limit puli dziennej, planowa – bez zmian); domyślna koperta źródłowa
  jak dotąd (największy zapas). Przed startem budżetu bez ograniczenia. Bez zmian formatu.
- **T372** Kadłub od 99 % celu pełny dla firewalla i „wolnego do decyzji” (1.15.7, AP-17 – MO sp. 3, DW sp. 4, DW.12,
  MO.22 b; realizuje D99 pkt 6): `hullCountsFull` – kadłub × 100 ≥ cel × 99 w groszach (`HULL_TOLERANCE_PCT` = 1). Dopłata
  do XTB bez alarmu, gdy osłony po niej ≥ cel i kadłub ≥ 99 % celu; „wolne do decyzji” = cała nadwyżka osłon ponad cel
  przy takim kadłubie (bez odejmowania brakującego ułamka). Bez zmian: dokowanie dopełnia kadłub do 100 % (D13), raty
  celów z pensji (T272) wymagają 100 % na przełomie miesiąca, osiągnięcie „Pancerny kadłub” – 100 %. Mostek przy kadłubie
  w 99–100 % celu: „brakuje X – do 1% celu liczy się jako pełny (firewall, wolne do decyzji)”. Zamrożone dni gry bez
  zmian (alarm firewall znika z dni jeszcze niezamrożonych). Bez zmian formatu.
- **T373** „Dopełnij kadłub z osłon” (1.15.7, AP-17; realizuje D99 pkt 6 – propozycja jednym kliknięciem): przycisk na
  Mostku pod kadłubem (`state-hull-topup`), gdy kadłub < cel i osłony > cel – kwota min(brak kadłuba, nadwyżka osłon).
  Zapis: wpis `{id, amount, at}` w `hullTopUps` planu bieżącego miesiąca (`months/RRRR-MM.json`, jak `envelopeCovers`;
  miesiąc bez własnego planu dostaje kopię planu w mocy – T46), toast z „Cofnij” (8 s) zabiera wpis, a kopię planu,
  którą dopełnienie założyło (bez innych zmian w niej – przegląd N3), całą: miesiąc znowu żyje planem w mocy; zapis
  odrzucony (plik miesiąca z nowszej wersji, plan tylko do odczytu, folder tylko do odczytu) – bez toastu. Silnik liczy go
  w chwili `at` jak przeniesienie środków celu (T340 – ta sama kolejka: przed pierwszym zdarzeniem dnia, które przyszło
  do FI później; czego wtedy nie przeniósł – na koniec dnia) i przenosi min(kwota, osłony − cel osłon, cel kadłuba −
  kadłub): nigdy osłon poniżej celu ani kadłuba ponad cel, przy nieznanym celu nic – późniejsza zmiana celów albo operacji
  przenosi tylko to, co wtedy jest. Dopłata do XTB, która przyszła do FI po dopełnieniu (wpis, import), widzi kadłub
  pełny; wcześniejsza – nie (alarm zostaje). Zdarzenie silnika `hull` (osłony −, kadłub +) nie jest decyzją gry. Okno
  odłączone i folder tylko do odczytu – bez przycisku. Addytywnie: pole opcjonalne (plany bez niego zostają w pliku bez
  zmian), wpis błędny pomijany (`lenientList`), starsza wersja pole pomija (jej warstwy bez dopełnienia), bez
  `SCHEMA_VERSION`; kwota w `AMOUNT_FIELDS`. Rozważone i odrzucone: dopełnianie samo przy każdym wzroście celu (spec
  „Dokowanie” – nadwyżka płynie tylko przy dostawie; D99 wybrało propozycję); zapis w `fi.json` – zdarzenie z chwilą
  należy do miesiąca, jak pokrycie koperty. Przegląd 2 N3 (7): „Cofnij” usuwa plik planu, który dopełnienie założyło,
  tylko gdy jest on nadal dokładnie tym, co dopełnienie zapisało (treść bez znaczników zapisu – `sameContentAs`, także
  pola nieznane tej wersji z `looseObject`, zmiany z drugiego komputera) i żadna zmiana z drugiego komputera nie czeka
  przy nim na decyzję; inaczej zabiera tylko wpis, plik zostaje (wcześniej: porównanie kilku znanych pól – pole nowszej
  wersji albo czekająca zmiana z drugiego komputera ginęły z plikiem). Przegląd 3 N3 (4): bez planu miesiąca (usunięty na
  drugim komputerze, miesiąc z powrotem na planie w mocy) albo bez wpisu dopełnienia w planie „Cofnij” nic nie robi – nie
  zakłada nowej kopii planu w mocy (T46), nic nie zapisuje.
- **T374** Podgląd zmiany celów warstw, firewall wyłączony (1.15.7, AP-17 – MO sp. 4, DW.12): Ustawienia → Warstwy
  i rozkazy – wpisany cel osłon albo kadłuba, zanim pole się zapisze (`NumberField.onDraft`; po 300 ms bez pisania –
  silnik raz na wpisane cele, zapis po wyjściu z pola używa tego przebiegu, `fleetWithLayers` – przegląd N3), pokazuje
  „Po zmianie”: osłony, cel osłon, kadłub, cel kadłuba, cele razem, energię miesiąca i wolne do decyzji przed → po (`layersEffect`,
  silnik z nowymi celami od startu budżetu); zapisana zmiana celu osłon, kadłuba albo przyjętych kosztów – toast „Cele
  warstw zmienione: …” z „Cofnij” (poprzednie wartości). Firewall wyłączony: pod przełącznikiem (Ustawienia i Dowództwo)
  „Firewall wyłączony – dopłaty do XTB nie są sprawdzane…”, w stanie okrętu na Mostku „Firewall wyłączony – dopłaty do
  XTB bez sprawdzania osłon i kadłuba” (bez „nie do dopłaty XTB”), w odprawie dzisiejsza dopłata do XTB – informacja
  „Firewall wyłączony: dopłata do XTB X zł bez sprawdzania osłon i kadłuba.” (zwrot puli Podatek – nie, także przy pustej
  rezerwie na PIT-38: zdarzenie silnika `tax`, przegląd N3). Bez zmian formatu. Przegląd 2 N3 (6): w trakcie pisania
  „Po zmianie” zostaje dla celów ustalonych ostatnio (300 ms bez pisania), aż ustalą się nowe – nie znika przy każdym
  klawiszu; wpisane cele równe zapisanym (pole opuszczone, wartość, której pole nie przyjmie) – bez podglądu. Przegląd 3
  N3 (6): od pierwszego klawisza (także zaraz po zapisie) ramka stoi i mówi „Po zmianie – liczę…”, liczby celów ustalonych
  wcześniej przygaszone pod nią – nigdy jako skutek wpisanej wartości.
- **T375** Jeden stan opłaty i zaległość do zapłaty (1.15.7, AP-10 – AF-50 / RA.4, AF-80, AF-45 / LA.10, LA sp. 1, 6;
  realizuje D99 pkt 3 i rekomendację F1 / T208 wobec D86 / D4 z sekcji 5 wniosków; zmienia T208 „tylko w bieżącym
  miesiącu” i okno 14 dni dla opłat okresowych): płatności przypisuje do terminów jedna funkcja `feeDues`
  (`calc/cargoStatus.ts`) – stan w Ładowni, Radar, odprawa, powiadomienia, salda naprzód i straż ładowni (`cyclesPaid`,
  `deadContainers` – `dueWindow`) liczą to samo. Okno terminu: opłata miesięczna i co 2 miesiące od 14 dni przed dniem
  płatności do 14 dni przed następnym (jak T208); opłata okresowa ≥ 3 mies. od 1. dnia miesiąca przed miesiącem
  terminu (T135 – jak silnik `paidCycleOf`). Płatność z okna przed dniem terminu (opłata okresowa – przed miesiącem
  terminu) idzie najpierw do poprzedniego terminu, gdy ten jest niezapłacony („zaległa zapłata poprzedniego cyklu”,
  T135); druga płatność okna (gdy późniejsze same pokrywają kwotę terminu minus tolerancja ceny 5 %, min. 2 zł;
  rachunek zmienny – każda) spłaca najstarszy niezapłacony termin wcześniej. Niezapłacony termin wcześniejszego
  miesiąca zostaje (`carried`) – „po terminie” 3 dni po dniu płatności, w okresie łaski albo bez pliku banku „czeka na
  import” – aż do zapłaty; liczony od miesiąca startu budżetu (`FleetState.start`), `from` kontenera i miesiąca jego
  dodania (`createdAt`), w życiu kontenera; „Zapłacone poza budżetem” (`settleDue`) ustawia `aliveAt` na dzień po
  terminie (jak „Nadal płacę”) – ten termin i starsze znikają. Termin 28.–31. dnia dostaje „po terminie” w następnym
  miesiącu (AF-80). Bez startu budżetu – tylko termin tego miesiąca (jak dotąd). Odprawa: pozycja `cargo` raz na
  termin (klucz bez zmian); Radar: pozycja zaległa w swoim dniu (`fixed` / `asteroid`, `overdue`), notatka „czeka na
  import” albo „po terminie N dni” (RA sp. 2 – także w 3 dniach łaski; `importPending` liczony od dnia po terminie);
  salda naprzód liczą ją dziś. Ładownia: znaczek wiersza – najstarsza zaległa „po terminie · dd.mm”; w edytorze blok
  „Zaległe” (`container-late`) z „Zapłacone (kwota, dziś)” tylko, gdy płatność dziś zamknie ten termin (`payToday`),
  i „Zapłacone poza budżetem”; „Zapłacone” bieżącego terminu – gdy płatność dziś jest jego (inaczej „Płatność dziś
  zamknie najpierw zaległą opłatę”). Odkładki: notka „Opłata za … niezapłacona – zbiornik trzyma na nią pieniądze”
  (LA sp. 6 – silnik bez zmian: zbiornik trzyma pieniądze niezapłaconego cyklu, następny cykl dozbiera po zapłacie,
  T29). Kwota i zapłata cyklu z płatności (LA.10: „zapłacone 22.10”, lista „Zapłacone”). Bez zmian formatu i migracji.
- **T376** Dzień płatności opłaty (1.15.7, AP-10 – AF-15 / MO.11, MO.15, R-20; W2 – pole „Płatność”, LA sp. 8;
  doprecyzowuje T208): dzień z historii płatności (`paymentDay`) liczy się z płatności od chwili ustawienia dnia ręcznie
  – nowe pole kontenera `dueAt` (ISO, addytywnie, bez `SCHEMA_VERSION`; zapisuje je zmiana `dueDay` / `dueMonth`
  w edytorze); bez płatności po niej – dzień kontenera („ustawiony”). Ten sam dzień dla terminów naprzód: `cargoDays`
  → Radar (`RadarInput.payDays`, asteroidy i opłaty miesięczne kolejnych miesięcy), odprawa (`BriefingInput.payDays`)
  i Ładownia; najbliższy termin do zapłaty – `nextDueOf` (ten miesiąc ze stanu, zapłacony – następny, cykl zapłacony
  przez silnik – pominięty). Odprawa bierze asteroidę z tego stanu, nie z dnia kontenera. Pole „Płatność” zapisanego
  kontenera pokazuje najbliższy niezapłacony termin (nie pierwszą datę sprzed roku), podpowiedź: dzień i jego źródło
  („z historii płatności (zmień datę, gdy bank pobiera innego dnia)”); nowy kontener – data wpisana jak dotąd.
- **T377** Podpowiedź raty zbiornika (1.15.7, AP-10 – AF-43 / LA.3, PR sp. 7, LA sp. 2): `tankRate` (`calc/plan.ts`) –
  rata miesiąca jak w silniku: `want` z przełomu miesiąca (`FleetState.tanks[].want`, T29, zbiornik sprzed raty), bez
  niego `tankWant` od stanu zbiornika sprzed raty (`amount` − pobrane w miesiącu); cykl zapłacony (`paidDue`) – 0, bez
  wyrównania; „wyrównanie” tylko, gdy rata różni się od raty harmonogramu tego miesiąca cyklu o więcej niż 1 gr –
  ostatnia rata z resztą groszy (103,37 zł) i rata harmonogramu F23 (75,00 zł) nie są wyrównaniem. Edytor (pole „Cykl”)
  i wiersz Ładowni („(…)”, dymek) czytają to samo; nowy kontener (szkic) – pusty zbiornik, jak dotąd (225 zł przy
  opłacie dodanej w trakcie cyklu).
- **T378** Debriefing i boje (1.15.7, AP-10 – LA sp. 5, RA sp. 1, RA sp. 4): debriefing miesiąca ma `tanksShort`
  (alarmy `sinking-short` miesiąca na opłatę, suma) – wiersz „Za mało w zbiorniku (odkładce) X – brak zapłacony
  z energii” (`debrief-tank-short`). Boja zamyka się operacją z banku o tej samej kwocie tylko z podobną nazwą: podobną
  według importu (`looseMatch` `similar`) albo ze słowem nazwy boi (lub jej odbiorcy) w nazwie / tytule operacji – to
  samo słowo ≥ 4 liter albo te same pierwsze 5 liter („komina” – KOMINIARZ), bez słów płatności i miesięcy („opłata”,
  „przelew”, „listopad”); operacja bez nazwy (wpisana ręcznie, z wyprzedzeniem – T282) – dokładną kwotą jak dotąd;
  bliska kwota – tylko z podobną nazwą (jak dotąd). „Pozostałe boje”: boja jednorazowa po dniu mówi, co z nią
  (`pastStateOf`: „zrobiona”, „po terminie”, „minęła bez operacji – po 30 dniach zniknęła z radaru”) – z listą wszystkich
  boi: operacja zrobiona z innej boi albo dopasowana do jej dnia (kolejność radaru – jedna operacja, jeden dzień) nie jest
  jej (przegląd N3).
- **T379** Łączenie płatności od miesiąca przed startem (1.15.7, AP-10 – otwarte z N2, T345): `linkFromOf` – kontener
  łączy płatności odbiorcy od 1. dnia miesiąca przed miesiącem startu budżetu (dodanie kontenera, „Połącz płatności”,
  kreator – `paidDays` propozycji): płatność 28.10 za termin 03.11 (start 04.11) jest tego terminu – stan „zapłacone”,
  przy opłacie okresowej ≥ 3 mies. cykl zapłacony (T135, T345), kreator i silnik nie odkładają jej drugi raz.
  Płatności sprzed startu nie przechodzą przez przebieg (jak dotąd), wcześniejsze tylko mówią o dniu płatności.
- **T380** Zamrażanie porcjami w osobnych zadaniach (1.15.7, AP-14, AF-6 / P.1): porcja (`DAYS_PER_PASS` = 2 dni,
  `advancePortion` w `store/game.ts`) rusza z timera (`schedulePortion`, `setTimeout(…, 0)`), nigdy w ciele efektu –
  zapis porcji zmienia rekordy, efekt rusza znowu, a wywołana od razu następna porcja szła w tym samym zadaniu (zustand
  renderuje synchronicznie): zaległość ponad ok. 100 dni (50 porcji) przekraczała limit zagnieżdżonych aktualizacji
  Reacta (#185) na otwartym ekranie. Między porcjami okno się odmalowuje; kolejność i wynik dni bez zmian (te same dni
  w tej samej kolejności). Sprawdzenie zapisu w tle (`writesInBackground`, T301) – w chwili porcji.
- **T381** Pytanie przed zamrożeniem dni bez danych z banku (1.15.7, AP-14, D99 pkt 5; DW sp. 1, DW.37; obok T163):
  `importWait` (`calc/game.ts`) – aktywne konto mBanku (`importFormat` 'mbank'), już importowane, ostatni import ponad
  `IMPORT_DUE_DAYS` (3) dni temu (próg odprawy „zaimportuj nowy plik”), i niezamrożony dzień do zamrożenia (do
  przedwczoraj) od dnia po tym, co obejmują pliki konta (`coveredTo` + 1, bez niego – dzień po imporcie); konto nigdy
  nieimportowane (budżet prowadzony ręcznie) i zarchiwizowane nie czekają. Komputer w użyciu (D86) – ten, który zamraża –
  pyta oknem „Dni bez danych z banku” (nazwa konta, „ostatni import N dni temu”, zakres dni): „Zaimportuj najpierw”
  (Import; pytanie zamknięte do końca życia okna, dni czekają) albo „Zamroź bez danych”; Dowództwo pokazuje czekanie
  z „Importuj” i „Zamroź bez danych”. Dni od luki czekają (`advanceGame` `waitImport`, razem z `hold` z T163 – wcześniejszy
  wygrywa) i misja tygodnia z nimi, gdy luka zaczyna się przed jej poniedziałkiem (wybór czyta 4 tygodnie przed nim).
  Czekanie najwyżej 7 dni (`IMPORT_WAIT_DAYS`, jak T163) od pierwszego czekania na tym komputerze – potem dni zamarzają tak,
  jak są. Odpowiedź i początek czekania – na komputerze (`localStorage` `fi.game.importWait`), po kluczu spóźnionych
  importów (konto + czas importu): nowy import kończy czekanie, a następne spóźnienie to nowe pytanie; „Zamroź bez danych”
  obowiązuje do następnego importu. Drugi komputer pyta sam. Bez nowych pól w folderze; zamrożone dni bez zmian.
- **T382** „Nowa klasa” a nowe dane (1.15.7, AP-14, DW sp. 6, DW.20): dzień zamrażany z inną klasą niż dzień przed nim
  (tak, jak go zamrożono) liczy ten dzień przed nim jeszcze raz z danymi tego dnia (jeden przebieg silnika więcej, tylko
  przy zmianie klasy); gdy dane dają mu już nową klasę (albo dalej), zmiana przyszła z danymi – import historii po
  zamrożeniu wcześniejszych dni – nie z okrętem. Dzień zapisuje to addytywnie w `GameDay.clsBefore` (tylko gdy różne od
  zamrożonej klasy dnia przed); dziennik wachty pokazuje „Klasa: Zwiadowca → Niszczyciel (skutek nowych danych, nie
  zmiana okrętu)” (`WatchEntry` `data`), ekran „Nowa klasa” (`celebrationsOf` – tylko `peak`) jej nie pokazuje. Zmiana
  częściowo z danych (dzień przed według danych w klasie pośredniej) świętuje się jak dotąd. Dni sprzed 1.15.7 bez pola –
  jak dotąd. Bez `SCHEMA_VERSION` (pole opcjonalne, starsza wersja je zachowuje – `z.looseObject`). Panel misji tygodnia
  bez misji (DW sp. 2): „Pierwsza misja w tygodniu od …” tylko, gdy pierwszy pełny tydzień gry jest przed nami
  (`missionAhead`), inaczej „Misja tygodnia zostanie wybrana po zamrożeniu dni” (przy czekaniu na import – „po imporcie
  z banku (albo po „Zamroź bez danych”)”) – nigdy poniedziałek z przeszłości.
- **T383** Misje (1.15.7, AP-30, AF-31, AF-65, RY sp. 1, WY sp. 1; D84 C11 zgodnie): „Inwentaryzacja” liczy potwierdzenie
  po dniu potwierdzenia – warszawski dzień chwili potwierdzenia (`confirmedAt` salda: `confirmBalance` trzyma jeden rekord
  na saldo i ustawia ją przy każdym, także ponownym, potwierdzeniu; rekord bez niej – dzień utworzenia, `createdAt`),
  nigdy ostatni zapis rekordu (`updatedAt` – edycja, scalanie, rozwiązanie konfliktu to nie potwierdzenie; przegląd N3;
  pole addytywne, bez `SCHEMA_VERSION`), nie po dacie salda (saldo z pliku banku ma datę ostatniego dnia pliku) –
  w stanie misji i w wyborze słabego punktu. „Dzień bez wydatków”: dziś potwierdzone „Dziś bez wydatków” liczy się od
  razu (nie „+1, jeśli dziś bez wydatków”); wydatek z dziś i tak go zabiera (`costOn`). „Dziś bez wydatków” przy wydatku
  z dziś zapisuje (raport wachty zamknięty) i mówi toastem / powiadomieniem, że dzień się nie liczy (`noSpendWarning`).
  Misja ciszy nocnej „Zaciemnienie” (dawniej „Cisza w eterze” – tak zostaje osiągnięcie 30 dni; lista misji D73 bez
  innych zmian). Jedna „Twoja killzone”: misja – „z 4 tygodni przed misją”, Wywiad – „killzone wydatków tego okresu
  (N mies.)” i godzina misji obok, gdy misja tygodnia to Killzone (`killzoneNote`). Przegląd 2 N3 (5): rekord bez
  `confirmedAt` (zapisany przed 1.15.7) liczy się dniem salda (`date`), jak liczyła go wersja, która go zapisała – tydzień
  niezamrożony nie zmienia wyniku misji przez samą aktualizację (dzień utworzenia zaliczał po aktualizacji import
  z poniedziałku z saldem z niedzieli, którego 1.15.6 nie liczyła; ponowne potwierdzenie pod 1.15.6 – jak wtedy, po dacie
  salda); każde nowe potwierdzenie ma `confirmedAt` – także zapisane przy imporcie z salda pliku banku. Przegląd 3 N3 (5,
  mieszane wersje): dzień potwierdzenia = późniejszy z dnia `confirmedAt` i dnia salda – 1.15.6 liczy dzień salda,
  a potwierdzając ponownie zapisuje tylko `updatedAt` (dzień salda jest w id rekordu), więc ponowne potwierdzenie pod
  1.15.6 nie zalicza tygodnia także tam (oba komputery zgodne); `updatedAt` nie liczy się nigdy (scalanie i rozwiązanie
  konfliktu też go zapisują). Saldo dnia późniejszego niż chwila potwierdzenia liczy się w tygodniu salda, jak w 1.15.6 –
  ten komputer nigdy nie liczy potwierdzenia wcześniej niż komputer ze starszą wersją.
- **T384** Droga do awansu w Dowództwie (1.15.7, AP-30, DW.18, DW sp. 5): `progressText` – dzień po zmianie stopnia
  „dni zgodne 0 (liczone od 02.11)” zamiast odwróconego „od 02.11 do 01.11”; próg spełniony bez awansu (obniżony w trakcie)
  – „próg spełniony, awans przy zamrożeniu kolejnego dnia” (awans rozstrzyga zamrożenie dnia, jak dotąd).
- **T385** Kurs na 12 miesięcy bez osłon poniżej zera (1.15.7, AP-18, AF-32, WY.19; obok T276): `course` płaci pensję
  regułą silnika (`paySalary`), a gdy osłony i kadłub nie wystarczą – miesiąc ma pensję częściową (`CourseMonth.partial`
  = pensja − wypłacone; czerwony alarm Mostka). Koszty po średniej i boje nadal ponad energię z osłon i kadłuba, wpływy
  miesiąca dokują po nich (dołek w miesiącu pokryty wpływem nie jest brakiem); czego nie pokryje i wpływ – „brakuje”
  (`short`), a osłony kończą miesiąc na zerze (następny liczy od tego, co jest – brak się nie kumuluje jak dług).
  „Najniżej w miesiącu” (`low`) też od zera. Wynik: `partial` (miesiące) i `short` (suma 12 miesięcy); Wywiad – wiersze
  „Pensja częściowa” i „Brakuje na koszty” (akcent) w kursie i w symulatorze, komórka miesiąca z brakiem w akcencie
  z dymkiem. Haczyk AP-13: resztka bieżącego miesiąca nie liczy energii pozostałej (`TODO(AP-13)` w `course.ts`).
- **T386** „Teraz” symulatora = Mostek (1.15.7, AP-18, AF-33, WY.20, PR.3): `Course.rangeNow` to zasięg stanu silnika
  teraz (`rangeMonths` z osłon, kadłuba, średnich kosztów i długu silnika – `courseInputOf`, wspólne wejście kursu
  z `fleet`), z zakupem manewru w tym miesiącu i zmianą kosztów; resztka miesiąca (otwarte boje, spodziewane spłaty
  pożyczek udzielonych – zaległe w tym miesiącu) tylko w `rangeRest`, od którego rusza kurs. Zakup manewru to
  `CourseInput.purchases` (z celu albo z osłon – `goalId` null), osobno od `extras`. Symulator: wiersz „Zasięg i klasa”
  teraz / po manewrze z `rangeNow`, wiersz „Zasięg po resztce miesiąca” (z dymkiem) tylko, gdy różni się w którejś
  kolumnie. Sprostowanie wyroczni (C19, R-15) – AP-32.
- **T387** Daty pełności, „wyczyść manewr”, miesiąc wyczerpania (1.15.7, AP-18, PR sp. 8, WY sp. 3, WY.15): warstwa
  (osłony, kadłub) albo cel pełne już teraz (cele warstw jak silnik – pensja planu tego miesiąca, średnie koszty; po
  zakupie manewru w tym miesiącu) mają datę tego miesiąca, na ekranie „teraz” – także dokładnie pełne (dawniej następny
  miesiąc albo „—”). „Wyczyść manewr” wraca do pustego formularza (`blankForm`: nazwa i termin celu, „rata z pensji”,
  miesiące, cykl), widoczny przy każdej zmianie formularza; termin celu nie w formacie RRRR-MM – pole `aria-invalid`
  i podpowiedź („cel liczy się bez terminu i bez raty”). Prognoza zasięgu: oba zdania nazywają miesiąc wyczerpania jedną
  regułą – ostatni miesiąc, który zaczyna się z paliwem (`rangeForecast.emptyMonth`, `plansEmpty`); równa liczba
  miesięcy kończy się na początku następnego.
- **T388** „Osłony + kadłub i zasięg” na koniec miesiąca (1.15.7, AP-31, kryterium 2, WY.3, RY.23): `calc/cushion.ts`
  `cushionTrend` – osłony + kadłub w ostatnim dniu miesiąca i zasięg tego dnia (jak Mostek tego dnia: średnie koszty
  silnika jedną funkcją `averageCosts` (`fleet.ts`, przegląd N3) – 12 objętych miesięcy przed nim, poniżej 3 przyjęte
  koszty – i dług pożyczek wziętych z dniem
  nie późniejszym), zmiana m/m kwoty (strzałka ↑ / ↓ / →, zieleń / czerwień jak kwoty) i zasięgu (w dziesiątych, po
  obcięciu T218). Tylko miesiące zakończone: bieżący jest po wypłacie pensji do energii, a przed łupami – wobec końca
  miesiąca zawsze by spadał. Miesiące przed startem budżetu pominięte, pierwszy bez zmiany („—”). Wywiad – panel
  „Osłony i kadłub – 12 miesięcy” (najnowszy u góry, „rosną w N z M mies.”); Raporty → Debriefing – sekcja 12 miesięcy
  do debriefowanego (także PDF); Plan miesiąca → debriefing – wiersz miesiąca; Przegląd roczny – zakończone miesiące
  roku. Przy ukrytych kwotach zmiana kwoty bez znaku i strzałki (zasięg – jak dotąd – widoczny).
- **T389** Stany końca miesiąca z logu silnika (1.15.7, AP-31, T4, „Wydajność”): osłony i kadłub to sumy `moves` logu
  jednego przebiegu silnika (`fleet.log`) do końca każdego miesiąca – żadnego przebiegu na miesiąc (12 przebiegów to
  ok. 1,8 s przy 30 tys. operacji); sumy w pamięci po logu (`WeakMap`), hak `useCushion` liczy raz na przebieg silnika
  i rekordy, które czyta. Bezpiecznik: log, który nie sumuje się do stanu silnika teraz (ruch warstwy bez wpisu
  w logu), przełącza na przebieg silnika na koniec każdego miesiąca (`engineAt`). Test: każdy koniec miesiąca =
  `computeFleet` z `now` tego dnia (dostawy, łupy, wydatek ponad energię, pensja z kadłuba, pożyczki, konto dołączone
  później). Nowy ruch warstwy w silniku – zawsze z wpisem w logu.
- **T390** Resztka miesiąca w kursie z energii miesiąca (1.15.7, N3 – integracja AP-13 × AP-18; zamyka haczyk T385
  `TODO(AP-13)`): `courseInputOf` daje kursowi energię miesiąca (`CourseInput.energy`): `left` – energia miesiąca silnika
  (ta, którą T371 ogranicza energię dziś), `needs` – co plan miesiąca jeszcze z niej wyda (`restNeeds`): reszta puli
  dziennej na dni do końca miesiąca z dziś (limit kopert codziennych minus wydane; zwrot dawnego zakupu wraca do puli –
  T370), reszta kopert planowych i opłaty jeszcze do zapłaty ze stanu AP-10 (`cargoStatuses`, także zaległe – `carried`):
  miesięczna w całości, okresowa – czego brakuje w jej zbiorniku (dwa terminy jednego zbiornika dzielą to, co ma).
  Resztka miesiąca: `needs` ponad `left` z osłon (kadłub, gdy brak – jak „energia wyczerpana” silnika), potem boje
  i spłaty – boja tego miesiąca (wydatek) z kategorią koperty planowej bierze najpierw resztę tej koperty (jest już
  w `needs`; jej operacja weźmie z koperty, jak w silniku; boje jednej koperty dzielą resztę), z osłon tylko to, co ponad
  nią (przegląd N3); czego brakuje – `Course.rest.short`: osłony kończą resztkę na zerze (jak miesiąc kursu – T385), „Brakuje na
  koszty” (`Course.short`) liczy ją razem z miesiącami. Co energia zostawi – zostaje w miesiącu (łupy, decyzja kapitana –
  D18, jak dotąd). Zwykły miesiąc (plan w pensji) bez zmian; pensja częściowa, bez pensji albo energia wydana – kurs
  rusza od osłon po tej resztce. „Teraz” symulatora (`rangeNow`) dalej = Mostek (T386), „Zasięg po resztce miesiąca”
  liczy ją; Wywiad: „Resztka miesiąca: koperty i opłaty X ponad energię miesiąca (pensja częściowa) – z osłon, brakuje
  Y.” (`intel-course-rest`, powód z `daily.cap`). Rozważone i odrzucone: koszty po średniej minus wydane w miesiącu –
  podwójnie liczą raty zbiorników (energia już bez nich, średnia z opłatami okresowymi), a wpływów reszty miesiąca kurs
  nie zna; sama pula dzienna (jak porównanie T371) – pomija koperty planowe i czynsz, które biorą tę samą energię. Bez
  zmian formatu.
- **T391** „Kadłub pełny” w kursie od 99 % celu (1.15.7, N3 – integracja AP-17 × AP-18, T372): data pełności kadłuba
  w kursie i symulatorze (`Course.hullFull`, także „teraz” – T387) liczona `hullCountsFull`, jak Mostek („liczy się jako
  pełny”), firewall i „wolne do decyzji”. Bez zmian: raty celów z pensji na przełomie miesiąca kursu (T272) wymagają
  100 % kadłuba, dokowanie w kursie dopełnia go do 100 % (D13), osłony – bez tolerancji.
- **T392** Dowództwo – rozkaz dziennego przydziału przy energii ograniczonej (1.15.7, N3 – integracja AP-13 × gra):
  „wydatki dnia ≤ przydział dnia” (było „≤ energia dziś”) i opis: przydział dnia = koperty codzienne, które zostały,
  ÷ dni do końca miesiąca (z dziś); energia dziś = przydział − wydane dziś, nie więcej niż zostało energii miesiąca
  (T371); naruszenie – dopiero wydatki dnia ponad przydział (energia dziś poniżej zera; `daily.left`, jak alarm i gra).
  Bez zmian reguły gry.
- **T393** Jedna reguła płatności opłaty – Ładownia i silnik (1.15.7, przegląd N3 1–4, 13, scalenie z N2; zmienia T135 /
  T345 w silniku i przegląd N2 3, uzupełnia T375): który termin płaci płatność, decyduje jedna funkcja `feeDuesOf` (`calc/cargoStatus.ts`) – stan
  w Ładowni, Radar, odprawa i cykle zapłacone silnika (`paidDuesOf`: rata zbiornika `tankWant` na przełomie, `paidDue`),
  także kreator (`paidBeforeStart`). Okna T375 (miesięczna i co 2 miesiące – od 14 dni przed dniem płatności, ≥ 3 mies. –
  od 1. dnia miesiąca przed terminem); przed dniem terminu, gdy poprzedni niezapłacony – zaległa zapłata (T394), nie
  następny cykl; druga płatność okna – najstarszy niezapłacony; terminy budżetu od dnia startu, od miesiąca dodania
  kontenera (`createdAt`), w życiu opłaty, nie sprzed „Zapłacone poza budżetem” / „Nadal płacę” (`aliveAt`; ten miesiąc
  zawsze). Przed startem opłata śledzona od pierwszej widzianej płatności (T345, przegląd N2 4): spóźniona zapłata
  płaci zaległy termin, nigdy następny. Na przełomie miesiąca (i w dniu startu) silnik liczy płatności sprzed przełomu
  z dniem płatności tego miesiąca – stan, jaki Ładownia pokazywała tego dnia (płatność 1. dnia jest po przełomie);
  `paidDue` – płatności do dziś. Która płatność płaci opłatę – też jedna reguła (`paymentsIndex`, po scaleniu N2 z N3):
  części wydatku z kontenerem (linii, inaczej operacji), jedna płatność na operację – suma jej części z tym kontenerem
  (wypływ), także sprzed startu i spoza życia opłaty (pieniądze takiej – jak dotąd zwykły wydatek, B56); czytają ją
  Ładownia, Radar, odprawa, straż ładowni, silnik i kreator (`startPaidDays`). Opłata zapłacona z pieniędzy celu albo
  zakupem do zwrotu (cały zakup albo linia paragonu) jest zapłacona – rachunek zapłacony: pieniądze są celu (T131) albo
  domownika (D80), zbiornik nietknięty, cykl zamknięty (rata 0, zbiornik zbiera na następny termin – to, co już
  uzbierał, zostaje na niego); zwrot domownika później to zwykły wpływ (spłata jego długu). Inny rodzaj z kontenerem
  (dawny przelew, pożyczka, XTB sprzed T362) – nigdy, także w Ładowni. Ładownia nie czyta już zbiorników silnika
  (`tankPaid`). Wcześniej (`paidCycleOf`): kwartalna 180 zł, listopad zapłacony 10.12, luty 20.01 – zaległa nie
  zamykała listopada, lutowa była „zaległą”, 1.02 zbiornik brał 180 zł z energii drugi raz (Ładownia – luty zapłacony);
  co 2 miesiące grudzień niezapłacony, płatność 05.02 – Ładownia grudzień (i luty „zapłacone” ze zbiornika silnika),
  silnik luty: jedna płatność dwa terminy, alarm lutego nigdy; listopad „poza budżetem” albo kontener dodany w styczniu
  – silnik nadal brał 20.01 za zaległy listopad.
  Do scalenia z N2 płatności liczyły się różnie: Ładownia – też płatność z celu, cały zakup do zwrotu i dawny przelew
  z kontenerem, silnik i kreator (przegląd N2 3) – żadnej z nich, linii paragonu do zwrotu – nikt (kwartalna 180 zł
  zapłacona z celu 15.11: Ładownia „zapłacone”, silnik bez `paidDue` – plan i zbiornik liczyły zapłacony cykl jak
  niezapłacony; przelew z ukrytym kontenerem – odwrotnie). Rozważone i odrzucone: płaci tylko część z moich pieniędzy
  (jak przegląd N2 3) – Ładownia pokazywałaby rachunek zapłacony z celu albo przez domownika jako zaległy, Radar
  i odprawa – asteroidę zapłaconego terminu. Bez zmian formatu i migracji: warstwy liczone z rekordów – miesiące,
  w których cykl był zapłacony tylko w jednym miejscu, przeliczą się same; zamrożone dni gry zostają. Przegląd 2 N3 (1):
  kreator liczy opłatę kontenera w całości (`startTankItems` – kwoty, kalendarz, życie, rachunek zmienny `variable` F23,
  `createdAt`, `aliveAt`), jak silnik i Ładownia; wcześniej bez `variable` – rachunek co 2 miesiące zapłacony raz dwoma
  przelewami, potem kilka dni przed dniem terminu: kreator był cykl w tyle (lipiec niezapłacony, rata 300 zł i „do planu”
  150 zł), silnik i Ładownia – lipiec zapłacony. Test własności „silnik = Ładownia = kreator” – też rachunki zmienne
  i płatności z wyprzedzeniem (T398).
- **T394** Termin sprzed startu, najstarsza zaległa, „Zapłacone (dziś)” (1.15.7, przegląd N3 5, 10; doprecyzowuje T375,
  T379): terminy budżetu liczą się od dnia startu, nie od miesiąca – termin sprzed niego bez płatności nie jest „po
  terminie” ani zaległy (bez alertu odprawy, pozycji Radaru i resztki kursu z osłon), zapłacony – „zapłacone” (T379);
  płatność po starcie płaci tylko terminy budżetu (01.10 przy starcie 20.09 i terminie 3. – październik, nie wrzesień).
  Płatność przed dniem terminu przy niezapłaconym poprzednim płaci najstarszy niezapłacony termin (wrzesień i październik
  zaległe, płatność 01.11 – wrzesień; wcześniej październik, a wrzesień zostawał na zawsze); poprzedni zapłacony –
  płatność jest wcześniejszą następnego (T135), choćby starszy był zaległy. Płatności przydzielane po kolei (stan każdego
  dnia zostaje): druga płatność okna płaci najstarszy niezapłacony termin w chwili, gdy przyszła. „Zapłacone (kwota,
  dziś)” (`payToday`) – termin, który płatność dziś tej kwoty zostawia zapłaconym (także przez drugą płatność okna, gdy
  termin okna już zapłacony); „Płatność dziś zamknie najpierw zaległą opłatę (termin …)” – ten termin.
- **T398** Płatność wpisana z wyprzedzeniem płaci termin w swoim dniu (1.15.7, przegląd 2 N3 2, przegląd 3 N3 1–3, 9;
  doprecyzowuje T375, T393, B127): płatność opłaty z datą po dziś (wydatek wpisany naprzód) nie płaci terminu przed swoim
  dniem – stan w Ładowni, Radarze, odprawie i resztce kursu (`cargoStatuses` – płatności do dziś) jak silnik (`paidBefore`
  do dziś, `paidDue`, przełom miesiąca); w jej dniu – zapłacony w obu. Zaplanowany jest wyłącznie termin, któremu tę
  płatność daje ta sama reguła (`feeDuesOf` ze wszystkimi płatnościami opłaty, terminy do końca okna Radaru –
  `AHEAD_DAYS` = `RADAR_DAYS`, 90 dni; `plannedDues`, `CargoStatus.planned` – jej pierwsza taka płatność); termin
  zamknięty dopiero wcześniejszą płatnością, którą ona przesuwa (druga płatność okna oddaje wcześniejszą zaległemu – T375),
  nie jest zaplanowany – zostaje „po terminie” do jej dnia. Ładownia: w wierszu „zaplanowane dd.mm” (bez akcentu „po
  terminie”), w edytorze „Zaplanowana płatność: kwota (dd.mm) – zapłaci termin dd.mm w swoim dniu.”, w „Zaległe” –
  „zaplanowana płatność dd.mm (kwota) zamknie go w swoim dniu”. „Zapłacone (kwota, dziś)” (`payToday`) stoi przy
  najstarszym terminie ani zapłaconym, ani zaplanowanym, który płatność dziś zostawi zapłaconym albo zaplanowanym –
  z płatnościami wpisanymi naprzód po niej (zaległy październik zaplanowany płatnością 13.11 z okna listopada: przy
  listopadzie – dzisiejsza zamknie październik, 13.11 listopad); płatność dziś, która zamknęłaby termin tylko przesunięciem
  przez płatność wpisaną naprzód – bez przycisku. Termin zaplanowany – w tym albo kolejnym miesiącu okna Radaru – nie jest
  pozycją Radaru, asteroidą odprawy ani najbliższym terminem do zapłaty w Ładowni (`nextDueOf` – następny); salda naprzód
  liczą wtedy samą operację, raz; odprawa bez alertu „Kontener niezaładowany” dla zaplanowanego; resztka miesiąca w kursie
  (T390) liczy go do zapłaty z energii (silnik jeszcze jej nie wziął). Płatność dalej niż okno Radaru – żadnego terminu.
  Wcześniej (do przeglądu 2 N3) Ładownia, Radar i odprawa pokazywały „zapłacone” od chwili wpisania, a silnik liczył cykl
  dopiero w dniu płatności; po przeglądzie 2 – płatność zaplanowana tylko dla terminów tego miesiąca i zaległych (termin
  kolejnego miesiąca – pozycja Radaru obok operacji, salda naprzód liczyły go dwa razy; tak było od 1.8.0), z zapasową
  płatnością dnia przy przesunięciu i „Zapłacone (dziś)” przy terminie już zaplanowanym (przycisk ukryty). Rozważone
  i odrzucone: płatność naprzód płaci od razu także w silniku – zbiornik przestałby zbierać na pieniądze, które jeszcze są
  na koncie, a data operacji wpisanej naprzód bywa zmieniana. Bez zmian formatu.
- **T399** Wydajność stanu opłat i boi (1.15.7, przegląd 2 N3 3, 4, 8, 9; obok T375, T378): „Zapłacone (dziś)”
  (`payToday`) i płatności zaplanowane (T398) liczone tylko dla opłaty z pokazanym terminem do zapłaty – opłata zapłacona
  nie przelicza całej historii drugi raz; stan opłat w oknie (`features/cargo/status.ts`) przeliczany przy zmianie
  rekordów, dnia, startu i plików z banku, nie przy każdym przebiegu silnika (stan nie czyta zbiorników od T393 –
  `CargoInput.tanks` usunięte). „Pozostałe boje” – stan boi jednorazowych po dniu raz na listę boi, operacji i dzień
  (`pastStates`, pamięć po liście), każda tymi samymi dniami co dotąd (boje z dniem w ±6 dni jej dnia, operacje zrobione
  z każdej boi), nie przebieg po wszystkich bojach dla każdej z nich przy każdym odmalowaniu. Jedna kolejność płatności
  jednego dnia (`byPaymentDay` – indeks Ładowni i płatności sprzed startu w silniku). Wynik bez zmian (test równości ze
  stanem liczonym jak dotąd). Przegląd 3 N3 (7, 8): `pastStateOf` tylko czyta `pastStates` (jedna droga – ta, której
  używa panel); dopasowanie dni okna nie kopiuje zbioru operacji zrobionych z boi (własny zbiór dopasowanych w oknie).
