---
paths:
  - "src/renderer/**"
---

# Okno (renderer)

- Wygląd 6a (D116, od 1.25.0; W1 – T740–T747): tokeny jasny / ciemny w jednej tabeli `@shared/theme` (`THEME_TOKENS`),
  te same wartości w `styles/index.css` (`@theme static` – jasny, `:root[data-theme='dark']` – ciemny; zgodność pilnuje
  `w1-theme.test.ts`). Klasy bez zmian nazw (`bg-panel`, `text-muted`, `text-up`…) plus `tint`, `side`, `selected`,
  `on-accent` (tekst na `bg-accent`). Tryb (D114): `data-theme` na `html` z `prefs.theme` komputera („Systemowy” według
  systemu) – `installLook` przed pierwszym `render()`; proces główny ustawia `nativeTheme.themeSource` i tło okien.
  Telefon zawsze według systemu. Pola wyboru, suwaki – jedna reguła `accent-color` w `styles/index.css` (D149). Kolory rysowane skryptem (wykresy) tylko z `lib/theme.ts` (`useChartColors`); wykresy
  to własne SVG (`components/chart/`: skale, osie, `useChartSize`; D119) – szerokość z `ResizeObserver`, napisy w px (12, telefon 11), nigdy
  `viewBox` skalujący tekst; hex / `rgb(` w `src/renderer` i `src/mobile` poza nim pada w teście. Bez wyjątków (po W2): Prognoza
  wieloletnia (punkty miesięczne z `Forecast.monthsNet`, zakupy celów z `Forecast.purchases`), „Kiedy wydajesz” (rampa kwantylowa,
  na telefonie pory dnia z `data-hours`; wybór komórki `selectionKey`) i Przepływ (kolory wg roli: `nodeRole` / `linkRole` w
  `sankeyLayout.ts`); geometria czysta w `features/intel/*Geometry.ts`, test w `tsconfig.web.json`.
  Inter 400 / 600 (bez 500 – `font-semibold`), liczby `.num` z cyframi tabelarycznymi; bez gradientów i cieni; fokus
  2 px akcentem z odstępem 2 px; promienie 8 px (przyciski, pola), 6 px (`chip`), 4 px (`kbd`); animacje ≤ 160 ms.
  Kontrast tekstu ≥ 4,5 : 1 na każdej powierzchni w obu trybach (test). E2E: Playwright emuluje „light” – „Systemowy”
  w teście to jasny, chyba że `page.emulateMedia({ colorScheme: null })`.
- Nawigacja: menu boczne (D44, inaczej niż pasek u góry w ICTTJ); reszta komponentów jak ICTTJ (`components/`).
  Skorupa 6a (W2, T748–T751): menu 224 px na `bg-side`, wiersze 32 px bez podtytułów (podtytuł i skrót w `title`), Import pod
  kreską z „Do zrobienia”, Synchronizacją, Ustawieniami i ICTTJ; na dole stan zapisu (`save-state`) i menu „Folder
  i synchronizacja” (`account-menu`: `data-dir`, szybki wpis, skróty). Nagłówek ekranu – tylko `PageHeader` (`app/PageBar.tsx`
  wypełnia go dla każdej trasy): tytuł 20 px, data i „dzień N z M”, ‹ miesiąc › (`store/pageHeader.ts` `useHeaderMonth` albo
  okres Operacji), szukaj z Ctrl+K (`open-palette`), „Nowa operacja” (`newEntry`, RD `szybki-wpis.md`); ekran nie rysuje własnego
  `<h1>`. Panele: karta z linią i promieniem 8 px, odstęp 24 px (siatki `data-columns` z bokami 32 px). Ostrzeżenie –
  `warn`, nigdy akcent (akcent = wpływ, wybór, główny przycisk).
- Ekrany 6a (W3, T752–T757): **Pulpit** – pas „Na dziś zostało” (`DayStrip`, `bg-tint`, liczba 32 px; `bridge-energy`, `bridge-month-today`),
  `MonthBar`, koperty jako kafle (`EnvelopeBars`: reszta z limitu, pasek 4 px bez znaczników, „+X zł ponad tempo” w `warn`),
  kolumna „Do zrobienia (N)” (panel o nazwie `Podsumowanie dnia`), Stan budżetu, Konta; tytułu i „Nowa operacja” ekran nie rysuje.
  Nad panelami (też telefon) jednorazowa propozycja „saldo na start: 0 zł” (D143, `bridge/cashStart.ts`) dla każdego konta
  bez salda otwarcia z historią sprzed startu (`cashStartGaps`, D161; nazwy – `cashStartWhose`: „Saldo Gotówki”, „Saldo konta
  „X””, „Salda kont „A” i „B””, zarchiwizowane o nazwie innego konta – „(zarchiwizowane)”), jedna dla wszystkich, jedna
  odpowiedź: tylko gdy dotyczy,
  `settings.budget.cashStart` puste (kreator od 1.28.0 zapisuje `wizard` razem ze startem), start
  sprzed dziś i sprzed wydania 1.27.1 (`CASH_WIZARD_SINCE`, T928), nie przy `startLeft` ani bez `writesInBackground`, ani przy
  pliku `balances/` z problemem (saldo może być w nim), na telefonie z kopią z teraz (`copyIsNow`) – inaczej drugie saldo;
  konto spoza podglądu – „Ustaw 0 zł” i „Zostaw” odmawiają ze słowem (nic nie zapisane); powód w oknie – `cashStartWhy`
  (słowa kreatora tylko dla Gotówki i zarchiwizowanych); saldo `cashStartOpeningId`, póki nietknięte, ustępuje każdemu
  innemu saldu otwarcia konta (`laterOpening`, T989; dwa urządzenia –
  jeden rekord, ewentualnie kopia synchronizacji z tą samą treścią); podgląd skutku (`cashStartEffect`), „Ustaw 0 zł” albo „×” =
  „Zostaw bez zmian”, oba z „Cofnij”; odpowiedź w `settings.budget.cashStart` (fi.json – nie wraca na żadnym urządzeniu).
  **Operacje** – cztery liczby (`operations-sums`), baner `bg-tint` z „Pokaż tylko te” i przełącznik Wszystkie / Do uzupełnienia
  (znacznik `uncategorized` – jedno znaczenie z filtrem „bez kategorii”), menu okresu `operations-period-menu` (strzałki miesiąca
  – tylko pasek, `header-month-*`), lista nadal wirtualna (wiersz 45 px, `ROW`), kolumny w kolejności 6a (kategoria przed kontem),
  brak kategorii / wpływ do podziału to przycisk w komórce (`operation-row-categorize`, `operation-row-dock`). „Do uzupełnienia”
  ma własny wiersz (`QueueRow`, 52 px, mierzony; telefon `PhoneQueue`): podpowiedzi stałe na czas widoku, załatwione zostają z „Cofnij”
  (`queue.ts` – widok to obiekt filtra; liczby i eksport tylko z czekających – T1040). Okno < 1200 px
  (D149): edytor leży nad listą pełnej szerokości – tylko nad jej obszarem (`operations-area`), z otwartym edytorem obszar ma min. 440 px (kolumna przewija dalej), klasy `max-[1200px]:` (v4:
  `< 1200`, nigdy 1199) (`operations-details`, „×” `operation-close`, Esc z fokusem w nim albo na
  liście) – E2E (Windows CI 1024 px) klika wiersz w dacie (`ROW_DATE`) i zamyka go przed tym, co pod nim (`closeDetails`,
  `tests/e2e/forms.ts`). Sankey: środkowy węzeł bez miejsca – krótka nazwa i kwota pod nią (`screenLabel`). **Plan miesiąca** –
  miesiąc w pasku przez `useHeaderMonth` (telefon, bez paska, zostaje przy własnym przełączniku `month-prev` / `month-next`),
  podpowiedź `month-cover-hint` otwiera to samo okno „Pokryj…” co koperta, źródła w kolejności `coverSources` (`calc/cover.ts`:
  planowe przed codziennymi – także każdy następny przycisk „Pokryj z …”). Kontrolki 32 px (bez `h-[22px]` / `h-[24px]` / `h-[26px]`),
  teksty 12 / 13 / 14 px, bez wersalików; ostrzeżenia w `warn`, przekroczenia w `down`.
- Pozostałe ekrany (W4, T758–T763): bez własnego tytułu – narzędzia dawnego wiersza tytułu (zakładki, okres, „ostatni import”)
  w pasku treści `px-8 pb-4` pod nagłówkiem; elementy poza panelami `px-8`, siatki `Columns` bez własnego `px-4`; kontrolki
  32 px (bez `h-[22px]`…), tekst nie mniejszy niż 12 px, ramki ostrzeżeń i informacji `rounded-lg`, informacja `bg-tint border-line`;
  kolor stanu: `warn` ostrzeżenie, `down` błąd i przekroczenie, akcent tylko wpływ / wybór / akcja; zasłona okna – `scrim`;
  zakładki ekranu jak „Wszystkie / Do uzupełnienia” (`bg-selected` z białą pigułką); długa tabela w panelu chowa kolumny
  kontenerowym `@[640px]:` zamiast ściskać nazwę.
- Zwykłe nazwy pojęć (D113, D117; tabela w `docs/specyfikacja.md`, „Nazwy”) – bez metafor gry i terminów ICT; pilnuje `tests/unit/no-game-words.test.ts`.
- Nowy wpis jest szkicem do pierwszej edycji; opuszczenie ekranu nigdy nie gubi zmian. Sklepy w `store/` (zustand,
  autozapis jak ICTTJ), ekrany w `features/<ekran>/`.

- Pola kwot, dat, godzin, miesięcy i nazw zapisują po wyjściu z pola (`AmountField`, `DateField`, `TimeField`,
  `MonthField` – w spoczynku słownie „listopad 2026”, po fokusie RRRR-MM, `NameInput`; `DateField` z `allowEmpty` ma pusty koniec okresu); teksty przez `useTextDraft` (Enter / Ctrl+Enter zatwierdza, Esc cofa). Akcja czytająca
  formularz woła najpierw `commitActiveField` (`store/ui.ts`, T34).
- Formularz nowego wpisu zapisuje Enter (D167): `useEnterSave({ save, missing })` (`lib/enterSave.ts`) na elemencie wokół pól,
  `save` ten sam co przycisk (z „Cofnij”), obok `EnterHint`; pole wielowierszowe, `select` i otwarta lista mają własny Enter.
  **Pułapka:** E2E po wpisaniu ostatniego pola daje `Tab` / `blur()`, nie Enter – Enter już zapisał. Przekroczony limit to
  zdanie nad przyciskiem, nigdy drugie pytanie. Przycisk, po którym pod kursor wchodzi następny – `useOneClick(grupa)`.
  Całe okno: przytrzymany Enter działa raz (`lib/heldEnter.ts`, T1085), drugi klik dwukliku w inny element niż pierwszy
  przepada (`lib/clickEcho.ts`, T1090) – przycisk zmieniający sens w miejscu ma inny `key`.
- Szkice formularzy w pamięci okna (`store/drafts.ts` `useDraft`); zmiana folderu je czyści. **Pułapka (AP-8):** wpisana
  wartość w `useState` komponentu ginie przy zmianie ekranu – pole, które coś wpisuje, to szkic; pytanie przed zmianą
  („Zmień mimo to”) nie żyje w komponencie, tylko w sklepie i liczy się jako niezapisane (`store/guard.ts`, T319);
  odpowiedzi kreatora – szkic w `localStorage` per folder.
- „Zapisano.” tylko po zapisie na dysk (`writeNow`, T317); w folderze tylko do odczytu – powód (`status.readOnlyReason`).
- Kwoty zawsze przez `plnText` / `signedPln` (maska ukrytych kwot jest czytana przy rysowaniu – wiersz w `memo` z kwotą
  sam subskrybuje `prefs.hideAmounts`) i `formatPln`; liczebniki przez `plural` / `countLabel`.
- Selektory zustand zwracają prymitywy albo istniejące referencje (nowy obiekt w selektorze = pętla renderów).
- Globalne części okna poza ekranem (okna, paleta, pytania, toasty, pasek – w `App.tsx` i `Shell.tsx` telefonu) każda
  w `WindowBoundary` z wpisem w `windowGuards.ts` (T707): błąd widoku (też przy pierwszym rysowaniu) zamyka ją w jej
  sklepie (`onClose`) z toastem i rysuje raz od nowa; błąd znowu przed dobrym rysowaniem – cała kolejka porzucona
  (`onGiveUp`, domyślnie `onClose`; pytania – jak „Anuluj”), jeden toast, część schowana; bez zamknięcia – ukryta do
  zmiany `resetKey`. „Dobre rysowanie” liczy znacznik `Drawn` po efektach części (nigdy `componentDidUpdate` – błąd
  w `useEffect` dawał pętlę). Nowa globalna część – nowy wpis i granica (`g6-2-window-wiring.test.ts`).
- Długie listy po 100 (`ShowMore`), wiersze w `memo`; okna przez `Modal` (portal ze stosem, Esc zamyka wierzchnie).
  Fokus uwięziony w oknie i wraca po zamknięciu (`useFocusTrap`, T442) – własna nakładka (paleta, F1) też go używa.
- `Badge` nigdy nie łamie linii (brak miejsca – „…”, całość w `title`); znacznik będący zdaniem – `wrap` (T905).
- Usunięcia i zmiany zbiorcze z „Cofnij”; przy ważnych rekordach `HistoryButton`.
- Zmiany grupowe, menu PPM i pasek zaznaczonych Operacji – `.claude/rules/operacje.md`.
- **Kategoria i kontrahent (Z7, T541):** pole kategorii w edytorze, szybkim wpisie, pasku zbiorczym i oknie reguły tytułu
  to `CategoryField` / `CategoryCombobox` (`role="combobox"`, lista `listbox` w portalu `AnchoredList`, `data-value` =
  id), nie `<select>` (import, Ładownia i boje zostają przy `CategorySelect` – setki pól, W17); dane i szukanie –
  czyste `operations/pick.ts`. Lista otwarta ma własny Enter (wybór, nic nie zapisuje) i własny Esc (`ownsEscape`:
  `Modal` i Esc szybkiego wpisu go pomijają); Enter przy zamkniętej otwiera ją, w szybkim wpisie zapisuje
  (`enterOpens={false}`). Kontrahent – `CounterpartyField` (podpowiedzi z historii, maks. 8, Enter
  tylko po strzałce). „Podziel…” – `SplitMenu` (przycisk z menu – `MenuButton`), także w szybkim wpisie (`quick-split-menu`).
  Menu PPM Operacji szuka kategorii własnym polem (`search` w `operationsMenuModel.ts`, `categoryQuery`; T554).
  Lista w portalu ustawia `aria-controls` na polu – `Popover` ignoruje klik tylko w listę swojego pola (`inOwnList`, T553).
  Słowa finansowania domownika w komunikatach – tylko `financeLabel` / `financeLabelInline` (`@shared/financeWords`,
  T552); lista finansujących (`financersText`) zostaje przy słowie pola „finansuje:”.
- **Nowy wpis za sklepem (D167, od 1.29.0):** kategoria i konto szybkiego wpisu i nowej operacji zmieniają się razem ze
  sklepem, dopóki nie wybrano ich ręcznie – jedna reguła `shopHint` + `followShop` (`calc/shops.ts`), stan `ShopFill`
  (okno: `Draft.fill`; edytor: `entryFill`, zmiany nazwy, tytułu i kwoty przez `updateShopOf`, wybór – `markEntry`), nigdy
  „wstaw, gdy puste”. Pytanie „Plan czy impuls” i „?” – `asksImpulse` z `unusual` (`useUnusual`), same przyciski od progu –
  `offersImpulse`. „reszta” podziału – `withRest`.
- **Pole kwoty (`AmountField`, D167):** pierwszy klik w podświetloną kwotę jej nie rusza, drugi stawia kursor. Kursor
  w kwocie po kliknięciu – w tym samym kliknięciu (`flushSync` + `focus`), nie w efekcie: ginie cyfra, a iPhone chowa
  klawiaturę. **Pułapka:** przy `onDraft` (wartość na żywo) `value` jest już wpisaną kwotą – porównanie z nim gubiło zapis.
- Zapis zablokowany przy folderze tylko do odczytu albo w trakcie przełączania (`canWrite`, `useFolderLocked`);
  zapisy zwracają boolean.
- `data-testid` w kebab-case z prefiksem ekranu (`operation-…`, `import-…`, `quick-…`, `phone-…`); stan w `data-*`
  (`data-state`, `data-kind`), nie w tekście.
- Skróty: Ctrl+1…0 ekrany, Ctrl+N nowa operacja (szybki wpis, w Operacjach edytor), Ctrl+S zapis, Ctrl+Shift+4 ($) ukrycie kwot, Ctrl+Shift+M
  „Do zrobienia”, Ctrl+K paleta, Alt+← / → wstecz / dalej, Ctrl+Plus / Minus / Shift+0 rozmiar; ściągawka F1. Format skrótu
  w menu, palecie, pasku i F1 – tylko `components/shortcuts.ts` (`KEYS`, `pageKeys`; T537). W edytorze operacji
  Ctrl+Enter zapisuje i zaczyna nowy wpis (UX-73) – wyjście z pola zapisuje i zostawia wpis otwarty.
- Pliki z problemami (21.12.2026): baner, licznik „Synchronizacja” i „Do zrobienia” liczą błędy tylko przez
  `fileErrorCount` (`app/syncNotices.ts`) – plik nieczytelny teraz (`unreadable`) to osobny łagodny baner, nie błąd; jego
  wiersz w Synchronizacji (`ProblemRow`) też wyciszony – plakietka `default`, opis `text-muted`, `data-state="pending"` (D148).
- Toasty (T537): czas domyślny `toastMs` (długość tekstu, błąd dłużej), mysz nad toastem go wstrzymuje; podane `ms` to
  minimum, `also` – drugi przycisk. Kilka toastów z „Cofnij” naraz – E2E szuka właściwego po tekście (`getByTestId('toast').filter(…)`).
- Zakładki pamiętane na komputerze (`localStorage` z `try/catch`): grupy Ustawień – `settings/settingsNav.ts`
  (`SETTINGS_GROUPS`, `fi.settings.tab`, T543), zakładka i okres Analiz – `intel/tabs.ts` (`useIntelUi`, T539, D167).
  Trasa Ustawień w historii trzyma zakładkę po nazwie (`resolveRoute` w `navigate`, T553).
- **Ctrl+K (D167):** panel, lista albo zakładka – wiersz w `palette/places.ts`, ustawienie – `settingsItems.ts` (`panel` / `field`);
  Enter prowadzi `focusPlace`. Panel z miesiącem albo liczbą w tytule ma stałe `name`. Z listy (`toggles.ts`) przełącza się tylko
  to, co jest w prefs komputera; budżet, kwoty i usuwanie – zawsze pole albo okno.
- Eksport CSV / Excel / PDF – tylko `runExport` (`lib/exportFile.ts`; main: `export/saveExport.ts` – folder zapamiętany, „ (2)”).
- Pieniądze oddane do ręki przez domownika – `CashRepay`: prosty dług (`cashDebtOf`) zapisuje wprost, z „Cofnij” (całość
  jednym kliknięciem albo „Inna kwota…”), nieprosty – szkic `newOperation` w edytorze (T547, T1023). Liczby rozliczeń tylko
  z `calc/`. Panel i każdy link do niego („rozlicz na Radarze”) – tylko według `settlementsShown` (`radar/settlements.ts`).
- Saldo porównywane z bankiem – tylko `BalanceCheck` („Zgadza się” zapisuje wyłącznie pokazaną kwotę, `confirmShown`);
  kwota wpisywana w miejscu przycisków wiersza – `AmountAsk`.
- Ekrany komputera są używane też na telefonie – układ przez `CompactContext` / `Columns`, bez osobnych kopii ekranów.
- Wieczorne dopisanie (D167): zamyka je każdy wydatek z tego dnia (`eveningState`), okno niczego nie zapisuje w folderze.
  Po północy (D142) pasek, drzemka (wzięta przed jego nocą – do jego godziny, nigdy godzina sprzed północy) i „Dopisz”
  dotyczą dnia wieczoru (`eveningDayNow`); „Dopisz” – szybki wpis na ten dzień bez godziny (`quickOpenOn` →
  `QuickData.draftDay`, jak „wczoraj”; nowe dane tego otwarcia – `keptDay`).
- **Jedna lista spraw (W1, od 1.29.0):** Pulpit, ekran „Do zrobienia” (trasa `inbox`), licznik, odłączone okno, telefon,
  Raporty i odsłuch czytają tylko `useMatters` (`inbox/state.ts` nad `calc/matters.ts`; licznik = grupa `todo`). Nowa sprawa:
  pozycja `briefing` albo `inboxItems` (tam próg i klucz powiadomienia), miejsce w `ORDER`, przyciski w `matterActions.ts`
  (dwa i „…”, zapis z „Cofnij”); pytana w karcie „Nowy miesiąc” – jej klucz w `hidden`. Import z ustawień tylko przez
  `importsOf`, saldo do sprawdzenia przez `balanceDue` (`calc/briefing.ts`); „czy już przyszło” – `noticeSent`, nie sam klucz.
- **Karta „Nowy miesiąc” (W6, k12):** Pulpit, dni 1–7 (`calc/newMonth.ts`, `bridge/newMonth*.ts`): kwoty z silnika policzone
  z rekordami, które zapisze „Zatwierdź miesiąc” (`withApproval`), nigdy z własnej sumy; `settings.budget.monthApproved`
  wspólne, „Ukryj do jutra” na urządzeniu. Zapis z drogą powrotną bez toastu: `writeLoot`, `writeDocking`.
- **Nic po cichu (AP-15, T400):** odmowa i przycięcie mają komunikat przy polu (w oknie szybkiego wpisu toasty bez przycisku idą do stopki;
  Enter wstrzymuje tylko odmowa, słowo o przycięciu z tego samego działania wraca z „Zapisano” – T413, T417).
  `NumberField` mówi sam (`range`), kwoty `amountRefusal`, zakres „od / do” – `orderRange` (zamiana ze słowem), limit długości
  – `LimitHint` (pola z `maxLength`), wyłączony przycisk podaje powód obok. Esc w polu = cofnięcie wpisu; w szybkim wpisie
  Esc = „×” (szkic zostaje).
- **Cofnij i potwierdzenia (AP-22, T401):** usunięcie, rozłączenie i zrzut mają toast „Cofnij” (min. 8 s); działanie
  nieodwracalne z aplikacji (Kosz – poza plikiem banku, D5; token) – `ConfirmButton`, nigdy własny dwuklik. „Cofnij” cofa tylko
  to, co nadal jest jak zostawiło je działanie – zmienione od tego czasu zostaje ze słowem (`undoKept`, T418); nowy
  „Cofnij” – przez `store/undo.ts` (`asLeft` – rekord jak po działaniu, `undoable` – podział i słowo; T642; operacja
  policzona w saldzie potwierdzonym po niej zostaje ze słowem – dodana `keptConfirmed`, zmieniona `movesConfirmed`); odmowa
  nigdy nie zostawia połowy: drugi krok „Cofnij” dopiero po usunięciu na dysku (`deleteOrSay(…).then`) albo wszystko naraz
  i powrót całości (`writeDocking` – kolejny podział ma swoją operację), i tylko, gdy następny klik nie zapisał tego samego
  (te same id – `leftNow`, `asLeft`). „Cofnij” wielu usunięć (`deleteManyWithUndo`): `saveFirst` (odmowa nie cofa
  niczego), decyzja raz w `onUndo()` (`UndoWith.stay`), przywrócenie (przerwane w połowie – reszta zostaje usunięta, toast
  „Przywrócono k z n”), grupa `UndoWith.together` wraca cała albo jej przywrócone idą znowu, zawsze `UndoWith.back` tylko
  dla id, które wróciły – bez ponownego `asLeft`.
- **Teksty (AP-23, T403):** daty tylko `plDate` / `plDateTime` (dd.mm.rrrr – nigdy ISO ani `toLocaleString`), liczby z
  przecinkiem i minusem „−” (`decimalText`, `percentText`; stopa oszczędności `rateText` zawsze z jednym miejscem),
  liczebniki `countLabel` / `salariesText`, imiesłów zgodny z rzeczownikiem. Kody decyzji (D…, T…, B…, F…, AF-…) i „spec”
  tylko w komentarzach (`tests/unit/ui-no-codes.test.ts` pada na każdym w tekście); numer wersji („przed 1.7.0”) też –
  tekst mówi, co się zmieniło („zapisany dawniej …”, UX-67). Błąd systemu, JSON, ZIP i zod
  przechodzi przez `plainError` (`errorMessage` w oknie robi to sam); nowe pojęcie – do `GLOSSARY` (zwykła nazwa, D117), nowa linia
  Stanu okrętu – dymek z `glossaryOf`.
