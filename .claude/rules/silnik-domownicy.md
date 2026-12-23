---
paths:
  - "src/shared/calc/household.ts"
  - "src/shared/calc/repayments.ts"
  - "src/shared/calc/share.ts"
  - "src/shared/calc/fleet.ts"
  - "src/renderer/features/settings/HouseholdTab.tsx"
  - "tests/unit/household*.test.ts"
  - "tests/unit/repayments*.test.ts"
  - "tests/unit/surplus-*.test.ts"
---

# Silnik – rozliczenia z domownikami (wydzielone z `silnik.md`, 22.12.2026)

- Zmiana „Rozliczenia od” (T132, T159, T624–T625): salda na start (`rebaseOpenings` – dług i zaliczka osobno, D139)
  i ich lista (`openingIdsOf`) razem, jedną regułą operacji spoza sald (`lateOf` = `HouseholdLedger.late`) – data nie
  późniejsza niż obecna zostawia je poza saldem i listą (liczą się zaraz po saldach). **Pułapka (E2-1):** operacja na
  liście, której saldo nie obejmuje, znika. „Cofnij” – całość albo nic: salda tylko z datą i listą, data tylko ze
  wszystkimi saldami, które ustawiła (saldo poprawione od tego czasu – nic nie wraca, `undoKept`).
- Pewne dopasowanie zwrotu (D91 b, T329): osoba – suma jej linii (`repaymentSharesByMember`: `proposeCovers`, edytor
  `moreSureCovers` / `keptCovers`); wpłata ≥ dług osoby wiąże wszystkie; zwrot towaru też w paragonie < 0 zł (DOM-5).
- Wpłata domownika (AP-4, T350): `incomeShares` (czyje pieniądze) → `planOf` / `inflowPlanOf` (spłata / tylko wskazane /
  bez spłaty) → `repay` (które zakupy). Jawny przychód i zaliczka omijają dług (D99 S4), spłacają tylko własne wskazanie
  (`explicitNamesOf`: nie przy części „spłata” tej osoby; saldo na start i zakup osoby spłacającej – jej, D138); omijające
  – `ledger.skipped` → meldunek, „Spłać” spłaca to (`SkippedDebt.open`, T352). Wskazane płaci swoimi do długu, ponad –
  czekające osoby; spłata i zwrot „przypisuj od” z przyszłym zakupem po kupionym lub saldzie na start – czekającymi najpierw
  (D144; **pułapka:** zmienia `paidFor` / `unassigned` ich przepływu). Przed operacją – `householdBefore` (późniejsze znane,
  D94). Nowy sposób wpłaty – tu. **Pułapka:** dług i zaliczka naraz (`balanceText`, AF-16). **Pułapka:** zmiana dawnej wpłaty
  liczy się od jej dnia – nie zabierze długu późniejszej spłacie ani zaliczki późniejszemu zakupowi (przegląd 2 N2).
- Nadwyżka przelewu za kilku domowników (D102, T519–T521, od 1.19.0): `surplusView`, `evenShares`, `debtShares`,
  `fitShares`, `writeSurplus`, `loanPart`, `memberPartLines` (`calc/household.ts`) i `quickShareAs` / `quickSurplusInput` /
  `quickPartLines` (`calc/quick.ts`) – wspólne dla edytora, szybkiego wpisu i importu. Zawsze najpierw pełna spłata długów
  wszystkich osób przelewu, reszta groszy u nadawcy (`splitEvenly`). **Pułapka (T519):** osoba z `owed === 0` zachowuje `id`
  i notatkę swojej linii na linii nadwyżki i z powrotem przy 0 zł. **Pułapka (T520):** `loanPart` przepisuje wyłącznie
  linie wybranej osoby, nie podnosząc po cichu zaniżonych części innych osób z reszty nadawcy.
