// T688 (review of 1.24.0, T-3): every E2E of the phone fails on an error its page did not handle (`pageerror` – an exception thrown,
// a promise rejected with no one to take it), as the computer's E2E do (`tests/e2e/app.ts`): a failure in the background (a first copy
// run with `void`, a render no assertion looks at) never ends green. Every spec takes `test` and `expect` from here – checked by
// `tests/unit/e2e-mobile-errors.test.ts`.
import { expect, test as base } from '@playwright/test'

/**
 * WebKit reports a request the page's own reload or navigation cut short („Fetch API cannot load … due to access control checks”, the
 * initiator's stack attached) as a page error, though the app's code took the failure (`NetworkError`) – noise of the engine, not an
 * error of the app: left out in WebKit only (first CI run of T688, PR #87).
 */
const WEBKIT_CUT_LOAD = /^Fetch API cannot load .+ due to access control checks\./

export const test = base.extend<{ pageErrors: string[] }>({
  // Collected from the page's start; the test fails at its end when any came (a test may look at them earlier – `pageErrors`).
  pageErrors: [
    async ({ page, browserName }, use) => {
      const errors: string[] = []
      page.on('pageerror', (e) => {
        if (browserName === 'webkit' && WEBKIT_CUT_LOAD.test(e.message)) return
        errors.push(e.stack || `${e.name}: ${e.message}`)
      })
      await use(errors)
      expect(errors, 'nieobsłużone błędy strony (pageerror)').toEqual([])
    },
    { auto: true }
  ]
})

export { expect }
