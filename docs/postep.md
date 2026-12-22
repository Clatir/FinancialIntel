# Financial Intel – postęp

Stan bieżący, kolejka i komunikat przed najbliższą grupą. Zakończone etapy, ich wpisy i pomiary: do 1.15.4 –
`docs/archiwum/postep-do-1.15.md`, audyt 1.15.4 i grupy po nim – `docs/archiwum/postep-od-1.15.4.md` (Grep po wersji,
grupie albo identyfikatorze). Po wydaniu wpisy grupy przenoś do archiwum – tutaj zostaje stan (≤ 20 KB, sprawdza CI – D103).
Odwołania „`docs/postep.md` „…”” w starszych dokumentach i komentarzach (sekcje do 1.15.1 i audyt) prowadzą do archiwum.

## Teraz

- **Wersja:** gotowa **1.27.0** na gałęzi `claude/paczka-autonomia-fi` (praca autonomiczna 21–22.12.2026) – PR, scalenie
  i wydanie robi orkiestrator po przejrzeniu gałęzi. Ostatnia wydana: **1.26.0** (PR #92, 12.12.2026).
- **Następne numery:** D132, T912 (T903 wolne – DO.20 bez przyczyny; T898, T899, T887–T889, T854–T869 wolne).
- **Dalej:** brak zaplanowanej grupy; po wydaniu 1.27.0 – „Do przejrzenia” i pytania niżej (jedna seria).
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

Zostawione: 17.12.2026 – Q13 i D109 IP15 (D122); 22.12.2026 – D109 IP21, IP24 i D112 Q1–Q12 bez odpowiedzi (T910).

## Pytania (klasa c) – jedna seria przed następną grupą; brak odpowiedzi = rekomendacja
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

## Paczka 1.27.0 – praca autonomiczna (21–22.12.2026) – kontrakt i wpis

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
| **1.27.0** | Paczka autonomiczna: zależności, testy własności, dryf, silnik, odbiór maszynowy + poprawki (T843–T911) | Opus 5.5 + wykonawcy Opus / Sonnet | high / xhigh | 2 h | 1.27.0 | – | ✅ gałąź `claude/paczka-autonomia-fi` (PR – orkiestrator) |
