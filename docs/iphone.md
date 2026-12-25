# Financial Intel na iPhonie

Aplikacja na iPhone'a (od 1.13.0, D92) czyta i zapisuje **ten sam folder danych na OneDrive** co Financial Intel na
Windows. Telefon jest dla folderu kolejnym komputerem („iPhone” – widać go w Synchronizacji i w Ustawieniach komputera).
Instaluje się bez App Store, przez AltStore.

## Co jest na telefonie (1.29.0)

Na dole: **Pulpit**, **Operacje**, **Plan**, **Cele** i **Więcej**. „+” w prawym górnym rogu otwiera szybki wpis nad
każdym ekranem.

- **Pulpit** – kwota na dziś („skąd ta liczba?”), koperty, „Do zrobienia”, stan budżetu, ostatnie operacje, konta,
  rozliczenia z domownikami, przychody i krzywa majątku. Te same liczby co na komputerze (ten sam silnik).
- **Szybki wpis** („+”) – kwota, sklep, kategoria, konto, dzień, tagi, „za domownika”, wspólne finansowanie. Otwiera go
  też wieczorne przypomnienie i skrót (niżej). W pasku wpisu jest „Ze zrzutu ekranu”.
- **Operacje** – lista z wyszukiwaniem, miesiącem i filtrami; dotknięcie otwiera operację na cały ekran, „+ Nowa” dodaje
  nową. „Zaznacz” zmienia kilka operacji naraz (z podglądem i „Cofnij”); „CSV” i „Excel” udostępniają widoczną listę
  (Pliki, AirDrop, poczta).
- **Plan** (Plan miesiąca) – pensja, koperty, nadwyżka miesiąca, „Pokryj z koperty…”, plan roku (przewijany w bok).
- **Cele** – dodanie, kwota, termin, rata z pensji, kolejność przyciskami ↑ ↓, archiwizacja z przeniesieniem pieniędzy.
  Scenariusz ICTTJ – ten wybrany na komputerze; telefon, który czyta folder ICTTJ, sam prowadzi jego cele.
- **Stałe koszty** (Więcej) – stałe opłaty (dodanie, zmiana kwoty, archiwizacja, historia kwot, „Zapłacone”), limit
  stałych kosztów, odkładki, propozycje z historii. Formularze otwierają się jako arkusze z „×”.
- **Nadchodzące** (Więcej) – 90 dni naprzód, pożyczki i spłaty, pozycje planowane, salda kont z „Zaplanuj przelew
  własny”.
- **Analizy** (Więcej) – krzywa majątku, wydatki, prognozy.
- **Do zrobienia** (Więcej; licznik na „Więcej”) – ta sama lista spraw co na Pulpicie i na komputerze, z tymi samymi
  przyciskami w wierszu i „Cofnij”: zaległe opłaty, wydatki bez kategorii, nadwyżka miesiąca, możliwe duplikaty, przelewy
  między kontami, nietypowe operacje, zwroty w drodze, salda kont i – gdy telefon czyta folder ICTTJ – podział wpływu.
  Konflikty folderu rozstrzygasz na komputerze.
- **Dodaj ze zrzutu ekranu** (Więcej albo „+”) – sekcja niżej.
- **Ustawienia** (Więcej) – nazwa, konta, kategorie, rezerwy i limity, domownicy.
- **Telefon** (Więcej) – synchronizacja, konto i folder, folder ICT Trade Journal, nazwa telefonu, ukrywanie kwot, rozmiar
  tekstu, powiadomienia, skrót do wpisu i podpis AltStore.

Tylko na komputerze: start budżetu, import z mBanku, raporty, kopie zapasowe i pełna Synchronizacja. Telefon mówi o tym
i proponuje powrót na Pulpit.

**Powiadomienia iOS:** poranne podsumowanie dnia, wieczorne dopisanie i dni z Nadchodzących (opłaty, raty, pozycje
planowane, PIT-38) na najbliższy tydzień. Są planowane przy każdym otwarciu aplikacji, bo iOS nie uruchamia jej w tle –
otwórz ją przynajmniej raz w tygodniu. Dotknięcie wieczornego przypomnienia otwiera od razu szybki wpis na ten dzień, z
pustą godziną; „Przypomnij za 30 min” jest wtedy u góry wpisu.

## Raz: skrót do wpisu (od 1.29.0)

Przycisk na ekranie blokady, przycisk czynności albo trzy stuknięcia w tył telefonu otwierają od razu szybki wpis. Te
same kroki są w aplikacji: Więcej → Telefon → **Skrót do wpisu**, z przyciskiem „Kopiuj” przy adresie.

Adres: `financialintel://wpis`

Skrót tylko otwiera wpis – sam niczego nie zapisuje. Zablokowany telefon najpierw poprosi o odblokowanie.

1. **Najpierw skrót** (raz). Skróty → „+” w prawym górnym rogu → „Dodaj czynność” → wyszukaj „Otwórz adresy URL” →
   wklej adres → nazwij skrót, na przykład „Szybki wpis” → „Gotowe”.
2. **Ekran blokady** (iOS 18 i nowszy). Przytrzymaj ekran blokady → „Dostosuj” → ekran blokady. Na dole usuń minusem jeden z
   dwóch przycisków, na przykład latarkę, i dotknij plusa w jego miejscu. Na liście znajdź aplikację Skróty i jej przycisk
   otwierający skrót, wskaż „Szybki wpis” i dotknij „Gotowe”.
3. **Przycisk czynności** (iPhone 15 Pro i nowsze modele z tym przyciskiem). Ustawienia → Przycisk czynności → przesuwaj
   w bok do „Skrót” → „Wybierz skrót” → „Szybki wpis”.
4. **Trzy stuknięcia w tył** (iPhone 8 i nowsze). Ustawienia → Dostępność → Dotyk → Stuknięcie w tył → „Trzykrotne
   stuknięcie” → „Szybki wpis”. „Brak” wyłącza stukanie.

Wystarczy jeden z punktów 2–4. Nazwy w iOS mogą się trochę różnić między wersjami.

## Dodaj ze zrzutu ekranu

1. Zrób zrzut listy operacji w aplikacji XTB albo banku.
2. W Financial Intel dotknij „+”, potem „Ze zrzutu ekranu”, i wybierz zdjęcie. Od 1.29.0 od razu otwierają się Zdjęcia
   iPhone'a – aplikacja nie prosi o dostęp do biblioteki i widzi tylko wybrane zdjęcie.
3. Sprawdź listę i dotknij „Dodaj” na dole ekranu.

Tekst rozpoznaje sam telefon – obraz nigdzie nie jest wysyłany. Lista z poprzedniego zrzutu, jeszcze niedodana, nie
ginie: „Ze zrzutu ekranu” najpierw ją pokazuje. Zaczęty szybki wpis czeka jak zwykle 30 minut.

## Podział wpływu z ICT Trade Journal (od 1.24.0)

- **Folder ICTTJ na OneDrive** (D109): telefon szuka go sam po pierwszej synchronizacji – folder z plikiem
  `journal.json` w głównym folderze OneDrive albo poziom niżej (np. `ICT Trade Journal`, `Dokumenty/ICT Trade
  Journal`). Kilka znalezionych – wybierasz jeden; inny wpisujesz w Więcej → Telefon → **Folder ICT Trade Journal**
  („Wpisz folder…”, „Szukaj ponownie”, „Nie używaj”).
- **Tylko odczyt**: telefon pobiera z niego wypłaty i zwroty (`payouts`) i scenariusze prognozy (`forecasts`) – nic tam
  nie zapisuje (ani obecności, ani kopii konfliktu). Czyta go przy synchronizacji: co 2 minuty, gdy aplikacja jest
  otwarta, i zaraz po jej otwarciu; pobiera tylko pliki zmienione od ostatniego odczytu.
- **Podział jak na komputerze**: ten sam silnik i te same liczby – panel „Podział wpływu” na Pulpicie, to samo na
  liście „Do zrobienia” i okno podziału jako arkusz (bufor płynności, fundusz awaryjny, cele, podatek; wypłata bez pary w
  mBanku po 3 dniach roboczych – „Podziel na Portfelu XTB”). Dwa szybkie dotknięcia „Podziel” zapisują raz; „Cofnij” jest
  w komunikacie.
- **Bez folderu ICTTJ** (nie znaleziony, „Nie używaj”): Pulpit pisze „Podział wpływu na komputerze”, a wpływ czeka na
  komputerze. Folder chwilowo niedostępny albo usunięty – telefon dzieli według ostatniego odczytu i mówi dlaczego.
- **W tle, jak komputer w użyciu**: cele scenariusza ICTTJ zapisuje tylko po świeżej synchronizacji od otwarcia
  aplikacji i odczycie folderu ICTTJ. Telefon nie wybiera scenariusza – to robi komputer. Te same cele z obu urządzeń
  dają te same pliki, bez sprzecznych zapisów.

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

Darmowe Apple ID podpisuje aplikacje na **7 dni** i najwyżej 3 naraz. Bez odnowienia aplikacja przestaje się otwierać –
dane zostają. AltStore sam próbuje odnawiać podpis, gdy AltServer działa na komputerze w tej samej sieci Wi-Fi; codzienna
automatyzacja poniżej robi to o stałej godzinie.

## Raz: odnawianie podpisu

Te same kroki są w aplikacji: Więcej → Telefon → **Podpis AltStore**.

1. **Codzienne odnawianie w Skrótach** (iOS 17 i nowszy). Skróty → „Automatyzacja” → nowa automatyzacja → pora dnia,
   „Codziennie”, o godzinie, o której telefon zwykle jest w domu, w sieci Wi-Fi → uruchamianie bez pytania (w starszym iOS
   wyłącz „Pytaj przed uruchomieniem”) → czynność „Refresh All Apps” aplikacji AltStore → „Gotowe”. Automatyzację możesz
   w każdej chwili wyłączyć w Skrótach.
2. **Ostrzeżenie dzień wcześniej**. Ustawienia → Powiadomienia → AltStore → włącz powiadomienia. Dzień przed końcem podpisu
   ostrzega sam AltStore; Financial Intel nie zna tej daty.
3. **Czego potrzebuje odnowienie** – jednego z dwóch:
   - włączony komputer z uruchomionym AltServerem, w tej samej sieci Wi-Fi co telefon;
   - bez komputera: AltStore 2.3 albo nowszy i iOS 17.4 albo nowszy. Raz, przy komputerze, przejdź w AltStore → Settings →
     „Set up Remote AltServer…” (parowanie i aplikacja LocalDevVPN). Potem wystarczy Wi-Fi i włączone połączenie
     LocalDevVPN.

Gdy o wybranej godzinie tych warunków nie ma, podpis się nie odnowi – następna próba dzień później. Ręcznie: AltStore → My
Apps → Refresh All.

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
   zapasowych – zostają na komputerze. Potem otwiera się Pulpit.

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
w Więcej → Telefon usuwa z telefonu konto, kopię folderu i wybór folderu ICTTJ.

## Kłopoty

| Objaw | Co zrobić |
| --- | --- |
| „Zaloguj ponownie” na pasku | Microsoft unieważnił logowanie (zmiana hasła, 90 dni bez otwarcia). Dotknij „Zaloguj ponownie” – zmiany czekają na telefonie. |
| Aplikacja nie startuje po tygodniu | Wygasł podpis AltStore – odnów go: AltStore → My Apps → Refresh All, z AltServerem w tej samej sieci Wi-Fi albo bez komputera (sekcja „Raz: odnawianie podpisu”). Dane zostają. |
| Podpis nie odnawia się sam | Sprawdź w Skrótach, czy automatyzacja jest włączona i działa bez pytania, a o jej godzinie są warunki odnowienia (Wi-Fi i komputer z AltServerem albo LocalDevVPN). |
| Skrót nie otwiera wpisu | Adres w skrócie ma być dokładnie `financialintel://wpis`. Bez połączonego folderu danych aplikacja najpierw prosi o logowanie. |
| „Folder nie ma fi.json” | Folder nie jest folderem danych FI albo ścieżka jest inna – sprawdź ją w Ustawieniach komputera → Folder i kopie. |
| Brak powiadomień | Ustawienia iOS → Financial Intel → Powiadomienia; otwórz aplikację, żeby zaplanowała kolejny tydzień. |
| Kopie `-telefon-` w Synchronizacji | Konflikt z komputerem – wybierz wersję albo scal na komputerze. |
| „Podział wpływu na komputerze” na Pulpicie | Telefon nie czyta folderu ICTTJ: Więcej → Telefon → Folder ICT Trade Journal → „Szukaj ponownie” albo „Wpisz folder…” (folder z `journal.json`, ścieżka od głównego folderu OneDrive). |
| „Folderu ICTTJ nie ma już na OneDrive” | Folder przeniesiony albo usunięty – telefon dzieli wpływy według ostatniego odczytu; wskaż go ponownie w Telefon → Folder ICT Trade Journal. |
