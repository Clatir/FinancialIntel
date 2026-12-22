# Testy własności silnika i niestabilne testy – raport (21.12.2026)

Gałąź `claude/wlasnosci-niestabilne-fi`. Zakres: testy własności silnika pieniędzy (fast-check 5.0.1) i usunięcie
przyczyn niestabilnych testów. Silnika pieniędzy nie zmieniano – znalezione błędy mają testy `it.fails` (CI zielone);
poprawka usuwa `.fails` i filtr `// excluded until bug … is fixed` w teście własności.

## 1. Testy własności (`tests/unit/wlasnosci/`)

9 plików, 188 własności i przykładów + 5 `it.fails`, razem ok. 5–10 s. Generatory: `arb-fleet.ts` (cały folder rekordów
przez schematy zod), `arb-household.ts`, `arb-plan.ts`. Niezmienniki wyprowadzone ze specyfikacji, decyzji D/T
i `.claude/rules/silnik.md`, nie z kodu.

**Pułapka fast-check 5 (T853):** `fc.assert` zawsze zwraca Promise – bez `await` błąd własności to tylko
„Unhandled Rejection”, a test jest zielony. Każdy test: `it('…', async () => { await fc.assert(…) })`; predykat nie zwraca
`expect(...)`; import `import * as fc from 'fast-check'` (brak domyślnego eksportu). Każdy plik sprawdzony celowym
zepsuciem jednej własności (test pada).

| Plik | Niezmienniki (źródło) |
| --- | --- |
| `fleet.test.ts` | `layersSum === total` wobec wyroczni ze specyfikacji (saldo otwarcia + operacje, każda strona przelewu na swoim koncie i dniu – spec „Pieniądze…”, F10), także dla każdego dnia od startu i przy paragonie niezbilansowanym; suma ruchów osłon i kadłuba w logu = ich stan (T388–T389); determinizm (dwa obliczenia, kopia głęboka, `now` jako Date i tekst); permutacja wszystkich kolekcji i Mapy `pendingPairs` → ten sam stan (silnik.md, T658, E1-1); liczby skończone, pieniądze całkowite (spec „Zasady”, T3); `foreign` nie zmienia stanu (T492); operacje po dziś nie ruszają warstw (T398, AP-36); `dockAmount` – suma = wpływ, kolejność warstw, nic ponad cel (D13); `fitSplit` (B59); `paySalary` (D11, D14); `sinkingSchedule` (T29); salda kont `balanceAt`, `planConfirmation`, `confirmedChanges`, `doubleCorrections` (spec „Potwierdzanie sald”, F12, B129) |
| `dates.test.ts` | `addDays`/`daysBetween` i `addMonths`/`monthsBetween` odwrotne; porządek tekstu = porządek kalendarza; `lastDayOf`, 29.02 tylko w latach przestępnych (1900/2100 nie, 2000 tak); tydzień ISO; Wielkanoc, Boże Ciało, Wigilia od 2025 (F42); `addWorkingDays`; Europe/Warsaw – doba 23 h / 25 h przy zmianie czasu; `inClockWindow` (D40) |
| `kwoty.test.ts` | 19 pól pieniędzy w schematach: każda bezpieczna liczba całkowita zapisana dokładnie; ułamek, NaN, ±Infinity, poza bezpiecznym zakresem, tekst, bigint → odrzucone ze ścieżką pola (pola z `catch` – wartość domyślna); `foreign` zły jest pomijany, operacja zostaje (T492); JSON → rekord bez strat, nieznane pola zostają (`looseObject`) |
| `dock.test.ts` | każdy wpis ICTTJ raz, operacja w jednej dostawie (T15, D72, B17); granica ICTTJ – dostawą tylko `trading` albo wpływ na Portfelu XTB (D56, B69); okna par i „prawie tej kwoty” (D72, B19, B22); nic nie ginie – każdy wpływ `trading` od startu raz (D56); kolejność wejścia bez znaczenia; `pendingPairsOf` (T341); `undockingOf` (T360); `previewDocking` – osłony + kadłub + rezerwa + cele = wpływ, nic do energii (D55, D13) |
| `household.test.ts` | każdy grosz operacji gdzieś trafia (D80 c/d, D81, D83, D91 e); saldo osoby z przepływów, nic poniżej zera, nic spłacone ponad pożyczone (D80, D91 a); model referencyjny D80; jawny przychód / zaliczka bez wskazań nic nie spłaca (D99 S4); prezent (D83); kolejność rekordów bez znaczenia; „przypisuj od” nie zmienia pieniędzy (D91 a); saldo na start (D81); `until` |
| `returns.test.ts` | czeka tylko wydatek z `awaitReturn`, raz; wpływ zamyka najwyżej jeden zakup tej samej marki ±10 %, nie przed zakupem (T289); najwcześniejszy zakup najpierw; stany spójne; `defaultReturn` (T289); kolejność bez znaczenia |
| `plan.test.ts` | `proposeSalary` / `proposeEnvelopes` (D70); `percentile` (F23); `salarySplit` (spec „Podział pensji”); przykład OC 1 240 zł; raty cyklu = opłata (T3, T29); `monthAhead` – nic ponad zbiornik, razem ≤ pensja, kolejność bez znaczenia (C20, T658); `planFor`; `debriefing` i `monthToDate` (AP-36, T421, N65); `lootDecision` (D18, B10); `simulateCargo` (F9) |
| `splaty.test.ts` | `payoff.ts`: całkowite, ≤ 600 miesięcy, bilans pożyczki, „nigdy” tylko pożyczka po pożyczce, bez nadpłaty = harmonogram, 0 % → bez odsetek, kula się toczy, kolejność bez znaczenia, większa nadpłata → nie później i nie więcej odsetek (T480–T482); `impliedLoanRate`; `loans.ts` – `open`, `left`, `debtOf`, `payoffDebtsOf`, `loanBacksOf` (D72, E6, T70), `monthlySchedule`, `installmentAmounts` (AF-51, F9); `repayments.ts` – `matchCovers` wobec niezależnego przeliczenia (AP-7, D91 b), `matchReturn` (D91 e), `coverFields` (N-PC-12), `stripDeletedCovers` (N-PC-14) |
| `forecast.test.ts` | determinizm, całkowite i skończone dla −50…100 %; 1–10 lat, wartości spoza zakresu przycinane; miesiące przez granice lat (T828); rok 1 = kurs (T485); krótsza prognoza = początek dłuższej; `net` ze wzoru (T486–T487); osłony, kadłub, najniższy punkt ≥ 0, brak tylko jako `short` (T385, T487); zaokrąglenia od dzisiejszej kwoty (T489); większy przychód → siła floty nie mniejsza (bez celów z terminem – T498) |

### Znalezione błędy

| Id | Waga | Scenariusz | Gdzie | Szkic poprawki | Test |
| --- | --- | --- | --- | --- | --- |
| W-H1 | medium | „Przypisuj od” ustawione, osoba ma 1 gr zwrotu do przypisania; wpłaca 1000 gr wskazując otwarty zakup 1000 gr i zakup późniejszy. Tryb jawny bierze na otwarty zakup całe 1000 gr z tej wpłaty, wcześniejszy grosz też do niego przypisany – przyszły zakup traci rezerwację (1.15.1), grosz staje się moim przychodem. Osoba ma oddać 1000 zamiast 999 gr; D91 a: saldo maleje tak samo w obu trybach | `src/shared/calc/household.ts:522–537` (`repay`, `futureBudget`) | w trybie jawnym (i `named`) pomniejszać `futureBudget` tylko o część wziętą z tej wpłaty, nie z wcześniejszego zwrotu do przypisania (np. `futureBudget = v - min(assigned, st.owed)` po każdym `take`) | `household.test.ts:322`; filtr `namesLater` |
| W-F1 | low | Dwa salda otwarcia jednego konta z tym samym dniem i `updatedAt` (dwa komputery, plik edytowany ręcznie): wygrywa pierwsze na liście – inna kolejność plików → inne `total` i warstwy na innym komputerze | `src/shared/calc/balances.ts:11` (`laterOpening`, w `openingOf` / `openingsOf`); podobnie `lastConfirmation` `balances.ts:79` (remis `createdAt`, tylko zwracany rekord) | remis rozstrzygać po `id` (`… \|\| (b.date === prev.date && b.updatedAt === prev.updatedAt && b.id > prev.id)`) | `fleet.test.ts:171`; filtr `openingTie` |
| W-F2 | low | Żółte alarmy „korekta salda” w kolejności listy operacji, nie silnika – po „Cofnij” (E1-1) albo na innym komputerze inna kolejność; kwoty bez zmian | `src/shared/calc/fleet.ts:1866` (`for (const t of txs)`) | iterować po `sortedOps(input.transactions)` | `fleet.test.ts:186` |
| W-H2 | low | Dwa wpływy równie blisko oczekiwanej kwoty (95 i 105 zł przy 100 zł albo ta sama kwota i dzień): wygrywa pierwszy na liście; późniejszy zakup 112 zł, do którego pasuje tylko 105 zł, jest „przyszedł” albo „spóźniony” zależnie od kolejności rekordów | `src/shared/calc/returns.ts:57` | pełny porządek remisu: różnica kwot, potem data, potem `id` | `returns.test.ts:166`; filtr `equallyClose` |
| W-H3 | low | Wpis z dnia startu 1188,12 zł i operacja 1200,00 zł dzień przed startem: para „prawie tej kwoty” po cichu zabrana jako „sprzed startu” – bez flag `near` / `mismatch` / `walletTyped`, choć B22 wymaga potwierdzenia; lista nie pokazuje różnicy | `src/shared/calc/dock.ts:224` (`paired`, gałąź „sprzed startu”) | w gałęzi „sprzed startu” przekazać `near`, `mismatch`, `walletTyped` jak w „pending”; do rozważenia – bez pary „prawie tej kwoty” sprzed startu | `dock.test.ts:333` |

Wszystkie błędy dotyczą silnika pieniędzy (warstwy, dokowanie, domownicy, zwroty) – poprawki według D103 z przeglądem max
w sesji głównej. W-H1 i W-H3 zmieniają liczby albo flagi widoczne dla użytkownika (przywracają zachowanie ze
specyfikacji – klasa (a) profilu).

### Wątpliwości (specyfikacja nie rozstrzyga – nie zgłoszone jako błędy)
1. `isoDate` przyjmuje daty spoza kalendarza (`2026-02-30`) – sprawdza tylko wzorzec; silnik trzyma `layersSum === total`,
   ale `addDays` przesuwa taką datę na inny dzień. Czy schemat ma je odrzucać – do decyzji.
2. `grosze` nie ma górnej granicy (do `MAX_SAFE_INTEGER`) – suma dwóch kwot może wyjść poza bezpieczny zakres.
3. Plan spłaty przy skrajnym wejściu (kula śnieżna, pożyczka 10 mln zł przy 100 % czeka w kolejce 600 miesięcy): saldo
   ok. 7,2e29 gr – ponad `MAX_SAFE_INTEGER`, grosze niedokładne (bez NaN). T482 dopuszcza wzrost pożyczek w kolejce; ekran
   pokazuje „—” dla sumy, ale wiersze miesięcy pokazują takie liczby. Możliwy pułap w `payoff.ts` `plan`.
4. `warsawStamp` w powtórzonej godzinie października (02:00–03:00) – wcześniejsza chwila może dostać późniejszy stempel;
   operacje trzymają godzinę ścienną, więc porządek tej godziny i tak jest niejednoznaczny.
5. `warsawNow` dla tekstu ISO bez strefy czyta go w strefie komputera (aplikacja podaje `Z` albo przesunięcie).
6. Jawny rodzaj wpłaty ze wskazaniami (`inflowKind` + `covers`, plan `named`) daje inne saldo w trybie dawnym i jawnym
   „przypisuj od” – uznane za skutek D91 d.
7. `settleHousehold` z `until` rezerwuje wpłatę na zakup późniejszy niż `until` (`futureLeft` z całej listy) – wygląda na
   zamierzone.
8. Kolejność `FleetState.accounts` (konta spoza ustawień) i `Delivery.orphans` zależy od kolejności wejścia – porównywane
   jako zbiory (kolejność wyświetlania).

## 2. Niestabilne testy

Przejrzane biegi CI od 20.10.2026: 231 biegów (155 zielonych, 56 czerwonych, 20 anulowanych); 466 adnotacji jobów Windows
od 05.12 – zero ostrzeżeń `flaky.mjs`.

| Test | Gdzie padał | Odtworzony | Przyczyna | Poprawka | Po poprawce |
| --- | --- | --- | --- | --- | --- |
| `tests/mobile/phone.test.ts` „pkt 1: logowanie … Retry-After 300 s” | 11.12 (48844647089 #1, 48875721700), 13.12 (49175532001 #1) – `{done:false}` | tak: pod obciążeniem CPU 17 z 25 porażek | `crypto.subtle.digest` (PKCE w `signIn`) idzie w puli wątków libuv, poza udawanym zegarem – `inFakeTime` zużywał 35 s udawanego czasu, zanim skrót wrócił | `tests/mobile/phone.test.ts` `digestAtOnce()` w `beforeEach` – ten sam SHA-256 z `node:crypto`, od razu (T850); kod aplikacji bez zmian | pod obciążeniem 30/30, bez 84/84 |
| `tests/e2e/ictj.spec.ts:172` „Nie znaleziono ICT Trade Journal” | tylko lokalnie u użytkownika (ICTTJ zainstalowany) | nie na Linuksie (wyszukiwanie instalacji tylko Windows); mutacja: test jednostkowy bez poprawki pada | `findIctjExe` pytał prawdziwe `%LOCALAPPDATA%\Programs\…` i rejestr – `FI_ICTJ_APPDATA` izolował tylko folder | `src/main/ictj/locate.ts` – `FI_ICTJ_INSTALLED` (ścieżka albo `none`, komputer nie pytany); `tests/e2e/app.ts` `launch()` daje `none`; test `tests/fs/ictj.test.ts` (T851) | E2E 10/10 |
| `tests/e2e/u5-fields.spec.ts:101` (teraz 118) – menu PPM, najechanie | Linux 21.11 ×3, 22.11 (main), 01.12, 05.12, 06.12 ×2; Windows 11.12 (układ 1024 px – T776) | nie na obecnym kodzie; mutacja „pierwsze najechanie gubione”: stary test zielony, nowy czerwony | pętla `toPass` ponawiała ruch myszy aż do skutku – chowała zgubione najechanie; pozycja czytana, gdy menu jeszcze się układało | `settledBox` (pozycja ta sama w 2 kolejnych klatkach), potem jeden ruch i `toBeFocused` (T852) | 20 × pod obciążeniem 80/80 |

Wcześniej naprawione, bez porażek od poprawki: `payoff.spec.ts:43` (T599), `ap20.spec.ts:24` (T556/T560), `ap34.spec.ts:25`,
`r2-sankey.spec.ts:19`, `u4-nav.spec.ts:42`, szum WebKit (T688), `phone.test.ts` R3 wylogowanie (T837 – przyczyna pierwotna
nieustalona, 25/25 pod obciążeniem).

**Otwarte (nieodtworzone, bez zmian):** `z7-pick.spec.ts:118` (Windows 01.12 – okno szybkiego wpisu bez fokusu),
`import-tools.spec.ts:64` (Windows 22.11 – po 30 s 8 z 269 operacji), `goals.spec.ts:15` (24.10 – klik przechwycony przez
nakładkę); na Linuksie 8 × pod obciążeniem zielone, na Windows CI nie powtórzyły się od 05.12. Pierwszy test
`u5-fields` ma nadal `waitForTimeout(250)` przy sprawdzeniu „fokus nie ucieka” (może dać tylko fałszywą zieleń).

**Pozostałe czerwone biegi** (nie niestabilne): zależne od daty / godziny (03.11 `recover`, `repayments`, `phone-ib`;
noc 04.11 `phone.spec`; 30.11 `radar-calendar`, `phone-ib`; 11.12 `operations-bulk-menu` – T836; 17.12 `phone-6a` – T842;
04.11 `briefing-n4`), błędy wprowadzone zmianą i naprawione w kolejnym commicie (seria 05.11 – #63, #64; układ 6a na
Windows 11.12 – T775–T777; `ci-shape`, `phone-id`, `ap23`, `folder-gone`, typecheck), infrastruktura (limit 25 min
`windows-next` 06.12; start symulatora iOS 21.10 i 24.10).

## 3. T-decyzje (do przeniesienia do rejestru)
- **T850** – Test na udawanym zegarze czeka tylko na rzeczy na tym zegarze: `crypto.subtle.digest` w `phone.test.ts`
  podstawiony przez `digestAtOnce` (SHA-256 z `node:crypto` przez `process.getBuiltinModule` – aliasy telefonu podmieniają
  `node:crypto`), kod aplikacji bez zmian.
- **T851** – `FI_ICTJ_INSTALLED` (ścieżka programu albo `none`): `findIctjExe` nie pyta wtedy `%LOCALAPPDATA%` ani rejestru;
  `launch()` w E2E daje `none` – E2E nie zależy od ICTTJ zainstalowanego na komputerze. Pusta wartość = pytanie komputera jak bez zmiennej: laboratorium audytu (`tests/audyt/lab.ts`) podaje `''`, bo obserwuje stan maszyny (DO.25).
- **T852** – W E2E bez ponawiania akcji w pętli „aż zadziała”: najpierw stan, w którym akcja ma sens (`settledBox`), potem
  jedna akcja i oczekiwanie na skutek.
- **T853** – Testy własności: fast-check 5.0.1 (dokładnie przypięty, devDependency), pliki `tests/unit/wlasnosci/*.test.ts`,
  `numRuns` ≤ 200 (cały katalog < 10 s), losowe ziarno; zawsze `await fc.assert` w teście `async`. Znaleziony błąd silnika
  – najmniejszy kontrprzykład jako `it.fails` z `// bug W-<x><n>` i filtr w własności do czasu poprawki (CI zielone).
