# Financial Intel – decyzje techniczne

T = decyzje techniczne (Claude); decyzje użytkownika D są w `docs/decyzje.md` (od 08.11.2026, T525). Tu T562 i nowsze;
starsze w plikach zakresów (T562, 30.11.2026, wzór RegulatedDay T535):

| Zakres | Plik |
| --- | --- |
| T1–T249 (E0–1.6.2) | `docs/decyzje-techniczne-T1-T249.md` |
| T250–T399 (1.6.2–1.15.7) | `docs/decyzje-techniczne-T250-T399.md` |
| T400–T561 (1.15.8–1.21.2) | `docs/decyzje-techniczne-T400-T561.md` |
| T562 i nowsze | ten plik |

**Szukaj Grepem po numerze w `docs/decyzje-techniczne*.md`** (`T17`), nie czytaj w całości. Odwołania
„`docs/decyzje-techniczne.md` T…” w starszych plikach i komentarzach prowadzą do pliku zakresu. Nowe T zwięźle (do ok.
600 B, szczegóły w kodzie i regułach `.claude/rules/`). Gdy ten plik zbliży się do 200 KB – wydziel kolejny zakres
(`docs/decyzje-techniczne-T<od>-T<do>.md`, wiersz w tabeli wyżej); `scripts/check-context.mjs` pilnuje limitów i tego, że
każdy numer T jest w dokładnie jednym pliku, w swoim zakresie.

### Oszczędzanie tokenów 2 (D107, 30.11.2026)
- **T562** Rejestr T w plikach zakresów: T1–T249 (ok. 145 KB), T250–T399 (ok. 175 KB), T400–T561 (ok. 145 KB), każdy
  ≤ 200 KB / 2000 linii; bieżący plik ≤ 200 KB / 1000 linii, od T562. Granice na wpisie T – sekcja rozcięta granicą ma
  w następnym pliku nagłówek „ciąg dalszy”. `check-context` znajduje pliki `decyzje-techniczne-T<od>-T<do>.md` sam
  (nowy zakres nie wymaga zmiany skryptu) i odrzuca numer T (także zakres `T495–T518`) w dwóch plikach, dwa razy w jednym,
  poza zakresem pliku albo w bieżącym pliku poniżej końca ostatniego zakresu. Numery bez wpisu (np. T338) nie istniały;
  T525 i T526 są dwa razy (1.19.0 `T524–T526` i D103) – wyjątek `KNOWN_TWICE`, oba w `-T400-T561.md`.
- **T563** Hook PreToolUse `.claude/hooks/read-guard.mjs` (`.claude/settings.json`, `node
  "$CLAUDE_PROJECT_DIR/.claude/hooks/read-guard.mjs"`): Read bez `limit` pliku `docs/**/*.md` albo `CHANGELOG.md`
  większego niż 100 KB – odmowa (`permissionDecision: deny`) z podpowiedzią „Grep po identyfikatorze albo Read
  z `limit`”. Katalog projektu z położenia skryptu (nie z `cwd`); ścieżki Windows (`\`, wielkość liter, `C:` i `/c/`)
  porównywane po normalizacji. Fail-open: każdy błąd (zły JSON, brak pliku, brak `node`, zła ścieżka) – zgoda bez
  komunikatu, wyjście 0. Test `tests/unit/read-guard.test.ts` uruchamia skrypt jak Claude Code (stdin JSON) na Linuksie
  i Windows w CI.
- **T564** Skill `etap` raz na sesję (po streszczeniu kontekstu – znowu, gdy jego treści nie ma w kontekście); w
  instrukcjach (CLAUDE.md, reguły, skill) `npm ci --no-audit --no-fund --loglevel=error` – CI (`ci.yml`) bez zmian.
- **T565** Pomiar jakości przeglądów: wpis grupy w `docs/postep.md` ma wiersz „Przegląd” – każda runda osobno (poziom,
  zakres, liczba uwag według wagi: critical / high / medium / low / nit albo important / pre_existing / nit, ile
  poprawionych, ile na później); po wydaniu wiersz trafia do tabeli `docs/pomiar-przegladow.md` (wstecz od PR #50).
  Rundy, poziomy i progi poprawiania – bez zmian (D103).
- **T566** (05.12.2026, D111) Kształt CI: Linux, Windows i iPhone ruszają razem; Windows: `windows-build`
  (`build-windows.cmd -SkipTests`) → artefakty → `windows-smoke` (`--shard` N/4) i `windows-update`; obok `windows-tests`
  (NTFS) i `windows-next`; E2E Linux `--shard` 1/2, 2/2 i osobny `e2e-mobile`; symulator w `ios-sim`. Czerwony job nie
  przerywa reszty (inaczej niż RD T4834) – jedna runda pokazuje wszystkie błędy (T531). `cancel-in-progress` tylko dla PR.
- **T567** (05.12.2026) Werdykt i `same-tree` (RD T4835–T4839): wydanie publikuje job `verdict` (Linux) po
  `scripts/ci-verdict.mjs`; nigdy pominięte: `same-tree`, `windows-build`, `ios`. Push na `main` z drzewem sprawdzonym
  w PR tylko buduje i publikuje. Wydanie Windows czeka też na iPhone'a.
- **T568** (05.12.2026) `retries: 1`, raport JSON i `scripts/flaky.mjs` tylko na Windows (niestabilny test =
  ostrzeżenie); `shell: bash` (pipefail) i `test -x …/App.app/App` w `ios` i `ios-sim`.
- **T569** (05.12.2026) `scripts/check-code.mjs`: regexy, których iOS 16.0 nie wczyta (lookbehind, flaga `v`) w `src`
  i w `out/mobile`; `tests/unit/ci-shape.test.ts` pilnuje kształtu `ci.yml`; reguły telefonu podzielone
  (`telefon.md`, `telefon-sync.md`, `telefon-ekrany.md`).
- **T588** (05.12.2026) Menu PPM: najechanie wyznaczane z pozycji wskaźnika (`elementFromPoint` w `mousemove` na `window`,
  `data-menu-depth`), bez `mouseenter` / `mousemove` pozycji – na Linuksie `mousemove` trafiał w poprzednią pozycję przed
  `mouseover` nowej i najechanie przepadało (niestabilne `u5-fields.spec.ts:101`; jak RD T4830).
- **T570** (05.12.2026, D110) `PhoneDb` (`vfs/idb.ts`): połączenie zabite przez iOS otwierane raz na nowo; trwała utrata –
  `StorageError` z polskim tekstem, zmiany i tak idą; pierwsze otwarcie z limitem `REOPEN_MS` → lustro w pamięci
  (`MemoryOnlyBanner`); `navigator.storage.persist()` przy starcie (RD P-1, T4403).
- **T571** (05.12.2026) Zapis odrzucony przez IndexedDB wraca do kolejki (3 próby); link delty i foldery zapisywane po
  `vfs.flushed()`; nieudany pull przywraca foldery w pamięci.
- **T572** (05.12.2026) `base` / `sent` (SHA-1, `sent` lista ≤ `MAX_SENT` niepotwierdzonych wysłań) – utracona odpowiedź
  na PUT nie robi kopii `-telefon-` (RD P-2).
- **T573** (05.12.2026) Id OneDrive małymi literami (`idOf`), stary stan normalizowany w `init()` (zapisy razem,
  `memoryFirst`); pobranie przez `/content` bez `downloadUrl`; błąd pobrania = błąd pliku, nigdy „usunięty”; pełna lista
  co dobę (`lastFull` + w pamięci). `FakeDrive.personal` w testach (RD T4373–T4375).
- **T574** (05.12.2026) `fetchHttp` z limitem czasu (`REPLY_MS` + 1 s / 4 KiB); `stop()` czeka na przebieg i przerywa
  czekanie na `Retry-After` (`Sleeper`).
- **T575** (05.12.2026) Tło: najpierw wysyłanie, potem pobieranie; każdy przebieg czeka na `engine.init()`, zatrzymany
  harmonogram nie wstaje po init; nieudany init – stan „error” z powodem.
- **T576** (05.12.2026) Wylogowanie (`app/SignOut.tsx`): potwierdzenie z liczbą zmian (tylko pliki danych, bez
  `.presence/`), najpierw przebieg (bez harmonogramu – jeden push), kolejność stop → logowanie → znacznik → folder i kopia;
  pasek `ReloginBanner`; pierwsza kopia gotowa dopiero z `lastPull`.
- **T577** (05.12.2026) `@capacitor/keyboard` 8.0.6 `resize: none`, hak `useKeyboardInset` (`--kb-inset`, zapas
  `visualViewport`) w `PhoneApp`.
- **T578** (05.12.2026) „Rozmiar tekstu” 100 / 115 / 130 % przez viewport (stała skala), `fi.phone.textSize`.
- **T579** (05.12.2026) Token w pęku kluczy (`FiNative`, `AfterFirstUnlockThisDeviceOnly`), `authStore` z przeniesieniem
  z Preferences (RD P-37).
- **T586** (05.12.2026) Push izoluje błąd jednego pliku (`isItemError` → `failed`); dwa przejścia – najpierw wysłania,
  potem usunięcia, które czekają (`held`), gdy w tym pushu odrzucono wysłanie pliku danych; zniknięty folder danych –
  `RootGoneError`.
- **T587** (05.12.2026) Pierwsze otwarcie IndexedDB z limitem czasu → lustro w pamięci i pasek.
- **T589** (05.12.2026) Porzucona kopia – znacznik `fi.phone.dropCopy` czyszczony przy starcie przed odczytem; kopia bez
  folderu z niewysłanymi zmianami nie znika po cichu (odmowa z liczbą).
- **T596** (05.12.2026) Przebieg przed wylogowaniem czeka na OneDrive najwyżej `SIGN_OUT_WAIT_MS` = 15 s (`syncWithin`).
- **T597** (05.12.2026) `fi.phone.copyOf` – czyja jest kopia w bazie; przy lustrze w pamięci nic z bazy nie jest porzucane.
- **T599** (05.12.2026) `check-code` w zbudowanym kodzie (`FLAG_V_BUNDLE`) nie bierze `)` za początek wyrażenia – w kodzie
  zminifikowanym to dzielenie (`(e-t)*v)/v,`, fałszywy alarm na wykresach w paczce telefonu); źródła – jak w T569.
- **T580** (05.12.2026) Ładownia i Mapa gwiezdna na telefonie w trybie compact: karty zamiast tabel, `Modal` na telefonie =
  arkusz od dołu z „×” (dotknięcie obok nie zamyka, pole w toku zapisuje się przed zamknięciem).
- **T581** (05.12.2026) Osłona podwójnego dotknięcia (`lib/tapGuard.ts`, 900 ms) na akcjach zapisujących pieniądze i rekordy.
- **T582** (05.12.2026) Szkic formularza w arkuszu: „×” ukrywa i zachowuje, „Anuluj” kasuje; po dodaniu kontenera bez edytora.
- **T583** (05.12.2026) Meldunki `cargo` i `fees` na telefonie; „Prognoza ICTTJ” bez linku do Ustawień komputera.
- **T584** (05.12.2026) `ConfirmButton` na telefonie nie wycofuje pytania na blur (Safari nie fokusuje dotkniętego przycisku).
- **T585** (05.12.2026) Jedne reguły dotyku `html[data-phone]` (`PhoneApp.mount`) zamiast markerów; `data-dense` dla pasków
  telefonu; `Field` na telefonie z etykietą nad polem; `PhoneTip` – podpowiedź `title` po dotknięciu, w `Shell`.
- **T590** (05.12.2026) Ustawienia na telefonie: okręt, konta, kategorie, warstwy i rozkazy, domownicy; reszta – komputer.
- **T591** (05.12.2026) Tabele na telefonie – własny przewijany pas z przyklejoną pierwszą kolumną.
- **T592** (05.12.2026) `useTapOnce(klucz)` – kluczowana osłona list przycisków (konta, kategorie, domownicy, archiwum).
- **T593** (05.12.2026) Toasty na telefonie nad dolnym menu; `QuickApp` nie przechwytuje toastów przy zamkniętym arkuszu.
- **T594** (05.12.2026, D109) IP21: kreator startu nie jest na telefonie – Mostek, trasa `wizard` i pusty folder mówią,
  że start budżetu jest na komputerze.
- **T595** (05.12.2026) Wykres majątku na telefonie: `vertTouchDrag: false`, odczyt tygodnia pod wykresem; Killzones w szerokości.
- **T598** (05.12.2026) Osłona dotknięć tylko na telefonie; `run` zwracające `false` jej nie zużywa; `useArmEcho` –
  potwierdzenie pojawiające się w miejscu dotkniętego przycisku ignoruje dotknięcia przez `TAP_GUARD_MS`.
- **T600** (05.12.2026, D109) Folder ICTTJ na telefonie tylko pobierany: osobny `GraphClient` nad `getOnly` (zapytanie
  inne niż GET odrzucone przed siecią); kopia w stanie synchronizacji (`ictjCopy`), nigdy w lustrze, pushu, obecności ani
  kopii konfliktu.
- **T601** (05.12.2026) Wykrywanie (`ictj/find.ts`): `journal.json` w głównym folderze OneDrive albo poziom niżej –
  wyszukiwanie, potem przegląd folderów; kilka trafień = lista; folder wpisany ręcznie sprawdzany tak samo.
- **T602** (05.12.2026) Odczyt oszczędny: co 2 min z przodu i po powrocie, `$select`, plik pobierany tylko po zmianie `cTag`.
- **T603** (05.12.2026) Tylko brak folderu albo pliku = pusto; inny błąd albo usunięty folder – ostatnia dobra migawka
  z powodem (`ICTJ_LAST_READ_FAILED`).
- **T604** (05.12.2026) Migawka telefonu do okna przez `PhoneHost.setIctj` (`ictjState` / `onIctj` / `ictjSetDir`).
- **T605** (05.12.2026) Wspólne `ictjSnapshotOf` dla czytnika komputera i kopii telefonu – te same wpisy i liczby.
- **T606** (05.12.2026) Zamrażanie dni gry na telefonie kodem komputera (`FreezePolicy`: `start: false`,
  `importWait: 'hold'`), te same id – bez sprzecznych zapisów.
- **T607** (05.12.2026, IP24) Bramka zapisów w tle `phoneWritesReady`: przebieg synchronizacji po powrocie do przodu
  i – gdy budżet używa ICTTJ – świeży odczyt folderu; telefon nie startuje gry i nie wybiera scenariusza.
- **T608** (05.12.2026) `FakeDrive`: `search`, `$select`, `guard` / `writesInto`; `check-code` – `/` po `)` to dzielenie,
  chyba że nawias `if` / `while` / `for` / `with` (`hasFlagV`; zastępuje T599).
- **T609** (05.12.2026) Ekrany dokowania na telefonie: wiersz dostawy w dwóch liniach, osłona dotknięć, odnośniki do „Telefon”.
- **T610** (05.12.2026) `SyncStatus.pullFailed`; `pulledAt` tylko po przebiegu bez nieudanych pobrań.
- **T611** (05.12.2026) Wylogowanie: stop synchronizacji → stop czytnika ICTTJ → `tokens.forget()` → logowanie;
  generacja w `TokenSource` – wcześniejsze odnowienie nic nie zapisuje.
- **T612** (05.12.2026) Klient ICTTJ z własnym `Sleeper`; `live()` przed każdym zapytaniem i przed zapisem wyniku.
- **T613** (05.12.2026) `IctjRead.fresh` tylko przy pełnym odczycie (→ `okAt`); kopia do IndexedDB tylko po zmianie.
- **T614** (05.12.2026) Szukanie pomija nieczytelny folder; `afterSync` tylko z przodu; `ictjUsed` obejmuje wpływ wpisany
  na Portfel XTB (`isWalletTyped`).
- **T615** (06.12.2026, D110) `pulledAt` traci ważność przy każdym nieudanym przebiegu i przy `stopSync`; zastąpiony
  harmonogram nie pisze stanu.
- **T616** (06.12.2026) Pierwsza kopia tylko przez `runFirstSync`, z własnym `Sleeper`; porzucona (`endFirstRun`) nie czeka
  na `Retry-After`.
- **T617** (06.12.2026) Inny folder danych: najpierw wysyłka jak przy wylogowaniu (≤ `SIGN_OUT_WAIT_MS`), gdy coś zostanie –
  odmowa z liczbą (`unsentText`), folder i kopia bez zmian.
- **T618** (06.12.2026) ICTTJ na telefonie: trafienia wyszukiwania osłonięte i potwierdzone `itemUnder(…, 'journal.json')`,
  `choose` w `inflight`, `save` po `stop()` nic nie robi, znaczniki przez `sameTag`.
- **T619** (06.12.2026) Nieudane wczytanie kopii z bazy przy starcie – lustro w pamięci; `firstSync` stosuje zmiany do
  sklepu (`applyExternal`); `TokenSource.adopt` podbija generację; „Synchronizuj teraz” zgłasza sukces tylko przy `idle`.
- **T620** (06.12.2026, U-1) Na telefonie klawisze szybkiego wpisu (Enter, Ctrl+Enter, Esc, Alt+P / Alt+I) i przechwytywanie
  toastów działają tylko przy otwartym arkuszu – `quickHidden(document)` w `features/quick/sheet.ts`. Szkic po „×” (T582)
  zostaje; komputer (osobne okno) bez zmian.
- **T621** (06.12.2026, U-2, D112 Q7) Plan kampanii na telefonie (`CompactContext`): „»” to widoczny osobny przycisk 44×44
  obok pola (pole min. 72 px), nie nakładka; na komputerze nakładka przy najechaniu.
- **T622** (06.12.2026, E3-1) `courseInputOf`: boja wpływu cała w swoim miesiącu (zaległa – w bieżącym), dokowana D13
  w kursie, manewrach i roku 1 prognozy; z reszty koperty planowej (T390) korzysta tylko wydatek. Regresja N3 (`cb8ee7b`).
- **T623** (06.12.2026, E3-1) Boje w kursie i prognozie osobno – `BuoyFlow { out, in }` (`CourseInput.extras`,
  `ForecastInput.later`, `addBuoy`), jak `LoanFlow`: w miesiącu najpierw płatności (`low`, `restLow`, `belowMin`), potem
  wpływy. `short` bez zmian (AF-32); `CourseMonth.extras` – suma ze znakiem tylko do widoku.
- **T624** (06.12.2026, E2-1) „Rozliczenia od” na datę nie późniejszą (także tę samą): `rebaseOpenings` i `openingIdsOf`
  pomijają operacje spoza sald jedną regułą (`lateOf` = `HouseholdLedger.late`) – liczą się zaraz po saldach (T159);
  data późniejsza bierze je do salda (T132). Wcześniej i z powrotem – te same pieniądze.
- **T625** (06.12.2026, E2-1) `setHouseholdSince`: toast z „Cofnij” przy każdej zmianie („… – salda na start bez zmian.”,
  gdy kwoty te same); ta sama data nic nie zapisuje; „Cofnij” – całość albo nic: data, lista i salda, które zmiana
  ustawiła (T418); saldo poprawione od tego czasu blokuje całe cofnięcie; przywraca `opening.since`.
- **T626** (06.12.2026, H-5) Telefon sprawdza folder danych i jego rodziców (`parentReference.id`) przy wyborze, w przebiegu
  synchronizacji (raz na pobyt z przodu, `Ctx.outside`) i przy wysyłaniu; folder w ICTTJ – tekst komputera, nic nie
  wysłane ani pobrane, kopia zostaje. Nowa droga wysyłania musi wołać `checkOutside`. Pamięć `Ctx.outside` trzyma tylko
  „poza”; każde znalezisko ICTTJ ją unieważnia, także dla sprawdzeń w toku (`Ctx.inside`); odmowa zmiany folderu przez
  granicę – osobny tekst `unsentText(n, Ctx.found)` (folder w ICTTJ albo dziennik ICTTJ w samym folderze). Przebieg pyta
  od nowa tuż przed wysłaniem (`beforePush` w `SyncScheduler`), gdy od jego sprawdzenia zmieniły się `turn` / `inside`.
- **T627** (06.12.2026, M-3 a) Komputer odmawia też folderu z dziennikiem ICTTJ obok `fi.json` (otwieranie, podfolder,
  naprawa `fi.json`, folder kopii); `inspect` zostaje 'data'.
- **T628** (06.12.2026, M-4) ICTTJ rozpoznawany po treści `journal.json` (`src/shared/ictj.ts`) jedną regułą na obu
  urządzeniach: obcy tylko na pewno (bez `schemaVersion` i `settings`, bez `trades` / `payouts` / `forecasts`), w razie
  wątpliwości – ICTTJ; komunikat podaje ścieżkę dziennika.
- **T630** (06.12.2026, D-1) Zapis przy pliku zmienionym na dysku czyta go z `withRetry` (`onDisk`); odczyt, który pada (nie
  ENOENT), odmawia zapisu – autozapis ponawia; wersja z drugiego urządzenia nigdy nie jest nadpisana bez kopii. W gałęzi
  przeniesienia (B49) kopia z wersji przeczytanej chwilę wcześniej. Zapis na plik, który na dysku jest innym wpisem (inne id), odmawia (`OtherRecordError`); plan miesiąca
  czeka jako kopia `-KOMPUTER.json` (`monthCopy`, droga B46). Ten sam czas i rozmiar nie znaczą „bez zmian”, gdy plik ma zniknąć albo czas jest zgrubny
  (`coarseTime`) – wtedy `onDisk` porównuje hash treści. Także przy odczycie: `loadFile` (plik zgłoszony przez obserwatora) przy zgrubnym czasie porównuje hash zawsze,
  `rescanAll` – tylko przy czasie z ostatniej godziny (`COARSE_RECHECK_MS`, W21).
- **T631** (06.12.2026, D-2) Usunięcie i przywrócenie wersji (rekord i `fi.json`) najpierw sprawdzają dysk (`onDisk` /
  `keptVersion`), do historii idzie wersja z dysku; plik nowszej wersji – `NewerFileError` także przy zwykłym zapisie. Przywrócenie, które zapisało nowy plik, a nie usunęło starego, jest udane (stary w `leftovers`, ostrzeżenie
  w logu).
- **T632** (06.12.2026, D-6) Nieusunięty stary plik po zmianie daty – błąd zapisu (autozapis ponawia) i `leftovers`;
  usuwany przed następną czynnością na wpisie, tylko gdy od tamtej chwili się nie zmienił (B111). Porównanie po hashu treści z dysku sprzed zapisu (nie `this.files` + mtime).
- **T633** (06.12.2026, R2-1) Start, który przyszedł z innego komputera, zamyka kreator z komunikatem i usuwa szkic;
  `finishWizard` i `startOnDisk` odmawiają (`running`), nic nie zapisują, czyszczą pamięć startu (T51). Start w `fi.json` podpisanym przez ten komputer (`updatedBy` = `appInfo.machineName` – przywrócenie z historii
  lub kopii) zamyka kreator neutralnym tekstem. Podpis tego komputera (także zachowana / scalona kopia w Synchronizacji) – neutralny tekst „Budżet ma już
  start (działa od …)”.
- **T634** (06.12.2026, R2-2) Okno zmian z drugiego komputera liczy lokalne zmiany w chwili pokazania (`localEditsOf` =
  `hadLocalEdits || dirty`); z nimi domyślnie „Scal” (przy usunięciu – zachowaj), bez nich wersja drugiego komputera.
- **T635** (06.12.2026, I2-1) Import i zmiana folderu wykluczają się (`holdFolder` w `store/data.ts`): w trakcie importu
  zmiana folderu odmawia z toastem, w trakcie zmiany folderu import się nie zaczyna.
- **T636** (06.12.2026, I2-1) `runImport` po każdym `await` – `stay()` (folder ten sam, bez przełączania); odmowy zapisów
  zastępują toast sukcesu; sesja pliku zamykana w `finally`, gdy folder się zmienił (T235 / B101).
- **T637** (06.12.2026, T-1 = S-3) Telefon: odpowiedź na PUT ponowiony po 5xx ma flagę `resent`; jego odmowa 412 / 409
  nie robi kopii od razu – `resolveConflict` czyta wersję z OneDrive: własna – bez kopii, cudza – kopia. Po 429 bez flagi.
- **T638** (06.12.2026, T-1) Skrót ponowionego i odrzuconego PUT zostaje w `sent` do odczytu wersji z OneDrive (przerwany
  odczyt – następny przebieg). Atrapa Graph: `failAfter` („zapisane, ale błąd”, T-5).
- **T639** (06.12.2026, S-7) `init()` uzupełnia raz `base = sha1(data)` plikom danych bez skrótu, niezmienionym (`dirty`
  0) i z `meta` (`Vfs.setBase`) – kopie sprzed 1.22.0.
- **T640** (06.12.2026, Z-1, D112 Q1) Plik danych zmieniony na telefonie, a usunięty na OneDrive: zmiana zostaje kopią
  `<nazwa>-telefon-<czas>.json`, rekord znika z lustra; bez kopii, gdy treść równa `base`. Telefon nigdy nie tworzy `fi.json` na OneDrive: zniknięty zostaje w lustrze (`meta` null, `base` / `sent`
  zostają) i czeka na nowy plik komputera (porównanie `base` i `sent` bez względu na id; treść równa `base` – bez kopii);
  po `SETTINGS_GONE_MS` (10 min, `settingsGone` w stanie) `SettingsGoneError` – nic nie idzie, aż `fi.json` wróci. Blokadę zna też `init()`; pierwszy `fi.json` z `meta` ją znosi; `SettingsGoneError` niesie wynik pobrania
  i powód odmowy pobrania; wybór innego folderu przy czekającym `fi.json` odmawia z wyjaśnieniem.
- **T641** (06.12.2026, Z-1) Wysłanie przed pobraniem przy braku pliku i znanym `meta` – ta sama droga, ale najpierw
  sprawdzenie folderu danych (`RootGoneError` – nic nie uznane za usunięte). `setMeta(null)` po zniknięciu pliku najpierw usuwa stare id z `byId`.
- **T642** (06.12.2026, T418) Nowe „Cofnij” przez `store/undo.ts`: `asLeft` (treść bez pieczątek, nie tylko do odczytu,
  brak czekającej zmiany zdalnej), `undoable` (podział i `undoKept`). „Cofnij” wielu usunięć: `saveFirst` (odmowa nic nie cofa) → `UndoWith.stay` → przywrócenie (stop na pierwszej odmowie)
  → `UndoWith.back` tylko dla id, które wróciły. Decyzja raz (w `onUndo()`), `back` bez ponownego `asLeft`; grupa `together` wraca cała – częściowo
  przywrócone kopie są usuwane ponownie; toast „Przywrócono k z n”.
- **T643** (06.12.2026, R1-4, R1-6) Połączenie przelewów: cofnięcie całej pary albo nic. „Kopiuj dalej”: cofnięcie po
  wartości miesiąca, nie po rekordzie planu.
- **T644** (06.12.2026, R2-12) Odzyskanie z kopii: wpis porównywany z jego wersją z kopii, ustawienia z zapisanymi przez
  odzyskanie; zmienione zostają.
- **T645** (06.12.2026, I2-8) Scalenie duplikatów: jednostką grupa (rozstrzyga zachowana operacja), `covers`
  przemapowane na zachowaną operację, dokowanie wraca tylko niezmienione (`features/import/duplicateMerge.ts`).
- **T646** (06.12.2026, Z-1, D112 Q1) Kopia konfliktu bez oryginału: „Usuń kopię (wpis zostaje usunięty)” (`discardCopy`) –
  wersja kopii do historii z powodem `delete` („Usunięte wpisy” – Przywróć), plik do Kosza; nigdy `fi`, kopia nieczytelna
  ani nowszy format; oryginał, który wrócił – odmowa; „Zachowaj oryginał” dalej odmawia (B45). Wersja kopii idzie z powodem i `byImport` ostatniego wpisu historii rekordu i znakiem `fromCopy`;
  „Cofnij” usunięcia (`deletionKept`) jej nie bierze. Id żywe pod inną ścieżką – `ConflictSide.moved`, „przeniesione na
  komputerze…”, „Usuń kopię (wpis zostaje, jak jest)”; kopia w nowszym formacie – `ConflictSide.readOnly`, przycisk nieaktywny. Rodzaj z najnowszego wpisu 'delete' / 'undo' (`latestRemoval`); bez usunięcia w historii – odmowa
  („Historia usunięcia tego wpisu jeszcze nie dotarła…”).
- **T650** (06.12.2026, E2-2) Rata pożyczki wziętej płacona z kontenera – jedna reguła z Ładownią: `forEachLoanOperation`
  czyta wydatek przez `containerPaymentsOf` (wspólną z `paymentsIndex`): linie z kontenerem pożyczki (własnym, inaczej
  operacji) to jedna płatność na operację, tylko wypływ.
- **T651** (06.12.2026, E2-2) `containerCostsByMonth` po liniach, koszt netto linii jak `costOf` – `loanCosts` kursu
  i prognozy liczy ratę z linii raz.
- **T652** (06.12.2026, E3-2, D112 Q4) Roczną boję wydatku pomija się w miesiącach średniej z 12 pełnych miesięcy tylko,
  gdy w nich jest jej zapłata (operacja z boi albo dopasowana jak w Radarze, będąca kosztem `costOf`); boi wpływu nigdy
  (`yearlyInAverage`, `paymentsBetween`). Zapłaty w średniej szuka też rocznica boi rocznej sprzed jej pierwszej daty (`anniversariesBefore` w
  `paymentsBetween`) – reguła Radaru, tylko z operacji niewziętych przez terminy; Radar bez zmian.
- **T653** (06.12.2026, E3-2) Resztka bieżącego miesiąca liczy roczny termin z tego miesiąca i zaległy zawsze.
- **T654** (06.12.2026, E3-3, E3-4) `monthToDate` – jedna reguła miesiąca w toku do dziś (T421) dla debriefingu, planu
  rocznego, anomalii kategorii, Sankeya; `upToDay` zostaje dla list.
- **T655** (06.12.2026, E1-6, D112 Q11) `assumedCostsOf`: „Przyjęte koszty” 0 zł = brak (silnik, kreator, wyrocznia).
- **T656** (06.12.2026, R1-1, D112 Q2) Zbiorcza zmiana rodzaju zachowuje znak kwoty z banku (`bank` / `counterBank` –
  `keptSign`); wypływ z banku na „Wpływ” pomijany z licznikiem; wpis ręczny bez zmian (znak za rodzajem).
- **T657** (06.12.2026, R1-2, D112 Q3) Edytor nie zmienia rodzaju zadokowanej operacji (jak T265): `updateOperation`
  odmawia przed pytaniem F12 i przy „Zmień mimo to”, „Cofnij” zmiany rodzaju też; pole – wyłączone z powodem
  (`DOCKED_KIND_REFUSAL`). „Cofnij” zbiorczej zmiany rodzaju i reguły tytułu (`applyBulk`) zostawia rodzaj operacji zadokowanej od
  tego czasu (`dockedKindKept`).
- **T658** (06.12.2026, E1-1) `computeFleet` i `monthAhead` biorą kontenery po id (`containersInOrder`), nigdy
  w kolejności listy okna (doprecyzowanie T346).
- **T659** (06.12.2026, E1-3) „Ponad linią zanurzenia” w liczbach całkowitych (`overLoadLine`) w silniku, symulacji
  Ładowni i grze; równo na linii – nie „ponad”.
- **T660** (06.12.2026, E2-5) „Połącz płatności … z tym kontenerem” – toast z „Cofnij” (8 s, T418); ciche łączenie
  (kreator, `addProposals`) bez własnego „Cofnij”. Dodanie jednego kontenera z formularza też z „Cofnij” połączenia (kontener zostaje); `addProposals` – jeden
  zbiorczy „Cofnij”.
- **T665** (06.12.2026, I1-3) Klucze wierszy zamrożone testem-wzorcem (`import-g4-keys.test.ts`: lista, historia mBanku,
  `inny_bank.csv`, klucz zależny od konta); zmiana klucza tylko z migracją kluczy w folderach, nigdy nowym wzorcem.
- **T666** (06.12.2026, I1-3, D112 Q6) Siatka pod zmienionym kluczem (`reimportSuspicion`): wiersz, który wejdzie jako nowy
  (`new`, przywrócony usunięty; bez „Nie importuj”), w parze z operacją z banku tego konta o tej samej dacie i kwocie,
  niewziętą przez plan (każda raz; wpisy ręczne to złączenia planu); > 50 % wierszy pliku – `runImport` staje przed kopią
  i zapisem (`reimportAsk` w sklepie, okno „Plik wygląda na już zaimportowany”: „Importuj mimo to” / „Anuluj”), tylko
  dla pokazanego planu – po treści (`reimportAskFits`: `planSignature`; przeliczenie tej samej treści pytanie zostawia,
  inny plan je zdejmuje – przegląd R1 5); wyłączone „Importuj mimo to” mówi obok, dlaczego (trwa import, folder).
- **T667** (06.12.2026, I1-2, D112 Q5) Bez numeru rachunku w pliku (CSV innego banku, numer zamaskowany) B35 nie bierze
  operacji innego konta zaimportowanej tam – wiersz idzie dalej planem (zwykle nowy); przeniesiona przez użytkownika (klucz
  tego konta) zostaje „znana”; zapisane numery obu kont znane i równe – rachunek pewny, B35 jak z numerem (przegląd R1 4,
  ta sama reguła co `accountUnsure`). Panel duplikatów: ten sam wiersz na kontach bez wspólnego znanego numeru – `ask`
  + `accountUnsure` („do sprawdzenia”, niezaznaczone).
- **T668** (06.12.2026, I2-4) `proposalSig` z celem wpłaty domownika innym niż spłata (`in:income|advance`); brak i 'repay'
  – bez zmiany tekstu grupy (`rules-ap45-golden`).
- **T669** (06.12.2026, I1-2) Testy B35 i AF-9 na plikach z numerem rachunku (wcześniej `account: null` / zamaskowany) –
  przeniesienie i usuwanie kopii tylko przy pewnym rachunku pliku.
- **T670** (06.12.2026, I1-1) T508 (1.18.0, dotąd tylko zbiorczo w T495–T518): reguła z warunkami z wiersza –
  `conditionsFromRow` (kontrahent bez dodatków banku, tytuł do 4 słów, bez nich kwota), przycisk „wzorzec /…/”
  (`regexFromRow`: słowa, liczby jako `\d+`, flaga `i`), ręczna kolejność reguł warunkowych. Wzorzec kontrahenta
  i tytułu sprawdzany na `RuleTarget.nameText` / `titleText` (`patternText` – te same słowa, z których powstaje, jedna
  spacja), dalej też na kluczach i słowach jak dotąd – nic, co pasowało, nie przestaje; zapisane `\s+` zaczynają działać.
- **T671** (06.12.2026, I1-4) Flagi `g` / `y` wzorca pomijane przy kompilacji (`parseRegexValue`) – bez stanu
  `lastIndex` między wierszami; zapisany tekst reguły bez zmian.
- **T672** (06.12.2026, I1-4) `patternWarning` – ostrzeżenie w edytorze, nie odmowa: wzorzec pasuje do każdej z liter
  a, q, z albo do pustego tekstu / samej spacji razem ze zwykłym tekstem dwóch słów (`/^$/`, `/^\s*$/` – bez ostrzeżenia,
  przegląd R1 6); wzorzec z błędem (czytany jak dotąd jako zwykły fragment – mówi, jaki).
  Przy tekście odrzucanym przez zapis (`conditionRefusal`) – tylko odmowa.
- **T673** (06.12.2026, I1-5) `parseCsvTable`: cudzysłów z początku komórki do końca tekstu albo – po nowej linii –
  „zamknięty” cudzysłowem, po którym komórka się nie kończy, jest niezamknięty: wiersz (komórki przed nim + reszta linii
  jak w pliku) w `unclosed`, odczyt od następnej linii. `parseMbank` i `parseMappedCsv` pomijają go z powodem.
- **T674** (06.12.2026, I2-3) Historia usuniętych nieczytelna to nigdy „brak usunięć”: `history.deleted` (main) rzuca,
  gdy folder historii rodzaju albo rekordu albo ostatnia wersja jest, ale nie da się jej teraz odczytać (brak – ENOENT,
  ENOTDIR, EISDIR – to „nic”; plik nie-JSON dalej pominięty – ponowienie nic nie zmieni); `readDeletedBank` zwraca
  `unread` (powód), folder nie jest zapamiętany jako sprawdzony. Import: `deletedUnread` w sesji – ostrzeżenie
  w Podglądzie z „Odczytaj historię jeszcze raz” (`rereadDeletedBank`) i słowo przy „Importuj”; `runImport` czyta
  historię znowu i bez niej nic nie zapisuje (toast, co zrobić); odczytana dopiero przy imporcie i zmieniony podgląd –
  pokazany najpierw. „Usunięte wpisy” (Synchronizacja) pokazują wtedy błąd zamiast niepełnej listy. Przegląd R1 2–3:
  ścisłe odczyty z `withRetry` (EPERM / EBUSY / EACCES / EMFILE – błąd dopiero po próbach), pierwszy błąd zatrzymuje
  pozostałe odczyty (`mapLimit` z sygnałem); błąd (`HistoryUnreadableError`) niesie ścieżkę w folderze danych – ostrzeżenie
  i toasty: „(…, plik: .history/transactions/<id>/<wersja>.json)” albo „folder: …”, żeby dało się go naprawić lub usunąć.
  Zostaje wstrzymanie – bez „importuj mimo to”; wyłączone „Odczytaj historię jeszcze raz” mówi obok „Trwa import…”.
- **T675** (06.12.2026, I2-5) „Zastosuj do historii”: wiersz to decyzja przed → po jak tekst reguły (`ruleDecisionText`),
  z „mój wydatek”, gdy zmienia się finansujący (`ruleChange` w `audit.ts`); sam podział wspólnego zakupu (te same osoby)
  – obie strony z kwotami na osobę („wspólnie: ja 12,00 zł, Anna 28,00 zł”), te same kwoty inaczej zapisane – „(inny
  podział)”, nigdy „X → X” (przegląd R1 1; finansujący porównywany bez kategorii – kwoty także przy zmianie kategorii, R2); podsumowanie przy przycisku liczy zmiany
  kategorii i finansującego (ten drugi – „zmienia też rozliczenia z domownikami”), toast – „inny finansujący: N”.
- **T676** (06.12.2026, I2-7) Słowo kluczowe z ekranu importu tylko przez `addKeywordRule` (toast z „Cofnij”, `rulesUndo`;
  własny tekst – propozycja słowa). Pasek zaznaczonych: słowo ma osobny toast „Zapamiętano słowo …” z „Cofnij” (cofa
  tylko regułę, decyzje zaznaczonych zostają), toast „Ustawiono dla N.” bez dopisku o słowie; odmowa słowa – dalej
  w dopisku.
- **T680** (06.12.2026, H-1) Start telefonu nie czeka na pierwszą kopię: `startPhone` puszcza przerwaną kopię w tle (`void
  runFirstSync`), a `main.tsx` montuje ekrany obok startu (jak RD) – po tekście (T578), bez czekania na `startPhone`
  (`mount(started)`, start nigdy nie odrzuca – porażka to ekran logowania z powodem). Okno (`Shell`) dopiero po końcu startu
  i odczycie ustawień telefonu (`windowReady`: zgłaszanie użycia, `loadMachinePrefs` – ukryte kwoty od pierwszej klatki);
  do tego „Uruchamianie…”. Ekran „Pobieranie przerwane” ma też „wyloguj” (bez kopii w toku – od razu).
- **T681** (06.12.2026, H-4) Wylogowanie po usunięciu logowania: `Ctx.signedOut` (plan okna przed przeładowaniem nic nie
  planuje – `planNotifications`), `notifications.plan([])` (anuluje wszystkie zaplanowane), z pamięci okna
  `fi.phone.planned` i `fi.notify.sent` (`NOTICE_*_KEY` w `phone.ts`); porażka – konsola, wylogowanie idzie dalej. R1 G5: plany
  jeden po drugim (`Ctx.planning`) – `signedOut` przed czekaniem na plan w toku, potem `plan([])` (lista planu w toku nie ląduje
  po anulowaniu); `planNotifications` daje `false` po wylogowaniu (także gdy nastąpiło w trakcie) – `planAhead` (`notices.ts`) nie
  zapisuje wtedy śladu; dostarczone też znikają (`notifications.clearDelivered` – natywnie `removeAllDeliveredNotifications`).
  R2 G5: z `signedOut` okno nic nie pokazuje (`PhoneHost.silence` – `notify` bez `show`); plan w toku, anulowanie i zdjęcie
  dostarczonych – każde najwyżej `SIGN_OUT_WAIT_MS` (`within`: wtyczka bez odpowiedzi nie trzyma wylogowania); dostarczone
  zdejmowane jako ostatni krok przed `location.reload()`. R3 G5: czekanie na plan i anulowanie po kolei, każde z własnym
  limitem; dostarczone zdejmowane też od razu po anulowaniu (zawieszony krok kopii ich nie trzyma); „Wróć” na przerwaną
  pierwszą kopię po końcu przerwy OneDrive ją wznawia.
- **T682** (06.12.2026, T-4, D112 Q10) Znak pełnej kopii `fi.phone.copied` (id folderu; tylko nad bazą, nie w pamięci):
  po udanej pierwszej kopii i przy starcie z pełną kopią (kopie sprzed znaku). Start z bazą, wybrany folder ze znakiem,
  a w bazie nic z kopii (`leftOver` – ani pliku, ani `lastPull`) – `copyGone`: ekran „Kopia folderu zniknęła”
  (`copyGoneText`) z „Pobierz ponownie” (dopiero wtedy kopia; znak zdjęty – przerwana idzie dalej jak zwykła), „Inny
  folder”, „wyloguj”; bez samoczynnego wznowienia. Znak znika z kopią porzuconą celowo (`forgetMirror`, wylogowanie,
  czyszczenie `DROP_KEY`). R1 G5: start bez logowania (nowy iPhone z kopii zapasowej – wartości telefonu wróciły, pęk kluczy
  i baza nie) też sprawdza znak – po zalogowaniu ekran „Kopia folderu zniknęła”, nie cichy ekran folderu (pierwsza kopia przy
  starym znaku przerwana mówiłaby potem „zniknęła”).
- **T683** (06.12.2026, U-4) „Inny folder” pamięta ekran, z którego przyszedł (`folderBack`: okno albo pierwsza kopia);
  „Wróć” (`backFromFolder`) bez sieci, nie w trakcie wyboru (`busy`); znika, gdy `chooseFolder` usuwa kopię (inny folder,
  kopia bez folderu – przed `forgetMirror`), i przy każdej pierwszej kopii. Pierwszy wybór folderu – bez „Wróć”.
- **T684** (06.12.2026, U-4) `SignOutButton` przy pytaniu zostaje na swoim miejscu (wyłączony, `aria-expanded`), pytanie
  i „Anuluj” idą za nim – nic obok nie rośnie pod palcem (drugie dotknięcie trafia w wyłączony przycisk, nie w „Inny
  folder”). Bez `useArmEcho`: potwierdzenie nigdy nie zajmuje miejsca przycisku.
- **T685** (06.12.2026, S-1) `capacitorHttp` (token: odnowienie w przebiegu, „Zaloguj w Microsoft”) z limitem jak
  `fetchHttp`: natywnemu HTTP `connectTimeout` i `readTimeout` = `REPLY_MS` (bez nich Capacitor czeka 600 s) i niezależnie
  od wtyczki własny zegar `REPLY_MS` + 1 s na 4 KiB treści → `TimeoutError` (późna odpowiedź wtyczki bez skutku). Przebieg,
  „Wyloguj” i „Inny folder” czekają na martwe połączenie najwyżej tyle, co na zapytanie Graph (T574).
- **T686** (06.12.2026, S-4) Przerwa po porażce (`pauseUntil`, `backoffMs` 10 / 30 / 60 / 120 s) wiąże wyzwalacze
  automatyczne: takt nie pyta w przerwie ani w trakcie przebiegu, `kick()` planuje przebieg na jej koniec, przebieg
  poproszony przez takt albo zmianę w trakcie przebiegu idzie po nim tylko, gdy ten się udał (`againPlanned`). Od razu:
  powrót do przodu (poza `Retry-After` – T687), „Synchronizuj teraz”, tło, wylogowanie, inny folder. `RootGoneError` bez
  własnego zegara – takt ponawia po przerwie (folder przywrócony z kosza wraca sam). Udany przebieg zeruje przerwy. R1 G5:
  zaplanowany przebieg (`later`) trzyma wcześniejszy z terminów (kolejne zmiany go nie odsuwają), porażka zastępuje go końcem
  przerwy; udany przebieg i `resume()` zerują `pauseUntil` / `throttledUntil`, a zmiana czekająca na koniec przerwy (`kicked`)
  idzie po `debounceMs`. R2 G5: porażka logowania i `RootGoneError` też kasują zaplanowany przebieg (`unplan`).
- **T687** (06.12.2026, S-4) `Retry-After` w całości: zapytanie czeka w sobie najwyżej `RETRY_WAIT_MAX_S` = 120 s (jak
  dotąd); dłuższy kończy je od razu (przebieg nie stoi minut na „synchronizuję”), czas niesie `GraphError.retryAfterMs`
  (429 / 503) – przerwa harmonogramu = dłuższa z przerwy i `Retry-After`, najwyżej `RETRY_AFTER_MAX_MS` = 15 min (nagłówek
  godzin to usterka – następny przebieg usłyszy, ile czekać); w tym czasie i powrót do przodu czeka (`throttledUntil`).
  Pierwsza kopia, odczyt ICTTJ i wybór folderu – błąd od razu zamiast 4 × 120 s. `Retry-After` jako data HTTP – jak dotąd
  pomijany (Graph podaje sekundy). R1 G5: wczesny powrót tylko dla 429 / 503 – inny 5xx z `Retry-After` czeka najwyżej 120 s
  i ponawia (jak dawniej). Pierwsza kopia z 429 / 503 i czasem (`askedWait`): `PhoneState.throttledUntil` – powrót do przodu
  i sieć nie pytają przed nim; „Spróbuj ponownie” nieaktywny do tego czasu, obok „OneDrive prosi o przerwę – spróbuj po
  HH:MM.” (`throttledText`: czas warszawski w górę do pełnej minuty). R2 G5: klient, którego czekań nic nie przerywa (`c.graph`
  – wybór folderu, `probe` logowania), czeka na jedno zapytanie łącznie najwyżej `SCREEN_WAIT_MAX_S` = 30 s (`maxWaitS`; czekanie
  ponad limit kończy zapytanie odpowiedzią, jaka przyszła – przerwy bez `Retry-After` 1 + 2 + 4 + 8 s się mieszczą); `withSleep`
  (Sleeper) – bez limitu sumy. Pierwsza kopia po przerwie wznawia się sama na jej końcu (`planResume`; zegar kasuje nowa kopia
  i porzucenie – `endFirstRun`: wylogowanie, inny folder; ich odmowa planuje go znowu); ten sam folder wybrany w przerwie – bez
  zapytania, komunikat przerwy; „Spróbuj ponownie” wraca sam także po zegarze, który odpalił przed czasem (`whenPassed`,
  `app/until.ts`).
- **T688** (06.12.2026, T-3) E2E telefonu: `test` z `tests/e2e-mobile/page-errors.ts` – fixture `pageErrors` (`auto`)
  zbiera `pageerror` od otwarcia strony i na końcu testu żąda pustej listy; specyfikacje nie biorą wartości z
  `@playwright/test` (`tests/unit/e2e-mobile-errors.test.ts`); mechanizm sprawdza `phone-page-errors.spec.ts`
  (`test.fail()`: wyjątek w tle, odrzucona obietnica). Tylko `pageerror` – `console.error` aplikacja pisze przy
  spodziewanych porażkach (brak sieci). Pierwszy pełny przebieg (Chromium) bez błędów strony; WebKit – CI `ios`.
- **T689** (06.12.2026, X-1, D112 Q8) „Zaznacz” w Operacjach telefonu: pod listą jedna linia `TickedBar`
  (`PhoneOperations.tsx`, „Zaznaczone: N · suma zł” + „Zmień…”), pasek zmian komputera (`BulkBar`, bez zmian) w arkuszu
  `Modal` „Zmień zaznaczone” (`phone-bulk-sheet`); arkusz znika, gdy nic nie jest zaznaczone (zmiana zbiorcza czyści
  zaznaczenie jak na komputerze, „Odznacz”), wybory w nim nie przeżywają zamknięcia. Na czas zaznaczania CSV / Excel
  schowane (nagłówek o rząd niższy). Pomiar 375×667: lista 70 → 324 px; przy 130 % 0 → 150 px.
- **T690** (06.12.2026, X-2) Cisza nocna w szybkim wpisie na telefonie: odmowa w stopce w całości (bez `truncate`,
  własny rząd nad przyciskami), blok „Dziennik kapitański” przewinięty do widoku (`scrollIntoView({ block: 'nearest' })`
  w `useLayoutEffect` po odmowie), pole notatki z kursorem, gdy jest puste. Komputer bez zmian (`CompactContext`).
- **T691** (06.12.2026, U-3 / X-3, D112 Q9) Bez słów klawiatury na telefonie: stopka skrótów i „Alt+P / Alt+I” szybkiego
  wpisu tylko na komputerze, „×” wpisu z `aria-label="Zamknij"` (tytuł z „Esc” tylko na komputerze), Radar „Dotknij dnia”,
  tytuły Mostka („Meldunki do rozpatrzenia”, „Wywiad”) bez skrótu, toast „zł” – `toggleHideAmounts({ keys: false })`:
  „Kwoty ukryte – dotknij „•••” na pasku, by je pokazać.”. E2E `phone-g5-3.spec.ts` (`NO_KEYS` z `Alt+`).
- **T692** (06.12.2026, D112 Q9) „Zapisz i następny” na telefonie: przycisk w stopce arkusza obok „Zapisz”
  (`quick-save-next`), jak Ctrl+Enter – najpierw `blur` pola w toku, zapis z `andNext` (arkusz zostaje, świeży szkic tego
  samego konta, dnia, rodzaju i tagów, „Dopisano: N”); odmowa pola wstrzymuje zapis (`refused`).
- **T693** (06.12.2026, U-7) Dostępność telefonu: `Toggle` w Ustawieniach telefonu z `aria-label` (słowa wiersza), pole
  godziny raportu wachty – „Godzina raportu wachty”, „zł” na pasku – `aria-label="Ukryj kwoty"`; arkusz filtrów Operacji
  (`role="dialog"`, `aria-modal`, nazwa z tytułu) i otwarty arkusz szybkiego wpisu („Szybki wpis”; zamknięty – bez roli)
  z `useFocusTrap` (szybki wpis – tylko otwarty, przez `SheetTrap`). Pole folderu w `Connect.tsx` – `aria-label="Folder
  danych na OneDrive"` (R1 G5).
- **T694** (06.12.2026, X-4, D112 Q12) Jedna liczba meldunków na telefonie: `PhoneInboxWatcher` publikuje do
  `store/inboxCount` liczbę meldunków, które telefon rozpatruje (`isPhoneKind`) – Mostek („N meldunków ›”) i licznik
  w menu czytają ją stamtąd, ekran mówi tę samą; meldunki komputera tylko w linii „Na komputerze: …” na końcu ekranu.
- **T695** (06.12.2026, X-6, Q12) Kontrast przygaszonego tekstu na telefonie: `html[data-phone]` w `phone.css` bierze kolory
  „Wyższego kontrastu” komputera (T259: `--color-dim` `#8a939e`, `--color-muted` `#9aa3ad`, bez większych czcionek) –
  ≥ 4,5 : 1 na tle, panelu, podniesionym i podświetlonym; samo `dim` ≥ 4,5 musiałoby być jaśniejsze od `muted`
  (`#7a838e` ma 4,27 na podświetlonym), więc oba, porządek fg > muted > dim zostaje. Komputer bez zmian (`@theme` ICTTJ).
  Test tokenów `tests/unit/phone-contrast.test.ts` (też z `data-contrast='high'`).
- **T696** (06.12.2026, X-5, Q12) Nagłówki zwijane przewijaniem na telefonie: w `compact` Plan miesiąca zostawia nad treścią
  tytuł ze strzałkami miesiąca (etykieta miesiąca elastyczna – jedna linia na 375 px), a „Plan kampanii”, źródło planu,
  historia i baner planu odziedziczonego są pierwszymi wierszami przewijanej treści (`month-scroll`, `month-tools`).
  Operacje telefonu: nad listą tylko szukanie, „Filtry” i „+ Nowa”; miesiąc, sumy, „Zaznacz / CSV / Excel” i raport
  wieczoru przewijają się z listą (`operations-tools` w `operations-list`; lista wirtualna liczy od nich przez
  `scrollMargin`). Bez JS zwijania – przewinięcie do góry pokazuje wszystko.
- **T697** (06.12.2026, X-7) Pola dotyku paska telefonu: `.phone-hit` (`phone.css`) – `::after` dobiera brakujące do 44 pt
  po każdej stronie (`min(0px, (100% − 44px) / 2)`); pigułka synchronizacji i „zł” zostają `data-dense` i wyglądają jak
  były, pola nie zachodzą na siebie (8 px odstępu).
- **T698** (06.12.2026, X-9) Wykresy na telefonie: Killzones w `compact` obrócone (dni w poprzek, godziny w dół), komórka
  46 px (rysowana 44), opisy 11 px; prognoza wieloletnia w `compact` rysowana na 340 px (skala ≥ 1), opisy 11 px, lata
  co k-ty z ostatnim zawsze, ostatni wyrównany do prawej. Krzywa majątku (lightweight-charts – brak pustego miejsca przed
  pierwszym słupkiem, etykieta ucinana): puste tygodnie (whitespace, etykiety `''` przez `tickMarkFormatter`) przed
  pierwszym i tyle samo `rightOffset` za ostatnim – `leadWeeks` z szerokości pola wykresu, ponownie przy zmianie
  rozmiaru; `data-left-room` dla testu. R1 G5: odczyt pod wykresem na pustych tygodniach przed pierwszym – pierwszy tydzień,
  nie ostatni (`wealthShown`). R2 G5: tydzień palca tylko z punktami, na których go odczytano (`pointedAt`) – nowe punkty: ostatni.
- **T699** (06.12.2026, X-8, Q12) Tabele telefonu: `app/tableEdges.ts` (`installTableEdges` w `PhoneApp.mount`) – jeden
  obserwator `main table`: `data-more` (`left` / `right`) i `--first-col`; `phone.css` wygasza treść przy krawędzi,
  za którą jest więcej (maska; z lewej zza przyklejonej pierwszej kolumny). Tabela z miesiącami w kolumnach
  (`data-scroll-end` – „Wydatki w czasie”) otwiera się przy najnowszym miesiącu i wraca do niego, gdy zmienia się liczba
  kolumn (3 → 12 mies.); przesunięta palcem zostaje.
- **T700** (06.12.2026, C-1) E2E w CI: `forbidOnly: !!process.env.CI` we wszystkich konfiguracjach Playwright (także
  `playwright.audyt.config.ts`); w CI reporter `tests/playwright-nonempty.ts` (`onEnd` → `failed`, gdy przebieg albo
  część `--shard` nie ma ani jednego testu – Playwright kończy pusty shard kodem 0). `--pass-with-no-tests` nigdzie.
  Pilnuje `ci-shape.test.ts`, reporter – `playwright-nonempty.test.ts`.
- **T701** (06.12.2026, C-2, RD T4840, T4346) Wydanie jednym `gh release create` w `verdict`: oba `.exe`, `.ipa` z joba
  `ios` tego samego biegu (artefakt `Financial-Intel-ipa-<sha>`), `altstore.json` i `SHA256SUMS.txt`; job `ios-release`
  usunięty – `releases/latest` nigdy nie jest bez `altstore.json`, `.ipa` innego commita do wydania nie trafia. Istniejące
  `v<wersja>`: szkic (przerwany `create`) – usuwany i tworzony od nowa; opublikowane z kompletem – nic; bez pliku – całość
  ponownie (`--clobber`) tylko, gdy tag wskazuje `GITHUB_SHA`, inaczej ostrzeżenie. Adres źródła AltStore bez zmian
  (`releases/latest/download/altstore.json`); stałe wydanie `altstore` (RD T4345) zmieniłoby adres – wymaga decyzji D.
- **T702** (06.12.2026, C-2) `SHA256SUMS.txt` liczone raz z trzech programów (`Setup`, `portable`, `.ipa`) w jednym
  kroku – bez pobierania i dopisywania (`--clobber`) sum komputera; notatki `altstore.json` jak dotąd (sekcja wersji, bez
  `--since`). Atrapa `gh` w `ci-shape.test.ts`: nowa wersja, szkic, komplet, brak pliku (ten sam i inny commit).
- **T703** (06.12.2026, C-5) `scripts/check-node.mjs` wymaga Node ≥ 22.12 (`engines` vitest 5, electron 44,
  @capacitor/cli) **i** require(esm) niewyłączonego – Node 20.19+ ma require(esm), a i tak jest zatrzymany. `node-gate`
  w CI: macierz 20.19.0 i 22.11.0. Test `tests/unit/check-node.test.ts` (skrypt na podstawionym `process`). R1 G6: dobra
  wersja z wyłączonym require(esm) (`--no-experimental-require-module`) – osobny komunikat z wartością `NODE_OPTIONS`.
- **T704** (06.12.2026, C-6) Łańcuch dostaw CI: `permissions: contents: read` na poziomie workflow (zapis tylko `verdict`,
  `actions: read` – `same-tree`); każda akcja przypięta do pełnego SHA z komentarzem wersji (te same commity co dotychczasowe
  tagi: checkout v5.1.0, setup-node v5.0.0, upload-artifact v4.6.2, download-artifact v4.3.0; podbicie = nowy SHA i
  komentarz); `actions/checkout` w jobie z zapisem z `persist-credentials: false` (gh bierze `GH_TOKEN`).
- **T705** (06.12.2026, M-1) Kanały historii (`historyList` / `Read` / `Deleted` / `Keep` / `Restore` – okno przez IPC
  i telefon przez `PhoneHost`) sprawdza `DataStore` przed jakimkolwiek plikiem: rodzaj tylko z `COLLECTIONS` + `fi`
  (`historyDeleted` – bez `fi`), id `[0-9A-Za-z_-]{1,64}` (też `record.id` w `historyKeep`), powód z listy
  `HistoryReason` (część nazwy pliku); inaczej `HistoryRequestError` („Odmowa: nieznany rodzaj wpisu w historii.” itd.).
  `RecordHistory.dir()` i `deleted()` odmawiają tak samo (obrona w głąb; `snapshot` – wersja niezapisana, w logu). Nazwa
  wersji spoza wzorca – jak dotąd brak wersji (`null`), nie błąd.
- **T706** (06.12.2026, M-7) Kosz nigdy nie przechodzi w usunięcie na stałe: `moveToBin` (`main/datastore/trash.ts`)
  ponawia `shell.trashItem` po 250 / 750 / 1500 ms (plik chwilowo trzymany – OneDrive, antywirus), plik, którego już nie
  ma – nic do przeniesienia; Kosz, który dalej odmawia (dysk sieciowy, wymienny, za długa ścieżka), zostawia plik
  z `TrashRefusedError`: „Nie udało się przenieść pliku <nazwa> do Kosza – plik został w folderze (dysk bez Kosza albo
  plik zajęty przez inny program). Spróbuj ponownie za chwilę albo usuń go w Eksploratorze.” `discardCopy` przekazuje go
  bez opakowania. Bezpieczniej niż „usunięty na stałe” ze słowem: plik problemu (uszkodzony, nowszej wersji) nie ma wersji
  w historii; na dysku bez Kosza konflikt rozstrzyga się usunięciem kopii w Eksploratorze. R1 G6 (`resolveOne`): „Zachowaj
  kopię” / „Scal” – Kosz zostaje po zapisie (Kosz przed zapisem: nieudany zapis zostawiłby wybraną wersję tylko w Koszu),
  odmowa → `ConflictBinError` („Wybrana wersja została zapisana.” + słowo Kosza) ze zmianą zapisu (`settingsWritten`),
  `conflictDecision` ją wysyła i loguje raz (`handle` jej nie powtarza); pozostałe pliki pary próbowane dalej, w paczce
  ustawienia idą z jej zmianą, reszta grupy czeka jak po błędzie. R2 G6: „Zachowaj oryginał” przy odmowie zostawia wersję
  kopii w historii (B44 – `drop` przy 40 wersjach gubił najstarszą, a komunikat każe usunąć kopię w Eksploratorze):
  „Wersja kopii została zachowana w historii wpisu.” + słowo Kosza. Ponowna próba: wersja równa najnowszej w historii nie
  jest zapisywana drugi raz (`newestIs`), oryginał z już wybraną treścią (bez stempli – `sameContentAs`) – bez migawki
  i zapisu, tylko Kosz.
- **T707** (06.12.2026, R2-4) Globalne części okna poza granicą ekranu – na komputerze pasek nad ekranem, paski
  komunikatów, paleta, dokowanie, awans, pytanie o zamrożenie, stan w zasobniku, panele mostka w osobnych oknach,
  ściągawka, zmiany z drugiego komputera, „Zmienić operację?”, toasty; na telefonie te z nich, które ma – każda we własnej
  `WindowBoundary` (`app/WindowBoundary.tsx`, wpisy `app/windowGuards.ts`). Błąd widoku: zamknięcie w jej sklepie (jak
  „×” / „Anuluj” / „Później”), toast „<część> zamknięta po błędzie widoku (<przyczyna>). Dane na dysku nie zostały
  naruszone.” i rysowanie od nowa; część, która pada znowu przed dobrym narysowaniem, zostaje schowana (bez pętli; R2 G6
  niżej); bez zamknięcia (pasek, paski komunikatów, panele) – schowana, pasek i paski wracają ze
  zmianą ekranu (`resetKey`). Przycięcie notatki ICTTJ (sam wyzwalacz) – poza krokiem. R1 G6: błąd przy pierwszym
  rysowaniu to pierwszy błąd (zamknięcie i jedno rysowanie od nowa); zasobnik zamyka `setTrayStatus(null)` (błąd
  połknięty). R2 G6: „znowu” (po tym rysowaniu, przed dobrym) porzuca kolejkę części (`onGiveUp`, domyślnie `onClose`;
  „Zmienić operację?” – wszystkie czekające jak „Anuluj”, nic nie czeka do końca sesji – `ASK_WAITING`), jeden toast
  „<część> do ponownego uruchomienia aplikacji – widok pada znowu (<przyczyna>).”, część schowana. Dobre rysowanie
  zeruje flagi dopiero znacznik `Drawn` (efekt po efektach części, z timerem kasowanym przy odmontowaniu) – w
  `componentDidUpdate` błąd w `useEffect` (zasobnik) liczył się jako pierwszy: pętla zamknięć i toastów. R3 G6: część z `resetKey` (pytanie „Zmienić operację?” – ekran / karta telefonu) wraca przy zmianie ekranu, toast mówi „do zmiany ekranu”.

- **T710** (06.12.2026, Z-4–Z-6) Dokumenty zgodne z kodem: CLAUDE.md „Etapy”, `plan.md` (iD / iE wydane w 1.23.0–1.24.0,
  IP21 odpada), `specyfikacja.md` (kopie 14 / 8 / 5 / 10, `scheduled/` i `imports/`, CI od T531, rozdział o telefonie),
  reguły: zapisy w tle także z telefonu (`dane.md`, `folder-danych.md`); „Podpis ważny do …”, `minNative` i ostrzeżenie
  o nowszej wersji opisane jako nieistniejące (`telefon.md`).
- **T711** (06.12.2026, Z-5) Osłona podwójnego dotknięcia 900 ms (`tapGuard.ts`, T581 / T598) zostaje, zapisana w
  `telefon-ekrany.md` jako świadome odstępstwo od `useHeldBusy` z RD; zapis dłuższy niż 900 ms nie jest chroniony
  (czasu zapisu na telefonie nie mierzono).
- **T712** (06.12.2026, Z-7) `docs/iphone.md`: rejestracja w Entra bez „przepływów klienta publicznego” – logowanie to kod
  autoryzacji z PKCE i przekierowaniem `financialintel://auth` (`auth.ts`); przełącznik tylko na czas skryptu kontrolnego
  z kodem urządzenia (Z-2), potem wyłączony (R1 G6, zgodnie z `telefon.md`). Niesprawdzone na prawdziwym Entra – razem
  z Z-2 (skrypt na prawdziwym OneDrive).
- **T715** (11.12.2026, D113) Wyłączenie metafor tylko w tekstach interfejsu: identyfikatory w kodzie (`fleet`, `cargo`,
  `starmap`, `radar`, `bridge`, `dock`…), trasy, `data-testid`, pola rekordów i nazwy plików zostają – zmiana nazw
  kosztowna i bez korzyści dla użytkownika. Teksty liczone w `src/shared` (podsumowania, ostrzeżenia, słownik) zmieniają
  się bez zmiany logiki. Ekran `command` znika z menu, palety i tras; gra nie zamraża nowych dni (`game/*.json`
  nietknięte – zgodność ze starszą wersją na innym komputerze).
- **T716** (11.12.2026, D113) Menu bez Dowództwa: kolejność ekranów i skróty Ctrl+1…0 jak dotąd (Ctrl+8 wolne); Cele
  i Nadchodzące zostają osobnymi ekranami do grupy 2 (6a łączy je w „Rezerwy”) – w grupie 1 tylko nazwy.
- **T717** (11.12.2026, D113) Nazwa budżetu: zapisana domyślna „Flagowiec” (`DEFAULT_SHIP_NAME`) zostaje w rekordzie,
  ekrany pokazują ją jako „Mój budżet” (`budgetNameOf` w `schema/settings.ts`); kreator zapisuje nazwę wyświetlaną.
- **T728** (D113, B3) Dowództwo usunięte: `'command'` znika z `Page` i `PhonePage`, nieznana strona (`isPage`) trafia na
  Pulpit (`resolveRoute`, wstecz, dalej); Ctrl+8 wolne.
- **T729** `store/game.ts` usunięty – nic nie ocenia ani nie zamraża dni, nie pisze `game/*.json` ani `settings.game.start`
  (komputer i telefon); pliki gry są czytane, synchronizowane i kopiowane. `calc/game.ts` z testami zostaje.
- **T730** Progi gry ukryte; `settings.game.seriousEnvelopePct` zostaje jako „Alert koperty od … % ponad limit”,
  `settings.game.noSpend` dla „Dziś bez wydatków”; bez migracji.
- **T731** Zakładka `layers` – „Rezerwy i limity” (panele „Warstwy budżetu”, „Limity i ostrzeżenia”), `general` –
  „Ogólne”; identyfikatory zakładek bez zmian.
- **T732** Klasa okrętu znika z ekranów (kafel – „Średnie koszty”); `shipClass`, `SHIP_CLASS_LABEL` w silniku zostają.
- **T733** Ostrzeżenia budżetu zostają (źródła: `fleet.ts`, `notify.ts`, `briefing.ts`, `inbox.ts`, `isNight`), bez
  „naruszeń”; ekrany awansu usunięte, dźwięk `promotion` ukryty, klucz w `config.json` zostaje.
- **T734** Raporty bez sekcji gry; kolekcja `game` w Synchronizacji i odzyskiwaniu – „Gra (wyłączona)”.
- **T735** „Nazwa okrętu” → „Nazwa budżetu” (pole `shipName` bez zmian); menu i telefon bez „okręt ”.
- **T740** (D114–D116, W1) Tokeny 6a w jednej tabeli `@shared/theme` (`THEME_TOKENS`, `HIGH_CONTRAST_TOKENS`); jasne
  w `@theme static`, ciemne pod `:root[data-theme='dark']`; zgodność i kontrast ≥ 4,5 : 1 pilnuje `w1-theme.test.ts`.
- **T741** Klasy Tailwinda bez zmian nazw: panel / raised = surface, hover = selected, muted = text-2, up = accent,
  down = negative; `dim` i `warn` (ochra) własne, ≥ 4,5 : 1 także na tint; nowe `side`, `selected`, `tint`, `on-accent`.
- **T742** Tryb: `prefs.theme` (`system | light | dark`) w config.json komputera, addytywnie; `installLook` ustawia
  `data-theme` i nasłuchuje systemu; telefon zawsze `system`.
- **T743** Bez migotania: proces główny ustawia `nativeTheme.themeSource` przed pierwszym oknem i przy zmianie;
  `backgroundColor` okien z tokenów; bez localStorage i nowego IPC. E2E: Playwright emuluje „light” – `emulateMedia`.
- **T744** Kolory rysowane skryptem tylko z `lib/theme.ts`; krzywa majątku przy zmianie trybu `restyleWealthChart`
  (`applyOptions`, bez rysowania od nowa); PDF na papierze; test na hex / `rgb(` poza `lib/theme.ts`.
- **T745** Fonty: tylko Inter 400 / 600; `font-medium` → `font-semibold`; `--font-mono` = Inter, `.num` tabelaryczne;
  JetBrains Mono usunięty.
- **T746** Klasy bazowe: fokus 2 px akcentem z odstępem 2 px, promienie 8 / 6 / 4 px, `.btn-accent` = główny przycisk,
  animacje ≤ 160 ms.
- **T747** iPhone według systemu: `Info.plist` bez `UIUserInterfaceStyle`, `capacitor.config.json` bez
  `backgroundColor`, dwa `theme-color` z `media`.
- **T748** (W2) Menu boczne 224 px na `side`, wiersze 32 px, bez podtytułów (opis i skrót w `title`), wybrany wiersz na
  powierzchni z linią 1 px; Import pod kreską z Powiadomieniami, Synchronizacją, Ustawieniami i ICTTJ; na dole stan
  zapisu i menu „Folder i synchronizacja” (`account-menu`).
- **T749** Pasek ekranu `PageHeader` / `PageBar` dla każdej trasy: tytuł 20 px, data i „dzień N z M”, ‹ miesiąc ›
  (Operacje z okresu listy, inne przez `useHeaderMonth`), „Układ”, szukaj z Ctrl+K, „Nowa operacja”; ekran nie rysuje
  własnego tytułu.
- **T750** Komponenty: `Panel` jako karta (linia 1 px, 8 px, tytuł 16 px), odstęp 24 px między panelami przez CSS,
  `Columns` z bokami 32 px; `.label` bez wersalików; `Modal` z `scrim`; baza pisma 14 / 13 / 12 px.
- **T751** Ostrzeżenia w `warn`, akcent tylko dla wpływu, wyboru i głównej akcji.
- **T752** (W3) Pulpit: pasek dnia `bridge-day` („Na dziś zostało” i trzy liczby; `tomorrowAllowance`).
- **T753** Panele Pulpitu: „Do zrobienia (N)” (nazwa układu „Podsumowanie dnia”), Stan budżetu, nowy panel „Konta”;
  tytuł i „Nowa operacja” daje pasek.
- **T754** Koperty jako kafle (pasek 4 px bez znaczników, tempo słowami w `warn`); „Plan a wykonanie”, „Plan czy impuls”.
- **T755** Operacje: lista wirtualna (wiersz 45 px, bez stronicowania), cztery liczby, baner i przełącznik „Do
  uzupełnienia” (`isUncategorized`), przyciski „Wybierz kategorię” / „Podziel wpływ” w wierszu.
- **T756** Plan miesiąca: miesiąc przez `useHeaderMonth`, wiersz „Razem”, podpowiedź przykrycia otwiera `CoverDialog`.
- **T757** Zasady ekranów: kontrolki 32 px, pismo 12 / 13 / 14 px, bez wersalików, kolory kwot jak w 6a.
- **T758** (W4) Pozostałe ekrany bez własnego tytułu; narzędzia dawnego wiersza tytułu w pasku treści `px-8 pb-4`.
- **T759** Kolor stanu: `warn` ostrzeżenie, `down` błąd i przekroczenie, akcent – wpływ, wybór, akcja, link.
- **T760** Nic poniżej 12 px (wyjątek: Sankey 10,5 / 11 px – układ liczony w `sankeyLayout` i w PDF).
- **T761** Wykresy z `useChartColors`; znaczniki krzywej majątku same strzałki, nazwy w legendzie („Nowy szczyt”,
  „Zmiana kierunku”).
- **T762** Teksty ICT w ekranach zastąpione (D117); nazwy paneli w układzie zmienione razem z tytułami (jednorazowy
  powrót do domyślnego zwinięcia i wysokości).
- **T763** Tabele w panelach chowają kolumny pomocnicze zapytaniem kontenerowym `@[640px]:`; Ustawienia – menu 224 px.
- **T764** (W5) Telefon: pasek 44 pt (nazwa, synchronizacja, „zł”, „+” = szybki wpis), duży tytuł `CompactTitle`
  przewijany z ekranem.
- **T765** Zakładki telefonu: Pulpit, Operacje, Plan, Cele, Więcej (`app/tabs.ts`); Powiadomienia w „Więcej” z licznikiem
  na „Więcej”; „Cele”, nie „Rezerwy” – ekran pokazuje cele.
- **T766** Karta na telefonie 16 px od krawędzi; wykresy o stałej szerokości liczone na 324 px treści.
- **T767** Pulpit telefonu: pasek dnia, miesiąc, kafle kopert, Do zrobienia z chevronem, Podział wpływu, ostatnie
  operacje, Stan budżetu, Konta.
- **T768** Operacje telefonu grupowane po dniach (`opsDays.ts`, wirtualizer liczy operacje), przełącznik „Do
  uzupełnienia”.
- **T769** Plan telefonu: przyklejony ‹ miesiąc › pod tytułem; `month-current` w obu trybach.
- **T770** (D117, B5) `ICT_GLOSSARY`, `ictOf` usunięte; odpowiedniki jako zwykłe wpisy `GLOSSARY`; F1 – jeden słownik.
- **T771** `BIAS_LABEL` = dobry / spokojny / trudny (klucze `bullish` / `neutral` / `bearish` bez zmian); `silverBullet`
  usunięty.
- **T772** Pule ICTTJ w tekstach: „Dopłata do konta maklerskiego”, „Nadwyżka z konta maklerskiego”; klucze i odczyt bez
  zmian; nagłówek „Dziennik” w eksporcie operacji zostaje (arkusze czytane po kolumnach).
- **T773** Strażnik `tests/unit/no-game-words.test.ts`: literały i tekst JSX w `src/renderer`, `src/mobile` i wybranych
  modułach `src/shared`, bez komentarzy i kluczy; poza skanem `calc/game.ts`; etykiety rekordów wyłączonej gry na
  wąskiej liście wyjątków.
- **T774** Strażnik ma test mutacji (wstawione słowo wykrywane).
- **T775** Cienki pasek przewijania (`::-webkit-scrollbar`) tylko na komputerze (`html:not([data-phone])`): w WebKit
  styl paska zabiera 8 px szerokości każdego przewijanego ekranu telefonu (karty 24 px od prawej krawędzi, mapa
  „Kiedy wydajesz najwięcej” za szeroka – CI WebKit PR #89); telefon ma systemowy wskaźnik nad treścią.
- **T776** Okno 1024 px (Windows CI): w „Ten komputer” przycisk „Ustaw na tym komputerze…” przechodzi pod nazwę
  (`flex-wrap`), a panel „Informacje” ma dwie kolumny tylko, gdy każda ma co najmniej 300 px (inaczej jedną), zamiast nachodzić na „Wczytanie” obok; testy menu pod prawym przyciskiem przewijają kategorię do widoku
  menu (wiersze 32 px – lista kategorii przewija się w niskim oknie) i jeden z nich biegnie w oknie 1024 × 660.
- **T777** Niskie i wąskie okno (1024 × 690, Windows CI): kolumna listy Operacji przewija się sama (lista zostaje
  200 px), zamiast przewijać całe okno pod menu; edytor operacji nie ściska swoich wierszy (`shrink-0`, panel obok
  przewija się – „Kierunek” nie znika do linii). Testy: menu wiersza po przewinięciu go do widoku (`menuOn`), Sankey
  w 75 % na ekranie węższym niż 1280 px (Windows: `setSize` liczy ramkę – 1008 px strony).
- **T779** (D118, Z1) Zrzut ekranu – obróbka (`import/screen/pixels.ts`, czyste TS na RGBA): tło = mediana jasności
  (0,299 / 0,587 / 0,114), tusz = |jasność − tło| / 110 (do 1), obraz szary: biały = brak tuszu – ciemne tło odwrócone,
  kolorowy tekst szary.
- **T780** Kreska (przekreślona kwota): w wierszu pikseli ciąg tuszu > 0,5 ≥ 1,5 × wysokość tekstu (mediana wysokości
  bloków tuszu – słów, bez pionowych ciągów > 80 px i > 1/12 wysokości: pasek przewijania, ramka; bez bloków 20 px),
  ≤ 3 wiersze grubości, 2 wiersze nad i pod w większości bez tuszu, < 40 % szerokości (dłuższa – linia listy, też
  wymazana). Wymazana przed powiększeniem; kreska litery przez nią (tusz nad i pod) zostaje.
- **T781** Powiększenie dwuliniowe ×(35 px ÷ wysokość tekstu) w 1…4, wynik ≤ 16 Mpx – obraz większy niż 16 Mpx bywa
  zmniejszony (pamięć Tesseracta w WebAssembly). `Stroke` we współrzędnych wyniku: `y` – górny wiersz, `x1` – wyłącznie.
- **T782** Układ (`screen/layout.ts`): linie rozpoznania łączone po wysokości (kolumny wiersza bywają w osobnych blokach),
  komórki po przerwach > 1,5 × wysokość tekstu. Linia bez kwoty z datą – nagłówek dnia; wiersz = linia z kwotą i datą
  (własną albo nagłówka), „Szczegóły” albo kategorią – saldo nad listą nie jest wierszem.
- **T783** Data: `d.mm.rrrr`, `rrrr-mm-dd`, „20 listopada[ 2026][, 14:03]” (dopełniacz, mianownik, skróty, bez ogonków),
  „dzisiaj”, „wczoraj”; bez roku – D118 (4) (29 lutego – ostatni rok przestępny). Z dwóch dat ta sama w swojej komórce
  („Kino 3 Maja” to nazwa). Godzina tylko do sprawdzenia.
- **T784** Kwota: ostatnia w wierszu (słowa jednej komórki razem); O→0 w cyfrach, „PŁN”, „zł” / „zl”, każda pauza = minus,
  spacje tysięcy, przecinek / kropka groszy; bez separatora groszy – dwie ostatnie cyfry i `doubt: 'amount'`; sama liczba
  (bez znaku, groszy i PLN) nie jest kwotą.
- **T785** Nazwa: reszta wiersza bez śmieci ikony (nawias i ≤ 3 litery), „Szczegóły”, „v”, „|”, „>”, daty i kwoty;
  kategoria mBanku – komórka „X - Y” przed kwotą, gdy obok jest nazwa. Słowo nazwy < 60 % – `doubt: 'name'`
  (kolejność: kwota, data, nazwa). `cancelled` – środek kreski w 25–85 % wysokości słów kwoty, ≥ 50 % ich szerokości.
- **T786** `screenFile` (`screen/file.ts`): `MbankFile` 'zrzut' z wierszy z datą i kwotą, `line` kolejno od 1,
  `counterparty` = `description` = nazwa, `operation` ''; tożsamość – `rowIdentity` (data, nazwa, kwota).
- **T787** Format `zrzut` w planie: klucz `scr:` (`keyKindOf`, `keyKindOfFile`, `formatOfBanks`), bez `bank.source`
  (jak CSV); miara B5 także do zrzutów (`byMeasure`, `fileKeys` usuniętych), nazwy z tolerancją błędów rozpoznania
  (`misreadAlike`: klucze o 1 zmianę na 6 liter, co najmniej 4 litery, krótsza w dłuższej od 5 – tylko przy wierszu
  zrzutu). Panel duplikatów: zrzut ↔ inny format tylko na tym samym koncie, nigdy zrzut ↔ zrzut. `Returned.format`
  – „wróciła z importem zrzutu ekranu” („pliku CSV”). `analyzeImport({ parsed })` – plan na koncie `chosen`.
- **T794** (1.26.0, po połączeniu Z1 + Z2 na prawdziwym Tesseract) Kreska przekreślenia przecina tekst: tusz glifów nad
  i pod nią (do 0,6 × wysokości tekstu) w ≥ 25 % jej kolumn. Brzeg ikony (obrys karty mBanku) i podkreślenie nie są
  kreskami i nie są wymazywane – połowa wymazanej ikony czytała się jako „|”, a obok psuła daty i kwoty („70,002”).
  Wysokość tekstu: blok słowa dzielony w pionie na wiersze tuszu (nazwa nad datą to dwie wysokości, nie jedna).
- **T795** (1.26.0) Odczyt wierszy po prawdziwym Tesseract: data bez kropek albo z przesuniętą („2122026”, „212.2026”)
  jako d(d) mm rrrr (rok do 10 lat wstecz, dzień nie po dziś); ikona przeczytana jako 1–2 znaki przed nazwą i dalej od
  niej niż 0,6 × wysokość tekstu odpada; strzałka kategorii czytana jako litera odcięta.
- **T796** (1.26.0) Lista telefonu (nazwa i kwota w linii, data z godziną albo „Szczegóły” tuż pod nią): linia daty bez
  kwoty bliżej niż 1,2 × wysokość tekstu pod wierszem bez własnej daty należy do niego, nie jest nagłówkiem dnia; wiersz
  bez daty, linku i kategorii czeka na taką linię, bez niej odpada (saldo nad listą). Test na fiksturach porównuje nazwę
  bez spacji i wielkości liter – to poprawia użytkownik na liście; data, kwota i przekreślenie dokładnie.
- **T800** (1.26.0, Z4) Ekran telefonu „Dodaj ze zrzutu ekranu” to `PhoneTab 'screenshot'` (wiersz „Więcej” pod
  Powiadomieniami), bez trasy w `PAGE_IDS`; własne karty zamiast tabeli `ScreenReview` (nie mieści się w 324 pt).
- **T801** Telefon w imporcie: `importOnPhone()` (`appInfo.platform === 'ios'`) – bez `importBackup` (kopie robi
  komputer), paczka `imports/` zostaje („Cofnij”), teksty ponowień mówią „dotknij”.
- **T802** `runImport({ quiet })` zwraca `ImportDone | null`; telefon sam mówi „Dodano N operacji z konta X” z „Cofnij”.
- **T803** Decyzje domyślne telefonu = puste `choices` (jak „Importuj” bez decyzji na komputerze): propozycje reguł
  i rozpoznania przyjęte, bez uczenia reguł, kategoria banku nieprzyjęta (D68), niepewne połączenie z wpisem ręcznym nie.
- **T804** Plan przed zapisem przy każdej zmianie listy (300 ms), zapamiętany plik sesji (Worker oddaje kopię – nie
  porównuj obiektu wysłanego); „Dodaj N” = wiersze tworzące operację; zero nowych – zero zapisów (także `log`).
- **T805** Dane zmienione w trakcie: nowy plan, odmowa podpisu planu w `runImport`, `reimportSuspicion` jako pytanie.
- **T806** Synchronizacja nie blokuje dodawania (offline, D118 (1)); przy nieświeżej kopii ekran o tym mówi.
- **T807** Wskazówka po zapisie: budżet uruchomiony → Powiadomienia („Bez kategorii”), inaczej → Operacje.
- **T808** HEIC bez konwersji (iOS zwykle oddaje JPEG przy `accept="image/*"`): komunikat dekodera + zdanie o HEIC.
- **T809** `recognize.ts` – rzutowanie wejścia Tesseracta (tsconfig telefonu z typami Node); E2E telefonu na fiksturze
  `xtb-ciemny.png`, daty przez `dayWithYear`.
- **T788** (1.26.0, Z2, dopisane po przeglądzie R1) Zależności OCR przypięte dokładnie: `tesseract.js` 7.0.0 i
  `@tesseract.js-data/pol` 1.0.0 (słownik `4.0.0_best_int`); `pngjs` tylko w testach; postinstall Tesseracta wyłączony.
- **T789** Pliki OCR (pracownik, rdzenie, `pol.traineddata.gz`) kopiuje wtyczka `scripts/ocr-assets.mjs` do
  `out/renderer/ocr/` i `out/mobile/ocr/` pod stałymi nazwami, ładowane względem `document.baseURI` (działa z `file://`
  i z asar). CSP obu buildów: `'wasm-unsafe-eval'` i `worker-src 'self'`, bez `blob:`; `check-code` pomija ciągi base64
  ≥ 1000 znaków.
- **T790** Obraz do Tesseracta jako PGM (szary z `prepare`); `lines.ts` – wspólne dla okna i testu w node; rdzeń
  simd-lstm albo lstm wybiera aplikacja (test SIMD WebAssembly); `cacheMethod: 'none'` (nic w IndexedDB).
- **T791** Fikstury zrzutów syntetyczne: PNG z HTML przez Playwright (zmyślone nazwy i kwoty) + oczekiwane wiersze JSON.
- **T792** Jeden pracownik OCR, uruchamiany leniwie, obrazy w kolejce, zamknięcie po 60 s bezczynności i po błędzie;
  `errorHandler` (błąd startu bez nieobsłużonego wyjątku); limity obrazu 25 MB, 8000 px na bok, 40 Mpx.
- **T793** E2E plików OCR (`ocr-files.spec.ts`): w oknie zbudowanej aplikacji pracownik Tesseracta z `ocr/` przez jego
  protokół wiadomości (jak `createWorker.js` 7.0.0) – rdzeń, słownik bez pamięci podręcznej, odczyt obrazu PGM.
- **T797** (Z3) Sklep komputera `features/import/screen.ts` (osobny od `useImport`); `loadScreenFile` przez wspólne
  `openFile` (te same strażniki co plik z banku); konto domyślne według D118 (5).
- **T798** Zrzut nie przesuwa `lastImport` ani `coveredTo` konta (i od T813 nie pisze `log`); teksty „znalezione
  w innym formacie” biorą format z operacji.
- **T799** Wejścia komputera: przycisk „Zrzut ekranu…”, upuszczenie obrazu (rozpoznany po typie albo pierwszych bajtach),
  wklejenie (Ctrl+V poza polem tekstowym).
- **T810** (przegląd R1 1) Zrzut pokazuje część dnia (krawędź ekranu, zrzut przed końcem dnia) – dopasowanie wiersza
  do operacji tylko ze zrzutów (klucz `scr:`, bez klucza pliku banku w `altKeys`) jest pewne, gdy dzień jest cały
  w którymś zrzucie (między pierwszym a ostatnim dniem pliku albo operacji tamtego importu – `importedAt`), gdy oba
  ucinają go po tej samej stronie (oba najwcześniejszy albo oba najpóźniejszy – części są jedna w drugiej) albo gdy zrzut
  ma wszystkie operacje tamtego importu (ten sam zrzut). Inaczej najpierw pewna operacja tego dnia, nazwy i kwoty, potem
  `maybe`: pominięty (liczony jako znany), zaznaczony (`restoreDeleted`) – nowa operacja z kolejnym wolnym wystąpieniem
  klucza. Komputer: „Dopasowania” → „Może już są w budżecie”; telefon: „To inna operacja – dodaj” (zostaje po zmianie listy).
- **T811** (R1 2, 4) Pokrycie zrzutu = daty jego wierszy (`coverageOf`), ±3 dni do operacji tylko z tych dni (przejścia
  B5 i usuniętych); plik banku – okres jak dotąd. Wpisy ręczne przy zrzucie: `alikeNames(…, screen)` i
  `looseMatch(…, screen)` (błąd rozpoznania = ta sama nazwa).
- **T812** (R1 5) `runImport` zwraca `ImportDone` także przy części odmówionej po operacjach (`partial` – czego nie
  zapisano); komputer bez zmian (czyta `done`), telefon: notka „Dodano …” z „Zapis niepełny”, „Cofnij” gdy paczka jest.
- **T813** (R1 7) Import zrzutu nie pisze `settings.import.log`; „Cofnij” cofnięcia przywraca wpis tylko importowi, który
  go napisał (`after.lastImport === at`). Skutek: `importsMark` (T332) nie widzi importu zrzutu z innego komputera –
  „Wróciły po usunięciu” po nim pokaże ekran Powiadomień albo następny import.
- **T814** (R1 6, 9) Panel duplikatów: klucze `scr:` poza parą „ten sam wiersz na dwóch kontach” (konto zrzutu wybiera
  użytkownik). Kwota 0 zł zrzutu = brak kwoty (`takenByDefault`, `fileRows`, `screenFile`).
- **T815** (R1 3, 8, 10) Upuszczony plik nieczytelny (folder, plik zniknął) idzie drogą pliku z banku („Nie udało się
  odczytać pliku…”, `openDroppedFile`). Nieudany start OCR kończy pracownika Tesseracta (złapany przy `new Worker` w
  wywołaniu `createWorker`). Powiększenie zrzutu na komputerze należy do jednego obrazu.
- **T816** (przegląd R2 1) „Ten sam zrzut jeszcze raz” (T810) tylko, gdy zrzut ma każdą inną operację tamtego importu
  i co najmniej jedną – sama jedna to żaden znak (import mógł wnieść jeden wiersz, resztę usunięto albo przeniesiono). Dni
  tamtego importu – z dat odczytanych (data w kluczu `scr:`: operacja się liczy, gdy jej klucz pasuje do daty, kwoty
  i opisu banku – `readDay`), nigdy z daty zmienionej potem przez użytkownika. Koszt: zrzut jednej operacji drugi raz to
  `maybe` – domyślnie niebrany, więc bez dubla i bez zapisu (rozróżnić go od innego zrzutu z tym dniem na brzegu się nie
  da; okres z paczki `imports/` odrzucony – plan go nie dostaje, paczek jest 10).
- **T817** (R2 5, zmienia T811) Pokrycie zrzutu: dni wierszy wziętych oraz dni ściśle między pierwszym a ostatnim dniem
  odczytanym (wiersze wzięte i nie), na których zrzut nie ma żadnego wiersza – pokazane w całości, puste (operacja banku
  z takiego dnia to wiersz zrzutu z inną datą, B5 ±3 dni). Dzień tylko z wierszami niewziętymi (odznaczone, przekreślone,
  bez kwoty – `MbankFile.notTakenDays` ze `screenFile`, który dostaje całą listę z `take`) – niepokryty (R1 2); dni przed
  pierwszym i po ostatnim – nigdy. Te same pierwszy i ostatni dzień liczy `screenDoubts`.
- **T818** (R2 3) Wiersz `maybe` dostaje w planie `join` – wpis ręczny (dokładny albo pewny luźny, bez `ask`) albo stronę
  przelewu F10 z tego, co zostało po wierszach bez wątpliwości (drugi przebieg `joinWaiting`); zaznaczony łączy się z nim
  jak `merge` (`maybeJoins`: liczony jako połączony, poza grupami, bez nowej operacji). Wire: `join.tx` jako `txRef`.
- **T819** (R2 2, 4) Telefon trzyma „To inna operacja – dodaj” w `useScreen.picks` po id wiersza listy i nakłada na każdy
  plan (`syncPicks` – po `planScreen`, po każdej zmianie `useImport.plan`; `planned.ids` – wiersz listy wiersza planu).
  Plany listy telefonu bez migawki N12 (`loadScreenFile(…, { quiet })`), „Odrzuć” = `discardScreenImport` (bez „Cofnij”);
  komputer bez zmian. `ImportDone.created` – „bez kategorii” na telefonie z utworzonych operacji (też bez paczki).
- **T820** (1.26.0, D119) Wykresy jako własne SVG: szerokość z `ResizeObserver` (`components/chart/useChartSize.ts`),
  napisy 12 px / 11 px telefon, nigdy `viewBox` skalujący tekst; prymitywy i skale w `components/chart/`; tokeny
  `ChartColors` (`series`, `fill`, `context`, `wash`, `ramp`…) z `THEME_TOKENS`. `lightweight-charts` usunięty.
- **T828** (1.26.0) Prognoza: addytywne `Forecast.monthsNet` (ta sama formuła co `ForecastYear.net`, ostatni miesiąc roku =
  `net`) i `Forecast.purchases` (miesiąc zakupu celu z terminem wg T498, kwota = cel) – liczby silnika bez zmian.
- **T830** (1.26.0) Mapa „Kiedy wydajesz”: kroki rampy z kwartyli kosztów komórek, najdroższa – krok 4; telefon – pory
  dnia po 3 h w poprzek, dni w dół, komórka ≥ 44 × 44 px (kolumna 00–06 tylko z zakupami nocnymi – wtedy mapa przewija się w bok), wybór pory = zakres godzin (`d:h-h2`).
- **T836** (1.26.0) Test okna 1100 × 680 (`operations-bulk-menu.spec.ts`) przewija ostatni wiersz na środek listy przed
  prawym klikiem – wieczorem baner przypomnienia spycha go pod stopkę sum (test zależny od pory dnia, czerwony też na `main`); po przewinięciu czeka dwie klatki, bo menu zamyka się na zdarzenie przewinięcia.
- **T837** (1.26.0) `inFakeTime` w `tests/mobile/phone.test.ts` po wyczerpaniu budżetu daje jeszcze do 20 prawdziwych obrotów pętli (bez przesuwania zegara) – praca poza zegarem (IndexedDB) kończyła się tuż po budżecie na Node 26 w CI; granica czasu testu bez zmian.
- **T840** (13.12.2026, D120) Bramka Stop uruchamia testy powiązane po nazwie pliku, nie `vitest related`: dla wspólnego
  modułu w RD `related` brał prawie cały zestaw (6 min 45 s). Najwyżej 3 odbicia bramki na zmianę; bramka jest fail-open
  (błąd samej bramki nie blokuje sesji). `docs/gotowe.json` – wpis nie znika, jego `test` się nie zmienia, wolno zmienić
  `passes`; po wydaniu lista trafia do `docs/archiwum/gotowe-<wersja>.json`.
- **T841** (17.12.2026, D121) Źródło profilu w prywatnym `Clatir/claude-config` (`skills/profil-decyzji/`), kopia
  w `.claude/skills/profil-decyzji/` z sumą `SHA256` (SHA-256 tekstu z LF). `scripts/profile-sum.mjs` (czyste funkcje,
  test `tests/unit/profile-sum.test.ts`) sprawdza zgodność kopii w `scripts/check-context.mjs` (CI); skill ma limit pliku
  reguł. Część FI (strefy, reguły FI-1…FI-5, dziennik korekt, liczniki) – `.claude/profil-projektu.md`, bo sesja
  w chmurze nie widzi `~/.claude`. Szczegóły pieniędzy tylko w części FI, wspólny skill cytuje same identyfikatory.
- **T842** (17.12.2026) E2E `phone-6a.spec.ts` „Kiedy wydajesz”: komórka pokazuje operacje od największej, a w fiksturze
  Allegro (180 zł, 16:20, trzy dni wstecz) remisuje z Biedronką w poniedziałek, gdy test idzie w czwartek – test sprawdza,
  że Biedronka jest na liście, nie że jest pierwsza (padał w czwartki; kod aplikacji bez zmian).

### Paczka autonomiczna 21–22.12.2026 (1.27.0): zależności, testy własności, dryf, silnik, odbiór maszynowy
- **T843** (21.12.2026, zależności – `docs/zaleznosci-raport.md`) Vite 8: minifikacja JS `minify: 'oxc'` (domyślna) w obu
  buildach zamiast `'esbuild'` (nie jest już zależnością Vite); CSS – domyślny Lightning CSS.
- **T844** Vite 8 wymaga electron-vite 6; `@vitejs/plugin-react` zostaje 5.2 (6.x – Oxc zamiast Babel – osobna decyzja).
- **T845** TypeScript 7 przyjęty: `typecheck` bez zmian w kodzie i tsconfig; projekt nie używa API JS TypeScriptu.
- **T846** `safeStorage` synchroniczne zostaje w Electronie 45 (przestarzałe, działa); przejście na `*Async` – warunek
  Electronu 46.
- **T847** Capacitor 8.7.1 (core, cli, ios) i najnowsze wtyczki 8.x, przypięte dokładnie; `Package.swift` przez
  `npx cap sync ios`.
- **T848** `@types/node` zostaje 22.x (najniższy Node CI 22.12); wyżej – razem z decyzją o minimalnym Node.
- **T849** E2E telefonu z własnym `viewport` innym niż urządzenie podaje też `screen` (Playwright ≥ 1.66).
- **T850** (21.12.2026, niestabilne testy – `docs/wlasnosci-niestabilne-raport.md`) Test na udawanym zegarze czeka tylko na
  rzeczy na tym zegarze: `crypto.subtle.digest` w `phone.test.ts` podstawiony przez `digestAtOnce` (SHA-256 z `node:crypto`
  przez `process.getBuiltinModule`); kod aplikacji bez zmian.
- **T851** `FI_ICTJ_INSTALLED` (ścieżka programu albo `none`): `findIctjExe` nie pyta wtedy `%LOCALAPPDATA%` ani rejestru;
  `launch()` w E2E daje `none`; pusta wartość = pytanie komputera (laboratorium audytu `''`, DO.25).
- **T852** E2E bez ponawiania akcji w pętli „aż zadziała”: najpierw stan, w którym akcja ma sens (`settledBox`), potem
  jedna akcja i oczekiwanie na skutek.
- **T853** Testy własności: fast-check 5.0.1 (przypięty, devDependency), `tests/unit/wlasnosci/*.test.ts`, `numRuns` ≤ 200
  (katalog < 10 s), losowe ziarno, zawsze `await fc.assert`; błąd silnika – kontrprzykład jako `it.fails` z
  `// bug W-<x><n>` i filtr w własności do poprawki.
- **T870** (21.12.2026, dryf z ICTTJ i RD – `docs/dryf/naprawy.md`) Odczyt z ponawianiem błędów plików w chmurze
  (`READ_RETRYABLE`: UNKNOWN, EIO, ETIMEDOUT, ECANCELED, EAGAIN i kody blokady); znany plik, którego `stat` pada inaczej niż
  ENOENT / ENOTDIR, zostaje w pamięci, jak był; skan folderu – kody chmury jedna próba (`folder-danych.md`); decyzja
  w konflikcie czeka, gdy którejś strony nie da się sprawdzić.
- **T871** Błąd odczytu przy ZIP z nazwą pliku (`unreadableFile`, `unreadableFileOf`); `zipFolder` próbuje drugi raz po
  1,5 s; EPERM znaczy „zniknął” tylko przy ENOENT z `lstat`.
- **T872** Magazyn czyta tylko pliki `.json` z katalogów kolekcji i korzenia (`isStoreFile` – `listDataFiles`, `loadFile`).
- **T873** „Zachowaj tę wersję” przy oryginale nie wyrzuca do Kosza kopii zapisanej nowszą wersją (`keepOriginalRefusal`,
  `@shared/conflicts` – okno i main); uszkodzona kopia może iść do Kosza.
- **T874** Autostart na Windows: `getLoginItemSettings` ze ścieżką w cudzysłowie (`loginReadPath`), `setLoginItemSettings`
  z gołą; `samePath` bez cudzysłowów; scenariusz Windows CI tylko przy `CI`, sprząta wpis Run.
- **T875** Rotacja kopii nigdy nie psuje kopii: każdy stary ZIP osobno z `withRetry`, błędy w `rotateErrors`, log w `index.ts`.
- **T876** BOM zdejmuje jeden helper `stripBom` (`@shared/json`) – config.json, `records.ts`, `ictj.ts`; config.json będący
  tablicą JSON jest uszkodzony.
- **T877** Odzysk z `.config.json.tmp-*` przy braku albo uszkodzeniu config.json (najnowszy czytelny, zapisany od razu);
  sieroty usuwane po odczycie w kolejce zapisów, tylko instancja główna, nigdy przy `loadFailed`.
- **T878** `ConfigStore.flush()` wykonuje najpierw zaległy zapis z ponowienia; `window-all-closed` po `closeStore` czeka
  `Promise.race([config.flush(), 3 s])`.
- **T879** Plik `unreadable` nie jest błędem: baner, licznik „Synchronizacja” i Powiadomienia liczą błędy przez
  `fileErrorCount`; czekające pliki – osobny baner (D125).
- **T880** `NumberField`: wyjście z pola i Enter przez jedno `leave()`; flaga `handled` chroni przed drugim komunikatem.
- **T881** Menu „Układ”: `max-h-[calc(100vh-160px)]` i `shrink-0` dzieci – lista nie zapada się w niskim oknie.
- **T882** `diffRecords`: te same id w innej kolejności to zmiana całej tablicy (`commonOrder`, RD 5e9f8b2f).
- **T883** Źródło AltStore: .ipa czytane raz – `size` i `sha256` z tych samych bajtów; opis zapasowy; skrypt samodzielny
  CLI (test na plikach tymczasowych).
- **T884** `graphErrorText` z RD (bez `UPLOAD_TIMEOUT`, z `noDownloadUrl`), teksty w trzeciej osobie, przy 403 „folder”;
  `Retry-After` także jako data HTTP (D126).
- **T885** `checkCaseClash` w `checkTree`; test na prawdziwym drzewie pomijany na systemie plików bez rozróżniania wielkości liter.
- **T886** `merge3` ze znaną bazą: kolejność wspólnych id bierze strona, która jako jedyna ją zmieniła (`mineOrders`);
  obie różnie albo brak bazy – `theirs`, kolejność nigdy nie jest konfliktem; „Wersje mają tę samą treść.” tylko przy
  pustej liście różnic karty (`mergeIsClean`, `readableDiff`).
- **T890** (22.12.2026, silnik po testach własności – `docs/silnik-poprawki-raport.md`) Remis salda otwarcia konta (dzień
  i `updatedAt`) i potwierdzenia salda (dzień i `createdAt`) rozstrzyga wyższe id, nigdy kolejność plików (W-F1); jedna
  reguła `openingOf` / `openingsOf`, także krzywa majątku (`intel.ts` `balancesAt`).
- **T891** Alarmy „korekta salda” w porządku operacji silnika (`sortedOps`), nie listy (W-F2, E1-1).
- **T892** Zwrot w drodze (T289): z wpływów równie bliskich kwocie najpierw ten, którego nie weźmie żaden później czekający
  zakup, potem wcześniejszy dzień, potem niższe id (W-H2); poza remisem bez zmian.
- **T893** Dostawa „sprzed startu” z parą niesie flagi pary (`near`, `mismatch`, `walletTyped`; B22, B69), stan zostaje
  „sprzed startu” (B19); lista „Pominięte i sprzed startu” pokazuje „inna kwota” z kwotą i dniem operacji banku (W-H3).
- **T894** Rezerwa wpłaty dla wskazanego przyszłego zakupu (D94) w trybie jawnym (D91): budżet = wpłata − zarezerwowane −
  `min(przypisane, ma oddać)` – ponad dług przypisują pieniądze czekające na przypisanie (W-H1).
- **T895** Zdarzenia „konto dołącza” jednego dnia w kolejności id konta (klucz `0a <id>` w `computeFleet`, W-F3).
- **T896** Testy własności planu spłaty: dokładność groszy tylko dla wejść w `Number.MAX_SAFE_INTEGER / 8` (`arbInput`);
  skrajne wejście (`arbAnyInput`) – liczby skończone, ≤ 600 miesięcy (pytanie P2).
- **T897** Pary dokowania: przy tej samej odległości starsza operacja, przy tej samej chwili (wiersze jednego importu) –
  niższe id, w porównaniu par dokładnych i „prawie tej kwoty” (W-H4); generator testu z `oneImport`.
- **T900** (22.12.2026, odbiór SY.16) Powiadomienia procesu głównego („Kopie zapasowe nie powstają”, „Aktualizacja
  czeka”) tylko przez `appNotify`: w ciszy nocnej z `fi.json` (bez folderu 23:00–05:00) czekają – jedno na `tag`,
  najnowsze – i przychodzą przy pierwszym sprawdzeniu po niej (co minutę, gdy coś czeka, i na `resume`); czysta decyzja
  `releaseNotices` (`shared/systemNotice.ts`). Ostrzeżenie o kopiach w ciszy nie liczy się jako powiedziane – powie je
  następne sprawdzenie kopii po ciszy, z wiekiem z tej chwili. Kanał `notify` okna bez zmian (okno szanuje ciszę samo).
- **T901** Tytuł (120) i treść (500 znaków) powiadomienia ucinane między słowami z „…” wliczonym w limit (`clipText`);
  słowo dłuższe niż pół limitu – w środku, nigdy pół pary znaków spoza BMP.
- **T902** (odbiór SY.24) Deinstalator NSIS (`resources/installer.nsh`, `nsis.include`; wzór RD): `customUnInstall` tylko
  pod `${ifNot} ${isUpdated}` usuwa `HKCU\…\Run` i `…\StartupApproved\Run` „Financial Intel”, gdy wartość zaczyna się od
  exe tej instalacji; `loginItemName` przeniesione do czystego `main/loginItem.ts` (test porównuje nazwę).
- **T909** (odbiór – raty celów 0 zł w personie `rok`) Silnik bez zmian: bufor i fundusz sprawdzane na przełomie przed
  pensją (`payMonth`), więc bufor równy celowi przechodzi, choć pensja 1. dnia go uszczupla; w personie bufor był pełny
  (19 500 / 19 500 zł 31.12), więc poniżej celu był fundusz awaryjny (40 403,94 zł) – dane, nie reguła (D13, D87). Strażnik
  `tests/unit/goal-rates-turn.test.ts` (mutacja „sprawdzenie po pensji” wykryta). Wyrocznia: remis salda otwarcia po id (T890).
- **T910** (22.12.2026, profil D121 rozdz. 7) Bez odpowiedzi do startu paczki 1.27.0 zostawione: D109 IP21, IP24 i D112
  Q1–Q12 (lista „Do przejrzenia” z 17.12.2026, sprzed D121 – jedna T zamiast zmiany wpisów).
- **T904** (odbiór TEL-4) Pola kwot, liczb, dat, miesięcy i godzin mają `data-field` (komponenty pól), a `phone.css` daje
  im na telefonie najmniejszą szerokość w `em` najdłuższej zwykłej wartości (16 px; `ch` za wąskie przy cyfrach
  tabelarycznych); węższe wcięcie – `--field-min`. Test `expectFieldsWhole` (`tests/e2e-mobile/field-fit.ts`) – wartość
  i wzór mieszczą się, pole nie zachodzi na sąsiada.
- **T905** `Badge` nigdy nie łamie linii: brak miejsca – „…”, pełny tekst w `title`; znacznik-zdanie – `wrap`.
- **T906** PDF podsumowania: Sankey rysuje `sankeyPaperSvg` (`shared/sankeyLayout.ts`) – nazwa nad kwotą, łamana na tyle
  wierszy, ile trzeba, węzły rozsunięte o najwyższą etykietę; szerokość strony bez zmian. Ekran – `sankeySvg` jak dotąd.
- **T907** „drawdown” w strażniku słów UI (`no-game-words.test.ts`); hasło „Spadek od szczytu” w `GLOSSARY`.
- **T908** `spokenText`: ukryta kwota w przypadku słowa przed nią – po „o / na / za” (i strzałce czytanej „na”) „ukrytą
  kwotę”, po „z / od / do / bez / brakuje / zabraknie” – „ukrytej kwoty”, inaczej „kwota ukryta”.
- **T911** (przegląd R1–R2 paczki) Telefon: linie podziału (edytor operacji, szybki wpis) – kolumna kwoty na szerokość pola
  (`--amount-track` w `phone.css`), kategoria obok, kto płaci / tagi / „×” w wierszu pod spodem, tagi części bez wcięcia
  komputera; komputer bez zmian (stała kolumna 96 / 92 px). Test na 288 px (375 pt przy 130 %).

### Naprawy po przeglądzie poprawności (22.12.2026, 1.27.1; raport `docs/przeglad-poprawnosci/naprawy.md`)
Każda poprawka przywraca zachowanie ze specyfikacji albo decyzji (klasa a, D121); zmiany widoczne wg profilu – D132–D137.
- **T912** (FOL-1) Nadpisanie, które usuwa wersję bez śladu („Zachowaj kopię”, „Scal”, przywrócenie rekordu i fi.json,
  `keepDuplicate`), odmawia, gdy wersja nie trafiła do `.history` – jak usunięcie (B112, T249); zwykły zapis edycji nie.
- **T913** (FOL-4) Wersja nowszego formatu z historii jest tylko do odczytu: przywrócenie przez `migrateRaw`,
  `NewerFileError` z `NEWER_VERSION_MESSAGE`; starsza – migrowana.
- **T914** (SCH-1) `AMOUNT_FIELDS` scalania: `loot.envelopes.*`, `priceIgnored`, `repaid`.
- **T915** (SCH-2) Reguła importu: `match` i `label` do 300 znaków (jak `counterparty` i nazwa z banku, T241); bez
  przycinania klucza (dopasowanie bez zmian).
- **T916** (STO-2) Decyzja „ich wersja” / usunięcie w trakcie zapisu rekordu (`sending`) → `decidedMidSave`; po udanym
  zapisie `followDecision` powtarza usunięcie albo zapis ich wersji (wzór B48 `savedAfter`).
- **T917** (TEL-2) Host telefonu: `open()` trzyma obietnicę `opening`; `applyExternal` w trakcie otwierania czeka (pętla
  do skutku) i idzie kolejką magazynu (T306); `opening` zeruje tylko jego właściciel; licznik zamknięć – `close()` czeka na
  otwarcie, otwarcie po zamknięciu nie przypisuje magazynu.
- **T918** (TEL-3) Nieczytelny / uszkodzony / nowszy fi.json na telefonie → `loadCurrent` `{ ok: false }` z komunikatem
  jak na komputerze; okno ponawia po `host.pulled()` (udany przebieg synchronizacji, nigdy w pierwszej kopii – T576);
  `close()` zeruje stan porażki.
- **T919** (TSY-1) Synchronizacja telefonu: przeniesienia plików i folderów osobno; plik – najgłębsze przeniesienie
  folderu; usunięcia za przeniesieniem folderu, chyba że folder wyniósł plik z wnętrza usuwanego poddrzewa.
- **T920** (RAP-1) Termin opłaty po bieżącym miesiącu zapłacony płatnością do dziś (w jego oknie, T208/T375) należy do
  `plannedDues` jak termin zaplanowany (T398): nie jest pozycją Radaru ani najbliższym terminem; `accountsAhead` liczy
  pozycje tylko w oknie.
- **T921** (PLN-1) Płatność pożyczki z datą po dziś płaci w swoim dniu (T398 dla pożyczek): `LoanState.ahead`; Radar
  pokrywa nimi raty po kolei (pokryta – bez wiersza, częściowo – reszta), salda naprzód liczą operację raz; spłaty udzielonej
  i pożyczenie wpisane z góry (`lentAhead`) w linii osłon w swoich dniach.
- **T922** (KRE-1) Zasięg po resztce miesiąca liczy dług po ratach zapłaconych w resztce (`debtAt(month)`).
- **T923** (WAR-1, KRE-2) Pożyczka zamknięta od warszawskiego dnia `closedAt` (T293). Pożyczka liczy się od dnia rekordu
  albo pierwszej własnej operacji – co wcześniej (`LoanState.first`, `counts`, `loanCounts`) – w silniku, kursie (raty,
  przepływy, `loanCosts`), prognozie, planie spłaty, zasięgu na koniec miesięcy i majątku netto (D72).
- **T924** (PLN-2) Limit koperty z zapasem i pokryciami – jedna funkcja `envelopeLimit` (silnik, debriefing, plan roczny,
  „Podstawowy przydział”).
- **T925** (RAP-2, RAP-3) Porównanie miesiąca i „Plan czy impuls” (także w debriefingu) liczą miesiąc w toku do dziś:
  wymagany `today`, lista przez `upToDay` (AP-36, T421).
- **T928** (WAR-2) „Uruchom budżet” zapisuje saldo otwarcia każdego konta budżetu regułą kroku 6 (puste pole bez salda →
  0 zł na początek dnia startu, T51, T158; konto z saldem – zostaje, B8); jedno źródło `startOpenings` / `startMoney`.
  Budżety uruchomione wcześniej – bez zmian (pytanie w `docs/postep.md`).
- **T929** (DOK-1) Parowanie dokładne: najbliższa wolna operacja (T897), a wpis bez wolnej operacji w oknie przejmuje
  operację wcześniejszego wpisu, który ma inną (ścieżka powiększająca); przy pełnym parowaniu wynik bez zmian.
- **T930** (DOK-2) Dopłata zadokowana z wpisem usuniętym w ICTTJ zostaje na liście jako wypływ do ponownego podziału ze
  znacznikiem „wpis usunięty” (T162); „Podziel” – dokowanie bez wpisu i puli.
- **T931** (DOK-3) Dostawy liczą się jak w silniku – od startu i od salda otwarcia konta; pierwszy dzień okna pary widziany
  od sald kont, na które przychodzą pieniądze z XTB; wpis bez pary sprzed salda Portfela XTB – „sprzed startu” z dopiskiem
  „w saldzie otwarcia konta”; `splitRefusal` – podział wpisu sprzed startu albo salda otwarcia odmawia.
- **T932** (ICT-1) Wpis uznany za usunięty, gdy odczyt migawki jest ≥ `ENTRY_GONE_GRACE_MS` (10 min) późniejszy od chwili,
  gdy to urządzenie pierwszy raz zobaczyło dokowanie – chyba że operacja dokowania jest dokładną parą obecnego,
  niezadokowanego wpisu (wtedy od razu); migawka o tej samej treści idzie do okien, gdy odczyt jest ≥ 2 min nowszy.
- **T933** (ICT-2) „To nie folder ICTTJ” tylko przy braku `journal.json` albo dzienniku innej aplikacji; chwilowy błąd stat
  to nieudany odczyt (zostaje ostatnia dobra migawka); „nie ICTTJ” po dobrym odczycie – nieudany odczyt przez `POLL_MS`.
- **T934** (STO-1) `useEngineParts` przelicza się po zmianie `settings.ictj.skipped`.
- **T935** (granica ICTTJ) Sam folder, w którym nie da się sprawdzić `journal.json` (błąd inny niż ENOENT), jest
  traktowany jak ICTTJ – nic się w nim nie zapisuje (`ictjJournalAt`, `ictjRefusalText`, `inspect` → 'unavailable' z
  samoczynnym ponowieniem); B120 tylko dla rodziców.
- **T936** (AKT-1) Odłożenie instalacji trwa tylko tyle, co zamykanie Windows – cofa je brak `session-end` po 30 s albo
  „Uruchom ponownie teraz” (`resumeInstall`).
- **T937** (AKT-2 = M-2) `psLiteral` podwaja każdy znak, który PowerShell czyta jak apostrof (U+0027, U+2018–U+201B).
- **T939** (POW-2) „Raz dziennie” dla ostrzeżenia o kopiach – dzień warszawski (`staleNoticeDay`).
- **T940** (KOP-1) Nazwy i granice kopii dziennych, tygodniowych, ręcznych i sprzed importu w strefie Europe/Warsaw.
- **T941** (EKR-1) Dzień importu w tytule rekordu – dzień lokalny, jak ekran Importu (AP-23).
- **T942** (EKR-2) „Cofnij” archiwizacji i przeniesienia środków celu przez `undoable`: cel zmieniony po działaniu zostaje,
  z komunikatem (T418).
- **T943** (EKS-1) Remis kolejności wierszy eksportu rozstrzyga `id`.
- **T944** (EKS-2) Właściciel linii reszty w „Częściach” eksportu z `incomeShares` / `partsOf` silnika.
- **T948** (ZWR-3) Pierwsza pisownia tagu (T291, T420) – najwcześniejsza operacja w kolejności silnika (`ledgerOrder`);
  ostatni tag szybkiego wpisu przy remisie – wyższe id.
- **T949** (ZWR-1 = E2-6) Zwrot w drodze (T289, T892): otwarte zakupy parują się tak, jakby zamkniętych nie było (remis
  T892 tylko wśród otwartych); zamknięte tym samym sposobem z pozostałych wpływów.
- **T950** (E1-2) Odliczenie pierwszej pensji (T45, N9) po częściach operacji: poza nim tylko część podpięta do opłaty
  okresowej żyjącej w miesiącu startu (`activeIn`) – na operacji albo na linii (N-PC-13); silnik i kreator jedną funkcją.
- **T951** (E1-5) Ruchy zbiorników w logu silnika sumowane w obrębie operacji.
- Wolne: T926, T927, T938, T945–T947.

### Paczka 1.28.0 „Odpowiedzi 22.12” (D138–D149)
- **T952** (DOM-1, D138) Jawna część wpłaty (przychód albo zaliczka, plan AP-4 `named`) spłaca tylko własne wskazanie
  (`explicitNamesOf`): nic, gdy osoba ma w operacji część „spłata”; saldo na start z listy, bez listy tylko gdy nikt
  w operacji nie spłaca; zakup, który finansuje, a którego nie finansuje osoba spłacająca w tej operacji (`financersOf`).
- **T953** (DOM-1) Saldo na start wskazane w operacji z pieniędzmi kilku osób (także jawnej części) zapisuje się
  z `coversOpeningMembers` (`moneyMembersOf` w `withNamed` i `linkRepayments`).
- **T954** (DOM-2) `householdBefore` liczy `settleHousehold(…, { before: t })`: późniejsze operacje są znane (rezerwacje
  D94), ale nieliczone; wynik nie trafia do pamięci podręcznej.
- **T955** (DOM-3, D139) `rebaseOpenings` trzyma dług i zaliczkę osobno (późniejsza data – oba pola z dnia przed nią;
  wcześniejsza – każde pole plus część wpisana ręcznie, ujemna reszta z drugiego pola); Ustawienia → Domownicy mają dwa
  pola salda na start, każde zmienia tylko swoją część (`withOpeningPart`).
- **T956** (DOM-4, DOM-5) Import i szybki wpis dopasowują zakupy po osobie (`repaymentSharesByMember`); `repaymentShares`
  i `repayersOf` widzą zwrot towaru domownika w paragonie z ujemną sumą; edytor pokazuje wybór zakupu także dla operacji
  wychodzącej; ani wybór zakupu, ani „Przypisz zwrot…” nie podsuwają tej samej operacji.
- **T957** (P1, D144) Spłata albo zwrot towaru przy „przypisuj od”, które wskazują zakup do trzymania pieniędzy (`canHold`)
  po otwartym kupionym zakupie albo saldzie na start (`waitingFirstFor`): czekające pieniądze osoby (najstarsze) płacą
  wskazane zakupy najpierw i księgują się na swoją operację (`p.by`, `paidFor`, `unassigned`); w każdym innym przypadku
  operacja płaci swoimi pieniędzmi do wysokości długu, ponad dług – czekające.
- **T958** (P2, D145) Plan spłaty: miesiąc zaczynający się z sumą do spłaty ponad 10^13 gr nie jest liczony – plan kończy
  się na „nigdy” (`PAYOFF_MAX_BALANCE`); odsetki i kapitał przez `mulDivRound`; testy własności bez filtra T896.
- **T959** (P3, D146) „To nie ta para”: id wpisu ICTTJ w `Transaction.notPairOf` (≤ 50, addytywnie) operacji banku;
  `deliveries` wyklucza je tylko z pary „prawie tej kwoty”; zapis i „Cofnij” przez `notThePair`; usuwana kopia
  (`takeUserData`) oddaje `notPairOf` zostającej; folder ICTTJ bez zmian.
- **T960** (P4, D147) `FleetEvent.short` na pensji miesiąca – warstwy poniżej celu przed pensją (kwota, cel albo null),
  tylko gdy cel miesiąca chciał raty; komunikat Planu miesiąca tylko wtedy (`ratesShortOf`, `ratesShortText`).
- **T961** (D143) `cashStartGaps`: konta gotówki (także zarchiwizowane) bez salda otwarcia w mocy, z niezerową sumą
  operacji sprzed `budget.start`; propozycja (`cashStartOfferOf`) tylko przy pustym `settings.budget.cashStart`, starcie
  sprzed dziś i sprzed dnia wydania 1.27.1 (kreator 1.27.1+ zawsze zapisuje saldo Gotówki – T928), nie przy `startLeft`,
  tylko z `writesInBackground`, na telefonie z aktualną kopią (`copyIsNow` / `phoneCopyNow`).
- **T962** (D143) `settings.budget.cashStart` (`openEnum`, addytywnie): 'set' / 'kept' – odpowiedź na propozycję, 'wizard'
  – zapisuje kreator od 1.28.0 razem z `budget.start`; każda wartość = brak propozycji na każdym urządzeniu; „Cofnij”
  zdejmuje tylko 'set' i 'kept'.
- **T963** (D143) Podgląd `cashStartEffect` (pieniądze startu, salda kont, warstwy; linie z `key`); „Ustaw 0 zł” zapisuje
  saldo 0 zł na dzień startu z `derivedId(konto, 'cash-start:<konto>:<start>')` – jeden rekord na dwóch urządzeniach;
  „Cofnij” usuwa je, jeśli jest takie jak zapisane.
- **T964** (IMR-1, D140) Operacja bez decyzji bierze z kopii całą decyzję, także `gift`, `inflowKind` i `share`
  (`takeUserData`).
- **T965** (IMR-2, D141) `decision()` uwzględnia prezent (operacji i linii) i sposób pieniędzy domownika w postaci
  znormalizowanej (`inflowText`, jak `inflowPlanOf`) – ta sama decyzja zapisana inaczej to nie konflikt.
- **T966** (IMR-3) Usuwana kopia oddaje tagi (suma, każdy raz – `withTags`) i `awaitReturn` (tylko na wydatek, zwrot
  zostającej ma pierwszeństwo).
- **T967** (IMP-1) `readScreen`: linia bez odczytanej kwoty z nazwą i znakiem wiersza to wiersz `amount: null`,
  `doubt: 'amount'`; zepsuta kwota nie trafia do nazwy; dzień takiego wiersza nie liczy się jako pokazany w całości.
- **T968** (IMP-2) `startAudit` / `auditRules` dostają `categories`: reguła z kategorią zarchiwizowaną albo nieistniejącą
  nie trafia do `differ` (jak `classifyRow`, N86).
- **T969** (TEL-1) Lustro telefonu pobiera z `.history/` pliki usunięć rekordów (`deletionKept`: `*_delete_*`,
  `*_undo_*`); przycinanie historii na telefonie tylko jak na pełnym zbiorze; znacznik reguł lustra (`MIRROR_RULES`)
  wymusza raz pełną listę po poszerzeniu (`widenMirror`).
- **T970** (POW-1, D142) `notify.ts`: `LATE_EVENING_UNTIL` 05:00, `lateEvening`, `eveningDay`, `eveningDue` – godzina
  00:00–04:59 to wieczór dnia poprzedniego (klucz `evening:<dzień>`); plan telefonu ustawia go następnego dnia.
- **T971** (POW-1) Raport wieczoru, odłożenie, „Wznów”, „Dziś bez wydatków” i kliknięcie powiadomienia dotyczą dnia
  wieczoru (`eveningDayNow`); wydatek tego dnia wpisany do 05:00 zamyka jego wieczór; „Dopisz” po północy otwiera
  szybki wpis na dzień wieczoru bez godziny (`quickOpenOn`, `draftDay`, `keptDay`); drzemka późnego wieczoru nigdy nie
  zapisuje godziny sprzed północy.
- **T972** (D148) Zmiana folderu przy folderze niedostępnym pyta o utratę N zmian, wstrzymuje zapisy do nowej migawki
  i wznawia je po nieudanym otwarciu; `rescan` zwraca stan folderu (wzór ICTTJ 1.38.0 @ 29f53ae); odpowiedź zapisu
  wysłanego pod wcześniejszą migawką (`snapshotGen`) jest porzucana.
- **T973** (D148) Wiersz pliku nieczytelnego w Synchronizacji wyciszony tymi samymi tokenami co baner D125 (`ProblemRow`).
- **T974** (D148) „Scal…” mówi, że scalona wersja bierze kolejność listy z kopii (`mergeOrderNote`, `isOrderChange`).
- **T975** (D148) Listy zmian przy samej zmianie kolejności mówią „kolejność zmieniona” (`isOrderOnly`,
  `ORDER_CHANGED_TEXT`).
- **T976** (D149) Panel edytora Operacji poniżej 1200 px (`width < 1200px`) leży nad obszarem listy (`operations-area`,
  z otwartym edytorem ≥ 440 px), od 1200 px przy prawej krawędzi; zamknięcie = odznaczenie wiersza.
- **T977** (D149) Środkowy węzeł Sankeya bez miejsca na „nazwa · kwota” dostaje krótką stałą nazwę i kwotę pod nią
  (`screenLabel`); PDF bez zmian.
- **T978** (D149) Udziały kolumn Notatka / Tagi / Oznaczenia: 0,7 / 0,4 / 1,4.
- **T979** (D149) Wiek kopii i próg 3 dni kalendarzowych (Warszawa) – jedna reguła `shared/backupAge.ts` dla powiadomienia
  i Ustawień.
- **T980** (D149) `config.json` `lastBackups` – ostatnia znana kopia każdego folderu kopii (tylko nowsza, tylko z otwartego
  folderu danych, w `HELD_LISTS` – scalana po folderze, `sameBackupDir`); czytana, gdy folder kopii jest niedostępny.
- **T981** (D149) „Od jutra dziennie” ostatniego dnia miesiąca – `dailyBase` z `planFor` + `salarySplit` następnego
  miesiąca, z dopiskiem „nowy miesiąc”.
- **T982** (D149) Wykrywanie polskiego głosu w `renderer/lib/voice.ts`, wspólne dla Pulpitu i Ustawień.
- **T983** (D149) Jedna reguła `accent-color: var(--color-accent)` na `:root` (komputer i telefon).
- **T984** (D149) E2E w Operacjach klikają wiersz w dacie (`ROW_DATE`) i zamykają panel (`closeDetails`) przed tym, co
  leży pod nim.
- **T985** (D161) `cashStartGaps` – każde konto (każdy rodzaj, także zarchiwizowane) bez salda otwarcia w mocy, z niezerową
  sumą operacji sprzed startu (`movedBeforeStart`); luka niesie `kind` i `label` („(zarchiwizowane)” przy nazwie innego
  konta); teksty po nazwach kont; granica `CASH_WIZARD_SINCE` (22.12.2026) – budżety od 1.27.1 mają salda wszystkich kont.
- **T986** (D161) Jedna propozycja i jedna odpowiedź `settings.budget.cashStart` dla wszystkich kont (zbiorcza zmiana
  z podglądem każdego konta – R2 / FI-5); konto spoza podglądu – „Ustaw 0 zł” i „Zostaw bez zmian” odmawiają
  (`refusedUnseen`), nic nie zapisują.
- **T987** (D161) Propozycja wstrzymana, gdy plik w `balances/` ma problem (poza `unknown-file`); „Ustaw 0 zł” zapisuje
  tylko konta z podglądu.
- **T988** (D162) `deliveries`: pominięty wpis (N45) – najpierw pary dokładne wszystkich pominiętych, potem „prawie tej
  kwoty” (`nearOf`, bez `notPairOf`); operacji z dokowaniem nie bierze, tylko rozpoznaje (wiersz `tx:` z `missingEntry:
  false`; wiersz pominiętego ma `pairDocked` – `splitRefusal` odmawia podziału na Portfelu XTB); `pairInOpenings` ('start' / 'opening'); `undockedFits` bez pominiętych (łaska
  ICT-1); silnik bez zmian.
- **T989** (D161) Nietknięte saldo z propozycji (id `cashStartOpeningId(konto, dzień)`, kwota 0 zł) przegrywa w
  `laterOpening` z każdym innym saldem otwarcia konta niezależnie od dnia – saldo startu albo B8, które przyszło później
  z OneDrive, zawsze wygrywa; saldo z propozycji poprawione w Ustawieniach liczy się jak każde inne.
- **T990** (D149) Kolumna „Oznaczenia” 1,6 fr kosztem Notatki (0,6) i Tagów (0,3): na Windows (Segoe UI) przy 1,4 fr znacznik „domownik · do oddania” w oknie 1280 px był ucięty o 3 px – E2E `operations-marks` padł tylko w CI na Windows (PR #102).
