# Obszar C – budowa, CI i wydanie

## Pokrycie
**Przeczytane w całości:** `.github/workflows/ci.yml`; `scripts/ci-verdict.mjs`, `flaky.mjs`, `check-code.mjs` (+ `.d.mts`),
`check-context.mjs`, `check-node.mjs`, `altstore-source.mjs`, `release-notes.mjs`, `next-version.mjs`, `build-win.ps1`,
`mobile-aliases.mjs` (+ `.d.mts`), `make-ios-assets.py`; `package.json`; `electron-builder.cjs`; `electron.vite.config.mts`;
`vite.mobile.config.mts`; `vitest.config.mts`, `vitest.wyrocznia.config.mts`; `playwright.config.ts`, `playwright.mobile.config.ts`,
`playwright.update.config.ts`, `playwright.audyt.config.ts`; wszystkie `tsconfig*.json`; `build-windows.cmd`; `capacitor.config.json`;
`ios/.gitignore`, `ios/App/App/Info.plist`, `ios/App/CapApp-SPM/Package.swift` (+ `.gitignore`), `ios/debug.xcconfig`;
`.claude/hooks/read-guard*.mjs`, `.claude/settings.json`; `.gitignore`, `.gitattributes`, `.node-version`; testy
`tests/unit/ci-shape.test.ts`, `ci-verdict.test.ts`, `flaky.test.ts`, `check-code.test.ts`, `read-guard.test.ts`,
`tests/update/*` (3 pliki); reguły `.claude/rules/wydanie.md`, `testy.md` (i `telefon.md` – wczytana sama).
Wzorzec RD @ HEAD (44bc486, płytki klon – bez historii, więc „co RD poprawił później” ustalam po treści i rejestrze T):
`ci.yml` w całości, różnice `ci-verdict`, `flaky`, `altstore-source`, `release-notes`, `check-code`, `check-node`; RD T4340–T4346, T4840.
**Częściowo:** `ios/App/App.xcodeproj/project.pbxproj` (Grep: wersje, podpis, konfiguracje Debug/Release, xcconfig);
`scripts/make-icon.mjs`, `format-folderu.ts`, `format-folderu-pola.ts` (nagłówki – poza CI); `src/shared/update.ts` 186–210
i Grep po `src/main/update/*` (sumy kontrolne – szczegóły to obszar aktualizacji); `package-lock.json` (Node: wersja,
pakiety ze skryptami instalacyjnymi).
**GitHub (tylko odczyt):** 10 ostatnich biegów, czasy jobów biegów 47585770405, 47584824902, 47584774645, adnotacje jobów
Windows (brak niestabilnych testów), log „Set up job” jednego joba (uprawnienia tokena). Endpoint ustawień
`actions/permissions/workflow` zablokowany przez proxy.
**Nie sprawdzone:** budowa Xcode / `.ipa` i `cap sync` (brak macOS), zachowanie `gh release` na szkicach (z wiedzy o gh,
bez uruchomienia), `.claude/skills/etap` i `.claude/agents` (poza listą obszaru), ochrona gałęzi `main` (wymaga admina).
Testy próbne: kopie w `docs/przeglad-1.24.0/proby/C/`; w repozytorium nic nie zostało (`git status --short` czysty).

## Znaleziska

### C-1 · medium · Bramka E2E przepuszcza zostawione `test.only` i pusty shard (brak `forbidOnly`)
- Gdzie: `playwright.config.ts:8-17`, `playwright.mobile.config.ts:11-26`, `playwright.update.config.ts:9-17` (żaden nie ma
  `forbidOnly`; domyślnie `false` – `node_modules/playwright/lib/common/index.js:510`); shardy w `ci.yml:116` (Linux 1/2, 2/2),
  `ci.yml:301` (Windows 1–4/4); bez shardu `ci.yml:143`, `ci.yml:396`.
- Scenariusz: wykonawca (praca autonomiczna, D108) debuguje jeden test E2E i zostawia `test.only` w `tests/e2e/x.spec.ts`
  → w CI Playwright uruchamia tylko ten test: shard, w którym go nie ma, kończy się z kodem 0 bez żadnego testu, drugi
  przechodzi 1 test; to samo w 4 shardach Windows i w E2E telefonu (Chromium i WebKit). Werdykt zielony, `tested-tree`
  zostawia znacznik, więc push na `main` testów już nie uruchamia – wydanie wychodzi bez E2E. Tak samo przechodzi każdy
  shard, gdy testów nie ma wcale (np. pomyłka w `testDir`): bez `--shard` Playwright zgłasza „No tests found” (kod 1),
  z `--shard` – kod 0.
- Dowód (test próbny, `docs/przeglad-1.24.0/proby/C/pw/`): konfiguracja = `import base from '…/FinancialIntel/playwright.config.ts'`
  z podmienionym `testDir`; plik a: `test.only` (zielony) + test padający, plik b: dwa padające. `CI=1`:
  `playwright test` → exit 0 („1 passed”); `--shard=1/2` → exit 0; `--shard=2/2` → exit 0 (zero testów); pusty `testDir`
  bez shardu → exit 1 „No tests found”, z `--shard=1/2` → exit 0. Kontrola: Vitest jest chroniony – `it.only` z `CI=1`
  kończy się „Unexpected .only modifier”, exit 1 (`docs/przeglad-1.24.0/proby/C/vitest-only.txt`).
- Pewność: wysoka (uruchomione na wersji Playwright z repozytorium, 1.63.0).
- Założenia: że `test.only` może trafić do PR – nie sprawdzałem historii; dziś w `tests/` żadnego `.only` nie ma.
- Propozycja poprawki: `forbidOnly: !!process.env.CI` w trzech konfiguracjach + asercja w `ci-shape.test.ts`; opcjonalnie
  minimalna liczba testów na shard (np. raport JSON także na Linuksie i sprawdzenie `stats.expected > 0` skryptem jak
  `flaky.mjs`). Ryzyko: żadne dla aplikacji.
- Test, który dziś pada: w `ci-shape.test.ts`
  `for (const f of ['playwright.config.ts','playwright.mobile.config.ts','playwright.update.config.ts']) expect(read(f)).toMatch(/forbidOnly: !!process\.env\.CI/)`.
- Widoczne dla użytkownika?: nie.

### C-2 · minor · Wydanie: szkic po przerwanym `gh release create` uchodzi za opublikowane; `.ipa` trafia do wydania innego commita; źródło AltStore pod `latest` (RD to naprawił: T4840, T4346, T4345)
- Gdzie: `ci.yml:575-578` (`gh release view` = „już opublikowane”), `ci.yml:626-632` (dołączenie `.ipa` bez sprawdzenia
  commita tagu, `--clobber` na `SHA256SUMS.txt` komputera), `scripts/altstore-source.mjs:2-3` (adres
  `releases/latest/download/altstore.json`).
- Scenariusz 1: job `verdict` przerwany w trakcie wgrywania dwóch `.exe` (utrata runnera, limit 15 min, ręczne
  anulowanie) → gh zostawia szkic `v1.25.0` (tworzy szkic na czas wgrywania). „Re-run” → `gh release view v1.25.0`
  znajduje szkic → „already published”, exit 0 → werdykt zielony; `releases/latest` szkiców nie widzi – komputery nie
  dostają aktualizacji, `ios-release` dokłada `.ipa` do szkicu. Kontrola „po scaleniu sprawdź CI `main`” (wydanie.md)
  pokazuje zieleń.
- Scenariusz 2: `ios-release` commita A pada (sieć) → push B bez podbicia wersji → `ios-release` B dołącza `.ipa`
  zbudowaną z B do wydania `v<wersja>` otagowanego na A (kod telefonu ≠ kod wydania).
- Scenariusz 3: między publikacją w `verdict` a `ios-release` (ok. 35–40 s w biegach 47585770405 i 47584774645; dowolnie
  długo, gdy `ios-release` padnie) „latest” nie ma `altstore.json` → AltStore dostaje 404 dla źródła.
- Dowód: rozumowanie z kodu; RD opisuje dokładnie te przypadki: T4840 („Szkic po przerwanym `gh release create` (bez
  tagu) – usuwany i tworzony od nowa…”), T4346 („`.ipa` dołączana tylko, gdy tag wskazuje `GITHUB_SHA`”), T4345 (stałe
  wydanie `altstore`, prerelease) – `regulatedday/.github/workflows/ci.yml:521-541`, `:757-766`, `:784-805`.
- Pewność: średnia (zachowanie gh na szkicach – z wiedzy o gh i z T4840 RD, nie uruchamiane; scenariusze rzadkie).
- Założenia: gh na runnerze szuka szkicu przy `release view <tag>` (tak robi od lat) i nie sprząta szkicu przy twardym
  przerwaniu procesu.
- Propozycja poprawki: przenieść z RD sprawdzenie `--json isDraft,targetCommitish,assets` w publikacji i
  `gh api …/commits/v<wersja>` == `GITHUB_SHA` w `ios-release`; sumę `.ipa` w osobnym pliku (RD T4344), bez `--clobber`
  na plikach komputera. Stałe wydanie `altstore` (T4345) zmienia adres źródła – użytkownik musiałby dodać źródło w
  AltStore od nowa → wymaga decyzji D. Ryzyko: logika powłoki – test na atrapie `gh` jak `same-tree` w `ci-shape`.
- Test, który dziś pada: krok publikacji (`script(step(job('verdict'), 'Publish…'))`) na atrapie `gh`, której
  `release view` zwraca szkic (`isDraft=true`) – oczekiwane: `gh release delete` + `gh release create`; dziś: wyjście 0
  bez nich.
- Widoczne dla użytkownika?: pośrednio (brak aktualizacji); zmiana adresu AltStore – tak (decyzja D).

### C-3 · minor · `check-code --mobile` przepuszcza regex z flagą `v` z biblioteki, gdy w jego wzorcu jest `;` (esbuild zamienia literały na `new RegExp`)
- Gdzie: `scripts/check-code.mjs:36` (gałąź `RegExp\([^;\n]*,…` nie przechodzi przez `;`), `:82-87` (`checkPhoneBundle`),
  błędne założenie w `:5-8` i w `.claude/rules/telefon.md` („esbuild nie przepisze…”).
- Scenariusz: biblioteka w telefonie ma `/[;,]/v` → Vite (esbuild 0.28.2, `target: 'safari16'`) zapisuje ją w `out/mobile`
  jako `new RegExp("[;,]","v")` → gałąź literału nie pasuje (to już nie literał), gałąź `RegExp(` urywa się na `;` →
  krok „The phone's web app readable by iOS 16” zielony → na iOS 16.x wyjątek przy wykonaniu (stała na poziomie modułu =
  wyjątek przy ładowaniu modułu = biały ekran). Źródła `src/` łapie sprawdzenie źródeł (tam to wciąż literał), więc luka
  dotyczy tylko bibliotek.
- Dowód (`docs/przeglad-1.24.0/proby/C/esb.mjs`, `cc.mjs`): esbuild 0.25.12 i 0.28.2 (Vite 7.3.6), `target safari16`:
  `/[\p{L}--[a-z]]/v.test(s)` → `new RegExp("[\\p{L}--[a-z]]","v").test(s)`, `/(?<=a)b/` → `new RegExp("(?<=a)b")`.
  `checkPhoneBundle('var r=new RegExp("[;,]","v");')` → `[]` (pominięte); `…new RegExp("[a-z]","v")` → wykryte;
  `'if(a)b();else/[a-z]/v.test(c)'` → pominięte (słowa `else`/`void`/`throw` nie są na liście poprzedników – mało ważne
  po obniżeniu przez esbuild).
- Pewność: wysoka co do luki; niska co do prawdopodobieństwa (żadna dzisiejsza biblioteka tego nie ma – CI zielone).
- Założenia: iOS 16.0–16.x jest wciąż wspierany (`minOSVersion` 16.0, `IPHONEOS_DEPLOYMENT_TARGET = 16.0`).
- Propozycja poprawki: gałąź `RegExp` czytająca pierwszy argument jako literał napisu (`"(?:\\.|[^"\\])*"`, `'…'`, `` `…` ``)
  zamiast `[^;\n]*`; poprawić komentarz (esbuild obniża do `new RegExp` – błąd przy wykonaniu, a na poziomie modułu przy
  ładowaniu). Nowy przypadek w `--self-test`. Ryzyko: fałszywe alarmy – małe.
- Test, który dziś pada: `expect(checkPhoneBundle('var r=new RegExp("[;,]","v");')).toHaveLength(1)`.
- Widoczne dla użytkownika?: nie. (Znane „uwagi na później” `(a+b)/c/v` i `//` w napisie to inne przypadki.)

### C-4 · minor · `ios-sim` biegnie także dla drzewa sprawdzonego w PR – jest ścieżką krytyczną wydania, a nie sprawdza wydawanego pliku
- Gdzie: `ci.yml:438-441` (brak warunku `tested`), uzasadnienie `tests/unit/ci-shape.test.ts:78-80` („what users get is
  this run's build”), `.claude/rules/wydanie.md:43-45` („biegną tylko `windows-build`, `.ipa`, werdykt i wydanie (ok. 6 min)”).
- Scenariusz / dane: bieg 47585770405 (`main`, 1.24.0): `ios-sim` 8,2 min kończy się ok. 00:12:40, łańcuch Windows
  (build 2,9 + smoke 4,1) ok. 00:11:25 → werdykt czeka ok. 1,3 min na symulator; bieg 47584774645 (1.23.0): `ios-sim`
  9,9 min, Windows kończy ok. 23:59:50, werdykt 00:03:11 → +3,3 min. Wydanie trwa 9–10 min, nie 6. `ios-sim` buduje
  osobną aplikację Debug na symulator ze źródeł – nie `.ipa` (Release, urządzenie) z joba `ios`; uzasadnienie „wydawany
  plik” pasuje do `windows-smoke` (`win-unpacked` z tej samej budowy co `.exe`), nie do `ios-sim`.
- Dowód: czasy z `gh api …/runs/<id>/jobs`; kod `ci.yml:473-478`.
- Pewność: wysoka (czasy), średnia (czy symulator na `main` coś realnie wnosi – zależności natywne są przypięte dokładnie:
  `@capacitor/*` bez `^`, `capacitor-swift-pm exact: "8.5.2"`).
- Propozycja poprawki: `if: … && needs.same-tree.outputs.tested != 'true'` dla `ios-sim` (jak testy) i poprawka
  komentarza / `wydanie.md`; albo zostawić i poprawić tylko opis. Zysk 1–3 min na wydanie; ryzyko – małe.
- Test, który dziś pada: `ci-shape` – `RELEASED` bez `ios-sim` i asercja warunku `tested` w jego `if`.
- Widoczne dla użytkownika?: nie.

### C-5 · minor · `check-node.mjs` przepuszcza Node 20.19+, choć vitest 5, electron 44 i @capacitor/cli wymagają ≥ 22
- Gdzie: `scripts/check-node.mjs:8-11` (`requireEsm = flag === undefined ? versionOk : flag === true`); `ci.yml:153-169`
  sprawdza tylko 22.11.
- Scenariusz: systemowy Node 20 zaktualizowany w swojej linii do 20.19/20.20 (`process.features.require_module === true` –
  require(esm) przeniesione do 20.19) → `npm ci`/`npm test`/`npm run dev` przechodzą bramkę i dalej padają niejasnym
  błędem albo działają poza wspieranym zakresem – dokładnie to, przed czym bramka miała chronić. `testy.md` („Systemowy
  Node 20 nie przejdzie `check-node.mjs`”) jest prawdą tylko poniżej 20.19.
- Dowód (`docs/przeglad-1.24.0/proby/C/check-node-probe.mjs` – skrypt uruchomiony na podstawionym `process`): 20.12.0 zatrzymuje,
  **20.19.0 przepuszcza**, 22.11.0 zatrzymuje, 22.12.0 przepuszcza. `engines`: vitest 5.0.3 `^22.12.0 || ^24.0.0 || >=26.0.0`,
  electron 44.5.1 `>= 22.12.0`, @capacitor/cli 8.5.2 `>=22.0.0`.
- Pewność: wysoka co do logiki; średnia co do tego, że 20.19 zgłasza `require_module: true` (z dokumentacji Node).
- Założenia: nie wiem, jaką linię Node 20 ma użytkownik.
- Propozycja poprawki: wymagać zawsze `versionOk` (≥ 22.12), flagę traktować tylko jako dodatkowy warunek; do `node-gate`
  dodać 20.19.0. Ryzyko: żadne (ICTTJ ma ten sam kod – nie ruszać).
- Test, który dziś pada: uruchomienie skryptu z `process.versions.node = '20.19.0'`, `features.require_module = true` →
  oczekiwany kod 1.
- Widoczne dla użytkownika?: nie (narzędzia dewelopera; `build-windows.cmd` nie zależy od systemowego Node).

### C-6 · minor · Utwardzenie łańcucha dostaw CI: akcje przypięte do tagów, brak `permissions:` całego workflow, token zapisu w `.git/config` jobów wydania
- Gdzie: wszystkie `uses:` w `ci.yml` (`actions/checkout@v5`, `setup-node@v5`, `upload-artifact@v4`, `download-artifact@v4`);
  brak klucza `permissions:` na poziomie workflow; `ci.yml:543-565` (`verdict`, `contents: write`) i `ci.yml:610-620`
  (`ios-release`) – `actions/checkout@v5` z domyślnym `persist-credentials: true`.
- Stan zweryfikowany: joby bez `permissions:` dostają dziś token tylko do odczytu (log joba 145877324562: „Contents: read,
  Metadata: read, Packages: read”), a joby z zapisem nie uruchamiają `npm ci` ani obcego kodu – ryzyko ogranicza się do
  akcji GitHuba w `verdict` / `ios-release`.
- Scenariusz: przestawiony tag akcji użytej w `verdict` (np. `download-artifact@v4`) podmienia `release/*.exe` przed
  `gh release create`; `SHA256SUMS.txt` liczone w tym samym jobie potwierdza podmieniony plik → aplikacje na komputerach
  same się na niego aktualizują. Mało prawdopodobne (akcje GitHuba), ale skutek – wszystkie instalacje.
  Drugi wektor: zmiana domyślnego tokena repozytorium na „read and write” od razu daje zapis jobom z `npm ci`
  (skrypty instalacyjne esbuild, electron-winstaller).
- Dowód: kod + log uprawnień; RD ma to samo (tagi), więc to nie regres.
- Pewność: średnia (ryzyko hipotetyczne, stan dzisiejszy sprawdzony).
- Propozycja poprawki: na górze `permissions: contents: read`; w `verdict` i `ios-release` `persist-credentials: false`
  (gh i tak bierze `GH_TOKEN`); akcje przypięte do SHA z komentarzem wersji (+ Dependabot dla `github-actions`, gdyby
  ich przybywało); asercja w `ci-shape`. Koszt S, ryzyko – utrzymanie SHA.
- Test, który dziś pada: `expect(ci).toMatch(/^permissions:\n {2}contents: read\n/m)` i każdy `uses:` pasuje do `@[0-9a-f]{40}`.
- Widoczne dla użytkownika?: nie.

### C-7 · nit · `package-lock.json` ma wersję 1.17.0, `package.json` 1.24.0
- Gdzie: `package-lock.json` – `version` i `packages[""].version` = `1.17.0`; `package.json:4` = `1.24.0`.
- Scenariusz: wersje podbijane ręcznie w `package.json`; `npm ci` tego nie sprawdza (bez skutku dla buildu), ale pierwszy
  `npm install` w dowolnym PR zmieni lockfile „przy okazji”, a przegląd wersji (package.json ↔ CHANGELOG ↔ iOS ↔ AltStore)
  ma jedno źródło więcej, które kłamie.
- Dowód: `node -p "require('./package-lock.json').version"` → 1.17.0. Pewność: wysoka.
- Propozycja: przy najbliższym podbiciu `npm version <x> --no-git-tag-version` albo `npm install --package-lock-only`.
- Widoczne dla użytkownika?: nie.

### C-8 · nit · `.gitignore` nie obejmuje `.env*`, `.claude/settings.local.json`, `build/`, `coverage/`
- Gdzie: `.gitignore:1-14`. `git check-ignore`: `.env`, `.env.local`, `.claude/settings.local.json`, `build/ios/…`,
  `coverage/…` – NOT ignored.
- Scenariusz: Vite telefonu czyta `.env*` z `root` (`src/mobile`, `vite.mobile.config.mts:45`) – lokalny
  `src/mobile/.env.local` z `VITE_FI_CLIENT_ID` (zamiast zmiennej repozytorium) albo osobiste ustawienia Claude Code
  wpadną do `git add -A`. Identyfikator klienta Azure nie jest sekretem – stąd nit.
- Propozycja: dopisać wzorce. Widoczne: nie.

### C-9 · nit · electron-builder pakuje całe `out/**`, także lokalnie zbudowany telefon `out/mobile`
- Gdzie: `electron-builder.cjs:20`; electron-vite czyści tylko własne katalogi (`out/renderer` itd. –
  `node_modules/electron-vite/dist/chunks/lib-q6ns0vZr.js:516-537`), `out/mobile` zostaje.
- Scenariusz: lokalnie `npm run test:e2e:mobile` (build w trybie `e2e`, CSP z `127.0.0.1`) → potem `build-windows.cmd` →
  `app.asar` zawiera martwą kopię aplikacji telefonu. W CI czysto (Windows nie buduje telefonu). Pewność: średnia.
- Propozycja: `files: ['out/main/**', 'out/preload/**', 'out/renderer/**', 'package.json', '!**/*.map']`. Widoczne: nie.

## Zalecenia (nie-błędy)
- **AltStore: pole `sha256` w wersji** (RD `altstore-source.mjs` je ma) – AltStore sprawdzi pobrany `.ipa`. S.
- **Strefa czasu w CI:** wszystkie joby biegną w UTC; użytkownik jest w Europe/Warsaw. Jeden przebieg testów jednostkowych
  z `TZ=Europe/Warsaw` (np. noga Node 24 albo `windows-tests` z `tzutil /s "Central European Standard Time"` i `pl-PL` –
  jak RD `windows-e2e`) złapie pomyłki „data UTC zamiast lokalnej” w testach z ustalonym zegarem. S.
- **Werdykt:** dopisać `windows-smoke` i `ios-sim` do listy „nigdy pominięte” w `ci-verdict.mjs` (dziś chroni je tylko
  kształt `if:` pilnowany przez `ci-shape`). S.
- **`ci-shape.test.ts`:** zakaz `continue-on-error` poza wgrywaniem artefaktów, `forbidOnly` (C-1), `permissions` (C-6),
  `pull_request_target` nieobecne. S.
- **`allowScripts` w `package.json:79-83`** – dodane w commicie audytu 3273414 bez decyzji T; nie ustaliłem, czy npm 11
  (Node 24.21) w ogóle czyta to pole. Jeśli nie – to martwa konfiguracja dająca złudzenie ochrony; sprawdzić albo usunąć. S.
- **iOS 16 w CI nie biegnie nigdzie:** WebKit Playwrighta i najnowszy symulator to iOS 18+, więc jedyną ochroną minimum
  16.0 jest statyczny `check-code` (C-3). Rozważyć symulator ze starszym środowiskiem, jeśli obraz runnera je ma. M.
- **Czas CI:** PR – ścieżka krytyczna ok. 7,7 min (bieg 47584824902: `ios-sim` 7,4 min i Windows build+smoke 7,4 min),
  zgodnie z celem T566. Drobne zyski: pamięć podręczna binarki Electrona i przeglądarek Playwrighta, `.tools` Node
  w `windows-build` (pobierany z nodejs.org przy każdym biegu). S.
- **`ios-release`:** notatki AltStore bez `--since` (w wydaniu są wersje niewydane osobno, w AltStore nie); krok bez
  `shell: bash` (bez `pipefail` w `gh … | grep`). Nit.

## Sprawdzone i w porządku
- Brak `pull_request_target`; w `run:` żadnego `${{ github.event.* }}` (tylko `matrix.shard`, `github.run_number`;
  `default_branch` przez `env:`). Sekretów workflow nie używa; PR z forka nie publikuje (publikacja tylko `push` na `main`).
- `same-tree` ufa tylko artefaktom biegów z gałęzi tego repozytorium, z ochroną `workflow_run != null` (lepiej niż RD);
  błąd `gh` = pełne testy. `tested-tree` tylko po `success()` wszystkich jobów, tylko w PR.
- Werdykt: `always()`, porażka / anulowanie / pominięcie oceniane przez `ci-verdict.mjs` (buildy nigdy pominięte, brak
  buildu w `needs` wykryty); publikacja i artefakt PR tylko po `success() && !cancelled()`; `ci-shape` pilnuje równości
  `needs` z listą jobów. `continue-on-error` tylko przy wgrywaniu artefaktów; `if: always()` tylko w werdykcie, dzienniku
  niestabilnych testów i zrzutach symulatora.
- Ponowienia tylko na Windows (`retries: 1`), niestabilne logowane (`flaky.mjs`); w 2 ostatnich zielonych biegach brak
  ostrzeżeń. Linux i telefon bez ponowień. Test aktualizacji pomijający się bez wersji N+1 ma krok sprawdzający pliki
  i wersję przed sobą (`ci.yml:339-345`).
- `xcodebuild … | tail` tylko z `shell: bash` (pipefail) i `test -x …/App.app/App` – sprawdzone też atrapą w `ci-shape`.
- Wersje spójne: `package.json` 1.24.0 = pierwsza sekcja `CHANGELOG.md` (`release-notes.mjs` OK) = `MARKETING_VERSION` `.ipa`
  (z `package.json`, `ci.yml:411-414`) = wersja w `altstore.json` = `__APP_VERSION__` telefonu; `CFBundleVersion` =
  `run_number`; `minOSVersion` 16.0 = cel wdrożenia 16.0 = `Package.swift` `.v16`. Release nie używa `debug.xcconfig`
  (`CAPACITOR_DEBUG` tylko w Debug); brak wyjątków ATS; brak zespołu / profilu podpisu w repo.
- Zależności: wszystkie w `devDependencies`; skrypty instalacyjne tylko esbuild (×2), electron-winstaller, fsevents;
  `npmRebuild: false`, brak modułów natywnych; `npm ci` z lockfile wszędzie; Node przypięty w `.node-version`;
  `build-win.ps1` sprawdza SHA-256 pobranego Node.
- Repozytorium: skan `git ls-files` – brak tokenów, kluczy, plików danych poza `tests/fixtures` (numery kont, GUID-y
  i tokeny w testach są syntetyczne); aktualizator odmawia pliku bez sumy (`src/shared/update.ts:204-209`).
- Hook `read-guard` (fail-open, ścieżki Windows) i jego testy; uwaga T563 (uruchomienie poza bashem) – znana.
- `check-context.mjs`, testy CI (`ci-shape`, `ci-verdict`, `flaky`, `check-code`, `read-guard` – 58/58) i
  `check-code --self-test` przechodzą.
