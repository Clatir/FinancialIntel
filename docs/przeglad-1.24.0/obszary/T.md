# Obszar T – jakość testów

Recenzent T, repozytorium `/home/claude/FinancialIntel` (1.24.0, `main` @ 3748d62). Tylko przegląd. Próby leżą w
`docs/przeglad-1.24.0/proby/T/`, z repozytorium zostały usunięte (`git status --short` na końcu jest pusty).

## Pokrycie

**Dostawca pokrycia:** brak. W `node_modules/@vitest/` są tylko `mocker` i `spy`, nie ma `coverage-v8` ani
`coverage-istanbul`, więc `--coverage` nie zostało uruchomione. Zamiast tego zmapowałem eksporty na testy skryptem
`proby/T/exports.mjs`: nazwa eksportu (bez typów) szukana w `tests/{unit,fs,mobile,e2e,e2e-mobile}`.
- `src/shared/calc`: w każdym pliku 1–7 eksportów bez wzmianki w testach. Prawie wyłącznie stałe i etykiety
  (`RETURN_DAYS`, `PIT38_DAY`, `SHARE_MODE_LABEL`…) albo pomocniki pokryte pośrednio, np. `repaymentSharesByMember`
  (grupowanie do widoku, `Repayments.tsx:160`, E2E `repayments.spec.ts`) i `monthSpending` / `tanksShortOf` (przez
  `plan.ts` i `yearPlan.ts`). Silnik pieniędzy jest pokryty gęsto. Przykład ze specyfikacji `specyfikacja.md:116`
  sprawdzają `dock.test.ts:176`, `:321` i `fleet-n2-pending.test.ts:45-96`.
- `src/shared/import`: `reconcile.ts` 20/41 i `brands.ts` 10/16 to wewnętrzne pomocniki, pokryte przez `planFor` /
  `analyzeImport`. Funkcje `startAudit` / `feedAudit` / `finishAudit` testy wołają tylko przez `auditRules`
  (`audit.ts:179-183`), a okno karmi je kawałkami (`RulesAudit.tsx:58-67`). `feedAudit` niczego nie pamięta między
  kawałkami (`audit.ts:119-151`), więc wynik jest ten sam – w porządku.
- `src/main/datastore`: stałe i drobne pomocniki (`withRetry`, `tempPathFor`, `dirSize`…), wołane przez testowane API.
- `src/mobile/sync`: bez wzmianki w testach są `capacitorHttp` (bez drogi pośredniej – T-6), `refreshTokens` (pokryte
  pośrednio, rotację tokenu sprawdza `auth.test.ts:76-86`), `relOf` i klasy błędów. `src/mobile/vfs`: `storageText` (pośrednio
  w `idb-reopen.test.ts:122-133`), `REOPEN_MS`, `LOST_RETRY_MS`.

**Przeczytane w całości:** `tests/mobile/fakeGraph.ts`, `fakeIdb.ts`, `ictjFixture.ts`, `idb-reopen.test.ts`,
`sync-personal.test.ts`; `tests/e2e-mobile/server.ts`, `phone.spec.ts`, `phone-r2.spec.ts`, `dok-fixture.ts`;
`tests/e2e/app.ts`, `files.ts`, `seed.ts`, `forms.ts`; `tests/fs/helpers.ts`, `watch.test.ts`;
`tests/unit/migrations.test.ts`, `merge.test.ts`; `scripts/flaky.mjs`; `vitest.config.mts`, `vitest.wyrocznia.config.mts`
i cztery konfiguracje Playwright. Po stronie kodu, dla porównania: `src/mobile/sync/graph.ts`, `http.ts`,
`src/mobile/vfs/idb.ts`.

**Przeczytane częściowo (fragmenty i tytuły):** `phone.test.ts` (:1-230 i tytuły), `sync-base.test.ts` (:1-134),
`sync.test.ts` (:50-122 i tytuły), `odpornosc-fixes`, `ictj-phone` (:215-274), `ictj-copy` i `ictj-find` (tytuły),
`phone-dok.spec.ts` i `phone-id.spec.ts` (asercje i czekania), `data-store.test.ts` (:1-120), `wyrocznia-ap32.test.ts`
(:1-60, :115-200), `read-guard.test.ts` (:98-118), `tests/update/*` (:1-80), `tests/audyt/wyrocznia/regresja.test.ts`
(:13-60, :328-390), fixtures (początki plików) i fragmenty `src/mobile/sync/engine.ts` (:686-740) oraz `phone.ts`.

**Próbka unit (206 plików):** sprawdziłem ją głównie przeglądem struktury, nie lekturą 40 plików. Co zrobiłem:
- Detektor testów bez `expect` po AST wszystkich `tests/**` (`proby/T/noexpect.cjs`). Znalazł 2 przypadki, oba fałszywe:
  `wyrocznia-ap32.test.ts:120` i `:191` sprawdzają przez pomocnik `expectSame` (:91).
- Grep `skip` / `only` / `todo` / `skipIf` / `runIf` w całym `tests/`.
- Asercje w gałęziach `if`: m.in. `import-worker-ap35.test.ts:98-99`, `import-csv-r1-review.test.ts:191`,
  `import-csv-ap43.test.ts:185` – nieszkodliwe, bo obok stoją asercje bezwarunkowe.
- 31 plików z `new Date()` / `Date.now()` (`proby/T/datefiles.txt`) uruchomionych z przesuniętym zegarem
  (`proby/T/fakedate.mjs`).
- Uruchomienia bez zmian w repozytorium:
  - 12 plików zależnych od dat (briefing, calendar, fleet, forecast, notify ×2, plan, mbank, month-format, radar,
    repayments, dock) w trzech strefach: `Europe/Warsaw`, `America/Los_Angeles`, `Pacific/Kiritimati` – 162/162
    zielone w każdej.
  - 8 plików sklepu z zegarem przesuniętym na 2027-01-01 00:10, 2027-03-28 02:30 (zmiana czasu), 2028-02-29 23:50
    i 2027-01-31 23:55 (`Europe/Warsaw`) – 86/86 zielone.
  - 7 plików `tests/mobile` z `FakeDrive.personal = true` (`proby/T/personal/`) – zielone (170 testów).

**Nie robiłem:** pełnego `npm test`, E2E, buildu ani typecheck. Wyroczni nie uruchamiałem (migawki audytu są tylko
lokalnie, `C:\FI-audyt`).

## Znaleziska

### T-1 · medium · Odpowiedź 5xx na PUT, który doszedł, daje fałszywą kopię `-telefon-` – testy T572 udają tylko zerwaną sieć
- **Gdzie:**
  - `src/mobile/sync/graph.ts:186-196`: `request()` powtarza każde żądanie po 500 / 502 / 503 / 504 tym samym PUT z tym
    samym `If-Match`.
  - `src/mobile/sync/engine.ts:737-738`: odmowa (412) = „ten zapis nigdy nie doszedł” → `refused()` (:694-699) zdejmuje
    skrót z `sent`.
  - Testy zgubionej odpowiedzi rzucają tylko `NetworkError` (`tests/mobile/sync-base.test.ts:34-37`).
  - Atrapa nie umie „zapisz, a odpowiedz błędem”: `failWhen` odpowiada przed zapisem (`tests/mobile/fakeGraph.ts:287-291`).
- **Scenariusz:**
  1. Telefon wysyła zmianę rekordu. OneDrive ją zapisuje, ale bramka odpowiada 504 (albo 500 / 502).
  2. `GraphClient` po sekundzie powtarza PUT ze starym `If-Match` i dostaje 412.
  3. `pushFile` uznaje wysyłkę za odrzuconą i usuwa skrót z `sent`, więc własna wersja na OneDrive wygląda na cudzą.
  4. Jeśli użytkownik w tym czasie (lot i 1–2 s przerwy) znów zmienił ten rekord, rekord wraca do poprzedniej wersji,
     a najnowsza zmiana ląduje w kopii `-telefon-`.

  To dokładnie objaw RD P-2 (a) („sieć, 5xx”, `regulatedday/docs/przeglad-telefonu-wyniki.md:59`), który miała zamknąć
  T572 (`docs/decyzje-techniczne.md:59-60`).
- **Dowód:** próba `docs/przeglad-1.24.0/proby/T/_proba-T-retry5xx.test.ts` (prawdziwy `SyncEngine` i `GraphClient`, nakładka na
  `FakeDrive.http`: PUT wykonany, potem jeden raz 504) pada:
  - kopie `['/fi/goals/g1-telefon-20261021T101500Z.json']` zamiast `[]`;
  - na OneDrive i w lustrze `{"name":"telefon 1"}`, a „telefon 2” jest tylko w kopii.
- **Pewność:** wysoka co do mechanizmu, bo próba działa na prawdziwym kodzie. Częstość niska.
- **Założenia:** OneDrive czasem wykonuje zapis i odpowiada 5xx (przekroczony czas bramki). Tego nie mierzyłem; RD P-2
  zalicza 5xx do zgubionych odpowiedzi.
- **Propozycja poprawki:** dwie możliwości.
  - W `request()` powtarzać 500 / 502 / 504 tylko dla GET. 429 i 503 to według dokumentacji Graph „nie przetworzono”,
    więc te można powtarzać zawsze. 5xx po PUT / DELETE wraca wtedy do silnika jak zgubiona odpowiedź (skrót zostaje
    w `sent`).
  - Albo przy 412 nie zdejmować skrótu, zanim `resolveConflict` porówna treść z OneDrive z `sent`.

  W atrapie dodać `failAfter(match, status)` – zapis wykonany, odpowiedź błędem (jest w RD `tests/mobile/fakeGraph.ts`).
- **Test, który dziś pada:** próba wyżej (do `sync-base.test.ts`).
- **Widoczne dla użytkownika?** Tak: fałszywa kopia konfliktowa i cofnięta zmiana (dane przetrwają w kopii).

### T-2 · medium · Atrapa IndexedDB nie zna błędu żądania; `done()` gubi wtedy nazwę błędu (brak „Brak miejsca”, brak ponownego otwarcia)
- **Gdzie:**
  - `src/mobile/vfs/idb.ts:29-35`: `tx.onerror = () => reject(tx.error ?? new Error('IndexedDB'))`.
  - Rozpoznawanie błędu po nazwie: `:50-53` (`isConnectionLost`) i `:62-68` (`storageText`).
  - Atrapa: `tests/mobile/fakeIdb.ts:73-82` – przerwanie ustawia `tx.error` i woła tylko `onabort`, nigdy `onerror`.
    Żądania (`:38-43`) zawsze kończą się `onsuccess`.
  - Test „Brak miejsca” (`tests/mobile/idb-reopen.test.ts:122-133`) przechodzi tylko drogą `abortNext`.
- **Scenariusz:**
  1. Według specyfikacji IndexedDB nieudane żądanie (`put` → `QuotaExceededError` albo `UnknownError` po śmierci procesu
     IDB) wysyła `error` do żądania, a zdarzenie wędruje do `transaction.onerror`, gdy `transaction.error` jest jeszcze
     `null`. Dopiero potem transakcja przerywa się z tym błędem.
  2. `done()` odrzuca przy pierwszym zdarzeniu z `new Error('IndexedDB')`, bez nazwy.
  3. Skutek: użytkownik widzi ogólny tekst zamiast „Brak miejsca…”, a `UnknownError` z żądania nie uruchamia jednego
     ponownego otwarcia z T570.
- **Dowód:** próba `docs/przeglad-1.24.0/proby/T/_proba-T-idb-onerror.test.ts`: żądanie zgłasza błąd tak jak w specyfikacji.
  Oba testy padają:
  - komunikat „Pamięć telefonu nie zapisała zmian (Error)…” z `cause: Error('IndexedDB')`;
  - `reopened` 0 zamiast 1.
- **Pewność:** średnia. Zachowanie według specyfikacji jest pewne. Niepewne jest, którą drogą WebKit zgłasza
  `QuotaExceededError` (często przy zatwierdzeniu, czyli jako przerwanie, które atrapa odtwarza) i `UnknownError`.
  Ten sam kod jest w RD (`regulatedday/src/mobile/vfs/idb.ts:33`), więc to rzecz odziedziczona.
- **Założenia:** iOS zgłasza część błędów na żądaniu (śmierć połączenia, WebKit 202705), nie tylko przy zatwierdzeniu.
- **Propozycja poprawki:** w `done()` brać błąd z celu zdarzenia (`(ev.target as IDBRequest).error`) albo ignorować
  `onerror` i czekać na `onabort`, który niesie `tx.error`. W atrapie dodać opcję błędu żądania: `request.onerror` →
  `tx.onerror` (przy `tx.error = null`) → `tx.onabort` z błędem.
- **Test, który dziś pada:** próba wyżej (do `idb-reopen.test.ts`).
- **Widoczne dla użytkownika?** Tak: ogólny komunikat zamiast „Brak miejsca”, a po utracie połączenia `StorageError`
  zamiast cichej naprawy. Zmiany i tak idą na OneDrive (T570).

### T-3 · minor · E2E telefonu nie padają na nieobsłużonym błędzie strony
- **Gdzie:** 8 z 11 specyfikacji tylko wypisuje `pageerror`:
  - `tests/e2e-mobile/phone.spec.ts:36`;
  - `phone-r2.spec.ts:29`, `phone-id.spec.ts:21`, `phone-ib.spec.ts:48`, `phone-ic.spec.ts:54`, `phone-ie.spec.ts:48`,
    `phone-klawiatura.spec.ts:47`, `phone-payoff.spec.ts:43`.

  Błędy sprawdza tylko `phone-dok.spec.ts:23`, `:188`, `:238`. Komputer zbiera je w `tests/e2e/app.ts:55-58` i sprawdza
  w 80 z 81 specyfikacji (bez `folder-gone.spec.ts`).
- **Scenariusz:** wyjątek w kodzie, który działa w tle, np. odrzucona obietnica `void runFirstSync(...)` (`phone.ts:451`)
  albo błąd renderu w miejscu, którego asercje nie dotykają. Zielone E2E nic o nim nie mówi.
- **Dowód:** linie wyżej.
- **Pewność:** wysoka (to stan testów, nie błąd aplikacji).
- **Propozycja poprawki:** wspólny `errors: string[]` w `beforeEach` i `expect(errors).toEqual([])` w `afterEach`, jak
  w `app.ts` (koszt S).
- **Test, który dziś pada:** brak – to luka sieci bezpieczeństwa.
- **Widoczne dla użytkownika?** Nie bezpośrednio.

### T-4 · minor · Reguła „komunikat «kopia zniknęła»” bez kodu i bez testu
- **Gdzie:** `.claude/rules/telefon-sync.md:31` wymienia jako wzorzec `navigator.storage.persist()` i komunikat
  „kopia zniknęła” (RD D851). W kodzie jest tylko `persist()` (`src/mobile/phone.ts:186-191`, T570
  `docs/decyzje-techniczne.md:54-56`). Tekst nie występuje nigdzie w `src/mobile` ani `tests/mobile`. RD ma go w
  `regulatedday/src/mobile/phone.ts:102-103` (T4684, T4717).
- **Scenariusz:** iOS czyści IndexedDB, a folder w Preferences zostaje. `copyDone` daje `false` (`phone.ts:199-207`)
  i `startPhone` po cichu robi pierwszą kopię od nowa (`:240-244`). Niewysłane zmiany przepadają bez słowa.
- **Dowód:** grep `zniknęła` w `src/mobile` znajduje tylko `phone.ts:169` (inny przypadek – porzucona kopia).
- **Pewność:** wysoka co do braku; częstość nieznana (trwała pamięć zmniejsza ryzyko).
- **Propozycja poprawki:** wzorzec RD T4684 / T4717 (znacznik „ten folder był skopiowany”, komunikat raz po otwarciu
  folderu) i test w `phone.test.ts` z wyczyszczonym `FakeIdb`. Tekst widzi użytkownik, więc to decyzja D (CLAUDE.md:
  „zachowanie widoczne dla użytkownika – zapytaj”). Inaczej usunąć zapis z reguły.
- **Test, który dziś pada:** test „IDB wyczyszczona, folder zapamiętany → komunikat po pierwszej kopii”.
- **Widoczne dla użytkownika?** Tak (brak wyjaśnienia ponownej kopii i utraty niewysłanych zmian).

### T-5 · minor · Atrapa Graph domyślnie nie jest OneDrive Personal, nie umie „zapisane, ale błąd” i nie stronicuje list
- **Gdzie:**
  - Tryb Personal jest domyślnie wyłączony (`tests/mobile/fakeGraph.ts:69`, `personal = false`). Włączają go tylko
    `sync-personal.test.ts` i `sync-base.test.ts:108`, czyli 2 z 12 plików z `FakeDrive`. Serwer E2E telefonu
    (`tests/e2e-mobile/server.ts`) nigdy go nie włącza, choć T573 mówi o „`FakeDrive.personal` w testach”, a konto
    użytkownika to Personal.
  - `children` i `search` nie stronicują i pomijają `$top` (`fakeGraph.ts:329`, `:354-358`), więc pętle
    `@odata.nextLink` w `graph.ts:242-266` nie mają testu.
  - Ograniczanie nie dotyka linku pobrania (`fakeGraph.ts:292`).
  - `/content` odpowiada od razu 200, bez przekierowania 302 i bez 401 z hosta plików (`fakeGraph.ts:332-336`).
  - Brak `failAfter` (T-1).
- **Scenariusz:** regresja zachowania specyficznego dla Personal (id małymi literami, brak `downloadUrl`, powtórzone
  foldery w delcie – `fakeGraph.ts:412`, `:424-430`) wyjdzie tylko w dwóch plikach. Błąd w pętli stron `children` przy
  ponad 200 plikach w folderze (kopia ICTTJ, T600) nie wyjdzie wcale.
- **Dowód:** linie wyżej. 7 pozostałych plików z `personal = true` przechodzi w całości (`proby/T/personal/`), więc
  przełączenie domyślnego trybu jest tanie.
- **Pewność:** wysoka (stan atrapy).
- **Propozycja poprawki:** `personal = true` domyślnie (tryb Business jawnie tam, gdzie test go potrzebuje) i w
  `server.ts`. Do tego `children` / `search` stronicowane przez `pageSize`, `failAfter`, ograniczanie także na
  `/__download` (koszt S–M).
- **Test, który dziś pada:** brak – to luka wierności.
- **Widoczne dla użytkownika?** Nie bezpośrednio.

### T-6 · minor · `capacitorHttp` (żądania tokenu na iPhonie) bez żadnego testu; komentarz przeczy kodowi
- **Gdzie:**
  - `src/mobile/sync/http.ts:151-181` – jedyna droga tokenu na urządzeniu (`src/mobile/platform.ts:154-155`:
    `tokenHttp: capacitorHttp(...)`). W przeglądarce i E2E obie drogi to `fetchHttp` (`platform.ts:217-218`), więc
    `capacitorHttp` nie wykonuje się w żadnym teście (grep `capacitorHttp` w `tests/` – 0 trafień).
  - Komentarz `http.ts:148` mówi „`dataType: 'file'` is not used”, a `:160` ustawia `opts.dataType = 'file'`.
- **Scenariusz:** zmiana w parsowaniu odpowiedzi (JSON jako tekst albo obiekt, `:172-179`) albo w zamianie błędu na
  `NetworkError` (`:166-168`) przejdzie testy i wyjdzie dopiero przy logowaniu na telefonie.
- **Dowód:** linie wyżej.
- **Pewność:** wysoka. Logowanie na iPhonie działa w praktyce (wydania iA–iC), więc to brak testu regresji, nie błąd.
- **Propozycja poprawki:** test jednostkowy z udawanym `request`: odpowiedź tekstowa JSON, odpowiedź obiektowa,
  base64 bajtów, wyjątek → `NetworkError`. Poprawić komentarz (koszt S).
- **Test, który dziś pada:** brak.
- **Widoczne dla użytkownika?** Nie.

### T-7 · nit · Stałe czekania wbrew `testy.md` („nigdy `waitForTimeout`”)
- **Gdzie:** reguła `.claude/rules/testy.md:66-68`.
  - Komputer: 14 czekań, m.in. `briefing-n4.spec.ts:65` (31 s prawdziwego czasu), `ap23.spec.ts:53` (350 ms przed
    skanem), `look.spec.ts:126`, `:142`, `:183`, `shell-z3.spec.ts:46`, `presence.spec.ts:67`, `:88`,
    `folder-gone.spec.ts:71`.
  - Telefon: `phone-id.spec.ts:125`, `:159`, `:244`, `:274`, `:292` (po 1500 ms, tyle co `debounceMs` harmonogramu –
    `src/mobile/sync/scheduler.ts:107`).
  - `tests/fs/watch.test.ts:18-21`, `:35-40`, `:106-111`, `:127-132` – czekania 100–600 ms na zdarzenie obserwatora.
  - Pominięcie zależne od daty: `tests/e2e/month.spec.ts:307` (pierwszy dzień miesiąca).
- **Scenariusz:** większość czekań w E2E sprawdza brak zdarzenia, więc za krótkie okno daje fałszywą zieleń, nie
  migotanie. `watch.test.ts` czeka na zdarzenie stałym czasem, a vitest na Linuksie i Windows biegnie bez ponowień.
- **Dowód:** linie wyżej. Śladu niestabilności w tej sesji nie widziałem, a `flaky.mjs` obejmuje tylko E2E na Windows.
- **Pewność:** średnia.
- **Propozycja poprawki:** w `watch.test.ts` `expect.poll` / `vi.waitFor` na `batches`. W sprawdzeniach braku czekać na
  znany stan (np. bezczynny harmonogram, dziennik żądań atrapy), a 31 s zastąpić wstrzykniętym zegarem.
- **Test, który dziś pada:** brak.
- **Widoczne dla użytkownika?** Nie.

### T-8 · nit · Atrapa IDB po cichu gubi zapis w zakończonej transakcji i zgłasza sukces
- **Gdzie:** `tests/mobile/fakeIdb.ts:38-43` (`put` dopisuje do `ops` i odpowiada `onsuccess`) oraz `:73-82` (`ops`
  wykonane raz w `setTimeout 0`). Prawdziwa IndexedDB rzuca wtedy `TransactionInactiveError` od razu.
- **Scenariusz:** kod, który po `await` zadaje żądanie w zakończonej transakcji, w atrapie dostaje „sukces”, a zapis
  znika. Wyjdzie to tylko w teście, który czyta bazę po ponownym otwarciu.
- **Pewność:** wysoka (stan atrapy).
- **Propozycja poprawki:** flaga `finished` w `FakeTransaction`. `objectStore()` / `put()` po niej rzuca
  `TransactionInactiveError` (koszt S).
- **Widoczne dla użytkownika?** Nie.

### T-9 · nit · Komentarz w E2E obiecuje sprawdzenie, którego nie ma
- **Gdzie:** `tests/e2e-mobile/phone.spec.ts:103-104` – komentarz „The history of versions and the backups are not
  copied to the phone”, a asercja sprawdza tylko `window.__FI_NOTICES__ !== undefined`. Plik `.history/…` włożony w
  `:31` nie jest nigdzie sprawdzany w E2E. Zachowanie pokrywa test jednostkowy `tests/mobile/sync.test.ts:102-103`.
- **Propozycja poprawki:** poprawić komentarz albo dodać asercję (koszt S).
- **Widoczne dla użytkownika?** Nie.

## Zalecenia (nie-błędy)
- **Dostawca pokrycia** `@vitest/coverage-v8` w `devDependencies` i okresowy raport dla `src/shared/calc`,
  `src/shared/import`, `src/mobile/sync`, `src/mobile/vfs` (bez progu w CI). Dziś pokrycie da się ocenić tylko grepem.
  Koszt S.
- **Tryb krzyżowego źródła w `tests/e2e-mobile/server.ts`:** strona i Graph z różnych źródeł, CORS, `Authorization` w
  preflight, 302 z `/content`. RD też zostawił to „na później” (`regulatedday/docs/przeglad-telefonu-wyniki.md:382-384`).
  Koszt M.
- **`FakeIdb` jak w RD:** `deleteDatabase` / `failDelete` / `blockDelete`, martwe połączenie zamiast `Proxy` w
  `idb-reopen.test.ts`, błąd żądania (T-2). Koszt M.
- **Wyrocznia (AP-32, T367):** ostatnia zmiana biblioteki 05.11.2026 (`WERSJA = '2026-11-04 u3'`,
  `tests/audyt/wyrocznia/lib/raport.mjs:8`). Ostatni zapis przebiegu w przeczytanych dziennikach:
  `docs/archiwum/postep-od-1.15.4.md:269`. Warto zapisywać w `docs/postep.md` przebieg `npm run test:wyrocznia` po
  każdej grupie silnika (1.19.0 i później). Przebiegi lokalne mogły być, ale nie zostawiły śladu w repozytorium, którego
  nie przeczytałem. Koszt S.
- **Ślad niestabilnych testów także dla vitest i E2E telefonu:** raport JSON i `flaky.mjs`, choćby bez ponowień –
  dziś tylko Windows E2E (`testy.md:62-65`). Koszt S.
- **Strefa czasowa:** vitest nie ustala `TZ` (`vitest.config.mts`), więc CI biegnie w UTC, a lokalnie w
  `Europe/Warsaw`. Próbka przeszła w trzech strefach, ale jeden job z `TZ=Europe/Warsaw` (albo `Pacific/Kiritimati`)
  złapałby przyszłe zależności. Koszt S.

## Sprawdzone i w porządku
- **Testy pominięte:**
  - Warunkowe z powodem: `tests/update/*.spec.ts` (tylko Windows); `ci-shape.test.ts:283`, `:357` (bash);
    `folder-gone.test.ts:112` (nie root); `folder-gone-review3/4` (`runIf` win32 – Windows CI uruchamia `npm test`,
    `ci.yml:213-227`); `read-guard.test.ts:105-106` (win32, jw.).
  - Zrzuty ekranu tylko na żądanie (`phone-*-shots.spec.ts:12`).
  - Regresja wyroczni tylko z migawkami (`regresja.test.ts:335`).
  - Jedno twarde `test.skip` w `tests/audyt/us-8-reszta.spec.ts:9` (odbiór, nie CI).
  - `.only` – brak.
- **Testy bez asercji:** detektor po AST znalazł 2 przypadki, oba fałszywe (`expectSame`). Asercje w gałęziach `if`
  stoją obok bezwarunkowych.
- **Zegar i strefa:** próbka przeszła w trzech strefach (162/162) i na czterech datach brzegowych (86/86), w tym w nocy
  zmiany czasu i 29 lutego. `phone.spec.ts:68-88` (`quickExpense`) obsługuje noc. Playwright telefonu ma
  `timezoneId: 'Europe/Warsaw'` (`playwright.mobile.config.ts:24`).
- **E2E telefonu nie tylko w Chromium:** job `ios` na macOS uruchamia je w WebKit (`FI_PHONE_BROWSER=webkit`,
  `ci.yml:394-396`, `playwright.mobile.config.ts:2-7`). Brief podejrzewał „tylko Chromium” – nie potwierdzam.
- **Wierność `FakeDrive` w tym, co ma:**
  - id w obu wielkościach liter (`canon`, `fakeGraph.ts:283`);
  - Personal: id małymi literami, brak `downloadUrl` w delcie i przy `$select`, powtórzone foldery, przeniesienie poza
    folder bez wpisu (`:347`, `:404`, `:412`, `:424-430`);
  - 410 `resyncRequired` (`expireBefore`), `Retry-After` (`throttleNext`), stronicowanie delty (`pageSize`), eTag / cTag
    i 412 przy `If-Match` (`:239`, `:342`, `:385`);
  - wygasły link 410 (`strictLinks`), opóźnione i nieaktualne wyszukiwanie, brak sieci (`offline`), straż zapisów
    (`writeTargets`).
- **Token:** `auth.test.ts:76-86` sprawdza rotację refresh tokenu, a `:106` – 503, 429 i brak sieci przy odnowieniu.
- **Fixtures:** dane syntetyczne – „JAN KAPITAN”, „Testowo”, numery kont z zer (`historia_rachunku.csv:3`, `:23`;
  `lista_operacji.csv:92`; `inny_bank.csv:6`), bez e-maili i PESEL. Zgodnie z T44. Imię właściciela występuje tylko w
  ścieżce Windows (`read-guard.test.ts:15-39`, jak w CLAUDE.md) i nazwie telefonu (`host.test.ts:172`) – nie są to dane
  z fixtures.
- **Migracje i scalanie:** `migrations.test.ts` i `merge.test.ts` przeczytane w całości.
  - Migracje: krok z v0 dla każdej kolekcji i `fi.json` (`:44`), nowszy format → błąd z numerem wersji (`:62`), nieznane
    pola zachowane (`:72`), uszkodzony JSON → czytelny błąd (`:91`).
  - Scalanie: reguły trzech wersji, w tym listy po id, konflikty pól i pola techniczne (`merge.test.ts:70-137`).
- **Specyfikacja:** przykład silnika `specyfikacja.md:116-117` ma test (`dock.test.ts:321`,
  `fleet-n2-pending.test.ts:76`, `:96`).
- **Konfiguracje:** ponowienia tylko na Windows CI (`playwright.config.ts:13`, `playwright.update.config.ts:14`), jak
  mówi T568. `FI_VERIFY_VIEWS=1` i limit 30 s w `vitest.config.mts`.
