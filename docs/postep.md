# Financial Intel – postęp

Stan bieżący, kolejka i komunikat przed najbliższą grupą. Zakończone etapy, ich wpisy i pomiary: do 1.15.4 –
`docs/archiwum/postep-do-1.15.md`, audyt 1.15.4 i grupy po nim – `docs/archiwum/postep-od-1.15.4.md` (Grep po wersji,
grupie albo identyfikatorze). Po wydaniu wpisy grupy przenoś do archiwum – tutaj zostaje stan (≤ 20 KB, sprawdza CI – D103).
Odwołania „`docs/postep.md` „…”” w starszych dokumentach i komentarzach (sekcje do 1.15.1 i audyt) prowadzą do archiwum.

**Stan (06.12.2026):** wersja w `package.json`: **1.24.5**. Wydane i opisane w archiwum: do 1.24.3 (praca autonomiczna
z 05.12.2026, D108: CI i zasady z RegulatedDay – PR #78, 1.22.0 odporność telefonu, 1.23.0 ekrany iD + iE, 1.24.0
dokowanie z ICTTJ i zapisy w tle, 1.24.1–1.24.3 naprawy po przeglądzie). Wpisy G4 (1.24.4) i G5 (1.24.5) – niżej, do
przeniesienia do archiwum po wydaniu; G6 – bez wersji, wpis i kontrakt niżej. Wpisy starszych grup – archiwum
`postep-od-1.15.4.md` (Grep „Grupa 1.22.0”, „Grupa 1.23.0”, „Grupa 1.24.0”, „CI i zasady z RegulatedDay”). Port na
iPhone'a kompletny (iA–iE). **Do sprawdzenia na prawdziwym iPhonie:** wyszukiwanie `journal.json` ICTTJ na OneDrive,
tabele `YearPlan` / `Payoff`, klawiatura i pęk kluczy (WebKit i Swift sprawdza tylko CI macOS).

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

Wpisy i kontrakty G1–G3 (1.24.1–1.24.3 – wydane): `docs/archiwum/postep-od-1.15.4.md`.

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

### Grupa 1.24.5 – G5 telefon: ekrany i start (H-1, H-4, T-4, U-4, S-1, S-4, T-3, X-1…X-9, U-3, U-7; D112 Q8–Q10, Q12; T680–T699)

- Zakres: kontrakt niżej. Wykonawcy Opus 5.5 · xhigh / high w 4 drzewach (22–49 min) + poprawki R1 (18 min), R2 (18 min),
  R3 w sesji głównej. Zrzuty przed / po w raporcie.
- Testy: `npm test`, typecheck, build, E2E komputera i telefonu (Chromium); E2E telefonu padają na błędzie strony (T688).
- **Przegląd:** R1 xhigh (całość G5): 8 uwag – important 1 · nit 7; poprawione 8. R2 xhigh (poprawki R1): 9 uwag –
  important 2 · pre_existing 1 · nit 6; poprawione 9. R3 xhigh (poprawki R2): 5 uwag – important 3 · pre_existing 1 ·
  nit 1; poprawione 3, na później 2. Dalszych rund nie ma (D103) – uwagi R3 to coraz węższe przypadki wylogowania.
- **Uwagi na później:** sonda `/me` przy logowaniu z błędem pomija sprawdzenie innego konta (pre_existing, częstsze z limitem
  30 s); odczyt krzywej majątku po przebudowie wykresu bez nowych punktów zostaje na wybranym tygodniu; `resumeFirstSync`
  w trakcie wylogowania / `sendFirst` (flaga `Ctx.leaving`); wyszukiwanie ICTTJ z ekranu bez `maxWaitS`; „Wyloguj” w trakcie
  pobierania (przerywanie `pull`); `RootGoneError` bez własnego zegara; 429 z endpointu tokenu i `Retry-After` jako data;
  `telefon-sync.md` blisko limitu (197/200 linii); X-6 jaśniejszy także `text-muted` na telefonie; Killzones obrócone na
  telefonie (X-9); „Zakończ zaznaczanie” przewija się z listą; Wydatki w czasie – przesunięty wiersz (pre_existing).

### Grupa 1.24.4 – G4 import (I1-1…I1-5, I2-3, I2-4, I2-5, I2-7; D112 Q5, Q6; T665–T676)

- Zakres: kontrakt niżej. Wykonawcy Opus 5.5 · xhigh w 3 drzewach (15–18 min) + poprawki R1 (Opus xhigh 14 min).
- Zmiana zachowania (Q5): plik bez numeru rachunku nie przenosi operacji między kontami (B35 tylko z numerem albo przy
  równych zapisanych numerach obu kont); testy B35 / AF-9 dostały numer rachunku.
- Testy: `npm test`, typecheck, build, E2E komputera i telefonu; mutacje każdej poprawki.
- **Przegląd:** R1 xhigh (całość G4): 9 uwag – important 3 · nit 6; poprawione 7 (w tym ścieżka pliku zamiast „importuj
  mimo to” – T674). R2 xhigh (poprawki R1): 10 uwag – important 1 · pre_existing 1 · nit 8; poprawione 2 (podział przy
  zmianie kategorii, podpowiedź wiersza), na później 8.
- **Uwagi na później:** `financeOf` porównuje surowy `share` (te same kwoty inaczej zapisane = zmiana); `HistoryUnreadableError`
  gubi errno w main.log; `UNKNOWN` (OneDrive offline) bez tłumaczenia i ponowień; „Odczytaj historię jeszcze raz” bez
  blokady w trakcie odczytu; czytelnicy `withRetry` dobiegają w tle po przerwaniu; `reimportAsk.doubt` nie liczony od
  nowa przy tym samym podpisie planu; `patternWarning` – próbka 'qx zv'; test źródła `g4-r1-import-source` poza
  `*-fixes`; numer rachunku dla kont CSV (usunąłby I1-2 u źródła); I2-6 (cel wpłaty przy słowie z paska); skrzynka
  „Wróciły po usunięciu” milczy przy nieczytelnej historii; punkt odbioru IM.11 – dwa toasty (T676).

### G4 – import (1.24.4) – kontrakt

Opisy: `docs/przeglad-1.24.0/obszary/I1.md`, `I2.md`; próby `docs/przeglad-1.24.0/proby/I1|I2/*.txt`. Kroki
w osobnych drzewach od gałęzi g3; styk: `reconcile.ts` tylko w G4-1.

| Krok | Zakres | Wykonawca | T |
| --- | --- | --- | --- |
| G4-1 | Najpierw test-wzorzec kluczy wierszy mBanku i `inny_bank.csv` (zamraża klucz, I1-3); I1-3 siatka (Q6: > 50 % wierszy pliku z parą data + kwota + konto wśród istniejących → import staje z pytaniem); I1-2 (Q5: bez przenoszenia między kontami bez pewnego rachunku – druga operacja + „do sprawdzenia” w panelu duplikatów); I2-4 (`inflowKind` w `proposalSig`) | `wykonawca-opus` · xhigh | T665–T669 |
| G4-2 | I1-1 (wzorzec i klucz kontrahenta w tej samej postaci, test przez `findRule`; T508 do rejestru), I1-4 (flagi `g`/`y` odrzucane, wzorzec łapiący prawie wszystko – ostrzeżenie), I1-5 (niezamknięty cudzysłów – wiersz w pominiętych) | `wykonawca-opus` · xhigh | T670–T673 |
| G4-3 | I2-3 (błąd odczytu historii usunięć = ostrzeżenie i wstrzymanie, nie „brak usunięć”), I2-5 (zmiana finansującego widoczna w „Zastosuj do historii”), I2-7 (słowa kluczowe z „Cofnij”) | `wykonawca-opus` · xhigh | T674–T677 |

Pułapki: nowy test store'u / czysty moduł renderera → `tsconfig.web.json` `include`/`exclude`; teksty widoczne dla
użytkownika – po polsku, w duchu istniejących komunikatów importu.

### G5 – telefon: ekrany i start (1.24.5) – kontrakt

Opisy: `docs/przeglad-1.24.0/obszary/{H,S,U,X,T}.md`. Drzewa od gałęzi grupy (po G4); zrzuty 390×844 przed / po do
raportu (`/tmp/g5-shots/`); WebKit tylko w CI.

| Krok | Zakres | Wykonawca | T |
| --- | --- | --- | --- |
| G5-1 | H-1 (`mount()` przed `startPhone`, pierwsza kopia w tle – jak RD), H-4 (wylogowanie zdejmuje powiadomienia), T-4 (Q10: „kopia zniknęła” z „Pobierz ponownie”, kod + test), U-4 („Inny folder” z „Wróć”, osłona drugiego dotknięcia) | `wykonawca-opus` · xhigh | T680–T684 |
| G5-2 | S-1 (limit czasu zapytań o token), S-4 (przerwy po porażkach nie omijane taktem i zmianą, `Retry-After` honorowane), T-3 (E2E telefonu padają na błędzie strony) | `wykonawca-opus` · xhigh | T685–T688 |
| G5-3 | X-1 (Q8: pasek zmian zbiorczych w jednej linii, szczegóły w arkuszu), X-2 (cisza nocna – komunikat w wielu liniach, przewinięcie do pola), U-3 / X-3 (Q9: skróty klawiatury ukryte na telefonie, „Zapisz i następny” w stopce), U-7 (nazwy i role dostępności) | `wykonawca-opus` · high | T689–T693 |
| G5-4 | X-4…X-9 (Q12: jedna liczba meldunków, kontrast `text-dim` ≥ 4,5 : 1, nagłówki zwijane przy przewijaniu, pola dotyku paska ≥ 44 pt, tabele Wywiadu od najnowszego miesiąca, czytelne opisy wykresów) | `wykonawca-opus` · high | T694–T699 |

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
