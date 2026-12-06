// adapted from ICTTJ scripts/check-node.mjs @ 84a8339
// Node.js version gate, run from npm lifecycle scripts (preinstall, predev, prebuild, pretest, prestart).
// The toolchain needs require() of ES modules (on by default since Node 22.12): electron-builder 26
// requires the ESM-only @noble/hashes 2, Electron's on-demand binary installer requires the ESM-only
// @electron/get, Vitest/Vite require std-env. On older Node they fail with a cryptic ERR_REQUIRE_ESM
// (or "Electron failed to install correctly"), so stop early with instructions instead.
// Plain JS without modern syntax on purpose, so the message itself works on any old Node.
// Both conditions (C-5, T703): Node ≥ 22.12 – what Vitest 5, Electron 44 and @capacitor/cli ask in their `engines`; Node 20.19+
// has require(esm) too and still is too old – and require(esm) not turned off (--no-experimental-require-module; its own
// message: a version too old is said first, the flag only when the version is right).
const parts = process.versions.node.split('.').map(Number)
const versionOk = parts[0] > 22 || (parts[0] === 22 && parts[1] >= 12)
const flag = process.features && process.features.require_module
const requireEsm = flag === undefined || flag === true

// The right version run with require(esm) turned off (R1 of G6): said as such – updating Node would not help.
if (versionOk && !requireEsm) {
  const options = process.env && process.env.NODE_OPTIONS
  console.error(
    [
      '',
      `BŁĄD: Node.js v${process.versions.node} ma wyłączone require(esm) – ładowanie modułów ES przez require(), którego ten projekt potrzebuje.`,
      'Wyłącza je flaga --no-experimental-require-module, zwykle w zmiennej środowiskowej NODE_OPTIONS' +
        (options ? ` (teraz: NODE_OPTIONS=${options}).` : ' albo w poleceniu uruchamiającym node.'),
      '',
      'Usuń tę flagę: w PowerShell sprawdź `$env:NODE_OPTIONS`, a trwale – Ustawienia systemu → Zmienne środowiskowe.',
      'Potem zamknij i otwórz terminal i uruchom polecenie ponownie. Wersji Node.js nie trzeba zmieniać.',
      ''
    ].join('\n')
  )
  process.exit(1)
}

if (!versionOk) {
  console.error(
    [
      '',
      `BŁĄD: Node.js v${process.versions.node} jest za stary dla tego projektu (wymagany 22.12 lub nowszy, zalecany 24 LTS).`,
      'Na starszym Node testy, tryb deweloperski i budowanie pliku .exe kończą się błędem ERR_REQUIRE_ESM.',
      '',
      'Najprościej (Windows): uruchom build-windows.cmd z folderu projektu – sam pobierze właściwą wersję',
      'Node.js tylko dla tego projektu i zbuduje pliki .exe. Twojego Node.js nie trzeba zmieniać.',
      '',
      'Albo zaktualizuj Node.js: instalator LTS z https://nodejs.org/ lub w PowerShell: winget install OpenJS.NodeJS.LTS',
      '(nvm-windows: nvm install 24, potem nvm use 24), zamknij i otwórz terminal, sprawdź `node -v`, uruchom `npm ci`.',
      ''
    ].join('\n')
  )
  process.exit(1)
}
