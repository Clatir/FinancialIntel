# Obszar S – synchronizacja i lustro na telefonie

Stan: `main` @ 3748d62 (1.24.0). Nic nie zmieniono w repozytorium; testy próbne uruchomione i usunięte, kopie w
`docs/przeglad-1.24.0/proby/S/` (`_proba-S-1…4.test.ts`, 14 testów: 11 pada zgodnie z opisem niżej, 3 kontrolne przechodzą).
Niczego nie sprawdzałem na prawdziwym OneDrive ani na iPhonie – punkty zależne od usługi mają dopisek „spr.”.

## Pokrycie

Przeczytane w całości:
- `src/mobile/sync/` – `engine.ts`, `graph.ts`, `scheduler.ts`, `http.ts`, `auth.ts`, `state.ts`
- `src/mobile/vfs/` – `vfs.ts`, `idb.ts`
- `src/mobile/node/` – `fs.ts`, `path.ts`, `crypto.ts`, `unsupported.ts`; `src/mobile/background.ts`
- spoiwo, bez którego obszaru nie da się ocenić: `src/mobile/phone.ts`, `src/mobile/platform.ts`, `src/mobile/authStore.ts`,
  `src/mobile/app/SignOut.tsx`
- atrapy `tests/mobile/fakeGraph.ts`, `tests/mobile/fakeIdb.ts`
- reguły `.claude/rules/telefon-sync.md`, `telefon.md`, `telefon-pek-kluczy.md`; `docs/iphone.md`; `docs/postep.md`
- punkt odniesienia: `regulatedday/docs/przeglad-telefonu-wyniki.md` (tabela P-1…P-46, wyniki sprawdzenia konta 3.12, „Uwagi na
  później”, sesja S+V) i `regulatedday/src/mobile/sync/engine.ts` 1000–1450 (obrona P-8)

Przeczytane we fragmentach: `src/mobile/host/host.ts` 120–369; `src/main/datastore/store.ts` (mutex, `applyExternal`, `writeRecord`);
`src/shared/paths.ts`; `src/main/datastore/history.ts` 1–130, `presence.ts` 1–80; `src/mobile/app/Connect.tsx` 60–180;
`docs/decyzje-techniczne.md` 48–137 (T569–T619); `node_modules/@capacitor/ios/…/HttpRequestHandler.swift` 180–205;
`ios/App/App/AppDelegate.swift` 12–30.

Testy obszaru: w całości tylko uprzęże (`sync.test.ts` 1–130, `phone.test.ts` 1–225 i 520–545, 925–985, `scheduler.test.ts` 1–75);
z pozostałych (`sync-base`, `sync-personal`, `odpornosc-fixes`, `vfs`, `vfs-persist`, `idb-reopen`, `http-timeout`, `auth`,
`background`, `phone-auth-storage`, `platform-native`, `host` – razem ok. 240 testów) czytałem tylko nazwy testów.

Nie czytałem: `src/mobile/ictj/*`, `src/mobile/app/PhoneBackground.tsx` i pozostałych ekranów, reszty `host.ts`,
`tests/e2e-mobile/*`, `ios/App/App/FiNative.swift`, „Uwag na później” w `docs/archiwum/postep-od-1.15.4.md` (tylko Grep po
słowach kluczowych – bez trafień dla tematów niżej).

## Znaleziska

Brak znalezisk critical, high i medium. Siedem minor i jedna pozycja zbiorcza nit.

### S-1 · minor · Zapytania o token idą natywnym HTTP bez limitu czasu – przebieg, „Wyloguj” i „Inny folder” mogą wisieć do 10 minut
- Gdzie: `src/mobile/sync/http.ts:151-181` (`capacitorHttp` – `opts` z linii 154 nie ma `connectTimeout` ani `readTimeout`);
  `src/mobile/platform.ts:155` (`tokenHttp` na urządzeniu); `src/mobile/sync/auth.ts:87-92`, `:148-151`, `:166`;
  `src/mobile/phone.ts:217`, `:417`; `src/mobile/sync/scheduler.ts:139`; `src/mobile/phone.ts:322`, `:709`.
- Scenariusz: zimny start albo powrót po ponad 55 min (token dostępu wygasł) przy połączeniu, które nie odpowiada (winda, garaż,
  Wi-Fi bez wyjścia na świat, przełączenie Wi-Fi → LTE w trakcie). Pierwsze żądanie przebiegu to odnowienie tokenu przez
  `CapacitorHttp`. Capacitor 8.5.2 bez podanych limitów ustawia `timeoutInterval` na 600 s. Przez ten czas linia stanu mówi
  „synchronizuję” zamiast „brak połączenia”, zapisy w tle czekają, a `scheduler.stop()` nie wraca – „Wyloguj” (po 15 s
  `syncWithin` idzie do `stopSync`) i „Inny folder” stoją na „Sprawdzanie…”. To samo przy „Zaloguj w Microsoft” (`exchangeCode`).
- Dowód: `node_modules/@capacitor/ios/Capacitor/Capacitor/Plugins/HttpRequestHandler.swift:204`
  (`let timeout = (connectTimeout ?? readTimeout ?? 600000.0) / 1000.0`). T574 (`docs/decyzje-techniczne.md:64-65`) i komentarz
  `scheduler.ts:126-127` zakładają „każde żądanie ma limit czasu – `fetchHttp`”; token nie idzie przez `fetchHttp`.
  `capacitorHttp` nie ma żadnego testu (Grep `capacitorHttp` w `tests/mobile` – zero trafień).
- Pewność: wysoka co do kodu (dwie próby). Niska co do częstości na urządzeniu: iOS zwykle szybko zgłasza brak sieci, wisi tylko
  połączenie półotwarte. Danych nie traci – dlatego minor, nie medium.
- Założenia: `URLRequest.timeoutInterval` działa jak opisuje Apple (czas bez danych). Nie sprawdzone na iPhonie.
- Propozycja poprawki: w `capacitorHttp` podać `connectTimeout` i `readTimeout` (np. `REPLY_MS`) i dodatkowo ścigać `request` z
  własnym zegarem (`TimeoutError`), żeby limit nie zależał od wtyczki. Koszt S.
- Test, który dziś pada: `_proba-S-1` „capacitorHttp podaje natywnemu HTTP connectTimeout i readTimeout”; `_proba-S-4` „token –
  żądanie bez odpowiedzi” (po 5 min stan wciąż `syncing`, `stop()` nie wraca).
- Widoczne dla użytkownika?: tak – „synchronizuję” bez końca, wylogowanie bez reakcji.

### S-2 · minor · znane · Porzucona pierwsza kopia, która zdąży się udać, uruchamia synchronizację porzuconego folderu – telefon kończy „gotowy” na folderze B z danymi folderu A
- Gdzie: `src/mobile/phone.ts:553-560` (`firstSync` po `engine.pull` bezwarunkowo woła `startSync(folder)` i ustawia `phase: 'ready'`);
  `:602-609` (`forgetMirror`: `stopSync` → `endFirstRun` → `close` / `reset` / `clear`); `:709-710` (`signOut` – ta sama kolejność).
- Scenariusz: pierwsza kopia folderu A trwa, `chooseFolder(B)` czeka w `endFirstRun` na jej koniec; kopia A kończy się powodzeniem
  i startuje harmonogram A już po `stopSync()`. Jego przebieg pobiera folder A do lustra czyszczonego dla B i zapisuje stan
  (link delty A, `lastPull`). Pierwsza kopia B widzi `fi.json` i link delty, niczego nie pobiera i otwiera folder.
- Dowód: `_proba-S-2` – ten sam scenariusz co test `tests/mobile/phone.test.ts:933-952` („pkt 8 kontrola”), ale wartości telefonu
  (`kv.set` / `kv.remove`) odpowiadają po 5 ms, jak most natywny Preferences. Wynik: 4 zapytania delty starego folderu zamiast 1,
  w lustrze `goals/g1.json` folderu A, brak `goals/g8.json` folderu B, `phase: 'ready'`, `folder: 'Inny'`. Test z repozytorium
  przechodzi tylko dlatego, że atrapa `kv` odpowiada w tym samym takcie.
- Pewność: wysoka co do mechanizmu (próba). Z ekranu dziś nieosiągalne: „Inny folder” i „Spróbuj ponownie” są tylko przy
  nieudanej kopii (`src/mobile/app/Connect.tsx:157-175`), `changeFolder` ustawia fazę `folder`, a wtedy `resumeFirstSync`
  nic nie startuje (`phone.ts:528`); „Wyloguj” jest na ekranie folderu, nie kopii. Dlatego minor.
- Założenia: brak ścieżki z ekranu sprawdziłem po wywołaniach `chooseFolder` / `changeFolder` / `retryFirstSync` (Grep w
  `src/mobile`); nie czytałem wszystkich ekranów.
- Propozycja poprawki: uwaga z `docs/postep.md:37` jest trafna – `endFirstRun` przed `stopSync` w `forgetMirror` i `signOut`,
  oraz znacznik porzucenia sprawdzany w `firstSync` przed `startSync` (porzucona kopia nie ustawia `ready`). Do testu
  kontrolnego dodać opóźnienie `kv`. Koszt S. Każdy przyszły przycisk „Anuluj” / „Inny folder” na ekranie trwającej kopii
  podnosi to do high (dane dwóch folderów pomieszane, usunięcia po id trafiają w folder A).
- Test, który dziś pada: `_proba-S-2` „wartości telefonu po 5 ms (most natywny)”.
- Widoczne dla użytkownika?: dziś nie.

### S-3 · minor · Ponowienie PUT po 5xx wewnątrz klienta: wysłanie, które doszło, wraca jako 412, a poprawka tego samego rekordu zrobiona w czasie czekania staje się kopią `-telefon-`
- Gdzie: `src/mobile/sync/graph.ts:186-197` (ponawia każdą metodę, także PUT, po 500 / 502 / 503 / 504; czeka `Retry-After` do
  120 s); `src/mobile/sync/engine.ts:694-699`, `:738` (`refused()` usuwa skrót wysłania z `sent`), `:83-89`, `:342-355`.
- Scenariusz: telefon wysyła zmianę rekordu, OneDrive ją przyjmuje, ale odpowiada 503 / 504. Klient czeka i wysyła ten sam PUT z
  tym samym `If-Match` – dostaje 412. `refused()` uznaje „to wysłanie nie doszło” i kasuje skrót. Jeśli w czasie czekania
  użytkownik poprawił ten sam rekord, `takeRemote` widzi na OneDrive „cudzą” wersję: plik wraca do pierwszej wersji, poprawka
  ląduje w `…-telefon-<czas>.json`. Bez zmiany w czasie czekania nic złego się nie dzieje (ta sama treść).
- Dowód: `_proba-S-1` „S-proba 3” – `res.copies` = `['goals/g1-telefon-20261021T101500Z.json']`; test kontrolny obok przechodzi.
- Pewność: wysoka co do kodu. Częstość niska: potrzebny błąd 5xx po przyjęciu zapisu i druga zmiana tego samego rekordu w oknie
  1–120 s. Nic nie ginie (obie wersje zostają), ale to dokładnie ten rodzaj fałszywej kopii, który T572 miał usunąć.
- Założenia: prawdziwy Graph bywa odpowiada 5xx po wykonaniu zapisu (znane dla 504) – spr.
- Propozycja poprawki: PUT i DELETE nie ponawiać w `request` po 5xx (zostawić przebiegowi – skrót w `sent` to obsługuje), albo
  po 412 / 409 z ponowionej próby nie wołać `refused()`. Koszt S.
- Test, który dziś pada: `_proba-S-1` „zmiana tego samego rekordu w czasie czekania na ponowienie nie robi kopii -telefon-”.
- Widoczne dla użytkownika?: tak – pytanie o konflikt na komputerze, choć drugiego urządzenia nie było.

### S-4 · minor · Przerwy po porażkach nie działają: takt 30 s i każda zmiana je omijają, `Retry-After` powyżej 120 s nie jest honorowane
- Gdzie: `src/mobile/sync/scheduler.ts:121` (takt woła `syncNow()` bez względu na `failures`), `:143-151` (`kick()` kasuje zegar
  przerwy i ustawia 1,5 s), `:242-266`, `:252-254` (`RootGoneError` „bez ponowienia” – takt i tak ponawia);
  `src/mobile/sync/graph.ts:190` (`Math.min(after, 120)`).
- Scenariusz: OneDrive nie działa albo ogranicza. Zamiast 10 / 30 / 60 / 120 s przebiegi idą po 10 s, a potem co 30 s bez końca
  (każdy z 4 ponowieniami żądania). Przy 429 z `Retry-After: 300` zmiana zapisana na telefonie pyta ponownie po 1,5 s.
- Dowód: `_proba-S-1` „S-proba 4”: 12 przebiegów w 5 minut zamiast najwyżej 5; `kick()` po 429 – drugie zapytanie delty po 2 s.
- Pewność: wysoka. Skutek mały przy jednym użytkowniku; Microsoft zastrzega, że ignorowanie `Retry-After` wydłuża ograniczenie.
- Założenia: brak.
- Propozycja poprawki: jak RD (`nextAllowedAt`): takt i `kick()` nie startują przebiegu przed końcem przerwy; `Retry-After` z
  ostatniego 429 / 503 przenoszony do harmonogramu w całości. Koszt S.
- Test, który dziś pada: `_proba-S-1` oba testy „S-proba 4”.
- Widoczne dla użytkownika?: nie (poza zużyciem danych i baterii przy awarii).

### S-5 · minor · Zejście w tło: wysyłanie czeka za przebiegiem w toku, a aplikacja nie prosi iOS o czas w tle (RD P-13 wdrożone w połowie)
- Gdzie: `src/mobile/sync/scheduler.ts:159-165` (`syncNow(true)` przy przebiegu w toku tylko ustawia `againPushFirst`);
  `src/mobile/phone.ts:265-275`; `ios/App/App/AppDelegate.swift:19-22` (puste `applicationDidEnterBackground`);
  `src/mobile/sync/engine.ts:152`, `:397-399` (pełna lista co dobę – zwykle pierwszy przebieg dnia).
- Scenariusz: typowa sesja – otwórz, wpisz wydatek, zamknij. Jeśli przy zamknięciu trwa przebieg (pierwszy po otwarciu:
  odnowienie tokenu, a raz na dobę lista całego folderu), wysłanie wpisu czeka na jego koniec. iOS bez
  `beginBackgroundTask` usypia aplikację po kilku sekundach, więc wpis zostaje na telefonie do następnego otwarcia; komputer go
  nie widzi. Nic nie ginie (`sent` chroni przed fałszywą kopią po wznowieniu).
- Dowód: `_proba-S-3` „S-proba 7” – przy wstrzymanej delcie PUT nie wychodzi, dopóki lista nie wróci. Grep `beginBackgroundTask`
  w `ios/App/App`, `src/mobile` i `node_modules/@capacitor` – zero trafień. Komentarz `engine.ts:683-685` zakłada „the background
  has ~30 s” – tyle daje dopiero `beginBackgroundTask`.
- Pewność: wysoka co do kolejności (próba); czas, jaki iOS zostawia WebView bez zadania w tle – z dokumentacji Apple, nie zmierzony.
- Założenia: lista całego folderu rośnie z liczbą plików (ok. 1 KB na pozycję – szacunek, nie pomiar).
- Propozycja poprawki: metoda `FiNative` otwierająca i zamykająca zadanie w tle wokół `foreground(false)` (koszt M – Swift
  kompiluje tylko CI); niezależnie: przebieg, który ma zmiany do wysłania, zaczyna od push także z przodu (`If-Match` pilnuje
  wersji), a delta z `$select` (koszt S, wymaga sprawdzenia na koncie – uwaga już w `docs/postep.md:37`).
- Test, który dziś pada: `_proba-S-3` „syncNow(true) wołane, gdy przebieg stoi na liście zmian”.
- Widoczne dla użytkownika?: tak – wpis z telefonu pojawia się na komputerze dopiero po ponownym otwarciu aplikacji na telefonie.

### S-6 · minor · RD P-8 nieprzeniesione: plik, którego folderu silnik nie umie umiejscowić, znika z lustra przy pełnej liście, a jego zmiana przepada razem z linkiem delty
- Gdzie: `src/mobile/sync/engine.ts:491-493` (`rel == null` → `continue` przed `seen.add`), `:505-509` (pełna lista usuwa
  wszystko spoza `seen`), `:623` (link delty zapisywany bezwarunkowo).
- Scenariusz: Graph poda `parentReference.id` w postaci, której `idOf` nie sprowadza do znanej (FI wyrównuje tylko wielkość liter –
  `graph.ts:38`). Pełna lista (raz na dobę, po 410) usuwa wtedy z lustra każdy taki plik, a delta przyrostowa pomija jego zmianę
  i przesuwa link – telefon liczy budżet bez tych rekordów do następnej zmiany pliku. Na OneDrive nic nie ginie.
- Dowód: `_proba-S-1` „S-proba 2” (dwa testy): plik znika z lustra; po zmianie na komputerze telefon trzyma starą treść także po
  kolejnym, czystym pullu. RD ma na to `unplaced` i `deltaLink && (full || !unplaced)` (`regulatedday/src/mobile/sync/engine.ts`).
- Pewność: wysoka co do kodu; wyzwalacza dziś nie znam – na koncie użytkownika id były 3.12 identyczne znak po znaku (wyniki RD).
  W RD medium, bo wtedy nie było jeszcze wyrównania wielkości liter; w FI to obrona na kolejną zmianę postaci id (Graph zmieniał
  ją w latach 2024–2025 i właśnie tak padła pierwsza instalacja).
- Założenia: jak wyżej – hipotetyczna postać id.
- Propozycja poprawki: jak RD – plik bez miejsca nie liczy się jako nieobecny (pełna lista go nie usuwa), a link delty nie jest
  zapisywany, gdy coś zostało bez miejsca; stan mówi „N plików bez folderu”. Koszt S–M.
- Test, który dziś pada: `_proba-S-1` „pełna lista: plik bez znanego folderu nie znika z lustra” i „delta: zmiana pliku…”.
- Widoczne dla użytkownika?: dopiero gdyby wystąpiło – brakujące operacje na telefonie bez komunikatu.

### S-7 · minor · Kopia sprzed 1.22.0 nie ma skrótów `base` i nikt ich nie uzupełnia – ochrona T572 / P-7 nie działa dla plików, które od tamtej pory się nie zmieniły
- Gdzie: `src/mobile/sync/engine.ts:83-89` (`ownVersion` bez `base` i `sent` zwraca `null`), `:498-500` (ta sama wersja – bez
  pobrania, więc bez `base`), `:257-284` (`normalizeIds` wyrównuje id, skrótów nie liczy), `:792-795`, `:342-355`.
- Scenariusz: telefon z kopią pobraną przed 1.22.0 (czyli każdy już używany). Na OneDrive zmienia się sam eTag pliku (zmiana
  nazwy tam i z powrotem, zmiana metadanych – potwierdzone na koncie 3.12 w wynikach RD), a telefon wysyła zmianę albo usunięcie,
  zanim pull poda nowy eTag (wysyłanie przed pobraniem przy zejściu w tło; okno do 30 s z przodu). Usunięcie dostaje 412 i rekord
  wraca na telefon bez słowa; zmiana dostaje 412 i kończy jako kopia `-telefon-`, choć na OneDrive była ta sama treść.
- Dowód: `_proba-S-3` „S-proba 8”: wpis z `base` – usunięcie dochodzi (kontrola przechodzi); ten sam wpis bez `base` – rekord
  zostaje na OneDrive i wraca do lustra.
- Pewność: wysoka co do kodu; rzadkie (wąskie okno, potrzebna zmiana samego eTag).
- Założenia: wpis sprzed 1.22.0 odtworzyłem przez `applyRemote` bez skrótu – tak wygląda `StoredEntry` bez pól `base` / `sent`.
- Propozycja poprawki: uzupełnić `base` tam, gdzie wpis nie jest zmieniony lokalnie i ma treść – w `init()` albo przy
  `sameVersion` w pullu (`base = sha1(e.data)`; treść niezmienionego wpisu jest treścią z OneDrive). Koszt S.
- Test, który dziś pada: `_proba-S-3` „wpis bez `base` (kopia sprzed 1.22.0): usunięcie z telefonu też dochodzi”.
- Widoczne dla użytkownika?: tak, gdy wystąpi – usunięty rekord wraca albo pojawia się konflikt bez drugiego urządzenia.

### S-8 · nit · Drobiazgi (bez weryfikacji; „spr.” – zależy od usługi)
- Gdzie / Scenariusz (każda pozycja osobno):
  1. Folder danych usunięty na OneDrive, a na telefonie nic do wysłania: delta daje 404, stan pokazuje angielskie
     „OneDrive: itemNotFound” i ponawia co 30 s; `RootGoneError` powstaje tylko przy wysyłaniu albo gdy delta sama poda korzeń jako
     usunięty (`engine.ts:404-415`, `:432-433`; `scheduler.ts:256`). W aplikacji z przodu co minutę zapisuje się plik obecności
     telefonu (`host/host.ts:283-286`, `:326`), więc zwykle jest co wysyłać i polski tekst jednak się pojawia. Tak samo trwały
     błąd linku delty inny niż 410 (400) – do dobowej pełnej listy (RD FS-13, spr.).
     Pada: `_proba-S-1` „S-proba 5”.
  2. Element bez eTag zapisywany jako `''` – wysłanie i usunięcie idą wtedy bez `If-Match`, z `replace`
     (`engine.ts:95`, `:681`, `:779`; `graph.ts:332`, `:365`) – RD FV-8, spr.
  3. 401 z hosta plików przy `/content` brane za odrzucony token – stan „zaloguj ponownie” (`graph.ts:180-185`, `:313-323`) –
     RD FS-15, spr.; dotyczy tylko ścieżki zapasowej bez `downloadUrl` z GET po id.
  4. Po 412 bez elementu na OneDrive zostaje stare powiązanie id → ścieżka (`engine.ts:751-754` nie czyści `byId`); spóźnione
     „usunięty” starego elementu zabiera z lustra plik wysłany już jako nowy (`:486-487`) – wraca przy dobowej liście (RD FS-11).
  5. `Vfs.moveEntry` nadpisuje wpis pod ścieżką docelową, także zmieniony lokalnie (`vfs.ts:318-327`; `engine.ts:547-549`). W FI
     komputer nie przenosi plików rekordów na poziomie OneDrive (`writeRecord` pisze nowy i usuwa stary), więc nierealne.
  6. Folder wniesiony do folderu danych przychodzi w delcie bez plików (wyniki RD 3.12) – do dobowej pełnej listy (połowa P-46).
  7. Odpowiedź 410 traktowana zawsze jako „lista od zera”; nagłówek `Location` i rodzaj resynchronizacji pomijane
     (`engine.ts:407-413`) – poprawne, tylko kosztowniejsze.
  8. Pliki `.history/` zapisane przez telefon idą na OneDrive (push nie filtruje `mirrored` – `engine.ts:644-665`), ale z lustra
     nie znikają nigdy (`:39-46`, `:505-509`) – lustro i start (`Vfs.load` czyta całą bazę) powoli rosną.
  9. `tokenRequest`: każda odpowiedź inna niż 200, 429 i 5xx to `SignInError` – także chwilowe 400 (`auth.ts:95-99`);
     `codeFromRedirect` czyta `error` przed sprawdzeniem `state` (`auth.ts:79-80`).
  10. Komentarz `http.ts:148-149` mówi, że `dataType: 'file'` nie jest używane, a linia 160 je ustawia (ścieżka dziś martwa –
      przez `capacitorHttp` idą tylko formularze tokenu).
- Dowód: odczyt kodu we wskazanych liniach; próba tylko dla pozycji 1.
- Pewność: średnia (pozycje 2, 3, 6 zależą od zachowania usługi).
- Założenia: jak w pozycjach.
- Propozycja poprawki: 1 – 404 / 400 delty: sprawdzić `graph.item(rootId)` i zgłosić `RootGoneError` albo zresetować link (S);
  2 – brak eTag traktować jak nieznaną wersję (GET przed wysłaniem) (S); 4 – `byId.delete` starego id w `resolveConflict` (S);
  10 – poprawić komentarz (S). Reszta – przy okazji.
- Test, który dziś pada: `_proba-S-1` „stan mówi po polsku, że folderu nie ma, i nie ponawia w kółko” (pozycja 1).
- Widoczne dla użytkownika?: pozycja 1 – angielski komunikat; reszta nie.

## Zalecenia (nie-błędy)

1. **Skrypt kontrolny na prawdziwym koncie dla FI** (reguła `telefon.md` tego wymaga, w `docs/iphone.md` nie ma wyników; RD ma je
   z 3.12 dla swojego folderu). Do sprawdzenia przy okazji: PUT z `If-Match` na ścieżkę bez pliku (412 / 404 / 201), delta folderu
   w Koszu (404?), element bez eTag, `$select` w delcie z `cTag`, `/content` z przekierowaniem w WKWebView. Koszt M.
2. **Mniej grzeczne atrapy** – każda z prób wyżej wymagała własnej nakładki: `FakeDrive` z pokrętłem „PUT przyjęty, odpowiedź
   5xx”, „rodzic nieznany”, „bez eTag”; uprząż `phone.test.ts` z opóźnieniem `kv` (dziś test „pkt 8 kontrola” niczego nie
   pilnuje – S-2); test `capacitorHttp` (zero pokrycia). Koszt S–M.
3. **Diagnostyka synchronizacji na telefonie** (RD P-16, w FI otwarte): stan pokazuje tylko tekst błędu Graph; status HTTP, kod
   i `request-id` nie są nigdzie zapisywane, a użytkownik nie ma Maca do podglądu WebView. Ostatnie N błędów w wartościach
   telefonu i „Kopiuj diagnostykę” w ustawieniach telefonu. Koszt S–M.
4. **Komunikat „kopia zniknęła”** (RD D851): `navigator.storage.persist()` jest (`phone.ts:186-193`), ale gdy iOS mimo to wyczyści
   bazę, telefon po cichu robi pierwszą kopię od nowa, a niewysłane zmiany przepadają bez słowa. Znacznik „kopia była pełna”
   w wartościach telefonu i jedno zdanie po starcie. Koszt S.
5. **Wysyłanie przed pobraniem zawsze, gdy coś czeka** i **`$select` w delcie** – skraca okno z S-5 i dobową listę. Koszt S.

## Sprawdzone i w porządku

Poprawki RD z obszarów S i V – stan w kodzie FI:

| RD | Stan w FI | Gdzie |
|---|---|---|
| P-1 martwe połączenie IndexedDB | wdrożone | `vfs/idb.ts:92-170` (`PhoneDb`: `onclose`, jedno ponowne otwarcie, `REOPEN_MS`, `retry()`), `StorageError` `:62-80` |
| P-2 `base` / `sent` | wdrożone; luki: S-3 (ponowienie PUT), S-7 (stare wpisy) | `engine.ts:62-89`, `:331-360`, `:677-741` |
| P-3 nieudana paczka zapisu | wdrożone | `vfs/vfs.ts:47`, `:215-228`, `:404`; `engine.ts:619-625`, `:668` |
| P-7 usunięcie po zmianie samego eTag | wdrożone przez `base` (inaczej niż RD); stare wpisy – S-7 | `engine.ts:790-795` |
| P-8 plik bez miejsca | **nie wdrożone** – S-6 | `engine.ts:491-493` |
| P-9 zapis synchronizacji poza kolejką | nie dotyczy – `DataStore.applyExternal` idzie w mutexie magazynu | `main/datastore/store.ts:1267-1272`; `host/host.ts:253-257` |
| P-10 zmiana w przerwie zapisu kopii | wdrożone | `engine.ts:348-355`, `:796-806` |
| P-11 przerwana pierwsza kopia | wdrożone | `phone.ts:199-207`, `:240-244`, `:526-531` |
| P-12 push po nieudanym pullu | wdrożone | `scheduler.ts:64`, `:228-237` |
| P-13 tło | w połowie – S-5 | `scheduler.ts:220-224` |
| P-14 `fetch` bez limitu | wdrożone dla Graph; token – S-1 | `http.ts:94-132` |
| P-15 pula pobrań po błędzie | wdrożone | `engine.ts:569-598` |
| P-16 diagnostyka błędów | nie wdrożone – zalecenie 3 | – |
| P-21 (a) wygasłe logowanie w pierwszej kopii | wdrożone | `phone.ts:562-568`; `Connect.tsx:163-166` |
| P-34 ten sam element dwa razy | wdrożone | `engine.ts:123-130`, `:424`, `:494-495` |
| P-37 token w pęku kluczy | wdrożone | `authStore.ts:81-179`, `:195-228` |
| P-46 przeniesienie poza folder | wdrożone (pełna lista co dobę); „folder wniesiony” – S-8.6 | `engine.ts:152`, `:395-399`, `:505-509` |
| FS-14 `forgetMirror` bez patrzenia na wynik | wdrożone | `phone.ts:481-487`, `:637-644` |
| V-8 `persist()` | wdrożone; komunikatu brak – zalecenie 4 | `phone.ts:186-193` |
| FS-11, FS-13, FS-15, FS-16, FV-8 | otwarte – S-8.4, S-8.1, S-8.3, S-4, S-8.2 | – |

Poza tym sprawdziłem i nie znalazłem błędu:
- Link delty, foldery i `lastPull` zapisywane dopiero po `flushed()`; nieudany pull cofa foldery poznane w pamięci
  (`engine.ts:376-391`, `:619-625`).
- 410 na linku i w środku stronicowania → lista od zera; odpowiedź bez `value` to błąd, nie „pusty folder”
  (`engine.ts:404-415`; `graph.ts:269-274`).
- Błąd pobrania pliku (4xx) to `failed` i `retryDownloads`, nigdy „usunięty”; 404 / 410 przy pobieraniu – tylko gdy plik
  zastępował inny (`engine.ts:582-594`, `:599-608`).
- Plik zmieniony lokalnie, a usunięty na OneDrive – zostaje i idzie jako nowy; nagrobek kontra zmiana z komputera – wraca wersja
  komputera (`engine.ts:363-369`, `:796-806`).
- Push w dwóch przejściach (pliki, potem usunięcia), `held` po odrzuconym wysłaniu pliku danych, `RootGoneError` przy braku
  korzenia (`engine.ts:638-671`, `:704-715`).
- Utracona odpowiedź PUT (brak sieci, limit czasu) – skrót w `sent` zapisany przed wysłaniem, następny przebieg bez kopii
  (`engine.ts:687-700`); odpowiedź DELETE utracona – 404 przy następnym to „gotowe” (`graph.ts:364-370`).
- Id zawsze przez `idOf`, stary stan wyrównywany w `init()` z kasowaniem linku delty (`engine.ts:257-284`).
- Pliki tymczasowe zapisu atomowego nie są zmianą do wysłania (`vfs.ts:142`, `:420`, `:433`); nazwa pliku obecności telefonu
  jest czyszczona (`main/datastore/presence.ts`, `safeMachineName`).
- Nazwy kopii `-telefon-` rozpoznaje komputer dla każdego układu, także `fi.json` (`shared/paths.ts:98-124`).
- `TokenSource`: jedno odnowienie naraz, licznik generacji przy `forget` / `adopt`, zapis w toku czekany; 429 / 5xx i brak sieci
  nie wylogowują (`auth.ts:95`, `:155-200`). Token dostępu tylko w pamięci, token odświeżania w pęku kluczy.
- Kolejność wylogowania i porzucenie kopii znacznikiem `fi.phone.dropCopy`; lustro tylko w pamięci niczego z bazy nie porzuca
  (`phone.ts:144-183`, `:696-751`).
- `syncNow` w trakcie przebiegu – jeden następny przebieg, zatrzymany harmonogram nie startuje kolejnego; `syncWithin` wraca po
  limicie (`scheduler.ts:159-196`).
- Powłoki Node (`node/fs.ts`, `path.ts`, `crypto.ts`) i `background.ts` – bez uwag.
