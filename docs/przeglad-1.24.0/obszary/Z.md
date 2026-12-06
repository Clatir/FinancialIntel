# Obszar Z – zgodność kodu z dokumentami i porządek w dokumentach

## Pokrycie

- **Przeczytane w całości:** `CLAUDE.md`, `docs/specyfikacja.md`, `docs/iphone.md`, `docs/postep.md`,
  `docs/decyzje-techniczne.md` (T562–T619), `.claude/rules/telefon.md`, `telefon-sync.md`, `telefon-ekrany.md`,
  `telefon-klawiatura.md`, `telefon-pek-kluczy.md`, `dane.md`, `folder-danych.md`, `wydanie.md`; `src/mobile/phone.ts`,
  `src/mobile/main.tsx`, `src/mobile/app/SignOut.tsx`, `src/renderer/lib/tapGuard.ts`, `README.md`; RD
  `docs/przeglad-telefonu-wyniki.md` – sekcje „Potwierdzone”, „Critical i high”, „Sporne”, „Do sprawdzenia”, „Obalone”,
  „Uwagi na później” (linie 1–275, 375–492).
- **Częściowo:** `src/mobile/sync/engine.ts` (linie 280–809 – pull, push, takeRemote, pushRemoval), `sync/scheduler.ts`
  (180–275), `sync/graph.ts` (fragmenty: retry, `isItemError`, `search`, `AuthError`), `app/Shell.tsx` (36–329),
  `app/PhoneSettings.tsx` (180–329), `host/host.ts` (Grep: close, applyExternal), `vfs/idb.ts` (Grep), `main/datastore/store.ts`
  (applyExternal, mergeConflict), `docs/plan.md` (60–137), `docs/decyzje.md` (D88, D92, D98, D103, D107–D111),
  `docs/format-folderu.md` (1–64 + spis sekcji; zgodność ze schematami sprawdza test – uruchomiony), `CHANGELOG.md` (1.20.0–1.24.0),
  archiwum `postep-od-1.15.4.md` (tylko punkty „Otwarte” / „Uwagi na później”), RD `postep.md` (1–125),
  RD `decyzje-techniczne-T4000-T4899.md` (T4400–T4497, wiersze tabeli).
- **Nie sprawdzone:** `.claude/agents/*.md` i skill `etap` – tylko automatyczne sprawdzenie martwych odwołań i Grep po
  „rund”; RD `.claude/rules/telefon*.md` (nie czytałem – lekcje RD brałem z T4400–T4497); ekrany renderera używane na
  telefonie pod kątem P-24…P-32, P-39, P-41 (RD-owe ekrany, w FI inne – tylko oznaczone); obecność telefonu na PC (P-38);
  raport D108 (artefakt poza repozytorium).
- Uruchomione: `node scripts/check-context.mjs` (wynik niżej), `npx vitest run tests/unit/format-folderu.test.ts` (7/7).
  `git status --short` – pusty.

## Znaleziska

### Z-1 · medium · Rekord usunięty na komputerze, a zmieniony na telefonie, wraca po cichu (lekcja RD D885 niewdrożona)
- Gdzie: `src/mobile/sync/engine.ts:362-369` (`dropRemote`: `e.dirty > 0 && e.data ? setMeta(abs, null)`), skutek w
  `pushFile` (`engine.ts:681` – `newOnly`, wysłanie jako nowy plik); ta sama droga dla pełnej listy (`engine.ts:505-509`)
  i usuniętego folderu (`:476`).
- Scenariusz: na PC usuwam duplikat operacji X (−5 000 gr, np. po imporcie); telefon bez sieci zmienił wcześniej
  kategorię X. Pull na telefonie widzi usunięcie → `dropRemote` zostawia wpis bez metadanych → push wysyła X jako nowy
  plik pod kanoniczną nazwą → PC odświeża i widzi X z powrotem jako zwykły rekord, bez kopii i bez pytania. Wydatek
  liczy się znowu (energia, koperta −5 000 gr). RD po przeglądzie zdecydował (D885, T4435–T4436) inaczej: zmiana
  zostaje kopią `-IPHONE-` obok, rekord znika z lustra, PC pyta.
- Dowód: kod jak wyżej (komentarz „it goes up again as a new file”); w rejestrze FI (T306) brak decyzji o tym przypadku.
- Pewność: średnia – rozumowanie bez testu; nie sprawdziłem, czy magazyn PC traktuje plik o tym samym id jako „przywrócony”
  z historii (nie zmienia to skutku: rekord wraca).
- Założenia: PC nie pokazuje osobnego komunikatu przy pojawieniu się rekordu z `.history` usunięć.
- Propozycja: jak RD T4436 – kopia `<nazwa>-telefon-<czas>.json` zamiast wskrzeszenia (komputer ma już obsługę kopii
  w Synchronizacji), komunikat na telefonie. Ryzyko: nowa ścieżka kopii przy pełnej liście (P-8) – test z `FakeDrive`.
- Test, który dziś pada: `FakeDrive` z rekordem; telefon zmienia go offline; PC (atrapa) usuwa plik; `pull` + `push`;
  oczekiwane: plik kanoniczny nie istnieje na OneDrive, istnieje kopia `-telefon-`.
- Widoczne dla użytkownika?: tak – wymaga decyzji D.

### Z-2 · medium · Skrypt kontrolny na prawdziwym OneDrive wymagany regułą nie został wykonany przed wydaniem nowych ekranów (znane)
- Gdzie: `.claude/rules/telefon.md:37-40` („przed wydaniem nowych ekranów raz skrypt kontrolny na prawdziwym koncie …
  wyniki do `docs/iphone.md`”); `docs/postep.md:37` (uwaga na później 1.24.0: „sprawdzić na prawdziwym OneDrive
  wyszukiwanie `journal.json`, `parentReference.path`, `$select` z `cTag`”). W repozytorium nie ma skryptu (brak pliku
  z przepływem kodu urządzenia w `scripts/`, `docs/`), `docs/iphone.md` nie ma wyników.
- Scenariusz: 1.23.0 i 1.24.0 wydane; dokowanie na telefonie (pieniądze) stoi na zachowaniu prawdziwego Graph
  (search, `parentReference.path`, `$select`, cTag), którego atrapa nie odtwarza. RD: pierwsza instalacja na
  prawdziwym OneDrive padła mimo zielonych testów (T4373), a sprawdzenie 3.12 znalazło P-45 i P-46.
- Dowód: brak pliku, brak wyników; reguła i uwaga na później jak wyżej.
- Pewność: wysoka co do braku sprawdzenia; skutek (czy coś pada) – nieznany.
- Propozycja: przenieść `graph-sprawdz.mjs` z RD (tylko odczyty folderu danych + folder testowy), uruchomić raz,
  wyniki do `docs/iphone.md` i T. Waga wyższa niż „uwaga na później”, bo reguła mówiła „przed wydaniem”.
- Widoczne dla użytkownika?: nie (sprawdzenie), ewentualne poprawki – zależnie od wyniku.

### Z-3 · minor · D110 „przed wydaniem iE – przegląd całości telefonu” nie dotrzymane w kolejności
- Gdzie: `docs/decyzje.md:525-527` (D110); `CHANGELOG.md:16-27` (1.23.0 wydaje ekrany iE: Dowództwo, Wywiad,
  Ustawienia); `docs/postep.md:35-36` (przegląd całości dopiero w grupie 1.24.0).
- Scenariusz: ekrany iE trafiły do wydania 1.23.0 przed przeglądem całości telefonu; przegląd znalazł potem 4 important
  i 4 pre_existing (T615–T619). Dziś skutek naprawiony w 1.24.0 – zostaje sprawa procesu i wpisu w raporcie D108.
- Pewność: wysoka. Propozycja: odnotować odstępstwo w raporcie dla użytkownika. Widoczne: nie.

### Z-4 · minor · Kompas i stan rozjechane z repozytorium po 05.12
- Gdzie: `docs/postep.md:8` („Stan (05.12.2026): 1.21.2 wydane”), `:123-124` (1.23.0 i 1.24.0 „🔄 PR”, a `main` @ 3748d62
  ma scalone PR #80 i #81), wpisy 1.22.0–1.24.0 i „CI i zasady” nie przeniesione do archiwum mimo zasady z `:5`;
  `CLAUDE.md:102-106` (zakończone kończą się na 1.19.1; „iPhone iD i iE wznowione – kolejka w `docs/postep.md`” – kolejki już
  nie ma, iD/iE wydane); `CLAUDE.md:107` F41 „wpisy z telefonu” jako odrzucone bez dopisku, że D92 je zastąpiła;
  `docs/plan.md:93,99,102,115-116` (iD = 1.16.0, iE = 1.17.0, IP15/IP21/IP24 „do decyzji” – rozstrzygnięte w D109, wydane
  jako 1.23.0/1.24.0); `.claude/rules/telefon.md:6-8` i `telefon-sync.md:15` („w FI prawdopodobnie do dziś … lista do
  wdrożenia: `docs/postep.md`, kolejka”) – pułapki 1–5, 7–9 wdrożone w 1.22.0, listy w kolejce nie ma;
  `docs/postep.md:61` uwaga „przegląd całości telefonu przed iE” – zrobiony.
- Skutek: nowa sesja po `/clear` czyta, że trwa praca nad iD/iE i że 1.23/1.24 czekają na PR. Pewność: wysoka.
- Propozycja: jedna aktualizacja dokumentów (S). Widoczne: nie.

### Z-5 · minor · Reguły sprzeczne z kodem
- `dane.md:49-50` i `folder-danych.md` (punkt „Dwa komputery”): „zapisy w tle … tylko na komputerze w użyciu” – od 1.24.0
  telefon też zamraża dni gry i pisze cele ICTTJ (`telefon-sync.md` sekcja IP24, T606–T607). Brak odesłania.
- `telefon.md:45-47` opisuje jak istniejące: „Podpis ważny do …”, powiadomienie dzień przed wygaśnięciem, ostrzeżenie „na
  komputerze nowsza wersja” – w `src/` nie ma żadnego z nich (Grep „Podpis ważny”, „minNative”, „PHONE_SUPPORT” – pusto),
  w kolejce i planie też nie (RD ma T4455, T4467).
- `telefon-ekrany.md` („Dwuklik akcji pieniężnych”) zaleca wzorzec RD `useHeldBusy` – blokada do nowego odczytu widoku
  (≤ 5 s); FI wdrożył blokadę czasową 900 ms (`src/renderer/lib/tapGuard.ts:2`, `:8-22`, T581/T598) bez zapisu, że to
  świadome odstępstwo. Przy zapisie dłuższym niż 900 ms drugie dotknięcie znowu przechodzi – RD potrzebował na to dwóch
  wydań poprawek (D946–D949). Pewność co do realnego podwójnego zapisu w FI: niska (nie mierzyłem czasu zapisu na
  telefonie) – do sprawdzenia przez recenzenta UI/telefonu.
- Propozycja: poprawić reguły (S); dla AltStore i 900 ms – decyzja, czy wdrażać (M). Widoczne: dwie ostatnie – tak.

### Z-6 · minor · `docs/specyfikacja.md` nieprawdziwa wobec kodu w kilku miejscach
- `:134` „energia dziś aktualna mimo braku aplikacji na telefon” – telefon jest od 1.13.0.
- `:362` „Sieć służy tylko aktualizacjom (GitHub)” – telefon łączy się z Microsoft Graph (D92), komputer ma też odczyt
  ICTTJ przez OneDrive tylko lokalnie – zdanie do zawężenia („na komputerze”).
- `:364` „Kopie zapasowe codziennie (30 ostatnich)” – kod: `src/main/datastore/backup.ts:11-15` dzienne 14, tygodniowe 8,
  ręczne 5, przed importem 10.
- `:372-383` układ folderu bez `scheduled/` i `imports/` (`src/shared/paths.ts:14`); `docs/format-folderu.md` i `dane.md`
  mają je dobrze.
- `:418` „CI: Linux przy każdym wypchnięciu” – od T531 CI tylko dla PR, `main` i ręcznie (`wydanie.md`).
- Brak rozdziału o telefonie (jest tylko wzmianka w „Założeniach”); `:3` „Stan: 16.10.2026”.
- Pewność: wysoka. Propozycja: aktualizacja (S) albo nagłówek „opis z 16.10 – stan bieżący: decyzje i `iphone.md`”.

### Z-7 · minor · `docs/iphone.md`: instrukcja Entra każe włączyć „przepływy klienta publicznego”, które PKCE nie potrzebuje
- Gdzie: `docs/iphone.md:69` (krok 4: „Zezwalaj na przepływy klienta publicznego → Tak”). Logowanie to kod autoryzacji
  z PKCE (`T306`, `src/mobile/sync/auth.ts`). RD A-7: przełącznik dotyczy przepływów bez przekierowania (kod
  urządzenia, ROPC) i otwiera drogę do phishingu kodem urządzenia na tej rejestracji.
- Pewność: średnia – nie sprawdzałem na prawdziwym Entra, czy wymiana kodu natywnym HTTP (T306, AADSTS9002326)
  wymaga tego przełącznika. Propozycja: sprawdzić przy kroku z Z-2; jeśli nie potrzebny – usunąć krok. Widoczne: tak
  (instrukcja).

### Z-8 · nit · Drobne rozjazdy tekstów telefonu z dokumentem
- `docs/iphone.md:7` nagłówek „Co jest na telefonie (1.15.0)” przy treści do 1.24.0; `:31-32` lista „Ustawienia telefonu”
  bez „Rozmiar tekstu” (`PhoneSettings.tsx:275-286`); `:144` „Ustawienia telefonu → Zaloguj ponownie” – przycisk jest
  w pasku nad każdym ekranem (`Shell.tsx:93-125`), w `PhoneSettings` go nie ma.
- `src/mobile/sync/graph.ts:79` domyślny tekst `AuthError` „(Ustawienia telefonu)”, a ekran nazywa się „Telefon”
  (`Shell.tsx:200`); trafia do `PhoneSettings.tsx:218` – użytkownik czyta go będąc na tym ekranie (RD P-40).
- Pigułka synchronizacji mówi „zsynchronizowano” po przebiegu z nieudanym pobraniem/wysłaniem pliku (`Shell.tsx:67-80`
  – stan `idle`, komunikat tylko w `PhoneSettings.tsx:218`; `scheduler.ts:240-241`) – RD P-22 w części.

## Zalecenia (nie-błędy)

### Zadanie 1 – lista kontrolna RegulatedDay → FI

| P / uwaga | Stan w FI | Gdzie / dlaczego |
| --- | --- | --- |
| P-1 martwe IndexedDB | naprawione (T570, T587) | `vfs/idb.ts:87-112`, `:121-127` (`onclose`, `retry()`), `phone.ts:144-183` (`memory()`, `MemoryOnlyBanner`), `askPersistent` `:186-193` |
| P-2 fałszywe kopie po zgubionym PUT | naprawione (T572) | `engine.ts:51-87` (`baseOf`, `sent`, `ownVersion`), `:677-741` |
| P-3 nieudana paczka IDB | naprawione (T571) | `engine.ts:617-625` (`flushed()` przed folderami i linkiem), `:384-388` |
| P-4 ciche powiadomienia z tła | nie dotyczy FI | brak „prowadzącego” i `soundHere`; `silent` tylko z wywołania (`host/host.ts:620-622`) – nie sprawdzałem `notifyPlan` pod kątem dźwięku |
| P-5 „wyloguj” bez pytania | naprawione (T576, T596) | `app/Connect.tsx:120` i `PhoneSettings.tsx:246` – wspólny `SignOutButton` |
| P-6 odwrócone role w pytaniu | nie dotyczy FI | konflikty rozstrzyga tylko komputer (`PhoneSettings.tsx:219-227`, `engine.ts:5`) |
| P-7 DELETE 412 po zmianie samego eTag | naprawione (T572) | `engine.ts:790-795` – wersja równa `base` → DELETE ponownie |
| P-8 nieznany rodzic w delcie | otwarte (ryzyko obniżone przez `idOf`, T573) | `engine.ts:491-493` – `continue` przed `seen.add`; pełna lista zdejmuje plik `:505-509` (RD T4411) |
| P-9 zapis sync poza kolejką | nie dotyczy (od T306) | `host/host.ts:253-257` → `store.ts:1267-1272` (`mutex.run`) |
| P-10 wyścig kopii i wersji OneDrive | naprawione | `engine.ts:348-355` (jedna tura w pamięci), `:796-806` |
| P-11 przerwana pierwsza kopia | naprawione (T576) | `phone.ts:199-207` (`lastPull`), `:526-531` |
| P-12 trwały 5xx jednego pliku blokuje push | częściowo (T575) | push i tak idzie (`scheduler.ts:232`), ale pull pada co przebieg → `pulledAt` puste, zapisy w tle stoją |
| P-13 kolejność w tle | częściowo (T575) | push przed pull `phone.ts:252-276`; brak `beginBackgroundTask` (Grep pusty) – H-5 otwarte jak w RD |
| P-14 fetch bez limitu | naprawione (T574) | `sync/http.ts:39-47` (`TimeoutError`, `REPLY_MS`) |
| P-15 postęp nadpisuje błąd | naprawione | `engine.ts:567-596` (`halted`) |
| P-16 brak dziennika błędów | otwarte | tylko `console.*` (`phone.ts:169-179`, `:385`), brak `onError`/logu w telefonie |
| P-17 brak `.history` na telefonie | nie sprawdzono w pełni | łączenie kopii tylko na PC (wyżej); historia telefonu lokalna (`host/host.ts:498-505`) – skutek dla „Ostatnio usunięte” nie badany |
| P-18 sprzątanie załączników | nie dotyczy | FI nie ma załączników |
| P-19 rosnące lustro, `getAll` | częściowo nie dotyczy | lustro tylko `.json` (`telefon-sync.md`), start nadal `getAll` (`vfs/idb.ts:215`) |
| P-20 `close()` a pobrania | nie dotyczy | brak pobierania na żądanie; `host/host.ts:245-250` |
| P-21 ślepe uliczki pierwszego łączenia | naprawione | (a) `phone.ts:563-567` stan `auth`; (b) folder wpisywany ścieżką (`chooseFolder`), nie wyszukiwaniem |
| P-22 linia przy odrzuconym pliku | częściowo | komunikat w `PhoneSettings.tsx:218`, pigułka „zsynchronizowano” (Z-8) |
| P-23 długa linia wypycha ekran | nie dotyczy | pigułka ma stałe teksty (`Shell.tsx:67-80`) |
| P-24, P-28, P-31, P-32, P-35, P-42 | nie dotyczy | ekrany RD („Dziś”, bloki, kalendarz, kroki, logi dnia) |
| P-25 arkusz bez „×” | naprawione (T580) | `Modal` jako arkusz z „×” (reguła `telefon-ekrany.md`) – kodu `Modal` nie czytałem |
| P-26 szybki wpis bez przycisku | nie sprawdzono | `QuickApp` wspólny z PC; szkic zostaje (F7) |
| P-27 zgoda na powiadomienia | otwarte | `platform.ts:110`, `:122`, `:127-131` – pytanie iOS przy planowaniu, odmowa niewidoczna na ekranie |
| P-29 cofanie po dymku | nie sprawdzono | |
| P-30 tekst / powiększanie | naprawione (T578) | `textSize.ts:12` (100/115/130 %) |
| P-33 ostrzeżenie o nowszej wersji | otwarte | brak w `src/` (Z-5) |
| P-34 powtórzenia w delcie | naprawione | `engine.ts:123`, `:424` (`lastOccurrences`) |
| P-36 nieudany start | częściowo (T619) | odczyt kopii → pamięć (`phone.ts:174-181`); inny wyjątek → faza `signin` z komunikatem (`main.tsx:24-27`), bez ekranu „nie udało się wczytać” (RD T4450) |
| P-37 token w Preferences | naprawione (T579) | `ios/App/App/FiNative.swift:67` (`AfterFirstUnlockThisDeviceOnly`), `authStore.ts` |
| P-38 obecność telefonu na starym PC | nie sprawdzono | |
| P-39 słowa klawiatury | częściowo | `NO_KEYS` w `tests/e2e-mobile/phone-id.spec.ts:13` (11 użyć); całości ekranów nie przeglądałem |
| P-40 wygasłe logowanie | naprawione (T576) | `Shell.tsx:93-125` `ReloginBanner`; tekst „(Ustawienia telefonu)” – Z-8 |
| P-41 „na tym komputerze” na telefonie | nie sprawdzono w pełni | 24 wystąpienia w rendererze, głównie ekrany tylko na PC |
| P-43 pipefail w CI | naprawione (T568) | `ci.yml:407-416`, `:465-475` |
| P-44 „Sideload .ipa” | nie dotyczy / w porządku | `docs/iphone.md:94-106` – instalacja przez źródło albo My Apps → + |
| P-45 500 w `search` | naprawione | `graph.ts:186` (ponowienie 500/502/503/504) + `search` `:257-265`; T601 – przegląd folderów jako zapas |
| P-46 przeniesienia w delcie | częściowo (T573) | pełna lista co dobę (`engine.ts:395-399`); folder wniesiony do środka bez `fetchDir` (RD T4413, T4428–T4430) |
| A-7 przepływy klienta publicznego | otwarte | Z-7 |
| FS-14 `forgetMirror` bez wyniku | naprawione inaczej (T617) | `phone.ts:637-644` `sendFirst` przed porzuceniem |
| FV-12/H-7 liczba zmian | częściowo | `pendingIn` = pliki danych (`phone.ts:650-652`); niezapisane zmiany okna nie liczone przy pytaniu (nie badane) |
| V-8 `storage.persist()` | naprawione (T570) | `phone.ts:186-193` |
| X-18 ostrzeżenie przed wygaśnięciem AltStore | otwarte | Z-5 |
| D885 / T4435–T4436 (po przeglądzie RD) | otwarte | **Z-1** |
| D946–D949 dwuklik (po przeglądzie RD) | częściowo inaczej | Z-5 (900 ms zamiast „do nowego odczytu”) |
| D833 / 1.51 telefon pobiera część webową | świadomie później | `telefon.md:47` |

### Zadanie 2 – decyzje z 05.12

| Decyzja | Odzwierciedlona w kodzie? | Uwagi |
| --- | --- | --- |
| D108 praca autonomiczna | – | znosi D67 „na czas tej pracy” bez daty końca; CLAUDE.md nadal mówi „bez komendy nie zaczynaj” i „zachowanie widoczne – zapytaj” – dopisać, kiedy D108 się kończy. Raportu (artefakt co ok. 5 h) nie ma w repozytorium – nie sprawdzono |
| D109 IP15 / IP21 / IP24 | tak | `src/mobile/ictj/` (`copy.ts` `getOnly`), `PhoneStartNote` (`Shell.tsx:300-301`), `background.ts`; IP15 „założenie do potwierdzenia” – wciąż niepotwierdzone |
| D110 odporność + przegląd przed iE | tak / kolejność nie | Z-3 |
| D111 CI | tak | `ci.yml` (`shell: bash`, `test -x`), `scripts/ci-verdict.mjs`, `flaky.mjs`, `check-code.mjs` |
| T566–T619 | sprawdzone wyrywkowo, zgodne | T570–T579, T586–T589, T596–T597, T611, T615–T619 w `phone.ts`/`engine.ts`/`scheduler.ts`; T577 `capacitor.config.json:11-12`; T578 `textSize.ts:12`; T579 `FiNative.swift:67`; T581 `tapGuard.ts:2`; T602 `phoneIctj.ts:31` |

Sprzeczności: T587 powtarza część T570 (pierwsze otwarcie z limitem) – nadmiar, nie sprzeczność; T608 jawnie zastępuje T599 –
w porządku. Reguły `dane.md`/`folder-danych.md` wobec T606/T607 – Z-5.

**Do potwierdzenia przez użytkownika** (T z 05–06.12 zmieniające zachowanie widoczne; D108 pozwoliło przyjąć je według
rekomendacji, ale CLAUDE.md wymaga pytania):
- T570 pasek „pamięć aplikacji niedostępna”; T576 wylogowanie z pytaniem „N zmian przepadnie”, pasek „Zaloguj ponownie”;
  T579 po przywróceniu kopii iPhone'a na innym telefonie – ponowne logowanie.
- T577 klawiatura (okna kończą się nad nią); T578 „Rozmiar tekstu” 100/115/130 %.
- T580 okna jako arkusze, **dotknięcie obok nie zamyka**; T582 „×” zachowuje szkic, „Anuluj” kasuje; T585 etykiety nad
  polem, podpowiedź po dotknięciu; T581/T598 drugie dotknięcie w 900 ms ignorowane; T591 tabele przewijane w bok;
  T593 toasty nad menu; T595 wykres majątku bez przeciągania w pionie.
- T583 meldunki Ładowni na telefonie; T590 zakres ustawień budżetu na telefonie; T589 i T617 odmowa wyboru/zmiany
  folderu, gdy zostały niewysłane zmiany.
- T601 telefon sam szuka folderu ICTTJ (lista przy kilku); T602 odczyt co 2 min (dane komórkowe); **T603 dokowanie
  z ostatniej migawki, gdy folder ICTTJ zniknął** (pieniądze); T606 telefon zamraża dni gry, dni czekające na bank
  zostawia komputerowi; T607 zapisy w tle dopiero po pełnej synchronizacji; T609 wiersz dostawy w dwóch liniach;
  T619 komunikat „Synchronizacja zakończona.” tylko po sukcesie.
- D109 IP15 – założenie „folder ICTTJ na OneDrive”.

### Zadanie 4 – otwarte „Uwagi na później” (zebrane) i ocena

| Źródło | Uwaga | Ocena |
| --- | --- | --- |
| postęp 1.24.0 | `endFirstRun` przed `stopSync` w `forgetMirror` / `signOut` (dziś odwrotnie: `phone.ts:604-606`, `:709-710`) | teraz (S) – teoretyczny wyścig dwóch silników nad lustrem |
| postęp 1.24.0 | sprawdzenie na prawdziwym OneDrive (`journal.json`, `parentReference.path`, `$select`) | **teraz** – Z-2 |
| postęp 1.23.0 | `YearPlan`, `Payoff` na urządzeniu | przy odbiorze na iPhonie |
| postęp 1.22.0 | kopia `-telefon-` liczona jako plik danych przy wstrzymywaniu usunięć | później (S) |
| postęp 1.22.0 | kopia bez folderu odmawia wyboru także własnego folderu | później (S) |
| postęp 1.22.0 | `firstSync` bez `Sleeper`; przegląd przed iE | zrobione (T616; 1.24.0) – usunąć z listy |
| postęp CI | `check-code`: `(a+b)/c/v` – rozwiązane T608; `//` w napisie ucina linię | druga – później (S) |
| postęp D107 | hook `read-guard` na Windows (fail-open przy cmd) | teraz – 1 minuta u użytkownika |
| postęp „Otwarte” | odbiór zbiorczy 1.15.5–1.19.1, IM.55, `ictj.spec.ts:172` lokalnie | bez zmian |
| archiwum N1 | KR.29, numer pliku przy złym koncie, duplikaty między kontami, PIT-38 po nazwie, „w tym za” w edytorze reguł | później |
| archiwum N2 | audyt reguł a zamknięta pożyczka, telefon „pożyczka” zamiast nazwy, eksport bez części pożyczki, „depozyt na przyszłość”, zbiorcza decyzja kasuje „w tym za”, `containerId` bez migracji | „zbiorcza decyzja kasuje linie »w tym za«” – **warto teraz** (utrata danych użytkownika); reszta później |
| archiwum N3 | zaległy termin „po terminie” (saldo naprzód podwójnie), `priceChanges` z płatnościami naprzód, `clsBefore` | „saldo naprzód podwójnie” – **warto teraz** (zły wynik w prognozie); reszta później |
| archiwum N4 | „Cofnij” Ładowni/Radaru/Operacji/Kategorii może nadpisać późniejsze zmiany; ostrzeżenia starych paczek; chip tagów; daty dd.mm | „Cofnij” nadpisuje – **warto teraz** (utrata danych); reszta później |
| archiwum N5 | „Co nowego” z ≤ 1.15.2, punkty DM/SW/IM…, wyrocznia `countedFrom`, sprawdzenia w maszynie | w odbiorze w maszynie |
| archiwum R1 | IM.55, regex AP-45, `.catch(undefined)` w polach reguł gubi wartość | `.catch(undefined)` – później (S) |
| archiwum R2 | Sankey, import walut, oprocentowanie (zrobione w W2), boja roczna w prognozie, cel osiągnięty w prognozie, `ap20.spec.ts:53` | boja roczna dublująca średnie – sprawdzić (M) |
| archiwum A0 | `cancel-in-progress` na `main` (rozwiązane T566 – „tylko PR”), warunek `push` zawsze prawdziwy | usunąć z listy / nic |
| archiwum B4, 1.21.0, 1.21.1 | tagi linii paragonu w menu, strzałki menu, `NumberField`, `tanksEffect`, filtry „zaznaczone”, … | później (nit/minor) |
| RD przeniesione | Z-1 (D885), P-8, P-16, P-27, P-33/X-18, P-46 (`fetchDir`), Z-7 (A-7) | Z-1 i P-46 – **teraz** (dane); P-16 – razem z Z-2 (bez logu nie da się diagnozować prawdziwego OneDrive); reszta – po decyzji D |

### Zadanie 5 – `node scripts/check-context.mjs`
Wszystko `ok`, wyjście 0: CLAUDE.md 108/120 linii, 9,1/10 KB (blisko limitu); `docs/postep.md` 11,1/20 KB; rejestry decyzji
w limitach; reguły ≤ 16,4/20 KB (`silnik.md` 174/200 linii); „rejestr T: 590 numerów, każdy w jednym pliku”. Sprawdziłem
osobno T562–T619 – wszystkie numery są w `docs/decyzje-techniczne.md` (kolejność w pliku nie rosnąca: T588 i T570… – kosmetyka).

### Inne zalecenia
- (S) Martwe / mylące odwołania: `telefon-ekrany.md` wymienia pliki RD (`phone-no-keys.test.ts`, `phone-screens.test.ts`,
  `przegladPhone.ts`, `touch.ts`, `src/renderer/lib/busy.ts`) bez dopisku „w RD” przy części z nich; `telefon.md:37-40`
  ścieżka RD `docs/przeglad-telefonu-testy/graph-sprawdz.mjs`.
- (S) `wydanie.md` „ścieżka krytyczna ok. 11–12 min” a `postep.md:17` „12–16 min, do sprawdzenia” – po pierwszym biegu
  wpisać pomiar.
- (S) CLAUDE.md jest na 91 % limitu – aktualizując „Etapy”, skrócić listę do „zakończone do 1.24.0 – archiwa”.

## Sprawdzone i w porządku
- `docs/format-folderu.md` generowany ze schematów i pilnowany testem (`tests/unit/format-folderu.test.ts` – 7/7);
  układ folderu zgodny z `src/shared/paths.ts:14`.
- Granica ICTTJ w dokumentach (`iphone.md:43-58`, `PhoneSettings.tsx:186`, T600) spójna z kodem (`phone.ts:219-223` –
  osobny `GraphClient` nad `getOnly`).
- Opis wylogowania, zmiany folderu, pierwszej kopii i synchronizacji w `telefon-sync.md` zgodny z `phone.ts` (kolejność
  stop → ICTTJ → `forget` → logowanie → znacznik → folder i kopia: `phone.ts:707-749`).
- CHANGELOG 1.22.0–1.24.0 zgodny z kodem w sprawdzonych punktach (pasek logowania, rozmiar tekstu, odmowa zmiany folderu,
  „Synchronizuj teraz”, pęk kluczy).
- `iphone.md` – instalacja przez źródło AltStore i My Apps → + (bez „Sideload .ipa”), pigułka „offline · N czeka”
  zgodna z `Shell.tsx:72`.
- Brak martwych odwołań do plików FI w CLAUDE.md, regułach, agentach i skillu (poza ścieżkami RD i nazwami plików
  danych).
