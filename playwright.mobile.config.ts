// The phone's E2E (T307): the built web app (`npm run build:mobile:e2e`) in a browser the size of an iPhone, with the
// fake OneDrive on a local server (`tests/e2e-mobile/server.ts`). Chromium by default (the Linux CI); FI_PHONE_BROWSER=
// webkit runs it in the iPhone's engine (macOS CI).
import { existsSync } from 'node:fs'
import { defineConfig, devices } from '@playwright/test'

const browser = (process.env.FI_PHONE_BROWSER as 'chromium' | 'webkit' | undefined) ?? 'chromium'
// The browser of this container when Playwright's own of its version is not installed.
const chromium = process.env.FI_CHROMIUM ?? (existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined)

export default defineConfig({
  testDir: 'tests/e2e-mobile',
  timeout: 90_000,
  expect: { timeout: 15_000 },
  workers: 1,
  // A `test.only` left in a file fails CI, and so does a run without a single test (C-1, T700).
  forbidOnly: !!process.env.CI,
  // Locally dots only – a line per test fills Claude's context (T529); CI keeps the full list.
  reporter: process.env.CI
    ? [['list'], ['./tests/playwright-nonempty.ts']]
    : [['dot']],
  outputDir: 'test-results/mobile',
  use: {
    ...devices['iPhone 13'],
    browserName: browser,
    ...(browser === 'chromium' && chromium ? { launchOptions: { executablePath: chromium } } : {}),
    locale: 'pl-PL',
    timezoneId: 'Europe/Warsaw'
  }
})
