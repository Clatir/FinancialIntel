# Financial Intel – postęp

Stan bieżący, kolejka i komunikat przed najbliższą grupą. Zakończone etapy, ich wpisy i pomiary: do 1.15.4 –
`docs/archiwum/postep-do-1.15.md`, audyt 1.15.4 i grupy po nim – `docs/archiwum/postep-od-1.15.4.md` (Grep po wersji,
grupie albo identyfikatorze). Po wydaniu wpisy grupy przenoś do archiwum – tutaj zostaje stan (≤ 20 KB, sprawdza CI – D103).
Odwołania „`docs/postep.md` „…”” w starszych dokumentach i komentarzach (sekcje do 1.15.1 i audyt) prowadzą do archiwum.

## Teraz

- **Wersja:** gotowa **1.28.0** („Odpowiedzi 22.12”) na gałęzi `claude/paczka-odpowiedzi-fi` (sesja pomocnicza
  orkiestratora; PR, scalenie i wydanie – orkiestrator). 1.27.1 scalona PR #100.
- **Następne numery:** D165, T990 (pula paczki T952–T989; wolne: T926, T927, T938, T945–T947, T903, T898, T899,
  T887–T889, T854–T869).
- **Dalej:** PR, scalenie i wydanie 1.28.0 (orkiestrator).
- **Czeka na użytkownika:**
  - Odbiór: punkty „zostaje dla Ciebie” po odbiorze maszynowym (`docs/audyt/maszyna.md` i `ty.md`, sekcja 0; raport
    `docs/odbior-maszynowy/raport.md`, „Zostaje dla Ciebie” A–E, ok. 7 h) i nowe punkty po 1.27.0 (`ty.md`, sekcja 3).
  - iPhone: rozpoznawanie zrzutu przez `capacitor://`, pamięć, HEIC; `journal.json` ICTTJ na OneDrive (Z-2, Q14);
    klawiatura i pęk kluczy; najstarszy iPhone (iOS 16) i tryb ciemny po zmianie minifikacji CSS.
  - Pytania klasy (c) – sekcja „Pytania” niżej; punkty odbioru 1.28.0 – `docs/audyt/ty.md`, sekcja 4.
- **Wznowienie:** Node z `.tools\node-v24.21.0-win-x64` na początku `PATH` (sekcja „Otwarte”).

## Do przejrzenia (profil decyzji, D121)
Pusto – D151–D160 przejrzane 23.12.2026: „zostaw wszystkie” (D164; D151 i D154 jawnie).

## Pytania (klasa c)
Pusto – odpowiedzi 23.12.2026 (D161–D164) zrobione w 1.28.0.

## Paczka 1.28.0 „Odpowiedzi 22.12” – kontrakt (D138–D149)

Gałąź `claude/paczka-odpowiedzi-fi`, baza `claude/odpowiedzi-fi` @ 8e9243f. Wykonawcy równolegle w osobnych drzewach
(`general-purpose` z modelem i effort z tabeli; agentów globalnych w chmurze brak). Każda poprawka z testem, który na
starym kodzie pada; testy z `tests/audyt/<obszar>/` przenieś do `tests/unit|fs|mobile` jako zwykłe `it` (plik w audycie
usuń). Wpisy do rejestrów, CHANGELOG, wersja – sesja główna; wykonawca podaje w raporcie T (z puli) i ewentualne
decyzje klasy (b)/(c).

| Krok | Zakres | Wykonawca · przegląd | T |
| --- | --- | --- | --- |
| w1 | Domownicy: DOM-1 (D138), DOM-2, DOM-3 (D139), DOM-4, DOM-5 (raport rozdz. „Szczegóły”), P1 wariant B (D144; `docs/silnik-poprawki-raport.md` rozdz. 5, test „W-H1b z kolejną wpłatą”) – `calc/repayments.ts`, `calc/household.ts`, `calc/fleet.ts` (`householdBefore`, `rebaseOpenings`) | opus max · max | T952–T957 |
| w2 | Silnik drobne: P2 (D145, plan spłaty „—” > 100 mld zł), P3 (D146, „to nie ta para” dla pary „prawie tej kwoty” sprzed startu), P4 (D147, komunikat „Raty celów: 0,00 zł” z warstwą i brakiem), D143 (jednorazowa propozycja „Saldo Gotówki na start: 0 zł” z podglądem skutku i „Cofnij”, tylko gdy dotyczy – WAR-2 w działających budżetach) | opus max · max | T958–T963 |
| w3 | Import i kopie: IMR-1 (D140), IMR-2 (D141), IMR-3, IMP-1, IMP-2, TEL-1 + POW-1 (D142) | opus xhigh · xhigh | T964–T971 |
| w4 | Synchronizacja (D148, `docs/dryf/naprawy.md` „Pytania na później” 1–4): „Otwórz inny folder…” z „N niezapisanych zmian przepadnie – Otwórz mimo to / Anuluj” (wzór ICTTJ 1.38.0, tylko odczyt przez `gh api`), wyciszony wiersz nieczytelnego pliku (jak baner D125), zdanie w „Scal…”, „kolejność zmieniona” w Historii i karcie | opus xhigh · xhigh | T972–T975 |
| w5 | Odbiór maszynowy (D149, `docs/odbior-maszynowy/raport.md` „Pytania na później” 1, 4–8, 11): panel wysuwany edytora Operacji < ok. 1200 px, krótkie nazwy węzłów Sankeya, szersza „Oznaczenia”, zdanie specyfikacji „Zakup w nocy”, jeden próg kopii ≥ 3 dni z wiekiem kopii, „Od jutra dziennie” ostatniego dnia z „nowy miesiąc”, „Bilans miesiąca”, linia o polskim głosie, `accent-color` (komputer i telefon) | sonnet high · high | T976–T984 |

Miejsca styku: w3 (`notify.ts`) i w5 (Ustawienia → Powiadomienia); w4 i w5 (`src/main/index.ts` – ostrzeżenie o kopiach);
w1 i w2 (`calc/fleet.ts`) – scalanie w sesji głównej.

### Wpis 1.28.0
- **Zakres:** wszystko z D138–D149 i odpowiedzi 23.12 (D161 – propozycja salda na start dla każdego konta, D162 –
  „Pomiń wpis” zatrzymuje parę „prawie tej kwoty”; T985–T989) zrobione: DOM-1…5 i P1 (w1), P2, P3, P4, D143 (w2), IMR-1…3, IMP-1, IMP-2, TEL-1,
  POW-1 (w3), synchronizacja D148 (w4), odbiór maszynowy D149 (w5). Testy z `tests/audyt/[A-Z]*` przeniesione jako zwykłe
  `it` (audyt bez obszarów). Decyzje według profilu D151–D160 („Do przejrzenia”; D151, D154 – jawna odpowiedź), T952–T984.
  `.claude/rules/silnik.md` przy limicie – rozliczenia z domownikami wydzielone do `silnik-domownicy.md`.
- **iPhone:** zmiany w kodzie web telefonu (silnik, propozycja salda Gotówki, lustro `.history`, wieczór, wykresy);
  część natywna (Capacitor) bez zmian.
- **Testy (Linux, Node 22.24):** typecheck, `npm test` 400 plików / 3909 zielonych (3 pominięte), build, E2E komputera
  195/197 → 2 czerwone przez D142 (`eveningTime '00:00'`) poprawione (`eveningDueNow`, 4/4 + `system.spec` 10/10 po
  podbiciu wersji; gałąź nocna 00:00–04:59 sprawdzona tylko testami jednostkowymi), E2E telefonu 68 + 11 pominiętych,
  `typecheck:audyt`, `test:wyrocznia` (46/46), `check-context` – zielone. Lint – w projekcie brak skryptu.
- **Przegląd:** w3 R1 xhigh: important 3, poprawione 3; R2: important 2, poprawione 2; R3: 0 · w4 R1 xhigh: important 1,
  poprawione 1; R2: 0 · w1 R1 max: important 1, nit 3 – poprawione 3, na później 1; R2 max (w1+w2): important 3,
  pre_existing 1, nit 2 – poprawione 5, do przejrzenia 1 (D151); R3 max w1: important 1, pre_existing 1, nit 1 –
  poprawione 2, na później 1 · w2 R1 max: important 2, nit 2, poprawione 4; R3 max w2: important 1, nit 2, poprawione 3 ·
  w5 R1 high: important 4, poprawione 4; R2: important 2, poprawione 2; R3: important 1, poprawione (sesja główna, z testem).
  Poprawki po R3 bez 4. rundy – z testami.
- **Czas:** ok. 4,5 h (wykonawcy równolegle; najdłużej w1 i w2 – ok. 55 min + trzy rundy poprawek).
- **Przegląd D161–D162 (w2b):** R1 max: important 2, nit 5 – poprawione 5 (2 nit to CHANGELOG i rejestr – sesja główna); R2 max:
  important 4, pre_existing 3, nit 2 – poprawione 9; R3 max: important 2, pre_existing 2, nit 3 – poprawione 6, na później 1.
- **Uwagi na później:** zachłanne parowanie pominiętych wpisów z wolnymi operacjami (bez ścieżki powiększającej, jak DOK-1);
  „Spłać” na jawnej zaliczce w przelewie wskazującym saldo innej osoby – pieniądze czekają
  (dopasowanie po osobie jak `moreSureCovers`); `freeAdvance` w `repayments.ts:356` zawyża dostępne pieniądze operacji
  z rezerwacją i czekającymi pieniędzmi (pre_existing); wyrocznia `tests/audyt/wyrocznia/lib/silnik.mjs` nie zna D138,
  D144; TEL-1 – plik usunięcia, którego OneDrive nie oddał, nieznany telefonowi do ponowienia; panel < 1200 px przy
  1024×768 zasłania też część paska zaznaczonych; strażnik `s === store` w `main` (kopie) bez testu; laboratorium
  `tests/audyt/dw-10`, `dw-18`, `ry-3`, `ry-5` z dawną godziną wieczoru; commity wykonawcy w5 mają stopkę Sonnet,
  tytuł jednego commita w4 bez polskich znaków (bez force-push).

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
| **1.28.0** | Odpowiedzi 22.12: grupy 4–5 przeglądu, silnik drobne, synchronizacja, odbiór maszynowy (D138–D149, T952–T984) | Opus 5.5 + wykonawcy Opus max / xhigh, Sonnet | max / xhigh / high | 3 h | 1.28.0 | – | ✅ gałąź `claude/paczka-odpowiedzi-fi` (PR – orkiestrator) |
