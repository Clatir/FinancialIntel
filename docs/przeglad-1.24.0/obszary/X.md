# Obszar X – UX i UI telefonu oczami użytkownika

Metoda: `npm run build:mobile:e2e` (1.24.0, `out/mobile`), własne skrypty Playwright poza repozytorium
(`/tmp/przeglad/x/x.spec.ts`, `k.spec.ts`, dane `seed.ts` – 7 miesięcy budżetu, 4 kontenery, 3 cele, folder ICTTJ z 3
wypłatami), Chromium, 390×844 i 375×667, deviceScaleFactor 1. Zrzuty: `/tmp/przeglad/x/shots/p390/` i `…/p375/`
(ok. 135 na rozmiar), arkusze po 3 zrzuty: `/tmp/przeglad/x/sheets/`. Pomiary automatyczne każdego zrzutu (cele < 44 pt,
tekst < 11 px, elementy poza szerokością, słowa klawiatury): `/tmp/przeglad/x/audit-summary.txt`; klawiatura udawana
jak w `phone-klawiatura.spec.ts` (336 / 260 px): `shots/*/kb-klawiatura.txt`.

## Pokrycie

- Przeszedłem i obejrzałem: logowanie (puste / złe id), folder (zła nazwa, brak sieci), pierwsza kopia, Mostek (cały,
  ukryte kwoty), szybki wpis (pusty, wypełniony, waluta, cisza nocna), Operacje (lista, 2 miesiące wstecz, filtry,
  szukanie, zaznaczanie, edycja, nowa, „Usuń na pewno”), Meldunki (z ICTTJ i bez, pary przelewów), „Więcej”, Plan
  miesiąca, Radar (lista, kalendarz), Ładownia (+ edycja, nowy kontener), Mapa gwiezdna (+ nowy cel, archiwizacja),
  Dowództwo, Wywiad (4 zakładki), Ustawienia budżetu (5 zakładek), Telefon, rozmiar tekstu 130 % (Mostek, Operacje,
  wpis, Ładownia, Plan, „Więcej”), dokowanie (panel, 3 arkusze, Meldunki, Telefon → folder ICTTJ), brak sieci, konflikt
  z komputerem, wygasłe logowanie (+ inne konto), pusty folder bez budżetu, klawiatura nad 9 polami.
- Pliki przeczytane w całości: `src/mobile/app/Shell.tsx`, `PhoneScreens.tsx`, `Connect.tsx`, `src/mobile/phone.css`,
  `src/mobile/index.html`, `.claude/rules/telefon-ekrany.md`, speki `phone.spec.ts`, `phone-*-shots.spec.ts`, fixtury.
  Częściowo (Grep + fragmenty): `PhoneInbox.tsx`, `PhoneOperations.tsx`, `PhoneSettings.tsx`, `QuickApp.tsx`,
  `BridgePage.tsx`, `Toasts.tsx`, `store/ui.ts`, `MonthSankey.tsx`, `keyboardInset.ts`, `docs/iphone.md` (118–150).
- **Nie sprawdzono:** WebKit / prawdziwy iPhone (niedostępny) – notch i pasek domowy (`env(safe-area-inset-*)` w
  Chromium = 0, więc „miejsce na treść” jest zawyżone o ok. 81 pt na iPhonie 13), natywna klawiatura i natywne pola
  daty / godziny, systemowy „Większy tekst”, VoiceOver, powiadomienia iOS, AltStore. Nie przeszedłem: ekran duplikatów
  (meldunek nie pojawił się w danych próbnych), pożyczki i boje z danymi, domownicy z danymi, tryb tylko do odczytu,
  baner „kopia tylko w pamięci”, okno „zmiany z drugiego komputera” (`RemoteChangesDialog`). Zrzut pól godziny w
  „Telefon” pokazał „09:00” przy wartości 21:00 – uznaję za artefakt przeglądarki testowej (pole 12-godzinne ucięte),
  nie zgłaszam; warto zerknąć na iPhonie z zegarem 12 h.

## Znaleziska

### X-1 · medium · Operacje, „Zaznacz” na małym telefonie: pasek zmian zasłania listę – zostaje jeden wiersz
- Gdzie: `src/mobile/app/PhoneOperations.tsx:173` (lista), `:186` (`max-h-[45%]` paska `phone-bulk`), `:159`.
- Scenariusz: 375×667, Operacje → „Zaznacz” → dotknij pierwszej operacji. Pasek zmian ma 255 px (treść 290 – sam się
  przewija, ostatni rząd „Odznacz” ucięty), nagłówek ekranu rośnie do 288 px (przyciski w dwóch rzędach). Lista:
  288–358 px = **70 px, jeden wiersz**; kolejne operacje trzeba zaznaczać, przewijając okienko wysokości wiersza. Na
  iPhonie SE z paskami systemu jeszcze mniej. Na 390×844 zostają 4 wiersze (236–552) – używalne.
- Dowód: pomiar `shots/p375/kb-klawiatura.txt` („bulk: listTop 288, listBottom 358, bulkScroll [290,255]”); zrzuty
  `/tmp/przeglad/x/shots/p375/k-4a-zaznaczone-1.png`, `/tmp/przeglad/x/shots/p375/c5-zaznaczanie.png`; porównanie
  `/tmp/przeglad/x/shots/p390/c5-zaznaczanie.png`.
- Pewność: wysoka (układ nie zależy od silnika); na prawdziwym SE wynik może być tylko gorszy.
- Założenia: użytkownik ma albo będzie miał mały iPhone (SE / mini); na 390×844 problemu nie ma.
- Propozycja poprawki: pasek zwinięty do jednej linii („Zaznaczone: 2 · −30,00 zł · Zmień…”), pełne pola w arkuszu od
  dołu; albo przyciski CSV / Excel schowane na czas zaznaczania. Ryzyko: E2E `phone-ic.spec.ts` (bulk) do poprawy.
- Test, który dziś pada: E2E 375×667 – po zaznaczeniu jednej operacji `operations-list` ma ≥ 3 wiersze wysokości.
- Widoczne dla użytkownika?: tak. **Oczywisty błąd (bez decyzji)** co do faktu; kształt paska – **wymaga decyzji D**.

### X-2 · medium · Cisza nocna w szybkim wpisie: komunikat ucięty, a pole i potwierdzenie są pod ekranem
- Gdzie: `src/renderer/features/quick/QuickApp.tsx:550` (odmowa), `:1100` (`truncate` na `quick-message`), `:1085`,
  `:1089` (notatka i pole wyboru na końcu formularza).
- Scenariusz: 23:00–05:00, „+ Wpis”, kwota, „Zapisz”. Na dole pojawia się „Cisza nocna: potwierdź zakup i wpisz krótko,
  dlac…” (ucięte wielokropkiem), wpis się nie zapisuje. To, co trzeba potwierdzić, jest na końcu formularza: na 375×667
  pole „Dziennik kapitański” na y = 700–744, pole wyboru 759–781 – **poniżej ekranu (667)**, formularz sam się tam nie
  przewija. Na 390×844 mieszczą się na samym dole (652–733), ale zasłania je każdy dymek (dymki stoją 64 px nad dołem
  także nad arkuszem wpisu, gdzie menu nie ma). Użytkownik widzi przycisk, który „nie działa”.
- Dowód: `shots/p375/kb-klawiatura.txt` („night: note [700,744], ok [759,781], msgCut true, vh 667”); zrzuty
  `/tmp/przeglad/x/shots/p375/k-1b-wpis-noc-bez-klawiatury.png`, `/tmp/przeglad/x/shots/p390/b9-wpis-po-zapisie.png`
  (ucięty tekst i dymki na polu wyboru).
- Pewność: wysoka dla 375×667; dla 390×844 dotyczy tylko ucięcia tekstu i zasłonięcia dymkiem.
- Założenia: brak – stan odtworzony o 01:30 czasu warszawskiego.
- Propozycja poprawki: po odmowie przewinąć do pola „Dziennik kapitański” i ustawić w nim kursor; komunikat w dwóch
  liniach (bez `truncate` na telefonie); dymki w arkuszu wpisu nad stopką, nie na formularzu. Ryzyko małe.
- Test, który dziś pada: E2E z zegarem 01:00, 375×667 – po „Zapisz” `quick-night-ok` jest w widoku, a
  `quick-message` ma `scrollWidth ≤ clientWidth`.
- Widoczne dla użytkownika?: tak. **Oczywisty błąd (bez decyzji).**

### X-3 · minor · Słowa klawiatury na telefonie: stopka szybkiego wpisu i dymek „Ukryj kwoty”
- Gdzie: `src/renderer/features/quick/QuickApp.tsx:1111` („Enter – zapisz · Ctrl+Enter – zapisz i następny · Esc –
  zamknij”); `src/renderer/store/machine.ts:135` („Kwoty ukryte (Ctrl+$ pokazuje).”); w `title` przycisków (nie
  pokazują się po dotknięciu, czyta je VoiceOver): `BridgePage.tsx:535` „Meldunki do rozpatrzenia (Ctrl+Shift+M)”,
  „… Wywiad (Ctrl+9)”, „Zamknij (Esc)” w szybkim wpisie.
- Scenariusz: otwórz „+ Wpis” – stopka mówi o Enter / Ctrl / Esc; dotknij „zł” na pasku – dymek mówi „Ctrl+$”.
- Dowód: `/tmp/przeglad/x/shots/p390/b4-wpis-pusty.png` (oba naraz), `/tmp/przeglad/x/shots/p390/g9-wpis-130.png`;
  `audit-summary.txt`, sekcja `keys`. Reguła: `.claude/rules/telefon-ekrany.md` („Bez słów klawiatury i myszy”);
  test `NO_KEYS` obejmuje tylko dokowanie i ekrany iD (`phone-dok.spec.ts:12`, `phone-id.spec.ts:13`).
- Pewność: wysoka.
- Założenia: brak.
- Propozycja poprawki: w `compact` stopka pusta albo „Zapisz i następny” jako przycisk; dymek bez nawiasu; `NO_KEYS`
  na szybkim wpisie, Mostku i dymkach. Ryzyko: żadne.
- Test, który dziś pada: `expect(await page.getByTestId('phone-quick-sheet').innerText()).not.toMatch(NO_KEYS)`.
- Widoczne dla użytkownika?: tak. **Oczywisty błąd (bez decyzji)**; przycisk „Zapisz i następny” – **wymaga decyzji D**.

### X-4 · minor · Trzy różne liczby meldunków: Mostek „10 meldunków ›”, menu 9, Meldunki „9 meldunków”
- Gdzie: `src/mobile/app/PhoneInbox.tsx:64-65` (`stageInboxCount(all.length)` – wszystkie), `:67-68` (ekran i licznik
  menu – tylko te, które telefon ma); `src/renderer/features/bridge/BridgePage.tsx:532-538`; `Shell.tsx:161`.
- Scenariusz: budżet z wpływem z XTB, telefon bez folderu ICTTJ (albo z konfliktem folderu): Mostek pokazuje „10
  meldunków ›” (po konflikcie 11, po wygaśnięciu logowania 12), licznik w menu 9, ekran po dotknięciu „9 meldunków” i
  na samym końcu „Na komputerze: 1 meldunek”.
- Dowód: `shots/p390/kb-dodatki.txt` („inbox header: Meldunki | 9 meldunków … badge: 9 / bridge link: 10 meldunków ›”);
  `/tmp/przeglad/x/shots/p390/b1-mostek-1.png`, `/tmp/przeglad/x/shots/p390/i4-po-konflikcie-mostek.png` (11 i 9),
  `/tmp/przeglad/x/shots/p390/m-1-meldunki-koniec.png`.
- Pewność: wysoka.
- Założenia: komentarz w `PhoneInbox.tsx:63` mówi „ta sama liczba co Mostek” – rozjazd nie wygląda na zamierzony.
- Propozycja poprawki: Mostek na telefonie liczy `items.length` (albo „9 meldunków · 1 na komputerze”). Ryzyko małe.
- Test, który dziś pada: E2E – `briefing-reports[data-count]` = `phone-nav-inbox[data-badge]`.
- Widoczne dla użytkownika?: tak. **Oczywisty błąd (bez decyzji).**

### X-5 · minor · Stałe nagłówki zjadają ekran: Plan miesiąca 58 % na treść, Operacje przy 130 % – 3,5 wiersza
- Gdzie: `src/renderer/features/month/MonthPage.tsx:119` (nagłówek `shrink-0`), `:149` (baner „Ten miesiąc korzysta z
  planu…” też `shrink-0`); `src/mobile/app/PhoneOperations.tsx` (szukaj, miesiąc, sumy, „Zaznacz / CSV / Excel” nad
  listą).
- Scenariusz: Plan miesiąca z planem odziedziczonym: tytuł, strzałki, „Plan kampanii” i dwuliniowy baner nie przewijają
  się – przewijana treść to 588 z 844 px (70 %), na 375×667 **386 z 667 (58 %)**, przed odjęciem notcha i paska
  domowego. Operacje: lista zaczyna się na 236 px; przy rozmiarze tekstu 130 % na 375×667 widać 3,5 operacji.
- Dowód: `kb-dodatki.txt` („plan scroller: top 227, h 386, vh 667”); `/tmp/przeglad/x/shots/p375/e1-plan-1.png`,
  `/tmp/przeglad/x/sheets/e1.png`, `/tmp/przeglad/x/sheets/s4.png` (Operacje 130 %).
- Pewność: wysoka (pomiar).
- Założenia: brak.
- Propozycja poprawki: w `compact` baner i „Plan kampanii” przewijają się z treścią (zostaje tytuł ze strzałkami);
  w Operacjach „CSV / Excel” do „⋯” albo do filtrów. Ryzyko: testy E2E szukające przycisków.
- Test, który dziś pada: E2E 375×667 – przewijany obszar `page-month` ≥ 65 % wysokości okna.
- Widoczne dla użytkownika?: tak. **Wymaga decyzji D.**

### X-6 · minor · Tekst `text-dim` ma kontrast 2,7 : 1 – a niesie instrukcje
- Gdzie: kolor `--color-dim` `#4f5862` na `--color-bg` `#0b0d10` / `--color-panel` `#111418` (wartości odczytane z
  działającej aplikacji); użycia m.in. `src/mobile/app/PhoneScreens.tsx:122` („Zmiany zapisują się od razu…”), `:161`,
  `QuickApp.tsx:1111`, objaśnienia paneli (390 użyć `text-dim` w `src/renderer`).
- Scenariusz: objaśnienia 11–11,5 px w Ładowni („Opłaty okresowe liczą się…”), Planie, Wywiadzie, Radarze, daty w
  Operacjach, „przydział 52,11 zł · podstawowy 48,38 zł” na Mostku – na telefonie, w dziennym świetle, nieczytelne.
- Dowód: obliczenie WCAG: L(dim) = 0,095, L(bg) = 0,004 → (0,145 / 0,054) = **2,7 : 1** (na panelu 2,6); próg dla
  tekstu 4,5 : 1. `text-muted` `#7a838e` = 5,0 : 1 (w porządku). Zrzuty `/tmp/przeglad/x/shots/p390/e3-ladownia-1.png`,
  `/tmp/przeglad/x/shots/p390/b1-mostek-1.png`.
- Pewność: wysoka co do liczby; waga zależy od oka użytkownika.
- Założenia: ten sam kolor jest na komputerze (wspólny wygląd z ICTTJ) – tam monitor wybacza więcej. T259 („wyższy
  kontrast”) to ustawienie komputera, telefon go nie ma.
- Propozycja poprawki: w `html[data-phone]` podnieść `--color-dim` (np. do ok. `#6b7480`, 4 : 1) albo dać telefonowi
  przełącznik „wyższy kontrast” z T259. Ryzyko: żadne dla logiki.
- Test, który dziś pada: jednostkowy – kontrast `dim` / `bg` z tokenów ≥ 4,5 dla telefonu.
- Widoczne dla użytkownika?: tak. **Wymaga decyzji D.**

### X-7 · minor · Pasek u góry: „zsynchronizowano” 24 pt i „zł” 34 × 28 pt bez powiększonego pola dotyku (znane)
- Gdzie: `src/mobile/app/Shell.tsx:83` (`phone-sync`, `h-[24px]`, `data-dense`), `:141` (`phone-hide-amounts`,
  `h-[28px] w-[34px]`, `data-dense`); `src/mobile/phone.css` – brak `::after` dla tych dwóch.
- Scenariusz: jedyna droga z każdego ekranu do stanu synchronizacji i przełącznik ukrywania kwot mają 24 i 28 pt
  wysokości, tuż pod zegarem iOS – łatwo chybić; przy „offline · 1 czeka” to główny sygnał.
- Dowód: `audit-summary.txt`, sekcja `small` (na każdym ze 135 zrzutów); `/tmp/przeglad/x/shots/p390/b1-mostek-1.png`.
- Pewność: wysoka. **Znane / świadome** (T585: `data-dense` dla pasków telefonu), ale checklista
  `telefon-ekrany.md` mówi „mniejszy przycisk – pole dotyku przez `::after`”, a tu go nie ma.
- Założenia: brak.
- Propozycja poprawki: `::after` z `inset: -10px -4px` na obu (wygląd bez zmian, pasek ma 46 pt). Ryzyko: żadne.
- Test, który dziś pada: `smallTargets` bez wyjątku dla `data-dense`, liczący pole z `::after`.
- Widoczne dla użytkownika?: nie (wygląd ten sam). **Oczywisty błąd (bez decyzji).**

### X-8 · minor · Tabele Wywiadu startują od najstarszego miesiąca; najnowsze kolumny są za krawędzią, bez znaku, że się przewija
- Gdzie: `src/mobile/phone.css` (`html[data-phone] main table` – własny pasek przewijania, T580); ekrany
  `src/renderer/features/intel/SpendingTab.tsx`, `Fuel.tsx`, `ForecastsTab.tsx`, `Forecast.tsx`.
- Scenariusz: Wywiad → Wydatki, okres 6 mies.: „Wydatki w czasie” pokazuje lip, sie, wrz – bieżący i poprzedni miesiąc
  trzeba dociągnąć palcem w bok; „Kurs na 12 miesięcy” ucina trzecią kolumnę („8 000,00 z”), „Prognoza wieloletnia” –
  „optym…”, „Bilans paliwa” – „st…”. Nic nie podpowiada, że tabela się przesuwa.
- Dowód: `/tmp/przeglad/x/sheets/f1.png`, `/tmp/przeglad/x/sheets/f2.png`, `/tmp/przeglad/x/sheets/e6.png`.
- Pewność: wysoka (przewijanie samej tabeli działa – to świadoma decyzja; zgłaszam kierunek i brak wskazówki).
- Założenia: brak.
- Propozycja poprawki: tabele z miesiącami w kolumnach otwierać przewinięte do prawej (najnowszy miesiąc w widoku);
  cień / strzałka na krawędzi, gdy jest co przewijać. Ryzyko małe.
- Test, który dziś pada: E2E – po otwarciu „Wydatki w czasie” kolumna bieżącego miesiąca jest w widoku.
- Widoczne dla użytkownika?: tak. **Wymaga decyzji D.**

### X-9 · minor · Wykresy Wywiadu i Mostka: opisy 9–9,5 px, pola Killzones 17 × 30 pt, pierwsza etykieta osi ucięta
- Gdzie: `src/renderer/features/intel/charts.tsx` / `SpendingTab.tsx` (Killzones), `Forecast.tsx` (osie); krzywa
  majątku na Mostku i w Wywiadzie.
- Scenariusz: Killzones – godziny 9 px, dni 9,5 px, komórka (jedyna droga do szczegółu: dotknięcie → podpowiedź)
  17 × 30 pt; prognoza wieloletnia – osie 9,5 px; krzywa majątku – pierwsza etykieta miesiąca ucięta z lewej („aj”
  zamiast „maj”, „ze” zamiast „cze”).
- Dowód: `audit-summary.txt`, sekcje `tiny` i `small` (`rect[killzone-cell] 17x30`);
  `/tmp/przeglad/x/sheets/f1.png`, `/tmp/przeglad/x/sheets/f2.png`, `/tmp/przeglad/x/shots/p390/b1-mostek-4.png`.
- Pewność: wysoka (pomiar); reguła „tekst ≥ 11 pt” z checklisty obejmuje CSS `.text-[9px]`, tekst SVG jej umyka.
- Założenia: brak.
- Propozycja poprawki: w `compact` czcionka SVG 11 px i co druga godzina na osi; etykieta osi z `text-anchor: start`
  przy lewej krawędzi. Ryzyko małe.
- Test, który dziś pada: `smallTargets` / test tekstu rozszerzony o `svg text` (`font-size ≥ 11`).
- Widoczne dla użytkownika?: tak. **Oczywisty błąd (bez decyzji).**

### X-10 · minor · Konflikt z komputerem: zmiana z telefonu znika z ekranu bez słowa, zostaje „konflikty: 1” (znane)
- Gdzie: `src/mobile/app/Shell.tsx:137` („· konflikty: N”, 11 px), linia w „Telefon” (`PhoneSettings.tsx`,
  `phone-conflicts`); zasada: `docs/iphone.md:19`, `:127-129`.
- Scenariusz: bez sieci zmieniam kwotę „Kiosk Ruch” z 18,00 na 19,50 zł; komputer zmienia tę samą operację na 25,00;
  wraca sieć. Na telefonie operacja ma 25,00 zł, energia dnia zmienia się z 20,61 na 15,11 zł, żaden dymek nie mówi,
  że moja zmiana nie weszła; jedyne ślady to czerwone „konflikty: 1” (11 px) pod nazwą aplikacji i linia w „Telefon”:
  „Konflikty w folderze: 1 – rozstrzygnij je w Synchronizacji na komputerze.” – bez nazwy operacji.
- Dowód: `/tmp/przeglad/x/shots/p390/i3-po-konflikcie-telefon.png`, `/tmp/przeglad/x/shots/p390/i4-po-konflikcie-mostek.png`;
  na OneDrive powstała kopia `…-telefon-20261206T002803Z.json` (wypis z przebiegu). Dane nie przepadają.
- Pewność: wysoka. **Znane** – rozstrzyganie na komputerze to decyzja (`docs/iphone.md`); zgłaszam tylko brak informacji
  w chwili zdarzenia.
- Założenia: brak.
- Propozycja poprawki: dymek w chwili konfliktu („Kiosk Ruch 06.12: komputer zmienił tę operację – Twoja wersja czeka
  w Synchronizacji na komputerze”) i meldunek z nazwą rekordu. Ryzyko: tylko tekst.
- Test, który dziś pada: E2E – po konflikcie widać dymek z nazwą kontrahenta.
- Widoczne dla użytkownika?: tak. **Wymaga decyzji D.**

### X-11 · nit · Teksty: żargon i nazwy niezgodne z menu
- Gdzie i co: `src/mobile/sync/auth.ts:150`, `graph.ts:79` – „Zaloguj się ponownie do OneDrive (Ustawienia telefonu).”
  (ekran nazywa się „Telefon”, a „Ustawienia telefonu” to dla użytkownika ustawienia iOS; komunikat widać też **na**
  tym ekranie); `PhoneScreens.tsx:100` – „(zapisana w fi.json)”; `PhoneSettings.tsx:186` – „(payouts)”, „(forecasts)”;
  `Toasts.tsx:30` – czerwone „Błąd” przed „Brak połączenia – zmiany czekają…” (brak sieci to zwykły stan, nie błąd);
  wiersze „P.”, „T.”, „R.” w panelu Przychody (Mostek, Plan) – bez objaśnienia w zasięgu wzroku.
- Dowód: `/tmp/przeglad/x/sheets/i2.png`, `/tmp/przeglad/x/sheets/g1.png`, `/tmp/przeglad/x/sheets/g4.png`,
  `/tmp/przeglad/x/sheets/i1.png`, `/tmp/przeglad/x/shots/p390/b1-mostek-3.png`.
- Pewność: wysoka. Założenia: brak.
- Propozycja poprawki: „(Więcej → Telefon)” albo bez nawiasu; usunąć nazwy plików i angielskie nazwy folderów; brak
  sieci jako dymek informacyjny. Ryzyko: asercje tekstów w E2E (`phone.spec.ts:150`).
- Test, który dziś pada: test tekstów ekranu telefonu bez `/\.json|payouts|forecasts/`.
- Widoczne dla użytkownika?: tak. **Oczywisty błąd (bez decyzji)**; „P. / T. / R.” – **wymaga decyzji D** (wspólne z komputerem).

### X-12 · nit · Ucięcia przy 390 pt i przy tekście 130 %
- Gdzie i co: data w szybkim wpisie ucięta do „06.12.202” (`QuickApp.tsx:900`, `w-[104px]` przy polu 16 px) – 390 i
  375; tytuł panelu „Kontenery” skrócony do „K..” przy 130 % (Ładownia); „Ostatnie operacje” na Mostku – kategoria
  „Jedzenie · zak…”, nazwa „LIDL SP. Z O.O. SP….” w jednej linii (`BridgePage.tsx:424`; reguła z `telefon-ekrany.md`
  każe w `compact` dwie linie); Radar „Salda kont za 90 dni” – „(06.12)” przy krawędzi; Mapa gwiezdna – przycisk
  historii celu sam w czwartym rzędzie karty (karta 210 pt, 3 cele na ekran); Sankey w Planie – 640 px w oknie 390,
  etykieta środkowa „M… · 1 00”, bez wskazówki przewijania.
- Dowód: `/tmp/przeglad/x/shots/p390/b4-wpis-pusty.png`, `/tmp/przeglad/x/sheets/g7.png`,
  `/tmp/przeglad/x/shots/p390/b1-mostek-3.png`, `/tmp/przeglad/x/sheets/e2.png`, `/tmp/przeglad/x/sheets/e4.png`,
  `/tmp/przeglad/x/sheets/m2.png`.
- Pewność: wysoka (zrzuty); pole daty na iPhonie rysuje WebKit – szerokość może wyjść inaczej.
- Założenia: jak wyżej.
- Propozycja poprawki: pole daty `min-w` według treści; nagłówek panelu bez skracania tytułu w `compact`; wiersz
  „Ostatnich operacji” jak `DeliveryRow`. Ryzyko małe.
- Test, który dziś pada: zrzut 390×844 (reguła mówi wprost, że `fitsWidth` tego nie łapie).
- Widoczne dla użytkownika?: tak. **Oczywisty błąd (bez decyzji).**

## Zalecenia (nie-błędy)

- **Dymki na dotyku** (S): zatrzymanie czasu działa tylko pod myszą (`Toasts.tsx:20-21`), zamknięcie – dotknięciem
  tekstu, bez „×”. Na telefonie: „×” i czas liczony od ostatniego dotknięcia. Wymaga decyzji D.
- **Wybór folderu** (M): krok 2 to wpisanie nazwy z pamięci; dla folderu ICTTJ telefon umie szukać („Szukaj
  ponownie”, kandydaci) – to samo dla folderu danych oszczędza literówek. Wymaga decyzji D.
- **`NO_KEYS` i test tekstu na wszystkich ekranach** (S): dziś tylko dokowanie i iD; skrypt z
  `/tmp/przeglad/x/x.spec.ts` (`audit`) liczy to dla każdego zrzutu – nadaje się na stały test.
- **Zrzuty 375×667 i 130 % w `phone-*-shots.spec.ts`** (S): X-1, X-2 i X-5 widać dopiero tam.
- **Przerywana linia „· dzień 6 z 31 ·”** przy 130 % (S, nit): separatory zostają same na końcach linii
  (`/tmp/przeglad/x/sheets/g5.png`).
- **Dotyk w kategoriach** (S): „×” i kosz przy podkategorii bez podpisu (`/tmp/przeglad/x/sheets/g2.png`) – na
  telefonie podpowiedź z `title` przy przyciskach nie działa (`tipOf` pomija kontrolki); podpis albo `aria-label` + tekst.

## Sprawdzone i w porządku

- Żaden ekran nie wychodzi poza szerokość okna (390 i 375, także 130 %): `docScrollW` = szerokość na wszystkich
  zrzutach, lista `wide` pusta.
- Klawiatura (udawana, 336 / 260 px): kwota i „Zapisz” szybkiego wpisu, notatka edytora, szukanie, saldo w Meldunkach,
  koperta Planu, kwota kontenera, nowy cel, ostatnie pole arkusza dokowania z „Zadokuj” – wszystko nad klawiaturą.
- Cele dotyku: poza X-7 i X-9 każda kontrolka ≥ 44 pt (pola wyboru 22 pt w wierszu-etykiecie 44 pt, przełączniki z
  polem `::after`).
- Arkusze (kontener, nowy cel, archiwizacja celu, dokowanie, pary przelewów, filtry) mają „×”, a szkice „Anuluj”;
  „Usuń na pewno” z „×”; „Wyloguj – kopia folderu zniknie z telefonu” z „Anuluj”.
- Komunikaty połączenia: puste / złe id, brak folderu, brak sieci, inne konto przy ponownym logowaniu – po polsku,
  mówią, co zrobić; baner „Logowanie do OneDrive wygasło – 1 zmiana czeka” z przyciskiem na każdym ekranie.
- Puste stany (folder bez budżetu): każdy ekran mówi, czego brakuje i gdzie to zrobić.
- Dokowanie: panel, trzy rodzaje arkusza (Bieżące, Cele → Portfel XTB, czeka na bank), skutek liczony na żywo, Meldunki,
  „Telefon → Folder ICT Trade Journal” – czytelne, bez słów klawiatury.
- Nazwy ekranów zgodne z komputerem (Mostek, Operacje, Meldunki, Plan miesiąca, Radar, Ładownia, Mapa gwiezdna,
  Dowództwo, Wywiad, Ustawienia); terminy ICT po angielsku.
- Miejsce na treść przy 100 %: 744 z 844 px i 567 z 667 px (pasek 46, menu 54) – bez odjęcia stref iOS.
