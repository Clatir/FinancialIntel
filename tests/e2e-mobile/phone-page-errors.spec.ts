// T688 (review of 1.24.0, T-3): the shared fixture of `page-errors.ts` fails a test on an error its page did not handle – an exception
// thrown in the background and a promise rejected with no one to take it. `test.fail()`: each test must fail; were the error let through,
// it would pass – and Playwright reports a test expected to fail that passed as a failure.
import { test } from './page-errors'

test('wyjątek rzucony w tle strony oblewa test', async ({ page }) => {
  test.fail()
  await page.setContent('<p>Financial Intel</p>')
  const error = page.waitForEvent('pageerror')
  await page.evaluate(() => {
    setTimeout(() => {
      throw new Error('celowy błąd w tle')
    }, 0)
  })
  await error
})

test('odrzucona obietnica bez obsługi oblewa test', async ({ page }) => {
  test.fail()
  await page.setContent('<p>Financial Intel</p>')
  const error = page.waitForEvent('pageerror')
  await page.evaluate(() => {
    void Promise.reject(new Error('celowa odmowa bez obsługi'))
  })
  await error
})
