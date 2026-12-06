# Financial Intel – postęp

Stan bieżący, kolejka i komunikat przed najbliższą grupą. Zakończone etapy, ich wpisy i pomiary: do 1.15.4 –
`docs/archiwum/postep-do-1.15.md`, audyt 1.15.4 i grupy po nim – `docs/archiwum/postep-od-1.15.4.md` (Grep po wersji,
grupie albo identyfikatorze). Po wydaniu wpisy grupy przenoś do archiwum – tutaj zostaje stan (≤ 20 KB, sprawdza CI – D103).
Odwołania „`docs/postep.md` „…”” w starszych dokumentach i komentarzach (sekcje do 1.15.1 i audyt) prowadzą do archiwum.

**Stan (05.12.2026):** **1.21.2 wydane** (01.12.2026, PR #74 – grupa „Uwagi na później” po 1.21.1, W0–W4, T558–T561;
wpis grupy – archiwum `postep-od-1.15.4.md`, Grep „Grupa 1.21.2”). Oszczędzanie tokenów 2 (D107) scalone (PR #76).
**Od 05.12.2026 praca autonomiczna (D108):** iPhone iD / iE wznowione, przed nimi lekcje i CI z RegulatedDay – kolejka niżej.

## Przegląd całości po 1.24.0 (06.12.2026) – bez wersji, bez zmian w kodzie

- Wieloagentowy przegląd komputera i telefonu (16 recenzentów, 6 weryfikatorów, nadzór Fable): **`docs/przeglad-1.24.0.md`**
  (priorytety, pytania z rekomendacją, podział napraw G1–G6, założenia), szczegóły w `docs/przeglad-1.24.0/`.
- Wynik po weryfikacji: critical 1 (U-1 – Enter na telefonie zapisuje ukryty szkic szybkiego wpisu), high 3 (E3-1 kurs
  gubi boje wpływów, E2-1 cofnięcie „Rozliczenia od” gubi dług domownika, U-2 „»” w Planie kampanii na telefonie), medium 23.
- **Następny krok:** sesja napraw (Opus – orkiestrator) zaczyna od grupy G1; Z-2 i Q13–Q14 wymagają użytkownika.

## CI i zasady z RegulatedDay (D108–D111, T566–T569, 05.12.2026) – bez wersji

- Zakres: `ci.yml` przebudowany (T566–T568), `scripts/ci-verdict.mjs`, `flaky.mjs`, `check-code.mjs` (z RD @ eb54cd3),
  testy `ci-shape`, `ci-verdict`, `flaky`, `check-code`; reguły telefonu podzielone (+ pułapki i checklista UX z RD),
  `testy.md`, `wydanie.md`, skill `etap`. Wykonawca Opus 5.5 · xhigh (23 min). Ścieżka krytyczna PR ok. 30 → 12–16 min
  (do sprawdzenia na pierwszym biegu).
- Testy: `npm test` 236 plików / 2360; 26 mutacji `ci.yml` i skryptów – wszystkie wychwycone.
- **Przegląd:** R1 high (całość): 6 uwag – important 1 · nit 5; poprawione 4 (limit kroku testu aktualizacji z ponowieniem,
  limit joba `ios`, `workflow_run` null w `same-tree`, publikowane pliki sprawdzane także dla sprawdzonego drzewa –
  `windows-smoke` i `ios-sim` biegną zawsze), na później 2. R2 – poprawki sprawdzone testem `ci-shape`.
- **Uwagi na później:** `check-code` – `(a+b)/c/v` w kodzie zminifikowanym brane za regex z flagą `v`; `//` w napisie
  ucina resztę linii w sprawdzaniu źródeł.

## Grupa 1.24.0 – dokowanie z ICTTJ i zapisy w tle na telefonie (IP15, IP24; D109; T600–T614, 05.12.2026)

- Zakres: kopia folderu ICTTJ tylko do pobierania (`src/mobile/ictj/` – `getOnly`, wykrywanie `journal.json`, `cTag`),
  `PhoneHost.ictjState` / `onIctj` / `ictjSetDir`, wspólne `ictjSnapshotOf`, dokowanie na telefonie (panel, arkusz,
  Portfel XTB, meldunek, scenariusz), zapisy w tle (`background.ts`, `phoneWritesReady`). Wykonawca Opus 5.5 · max
  (71 min) + poprawki xhigh (18 min).
- Testy: `npm test` 256 plików / 2609, E2E telefonu 32, E2E komputera ictj / dock; mutacje granicy ICTTJ (plik ICTTJ
  w lustrze, wysyłka do folderu ICTTJ) – czerwone.
- **Przegląd:** R1 max (całość): 9 uwag – important 2 · nit 7; poprawione 9. Granica ICTTJ potwierdzona (zero zapisów,
  żadnych plików ICTTJ w lustrze ani w pushu; te same liczby co komputer).
- **Przegląd całości telefonu (D110, wzór RD `przeglad-telefonu.md`):** R1 xhigh (całe `src/mobile`): 9 uwag – important 4 ·
  pre_existing 4 · nit 1; poprawione 9 + 2 z uwag na później (T615–T619). Granica ICTTJ potwierdzona drugi raz.
- **Uwagi na później:** `endFirstRun` przed `stopSync` w `forgetMirror` / `signOut` (teoretyczny wyścig); sprawdzić na prawdziwym OneDrive wyszukiwanie `journal.json`, `parentReference.path`, `$select` z `cTag`.

## Grupa 1.23.0 – ekrany iD + iE na telefonie (IP16–IP19, IP21, IP22; T580–T585, T590–T595, T598, 05.12.2026)

- Zakres: Ładownia, Mapa gwiezdna (wykonawca Sonnet 5.5 · high, 25 min), Dowództwo, Wywiad, Ustawienia budżetu, bez
  kreatora (Sonnet, 32 min), ujednolicenie (Sonnet, 11 min): reguły dotyku `html[data-phone]`, `Modal` = arkusz,
  `useTapGuard` / `useTapOnce` / `useArmEcho` tylko na telefonie, `PhoneTip`, toasty nad menu, poprawka `QuickApp`.
- Testy: `npm test` ok. 2550, E2E telefonu 30, E2E komputera wspólnych komponentów zielone; zrzuty w raporcie.
- **Przegląd:** R1 high (całość): 8 uwag – important 4 · nit 4; poprawione 8 (w tym zgubiony `}` w `phone.css` po scaleniu
  – nowy test nawiasów). R2 – poprawki sprawdzone testami (E2E podwójnego dotknięcia, szkicu, zaległych opłat).
- **Uwagi na później:** reguła tabel obejmuje też `YearPlan` i `Payoff` – obejrzeć na urządzeniu; WebKit tylko w CI.

## Grupa 1.22.0 – odporność telefonu (D110, T570–T579, T586–T589, T596–T597, 05.12.2026)

- Zakres: poprawki z przeglądu telefonu RegulatedDay (P-1, P-2, P-3, P-5, P-11, P-13, P-14, P-21, P-37, T4373–T4375) –
  IndexedDB, `base`/`sent`, id OneDrive, limity czasu, tło, wylogowanie, pierwsza kopia; klawiatura, rozmiar tekstu,
  token w pęku kluczy (`FiNative.swift` – kompiluje tylko CI macOS). Wykonawcy: Opus 5.5 · xhigh (odporność 35 min,
  klawiatura 23 min, poprawki R1–R3 ok. 60 min).
- Testy: `npm test` 244 pliki / 2492, typecheck, E2E telefonu 17; każda poprawka z testem czerwonym bez niej (mutacje).
- **Przegląd:** R1 xhigh (całość): 13 uwag – important 7 · pre_existing 2 · nit 4; poprawione 12, na później 1 (T-zapis).
  R2 xhigh (poprawki R1): 6 uwag – important 6; poprawione 6. R3 xhigh (poprawki R2): 8 uwag – important 8; poprawione 8.
  Dalszych rund nie ma (limit z D103) – zbieżność: uwagi R3 to coraz węższe przypadki brzegowe trybu „pamięć tylko w RAM”.
- **Uwagi na później:** `firstSync` używa `c.graph` bez `Sleeper` (wylogowanie w trakcie pierwszej kopii może czekać na
  Retry-After); kopia konfliktu `-telefon-` liczy się jako plik danych przy wstrzymywaniu usunięć; kopia bez folderu
  z niewysłanymi zmianami odmawia wyboru także własnego folderu (mógłby ją wysłać); przegląd całości telefonu przed iE.

## Otwarte
- **Odbiór zbiorczy 1.15.5–1.19.1:** maszyna wirtualna przez Cowork (48 punktów, `docs/audyt/maszyna.md`, wynik →
  `docs/audyt/raport/maszyna.md`) i sesje „Ty” (`docs/audyt/ty.md`); opisy punktów w `docs/audyt/punkty/`. Warianty
  „do potwierdzenia” z ciągów zaakceptowane 05.11.2026 – tabela w archiwum (Grep „Do potwierdzenia”).
- **Rzeczy otwarte z grup** (archiwum, punkty „Otwarte” N1–R2): pomiar Workera w maszynie (IM.55).
- **Testy tylko lokalnie czerwone (15.11, CI zielone):** `ictj.spec.ts:172` (ICTTJ zainstalowany na tym komputerze).
- **Node lokalnie:** systemowy 20.12 jest za stary (`check-node.mjs`) – na początek `PATH` folder
  `.tools\node-v24.21.0-win-x64` (łącze do `RegulatedDay\.tools`; Bash w piaskownicy przez łącze nie czyta – wtedy
  `/c/CC-Projekty/RegulatedDay/.tools/node-v24.21.0-win-x64`).
- **iPhone iD / iE** – wznowione (D108, D109); dawny komunikat „Przed grupą iD” (21.10) w archiwum.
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
| **1.23.0** | iD + iE ekrany: Ładownia, Mapa gwiezdna (T580–T584), Dowództwo, Wywiad, Ustawienia, bez kreatora (T590–T595) | Sonnet 5.5 | high | 1,5 h | 1.23.0 | – | 🔄 PR |
| **1.24.0** | Dokowanie z ICTTJ (IP15, D109) i zapisy w tle (IP24) + przegląd całości telefonu (D110) | Opus 5.5 | max / xhigh | 1,5 h | 1.24.0 | – | 🔄 PR |
