# Obszar H – gospodarz telefonu, logowanie i ICTTJ na telefonie

Repozytorium `/home/claude/FinancialIntel` @ 3748d62 (1.24.0). Tylko przegląd – żaden plik repozytorium nie został
zmieniony; test próbny uruchomiony i usunięty (`git status --short` pusty), kopia: `docs/przeglad-1.24.0/proby/H/_proba-H-start.test.ts`.

## Pokrycie

**W całości:** `src/mobile/main.tsx`, `phone.ts`, `platform.ts`, `authStore.ts`, `native.ts`, `hostRef.ts`, `background.ts`,
`index.html`; `src/mobile/host/host.ts`, `host/zip.ts`; `src/mobile/sync/auth.ts`; `src/mobile/ictj/phoneIctj.ts`, `copy.ts`,
`find.ts`; `src/mobile/app/PhoneApp.tsx`, `PhoneBackground.tsx`, `notices.ts`, `SignOut.tsx`; `src/shared/ictj.ts`;
`src/main/ictj/reader.ts`, `source.ts`, `locate.ts`; `src/renderer/app/ErrorBoundary.tsx`; `capacitor.config.json`;
`ios/App/App/Info.plist`, `FiNative.swift`, `SceneDelegate.swift`; reguły `telefon.md`, `telefon-sync.md`,
`telefon-pek-kluczy.md`, `telefon-ekrany.md`, `telefon-klawiatura.md`, `ictj.md`, `folder-danych.md`, `dane.md`;
`tests/mobile/phone.test.ts` wiersze 1–335 (uprząż i T570–T576).

**Częściowo:** `src/shared/api.ts` (zgodność sprawdzona typem `const api: FiApi`, `host.ts:453` – nie wiersz po wierszu);
`sync/graph.ts` (`request`, `read`, `content`, `me`, `errorOf`), `sync/engine.ts` (`RootGoneError`, push 404, paczki
pobierania), `sync/scheduler.ts:240-265`, `sync/http.ts` (`REPLY_MS`); `app/Connect.tsx` (ekran logowania i pierwszej kopii
126–180), `app/Shell.tsx` (importy, pasek „Zaloguj ponownie”, montowanie planera i tła); `src/main/index.ts` (`insideIctj`,
otwarcie 700–716), `src/main/datastore/store.ts:470-482`; `src/shared/calc/goals.ts:82-142`, `src/shared/notifyPlan.ts`
(fragmenty), `src/renderer/store/data.ts:73-78`, `notifier.ts:63,147`; `docs/iphone.md` (60–71, 130–147),
`docs/decyzje.md` (D109–D111), `docs/postep.md` (1–125); testy `auth`, `phone-auth-storage` (195–224), `platform-native`,
`host`, `background` – nazwy przypadków; `fakeGraph.ts` (`guard`, `/me`); RD `docs/przeglad-telefonu-wyniki.md` (tabela P,
sekcje H i A), RD `src/mobile/main.tsx:36-71` @ 44bc486; `node_modules`: `@capacitor/app` `AppPlugin.swift:55,63`,
`@capacitor/ios` `CAPPlugin.m:14-91`, `@capacitor/local-notifications` `LocalNotificationsPlugin.swift:472`.

**Nie czytane:** `ios/App/App/AppDelegate.swift`, `project.pbxproj`, storyboardy (tylko istnienie); `tests/mobile/ictj-copy`,
`ictj-find`, `ictj-phone`, `sync*`, `odpornosc-fixes`, `phone-ie-screens` (znam je tylko z reguł); ekrany `PhoneSettings`,
`PhoneScreens`, `PhoneBridge` (tylko grep); E2E `tests/e2e-mobile`. Zachowania na prawdziwym iPhonie (kolejność
`browserFinished` / `appUrlOpen`, czas w tle) – niesprawdzalne tutaj.

## Znaleziska

### H-1 · medium · Ponowny start z przerwaną pierwszą kopią: pusty ekran przez całą resztę kopii
- **Gdzie:** `src/mobile/main.tsx:24`, `:30` (ekrany montowane dopiero po `startPhone`); `src/mobile/phone.ts:240-244`
  (`await runFirstSync(folder)` w `startPhone`); `src/mobile/index.html:11` (pusty `#root`). Ekran postępu, który się nie
  pokaże: `src/mobile/app/PhoneApp.tsx:31`, `src/mobile/app/Connect.tsx:145-154`.
- **Scenariusz:** pierwsza kopia folderu trwa długo (sama aplikacja mówi „Przy dużej historii trwa to kilka minut” –
  `Connect.tsx:145`); użytkownik przełącza aplikację, iOS ją zabija (albo zamyka ją sam). Przy następnym otwarciu
  `copyDone` jest fałszem (brak `lastPull`, `phone.ts:199-207`), więc `startPhone` czeka na całą resztę kopii
  (`phone.ts:244` → `firstSync` → `engine.pull`, `:553`). Faza 'first-sync' z postępem jest ustawiana (`:539`, `:553`), ale
  nikt jej nie rysuje: `mount()` (`main.tsx:30`) czeka na `startPhone` (`main.tsx:24`), a strona ma pusty `#root`. Przez cały
  ten czas (minuty; przy słabej sieci każde zapytanie do 60 s – `sync/http.ts:47`, `Retry-After` do 120 s –
  `sync/graph.ts:186-196`) ekran jest pusty i ciemny (`capacitor.config.json` `backgroundColor`): bez postępu, bez
  „Spróbuj ponownie”, „Inny folder”, „Wyloguj”. Naturalna reakcja – ponowne zabicie aplikacji – zaczyna to samo od nowa
  (pobrane pliki zostają, więc w końcu kopia dochodzi).
- **Dowód:** test próbny H-1: po `brokenOff()` pobrania zatrzymane (`holdRequests(/__download/)`), `launch()` bez czekania;
  `state().phase === 'first-sync'`, a `startPhone` po 200 ms nadal nie wrócił (`startedWhileCopying === false`); wrócił dopiero
  po puszczeniu pobrań (faza 'ready'). Ta sama kopia po zalogowaniu idzie bez czekania (`void runFirstSync`, `phone.ts:451`)
  – tam ekran jest. RD ma to już rozwiązane: `mount()` przed `startPhone` (RD `src/mobile/main.tsx:46-47`, potem `:62`).
- **Pewność:** wysoka (kod + test).
- **Założenia:** kopia dłuższa niż chwila (duży folder – osobny plik na operację – albo wolna sieć). Bez sieci `firstSync`
  kończy się od razu i ekran „Pobieranie przerwane” się pokazuje (`tests/mobile/phone.test.ts:278-285`) – ten przypadek działa.
- **Propozycja poprawki:** w `startPhone` `void runFirstSync(folder)` zamiast `await` (jak `signIn`, `phone.ts:451`) – start
  wraca z fazą 'first-sync', `mount()` pokazuje `FirstSyncScreen` z postępem; albo wzorem RD `mount()` przed `startPhone`
  (`PhoneApp` ma już fazę 'starting' → `Splash`, `PhoneApp.tsx:28`). Testy, które po `await launch()` oczekują od razu
  'ready' (`phone.test.ts:287-294`), dostają `vi.waitFor`. Koszt S.
- **Test, który dziś pada:** `_proba-H-start.test.ts` › „H-1: start z przerwaną pierwszą kopią › startPhone wraca, zanim
  kopia się skończy…” – `AssertionError: expected false to be true`.
- **Widoczne dla użytkownika?** Tak – pusty ekran na minuty przy wznowieniu pierwszej kopii.

### H-2 · minor · `/me` bez odpowiedzi przy logowaniu: inne konto przyjęte przy zachowanym folderze (RD A-6 – nie przeniesione)
- **Gdzie:** `src/mobile/phone.ts:420-425` (błąd `/me` połknięty; komentarz „the account is checked when Graph answers” –
  nigdzie później nie jest: `accountId` czytany tylko w `:432` i `:439`), `:432` (porównanie tylko przy `me?.id`), `:439`
  (`adopt(..., me?.id ?? before?.accountId ?? null)` – token nowego konta zapisany z id starego).
- **Scenariusz:** logowanie wygasło (pasek „Zaloguj ponownie”, `app/Shell.tsx:111`) albo pierwsza kopia ma stan 'auth';
  w oknie Microsoft (`prompt: 'select_account'`, `sync/auth.ts:71`) użytkownik z dwoma kontami wybiera niewłaściwe, a `GET /me`
  akurat nie dochodzi (zerwana sieć albo limit czasu – 5xx ma 4 ponowienia, `graph.ts:161`, `:186-196`, więc rzadko).
  Logowanie przechodzi, zapis: `{ accountId: <stare konto>, account: null }`. Synchronizacja z tokenem innego konta dostaje
  403/404 na folderze pierwszego konta → stan 'error' (tylko 401 to `AuthError`, `graph.ts:180-185`), przy wysyłaniu
  `RootGoneError` „Folderu danych nie ma już na OneDrive (usunięty albo przeniesiony do Kosza)…” (`sync/engine.ts:178`,
  `:704-709`) – mylące. Pasek „Zaloguj ponownie” się nie pojawia (stan nie 'auth'), więc jedyne wyjście to „Wyloguj”
  z „N zmian przepadnie”. Ta sama luka przy pierwszym logowaniu bez `/me` (zapisane `accountId: null` – późniejsze logowanie
  innym kontem nie ma z czym porównać; dokładnie RD A-6).
- **Dowód:** test próbny H-2: kontrola (`/me` odpowiada, `drive.userId = 'user-2'`) – odmowa „…jest na koncie…” (przechodzi);
  z `offlineMatch = /^GET \S+\/me\?/` – `signIn` zwraca `true`, faza 'ready', `fi.phone.auth` =
  `{"accountId":"user-1","account":null,…}`.
- **Pewność:** wysoka co do mechanizmu; prawdopodobieństwo niskie (dwa zbiegi okoliczności).
- **Założenia:** Graph odmawia tokenowi drugiego konta 403/404 (nie 401) na elemencie pierwszego – zachowanie OneDrive
  Personal, nieprzetestowane na prawdziwym koncie.
- **Propozycja poprawki:** gdy jest zachowany folder albo zapisane `accountId`, brak `me.id` = odmowa („Nie udało się
  sprawdzić konta – spróbuj ponownie”), nic nie przyjęte; przy pierwszym logowaniu – ponowić `/me` przed `adopt`. Koszt S.
- **Test, który dziś pada:** `_proba-H-start.test.ts` › „H-2 (RD A-6)… › inne konto, a /me przerwane siecią…” – `expected true
  to be false`.
- **Widoczne dla użytkownika?** Tak – mylący komunikat „folderu nie ma”, synchronizacja stoi.

### H-3 · minor · Obcy `financialintel://auth` czeka do następnego logowania; `error_description` czytany przed `state` (RD A-5 – nie przeniesione)
- **Gdzie:** `src/mobile/sync/auth.ts:79-80` (najpierw `error`, potem `state`); `src/mobile/platform.ts:168-173` (słuchacz
  `appUrlOpen` dodawany dopiero przy logowaniu, przyjmuje każdy adres z prefiksem `REDIRECT_URI`); Capacitor:
  `node_modules/@capacitor/app/ios/Sources/AppPlugin/AppPlugin.swift:55,63` (`retainUntilConsumed: true`),
  `node_modules/@capacitor/ios/Capacitor/Capacitor/CAPPlugin.m:48`, `:54-61`, `:82-91` (zdarzenie bez słuchacza zatrzymane
  i oddane pierwszemu nowemu słuchaczowi).
- **Scenariusz:** (a) strona albo inna aplikacja otwiera `financialintel://auth?error=x&error_description=<dowolny tekst>`,
  gdy aplikacja się nie loguje – zdarzenie czeka; przy następnym „Zaloguj” słuchacz dostaje je od razu, zamyka okno Microsoft,
  a ekran logowania pokazuje obcy tekst jako błąd (np. „Konto zablokowane – zadzwoń…”). (b) bez złej woli: przekierowanie,
  które przyjdzie po 800 ms od `browserFinished` (`platform.ts:175`), zostaje w kolejce – kolejna próba od razu kończy się
  „Odpowiedź logowania nie pasuje do tej próby”. Kod nigdy nie jest przyjęty (`state` + PKCE) – szkoda to fałszywy komunikat
  i zmarnowana próba.
- **Dowód:** test próbny H-3: `codeFromRedirect` z obcym `error_description` i złym `state` → komunikat = obcy tekst
  („Konto zablokowane – zadzwoń pod 000 000 000”); kod Capacitor jak wyżej.
- **Pewność:** wysoka dla (a); średnia dla (b) (kolejność zdarzeń iOS niesprawdzona na urządzeniu).
- **Propozycja poprawki:** w `codeFromRedirect` najpierw `state`, potem `error`; słuchacz w `platform.signIn` pomija adres
  z obcym `state` (zna go z adresu `authorize`) zamiast kończyć próbę. Koszt S.
- **Test, który dziś pada:** `_proba-H-start.test.ts` › „H-3 (RD A-5)…” – `expected 'Konto zablokowane – zadzwoń pod 000 0…'
  to match /nie pasuje do tej próby/`.
- **Widoczne dla użytkownika?** Tak.

### H-4 · minor · Wylogowanie zostawia zaplanowane powiadomienia z nazwami płatności i kwotami (do 7 dni)
- **Gdzie:** `src/mobile/phone.ts:696-751` (`signOut` – nic o powiadomieniach); plan tylko z `NoticePlanner`
  (`src/mobile/app/notices.ts:104-130`, `planNotifications` – `:121`), montowanego wyłącznie w fazie 'ready'
  (`src/mobile/app/Shell.tsx:325`); anulowanie tylko w `plan` / `show` (`src/mobile/platform.ts:112`, `:120-121`); treść
  radaru z nazwą, kwotą i notatką (`src/shared/notifyPlan.ts:114-115`), do 60 sztuk (`:41`) na 7 dni (`notices.ts:21`). Klucze
  `fi.phone.planned` i `fi.notify.sent` w `localStorage` (`notices.ts:22-23`) też zostają.
- **Scenariusz:** użytkownik wylogowuje się (zmiana konta, oddanie telefonu; instrukcja obiecuje, że „Wyloguj … usuwa
  z telefonu konto, kopię folderu i wybór folderu ICTTJ” – `docs/iphone.md:137-138`). Po przeładowaniu faza 'signin' –
  planer się nie montuje, plan zostaje. Przez do 7 dni iOS pokazuje (także na ekranie blokady) „Odprawę poranną”, „Raport
  wachty dnia” i dni radaru z nazwami płatności i kwotami wylogowanego budżetu.
- **Dowód:** kod; grep – `notifications.plan` wołane tylko w `phone.ts:775` (`planNotifications`), `getPending` / `cancel`
  tylko w `platform.ts:112`, `:120-121`; `SignOut.tsx:20-30` też nic nie anuluje. Bez testu próbnego.
- **Pewność:** wysoka.
- **Propozycja poprawki:** w `signOut`, po udanym usunięciu logowania, `await c.platform.notifications.plan([]).catch(…)`
  (pusty plan anuluje wszystkie oczekujące – `platform.ts:120-121`) i usunięcie `fi.phone.planned` / `fi.notify.sent`. Koszt S.
- **Test, który dziś pada (nie uruchomiony):** w `phone.test.ts` atrapa `notifications.plan` jako `vi.fn` dostępna z testu;
  po `connect()` i `signOut({})` oczekiwać wywołania z `[]` – dziś zero wywołań.
- **Widoczne dla użytkownika?** Tak.

### H-5 · medium · Telefon przyjmuje folder FI leżący w folderze ICTTJ i wysyła do niego zmiany (brak odpowiednika `insideIctj`)
- **Gdzie:** `src/mobile/phone.ts:461-506` (`chooseFolder` sprawdza tylko `fi.json`, `:471-475`; w `phone.ts` nie ma żadnego
  `journal`); komputer: `src/main/index.ts:707-708` i `:912-914` (folder albo jego rodzic z `journal.json` odrzucony: „To
  folder danych ICT Trade Journal – Financial Intel nigdy w nim nie zapisuje”); reguły: `folder-danych.md` („Folder ICTTJ
  nigdy nie jest folderem danych…”), `telefon.md` (granica obowiązuje też na telefonie).
- **Scenariusz:** folder ICTTJ (z `journal.json`) obejmuje folder FI – np. ICTTJ ustawiony na `OneDrive/Finanse`, FI
  w `OneDrive/Finanse/FinancialIntel`, albo folder FI przeniesiony na OneDrive do folderu ICTTJ. Komputer odmawia takiego
  folderu; telefon go wybiera (wpisana ścieżka albo zapisany wcześniej po id), robi kopię i wysyła do niego rekordy,
  obecność `.presence/…` i kopie `-telefon-` – zapisy pod folderem ICTTJ.
- **Dowód:** test próbny H-5 (`ICT Trade Journal/journal.json`, `ICT Trade Journal/FinancialIntel/fi.json`,
  `drive.guard('ICT Trade Journal')`): `chooseFolder` → `true`, faza 'ready', `drive.writesInto` =
  `["PUT ICT Trade Journal/FinancialIntel/goals/g1.json"]`.
- **Pewność:** wysoka co do braku sprawdzenia; prawdopodobieństwo układu niskie.
- **Założenia / waga:** medium, nie high/critical: formalnie to granica ICTTJ (reguła projektu), ale telefon pisze tylko pliki
  FI w podfolderze FI – żaden plik ICTTJ nie jest zmieniany ani usuwany (push obejmuje tylko zmienione pliki lustra FI) –
  a układ powstaje wyłącznie ręcznie i komputer go wtedy już odrzuca. Jeśli każdy zapis pod folderem ICTTJ liczyć jako
  naruszenie granicy, według skali briefu byłby to high (rzadki, ale prawdziwy przypadek).
- **Propozycja poprawki:** w `chooseFolder` (i przy starcie dla zapisanego folderu) sprawdzić sam folder
  (`itemUnder(item.id, 'journal.json')`) i rodziców do korzenia (po `parentReference`) – odmowa tym samym tekstem co komputer.
  Uwaga poza obszarem H (do obszaru folderu danych): komputer przepuszcza folder, w którym są jednocześnie `fi.json`
  i `journal.json` – `DataStore.inspect` zwraca 'data' przed 'ictj' (`src/main/datastore/store.ts:477-478`), a `insideIctj`
  zaczyna od rodzica (`index.ts:913`). Koszt S–M.
- **Test, który dziś pada:** `_proba-H-start.test.ts` › „H-5: folder FI wewnątrz folderu ICTTJ…” – `expected true to be false`.
- **Widoczne dla użytkownika?** Nie wprost (zapisy widać tylko na OneDrive; komputer w tym czasie odmawia folderu).

### H-6 · minor · „Folder logów” na telefonie nic nie robi; telefon nie ma żadnego dziennika (RD P-16 – nie przeniesione)
- **Gdzie:** `src/mobile/host/host.ts:530` (`openLogs: call('openLogs', () => undefined)`); przycisk
  `src/renderer/app/ErrorBoundary.tsx:54-56`, którym telefon owija całe okno (`src/mobile/app/PhoneApp.tsx:33`).
- **Scenariusz:** widok telefonu rzuca błąd → „Ten widok napotkał błąd” z „Folder logów”; dotknięcie nic nie robi, bez słowa
  (wbrew „Nic po cichu”, `ui.md`). Błędy telefonu idą tylko do `console.*` (np. `phone.ts:726`, `:755`), których w wydaniu na
  iPhonie nikt nie zobaczy – diagnoza kłopotów synchronizacji wymaga Maca z Safari. Inne ciche metody (`showInFolder`,
  `showPath`, `rescan`, `host.ts:525-534`, `:563`) są tylko na ekranach komputera, których telefon nie montuje.
- **Dowód:** kod.
- **Pewność:** wysoka.
- **Propozycja poprawki:** na telefonie `openLogs` odrzuca z `PC_ONLY` (toast z powodem) albo `ErrorBoundary` bez tego
  przycisku przy `platform: 'ios'`; dziennik – w Zaleceniach. Koszt S.
- **Test, który dziś pada (nie uruchomiony):** `await expect(host.api.openLogs()).rejects.toThrow()` – dziś się rozwiązuje.
- **Widoczne dla użytkownika?** Tak.

## Zalecenia (nie-błędy)

- **Dziennik telefonu (RD P-16, D840)** – zwijany „Dziennik synchronizacji” z „Kopiuj” (ok. 200 wpisów, bez tokenów
  i treści plików), zasilany z `onError` harmonogramu i błędów startu/wylogowania. Koszt M.
- **ASWebAuthenticationSession zamiast SFSafariViewController + własnego schematu (RD A-8)** – bez pytania iOS „Otworzyć
  w…?” i bez możliwości przechwycenia schematu przez inną aplikację (token i tak chroni PKCE). Zmiana natywna (Swift tylko
  w CI). Koszt M.
- **„Prywatność” w `docs/iphone.md:132-138` (RD A-9):** dopisać, że „Wyloguj” nie unieważnia tokenu po stronie Microsoft,
  i jak odebrać dostęp po zgubieniu telefonu (usunięcie zgody aplikacji „Financial Intel iPhone” na koncie Microsoft albo
  zmiana hasła); po poprawce H-4 – że wylogowanie czyści też zaplanowane powiadomienia. Koszt S.
- **Krok 4 instrukcji (RD A-7, `docs/iphone.md:69`)** – „przepływy klienta publicznego” potrzebne tylko skryptowi kontrolnemu
  z kodem urządzenia (`telefon.md`); RD zostawił krok. Warto dopisać, że po sprawdzeniu można je wyłączyć (według RD PKCE
  ich nie wymaga – RD oznaczył to jako niesprawdzone). Koszt S.
- **Folder ICTTJ rozpoznawany tylko po nazwie pliku** (`ictj/find.ts:50`, automatyczny wybór jedynego trafienia –
  `ictj/phoneIctj.ts:217-220`, zgodnie z D109; komputer też patrzy tylko na nazwę – `store.ts:478`): jedyny obcy
  `journal.json` na głębokości ≤ 2 zostałby użyty; pusta migawka ma status 'ok', więc `phoneWritesReady` puszcza zapisy
  w tle bez czekających wypłat (`background.ts:4-6` mówi, czemu to ważne dla zamrażania dni). Cele są bezpieczne
  (`syncIctjGoals(null)` nic nie zmienia – `goals.ts:83-85`). Tanie wzmocnienie: znacznik ICTTJ w treści `journal.json` albo
  wymóg `payouts/` / `forecasts/`; ewentualnie jednorazowe „Znaleziono … – użyć?”. Koszt S.
- **Sprawdzić na iPhonie przy odbiorze:** kolejność `browserFinished` / `appUrlOpen` (próg 800 ms, H-3 b), czas w tle bez
  `beginBackgroundTask` (RD H-5 – wysłanie przy zejściu w tło), wyszukiwanie `journal.json` na prawdziwym OneDrive (już
  w „Uwagach na później” 1.24.0). Koszt S.

## Sprawdzone i w porządku

- **Granica ICTTJ (pobieranie):** klient ICTTJ zbudowany nad `getOnly` (`phone.ts:221-223`, `ictj/copy.ts:89-94`) – każde
  zapytanie inne niż GET odrzucone przed siecią; kopia ICTTJ w stanie synchronizacji (`ICTJ_COPY_KEY`, `copy.ts:175`, `:213`),
  nigdy w lustrze `/fi`; wybór ICTTJ tylko w wartościach telefonu i kasowany przy wylogowaniu (`phoneIctj.ts:349-353`);
  folder wpisany ręcznie musi mieć `journal.json` (`find.ts:123-132`). Jedyna znaleziona droga zapisu pod folderem ICTTJ to H-5.
- **Te same liczby co komputer:** migawka z jednego `ictjSnapshotOf` (`src/shared/ictj.ts:208-255`) dla czytnika komputera
  i kopii telefonu; różnice celowe (T603): 404 = pusto (`copy.ts:131`), nieudany odczyt zostawia ostatnią dobrą migawkę
  z ostrzeżeniem (`copy.ts:222-224`). `forgetKept` nie gubi zapisu kopii – `keptFor` zeruje `stored` przy ponownym
  wczytaniu (`copy.ts:181`, `:188-192`).
- **Zapisy w tle:** `phoneWritesReady` wymaga przebiegu po powrocie do przodu i świeżego odczytu ICTTJ, gdy budżet go używa
  (`background.ts:27-32`); `okAt` tylko przy odczycie pełnym (`phoneIctj.ts:179`); telefon nie startuje gry, trzyma dni
  czekające na bank i nie wybiera scenariusza (`PhoneBackground.tsx:29-30`). Wylogowanie nie woła `host.flush()`, ale
  autozapis okna idzie po 400 ms (`renderer/store/data.ts:73`) – zanim padną dwa dotknięcia „Wyloguj”; zejście w tło
  zapisuje okno i lustro przed wysłaniem (`phone.ts:265-275`).
- **Logowanie:** PKCE S256 z losowym weryfikatorem (`sync/auth.ts:55-59`), `state` na próbę (`phone.ts:414`, `auth.ts:80`),
  słuchacz sprawdza prefiks przekierowania i jest zdejmowany po próbie (`platform.ts:162-173`); 429/5xx przy tokenie nie
  wylogowuje (`auth.ts:94-95`); `TokenSource` z licznikiem generacji (`auth.ts:121-201`); inne konto przy zachowanym folderze
  odrzucone, gdy `/me` odpowiada (`phone.ts:432-437`, test `phone-auth-storage.test.ts:199-215` i kontrola w teście próbnym).
- **Token i wylogowanie:** pęk kluczy `AfterFirstUnlockThisDeviceOnly`, usługa `app.financialintel.ios.secret`
  (`FiNative.swift:26-31`, `:67`); wylogowanie w dobrej kolejności – synchronizacja, pierwsza kopia, czytnik ICTTJ, token,
  zapis logowania, wybór ICTTJ, znacznik porzucenia, folder, kopia (`phone.ts:707-749`), konto z `fi.phone.account` usuwane
  (`authStore.ts:147`); nieudane usunięcie logowania wznawia czytnik i synchronizację (`phone.ts:716-723`).
- **iOS:** jedyny schemat `financialintel` (`Info.plist:26-28`), brak wyjątków ATS (`NSAppTransportSecurity` nie występuje),
  `.ipa` w konfiguracji Release (`.github/workflows/ci.yml:412`).
- **Kontrakt `window.fi`:** obiekt typowany `const api: FiApi` (`host.ts:453`) – brak rozjazdu z `api.ts` przy kompilacji;
  funkcje tylko komputera odrzucają z `PC_ONLY` (`host.ts:33`, `:450`).
- **Cykl życia:** start bez sieci z gotową kopią – od razu 'ready' z lustra (`phone.ts:240-243`); powrót do przodu –
  `noteFront`, `db.retry`, harmonogram, wznowienie przerwanej kopii (`phone.ts:256-263`); pierwsza kopia jedna naraz
  (`phone.ts:517-523`); odczyt i szukanie ICTTJ jedno naraz z generacjami (`phoneIctj.ts:165-192`, `:330-337`).
- **Powiadomienia:** plan zastępuje wszystkie oczekujące (`platform.ts:118-125`); bez dźwięku (brak `sound` –
  `platform.ts:113`, `:124`; wtyczka ustawia dźwięk tylko dla niepustej nazwy – `LocalNotificationsPlugin.swift:472`), jak
  główne powiadomienia komputera (`renderer/store/notifier.ts:147`, `silent: true`).

### Odniesienie do RegulatedDay (obszary H i A)

| RD | Krótko | W FI |
| --- | --- | --- |
| H-1 → P-4 | ciche powiadomienia z tła (`noteIdle` przed planem) | nie dotyczy – FI nie ma `noteIdle`, powiadomienia celowo ciche (wyżej) |
| H-2 → P-35 | dni sprzed 98 dni bez sieci | nie dotyczy (pełne lustro `.json`) |
| H-3 → P-20 | `close()` nie czeka na pobieranie na żądanie | nie dotyczy (brak pobierania na żądanie) |
| H-4 → P-36 | nieudany odczyt IndexedDB przy starcie → 'signin' | naprawione – lustro w pamięci (`phone.ts:174-181`) |
| H-5 | czas w tle bez `beginBackgroundTask` | jak w RD – do sprawdzenia na urządzeniu |
| H-6 | plan „dany iOS” bez zgody; „pokazane” bez pokazania | forma ta sama (`notices.ts:121-122` po `plan`, który bez zgody wraca bez planu – `platform.ts:122`; `host.ts:621` przed `show`), skutek żaden – oba tory zależą od tej samej zgody |
| H-7 (FV-12) | „N zmian przepadnie” bez kolejki edycji | bez skutku w FI (autozapis 400 ms, brak dziennika) |
| H-8 | telefon przejmuje prowadzenie przy długim pierwszym pullu | nie dotyczy – `pulledAt ≥ frontAt` (`background.ts:28`) |
| H-9 | słuchacz pierwszego planu po wczytaniu lustra | bez skutku – `frontAt` ustawiony na starcie (`phone.ts:226`, `:233`) |
| H-10 | dotknięcie powiadomienia | nie sprawdzane szczegółowo (`host.ts:624-639`) |
| H-11, H-12 | `mailto:`, dźwięk 'default' | nie dotyczy |
| H-13 (V-8) | `storage.persist()` | naprawione (`phone.ts:186-193`) |
| A-1 → P-5 | wylogowanie kasuje niewysłane | naprawione (`SignOut.tsx:20-30`, `phone.ts:698-706`) |
| A-2 | postać `/me.id` | RD: stała; FI porównuje dokładnie (`phone.ts:432`) |
| A-3 → P-37 | token w Preferences | naprawione (pęk kluczy) |
| A-4 → P-21 | ślepa uliczka szukania folderu / pierwszej kopii | naprawione („Spróbuj ponownie”, „Inny folder” – `Connect.tsx:157-175`; samo wznowienie – `phone.ts:526-531`) |
| A-5 | stary adres `…://auth`; `error` przed `state` | **jest – H-3** |
| A-6 | `/me` bez odpowiedzi → inne konto przejmuje folder | **jest – H-2** (złagodzone tylko przy znanym `accountId`) |
| A-7 | krok 4 instrukcji | jak RD (RD zostawił) – Zalecenie |
| A-8 | SFSafariViewController + schemat | jak RD – Zalecenie |
| A-9 | „Prywatność” w instrukcji | częściowo (pęk kluczy opisany) – Zalecenie |
| P-11 | przerwana pierwsza kopia | „nie otwiera jak gotowej” naprawione (`phone.ts:199-207`); pusty ekran przy wznowieniu – **H-1** |
| P-16 | dziennik telefonu | nie przeniesione – **H-6** i Zalecenie |

### Testy próbne

Plik `tests/mobile/_proba-H-start.test.ts` (uprząż skopiowana z `tests/mobile/phone.test.ts:8-219`), uruchomiony
`npx vitest run … --reporter=dot` i usunięty z repozytorium; kopia: `docs/przeglad-1.24.0/proby/H/_proba-H-start.test.ts`.
Wyniki: H-1, H-2, H-3, H-5 – czerwone (opisane wyżej), kontrola H-2 (`/me` odpowiada) – zielona.
