---
paths:
  - "src/mobile/app/**"
  - "src/mobile/main.tsx"
  - "src/mobile/phone.css"
  - "src/mobile/styles.css"
  - "src/mobile/index.html"
  - "src/renderer/components/compact.ts"
  - "tests/e2e-mobile/**"
---

# iPhone – ekrany i dotyk

- Ekrany telefonu: `app/` (`PhoneApp`, `Shell`, `Connect`, `PhoneBridge`, `PhoneOperations`, `PhoneInbox`,
  `PhoneDuplicates`, `PhoneSettings`, `PhoneGuides`, `PhoneScreenshot`, `notices.ts`); ekrany komputera dostosowują się przez `CompactContext`
  (`components/compact.ts`) – renderer komputera bez zmian. Ekran tylko telefonu (bez trasy w menu komputera – `PAGE_IDS`)
  to wartość `PhoneTab` (`app/tabs.ts`: `settings` = „Telefon”, `screenshot` = „Dodaj ze zrzutu ekranu”, T800).

## Checklista UX każdego ekranu (RD X-1…X-21, D862–D883) – wpisz ją do kontraktu kroku
- Cel dotyku ≥ 44 × 44 pt (także „×”, ‹ ›, ikony; mniejszy przycisk – pole dotyku przez `::after`).
- Każdy arkusz, okno i baner do zamknięcia ma „×” (`aria-label="Zamknij"`); szkic – także „Anuluj”.
- Bez słów klawiatury i myszy w tekstach ekranu: Ctrl, Esc, Enter, „Kliknij”, „najedź” (na telefonie „Dotknij”) – test
  jak RD `phone-no-keys.test.ts`.
- Tekst ≥ 11 pt; zamiast blokady powiększenia (`maximum-scale=1` w `index.html` FI) rozmiar tekstu 100 / 115 / 130 %.
- `min-w-0` na liniach statusu i dzieciach `flex` z tekstem (RD P-23 – bez niego wypychają ekran w bok).
- Pole na telefonie ma czcionkę 16 px, a szerokości komputera są w px na 13 px: najmniejszą szerokość daje `data-field`
  (ustawiają je `AmountField`, `NumberField`, `DateField`, `MonthField`, `TimeField`) w `phone.css`, w `em`; węższe
  wcięcie pola – `--field-min`. Test: `expectFieldsWhole` (`tests/e2e-mobile/field-fit.ts`, T904).
- Kwoty bez łamania: `whitespace-nowrap` / `[overflow-wrap:normal]` (RD T4814) – „1 050,00 zł” w jednej linii.
- Akcje pieniężne (zaksięguj, dokuj, zwrot, „Cofnij”) odporne na dwuklik – niżej.

## Dwuklik akcji pieniężnych (RD D946–D949, T5200–T5227 – dwa wydania poprawek)
- Na dotyku drugie dotknięcie przychodzi, zanim widok przeczyta zmianę: druga akcja na tym samym rekordzie daje
  „… już nie ma” albo podwójny zapis.
- Wzorzec RD `src/renderer/lib/busy.ts`: `useBusy` – jedna akcja naraz, przycisk `disabled` w trakcie; `useHeldBusy(seen)`
  – blokada trwa po akcji, aż przyjdzie nowy odczyt widoku (≤ 5 s, nigdy na stałe). Odmowy z kodem pokazywane cicho,
  czerwony dymek zawsze z wpisem w logu. Test: „drugie wywołanie to cisza” (jeden zapis, bez błędu).
- **FI robi to inaczej (T581, T598):** `lib/tapGuard.ts` – osłona czasowa 900 ms (`TAP_GUARD_MS`; `createTapGuard`,
  `tapOnce` z kluczem, `isArmEcho` dla potwierdzenia w miejscu przycisku), tylko na telefonie; `busy.ts` w FI nie ma.
  Zapis dłuższy niż 900 ms nie jest chroniony – drugie dotknięcie przechodzi (RD potrzebował na to `useHeldBusy`,
  D946–D949); czasu zapisu na telefonie nie mierzono. Nowa akcja pieniężna – przez haki z `lib/useTapGuard.ts`.

## Klawiatura (RD `telefon-klawiatura.md`, T5240–T5250) – przed ekranami z polami kwot (Ładownia, Ustawienia)
- `@capacitor/keyboard` z `resize: none`, jeden hak `useKeyboardInset` (zmienna `--kb-inset`), `visualViewport` jako
  zapas; wtyczka przez `ios/App/CapApp-SPM/Package.swift` + `npx cap sync ios`.

## Testy ekranów
- E2E `tests/e2e-mobile/*`: Chromium na Linuksie (job `e2e-mobile`), WebKit w jobie `ios`; bez ponowień – niestabilny
  test telefonu to błąd do naprawy, nie do powtórzenia.
- Ustalony zegar (godzina, dzień tygodnia), nie „jutro” z kalendarza; w ciszy nocnej nowy wpis nie ma godziny (`testy.md`).
- Wzorce RD przy nowych ekranach: `phone-screens.test.ts` (jsdom), `touch.ts` (`touchHeight`), `przegladPhone.ts`
  (bogate dane, `viewport`, `insets`, `hour`), zrzuty 390×844 i 375×667.
- Ekrany komputera na telefonie (iD, iE; T580–T595, T585): reguły dotyku są **jedne dla całego okna** – `html[data-phone]`
  (ustawia `PhoneApp.mount`) w `phone.css`: cele ≥ 44 pt, teksty ≥ 11 pt, pola 16 px, kwoty `nowrap`, tabela to własny
  przewijany pas; obejmują ekrany, arkusze (`Modal`, szybki wpis) i toasty. Nie ma markerów na ekranie – kontrolka, która
  ma zostać mała (pasek telefonu), dostaje `data-dense`; nowy ekran sprawdza test `smallTargets` z `phone-id.spec.ts`.
  `Modal` na telefonie to arkusz od dołu z „×” (dotknięcie obok nie zamyka, pole w toku zapisuje się przed zamknięciem);
  `Field` na telefonie zawsze z etykietą nad polem; dotknięcie elementu z `title` pokazuje podpowiedź (`PhoneTip` w
  `Shell`); szkic formularza w arkuszu: „×” zostawia go, „Anuluj” kasuje; akcja piszące pieniądze (płatność,
  przeniesienie, nowy rekord) – `useTapGuard`, a lista przycisków pod jednym hookiem – `useTapOnce(klucz)` (oba z
  `lib/useTapGuard.ts` nad `lib/tapGuard.ts`, jeden czas 900 ms; lista, z której wiersz znika – `useOneClick`), nie goły `onClick`; bez słów o klawiszach i
  przeciąganiu (`NO_KEYS` w E2E). Zrzuty dla użytkownika: `FI_PHONE_SHOTS=1` + `phone-*-shots.spec.ts` (poza repo).
- **Komponent zamontowany na stałe pod `Shell` (arkusz szybkiego wpisu – U-1, T620):** nasłuch na `window` (klawisze,
  toasty) działa tylko przy widocznym widoku – `QuickApp` pyta `quickHidden(document)` (`features/quick/sheet.ts`).
  Zamknięty arkusz trzyma szkic (T582), a Enter w polu innego ekranu zapisywał go po cichu (E2E `phone-quick-keys.spec.ts`).
- Przycisk, który na komputerze jest niewidoczną nakładką na polu (hover, `opacity-0`), na telefonie dostaje 44×44 i
  zakrywa pole (U-2, T621): na telefonie (`CompactContext`) to widoczny osobny przycisk obok pola, strefa dotyku bez
  zachodzenia; test `phone-yearplan.spec.ts`. Szerokość kolumny tabeli telefonu wyznacza zawartość (`display:block` na
  `table` wyłącza `table-fixed` i `w-[…]`), nie klasa szerokości.
- Pasek komputera z wieloma polami (zmiany zbiorcze) na telefonie nie stoi pod listą – zjada ją na 375×667 i przy 130 %:
  jedna linia (licznik + „Zmień…”), pola w arkuszu `Modal` (X-1, T689). Arkusz własny (nie `Modal`) – `role="dialog"`,
  `aria-modal`, nazwa i `useFocusTrap` (zamontowany na stałe – pułapka tylko otwarty); przełącznik z `aria-label`; tekst
  szybkiego wpisu bez skrótów (`NO_KEYS` z `Alt+`), seria – przycisk „Zapisz i następny” (T691–T693).
- Wiersz listy komputera z częściami o stałej szerokości (data, kwota, odznaki, stan) na telefonie ucina nazwę do zera –
  w `compact` dwie linie: nazwa i kwota, pod nimi dzień, stan i odznaki z zawijaniem (wzór `DeliveryRow` w
  `DockPanel`, 1.24.0); sprawdź zrzutem 390×844, nie tylko `smallTargets` i `fitsWidth`. **Pułapka:** `min-width: 44px`
  każdego `button` w `phone.css` (poza warstwami – wygrywa z klasami) pozwala mu w `flex` zwęzić się poniżej własnych
  słów: tekst wychodzi za ramkę. Kilka przycisków obok siebie – `style={{ minWidth: 'fit-content' }}` i zawijanie.
- **Start i ekrany łączenia (1.24.5, T680, T683, T684):** `main.tsx` montuje ekrany obok `startPhone` (`mount(started)`); okno
  (`Shell`) czeka na koniec startu i ustawienia telefonu (`windowReady` w `PhoneApp`) – nie wołaj `window.fi` przed końcem
  startu. „Inny folder” → „Wróć” (`folderBack`, `backFromFolder`), także bez sieci. Przycisk, który pyta (jak
  `SignOutButton`), zostaje na miejscu (wyłączony), pytanie idzie za nim – obok nic nie rośnie pod palcem; E2E
  `phone-start-folder.spec.ts` (dwa dotknięcia `page.mouse.click` w to samo miejsce). Przycisk wyłączony na czas (przerwa
  OneDrive) – powód z godziną obok (`aria-describedby`), sam wraca (`useUntil` nad `whenPassed` – zegar przed
  czasem uzbrajany znowu); E2E z `page.clock` (`fastForward`), oczekiwany czas z `Date.now()` strony w chwili porażki.
- Czytelność (G5-4, T694–T699): jedna liczba spraw – lista i licznik z `useMatters`; co rozstrzyga tylko
  komputer (`ON_COMPUTER`), stoi w „Do wiadomości” z „na komputerze”, bez przycisku i licznika;
  przygaszony tekst – kolory „Wyższego kontrastu” w `html[data-phone]` (test `phone-contrast.test.ts`); mała kontrolka
  paska – `data-dense` + `.phone-hit` (`::after` do 44 pt); tekst SVG liczy się z rysunkiem (rozmiar × skala `viewBox`) –
  w `compact` ≥ 11 px; tabela z miesiącami w kolumnach – `data-scroll-end` (otwiera się przy najnowszym, `tableEdges.ts`);
  nagłówek ekranu na telefonie: stały tylko szukanie / przełącznik miesiąca, reszta w przewijanej treści. E2E
  `phone-czytelnosc.spec.ts`.
- **Wygląd 6a (W5, T764–T769):** pasek u góry 44 pt (nazwa budżetu, synchronizacja, „zł”, „+” = szybki wpis,
  `phone-nav-quick`); duży tytuł `CompactTitle` (`components/PageHeader.tsx`, 28 px) przewija się z ekranem – ekran z własnym
  przewijaniem (Operacje, Plan) rysuje go w nim, sticky zostaje tylko szukanie / ‹ miesiąc ›. Zakładki: `app/tabs.ts`
  (Pulpit, Operacje, Plan, Cele, Więcej; ikony 24 px z linią 1,5 px – `strokeWidth = 1.5 × 16 / rozmiar`); „Do
  zrobienia” to wiersz „Więcej” (`phone-nav-inbox`), licznik na `phone-nav-more`. Karta (`[data-panel]`) 16 px od krawędzi, kreska
  1 px, promień 8 px (`phone.css`) – treść karty ma 324 px przy 390 pt (300 przy 375): stała szerokość SVG / siatki
  (Killzones, Forecast) liczy się z tego, test X-9. Operacje: dni z `app/opsDays.ts` – nagłówek dnia w pierwszym
  wierszu (wirtualizer liczy operacje, nie dni). Zrzuty: `phone-6a-shots.spec.ts`; E2E `phone-6a.spec.ts`.
- **Od 1.29.0 (T2, T3):** główny przycisk długiego ekranu – `.phone-pinned` (przyklejony do dołu, przy klawiaturze na końcu
  treści); pytania i powody nad przyciskiem, żeby nie uciekał spod palca. Wybór zdjęcia – `useImagePick` (systemowe Zdjęcia,
  bez metody w powłoce pole pliku kliknięte w tym samym dotknięciu). Szybki wpis otwarty nad oknem `Modal` dostaje wyższą
  warstwę (`QuickSheet`). Przycisk z samą ikoną: `phone.css` centruje `.btn` i ikonę zwykłego przycisku, własny
  `flex items-center` potrzebuje `justify-center` – pilnuje `phone-wejscie.spec.ts`.
