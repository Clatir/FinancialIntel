# Financial Intel – decyzje techniczne

T = decyzje techniczne (Claude); decyzje użytkownika D są w `docs/decyzje.md` (od 08.11.2026, T525). Tu T991 i nowsze;
starsze w plikach zakresów (T562, 30.11.2026, wzór RegulatedDay T535):

| Zakres | Plik |
| --- | --- |
| T1–T249 (E0–1.6.2) | `docs/decyzje-techniczne-T1-T249.md` |
| T250–T399 (1.6.2–1.15.7) | `docs/decyzje-techniczne-T250-T399.md` |
| T400–T561 (1.15.8–1.21.2) | `docs/decyzje-techniczne-T400-T561.md` |
| T562–T990 (1.21.3–1.28.0) | `docs/decyzje-techniczne-T562-T990.md` |
| T991 i nowsze | ten plik |

**Szukaj Grepem po numerze w `docs/decyzje-techniczne*.md`** (`T17`), nie czytaj w całości. Odwołania
„`docs/decyzje-techniczne.md` T…” w starszych plikach i komentarzach prowadzą do pliku zakresu. Nowe T zwięźle (do ok.
600 B, szczegóły w kodzie i regułach `.claude/rules/`). Gdy ten plik zbliży się do 200 KB – wydziel kolejny zakres
(`docs/decyzje-techniczne-T<od>-T<do>.md`, wiersz w tabeli wyżej); `scripts/check-context.mjs` pilnuje limitów i tego, że
każdy numer T jest w dokładnie jednym pliku, w swoim zakresie.

## 1.29.0 „Mniej kliknięć” (D167)

- **T991** (D3) Kategoria „jak ostatnio” w imporcie: `brandHistory` z 2000 najnowszych operacji, po regule, pożyczce, domowniku i XTB, przed
  siecią i słowami. Bez płatności opłat, paragonów z kilkoma kategoriami i nazw niczyich (`tellsWho`). Dwie ostatnie różne – pytanie z obiema;
  kategoria samego słownika nie jest wyborem użytkownika.
- **T992** (D3) Wpływ „jak ostatnio”, gdy dwa ostatnie od nadawcy mają ten sam rodzaj albo jedyny jest zdecydowany; nigdy domownik, pożyczka,
  XTB ani wpływ z częściami innych osób.
- **T993** `categoryHints` (jedno źródło podpowiedzi kategorii dla szybkiego wpisu, Operacji i importu): historia → reguła → sieć → słowo nazwy →
  słowo tytułu → kategoria mBanku → najczęstsze z 60 dni według znaku kwoty. Indeks liczony raz na listę, aliasy i dzień.
- **T994** Ręczna płatność opłaty i wiersz banku to jedna płatność (`import/fees.ts`, `feePairs`; import i panel duplikatów): po cichu tylko przy
  tej samej kwocie, koncie, nazwie i terminie (T393), odczytanym tak samo w miesiącu wiersza i wpisu, wiersz najwyżej 14 dni po wpisie i przed
  oknem następnego terminu. Reszta – możliwy duplikat z powodem (`FeeDoubt`: kilka płatności, wpis po imporcie, inny termin, konto, kwota do 3×,
  nazwa).
- **T995** Połączony wpis bez kategorii bierze ją z decyzji wiersza (`categoryOfJoined`); paragon z liniami, osoba, opłata i cel bez zmian.
- **T996** Reszta wpłaty domownika w imporcie to wynik księgi po zapisie pliku (`memberRests`), nie „dług − suma”.
- **T997** `waitingOf`: różnica salda złożona tylko z wpisów z ostatnich 7 dni bez wiersza banku to nie korekta – potwierdza się ostatni zgodny
  dzień, a komunikat mówi, ile wpisów czeka na zaksięgowanie.
- **T998** „Ustaw też w N innych: <sklep>” – zmiana zbiorcza `category` przez `bulkPlanOf` / `applyBulk`; N to dokładnie liczba zmienianych operacji.
- **T1000** (D167 P2) `eveningState` zamyka wieczór przez `noSpend` albo dowolny wydatek z tą datą; okno nie zapisuje wieczorem niczego w folderze.
- **T1001** (P4) `settings.import.remindDays` (1–366, domyślnie 7), addytywnie; klucz `import:<konto>:since:<dzień ostatniego importu | never>` –
  jedno przypomnienie na okres.
- **T1002** „Czy już przyszło” rozstrzyga `noticeSent` (także dzienne klucze starszych wersji z tego okresu); `heldKeys` odnawia klucz, żeby nie
  wypadł po 60 dniach.
- **T1003** Podsumowanie tygodnia używa klucza `watch:<niedziela>`; `NotifyPrefs.week` domyślnie `balances || watch`, oba stare pola tylko dla
  starszej wersji.
- **T1004** `ownerOfFile` zwraca `null` dla pliku z numerem rachunku innym niż znany – obcy plik nie ucisza przypomnienia.
- **T1005** Napis „mBank: wczytano do …” (`bankLags`) bierze każde niezarchiwizowane konto z formatem importu; próg 3 dni do zamrażania dni gry jest
  osobną stałą w `calc/game.ts`.
- **T1006** `calc/shops.ts` – jeden indeks sklepów (marka, nazwy ręczne połączone z bankiem, 90. centyl z roku × 1,5) dla anomalii, pytania
  „plan czy impuls”, kafli i podpowiedzi.
- **T1007** (D1, zmienia T441 i T470) Konto i kategoria za sklepem tylko przez `shopHint` + `followShop` ze stanem `ShopFill`: konto ostatniego wpisu
  tylko w nieznanym sklepie, kategoria z reguły wypełnia się sama; wybór ręczny zostaje.
- **T1008** (D2) „reszta” pierwszej części to `withRest`, stan tylko w oknie; w danych zwykłe `splits`.
- **T1009** (P1) Nowy szybki wpis w ciszy nocnej ma `time: null`; potwierdzenia wymaga tylko wpisana godzina (`nightWords.ts`).
- **T1010** (P3) `offersImpulse` (przyciski od progu) osobno od `asksImpulse(…, unusual)` (pytanie, „?”, statystyka); wyliczane, nie zapisywane.
- **T1011** `AmountField`: pierwszy klik w nietkniętą kwotę zostawia zaznaczenie, drugi stawia kursor; `onDraft` – kwota na żywo, przy wyjściu wpisana
  kwota jest zawsze brana.
- **T1012** Kafle szybkiego wpisu: 5 najczęstszych marek z 60 dni; kursor po kliknięciu kafla lub rodzaju – `flushSync` + `focus` w tym samym
  kliknięciu.
- **T1013** `setProposedSalary` i `setProposedEnvelopes` – wspólna droga powrotu `wayBack(month)`; plan założony przy okazji znika tylko niezmieniony.
- **T1014** (A1) „Jak ostatnio” czyta proste udziały (1/2, 1/3, 1/4, pełne procenty) z tolerancją grosza (`calc/lootAgain.ts`); grosze z zaokrągleń do
  bufora, a gdy ostatnio nic nie dostał – do ostatniej części.
- **T1015** `coverSources` (`calc/cover.ts`) – jedyna kolejność źródeł pokrycia koperty: planowe z największym zapasem, codzienne na końcu.
- **T1016** Enter w formularzach przez `useEnterSave`; pole wielowierszowe, `select` i otwarta lista mają własny Enter, odrzucona wartość niczego nie
  zapisuje.
- **T1017** Nowa opłata miesięczna z minionym dniem i bez płatności dostaje `from` = następny miesiąc (istniejące pole).
- **T1020** (W8) Saldo porównywane z bankiem to zawsze `BalanceCheck`; „Zgadza się” zapisuje tylko pokazaną kwotę (`confirmShown`), po zmianie
  z folderu klik w ciągu 5 s jest odmówiony. Drugi klik dwukliku nie działa na następny wiersz (`useOneClick`).
- **T1021** (W8) „Cofnij” ma każde potwierdzenie salda, także saldo otwarcia z banku i z historii rachunku; usuwa wpis i dodaną przez niego korektę,
  zmienione zostaje ze słowem (id bez zmian – B129).
- **T1022** (W8) Niepotwierdzona kwota to jeden szkic konta (`account-bank:<id>`), wspólny dla ekranów.
- **T1023** (A5, zmienia T547) „Oddał(a) X zł gotówką” zapisuje cały prosty dług (`cashDebtOf`) i wskazuje wszystkie otwarte zakupy; prosty = nic nie czeka
  na przypisanie, żadna zaliczka nie pominęła długu (AP-4, chyba że „zostaw”), najwyżej `MAX_COVERS` zakupów.
- **T1024** (A5) „Inna kwota…”: co najmniej cały dług spłaca wszystko, niższa według pewnego dopasowania (D91 b), inaczej „do przypisania”.
- **T1025** Kwota zwrotu wpisana w edytorze wskazuje pewny zakup (`repaymentWithAmount`); wskazane ręcznie zostają.
- **T1027** (O1) Start z `--hidden` i sprawdzoną wersją instaluje ją przed otwarciem czegokolwiek (`Updater.installAtStart`). `updates.quietTried` zapisywane
  przed próbą (raz na wersję), `updates.quietReturn` = wróć schowana po `--updated`; folder bez zapisu – nigdy.
- **T1028** (O1) „Zaktualizowano do wersji…” to toast przy pierwszym widocznym oknie; po pokazaniu `said: true` zamiast `null` – „Co nowego” zna
  poprzednią wersję.
- **T1029** (O1) Teksty „kiedy się zainstaluje” tylko z `installWhen` / `useInstallWhen`; `UpdateState.atStart` – czy pobrana wersja wejdzie przy starcie.
- **T1030** (O2) Identyczną kopię odkłada `DataStore.discardSameCopies`: oba pliki czytane od nowa, historia, Kosz, oryginał nietknięty; po odmowie Kosza
  zostaje zwykłym konfliktem.
- **T1031** (O2) Pasek konfliktu z czystego `conflictNotice`, wybór przez `newestPair` / `newestOnShown`; „Cofnij” = `putVersions` starszej wersji, gdy wpis
  jest `asLeft`.
- **T1032** (O2) Wiersze „Dziennika zmian” o identycznych kopiach w `localStorage` (`fi.sync.same:<folder>`, 31 dni, najwyżej 200).
- **T1033** (W2) Kafel sklepu przy wpisanej kwocie zapisuje od razu, chyba że `question()` ma o co zapytać (cisza nocna odmawia w `save`); Alt+1…5 tylko
  uzupełnia.
- **T1034** (W2) `completeName` (dopisanie nazwy na szaro) od 3 liter, tylko po pojedynczym `insertText` na końcu pola; nazwa z historii wpisana w całości
  zapisuje się pisownią historii.
- **T1035** (P5) Wpisy szybkiego wpisu pamięta `savedEntries` (do zamknięcia aplikacji, nic w folderze); „Popraw” i „Cofnij” działają tylko, gdy rekord jest
  jak po zapisie. Zmiana ruszająca saldo potwierdzone po zapisie – odmowa, też przy cofnięciu poprawki.
- **T1036** (P5) Poprawka to ten sam rekord (`QuickDraft.editOf`), dane okna liczone bez niego (`fleetWithout`), szkic sprzed poprawki czeka i wraca.
- **T1037** (W2) Wysokość okna z formularza (`fi:quickFit`): w obrębie jednego układu tylko rośnie, nigdy przy wciśniętym przycisku.
- **T1038** Wszystko poza zapisem idzie jednym kanałem `quickAct` (`edit`, `undo`, `keep`, `full`) z odpowiedzią `QuickResult.act`; „Więcej pól” w `localStorage`
  `fi.quick.more`.
- **T1039** (D6) „Nowa operacja” ma jedno wejście `newEntry()`: szybki wpis nad ekranem, w Operacjach edytor.
- **T1040** (W4) „Do uzupełnienia” to widok jednego obiektu filtra (`operations/queue.ts`): pamięta w oknie pokazane operacje i podpowiedzi policzone raz.
  Załatwione zostają na liście, a liczby, eksport i „zaznacz wszystkie” biorą tylko czekające; zastępuje tu przechodzenie UX-15.
- **T1042** (P5) Jedna operacja: `removeOperation` i `changeOne` zapisują od razu, z „Cofnij”; pytają tylko o potwierdzone saldo (`GuardAsk.deletes`).
  `closedNow` / `useEchoGuard` pomijają drugi klik po zamknięciu edytora.
- **T1043** Pasek zaznaczonych (`BulkBar`) jest częścią karty listy: jeden rząd i panel „Zmień inne…”; wybór w panelu przeżywa podgląd. Obszar listy min.
  260 px (było 200). Poniżej 1200 px edytor leży tylko nad listą – pasek i stopka są pod nim. Panel `Popover` liczy swoje miejsce przy każdym
  rysowaniu: dłuższe słowo w pasku przesuwa przycisk.
- **T1044** (O4) „wcześniej” = od startu budżetu do dnia przed wybranym miesiącem. „Pokaż tylko” zdejmuje inne filtry, okres zostaje; kategoria to główna
  z podkategoriami, sklep to marka.
- **T1045** Jeden strażnik kliknięć `useOneClick(grupa)`: komputer – tylko pierwszy klik dwukliku; telefon – 900 ms na grupę.
- **T1047** (W3) Krótka lista importu to czysty model `todoOf` (`import/todo.ts`): opłaty → wątpliwe pary → sklepy według pierwszego dnia → pary połączone
  przez aplikację; ekran tylko zmienia `choices`, zapis dopiero przy „Importuj”.
- **T1048** (W3) Pełny podgląd otwiera jeden powód z `fullReason()` (`deleted`, `account`, `again`, `skipped`, `first`, `big` ≥ 150 operacji); nowy powód
  w trakcie otwiera szczegóły, żaden ich nie zamyka.
- **T1049** (A4) Pytanie o odbiorcę opłaty (`payeeAsks`, `import/feePayee.ts`): dokładna kwota, okno niezapłaconego terminu, wiersz nieprzypisany do niczego;
  każda opłata i każdy odbiorca najwyżej w jednym pytaniu.
- **T1050** (A4) „Nie” to klucz `feePayee:<opłata>:<odbiorca>` w istniejącym `settings.import.notDuplicates`.
- **T1051** (A4) Paczka importu ma addytywne `feePayees` (przed / po) i `feeRefusals`; cofnięcie zmienia odbiorcę tylko, gdy jest taki, jak zostawił go
  import. Starsza wersja pomija te pola.
- **T1052** `BriefingItem.note` – druga linia pod tekstem sprawy (plik i folder nowego pliku z banku).
- **T1053** (W1) Jedna lista spraw `matters()` (`calc/matters.ts`) z `briefing` i `inboxItems`: grupy `todo` (liczone), `warn`, `info`; kolejność `ORDER`, karta
  `cardOf` (8 / 5 wierszy, czerwone zawsze). Progi i klucze zostają w źródłach.
- **T1054** (W1) Krótkie słowa wiersza to `MatterWords` (nazwa, kwota, szczegół). Zdania i klucze powiadomień systemowych bez zmian.
  Opis aplikacji w AltStore (D124) mówi „Do zrobienia” zamiast „Powiadomienia”.
- **T1055** (P6) `signalsOf` skleja sygnały tylko dla listy; `anomalies()` i znacznik w Operacjach bez zmian. Kategoria idzie ze swoim zakupem niezależnie
  od jego wieku.
- **T1056** (W1) `feesToPay` sprawdza „Zapłacone dziś” symulacją według reguły stanu opłaty (`closedBy`); `today: null`, gdy płatność z dziś zamknęłaby inny
  termin. „Połącz”: ta sama kwota, okno terminu, wydatek bez opłaty, linii i domownika, bez odbiorców odmówionych w imporcie (T1050).
- **T1057** (A2) `surePair` i `splitOf`: pewna para i jeden odczyt podziału z logu silnika, wspólny dla wiersza i okna. „Cofnij” podziału działa tylko na
  niezmienionym.
- **T1058** (W1) `useMatters` pamięta ostatni wynik dla wszystkich ekranów. Pierwsze liczenie duplikatów (10 s po otwarciu folderu) i odczyt usuniętych
  uruchamia tylko gospodarz licznika.
- **T1059** (W1) Odłączone okno dostaje gotowe wiersze i odsyła sam klucz sprawy; główne okno szuka jej w `lastMatters()`.
- **T1060** (W1) `hidden` – klucze spraw pokazanych w innej karcie; `elsewhere` – rodzaje do decyzji na innym urządzeniu („na komputerze”, bez licznika).
  Zmienia brzmienie T694.
- **T1061** (W1) Jeden wiersz na firewall z podziałem i na korektę z powtórzeniem. Przed kreatorem startu tylko sprawy folderu i to, co Pulpit mówił dotąd
  (AP-25).
- **T1062** (W1) `useRowsMoved`: 0,9 s po zmianie wierszy drugi klik dwukliku, a na telefonie każde dotknięcie, nic nie robi. `MenuButton` – wspólny
  przycisk z menu.
- **T1063** (O3) Wiersze Ctrl+K poza komendami: `palette/places.ts` (panele, listy, zakładki) i `settingsItems.ts` (`panel` albo `field`); prowadzi `focusPlace`
  i jeden `useFocusPlace` w oknie, rozwinięcie panelu bez zapisu układu.
- **T1064** (O3) Kolejność wyników `byWords` (`shared/search.ts`): początek nazwy, początek słowa, środek słowa, słowa pomocnicze.
- **T1065** (O3) `palette/toggles.ts`: z palety przełączane są tylko prefs komputera, dopasowane do bieżącego tekstu; „Cofnij” tylko, gdy wartość jest jak
  po przełączeniu.
- **T1066** (O4) `main/export/saveExport.ts`: nazwa zajmowana plikiem `wx`, potem zapis atomowy w istniejącym folderze (nigdy nie tworzony od nowa); błąd
  folderu → okno, błąd treści → błąd. `exportDir` w config.json; nigdy folder danych FI ani ICTTJ.
- **T1067** (O4) `openSaved` otwiera wyłącznie pliki zapisane eksportem od startu aplikacji.
- **T1068** (O4) `historyRecentDeleted(limit)`: kolejność z nazw plików historii, czytane tylko najnowsze; nieczytelna pominięta, ale policzona. Import nadal
  używa ścisłego `historyDeleted`.
- **T1069** (W6) Kwoty karty „Nowy miesiąc” to stan silnika policzony z rekordami, które zapisze „Zatwierdź miesiąc” (`withApproval`, `approvedAmounts`
  w `calc/newMonth.ts`), nigdy własna suma. Przy kliknięciu liczone jeszcze raz: inne niż pokazane – nic nie zapisane, karta pokazuje nowe, a drugie
  dotknięcie ich nie zatwierdza.
- **T1070** (W6) `settings.budget.monthApproved` (`RRRR-MM`, addytywnie; nieczytelna wartość = brak) – wspólne; „Ukryj do jutra” w `localStorage`
  (`fi.newMonth.putOff`: folder → dzień). „Cofnij” działa tylko w folderze, w którym zapisano.
- **T1071** (W6) `writeLoot`, `writeDocking` zapisują bez toastu i oddają `state()` i `back()`; zapis staje na pierwszej odmowie, znacznik miesiąca
  dopiero po wszystkich zapisach. Szkice zużyte przez działanie oddaje `takeDrafts` (`store/drafts.ts`) – chyba że wpisano je od nowa.
- **T1072** (W6) Sprawy, o które pyta karta, znikają z listy przez `hidden` w `useMatters` (`bridge/newMonthState.ts`, ten sam obiekt Set).
- **T1073** (W6) Test, który w dniach 1–7 liczy na wiersz nadwyżki albo pewnego wpływu, ustawia `monthApproved`; test karty ustawia zegar
  (`tests/e2e/k12-fixture.ts`). Formularz z kilkoma polami kwot i własnym przyciskiem – `useRefusedAmount` (`lib/refusedAmount.ts`): kwota nieprzyjęta
  zatrzymuje zapis; przycisk pod polem, którego wyjście zmienia wysokość wiersza, nie zabiera fokusu przy naciśnięciu (`onMouseDown`).
- **T1074** (T2) Adres `financialintel://wpis` (`src/mobile/openUrl.ts`) tylko otwiera szybki wpis: bez parametrów, reszta ignorowana, `auth` należy do
  logowania. Bez App Intent.
- **T1075** (T2) Adres startu bierze się raz na przebieg aplikacji (znacznik w `sessionStorage`), bo iOS powtarza `getLaunchUrl` po przeładowaniu strony.
  Ten sam adres w 3 s to jedno otwarcie; idzie drogą dotkniętego powiadomienia (`quick`) i wygasa po 60 s.
- **T1076** (T2) Znacznik wieczornego powiadomienia niesie dzień (`evening:<dzień>`); starszy niż wczoraj i dawny `evening` oznaczają trwający wieczór.
  Na komputerze nie pokazuje okna głównego (`noticeShowsWindow`).
- **T1077** (T2) Wpis z wieczoru (`quickOpenOn(dzień, true)`) ma pustą godzinę i „Przypomnij za 30 min” w pasku; szkic trzyma się jeszcze 30 min po
  przypomnieniu, a telefon planuje je w iOS od razu (`useSnoozes`).
- **T1078** (T3) `FiNative.pickImage`: PHPicker bez zgody na zdjęcia; PNG albo JPEG do 16 MB bez zmian, reszta jako JPEG do 6000 px. `hasNative` pyta
  o metodę przed wywołaniem; bez niej otwiera się `<input>` w tym samym dotknięciu.
- **T1079** (T3) Główny przycisk długiego ekranu telefonu to `.phone-pinned`; przy klawiaturze stoi na końcu treści. `phone.css` centruje `.btn` i ikonę
  zwykłego przycisku. Szybki wpis nad `Modal` ma wyższą warstwę.
- **T1080** (T4) Podpis AltStore i skrót to tylko instrukcja (`PhoneGuides.tsx` i `docs/iphone.md`, zmieniane razem). Aplikacja nie zna daty końca podpisu
  i jej nie pokazuje.
- **T1081** „Połącz” zaległej opłaty (`feesToPay`) i pytanie importu o odbiorcę (`payeeAsks`) liczą stan opłaty razem z wydatkami, które mają się nią
  stać (`closedOnceLinked`): dzień płatności bierze się z historii, więc samo połączenie przesuwa okna terminów. Wydatek, który otworzyłby termin
  zapłacony wcześniej, nie jest podawany.
- **T1082** „Cofnij” operacji, korekty albo salda otwarcia policzonych w saldzie potwierdzonym po nich niczego nie usuwa i mówi dlaczego
  (`movesConfirmed`, `keptConfirmed` w `store/undo.ts`; reguła F12 szybkiego wpisu). Saldo potwierdzone wcześniej nie blokuje.
- **T1083** Operacja zapisana jednym kliknięciem w odpowiedzi na sprawę ma id z tego, na co odpowiada (`answerId`): opłata i miesiąc terminu, pozycja
  planowana i dzień, pożyczka i termin raty (częściowa też dzień i kwota), domownik, dzień, kwota i zakupy. Id zajęte albo inna kwota tej opłaty
  z dziś: zwykłe `newId()`. Telefon pamięta własne usunięcie w drodze (`REMOVAL` w `sent` – T1088).
- **T1084** „Cofnij” z dwóch kroków: drugi dopiero po usunięciu pliku na dysku i tylko, gdy następny klik nie zapisał tymczasem tego samego; odmówiony
  plik wraca z resztą. Podział wypłaty: póki jego „Cofnij” czeka na dysk, ta sama wypłata nie dzieli się znowu (`takingBack` – odmowa ze słowem),
  a operacja zmieniona albo policzona tymczasem w potwierdzonym saldzie zostaje razem z podziałem – chyba że nie jest już wypłatą z XTB; podział z drugiego
  urządzenia (to samo id) zostaje ze swoją operacją; „Zatwierdź miesiąc” czeka na całość (`isTakenBack`). Duplikat `ask` ma na liście „Sprawdź”, a sygnał
  dużego zakupu niesie kategorię główną.
- **T1085** Przytrzymany Enter działa raz w całym oknie: `installHeldEnter` (`lib/heldEnter.ts`, komputer i telefon) odrzuca powtórzenia klawisza poza
  `textarea`.
- **T1086** Szybki wpis i komunikaty: przyciski zapisujące i cofające przez `useOneClick`; element wchodzący w miejsce zamkniętego paska przez
  `closedNow` i `useEchoGuard`; jedno cofnięcie wpisu naraz (`undoOnce`); „kwota ze szkicu” to pole formularza `oldAmount`, znoszone zmianą kwoty.
  W czasie wczytywania zdjęcia arkusz (`reading`) nie przyjmuje wpisu; zamknięcie arkusza porzuca zdjęcie (T1091).
- **T1087** Pytanie o usunięcie i pytanie o zmianę tej samej operacji to dwa pytania: `askGuard` zastępuje tylko pytanie tego samego rodzaju, usunięcie
  stoi pierwsze, a potwierdzone zabiera resztę (`dropAsks`).
- **T1088** Znacznik własnego usunięcia telefonu (`REMOVAL` w `sent`) staje przed każdym `graph.remove` rekordu (`removeThere`, jedyne miejsce);
  po 412 schodzi zawsze, po innej odmowie też, chyba że stał po wcześniejszym usunięciu bez odpowiedzi. Plik zniknął, a znacznik stoi: wpis zapisany
  znowu idzie jako nowy plik. Bez odpowiedzi – rozstrzyga najbliższe pobranie (`settleRemovals`, pytanie po id pliku): plik jest – znacznik schodzi, nie
  ma – wpis idzie w tym samym przebiegu. Świadomie nie sprawdzamy, czy w tej samej przerwie w połączeniu usunął go też komputer – zostaje wpis z telefonu,
  raz (dochodzenie po historii na OneDrive zamieniało zwykłe nowe płatności w kopie do wyboru – przegląd R3); tak samo pierwsze wysłanie bez odpowiedzi,
  usunięte potem na komputerze (jak przed 1.29.0 – T572).
- **T1089** Wysłanie, którego wpis cofnięto, zanim OneDrive je przyjął, nie zostawia pliku: bez wpisu nic nie jest wysyłane drugi raz, a przyjęty plik
  bez wpisu i bez nagrobka telefon usuwa od razu.
- **T1090** Drugi klik dwukliku nigdy nie trafia w to, co weszło w miejsce klikniętego elementu: jeden słuchacz okna `installClickEcho`
  (`lib/clickEcho.ts`, komputer i telefon) odrzuca naciśnięcie i klik, gdy element jest inny niż przy pierwszym. Mysz: licznik systemu (`detail` > 1);
  palec: 500 ms i 24 px. Ten sam przycisk, przerwa i wpisanie czegoś pomiędzy – działa. Kolejne pytanie `GuardDialog` ma własny `key`. Straże
  `useOneClick`, `useRowsMoved` i `useEchoGuard` zostają (dłuższy czas, ten sam element).
- **T1091** Zdjęcie ze szybkiego wpisu czeka tylko przy otwartym arkuszu: zamknięcie woła `drop` z `useImagePick`, spóźniony plik i jego błąd nic nie
  robią, a `forgetPick` pozwala wybrać następne.
