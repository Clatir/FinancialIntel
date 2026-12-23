/**
 * The evening report due now, whatever the hour the suite runs at (D142 – CI runs at night too): the reminder's hour from
 * midnight to 05:00 is the evening of the day before, so no one hour is due all day. From midnight to 05:00 – '00:00' (the
 * evening of yesterday, due up to 05:00); from 05:00 – '05:00' (today's, due up to midnight). In the last minute before
 * either edge it waits for it first (the report would end in the middle of the test), the test's time made longer by it.
 */
import { test } from '@playwright/test'
import { addDays, warsawNow } from '../../src/shared/calc/dates'

export async function eveningDueNow(): Promise<{ eveningTime: string; day: string }> {
  let now = warsawNow()
  if (now.time === '04:59' || now.time === '23:59') {
    const wait = 60_000 - (Date.now() % 60_000) + 2_000
    test.info().setTimeout(test.info().timeout + wait)
    await new Promise((resolve) => setTimeout(resolve, wait))
    now = warsawNow()
  }
  const late = now.time < '05:00'
  // `day` – the day the evening's answers („Dziś bez wydatków”, the snooze) are about.
  return { eveningTime: late ? '00:00' : '05:00', day: late ? addDays(now.date, -1) : now.date }
}
