# Przegląd poprawności całego kodu – FinancialIntel 1.27.0 (22.12.2026)

Wieloagentowy przegląd poprawności na prośbę użytkownika (22.12.2026), według wzoru RegulatedDay. Raport, nie poprawki:
kod aplikacji (`src/`) jest bez zmian. Dla każdego potwierdzonego błędu jest test odtwarzający `it.fails(...)`
w `tests/audyt/<OBSZAR>/<id>.test.ts`. Test przechodzi, dopóki błąd jest w kodzie; po naprawie zacznie padać i wtedy
trzeba go przenieść do `tests/unit/` jako zwykłe `it(...)`.

**Jak uruchomić:** `npx vitest run -c tests/audyt/vitest.config.mts` (poza `npm test` i CI; obszary TEL i TSY działają
na zastępnikach Node z telefonu, T305). Typy: `npm run typecheck:audyt`. Wynik 22.12.2026: 42 pliki, 55 testów
„expected fail” i 6 zwykłych testów stanu wyjściowego (DOM-1…5, EKR-1 – sprawdzają, że scenariusz startuje tam, gdzie
opisano). Wszystkie zielone.

## Metoda

- **20 obszarów, w każdym recenzent i weryfikator** (workflow, najwyżej 8 agentów naraz; 40 agentów, ok. 36 min):
  silnik pieniędzy (WAR warstwy, bufor i fundusz · DOK dokowanie · DOM domownicy i spłaty · ZWR zwroty i operacje ·
  PLN plan miesiąca i roku · KRE pożyczki, cele, majątek), RAP raporty i odczyty, IMR import (uzgadnianie, kopie),
  IMP parsery i OCR, EKS eksport i PDF, SCH schematy, migracje i scalanie, FOL folder danych (magazyn), KOP kopie, kosz
  i przywracanie, ICT odczyt i granica ICTTJ, POW powiadomienia, cisza nocna i IPC, AKT aktualizacje i instalator,
  STO store renderera, EKR ekrany komputera, TSY synchronizacja telefonu (Graph, zapisy w tle), TEL host i lustro
  telefonu.
- Recenzent (thinking xhigh w silniku, folderze danych, telefonie i ICTTJ; high w pozostałych) szukał tylko błędów
  poprawności: kwoty, daty i strefy, utrata danych, wyścigi, niedeterminizm, różne liczenie tego samego pojęcia,
  „żelazne zasady”. Pominięte: styl, nity, wydajność, braki funkcji. Przed zgłoszeniem sprawdzał znane raporty:
  `docs/wlasnosci-niestabilne-raport.md`, `docs/silnik-poprawki-raport.md`, `docs/dryf/naprawy.md`,
  `docs/odbior-maszynowy/raport.md`, `docs/postep.md`, a część recenzentów także `docs/przeglad-1.24.0*`.
- Weryfikator (xhigh) próbował obalić każde zgłoszenie. Szukał strażników wyżej w kodzie, ograniczeń schematów zod,
  decyzji D/T (zamierzone zachowanie to nie błąd) i duplikatów znanych spraw. Test pisał tylko dla zgłoszeń
  CONFIRMED: najpierw jako `it`, które pada na asercji pokazującej błąd (nie na imporcie ani przygotowaniu danych),
  potem jako `it.fails`. Dane w testach są tylko syntetyczne, a testy na plikach działają w katalogu tymczasowym.
- Wynik zapisany w workflow sprawdziłem w sesji: uruchomiłem zestaw, typecheck audytu i główny `npm run typecheck`,
  a `git status` pokazał, że `src/` jest bez zmian. Duplikat między obszarami (KRE-2 = WAR-1) scaliłem ręcznie.

## Podsumowanie

| | critical | high | medium | low | razem |
| --- | --- | --- | --- | --- | --- |
| CONFIRMED (z testem) | 0 | 1 | 20 | 20 (+1 duplikat KRE-2) | **41** |
| PLAUSIBLE | 0 | 0 | 0 | 0 | 0 |
| REFUTED | – | – | – | 7 | 7 |

Zgłoszeń było 49. Potwierdzonych jest 42, w tym jeden duplikat, czyli 41 osobnych błędów. Wszystkie potwierdzone mają
test. Obalonych jest 7: trzy to znane, wciąż nienaprawione sprawy (ZWR-1 = E2-6, AKT-2 = M-2 z przeglądu 1.24.0,
POW-2 – „Uwagi na później” w paczce 1.27.0), a cztery to zachowanie zgodne z decyzjami T.

**Najważniejsze (5):**
1. **RAP-1 (high)** – Radar pokazuje stałą opłatę miesięczną zapłaconą wcześniej (do 14 dni przed terminem) jako nadal
   do zapłaty. `accountsAhead` odejmuje wtedy te pieniądze drugi raz i daje fałszywe „Na koncie … zabraknie …”.
2. **FOL-1 (medium)** – „Zachowaj kopię”, „Scal” i przywrócenie wersji nadpisują plik także wtedy, gdy nie udał się
   zapis wersji do `.history`. Odrzucona wersja ginie bez śladu, a okno twierdzi, że jest w historii. Usunięcie
   w tej samej sytuacji odmawia (B112).
3. **ICT-1 (medium)** – nieaktualna migawka ICTTJ (kopia telefonu przy starcie, ostatnia dobra po błędzie odczytu)
   zostaje oznaczona jako pełna. Dokowania nowszych wpisów wyglądają wtedy jak „wpis usunięty w ICTTJ”, a ponowny
   podział zapisuje dokowanie bez wpisu.
4. **DOM-1 i DOM-3 (medium, strefa „zawsze pytaj”)** – w rozliczeniach z domownikami jawna zaliczka po cichu spłaca
   dług. Dzieje się tak przy wskazaniu salda na start przez inną osobę i przy przesunięciu „Rozliczenia od” na
   późniejszą datę (zapis tylko netto). Narusza to D99 S4 i T354.
5. **PLN-1 i WAR-2 (medium)** – prognoza sald liczy dwa razy ratę pożyczki wpisaną z wyprzedzeniem (fałszywy
   niedobór). Kreator pokazuje pieniądze startu z pustą Gotówką jako 0 zł, a silnik wlicza całą historię tego konta,
   np. wypłaty z bankomatu (bufor zawyżony o ich sumę).

**Strefa „zawsze pytaj”** (naprawa zmienia znaczenie pojęcia pieniędzy – decyzja użytkownika przed poprawką): DOM-1,
DOM-3 (co spłaca zaliczka lub wpłata), IMR-1, IMR-2 (czy prezent, zaliczka i cel wpłaty domownika z kopii to inna
decyzja pieniędzy przy scalaniu duplikatów). Pozostałe błędy silnika mają jednoznaczny kierunek wynikający z D/T.
Naprawa każdego z nich i tak wymaga przeglądu max według D103.

**Granica ICTTJ i żelazne zasady:** nie znaleziono zapisu do folderu ICTTJ, kwot spoza groszy PLN, zapisywanych stanów
warstw ani nadpisywania wpisów nowszej wersji przez zapis. Najbliżej są FOL-4 (przywrócenie z historii wersji nowszego
formatu bez sprawdzenia) i SCH-2 (nauczona reguła z nazwą > 200 znaków znika po cichu przy zapisie `fi.json`).

## Kolejność napraw (propozycja)

Dla każdej grupy: wykonawca według D104, test z `tests/audyt/` przeniesiony do `tests/unit/` jako zwykłe `it`.

| # | Grupa | Znaleziska | Wykonawca · przegląd (D103) |
| --- | --- | --- | --- |
| 1 | Utrata danych i folder | FOL-1, FOL-4, SCH-2, STO-2, TEL-2, TEL-3 | opus xhigh · `/code-review` xhigh |
| 2 | Silnik – prognozy i Radar | RAP-1, PLN-1, PLN-2, KRE-1, WAR-1 (+KRE-2), RAP-2, RAP-3 | opus **max** · przegląd max |
| 3 | Silnik – start i dokowanie | WAR-2, DOK-1, DOK-2, DOK-3, ICT-1, ICT-2, STO-1 | opus **max** (dokowanie, granica ICTTJ) · przegląd max |
| 4 | Silnik – domownicy (po odpowiedziach na pytania) | DOM-1, DOM-3 (pytania), DOM-2, DOM-4, DOM-5 | opus **max** · przegląd max |
| 5 | Import i kopie (po odpowiedziach) | IMR-1, IMR-2 (pytania), IMR-3, IMP-1, IMP-2, TEL-1 | opus xhigh · xhigh |
| 6 | Drobne | AKT-1, POW-1, KOP-1, EKR-1, EKR-2, EKS-1, EKS-2, SCH-1, ZWR-3, TSY-1 | sonnet high · high |

Znane, nadal nienaprawione (przy okazji grup 2 i 6): E2-6 (ZWR-1), M-2 (AKT-2), „raz dziennie” w UTC (POW-2). Recenzent
WAR potwierdził też, że w kodzie zostały E1-2 i E1-5 z przeglądu 1.24.0.

## Zasięg i ograniczenia

- Recenzenci przeczytali w całości pliki swoich obszarów, a wywołujących i wywoływanych tylko we fragmentach (notatki
  o zasięgu są w dzienniku workflow). Najsłabiej pokryte są ekrany komputera (EKR, ok. 48 tys. linii): przeczytane pola
  kwot i dat, akcje Radaru, dokowania, domowników i celów, reszta wyrywkowo.
- Nie sprawdzono na prawdziwej usłudze: OneDrive i Microsoft Graph (TSY i TEL działały na `FakeDrive`), instalatora
  NSIS, powiadomień Windows. Wyścigi czasowe są odtworzone deterministycznie, w kontrolowanej kolejności.
- Waga to ocena weryfikatora (bywała obniżana, np. TEL-1 z high na medium po obaleniu głównego scenariusza – kierunek
  telefon → komputer działa, potwierdził się tylko kierunek komputer → telefon).

## Znaleziska potwierdzone

| id | waga | obszar | plik:linia | opis | scenariusz (skrót) | werdykt | test | strefa |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| RAP-1 | high | Raporty i odczyty | `src/shared/calc/radar.ts:145` | Radar pokazuje stałą opłatę miesięczną zapłaconą z góry jako wciąż do zapłaty | Czynsz 2 000 zł płacony 1. dnia miesiąca (dzień z historii: 01.09, 01.10, 01.11, 01.12). | CONFIRMED | `tests/audyt/RAP/RAP-1.test.ts` | – |
| AKT-1 | medium | Aktualizacje | `src/main/index.ts:1802` | Odwołane wylogowanie blokuje aktualizację do końca sesji, także „Uruchom ponownie teraz” | Wersja 1.28.0 jest pobrana (phase 'ready'). Użytkownik zaczyna zamykanie Windows, inna aplikacja (np. | CONFIRMED | `tests/audyt/AKT/AKT-1.test.ts` | – |
| DOK-1 | medium | Silnik – dokowanie | `src/shared/calc/dock.ts:273` | Zachłanne parowanie dokładne zabiera parę późniejszemu wpisowi – fałszywe „Portfel XTB?” | Budżet od 01.10.2026, dziś 23.10, plik mBanku do 22.10. Wpisy ICTTJ: | CONFIRMED | `tests/audyt/DOK/DOK-1.test.ts` | silnik (max) |
| DOK-2 | medium | Silnik – dokowanie | `src/shared/calc/dock.ts:341` | Dopłata do XTB zadokowana z wpisem usuniętym w ICTTJ znika z listy, a silnik dalej stosuje jej pulę | Dopłata do konta maklerskiego 2 000 zł w mBanku (10.10.2026, trading −200000) zadokowana z wpisem ICTTJ „return” z pulą Podatek. | CONFIRMED | `tests/audyt/DOK/DOK-2.test.ts` | silnik (max) |
| DOM-1 | medium | Silnik – domownicy, spłaty | `src/shared/calc/repayments.ts:151` | Wskazanie salda na start (albo wspólnego zakupu) przez jedną osobę spłaca dług innej osoby z jej jawnej zaliczki | Rozliczenia od 01.10, „przypisuj od” = zawsze. Saldo na start: | CONFIRMED | `tests/audyt/DOM/DOM-1.test.ts` | **zawsze pytaj** |
| DOM-2 | medium | Silnik – domownicy, spłaty | `src/shared/calc/fleet.ts:522` | „Księga przed operacją” gubi rezerwacje na późniejsze zakupy (D94), więc pokazuje inny dług niż silnik | „Przypisuj od” = zawsze. Zakup Mamy A 50 zł (02.10). Przelew Mamy 100 zł (05.10) wskazuje [F, A], F to zakup Mamy 80 zł z 20.10. | CONFIRMED | `tests/audyt/DOM/DOM-2.test.ts` | silnik (max) |
| DOM-3 | medium | Silnik – domownicy, spłaty | `src/shared/calc/fleet.ts:544` | Zmiana „Rozliczenia od” na późniejszą datę potrąca dług osoby z jej zaliczką | Start budżetu 01.10. Zakup Mamy 50 zł (05.10). Wpłata Mamy 100 zł „zaliczka na przyszłość” (10.10). | CONFIRMED | `tests/audyt/DOM/DOM-3.test.ts` | **zawsze pytaj** |
| FOL-1 | medium | Folder danych – magazyn | `src/main/datastore/store.ts:2224` | „Zachowaj kopię” / „Scal” i przywrócenie wersji nadpisują plik, choć wersja nie trafiła do historii | Konflikt operacji: oryginał ma edycję z komputera B, obok leży kopia `-PC`. | CONFIRMED | `tests/audyt/FOL/FOL-1.test.ts` | – |
| ICT-1 | medium | ICTTJ – odczyt i granica | `src/mobile/ictj/copy.ts:223` | Nieaktualna migawka ICTTJ traktowana jak pełna – dokowania nowszych wpisów pokazane jako „wpis usunięty” | Użytkownik wypłaca 1 000 zł w ICTTJ na komputerze (nowy wpis W), importuje CSV i dokuje W na komputerze, więc powstaje dokowanie z `ictjEntryId = W`. | CONFIRMED | `tests/audyt/ICT/ICT-1.test.ts` | – |
| IMP-1 | medium | Import – parsery, OCR | `src/shared/import/screen/layout.ts:338` | Wiersz zrzutu bez odczytanej kwoty znika bez śladu, a jego dzień liczy się jako pokazany w całości i pusty | Zrzut listy mBanku z 1.12–6.12. Na 3.12 jest wiersz „Kawiarnia 12,00 PLN”, ale rozpoznanie nie odczytało kwoty. | CONFIRMED | `tests/audyt/IMP/IMP-1.test.ts` | – |
| IMR-1 | medium | Import – uzgadnianie, kopie | `src/shared/import/copies.ts:162` | Scalenie duplikatu gubi „prezent” i cel wpłaty domownika z kopii | Szybki wpis „Kino” −40 zł bez kategorii. Osobno zaimportowany wiersz banku z decyzją: | CONFIRMED | `tests/audyt/IMR/IMR-1.test.ts` | **zawsze pytaj** |
| IMR-2 | medium | Import – uzgadnianie, kopie | `src/shared/import/copies.ts:36` | `decision()` nie widzi prezentu, zaliczki ani celu wpłaty – inna decyzja pieniędzy to nie konflikt | Ten sam wiersz banku zaimportowany na dwóch komputerach przed synchronizacją (grupa same-row). | CONFIRMED | `tests/audyt/IMR/IMR-2.test.ts` | **zawsze pytaj** |
| IMR-3 | medium | Import – uzgadnianie, kopie | `src/shared/import/copies.ts:189` | Usunięta kopia zabiera tagi i oczekiwany zwrot (`awaitReturn`) | Wiersz zaimportowany na dwóch komputerach (same-row). Na komputerze A: | CONFIRMED | `tests/audyt/IMR/IMR-3.test.ts` | – |
| PLN-1 | medium | Silnik – plan miesiąca i roku | `src/shared/calc/ahead.ts:55` | Salda kont naprzód liczą dwa razy ratę pożyczki wpisaną z wyprzedzeniem | Dziś 22.12.2026, mBank 1 500 zł. Pożyczka wzięta z ratami po 1 000 zł 05.01 i 05.02.2027. | CONFIRMED | `tests/audyt/PLN/PLN-1.test.ts` | silnik (max) |
| SCH-1 | medium | Schematy, scalanie | `src/shared/merge.ts:627` | AMOUNT_FIELDS pomija trzy pola kwot w groszach (loot.envelopes.*, priceIgnored, repaid) | Plan miesiąca: w podziale nadwyżki koperta „Jedzenie” zatrzymuje 50,00 zł na następny miesiąc, a na drugim komputerze zmieniono to na 70,00 zł. | CONFIRMED | `tests/audyt/SCH/SCH-1.test.ts` | – |
| SCH-2 | medium | Schematy, scalanie | `src/shared/schema/budget.ts:347` | Nauczona reguła importu z długą nazwą z banku znika po cichu przy zapisie fi.json | Import CSV innego banku bez kolumny kontrahenta: kontrahentem operacji staje się opis o długości około 250 znaków. | CONFIRMED | `tests/audyt/SCH/SCH-2.test.ts` | – |
| STO-1 | medium | Store renderera | `src/renderer/store/fleet.ts:172` | Ekrany nie przeliczają stanu budżetu po „Pomiń wpis” / „przywróć” wpisu ICTTJ | Wpis ICTTJ z puli „Cele” na 500 zł jest sparowany z wpływem `trading`, ale bez podziału, więc silnik liczy 500 zł do celów. | CONFIRMED | `tests/audyt/STO/STO-1.test.ts` | – |
| TEL-1 | medium | Telefon – host | `src/mobile/host/host.ts:497` | Usunięcie operacji banku na komputerze nieznane telefonowi – „Dodaj ze zrzutu” na telefonie przywraca ją (T39) | Operacja z importu mBanku (np. −120,00 zł z `bank.key`) zostaje usunięta na telefonie w edytorze Operacji albo zmianą zbiorczą. | CONFIRMED | `tests/audyt/TEL/TEL-1.test.ts` | – |
| TEL-2 | medium | Telefon – host | `src/mobile/host/host.ts:261` | Zmiany z synchronizacji w trakcie otwierania magazynu omijają okno | Wieczorem na komputerze dopisano wydatek 250,00 zł, a rano iOS uruchamia aplikację od zera. | CONFIRMED | `tests/audyt/TEL/TEL-2.test.ts` | – |
| WAR-1 | medium | Silnik – warstwy, bufor, fundusz | `src/shared/calc/cushion.ts:130` | Zasięg minionych miesięcy pomija dług pożyczki zamkniętej później | Pożyczka wzięta 10 000 zł z 01.03.2026, do 31.05 spłacone 2 000 zł. | CONFIRMED | `tests/audyt/WAR/WAR-1.test.ts` | silnik (max) |
| WAR-2 | medium | Silnik – warstwy, bufor, fundusz | `src/shared/calc/start.ts:35` | Start budżetu: puste saldo Gotówki to 0 zł w kreatorze, a silnik dzieli całą historię konta | Folder z importem historii mBanku: wypłaty z bankomatu 500 zł (03.08.2026) i 400 zł (07.09.2026), import zapisał je jako przelewy na Gotówkę. | CONFIRMED | `tests/audyt/WAR/WAR-2.test.ts` | silnik (max) |
| DOK-3 | low | Silnik – dokowanie | `src/shared/calc/dock.ts:179` | „Policzone” w dostawach tylko od startu budżetu, a silnik od salda otwarcia konta – dokowanie bez skutku | Start budżetu 01.10.2026, Portfel XTB z saldem otwarcia 1 000 zł na 20.11.2026 (konto dołącza po starcie). | CONFIRMED | `tests/audyt/DOK/DOK-3.test.ts` | silnik (max) |
| DOM-4 | low | Silnik – domownicy, spłaty | `src/shared/calc/repayments.ts:190` | Import i szybki wpis dopasowują zakupy po linii, edytor po osobie – różne zakupy „oddane” | „Przypisuj od” = zawsze. Mama ma otwarte zakupy P 50 zł i P2 30 zł. | CONFIRMED | `tests/audyt/DOM/DOM-4.test.ts` | silnik (max) |
| DOM-5 | low | Silnik – domownicy, spłaty | `src/shared/calc/repayments.ts:106` | Zwrot towaru domownika jako linia paragonu z ujemną sumą: silnik spłaca dług, a nie da się wskazać zakupu | „Przypisuj od” = zawsze. Zakup Mamy P 50 zł w „Sklep”. Później paragon w tym samym sklepie na −80 zł: | CONFIRMED | `tests/audyt/DOM/DOM-5.test.ts` | silnik (max) |
| EKR-1 | low | Ekrany komputera | `src/renderer/lib/recordTitle.ts:39` | Data importu w tytule rekordu liczona w UTC, nie w czasie warszawskim | Import pliku z mBanku 1.01.2027 o 00:30 czasu warszawskiego: `at` = '2026-12-31T23:30:00.000Z'. | CONFIRMED | `tests/audyt/EKR/EKR-1.test.ts` | – |
| EKR-2 | low | Ekrany komputera | `src/renderer/features/starmap/actions.ts:77` | „Cofnij” archiwizacji i przeniesienia środków celu nadpisuje późniejsze zmiany | Cel „Wakacje” zarchiwizowany ze środkami do bufora. W ciągu 6 s użytkownik zmienia jego notatkę albo kwotę docelową (albo z OneDrive przychodzi zmiana z drugiego komputera), potem klika „Cofnij” w toaście. | CONFIRMED | `tests/audyt/EKR/EKR-2.test.ts` | – |
| EKS-1 | low | Eksport, PDF | `src/shared/export/budget.ts:77` | Kolejność wierszy eksportu zależy od kolejności rekordów w pamięci | Import wyciągu daje 5 operacji z 2026-12-10 bez godziny, z tym samym `createdAt`. | CONFIRMED | `tests/audyt/EKS/EKS-1.test.ts` | – |
| EKS-2 | low | Eksport, PDF | `src/shared/export/budget.ts:245` | Linia reszty w „Częściach” ma innego właściciela niż w silniku | Wydatek 100 zł z `refundable: true`, `memberId: Ania`, z linią paragonu 60 zł (plik poprawiony ręcznie, linie nie sumują się do kwoty). | CONFIRMED | `tests/audyt/EKS/EKS-2.test.ts` | – |
| FOL-4 | low | Folder danych – magazyn | `src/main/datastore/store.ts:2395` | Przywrócenie wersji z historii pomija sprawdzenie formatu – wersja nowszej aplikacji wraca ze stemplem starszej | Załóżmy przyszłe podbicie SCHEMA_VERSION do 2. Komputer B (nowa wersja) zapisuje edycje, a w `.history` są wersje z `schemaVersion: | CONFIRMED | `tests/audyt/FOL/FOL-4.test.ts` | – |
| ICT-2 | low | ICTTJ – odczyt i granica | `src/main/ictj/reader.ts:165` | Chwilowy błąd folderu albo journal.json kończy się stanem „to nie folder ICTTJ”, a dobra migawka przepada | Folder ICTTJ jest na dysku sieciowym albo na OneDrive. ICTTJ na innym komputerze zmienia ustawienia i OneDrive podmienia journal.json, albo stat korzenia chwilowo zwraca EBUSY/UNKNOWN. | CONFIRMED | `tests/audyt/ICT/ICT-2.test.ts` | – |
| IMP-2 | low | Import – parsery, OCR | `src/shared/import/audit.ts:79` | Audyt reguł stosuje zarchiwizowaną kategorię reguły, której import już nie stosuje | Reguła „Żabka” → kategoria „Jedzenie”. Użytkownik archiwizuje „Jedzenie” i przenosi zakupy w Żabce do „Spożywcze”. | CONFIRMED | `tests/audyt/IMP/IMP-2.test.ts` | – |
| KOP-1 | low | Folder danych – kopie | `src/main/datastore/backup.ts:103` | Kopie dzienne, tygodniowe i ręczne datowane w strefie systemu, nie w Warszawie | Laptop ma strefę UTC (wyjazd albo maszyna wirtualna odbioru), kopia z 22.12 powstała o 10:00. | CONFIRMED | `tests/audyt/KOP/KOP-1.test.ts` | – |
| KRE-1 | low | Silnik – pożyczki, cele | `src/shared/calc/course.ts:497` | Zasięg po resztce miesiąca: rata zapłacona, a dług nadal cały | Dziś 05.12. Bufor 10 000 zł, fundusz 6 000 zł, średnie koszty 3 000 zł. | CONFIRMED | `tests/audyt/KRE/KRE-1.test.ts` | silnik (max) |
| KRE-2 | low | Silnik – pożyczki, cele | `src/shared/calc/loans.ts:183` | Pożyczka zamknięta później liczy się jak zamknięta także w przeszłości | Kredyt 12 000 zł wzięty 20.12.2025, 12 rat po 1 000 zł (10. dnia każdego miesiąca 2026), spłacanych na czas. | CONFIRMED (duplikat WAR-1 (ta sama przyczyna w `stateOf`)) | `tests/audyt/KRE/KRE-2.test.ts` | silnik (max) |
| PLN-2 | low | Silnik – plan miesiąca i roku | `src/shared/calc/plan.ts:504` | „Podstawowy przydział” w planie miesiąca nie przycina limitu koperty do zera, w przeciwieństwie do silnika | Grudzień 2026: Jedzenie (codzienna) 1 500 zł, Rozrywka (codzienna) 600 zł, Prezenty (planowa) 100 zł. | CONFIRMED | `tests/audyt/PLN/PLN-2.test.ts` | silnik (max) |
| POW-1 | low | Powiadomienia, IPC | `src/shared/notify.ts:48` | Wieczorne przypomnienie po północy przychodzi rano tego samego dnia | Cisza nocna 00:30–07:00, `eveningTime` = '01:00' (w ciszy). `eveningAt` zwraca '00:29'. | CONFIRMED | `tests/audyt/POW/POW-1.test.ts` | – |
| RAP-2 | low | Raporty i odczyty | `src/shared/calc/drill.ts:269` | Porównanie miesiąca liczy w bieżącym miesiącu operacje z datą po dziś | Dziś 10.12. Wpisany z góry wydatek 1 500 zł w kategorii Dom z datą 28.12. | CONFIRMED | `tests/audyt/RAP/RAP-2.test.ts` | – |
| RAP-3 | low | Raporty i odczyty | `src/shared/calc/intel.ts:287` | „Plan czy impuls” liczy w bieżącym miesiącu zakupy z datą po dziś | Dziś 05.12. Wpisany z góry zakup 800 zł z datą 20.12, oznaczony „impuls” (albo bez oznaczenia, ponad próg). | CONFIRMED | `tests/audyt/RAP/RAP-3.test.ts` | – |
| STO-2 | low | Store renderera | `src/renderer/store/data.ts:488` | Wybór „ich wersja” albo „Usuń też tutaj” w trakcie zapisu tego rekordu nie trafia na dysk | Użytkownik zmienia notatkę operacji. Jej saveRecord czeka w kolejce main za odświeżeniem dużego folderu na OneDrive, a to odświeżenie właśnie przyniosło usunięcie tej operacji z laptopa, więc okno pyta. | CONFIRMED | `tests/audyt/STO/STO-2.test.ts` | – |
| TEL-3 | low | Telefon – host | `src/mobile/host/host.ts:467` | Nieczytelny fi.json na telefonie: okno na zawsze w „Wczytywanie folderu…” | Komputer z nowszą wersją aplikacji zapisuje fi.json, którego starszy schemat na telefonie nie przyjmuje – AltStore aktualizuje telefon ręcznie, więc ten bywa w tyle. | CONFIRMED | `tests/audyt/TEL/TEL-3.test.ts` | – |
| TSY-1 | low | Telefon – synchronizacja | `src/mobile/sync/engine.ts:704` | Przeniesienia z folderu przemianowanego stosowane przed usunięciami liczonymi po starych ścieżkach | Lustro ma `transactions/2026/X.json` (id_f). Na OneDrive w jednym odstępie synchronizacji ktoś zmienia nazwę folderu `2026` (np. | CONFIRMED | `tests/audyt/TSY/TSY-1.test.ts` | – |
| ZWR-3 | low | Silnik – zwroty, operacje | `src/shared/calc/tags.ts:178` | Nazwa tagu w podsumowaniu i podpowiedziach zależy od kolejności plików | Operacje z tagiem „Wakacje” (01.07) i „wakacje chorwacja”… prościej: | CONFIRMED | `tests/audyt/ZWR/ZWR-3.test.ts` | silnik (max) |

## Obalone

| id | obszar | plik:linia | zgłoszenie | dlaczego obalone |
| --- | --- | --- | --- | --- |
| AKT-2 | Aktualizacje | `src/main/update/apply.ts:24` | psLiteral nie podwaja typograficznych apostrofów, które PowerShell traktuje jak cudzysłów | Znane: M-2 w docs/przeglad-1.24.0/obszary/M.md:58-75 (wymienione też w docs/przeglad-1.24.0.md:163 i :217) opisuje ten sam błąd: `psLiteral` nie podwaja U+2018–U+201B, ścieżka portable, profil albo %TEMP% psuje skrypt pomocnika, a `init` co start znowu ustawia 'ready'. Jest tam też ta sama propozycja poprawki. M-2 nie trafił do grup napraw G1–G6, więc w kodzie nadal jest nienaprawiony, ale to duplikat znanego zgłoszenia. Na tej maszynie nie ma też PowerShella, żeby odtworzyć sam błąd parsowania. |
| FOL-2 | Folder danych – magazyn | `src/main/datastore/history.ts:145` | Próg 10 min liczony od wersji odłożonej przy decyzji konfliktu – wersja scalona albo wybrana kopia nie trafia do historii | Tak działa dławik z założenia: w ciągu 10 min własne wersje nie trafiają do historii, a wpis po decyzji konfliktu jest zapisem tego komputera ze stemplem tego komputera, co świadomie wybrano w N91/T252 (opcjonalnego odłożenia kopii z jej `updatedBy` nie przyjęto). Strony scalenia i wersja odrzucona są w historii, tak jak obiecuje okno. Ginie tylko pośrednia własna wersja, dokładnie tak jak przy zwykłych edycjach co kilka minut (test `history.test.ts` „jedna kopia na 10 minut”). |
| FOL-3 | Folder danych – magazyn | `src/main/datastore/store.ts:599` | Naprawa uszkodzonego fi.json bierze najnowszą wersję z historii bez względu na powód – także odrzuconą | Zachowanie wprost opisane w T248: przy „Weź ustawienia z historii” fi.json staje się najnowszą czytelną wersją z `.history/fi`, a uszkodzony plik zostaje obok jako kopia w Synchronizacji. Wersja 'discarded' to prawdziwe ustawienia (bieżące drugiego komputera albo porzucone lokalne), a nie śmieci. Wersji „sprzed ostatniego zapisu” i tak nie byłoby w historii, bo zatrzymałby ją dławik. Naprawa jest awaryjna, a użytkownik może porównać ją z odłożonym plikiem. |
| PLN-3 | Silnik – plan miesiąca i roku | `src/shared/calc/yearPlan.ts:66` | Plan roku: „rok wcześniej” uznaje za znany miesiąc sprzed historii albo jej niepełny pierwszy miesiąc | Zachowanie zgodne z decyzją: T448 (AP-24, PM sp. 10) ustala „rok wcześniej” = „— (przed historią)” dla miesiąca sprzed pierwszej operacji (`YearCell.yearAgo` null), a nie według reguły średnich `historyStart` (B25). Przegląd roczny (T449) też liczy od pierwszego dnia danych. Niepełny pierwszy miesiąc i operacja pożyczki z datą wstecz mieszczą się w tej regule, więc to kwestia projektowa, a nie błąd. |
| POW-2 | Powiadomienia, IPC | `src/main/index.ts:496` | „Raz dziennie” dla ostrzeżenia o kopiach liczone po dniu UTC | znane: docs/postep.md, „Wpis paczki 1.27.0” → „Uwagi na później”: „„raz dziennie” ostrzeżenia o kopiach liczone w UTC”. Mechanizm w kodzie jest prawdziwy (`new Date().toISOString().slice(0, 10)` w main/index.ts:496), ale problem jest już zapisany w postępie. Poza tym `backupNoticeDay` żyje tylko w pamięci procesu, więc samo ponowne uruchomienie też powtarza ostrzeżenie tego samego dnia. |
| ZWR-1 | Silnik – zwroty, operacje | `src/shared/calc/returns.ts:50` | Zwrot zamknięty ręcznie zabiera wpływ późniejszemu zakupowi tej marki | znane: E2-6 (docs/przeglad-1.24.0/obszary/E2.md:172, lista minor w docs/przeglad-1.24.0.md:154). Ten sam scenariusz, zakup zamknięty ręcznie zabiera zwrot późniejszego zakupu tej samej marki, był już opisany razem z testem próbnym _proba-E2-returns-closed. Błąd nadal jest w kodzie: uruchomiłem scenariusz z uwagi i dostałem A = 'arrived', B = 'late', 6 dni. To jednak duplikat znanej, nienaprawionej sprawy. |
| ZWR-2 | Silnik – zwroty, operacje | `src/shared/calc/returns.ts:63` | Para „najbliższa kwota” zostawia późniejszy zakup spóźniony, choć pasujący wpływ leży nieużyty | Takie zachowanie jest zamierzone. T289 mówi: najpierw najwcześniejszy zakup, najbliższa kwota. T892 i docs/silnik-poprawki-raport.md (W-H2) mówią wprost: kryterium „nie weźmie go późniejszy zakup” obowiązuje tylko przy remisie, „poza remisem bez zmian”. Niezmiennik z komentarza też jest dosłownie spełniony: 92 zł nie pasuje do B, a 105 zł jest użyte, więc żaden wpływ pasujący do B nie leży wolny. Wynik (A ← 105 zł, B 'late') potwierdziłem, ale wynika on z przyjętej reguły zachłannej, a nie z błędu. |

## Szczegóły potwierdzonych

### RAP-1 · high · Radar pokazuje stałą opłatę miesięczną zapłaconą z góry jako wciąż do zapłaty

`src/shared/calc/radar.ts:145`

- **Co:** Pętla stałych opłat (cycleMonths ≤ 1) dla miesięcy naprzód pomija termin tylko wtedy, gdy zapłaci go płatność wpisana z datą po dziś (`planned`). Nie sprawdza, czy termin opłaciła już płatność z przeszłości. Reguła stanu (`feeDues`/`dueWindow`, EARLY_DAYS = 14) przypisuje płatność z 14 dni przed terminem następnemu terminowi. Opłaty okresowe omijają ten problem przez `nextUnpaidOf(…, paidDue)`, a miesięczne nie mają takiego zabezpieczenia. Pozycja Radaru idzie dalej do `accountsAhead`, więc ten sam koszt odejmuje się od salda drugi raz.
- **Scenariusz:** Czynsz 2 000 zł płacony 1. dnia miesiąca (dzień z historii: 01.09, 01.10, 01.11, 01.12). 20.12 przychodzi przelew na styczeń. Dziś 22.12. Sprawdziłem na kodzie: `cargoStatuses` z dniem 2027-01-01 pokazuje termin 01.01 jako „paid” płatnością z 20.12. Mimo to `radar()` z 22.12 zwraca pozycję fixed 2027-01-01 na 2 000 zł. Saldo konta już nie ma tych 2 000 zł, a prognoza sald (`accountsAhead`) odejmuje je jeszcze raz 01.01. Na Pulpicie może przez to pojawić się fałszywe „Na koncie … zabraknie … na płatność 01.01”.
- **Weryfikacja:** Pętla stałych opłat w `radar()` (radar.ts:145–152) dla miesięcy naprzód sprawdza tylko `planned` (płatności z datą po dziś). Nie sprawdza terminów, które według `feeDues`/`dueWindow` (EARLY_DAYS = 14, T375/T393) zapłaciła już płatność z przeszłości. T398 naprawił podwójne liczenie terminu kolejnego miesiąca tylko dla płatności wpisanej naprzód: gdy jej dzień minie, termin 01.01 wraca na Radar. Odtworzone: `cargoStatuses` na 01.01 pokazuje termin jako paid płatnością z 20.12, a `radar()` z 22.12 i tak daje pozycję fixed 2027-01-01 na 2 000 zł. `accountsAhead` odejmuje te pieniądze drugi raz, co daje fałszywe `short` (podstawę alertu „Na koncie … zabraknie …”).
- **Test:** `tests/audyt/RAP/RAP-1.test.ts`

### AKT-1 · medium · Odwołane wylogowanie blokuje aktualizację do końca sesji, także „Uruchom ponownie teraz”

`src/main/index.ts:1802`

- **Co:** `query-session-end` wywołuje `updater.postponeInstall()`, a ta ustawia `installPostponed = true` (updater.ts:373-375) bez żadnego cofnięcia. Po 30 s handler cofa tylko `quitting`. Flaga zostaje więc do końca procesu i `applyOnQuit` (updater.ts:385) zwraca false przy każdym późniejszym zamknięciu, także po jawnym „Uruchom ponownie i zaktualizuj”.
- **Scenariusz:** Wersja 1.28.0 jest pobrana (phase 'ready'). Użytkownik zaczyna zamykanie Windows, inna aplikacja (np. Word z niezapisanym dokumentem) je wstrzymuje i użytkownik anuluje. FI dostało tylko `query-session-end`, bez `session-end`, i działa dalej w zasobniku. Później użytkownik klika „Uruchom ponownie teraz” w Ustawienia → Aktualizacje albo w menu ikony. `requestRestart()` i `quitApp()` zamykają aplikację, ale `applyOnQuit` wychodzi na `installPostponed`: instalator ani podmiana się nie uruchamiają, aplikacja nie startuje ponownie. Wygląda to tak, jakby po prostu się zamknęła, a aktualizacja wejdzie dopiero przy zamknięciu w następnej sesji.
- **Weryfikacja:** `postponeInstall()` ustawia `installPostponed = true` i nic tej flagi nie cofa: ani `requestRestart()`, ani 30-sekundowy timer w handlerze `query-session-end` (index.ts:1799-1808), który przywraca tylko `quitting`. Updater powstaje raz na proces (index.ts:1894). Electron wysyła `session-end` tylko przy WM_ENDSESSION z wParam=TRUE, więc po anulowanym zamknięciu Windows zostaje samo `query-session-end`, a `applyOnQuit` do końca procesu zwraca false, także po „Uruchom ponownie teraz”. Nie jest to duplikat N98 (zasobnik) ani M.md z przeglądu 1.24.0, gdzie odłożenie przy wylogowaniu odnotowano jako zachowanie poprawne. Test odtwarza tę sekwencję na prawdziwym Updaterze z plikiem `.update` sprawdzonym przy `init`: `applyOnQuit()` zwraca false.
- **Test:** `tests/audyt/AKT/AKT-1.test.ts`

### DOK-1 · medium · Zachłanne parowanie dokładne zabiera parę późniejszemu wpisowi – fałszywe „Portfel XTB?”

`src/shared/calc/dock.ts:273`

- **Co:** Wpisy idą po kolei według daty i każdy bierze najbliższą wolną operację (`exact` → `closest`). Wcześniejszy wpis może więc zabrać jedyną operację z okna późniejszego wpisu, a w jego własnym oknie zostaje druga wolna operacja. Nie jest szukane przypisanie, które sparowałoby oba wpisy, choć specyfikacja (każdy wpis i każda operacja najwyżej raz, okno −3 dni … +3 dni robocze) na nie pozwala. Późniejszy wpis dostaje wtedy „Portfel XTB?”, a operacja z banku zostaje jako „wpływ bez wpisu w ICTTJ”.
- **Scenariusz:** Budżet od 01.10.2026, dziś 23.10, plik mBanku do 22.10. Wpisy ICTTJ: A – pon. 12.10.2026, 500 zł, pula Bieżące; B – pt. 16.10.2026, 500 zł, pula Cele. W mBanku dwa wpływy z XTB po 500 zł: 09.10 i 14.10. Wynik (sprawdzony w vitest): A ← 14.10 (odległość 2 dni przed 3 dniami), B: stan „pending” z `wallet: true` (Portfel XTB), a 09.10 to „tx:” z `missingEntry` (brak wpisu w ICTTJ). Poprawne parowanie to A ← 09.10, B ← 14.10. Gdy użytkownik potwierdzi B na Portfelu XTB, powstaje druga operacja 500 zł: te same pieniądze liczą się dwa razy (wpływ 09.10 dokowany zwykłą kolejnością i operacja Portfela). Pula Cele wpisu B nigdy nie trafia do prawdziwych pieniędzy.
- **Weryfikacja:** `deliveries` paruje zachłannie: wpisy po kolei według daty, każdy bierze najbliższą wolną operację (`exact`/`closest`). Nie ma żadnego kroku, który szukałby przypisania dla wszystkich wpisów. T63 mówi tylko „najbliższa data, każda raz” i nie rozstrzyga konfliktu dwóch wpisów o tę samą operację. Ta sama decyzja wprost chce uniknąć liczenia wpływu dwa razy, a do tego tu dochodzi. Odtworzone: A bierze operację z 14.10, B dostaje „Portfel XTB?” (wallet: true), a 09.10 zostaje jako „tx:” z missingEntry. W oknie dokowania B nie da się wskazać innej operacji, a pominięcie B też nie pomaga (09.10 jest poza jego oknem).
- **Test:** `tests/audyt/DOK/DOK-1.test.ts`

### DOK-2 · medium · Dopłata do XTB zadokowana z wpisem usuniętym w ICTTJ znika z listy, a silnik dalej stosuje jej pulę

`src/shared/calc/dock.ts:341`

- **Co:** Po usunięciu wpisu w ICTTJ (`gone`) jego operacja wraca do `free` (linia 198), a pętla „zadokowane bez wpisu w migawce” pomija takie dokowanie (linia 321). Dla wypłaty to dobrze: ostatnia pętla pokazuje ją jako „tx:” z `entryGone` – do ponownego dokowania (T162, B21). Dla zwrotu (kwota < 0) ostatnia pętla robi `continue` (`t.amount <= 0`), więc operacja nie trafia na żadną listę. Rekord dokowania zostaje, a silnik dalej liczy pulę usuniętego wpisu. To ten sam błąd co B21, nienaprawiony dla dopłat.
- **Scenariusz:** Dopłata do konta maklerskiego 2 000 zł w mBanku (10.10.2026, trading −200000) zadokowana z wpisem ICTTJ „return” z pulą Podatek. Użytkownik usuwa ten wpis w ICTTJ (pomyłka w puli); migawka jest pełna (`entriesComplete`). `deliveries` nie zwraca dla tej operacji żadnej dostawy: nie ma jej w zadokowanych, w „do podziału” ani w pominiętych. `computeFleet` dalej daje zdarzenie z `tax: true`: 2 000 zł idzie z rezerwy PIT-38 albo osłon bez alarmu firewalla. Ta sama operacja bez dokowania daje czerwony alarm „firewall” (sprawdzone w vitest). Użytkownik nie ma gdzie zobaczyć ani wycofać tego dokowania.
- **Weryfikacja:** Usunięcie wpisu (`gone`) zwalnia operację do `free`, pętla `fromDocking` pomija takie dokowanie, a ostatnia pętla robi `continue` dla `t.amount <= 0`. Dopłata nie trafia więc na żadną listę. Rekord dokowania zostaje, a silnik dalej czyta `d.pool === 'tax'`: pieniądze idą z rezerwy podatkowej i nie ma alarmu firewalla. Edytor operacji odsyła do „Pulpit → Podział wpływu”, żeby cofnąć podział, ale panel tej operacji nie pokazuje. To luka w B21/T162, które obsłużono tylko dla wypłat; nie ma jej w znanych raportach. Gdy wpis istnieje albo migawka jest niepełna, to samo dokowanie jest na liście (`docked` / `fromDocking`).
- **Test:** `tests/audyt/DOK/DOK-2.test.ts`

### DOM-1 · medium · Wskazanie salda na start (albo wspólnego zakupu) przez jedną osobę spłaca dług innej osoby z jej jawnej zaliczki

`src/shared/calc/repayments.ts:151` · strefa „zawsze pytaj”

- **Co:** `withNamed` (repayments.ts:149–153) i `linkRepayments` (repayments.ts:216) liczą, czy operacja jest „wieloosobowa”, tylko z `repaymentShares`, które pomijają części z `inflowKind: 'advance' | 'income'`. Gdy poza nadawcą jest osoba z samą jawną zaliczką, zapis dostaje `coversOpening: true` bez `coversOpeningMembers`. Silnik czyta to tak, że wskazane jest saldo każdej osoby: `namesFor` (household.ts:355) daje dla jej części plan `named`, a `repay` (household.ts:526) bierze jej saldo na start. Jawna zaliczka spłaca więc dług wbrew D99 S4, a pytanie AP-4 („Spłać / zostaw”) znika. To samo robi `covers`, gdy wskazany zakup finansują obie osoby.
- **Scenariusz:** Rozliczenia od 01.10, „przypisuj od” = zawsze. Saldo na start: Tata ma oddać 200 zł, Mama 50 zł. Przelew Taty 500 zł, w nim linia Mamy 100 zł „zaliczka na przyszłość”. Import (albo szybki wpis, `linkRepayments`) albo zaznaczenie „saldo na start” Taty w edytorze (`withNamed`) zapisuje {covers: [], coversOpening: true}. Przed tym Mama ma oddać 50 zł, ma zaliczkę 100 zł i jest w `ledger.skipped`. Po nim ma oddać 0 zł, zaliczka 50 zł, `skipped` jest puste. Sprawdzone uruchomieniem. Tak samo dla zakupu 100 zł finansowanego po 50 zł przez Mamę i Tatę: Tata wskazuje ten zakup, a zaliczka Mamy spłaca jej 50 zł.
- **Weryfikacja:** `withNamed` i `linkRepayments` liczą „wieloosobowość” z `repaymentShares`, które pomijają jawną zaliczkę Mamy. Zapis dostaje więc `coversOpening: true` bez `coversOpeningMembers`. `namesFor`/`planOf` czytają to jako wskazanie salda każdej osoby i dają Mamie plan `named`, więc jej zaliczka spłaca jej saldo na start: 50 → 0 zł, zaliczka 100 → 50 zł, `skipped` pusty, wbrew D99 S4. Tak samo dzieje się ze wspólnym zakupem w `covers`. Odtworzone dla edytora, importu i zakupu. Obniżam do medium, bo scenariusz jest wąski, a suma pieniędzy się nie zmienia, zmienia się tylko podział dług/zaliczka.
- **Test:** `tests/audyt/DOM/DOM-1.test.ts`

### DOM-2 · medium · „Księga przed operacją” gubi rezerwacje na późniejsze zakupy (D94), więc pokazuje inny dług niż silnik

`src/shared/calc/fleet.ts:522`

- **Co:** `householdBefore` usuwa z listy wszystkie operacje po `t`, także zakupy, które wcześniejsza wpłata wskazała jako przyszłe. `futureLeft` i `reserveFuture` (household.ts:678–699) nie znajdują wtedy zakupu, rezerwacja nie powstaje i wcześniejsza wpłata spłaca stare zakupy zamiast trzymać zaliczkę. Stan „przed t” różni się od tego, co silnik naprawdę liczy przed `t`. Dla porównania `settleHousehold` z `until` zostawia rezerwacje (wątpliwość 7 – uznane za zamierzone). Z tej księgi korzystają edytor (`useLedgerBefore`: lista zakupów, „ma oddać”, `SurplusPanel` – `owed` do linii spłat), import i szybki wpis (`linkRepayments`) oraz „Spłać”.
- **Scenariusz:** „Przypisuj od” = zawsze. Zakup Mamy A 50 zł (02.10). Przelew Mamy 100 zł (05.10) wskazuje [F, A], F to zakup Mamy 80 zł z 20.10. Przelew Mamy 30 zł (10.10). Silnik tuż przed 10.10: Mama ma oddać 30 zł, A otwarte na 30 zł, zaliczka 80 zł. `householdBefore` dla przelewu z 10.10: ma oddać 0 zł, nic otwartego, zaliczka 0 zł. Edytor pisze „Mama nie ma zakupów do oddania”, import nie wiąże przelewu z A (`links` puste). A zostaje „częściowo oddane”, 30 zł czeka na przypisanie, a w panelu „Nadwyżka” dług Mamy liczy się jako 0 (linie spłaty 0 zł, cała część jako jawny przychód lub zaliczka). Sprawdzone uruchomieniem.
- **Weryfikacja:** `householdBefore` wycina z listy wszystkie operacje po `t`, także zakup F wskazany przez wcześniejszą wpłatę (D94). Wtedy `futureLeft` nie zna F, rezerwacja nie powstaje, a wpłata z 05.10 spłaca A w całości. Silnik do 09.10 daje: ma oddać 30 zł, A otwarte na 30 zł, zaliczka 80 zł. `householdBefore` daje 0/0/0, a `linkRepayments` nie wiąże wpłaty 30 zł z A. To nie duplikat wątpliwości 7 (dotyczy `until`, które rezerwację zostawia). Odtworzone.
- **Test:** `tests/audyt/DOM/DOM-2.test.ts`

### DOM-3 · medium · Zmiana „Rozliczenia od” na późniejszą datę potrąca dług osoby z jej zaliczką

`src/shared/calc/fleet.ts:544` · strefa „zawsze pytaj”

- **Co:** `rebaseOpenings` dla późniejszej daty bierze z księgi `owed` i `deposit` osoby, ale zapisuje tylko różnicę `net = deposit − owed` (fleet.ts:544, 552, 573): nowe saldo na start ma albo dług, albo zaliczkę. Od AF-16 / T354 osoba może mieć oba naraz (jawna zaliczka omija dług – D99 S4, rezerwacja D94), a schemat `memberOpening` trzyma oba pola. Przesunięcie daty spłaca więc po cichu dług z zaliczki. Należności maleją, depozyt maleje, osłony rosną zdarzeniem „h”, a pytanie AP-4 znika.
- **Scenariusz:** Start budżetu 01.10. Zakup Mamy 50 zł (05.10). Wpłata Mamy 100 zł „zaliczka na przyszłość” (10.10). Na 31.10 Mama ma oddać 50 zł, ma zaliczkę 100 zł i jest w `skipped`. Zmiana „Rozliczenia od” na 01.11: `rebaseOpenings` daje {owed: 0, deposit: 5000}. Po zmianie Mama „rozliczona, zaliczka 50 zł”, `skipped` puste. Sprawdzone uruchomieniem.
- **Weryfikacja:** `rebaseOpenings` dla późniejszej daty zapisuje tylko netto `deposit − owed`. Tymczasem schemat `memberOpening` i `begin()` trzymają oba pola, a od T354/AF-16 osoba może mieć dług i zaliczkę naraz. T132 („saldo w dniu przed nią”) powstało, zanim takie współistnienie było możliwe. Odtworzone: Mama {owed 50, deposit 100} po zmianie na 01.11 ma {0, 50}, czyli dług spłacony po cichu z zaliczki. Zniknięcie pytania AP-4 samo w sobie wynika z nowego startu sald (`clearSkipped`), błędem jest zmiana kwot.
- **Test:** `tests/audyt/DOM/DOM-3.test.ts`

### FOL-1 · medium · „Zachowaj kopię” / „Scal” i przywrócenie wersji nadpisują plik, choć wersja nie trafiła do historii

`src/main/datastore/store.ts:2224`

- **Co:** `history.snapshot` przy błędzie zapisu `.history` nie rzuca – zwraca null. `resolveOne` nie sprawdza wyniku `keepAside` (2224–2225) i od razu nadpisuje oryginał przez `writeState`. Tak samo `putVersion` (2412), `putSettings` (2384) i `keepDuplicate` (1598). Usunięcie (`removeRecord`, B112) i `discardCopy` w tej samej sytuacji odmawiają. Tutaj odrzucona wersja ginie bez śladu (oryginał jest nadpisany, więc nie trafia nawet do Kosza), a okno i tak mówi „odrzucona wersja jest w historii wpisu” albo „Poprzednia wersja jest w historii”.
- **Scenariusz:** Konflikt operacji: oryginał ma edycję z komputera B, obok leży kopia `-PC`. Folder `.history/transactions/<id>/` przez chwilę nie przyjmuje nowego pliku: krok 'create' w `writeFileAtomic` jest próbowany tylko raz, więc wystarczy chwilowy EPERM/EBUSY od OneDrive albo antywirusa. Użytkownik klika „Zachowaj kopię”. `snapshot` zwraca null (zostaje tylko wpis w logu), `writeState` nadpisuje plik oryginału treścią kopii, kopia idzie do Kosza. Wersji komputera B nie ma wtedy ani w historii, ani w Koszu, a toast mówi „odrzucona wersja jest w historii wpisu (i w Koszu)”. Tak samo przy „Przywróć” w Historii: bieżąca wersja (także fi.json) zostaje nadpisana bez kopii w historii.
- **Weryfikacja:** W `resolveOne` dla „Zachowaj kopię” i „Scal” wynik `keepAside` jest pomijany (linie 2224–2225), więc `writeState` nadpisuje oryginał także wtedy, gdy `snapshot` zwrócił null. Usunięcie (B112, T249) i `discardCopy` w tej samej sytuacji odmawiają. Test robi z `.history/transactions` plik (ten sam sposób co test B112). `resolveConflict(copy)` przechodzi bez błędu, w pliku jest treść kopii, a wersji oryginału nie ma ani w historii, ani w Koszu (do Kosza idzie tylko kopia). Toast mimo to mówi „odrzucona wersja jest w historii wpisu”. `putVersion`/`putSettings` (przywracanie) mają tę samą lukę.
- **Test:** `tests/audyt/FOL/FOL-1.test.ts`

### ICT-1 · medium · Nieaktualna migawka ICTTJ traktowana jak pełna – dokowania nowszych wpisów pokazane jako „wpis usunięty”

`src/mobile/ictj/copy.ts:223`

- **Co:** Migawka, która nie pochodzi z bieżącego odczytu, zachowuje `complete: true` i status 'ok'. Dotyczy to kopii telefonu wczytanej przy starcie (`phoneIctj.ts:136-137`), ostatniego odczytu na telefonie (kolejny co 2 min, a dane budżetu co 30 s), ostatniej dobrej migawki po nieudanym odczycie na telefonie (copy.ts:223) i na komputerze (source.ts:289). `deliveries.ts:79` bierze z niej `entriesComplete`, więc `gone()` w `calc/dock.ts:183` uznaje brak wpisu w starej migawce za usunięcie w ICTTJ. Narusza to zasadę B21: brak wpisu, którego FI jeszcze nie przeczytało, nie oznacza jego usunięcia.
- **Scenariusz:** Użytkownik wypłaca 1 000 zł w ICTTJ na komputerze (nowy wpis W), importuje CSV i dokuje W na komputerze, więc powstaje dokowanie z `ictjEntryId = W`. Telefon jest otwarty i ma odczyt ICTTJ sprzed 1,5 min. Synchronizacja co 30 s pobiera dokowanie, ale kopia ICTTJ odświeża się dopiero za 2 min, a offline albo po pobraniu w tle wcale. W tym czasie wpływ z XTB wraca do „Do zadokowania” ze znacznikiem „wpis usunięty – podziel ponownie”. Gdy użytkownik podzieli go ponownie na telefonie, `dockingOf` (`actions.ts:50`, `kept = null`) nadpisze dokowanie bez `ictjEntryId`, `entryDate` i `pool`. Na komputerze wpis W zostaje wtedy bez dokowania i para wraca do zadokowania.
- **Weryfikacja:** Migawka z pamięci telefonu (`IctjCopy.load`) i ostatnia dobra po nieudanym odczycie (copy.ts:223) mają nadal `status: 'ok'` i `complete: true`, więc `deliveriesOfLists` ustawia `entriesComplete`, a `gone()` w dock.ts oznacza dokowanie wpisu nowszego niż ta migawka jako `entryGone` („wpis usunięty – podziel ponownie”). `dockingOf` (actions.ts:50) przy ponownym podziale zapisuje wtedy dokowanie bez `ictjEntryId` i puli. T603/D122 zgadzają się na dokowanie z ostatniej migawki, ale nie na uznawanie nieprzeczytanych wpisów za usunięte (T162: tylko gdy wypłaty dały się odczytać). Nie znalazłem tego w znanych raportach.
- **Test:** `tests/audyt/ICT/ICT-1.test.ts`

### IMP-1 · medium · Wiersz zrzutu bez odczytanej kwoty znika bez śladu, a jego dzień liczy się jako pokazany w całości i pusty

`src/shared/import/screen/layout.ts:338`

- **Co:** `readScreen` traktuje każdą linię bez kwoty jako nagłówek dnia (`if (!r.amount) … header = r.date.date; continue`), więc nigdy nie daje wiersza z `amount: null`. Typ `ScreenRow.amount` („null when no amount could be read”) i T817 („bez kwoty – `notTakenDays`”) zakładają, że taki wiersz trafia na listę jako niewzięty. Skoro go tam nie ma, `screenFile` nie wpisuje jego dnia do `notTakenDays`. Wtedy `coverageOf` uznaje ten dzień (leżący między pierwszym a ostatnim dniem zrzutu) za „pokazany w całości, pusty”, a do tego data zgubionego wiersza staje się nagłówkiem dla następnych wierszy bez własnej daty.
- **Scenariusz:** Zrzut listy mBanku z 1.12–6.12. Na 3.12 jest wiersz „Kawiarnia 12,00 PLN”, ale rozpoznanie nie odczytało kwoty. Ta operacja jest już w budżecie z pliku CSV mBanku. Wiersz nie pojawia się na liście do sprawdzenia, a 3.12 liczy się jako dzień pokryty i pusty. Wiersz zrzutu „Kawiarnia 12,00” z 5.12 (inny zakup) łączy się miarą B5 (±3 dni, ta sama kwota, podobna nazwa) z operacją z 3.12 (`formatPairs` w `planImport`). Plan daje mu status „known”, więc zakup z 5.12 nie zostaje zaimportowany i użytkownik nie dostaje żadnego sygnału.
- **Weryfikacja:** Właściwe miejsce to `readScreen` w layout.ts:338 (plik ma 365 linii, nie 426). Linia z datą i nazwą, ale bez odczytanej kwoty, idzie na `header` i nie trafia na listę. Zasadę „linia bez kwoty z datą – nagłówek dnia” zapisuje wprost T782, ale była pisana pod nagłówki XTB. W mBanku każdy wiersz ma własną datę, więc w praktyce wiersz po prostu znika bez śladu. To przeczy D118 (2), czyli liście do poprawienia, i założeniu T817, że dni między pierwszym a ostatnim są pokazane w całości. Test od początku do końca: CSV mBanku z kawiarnią 3.12, zrzut 1–6.12 z kwotą 3.12 źle odczytaną jako „-l2,0O”. Wynik: `coverageOf` daje 3.12 = pokryty, a kawiarnia z 5.12 (inny zakup) dostaje w `planImport` status 'known' z operacją z 3.12, więc nie zostaje zaimportowana.
- **Test:** `tests/audyt/IMP/IMP-1.test.ts`

### IMR-1 · medium · Scalenie duplikatu gubi „prezent” i cel wpłaty domownika z kopii

`src/shared/import/copies.ts:162` · strefa „zawsze pytaj”

- **Co:** Gdy zostająca operacja nie ma decyzji (`decision(out) == null`), `takeUserData` przepisuje z kopii całą decyzję (rodzaj, kategoria, `refundable`, `memberId`, `advance`, `splits`, `covers`…), ale pomija pola `gift`, `inflowKind` i `share` rekordu. Zakup domownika oznaczony jako jego prezent (D83, `t.gift` czyta `partsOf`) staje się zwykłym zakupem do oddania, a wpłata z `inflowKind: 'income' | 'advance'` – domyślną spłatą długu. `conflicting` daje tu false (`mine == null`), więc taka grupa jest domyślnie zaznaczona w panelu duplikatów i tak samo usuwa ją naprawa importu (`withoutCopy` → `takeUserData`).
- **Scenariusz:** Szybki wpis „Kino” −40 zł bez kategorii. Osobno zaimportowany wiersz banku z decyzją: wydatek „Rozrywka”, finansuje Anna, prezent (`gift: true`). Panel duplikatów: para 'manual' (ta sama kwota, podobna nazwa), nie konflikt, zaznaczona → „Scal zaznaczone”. Zostaje wpis ręczny z `refundable: true`, `memberId: Anna`, bez `gift` → w rozliczeniach Anna ma oddać 40 zł, choć wcześniej nikt nic nie był winien. Tak samo kopia na innym koncie (AF-9) usuwana domyślnie przy imporcie, gdy operacja tutaj nie ma kategorii.
- **Weryfikacja:** `takeUserData` przy `decision(out) == null` przepisuje z kopii rodzaj, kategorię, `refundable`, `memberId`, `advance` i `covers`, ale nie `gift`, a `partsOf` czyta `t.gift`. Test pokazuje, że wpis „Kino” bez kategorii i kopia z banku z prezentem Anny dają w panelu grupę 'manual' bez konfliktu i bez `ask`, czyli domyślnie zaznaczoną. Po scaleniu zostaje `refundable: true` i `memberId: Anna` bez `gift`, więc powstaje fałszywy dług. Utrata `inflowKind` jest praktycznie nieosiągalna, bo wpływ z banku bez decyzji dostaje kind 'income', który już jest decyzją. Dlatego obniżam wagę do medium.
- **Test:** `tests/audyt/IMR/IMR-1.test.ts`

### IMR-2 · medium · `decision()` nie widzi prezentu, zaliczki ani celu wpłaty – inna decyzja pieniędzy to nie konflikt

`src/shared/import/copies.ts:36` · strefa „zawsze pytaj”

- **Co:** Tekst decyzji porównywany przez `conflicting` składa się z rodzaju, kategorii, linii, `refundable`, domownika, konta, pożyczki i celu. Brakuje w nim `t.gift` (i `gift` linii), `t.advance` oraz `t.inflowKind`, choć `proposalSig` i `sameChoice` w `reconcile.ts` traktują je jako część decyzji (`g`, `a`, `in:`). Kopia, która mówi o pieniądzach domownika co innego niż zostająca, nie jest więc oznaczana „inna decyzja w kopii”: grupa jest domyślnie zaznaczona (panel, `RowCopy.remove`), kopia znika, a jej decyzja przepada po cichu.
- **Scenariusz:** Ten sam wiersz banku zaimportowany na dwóch komputerach przed synchronizacją (grupa same-row). Na komputerze 1 wpłata od Anny dostała `inflowKind: 'income'` (jej niezależny przychód), na komputerze 2 zostało 'repay' plus notatka. `userContent` wybiera wersję z notatką, a `conflicting` daje false (tekst decyzji ten sam). Domyślne scalenie zostawia 'repay' – wpłata spłaca dług Anny, zamiast być jej przychodem. Tak samo prezent kontra zakup do oddania przy tym samym domowniku.
- **Weryfikacja:** Tekst `decision()` nie zawiera `t.inflowKind`, `t.gift` ani `t.advance` na poziomie operacji, choć dla linii wpływu uwzględnia `advance`, a `sameChoice` i `proposalSig` (T668) traktują cel wpłaty i prezent jako inną decyzję. Test na dwóch grupach same-row daje `conflict: false`: wpłata Anny 'income' kontra spłata z notatką oraz prezent kontra zakup do oddania. W obu przypadkach zostaje wersja z notatką, a decyzja kopii przepada po cichu. Nic w D77, T321 ani T333 nie mówi, że to zamierzone.
- **Test:** `tests/audyt/IMR/IMR-2.test.ts`

### IMR-3 · medium · Usunięta kopia zabiera tagi i oczekiwany zwrot (`awaitReturn`)

`src/shared/import/copies.ts:189`

- **Co:** `takeUserData` przenosi z kopii notatkę, dziennik, godzinę, kontener, cel, pożyczkę i kwotę w walucie, ale pomija `tags` (F17, np. tag ulgi podatkowej) i `awaitReturn` (F34, zwrot w drodze, czytany przez `calc/returns.ts`). `userContent` też ich nie liczy, więc zostać może wersja bez nich. Panel duplikatów (`mergeDuplicates`) i naprawa importu (`withoutCopy`) usuwają wtedy kopię razem z tymi danymi.
- **Scenariusz:** Wiersz zaimportowany na dwóch komputerach (same-row). Na komputerze A: kategoria i „czekam na zwrot 200 zł do 10.01” (`awaitReturn`) oraz tag „#ulga-internet”. Na komputerze B: kategoria i notatka. `userContent` daje B = 2, A = 1, więc zostaje B, a A jest usuwana. Po scaleniu znika zwrot w drodze (lista zwrotów i meldunek go nie pokazują, wpływ zwrotu nie zostanie dopasowany) oraz tag w zestawieniu tagów i ulg. To samo przy usunięciu kopii z innego konta w imporcie (AF-9).
- **Weryfikacja:** Ani `takeUserData`, ani `userContent` nie uwzględniają `tags` (F17) ani `awaitReturn` (F34). Kwotę w walucie dopisano tu jawnie (AP-48), a tych pól nie, więc to przeoczenie, nie decyzja. Test: dwie wersje wiersza (same-row) z tą samą kategorią, bez konfliktu; zostaje wersja z notatką. Scalona operacja nie ma `awaitReturn` ani tagu `ulga-internet`.
- **Test:** `tests/audyt/IMR/IMR-3.test.ts`

### PLN-1 · medium · Salda kont naprzód liczą dwa razy ratę pożyczki wpisaną z wyprzedzeniem

`src/shared/calc/ahead.ts:55`

- **Co:** `accountsAhead` bierze pozycje Radaru (raty i spłaty pożyczek z `LoanState.left`) oraz osobno operacje z datą po dziś (`accountAmounts`). `forEachLoanOperation` (loans.ts:120) liczy tylko operacje do dziś, więc rata, której operacja jest już wpisana naprzód, zostaje w `left`, a Radar nie ma dla pożyczek odpowiednika `planned` (T398 rozwiązał to tylko dla kontenerów, T282 dla boi). Ta sama rata trafia do prognozy konta dwa razy, a ostrzeżenie o braku środków i podpowiedź „przenieś z konta…” są fałszywe. To samo dotyczy płatności z kontenera pożyczki i oczekiwanej spłaty pożyczki udzielonej.
- **Scenariusz:** Dziś 22.12.2026, mBank 1 500 zł. Pożyczka wzięta z ratami po 1 000 zł 05.01 i 05.02.2027. Użytkownik wpisuje z wyprzedzeniem ratę z 05.01 (operacja `loan` z `loanId`, data 2027-01-05). `accountsAhead` daje ruchy: 05.01 −1 000 zł „Rata: Kredyt”, 05.01 −1 000 zł „operacja z późniejszą datą”, 05.02 −1 000 zł. Wynik: `short` = 500 zł na 05.01, choć po racie na koncie zostaje 500 zł. Sprawdzone skryptem na kodzie z main.
- **Weryfikacja:** `forEachLoanOperation` pomija operacje z datą po dziś, więc rata wpisana naprzód zostaje w `LoanState.left`. `radar()` robi z niej pozycję „Rata: …” z kontem pożyczki, a `accountsAhead` dodaje jeszcze samą operację. Dla pożyczek nie ma odpowiednika `planned` (T398 dotyczy tylko kontenerów, a `plannedDues` pomija kontenery z `loanId`). Test pokazuje −2 000 zł 05.01 zamiast −1 000 zł i niedobór już 05.01 zamiast 05.02. Wpisu w znanych raportach nie ma.
- **Test:** `tests/audyt/PLN/PLN-1.test.ts`

### SCH-1 · medium · AMOUNT_FIELDS pomija trzy pola kwot w groszach (loot.envelopes.*, priceIgnored, repaid)

`src/shared/merge.ts:627`

- **Co:** Lista `AMOUNT_FIELDS` nie ma `loot.envelopes.*` (zapas kopert planu miesiąca), `priceIgnored` (kontener) ani `repaid` (operacja, dawny zapis), choć schemat trzyma je w groszach (`grosze`). `isAmountPath` zwraca dla nich false, więc `formatValue` i `displayValue` pokazują surowe grosze bez „zł” i z pominięciem ukrycia kwot (Ctrl+Shift+4). Dzieje się tak w Historii, w oknie „Zmiany z drugiego komputera” i na karcie konfliktu. Reguła z `.claude/rules/silnik.md` każe dopisywać takie pola do tej listy. Sprawdziłem to tymczasowym testem: `isAmountPath(['loot','envelopes',X]) === false` i wartość wyświetla się jako „7000”.
- **Scenariusz:** Plan miesiąca: w podziale nadwyżki koperta „Jedzenie” zatrzymuje 50,00 zł na następny miesiąc, a na drugim komputerze zmieniono to na 70,00 zł. Okno zmian pokazuje „Podział nadwyżki – zapas kopert na następny miesiąc – Jedzenie: 5000 → 7000”, a obok w tej samej karcie „bufor płynności: 100,00 zł”. Przy ukrytych kwotach liczby 5000 i 7000 są nadal widoczne. Tak samo kontener, przy którym kliknięto „nie” dla nowej ceny 49,99 zł: Historia pokazuje „Nowa cena pominięta: 4999”. Użytkownik wybiera wersję na podstawie kwoty pokazanej 100 razy za dużej.
- **Weryfikacja:** Schemat trzyma `loot.envelopes` (records.ts:397), `priceIgnored` (records.ts:296) i `repaid` (records.ts:201) w groszach, a `AMOUNT_FIELDS` (merge.ts:627) ma tylko `envelopes.*`, `loot.goals.*` itd., więc dla tych trzech pól `pathIn` zwraca false. Etykiety tych pól są w merge.ts (l. 240, 339, 533), a żadna decyzja ich nie wyłącza. Reguła z silnik.md każe takie pola dopisywać, a cargo/actions.ts sam traktuje `priceIgnored` jak kwotę. Test `diffRecords` → `readableChanges` → `formatValue` z maską kwot pokazuje „7000” zamiast „••• zł”.
- **Test:** `tests/audyt/SCH/SCH-1.test.ts`

### SCH-2 · medium · Nauczona reguła importu z długą nazwą z banku znika po cichu przy zapisie fi.json

`src/shared/schema/budget.ts:347`

- **Co:** Schemat reguły (`importRuleSchema`) przyjmuje najwyżej 200 znaków w `label` (l. 347) i `match` (l. 321). Te pola dostają jednak nazwę kontrahenta z banku (`bankRowSchema.counterparty` do 300 znaków; CSV innego banku bez kolumny kontrahenta bierze opis przycięty do 300) i klucz `brandOf` z liter tej nazwy, bez przycinania (`rememberCategory`, `upsertRules`, `reconcile.ts` – `label: g.label`). `rules` to `lenientList` (l. 475): regułę niezgodną ze schematem odrzuca bez słowa, a proces główny parsuje `SCHEMAS.fi` przed każdym zapisem (`writeSettings`). Reguła nie trafia więc na dysk, a okno po odpowiedzi zapisu też ją traci. Sprawdziłem tymczasowym testem: reguła z `label` o długości 250 znaków po `settingsFileSchema.parse` znika z listy (3 → 2).
- **Scenariusz:** Import CSV innego banku bez kolumny kontrahenta: kontrahentem operacji staje się opis o długości około 250 znaków. Użytkownik w Operacjach klika „Zapamiętaj” kategorię i widzi toast „Zapamiętano: … Kolejne importy skategoryzują go same.” Przy zapisie `fi.json` proces główny odrzuca regułę (`label` > 200), więc następny import znów proponuje tę grupę bez kategorii. „Zapamiętaj” w imporcie (`buildImport` – `upsertRules`) gubi regułę tak samo. To łamie zasadę „Nic po cichu”.
- **Weryfikacja:** CSV innego banku bez kolumny kontrahenta daje `counterparty` = opis przycięty do 300 znaków (csv.ts:247). `rememberCategory`, `rememberBrands` i `upsertRules` przepisują `label`/`match` bez przycinania, choć ścieżki reguł z warunkami i słów przycinają do 200 (rules.ts:369–371, conditions.ts:96–100). `importRuleSchema` ma `label`/`match` `.max(200)` w `lenientList`, a `DataStore.writeSettings` parsuje `SCHEMAS.fi` przed zapisem, więc reguła znika bez komunikatu, a okno przyjmuje zwrócony stan (`adoptSaved`). Test od `parseMappedCsv` przez `ruleTargetOf` i `upsertRule` do `settingsFileSchema.parse` pokazuje, że reguła ginie. W znanych raportach i decyzjach nie ma tego problemu.
- **Test:** `tests/audyt/SCH/SCH-2.test.ts`

### STO-1 · medium · Ekrany nie przeliczają stanu budżetu po „Pomiń wpis” / „przywróć” wpisu ICTTJ

`src/renderer/store/fleet.ts:172`

- **Co:** `useEngineParts` liczy pary wypłat bez podziału (`pendingPairsFor`) i podatek sprzed startu (`preStartTaxFor`) z `fi.settings.ictj.skipped`. Jego `useMemo` zależy jednak tylko od `parts` (w `KEY_SETTINGS` nie ma `ictj`), `snap` i `today`, więc sama zmiana listy pominiętych nie zmienia klucza i `useFleet` oddaje stary `FleetState`. W tym samym czasie `fleetNow()` (powiadomienia, szybki wpis) i `useDeliveries` (zależy od `skipped`) liczą już nową wersję – to samo pojęcie wychodzi w dwóch miejscach różnie.
- **Scenariusz:** Wpis ICTTJ z puli „Cele” na 500 zł jest sparowany z wpływem `trading`, ale bez podziału, więc silnik liczy 500 zł do celów. Użytkownik klika „Pomiń wpis” w oknie podziału (`skipDelivery` zmienia tylko `settings.ictj.skipped`). Lista dostaw pokazuje „pominięty”, a toast mówi, że wpływ zostaje w budżecie zwykłą kolejnością podziału. Pulpit (bufor, fundusz, cele, „Na dziś zostało”) dalej liczy jednak te 500 zł do celów. Trwa to aż do następnej edycji rekordu, zmiany w folderze ICTTJ albo północy. Szybki wpis i powiadomienia w tej chwili podają już inne kwoty. To samo dzieje się przy „przywróć” (`skipEntry(id, false)`) i przy „Cofnij” w toaście.
- **Weryfikacja:** `skipEntry` zmienia tylko `settings.ictj.skipped`. `shareSettings`/`adoptSaved` po zapisie zostawiają te same obiekty części z `KEY_SETTINGS`, więc `partsOf` w `useEngineParts` się nie zmienia. `useMemo` z zależnościami [parts, snap, today] nie liczy więc od nowa `pendingPairsFor`/`preStartTaxFor` i `useFleet` oddaje stary stan, a `fleetOf` w `fleetNow()` (klucz liczony za każdym razem) liczy już nowy. Test na prostym zastępczym dyspozytorze hooków React: ekran po „Pomiń wpis” ma [taxHold 500 zł, osłony 8640 zł, toDock 1/300 zł], `fleetNow` [800 zł, 8340 zł, 0, 0]. Kontrola: po zmianie rekordu ekran wyrównuje się z `fleetNow`, czyli harness działa poprawnie. W znanych raportach tego nie ma.
- **Test:** `tests/audyt/STO/STO-1.test.ts`

### TEL-1 · medium · Usunięcie operacji banku na komputerze nieznane telefonowi – „Dodaj ze zrzutu” na telefonie przywraca ją (T39)

`src/mobile/host/host.ts:497`

- **Co:** Telefon usuwa rekord magazynem komputera: `removeRecord` odkłada ostatnią wersję do `.history/` i tylko dzięki temu import nie przywraca usuniętej operacji banku. Komentarz w store.ts:1983 zakłada, że ta historia jest „na każdym komputerze” (B44). Tymczasem lustro telefonu nie wysyła ani nie pobiera `.history/` (`mirrored` w sync/engine.ts:50, T305). Wersja z usunięciem trafia więc tylko do IndexedDB telefonu, a `historyDeleted` na telefonie (host.ts:508) czyta wyłącznie lokalną historię. Ochrona T39 nie działa w żadną stronę: import na komputerze nie zna usunięć z telefonu, a „Dodaj ze zrzutu ekranu” na telefonie nie zna usunięć z komputera – i nie zgłasza tego jako `deletedUnread`.
- **Scenariusz:** Operacja z importu mBanku (np. −120,00 zł z `bank.key`) zostaje usunięta na telefonie w edytorze Operacji albo zmianą zbiorczą. Na OneDrive znika plik, ale wersja z powodem 'delete' zostaje w `.history` telefonu. Tydzień później na komputerze import pliku CSV z mBanku obejmującego ten dzień: `readDeletedBank` → `historyDeleted('transactions')` nie ma tego klucza, więc wiersz wraca jako nowa operacja. Wydatek znów liczy się do budżetu, a meldunek „Wróciły po usunięciu” go nie zgłasza. W drugą stronę: operacja usunięta na komputerze, potem zrzut ekranu z banku na telefonie – wiersz dostaje los 'created' zamiast 'deleted' („Usunięta wcześniej przez Ciebie – nie wróci”) i zostaje dodany ponownie.
- **Weryfikacja:** Główny scenariusz zgłoszenia jest fałszywy. `push()` wysyła wszystkie zmienione pliki lustra, a `.history/` też do nich należy (`synced` = cały `/fi`, `mirrored` filtruje tylko pobieranie). Próba pokazała, że po usunięciu na telefonie plik `.history/transactions/<id>/…_delete_….json` trafia na OneDrive, więc import na komputerze go widzi – to samo stwierdził przegląd 1.24.0 (D.md: „T39 działa między urządzeniami”). Potwierdza się tylko kierunek odwrotny: telefon nie pobiera `.history/`, więc `historyDeleted` na telefonie nie zna usunięć z komputera. „Dodaj ze zrzutu ekranu” (D118 (7): „zapis jak import”) i meldunek „Wróciły po usunięciu” na telefonie nie zatrzymują wiersza takiej operacji i nie zgłaszają `deletedUnread`. Waga obniżona do medium: dotyczy tylko zrzutu ekranu na telefonie, ale usunięty wydatek może wrócić do budżetu.
- **Test:** `tests/audyt/TEL/TEL-1.test.ts`

### TEL-2 · medium · Zmiany z synchronizacji w trakcie otwierania magazynu omijają okno

`src/mobile/host/host.ts:261`

- **Co:** `applyExternal` przekazuje zmianę magazynowi tylko wtedy, gdy `this.store` jest ustawiony. W `open()` pole jest przypisywane dopiero po `await store.open()` (linie 233–235). Synchronizacja startuje w `startPhone` (`startSync`) przed zamontowaniem okna, więc jej pobranie może trafić w czas `DataStore.open()`. `scanAll` najpierw listuje pliki, potem je czyta. Zapis z delty idzie wtedy prosto do lustra (`write()`), z pominięciem kolejki magazynu. Plik dodany po listowaniu nie trafia do magazynu, a plik zmieniony po odczycie zostaje w starej wersji. Telefon nie ma obserwatora ani pełnego odświeżania – `refresh([])` z `beat` niczego nie skanuje – więc okno zostaje nieaktualne, aż ta sama ścieżka zmieni się znowu albo aplikacja wystartuje od nowa.
- **Scenariusz:** Wieczorem na komputerze dopisano wydatek 250,00 zł, a rano iOS uruchamia aplikację od zera. Harmonogram: token, `checkOutside`, delta, pobranie, `apply([...2026-12-21_X.json])`. W tym samym czasie Shell robi `boot` → `loadCurrent` → `DataStore.open()`, które przy kilku tysiącach plików i parsowaniu zod trwa sekundy i ma już listę plików. Nowy plik ląduje w lustrze z pominięciem magazynu. Pulpit („Na dziś zostało”) i Operacje liczą bez tego wydatku, a pasek mówi „zsynchronizowano”. Zmiana tego rekordu na telefonie, także zapis w tle celów ICTTJ, kończy się kopią konfliktu `-zewnetrzna-` w Synchronizacji komputera.
- **Weryfikacja:** Między `new DataStore` a `this.store = store` w `PhoneHost.open()` `applyExternal` woła `write()` prosto do lustra, z pominięciem mutexu magazynu. To łamie T306 („zmiany z OneDrive trafiają do magazynu w jego kolejce”). Harmonogram startuje pierwszy przebieg od razu w `startSync` (`scheduler.start` → `syncNow`), równolegle do `boot()` → `loadCurrent` okna. Telefon nie ma obserwatora, a `refresh([])` niczego nie czyta. Test: pobranie wpada po odczycie pliku A. Nowy wydatek −250,00 zł nie trafia do magazynu, A zostaje przy −10,00 zł zamiast −20,00 zł, także po `beat()` i po kolejnym pobraniu innego pliku. Próba kontrolna z tym samym pobraniem po `open()` przechodzi.
- **Test:** `tests/audyt/TEL/TEL-2.test.ts`

### WAR-1 · medium · Zasięg minionych miesięcy pomija dług pożyczki zamkniętej później

`src/shared/calc/cushion.ts:130`

- **Co:** `cushionTrend` liczy dług dnia `date` przez `loanStates(loans, …, date)`, ale `stateOf` (`src/shared/calc/loans.ts:183`) uznaje pożyczkę z `closedAt` za zamkniętą (open = 0) bez względu na ten dzień. Po zamknięciu pożyczki wziętej zasięg wszystkich miesięcy, w których była otwarta, liczy się więc bez długu. To jest niezgodne z T388 („jak Mostek tego dnia”, dług pożyczek z tego dnia) i z majątkiem netto: `netWorth.ts:89` traktuje pożyczkę jako zamkniętą dopiero od dnia `closedAt` (T293).
- **Scenariusz:** Pożyczka wzięta 10 000 zł z 01.03.2026, do 31.05 spłacone 2 000 zł. Bufor 20 000 zł, fundusz 10 000 zł, średnie koszty 5 000 zł/mies. W dniu 31.05 Mostek pokazywał zasięg (30 000 − 8 000) / 5 000 = 4,4 mies. 10.09 użytkownik spłaca resztę i klika „Zamknij” (Radar, `closeLoan`). Od tej chwili Wywiad („Bufor i fundusz – 12 miesięcy”), debriefing, PDF i przegląd roczny pokazują dla maja zasięg 6,0 mies. (dług 0), a zmiany m/m przesuwają się wstecz. Krzywa majątku netto dla maja dalej odejmuje 8 000 zł. Sprawdzone: `debtOf(loanStates([pożyczka z closedAt 2026-09-10], [], [], '2026-05-31'))` = 0; ta sama pożyczka bez `closedAt` daje 1 000 000 gr.
- **Weryfikacja:** `stateOf` (loans.ts:183) zeruje `open`, gdy tylko pożyczka ma `closedAt`, a dnia `date` nie sprawdza. `cushionTrend` liczy więc dług minionych miesięcy jako 0 i dla 31.05 pokazuje zasięg 8,6 mies. zamiast 7,0. Narusza to T388 („jak Mostek tego dnia”) i różni się od `netWorth.ts`, który zgodnie z T293 uznaje pożyczkę za zamkniętą dopiero od dnia `closedAt`. Uwaga: to ten sam błąd co KRE-2 z tego samego przeglądu (tests/audyt/KRE/KRE-2.test.ts), więc przy scalaniu raportu jeden z nich to duplikat.
- **Test:** `tests/audyt/WAR/WAR-1.test.ts`

### WAR-2 · medium · Start budżetu: puste saldo Gotówki to 0 zł w kreatorze, a silnik dzieli całą historię konta

`src/shared/calc/start.ts:35`

- **Co:** `startMoney` liczy konto bez salda otwarcia z pustym polem jako 0 zł (T158: saldo gotówki w kreatorze – puste = 0 zł). `finishWizard` nie zapisuje jednak dla takiego konta salda otwarcia (`wizard/state.ts:384–389` bierze tylko wpisane pola). `computeFleet` (`fleet.ts:1470`, `movedBeforeStart`) wlicza więc do pieniędzy startu sumę wszystkich operacji konta bez salda otwarcia. Od T422 import zapisuje wypłaty z bankomatu jako przelew dwustronny mBank → Gotówka, więc konto Gotówka ma historię. Start dzieli wtedy pieniądze, których nie ma, a podgląd kreatora (krok 6) nie zgadza się z Pulpitem. Tak samo działa konto zarchiwizowane z historią: kreator go pomija, a silnik je liczy.
- **Scenariusz:** Folder z importem historii mBanku: wypłaty z bankomatu 500 zł (03.08.2026) i 400 zł (07.09.2026), import zapisał je jako przelewy na Gotówkę. Kreator 15.10: mBank 10 000 zł, Portfel XTB 0 zł, Gotówka puste („puste = 0 zł”). `startMoney` = 1 000 000 gr. Silnik: zdarzenie startu 1 090 000 gr, Gotówka 90 000 gr na liście kont. Bufor jest o 900 zł wyższy, niż pokazał kreator. Przy roku historii różnica to suma wszystkich wypłat z bankomatu, czyli tysiące złotych w buforze, zasięgu i „wolnym do decyzji”. Naprawi to dopiero ręczne potwierdzenie salda Gotówki, które daje korektę do wyjaśnienia. Sprawdzone testem w scratchpadzie (computeFleet i startMoney).
- **Weryfikacja:** Kreator pokazuje przy Gotówce „puste = 0 zł” (T51: konto bez salda otwarcia „0, gdy puste”; T158), a `startMoney` liczy je jako 0. `buildStart` nie zapisuje jednak salda otwarcia dla pustego pola. `computeFleet` (`movedBeforeStart`) wlicza więc do startu całą historię konta bez salda, czyli przelewy z bankomatu zapisane przez import (T422, `bothSides`). Test: kreator pokazuje 10 000 zł, a silnik daje `total` 10 900 zł, z czego Gotówka 900 zł. Żaden inny kod nie zapisuje salda 0 dla gotówki.
- **Test:** `tests/audyt/WAR/WAR-2.test.ts`

### DOK-3 · low · „Policzone” w dostawach tylko od startu budżetu, a silnik od salda otwarcia konta – dokowanie bez skutku

`src/shared/calc/dock.ts:179`

- **Co:** `counted` sprawdza tylko `budget.start`. Silnik pomija operacje sprzed salda otwarcia ich konta (`fleet.ts` `counts(t)` w pętli przebiegu): ich pieniądze są w saldzie otwarcia konta dołączonego po starcie. Lista dostaw pokazuje więc takie wpisy i operacje jako do podziału albo „Portfel XTB?”, choć dokowanie niczego nie zmienia. Wybrany podział (np. Cele) przepada po cichu, a toast mówi „Podzielono … zł”. To samo pojęcie (pieniądze w saldach otwarcia – B19) jest liczone inaczej w panelu Dokowanie i w silniku.
- **Scenariusz:** Start budżetu 01.10.2026, Portfel XTB z saldem otwarcia 1 000 zł na 20.11.2026 (konto dołącza po starcie). Wypłata ICTTJ z 03.11.2026, 1 000 zł, pula Cele, bez pary w mBanku; dziś 20.11, plik do 19.11. `deliveries` daje stan „pending” z `wallet: true`. Dokowanie tworzy operację na Portfelu XTB z 03.11 i dokowanie z pulą Cele, ale `computeFleet` nie ma zdarzenia tej operacji: cele zostają 0 zł, a stan „Zadokowane” (sprawdzone w vitest). Podobnie operacja trading 05.11 na koncie dołączonym 10.11 sparowana z wpisem z 04.11: panel pokazuje ją jako do podziału, a silnik ma `toDock.count = 0` i pula się nie liczy.
- **Weryfikacja:** `counted` w `deliveries` sprawdza tylko `o.start`, a `deliveriesOfLists` nie filtruje operacji według sald otwarcia. Silnik pomija operacje sprzed salda otwarcia ich konta (`countsOn`/`counts`, linia 1730). Według T106 konto dołączone po starcie jest obsługiwane, a pieniądze sprzed jego salda otwarcia są w tym saldzie. Odtworzone oba warianty. Pierwszy: wypłata na Portfel XTB z 03.11, saldo otwarcia z 20.11 – stan „pending” z wallet, a po dokowaniu z pulą Cele silnik nie ma zdarzenia tej operacji. Drugi: para z operacją z 05.11 na koncie dołączonym 10.11 – panel pokazuje ją do podziału, a `toDock.count = 0`. Przypadek rzadki, a pieniądze są i tak policzone w saldzie otwarcia, dlatego waga niska.
- **Test:** `tests/audyt/DOK/DOK-3.test.ts`

### DOM-4 · low · Import i szybki wpis dopasowują zakupy po linii, edytor po osobie – różne zakupy „oddane”

`src/shared/calc/repayments.ts:190`

- **Co:** `proposeCovers`, którego używa `linkRepayments` (import, szybki wpis, „Spłać”), dopasowuje każdą linię osobno (`repaymentShares`). Edytor (`moreSureCovers`, `RepaymentPicker`) sumuje części osoby (`repaymentSharesByMember`). Reguła w `.claude/rules/silnik.md` i T329 mówi „każda osoba wpłaty osobno (`repaymentSharesByMember`) – import i szybki wpis `linkRepayments`”. Osoba z dwiema liniami spłaty (np. po „Spłać” dwóch linii zaliczki albo przy linii nadawcy obok reszty kwoty) dostaje w imporcie inne wskazanie niż w edytorze. Kwota „ma oddać” się nie zmienia, zmienia się stan zakupów.
- **Scenariusz:** „Przypisuj od” = zawsze. Mama ma otwarte zakupy P 50 zł i P2 30 zł. Przelew Taty 100 zł z dwiema liniami spłaty Mamy: 30 zł i 20 zł. `linkRepayments` wiąże P2 (linia 30 zł), a 20 zł czeka na przypisanie. `moreSureCovers` w edytorze wiąże P (razem 50 zł). Sprawdzone uruchomieniem.
- **Weryfikacja:** `proposeCovers` (używane przez `linkRepayments`) dopasowuje każdą linię osobno, przez `repaymentShares`. `moreSureCovers` w edytorze sumuje części osoby (`repaymentSharesByMember`). Reguła w `.claude/rules/silnik.md` / T329 wymaga dopasowania po osobie także w imporcie. Odtworzone: przy dwóch liniach Mamy 30 + 20 zł import wiąże P2, a edytor P. Kwota „ma oddać” jest ta sama, różni się tylko stan zakupów. Dwie linie jednej osoby powstają m.in. po „Spłać” dwóch linii zaliczki.
- **Test:** `tests/audyt/DOM/DOM-4.test.ts`

### DOM-5 · low · Zwrot towaru domownika jako linia paragonu z ujemną sumą: silnik spłaca dług, a nie da się wskazać zakupu

`src/shared/calc/repayments.ts:106`

- **Co:** `repaymentShares` zwraca [] dla każdego wydatku z `t.amount <= 0`. Silnik (household.ts:763–780) traktuje jednak każdą dodatnią linię „finansuje domownik” jako zwrot towaru i spłaca nią dług. Przy jawnym przypisaniu pieniądze trafiają do „czeka na przypisanie”, a edytor tej operacji nie pokazuje wyboru zakupu (`RepaymentPicker` – brak części), import go nie dopasuje (`matchReturn`), a `waitingForPurchase` pomija ją w pętli wpłat. Zostaje tylko „Przypisz zwrot…” z listy `unassigned` przy zakupie. Ten sam warunek `t.amount > 0` ma `copies.ts:95`.
- **Scenariusz:** „Przypisuj od” = zawsze. Zakup Mamy P 50 zł w „Sklep”. Później paragon w tym samym sklepie na −80 zł: moja linia −100 zł i linia Mamy +20 zł (oddany jej towar). Księga: Mama `repaid` 20 zł, `unassigned` 20 zł, P dalej otwarty na 50 zł. `repaymentShares(R)` = [], więc w edytorze paragonu nie ma „Zwrot do zakupu Mama”, a import nie wiąże go z P. Sprawdzone uruchomieniem.
- **Weryfikacja:** Silnik (`partsOf` + gałąź `p.amount > 0` w `run`) traktuje dodatnią linię domownika w paragonie z ujemną sumą jako zwrot towaru i spłaca nią dług (do przypisania 20 zł). `repaymentShares` zwraca [] dla każdego wydatku z `t.amount <= 0`, więc edytor (gałąź `outgoing` → `PurchaseRepaid`), `moreSureCovers` i `linkRepayments` nie wskażą zakupu. Odtworzone. Zostaje tylko „Przypisz zwrot…” przy zakupie, a kwota długu jest poprawna, dlatego low.
- **Test:** `tests/audyt/DOM/DOM-5.test.ts`

### EKR-1 · low · Data importu w tytule rekordu liczona w UTC, nie w czasie warszawskim

`src/renderer/lib/recordTitle.ts:39`

- **Co:** Tytuł rekordu importu (historia wersji, Kosz, okno zmian z drugiego komputera) bierze dzień jako `s(r.at).slice(0, 10)`. Pole `at` partii importu to znacznik ISO w UTC (`isoDateTime`, `new Date().toISOString()`), więc import zrobiony po północy czasu polskiego dostaje dzień poprzedni. W tej samej funkcji wyszukiwania (linia 53) `savedAt` idzie już przez `localDay`, czyli to samo pojęcie liczy się w jednym miejscu na dwa sposoby. Narusza też zasadę AP-23: daty tylko przez `plDate` / `plDateTime`, w czasie komputera.
- **Scenariusz:** Import pliku z mBanku 1.01.2027 o 00:30 czasu warszawskiego: `at` = '2026-12-31T23:30:00.000Z'. Historia i Kosz pokazują „Import z banku 31.12.2026”, a ekran Importu (plDateTime) – 01.01.2027. Szukanie „2027-01-01” w usuniętych nie znajduje tego importu po dacie importu.
- **Weryfikacja:** Pole `at` paczki importu to `new Date().toISOString()` (import/state.ts:1664), czyli UTC, a `recordTitle` bierze z niego dzień przez `s(r.at).slice(0, 10)`. Ekran Importu (`RecentImports`, `plDateTime`) i ta sama funkcja szukania dla `savedAt` (`localDay`) liczą dzień w czasie komputera. Import o 00:30 1.01.2027 w Warszawie ma w historii i w Koszu tytuł „Import z banku 31.12.2026”, a szukanie „2027-01-01” go nie znajduje. Sprawa nie jest opisana w raportach ani w T412.
- **Test:** `tests/audyt/EKR/EKR-1.test.ts`

### EKR-2 · low · „Cofnij” archiwizacji i przeniesienia środków celu nadpisuje późniejsze zmiany

`src/renderer/features/starmap/actions.ts:77`

- **Co:** `archiveGoal` i `moveGoalMoney` (linia 90) w „Cofnij” zapisują cały rekord celu sprzed akcji (`() => ({ ...before, updatedAt })`) i nie sprawdzają, czy cel nadal jest taki, jakim zostawiła go akcja. Każda inna akcja z „Cofnij” w tym obszarze to sprawdza (`sameContentAs` / `asLeft`, zasada T418: „Cofnij” cofa tylko to, co się od tamtej pory nie zmieniło). Zmiana celu zrobiona w czasie, gdy toast jest jeszcze widoczny, przepada bez słowa. Dotyczy to też przeniesienia środków zapisanego w rekordzie celu.
- **Scenariusz:** Cel „Wakacje” zarchiwizowany ze środkami do bufora. W ciągu 6 s użytkownik zmienia jego notatkę albo kwotę docelową (albo z OneDrive przychodzi zmiana z drugiego komputera), potem klika „Cofnij” w toaście. Rekord wraca do stanu sprzed archiwizacji, nowa kwota docelowa i notatka znikają, a komunikatu „zmienione od tego czasu zostaje” nie ma.
- **Weryfikacja:** `archiveGoal` i `moveGoalMoney` w „Cofnij” zapisują cały `before` bez sprawdzenia `sameContentAs`/`asLeft`. Siostrzane `closeLoan` w radar/actions.ts i całe T501 sprawdzają, a reguła AP-22/T418 w ui.md obejmuje wszystkie „Cofnij”. T129 („Cofnij przywraca cel”) jest starsze niż T418. Notatki i kwoty celu zarchiwizowanego nie da się zmienić na Mapie, ale da się to zrobić inną drogą. Odtworzenie, przypadek 1: przeniesienie środków, potem „przywróć”, potem „Cofnij” – cel po cichu wraca do archiwum. Przypadek 2: archiwizacja, potem zmiana kwoty i notatki (zmiana z drugiego komputera albo synchronizacja celów ICTTJ), potem „Cofnij” – zmiany przepadają bez komunikatu `undoKept`. Nie ma tego w znanych raportach.
- **Test:** `tests/audyt/EKR/EKR-2.test.ts`

### EKS-1 · low · Kolejność wierszy eksportu zależy od kolejności rekordów w pamięci

`src/shared/export/budget.ts:77`

- **Co:** `operationsOfPeriod` sortuje po dacie, godzinie i `createdAt`, ale nie ma ostatniego rozstrzygnięcia po `id`. Lista Operacji (`compareOperations`, operationsView.ts:390-391) takie rozstrzygnięcie ma. Operacje z jednego importu mają ten sam `createdAt` (`opts.now` w reconcile.ts:2075) i zwykle nie mają godziny, więc ich kolejność w CSV, Excelu i numer „Nr operacji” w „Częściach” zależą od kolejności `Object.values` mapy rekordów. Ta kolejność zależy od wczytania folderu (komputer czy telefon) i od „Cofnij”, które dopisuje rekord na koniec (pułapka E1-1).
- **Scenariusz:** Import wyciągu daje 5 operacji z 2026-12-10 bez godziny, z tym samym `createdAt`. Użytkownik usuwa drugą i ją przywraca przez „Cofnij” – `listOf` dopisuje ją na koniec. Raporty → Eksport → „Operacje – CSV”: przywrócona operacja jest teraz piąta, a w poprzednim eksporcie i na liście (rosnąco po id) była druga. Te same dane wyeksportowane na drugim komputerze mogą dać inną kolejność i inne numery „Nr operacji”.
- **Weryfikacja:** `operationsOfPeriod` (budget.ts:77) sortuje po dacie, godzinie i `createdAt`, a ostatniego rozstrzygnięcia po `id` nie ma. Operacje z jednego importu mają ten sam `createdAt` (`opts.now`, reconcile.ts:2075) i `time: null`, więc stabilne sortowanie zostawia kolejność wejścia, czyli `listOf` = `Object.values` mapy. „Cofnij” dopisuje rekord na koniec mapy (data.ts:1249/1316, pułapka E1-1). `compareOperations` listy rozstrzyga po id, a podobną niestabilność W-F2 uznano za błąd i naprawiono. Ani spec, ani T425 nie przewidują kolejności zależnej od pamięci (T425 wymaga tylko zgodności „Nr operacji” w obrębie jednego eksportu, a tę kod zachowuje).
- **Test:** `tests/audyt/EKS/EKS-1.test.ts`

### EKS-2 · low · Linia reszty w „Częściach” ma innego właściciela niż w silniku

`src/shared/export/budget.ts:245`

- **Co:** Komentarz (budget.ts:183) mówi, że reszta nieobjęta liniami paragonu to linia „tak, jak liczy ją silnik (`partsOf`)”. Pole „Finansuje” tej linii liczone jest jednak inaczej. Przy wydatku `partsOf` daje reszcie `refundable`/`memberId` operacji (`own`), a eksport zawsze wpisuje ''. Przy wpływie `incomeShares` daje resztę `t.memberId` (albo `payerOf`) także wtedy, gdy któraś linia ma domownika, a eksport wpisuje „od: …” tylko wtedy, gdy żadna linia domownika nie ma. Arkusz „Części” przeczy więc wierszowi „Operacje” tego samego eksportu, który liczy przez `financersText`/`incomeShares`.
- **Scenariusz:** Wydatek 100 zł z `refundable: true`, `memberId: Ania`, z linią paragonu 60 zł (plik poprawiony ręcznie, linie nie sumują się do kwoty). `partsOf` liczy resztę 40 zł jako finansowaną przez Anię, „Operacje” → „Finansuje: ja, Ania”. W „Częściach” linia „2 z 2” (40 zł) ma pustą kolumnę „Finansuje”, więc suma tego, co sfinansowała Ania, z arkusza wychodzi o 40 zł mniejsza niż w silniku i w „Sfinansowane przez domowników”.
- **Weryfikacja:** T425 i komentarz (budget.ts:183) każą liczyć linię reszty „jak `partsOf`”, ale budget.ts:245 wpisuje '' dla wydatku (`partsOf` daje resztę refundable/memberId operacji) i '' dla wpływu, gdy któraś linia ma domownika (`incomeShares` daje resztę `t.memberId`). Przypadek wpływu nie wymaga ręcznej edycji pliku: to zwykła wpłata za kilku domowników (D102, `writeSurplus` – nadwyżka nadawcy to reszta kwoty, `payerId` = `t.memberId` w szybkim wpisie, edytorze i imporcie). Test: „Operacje” pokazuje „od: Bartek, Ania”, a w „Częściach” 200 zł Ani ma pustą kolumnę „Finansuje”. Gałąź wydatku też odtworzona, ale tylko dla pliku poprawionego ręcznie.
- **Test:** `tests/audyt/EKS/EKS-2.test.ts`

### FOL-4 · low · Przywrócenie wersji z historii pomija sprawdzenie formatu – wersja nowszej aplikacji wraca ze stemplem starszej

`src/main/datastore/store.ts:2395`

- **Co:** `putVersion` (i `putSettings`, 2378) sprawdza wersję wprost schematem `SCHEMAS[kind]` z `...stampNow()`: `schemaVersion` jest nadpisywany na SCHEMA_VERSION, bez `migrateRaw` i bez `SchemaTooNewError`. Wersja odłożona w `.history` przez nowszą aplikację (schemaVersion > SCHEMA_VERSION) zostaje zapisana jako rekord obecnego formatu. `repairSettings` takie wersje pomija (`parseRecordObject`), więc oba miejsca robią to samo różnie. Narusza to zasadę, że wpis nowszej wersji jest tylko do odczytu.
- **Scenariusz:** Załóżmy przyszłe podbicie SCHEMA_VERSION do 2. Komputer B (nowa wersja) zapisuje edycje, a w `.history` są wersje z `schemaVersion: 2`. Na komputerze A (stara wersja) użytkownik otwiera Historię i przywraca taką wersję. Zapisuje się rekord z treścią v2 i `schemaVersion: 1`. B czyta go jako v1 i przepuszcza przez krok migracji 1→2 drugi raz, co zniekształca pola. Dziś (SCHEMA_VERSION = 1, same zmiany addytywne) błąd jest uśpiony.
- **Weryfikacja:** `putVersion` sprawdza wersję z historii schematem `SCHEMAS[kind]` z `...stampNow()`, więc `schemaVersion` zostaje nadpisany bez `migrateRaw` i bez `SchemaTooNewError`. Odczyt kopii zapasowej (`restore.ts`, `parseRecordText` → `tooNew`) i `repairSettings` (`parseRecordObject`) takie wersje odrzucają. Test podkłada w `.history` wersję z `schemaVersion: SCHEMA_VERSION+1`. `historyRestore` ją zapisuje: plik dostaje treść nowszej wersji i `schemaVersion: 1`, choć wpis nowszego formatu ma być tylko do odczytu. Dziś błąd jest uśpiony (SCHEMA_VERSION = 1, zmiany tylko addytywne).
- **Test:** `tests/audyt/FOL/FOL-4.test.ts`

### ICT-2 · low · Chwilowy błąd folderu albo journal.json kończy się stanem „to nie folder ICTTJ”, a dobra migawka przepada

`src/main/ictj/reader.ts:165`

- **Co:** `readIctjFolder` każdy wynik `DataStore.inspect` inny niż 'missing' i 'ictj' zamienia na status 'not-ictj' z tekstem „brak pliku journal.json”. Dotyczy to też 'unavailable' (stat korzenia pada inaczej niż ENOENT – B53) oraz sytuacji, w której `ictjJournalIn` połyka błąd stat dziennika (EBUSY, UNKNOWN, chwilowe ENOENT przy podmianie pliku przez OneDrive) i `inspect` zwraca 'other'. `IctjSource.refresh` (source.ts:288) zachowuje ostatnią dobrą migawkę tylko przy statusie 'error', więc publikuje pustą. Telefon w tej samej sytuacji zostawia ostatnią dobrą migawkę z powodem (copy.ts:223), a reguła czytnika mówi, że nieudany odczyt ją zachowuje.
- **Scenariusz:** Folder ICTTJ jest na dysku sieciowym albo na OneDrive. ICTTJ na innym komputerze zmienia ustawienia i OneDrive podmienia journal.json, albo stat korzenia chwilowo zwraca EBUSY/UNKNOWN. Odczyt co 30 s trafia na tę chwilę i dostaje status 'not-ictj' z pustą listą wpisów. Ustawienia pokazują wtedy „to nie folder ICTTJ”, Pulpit pokazuje komunikat, że folder nie ma danych ICTTJ, a silnik traci `pendingPairs` i mapę podatku sprzed startu (`preStartTaxFor` dostaje pustą listę), więc warstwy i „Na dziś zostało” zmieniają się do następnego udanego odczytu.
- **Weryfikacja:** `readIctjFolder` zamienia każdy wynik `inspect` inny niż 'missing' i 'ictj' na 'not-ictj'. Dotyczy to stanu 'unavailable' (stat korzenia pada inaczej niż ENOENT – B53) i 'other' (`ictjJournalIn` połyka np. EBUSY ze stat journal.json). `IctjSource.refresh` zachowuje dobrą migawkę tylko przy 'error', więc publikuje pustą – wbrew regule „tylko ENOENT = pusto, nieudany odczyt zostawia ostatnią dobrą migawkę” i inaczej niż telefon. Skutek trwa do następnego odczytu, najwyżej ok. 30 s: brak `pendingPairs` i mylący komunikat. Synchronizacja celów ma blokadę na status 'ok', więc nic nie archiwizuje.
- **Test:** `tests/audyt/ICT/ICT-2.test.ts`

### IMP-2 · low · Audyt reguł stosuje zarchiwizowaną kategorię reguły, której import już nie stosuje

`src/shared/import/audit.ts:79`

- **Co:** Import (`classifyRow`) bierze kategorię reguły przez `usable(rule.categoryId)`. Gdy kategoria jest zarchiwizowana, nie stosuje jej i prosi o nową (N86). Audyt (`withRule`) przepisuje `rule.categoryId` bez sprawdzenia archiwum. Te same reguły liczą się więc w dwóch miejscach różnie: operacje przeniesione przez użytkownika do nowej kategorii wychodzą w audycie jako „niespójne”, a „Zastosuj do historii” (`applyRuleToHistory`) przenosi je z powrotem do kategorii zarchiwizowanej.
- **Scenariusz:** Reguła „Żabka” → kategoria „Jedzenie”. Użytkownik archiwizuje „Jedzenie” i przenosi zakupy w Żabce do „Spożywcze”. Import kolejnych wierszy Żabki nie daje kategorii i prosi o nową. Audyt reguł pokazuje wszystkie te operacje jako niespójne (zawyżony licznik `inconsistentCount`), a „Zastosuj do historii (N)” zapisuje im zarchiwizowaną kategorię „Jedzenie”.
- **Weryfikacja:** `feedAudit` i `withRule` w audit.ts nie dostają kategorii i przepisują `rule.categoryId` bez sprawdzenia archiwum. Tymczasem `classifyRow` (N86, T232) i podpowiedź wpisu ręcznego (T-manual) zarchiwizowanej kategorii reguły nie nadają. Test to pokazuje: import daje regule kategorię null, a audyt wpisuje obie operacje przeniesione ręcznie do „Spożywcze” do `differ` z `after.categoryId` = kategoria zarchiwizowana. Zawyża to licznik „niespójne”, a „Zastosuj do historii” zapisałby im usuniętą kategorię. Interfejs dopisuje „(zarchiwizowana)” tylko przy opisie reguły i przycisku nie blokuje.
- **Test:** `tests/audyt/IMP/IMP-2.test.ts`

### KOP-1 · low · Kopie dzienne, tygodniowe i ręczne datowane w strefie systemu, nie w Warszawie

`src/main/datastore/backup.ts:103`

- **Co:** `runBackups` (backup.ts:103) bierze dzień kopii i tydzień ISO z `DateTime.fromJSDate(now)` bez strefy, czyli w strefie systemu (luxon nie ma nigdzie ustawionego `Settings.defaultZone`). Tak samo `datedBackup` (backup.ts:143) nazywa kopie ręczne i sprzed importu. Reszta aplikacji liczy dzień z `warsawNow()`: nazwa eksportu ZIP (komentarz w index.ts:1186 mówi wprost „data warszawska, jak kopie dzienne”), wiek kopii w Ustawieniach (`backupAge`) i etykieta folderu w `unpackBackup` (restore.ts:115, Europe/Warsaw). To samo pojęcie – dzień kopii – jest więc liczone w dwóch strefach.
- **Scenariusz:** Laptop ma strefę UTC (wyjazd albo maszyna wirtualna odbioru), kopia z 22.12 powstała o 10:00. 23.12 o 00:30 czasu warszawskiego (22.12, 23:30 UTC) cogodzinne sprawdzenie widzi `daily/2026-12-22.zip` i nie robi kopii za 23.12 aż do 01:00 czasu warszawskiego. W tej samej chwili eksport ZIP dostaje nazwę `Financial-Intel-2026-12-23.zip`. Przy strefie UTC−5 granica „raz dziennie” i granica tygodnia ISO kopii tygodniowej przesuwają się o 6 h względem dnia warszawskiego. Danych to nie gubi, ale nazwa kopii nie odpowiada dniowi warszawskiemu, który pokazuje aplikacja.
- **Weryfikacja:** `runBackups` (backup.ts:103) i `datedBackup` (backup.ts:143) biorą dzień z `DateTime.fromJSDate(now)` bez strefy, a nigdzie nie ma `Settings.defaultZone`, więc liczą w strefie systemu. Tymczasem komentarz przy eksporcie ZIP (index.ts:1187: „The Warsaw date, as the daily backups…”), T254 i zgłoszenie N33 zakładają, że kopie dzienne mają datę warszawską. To nie duplikat znanej uwagi z postep.md („raz dziennie” ostrzeżenia o kopiach w UTC dotyczy `noticeStaleBackups`, to inny kod). Test ze strefą UTC dla 2026-12-22T23:30Z (w Warszawie 23.12, 00:30) dostaje daily/2026-12-22.zip zamiast 2026-12-23.zip. Danych to nie gubi, przesuwa się tylko nazwa i granica dnia lub tygodnia, gdy strefa komputera nie jest warszawska – stąd waga low.
- **Test:** `tests/audyt/KOP/KOP-1.test.ts`

### KRE-1 · low · Zasięg po resztce miesiąca: rata zapłacona, a dług nadal cały

`src/shared/calc/course.ts:497`

- **Co:** Resztka miesiąca w `course()` płaci raty pożyczek wziętych z tego miesiąca i zaległe: `flowNow.out` z bufora, `cargo` z budżetu miesiąca. `rangeRest` liczy jednak zasięg z całym `input.debt` (`rangeMonths(shields, hull, costs, input.debt)`), a nie z długiem po tych ratach (`debtAt(input.month)`). Rata liczy się więc dwa razy: raz zmniejsza bufor, a drugi raz zostaje w długu. Zasięg pierwszego miesiąca kursu (`debtAt(month)`) i Pulpit po zapłacie raty pokazują co innego.
- **Scenariusz:** Dziś 05.12. Bufor 10 000 zł, fundusz 6 000 zł, średnie koszty 3 000 zł. Pożyczka wzięta: 4 000 zł do spłaty w ratach 2 000 zł (20.12 i 20.01), spłacanych operacją pożyczki. rangeNow = (16 000 − 4 000) / 3 000 = 4,0. Resztka miesiąca płaci ratę 2 000 zł z bufora, więc dług spada do 2 000 zł i zasięg powinien zostać 4,0. Kurs daje rangeRest = (14 000 − 4 000) / 3 000 = 3,33, a Symulator (Course.tsx) pokazuje wiersz „Zasięg po resztce miesiąca” z gorszą wartością. Rata ze stałej opłaty, płacona z budżetu miesiąca (dług 1 000 zł): 5,0 zamiast 5,33. Sprawdzone przebiegiem `course()` na tym wejściu.
- **Weryfikacja:** `course()` w resztce miesiąca pobiera z bufora raty pożyczek wziętych z tego miesiąca i zaległe (`flowNow.out`/`cargo`), a `rangeRest` liczy z całym `input.debt`. Silnik po zapłacie zmniejsza dług (`flowsByLoan` → `open`), a pierwszy miesiąc kursu używa `debtAt(month)`. Komentarz w linii 475 mówi wprost, że rata zapłacona „leaves `debt`”, więc to przeoczenie z R2 (T486), nie zamierzona reguła. Test pokazuje 3,33 zamiast 4,0. Obniżam do low: `rangeRest` czyta tylko warunkowy wiersz Symulatora „Zasięg po resztce miesiąca” (Course.tsx). Kurs, miesiące i prognoza liczą poprawnie.
- **Test:** `tests/audyt/KRE/KRE-1.test.ts`

### KRE-2 · low · Pożyczka zamknięta później liczy się jak zamknięta także w przeszłości

`src/shared/calc/loans.ts:183` · duplikat WAR-1 (ta sama przyczyna w `stateOf`)

- **Co:** `stateOf` uznaje pożyczkę za zamkniętą przy samym `loan.closedAt != null` i nie patrzy na `today`, choć `loanStates` przyjmuje dzień z przeszłości. Zasięg na koniec miesięcy (`cushion.ts:130`, T388 – „jak Pulpit tego dnia”) i przebieg silnika na dzień z przeszłości (`engineAt`) liczą więc dług pożyczki zamkniętej dopiero później jako 0. Majątek netto (`netWorth.ts:89`, T293) bierze zamknięcie dopiero od dnia `closedAt` – to samo pojęcie ma dwie reguły.
- **Scenariusz:** Kredyt 12 000 zł wzięty 20.12.2025, 12 rat po 1 000 zł (10. dnia każdego miesiąca 2026), spłacanych na czas. Po ostatniej racie użytkownik zamyka pożyczkę 15.12.2026. Wywiad → „Bufor i fundusz – 12 miesięcy”: zasięg na koniec czerwca 2026 jest liczony z długiem 0 zamiast 6 000 zł. Przed zamknięciem ten sam wiersz pokazywał niższy zasięg, więc historia zasięgu i zmiany m/m zmieniają się wstecz. Majątek netto dla 30.06.2026 dalej odejmuje 6 000 zł długu. Sprawdzone: `debtOf(loanStates([zamknięta], [], [], '2026-06-30'))` = 0, dla tej samej niezamkniętej pożyczki – pełny dług.
- **Weryfikacja:** `stateOf` przy `closedAt != null` daje `open = 0` bez względu na `today`. `cushionTrend` (ścieżka z logu, T388: „dług pożyczek tego dnia”, „jak Mostek tego dnia”) liczy więc zasięg na koniec czerwca bez długu pożyczki zamkniętej dopiero 15.12. Majątek netto (T293) zeruje ją dopiero od dnia `closedAt`. Zamknięcie („spłacona albo umorzona” – `closeLoan`) zmienia więc wstecz historię zasięgu i zmiany m/m. Nie ma tego w znanych raportach. Test: 14,64 zamiast 13,21. Low: dotyczy tylko historii zasięgu, a stan teraz jest poprawny.
- **Test:** `tests/audyt/KRE/KRE-2.test.ts`

### PLN-2 · low · „Podstawowy przydział” w planie miesiąca nie przycina limitu koperty do zera, w przeciwieństwie do silnika

`src/shared/calc/plan.ts:504`

- **Co:** `salarySplit` sumuje `limit` i `extra` (zapas i pokrycia) dla wszystkich kopert codziennych bez przycięcia każdej koperty do ≥ 0. Silnik (`limitOf` w fleet.ts:1813) i debriefing (plan.ts:776) liczą `max(0, limit + extra)` osobno dla każdej koperty. Gdy pokrycie zabrało z koperty więcej, niż wynosi jej obecny limit (limit obniżony albo usunięty po pokryciu), ekran planu pokazuje mniejszy przydział dzienny niż ten, który liczy silnik (może wyjść nawet poniżej zera).
- **Scenariusz:** Grudzień 2026: Jedzenie (codzienna) 1 500 zł, Rozrywka (codzienna) 600 zł, Prezenty (planowa) 100 zł. 10.12 „Pokryj z koperty”: 300 zł z Jedzenia na Prezenty. Potem limit Jedzenia obniżony do 200 zł. Silnik: pula dzienna 0 + 600 = 600 zł, `base` 19,35 zł dziennie. `salarySplit`: (200 − 300) + 600 = 500 zł, „Podstawowy przydział: 16,12 zł dziennie”. Sprawdzone skryptem (`computeFleet` i `salarySplit`).
- **Weryfikacja:** `salarySplit` sumuje `limit` i `extra` wszystkich kopert codziennych bez `max(0, …)` dla każdej koperty. Silnik (`limitOf` w fleet.ts) i debriefing przycinają każdą kopertę do zera, a komentarz `dailyBase` mówi „as the engine”. `setEnvelope` nie broni przed obniżeniem limitu poniżej zrobionego pokrycia. Test: silnik `daily.base` = 1 935 gr, plan miesiąca 1 612 gr.
- **Test:** `tests/audyt/PLN/PLN-2.test.ts`

### POW-1 · low · Wieczorne przypomnienie po północy przychodzi rano tego samego dnia

`src/shared/notify.ts:48`

- **Co:** `eveningAt` i porównanie `o.time >= eveningAt(...)` w `dueNotices` (linia 137) liczą godzinę wieczornego przypomnienia jako godzinę tej samej doby kalendarzowej. Kiedy wynik wypada po północy, przypomnienie robi się zaległe od tej godziny przez cały dzień. Tak jest, gdy `eveningTime` jest po północy poza ciszą nocną, albo gdy cisza zaczyna się po północy i „minuta przed nią” to np. 00:29. Wtedy przypomnienie przychodzi tuż po północy albo rano i dotyczy dnia, który dopiero się zaczął. Ta sama wartość trafia do planu telefonu (`notifyPlan.ts:109`).
- **Scenariusz:** Cisza nocna 00:30–07:00, `eveningTime` = '01:00' (w ciszy). `eveningAt` zwraca '00:29'. O 07:05 okno sprawdza powiadomienia: '07:05' >= '00:29', dzień nie jest zamknięty, więc przychodzi „Wieczorne dopisanie – Dziś nic jeszcze nie dopisano” rano. Telefon planuje je codziennie na 00:29. To samo bez ciszy w środku: `eveningTime` '00:30', cisza 01:00–07:00 – przypomnienie zaległe od 00:30 przez cały dzień.
- **Weryfikacja:** `eveningAt` (notify.ts:48) zakłada, że cisza nocna zaczyna się wieczorem: test w operations-fixes.test.ts obejmuje tylko start ciszy najpóźniej o północy (00:00 → 23:59). Cisza zaczynająca się po północy jest dozwolona (zod `clockTime`, punkt US.9 „cisza 01:00–06:00”), a godziny wieczornej nic nie ogranicza. Przy ciszy 00:30–07:00 i godzinie 01:00 wynik to 00:29. Wtedy `o.time >= eveningAt` w dueNotices jest prawdą przez cały dzień, a wstrzymanie do odprawy (BRIEFING_HOLD_UNTIL 09:00) przesuwa przypomnienie z 00:29 na poranek. Na komputerze przychodzi więc rano razem z odprawą („Dziś nic jeszcze nie dopisano”). Przy godzinie 00:30 i ciszy 01:00–07:00 jest zaległe od rana, a telefon planuje przypomnienie dnia D na 00:29 tego dnia. Nie ma tego w znanych raportach.
- **Test:** `tests/audyt/POW/POW-1.test.ts`

### RAP-2 · low · Porównanie miesiąca liczy w bieżącym miesiącu operacje z datą po dziś

`src/shared/calc/drill.ts:269`

- **Co:** `monthComparison` woła `spendingByMonth` na pełnej liście operacji, bez `upToDay`/`monthToDate`. `ComparisonPanel` (Drill.tsx:320) przekazuje `useRecordList('transactions')` bez obcięcia, a w wyborze miesiąca jest też miesiąc bieżący. Narusza to regułę AP-36/T421/T654 (miesiąc w toku liczony do dziś, późniejsze operacje są „zaplanowane” i liczą się osobno). Na tej samej zakładce „Wydatki w czasie” (SpendingTab.tsx:46) liczy ten sam miesiąc przez `upToDay`, więc dwie tabele pokazują dla tej samej kategorii różne kwoty.
- **Scenariusz:** Dziś 10.12. Wpisany z góry wydatek 1 500 zł w kategorii Dom z datą 28.12. Na zakładce Wydatki wybieram w „Porównanie” miesiąc grudzień. Wiersz Dom pokazuje kwotę z tymi 1 500 zł i czerwone ▲ ponad średnią (`isOver`). Tabela „Wydatki w czasie” obok pokazuje grudzień bez nich.
- **Weryfikacja:** `ComparisonPanel` (Drill.tsx:320) woła `monthComparison` na pełnej liście operacji, a `spendingByMonth` nie ma ograniczenia do dziś. Obok „Wydatki w czasie” (SpendingTab.tsx:46) liczy ten sam miesiąc przez `upToDay`, zgodnie z T421/T654 i regułą „nowe zestawienie miesiąca w toku tak samo”. Odtworzone przez render panelu: Dom to 900 zł do dziś przy średniej 1 000 zł, ale wydatek z 28.12 daje `data-over=true`. Wagę obniżam: to tylko analiza, bez wpływu na silnik. Domyślnie panel pokazuje ostatni pełny miesiąc, a miesiąc w toku trzeba wybrać (albo budżet zaczął się w tym miesiącu). Numer linii w znalezisku jest błędny – funkcja jest w drill.ts:106.
- **Test:** `tests/audyt/RAP/RAP-2.test.ts`

### RAP-3 · low · „Plan czy impuls” liczy w bieżącym miesiącu zakupy z datą po dziś

`src/shared/calc/intel.ts:287`

- **Co:** `logAccuracy` dobiera operacje tylko po `monthOf(t.date)`, bez ograniczenia do dnia budżetu. W tym samym panelu `logEntries` liczy tylko do `today`, a reguła T421 mówi, że miesiąc w toku liczy się do dziś. Zakup wpisany z góry z oznaczeniem plan/impuls już teraz trafia do liczników bieżącego miesiąca.
- **Scenariusz:** Dziś 05.12. Wpisany z góry zakup 800 zł z datą 20.12, oznaczony „impuls” (albo bez oznaczenia, ponad próg). W Wywiadzie, w „Plan czy impuls”, grudzień już ma 1 impuls na 800 zł (albo +1 „bez oznaczenia”). Lista zapisów z dziennika obok tego zakupu nie zawiera.
- **Weryfikacja:** `logAccuracy` (intel.ts:282–300) dobiera operacje tylko po `monthOf(t.date)`. `LogTab` (i debriefing w `ReportsPage.tsx:237`) podaje pełną listę, a `logEntries` w tym samym panelu kończy na `today`. Narusza to T421: miesiąc w toku liczy się do dziś. Odtworzone przez render `LogTab`: zakup z 20.12 oznaczony „impuls” daje w grudniu „1 · 800,00”, zakup z 22.12 bez oznaczenia daje „bez oznaczenia” = 1, a wpisów dziennika obok nie ma.
- **Test:** `tests/audyt/RAP/RAP-3.test.ts`

### STO-2 · low · Wybór „ich wersja” albo „Usuń też tutaj” w trakcie zapisu tego rekordu nie trafia na dysk

`src/renderer/store/data.ts:488`

- **Co:** `resolveRemoteMany` (linie 478–494) i `resolveSettings` (529–535) przy wyborze 'theirs' tylko podmieniają albo usuwają rekord w pamięci i wołają `forget(key)`, bez podbicia `versions`. Na dysk wybór idzie tylko przy `savedAfter`, a ten znacznik `runSave` / `runSaveMany` ustawia wyłącznie wtedy, gdy zapis skończy się, zanim użytkownik zdecyduje. Gdy decyzja zapada, zanim skończy się zapis w locie, ten zapis wraca z tą samą wersją. `applySaved` bierze go wtedy za najnowszy i wstawia do pamięci moją wersję (`stampInPlace` się nie zgadza, więc przez `reactive`). Pozycji już nie ma, więc nikt tego nie poprawia (luka B48 przy odwrotnej kolejności).
- **Scenariusz:** Użytkownik zmienia notatkę operacji. Jej saveRecord czeka w kolejce main za odświeżeniem dużego folderu na OneDrive, a to odświeżenie właśnie przyniosło usunięcie tej operacji z laptopa, więc okno pyta. Użytkownik od razu wybiera „Usuń też tutaj”: rekord znika z pamięci, ale `savedAfter` nie jest ustawione, więc `api.deleteRecord` nie idzie. Chwilę później main kończy zapis: `writeRecord` przy `removedOutside` bez przeniesienia zakłada plik od nowa, a zmiana 'local' z tego zapisu wstawia operację z powrotem do okna. Operacja usunięta na laptopie wraca na obu komputerach i znowu liczy się w saldach. Wariant aktualizacji: wersja z laptopa wybrana przez użytkownika zostaje nadpisana moją (zostaje tylko w historii), a moja wersja dodatkowo trafia do historii jako 'discarded'.
- **Weryfikacja:** Druga połowa B48, której poprawka nie obejmuje: `savedAfter` ustawia tylko zapis zakończony przed decyzją. Przy decyzji 'theirs' podjętej w trakcie zapisu `resolveRemoteMany` robi `forget` bez podbicia `versions` i nie woła ani `deleteRecord`, ani zapisu. Po odpowiedzi zapisu `pendingFor` już nic nie znajduje, a `applySaved` uznaje odpowiedź za najnowszą i wstawia moją wersję (wariant aktualizacji). Przy usunięciu main (`writeRecord` po odświeżeniu, które usunęło plik z pamięci) zakłada plik od nowa, a nikt go nie usuwa; zmiana 'local' wstawia rekord z powrotem. Test z ręcznie wstrzymanym `saveRecord` odtwarza oba warianty: brak `deleteRecord` oraz notatka 'moja' zamiast 'z laptopa'. Waga niska: potrzebny wolny zapis w main, a skutek w main sprawdziłem tylko czytając kod (zgodnie z opisem B48).
- **Test:** `tests/audyt/STO/STO-2.test.ts`

### TEL-3 · low · Nieczytelny fi.json na telefonie: okno na zawsze w „Wczytywanie folderu…”

`src/mobile/host/host.ts:467`

- **Co:** `loadCurrent` na telefonie zwraca `{ ok: true, snapshot: await this.open() }`, więc wyjątek z `DataStore.open()` przechodzi do okna. `applySettingsState` rzuca `SettingsFileError` dla uszkodzonego, nieczytelnego albo 'too-new' fi.json. `boot()` w rendererze go nie łapie (Shell: `void boot()`), więc `phase` zostaje 'boot'. Komputer w tym samym stanie zwraca `{ ok: false, … }` z komunikatem i drogą naprawy (index.ts:900–920). Na telefonie warunek `phase === 'boot'` stoi przed zakładkami, więc nie da się nawet wejść w „Telefon” (stan synchronizacji, Wyloguj, Inny folder).
- **Scenariusz:** Komputer z nowszą wersją aplikacji zapisuje fi.json, którego starszy schemat na telefonie nie przyjmuje – AltStore aktualizuje telefon ręcznie, więc ten bywa w tyle. Telefon pobiera plik, `open()` rzuca `SettingsFileError`, a każdy ekran, także Więcej → Telefon, pokazuje tylko „Wczytywanie folderu…” bez powodu i bez wyjścia. Gdy komputer naprawi plik, `applyExternal` widzi `store === null`, więc okno i tak nie wczytuje folderu ponownie – pomaga tylko zabicie aplikacji.
- **Weryfikacja:** `loadCurrent` na telefonie zwraca `{ ok: true, snapshot: await this.open() }`, a `DataStore.open()` → `applySettingsState` rzuca `SettingsFileError`. Okno dostaje więc odrzucenie, a nie `{ ok: false, … }` jak komputer (`index.ts` 900–920). `boot()` w Shell to `void boot()` bez obsługi błędu i nie ma globalnego `unhandledrejection`, więc `phase` zostaje 'boot', a ekran pokazuje tylko „Wczytywanie folderu…” i nie da się wejść w zakładki. Test z fi.json nowszego formatu, którego schemat telefonu nie przyjmuje, dostaje odrzucenie „Nie można wczytać fi.json…”. Waga low, bo taki plik zdarza się rzadko (zmiany są addytywne, `looseObject`).
- **Test:** `tests/audyt/TEL/TEL-3.test.ts`

### TSY-1 · low · Przeniesienia z folderu przemianowanego stosowane przed usunięciami liczonymi po starych ścieżkach

`src/mobile/sync/engine.ts:704`

- **Co:** W `pullAll` lista `removals` (z `byId.get(id)` i `removedPrefixes`, linie 637–650) oraz przeniesienia ze zmiany nazwy folderu (linie 629–635) liczone są po ścieżkach sprzed przeniesienia. Przeniesienia wykonują się jednak najpierw (linie 704–717). Potem `dropRemote(staraŚcieżka)` nie znajduje już wpisu, a plik zostaje w lustrze pod nową ścieżką. Do tego przeniesienia z folderu idą do `moves` przed przeniesieniami pojedynczych plików: gdy plik w tej samej delcie przeniesiono gdzie indziej, wygrywa ścieżka z folderu, a druga para jest pomijana (`moveEntry` bez wpisu, bez aktualizacji `byId`).
- **Scenariusz:** Lustro ma `transactions/2026/X.json` (id_f). Na OneDrive w jednym odstępie synchronizacji ktoś zmienia nazwę folderu `2026` (np. przez OneDrive w przeglądarce) i usuwa X.json. Delta: folder z nową nazwą + id_f deleted → removals = {`transactions/2026/X.json`}, moves = [[…/2026/X.json, …/<nowa>/X.json]]. Przeniesienie wykonuje się pierwsze, `dropRemote` starej ścieżki nic nie robi → usunięty plik zostaje na telefonie pod nową ścieżką, aż do pełnej listy (do 24 h). Wariant: plik w tej samej delcie przeniesiony do innego folderu → zostają dwa wpisy z tym samym `meta.id` (stary pod nową nazwą folderu i nowy z pobrania). Pełna lista nie usuwa starego, bo id_f jest w `seen`. Kopia znika dopiero, gdy id_f zniknie z OneDrive.
- **Weryfikacja:** Kod robi dokładnie to, co opisano. `moves` z folderu i `removals` liczy się po starych ścieżkach, a przeniesienia wykonują się pierwsze. `dropRemote` przy braku wpisu kończy się na `if (!e) return`, a `moveEntry` przy braku źródła nic nie robi i nie zmienia `byId`. Obie sytuacje odtworzone na FakeDrive: plik usunięty zostaje pod nową nazwą folderu, plik przeniesiony daje dwa wpisy z tym samym id. Sprawdziłem też, że pełna lista po dobie bliźniaka nie usuwa. Waga zostaje niska, bo komputer FI nie zmienia nazw folderów lat (potrzebna ręczna zmiana na OneDrive), a w znanych raportach tego nie ma.
- **Test:** `tests/audyt/TSY/TSY-1.test.ts`

### ZWR-3 · low · Nazwa tagu w podsumowaniu i podpowiedziach zależy od kolejności plików

`src/shared/calc/tags.ts:178`

- **Co:** `tagSummaries` (l. 178) i `knownTags` (l. 201) biorą `label` z pierwszej operacji na liście wejścia, nie z najwcześniejszej daty. `lastTag` (l. 216) przy tym samym dniu i tej samej chwili bierze pierwszą na liście. Lista z `listOf` jest w kolejności wczytania, a „Cofnij” i OneDrive dopisują rekord na koniec (E1-1). Ta sama historia daje więc inną pisownię tagu na karcie wyprawy, w podpowiedziach i w szybkim wpisie na dwóch komputerach albo po „Cofnij”. To łamie zasadę silnika, że kolejność list wejścia nie zmienia wyniku.
- **Scenariusz:** Operacje z tagiem „Wakacje” (01.07) i „wakacje chorwacja”… prościej: „Wakacje” 01.07 i „wakacje” 02.07, ten sam `tagKey`. Na komputerze 1 plik z 01.07 wczytany pierwszy – karta tagu „Wakacje”. Na komputerze 2, albo po usunięciu operacji z 01.07 i „Cofnij” (trafia na koniec listy) – karta i podpowiedzi pokazują „wakacje”. Kwoty te same, zmienia się tylko nazwa.
- **Weryfikacja:** tagSummaries i knownTags biorą pisownię tagu z pierwszej operacji na liście wejścia. Ekrany podają listOf(map) bez sortowania (features/tags/state.ts), a „Cofnij” i OneDrive dopisują rekord na koniec (pułapka E1-1). To łamie zasadę silnika „kolejność list wejścia nie zmienia wyniku” oraz opis TagSummary.label („as written first”, T291: „zostaje pierwsza pisownia”). Test pokazuje: [01.07 „Wakacje”, 02.07 „wakacje”] daje „Wakacje”, a odwrócona lista daje „wakacje”. Skutek dotyczy tylko nazwy na ekranie; kwoty są te same.
- **Test:** `tests/audyt/ZWR/ZWR-3.test.ts`
