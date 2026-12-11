# Financial Intel – postęp

Stan bieżący, kolejka i komunikat przed najbliższą grupą. Zakończone etapy, ich wpisy i pomiary: do 1.15.4 –
`docs/archiwum/postep-do-1.15.md`, audyt 1.15.4 i grupy po nim – `docs/archiwum/postep-od-1.15.4.md` (Grep po wersji,
grupie albo identyfikatorze). Po wydaniu wpisy grupy przenoś do archiwum – tutaj zostaje stan (≤ 20 KB, sprawdza CI – D103).
Odwołania „`docs/postep.md` „…”” w starszych dokumentach i komentarzach (sekcje do 1.15.1 i audyt) prowadzą do archiwum.

**Stan (11.12.2026):** grupa **1.26.0** (wykresy 6a, D119) w PR – wpis niżej; wydana **1.25.0** (PR #89): bez metafor gry i języka ICT, wygląd 6a, tryb jasny i ciemny (D113–D117, T715–T777); wpis grupy – archiwum `postep-od-1.15.4.md` (Grep „Grupa 1 – bez metafor”, „Grupa 2 – wygląd 6a”). Do decyzji użytkownika: układ okna 1024 px (lista Operacji obok edytora ok. 370 px, Sankey skraca nazwy). **Wcześniej (06.12.2026):** wersja w `package.json`: **1.24.5**. Wydane i opisane w archiwum: do 1.24.5 (praca autonomiczna
z 05.12.2026, D108: CI i zasady z RegulatedDay – PR #78, 1.22.0 odporność telefonu, 1.23.0 ekrany iD + iE, 1.24.0
dokowanie z ICTTJ i zapisy w tle, 1.24.1–1.24.5 naprawy po przeglądzie). G6 – bez wersji, wpis i kontrakt niżej. Wpisy starszych grup – archiwum
`postep-od-1.15.4.md` (Grep „Grupa 1.22.0”, „Grupa 1.23.0”, „Grupa 1.24.0”, „CI i zasady z RegulatedDay”). Port na
iPhone'a kompletny (iA–iE). **Do sprawdzenia na prawdziwym iPhonie:** wyszukiwanie `journal.json` ICTTJ na OneDrive,
tabele `YearPlan` / `Payoff`, klawiatura i pęk kluczy (WebKit i Swift sprawdza tylko CI macOS).

## Grupa 1.26.0 – wykresy w stylu 6a (D119, T820–T839) – PR

**Przed grupą.** (1) Użytkownik 11.12: wszystkie wykresy „nieprofesjonalne, jak przeportowane ze starego wyglądu”;
wybrał wariant A „Jedna zieleń” (D119). Wzór: `/mnt/project-files/redesign/wykresy/` – `propozycja-wykresow.md`,
`zrzuty/wykresy-A-*.png`, `html/wykresy-A-*.html`, generator `gen_wykresy.py` (geometria i kolory); obecny stan: `przed/`.
(2) Rozstrzygnięte wg rekomendacji (autonomia): lista zdarzeń pod krzywą majątku znika – kropki nowych szczytów na linii
i podpis największego spadku; bez przełącznika „bez zakupów celów”. (3) Nic do przygotowania. (4) Tabela niżej.
Gałąź `claude/project-thread-sle161` (wymóg środowiska), jedna wersja **1.26.0**, jedno CI.

| Krok | Zakres | Wykonawca · przegląd | T | Czas |
| --- | --- | --- | --- | --- |
| W1 | Tokeny wykresów + prymitywy SVG (`components/chart/`), Majątek: Pulpit (naprawa osi) i Analizy → Struktura, telefon (odczyt palcem) | `wykonawca-sonnet` high · R1 high | T820–T827 | 1,5 h |
| W2 | Prognoza wieloletnia (miesiące, znaczniki zakupów, podpisy końców), Kiedy wydajesz (rampa, telefon – pory dnia), Prognoza zasięgu, Przepływ (kolory) | `wykonawca-sonnet` high · R1 high | T828–T835 | 1,5 h |
| W3 | Testy, `/code-review` high, zrzuty przed/po, CHANGELOG, wersja, PR | sesja główna Opus 5.5 · high | T836–T839 | 1 h |

### Wpis grupy 1.26.0
- **Zrobione:** W1 (`032f594`, Sonnet 5.5 · high) – tokeny i prymitywy `components/chart/`, krzywa majątku i Pulpit na
  SVG, `lightweight-charts` usunięty; W2 (`78b53d2`, Sonnet 5.5 · high) – prognoza wieloletnia miesięcznie z zakupami
  celów (`Forecast.monthsNet`, `purchases` – T828), mapa z rampą i porami dnia (T830), zasięg, kolory Sankeya; sesja
  główna – wersja, CHANGELOG, D119, T820/T828/T830, notatka mapy bez „killzone” (D117), poprawki przeglądu.
- **Testy:** `npm test` 307 plików / 3188 testów; typecheck, build, `check-context`; E2E komputera 181/182 – pada
  `operations-bulk-menu.spec.ts:333` (okno 1100 × 680), tak samo na czystym `main` w tym środowisku (Linux, Node 22) –
  nie od tej grupy: wieczorem (ok. 20–24) baner „Wieczorne dopisanie” spycha ostatni wiersz pod stopkę listy i prawy
  klik trafia w stopkę; test przewija wiersz na środek (T836); E2E telefonu 61 + 9 pominiętych.
- **Przegląd:** R1 high (całość main...HEAD): 7 uwag – important 3 · nit 4; poprawione 5 (hover prognozy po zmianie lat,
  „0 zł” przy ukrytych kwotach, mapa telefonu 44 × 44 – pory w poprzek, dni w dół; kolor zmiany przy ukrytych kwotach),
  na później 2. R2 high (poprawki): 5 uwag – important 1 · nit 3 · pre_existing 1; poprawione wszystkie (noc → 7 kolumn
  ≥ 46 px z przewijaniem, `mapPitch` z testem; hover zerowany po zmianie lat; komentarze, T830; zero bez koloru).
- **Czas:** ok. 1,5 h (wykonawcy ~45 min, reszta sesja główna).
- **Uwagi na później:** znacznik „kupują później/wcześniej” łączy cele z jednego miesiąca (kierunek z pierwszego);
  `purchasesIn` grupuje po nazwie celu zamiast `goalId`; podpis największego spadku bez przesunięcia nad punkt przy dnie
  osi; Przepływ w wąskiej kolumnie (≤ 440 px) nadal przewija się w bok (propozycja: etykiety w dwóch wierszach);
  podpis spadku tylko z datą (przyczyna – najdroższa operacja tygodnia – wymaga nowej logiki).

### Kontrakt W1–W2 (zasady wspólne)
- **Bez lightweight-charts w tych wykresach** (zostaje w `package.json`, jeśli coś jeszcze go używa; inaczej usuń).
  Własne SVG: szerokość z `ResizeObserver` (hook `useChartWidth`), napisy w px – **12 px** komputer, **11 px** telefon,
  nigdy `viewBox` skalujący tekst.
- Kolory tylko z tokenów 6a (`lib/theme.ts` `THEME_TOKENS`, `ChartColors`): seria główna `accent` 2 px + wypełnienie
  `accent` α 0,08; tło porównawcze `muted` 1,5 px; spadek od szczytu – pole `down` α 0,13 między linią a biegnącym
  szczytem + linia szczytu `down` α 0,45; siatka `line` 1 px ciągła; rampa 5 kroków od `selected` do `accent`
  (jasny: #EEF4EF #CFE3D6 #9DC7AE #5E9E7D #1F6B4A; ciemny: #1F2622 #244231 #2F6346 #46905F #6CC497); punkty r 3,5–4 z
  obwódką 2 px w kolorze panelu; znacznik (zakup) `muted` 1,5 px przerywany 6/4. Napisy zawsze `fg` / `muted`, nigdy
  kolor serii. Zmiana trybu (D114) – kolory z `useChartColors()` bez rysowania od nowa nie są już potrzebne (SVG).
- Ukryte kwoty (Ctrl+$): osie i podpisy `•••`, kształt zostaje (jak dziś).
- Najechanie (komputer): pionowa linia + dymek data i kwota; telefon: palec na wykresie (pointer events, `touch-action:
  pan-y`) – odczyt pod wykresem jak dziś (`intel-wealth-readout`).
- Dostępność: `role="img"` + `aria-label`; tabela obok zostaje (Prognoza – tabela lat; Majątek – fakty nad wykresem).
- Zachowaj `data-testid` używane w testach (`intel-wealth-chart`, `bridge-wealth-chart`, `intel-forecast-chart`,
  `intel-forecast-line` + `data-scenario`, `killzone-cell`, `intel-killzones`, `intel-range-*`, Sankey) i atrybuty
  `data-points`, `data-years`; usunięte (`intel-marks`, `data-left-room`, legenda glifów) – testy dostosuj, nie usuwaj
  sprawdzeń treści bez zamiennika.
- Tekst pod wykresem: jedno zdanie; resztę objaśnień do `hint` panelu (`components/Panel.tsx:61`, „?” przy tytule).
- Panel rozwinięty / odłączony (`usePanelFill()`): wykres wypełnia wysokość, napisy nadal w px.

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
