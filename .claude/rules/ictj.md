---
paths:
  - "src/main/ictj/**"
  - "src/shared/ictj.ts"
  - "src/shared/calc/dock.ts"
  - "src/shared/calc/goals.ts"
  - "src/renderer/store/ictj.ts"
  - "src/renderer/features/dock/**"
  - "src/renderer/features/starmap/**"
  - "tests/fs/ictj.test.ts"
  - "tests/fs/ictj-boundary.test.ts"
  - "tests/unit/dock.test.ts"
  - "tests/unit/ictj-game-goals.test.ts"
  - "tests/e2e/ictj.spec.ts"
  - "src/renderer/features/settings/IctjTab.tsx"
  - "src/mobile/ictj/**"
  - "tests/mobile/ictj-*.test.ts"
  - "tests/e2e-mobile/phone-dok*.ts"
---

# ICTTJ: odczyt folderu, dokowanie, cele

- Odczyt folderu danych ICTTJ (od etapu E5, `src/main/ictj/`, z obserwacją zmian): tylko `payouts/**` (wpisy
  `withdrawal` z pulą i `return`; `expense` pomijane) i `forecasts/*.json` (cele scenariuszy). Schematy tolerancyjne
  (`z.looseObject`, tylko używane pola), nowszy `schemaVersion` ICTTJ = ostrzeżenie, nie błąd. Każdy wpis ICTTJ dokuje
  najwyżej raz (`dockings/*` z `source.ictjEntryId`).
- Pula wpisu ICTTJ: `current` / `surplus` → zwykłe dokowanie, `goals` → prosto do celów, `tax` → przepływ poza
  budżetem (PIT-38), nie koszt. PIT-38 na radarze tylko jako termin, bez kwoty.
- Para do zadokowania liczy się od razu według puli wpisu (T341, od 1.15.6): `pendingPairsOf` → `FleetInput.pendingPairs`;
  ekrany mówią o niej osobno („Do zadokowania” – `FleetState.toDock`, T342). Bez odczytu ICTTJ na komputerze – zwykła
  kolejność do dokowania. „Zadokuj” na parze zapisuje `countedFrom` (chwila jej operacji – T363): bez zmienionego
  podziału warstwy się nie zmieniają; potwierdzenie dopłaty z „Do zrobienia” – tak samo (`topUpConfirmation`, T438).
  Podział od razu z listy spraw (A2, od 1.29.0) – tylko `surePair`; kwoty wiersza i okna z `splitOf` (ruchy logu silnika).
- Dopasowanie: wypłata z ICTTJ bez pary w CSV z mBanku przez 3 dni robocze (D72) → Portfel XTB (potwierdzenie przy
  dokowaniu); wpływ z XTB w mBanku bez wpisu w ICTTJ → dokuje normalnie + przypomnienie o wpisie w ICTTJ.
- Przycisk „Otwórz ICTTJ” w menu bocznym FI; w ICTTJ nic się nie zmienia.
- Czytnik (`reader.ts`, `source.ts` – obserwacja i odczyt co 30 s): tylko ENOENT = pusto (`ListingError`); nieudany
  odczyt zostawia ostatnią dobrą migawkę (`LAST_READ_FAILED`); dwa pliki jednego wpisu – ostrzeżenie (`oneEntryPerId`).
  „Nie folder ICTTJ” tylko bez `journal.json` (ENOENT) albo z dziennikiem innej aplikacji – chwilowy błąd stat folderu
  (`inspect` 'unavailable') albo dziennika (EBUSY, UNKNOWN – `ictjJournalState`, jeden stat) to nieudany odczyt, a „nie
  folder ICTTJ” zaraz po dobrym odczycie też – przez `POLL_MS` od pierwszego takiego (czas, nie liczba odczytów: OneDrive
  podmienia plik, obserwatory czytają w sekundzie; nieudany między nimi nie przerywa, dobry kończy – `notIctjSince`, ICT-2).
  Ta sama treść idzie do okien znowu, gdy odczyt jest nowszy o `ICTJ_READ_SHOWN_MS` (2 min – `ictjNewerRead`, komputer
  i telefon): `readAt` okna to czas odczytu, nie tylko ostatniej zmiany (ICT-1).
- Dostawy (`calc/dock.ts` `deliveries`): stany pending / waiting / docked / skipped / before-start, okno −3 dni … +3 dni
  robocze; operacja Portfela i dokowanie z id wpisu (`derivedId`); usunięty wpis albo zmieniona pula oznaczane, nie
  gubione (`entryGone`, `poolChanged`). „Sprzed startu” tylko wpis z datą przed startem (T435 – okno sprzed startu: Portfel
  XTB dopiero z historią banku `bankFrom`); zadokowane bez wpisu w migawce – z rekordu dokowania (`fromDocking`, T437);
  dzień dostawy na ekranach – `deliveryDay` (operacja banku); „ostatnia dostawa” tylko zadokowana; „firewall” w tekstach
  tylko z alarmem silnika (`againstFirewall`, T438). Pary dokładne: najbliższa wolna operacja, a wpis bez wolnej bierze
  operację wcześniejszego, który ma inną w swoim oknie (ścieżka powiększająca – DOK-1; nigdy fałszywe „Portfel XTB?”).
  Para „prawie tej kwoty” (B22) do podziału i sprzed startu – „to nie ta para” (D146, `notThePair`): id wpisu w `notPairOf`
  operacji banku (nic w folderze ICTTJ, „Cofnij”); `notPairOf` wyklucza tylko parę „prawie tej kwoty”, dokładnej – nie;
  kopia usuwana przez naprawę importu albo panel duplikatów oddaje go zostającej (`takeUserData` – suma, ostatnie 50).
  Pominięty wpis (N45) trzyma swoją operację – po parach wszystkich wpisów, najpierw dokładne pominiętych, potem „prawie tej
  kwoty” dla reszty – jedna kolejność (odpowiedź 23.12.2026; nigdy z `notPairOf`); operacja z dokowaniem (zadokowana bez
  wpisu, wpis usunięty – DOK-2) tylko rozpoznana, nigdy brana: jej wiersz zostaje bez `missingEntry`, wiersz pominiętego
  z nią i `pairDocked` (`splitRefusal` – nigdy drugi podział, też na Portfelu XTB). Operacja nigdy „bez wpisu w ICTTJ”
  z przypomnieniem, liczy się zwykłą kolejnością (sprzed startu albo salda konta – `pairInOpenings`, „w saldach otwarcia”,
  `splitRefusal`); wiersz „Pominięte” z „inna kwota” i „to nie ta para”. Pominięty wpis nie skraca łaski wpisu usuniętego
  (`undockedFits` bez pominiętych).
  Wpis usunięty tylko przy odczycie (`entriesReadAt` = `readAt`) `ENTRY_GONE_GRACE_MS` (10 min) po tym, jak okno pierwszy
  raz zobaczyło dokowanie (`dockingSeenAt` – pamięć `store/deliveries.ts`, po starcie chwila wczytania): plik wpisu bywa
  z OneDrive po pliku dokowania (ICT-1); łaska nie chroni dokowania, którego operacja jest dokładną parą wpisu z migawki
  bez dokowania (usunięty i wpisany ponownie – od razu, nigdy „Portfel XTB?”); dopłata z usuniętym wpisem też zostaje
  (`tx:` „out”, DOK-2). „Policzone” jak w silniku: od startu i od salda otwarcia konta (`openings` z `openingDaysOf` –
  także `preStartTaxOf`; sprzed salda – 'before-start' z `opening`, „w saldzie otwarcia konta” – DOK-3): wpis bez pary
  sprzed salda Portfela XTB – nigdy podział na Portfelu (też czekający); okno z dawnego powiadomienia nie dzieli żadnego
  'before-start' (też pary) ani pominiętego bez pary sprzed startu / salda Portfela (`walletUncounted`) – `splitRefusal`
  w `dockDelivery` i oknie (bez konta, podziału i skutku); pierwszy dzień okna widziany od sald kont, na
  które przychodzą pieniądze z XTB (`pairAccounts` z `coveredOf`), inaczej tylko z historią banku (`unseen`).
- Cele ICTTJ: `syncIctjGoals` – rekordy z id ICTTJ; pula Cele najpierw do celów ICTTJ.
- **Telefon (1.24.0, IP15, D109 – T600–T605, T609):** folder ICTTJ na OneDrive tylko pobierany (`src/mobile/ictj/`):
  osobny `GraphClient` nad `getOnly` (zapytanie inne niż GET odrzucone przed siecią), kopia w stanie synchronizacji
  (`ictjCopy`), nigdy w lustrze `/fi` ani w pushu; żadnej obecności ani kopii konfliktu w folderze ICTTJ. Migawka ta sama
  co na komputerze (`ictjSnapshotOf` w `shared/ictj.ts` – czytnik komputera i kopia telefonu), `calc/dock.ts` bez zmian.
  Folder sam po pierwszej synchronizacji (`find.ts`: `journal.json` w głównym folderze OneDrive albo poziom niżej –
  wyszukiwanie, potem przegląd folderów – folder nieczytelny (403/404) pomijany, szukanie przerywa tylko brak sieci,
  logowania albo limit OneDrive) albo wpisany / wybrany w „Telefon”; odczyt z przebiegiem synchronizacji co
  2 min i po powrocie do przodu, plik pobierany tylko po zmianie `cTag`. Tylko brak folderu albo pliku = pusto; inny
  błąd – ostatnia dobra migawka z powodem (także folder usunięty). Bez odczytu: „Dokowanie na komputerze” (Mostek,
  okno tylko do odczytu, sprawa w „Do wiadomości” z „na komputerze”, link do „Telefon”). Testy granicy: `tests/mobile/ictj-*.test.ts`
  (`FakeDrive.guard` / `writesInto`), E2E `phone-dok.spec.ts`.
- **Telefon – przegląd całości (T618):** trafienie wyszukiwania tylko z czytelnym folderem (błąd inny niż sieć, logowanie,
  limit – pominięte, `asked`) i z `journal.json` wciąż w nim (`itemUnder` – indeks opóźniony; `FakeDrive.searchStale`).
  Folder wpisany ręcznie (`choose`) w `inflight` – `stop()` na niego czeka, `live` przed każdym zapytaniem; po `stop()`
  `save` nic nie zapisuje ani nie pokazuje (także `use`, `turnOff`). Znaczniki plików kopii porównywane `sameTag` silnika
  (Personal podaje id w znaczniku w dwóch wielkościach liter, T573).
- **Granica – folder ICTTJ rozpoznany (przegląd 1.24.0, H-5, M-3, M-4 – T626–T628):** jedna reguła na komputerze
  i telefonie – `isIctjFolder` / `foreignJournal` (`shared/ictj.ts`): folder z `journal.json` jest ICTTJ, chyba że
  dziennik na pewno obcy (JSON nie-obiekt albo obiekt z polami bez `schemaVersion` i `settings`) i obok nie ma `trades` /
  `payouts` / `forecasts`; nieczytelny, uszkodzony, `{}`, ponad `ICTJ_MAX_FILE_BYTES`, folder nie do wylistowania – ICTTJ.
  Komputer: `main/ictj/boundary.ts` (`ictjJournalState` – `inspect` i czytnik; `ictjJournalOver` – `folder-danych.md`).
  Telefon: `mobile/ictj/boundary.ts` (`ictjOver` – w górę po `parentReference.id` do folderu z `root`, nigdy po
  `parentReference.path`; tylko GET; błąd inny niż 404 – rzucony, folder nigdy niesprawdzony) – `phone.ts`
  `checkOutside`: wybór folderu odmawia (`InsideIctjError`, nic nie zapisane), przebieg synchronizacji sprawdza w
  `beforeRun` przed `init()` (raz na pobyt z przodu i tło po nim – `Ctx.outside`, kasowane w `foreground(true)` i przez każdy
  znaleziony folder ICTTJ, także odmowę wyboru tego samego folderu – R1 G1-5; zejście w tło albo powrót w trakcie
  sprawdzania – `turn` – albo folder ICTTJ znaleziony w tym czasie – licznik `Ctx.inside` – pyta od nowa; znaleziony –
  przebieg pada przed wysłaniem i pobraniem, stan „error” z komunikatem, kopia zostaje) i tuż przed każdym wysłaniem
  (`beforePush` – od nowa, gdy od sprawdzenia przebiegu odpowiedź zniknęła albo zmieniły się `turn` / `inside`; znaleziony –
  nic nie wysłane, przebieg pada z komunikatem – R2 G1-5), `sendOnce` zawsze. Inny folder odmówiony, bo wysyłanie zmian
  trafiło na folder ICTTJ – `unsentText(n, Ctx.found)` (czekają na przeniesienie folderu poza ICTTJ, a gdy dziennik ICTTJ
  leży w samym folderze – na przeniesienie danych ICTTJ z folderu budżetu; nie na sieć). Komunikat `ictjFolderText` ze
  ścieżką dziennika (telefon – od głównego folderu OneDrive). Wyszukiwarka i kopia ICTTJ na telefonie (`find.ts`, `copy.ts`)
  nadal po samej nazwie.
- Testy: `FI_ICTJ_DIR`, `FI_ICTJ_APPDATA`, `FI_ICTJ_LAUNCH=dry`, `FI_ICTJ_INSTALLED` (ścieżka albo `none` – `findIctjExe` nie pyta
  komputera; pusta – pyta jak bez niej; E2E domyślnie `none`, laboratorium audytu pusta, T851); przykładowy folder ICTTJ tylko zanonimizowany.

Szczegóły i powody zmian: `docs/archiwum/claude-md-do-1.15.4.md` (Grep po nazwie funkcji), `docs/decyzje.md` (D) i `docs/decyzje-techniczne*.md` (T).
