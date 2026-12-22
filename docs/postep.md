# Financial Intel – postęp

Stan bieżący, kolejka i komunikat przed najbliższą grupą. Zakończone etapy, ich wpisy i pomiary: do 1.15.4 –
`docs/archiwum/postep-do-1.15.md`, audyt 1.15.4 i grupy po nim – `docs/archiwum/postep-od-1.15.4.md` (Grep po wersji,
grupie albo identyfikatorze). Po wydaniu wpisy grupy przenoś do archiwum – tutaj zostaje stan (≤ 20 KB, sprawdza CI – D103).
Odwołania „`docs/postep.md` „…”” w starszych dokumentach i komentarzach (sekcje do 1.15.1 i audyt) prowadzą do archiwum.

## Teraz

- **Wersja:** wydana **1.26.0** (PR #92, 12.12.2026) – import operacji ze zrzutu ekranu (D118) i wykresy 6a (D119);
  Nic w toku.
- **Usprawnienia pracy (13.12.2026, D120, T840) – scalone (PR #94):** wykonawcy globalni (`~/.claude/agents/`)
  + `.claude/wykonawca.md`, `docs/gotowe.json`, bramka Stop, deny, SessionStart.
- **Profil decyzyjny (17.12.2026, D121, T841):** skill `profil-decyzji` (kopia z `Clatir/claude-config`, suma w
  `check-context`), `.claude/profil-projektu.md` – gałąź `claude/peaceful-gauss-hnroyy`, PR do `main` (bez wersji).
  Następne numery: D123, T843 (T842 – E2E „Kiedy wydajesz” bez zależności od dnia tygodnia). Q13 i D109 IP15
  potwierdzone 17.12 (D122).
- **Dalej:** brak zaplanowanej grupy; G6 (CI, bezpieczeństwo, dokumenty) – wpisy niżej, bez wersji, wydanie z następną grupą.
- **Czeka na użytkownika:**
  - iPhone: rozpoznawanie zrzutu przez `capacitor://`, pamięć, zdjęcia HEIC; wyszukiwanie `journal.json` ICTTJ na OneDrive,
    tabele `YearPlan` / `Payoff`, klawiatura i pęk kluczy.
  - Układ okna 1024 px (lista Operacji obok edytora ok. 370 px, Sankey skraca nazwy) – decyzja.
  - Z-2 i Q14 po przeglądzie 1.24.0 (skrypt na prawdziwym OneDrive, folder ICTTJ na iPhonie – położenie potwierdzone,
    D122).
  - Odbiór zbiorczy 1.15.5–1.19.1 (sekcja „Otwarte”).
- **Wznowienie:** Node z `.tools\node-v24.21.0-win-x64` na początku `PATH` (sekcja „Otwarte”).

## Do przejrzenia (profil decyzji, D121)
Decyzje przyjęte bez pytania. Bez odpowiedzi do startu następnej grupy → „zostaw” (zapis według
`.claude/profil-projektu.md` „Zapis”), poza pozycjami **jawna odpowiedź** – te czekają. Zmiana pozycji = nowa decyzja D
i wpis w dzienniku korekt.
1. D109 IP21, IP24 – bez kreatora startu na telefonie; zapisy w tle z telefonu z kontrolą konfliktu.
2. D112 Q1–Q12 (przegląd 1.24.0) – kopia konfliktu zamiast cichego powrotu, zbiorcza zmiana rodzaju z licznikiem
   pominiętych, „najpierw oddokuj”, boje roczne w prognozie, duplikaty między kontami, zatrzymanie importu > 50 % par,
   telefon: przycisk „» kopiuj”, pasek zmian zbiorczych, skróty ukryte, „Pobierz ponownie”, „Przyjęte koszty” = 0 zł,
   jedna liczba meldunków.

Zostawione: 17.12.2026 – Q13 i D109 IP15 (jawna odpowiedź, zgodnie z rekomendacją) – D122.

## Stan szczegółowy (dawny nagłówek pliku)

**Stan (12.12.2026):** wydana **1.26.0** (PR #92): import operacji ze zrzutu ekranu (D118, T778–T819) i wykresy w wyglądzie 6a (D119, T820–T839, z zamkniętego PR #91); wpisy obu grup – archiwum `postep-od-1.15.4.md` (Grep „Grupa 1.26.0”). Do sprawdzenia na prawdziwym iPhonie: rozpoznawanie zrzutu przez `capacitor://`, pamięć, zdjęcia HEIC. Uwagi na później z przeglądów 1.26.0 – we wpisie w archiwum. Wcześniej wydana **1.25.0** (PR #89): bez metafor gry i języka ICT, wygląd 6a, tryb jasny i ciemny (D113–D117, T715–T777); wpis – archiwum (Grep „Grupa 1 – bez metafor”, „Grupa 2 – wygląd 6a”). Do decyzji użytkownika: układ okna 1024 px (lista Operacji obok edytora ok. 370 px, Sankey skraca nazwy). **Wcześniej (06.12.2026):** wersja wtedy: **1.24.5**. Wydane i opisane w archiwum: do 1.24.5 (praca autonomiczna
z 05.12.2026, D108: CI i zasady z RegulatedDay – PR #78, 1.22.0 odporność telefonu, 1.23.0 ekrany iD + iE, 1.24.0
dokowanie z ICTTJ i zapisy w tle, 1.24.1–1.24.5 naprawy po przeglądzie). G6 – bez wersji, wpis i kontrakt niżej. Wpisy starszych grup – archiwum
`postep-od-1.15.4.md` (Grep „Grupa 1.22.0”, „Grupa 1.23.0”, „Grupa 1.24.0”, „CI i zasady z RegulatedDay”). Port na
iPhone'a kompletny (iA–iE). **Do sprawdzenia na prawdziwym iPhonie:** wyszukiwanie `journal.json` ICTTJ na OneDrive,
tabele `YearPlan` / `Payoff`, klawiatura i pęk kluczy (WebKit i Swift sprawdza tylko CI macOS).

## Paczka 1.27.0 – praca autonomiczna (21–22.12.2026) – kontrakt

Gałąź `claude/paczka-autonomia-fi` (sesja pomocnicza orkiestratora; bez PR, scalania i wydania). Baza: `main` @ 8945140
(zależności – PR #98) + scalone `claude/dryf-fi`, `claude/silnik-fi` (z `claude/wlasnosci-niestabilne-fi`),
`claude/odbior-maszynowy-fi` @ ffa47cc. Pula: T900–T919, D od D127 (tylko „do przejrzenia” wg profilu).

| Krok | Zakres | Wykonawca · przegląd | T |
| --- | --- | --- | --- |
| P-1 | SY.16 – powiadomienia procesu głównego (`systemNotify` w `src/main/index.ts`: „Kopie zapasowe nie powstają”, „Aktualizacja czeka”) w ciszy nocnej (`settings.orders.quietHours` z `fi.json`, domyślnie 23:00–05:00) czekają do jej końca (najwyżej jedno na `tag`, po wybudzeniu też); kanał `notify` z okna bez zmian (okno ciszę szanuje); telefon – sprawdzić, czy coś planuje powiadomienie poza `notifyPlan`. Treść > 500 znaków ucinana na słowie z „…”. SY.24 – `customUnInstall` NSIS (wzór RD `resources/installer.nsh`): tylko gdy nie aktualizacja (`${ifNot} ${isUpdated}`), usuwa `HKCU\…\Run` i `…\StartupApproved\Run` „Financial Intel”, gdy wpis wskazuje ten `$INSTDIR`; `nsis.include`. DO.20 – spróbować odtworzyć (trzy pliki `payouts/` naraz), poprawka tylko z przyczyną | opus · xhigh | T900–T903 |
| P-2 | TEL-4 – pola liczb na telefonie (16 px) mieszczą wartość: Plan roku (`YearPlan.tsx:117`), Plan spłaty (`Payoff.tsx:196`) i każde inne pole liczby z szerokością w px na ekranach telefonu (komputer bez zmian); znacznik „domownik · do oddania” w jednej linii (`OperationsPage.tsx:398`, `Badge`); PDF podsumowania – nazwy węzłów Sankeya całe (`sankeyPdfSvg`, ekran bez zmian); „drawdown” → „spadek od szczytu” (`BridgePage.tsx:290`) i hasło w słowniku F1 (`GLOSSARY`); głos przy ukrytych kwotach „o ukrytą kwotę” (`spokenText`) | sonnet · high | T904–T908 |
| P-3 | „Raty celów 0 zł” w personie `rok` – zbadać (silnik bez zmian, zmiana znaczenia tylko pytaniem); test strażnik | sesja główna | T909 |
| P-4 | Dokumenty: rejestry T i D, odbiór (`docs/audyt/`), CHANGELOG, wersja | sesja główna | – |

Gotowe, gdy: każda poprawka ma test, który bez niej pada; `npm run typecheck`, `npm test`, build, E2E komputera i telefonu,
`check-context` zielone; `/code-review` według D103 (max na diffie silnika z `claude/silnik-fi`, xhigh scalenie
i synchronizacja, high reszta).

## Przegląd całości po 1.24.0 (06.12.2026) – bez wersji, bez zmian w kodzie

- Wieloagentowy przegląd komputera i telefonu (16 recenzentów, 6 weryfikatorów, nadzór Fable): **`docs/przeglad-1.24.0.md`**
  (priorytety, pytania z rekomendacją, podział napraw G1–G6, założenia), szczegóły w `docs/przeglad-1.24.0/`.
- Wynik po weryfikacji: critical 1 (U-1 – Enter na telefonie zapisuje ukryty szkic szybkiego wpisu), high 3 (E3-1 kurs
  gubi boje wpływów, E2-1 cofnięcie „Rozliczenia od” gubi dług domownika, U-2 „»” w Planie kampanii na telefonie), medium 23.
- **Następny krok:** G6 (CI, bezpieczeństwo, dokumenty); po nim sprawy dla użytkownika – Z-2, Q14 (Q13 – D122).

## Naprawy po przeglądzie 1.24.0 (06.12.2026, D108, D112) – kolejka

Orkiestrator Opus 5.5 · high (sesja główna), wykonawcy (agenci globalni + `.claude/wykonawca.md`), gałąź `claude/project-thread-n04q2i`
(wymóg środowiska), PR na grupę. Numery z góry: wersje i T – G1 **1.24.1** T620–T629 · G2 **1.24.2** T630–T649 ·
G3 **1.24.3** T650–T664 · G4 **1.24.4** T665–T679 · G5 **1.24.5** T680–T699 · G6 (z G5 albo bez wersji) T700–T714.
Do użytkownika na koniec: Z-2 i Q14 (skrypt na prawdziwym OneDrive, folder ICTTJ na iPhonie), Q13 (decyzje T z 05–06.12 – potwierdzone, D122).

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
