# Financial Intel – postęp

Stan bieżący, kolejka i komunikat przed najbliższą grupą. Zakończone etapy, ich wpisy i pomiary: do 1.15.4 –
`docs/archiwum/postep-do-1.15.md`, audyt 1.15.4 i grupy po nim – `docs/archiwum/postep-od-1.15.4.md` (Grep po wersji,
grupie albo identyfikatorze). Po wydaniu wpisy grupy przenoś do archiwum – tutaj zostaje stan (≤ 20 KB, sprawdza CI – D103).
Odwołania „`docs/postep.md` „…”” w starszych dokumentach i komentarzach (sekcje do 1.15.1 i audyt) prowadzą do archiwum.

## Teraz

- **Wersja:** gotowa **1.27.1** na gałęzi `claude/naprawy-przegladu-fi` (naprawy po przeglądzie poprawności, 22.12.2026)
  – PR, scalenie i wydanie robi orkiestrator. 1.27.0 scalona PR #99. Przegląd: `docs/przeglad-poprawnosci/raport.md`.
- **Następne numery:** D138, T952 (wolne: T926, T927, T938, T945–T947, T903, T898, T899, T887–T889, T854–T869).
- **Dalej:** grupy 4 (domownicy) i 5 (import i kopie) z raportu przeglądu – po odpowiedziach na DOM-1, DOM-3, IMR-1, IMR-2
  (testy w `tests/audyt/`); „Do przejrzenia” i pytania niżej (jedna seria).
- **Czeka na użytkownika:**
  - Odbiór: punkty „zostaje dla Ciebie” po odbiorze maszynowym (`docs/audyt/maszyna.md` i `ty.md`, sekcja 0; raport
    `docs/odbior-maszynowy/raport.md`, „Zostaje dla Ciebie” A–E, ok. 7 h) i nowe punkty po 1.27.0 (`ty.md`, sekcja 3).
  - iPhone: rozpoznawanie zrzutu przez `capacitor://`, pamięć, HEIC; `journal.json` ICTTJ na OneDrive (Z-2, Q14);
    klawiatura i pęk kluczy; najstarszy iPhone (iOS 16) i tryb ciemny po zmianie minifikacji CSS.
  - Pytania klasy (c) – sekcja „Pytania” niżej (m.in. okno 1024 px, P1 domownicy, poz. 19 dryfu).
- **Wznowienie:** Node z `.tools\node-v24.21.0-win-x64` na początku `PATH` (sekcja „Otwarte”).

## Do przejrzenia (profil decyzji, D121)
Decyzje przyjęte bez pytania (paczka 1.27.0). Bez odpowiedzi do startu następnej grupy → „zostaw” (zapis według
`.claude/profil-projektu.md` „Zapis”). Zmiana pozycji = nowa decyzja D i wpis w dzienniku korekt. Co zobaczysz · wybór ·
alternatywa · jak cofnąć:
1. **D123** Synchronizacja, kopia konfliktu z nowszej wersji: „Zachowaj tę wersję” przy oryginale nieaktywny z podpowiedzią ·
   odmowa (kopia nie ginie) · pozwolić z ostrzeżeniem · warunek w `keepOriginalRefusal`.
2. **D124** AltStore: podtytuł „Osobisty budżet – na telefonie” i opis bez metafor (także opis pakietu) · zwykłe nazwy z
   menu · inne brzmienie · teksty w `scripts/altstore-source.mjs`, `package.json`.
3. **D125** Szary baner „Pliki czekają na pobranie z OneDrive: N.” zamiast „Pliki z błędami” · cichy baner · bez banera
   albo jak dawniej · `syncNotices`.
4. **D126** Komunikaty z prawdziwą przyczyną (nazwa pliku w błędzie kopii, błędy OneDrive po polsku) · prawdziwa przyczyna ·
   dawne ogólne teksty · `zip.ts`, `index.ts`, `graph.ts`.
5. **D127** Podział wpływu, „Pominięte i sprzed startu”: znacznik „inna kwota” z kwotą banku w podpowiedzi · ten sam znacznik
   co w wierszu do podziału · lista milczy · 6 linii w `DockPanel.tsx`.
6. **D128** PDF podsumowania, „Skąd i dokąd”: nazwa nad kwotą, w kilku wierszach (wykres wyższy) · nazwy całe · krótkie nazwy
   albo jak dawniej („…”) · `sankeyPdfSvg` → `sankeySvg(layoutOf…)`.
7. **D129** Znacznik nigdy nie łamie linii – „…” i pełny tekst w podpowiedzi (Operacje 1280 px: „domownik…”) · jedna linia ·
   łamanie w dwóch liniach · `Badge` w `components/ui.tsx`.
8. **D130** iPhone: linia podziału w dwóch wierszach (kwota i kategoria; pod nimi kto płaci, tagi, „×”) · nic nie ucięte ·
   jeden wiersz (kategoria ściśnięta) · `OperationEditor` / `QuickApp` (`compact`).
9. **D131** F1: hasło „Spadek od szczytu”; dymek „Analizy →” bez „drawdown” · zwykłe słowa (D117 do końca) · bez hasła ·
   wpis w `GLOSSARY`.
10. **D132** iPhone, folder się nie otwiera: komunikat jak na komputerze, przycisk synchronizacji otwiera „Telefon”, ponowne
    wczytanie po udanej synchronizacji · jak komputer · tylko komunikat do restartu · `Shell.tsx`, `onConfigReady`.
11. **D133** Radar: rata/spłata pożyczki wpisana z góry bez osobnego wiersza (częściowo pokryta – reszta) · jak opłaty (T398)
    · wiersz „zaplanowana dd.mm” bez konta · pętla pożyczek w `radar()`.
12. **D134** Pożyczka liczy się od dnia wpisu albo pierwszych pieniędzy (co wcześniej); z datą w przyszłości bez pieniędzy
    nie obniża zasięgu do swojego dnia · wszędzie tak samo · od dnia wpisu zawsze · `loanCounts` w `loans.ts`.
13. **D135** Podział wpływu: „w saldzie otwarcia konta”, „przed startem budżetu albo saldem otwarcia konta”, okno bez
    „Podziel” dla takiego wpisu · prawdziwy tekst · dawne „sprzed startu” · `DockPanel.tsx`, `splitRefusal`.
14. **D136** „Wypływ do XTB” i „Wpis tej dopłaty usunięto w ICTTJ – podziel ponownie” · słowa dopłaty · słowa wpływu ·
    teksty w `DockPanel.tsx`, `DockingDialog.tsx`, `briefing.ts`.
15. **D137** ICTTJ: odmowa folderu z nieczytelnym `journal.json`; „wpis usunięty” po 10 min; „nie folder ICTTJ” po 30–60 s ·
    ochrona folderu ICTTJ i dobrej migawki · szybciej, z ryzykiem fałszywych stanów · `ENTRY_GONE_GRACE_MS`, `POLL_MS`.
    **Jawna odpowiedź** (`.claude/profil-projektu.md` – dokowanie na niepełnych danych).

Zostawione: 17.12.2026 – Q13 i D109 IP15 (D122); 22.12.2026 – D109 IP21, IP24 i D112 Q1–Q12 bez odpowiedzi (T910).

## Pytania (klasa c) – jedna seria przed następną grupą; brak odpowiedzi = rekomendacja
Naprawy 1.27.1 (`docs/przeglad-poprawnosci/naprawy.md`):
- **N1 POW-1 – przypomnienie wieczorne ustawione po północy** (albo przesunięte przez ciszę nocną na godzinę po północy)
  przychodzi dziś o tej godzinie na początku dnia, którego dotyczy. **Rekomendacja:** godzina 00:00–04:59 to wieczór
  poprzedniego dnia – przypomnienie przychodzi po północy i rozlicza dzień, który się skończył (R10; wzór: cisza nocna od
  00:00 → 23:59, N104). Alternatywa: pole przyjmuje tylko godziny 05:00–23:59.
- **N2 WAR-2 w działających budżetach:** budżet uruchomiony przed 1.27.1, w którym Gotówka nie ma salda otwarcia, a ma
  operacje sprzed startu (wypłaty z bankomatu), dalej liczy je do pieniędzy startu (bufor zawyżony). **Rekomendacja:**
  jednorazowa propozycja z przyciskiem „Saldo Gotówki na start: 0 zł”, z podglądem skutku i „Cofnij”, tylko gdy dotyczy
  (R7, R11) – najpierw sprawdzić, czy folder użytkownika w ogóle tego dotyczy.
Przegląd poprawności – **jawna odpowiedź**: DOM-1, DOM-3, IMR-1, IMR-2 (`docs/przeglad-poprawnosci/raport.md`, „Strefa
„zawsze pytaj””) – blokują grupy 4 i 5.
Silnik pieniędzy (`docs/silnik-poprawki-raport.md`, rozdz. 5) – **jawna odpowiedź**:
1. **P1 domownicy, „przypisuj od”:** wpłata wskazująca zakup bierze go w całości z siebie, czekające pieniądze osoby czekają
   dalej – przy kolejnej wpłacie jej reszta staje się moim przychodem, a osoba ma oddać więcej (przykład: 250 zł za 300 zł →
   ma oddać 100 zł, przychód 50 zł). **Rekomendacja (B):** wpłata wskazująca najpierw przypisuje czekające pieniądze osoby,
   sama dopłaca resztę (ma oddać 50 zł, przychód 0) – R10, cel D94.
2. **P2 plan spłaty przy skrajnym wejściu** (saldo > `MAX_SAFE_INTEGER` groszy): **rekomendacja:** „—” („nigdy”), gdy saldo
   przekroczy np. 100 mld zł (R9).
3. **P3 „to nie ta para”** dla pary „prawie tej kwoty” sprzed startu: **rekomendacja:** zostaw (rzadkie; wrócić, gdy się zdarzy).
4. **P4 komunikat „Raty celów: 0,00 zł – … bufor lub fundusz nie były pełne”** (odbiór, T909): **rekomendacja:** mówić, która
   warstwa i ile brakowało na początku miesiąca, np. „fundusz awaryjny: 40 403,94 zł z <cel> zł” (R10, R9) – zmiana tekstu
   i małe pole w logu silnika (przegląd max).
Synchronizacja (`docs/dryf/naprawy.md`):
5. **Poz. 19 „Otwórz inny folder…”, gdy bieżący zniknął na dobre, a są niezapisane zmiany:** dziś odmowa bez końca.
   **Rekomendacja:** jak ICTTJ 1.38.0 – „N niezapisanych zmian przepadnie – Otwórz mimo to / Anuluj” (R13, „Zamknij mimo to”).
6. Wiersz pliku nieczytelnego w Synchronizacji nadal czerwony – **rekomendacja:** wyciszyć jak baner D125 (R4, R21).
7. „Scal…” bez bazy przy samej zmianie kolejności – **rekomendacja:** zdanie, że scalona wersja weźmie kolejność z kopii.
8. Historia i karta przy zmianie kolejności „N pozycji → N pozycji” – **rekomendacja:** „kolejność zmieniona” (R10, R15).
Odbiór maszynowy (`docs/odbior-maszynowy/raport.md`, „Pytania na później”; 2, 3, 9, 10 – zrobione w 1.27.0):
9. **Okno 1024 px:** **rekomendacja:** Operacje poniżej ok. 1200 px – edytor jako panel wysuwany nad listą (co najmniej wąska
   lista z kwotą nigdy nieuciętą); Sankey – krótkie stałe nazwy środkowych węzłów (R10, R20). Makiety przed zmianą (K9).
10. Kolumna „Oznaczenia” w Operacjach (1280 px ok. 84 px – widać „domownik…”): **rekomendacja:** szersza kosztem Notatki
    i Tagów (często pustych) – sprawa układu, makieta.
11. „Zakup w nocy” (SW.20) – **rekomendacja:** zostawić znacznik, poprawić zdanie specyfikacji (R8).
12. Progi ostrzeżenia o kopiach (powiadomienie od 3 dni, Ustawienia od 4) – **rekomendacja:** jeden próg ≥ 3 dni i wiek
    ostatniej znanej kopii (R10).
13. „Od jutra dziennie: —” ostatniego dnia miesiąca – **rekomendacja:** przydział nowego miesiąca z dopiskiem „nowy miesiąc”.
14. „Nadwyżka miesiąca” – dwie liczby w Raportach – **rekomendacja:** węzeł przepływu „Bilans miesiąca” (R10, R4).
15. Wskazówka o polskim głosie – **rekomendacja:** jedna linia w Ustawieniach → Powiadomienia i dźwięki.
16. Niebieskie pola wyboru – **rekomendacja:** jedna reguła `accent-color` (zielony akcent 6a) – wygląd.
17. Zbiorcze powiadomienie wypłat ICTTJ prowadzi na Pulpit – **rekomendacja:** zostawić.

## Naprawy po przeglądzie poprawności (22.12.2026, 1.27.1) – kontrakt i wpis

Gałąź `claude/naprawy-przegladu-fi` (sesja pomocnicza orkiestratora, polecenie użytkownika „Napraw FI teraz”; bez PR,
scalania i wydania). Baza: `claude/przeglad-poprawnosci-fi` @ 952f8cd. Pula T912–T951, D132–D137. Raport napraw (id → test
→ T → runda przeglądu, nienaprawione z powodem): `docs/przeglad-poprawnosci/naprawy.md`.

| Krok | Zakres | Wykonawca · przegląd | T |
| --- | --- | --- | --- |
| g1 | Grupa 1 – FOL-1, FOL-4, SCH-2, STO-2, TEL-2, TEL-3 + SCH-1, TSY-1 (synchronizacja, D103) | opus xhigh · xhigh | T912–T919 |
| g2 | Grupa 2 – RAP-1, PLN-1, PLN-2, KRE-1, WAR-1 + KRE-2, RAP-2, RAP-3 | opus max · max | T920–T925 |
| g3 | Grupa 3 – WAR-2, DOK-1, DOK-2, DOK-3, ICT-1, ICT-2, STO-1 (+ granica z przeglądu) | opus max · max | T928–T935 |
| g6 | Grupa 6 – AKT-1, AKT-2 (M-2), POW-1, POW-2, KOP-1, EKR-1, EKR-2, EKS-1, EKS-2 | sonnet high · high | T936–T944 |
| g7 | Silnik drobne – ZWR-3, ZWR-1 (E2-6), E1-2, E1-5 (z grupy 6 – silnik pieniędzy, D103) | opus max · max | T948–T951 |

### Wpis 1.27.1
- **Zakres:** 34 znaleziska naprawione (lista w `naprawy.md`); nienaprawione: POW-1 i WAR-2 dla działających budżetów
  (pytania niżej), grupy 4–5 (DOM-*, IMR-*, IMP-*, TEL-1 – czekają na odpowiedzi). Testy z `tests/audyt/` przeniesione
  do `tests/unit|fs|mobile` jako zwykłe `it`; `tsconfig.audyt.json` – tylko obszary z testami.
- **iPhone:** zmiany w kodzie web telefonu (host, synchronizacja, ekran folderu), część natywna (Capacitor) bez zmian.
- **Testy (Linux, Node 22.24):** typecheck, `npm test` 381 plików / 3762 zielonych (3 pominięte), build, E2E komputera
  190/190 (`system.spec.ts:195` czerwony tylko przy wersji podbitej w trakcie biegu – po przebudowie 6/6), E2E telefonu 66
  + 11 pominiętych, `typecheck:audyt`, `check-context` – zielone. Audyt: 12 plików w `tests/audyt/[A-Z]*` (grupy 4–5, POW-1).
- **Przegląd:** g6 R1 high: 1 – important 1 (cofnięte do pytania) · g1 R1 xhigh: 4 important; R2: 1 important; R3: 0 ·
  g2 R1 max: important 2, nit 2; R2: important 2, pre_existing 2, nit 2; R3: important 1, pre_existing 5 · g3 R1 max:
  important 1, pre_existing 3; R2: important 1, pre_existing 3, nit 1; R3: important 2, pre_existing 2, nit 4 · g7 R1 max:
  important 1, pre_existing 1, nit 1; R2: pre_existing 1, nit 1. Poprawki po R3 (g2, g3) bez 4. rundy – z testami.
- **Czas:** ok. 3 h (wykonawcy równolegle: g6 5 min, g1 18 + 6 + 2 min, g7 18 + 8 min, g2 30 + 9 + 9 + 2 min, g3 45 + 15
  + 26 + 10 min).
- **Uwagi na później:** `docs/przeglad-poprawnosci/naprawy.md`, sekcja „Uwagi na później”.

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
| **1.27.0** | Paczka autonomiczna: zależności, testy własności, dryf, silnik, odbiór maszynowy + poprawki (T843–T911) | Opus 5.5 + wykonawcy Opus / Sonnet | high / xhigh | 2 h | 1.27.0 | – | ✅ PR #99 |
| **1.27.1** | Naprawy po przeglądzie poprawności – grupy 1, 2, 3, 6 (T912–T951, D132–D137) | Opus 5.5 + wykonawcy Opus max / xhigh, Sonnet | high / max | 3 h | 1.27.1 | – | ✅ gałąź `claude/naprawy-przegladu-fi` (PR – orkiestrator) |
| **1.27.2** | Grupy 4–5 przeglądu: domownicy, import i kopie | Opus 5.5 + wykonawcy Opus max / xhigh | max / xhigh | 2 h | 1.27.2 | odpowiedzi DOM-1, DOM-3, IMR-1, IMR-2 | czeka |
