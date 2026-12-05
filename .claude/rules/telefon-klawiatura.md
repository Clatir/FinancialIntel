---
paths:
  - "src/mobile/keyboard.ts"
  - "src/mobile/keyboardInset.ts"
  - "src/mobile/textSize.ts"
  - "src/mobile/phone.css"
  - "src/mobile/index.html"
  - "src/mobile/main.tsx"
  - "src/mobile/app/PhoneApp.tsx"
  - "src/mobile/app/Shell.tsx"
  - "src/mobile/app/PhoneSettings.tsx"
  - "capacitor.config.json"
  - "ios/App/CapApp-SPM/**"
  - "tests/mobile/keyboard-inset.test.ts"
  - "tests/mobile/text-size.test.ts"
  - "tests/e2e-mobile/phone-klawiatura.spec.ts"
---

# Telefon: klawiatura i rozmiar tekstu (1.22.0, T577, T578; wzorzec RegulatedDay T5240–T5250, T4649–T4650)

- Wtyczka `@capacitor/keyboard` (8.0.6, przypięta) z `resize: none` (`capacitor.config.json`): iOS nie zmniejsza okna, WebView stoi
  cały. Do `.ipa` wchodzi przez `ios/App/CapApp-SPM/Package.swift` – po zmianie wtyczek `npx cap sync ios` i zacommituj ten plik
  (CI robi to samo przed budową; lokalnie przy łączu `node_modules` cap wpisuje ścieżki rzeczywiste – przywróć `../../../node_modules/…`).
- Jeden hak `useKeyboardInset` (`src/mobile/keyboardInset.ts`, montuje go tylko `PhoneApp` – ekrany łączenia i okno): wysokość
  klawiatury → `--kb-inset` i `data-kb` na `<html>`. Źródło: `keyboard.ts` `nativeKeyboard` (zdarzenia `keyboardWill/DidShow/Hide`,
  tylko `isNativePlatform()` i `isPluginAvailable('Keyboard')`), inaczej `visualViewport` (`viewportInset`: < `KB_MIN_PX` albo
  powiększenie palcami – nic). Wysokość wtyczki (punkty iOS) dzielona przez `useTextSize`. Po zmianie wysokości pole z kursorem –
  `scrollIntoView({ block: 'nearest' })` po dwóch klatkach. `startKeyboard()` w `main.tsx` przywraca pasek ◀ ▶ ✓ (wtyczka go chowa).
- Kto siada na klawiaturze: arkusz szybkiego wpisu (`bottom-[var(--kb-inset,0px)]` w `Shell.tsx`), okna `Modal` (reguła w
  `phone.css`); bez arkusza i okna `phone-shell` dostaje `padding-bottom: var(--kb-inset)` (ekran kończy się nad klawiaturą, menu
  na niej bez miejsca na wskaźnik „do domu”). Arkusz szybkiego wpisu jest zawsze w DOM – warunek `:has` patrzy na `[data-open]`.
  Nowy arkusz z polem – ta sama zmienna, nie nowy mechanizm. Na komputerze zmiennej nie ma.
- „Rozmiar tekstu” (Więcej → Telefon → „Ten telefon”, `phone-text-size-pick`: 100 % / 115 % / 130 %): `textSize.ts` zmienia
  `<meta name="viewport">` – `width` = ekran ÷ rozmiar, `initial = minimum = maximum-scale` (jedno powiększenie dla tekstu, dotyku
  i arkuszy). Skala zawsze stała, więc iOS nie powiększa strony przy fokusie pola < 16 px – nie zdejmuj `maximum-scale` z
  `VIEWPORT_100` (= `index.html`, test tego pilnuje). Zapis tylko w Preferences telefonu (`fi.phone.textSize`), nigdy w folderze
  danych; odczyt przed pierwszym ekranem, najwyżej `TEXT_SIZE_WAIT_MS`.
- Testy: hak i wtyczka – `tests/mobile/keyboard-inset.test.ts` (bez jsdom: `watchKeyboard` na atrapach, `vi.doMock` wtyczki);
  E2E `phone-klawiatura.spec.ts` z atrapą `visualViewport` (`__setKb(px)`). Prawdziwą klawiaturę sprawdza tylko odbiór na iPhonie.
