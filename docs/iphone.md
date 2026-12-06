# Financial Intel na iPhonie

Aplikacja na iPhone'a (od 1.13.0, D92) czyta i zapisuje **ten sam folder danych na OneDrive** co Financial Intel na
Windows. Telefon jest dla folderu kolejnym komputerem („iPhone” – widać go w Synchronizacji i w Ustawieniach komputera).
Instaluje się bez App Store, przez AltStore.

## Co jest na telefonie (1.15.0)

- **Mostek** – stan okrętu, energia dziś, koperty, odprawa, Daily Bias, „skąd ta liczba?”, ostatnie operacje,
  należności, przychody, krzywa majątku. Te same liczby co na komputerze (ten sam silnik).
- **Szybki wpis** – przycisk „+ Wpis” na dole: kwota, kontrahent, kategoria, tagi, „za domownika”, wspólne finansowanie.
- **Operacje** (od 1.14.0) – lista z wyszukiwaniem, miesiącem i filtrami (konto, kategoria, oznaczenia); dotknięcie
  otwiera edytor operacji komputera na cały ekran, „+ Nowa” dodaje operację. Od 1.15.0: „Zaznacz” i zmiana zaznaczonych
  (kategoria, kto finansuje, konto, rodzaj, data – z podglądem i „Cofnij”), zapisane widoki w filtrach, „CSV” i „Excel”
  – widoczna lista do udostępniania (Pliki, AirDrop, poczta).
- **Meldunki** (od 1.14.0) – wydatki bez kategorii, łupy, możliwe duplikaty (scalanie z „Cofnij”), pary przelewów do
  połączenia, nieznane sygnały, zwroty w drodze i salda do potwierdzenia (saldo z aplikacji banku wpisujesz w
  meldunku), zaległe opłaty i meldunki Ładowni (prowadzą do niej); licznik w dolnym menu. Dokowanie – od 1.24.0, gdy
  telefon czyta folder ICTTJ (niżej); konflikty folderu – na komputerze.
- **Plan miesiąca i Radar** (menu „Więcej”, od 1.15.0 do edycji) – pensja, koperty, łupy, „pokryj z koperty…”, plan
  kampanii (przewijany w bok); pożyczki i spłaty, boje, salda kont naprzód z „Zaplanuj przelew własny”.
- **Powiadomienia** – odprawa poranna, raport wachty wieczorem i dni z radaru (opłaty, raty, boje, PIT-38) na najbliższy
  tydzień. Planowane przy każdym otwarciu aplikacji, bo iOS nie uruchamia jej w tle – otwórz ją przynajmniej raz w
  tygodniu.
- **Ładownia** (Więcej → Ładownia) – kontenery jako karty (dodanie, zmiana kwoty, archiwizacja, historia kwot, „Zapłacone”),
  linia zanurzenia, odkładki, propozycje z historii, nowe ceny i kontenery bez płatności; meldunek „Ładownia”
  rozpatrujesz w Meldunkach na telefonie. Formularze i edytor otwierają się jako arkusze z „×”.
- **Mapa gwiezdna** (Więcej → Mapa gwiezdna) – cele (dodanie, kwota, termin, rata z pensji), kolejność przyciskami ↑ ↓,
  archiwizacja z przeniesieniem pieniędzy. Scenariusz ICTTJ – ten wybrany na komputerze; od 1.24.0 telefon czytający
  folder ICTTJ sam prowadzi jego cele (nazwy, kwoty).
- **Ustawienia telefonu** (Więcej → Telefon) – synchronizacja, konto i folder, folder ICT Trade Journal (od 1.24.0),
  nazwa telefonu, ukrywanie kwot, powiadomienia.
- **Dokowanie** (od 1.24.0, Mostek i Meldunki) – wypłaty i zwroty z ICTTJ, okno dokowania jako arkusz z „×” (podział,
  Portfel XTB po 3 dniach roboczych bez pary w mBanku) – sekcja „Dokowanie z ICT Trade Journal”.

Ładownia, Mapa gwiezdna, Dowództwo, Wywiad i Ustawienia budżetu (konta, kategorie, domownicy) są na telefonie
(„Więcej”). Reszta ekranów jest na razie tylko na komputerze – telefon to mówi i proponuje powrót na Mostek: start
budżetu zostaje na komputerze (IP21). Import z mBanku, raporty, kopie zapasowe i pełna Synchronizacja także zostają na
komputerze.

## Dokowanie z ICT Trade Journal (od 1.24.0)

- **Folder ICTTJ na OneDrive** (D109): telefon szuka go sam po pierwszej synchronizacji – folder z plikiem
  `journal.json` w głównym folderze OneDrive albo poziom niżej (np. `ICT Trade Journal`, `Dokumenty/ICT Trade
  Journal`). Kilka znalezionych – wybierasz jeden; inny wpisujesz w Więcej → Telefon → **Folder ICT Trade Journal**
  („Wpisz folder…”, „Szukaj ponownie”, „Nie używaj”).
- **Tylko odczyt**: telefon pobiera z niego wypłaty i zwroty (`payouts`) i scenariusze prognozy (`forecasts`) – nic tam
  nie zapisuje (ani obecności, ani kopii konfliktu). Czyta go przy synchronizacji: co 2 minuty, gdy aplikacja jest
  otwarta, i zaraz po jej otwarciu; pobiera tylko pliki zmienione od ostatniego odczytu.
- **Dokowanie jak na komputerze**: ten sam silnik i te same liczby – panel „Dokowanie” na Mostku, meldunek „Dokowanie”,
  okno dokowania jako arkusz (podział na osłony, kadłub, cele, podatek; wypłata bez pary w mBanku po 3 dniach roboczych –
  „Zadokuj na Portfelu XTB”). Podwójne dotknięcie „Zadokuj” zapisuje raz; „Cofnij” w powiadomieniu.
- **Bez folderu ICTTJ** (nie znaleziony, „Nie używaj”): Mostek pisze „Dokowanie na komputerze”, meldunek dokowania
  czeka na komputerze. Folder chwilowo niedostępny albo usunięty – telefon dokuje z ostatniego odczytu i mówi dlaczego.
- **W tle, jak komputer w użyciu**: dni gry (zamrażanie) i cele scenariusza ICTTJ zapisuje tylko po świeżej
  synchronizacji od otwarcia aplikacji (i odczycie folderu ICTTJ, gdy budżet go używa). Telefon nie startuje gry, nie
  wybiera scenariusza i nie ocenia dni czekających na import z banku – to robi komputer. Te same dni i cele z obu
  urządzeń dają te same pliki, bez sprzecznych zapisów.

## Raz: rejestracja aplikacji w Microsoft Entra

Telefon loguje się do OneDrive aplikacją zarejestrowaną na Twoim koncie Microsoft:

1. Wejdź na portal.azure.com (konto Microsoft z OneDrive) → **Microsoft Entra ID** → **Rejestracje aplikacji** →
   **Nowa rejestracja**.
2. Nazwa: „Financial Intel iPhone”. Typy kont: **Tylko osobiste konta Microsoft**.
3. Identyfikator URI przekierowania: platforma **Klient publiczny/natywny (mobilny i klasyczny)**, adres
   `financialintel://auth`. Zarejestruj.
4. **Uprawnienia interfejsu API** → Dodaj → Microsoft Graph → **Uprawnienia delegowane**: `Files.ReadWrite`,
   `offline_access`, `User.Read`. Bez klucza tajnego (nie jest potrzebny). Aplikacja **nie potrzebuje** „Zezwalaj na
   przepływy klienta publicznego” (Uwierzytelnianie) – telefon loguje kodem autoryzacji z PKCE i przekierowaniem
   `financialintel://auth`. Włącz go tylko na czas skryptu kontrolnego na prawdziwym OneDrive (logowanie kodem urządzenia)
   i potem wyłącz – na stałe włączony tylko otwiera rejestrację na inne przepływy (kod urządzenia, hasło).
5. Skopiuj **Identyfikator aplikacji (klienta)** – to GUID, na przykład `0a1b2c3d-…`. Nie jest tajny.

Portal może odpowiedzieć, że tworzenie aplikacji poza katalogiem zostało wycofane. Wtedy załóż darmowe konto Azure:
karta służy tylko do weryfikacji, a konto tworzy katalog. Potem wróć do kroku 1.

Identyfikator wpisujesz w aplikacji przy pierwszym uruchomieniu. Możesz go też wbudować w kolejne wersje: w
repozytorium GitHub otwórz Settings → Secrets and variables → Actions → **Variables**, dodaj zmienną `FI_CLIENT_ID` z
identyfikatorem jako wartością. Następne `.ipa` będą go już miały.

## Raz: AltStore

1. Na Windows zainstaluj **iTunes** i **iCloud** ze strony Apple. Nie z Microsoft Store – AltServer potrzebuje wersji ze
   strony Apple.
2. Zainstaluj **AltServer** ze strony altstore.io i uruchom go (ikona w zasobniku).
3. Podłącz iPhone'a kablem, odblokuj go i zaufaj komputerowi. W menu AltServer wybierz **Install AltStore** → swój
   iPhone. Podaj swoje Apple ID – służy do podpisania aplikacji.
4. Na iPhonie włącz **Tryb dewelopera**: Ustawienia → Prywatność i ochrona → Tryb dewelopera. Telefon uruchomi się
   ponownie.

Darmowe Apple ID podpisuje aplikacje na **7 dni** i najwyżej 3 naraz. AltStore odnawia podpis sam, gdy AltServer działa
na komputerze w tej samej sieci Wi-Fi. Możesz też odnowić ręcznie: AltStore → My Apps → Refresh All.

## Instalacja i aktualizacje

1. Na iPhonie otwórz AltStore → **Browse** → **Sources** → **+** i dodaj źródło:

   `https://github.com/Clatir/FinancialIntel/releases/latest/download/altstore.json`

2. W źródle Financial Intel wybierz **Free** albo **Install**. AltStore pobierze `.ipa` z wydania na GitHubie i ją
   podpisze.
3. Nowe wersje pokazuje AltStore → **My Apps** → Update. Wydanie ma `.exe` dla Windows i `Financial-Intel.ipa` dla
   iPhone'a, a `SHA256SUMS.txt` zawiera sumy wszystkich plików.

Bez źródła: pobierz `Financial-Intel.ipa` z wydania na GitHubie (Safari → Pobrane) i otwórz go w AltStore (My Apps →
**+**).

## Pierwsze uruchomienie

1. **Zaloguj się do OneDrive**: wklej identyfikator aplikacji, jeśli wersja nie ma go wbudowanego, potem „Zaloguj”.
   Otworzy się strona Microsoft. Po zalogowaniu Safari zapyta, czy otworzyć Financial Intel – potwierdź.
2. **Folder danych**: domyślnie `FinancialIntel` w głównym folderze OneDrive (jak na komputerze, D62). Inny wpisz jako
   ścieżkę względem OneDrive, na przykład `Dokumenty/FinancialIntel`. Folder musi mieć `fi.json` – założony na
   komputerze.
3. **Pierwsza kopia**: telefon pobiera rekordy folderu, a pasek pokazuje, ile już ma. Bez historii wersji i kopii
   zapasowych – zostają na komputerze. Potem otwiera się Mostek.

Od tej chwili aplikacja startuje z kopii w telefonie, także bez sieci.

## Jak działa synchronizacja

- Przy otwarciu aplikacji, co 30 sekund, gdy jest otwarta, chwilę po każdej zmianie i przy przejściu do tła.
- Bez sieci wpis zapisuje się w telefonie i czeka – pasek u góry pokazuje „offline · N czeka”. Wysyła się, gdy wróci
  sieć.
- Zmiana z komputera dochodzi przy następnej synchronizacji. Wpis edytowany na telefonie w tej samej chwili nie znika:
  pyta jak na komputerze (zmiany z drugiego komputera).
- **Konflikt**: gdy plik zmienił się na OneDrive od ostatniej synchronizacji, a telefon ma swoją zmianę, OneDrive
  zachowuje wersję z komputera. Wersja z telefonu trafia obok jako kopia `…-telefon-<czas>.json`. Wybierasz na komputerze
  w **Synchronizacji** („Zachowaj tę” / „Scal…”). Nic nie przepada.
- Rekord usunięty na komputerze, a zmieniony na telefonie, **nie wraca** (D112): zmiana z telefonu trafia obok jako
  taka sama kopia, w Synchronizacji bez oryginału („Brak pliku oryginalnego”) – „Zachowaj tę wersję” przy kopii
  przywraca rekord.
- Telefon i komputer nie powinny pracować naraz (D2 / D92). Baner na komputerze pokazuje telefon w użyciu.

## Prywatność

Dane budżetu są tylko w telefonie (kopia folderu w pamięci aplikacji) i na Twoim OneDrive – jak na komputerze, bez
szyfrowania. Aplikacja łączy się wyłącznie z Microsoft: z logowaniem i z OneDrive (folder ICTTJ tylko czyta). Token
odświeżania logowania jest w pęku kluczy iOS (od 1.22.0; tylko na tym urządzeniu – nie trafia do kopii zapasowej iCloud
ani iTunes, więc po przywróceniu kopii na innym iPhonie trzeba zalogować się ponownie tym samym kontem). „Wyloguj”
w Ustawieniach telefonu usuwa z telefonu konto, kopię folderu i wybór folderu ICTTJ.

## Kłopoty

| Objaw | Co zrobić |
| --- | --- |
| „Zaloguj ponownie” na pasku | Microsoft unieważnił logowanie (zmiana hasła, 90 dni bez otwarcia). Ustawienia telefonu → Zaloguj ponownie. |
| Aplikacja nie startuje po tygodniu | Wygasł podpis AltStore – odnów w AltStore (My Apps → Refresh All) z AltServerem w tej samej sieci. |
| „Folder nie ma fi.json” | Folder nie jest folderem danych FI albo ścieżka jest inna – sprawdź ją w Ustawieniach komputera → Folder i kopie. |
| Brak powiadomień | Ustawienia iOS → Financial Intel → Powiadomienia; otwórz aplikację, żeby zaplanowała kolejny tydzień. |
| Kopie `-telefon-` w Synchronizacji | Konflikt z komputerem – wybierz wersję albo scal na komputerze. |
| „Dokowanie na komputerze” na Mostku | Telefon nie czyta folderu ICTTJ: Więcej → Telefon → Folder ICT Trade Journal → „Szukaj ponownie” albo „Wpisz folder…” (folder z `journal.json`, ścieżka od głównego folderu OneDrive). |
| „Folderu ICTTJ nie ma już na OneDrive” | Folder przeniesiony albo usunięty – telefon dokuje z ostatniego odczytu; wskaż go ponownie w Telefon → Folder ICT Trade Journal. |
