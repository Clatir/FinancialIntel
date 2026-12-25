# Financial Intel – postęp

Stan bieżący, kolejka i komunikat przed najbliższą grupą. Zakończone etapy, ich wpisy i pomiary: do 1.15.4 –
`docs/archiwum/postep-do-1.15.md`, audyt 1.15.4 i grupy po nim – `docs/archiwum/postep-od-1.15.4.md` (Grep po wersji,
grupie albo identyfikatorze). Po wydaniu wpisy grupy przenoś do archiwum – tutaj zostaje stan (≤ 20 KB, sprawdza CI – D103).
Odwołania „`docs/postep.md` „…”” w starszych dokumentach i komentarzach (sekcje do 1.15.1 i audyt) prowadzą do archiwum.

## Teraz

- **Wersja:** wydana **1.28.0** (PR #102 / #103); w toku **1.29.0** „Mniej kliknięć” (D167) – sekcja grupy niżej.
- **Następne numery:** D175, T1092 (z puli grupy zostały T999, T1018, T1019, T1026, T1041, T1046; wolne: T926, T927, T938, T945–T947, T903, T898, T899,
  T887–T889, T854–T869).
- **Dalej:** CI na PR, scalenie, wydanie 1.29.0; potem bez zaplanowanej grupy (D67).
- **Czeka na użytkownika:**
  - Odbiór: punkty „zostaje dla Ciebie” po odbiorze maszynowym (`docs/audyt/maszyna.md` i `ty.md`, sekcja 0; raport
    `docs/odbior-maszynowy/raport.md`, „Zostaje dla Ciebie” A–E, ok. 7 h) i nowe punkty po 1.27.0 (`ty.md`, sekcja 3).
  - iPhone: rozpoznawanie zrzutu przez `capacitor://`, pamięć, HEIC; `journal.json` ICTTJ na OneDrive (Z-2, Q14);
    klawiatura i pęk kluczy; najstarszy iPhone (iOS 16) i tryb ciemny po zmianie minifikacji CSS.
  - Punkty odbioru 1.28.0 i 1.29.0 – `docs/audyt/ty.md`, sekcje 4 i 5; skrót do wpisu i odnawianie podpisu AltStore na iPhonie
    (Więcej → Telefon).
- **Wznowienie:** Node z `.tools\node-v24.21.0-win-x64` na początku `PATH` (sekcja „Otwarte”).

## Do przejrzenia (profil decyzji, D121)
Po 1.29.0 (D168–D174); co zobaczysz · alternatywa. Bez odpowiedzi do startu następnej grupy – „zostaw”. Każdą zmienia jedna stała albo jeden warunek.
1. Pełny podgląd importu otwiera się sam od 150 operacji · inny próg (D169).
2. Po jednej poprawce kategorii w sieci sklepów następny import raz pyta · od razu bierze ostatnią (D169).
3. „sport?” w „Wszystkie” otwiera listę kategorii · zapis od razu (D169).
4. „Powtórz ostatni” w szybkim wpisie tylko wypełnia · zapis od razu (D168).
5. „Popraw” w komunikacie po zapisie tylko na telefonie · wszędzie (D168).
6. „Ze zrzutu ekranu” to przycisk w pasku szybkiego wpisu · przytrzymanie „+” (D168).
7. Wieczorne powiadomienie na komputerze otwiera samo okno szybkiego wpisu · całą aplikację (D168).
8. Tekst wiersza w „Do zrobienia” prowadzi do pełnego ekranu · wiersz bez kliknięcia (D170).
9. „Do wiadomości” (bez licznika): „Firewall wyłączony”, koniec opłaty, PIT-38, konflikty folderu na telefonie · w liczniku (D170).
10. Karta „Nowy miesiąc” w lewej kolumnie nad „Ten miesiąc” · na całą szerokość (D171).
11. Gdy kwoty karty zmieniły się przed kliknięciem, nic się nie zapisuje · zapis z nowymi (D171).
12. „Jak ostatnio” ukryte, gdy ostatnio wszystko poszło do bufora · zawsze dwa przyciski (D172).
13. Pod kwotą dnia „mBank: wczytano do 20.12” · „mBank wczytany do 20.12” (D172).
14. Aplikacja zainstalowana dla wszystkich użytkowników nie aktualizuje się sama przy starcie · z pytaniem Windows o zgodę (D173).
15. Tryb jasny / ciemny w Ctrl+K to wybór z trzech · przełącznik (D173).

## Pytania (klasa c)
Pusto – odpowiedzi 23.12.2026 (D161–D164) zrobione w 1.28.0.

## Grupa 1.29.0 „Mniej kliknięć” (D167)

Zatwierdzone 24.12.2026 w raporcie „Mniej kliknięć”: nurt „Najpierw Twoja zgoda” – 29 × Tak, 8 × Nie (D167). Gałąź
`claude/project-thread-dlkb9j`, jeden PR, jedno wydanie. Treść każdej pozycji (co ma się stać, wariant) – D167; kontrakty
kroków z dowodami w kodzie i opisem makiet – wspólny folder projektu, `przeglad-klikniec/wdrozenie/`. Wykonawcy
w osobnych drzewach (`general-purpose` z effort z tabeli, `.claude/wykonawca.md`), scala sesja główna.

| Krok | Zakres (id pozycji z D167) | Fala | Wykonawca · przegląd | T |
| --- | --- | --- | --- | --- |
| k1 | Import – silnik: D3, trzy podpowiedzi kategorii (wspólne), usterki importu (podwójna opłata, wpis z BLIK, zaliczka, historia rachunku) | 1 | opus max · max | T991–T999 |
| k2 | Powiadomienia: P2, P4, próg importu 3 / 7 / 14, niedziela jednym dymkiem, usterki powiadomień | 1 | opus xhigh · high | T1000–T1005 |
| k3 | Szybki wpis – logika: D1, D2, P1, P3, pole kwoty, kafle, usterki wpisu | 1 | opus xhigh · high | T1006–T1012 |
| k4 | Plan miesiąca i stałe koszty: A1, A4, pensja z „Cofnij”, „Pokryj z koperty”, dawne nazwy | 1 | opus xhigh · xhigh | T1013–T1019 |
| k5 | Salda i domownicy: W8, A5 (panel, lista) | 1 | opus max · max | T1020–T1026 |
| k6 | Aktualizacja przy starcie Windows (O1), konflikty (O2) | 1 | opus xhigh · xhigh | T1027–T1032 |
| k7 | Szybki wpis – ekran: W2, P5 (wpis), D6, A5 (wpis) | 2 | opus xhigh · high | T1033–T1039 |
| k8 | Operacje: W4, P5, „?” z P3, „Do uzupełnienia” z zaległymi i „Pokaż tylko” (O4) | 2 | opus xhigh · high | T1040–T1046 |
| k9 | Ekran importu: W3, D5 | 2 | opus xhigh · xhigh | T1047–T1052 |
| k10 | Jedna lista spraw: W1, P6, A2, podwójnie zgłoszona opłata | 2 | opus max · max | T1053–T1062 |
| k11 | Ctrl+K (O3), Analizy, zapis plików i usunięte wpisy (O4) | 2 | opus high · high | T1063–T1068 |
| k12 | Karta „Nowy miesiąc”: W6 | 3 | opus xhigh · xhigh | T1069–T1073 |
| k13 | iPhone: T2, T3, T4, usterki telefonu, instrukcja | 3 | opus xhigh · xhigh | T1074–T1080 |

### Wpis 1.29.0
- **Zakres:** 29 pozycji i 29 usterek z D167 (k1–k13) zrobione. Decyzje według profilu D168–D174 („Do przejrzenia”), T991–T1091. Po przeglądzie doszły:
  ten sam wpis z dwóch urządzeń to jeden rekord (stałe id), „Cofnij” sprawdza potwierdzone saldo i nie zostawia połowy, drugi klik dwukliku i przytrzymany
  Enter niczego nie zapisują, telefon pamięta własne usunięcie bez odpowiedzi.
- **iPhone:** zmiana części natywnej – skrót (App Intents, ekran blokady, przycisk czynności) i wybór zdjęcia; wymaga aktualizacji w AltStore.
- **Testy (Linux, Node 22.24):** typecheck, `npm test` 439 plików / 4609 zielonych (3 pominięte), build, pełne E2E komputera 260/260, pełne E2E
  telefonu 108 + 11 pominiętych (zrzuty), `typecheck:audyt`, `test:wyrocznia` (46/46, 1 pominięty), `check-context`, `check-code` – zielone. Cicha
  instalacja na Windows, WebKit i kompilacja Swift – CI.
- **Przegląd:** R1 xhigh (całość `main...HEAD`, potem obszarami): important 23, poprawione 23 · R2 xhigh (poprawki): important 8, poprawione 8 · R3 xhigh
  (poprawki R2): important 9, poprawione 9 – dochodzenie po historii OneDrive usunięte zamiast łatania · R4 xhigh (poprawki R3; trzecia znalazła important):
  important 7, poprawione 6, na później 1 (dawne, T1088). Poprawki po R4 bez piątej rundy – z testami i symulacją synchronizacji (8000 losowych przebiegów).
  CI, runda 1 (jeden push poprawek): fokus nowego formularza gubił pierwsze klawisze, w oknie 1024 px edytor zasłaniał pasek zaznaczonych,
  a panel „Zmień inne…” wystawał poza okno; remis milisekund w teście.
  Wniosek: pierwsze R1 na całości dało 2 uwagi, podział na obszary – 21 następnych; duży diff dziel od razu.
- **Czas:** ok. 13 h (13 kroków równolegle ok. 6 h, przegląd i poprawki ok. 7 h; plan 6 h).
- **Uwagi na później:** przy 150 tys. operacji zapis notatki 3,2–3,4 s, kwoty 2,2–2,4 s; laboratoria `tests/audyt`, `tests/odbior-maszynowy` częściowo
  nieaktualne (poza CI); „Wykonaj teraz” z nowym odbiorcą i zakup ponad kopertę planową dają też wiersz „nowy kontrahent”; ukryty dawny panel „Powiadomienia”
  zostaje w pamięci układu; licznik spraw może wzrosnąć ok. 10 s po starcie; panel „Podział wpływu” na Pulpicie pokazuje też wpływ z karty; `LootForm` po
  kwocie nie do odczytania zapisuje poprzednią (`useRefusedAmount`); „Zapłacone (kwota, dziś)” po zmianie ceny może zostawić termin zaległy; „Cofnij”
  w `addOtherSide` bez sprawdzenia salda, w `cashStart`, `undockDelivery`, `removeExtraDockings` przy odmowie jednego pliku – połowa; znaki wpisane w chwili
  zapisu szybkiego wpisu mogą zginąć; „×” osoby we „Wspólnie” (`ShareEditor`, `key={i}`) – dwuklik; przytrzymany Esc zamyka dwa pytania; „Dodaj ze zrzutu
  ekranu” opuszczony w trakcie wczytywania blokuje nowy wybór do nadejścia zdjęcia; płatność wysłana z telefonu bez odpowiedzi i zaraz usunięta na
  komputerze może wrócić (T572, T1088).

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
| **1.28.0** | Odpowiedzi 22.12: grupy 4–5 przeglądu, silnik drobne, synchronizacja, odbiór maszynowy (D138–D149, T952–T984) | Opus 5.5 + wykonawcy Opus max / xhigh, Sonnet | max / xhigh / high | 3 h | 1.28.0 | – | ✅ PR #102 / #103 |
| **1.29.0** | „Mniej kliknięć” (D167): 29 pozycji i 29 usterek w 13 krokach | Opus + wykonawcy | max / xhigh / high | 13 h (plan 6 h) | 1.29.0 | – | PR otwarty |
