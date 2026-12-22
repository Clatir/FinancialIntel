import { defineConfig } from '@playwright/test'

// Machine acceptance (odbiór maszynowy): never in CI or `npm test`. Linux, Xvfb, libfaketime:
// `xvfb-run -a npx playwright test -c tests/odbior-maszynowy/playwright.config.ts [plik] --output <folder>`.
export default defineConfig({
  testDir: '.',
  testMatch: /.*\.spec\.ts$/,
  timeout: 20 * 60_000,
  expect: { timeout: 20_000 },
  workers: 1,
  forbidOnly: !!process.env.CI,
  reporter: [['list']]
})
