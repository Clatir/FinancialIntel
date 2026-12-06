# Obszar M – proces główny Electron i bezpieczeństwo

## Pokrycie
- **Przeczytane w całości:** `src/main/index.ts` (1866 linii), `config.ts`, `detach.ts`, `log.ts`, `loginItem.ts`,
  `quick.ts`, `threadpool.ts`, `tray.ts`, `bankFiles.ts`, `update/updater.ts`, `update/apply.ts`, `update/download.ts`,
  `export/pdf.ts`, `export/xlsx.ts`, `ictj/source.ts`, `ictj/reader.ts`, `ictj/locate.ts`, `src/preload/index.ts`,
  `src/shared/api.ts`, `shared/update.ts`, `shared/releaseNotes.ts`, `shared/plainError.ts`, `electron-builder.cjs`,
  `electron.vite.config.mts` (wstrzykiwanie CSP), `src/renderer/index.html`, `main/datastore/atomic.ts`,
  `main/datastore/history.ts`, `main/datastore/backup.ts`, testy `tests/fs/updater.test.ts`, `tests/update/helper.spec.ts`,
  `tests/update/util.ts`, `tests/update/windows-update.spec.ts`; diff 1.24.0 w `src/main/ictj/` (zmiana z 05.12).
- **Częściowo (miejsca, do których prowadzą kanały IPC):** `main/datastore/store.ts` (`inspect`, `abs`, `saveRecord` /
  `writeRecord`, usuwanie, historia, `trashFile`, `resolveOne`, `putVersion`, migracja, `zipData`), `restore.ts`
  (`eachEntry`, `extractZip`, `unpackBackup`), `presence.ts` (`clear*`), `shared/paths.ts` (`sanitizeRelPath`,
  `isIgnoredPath`), `shared/ictj.ts` (`ictjSnapshotOf`, `oneEntryPerId`), `shared/export/budget.ts` (`toCsv`,
  `reportHtml`), `shared/export/xlsx.ts` (typ komórek), `shared/machine.ts` (`patchMachinePrefs`), użycia
  `showPath` / `openExternal` / `historyKeep` / `trashProblemFile` w rendererze (Grep).
- **Nie sprawdzone:** zachowanie na prawdziwym Windows (PowerShell, `shell.trashItem`, powiadomienia, okna zapisu) – brak
  Windows i PowerShell w tym środowisku; kod ICTTJ (nie ma go na maszynie – założenia o nim nazwane wprost);
  `datastore/watch.ts` i reszta `store.ts` (obszar folderu danych); `src/mobile/host` (obszar telefonu). E2E nie uruchamiane.
- Testy próbne (usunięte z repozytorium, kopie w `docs/przeglad-1.24.0/proby/M/`): `_proba-M-historykind.test.ts` (2/2 zielone –
  potwierdzają M-1), `_proba-M-configreject.test.ts` (1/1 – potwierdza M-8). `git status` bez moich plików.

## Znaleziska

### M-1 · medium · Kanały historii przyjmują `kind` bez sprawdzenia – `historyKeep` z `..` kasuje na stałe rekordy ponad 40 w dowolnym folderze budżetu
- Gdzie: `src/main/index.ts:1064-1067` (`historyList`, `historyRead`, `historyDeleted`, `historyKeep` – argumenty prosto
  do magazynu); `src/main/datastore/store.ts:1993-1997` (`historyKeep` bez sprawdzenia rodzaju);
  `src/main/datastore/history.ts:51-53` (`dir()` = `join(root, '.history', kind, safeId(id))` – `id` czyszczone, `kind`
  nie), `:60-86` (`snapshot`), `:101-104` (`prune` usuwa najstarsze `*.json` ponad 40 w `dir`), `:139-142` (`read`).
  Telefon: `src/mobile/host/host.ts:501-502` (to samo wywołanie, lustro potem wysyła usunięcia do OneDrive – założenie,
  nie sprawdzałem ścieżki wysyłki).
- Scenariusz: kod w oknie (dowolny skrypt w rendererze – dziś nie znam drogi wstrzyknięcia, zob. „Sprawdzone”) woła
  `window.fi.historyKeep('../transactions', { id: '2026' }, 'discarded')` → `dir` = `<budżet>/transactions/2026`, zapis
  pliku `<czas>_discarded_xxxx.json` (w środku folderu danych, więc `mkdirWithin` przepuszcza) → `prune` zostawia 40
  najnowszych nazw, resztę usuwa `removeFile` – bez historii, bez Kosza. Rok ze 100 operacjami: 61 operacji znika na stałe.
  To samo `('..', { id: 'containers' | 'goals' | 'scheduled' | 'loans' | 'months' })`. Odczyt: `historyList` /
  `historyRead` z `kind` = `../../…` czytają JSON spoza `.history/` (dowolny folder na dysku, plik z polem `record`).
  Poza folderem budżetu zapis odrzuca `mkdirWithin` (`atomic.ts:57`) – to dobrze, ale w jego obrębie nic.
- Dowód: test próbny `_proba-M-historykind.test.ts` (wynik: 2 passed) –
  ```ts
  const h = new RecordHistory(root, 'PC', () => new Date().toISOString())
  const file = await h.snapshot('../transactions' as never, { id: '2026' }, 'discarded')
  expect(file).toContain(join('transactions', '2026'))
  expect(readdirSync(year).length).toBe(40)      // było 100 plików operacji
  // historyList('../../…/tmp/x/..', 'x') zwraca ['secret.json'] spoza .history/
  ```
- Pewność: wysoka co do mechanizmu; waga obniżona, bo wymaga wykonania kodu w oknie (CSP `script-src 'self'`, brak
  `innerHTML` / `dangerouslySetInnerHTML` w `src/renderer`, `src/shared`, `src/mobile`).
- Założenia: renderer to jedyny wołający; inne kanały ścieżkowe (`showInFolder` – `sanitizeRelPath`, `trashProblemFile`
  – tylko znany plik problemu, `backup*` – tylko ścieżka z listy) są pilnowane – sprawdziłem w kodzie.
- Propozycja poprawki: w `RecordHistory.dir()` (jedno miejsce, obejmuje też telefon) przyjmować tylko `COLLECTIONS` + `'fi'`
  (inaczej błąd); w `index.ts` sprawdzanie `kind` / `collection` przy wejściu (najlepiej wspólne schematy zod kanałów,
  zob. Zalecenia). Ryzyko: znikome – renderer woła tylko z prawdziwymi kolekcjami (`store/data.ts:479, 489, 530`).
- Test, który dziś pada: `snapshot('../transactions', …)` ma zwrócić `null` i nie ruszyć plików; `list('../x', …)` – `[]`
  (albo błąd); w `tests/fs` – `DataStore.historyKeep('../transactions', …)` odrzucony, liczba plików roku bez zmian.
- Widoczne dla użytkownika?: nie.

### M-2 · minor · `psLiteral` nie podwaja typograficznych apostrofów – ścieżka z „’” psuje skrypt podmiany / statusu aktualizacji
- Gdzie: `src/main/update/apply.ts:23-25` (`psLiteral` podwaja tylko `'`); użycia ze ścieżkami: `:58` (log), `:137-138`
  (exe portable, `.update`), `:228` (plik skryptu w `%TEMP%`), `:237`.
- Scenariusz: PowerShell traktuje U+2018 ‘, U+2019 ’, U+201A ‚, U+201B ‛ jak apostrof (specyfikacja języka,
  „single-quote-character”). Exe portable w `C:\Users\Jan\Programy Jana’s\Financial-Intel-portable.exe` (albo nazwa
  profilu z ’ – wtedy także `%TEMP%` i `logs\update.log`) → `'…Jana’` kończy literał, reszta to błąd składni →
  `[scriptblock]::Create($s)` rzuca, pomocnik nic nie robi i nic nie loguje (funkcja `Log` jeszcze nie istnieje). Main loguje
  „installing update X”, aplikacja się zamyka; przy „Uruchom ponownie i zaktualizuj” już nie wraca. Przy następnym starcie
  `init` uznaje plik za ważny (`updater.ts:166`) → „Aktualizacja czeka” i ta sama porażka przy każdym zamknięciu;
  w `%TEMP%` zostaje po pliku `.ps1` na próbę.
- Dowód: rozumowanie bez testu (brak PowerShell na tej maszynie); test Windows `tests/update/helper.spec.ts:19` sprawdza
  tylko ASCII `O'Neil` i polskie litery.
- Pewność: średnia-wysoka (zachowanie tokenizera PowerShell znane ze specyfikacji, niesprawdzone tu); rzadkość ścieżki –
  wysoka.
- Założenia: ścieżka użytkownika z takim znakiem (rzadkie: Eksplorator sam ich nie wstawia, ale wklejona nazwa – tak).
- Propozycja poprawki: `text.replace(/['\u2018\u2019\u201A\u201B]/g, (q) => q + q)`. Ryzyko: brak.
- Test, który dziś pada: jednostkowy `psLiteral('a’b') === "'a’’b'"`; Windows – `helper.spec.ts` z folderem `O’Neil`.
- Widoczne dla użytkownika?: nie (poprawka tylko naprawia aktualizację).

### M-3 · minor · Granica ICTTJ – trzy miejsca bez sprawdzenia folderu ICTTJ
- Gdzie: (a) `src/main/datastore/store.ts:477-478` (`inspect`: `fi.json` wygrywa z `journal.json`) +
  `src/main/index.ts:707, 912-915` (`insideIctj` sprawdza tylko foldery **nadrzędne**, sam folder – tylko przez `kind`);
  (b) `src/main/index.ts:1151-1181` (`exportZip`, `saveTextFile`, `saveXlsx`, `savePdf` – ścieżka z okna zapisu bez
  sprawdzenia, w odróżnieniu od `setBackupDir` `:1281`); (c) `index.ts:1004-1010` (`repairSettings` zapisuje `fi.json` bez
  sprawdzenia ICTTJ, przed `openFolder`); poboczne: `pickImportFile` `:1255-1258` (folder ICTTJ jako obserwowany folder
  importu, potem `trashBankFile` `:1268` przenosi plik do Kosza).
- Scenariusz: (a) folder z `fi.json` i `journal.json` (np. ICTTJ założył dane w `OneDrive\FinancialIntel` wskazanym
  omyłkowo w ICTTJ – zakładam, że ICTTJ na to pozwala) otwiera się jako budżet FI; FI pisze w nim obecność, historię,
  rekordy, `backups/` – czyli w folderze danych ICTTJ. (b) Okno zapisu bez folderu w `defaultPath` otwiera się w ostatnio
  odwiedzonym folderze aplikacji (zachowanie Windows – założenie); po wskazaniu folderu ICTTJ w „Ustawienia → ICTTJ” jeden
  Enter przy eksporcie zapisuje `Financial-Intel-…zip` / CSV / PDF do folderu danych ICTTJ.
- Dowód: kod jak wyżej; test E2E `tests/e2e/smoke.spec.ts:150-169` sprawdza tylko folder ICTTJ i jego podfolder bez `fi.json`.
- Pewność: wysoka co do kodu; niska co do częstości (a) – zależy od ICTTJ, którego nie widziałem.
- Założenia: ICTTJ pozwala założyć dane w folderze z innymi plikami; Windows proponuje ostatni folder w oknie zapisu.
- Propozycja poprawki: w `openFolder` / `repairSettings` – `journal.json` w samym folderze = odmowa jak dla `'ictj'`
  (niezależnie od `fi.json`); dla zapisów z okien dialogowych wspólna funkcja „nie w ICTTJ” (`insideIctj` + sam folder).
  Ryzyko: małe; (a) zmienia zachowanie – folder mieszany przestaje się otwierać (decyzja D – zaproponować komunikat).
- Test, który dziś pada: `openDataDir(folder z fi.json i journal.json)` → `ok: false`, `problem: 'ictj'`, lista plików bez
  zmian; `saveTextFile` z atrapą okna zwracającą ścieżkę w folderze ICTTJ → odmowa.
- Widoczne dla użytkownika?: tak dla (a) i (b) – nowa odmowa (wymaga D).

### M-4 · minor · `insideIctj` rozpoznaje ICTTJ po samej nazwie `journal.json` w dowolnym folderze nadrzędnym – zły komunikat, budżet się nie otwiera
- Gdzie: `src/main/index.ts:912-915` (każdy przodek aż do dysku, sam test istnienia pliku), `:707-708` (komunikat),
  `src/shared/paths.ts` / `store.ts:478` (`ICTJ_FILE`).
- Scenariusz: w `Dokumenty\` (folder domyślny bez OneDrive to `Dokumenty\FinancialIntel` – `index.ts:213`) albo w katalogu
  głównym OneDrive leży obcy `Journal.json` (np. rozpakowany eksport innej aplikacji; Windows nie rozróżnia wielkości
  liter). Start: `loadCurrent` → `openFolder(zapamiętany)` → „To folder danych ICT Trade Journal – Financial Intel nigdy
  w nim nie zapisuje. Wybierz inny folder.” – o folderze, który jest budżetem FI. Użytkownik, idąc za komunikatem,
  zakłada nowy budżet gdzie indziej (rozdzielenie budżetu – stary nietknięty, ale niewidoczny).
- Dowód: rozumowanie bez testu (`insideIctj` nie jest eksportowana); kod jednoznaczny.
- Pewność: wysoka co do mechanizmu, niska co do częstości.
- Założenia: obcy plik o tej nazwie w przodku folderu danych.
- Propozycja poprawki: mocniejszy odcisk ICTTJ (np. `journal.json` z polem, które ICTTJ zawsze zapisuje, albo obecność
  `payouts/` / `trades/` obok) i komunikat podający ścieżkę znalezionego `journal.json`. Ryzyko: słabszy odcisk
  przepuści prawdziwy folder ICTTJ – dlatego co najmniej komunikat ze ścieżką (koszt S, bez ryzyka).
- Test, który dziś pada: folder danych `X/FinancialIntel` z obcym `X/journal.json` (`{}`) → dziś odmowa; po poprawce
  komunikat zawiera `X\journal.json` (albo folder się otwiera przy mocniejszym odcisku).
- Widoczne dla użytkownika?: tak (tekst komunikatu / zachowanie – D).

### M-5 · minor · `ELECTRON_RENDERER_URL` działa w spakowanej aplikacji, a ICTTJ dostaje całe środowisko FI
- Gdzie: `src/main/index.ts:1626, 1737` (okno główne), `:1803-1806` (szybki wpis), `:1733` (panele) – brak
  `!app.isPackaged`; `:1390` (`shell.openPath(exe)` – proces ICTTJ dziedziczy środowisko FI); pokrewne `:288, 303`
  (`FI_UPDATE_URL` = dowolny serwer aktualizacji z `http`).
- Scenariusz: (1) FI w trybie deweloperskim (`npm run dev` – electron-vite ustawia `ELECTRON_RENDERER_URL` procesowi
  Electron) → „Otwórz ICTTJ” → zainstalowany ICTTJ dostaje `ELECTRON_RENDERER_URL=http://localhost:5173`; jeśli ICTTJ ma
  ten sam kod, z którego FI został przeniesiony (`index.ts:1` „adapted from ICTTJ src/main/index.ts”), ładuje renderer FI
  ze swoim preloadem – zepsute okno ICTTJ (co dalej, zależy od preloadu ICTTJ – nie widziałem). (2) Spakowany FI
  uruchomiony z taką zmienną (np. z innej aplikacji w trybie deweloperskim) ładuje cudzy adres z pełnym `window.fi`
  (odczyt i zapis budżetu).
- Dowód: kod jak wyżej; wzór electron-vite używa `is.dev && process.env.ELECTRON_RENDERER_URL`.
- Pewność: wysoka co do FI; niska co do skutków w ICTTJ.
- Założenia: kod ICTTJ jak w FI; użytkownik uruchamia FI w trybie deweloperskim (CLAUDE.md: praca lokalna w Antigravity).
- Propozycja poprawki: `const devUrl = !app.isPackaged ? process.env.ELECTRON_RENDERER_URL : undefined` (E2E spakowanej
  aplikacji tej zmiennej nie używa); ICTTJ startować `spawn(exe, [], { detached: true, env: bez ELECTRON_* i FI_* })`.
  `FI_*` muszą zostać (CI Windows na spakowanej aplikacji). Ryzyko: małe.
- Test, który dziś pada: E2E `ictj.spec.ts` z `FI_ICTJ_LAUNCH=dry` rozszerzone o zapis środowiska przekazanego do startu
  ICTTJ (bez `ELECTRON_RENDERER_URL`).
- Widoczne dla użytkownika?: nie.

### M-6 · minor · Wyjście z aplikacji nie czeka na otwieranie folderu ani kopię dzienną w toku
- Gdzie: `src/main/index.ts:1834-1842` (`window-all-closed` → `closeStore(true)` → `app.quit()`), `:492-513`
  (`closeStore` czeka tylko na kolejkę `store.idle()`), `:438-458` (`dailyBackup` – `zipData` poza kolejką,
  `store.ts:2129-2133`), `:812-848` (otwarcie w toku po zamknięciu okna dalej ustawia `store`, zegary, obecność; nikt nie woła
  `opening?.abort()` przy zamykaniu); `src/main/datastore/zip.ts:249-275` (plik tymczasowy obok celu);
  `src/shared/paths.ts:69` (`backups/` pomijane przez skaner, więc `cleanupTempFiles` go nie widzi).
- Scenariusz: (a) zamknięcie aplikacji („Zakończ” / zamykanie bez zasobnika) w pierwszych sekundach po otwarciu folderu,
  gdy kopia dzienna pakuje folder (pełne odświeżenie + ZIP, na OneDrive „tylko online” – długo) → proces kończy się w środku
  `writeZipFile` → w `backups/daily` zostaje ukryty `.RRRR-MM-DD.zip.tmp-xxxx` (do dziesiątek MB, synchronizowany przez
  OneDrive), nikt go nie usuwa. (b) zamknięcie okna w trakcie otwierania folderu (długie otwarcie z „Przerwij”) →
  `closeStore` nie ma czego zamknąć, `app.quit()`; otwarcie, jeśli zdąży, zapisało już obecność (próba zapisu `writeProbe`)
  – zostaje plik obecności; drugi komputer widzi ten jako uruchomiony przez okno obecności.
- Dowód: rozumowanie bez testu (kod jak wyżej).
- Pewność: średnia (okno czasowe krótkie; przy domyślnym „zamykaj do zasobnika” wyjście jest rzadkie).
- Założenia: brak sprzątania tymczasowych plików w `backups/` gdzie indziej (Grep `tmp-` – tylko `cleanupTempFiles`
  ze skanu folderu).
- Propozycja poprawki: przy wyjściu `opening?.abort()` i czekanie na `backupRun` w limicie `QUIT_DRAIN_MS`; sprzątanie
  starych `.*.tmp-*` w podfolderach kopii przy `runBackups`. Ryzyko: małe (dłuższe zamykanie najwyżej o limit).
- Test, który dziś pada: `runBackups` z plikiem `.2026-12-01.zip.tmp-abcd` starszym niż godzina w `daily/` → po biegu go nie
  ma.
- Widoczne dla użytkownika?: nie.

### M-7 · minor · `trash()` przy nieudanym Koszu usuwa plik na stałe, a okno mówi „Plik przeniesiony do Kosza.”
- Gdzie: `src/main/index.ts:399-407` (`catch` → `withRetry(fs.rm)`), użycia `store.ts:1919, 1958, 1970`; komunikat
  `src/renderer/features/sync/SyncPage.tsx:323`.
- Scenariusz: plik problemu (uszkodzony, nieznany, także „zapisany przez nowszą wersję”) albo nieczytelna strona konfliktu
  na dysku bez Kosza (udział sieciowy, część dysków wymiennych) albo ze ścieżką za długą dla Kosza, albo chwilowo trzymany
  (OneDrive, antywirus – `trashItem` pada od razu, `fs.rm` ponawia do skutku) → plik usunięty bezpowrotnie; toast
  „Plik przeniesiony do Kosza.” – użytkownik liczy, że go odzyska.
- Dowód: rozumowanie bez testu (kod jednoznaczny; zachowanie `trashItem` na Windows – założenie).
- Pewność: średnia.
- Założenia: `shell.trashItem` odrzuca usunięcie, którego nie da się przenieść do Kosza.
- Propozycja poprawki: przy chwilowej blokadzie ponawiać `trashItem`, nie `rm`; trwałe usunięcie tylko, gdy Kosza nie ma,
  i powiedzieć to (wynik `trash` → komunikat „usunięty na stałe – ten dysk nie ma Kosza”). Ryzyko: małe.
- Test, który dziś pada: `DataStore` z `trash`, który rzuca → `trashFile` ma zwrócić informację o trwałym usunięciu
  (dziś – brak rozróżnienia).
- Widoczne dla użytkownika?: tak (tekst komunikatu – D).

### M-8 · nit · Zapis położenia okna przy zamykaniu z `void` – zajęty `config.json` daje „nieobsłużone odrzucenie” w logu jako błąd
- Gdzie: `src/main/index.ts:1641, 1647, 1655` (`void config.update(...)`), `src/main/config.ts:207-219` (pole spoza
  `ONLY_ONCE_SAVED` też kończy się `throw e`), `index.ts:1855` (log „nieobsłużone odrzucenie w procesie głównym”).
- Scenariusz: antywirus trzyma `config.json` przy zamykaniu → linia ERROR w `main.log` (zapis i tak ponowi się sam).
- Dowód: `_proba-M-configreject.test.ts` – `update({ window })` przy niezapisywalnym `config.json` odrzuca (1 passed).
- Pewność: wysoka. Propozycja: `.catch(() => undefined)` jak przy `changePrefs` (`:1433`). Widoczne: nie.

### M-9 · nit · Eksport na plik z atrybutem „tylko do odczytu” odsyła do Synchronizacji
- Gdzie: `src/main/datastore/atomic.ts:175-183, 188-195` (tekst „zdejmij blokadę w Synchronizacji”), wołane z
  `index.ts:1167, 1179`, `export/xlsx.ts:19`, `zip.ts` (eksport ZIP).
- Scenariusz: nadpisanie istniejącego pliku CSV / XLSX / PDF tylko do odczytu poza folderem danych → komunikat każe
  zdjąć blokadę w Synchronizacji, która dotyczy tylko plików budżetu.
- Pewność: wysoka. Propozycja: tekst zależny od `within` (null – „plik jest tylko do odczytu – wybierz inną nazwę”).
  Widoczne: tak (tekst).

## Zalecenia (nie-błędy)
- **Walidacja kanałów IPC w jednym miejscu (M):** dziś każdy `handle` sprawdza argumenty po swojemu (lista w „Sprawdzone”),
  zod tylko w magazynie dla treści rekordów. Schematy zod argumentów obok `FiApi` i sprawdzanie w `handle()` (`index.ts:945`)
  zamknęłyby M-1 i podobne przyszłe luki; koszt – jeden plik schematów, test, że każdy kanał preloadu ma schemat.
- **`showPath` tylko dla ścieżek, które main sam podał (S):** dziś dowolna ścieżka (`index.ts:1298-1300`) – np. ścieżka UNC
  wywoła połączenie SMB z Eksploratora. Lista dopuszczonych: folder i pliki kopii z `listBackups`, wynik eksportu.
- **Uprawnienia sesji okien (S):** brak `setPermissionRequestHandler` dla sesji domyślnej (jest tylko w PDF,
  `export/pdf.ts:12`) – Electron domyślnie przyznaje m.in. kamerę i mikrofon. Odmowa wszystkiego poza potrzebnym.
- **Bezpieczniki Electron (S, z zastrzeżeniem):** `electron-builder.cjs` nie ustawia `electronFuses` – `ELECTRON_RUN_AS_NODE`,
  `NODE_OPTIONS`, kontrola integralności asar. `RunAsNode` / `NodeOptions` / `EmbeddedAsarIntegrityValidation` można
  wyłączyć/włączyć bez szkody; `EnableNodeCliInspectArguments` – nie (Playwright `_electron.launch` w `windows-smoke`
  używa `--inspect`).
- **Test CSP zbudowanego okna (S):** CSP wstrzykuje tylko wtyczka builda (`electron.vite.config.mts:30-38`), nic nie
  sprawdza `out/renderer/index.html` – np. krok w CI e2e albo `check-code.mjs`.
- **Ponowne sprawdzenie sumy przed uruchomieniem aktualizacji (S):** suma liczona przy pobraniu i przy starcie
  (`updater.ts:166`), ale nie w `applyOnQuit` (`:381-418`) – plik czeka czasem tygodniami (zasobnik). Nie ma tu granicy
  uprawnień (instalacja per użytkownik), ale uszkodzony / podmieniony `.update` zastąpiłby działający exe portable.
  Koszt: SHA-256 ok. 100 MB przy wyjściu (ułamek sekundy) albo w `before-quit`.
- **Wykrycie powtarzającej się nieudanej instalacji (S):** ta sama `pending.version` po kolejnym starcie przy `lastRunVersion`
  bez zmian = instalacja nie doszła (M-2, instalator bez uprawnień) – komunikat zamiast wiecznego „Aktualizacja czeka”.
- **Długość nazw kroków okna w logu (nit):** `fi:step` loguje nazwę od renderera bez limitu (`index.ts:1520-1529`).

## Sprawdzone i w porządku
- **Okna:** każde z `contextIsolation: true`, `sandbox: true`, `nodeIntegration: false` (główne `index.ts:1600-1606`, panele
  `detach.ts:59`, szybki wpis `quick.ts:99`, PDF `pdf.ts:27`); `setWindowOpenHandler` → `deny` i `will-navigate` blokujące
  wszystko poza serwerem deweloperskim na każdym oknie; `page-title-updated` zablokowane w panelach i szybkim wpisie.
- **Preload:** tylko nazwane funkcje, żadnego surowego `ipcRenderer` ani dowolnego kanału; słuchacze nie dostają obiektu
  zdarzenia. Panele i szybki wpis sprawdzają nadawcę (`fromMain` / `fromQuick`).
- **Kanały IPC (bez zod, sprawdzanie ręczne):** `openExternal` tylko `https://`; `showInFolder` – `sanitizeRelPath`
  (`..`, `/…`, `C:`, UNC odrzucane); `showGhostFolder` – tylko z ostatniej listy; `trashProblemFile` – tylko znany plik
  problemu / kopii; `backupPreview` / `backupRecover` / `backupToFolder` – tylko ścieżka z listy kopii (`listedBackup`),
  wybory filtrowane po `COLLECTIONS`; `putVersions` – filtr kolekcji, treść przez schematy magazynu; `saveRecord(s)` /
  `saveSettings` – schematy zod w magazynie; `deleteRecords` – powód mapowany na znane wartości; `readBankFile` /
  `trashBankFile` – tylko po id znanego pliku; `setMachinePrefs` – `patchMachinePrefs` (pełna walidacja);
  `setTrayPrefs` – tylko booleany; `revealAmounts`, `setTrayStatus`, `zoomBy`, `notify` – typy i limity; `setUpdateToken`
  – wzorzec tokena; `ictjSetDir` – musi być `'ictj'`, nie `'data'`; detach – klucz ≤ 200, ładunek sprawdzony.
- **Zip-slip:** `restore.ts` – `sanitizeRelPath` + walidacja yauzl, tylko pliki danych.
- **Eksport:** PDF w osobnej sesji w pamięci, JS wyłączony, każde żądanie poza `data:` anulowane, uprawnienia odrzucane,
  okno niszczone; CSP w samym dokumencie; HTML raportu escapowany (`reportHtml`); CSV rozbraja formuły (`defuse`: `= + @`,
  tab, CR, `-` poza liczbą); XLSX – same `inlineStr`, bez formuł; nadpisanie pliku – pytanie systemowego okna zapisu.
- **Aktualizacje:** tylko nowsza wersja (`isNewerVersion`), `/releases/latest` bez wydań przedpremierowych; adres pobrania
  tylko `https://` (wyjątek wyłącznie z `FI_UPDATE_URL`); suma z `SHA256SUMS.txt` i/lub `digest` GitHuba, rozbieżność albo
  brak sumy = odmowa; plik pojawia się pod nazwą docelową dopiero po zgodnej sumie (`.part` usuwany przy każdym błędzie,
  limit przestoju); token tylko do hosta API, przekierowanie do magazynu plików bez nagłówka (test z serwerem, który
  odrzuca token); oczekująca aktualizacja sprawdzana sumą przy starcie, cudza kopia nietknięta; przy wylogowaniu instalacja
  odłożona; PowerShell przez `-EncodedCommand` i plik skryptu (ASCII `'` poprawnie podwajany).
- **Token:** `safeStorage`, nigdy do okna (`publicConfig`), w stanie tylko końcówka, w logu brak (sprawdzone wszystkie
  `log(...)` w obszarze); błędy HTTP z adresem bez tokena.
- **Logi:** bez kwot i tokenów; ścieżki i nazwy plików – lokalny log użytkownika; rotacja `main.log` co 1 MB także w trakcie.
- **Granica ICTTJ (poza M-3):** `reader.ts`, `source.ts`, `locate.ts` wyłącznie czytają (`stat`, `readdir`, `readFile`,
  `fs.watch`, `reg query`); `openFolder` odrzuca folder ICTTJ i jego podfoldery (E2E `smoke.spec.ts:150`), `setBackupDir`
  też; `DataStore.open` odmawia przed próbą zapisu, gdy folder nie ma `fi.json` (także podfolder `FinancialIntel` będący
  folderem ICTTJ). Refaktor 1.24.0 (`reader.ts` → `ictjSnapshotOf`) – porównałem diff: ta sama kolejność problemów,
  `unread`, ostrzeżenia, `oneEntryPerId` bez zmian.
- **Cykl życia:** blokada jednej instancji po ustawieniu `userData`; drugi start pokazuje okno (poza `--hidden`); zamykanie –
  zrzut z sygnałem co 1 s, limit 60 s, pytanie z powodem (T142), odpływ zapisów 30 s, obecność usuwana w limicie wyjścia;
  zegary obecności i kontroli folderu czyszczone w `closeStore`; długie zegary `unref`; obserwatory ICTTJ zatrzymywane przy
  zmianie folderu; panele zamykane przy zamknięciu / przeładowaniu głównego okna, szybki wpis niszczony, skrót
  wyrejestrowany w `will-quit`; ponowne ładowanie okna po awarii najwyżej raz na minutę z migawką z pamięci.
- **Autostart:** reguły w `loginItem.ts` (czyste, testowane), start nie usuwa wpisu, profil testowy nie pisze w rejestrze.
- **Nieobsłużone błędy:** `uncaughtException` / `unhandledRejection` logowane; poza M-8 każdy `void` w obszarze ma
  `.catch` albo łapie w środku.
