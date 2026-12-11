# Financial Intel – postęp

Stan bieżący, kolejka i komunikat przed najbliższą grupą. Zakończone etapy, ich wpisy i pomiary: do 1.15.4 –
`docs/archiwum/postep-do-1.15.md`, audyt 1.15.4 i grupy po nim – `docs/archiwum/postep-od-1.15.4.md` (Grep po wersji,
grupie albo identyfikatorze). Po wydaniu wpisy grupy przenoś do archiwum – tutaj zostaje stan (≤ 20 KB, sprawdza CI – D103).
Odwołania „`docs/postep.md` „…”” w starszych dokumentach i komentarzach (sekcje do 1.15.1 i audyt) prowadzą do archiwum.

**Stan (11.12.2026):** grupy 1 i 2 (bez metafor gry i ICT, wygląd 6a) jednym ciągiem – wersja 1.25.0, PR do scalenia. **Wcześniej (06.12.2026):** wersja w `package.json`: **1.24.5**. Wydane i opisane w archiwum: do 1.24.5 (praca autonomiczna
z 05.12.2026, D108: CI i zasady z RegulatedDay – PR #78, 1.22.0 odporność telefonu, 1.23.0 ekrany iD + iE, 1.24.0
dokowanie z ICTTJ i zapisy w tle, 1.24.1–1.24.5 naprawy po przeglądzie). G6 – bez wersji, wpis i kontrakt niżej. Wpisy starszych grup – archiwum
`postep-od-1.15.4.md` (Grep „Grupa 1.22.0”, „Grupa 1.23.0”, „Grupa 1.24.0”, „CI i zasady z RegulatedDay”). Port na
iPhone'a kompletny (iA–iE). **Do sprawdzenia na prawdziwym iPhonie:** wyszukiwanie `journal.json` ICTTJ na OneDrive,
tabele `YearPlan` / `Payoff`, klawiatura i pęk kluczy (WebKit i Swift sprawdza tylko CI macOS).

## Grupa 1 – bez metafor gry (1.25.0, D113, T715–T739) – kontrakt

Prośba użytkownika 11.12.2026 (instrukcja wdrożenia 6a, wątek redesignu). Gałąź `claude/project-thread-vgfpx7` (wymóg
środowiska). Sesja główna Opus 5.5 · high; wykonawcy w drzewach od tej gałęzi. Po grupie pauza (D67) – grupa 2
(wygląd 6a, 1.26.0, T740–T769) dopiero na komendę.

**Zasada (T715):** zmieniają się tylko teksty widoczne dla użytkownika (JSX, `title`, `aria-label`, toasty, komunikaty
z `src/shared`, eksport, powiadomienia, pomoc F1, notatki „Co nowego” tylko dla nowej wersji). Identyfikatory, trasy,
`data-testid`, pola rekordów, nazwy plików, komentarze – bez zmian. Stare wpisy `CHANGELOG.md` bez zmian. Testy
(unit i E2E) poprawiane razem z tekstami: przed zmianą tekstu Grep po starym tekście w `tests/`. Odmiana po polsku
(Pulpit – na Pulpicie; bufor – bufora – w buforze; fundusz awaryjny – funduszu awaryjnego).

**Nazwy (D113):**

| Dziś | Po zmianie |
| --- | --- |
| Mostek (na Mostku) | Pulpit (na Pulpicie) |
| Osłony | Bufor płynności, krótko „bufor” (osłony pod minimum → bufor poniżej minimum) |
| Kadłub | Fundusz awaryjny, krótko „fundusz” |
| warstwy (okrętu) | warstwy budżetu; „Warstwy i rozkazy” → „Rezerwy i limity” |
| Energia miesiąca / energia | Budżet miesiąca / budżet |
| Energia dziś | Na dziś (dzienny przydział) |
| Łupy | Nadwyżka miesiąca |
| Ładownia, kontener(y) | Stałe koszty, stała opłata (stałe opłaty) |
| Zbiornik(i ładowni) | Odkładka (odkładki) |
| Linia zanurzenia, masa ładunku | Limit stałych kosztów, udział stałych kosztów |
| Zrzut kontenera | Rezygnacja ze stałej opłaty |
| Asteroida | Opłata okresowa |
| Mapa gwiezdna, układy gwiezdne | Cele |
| Radar (na Radarze) | Nadchodzące (w Nadchodzących), podtytuł „90 dni” |
| Boja (boje) | Pozycja planowana (pozycje planowane) |
| Kurs (na 12 miesięcy), manewr, symulator manewrów | Prognoza, zmiana, symulator zmian |
| Siła floty netto | Rezerwy netto |
| Plan kampanii | Plan roku |
| Bilans paliwa, paliwo | Bilans miesiąca, przychód |
| Silnik (w tekstach) | Budżet |
| Dostawa (dostawy) | Wpływ z XTB (wpływy z XTB) |
| Dokowanie, zadokuj, oddokuj, do zadokowania, zadokowane | Podział wpływu, Podziel, Cofnij podział, Do podziału, podzielone |
| Odprawa | Podsumowanie dnia |
| Raport wachty (wieczorem) | Wieczorne dopisanie |
| Debriefing | Podsumowanie miesiąca |
| Meldunki (meldunek) | Powiadomienia (powiadomienie) |
| Wywiad | Analizy |
| Alarm żółty / czerwony | Ostrzeżenie / Alert |
| Rozkazy | Limity i ostrzeżenia |
| Okręt, klasa okrętu (Zwiadowca…Flagowiec), kapitan, stopnie, seria, misje, osiągnięcia, naruszenia, dziennik wachty | usunąć (B3) |

Zostają: Pensja, Koperty, Zasięg, Firewall, Depozyt, Wyprawa, Podatek, Dług; nazwy pul ICTTJ („Zwrot do masy”,
„Nadwyżki w masie”, „Bieżące” – granica ICTTJ); terminy ICT (opisy w `ICT_GLOSSARY` – bez metafor i bez misji).

**Menu (T716):** Pulpit, Operacje, Import, Plan miesiąca, Stałe koszty, Cele, Nadchodzące, Analizy, Raporty (bez
Dowództwa); skróty Ctrl+1…0 bez zmian, Ctrl+8 wolne. Kolejność i grupowanie jak w 6a (Rezerwy) – grupa 2.

| Krok | Zakres (pliki) | Wykonawca | T |
| --- | --- | --- | --- |
| B1 | lista nazw, D113–D116, T715–T716, ten kontrakt | sesja główna | T715–T716 |
| B2a | teksty `src/shared/**` (bez `calc/game.ts`) i `src/main/**` + ich testy | `wykonawca-sonnet` · high | T717–T719 |
| B2b | teksty renderera: `app/`, `components/`, `lib/`, `store/` (bez `game.ts`), `features/` bridge, month, cargo, dock, operations, import, wizard, quick, evening, household, inbox, history, tags, detach, balances, sensors, palette, screens, layout, setup | `wykonawca-sonnet` · high | T720–T723 |
| B2c | teksty `features/` intel, radar, reports, starmap, sync + `src/mobile/**` | `wykonawca-sonnet` · high | T724–T727 |
| B3 | warstwa gry: `features/command/**`, `store/game.ts`, wpisy `command` (menu, paleta, telefon „Więcej”, trasy), ekrany awansu, dźwięki, naruszenia, klasa okrętu i stopnie na ekranach, `features/settings/**` (rozkazy → „Limity i ostrzeżenia”); zostają ostrzeżenia z D113 | `wykonawca-opus` · xhigh | T728–T735 |
| B4 | spec („Nazwy”, bez „Gra: Dowództwo”, wygląd D116), CLAUDE.md, `.claude/rules/ui.md`, `CHANGELOG.md` 1.25.0, testy E2E po scaleniu | sesja główna | T736–T739 |

Gotowe, gdy: Grep po słowach z lewej kolumny w tekstach UI (`src/renderer`, `src/mobile`, teksty `src/shared`) nie
znajduje metafor (poza identyfikatorami i komentarzami); nowy test `tests/unit/no-game-words.test.ts` (B4) to pilnuje;
typecheck, `npm test`, build, E2E komputera i telefonu zielone.

## Grupa 2 – wygląd 6a (w tym samym ciągu i wydaniu 1.25.0, D114–D116, T740–T769) – kontrakt

Prośba użytkownika 11.12.2026 12:01: obie grupy jednym ciągiem – jeden CI, jeden lokalny instalator .exe (przed
wydaniem na GitHubie), jedna wersja (1.25.0). 12:41: równolegle, ale jakość przed czasem. Wzorzec:
`/mnt/project-files/redesign/6a/` (zrzuty, HTML, `gen6a.py`) i `/mnt/project-files/redesign/instrukcja-wdrozenia-6a.md`
(tokeny, stopnie pisma, wymiary, układ) – źródło prawdy. Dane na mock-upach są przykładowe.

| Krok | Zakres | Wykonawca | T | Zależy od |
| --- | --- | --- | --- | --- |
| W1 | tokeny 6a (jasny / ciemny) w `styles/index.css`, przełącznik „Systemowy / Jasny / Ciemny” (Ustawienia, config komputera), telefon według systemu, Inter 400 / 600 bez JetBrains Mono, kolory na sztywno (wykresy z `applyOptions` przy zmianie trybu), test trybu | `wykonawca-opus` · xhigh | T740–T747 | grupa 1 |
| W2 | skorupa komputera: menu boczne 224 px, pasek górny (tytuł z datą, ‹ miesiąc ›, szukaj z Ctrl K, „Nowa operacja”), stan zapisu, przycisk konta | `wykonawca-sonnet` · high | T748–T751 | W1 |
| W3 | Pulpit, Operacje, Plan miesiąca według zrzutów | `wykonawca-sonnet` · high | T752–T757 | W1 |
| W4 | pozostałe ekrany, okna, paleta, toasty, banery, wykresy – te same tokeny i zasady | `wykonawca-sonnet` · high | T758–T763 | W1 |
| B5 | bez języka ICT: teksty `src/shared`, `ICT_GLOSSARY`, F1, poprawki E2E po nazwach grupy 1, test „bez słów gry i ICT” | `wykonawca-sonnet` · high | T770–T774 | W2 |
| W5 | iPhone: duży tytuł, karty, dolny pasek (Pulpit, Operacje, Plan, Rezerwy → Cele, Więcej), „+” | `wykonawca-opus` · xhigh | T764–T769 | W2–W4 |

**Język ICT też znika (D117, prośba 11.12 13:49):** odpowiedniki w D117 (`docs/decyzje.md`). Krok B5 (`src/shared`,
`ICT_GLOSSARY`, wywołania `ictOf`, F1 `ShortcutsHelp`, testy) – `wykonawca-sonnet`, T770–T774; W3 i W4 zmieniają terminy
ICT w swoich plikach ekranów. „Dziennik zakupów” (wcześniejszy wybór) → „Plan czy impuls”.

**Wynik ciągu (11.12.2026):** B1–B5 i W1–W5 scalone na gałęzi; testy: `npm test` 302 pliki / 3137, E2E komputera
181/181 (po przebudowie z wersją 1.25.0), E2E telefonu 60/60, typecheck, `check-context`, build. Wykonawcy: 3× Sonnet
(B2), Opus xhigh (B3, W1, W5), Sonnet (W2, W3, W4, B5, B4 – spec). Czas faktyczny ok. 4 h.
- **Przegląd:** R1 high (całość main...HEAD): 6 uwag – important 1 · nit 5; poprawione 6 (korekta w kolorze wpływu
  na telefonie i Pulpicie – wspólna mapa `AMOUNT_TONE_CLASS`, test; hooki przed wczesnym `return`; dwie etykiety
  „Plan czy impuls” w konfliktach – test; data w pasku po północy – `useToday`; „jej płatności”; margines wieczornego
  dopisania na telefonie). R2 – poprawki sprawdzone w sesji (testy powiązane i telefon zielone).
- **CI PR #89, runda 1 (T775–T777):** WebKit – styl paska przewijania zabierał 8 px telefonu; Windows (okno 1024 ×
  ~690) – przycisk „Ustaw na tym komputerze” na „Wczytanie”, całe okno przewijane pod menu Operacji, „Kierunek”
  w edytorze ściśnięty do linii. Lokalnie odtworzone w Xvfb 1024 × 690; pełne E2E w tym oknie zielone.
- **Uwagi na później:** w oknie 1024 px z edytorem obok lista Operacji ma ok. 370 px (menu 224 px); Sankey skraca
  „Miesiąc” – układ wąskiego okna do decyzji użytkownika. `tests/audyt/**` (poza CI) ma stare teksty i testidy; nagłówek „Dziennik” w eksporcie
  operacji (T772); na prawdziwym iPhonie: bezpieczne obszary, tryb ciemny według systemu, przyklejone nagłówki.

Zasady: `data-testid` i teksty bez zmian (poza D113 / D117); nazwy klas Tailwinda zostają (zmieniają się wartości); bez cieni,
gradientów, wersalików, emoji; fokus 2 px akcentem; animacje 120–160 ms z `prefers-reduced-motion`; kontrast tekstu
≥ 4,5 : 1 (`antislop-human/contrast-check.py`). Zrzuty Playwright 1280×900 i 390×844, oba tryby, obok zrzutów 6a.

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
