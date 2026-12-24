---
paths:
  - "src/shared/import/**"
  - "src/renderer/features/import/**"
  - "src/main/bankFiles.ts"
  - "tests/fixtures/mbank/**"
  - "tests/unit/import*.test.ts"
  - "tests/unit/mbank.test.ts"
  - "tests/unit/duplicates.test.ts"
  - "tests/unit/officer.test.ts"
  - "tests/unit/rules-audit.test.ts"
  - "tests/unit/rules-ap45*.test.ts"
  - "tests/unit/bank-files.test.ts"
  - "tests/fs/bank-files.test.ts"
  - "tests/e2e/import*.spec.ts"
  - "tests/e2e/duplicates.spec.ts"
  - "tests/e2e/learning.spec.ts"
  - "src/renderer/store/bankFiles.ts"
  - "src/renderer/store/officer.ts"
  - "src/renderer/features/settings/ImportTab.tsx"
---

# Import z mBanku

## Przepływ
- `text.ts` (`decodeText`: BOM UTF-8 / UTF-16, UTF-8, Windows-1250; `parseCsv`, `parseCsvTable` – wiersz z niezamkniętym
  cudzysłowem w `unclosed`, import go pomija z powodem, T673; `IMPORT_MAX_BYTES`) → `mbank.ts`
  (`parseMbank` – „Lista operacji” / „Historia rachunku”, `splitDescription`; klucz wiersza zależy od konta –
  `keyOnAccount`) → `classify.ts` (`classifyRow`, `findRule`) → `reconcile.ts` (`planImport` → known / settle / merge /
  new / deleted / elsewhere / maybe; `buildImport`).
- `runImport` (`features/import/state.ts`): tylko do odczytu → zapis zmian → kopia (`backups/pre-import`) → plan od
  nowa → `buildImport` → zapis paczką z rekordem `imports/` (cofnięcie: `shared/import/batch.ts`) → reguły i nazwiska.
  Zmiana tylko kluczy (`keysOnly` – same `altKeys`) to „bez zmian”: bez kopii i paczki (T323).
  Ponad połowa wierszy pliku nowych w parze (data, kwota) z niewziętą operacją z banku konta (`reimportSuspicion`) –
  import staje przed kopią z pytaniem (`reimportAsk`, „Importuj mimo to” = `runImport({ anyway: true })`, T666); pytanie
  trzyma się treści planu (`reimportAskFits` – `planSignature`, nigdy obiekt planu), inny plan je zdejmuje.
  **Pułapka:** klucze wierszy zamraża `import-g4-keys.test.ts` (T665) – zmiana klucza tylko z migracją kluczy w folderach.
  Import trzyma folder (`holdFolder` w `store/data.ts`, T635): `switchFolder` w trakcie odmawia („Trwa import…”), a import
  nie zaczyna się, gdy zmiana folderu już trwa. Po każdym `await` `stay()` (ten sam `dataDir`, bez `switching`) i wynik
  każdego zapisu – „Zaimportowano” tylko po przyjętych, inaczej komunikat, czego nie ma; zmiana folderu w trakcie zamyka
  sesję pliku w `finally` (T636, T235). **Pułapka:** nowe `await` w `runImport` – zaraz po nim `stay()`.
- Krótka lista (W3, T1047–T1052): `todo.ts` (`todoOf`, czysty: opłaty, wątpliwe pary, sklepy – jeden sklep to jeden
  wiersz) → `TodoList.tsx`; klik zmienia tylko `choices`. Podgląd za „Szczegółami pliku” (`details`), sam otwarty tylko
  z powodem (`fullReason`) – nowe zatrzymanie pliku dopisz tam. Odbiorca stałej opłaty (`feePayee.ts`): odpowiedź
  w `choices.fees`, zapis przy imporcie, w paczce `feePayees` / `feeRefusals` – „Cofnij import” cofa oba.
- Usunięte operacje z banku: `shared/import/deleted.ts` (`deletedBankRows` – klucze z `altKeys`, `DeletedRow` z formatem;
  `returnedOf` – meldunek „Wróciły po usunięciu”, tylko `madeByItsImport`), w oknie `features/import/returned.ts`
  (T320, T324, T330–T332). **Pułapka:** czasów z różnych komputerów (`lastImport`, `importedAt`) nie porównuj „później
  niż” – zegary się różnią; porównuj, czy się zmieniły (`importsMark`, T332) – z dziennikiem `log` (klucz na import;
  scalenie `fi.json` zostawia przy koncie jeden czas) i tylko z tym, co jest w folderze, nigdy z czasem dopisanym tutaj.
  **Pułapka (T674):** historia nieczytelna to nigdy „brak usunięć” – `history.deleted` w main rzuca
  `HistoryUnreadableError` (brak pliku – ENOENT – to „nic”, nie-JSON pominięty), `readDeletedBank` daje `unread`, sesja
  `deletedUnread` (ostrzeżenie w Podglądzie, `rereadDeletedBank`), a `runImport` odmawia.
- „Cofnij import” (`shared/import/batch.ts`, okno `features/import/batches.ts`): „zmienione później przez Ciebie” =
  treść inna niż odcisk z paczki (`createdHashes`, `contentHash`, T415). **Pułapka:** zmiany użytkownika nie rozpoznawaj
  po czasie (`updatedAt` kontra chwila paczki) – zapis w trakcie `flushSaves`, zapis bez paczki i zegary komputerów to
  psują; porównuj treść. „Cofnij” cofnięcia nie nadpisuje zmian zrobionych po cofnięciu (`redoneAs`) i odmawia, gdy
  wiersze banku są znowu w budżecie (`redoRefusal` – nigdy dubli).
- Konto importu po numerze rachunku pliku (`accountForNumber`, T322); jedna operacja i jej kopie – `copies.ts`.
  B35 (wiersz zaimportowany na inne konto) tylko z pewnym rachunkiem – numer w pliku albo zapisane numery obu kont znane
  i równe: bez tego (CSV, numer zamaskowany) wiersz innego konta jest jego własny – druga operacja, w panelu duplikatów
  `accountUnsure` „do sprawdzenia” (T667).
  **Pułapka:** `conflicting` nie porównuje `covers` – usuwana kopia oddaje spłacane zakupy przez `takeUserData` (ta sama
  decyzja albo pieniądze tych samych domowników – `takesCovers`), a kopia, której zakupów operacja tutaj nie przejmie,
  nie jest zaznaczona (`coversOtherwise`, `dropsCovers`; T321, T333). Decyzja (`decision`) to też prezent (operacji
  i linii) i sposób pieniędzy domownika (`inflowText` – jak `inflowPlanOf`; D141, IMR-2); operacja bez decyzji bierze
  z kopii całą, z `gift` / `inflowKind` / `share` (D140); usuwana kopia oddaje tagi (`withTags`) i `awaitReturn` (IMR-3).
- Pliki z banku w Pobranych: `main/bankFiles.ts` + `shared/import/bankFiles.ts`.
- CSV innego banku (AP-43, T460–T462): `csv.ts` (`guessCsv`, `parseMappedCsv`, `mappingFits`) – mapowanie przy koncie
  (`csvMapping`, czytane tylko przez `accountMapping`), plik jako `MbankFile` 'csv', dalej ten sam plan. Format wiersza
  mówi przedrostek klucza (`csv:` – `keyKindOf`); **pułapka:** `bank.format` zostaje 'mbank', `bank.source` dla CSV nie
  zapisuj (1.15.9 by je zgubiło). Tożsamość – cały wiersz pliku (`rowText`, w limicie 2000 z odciskiem), nigdy role
  kolumn; rodzaj operacji słowami, które czyta `classify.ts` (`readsOperation`, `operationOf`) – nowe słowo rozpoznania
  dodaj w `classify.ts` (`isTransferOperation`…), nie listą w `csv.ts`.
- Zrzut ekranu (D118, T779–T787): `screen/pixels.ts` (`prepare` – szary obraz, kreski wymazane, powiększenie) →
  rozpoznanie w oknie → `screen/layout.ts` (`readScreen` – wiersze, daty, kwota, `cancelled`) → `screen/file.ts`
  (`screenFile` – `MbankFile` 'zrzut') → `analyzeImport({ parsed })`, dalej ten sam plan. Klucz `scr:` (`keyKindOf`);
  **pułapka:** `bank.source` dla zrzutu nie zapisuj (jak CSV); miara B5 łączy zrzut też ze zrzutem (`byMeasure`), nazwy
  przez `alikeNames(…, screen)` – tolerancja błędów rozpoznania (`misreadAlike`) tylko przy wierszu zrzutu.
  Komputer (T797–T799): `features/import/screen.ts` (sklep „Sprawdź odczytane operacje”, osobny od `useImport`; rozpoznanie
  ładowane dynamicznym `import()`) → `screenToImport` → `loadScreenFile(name, file, accountId)` w `state.ts` (te same strażniki
  co `loadImportFile` – wspólne `openFile`; bez DOM, używa go też telefon). **Pułapka:** `runImport` dla `zrzut` nie rusza
  `lastImport` ani `coveredTo` konta (zrzut to kilka operacji, nie okres – przypomnienie o pliku z banku działa dalej); teksty
  „znalezione w innym formacie” (`useOtherFormat`) biorą format z operacji, nie z formatu planu; dziennika `log` też nie
  pisze (T813 – `settingsRedone` przywraca wpis tylko, gdy `after.lastImport === at`).
  **Pułapka (T810, T816):** zrzut pokazuje część dnia – dopasowanie do operacji tylko ze zrzutów jest pewne według
  `screenDoubts` (dzień cały w którymś zrzucie, ucięty po tej samej stronie albo zrzut z każdą inną operacją tamtego
  importu, co najmniej jedną; dni importu z dat w kluczach – `readDay`, nigdy z `t.date`), inaczej `maybe`: pominięty,
  zaznaczony (`restoreDeleted`, `takenBack`) – nowa operacja z kolejnym wolnym wystąpieniem klucza, nigdy kluczem tamtej,
  albo `join` (T818, `maybeJoins`: wpis ręczny / strona przelewu z drugiego przebiegu `joinWaiting`). Pokrycie zrzutu
  (`coverageOf`, T817): dni wierszy wziętych i puste dni między pierwszym a ostatnim; dzień tylko z niewziętymi
  (`notTakenDays` – `screenFile` dostaje całą listę z `take`) nie. Linia bez odczytanej kwoty z nazwą i znakiem wiersza
  (`Read.unread`) to wiersz `amount: null`, `doubt: 'amount'`, nie nagłówek dnia (IMP-1); nagłówek – sama data. Wpisy ręczne, duplikaty, płatności planowane –
  `alikeNames` / `looseMatch(…, screen)`; duplikaty nie grupują `scr:` między kontami (T814).
  Telefon (Z4, T800–T809, T819): `app/PhoneScreenshot.tsx` → `planScreen` (sesja importu z listą przy każdej jej zmianie –
  `loadScreenFile(…, { quiet })` bez migawki N12, `planned = { sig, file, ids }`; „To inna operacja” w `useScreen.picks` po
  id wiersza listy, `syncPicks` na każdy plan; „Odrzuć” – `discardScreenImport`) → `screenPreview` (wiersz planu ↔ wiersz
  listy po `row.line`) → `addScreen` = `runImport({ quiet })` z pustymi `choices` (propozycje bez decyzji i uczenia reguł),
  tylko z czymś nowym; na telefonie (`importOnPhone`) bez `importBackup`, paczka do „Cofnij” zostaje. `runImport` zwraca
  `ImportDone`, gdy operacje weszły (`partial` – czego folder potem nie przyjął, T812), albo null. **Pułapka:** plik planu
  z Workera to jego kopia – porównuj `useImport.file` z zapamiętanym po wczytaniu, nigdy z wysłanym do `loadScreenFile`.
- Kwota w walucie (AP-48, T494): import jej nie pisze (wiersz w innej walucie pominięty); usuwana kopia ją oddaje.

## Rozpoznanie
- Kolejność: reguła (`findRule`: marka → cała nazwa → „zawiera” → słowo użytkownika; tryb `amount` z `maxAmount`) →
  pożyczka z Radaru → przelew własny → domownik → XTB → bankomat, zwrot towaru → „jak ostatnio” → opłata banku, sieć,
  słowo. Pożyczka tylko otwarta i od dnia jej udzielenia – z regułą i bez (`loanFor`). Reguła innego rodzaju ustępuje
  pożyczce, domownikowi i XTB (`ruleGivesWay`, T325); słowo z tytułu i przelew własny zostają regułą. Audyt reguł
  (`audit.ts`) zgłasza tylko to, czemu reguła ustępuje teraz – ta sama `loanFor`; kategorii reguły zarchiwizowanej nie
  stosuje (`startAudit(…, categories)`, jak `classifyRow` – N86, IMP-2).
- „Jak ostatnio” (D3, T991–T993): `brandHistory` (`officer.ts`). Dwie różne ostatnie kategorie marki to pytanie, kategoria
  samego słownika nie jest wyborem użytkownika (`own`), nazwa wielu sklepów („BLIK 48501”) nic nie mówi (`tellsWho`).
- Reguły z warunkami (AP-45, T467–T471, `shared/import/conditions.ts`): tryb `conditions` (starsza wersja go pomija),
  „wszystkie” z ≥ 2 warunkami przed regułami jednego dopasowania, jeden warunek i „którykolwiek” po słowach; kierunek to
  pole reguły (zawsze I). Każde wywołanie `findRule` z wiersza / operacji podaje kwotę i konto – bez nich warunek kwoty
  i konta nie jest spełniony. „O tytule” – `decidedByTitle`, nigdy `mode === 'keyword'` wprost. **Pułapka:** zmiana
  dopasowania reguł jednego warunku – `rules-ap45-golden` (wynik sprzed 1.16.0) musi przejść bez zapisu od nowa.
  Wpisy ręczne: tylko reguły `manual` – kategoria sama (`shopHint`, `ui.md`), kto płaci na klik (`manualRuleHint`, `hintChanges`).
  Wzorzec „/…/” (T670–T672): sprawdzany na `nameText` / `titleText` (`patternText` – te same słowa, z których robi go
  `regexFromRow`) i dalej na kluczach; flagi `g` / `y` pomijane (`lastIndex`); edytor ostrzega (`patternWarning`).
  **Pułapka:** klucze nazwy nie mają spacji – wzorca nie sprawdzaj tylko na nich; nowe pole `RuleTarget` – też w `matchRule`.
  **Pułapka (przegląd R1 9):** `rule.conditions`, `rule.combine` i `account.csvMapping` mogą być surowe (nowsza wersja)
  – czytaj tylko przez `conditionsOf`, `combineOf`, `readCsvMapping`; nigdy `.catch(undefined)` na polu nowszej wersji.
- Decyzja zbiorcza nie zmienia pożyczki, PIT-38, XTB ani pieniędzy domownika decyzją innego rodzaju (`bulkKeeps`, T326);
  „+ domownik” tylko przy zwykłym wpływie od obcej osoby (`offersNewMember`).
- „w tym za X” (D81): części wierszy liczy tylko `rowShares` – grupa / temat rozkłada kwotę po kolei, najwyżej to, co X
  ma oddać z zakupami pliku, bez jego własnych wpłat pliku (`owedWithFile`, T328); ekran (`sharesView`, uwagi przy linii
  `lineSpreads` – zawsze jednej decyzji) i `runImport` z tego samego. Temat z decyzją swoich marek (N78 – `themeShows`,
  `themeCommon`: decyzja pierwszej marki, nic nie sumowane): bez linii z kwotą zmiana tam to decyzja tematu; kilka marek
  z liniami ('brands') – linie zostają w markach, zmiana w temacie trafia do każdej marki (`chooseThemeRow`, T336).
  **Pułapka:** kwota tematu jest dla wszystkich jego wierszy razem, kwota marki – dla jej wierszy: nie składaj linii marek
  w jedną decyzję tematu. **Pułapka:** `sameChoice` pomija linie 0 zł – do „czy wiersz ma własną decyzję” nie wystarcza
  (`rowSharesChoice`, T327). Nadwyżka w „w tym za” i regułach (D102, T522–T526, od 1.19.0): reguła pamięta `alsoFor` i
  `surplusSplit` (`'even' | 'debts'`) bez stałych kwot PLN dla domowników (`each: true`, `amount: 0` – najpierw aktualny
  dług z `owedWithFile`, potem wolna nadwyżka przez `surplusView` + `evenShares` / `debtShares`). Nadwyżka dla osoby z
  `inflow: 'ask'` (linia `surplus: true` bez `inflowKind` albo spłata na wierszu > `owedLeftOfRow` bez `advanceChosen`)
  trzyma temat jako `'todo'` (`hasUnansweredAskSurplus`); odpowiedź na linii reguły zostawia `each: true` (`advanceChosen:
  true`, `ask: undefined`) i zapisuje głos w `inflowVotes`.
- Wpłata domownika (AP-4, T351): opcje `household:<osoba>:income|advance|all-income|all-advance`, jedna nazwa wyboru
  (`MEMBER_MONEY_TEXT` – lista, temat, podgląd, reguła). „spłata, reszta jako …” = `inflowKind: 'repay'` + `advance`.
  Cel inny niż spłata to inna grupa (`proposalSig` – `in:…`, T668). Pytanie o resztę i jej kwota – tylko `restsAsked`
  (T996: księga po zapisie pliku, nigdy „dług − suma” – przelew sprzed zakupu niczego nie spłaca).
  Reguła reszty nie zapamiętuje – „spłata” bierze ją z ustawienia osoby (D80 b, `restNotOfRule` w edytorze reguły).
  **Pułapka:** opcja „reszta jako zaliczka” nigdy `inflowKind: 'advance'` (AF-8 – reguła uczyła się omijać dług).
  **Pułapka:** zmiana w liście w obrębie tej samej osoby zostawia linie „w tym za” i części pożyczki (`listChoice` – cel
  wpłaty, T336); `choiceFor` sam linii nie niesie (inny rodzaj).
- Spłata pożyczki częścią (D100, T357): linia „w tym” z `loanId` (`memberId` '') przy każdym wpływie (domownika i
  zwykłym); w `rowShares` pożyczka to klucz `loanKey` – dług z `owedWithFile(…, loans)`, spłaty całością pliku jak własne
  pieniądze. `sharesView` wszędzie z `fleet.loans` (jedna pamięć). **Pułapka:** linie porównuj po `shareWho`, nie
  `memberId`; bez pożyczki w `owed` część grupy = 0 (zamknięta – słusznie). **Pułapka:** część z reguły (`each`) to
  kwota każdej wpłaty, linia grupy / tematu – razem (T328): zmiana z listy ją zostawia (`each` zostaje), zmiana kwoty
  albo pożyczki linii zdejmuje `each`; `loanAmount` reguły tylko z kwoty każdej wpłaty (`ruleDecisionOf(c, rows)`, T368).
- Rodzaje `PER_OPERATION_KINDS` (pożyczka, PIT-38, XTB) nigdy regułą – poza spłatą pożyczki z Radaru (T358: `loanId`,
  `loanAmount`; tylko otwarta od swojego dnia – `ruleLoanFor`; „zapamiętaj” domyślnie wyłączone – `remembersByDefault`
  w `groupsDecided`, jedynym księgowaniu decyzji grup).
  Kategoria mBanku tylko jako podpowiedź (`hintFor`); kilka kategorii do wyboru – `categoryHints` z `hintIndexNow`.
- Bankomat (D100, AP-33, T422): przelew własny pliku → konto gotówki (`ClassifyContext.cash` z `cashAccountOf`, nigdy
  konto pliku), bez niego wydatek „Gotówka” i propozycja konta przy pliku (`features/import/cash.tsx`). **Pułapka:**
  reguła wydatku „Gotówka” na wypłacie ustępuje przelewowi (`isCashExpenseRule`) – dlatego „zapamiętaj” jej nie uczy
  przy koncie gotówki (`ImportPlan.cash`); nowe wejście planu z ustawień dopisz do `PlanInputs` (tu: `accounts`).
- Nazwy czyszczone `cleanBankName`; klucze sprzed 1.2.3 (`bankName`, `RuleTarget.legacy`) muszą dalej pasować –
  zmiana kluczy nie może osierocić reguł zapisanych w folderach użytkownika.
- Słowo kluczowe z ekranu importu (propozycja słowa, pasek zaznaczonych) – tylko `addKeywordRule` (toast z „Cofnij”,
  T676), nigdy `saveKeywordRule` wprost. „Zastosuj do historii” – wiersz i podsumowanie z `historyChangeText` /
  `historyChangesText` (zmiana finansującego widoczna – `ruleChange`, T675).
- Łączenie i duplikaty: `looseMatch` (kwota, ±3 dni, podobieństwo kontrahenta), także między kontami; ręczna płatność
  stałej opłaty – z wierszem tego samego terminu, choćby po tygodniach (`feePairs`, T994: jedna reguła planu i panelu).
  Połączony wpis bez kategorii bierze ją z pliku (`categoryOfJoined`, T995). Decyzja użytkownika („Nie łącz”,
  `notDuplicates`, `notSimilar`) zawsze wygrywa. **Pułapka:** `notDuplicates` trzyma też „zostaw” innych meldunków
  (`back:`, `correction:`, `transfer:`, `transfer-lone:`, AP-4: `advanceRule:`, `advanceKept:`, A4: `feePayee:`) – pary panelu duplikatów
  tylko przez `isDuplicatePairKey`; klucz nowego meldunku – z przedrostkiem w `REPORT_KEY_PREFIXES` (`duplicates.ts`).
- Saldo z „historii rachunku” (`statement.ts`): różnica z samych świeżych wpisów bez wiersza banku to nie korekta –
  `waitingOf` (T997); każde miejsce, które po imporcie proponuje korektę, pyta najpierw o to.
- Tożsamość wiersza między formatami (B5) to miara, nie klucz – stosuj ją wszędzie, gdzie działa klucz: przy usuniętych
  (T320), na kontach tego samego numeru rachunku (T321), przy rozliczeniu (stary klucz w `altKeys`, T323). Kolejność
  przejść planu ma znaczenie: B5 tutaj bierze też wiersze `elsewhere` z B35 (kopia → `RowCopy`, „usuń duplikat”), a
  usunięte – po wszystkich przejściach „już w budżecie”.
- **Pułapka:** rekord usunięty przez sam import nie jest usunięciem użytkownika – tylko jego klucze zatrzymują wiersz;
  usuwaj go z `reason: 'import'` (znak `byImport` w historii, T331) i dopisuj do paczki, nie usuwaj obok niej – także
  ponownie przy „Cofnij” cofnięcia importu (`redoImport`).
- **Pułapka:** połączenie z ręcznie wpisaną i rozliczenie nadpisują `bank` (`importedAt`, `source`) – „kiedy i jakim
  plikiem przyszedł wiersz” to nie „kiedy import zrobił operację” (`createdAt`, T330).

## Wydajność
- Otwarcie pliku w Web Workerze (AP-35, T463): `shared/import/analyze.ts` (`analyzeImport` – ta sama w oknie bez Workera),
  klient `features/import/analysis.ts`. **Pułapka (T464):** operacje planu przez wiadomość tylko jako `txRef` i z powrotem
  `planFromWire` z listy okna – widok strony przelewu (`sideOf`) poznaje się po obiekcie; nowe pole planu z operacją dopisz
  do `planToWire` / `planFromWire`. Ponowny plan po zmianie danych też w Workerze (`replanInWorker`: sesja pliku w Workerze,
  tylko zmiany operacji); każde niepowodzenie Workera – okno.
- Pamięć `brandOf` / `counterpartyKey` do 50 tys.; plan od nowa tylko przy zmianie treści (`BY_CONTENT` + `deepEqual`);
  listy ekranu po 100 (`ShowMore`), `memo` tematów, marek i wierszy. Wiersz bez linii nie czyta rozkładu pliku przy
  każdej zmianie – tylko przycisk (`rowPartsOf` 'add'); audyt reguł zależy od tekstu `advanceRulesKept`, nie od całej
  mapy `notDuplicates` (przegląd N2 2.13–2.14).

## Dane testowe
- `tests/fixtures/mbank/` – tylko zanonimizowane (T44) albo syntetyczne; z CRLF i BOM jak z banku (`.gitattributes`).

Szczegóły i powody zmian: `docs/archiwum/claude-md-do-1.15.4.md` (Grep po nazwie funkcji), `docs/decyzje.md` (D) i `docs/decyzje-techniczne*.md` (T).
