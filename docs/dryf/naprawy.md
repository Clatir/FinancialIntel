# Przeniesienie poprawek z ICTTJ i RD do FI – wynik (21.12.2026)

Źródło listy: `docs/dryf/2026-12-21.md` (21 pozycji). Gałąź `claude/dryf-fi`, bez PR i bez wersji. Źródła czytane tylko
do odczytu: ICTTJ `Clatir/TradingJournal` (gałąź domyślna, HEAD `d384f86`), RD `Clatir/RegulatedDay` (`main`, HEAD
`263af64d`). Przy każdym przeniesionym fragmencie komentarz `// adapted from ICTTJ|RD <ścieżka> @ <hash poprawki>`.

Wykonawcy w osobnych drzewach (D104): W-A magazyn (Opus xhigh), W-B config / kopie / autostart (Opus xhigh), W-C ekrany
(Sonnet high), W-D synchronizacja / telefon / skrypty (Opus xhigh); sesja główna scaliła, testowała i przeglądała.

## Pozycje

| # | Pozycja | Przeniesione | Test (pada na starym kodzie) | T / D |
|---|---|---|---|---|
| 1, 2 | Autostart: Electron 44 ucina `path` ze spacją w `getLoginItemSettings` (RD cee1937e) | tak – `loginReadPath` (ścieżka w cudzysłowie przy odczycie, goła przy zapisie), `samePath` bez cudzysłowów (`src/main/loginItem.ts`, `src/main/tray.ts`) | `tests/unit/autostart-space.test.ts` (atrapa rejestru tnąca na spacji, prawdziwe `loginState` / `applyLoginItem`; 5 z 5 padało); Windows CI: `tests/update/windows-update.spec.ts` „zainstalowana: Uruchamiaj z systemem…” – napisany, nieuruchomiony | T874 |
| 3 | `diffRecords` nie widział zmiany kolejności (RD 5e9f8b2f) | tak – `commonOrder`; dodatkowo `merge3` ze znaną bazą bierze kolejność strony, która jako jedyna ją zmieniła (`mineOrders`, RD 5e9f8b2f), a „Scal…” nie mówi „Wersje mają tę samą treść”, gdy lista różnic karty nie jest pusta (`readableDiff`, `mergeIsClean`) | `tests/unit/merge.test.ts` (kolejność `settings.import.rules`, `decideRemote` → 'merge', `merge3` z bazą), `tests/unit/merge-order-sync.test.ts` | T882, T886 |
| 4, 5 | Rotacja kopii ZIP rzucała po zrobionej kopii (ICTTJ b4f0356, d0ce151, 8a67834) | tak – `rotate` każdy plik osobno z `withRetry`, nigdy nie rzuca; błędy w `rotateErrors` → log „backup rotate failed” (`backup.ts`, `index.ts`) | `tests/fs/backup-rotate.test.ts` (EBUSY na najstarszym ZIP-ie) | T875 |
| 6 | „Zachowaj tę wersję” przy oryginale wyrzucał do Kosza kopię nowszej wersji (ICTTJ ad7c282, bb2befa, 7c13af0) | częściowo – kopia nowszej wersji (`too-new` / `readOnly`): odmowa w `resolveOne`, ta sama reguła w `discardCopy` (`keepOriginalRefusal`, `@shared/conflicts`), przycisk nieaktywny z podpowiedzią. Kopia nieczytelna (readError) – **bez scenariusza w FI**: nieczytelny plik kopii jest problemem („zablokowany”), nie kopią, a `freshConflict` czyta oba pliki przed decyzją; strażnik byłby martwym kodem (test kontrolny przechodzi i na starym kodzie) | `tests/fs/dryf-magazyn-fixes.test.ts` (kopia w nowszym formacie czytelna / nieczytelna; kontrola: uszkodzona dalej do Kosza), `tests/unit/dryf-magazyn-conflicts.test.ts` | T873, D123 |
| 7, 10, 14 | config.json: BOM, odzysk z `.tmp-`, zapis przed wyjściem (ICTTJ 08f5ae5, f014105, 09aa5a3) | tak – `stripBom` (`@shared/json`, jedno źródło także dla `records.ts` i `ictj.ts`), odzysk z najnowszego całego `.config.json.tmp-*`, sprzątanie sierot (tylko instancja główna, nigdy przy `loadFailed`), `flush()` z zaległym ponowieniem, `window-all-closed` czeka najwyżej 3 s | `tests/fs/config-recovery.test.ts` (9 testów, każda część sprawdzona mutacją) | T876, T877, T878 |
| 8 | Test aktualizacji czytał `update.log` raz (ICTTJ e929bc7) | tak – `expect.poll` dla 'swapped', 'restarted', 'new window after' | tylko Windows CI – nieuruchomiony (typecheck) | – |
| 9 | Źródło AltStore: sha256, opis zapasowy, metafory gry (RD 1f49eb01, 8bdb39a5) | tak – .ipa czytane raz, `size` i `sha256` z tych samych bajtów, opis `Financial Intel <wersja>` przy pustych notatkach, teksty zwykłymi nazwami; skrypt w skanie `no-game-words` | `tests/unit/altstore-source.test.ts` | T883, D124 |
| 11 | Chwilowy błąd `stat` znanego pliku usuwał wpis z pamięci (ICTTJ ad7c282) | tak – `READ_RETRYABLE` i `withRetry(…, retryable)` w `atomic.ts`; błąd inny niż ENOENT / ENOTDIR = wpis zostaje; odczyty skanu folderu – patrz „Przegląd” (R3) | `tests/fs/dryf-magazyn-fixes.test.ts` „znany wpis: plik nie daje się sprawdzić…”, „nowy plik: otwarcie z chwilowym UNKNOWN…” i inne | T870 |
| 12 | ZIP: błędy plików w chmurze bez ponowienia, surowy komunikat (ICTTJ a2899f0, 5db7b42, 08f5ae5) | tak – ponowienie z `READ_RETRYABLE`, błąd z nazwą pliku (`unreadableFile`), odstęp 1,5 s przed drugą próbą; powiadomienie i Ustawienia → Kopie podają prawdziwą przyczynę | `tests/fs/dryf-magazyn-fixes.test.ts` „chwilowy UNKNOWN przy otwarciu – kopia powstaje”, „plik trwale nieczytelny…” | T871, D126 |
| 13 | Nieczytelny `desktop.ini` w folderze kolekcji był problemem (ICTTJ 41900ac) | tak – `isStoreFile`: tylko `.json` z katalogów kolekcji i korzenia (`listDataFiles`, `loadFile`) | `tests/fs/dryf-magazyn-fixes.test.ts` „nieczytelny desktop.ini…” | T872 |
| 15 | Pliki czekające na OneDrive liczone jako „Pliki z błędami” (ICTTJ 41900ac) | tak – `app/syncNotices.ts` (`fileErrorCount`, `pendingFileCount`); osobny łagodny baner; licznik menu i Powiadomienia liczą tylko błędy | `tests/unit/dryf-screens-fixes.test.ts`, `tests/unit/dryf-screens-sources.test.ts` | T879, D125 |
| 16 | NumberField: Enter z błędnym tekstem cofał bez słowa (ICTTJ 6ea6b36, afb5164) | tak – wspólne `leave()` dla wyjścia z pola i Enter; zapis przy odmontowaniu niepotrzebny (`commitActiveField`) | `tests/unit/dryf-screens-fixes.test.ts` | T880 |
| 17 | Okno odłączonego panelu bez granicy błędów (ICTTJ 29f53ae) | tak – `ErrorBoundary detached` z „Wróć do okna głównego”, `Toasts` w oknie | `tests/unit/dryf-screens-fixes.test.ts` | – |
| 18 | Menu „Układ” bez przewijania całości (ICTTJ 2129f59, 7d6b12d) | tak – `max-h-[calc(100vh-160px)] overflow-y-auto` i `[&>*]:shrink-0` (po przeglądzie R1) | `tests/e2e/layout-menu.spec.ts` (okno minimalne, wiele układów; lista paneli 0 px bez poprawki) | T881 |
| 19 | „Otwórz inny folder…”, gdy bieżący folder zniknął z niezapisanymi zmianami (ICTTJ 29f53ae) | **nie** – scenariusz potwierdzony (`unsavedHold` w `src/renderer/store/data.ts` odmawia bez końca), ale poprawka to nowe pytanie aplikacji, po którym niezapisane zmiany przepadają: strefy 3 i 10 profilu → klasa (c), niżej „Pytania” | – | – |
| 20 | Błędy Microsoft Graph po angielsku na telefonie (RD 2dd542cf) | tak – `graphErrorText` (bez `UPLOAD_TIMEOUT`), angielski tekst tylko do konsoli (`warnGraphError`); linia synchronizacji, ekrany folderu i pierwszej kopii, folder ICTTJ; `retryAfterOf` z datą HTTP | `tests/mobile/graph-error-text.test.ts`, `phone.test.ts`, `ictj-copy.test.ts`, `ictj-phone.test.ts` | T884, D126 |
| 21 | check-code: nazwy różne tylko wielkością liter (RD d6cecc37) | tak – `checkCaseClash` w `checkTree` (src, tests, scripts) i dwa przypadki `--self-test`; dziś FI czyste | `tests/unit/check-code.test.ts` „checkCaseClash…” | T885 |

## T-decyzje (pula T870–T889; do wpisania w `docs/decyzje-techniczne.md` przez sesję prowadzącą)

Reguły modułów (`.claude/rules/folder-danych.md`, `ui.md`, `telefon.md`) już się do nich odwołują.

- **T870** Odczyt z ponawianiem błędów plików w chmurze (`READ_RETRYABLE` – UNKNOWN, EIO, ETIMEDOUT, ECANCELED, EAGAIN
  i kody blokady). Znany plik, którego `stat` pada inaczej niż ENOENT / ENOTDIR, zostaje w pamięci taki, jaki był
  (w FI „przeczytany rekord zostaje”; ICTTJ robi z niego stan nieczytelny). Odczyty skanu folderu – reguła po
  przeglądzie (sekcja „Przegląd”). Decyzja w konflikcie czeka, gdy którejś strony nie da się teraz sprawdzić.
- **T871** Błąd odczytu przy ZIP z nazwą pliku (`unreadableFile`, `unreadableFileOf`); `zipFolder` próbuje drugi raz po
  1,5 s (odstęp wstrzykiwalny); EPERM znaczy „zniknął” tylko przy ENOENT z `lstat`.
- **T872** Magazyn czyta tylko pliki `.json` z katalogów kolekcji i z korzenia (`isStoreFile`) – `listDataFiles` i `loadFile`.
- **T873** „Zachowaj tę wersję” przy oryginale nie wyrzuca do Kosza kopii zapisanej nowszą wersją; reguła i tekst
  w jednym miejscu (`keepOriginalRefusal`, `@shared/conflicts`) dla okna i main; uszkodzona kopia dalej może iść do Kosza.
- **T874** Autostart na Windows: `getLoginItemSettings` ze ścieżką w cudzysłowie (`loginReadPath`), `setLoginItemSettings`
  z gołą; `samePath` bez cudzysłowów. Scenariusz Windows CI na własnym profilu tylko przy `CI`, sprząta wpis Run.
- **T875** Rotacja kopii nigdy nie psuje kopii: każdy stary ZIP osobno z `withRetry`, błędy w `rotateErrors`, log w
  `index.ts` (`backup.ts` trafia do aplikacji telefonu – bez `main/log`).
- **T876** BOM zdejmuje jeden helper `stripBom` (`@shared/json`) – config.json, `records.ts`, `ictj.ts`; config.json
  będący tablicą JSON jest uszkodzony (jak ICTTJ).
- **T877** Odzysk z `.config.json.tmp-*`: przy braku albo uszkodzeniu config.json najnowszy (mtime) czytelny obiekt,
  zapisany od razu jako config.json (nieudany zapis – `.tmp-` zostają); sieroty usuwane po odczycie w kolejce zapisów,
  tylko instancja główna, nigdy przy `loadFailed`.
- **T878** `ConfigStore.flush()` najpierw wykonuje zaległy zapis z ponowienia (nie przy `loadFailed`);
  `window-all-closed` po `closeStore` czeka na `Promise.race([config.flush(), 3 s])`.
- **T879** Plik `unreadable` nie jest błędem: baner, licznik „Synchronizacja” i Powiadomienia liczą błędy przez
  `fileErrorCount`; czekające pliki – osobny baner.
- **T880** NumberField: wyjście z pola i Enter przez jedno `leave()`; flaga `handled` chroni przed drugim komunikatem.
- **T881** Menu „Układ”: `max-h-[calc(100vh-160px)]` (zapas na nagłówek w dwóch wierszach) i `shrink-0` dzieci.
- **T882** `diffRecords`: te same id w innej kolejności to zmiana całej tablicy (`commonOrder`, RD 5e9f8b2f).
- **T883** Źródło AltStore: .ipa czytane raz – `size` i `sha256` z tych samych bajtów; opis zapasowy; skrypt zostaje
  samodzielnym CLI (`ci-shape.test.ts` kopiuje go osobno), test uruchamia go na plikach tymczasowych.
- **T884** `graphErrorText` z RD (bez `UPLOAD_TIMEOUT`, z `noDownloadUrl`), teksty w trzeciej osobie („telefon
  spróbuje”), przy 403 „folder” (ta sama funkcja czyta folder ICTTJ); `Retry-After` także jako data HTTP.
- **T885** `checkCaseClash` w `checkTree`; test na prawdziwym drzewie pomijany na systemie plików bez rozróżniania
  wielkości liter.
- **T886** `merge3` ze znaną bazą: kolejność wspólnych id bierze strona, która jako jedyna ją zmieniła (`mineOrders`,
  RD 5e9f8b2f); obie różnie albo brak bazy – `theirs`, kolejność nigdy nie jest konfliktem. „Wersje mają tę samą treść.”
  tylko przy pustej liście różnic karty (`mergeIsClean`, `readableDiff`).

## Decyzje według profilu (klasa b) – do wpisania w `docs/decyzje.md` przez sesję prowadzącą

- **D123** (21.12.2026, wg profilu R1 – wyjątek „ochrona danych” (FI D112 Q3, RD D72) i R4 (FI `copyDiscardable`
  w `discardCopy`, ICTTJ bb2befa) – do przejrzenia) Przy kopii konfliktu zapisanej nowszą wersją aplikacji przycisk
  „Zachowaj tę wersję” przy oryginale jest nieaktywny z podpowiedzią „Kopię zapisała nowsza wersja aplikacji –
  zaktualizuj aplikację, żeby o niej zdecydować.”; tę samą podpowiedź ma nieaktywny przycisk samej kopii, gdy ta wersja
  jej nie odczyta (zamiast „Tej wersji nie da się odczytać – zachowaj drugą.”, które wskazywało przycisk już nieaktywny).
  Zbiorcze „Zaakceptuj nowsze” na takim konflikcie kończy się tym zdaniem.
- **D124** (21.12.2026, wg profilu R5 (FI D117, RD D561) i FI-1 – do przejrzenia) Teksty źródła AltStore bez metafor
  gry: podtytuł „Osobisty budżet – na telefonie”, opis „Osobisty budżet: Pulpit, szybki wpis, Operacje, Plan miesiąca,
  Cele, Nadchodzące i Powiadomienia. Czyta i zapisuje ten sam folder danych na OneDrive co aplikacja na Windows.”
- **D125** (21.12.2026, wg profilu R8 (RD D946, ICTTJ KC28 / 41900ac) i R9 (RD D243, FI D77) – do przejrzenia) Pliki
  chwilowo nieczytelne (OneDrive jeszcze pobiera) nie są „Plikami z błędami”: osobny łagodny baner z wyciszoną ikoną
  synchronizacji „Pliki czekają na pobranie z OneDrive: N.” i przyciskiem „Pokaż” (bez akcentu) do Synchronizacji;
  licznik przy „Synchronizacja” i meldunek w Powiadomieniach liczą tylko prawdziwe błędy.
- **D126** (21.12.2026, wg profilu R10 (RD D695, FI D84 C7) – do przejrzenia) Komunikaty podają prawdziwą przyczynę:
  błąd kopii / eksportu ZIP „Nie można odczytać pliku <ścieżka> (OneDrive jeszcze go nie pobrał?) – plik ZIP nie
  powstał. Spróbuj ponownie za chwilę.”; powiadomienie o niepowstających kopiach i Ustawienia → Kopie przy tej przyczynie
  mówią o pliku, nie o folderze kopii; błędy OneDrive na telefonie po polsku według statusu (np. 507 „Brak miejsca na
  OneDrive – zwolnij miejsce, a zmiany pójdą same.”, 403 „OneDrive odmówił dostępu – sprawdź, czy folder jest dalej
  udostępniony temu kontu.”, 423 „Plik jest zablokowany na OneDrive (otwarty gdzie indziej) – telefon spróbuje
  ponownie.”), angielski tekst Microsoft Graph tylko w konsoli.

Pozostałe zmiany widoczne to przywrócenie zachowania ze specyfikacji (klasa a): prawdziwy stan „Uruchamiaj z systemem”,
kopia nie jest „nieudana” przez rotację, config.json z BOM wczytany, Enter w polu liczbowym mówi to samo co wyjście,
granica błędów w odłączonym oknie („Ten widok napotkał błąd”, „Wróć do okna głównego”), przewijane menu „Układ”, zmiana
kolejności widoczna w Synchronizacji i Historii („Reguły importu | N pozycji | N pozycji”).

## Przegląd (`/code-review`, D103)

- R1 xhigh (całość `a33e603...523502e`): 2 uwagi – important 2; poprawione 2 (budżet czasu odczytu offline w magazynie;
  lista paneli w menu „Układ” zapadała się zamiast przewijania – test E2E).
- R2 xhigh (poprawki R1): 4 uwagi – important 4, wszystkie w budżecie ponowień z poprawki R1 (fi.json z jedną próbą po
  wyczerpaniu budżetu, budżet przeciekający do zapisów i konfliktów, `lookFailed` tnący odczyt po blokadzie, budżet nie
  odróżniający offline od kilku zepsutych plików); poprawione 4 – budżet zastąpiony prostą regułą: skan folderu ponawia
  tylko blokady, błąd chmury – jedna próba; pojedyncze odczyty – pełne `READ_RETRYABLE`.
- R3 xhigh (poprawki R2; dozwolona, bo R2 dała important): 4 uwagi – important 4; poprawione 4 w sesji głównej, każda
  z testem sprawdzonym mutacją: fi.json w skanie zawsze z pełnymi ponowieniami (jeden błąd chmury przerywał otwarcie);
  zgłoszenia obserwatora (do `READ_CONCURRENCY` plików) czytane jak pojedyncze pliki – zmiana z drugiego komputera, którą
  OneDrive jeszcze dopisuje, widoczna od razu (ICTTJ K2); skrót `statFailed` tylko w skanie (nie przecieka do decyzji
  w konflikcie); plik trwale zablokowany w skanie – jedna próba po nieudanym spojrzeniu (`readFailed`, problem z
  `readError`). Limit rund D103 wyczerpany – czwartej rundy nie było; obszar warto objąć przeglądem przy PR.

Ostateczna reguła T870 (zastępuje opis wyżej): skan folderu (otwarcie, pełne sprawdzenie, zgłoszenie obserwatora
z więcej niż 24 plikami) ponawia tylko kody blokady, błąd chmury – jedna próba; w skanie plik po nieudanym spojrzeniu –
jedna próba; fi.json zawsze pełne `READ_RETRYABLE`; każdy inny odczyt (kilka plików z obserwatora, zapis, decyzja
w konflikcie, ZIP) – pełne `READ_RETRYABLE` bez skrótów; błąd `stat` inny niż ENOENT / ENOTDIR zostawia wpis.

## Stan końcowy – testy (Linux, przed commitem)

- `npm run typecheck` – zielony.
- `npm test` (unit, fs, mobile): 328 plików, 3389 testów zielonych, 3 pominięte.
- `npm run build` – zielony.
- `xvfb-run -a npx playwright test` – 188 zielonych (w tym nowy `layout-menu.spec.ts`).
- `npm run test:e2e:mobile` – 63 zielone.
- `node scripts/check-context.mjs`, `node scripts/check-code.mjs` (z nowym `checkCaseClash`) – zielone.
- Nieuruchomione (tylko Windows CI): `tests/update/windows-update.spec.ts` – nowy scenariusz autostartu ze ścieżką ze
  spacją i odczyt `update.log` w pętli; ruszą w CI pierwszego PR z tą gałęzią.
- Zmieniony istniejący test: `tests/fs/g2-external-fixes.test.ts` „kopia konfliktu o zgrubnym czasie…” – liczba prób
  odczytu 1 → 8 (zgłoszenie obserwatora ponawia EIO – T870); zachowanie, które pilnuje (kopia zostaje kopią), bez zmian.
  `tests/fs/folder-speed.test.ts` – błąd ZIP podaje nazwę pliku (T871). `tests/mobile/scheduler.test.ts` – tekst błędu
  OneDrive po polsku zamiast `OneDrive: <angielski>` (T884).

Pliki dla sesji prowadzącej (nie zmieniane tu, zgodnie z poleceniem): `docs/postep.md`, `CHANGELOG.md`, `version`,
`docs/decyzje.md` (D123–D126), `docs/decyzje-techniczne.md` (T870–T886) – reguły `.claude/rules/` już się do tych
numerów odwołują, więc wpisy trzeba dodać przed PR.

## Pytania na później (klasa c) – z rekomendacją

1. **Poz. 19 – „Otwórz inny folder…”, gdy bieżący folder zniknął na dobre, a w pamięci są niezapisane zmiany.** Dziś
   zmiana folderu odmawia bez końca („…aplikacja ponawia zapis, spróbuj ponownie za chwilę”), jedyne wyjście to
   zamknięcie aplikacji z „Zamknij mimo to”. **Rekomendacja:** jak ICTTJ 1.38.0 – po nieudanym zapisie sprawdzić folder
   od razu; gdy niedostępny, pytanie „N niezapisanych zmian przepadnie – Otwórz mimo to / Anuluj”, zapisy wstrzymane
   do otwarcia nowego folderu, przy anulowaniu albo nieudanym otwarciu – wznowione (R13 + precedens „Zamknij mimo to”
   przy zamykaniu; ścieżki „zmiany z drugiego komputera” i „Zmień mimo to” zostają odmową). Klasa (c), bo to nowe
   pytanie aplikacji, po którym dane przepadają (strefy 3 i 10).
2. **Synchronizacja – wiersz pliku nieczytelnego** ma nadal czerwoną plakietkę „zablokowany” i czerwony opis, choć baner
   jest już łagodny (D125). **Rekomendacja:** wyciszyć także tam (R4 – jedno pojęcie, jeden wygląd; R21 – czerwień tylko
   dla alarmu). Wygląd z wariantami – strefa 4, więc pytanie.
3. **„Scal…” bez bazy przy samej zmianie kolejności** – panel nie mówi, że scalona wersja weźmie kolejność z kopii
   (różnicę widać na liście karty). **Rekomendacja:** dopisać zdanie „Kolejność pozycji (Reguły importu) – scalona
   wersja weźmie ją z kopii; kolejność oryginału zachowasz przyciskiem „Zachowaj tę wersję”.” (nowy tekst – pytanie).
4. **Historia / karta konfliktu** przy zmianie kolejności pokazuje „N pozycji → N pozycji”. **Rekomendacja:** słowo
   „kolejność zmieniona” zamiast liczb (R10, R15).

## Uwagi na później (bez zmiany zachowania)

- `package.json` `"description"` ma jeszcze metaforę gry („Osobisty budżet kapitana okrętu…”) – poza zakresem tej
  gałęzi (inne sesje zmieniają `package.json`); poprawić przy najbliższej wersji.
- Kopia tygodniowa (`copyBackup`) nadal może przerwać `runBackups` po zrobionej kopii dziennej (ICTTJ f014105 „dzienna
  i tygodniowa niezależnie”) – osobny kandydat.
- Kopia przed migracją (`zipFolder` z `!isIgnoredPath`) pakuje każdy plik, także `desktop.ini` – nieczytelny zatrzymałby
  migrację (tak było i wcześniej); rozważyć ograniczenie do plików danych.
- Gdy `stat` oryginału działa, a odczyt jego nowej wersji pada, `loadFile` zostawia poprzedni rekord i `freshConflict`
  tego nie wykrywa.
- `history.ts` ponawia tylko na kodach blokady.
- `src/main/ictj/locate.ts:19` czyta config.json ICTTJ bez `stripBom` (granica ICTTJ – nie ruszane).
- RD w `924a8902` usunął `unquote` jako zbędne (Electron zwraca ścieżkę bez cudzysłowu) – w FI zostało, nic nie szkodzi.
- Test Windows CI autostartu zapisuje config.json w prawdziwym `%APPDATA%\Financial Intel` maszyny CI (tryb serial,
  po teście „zainstalowana”).
- RD przeniósł źródło AltStore na stały tag `altstore` (T4345) – zmiana adresu wymaga decyzji (`wydanie.md`).
- Kandydaci do oddania źródłom (inne paczki): ICTTJ `src/shared/merge.ts` ma tę samą lukę w `diffRecords`; ICTTJ ma
  najpewniej ten sam błąd autostartu (ścieżka ze spacją).

## Do przejrzenia (profil, rozdz. 6)

| Co zobaczysz | Wybór | Alternatywa | Jak cofnąć |
|---|---|---|---|
| D123 – Synchronizacja, kopia z nowszej wersji: „Zachowaj tę wersję” przy oryginale nieaktywny z podpowiedzią | odmowa (dane kopii nie giną) | pozwolić z ostrzeżeniem | jeden warunek w `keepOriginalRefusal` |
| D124 – AltStore: nowe podtytuł i opis bez metafor | zwykłe nazwy z menu | inne brzmienie | dwa teksty w `scripts/altstore-source.mjs` |
| D125 – łagodny baner „Pliki czekają na pobranie z OneDrive: N.” zamiast „Pliki z błędami” | osobny, cichy baner | bez banera (cisza) albo jak dawniej | `syncNotices` |
| D126 – komunikaty z prawdziwą przyczyną (nazwa pliku w błędzie kopii, błędy OneDrive po polsku) | prawdziwa przyczyna | dawne ogólne teksty | teksty w `zip.ts`, `index.ts`, `graph.ts` |

## Propozycje punktów odbioru dla użytkownika

1. Windows, instalacja w „…\Programs\Financial Intel\”: Ustawienia → „Uruchamiaj z systemem” pokazuje stan zgodny
   z Menedżerem zadań; wyłączenie przełącznika usuwa wpis (po restarcie Windows aplikacja nie startuje); wpis wyłączony
   w Menedżerze zadań zostaje wyłączony po kolejnym uruchomieniu FI.
2. Otwórz w Eksploratorze jeden stary ZIP z `backups\daily` (np. podgląd), zostaw otwarty i zrób „Kopia teraz” –
   kopia powstaje bez błędu; po zamknięciu podglądu nadmiarowy plik znika przy następnej kopii.
3. Zapisz `%APPDATA%\Financial Intel\config.json` w Notatniku jako „UTF-8 z BOM” – po starcie FI ustawienia (folder
   danych, ICTTJ) zostają.
4. Nowy komputer z OneDrive „pliki na żądanie”: przy pierwszym otwarciu folderu baner „Pliki czekają na pobranie
   z OneDrive: N.” (szary, „Pokaż”) zamiast czerwonego „Pliki z błędami”; po pobraniu znika sam.
5. Ustawienia → Import: zamień kolejność dwóch reguł z warunkami na jednym komputerze, wywołaj kopię konfliktową
   fi.json – karta w Synchronizacji pokazuje „Reguły importu”, nie „Treść identyczna”.
6. W edytorze operacji wpisz w pole liczbowe (np. kwota z kalkulatorem) „12,,5” i Enter – komunikat „To nie jest
   liczba – zostaje poprzednia.”.
7. Menu „Układ” na Pulpicie w oknie 1024 × 640 z kilkoma zapisanymi układami – przewija się do „Układ domyślny”.
8. Telefon: odłącz udostępnienie folderu na OneDrive – linia synchronizacji mówi po polsku „OneDrive odmówił dostępu…”.
9. AltStore: po wydaniu źródło pokazuje nowy podtytuł i instaluje .ipa (pole sha256 sprawdzone przez AltStore).
