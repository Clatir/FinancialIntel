# Financial Intel – decyzje techniczne T400–T561

Wydzielone z `docs/decyzje-techniczne.md` (T562, 30.11.2026); T250–T399 – `docs/decyzje-techniczne-T250-T399.md`.
Spis zakresów i nowe T (od T562) – `docs/decyzje-techniczne.md`. Szukaj Grepem po numerze w `docs/decyzje-techniczne*.md`.

### 1.10.0 i kolejne wersje – ciąg dalszy (wersja przy wpisie)

- **T400** Nic nie zmienia się po cichu (1.15.8, N4, AP-15): każda odmowa i każde przycięcie mówi to przy polu – co zostaje
  i dlaczego. Pole kwoty `amountRefusal` (nieprawidłowa / pusta / ujemna; „1.200” i „12,345” z podpowiedzią), `NumberField`
  domyślnie sam mówi („Dozwolone: od … do …”, „Tu tylko liczby całkowite”, `range`; `onReject` nadpisuje), w trybie
  natychmiastowym i `commitOnBlur`; Esc w polu liczbowym cofa wpis (pole zapisujące przy każdym klawiszu wraca do wartości
  z chwili wejścia). Zakres „od” po „do” (kwoty filtra Operacji, daty eksportu) – zamiana ze słowem (`orderRange`), nie
  skasowanie końca. Pusty eksport: „Brak operacji w okresie.” i brak pliku. Limity długości: licznik od 80 % (`LimitHint`,
  w `TextField` / `TextArea` / `NameInput` z `maxLength`), przy limicie „dalszy tekst jest obcinany”; tagi: skrócony do 40
  znaków i pominięty ponad 20 (`tagsLost`) z komunikatem, pełne pole mówi „najwyżej 20 tagów”. Zapis 0 zł – ostrzeżenie w
  edytorze operacji; wyłączony przycisk (nowy kontener, przeniesienie środków celu) podaje powód. Edytor reguły importu nie
  pokazuje „w tym za” (reguła go nie zapamiętuje). Szybki wpis nie ma toastów – każdy toast pól trafia do stopki
  (`QuickApp`), Esc to „×” (wpisywana kwota zostaje w szkicu), a Enter po odmowie pola nie zapisuje starej wartości;
  archiwizowany domownik czyści wybór „Finansuje” (nie podstawia pierwszego z listy). Bez zmian formatu danych.
- **T401** Jeden wzorzec potwierdzenia i „Cofnij” (1.15.8, N4, AP-22): usunięcie, rozłączenie i zrzut, które aplikacja cofa
  (reguły importu i słowa kluczowe `removeRule`, rozłączenie nazwy `unmergeName`, „to nie to samo” `clearDismissedSimilar`,
  „to nie powtórzenie” `dismissCorrection`, „Zrzuć z ładowni” `archiveContainer`, nazwa domownika w banku) – toast z „Cofnij”;
  działania nieodwracalne z aplikacji (Kosz Windows po imporcie i dla uszkodzonego pliku, token aktualizacji, przerwanie
  kreatora) – jedno pytanie w tym samym miejscu, `ConfirmButton` („Usuń na pewno” / własny napis + „Anuluj”, Esc wycofuje, fokus
  na potwierdzeniu; `DeleteButton` jest na nim). Pytanie przy przerwaniu kreatora mówi, co przepada, i wymienia ślady, które
  kreator już zapisał w folderze (domownicy, cele – `WizardState.traces`). Zmiana scenariusza ICTTJ zostaje baner z
  objaśnieniem (stan oczekujący, nie przycisk). Toast z „Cofnij” trwa co najmniej 8 s (`UNDO_MIN_MS`, AF-7).
- **T402** „Cofnij import” (1.15.8, N4, AP-22): okno liczy „zmienione później przez Ciebie” tylko dla operacji, których nie
  dotknął późniejszy import (jego zmiany i usunięcia – `undoPlan(…, { touched })`), a „Cofnij” cofnięcia importu ustawia mu
  nowe `savedAt` (zapisy z powrotem nie są pracą użytkownika). Lista „Ostatnie importy” przy dziesięciu paczkach mówi, że
  następny import usunie najstarszą (razem z jej „Cofnij import”); Ustawienia → Folder i kopie mówią o 5 ręcznych kopiach.
  Bez zmian formatu danych.
- **T403** Teksty interfejsu (1.15.8, N4 – AP-23, AF-55, AF-66, AF-69, AF-71–AF-73): jeden sposób pisania w `shared/format.ts`
  – `plDate` (dd.mm.rrrr), `plDateTime` (dd.mm.rrrr, gg:mm – dwie cyfry dnia i miesiąca), `decimalText` / `percentText`
  (przecinek, minus typograficzny „−”, zero bez znaku), `countLabel` / `plural` / `salariesText` (liczebniki); ISO dat
  nie ma w żadnym tekście (tytuły wpisów w historii i dzienniku zmian `recordTitle`, wartości w różnicach `formatValue`,
  zakres Operacji `periodLabel`, chwile przez `plDateTime`). Stopa oszczędności zawsze z jednym miejscem po przecinku
  (T294: `rateText` „55,0%”, CSV „55,0”, Excel format „0.0”); pole liczby (`NumberField`) pisze przecinek („1,0”).
  Komunikaty systemu po polsku: `shared/plainError.ts` zamienia kody systemu plików (ENOENT, EBUSY, EPERM…), błędy
  JSON, ZIP i schematu (zod) na zdanie; stosuje je `errorMessage` okna (wywołania IPC loguje `handle` z surowym
  tekstem), opis plików z problemami, nieudana kopia, błąd odczytu folderu ICTTJ; plik, który zajął OneDrive albo inny
  program, ma plakietkę „zablokowany”, nie „uszkodzony”. Podsumowanie odzyskania z kopii uzgadnia imiesłów z
  rzeczownikiem („1 plan miesiąca zmieniony”). Kody decyzji, identyfikatory i teksty robocze („spec”) tylko w
  komentarzach – pilnuje tego `tests/unit/ui-no-codes.test.ts` (źródła) i `tests/e2e/ap23.spec.ts` (renderowane
  ekrany i dymki). Słowniczek: osobna lista „Terminy ICT” (`ICT_GLOSSARY`, w F1) – termin po angielsku, objaśnienie po
  polsku; wszystkie linie „Stanu okrętu” i Daily Bias mają dymek. Słowo „firma” zastąpione („sprzedawca albo osoba”),
  przejścia 100 ms → 150 ms (120–160 ms).
- **T404** Sprawdzenia po scaleniu N4 (1.15.8, AP-23, US.9, AF-71): (1) Esc w polach „Progi gry” (Ustawienia → Warstwy
  i rozkazy) cofa wpis – `NumberField` z AP-15 wystarczył, dopisany test E2E; (2) cisza nocna „od” = „do” zostaje
  przyjęta (to sposób na wyłączenie ciszy), ale pole mówi to wprost („ta sama godzina – cisza nocna wyłączona”);
  (3) `clampZoom` zaokrągla do siatki 10 % (ręcznie wpisane 1,23 czyta się jako 120 %, nie „123%”).
- **T405** Odprawa z hierarchią (1.15.8, N4 – AP-16, MO sp. 1, 2, DW sp. 3): `arrangeBriefing` (`calc/briefing.ts`, czyste)
  układa pozycje odprawy: alarmy (czerwone, potem żółte – wszystkie poziomy inne niż „info”), sprawy dnia (informacje
  wymagające ruchu dziś: start, import i nowy plik z mBanku, salda, misja, dostawa czekająca na import, folder ICTTJ,
  firewall wyłączony, łupy), reszta (zapowiedzi i obserwacja: asteroida za 4–14 dni, PIT-38, boje w przód, koniec
  kontenera, cena, kontener bez płatności, nowa opłata, nieznany sygnał, domownik) – w obrębie poziomu kolejność
  `briefing()`. Na wierzchu najwyżej 8 pozycji (`BRIEFING_SHOWN`, nadmiar alarmów i spraw dnia też się zwija), czerwona
  nigdy; reszta pod „Pokaż wszystkie (N)” (N – wszystkie pozycje; zwinięte są w stronie ukryte, `data-tier`). Jedna
  pozycja na sprawę: nieznany sygnał kategorii albo zakupu (sygnał marki i nowego kontrahenta niesie teraz kategorię
  zakupu – `Anomaly.categoryId`, addytywnie) z kategorią, której koperta ma alarm przekroczenia, idzie pod ten alarm
  (`also`, poziom wyższy z obu). Sprawy, które Meldunki też pokazują – dostawa do zadokowania, zwrot po terminie, saldo
  (dzień sprawy: `BriefingItem.since`) – starsze niż 30 dni (`BRIEFING_OLD_DAYS`) tylko w Meldunkach; w odprawie
  odnośnik „N spraw starszych niż 30 dni – w Meldunkach ›”. Domownik (D80 e) się nie starzeje – jego przypomnienie
  zaczyna się po 30 dniach. Osłony poniżej minimum – w grze poważne naruszenie – w odprawie czerwone (DW sp. 3;
  poziom alarmu silnika bez zmian); w Dowództwie poważne naruszenie dnia i dziennika czerwone z plakietką „poważne”.
  Powiadomienia biorą dalej każdą pozycję `briefing()` (własne klucze) – układ dotyczy Mostka, odłączonej Odprawy,
  Raportów (pełna lista w tej samej kolejności) i odsłuchu.
- **T406** Powiadomienia: odprawa pierwsza i jedno zbiorcze (1.15.8, N4 – AP-16, US sp. 1, RY sp. 4, AF-67; rozszerza
  T56): dopóki dzisiejsza odprawa nie przyszła (klucz `briefing:<dzień>` niezapamiętany – `briefingShown`), a nie
  jest jej chwila, pozostałe powiadomienia dnia czekają – przy odprawie „przy pierwszym otwarciu” najwyżej do 9:00
  (`BRIEFING_HOLD_UNTIL`: okno w zasobniku przez cały ranek dostaje je wtedy, odprawę przy otwarciu), przy ustalonej
  godzinie do niej, najwyżej do 12:00 (`BRIEFING_HOLD_MAX`). Trzy i więcej naraz (`BUNDLE_FROM`, start: 10) –
  jedno powiadomienie (`bundleNotices`): odprawa z „Do tego N innych powiadomień: tytuły (z liczbą powtórzeń) –
  Mostek.” albo „Powiadomienia (N)”, kliknięcie – Mostek, dźwięk alarmu, gdy któreś go ma; każdy klucz zapamiętany
  osobno (nic nie przychodzi drugi raz). Zastępuje grupę „Nowe wypłaty w ICTTJ do zadokowania” (3+). Okno dotknięte
  pierwszy raz po ciszy nocnej z odprawą przechodzi na Mostek jak okno pokazane z zasobnika (AF-67), chyba że otworzyło
  je kliknięcie powiadomienia.
- **T407** Godzina odprawy (1.15.8, N4 – D99 pkt 7, D84 C9): `NotifyPrefs.briefingTime` (config.json – komputer;
  addytywnie, brak albo błędna = null) – null: przy pierwszym otwarciu okna po ciszy nocnej (domyślnie, jak dotąd);
  „HH:MM”: odprawa przychodzi o tej godzinie bez otwierania okna (godzina w ciszy nocnej – na jej końcu, `briefingAt`;
  wcześniejsze otwarcie okna jej nie wysyła – odprawa i tak jest na Mostku), okno nie przechodzi wtedy samo na Mostek.
  Ustawienia → Powiadomienia: wybór „przy pierwszym otwarciu okna po ciszy nocnej” / „o ustalonej godzinie” (domyślnie
  07:00, pole godziny), uwaga przy godzinie w ciszy. Telefon planuje odprawę na tę godzinę (`plannedNotices`), wyboru
  w ustawieniach telefonu nie ma (preferencje urządzenia – null).
- **T408** Odsłuch – skrót (1.15.8, N4 – AP-16, MO sp. 1, 7; rozszerza T214): `briefingSpeech` czyta dzień, energię
  dziś (przy ukrytych kwotach „Energia na dziś: kwota ukryta.”, przekroczenie i powód ograniczenia jak dotąd), Daily
  Bias, najważniejszy alarm (pierwsza pozycja `arrangeBriefing` z poziomu alarmów; brak – „Bez alarmów.”) i „Na Mostku
  (jeszcze) N spraw.” – nigdy wszystkich pozycji. Kwoty w tekście czytane jak energia („52 złote 50 groszy”, ukryta –
  „kwota ukryta”), strzałka „→” jako „na”. Silver Bullet bierze ten sam najważniejszy alarm.
- **T409** Rozkazy i progi gry tylko w Ustawieniach (1.15.8, N4 – D99 pkt 7, D84 C9; zmienia T227 „rozkazy edytowalne
  w Dowództwie” i N73): Dowództwo pokazuje rozkazy (minimalne osłony, linia zanurzenia, cisza nocna, próg dziennika,
  firewall) i progi gry (awans, koperta poważnie ponad, degradacja, misja) do odczytu z odnośnikiem „zmień w
  Ustawieniach → Warstwy i rozkazy ›”; progi gry przeniesione do Ustawień → Warstwy i rozkazy (panel „Progi gry”, te
  same pola i granice). Odrzucony próg mówi dlaczego i że zostaje poprzednia wartość (AP-15, DW sp. 5:
  `thresholdRefusal`, komunikat jak przy celach warstw). Bez zmian formatu (`settings.game`, `settings.orders`).
- **T410** „Cofnij import” – zmiany użytkownika po zapisach importów i cofnięć (1.15.8, N4 – przegląd 1 pkt 2, 3; zmienia
  T402): operacja paczki jest „zmieniona później przez Ciebie”, gdy jej `updatedAt` jest późniejszy niż ostatni zapis
  aplikacji tej operacji (`appWrites`: `savedAt` paczek, które ją utworzyły albo zmieniły – import i „Cofnij” cofnięcia –
  oraz `undoneAt` cofniętych paczek, które ją zmieniły albo usunęły), albo gdy jakiś zapis aplikacji zastał ją ze zmianą
  użytkownika – paczka, która pisała, zapamiętuje ją w nowym polu `edited` (lista id, addytywnie): import – operacje
  wcześniejszych importów, które zmienia albo usuwa; cofnięcie – te, które usuwa albo zapisuje z powrotem (`editedOf`).
  `undoneAt` i nowe `savedAt` „Cofnij” są brane po zapisach (`flushSaves`), więc stemple zapisów aplikacji nigdy nie są
  późniejsze. Zastępuje wykluczanie operacji dotkniętych przez późniejszy import (zmiana użytkownika po cofnięciu tamtego
  importu nie ostrzegała) i samo nowe `savedAt` przy „Cofnij” (zmiany sprzed cofnięcia przestawały się liczyć). Granice:
  zapis, który dotarł do folderu dopiero przy ponowieniu, liczy się jak zmiana użytkownika (ostrzeżenie w nadmiarze);
  paczki sprzed 1.15.8 nie mają `edited` – zmiana przykryta wtedy późniejszym importem nie ostrzega; czasy z różnych
  komputerów porównywane jak dotąd. Bez podbicia `SCHEMA_VERSION`. **Zastąpione przez T415** (przegląd 2 N4): porównanie
  czasów miało dalsze dziury (zapis użytkownika w trakcie `flushSaves` ze stemplem sprzed czasu paczki, zapis samych
  kluczy drugiego formatu bez paczki, zegary komputerów) – pole `edited`, `appWrites` i nowe `savedAt` przy „Cofnij”
  usunięte przed wydaniem.
- **T411** Pierwszy dotyk okna po ciszy nocnej (1.15.8, N4 – przegląd 1 pkt 6; zmienia T406): poranny tylko po przerwie –
  poprzedni dotyk przed końcem ciszy i co najmniej 30 min wcześniej (`MORNING_IDLE_MS`, `morningTouch`). Praca przez
  koniec ciszy (04:59 → 05:00) nie przenosi na Mostek; okno zostawione na noc – tak, jak dotąd.
- **T412** Eksport i wyszukiwanie usuniętych (1.15.8, N4 – przegląd 1 pkt 7, 8): „Excel (operacje + miesiące)” zapisuje
  plik, gdy którykolwiek arkusz ma wiersze (`budgetWorkbook` – okres bez operacji ma swoje miesiące); bez niczego –
  „Brak operacji i miesięcy w okresie.” i brak pliku; wiersze liczone raz na kliknięcie. „Usunięte wpisy” szukają dat
  w obu zapisach (`deletedSearchText`): tytuł jak na ekranie (dd.mm.rrrr) i daty rekordu rrrr-mm-dd, chwila usunięcia jak
  na liście („dd.mm.rrrr, gg:mm”) i rrrr-mm-dd tego samego dnia.
- **T413** Słowa pól w szybkim wpisie (1.15.8, N4 – przegląd 1 pkt 5; uzupełnia T400; zawężone przez T417): Enter wstrzymuje tylko odmowa pola
  (toast „error”); słowo o wartości przyjętej, ale zmienionej (tag skrócony do 40 znaków, tag ponad 20 pominięty) idzie do
  stopki zwykłym kolorem, Enter zapisuje, a słowo jest dopisane do odpowiedzi zapisu („Zapisano. Tag … został skrócony.”)
  i okno czeka 4 s, by dało się je przeczytać.
- **T414** Nazwy domownika w banku (1.15.8, N4 – przegląd 1 pkt 4; uzupełnia T401; porównanie nazw – T416): „Cofnij” usunięcia nazwy przywraca
  tylko tę nazwę, na jej miejsce wśród nazw z chwili cofnięcia (dopisane w międzyczasie zostają, inne usunięte nie
  wracają); nie wraca, gdy domownik ma ją znowu albo ma ją teraz inny domownik (komunikat – jedna nazwa nie wskazuje dwóch
  osób). Najwyżej 20 nazw na domownika (`MAX_BANK_NAMES`, granica schematu – ponad nią lista czytała się jako pusta i
  znikała przy zapisie): 21. odmówiona z komunikatem.
- **T415** „Cofnij import” po treści, nie po czasie (1.15.8, N4 – przegląd 2 pkt 1, 4, 5; zastępuje mechanizm T410): paczka
  importu zapisuje odcisk treści każdej utworzonej operacji (`createdHashes`, addytywnie; `contentHash` – rekord po
  schemacie, bez `updatedAt` / `updatedBy` / `schemaVersion` / `computed` i bez kluczy drugiego formatu `altKeys`, pola
  w stałej kolejności, 53-bitowy skrót). „Zmienione później przez Ciebie” = treść inna niż zapisana przez import – kto
  i kiedy ją zapisał, nie gra roli: późniejszy import i jego cofnięcie oddają treść, „Cofnij” cofnięcia zapisuje ją
  z powrotem, import w drugim formacie dopisuje tylko `altKeys` – nic z tego się nie liczy; zmiana użytkownika liczy się
  zawsze, także ze stemplem sprzed chwili paczki (zapis w trakcie `flushSaves`, inny zegar komputera, zapis ponowiony
  później). Import sprzed 1.15.8 (bez odcisków): stempel po `savedAt` to zmiana (więcej ostrzeżeń, nigdy mniej), a przy
  jego cofnięciu operacje nietknięte według stempla dostają odcisk (`UndoPlan.hashes`) – jego „Cofnij” i następne
  cofnięcie porównują już treść. „Cofnij” cofnięcia nie nadpisuje i nie usuwa zmian zrobionych po cofnięciu
  (`redoneAs`): operacja zapisana z powrotem – trójstronnie (podstawa: jak cofnięcie ją zapisało; zmiana użytkownika
  zostaje, zmiana importu wraca na wierzch, przy kolizji wygrywa użytkownik); operacja przywrócona przez cofnięcie
  (usunięta przez import) – zmieniona od cofnięcia zostaje, a import przy następnym cofnięciu jej nie dubluje; toast mówi
  „Zmiany wprowadzone po cofnięciu zostają (N operacji)”. `savedAt` nie zmienia się przy „Cofnij”. Bez podbicia
  `SCHEMA_VERSION`. **Dopisek (przegląd 3 N4):** „Cofnij” cofnięcia odmawia ze słowem, gdy przywróciłby operacje obok tych
  samych wierszy banku (`redoRefusal`): po cofnięciu stoi późniejszy import (ten sam plik znowu, inny – tu albo na drugim
  komputerze) albo klucze wierszy (`bank` / `counterBank`, także `altKeys`) są w budżecie inną drogą – import nie wraca
  wcale (nie częściowo); wczytuje się go ponownie z pliku. Nigdy w ciszy: folder tylko do odczytu albo otwieranie innego,
  import już z powrotem, import, który wypadł z listy dziesięciu – każde ze zdaniem.
- **T416** Jedno porównanie nazw w banku (1.15.8, N4 – przegląd 2 pkt 2, 3, 8): `sameBankName` (`calc/household.ts`) –
  te same słowa co w `memberOf` (`bankNameWords`: bez wielkości liter i polskich znaków, słowa od dwóch znaków), w dowolnej
  kolejności („JAN ŻÓŁW” = „jan zolw” = „ŻÓŁW JAN”). Dodanie nazwy, którą ma inny domownik, jest odmówione z komunikatem
  („Nazwę … ma już …”), to samo przy „Cofnij” jej usunięcia (T414); „+ domownik” z importu dla nazwy, którą ktoś już ma,
  przypisuje tego domownika zamiast tworzyć drugiego. Granica 20 nazw – jedna stała `MAX_BANK_NAMES` w schemacie i w oknie.
  Nazwy częściowo wspólne („ANNA KOWALSKA” i „KOWALSKA ANNA MARIA”) nie są odmawiane – `memberOf` bierze pierwszego.
  **Dopisek (przegląd 3 N4, zmienia zdanie wyżej):** reguła „ta sama osoba” jest regułą `memberOf` – `bankNamesClash`:
  nazwa, którą import znalazłby w nazwie innego domownika albo odwrotnie („JAN KOWALSKI” w „JAN KOWALSKI SENIOR”, „JAN”
  w „JAN JAN”, te same słowa w innej kolejności), jest odmawiana przy dodaniu, przy „Cofnij” usunięcia, w „+ domownik”
  importu (`offersNewMember` – przycisku nie ma) i w domowniku z importu (przypisany ten, którego nazwę import odnajduje).
  Ta sama nazwa tego samego domownika w innej pisowni (`sameBankName`) – słowo „… ma już nazwę …”, nic nie dopisane.
- **T417** Słowa pól w szybkim wpisie należą do jednego działania (1.15.8, N4 – przegląd 2 pkt 6; zawęża T413): słowo
  o przyjętej, ale zmienionej wartości (skrócony tag) idzie z odpowiedzią zapisu tylko wtedy, gdy padło w tym samym
  działaniu (ten sam Enter, to samo kliknięcie „Zapisz”) – każdy nowy klawisz albo kliknięcie zaczyna od zera, bo słowo
  powiedziane wcześniej było już w stopce. Odmowa zapisu (brak kwoty, cisza nocna…) też dopisuje słowa tego działania.
  Tag równy już dodanemu nie jest liczony jako „skrócony” (nic nie przybywa). **Dopisek (przegląd 3 N4):** słowa działania
  są brane w chwili wysłania zapisu (`fieldWords`, `features/quick/fieldWords.ts`) – klawisze wpisane, zanim przyjdzie
  odpowiedź (kolejna kwota po Ctrl+Enter), ich nie gubią.
- **T418** „Cofnij” nie nadpisuje zmian zrobionych po działaniu (1.15.8, N4 – przegląd 3 pkt 6, 7, 8; reguły importu
  i domownicy, uzupełnia T401): „Cofnij” cofa tylko to, co nadal jest takie, jak działanie to zostawiło; zmienione od tego
  czasu zostaje, a toast to mówi (`undoKept`: „Nic nie cofnięto – zmieniło się od tego czasu i zostaje, jak jest.” albo
  „Cofnięte operacje: N; zmienione od tego czasu zostają, jak są: M.”). Dotyczy: zmiany reguły i „spłata” z przeglądu
  reguł (`editRule`, `repayingRule` – reguła zmieniona albo usunięta od tego czasu zostaje), nowej reguły kwotowej (nie
  jest usuwana, gdy zmieniona), „zostaje zaliczką” reguły (zdejmuje tylko swój znak), „Zastosuj do historii”, rozłączenia
  i połączenia nazw (klucze zmienione od tego czasu zostają), „Spłać” zaliczek, przypisania zwrotu (gdy wskazane zakupy się
  zmieniły), zwrotu gotówką (nie jest usuwany, gdy zmieniony), dnia „zwroty spłacają tylko wskazane zakupy”, startu
  rozliczeń (wraca tylko start, jego operacje i saldo na start domowników nadal przeliczone – domownicy dodani albo zmienieni
  potem zostają; dawniej całe ustawienia domowników z chwili kliknięcia). „zostaw” zaliczek liczy meldunek jak skrzynka
  (zostawione już się nie liczą) – na meldunku zostawionym gdzie indziej mówi „nic do zmiany”. Inne ekrany (Ładownia, Radar,
  Operacje) – poza tym przeglądem.
- **T420** „-” i „_” w tagu jak spacja (AP-21, AF-18; zmienia T291): `tagKey` – bez wielkości liter, polskich znaków,
  a „-” i „_” to spacja („#wakacje-chorwacja” w nazwie = tag „Wakacje Chorwacja”; „#słowo” nie ma spacji, więc wyprawa
  z kilku słów rozdwajała się). Bez migracji: tagi operacji zostają jak zapisane (pierwsza pisownia jest etykietą), klucze
  zapisane w ustawieniach przed 1.15.9 czytane przez `tagKey` jeszcze raz – cel wyprawy (`tagGoalOf`; `setTagGoal` usuwa
  dawny klucz tego tagu), filtr zapisanego widoku i filtr tego komputera (`filterOf`). Tag z samych „-” / „_” – żaden.
- **T421** Miesiąc w toku liczony do dziś (AP-36, C16 – D99 (9); RE sp. 4): debriefing (`debriefing` – koszty netto,
  koperty, „bez koperty”, ładownia, sfinansowane przez domowników), przegląd roczny (`yearNumbers(…, today)` – koszty,
  przychody, kategorie, miesiące), bilans paliwa (`fuelMonths` / `fuelSummary(…, today)`) i „Wydatki w czasie” Wywiadu
  czytają operacje z datą do dnia budżetu (`upToDay`, `calc/operations.ts` – ta sama lista, gdy żadna nie jest późniejsza),
  jak salda, energia i warstwy („Operacja z przyszłą datą nie liczy się do sald, energii i warstw do tego dnia”). Koszty
  netto operacji z datą po dziś – osobno jako „Zaplanowane (operacje z datą po dziś – poza kosztami)”: `Debriefing.planned`
  i `YearNumbers.planned` (kolumna „Zaplanowane” w tabeli miesięcy przeglądu, gdy jest), linia tylko przy kwocie ≠ 0.
  Dopisek (integracja 2 N5): tabela miesięcy przeglądu ma tylko miesiące z historią (T449), więc kolumna – gdy ma ją
  któryś z pokazanych miesięcy; zaplanowane późniejszych miesięcy – w linii roku.
  Miesiąc zakończony – jak dawniej (nie ma w nim dat po dziś). Eksport „Miesiące” bierze koszty z debriefingu (do dziś),
  przychody liczy sam (poza tą zmianą). Operacje pokazują listę okresu bez zmian (suma tego, co na liście).
  Dopisek (przegląd N5 8 – zmienia zdanie o przychodach eksportu): eksport „Miesiące” liczy przychody miesiąca w toku
  z tych samych operacji co koszty – do dnia budżetu (`monthRows` z `upToDay`, jak Bilans paliwa `fuelMonths`), więc
  bilans i stopa oszczędności są z jednego okresu (wcześniej: przychody całego miesiąca, także z datą po dziś, przeciw
  kosztom do dziś); koszty netto operacji z datą po dziś – osobno, w nowej ostatniej kolumnie „Zaplanowane – data po
  dziś (zł)” (`Debriefing.planned`; miesiąc zakończony 0,00 – kolumny przed nią na swoich miejscach, jak w AP-29).
  Przychód z datą po dziś nie ma kolumny (jak w debriefingu i przeglądzie rocznym).
  Dopisek (przegląd 2 N5 6 – zmienia ostatnie zdanie poprzedniego dopisku): przychód (D81) operacji z datą po dziś nie
  znika z eksportu – kolumna „Zaplanowane przychody – data po dziś (zł)” obok „Zaplanowane koszty – data po dziś (zł)”
  (dawniej „Zaplanowane – data po dziś (zł)”; `MonthRow.plannedIncome` – ta sama reguła przychodu co „Przychody”);
  bilans i stopa oszczędności dalej do dziś, jak debriefing (AP-36).
- **T422** Wypłata z bankomatu na konto „Gotówka” (AP-33, D100 (1); zmienia spec „Konta budżetu” i „Przypadki
  szczególne”, doprecyzowuje D83): konto gotówki to aktywne konto rodzaju `cash` (`cashAccountOf` – domyślne
  `CASH_ACCOUNT_ID` najpierw; nazwa nie decyduje). Jest – import rozpoznaje wypłatę (`isAtmOperation`: „WYPŁATA
  W BANKOMACIE”, „BLIK WYPŁATA GOTÓWKI” i podobne, jak dotąd) jako przelew własny pliku → Gotówka (`ClassifyContext.cash`,
  `transfer` z `counterAccountId` – jedna operacja dla obu kont, `bothSides`; bez kosztu, warstwy bez zmian), nigdy na
  konto samego pliku; reguła starego modelu – wydatek kategorii systemowej „Gotówka” (bez finansowania i wspólnego zakupu,
  także słowo użytkownika) – ustępuje temu przelewowi, a „zapamiętaj” takiej decyzji przy koncie gotówki reguły nie uczy
  (`ImportPlan.cash`; następny import by jej nie posłuchał); reguła innej kategorii zostaje. Nie ma – wydatek „Gotówka” jak
  w specyfikacji, a import przy pliku z wypłatami proponuje konto (`cashAccountOffer`, przycisk przy pliku, nigdy po
  cichu): zarchiwizowane konto gotówki wraca, konto nazwane „Gotówka” dostaje rodzaj `cash`, inaczej nowe „Gotówka”
  (stałe id, gdy wolne); „Cofnij” przywraca konta, póki żadna operacja nie jest na tym koncie; ekran importu planuje od nowa
  po zmianie kont (`PlanInputs.accounts`). Zakupy gotówką – szybki wpis i edytor z konta „Gotówka” (bez zmian w kodzie,
  pilnuje E2E `cash.spec.ts`). Wpłatomat (wpłata gotówki na rachunek) – bez rozpoznania (brak wzoru opisu mBanku w danych
  testowych), jak dotąd wpływ do decyzji użytkownika.
- **T423** Dawne wypłaty z bankomatu zapisane jako wydatek „Gotówka” – bez migracji i bez meldunku zamiany (AP-33): zamiana
  na przelew nie jest czysta – zmienia koszty, wynik „na plus” i łupy zamkniętych miesięcy (silnik przelicza historię),
  a konto Gotówka dostałoby całą dawną gotówkę, której wydatków dawny model nie wymagał wpisywać (fałszywe saldo). Zostają
  jak są; zmianę pojedynczej wypłaty robi edytor Operacji (rodzaj „Przelew własny” → Gotówka). Dawne podwójne liczenie
  (wypłata jako wydatek i zakup z Gotówki – saldo Gotówki ujemne, OP sp. 7) prostuje jedno potwierdzenie salda Gotówki
  (Ustawienia → Konta → „Potwierdź saldo” – korekta o różnicę) – do potwierdzenia, czy podpowiadać je meldunkiem.
- **T425** Eksport „Części” (AP-29, AF-35, D89 / T303 – wiersz operacji bez zmian): `export/budget.ts` `partRowsOf` – wiersz
  na każdą linię operacji okresu: część paragonu i wspólnego zakupu z własną kwotą, kategorią, „Finansuje” (domownik,
  „(prezent)”, część wpływu „od: …”), opisem i tagami (tagi operacji + linii); operacja bez linii – jeden wiersz; czego
  linie nie pokrywają (plik zmieniony ręcznie) – wiersz kategorii operacji jak `partsOf`, więc suma części = kwota
  operacji i tabela przestawna sumuje kategorie roku. „Nr operacji” = jej miejsce w „Operacjach” tego samego eksportu;
  „Część” jako „1 z 3” (nie „1/3” – Excel bierze to za datę). Raporty → Eksport: „Części – CSV” i arkusz „Części” w Excelu
  (między „Operacjami” a „Miesiącami”); Excel widocznej listy Operacji – też z arkuszem „Części” (strona przelewu na
  liście jednego konta jak wiersz główny). „Miesiące” – na końcu (kolumny przed nimi bez zmian) „Energia miesiąca (zł)”
  (`debriefing().energy.budget`, puste bez pensji) i „Sfinansowane przez domowników (zł)” (suma `financed`).
- **T426** Daty w Excelu (AP-29, RE sp. 3): rodzaje kolumn `date` / `month` / `time` w `export/xlsx.ts` – tekst
  `RRRR-MM-DD` / `RRRR-MM` / `GG:MM` zapisany jako liczba dnia Excela (system 1900) z formatem `yyyy-mm-dd` / `yyyy-mm` /
  `hh:mm` (wygląd jak w CSV, filtr dat i tabela przestawna je widzą); tekst, który datą nie jest, zostaje tekstem bez
  stylu daty. Dopiski (AF-57, AF-70): pasek Operacji – „poza sumami: przelewy własne (i korekty) ±X zł”
  (`operationsView.ts` `asideOfOperations`, kwoty jak w eksporcie – strona przelewu przy liście jednego konta), więc suma
  pliku = Wpływy − Wydatki + X; panel „Przychody” – przy miesiącu z dopłatą do XTB w 12 miesiącach dopisek, że okno liczy
  trading netto, ze średnią miesięcy jak w Bilansie paliwa (`income.ts` `monthsAverageOf`; bez dopłat – brak dopisku).
- **T427** Okres eksportu zapamiętany na tym komputerze (AP-29, RE sp. 1): `localStorage` `fi.reports.exportPeriod`
  (`{from, to, toToday}` – `exportPeriodOf` / `exportPeriodText`), jak filtry Operacji – wybór biurka, nie folderu (inny
  komputer eksportuje swój okres; format danych folderu bez zmian). Koniec okresu równy dniowi wyboru = „do dziś” – przy
  następnym eksporcie idzie z nowym dniem; inny koniec zostaje. Zły zapis – od początku roku do dziś.
- **T428** Procenty „Wspólnie” – jedna reguła (AP-37, AF-49, zmienia „edytor ostrzega” z T156): procenty ≠ 100 % nie są
  zapisywane nigdzie – szybki wpis, zmiana zbiorcza i import odmawiały, teraz edytor operacji też. Wpisany podział, który
  nie daje 100 %, czeka w pamięci okna (`useDraft` `operation-share:<id>` – inna operacja, inny ekran go nie gubią; plik
  operacji ma ostatni pełny podział), aż da 100 % albo „bez podziału” / „Wspólnie” od nowa. Edytor podziału
  (`ShareEditor`, wszystkie miejsca) mówi „razem X % – podział zapisze się dopiero przy 100 %” (`data-state="refused"`)
  i ma „dopełnij ostatniej do 100 %” (`share.ts` `fillLastPercent`: ostatnia osoba dostaje 100 − suma pozostałych, z
  groszami procentów; brak przycisku, gdy pozostali mają już ponad 100 %). Kwoty innych ponad całość – bez zmian (reszta
  0 zł): ich pełność zależy od kwoty operacji, która może się jeszcze zmienić.
- **T429** Podgląd zmiany zbiorczej – cały skutek (AP-38, AF-24, OP sp. 2, rozszerza T265): obok energii dziś, kopert
  bieżącego miesiąca, osłon i sald – cele (`effectOf` `goals`: pieniądze celu przed i po), miniony miesiąc, z którego
  operacje wychodzą albo do którego przychodzą, i każdy, którego łupy silnik kończy inaczej (`monthsEffectOf`: debriefing
  z dziennika silnika przed i po – łupy i „zostało” kopert, tylko miesiące zakończone; bieżący ma swoje linie kopert) oraz
  wypłaty i zwroty ICTTJ, które tracą parę w banku (`pairsLost`: dostawy jak panel Dokowanie – `deliveriesFor` teraz,
  `deliveriesOfLists` ze zmianą; para przed, brak operacji po). Silnik ze zmianą liczy pary niezadokowane z dostaw po
  zmianie (`pendingPairsOf`), nie z obecnych. Tylko odczyt wyników silnika – reguły pieniędzy bez zmian.
  Dopisek (przegląd N5 10): linia tracącej parę – nazwą z okna dokowania (N43, AP-23; `lostPairText` w `calc/effect.ts`):
  „Wypłata z ICTTJ z dd.mm.rrrr (X zł) straci parę w banku…” albo „Zwrot do masy w ICTTJ z …” (było „Wpływ do XTB z
  ICTTJ” – zwrot to wypływ do XTB).
- **T430** Konflikty i historia czytelne (AP-27, DA sp. 3, DA.22, DA.23, DA.28, DA.30): karta konfliktu nazywa wpis tym, co
  człowiek rozpoznaje (`conflicts.ts` `conflictSubject`) – operacja: kontrahent (inaczej tytuł, kategoria), data
  dd.mm.rrrr, kwota ze znakiem i konto; plan i Dowództwo – miesiąc słownie; kontener, cel, pożyczka – nazwa i kwota;
  saldo, boja, import, ustawienia – swoje; z oryginału, gdy nieczytelny – z kopii. Nazwa pliku z ULID tylko w dymku,
  przy stronie „zapisał komputer X”, czasy jak w aplikacji. Różnice (karta, „Scal…”, Historia, Dziennik zmian, okno zmian
  z drugiego komputera, odzyskanie): każde pole każdego schematu ma polską nazwę – `merge.ts` `LABELS`, a pole pod znanym
  przedrostkiem składa się z nazw kluczy (`partsAfter`: „Reguły importu – kwota najwyżej”, dzień mapy jako data); test
  przechodzi wszystkie ścieżki schematów zod i nie dopuszcza surowego klucza (klucz nowszej wersji zostaje, jak był).
  Wartości: wyliczenia słowami (`VALUE_LABELS`: rodzaj operacji, saldo, sposób podziału, kierunek, pula…), tak / nie,
  przecinek, daty i chwile po warszawsku, lista wartości jako wartości, obiekt jako jego pola po polsku – nigdy JSON;
  obiekt tylko po jednej stronie rozpisany na pola (`readableChanges`), identyfikator wpisu nigdy nie jest różnicą ani
  wyborem „Scal…” (scalona wersja ma id oryginału). Kwoty `awaitReturn`, `envelopeCovers`, usuniętych operacji importu –
  w złotych. Historia: odrzucona strona konfliktu to „wersja niezachowana” (zamiast „odrzucona przy scalaniu”, DA.27).
  Meldunki „podwójne korekty” mówią, że para liczy się tylko z dwóch komputerów (SA sp. 3). Tytuły wpisów z datą ISO
  (`recordTitle`) – AP-23 (N4). Dopisek (integracja 2 N5): daty i chwile w różnicach jak wszędzie w aplikacji
  (T403) – dzień `plDate`, chwila `plDateTime` (czas komputera; w Polsce – warszawski), liczby z minusem „−” i bez
  zaokrągleń, lista obiektów liczona `countLabel` („22 pozycje”).
- **T431** Konflikt rozstrzygany na wersjach, które okno pokazało (AP-27, AF-76, DA.28; rozszerza N17): „Scal…” trzyma
  wersje, na których je otwarto (`opened`) – kopia albo oryginał zmienione w trakcie nie wchodzą po cichu: wybory zostają
  na pokazanej treści, „Zapisz scalone” wyłączone, pasek „Kopia zmieniła się w trakcie scalania…” z „Scal od nowa”.
  Proces główny przed każdą decyzją konfliktu czyta oba pliki z dysku jeszcze raz (`freshConflict` – watcher mógł nie
  zdążyć): „Scal…” i „Zachowaj tę wersję” podają czasy plików, które okno pokazało, i strona zmieniona od tamtej chwili
  odmawia (`ConflictChangedError` z bieżącym stanem dla okna) – nic nie jest zapisane ani przeniesione do Kosza;
  „Zaakceptuj nowsze” (zbiorczo, bez wersji okna) też czyta pliki od nowa, więc odrzucona strona trafia do historii taka,
  jaka jest na dysku, nigdy tylko do Kosza. „Zmieniona” – po treści: okno porównuje rekord bez znaczników zapisu
  (`conflicts.ts` `changedSince` – zapis tego komputera tuż przed decyzją, `saveFirst`, który tylko odświeżył znaczniki,
  zmianą nie jest; decyzja idzie z czasami plików, które okno zna po tym zapisie), proces główny – po skrócie treści
  pliku przy czasie, który okno podało (okno za stanem procesu – odmowa). Odmowa jest w logu (strona i czasy).
  Dopisek (przegląd N5): każda decyzja idzie z wersją pokazaną – także „Zachowaj tę wersję” i zbiorcze „Zaakceptuj
  nowsze” (zmienia zdanie „bez wersji okna”). Okno zapamiętuje wersje z chwili kliknięcia (karta, lista kart), po
  `saveFirst` porównuje je po treści z tym, co zna teraz (`conflicts.ts` `seenFor`, `newestOnShown`): strona zmieniona
  w trakcie zapisu (watcher przyniósł nowszą kopię) – odmowa w oknie („Jedna z wersji zmieniła się w trakcie… wybierz od
  nowa”, `CONFLICT_CHANGED_TEXT`; karta pokazuje już nową wersję), inaczej decyzja z czasami po zapisie i odmowa procesu
  głównego jak dla „Scal…” (`resolveConflicts` z `asOf` każdej pozycji). Zbiorczo „nowsza” wybierana jest na wersjach
  pokazanych; grupa kopii jednego pliku ze zmienioną (albo zniknięta) pozycją zostaje cała dla użytkownika, odmowa
  w procesie głównym też zostawia resztę grupy („Pozostawione bez zmian…”); oryginał przepisany zachowaną kopią tej samej
  paczki liczy się z czasem po tym zapisie (`own`). Zmiana z zewnątrz z odmowy idzie do okna osobno, po zapisach paczki
  wysłanych jako zmiana tego komputera (`beforeRefusal`) – własny zapis nigdy nie przychodzi jako cudzy. Dopisek (przegląd 2
  N5): własny zapis okna przed decyzją (`saveFirst` – niezapisane zmiany oryginału, także `fi.json`) nie jest „nowszą
  kopią z OneDrive” – oryginał zmieniony z `updatedBy` tego komputera (`appInfo.machineName`) nie odmawia. Odmowa tylko
  po stronie, którą decyzja odda bez wiedzy użytkownika: kopia zmieniona – zawsze (kopii okno nie pisze); oryginał
  zmieniony z zewnątrz – tylko przy zachowaniu kopii (zastąpiłaby go); zachowanie oryginału zatrzymuje go, jaki jest.
  Zbiorczo: grupa z własnym zapisem oryginału wybiera najnowszą na zapisanym oryginale; z oryginałem zmienionym
  z zewnątrz zostaje dla użytkownika tylko, gdy najnowsza to kopia. „Scal…” bez zmian (wybory na obu pokazanych
  stronach). Wcześniej E2E `sync` (kopia `fi.json`) padał: okno zapisało `fi.json` w `saveFirst` i odmawiało samo sobie.
  Dopisek (przegląd 3 N5 – **zmienia** rozpoznanie i wybór zbiorczy z przeglądu 2): własny zapis rozpoznaje znak tego okna
  i tej decyzji, nie nazwa komputera – niezapisana wersja oryginału wzięta tuż przed `saveFirst` (`SyncPage`
  `unsavedOriginal`, `unsavedOf`) i oryginał po zapisie o tej treści (`sameContentAs`); ta sama nazwa komputera przy innej
  treści (OneDrive przywraca wcześniejszy plik tego komputera, dwa komputery o jednej nazwie) to zmiana z zewnątrz.
  „Zaakceptuj nowsze” zawsze według kart: zostaje wersja, którą karta oznaczyła „nowsza” – własny zapis oryginału nie
  odwraca wyboru. Gdy na karcie nowsza była kopia, a oryginał ma teraz zapisane przed chwilą zmiany użytkownika, grupa
  zostaje dla użytkownika (`newestOnShown` `mine`, komunikat „Nowsza na karcie była kopia, a oryginał ma Twoje zmiany…
  żadnej wersji nie odrzucono, wybierz ręcznie”); oryginał nowszy na karcie zostaje z tymi zmianami.
- **T432** Nowy komputer (AP-28, US.1, US.13, US.31, SW sp. 8): panele ustawień zapisanych w `config.json` mają jeden
  znak „tylko ten komputer” (`MachineOnly` – rozmiar, prywatność kwot, szybki wpis, powiadomienia, dźwięki, ICTTJ: folder
  i program, pliki z mBanku, bieżący i ostatnie foldery, zasobnik i start, aktualizacje, token). Pierwsze otwarcie
  istniejącego budżetu (wystartowanego) na komputerze bez żadnego folderu w `config.json` zostawia w `localStorage`
  (`fi.machineSetup`) prośbę: baner „Pierwsze otwarcie tego budżetu na tym komputerze…” z „Ustaw na tym komputerze” –
  lista ICTTJ, skrót, start z Windows (z przełącznikiem), powiadomienia, token, każde ze stanem i „Ustaw…” do swojego
  panelu; „Gotowe” albo × kończy, „Później” zostawia baner; pytanie o autostart nie pojawia się obok listy. Lista też
  w Ustawieniach → Folder i kopie („Ustaw na tym komputerze…”). Folder tylko do odczytu – baner na każdej zakładce
  Ustawień (na zakładkach komputera z dopiskiem, że ustawienia „tylko ten komputer” działają); pola budżetu wyłączone jak
  dotąd. Scenariusz ICTTJ spoza listy: „nie ma w ICTTJ” tylko przy ICTTJ przeczytanym, inaczej „ICTTJ nie jest czytany na
  tym komputerze” / „teraz niedostępny” (`missingForecastText`). Konto nowego wpisu (edytor i szybki wpis,
  `calc/quick.ts` `entryAccount`): wybór tego komputera, a komputer bez wyboru – konto najnowszego wpisu ręcznego
  w budżecie (bez operacji z banku), dopiero potem pierwsze konto. Format folderu bez zmian. Dopisek (integracja 2
  N5): jedna reguła z T441 (4) – `entryAccount` bierze najpierw konto ostatniego wpisu ręcznego w folderze
  (`lastAccountOf`, `typedByHand`; z kont otwartych – zamknięte pomija), potem wybór tego komputera, potem pierwsze
  konto; nowy komputer dostaje więc konto z folderu jak tu, a drugi komputer – konto ostatniego wpisu w budżecie, nie
  swój dawny wybór (AP-20: „ostatnie konto zapamiętane w folderze”, SW sp. 8).
- **T433** Start z Windows tylko z decyzji na tym komputerze (AP-28, incydent 03.11.2026 – `main/loginItem.ts`
  `loginItemWrites`, czyste reguły z testem): profil inny niż własny aplikacji (`FI_USER_DATA` – testy, laboratorium)
  nigdy nie pisze w kluczu Run; start aplikacji i późny odczyt `config.json` nigdy niczego nie usuwają – przy włączonym
  ustawieniu dopisują tylko brakujący (albo z innymi argumentami) wpis tego exe; wyłączenie tutaj (Ustawienia, kreator,
  baner, lista nowego komputera – `setTrayPrefs` z `launchAtLogin`) usuwa wyłącznie wpisy tego exe (`launchItems` Electrona
  są po ścieżce exe) – wpis o tej samej nazwie innej kopii zostaje; stare wpisy tego exe pod inną nazwą (B52) – tylko przy
  zmianie ustawienia, po zapisie własnego. macOS: zapis przy zmianie albo przy włączonym. Do sprawdzenia w maszynie: dwie
  kopie (zainstalowana i przenośna) dzielą `config.json`, a wpisy mają różne nazwy – wyłączenie w jednej nie usuwa wpisu
  drugiej. Dopisek (przegląd N5 – **zmienia zdanie** „start aplikacji i późny odczyt `config.json` nigdy niczego nie
  usuwają”): wpis w systemie odpowiada przełącznikowi. Zmiana przełącznika stosuje się do systemu i zasobnika od razu,
  przed zapisem `config.json` (`config.ts` `changeTray`) – zapis odrzucony (plik zajęty, ponawiany – T434) nie zostawia
  wpisu innego niż ustawienie; okno pokazuje ustawienie, które działa, z komunikatem „działają, a zapis ponawia się sam”
  (`store/tray.ts`, jak `setMachinePrefs`). Start aplikacji i późny odczyt przy ustawieniu wyłączonym usuwają wpis tego
  exe pod jego własną nazwą (tylko taki – `launchItems` po ścieżce exe; wpis innej kopii, także o tej samej nazwie, i
  druga wersja instalator / portable z inną nazwą zostają); stare wpisy pod inną nazwą (B52) dalej tylko przy zmianie.
  Zapis, który nie zdążył przed wyjściem, przepada jak każda zmiana `config.json` – następny start ustawia system według
  pliku, więc ekran i system się zgadzają. Dopisek (przegląd 2 N5 – **cofa** zdanie o usuwaniu przy starcie): start aplikacji
  i późny odczyt `config.json` znów nigdy niczego nie usuwają – „wyłączone” przy starcie bywa nie wyborem użytkownika,
  a ustawieniem domyślnym (`config.json` uszkodzony i odłożony, usunięty z AppData, nieczytelny), a usunięcie po nazwie
  to klasa incydentu 03.11. Wpis usuwa tylko przełącznik (Ustawienia, kreator, baner, lista nowego komputera), od razu,
  przed zapisem `config.json` (`changeTray`), więc odrzucony zapis nie zostawia wpisu za ustawieniem. Zostaje znana
  rozbieżność: wpis z wersji sprzed poprawki albo drugiej kopii przy „wyłączone” – usuwa go dopiero przełącznik
  (włącz i wyłącz) w tej kopii. Dopisek (przegląd 3 N5): przełącznik pokazuje stan prawdziwego wpisu tej kopii w systemie
  (`loginItem.ts` `loginEntryOf` – wpis tego exe, nie wyłączony w Menedżerze zadań; macOS – `openAtLogin`; `tray.ts`
  `loginEntry`, `trayView().loginEntry`), czytany przy każdym pokazaniu Ustawień → Zasobnik i listy nowego komputera
  (`refreshTrayPrefs`) i po każdej zmianie; inny niż `config.json` – stan systemu z notką („Windows uruchamia tę kopię…
  przełącznik pokazuje stan systemu; wyłącz, żeby usunąć wpis” albo odwrotnie), a przełączenie zapisuje wpis według
  wyboru. Profil testowy i wersja niespakowana – stan nieznany, przełącznik według `config.json`. Baner „Uruchamiać z
  Windows?” nie pyta komputera, który już startuje z Windows. Start dalej niczego nie usuwa. Dopisek (przegląd 4 N5): wpis
  wyłączony w Menedżerze zadań (`enabled: false` – `loginEntryDisabled`) – przełącznik „wyłączony”, a włączenie tutaj
  zapisuje wpis z `enabled: true` (zgoda na start w systemie, `setLoginItemSettings`); przy ustawieniu „tak” notka
  „Wpis startu tej kopii jest wyłączony w Menedżerze zadań – włącz go przełącznikiem tutaj albo tam”, gdyby system go nie
  włączył. Start aplikacji wyboru z Menedżera zadań nie zmienia.
- **T434** „Co nowego” bez sieci, kopie po zmianie folderu kopii, zapis `config.json` ponawiany (AP-28, AF-40, IN.26,
  DA.14, DA.11, US.33): okno ma wbudowane 15 najnowszych sekcji CHANGELOG (`electron.vite.config.mts` `__FI_CHANGELOG__`,
  `releaseNotes.ts` `notesOf`) – panel „Co nowego w wersji X” pokazuje się z nich, gdy notatek z GitHuba nie ma
  (aktualizacja spoza aplikacji, offline), po aktualizacji z wersji Y także wersje pośrednie (`justUpdated.from`).
  Zmiana folderu kopii zapamiętuje poprzedni dla tego folderu danych (`config.json` `backupDirsBefore`, addytywnie,
  najwyżej 8, `backupDirsAfter`): jego kopie zostają na liście pod nagłówkiem „Wcześniejszy folder kopii”, liczą się do
  „Ostatnia kopia” i dają się odzyskać (`listedBackup` czyta tylko kopie z folderów listy); powrót do folderu zdejmuje go
  z listy; nieudany zapis ustawienia cofa folder kopii. Tekst panelu mówi o 5 ostatnich kopiach ręcznych. Nieudany zapis
  `config.json` (plik zajęty) ponawia się sam co 5 s z najnowszym stanem, aż się uda (`ConfigStore.retryLater`) –
  komunikat w oknie to mówi. Dopisek (przegląd N5): ustawienia ważne dopiero po zapisie (`config.ts` `ONLY_ONCE_SAVED`:
  folder kopii i lista wcześniejszych, folder i program ICTTJ, token GitHub, sprawdzanie i pobieranie aktualizacji) przy
  odrzuconym zapisie wracają w pamięci do tego, co ma `config.json` (pole zmienione w trakcie zostaje przy nowszej
  wartości), z komunikatem „config.json jest zajęty… zmiana nie została zapamiętana. Spróbuj ponownie” (`ConfigNotSavedError`) –
  ponowiony zapis nie przywraca ich po restarcie, a ekran (folder kopii w magazynie, odczyt ICTTJ, panel tokenu,
  przełączniki aktualizacji) zostaje przy zapamiętanych. Reszta działa od razu i zapisuje się później: zasobnik i start
  z Windows (T433), preferencje komputera, okno, folder danych i plików z mBanku, pobrana aktualizacja (gotowa do
  instalacji, a nie „nie udało się pobrać”, gdy tylko `config.json` odmówił). Zmiany z chwili nieczytelnego `config.json` (`held`, B114) zostają, aż zapis je
  weźmie: odczyt, po którym zapis jest odrzucony, kończy się (ustawienia działają, odczyt nie jest ponawiany), zmiany
  idą do ponawianego zapisu, a kolejny odczyt nakłada je na plik jeszcze raz (także zmiany zrobione po odczycie, do
  udanego zapisu) – wcześniej odczyt je zdejmował i przepadały z nieudanym zapisem. Dopisek (przegląd 2 N5): pamięć
  zawsze = to, co ustawiono w tej sesji – każdy odczyt (także nieudany co 15 s, plik usunięty albo uszkodzony i odłożony)
  nakłada zmiany `held` na swoją podstawę (plik albo domyślne), a plik usunięty albo odłożony dostaje je od razu; zasobnik,
  ICTTJ, folder kopii i pobrana aktualizacja nie wracają do domyślnych. „Nie została zapamiętana” tylko wtedy, gdy
  `config.json` naprawdę nie ma nowej wartości: zmiana zabrana przez wcześniejszy zapis z kolejki (każdy pisze najnowszy
  stan) jest zapisana – bez komunikatu i bez cofania (`ConfigStore.update` porównuje z `saved`, stanem pliku).
  Dopisek (przegląd 3 N5): zmiana czekająca na liście folderów (`recentDirs`, `backupDirsBefore`) jest zmianą elementów –
  dopisane na początek i usunięte (`config.ts` `listChange`, `applyHeld`) – nakładaną na listę z pliku z jej granicą
  (8), nigdy całą listą zbudowaną na domyślnych (folder otwarty przy nieczytelnym pliku zostawiał z 8 ostatnich folderów
  tylko siebie, a wcześniejsze foldery kopii znikały).
- **T435** Wpis ICTTJ z pierwszych dni budżetu (1.15.9, N5 – AP-26, AF-47 = C15, DO sp. 2; D72, T63; **zmienia zdanie T162**
  „bez Portfela XTB dla okna zaczętego przed startem”): „sprzed startu” tylko wpis z datą przed startem (`deliveries`:
  `!counted(e.date)`); wpis od startu, którego okno pary (−3 dni) zaczyna się przed startem, czeka na import jak każdy
  („czeka na import”, na liście do zadokowania – okno dokowania pozwala zadokować na Portfelu XTB od razu). Po oknie
  (plik banku sięga dalej) „Portfel XTB?” tylko, gdy historia banku kont z XTB sięga pierwszego dnia okna
  (`DeliveriesInput.bankFrom` – najpóźniejszy z pierwszych wierszy z banku tych kont, `dock/state.ts` `coveredOf`) –
  para sprzed startu byłaby w niej i dała „sprzed startu”; bez tej historii dostawa zostaje „czeka na import” z
  `unseen` i tekstem „bez pary w mBanku – zadokuj na Portfelu XTB albo pomiń wpis, jeśli pieniądze wpłynęły przed
  startem budżetu” (wybór użytkownika – bez ryzyka podwójnego liczenia saldem otwarcia). Para silnika bez zmian
  (`pendingPairsFor` – tylko wpisy z operacją).
- **T436** „Czeka na import do …” tylko z datą w przyszłości (1.15.9, N5 – AP-26, DO sp. 3): dostawa po oknie, gdy plik
  banku kończy się w oknie (`coveredTo ≤ until`), ma `Delivery.fileTo` (koniec pliku); okno dokowania mówi „ostatni plik
  z mBanku kończy się dd.mm.rrrr – zaimportuj nowszy” (`waitingText`), odprawa „czeka na nowszy plik z mBanku (ostatni
  kończy się dd.mm)”; w oknie – jak dotąd „FI czeka na import do” dnia końca okna.
- **T437** Dokowanie na ekranach (1.15.9, N5 – AP-26: DO sp. 5, 7, 13, MO.7, PR sp. 2; DM sp. 9 – **zmienia część T342**
  „ostatnia dostawa (data, do zadokowania)”): (1) „ostatnia dostawa – dokąd poszła?” dopiero po dokowaniu – ostatni
  wpływ `trading` z rekordem dokowania (`deliveryWhy(log, …, docked)`; para liczona według puli wpisu i wpływ XTB bez
  dokowania to „Do zadokowania” w Stanie okrętu); dostawa to wypłata z XTB (słowniczek) – wpłata domownika nią nie jest
  (DM sp. 9 bez zmian); (2) jedna data dostawy – dzień pieniędzy w banku (`deliveryDay`: operacja, bez niej wpis): wiersz
  panelu Dokowanie (dzień wpisu w dymku), odprawa i Meldunki; okno dokowania pisze „wpis z dd.mm.rrrr” przy innym dniu
  banku; (3) zadokowane dostawy zostają na liście przy wyłączonym ICTTJ albo nieodczytanym wpisie (`fromDocking` –
  wpis z rekordu dokowania: pula, `entryDate`, kwota operacji; wpis usunięty w ICTTJ – jak dotąd do ponownego
  dokowania); (4) toast: „Zapisz podział” zadokowanej – „Zmieniono podział dostawy X zł.”, nowe dokowanie – „Zadokowano
  X zł”, zawsze kwota operacji (banku przy innej kwocie – B22), także „Wycofano dokowanie” (`dockedText`); (5) ostrzeżenia
  folderu ICTTJ: wpis z nieznaną pulą osobno („Wpisy ICTTJ z nieznaną pulą (N) – FI je czyta”, nie „Pominięte pliki”),
  wpis w dwóch plikach – plik pominięty z plikiem, który FI bierze. Po scaleniu z N2 (integracja 2 N5): (1) obejmuje
  też część T342 z przeglądu 2 N2 – para wpisana na Portfelu XTB (B69) z częścią domownika i częścią spłaty pożyczki
  czeka w „Do zadokowania” (wpływ bez tych części), nie w „ostatniej dostawie”; po „Zadokuj” staje się wypłatą XTB
  (`asPayout`) i jest ostatnią dostawą według swojej puli.
- **T438** Firewall – słowo i potwierdzenie (1.15.9, N5 – AP-26, DO sp. 6, 12; spec „Zasięg i firewall” – „czerwony alarm,
  potwierdzenie i poważne naruszenie”, wnioski sekcja 5 – D99 pkt 9): (1) „firewall” w odprawie, Meldunkach
  i powiadomieniu o zwrocie do masy tylko, gdy silnik liczy go wbrew rozkazowi (`againstFirewall` – alarm `firewall`
  operacji dostawy); zwrot bez operacji w banku – bez werdyktu („do potwierdzenia.”); (2) dopłata do XTB wykryta tylko
  z banku (alarm firewalla, bez wpisu ICTTJ w dostawach do zadokowania, czekających i zadokowanych) – meldunek „Firewall”
  „Dopłata do XTB X zł z dd.mm wbrew rozkazowi firewall … – potwierdź” z „Pokaż” i „Potwierdź” (`topUpsToConfirm`, 30 dni
  – `TOPUP_CONFIRM_DAYS`); potwierdzenie = rekord dokowania operacji bez wpisu i puli (`derivedId(tx, topup:…)` – dwa
  komputery piszą jeden plik; „Cofnij”) – pieniędzy, alarmu ani naruszenia w grze nie zmienia. Dopłata z wpisem ICTTJ
  potwierdza się jak dotąd w oknie dokowania. Telefon meldunku nie pokazuje (dokowanie tylko na komputerze). Bez zmian
  formatu (rekord dokowania jak dotąd).
  Dopisek (przegląd N5 5 – silnik pieniędzy): potwierdzenie zapisuje `countedFrom` = utworzenie operacji
  (`topUpConfirmation`, `calc/inbox.ts` – jak dokowanie pary liczonej według puli, T363), więc chwila operacji w silniku
  (`cameIn`) zostaje jej własna: przeniesienie środków celu (T340) i „Dopełnij kadłub z osłon” (T373) z jej dnia,
  zrobione między importem a kliknięciem, liczą się po dopłacie jak przed potwierdzeniem – warstwy, alarm firewalla,
  `drawShields` i dzień gry bez zmian. Wcześniej rekord bez pola liczył się od kliknięcia (T128): dopłata 9:00,
  przeniesienie celu do osłon 12:00, potwierdzenie 20:00 – przeniesienie przed dopłatą, osłony przy niej wyżej, alarm
  i naruszenie znikały (z dopełnieniem kadłuba – inne kadłub i osłony). Testy: scenariusz recenzji w oknie
  (`n5-review1-fixb-store.test.ts`) i własność na 300 losowych dniach – stan silnika z potwierdzeniem i bez niego
  identyczny (`n5-review1-fixb.test.ts`). Pole addytywne jak w T363; potwierdzeń sprzed poprawki w danych nie ma (1.15.9
  niewydana).
- **T439** Domownicy w grze, dzienniku i listach (1.15.9, N5 – AP-19: AF-22, AF-23, AF-58, OP sp. 1, SW sp. 3, SW.12,
  SW sp. 9, DM sp. 6, 7; R-17 – D99 pkt 9; D80 b, D91 bez zmian): (1) „plan czy impuls?” od mojej części zakupu bez
  tego, co z definicji zaplanowane: `impulseAmount` – linie własne (nie domownika, finansowane ani prezent), bez
  płatności ładowni (kontener: czynsz, rata) i kategorii systemowej „Gotówka” (bankomat); `asksImpulse` liczy z tego
  wszędzie – „?” na liście, edytor, Wywiad, Raporty, szybki wpis (części wspólnego zakupu i paragonu); zakup z celu nadal
  pyta; (2) dziennik kapitański (Wywiad, Raport wachty) – kwota własna (`ownSpent`; przykład audytu: plan 1 060,98 zł
  z częścią domownika 300 zł = 760,98 zł), oznaczony zakup samego domownika się nie liczy (jak w grze); (3) notka ciszy
  nocnej przy zakupie domownika – „to nie Twój wydatek, w grze bez naruszenia” (`nightVerdict`, jak `game.ts`);
  (4) domownik „pytaj” bez wartości domyślnej: szybki wpis nie zaznacza „przychód / zaliczka”, podgląd pyta, zapis
  odmawia przy reszcie ponad dług („Wybierz, czym jest reszta X ponad to, co … ma oddać”; `restToChoose`; reszta po
  częściach innych osób i części spłaty pożyczki – D100, `senderOwn`, integracja 2 N5); edytor Operacji
  (zapis od razu) – bez zaznaczenia i z dopiskiem „pytaj: wybierz (do wyboru liczona jako przychód)”; pierwszy wybór
  zapamiętany jak dotąd; (5) „Pokaż zakupy” przy „X: do oddania” (Meldunki) i linia odprawy – zakupy tej osoby do
  oddania z całej historii (`refundablesFilter`: osoba + „do oddania” / „częściowo oddane”); „wydatki domowników ›” –
  wszystkie jak dotąd; (6) saldo na start rozliczeń nigdy jako „1 zakup” (`openText`): Meldunki „wskaż, co spłaca
  (do oddania: saldo na start rozliczeń)”, przy długu wyrównanym „zwrot … wyrównał dług – wskaż, co spłaca: …”; Radar
  „rozliczony” zamiast „bez długu”, lista „do oddania: …” / „czeka na przypisanie zwrotu: …”; odprawa „zwrot czeka na
  przypisanie (Meldunki)” – reguła księgi (D91 a) bez zmian; (7) dopisek „zmieni przychód zamkniętego miesiąca” przy
  każdej wpłacie z miesiąca przed bieżącym (`waitingForPurchase(…, month)`, dotąd – tylko sprzed miesiąca zakupu),
  miesiąc słownie; (8) szybki wpis „Za domownika” bez wybranej osoby – „wybierz, kto finansuje zakup”, nie imię i
  zaliczka pierwszej osoby; (9) zwrot towaru w edytorze – „Czyj zakup: zakup: X” zamiast „Zwrot dla: finansuje: X”.
- **T440** Szybki wpis – mniej klawiszy (1.15.9, N5 – AP-20, SW.36, SW sp. 5, 6): „Plan czy impuls” klawiszem z każdego
  pola okna – Alt+P plan, Alt+I impuls (sam Alt: AltGr = Ctrl+Alt pisze polskie litery; `e.code`, więc niezależnie od
  układu); sekcja dziennika zostaje na swoim miejscu, przy pytaniu podpowiedź „Alt+P / Alt+I”. Typowy wpis „Orlen 250
  z planem” to 11 klawiszy zamiast 21 (licznik w `tests/e2e/ap20.spec.ts`, ≤ 12). Klawisz wciśnięty, zanim kwota dobiła
  do progu, nic nie zapisuje: okno wysyła `impulse` tylko, gdy dziennik pyta (`asks`) – także gdy kwotę potem obniżono.
  Tagi z „#” w nazwie i notatce widać przed zapisem jako przygaszone chipy obok pola tagów (`quick-tag-hash`; tag już
  w polu nie powtarza się); chip pola tagów ma wyraźne „×” w osobnym polu za linią (ikona zamknięcia, dymek „Usuń tag
  #…”). Przy okazji: `tagsLost` liczył tag z literą „s” jako nowy (`/s+/` zamiast `/\s+/`) – poprawione.
- **T441** Kontrahenci, ostatnie konto i dziennik (1.15.9, N5 – AP-20, SW sp. 7, 8, 11, OP sp. 10, WY.13): (1) nazwa
  operacji na liście, w Namierzonych celach i w dzienniku Wywiadu – `operationName`: kontrahent, a bez niego tytuł; tytuł
  z banku bez dopisków banku (`cleanBankName` z miastem: „BANKOMAT EURONET 0412 /TESTOWO DATA TRANSAKCJI: …” →
  „BANKOMAT EURONET 0412”), tytuł wpisany ręcznie bez zmian; dane i klucze bez zmian. (2) Same wielkie litery banku
  jak pisze człowiek (`readableName`: „KEBAB ROMA” → „Kebab Roma”, „APTEKA DBAM O ZDROWIE” → „Apteka Dbam o Zdrowie”,
  krótkie słowo bez samogłoski i słowo z cyfrą zostają – KFC, Z1234) – tylko w podpowiedziach szybkiego wpisu i
  w Namierzonych celach; lista Operacji i edytor pokazują nazwę banku tak, jak przyszła (szukanie, „Zapamiętaj”).
  Nazwa marki: sieć ze słownika, inaczej ostatnia wpisana ręcznie, inaczej ostatnia z banku. (3) Aliasy: „połącz
  nazwy…” w Namierzonych celach – „[nazwa] to ten sam sprzedawca co [nazwa]” robi to samo co „Połącz nazwy” importu
  (`mergeNames`, D78: jedna marka w Wywiadzie, Operacjach, u oficera i w kolejnych importach), toast z „Cofnij”,
  rozłączenie jak dotąd w Ustawieniach → Import z banku. Bez łączenia samoczynnego („Mokka” w „KAWIARNIA MOKKA”) –
  zgadywanie łączyłoby różne sklepy. (4) Ostatnie konto „w folderze” bez nowego pola: konto operacji wpisanej ręcznie
  najpóźniej (`createdAt`, z każdego komputera folderu; import i pusty szkic się nie liczą – `lastAccountOf`), potem
  zapamiętane na tym komputerze, potem pierwsze; to samo dla Ctrl+N. Nie w `fi.json`: zapis przy każdym wpisie to
  scalanie `fi.json` między komputerami bez potrzeby, a rekordy już to wiedzą. Dopisek (integracja N5): „wpisana
  ręcznie” to `typedByHand` – rekord nie ma znaku pochodzenia, więc operacje zapisane przez samą aplikację rozpoznają
  rodzaj i znane pola: z banku (`bank`); rodzaj inny niż wydatek i wpływ (korekta potwierdzenia salda, operacja Portfela
  XTB z dokowania, przelew – „Zaplanuj przelew własny”, pożyczka, PIT-38); płatność kontenera (`containerId` –
  „Zapłacone” w Ładowni, rata pożyczki); zwrot gotówką domownika (tytuł „Zwrot gotówką: …”, `CASH_REPAY_TITLE`);
  „Wykonaj teraz” boi (operacje z `done` boi); pusty szkic. Kreator, reguły i import nie zakładają operacji bez `bank`.
  Wydatek wpisany w edytorze i powiązany z kontenerem też się nie liczy – rzadki, a pomyłka w drugą stronę (konto
  z dokowania) gorsza; nowego pola pochodzenia nie ma – stare rekordy i tak by go nie miały. (5) Wywiad → Dziennik
  kapitański: „Wpisy dziennika” – treść wpisów okresu (12 najnowszych, data, kontrahent, plan / impuls, kwota; klik
  otwiera operację; `logEntries`). Dopisek (integracja N5): kwota to część własna (`ownSpent`), jak w licznikach
  dziennika (R-17, T439); zakup bez części własnej (samego domownika) nie trafia na listę.
- **T442** Fokus w oknach i palecie (1.15.9, N5 – AP-34, IN.28, AF-74, IN sp. 2): `components/trap.ts` (`useFocusTrap`)
  w `Modal`, palecie komend i ściądze F1 (teraz `role="dialog"`): po otwarciu fokus wchodzi do okna (ramka okna z
  `tabIndex=-1`, żeby Enter niczego nie kliknął; pole z `autoFocus` – palety – zostaje), Tab i Shift+Tab krążą po
  elementach okna, fokus wypchnięty pod nakładkę wraca do okna; tylko wierzchnie okno trzyma fokus (stos jak Esc w
  `Modal`). Po zamknięciu fokus wraca na element sprzed otwarcia (czytany przy pierwszym renderze), chyba że działanie
  okna samo go gdzieś postawiło.
- **T443** Operacje – Ctrl+N, okres i kolejność pól (1.15.9, N5 – AP-34, IN.3, IN sp. 3, 4, OP sp. 8, 9, AF-56; zmienia
  B77 w części „bez filtrów”): (1) Ctrl+N nie czyści wyszukiwania; nowa operacja zostaje na liście także po zapisie
  (`keptId`), dopóki filtr się nie zmieni; pozostałe filtry zdejmowane jak dotąd (widok, B88), okres – miesiąc nowej
  operacji jak dotąd. (2) Okres listy pamięta ten komputer, gdy to „cała historia” albo „od – do”; wybrany miesiąc nie
  (lista startuje na bieżącym, B81 – miesiąc to „gdzie patrzę teraz”). (3) „Mój filtr” wraca też do swojego okresu
  (zapamiętanego albo bieżącego miesiąca), nie zostaje przy okresie widoku z Meldunków / Mostka. (4) Edytor wydatku:
  Kwota → Kontrahent → Kategoria, potem Data i godzina, Konto, Tytuł – od kwoty do kategorii dwa Taby (szkic), trzy
  z „wszystkie”; dawniej siedem. Inne rodzaje bez zmian kolejności.
- **T444** Import i pary przelewów (1.15.9, N5 – AP-34, IM.8, IM.19, IM sp. 5, 9, ME sp. 2, AF-59, AF-61): (1) w wierszu
  grupy pierwsza opcja kategorii to „(jak grupa: X)” (albo „(jak grupa)”), wybrana, dopóki wiersz nie ma własnej
  decyzji – jej wybór oddaje wiersz grupie; „— bez kategorii —” to zawsze brak kategorii (B98). (2) Opłata banku (rodzaj
  operacji `fee`) nigdy w temacie podpowiedzi mBanku – zawsze „Opłaty banku” bez kategorii, także gdy plik podaje
  kategorię („Opłaty i odsetki”). (3) Temat podpowiedzi to jedna kategoria banku (klucz tematu z kategorią banku):
  „Edukacja” i „Opłaty i odsetki”, choć dają tę samą kategorię, to dwa tematy – „Przyjmij podpowiedzi” nie łączy
  tego, co bank rozróżnia. (4) Szukanie importu także po rodzaju operacji – jak go pisze bank i po nazwie (bank odmienia:
  „WYPŁATA W BANKOMACIE” nie zawiera „bankomat”; `kindWords`: bankomat, karta, przelew, opłata / prowizja).
  (5) Okno par przelewów sprzed 1.7.0: para, której żadna strona nie wskazuje konta (po samej kwocie i dniu), jest
  niezaznaczona (`pairTickedFirst`) – zaznacza ją użytkownik; „zaznacz wszystkie” jak dotąd. (6) ME.8: ten sam wiersz
  banku zapisany w dwóch operacjach (ten sam klucz albo klucz drugiego formatu z `altKeys`) to duplikat do scalenia,
  nie sygnał „Dwa obciążenia z banku” – meldunki już sobie nie przeczą.
- **T445** Kreator – podział i pierwszy miesiąc (1.15.9, N5 – AP-25, AF-10, KR.12, KR.23, R-4, KR.14, KR sp. 3, 5, 6):
  krok 6 dzieli środki na początek dnia startu (`startMoney` w `calc/start.ts`: saldo wpisane „teraz” minus dzisiejsze
  operacje – `openingFromNow`, ta sama reguła co zapis „Uruchom budżet”; puste pole konta z saldem otwarcia – saldo
  otwarcia i operacje do wczoraj), napis „Środki na początek dnia startu”. Pod podziałem wiersze „W dniu startu”
  (`startEffect` – kolejność silnika: podział, pierwsza pensja z osłon, brak z kadłuba – `paySalary`, potem zaliczki
  domowników do depozytu jak `drawShields`): „Pierwsza pensja do energii” (pensja miesiąca minus wydane przed startem –
  T45), „Depozyt domowników”, „Osłony po starcie (na Mostku)” – na czerwono i z ostrzeżeniem poniżej minimum z rozkazów
  (`shieldsMinimum` = jak alarm silnika), pensja z kadłuba – żółte, częściowa – czerwone. Propozycje kopert dopasowane do
  pensji (`fitEnvelopes`): gdy średnie 3 mies. (T47) przekraczają to, co pensja zostawia po ładowni, odkładkach i
  kopertach wpisanych ręcznie, każda propozycja maleje proporcjonalnie, w dół do pełnych 10 zł (reszta zostaje
  niezaplanowana – łupy); propozycja pensji (D70) bez zmian, kopert wpisanych ręcznie nie zmienia, z informacją pod
  listą. Bez kopert codziennych – ostrzeżenie w kroku 4 („Energia dziś” 0,00 zł od startu) z kwotą do rozdzielenia; bez
  historii nagłówek „bez historii: wpisz je sam” zamiast „średnie z 0 pełnych mies.”. Ślady przerwanego kreatora (AP-22
  bez zmian) uzupełnione o folder ICTTJ wybrany w kroku 5 (cele jego prognozy w folderze) i import zrobiony w trakcie
  (`noteImportTrace` po nowej paczce importu) – z „Cofnij import” w treści pytania.
  Dopisek (przegląd N5 9, 11): informacja „propozycje zmniejszone” tylko, gdy coś zaproponowano (`fitEnvelopes`: bez
  propozycji `fitted` false także wtedy, gdy pensja nic nie zostawia – było „Średnie wydatki (0,00 zł) są wyższe…”).
  „Osłony po starcie” poniżej minimum z rozkazów – kwota kolorem akcentu (`data-state="below-min"`, jak w kursie)
  z ostrzeżeniem pod spodem; na czerwono tylko kwota poniżej zera – zieleń i czerwień tylko dla kwot na plus i minus
  (zmienia „na czerwono i z ostrzeżeniem poniżej minimum”).
- **T446** Start budżetu w całości albo wcale (1.15.9, N5 – KR.29 / AF-14, część „zapis częściowy”; rozszerza T51;
  przeglądy 3 i 4 N5 – najpierw `fi.json`, zastępuje wycofanie startu z przeglądów 1 i 2):
  `finishWizard` najpierw zapisuje wszystko, co czekało (`saveFirst` – członek, cel, inna zmiana; folder, który tego nie
  przyjmuje, nie dostaje niczego ze startu), potem buduje rekordy startu i sprawdza każdy schematem – salda otwarcia
  (zastane saldo otwarcia z nową kwotą i dniem), plan miesiąca, kontener każdej wybranej propozycji (kontener odbiorcy już
  jest – ten; nowy z id nadanym przed zapisem, więc `fi.json` trzyma jego zbiornik). Rekord odrzucony: start odmawia
  („nie da się zapisać rekordu startu: kontener „…” (pole …)”), nic nie zapisane. Dalej **`fi.json` z `budget.start`**
  i resztą ustawień startu jako następny zapis `fi.json` (`writeStart`, `store/data.ts`) z odpowiedzią folderu – do 15 s,
  dłużej z toastem „Folder zapisuje wolno – start czeka…” i czekaniem dalej. Decyzja o zmianie `fi.json` z drugiego
  komputera czeka – start odmawia z komunikatem (okno decyzji otwarte), nigdy nie zapisuje na wersji niewidzianej. Okno
  dostaje start dopiero po odpowiedzi folderu, od razu razem z rekordami startu; zmiana `fi.json` z main z własnego zapisu
  w trakcie startu do okna nie wchodzi (ta sama treść – bez drugiego zapisu). Od kliknięcia do rekordów startu zapisy
  w tle są wstrzymane. Odmowa: w oknie i w folderze nie zmienia się nic – nie ma czego wycofywać; odpowiedzi zostają (także
  szkic na tym komputerze), toast „Budżet nie wystartował – … Nic ze startu nie trafiło do folderu – …”, ponowne „Uruchom
  budżet” zaczyna od nowa (bez drugiego kontenera). Przyjęty: rekordy startu zwykłym zapisem aplikacji (zapis odrzucony –
  toast „Budżet uruchomiony – część zmian nie zapisała się jeszcze w folderze (…)”, autozapis ponawia sam); kontener
  dopasowany do odbiorcy po odpowiedzi folderu – kontener odbiorcy dodany w czasie czekania jest tym kontenerem (zbiornik
  przechodzi na niego, jedyny przypadek drugiego zapisu `fi.json`), płatności połączone (T379). Zmiana `fi.json` w oknie
  w trakcie zapisu (edycja, wersja z drugiego komputera) zostaje – start nałożony na nią, zapisany razem z nią. Inny folder
  pokazany w trakcie zapisu: „Budżet wystartował w poprzednim folderze (ustawienia zapisane), ale … dopisze baner
  „Dokończ” po ponownym otwarciu tamtego folderu”. „Przerwij kreator” jak w N4: odpowiedzi przepadają, ślady (domownicy,
  cele, folder ICTTJ, import) zostają i są wymienione – przed przyjętym `fi.json` nic ze startu nie jest zapisane.
  Przycisk „Uruchom budżet” podaje obok tylko to, czego brakuje (`finishBlockers` – nazwy kont bez salda, pensja, podział
  ponad środki), w folderze tylko do odczytu – powód folderu, a gdy zapisy teraz padają – że start poczeka. Wykrywanie
  i zdejmowanie atrybutu „tylko do odczytu” z plików – czeka na decyzję użytkownika (bez zmian).
  Start niedokończony (przegląd 4 N5): rekordy startu są zapisane na tym komputerze (pamięć okna, klucz `fi.start.left:`
  z folderem – jak szkic kreatora) od przed wysłaniem `fi.json` do chwili, gdy każdy jest w folderze; do tego czasu żaden
  zapis w tle nie rusza (gra – start i zamrażanie dni, cele ICTTJ, start rozliczeń). Okno zamknięte „bez zapisu” po pytaniu
  o niezapisane, awaria albo inny folder w trakcie: po ponownym otwarciu folderu z tym `budget.start` baner „Start budżetu
  niedokończony – w folderze brakuje: … Do ich zapisu gra, cele ICTTJ i rozliczenia czekają.” z „Dokończ” – zapisuje tylko
  rekordy, których w folderze nie ma (po id; rekord zastany, który folder ma w starej wersji – saldo otwarcia albo plan
  sprzed kreatora – zostaje, jak jest), kontenerowi dopasowuje odbiorcę jak start i łączy jego niepołączone płatności; w tym
  samym oknie, gdy zapis rekordu startu padł, ten sam baner z powodem („Dokończ” ponawia zapis). Rekord startu, który
  folder ma w swojej wersji – czeka decyzja o zmianie z drugiego komputera, zapisała go nowsza wersja (B67) – nie
  wstrzymuje dłużej zapisów w tle, z komunikatem „folder ma już swoją wersję części rekordów startu (…)”; rekord usunięty
  przez użytkownika nie wraca. Zapisane – pamięć znika. `fi.json` bez `budget.start` (start nigdy nie dotarł) – pamięć
  znika przy otwarciu folderu. Pamięć jest tego komputera: drugi komputer, który zobaczy `fi.json` przed saldami, dostaje je
  chwilę później przez OneDrive jak każdą zmianę i do tego czasu liczy budżet bez nich tylko na ekranie – zapisy w tle robi
  tylko komputer „w użyciu” (D86), pierwsze zamrożenie dni czeka po otwarciu folderu i po każdej zmianie z drugiego
  komputera (B33, T199), a pierwszy dzień gry to dzień po starcie, zamrażany najwcześniej dwa dni później. Zapis wszystkiego
  (zamknięcie okna, zmiana folderu, Ctrl+S) czeka na zapis `fi.json` startu w drodze i zapisuje rekordy, które przyszły
  z jego odpowiedzią. Rekordy startu (pamięć i czekanie) to zmiany z `apply` – klucze zapisów przed nim i po nim, bez
  haka w zapisach; kolejka `fi.json` w `writeStart` własna, bo zwraca odpowiedź startu (`enqueue` zapisuje stan okna).
  Zastąpione (przeglądy N5 1–3): rekordy startu przed `fi.json` i ich wycofanie przy odmowie (`refusedStart`,
  `withdrawStart`, `WizardState.startWrites` / `startContainers` w szkicu, znacznik salda `byStart` w `budgetStartOf`,
  banerze N23 i wyroczni, usunięcie warunkowe `deleteRecords(…, expected)` z `contentMark` i `ChangedSinceError` w procesie
  głównym), a także cofanie `fi.json` w oknie po odmowie (`takeBackSettings`). Każda runda przeglądu znajdowała w wycofaniu
  nowe przypadki – odczyt z pamięci zamiast pliku, błąd `stat` jako brak pliku, starsza wersja ignorująca `byStart`, ponowny
  zapis nieaktualnej wersji po odmowie, salda `byStart` w warstwach, błąd przypisany innemu rekordowi. Odwrócona kolejność
  zamyka tę klasę: przy odmowie nie ma czego wycofywać, a stan pośredni (`budget.start` przed saldami) niczego nie zapisuje
  w tle i daje się dokończyć. Pole `byStart` nie zostało wydane – usunięte ze schematu bez śladu (bez `SCHEMA_VERSION`).
  Rozważone i odrzucone: `fi.json` najpierw w oknie i zapis `writeNow` (okno liczyłoby budżet bez sald przez czas zapisu,
  a odmowa wymagała cofania); znacznik „start w toku” w folderze (pole schematu, widoczne dla starszych wersji) – pamięć na
  tym komputerze wystarcza, bo dokończyć może tylko komputer, który start zaczął; zapis wielu plików naraz w jednym kroku –
  folder (OneDrive) tego nie ma.
- **T447** Propozycje z historii i pierwsze dni (1.15.9, N5 – AP-25, AF-13, KR.19, KR sp. 9, ME sp. 3, AF-53; rozszerza
  T286): rachunek o zmiennej kwocie także co 2 miesiące (`VARIABLE_MID_CYCLES`) – co najmniej 3 ostatnie płatności w
  odstępie cyklu (±12 dni), kwoty ±60% mediany, w swoim dniu miesiąca (±6 dni), kwota = 75. percentyl roku w górę do
  złotych, `variable`; co 3 i 6 miesięcy – dalej tylko stała kwota. Harmonogram nie powstaje z miesięcy jeden po drugim
  (`cyclicRun` – także przez nowy rok: subskrypcja płacona co miesiąc i anulowana to nie opłata „w miesiącach”; opłata
  sezonowa w ciągłych miesiącach – do dodania ręcznie). Nowe cele prognozy ICTTJ dostają priorytety według terminów
  (najbliższy miesiąc pierwszy, bez terminu na końcu, przy równych – kolejność scenariusza); istniejące cele bez zmian.
  Meldunki budżetu (bez kategorii, salda, duplikaty, przelewy…) dopiero od startu kreatora (`inboxStarted`:
  `budget.start`), przed nim tylko sprawy folderu – także przy saldzie otwarcia z dawną historią. „Nowe dane gdzie
  indziej” na folderze z innymi plikami nie zakłada podfolderu bez słowa: komunikat i „Utwórz podfolder FinancialIntel”
  (jak „Otwórz istniejące”); podfolder z danymi FI otwiera się jak dotąd.
- **T448** Raporty i plan na przełomie (1.15.9, N5 – AP-24, AF-68, RY sp. 2, 3, 6, PM sp. 3, 4, 5, 10, 12): jeden
  „bieżący” tydzień raportu wachty – tydzień należny (`defaultWatchMonday`, od niedzieli 18:00 bieżący, wcześniej
  poprzedni pełny); „później ›” nie przechodzi za niego (tydzień w toku nie jest raportowany), „Koperty na następny
  tydzień” tylko przy nim. Raport wachty pokazuje pokrycia przekroczonych kopert z dni tygodnia (`weekCovers`, dzień
  warszawski chwili pokrycia, tekst jak w dzienniku Dowództwa). Debriefing miesiąca w toku (Raporty): „Bilans paliwa –
  miesiąc trwa – wynik po jego końcu”, bez stopy oszczędności. Łupy zmienione po decyzji (późny import) – jedna reguła
  `lootChange` w Planie miesiąca i w Raportach → Debriefing („było / jest”, podział przeliczony). Plan miesiąca bieżącego
  i przyszłego: debriefing podpisany „(ostatni zamknięty miesiąc)” z notką, że pokazany miesiąc trwa albo się nie zaczął.
  „Pensja” zawsze pokazuje średnie koszty (przy pensji równej propozycji – „pensja równa propozycji”, bez przycisku).
  „+ łupy z …” z dopiskiem „poza pensją – nie wchodzi do „Rozdzielone”” (PM sp. 3); w planie kampanii „rok wcześniej”
  dla miesiąca sprzed pierwszej operacji – „— (przed historią)” (`YearCell.yearAgo` null), nie 0,00 zł.
- **T449** Przegląd roczny (1.15.9, N5 – AP-24, R-19, AF-34, RY.24, RY sp. 5, RY.25): miesiące roku tylko z historią
  (`yearSpan`: od pierwszego dnia danych – operacja albo saldo otwarcia – do bieżącego miesiąca); miesiące przed nim jednym
  wierszem „styczeń … – sierpień …: brak historii”, przyszłe nie są w tabeli (sumy roku bez zmian). Pieniądze i siła
  floty „na początku” w roku, w którym dane zaczynają się później niż 1 stycznia – z datą tego dnia: „saldo otwarcia
  dd.mm.rrrr” (saldo otwarcia tego dnia) albo „początek historii dd.mm.rrrr” (kwota bez zmian – T81). Siła floty netto
  „z należnościami, po odjęciu długu” (było „bez długu”). Cele osiągnięte w roku – z logu silnika i z `achievedAt`
  (także zarchiwizowane później), w kolejności dojścia. Przypomnienie w styczniu: powiadomienie „Przegląd roczny” raz
  (klucz `year:<rok>`) za rok zamknięty, gdy budżet w nim działał; własny przełącznik `NotifyPrefs.yearReview`
  (config.json komputera, addytywnie, domyślnie włączony), kliknięcie – Raporty → Przegląd roczny (w styczniu rok
  zamknięty); wiersz w tabeli powiadomień specyfikacji.
- **T460** Kreator CSV innego banku (1.16.0, R1 – AP-43, raport 2.2 c): plik, który nie jest plikiem mBanku i do którego
  nie pasuje mapowanie żadnego konta, otwiera na ekranie Import kreator kolumn – podgląd pierwszych wierszy, separator
  (; , tabulator |), kodowanie (wykryj / UTF-8 / Windows-1250), wiersze przed nagłówkiem, wiersz nagłówka, format daty
  (7 zapisów), znak dziesiętny („1 234,56” / „1,234.56”), role kolumn: data operacji (wymagana), data księgowania, kwota
  ze znakiem albo uznania + obciążenia (obie), opis / tytuł albo kontrahent (co najmniej jedno), rodzaj operacji, saldo
  po operacji, numer rachunku kontrahenta, waluta; propozycja z nazw nagłówka (`guessCsv`), podgląd wyniku pierwszych
  operacji i brakująca rola przy przycisku. „Zapisz kolumny i wczytaj plik” zapisuje mapowanie przy koncie w `fi.json`
  (`importFormat: 'csv'`, `csvMapping` – addytywnie, bez `SCHEMA_VERSION`; wartości nowszej wersji zostają – `openEnum`,
  `looseObject`; mapowanie nieczytelne dla tej wersji odpada, konto zostaje), potem czyta nim plik; konto z importem
  mBanku zostaje `'mbank'` (mapowanie dopisane – przypomnienia o imporcie i misja „Łączność z bazą” działają dalej),
  „Nowe konto…” zakłada konto rodzaju „konto bankowe”. Następny plik: najpierw mBank, potem konta (niezarchiwizowane)
  z mapowaniem, którego nagłówek jest wśród pierwszych 60 wierszy pliku (linia dopisana przez bank nad nim nie
  przeszkadza; bez nagłówka – pierwsze operacje czytelne), konto wybrane wcześniej pierwsze; „Zmień kolumny” otwiera
  kreator z mapowaniem pliku. Wiersz: uznania na plus, obciążenia na minus bez względu na znak w pliku; waluta z kolumny
  albo z kwoty – inna niż PLN pominięta z powodem (jak w mBanku); godzina przy dacie nie jest czytana (import bez
  godzin); kontrahent z kolumny bez dopisków banku (`cleanBankName`), bez kolumny – z opisu. Ustawienia → Konta: wybór
  „bez importu / CSV z mBanku / CSV innego banku” zamiast pola „import CSV z mBanku”. Plik, który nie jest tabelą –
  błąd obok otwartego pliku (N12). Przegląd R1: kreator pliku, do którego nie pasuje żadne mapowanie, proponuje zawsze
  nowe konto (3); wybór istniejącego konta z innymi kolumnami pyta „Zastąp kolumny” (`csvReplaces`, bez odpowiedzi –
  odmowa ze słowem), „Zmień kolumny” zmienia mapowanie konta, którym plik był czytany (`mappingAccountId` – nie konta
  wybranego potem; 10). Mapowanie konta „bez importu” nie czyta plików, mapowanie nieczytelne dla tej wersji jest
  pomijane (`accountMapping` – `safeParse`; 7). Mapowanie, którego `fi.json` nie zachowa (kolumna od 200, nagłówek ponad
  200 komórek albo komórka ponad 200 znaków), nie jest zapisywane – kreator mówi dlaczego; nazwa nowego konta skracana
  przed numerem do 40 znaków („… 2”), zmieniona – ze słowem (5). Inny separator albo kodowanie: role po nazwach nowego
  nagłówka, inaczej tylko te w kolumnach pliku (`columnsFor`; 11). Drugi przegląd R1 (4, zmienia 11): inne kodowanie
  nie rusza ról; inny separator – znikają tylko role poza kolumnami pliku, ustawione ręcznie zostają (żadna nie została –
  po nazwach nagłówka). Kwota z drugim znakiem dziesiętnym poza tysiącami
  („12.50” przy „,”) – nieczytelna, wiersz pominięty z powodem (14).
- **T461** Tożsamość wiersza CSV innego banku (1.16.0, R1 – AP-43; przegląd R1 1): `bank.key` =
  `csv:<odcisk(konto|data|WIERSZ|kwota)>:<n>`; WIERSZ – wszystkie komórki wiersza w ich kolejności (bez pustych na
  końcu), jak w pliku, niezależnie od ról kolumn – zmiana mapowania nie zmienia kluczy (`rowText`; to samo pole
  `bank.description`, więc B35 – ten sam wiersz na innym koncie – liczy go jak dla mBanku); `n` – numer wiersza w obrębie
  dnia wśród wierszy o tej samej dacie, treści i kwocie (dwa takie same wiersze jednego dnia to dwie operacje), nie
  pozycja w dniu – pozycja zmienia się, gdy plik zaczyna się później albo bank dopisze operację w środku dnia. Bank,
  który zmienia komórki wiersza (operacja w toku zaksięgowana – saldo, stan, data zakończenia), daje mu inny klucz: miara
  B5 (kwota, ±3 dni, podobna nazwa, dzień w okresie pliku) obejmuje dla CSV także operacje tego samego formatu
  (`byMeasure`) – tylko te, których klucz pliku nie znalazł; nowy klucz dopisany do `altKeys`. Drugi przegląd R1 (1,
  zmienia): usunięte operacje CSV tego samego formatu też – tylko te, których wiersza plik nie ma po kluczu
  (`DeletedRow.keys`: `bank.key` i `altKeys`); wiersz usuniętej obecny po kluczu zostaje poza importem po kluczu, a nowy
  taki sam zakup dzień później wchodzi. Drugi przegląd R1 (7): pola banku w granicach wpisu (`bankRowSchema`,
  `transactionSchema` – opis 2000, kontrahent 300, rodzaj 200, tytuł 1000 znaków); dłuższy opis skrócony z odciskiem
  całego tekstu na końcu (`within`) – tożsamość z pełnego wiersza, ta sama przy B35 i w panelu duplikatów. Klucze
  `csv:` sprzed przeglądu nie były wydane (R1 bez wydania) – bez migracji. Ponowny import pliku – wszystko „już zaimportowane”,
  plik zachodzącego okresu – wspólne dni znane, reszta nowa. Format wiersza mówi przedrostek klucza (`keyKindOf`,
  `formatOfBanks` → 'csv'), bo klucz zachowuje każda wersja: `bank.format` zostaje 'mbank' (w 1.15.9 zamknięty enum –
  inna wartość zrobiłaby operację nieczytelną), `bank.source` nie jest zapisywane (1.15.9 by je zgubiło przy zapisie).
  B5 (ten sam wiersz w innym formacie: kwota, ±3 dni, podobna nazwa) działa między CSV a plikami mBanku na tym samym
  koncie jak między listą a historią rachunku. Opis z banku operacji CSV to cały wiersz pliku („Opis z banku” w edytorze
  operacji, słowa reguł tytułu).
- **T462** CSV innego banku – ten sam przebieg co mBank (1.16.0, R1 – AP-43): plik czytany do `MbankFile` w formacie 'csv'
  (bez właściciela rachunku, numeru rachunku i okresu – okres z dat wierszy), dalej `planImport` → `buildImport`:
  reguły i nauka, przelew własny po nazwiskach z ustawień, domownicy, pożyczki, bankomat, łączenie z wpisami ręcznymi,
  duplikaty, kopia przed importem, paczka i „Cofnij import”; kolumna salda daje telemetrię salda i potwierdzenie salda
  jak historia rachunku (kolejność sald po dacie księgowania; notatka „Saldo z pliku banku (CSV)”). CSV nie ma operacji
  nierozliczonych – bez propozycji usunięcia zniknionych (tylko lista operacji mBanku). Nie zmienia się: pliki innych
  banków nie są szukane w Pobranych (F14 – tylko mBank), przypomnienia o zaległym imporcie i misja liczą konta z importem
  mBanku. Przegląd R1 4: rozpoznanie (domownik, spłata pożyczki, przelew własny, bankomat, zwrot towaru, opłata banku)
  czyta rodzaj operacji słowami mBanku – CSV dostaje go przy odczycie (`operationOf`): rodzaj z pliku, gdy zaczyna się
  słowem, które import zna („Płatność kartą”, „Przelew przychodzący”, „Wypłata z bankomatu”), inaczej ze słów rodzaju,
  kontrahenta i opisu (także angielskich: CARD_PAYMENT, TRANSFER, TOPUP, ATM, FEE, REFUND): bankomat, zwrot (wpływ),
  opłata banku (wydatek: prowizja, odsetki, „opłata za kartę / prowadzenie”), przelew, płatność kartą; bez słowa – każdy
  wpływ i wydatek z numerem rachunku kontrahenta to przelew (wpłata domownika, spłata, przelew własny – po nazwie),
  wydatek bez słowa zostaje bez rodzaju (zakup – po nazwie). Kreator bez kolumny rodzaju mówi o tym i pokazuje rodzaj
  w podglądzie. Drugi przegląd R1 (2, 8, 9): jedno rozpoznanie rodzaju – rodzaj banku zostaje tylko, gdy czyta go
  `classify.ts` (`readsOperation`: `isAtmOperation`, `isFeeOperation`, `isReturnOperation`, `isTransferOperation` w kierunku
  wiersza, `opKindOf` 'card'); goły „BLIK” czy „OBCIĄŻENIE” – ze słów jak bez kolumny (wpływ z „BLIK” to przelew osoby,
  nie karta); bankomat po kierunku – wypływ to wypłata, wpływ „WPŁATA WE WPŁATOMACIE” (nie przelew na konto gotówki);
  podgląd kreatora nazywa rodzaj tym samym (`operationKindText`). (6) Przelew własny bierze konto drugiej strony z numeru
  rachunku kontrahenta, potem z opisu – nigdy konto pliku (opis CSV to cały wiersz, z numerem własnego rachunku).
- **T463** Import w Web Workerze (1.16.0, R1 – AP-35, AF-30, IM.55): otwarcie pliku – dekodowanie, odczyt wierszy, wybór
  konta, mapowanie konta i plan – w Workerze (`renderer/features/import/worker.ts`, klient `analysis.ts`); jedna czysta
  funkcja `shared/import/analyze.ts` (`analyzeImport`) w Workerze i w oknie, dane budżetu jako `PlanSource` (zwykłe dane
  – kopia strukturalna wiadomości, bez indeksów i funkcji). Pasek postępu: „Odczyt wierszy” 0–60 %, „Rozpoznawanie
  operacji” 60–100 % (komunikat Workera najwyżej co 60 ms). Bez Workera – okno jak przed 1.16.0, po klatce na
  „Wczytywanie…” (Node w testach, WebKit bez Workera, skrypt Workera nie wstał – `error`: od tej chwili okno; błąd
  w Workerze – okno próbuje samo). Jedna analiza naraz: nowy plik, „Zamknij plik” i inny folder przerywają ją
  (`terminate`); zmiany danych w trakcie – plan od nowa zaraz po niej (`replanIfChanged`); „Importuj” w trakcie
  wczytywania innego pliku – odmowa z komunikatem. Przegląd R1 15 (zmienia): ponowny plan po zmianie danych (zapis,
  zmiana z drugiego komputera, słowo kluczowe, scalenie nazw – `replanIfChanged`) idzie do Workera, gdy jest
  (`replanInWorker`: plik bez odczytu, odpowiedź bez wierszy pliku – wracają wiersze okna), a decyzje przenosi na nowy
  plan po jego przyjściu – także podjęte w międzyczasie (`replanImport(plan)`); jeden naraz, zmiana w trakcie – plan
  jeszcze raz po nim; inny plik, konto albo folder albo zapis importu w międzyczasie – plan odrzucony. W oknie zostają:
  zmiana konta pliku, „Cofnij” innego pliku i plan przed zapisem (`runImport` – synchroniczny z podpisem planu).
  Drugi przegląd R1 (10): Worker trzyma plik swojej analizy i ostatnio wysłane operacje (`answerer` – sesja to id prośby
  analizy); ponowny plan wysyła tylko konto, ustawienia, usunięte i zmiany operacji (`operationsDelta`: kolejność id
  i rekordy inne niż wysłane – rekord sklepu nie zmienia się w miejscu); Worker bez tej sesji (inny plik, nowy Worker) –
  plan w oknie. (5) Każde niepowodzenie drogi przez Workera – błąd, odpowiedź niepasująca do danych okna („plan bez
  operacji”, „plan nie z tego pliku”) – analiza albo plan w oknie, nigdy błąd importu ani stary plan.
  Worker jako moduł ES (`worker.format: 'es'` – electron-vite i telefon; telefon nie importuje plików, build go ma).
- **T464** Plan przez wiadomość Workera (1.16.0, R1 – AP-35): operacje planu jadą jako odnośniki (`txRef`: id i widok –
  druga strona przelewu w jednej operacji `sideOf`, strona przelewu sprzed 1.7.0 `legacySideOf`) i wracają z listy
  okna, z której plan powstał (`txOfRef`, `planFromWire`) – te same obiekty co w planie liczonym w oknie, wiersze planu
  i pliku wspólne (jedna wiadomość). **Pułapka:** widok strony poznaje się po obiekcie (`isSideView`, `realOf`) – kopia
  z wiadomości nie byłaby widokiem i zapis wziąłby stronę drugiego konta za samą operację. Test: plan z Workera równy
  planowi okna na liście, historii i CSV z wpisami ręcznymi, przelewami obu rodzajów i nierozliczoną zniknioną; zapis
  `buildImport` z obu – ten sam (`tests/unit/import-worker-ap35.test.ts`).
- **T465** Wydajność importu – próg i pomiar (1.16.0, R1 – AP-35): test 20 000 wierszy przy 20 000 operacji w budżecie –
  cała analiza poniżej 30 s, każdy z dwóch przestojów okna przy Workerze (kopia prośby, kopia odpowiedzi – liczone
  w całości) krótszy niż analiza w oknie (przegląd R1: suma obu pod obciążeniem pełnego zestawu bywała bliska progu); tu (komputer deweloperski, sam test) analiza w oknie ok. 630 ms, okno przy Workerze ok. 280 ms
  (w pełnym zestawie testów 890 / 450 ms). E2E (aplikacja zbudowana, 20 000 wierszy): okno bez Workera ok. 650 ms,
  najdłużej nie odpowiada ok. 590 ms; z Workerem ok. 900 ms (pierwszy raz ok. 1,3 s – start Workera), najdłużej nie
  odpowiada ok. 200 ms (odbiór planu i rysowanie), pasek postępu się przesuwa. Pomiar w maszynie (IM.55) – do zrobienia.
- **T466** Ekran importu – teksty (1.16.0, R1 – AP-43, AP-35): panel „Plik z banku” (było „Plik z mBanku”) z jednym
  zdaniem o pliku innego banku; plik opisany „CSV innego banku · N operacji”; przy wierszach znalezionych miarą B5
  w pliku CSV – „z innego pliku – po kwocie, dacie i nazwie” (przegląd R1 1: także wiersz tego samego banku o zmienionych
  komórkach); kreator: pytanie „Zastąp kolumny”, zdanie o rozpoznaniu bez kolumny rodzaju operacji, rodzaj w podglądzie; okno wyboru pliku „Plik CSV z banku (z mBanku: lista operacji albo historia
  rachunku)”; nagłówek ekranu „CSV z mBanku i innych banków”. Pasek postępu z `role="status"`, stan w `data-phase`,
  `data-pct`; otwarty plik – `data-format`, `data-via` ('worker' / 'window').
- **T467** Reguły importu z warunkami I / LUB (1.16.0, R1 – AP-45): reguła z trybem `conditions` ma listę warunków
  (`conditions`, najwyżej 10) łączonych `combine` – „wszystkie (I)” albo „którykolwiek (LUB)”: kontrahent zawiera
  (litery i cyfry nazwy jak dotychczasowe „zawiera” – `counterpartyKey`, klucze marki, nazwy i całej nazwy), tytuł zawiera
  (całe słowa jak słowo kluczowe, ostatnie może być dłuższe – „czynsz” = „czynszu”; tylko tytuł, nie nazwa), kwota od–do
  (bez znaku, końce włącznie, jeden z nich może nie być podany; kwota nieznana – warunek nie jest spełniony), konto
  (konto operacji; w imporcie konto pliku – `ClassifyContext.accountId` z `planImport`). Kierunek nie jest warunkiem listy,
  tylko polem reguły jak dotąd (wydatki / wpływy / oba) i zawsze obowiązuje razem z warunkami – „wpływy LUB …” łapałoby
  każdy wpływ. Pierwszeństwo (`findRule`): reguła „wszystkie” z co najmniej dwoma warunkami przed każdą regułą jednego
  dopasowania (jest węższa – jak marka do kwoty przed marką; więcej warunków – wcześniej, przy równej liczbie kolejność
  listy); reguła z jednym warunkiem albo „którykolwiek” po wszystkich dotychczasowych (marka, marka do kwoty, „zawiera”,
  słowa) – działa tylko tam, gdzie żadna z nich nie pasuje (jest tak szeroka jak jedno dopasowanie albo szersza), między
  sobą w kolejności listy. Dotychczasowe reguły (marka, „zawiera”, słowo, słowo z kontrahentem, marka do kwoty) czytane
  bez zmian – to reguły jednego warunku, z tym samym dopasowaniem i tą samą kolejnością (`findOneMatch` to kod sprzed
  1.16.0); test `rules-ap45-golden` porównuje cały import obu fixture'ów (decyzje wierszy, operacje, reguły po imporcie,
  audyt) z wynikiem zapisanym kodem 1.15.9. Format addytywny, bez `SCHEMA_VERSION`: pola `conditions`, `combine`, `manual`
  opcjonalne, dotychczasowa reguła ich nie dostaje. Zgodność ze starszą wersją: polem zgodności jest tryb – wersja przed
  1.16.0 nie zna trybu `conditions` i reguły nie stosuje (pomija nieznany tryb – ten sam `ruleIndexOf`), zamiast dopasować
  ją po samym `match` (dla reguły kilku warunków – za szeroko); pola zachowuje (`looseObject`), edycja decyzji reguły na
  starszej wersji zostawia warunki. Znane ograniczenie: na komputerze ze starszą wersją reguła z warunkami nie działa
  (wiersze czekają na decyzję albo bierze je reguła marki) i jej audyt pokazuje „bez trafień”; „zapamiętaj” na starszej
  wersji może dołożyć regułę marki, którą nowa wersja stawia za regułą „wszystkie” (dwa warunki i więcej). Warunek
  nieznany tej wersji (nowszej wersji, zepsuty) zostaje w pliku, a reguła nie działa wcale – nigdy „do połowy”
  (`compileRule` null, na liście „Warunek nowszej wersji aplikacji – ta wersja tej reguły nie stosuje”); zepsuta lista
  warunków – reguła bez warunków, nieaktywna, pozostałe reguły czytane. Kwoty warunku (`conditions.min`, `.max`) są
  kwotami historii i konfliktów (`AMOUNT_FIELDS`), pola mają polskie nazwy (`Warunki`, `Łączenie warunków`).
  Przegląd R1 (pkt 6, 9): warunki i sposób łączenia, których ta wersja nie umie przeczytać (więcej niż 10 warunków,
  wartość nowszej wersji, zepsute), zostają w `fi.json` bez zmian – proces główny parsuje plik przed każdym zapisem, więc
  `.catch(undefined)` je kasował. Pola `conditions` i `combine` mają typ `unknown` (unia schematu z dowolną wartością)
  i są czytane tylko przez `conditionsOf` / `combineOf` (null – „nieznane”: reguła nie działa); schemat warunku bez
  `.catch` – nieczytelna lista w całości zostaje surowa, nigdy „do połowy”. Reguły z nieczytelnymi warunkami nie da się
  zmienić w edytorze (zapisałby je od nowa) – lista mówi dlaczego, można ją usunąć. Tak samo mapowanie CSV konta
  (`accountSchema.csvMapping`, T460): nieczytelne zostaje w pliku surowe, czytane tylko przez `readCsvMapping` (null –
  import pyta o kolumny); typ pola bez zmian, więc kod importu CSV musi czytać przez `readCsvMapping` / `safeParse`.
  Każde szukanie reguły z operacji podaje jej kwotę i konto – także `ruleFor` („Zapamiętaj” w edytorze operacji) i oficer
  (`officerHint`; 0 zł – kwota niewpisana, warunek kwoty nie jest spełniony); pilnuje tego test w kodzie
  (`rules-r1-review`: każde wywołanie `findRule` ma pięć argumentów, poza `matchRule` – sam klucz).
- **T468** Edytor reguły z warunkami (1.16.0, R1 – AP-45): Ustawienia → Import z banku → „Reguły importu” → „+ Nowa
  reguła z warunkami” (nad listą) i „zmień” przy regule z warunkami (`ConditionsEditor`): nazwa (pusta – z pierwszego
  warunku z tekstem, inaczej „Reguła z warunkami”), „Dla” (wydatki / wpływy / oba kierunki), „gdy spełnione” – wszystkie
  warunki (I) / którykolwiek warunek (LUB), warunki dodawane z listy rodzajów („+ warunek”, najwyżej 10) i usuwane („×”),
  decyzja jak w edytorze reguły (bez rodzajów decydowanych operacja po operacji, bez „w tym za” i reszty wpłaty domownika),
  tagi, „także dla wpisów ręcznych”. Szkic w pamięci okna (`useDraft`, AP-8) do „Zapisz” albo „Anuluj”. Odmowy przy polu
  i przy „Zapisz” (AP-15): bez warunku, kontrahent bez liter i cyfr, tytuł bez słowa, kwota bez obu końców, konto spoza
  listy, warunek nowszej wersji, wydatek bez kategorii (i bez domownika / kilku osób); „od” po „do” – zamiana ze słowem
  (`orderRange`). Reguła z edytora jest Twoja (`learned` false), nowa na końcu listy; zapis z „Cofnij” – nowa usuwana,
  zmieniona wraca, tylko gdy od tego czasu się nie zmieniła (T418). Dotychczasowe reguły edytuje dotychczasowy edytor
  (dopasowanie się nie zmienia – zamiana reguły marki na regułę z warunkami zmieniłaby, co łapie); na liście reguła
  z warunkami ma je opisane słowami („kontrahent zawiera „bolt” i kwota do 10,00 zł”), wyszukiwanie obejmuje ten opis.
  Przegląd R1 (pkt 13, AP-15): w folderze tylko do odczytu (także gdy zniknie przy otwartym edytorze) wyłączone
  przyciski mówią obok dlaczego – raz na listę reguł („+ Nowa reguła z warunkami”, „zmień”, „usuń”), przy „Zapisz”
  edytora i raz na listę słów („też ręczne”); powód folderu (`status.readOnlyReason`) albo „trwa otwieranie innego
  folderu” (`useLockedReason`).
  Przegląd R1 2 (pkt 3): „tylko usunięcie” dotyczy reguły z warunkami z czymkolwiek nieczytelnym (`unreadableRule`:
  warunki, warunek nowszej wersji, `combine`, rodzaj, kierunek) – „zmień” wyłączony z powodem, a każdy zapis reguły odmawia
  ze słowem (`LOCKED_RULE_TEXT`): „Zapisz” edytora (dawniej `combine` nowszej wersji stawało się „all”), zmiana decyzji
  (`editRule`), „Zmień na spłatę” (takiej reguły przegląd już nie podsuwa) i „też ręczne”. Uczenie z importu zmienia tylko
  regułę, która zdecydowała grupę, a nieczytelnej import nie stosuje; „Zastosuj do historii” zapisuje operacje, nie regułę;
  „Cofnij” przywraca regułę w całości.
- **T469** Import, audyt i „Zastosuj do historii” z regułami z warunkami (1.16.0, R1 – AP-45; rozszerza T169, T325,
  T326, T418): import przekazuje regułom konto pliku i kwotę wiersza (także zwrot towaru szukający reguły zakupu); powód
  „Twoja reguła „…””. Reguła z warunkiem tytułu, który jest spełniony, decyduje „o tytule” (`decidedByTitle`, jak słowo
  z tytułu): nie ustępuje pożyczce, domownikowi ani XTB rozpoznanym po nazwie (T325) i nie uczy reguły kontrahenta;
  reguła bez niego ustępuje jak każda inna. Decyzja grupy wierszy jednej reguły z warunkami z „zapamiętaj” zmienia tę
  regułę (decyzja, liczba użyć – warunki zostają), nie dokłada reguły marki, która stałaby za nią (jak reguła marki do
  kwoty, F22). Propozycje słów (uczenie, D78) liczą wiersz reguły jednego warunku albo „którykolwiek” jako taki, który
  słowo by przejęło (stoi po słowach), i czytają konto pliku. Audyt reguł (`feedAudit`) szuka reguły z kontem i kwotą
  operacji: trafienia, „inaczej” z „Zastosuj do historii” i „Cofnij” (T418), „do poprawy” przy wpływie od osoby
  z pożyczką (słowo z tytułu – nie, T326) i „bez trafień” działają dla reguł z warunkami bez zmian w ich kodzie.
- **T470** Reguły dla wpisów ręcznych (1.16.0, R1 – AP-45): reguła z polem `manual` („także dla wpisów ręcznych” –
  w edytorze reguły z warunkami, w edytorze reguły marki i przełącznik „też ręczne” na liście słów kluczowych; na liście
  reguł znak „· też ręczne”) podpowiada w szybkim wpisie i w edytorze operacji wpisanej ręcznie (bez danych z banku)
  decyzję wydatku po wpisaniu kontrahenta albo tytułu (w szybkim wpisie – notatki): kategorię i kto płaci (ja, domownik
  – z prezentem, kilka osób), przyciskiem „z reguły „…”: kategoria · finansuje: …” – dopiero kliknięcie ją przyjmuje,
  nic nie zapisuje się samo. Reguła szukana tak jak w imporcie (`findRule` na samych regułach `manual`, kwota i konto
  wpisu – warunek kwoty nie jest spełniony, dopóki kwoty nie ma), tylko reguła wydatku; kategoria zarchiwizowana –
  podpowiedź samego „kto płaci”, domownik usunięty – samej kategorii; nic do podpowiedzenia, albo wpis ma już tę
  decyzję – podpowiedzi nie ma (`hintChanges`). Gdy reguła podpowiada, oficer (F8) w szybkim wpisie nie wpisuje swojej
  kategorii sam, a jego przycisk znika – jedna podpowiedź naraz, ta z reguły użytkownika. Paragon podzielony ręcznie –
  bez podpowiedzi. Starsza wersja pole `manual` pomija (reguła działa tam w imporcie jak dotąd).
  Przegląd R1 (pkt 12): decyzja operacji porównywana z podpowiedzią przez `hintedOf` – zakup domownika zapisany
  z `memberId` null to zakup pierwszego domownika („Dom”), jak reguła z `memberId` null; ta sama decyzja nie jest zmianą
  (podpowiedź się nie pokazuje i nie zasłania oficera).
- **T471** Test „przed i po” dla dotychczasowych reguł (1.16.0, R1 – AP-45): `tests/fixtures/rules/ap45-before.json` –
  wynik importu obu fixture'ów mBanku z regułami każdego dotychczasowego rodzaju (marka, marka do kwoty, „zawiera”,
  słowo, słowo z kontrahentem, oba kierunki, zwrot towaru, domownik, pożyczka z Radaru, XTB, kategoria zarchiwizowana,
  wspólny zakup, część pożyczki, tagi) zapisany kodem 1.15.9 przed zmianą `findRule`; `rules-ap45-golden` porównuje
  z nim decyzje wierszy, operacje z importu, reguły po imporcie i audyt. Plik zapisuje się ponownie
  (`FI_GOLDEN_WRITE=1`) tylko kodem sprzed zmiany dopasowania reguł – nigdy po to, by test przeszedł.
- **T472** Energia dnia w kalendarzu Radaru (1.16.0, R1 – AP-42): dni minione bieżącego miesiąca z silnika
  (`DailyState.days`, wynik – nic nie jest zapisywane): przydział i wydane z puli dziennej tak, jak ocena dnia w grze liczy
  dzień na jego koniec (`rateDay`: pokrycia zrobione przed tym dniem – D73, łupy zatrzymane w kopertach od dnia decyzji,
  zwroty kategorii netto z jej zakupami dnia, nigdy poniżej zera – T370); dziś – liczby Mostku (`daily`: przydział,
  wydane dziś, energia dziś z ograniczeniem energii miesiąca – T371). Plan miesiąca zmieniony później liczy się w dniach
  minionych od 1. dnia (jak w ocenie dnia liczonej dziś); dzień zamrożony w Dowództwie przed taką zmianą może mieć inny
  przydział – jego ocena zostaje. Test: dzień po dniu równe silnikowi na koniec dnia z `coversBefore` (jak `rateDay`).
- **T473** Prognoza energii dni naprzód (1.16.0, R1 – AP-42): każdy dalszy dzień bieżącego miesiąca – przydział, jaki
  silnik policzy jutro, gdy dziś nic więcej nie wydasz (`dayAhead`: pula zostawiona ÷ dni od jutra; zwrot ponad
  dzisiejsze zakupy wchodzi od jutra), nie więcej niż energia miesiąca, która została; ta sama kwota w każdym dniu („≈”).
  Dni następnych miesięcy – bez energii („przydział tego miesiąca policzy jego plan po pensji 1. dnia”), bez nowego
  liczenia planu; ostatni dzień miesiąca – bez prognozy.
- **T474** Kalendarz-siatka na Radarze (1.16.0, R1 – AP-42): przełącznik „lista / kalendarz” w nagłówku panelu „Na
  radarze” (domyślnie lista; wybór i miesiąc w szkicu okna – zostają przy przejściu do innego ekranu, do zmiany folderu
  albo restartu). Siatka z jednej listy pozycji Radaru (`calendarMonth` z `useFuture().items` – te same obiekty, ten sam
  porządek), tydzień od poniedziałku; miesiące od bieżącego do miesiąca końca okna 90 dni (dalej / wcześniej – przycisk
  wyłączony, obok „Radar do dd.mm.rrrr” – AP-15), dni po oknie przygaszone. Pozycje dat sprzed miesiąca (niezapłacone terminy
  wcześniejszych miesięcy – D99 pkt 3) nad siatką bieżącego miesiąca. Komórka: dzień (dziś w akcencie z obwódką),
  przydział, wydane (ponad przydział – akcent, nie czerwień: to nie kwota na minus), suma płatności „−” i wpływów „+”
  (zieleń), „•” – terminy bez kwoty, „!” – po terminie; dymek z nazwami i kwotami. Klik dnia – pod siatką dzień tygodnia,
  data, energia słowami, pozycje dnia (rodzaj, nazwa, notatka, kwota) i „operacje tego dnia ›” – Operacje z okresem tego
  dnia jako widok (zapisany filtr zostaje – B88); bez klika – dziś. Ukryte kwoty (Ctrl+$) – maska w komórkach i w dniu
  (`plnText`). Telefon: ta sama siatka (7 kolumn mieści się w szerokości iPhone'a), w komórce dzień, przydział i znaczniki
  płatności / wpływów, reszta pod siatką.
- **T475** Opis formatu folderu (1.16.0, R1 – AP-47, bez AI – D74): `docs/format-folderu.md` generowany ze schematów
  (`scripts/format-folderu.ts` – `SCHEMAS`, typy po kontrolach wspólnych typów z `schema/common.ts`: ULID, data, miesiąc,
  godzina, grosze; obecność – wymagane / opcjonalne / domyślnie …) i polskich słów pól (`scripts/format-folderu-pola.ts`,
  klucz `rodzaj:ścieżka`); plik to migawka Vitest (`toMatchFileSnapshot`), `npm run docs:format` zapisuje go od nowa.
  `tests/unit/format-folderu.test.ts` pada na pole schematu bez słów, na słowa pola, którego nie ma, i na plik
  nieaktualny. Części wspólne (wiersz z banku, wspólny zakup, ustawienia importu przed / po) opisane raz, operacja
  w paczce importu – odsyłacz do `transactions/`; mapy z `lenientRecord` mają typ „dowolna wartość” (wartość sprawdza
  transformacja) – jej postać w słowach. Przykładowy skrypt `docs/przyklady/odczyt.mjs` (Node 18+, bez zależności, tylko
  odczyt): wydatki (`kind` = `expense`) miesiąca po kategoriach głównych, linie paragonu osobno, bez linii finansowanych
  przez domowników, tylko pliki o kanonicznej nazwie (kopie konfliktów i pliki tymczasowe pominięte); test na folderze
  zapisanym schematami aplikacji (`seedFolder`) z kopią konfliktu, plikiem tymczasowym i historią – sumy, wiersz
  poleceń i folder bez zmian po odczycie.
  Przegląd R1 (pkt 8): skrypt liczy części jak silnik (`partsOf`) – część kwoty, której linie paragonu nie pokrywają
  (`amount` minus suma linii), idzie pod `categoryId` operacji z jej finansowaniem; opis pola mówi to samo zamiast
  „linie sumują się do `amount`”. Test porównuje sumy skryptu z częściami silnika na tych samych rekordach.
- **T476** Link do opisu formatu (1.16.0, R1 – AP-47): Ustawienia → Folder i kopie, panel „Bieżący folder danych” –
  zdanie o zasadzie „tylko do odczytu, nie zapisuj, gdy aplikacja działa” i „Opis formatu folderu i przykładowy skrypt ›”,
  otwiera w przeglądarce `FOLDER_FORMAT_PAGE` (plik w publicznym repozytorium – D61; `shared/update.ts`). Opisu nie ma
  w aplikacji (bez sieci link się nie otworzy) – w Ustawieniach, nie w F1, bo dotyczy folderu.
- **T480** Plan spłaty pożyczek (1.17.0, R2 – AP-41, D101 (2) – bez kart kredytowych i rat 0 %): tylko pożyczki wzięte,
  otwarte (bez `closedAt`, do spłaty > 0), najstarsza pierwsza; udzielone to należności – poza planem. Panel „Plan spłaty
  pożyczek” na Radarze pod „Pożyczki”, gdy jest choć jedna taka pożyczka. Propozycja: liczy czysta funkcja
  `calc/payoff.ts` z `LoanState` silnika (do spłaty, raty niepokryte – to samo pokrycie rat spłatami co wiersz Radaru), nic
  nie jest zapisywane, silnik, warstwy, dług w zasięgu i kontenery rat w Ładowni bez zmian. Bez „Zastosuj”: boja nadpłaty
  po „Wykonaj teraz” byłaby wydatkiem z energii, nie spłatą pożyczki – nadpłatę zapisuje się jak dotąd w wierszu pożyczki
  („zapłać ratę”, przy racie w Ładowni „z osłon (nadpłata)”). Wejście: „Nadpłata co miesiąc” i „jednorazowo teraz” (szkic
  okna – zostaje przy przejściu do innego ekranu, do zmiany folderu albo restartu), przy „wolnym do decyzji” > 0 – „Osłony ·
  wolne do decyzji … – wstaw jako jednorazową” (tylko propozycja). Wynik: przy pożyczce do spłaty, następna rata i
  oprocentowanie; porównanie „bez nadpłat / lawina / kula śnieżna” – spłata wszystkich (mm.rrrr, „nigdy”), odsetki, mniej
  odsetek, krócej o, nadpłata najpierw, spłata każdej pożyczki; miesiąc po miesiącu wybranego wariantu (wpłata, w tym
  nadpłata, zostaje, „spłacona”; po 100). Bez kwoty nadpłat – tylko harmonogram i zdanie, co wpisać. Ukryte kwoty – maska.
  Telefon: ten sam panel (Radar to ekran komputera – mieści się w szerokości iPhone'a, oprocentowanie idzie na OneDrive).
- **T481** Odsetki i zaokrąglenia planu spłaty (1.17.0, R2 – AP-41): oprocentowanie nominalne roczne w procentach – pole
  `rate` pożyczki (T484), brak = nieznane. Raty harmonogramu zawierają odsetki, więc kapitał na start planu (bieżący miesiąc)
  to wartość obecna rat niepokrytych przy tym oprocentowaniu – wstecz od ostatniego miesiąca, do grosza w każdym:
  (zostaje po miesiącu + raty miesiąca) × 120 000 ÷ (120 000 + punkty bazowe, 1 % = 100); bez oprocentowania (albo 0 %)
  i bez harmonogramu – do spłaty. Co miesiąc najpierw odsetki od tego, co zostało: saldo × punkty bazowe ÷ 120 000
  (oprocentowanie ÷ 12), do grosza, połówki w górę – także pełny pierwszy miesiąc; potem raty miesiąca (rata z miesiąca
  przed planem – zaległa – w pierwszym); ostatnia rata harmonogramu płaci całą resztę (różnica zaokrągleń – reszta w
  ostatniej części: 2 × 100,23 zł przy 12 % to 100,23 + 100,24 zł), potem nadpłata (T482). Wariant bez nadpłat to więc
  harmonogram; odsetki tylko z pożyczek z oprocentowaniem („—”, gdy żadna go nie ma). Uproszczenie: miesiąc = 1/12 roku,
  nie dni jak w banku – liczby banku mogą różnić się o grosze. Przegląd R2: oprocentowanie wpisane dokładniej niż 0,01 %
  zaokrągla się połówką w górę od wpisanej liczby dziesiętnej (7,255 → 7,26 %, `loanRateOf`) i nigdy po cichu – przy polu
  komunikat „Oprocentowanie liczy się z dokładnością do 0,01 % – przyjęte 7,26%.” (plan i „Nowa pożyczka”, zapis po
  wyjściu z pola – AP-15).
- **T482** Strategie planu spłaty (1.17.0, R2 – AP-41): lawina – najpierw najwyższe oprocentowanie (nieznane = 0 %), przy
  równym mniejsze do spłaty; kula śnieżna – najpierw najmniejsze do spłaty (kwota z Radaru, z odsetkami harmonogramu), przy
  równym wyższe oprocentowanie; dalej starsza pożyczka, id; kolejność stała przez cały plan. Ponad raty każdego miesiąca
  idzie nadpłata co miesiąc, w pierwszym także jednorazowa, i raty, które harmonogram ma jeszcze dla pożyczek spłaconych
  wcześniej (oraz część raty niepotrzebna pożyczce, którą miesiąc kończy) – kula się toczy; po kolei, każdej najwyżej to,
  co zostało. Plan nigdy nie chce w miesiącu więcej niż harmonogram + nadpłata (+ jednorazowa w pierwszym): pożyczka
  spłacona zgodnie z harmonogramem nie zostawia raty na następne (jej kontener wychodzi z Ładowni, pieniądze wracają do
  budżetu) – do potwierdzenia (klasyczna kula trzyma całą miesięczną sumę rat do spłaty wszystkich). Bez nadpłaty i
  jednorazowej strategie to harmonogram (nic, także grosz reszty, nie przechodzi na inną pożyczkę). „Nigdy”: pożyczka bez
  harmonogramu bez nadpłat albo odsetki nie mniejsze niż pieniądze ponad raty – plan kończy się na tym miesiącu (najwyżej
  600 miesięcy). Przegląd R2: koniec planu pożyczka po pożyczce, nigdy po sumie sald – po ostatniej racie harmonogramów
  płaci już tylko nadpłata co miesiąc, cała pierwszej otwartej pożyczce w kolejności (dalszym dopiero po jej spłacie);
  plan kończy się, gdy nadpłaty nie ma albo odsetki tej pożyczki nie są mniejsze od niej (ona i dalsze – „nigdy”). Mała
  pożyczka spłacana nadpłatą ma więc datę, choć duża obok rośnie (100 000 zł przy 24 % i 3 000 zł, 1 500 zł miesięcznie:
  kula – 3 000 zł w drugim miesiącu, 100 000 zł „nigdy”; lawina – obie „nigdy”), a każda pożyczka, którą pula zmniejsza,
  ma tę samą datę co liczenie przez cały horyzont (test własności na losowych zestawach). Plan bez końca nie ma sumy
  odsetek – „Odsetki” i „Mniej odsetek” to „—”.
- **T483** Oprocentowanie w oknie (1.17.0, R2 – AP-41): pole „% rocznie” przy pożyczce w planie (zapis po wyjściu z pola
  albo Enter, Esc cofa; folder tylko do odczytu albo wpis nowszej wersji – sam tekst) i „Oprocentowanie” w „Nowa pożyczka”
  przy „Biorę pożyczkę” (puste = nieznane, przy udzielonej nie ma pola). Zapis w rekordzie pożyczki (`setLoanRate`) do
  0,01 %, poza 0–100 – odmowa z komunikatem przy polu; poprzednia wartość w historii wpisu (zwykła zmiana pola, bez toastu
  „Cofnij”). Plan liczy się z `useFleet` (`fleet.loans`, `fleet.month`) – razem z silnikiem, bez osobnego klucza.
- **T484** Pole `rate` pożyczki (1.17.0, R2 – AP-41): `loans/ULID.json` – opcjonalna liczba 0–100 albo `null`, addytywnie,
  bez podbijania `SCHEMA_VERSION`; plik bez niego zostaje bez zmian, starsza wersja go zachowuje (`z.looseObject`) i nie
  czyta; wartość błędna – nieznane (`catch`). Nie jest kwotą (poza `AMOUNT_FIELDS`); w historii i konfliktach
  „Oprocentowanie (% rocznie)”; w `docs/format-folderu.md`. Silnik (`computeFleet`) i wyrocznia go nie czytają – test:
  ten sam stan silnika z polem i bez niego.
- **T485** Prognoza wieloletnia (1.17.0, R2 – AP-44, D99: bez IKE / IKZE / PPK – F32 odrzucone, D88): `calc/forecast.ts`
  `forecast` – czysta, deterministyczna, 1–10 lat (`FORECAST_YEARS`), trzy scenariusze (ostrożny, bazowy, optymistyczny).
  **Rok 1 to kurs na 12 miesięcy** (`course` z tym samym wejściem `courseInputOf` – stan silnika teraz, resztka miesiąca
  z energii, boje, spłaty pożyczek udzielonych; wpływy z pracy – mediana 12 miesięcy jak kurs „bez wypłat z XTB”, dostawy
  scenariusza); test: 12 pierwszych miesięcy = miesiące kursu. Każdy następny rok – te same reguły miesięcy kursu (pensja
  z osłon 1. dnia, raty celów, koszty po średniej, dokowanie D13) od końca roku poprzedniego, z założeniami roku: wpływy
  z pracy × (1 + wzrost)^(rok − 1), koszty i pensja planu × (1 + inflacja)^(rok − 1) (pensja płaci koszty – jak propozycja
  pensji ze średnich kosztów; cele warstw rosną z nią), dostawy z ICTTJ rocznie ÷ 12 co miesiąc – **tylko założenie
  kapitana** (domyślnie „bez dostaw”; prognoza nie czyta ICTTJ ani wyników tradingu), wydatki jednorazowe rocznie
  w ostatnim miesiącu roku z osłon (kadłub, gdy brakuje – jak zakup manewru), w cenach dziś (× inflacja). Boje w swoich
  miesiącach na cały horyzont (roczna co roku, kwoty bez inflacji – wpisane przez kapitana), jak w kursie.
- **T486** Prognoza – pieniądze poza warstwami kursu, ładownia i pożyczki (1.17.0, R2 – AP-44): reszta warstw (energia,
  zbiorniki, depozyt domowników, łupy, cele bez pobierania) zostaje na stanie dziś – zbiorniki na koniec roku w tym samym
  punkcie cyklu, płatności opłat są w średnich kosztach; minus to, co resztka miesiąca jeszcze wyda z energii
  (`min(needs, left)` – T390) i ze zbiorników (opłaty tego miesiąca – `feesDue`, wydzielone z `restNeeds` bez zmiany jego
  wyniku). Pożyczka udzielona: raty harmonogramu nieopłacone wracają w swoich miesiącach (zaległa – w tym, jak kurs),
  należność maleje o nie. Pożyczka wzięta: rata to opłata ładowni – w roku 1 w średnich kosztach (reguła kursu), od roku 2
  w miesiącach harmonogramu, a koszty bez części, którą średnia ma z rat (`loanCosts`: płatności kontenerów pożyczek
  wziętych w miesiącach średniej ÷ ich liczba, także spłaconej już pożyczki; przyjęte koszty – 0) – inaczej po ostatniej
  racie prognoza płaciłaby ją dalej. Dług na koniec roku – jak zasięg kursu (dług minus raty do miesiąca).
  **Przegląd R2 (zmienia zdanie o racie w roku 1; także kurs):** pożyczka wzięta bez kontenera (spłata z osłon) w roku 1
  nie wychodziła z pieniędzy, a dług malał – siła floty rosła o raty. Teraz rata każdej pożyczki wziętej wychodzi w swoim
  miesiącu w każdym roku, w kursie też (`courseInputOf` → `extras`; zaległa – w tym miesiącu; rata tego miesiąca pożyczki
  z kontenerem w ładowni to jego termin w `restNeeds`, nie drugi raz), a miesiące kursu i prognozy wydają średnie koszty
  bez części, którą są płatności kontenerów pożyczek wziętych (`CourseInput.loanCosts`; kontenery z `courseInputOf`,
  indeks płatności kontenerów po miesiącu raz na listę operacji – `containerCostsByMonth`, jak `costsByMonth`). Zasięg
  i cel kadłuba w kursie czytają średnią całą (Mostek), od roku 2 prognozy – koszty roku bez rat. Testy: kurs = silnik
  w miesiącu z ratą (spłata z osłon i rata z kontenera), scenariusz recenzji (12 000 zł, 12 rat: siła floty 8 000 zł po
  roku, nie 20 000).
  **Przegląd R2, runda 2 (zmienia „rata tego miesiąca … w `restNeeds`” i „od roku 2 – koszty roku bez rat”):**
  (1) stan opłat (`cargoStatuses`) pomija kontenery pożyczek, więc `restNeeds` raty tego miesiąca nie miał – rata
  z kontenera znikała z kursu (a dług malał). Pieniądze pożyczek idą teraz osobno od boi: `CourseInput.loanFlows`
  (`loanFlowsOf` – na miesiąc `out` – rata operacją pożyczki, z osłon; `cargo` – rata kontenera w ładowni, z energii
  miesiąca ponad nią z osłon, jak `spendEnergy` silnika; `back` – rata pożyczki udzielonej wraca do osłon, bez dokowania
  – T70); rata kontenera tego miesiąca (także zaległa) – w resztce miesiąca razem z `energy.needs` (`restEnergy`, ta sama
  liczba w prognozie: „wyda z energii”). (2) Przyjęte koszty (`costs.source` 'assumed') zastępują średnią – mają w sobie
  ratę: `loanCosts` = rata każdego kontenera pożyczki wziętej w ładowni (niezarchiwizowanego, przed końcem) w tym
  miesiącu (albo w pierwszym, gdy zaczyna się później) – inaczej miesiąc wydawał przyjęte koszty całe i ratę. (3) Od
  roku 2 prognoza podaje kursowi całą średnią × inflacja i `loanCosts` = cała − wydatki bez rat: cel kadłuba i zasięg jak
  w roku 1 (Mostek), bez skoku na granicy roku. (4) Rata wzięta i spłata udzielona w jednym miesiącu nie znoszą się
  (dawniej jedna suma `extras` – kurs nie widział ani raty, ani spłaty, a silnik płaci z osłon/kadłuba i oddaje do osłon):
  najpierw płatności (najniższy punkt po nich), potem to, co wraca. Testy: `forecast-r2-review2.test.ts` (kurs = silnik
  w listopadzie z ratą kontenera i w grudniu z ratą i spłatą, przyjęte koszty, cel kadłuba roku 2).
- **T487** Siła floty netto na koniec roku (1.17.0, R2 – AP-44): jak przegląd roczny (F24, T449) – pieniądze na kontach
  (osłony, kadłub i cele z kursu + reszta warstw – T486 – minus rezerwa podatkowa: PIT-38 płatny w ciągu roku) + należności
  (saldo domowników jak dziś, pożyczki udzielone jeszcze otwarte) − dług − **wszystkie braki dotąd** (`short` kursu:
  miesiąc kończy osłony na zerze, a tego, czego zabrakło, kapitan i tak nie ma – siła floty może spaść pod zero). „Teraz”
  = konta + należności − dług (test: = przegląd roczny przez `netAdjustments`). Wynik też: miesiąc osiągnięcia każdego celu
  (pierwszy w całej prognozie; pełny teraz – „teraz”), „Osłony do zera” – pierwszy miesiąc z najniższym punktem osłon 0
  (resztę płaci kadłub albo brakuje), „Brakuje na koszty od” – pierwszy miesiąc z brakiem (resztka tego miesiąca – „teraz”),
  zasięg na koniec roku. **Przegląd R2:** „Osłony do zera” – „teraz”, gdy resztka tego miesiąca je opróżnia (najniższy
  punkt osłon w resztce – `Course.restLow`: po tym, co płaci z nich, przed tym, co wpływa), spójnie z „Brakuje na koszty od”.
- **T488** Założenia scenariuszy w `fi.json` (1.17.0, R2 – AP-44; addytywnie, bez podbijania `SCHEMA_VERSION`):
  `settings.intel.forecast.{cautious|base|optimistic}` = `{ wages, inflation, deliveries, oneOff }` (procenty rocznie
  od −50 do 100; grosze ≥ 0), brak scenariusza – jego założenia domyślne (`FORECAST_DEFAULTS`: ostrożny 0 % / 5 %, bazowy
  4 % / 3 %, optymistyczny 7 % / 2,5 %, bez dostaw i wydatków jednorazowych); pole spoza zakresu – cały scenariusz
  domyślnie (`.catch(undefined)`), nieznane pola zachowane (`z.looseObject`). W `fi.json`, nie na komputerze: założenia to
  plan kapitana jak plan miesiąca i CPI wpisane ręcznie (`settings.intel.cpi`) – mają być te same na każdym komputerze
  i w folderze na OneDrive; zmiana przez scalanie trójstronne jak inne ustawienia (nazwy pól w `merge.ts`, kwoty
  w `AMOUNT_FIELDS`, opis w `docs/format-folderu.md`). Liczba lat na ekranie (3 / 5 / 10, domyślnie 5) to wybór widoku –
  na tym komputerze (`localStorage`, jak linia majątku). Pole zapisuje po wyjściu z pola; „domyślne” pod zmienionym
  scenariuszem z „Cofnij” (cofa tylko, gdy scenariusz nadal jest domyślny – AP-22). **Przegląd R2 (zmienia „pole spoza
  zakresu – cały scenariusz domyślnie”):** scenariusz nieczytelny zostaje w pliku w swojej postaci (schemat
  `z.union([założenia, z.unknown()])` – następny zapis `fi.json` go nie gubi), prognoza liczy go z założeniami domyślnymi
  i mówi to pod tabelą założeń (`unreadableScenarios`), „domyślne” jest i pod nim. Pola kwot odmawiają ponad granicę
  schematu (`FORECAST_MAX_AMOUNT` – 100 000 000 zł) z komunikatem, procenty – zakres schematu (`FORECAST_PCT_RANGE`), nic
  nie zapisuje się po to, by przy odczycie wrócić do domyślnych. Pola nowszej wersji w scenariuszu (obok czterech) zostają:
  zapis pola zmienia tylko cztery, „domyślne” zapisuje założenia domyślne obok nich (bez nich – scenariusz znika), „Cofnij”
  przywraca scenariusz w całości (gdy nadal jest taki, jak „domyślne” go zostawiło).
- **T489** Zaokrąglenia i ekran prognozy (1.17.0, R2 – AP-44): każda kwota roku zaokrąglana raz do grosza (`Math.round`)
  od dzisiejszej – czynnik roku jako liczba zmiennoprzecinkowa, nigdy zaokrąglona kwota roku poprzedniego × wzrost (test:
  rok 4); dostawy rocznie ÷ 12 do grosza (rok może różnić się od wpisanej kwoty o kilka groszy); pensja, koszty, wpływy
  i wydatek jednorazowy roku – tak samo; dalej grosze jak w kursie. Wywiad – panel „Prognoza wieloletnia” pod kursem na
  12 miesięcy: siła floty netto teraz i na końcu horyzontu w każdym scenariuszu, wykres SVG (bazowy – ciągła jasna linia,
  ostrożny i optymistyczny – przerywana i kropkowana, pasmo między najniższym a najwyższym, legenda, dymki punktów), tabela
  lat (dymek: konta, warstwy, należności, dług, braki, wpływy, koszty, zasięg), wiersze celów, „Osłony do zera”, „Brakuje
  na koszty od”, zasięg na koniec, tabela założeń do edycji i podpis „Prognoza – nie gwarancja. Założenia: …” z założeniami
  każdego scenariusza, zasadą roku 1 i granicą ICTTJ. Ukryte kwoty (Ctrl+$) – maska w tabeli, polach, dymkach i na osi.
- **T490** Sankey miesiąca – liczby (1.17.0, R2 – AP-46; zmienia „Sankey – nie” z T294): wykres tylko układa liczby,
  które już są (`calc/sankey.ts`), nic nie liczy od nowa. Dwa widoki: „Przychód i koszty” – przychody z pracy i dostawy
  z ICTTJ (praca i trading netto z Bilansu paliwa), zwroty ponad zakupy kategorii (część kosztów poniżej zera – źródło,
  nigdy wstęga ujemna) i – gdy koszty były wyższe od przychodu – „Z osłon i kadłuba” (na czerwono) → „Miesiąc” → kategorie
  główne pod nagłówkami „Koperty codzienne” (z „Bez kategorii” – pula codzienna), „Koperty planowe”, „Bez koperty”
  (wiersze debriefingu), „Ładownia” i „Dołożone do okrętu” (na zielono); bilans = przychód − koszty netto debriefingu
  (= Bilans paliwa, te same operacje do dnia budżetu – AP-36). Pod nagłówkiem „Poza przychodem i kosztami” – od źródła
  prosto do celu, obok miesiąca: zakupy ze środków celów, zakupy domowników (`financed` debriefingu), wpłaty domowników
  (to, czego `incomeParts` nie liczy jako przychód, bez pożyczek i puli „Podatek”: zaliczki z księgi domowników do
  depozytu, reszta do osłon i kadłuba), pożyczki (wypływy; wpływy do długu – `loanBacks`, odsetki są przychodem – T70),
  przelewy własne poza budżet i spoza niego (dwustronny – nic; para jednostronnych w budżecie – netto) i dopłaty do XTB
  ponad wypłaty miesiąca (trading netto poniżej zera – N4). „Pensja i energia” – energia debriefingu: pensja od siebie
  i łupy poprzedniego miesiąca → energia → odkładki do zbiorników, raty celów, wydane (z energii i ponad nią), zostało;
  wynik energii poniżej zera – źródło „Ponad energię – z osłon”. Poza wykresem: pula „Podatek” i PIT-38 (poza budżetem),
  korekty sald, wpływ ujemny. Miesiąc w toku – do dziś, nazwy „(do dziś)”, „Ponad koszty (do dziś)” zamiast „Dołożone”.
  Kategorie poniżej 1% wszystkich pieniędzy wykresu – „Pozostałe” swojej grupy (z nazwami w dymku), gdy są co najmniej
  dwie. Test: każdy węzeł zbilansowany, koszty, przychód, bilans paliwa i energia co do grosza
  (`tests/unit/sankey-ap46.test.ts`). Przegląd R2: czerwony „Z osłon i kadłuba” przy miesiącu to tylko jego deficyt (= Bilans
  paliwa na minus) – pożyczki, przelewy i dopłaty do XTB z osłon mają własne źródło „Z osłon i kadłuba” pod nagłówkiem
  „Poza przychodem i kosztami”; w kolumnie najpierw przepływy miesiąca (kategorie, Ładownia, okręt), potem ten nagłówek,
  jego źródła w kolejności swoich celów – wstęgi się nie krzyżują; „Dostawy z ICTTJ (netto)”, gdy miesiąc miał dopłaty
  do XTB; „Pensja i energia” – część ujemna (zwroty ponad wydatki, zwrot odkładek albo rat, pensja lub łupy poniżej zera)
  po drugiej stronie pod własną nazwą, więc węzeł energii zawsze zbilansowany. Własność „każdy węzeł zbilansowany, sumy
  = debriefing i Bilans paliwa, wstęgi bez krzyżowania” – na losowych miesiącach (`tests/unit/sankey-r2-review.test.ts`).
- **T491** Sankey miesiąca – wygląd (1.17.0, R2 – AP-46): własne SVG bez biblioteki (`shared/sankeyLayout.ts` – ta sama
  geometria na ekranie i w PDF): trzy kolumny (skąd, miesiąc / energia, dokąd), słupek i wstęga proporcjonalne do kwoty,
  wstęga „poza przychodem i kosztami” przechodzi pod węzłem miesiąca (niewidoczny węzeł kolumny), etykiety z kwotą
  (źródła po lewej, reszta po prawej, za długa – ucięta „…”), nagłówki grup z sumą. Wstęgi i słupki szare, akcent tylko
  pod wskaźnikiem, zieleń / czerwień tylko dla kwot na plus / minus, kwoty `.num`, bez gradientów i cieni; dymek – nazwa,
  kwota i procent wszystkich pieniędzy wykresu. Ukryte kwoty (Ctrl+$) – kwoty `•••`, miejsca na etykiety liczone z
  prawdziwych kwot, więc słupki się nie ruszają. Miejsce: Raporty → Debriefing, pod „Wynik wobec planu”, miesiąc z
  wyboru debriefingu, widok przełącznikiem (domyślnie „Przychód i koszty”, wybór do zmiany ekranu). PDF debriefingu –
  oba widoki po „Wyniku wobec planu”, jasne barwy druku, prawdziwe kwoty (D73; `ReportSection.svg`). Okno węższe niż
  640 px przewija wykres w bok; Raporty nie są na telefonie (D92). Przegląd R2: za długa etykieta (ekran i PDF) traci
  koniec nazwy, nigdy kwotę (`labelText`); układ liczony raz na przepływy i szerokość (`layoutOf`) – ruch wskaźnika tylko
  rysuje.
- **T492** Kwota w walucie – dane (1.17.0, R2 – AP-48; „kwoty tylko w PLN” bez zmian): pole operacji `foreign`
  (`{ amount, currency }`, addytywnie, bez podbijania `SCHEMA_VERSION`; starsza wersja je zachowuje – `looseObject`) –
  tylko informacja dla użytkownika (wyjazd). `amount` – setne części jednostki waluty dla każdej waluty (jak grosze:
  45,00 EUR = 4500, także waluty bez groszy – 1 500 JPY = 150000; waluty z trzema miejscami zaokrąglane do setnych),
  zawsze powyżej zera – kierunek daje kwota operacji; `currency` – kod ISO 4217 (trzy wielkie litery); wartość, która
  nimi nie jest, jest pomijana (`catch`), operacja zostaje. Silnik, warstwy, sumy, raporty i kwoty w złotych eksportów
  go nie czytają (test: ten sam stan silnika z polem i bez). Kurs = złote ÷ kwota w walucie, tylko pokazywany (cztery
  miejsca, „kurs 4,3000 zł za 1 EUR”), nigdzie nie zapisywany. Historia i konflikty: polskie nazwy pól, kwota jak pole
  ją pisze („45,00”, ukryta z kwotami – `ValueText.foreign`), nigdy setne ani złote. Duplikat usunięty przy imporcie oddaje
  ją zostającej operacji (`takeUserData`), jak notatkę. Przegląd R2: ścieżka kwoty w walucie – ta sama reguła co kwot
  w groszach (`FOREIGN_AMOUNT_FIELDS` obok `AMOUNT_FIELDS`, jedno dopasowanie ścieżek).
- **T493** Kwota w walucie – okno (1.17.0, R2 – AP-48): edytor operacji (każdy rodzaj) i szybki wpis (także na
  telefonie) – przy kwocie zwinięte „+ kwota w walucie” (klik; poza kolejnością Tab – od kwoty do kontrahenta dalej
  jeden Tab, AP-20, AP-34); rozwinięte: kwota (wpisywana jak złote), kod waluty (lista częstych, dowolne trzy litery;
  małe litery – wielkimi; PLN albo nie-kod – odmowa jak przy kwocie, zostaje poprzedni – AP-15), kurs i „×” (bez kwoty
  w walucie). Nowa kwota zaczyna od waluty ostatniej operacji z kwotą w walucie (wyjazd trwa), bez
  niej – EUR; rozwinięte bez kwoty – szkic okna (AP-8), w szybkim wpisie „Zapisz i następny” zostawia walutę rozwiniętą.
  Lista Operacji – plakietka „45,00 EUR” w oznaczeniach (dymek z kursem), na telefonie dopisek w drugiej linii karty.
  Wyszukiwanie – po kodzie waluty i po kwocie w walucie („45,00”). Eksport CSV i Excel „Operacje” – kolumny „Kwota
  w walucie” (ze znakiem kwoty w złotych) i „Waluta” na końcu (wcześniejsze kolumny na swoich miejscach); „Części” bez
  zmian. Ukryte kwoty (Ctrl+$) maskują też kwotę w walucie.
- **T494** Import z mBanku a kwota w walucie (1.17.0, R2 – AP-48): znane formaty (`tests/fixtures/mbank`, `parseMbank`)
  nie mają kwoty w walucie oryginalnej przy płatności kartą za granicą z rachunku w złotych – kolumna kwoty jest w walucie
  rachunku; wiersz w innej walucie (rachunek walutowy) jest pomijany jak dotąd („kwota w EUR – FI prowadzi tylko PLN”).
  Import nic nie zapisuje w `foreign` i nie zgaduje kwoty z opisu – do zrobienia, gdy pojawi się zanonimizowany plik
  z taką płatnością, w którym bank ją podaje.
- **T495–T518** Ciąg GA–GC (1.17.1–1.18.1): GA (1.17.1, T495–T503) – terminy naprzód po końcu miesiąca, filtr daty przy
  zmianie ceny w Ładowni, boja roczna i zrealizowane cele w prognozie, ukryty `containerId` tylko dla kosztów, wykrywanie
  i odblokowywanie plików tylko do odczytu, bezpieczne „Cofnij” odmawiające nadpisania zmienionego wpisu, duplikaty między
  kontami różnych formatów, zachowanie `shares` przy zbiorczej decyzji domownika; GB (1.18.0, T504–T511) – zachowanie
  nieznanych pól reguł (`keptField`), audyt reguł dla zamkniętych/usuniętych pożyczek, `impliedLoanRate` z harmonogramu,
  rozpoznawanie PIT-38, wzorce regex z wiersza z `\d+`, ręczna kolejność reguł warunkowych; GC (1.18.1, T512–T518) –
  wykres Sankey w Planie miesiąca (`planSankey`), nazwa pożyczki na Radarze telefonu i własna godzina odprawy, części
  spłat pożyczek w eksporcie CSV/Excel, uporządkowanie edytora operacji, tagów i kontrastu skrótu „Ctrl K”.
- **T519** Nadwyżka przelewu domowników w silniku (`calc/household.ts`, 1.19.0, D102): czyste funkcje `surplusView`,
  `sharesOf`, `evenShares`, `debtShares`, `shareMax`, `fitShares`, `writeSurplus`, `loanPart`, `memberPartLines`.
  Zapis bez migracji schematu: część innego domownika to linia spłaty jego długu (`advance: false`, bez `inflowKind`)
  oraz – gdy ma nadwyżkę z wybranym celem – druga linia z `inflowKind: 'income' | 'advance'` (`advance: as === 'advance'`);
  dla osoby z ustawieniem „pytaj” przed wyborem celu nadwyżka zostaje na linii spłaty (w silniku liczona jako przychód do
  chwili wyboru). Domownik bez długu (`owed === 0`) zachowuje `id` i notatkę swojej linii na linii nadwyżki oraz z powrotem
  przy powrocie nadwyżki do 0 zł (historia i powiązania nie giną).
- **T520** Przekazanie nadwyżki osoby na spłatę pożyczki udzielonej (`loanPart` w `calc/household.ts`, 1.19.0, D100, D102):
  przepisuje wyłącznie linie tej osoby (lub zmniejsza resztę nadawcy), dopisując linię `loanId` do wysokości otwartego długu
  pożyczki; zaniżone poniżej długu części innych osób w tym samym przelewie pozostają nietknięte (nic nie jest po cichu
  zabierane z reszty nadawcy).
- **T521** Nadwyżka w szybkim wpisie (`calc/quick.ts`, `QuickApp.tsx`, `quickHost.ts`, 1.19.0, D102): `quickShareAs`,
  `quickSurplusInput`, `quickPartLines`. Podział „po równo” / „proporcjonalnie do długów” zachowuje domyślne ustawienie
  `zaliczka` domownika bez oznaczania go jako ręcznego wyboru `advanceChosen` (który nadpisuje `fi.json` przy osobie
  „pytaj”) i odejmuje wpisaną kwotę spłaty pożyczki od wolnej nadwyżki. Przy osobie „pytaj” z nadwyżką ponad dług zapis
  jest zablokowany czytelnym komunikatem do czasu wyboru `przychód` / `zaliczka`, a dokonany wybór aktualizuje `fi.json`
  (`rememberInflows`).
- **T522** Pytanie „przychód czy zaliczka?” dla części „w tym za” w imporcie (`state.ts`, `DecisionFields.tsx`, 1.19.0,
  D102): wiersz/grupa/temat z nadwyżką dla domownika o ustawieniu `inflow: 'ask'` (nierozstrzygnięta linia `surplus: true`
  albo linia spłaty przekraczająca `owedLeftOfRow` bez `advanceChosen`) zatrzymuje status tematu jako `'todo'`
  (`hasUnansweredAskSurplus`) i pokazuje przyciski `pytaj: [przychód] [zaliczka]`. Wybór zamyka pytanie tematu i przy
  `runImport()` dopisuje głos do `inflowVotes` → `rememberInflows`.
- **T523** Reguły importu z „w tym za” i podziałem nadwyżki (`schema/budget.ts`, `classify.ts`, `rules.ts`, 1.19.0, D102):
  pola addytywne `ImportRule.alsoFor` (`string[]`, unikalne ULID-y domowników poza nadawcą) i `ImportRule.surplusSplit`
  (`'even' | 'debts'`), zachowywane przez `keptField` i opisane w `docs/format-folderu.md`. Reguła nigdy nie zapisuje
  stałych kwot PLN dla domowników – `choiceOf` tworzy dla każdej osoby z `alsoFor` linię `{ memberId, amount: 0, each: true }`
  (z `ask: true` dla domownika `inflow: 'ask'`), która w każdym kolejnym imporcie najpierw spłaca aktualny dług osoby.
- **T524–T526** Rozkład nadwyżki reguły i odpowiedź „pytaj” na linii reguły (`reconcile.ts`, `DecisionFields.tsx`,
  `state.ts`, 1.19.0, D102): `rowShares` wylicza długi z uwzględnieniem zakupów tego samego pliku (`owedWithFile`), najpierw
  pokrywając długi osób z `alsoFor` oraz dług nadawcy, a wolną nadwyżkę dzieli przez `surplusView` + `evenShares` /
  `debtShares` z `calc/household.ts`. Gdy brak nadwyżki, domownik „pytaj” dostaje tylko spłatę długu i temat jest `'done'`;
  gdy nadwyżka > 0, `IncomeSharesEditor` pokazuje na linii reguły (`each: true`) przełącznik `pytaj: [przychód] [zaliczka]`,
  a odpowiedź użytkownika (`advanceChosen: true`, `ask: undefined`) zachowuje `each: true`, zmienia części nadwyżki w
  `rowShares` na `inflowKind: 'income' | 'advance'`, odblokowuje temat (`'done'`) i zapisuje wybór w `fi.json`.

### Oszczędzanie tokenów (D103, 08.11.2026)
- **T525** Rejestr decyzji w dwóch plikach (wzór RD, D308): D w `docs/decyzje.md`, T w `docs/decyzje-techniczne.md`;
  w starszych plikach i komentarzach „`docs/decyzje.md` T…” bez przepisywania – wskazówka w CLAUDE.md i nagłówku D.
- **T526** Limity `scripts/check-context.mjs`: CLAUDE.md ≤ 10 KB / 120 linii, `docs/postep.md` ≤ 20 KB / 250, D ≤ 200 KB,
  T ≤ 560 KB / 6000 linii (dziś ok. 450 KB). Nowe T zwięźle (do ok. 600 B, szczegóły w kodzie i regułach); gdy limit T
  się zbliży – zastąpione T i T zamkniętych grup przed 1.15.4 do `docs/archiwum/`.
- **T527** Wiedza modułów z CLAUDE.md do reguł ładowanych po ścieżkach: układ folderu i konwencje rekordów – nowy
  `.claude/rules/dane.md`; wygląd, nawigacja, metafora, szkice – `ui.md`; build, CI, aktualizacje, Node – `wydanie.md`.
  W CLAUDE.md zostają zasady współpracy, granica ICTTJ i żelazne zasady danych (grosze, addytywnie, bez danych użytkownika).
- **T528** Zamknięte przeglądy do archiwum: `docs/przeglad/` → `docs/archiwum/przeglad/`; z audytu 1.15.4 plan, raporty,
  wnioski, wykonanie i katalog → `docs/archiwum/audyt/`. Zostają w `docs/audyt/` pliki odbioru w toku (`maszyna.md`,
  `ty.md`, `punkty/`; wynik maszyny → `docs/audyt/raport/maszyna.md`) i wyrocznia (testy `tests/audyt/wyrocznia`).
  W przeniesionym przeglądzie linie > 500 znaków złamane na 120 (poza tabelami; narzędzie sprawdza tę samą kolejność słów)
  – jedno trafienie Grepa nie przynosi całego akapitu. `CHANGELOG.md` bez zmian (aplikacja parsuje go liniami).
- **T529** Reportery testów: lokalnie kropki (`dot` w Vitest i Playwright – komputer i telefon), w CI (`CI` ustawione)
  dotychczasowe `default` / `list`.
- **T530** `.claude/settings.json` blokuje czytanie wyników buildów i raportów (`out/`, `dist/`, `playwright-report/`,
  `coverage/`, buildy iOS) obok `package-lock.json` i `release*/`; `test-results/` zostaje dostępne (zrzuty i kontekst
  błędów E2E przy naprawach).
- **T531** `ci.yml`: `push` tylko na `main` (wydania), poza tym `pull_request` i ręcznie – kroki grupy na gałęzi
  roboczej nie uruchamiają CI, bez znacznika `[skip ci]` (D104; w ICTTJ `[skip ci]` – tu prościej, bez pułapki opisu
  commitu scalającego i bez podwójnej rundy Linux przy ostatnim pushu z otwartym PR). PR grupy otwierany na końcu.
- **T532** Zaznaczanie listy Operacji (D105): Ctrl+klik i Shift+klik nie przesuwają kursora (edytor bez zmian); kotwica
  = ostatni wiersz klikany (także zwykłym klikiem) albo zaznaczony polem; Shift+strzałki przesuwają kursor i dokładają jego
  wiersz (powrót nie zdejmuje); „wspólnie…” finansującego tylko w pasku; menu tylko na komputerze (`CompactContext`).
- **T533** Zmiany zbiorcze (`bulkModel.ts`): nowe najpierw sprawdzają, czy pasują, potem czy zmieniają (`bulkApplies` /
  `opState` liczą tylko pasujące); „bez ładowni” pomija zwrot towaru z kontenerem (edytor nie pokazuje tam ładowni);
  podgląd liczy też zbiorniki ładowni (`Effect.cargo`, zbiornik po jednej stronie = 0) i „zostało” pożyczek (`Effect.loans`).
- **T534** „Cofnij” zmiany tagu cofa tylko ten tag (`tagUndone`, po `tagKey`; zdjęty wraca na dawne miejsce), reszta
  zmian – zmienione pola (`setFields`); przełączniki menu zostawiają zaznaczenie (`applyBulk` `keepTicked`), ukryte przez
  zmianę filtrem odpadają; jeden podgląd skutku na ekranie dla paska i menu (`bulkPreview.ts`).
- **T535** (1.21.0 Z1, UX-1, 2, 24) Reguła dla tytułu zmienia operacje spoza zaznaczenia tym samym podglądem co zmiany
  zbiorcze (`bulkPlanOf`, `openBulkPreview(…, { apply })`, jeden `BulkPreviewHost` na ekranie); „Zapamiętaj” i „Dodaj”
  reguły mają toast „Cofnij” (`undoRules` – zmieniona od tego czasu zostaje ze słowem).
- **T536** (Z2, UX-6–9) „Cofnij” i podsumowania: koperty ze średnich, łupy, pominięcie wpisu ICTTJ (toast z „Cofnij”
  przez `undoKept`); kreator – wybory „albo – albo”.
- **T537** (Z3) Powłoka okna: `toastMs` (czas z długości tekstu, `ms` = minimum, pauza pod myszą), historia ekranów
  Alt+← / → (`history` / `forward` w `store/ui.ts`, 20 wstecz), skróty nad oknami, F1 i paleta z jednym formatem
  skrótów (`components/shortcuts.ts`), menu boczne z grupami.
- **T538** (Z4) Lista Operacji: klawiatura (Ctrl+Enter w edytorze = zapis i nowy wpis, UX-73), pusty wynik z wyjściem,
  kolejka „bez kategorii”, edytor schowany, gdy nic nie wybrano.
- **T539** (Z5) Wywiad w zakładkach (`intel/tabs.ts`, pamięć `fi.intel.tab`), legendy wykresów, przejścia z wykresów do
  Operacji z filtrem, symulator na szkicu (`useDraft`).
- **T540** (Z6) Mostek i Meldunki: zaległe opłaty grupowane po kontenerze (`lateFees` / `lateFeeText`,
  `calc/briefing.ts` – jedna reguła dla Odprawy, Mostka i Meldunków), pasek miesiąca z kopert codziennych („wydano X z
  Y”), licznik meldunków, puste panele schowane, koperty z tempem i przejściem do Operacji.
- **T541** (Z7) Edytor: `CategoryField` / `CategoryCombobox` z szukaniem i „Ostatnie” (czyste `operations/pick.ts`),
  `CounterpartyField` z historii (maks. 8, Enter tylko po strzałce), etykiety finansowania, jeden „Podziel…”
  (`SplitMenu`: na kategorie / na osoby); import, Ładownia i boje zostają przy `CategorySelect` (W17).
- **T542** (Z8) Import: pasek z licznikami, „Skategoryzuj pozostałe”, wstęp temat / marka, scalanie duplikatów;
  eksport z „Pokaż w folderze”.
- **T543** (Z9) Ustawienia w grupach (`settingsNav.ts`, `SETTINGS_GROUPS`, pamięć `fi.settings.tab`), powiadomienia
  w grupach, Synchronizacja – konflikty na górze, pierwszy start ze znalezionymi danymi; teksty bez numerów wersji.
- **T544** (Z10) Radar, Mapa gwiezdna, Ładownia: nagłówki sekcji (słownik bez zmian – D106 pkt 1), przejścia z osi do
  Operacji, formularze za przyciskiem, propozycje Ładowni zbiorczo.
- **T545** (Z11) Plan miesiąca – kroki początku miesiąca; plan odziedziczony liczy krok „Pensja i koperty” jako zrobiony;
  Dowództwo – pasek dnia; skutek dokowania; kreator pokazuje braki kroków.
- **T547** (Z13, UX-82) Rozliczenia z domownikami – panel w Radarze i przejścia z Mostka / Meldunków; liczby tylko z
  `calc/` (bez zmian silnika); „Oddał(a) gotówką” otwiera szkic wpływu (`newOperation`) w edytorze, nie zapisuje wprost;
  panel znika, gdy nie ma sald ani osób poza „Dom”.
- **T546** (Z12, UX-79, D106 pkt 11) Kreator startu otwiera się sam raz w nowym pustym folderze (bez `budget.start`,
  bez rekordów, plików z błędami i konfliktów, zapisywalnym) – znacznik `fi.wizard.auto:<folder>` w `localStorage`
  zapisywany w chwili otwarcia, per komputer; bez działającego `localStorage` nie otwiera się sam wcale. E2E wyłączają
  to `FI_WIZARD_AUTO=0` w `launch()` (`AppInfo.wizardAuto`). „Szybki start” to tryb `quick` tego samego kreatora (salda,
  pensja, koperty codzienne; reszta z jego wyliczeń, opisana na ekranie, start z Windows domyślnie włączony – potwierdzone
  21.11.2026), zapis tym samym `finishWizard` / `writeStart` (T446).
- **T548** (Z6b, UX-30) Kilka zaległych terminów jednego kontenera (`lateFees`, > 1) to jeden wiersz listy „Na radarze”
  w miejscu najstarszego terminu: tekst `lateFeeSpan` w miejscu nazwy i uwag, kwota – suma, dymek – `lateFeeText`
  (`features/radar/rows.ts`, czyste). Pozycje `radar()`, kalendarz i salda kont naprzód bez zmian; bez akcji „Zapłacone
  poza budżetem” przy wierszu (zostaje w Meldunkach – potwierdzone 21.11.2026).
- **T549** (Z14, zamknięcie 1.21.0) Teksty okna bez numerów wersji („zapisany dawniej …”, `VERSION_PENDING` tylko
  `update.ts`); potwierdzone 21.11.2026: panel Rozliczeń znika bez sald i osób poza „Dom” (T547), pasek miesiąca
  z kopert codziennych (T540), krok „Pensja i koperty” przy planie odziedziczonym zrobiony (T545). Poprawki przeglądu:
  reguła tytułu z historią zmienia tylko operacje swojego kierunku (`direction`, jak import; otwarta – `openId` – bierze
  ją jak w edytorze), znak przy przelewie / pożyczce zostaje; licznik „Zapisz i zaktualizuj (N)” = `titleRulePlan` (plan podglądu:
  kierunek, nie „już takie”, z otwartą, bez szkiców); `applyBulk` nie nadpisuje operacji zmienionych od podglądu (zostają ze
  słowem; nic zapisanego – reguła też nie); „Cofnij” samej reguły (`rulesUndo`). Kreator otwiera się sam także po
  zmianie folderu z Ustawień i po zdjęciu „tylko do odczytu”; „Cofnij” „Koperty ze średnich” usuwa nietkniętą kopię
  planu; link „rozlicz na Radarze” tylko przy `settlementsShown`; „Wyłącz / Włącz wszystkie” z „Cofnij”.
- **T550** (1.21.1, U1) „Cofnij” samej reguły tytułu cofa też pola, które reguła ustawiła otwartej operacji
  (`editorEdit`, `titleRules.ts`), póki są takie, jak je zostawiła – zmienione od tego czasu zostają ze słowem. „Cofnij”
  „Koperty ze średnich” w minionym miesiącu usuwa kopię planu następnego miesiąca z tego samego `editPlan`, gdy jest
  nietknięta (`asWritten`), a następny miesiąc bez niej ma tę samą pensję i koperty; odmowa usunięcia – toast błędu
  i powrót limitów. `applyBulk` liczy operacje zapisane od podglądu przez nowszą wersję jako `newer`, nie „zmienione”.
  `deleteOrSay` zwraca `Promise<boolean>`. Toasty z akcją bez stałej liczby ms (minimum daje `toast` – `UNDO_MIN_MS`).
- **T551** (1.21.1, U2) „osłony po” listy Radaru to bieżąca suma wierszy w kolejności listy (`radar/rows.ts`
  `withShields`): późniejsze terminy wiersza zbiorczego przesuwają osłony jego i wierszy pod nim, aż do swojego dnia,
  o tyle, o ile przesuwa je linia osłon (różnica `shieldsAfter`), nigdy o kwotę wprost. Opłat linia nie liczy (F27) –
  wiersze opłat, także zbiorcze, nie mają osłon; wiersze pomiędzy bez zmian.
- **T552** (1.21.1, U3) Finansowanie domownika jednym zestawem słów (`household/financeWords.ts` `financeLabel`:
  „Kupione dla: X” / „Prezent dla: X”) w listach importu, regułach słów kluczowych, toastach menu PPM i paska
  zbiorczego oraz w podglądzie szybkiego wpisu; etykieta pola zostaje „Finansuje”, nagłówki eksportu bez zmian. Toast
  `settleDue` podaje liczbę rozliczonych zaległych terminów kontenera (`carried`, do klikniętego) i ostatni dzień.
- **T553** (1.21.1, U4) Ustawienia bez nazwanej zakładki dostają zapamiętaną już w `navigate` (`resolveRoute`, historia
  trzyma zakładkę po nazwie); Tab w `SplitMenu` zamyka menu z fokusem na przycisku; `Popover` ignoruje tylko listę, na
  którą wskazuje pole w jego drzewie (`inOwnList`, `aria-controls` – nowa lista w portalu musi go ustawiać); szkic
  manewru przesuwa miesiące spoza zakresu selectów na najbliższy dostępny (`rebaseManeuverMonths`, wpisane zostaje);
  liczba na „Skategoryzuj pozostałe” = to, co pokaże otwierana lista (`categorizeRest`).
- **T555** (1.21.1, U6) Liczba Meldunków liczona raz (`useInboxCountHost` w menu bocznym, na telefonie
  `PhoneInboxWatcher`) i publikowana w `store/inboxCount`; Mostek i jego odpięte okna ją tylko czytają. Wiersze zakupów
  w Rozliczeniach – `memo` z prymitywów (flaga ukrytych kwot w propsach).
- **T554** (1.21.1, U5) `DateField allowEmpty` (wartość `null` = otwarty koniec) zastępuje lokalny `RangeDay` Operacji;
  `MonthField` w spoczynku słownie (`monthLabel`, „listopad 2026” – potwierdzone 21.11.2026), po fokusie RRRR-MM,
  wpisywanie jak dotąd; „Podziel…” (`SplitMenu`) także w szybkim wpisie; menu PPM Operacji – własne pole szukania
  kategorii (`search` w modelu, `categoryQuery`, `filterChoices`); ptaszki propozycji Ładowni – szkic
  `useDraft('cargo:picked')`; `MenuBox` do ustawienia pozycji `opacity 0`, nie `visibility: hidden` (fokus w podmenu).
- **T556** (1.21.1, U7) Testy nie zależą od zegara ani od kolejności IPC: kopia fixture'a dla `BankFiles` dostaje świeży
  mtime (Windows zachowuje mtime źródła, obserwator pomija pliki starsze niż `BANK_FILE_DAYS` – stąd dawna czerwień
  tylko w starym checkoucie); `quickWindow` w `ap20.spec.ts` czeka na dane okna szybkiego wpisu ogrodzeniem round-trip
  IPC i fokusem kwoty, bez czasu; skrypty `tests/audyt/*` przez `pickCategory`, `openForm`, `splitQuick` /
  `splitOperation` i `tests/audyt/wywiad.ts` (`intelTab`, `openPanel`, `wholeIntel`).
- **T558** (1.21.2, W1) `confirmTitleRule`: „Cofnij” cofa edycję otwartego szkicu tylko wtedy, gdy reguła też się
  cofnęła (`!kept` – jak w `applyTitleRule`); `editorEdit` sprawdza, czy szkic został zapisany, w chwili uruchamiania
  „Cofnij” (także po „Zmień mimo to”), a gdy edycja reguły zastąpiła wcześniejsze czekające pytanie F12 tej samej
  operacji (`prevAsk`), „Cofnij” reguły je przywraca; `categorizeRest` pomija szkice (`!drafts[t.id]`) i korzysta z
  `useRecordList('transactions')`.
- **T559** (1.21.2, W2) Menu PPM (`OperationsMenu.tsx`, `operationsMenuModel.ts`): otwarcie klawiszem (`byKey`,
  `initialMouse`) porównuje `realHover` z ostatnią znaną pozycją kursora zamiast z narożnikiem wiersza (a bez wcześniejszego
  ruchu pomija początkowe `mouseenter` montażu pod kursorem); `withCategoryQuery` podmienia przy szukaniu wyłącznie
  podmenu kategorii bez przebudowy całego drzewa; `openLevels` i `MenuBox` odrzucają podmenu bez rodzica w drzewie albo
  DOM; `FinancerSelect` w zwrocie towaru mówi „prezent dla: X (zwrot do osłon)” (`financerOptionLabel`); `impliedLoanRate`
  sortuje harmonogram z datami chronologicznie.
- **T560** (1.21.2, W3) Szybki wpis (`main/quick.ts`): `show()` wysyła `fi:quickRequest` tylko dla gotowego okna
  (`ready`), a `fi:quickRefresh` pyta o dane tylko wtedy, gdy okno jest pokazywane (`shown || isOpen`), bez podwójnego
  `quickData` przy tle `ensure()` i otwarciu; wszystkie testy E2E korzystają ze wspólnego ogrodzonego `quickWindow`
  w `tests/e2e/app.ts`; `stageInboxCount` udostępnia licznik Meldunków już w pierwszym renderze Mostku (na telefonie
  `PhoneInboxWatcher` przed `<main>`); pamięć zakładki Ustawień (`readSettingsTab`, `rememberSettingsTab`, `isSettingsTab`)
  przeniesiona do `store/ui.ts` (re-eksport w `settingsNav.ts`), bez importu `features/settings` ze store'u.
- **T561** (1.21.2, W4) Zamknięcie grupy 1.21.2: przegląd `/code-review` high na całym diffie `main...HEAD` bez uwag,
  pełne testy unit + fs + E2E (komputer i telefon), `CHANGELOG.md` `## 1.21.2`, wersja `1.21.2`.
