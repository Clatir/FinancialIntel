# Financial Intel – postęp

Stan bieżący, kolejka i komunikat przed najbliższą grupą. Zakończone etapy, ich wpisy i pomiary: do 1.15.4 –
`docs/archiwum/postep-do-1.15.md`, audyt 1.15.4 i grupy po nim – `docs/archiwum/postep-od-1.15.4.md` (Grep po wersji,
grupie albo identyfikatorze). Po wydaniu wpisy grupy przenoś do archiwum – tutaj zostaje stan (≤ 20 KB, sprawdza CI – D103).
Odwołania „`docs/postep.md` „…”” w starszych dokumentach i komentarzach (sekcje do 1.15.1 i audyt) prowadzą do archiwum.

**Stan (11.12.2026):** w toku grupa **1.26.0** – import ze zrzutu ekranu (niżej). Wydana **1.25.0** (PR #89): bez metafor gry i języka ICT, wygląd 6a, tryb jasny i ciemny (D113–D117, T715–T777); wpis grupy – archiwum `postep-od-1.15.4.md` (Grep „Grupa 1 – bez metafor”, „Grupa 2 – wygląd 6a”). Do decyzji użytkownika: układ okna 1024 px (lista Operacji obok edytora ok. 370 px, Sankey skraca nazwy). **Wcześniej (06.12.2026):** wersja w `package.json`: **1.24.5**. Wydane i opisane w archiwum: do 1.24.5 (praca autonomiczna
z 05.12.2026, D108: CI i zasady z RegulatedDay – PR #78, 1.22.0 odporność telefonu, 1.23.0 ekrany iD + iE, 1.24.0
dokowanie z ICTTJ i zapisy w tle, 1.24.1–1.24.5 naprawy po przeglądzie). G6 – bez wersji, wpis i kontrakt niżej. Wpisy starszych grup – archiwum
`postep-od-1.15.4.md` (Grep „Grupa 1.22.0”, „Grupa 1.23.0”, „Grupa 1.24.0”, „CI i zasady z RegulatedDay”). Port na
iPhone'a kompletny (iA–iE). **Do sprawdzenia na prawdziwym iPhonie:** wyszukiwanie `journal.json` ICTTJ na OneDrive,
tabele `YearPlan` / `Payoff`, klawiatura i pęk kluczy (WebKit i Swift sprawdza tylko CI macOS).

## Grupa 1.26.0 – import ze zrzutu ekranu (D118, T778–T819) – PR, CI

**Przed grupą (11.12.2026):** prośba użytkownika (zrzuty XTB i mBanku) – rozstrzygnięcia według rekomendacji (D118).
Technika: Tesseract.js 7 (WebAssembly) w oknie, słownik `pol` 4.0.0_best_int; próba na zrzutach użytkownika (poza
repo): bez obróbki „Goose”, „-26500PLN”; po obróbce (szarość, odwrócenie ciemnego tła, ×3, wymazanie kresek) – wszystkie
wiersze bezbłędnie, kreska przekreślenia jako jeden wiersz pikseli długości kwoty. Gałąź `claude/project-thread-64hawq`
(wymóg środowiska), jedno CI, wersja 1.26.0. Zrzuty użytkownika nie trafiają do repo – fikstury są syntetyczne.

| Krok | Zakres | Wykonawca | T |
| --- | --- | --- | --- |
| Z1 | Rdzeń w `src/shared/import/screen/` (obróbka obrazu, kreski, układ wierszy XTB / mBank / inny, plik `zrzut`) + format `zrzut` w planie importu | `wykonawca-opus` · xhigh | T778–T787 |
| Z2 | Rozpoznawanie w oknie (Tesseract, pliki w `out/`, CSP), fikstury syntetyczne PNG, test w node na prawdziwym Tesseract | `wykonawca-opus` · high | T788–T793 |
| Z3 | Komputer: wejście w Imporcie (przycisk, wklejenie, upuszczenie obrazu), „Sprawdź odczytane operacje”, przejście do podglądu, E2E | `wykonawca-sonnet` · high | T797–T799 (T794–T796: poprawki po połączeniu Z1 + Z2) |
| Z4 | iPhone: „Więcej” → „Dodaj ze zrzutu ekranu”, zapis jak import bez kopii przed importem, E2E telefonu | `wykonawca-opus` · xhigh | T800–T809 |

**Kontrakt (wspólne typy – `src/shared/import/screen/types.ts`):** `Raster { width; height; data: Uint8ClampedArray }`
(RGBA); `OcrWord { text; confidence (0–100); x0; y0; x1; y1 }`, `OcrLine { words }` – współrzędne obrazu
przygotowanego; `Stroke { y; x0; x1; thickness }` – w tych samych współrzędnych; `ScreenSource = 'xtb' | 'mbank' | 'inny'`;
`ScreenRow { date: string | null; time: string | null; name; amount: number | null (grosze ze znakiem); category;
cancelled; doubt: 'amount' | 'date' | 'name' | null; text (wiersz z OCR) }`; `ScreenRead { source; rows }`.
- Z1 `pixels.ts`: `prepare(r: Raster): { image: Raster; strokes: Stroke[]; scale }` – tło = mediana jasności, tusz =
  |jasność − tło|, ciemne tło odwrócone (czarny tekst na białym), kreski: poziomy ciąg tuszu ≥ 1,5 × wysokość tekstu,
  grubość ≤ 3 px, nad i pod pustko, < 40 % szerokości obrazu (linie oddzielające) – wymazane przed OCR; powiększenie, aby
  wysokość tekstu ≈ 30–40 px (×1…×4, najwyżej 16 Mpx). `layout.ts`: `readScreen(lines, strokes, today): ScreenRead` – komórki
  wiersza po przerwach w osi x; data (`d.mm.rrrr`, `rrrr-mm-dd`, „20 listopada[, 14:03]”, „dzisiaj”, „wczoraj”, nagłówek
  dnia XTB nad wierszami), rok według D118 (4); kwota – ostatnia kwota wiersza (`-24.99 PLN`, `-265,00 PLN`, `1 050,00 zł`,
  poprawki OCR: O→0, `PŁN`→PLN, półpauza = minus; kwota bez separatora groszy → `doubt: 'amount'`); bez znaku = wpływ;
  śmieci ikon i „Szczegóły”, „v”, „|”, „>” poza nazwą; kategoria mBanku (komórka „X - Y” przed kwotą) w `category`;
  `cancelled` – kreska przecina słowo kwoty w 25–85 % jego wysokości i pokrywa ≥ 50 % szerokości. `file.ts`:
  `screenFile(rows): MbankFile` (`format: 'zrzut'`, `counterparty` = `description` = nazwa, bez numeru rachunku).
- Z1 format `zrzut`: `MbankFile.format` + `'zrzut'`, `KeyKind` + `'scr'` (`scr:` w `keyKindOf`, `keyKindOfFile`),
  `byMeasure` jak CSV (ten sam format też miarą – nazwy z OCR się różnią), `formatOfBanks`, `bank.source` nie zapisywany
  (jak CSV – `reconcile.ts:1690`), `fileKeys` usuniętych (`reconcile.ts:677`), `duplicates.ts`, `deleted.ts`, `inbox.ts`
  (`cameWith`), `analyze.ts` – żądanie z gotowym plikiem (`parsed: MbankFile`, bez bajtów). **Klucze mBanku i CSV bez
  zmian** (`import-g4-keys.test.ts` przechodzi bez zapisu od nowa). Testy: dwa razy ten sam zrzut → znane; zrzut, potem
  lista operacji mBanku z tymi wierszami → znane (drugi format), zero nowych; odwrotnie; dwa identyczne wiersze jednego
  dnia → dwie operacje, ponownie → obie znane; nazwa z OCR „Googie” zamiast „Google” → znana.
- Z2 `src/renderer/lib/ocr/`: `recognizeImage(blob, onProgress?): Promise<{ lines; strokes; width; height; scale }>`
  (createImageBitmap → canvas → `prepare` → Tesseract z `blocks`); jeden pracownik leniwie, zamykany po 60 s bezczynności;
  pliki (pracownik, rdzeń simd-lstm i lstm, `pol.traineddata.gz`) kopiowane do `out/renderer/ocr/` i `out/mobile/ocr/`
  pod stałymi nazwami, nic z sieci; CSP obu buildów: `'wasm-unsafe-eval'`, bez `blob:` gdy się da (`workerBlobURL:
  false`). Zależności dokładnie przypięte w `devDependencies`. Fikstury: `tests/fixtures/zrzuty/` – PNG wygenerowane
  skryptem z HTML (ciemna lista z nagłówkami dni i przekreślonymi kwotami, jasna lista z kategoriami; zmyślone nazwy i
  kwoty) + oczekiwane wiersze JSON; test w node na prawdziwym Tesseract (pngjs tylko w testach).
- Z3: `FilePanel` – „Zrzut ekranu…”, wklejenie obrazu na stronie Importu, upuszczony obraz → rozpoznanie (pasek
  postępu), panel „Sprawdź odczytane operacje”: serwis i liczba, miniatura, konto (D118 (5)), wiersze z polami data /
  nazwa / kwota i „bierz”, oznaczenia „Anulowana – kwota przekreślona”, „Sprawdź kwotę / datę”; „Wczytaj do podglądu (N)”
  → zwykła sesja importu z plikiem `zrzut` (`FORMAT_TEXT`: „Zrzut ekranu”). Wygląd 6a, antislop.
- Z4: telefon – ten sam panel w `CompactContext`, „Dodaj N operacji” = plan + `runImport` z propozycjami reguł,
  `importBackup` pomijany na telefonie (pcOnly), „Cofnij” przez paczkę importu; checklista UX telefonu (`telefon-ekrany.md`).

### Wpis grupy 1.26.0 (11.12.2026)
- Zrobione Z1–Z4 według kontraktu (wykonawcy Opus xhigh / high, Sonnet high, drzewa `/home/claude/wt/z*`) + T794–T796
  w sesji głównej po połączeniu z prawdziwym Tesseractem (kreski tylko przez tekst, wysokość tekstu wierszami, daty bez
  kropek, ikona przed nazwą, lista telefonu). Zrzuty użytkownika (poza repo) czytane bezbłędnie: XTB 4 wiersze – wszystkie
  przekreślone, mBank 2 wiersze z kategoriami. Fikstury syntetyczne: `xtb-ciemny` (lista telefonu), `xtb-szeroki` (lista
  komputera), `mbank-jasny`.
- Testy: `npm test` 312 plików / ok. 3250 testów zielone; typecheck, build, `build:mobile`; E2E komputera 185/186
  (`operations-bulk-menu.spec.ts:333` „okno 1100 × 680” pada lokalnie także na `main` – środowisko, CI rozstrzygnie);
  E2E telefonu 62/62 (Z4) i `zrzut.spec.ts` po poprawkach. Czas faktyczny ok. 3 h (z przeglądami).
- **Przegląd:** R1 xhigh (całość `main...HEAD`): 13 – important 6 · nit 7; poprawione 12 (T810–T815), na później 1. R2 xhigh
  (poprawki R1): 10 – important 3 · nit 6 · pre_existing 1; poprawione 9 (T816–T819), na później 1. R3 high (poprawki
  R2): 5 – important 2 · nit 3; poprawione 2 z testami (sam wiersz „To inna operacja” z wpisem ręcznym dodawany na
  telefonie; pierwszy i ostatni dzień zrzutu tylko z wierszy wziętych), na później 3.
- **Uwagi na później:** `formatsOf` w `Summary` / `MatchesPanel` liczone przy każdej zmianie operacji (wydajność); wiersz
  zrzutu dopasowany do usuniętej operacji z innego zrzutu bez wątpliwości T810 (pre_existing); `syncPicks` zastępuje całe
  `restoreDeleted` (dziś na telefonie nic innego go nie ustawia); tekst telefonu `maybeMerged` nie odróżnia strony
  przelewu (F10); `readDay` – zmieniona data operacji ze zrzutu zamienia „znane” w „do sprawdzenia” przy ponownym
  zrzucie; zrzut jednej operacji ponownie → „do sprawdzenia” (T816, kompromis); `importsMark` nie widzi importu zrzutu
  z innego komputera (T813). **Do sprawdzenia na prawdziwym iPhonie:** pracownik Tesseracta z `capacitor://`, pamięć,
  wybór zdjęcia (HEIC).

## Przegląd całości po 1.24.0 (06.12.2026) – bez wersji, bez zmian w kodzie

- Wieloagentowy przegląd komputera i telefonu (16 recenzentów, 6 weryfikatorów, nadzór Fable): **`docs/przeglad-1.24.0.md`**
  (priorytety, pytania z rekomendacją, podział napraw G1–G6, założenia), szczegóły w `docs/przeglad-1.24.0/`.
- Wynik po weryfikacji: critical 1 (U-1 – Enter na telefonie zapisuje ukryty szkic szybkiego wpisu), high 3 (E3-1 kurs
  gubi boje wpływów, E2-1 cofnięcie „Rozliczenia od” gubi dług domownika, U-2 „»” w Planie kampanii na telefonie), medium 23.
- **Następny krok:** G6 (CI, bezpieczeństwo, dokumenty); po nim sprawy dla użytkownika – Z-2, Q13, Q14.

## Naprawy po przeglądzie 1.24.0 (06.12.2026, D108, D112) – kolejka

Orkiestrator Opus 5.5 · high (sesja główna), wykonawcy z `.claude/agents/`, gałąź `claude/project-thread-n04q2i`
(wymóg środowiska), PR na grupę. Numery z góry: wersje i T – G1 **1.24.1** T620–T629 · G2 **1.24.2** T630–T649 ·
G3 **1.24.3** T650–T664 · G4 **1.24.4** T665–T679 · G5 **1.24.5** T680–T699 · G6 (z G5 albo bez wersji) T700–T714.
Do użytkownika na koniec: Z-2 i Q14 (skrypt na prawdziwym OneDrive, folder ICTTJ na iPhonie), Q13 (decyzje T z 05–06.12).

Wpisy i kontrakty G1–G5 (1.24.1–1.24.5 – wydane): `docs/archiwum/postep-od-1.15.4.md`.

### Grupa G6 – CI, bezpieczeństwo, dokumenty (bez wersji; C-1, C-2, C-5, C-6, M-1, M-7, R2-4, Z-4…Z-7; T700–T712)

- Zakres: kontrakt niżej. Wykonawcy Opus 5.5 · high / xhigh i Sonnet 5.5 · high w 3 drzewach, poprawki R1 i R2 u tych
  samych wykonawców, R3 w sesji głównej. Bez wersji – wydanie z następną grupą; CHANGELOG bez sekcji (zmiany CI, Kosz
  i granice okien opisze następna wersja).
- Testy: `npm test`, typecheck, `check-context`, build, E2E komputera i telefonu (Chromium) – zielone na g6 przed
  przeniesieniem na poprawki CI G5. Dodatkowo: niestabilny test menu PPM (`u5-fields.spec.ts:101`, PR #86 i #87) –
  ruch wskaźnika ponawiany, aż kategoria ma fokus.
- **Przegląd:** R1 xhigh (całość G6): 10 uwag – important 1 · reszta nit / pre_existing; poprawione wszystkie istotne
  (Kosz po zapisie konfliktu, granica okien bez cichych zamknięć, `check-node` z wyłączonym `require(esm)`, Entra). R2 xhigh
  (poprawki R1): 11 uwag – important 4; poprawione (wersja kopii zostaje w historii przy odmowie Kosza, granica porzuca
  kolejkę bez pętli, edytor scalania zamyka się). R3 (poprawki R2, sesja główna): 1 – porzucone „Zmienić operację?” wraca
  przy zmianie ekranu (`resetKey`), poprawione z testem.
- **Uwagi na później:** stałe źródło AltStore pod jednym adresem (RD T4345) – opcjonalne, czeka na użytkownika.

### G6 – CI, bezpieczeństwo, dokumenty (bez wersji) – kontrakt

Opisy: `docs/przeglad-1.24.0/obszary/{C,M,R2,Z}.md`. Drzewa od gałęzi G5; PR bez nowej wersji (T531: CI na PR).

| Krok | Zakres | Wykonawca | T |
| --- | --- | --- | --- |
| G6-1 | C-1 (`forbidOnly` i pusty shard = błąd we wszystkich konfiguracjach Playwright), C-2 (wydanie: szkic po przerwanym `gh release create`, `.ipa` do wydania tego samego commita, źródło AltStore – wzór RD T4840, T4346, T4345), C-5 (`check-node` ≥ 22), C-6 (akcje przypięte do SHA, `permissions:` workflow, bez tokenu zapisu w `.git/config` jobów wydania) | `wykonawca-opus` · high | T700–T704 |
| G6-2 | M-1 (kanały historii – `kind` z listy dozwolonych / zod), M-7 (`trash()` bez Kosza – komunikat zgodny z prawdą), R2-4 (`ErrorBoundary` obejmuje globalne okna) | `wykonawca-opus` · xhigh | T705–T709 |
| G6-3 | Z-4 (CLAUDE.md „Etapy”, `docs/plan.md`, stan), Z-5 (reguły sprzeczne z kodem), Z-6 (`docs/specyfikacja.md`), Z-7 (`docs/iphone.md` – Entra bez „przepływów klienta publicznego”) | `wykonawca-sonnet` · high | T710–T714 |

## Otwarte
- **Odbiór zbiorczy 1.15.5–1.19.1:** maszyna wirtualna przez Cowork (48 punktów, `docs/audyt/maszyna.md`, wynik →
  `docs/audyt/raport/maszyna.md`) i sesje „Ty” (`docs/audyt/ty.md`); opisy punktów w `docs/audyt/punkty/`. Warianty
  „do potwierdzenia” z ciągów zaakceptowane 05.11.2026 – tabela w archiwum (Grep „Do potwierdzenia”).
- **Rzeczy otwarte z grup** (archiwum, punkty „Otwarte” N1–R2): pomiar Workera w maszynie (IM.55).
- **Testy tylko lokalnie czerwone (15.11, CI zielone):** `ictj.spec.ts:172` (ICTTJ zainstalowany na tym komputerze).
- **Node lokalnie:** systemowy 20.12 jest za stary (`check-node.mjs`) – na początek `PATH` folder
  `.tools\node-v24.21.0-win-x64` (łącze do `RegulatedDay\.tools`; Bash w piaskownicy przez łącze nie czyta – wtedy
  `/c/CC-Projekty/RegulatedDay/.tools/node-v24.21.0-win-x64`).
- **iPhone iD / iE** – wydane w 1.23.0 i 1.24.0 (D108, D109); uwagi na później – wpisy grup w archiwum.
- Odrzucone (D88): F32, F38, F39, F41, F43.

## Oszczędzanie tokenów 2 (D107, 30.11.2026) – bez wersji, bez CHANGELOG
Jakość ma pierwszeństwo: testy, CI, przeglądy (rundy, poziomy, progi), modele i kod aplikacji bez zmian.

| # | Krok | Zakres | Model · thinking | Czas | Stan |
| --- | --- | --- | --- | --- | --- |
| 1 | Rejestr T w plikach zakresów + sprawdzanie numerów (T562) | `docs/decyzje-techniczne*.md`, `check-context.mjs` | Opus 5.5 · high | 15 min | ✅ 30.11 |
| 2 | Hook `read-guard` + test (T563) | `.claude/hooks/`, `settings.json`, `tests/unit/read-guard.test.ts` | Opus 5.5 · high | 15 min | ✅ 30.11 |
| 3–5 | Skill `etap` raz na sesję, `npm ci` z flagami (T564), pomiar przeglądów (T565), D107 | CLAUDE.md, skill, agenci, reguły, `docs/pomiar-przegladow.md` | Opus 5.5 · high (dane: Haiku) | 15 min | ✅ 30.11 |
| 6 | `check-context`, testy, `/code-review` medium, PR, CI, scalenie | zamknięcie | Opus 5.5 · high | 15 min + CI | ✅ 30.11 (PR, CI) |

- Rejestr: T1–T249 145 KB, T250–T399 175 KB, T400–T561 146 KB, bieżący 3 KB (był 464 KB). Treść bez zmian (porównanie
  wierszy przed i po); kolizja T525 / T526 (1.19.0 `T524–T526` i D103) jako jawny wyjątek. Mutacje `check-context`
  (numer w dwóch plikach, poza zakresem, dwa razy w jednym, w bieżącym poniżej T562) – wszystkie odrzucone.
- Testy: typecheck, `npm test` 232 pliki / 2314 testów (w tym `read-guard.test.ts`, 12); E2E nie uruchamiane – bez zmian
  w `src/` i `tests/e2e` (CI uruchamia je na PR). Czas faktyczny ok. 1 h.
- **Przegląd:** R1 medium, całość `main...HEAD`: 3 uwagi – nit 3; poprawiona 1 (`KNOWN_TWICE` dopuszczał dowolnie wiele
  powtórzeń, teraz najwyżej dwa – mutacja z trzecim T526 odrzucona), 1 (wiersz w `pomiar-przegladow.md`) przy
  zamknięciu, na później 1. R2 – poprawka 4 linii sprawdzona w sesji, bez uwag.
- **Uwagi na później:** na Windows sprawdzić, że hook działa (Read całego `CHANGELOG.md` odrzucony) – jeśli Claude Code
  uruchamia hooki poza bashem, `$CLAUDE_PROJECT_DIR` się nie rozwinie i hook po cichu przepuszcza (fail-open).

## Oszczędzanie tokenów (D103, 08.11.2026) – bez wersji, bez CHANGELOG
- Po audycie zużycia tokenów: zasady przeglądów, thinking i kontekstu (D103, zmienia D96 cz. 1) – w CLAUDE.md i skillu
  `etap`. Technicznie (T525–T530): rejestr T w `docs/decyzje-techniczne.md`, CLAUDE.md 13,3 → ok. 7 KB (wiedza do
  `.claude/rules/`, nowy `dane.md`), ten plik 49 → poniżej 20 KB, zamknięte przeglądy do `docs/archiwum/`, długie linie
  złamane, ciche reportery testów lokalnie, blokady czytania wyników buildów i testów.

**Lekcje z ciągu:** równolegle najwyżej 4–5 podagentów (więcej – zbyt wolne E2E i niestabilności); jeden przegląd xhigh
całości + jeden high na poprawkach, dalej tylko przy poważnych uwagach; numery T przydzielaj podagentom z góry.

## Zasady prowadzenia (prośba użytkownika 16.10.2026 – D67)
- Po każdym kroku (etapie albo grupie) zaktualizowana tabela: model i thinking z górką, szacowany czas pracy Claude'a.
- Bez komendy użytkownika nie zaczynam kolejnego etapu ani grupy. Wyjątek: ciąg N1–R2 – komenda z 04.11.2026 obejmuje
  wszystkie grupy, bez pauz między nimi (D101).
- Etapy, które mogą iść jednym ciągiem, są zgrupowane: w grupie bez pauzy między etapami (każdy etap i tak kończy się
  testami, `/code-review` high, commitem i wpisem tutaj), jeden PR i jedno wydanie na grupę, potem pauza.
- Wpis etapu: zakres, decyzje (D… / T…), testy, czas faktyczny, rzeczy otwarte – zwięźle; mapa kodu nie jest
  potrzebna (kod przeszukuje się Grepem).

## Kolejka prac

Czas = praca Claude Code w sesji, bez testowania przez użytkownika i bez czekania na CI. Ukończone grupy z czasami:
archiwa dziennika (sekcje „Kolejka prac”). Planowane grupy:

| Grupa | Etapy | Model | Thinking | Czas Claude'a | Wydanie | Co potrzebne przed startem | Stan |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **1.21.3-ci** | CI i zasady z RegulatedDay (D111, T566–T569) – bez wersji | Opus 5.5 | xhigh | 0,5 h | – | – | ✅ PR #78 |
| **1.22.0** | Odporność telefonu (D110, T570–T576) + klawiatura, rozmiar tekstu, pęk kluczy (T577–T579) | Opus 5.5 | xhigh | 2 h | 1.22.0 | – | ✅ PR #79 |
| **1.23.0** | iD + iE ekrany: Ładownia, Mapa gwiezdna (T580–T584), Dowództwo, Wywiad, Ustawienia, bez kreatora (T590–T595) | Sonnet 5.5 | high | 1,5 h | 1.23.0 | – | ✅ PR #80 |
| **1.24.0** | Dokowanie z ICTTJ (IP15, D109) i zapisy w tle (IP24) + przegląd całości telefonu (D110) | Opus 5.5 | max / xhigh | 1,5 h | 1.24.0 | – | ✅ PR #81 |
