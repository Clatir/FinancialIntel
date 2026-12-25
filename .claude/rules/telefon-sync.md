---
paths:
  - "src/mobile/sync/**"
  - "src/mobile/vfs/**"
  - "src/mobile/host/**"
  - "src/mobile/phone.ts"
  - "src/mobile/hostRef.ts"
  - "src/mobile/platform.ts"
  - "src/mobile/ictj/**"
  - "src/mobile/background.ts"
  - "tests/mobile/**"
---

# iPhone – lustro folderu, synchronizacja, logowanie

- Lustro folderu (`vfs/vfs.ts` – pliki w pamięci z numerem zmiany do wysłania i metadanymi OneDrive, nagrobki usunięć;
  `vfs/idb.ts` – IndexedDB `fi-phone`).
- Synchronizacja (`sync/`): Microsoft Graph (`graph.ts` – delta, upload z `ifMatch`), `engine.ts` (pull po id folderów,
  pełna lista po 410, push z kopią konfliktu `-telefon-<czas>`), `scheduler.ts` (30 s, 1,5 s po zmianie), `auth.ts`
  (PKCE; 429 / 5xx nie wylogowuje). Lustro (`mirrored`): `.json` bez `backups/` i ukrytych folderów poza `.presence/`,
  z `.history/` usunięcia rekordów (`deletionKept`, TEL-1); szersze reguły – raz pełna lista (`MIRROR_RULES`, `init`).
- Testy harmonogramu i pierwszej kopii: bramka na delcie, nie czekanie na czas (`testy.md`).

## Pułapki z RegulatedDay – lista kontrolna (1–5, 7–9 wdrożone 1.22.0–1.24.5; 6 sprawdź w kodzie)
1. **Martwe połączenie IndexedDB (RD P-1 critical, T4403, T4421):** iOS zabija w tle proces sieciowy WebKit, uchwyt
   `IDBDatabase` umiera, zapisy znikają, a szybki wpis mówi „zapisano”. FI (`vfs/idb.ts`, 1.22.0): wymienialny uchwyt,
   `onclose` / `UnknownError` → jedno ponowne otwarcie, `onPersistError`,
   polski `StorageError`, `retry()` po powrocie. Test: atrapa z `dead = true` (RD `tests/mobile/fakeIdb.ts`,
   `idb-reopen.test.ts`).
2. **Nieudana paczka zapisu IDB (RD P-3, T4400, T4401, T4419):** odrzucone ścieżki wracają do `pending`; `deltaLink`
   i foldery zapisywane dopiero po `flushed()`; `navigator.storage.persist()` i komunikat „kopia zniknęła” (RD D851;
   FI od 1.24.5 – T682, niżej).
3. **Fałszywe kopie `-telefon-…` (RD P-2, T4406, T4407, T4422):** po zgubionej odpowiedzi PUT następny przebieg widzi
   „cudzą” wersję własnego pliku. Wzorzec: skróty `base` / `sent` (SHA-1, `sent` utrwalony przed PUT) – wersja równa
   jednemu z nich to nie konflikt. Test: PUT z utraconą odpowiedzią – i PUT zapisany z odpowiedzią 5xx (`failAfter`, T637).
4. **Prawdziwy OneDrive ≠ atrapa (RD T4373–T4375, P-45, P-46):** id raz wielkimi, raz małymi literami – normalizuj id
   i `parentReference` w `graph.ts`; w delcie bywa brak `downloadUrl` → `GET /items/{id}/content` (przekierowanie);
   błąd pobrania to błąd pliku, nigdy „usunięty”; foldery powtórzone w deltach; przeniesienie poza folder bez wpisu;
   500 w `search`. `FakeDrive` w trybie Personal (wzór RD `tests/mobile/fakeGraph.ts`) to odtwarza.
5. **`fetch` bez limitu czasu (RD P-14, T4433)** wiesza przebieg i `stop()`: `sync/http.ts` – `AbortController`,
   `TimeoutError`; test w stylu RD `http-timeout`.
6. **Zejście w tło (RD P-13, P-4, T4416):** push przed pull, `log.flush()` przed obecnością; `noteIdle` przed planem
   powiadomień czyni je cichymi – sprawdź `notifyPlan` (odprawa, raport wachty).
7. **Wylogowanie kasuje niewysłane zmiany bez pytania (RD P-5, D850, D867, T4824):** jeden przycisk wylogowania
   z „N zmian przepadnie” i „Anuluj” (`pendingChanges = engine.pending() + host.unsentHere()`); przy wygasłym logowaniu
   baner „Zaloguj ponownie” na każdym ekranie, nigdy „Połącz – N zmian przepadnie”.
8. **Przerwana pierwsza kopia (RD P-11, P-21, D855)** otwierana jak gotowa: znacznik `copied`, wznowienie po powrocie
   i po powrocie sieci, ponowienie 5xx w `search`, „Szukaj ponownie” zamiast ślepej uliczki.
9. **Token na 90 dni jawnym tekstem w `Preferences` (RD P-37, T4660–T4742):** do pęku kluczy
   (`AfterFirstUnlockThisDeviceOnly`, wzór RD `RdNative.swift`) – przed nowymi ekranami, bo zmienia część natywną
   (Swift kompiluje tylko CI `ios`).

## Odporność (1.22.0, T570–T589, T596–T597)

- Odporność (1.22.0, z RegulatedDay @ eb54cd3): `PhoneDb` (`vfs/idb.ts`) – połączenie zabite przez iOS otwierane raz
  na nowo; trwała utrata – `StorageError` z polskim tekstem w stanie synchronizacji, zmiany i tak idą na OneDrive. `Vfs`:
  zapis odrzucony przez IndexedDB wraca do kolejki (3 próby), `flushed()` odrzuca, gdy coś nie zapisane; silnik zapisuje
  link delty i foldery dopiero po udanym zapisie plików (nieudany pull zapomina w pamięci foldery, których nie zapisał).
  Pliki danych mają `base` (SHA-1 wersji z OneDrive) i `sent` (lista SHA-1 niepotwierdzonych wysłań, najwyżej `MAX_SENT`;
  odmowa 412/409/404/4xx usuwa skrót tego wysłania – poza 412/409 ponowionego po 5xx, T637) – utracone odpowiedzi na PUT nie robią fałszywej kopii `-telefon-`. Identyfikatory OneDrive zawsze przez
  `idOf` (małe litery – Personal podaje je w dwóch wielkościach; stary stan normalizowany w `init()`, link delty kasowany).
  Plik bez treści (`/content` też odmówił) to błąd pliku (`failed`, `retryDownloads`), nigdy „usunięty”; pełna lista co
  dobę (`lastFull`, trzymany też w pamięci silnika). `fetchHttp` i `capacitorHttp` (token – T685: `connectTimeout`,
  `readTimeout` i własny zegar) mają limit czasu (`REPLY_MS` + 1 s na 4 KiB,
  `TimeoutError`), `scheduler.stop()` czeka na przebieg, a czekanie na `Retry-After` przerywa (`Sleeper` w `graph.ts`,
  `GraphClient.withSleep`). Tło: najpierw wysyłanie, potem pobieranie, potem `stop()`; nieudane pobieranie i tak wysyła
  (poza brakiem sieci, logowania, folderu i 429/503). Push: najpierw zmiany plików, potem usunięcia (nagrobek starej
  ścieżki przeniesionego i ponownie zmienionego rekordu bywa starszy); błąd jednego pliku (4xx – `isItemError`) to
  `failed` w wyniku i linia „Nie udało się wysłać…”, reszta idzie – ale po odrzuconym wysłaniu pliku danych
  (`isDataFile`; obecność się nie liczy) żadne usunięcie pliku danych w tym pushu: `held` w wyniku i „N usunięć czeka”
  w linii (`heldText`). 404 wysłania od razu usuwa jego skrót z `sent` (drugie wysłanie po `ensureFolders` dopisuje
  go na nowo); przy zniknięciu samego folderu danych (`graph.item` korzenia) przerywa push `RootGoneError`.
  `syncWithin(ms)` wraca najpóźniej po `ms` (bez `sleeper` harmonogram ma własny). Każdy przebieg czeka na `engine.init()` (`beforeRun` w
  `startSync`; nieudany – stan „error” z powodem, ponowienie; `StorageError` i tak wysyła – `sendsUnready`); harmonogram
  zatrzymany przed końcem `init()` nie startuje. Zmiany czekające (`pendingIn`) to tylko pliki danych – bez
  `.presence/`, także bez działającej synchronizacji. IndexedDB bez odpowiedzi przy starcie (`REOPEN_MS`) – lustro
  w pamięci i pasek `MemoryOnlyBanner`. Pierwsza kopia gotowa dopiero z `lastPull`; przerwana wznawia się sama.
  Porzucona kopia – znacznik `fi.phone.dropCopy` (wylogowanie przy działającej bazie): baza czyszczona przy następnym
  starcie przed odczytem (porażka albo nieczytelny znacznik – lustro w pamięci, znacznik zostaje). Przy lustrze tylko
  w pamięci nic z bazy nie jest porzucane (jej zmian nikt nie policzył): czyja jest kopia w bazie – `fi.phone.copyOf`
  (id folderu, zapisywane przy wyborze folderu nad bazą po usunięciu starej kopii; brak = wybrany folder); inny niż
  zapisany folder przy starcie z bazą – żaden folder nie jest wybrany. Kopia bez folderu z niewysłanymi zmianami bez
  znacznika nigdy nie znika po cichu (wybór folderu odmówiony z liczbą – `leftOverText`).
  „Wyloguj” – `SignOutButton` (`app/SignOut.tsx`, potwierdzenie z liczbą zmian, „Anuluj”; bez synchronizacji – jeden
  push tymczasowym silnikiem; czekanie na OneDrive najwyżej `SIGN_OUT_WAIT_MS` – `syncWithin`); kolejność: stop
  synchronizacji → stop czytnika ICTTJ (`PhoneIctj.stop` – odczyt w toku skończony) → `TokenSource.forget` (licznik
  generacji: odnowienie tokenu rozpoczęte wcześniej nic nie zapisuje; zapis już w toku – czeka na niego) → logowanie
  (odmowa = nic nie wylogowane, czytnik ICTTJ wznowiony – `resume`, chyba że `signedIn()` mówi, że go nie ma – nieczytelny pęk
  kluczy = wciąż zalogowany) → znacznik porzucenia (nie przy lustrze w pamięci) → folder i kopia (porażka = i tak
  restart; bez znacznika folder zostaje, dopóki kopia nie zniknie). Ekran folderu zawsze ma „Wyloguj” (także bez nazwy
  konta). Wygasłe logowanie – pasek `ReloginBanner` nad ekranem (`app/Shell.tsx`).

## Folder ICTTJ i zapisy w tle (1.24.0, IP15, IP24 – T600–T608)

- Kopia folderu ICTTJ (`ictj/`, reguły granicy – `ictj.md`): `PhoneIctj` (`ictj/phoneIctj.ts`) – wybór w wartościach
  telefonu (`fi.phone.ictj`, kasowany przy wylogowaniu – `forget()` czeka na odczyt i wyszukiwanie w toku), kopia w stanie
  synchronizacji (`ictjCopy` – znika z nim; po wyczyszczeniu stanu `stateCleared`, zapis tylko, gdy kopia się zmieniła);
  odczyt tylko po udanym przebiegu synchronizacji aplikacji z przodu (`afterSync`; nie w przebiegu przed zejściem w tło),
  jeden naraz; odczyt i szukanie wyboru już zmienionego albo po `stop()` nie pytają dalej (`live` → `IctjStopped`) i nic
  nie zapisują ani nie publikują (`generation`); własny `Sleeper` klienta ICTTJ – `stop()` przerywa `Retry-After`.
  Migawka do okna: `PhoneHost.setIctj` → `ictjState` / `onIctj` (sygnatura bez `readAt`; nowszy o 2 min – tak, ICT-1).
- Zapisy w tle (IP24 – `PhoneBackground`): cele scenariusza (`useIctjGoalSync`; gra nic nie zamraża od 1.25.0 – T729)
  tym samym kodem co komputer w użyciu (D86, T199), tylko gdy `phoneWritesReady` (`background.ts`): przebieg synchronizacji rozpoczęty po powrocie do przodu skończony
  bez nieudanych pobrań (`SyncStatus.pullFailed` = 0 – inaczej `pulledAt` bez zmian), synchronizacja działa, a budżet
  z ICTTJ (`ictjUsed` – także wpływ wpisany ręcznie na Portfel XTB, `isWalletTyped`) – folder ICTTJ przeczytany po
  powrocie w całości (`okAt` tylko przy `IctjRead.fresh`: każdy plik pobrany, każdy folder wylistowany). Telefon nie wybiera
  scenariusza (`choose: false`). Te same id (cele z id ICTTJ) i sprawdzenie wersji w `syncIctjGoals` – telefon i komputer
  na jednym folderze nie piszą sprzecznie (`tests/unit/phone-ictj-goals-store.test.ts`).
- `FakeDrive` (T608): `search` (z `searchLag`), `$select` w `children`, `guard(ścieżka)` + `writesInto` – każde zapytanie
  inne niż GET w strzeżonym folderze (nieznana postać zapisu też) – test granicy czyta `writesInto`.
- Folder danych nigdy w folderze ICTTJ (T626, `ictj.md` – „Granica”): `checkOutside` w `chooseFolder` (po `fi.json`),
  w `beforeRun` przed `init()` (błąd to nie `StorageError` – `sendsUnready` nic nie wysyła), w `beforePush` harmonogramu
  (tuż przed każdym wysłaniem przebiegu – także tym przed pobraniem przy zejściu w tło i tym po nieudanym pobraniu –
  R2 G1-5) i w `sendOnce`. Pułapka: nowa droga wysyłania poza harmonogramem musi wołać `checkOutside(…, { again: true })`
  przed `push()`. Pamięć `Ctx.outside` trzyma tylko odpowiedź „poza” (na pobyt z przodu i tło po nim): każdy znaleziony
  folder ICTTJ ją kasuje, a odpowiedź sprawdzenia zaczętego przed nim nie zostaje (licznik `Ctx.inside`, R1 G1-5).
  `beforePush` pyta od nowa, gdy od sprawdzenia przebiegu odpowiedź zniknęła albo zmieniły się `turn` / `inside` –
  przebieg wstrzymany przez OneDrive (`Retry-After`) nie wysyła na własnym sprawdzeniu, gdy po nim znaleziono folder ICTTJ
  albo aplikacja zeszła w tło / wróciła; bez tych zmian – bez zapytań. Odmowa haka kończy przebieg jej powodem, także po
  nieudanym pobraniu (`refused` w `scheduler.ts`). Ostatnie znalezisko – `Ctx.found` (`unsentText`).

## Przegląd całości telefonu (1.24.0, T615–T619)

- `pulledAt` znaczy „kopia z teraz” tylko do pierwszej porażki: przebieg `offline` / `error` / `auth` (i nieudany odczyt stanu
  w `startSync`) oraz `stopSync` go czyszczą – zapisy w tle czekają na następny udany przebieg, nie na sam „syncing” ani
  `resume()` po zalogowaniu. Zastąpiony harmonogram nie pisze stanu (`onStatus`: `c.scheduler === scheduler`).
- Pierwsza kopia zawsze przez `runFirstSync` (także z `chooseFolder`) – jedna naraz; ma własny `Sleeper`, a porzucenie
  (`endFirstRun`: wylogowanie, inny folder) przerywa `Retry-After`. Silnik pierwszej kopii z `apply: host.applyExternal` –
  ten sam folder wybrany ponownie przy otwartym oknie podaje oknu zmiany z komputera.
- Inny folder: najpierw wysłanie zmian jak przed wylogowaniem (`sendFirst` – `syncWithin` / `sendOnce`, najwyżej
  `SIGN_OUT_WAIT_MS`); co zostało – odmowa z liczbą (`unsentText`), folder i kopia bez zmian; wysyłanie trafiło na folder
  ICTTJ – `unsentText(n, Ctx.found)`: zmiany czekają na przeniesienie folderu poza ICTTJ na komputerze, nie na sieć
  (R1 G1-5); dziennik ICTTJ w samym folderze (`inside: false`, M-3 a) – na przeniesienie danych ICTTJ z folderu budżetu,
  nigdy „usunięcie” (R2 G1-5).
- Start: baza otwarta, ale `Vfs.load` odmówił – lustro w pamięci (`memoryOnly`, pasek), baza nietknięta (nic nie porzucone).
- `TokenSource.adopt` podbija generację jak `forget` – odnowienie sprzed ponownego logowania nie nadpisuje nowego tokenu ani
  magazynu. „Synchronizuj teraz” – `syncNowText`: „Synchronizacja zakończona.” tylko przy `idle`, inaczej powód stanu.
- Zmiany synchronizacji w trakcie `PhoneHost.open()` czekają na otwarcie (`opening`, też kolejne po nieudanym) i idą kolejką
  magazynu; otwarcie czeka na zapisy bez magazynu (`bare`); `close()` czeka na otwarcie, które nic nie zostawia (`closes`; TEL-2).
  Nieudane otwarcie: `loadCurrent` → `{ ok: false }` (`openFailure`); pliki po nim budzą okno dopiero po udanym przebiegu
  harmonogramu (`pulled`, nigdy w pierwszej kopii; `close()` zeruje); „Telefon” otwiera się i wtedy (TEL-3). Pull: przeniesienia
  po źródle (pliku wygrywa; z folderów najgłębszy), usunięcia idą za nimi, chyba że folder wyniósł plik z usuwanego (TSY-1).

## Dane między urządzeniami (1.24.2, T637–T641)

- PUT przyjęty przez OneDrive z odpowiedzią 5xx klient ponawia (`request` – odpowiedź z `resent` po 5xx, nie po 429);
  odmowa 412 / 409 takiego wysłania (`upload` → `resent`) nie zdejmuje skrótu z `sent`, dopóki `resolveConflict` nie
  przeczyta wersji z OneDrive: własna – bez kopii, zmiana z czasu czekania idzie na nią; cudza – kopia; brak pliku –
  skrót zdjęty. Wysłanie wysłane raz – jak dotąd. Atrapa: `FakeDrive.failAfter(wzorzec, status, razy, retryAfter)` –
  zapytanie wykonane, odpowiedź błędem (T637–T638).
- `init()` uzupełnia `base` wpisom sprzed 1.22.0 (`Vfs.setBase`, raz): tylko pliki danych niezmienione tu (`dirty` 0,
  treść, `meta`); zmiana sprzed aktualizacji zostaje bez `base` (T639).
- Usunięty na komputerze, zmieniony na telefonie (D112 Q1, jak RD D885 – T640–T641): `dropRemote` – rekord znika
  z lustra, zmiana telefonu zostaje kopią `<nazwa>-telefon-<czas>.json` (w `copies` wyniku; komputer – Synchronizacja,
  kopia bez oryginału „Brak pliku oryginalnego”). Delta, pełna lista, usunięty folder i wysłanie przed pobraniem
  (`resolveConflict`: brak pliku przy znanym `meta`). Bez kopii: treść równa `base` i pliki telefonu (obecność idzie
  znowu). Komputer zatwierdza usunięcie przyciskiem „Usuń kopię (wpis zostaje usunięty)” (`discardCopy` – `folder-danych.md`).
- `fi.json` zniknął z OneDrive (R1–R2 G2-4, T640; komputer zapisuje go podmianą – telefon bywa, że widzi samo usunięcie):
  nigdy droga rekordu i **nigdy nowy plik z telefonu** (spotkałby nowy `fi.json` komputera – konflikt, ustawienia komputera
  przepadają). Zmieniony czy nie – zostaje w lustrze z `meta` null i swoim `base` (`settingsWaiting`; start bez sieci ma
  ustawienia); `push` go pomija (`pendingIn` liczy zmianę). Nowy `fi.json` komputera (też podmiana w jednej delcie – nowy
  element): `ownVersion` ustawień porównuje `base` i `sent` bez względu na id; treść telefonu = `base` – wersja komputera bez
  kopii; inaczej zwykła kopia `fi-telefon-…`. Brak dłużej niż `SETTINGS_GONE_MS` (10 min od pierwszego pobrania, które go nie
  znalazło – `settingsGone` w stanie synchronizacji, liczone też po restarcie): pobranie kończy się `SettingsGoneError`
  (po zapisaniu całego pobrania), `push` odmawia w całości, harmonogram nie wysyła po takim pobraniu (`sendsAnyway`) – stan
  „błąd” z powodem, ponowienia; pierwsze pobranie z `fi.json` znosi blokadę. 412 na `fi.json` i brak pliku – najpierw
  sprawdzenie folderu danych (`RootGoneError`, nic nie zmienione), potem oczekiwanie jak wyżej. R3 G2-4: blokadę zna też
  `init()` (ta sama reguła – pierwsze wysłanie przy zejściu w tło po restarcie nic nie wysyła); `takeRemote` kładący
  `fi.json` z `meta` od razu kasuje `settingsGone` i blokadę (`settingsFound` – pobranie padające później nie zostawia
  starego czasu); błąd niesie wynik pobrania (`pulled` – harmonogram podaje jego kopie i nieudane pobrania) i odmowę
  pobrania nowego `fi.json` (`refused` – tekst z powodem odmowy zamiast „nie ma pliku”); wybór innego folderu przy
  czekającym `fi.json` (`settingsWaitingIn`) – odmowa mówi, że zmiany czekają na `fi.json` komputera (`unsentText`).
  Pułapka: zniknięcie z OneDrive tylko przez `dropRemote(rel, copies)` i kopie podane magazynowi (`write(copies…)`), nigdy
  `setMeta(null)` zmienionego rekordu (wskrzesza go jako nowy plik) – poza usuniętym przez sam telefon i zapisanym znowu: znacznik
  `REMOVAL` w `sent` stawia i po odmowie zdejmuje `removeThere` – jedyne `graph.remove`; bez odpowiedzi rozstrzyga pobranie (`settleRemovals`, T1088).
  Wysłanie bez wpisu (cofnięty tymczasem) – T1089; `setMeta(null)` usuwa też stare id z `byId` (delta zabrałaby nowy).

## Przerwy po porażkach i `Retry-After` (1.24.5, T686–T687)

- Po porażce przerwa (`backoffMs`: 10 / 30 / 60 / 120 s) wiąże takt 30 s i zmianę: takt nie pyta w przerwie ani w trakcie
  przebiegu, `kick()` planuje przebieg na jej koniec, a przebieg poproszony przez nie w trakcie nieudanego – nie zaraz po nim
  (`againPlanned`). Od razu pytają tylko prośby wprost: powrót do przodu, „Synchronizuj teraz”, tło, wylogowanie, inny folder.
- `Retry-After` 429 / 503 > `RETRY_WAIT_MAX_S` (120 s) kończy zapytanie od razu (inny 5xx czeka 120 s i ponawia; klient bez
  `Sleeper` – `c.graph`, `probe` – łącznie `SCREEN_WAIT_MAX_S`); czas niesie `GraphError.retryAfterMs` – przerwa harmonogramu
  to dłuższa z obu, najwyżej `RETRY_AFTER_MAX_MS` (15 min); wtedy i powrót do przodu czeka (`throttledUntil`; pierwsza kopia
  – `PhoneState.throttledUntil`, „Spróbuj ponownie” nieaktywny z godziną, wznowienie samo na końcu – `planResume`, kasuje
  `endFirstRun`).
  `later` trzyma wcześniejszy termin, porażka zastępuje go przerwą; udany przebieg i `resume()` zerują przerwę – czekająca
  zmiana po `debounceMs`. Pułapka: nowy wyzwalacz przebiegu automatyczny – przez `tick` / `later`, nie gołe `syncNow()`.
## Start, kopia zniknęła, wylogowanie (1.24.5, G5-1 – T680–T684)

- `startPhone` nigdy nie czeka na pierwszą kopię (`void runFirstSync`), ekrany montowane obok startu (`main.tsx`) – testy
  po `launch()` czekają na koniec kopii (`copied()` w `phone.test.ts`), nie na sam start.
- Znak pełnej kopii `fi.phone.copied` (tylko nad bazą): baza bez niczego z kopii przy znaku wybranego folderu – `copyGone`
  (start bez logowania – po zalogowaniu), „Pobierz ponownie”; znak zdejmuje każde celowe porzucenie kopii (`forgetMirror`,
  wylogowanie, `DROP_KEY`) i samo „Pobierz ponownie”. Pułapka: nowa droga czyszczenia kopii musi zdjąć znak – inaczej
  przerwana kopia po niej mówi „zniknęła”.
- Wylogowanie (po usunięciu logowania): `signedOut` i `host.silence()`, `plan([])` po planie w toku (łańcuch `Ctx.planning`
  – każdy plan przez `planNotifications`, po wylogowaniu `false`; czekanie najwyżej `SIGN_OUT_WAIT_MS`), z `localStorage`
  `NOTICE_PLANNED_KEY` / `NOTICE_SENT_KEY`, `clearDelivered()` ostatni przed `reload()` (T681).
