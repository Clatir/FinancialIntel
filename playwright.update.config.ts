// adapted from ICTTJ playwright.update.config.ts @ 84a8339
import { defineConfig } from '@playwright/test'

/**
 * Windows CI only: real update of the packaged app (tests/update, see .github/workflows/ci.yml). A failed test is retried
 * once and the flaky ones are listed (`scripts/flaky.mjs` reads the JSON report – T568). The report lies outside outputDir:
 * a run clears its outputDir.
 */
export default defineConfig({
  testDir: 'tests/update',
  timeout: 15 * 60_000,
  expect: { timeout: 30_000 },
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  // A `test.only` left in a file fails CI, and so does a run without a single test (C-1, T700).
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI
    ? [['list'], ['json', { outputFile: 'test-results/update-report.json' }], ['./tests/playwright-nonempty.ts']]
    : [['list']],
  outputDir: 'test-results/update'
})
