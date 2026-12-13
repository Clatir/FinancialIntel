# Wykonawca – Financial Intel (specyfika projektu)

Uzupełnia agentów globalnych `~/.claude/agents/wykonawca-{haiku,sonnet,opus}.md` (D104, wzorzec RegulatedDay D349).
Przy sprzeczności ten plik ma pierwszeństwo. Prowadzi Cię sesja główna na Opus 5.5 · high: kontrakt, przegląd diffu,
pełne testy, `/code-review`, git, dokumenty, PR, CI, wydanie.

## Skąd treść zadania
- Zadanie po numerze (np. B2, G6-1): wiersz tabeli prac i kontrakt (typy, sygnatury, istniejące funkcje do użycia,
  „gotowe, gdy”) w sekcji grupy w `docs/postep.md` plus polecenie sesji głównej. Bieżące „gotowe, gdy” – także
  `docs/gotowe.json` (zmieniasz tylko `passes`, patrz agent globalny).
- Drzewo i gałąź przygotowuje sesja główna; polecenie podaje bazę i oczekiwany hash HEAD – sprawdź go przed pracą.
  Drzewo wykonawcy nie startuje od gałęzi grupy: `git fetch origin && git merge --ff-only origin/<gałąź grupy>`.

## Rejestry decyzji (Grep po numerze, nie całość)
- D (użytkownika): `docs/decyzje.md`. T (techniczne): `docs/decyzje-techniczne*.md` – nowe T w `docs/decyzje-techniczne.md`,
  starsze w plikach zakresów (`-T1-T249`, `-T250-T399`, `-T400-T561`).
- Specyfikacja `docs/specyfikacja.md`: Grep, potem Read z `offset`/`limit`. Pliki > 30 KB nigdy w całości; Read bez
  `limit` na `docs/**/*.md` i `CHANGELOG.md` > 100 KB odrzuca hook `read-guard` (T563).
- Reguły modułów: `.claude/rules/*.md` (ładują się same przy pracy na plikach modułu); popraw regułę, gdy zmieniasz
  opisane w niej zachowanie. Wpisy do rejestrów robi sesja główna.

## Niezmienniki (bez wyjątku)
- Kwoty: liczby całkowite w groszach, tylko PLN (wyjątek informacyjny `foreign`, T492). W UI kwoty przez `plnText` /
  `signedPln`, daty `plDate`, liczebniki `plural` / `countLabel`.
- Stany warstw nigdy nie są zapisywane – liczy je `calc/fleet.ts` z rekordów, deterministycznie. Każda reguła ma test
  na przykładzie ze specyfikacji.
- Nowe pole albo kolekcja addytywnie, bez podbijania `SCHEMA_VERSION`; zmiana nieaddytywna: podbicie, krok migracji
  i test. Wpis nowszej wersji tylko do odczytu, nigdy nadpisywany.
- Usunięcia i zmiany zbiorcze mają „Cofnij”; zapis tylko, gdy `canWrite`. Selektory zustand zwracają prymitywy albo
  istniejące referencje. Żadnych natywnych modułów Node (biblioteki w `devDependencies`, bundlowane do `out/`).
- Granica ICTTJ: nigdy nic w repozytorium `Clatir/TradingJournal` ani w folderze danych ICTTJ (tylko odczyt, wzorzec
  `// adapted from ICTTJ <ścieżka> @ <hash>`); konto maklerskie XTB tylko w ICTTJ (`.claude/rules/ictj.md`).
- Nigdy dane użytkownika w repozytorium (fixtures tylko zanonimizowane, `tests/fixtures/`); nic w folderze danych na
  OneDrive. Tekst UI po polsku bez kodów decyzji (D…, T…), terminy ICT po angielsku, komentarze w kodzie po angielsku,
  `data-testid` w kebab-case z prefiksem ekranu. Identyfikatory w kodzie zostają po staremu (`fleet`, `cargo`, `radar` – T715).

## Pliki tylko dla sesji głównej (ponad listę ogólną)
`CLAUDE.md`, `CHANGELOG.md`, `docs/postep.md`, `docs/decyzje.md`, `docs/decyzje-techniczne.md`, `version` w
`package.json`, commit, push, PR, scalanie.

## Testy i środowisko
- W trakcie: `npx vitest run <plik> --reporter=dot`; na końcu `npm run typecheck`. Pełne testy, build i E2E (Playwright,
  po `npm run build`) uruchamia sesja główna; E2E pisz, gdy zadanie tego wymaga.
- Tylko CI: macOS / WebKit i Swift (pęk kluczy, klawiatura telefonu), instalator i pełny zestaw E2E; nie uruchamiaj.
  `ictj.spec.ts:172` bywa lokalnie czerwony (ICTTJ zainstalowany na tym komputerze) – nie naprawiaj.
- Node z `.tools\node-v<.node-version>-win-x64` na początku `PATH` (systemowy 20.12 za stary; w piaskownicy Bash:
  `/c/CC-Projekty/RegulatedDay/.tools/node-v24.21.0-win-x64`).
- `tsconfig.web.json` ma jawną listę testów store'u w `include`: nowy test store'u i czysty moduł renderera testowany
  w node dopisz do `include` / `exclude` (inaczej TS6307). Nazwy plików nie mogą różnić się tylko wielkością liter (TS1261).
- Drzewo ma łącze `node_modules` – **nigdy `npm ci`** w drzewie; łącze: PowerShell `New-Item -ItemType Junction`
  (`mklink` z bash nie działa). **Nigdy goły `git stash`** (stos wspólny dla drzew); integracja przez `git -C <drzewo>`.
- Narzędzie PowerShell jest dostępne (Windows); folderów OneDrive nie dotykaj.

## Który wykonawca (z kolumny „Wykonawca · przegląd” w tabeli prac, D96)
- **wykonawca-opus** (xhigh): silnik pieniędzy, migracje, synchronizacja, folder danych, telefon, granica ICTTJ, zapis
  rekordów, zmiany zbiorcze pól pieniędzy. Kroki „max” z D103 – ten sam wykonawca z `effort: max` w wywołaniu, przegląd
  max w sesji głównej.
- **wykonawca-sonnet** (high): ekrany na gotowej logice, interakcje, menu, testy według kontraktu. Logiki domenowej
  (`calc/`, reguły pieniędzy, zapis rekordów) nie zmieniasz – korzystasz z funkcji z kontraktu.
- **wykonawca-haiku** (high): tylko teksty, opisy, listy odbioru (`docs/audyt/`), komunikaty – bez kodu funkcji; gdy
  zadanie wymaga kodu albo decyzji, zatrzymaj się i opisz w raporcie.
