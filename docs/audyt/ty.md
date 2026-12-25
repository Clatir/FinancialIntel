# Audyt 1.15.4 – lista „Tylko Ty”

Rzeczy, których ani laboratorium (Claude), ani maszyna wirtualna nie sprawdzą: prawdziwe pliki, prawdziwe komputery,
dźwięk, Excel i Twoja ocena. Punkty i ich pełny opis: `docs/audyt/punkty/*.md` (numer punktu → Grep po numerze).

## 0. Stan po odbiorze maszynowym (22.12.2026)

Raport: `docs/odbior-maszynowy/raport.md` (sekcja „Zostaje dla Ciebie” – kolejność A–E), kroki każdego punktu: pole
`zostaje_dla_uzytkownika` w `docs/odbior-maszynowy/wyniki.json`. **✅** = sprawdzone maszynowo (ZASTĄPIONE: DW.20, IN.25, TY2-25).
Pozostałe punkty tej listy maszyna sprawdziła częściowo (logika, liczby, pliki) – zostaje prawdziwy sprzęt i ocena:

**Zostaje dla Ciebie (25):** KR.33 (częściowo, ok. 15 min), IM.56 (częściowo, ok. 15 min), DO.24 (częściowo, ok. 15 min), DA.6 (tylko Windows / iPhone, ok. 20 min), DA.37 (częściowo, ok. 30 min), IN.12 (częściowo, ok. 5 min), US.19 (częściowo, ok. 5 min), MO.17 (częściowo, ok. 5 min), RY.4 (częściowo, ok. 2 min), RY.21 (częściowo), RE.6 (częściowo, ok. 5 min), RE.9 (częściowo, ok. 10 min), RE.10 (częściowo, ok. 5 min), WY.4 (częściowo, ok. 2 min), WY.9 (częściowo, ok. 2 min), WY.25 (częściowo, ok. 5 min), WY.28 (częściowo, ok. 5 min), IN.25 (zostaje ocena, ok. 5 min), TY2-19 (częściowo, ok. 20 min), TY2-20 (częściowo, ok. 10 min), TY2-21 (częściowo, ok. 10 min), TY2-22 (tylko Windows / iPhone, ok. 10 min), TY2-23 (tylko Windows / iPhone, ok. 10 min), TY2-24 (częściowo, ok. 5 min), TY2-26 (tylko Windows / iPhone, ok. 15 min).

Nowe punkty po poprawkach 1.27.0 – sekcja 3 na końcu.

## Ile to zajmie
- **Czas czynny: ok. 5–6 h**, najlepiej w 3 sesjach: (A) komputer + Excel + dźwięk ok. 2 h, (B) prawdziwe pliki z banku
  i ICTTJ ok. 1,5 h, (C) wygląd i ton ok. 1 h; do tego dwa oczekiwania (DA.37 – 2 dni, DO.24 – tydzień), które
  zajmują Ci po kilka minut dziennie.
- Kolejność: najpierw sesja B (wyniki wpływają na ocenę importu), na końcu C – po przeczytaniu raportów.
- Nic z tej listy nie wymaga zmiany kodu ani zegara; wszystko poza DA.6, DA.37, DO.24 możesz zrobić na kopii
  z laboratorium (`C:\FI-audyt\stany\…`) albo na świeżym, pustym folderze.

## Jak zgłaszać
Jedna linia na punkt, wprost w rozmowie albo w pliku `C:\FI-audyt\ty-wyniki.txt`:

`<numer punktu> | <co zrobiłeś> | <co widać, dosłownie> | <godzina>` – a przy problemie zrzut ekranu (Win+Shift+S).

Przykład: `RE.9 | otworzyłem budzet.xlsx dwuklikiem | Excel: „Wykryto problem z zawartością” | 14:20`.
Werdykt: ZGODNE / NIEZGODNE / DO OCENY (opinia: dobrze – tak sobie – źle). Dopisz, gdzie się zawahałeś, nawet jeśli
wszystko działa. Wpisów nie poprawiaj – lepsza jedna linia z godziną niż opis z pamięci.

## 1. Punkty „Kto: Ty” (20)

### Pliki z banku i ICTTJ (sesja B)
1. **KR.33** – przejdź kreator na pustym folderze testowym z Twoim prawdziwym CSV (nie na swoim budżecie). Patrz: czy
   propozycje pensji, kopert i ładowni wyglądają wiarygodnie, czy kroki są zrozumiałe bez dokumentacji, ile trwa.
2. **IM.56** – wczytaj oba prawdziwe pliki (lista i historia rachunku) w aplikacji audytowej na stanie `start`, bez
   importu do swojego folderu. Patrz: polskie znaki, liczba operacji i okres jak w mBanku, saldo = aplikacja banku,
   ile pozycji wymaga decyzji, ile podpowiedzi „temat” jest nietrafnych.
3. **DO.24** – prawdziwa wypłata w ICTTJ przy otwartym FI. Przed: zapisz listę plików i „Data modyfikacji”
   w `payouts/` ICTTJ. Po: import mBanku, dokowanie, „Otwórz ICTTJ”; po tygodniu porównaj listę. Patrz: w ICTTJ nic nie
   przybyło ani nie zmieniło daty poza Twoimi wpisami.

### Komputery i OneDrive (sesja A, część czasowa)
4. **DA.6** – na drugim komputerze otwórz w FI folder z rokiem syntetycznym, którego pliki są „tylko online”
   („Zwolnij miejsce”). Patrz: licznik plików rośnie bez minutowych przestojów, jest podpowiedź „Zawsze zachowuj na tym
   urządzeniu”, liczby Mostka jak na pierwszym komputerze.
5. **DA.37** – dwa prawdziwe komputery: dodaj operacje na A, schowaj do zasobnika, pracuj na B, po kilku godzinach wróć
   na A, zostaw oba w zasobniku na noc. Patrz: zmiany idą w obie strony, brak banera i brak kopii konfliktu bez
   równoczesnej edycji, powiadomienia tylko tam, gdzie siedzisz, kopia dzienna na obu.
6. **IN.12** – drugi monitor: panel odłączony na noc (aplikacja w zasobniku), rano czy pokazuje nowy dzień; potem okno
   główne na drugi monitor, zakończ, odłącz monitor, uruchom. Patrz: okno otwiera się na ekranie, wyśrodkowane.

### Dźwięk i głos (sesja A)
7. **US.19** – Ustawienia → Powiadomienia i dźwięki: „▶” przy każdym zdarzeniu na 30 % i 100 %; zapis operacji, alarm;
   wyłączone zdarzenie. Patrz: dźwięki się różnią, 30 % jest ciche, 100 % nie drażni, wyłączone milczy; czy pasują.
8. **MO.17** i **RY.4** (jedno podejście) – „Odsłuchaj” w Odprawie na Mostku: zwykły dzień, dzień z przekroczoną energią
   (stan `brzegi`), kwoty ukryte (Ctrl+$). Patrz: polski głos czyta datę, energię, Daily Bias, pozycje; przy ukrytych
   kwotach „kwota ukryta”; wymowa i tempo zrozumiałe; nic nie startuje samo.
9. **DW.20** ✅ – ekran awansu (stan `rok-awans`): dźwięk awansu, animacja bez efekciarstwa; Enter zamyka, po restarcie nie
   wraca. Patrz też zrzuty `DW.20-*.png`.
10. **RY.21** i **RY.22** – „Miesiąc zamknięty na plus”: dźwięk dokładnie raz na komputer, drugie otwarcie bez dźwięku
    (RY.22 – po przełomie miesiąca, maszyna zmienia zegar, Ty słuchasz).

### Excel i druk (sesja A)
11. **RE.6** – otwórz w Excelu `C:\FI-audyt\eksport\re-1-ops.csv` (wiersze z „'=SUMA(A1)”, „'+48 600 100 200”,
    „'-rabat”, „'@firma”, notatka ze średnikiem). Patrz: Excel pokazuje tekst, niczego nie liczy, wiersz nie
    rozjeżdża się na kolumny, polskie litery poprawne; zwróć uwagę, czy widać apostrof przed tekstem.
12. **RE.9** – dwuklik `re-1-xlsx.xlsx`, `re-1-ops.csv`, `re-1-months.csv`; zsumuj kolumnę „Kwota (zł)” (powinno wyjść
    52 017,23 zł; plik nie ma przyszłej operacji z 15.12), posortuj po dacie. Patrz: bez ostrzeżeń i naprawy pliku,
    CSV nie w jednej kolumnie, daty i kwoty rozpoznane (w xlsx daty są tekstem ISO – sprawdź, czy sortowanie i filtr
    dat działają), szerokość kolumn.

13. **RE.10** (wygląd wydruku) – otwórz PDF-y `re-1-debriefing-2026-10.pdf`, `re-1-przeglad-2026.pdf` (są też
    zrzuty stron `C:\FI-audyt\zrzuty\RE.10-*.png`) i wydrukuj / podejrzyj wydruk. Patrz: czytelność, wcięcia, czy
    nic nie jest ucięte, czy tabele i marginesy wyglądają profesjonalnie.

### Czytelność analiz (sesja C)
14. **WY.4** – wykres drawdownu i „Największy drawdown”: czy bez instrukcji wiesz, co pokazuje.
15. **WY.9** – mapa Killzones (dzień × godzina): czy najjaśniejsze pole „samo mówi”, czy legenda wystarcza.
16. **WY.25** – terminy ICT (Daily Bias, BOS, CHoCH, FVG, Killzone, Order Block, Silver Bullet, Judas Swing,
    Turtle Soup,
    Liquidity sweep, Premium / Discount, Equilibrium, DOL): czy każdy ma zrozumiałe zdanie „co to dla moich pieniędzy”.
17. **WY.28** – wykresy Wywiadu (zrzuty `WY.28-*.png`): czytelne bez instrukcji, jeden akcent, bez gradientów.
18. **IN.25** ✅ – wygląd wobec ICTTJ i ton: porównaj Mostek, Operacje, Ustawienia, paletę i panele z ICTTJ obok (zrzuty
    `IN.16-*.png`, `IN.17-*.png`), także wieczorem. Patrz: ta sama rodzina (menu boczne to jedyna różnica – D44).

Pozostałe punkty z „Ty” w nawiasach (**RE.6**, **WY.4**, **WY.9**, **WY.25**, **RY.21**) wykonuje Claude (bajty, teksty,
liczby) – tu zostaje tylko część „Ty”, jak wyżej.

## 2. Czego nie sprawdzi ani laboratorium, ani maszyna (nie ma punktu)
19. **OneDrive na dwóch prawdziwych komputerach – konflikt i scalanie na żywo.** Zmień tę samą operację na A i na B
    zanim zsynchronizują się (wyłącz sieć na jednym), potem włącz. Patrz: powstaje „kopia konfliktu” i aplikacja ją
    scala trójstronnie (dwie różne zmiany obie zostają, ta sama – jedna), nic nie ginie, w Synchronizacji jest opis.
20. **Prawdziwy CSV z mBanku – kodowanie i rozpoznanie.** (Rozszerzenie IM.56.) Wczytaj plik prosto z banku, nie
    z przeróbki: czy aplikacja sama rozpoznaje „listę operacji” i „historię rachunku”, czy polskie litery w nazwach
    kontrahentów są dobre (Windows-1250), czy daty i kwoty zgadzają się z bankiem; spróbuj też pliku z innego okresu.
21. **Prawdziwy folder ICTTJ i prawdziwa wypłata.** (Rozszerzenie DO.24.) Czy FI znajduje Twój folder ICTTJ bez
    wskazywania, czy pule (zwykła, Cele, Podatek) trafiają tam, gdzie powinny, czy zwrot do masy jest zauważony.
22. **Dźwięki – każde zdarzenie i głośność.** (Szerzej niż US.19.) Przejdź realnie przez zdarzenia: zapis operacji,
    alarm, awans, miesiąc na plus, wyłączenie dźwięku w Ustawieniach, Windows na cicho; czy nic nie gra w ciszy nocnej.
23. **Odsłuch odprawy polskim głosem.** (MO.17 / RY.4.) Jeśli Windows nie ma polskiego głosu, zainstaluj go (Ustawienia
    Windows → Czas i język → Mowa) i sprawdź jeszcze raz; zapisz, jaki głos był użyty.
24. **Otwarcie eksportu w Excelu na swoim komputerze** (wersja Excela, język, separator listy) – RE.9. Jeśli CSV ląduje
    w jednej kolumnie, zapisz ustawienie „Separator listy” (Panel sterowania → Region → Ustawienia dodatkowe).
25. ✅ (zastąpione – D113 / D116: wygląd 6a obejrzany na 24 zrzutach, odbiór maszynowy) **Wygląd i ton – zrzuty „DO OCENY”** (pliki w `C:\FI-audyt\zrzuty\`; pełny wykaz uzupełni synteza AU-11, tu stan
    na teraz):
    - Raporty i eksport: `RE.1-ctrl0.png`, `RE.1-paleta.png`, `RE.2-raporty-odprawa.png`, `RE.2-bez-alarmow.png`,
      `RE.3-panel.png`, `RE.10-debriefing-2026-10-1.png`, `RE.10-przeglad-2026-1.png`, `RE.10-przeglad-2026-2.png`,
      `RE.10-debriefing-2026-09-1.png`, `RE.10-debriefing-2025-09-1.png`, `RE.11-ukryte-debriefing.png`,
      `RE.11-ukryte-eksport.png`, `RE.13-lista.png`, `RE.14-wywiad.png`, `RE.14-przychody-mostek.png`;
    - Wywiad: `WY.28-intel-wealth.png`, `WY.28-intel-killzones-panel.png`, `WY.28-intel-range.png`,
      `WY.28-intel-course.png`, `WY.9.png`, `WY.25-F1.png`;
    - Dowództwo i rytuały: `DW.20-ekran-awansu.png`, `DW.20-ekran-1-w-animacji.png`, `RY.21-plus-pierwsze.png`,
      `RY.21-plan-*.png`;
    - Wygląd ogólny: `IN.16-*.png` (każdy ekran), `IN.17-*.png`, `IN.17-paleta.png`, `IN.17-szybki.png`;
    - Okno szybkiego wpisu i klawiatura: SW.36 – 45 klawiszy na trzy zakupy, 10 × Tab do „plan” (czy za dużo).
26. **„Czy aplikacja otwiera się z przyjemnością”** (kryterium sukcesu ze specyfikacji). Gdy raporty będą gotowe:
    przez tydzień codziennie otwórz aplikację na swoim budżecie jak zwykle i zapisz jedno zdanie (co cieszyło, co
    irytowało, co chciałeś zrobić, a nie dało się szybko). To jedyny punkt, którego nie zamknie jeden wpis – werdykt
    daje użycie.

## Podsumowanie
- Pozycji: 18 grup punktów „Kto: Ty” (20 numerów punktów, w tym RE.6 częściowo) + 8 rzeczy spoza punktów = 26 pozycji.
- Szacunek: ok. 5–6 h czynnych + DA.37 (2 dni) + DO.24 (tydzień) + kryterium przyjemności (tydzień po kilka minut).

## 3. Nowe punkty po 1.27.0 (22.12.2026)
Do sprawdzenia przy okazji sesji z sekcji „Zostaje dla Ciebie” (Windows, iPhone). Werdykt jak wyżej.

**Poprawki po odbiorze maszynowym**
1. **SY.16** – folder kopii na pendrive, pendrive wyjęty, zegar +3 dni, aplikacja w zasobniku przez noc (albo uśpienie
   23:30 → wybudzenie 02:00): w ciszy nocnej żadnego „Kopie zapasowe nie powstają”; po 5:00 (najbliższe sprawdzenie
   kopii, najpóźniej ok. 6:00) jedno. To samo „Aktualizacja czeka” przy aktualizacji pobranej w nocy.
2. **SY.24** – odinstalowanie przy włączonym „Uruchamiaj z systemem”: Menedżer zadań → Uruchamianie bez „Financial
   Intel”, folder danych bajt w bajt. Aktualizacja instalatorem (1.27.0 → następna) zostawia wpis włączony.
3. **TEL-4** – iPhone: Plan → „Rok” → następny rok – kwoty ≥ 1 000 zł całe („4 000,00”); Więcej → Nadchodzące → Plan
   spłaty, pożyczka 24 % – „24,00”; przy rozmiarze tekstu 130 % też. Podziel operację (edytor) i szybki wpis na kategorie:
   kwota i nazwa kategorii całe w pierwszym wierszu, kto płaci (i tagi, „×”) pod spodem.
4. **IN.25** – Operacje w oknie 1280 px i 1024 px: znacznik „domownik · do oddania” w jednej linii, nieucięty w pionie.
5. **RE.10** – PDF podsumowania miesiąca: w „Skąd i dokąd” nazwy węzłów całe (bez „M…”, „B…”).
6. **WY.25** – F1: hasło „Spadek od szczytu”; dymek „Analizy →” na Pulpicie bez słowa „drawdown”.
7. **MO.17** – ukryte kwoty i „Odsłuchaj”: „ponad limit o ukrytą kwotę”.
8. Zbiorcze powiadomienie na starcie (kilkanaście pozycji) kończy się „…” na całym słowie.

**Silnik (raport `docs/silnik-poprawki-raport.md`, rozdz. 7)**
9. Domownicy, „przypisuj od” ustawione: zakup Mamy 50 zł, przelew 10 zł bez wskazania, przelew 100 zł wskazujący ten
   zakup i przyszły 80 zł, potem zakup 80 zł → Mama ma oddać 20 zł, w Przychodach nic z tych przelewów; bez „przypisuj
   od” – to samo.
10. Zwroty w drodze: zakupy 100 zł i 112 zł „czekam na zwrot”, wpływy 95 zł i 105 zł jednego dnia (import w dowolnej
    kolejności) → oba „przyszedł”, bez „nie dotarło” w Nadchodzących i Powiadomieniach.
11. Podział wpływu: wypłata ICTTJ z dnia startu 1 188,12 zł, wpływ z XTB 1 200,00 zł dzień przed startem → „Pominięte
    i sprzed startu (1)”: „inna kwota”, w podpowiedzi 1 200,00 zł i dzień; to samo na iPhonie.
12. Dwie wypłaty ICTTJ po 500 zł z jednego dnia (pule Cele i Bieżące), jeden import z dwoma wpływami 500 zł → te same
    pary po „Cofnij” i na drugim komputerze.

**Synchronizacja i ustawienia (raport `docs/dryf/naprawy.md`)**
13. Ustawienia → „Uruchamiaj z systemem” zgodne z Menedżerem zadań (instalacja w folderze ze spacją); wyłączenie usuwa
    wpis; wpis wyłączony w Menedżerze zadań zostaje wyłączony po kolejnym uruchomieniu.
14. Stary ZIP z `backups\daily` otwarty w podglądzie + „Kopia teraz” – kopia powstaje bez błędu.
15. `%APPDATA%\Financial Intel\config.json` zapisany w Notatniku jako „UTF-8 z BOM” – ustawienia zostają po starcie.
16. Nowy komputer z OneDrive „pliki na żądanie”: szary baner „Pliki czekają na pobranie z OneDrive: N.” zamiast
    czerwonego „Pliki z błędami”, znika sam.
17. Zamiana kolejności dwóch reguł importu na jednym komputerze + kopia konfliktowa fi.json – karta w Synchronizacji
    pokazuje „Reguły importu”, nie „Treść identyczna”.
18. Telefon: odłączone udostępnienie folderu na OneDrive – linia synchronizacji po polsku „OneDrive odmówił dostępu…”.

**Zależności (raport `docs/zaleznosci-raport.md`)**
19. Aktualizacja z 1.26.0 do 1.27.0 – instalator i portable (pierwsza wersja na Electronie 45); autostart i zasobnik
    po aktualizacji.
20. Tryb ciemny ekranów komputera i iPhone'a (inna minifikacja CSS): przełączniki, pola, karty – bez różnic wobec 1.26.0.
21. iPhone: AltStore → My Apps → Update do 1.27.0 (zmienia się też część natywna – Capacitor 8.7.1); logowanie i kopia
    folderu zostają; uruchomienie na najstarszym iPhonie (iOS 16).

## 4. Nowe punkty po 1.28.0 (22.12.2026)
Do sprawdzenia przy okazji sesji „Zostaje dla Ciebie”. Werdykt jak wyżej.

1. **Domownicy (D138):** saldo na start Taty 200 zł, Mamy 50 zł; przelew Taty 500 zł z linią Mamy 100 zł „zaliczka na
   przyszłość”, zaznaczone saldo na start Taty → Mama dalej ma oddać 50 zł, zaliczka 100 zł, pytanie „Spłać / zostaw”.
2. **„Rozliczenia od” (D139):** zakup Mamy 50 zł, zaliczka Mamy 100 zł; „Rozliczenia od” na następny miesiąc → Ustawienia
   → Domownicy: „ma oddać 50 zł” i „zaliczka 100 zł” w dwóch polach; zmiana jednego pola nie rusza drugiego.
3. **P1 (D144), „przypisuj od”:** zakupy A i B po 100 zł; 50 zł bez wskazania; 100 zł na A i przyszły F; 100 zł bez
   wskazania; F 100 zł → ma oddać 50 zł, w Przychodach nic z tych wpłat.
4. **Saldo Gotówki (D143):** budżet uruchomiony przed 22.12 z wypłatami z bankomatu sprzed startu i pustym saldem Gotówki →
   linia na Pulpicie → „Pokaż skutek” → „Ustaw 0 zł” → „Cofnij” → „×”; po ponownym otwarciu linia nie wraca. To samo na
   iPhonie.
5. **„To nie ta para” (D146):** wypłata ICTTJ 1 188,12 zł, wpływ z XTB 1 200,00 zł sprzed startu → „Pominięte i sprzed
   startu” → „to nie ta para” → wpis do podziału; „Cofnij” przywraca parę. Folder ICTTJ bez zmian.
6. **Raty celów (D147):** fundusz awaryjny poniżej celu na początku miesiąca, cel z terminem → Plan miesiąca: „Raty celów:
   0,00 zł – na początku miesiąca nie był pełny fundusz awaryjny: … z … zł”.
7. **Wieczór po północy (D142):** godzina przypomnienia 00:30 → przychodzi 00:30 następnego dnia, raport o dniu
   poprzednim; „Dopisz” otwiera wpis z tamtą datą bez godziny; po wpisie raport zamknięty.
8. **Duplikaty (D140, D141):** ten sam wiersz z banku z „prezentem” na jednym komputerze i bez decyzji na drugim → scalenie
   zostawia prezent; różny rodzaj wpłaty domownika → grupa niezaznaczona, „inna decyzja w kopii”.
9. **iPhone:** operacja z importu usunięta na komputerze → telefon po synchronizacji → „Dodaj ze zrzutu ekranu” tego
   samego wiersza nie przywraca operacji.
10. **Folder zniknął (D148):** folder danych na pendrive, zmiana w aplikacji, pendrive wyjęty → „Otwórz inny folder…” →
    „1 niezapisana zmiana przepadnie – Otwórz mimo to / Anuluj”; „Anuluj” – zmiana zapisuje się po włożeniu pendrive'a.
11. **Synchronizacja (D148):** plik nieczytelny – wiersz szary, nie czerwony; zamiana kolejności dwóch reguł importu na
    dwóch komputerach → karta i Historia „kolejność zmieniona”, w „Scal…” zdanie o kolejności z kopii.
12. **Okno 1024 px (D149):** Operacje – klik w wiersz → edytor nad listą, sumy, okres i „Kolumny” odkryte, kwoty całe;
    Raporty – „Skąd i dokąd” z „Miesiąc” / „Budżet”, węzeł „Bilans miesiąca”.
13. **Kopie (D149):** folder kopii na pendrive, pendrive wyjęty → Ustawienia: wiek ostatniej kopii (nie „Brak kopii.”);
    ostrzeżenie od 3 dni w powiadomieniu i Ustawieniach.
14. **Ostatni dzień miesiąca:** Pulpit – „Od jutra dziennie” z kwotą i „nowy miesiąc”. **Ustawienia → Powiadomienia
    i dźwięki** bez polskiego głosu – wskazówka; pola wyboru zielone (komputer i iPhone).

## 5. Nowe punkty po 1.29.0 (24.12.2026)
„Mniej kliknięć”. Punkty 1–5 sprawdzisz tylko Ty (telefon, prawdziwy instalator), reszta – przy zwykłym używaniu.

1. **Aktualizacja Windows (O1):** następna wersja po 1.29.0 – zamknij aplikację, uruchom ponownie komputer → instaluje się sama,
   bez okien, aplikacja wraca przy zegarze; „Zaktualizowano do wersji…” znika samo.
2. **iPhone, skrót do wpisu (T2):** AltStore → Update; Więcej → Telefon → „Skrót do wpisu” → „Kopiuj”, skrót w aplikacji Skróty, przycisk na
   ekranie blokady (iOS 18), przycisk czynności albo trzy stuknięcia w tył → szybki wpis, także gdy aplikacja była zamknięta.
3. **iPhone, zrzut ekranu (T3):** „+” → „Ze zrzutu ekranu” → od razu Zdjęcia, bez pytania o dostęp; „Dodaj” na dole ekranu.
4. **iPhone, podpis (T4):** Więcej → Telefon → „Podpis AltStore” → codzienne odnawianie według instrukcji; po tygodniu termin podpisu się przesuwa.
5. **iPhone, wieczór:** dotknięcie przypomnienia otwiera szybki wpis z pustą godziną i „Przypomnij za 30 min”.
6. **„Do zrobienia” (W1):** ta sama lista na Pulpicie, na całym ekranie, w osobnym oknie i na telefonie; „Zapłacone dziś” przy opłacie
   zaległej 2 miesiące → dwie płatności, „Cofnij” cofa obie.
7. **Karta „Nowy miesiąc” (W6):** 1.–7. stycznia → kwoty, „Zatwierdź miesiąc”, bufor na Pulpicie taki jak na karcie, „Cofnij” oddaje kartę;
   na drugim komputerze po synchronizacji karty nie ma.
8. **Szybki wpis (W2):** kwota i klik w sklep → „Zapisano” z „Popraw” i „Cofnij”; trzy litery dopisują sklep, Alt+cyfra wybiera kafel.
9. **Import (W3):** plik miesiąca → krótka lista, „Importuj”; „Cofnij import” cofa całość; plik z 150 operacjami otwiera pełny podgląd.
10. **Operacje (W4):** „Do uzupełnienia” → 1 / 2 / 3 ustawia kategorię, „Ustaw też w N innych”, „Cofnij”.
11. **Salda (W8):** „Zgadza się” na Pulpicie zapisuje pokazaną kwotę, „Inna kwota” → różnica i korekta; „Cofnij”.
12. **Domownicy (A5):** „Oddał(a) … gotówką” → wpływ i zakupy spłacone; „Cofnij” oddaje dług.
13. **Ctrl+K (O3):** „PDF”, „usunięte”, „dług” → właściwe miejsce podświetlone; „ciemny” przełącza tryb od razu.
14. **Konflikt (O2):** ta sama operacja zmieniona na dwóch komputerach → pasek mówi, co jest inne; „Zaakceptuj nowszą” i „Cofnij”.
