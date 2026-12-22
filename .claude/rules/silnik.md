---
paths:
  - "src/shared/calc/**"
  - "src/shared/schema/**"
  - "src/shared/operationsView.ts"
  - "src/renderer/store/fleet.ts"
  - "src/renderer/features/sensors/**"
  - "tests/unit/fleet.test.ts"
  - "tests/unit/fleet-n*.test.ts"
  - "tests/unit/household.test.ts"
  - "tests/unit/household-n2-*.test.ts"
  - "tests/unit/repayments.test.ts"
  - "tests/unit/surplus-*.test.ts"
  - "tests/unit/share.test.ts"
  - "tests/unit/plan*.test.ts"
  - "tests/unit/goals.test.ts"
  - "tests/unit/loans.test.ts"
  - "tests/unit/loans-n2-*.test.ts"
  - "tests/unit/payoff*.test.ts"
  - "tests/unit/numbers-agree.test.ts"
---

# Silnik budżetu i obliczenia (`src/shared/calc`)

## Niezmienniki
- Stany warstw nigdy nie są zapisywane – `computeFleet` (`calc/fleet.ts`) liczy je z rekordów deterministycznie.
  Suma warstw = suma sald kont każdego dnia (`layersSum(state) === state.total`) – pilnuje `tests/unit/fleet.test.ts`.
  **Kolejność list wejścia nie zmienia wyniku:** silnik sortuje sam (operacje `sortedOps`, cele, plany, dokowania),
  kontenery po id (`containersInOrder`, T658 – pensja mniejsza niż odkładki: pierwszy bierze pierwszy; także
  `monthAhead`). **Pułapka (E1-1):** lista okna (`listOf`) dopisuje rekord przywrócony „Cofnij” albo z OneDrive na koniec.
- Kwoty w groszach (liczby całkowite, PLN); podział z resztą w ostatniej części (`splitEvenly`). Próg w procentach
  porównuj w liczbach całkowitych (linia zanurzenia – `overLoadLine`, T659: 2 200 z 4 000 zł przy 55 % to w ułamku
  55,00000000000001 %); `pct` tylko do pokazania.
- Daty warszawskie (`calc/dates.ts`); dni robocze z polskimi świętami (`isWorkingDay`) tylko w `addWorkingDays`.
- Każda reguła ma test na przykładzie ze specyfikacji; każda poprawka – test, który bez niej pada.
- Nowe zachowanie wchodzi od dnia przejścia zapisanego w danych (`settings.household.since`, `settings.household.assignFrom`,
  `goal.activeFrom`) – historia sprzed przejścia liczy się jak dawniej. **Brak pola ≠ null:** `household.since` /
  `household.assignFrom` – brak = zachowanie sprzed wersji albo jednorazowe uzupełnienie (`useHouseholdSinceSeed`),
  null = od startu budżetu / zawsze; `openingIds` – brak = wszystkie operacje. Schemat: `nullable().optional()` – nie
  zamieniaj jednego na drugie.
- Zmiana „Rozliczenia od” (T132, T159, T624–T625): salda na start (`rebaseOpenings` – dług i zaliczka osobno, D139)
  i ich lista (`openingIdsOf`) razem, jedną regułą operacji spoza sald (`lateOf` = `HouseholdLedger.late`) – data nie
  późniejsza niż obecna zostawia je poza saldem i listą (liczą się zaraz po saldach). **Pułapka (E2-1):** operacja na
  liście, której saldo nie obejmuje, znika. „Cofnij” – całość albo nic: salda tylko z datą i listą, data tylko ze
  wszystkimi saldami, które ustawiła (saldo poprawione od tego czasu – nic nie wraca, `undoKept`).
- Start budżetu (T446): najpierw `fi.json` z `budget.start`, salda otwarcia, plan i kontenery startu dopiero po nim (okno
  dostaje start razem z nimi – `writeStart`); na dysku `budget.start` bez sald to stan przejściowy (saldo, którego zapis
  padł; okno zamknięte przed nim – baner „Dokończ”): zapisy w tle czekają, aż rekordy startu są w folderze
  (`writesInBackground`). **Pułapka:** nowy zapis w tle z wyniku silnika – tylko za `writesInBackground`, inaczej zapisze
  budżet liczony bez sald startu. Salda startu = krok 6 (`startOpenings`; puste bez salda – 0 zł, WAR-2; dawne – D143, `ui.md`).
- Przelew dwustronny (1.7.0): każda strona liczy się na swoim koncie i w swoim dniu – salda i obliczenia kont przez
  `amountOn`, `dateOn`, `touchesAccount` (`calc/operations.ts`), nigdy przez `t.amount` / `t.accountId` wprost.
- Wspólny zakup (1.5.0): `share` to tylko opis, prawdą są linie `splits` (jedna na osobę; starsza wersja czyta je jak
  paragon) – dlatego `withBankAmount` przebudowuje tylko wspólne zakupy.
- Nowe pole kwoty w groszach dopisz do `AMOUNT_FIELDS` (`shared/merge.ts`) – inaczej historia, konflikty i zmiany z
  drugiego komputera pokażą surowe grosze i zignorują ukrycie kwot.
- Rekordy pochodne ze stałym id (`fixedId`, `derivedId`, `monthPlanId`, `gameMonthId`).
- Gra wyłączona (1.25.0, D113, T715, T729): okno i telefon nie oceniają ani nie zamrażają dni, nie piszą `game/*.json`
  ani `settings.game.start` (`store/game.ts` usunięty); pliki gry zostają w folderze – czytane, synchronizowane, w kopiach.
  `calc/game.ts` z testami zostaje (silnik); ekrany biorą z niego tylko `WEEKDAY_NAME`, `costOn`, `killzoneNote`.
  Z `settings.game` czytane są tylko `seriousEnvelopePct` (próg alertu koperty – silnik, powiadomienia, Ustawienia)
  i `noSpend` (wieczorne „Dziś bez wydatków”). Strażnik: `tests/unit/b3-game-hidden-sources.test.ts`.
- Kurs i symulator (1.15.7, T385–T387): osłony w kursie nigdy poniżej zera – czego brak, to `short`, pensja bez
  pieniędzy `partial`; „teraz” symulatora = stan silnika (`rangeNow` z `courseInputOf`), boje i spłaty reszty miesiąca
  tylko w `rangeRest` (dług po ratach resztki – `debtAt`, KRE-1); warstwa pełna teraz – data tego miesiąca. Resztka miesiąca płaci plan z energii miesiąca
  (`CourseInput.energy`, `restNeeds` – pula dzienna, koperty planowe, opłaty ze stanu AP-10), ponad nią z osłon (T390);
  kadłub pełny w kursie od 99 % (`hullCountsFull`), raty celów kursu przy 100 % (T391).
- Osłony + kadłub na koniec miesiąca (`cushion.ts`, T388–T389) to sumy `moves` logu silnika: **każdy ruch osłon
  i kadłuba w silniku ma wpis w logu** (`record`; także dopełnienie kadłuba `hull`, T373) – inaczej trend przechodzi na
  przebieg silnika na każdy miesiąc (wolno).
- Schematy (zod) są źródłem typów; zmiany addytywne (`openEnum`, `lenientRecord`, `z.looseObject`).
- Pewne dopasowanie zwrotu (D91 b, T329): osoba – suma jej linii (`repaymentSharesByMember`: `proposeCovers`, edytor
  `moreSureCovers` / `keptCovers`); wpłata ≥ dług osoby wiąże wszystkie; zwrot towaru też w paragonie < 0 zł (DOM-5).
- Przeniesienie środków celu (T340, od 1.15.6 – nie „na koniec dnia” T129): w chwili `at` wśród zdarzeń dnia, przed
  pierwszym, które przyszło do FI później (`cameIn` – dokowanie, inaczej operacja; łupy – `decidedAt`, `Ev.at`); czego
  cel wtedy nie ma – na koniec dnia (`short`). Kolejności operacji w dniu to nie zmienia; wydatek z celu i dostawa po
  przeniesieniu widzą cel jak ekran.
- Para do zadokowania (T341, od 1.15.6): silnik nie czyta ICTTJ – pary niezadokowane dostaje jako
  `FleetInput.pendingPairs` (`pendingPairsOf` z `deliveries`; w oknie `store/fleet.ts` `pendingPairsFor` z listy panelu
  Dokowanie – jedna pamięć `store/deliveries.ts`) i liczy je jak dokowanie z pulą wpisu
  (`dockByPool`, tylko rodzaje `countsByPool`); rekord dokowania decyduje nad parą – dokowanie pary liczonej według puli
  liczy się od chwili jej operacji (`countedFrom` z `dockingOf` – ten sam `countsByPool`, T363), bez pola od swojego
  utworzenia (T128). **Pułapka:** rekord dokowania, który tylko potwierdza (dopłata z meldunku – `topUpConfirmation`,
  T438), też z `countedFrom` = utworzenie operacji – inaczej przeniesienia dnia (T340) wchodzą przed operację. Nowe
  wejście silnika z ICTTJ dopisz do klucza (`keyOf`, `useEngineParts` – też `settings.ictj.skipped`, STO-1).
- Rata zbiornika (T29) tylko przez `tankWant` – silnik, kreator (`startTanks`) i plan liczą jedną regułą; cykl zapłacony
  (także płatnością sprzed startu – `paidBeforeStart`, T345) nie ma rat, zbiornik zbiera na następny. Cykle zapłacone
  tylko z reguły Ładowni (`paidDuesOf`, T393 – na przełomie płatności sprzed niego), nigdy własną regułą; która płatność
  płaci opłatę – tylko `paymentsIndex` / `containerPaymentsOf` (Ładownia, silnik, kreator `startPaidDays`, rata pożyczki
  wziętej `forEachLoanOperation` – T650; T393 po scaleniu z N2: wydatek, także z celu i do zwrotu, inny rodzaj nigdy),
  nigdy własny filtr. **Pułapka (E2-2):** samo `t.containerId` gubi linię z kontenerem (rata linią podzielonego wydatku)
  i liczy całą operację, gdy linia ma inny kontener – kontener czytaj z części (`partsOf`), koszty kontenerów też
  (`containerCostsByMonth` → `loanCosts`, T651). Opłata kreatora – kontener w całości (`startTankItems`,
  także `variable`). **Pułapka:** płatność z celu / do zwrotu zamyka cykl, ale
  nie bierze ze zbiornika – pieniądze rusza przebieg (`runTx`: cel, księga domowników), cykl – `paymentsIndex`. Miesiąc
  przed silnikiem – `monthAhead` od jego stanu teraz (T346), nigdy rata nominalna; bez pensji pobrane 0, wymagana obok.
  Podpowiedź raty w Ładowni – `tankRate` (T377: `want` silnika, cykl zapłacony bez raty), nigdy `sinkingInstallment` od
  pustego zbiornika.
- Energia dziś (AP-13, od 1.15.7): ekrany, podglądy i Daily Bias czytają `daily.energy` – `daily.left`, nie więcej niż
  energia miesiąca (`cappedEnergy`, powód `daily.cap` – T371); `left` zostaje miarą przekroczenia dnia (alarm, gra).
  Zwrot ponad dzisiejsze zakupy swojej kategorii głównej (`returned`) nie wchodzi do dziś, od jutra jest w puli (T370).
  Podgląd szybkiego wpisu – `energyAfter` (z `month`, `returned`), „Pokryj z koperty…” – `energyAfterLimit`.
  Energia dni minionych miesiąca (AP-42, T472) – `daily.days` z tego samego przebiegu (jak `rateDay`: pokrycia sprzed
  dnia, łupy od dnia decyzji); kalendarz Radaru (`calc/calendar.ts`) nie liczy energii sam. Limit koperty z zapasem
  i pokryciami – tylko `envelopeLimit` (≥ 0: silnik, debriefing, plan roczny, „Podstawowy przydział” – PLN-2).
- Kadłub pełny dla firewalla i „wolnego do decyzji” od 99 % celu (`hullCountsFull`, T372) – dokowanie dalej do 100 %,
  raty celów (T272) przy 100 % (pominięte – `ratesShortOf`, D147). „Dopełnij kadłub z osłon” (T373): wpis `hullTopUps` planu miesiąca, silnik w jego chwili
  (kolejka przeniesień T340), nigdy więcej niż nadwyżka osłon i brak kadłuba.
- Jeden stan opłaty (T375, T376, T393, T394, od 1.15.7): płatności do terminów tylko przez `feeDuesOf` / `feeDues` /
  `dueWindow` (`calc/cargoStatus.ts` – stan, Radar, odprawa, straż ładowni, silnik, kreator); terminy budżetu od dnia
  startu; „Zapłacone (dziś)” (`payToday`) – płatność dziś policzona tą regułą; niezapłacony termin wcześniejszego
  miesiąca zostaje (`CargoStatus.carried`) do zapłaty – konsument mapujący stan po kontenerze filtruje `!carried`.
  Zaległe po kontenerze (T540: odprawa jedną linią, meldunek „Zaległe opłaty”; T548: wiersz listy Radaru –
  `radar/rows.ts`, kalendarz bez zmian; „osłony po” – bieżąca suma według linii osłon, T551) – `lateFees` / `lateFeeText` / `lateFeeSpan` nad tym stanem, nigdy własna
  reguła; powiadomienia dalej raz na termin.
  Terminy naprzód na dniu z historii (`cargoDays` → `payDays`, `nextDueOf`), nigdy wprost z `dueDay`; `dueAt` – dzień
  ustawiony ręcznie. **Pułapka (T398):** płatność z datą po dziś płaci termin dopiero w swoim dniu – stan liczy płatności
  do dziś (jak silnik); termin, któremu ta sama reguła ją daje (wszystkie płatności, okno Radaru `AHEAD_DAYS`), jest
  zaplanowany – jeden zbiór `plannedDues` dla Radaru, odprawy i `nextDueOf` (salda naprzód liczą samą operację, raz),
  `CargoStatus.planned` z tej samej reguły; „Zapłacone (dziś)” liczone z nimi. Nowy konsument terminów naprzód – też z nim.
  W zbiorze też termin po tym miesiącu zapłacony już wcześniej płatnością do dziś (okno 14 dni – RAP-1).
- Wpłata domownika (AP-4, T350): `incomeShares` (czyje pieniądze) → `planOf` / `inflowPlanOf` (spłata / tylko wskazane /
  bez spłaty) → `repay` (które zakupy). Jawny przychód i zaliczka omijają dług (D99 S4), spłacają tylko własne wskazanie
  (`explicitNamesOf`: nie przy części „spłata” tej osoby; saldo na start i zakup osoby spłacającej – jej, D138); omijające
  – `ledger.skipped` → meldunek, „Spłać” spłaca to (`SkippedDebt.open`, T352). Wskazane płaci swoimi do długu, ponad –
  czekające osoby; spłata i zwrot „przypisuj od” z przyszłym zakupem po kupionym lub saldzie na start – czekającymi najpierw
  (D144; **pułapka:** zmienia `paidFor` / `unassigned` ich przepływu). Przed operacją – `householdBefore` (późniejsze znane,
  D94). Nowy sposób wpłaty – tu. **Pułapka:** dług i zaliczka naraz (`balanceText`, AF-16). **Pułapka:** zmiana dawnej wpłaty
  liczy się od jej dnia – nie zabierze długu późniejszej spłacie ani zaliczki późniejszemu zakupowi (przegląd 2 N2).
- Nadwyżka przelewu za kilku domowników (D102, T519–T521, od 1.19.0): `surplusView`, `evenShares`, `debtShares`,
  `fitShares`, `writeSurplus`, `loanPart`, `memberPartLines` (`calc/household.ts`) i `quickShareAs` / `quickSurplusInput` /
  `quickPartLines` (`calc/quick.ts`) – wspólne dla edytora, szybkiego wpisu i importu. Zawsze najpierw pełna spłata długów
  wszystkich osób przelewu, reszta groszy u nadawcy (`splitEvenly`). **Pułapka (T519):** osoba z `owed === 0` zachowuje `id`
  i notatkę swojej linii na linii nadwyżki i z powrotem przy 0 zł. **Pułapka (T520):** `loanPart` przepisuje wyłącznie
  linie wybranej osoby, nie podnosząc po cichu zaniżonych części innych osób z reszty nadawcy.
- Spłata pożyczki częścią wpłaty (D100, T355–T356): linia wpływu `Split.loanId` bez domownika – część `incomeShares`
  z `loanId`, poza księgą domowników. Spłaty pożyczki czytaj tylko przez `loanParts` / `forEachLoanOperation` /
  `loanIdsOf` (stan, silnik `repayLoanParts`, wartość netto, statystyki, filtr), nigdy samo `t.loanId`; ile spłaty idzie
  na dług (reszta – odsetki, przychód T70) – tylko `loanBacksOf` (silnik i statystyki, po kolei całej historii, także
  w saldzie otwarcia konta). **Pułapka:** linia ma `memberId: null` – kod, który bierze takie części za „mój przychód”
  (tagi), musi pominąć `loanId`. Stan pożyczki – do dziś: zamknięta od dnia `closedAt` (T293, WAR-1), płatności z datą
  po dziś w `LoanState.ahead` – Radar pokrywa nimi raty po kolei (salda naprzód liczą operację raz, „osłony po” spłatę
  i pożyczenie z góry w ich dniu – PLN-1). Pożyczka liczy się od dnia rekordu albo pierwszej własnej operacji, co
  wcześniej (`LoanState.counts`, `loanCounts`; D72): dług, należności, kurs, prognoza, plan spłaty, zasięg, majątek netto.
- Plan spłaty pożyczek wziętych (AP-41, T480–T482): `calc/payoff.ts` – propozycja z `LoanState` (`open`, `left`) i pola
  `rate` pożyczki; nic nie zapisuje, silnik `rate` nigdy nie czyta. Raty harmonogramu zawierają odsetki – kapitał to ich
  wartość obecna (`principalOf`), ostatnia rata płaci resztę; bez nadpłaty strategie = harmonogram. **Pułapka (przegląd
  R2):** koniec planu („nigdy”) tylko pożyczka po pożyczce – pierwsza otwarta w kolejności, której odsetki nie są mniejsze
  od nadpłaty; nigdy suma sald (`payoff-fixes.test.ts`). Ponad 100 mld zł do spłaty – „nigdy” (`PAYOFF_MAX_BALANCE`, D145).

- Miesiąc w toku liczony do dziś (AP-36, T421, T654): debriefing, plan roczny, anomalia kategorii i Sankey miesiąca –
  operacje miesiąca przez `monthToDate` (`calc/plan.ts`), przegląd roczny, bilans paliwa i „Wydatki w czasie” – lista przez `upToDay`
  (porównanie miesiąca i „Plan czy impuls” – `today` w `monthComparison`, `logAccuracy`; RAP-2, RAP-3);
  późniejsze – osobno `planned` („Zaplanowane”); nowe zestawienie miesiąca w toku tak samo – jak salda i silnik.
  **Pułapka (E3-3, E3-4):** samo `transactionsOfMonth` liczy wpisane z góry (fałszywe „ponad limit”, anomalia przed wydatkiem).
- „Przyjęte koszty” 0 zł = brak (D112 Q11, T655) – tylko przez `assumedCostsOf` (`averageCosts`, kreator), nigdy średnia 0 zł.

- Prognoza wieloletnia (AP-44, T485–T487, `calc/forecast.ts`): rok 1 to `course` z tym samym wejściem (`courseInputOf`) –
  zmiana kursu zmienia prognozę (test „rok 1 = kurs”); lata dalej – założenia scenariusza, boje i harmonogramy pożyczek
  z `later` (tylko boje). **Pułapka (przegląd R2):** rata pożyczki wziętej wychodzi w swoim miesiącu w kursie i prognozie
  (`CourseInput.loanFlows` – osobno od boi, nigdy w jednej sumie ze spłatą udzieloną; rata kontenera z energii miesiąca,
  także w tym miesiącu – stan opłat pomija kontenery pożyczek, więc `restNeeds` jej nie ma), miesiące wydają średnie
  (albo przyjęte) koszty bez rat kontenerów pożyczek (`loanCosts`) – inaczej rata płaci się dwa razy, po ostatniej racie
  albo wcale (dług maleje bez pieniędzy); zasięg i cel kadłuba – średnia cała (Mostek), w prognozie co rok × inflacja.
  Dostawy z ICTTJ – tylko założenie kapitana. **Pułapka (G1, T622–T623):** boje w kursie i prognozie (`extras`, `later`)
  to `BuoyFlow` – `out` / `in` osobno (`addBuoy`, jak `loanFlows`), nigdy jedna suma ze znakiem (najniższy punkt miesiąca
  po wydatku); reszta koperty planowej (T390) płaci tylko wydatek – wpływ z boi cały, dokowany D13
  (`Math.min(rest, -amount)` przy wpływie zerował go w 1.15.7–1.24.0). Roczna boja wydatku (T497 zawężona – D112 Q4,
  T652–T653) poza miesiącami wydającymi średnią z 12 pełnych miesięcy tylko z zapłatą w nich (`yearlyInAverage`: operacja
  z boi albo dopasowana – `paymentsBetween`, koszt – `costOf`); resztka tego miesiąca liczy ją zawsze; boja wpływu – zawsze.
  **Pułapka (G3 R1):** boję zakłada się zwykle po zapłacie, z następnym terminem – zapłaty szuka też rocznica sprzed
  pierwszej daty (`anniversariesBefore`, reguła Radaru, z operacji niewziętych przez terminy; nie w Radarze), inaczej
  wydatek liczy się dwa razy (średnia i boja).

## Wydajność
- Pamięć po rekordzie albo liście w `WeakMap` (`sortedOps`, `partsOf`, `costsByMonth`, `payeeKey`, `pastStates`); wyniki
  tylko do odczytu. Stan opłat: symulacja „Zapłacone (dziś)” i płatności zaplanowane tylko przy terminie do zapłaty (T399).
- W oknie silnik liczony raz (`store/fleet.ts` `useFleet`) z kluczem z czytanych części (`KEY_SETTINGS`,
  `KEY_COLLECTIONS`, `useEngineParts`) – nowe pole czytane przez silnik dopisz do klucza, inaczej ekran nie odświeży się.
  To samo czujniki: przeliczają się tylko przy zmianie pól z `SENSOR_FIELDS` (`features/sensors/inputs.ts`).
- Zmiany wydajności mierz na syntetycznym folderze 30 tys. i 150 tys. operacji (metoda: archiwum postępu, „1.4.3”).

## Mapa `calc/`
`fleet.ts` (warstwy, dokowanie, pensja, koperty, przydział, odkładki, zasięg, klasa), `plan.ts` / `start.ts` (plan
miesiąca, debriefing, łupy, kreator), `briefing.ts` (odprawa, Daily Bias), `dock.ts` (dostawy z ICTTJ), `goals.ts`
(cele, ETA, tempo), `loans.ts` (pożyczki), `payoff.ts` (plan spłaty pożyczek), `household.ts` (rozliczenia
z domownikami), `repayments.ts` (zwroty przypisane do zakupów), `share.ts` (wspólne finansowanie), `income.ts`
(przychody), `history.ts` (zakres historii do średnich), `balances.ts` (salda otwarcia, potwierdzenia), `operations.ts`
(części operacji, koszt, przelewy dwustronne),
`transfers.ts`, `kinds.ts`, `radar.ts` (radar 90 dni), `scheduled.ts` (boje), `ahead.ts` (salda kont naprzód),
`course.ts` (kurs i manewry), `forecast.ts` (prognoza wieloletnia), `cushion.ts` (osłony + kadłub i zasięg na koniec
miesięcy), `yearPlan.ts` (plan roczny), `cargoStatus.ts` / `cargoWatch.ts` (opłaty, ceny, ciche kontenery), `anomalies.ts`, `returns.ts` (zwroty
w drodze), `tags.ts` (tagi i wyprawy), `drill.ts`, `fuel.ts` (bilans paliwa), `netWorth.ts`, `inflation.ts`, `why.ts`
(„skąd ta liczba?”), `game.ts` (oceny dni, stopnie, misje – w oknie wyłączone, T729), `intel.ts` (analizy ICT), `inbox.ts` (meldunki), `quick.ts`
(szablony szybkiego wpisu), `effect.ts` (skutek zmiany zbiorczej), `sankey.ts` (Sankey miesiąca – tylko liczby
debriefingu, Bilansu paliwa i części operacji, każdy węzeł zbilansowany – T490; nowy przepływ z liczby, którą już mają).

Szczegóły funkcji i powody zmian: `docs/archiwum/claude-md-do-1.15.4.md` (Grep po nazwie funkcji), `docs/decyzje.md` (D) i
`docs/decyzje-techniczne*.md` (T).
