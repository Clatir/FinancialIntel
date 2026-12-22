// Machine acceptance, group `tel` (the phone): the built web app (`out/mobile`, e2e mode) in Chromium the size of an iPhone,
// the fake OneDrive of `tests/e2e-mobile/server.ts` – as `playwright.mobile.config.ts`, but for `tel-*.spec.ts` here.
// `npx playwright test -c tests/odbior-maszynowy/tel-playwright.config.ts [file] --output /tmp/fi-pw-tel` (no Xvfb needed).
import { existsSync } from 'node:fs'
import { defineConfig, devices } from '@playwright/test'

const chromium = process.env.FI_CHROMIUM ?? (existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined)

export default defineConfig({
  testDir: '.',
  testMatch: /tel-.*\.spec\.ts$/,
  timeout: 300_000,
  expect: { timeout: 15_000 },
  workers: 1,
  forbidOnly: !!process.env.CI,
  reporter: [['list']],
  use: {
    ...devices['iPhone 13'],
    browserName: 'chromium',
    ...(chromium ? { launchOptions: { executablePath: chromium } } : {}),
    locale: 'pl-PL',
    timezoneId: 'Europe/Warsaw'
  }
})
