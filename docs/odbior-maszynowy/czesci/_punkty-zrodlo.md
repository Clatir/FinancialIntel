#### SY.2 Instalacja 1.15.3 na czystym Windows (E0 „Gotowe, gdy”, D50)
- **Kto:** Maszyna · **Ryzyko:** wysokie · **Stan danych:** pusty; zegar: dzień M0 (dzień roboczy), przed 20:00
- **Jak sprawdzić:** pobierz Setup 1.15.3 z GitHub Releases, sprawdź SHA-256, uruchom; menu Start; uruchom aplikację;
  Ustawienia → Aktualizacje.
- **Oczekiwany efekt:** instalacja bez błędów, „Financial Intel” w menu Start z ikoną; aplikacja startuje; „Ta wersja
  1.15.3”, „wersja zainstalowana – …”.
- **Nie przechodzi, gdy:**
  - instalator przerywa się albo aplikacja nie startuje.

#### SY.3 Pierwsze uruchomienie i kreator na świeżym Windows (D62, D64, T251, spec „Kreator startu”)
- **Kto:** Maszyna · **Ryzyko:** wysokie · **Stan danych:** pusty, Windows bez skonfigurowanego OneDrive; zegar jak SY.2
- **Jak sprawdzić:** ekran wyboru folderu; przycisk propozycji; kreator do końca na danych z instrukcji maszyny;
  w ostatnim kroku zostaw zaproponowany start z Windows; Ctrl+Alt+B.
- **Oczekiwany efekt:** „Utwórz w Dokumentach – OneDrive nie jest skonfigurowany na tym komputerze” →
  `Dokumenty\FinancialIntel`; kreator kończy się działającym budżetem; start z Windows proponowany jako włączony;
  Ctrl+Alt+B działa od razu.
- **Nie przechodzi, gdy:**
  - propozycja w nieistniejącym OneDrive;
  - kreator nie kończy się albo skrót nie działa.

#### SY.4 Aktualizacja 1.15.3 → 1.15.4 przez „Uruchom ponownie teraz” (D50, D61, D84 C6, 0.1.0)
- **Kto:** Maszyna · **Ryzyko:** wysokie · **Stan danych:** start (po SY.3); sieć; zegar: dzień M0
- **Jak sprawdzić:** sumy kontrolne folderu danych i kopia `config.json`; okno otwarte – czekaj ok. 15 s albo „Sprawdź
  teraz”; obserwuj statusy i baner; „Uruchom ponownie teraz”; sprawdź wersję, dane, skrót, autostart.
- **Oczekiwany efekt:** „Dostępna wersja 1.15.4.” → „Pobieranie wersji 1.15.4…” → „Wersja 1.15.4 pobrana i sprawdzona
  (SHA-256)…”; po restarcie 1.15.4 i baner „Zaktualizowano do wersji 1.15.4.” z „Co nowego”; przed instalacją zapis
  wszystkich zmian; pliki danych bez zmian (poza obecnością i kopią), `config.json` zachowany, skrót i autostart
  działają.
- **Nie przechodzi, gdy:**
  - aktualizacja gubi zmianę albo ustawienia komputera (K);
  - po restarcie dalej 1.15.3 bez komunikatu.

#### SY.5 Aktualizacja przy zamykaniu do zasobnika (D84 C6, T251, N98, 1.6.5)
- **Kto:** Maszyna · **Ryzyko:** wysokie · **Stan danych:** start z czekającą aktualizacją (1.15.3 zainstalowana
  ponownie albo druga instalacja – patrz raport); zegar dowolny, po SY.4
- **Jak sprawdzić:** okno w zasobniku, aktualizacja pobrana; powiadomienie; Ustawienia → Aktualizacje (opis); menu ikony
  „Uruchom ponownie i zaktualizuj” albo „Zakończ” i uruchom; wariant: zamknij Windows z czekającą aktualizacją.
- **Oczekiwany efekt:** raz powiadomienie „Aktualizacja czeka” („… zainstaluje się po „Zakończ” albo „Uruchom ponownie
  i zaktualizuj” w menu ikony przy zegarze.”), klik → Ustawienia → Aktualizacje; po „Zakończ” instalacja w tle bez okien
  instalatora, następny start 1.15.4; przy zamknięciu Windows instalacja przy następnym starcie, bez utraty danych.
- **Nie przechodzi, gdy:**
  - przy zamykaniu do zasobnika aktualizacja nigdy się nie instaluje (N98);
  - powiadomienie powtarza się.

#### SY.7 Wersja portable (spec „Technika”, D50, T191, B52, 1.5.3)
- **Kto:** Maszyna · **Ryzyko:** średnie · **Stan danych:** start (folder z SY.3); zainstalowana aplikacja zamknięta
  przez „Zakończ”; zegar dowolny
- **Jak sprawdzić:** uruchom `Financial-Intel-portable.exe` 1.15.4 z Pobranych; Ustawienia → Aktualizacje (tryb);
  „Uruchamiaj z Windows”; wyloguj i zaloguj; Menedżer zadań → Uruchamianie; wyłącz; zaloguj ponownie.
- **Oczekiwany efekt:** startuje bez instalacji i otwiera folder danych; tryb „wersja portable – nowy plik .exe
  zastępuje obecny po zamknięciu aplikacji, bez instalatora”; jeden wpis „Financial Intel (portable)”; po zalogowaniu
  tylko ikona w zasobniku; po wyłączeniu wpis znika.
- **Nie przechodzi, gdy:**
  - wpisy autostartu się mnożą albo wyłączenie nie działa (B52);
  - okno wyskakuje przy logowaniu.

#### SY.10 Zasobnik – ikona, dymek, menu (spec „Okna i zasobnik”, D46, D64, T59, T251, B88, 1.0.0, 1.6.0, 1.10.0)
- **Kto:** Maszyna · **Ryzyko:** średnie · **Stan danych:** start z wydatkami dziś; zegar: M0, 10:00–20:00
- **Jak sprawdzić:** X; odczytaj dymek pierwszego ukrycia; najedź na ikonę; prawy klik; „Szybki wpis”, „Otwórz”, „Raport
  wachty dnia”, „Dziś bez wydatków”, „Przypomnij za 30 min”, „Zakończ”; klik i dwuklik; X drugi raz.
- **Oczekiwany efekt:** dymek „Financial Intel działa w zasobniku – … Ikona przy zegarze: Otwórz / Zakończ.” tylko przy
  pierwszym ukryciu; tooltip „Financial Intel” i „Energia dziś: … zł (przydział … − dziś …)” zgodny z Mostkiem co do
  grosza (odczyt → AU-9); menu w tej kolejności; „Raport wachty dnia” otwiera Operacje z dzisiejszymi wpisami bez zmiany
  zapisanego filtra; „Dziś bez wydatków” potwierdza zapis; „Zakończ” kończy po zapisie.
- **Nie przechodzi, gdy:**
  - energia w dymku inna niż na Mostku;
  - dymek przy każdym ukryciu;
  - „Raport wachty dnia” kasuje filtr (B88).

#### SY.13 Globalny skrót nad innym oknem (spec „Szybki wpis”, D46, E4 „Gotowe, gdy”, T54)
- **Kto:** Maszyna · **Ryzyko:** wysokie · **Stan danych:** start; aplikacja w zasobniku; Notatnik na pełnym ekranie;
  zegar: 10:00–20:00
- **Jak sprawdzić:** Ctrl+Alt+B, zmierz czas; wpisz wydatek 12,50, Enter; Ctrl+Alt+B, Esc; w Notatniku AltGr+A, C, E, L,
  N, O, S, X, Z.
- **Oczekiwany efekt:** okno szybkiego wpisu w mniej niż sekundę, nad Notatnikiem, na ekranie z kursorem, bez paska
  zadań; Enter zapisuje (operacja w Operacjach, dymek zmienia energię); Esc chowa, fokus wraca do Notatnika; polskie
  znaki piszą się normalnie.
- **Nie przechodzi, gdy:**
  - okno pod Notatnikiem albo dłużej niż sekunda;
  - AltGr+litera otwiera szybki wpis.

#### SY.14 Zmiana globalnego skrótu (spec „Szybki wpis”, D46, T53, T190)
- **Kto:** Maszyna · **Ryzyko:** średnie · **Stan danych:** start; zegar dowolny
- **Jak sprawdzić:** Ustawienia → Powiadomienia i dźwięki → „Skrót globalny” → Ctrl+Shift+F9; w Notatniku Ctrl+Shift+F9
  i Ctrl+Alt+B; uruchom ponownie Windows; Backspace („brak skrótu”), F1.
- **Oczekiwany efekt:** nowy skrót działa w całym systemie, Ctrl+Alt+B już nie; po ponownym uruchomieniu zostaje; „brak
  skrótu” – nic nie rejestruje, ściągawka mówi „brak skrótu”.
- **Nie przechodzi, gdy:**
  - stary skrót dalej działa;
  - nowy ginie po ponownym uruchomieniu.

#### SW.2 Globalny skrót, jego zmiana i skrót zajęty (spec „Szybki wpis”, D46, D70, T8, T54, N37, 1.6.4)
- **Kto:** Maszyna · **Ryzyko:** wysokie · **Stan danych:** `rok`; FI w zasobniku, na wierzchu inny program; drugi
  monitor, jeśli jest
- **Jak sprawdzić:** Ctrl+Alt+B, 12,50, Enter; to samo z kursorem na drugim monitorze; menu zasobnika → „Szybki wpis”;
  Ustawienia → Powiadomienia i dźwięki → skrót Ctrl+Shift+Spacja i sprawdzić oba skróty; ustawić skrót zajęty przez
  inny program; F1 i przycisk na Mostku.
- **Oczekiwany efekt:** okno pojawia się od razu nad wszystkimi, na ekranie z kursorem, bez ikony na pasku zadań; po
  Enter znika, fokus wraca do poprzedniego programu, operacja zapisana; nowy skrót działa od razu, stary nie; skrót
  zajęty – informacja w Ustawieniach; ściągawka F1 i przycisk na Mostku pokazują bieżący skrót, ściągawka ostrzega,
  gdy się nie zarejestrował.
- **Nie przechodzi, gdy:**
  - okno jest za innym programem, na złym monitorze albo wyskakuje główne okno FI;
  - rejestracja skrótu zawodzi po cichu;
  - ściągawka dalej podaje „Ctrl Alt B” po zmianie.

#### US.25 Ukrycie kwot – prawdziwa bezczynność i blokada ekranu (F40, T260)
- **Kto:** Maszyna · **Ryzyko:** średnie · **Stan danych:** start; zegar dowolny
- **Jak sprawdzić:** „po 1 min”; nie ruszaj myszą 70 s; pokaż kwoty; Win+L i odblokuj; dymek zasobnika.
- **Oczekiwany efekt:** po minucie kwoty ukryte w oknie i dymku; po Win+L ukryte od razu po odblokowaniu (także po „do
  końca sesji”).
- **Nie przechodzi, gdy:**
  - kwoty widoczne po bezczynności albo po blokadzie.

#### SY.20 Kliknięcie powiadomienia i „Nie przeszkadzać” (T56, brak wymagania dla „Nie przeszkadzać”)
- **Kto:** Maszyna · **Ryzyko:** niskie · **Stan danych:** start; zegar: 10:00–20:00
- **Jak sprawdzić:** kliknij powiadomienie przy oknie w zasobniku i przy oknie na innym ekranie; włącz w Windows „Nie
  przeszkadzać”, wywołaj powiadomienie, wyłącz; otwórz Centrum powiadomień.
- **Oczekiwany efekt:** klik pokazuje okno na ekranie sprawy; przy „Nie przeszkadzać” bez wyskakującego okna, ale
  w Centrum powiadomień; po wyłączeniu bez zaległej lawiny.
- **Nie przechodzi, gdy:**
  - klik nie pokazuje okna;
  - przy „Nie przeszkadzać” powiadomienie przepada bez śladu albo wraca lawiną.

#### SY.17 Powiadomienia o limitach i zdarzeniach (spec „Powiadomienia”, T56, T68, F14)
- **Kto:** Maszyna · **Ryzyko:** średnie · **Stan danych:** start; folder ICTTJ maszyny; zegar: 10:00–20:00
- **Jak sprawdzić:** szybkim wpisem doprowadź energię poniżej 20 %, kopertę ponad 80 % i ponad limit, przydział dnia
  ponad limit; dopisz wypłatę w folderze ICTTJ; skopiuj CSV z mBanku do Pobranych; klikaj każde powiadomienie.
- **Oczekiwany efekt:** toasty Windows „Financial Intel”: „Energia dziś na wyczerpaniu”, „Koperta … ponad 80%”, „Koperta
  … przekroczona” (z dźwiękiem alarmu), „Przydział dnia przekroczony”, „Nowa wypłata w ICTTJ do zadokowania” (klik →
  Mostek z dokowaniem), „Nowy meldunek z mBanku” (klik → Import z plikiem); każde raz.
- **Nie przechodzi, gdy:**
  - brak toastu przy spełnionym warunku;
  - klik prowadzi na zły ekran.

#### DO.20 Powiadomienie „Nowa wypłata w ICTTJ do zadokowania” (spec „Powiadomienia”, T68)
- **Kto:** Maszyna · **Ryzyko:** średnie · **Stan danych:** rok z folderem ICTTJ w maszynie; FI w zasobniku.
- **Jak sprawdzić:** dopisz plik wpisu w folderze ICTTJ maszyny; potem trzy naraz; kliknij powiadomienie.
- **Oczekiwany efekt:** jedno powiadomienie na wpis od razu po zmianie; 3 i więcej – jedno zbiorcze; kliknięcie otwiera
  okno tej dostawy; wyłączone w Ustawieniach – nie przychodzi; po restarcie FI nie powtarza starych.
- **Nie przechodzi, gdy:** powiadomienie powtarza się albo prowadzi do innej dostawy.

#### MO.18 Odsłuch bez polskiego głosu systemu (T7, N27, 1.6.1)
- **Kto:** Maszyna · **Ryzyko:** niskie · **Stan danych:** `rok`; Windows bez pakietu mowy pl-PL
- **Jak sprawdzić:** przeczytać nagłówek Odprawy; dodać polski głos w Ustawieniach Windows; uruchomić aplikację znowu.
- **Oczekiwany efekt:** zamiast przycisku „Odsłuch: brak polskiego głosu systemu” z podpowiedzią „Ustawienia Windows →
  Czas i język → Mowa → Zarządzaj głosami → dodaj głos polski”; po dodaniu głosu przycisk „Odsłuchaj” wraca.
- **Nie przechodzi, gdy:**
  - przycisk czyta polski tekst obcym głosem;
  - brak podpowiedzi, jak dodać głos.

#### PR.6 Energia w dymku zasobnika (spec „Okna i zasobnik”, T295)
- **Kto:** Maszyna · **Ryzyko:** średnie · **Stan danych:** rok.
- **Jak sprawdzić:** najedź na ikonę w zasobniku przed pierwszym wydatkiem dnia i po nim; Ctrl+$.
- **Oczekiwany efekt:** „Energia dziś: X zł (przydział Y − dziś Z)” od pierwszego wydatku; X = Mostek; ukryte kwoty –
  dymek bez kwot.
- **Nie przechodzi, gdy:** X ≠ Mostek albo dymek nieaktualny po wpisie.
- **Odczyt liczb:** X, Y, Z.

#### SY.16 Powiadomienia dzienne i cisza nocna (spec „Powiadomienia”, D70, T56, D84 C9)
- **Kto:** Maszyna · **Ryzyko:** średnie · **Stan danych:** start z wydatkami; zegar: M0 21:00 (wieczorne), M0 23:30
  (wydatek ponad przydział), M0+1 05:01 i pierwsze otwarcie okna (odprawa)
- **Jak sprawdzić:** aplikacja w zasobniku; czekaj na 21:00, kliknij powiadomienie; o 23:30 dopisz wydatek ponad
  przydział (szybki wpis – potwierdź ciszę); rano po 5:00 otwórz okno z ikony; kliknij odprawę.
- **Oczekiwany efekt:** 21:00 „Raport wachty dnia”, klik → Operacje z dzisiejszymi wpisami; 23:30–05:00 żadnego
  powiadomienia (także z procesu głównego – wątpliwość w raporcie); odprawa przy pierwszym otwarciu po ciszy – „Energia
  dziś: … Alarmy: N.”, klik → Mostek; każde raz.
- **Nie przechodzi, gdy:**
  - powiadomienie w ciszy nocnej;
  - odprawa przed 5:00 albo dwa razy.

#### RY.17 Wieczorne – powiadomienie Windows i zasobnik (spec „Okna i zasobnik”, T59, T210, B88)
- **Kto:** Maszyna · **Ryzyko:** średnie · **Stan danych:** `rok` (zapisany widok w Operacjach)
- **Jak sprawdzić:** 21:00 z oknem w zasobniku; kliknąć powiadomienie; menu zasobnika: „Raport wachty dnia”, „Dziś bez
  wydatków”, „Przypomnij za 30 min” przy ukrytym oknie.
- **Oczekiwany efekt:** powiadomienie „Raport wachty dnia”; klik i pozycja menu otwierają Operacje z dzisiejszymi
  wpisami bez kasowania zapisanego filtra; akcje menu działają przy ukrytym oknie, odpowiedź powiadomieniem.
- **Nie przechodzi, gdy:**
  - zapisany filtr Operacji skasowany;
  - akcja z zasobnika bez skutku.

#### SW.20 Cisza nocna na prawdziwym zegarze i skutek w grze (spec „Gra”, D40, D80 f, N-PC-19, T187, 1.15.2)
- **Kto:** Maszyna · **Ryzyko:** średnie · **Stan danych:** `rok` w maszynie (próg dziennika 200,00)
- **Jak sprawdzić:** o 23:30 otworzyć szybki wpis skrótem; zapisać: (a) „Za domownika” 60,00 Ania; (b) wydatek 250,00
  z potwierdzeniem, notką i „plan”; (c) wydatek 50,00 z potwierdzeniem i notką. Przesunąć zegar o 2 dni; Dowództwo →
  dzień zakupów.
- **Oczekiwany efekt:** godzina domyślna 23:30 od razu ze znaczkiem „cisza nocna”; po zamrożeniu dnia poważne
  naruszenie „zakup w ciszy nocnej” tylko za (c); (a) – zakup domownika nie jest moim (D80 f); (b) – wpis
  w dzienniku wyjaśnia planowany wydatek (N-PC-19).
- **Nie przechodzi, gdy:**
  - (a) albo (b) daje naruszenie;
  - zakupu nocnego poniżej progu nie da się oznaczyć jako planowego, a okno tego nie mówi (UWAGA).

#### SY.11 Zasobnik – ukryte kwoty i nowy dzień (T55, T59, N99, D30)
- **Kto:** Maszyna · **Ryzyko:** średnie · **Stan danych:** start; zegar: M0 23:55 → M0+1 00:05
- **Jak sprawdzić:** Ctrl+$ w oknie, schowaj, najedź; Ctrl+$ ponownie; zostaw aplikację w zasobniku przez północ; najedź
  po 00:02.
- **Oczekiwany efekt:** „Energia dziś: ••• zł” przy ukrytych; po północy dymek z energią nowego dnia.
- **Nie przechodzi, gdy:**
  - kwota w dymku mimo ukrycia;
  - dymek z wczorajszą energią.

#### DA.16 Kopia dzienna w zasobniku i ostrzeżenie po 3 dniach (F2, T154, T249, 1.4.3, 1.6.5)
- **Kto:** Maszyna · **Ryzyko:** wysokie · **Stan danych:** start; zegar: dzień D 23:50 → D+1 00:10 z aplikacją
  w zasobniku (bez uśpienia), potem pierwszy poniedziałek, potem folder kopii odłączony i zegar +3 dni
- **Jak sprawdzić:** zostaw aplikację w zasobniku przez północ, po godzinie sprawdź `backups/daily/`; w poniedziałek
  sprawdź `backups/weekly/`; ustaw folder kopii na pendrive albo udział, odłącz, przesuń zegar o 3 dni (aplikacja
  w zasobniku), poczekaj godzinę.
- **Oczekiwany efekt:** kopia z nową datą w ciągu godziny bez otwierania okna; w nowym tygodniu ISO kopia tygodniowa; po
  3 dniach bez kopii powiadomienie „Kopie zapasowe nie powstają” najwyżej raz dziennie i w Ustawieniach ostrzeżenie „…
  starsza niż 3 dni: sprawdź folder kopii albo zrób kopię teraz.”
- **Nie przechodzi, gdy:**
  - kopia powstaje dopiero po otwarciu okna;
  - brak powiadomienia albo przychodzi co godzinę.

#### MO.4 Energia dziś na przełomie dnia i miesiąca (spec „Dzienny przydział”, D18, T28, T30)
- **Kto:** Maszyna · **Ryzyko:** wysokie · **Stan danych:** `rok` w maszynie; aplikacja otwarta przez północ; zegar
  przesuwany na ostatni dzień miesiąca 23:50, potem na 1. dzień rano
- **Jak sprawdzić:** odczyt o 23:50 ostatniego dnia; odczyt po północy bez ponownego uruchomienia; odczyt 1. dnia rano.
- **Oczekiwany efekt:** ostatniego dnia przydział = cała reszta kopert codziennych („Zostało na 1 dzień (z
  dzisiejszym)”); po północy sam zmienia się nagłówek „Odprawa – <nowy dzień>” i energia; 1. dnia energia z nowej
  pensji, nowy podstawowy przydział, w odprawie „Łupy z poprzedniego miesiąca: X – podział do 7. dnia, potem trafią
  do osłon.”
- **Nie przechodzi, gdy:**
  - po północy zostaje wczorajsza energia;
  - ostatniego dnia pojawia się „—”, błąd albo dzielenie przez zero;
  - łupy liczą się w energii nowego miesiąca bez decyzji.
- **Odczyt liczb:** energia, przydział, podstawowy, łupy – w każdym z trzech momentów.

#### DW.5 Zamrożenie dnia o północy po 24 h (spec „Ocena dnia”, T9, T76)
- **Kto:** Maszyna · **Ryzyko:** średnie · **Stan danych:** `rok`
- **Jak sprawdzić:** zegar na D+1 23:58, aplikacja otwarta (w użyciu) – odczyt „ocenione do”; po 00:00 D+2 i kilku
  minutach (T199: 3 min po otwarciu i minuta bez zmian z zewnątrz) – odczyt.
- **Oczekiwany efekt:** przed północą „ocenione do <D−1>”, po północy „ocenione do <D>”; wieczorny wpis z D+1 przed
  północą nie zmienia oceny D.
- **Nie przechodzi, gdy:**
  - D zamarza przed upływem 24 h od swojego końca albo nie zamarza po kilku minutach od północy D+2;
  - zamraża komputer tylko w zasobniku (D86 – nie powinien).

#### MO.16 Odprawa poranna przy pierwszym otwarciu dnia (spec „Rytuały”, D70, T56)
- **Kto:** Maszyna · **Ryzyko:** średnie · **Stan danych:** `rok`; aplikacja w zasobniku przez noc, ostatnio na ekranie
  Operacje
- **Jak sprawdzić:** o 4:30 otworzyć okno z zasobnika i schować; po 5:00 otworzyć znowu; drugi raz tego dnia; wariant:
  okno zostawione na ekranie przez noc – pierwszy ruch myszy po 5:00.
- **Oczekiwany efekt:** pierwsze otwarcie okna po ciszy nocnej przechodzi na Mostek z odprawą dnia; o 4:30 (w ciszy)
  bez przejścia; kolejne otwarcie tego dnia zostaje na wybranym ekranie.
- **Nie przechodzi, gdy:**
  - odprawa pojawia się w ciszy nocnej albo nie pojawia się rano;
  - każde otwarcie wymusza Mostek.

#### RY.3 Odprawa rano – prawdziwy poranek (spec „Rytuały”, T56, D86)
- **Kto:** Maszyna · **Ryzyko:** średnie · **Stan danych:** `rok`
- **Jak sprawdzić:** (a) wieczorem aplikacja w zasobniku, zegar na 7:00 następnego dnia, otworzyć z zasobnika; (b) okno
  zostawione na ekranie przez noc, rano ruch myszą; (c) start Windows o 4:30 (w ciszy), potem 5:05 otwarcie;
  (d) kliknięcie innego powiadomienia rano.
- **Oczekiwany efekt:** (a)–(c) powiadomienie Windows „Odprawa poranna” raz i okno na Mostku; (c) nic przed 5:00;
  (d) okno zostaje na ekranie tego powiadomienia.
- **Nie przechodzi, gdy:**
  - brak odprawy rano albo dwie odprawy;
  - odprawa przerywa kliknięte powiadomienie, przełączając na Mostek.

#### MO.19 Silver Bullet (spec „Smaczki ICT”, D73, T80, T214)
- **Kto:** Maszyna · **Ryzyko:** niskie · **Stan danych:** `rok`; zegar na 10:30 czasu Nowego Jorku, potem 11:05
- **Jak sprawdzić:** w obu chwilach przeczytać Odprawę.
- **Oczekiwany efekt:** o 10:30 NY nad listą ramka „Silver Bullet · 10:00–11:00 NY” z trzema zdaniami: „Energia dziś
  X.”, „Daily Bias: …”, najważniejszy alarm (albo „Bez alarmów.”); pełna lista zostaje pod ramką; o 11:05 NY ramki nie
  ma. Okno liczone w czasie Nowego Jorku (także w tygodniach, gdy zmiana czasu w USA i w Polsce się rozjeżdża).
- **Nie przechodzi, gdy:**
  - ramka jest poza oknem albo zastępuje listę;
  - okno liczy się w czasie Warszawy.

#### SA.9 Niedzielne powiadomienie o potwierdzeniu sald (spec „Powiadomienia”, 1.5.2, T185)
- **Kto:** Maszyna · **Ryzyko:** niskie · **Stan danych:** `rok`: mBank potwierdzony 8 dni przed niedzielą, Portfel XTB
  potwierdzony 2 dni przed
- **Jak sprawdzić:** przesuń zegar na niedzielę (aplikacja w zasobniku); odczytaj powiadomienie; wyłącz przełącznik w
  Ustawienia → Powiadomienia i dźwięki i przejdź do kolejnej niedzieli.
- **Oczekiwany efekt:** jedno powiadomienie w niedzielę „Potwierdzenie sald” – „Niedziela: porównaj z bankiem saldo –
  mBank (Ustawienia → Konta).”: konta niepotwierdzone od poniedziałku, bez Gotówki; po wyłączeniu – brak.
- **Nie przechodzi, gdy:**
  - powiadomienie w inny dzień albo kilka razy w niedzielę;
  - wymienia konto potwierdzone w tym tygodniu.

# Audyt 1.15.4 – punkty, część 3: silnik pieniędzy

Plan miesiąca, Ładownia, dokowanie i granica ICTTJ, Mapa gwiezdna, domownicy i pożyczki, Radar oraz przekrój liczb
między ekranami – sprawdzane w bloku C (AU-9, AU-10) z wyrocznią liczb i najwyższą starannością (D96, D97).

**Legenda pól**
- Nagłówek punktu: `PREFIKS.n Nazwa (źródło)` – źródło wymagania: spec (sekcja), D…, F…, T…, N-PC…, B…, N…, wersja.
- **Kto:** Claude – laboratorium: wydana aplikacja sterowana Playwrightem na syntetycznym folderze FI i syntetycznym
  folderze ICTTJ (może dopisywać i zmieniać pliki w swojej kopii fikstury ICTTJ, liczy sumy kontrolne), nie zmienia
  zegara (historia ułożona względem dnia wygenerowania), nie widzi powiadomień Windows (tylko zapis i `main.log`);
  Maszyna – Cowork w maszynie wirtualnej (zegar tylko do przodu, prawdziwe powiadomienia); Ty – prawdziwy folder ICTTJ,
  prawdziwa wypłata i prawdziwy mBank.
- **Ryzyko:** wysokie – pieniądze (zła kwota, zła warstwa, zapis w folderze ICTTJ); średnie – działa źle w brzegu albo
  myli; niskie – ergonomia i tekst.
- **Stan danych:** stany persony „Kapitan Testowy”: `pusty`, `start`, `rok`, `brzegi` oraz wariant `spec-dok`
  (warstwy dokładnie jak w przykładzie ze specyfikacji); nazwy kont, domowników, kontenerów, celów, pożyczek i wpisów
  ICTTJ – jak w opisie generatora (AU-2). Punkt mówi, czego potrzebuje ponad stan.
- **Jak sprawdzić / Oczekiwany efekt / Nie przechodzi, gdy:** jak w odbiorze Regulated Day. Oczekiwanie pochodzi
  z wymagań, nie z kodu; „brak wymagania” = oczekiwanie sensowne dla użytkownika.
- **Odczyt liczb:** liczby czytane z ekranu jako tekst, z datą i godziną odczytu, do `C:\FI-audyt\odczyty\` –
  porównanie z wyrocznią w AU-9 (werdykt „liczby → AU-9”).
- Oznaczenia: D – dzień odczytu; M0 – miesiąc odczytu, M-1 / M+1 – sąsiednie; „wyrocznia” – liczba z AU-9.
  Ekrany: Mostek Ctrl+1, Plan miesiąca Ctrl+4, Ładownia Ctrl+5, Mapa gwiezdna Ctrl+6, Radar Ctrl+7.

#### IM.53 Powiadomienie o zaległym imporcie (spec „Powiadomienia”, 1.0.0, 1.9.0)
- **Kto:** Maszyna · **Ryzyko:** średnie · **Stan danych:** `rok` z importem z dnia startu maszyny
- **Jak sprawdzić:** przesuwaj zegar dzień po dniu (aplikacja w zasobniku); po 4. dniu odczytaj powiadomienie;
  zaimportuj; następny dzień. Wyłącz przełącznik w Ustawienia → Powiadomienia i dźwięki.
- **Oczekiwany efekt:** powiadomienie dopiero po 3 dniach bez importu, raz dziennie, z instrukcją pobrania pliku; po
  imporcie – brak; wyłączone – brak.
- **Nie przechodzi, gdy:**
  - powiadomienie 3. dnia albo kilka razy dziennie;
  - po imporcie dalej przychodzi.

#### DM.16 Powiadomienie „Rozliczenie z domownikiem” (spec „Powiadomienia”, D80 e, T111)
- **Kto:** Maszyna · **Ryzyko:** niskie · **Stan danych:** rok; zegar maszyny: 31. dzień od najstarszego zakupu.
- **Jak sprawdzić:** czekaj na powiadomienie; kliknij; wyłącz w Ustawieniach i przesuń zegar na kolejny przypadek.
- **Oczekiwany efekt:** jedno powiadomienie na osobę i najstarszy zakup; kliknięcie prowadzi do rozliczeń; wyłączone
  – nie przychodzi.
- **Nie przechodzi, gdy:** powiadomienie codziennie dla tego samego zakupu albo z inną kwotą niż Radar.
- **Odczyt liczb:** kwota w powiadomieniu.

#### IM.37 Powiadomienie „Nowy meldunek z mBanku” (1.9.0, F14, T287)
- **Kto:** Maszyna · **Ryzyko:** niskie · **Stan danych:** `rok`; aplikacja w zasobniku; plik `L2` skopiowany do
  Pobranych
- **Jak sprawdzić:** skopiuj plik do Pobranych; poczekaj na powiadomienie Windows; kliknij je; uruchom ponownie
  aplikację.
- **Oczekiwany efekt:** jedno powiadomienie z okresem i nazwą pliku; kliknięcie otwiera Import z wczytanym plikiem; po
  ponownym uruchomieniu powiadomienie się nie powtarza.
- **Nie przechodzi, gdy:**
  - brak powiadomienia przy aplikacji w zasobniku;
  - powiadomienie co minutę albo po każdym uruchomieniu.

#### ME.9 Powiadomienie o nieznanym sygnale (1.9.0, F31, T288)
- **Kto:** Maszyna · **Ryzyko:** niskie · **Stan danych:** `rok`; plik CSV z podwójnym obciążeniem
- **Jak sprawdzić:** zaimportuj plik z dwoma obciążeniami albo wpisz zakup ponad próg marki; poczekaj na powiadomienie;
  wyłącz przełącznik w Ustawienia → Powiadomienia i dźwięki i powtórz z innym sygnałem.
- **Oczekiwany efekt:** jedno powiadomienie na nowy sygnał, nie powtarzane po restarcie; po wyłączeniu – brak.
- **Nie przechodzi, gdy:**
  - po pierwszym uruchomieniu powiadomienia dla wszystkich sygnałów z historii (zalew);
  - sygnał oznaczony „to w porządku” powiadamia ponownie.

#### RY.10 Raport wachty w niedzielę od 18:00 (spec „Powiadomienia”, D73, T83, T229)
- **Kto:** Maszyna · **Ryzyko:** średnie · **Stan danych:** `rok`
- **Jak sprawdzić:** w środę cofnąć raport o 3 tygodnie; zegar na niedzielę 17:58 → 18:01; kliknąć powiadomienie;
  potem Raporty z menu.
- **Oczekiwany efekt:** o 18:00 jedno powiadomienie „Raport wachty” („Tydzień w liczbach, killzone, koperty na
  następny tydzień i misja – Raporty.”); klik otwiera raport tego tygodnia; z menu też ten tydzień (stary wybór
  unieważniony).
- **Nie przechodzi, gdy:**
  - powiadomienie przed 18:00 albo w inny dzień;
  - z menu otwiera się tydzień sprzed 3 tygodni.

#### SY.18 Powiadomienia terminowe (spec „Powiadomienia”, D72, F1, F16, T56, T74)
- **Kto:** Maszyna · **Ryzyko:** średnie · **Stan danych:** start + kontener roczny z terminem T, miesięczny z dniem
  płatności P, pożyczka z ratą R, boja B, zakup za domownika z dnia Z, ostatni import I (daty w instrukcji maszyny);
  zegar kolejno: T−14, T−3, P+3, R+3, B−14, B−3, I+3, Z+30, każdorazowo 10:00
- **Jak sprawdzić:** po każdym przesunięciu zegara aplikacja w zasobniku, czekaj 2 min; kliknij powiadomienie.
- **Oczekiwany efekt:** „Asteroida na kursie” 14 i 3 dni przed (nazwa, kwota), „Kontener niezaładowany” 3 dni po
  terminie bez płatności, „Rata pożyczki po terminie”, „Boja na kursie” / „Termin na radarze”, „Zaległy import z mBanku”
  (z podpowiedzią pobrania pliku), „Rozliczenie z domownikiem”; klik → Ładownia, Radar, Import, Radar; każde raz.
- **Nie przechodzi, gdy:**
  - powiadomienie dzień za wcześnie albo za późno;
  - powtórka tego samego terminu.

#### LA.19 Powiadomienia Ładowni (spec „Powiadomienia”, D86, T208, T284, T285)
- **Kto:** Maszyna · **Ryzyko:** średnie · **Stan danych:** rok; zegar maszyny: 14 i 3 dni przed terminem opłaty
  okresowej, 3. dzień po terminie opłaty stałej bez płatności.
- **Jak sprawdzić:** czekaj na powiadomienia; kliknij każde.
- **Oczekiwany efekt:** asteroida 14 i 3 dni przed terminem (raz każda); „Kontener niezaładowany” 3 dni po terminie;
  nowa cena i kontener bez płatności – raz; opłata zapłacona przed terminem – bez powiadomienia; wyłączone w Ustawienia
  → Powiadomienia i dźwięki – nie przychodzą.
- **Nie przechodzi, gdy:**
  - powiadomienie o zapłaconej opłacie albo podwójne;
  - kwota albo termin inne niż w Ładowni.
- **Odczyt liczb:** kwoty i daty z powiadomień.

#### OP.43 Powiadomienie o zwrocie po terminie (1.9.0, F34, T289)
- **Kto:** Maszyna · **Ryzyko:** niskie · **Stan danych:** `rok` z oczekiwanym zwrotem, którego termin mija jutro
- **Jak sprawdzić:** przesuń zegar o 2 dni do przodu, otwórz aplikację (komputer „w użyciu”); poczekaj na powiadomienie;
  kliknij je. Wyłącz przełącznik w Ustawienia → Powiadomienia i dźwięki i powtórz następnego dnia.
- **Oczekiwany efekt:** jedno powiadomienie Windows z nazwą, kwotą i liczbą dni po terminie, nie powtarzane po ponownym
  uruchomieniu; kliknięcie prowadzi do zakupu albo Meldunków; po wyłączeniu – brak powiadomienia.
- **Nie przechodzi, gdy:**
  - powiadomienie przychodzi przed terminem albo kilka razy dziennie;
  - przy ukrytych kwotach powiadomienie pokazuje kwotę.

#### SY.22 Uśpienie i wybudzenie (F2, T154, 1.4.3)
- **Kto:** Maszyna · **Ryzyko:** wysokie · **Stan danych:** start; aplikacja w zasobniku; zegar: uśpienie M1 22:00,
  wybudzenie M1+1 08:00 (zegar przesunięty w czasie uśpienia)
- **Jak sprawdzić:** uśpij; przestaw zegar; wybudź; po 5 min sprawdź `backups/daily/`, dymek, powiadomienia; otwórz
  okno.
- **Oczekiwany efekt:** kopia dzienna z nową datą w ciągu kilku minut po wybudzeniu; dymek z energią nowego dnia;
  odprawa przy pierwszym otwarciu; bez powtórek wczorajszych powiadomień; Operacje na bieżącym miesiącu.
- **Nie przechodzi, gdy:**
  - kopia dopiero po ponownym uruchomieniu;
  - wczorajsze powiadomienia wracają.

#### RY.11 Raport wachty w ostatni dzień miesiąca (B65, CHANGELOG 1.6.1)
- **Kto:** Maszyna · **Ryzyko:** niskie · **Stan danych:** `rok`
- **Jak sprawdzić:** zegar na ostatni dzień miesiąca (najlepiej niedzielę po 18:00, np. 31.01.2027); raport wachty.
- **Oczekiwany efekt:** brak „na 1 dni”; koperty następnego tygodnia nie liczą jutra z kopert tego miesiąca (od 1.
  koperty startują od nowa).
- **Nie przechodzi, gdy:**
  - „X zł na 1 dni” z resztą koperty kończącego się miesiąca.

#### PR.11 Liczby w czasie – przełom miesiąca (spec, D11, D18, T28)
- **Kto:** Maszyna · **Ryzyko:** wysokie · **Stan danych:** rok; zegar maszyny: ostatni dzień miesiąca 23:00 →
  1. dzień → 8. dzień.
- **Jak sprawdzić:** w każdym punkcie: Mostek (warstwy, suma kont, energia, łupy), Plan miesiąca (pensja, łupy),
  Meldunki.
- **Oczekiwany efekt:** 1. dnia: pensja wypłacona, energia = pensja − raty odkładek − raty celów, „Łupy · do podziału” =
  niewydana energia, debriefing z „na plus” albo bez; 8. dnia: łupy bez decyzji w osłonach; suma warstw = salda kont
  przez cały czas.
- **Nie przechodzi, gdy:** pensja nie wypłacona 1. dnia, łupy przepadają albo suma warstw ≠ salda kont.
- **Odczyt liczb:** warstwy w trzech chwilach.

# Audyt 1.15.4 – punkty, część 4: Dowództwo, Wywiad, rytuały, Raporty i eksport

Zakres: gra (Dowództwo), analizy Wywiadu, rytuały (odprawa, Silver Bullet, raport wachty, wieczorne dopisanie,
debriefing, przegląd roczny, „Miesiąc zamknięty na plus”) oraz ekran Raporty i pliki eksportu – wydanie 1.15.4 na
komputerze (Windows); telefon poza zakresem (D97).

**Legenda pól**
- Nagłówek `PREFIKS.n Tytuł (źródła)`: spec = `docs/specyfikacja.md` (sekcja), D… / T… = `docs/decyzje.md`,
  F… / N… / B… = `docs/przeglad/`, N-PC-… = audyt 1.15.2 (D95), wersja = `CHANGELOG.md`; „brak wymagania” –
  oczekiwanie sensowne dla użytkownika. Oczekiwania pochodzą z wymagań, nie z kodu (kod – tylko nazwy i kroki).
- **Kto:** Claude – laboratorium (Playwright na wydaniu z GitHuba, syntetyczny folder, prawdziwa data, zegar bez
  zmian; czyta zapis powiadomień, otwiera pliki eksportu, nie słyszy dźwięku); Maszyna – Cowork w maszynie wirtualnej
  (zegar tylko do przodu, prawdziwe powiadomienia, zasobnik); Ty – odsłuch, dźwięki, ocena wykresów i tonu, Excel.
  Przy dwóch wykonawcach pierwszy jest główny.
- **Ryzyko:** wysokie / średnie / niskie – skutek błędu dla kapitana.
- **Stan danych:** `pusty`, `start`, `rok`, `brzegi` (persona „Kapitan Testowy”) i warianty niżej. D = dzień
  wygenerowania danych (dzień odczytu, o ile nie napisano inaczej).
- **Odczyt liczb:** liczby zapisywane z datą i godziną do `C:\FI-audyt\odczyty\` (werdykt „liczby → AU-9”).

**Warianty stanów** (wymagania dla generatora – AU-2):
- `start-0` – kreator ukończony dziś bez importu historii (same salda otwarcia, mniej niż 2 niedziele danych).
- `rok-awans` – jak `rok`, oceny dni zapisane do D−3; zamrożenie D−2 dopełnia 30 dni zgodnych z 35 (awans).
- `rok-degradacja` – jak `rok`, w miesiącu D dwa poważne naruszenia już zamrożone, trzecie w dniu D−2.
- `rok-przerwa` – jak `rok`, ostatni zamrożony dzień D−16, ostatni import i ostatni wpis z godziną sprzed D−16.
- `rok-ictj` – jak `rok` z fiksturą ICTTJ: wypłata z wpisem ICTTJ, sparowana w banku w D−3 i niezadokowana.

**Sztuczki bez zmiany zegara (Claude):** godzina wieczornego dopisania (ustawienie komputera, `config.json`) i cisza
nocna (rozkaz w folderze) ustawione względem bieżącej godziny; skrócone czekanie na pierwsze zamrożenie dni gry
(`FI_FREEZE_AFTER_OPEN_MS`, `FI_FREEZE_QUIET_MS` – T199); okno zapisu pliku podstawione przez narzędzie audytu
(pliki do `C:\FI-audyt\eksport\`).

#### RY.22 „Miesiąc na plus” na przełomie miesiąca (spec „Debriefing”, T52)
- **Kto:** Maszyna · Ty (dźwięk) · **Ryzyko:** niskie · **Stan danych:** `rok` (bieżący miesiąc na plus)
- **Jak sprawdzić:** zegar na 1. dzień następnego miesiąca po 5:00; Plan miesiąca; drugie otwarcie.
- **Oczekiwany efekt:** blok i animacja przy pierwszym spojrzeniu po końcu miesiąca, dźwięk raz; drugie otwarcie –
  blok bez dźwięku.
- **Nie przechodzi, gdy:**
  - blok przed końcem miesiąca albo brak go po nim.

#### SY.19 Powiadomienia tygodniowe, miesięczne i PIT-38 (spec „Powiadomienia”, D72, D73, T56, T185)
- **Kto:** Maszyna · **Ryzyko:** średnie · **Stan danych:** start z budżetem uruchomionym w miesiącu M (kreator w SY.3);
  zegar: pierwsza niedziela po M0 10:00 i 18:05; 1. dzień M+1 09:00; 16.04 i 27.04 następnego roku 10:00
- **Jak sprawdzić:** w każdym punkcie zegara aplikacja w zasobniku, czekaj 2 min; kliknij powiadomienie.
- **Oczekiwany efekt:** niedziela – „Potwierdzenie sald” dla każdego konta niepotwierdzonego od poniedziałku; od 18:00 –
  „Raport wachty” → Raporty; 1. dzień – „Debriefing miesiąca” → Plan miesiąca; „PIT-38 na radarze” 14 i 3 dni przed 30
  kwietnia, bez kwoty; każde raz.
- **Nie przechodzi, gdy:**
  - debriefing w pierwszym miesiącu budżetu;
  - PIT-38 z kwotą.

#### PM.14 Pierwszy i ostatni dzień miesiąca, miesiące 28–31 dni (T30, spec „Miesiąc budżetu”)
- **Kto:** Maszyna · **Ryzyko:** średnie · **Stan danych:** rok, zegar maszyny: 28.02, 1.03, 30.04, 31.05, 1.06.
- **Jak sprawdzić:** w każdym z dni – Plan miesiąca → „Dzienny przydział” i Mostek → „Energia dziś”.
- **Oczekiwany efekt:** ostatni dzień: „Dni do końca miesiąca (z dziś)” = 1, przydział = cała reszta kopert
  codziennych; 1. dzień: nowe koperty, wydane 0, przydział = (koperty + łupy) / liczba dni miesiąca; luty: podstawowy
  przydział = koperty / 28 (w roku przestępnym 29).
- **Nie przechodzi, gdy:**
  - ostatni dzień ma 0 dni albo dzieli przez 2;
  - 1. dzień niesie przekroczenie z poprzedniego miesiąca;
  - podstawowy przydział liczy 30 dni dla każdego miesiąca.
- **Odczyt liczb:** przydział, energia dziś, dni do końca w każdym dniu.

#### PM.19 Łupy bez decyzji – do osłon po 7 dniach (D18, T28, T52, T211)
- **Kto:** Maszyna · **Ryzyko:** wysokie · **Stan danych:** rok, zegar maszyny: 7. dzień miesiąca 23:50 → 8. dzień.
- **Jak sprawdzić:** 7. dnia: Plan miesiąca → M-1 → „Podział łupów”, Meldunki, osłony na Mostku; 8. dnia – to samo.
- **Oczekiwany efekt:** 7. dnia decyzja wciąż możliwa, Meldunki mają „łupy do podziału”; 8. dnia „Łupy X bez decyzji do
  07.MM – trafiły do osłon.”, osłony + X, meldunek znika. W stanie `rok` (Claude) miesiące M-2 i starsze bez decyzji
  mają ten sam tekst, a ich łupy są w osłonach.
- **Nie przechodzi, gdy:**
  - łupy przepadają albo trafiają gdzie indziej niż do osłon;
  - przejście następuje 7. dnia albo dopiero 9.
- **Odczyt liczb:** X, osłony 7. i 8. dnia.

#### PM.30 Powiadomienia energii i kopert (spec „Powiadomienia”, T216)
- **Kto:** Maszyna · **Ryzyko:** średnie · **Stan danych:** rok, powiadomienia włączone.
- **Jak sprawdzić:** szybkim wpisem: wydatek, po którym energia dziś < 20 % przydziału; wydatek koperty planowej ponad
  80 %, potem ponad 100 %; wydatek codzienny ponad energię dziś; wydatek koperty codziennej ponad jej podział.
- **Oczekiwany efekt:** powiadomienia „energia dziś poniżej 20 %”, „koperta powyżej 80 %”, „przekroczenie przydziału
  albo koperty”, każde raz; koperta codzienna ponad podział – łagodne, bez dźwięku alarmu („liczy się pula dzienna”);
  wyłączone w Ustawieniach – nie przychodzą.
- **Nie przechodzi, gdy:**
  - powiadomienie przychodzi kilka razy na to samo zdarzenie albo wcale;
  - kwota w powiadomieniu ≠ kwota na ekranie.
- **Odczyt liczb:** kwoty z powiadomień i z ekranu.

#### RY.25 Przegląd roczny w styczniu (spec „Rytuały”, D73)
- **Kto:** Maszyna · **Ryzyko:** niskie · **Stan danych:** `rok`
- **Jak sprawdzić:** zegar na 2.01.2027; Raporty → „Przegląd roczny”; zapis powiadomień stycznia.
- **Oczekiwany efekt:** domyślnie rok 2026; wcześniejsze lata do wyboru; odnotować, czy jest przypomnienie (spec
  „w styczniu” – bez powiadomienia w tabeli powiadomień).
- **Nie przechodzi, gdy:**
  - w styczniu domyślnie bieżący, prawie pusty rok.

#### RA.9 PIT-38 od 1 lutego, przypomnienia 14 i 3 dni (spec, D72, T74)
- **Kto:** Maszyna · **Ryzyko:** średnie · **Stan danych:** rok; zegar maszyny: 31.01 → 1.02, 16.04, 27.04, 1.05.
- **Jak sprawdzić:** Radar (oś, panel „PIT-38”) i odprawa w każdym z dni; powiadomienia.
- **Oczekiwany efekt:** od 1.02 pozycja „termin” 30.04 na osi, kwota „—”, panel „Termin: 30 kwietnia RRRR (za
  RRRR−1)”; powiadomienia 16.04 i 27.04 bez kwoty; 1.05 – po terminie znika (następny rok).
- **Nie przechodzi, gdy:** pozycja przed 1.02 albo powiadomienie z kwotą.

#### RY.7 Silver Bullet przy różnej zmianie czasu PL / USA (D73, T80)
- **Kto:** Maszyna · **Ryzyko:** niskie · **Stan danych:** `rok`
- **Jak sprawdzić:** zegar na dzień między ostatnią niedzielą października a pierwszą niedzielą listopada (albo między
  drugą a ostatnią niedzielą marca), 15:05 i 16:05 czasu polskiego.
- **Oczekiwany efekt:** blok o 15:05 (10:05 NY), nie o 16:05.
- **Nie przechodzi, gdy:**
  - okno liczone stałym przesunięciem 6 h.

#### SY.12 Start z Windows ukryty w zasobniku (D46, D64, T191, T251, B119, E0)
- **Kto:** Maszyna · **Ryzyko:** wysokie · **Stan danych:** start (po SY.4); zegar dowolny
- **Jak sprawdzić:** „Uruchamiaj z Windows (ukryta w zasobniku)” włączone; okno zmaksymalizowane; uruchom ponownie
  Windows; Menedżer zadań → Uruchamianie; otwórz z ikony; wyłącz i uruchom ponownie Windows.
- **Oczekiwany efekt:** po zalogowaniu tylko ikona, bez okna; jeden wpis „Financial Intel”; okno otwiera się
  zmaksymalizowane; kopia dzienna i dymek działają bez otwierania; po wyłączeniu brak wpisu i brak startu.
- **Nie przechodzi, gdy:**
  - okno pokazuje się przy logowaniu;
  - przełącznik nie wyłącza startu.

#### SY.23 Zamknięcie Windows z otwartą aplikacją i zmianą (brak wymagania; T142, T301)
- **Kto:** Maszyna · **Ryzyko:** wysokie · **Stan danych:** start; zegar dowolny
- **Jak sprawdzić:** wpisz kwotę w edytorze bez wyjścia z pola; Start → Zamknij system; uruchom i sprawdź operację.
- **Oczekiwany efekt:** Windows się wyłącza (FI nie blokuje go długo albo pyta z przyczyną); po starcie zmiana zapisana.
- **Nie przechodzi, gdy:**
  - zmiana przepada bez pytania (K);
  - FI blokuje wyłączenie bez wyjaśnienia.

#### SY.24 Odinstalowanie bez utraty danych (plan audytu AU-3, brak wymagania)
- **Kto:** Maszyna · **Ryzyko:** wysokie · **Stan danych:** start; ostatni krok maszyny; sumy kontrolne folderu danych
  i kopii
- **Jak sprawdzić:** Ustawienia Windows → Aplikacje → Financial Intel → Odinstaluj; sprawdź folder danych, kopie, menu
  Start i autostart; zainstaluj 1.15.4 ponownie i uruchom.
- **Oczekiwany efekt:** folder danych i kopie bajt w bajt bez zmian; skrót w menu Start i wpis autostartu usunięte; po
  ponownej instalacji aplikacja otwiera zapamiętany folder albo pozwala go wskazać („Otwórz istniejące”), dane pełne.
- **Nie przechodzi, gdy:**
  - deinstalator usuwa albo zmienia dane (K);
  - zostaje martwy wpis autostartu.

#### KR.33 Kreator na prawdziwym pliku z mBanku (spec „Kreator startu”, kryteria sukcesu)
- **Kto:** Ty · **Ryzyko:** średnie · **Stan danych:** nowy, pusty folder testowy (nie Twój budżet) i Twój CSV
- **Jak sprawdzić:** przejść kreator jak przy pierwszym uruchomieniu, z prawdziwym plikiem; nie na prawdziwym folderze.
- **Oczekiwany efekt:** DO OCENY – propozycje pensji, kopert i ładowni wyglądają wiarygodnie; kroki są zrozumiałe bez
  dokumentacji; całość zajmuje rozsądny czas. Zapisz, gdzie się zawahałeś.
- **Nie przechodzi, gdy:**
  - propozycje są oderwane od Twoich wydatków albo stałe opłaty z historii nie są rozpoznane;
  - któregoś kroku nie rozumiesz bez pytania.

#### IM.56 Prawdziwy plik z mBanku (D27, D68, T104)
- **Kto:** Ty · **Ryzyko:** wysokie · **Stan danych:** kopia stanu `start` w laboratorium (nie Twój folder); Twoje pliki
  „lista operacji” i „historia rachunku” z ostatnich 2 tygodni
- **Jak sprawdzić:** wczytaj oba pliki w aplikacji audytowej (nie importuj do swojego folderu); porównaj z bankiem.
- **Oczekiwany efekt:** polskie znaki poprawne; liczba operacji i okres jak w mBanku; saldo z historii rachunku zgodne z
  aplikacją banku; tematy trafne – DO OCENY: ile do decyzji, ile podpowiedzi mBanku nietrafnych.
- **Nie przechodzi, gdy:**
  - plik nie wczytuje się albo część wierszy pominięta bez powodu;
  - nazwy sklepów rozbite na wiele grup jak przed 1.2.3.

#### DO.24 Prawdziwa wypłata i prawdziwy folder ICTTJ (spec „Granica z ICTTJ”, D55, D56, D60)
- **Kto:** Ty · **Ryzyko:** wysokie · **Stan danych:** Twój folder FI i Twój folder ICTTJ.
- **Jak sprawdzić:** przed wypłatą zapisz listę plików `payouts/` i daty modyfikacji (Eksplorator, „Data
  modyfikacji”); wpisz wypłatę w ICTTJ przy otwartym FI; po imporcie mBanku zadokuj; „Otwórz ICTTJ” z menu bocznego;
  po tygodniu porównaj listę plików i daty.
- **Oczekiwany efekt:** FI pokazuje wypłatę i powiadomienie; para z mBankiem (albo Portfel XTB po 3 dniach roboczych);
  podział zgodny z oczekiwaniem; ICTTJ uruchamia się; w folderze ICTTJ nic nie przybyło ani nie zmieniło daty poza
  Twoimi wpisami w ICTTJ.
- **Nie przechodzi, gdy:** w folderze ICTTJ pojawia się plik FI albo zmienia się data pliku, którego nie ruszałeś.
- **Odczyt liczb:** kwota wypłaty, podział, warstwy przed i po.

#### DA.6 Folder „tylko online” w OneDrive (D82, T123, 1.4.1)
- **Kto:** Ty · **Ryzyko:** średnie · **Stan danych:** rok (syntetyczny) w OneDrive na drugim komputerze, „Zwolnij
  miejsce” na folderze
- **Jak sprawdzić:** na drugim komputerze otwórz folder w FI („Otwórz istniejące” albo Ustawienia → „Otwórz inny
  folder…”); obserwuj postęp; po otwarciu porównaj Mostek z pierwszym komputerem.
- **Oczekiwany efekt:** licznik plików rośnie bez minutowych przestojów, pojawia się podpowiedź „Zawsze zachowuj na tym
  urządzeniu”, folder otwiera się w rozsądnym czasie; liczby Mostka takie same jak na pierwszym komputerze.
- **Nie przechodzi, gdy:**
  - okno „wisi” ponad minutę bez zmiany licznika;
  - po otwarciu brak części danych albo inne liczby.

#### DA.37 Dwa prawdziwe komputery z OneDrive (D2, D86, F21)
- **Kto:** Ty · **Ryzyko:** wysokie · **Stan danych:** dwa-komputery – syntetyczny folder skopiowany do OneDrive (nie
  Twój)
- **Jak sprawdzić:** komputer A: dodaj operacje, schowaj do zasobnika; po synchronizacji pracuj na B; po kilku godzinach
  wróć na A; zostaw oba w zasobniku na noc i rano otwórz jeden.
- **Oczekiwany efekt:** zmiany docierają w obie strony; brak banera, gdy drugi jest tylko w zasobniku; brak kopii
  konfliktu bez równoczesnej edycji; powiadomienia tylko na komputerze, przy którym siedzisz; kopia dzienna na obu.
- **Nie przechodzi, gdy:**
  - kopie `-KOMPUTER` bez powodu (np. pliki gry, obecność);
  - podwójne powiadomienia;
  - utracona zmiana.

#### IN.12 Drugi monitor (D45, T193, B54)
- **Kto:** Ty · **Ryzyko:** niskie · **Stan danych:** rok
- **Jak sprawdzić:** panel odłączony na drugim monitorze przez noc (aplikacja w zasobniku); rano odczytaj; przenieś okno
  główne na drugi monitor, zakończ, odłącz monitor, uruchom.
- **Oczekiwany efekt:** panel odłączony pokazuje dane nowego dnia; okno zapamiętane na odłączonym monitorze otwiera się
  na ekranie (wyśrodkowane, nie większe niż ekran).
- **Nie przechodzi, gdy:**
  - okno poza ekranem;
  - panel pokazuje wczorajsze liczby.

#### US.19 Dźwięki – odsłuch (spec „Dźwięki”, D42, D70)
- **Kto:** Ty · **Ryzyko:** niskie · **Stan danych:** start
- **Jak sprawdzić:** „▶” przy każdym zdarzeniu na 30 % i 100 %; zapis operacji, alarm (przekroczenie); wyłączone
  zdarzenie.
- **Oczekiwany efekt:** każdy dźwięk słychać, różnią się, 30 % jest ciche, 100 % nie drażni; wyłączone milczy; DO
  OCENY – czy pasują do aplikacji.
- **Nie przechodzi, gdy:**
  - dźwięk mimo wyłączenia; trzaski, za głośno przy 30 %.

#### MO.17 „Odsłuchaj” – odprawa polskim głosem (spec „Rytuały”, D49, T7, N27, 1.6.1)
- **Kto:** Ty · **Ryzyko:** niskie · **Stan danych:** `rok` i `brzegi` (energia przekroczona); Windows z polskim głosem
- **Jak sprawdzić:** „Odsłuchaj” w Odprawie; potem z ukrytymi kwotami (Ctrl+$).
- **Oczekiwany efekt:** polski głos czyta „Odprawa, <dzień>.”, energię ze złotymi i groszami, przy przekroczeniu
  „Energia na dziś przekroczona o …”, Daily Bias, pozycje odprawy albo „Bez alarmów.”; przy ukrytych kwotach „kwota
  ukryta” zamiast liczb. DO OCENY: zrozumiałość i tempo.
- **Nie przechodzi, gdy:**
  - przy przekroczeniu słychać „0 złotych”;
  - głos jest obcy albo czyta kwoty mimo ukrycia.

#### RY.4 Odsłuch odprawy polskim głosem (spec „Rytuały”, D49, T7, T55, N27)
- **Kto:** Ty · **Ryzyko:** niskie · **Stan danych:** `rok`, `brzegi` (energia ujemna)
- **Jak sprawdzić:** „Odsłuchaj” na Mostku (i w odłączonym panelu Odprawy): zwykły dzień; dzień przekroczony; kwoty
  ukryte (Ctrl+$).
- **Oczekiwany efekt:** głos polski czyta datę, energię („Energia na dziś: X złotych” albo „przekroczona o …”), Daily
  Bias, pozycje; przy ukrytych kwotach bez kwot („kwota ukryta”); tempo i wymowa zrozumiałe; nic automatycznie.
- **Nie przechodzi, gdy:**
  - ujemna energia czytana jako „0 złotych”;
  - przy ukrytych kwotach słychać kwotę.

#### DW.20 Ekran awansu – animacja, raz na komputer (spec „Seria, misje…”, D35, D42, T80)
- **Kto:** Claude (obraz) · Ty (dźwięk) · **Ryzyko:** średnie · **Stan danych:** `rok-awans`; Maszyna – awans w
  zwykłym dniu po zmianie zegara
- **Jak sprawdzić:** otworzyć folder, poczekać na zamrożenie D−2; zrzut ekranu; Enter; zamknąć i otworzyć aplikację
  ponownie; drugi raz z „Dowództwo” zamiast Enter.
- **Oczekiwany efekt:** okno „Awans: <stopień>” z insygnią, „Stopień od DD.MM.RRRR – dni zgodne z rozkazami
  i wykonane misje.”, przyciski „Do dzieła” i „Dowództwo”, krótka animacja (bez efekciarstwa); Esc / Enter zamyka;
  po ponownym uruchomieniu nie wraca; „Dowództwo” prowadzi do Dowództwa; dźwięk awansu (Ty).
- **Nie przechodzi, gdy:**
  - ekran nie pojawia się albo pojawia się drugi raz po restarcie;
  - animacja długa, migająca, z gradientem albo cieniem (ICTTJ);
  - brak wpisu „Awans: …” w dzienniku.

#### RY.21 „Miesiąc zamknięty na plus” (spec „Debriefing”, „Seria…”, D39, D42, T52, T178, N6)
- **Kto:** Claude (tekst, animacja) · Ty (dźwięk) · **Ryzyko:** średnie · **Stan danych:** `rok` (miesiąc na plus;
  na minusie z energią wyczerpaną; miesiąc z kosztami ≤ pensji, ale energią wyczerpaną przez raty odkładek)
- **Jak sprawdzić:** Plan miesiąca → debriefing każdego z tych miesięcy; zrzut; restart i ponowne otwarcie.
- **Oczekiwany efekt:** na plus – wyróżniony blok „Miesiąc zamknięty na plus” z rachunkiem energii i krótką animacją,
  dźwięk raz na komputer; na minusie – „Energia wyczerpana: X ponad energię miesiąca Y poszło z osłon.”; trzeci
  przypadek – według rozstrzygnięcia wątpliwości (spec: koszty ≤ pensja; T178: wynik energii ≥ 0) – odnotować.
- **Nie przechodzi, gdy:**
  - fanfara przy alarmie „energia wyczerpana”;
  - dźwięk przy każdym otwarciu;
  - wynik różny w Planie miesiąca, Raportach i eksporcie „Miesiące”.
- **Odczyt liczb:** energia miesiąca, wydane z energii, wynik.

#### RE.6 CSV – znaki specjalne i formuły (T84)
- **Kto:** Claude (bajty) · Ty (Excel) · **Ryzyko:** średnie · **Stan danych:** `rok` (notatka ze średnikiem,
  cudzysłowem i nową linią; kontrahent „=SUMA(A1)”, „+48 600…”, „-rabat”, „@firma”; „Zażółć gęślą jaźń”)
- **Jak sprawdzić:** odczyt wierszy w pliku; otwarcie w Excelu (Ty).
- **Oczekiwany efekt:** pola z `;`, `"` i nową linią w cudzysłowie (cudzysłów podwojony); tekst zaczynający się jak
  formuła z apostrofem – Excel pokazuje tekst, nie liczy; polskie litery poprawne.
- **Nie przechodzi, gdy:**
  - wiersz rozjeżdża się na kolumny;
  - Excel wykonuje formułę.

#### RE.9 Excel w Excelu (D29, T84)
- **Kto:** Ty · **Ryzyko:** niskie · **Stan danych:** `rok`
- **Jak sprawdzić:** otworzyć XLSX i oba CSV w Excelu (dwuklik); zsumować kolumnę kwot; posortować po dacie.
- **Oczekiwany efekt:** otwiera się bez ostrzeżeń i naprawy; kolumny czytelnej szerokości; kwoty i daty rozpoznane
  (suma i sortowanie działają); polskie znaki; DO OCENY – wygoda.
- **Nie przechodzi, gdy:**
  - Excel naprawia plik albo CSV ląduje w jednej kolumnie.

#### RE.10 PDF debriefingu i przeglądu rocznego (spec „Eksport”, D29, T84, T254)
- **Kto:** Claude · Ty (wygląd wydruku) · **Ryzyko:** średnie · **Stan danych:** `rok`
- **Jak sprawdzić:** Debriefing → „PDF”, Przegląd roczny → „PDF”; tekst z PDF (pdftotext); zrzut strony.
- **Oczekiwany efekt:** nazwy „debriefing_RRRR-MM.pdf”, „przeglad_RRRR.pdf”; tytuł, podtytuł „Financial Intel ·
  DD.MM.RRRR”, te same sekcje i liczby co ekran; FVG ze znakiem „+”; polskie litery; tabela nie ucięta na granicy
  strony; bez skryptów i treści z sieci.
- **Nie przechodzi, gdy:**
  - liczba różna od ekranu;
  - polskie litery jako kwadraty;
  - tabela ucięta.
- **Odczyt liczb:** liczby sekcji „Wynik wobec planu” i „Rok w liczbach” z PDF.

#### WY.4 Drawdown od szczytu (spec „Wywiad i raporty”, D48, T81)
- **Kto:** Claude · Ty (czytelność) · **Ryzyko:** średnie · **Stan danych:** `rok` (spadek po szczycie i odbicie)
- **Jak sprawdzić:** dolna część wykresu i „Największy drawdown”.
- **Oczekiwany efekt:** drawdown = szczyt do daty − wartość, od pierwszego punktu; największy zgodny z wyrocznią; nowy
  szczyt zeruje drawdown.
- **Nie przechodzi, gdy:**
  - drawdown liczony od szczytu z przyszłości albo ujemny;
  - wartość różna od wyroczni.
- **Odczyt liczb:** szczyt, największy drawdown, data dołka.

#### WY.9 Killzones – dzień tygodnia × godzina, tylko wpisy z godziną (spec „Wywiad i raporty”, D48, T82)
- **Kto:** Claude · Ty (czytelność mapy) · **Ryzyko:** średnie · **Stan danych:** `rok` (zakupy z godziną skupione
  w pt 18–19; import bez godzin; zwrot z godziną; zakup za domownika z godziną); `start` (same importy)
- **Jak sprawdzić:** panel „Killzones wydatków”: wartości pól (dymki), „Zakupy z godziną: N, bez godziny: M”,
  obwiedzione pole.
- **Oczekiwany efekt:** pole = koszty zakupów z godziną w tym dniu i godzinie (okres analiz); import tylko w liczniku
  „bez godziny”; najjaśniejsze pole (z obwódką) = największe koszty; zakup za domownika nie jest moim kosztem; bez
  wpisów z godziną – „Brak zakupów z godziną w tym okresie – …”.
- **Nie przechodzi, gdy:**
  - wpis z importu trafia do pola (np. 00:00);
  - killzone różna od wyroczni.
- **Odczyt liczb:** N, M, killzone (dzień, godzina, kwota), 3 inne pola.

#### WY.25 Terminy ICT zrozumiałe na ekranie (D33, D39, plan audytu oś 7; brak wymagania wprost)
- **Kto:** Claude (teksty) · Ty (ocena) · **Ryzyko:** niskie · **Stan danych:** `rok`
- **Jak sprawdzić:** dla Daily Bias, BOS, CHoCH, drawdown, FVG, Killzone, Order Block, Silver Bullet, Judas Swing,
  Turtle Soup, Liquidity sweep, Premium / Discount, Equilibrium, DOL – szukać objaśnienia (tekst pod panelem, dymek,
  słowniczek F1).
- **Oczekiwany efekt:** każdy termin ma po polsku jedno zdanie „co to znaczy dla moich pieniędzy”; terminy ICT po
  angielsku, reszta po polsku; bez żargonu deweloperskiego w dymkach (np. „Daily Bias (spec, Wywiad)”).
- **Nie przechodzi, gdy:**
  - termin bez żadnego objaśnienia (UWAGA);
  - dymek odsyła do specyfikacji albo decyzji zamiast objaśniać.

#### WY.28 Wykresy Wywiadu – czytelność (D33, plan audytu oś 9)
- **Kto:** Ty · **Ryzyko:** niskie · **Stan danych:** `rok`
- **Jak sprawdzić:** zrzuty krzywej majątku, Killzones, prognozy i kursu (Claude robi zrzuty).
- **Oczekiwany efekt:** czytelne bez instrukcji, wygląd ICTTJ (jeden akcent, zieleń / czerwień tylko dla kwot, bez
  gradientów i cieni); DO OCENY.
- **Nie przechodzi, gdy:**
  - wykres nieczytelny albo mylący (oceniasz Ty).

#### IN.25 Wygląd wobec ICTTJ i ton – ocena (D33, D34, spec „Kryteria sukcesu”)
- **Kto:** Ty · **Ryzyko:** niskie · **Stan danych:** rok; zrzuty z `C:\FI-audyt\zrzuty\` i ICTTJ obok
- **Jak sprawdzić:** porównaj Mostek, Operacje, Ustawienia, paletę i panele z ICTTJ; wieczorem przy zwykłym i wyższym
  kontraście.
- **Oczekiwany efekt:** ta sama rodzina wizualna (kolory, fonty, panele z nagłówkiem, paleta), menu boczne jako jedyna
  świadoma różnica (D44); czytelne wieczorem; „otwiera się z przyjemnością” – DO OCENY.
- **Nie przechodzi, gdy:**
  - DO OCENY.

