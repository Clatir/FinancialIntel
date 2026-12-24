/**
 * The evening reminder opens the quick entry (1.29.0, T2): each notice carries the day of its evening – tapped after midnight
 * it is still that day's –, the one put off for 30 minutes is planned on the phone too (iOS shows it with the app closed).
 */
import { describe, expect, it } from 'vitest'
import { DEFAULT_MACHINE_PREFS } from '@shared/machine'
import { eveningTag, eveningTagDay } from '@shared/notify'
import { plannedNotices, warsawAt, type PlanInput } from '@shared/notifyPlan'
import { noticeShowsWindow } from '@shared/systemNotice'

const QUIET = { from: '23:00', to: '05:00' }
const plan = (o: Partial<PlanInput> = {}) =>
  plannedNotices({
    today: '2026-12-21',
    time: '21:05',
    days: 3,
    prefs: { ...DEFAULT_MACHINE_PREFS.notify, briefing: false },
    quietHours: QUIET,
    items: [],
    money: (g) => String(g),
    evening: { done: false, snooze: null },
    started: true,
    ...o
  }).filter((n) => n.key.startsWith('evening:'))

describe('cel wieczornego powiadomienia', () => {
  it('niesie dzień swojego wieczoru; stary znacznik bez dnia i znacznik zasobnika nie są dniem', () => {
    expect(eveningTag('2026-12-21')).toBe('evening:2026-12-21')
    expect(eveningTagDay('evening:2026-12-21')).toBe('2026-12-21')
    for (const tag of ['evening', 'evening:snooze', 'evening:2026-12-21:1', 'briefing', 'evening:2026-13-41']) expect(eveningTagDay(tag), tag).toBeNull()
  })

  it('komputer: dotknięcie wieczornego powiadomienia nie wyciąga głównego okna, każde inne – tak; bez folderu – zawsze okno', () => {
    expect(['evening', 'evening:2026-12-21'].map((t) => noticeShowsWindow(t, true))).toEqual([false, false])
    expect(['briefing', 'cargo', 'dock:x', 'evening:snooze', ''].map((t) => noticeShowsWindow(t, true))).toEqual([true, true, true, true, true])
    expect(noticeShowsWindow('evening:2026-12-21', false)).toBe(true)
  })

  it('plan telefonu: każdy wieczór pod swoim dniem, po północy – dnia, który się skończył', () => {
    expect(plan({ time: '12:00' }).map((n) => [n.key, n.tag, n.at])).toEqual(
      ['2026-12-21', '2026-12-22', '2026-12-23'].map((d) => [`evening:${d}`, `evening:${d}`, warsawAt(d, '21:00')])
    )
    const late = plan({ time: '12:00', quietHours: { from: '02:00', to: '08:00' }, prefs: { ...DEFAULT_MACHINE_PREFS.notify, briefing: false, eveningTime: '00:30' } })
    expect(late.map((n) => [n.tag, n.at])).toEqual([
      ['evening:2026-12-21', warsawAt('2026-12-22', '00:30')],
      ['evening:2026-12-22', warsawAt('2026-12-23', '00:30')]
    ])
  })
})

describe('„Przypomnij za 30 min” na telefonie', () => {
  it('odłożone przypomnienie jest zaplanowane – pod kluczem, pod którym pokazałaby je otwarta aplikacja', () => {
    const list = plan({ evening: { done: false, snooze: { until: '21:35', n: 1 } } })
    expect(list[0]).toMatchObject({ key: 'evening:2026-12-21:1', tag: 'evening:2026-12-21', at: warsawAt('2026-12-21', '21:35'), title: 'Wieczorne dopisanie' })
    expect(list.map((n) => n.key)).toEqual(['evening:2026-12-21:1', 'evening:2026-12-22', 'evening:2026-12-23'])
  })

  it('wydatek dopisany po odłożeniu – nic nie przychodzi; termin miniony albo w ciszy nocnej – też nie', () => {
    const snooze = { until: '21:35', n: 2 }
    const tonight = (o: Partial<PlanInput>) => plan(o).filter((n) => n.tag === 'evening:2026-12-21')
    expect(tonight({ evening: { done: true, snooze } })).toEqual([])
    expect(tonight({ time: '21:35', evening: { done: false, snooze } })).toEqual([])
    expect(tonight({ time: '22:45', evening: { done: false, snooze: { until: '23:15', n: 1 } } })).toEqual([])
    expect(tonight({ prefs: { ...DEFAULT_MACHINE_PREFS.notify, evening: false }, evening: { done: false, snooze } })).toEqual([])
  })

  it('odłożone przed godziną przypomnienia: jedno, nie wcześniej niż o swojej godzinie', () => {
    expect(plan({ time: '20:00', evening: { done: false, snooze: { until: '20:30', n: 1 } } })[0]).toMatchObject({ key: 'evening:2026-12-21:1', at: warsawAt('2026-12-21', '21:00') })
    expect(plan({ time: '20:50', evening: { done: false, snooze: { until: '21:20', n: 1 } } })[0]).toMatchObject({ key: 'evening:2026-12-21:1', at: warsawAt('2026-12-21', '21:20') })
  })

  it('wieczór po północy: odłożony przed północą i po niej – ta sama noc', () => {
    const prefs = { ...DEFAULT_MACHINE_PREFS.notify, briefing: false, eveningTime: '00:30' }
    const quietHours = { from: '02:00', to: '08:00' }
    // 23:45 of the 21st: the evening of the 21st comes at 00:30 of the 22nd.
    expect(plan({ time: '23:45', prefs, quietHours, evening: { done: false, snooze: { until: '00:30', n: 1 } } })[0]).toMatchObject({ key: 'evening:2026-12-21:1', at: warsawAt('2026-12-22', '00:30') })
    // 00:40 of the 22nd, put off to 01:10.
    expect(plan({ today: '2026-12-22', time: '00:40', prefs, quietHours, evening: { done: false, snooze: { until: '01:10', n: 1 } } })[0]).toMatchObject({ key: 'evening:2026-12-21:1', tag: 'evening:2026-12-21', at: warsawAt('2026-12-22', '01:10') })
  })
})
