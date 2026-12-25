---
paths:
  - "src/renderer/features/quick/**"
  - "src/renderer/store/quickHost.ts"
  - "src/renderer/features/operations/CounterpartyField.tsx"
  - "src/main/quick.ts"
  - "tests/unit/quick*.test.ts"
  - "tests/e2e/quick*.spec.ts"
  - "tests/e2e/series.spec.ts"
  - "tests/e2e-mobile/phone-quick*.spec.ts"
---

# Szybki wpis (krótki formularz od 1.29.0)

- Okno komputera (`?quick=1`) i arkusz telefonu to ten sam `QuickApp`; dane, zapis i „Cofnij” są tylko w oknie głównym
  (`store/quickHost.ts`): `quickAdd` → `QuickResult`, wszystko poza zapisem przez `quickAct` (`QuickAction`: `edit`, `undo`,
  `keep`, `full`, `snooze`) z odpowiedzią `act`. Pasek, Ctrl+N, paleta i zasobnik wołają `newEntry` (nad ekranem szybki wpis,
  w Operacjach edytor), nigdy wprost `newOperation`.
- Cały stan formularza to `Form` – ustawia go tylko `put` (nowe pole stanu dopisz do `Form`, `kept` i `savedForm`).
  Działanie przycisku czyta formularz po `settle()` (pole oddaje wartość, `flushSync`; `false` – pole odmówiło) przez
  `nowRef` / `kept`, nigdy z domknięcia renderu.
- **Kafel (T1033):** z kwotą zapisuje od razu, chyba że `question()` ma o co zapytać (nietypowy zakup, brak kategorii,
  reguła „kto płaci”, kwota ze szkicu – `oldAmount`, dopóki nikt jej nie wpisze); cisza nocna odmawia w `save`. Alt+1…5
  tylko uzupełnia.
- **Drugie kliknięcie (T1086):** przycisk, po którym formularz się zmienia, idzie przez `useOneClick`; pasek albo podpowiedź,
  które znikają – `closedNow()`, a to, co wchodzi w ich miejsce – `echo`; resztę łapie okno (`lib/clickEcho.ts`, T1090). Na iPhonie dotknięcie przycisku nie zabiera pola
  fokusu: przed zmianą formularza `settle()`, a część znikająca z wpisywaną kwotą – `dropLines`.
- **Dopisanie nazwy (T1034):** `completeName` od 3 liter, tylko po pojedynczym `insertText` na końcu pola – `fill()` w E2E
  niczego nie dopisuje. Nazwa z historii wpisana w całości zapisuje się pisownią historii.
- **Po zapisie (T1035, T1036):** `savedEntries` pamięta rekord tak, jak go zapisano; „Popraw” i „Cofnij” działają tylko, gdy
  nadal taki jest (`asSaved`). Poprawka to ten sam rekord (`editOf`), a dane okna liczone są bez niego (`fleetWithout`).
  Szkic sprzed „Popraw” czeka w `parked`. Toast z przyciskiem należy do ekranów – `QuickApp` go nie zabiera.
- **Wysokość okna (T1037):** `fi:quickFit` podąża za formularzem; w obrębie jednego `fitKey` tylko rośnie i nigdy przy
  wciśniętym przycisku – inaczej „Zapisz” ucieka spod kursora.
- Rzadsze pola („Więcej pól”, `fi.quick.more`) pokazują się też, gdy coś w nich jest (`used`). Telefon: 390 × 508 bez
  przewijania pilnuje `phone-quick-entry.spec.ts`.
- **Otwarcie spoza aplikacji (T2, 1.29.0):** przypomnienie wieczorne (`eveningTag(dzień)`) i adres telefonu wołają
  `quickOpenOutside` – przy zimnym starcie czeka na folder najwyżej 60 s, wygrywa ostatnie. Nigdy nic nie zapisuje; szkic
  zostaje, a pole w trakcie pisania oddaje wartość, zanim przyjdą nowe dane.
- Wpis z wieczoru (`quickOpenOn(dzień, true)` → `fromEvening`) ma pustą godzinę i „Przypomnij za 30 min” w pasku, dopóki
  wieczór jest otwarty (`snoozable`). Odłożenie mówi godzinę w stopce, zamyka okno i przedłuża życie szkicu o 30 min.
