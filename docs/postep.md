# Financial Intel – postęp

Stan bieżący, kolejka i komunikat przed najbliższą grupą. Zakończone etapy, ich wpisy i pomiary: do 1.15.4 –
`docs/archiwum/postep-do-1.15.md`, audyt 1.15.4 i grupy po nim – `docs/archiwum/postep-od-1.15.4.md` (Grep po wersji,
grupie albo identyfikatorze). Po wydaniu wpisy grupy przenoś do archiwum – tutaj zostaje stan (≤ 20 KB, sprawdza CI – D103).
Odwołania „`docs/postep.md` „…”” w starszych dokumentach i komentarzach (sekcje do 1.15.1 i audyt) prowadzą do archiwum.

**Stan (30.11.2026):** **1.21.1 wydane** (21.11.2026, PR #72, archiwum PR #73). **Grupa 1.21.2** scalona (PR #74,
22.11), ale **niewydana** – CI na `main` (adfd8dd) czerwone: E2E `u5-fields.spec.ts:101` (`toBeFocused`, na PR zielone);
wyda ją pierwsze zielone CI na `main` (notatki „od ostatniego wydania”). W toku **Oszczędzanie tokenów 2** (D107,
T562–T565, bez wersji). Wpisy grupy 1.21.2 – do archiwum po wydaniu.

## Grupa 1.21.2 – uwagi na później po 1.21.1 (T558–T561, 22.11.2026)

Źródło: „Uwagi na później” wpisu 1.21.1 w `docs/archiwum/postep-od-1.15.4.md` oraz otwarte punkty w postępie.

| # | Krok | Zakres | Model · thinking | Czas | Stan |
| --- | --- | --- | --- | --- | --- |
| W0 | Kontrakt grupy 1.21.2, tabela, numery T (T558–T561) | `docs/postep.md` | Gemini 4 Argon · High | 10 min | ✅ 22.11 (2 min) |
| W1 | Reguła tytułu, F12 i `categorizeRest` (T558) | `titleRules.ts`, `import/counts.ts`, `ImportPage.tsx` | Gemini 4 Argon · High (xhigh) | 25–35 min | ✅ 22.11 (6 min) |
| W2 | Menu PPM, edytor (`MemberPickers`) i podpowiedź oprocentowania (T559) | `OperationsMenu.tsx`, `MemberPickers.tsx`, pożyczki | Gemini 4 Argon · Medium/High | 20–30 min | ✅ 22.11 (8 min) |
| W3 | Szybki wpis (IPC `show()`), ogrodzenie 9 E2E `quickWindow`, pierwszy render Mostku, import `store/ui` (T560) | `main/quick.ts`, `tests/e2e/*`, `inboxCount.ts`, `store/ui.ts` | Gemini 4 Argon · Medium/High | 20–30 min | ✅ 22.11 (6 min) |
| W4 | Pełne testy + E2E, `/code-review`, CHANGELOG `## 1.21.2`, wersja, PR, CI, wydanie (T561) | zamknięcie grupy | Gemini 4 Argon · High | 25–35 min + CI | ✅ 22.11 |

### Kontrakt kroków
- **W1 (T558):**
  1. `confirmTitleRule` (`operations/titleRules.ts:253–268`): `undoRule` sprawdza `const { kept } = undoRules(before, after)`
     i wywołuje `editBack?.()` tylko wtedy, gdy `!kept` (jak w `applyTitleRule` – gdy reguła zmieniła się od tego czasu
     i zostaje, edycja otwartego szkicu też zostaje).
  2. `editorEdit` (`operations/titleRules.ts:159–193`): czy szkic został zapisany przez edycję reguły
     (`wasDraft && !useData.getState().drafts[id]`), sprawdzaj w chwili uruchamiania „Cofnij” (wewnątrz zwracanej funkcji),
     a nie synchronicznie przed odpowiedzią na pytanie F12 („Zmień mimo to”).
  3. Zastąpione pytanie F12 innej, wcześniejszej edycji tej samej operacji (`store/guard.ts`, `titleRules.ts:163–173`):
     gdy dla operacji `id` czekało już pytanie F12 (`prevAsk`), a edycja reguły tytułu zastąpiła je własnym pytaniem
     (`question`), to „Cofnij” reguły (gdy `question` wciąż czeka) przywraca `prevAsk` zamiast zostawiać operację bez
     wcześniejszego pytania.
  4. `categorizeRest` (`import/counts.ts:61–70`, `ImportPage.tsx:1265–1270`): przyjmuje listę `listOf(operationsMap)`
     (`useRecordList('transactions')`) oraz `drafts` (pomija szkice `!drafts[t.id]`, jak lista Operacji i `InboxPage`),
     bez budowania tablicy `Object.values(byId)` przy każdym wywołaniu.
  Testy unit w `tests/unit/title-rules.test.ts` i `tests/unit/u4-nav.test.ts`.
- **W2 (T559):** menu PPM (`OperationsMenu.tsx` – otwarcie klawiszem pod nieruchomym kursorem, `MenuBox` bez rodzica,
  memoizacja drzewa przy szukaniu), `MemberPickers.tsx` (wariant zwrotu „prezent dla: X (zwrot do osłon)”), podpowiedź
  oprocentowania.
- **W3 (T560):** `main/quick.ts` `show()` bez drugiego `quickData` przy istniejącym oknie; ogrodzenie IPC w E2E
  `quickWindow`; pierwszy render Mostku z licznikiem Meldunków; rozcięcie bezpośredniego importu `features/settings`
  w `store/ui.ts`.

## Otwarte
- **Odbiór zbiorczy 1.15.5–1.19.1:** maszyna wirtualna przez Cowork (48 punktów, `docs/audyt/maszyna.md`, wynik →
  `docs/audyt/raport/maszyna.md`) i sesje „Ty” (`docs/audyt/ty.md`); opisy punktów w `docs/audyt/punkty/`. Warianty
  „do potwierdzenia” z ciągów zaakceptowane 05.11.2026 – tabela w archiwum (Grep „Do potwierdzenia”).
- **Rzeczy otwarte z grup** (archiwum, punkty „Otwarte” N1–R2): pomiar Workera w maszynie (IM.55).
- **Testy tylko lokalnie czerwone (15.11, CI zielone):** `ictj.spec.ts:172` (ICTTJ zainstalowany na tym komputerze).
- **Node lokalnie:** systemowy 20.12 jest za stary (`check-node.mjs`) – na początek `PATH` folder
  `.tools\node-v24.21.0-win-x64` (łącze do `RegulatedDay\.tools`; Bash w piaskownicy przez łącze nie czyta – wtedy
  `/c/CC-Projekty/RegulatedDay/.tools/node-v24.21.0-win-x64`).
- **iPhone iD / iE** – wstrzymane (D98), tylko na osobną decyzję; dawny komunikat „Przed grupą iD” (21.10) w archiwum.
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
| **iD** | iPhone: Ładownia i gwiazdy – dokowanie z ICTTJ, Ładownia, Mapa gwiezdna (IP15–IP17) | Opus 5.5 | **max** (z IP15; bez niego xhigh) | 1,25–1,75 h z IP15, 0,5–0,75 h bez (z górką 2 h; plan był 4–4,5 h – grupy iA–iC trwały 0,15–0,3 planu) | później | odpowiedź: czy folder danych ICTTJ jest na OneDrive (bez tego IP15 odpada); limit tygodniowy po iC; komenda | ⏸ wstrzymane (D98) |
| **iE** | iPhone: Dowództwo – Dowództwo, Wywiad, kreator, Ustawienia, zapisy w tle (IP18, IP19, IP21, IP22, IP24) | Opus 5.5 | **xhigh** (D96; max tylko w krokach silnika pieniędzy albo granicy ICTTJ) | 5,5–7,5 h (z górką 8 h) | później | decyzje: IP21 (kreator – propozycja: bez), IP24 (zapisy w tle z telefonu) | ⏸ wstrzymane (D98) |
