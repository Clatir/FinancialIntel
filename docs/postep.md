# Financial Intel – postęp

Stan bieżący, kolejka i komunikat przed najbliższą grupą. Zakończone etapy, ich wpisy i pomiary: do 1.15.4 –
`docs/archiwum/postep-do-1.15.md`, audyt 1.15.4 i grupy po nim – `docs/archiwum/postep-od-1.15.4.md` (Grep po wersji,
grupie albo identyfikatorze). Po wydaniu wpisy grupy przenoś do archiwum – tutaj zostaje stan (≤ 20 KB, sprawdza CI – D103).
Odwołania „`docs/postep.md` „…”” w starszych dokumentach i komentarzach (sekcje do 1.15.1 i audyt) prowadzą do archiwum.

**Stan (06.12.2026):** **1.24.0 wydane** (06.12.2026, PR #81, z `.ipa`) – praca autonomiczna z 05.12.2026 (D108):
CI i zasady z RegulatedDay (PR #78), 1.22.0 odporność telefonu (PR #79), 1.23.0 ekrany iD + iE (PR #80), 1.24.0
dokowanie z ICTTJ i zapisy w tle + przegląd całości telefonu (PR #81). Wpisy tych grup – archiwum `postep-od-1.15.4.md`
(Grep „Grupa 1.22.0”, „Grupa 1.23.0”, „Grupa 1.24.0”, „CI i zasady z RegulatedDay”). Port na iPhone'a kompletny (iA–iE).
**Do sprawdzenia na prawdziwym iPhonie:** wyszukiwanie `journal.json` ICTTJ na OneDrive, tabele `YearPlan` / `Payoff`,
klawiatura i pęk kluczy (WebKit i Swift sprawdza tylko CI macOS).

## Przegląd całości po 1.24.0 (06.12.2026) – bez wersji, bez zmian w kodzie

- Wieloagentowy przegląd komputera i telefonu (16 recenzentów, 6 weryfikatorów, nadzór Fable): **`docs/przeglad-1.24.0.md`**
  (priorytety, pytania z rekomendacją, podział napraw G1–G6, założenia), szczegóły w `docs/przeglad-1.24.0/`.
- Wynik po weryfikacji: critical 1 (U-1 – Enter na telefonie zapisuje ukryty szkic szybkiego wpisu), high 3 (E3-1 kurs
  gubi boje wpływów, E2-1 cofnięcie „Rozliczenia od” gubi dług domownika, U-2 „»” w Planie kampanii na telefonie), medium 23.
- **Następny krok:** sesja napraw (Opus – orkiestrator) zaczyna od grupy G1; Z-2 i Q13–Q14 wymagają użytkownika.

## Naprawy po przeglądzie 1.24.0 (06.12.2026, D108, D112) – kolejka

Orkiestrator Opus 5.5 · high (sesja główna), wykonawcy z `.claude/agents/`, gałąź `claude/project-thread-n04q2i`
(wymóg środowiska), PR na grupę. Numery z góry: wersje i T – G1 **1.24.1** T620–T629 · G2 **1.24.2** T630–T649 ·
G3 **1.24.3** T650–T664 · G4 **1.24.4** T665–T679 · G5 **1.24.5** T680–T699 · G6 (z G5 albo bez wersji) T700–T714.
Do użytkownika na koniec: Z-2 i Q14 (skrypt na prawdziwym OneDrive, folder ICTTJ na iPhonie), Q13 (decyzje T z 05–06.12).

### Grupa 1.24.1 – G1 pilne (U-1, U-2, E3-1, E2-1, H-5 + M-3 a + M-4; D112 Q7; T620–T628, 06.12.2026)

- Zakres: patrz kontrakt niżej. Wykonawcy równolegle w 5 drzewach `/home/claude/wt/g1-N`: U-1 Opus xhigh (12 min), U-2
  Sonnet high (4 min), E3-1 Opus max (16 min), E2-1 Opus max (18 min), H-5 Opus max (39 min); poprawki R1 (10 + 6 min),
  R2 (15 min).
- Testy: `npm test` 263 pliki, typecheck, build, E2E komputera, E2E telefonu (+ `phone-quick-keys`, `phone-yearplan`);
  każda poprawka z testem czerwonym bez niej (mutacje).
- **Przegląd:** R1 max (całość G1): 6 uwag – important 1 · pre_existing 1 · nit 4; poprawione 4 (pamięć „poza” po
  odmowie ICTTJ, „Cofnij” całość albo nic, tekst odmowy przez ICTTJ, asercje testów prognozy, CHANGELOG – wyjątek E3-2),
  na później 1. R2 max (poprawki R1): 2 uwagi – pre_existing 1 (wysyłka w toku do folderu ICTTJ – granica, poprawione:
  `beforePush`) · nit 1 (tekst dla dziennika w samym folderze – poprawione). Dalszych rund nie ma (D103).
- **Uwagi na później:** `ictjSetDir` / `reader.ts:45` mówią „brak pliku journal.json”, gdy plik jest, ale obcy;
  wyszukiwarka i kopia ICTTJ na telefonie (`find.ts`, `copy.ts`) rozpoznają ICTTJ po samej nazwie; folder przeniesiony do
  ICTTJ w trakcie samego wysyłania (między PUT) nie jest wykrywany; `quickAdd` w `PhoneHost` bez drugiej osłony
  `!quickVisible`; sukces zapisu z arkusza na telefonie bez toastu „Szybki wpis” (stopka „Zapisano.”); kolumna planu
  rocznego na telefonie szersza (134 px), martwe klasy `w-[…]` / `table-fixed` na telefonie.

### G1 – pilne (1.24.1) – kontrakt

| Krok | Zakres | Wykonawca · przegląd | T |
| --- | --- | --- | --- |
| G1-1 | U-1: Enter zapisuje ukryty szkic szybkiego wpisu na telefonie | `wykonawca-opus` · xhigh | T620 |
| G1-2 | U-2: „»” w Planie kampanii na telefonie – widoczny przycisk obok pola (Q7) | `wykonawca-sonnet` · high, przegląd xhigh | T621 |
| G1-3 | E3-1: boje wpływów w kursie (+ zalecenie 1 z `obszary/E3.md`: boje wychodzące i przychodzące osobno, wzór `LoanFlow`) | `wykonawca-opus` · max | T622–T623 |
| G1-4 | E2-1: cofnięcie „Rozliczenia od” na wcześniejszą datę gubi operacje `late`; akcja z toastem i „Cofnij” | `wykonawca-opus` · max | T624–T625 |
| G1-5 | H-5 + M-3 (a) + M-4: folder FI w folderze ICTTJ – telefon odmawia jak komputer; komputer sprawdza też sam folder; `insideIctj` rozpoznaje ICTTJ pewniej | `wykonawca-opus` · max | T626–T628 |

Gotowe, gdy: test z próby (`docs/przeglad-1.24.0/proby/…`) skopiowany do `tests/` pada na starym kodzie i przechodzi
na nowym; opis w `docs/przeglad-1.24.0/obszary/<OBSZAR>.md` i werdykt w `weryfikacja/W*.md` (werdykt wygrywa).

### Grupa 1.24.2 – G2 dane między urządzeniami (D-1, D-2, D-6, R2-1, R2-2, I2-1, S-3, S-7, Z-1, T418; D112 Q1; T630–T646)

- Zakres: kontrakt niżej. Wykonawcy Opus 5.5 · xhigh równolegle w 5 drzewach (10–15 min każdy) + trzy rundy poprawek
  po przeglądzie (po 3 wykonawców, 6–15 min). Nowe zachowanie (Q1): „Usuń kopię” przy kopii bez oryginału (T646).
- Testy: `npm test`, typecheck, build, E2E komputera i telefonu; każda poprawka z testem czerwonym bez niej (mutacje).
- **Przegląd:** R1 xhigh (całość G2): 7 uwag – important 2 · pre_existing 3 · nit 2; poprawione 7 (+ luka Q1: komputer
  nie umiał zatwierdzić usunięcia). R2 xhigh (poprawki R1): 9 uwag – important 3 · pre_existing 2 · nit 4; poprawione 9.
  R3 xhigh (poprawki R2, bo R2 miała important): 15 uwag – important 4 · pre_existing 3 · nit 8; poprawione 11, na później 4.
  Dalszych rund nie ma (D103) – zbieżność: uwagi R3 to coraz węższe przypadki („Cofnij” w połowie, zgrubny czas pliku).
- **Uwagi na później:** „Zachowaj tę wersję” przy kopii `moved` zapisuje pod starą datą (para duplikatów id); „Usuń kopię”
  przy nagłej zmianie stanu – toast z karty, nie z wyniku; wpłata-kopia duplikatu może wrócić z `covers` usuniętej kopii
  innej grupy; scalenie, gdy dysk odmówi usunięcia kopii, zostawia ją obok; `RecordHistory.deleted()` patrzy tylko na
  najnowszy plik (zegar w przód); odmowa pobrania `fi.json` pamiętana tylko w pamięci; `saveGenerated` bez sprawdzenia
  dysku (D-7); `joinTransfers` przy operacji nowszej wersji; okno wyścigu startu A i B w trakcie zapisu `fi.json`.

### G2 – dane między urządzeniami (1.24.2) – kontrakt

| Krok | Zakres (opisy: `docs/przeglad-1.24.0/obszary/<X>.md`, werdykty `weryfikacja/W*.md`) | Wykonawca | T |
| --- | --- | --- | --- |
| G2-1 | D-1 (`preserveExternalChange` bez kopii przy błędzie odczytu), D-2, D-6 – folder danych komputera | `wykonawca-opus` · xhigh | T630–T632 |
| G2-2 | R2-1 (kreator nadpisuje start z innego komputera, T51), R2-2 (tryb „pytaj” – `dirty` w chwili otwarcia okna) | `wykonawca-opus` · xhigh | T633–T634 |
| G2-3 | I2-1 (przełączenie folderu w trakcie importu, T235 / B101) | `wykonawca-opus` · xhigh | T635–T636 |
| G2-4 | T-1 = S-3 (ponowiony PUT → fałszywa kopia `-telefon-`; atrapa Graph `failAfter` – T-5), S-7 (kopia bez `base`), Z-1 (D112 Q1: usunięty na komputerze, zmieniony na telefonie → kopia konfliktu jak RD D885) | `wykonawca-opus` · xhigh | T637–T641 |
| G2-5 | Wzorzec „Cofnij” T418 – Cofnij nie nadpisuje późniejszych zmian: R1-4, R1-6, R2-12, I2-8 | `wykonawca-opus` · xhigh | T642–T645 |

### Grupa 1.24.3 – G3 pieniądze (E2-2, E3-2, E3-3, E3-4, E1-6, R1-1, R1-2, E1-1, E1-3, E2-5; D112 Q2–Q4, Q11; T650–T660)

- Zakres: kontrakt niżej. Wykonawcy Opus 5.5 · max równolegle w 4 drzewach (13–28 min) + poprawki R1 (Opus max 7 min,
  Opus xhigh 3 min, Sonnet 1,5 min).
- Testy: `npm test`, typecheck, build, E2E komputera i telefonu; mutacje każdej reguły; próba losowa E1 (300 ziaren) – 0.
- **Przegląd:** R1 max (całość G3): 3 uwagi – important 1 (boja roczna założona po zapłacie liczona podwójnie – regresja
  T497) · pre_existing 1 · nit 1; poprawione 3. R2 max (poprawki R1): 3 uwagi – pre_existing 1 · nit 2; poprawione 1
  (T660 w rejestrze), na później 2.
- **Uwagi na później:** podgląd zmiany zbiorczej otwarty, gdy dojdzie dokowanie – zapis zmienia rodzaj zadokowanej
  (`stillAsRead` bez dokowań); „Cofnij” reguły tytułu przy samych zadokowanych mówi „Nic nie cofnięto”, a regułę zdejmuje;
  `deleteLoan` sprawdza tylko `containerId` operacji (raty na liniach); `drill.ts`, `inflation.ts`, `anomalies.ts`,
  `isCargoPayment` czytają tylko `t.containerId`; `game.ts` – lista nazw naruszenia `cargo` w kolejności listy; dodanie
  kontenera z propozycji – toasty info bez „Cofnij” (zbiorcze jest); boje roczne w kategoriach dziennych mogą dublować
  resztkę puli dziennej; wpływy ze średniej + roczna boja wpływu – możliwe podwójne liczenie (D112 każe nie pomijać);
  `silnik.md` blisko limitu (197/200 linii).

### G3 – pieniądze (1.24.3) – kontrakt

| Krok | Zakres (opisy `docs/przeglad-1.24.0/obszary/<X>.md`, werdykty `weryfikacja/W*.md`) | Wykonawca | T |
| --- | --- | --- | --- |
| G3-1 | E2-2: rata pożyczki jako linia podzielonego wydatku (`forEachLoanOperation` po liniach) + `containerCostsByMonth` razem | `wykonawca-opus` · max | T650–T651 |
| G3-2 | E3-2 (D112 Q4: roczna boja pomijana tylko z zapłatą w 12 mies., wpływy nigdy), E3-3, E3-4 (operacje z datą po dziś – T421), E1-6 (Q11: „Przyjęte koszty” 0 = brak) | `wykonawca-opus` · max | T652–T655 |
| G3-3 | R1-1 (Q2: zbiorcza zmiana rodzaju zachowuje znak wpływu, pomija z licznikiem), R1-2 (Q3: edytor odmawia zmiany rodzaju zadokowanej) | `wykonawca-opus` · max | T656–T657 |
| G3-4 | E1-1 (kolejność kontenerów), E1-3 (porównanie z limitem zanurzenia w groszach), E2-5 („Połącz płatności” z „Cofnij”) | `wykonawca-opus` · max | T658–T660 |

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
