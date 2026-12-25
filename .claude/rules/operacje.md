---
paths:
  - "src/renderer/features/operations/**"
  - "src/mobile/app/PhoneOperations*"
  - "src/mobile/app/PhoneQueue*"
  - "tests/unit/operations*.test.ts"
  - "tests/e2e/operations*.spec.ts"
---

# Operacje – zmiany grupowe (wspólne zasady ekranów: `ui.md`)

- **Zmiany grupowe Operacji (D105, T532–T534):** jedyny zbiór zaznaczonych to `ticked` (`rangeSelect.ts` – czyste przejścia
  Ctrl / Shift / strzałki; kotwica `tickAnchor` czyszczona z filtrem). Nowa zmiana zbiorcza = wariant `BulkChange`
  w `bulkModel.ts` (`changedBy`: ta sama referencja – bez zmian, `null` – nie pasuje; warunki jak edytor), menu PPM
  (`OperationsMenu.tsx`, model `operationsMenuModel.ts`) i pasek (`BulkBar` – jeden rząd na dole listy, reszta w panelu „Zmień inne…”)
  wołają te same `bulkPlan` / `applyBulk`; zmiana pól pieniędzy – przez wspólny podgląd (`bulkPreview.ts`), przy jednej operacji
  usunięcie, data i konto od razu (`removeOperation`, `changeOne` – pyta tylko potwierdzone saldo, T1042); przełącznik – `applyBulk(..., { keepTicked: true })`. Zmiana
  operacji spoza zaznaczenia (reguła tytułu, T535) – `bulkPlanOf` i `openBulkPreview(…, { apply })`, sama kategoria
  („Ustaw też w N innych”, `sameShop.ts`, T998) – od razu `applyBulk`; jeden
  `BulkPreviewHost` na ekranie (`OperationsPage`, telefon – `PhoneOperations`), nie w pasku zaznaczonych.
  Zmiana rodzaju zachowuje znak kwoty z banku (`bank` / `counterBank` – `keptSign`, T656; wypływ z banku na „Wpływ”
  nie pasuje, wpis ręczny – znak za rodzajem). **Zadokowana zachowuje rodzaj** (T265, w edytorze T657): `updateOperation`
  odmawia przed pytaniem F12 i przy „Zmień mimo to”, „Cofnij” zmiany rodzaju też (`DOCKED_KIND_REFUSAL`; zbiorczej
  i reguły tytułu – zadokowane od tego czasu zostają, policzone osobno: `dockedKindKept`); pole rodzaju
  w edytorze wyłączone z tym powodem obok.
