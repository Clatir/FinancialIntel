// adapted from ICTTJ playwright.config.ts @ 84a8339
import { defineConfig } from '@playwright/test'

// The Windows jobs of CI retry a failed test once and list the flaky ones (`scripts/flaky.mjs` reads the JSON report –
// T568, RegulatedDay); everywhere else (Linux CI, locally) a failure is a failure.
const windowsCi = !!process.env.CI && process.platform === 'win32'

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 90_000,
  expect: { timeout: 10_000 },
  workers: 1,
  retries: windowsCi ? 1 : 0,
  // A `test.only` left in a file fails CI, and so does a part (`--shard`) without a single test (C-1, T700).
  forbidOnly: !!process.env.CI,
  // Locally dots only – a line per test fills Claude's context (T529); CI keeps the full list.
  reporter: windowsCi
    ? [['list'], ['json', { outputFile: 'test-results/e2e-report.json' }], ['./tests/playwright-nonempty.ts']]
    : process.env.CI
      ? [['list'], ['./tests/playwright-nonempty.ts']]
      : [['dot']],
  outputDir: 'test-results'
})
