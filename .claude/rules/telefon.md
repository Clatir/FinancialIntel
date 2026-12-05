---
paths:
  - "src/mobile/**"
  - "ios/**"
  - "tests/mobile/**"
  - "tests/e2e-mobile/**"
  - "vite.mobile.config.mts"
  - "playwright.mobile.config.ts"
  - "tsconfig.mobile.json"
  - "capacitor.config.json"
  - "scripts/mobile-aliases.mjs"
  - "scripts/altstore-source.mjs"
  - "scripts/make-ios-assets.py"
  - "src/shared/notifyPlan.ts"
  - "tests/unit/notify-plan.test.ts"
---

# iPhone (D92, od 1.13.0)

- Zasada: renderer komputera bez zmian – telefon dostarcza `window.fi` (`host/host.ts` `PhoneHost` implementuje `FiApi`)
  i ekrany telefonu (`app/`); ekrany komputera dostosowują się przez `CompactContext` (`components/compact.ts`).
- Lustro folderu (`vfs/vfs.ts` – pliki w pamięci z numerem zmiany do wysłania i metadanymi OneDrive, nagrobki usunięć;
  `vfs/idb.ts` – IndexedDB `fi-phone`). Moduły Node telefonu (`node/` – `fs`, `path`, `crypto`) przez aliasy
  `scripts/mobile-aliases.mjs` (build i projekt Vitest `mobile`); magazyn komputera bez zmian nad `MIRROR` (`/fi`).
- Synchronizacja (`sync/`): Microsoft Graph (`graph.ts` – delta, upload z `ifMatch`), `engine.ts` (pull po id folderów,
  pełna lista po 410, push z kopią konfliktu `-telefon-<czas>`), `scheduler.ts` (30 s, 1,5 s po zmianie), `auth.ts`
  (PKCE; 429 / 5xx nie wylogowuje). Lustro obejmuje tylko `.json`, bez `backups/`, `.history/` i ukrytych folderów
  poza `.presence/` (`mirrored` w `sync/engine.ts`).
- Odporność (1.22.0, z RegulatedDay @ eb54cd3): `PhoneDb` (`vfs/idb.ts`) – połączenie zabite przez iOS otwierane raz
  na nowo; trwała utrata – `StorageError` z polskim tekstem w stanie synchronizacji, zmiany i tak idą na OneDrive. `Vfs`:
  zapis odrzucony przez IndexedDB wraca do kolejki (3 próby), `flushed()` odrzuca, gdy coś nie zapisane; silnik zapisuje
  link delty i foldery dopiero po udanym zapisie plików (nieudany pull zapomina w pamięci foldery, których nie zapisał).
  Pliki danych mają `base` (SHA-1 wersji z OneDrive) i `sent` (lista SHA-1 niepotwierdzonych wysłań, najwyżej `MAX_SENT`;
  odmowa 412/409/404/4xx usuwa skrót tego wysłania) – utracone odpowiedzi na PUT nie robią fałszywej kopii `-telefon-`. Identyfikatory OneDrive zawsze przez
  `idOf` (małe litery – Personal podaje je w dwóch wielkościach; stary stan normalizowany w `init()`, link delty kasowany).
  Plik bez treści (`/content` też odmówił) to błąd pliku (`failed`, `retryDownloads`), nigdy „usunięty”; pełna lista co
  dobę (`lastFull`, trzymany też w pamięci silnika). `fetchHttp` ma limit czasu (`REPLY_MS` + 1 s na 4 KiB,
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
  synchronizacji → logowanie (odmowa = nic nie wylogowane, chyba że `signedIn()` mówi, że go nie ma – nieczytelny pęk
  kluczy = wciąż zalogowany) → znacznik porzucenia (nie przy lustrze w pamięci) → folder i kopia (porażka = i tak
  restart; bez znacznika folder zostaje, dopóki kopia nie zniknie). Ekran folderu zawsze ma „Wyloguj” (także bez nazwy
  konta). Wygasłe logowanie – pasek `ReloginBanner` nad ekranem (`app/Shell.tsx`).
- Folder ICTTJ na telefonie (IP15, jeśli będzie): tylko pobieranie `payouts/` i `forecasts/`, nigdy zapis – granica
  z CLAUDE.md obowiązuje także tu.
- Powiadomienia planowane na 7 dni (`shared/notifyPlan.ts`, `PLANNED_MAX` 60).
- Testy: `tests/mobile/*` (udawany OneDrive `fakeGraph.ts` – `FakeDrive`), E2E `tests/e2e-mobile/*` (serwer `server.ts`
  z aplikacją i `FakeDrive`, `seedDrive`); `FI_PHONE_BROWSER` (webkit), w przeglądarce testów `window.__FI_PHONE_TEST__`.
- Instalacja i wydanie: `docs/iphone.md`, CI `ios` / `ios-release` (`.ipa`, `altstore.json`); plan grup iA–iE i
  pozycje IP… w `docs/plan.md`.

Szczegóły i powody zmian: `docs/archiwum/claude-md-do-1.15.4.md` (sekcje „iA”–„iC”) i rejestry decyzji (D92, D93 w `docs/decyzje.md`, T305–T311 w `docs/decyzje-techniczne*.md`).
