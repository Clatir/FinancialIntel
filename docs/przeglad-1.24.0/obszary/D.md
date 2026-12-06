# Obszar D – folder danych na komputerze

Stan kodu: 1.24.0 (drzewo `/home/claude/FinancialIntel`, 06.12.2026). Testy próbne: `docs/przeglad-1.24.0/proby/D/`
(6 plików, uruchamiane pojedynczo przez `npx vitest run <plik>`, w repozytorium nie został żaden).

Wynik w skrócie: **0 critical, 0 high, 2 medium, 5 minor** + zalecenia. Magazyn jest dojrzały (nieruszany od
05.11.2026, wielokrotnie przeglądany); znaleziska to luki w oknie „dysk zmieniony, magazyn jeszcze nie przeczytał”
oraz kilka zależności od nazw plików historii.

## Pokrycie

**Przeczytane w całości:**
- `src/main/datastore/`: `store.ts` (2168), `atomic.ts`, `watch.ts`, `presence.ts`, `history.ts`, `backup.ts`,
  `restore.ts`, `zip.ts`, `fsutil.ts`, `progress.ts`.
- `src/shared/`: `merge.ts`, `conflicts.ts`, `records.ts`, `changeLog.ts`, `remoteChanges.ts`, `fold.ts`, `paths.ts`,
  `ids.ts`, `machine.ts`, `unsaved.ts`, `migrations/index.ts`, `schema/common.ts`, `schema/index.ts`,
  `schema/settings.ts`, `schema/records.ts`.
- `src/mobile/sync/engine.ts` (809) – jako druga strona tego samego folderu.
- `tests/fs/helpers.ts`; `.claude/rules/folder-danych.md`, `.claude/rules/dane.md`; `docs/przeglad-1.24.0/brief-recenzenta.md`.

**Przeczytane częściowo:**
- `src/shared/schema/budget.ts` (762) – tylko Grepem (`openEnum`, `since`, `assignFrom`, `openingIds`, `seedSettings`,
  liczba `.catch(`); pól budżetu jedno po drugim nie czytałem.
- `src/main/index.ts` – linie 380–1367 (otwieranie folderu, kopia dzienna, heartbeat, obserwator, handlery IPC
  magazynu); reszta (okno, zasobnik, aktualizacje) poza obszarem.
- Renderer tylko tam, gdzie styka się z magazynem: `store/data.ts` (okolice 470–540 i 879), `store/game.ts` 60–140,
  `features/sync/SyncPage.tsx` 296–345, `features/household/actions.ts` 399–482, `features/import/returned.ts` 99,
  `src/shared/import/deleted.ts` (nagłówek), `src/mobile/vfs/vfs.ts` (okolice 149).
- `tests/fs/` – głównie nazwy testów (co jest pokryte), w całości tylko początki `datastore-robust.test.ts`
  i `restore.test.ts` (wzorce atrap).
- Dokumenty Grepem: `docs/archiwum/przeglad/bledy.md` (B42, B46, B48, B49), `docs/decyzje-techniczne-T1-T249.md`
  (T20, T39, T249), `docs/postep.md` („Uwagi na później”).

**Nieprzeczytane:** `docs/format-folderu.md` (zabrakło budżetu – układ znam z `dane.md` i `paths.ts`, więc zgodności
dokumentu z kodem nie sprawdziłem). Innych plików w `src/main/datastore/`, `src/shared/schema/` i
`src/shared/migrations/` niż wymienione nie ma.

**Niesprawdzalne tutaj:** prawdziwy Windows i OneDrive – natywny obserwator rekurencyjny, blokady plików w trakcie
synchronizacji, pliki „tylko online” (nawodnienie, metadane zastępnika), zachowanie klienta OneDrive przy konflikcie.
Wszystkie próby biegły na Linuksie z atrapami błędów `fs`. Okna czasowe w D-1 i D-2 opierają się więc na rozumowaniu
o OneDrive; sama ścieżka kodu jest dowiedziona testem.

## Znaleziska

### D-1 · medium · Zapis nadpisuje wersję z drugiego urządzenia bez kopii, gdy jej odczyt chwilowo pada
- Gdzie: `src/main/datastore/store.ts:1509-1515` (`preserveExternalChange`: `catch { return }` obejmuje `stat`
  **i** `readFile`), `store.ts:1512` (odczyt bez `withRetry`), `store.ts:1655` (gałąź zmiany daty:
  `fs.readFile(...).catch(() => null)`), `store.ts:794-797` (odświeżenie przy tym samym błędzie zostawia stary rekord
  w pamięci), `store.ts:1537-1550` (`reread` obejmuje tylko `this.unreadable`, a rekord z 797 tam nie trafia),
  `src/main/datastore/atomic.ts:14-23, 185` (podmiana pliku ponawiana 8 razy, ok. 1,4 s).
- Scenariusz:
  1. Operacja X jest wczytana na komputerze (notatka „stara”).
  2. Laptop albo telefon zmienia X (notatka „LAPTOP”); OneDrive przynosi zmianę: metadane pliku (mtime, rozmiar) są
     już nowe, ale treści nie da się w tej chwili przeczytać – plik jest właśnie zapisywany przez OneDrive (EBUSY/EPERM)
     albo jest „tylko online” i nie daje się pobrać (brak sieci, EIO).
  3. Obserwator woła odświeżenie: `loadFile` po 8 próbach odczytu zostawia w pamięci stary rekord (797) – bez znacznika
     błędu, więc `reread` przed zapisem go nie tknie.
  4. Użytkownik zmienia kategorię X (autozapis). `preserveExternalChange`: `stat` mówi „zmieniony”, `readFile` rzuca →
     `catch { return }` → zapis idzie dalej; `rename` jest ponawiany do skutku.
  5. Wynik: w folderze jest wersja tego komputera, wersji „LAPTOP” nie ma ani w `-zewnetrzna-`, ani w `.history/`
     (do historii idzie stara wersja z pamięci, `store.ts:1658`). Żadnego konfliktu, żadnego komunikatu.
- Dowód: test próbny `_proba-D-external.test.ts` → „D-A” (atrapa `fs.promises.readFile` rzuca EBUSY tylko dla
  zmienionego pliku): zapis kończy się powodzeniem, na dysku „moja-1”, żaden plik w folderze ani w historii nie zawiera
  „LAPTOP”. Test kontrolny w tym samym pliku (bez błędu odczytu) przechodzi – kopia `-zewnetrzna-` powstaje.
  B49 (`bledy.md:894`) poprawił tylko ENOENT, B42 (`bledy.md:758`) tylko pliki oznaczone `readError`.
- Pewność: wysoka co do kodu; średnia co do częstości – nie wiem, jak często OneDrive trzyma plik bez prawa odczytu
  i czy przy pliku „tylko online” zmienia metadane zastępnika przed pobraniem treści.
- Założenia: (a) OneDrive bywa w stanie „stat działa, odczyt nie” dłużej niż chwilę; (b) klient OneDrive nie zrobi
  wtedy własnej kopii konfliktu (jeśli zrobi – aplikacja ją rozpozna i szkody nie ma).
- Propozycja poprawki: błąd inny niż ENOENT przy odczycie zmienionego pliku = odmowa zapisu (błąd przejściowy,
  autozapis ponowi – tak jak przy `readError`), odczyt przez `withRetry`; to samo w gałęzi 1655. Ryzyko: przy folderze
  offline z plikami „tylko online” zapis takiego rekordu będzie odmawiany do powrotu sieci – to zachowanie już istnieje
  dla plików `readError`, ale trzeba sprawdzić komunikat i czy `settled` nie zapętla ponowień.
- Test, który dziś pada: `docs/przeglad-1.24.0/proby/D/_proba-D-external.test.ts`, „D-A: zapis, gdy odczyt zmienionego pliku
  chwilowo pada (EBUSY) – wersja z dysku ma przetrwać”.
- Widoczne dla użytkownika?: tak, w rzadkim przypadku (zapis odmówiony zamiast cichego nadpisania) – mieści się
  w istniejącym zachowaniu „plik niedostępny – OneDrive”, nowej decyzji D raczej nie wymaga.

### D-2 · medium · Usunięcie i przywrócenie wersji nie patrzą na dysk – nieprzeczytana zmiana z drugiego urządzenia ginie (także plik nowszej wersji)
- Gdzie: `src/main/datastore/store.ts:1735-1759` (`removeRecord`: do historii idzie `state.record` z pamięci – 1744 –
  po czym plik jest usuwany – 1751), `store.ts:2037-2056` (`putVersion`: migawka z pamięci – 2050 – i nadpisanie –
  2051), `store.ts:2022-2031` (`putSettings` – to samo dla `fi.json`), `store.ts:1638, 1738, 2042` (blokada „nowsza
  wersja” sprawdza tylko stan w pamięci), `store.ts:376, 1517-1518` (`preserveExternalChange` nie patrzy na
  `schemaVersion`; `sameContent` pomija je jako pole stempla), `src/main/datastore/watch.ts:188-197` (debounce bez
  górnej granicy), `watch.ts:64` (sondowanie co 5 min w trybie natywnym).
- Scenariusz A (usunięcie): laptop / telefon zmienił operację X (kwota 12 000 gr → 15 000 gr), OneDrive przyniósł plik,
  magazyn jeszcze go nie przeczytał. Użytkownik usuwa X. Plik znika; w historii jest tylko wersja 12 000 gr
  (`_delete_`). „Cofnij” i „Usunięte wpisy” przywracają 12 000 gr – wersji 15 000 gr nie ma nigdzie.
- Scenariusz B (przywrócenie z historii / z kopii): to samo okno, `historyRestore` nadpisuje plik; migawka `_restore_`
  zawiera wersję z pamięci, nie z dysku.
- Scenariusz C (żelazna zasada „wpis nowszej wersji nigdy nadpisywany”): plik X został w tym oknie zapisany przez nowszą
  aplikację (`schemaVersion: 2`). Zapis: oryginał dostaje `schemaVersion: 1` i treść tego komputera (kopia
  `-zewnetrzna-` wprawdzie zostaje i będzie problemem „za nowy”, ale ścieżka kanoniczna jest już w starym formacie –
  nowsza aplikacja na drugim komputerze zobaczy wersję starą jako bieżącą). Usunięcie: plik nowszej wersji znika bez
  żadnego śladu.
- Jak szerokie jest okno: zwykle 300 ms + czas odświeżenia. Szersze, gdy (1) OneDrive ściąga paczkę plików – każde
  zdarzenie przestawia licznik debounce od zera, więc pierwsze odświeżenie przychodzi dopiero po końcu strumienia
  (próba „D-W”: zdarzenia co 100 ms przez 2 s → jedyne zgłoszenie po 2228 ms); (2) natywny obserwator zgubi zdarzenie –
  wtedy do sondowania co 5 min; (3) odczyt pada jak w D-1 – wtedy bez ograniczenia.
- Dowód: testy próbne – `_proba-D-external.test.ts` „D-B” (po `deleteRecord` pliku nie ma, historia ma jedną wersję
  `delete:TEST-PC`, „LAPTOP” nigdzie) i „D-C” (po `historyRestore` „LAPTOP” nigdzie); `_proba-D-newer.test.ts` „D-N1”
  (zapis zwraca powodzenie, oryginał ma `schemaVersion: 1`) i „D-N2” (usunięcie zwraca powodzenie, po pliku nowszej
  wersji nie ma śladu); `_proba-D-watch.test.ts` „D-W”. Dla porównania zwykły zapis ma tę ochronę
  (`preserveExternalChange`), a rozstrzyganie konfliktów – `freshConflict` (`store.ts:1816-1845`, T431).
- Pewność: wysoka co do kodu; niska–średnia co do częstości (okno jest krótkie, „dwa komputery nigdy jednocześnie”,
  ale telefon pisze do tego samego folderu w czasie pracy komputera; `SCHEMA_VERSION` nie był dotąd podbijany, więc
  scenariusz C stanie się realny dopiero przy pierwszej zmianie nieaddytywnej).
- Założenia: OneDrive dostarcza zmianę w czasie, gdy okno aplikacji jest otwarte (zasobnik – tak).
- Propozycja poprawki: jedno wspólne „sprawdzenie świeżości” pliku przed usunięciem i przed nadpisaniem (stat; przy
  różnicy – odczyt, skrót, `schemaVersion`): wersja nowsza → `NewerFileError`; treść inna niż w pamięci → migawka
  wersji **z dysku** do historii (albo kopia `-zewnetrzna-`) i dopiero wtedy operacja, ewentualnie odmowa z prośbą
  o ponowienie po odświeżeniu. Osobno: górna granica debounce w obserwatorze (np. zgłoszenie najpóźniej po 2 s
  strumienia). Ryzyko: `removeRecord` jest wołany paczkami (`deleteRecords`, cofnięcie importu) – dodatkowy `stat` na
  rekord jest tani, ale trzeba utrzymać kolejność „historia → usunięcie” (B9, B112) i nie złamać `drop`.
- Test, który dziś pada: `docs/przeglad-1.24.0/proby/D/_proba-D-external.test.ts` („D-B”, „D-C”),
  `_proba-D-newer.test.ts` („D-N1”, „D-N2”).
- Widoczne dla użytkownika?: nie w wariancie „migawka wersji z dysku do historii”; tak, jeśli wybrana zostanie odmowa
  usunięcia („wpis zmienił się na drugim urządzeniu”) – wtedy decyzja D.

### D-3 · minor · „Usunięte wpisy” i blokada powrotu operacji z banku (T39) zależą od nazwy ostatniego pliku historii
- Gdzie: `src/main/datastore/history.ts:163-164` (`deleted()`: tylko ostatni plik, nazwa musi zawierać `_delete_`
  albo `_undo_`), `history.ts:72` (nazwa = czas z zegara komputera, który zapisuje), `src/main/datastore/store.ts:1993-1997`
  (`historyKeep`), `src/renderer/store/data.ts:479, 489` (`historyKeep(…, 'discarded')` przy przyjęciu zmiany / usunięcia
  z drugiego komputera, gdy były lokalne zmiany), `src/renderer/features/import/returned.ts:99` (T39 czyta tę listę).
- Scenariusz 1 (bez rozjechanych zegarów): na komputerze A użytkownik usuwa operację z banku. Na B ta sama operacja ma
  niezapisaną zmianę; B dostaje usunięcie, użytkownik wybiera „Usuń też tutaj” → okno odkłada lokalną wersję jako
  `_discarded_` 30 s po `_delete_`. Ostatni plik historii to teraz `_discarded_` → operacji nie ma na liście
  „Usunięte wpisy” na żadnym komputerze, a następny import z mBanku tworzy ją na nowo (podwójne liczenie do
  zauważenia).
- Scenariusz 2 (zegary): zegar A spieszy 3 min; A edytuje (plik `…100400…_edit_`), B usuwa (`…100200…_delete_`) →
  ostatni z nazwy jest `_edit_` → ten sam skutek.
- Dowód: testy próbne `_proba-D-hist2.test.ts` „D-H2” (pliki `…100100000Z_delete_…`, `…100130000Z_discarded_…` →
  `historyDeleted('transactions')` puste) i `_proba-D-misc.test.ts` „D-H” (pliki `20260316T100200000Z_delete_…`,
  `20260316T100400000Z_edit_…` → lista pusta). W dokumentach decyzji nie znalazłem nic o kolejności historii przy
  rozjechanych zegarach (Grep „zegar” w `docs/decyzje-techniczne*.md`).
- Pewność: wysoka co do `history.ts`; średnia co do scenariusza 1 – ścieżkę okna (`data.ts:479/489`) przeczytałem,
  ale nie uruchomiłem jej w teście renderera (próba woła `store.historyKeep` wprost).
- Założenia: `historyKeep` z okna dochodzi do magazynu także po przyjęciu usunięcia (rekordu już nie ma w folderze –
  `historyKeep` tego nie sprawdza, `store.ts:1993-1997`).
- Propozycja poprawki: uznawać rekord za usunięty, gdy pliku rekordu nie ma, a wśród wersji jest `_delete_` / `_undo_`
  nowszy niż ostatnia wersja „odtwarzająca” (albo: przy `discarded` po usunięciu dopisywać znacznik usunięcia; albo
  ignorować `_discarded_` przy wyborze „ostatniego”). Ryzyko: rekord usunięty i potem przywrócony (`restore`) nie może
  wrócić na listę – potrzebny test tej pary.
- Test, który dziś pada: `docs/przeglad-1.24.0/proby/D/_proba-D-hist2.test.ts` („D-H2”), `_proba-D-misc.test.ts` („D-H”).
- Widoczne dla użytkownika?: nie (lista i import zaczną działać zgodnie z T39).

### D-4 · minor · Scalanie traktuje „brak pola” i `null` jako to samo – gubi zmianę brak → null
- Gdzie: `src/shared/merge.ts:41` (`deepEqual`: `a == null && b == null`), `merge.ts:119` (`merge3` zwraca `mine`),
  `src/shared/remoteChanges.ts:34` (`decideRemote` → `ignore` / `take` bez pokazania różnicy),
  `src/shared/schema/budget.ts:522, 569, 582` (`since`, `assignFrom`: `nullable().optional()` – trzy stany),
  `src/renderer/features/household/actions.ts:399, 441, 482` (`since === undefined` znaczy „jeszcze nieustawione –
  zasiej”).
- Scenariusz: starszy folder, `household.since` nieobecne. Komputer A zapisuje `since: null` (świadomie „bez daty”).
  Komputer B ma niezapisaną inną zmianę ustawień; `decideRemote` uznaje wersje za równe w tym polu, `merge3` zostawia
  wersję B bez pola → B zapisuje `fi.json` bez `since` → okno znów uważa pole za nieustawione i sieje je od nowa
  (`actions.ts:399`). Wybór użytkownika z A cofnięty bez komunikatu.
- Dowód: test próbny `_proba-D-misc.test.ts` „D-M”: `merge3(base bez since, mine bez since + inna zmiana, theirs
  since:null)` → wynik bez `since`, 0 konfliktów; `decideRemote(dirty)` → `{"action":"ignore"}`.
- Pewność: wysoka co do scalania; niska co do tego, czy jakakolwiek ścieżka UI dziś zapisuje `null` w tych polach
  (nie czytałem `budget.ts` ani ekranu domowników w całości).
- Założenia: istnieje ścieżka zapisująca `null` (schemat ją dopuszcza i `actions.ts` rozróżnia `undefined`).
- Propozycja poprawki: w `merge3` / `diffRecords` odróżniać brak klucza od `null` (porównanie ścisłe dla pól
  obiektu; `deepEqual` z `null ≡ undefined` zostawić tylko tam, gdzie to celowe – np. `sameContent`). Ryzyko: starsze
  rekordy z `null` w polach opcjonalnych zaczną dawać „różnice” przy pierwszym scaleniu – sprawdzić na zestawie
  testów `merge`.
- Test, który dziś pada: `docs/przeglad-1.24.0/proby/D/_proba-D-misc.test.ts`, „D-M”.
- Widoczne dla użytkownika?: nie.

### D-5 · minor · Folder z samym `.history/` i `.presence/` jest „pusty” – na nowym komputerze można założyć w nim nowy budżet
- Gdzie: `src/main/datastore/store.ts:486-487` (`inspect`: nazwy od kropki odfiltrowane, potem `'empty'`).
- Scenariusz: nowy komputer, OneDrive dopiero ściąga folder `FinancialIntel` – są już `.history/` i `.presence/`
  (albo tylko zastępniki katalogów), `fi.json` i kolekcji jeszcze nie ma. Użytkownik wskazuje folder: `inspect` mówi
  `'empty'`, aplikacja zakłada domyślne `fi.json`. Gdy OneDrive dociągnie prawdziwe `fi.json`, powstaje kopia
  konfliktu `fi-KOMPUTER.json` i użytkownik musi wybierać między „pustymi” a prawdziwymi ustawieniami; gdyby wybrał
  swoje – nadpisze konta i kategorie (wersja zostaje w historii).
- Dowód: test próbny `_proba-D-misc.test.ts` „D-I”: `DataStore.inspect(folder z .history/x i .presence/y)` →
  `'empty'`.
- Pewność: wysoka co do kodu; niska co do kolejności, w jakiej OneDrive tworzy katalogi (nie do sprawdzenia tutaj).
- Założenia: OneDrive może pokazać katalogi z kropką przed `fi.json`.
- Propozycja poprawki: obecność `.history/` albo `.presence/` (albo któregokolwiek katalogu kolekcji) = `'partial'`
  („folder wygląda na niepobrany do końca – poczekaj na OneDrive”). Ryzyko: żadne dla istniejących folderów.
- Test, który dziś pada: `docs/przeglad-1.24.0/proby/D/_proba-D-misc.test.ts`, „D-I”.
- Widoczne dla użytkownika?: tak – inny komunikat przy wyborze takiego folderu (drobna decyzja D albo T, bo to
  istniejący stan `'partial'`).

### D-6 · minor · Zmiana daty: gdy usunięcie starego pliku się nie uda, stary plik zostaje na stałe jako duplikat
- Gdzie: `src/main/datastore/store.ts:1660-1665` (nowy plik zapisany, potem `removeFile` starego – błąd wychodzi
  po zapisie nowego), `store.ts:1637` (przy ponowieniu `existing` to już nowy plik – starej ścieżki nikt nie sprząta).
- Scenariusz: operacja z 15.03 przeniesiona na 16.03. Nowy plik `2026-03-16_<id>.json` zapisany; `fs.rm` starego
  pada (EBUSY – OneDrive wysyła plik; 8 prób wyczerpanych). Zapis zgłasza błąd, autozapis ponawia: drugi zapis się
  udaje, ale stary plik `2026-03-15_<id>.json` zostaje. W Synchronizacji pojawia się konflikt „ten sam identyfikator
  w dwóch plikach” o wpis, który użytkownik po prostu przesunął; do rozstrzygnięcia nie da się też tego wpisu usunąć
  (`store.ts:1741-1742`).
- Dowód: test próbny `_proba-D-misc.test.ts` „D-R”: pierwszy zapis – błąd, drugi – powodzenie, stary plik istnieje,
  `conflicts()` zwraca `duplicate:transactions/2026/2026-03-16_<id>.json`.
- Pewność: wysoka (kod + test); niska co do częstości (potrzebna blokada dłuższa niż ok. 1,4 s).
- Założenia: brak.
- Propozycja poprawki: nieudane usunięcie starej ścieżki nie powinno być błędem zapisu – zapamiętać ścieżkę do
  sprzątnięcia (ponowić przy następnym zapisie rekordu / odświeżeniu) albo przy ponowieniu rozpoznać „druga kopia
  o tej samej treści bez stempli pod inną datą = pozostałość przeniesienia” i usunąć ją. Ryzyko: nie pomylić
  z prawdziwym duplikatem z drugiego komputera (B111) – porównywać treść sprzed zmiany.
- Test, który dziś pada: `docs/przeglad-1.24.0/proby/D/_proba-D-misc.test.ts`, „D-R”.
- Widoczne dla użytkownika?: nie (znika fałszywy konflikt).

### D-7 · minor · Pliki nieczytelne (tylko online, offline) wypadają z widoków, a zapisy w tle tego nie widzą
- Gdzie: `src/main/datastore/store.ts:831-834` (`unreadableState` – plik staje się „problemem”, rekordu nie ma
  w widoku), `store.ts:1327` (ponowny odczyt tylko przy pełnym przeglądzie), `src/main/datastore/watch.ts:64`
  (pełny przegląd co 5 min), `src/renderer/store/data.ts:879` (`writesInBackground` patrzy na fazę, tylko-do-odczytu,
  przełączanie i wstrzymanie – nie na liczbę nieczytelnych plików), `src/renderer/store/game.ts:60-140` (zamrażanie
  miesięcy gry na podstawie widoku).
- Scenariusz: komputer startuje bez sieci, część operacji marca jest „tylko online” i nie daje się pobrać → 40 z 200
  operacji to „problemy”. Baner o problemach jest (`src/renderer/app/Banners.tsx:81`), ale stany warstw i oceny dni
  liczą się ze 160 operacji, a zapisy w tle mogą zamrozić oceny gry policzone z niepełnych danych; po powrocie sieci
  oceny zamrożone już się nie przeliczą.
- Dowód: rozumowanie bez testu (ścieżka przechodzi przez renderer – poza obszarem D; warunki zamrożenia w `game.ts`
  czytałem tylko w zakresie 60–140).
- Pewność: niska–średnia – nie sprawdziłem, czy zamrożenie ma własny bezpiecznik (np. wymaga dnia zamkniętego dawno
  temu, co przy plikach wcześniej wczytanych zwykle chroni).
- Założenia: `writesInBackground` jest jedyną bramką zapisów w tle zależną od stanu folderu.
- Propozycja poprawki: `status` magazynu z licznikiem plików nieczytelnych; `writesInBackground` fałszywe, gdy > 0.
  Ryzyko: jeden trwale uszkodzony plik nie może zablokować zapisów w tle na zawsze – liczyć tylko `readError`
  (przejściowe), nie `corrupt`.
- Test, który dziś pada: brak gotowego; opis – magazyn z jednym plikiem `readError` → `writesInBackground` ma być
  `false`.
- Widoczne dla użytkownika?: nie bezpośrednio (oceny gry nie zamrażają się z niepełnych danych).

## Zalecenia (nie-błędy)

1. **Górna granica debounce obserwatora** (`watch.ts:188-197`) – przy długim strumieniu zdarzeń OneDrive pierwsze
   odświeżenie przychodzi dopiero po jego końcu (próba „D-W”). Dodać „najpóźniej po N s”. Koszt S. Zawęża okno D-2.
2. **Znacznik wersji aplikacji / funkcji w folderze** – w schematach jest ok. 132 `.catch(...)` (78 w
   `schema/records.ts`, 54 w `schema/budget.ts`), a obiekty zagnieżdżone `z.object` obcinają nieznane pola. Starsza
   aplikacja (telefon z AltStore aktualizowany rzadziej niż komputer) po cichu zastąpi nieznaną wartość domyślną i przy
   następnym zapisie ją utrwali. Rozważyć `minAppVersion` / listę funkcji w `fi.json` z ostrzeżeniem albo trybem tylko
   do odczytu, zanim pojawi się pierwsza zmiana, której starsza wersja nie rozumie. Koszt M.
3. **Sprzątanie plików `.tmp-` poza kolekcjami** – `cleanupTempFiles` (`store.ts:1014-1025`) dostaje tylko pliki
   z katalogów danych (`listDataFiles`, `store.ts:732-745`); osierocone `.nazwa.tmp-…` w `backups/` (zamknięcie
   w trakcie kopii dziennej – setki MB), `.history/` i `.presence/` zostają na zawsze i synchronizują się przez
   OneDrive. Koszt S.
4. **Kopie konfliktu ZIP-ów w `backups/`** – OneDrive może utworzyć `2026-12-06-KOMPUTER.zip`; `BACKUP_NAMES`
   (`backup.ts:36-42`) ich nie rozpoznaje, więc nigdy nie są rotowane ani pokazywane. Koszt S.
5. **Kopia przed migracją pakuje też `.history/`** – `zipFolder(this.root, out, (rel) => !isIgnoredPath(rel))`
   (`store.ts:956`) bez pomijania historii, inaczej niż kopia dzienna; przy dużej historii pierwsza migracja będzie
   długa. Sprawdzić, czy to zamierzone. Koszt S.
6. **Walidacja `kind` / `id` / `reason` na granicy IPC historii** – `index.ts:1064-1068` przekazuje wartości z okna
   wprost do `history.dir()` (`history.ts:51-53`) i nazwy pliku (`history.ts:72`). Zapisy ogranicza `mkdirWithin`,
   okno jest własne (sandbox, CSP), więc to obrona w głąb, nie dziura. Koszt S.
7. **`unlockReadOnlyFiles`** (`index.ts:1145-1150`) używa `requireStore()` zamiast drogi dla operacji zapisujących
   (jak inne handlery zmieniające folder) – ujednolicić. Koszt S.
8. **`mkdirWithin`** (`atomic.ts:57`): `rel.startsWith('..')` odrzuci też legalny katalog o nazwie zaczynającej się od
   `..` (np. `..kopia`) – porównywać segment (`rel === '..' || rel.startsWith('..' + sep)`), jak w `dataRootOf`. Nit. S.
9. **`saveGenerated`** (`store.ts:1673-1699`) nie ma wywołań w `src/` – martwy kod z własną ścieżką zapisu bez
   historii; usunąć albo opisać, po co zostaje. Nit. S.
10. **Pliki nie-JSON w katalogach kolekcji** są przy każdym pełnym przeglądzie czytane w całości, zanim zostaną
    odrzucone (`store.ts:741`, `800-827`) – ktoś wrzuci PDF do `transactions/2026/` i każdy przegląd go czyta. Odrzucać
    po rozszerzeniu przed odczytem. Nit. S.
11. **Migracja pliku bez `id` w układzie miesięcznym** – `withIdAndTimestamps` (`migrations/index.ts:37-45`) nadaje
    losowy `newId()`, bo `idFromPath` zwraca `null` dla `months/RRRR-MM.json` (`paths.ts:133`); dwa komputery migrujące
    ten sam plik dałyby różne id. Dziś nieosiągalne (`SCHEMA_VERSION = 1`), ale przy pierwszej migracji użyć id
    stałego (`fixedId`). Nit. S.
12. **Nazwa kopii B46** (`store.ts:1644`) `RRRR-MM-<KOMPUTER>.json` jest taka sama, jaką nadałby OneDrive – drugi taki
    przypadek w tym samym miesiącu nadpisze poprzednią kopię atomowo. Dopisać stempel czasu. Nit. S.
13. **Obecność przy rozjechanych zegarach** – `readOtherMachines` (`presence.ts:229`) pomija komputer, którego zegar
    spieszy > 5 min albo spóźnia > 11 min: ostrzeżenie „drugi komputer w użyciu” wtedy się nie pokaże. Zapisać
    w `folder-danych.md` jako znane ograniczenie albo porównywać z mtime pliku obecności. Nit. S.
14. **Folder odtworzony z kopii dziennej nie ma `.history/`** (T20 – świadoma decyzja) – skutek uboczny: lista T39
    jest pusta, więc operacje z banku usunięte przed kopią wrócą przy imporcie. Wspomnieć w komunikacie odtwarzania
    albo w `docs/format-folderu.md`. Koszt S (tekst).
15. **Luki w testach `tests/fs/`** (każda S): błąd odczytu w `preserveExternalChange`; usunięcie / przywrócenie przy
    pliku zmienionym na dysku; lista usuniętych po `discarded` i przy rozjechanych zegarach; wpisy ZIP ze ścieżką
    bezwzględną i `..` w środku (kod je odrzuca – próba „D-Z” – ale testu w repozytorium na te warianty nie widziałem
    po nazwach); `inspect` z samymi katalogami od kropki; zmiana daty z nieudanym usunięciem starego pliku.

## Sprawdzone i w porządku

- **Zip-slip i przywracanie** (`restore.ts`, `paths.ts` `sanitizeRelPath` / `isDataFile`): próba `_proba-D-zip.test.ts`
  – ścieżka bezwzględna `/…`, `C:/…`, `..` z odwrotnym ukośnikiem, `..` w środku: wszystkie odrzucone („ZIP zawiera
  niedozwolone ścieżki”), nic nie powstało poza katalogiem docelowym; rozpakowanie idzie do sąsiedniego folderu, nie
  na żywy folder danych.
- **Zapis atomowy** (`atomic.ts:161-204`): plik tymczasowy w tym samym katalogu, fsync, `rename` z ponowieniem,
  sprzątanie po błędzie, `AtomicWriteError.step`; **AP-1** – żadna ścieżka zapisu w `datastore/` nie zakłada korzenia
  (`mkdirWithin`, `writing()`). `fs.mkdir(..., { recursive: true })` jest w trzech miejscach i wszystkie są poza
  żywym folderem danych: `atomic.ts:86` (tylko gdy `within` = null), `restore.ts:75` (katalog docelowy rozpakowania),
  `store.ts:538` (`initialize` – nowy folder zakładany na życzenie użytkownika).
- **Nowsza wersja schematu po odświeżeniu**: `NewerFileError` w `writeRecord` (1638), `removeRecord` (1738),
  `keepDuplicate` (1466), `setAsideProblem` (1485), `resolveOne` (1926-1927), `putVersion` (2042); migracja tylko dla plików nie
  `readOnly`; `fi.json` za nowe → `SettingsFileError('too-new')`; pliku „za nowego” nie da się wyrzucić do Kosza z UI
  (`SyncPage.tsx:312-317`). Luka dotyczy wyłącznie okna sprzed odświeżenia (D-2).
- **Własne zapisy nie są brane za obce**: `writeState` zapisuje mtime, rozmiar i skrót; odświeżenie po zdarzeniu
  obserwatora o własnym pliku kończy się na porównaniu stat / sha1.
- **Kolejność**: `Mutex` magazynu + `RefreshQueue` (jedno odświeżenie naraz, zaległe łączone, pełne wygrywa
  z częściowym); `freshConflict` czyta obie strony z dysku przed rozstrzygnięciem (T431).
- **Widoki przyrostowe** (`FileMap`) – testy `tests/fs` biegną z `FI_VERIFY_VIEWS=1` (`vitest.config.mts`).
- **Historia**: migawka przed nadpisaniem i usunięciem, odmowa usunięcia bez migawki (B112), wycofanie migawki przy
  nieudanym usunięciu (B9), dławik 10 min dla `edit`, przycinanie.
- **Zapisy wieloplikowe**: `saveRecords` / `deleteRecords` – zniknięcie folderu w połowie daje
  `FolderUnavailableError` i status, wynik per rekord (`settled`), nic nie utyka.
- **Kopie**: rotacja tylko po nazwach FI (obce pliki w `backups/` nietknięte), własny zapis ZIP z ZIP64, kopia
  przerwana przy nieczytelnym rekordzie, `checkedData` przed kopią dzienną i ręczną.
- **Obecność**: `PresenceKeeper` z własną kolejką, czyszczenie przy zamknięciu z limitem, plik obecności tylko do
  odczytu naprawiany.
- **Telefon**: kopie `-telefon-<czas>` rozpoznawane (`paths.ts:102`), telefon wysyła własne pliki `.history/`, więc
  komputer widzi jego znaczniki `_delete_` (T39 działa między urządzeniami – poza przypadkami z D-3); lustro nie
  pobiera `.history/` ani `backups/` (`engine.ts:39-46`).
- **CI** uruchamia `tests/fs` także na Windows (`.github/workflows/ci.yml`).
