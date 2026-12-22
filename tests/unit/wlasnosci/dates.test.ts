/**
 * Properties of the calendar (`calc/dates.ts`) – the budget lives in Warsaw dates (spec „Zasady”: times stored in UTC,
 * shown in Warsaw; `.claude/rules/silnik.md`: „Daty warszawskie”). Checked against luxon / the Gregorian rules, never
 * against the module itself:
 * - plain dates: addDays / daysBetween inverse, month ends (29 February of leap years), months added and counted,
 *   the text order of 'RRRR-MM-DD' = the calendar's order;
 * - Warsaw moments: the date of a moment, the day's first and last moment across the changes of time (23 h and 25 h days);
 * - weeks: ISO weeks and Mondays; the Polish holidays (F42) and working days.
 */
import * as fc from 'fast-check'
import { DateTime } from 'luxon'
import { describe, expect, it } from 'vitest'
import {
  addDays,
  addMonths,
  dayOfMonth,
  daysBetween,
  daysInMonth,
  easterOf,
  firstDayOf,
  inClockWindow,
  isoWeekOf,
  isPolishHoliday,
  isWorkingDay,
  lastDayOf,
  mondayOf,
  mondayOfWeek,
  monthOf,
  monthRange,
  monthsBetween,
  warsawEndOf,
  warsawNow,
  warsawStamp,
  warsawStartOf,
  weekdayOf
} from '@shared/calc/dates'
import { addWorkingDays } from '@shared/calc/dock'

const RUNS = { numRuns: 300 }
const DAY_MS = 86_400_000

/** Plain dates 1970–2199 (the app's span with a margin) – built by luxon, so every one is a real calendar day. */
const dateArb = fc.integer({ min: 0, max: 84_000 }).map((n) => DateTime.utc(1970, 1, 1).plus({ days: n }).toISODate() as string)
const monthArb = fc.tuple(fc.integer({ min: 1970, max: 2199 }), fc.integer({ min: 1, max: 12 })).map(([y, m]) => `${y}-${String(m).padStart(2, '0')}`)
const nArb = fc.integer({ min: -4000, max: 4000 })
const isLeap = (y: number) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0
/** Moments 2000–2100 (ms). */
const momentArb = fc.integer({ min: Date.UTC(2000, 0, 1), max: Date.UTC(2100, 0, 1) })
const clockArb = fc.tuple(fc.integer({ min: 0, max: 23 }), fc.integer({ min: 0, max: 59 })).map(([h, m]) => `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`)

describe('daty kalendarzowe RRRR-MM-DD', () => {
  it('addDays i daysBetween są odwrotne; addDays = luxon plus({ days })', async () => {
    await fc.assert(
      fc.property(dateArb, nArb, (d, n) => {
        const e = addDays(d, n)
        expect(e).toBe(DateTime.fromISO(d, { zone: 'utc' }).plus({ days: n }).toISODate())
        expect(daysBetween(d, e)).toBe(n)
        expect(addDays(e, -n)).toBe(d)
      }),
      RUNS
    )
  })

  it('porządek tekstu dat = porządek kalendarza (silnik porównuje klucze dat jako tekst)', async () => {
    await fc.assert(
      fc.property(dateArb, dateArb, (a, b) => {
        expect(Math.sign(daysBetween(a, b))).toBe(a < b ? 1 : a > b ? -1 : 0)
        expect(monthOf(a) <= monthOf(b)).toBe(monthsBetween(monthOf(a), monthOf(b)) >= 0)
      }),
      RUNS
    )
  })

  it('ostatni dzień miesiąca: dzień po nim to 1. następnego; 29 lutego tylko w latach przestępnych (gregoriańskich)', async () => {
    await fc.assert(
      fc.property(monthArb, (m) => {
        const last = lastDayOf(m)
        expect(addDays(last, 1)).toBe(firstDayOf(addMonths(m, 1)))
        expect(monthOf(last)).toBe(m)
        expect(dayOfMonth(last)).toBe(daysInMonth(m))
        expect(daysInMonth(m)).toBe(DateTime.fromISO(`${m}-01`, { zone: 'utc' }).daysInMonth)
        const y = Number(m.slice(0, 4))
        if (m.endsWith('-02')) expect(daysInMonth(m)).toBe(isLeap(y) ? 29 : 28)
        expect(daysBetween(firstDayOf(m), firstDayOf(addMonths(m, 1)))).toBe(daysInMonth(m))
      }),
      RUNS
    )
  })

  it('rok ma 365 albo 366 dni (suma miesięcy); 1900 i 2100 nie są przestępne, 2000 jest', async () => {
    await fc.assert(
      fc.property(fc.integer({ min: 1970, max: 2199 }), (y) => {
        const days = monthRange(`${y}-01`, `${y}-12`).reduce((s, m) => s + daysInMonth(m), 0)
        expect(days).toBe(isLeap(y) ? 366 : 365)
      }),
      { numRuns: 100 }
    )
    expect([daysInMonth('2000-02'), daysInMonth('2100-02'), daysInMonth('2028-02'), daysInMonth('2027-02')]).toEqual([29, 28, 29, 28])
  })

  it('addMonths i monthsBetween są odwrotne; monthRange ma monthsBetween + 1 kolejnych miesięcy (pusty, gdy koniec wcześniej)', async () => {
    await fc.assert(
      fc.property(monthArb, fc.integer({ min: -600, max: 600 }), (m, n) => {
        const e = addMonths(m, n)
        expect(e).toMatch(/^\d{4}-(0[1-9]|1[0-2])$/)
        expect(e).toBe(DateTime.fromISO(`${m}-01`, { zone: 'utc' }).plus({ months: n }).toFormat('yyyy-LL'))
        expect(monthsBetween(m, e)).toBe(n)
        expect(addMonths(e, -n)).toBe(m)
        const range = monthRange(m, e)
        if (n < 0) expect(range).toEqual([])
        else {
          expect(range).toHaveLength(n + 1)
          expect(range[0]).toBe(m)
          expect(range.at(-1)).toBe(e)
          for (let i = 1; i < range.length; i++) expect(range[i]).toBe(addMonths(range[i - 1]!, 1))
        }
      }),
      { numRuns: 200 }
    )
  })
})

describe('dni tygodnia, tygodnie ISO, święta (F42)', () => {
  it('weekdayOf = dzień tygodnia ISO luxona; mondayOf – poniedziałek tego tygodnia, ≤ dnia, najwyżej 6 dni wcześniej', async () => {
    await fc.assert(
      fc.property(dateArb, (d) => {
        expect(weekdayOf(d)).toBe(DateTime.fromISO(d, { zone: 'utc' }).weekday)
        expect(weekdayOf(addDays(d, 1))).toBe((weekdayOf(d) % 7) + 1)
        const mon = mondayOf(d)
        expect(weekdayOf(mon)).toBe(1)
        expect(daysBetween(mon, d)).toBeGreaterThanOrEqual(0)
        expect(daysBetween(mon, d)).toBeLessThanOrEqual(6)
      }),
      RUNS
    )
  })

  it('isoWeekOf i mondayOfWeek: poniedziałek tygodnia dnia = mondayOf; tydzień poniedziałku = tydzień dnia', async () => {
    await fc.assert(
      fc.property(dateArb, (d) => {
        const week = isoWeekOf(d)
        expect(week).toMatch(/^\d{4}-W(0[1-9]|[1-4]\d|5[0-3])$/)
        expect(mondayOfWeek(week)).toBe(mondayOf(d))
        expect(isoWeekOf(mondayOf(d))).toBe(week)
        expect(isoWeekOf(addDays(mondayOf(d), 6))).toBe(week)
      }),
      RUNS
    )
  })

  it('Wielkanoc to niedziela 22 marca – 25 kwietnia; Boże Ciało w czwartek, Zielone Świątki w niedzielę', async () => {
    await fc.assert(
      fc.property(fc.integer({ min: 1900, max: 2199 }), (y) => {
        const e = easterOf(y)
        expect(weekdayOf(e)).toBe(7)
        expect(e >= `${y}-03-22` && e <= `${y}-04-25`).toBe(true)
        expect(isPolishHoliday(e)).toBe(true)
        expect(isPolishHoliday(addDays(e, 1))).toBe(true)
        expect(weekdayOf(addDays(e, 60))).toBe(4)
        expect(isPolishHoliday(addDays(e, 60))).toBe(true)
        expect(isPolishHoliday(addDays(e, 49))).toBe(true)
        // Christmas Eve a public holiday from 2025 on.
        expect(isPolishHoliday(`${y}-12-24`)).toBe(y >= 2025)
      }),
      { numRuns: 200 }
    )
    // Known Easter Sundays.
    expect(['2024', '2025', '2026', '2027', '2038'].map((y) => easterOf(Number(y)))).toEqual(['2024-03-31', '2025-04-20', '2026-04-05', '2027-03-28', '2038-04-25'])
  })

  it('dzień roboczy: pon–pt bez świąt; addWorkingDays(n) to n-ty dzień roboczy po dniu', async () => {
    await fc.assert(
      fc.property(dateArb, fc.integer({ min: 0, max: 15 }), (d, n) => {
        expect(isWorkingDay(d)).toBe(weekdayOf(d) <= 5 && !isPolishHoliday(d))
        const e = addWorkingDays(d, n)
        if (n === 0) expect(e).toBe(d)
        else expect(isWorkingDay(e)).toBe(true)
        let count = 0
        for (let x = addDays(d, 1); x <= e; x = addDays(x, 1)) if (isWorkingDay(x)) count++
        expect(count).toBe(n)
      }),
      { numRuns: 200 }
    )
  })
})

describe('chwile w strefie Europe/Warsaw (zmiana czasu)', () => {
  it('warsawNow: data, godzina i miesiąc chwili = luxon w Europe/Warsaw (Date i tekst ISO)', async () => {
    await fc.assert(
      fc.property(momentArb, (ms) => {
        const dt = DateTime.fromMillis(ms, { zone: 'Europe/Warsaw' })
        const expected = { date: dt.toISODate(), time: dt.toFormat('HH:mm'), month: dt.toFormat('yyyy-LL') }
        expect(warsawNow(new Date(ms))).toEqual(expected)
        expect(warsawNow(new Date(ms).toISOString())).toEqual(expected)
      }),
      RUNS
    )
  })

  it('początek i koniec dnia: należą do tego dnia, chwila wcześniej / później – do sąsiedniego; doba ma 23, 24 albo 25 h', async () => {
    await fc.assert(
      fc.property(fc.integer({ min: 0, max: 36_500 }).map((n) => addDays('2000-01-01', n)), (d) => {
        const start = warsawStartOf(d).getTime()
        const end = warsawEndOf(d).getTime()
        expect(warsawNow(new Date(start))).toMatchObject({ date: d, time: '00:00' })
        expect(warsawNow(new Date(end))).toMatchObject({ date: d, time: '23:59' })
        expect(warsawNow(new Date(start - 1)).date).toBe(addDays(d, -1))
        expect(warsawNow(new Date(end + 1)).date).toBe(addDays(d, 1))
        expect(end + 1).toBe(warsawStartOf(addDays(d, 1)).getTime())
        const hours = (end + 1 - start) / 3_600_000
        expect([23, 24, 25]).toContain(hours)
        // The short day – the last Sunday of March, the long one – the last Sunday of October (EU rule).
        const lastSunday = (m: string) => addDays(lastDayOf(m), -(weekdayOf(lastDayOf(m)) % 7))
        const y = d.slice(0, 4)
        expect(hours).toBe(d === lastSunday(`${y}-03`) ? 23 : d === lastSunday(`${y}-10`) ? 25 : 24)
      }),
      RUNS
    )
  })

  it('warsawStamp: data i godzina warszawska chwili; porządek stempli = porządek chwil poza godziną cofnięcia zegara', async () => {
    await fc.assert(
      fc.property(momentArb, fc.integer({ min: 0, max: 3 * DAY_MS }), (a, gap) => {
        const b = a + gap
        const sa = warsawStamp(new Date(a).toISOString())
        const sb = warsawStamp(new Date(b).toISOString())
        expect(sa).toBe(DateTime.fromMillis(a, { zone: 'Europe/Warsaw' }).toFormat('yyyy-LL-dd HH:mm'))
        // The October change repeats 02:00–03:00 of the wall clock: two moments there may stamp out of order (see the
        // doubt in the report – operations keep only the wall time, so the order of that hour is ambiguous anyway).
        const repeated = (ms: number) => DateTime.fromMillis(ms, { zone: 'Europe/Warsaw' }).offset !== DateTime.fromMillis(ms + 3_600_000, { zone: 'Europe/Warsaw' }).offset || DateTime.fromMillis(ms, { zone: 'Europe/Warsaw' }).offset !== DateTime.fromMillis(ms - 3_600_000, { zone: 'Europe/Warsaw' }).offset
        if (!repeated(a) && !repeated(b)) expect(sa <= sb).toBe(true)
      }),
      RUNS
    )
    // An invalid moment stays as it was.
    expect(warsawStamp('nie-data')).toBe('nie-data')
  })

  it('godzina z importu bez strefy: dzień operacji z banku = dzień warszawski (CET/CEST), nie UTC', () => {
    // 23:30 UTC on 30 June is already 1 July in Warsaw (CEST); 23:30 UTC on 31 December – 1 January (CET).
    expect(warsawNow('2026-06-30T23:30:00Z')).toEqual({ date: '2026-07-01', time: '01:30', month: '2026-07' })
    expect(warsawNow('2026-12-31T23:30:00Z')).toEqual({ date: '2027-01-01', time: '00:30', month: '2027-01' })
    // The changes of 2026: 29 March (02:00 → 03:00) and 25 October (03:00 → 02:00).
    expect(warsawNow('2026-03-29T00:59:00Z').time).toBe('01:59')
    expect(warsawNow('2026-03-29T01:00:00Z').time).toBe('03:00')
    expect(warsawNow('2026-10-25T00:59:00Z').time).toBe('02:59')
    expect(warsawNow('2026-10-25T01:00:00Z').time).toBe('02:00')
  })
})

describe('okno godzin (cisza nocna D40)', () => {
  it('inClockWindow: [od, do) – dla od ≠ do dokładnie jedno z okien [od, do) i [do, od) zawiera godzinę; od = do – puste', async () => {
    await fc.assert(
      fc.property(clockArb, clockArb, clockArb, (t, from, to) => {
        if (from === to) {
          expect(inClockWindow(t, from, to)).toBe(false)
          return
        }
        expect(inClockWindow(t, from, to)).not.toBe(inClockWindow(t, to, from))
        expect(inClockWindow(from, from, to)).toBe(true)
        expect(inClockWindow(to, from, to)).toBe(false)
      }),
      { numRuns: 500 }
    )
  })
})
