---
paths:
  - "src/mobile/authStore.ts"
  - "src/mobile/native.ts"
  - "src/mobile/platform.ts"
  - "src/mobile/phone.ts"
  - "src/mobile/sync/auth.ts"
  - "ios/App/App/**"
  - "tests/mobile/phone-auth-storage.test.ts"
  - "tests/mobile/platform-native.test.ts"
---

# Telefon: token logowania w pęku kluczy iOS (1.22.0, T579; wzorzec RegulatedDay P-37, T4447–T4459, T4660–T4742)

- Wtyczka `FiNative` (`ios/App/App/FiNative.swift`, dopisana w `project.pbxproj`): rejestruje ją `FiBridgeViewController.capacitorDidLoad`
  (`SceneDelegate` – korzeń okna); JS – `native.ts` (`registerPlugin` leniwie, przy pierwszym użyciu). Metody `secretGet/Set/Remove`
  (pęk kluczy, `kSecClassGenericPassword`, usługa `app.financialintel.ios.secret`, `AfterFirstUnlockThisDeviceOnly` – nie trafia do
  kopii zapasowej). Nowa metoda – w `pluginMethods` Swift i w `FiNativePlugin`. Swift kompiluje tylko CI (`ios`), bez pakietów npm.
- `Platform.secret` (tylko natywnie; przeglądarka i E2E – brak, token w `kv` jak dawniej). `authStore(kv, secret)` (`authStore.ts`):
  token (`clientId`, `refreshToken`, konto) w pęku; konto także w `fi.phone.account` (wraca z kopią zapasową razem z folderem – `signIn`
  porównuje konto przez `account()`, nie `get()`). Pęk odmawia zapisu – `fi.phone.auth` w `kv` z ostrzeżeniem, `get` czyta najpierw `kv`
  (nowszy). `set(null)`: znak `fi.phone.signedOut`, usunięcie kopii z `kv`, pęk; znak zostaje, gdy pęk odmawia (start ponawia).
  `signedIn()` – odczyt ścisły (pęk nieczytelny = odrzucenie, nie „brak”; `get()` go połyka): `signOut` po błędzie `set(null)`.
- `settleSecret` na starcie (`startPhone`, przed odczytem logowania): token z `fi.phone.auth` (wersje przed 1.22.0) przenoszony do pęku
  bez ponownego logowania; brak znacznika `fi.phone.secret` = nowa instalacja – pęk (przeżywa usunięcie aplikacji) czyszczony. Błąd
  niczego nie zmienia (token zostaje w `kv` i jest czytany; następny start próbuje znowu).
- Testy: `tests/mobile/phone-auth-storage.test.ts` (prawdziwe `phone.ts` nad `FakeDrive`, przerwane zapisy w każdym miejscu),
  `platform-native.test.ts` (atrapa `@capacitor/core`).
