# Obszar U – interfejs telefonu (kod)

## Pokrycie

**Przeczytane w całości:** `src/mobile/app/Shell.tsx`, `PhoneApp.tsx`, `Connect.tsx`, `SignOut.tsx`, `PhoneSettings.tsx`,
`PhoneScreens.tsx`, `PhoneOperations.tsx`; `src/mobile/phone.css`, `styles.css`, `keyboard.ts`, `keyboardInset.ts`,
`textSize.ts`, `index.html`; `src/renderer/features/quick/QuickApp.tsx`, `src/renderer/lib/tapGuard.ts`, hooki
`useTapGuard` / `useTapOnce` / `useArmEcho`, `components/Modal.tsx`, `components/ConfirmButton.tsx`, `PhoneTip`,
`features/month/YearPlan.tsx`, `features/month/IncomePanel.tsx`, `features/balances/ConfirmToday.tsx`. Testy:
`tests/unit/phone-css.test.ts`, `tap-guard.test.ts`, `game-phone-store.test.ts`; w `tests/e2e-mobile/` – `phone-klawiatura`,
`phone-ic` i miejsca z `NO_KEYS` / `smallTargets` / `fitsWidth` w `phone-dok` i `phone-id`.

**Częściowo (fragmenty związane z UI telefonu):** `src/mobile/phone.ts` (`foreground`, `chooseFolder`, `changeFolder`,
`signOut`), `src/mobile/host/host.ts` (Emitter, `onChange`), `src/renderer/store/data.ts` (`boot`),
`store/quickHost.ts` (`quickAdd`), `store/ui.ts` (`commitActiveField`), `features/month/actions.ts` (`copyOnward`),
`components/fields.tsx` i `ui.tsx` (Enter / Esc pól), `Popover.tsx`, `features/dock/DockPanel.tsx`,
`features/bridge/BridgePage.tsx` (ostatnie operacje), `features/radar/Calendar.tsx`. `PhoneInbox.tsx`,
`PhoneBridge.tsx`, `PhoneDuplicates.tsx`, `PhoneBackground.tsx` i `notices.ts` przejrzałem pobieżnie, bez znalezisk.

**Nie przeczytane w całości:** `CargoPage`, `StarMapPage`, zakładki Wywiadu, zakładki Ustawień budżetu (Konta,
Kategorie, Domownicy), `DockingDialog`, `MonthPage`, `RadarPage`, `OperationEditor`. W tych plikach sprawdziłem Grepem
tylko strażników dotyku i gałęzie `compact`. Próbą zmierzyłem przewijanie w bok na 11 ekranach przy 100 / 115 / 130 %.

**Czego nie sprawdzono:**
- WebKit ani prawdziwego iOS: wszystkie próby szły w Chromium z profilem „iPhone 13” na gotowym pakiecie `out/mobile` z trybu
  e2e. Pakiet zbudowano 06.12 o 00:19 UTC, czyli po ostatniej zmianie `src/` (172a9cf, 05.12 23:52 UTC). Sam niczego nie
  budowałem.
- Klawiatury ekranowej iOS: `--kb-inset` ocenione tylko z kodu.
- VoiceOver: dostępność oceniona tylko z kodu.

Punkt odniesienia: RegulatedDay `docs/przeglad-telefonu-wyniki.md`, przeszukany Grepem po nagłówkach P-… dla obszaru U.

**Próby:** wszystkie w `docs/przeglad-1.24.0/proby/U/`, uruchamiane przez
`npx playwright test -c docs/przeglad-1.24.0/proby/U/probe.config.ts`. W repozytorium nie zapisałem żadnego pliku.
- `quick-enter.probe.ts`
- `yearplan-copy.probe.ts`
- `yearplan-probe.mjs` (geometria komórki na prawdziwym Tailwind + `phone.css`)
- `textsize.probe.ts`
- `overflow-detail.probe.ts`
- logi: `run-*.log`

## Znaleziska

### U-1 · critical · Enter w dowolnym polu zapisuje ukryty, porzucony szkic szybkiego wpisu jako wydatek

- **Gdzie:**
  - `src/mobile/app/Shell.tsx:228-236`: `QuickSheet` montuje `<QuickApp/>` zawsze; zamknięty arkusz dostaje tylko klasę
    `hidden`.
  - `src/renderer/features/quick/QuickApp.tsx:596-607`: `onKey` przy Enter wywołuje `e.preventDefault()`, `blur()` i
    `saveRef.current(andNext)`.
  - `QuickApp.tsx:616-620`: nasłuch `window.addEventListener('keydown', onKey)` nie sprawdza, czy arkusz jest otwarty.
    Taka kontrola istnieje tylko dla toastów (`:183-186`, T593).
  - `src/renderer/store/quickHost.ts:269-320`: `quickAdd` → `addRecord` (`:301`) i toast „Szybki wpis: X.” na 2,5 s bez „Cofnij” (`:316-317`).
  - Pola, które przepuszczają Enter do `window`: `components/fields.tsx:103-104` (`AmountField`: Enter → `blur()`, bez
    `stopPropagation`), `components/ui.tsx:233` i `:572`.
- **Scenariusz:**
  1. Na telefonie „+” (szybki wpis) → kwota 45, kontrahent „Żabka” → „×”. Szkic zostaje świadomie (F7, `QuickApp.tsx:156-169`).
  2. Później Operacje → szukaj „lidl” → klawisz „Szukaj” / return na klawiaturze iOS.
  3. W folderze pojawia się transakcja „Żabka” −4500 gr, a na ekranie toast „Szybki wpis: Żabka.” bez „Cofnij”.
  - To samo daje Enter w „Nazwa okrętu” (Ustawienia budżetu) i w każdym polu tekstowym edytora operacji, nazw kont, kategorii
    i tagów.
  - Szkic żyje w stanie Reacta przez cały czas życia aplikacji w pamięci, nie tylko przez 30 minut. Pół godziny decyduje
    tylko o tym, czy szkic wróci przy następnym otwarciu.
  - Gdy użytkownik porzucił szkic dlatego, że ten wydatek już był wpisany, powstaje podwójny wpis.
- **Dowód:** próba `quick-enter.probe.ts`, uruchomiona dwa razy, za każdym razem ten sam wynik.
  - Wariant Operacje: `{"before":1,"after":2,"toastSeen":["Szybki wpis: Żabka."],"newest":[["Biedronka",-4250],["Żabka",-4500]]}`
  - Wariant „Nazwa okrętu”: zapisane `["Kiosk",-1200]`.
  - Kontrola bez szkicu: nic nie zapisane.
  - W próbie przesunąłem `orders.quietHours` (biegła w nocy). W ciszy nocnej zapis zatrzymałoby niewidoczne pytanie
    „dlaczego teraz”.
- **Skutki uboczne tego samego nasłuchu:**
  - `preventDefault()` blokuje domyślne zatwierdzenie `<form>` na Enter na każdym ekranie telefonu.
  - `onEscape` (`QuickApp.tsx:573-583`, przechwytywanie na `window`) przy klawiaturze sprzętowej zatrzymuje Esc, zanim
    dotrze do pola. Pole, które Esc miało wycofać (`fields.tsx:105`), zostaje rozmyte, więc zapisuje wartość zamiast ją
    cofnąć. To niszowe (iPhone z klawiaturą), ale ma tę samą przyczynę.
- **Pewność:** wysoka co do mechanizmu, bo próba na prawdziwym pakiecie potwierdziła zapis do folderu OneDrive (FakeDrive).
  Pewność obniża to, że nie sprawdziłem na prawdziwym WKWebView, że klawisz return wysyła `keydown` „Enter” do `window`.
  To zachowanie standardowe i E2E klawiatury go zakładają.
- **Założenia:**
  - Klawiatura numeryczna iOS (`inputmode=decimal`) nie ma klawisza return, więc same pola kwot raczej Enteru nie
    wyślą. Zostają pola tekstowe i wyszukiwarki.
  - Waga: oba kroki należą do zwykłego użycia (F7 przewiduje zamknięcie bez zapisu), a wynik to zły stan pieniędzy. Jeśli
    weryfikator uzna porzucony szkic za rzadki, zostaje co najmniej high.
- **Propozycja poprawki:** `onKey` i `onEscape` mają działać tylko wtedy, gdy okno szybkiego wpisu jest widoczne. Na
  telefonie: `[data-testid="phone-quick-sheet"][data-open]` albo flaga z `phoneHost().quickSheet`, tak jak w `:183-186`.
  Lepiej: `e.target` musi leżeć wewnątrz korzenia QuickApp. Na komputerze to osobne okno, więc zmiana go nie dotyczy.
  Ryzyko małe.
- **Test, który dziś pada:** `quick-enter.probe.ts`, pierwszy test: `expect(after.length).toBe(before)` daje 2 zamiast 1.
  Najprościej przenieść go do `tests/e2e-mobile/` i dopisać test jednostkowy QuickApp: zamknięty arkusz + `keydown` Enter
  na `document.body` → `api.quickAdd` nie wołane.
- **Widoczne dla użytkownika?:** tak, ale poprawka tylko przywraca zamierzone zachowanie (D70 / F7 dotyczą okna szybkiego
  wpisu). Nie wymaga nowej decyzji D.

### U-2 · high · Plan kampanii na telefonie: dotknięcie środka pola miesiąca kopiuje wartość na resztę roku

- **Gdzie:**
  - `src/renderer/features/month/YearPlan.tsx:122-130`: przycisk „»” ma
    `absolute -top-[9px] right-0 h-[12px] … opacity-0 group-focus-within:opacity-100 group-hover:opacity-100`, bez
    `data-dense`.
  - `src/mobile/phone.css:80-86`: `html[data-phone] button:not(…[data-dense])` dostaje `min-height: 44px; min-width: 44px`
    (T585, 05.12).
  - `YearPlan.tsx:61`: kolumna ma 76 px (`w-[1136px] table-fixed`).
  - `features/month/actions.ts:305-325`: `copyOnward` nadpisuje dalsze miesiące, które mają własny plan.
- **Scenariusz:**
  1. Więcej → Plan miesiąca → „Rok” → następny rok.
  2. Lipiec ma własną pensję 900000 gr, marzec 300000 gr. Palec trafia w środek pola marca, żeby wpisać nową pensję.
  3. Niewidoczny przycisk 44×44 leży na 61 % pola (z jego środkiem), więc dotyk trafia w „»”.
  4. Lipiec ma teraz 300000 gr, a na ekranie przez 6 s widać toast „Pensja: 3 000,00 zł od marca 2027 do końca roku. Cofnij”.
  - Każda próba edycji komórki na telefonie kończy się kopiowaniem zamiast wpisaniem wartości: edycja planu rocznego na
    telefonie w praktyce nie działa.
- **Dowód:**
  - `yearplan-probe.mjs` (prawdziwy Tailwind + `phone.css`): komputer `centreHits: year-cell-input`, pokrycie 2 %; telefon
    `centreHits: year-cell-copy`, pokrycie 61 %, przycisk `[225,93,44,44]` na polu `[211,102,58,44]`.
  - `yearplan-copy.probe.ts` na pakiecie: `{"julySalary":300000,"toasts":["Pensja: 3 000,00 zł od marca 2027 do końca roku.Cofnij"],"focused":"year-cell-copy"}`,
    oczekiwane 900000.
- **Dlaczego E2E tego nie łapie:** `tests/e2e-mobile/phone-ic.spec.ts:21` i `:156-166`. Blok planu rocznego biegnie tylko
  przy `sameYear()`, więc w grudniu jest pomijany. Do tego używa `dispatchEvent('click')` na „»” i `click()` na polu z
  rzeczywistym zegarem, a nie dotyku w środek pola.
- **Uwagi na później:** `docs/postep.md:47` („reguła tabel obejmuje też `YearPlan` … – obejrzeć na urządzeniu”) dotyczy
  tabeli, nie przycisku nad polem. Tej sprawy nie ma w rejestrze.
- **Pewność:** wysoka (geometria i zapis potwierdzone próbami).
- **Założenia:**
  - „Cofnij” przez 6 s ogranicza szkodę, gdy użytkownik zauważy toast; stąd high, a nie critical.
  - WebKit liczy tę samą geometrię (reguły CSS są jednoznaczne).
- **Propozycja poprawki:** na telefonie „»” poza polem: osobny wiersz albo przycisk pod polem, widoczny bez hover,
  `data-dense` albo poprawny obszar 44 pt, który nie zachodzi na pole. Można też przenieść „Kopiuj dalej” do menu
  komórki. Ryzyko: układ tabeli 1136 px. Warto sprawdzić Grepem inne przyciski `absolute` nad polami pod regułą 44 pt
  (wzorzec `absolute … h-[1x px]` bez `data-dense`).
- **Test, który dziś pada:** `yearplan-copy.probe.ts`: `expect(july()).toBe(zl(9000))` daje 300000. Do E2E dodać stały
  zegar (np. czerwiec), żeby blok nie wypadał w grudniu.
- **Widoczne dla użytkownika?:** tak. Zmienia się miejsce „»” na telefonie, co wymaga krótkiej decyzji o wyglądzie.

### U-3 · medium · Szybki wpis i Radar mówią na telefonie językiem klawiatury; „Zapisz i następny” jest nieosiągalny

- **Gdzie:**
  - `QuickApp.tsx:1111`: stopka „Enter – zapisz · Ctrl+Enter – zapisz i następny · Esc – zamknij”.
  - `QuickApp.tsx:1080-1082`: „Alt+P / Alt+I”.
  - `QuickApp.tsx:703`: `title="Zamknij (Esc)"`, którą PhoneTip pokaże po dotknięciu.
  - `QuickApp.tsx:599`: `andNext` tylko z Ctrl/Meta+Enter. Nie ma przycisku serii (Grep „następny”: tylko `:153`, `:231`, `:1111`).
  - `features/radar/Calendar.tsx:87`: „Kliknij dzień – jego pozycje Radaru i operacje.”
  - `phone.css` nie ukrywa tych napisów (Grep „quick” w `phone.css` daje tylko `:36-66`).
- **Scenariusz:**
  1. Telefon → „+”. Pod formularzem widać skróty, których na iPhonie nie ma.
  2. Seria paragonów (F7, F17) wymaga zamykania i otwierania arkusza po każdym wpisie: „Zapisz i następny” z F7 na telefonie
    nie istnieje.
  3. Radar mówi „Kliknij dzień”.
- **Dowód:** cytaty wyżej. `NO_KEYS` (`tests/e2e-mobile/phone-id.spec.ts:13`, `phone-dok.spec.ts:12`) obejmuje Ładownię,
  Mapę, dok, ICTTJ i edytor, ale nie arkusz szybkiego wpisu, Radar, Plan miesiąca ani Operacje.
- **Pewność:** wysoka.
- **Założenia:** nie sprawdzałem, czy D108 / iD wyłączają szybki wpis z reguły „bez języka klawiatury”. Grep po T580–T598
  nie znalazł takiego wyjątku.
- **Propozycja poprawki:**
  - W `compact` ukryć stopkę skrótów i „Alt+P / Alt+I”.
  - Dodać przycisk „Zapisz i następny”: osobny w stopce albo długie przytrzymanie „Zapisz”.
  - „Kliknij” zamienić na „Dotknij” albo neutralne „Wybierz dzień”.
  - Rozszerzyć `NO_KEYS` na te ekrany.
- **Test, który dziś pada:** `expect(await page.getByTestId('phone-quick-sheet').innerText()).not.toMatch(NO_KEYS)` po
  otwarciu arkusza; to samo dla `page-radar` z wybranym kalendarzem.
- **Widoczne dla użytkownika?:** tak. Nowy przycisk serii wymaga decyzji D, samo ukrycie napisów nie.

### U-4 · medium · „Inny folder” nie ma powrotu; podwójne dotknięcie „Wyloguj” trafia w „Inny folder”

- **Gdzie:**
  - `src/mobile/phone.ts:762-764`: `changeFolder()` ustawia tylko `phase: 'folder'`.
  - `src/mobile/app/Connect.tsx:90-123`: `FolderScreen` nie ma „Wróć” ani „Anuluj”. Pole `:100-107` nie ma etykiety.
  - `phone.ts:461-511`: `chooseFolder` zaczyna od `c.graph.itemByPath`, więc potrzebuje sieci nawet dla tego samego folderu.
  - `src/mobile/app/PhoneSettings.tsx:242-252` i `SignOut.tsx:45-53`: przyciski pytania dostają `basis-full`, nie ma
    `useArmEcho`.
- **Scenariusz A:**
  1. Ustawienia telefonu → „Inny folder” (przypadkiem albo z ciekawości).
  2. Ekran folderu nie ma drogi powrotu.
  3. Offline „Połącz z folderem” kończy się błędem sieci; jedyne wyjście to zamknięcie aplikacji. Stan folderu zostaje w
    pamięci, a `FOLDER_KEY` jest nietknięty.
- **Scenariusz B:**
  1. Podwójne dotknięcie „Wyloguj” (prawa połowa wiersza).
  2. Pierwsze dotknięcie uzbraja pytanie: potwierdzenie i „Anuluj” przechodzą do osobnych wierszy (`basis-full`), a
    „Inny folder” (`flex-1`) rozciąga się na cały pierwszy wiersz.
  3. Drugie dotknięcie trafia w „Inny folder”, więc wychodzi scenariusz A.
  - Pozostałe miejsca z uzbrajaniem (`ConfirmButton.tsx:40`) mają `useArmEcho`; tutaj go nie ma.
- **Dowód:** rozumowanie bez testu z kodu układu (flex-wrap + `basis-full` jest deterministyczny). Dane nie giną:
  `chooseFolder` dla tego samego id nie czyści kopii (`phone.ts:476-499`).
- **Pewność:** wysoka dla A, średnia dla B (nie mierzyłem położeń w próbie).
- **Założenia:** po ponownym uruchomieniu aplikacja wraca do `FOLDER_KEY` i Mostka. Nie sprawdziłem tego próbą.
- **Propozycja poprawki:** w `FolderScreen` przycisk „Wróć”, gdy `folder` jest ustawiony (`set({ phase: 'ready' })`), oraz
  `useArmEcho` albo stały układ w `SignOutButton`. Ryzyko małe.
- **Test, który dziś pada:** E2E: Ustawienia → „Inny folder” → oczekiwany `getByRole('button', { name: /Wróć/ })`; dziś
  go nie ma.
- **Widoczne dla użytkownika?:** tak (nowy przycisk), bez decyzji D.

### U-5 · minor · Rozmiar tekstu 130 %: nazwa w ostatnich operacjach znika, Przychody i Telefon przewijają się w bok

- **Gdzie:**
  - `features/bridge/BridgePage.tsx:426-429`: stałe `w-[44px]`, `w-[130px]` / `w-[90px]`, `w-[100px]` / `w-[86px]`
    obok `flex-1` nazwy.
  - `features/month/IncomePanel.tsx:39`: `grid-cols-[minmax(0,1fr)_repeat(4,minmax(64px,auto))]` z `gap-x-3`, co daje co
    najmniej 292 px samych kolumn.
  - `phone.css:94-106`: przełącznik `scale(1.35)` + `::after { inset: -14px -8px }`.
- **Scenariusz i dowód** (`textsize.probe.ts`, `overflow-detail.probe.ts`; `run-textsize.summary.log`):

  | Szerokość układu | Kiedy | Nazwa w ostatnich operacjach | Mostek przewija w bok o | Ekran Telefon przewija w bok o |
  |---|---|---|---|---|
  | 390 px | 100 % | 118 px | 0 | 4 px |
  | 300 px | 130 % na 390 | 28 px | 14 px (`income-*-median`) | 4 px |
  | 288 px | 130 % na 375 | 16 px | 26 px | 4 px |

  Na Telefonie `main` ma `scrollW 394` przy `clientW 390`: osiem przełączników kończy się na 384, a `::after` wychodzi poza
  ekran. Test `phone-klawiatura.spec.ts:126` sprawdza tylko `document.documentElement.scrollWidth`, a nie przewijane
  kontenery, dlatego tego nie widzi.
- **Pewność:** wysoka (pomiar).
- **Założenia:** WebKit liczy podobnie.
- **Propozycja poprawki:**
  - W `compact` wiersz ostatnich operacji dwulinijkowy albo bez notatki.
  - Kolumny Przychodów `minmax(0,auto)` z mniejszym `gap`.
  - `::after` przełącznika z `inset` ujemnym tylko w pionie albo `margin-right` przy prawej krawędzi.
- **Test, który dziś pada:** `textsize.probe.ts` z asercją `scroll === 0` dla `bridge` przy 300 px i `phoneSettings` przy
  390 px.
- **Widoczne dla użytkownika?:** tak (drobny układ), bez decyzji D.

### U-6 · minor · Toasty i PhoneTip nie uwzględniają klawiatury; PhoneTip zasłania stopkę okna

- **Gdzie:**
  - `phone.css:188-193`: `[data-toasts] { bottom: calc(64px + env(safe-area-inset-bottom)) }`.
  - `phone.css:172-185`: `.phone-tip` ma tę samą pozycję i `z-index: 55`.
  - Klawiatura działa z `resize: none` (`capacitor.config.json:12`, `keyboard.ts:3`), a `--kb-inset` stosują tylko reguły `:39-62`.
  - `Modal` w `compact` ma `z-50` (`Modal.tsx:58-60`).
- **Scenariusz:**
  - Kwota wpisana błędnie w polu w środku formularza → dotknięcie następnego pola (klawiatura zostaje) → odmowa
    „Nieprawidłowa kwota…” (`fields.tsx:97`) jest pod klawiaturą.
  - Podpowiedź `title` w oknie (arkuszu) leży nad jego przyciskami („Zapisz”) do czasu zniknięcia.
- **Dowód:** rozumowanie bez testu z CSS.
- **Pewność:** średnia: nie mierzyłem na urządzeniu, a czas życia toastu może wystarczyć, by zobaczyć go po schowaniu
  klawiatury.
- **Założenia:** iOS z `resize: none` nie zmniejsza układowego viewportu (tak zakłada T577).
- **Propozycja poprawki:** `bottom: calc(max(64px + env(safe-area-inset-bottom), var(--kb-inset,0px) + 8px))` dla obu
  elementów; PhoneTip poniżej `z-50` albo zamykany przy otwarciu okna. Koszt S.
- **Test, który dziś pada:** E2E z `--kb-inset: 300px` i `data-kb`: toast `boundingBox().y + height` ≤ `innerHeight - 300`.
- **Widoczne dla użytkownika?:** tak (pozycja), bez decyzji D.

### U-7 · minor · Dostępność: przełączniki, pole godziny i „zł” bez nazwy; arkusze filtrów i szybkiego wpisu bez roli okna

- **Gdzie:**
  - `PhoneSettings.tsx:30-42`: `Toggle` (`role="switch"`) bez `aria-label` / `aria-labelledby`. Etykieta wiersza to obcy
    `<span>` (`:21-28`), więc VoiceOver czyta „przełącznik, włączony” bez nazwy. Dotyczy 8 przełączników.
  - `PhoneSettings.tsx:306`: `<input type="time">` bez etykiety.
  - `Connect.tsx:100`: pole folderu bez etykiety.
  - `Shell.tsx:141`: przycisk o treści „zł” / „•••”. Treść wygrywa z `title="Ukryj kwoty"`, więc nazwa brzmi „zł”.
    `aria-pressed` jest.
  - `PhoneOperations.tsx:256-263` (`FiltersSheet`) i `Shell.tsx:232` (`QuickSheet`) to pełnoekranowe arkusze bez
    `role="dialog"`, `aria-modal` i przenoszenia fokusu. `Modal` to ma.
- **Scenariusz:** VoiceOver w Ustawieniach telefonu → „przełącznik, wyłączony” × 8, bez informacji, co włącza.
- **Dowód:** kod jak wyżej.
- **Pewność:** wysoka.
- **Założenia:** nie testowałem VoiceOver.
- **Propozycja poprawki:** `Toggle` z `aria-label={label}` (Row przekazuje etykietę); `aria-label` dla pól; dla „zł”
  `aria-label="Ukryj kwoty"`; arkusze z `role="dialog" aria-modal` i `useFocusTrap` jak w `Modal`. Koszt S.
- **Test, który dziś pada:** `page.getByRole('switch', { name: /Raport wachty/ })` → 0 elementów.
- **Widoczne dla użytkownika?:** nie (poza VoiceOver).

### U-8 · minor · Przejście w tło nie zatwierdza pola w edycji

- **Gdzie:**
  - `src/mobile/phone.ts:252-276`: `foreground(false)` robi `host.flush()` i `vfs.flushed()`, ale nie woła
    `commitActiveField()` (`store/ui.ts:76`).
  - `commitActiveField` jest wołany tylko przy nawigacji (`Shell.tsx:53`, `:58`, `PhoneScreens.tsx:134`).
  - Kwoty i nazwy są szkicami do opuszczenia pola (`fields.tsx:95-101`).
- **Scenariusz:** w edytorze operacji wpisana nowa kwota, bez opuszczenia pola → przełączenie do aplikacji banku (iOS
  zawiesza FI) → iOS kończy proces w tle → po powrocie kwoty nie ma.
- **Dowód:** rozumowanie bez testu.
- **Pewność:** średnia. Nie wiem, czy WKWebView rozmywa fokus przy przejściu w tło. Jeśli tak, `onBlur` zapisze wartość,
  ale zapis pójdzie po `host.flush()`, więc i tak może nie zdążyć.
- **Założenia:** iOS kończy aplikację w tle (realne przy pamięci).
- **Propozycja poprawki:** `commitActiveField()` na początku gałęzi `front === false`, przed `host.flush()`. Koszt S,
  ryzyko małe.
- **Test, który dziś pada:** test jednostkowy `foreground(false)` z aktywnym `AmountField` i szkicem → oczekiwany rekord w
  `host` przed `flush`.
- **Widoczne dla użytkownika?:** nie (poza tym, że wartość przestaje ginąć).

### U-9 · nit · Drobiazgi (zbiorczo)

1. `src/renderer/store/data.ts:1602-1611`: `boot()` rejestruje `api.onChange`, `onFlushRequest` i `onConfigReady` bez
   strażnika. `Shell` montuje się na nowo po „Inny folder” lub ponownym logowaniu (`PhoneApp.tsx:28-35`) i `boot()` biegnie
   znowu (`Shell.tsx:261`), a Emitter hosta (`host/host.ts:572`) nie usuwa starych słuchaczy. Każda zmiana jest wtedy
   stosowana dwa razy. Prawdopodobnie bez złego wyniku (`applyChange` idempotentny), ale to wyciek.
2. `PhoneSettings.tsx:58`: `toLocaleString('pl-PL', …)` zależy od ICU WebKitu. Reszta aplikacji formatuje przez luxon /
   własne funkcje.
3. `components/Popover.tsx:109`: panel `top-[28px]` liczony od przycisku 22 px, a na telefonie przycisk ma 44 px, więc
   panel zachodzi na wyzwalacz.
4. `features/dock/DockPanel.tsx:114-119`: `title` plakietek („Portfel XTB?”, „rozbieżność”) wewnątrz przycisku wiersza.
   Dotyk otwiera wiersz, więc PhoneTip nigdy ich nie pokaże, a wyjaśnienie rozbieżności jest na telefonie nieosiągalne.
5. `Shell.tsx:83` i `:141`: paski górne z `data-dense` mają 24 i 28 px, bez `::after` powiększającego obszar.
   Świadome (T585: `data-dense` dla pasków), ale „zł” ma 34×28 przy krawędzi.
6. `PhoneOperations.tsx:45`: otwarcie operacji odmontowuje listę, a powrót zaczyna od góry (brak `scrollToIndex`). Przy
   przeglądaniu miesiąca operacja po operacji to uciążliwe – na granicy minor.

## Zalecenia (nie-błędy)

- **(S)** `tests/e2e-mobile/phone-ic.spec.ts`: stały zegar (`page.clock.setFixedTime` + czas Node) zamiast `sameYear()`.
  Dziś blok planu rocznego wypada w każdym grudniu, a ten przegląd odbywa się w grudniu.
- **(S)** Rozszerzyć `NO_KEYS` na arkusz szybkiego wpisu, Radar, Plan miesiąca i Operacje (por. U-3).
- **(S)** Test jednostkowy QuickApp: zamknięty arkusz + Enter / Esc na `document.body` → brak `quickAdd` i `quickClose`
  (por. U-1). Ogólniej: każdy nasłuch na `window` w komponentach zamontowanych na stałe pod `Shell` powinien sprawdzać,
  czy jego widok jest widoczny.
- **(M)** Test „nic nie przewija się w bok” liczony po wszystkich przewijanych kontenerach (`scrollWidth > clientWidth`
  dla `overflow-x: auto`) na ekranach głównych przy 100 i 130 %. Dzisiejszy test sprawdza tylko `documentElement`
  (por. U-5).
- **(M)** Test geometrii „trafienie w środek pola”: dla każdego pola na ekranach telefonu `elementFromPoint(środek)` ma być
  samym polem. Złapałby U-2 i podobne nakładki po regule 44 pt (T585).
- **(S)** `docs/postep.md:47` („obejrzeć `YearPlan` na urządzeniu”): dopisać konkretnie przycisk „»”, żeby odbiór na
  urządzeniu go nie przeoczył.

## Sprawdzone i w porządku

- **Komputer bez regresji:** zmiany telefonu w `Modal`, `ConfirmButton` (`:79-81`), `useTapGuard` / `useTapOnce` /
  `useArmEcho` i `DockPanel` są za `compact` lub `html[data-phone]`. Porównałem z `git show fa34be1`. Geometria „»” na
  komputerze bez zmian: 12×12, 2 % pola.
- **`phone.css`:** nawiasy i składnia w porządku (`tests/unit/phone-css.test.ts`). Wszystkie reguły dotyku pod
  `html[data-phone]`, wyjątki przez `data-dense` / `role`.
- **Klawiatura:** `keyboard.ts` / `keyboardInset.ts` (wtyczka albo `visualViewport`, `--kb-inset`, `data-kb`) i reguły
  `phone.css:39-62` dla arkusza, okna i powłoki są spójne. Arkusz szybkiego wpisu kończy się na krawędzi klawiatury.
- **Rozmiar tekstu (`textSize.ts`, T578):** viewport `width = ekran ÷ rozmiar`, zapis lokalny, nie w folderze danych.
  Potwierdzone E2E i próbą.
- **Strażniki dwukliku:** `tapGuard.ts` (900 ms, zwrot `false` nie zużywa strażnika); użycie w Ładowni, Mapie, doku,
  dokowaniu, Kursie i zakładkach Ustawień (Grep). Nawigacja zdejmuje drugie dotknięcie podwójnego dotyku.
- **Inne:**
  - `Modal` jako arkusz: fokus uwięziony i zwracany, Esc tylko dla najwyższego.
  - `PhoneTip` pokazuje `title` po dotknięciu.
  - Inicjalizacje (`initIctj`, `initQuickHost`, `initPresence`, `initNotifier`) mają strażniki ponownego wywołania.
  - Ekrany komputera pokazywane na telefonie nie wołają funkcji dostępnych tylko na komputerze. Grep po `api.` pod
    `compact`: wybór folderu, eksport i okna systemowe są ukryte lub zastąpione.
  - QuickApp: zabezpieczenie `busy` / `sending` przed podwójnym zapisem z przycisku.
  - Toasty zamkniętego arkusza nie są brane za odmowę (T593, `QuickApp.tsx:183-186`).
- **Lista Operacji:** wirtualizacja (`useVirtualizer`, `PhoneOperations.tsx:96`) działa na dotyk. Kafelek wyboru (F11)
  nie otwiera operacji.
- **Granica ICTTJ:** ekrany telefonu nie zapisują do folderu ICTTJ (obszar U dotyczy tylko UI; odczyt przez `phoneIctj`).
