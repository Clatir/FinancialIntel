---
paths:
  - ".github/workflows/**"
  - "package.json"
  - "CHANGELOG.md"
  - "scripts/release-notes.mjs"
  - "scripts/next-version.mjs"
  - "scripts/altstore-source.mjs"
  - "electron-builder.cjs"
  - "resources/installer.nsh"
  - "src/main/update/**"
  - "src/shared/update.ts"
  - "build-windows.cmd"
  - "scripts/build-win.ps1"
  - "scripts/check-node.mjs"
  - "scripts/ci-verdict.mjs"
  - "scripts/flaky.mjs"
  - "scripts/check-code.mjs"
  - "scripts/ocr-assets.mjs"
  - "tests/unit/ci-shape.test.ts"
  - "playwright.config.ts"
  - "playwright.update.config.ts"
  - ".node-version"
---

# Wydanie, build, CI i aktualizacje

- Build (przeniesione z CLAUDE.md 08.11.2026, T527): electron-builder → `Financial-Intel-Setup.exe` (NSIS) i
  `Financial-Intel-portable.exe`; `appId` `app.financialintel.desktop`, `productName` „Financial Intel”. iPhone: Capacitor 8
  (`ios/`, `capacitor.config.json`, `app.financialintel.ios`), web app telefonu `vite.mobile.config.mts` → `out/mobile`;
  `.ipa` bez podpisu (AltStore), źródło AltStore `altstore.json` w wydaniu.
- **Rozpoznawanie zrzutu (D118, T789):** `scripts/ocr-assets.mjs` (oba buildy) kopiuje z `node_modules` pod stałymi
  nazwami (`OCR_FILES` w `src/renderer/lib/ocr/lines.ts`) pracownika Tesseracta, rdzeń `simd-lstm` i `lstm` (`.wasm.js`)
  i `pol.traineddata.gz` do `out/renderer/ocr/` i `out/mobile/ocr/` (ok. 10,5 MB; dev – serwowane); okno ładuje je
  względem `document.baseURI` (`file://`, także z asar). CSP obu buildów: `'wasm-unsafe-eval'`, `worker-src 'self'`, bez
  `blob:` (`workerBlobURL: false`); bez IndexedDB (`cacheMethod: 'none'`). Nowa wersja Tesseracta – dokładnie przypięta.
- CI (`.github/workflows/ci.yml`, wzór ICTTJ, kształt RegulatedDay – T566–T569) dla PR, gałęzi domyślnej i ręcznie
  (T531). Linux, Windows i iPhone ruszają razem (nikt nie czeka na Linuksa): Linux `test` (Node 22.12.0 / 24 / 26,
  `check-code`, `release-notes`, `check-context`), `e2e` (komputer, `--shard` 1/2 i 2/2), `e2e-mobile`, `node-gate`;
  Windows `windows-build` (`build-windows.cmd -SkipTests` na systemowym Node 20.12 → artefakty `windows-exe`,
  `windows-win-unpacked`), obok `windows-tests` (`npm test` na NTFS) i `windows-next` (następna wersja), po budowie
  `windows-smoke` (E2E spakowanej aplikacji, `--shard` N/4) i `windows-update` (pomocnik, portable, instalator);
  iPhone `ios` (E2E w WebKit, `out/mobile` przez `check-code.mjs --mobile`, `.ipa`) i `ios-sim` (symulator). Każdy job
  ma `timeout-minutes` (długie kroki też); `concurrency` przerywa tylko starszy bieg PR, nigdy `main`. Czerwony job nie
  przerywa reszty – jedna runda pokazuje wszystkie błędy (T531). Przewidywana ścieżka krytyczna ok. 11–12 min (była ok. 30) – po pierwszym biegu sprawdź czasy i podział `--shard`.
- **Werdykt i wydanie (T567):** job `verdict` („Wynik CI i wydanie”, Linux) potrzebuje wszystkich jobów, biegnie
  z `always()` i `scripts/ci-verdict.mjs` (każdy sukces; `skipped` tylko przy stanie sprawdzonym w PR, nigdy
  `same-tree`, `windows-build`, `ios`); publikacja i kompilacja PR do wypróbowania tylko po zielonym werdykcie
  (`success() && !cancelled()`). Nowy job dopisz do `needs` werdyktu i `tested-tree` – pilnuje `ci-shape.test.ts`.
- **`same-tree` (T567, RD T4836):** PR z kompletem zielonych jobów zostawia artefakt `tested-tree-<drzewo>` (14 dni);
  push na `main` z tym samym drzewem (scalenie bez ruchu `main` po ostatnim CI PR) pomija testy – biegną tylko
  `windows-build`, `.ipa`, werdykt i wydanie (ok. 6 min). PR i bieg ręczny nigdy nie pomijają.
- Aktualizacje: wzór ICTTJ (GitHub Releases, SHA-256, portable i instalator); repozytorium publiczne (D61), token GitHub
  per komputer w `safeStorage` tylko na wypadek prywatnego.
- **Instalacja przy starcie z Windows (T1027):** start z `--hidden` i sprawdzoną wersją → `installedAtStart` (`main/index.ts`)
  przed oknem, folderem i szybkim wpisem; w ciągu dnia nic samo się nie instaluje. Bez okien pomocnika; nowa wersja wraca
  schowana: portable z `--hidden`, instalator zna tylko `--updated` (uruchamia przez powłokę – bez zmiennych i argumentów
  starej), więc znak `updates.quietReturn` w `config.json`, zużywany przy każdym starcie. Jedna próba na wersję
  (`quietTried`, zapisana **przed** próbą; bez zapisu nie próbuje), potem zwykły baner. Instalacja dla wszystkich
  użytkowników (folder bez zapisu) – nigdy sama: zgoda administratora. Teksty „kiedy się zainstaluje” tylko z
  `installWhen` (`store/tray.ts`). Naprawdę sprawdza to tylko `windows-update` w CI.
- **Deinstalator (SY.24, T902):** `resources/installer.nsh` (`nsis.include`) – makro `customUnInstall` tylko pod
  `${ifNot} ${isUpdated}` (instalator nowej wersji uruchamia deinstalator starej – autostart musi przetrwać aktualizację)
  usuwa `HKCU\…\Run` i `…\Explorer\StartupApproved\Run` „Financial Intel” (`loginItemName(false)` w `main/loginItem.ts`),
  tylko gdy wartość zaczyna się od `"$INSTDIR\${APP_EXECUTABLE_FILENAME}"` – wpis innej kopii i portable nigdy. NSIS
  kompiluje tylko Windows CI; kształt pilnuje `tests/unit/sy24-uninstall.test.ts`. Dane zostają (`deleteAppDataOnUninstall: false`).
- Node do budowania ≥ 22.12, przypięty w `.node-version` (jak ICTTJ, `scripts/check-node.mjs` – wersja **i** require(esm),
  Node 20.19+ też zatrzymany, T703; `node-gate` 20.19 i 22.11); `build-windows.cmd` bez wymagań co do Node.

- Nowa wersja = `version` w `package.json` + sekcja `## X.Y.Z` w `CHANGELOG.md` (notatki pokazywane w aplikacji; CI
  sprawdza `scripts/release-notes.mjs`). CHANGELOG czytaj tylko od góry (Read z `limit: 35`), nigdy całości (D103).
- Wydanie publikuje `verdict` na `main` dla nowej wersji jednym `gh release create` (T701): `.exe`, `.ipa` z `ios` tego
  samego biegu, `altstore.json` i `SHA256SUMS.txt` (format Linuksa „<hex>  <nazwa>” – `parseChecksums` czyta też
  windowsowe „<hex> *<nazwa>”). Szkic po przerwanym biegu jest usuwany i tworzony od nowa; brakujące pliki uzupełnia tylko
  bieg commita tagu. Adres źródła AltStore (`releases/latest/download/altstore.json`) zmienia tylko decyzja D.
- **Łańcuch dostaw (T704):** `permissions: contents: read` workflow, zapis tylko w jobie, który go potrzebuje;
  akcje przypięte do pełnego SHA z komentarzem `# vX.Y.Z` (bez gołych tagów); `actions/checkout` w jobie z zapisem –
  `persist-credentials: false`. Playwright w CI: `forbidOnly` i reporter `tests/playwright-nonempty.ts` (pusty shard =
  błąd, T700) – pilnuje `ci-shape.test.ts`.
  Czerwony dowolny job na `main` (także iPhone) = brak wydania – po scaleniu sprawdź CI `main`.
- PR grupy scalam sam (D71), gdy CI jest zielone (job „Wynik CI i wydanie”), nie ma konfliktu ani otwartych uwag i nic
  nie czeka na decyzję użytkownika. Pełna procedura: skill `etap`.
- CI rusza tylko dla PR, gałęzi domyślnej i ręcznie (T531) – push na gałąź roboczą nie uruchamia nic; PR grupy
  otwierany na końcu, po wersji i CHANGELOG (jedna runda: Linux, Windows, iPhone).
- Zmiana `.github/workflows/*` wymaga tokena z uprawnieniem `workflow` przy pushu.
- **Do sprawdzenia na Windows (T563):** hook `read-guard` startuje przez `node "$CLAUDE_PROJECT_DIR/…"` – działa tylko,
  gdy Claude Code uruchamia hooki w bashu (Git Bash). W cmd / PowerShell zmienna się nie rozwinie, node kończy się
  błędem i hook po cichu przepuszcza każdy Read (fail-open). Raz sprawdź: Read całego `CHANGELOG.md` musi być odrzucony;
  jeśli nie – polecenie względem katalogu projektu (`node .claude/hooks/read-guard.mjs`) i wpis tutaj.
