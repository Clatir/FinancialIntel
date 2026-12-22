# Odbiór maszynowy Financial Intel – raport (21–22.12.2026, wersja 1.26.0)

Odbiór zbiorczy (1.15.5–1.19.1 i późniejsze sprawy „czeka na użytkownika”) zrobiony skryptem zamiast maszyny wirtualnej
z Cowork. Cel: zostawić Ci tylko to, czego maszyna nie widzi. Wszystkie wpisy z opisem, testami i krokami:
`docs/odbior-maszynowy/wyniki.json` (jeden wpis na punkt), zrzuty: `docs/odbior-maszynowy/img/`.

## Wynik w liczbach

81 wpisów: 48 punktów maszyny (`docs/audyt/maszyna.md`), 19 punktów „Ty” (`docs/audyt/ty.md`, RY.22 jest już wśród
punktów maszyny), 8 pozycji sekcji 2 listy „Ty”, 5 spraw iPhone'a z `docs/postep.md` i decyzja o oknie 1024 px.

| Werdykt | Razem | Maszyna (48) | „Ty” (19) | „Ty”, sekcja 2 (8) | Postęp (6) |
| --- | --- | --- | --- | --- | --- |
| PRZECHODZI | 24 | 24 | – | – | – |
| CZĘŚCIOWO | 37 | 13 | 16 | 4 | 4 |
| TYLKO_WINDOWS_LUB_IPHONE | 8 | 4 | 1 | 3 | – |
| NIE_PRZECHODZI | 3 | 2 | – | – | 1 |
| ZASTĄPIONE | 8 | 5 | 2 | 1 | – |
| NIE_DO_SPRAWDZENIA | 1 | – | – | – | 1 (decyzja 1024 px) |

Czas dla Ciebie: ok. 6 h czynnie, z czego wiele pozycji robi się w jednej sesji (niżej, w kolejności oszczędzającej
czas). Do tego trzy rzeczy rozłożone w czasie: najbliższa prawdziwa wypłata z XTB, dwa dni z dwoma komputerami
i tydzień codziennego otwierania aplikacji.

## Błędy (NIE_PRZECHODZI)

1. **SY.16 – powiadomienie „Kopie zapasowe nie powstają” przychodzi w ciszy nocnej.** Kroki: folder kopii na dysku, który
   znika (pendrive), aplikacja w zasobniku, po ≥ 3 dniach bez kopii mija godzina albo komputer budzi się między 23:00
   a 05:00. Oczekiwane: w ciszy nocnej nic, ostrzeżenie po 5:00. Faktycznie: powiadomienie o 23:30:02 i o 02:00:01
   (dwa niezależne przebiegi). Przyczyna potwierdzona w kodzie: `noticeStaleBackups` → `systemNotify` bez sprawdzenia
   `quietHours` (`src/main/index.ts:487`, `src/main/index.ts:1411`). Tak samo działają inne powiadomienia procesu
   głównego (np. „Aktualizacja czeka”). Powiadomienia z okna ciszę szanują (23:30–05:00 nic, poranne raz po 5:00).
2. **SY.24 – po odinstalowaniu zostaje martwy wpis autostartu** (wniosek z kodu – potwierdzi go jedno odinstalowanie na
   Windows). Gdy przed odinstalowaniem włączony jest start z Windows, `electron-builder.cjs:34` (NSIS) nie ma
   `customUnInstall`, a szablony NSIS electron-buildera nie czyszczą klucza `HKCU\…\Run` – wpis „Financial Intel”
   wskazuje na nieistniejący plik. Dane są bezpieczne (`deleteAppDataOnUninstall: false`, folder danych poza instalacją).
3. **TEL-4 – na iPhonie kwoty w polach Planu roku i oprocentowanie w Planie spłaty są ucięte.** Telefon 390×844: Plan →
   „Rok” → następny rok – „4 000,0” zamiast „4 000,00” (każda kwota ≥ 1 000 zł, tekst 71 px w polu 62 px); Więcej →
   Nadchodzące → Plan spłaty, pożyczka 24 % – „24,0”. Przyczyna: telefon wymusza 16 px w polach
   (`src/mobile/phone.css:152-153`), pola mają szerokość pod 13 px – `src/renderer/features/month/YearPlan.tsx:117`
   (`min-w-[72px]`), `src/renderer/features/radar/Payoff.tsx:196` (`w-[58px]`). Zrzuty:
   `img/TEL-4-plan-roku-uciete-kwoty.png`, `img/TEL-4-plan-splaty-uciete-oprocentowanie.png`.

### Usterki widoczne bez werdyktu „nie przechodzi” (do kolejki napraw)

- **Operacje: znacznik „domownik · do oddania” łamie się na dwie linie i jest ucięty** u góry i u dołu, w obu trybach,
  w oknie 1280 px (`src/renderer/features/operations/OperationsPage.tsx:398-403`, zrzut
  `img/IN.25-operacje-znacznik-domownika-uciety.png`).
- **PDF podsumowania miesiąca: nazwy węzłów wykresu „Skąd i dokąd” ucięte** do „M…”, „B…”, „Domownicy (ich częś…”, choć
  na A4 jest miejsce – stały układ 700×240 (`src/renderer/features/reports/MonthSankey.tsx:40`, `img/RE.10-pdf-sankey-uciete-nazwy.png`).
- **Resztka po D117:** dymek na Pulpicie „Cała historia, struktura i drawdown – Analizy”
  (`src/renderer/features/bridge/BridgePage.tsx:290`); słownik F1 nie ma hasła „Spadek od szczytu”.
- **Głos przy ukrytych kwotach:** „ponad limit o kwota ukryta” (bez odmiany).
- **Treść powiadomienia obcinana do 500 znaków bez „…”** (`src/main/index.ts:1413`) – zbiorcze powiadomienie na starcie
  (26 pozycji) urywa się w pół słowa.
- Drobne: w Stałych kosztach w wąskim panelu ucięte „co 2 miesiąc…”, „Podatek od nieruch…”; w Prognozie wieloletniej
  przerywana linia zakupu przecina etykiety osi; pole skrótu pokazuje „Ctrl+Shift+Space” (angielska nazwa klawisza).
- **Do zbadania w silniku (poza zakresem odbioru):** w personie `rok` raty celów wynoszą 0 zł w każdym miesiącu
  z komunikatem „bufor lub fundusz nie były pełne” – 1. dnia pensja wychodzi z bufora, więc warunek „pełny 1. dnia”
  może się nie dać spełnić przy buforze = 3 pensje. To może być dane persony, a może reguła – warto sprawdzić z wyrocznią.
- **Niepewne (DO.20):** w 1 z 3 przebiegów trzy pliki wypłat ICTTJ dopisane naraz nie dały żadnego powiadomienia przez
  98 s (w pozostałych – jedno zbiorcze po ok. 5 s). Przyczyna nieustalona (obserwator folderu pod Linuksem albo luka).

## Zostaje dla Ciebie – w kolejności oszczędzającej czas

Szczegółowe kroki każdego punktu są w polu `zostaje_dla_uzytkownika` w `wyniki.json`.

### A. Bez komputera z Windows – obejrzenie zrzutów i decyzje (ok. 30 min)
1. **Decyzja: okno 1024 px** – `img/1024-operacje-edytor.png`, `img/1024-sankey.png` (porównanie: `img/1280-*.png`).
   Przy 1024×768 lista Operacji obok edytora ma 358 px i pokazuje 2 wiersze (filtry w 5 rzędach), kolumny Kategoria,
   Konto, Notatka, Tagi mają 0 px, kwota ucięta („−133,0” zamiast „−133,06”); Sankey 694 px ucina „Przychody z pr…”, „M…”.
   Przy 1280 lista 590 px, nazwy Sankeya całe. Rekomendacja w pytaniach niżej.
2. Czytelność wykresów i pojęć: WY.4 (spadek od szczytu), WY.9 („Kiedy wydajesz najwięcej”), WY.28, WY.25 (słownik F1) –
   zrzuty `img/WY.28-*.png`, `img/WY.25-slowniczek-F1.png` (ok. 15 min).
3. IN.25 – ocena wyglądu i tonu wieczorem przy zwykłej pracy (tryb ciemny, wyższy kontrast) – kilka minut.

### B. Windows – jedna sesja na maszynie wirtualnej albo drugim komputerze (ok. 2,5–3 h)
Kolejność tak, żeby jedna instalacja wystarczyła na większość punktów:
1. **SY.2** instalacja na czystym Windows (SHA-256, menu Start) → **SY.7** wersja portable (jeden wpis autostartu,
   wyłączenie usuwa) → **SY.12** start z Windows w zasobniku (restart; okno zmaksymalizowane po kliknięciu ikony).
2. Zasobnik i skrót (w laboratorium działa logika, nie widać prawdziwego pulpitu): **SY.10** i **RY.17** – „Przypomnij za
   30 min” / „Dziś bez wydatków” przy ukrytym oknie odpowiadają powiadomieniem (pod Xvfb ukryte okno ma
   `visibilityState` „visible”, więc tego nie widać); **SY.13** Ctrl+Alt+B nad Notatnikiem na pełnym ekranie, AltGr+litery;
   **SW.2** skrót zajęty naprawdę przez inny program, drugi monitor; **US.25** prawdziwa bezczynność i Win+L;
   **SY.20** klik powiadomienia przy oknie na drugim ekranie, „Nie przeszkadzać”; **SY.17** prawdziwy toast Windows i klik
   z Centrum akcji; **DO.20** trzy wypłaty ICTTJ naraz (2 powtórzenia).
3. Dźwięk i głos (słuchawki): **US.19** (30 % / 100 %), **RY.21 / RY.22** (akord „miesiąc na plus” raz), **TY2-22**,
   **MO.17 / RY.4 / TY2-23** – „Odsłuchaj” polskim głosem (jeśli go nie ma – zainstaluj i zapisz nazwę głosu).
4. Excel i druk: **RE.6**, **RE.9**, **TY2-24** (CSV i XLSX dwuklikiem, suma, sortowanie, separator listy),
   **RE.10** (podgląd wydruku PDF).
5. Zasilanie i dyski: **SY.23** zamknięcie Windows z kwotą w polu edytora; **SY.22** prawdziwe uśpienie i wybudzenie;
   **DA.16** folder kopii na pendrive, wyjęty, zegar +3 dni (przy okazji sprawdź też błąd SY.16 – czy ostrzeżenie
   przyjdzie w nocy).
6. Aktualizacje (potrzebna poprzednia wersja): **SY.4** „Uruchom ponownie teraz” z niezapisaną zmianą, **SY.5**
   aktualizacja czekająca przy zasobniku (raz „Aktualizacja czeka”).
7. Na końcu **SY.24** – odinstalowanie przy włączonym starcie z Windows: czy został wpis w Menedżerze zadań →
   Uruchamianie (potwierdzenie błędu 2) i czy dane są bajt w bajt.

### C. Prawdziwe pliki z mBanku – na pustym folderze testowym (ok. 40 min)
**KR.33** kreator z prawdziwą historią rachunku, **IM.56** i **TY2-20** – oba pliki mBanku (lista operacji, historia
rachunku): rozpoznanie, polskie litery, liczba operacji, okres i saldo zgodne z bankiem.

### D. iPhone (ok. 45 min, w tym Z-2 na Windows ok. 10 min)
**TEL-1** rozpoznawanie zrzutu przez `capacitor://` (zwykły i bardzo długi zrzut), **TEL-2** zdjęcie HEIC z aparatu,
**TEL-5** klawiatura i pęk kluczy (logowanie zostaje po zamknięciu, wylogowanie, reinstalacja), **TEL-3** – Z-2: skrypt
kontrolny `node tests/odbior-maszynowy/tel-graph-sprawdz.mjs <client-id>` na Twoim OneDrive (tylko odczyt; na czas
skryptu w Entra „przepływy klienta publicznego” = Tak, potem z powrotem), Q14: panel dokowania na iPhonie znajduje
folder ICTTJ; **TEL-4** po poprawce (kwoty w Planie roku i Planie spłaty całe).

### E. Rozłożone w czasie
- **DO.24 / TY2-21** – przy najbliższej prawdziwej wypłacie z XTB (lista plików `payouts\` z datami przed i po tygodniu,
  pule, „Otwórz ICTTJ” – w laboratorium ICTTJ nie był zainstalowany).
- **DA.37 / TY2-19** – dwa prawdziwe komputery przez 2 dni, w tym konflikt przy wyłączonej sieci i „Scal…”.
- **DA.6** – folder „tylko online” na drugim komputerze; **IN.12** – prawdziwy drugi monitor.
- **TY2-26** – tydzień codziennego otwierania: jedno zdanie dziennie.

## Co sprawdziła maszyna (skrót)

- **Przechodzi w całości (24):** kreator na świeżym folderze (SY.3), zmiana skrótu (SY.14), dymek zasobnika = Pulpit co do
  grosza i ukryte kwoty w dymku, nowy dzień po północy (PR.6, SY.11), rytm dnia i ciszy nocnej z okna (MO.16, RY.3),
  przełomy dnia, miesiąca i roku z liczbami (MO.4, PR.11, PM.14, PM.19, RY.11, RY.25, RA.9, SY.19 – suma warstw =
  salda kont 73 076,61 zł w każdej chwili), wszystkie powiadomienia o zdarzeniach (SA.9, IM.53, DM.16, IM.37, ME.9, RY.10,
  SY.18, LA.19, OP.43, PM.30 – właściwy dzień, raz, także po ponownym uruchomieniu, kwota = ekran, klik → właściwy
  ekran, przełącznik wyłączony – brak). Folder ICTTJ tylko czytany (sumy SHA-256 i daty bez zmian).
- **Częściowo:** logika sprawdzona, a zostaje prawdziwy pulpit Windows, dźwięk, Excel, prawdziwe pliki albo iPhone
  (lista B–E). Eksport: CSV z BOM UTF-8, `;`, CRLF, apostrof przed `=`, `+`, `-`, `@`, notatka z `;` i nową linią
  w cudzysłowie; XLSX z datami i kwotami jako liczbami, suma 52 097,27 zł zgodna z folderem; PDF – 72 z 72 kwot ekranu,
  polskie litery. Analizy: największy spadek od szczytu −6 250,10 zł (11.01.2026) i 46 pól mapy „Kiedy wydajesz
  najwięcej” zgodne z wyrocznią.
- **Zastąpione (8):** Silver Bullet (MO.19, RY.7 – D117: ramki nie ma o 10:31 NY ani przy różnej zmianie czasu, nic jej
  nie zastąpiło), ekran awansu (DW.20 – D113: przez 325 s z zamrożeniem dnia żadnego ekranu ani dźwięku), zamrożenie dnia
  gry (DW.5 – D113 / T729), skutek nocnego zakupu w grze (SW.20 – D113: zostaje znacznik „noc” i zdanie w edytorze;
  zakup domownika, z planem i potwierdzony rozróżnione), odsłuch bez głosu (MO.18 – D106 pkt 4: bez głosu nie ma
  przycisku, z głosem polskim czyta polskim), wygląd jak ICTTJ (IN.25 – D116: 24 zrzuty 6a jasny i ciemny obejrzane;
  jedna usterka wyżej), stare zrzuty „DO OCENY” (TY2-25 – D113 / D116).

## Pytania na później (klasa c – nie rozstrzygnięte, z rekomendacją)

1. **Okno 1024 px** (OKNO-1024): Operacje poniżej ok. 1200 px – (a) edytor jako panel wysuwany nad listą, (b) wąska lista
   Data · Kontrahent · Kwota z kwotą nigdy nieuciętą i filtrami pod jednym przyciskiem, (c) bez zmian. Sankey – krótkie
   stałe nazwy środkowych węzłów i podpis w dwóch wierszach albo bez zmian. **Rekomendacja:** Operacje (a), co najmniej
   (b) – ucięta kwota to ryzyko pomyłki; Sankey – krótkie nazwy (R10, R20).
2. **Sankey w PDF** (RE.10): rysować szerzej w druku (nazwy całe) / krótkie nazwy / bez zmian. **Rekomendacja:** szerzej.
3. **Cisza nocna w procesie głównym** (SY.16): poprawka przywraca zachowanie ze specyfikacji (klasa a) – ostrzeżenie
   o kopiach i „Aktualizacja czeka” odłożone do 5:00. Do kolejki napraw, bez pytania.
4. **„Zakup w nocy”** (SW.20): specyfikacja (D113) wymienia powiadomienie, aplikacja daje znacznik. **Rekomendacja:**
   zostawić znacznik i poprawić zdanie specyfikacji (powiadomienie i tak czekałoby do rana) – R8.
5. **Progi ostrzeżenia o kopiach** (DA.16): powiadomienie od 3 dni, Ustawienia od 4; przy niedostępnym folderze „Brak
   kopii.” zamiast wieku ostatniej. **Rekomendacja:** jeden próg ≥ 3 dni i wiek ostatniej znanej kopii (R10).
6. **„Od jutra dziennie: —” ostatniego dnia miesiąca** (MO.4). **Rekomendacja:** podstawowy przydział nowego miesiąca
   z dopiskiem „nowy miesiąc” (R9, R10).
7. **„Nadwyżka miesiąca” – dwie liczby w Raportach** (PR.11: 1 608,96 zł w tabeli, 3 827,76 zł w przepływie).
   **Rekomendacja:** węzeł przepływu „Bilans miesiąca” (R10, R4).
8. **Wskazówka o polskim głosie** (MO.18): po D106 nigdzie jej nie ma. **Rekomendacja:** jedna linia w Ustawieniach →
   Powiadomienia i dźwięki (nie na Pulpicie).
9. **„o kwota ukryta”** (MO.17). **Rekomendacja:** „o ukrytą kwotę” – poprawka tekstu.
10. **Resztka „drawdown”** (WY.25). **Rekomendacja:** „spadek od szczytu” w dymku i hasło w F1 (R5 – D117 do końca).
11. **Niebieskie pola wyboru** (TEL-1): w całej aplikacji systemowy kolor checkboxów zamiast zielonego akcentu 6a.
    **Rekomendacja:** jedna reguła `accent-color` (D116) – sprawa wyglądu.
12. **Zbiorcze powiadomienie wypłat ICTTJ prowadzi na Pulpit** (DO.20, zgodnie z AP-16), choć opis punktu mówił „okno tej
    dostawy”. **Rekomendacja:** zostawić (lista podziału jest na Pulpicie).

## Jak to sprawdzono

- **Laboratorium** (`tests/odbior-maszynowy/lab.ts`, `hook.cjs`): zbudowana aplikacja (`out/`) pod Xvfb, Playwright
  `_electron`. Zegar ścienny aplikacji (proces główny i okno) przestawiany libfaketime jako przesunięcie względem
  prawdziwego czasu – jak zmiana zegara w Windows (zegar monotoniczny prawdziwy). Hak w procesie głównym zapisuje
  powiadomienia Windows (tytuł, treść, chwila; klik = zdarzenie `click`), dymek i menu zasobnika oraz skróty globalne.
  Uśpienie, blokada ekranu i bezczynność – zdarzenia `powerMonitor` i zmienne testowe aplikacji.
- **Dane syntetyczne:** persona „Kapitan Testowy” z generatora audytu (`tests/audyt/persona.ts`, stan `rok` zbudowany
  importem w tej aplikacji; kotwica 21.12.2026, budżet od 10.2025, folder ICTTJ persony). Brakujące przypadki (terminy,
  zwrot po terminie, domownik, pliki mBanku, wypłaty ICTTJ) dopisywane tylko do kopii folderu w danym przebiegu.
- **Telefon:** E2E w Chromium na `out/mobile` (tryb e2e, 390×844) i testy jednostkowe `tests/mobile`.
- **Istniejące testy:** dla każdego punktu przeczytane i uruchomione powiązane testy jednostkowe, fs i E2E (wymienione
  przy punkcie w `wyniki.json`); dopisane skrypty tam, gdzie nie sprawdzały oczekiwanego efektu albo przypadków błędu.
- **Ograniczenia, które zostawiają punkty „częściowo”:** brak menedżera okien (maksymalizacja, kolejność okien), brak
  serwera powiadomień (natywny toast i Centrum akcji), ukryte okno pod Xvfb ma `visibilityState` „visible”, brak
  dźwięku, głosów systemu, Excela, instalatora NSIS i rejestru, WebKit/`capacitor://`/Keychain, prawdziwego OneDrive.
- **Zasada werdyktu:** sama zmiana słów przez D113 / D117 (np. „Energia dziś” → „Na dziś”, „Asteroida na kursie” →
  „Opłata okresowa wkrótce”) to PRZECHODZI z dopiskiem „teksty według D113”; ZASTĄPIONE tylko wtedy, gdy decyzja usunęła
  albo zmieniła funkcję – wtedy pole `istota` mówi, co sprawdzono w nowej formie.
- **Błąd laboratorium wykryty w trakcie:** pierwsza wersja zegara dodawała czas działania aplikacji (`@czas`
  libfaketime z `FAKETIME_DONT_RESET`). Poprawiony na przesunięcie; przebiegi zależne od godziny powtórzone na dokładnym
  zegarze (grupy rytm, powiadomienia, system) – werdykty bez zmian.

## Uruchomienie

```
npm ci && npm run build && npm run build:mobile:e2e
sudo apt-get install -y faketime            # libfaketime (Linux)
FI_AUDIT_LAB=/home/user/fi-lab FI_E2E_EXECUTABLE= xvfb-run -a npx playwright test -c playwright.audyt.config.ts persona.spec.ts
xvfb-run -a npx playwright test -c tests/odbior-maszynowy/playwright.config.ts <plik> --output /tmp/fi-pw-<nazwa>
npx playwright test -c tests/odbior-maszynowy/tel-playwright.config.ts <plik> --output /tmp/fi-pw-tel   # telefon
node tests/odbior-maszynowy/zbierz.mjs      # części → wyniki.json, liczby, kontrola kompletu
```

Skrypty są poza CI i `npm test` (`tsconfig.node.json` je pomija; typy: `npx tsc -p tests/odbior-maszynowy/tsconfig.json`).
`tel-tabele.spec.ts` ma asercję opisującą obecny błąd TEL-4 – po poprawce trzeba ją odwrócić. Grupy: `sys-*` (system,
zasobnik, skrót), `rytm-*` (dzień, miesiąc, rok), `powiad-*` (powiadomienia o zdarzeniach), `raporty-*` (eksport,
analizy, wygląd, 1024 px), `tel-*` (iPhone).
