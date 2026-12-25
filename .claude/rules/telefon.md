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
  - "scripts/check-code.mjs"
  - "src/shared/notifyPlan.ts"
  - "tests/unit/notify-plan.test.ts"
---

# iPhone (D92, od 1.13.0) – ogólne

Szczegóły: `telefon-sync.md` (lustro, synchronizacja, logowanie) i `telefon-ekrany.md` (ekrany, dotyk, checklista UX).
Pułapki oznaczone „RD …” pochodzą z przeglądu telefonu RegulatedDay (3.12.2026: 46 potwierdzonych błędów, w tym
1 critical) – RD przeniósł `src/mobile` z FI @ adfd8dd. Pułapki 1–5 i 7–9 wdrożone w 1.22.0–1.24.5 (lista kontrolna:
`telefon-sync.md`); przy zmianie w tej części sprawdź je w kodzie, poprawka zawsze z testem.

- Zasada: renderer komputera bez zmian – telefon dostarcza `window.fi` (`host/host.ts` `PhoneHost` implementuje `FiApi`)
  i ekrany telefonu (`app/`); ekrany komputera dostosowują się przez `CompactContext` (`components/compact.ts`).
- Moduły Node telefonu (`node/` – `fs`, `path`, `crypto`) przez aliasy `scripts/mobile-aliases.mjs` (build i projekt
  Vitest `mobile`); magazyn komputera bez zmian nad `MIRROR` (`/fi`).
- Folder ICTTJ na telefonie (IP15, od 1.24.0 – `ictj.md`, sekcja „Telefon”): tylko pobieranie `payouts/` i `forecasts/`,
  nigdy zapis – granica z CLAUDE.md obowiązuje także tu; testy, że `push` plików ICTTJ nie obejmuje i że żadne zapytanie
  nie pisze w folderze ICTTJ (`FakeDrive.guard`). RD P-17 / P-18: kod bez `.history` brał
  brak historii za pustą (przywracał celowo usunięte), sprzątanie załączników zostawiało sieroty.
- Kopia z teraz dla okna (D143): `copyIsNow` (`renderer/store/copyNow.ts`) – komputer zawsze, telefon po przebiegu
  synchronizacji od powrotu do przodu (`phoneCopyNow` w `background.ts`; śledzi `PhoneBackground` subskrypcją `usePhone`).
- Powiadomienia planowane na 7 dni (`shared/notifyPlan.ts`, `PLANNED_MAX` 60). Wieczorne przypomnienie o godzinie
  00:00–04:59 (`lateEvening`, D142) to wieczór dnia poprzedniego – planowane następnego dnia pod kluczem swojego dnia
  (`eveningDay`), jak w `dueNotices` na komputerze i w `features/evening/state.ts` (`eveningDayNow`).
  Wieczorne „Przypomnij za 30 min” planuje się od razu (`useSnoozes` w `app/notices.ts`) – telefon zaraz idzie do kieszeni.
- Błąd OneDrive na ekranie i w linii synchronizacji (także odczyt folderu ICTTJ) – tylko `graphErrorText` (`sync/graph.ts`, wzór RD:
  polskie zdanie według statusu i kodu; pełny dysk – „Brak miejsca na OneDrive…”); angielski tekst Graph (`GraphError.message`)
  tylko do konsoli (`warnGraphError`), nigdy `OneDrive: ${e.message}`. Błąd jednego pliku w linii – `fileErrorText` (`engine.ts`).
- **Kod dla iOS 16 (T569):** telefon bundluje `src/renderer`, `src/shared` i część `src/main` z `target: 'safari16'`;
  Oxc (Vite 8; wcześniej esbuild) nie przepisze wyrażenia regularnego z lookbehind (`(?<=`, `(?<!` – iOS 16.4) ani z flagą `v` (iOS 17) – cały
  moduł rzuca SyntaxError, telefon pokazuje biały ekran. Pilnuje `scripts/check-code.mjs` (źródła `src/` w jobie `test`,
  zbudowane `out/mobile` z bibliotekami w `ios`); tekst podobny do `/x/v` rozdziel (`'/x/' + 'v'`). Tekst samych znaków
  base64 (≥ 1000 – WebAssembly w `ocr/tesseract-core-*.wasm.js`, T789) to dane – sprawdzenie zbudowanego go pomija.
- Testy: `tests/mobile/*` (udawany OneDrive `fakeGraph.ts` – `FakeDrive`), E2E `tests/e2e-mobile/*` (serwer `server.ts`
  z aplikacją i `FakeDrive`, `seedDrive`); `FI_PHONE_BROWSER` (webkit), w przeglądarce testów `window.__FI_PHONE_TEST__`.
  **Atrapa jest zbyt grzeczna (RD T4373):** pierwsza instalacja na prawdziwym OneDrive padła mimo zielonych testów –
  przed wydaniem nowych ekranów raz skrypt kontrolny na prawdziwym koncie (wzór RD
  `docs/przeglad-telefonu-testy/graph-sprawdz.mjs`: kod urządzenia, odczyty + 2 foldery testowe), wyniki do `docs/iphone.md`.
  Kod urządzenia wymaga w Entra „Zezwalaj na przepływy klienta publicznego” – tylko na czas skryptu, potem wyłącz;
  aplikacja (PKCE, `financialintel://auth`) go nie potrzebuje (`docs/iphone.md`, T712).
- Instalacja i wydanie: `docs/iphone.md`; CI `ios` (`.ipa`, E2E w WebKit), `ios-sim` (start w symulatorze, linia
  `FI_PHONE_BOOT_OK` z `app/PhoneApp.tsx` – nie usuwaj); `.ipa` i `altstore.json` publikuje `verdict` razem z `.exe` (T701); kroki z
  `xcodebuild … | tail` tylko z `shell: bash` (pipefail – inaczej błąd budowy znika w potoku, RD P-43). Plan grup iA–iE
  i pozycje IP… w `docs/plan.md`.
- **Podpis AltStore (T4, 1.29.0):** tylko instrukcja (`app/PhoneGuides.tsx`, te same kroki w `docs/iphone.md` – zmieniaj
  razem): odnawianie w Skrótach, powiadomienia AltStore, warunki. Aplikacja nie zna daty końca podpisu – nie pokazuj „ważny
  do …” ani własnego ostrzeżenia. Nazwy iOS bierz z polskiego wsparcia Apple; czego nie potwierdzisz, opisz ogólnie.
- **Czego w FI nie ma (RD D810, D833, P-44):** ostrzeżenia „na komputerze nowsza wersja” (RD `PHONE_SUPPORT_FROM`),
  `minNative`, własnej aktualizacji ekranów bez AltStore. Gdy wejdą, opisz je tu. Ekrany nowsze od powłoki pytają o metodę
  `FiNative` przed wywołaniem (`hasNative` w `native.ts`) i mają zastępstwo. Instrukcja bez „Sideload .ipa”.
- **Adres `financialintel://wpis` (T2, `openUrl.ts`):** otwiera szybki wpis i nic więcej – bez parametrów; `auth` należy do
  logowania. iOS powtarza `getLaunchUrl` przez cały przebieg aplikacji (także po przeładowaniu strony) – `listenUrls` bierze
  go raz. W teście: zdarzenie `fi:open-url`, `launchUrl` w `__FI_PHONE_TEST__`.
- Przed wydaniem dużej grupy telefonu – przegląd całości (skill `etap`).

Szczegóły i powody zmian: `docs/archiwum/claude-md-do-1.15.4.md` (sekcje „iA”–„iC”) i rejestry decyzji (D92, D93 w `docs/decyzje.md`, T305–T311 w `docs/decyzje-techniczne*.md`).
