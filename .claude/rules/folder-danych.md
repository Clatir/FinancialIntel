---
paths:
  - "src/main/**"
  - "src/preload/**"
  - "src/shared/paths.ts"
  - "src/shared/merge.ts"
  - "src/shared/records.ts"
  - "src/shared/migrations/**"
  - "src/shared/conflicts.ts"
  - "src/shared/remoteChanges.ts"
  - "src/shared/unsaved.ts"
  - "src/shared/ids.ts"
  - "src/renderer/store/data.ts"
  - "src/renderer/store/remote.ts"
  - "src/renderer/store/presence.ts"
  - "tests/fs/**"
  - "tests/unit/data-store.test.ts"
  - "tests/unit/merge.test.ts"
---

# Folder danych, proces główny, dwa komputery

- Proces główny jest jedynym właścicielem folderu (`main/datastore/` – `DataStore` po kolekcjach, wzór ICTTJ); okno
  zapisuje przez IPC paczkami (`saveRecords` / `deleteRecords`), zapis po nieudanym nigdy nie utyka (`settled`).
- Zapis atomowy, historia `.history/`, konflikt chmury → kopia `-KOMPUTER.json` i scalanie trójstronne (`merge.ts`,
  `resolveConflict`, `mergeConflict`). Kopia bez oryginału (brak pliku – `ConflictSide.missing`; kopia telefonu: „usunięte
  na komputerze, zmienione na telefonie”, D112 Q1): „Zachowaj oryginał” dalej odmawia (B45), a `discardCopy` zatwierdza
  usunięcie – wersja kopii do historii z powodem i `byImport` ostatniego usunięcia w historii (`latestRemoval` – 'delete' /
  'undo', późniejsza edycja go nie zasłania; 'undo' zostaje 'undo' – import nie pomija wiersza, T39; brak usunięcia –
  historia jeszcze w drodze – odmowa, nigdy „usunięcie użytkownika”) i `fromCopy` („Cofnij” usunięcia bierze `deletionKept`, nie ją); wpis zostaje w „Usunięte
  wpisy”; plik do Kosza; bez wersji w historii nic, Kosz odmówił – wersja cofnięta; nigdy `fi`, nieczytelna ani nowszy
  format (`ConflictSide.readOnly`, `copyDiscardable` – przycisk nieaktywny ze słowem `copyKeptText`). Id żywe pod inną
  ścieżką (zmiana daty) – `ConflictSide.moved`, „przeniesione na komputerze…”, wersja jako `discarded`, wpis zostaje.
  **Pułapka:** karta zależy od tego, czy id kopii żyje – `FileMap.copyIds` ustawia `metaDirty` przy zmianie takiego id.
- Różnice (`diffRecords`): lista z `id` po pozycjach, ale te same id w innej kolejności to zmiana całej listy (reguły importu
  z warunkami – decyduje pierwsza pasująca; wzór RD A6-02) – karta konfliktu, Historia, `decideRemote` nie widzą „bez różnic”.
  `merge3` (T886): kolejność bierze strona, która jako jedyna zmieniła ją względem znanej bazy (`mineOrders`, RD A6-02);
  obie różnie albo baza nieznana – `theirs`. **Pułapka:** kolejność nigdy nie jest konfliktem do wyboru – „Scal…” bez bazy
  bierze kolejność kopii, więc „Wersje mają tę samą treść.” tylko przy pustej liście różnic karty (`mergeIsClean`, `readableDiff`),
  a panel mówi to zdaniem z „Zachowaj tę wersję” (`mergeOrderNote` – `isOrderChange`, D148). Lista zmian (`ChangeList`: karta,
  Historia, okno zmian, odzyskanie) przy samej kolejności – „kolejność zmieniona” (`isOrderOnly`), nie „N pozycji → N pozycji”.
- Wpis albo plik nowszej wersji → tylko do odczytu (`NewerFileError`, `SettingsFileError` 'too-new'); nigdy nie nadpisuj.
  Wersja z historii też (`putVersion` / `putSettings` – `inThisFormat`: nowsza odmawia, starsza migrowana; FOL-4).
- Nadpisanie bez wersji w historii (B112, FOL-1): „Zachowaj kopię” / „Scal” przy czytelnym oryginale, przywrócenie wersji
  i nadpisanie drugiego pliku tego id (`keepDuplicate`) odmawiają (`notKeptText`), nic nie zapisane; zwykły zapis – nie.
- Start budżetu (T446): `writeStart` – rekordy startu zbudowane i sprawdzone schematem przed nim, `fi.json` z
  `budget.start` pierwszy (następny zapis `fi.json`, po 15 s komunikat, czeka dalej; decyzja o `fi.json` czeka – odmowa;
  budżet już działa – `running`, nic nie zapisane, a start z drugiego komputera zamyka kreator ze słowem; `fi.json` z
  `updatedBy` tego komputera to przywrócenie tutaj – słowo bez drugiego komputera – T51, T633),
  do okna dopiero z odpowiedzią folderu i od razu z rekordami (`apply`, zwykły autozapis z ponowieniem); odmowa nie zmienia
  niczego ani w folderze, ani w oknie. Zapisy w tle wstrzymane od kliknięcia; rekordy startu na tym komputerze
  (`startLeft`, `fi.start.left:`) do zapisu każdego w folderze – czekają na nie zapisy w tle, po ponownym otwarciu baner
  „Dokończ” (`finishStart`). **Pułapka:** `apply` robi tylko zmiany w pamięci – nigdy `flushSaves` / `saveFirst` /
  `unsavedNote` (czekałby na siebie).
- **Zapis nigdy nie zakłada folderu danych** (AP-1, T314): każdy zapis pod korzeniem idzie przez
  `writeFileAtomic(…, within)` / `writeZipFile(…, within)` / `mkdirWithin` (nowy zapis do folderu – też obecność, historia,
  ZIP w `backups/`); `within` obowiązkowy, `null` tylko poza folderem danych; zwykłe `fs.mkdir(…, { recursive: true })` pod
  korzeniem to błąd (folder-widmo). Nowa metoda zapisu `DataStore` – przez `writing()` (sprawdza `fi.json`, błąd
  zniknięcia → `FolderUnavailableError` i `onStatus`).
- Niedostępność: `stale()` co `FI_FOLDER_CHECK_MS` w spoczynku, próba zapisu przy otwarciu (`writeBlocked`, T316); brak
  korzenia nie jest „usunięty na innym komputerze”; powrót liczy tylko odświeżenie, które folder przeczytało (nieudane
  zostawia go niedostępnym – T334); obserwator od nowa po każdym odświeżeniu (`folderSeen` w `finally`).
- **Pułapka (przegląd AP-1):** na Windows i OneDrive EPERM bywa chwilowy (antywirus, synchronizacja) – sprawdzenie
  „tylko do odczytu” ponawia każdy krok krótko tylko przy otwarciu i powrocie (w spoczynku i w kolejce raz, bez czekania
  – folder naprawdę tylko do odczytu sprawdzany co 5 s, T335) i ocenia tylko krok zapisu, nigdy sprzątanie; nie zakłada
  własnych plików – zakładanie sprawdza zapis obecności tego komputera (`DataStoreOptions.presence`, T316), ale blokuje
  tylko odmowa założenia nowego pliku – krok naszego zapisu (`AtomicWriteError.step` – 'dir' / 'create', `atomicFailure`
  także przez `cause`; nigdy `WeakMap` po obiekcie błędu), nigdy pole `syscall` błędu; jeden plik, którego nie da się zastąpić, nigdy nie blokuje folderu (własny plik obecności tylko do odczytu zapis
  naprawia sam – T337). Każdy zapis i usunięcie obecności w main – przez `PresenceKeeper` (`write` / `clear` / `beat`, po
  kolei w folderze; usunięcie sprawdza trzymanie w swojej kolejce), nigdy `writePresence` / `clearPresence` wprost;
  kolejka uruchamia tylko własne zapisy keepera (treść z `content`) – nie dawaj jej operacji wołającego (czekałaby na
  siebie). Zamknięcie czeka na usunięcie (`clearAtClose`): zmiana folderu najwyżej `PRESENCE_CLEAR_MS`, dalej idzie w tle;
  wyjście z aplikacji – w limicie wyjścia (`quitBy`; proces kończy się zaraz potem, usunięcie w tle by nie doszło). Błąd
  heartbeatu nie jest połykany – w logu na początku i końcu serii, seria per folder (zamknięcie ją kończy).
- Usuwanie: plik z wersją w historii usuwany od razu, bez niej – do Kosza; `removeRecord` odmawia przy drugiej kopii id.
  Kosz (`moveToBin`, `datastore/trash.ts`, T706) nigdy nie przechodzi w usunięcie na stałe: plik chwilowo trzymany –
  ponowienia, Kosz odmawia (dysk bez Kosza) – plik zostaje, `TrashRefusedError` mówi to sam (`discardCopy` go nie opakowuje).
  Konflikt: „Zachowaj oryginał” nigdy nie wyrzuca kopii nowszej wersji (`keepOriginalRefusal` – też kopia bez rekordu,
  'too-new' zostaje przy kopii i daje `ConflictSide.readOnly`; przycisk nieaktywny z tym słowem), uszkodzona – może;
  kopia nieczytelna teraz to problem, nie kopia; strona, której `stat` pada (nie ENOENT), wstrzymuje decyzję
  (`freshConflict`, „decyzja wstrzymana”). Przy odmowie Kosza – nic nie zapisane,
  wersja kopii zostaje w historii (B44; `drop` przy pełnej historii zgubiłby najstarszą) i komunikat to mówi;
  „Zachowaj kopię” / „Scal” – Kosz zawsze po zapisie (przed nim nieudany zapis zostawiłby wybraną wersję tylko
  w Koszu): odmowa – decyzja zostaje, `ConflictBinError` niesie zmianę
  (`change`, `settingsWritten`) – `conflictDecision` w main wysyła ją do okna (log raz). Ponowna próba bez nowych migawek
  (`newestIs`) i bez ponownego zapisu, gdy oryginał ma już wybraną treść (`sameContentAs`) – tylko Kosz.
- **Kopia o treści oryginału (T1030)** znika sama: okno prosi raz na kopię (`features/sync/sameCopies.ts` – komputer w użyciu,
  `writesInBackground`), main czyta oba pliki od nowa (`discardSameCopies`: `freshConflict` → historia → Kosz, oryginał
  nietknięty); po odmowie zostaje zwykłym konfliktem. Każda różnica poza stemplami zapisu – do decyzji.
- Pasek konfliktu (T1031): tekst tylko z `conflictNotice` (kwoty przez podaną funkcję – ukryte), „nowsza” tylko z
  `newestPair` / `newestOnShown` (ta sama reguła co karta), „Cofnij” – `putVersions` starszej, gdy wpis jest `asLeft`.
- Kanały historii (okno i telefon) wołają `DataStore.history*` – rodzaj tylko kolekcja albo `fi`, id i powód zwykłe
  (`historyKindOf` / `historyIdOf` / `historyReasonOf`, `HistoryRequestError`, T705); `RecordHistory.dir()` odmawia też.
- **Dysk przed pamięcią (T630–T632):** zapis, usunięcie i przywrócenie wersji najpierw `onDisk` (`stat`, przy różnicy odczyt
  z `withRetry`; ten sam `stat` nic nie mówi, gdy plik ma zniknąć – usunięcie, przywrócenie, stary plik zmiany daty – albo
  czas pliku jest zgrubny, `coarseTime`: wtedy też odczyt i hash; tak samo `loadFile` – plik zgłoszony przez obserwatora
  zawsze, pełne sprawdzenie `rescanAll` tylko przy świeżym czasie, `COARSE_RECHECK_MS`, inaczej łamie W21; ta sama treść –
  ten sam stan, nieudany odczyt – stan bez zmian) – wersja z drugiego urządzenia, której obserwator jeszcze nie zgłosił, idzie do kopii `-zewnetrzna-`
  (zapis) albo do historii (`keptVersion`), nigdy tylko wersja z pamięci; odczyt, który pada (nie ENOENT), plik nowszej
  wersji albo plik, który przestał być tym wpisem – odmowa (`unavailableText`, `NewerFileError`), autozapis ponowi.
  **Pułapka:** wersji z dysku nie wkładaj w trakcie zapisu do `this.files` – poszłaby do okna jako zmiana tego komputera
  (`origin` 'local'); pokaże ją odświeżenie. Plik, który na dysku jest już innym wpisem (inne id) – zapis też odmawia
  (`OtherRecordError`), plan miesiąca czeka jako kopia `-KOMPUTER.json` (`monthCopy`, B46). Stary plik po zmianie daty,
  którego nie dało się usunąć (`removeOld`), czeka w `leftovers` z hashem treści z dysku sprzed zapisu i znika przed
  następnym zapisem / usunięciem wpisu – tylko z tą treścią (czas pliku i odświeżenie bez znaczenia, B111); w
  przywróceniu wersji (`putVersion`) po udanym zapisie to ostrzeżenie w logu, nie błąd.
- Kopie ZIP: dzienne (14) i tygodniowe (8), przed importem (10), przed migracją; pełna kontrola folderu przed kopią
  dzienną i ręczną (`checkedData`); nieczytelny rekord przerywa kopię. Rotacja nigdy nie psuje kopii (T875): każdy stary
  ZIP osobno z `withRetry`, błędy w `rotateErrors` – log „backup rotate failed” w `index.ts` (`backup.ts` jedzie do
  telefonu przez `store.ts` – bez `main/log`), zablokowany plik czeka na następną rotację. Stare kopie (D149): jeden próg
  ≥ 3 dni kalendarzowych w powiadomieniu i Ustawieniach (`shared/backupAge.ts`); folder niedostępny – wiek ostatniej
  znanej kopii tego folderu kopii (`config.json` `lastBackups`, nigdy starszą w miejsce nowszej), nie „Brak kopii.”.
- Dwa komputery (nigdy jednocześnie): obecność `.presence/` (`presence.ts`; heartbeat co minutę w użyciu, co 5 min
  w zasobniku); zapisy w tle tylko „w użyciu” (`writesInBackground`; telefon – po pełnej synchronizacji, `telefon-sync.md`); zmiany z drugiego komputera rozstrzygane paczką –
  okno liczy lokalne zmiany przy pokazaniu (`localEditsOf`, także edycja po „Później”; domyślnie wtedy „Scal” – T634).
- Zamykanie: `flushSaves` w rundach, zapisy w tle wstrzymane (`holding`); pytanie o niezapisane podaje przyczynę
  (`unsavedQuestion`), main loguje ją przed pytaniem.
- Inny folder (`switchFolder`, D148 – ICTTJ 1.38.0): niezapisane przez nieudany zapis – folder sprawdzony od razu (`rescan`
  zwraca `status()`, null – nie wiadomo; wtedy ostatni stan okna); niedostępny – pytanie „N niezapisanych zmian przepadnie”
  (`store/discardAsk.ts`, `DiscardUnsavedDialog`, N bez zmian nowszej wersji), „Anuluj” = `cancelled` bez słowa; zgoda –
  `pauseSaves` (`savesPaused`: `runSave` / `runSaveMany` nic nie wysyłają) do nowej migawki (`applySnapshot` zdejmuje),
  otwarcie anulowane / nieudane / z błędem – `unpauseSaves` (zapis od razu, `resumeSaves`). Folder jest – drugi zapis, potem
  odmowa; decyzje z drugiego komputera i „Zmień mimo to” – zawsze odmowa, bez sprawdzania. **Pułapka (przegląd R1):** zapis
  w locie poprzedniego folderu odpowiada po nowej migawce – `snapshotGen` (`applySnapshot` liczy w górę, czyści `inFlight`,
  `sending`, `decidedMidSave`); odpowiedź spod wcześniejszej migawki `runSave` / `runSaveMany` porzucają (bez `applySaved`,
  `adoptSaved`, błędu, ponowienia i licznika `pending`).
- Ustawienia komputera w `userData/config.json` (`config.ts`, nie w folderze danych); jedna droga zmian – `changePrefs`
  w main, rozsyłana do wszystkich okien. Zmiana działa przed zapisem (także wpis autostartu – `changeTray`), nieudany
  zapis ponawia się sam, a okno pokazuje stan z pamięci main; pola ważne dopiero po zapisie (`ONLY_ONCE_SAVED` – folder
  kopii, ICTTJ, token, aktualizacje) `update` cofa do stanu pliku z `ConfigNotSavedError` – handler stosuje zmianę dopiero
  po udanym `await config.update` (przegląd N5, T433, T434). Odczyt zdejmuje BOM (`stripBom`, `@shared/json` – T876);
  brak albo uszkodzony plik → najnowszy cały `.config.json.tmp-*` (`restoredFrom`, zapisany jako config.json; nieudany
  zapis – `.tmp-` zostaje); po odczycie sieroty `.tmp-` znikają w kolejce zapisów – tylko instancja główna, nigdy przy
  `loadFailed` (T877). Wyjście: `window-all-closed` po `closeStore` czeka na `config.flush()` (także zaległe ponowienie)
  najwyżej `CONFIG_FLUSH_MS` (T878). **Pułapka (T874):** `getLoginItemSettings` na Windows tylko ze ścieżką w cudzysłowie
  (`loginReadPath`) – gołą ze spacją Electron ucina i `launchItems` wraca puste; `setLoginItemSettings` dostaje gołą.
- Odświeżanie: `RefreshQueue` (jedno naraz, zaległe łączone), watcher + `pollMs`; nieczytelny plik → `readError` i
  ponowny odczyt.
- **Powiadomienia procesu głównego (SY.16, T900–T901):** własne (kopie, „Aktualizacja czeka”) tylko przez `appNotify` –
  w ciszy nocnej z `fi.json` (`settings.orders.quietHours`, bez folderu 23:00–05:00) czekają, jedno na `tag` (najnowsze),
  i przychodzą przy pierwszym sprawdzeniu po niej (co minutę, gdy coś czeka, i na `powerMonitor` 'resume'); decyzja czysta
  `releaseNotices` (`shared/systemNotice.ts`). `systemNotify` wprost tylko kanał `notify` okna (okno samo szanuje ciszę –
  `dueNotices`) i zaległe po ciszy; „Kopie zapasowe nie powstają” w ciszy nie ustawia `backupNoticeDay` – powie je
  następne sprawdzenie kopii po niej (z wiekiem z tej chwili; kopia zrobiona w nocy – nic). Tytuł i treść ucinane między
  słowami z „…” (`clipText`, 120 / 500 znaków). Pilnuje `tests/unit/sy16-system-notice.test.ts`.
- OneDrive „tylko online”: `threadpool.ts` importowany pierwszy w `index.ts` (`UV_THREADPOOL_SIZE` 32),
  `READ_CONCURRENCY` 24; postęp otwarcia z „Przerwij” (`ReadTracker`).
- Plik w chmurze (dryf 21.12.2026, ICTTJ K2, T870): skan folderu (`loadFile(rel, true)` w `scanAll`, `rescanAll`,
  `rescanPaths` z więcej niż `READ_CONCURRENCY` plikami) ponawia tylko kody blokady, kod chmury (UNKNOWN, EIO,
  ETIMEDOUT…) – jedna próba (offline tysiące plików „tylko online” nie mnożą czasu otwarcia ani odświeżeń; przeglądy R1,
  R2); w skanie plik po nieudanym spojrzeniu (`statFailed`, `readFailed`, problem z `readError`) – jedna próba, fi.json
  zawsze pełne `READ_RETRYABLE` (R3). Każdy inny odczyt (kilka plików z obserwatora, `loadFile` poza skanem – `keepCopy`,
  `monthCopy`, `setAsideProblem`, `freshConflict`; `readOrRefuse`, ZIP) – pełne `READ_RETRYABLE`, bez skrótów skanu;
  zapis dalej tylko na kodach blokady. `stat` znanego pliku, który pada inaczej niż ENOENT / ENOTDIR, zostawia plik, jak
  był – nigdy „usunięty”. Czytane tylko pliki `.json`
  kolekcji i korzenia (`isStoreFile` – desktop.ini, notatka nigdy nie są czytane ani problemem). ZIP: błąd z nazwą pliku
  (`unreadableFileOf` – powiadomienie B123 i Ustawienia mówią wtedy o pliku, nie o folderze kopii), `zipFolder` próbuje
  drugi raz po 1,5 s; EPERM pliku w trakcie usuwania = zniknął tylko, gdy `lstat` mówi ENOENT.
- Widoki magazynu przyrostowe (`FileMap`) – testy porównują je z pełną przebudową (`FI_VERIFY_VIEWS`).
- Folder ICTTJ nigdy nie jest folderem danych ani folderem kopii FI – także folder w nim i folder z `fi.json` obok
  dziennika ICTTJ (T627): `ictjJournalOver` (`main/ictj/boundary.ts` – sam folder i foldery nad nim; rodzic, którego nie
  da się sprawdzić, nie jest ICTTJ – B120; sam folder, którego dziennika nie da się sprawdzić (EBUSY, UNKNOWN) – nic nie
  zapisane, odmowa jako 'unavailable' z `dir` i `remembered` (`ictjRefusal`: ekran folderu ponawia sam, także folder z
  `fi.json`), w folderze nieczytelnym – jego własna odmowa) w `openFolder` (też podfolder `FinancialIntel` –
  `ictjJournalAt`), `repairSettings` i folderze kopii; komunikat `ictjRefusalText` ze ścieżką dziennika. Dziennik po treści,
  nie po nazwie (T628 – `ictj.md`); `inspect` daje 'ictj' tylko bez `fi.json` (dane FI obok dziennika to dla odczytu
  'data' – odmawia otwieranie), dziennik nie do sprawdzenia – 'unavailable'.
- Nowa kolekcja: układ w `paths.ts` (`COLLECTIONS` / `LAYOUTS`), `records.ts`, wpis w migracjach, etykiety w
  Synchronizacji, historii i odzyskaniu z kopii.
- Pola addytywne bez podbijania `SCHEMA_VERSION`; zmiana nieaddytywna: `SCHEMA_VERSION` + krok w `migrations/` + test.

Szczegóły i powody zmian: `docs/archiwum/claude-md-do-1.15.4.md` (Grep po nazwie funkcji), `docs/decyzje.md` (D) i `docs/decyzje-techniczne*.md` (T).
