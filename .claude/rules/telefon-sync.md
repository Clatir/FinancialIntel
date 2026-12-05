---
paths:
  - "src/mobile/sync/**"
  - "src/mobile/vfs/**"
  - "src/mobile/host/**"
  - "src/mobile/phone.ts"
  - "src/mobile/hostRef.ts"
  - "src/mobile/platform.ts"
  - "tests/mobile/**"
---

# iPhone – lustro folderu, synchronizacja, logowanie

- Lustro folderu (`vfs/vfs.ts` – pliki w pamięci z numerem zmiany do wysłania i metadanymi OneDrive, nagrobki usunięć;
  `vfs/idb.ts` – IndexedDB `fi-phone`).
- Synchronizacja (`sync/`): Microsoft Graph (`graph.ts` – delta, upload z `ifMatch`), `engine.ts` (pull po id folderów,
  pełna lista po 410, push z kopią konfliktu `-telefon-<czas>`), `scheduler.ts` (30 s, 1,5 s po zmianie), `auth.ts`
  (PKCE; 429 / 5xx nie wylogowuje). Lustro obejmuje tylko `.json`, bez `backups/`, `.history/` i ukrytych folderów
  poza `.presence/` (`mirrored` w `sync/engine.ts`).
- Testy harmonogramu i pierwszej kopii: bramka na delcie, nie czekanie na czas (`testy.md`).

## Pułapki z RegulatedDay – w FI prawdopodobnie do dziś (sprawdź w kodzie, poprawka z testem)
1. **Martwe połączenie IndexedDB (RD P-1 critical, T4403, T4421):** iOS zabija w tle proces sieciowy WebKit, uchwyt
   `IDBDatabase` umiera, zapisy znikają, a szybki wpis mówi „zapisano”. FI `vfs/idb.ts`: jedno `openPhoneDb`, bez
   `onclose`. Wzorzec: wymienialny uchwyt, `onclose` / `UnknownError` → jedno ponowne otwarcie, `onPersistError`,
   polski `StorageError`, `retry()` po powrocie. Test: atrapa z `dead = true` (RD `tests/mobile/fakeIdb.ts`,
   `idb-reopen.test.ts`).
2. **Nieudana paczka zapisu IDB (RD P-3, T4400, T4401, T4419):** odrzucone ścieżki wracają do `pending`; `deltaLink`
   i foldery zapisywane dopiero po `flushed()`; `navigator.storage.persist()` i komunikat „kopia zniknęła” (RD D851).
3. **Fałszywe kopie `-telefon-…` (RD P-2, T4406, T4407, T4422):** po zgubionej odpowiedzi PUT następny przebieg widzi
   „cudzą” wersję własnego pliku. Wzorzec: skróty `base` / `sent` (SHA-1, `sent` utrwalony przed PUT) – wersja równa
   jednemu z nich to nie konflikt. Test: PUT z utraconą odpowiedzią.
4. **Prawdziwy OneDrive ≠ atrapa (RD T4373–T4375, P-45, P-46):** id raz wielkimi, raz małymi literami – normalizuj id
   i `parentReference` w `graph.ts`; w delcie bywa brak `downloadUrl` → `GET /items/{id}/content` (przekierowanie);
   błąd pobrania to błąd pliku, nigdy „usunięty”; foldery powtórzone w deltach; przeniesienie poza folder bez wpisu;
   500 w `search`. `FakeDrive` w trybie Personal (wzór RD `tests/mobile/fakeGraph.ts`) to odtwarza.
5. **`fetch` bez limitu czasu (RD P-14, T4433)** wiesza przebieg i `stop()`: `sync/http.ts` – `AbortController`,
   `TimeoutError`; test w stylu RD `http-timeout`.
6. **Zejście w tło (RD P-13, P-4, T4416):** push przed pull, `log.flush()` przed obecnością; `noteIdle` przed planem
   powiadomień czyni je cichymi – sprawdź `notifyPlan` (odprawa, raport wachty).
7. **Wylogowanie kasuje niewysłane zmiany bez pytania (RD P-5, D850, D867, T4824):** jeden przycisk wylogowania
   z „N zmian przepadnie” i „Anuluj” (`pendingChanges = engine.pending() + host.unsentHere()`); przy wygasłym logowaniu
   baner „Zaloguj ponownie” na każdym ekranie, nigdy „Połącz – N zmian przepadnie”.
8. **Przerwana pierwsza kopia (RD P-11, P-21, D855)** otwierana jak gotowa: znacznik `copied`, wznowienie po powrocie
   i po powrocie sieci, ponowienie 5xx w `search`, „Szukaj ponownie” zamiast ślepej uliczki.
9. **Token na 90 dni jawnym tekstem w `Preferences` (RD P-37, T4660–T4742):** do pęku kluczy
   (`AfterFirstUnlockThisDeviceOnly`, wzór RD `RdNative.swift`) – przed nowymi ekranami, bo zmienia część natywną
   (Swift kompiluje tylko CI `ios`).
