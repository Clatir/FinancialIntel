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
  reporter: process.env.CI ? [['list'], ['json', { outputFile: 'test-results/update-report.json' }]] : [['list']],
  outputDir: 'test-results/update'
})
