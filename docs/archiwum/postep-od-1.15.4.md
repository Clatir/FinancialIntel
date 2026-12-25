# Financial Intel – postęp od 1.15.4 (archiwum)

Zamknięte wpisy z `docs/postep.md`: audyt funkcjonalny 1.15.4 (D97) i grupy po nim. Nieaktualizowane – prawdą jest kod
i bieżący `docs/postep.md`. Grep po grupie (AU-…, N1 …), wersji albo identyfikatorze.

## Audyt funkcjonalny 1.15.4 (D97) – stan

Plan: `docs/audyt/plan.md`; jak wykonywać: `docs/audyt/wykonanie.md`; gałąź `claude/audyt-1.15.4`. Bloki A–B jednym
ciągiem na komendę z 03.11.2026. Laboratorium `C:\FI-audyt` (wydanie z GitHuba, SHA-256 zgodne), Node 24.21.0
w `.tools`.

| Grupa | Stan | Uwagi |
| --- | --- | --- |
| AU-1 Laboratorium i katalog | ✅ 03.11 | 587 punktów w `docs/audyt/punkty/` (Claude 527, Maszyna 48, Ty 12); `katalog.md` |
| AU-2 Załoga testowa | ✅ 03.11 | persona „rok” (14 mies. przez import wydania), `/code-review` high narzędzia – 10 uwag poprawionych; stan `start` z KR |
| AU-3 Instrukcja maszyny | ✅ 03.11 | `docs/audyt/maszyna.md`, pakiet `C:\FI-vm-pakiet` (`pakiet.spec.ts`) – maszyna po stronie użytkownika |
| AU-4 Codzienny rytm | ✅ 03.11 | KR, MO, SW, OP, ME, IM, SA – 5 wykonawców Opus · xhigh równolegle |
| AU-5 Dowództwo, Wywiad | ✅ 03.11 | DW, WY, RY (Opus · xhigh) |
| AU-6 Dane i dwa komputery | ✅ 03.11 | DA (Opus · xhigh) |
| AU-7, AU-8 Interfejs, ustawienia, raporty | ✅ 03.11 | US, IN, RE i `docs/audyt/ty.md` (Sonnet · high) |
| C-0 Persona od nowa | ✅ 03.11 | dni gry zamrażane po imporcie; pieniądze identyczne ze stanem A–B (`stany\rok-ab`); gra: wrzesień 13/27, październik 22/31 dni zgodnych (było 24/27, 31/31); pakiet maszyny od nowa |
| AU-9, AU-10 Blok C (max) | ✅ 03.11 | wyrocznia (u2, 24 testy), 130 punktów (PM, LA, DO, MG, DM, RA, PR – 6 wykonawców Opus · max), przekrój 814 odczytów wobec wyroczni – wynik niżej |
| AU-11 Synteza | ✅ 03.11 | przegląd kodu wyroczni (24 uwagi, werdykty bez zmian), `raport.md` (80 AF), weryfikacja 5 × Opus · xhigh + druga opinia Fable 5.1 (10 K / W), `wnioski.md` (48 AP, plan N1–N5, 12 pytań); bez raportu maszyny i listy „Tylko Ty” – dopiszą się później |

**Wynik bloków A–B** (`docs/audyt/raport/README.md`): 401 punktów Claude'a – 234 ZGODNE, 67 liczb do wyroczni, 36 UWAG,
66 NIEZGODNE (3 K, 3 W + P.1, 35 S, 25 N). K: IM.42 (usunięta operacja wraca przy imporcie drugiego formatu), DA.40
(znikający folder – wpisy zapisane do odtworzonego pustego folderu), DA.43 (zamknięcie gubi zmianę kwoty bez pytania).
Czas: AU-1–AU-3 ok. 2 h, AU-4–AU-8 ok. 2,5 h (równolegle 5–6 wykonawców); razem ok. 4,5 h zegara sesji.

### Przed blokiem C – AU-9 i AU-10 (03.11.2026)
1. **Co trzeba wiedzieć.** AU-9: wyrocznia i przekrój liczb (ok. 370 odczytów z bloków A–B, PR.1–PR.11); AU-10: 119
   punktów „Claude” z `punkty/3-pieniadze.md` (PM 30, LA 19, DO 25, MG 12, DM 19, RA 14); punkty „Maszyna” (9) i „Ty”
   (DO.24) – poza laboratorium. C-0 zrobione: persona od nowa, stan bloków A–B zachowany jako `stany\rok-ab` (na nim są
   odczyty A–B; pieniądze obu stanów identyczne, więc odczyty pieniędzy się porównują; odczyty gry – od nowa na nowym
   stanie); pakiet maszyny od nowa (maszyna FI jeszcze nie ruszyła – brak maszyny `FI-test`, pusty `C:\FI-vm-raport`).
   Kolejność: wyrocznia na ślepo (bez kodu, odczytów i raportów; własny skrypt z wymagań, liczy dowolny folder na dowolną
   chwilę; jedyny wyjątek – schematy danych `src/shared/schema`, czyli format pól, nie obliczenia) **równolegle** z 5
   wykonawcami AU-10 (PM, LA, DO, MG + RA, DM; migawka folderu przy każdym odczycie) → przekrój: każdy odczyt A–B i AU-10
   wobec wyroczni i między ekranami; rozbieżność wraca do wyroczni (sprawdza się sama, nadal bez kodu), dopiero potem
   werdykt; przyczynę w kodzie szuka AU-11. Odstępstwo od planu: AU-10 nie czeka na wyrocznię (ok. 1–1,5 h zegara mniej),
   a liczby z wyrocznią porównuje jedno miejsce – przekrój.
2. **Co musisz powiedzieć** – nic przed startem. Pakiet maszyny gotowy – maszynę możesz przygotować w każdej chwili.
3. **Co przygotować** – nic.
4. **Tabela prac:**

| Krok | Co obejmuje | Model i thinking (z górką; minimum) | Czas Claude'a |
| --- | --- | --- | --- |
| C-0 | kopia stanu A–B, persona od nowa, porównanie pieniędzy, pakiet maszyny | Opus 5.5 · xhigh (min. high) | 0,25 h (zrobione) |
| AU-9a | wyrocznia: skrypt z wymagań, `docs/audyt/wyrocznia.md` | Opus 5.5 · max (min. xhigh) – D96 | 1,5–2 h, równolegle z AU-10 |
| AU-10 | 119 punktów silnika pieniędzy, 5 wykonawców równolegle | Opus 5.5 · max (min. xhigh) – D96 | 1,5–2,5 h zegara |
| AU-9b | przekrój odczytów A–B i AU-10, PR.1–PR.11, uzgodnienie z wyrocznią, `raport/PR.md` | Opus 5.5 · max (min. xhigh) | 0,75–1,25 h |
| Zamknięcie | podsumowanie w `raport/README.md`, wpis tutaj, commit + push | Opus 5.5 · xhigh (wystarczy Sonnet 5.5) | 0,25 h |
| Razem | rekomendacja: Opus 5.5 · max (D96) | | ok. 3–4,5 h zegara (plan 5,5–7 h) |

**Wynik bloku C** (`docs/audyt/raport/README.md`, sekcja „Blok C”; raporty `PM`, `LA`, `DO`, `MG`, `DM`, `RA`, `PR`,
`LICZBY-AB`, `LICZBY-C`; wyrocznia `docs/audyt/wyrocznia.md`): 130 punktów – 92 ZGODNE, 6 UWAG, 15 NIEZGODNE (3 K, 1 W,
10 S, 1 N) + 2 N, reszta zegar / maszyna. K: DM.18 (odsetki od pożyczki udzielonej nie są przychodem – T70), MG.8 i MG.10
(„przenieś środki” między celami: silnik na koniec dnia – T129, ekran od razu; dostawa tego dnia przepełnia cel, wydatek
z celu płacą osłony; wyrocznia z dosłownym T129 daje to samo – błąd silnika czy reguły, rozstrzyga AU-11). W: DO.7 =
MO.29 (brak „Wycofaj dokowanie”). Liczby: z 814 odczytów (A–B z grą 374, blok C 440) 740 porównanych z wyrocznią
(u2) – **żadna kwota pieniędzy nie jest zła**;
NIEZGODNE w liczbach tylko S / N (KR.12, MO.11, MO.15, WY.20 = PR.3, C15, C17 = LA.8, format stopy „55%”); gra na nowym
stanie = wyrocznia w każdym z 59 dni. Granica ICTTJ: zero zapisów FI we wszystkich przebiegach (sumy SHA-256). Uzgodnienie
z wyrocznią: A–B 9 poprawek wyroczni / 3 błędy aplikacji / 7 luk; C 14 / 3 / 4. Czas: ok. 2,75 h zegara (15:10–17:55;
wyrocznia 36 + 30 min uzgodnień, wykonawcy 33–55 min, przekroje ok. 50 + 25 min) – plan 5,5–7 h, szacunek 3–4,5 h.

**Otwarte po bloku C:**
- K (DM.18, MG.8, MG.10) – Twoja decyzja, czy poprawka wychodzi przed końcem audytu; propozycja: po weryfikacji w AU-11.
- Decyzje wymagań (AU-11 zbierze z propozycjami): S4 wpłata domownika – spec / D80 b / D91 czy `inflowKind` z 1.15.3
  (Marek 300 czy 360 zł), S1–S3, S5–S10, C14, C16, C20, C21, R-3, T129 (C18); szczegóły w `wyrocznia.md` i raportach LICZBY.
- **CI gałęzi audytu czerwone od AU-2** (nie z powodu bloku C): `npm run typecheck` obejmuje `tests/audyt/` (1 119 błędów
  skryptów laboratorium – typy DOM w `page.evaluate`, `unknown`), a E2E `recover` i `repayments` mają daty na sztywno
  z października 2026 i od 1.11 padają (lista Operacji pokazuje bieżący miesiąc) – `main` padnie tak samo przy następnym
  wypchnięciu (= brak wydania). Propozycja (osobne małe zadanie, Opus 5.5 · xhigh, ok. 20 min): daty względne
  w dwóch testach E2E + `tests/audyt/` poza typecheck CI (jak poza `npm test`), z osobnym `tsconfig` dla rdzenia
  laboratorium.
- Maszyna: pakiet `C:\FI-vm-pakiet` z nową personą (15:19) – 48 punktów czeka na Twoje przygotowanie maszyny.

### Przed AU-11 – synteza i wnioski (03.11.2026, komenda „Rozpocznij kroki 1.1 i 1.2”, druga opinia – Fable)
Krok 1.1 (CI) zrobiony: daty E2E z bieżącego miesiąca (PR #48 do `main`, commit też na tej gałęzi), `tests/audyt/` poza
typecheck CI, rdzeń laboratorium – `npm run typecheck:audyt`. Raportu maszyny ani listy „Tylko Ty” jeszcze nie ma – dojdą
po Twojej stronie (AU-11 je wtedy dopisze).

| Krok | Co obejmuje | Model i thinking (z górką; minimum) | Czas Claude'a |
| --- | --- | --- | --- |
| 0 | przegląd kodu wyroczni (jak `/code-review` high; recenzent tylko zgłasza, poprawki – wyrocznia bez kodu aplikacji) | Opus 5.5 · xhigh (min. high) | 0,5 h, równolegle |
| 2 | konsolidacja `docs/audyt/raport.md`: AF-n, duplikaty, wagi, uwagi, zegar → maszyna | Opus 5.5 · high (min. medium) | 0,5–0,75 h, równolegle |
| 3 | weryfikacja sceptyczna 6 K, 4 W, ok. 45 S – odtworzenie w wydaniu, potem przyczyna w kodzie; 5 weryfikatorów równolegle | Opus 5.5 · xhigh (min. high) | 1–1,5 h zegara |
| 3b | druga opinia dla K i W o pieniądzach i danych (IM.42, DA.40, DA.43, DM.18, MG.8, MG.10, IM.23, IM.39) | Fable 5.1 | 0,5 h |
| 4 | wnioski `docs/audyt/wnioski.md`: kryteria sukcesu, ścieżki kapitana, luki, porównanie z YNAB / Actual / Monarch / Copilot / Firefly III (badanie w sieci – Sonnet 5.5), AP-n | Opus 5.5 · xhigh (min. high) | 1–1,5 h |
| 5 | plan dalej: grupy naprawcze i rozwojowe z modelem i czasem, pytania do Ciebie | Opus 5.5 · xhigh | 0,25 h |
| Razem | rekomendacja: Opus 5.5 · xhigh, Fable 5.1 do drugiej opinii | | ok. 3–4 h zegara |

**Wynik AU-11** (`docs/audyt/raport.md`, `docs/audyt/wnioski.md`, weryfikacje `docs/audyt/raport/WERYFIKACJA-1…5.md` i
`WERYFIKACJA-FABLE.md`): 80 znalezisk po połączeniu duplikatów – **K 4** (IM.42 usunięta operacja wraca przy drugim
formacie, DA.40 folder-widmo, MG.8 = MG.10 przeniesienie środków celu na koniec dnia – błąd reguły T129, IM.23 = P.3
„reszta jako zaliczka” = całość – Fable podniósł z W), **W 6** (DA.43, MO.29 = DO.7, IM.39, KR.16 – Fable podniósł,
IM.10, IM.25), S 25, N 35; odrzucone 4 (RE.5, DA.3, DM.11, PR.10 – zgodne z decyzjami, jako AP), do decyzji 6 + S4.
Sprostowania z weryfikacji: P.1 to zaległość ponad ok. 100 niezamrożonych dni (nie długość gry – bez terminu w styczniu),
S; DM.18 – warstwy dobre, tylko przychód, S; WY.20 – symulator zakłada powrót spóźnionej spłaty, nie pomija długu.
Kryteria sukcesu: spełniony „trading oddzielony” (zero zapisów w ICTTJ), reszta częściowo. 48 propozycji AP; plan grup
N1–N5 przed / między iD i iE (kolejka niżej) i 12 pytań (`wnioski.md` sekcja 7). Krok 1.1 (CI): PR #48 scalony, `main`
zielony bez nowego wydania. Czas AU-11: ok. 2,25 h zegara (20:15–22:30), plan 3–4 h.

**Incydent 03.11:** wydana aplikacja przy każdym starcie zapisuje autostart z `config.json` (przed oknem) – przebiegi
laboratorium usunęły wpis „Financial Intel” w HKCU\…\Run użytkownika. Został starszy wpis `app.financialintel.desktop`
(FI dalej startuje z Windows); aplikacja użytkownika odtwarza swój wpis przy następnym starcie. Laboratorium od tej chwili
startuje jako portable (wpis „Financial Intel (portable)”) i sprawdza wpisy FI w rejestrze przed i po każdym starcie.
Znaleziska z przygotowania: `docs/audyt/raport/0-przygotowanie.md` (P.1 Operacje przy grze > ~105 dni, P.3 wpłata
„reszta jako zaliczka” nie spłaca długu).

**iPhone – limit tygodniowy (D93).** Plan Max 20x, odnowienie w niedzielę o 18:00; 21.10.2026 zużyte 55 %. Podstawa:
od odnowienia 18.10 o 18:00 grupy E–V i 1.10.1 (ok. 33 h pracy Claude'a – zegar z tabeli, Opus 5.5 · max, przegląd
`/code-review` high, mutacje, E2E) i koniec przeglądu ultracode zużyły ok. 55 %, czyli ok. 1,4–1,7 % na godzinę pracy.
Grupy FI kończyły się w ok. 0,7 czasu planu. „Oczekiwane” = 0,7 środka planu × 1,55 %/h (+ zapas na CI macOS w iA),
„z górką” = górna granica „z górką” × 1,7 %/h. Rzeczywiste zużycie wpisuję po każdej grupie (użytkownik podaje %).

| Grupa | Oczekiwane | Z górką | Narastająco z górką | Rzeczywiste |
| --- | --- | --- | --- | --- |
| iA | ok. 11 % | 20 % | 75 % | – |
| iB | ok. 2,5 % | 5 % | 80 % | – |
| iC | ok. 6 % | 12 % | 92 % | – |
| iD | ok. 2,5 % (bez IP15 ok. 1 %) | 3,5 % | rzeczywiste po iC + 3,5 % | – |
| iE | ok. 7 % | 13,5 % | po odnowieniu | – |
| **Razem** | **ok. 29 %** | **ok. 54 %** | | |

iD przeliczone z czasu w „Przed grupą iD” (21.10, po iC: grupy iA–iC trwały 0,15–0,3 planu); iE – w „Przed grupą iE”.
Po podaniu procentu po iC przeliczam zużycie na godzinę pracy i obie grupy.

**Porządek kontekstu (25.10.2026):** CLAUDE.md skrócony ze 124 KB do kompasu, wiedza modułów w `.claude/rules/`,
dziennik i mapa kodu w `docs/archiwum/`. Punkt odniesienia do porównania: ok. 1,4–1,7 % limitu na godzinę pracy
(Opus 5.5 · max, wyżej) – po kolejnej grupie porównaj z nowym zużyciem.

## N1 – Dane i import (1.15.5, 04.11.2026) – wydane 04.11 07:33, PR #50
- **Zakres:** AP-1 (T314–T318), AP-8 (T319), AP-2 (T320–T324), AP-6 (T325, T326), AP-7 (T327–T329); po przeglądzie
  T330–T332. Wykonawcy: N1-a (AP-1, AP-8) w osobnym drzewie równolegle z N1-b (AP-2), potem N1-c (AP-6, AP-7, max).
- **Przegląd:** 4 rundy – xhigh na całości (15 uwag: 14 poprawionych, 1 odrzucona – telefon sam przekazuje stan folderu),
  potem high na samych poprawkach (10, 7, 8 uwag – wszystkie poprawione; w 4. rundzie temat z „w tym za” uproszczony
  zamiast kolejnej łaty, T336). Każda poprawka z testem, który przed nią padał. Najpoważniejsze: „Usuń” w meldunku „Wróciły po
  usunięciu” mógł skasować prawdziwą operację połączoną z wierszem banku; kopia usuwana przy imporcie gubiła spłacane
  zakupy; „w tym za X” nie liczył własnych wpłat X; próba zapisu przy otwarciu dawała „tylko do odczytu” przy chwilowej
  blokadzie OneDrive; kopia przed migracją mogła założyć folder-widmo. Weryfikacja przez odtworzenie testem (druga opinia
  Fable niepotrzebna). Poprawki – po 2–3 podagentów równolegle w osobnych drzewach (max dla rozliczeń, xhigh reszta).
  Zasada na kolejne grupy: pełny przegląd + jeden na poprawkach; dalej tylko przy poważnych uwagach.
- **Testy:** typecheck, `npm test` (ok. 1065), build, E2E komputera 78, telefonu 10/10. Lokalnie pada tylko `ictj.spec.ts`
  (ICTTJ zainstalowany na tym komputerze); ZIP64 w `folder-speed` przekracza czas pod obciążeniem – pułapki w
  `.claude/rules/testy.md`. Decyzje T314–T337.
- **Krok 0:** CI audytu padało w nocy – szybki wpis telefonu w ciszy nocnej wymaga notatki (poprawiony pomocnik E2E).
- **Otwarte:** KR.29 (przy starcie budżetu najpierw `fi.json` albo wycofanie przy częściowym błędzie); numer pliku
  zapamiętany przy złym koncie po błędnym imporcie; panel duplikatów nie paruje kopii między kontami bez importu
  naprawczego; PIT-38 bez rozpoznania po nazwie; edytor reguł pokazuje „w tym za”, którego reguły nie zachowują (AP-15,
  N4).
- **Czas:** 01:53–07:00 do PR, ok. 5 h (N1-b 42 min, N1-a 63 min, N1-c 65 min; 4 przeglądy 6–20 min; 4 rundy poprawek
  20–34 min) – plan 2,5–4 h; przekroczenie z rund przeglądu.


## N2 – Silnik pieniędzy (1.15.6, 04.11.2026) – wydane 04.11 13:06, PR #51
- **Zakres:** AP-3 przeniesienie środków celu w chwili zapisu (T340, zastępuje „na koniec dnia” z T129), AP-12 dostawy
  według puli przed dokowaniem (T341, T342, T363), AP-5 płatność sprzed startu (T345), AP-11 plan = silnik (T346, T347),
  AP-9 „Wycofaj dokowanie”, usuwanie kategorii, N-PC-4 i N-PC-14 (T360–T362), AP-4 „reszta jako zaliczka” najpierw spłaca
  i naprawa przy odczycie (T350–T354), D100 wpłata od dowolnej osoby spłaca pożyczkę (T355–T359, T368), AP-32 wyrocznia
  jako regresja (T367), AF-5 – odsetki od pożyczki jako przychód (T70, poprawka po przeglądzie), drobne po N1 (N2-h).
- **Wykonawcy:** 3 strumienie równolegle w osobnych drzewach (warstwy i cele; opłaty i plan, potem AP-9; rozliczenia –
  AP-4, potem D100), wszystkie Opus · max poza AP-9 i drobnymi (xhigh); scalenie konfliktów importu (max), AP-32 (max).
- **Przegląd:** xhigh na części 1 (14 uwag) i części 2 (14 + AF-5) – wszystkie poprawione z testem, który przed
  poprawką padał (1 częściowo odrzucona: fragment Ładowni nieosiągalny dla kontenera pożyczki); high na poprawkach – bez
  pewnych błędów, 6 drobnych poprawionych. Najpoważniejsze: „Zadokuj” przesuwał pieniądze po przeniesieniu środków celu,
  spóźniona płatność sprzed startu zamykała następny cykl, „Spłać” w meldunku rozliczał historię od nowa (dług 50 → 150 zł),
  część pożyczki z reguły stawała się sumą grupy.
- **Wyrocznia:** `npm run test:wyrocznia` (lokalnie, migawki `C:\FI-audyt`, ok. 2 min) – 412 przypadków, 28 963 kwoty,
  2 852 porównania ekranów zgodne z aplikacją; znane: AF-15 (termin asteroidy w odprawie – naprawia N3), zbiornik po końcu
  życia opłaty (bez różnicy w pieniądzach).
- **Testy:** typecheck (także `typecheck:audyt`), `npm test` ok. 1265, build, E2E komputera 89 (lokalnie pada tylko
  `ictj.spec.ts`), telefonu 10/10.
- **Otwarte:** audyt reguł nie oznacza reguły z zamkniętą pożyczką; telefon pokazuje „pożyczka” zamiast nazwy; eksport
  bez kolumny części pożyczki; edytor operacji nadal „depozyt na przyszłość”; zbiorcza decyzja tej samej osoby kasuje linie
  „w tym za”; operacje z ukrytym `containerId` bez migracji; wyrocznia – pary przychodu w toku bez części domownika
  i pożyczki (lab ich nie ma).
- **Czas:** 05:05–ok. 13:00 do PR (strumienie 55–100 min, scalenia i przeglądy, 3 rundy poprawek) – plan 3–4,5 h pracy;
  zegar dłuższy przez rundy przeglądu i scalenia równoległych gałęzi.

## N3 – Opłaty, energia, gra (1.15.7, 04.11.2026) – wydane 04.11 18:02, PR #52
- **Zakres:** AP-13 energia dziś w granicach miesiąca, zwrot dawnego zakupu od jutra (T370, T371), AP-17 kadłub od 99 %,
  „Dopełnij kadłub z osłon”, podgląd celów warstw (T372–T374), AP-10 jeden stan opłaty i zaległości (T375–T379), AP-14
  zamrażanie dni po przerwie porcjami, pytanie bez importu, „Nowa klasa” (T380–T382), AP-30 misje i droga do awansu
  (T383, T384), AP-18 kurs bez osłon poniżej zera, „teraz” = Mostek (T385–T387), AP-31 trend poduszki (T388, T389);
  integracja (T390–T392), jedna reguła „która płatność płaci opłatę” – silnik = Ładownia = kreator (T393, T394), płatność
  z datą po dziś (T398), wydajność stanu opłat i boi (T399).
- **Wykonawcy:** 4 strumienie w osobnych drzewach (AP-13 + AP-17 max, AP-10, AP-14 + AP-30, AP-18 + AP-31 – xhigh),
  integracja max, scalenie z N2 (max) – razem z N2 w jednej regule płatności opłat.
- **Przegląd:** xhigh całości (15 uwag – przyczyna: dwie reguły płatność ↔ cykl; poprawki R max i S xhigh), high na
  poprawkach i rozwiązaniu konfliktów z N2 (9 uwag: 8 poprawionych, 1 z innym skutkiem niż w recenzji – poprawiony
  skutek odwrotny; kreator z rachunkiem zmiennym o cykl w tyle, płatność z datą po dziś zapłacona tylko w Ładowni,
  „Cofnij” dopełnienia kadłuba mógł usunąć plan miesiąca z cudzą zmianą), high na tych poprawkach (9 uwag – reguła
  płatności wpisanej z wyprzedzeniem uproszczona do jednego zbioru terminów zaplanowanych w oknie Radaru, co zamknęło też
  podwójne liczenie w saldach naprzód od 1.8.0; „Cofnij” bez planu nic nie tworzy); trzecia runda sprawdzona przez
  koordynatora na diffie.
- **Wyrocznia:** 412 przypadków, 28 963 kwoty, 2 852 porównania ekranów – bez rozbieżności; AF-15 zamknięte.
- **Testy:** typecheck (także `typecheck:audyt`), `npm test` 1424 (lokalnie pod obciążeniem pada tylko `folder-speed`
  ZIP64), build, E2E zmienionych ekranów; pełne E2E – CI (Linux zielone na 2cf22ba).
- **Otwarte:** zaległy termin zamknięty dopiero przesunięciem przez drugą płatność okna wpisaną naprzód zostaje „po
  terminie” do jej dnia (w saldach naprzód podwójnie); `priceChanges` liczy płatności wpisane naprzód; dni zamrożone przed 1.15.7 bez `clsBefore`;
  kalibracja progów gry (D99 pkt 12) – za osobną zgodą.
- **Czas:** 07:15–ok. 13:50 kod i dwa przeglądy (przerwa 14:00–14:20), 14:20–ok. 16:45 przegląd poprawek, poprawki,
  wydanie – plan 2,5–3,5 h pracy; zegar dłuższy przez scalenie z N2 i trzy rundy przeglądu.

## N4 – Zasady interfejsu (1.15.8, 04.11.2026) – wydane 04.11 21:40, PR #53
- **Zakres:** AP-15 komunikat przy każdej odmowie i przycięciu (T400–T402), AP-22 „Cofnij” wszędzie, AP-16 odprawa
  z hierarchią, godzina odprawy, progi gry w Ustawieniach (T405–T409), AP-23 teksty – daty dd.mm.rrrr, bez kodów, błędy
  po polsku, odmiana, „−” (T403, T404); po przeglądach: „Cofnij import” po odcisku treści (T415 zamiast T410), jedna
  reguła „ta sama osoba” jak `memberOf` (T416), słowa pól szybkiego wpisu (T413, T417), żadne „Cofnij” reguł
  i domowników nie nadpisuje późniejszych zmian (T418), poranny dotyk (T411), eksport i wyszukiwanie usuniętych (T412),
  limit 20 nazw w banku (T414).
- **Wykonawcy:** N4-a (AP-15, AP-22 – Sonnet high), N4-b (AP-16 – Opus high), N4-c (AP-23 – Sonnet high); poprawki
  przeglądów – Opus xhigh; scalenie N3 z N2 do N4 – Opus max (10 konfliktów, m.in. księga domowników – bez zmian).
- **Przegląd:** high całości (10 uwag), high na poprawkach (10 – m.in. „Cofnij import” mógł usunąć zmianę użytkownika
  bez ostrzeżenia; przeprojektowane na odcisk treści), high na poprawkach i scaleniu z N3 (10 + 1 – m.in. ponowienie po
  cofnięciu dublowało operacje, nazwa domownika, którą import przypisałby innej osobie) – wszystkie poprawione z testem,
  który przed poprawką padał; trzecia runda sprawdzona przez koordynatora na diffie.
- **Testy:** typecheck, `npm test` 1517 (pod obciążeniem pada tylko `folder-speed` ZIP64), build, E2E komputera 106/108
  po scaleniu (lokalnie `ictj.spec`, `series.spec` – osobno zielony), telefonu 10/10, wyrocznia bez rozbieżności.
- **Otwarte:** „Cofnij” poza regułami i domownikami (Ładownia, Radar, Operacje, Kategorie) może nadpisywać zmiany zrobione
  po działaniu; paczki importu sprzed 1.15.8 ostrzegają w nadmiarze, dopóki nie wypadną z 10 ostatnich; chip „+ #tag
  ostatnich dni” zasłania pole tagów w wąskim oknie; krótkie daty dd.mm (58 miejsc) zostają; „Ctrl K” przy wysokim
  kontraście; telefon bez własnej godziny odprawy.
- **CI:** trzy razy czerwone na `briefing-n4.spec` (pod Xvfb kursor nad oknem daje dotyk przy starcie, notifier bierze
  jeden dotyk na 30 s) – po decyzji użytkownika (D101: zbadaj i popraw test) potwierdzone na gałęzi diagnostycznej,
  poprawiony tylko test.
- **Czas:** 12:09–ok. 13:50 kod (przed przerwą), 14:20–21:40 trzy rundy poprawek, scalenie z N3, CI, wydanie – plan
  2–3 h pracy; zegar dłuższy przez rundy przeglądu, scalenie z N2/N3 i czerwone CI.

## N5 – Ścieżki i ergonomia (1.15.9, 04–05.11.2026) – wydane 05.11 02:28, PR #54
- **Zakres:** AP-21 tagi, AP-33 konto Gotówka, AP-36 koszty do dziś (T420–T423), AP-29 eksport części, AP-37 procenty,
  AP-38 podgląd zmian zbiorczych (T425–T429), AP-27 konflikty, AP-28 nowy komputer i autostart (T430–T434), AP-19
  domownicy, AP-26 dokowanie (T435–T439), AP-20 szybki wpis, AP-34 Operacje i klawiatura (T440–T444), AP-25 kreator,
  AP-24 debriefing i przegląd roczny, KR.29 start budżetu (T445–T449).
- **Wykonawcy:** 6 gałęzi (n5a, n5b, n5d, n5e, n5f – dwie dokończone z WIP po przerwie), Opus xhigh / high; integracja
  w dwóch częściach (gałęzie na N4, potem N4 z N2/N3 i gałęzie na `main` – Opus max); poprawki w dwóch strumieniach
  równolegle (`config.json` / konflikty – xhigh; kreator / dokowanie / eksport – max).
- **Przegląd:** xhigh całości (11 uwag), high na poprawkach w trzech rundach (9, 10, 10 uwag). Najpoważniejsze:
  autostart wyłączany albo usuwany wbrew ustawieniu przy zajętym lub uszkodzonym `config.json`, „Zachowaj nowsze”
  wyrzucające niewidzianą wersję, potwierdzenie dopłaty zmieniające kolejność w silniku, odrzucony start budżetu
  zostawiający salda i plan. Mechanizm wycofania startu po trzech rundach zastąpiony odwróceniem kolejności zapisów
  (najpierw `fi.json`, T446) – wszystkie poprawione z testem, który przed poprawką padał; ostatnia runda sprawdzona przez
  koordynatora na diffie.
- **Testy:** typecheck (+ `typecheck:audyt`), `npm test` 1686 (pod obciążeniem pada tylko `folder-speed` ZIP64), build,
  E2E komputera 122/123 (lokalnie `ictj.spec`), telefonu 10/10, wyrocznia bez rozbieżności.
- **Otwarte:** „Co nowego” po aktualizacji z ≤ 1.15.2 pokaże stare sekcje z kodami D…; DM sp. 4 (na który zakup poszła
  zaliczka); SW.26, IM sp. 6–8, IN sp. 1, OP.20, OP.42, OP.10, ME sp. 4; PM sp. 2, AF-54, WY.14 (poza wierszami AP);
  wyrocznia bez `countedFrom` (T363); do sprawdzenia w maszynie – autostart instalator / portable, klucz Run, blokada
  `config.json` (FileShare.None), „Co nowego” offline po aktualizacji instalatorem, „nowy komputer” na prawdziwym
  OneDrive, powiadomienie o starych wpisach przy pierwszym wyborze folderu ICTTJ.
- **Czas:** 12:45–ok. 14:00 pierwsze gałęzie, 14:20–02:28 dokończenie, integracja, cztery rundy przeglądu, wydanie –
  plan 3–4,5 h pracy; zegar dłuższy przez 6 gałęzi na dwóch bazach i rundy poprawek w obszarze startu budżetu.

## R1 – Rozwojowe 1 (1.16.0, 05.11.2026) – wydane 05.11 06:05, PR #55
- **Zakres:** AP-43 import CSV innego banku z kreatorem kolumn (T460–T462), AP-35 analiza i plan importu w Web Workerze
  z paskiem postępu (T463–T466), AP-45 reguły importu z warunkami I / LUB i dla wpisów ręcznych (T467–T471), AP-42
  kalendarz-siatka miesiąca na Radarze (T472–T474), AP-47 opis formatu folderu generowany ze schematów i przykładowy
  skrypt odczytu (T475, T476).
- **Wykonawcy:** 3 strumienie równolegle (AP-43 + AP-35, AP-45 – Opus xhigh; AP-42 + AP-47 – Opus high), poprawki po
  przeglądach w dwóch strumieniach (CSV / Worker; reguły / schemat / dokumenty).
- **Przegląd:** xhigh całości (15 uwag – m.in. tożsamość wiersza CSV zależna od ról kolumn, kreator nadpisujący
  mapowanie innego konta, migawka bez odwołania do pliku, nieczytelne nowsze pola gubione przy zapisie), high na
  poprawkach (10 – m.in. przelew własny na to samo konto, długi wiersz poza schematem, usunięta operacja wracająca,
  brak powrotu do okna po błędzie Workera) – wszystkie poprawione z testem, który przed poprawką padał; ostatnia runda
  sprawdzona przez koordynatora na diffie.
- **Testy:** typecheck (+ `typecheck:audyt`), `npm test` ok. 1790 (pod obciążeniem pada tylko `folder-speed` ZIP64),
  build, E2E komputera 129/130 (lokalnie `ictj.spec`), telefonu 10/10, wyrocznia bez rozbieżności; test „przed i po”
  reguł na imporcie 1.15.9.
- **Otwarte:** pomiar Workera w maszynie (IM.55); regex z wiersza AP-45, podpowiedź „od domownika” przy wpływach, ręczna
  kolejność reguł z warunkami; inne pola reguł z `.catch(undefined)` (udział, tagi, rodzaj wpływu) gubią nieczytelną
  wartość przy odczycie (jak dotąd); mapy `lenientRecord` w opisie folderu jako „dowolna wartość”.
- **Czas:** ok. 01:50–ok. 06:30 (równolegle z końcem N5 i początkiem R2) – plan 3–4,5 h pracy.

## R2 – Rozwojowe 2 (1.17.0, 05.11.2026) – wydane po CI na `main`, PR #56
- **Zakres:** AP-41 plan spłaty pożyczek wziętych na Radarze – harmonogram, lawina, kula śnieżna, nadpłata co miesiąc i
  jednorazowa, oprocentowanie `loan.rate` (T480–T484); AP-44 prognoza wieloletnia w Wywiadzie – 3 scenariusze, rok 1 =
  kurs, założenia w `settings.intel.forecast` (T485–T489); AP-46 Sankey miesiąca w Debriefingu – „Przychód i koszty” i
  „Pensja i energia”, także w PDF (T490, T491); AP-48 kwota w walucie przy operacji – pole informacyjne `foreign`
  (T492–T494; wyjątek od „tylko PLN” w CLAUDE.md). Bez karty kredytowej (D101).
- **Wykonawcy:** 3 strumienie równolegle (AP-41 – Opus max; AP-44, AP-46 + AP-48 – Opus xhigh), poprawki w trzech
  gałęziach (plan spłaty; kurs i prognoza; Sankey), druga runda w dwóch.
- **Przegląd:** xhigh całości (15 uwag – m.in. raty pożyczek bez kontenera nigdy niepłacone w roku 1 prognozy, plan spłaty
  zatrzymany przy rosnącej sumie sald, czerwony węzeł Sankeya z wypływami spoza deficytu, PDF ucinający kwotę), high na
  poprawkach (8 – m.in. rata pożyczki z kontenerem pomijana w kursie, podwójna rata przy przyjętych kosztach, skok celu
  kadłuba na granicy roku 2, rata i spłata w jednym miesiącu znoszące się) – wszystkie poprawione z testem, który przed
  poprawką padał (`CourseInput.loanFlows`, wspólne `roomOf` / `fitLabel` ekranu i PDF).
- **Scalenie:** z `main` 1.16.0 – konflikt tylko w `.claude/rules/import.md`; `npm run docs:format`.
- **Testy:** typecheck, build, `npm test` 1865/1866 (lokalnie `folder-speed` ZIP64 – osobno 12/12), CI Linux / Windows /
  iPhone zielone. Na CI dwa czerwone runy: Windows – E2E Sankeya oczekiwał pełnej nazwy, a ekran 1024×768 ją ucina
  (poprawiony test, T491: kwota zawsze cała); Linux – `ap20.spec.ts:53` (pytanie „Plan czy impuls?” nie w 10 s),
  niestabilny – po ponownym uruchomieniu zielony, ten sam kod zielony w runie wcześniej.
- **Otwarte:** Sankey w Planie miesiąca; import kwoty w walucie z mBanku (czeka na zanonimizowany plik); podpowiedź
  oprocentowania z harmonogramu; boja roczna w prognozie może dublować się ze średnimi (T276); osiągnięty cel w prognozie
  zostaje w pieniądzach; `ap20.spec.ts:53` – obserwować, przy drugim razie poprawić czekanie na okno.
- **Czas:** ok. 02:40–06:45 strumienie i dwie rundy przeglądu, 10:50–13:31 scalenie z 1.16.0, wersja, PR, CI (dwa
  czerwone runy) – plan 3–5 h pracy.

## 1.19.0 – Nadwyżka przelewu za kilku domowników (D102, 06–07.11.2026)
- **Zakres:** D102 – nadwyżka przelewu od domownika spłacającego także innych domowników („w tym za”): najpierw pełna spłata
  długów wszystkich objętych osób, potem podział wolnej górki (domyślnie nadawcy, „po równo” z resztą groszy dla nadawcy,
  „proporcjonalnie do długów”), jawny cel nadwyżki (`przychód`, `zaliczka`, a w edytorze także `spłata pożyczki` udzielonej
  z Radaru – D100), wymuszenie odpowiedzi przy ustawieniu „pytaj” (`inflow: 'ask'`) oraz nauka i stosowanie reguł importu
  z `alsoFor` i `surplusSplit` bez stałych kwot PLN („najpierw dług” zawsze). Wdrożone spójnie w silniku (`calc/household.ts`,
  `calc/quick.ts`), edytorze operacji (`SurplusPanel.tsx`), szybkim wpisie (`QuickApp.tsx`, `quickHost.ts`) i imporcie CSV
  (`DecisionFields.tsx`, `state.ts`, `rules.ts`, `classify.ts`, `reconcile.ts`, `budget.ts`) – T519–T526.
- **Przegląd:** `/code-review` na całym diffie `main...HEAD` – poprawione T526 (bezpośrednie użycie `surplusView` /
  `evenShares` / `debtShares` / `memberPartLines` w `DecisionFields.tsx` i `reconcile.ts`, przyciski `pytaj` na linii
  reguły z `each: true` i `surplusSplit`, porównanie z `owedLeftOfRow` w `hasUnansweredAskSurplus`).
- **Testy:** `npm run typecheck`, `npm test` (208 plików, 1937 testów), `npm run build`, E2E `tests/e2e/surplus.spec.ts` (3/3),
  `check-context.mjs`, `release-notes.mjs`.
- **Czas:** 6 kroków w 3 blokach (0 → 2 → 4, 1 → 3, 6) – łącznie ok. 2,75 h (plan 3,5–5,5 h).

## Przeniesione z `docs/postep.md` 08.11.2026 (D103 – postęp ≤ 20 KB)

Wpisy sprzed porządku: Sankey 1.19.1 (kroki 1–3), szczegóły grupy 1.19.0, tabele ciągów G0–GD i N1–R2, notatki
koordynatora, „Do potwierdzenia” (wszystko zaakceptowane 05.11.2026), propozycje po ciągu, kolejka N1–R2 i „Przed grupą iD”.


**Stan:** **1.19.1 gotowe do wydania** – Sankey („Skąd i dokąd”): kroki 1, 2 i 3 zakończone (07.11.2026).
**1.19.0 wydane** (07.11.2026). Ciąg N1–R2 (D101, 1.15.5–1.17.0, PR #50–#56) oraz ciąg G0–GD (1.17.1–1.18.1, PR #58–#60) zakończone jednym ciągiem bez przerw.
**Gotowe do odbioru zbiorczego:**
- Wersje 1.17.1 (GA – silnik i dane), 1.18.0 (GB – reguły, schemat, import), 1.18.1 (GC – interfejs, telefon, eksport) scalone do `main`.
- Pakiet odbioru GD przygotowany: tabela „Do potwierdzenia” uzupełniona o decyzje GA, GB i GC; lista „Tylko Ty” (`docs/audyt/ty.md`) i instrukcja maszyny wirtualnej (`docs/audyt/maszyna.md`) zaktualizowane.
Otwarte poza ciągiem: odbiór w maszynie wirtualnej przez Cowork (48 punktów) oraz sesje Ty (`docs/audyt/ty.md`); iPhone (iD, iE) wstrzymany (D98). Odrzucone (D88): F32, F38, F39, F41, F43.

## Do zrobienia – Sankey („Skąd i dokąd”): kontekst miesiąca i składniki przychodów (07.11.2026)

**Kontekst dochodzenia (07.11.2026):**
Wykres Sankeya w `Plan miesiąca` (`MonthPage.tsx`) oraz w `Raporty → Debriefing` (`ReportsPage.tsx`) korzysta z tej samej funkcji `monthFlows` (`src/shared/calc/sankey.ts`) i `fuelSummary` (`src/shared/calc/fuel.ts` → `incomeParts` w `src/shared/calc/income.ts`). Pozorna różnica wartości „Przychody z pracy” wynikała z tego, że:
1. `Plan miesiąca` domyślnie otwiera miesiąc **bieżący** (`current = today.slice(0, 7)`),
2. `Raporty → Debriefing` domyślnie otwiera miesiąc **poprzedni** (`months[1] ?? months[0]`),
3. Nagłówek wykresu (`Skąd i dokąd`) nie wyświetla nazwy aktywnego miesiąca, przez co po przewinięciu strony nie widać, którego okresu dotyczą kwoty.

| Krok | Co obejmuje | Pliki | Model i thinking | Szacunek | Stan |
| --- | --- | --- | --- | --- | --- |
| 1 | **Nagłówek wykresu z nazwą miesiąca (UX):** przekazanie `month` (lub sformatowanej etykiety `monthLabel(month)`) do `MonthSankey` / nagłówka panelu, aby wyraźnie pokazywał analizowany miesiąc (np. `Skąd i dokąd – Październik 2026` / `Skąd i dokąd – Listopad 2026`) zarówno w Planie miesiąca, jak i w Debriefingu | `src/renderer/features/reports/MonthSankey.tsx`, `src/renderer/features/month/MonthPage.tsx`, `src/renderer/features/reports/ReportsPage.tsx`, `tests/e2e/r2-sankey.spec.ts` | Gemini 3.8 Flash · Medium (lub Gemini 4 Argon · Medium) | 0,15 h | ✅ (07.11, ok. 0,1 h) |
| 2 | **Tooltip ze składnikami „Przychodów z pracy”:** rozbudowa węzła `work` (`Przychody z pracy`) w `monthFlows` o pole `detail` zawierające listę transakcji tworzących przychód z pracy danego miesiąca (z ich kwotą `incomeParts(t, ctx).work` i tytułem/kontrahentem), analogicznie do węzłów `Pozostałe` i `Zwroty ponad zakupy` + test jednostkowy | `src/shared/calc/sankey.ts`, `src/renderer/features/reports/MonthSankey.tsx`, `tests/unit/sankey-ap46.test.ts` | Gemini 4 Argon · Medium (lub Claude Sonnet 5.5 · Medium) | 0,25 h | ✅ (07.11, ok. 0,1 h) |
| 3 | **Spójność / synchronizacja wybranego miesiąca (opcjonalnie):** czytelne oznaczenie przy selektorze Debriefingu, gdy wyświetla miesiąc poprzedni vs bieżący, lub opcjonalne współdzielenie wybranego miesiąca w obrębie sesji (z zachowaniem kompatybilności testów E2E oczekujących `months[1]` na starcie Debriefingu) | `src/renderer/features/reports/ReportsPage.tsx`, `src/renderer/features/reports/state.ts`, `tests/e2e/r2-sankey.spec.ts` | Gemini 4 Argon · Medium / High | 0,25 h | ✅ (07.11, ok. 0,1 h) |
| **Razem** | Rekomendacja na jedno konwo (kroki 1–3 ciągiem): **Gemini 4 Argon · Medium** | | | **ok. 0,5–0,65 h** | ✅ (07.11, ok. 0,3 h) |

**Krok 1 – wynik.** Nagłówek wykresu Sankeya z nazwą miesiąca (`MonthSankey.tsx`, `MonthPage.tsx`, `ReportsPage.tsx`, testy `gc-ui-fixes.test.ts` i `r2-sankey.spec.ts`):
- `MonthSankey` przyjmuje opcjonalny prop `month?: string` i wyświetla w nagłówku wykresu `Skąd i dokąd – ${monthLabel(month)}` (lub `Skąd i dokąd`, jeśli brak miesiąca) z atrybutem `data-testid="reports-sankey-title"`.
- `MonthPage` przekazuje aktywny `month` do `MonthSankey` oraz w tytule panelu `Przepływ miesiąca – ${monthLabel(month)} (Sankey)`.
- `ReportsPage` (Debriefing) przekazuje aktywny `month` z selektora do `MonthSankey`.
- Testy: test jednostkowy w `tests/unit/gc-ui-fixes.test.ts` oraz asercje E2E w `tests/e2e/r2-sankey.spec.ts` dla Debriefingu i Planu miesiąca; typecheck i testy jednostkowe zielone.

**Krok 2 – wynik.** Tooltip ze składnikami „Przychodów z pracy” (`src/shared/calc/sankey.ts`, `src/renderer/features/reports/MonthSankey.tsx`, `tests/unit/sankey-ap46.test.ts`):
- `outsideMoney` zbiera w `workDetail` operacje tworzące przychód z pracy danego miesiąca (`incomeParts(t, ctx).work > 0` – zarówno wpływy `income`, jak i odsetki ponad spłacony dług pożyczki udzielonej `loan`, T70) w formacie `${kontrahent / tytuł} · ${formatPln(work)} zł`, a `monthFlows` przypisuje `detail: o.workDetail` do węzła `work` (`Przychody z pracy`).
- `MonthSankey` maskuje kwoty w `tip.detail` (`AMOUNT_MASK`) przy ukrytych kwotach (`Ctrl+$`).
- Testy: test jednostkowy w `tests/unit/sankey-ap46.test.ts` (wpływ z kontrahentem, kontrahentem i tytułem, samym tytułem, nadwyżka wpłaty domownika oraz odsetki spłaty pożyczki) i asercje E2E w `tests/e2e/r2-sankey.spec.ts`.

**Krok 3 – wynik.** Czytelne oznaczenie wybranego miesiąca i pamięć sesji w Debriefingu (`src/renderer/features/reports/state.ts`, `src/renderer/features/reports/ReportsPage.tsx`, `tests/unit/gc-ui-fixes.test.ts`, `tests/e2e/r2-sankey.spec.ts`):
- `useReportsUi` przechowuje wybór miesiąca Debriefingu w obrębie sesji (`debrief: DebriefChoice | null`, `setDebriefMonth`, `debriefMonthOf`) z zachowaniem domyślnego `months[1] ?? months[0]` na starcie oraz wygaszaniem wyboru po zmianie bieżącego miesiąca.
- Obok selektora `reports-debrief-month` wyświetlana jest czytelna adnotacja `data-testid="reports-debrief-month-note"` (`ostatni zamknięty miesiąc` / `miesiąc bieżący (w toku – do dziś)` / `miesiąc zamknięty`) oraz szybkie przyciski przełączania `bieżący` (`reports-debrief-current`) i `ostatni zamknięty` (`reports-debrief-last-closed`).
- Testy: test jednostkowy w `tests/unit/gc-ui-fixes.test.ts` oraz asercje E2E w `tests/e2e/r2-sankey.spec.ts`.

## Grupa 1.19.0 – nadwyżka przelewu za kilku domowników (D102) – stan (06.11.2026)

Gałąź `claude/1.19.0-nadwyzka`. Kolejność kroków na prośbę użytkownika – kroki z Opus max na końcu: blok I (0 → 2 → 4),
blok II (1 → 3), blok III (6). Model zmieniany tylko między blokami, z `/clear`.

| Blok | Krok | Co obejmuje | Model i thinking (z górką) | Szacunek | Stan |
| --- | --- | --- | --- | --- | --- |
| I | 0 | Gałąź, testy kontraktu i luk | Opus 5.5 · high (min. medium) | 0,25–0,5 h | ✅ (06.11, ok. 0,5 h) |
| I | 2 | Edytor: panel „Nadwyżka” (osoba, kwota, „jako”: przychód / zaliczka / spłata pożyczki), domyślnie nadawca według jego ustawienia („pytaj” pyta), „po równo” i „proporcjonalnie do długów”; wspólna funkcja podziału `features/household/surplus.ts` | Opus 5.5 · xhigh (min. high) | 0,5–0,75 h | ✅ (06.11, ok. 0,5 h) |
| I | 4 | Szybki wpis: „W tym za” z celem i nadwyżką, ta sama funkcja | Opus 5.5 · high (min. medium) | 0,25–0,5 h | ✅ (06.11, ok. 0,5 h) |
| II | 1 | Silnik: funkcja podziału do `calc/household.ts`, testy z przykładami, edytor i szybki wpis na niej | Opus 5.5 · max (min. xhigh) | 0,5–1 h | ✅ (07.11, ok. 0,25 h) |
| II | 3 | Import: cel przy „w tym za”, nadwyżka w wierszu / grupie / temacie, „pytaj” części pyta; reguły pamiętają, kogo spłacają i jak dzielić górkę (bez stałych kwot, „najpierw dług” zawsze) | Opus 5.5 · max (min. xhigh) | 1,5–2 h | ✅ (07.11, ok. 0,5 h) |
| III | 6 | E2E, `/code-review`, CHANGELOG, D102 / T519+, rules, PR, CI, wydanie 1.19.0 | Sonnet 5.5 + Opus 5.5 · xhigh | 0,5–0,75 h | ✅ (07.11, ok. 0,5 h) |

**Decyzje użytkownika (06.11.2026, do zapisania jako D102 w kroku 6):** górka domyślnie nadawcy, według jego ustawienia
(„pytaj” naprawdę pyta), z przyciskami „po równo” i „proporcjonalnie do długów”; „spłata innej pożyczki” = tylko pożyczka
udzielona z Radaru (D100), bez długów między domownikami; reguły importu pamiętają podział (kogo spłaca, jak dzielić
górkę – bez stałych kwot poza częścią pożyczki, „najpierw dług” zawsze); poprawiane wszystkie trzy miejsca (import,
edytor, szybki wpis).

**Krok 0 – wynik.** Format zapisu bez zmian: górka to linie `splits` (część osoby = dług + jej część nadwyżki z `advance`
albo osobna linia z `inflowKind`; pożyczka – linia `loanId`). Testy:
- `tests/unit/surplus-baseline.test.ts` (5, przechodzą) – kontrakt: księga i silnik liczą taki zapis dobrze (dwie linie
  osoby w dowolnej kolejności, linia pożyczki, depozyt = suma przy osobach, warstwy = salda).
- `tests/unit/surplus-gaps-store.test.ts` – 3 opisują dziś: import zapisuje nadwyżkę części osoby „pytaj” jako przychód
  bez pytania (**potwierdzony błąd**); linia grupy ucięta do długu (AF-27, zgodnie z zamysłem – górka idzie do nadawcy);
  jawna druga linia „zaliczka” działa. 2 `it.fails` – cel kroku 3 (temat „do zrobienia” przy „pytaj” części) i kroku 4
  (szybki wpis zapisuje `inflowKind` części); w swoim kroku `it.fails` → `it`.
- `tests/e2e/surplus.spec.ts` – cel kroku 2 (panel „Nadwyżka” w edytorze).
- Szybki wpis: „pytaj” pilnowane tylko u nadawcy (`restToChoose`), część „w tym za” bierze `advance` z ustawienia osoby
  (pytaj → przychód bez pytania) – do kroku 4.

**Krok 2 – wynik.** Panel „Nadwyżka” w edytorze operacji (`SurplusPanel.tsx`) podpięty w `MemberPickers.tsx`:
- Czysta funkcja podziału i widoku `src/renderer/features/household/surplus.ts`: `surplusView`, `evenShares`, `debtShares`,
  `fitShares`, `writeSurplus`, `loanPart`.
- Przeliczanie: najpierw pełne spłaty długów (D102), górka dzielona ręcznie, „po równo” lub „proporcjonalnie do długów”.
  Grosze reszty zostają u nadawcy (T3). Nadwyżka osoby może spłacić otwartą pożyczkę z Radaru (D100).
- Zapis do `splits`: linia spłaty długu (`advance: false`) + linia nadwyżki z jawnym `inflowKind` (`income` / `advance`)
  albo pozostawiona na linii spłaty dla domownika z ustawieniem „pytaj” (do momentu wyboru traktowana jako przychód).
- Testy: `tests/unit/surplus-split.test.ts` (19 testów jednostkowych podziału i zapisu – przechodzą), `tests/e2e/surplus.spec.ts`
  (przejście z `test.fail` do `test` – zielone E2E z zapisem i weryfikacją w plikach JSON).

**Krok 4 – wynik.** Szybki wpis („W tym za” – `QuickApp.tsx` i `quickHost.ts`):
- Obsługa celu nadwyżki (`inflowKind`: `income` / `advance`) dla domowników w „W tym za” z blokadą zapisu i komunikatem, gdy domownik ma ustawienie „pytaj” (`m.inflow === 'ask'`) a cel nie został wybrany.
- Przyciski „po równo” i „proporcjonalnie do długów” korzystające ze wspólnych czystych funkcji `features/household/surplus.ts` (`evenShares`, `debtShares`, `surplusView`).
- Podgląd wpisu (`preview`) ostrzega przed niezdefiniowanym celem nadwyżki (`przychód czy zaliczka? Wybierz wyżej.`) i wskazuje wybrany cel.
- `quickTransaction` zachowuje pole `inflowKind` na liniach `splits`, a `quickAdd` wywołuje `rememberInflows` dla domowników z jawnym wyborem (`advanceChosen: true`).
- Testy: `tests/unit/surplus-gaps-store.test.ts` (przekształcenie `it.fails` w przechodzący `it`, testy dla przychodu, fi.json i sumy części > kwoty), nowy test E2E w `tests/e2e/surplus.spec.ts` (weryfikacja blokady, wyboru zaliczki, podziału „po równo” i zapisu w plikach JSON).

**Krok 1 – wynik.** Przeniesienie czystych funkcji podziału nadwyżki do silnika (`src/shared/calc/household.ts` i `src/shared/calc/quick.ts`), usunięcie tymczasowego `src/renderer/features/household/surplus.ts`:
- W `calc/household.ts`: `surplusView`, `sharesOf`, `evenShares`, `debtShares`, `shareMax`, `fitShares`, `writeSurplus`, `loanPart`, `memberPartLines`:
  - T519: domownik bez długu (`owed === 0`) zachowuje `id` i notatkę swojej linii przy przekształceniu w linię nadwyżki oraz przy powrocie do 0 zł.
  - T520: przekazanie nadwyżki osoby na spłatę pożyczki (`loanPart`) przepisuje wyłącznie linie tej osoby, bez cichego podnoszenia zaniżonych części innych osób do ich długu.
  - Zachowanie domyślnego celu `zaliczka` (`defaultAs === 'advance'`) w `surplusView` przy zerowej nadwyżce na linii spłaty (`beyond === 0`).
- W `calc/quick.ts`: `quickShareAs`, `quickSurplusInput`, `quickPartLines` (T521: zachowanie domyślnego ustawienia `zaliczka` domownika w podziale „po równo” / „proporcjonalnie” bez oznaczania go jako ręcznie wybranego `advanceChosen` oraz uwzględnienie wpisanej kwoty spłaty pożyczki w wolnej nadwyżce).
- Edytor (`SurplusPanel.tsx`) i szybki wpis (`QuickApp.tsx`) przepięte na funkcje z `calc/household.ts` i `calc/quick.ts`.
- Testy: `tests/unit/surplus-split.test.ts` (25 testów jednostkowych – przechodzą), pełny zestaw jednostkowy i E2E (`tests/e2e/surplus.spec.ts`) zielone.

**Krok 3 – wynik.** Import CSV (`DecisionFields.tsx`, `state.ts`, `rules.ts`, `options.ts`, `classify.ts`, `reconcile.ts`, `budget.ts`):
- Cel przy „w tym za” (`spłata` / `przychód` / `zaliczka`) i podział nadwyżki (`nadawcy` / `po równo` / `proporcjonalnie do długów`) w wierszu, grupie i temacie importu z użyciem `memberPartLines`, `evenShares` i `debtShares` z `calc/household.ts`.
- T522: nadwyżka części dla domownika z ustawieniem „pytaj” (`inflow === 'ask'`) zatrzymuje temat jako „do zrobienia” (`themeStatus === 'todo'`) i wyświetla szybkie przyciski wyboru (`przychód` / `zaliczka`); wybór zapisuje odpowiedź domownika w `fi.json` przy `runImport()` (`inflowVotes`, `rememberInflows`).
- T523–T524: reguły importu (`ImportRule`) pamiętają listę spłacanych osób (`alsoFor`) oraz sposób podziału nadwyżki (`surplusSplit`: `'even' | 'debts'`) bez stałych kwot PLN („najpierw dług” zawsze – `each: true`), edytowalne także w Ustawienia → Import (`RuleShares`, `ConditionsEditor`, `RulesAudit`) i udokumentowane w `docs/format-folderu.md`.
- T525: rozkład nadwyżki w `rowShares` (`reconcile.ts`) uwzględnia zakupy z tego samego pliku CSV (`owedWithFile`), najpierw spłacając długi nadawcy i osób z `alsoFor`, a dopiero wolną górkę dzieląc po równo lub proporcjonalnie do długów.
- Testy: `tests/unit/surplus-gaps-store.test.ts` (12 testów, w tym `it.fails` kroku 3 przekształcony w przechodzący `it` oraz T522–T525), `tests/e2e/surplus.spec.ts` (3 testy E2E: edytor, szybki wpis, import z nauką reguły – przechodzą), pełny zestaw Vitest (208 plików, 1937 testów) zielony.

**Krok 6 – wynik.** Przegląd `/code-review` całości diffu `main...HEAD`, dokumentacja i wydanie `1.19.0`:
- Poprawki po przeglądzie (T526):
  - `src/renderer/features/import/DecisionFields.tsx` i `src/shared/import/reconcile.ts` przepięte bezpośrednio na `surplusView`, `evenShares`, `debtShares` i `memberPartLines` z `src/shared/calc/household.ts` (usunięcie powielonych wzorów zaokrągleń).
  - Na linii reguły z `each: true` i `surplusSplit` (`'even' | 'debts'`) w `IncomeSharesEditor` pokazywane są przyciski `pytaj: [przychód] [zaliczka]`, gdy wyliczona nadwyżka z reguły > 0; kliknięcie zachowuje `each: true` (`advanceChosen: true`, `ask: undefined`), w `rowShares` tworzy część nadwyżki z `inflowKind: 'income' | 'advance'`, odblokowuje temat (`'done'`) i dopisuje głos w `inflowVotes` (test T526 w `tests/unit/surplus-gaps-store.test.ts`).
  - W `hasUnansweredAskSurplus` (`state.ts`) spłata bez `advanceChosen` porównywana z `owedLeftOfRow` dla danego wiersza zamiast globalnej sumy `view.total > view.owed` (brak fałszywego `'todo'` między niezależnymi tematami).
- Dokumentacja i wersja: `package.json` (`1.19.0`), `CHANGELOG.md` (`## 1.19.0`), `docs/decyzje.md` (`D102`, `T519`–`T526`), `.claude/rules/silnik.md` i `.claude/rules/import.md`.



## Ciąg G0–GD – stan (05.11.2026)

| Grupa | Wersja | Gałąź | Stan | PR | Zakres |
| --- | --- | --- | --- | --- | --- |
| G0 Porządek i triaż | – | – | ✅ wykonane | – | Triaż punktów audytu (SW.26, IM sp. 6–8, IN sp. 1, OP.10, OP.20, OP.42, ME sp. 4, PM sp. 2, AF-54, WY.14); usunięcie 60 lokalnych i 21 zdalnych gałęzi; czyszczenie worktree |
| GA Silnik i dane | 1.17.1 | `claude/1.17.1-silnik-dane` | ✅ wydane | #58 | Terminy naprzód, cena w Ładowni, boja roczna i cele w prognozie, ukryty containerId, wyrocznia T363/T341; pliki tylko do odczytu z przyciskiem odblokowania, bezpieczne Cofnij, duplikaty między kontami, zachowanie „w tym za” (T495–T503) |
| GB Reguły, schemat, import | 1.18.0 | `claude/1.18.0-reguly` | ✅ wydane | #59 | Zachowanie pól reguł `keptField` bez utraty danych, audyt reguły z zamkniętą/usuniętą pożyczką, impliedLoanRate z harmonogramu, rozpoznawanie PIT-38, regex z wiersza z `\d+`, ręczna kolejność reguł warunkowych (T504–T511) |
| GC Interfejs i drobne | 1.18.1 | `claude/1.18.1-interfejs` | ✅ wydane | #60 | Sankey w Planie miesiąca, telefon: nazwa pożyczki i własna godzina odprawy, eksport części pożyczek, edytor operacji bez depozytu na przyszłość, poprawki kontrastu i tagów (T512–T518) |
| GD Pakiet odbioru | – | – | ✅ gotowy | – | Aktualizacja tabeli „Do potwierdzenia”, `docs/postep.md`, `docs/audyt/ty.md`, `docs/audyt/maszyna.md` |

## Ciąg N1–R2 (D101) – stan

Koordynator: sesja główna (Opus 5.5 · xhigh) – „Przed grupą”, zlecenia, `/code-review`, PR, CI, scalenie (D71), wydanie,
wpisy. Wykonawcy: podagenci z modelem i thinking według D96 (tabela prac każdej grupy). Każda grupa: kod z testami, które
bez poprawki padają → pełne testy → `/code-review` (N1, N2 – xhigh, reszta – high) → poprawki → CHANGELOG i wersja → PR →
CI (Linux, Windows) → scalenie → wydanie → wpis tutaj → następna grupa bez pauzy. Po grupach silnika (N2, N3) wyrocznia
(AP-32) na migawkach audytu jako regresja.

| Grupa | Wersja | Gałąź | Stan | PR | Czas faktyczny |
| --- | --- | --- | --- | --- | --- |
| 0 – przygotowanie | – | `claude/audyt-1.15.4` | ✅ D101, porządek tego pliku, PR audytu scalony (bez wydania); poprawka E2E telefonu w nocy | #49 | 0,5 h |
| N1 Dane i import | 1.15.5 | `claude/1.15.5-dane-import` | ✅ wydane 04.11 07:33 (wpis w archiwum `postep-od-1.15.4.md`) | #50 | ok. 5,5 h (01:53–07:33) |
| N2 Silnik pieniędzy | 1.15.6 | `claude/1.15.6-silnik` | ✅ wydane 04.11 13:06 (wpis w archiwum `postep-od-1.15.4.md`) | #51 | ok. 8 h zegara (05:05–13:06) |
| N3 Opłaty, energia, gra | 1.15.7 | `claude/1.15.7-oplaty` | ✅ wydane 04.11 18:02 (wpis w archiwum `postep-od-1.15.4.md`) | #52 | ok. 10,5 h zegara (07:15–18:02, z przerwą 14:00–14:20) |
| N4 Zasady interfejsu | 1.15.8 | `claude/1.15.8-interfejs` | ✅ wydane 04.11 21:40 (wpis w archiwum `postep-od-1.15.4.md`) | #53 | ok. 9 h zegara (12:09–21:40, z przerwą) |
| N5 Ścieżki i ergonomia | 1.15.9 | `claude/1.15.9-sciezki` | ✅ wydane 05.11 02:28 (wpis w archiwum `postep-od-1.15.4.md`) | #54 | ok. 13 h zegara (12:45–02:28, z przerwą) |
| R1 Rozwojowe 1 | 1.16.0 | `claude/1.16.0-rozwojowe` | ✅ wydane 05.11 06:05 (wpis w archiwum `postep-od-1.15.4.md`) | #55 | ok. 4,5 h zegara (01:50–06:30, równolegle z N5) |
| R2 Rozwojowe 2 | 1.17.0 | `claude/1.17.0-rozwojowe` | ✅ scalone 05.11 13:31, wydanie z CI na `main` (wpis w archiwum `postep-od-1.15.4.md`) | #56 | ok. 4 h + 2,5 h zegara (02:40–06:45, 10:50–13:31) |

## Stan ciągu (wznowione 04.11.2026 ok. 14:20 po przerwie na prośbę użytkownika)

Notatki koordynatora poza repozytorium: `C:\CC-Projekty\FI-wt\_notatki\` (`notatki-n1.md` … `notatki-n5.md` – raporty
podagentów, linie CHANGELOG, „do potwierdzenia”, otwarte; `n*-review*.md` – uwagi przeglądów). Drzewa robocze z
`node_modules` / `.tools` jako junction do tego repozytorium – **przed `git worktree remove` usuń same łącza**
(`[System.IO.Directory]::Delete(<łącze>, $false)`; `.claude/rules/testy.md`). Po przerwie: `git worktree list`, ten plik,
notatki, dalej od pierwszej grupy niewydanej.

- **N1–N5, R1, R2** – ✅ wszystkie scalone i wydane (PR #50–#56); wpisy grup w archiwum `postep-od-1.15.4.md`.
- **Drzewa robocze po ciągu** (`git worktree list`): `FI-wt\n4a`, `n5`, `n5b`, `n5d`, `n5e`, `n5f` – gałęzie scalone,
  bez niezapisanych zmian; do usunięcia (najpierw łącza `node_modules` / `.tools`). Lokalny `main` w
  `C:\CC-Projekty\FinancialIntel` – `git pull` przed nową pracą.
- **Node lokalnie:** systemowy 20.12 jest za stary (`check-node.mjs` blokuje `npm test` / `build`) – w sesji dopisz na
  początek `PATH` folder `.tools\node-v24.21.0-win-x64` (typecheck działa i na 20).

**Lekcje z ciągu:** równolegle najwyżej 4–5 podagentów (więcej – zbyt wolne E2E i niestabilności); jeden przegląd xhigh
całości + jeden high na poprawkach, dalej tylko przy poważnych uwagach; numery T przydzielaj podagentom z góry.

### Do Twojej decyzji
- **Rekordy z atrybutem „tylko do odczytu”** – ✅ **Zatwierdzone przez użytkownika 05.11.2026:** wdrożono wariant rekomendowany (wykrywanie przy otwarciu folderu z czytelnym komunikatem i przyciskiem „Zdejmij blokadę” w Synchronizacji / Ustawieniach, T500).

### Do potwierdzenia (zasada wątpliwości, D101 pkt 4)
Zachowanie widoczne dla Ciebie, którego nie rozstrzygały D99 i D100 – ✅ **Wszystkie warianty rekomendowane zaakceptowane przez użytkownika 05.11.2026 („Zgadzam się na wszystko”).** Poniższa tabela stanowi trwały zapis przyjętych ustaleń:

| Grupa | Sprawa | Wybrany wariant | Gdzie |
| --- | --- | --- | --- |
| GC | Sankey Planu miesiąca | wizualizacja przepływu pensji i wpływów na koszty stałe, kontenery i rezerwy; podział części pożyczek w eksporcie; telefon z nazwą pożyczki i czasem odprawy | T512–T518 |
| GB | Ochrona pól reguł i audyt | zachowanie nieznanych pól reguł bez kasowania (`keptField`); audyt reguły oznacza zamknięte/usunięte pożyczki; `impliedLoanRate` z harmonogramu; PIT-38 rozpoznawany po tytule/kontrahencie | T504–T511 |
| GA | Rekordy tylko do odczytu i Cofnij | przycisk „Zdejmij blokadę” w Synchronizacji / Ustawieniach; Cofnij odmawia nadpisania zmienionego wpisu; duplikaty między kontami bez względu na format; zbiorcza decyzja domownika zachowuje shares | T495–T503 |
| R2 | Plan spłaty pożyczek | plan nie chce więcej niż raty harmonogramu + nadpłata; przechodzi tylko rata pożyczki spłaconej wcześniej; lawina bez oprocentowania liczy jak 0 %, kula – najmniejsza „do spłaty” z Radaru; plan od bieżącego miesiąca, miesiąc = 1/12 roku; nadpłata zapisywana jak dotąd w wierszu pożyczki; plan bez końca – „—” zamiast sumy odsetek | T480–T484 |
| R2 | Prognoza wieloletnia | „pensja × wzrost” = wpływy z pracy × wzrost, pensja planu rośnie z inflacją kosztów; domyślne: ostrożny 0 % / 5 %, bazowy 4 % / 3 %, optymistyczny 7 % / 2,5 %, dostawy i jednorazowe 0, od roku 2; jednorazowe – w ostatnim miesiącu roku z osłon × inflacja; siła floty netto odejmuje braki, bez rezerwy PIT-38; domyślnie 5 lat, panel pod kursem | T485–T489 |
| R2 | Kurs i prognoza – pożyczki | przyjęte średnie koszty (historia < 3 mies.) traktowane jak średnia z ratą pożyczki z kontenerem (kurs odejmuje ratę i płaci ją w jej miesiącach); spłata pożyczki udzielonej wraca do osłon bez dokowania (jak silnik, T70) | T486–T488 |
| R2 | Sankey miesiąca | dwa widoki przełącznikiem (domyślnie „Przychód i koszty”); przepływy spoza przychodu i kosztów od źródła prosto do celu, pod własnym nagłówkiem; procent od wszystkich przepływów, „Pozostałe” tylko dla kategorii; miesiąc w toku „Ponad koszty (do dziś)”; długa nazwa ucięta, kwota zawsze cała | T490, T491 |
| R2 | Kwota w walucie | nowa kwota startuje z waluty ostatniej takiej operacji (bez niej EUR); „Zapisz i następny” zostawia walutę rozwiniętą; w eksporcie znak jak kwota w złotych; wyszukiwanie po kodzie i kwocie | T492–T494 |
| R1 | Import CSV innego banku | domyślna nazwa konta „Drugi bank”; kreator proponuje nowe konto, zastąpienie kolumn – potwierdzenie; kolumny zapisane przy „Zapisz”; konto mBanku z mapowaniem zostaje „mBank”; przypomnienia o imporcie i szukanie w Pobranych tylko dla mBanku; „Opis z banku” operacji CSV = cały wiersz pliku; goły „BLIK” na wpływie = przelew od osoby; wpłata we wpłatomacie – przychód do decyzji; panel „Plik z banku” | T460–T462 |
| R1 | Import w Web Workerze | bez pomiaru w maszynie wirtualnej (lokalnie 20 000 wierszy: okno bez odpowiedzi ok. 560 → 200 ms, całość dłużej o ok. 0,3–0,8 s) – pomiar w maszynie (IM.55) do zrobienia | T463–T465 |
| R1 | Reguły z warunkami | „wszystkie” z ≥ 2 warunkami przed regułami marek, jeden warunek i „którykolwiek” po słowach; kierunek tylko w „Dla”; „Tytuł zawiera” – całe słowa, „kontrahent zawiera” – fragment; „Zapamiętaj” zmienia regułę z warunkami, która zdecydowała; wpisy ręczne – tylko wydatki (kategoria, kto płaci); reguła nieczytelna (z nowszej wersji) – tylko „usuń”; starsza wersja reguły z warunkami nie stosuje | T467–T471 |
| R1 | Kalendarz Radaru | domyślnie lista; widok i miesiąc w szkicu okna; dni przyszłych miesięcy bez energii, dni naprzód bieżącego – jedna prognoza „≈”; wydane ponad przydział kolorem akcentu; dni minione z planu w obecnym stanie | T472–T474 |
| R1 | Opis formatu folderu | link do GitHuba (offline się nie otworzy), w Ustawieniach → Folder i kopie zamiast F1 | T475, T476 |
| N5 | Start budżetu (KR.29) | najpierw `fi.json` ze startem, potem salda, plan i kontenery; odmowa – nic w folderze, ponowne kliknięcie od nowa; niedokończony start – baner „Start budżetu niedokończony – Dokończ” (tylko brakujące rekordy, bez „Pomiń”; do tego czasu gra, cele ICTTJ i rozliczenia czekają; per komputer); wolny folder > 15 s – toast i czekanie; osłony poniżej minimum kolorem akcentu | T445, T446 |
| N5 | Autostart i ustawienia komputera | start nigdy nie usuwa wpisu autostartu (wpis z wersji sprzed poprawki albo drugiej kopii przy „wyłączone” zostaje, dopóki nie przełączysz w tej kopii); przełącznik pokazuje prawdziwy wpis z notką; przy zajętym `config.json` przełącznik zostaje w nowym położeniu z komunikatem „działa, zapis ponawia się”; folder ICTTJ, program, token, folder kopii i aktualizacje – „zmiana nie została zapamiętana” | T433, T434 |
| N5 | Konflikty – decyzje | „Zaakceptuj nowsze” według kart; przy nowszej kopii i świeżych zmianach oryginału grupa zostaje dla Ciebie z komunikatem; zachowanie oryginału przy oryginale zmienionym z zewnątrz zatrzymuje go w nowej postaci | T431 |
| N5 | Eksport „Miesiące” | przychody i koszty miesiąca w toku do dziś; kolumny „Zaplanowane koszty” i „Zaplanowane przychody – data po dziś” (w zakończonych 0,00) | T421 |
| N5 | Konto Gotówka | dawne wypłaty z bankomatu (wydatek „Gotówka”) bez konwersji – saldo Gotówki wyrównasz jednym potwierdzeniem salda; reguła „wydatek Gotówka” ustępuje przelewowi, gdy jest konto Gotówka; tag zachowuje pierwszą pisownię jako nazwę; pasek sum Operacji liczy też wiersze z przyszłą datą | T420–T423 |
| N5 | Eksport | „Części” ma wiersz dla każdej operacji (jedna tabela przestawna); daty w Excelu jako rrrr-mm-dd jak w CSV; okres eksportu zapamiętany na tym komputerze; części ponad sumę z resztą 0 zł; odrzucony podział nie jest „niezapisany” przy zamknięciu; „Części – CSV” w pustym okresie – komunikat zamiast pliku | T425–T428 |
| N5 | Nowy komputer i konflikty | lista „Ustaw na tym komputerze” tylko po pierwszym otwarciu wystartowanego budżetu na komputerze bez folderu, do „Gotowe” albo ×; „Zachowaj tę wersję” też odmawia przy zmianie pliku; 15 najnowszych sekcji CHANGELOG w oknie „Co nowego”; słowa „wersja niezachowana”, „pożyczona komuś” | T430–T434 |
| N5 | Konto nowego wpisu | najpierw konto ostatniego wpisu ręcznego w folderze (bez operacji zakładanych przez aplikację), potem wybór tego komputera, potem pierwsze konto | T441 |
| N5 | Dokowanie | wpis z pierwszych dni bez historii banku przed startem nigdy sam nie staje się „Portfel XTB?”; potwierdzenie dopłaty zapisuje rekord dokowania bez wpisu ICTTJ, meldunek 30 dni, naruszenie w grze zostaje, telefon bez meldunku; „dostawa” to tylko wypłata z XTB; para na Portfelu XTB (B69) tylko w „Do zadokowania”, po „Zadokuj” – ostatnią dostawą | T435–T438 |
| N5 | Domownicy | zakup z pieniędzy celu nadal pyta „plan czy impuls?”; edytor Operacji z „pytaj” zapisuje od razu – do wyboru reszta jako przychód; w dzienniku zakup samego domownika nie liczy się wcale | T439 |
| N5 | Szybki wpis i Operacje | Alt+P / Alt+I zamiast „plan / impuls” pod kwotą; edytor wydatku: Data, Konto, Tytuł pod Kategorią; pamiętane tylko „cała historia” i „od – do”; Ctrl+N zostawia wyszukiwanie, inne filtry zdejmuje; czytelna wielkość liter tylko w podpowiedziach i Namierzonych celach; aliasy tylko ręcznie; Wywiad – 12 najnowszych wpisów dziennika | T440–T444 |
| N5 | Kreator | propozycje kopert maleją proporcjonalnie do 10 zł (propozycja pensji D70 bez zmian); podpowiedź kopert codziennych – tylko tekst; opłata sezonowa (ogrzewanie X–IV) nie jest proponowana jako harmonogram; rachunek zmienny tylko co 2 mies.; przed kreatorem w Meldunkach tylko sprawy folderu | T445–T447 |
| N5 | Debriefing i przegląd roczny | przypomnienie roczne osobnym przełącznikiem, domyślnie włączone; tydzień w toku nie do otwarcia przed niedzielą 18:00; debriefing miesiąca w toku bez stopy oszczędności; „Zaplanowane” w przeglądzie rocznym tylko przy miesiącu z historią | T448, T449 |
| N4 | Odmowy i „Cofnij” | zamiana „od” / „do” z komunikatem zamiast odmowy; 0 zł zapisywane z ostrzeżeniem; „Cofnij” najmniej 8 s, licznik długości od 80 %; usunięcie tokenu i przeniesienie do Kosza pytają; przełącznik scenariusza ICTTJ zostaje z banerem | T400–T402 |
| N4 | Odprawa z hierarchią | „sprawy dnia” i najwyżej 8 linii; inne powiadomienia czekają na odprawę do 09:00 (albo jej godziny, najpóźniej 12:00); 3 i więcej naraz = jedno, klik otwiera Mostek; progi gry przeniesione do Ustawień; z ustawioną godziną wcześniejsze otwarcie nie wysyła odprawy, wybór opcji ustawia 07:00 | T405–T409 |
| N4 | Poranny dotyk | okno zostawione na noc przechodzi na Mostek przy pierwszym dotyku po co najmniej 30 min bez dotyku | T411 |
| N4 | Teksty | zoom do siatki 10 %; inflacja i drill bez wymuszonego jednego miejsca po przecinku; cisza nocna „od = do” przyjmowana z komunikatem (wyłączona) | T403, T404 |
| N4 | Szybki wpis – słowa pól | informacja o przyjętej, ale zmienionej wartości dopisana do „Zapisano” (okno czeka 4 s), tylko z tego samego działania | T413, T417 |
| N4 | Nazwy w banku | nazwa, którą import przypisałby innemu domownikowi (także zawierająca jego nazwę – „JAN KOWALSKI SENIOR” przy „JAN KOWALSKI”), nie wraca po „Cofnij” i nie da się jej dopisać (komunikat); „+ domownik” nie pojawia się dla takiej nazwy; najwyżej 20 nazw | T414, T416 |
| N4 | „Cofnij import” i eksport | operacja przywrócona przez cofnięcie i zmieniona przez Ciebie zostaje po „Cofnij”; ponowienie cofniętego importu po późniejszym imporcie odmawiane w całości (nie część wierszy); pusty Excel – „Brak operacji i miesięcy w okresie.” | T412, T415 |
| N4 | Meldunek „Zaliczki przy długu” | „Spłać” / „zostaw” na nieaktualnym meldunku – komunikat „nic do zmiany” | T400 |
| N3 | Opłata zapłacona z celu albo zakupem do zwrotu | zapłacona w Ładowni i silniku – cykl zamknięty, zbiornik nietknięty (zebrane zostaje na następny termin), zwrot domownika to spłata długu; dawny przelew z ukrytym kontenerem nie płaci nigdzie | T393 |
| N3 | Zaległe opłaty | liczone od startu budżetu albo miesiąca dodania kontenera – po aktualizacji stare luki w historii pojawią się od razu („Zapłacone poza budżetem” je czyści); opłata ustawiona jako miesięczna, a płacona co 2 miesiące, pokaże pominięte miesiące; płatność przed dniem następnego terminu idzie najpierw na zaległy | T375, T376 |
| N3 | Boje i pole „Płatność” | boja zamyka się tylko operacją z jej nazwą; pole „Płatność” pokazuje następny termin; silnik trzyma w zbiorniku pieniądze na niezapłacony cykl (tylko notka) | T376, T378 |
| N3 | Energia dziś przy pensji częściowej | dopiski „pensja częściowa”, „bez pensji w tym miesiącu”, „nie więcej niż zostało w miesiącu”; zwrot wcześniejszego zakupu nic nie daje dziś, zwrot tego samego dnia znosi zakup tej samej kategorii głównej (nie sklepu) | T370, T371 |
| N3 | Kadłub od 99 % | „Dopełnij kadłub z osłon” widoczny zawsze, gdy kadłubowi brakuje, a osłony mają nadwyżkę (także w 1 %), bez automatycznego dopełniania; raty celów i dokowanie nadal wymagają 100 % kadłuba; „Pokryj z koperty” domyślnie z koperty z największą rezerwą; linia „firewall wyłączony” na Mostku stale, póki rozkaz wyłączony | T372–T374 |
| N3 | Zamrażanie dni po przerwie | pytanie, gdy import spóźniony > 3 dni (inaczej 7); „Zamroź bez danych” wstrzymuje pytanie do następnego importu, na tym komputerze; konto nigdy nieimportowane niczego nie wstrzymuje; dni czekają najwyżej 7 dni od pierwszego pytania; misja tygodnia czeka razem z dniami luki | T380, T381 |
| N3 | Misje | nazwa „Zaciemnienie” (inaczej „Nocna wachta”); „Dziś bez wydatków” przy wydatku z dziś zapisuje i ostrzega, nie odmawia; „Inwentaryzacja” liczona po chwili zapisu potwierdzenia (ponowne potwierdzenie tego samego salda też się liczy) | T383 |
| N3 | Kurs i symulator | brak nie przechodzi na następny miesiąc: osłony kończą na 0, kurs pokazuje „Brakuje na koszty” jako sumę 12 mies.; „Zasięg po resztce miesiąca” tylko, gdy różni się od „teraz”, i zakłada, że spóźnione spłaty pożyczek wrócą w tym miesiącu; wszystko pełne – „teraz” (także cele) | T385–T387 |
| N3 | Trend poduszki | koniec miesiąca tylko dla zakończonych miesięcy; w Wywiadzie pod „Bilans paliwa”, linia „rosną w N z M mies.”; przy ukrytych kwotach zmiana w zł bez znaku i strzałki, zmiana zasięgu widoczna | T388 |
| N3 | Opłata zapłacona wydatkiem z datą po dziś | płaci termin dopiero w dniu płatności; do tego czasu Ładownia „zaplanowane dd.mm” bez „Zapłacone (dziś)”, odprawa bez alertu (także po 3 dniach łaski), Radar bez tego terminu | T398 |
| N3 | Termin zapłacony wpisem naprzód | znika z Radaru i z „Płatność” w Ładowni (kolejne miesiące też); „Zapłacone (dziś)” nie ma, gdy dzisiejsza płatność zamknęłaby termin tylko przez przesunięcie | T398 |
| N3 | Potwierdzenia salda w „Inwentaryzacji” | dzień potwierdzenia = późniejszy z chwili potwierdzenia i dnia salda; zapisane przed 1.15.7 – po dniu salda, jak w 1.15.6 (import z tygodnia aktualizacji z saldem z niedzieli nie zalicza tygodnia) | T383 |
| N1 | Zmiany w trakcie niedostępności folderu | folder tylko do odczytu jak dotąd: nowe zmiany odrzucane z komunikatem, czekają tylko przyjęte wcześniej (inaczej: przyjmować w pamięci) | T315 |
| N1 | Szybki wpis tuż przed wykryciem braku folderu | „Wpis przyjęty, ale jeszcze niezapisany…”, okno zostaje 4 s | T317 |
| N1 | Pytanie „Zmienić operację?” poza edytorem | z nazwą operacji (pojawia się też na innym ekranie) | T319 |
| N1 | Odpowiedzi kreatora w toku | na tym komputerze, osobno dla folderu; baner „Kreator startu jest w toku (krok N z 7)” | T319 |
| N1 | Ten sam numer rachunku na innym koncie | wiersz pokazany, domyślnie nie przenoszony | T321 |
| N1 | „Usuń duplikat” w imporcie naprawczym | zaznaczone, gdy kopia przyszła z importu bez innej decyzji; zadokowana, spłacana przez domownika, spłacająca inne zakupy albo tylko do odczytu – nigdy (z powodem) | T321 |
| N1 | Kilka kont z numerem pliku | wygrywa konto z importem mBanku | T322 |
| N1 | Rozpoznanie a reguła | słowo z tytułu i reguła przelewu własnego mają pierwszeństwo; domownik będący pożyczkobiorcą – wygrywa pożyczka; pożyczka wygrywa z regułą tylko od dnia jej udzielenia | T325 |
| N1 | „w tym za X” | część wiersza może przekroczyć dług, część grupy / tematu – nigdy (licząc zakupy i własne wpłaty X z pliku); wpłata ≥ cały dług spłaca wszystkie zakupy | T327–T329 |
| N1 | Temat z jednakową decyzją kilku marek z „w tym za” | wiersz tematu bez edytora części: „w tym za – ustawione w markach”; zmiana w temacie trafia do każdej marki, kwoty marek bez zmian | T336 |
| N2 | Ostrzeżenie przy przenoszeniu do celu | także gdy przeniesienie przekracza brakującą kwotę (nie tylko przy pełnym celu), z „tylko brakujące”; nigdy nie blokuje | T340 |
| N2 | Para do zadokowania | liczona według puli także dla bliskich kwot (B22) i wpływów wpisanych na Portfelu XTB (B69); komputer bez odczytu ICTTJ i telefon liczą zwykłą kolejnością do dokowania | T341 |
| N2 | Opłata zapłacona przed startem | w miesiącu startu odkłada 0 zł, następny cykl od kolejnego miesiąca; każda połączona płatność sprzed startu zamyka swój cykl | T345 |
| N2 | Pensja 0 zł | alarm tylko w Planie (bez Mostka i odprawy); prognoza zakłada pełną pensję co miesiąc | T346 |
| N2 | „Wycofaj dokowanie” i kategorie | bez okna potwierdzenia, tylko „Cofnij” 8 s; usunięcie kategorii głównej zabiera nieużywane podkategorie; koperta 0 zł liczy się jako „w użyciu” | T360, T361 |
| N2 | Wpłata domownika | reguła nie zapisuje reszty – reszta zawsze z ustawienia osoby (istniejące reguły spłaty dla osób z ustawieniem „zaliczka” wysyłają resztę do depozytu); niezależny przychód wskazujący zakup też go spłaca; zmiana opcji tej samej osoby zachowuje linie „w tym za” i pożyczki | T350, T351 |
| N2 | Meldunek „Zaliczki przy długu” | pyta tylko o dług nadal do oddania przez zaliczkę, także o zaliczki wybrane świadomie; „zostaw” raz na wpłatę | T352 |
| N2 | Spłata pożyczki dowolną wpłatą | „kto zapłacił” tylko, gdy płacił ktoś inny (wtedy wszyscy płacący); „zapamiętaj” domyślnie wyłączone; cała spłata z szybkiego wpisu zapisana jako wpływ z częścią pożyczki; część z reguły – na każdą wpłatę, suma dla kilku wpłat nie trafia do reguły | T355–T359, T368 |
| N1 | Audyt reguł | tylko wskazuje operacje do poprawy, bez naprawy jednym kliknięciem; stare błędne operacje sprzed 1.15.5 – ręcznie | T326 |

## Po ciągu N1–R2 – co dalej (do wyboru przez użytkownika)

Ciąg D101 kończy się na R2; dalszej grupy nie ma w planie. Propozycje (żadna nie jest zaczęta):
1. **Porządek po ciągu** (Sonnet 5.5 · medium, ok. 0,25 h): usunięcie drzew `FI-wt\*` i scalonych gałęzi lokalnych i
   zdalnych `claude/1.15.*`–`1.17.*`, `git pull` w głównym repozytorium.
2. **Odbiór 1.15.5–1.17.0 przez użytkownika:** tabela „Do potwierdzenia” wyżej (warianty wybrane bez Ciebie) i „Do Twojej
   decyzji” (rekordy tylko do odczytu) – odpowiedzi trafią do jednej grupy poprawek.
3. **Rzeczy otwarte z grup** (archiwum, punkty „Otwarte” N1–R2) – np. Sankey w Planie miesiąca, podpowiedź oprocentowania,
   pomiar Workera w maszynie (IM.55), niestabilny `ap20.spec.ts:53`; raport maszyny wirtualnej i `docs/audyt/ty.md`.
4. **iPhone iD / iE** – wstrzymane (D98), tylko na osobną decyzję.


## Kolejka prac

Czas = praca Claude Code w sesji (czytanie, pisanie, testy, poprawki), bez testowania przez użytkownika i bez czekania
na CI. Model i thinking z górką. Ukończone grupy E0 … 1.15.1 i iA–iC z czasami: archiwum dziennika, sekcja „Kolejka
prac” (razem ok. 63 h; ciąg M–V zmierzone ok. 17 h przy planie ok. 24–25 h).

| Grupa | Etapy | Model | Thinking | Czas Claude'a | Wydanie | Co potrzebne przed startem | Stan |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **N1** | Dane i import po audycie: folder danych przed zapisem, tożsamość wiersza banku, szkic przy „Zmień mimo to”, pożyczka przed regułą, „+ w tym za” (AP-1, 2, 6, 7, 8; AF-1 K, AF-2 K, AF-3 W, AF-9 W, AF-26 W, AF-27 W) | Opus 5.5 | xhigh (max w AP-6, AP-7) | 2,5–4 h (z górką 4,5 h) | 1.15.5 | D101 | ⏳ |
| **N2** | Silnik pieniędzy po audycie: przeniesienie środków celu w chwili zapisu (zamiast T129), „reszta jako zaliczka” + naprawa danych, płatność sprzed startu, „Wycofaj dokowanie”, usuwanie kategorii, plan = silnik, dostawa według puli, wyrocznia jako regresja (AP-3, 4, 5, 9, 11, 12, 32); nowa funkcja: wpłata od dowolnej osoby spłaca pożyczkę (D100) | Opus 5.5 | **max** | 3–4,5 h (z górką 5,5 h) | 1.15.6 | – (S4, T163 – D99) | ⏳ |
| **N3** | Opłaty, energia, gra: jeden stan opłaty, energia dziś w granicach miesiąca, zamrażanie po przerwie, kadłub, Kurs = Mostek, trend poduszki (AP-10, 13, 14, 17, 18, 30, 31) | Opus 5.5 | xhigh (max w AP-13, AP-17) | 2,5–3,5 h (z górką 4 h) | 1.15.7 | – (D99) | ⏳ |
| **N4** | Zasady interfejsu: komunikat przy każdym odrzuceniu, „Cofnij” wszędzie, teksty, odprawa z hierarchią (AP-15, 16, 22, 23) | Sonnet 5.5 | high (Opus high przy logice) | 2–3 h (z górką 3,5 h) | 1.15.8 | – | ⏳ |
| **N5** | Ścieżki i ergonomia: kreator, domownicy, szybki wpis, debriefing, dokowanie, konflikty, nowy komputer, eksport, Operacje (AP-19–21, 24–29, 33, 34, 36–38) | Opus 5.5 | high (xhigh przy silniku) | 3–4,5 h (z górką 5 h) | 1.15.9 | – (D99, D100) | ⏳ |
| **R1** | Rozwojowe 1: import w Web Workerze (AP-35, po pomiarze w maszynie), kalendarz miesiąca na Radarze (AP-42), dowolny CSV – drugi bank (AP-43), reguły I / LUB i dla wpisów ręcznych (AP-45), opis formatu folderu (AP-47) | Opus 5.5 | xhigh (high przy UI) | 3–4,5 h (z górką 5 h) | 1.16.0 | D101 | ⏳ |
| **R2** | Rozwojowe 2: plan spłaty pożyczek (AP-41, bez karty kredytowej – D101), prognoza wieloletnia bez IKE / IKZE / PPK (AP-44), Sankey miesiąca (AP-46), kwota w walucie (AP-48) | Opus 5.5 | **max** (plan spłaty – silnik) / xhigh | 3–5 h (z górką 6 h) | 1.17.0 | – (D101) | ✅ PR #56 |
| **iD** | iPhone: Ładownia i gwiazdy – dokowanie z ICTTJ, Ładownia, Mapa gwiezdna (IP15–IP17) | Opus 5.5 | **max** (z IP15; bez niego xhigh) | 1,25–1,75 h z IP15, 0,5–0,75 h bez (z górką 2 h; plan był 4–4,5 h – grupy iA–iC trwały 0,15–0,3 planu) | później | odpowiedź: czy folder danych ICTTJ jest na OneDrive (bez tego IP15 odpada); limit tygodniowy po iC; komenda | ⏸ wstrzymane (D98) |
| **iE** | iPhone: Dowództwo – Dowództwo, Wywiad, kreator, Ustawienia, zapisy w tle (IP18, IP19, IP21, IP22, IP24) | Opus 5.5 | **xhigh** (D96; max tylko w krokach silnika pieniędzy albo granicy ICTTJ) | 5,5–7,5 h (z górką 8 h) | później | decyzje: IP21 (kreator – propozycja: bez), IP24 (zapisy w tle z telefonu) | ⏸ wstrzymane (D98) |
| | **iPhone iA–iE (D92)** | | | **24–31,5 h (z górką 34 h)** | | | |


## Przed grupą iD – iPhone: Ładownia i gwiazdy (21.10.2026)

1. **Co trzeba wiedzieć** – grupy iA–iC wydane (1.13.0–1.15.0, PR #42–#44); po iC przerwa (D93). Grupa iD (1.16.0):
   - IP15 Dokowanie z ICTTJ – tylko gdy folder danych ICTTJ jest na OneDrive. Telefon czyta z niego wyłącznie
     `payouts/**` i `forecasts/*.json` (Graph, to samo logowanie – `Files.ReadWrite` obejmuje cały OneDrive, w Entra
     nic nie dochodzi) i nigdy nic do niego nie wysyła: osobna kopia tylko do pobierania, bez obecności telefonu i bez
     kopii konfliktu w folderze ICTTJ. Na telefonie: wybór folderu ICTTJ w ustawieniach telefonu, panel „Dokowanie” na
     Mostku, okno dokowania z podziałem, wypłata bez pary w mBanku po 3 dniach roboczych → Portfel XTB (D72), meldunek
     „Dokowanie”, scenariusz ICTTJ na Mapie gwiezdnej. Bez IP15 dokowanie zostaje na komputerze – liczby na telefonie i
     tak są te same (dokowania leżą w folderze FI).
   - IP16 Ładownia – ekran komputera na telefonie: kontenery (dodanie, zmiana, archiwizacja, historia kwot), linia
     zanurzenia, zbiorniki, symulacja, propozycje opłat, nowe ceny i ciche kontenery, harmonogram miesięcy; meldunek
     „Ładownia” rozpatrywany na telefonie.
   - IP17 Mapa gwiezdna – cele (dodanie, kwota, termin i rata, archiwizacja z przeniesieniem pieniędzy); kolejność celów
     przyciskami ↑ ↓ – na komputerze przeciąganiem, które na iPhonie nie działa pewnie.
   - Zapisy w tle z telefonu (zamrażanie dni gry, cele ICTTJ z prognozy) – nie w iD (IP24, grupa iE). Format folderu
     bez zmian.
2. **Co użytkownik musi powiedzieć**:
   - IP15: czy folder danych ICTTJ jest na OneDrive, a jeśli tak – gdzie (np. `OneDrive\ICT Trade Journal`).
     Propozycja: tak → IP15 jak wyżej (telefon podpowie folder z `journal.json` w głównym folderze OneDrive); nie → iD
     bez IP15.
   - Procent limitu tygodniowego teraz (po iA–iC) – kolumna „Rzeczywiste”.
   - Przed iE (można już teraz): IP21 kreator startu – propozycja: bez niego (budżet startuje na komputerze: kreator
     dzieli środki i proponuje pensję z historii z banku, a import z mBanku jest tylko na komputerze; telefon przed
     startem budżetu mówi, że kreator jest na komputerze). IP24 zapisy w tle z telefonu – propozycja: tak (telefon w
     użyciu zamraża dni gry i – z IP15 – uzupełnia cele ICTTJ, jak komputer w użyciu, z tą samą kontrolą konfliktu);
     bez tego dni zamraża komputer przy otwarciu, a do tego czasu ocena dnia może się zmienić po późniejszej edycji
     operacji.
   - Uwagi z telefonu do iA–iC (jeśli są) – poprawki wejdą do iD.
3. **Co przygotować** – nic nowego (uprawnienie OneDrive obejmuje folder ICTTJ, nowych wtyczek nie ma).
4. **Model, thinking, czas** – tabela prac (D90); grupy iA–iC trwały 0,15–0,3 planu:

| Krok | Co obejmuje | Model i thinking (z górką) | Czas Claude'a |
| --- | --- | --- | --- |
| iD-1 | Folder ICTTJ na telefonie: kopia tylko do pobierania (`payouts/`, `forecasts/`), wybór folderu, odświeżanie razem z synchronizacją, stan ICTTJ w oknie (IP15) | Opus 5.5 · max (minimum xhigh – granica „nigdy nie zapisuj w folderze ICTTJ”) | 0,5–0,75 h |
| iD-2 | Dokowanie na telefonie: panel na Mostku, okno dokowania, Portfel XTB, meldunek (IP15) | Opus 5.5 · xhigh (minimum high) | 0,25 h |
| iD-3 | Ładownia na telefonie, meldunek ładowni (IP16) | Opus 5.5 · xhigh (minimum high) | 0,25 h |
| iD-4 | Mapa gwiezdna na telefonie, kolejność przyciskami (IP17) | Opus 5.5 · high (minimum medium) | 0,1–0,25 h |
| iD-5 | E2E telefonu, przegląd zrzutów, `/code-review` high, CI (Linux, Windows, macOS), wydanie 1.16.0 | Opus 5.5 · xhigh | 0,25 h |
| Razem | rekomendacja: Opus 5.5 · max z IP15, xhigh bez niego | | z IP15 1,25–1,75 h (z górką 2 h), bez 0,5–0,75 h (z górką 1 h); plan był 4–4,5 h |

Limit tygodniowy (D93): iD ok. 2,5 % (bez IP15 ok. 1 %), z górką 3,5 % – przeliczę po procencie po iC.

## Grupa 1.20.0 – wykonawcy i zmiany grupowe (od 15.11.2026)

Gałąź grupy `claude/1.20.0-zmiany-grupowe` (od `91a7a0b`). Wzór: ICTTJ `claude/paczka-1.26.0` (ciąg Z) i
`Clatir/RegulatedDay`. Decyzje: D104 (wykonawcy, grupa = ciąg, jedno CI), D105 (zmiany grupowe), T531 (CI tylko na PR
i `main`). Sesja główna Opus 5.5 · high; wykonawcy w tej sesji przez `general-purpose` z modelem i thinking z pliku
wykonawcy (agenci widoczni od nowej sesji). PR dopiero w B4 – jedna runda CI.

| # | Krok | Wykonawca · przegląd | Model · thinking | Czas | Stan |
| --- | --- | --- | --- | --- | --- |
| A0 | `.claude/agents/wykonawca-*`, skill `etap`, CLAUDE.md, D104, D105, T531, `ci.yml` | sesja główna · medium | Opus 5.5 · high | 20–30 min | ✅ 15.11 (`9130c45` + poprawki przeglądu; ok. 35 min) |
| B0 | Kontrakt B1–B3 (niżej) | sesja główna | Opus 5.5 · high | 15–20 min | ✅ 15.11 |
| B1 | Zaznaczanie (Ctrl / Shift / Shift+strzałki / Ctrl+A / Esc) na `ticked` | `wykonawca-sonnet` · high | Sonnet 5.5 · high | 15–25 min | ✅ 15.11 (≈ 5 min wykonawcy; `a44e3e5`; 29 testów) |
| B2 | Nowe zmiany zbiorcze (dzień, tagi, plan / impuls, wyjaśniona, ładownia, cel, pożyczka), `opState`, skutek ładowni i pożyczek | `wykonawca-opus` · xhigh | Opus 5.5 · xhigh | 30–45 min | ✅ 15.11 (≈ 14 min wykonawcy; scalenie `364ada1`; 3 pliki testów) |
| B3 | Menu PPM, kalendarz, wspólny podgląd, E2E | `wykonawca-sonnet` · high | Sonnet 5.5 · high | 25–35 min | ✅ 15.11 (≈ 15 min wykonawcy + 3 rundy poprawek; E2E `operations-bulk-menu.spec.ts`) |
| B4 | Pełne testy + E2E, `/code-review` xhigh całości, `ui.md`, CHANGELOG `## 1.20.0`, wersja, PR, CI, scalenie, wydanie | sesja główna | Opus 5.5 · high | 30–45 min + CI | ✅ 15.11 (przegląd xhigh + 2 rundy high; `.exe` lokalnie; PR #68, CI zielone; wydane v1.20.0) |

### Decyzje w trakcie grupy
- Użytkownik (15.11): jedna grupa A+B; kroki „max” – `wykonawca-opus` z effort max w wywołaniu; menu obok pasków;
  pola i zachowanie – D105; CI tylko na PR i `main` (T531, zamiast `[skip ci]`).
- Techniczne (T532, do wpisania w B4): Ctrl+klik i Shift+klik nie przesuwają kursora (edytor bez zmian); kotwica =
  ostatni wiersz klikany (także zwykłym klikiem) albo zaznaczony polem; Shift+strzałki przesuwają kursor i dokładają
  jego wiersz (powrót nie zdejmuje – zdejmuje Ctrl+klik albo Esc); „wspólnie…” finansującego tylko w pasku (edytor
  udziałów nie mieści się w menu); menu tylko na komputerze (na telefonie bez prawego przycisku – pasek zostaje).
- Techniczne (T533, do wpisania w B4): nowe zmiany zbiorcze najpierw sprawdzają, czy pasują, potem czy coś zmieniają
  (`bulkApplies` / `opState` liczą tylko pasujące); „bez ładowni” pomija zwrot towaru z kontenerem (edytor nie pokazuje
  tam ładowni); skutek w podglądzie – zbiorniki ładowni (`Effect.cargo`) i „zostało” pożyczek (`Effect.loans`).

### Uwagi na później (przegląd A0, medium)
- `ci.yml`: `concurrency` z `cancel-in-progress: true` przerywa też run na `main` – dwa scalenia tuż po sobie mogą
  pominąć publikację wersji (było i przed T531; scalaj, gdy run na `main` skończył publikację).
- `ci.yml`: warunek `github.event_name != 'push' || …` jobów Windows / iPhone jest po T531 zawsze prawdziwy (nieszkodliwy);
  `branches: [main]` obok `default_branch` w warunkach – przy zmianie gałęzi domyślnej poprawić oba.
- Kontrakt podaje ścieżkę Node wprost (`.tools
ode-v24.21.0-win-x64`) – przy zmianie `.node-version` poprawić.
- Bez CI do PR grupy: po scaleniu B1 + B2 lokalnie pełny `typecheck` i `npm test`; w razie wątpliwości ręczny
  `gh workflow run ci.yml --ref claude/1.20.0-zmiany-grupowe`.

### Przeglądy i testy (B4)
- `/code-review` xhigh całości (15 uwag) – poprawione: menu wisiało po przełączniku ukrywającym wiersze, „Cofnij” tagu
  po jednym tagu, brak „nie” w powodach, limit nowego tagu, Enter w widżetach, id tagów, Shift na polu zaznaczenia,
  jedno przejście `bulkProbe`, minus „−”, zbiornik ładowni po jednej stronie, `keepTicked`. Runda 2 (high, 10): pole
  zaznaczenia z Shift / Ctrl (React #9023), przycinanie przy pustej liście, klatka ze starym `ticked`, „Cofnij” tagu na
  innym rodzaju / wpisie nowszej wersji (także ścieżka ogólna), „o 0 dni”. Runda 3 (high, 6): regresja `tagUndone`
  (jedyny tag przelewu), przycinanie raz i tylko zmienionych, Esc na widocznych.
- Testy lokalne: `typecheck`, unit 2061 (padają tylko 2 w `tests/fs/bank-files.test.ts` – w głównym folderze repo; w świeżym
  drzewie na `main` i na gałęzi grupy przechodzą 4/4), E2E 146 / 147 (`ictj.spec.ts:172` – ICTTJ zainstalowany na tym
  komputerze, „Nie znaleziono ICT Trade Journal” się nie pokazuje). Ściągawka F1: sekcja „Lista operacji”.
- Uwagi na później (przeglądy B4): tagi linii paragonu nie liczą się w menu (tylko tagi operacji – kontrakt); najechanie
  na wyłączoną pozycję menu psuje kolejność strzałek; pola dni bez `NumberField` (ciche przycięcie ±366, jak wcześniej
  w pasku); `tanksEffect` zakłada, że brak zbiornika = 0 zł; pole zaznaczenia czyta modyfikatory z `nativeEvent` (zależne
  od Reacta); trzy filtry „zaznaczone widoczne” (`tickedIn`, `tickedEntries`, `BulkBar`) do scalenia; powtórzona logika
  znacznika w `operationsMenuModel.ts`.

### Kontrakt B0
Wspólne dla wykonawców: baza `git fetch origin && git merge --ff-only origin/claude/1.20.0-zmiany-grupowe` (hash HEAD
w poleceniu), `node_modules` – łącze (`New-Item -ItemType Junction`), bez `npm ci`; Node `.tools\node-v24.21.0-win-x64`;
nowe testy store'u i czyste moduły renderera testowane w node – `include` / `exclude` w `tsconfig.web.json` (TS6307);
nazwy plików różne nie tylko wielkością liter (TS1261). Kody decyzji tylko w komentarzach (`ui-no-codes.test.ts`).

**B1 – zaznaczanie** (`features/operations/rangeSelect.ts` – czyste funkcje; `state.ts`; `OperationsPage.tsx`):
- `useOperationsUi`: nowe `tickAnchor: string | null`, czyszczone wszędzie tam, gdzie dziś `ticked: {}` (`state.ts`
  `setFilter` :93, `showFilter` :108, `showStoredFilter` :122, `resetFilter` :131, `followCurrentMonth` :143,
  `clearTicked` :155). `ticked` zostaje jedynym zbiorem (D76) – bez drugiego stanu zaznaczenia.
- `rangeSelect.ts`: `clickTick(state, order, id, { shift, ctrl })` → `{ ticked, anchor }`: Ctrl – przełącz `id`;
  Shift (i Ctrl+Shift) – dołóż zakres kotwica…`id` w `order`; brak kotwicy w `order` – jak Ctrl. `extendTick(state,
  order, cursorId, dir)` → `{ ticked, anchor, cursor }` (Shift+strzałki: kotwica = kursor, gdy brak; dokłada wiersz
  startowy i nowy kursor). `tickAll(order)`. Bez zmian – zwraca ten sam obiekt `ticked`. `order` = widoczne wiersze
  bez szkiców w bieżącym sortowaniu (jak `TickAll` :298).
- `OperationsPage.tsx`: `Row` `onClick` (:208) – z Ctrl / Shift `clickTick` (bez `selectOperation`, `preventDefault`
  przy Shift – bez zaznaczania tekstu), bez modyfikatorów – `selectOperation` jak dziś + kotwica = `id`; pole
  zaznaczenia (:220) ustawia kotwicę. Klawisze (:471–495): Ctrl+A (poza polem tekstowym) – zaznacz widoczne; Esc
  (poza polem, bez otwartego okna) – `clearTicked`; Shift+↑/↓ – `extendTick` + `selectOperation` + `scrollToIndex`;
  strzałki bez Shift jak dziś. Wiersz zaznaczony: `data-ticked="1"` i lekkie tło (gdy nie kursor).
- Testy: `tests/unit/operations-selection.test.ts` (wszystkie przejścia, ukryte filtrem poza zakresem, szkice poza
  `order`, ta sama referencja bez zmian) + przypadki klawiszy w istniejącym E2E (`tests/e2e/operations.spec.ts`) albo
  nowy w B3.

**B2 – logika** (`state.ts` sekcja F11 :525–698; czysta część do `features/operations/bulkModel.ts`):
- `BulkChange` (:528) dostaje: `{ kind: 'day'; date }` (data operacji = `date`, `counterDate` przesunięte o tę samą
  liczbę dni, jak `shift` :567); `{ kind: 'tag'; tag; on }` (tag po `tagKey`, `withTags` z `shared/calc/tags.ts`;
  tylko tagi operacji, nie linii); `{ kind: 'tagsClear' }`; `{ kind: 'impulse'; to: 'plan' | 'impulse' | null }` (tylko
  wydatki – jak `game.ts:316`); `{ kind: 'explained'; on }` (tylko `kind === 'correction'`); `{ kind: 'container';
  containerId: string | null }` (czyści `goalId`) i `{ kind: 'goal'; goalId: string | null }` (czyści `containerId`) –
  warunki rodzaju i kierunku dokładnie jak edytor (`OperationEditor.tsx` :400–466); `{ kind: 'loan'; loanId: string |
  null }` (tylko `kind === 'loan'`, jak :514; linie spłat we wpływach – D100 – bez zmian).
- Podział paragonu (`splits.length && !shareOf(t)`) przy `container`, `goal`, `loan` – `null` (pominięte, liczone);
  wspólny zakup przyjmuje zmianę. Tagi, impuls, „wyjaśniona” – na całej operacji także przy podziale.
- `changedBy` (:547) do `bulkModel.ts` (czysta, testowana w node); niezmienione – ta sama referencja, niepasujące – `null`.
  `opState(records, change): 'on' | 'mixed' | 'off'` (✓ / „—” w menu; tylko zapisywalne, bez szkiców) i
  `bulkApplies(records, change): number`. Przełącznik tagu: menu woła `{ kind: 'tag', on: opState(...) !== 'on' }`.
- `bulkPlan` / `bulkEffect` / `applyBulk` (:574, :606, :646) bez nowych reguł – „Cofnij” na poziomie pól już jest
  (`setFields` :638). `BULK_LABEL` (:643) i `ACTION_LABEL` (`BulkChange.tsx:21`) – etykiety nowych; lista w pasku
  `BulkChangeBar` zostaje czterema dawnymi (jawna tablica, nie `Object.keys`).
- Skutek w podglądzie: `Effect` (`shared/calc/effect.ts:20`) dostaje `cargo` (zbiorniki ładowni – `FleetState.tanks`,
  `fleet.ts:711`) i `loans` (`FleetState.loans` :731), gdy zmienia się ich kwota; `noEffect` je uwzględnia.
- Testy: `tests/unit/bulk-model.test.ts` (każda zmiana, pominięte, podział, wspólny zakup, `opState` mieszane, ta sama
  referencja), w `tests/unit/operations-state.test.ts` (wzór :236–290) – zapis, „Cofnij” każdej nowej zmiany, `readOnly`,
  „Cofnij” po zmianie innego pola w międzyczasie; `effect` – ładownia i pożyczka.

**B3 – menu** (`features/operations/OperationsMenu.tsx` + `operationsMenuModel.ts`; `BulkChange.tsx`; `OperationsPage.tsx`):
- `Row` `onContextMenu`: `preventDefault`; wiersz spoza `ticked` – zaznacz tylko jego (kotwica = on); szkic – bez menu.
  Menu przy kursorze myszy (portal, w granicach okna, podmenu po lewej, gdy brak miejsca), nagłówek „Zmień N operacji”.
- Pozycje (zarchiwizowane ukryte): Kategoria ▸ (`categorizeTicked(ids, id, 'none', label)`), Finansujący ▸ (ja,
  domownicy, prezent – `financeTicked`), Konto ▸, Rodzaj ▸ (przelew ▸ konto drugiej strony), Data ▸ (kalendarz miesiąca
  – dzień → `day`; „Przesuń o N dni” → `shift`), Tagi ▸ (znane tagi – `useKnownTags` – z ✓ / „—”, pole „nowy tag”
  Enter, „Wyczyść tagi”), Plan / impuls ▸, Wyjaśniona korekta (przełącznik), Ładownia ▸, Cel ▸, Pożyczka ▸,
  separator, „Usuń zaznaczone”.
- Z podglądem skutku (wspólny `BulkPreview` z `BulkChange.tsx:97` – stan podglądu przeniesiony do małego sklepu, jeden
  podgląd na ekranie dla paska i menu): konto, rodzaj, data, ładownia, cel, pożyczka, usuń. Od razu przez
  `applyBulk(bulkPlan(...))` z toastem „Cofnij”: tagi, plan / impuls, wyjaśniona.
- Przełączniki (tagi, wyjaśniona) nie zamykają menu, pojedynczy wybór zamyka. Grupa bez pasujących
  (`bulkApplies === 0`) – wyłączona z powodem w `title`. Folder tylko do odczytu – pozycje wyłączone.
- Klawiatura: ↑ / ↓, Enter, → / ← (podmenu), Esc zamyka tylko menu (capture + `stopImmediatePropagation` – nie czyści
  zaznaczenia, nie zamyka okna). `data-testid`: `operations-menu`, `operations-menu-<grupa>`,
  `operations-menu-<grupa>-<wartość>`.
- E2E: `tests/e2e/operations-bulk-menu.spec.ts` (wzór `bulk-preview.spec.ts`): Ctrl / Shift, PPM, zmiana tagu i ładowni,
  podgląd, „Cofnij”, zapis na dysku, okno 1100 × 680 (menu i podmenu w oknie).

## Grupa 1.21.0 – ergonomia (D106, T535–T549, 21.11.2026; wydane 21.11.2026, PR #70)

Sesja główna Opus 5.5 · high; wykonawcy z `.claude/agents/` w drzewach (`isolation: worktree`; łącze `node_modules`
do głównego repozytorium – w Windows junction przez PowerShell, skill `etap` „Pułapki”). Wykonawca nie commituje – sesja główna przegląda diff, commituje w drzewie i scala
do gałęzi grupy. Słownik pojęć bez zmian (D106 pkt 1) – żaden krok nie zmienia nazw. Identyfikatory UX-… z opisem,
`plik:linia` i propozycją – `docs/przeglad-ux.md`.

| # | Krok | Wykonawca · przegląd | Model · thinking | Czas | Stan |
| --- | --- | --- | --- | --- | --- |
| Z0 | D106, kontrakt, tabela | sesja główna | Opus 5.5 · high | 20 min | ✅ 21.11 |
| Z1 | Reguła tytułu przez zmiany zbiorcze, „Zapamiętaj” z „Cofnij” (UX-1, 2, 24) | `wykonawca-opus` · xhigh | Opus 5.5 · xhigh | 30–45 min | ✅ 21.11 |
| Z2 | „Cofnij” i podsumowania: koperty ze średnich, łupy, pomiń wpis, kreator „albo – albo” (UX-6, 7, 8, 9) | `wykonawca-opus` · xhigh | Opus 5.5 · xhigh | 30–45 min | ✅ 21.11 |
| Z3 | Powłoka okna (UX-3, 10, 11, 12, 18, 20, 21, 22, 43, 53, 63, 78 paleta, 83) | `wykonawca-sonnet` · high | Sonnet 5.5 · high | 40–60 min | ✅ 21.11 |
| Z4 | Lista Operacji (UX-14, 15, 16, 71, 73, 77) | `wykonawca-sonnet` · high | Sonnet 5.5 · high | 40–60 min | ✅ 21.11 |
| Z5 | Wywiad w zakładkach (UX-13, 17, 40, 41, 42, 55 Wywiad, 74 Wywiad, 80) | `wykonawca-sonnet` · high | Sonnet 5.5 · high | 40–60 min | ✅ 21.11 |
| Z6 | Mostek i Meldunki (UX-4, 5, 30, 31, 32, 33, 34, 66, 74 koperty, 76) | `wykonawca-opus` · xhigh | Opus 5.5 · xhigh | 45–75 min | ✅ 21.11 (bez Radaru) |
| Z6b | Zaległe opłaty po kontenerze w Radarze (reszta UX-30) | `wykonawca-opus` · xhigh | Opus 5.5 · xhigh | 15–25 min | |
| Z7 | Edytor: kategoria z szukaniem, kontrahent z historii, etykiety finansowania, „Podziel…” (UX-36, 37, 70, 72) | `wykonawca-sonnet` · high | Sonnet 5.5 · high | 45–60 min | ✅ 21.11 |
| Z8 | Import i eksport (UX-23, 38, 39, 62, 85) | `wykonawca-sonnet` · high | Sonnet 5.5 · high | 30–45 min | ✅ 21.11 |
| Z9 | Ustawienia, Synchronizacja, pierwszy start (UX-19, 44, 45, 46, 47, 67, 68, 78 ustawienia) | `wykonawca-sonnet` · high | Sonnet 5.5 · high | 45–60 min | ✅ 21.11 |
| Z10 | Radar, Mapa, Ładownia (UX-35, 69 bez słownika – tylko nagłówki, 74 Radar, 75, 81) | `wykonawca-sonnet` · high | Sonnet 5.5 · high | 40–60 min | ✅ 21.11 |
| Z11 | Plan miesiąca, Dowództwo, Dokowanie, kreator (UX-48, 49, 51, 52, 54, 55 Dowództwo) | `wykonawca-sonnet` · high | Sonnet 5.5 · high | 40–60 min | ✅ 21.11 |
| Z12 | Szybki start kreatora (UX-79) | `wykonawca-opus` · xhigh | Opus 5.5 · xhigh | 45–75 min | |
| Z13 | Ekran rozliczeń z domownikami (UX-82) | `wykonawca-opus` · xhigh (bez zmian w `calc/`; gdyby trzeba – stop i max) | Opus 5.5 · xhigh | 60–90 min | ✅ 21.11 |
| Z14 | Pełne testy + E2E, `/code-review` (xhigh: Z1, Z2, Z6, Z12, Z13; high: reszta), `ui.md`, CHANGELOG `## 1.21.0`, wersja, PR, CI, scalenie, wydanie | sesja główna | Opus 5.5 · high | 60–90 min + CI | |

Razem ok. 9–13 h (z górką). Fale: Z1–Z5 równolegle; Z6–Z10 po scaleniu fali 1; Z11–Z13 po fali 2 (Z11 i Z12 – kreator,
Z12 po Z11). Numery T: Z1 T535 … Z13 T547 (kolejno), Z14 – T548.

### Stan Z14 (21.11.2026, sesja lokalna – przerwana limitem)
- Scalone na gałęzi grupy (6f3e54a): Z6b (+ kolumny Radaru przy 1024 px, dzień po terminie w akcencie), Z12, E2E
  `import`/`notes`, teksty bez wersji, `ui.md`, T535–T549, CHANGELOG `## 1.21.0`, wersja 1.21.0, poprawki przeglądu
  high (A–E, 9719d50) i xhigh cz. 1 (reguła tytułu / `applyBulk`, 6f3e54a). Potwierdzone przez użytkownika: trzy T
  z „Do Z14”, autostart w Szybkim starcie, „pusty folder” = bez startu i rekordów, bez akcji „Zapłacone poza budżetem”.
- Scalone też poprawki xhigh cz. 2 (56ad7e0): kreator sam po zmianie folderu z Ustawień / po zdjęciu tylko do odczytu,
  „Cofnij” „Koperty ze średnich” usuwa nietkniętą kopię planu, „osłony po” wiersza zbiorczego, link „rozlicz na
  Radarze” tylko według `settlementsShown` (dopisać do `ui.md` przy T547). Zdania do T546/T548/T549 – w commitach
  poprawek (raporty wykonawców).
- 21.11 (po przerwie): licznik „Zapisz i zaktualizuj (N)” z planu podglądu (`titleRulePlan`, 5516e4d, 41de88f), T549
  uzupełnione, `ui.md` – `settlementsShown`; druga runda `/code-review` high na poprawkach (`9719d50^..5516e4d`):
  1 important (licznik ≠ podgląd – poprawione z testem), reszta nit → „Uwagi na później”. `npm test` 2231/2233 (2 znane
  `bank-files`). `.tools` w FI to łącze do `RegulatedDay\.tools` – piaskownica Basha nie czyta przez łącze, więc
  Node wprost z `C:\CC-Projekty\RegulatedDay\.tools\node-v24.21.0-win-x64`.
- **Zamknięcie (21.11):** E2E 170/171 (`ictj` znany lokalnie), telefon 12/12; PR #70 – CI zielone, scalone (D71);
  drzewa `.claude/worktrees/agent-*` usunięte (najpierw łącza `node_modules`).
- Uwagi na później (przegląd): wstecz w Ustawieniach (`sameRoute` z zapamiętaną zakładką), „prezent od / dla” w
  toastach i imporcie, „Skategoryzuj pozostałe (N)” liczy tylko import, Tab w menu „Podziel…”, szkic manewru po zmianie
  miesiąca, `useInboxCount` liczony 2–3 razy na Mostku, wiersze `SettlementsPanel` bez `memo`. Z drugiej rundy (nit):
  `applyBulk` – operacje, które od podglądu stały się nowszej wersji, liczone jako „zmienione od podglądu”, nie
  `newer`; „Cofnij” „Koperty ze średnich” w minionym miesiącu nie usuwa planu następnego miesiąca z tego samego
  `editPlan` i nie sprawdza wyniku `deleteOrSay`; wiersz zbiorczy zaległych w Radarze – „osłony po” wierszy pomiędzy
  nie odejmują późniejszych terminów grupy; „Cofnij” samej reguły tytułu nie cofa łatki szkicu i trwa 5000 ms (nie
  `UNDO_MIN_MS`); `Popover` nie zamyka się na klik w dowolny `listbox` / `menu` na stronie (nie tylko swój).

### Kontrakt (wspólne)
- Każdy krok: test, który bez zmiany pada (unit, gdzie się da; E2E dla przepływów klawiatury i ekranów), `npm run
  typecheck`, powiązane pliki testów. Istniejące E2E, które zmiana psuje (teksty, `data-testid`), poprawić w tym kroku.
- Nowe `data-testid` z prefiksem ekranu; nowe teksty przez `plnText` / `plDate` / `countLabel`; „Cofnij” przez `toast`
  z akcją (`UNDO_MIN_MS`) i `undoKept`; zmiany pól pieniędzy wielu operacji tylko przez `bulkPlan` / `applyBulk` /
  `bulkPreview` (`operations/bulkModel.ts`, `bulkPreview.ts`).
- Zapamiętywane wybory widoku (zakładka Wywiadu, Ustawień) – jak dotąd zapamiętywane wybory w `store/machine.ts`
  (`prefs`) albo `localStorage` z `try/catch` – według istniejącego wzorca w pobliżu.

### Kontrakt kroków
Kontrakty kroków zrobionych (Z1–Z11, Z13) – w historii: `git show d588d3f:docs/postep.md`. Raporty wykonawców
streszczone w commitach kroków (`git log --oneline d588d3f..`).
- **Z6b (otwarte):** grupowanie zaległych terminów jednego kontenera w Radarze (lista „Na radarze”) tą samą regułą co
  Odprawa – `lateFees` / `lateFeeText` (`src/shared/calc/briefing.ts`, dodane w Z6); bez nowej reguły terminów;
  `features/radar/RadarPage.tsx` (i ewentualnie `calc/radar.ts` – tylko prezentacja); kalendarz Radaru bez zmian; test
  unit + `radar.spec`, `radar-calendar.spec`. `wykonawca-opus` · xhigh. Przerwana w chmurze próba – nic nie zostało.
- **Z12 (otwarte, od nowa – przerwane w chmurze):** (D106 pkt 11) w nowym pustym folderze (`!budget.start`) kreator otwiera się sam raz; na pierwszym kroku
  wybór „Szybki start” – salda kont, pensja, koperty codzienne; reszta z wartości domyślnych kreatora; zapis tą samą
  ścieżką co „Uruchom budżet” (`writeStart`, T446 – najpierw `fi.json` z `budget.start`, potem salda, plan) – bez
  własnej.
  E2E: pusty folder → kreator sam → „Szybki start” → Mostek; drugie uruchomienie bez kreatora; poprawić E2E, które
  zakładają Mostek zaraz po utworzeniu folderu.

### Do Z14 (zebrane z raportów wykonawców)
- **E2E padające po scaleniu** (przerwany przebieg 100/161, 21.11): `import.spec.ts:23` – dwa toasty „Cofnij” naraz
  (Z1 dodał „Cofnij” do „Zapamiętaj”) → zawęzić lokator do toastu po tekście; `notes.spec.ts:17` – `toEqual` (podział
  paragonu za „Podziel…” z Z7 albo schowany edytor z Z4). Reszty (61 plików) nie uruchomiono; E2E telefonu
  (`npm run test:e2e:mobile`) – Z1, Z7, Z10, Z13 zmieniły ekrany używane na telefonie (`phone-ib`, `phone-ic`).
- `tests/unit/ui-no-codes.test.ts` – lista `VERSION_PENDING` (numery wersji w tekstach UI poza plikami Z9: `ImportPage`,
  `RulesAudit`, `InboxPage`, `TransferPairs`, `OperationEditor`, `calc/inbox.ts`, `merge.ts:221`) – przepisać teksty
  i wyczyścić listę.
- `.claude/rules/ui.md`: skróty (Alt+← / →, Ctrl+Shift+4, `components/shortcuts.ts` jedyne źródło formatu), toasty
  (`toastMs`, pauza pod myszą, `ms` = minimum), grupy Ustawień (`settingsNav.ts`, pamięć `fi.settings.tab`), zakładki
  Wywiadu (`intel/tabs.ts`, `fi.intel.tab`), wpływ domownika z ekranu = szkic `newOperation` (Z13), `CategoryField` /
  `CounterpartyField` (Z7). T535–T547 do `docs/decyzje-techniczne.md` (zwięźle, z propozycji w commitach kroków).
- Do potwierdzenia przez użytkownika (przyjęte jako T): panel Rozliczeń na Mostku i w Radarze znika, gdy nie ma sald ani
  osób poza „Dom”; pasek miesiąca na Mostku liczy „wydano X z Y” z kopert codziennych; krok „Pensja i koperty” przy planie
  odziedziczonym = zrobione.
- Uwagi na później: toasty „Finansuje X” / „Prezent od: X” (stare słowa w komunikatach, nowe w etykietach – Z7); szukanie
  kategorii w menu PPM i „Podziel…” w szybkim wpisie; `DateField` bez `allowEmpty` (lokalny `RangeDay` w Operacjach);
  `MonthField` pokazuje „RRRR-MM”; Killzones bez filtra godziny w Operacjach; ptaszki propozycji Ładowni nie są szkicem;
  toast `settleDue` mówi o ostatnim terminie; skrypty `tests/audyt/*` (poza CI) odwołują się do starych miejsc
  (formularze Radaru, zakładki Wywiadu, Ustawienia, `selectOption` kategorii, `radar-member-open`).

## Grupa 1.21.1 – uwagi na później (T550–T556, 21.11.2026; wydane 21.11.2026, PR #72)

Sesja główna Opus 5.5 · high; wykonawcy z `.claude/agents/` w drzewach (`isolation: worktree`, pułapki – skill `etap`).
Źródło: „Uwagi na później” wpisu 1.21.0 w archiwum. Przyjęte propozycje (21.11, komenda „całość jednym ciągiem”):
filtra godzin Killzones w Operacjach **nie** ma (nowa funkcja); `MonthField` pokazuje miesiąc słownie („listopad
2026”), wpisywanie jak dotąd; podpowiedź oprocentowania – poza grupą.

| # | Krok | Wykonawca · przegląd | Model · thinking | Czas | Stan |
| --- | --- | --- | --- | --- | --- |
| P1 | Porządek lokalny: drzewa `FI-wt` (już puste – zostają `_logi*`, `_notatki`), scalone gałęzie lokalne, `git pull` | sesja główna | Opus 5.5 · high | 5 min | ✅ 21.11 |
| U0 | Kontrakt, tabela, numery T | sesja główna | Opus 5.5 · high | 15 min | ✅ 21.11 |
| U1 | „Cofnij” i `applyBulk` | `wykonawca-opus` · xhigh | Opus 5.5 · xhigh | 40–60 min | ✅ 21.11 (19 min) |
| U2 | Radar: „osłony po” wiersza zbiorczego zaległych | `wykonawca-opus` · xhigh | Opus 5.5 · xhigh | 20–30 min | ✅ 21.11 (16 min) |
| U3 | Słowa w toastach i imporcie, toast `settleDue` | `wykonawca-sonnet` · high | Sonnet 5.5 · high | 20–30 min | ✅ 21.11 (10 min) |
| U4 | Nawigacja i menu | `wykonawca-sonnet` · high | Sonnet 5.5 · high | 40–60 min | ✅ 21.11 (15 min) |
| U5 | Edytor i pola | `wykonawca-sonnet` · high | Sonnet 5.5 · high | 45–60 min | ✅ 21.11 (19 min) |
| U6 | Wydajność Mostku i Rozliczeń | `wykonawca-sonnet` · high | Sonnet 5.5 · high | 15–20 min | ✅ 21.11 (9 min) |
| U7 | Stabilność testów, skrypty `tests/audyt/*` | `wykonawca-sonnet` · high | Sonnet 5.5 · high | 30–45 min | ✅ 21.11 (25 min) |
| U8 | Pełne testy + E2E, `/code-review` (xhigh: U1, U2; high: reszta), CHANGELOG `## 1.21.1`, wersja, PR, CI, wydanie | sesja główna | Opus 5.5 · high | 45–60 min + CI | ✅ 21.11 |

**Stan 21.11 (U8):** U1–U7 scalone z poprawkami przeglądów; wersja 1.21.1, CHANGELOG, T550–T556, reguły `ui.md`,
`silnik.md`. Testy lokalne (870c82a): typecheck, unit 2289/2290 (próg AP-35 przy obciążeniu – osobno 4/4), E2E 174/175
(`ictj` znany lokalnie), telefon 12/12; na HEAD unit – timeouty wydajności fs przy obciążeniu maszyny inną sesją. PR i CI.
- Przeglądy: U1+U2 xhigh (3 important – poprawione z testami, 3 pre_existing – 2 poprawione), U3–U6 high (1 important
  – poprawione), runda 2 na poprawkach U1/U3 (1 important – lista finansujących na Mostku), U5 high + 3 rundy na
  poprawkach (fokus w menu PPM, `MonthField`) – wzorzec `realHover` (najechanie tylko przy realnym ruchu myszy).
- Do potwierdzenia przez użytkownika (przyjęte jako T): wiersze opłat w Radarze bez „osłony po” (T551); „Finansuje:”
  w oknie reguły tytułu zostaje (etykieta pola); nowe teksty „Otwarta operacja zmieniła się od tego czasu – zostaje, jak
  jest.” i „Nowy wpis zostaje zapisany, z polami sprzed reguły.” (T550); lista finansujących na Mostku „finansuje: …”.
- Uwagi na później: menu PPM otwarte klawiszem pod nieruchomym kursorem – pierwsze najechanie bierze fokus (było przed
  U5); pozycja odrzucona przy przesunięciu listy nie łapie potem drobnego ruchu wewnątrz (Enter → `nav.focus`);
  `MenuBox` bez rodzica zostaje przezroczysty; menu przebudowywane przy każdym klawiszu szukania; `editPlan` (B11) –
  kopia planu następnego miesiąca zostaje, gdy zapis miesiąca odmówi (kolejność celowa – krok max); `confirmTitleRule`
  – `editBack` bez sprawdzenia `kept` i notka „zapisany” liczona przed pytaniem F12; zastąpione pytanie F12 innej
  edycji ginie przy „Cofnij”; `withShields` zakłada liniową linię osłon (dziś bez skutku – F27); `categorizeRest` liczy
  szkice i przebiega całą mapę; pierwszy render Mostku z licznikiem 0; `store/ui` importuje `features/settings`;
  9 kopii `quickWindow` w E2E bez ogrodzenia IPC; `main/quick.ts` `show()` – drugi `quickData` przy istniejącym oknie;
  `MemberPickers` wariant zwrotu „prezent od: X (zwrot do osłon)”.

Fale: U1, U2, U3, U4, U6 równolegle; U5, U7 po scaleniu fali 1; U8 na końcu. Numery T: U1 T550 … U7 T556, U8 T557.

### Kontrakt (wspólne)
- Jak w 1.21.0 (archiwum, „Kontrakt (wspólne)”): test, który bez zmiany pada (unit, gdzie się da; E2E dla klawiatury
  i ekranów); `npm run typecheck`; powiązane pliki testów; zepsute istniejące E2E poprawić w tym kroku. Teksty przez
  `plnText` / `plDate` / `countLabel`; „Cofnij” przez `toast` z akcją (`UNDO_MIN_MS`, `store/ui.ts:89`) i `undoKept`;
  zmiany pól pieniędzy wielu operacji tylko przez `bulkPlan` / `applyBulk` (`operations/state.ts:595`, `:745`).
- Nowy test store'u albo czysty moduł renderera testowany w node – dopisz do `include` / `exclude` w `tsconfig.web.json`.
- Słownik pojęć bez zmian (D106 pkt 1). Bez zmian w `src/shared/calc/` poza prezentacją wskazaną w kroku.
- Wykonawca nie commituje; raport: pliki, testy (wynik), proponowane zdanie T, uwagi na później.

### Kontrakt kroków
- **U1 (T550):** (a) „Cofnij” samej reguły tytułu (`operations/TitleRuleAction.tsx`, `import/rules.ts:413`, `:487` –
  toasty 6000 ms) cofa też łatkę szkicu edytora i trwa co najmniej `UNDO_MIN_MS` (akcja w `toast` – nie stała ms);
  (b) „Cofnij” „Koperty ze średnich” (`month/actions.ts:76`, `MonthPage.tsx:211`) w minionym miesiącu usuwa też plan
  następnego miesiąca utworzony tym samym `editPlan`, a wynik `deleteOrSay` sprawdza (porażka = toast błędu, nie cisza);
  (c) `applyBulk` (`operations/state.ts:745`): operacja, która od podglądu stała się wpisem nowszej wersji aplikacji,
  liczona jako `newer` (jak `SaveResult.newer`, `main/datastore/store.ts:162`), nie „zmienione od podglądu”. Testy unit.
- **U2 (T551):** wiersz zbiorczy zaległych opłat kontenera w Radarze (`radar/rows.ts`, `RadarPage.tsx:332–378`, Z6b)
  – „osłony po” wierszy między wierszem zbiorczym a późniejszymi terminami tej grupy odejmuje te terminy (bieżąca suma
  jak dla wierszy pojedynczych). Tylko `rows.ts` / prezentacja; test unit `rows` + `radar.spec`.
- **U3 (T552):** toasty i opcje mówią nowymi słowami etykiet Z7 (`OperationEditor.tsx:473` – „Finansuje” / „Czyj
  zakup”, menu `operationsMenuModel.ts:144–145` – „kupione dla: X (odda)” / „prezent dla: X”): `operationsMenuModel.ts`
  `command.label`, `OperationsPage.tsx:558`, `import/options.ts:92–93`, `import/KeywordRules.tsx:26`, `QuickApp.tsx:515`
  – „Kupione dla: X” / „Prezent dla: X” (komunikat zgodny z pozycją menu, którą użytkownik kliknął). Toast `settleDue`
  (`cargo/actions.ts:227`) – mówi, ile terminów rozliczono i do którego dnia (`countLabel`, `plDate`), nie tylko
  o ostatnim. Testy: unit tekstów + poprawione E2E.
- **U4 (T553):** (a) wstecz / dalej w Ustawieniach: `sameRoute` (`store/ui.ts:60`) traktuje Ustawienia z inną
  zapamiętaną zakładką (`settingsNav.ts`, `fi.settings.tab`) jako inną trasę – Alt+← wraca do poprzedniej zakładki;
  (b) Tab w menu „Podziel…” (`operations/SplitMenu.tsx`) przechodzi między pozycjami / zamyka menu jak inne menu
  (wzorzec `AnchoredList.tsx`); (c) `Popover.tsx:73` zamyka się na klik w `listbox` / `menu` innego elementu strony –
  ignoruje tylko swoje (`contains` w swoim drzewie albo w liście, którą sam otworzył); (d) szkic manewru w Wywiadzie
  (`intel/Course.tsx` / `ForecastsTab.tsx`) po zmianie miesiąca – czyszczony albo przenoszony według istniejącego
  wzorca szkiców (rozstrzygnij T, opisz w raporcie); (e) „Skategoryzuj pozostałe (N)” (`ImportPage.tsx:1308`) liczy
  wszystkie widoczne nieskategoryzowane, nie tylko z bieżącego importu – albo etykieta mówi „z tego importu” (wybierz
  zgodnie z tym, na czym akcja działa – etykieta = zakres akcji). Testy unit + E2E.
- **U5 (T554):** (a) szukanie kategorii w menu PPM Operacji (`operationsMenuModel.ts`) i „Podziel…” w szybkim wpisie
  (`quick/QuickApp.tsx`) – `CategoryField` / `SplitMenu` jak w edytorze (Z7); (b) `DateField` (`components/fields.tsx:122`)
  z `allowEmpty`, lokalny `RangeDay` (`OperationsPage.tsx:101`) zastąpiony nim; (c) `MonthField` (`fields.tsx:178`)
  pokazuje miesiąc słownie („listopad 2026”, `monthLabel`), wpisywanie RRRR-MM / 03.2027 / 3/2027 bez zmian;
  (d) ptaszki propozycji Ładowni (`CargoPage.tsx:111`) – szkic przez nawigację jak inne szkice (`store/drafts` albo
  wzorzec w pobliżu). Testy unit + E2E.
- **U6 (T555):** `useInboxCount` (`inbox/state.ts:148`) liczony raz na Mostek (`App.tsx:199`, `BridgePage.tsx:216`,
  `:375`) – jedno obliczenie (memo w store albo przekazanie wartości); wiersze `SettlementsPanel` w `memo`. Test unit
  (licznik obliczeń) – bez zmiany wyników.
- **U7 (T556):** `tests/e2e/ap20.spec.ts:53` – stabilne czekanie na okno szybkiego wpisu (bez `waitForTimeout`);
  `tests/fs/bank-files.test.ts` – przyczyna czerwieni tylko w głównym folderze repo (2 testy; w świeżym drzewie 4/4) –
  ustal i popraw albo opisz; skrypty `tests/audyt/*` (poza CI) – odwołania do starych miejsc (formularze Radaru,
  zakładki Wywiadu, Ustawienia, `selectOption` kategorii, `radar-member-open`) przepisane na obecne (typecheck
  i `--list` bez uruchamiania maszyny).
- **Zamknięcie (21.11):** PR #72 – CI: E2E Linux padło dwa razy (`u4-nav` – skrót przed gotowym oknem, poprawiony
  test; `u5-fields:101` – na Linuksie `mousemove` przed `mouseenter`, `realHover` z czasem ruchu `SAME_MOVE_MS`), potem
  zielone; scalone (D71), wydanie v1.21.1 z `main`; drzewa wykonawców usunięte. Czas: ok. 4 h z czekaniem na CI.

## Grupa 1.21.2 – uwagi na później po 1.21.1 (T558–T561, 22.11.2026; wydane 22.11.2026, PR #74)

Sesja główna (Gemini 4 Argon · High); kroki W0–W4 wykonane jednym ciągiem bez podziału na wykonawców.
Źródło: „Uwagi na później” wpisu 1.21.1 w archiwum oraz otwarte punkty w postępie.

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
  oprocentowania (`impliedLoanRate` sortuje daty harmonogramu).
- **W3 (T560):** `main/quick.ts` `show()` i `fi:quickRefresh` bez podwójnego `quickData` przy istniejącym oknie;
  ogrodzenie IPC w 15 plikach E2E przez wspólne `quickWindow`; pierwszy render Mostku z licznikiem Meldunków
  (`stageInboxCount`); rozcięcie bezpośredniego importu `features/settings` w `store/ui.ts`.
- **Zamknięcie (22.11):** PR #74 – CI: Linux zielone w 100%, E2E 176/176; Windows CI po re-runie zielone w 100%
  (flake w `import-tools.spec.ts` zweryfikowany pomyślnie lokalnie 4/4); scalone do `main` (D71), wydanie v1.21.2.
  Czas grupy: ok. 1 h z czekaniem na CI.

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

## Naprawy po przeglądzie 1.24.0 – G1, G2 (1.24.1, 1.24.2; 06.12.2026)

#### Grupa 1.24.1 – G1 pilne (U-1, U-2, E3-1, E2-1, H-5 + M-3 a + M-4; D112 Q7; T620–T628, 06.12.2026)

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

#### G1 – pilne (1.24.1) – kontrakt

| Krok | Zakres | Wykonawca · przegląd | T |
| --- | --- | --- | --- |
| G1-1 | U-1: Enter zapisuje ukryty szkic szybkiego wpisu na telefonie | `wykonawca-opus` · xhigh | T620 |
| G1-2 | U-2: „»” w Planie kampanii na telefonie – widoczny przycisk obok pola (Q7) | `wykonawca-sonnet` · high, przegląd xhigh | T621 |
| G1-3 | E3-1: boje wpływów w kursie (+ zalecenie 1 z `obszary/E3.md`: boje wychodzące i przychodzące osobno, wzór `LoanFlow`) | `wykonawca-opus` · max | T622–T623 |
| G1-4 | E2-1: cofnięcie „Rozliczenia od” na wcześniejszą datę gubi operacje `late`; akcja z toastem i „Cofnij” | `wykonawca-opus` · max | T624–T625 |
| G1-5 | H-5 + M-3 (a) + M-4: folder FI w folderze ICTTJ – telefon odmawia jak komputer; komputer sprawdza też sam folder; `insideIctj` rozpoznaje ICTTJ pewniej | `wykonawca-opus` · max | T626–T628 |

Gotowe, gdy: test z próby (`docs/przeglad-1.24.0/proby/…`) skopiowany do `tests/` pada na starym kodzie i przechodzi
na nowym; opis w `docs/przeglad-1.24.0/obszary/<OBSZAR>.md` i werdykt w `weryfikacja/W*.md` (werdykt wygrywa).

#### Grupa 1.24.2 – G2 dane między urządzeniami (D-1, D-2, D-6, R2-1, R2-2, I2-1, S-3, S-7, Z-1, T418; D112 Q1; T630–T646)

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

#### G2 – dane między urządzeniami (1.24.2) – kontrakt

| Krok | Zakres (opisy: `docs/przeglad-1.24.0/obszary/<X>.md`, werdykty `weryfikacja/W*.md`) | Wykonawca | T |
| --- | --- | --- | --- |
| G2-1 | D-1 (`preserveExternalChange` bez kopii przy błędzie odczytu), D-2, D-6 – folder danych komputera | `wykonawca-opus` · xhigh | T630–T632 |
| G2-2 | R2-1 (kreator nadpisuje start z innego komputera, T51), R2-2 (tryb „pytaj” – `dirty` w chwili otwarcia okna) | `wykonawca-opus` · xhigh | T633–T634 |
| G2-3 | I2-1 (przełączenie folderu w trakcie importu, T235 / B101) | `wykonawca-opus` · xhigh | T635–T636 |
| G2-4 | T-1 = S-3 (ponowiony PUT → fałszywa kopia `-telefon-`; atrapa Graph `failAfter` – T-5), S-7 (kopia bez `base`), Z-1 (D112 Q1: usunięty na komputerze, zmieniony na telefonie → kopia konfliktu jak RD D885) | `wykonawca-opus` · xhigh | T637–T641 |
| G2-5 | Wzorzec „Cofnij” T418 – Cofnij nie nadpisuje późniejszych zmian: R1-4, R1-6, R2-12, I2-8 | `wykonawca-opus` · xhigh | T642–T645 |

## Naprawy po przeglądzie 1.24.0 – G3 (1.24.3; 06.12.2026)

#### Grupa 1.24.3 – G3 pieniądze (E2-2, E3-2, E3-3, E3-4, E1-6, R1-1, R1-2, E1-1, E1-3, E2-5; D112 Q2–Q4, Q11; T650–T660)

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

#### G3 – pieniądze (1.24.3) – kontrakt

| Krok | Zakres (opisy `docs/przeglad-1.24.0/obszary/<X>.md`, werdykty `weryfikacja/W*.md`) | Wykonawca | T |
| --- | --- | --- | --- |
| G3-1 | E2-2: rata pożyczki jako linia podzielonego wydatku (`forEachLoanOperation` po liniach) + `containerCostsByMonth` razem | `wykonawca-opus` · max | T650–T651 |
| G3-2 | E3-2 (D112 Q4: roczna boja pomijana tylko z zapłatą w 12 mies., wpływy nigdy), E3-3, E3-4 (operacje z datą po dziś – T421), E1-6 (Q11: „Przyjęte koszty” 0 = brak) | `wykonawca-opus` · max | T652–T655 |
| G3-3 | R1-1 (Q2: zbiorcza zmiana rodzaju zachowuje znak wpływu, pomija z licznikiem), R1-2 (Q3: edytor odmawia zmiany rodzaju zadokowanej) | `wykonawca-opus` · max | T656–T657 |
| G3-4 | E1-1 (kolejność kontenerów), E1-3 (porównanie z limitem zanurzenia w groszach), E2-5 („Połącz płatności” z „Cofnij”) | `wykonawca-opus` · max | T658–T660 |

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

<!-- przeniesione z docs/postep.md 11.12.2026 (1.26.0) -->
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

## Grupa 1.26.0 – import ze zrzutu ekranu (D118, T778–T819) – PR, CI

**Przed grupą (11.12.2026):** prośba użytkownika (zrzuty XTB i mBanku) – rozstrzygnięcia według rekomendacji (D118).
Technika: Tesseract.js 7 (WebAssembly) w oknie, słownik `pol` 4.0.0_best_int; próba na zrzutach użytkownika (poza
repo): bez obróbki „Goose”, „-26500PLN”; po obróbce (szarość, odwrócenie ciemnego tła, ×3, wymazanie kresek) – wszystkie
wiersze bezbłędnie, kreska przekreślenia jako jeden wiersz pikseli długości kwoty. Gałąź `claude/project-thread-64hawq`
(wymóg środowiska), jedno CI, wersja 1.26.0. Zrzuty użytkownika nie trafiają do repo – fikstury są syntetyczne.

| Krok | Zakres | Wykonawca | T |
| --- | --- | --- | --- |
| Z1 | Rdzeń w `src/shared/import/screen/` (obróbka obrazu, kreski, układ wierszy XTB / mBank / inny, plik `zrzut`) + format `zrzut` w planie importu | `wykonawca-opus` · xhigh | T778–T787 |
| Z2 | Rozpoznawanie w oknie (Tesseract, pliki w `out/`, CSP), fikstury syntetyczne PNG, test w node na prawdziwym Tesseract | `wykonawca-opus` · high | T788–T793 |
| Z3 | Komputer: wejście w Imporcie (przycisk, wklejenie, upuszczenie obrazu), „Sprawdź odczytane operacje”, przejście do podglądu, E2E | `wykonawca-sonnet` · high | T797–T799 (T794–T796: poprawki po połączeniu Z1 + Z2) |
| Z4 | iPhone: „Więcej” → „Dodaj ze zrzutu ekranu”, zapis jak import bez kopii przed importem, E2E telefonu | `wykonawca-opus` · xhigh | T800–T809 |

**Kontrakt (wspólne typy – `src/shared/import/screen/types.ts`):** `Raster { width; height; data: Uint8ClampedArray }`
(RGBA); `OcrWord { text; confidence (0–100); x0; y0; x1; y1 }`, `OcrLine { words }` – współrzędne obrazu
przygotowanego; `Stroke { y; x0; x1; thickness }` – w tych samych współrzędnych; `ScreenSource = 'xtb' | 'mbank' | 'inny'`;
`ScreenRow { date: string | null; time: string | null; name; amount: number | null (grosze ze znakiem); category;
cancelled; doubt: 'amount' | 'date' | 'name' | null; text (wiersz z OCR) }`; `ScreenRead { source; rows }`.
- Z1 `pixels.ts`: `prepare(r: Raster): { image: Raster; strokes: Stroke[]; scale }` – tło = mediana jasności, tusz =
  |jasność − tło|, ciemne tło odwrócone (czarny tekst na białym), kreski: poziomy ciąg tuszu ≥ 1,5 × wysokość tekstu,
  grubość ≤ 3 px, nad i pod pustko, < 40 % szerokości obrazu (linie oddzielające) – wymazane przed OCR; powiększenie, aby
  wysokość tekstu ≈ 30–40 px (×1…×4, najwyżej 16 Mpx). `layout.ts`: `readScreen(lines, strokes, today): ScreenRead` – komórki
  wiersza po przerwach w osi x; data (`d.mm.rrrr`, `rrrr-mm-dd`, „20 listopada[, 14:03]”, „dzisiaj”, „wczoraj”, nagłówek
  dnia XTB nad wierszami), rok według D118 (4); kwota – ostatnia kwota wiersza (`-24.99 PLN`, `-265,00 PLN`, `1 050,00 zł`,
  poprawki OCR: O→0, `PŁN`→PLN, półpauza = minus; kwota bez separatora groszy → `doubt: 'amount'`); bez znaku = wpływ;
  śmieci ikon i „Szczegóły”, „v”, „|”, „>” poza nazwą; kategoria mBanku (komórka „X - Y” przed kwotą) w `category`;
  `cancelled` – kreska przecina słowo kwoty w 25–85 % jego wysokości i pokrywa ≥ 50 % szerokości. `file.ts`:
  `screenFile(rows): MbankFile` (`format: 'zrzut'`, `counterparty` = `description` = nazwa, bez numeru rachunku).
- Z1 format `zrzut`: `MbankFile.format` + `'zrzut'`, `KeyKind` + `'scr'` (`scr:` w `keyKindOf`, `keyKindOfFile`),
  `byMeasure` jak CSV (ten sam format też miarą – nazwy z OCR się różnią), `formatOfBanks`, `bank.source` nie zapisywany
  (jak CSV – `reconcile.ts:1690`), `fileKeys` usuniętych (`reconcile.ts:677`), `duplicates.ts`, `deleted.ts`, `inbox.ts`
  (`cameWith`), `analyze.ts` – żądanie z gotowym plikiem (`parsed: MbankFile`, bez bajtów). **Klucze mBanku i CSV bez
  zmian** (`import-g4-keys.test.ts` przechodzi bez zapisu od nowa). Testy: dwa razy ten sam zrzut → znane; zrzut, potem
  lista operacji mBanku z tymi wierszami → znane (drugi format), zero nowych; odwrotnie; dwa identyczne wiersze jednego
  dnia → dwie operacje, ponownie → obie znane; nazwa z OCR „Googie” zamiast „Google” → znana.
- Z2 `src/renderer/lib/ocr/`: `recognizeImage(blob, onProgress?): Promise<{ lines; strokes; width; height; scale }>`
  (createImageBitmap → canvas → `prepare` → Tesseract z `blocks`); jeden pracownik leniwie, zamykany po 60 s bezczynności;
  pliki (pracownik, rdzeń simd-lstm i lstm, `pol.traineddata.gz`) kopiowane do `out/renderer/ocr/` i `out/mobile/ocr/`
  pod stałymi nazwami, nic z sieci; CSP obu buildów: `'wasm-unsafe-eval'`, bez `blob:` gdy się da (`workerBlobURL:
  false`). Zależności dokładnie przypięte w `devDependencies`. Fikstury: `tests/fixtures/zrzuty/` – PNG wygenerowane
  skryptem z HTML (ciemna lista z nagłówkami dni i przekreślonymi kwotami, jasna lista z kategoriami; zmyślone nazwy i
  kwoty) + oczekiwane wiersze JSON; test w node na prawdziwym Tesseract (pngjs tylko w testach).
- Z3: `FilePanel` – „Zrzut ekranu…”, wklejenie obrazu na stronie Importu, upuszczony obraz → rozpoznanie (pasek
  postępu), panel „Sprawdź odczytane operacje”: serwis i liczba, miniatura, konto (D118 (5)), wiersze z polami data /
  nazwa / kwota i „bierz”, oznaczenia „Anulowana – kwota przekreślona”, „Sprawdź kwotę / datę”; „Wczytaj do podglądu (N)”
  → zwykła sesja importu z plikiem `zrzut` (`FORMAT_TEXT`: „Zrzut ekranu”). Wygląd 6a, antislop.
- Z4: telefon – ten sam panel w `CompactContext`, „Dodaj N operacji” = plan + `runImport` z propozycjami reguł,
  `importBackup` pomijany na telefonie (pcOnly), „Cofnij” przez paczkę importu; checklista UX telefonu (`telefon-ekrany.md`).

### Wpis grupy 1.26.0 (11.12.2026)
- Zrobione Z1–Z4 według kontraktu (wykonawcy Opus xhigh / high, Sonnet high, drzewa `/home/claude/wt/z*`) + T794–T796
  w sesji głównej po połączeniu z prawdziwym Tesseractem (kreski tylko przez tekst, wysokość tekstu wierszami, daty bez
  kropek, ikona przed nazwą, lista telefonu). Zrzuty użytkownika (poza repo) czytane bezbłędnie: XTB 4 wiersze – wszystkie
  przekreślone, mBank 2 wiersze z kategoriami. Fikstury syntetyczne: `xtb-ciemny` (lista telefonu), `xtb-szeroki` (lista
  komputera), `mbank-jasny`.
- Testy: `npm test` 312 plików / ok. 3250 testów zielone; typecheck, build, `build:mobile`; E2E komputera 185/186
  (`operations-bulk-menu.spec.ts:333` „okno 1100 × 680” pada lokalnie także na `main` – środowisko, CI rozstrzygnie);
  E2E telefonu 62/62 (Z4) i `zrzut.spec.ts` po poprawkach. Czas faktyczny ok. 3 h (z przeglądami).
- **Przegląd:** R1 xhigh (całość `main...HEAD`): 13 – important 6 · nit 7; poprawione 12 (T810–T815), na później 1. R2 xhigh
  (poprawki R1): 10 – important 3 · nit 6 · pre_existing 1; poprawione 9 (T816–T819), na później 1. R3 high (poprawki
  R2): 5 – important 2 · nit 3; poprawione 2 z testami (sam wiersz „To inna operacja” z wpisem ręcznym dodawany na
  telefonie; pierwszy i ostatni dzień zrzutu tylko z wierszy wziętych), na później 3.
- **Uwagi na później:** `formatsOf` w `Summary` / `MatchesPanel` liczone przy każdej zmianie operacji (wydajność); wiersz
  zrzutu dopasowany do usuniętej operacji z innego zrzutu bez wątpliwości T810 (pre_existing); `syncPicks` zastępuje całe
  `restoreDeleted` (dziś na telefonie nic innego go nie ustawia); tekst telefonu `maybeMerged` nie odróżnia strony
  przelewu (F10); `readDay` – zmieniona data operacji ze zrzutu zamienia „znane” w „do sprawdzenia” przy ponownym
  zrzucie; zrzut jednej operacji ponownie → „do sprawdzenia” (T816, kompromis); `importsMark` nie widzi importu zrzutu
  z innego komputera (T813). **Do sprawdzenia na prawdziwym iPhonie:** pracownik Tesseracta z `capacitor://`, pamięć,
  wybór zdjęcia (HEIC).

## Grupa 1.26.0 – wykresy w stylu 6a (D119, T820–T839) – PR

**Przed grupą.** (1) Użytkownik 11.12: wszystkie wykresy „nieprofesjonalne, jak przeportowane ze starego wyglądu”;
wybrał wariant A „Jedna zieleń” (D119). Wzór: `/mnt/project-files/redesign/wykresy/` – `propozycja-wykresow.md`,
`zrzuty/wykresy-A-*.png`, `html/wykresy-A-*.html`, generator `gen_wykresy.py` (geometria i kolory); obecny stan: `przed/`.
(2) Rozstrzygnięte wg rekomendacji (autonomia): lista zdarzeń pod krzywą majątku znika – kropki nowych szczytów na linii
i podpis największego spadku; bez przełącznika „bez zakupów celów”. (3) Nic do przygotowania. (4) Tabela niżej.
Gałąź `claude/project-thread-sle161` (wymóg środowiska), jedna wersja **1.26.0**, jedno CI.

| Krok | Zakres | Wykonawca · przegląd | T | Czas |
| --- | --- | --- | --- | --- |
| W1 | Tokeny wykresów + prymitywy SVG (`components/chart/`), Majątek: Pulpit (naprawa osi) i Analizy → Struktura, telefon (odczyt palcem) | `wykonawca-sonnet` high · R1 high | T820–T827 | 1,5 h |
| W2 | Prognoza wieloletnia (miesiące, znaczniki zakupów, podpisy końców), Kiedy wydajesz (rampa, telefon – pory dnia), Prognoza zasięgu, Przepływ (kolory) | `wykonawca-sonnet` high · R1 high | T828–T835 | 1,5 h |
| W3 | Testy, `/code-review` high, zrzuty przed/po, CHANGELOG, wersja, PR | sesja główna Opus 5.5 · high | T836–T839 | 1 h |

### Wpis grupy 1.26.0
- **Zrobione:** W1 (`032f594`, Sonnet 5.5 · high) – tokeny i prymitywy `components/chart/`, krzywa majątku i Pulpit na
  SVG, `lightweight-charts` usunięty; W2 (`78b53d2`, Sonnet 5.5 · high) – prognoza wieloletnia miesięcznie z zakupami
  celów (`Forecast.monthsNet`, `purchases` – T828), mapa z rampą i porami dnia (T830), zasięg, kolory Sankeya; sesja
  główna – wersja, CHANGELOG, D119, T820/T828/T830, notatka mapy bez „killzone” (D117), poprawki przeglądu.
- **Testy:** `npm test` 307 plików / 3188 testów; typecheck, build, `check-context`; E2E komputera 181/182 – pada
  `operations-bulk-menu.spec.ts:333` (okno 1100 × 680), tak samo na czystym `main` w tym środowisku (Linux, Node 22) –
  nie od tej grupy: wieczorem (ok. 20–24) baner „Wieczorne dopisanie” spycha ostatni wiersz pod stopkę listy i prawy
  klik trafia w stopkę; test przewija wiersz na środek (T836); E2E telefonu 61 + 9 pominiętych.
- **Przegląd:** R1 high (całość main...HEAD): 7 uwag – important 3 · nit 4; poprawione 5 (hover prognozy po zmianie lat,
  „0 zł” przy ukrytych kwotach, mapa telefonu 44 × 44 – pory w poprzek, dni w dół; kolor zmiany przy ukrytych kwotach),
  na później 2. R2 high (poprawki): 5 uwag – important 1 · nit 3 · pre_existing 1; poprawione wszystkie (noc → 7 kolumn
  ≥ 46 px z przewijaniem, `mapPitch` z testem; hover zerowany po zmianie lat; komentarze, T830; zero bez koloru).
- **Czas:** ok. 1,5 h (wykonawcy ~45 min, reszta sesja główna).
- **Uwagi na później:** znacznik „kupują później/wcześniej” łączy cele z jednego miesiąca (kierunek z pierwszego);
  `purchasesIn` grupuje po nazwie celu zamiast `goalId`; podpis największego spadku bez przesunięcia nad punkt przy dnie
  osi; Przepływ w wąskiej kolumnie (≤ 440 px) nadal przewija się w bok (propozycja: etykiety w dwóch wierszach);
  podpis spadku tylko z datą (przyczyna – najdroższa operacja tygodnia – wymaga nowej logiki).

## Przeniesione z `docs/postep.md` przy paczce 1.27.0 (22.12.2026): przegląd po 1.24.0, kolejka G1–G6, G6 (bez wersji – kod w 1.25.0)

## Stan szczegółowy (dawny nagłówek pliku)

**Stan (12.12.2026):** wydana **1.26.0** (PR #92): import operacji ze zrzutu ekranu (D118, T778–T819) i wykresy w wyglądzie 6a (D119, T820–T839, z zamkniętego PR #91); wpisy obu grup – archiwum `postep-od-1.15.4.md` (Grep „Grupa 1.26.0”). Do sprawdzenia na prawdziwym iPhonie: rozpoznawanie zrzutu przez `capacitor://`, pamięć, zdjęcia HEIC. Uwagi na później z przeglądów 1.26.0 – we wpisie w archiwum. Wcześniej wydana **1.25.0** (PR #89): bez metafor gry i języka ICT, wygląd 6a, tryb jasny i ciemny (D113–D117, T715–T777); wpis – archiwum (Grep „Grupa 1 – bez metafor”, „Grupa 2 – wygląd 6a”). Do decyzji użytkownika: układ okna 1024 px (lista Operacji obok edytora ok. 370 px, Sankey skraca nazwy). **Wcześniej (06.12.2026):** wersja wtedy: **1.24.5**. Wydane i opisane w archiwum: do 1.24.5 (praca autonomiczna
z 05.12.2026, D108: CI i zasady z RegulatedDay – PR #78, 1.22.0 odporność telefonu, 1.23.0 ekrany iD + iE, 1.24.0
dokowanie z ICTTJ i zapisy w tle, 1.24.1–1.24.5 naprawy po przeglądzie). G6 – bez wersji, wpis i kontrakt niżej. Wpisy starszych grup – archiwum
`postep-od-1.15.4.md` (Grep „Grupa 1.22.0”, „Grupa 1.23.0”, „Grupa 1.24.0”, „CI i zasady z RegulatedDay”). Port na
iPhone'a kompletny (iA–iE). **Do sprawdzenia na prawdziwym iPhonie:** wyszukiwanie `journal.json` ICTTJ na OneDrive,
tabele `YearPlan` / `Payoff`, klawiatura i pęk kluczy (WebKit i Swift sprawdza tylko CI macOS).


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

## Paczka 1.27.0 (przeniesione z `docs/postep.md` 22.12.2026, scalona PR #99)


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

### Wpis paczki 1.27.0
- **Zakres:** scalone gałęzie zależności (PR #98, T843–T849), testów własności i niestabilnych testów (T850–T853), dryfu
  z ICTTJ / RD (T870–T886, D123–D126), poprawek silnika (T890–T897, D127) i odbioru maszynowego (laboratorium, `wyniki.json`);
  `package-lock.json` z `main` + fast-check 5.0.1. Poprawki odbioru: SY.16 (T900), treść „…” (T901), SY.24 (T902), TEL-4
  (T904), znacznik (T905), Sankey w PDF (T906), „spadek od szczytu” (T907), głos (T908), linie podziału na telefonie po
  przeglądzie (T911). Raty celów 0 zł w personie – dane, nie reguła (T909, test strażnik). DO.20 – przyczyny nie
  znaleziono (proces główny wykluczony 15 przebiegami; hipoteza: drugi komputer „w użyciu” w kopii persony – D86 – do
  sprawdzenia `fi.notify.sent` w laboratorium; T903 wolne). Wyrocznia: remis salda otwarcia po id (T890). Opis pakietu bez
  metafory. Odbiór: punkty PRZECHODZI / ZASTĄPIONE odhaczone, „zostaje dla Ciebie”, nowe punkty (`docs/audyt/ty.md` sekcja 3).
- **iPhone:** 1.27.0 zmienia część natywną (Capacitor 8.5.2 → 8.7.1, `capacitor-swift-pm` w `Package.swift`) – i tak każda
  wersja telefonu to nowa `.ipa` (ekrany są w `.ipa`): AltStore → My Apps → Update (CHANGELOG to mówi).
- **Testy (Linux, Node 22.24, po R3):** typecheck, `npm test` 343 pliki / 3638 zielonych (3 pominięte), build, E2E komputera
  190/190, E2E telefonu 66 + 11 pominiętych, `check-code`, `check-context` – zielone. Baza po scaleniu (przed poprawkami):
  338 plików, E2E 189/189 i 63 + 11. Instalator NSIS (SY.24) i WebKit sprawdzi dopiero CI (Windows, `ios`).
- **Przegląd:** R1 high (P-1, 0ad12cf..71fe1d1): 0 uwag · R1 xhigh (P-2, 0ad12cf..7a070e7): 1 uwaga – important 1;
  poprawiona 1 · R2 xhigh (poprawki R1): 2 uwagi – important 2; poprawione 2 · R3 xhigh (poprawki R2): 0 uwag. Gałęzie
  scalone miały własne przeglądy (silnik R1 max 4 uwagi, R2 max 6 nit; dryf R1–R3); scalenie – konflikty tylko
  `package.json`, `package-lock.json`, `tsconfig.node.json`, pokryte pełnym zestawem testów; diff paczki nie zmienia silnika.
- **Czas:** ok. 2 h sesji głównej (wykonawcy P-1 ok. 27 min, P-2 ok. 53 min, równolegle).
- **Uwagi na później:** szybki wpis – dotknięcie „Podziel…” przy otwartym polu kwoty chybia (zatwierdzenie przesuwa arkusz);
  pierwsza wypłata w folderze ICTTJ bez `payouts/` czeka do 30 s (obserwacja korzenia); plik wypłaty bez poprawnego ULID
  pomijany po cichu; „raz dziennie” ostrzeżenia o kopiach liczone w UTC; PDF Sankey przy ok. 20 kategoriach blisko wysokości
  A4; silnik – `transfers.ts` remis par po dniach, kolejność `FleetState.accounts`; dryf – kopia tygodniowa może przerwać
  `runBackups`, kopia przed migracją pakuje `desktop.ini`, `ictj/locate.ts` bez `stripBom`, test autostartu Windows CI pisze
  prawdziwy `%APPDATA%`, stały tag AltStore (decyzja); zależności – `@vitejs/plugin-react` 6, `@types/node` 24+,
  `safeStorage` `*Async` przed Electronem 46, pobieranie słownika pisowni (`redirector.gvt1.com`, R22).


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
- **Testy (Linux, Node 22.24, po D161–D162):** typecheck, `npm test` 400 plików / 3928 zielonych (3 pominięte), build,
  pełne E2E komputera 199/199, pełne E2E telefonu 68 + 11 pominiętych, `typecheck:audyt`, `test:wyrocznia` (46/46),
  `check-context` – zielone. Gałąź nocna wieczoru (00:00–04:59) sprawdzona tylko testami jednostkowymi. Lint – brak skryptu.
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

## Grupa 1.29.0 „Mniej kliknięć” (D167; przeniesione z `docs/postep.md` 25.12.2026, scalona PR #106)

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
