// POW-1: wieczorne przypomnienie, którego godzina wypada po północy, nie przychodzi rano tego samego dnia (komputer i plan telefonu)
import { describe, expect, it } from 'vitest'
import { computeFleet } from '../../src/shared/calc/fleet'
import { createDefaultSettings } from '../../src/shared/defaults'
import { DEFAULT_MACHINE_PREFS } from '../../src/shared/machine'
import { dueNotices, eveningAt } from '../../src/shared/notify'
import { plannedNotices, warsawAt } from '../../src/shared/notifyPlan'
import { balanceSchema, defaultCategoryId, MBANK_ACCOUNT_ID, monthPlanSchema, SCHEMA_VERSION, type Settings } from '../../src/shared/schema'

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

describe('POW-1 wieczorne przypomnienie po północy', () => {
  it('POW-1: godzina wieczorna w ciszy zaczynającej się po północy (00:30–07:00) – rano po ciszy brak „Wieczorne dopisanie”', () => {
    // Wednesday 14.10.2026, 07:05 Warsaw (CEST): the window opened after the quiet hours.
    const f = fleetAt('2026-10-14T05:05:00.000Z')
    const notices = dueNotices(
      input(f, '07:05', {
        opened: true,
        quietHours: { from: '00:30', to: '07:00' },
        prefs: { ...DEFAULT_MACHINE_PREFS.notify, eveningTime: '01:00' },
        evening: { written: 0, done: false, snooze: null }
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
        evening: { written: 0, done: false, snooze: null },
        briefingShown: true
      })
    )
    expect(notices.filter((n) => n.tag === 'evening')).toEqual([])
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
  })

  it('POW-1: godzina po północy – koniec dnia; gdy 23:59 jest w ciszy, minuta przed ciszą', () => {
    expect(eveningAt('00:30', { from: '01:00', to: '07:00' })).toBe('23:59')
    expect(eveningAt('01:30', { from: '22:00', to: '01:00' })).toBe('21:59')
    expect(eveningAt('05:00', { from: '23:00', to: '05:00' })).toBe('05:00')
  })
})
