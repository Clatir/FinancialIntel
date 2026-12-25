---
paths:
  - "tests/**"
  - "vitest.config.mts"
  - "playwright*.config.ts"
---

# Testy

- Układ: `tests/unit` (czyste obliczenia; sklepy okna z atrapą `window.fi` – pliki w `tsconfig.web.json`), `tests/fs`
  (folder danych, historia, kopie, watcher), `tests/mobile`, `tests/e2e` (Playwright `_electron`), `tests/e2e-mobile`,
  `tests/update/*` (tylko Windows CI).
- Każda poprawka i każde znalezisko przeglądu ma test, który bez poprawki pada (mutacja); zbiorcze poprawki grupy
  w `*-fixes.test.ts`. Serie mutacji (> 5 prób) w subagencie.
- W trakcie zmiany uruchamiaj tylko powiązany plik (`npx vitest run <plik> --reporter=dot`); pełny zestaw i E2E raz przed
  commitem, E2E w tle. Zmiana ekranu komputera – także w oknie Windows CI: `xvfb-run -a -s "-screen 0 1024x768x24"` (24.12.2026:
  duże okno było zielone, a edytor zasłaniał pasek zaznaczonych).
- E2E: `launch()` (`tests/e2e/app.ts`; zamknięcie z limitem 40 s – `guardClose`), folder czytany przez
  `tests/e2e/files.ts` (pomija pliki znikające i tymczasowe), folder z rekordami `tests/e2e/seed.ts`; czekanie na
  podsumowanie importu `importDone` w limicie kroków masowych (`MASS`, 30 s); okno zapisu podstawiane przez
  `app.evaluate`; okno szybkiego wpisu – `page.evaluate('window.fi.quickOpen()')`; pole kwoty z wartością – najpierw
  klik, potem wpisanie. Testy z należnościami sprzed dziś ustawiają `household.since`. Kod współdzielony E2E importują
  względnie (bez aliasów).
- E2E telefonu: `test` i `expect` zawsze z `tests/e2e-mobile/page-errors.ts` (fixture `pageErrors` – nieobsłużony błąd
  strony oblewa test, T688), nigdy z `@playwright/test` – pilnuje `tests/unit/e2e-mobile-errors.test.ts`.
- Pole kategorii (`operation-category`, `quick-category`, `operations-bulk-category`, `title-rule-category`) to combobox:
  wybór `pickCategory(scope, testId, nazwa | id)` z `tests/e2e/forms.ts` (lista jest w portalu – szukana na stronie),
  odczyt `toHaveAttribute('data-value', id)`; „Podziel…” – `splitOperation` (szybki wpis: `splitQuick`, rzadsze pola
  `moreFields`); pola paska zaznaczonych poza kategorią – najpierw `openBulkMore(page)`.
- Zmienne testowe: `FI_USER_DATA`, `FI_DATA_DIR`, `FI_MACHINE_NAME`, `FI_DEFAULT_DATA_DIR`, `FI_UPDATE_URL`,
  `FI_UPDATE_CHECK_DELAY_MS`, `FI_UPDATE_TOKEN`, `FI_E2E_EXECUTABLE`, `FI_ICTJ_DIR` / `FI_ICTJ_APPDATA` /
  `FI_ICTJ_LAUNCH` / `FI_ICTJ_INSTALLED` (zainstalowany ICTTJ: ścieżka programu albo `none`; `launch()` daje `none` –
  nigdy %LOCALAPPDATA% ani rejestr komputera; laboratorium audytu `''` – pyta komputer, T851), `FI_SYSTEM_IDLE`, `FI_IDLE_CHECK_MS`, `FI_CONFIG_RETRY_MS`, `FI_CONFIG_WRITE_DELAY_MS`,
  `FI_DOWNLOADS_DIR`, `FI_BANK_FILES_POLL_MS`, `FI_OPEN_DELAY_MS`, `FI_OPEN_SLOW_MS`, `FI_FOLDER_CHECK_MS`,
  `FI_FREEZE_AFTER_OPEN_MS`, `FI_FREEZE_QUIET_MS`, `FI_VERIFY_VIEWS`, `FI_PHONE_BROWSER`, `FI_CHROMIUM`,
  `FI_WIZARD_AUTO` (`'0'` – kreator nie otwiera się sam w nowym pustym folderze; `launch()` i test aktualizacji ustawiają
  to domyślnie, test kreatora `wizard-z12.spec.ts` podaje `'1'`); Windows CI:
  `FI_UPDATE_FROM` / `FI_UPDATE_TO` / `FI_UPDATE_TO_VERSION`. Hak E2E `window.__FI_SAVE_DELAY__` (opóźnienie autozapisu).
- Dane: `tests/fixtures/` tylko zanonimizowane albo syntetyczne, nigdy dane użytkownika.
- **Pułapka (03.11.2026):** spakowana aplikacja (`FI_E2E_EXECUTABLE`) przy każdym starcie zapisuje autostart z
  `config.json` przed oknem – na komputerze użytkownika usuwa jego wpis „Financial Intel” w HKCU\…\Run (usuwanie po
  nazwie). Lokalnie uruchamiaj ją tylko z `PORTABLE_EXECUTABLE_FILE` (jak `tests/audyt/lab.ts`); CI to nie dotyczy.
- **Pułapka (03.11.2026):** daty na sztywno w E2E (`'2026-10-05'`) to bomba zegarowa – lista Operacji pokazuje bieżący
  miesiąc, więc po jego końcu wierszy nie widać (`recover.spec.ts`, `repayments.spec.ts` padają od 1.11.2026). Daty
  w testach licz względem `warsawNow()` (`addDays`, `addMonths`). Skrypty laboratorium `tests/audyt/` są w zasięgu
  `tsconfig.node.json`, ale poza typecheck CI – ich typy sprawdza `npm run typecheck:audyt`.
- **Pułapka (01.12.2026):** daty względne też bywają bombą – przy końcu i początku miesiąca. `addDays(today, 3)` bywa
  w następnym miesiącu (energia „ahead” jest tylko w bieżącym – `radar-calendar.spec.ts`), a „1. poprzedniego miesiąca”
  to czasem tylko 28–30 dni temu (dług domownika na liście dopiero po 30 dniach – `z13-settlements.spec.ts`). Przy progach dni licz datę od progu.
  W dniach 1–7 karta „Nowy miesiąc” zabiera z „Do zrobienia” nadwyżkę i pewny wpływ z XTB: test wiersza listy z taką
  parą ustawia `settings.budget.monthApproved` na bieżący miesiąc, test karty – zegar (`k12-fixture.ts`).
  W tych dniach też: `addDays(today, -3)` jest w zeszłym miesiącu, a korekta salda pyta o wyjaśnienie tylko w swoim (T57);
  opłata z dniem np. 10. przed tym dniem przyjmuje płatność jako spóźnioną za zeszły miesiąc („Zapłacone dziś” jest).
  Próba na innym dniu przesuwa zegar testu, main i okna razem – samo okno daje fałszywe porażki (`conflicts-d167`).
- **Dwa dotknięcia w jednym miejscu** (`tap()`, < 500 ms) różnych elementów: drugie przepada (T1090) – np. „×”, potem „+”,
  albo strona przewinięta pod ten sam punkt; w teście odczekaj 500 ms albo coś wpisz pomiędzy.
- **Pułapka (od 1.29.0):** w ciszy nocnej (23:00–05:00) nowy wpis ma pustą godzinę i zapisuje się bez pytania – test,
  który liczy na godzinę „teraz”, ustawia zegar okna (`page.clock`); notatki (`quick-log-note`) i potwierdzenia
  (`quick-night-ok`) wymaga tylko godzina nocna wpisana ręcznie.
- **Lokalnie na komputerze użytkownika:** `folder-speed` ZIP64 (ok. 20 s) przekracza 60 s, gdy obok idą E2E – powtórz osobno.
  Systemowy Node 20 nie przejdzie `check-node.mjs` – testy i build z `.tools\node-v24.21.0-win-x64` na początku `PATH`.
- **Pułapka (05.11.2026):** Windows CI ma ekran 1024×768 – długie etykiety (np. Sankey) są tam ucięte „…”, choć lokalnie
  i na Linuksie nie; E2E sprawdza kwotę dokładnie, a nazwę wzorcem. Wzorzec `toHaveText(/…/)` nie normalizuje spacji jak
  tekst – twarda spacja w kwocie („1 050,00”) wymaga `\s`.
  Równoległe drzewa robocze: `node_modules` i `.tools` jako junction do głównego repozytorium; przed
  `git worktree remove` usuń same łącza (`[System.IO.Directory]::Delete(<łącze>, $false)` w PowerShell). Linux / chmura:
  łącze symboliczne (`ln -s <repo>/node_modules node_modules`) – `.gitignore` ma `node_modules` bez ukośnika, inaczej
  łącze (plik, nie folder) wpadłoby do `git add`.
- **Wyrocznia (AP-32, T367):** po każdej grupie silnika pieniędzy `npm run test:wyrocznia` (lokalnie, migawki audytu
  z `C:\FI-audyt`, ok. 2 min); szybka część `tests/unit/wyrocznia-ap32.test.ts` jest w `npm test`. Wyrocznia jest ślepa –
  poprawiaj ją tylko z tekstu wymagań i kopii schematów `tests/audyt/wyrocznia/lib/schemat.mjs` (nowe pole czytane przez
  nią – tam), nigdy z kodu `src/`; rozbieżność to błąd aplikacji (lista `KNOWN` z grupą naprawy) albo luka wyroczni.
- **Ponowienia i niestabilne testy (T568, wzór RegulatedDay):** tylko na Windows CI – E2E spakowanej aplikacji
  i test aktualizacji mają `retries: 1` i raport JSON (`playwright.config.ts`: `windowsCi`, `playwright.update.config.ts`:
  `CI`); `scripts/flaky.mjs` wypisuje testy zielone dopiero za drugim razem jako ostrzeżenie w podsumowaniu joba. Linux
  i telefon bez ponowień. Test z tej listy to błąd do naprawy (zwykle czekanie na zdarzenie albo zegar – niżej).
- **Czekaj na stan, nie na zdarzenie (RD T4830, E2E 8/20 padało):** `pointerover` pod stojącym kursorem nie przychodzi
  (kod reaguje na `pointermove`); w teście `expect(…).toHaveX` / `expect.poll` na stanie widoku albo pliku, nigdy
  `waitForTimeout` ani jednorazowy odczyt tuż po akcji. Akcji nie ponawiaj w pętli „aż zadziała” (`toPass` z ruchem myszy
  chował zgubione pierwsze najechanie – T852): najpierw stan, w którym akcja ma sens (`settledBox` w `u5-fields.spec.ts`),
  potem jedna akcja i oczekiwanie na skutek.
- **Wieczorne dopisanie w E2E (D142):** godzina przypomnienia 00:00–04:59 to wieczór dnia poprzedniego – żadna stała
  godzina nie jest należna o każdej porze; godzina i dzień wieczoru z `eveningDueNow` (`tests/e2e/evening.ts`), nigdy `'00:00'`.
- **Ustalony zegar w E2E (RD T4831 – test padał w piątek po 04:00):** test zależny od godziny albo dnia tygodnia ustawia
  zegar (`page.clock.install({ time })` / `setFixedTime`, w telefonie wzór RD `przegladPhone.ts` z `hour`), nie liczy
  „jutra” z kalendarza; daty względne – pułapki wyżej.
- **Praca poza udawanym zegarem (T850):** `crypto.subtle.digest` (PKCE logowania) idzie w puli wątków libuv – test na
  udawanym zegarze (`inFakeTime` w `tests/mobile/phone.test.ts`) zużywał budżet, zanim wróciła (CI pod obciążeniem).
  Wszystko, na co czeka badany kod, musi być na zegarze testu – `phone.test.ts` podstawia skrót liczony od razu (`digestAtOnce`).
- **Bramka na delcie w testach harmonogramu synchronizacji (RD T4832, T4850):** pierwszy przebieg harmonogramu ściga
  się z testem – atrapa OneDrive trzyma odpowiedź delty (`hold()`), test liczy zapytania przed jej puszczeniem i woła
  `syncNow()` dwa razy przed odebraniem logowania. Kod bez zmian, poprawka w teście (`tests/mobile/host.test.ts`,
  `sync.test.ts`).
- **Kształt CI w testach (T566–T569):** `tests/unit/ci-shape.test.ts` (joby, limity, werdykt, `same-tree`, krok `.ipa`
  na atrapie `xcodebuild`), `ci-verdict.test.ts`, `flaky.test.ts`, `check-code.test.ts` – zmiana `ci.yml` zaczyna się od nich.
