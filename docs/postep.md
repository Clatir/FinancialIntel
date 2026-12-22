# Financial Intel – postęp

Stan bieżący, kolejka i komunikat przed najbliższą grupą. Zakończone etapy, ich wpisy i pomiary: do 1.15.4 –
`docs/archiwum/postep-do-1.15.md`, audyt 1.15.4 i grupy po nim – `docs/archiwum/postep-od-1.15.4.md` (Grep po wersji,
grupie albo identyfikatorze). Po wydaniu wpisy grupy przenoś do archiwum – tutaj zostaje stan (≤ 20 KB, sprawdza CI – D103).
Odwołania „`docs/postep.md` „…”” w starszych dokumentach i komentarzach (sekcje do 1.15.1 i audyt) prowadzą do archiwum.

## Teraz

- **Wersja:** gotowa **1.28.0** („Odpowiedzi 22.12”) na gałęzi `claude/paczka-odpowiedzi-fi` (sesja pomocnicza
  orkiestratora; PR, scalenie i wydanie – orkiestrator). 1.27.1 scalona PR #100.
- **Następne numery:** D151, T985 (pula paczki T952–T984; wolne: T926, T927, T938, T945–T947, T903, T898, T899,
  T887–T889, T854–T869).
- **Dalej:** PR, scalenie i wydanie 1.28.0 (orkiestrator); potem „Do przejrzenia” (D151–D160) i nowe pytania niżej
  (jedna seria).
- **Czeka na użytkownika:**
  - Odbiór: punkty „zostaje dla Ciebie” po odbiorze maszynowym (`docs/audyt/maszyna.md` i `ty.md`, sekcja 0; raport
    `docs/odbior-maszynowy/raport.md`, „Zostaje dla Ciebie” A–E, ok. 7 h) i nowe punkty po 1.27.0 (`ty.md`, sekcja 3).
  - iPhone: rozpoznawanie zrzutu przez `capacitor://`, pamięć, HEIC; `journal.json` ICTTJ na OneDrive (Z-2, Q14);
    klawiatura i pęk kluczy; najstarszy iPhone (iOS 16) i tryb ciemny po zmianie minifikacji CSS.
  - Pytania klasy (c) – sekcja „Pytania” niżej; punkty odbioru 1.28.0 – `docs/audyt/ty.md`, sekcja 4.
- **Wznowienie:** Node z `.tools\node-v24.21.0-win-x64` na początku `PATH` (sekcja „Otwarte”).

## Do przejrzenia (profil decyzji, D121)
Paczka 1.28.0 (rejestr `docs/decyzje.md`; cofnięcie – jedna zmiana w następnym wydaniu, bez migracji):
- **D151** (jawna odpowiedź – rozliczenia) zakres D144: czekające pieniądze najpierw tylko przy wskazaniu przyszłego zakupu
  po kupionym · alternatywa: także wpłata wskazująca same kupione zakupy (wtedy „do przypisania” znika, kwoty te same).
- **D152** saldo na start w Ustawieniach → Domownicy – dwa pola · alternatywa: jedno pole z przełącznikiem rodzaju.
- **D153** propozycja salda Gotówki – linia z „×” na Pulpicie · alternatywa: Ustawienia → Konta.
- **D154** (jawna odpowiedź – granica ICTTJ) „to nie ta para” także w oknie podziału po starcie · alternatywa: tylko lista
  sprzed startu.
- **D155** komunikat rat celów tylko z prawdziwą przyczyną · alternatywa: dawny ogólny tekst w pozostałych przypadkach.
- **D156** okno „Niezapisane zmiany” przy zmianie folderu (teksty, akcent) · alternatywa: inne brzmienie.
- **D157** zdanie o kolejności w „Scal…” także obok innych różnic; „kolejność zmieniona” tylko przy samej kolejności.
- **D158** późny wieczór: teksty bez zmian, „Dopisz” na dzień wieczoru bez godziny.
- **D159** scalenie duplikatu łączy tagi obu kopii · alternatywa: tagi kopii tylko przy braku własnych.
- **D160** szczegóły odbioru maszynowego (panel < 1200 px: „×”, Esc, ≥ 440 px; „Miesiąc” / „Budżet”; wiek kopii
  w dniach kalendarzowych; „nowy miesiąc”; wskazówka o głosie; `accent-color` z suwakami i opcjami).

## Pytania (klasa c)
Odpowiedzi 22.12.2026: D138–D150 – zrobione w 1.28.0. Nowe po 1.28.0 (do kwestionariusza; brak odpowiedzi = rekomendacja):
1. **Konta inne niż gotówka** bez salda otwarcia z historią sprzed startu (np. zarchiwizowane konto bankowe) – budżet
   nadal liczy całą ich historię do pieniędzy startu. **Rekomendacja:** ta sama jednorazowa propozycja „saldo na start:
   0 zł” także dla nich (R4; kreator od 1.27.1 zapisuje im 0 zł – T928).
2. **„Pomiń wpis” przy parze „prawie tej kwoty”** zostawia operację jako „bez wpisu w ICTTJ” z przypomnieniem, choć
   podpowiedź mówi „bez przypominania” (pominięty wpis zatrzymuje tylko parę dokładną – N45). **Rekomendacja:**
   zatrzymywać też parę „prawie tej kwoty” (R10 – tekst prawdziwy).
3. **Zmiana folderu, gdy folder jest, ale nie przyjmuje zapisów** (brak prawa zapisu) – dziś odmowa. **Rekomendacja:**
   zostawić odmowę (pytanie D148 tylko przy folderze niedostępnym; R1 wyjątek – ochrona danych).
4. **Zwrot towaru domownika z jawnym rodzajem / wpłata wskazująca same kupione zakupy przy czekających pieniądzach**
   (D151) – rozszerzyć D144? **Rekomendacja:** zostawić jak w D151 (kwoty te same, wybór użytkownika w „Przypisz
   zwrot…” zostaje).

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
- **Zakres:** wszystko z D138–D149 zrobione: DOM-1…5 i P1 (w1), P2, P3, P4, D143 (w2), IMR-1…3, IMP-1, IMP-2, TEL-1,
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
- **Uwagi na później:** „Spłać” na jawnej zaliczce w przelewie wskazującym saldo innej osoby – pieniądze czekają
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
