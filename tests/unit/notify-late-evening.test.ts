/**
 * The evening reminder after midnight (D142, the correctness review of 22.12.2026 – POW-1): its hour 00:00–04:59 (the
 * hour set, or the minute before quiet hours starting after midnight) is the evening of the day before – it comes after
 * midnight, is about the day that ended (its key, its report), never waits for today's briefing, and never comes in the
 * morning or the day of the day just begun – on the computer (`dueNotices`) and in the phone's plan (`plannedNotices`).
 */
import { describe, expect, it } from 'vitest'
import { computeFleet } from '@shared/calc/fleet'
import { createDefaultSettings } from '@shared/defaults'
import { DEFAULT_MACHINE_PREFS } from '@shared/machine'
import { dueNotices, eveningDay, eveningDue, eveningState, lateEvening } from '@shared/notify'
import { plannedNotices, warsawAt } from '@shared/notifyPlan'
import { balanceSchema, defaultCategoryId, MBANK_ACCOUNT_ID, monthPlanSchema, SCHEMA_VERSION, transactionSchema, type Settings } from '@shared/schema'

const zl = (v: number) => Math.round(v * 100)
const AT = '2026-01-01T00:00:00.000Z'
let seq = 0
const base = () => ({ schemaVersion: SCHEMA_VERSION, id: `01K3000000000000000000${String(++seq).padStart(4, '0')}`, createdAt: AT, updatedAt: AT })
const FOOD = defaultCategoryId(1)
const settings = (): Settings => {
  const s = createDefaultSettings(AT).settings
  return { ...s, budget: { ...s.budget, start: '2026-10-01' } }
}

function fleetAt(now: string) {
  const balances = [balanceSchema.parse({ ...base(), date: '2026-10-01', accountId: MBANK_ACCOUNT_ID, kind: 'opening', amount: zl(20000) })]
  const months = [monthPlanSchema.parse({ ...base(), month: '2026-10', salary: zl(3100), envelopes: { [FOOD]: zl(3100) } })]
  return computeFleet({ settings: settings(), transactions: [], months, balances, now })
}

const input = (fleet: ReturnType<typeof fleetAt>, time: string, over: Partial<Parameters<typeof dueNotices>[0]> = {}): Parameters<typeof dueNotices>[0] => ({
  fleet,
  containers: [],
  imports: [{ name: 'mBank', last: `${fleet.today}T08:00:00.000Z` }],
  lastConfirmation: fleet.today,
  label: () => 'Jedzenie',
  prefs: DEFAULT_MACHINE_PREFS.notify,
  quietHours: { from: '23:00', to: '05:00' },
  time,
  opened: false,
  money: (g: number) => `${(g / 100).toFixed(2)} zł`,
  ...over
})

describe('POW-1 (D142): wieczorne przypomnienie po północy to wieczór poprzedniego dnia', () => {
  it('POW-1: godzina wieczorna w ciszy zaczynającej się po północy (00:30–07:00) – rano po ciszy brak „Wieczorne dopisanie”', () => {
    // Wednesday 14.10.2026, 07:05 Warsaw (CEST): the window opened after the quiet hours.
    const f = fleetAt('2026-10-14T05:05:00.000Z')
    const notices = dueNotices(
      input(f, '07:05', {
        opened: true,
        quietHours: { from: '00:30', to: '07:00' },
        prefs: { ...DEFAULT_MACHINE_PREFS.notify, eveningTime: '01:00' },
        evening: { done: false, snooze: null }
      })
    )
    expect(notices.map((n) => n.tag)).toContain('briefing')
    expect(notices.filter((n) => n.tag === 'evening')).toEqual([])
  })

  it('POW-1: godzina wieczorna 00:30 poza ciszą 01:00–07:00 – o 10:00 rano brak „Wieczorne dopisanie”', () => {
    const f = fleetAt('2026-10-14T08:00:00.000Z')
    const notices = dueNotices(
      input(f, '10:00', {
        quietHours: { from: '01:00', to: '07:00' },
        prefs: { ...DEFAULT_MACHINE_PREFS.notify, eveningTime: '00:30' },
        evening: { done: false, snooze: null },
        briefingShown: true
      })
    )
    expect(notices.filter((n) => n.tag === 'evening')).toEqual([])
  })

  it('po północy przychodzi pod kluczem dnia, który się skończył – i nie czeka na dzisiejsze podsumowanie', () => {
    // 14.10, 00:40 Warsaw: the evening of 13.10 (its hour 00:30, the quiet hours from 01:00).
    const f = fleetAt('2026-10-13T22:40:00.000Z')
    expect(f.today).toBe('2026-10-14')
    const prefs = { ...DEFAULT_MACHINE_PREFS.notify, eveningTime: '00:30' }
    const quietHours = { from: '01:00', to: '07:00' }
    // Today's briefing not shown yet (it waits for the window's opening): the day's other notices wait – not this one.
    const notices = dueNotices(input(f, '00:40', { prefs, quietHours, evening: { done: false, snooze: null } }))
    expect(notices.map((n) => [n.key, n.tag])).toEqual([['evening:2026-10-13', 'evening']])
    // Put off: again from its time, under that day's key; the day done – none.
    expect(dueNotices(input(f, '00:40', { prefs, quietHours, evening: { done: false, snooze: { until: '00:50', n: 1 } } }))).toEqual([])
    expect(dueNotices(input(f, '00:55', { prefs, quietHours, evening: { done: false, snooze: { until: '00:50', n: 1 } } })).map((n) => n.key)).toEqual(['evening:2026-10-13:1'])
    expect(dueNotices(input(f, '00:40', { prefs, quietHours, evening: { done: true, snooze: null } }))).toEqual([])
    // Before its hour – nothing yet.
    expect(dueNotices(input(f, '00:20', { prefs, quietHours, evening: { done: false, snooze: null } }))).toEqual([])
  })

  it('dzień wieczoru: po północy do 05:00 poprzedni, potem dzisiejszy; zwykła godzina – zawsze dzisiejszy', () => {
    expect(lateEvening('00:00')).toBe(true)
    expect(lateEvening('04:59')).toBe(true)
    expect(lateEvening('05:00')).toBe(false)
    expect(lateEvening('22:59')).toBe(false)
    expect(eveningDay('2026-10-14', '00:10', '00:29')).toBe('2026-10-13')
    expect(eveningDay('2026-10-14', '04:59', '00:29')).toBe('2026-10-13')
    expect(eveningDay('2026-10-14', '05:00', '00:29')).toBe('2026-10-14')
    expect(eveningDay('2026-10-14', '00:10', '21:00')).toBe('2026-10-14')
    expect([eveningDue('00:28', '00:29'), eveningDue('00:29', '00:29'), eveningDue('04:59', '00:29'), eveningDue('05:00', '00:29'), eveningDue('23:00', '00:29')]).toEqual([false, true, true, false, false])
    expect([eveningDue('20:59', '21:00'), eveningDue('21:00', '21:00'), eveningDue('23:59', '21:00')]).toEqual([false, true, true])
  })

  it('raport dnia: wydatek tego dnia wpisany po północy zamyka jego wieczór; wydatek dnia, który się zaczął – nie', () => {
    const typed = (createdAt: string, date = '2026-10-13') => transactionSchema.parse({ ...base(), createdAt, date, accountId: MBANK_ACCOUNT_ID, amount: -1500, time: null })
    // 14.10, 00:15 Warsaw = 13.10 22:15 UTC (CEST).
    expect(eveningState([typed('2026-10-13T22:15:00.000Z')], '2026-10-13', {}).done).toBe(true)
    // Written the next morning: an expense of that day all the same (1.29.0, D167 – the hour of writing says nothing).
    expect(eveningState([typed('2026-10-14T04:00:00.000Z')], '2026-10-13', {}).done).toBe(true)
    // 00:15 dated 14.10: the new day's, the evening of 13.10 stays open.
    expect(eveningState([typed('2026-10-13T22:15:00.000Z', '2026-10-14')], '2026-10-13', {}).done).toBe(false)
  })

  it('POW-1: plan telefonu – przypomnienie dnia D nie jest planowane na początek dnia D (00:29)', () => {
    const plan = plannedNotices({
      today: '2026-10-14',
      time: '12:00',
      days: 3,
      prefs: { ...DEFAULT_MACHINE_PREFS.notify, briefing: false, eveningTime: '01:00' },
      quietHours: { from: '00:30', to: '07:00' },
      items: [],
      money: (g) => `${g}`,
      evening: null,
      started: true
    })
    const evening15 = plan.find((n) => n.key === 'evening:2026-10-15')
    expect(evening15).toBeDefined()
    // The evening of 15.10 is its afternoon/evening, never the first half-hour of the day.
    expect(evening15!.at >= warsawAt('2026-10-15', '12:00')).toBe(true)
    // Each day's evening at 00:29 of the next one, under its own day's key.
    expect(plan.map((n) => [n.key, n.at])).toEqual([
      ['evening:2026-10-14', warsawAt('2026-10-15', '00:29')],
      ['evening:2026-10-15', warsawAt('2026-10-16', '00:29')]
    ])
  })

  it('plan telefonu po północy: wieczór dnia, który się skończył, jeszcze przed nami – chyba że zamknięty', () => {
    const plan = (time: string, done: boolean) =>
      plannedNotices({
        today: '2026-10-14',
        time,
        days: 2,
        prefs: { ...DEFAULT_MACHINE_PREFS.notify, briefing: false, eveningTime: '00:30' },
        quietHours: { from: '01:00', to: '07:00' },
        items: [],
        money: (g) => `${g}`,
        evening: done ? { done: true, snooze: null } : null,
        started: true
      }).map((n) => [n.key, n.at])
    expect(plan('00:10', false)).toEqual([
      ['evening:2026-10-13', warsawAt('2026-10-14', '00:30')],
      ['evening:2026-10-14', warsawAt('2026-10-15', '00:30')]
    ])
    // The evening of 13.10 done (its report closed after midnight): only the next one.
    expect(plan('00:10', true)).toEqual([['evening:2026-10-14', warsawAt('2026-10-15', '00:30')]])
    // Past its hour – in the past, never planned.
    expect(plan('00:45', false)).toEqual([['evening:2026-10-14', warsawAt('2026-10-15', '00:30')]])
  })
})
