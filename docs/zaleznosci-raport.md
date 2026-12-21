# Aktualizacja zależności – raport (pilot FI, 21.12.2026)

Gałąź `claude/zaleznosci-fi`, PR do `main` bez nowej wersji aplikacji (`version`, `CHANGELOG.md`, `docs/postep.md`
zmienia sesja główna). Te same wersje mają RegulatedDay i ICTTJ – sekcja „Do powtórzenia w RD i ICTTJ” jest listą kroków.

## Wersje

| Pakiet | Przed | Po | Uwagi |
| --- | --- | --- | --- |
| electron | ^44.5.1 | **^45.8.2** | Chromium 152 → 156, Node 24.18 → 24.22, V8 15.2 → 15.6 |
| vite | ^7.3.6 | **^8.4.5** | Rolldown + Oxc zamiast Rollup + esbuild |
| electron-vite | ^5.0.0 | **^6.0.0** | 5.0.0 ma `peer vite ^5 \|\| ^6 \|\| ^7` – Vite 8 tylko z 6.x |
| typescript | ^6.0.3 | **^7.1.2** | natywny kompilator; `tsc --noEmit` wszystkich 4 tsconfig bez zmian w kodzie |
| @vitejs/plugin-react | ^5.2.0 | ^5.2.0 | 5.2.0 obsługuje Vite 8 (`peer … \|\| ^8`); 6.x to nowa wersja główna – poza zakresem |
| vitest | ^5.0.3 | ^5.1.2 | |
| @playwright/test | ^1.63.0 | ^1.66.1 | zmiana emulacji `screen` – niżej |
| electron-builder | ^26.15.3 | ^26.18.0 | |
| react, react-dom | ^19.3.0 | ^19.3.1 | @types/react ^19.3.4; @types/react-dom bez nowszej |
| tailwindcss, @tailwindcss/vite | ^4.3.3 | ^4.3.5 | |
| @tanstack/react-virtual | ^3.14.13 | ^3.15.4 | |
| zod / zustand | ^4.6.5 / ^5.0.15 | ^4.6.7 / ^5.1.0 | |
| @fontsource/inter | ^5.3.0 | ^5.3.2 | |
| @types/node | ^22.20.5 | ^22.20.8 | zostaje 22.x (T848) |
| Capacitor (10 pakietów, przypięte) | 8.5.2 (core/cli/ios), wtyczki 8.0.1–8.3.1 | **8.7.1**, wtyczki najnowsze 8.x | `Package.swift`: `capacitor-swift-pm` `exact: "8.7.1"` (przez `npx cap sync ios`) |
| tesseract.js, @tesseract.js-data/pol, buffer, pngjs, @types/pngjs, luxon, ulid, cmdk, yazl/yauzl | – | bez zmian | już najnowsze w swojej wersji głównej |

Wszystko dalej w `devDependencies`, bez natywnych modułów w aplikacji. Narzędzia budowania mają binaria na platformę
w `optionalDependencies` (TypeScript 7: `@typescript/typescript-<os>-<cpu>`, Rolldown, Lightning CSS) – tylko do budowania,
do `app.asar` nie trafiają; esbuild zniknął z drzewa zależności całkowicie.

## Zmiany łamiące i ich wpływ na FI

### Electron 45 (sprawdzone Grepem w `src/main`, `src/preload`)
- Preload w piaskownicy bez `events` / `timers` / `url`, bez globalnych `Buffer` / `setImmediate`, `require` tylko
  `electron*` – **bez wpływu**: `src/preload` nie używa żadnego z nich (`Buffer`, `setImmediate` są tylko w main).
- `window.open()` z okna bez piaskownicy – **bez wpływu**: wszystkie okna mają `sandbox: true`, okna `quick` i `detach`
  odmawiają `setWindowOpenHandler`.
- Uprawnienia przechwytywania ekranu (`display-capture`), `getUserMedia` z `desktop`, `contentTracing`,
  `requestStorageAccessFor`, deskryptory plików w ASAR, `nodeIntegrationInWorker` – **nieużywane**.
- **Przestarzałe (usunięte w 46):** synchroniczne `safeStorage.isEncryptionAvailable` / `encryptString` / `decryptString`
  – FI używa ich do tokenu GitHub (`src/main/index.ts:229`, `:249–250`). W 45 działają (ostrzeżenie o przestarzałości przy
  wywołaniu). Nie zmieniam teraz (T846): zmiana nie jest wymuszona, a przejście na `*Async` dotyka zapisu konfiguracji –
  **trzeba je zrobić przed Electronem 46** (nowe metody czytają stare zaszyfrowane wartości).

### Vite 8
- Rolldown i Oxc zamiast Rollup i esbuild; esbuild jest już tylko opcjonalnym `peer`. **Wpływ:** `build.minify: 'esbuild'`
  w `electron.vite.config.mts` i `vite.mobile.config.mts` wywracał build (`Failed to load transformWithEsbuild …
  requires esbuild to be installed separately`, w budowie pracownika importu). **Poprawka (T843):** `minify: 'oxc'`
  (domyślny w Vite 8) zamiast dokładania esbuild tylko dla przestarzałej ścieżki. `esbuild` był wpisany z ICTTJ w 0.1.0
  bez osobnej decyzji.
- CSS minifikuje i obniża do celu Lightning CSS (wcześniej esbuild). Różnice w wyjściu telefonu są równoważne
  (`inset` zamiast czterech stron, `width>=` w zapytaniach kontenera, `light-dark` przez zmienne `--lightningcss-*`,
  bez `-webkit-appearance` przy `safari16` – iOS 15.4+ zna `appearance`). Kosmetyka: Lightning CSS powtarza
  `-webkit-text-decoration` w regule `a` (nieszkodliwe).
- `build.rollupOptions` → `rolldownOptions`, `manualChunks` → `codeSplitting`, opcja `esbuild` → `oxc`,
  `optimizeDeps.esbuildOptions` – **nieużywane** w FI. Ostrzeżenie o rozmiarze kawałka i `INEFFECTIVE_DYNAMIC_IMPORT`
  (`features/import/state.ts`) były już przed zmianą (dawniej bez nazwy reguły).
- Cel telefonu `target: 'safari16'` zostaje jawny (domyślny Vite 8 to safari16.4); `check-code.mjs --mobile` zielony na
  zbudowanym `out/mobile`.

### electron-vite 6
- Wymaga Vite 8 do pracy z nim; konfiguracja budowana Rolldownem; zmiany w `externalizeDepsPlugin` / `bytecodePlugin` /
  rozwiązywaniu konfiguracji – **bez wpływu**: FI ma `build.externalizeDeps: false` i nie używa bajtkodu. Konfiguracja
  bez zmian poza `minify`.

### TypeScript 7
- Usunięte opcje z 6.0 (`baseUrl`, `moduleResolution: node10/classic`, `target: es5`, `outFile`, `downlevelIteration`,
  `esModuleInterop: false`) – **nieużywane** (`tsconfig.base.json`: ES2023, Bundler, `esModuleInterop: true`, `paths` bez
  `baseUrl`). `tsc --noEmit` dla `tsconfig.node/web/mobile/audyt.json` przechodzi bez zmian i bez obejść (T845);
  sprawdzone, że błąd typu nadal jest wykrywany (celowy błąd w `src/shared` i `src/mobile` → TS2322, kod 2).
- Pakiet `typescript` 7 nie ma już klasycznego API JS (`require('typescript')` zwraca tylko `version`). W FI nic go nie
  używa (Grep: żadnego `'typescript'` poza `package.json`; Vite i Vitest zdejmują typy Oxc). `tsc` to nakładka na binarium
  z `optionalDependencies` – instalacja z `--omit=optional` / `--no-optional` zepsułaby `tsc` (CI i `build-win.ps1`
  używają zwykłego `npm ci`).

### Playwright 1.66 (zmiana zachowania testów, nie aplikacji)
- `test.use({ viewport })` bez `screen` zostawia ekran urządzenia z `devices['iPhone 13']` (390 × 844); w 1.63
  `screen` szedł za `viewport`. „Rozmiar tekstu” telefonu liczy szerokość strony z `screen.width` (`src/mobile/textSize.ts`),
  więc test „przy tekście 130 %” na 375 × 667 dostawał stronę 300 px w oknie 289 px i padał na `scrollWidth <= innerWidth`
  (3 z 3 prób). **Poprawka (T849):** `tests/e2e-mobile/phone-g5-3.spec.ts` podaje też `screen: { 375, 667 }` – jak iPhone SE.
  Inne testy z własnym `viewport` mają 390 × 844 (zgodne z ekranem iPhone 13); `setViewportSize` w trakcie testu nie zmienia
  `screen` ani przed, ani po.

## Poprawki (pliki)
- `package.json`, `package-lock.json` – wersje; z `allowScripts` usunięte wpisy `esbuild@0.25.12` / `esbuild@0.28.2`
  (esbuild nie jest już w drzewie).
- `electron.vite.config.mts`, `vite.mobile.config.mts` – `minify: 'esbuild'` → `'oxc'`.
- `ios/App/CapApp-SPM/Package.swift` – `capacitor-swift-pm` 8.5.2 → 8.7.1.
- `tests/e2e-mobile/phone-g5-3.spec.ts` – `screen` obok `viewport`.
- `scripts/check-code.mjs` (komentarze) i `.claude/rules/telefon.md` – „esbuild” → „Oxc (Vite 8)”.

## T-decyzje (do przeniesienia do rejestru)
- **T843** Vite 8: minifikacja JS `minify: 'oxc'` (domyślna) w obu buildach zamiast `'esbuild'` – esbuild nie jest już
  zależnością Vite; dokładanie go tylko dla przestarzałej ścieżki – nie. CSS: domyślny Lightning CSS.
- **T844** Vite 8 wymaga electron-vite 6 (5.0.0: `peer vite ≤ 7`); @vitejs/plugin-react zostaje 5.2 (obsługuje Vite 8;
  6.x – osobna decyzja o wersji głównej: Oxc zamiast Babel, osobny `@rolldown/plugin-babel`).
- **T845** TypeScript 7 przyjęty: `typecheck` bez zmian w kodzie i tsconfig; w projekcie brak użyć API JS TypeScriptu.
- **T846** `safeStorage` synchroniczne zostaje w Electronie 45 (przestarzałe, działa); przejście na `*Async` – warunek
  przejścia na Electron 46.
- **T847** Capacitor 8.7.1 (core, cli, ios) i najnowsze wtyczki 8.x, przypięte dokładnie jak dotąd; `Package.swift` przez
  `npx cap sync ios`.
- **T848** `@types/node` zostaje 22.x (najniższy Node CI to 22.12); przejście wyżej – razem z decyzją o minimalnym Node.
- **T849** E2E telefonu z własnym `viewport` innym niż urządzenie podaje też `screen` (Playwright ≥ 1.66).

## Czasy (Linux, ta sama maszyna)

| Krok | Przed | Po |
| --- | --- | --- |
| `npm run typecheck` (3 projekty, ciepło) | 28,2 s | **2,8 s** |
| `tsc --noEmit` node / web / mobile / audyt (pierwsze uruchomienie) | 14,7 / 24,9 / 22,6 / 5,8 s | 2,1 / 2,1 / 1,8 / 1,0 s |
| `npm test` | 75 s | 72 s |
| `npm run build` | 9 s (vite ok. 6,3 s) | 2 s (vite ok. 1,0 s) |
| `xvfb-run -a npx playwright test` | 591 s | 566 s |
| `npm run test:e2e:mobile` | 230 s | 220 s (z poprawką T849) |
| `npm ci` | 9 s | 8 s |

Rozmiary wyjścia (bajty): `out/main` 892 595 → 922 266 (+3,3 %, inny bundler), `out/preload` 6 789 → 6 636,
`out/renderer/assets` 2 596 263 → 2 585 261, `out/mobile/assets` (tryb e2e) 2 383 304 → 2 359 591.

## Wyniki testów lokalnych

| Test | Przed | Po |
| --- | --- | --- |
| `npm ci` | ok | ok |
| `npm run typecheck` (+ `typecheck:audyt`) | ok | ok |
| `npm test` | 3313 / 3314 (+3 pominięte) – `tests/mobile/phone.test.ts` „500 z Retry-After” padł pod obciążeniem, osobno 2 × zielony (istniejąca niestabilność) | 3314 / 3314 (+3 pominięte) |
| `npm run build`, `npm run build:mobile` | ok | ok |
| E2E komputera | 187 / 187 | 187 / 187 |
| E2E telefonu | 63 + 11 pominiętych | 62 + 1 błąd (T849) → po poprawce **63 + 11 pominiętych** (220 s) |
| `node scripts/check-context.mjs` | ok | ok |
| `node scripts/check-code.mjs --mobile` / `--self-test` | ok | ok |

## CI
PR #98, bieg `50915168162` (commit `9011c36`): **zielony w pierwszej rundzie** – 21 jobów, w tym Linux (testy na
Node 22.12.0 / 24 / 26, E2E komputera 1/2 i 2/2, E2E telefonu, blokady Node 20.19 i 22.11), Windows (`build-windows.cmd`,
testy na NTFS, następna wersja, E2E spakowanej aplikacji 1–4/4, pomocnik i test aktualizacji), iPhone (`.ipa` i E2E
w WebKit, start w symulatorze) i „Wynik CI i wydanie”. Czas biegu 8 min 47 s. Bez testów zielonych dopiero za drugim
razem; jedyna adnotacja – istniejące ostrzeżenie GitHub o akcji `download-artifact` na Node 20.

## Do powtórzenia w RD i ICTTJ
1. `npm pkg set devDependencies.electron=^45.8.2 devDependencies.vite=^8.4.5 devDependencies.electron-vite=^6.0.0
   devDependencies.typescript=^7.1.2`, potem minor / patch reszty (`npm outdated`; Capacitor – najnowsze 8.x, dokładnie).
2. W każdej konfiguracji Vite (`electron.vite.config.*`, `vite.mobile.config.*`, ewentualnie konfiguracja pracowników)
   zamień `minify: 'esbuild'` na `'oxc'` (albo usuń – to domyślne). Grep też `cssMinify`, `esbuild:`, `rollupOptions`,
   `manualChunks`, `optimizeDeps.esbuildOptions`, `transformWithEsbuild` – w FI ich nie było.
3. Usuń wpisy `esbuild@…` z `allowScripts` (po `npm ls esbuild` = puste).
4. `npm run typecheck` na TS 7; Grep `require('typescript')` / `from 'typescript'` w `scripts/`, `tests/` – gdyby coś
   używało API kompilatora, zostaje TS 6 albo `@typescript/typescript6` obok.
5. Electron 45: Grep w preloadzie `Buffer`, `setImmediate`, `require(` (poza `electron`), `events`, `timers`, `url`;
   `window.open` z okien bez piaskownicy; `safeStorage` synchroniczne (działa w 45, zaplanuj `*Async` przed 46).
6. iPhone: `npm run build:mobile && npx cap sync ios` – podbija `capacitor-swift-pm` w `ios/App/CapApp-SPM/Package.swift`.
7. E2E telefonu: każdy `test.use({ viewport })` różny od ekranu urządzenia z `devices[…]` dostaje też `screen` –
   zwłaszcza testy „Rozmiaru tekstu” (RD ma ten sam `textSize.ts`, z którego FI go przeniósł).
8. Pełny zestaw lokalnie przed / po, potem CI (Linux, Windows, iPhone).

## Ryzyka do odbioru na Windows i iPhonie
- **Instalator i aktualizacja:** pierwsza wersja na Electronie 45 – sprawdzić start spakowanej aplikacji, aktualizację
  z 1.26.0 (portable i instalator), autostart i zasobnik (CI `windows-smoke`, `windows-update` sprawdza automatycznie).
- **Token GitHub (`safeStorage`):** zapis i odczyt w 45 działa po staremu; przy repozytorium publicznym (D61) zwykle
  nieużywany. Ostrzeżenie o przestarzałości może się pojawić w logu przy jego użyciu.
- **Wygląd:** CSS minifikowany teraz Lightning CSS – drobne różnice zapisu reguł; przejrzeć ekrany komputera i telefonu
  (zwłaszcza tryb ciemny – `color-scheme` obniżany do zmiennych `--lightningcss-*`, przełącznik `[role=switch]`, pola
  dotyku `.phone-hit`).
- **iOS 16 na prawdziwym telefonie:** cel `safari16` obniża teraz Oxc, nie esbuild; `check-code` pilnuje tylko wyrażeń
  regularnych. WebKit w CI jest nowszy niż iOS 16 – przy odbiorze uruchomić aplikację na najstarszym iPhonie.
- **Słownik pisowni:** Chromium (także w Electronie 44) przy pierwszym starcie profilu pobiera słownik z
  `redirector.gvt1.com`, mimo `spellcheck: false` w oknach (sprawdzone sondą na 44 i 45). Nie jest to nowość tej zmiany;
  jeśli ma być w pełni offline (R22) – `session.setSpellCheckerEnabled(false)` jako osobna poprawka („Uwagi na później”).
- **Uwagi na później:** `@vitejs/plugin-react` 6 (Oxc zamiast Babel), `@types/node` 24+, przejście `safeStorage` na
  `*Async` (przed Electronem 46), wyłączenie pobierania słownika pisowni.
