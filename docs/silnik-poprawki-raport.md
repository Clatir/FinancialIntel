# Poprawki silnika po testach własności – raport (21–22.12.2026)

Gałąź `claude/silnik-fi` (od `claude/wlasnosci-niestabilne-fi` @ `eabaaca`). Zakres: 5 błędów z
`docs/wlasnosci-niestabilne-raport.md` (W-H1, W-F1, W-F2, W-H2, W-H3) oraz 2 tej samej klasy znalezione przy pracy
(W-F3 – próba obciążeniowa własności permutacji, W-H4 – przegląd R1). Silnik pieniędzy – implementacja i przegląd
na poziomie max (D103). Rejestrów decyzji, `docs/postep.md`, `CHANGELOG.md` i wersji nie zmieniano – T-decyzje niżej
do przeniesienia przez sesję główną.

## 1. Błędy i poprawki

| Id | Waga | Przyczyna | Poprawka | Test (pada bez poprawki) | T |
| --- | --- | --- | --- | --- | --- |
| W-H1 | medium | `household.ts` `repay`: budżet przyszłego zakupu (`futureBudget`) zmniejszało całe przypisanie do wskazanego zakupu – także część, którą w trybie jawnym (D91, „przypisuj od”) dopłacają wcześniejsze pieniądze osoby czekające na przypisanie. Reszta własnej wpłaty nie trafiała do rezerwy przyszłego zakupu (D94), tylko stawała się moim przychodem; osoba miała oddać więcej. | Budżet przyszłego zakupu = wpłata − zarezerwowane − `min(przypisane, ma oddać)`: ponad dług przypisują pieniądze czekające, nie ta wpłata. Tryb dawny bez zmian (tam przypisane ≤ ma oddać). | `silnik-w-fixes.test.ts` – Mama: zakup 50 zł, przelew 10 zł bez wskazania, przelew 100 zł na ten zakup i przyszły 80 zł → ma oddać 20 zł, 60 zł zaliczki dla przyszłego zakupu, przychód 0 (każdy tryb); warstwy z i bez „przypisuj od” te same. Własności: przykład W-H1 (bez `.fails`); nowa „wpłata wskazująca późniejszy zakup (D94) trzyma dla niego to, czego nie spłaca” z generatorem szkieletu W-H1 (na starym kodzie pada 8/8 biegów). | T894 |
| W-F1 | low | `balances.ts` `laterOpening` (i `lastConfirmation`): remis dnia i chwili (dwa komputery, plik edytowany ręcznie) wygrywał pierwszy na liście – inna kolejność plików, inny `total` i warstwy; `intel.ts` `balancesAt` miał własną kopię reguły. | Remis rozstrzyga wyższe id; krzywa majątku (Wywiad) czyta `openingsOf` – jedna reguła. Kwota „ostatnio potwierdzone” (Ustawienia → Konta) też z id. | `silnik-w-fixes.test.ts` (saldo otwarcia, potwierdzenie, krzywa majątku); własności W-F1 bez filtra `openingTie` (wyrocznia testu z tym samym kluczem). | T890 |
| W-F2 | low | `fleet.ts`: żółte alarmy „korekta salda” w kolejności listy operacji (`for (const t of txs)`) – po „Cofnij” (E1-1) albo na innym komputerze inna kolejność na odprawie. | Pętla po `sortedOps(input.transactions)` (porządek silnika). | `silnik-w-fixes.test.ts` (korekty 05.10 i 03.10 w obu kolejnościach); własność permutacji bez sortowania alarmów. | T891 |
| W-F3 | low (nowy) | `fleet.ts`: zdarzenia „konto dołącza” z jednego dnia miały ten sam klucz `0a` – kolejność wpisów logu z kolejności plików sald. Własność permutacji mogła przez to losowo paść w CI (znalezione przy 1 500 biegach). | Klucz `0a <id konta>`. | `silnik-w-fixes.test.ts` (Portfel XTB i Gotówka 10.10 w obu kolejnościach); własność permutacji – 2 × 10 000 biegów zielone. | T895 |
| W-H2 | low | `returns.ts`: z dwóch wpływów równie bliskich kwocie (95 i 105 zł przy 100 zł albo ta sama kwota i dzień) wygrywał pierwszy na liście; późniejszy zakup 112 zł był „przyszedł” albo „spóźniony” zależnie od kolejności rekordów. | Pełny klucz remisu: najbliższa kwota, potem wpływ, którego nie weźmie żaden później czekający zakup (po R1 – żaden zakup nie zostaje „spóźniony”, gdy pasujący zwrot leży w banku), potem wcześniejszy dzień, potem niższe id. Poza remisem bez zmian (T289). | `silnik-w-fixes.test.ts` (95/105 zł w obu kolejnościach id i list; remis bez późniejszego zakupu – dzień, potem id); własność kolejności bez filtra `equallyClose`. | T892 |
| W-H3 | low | `dock.ts` `paired`: para „prawie tej kwoty” sprzed startu szła do „sprzed startu” bez `near` / `mismatch` / `walletTyped` – lista nie mówiła, że kwoty się różnią (B22). | Flagi pary w obu gałęziach (stan zostaje „sprzed startu” – B19, pieniądze z banku są w saldach otwarcia). Lista „Pominięte i sprzed startu” (`DockPanel.tsx`, komputer i telefon) pokazuje „inna kwota” z kwotą i dniem operacji banku w podpowiedzi. | `silnik-w-fixes.test.ts` (1 188,12 / 1 200,00 zł; para dokładna i wpisana na Portfelu XTB; pula Podatek dalej nie jest przychodem – N38); E2E `dock-before-start.spec.ts`; własność par bez wyjątku „sprzed startu”. | T893 |
| W-H4 | low (z R1) | `dock.ts`: oba porównania par (dokładnej i „prawie tej kwoty”) kończyły się na `createdAt` – wiersze jednego importu mają tę samą chwilę, więc dwa wpisy ICTTJ z jednego dnia i kwoty (różne pule) brały różne operacje na różnych komputerach / po „Cofnij”. | Remis `createdAt` po niższym id w obu porównaniach (`earlier`). | `silnik-w-fixes.test.ts` (pule Cele i Bieżące 500 zł; para 504 zł przy wpisie 500 zł – obie kolejności); generator testu dokowania z jedną chwilą importu (`oneImport`) – własność kolejności pada bez poprawki. | T897 |

Przy okazji (testy, bez zmiany silnika – T896): `splaty.test.ts` padał losowo (≈ 1 na kilka biegów katalogu) – plan
spłaty przy skrajnym wejściu przekracza `Number.MAX_SAFE_INTEGER` groszy (wątpliwość 3 raportu własności), sumy zależą
wtedy od kolejności dodawania. Własności dokładnych groszy biorą tylko wejścia, których liczby planu mieszczą się
w 1/8 bezpiecznego zakresu; nowa własność skrajnego wejścia: liczby skończone, bez NaN, najwyżej 600 miesięcy.
Po poprawkach cały katalog `tests/unit/wlasnosci`: 30 / 30 biegów zielonych (losowe ziarna).

## 2. Te same pojęcia gdzie indziej (komputer i telefon)
- Telefon (`src/mobile`) liczy tym samym silnikiem i rysuje te same ekrany (`DockPanel`, odprawa, Radar, Ustawienia) –
  bez osobnych kopii reguł; znacznik „inna kwota” na liście „sprzed startu” działa w obu.
- Saldo otwarcia: wszystkie miejsca przez `openingOf` / `openingsOf` (Ustawienia, import, kreator, przelewy, silnik,
  start) – jedyna kopia reguły była w `intel.ts`, usunięta. Wyrocznia audytu (`tests/audyt/wyrocznia/lib/silnik.mjs:554`)
  ma ten sam remis bez id – według `testy.md` poprawiana tylko z tekstu wymagań: po wpisaniu T890 do rejestru.
- Zwroty w drodze: tylko `awaitedReturns` (czujniki, odprawa, Radar, Meldunki).
- Dopasowania „najbliższy pierwszy”: `scheduled.ts` (boje) ma remis po id; `transfers.ts` (raport przelewów
  jednostronnych, poza silnikiem) sortuje pary tylko po dniach – na później.
- Konsumenci flag dostawy: `briefing.ts` i `inbox.ts` mówią tylko o stanach pending / waiting / docked, `preStartTaxOf`
  nie czyta flag – bez zmian zachowania.

## 3. T-decyzje (do przeniesienia do `docs/decyzje-techniczne.md`)
- **T890** Remis salda otwarcia konta (ten sam dzień i `updatedAt`) i potwierdzenia salda (ten sam dzień
  i `createdAt`) rozstrzyga wyższe id – nigdy kolejność plików (W-F1). Jedna reguła salda otwarcia w mocy:
  `openingOf` / `openingsOf` (`calc/balances.ts`), także krzywa majątku (`intel.ts` `balancesAt`).
- **T891** Alarmy „korekta salda” w porządku operacji silnika (`sortedOps`), nie listy (W-F2, E1-1).
- **T892** Zwrot w drodze (T289): z wpływów równie bliskich kwocie najpierw ten, którego nie weźmie żaden później
  czekający zakup, potem wcześniejszy dzień, potem niższe id (W-H2, uwaga R1). Poza remisem bez zmian.
- **T893** Dostawa „sprzed startu” z parą niesie flagi pary jak dostawa do podziału (`near`, `mismatch`,
  `walletTyped`; B22, B69) – stan zostaje „sprzed startu” (B19). Lista „Pominięte i sprzed startu” pokazuje
  „inna kwota” (`docking-rest-near`) z kwotą i dniem operacji banku (W-H3).
- **T894** Rezerwa wpłaty dla wskazanego przyszłego zakupu (D94) w trybie jawnym (D91): budżet = wpłata −
  zarezerwowane − `min(przypisane, ma oddać)` – ponad dług przypisują pieniądze czekające na przypisanie, nie ta
  wpłata (W-H1).
- **T895** Zdarzenia „konto dołącza” jednego dnia w kolejności id konta (klucz `0a <id>` w `computeFleet`) – log
  silnika nie zależy od kolejności plików sald (W-F3).
- **T896** Testy własności planu spłaty: dokładność groszy sprawdzana tylko dla wejść, których liczby planu mieszczą się
  w `Number.MAX_SAFE_INTEGER / 8` (filtr generatora `arbInput`); skrajne wejście (`arbAnyInput`) – tylko liczby
  skończone i ≤ 600 miesięcy. Dokładność ponad zakres – pytanie P2.
- **T897** Pary dokowania (`deliveries`): przy tej samej odległości od wpisu starsza operacja, a przy tej samej chwili
  (wiersze jednego importu) niższe id – w porównaniu par dokładnych i „prawie tej kwoty” (W-H4). Generator testu
  dokowania ma wiersze jednego importu (`oneImport`).
- Wolne z puli: T898, T899.

Klasy według profilu (`profil-decyzji`): T890–T892, T894–T897 i flagi W-H3 – (a) technika / przywrócenie zachowania ze
specyfikacji (determinizm silnika, D94, B22). **Rozstrzygam sam według profilu – do przejrzenia:** znacznik „inna kwota”
na zwiniętej liście „Pominięte i sprzed startu” · ten sam znacznik i słowo co w wierszu do podziału, w podpowiedzi
kwota z banku · R4 (to samo pojęcie wszędzie – FI D84 C7, D102 (6)) i R10 (liczba prawdziwa w każdym miejscu – FI D84 C7,
RD D695) · alternatywa: bez znacznika (lista milczy) · cofnięcie: usunąć 6 linii w `DockPanel.tsx`.

## 4. Przegląd (`/code-review`, D103)
- **R1 max** (cały diff od `main`, z commitami gałęzi testów własności): 4 uwagi – pre_existing 3 · nit 1; poprawione 2
  (W-H4 – remis `createdAt`; remis zwrotów – wpływ, którego nie weźmie późniejszy zakup), 1 → pytanie P1 (opis i tytuł
  testu W-H1b poprawione: nie „przychód ten sam”, przykład recenzenta dopisany jako stan obecny), 1 nit (brak raportu
  i T w rejestrze) – raport napisany, rejestr dla sesji głównej. Recenzent sprawdził też 200 tys. losowych rozliczeń:
  poprawka W-H1 nie zmienia trybu dawnego, usuwa 833 rozbieżności, nie dodaje nowych; zostaje 345 (W-H1b – P1).
- **R2 max** (tylko poprawki po R1): 0 błędów poprawności, 6 uwag – nit 6; poprawione 5 (2 brakujące przykłady
  mutacyjne – remis zwrotów tego samego dnia, para „prawie tej kwoty” W-H4; nazwa pytania P1 zamiast Q1 – kolizja z D112
  Q1; komentarz w `returns.test.ts`; osobny `describe` W-H4), 1 (T897 w rejestrze) – dla sesji głównej. Trzecia runda
  niepotrzebna (bez critical / high).
- Mutacje (każda poprawka cofnięta osobno): wszystkie 14 wykryte – W-F1 ×3 (saldo otwarcia, potwierdzenie, krzywa
  majątku), W-F2, W-F3, W-H1, W-H2 ×3 (cały plik sprzed poprawki, krok „późniejszy zakup”, krok id), W-H3 ×2 (silnik;
  znacznik – E2E), W-H4 ×3 (oba porównania, tylko dokładne, tylko „prawie tej kwoty”).

## 5. Pytania na później (strefa „zawsze pytaj” – nic nie zmienione)
- **P1 (W-H1b; strefy 1 i 8 – co spłaca wpłata, liczby pieniędzy).** Przy „przypisuj od” i pieniądzach osoby
  czekających na przypisanie wpłata wskazująca zakup otwarty i przyszły płaci wskazany zakup w całości z siebie,
  czekające pieniądze dalej czekają, a dla przyszłego zakupu zostaje mniej. Gdy przed tym zakupem przyjdzie kolejna
  wpłata, znajduje mniej długu: jej reszta staje się moim przychodem, a osoba po zakupie ma oddać więcej. Przykład
  (test „W-H1b z kolejną wpłatą…”): zakupy A i B po 100 zł; 50 zł bez wskazania; 100 zł na A i przyszły F; 100 zł bez
  wskazania; F 100 zł – razem 250 zł za 300 zł. Bez „przypisuj od”: ma oddać 50 zł, przychód 0. Z „przypisuj od” teraz:
  ma oddać 100 zł, przychód 50 zł.
  - (A) zostaw – model D91 jak jest (czekające pieniądze przypisuje tylko wskazanie dla nich);
  - **(B) rekomendacja:** wpłata wskazująca zakupy najpierw przypisuje do nich pieniądze osoby czekające na
    przypisanie, sama dopłaca resztę – więcej zostaje dla przyszłego zakupu (w przykładzie: ma oddać 50 zł, przychód 0).
    Dlaczego: pieniądze domownika nie stają się moim przychodem, gdy ma jeszcze coś oddać (R10 – liczby prawdziwe;
    cel D94 – przelew „na zakupy” finansuje wskazany zakup). Widoczne: „zwrot do przypisania” znika, gdy kolejna wpłata
    wskaże zakup. Nie zrównuje to obu trybów w każdym przypadku (tryb dawny dawał czekające pieniądze najstarszemu
    zakupowi, nie wskazanemu).
- **P2 (wątpliwość 3 raportu własności; strefa 8).** Plan spłaty pożyczek przy skrajnym wejściu (np. 6,5 mln zł przy
  ok. 100 % przez 600 miesięcy) liczy salda ponad `Number.MAX_SAFE_INTEGER` groszy – wiersze miesięcy pokazują
  niedokładne liczby. Rekomendacja: plan kończy się na „nigdy” („—”), gdy saldo przekroczy próg (np. 100 mld zł),
  zamiast liczyć dalej (R9 – nie zgadywać). Dziś testy sprawdzają dokładność tylko w zakresie (T896).
- **P3 (B22, nowa funkcja – strefa 3 i 6).** Para „prawie tej kwoty” sprzed startu jest teraz oznaczona, ale nie ma
  działania „to nie ta para” (np. pieniądze wpisu przyszły na Portfel XTB po starcie). Rekomendacja: zostaw (rzadki
  przypadek; wpis można sprawdzić w ICTTJ) – wrócić, gdy zdarzy się naprawdę.
- Wątpliwości 1, 2, 4–8 raportu własności – bez zmian (poza zakresem).

## 6. Uwagi na później
- `transfers.ts` `transferIssues`: remis par po dniach – kolejność listy decyduje, która para trafia do raportu.
- `FleetState.accounts` (konta spoza ustawień) i `Delivery.orphans` w kolejności wejścia (wątpliwość 8) – tylko
  kolejność wyświetlania.
- Wyrocznia audytu – remis salda otwarcia bez id (wyżej, sekcja 2).

## 7. Propozycje punktów odbioru
1. Domownicy, „przypisuj od” ustawione: zakup Mamy 50 zł, przelew 10 zł bez wskazania, przelew 100 zł wskazujący ten
   zakup i przyszły 80 zł, potem zakup 80 zł → Mama ma oddać 20 zł; w Przychodach nic z tych przelewów; to samo bez
   „przypisuj od”.
2. Zwroty w drodze: Allegro – zakupy 100 zł i 112 zł „czekam na zwrot”, wpływy 95 zł i 105 zł tego samego dnia (import
   w dowolnej kolejności) → oba „przyszedł”, Radar i Meldunki bez „nie dotarło”.
3. Dokowanie: wypłata w ICTTJ z dnia startu 1 188,12 zł, wpływ z XTB 1 200,00 zł dzień przed startem → Pulpit, „Podział
   wpływu” → „Pominięte i sprzed startu (1)”: „inna kwota”, w podpowiedzi 1 200,00 zł i dzień; to samo na telefonie.
4. Dokowanie: dwie wypłaty ICTTJ po 500 zł z jednego dnia (pule Cele i Bieżące), jeden import z dwoma wpływami 500 zł →
   pary te same po „Cofnij” i na drugim komputerze.
5. Korekty salda: usuń korektę i przywróć „Cofnij” → żółte alarmy korekt na odprawie w kolejności dat.
6. Konta dołączające tego samego dnia (saldo otwarcia Portfela XTB i Gotówki z jednym dniem po starcie) → „skąd ta
   liczba” / log bufora w stałej kolejności na obu komputerach.

## 8. Testy (stan końcowy, Node 24)
- `npm run typecheck`, `node scripts/check-code.mjs --mobile`, `node scripts/check-context.mjs` – ok.
- `npm test` – 328 plików, 3529 zielonych, 3 pominięte.
- `npm run build`; E2E komputera `xvfb-run -a npx playwright test` – 188 / 188 (z nowym `dock-before-start.spec.ts`).
- `npm run test:e2e:mobile` – 63 zielone, 11 pominiętych (zrzuty ekranu tylko z `FI_PHONE_SHOTS`).
- Katalog własności: 30 / 30 biegów zielonych; własności rozliczeń 2 × 5 000 biegów, dokowania i zwrotów 2 × 3 000,
  warstw 2 × 2 000 (permutacja 2 × 10 000) – zielone.
- Commity: `4e3edff` (poprawki – stan przed R1), następny (poprawki po R1 i R2, raport).
