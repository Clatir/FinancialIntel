// AP-16 (N4, 1.15.8), W1 (k10): the list of matters with a hierarchy – red, yellow, the rest; Pulpit's card shows the
// first ones; one line per matter; the spoken briefing as a summary; the serious violation in red.
import { describe, expect, it } from 'vitest'
import { briefing, briefingSpeech, spokenText } from '@shared/calc/briefing'
import { anomalies, type Anomaly } from '@shared/calc/anomalies'
import type { Delivery } from '@shared/calc/dock'
import { categoryIndex } from '@shared/calc/operations'
import { computeFleet, type FleetState } from '@shared/calc/fleet'
import { CARD_ROWS, cardOf, matters, spokenMatters, type Matter, type MattersInput } from '@shared/calc/matters'
import type { AwaitedReturn } from '@shared/calc/returns'
import { createDefaultSettings } from '@shared/defaults'
import { balanceSchema, defaultCategoryId, MBANK_ACCOUNT_ID, monthPlanSchema, SCHEMA_VERSION, transactionSchema, type Settings } from '@shared/schema'

const zl = (v: number) => Math.round(v * 100)
const AT = '2026-01-01T00:00:00.000Z'
let seq = 0
const base = () => ({ schemaVersion: SCHEMA_VERSION, id: `01K3100000000000000000${String(++seq).padStart(4, '0')}`, createdAt: AT, updatedAt: AT })
const TODAY = '2026-11-04'

const row = (key: string, level: Matter['level'], over: Partial<Matter> = {}): Matter => ({ key, level, kind: 'fees', group: 'todo', name: key, amount: null, detail: '', also: [], said: key, ...over })

/** A budget started in October with 60 000 zł: no alarm of its own. */
const quiet = (): FleetState => {
  const s = createDefaultSettings(AT).settings
  return computeFleet({
    settings: { ...s, budget: { ...s.budget, start: '2026-02-01' } },
    transactions: [],
    months: [],
    balances: [balanceSchema.parse({ ...base(), date: '2026-02-01', accountId: MBANK_ACCOUNT_ID, kind: 'opening', amount: zl(60000) })],
    now: `${TODAY}T12:00:00+01:00`
  })
}
const input = (over: Partial<MattersInput> = {}): MattersInput => ({
  fleet: quiet(),
  containers: [],
  imports: [],
  confirmations: [],
  label: (id) => id,
  accountName: () => 'mBank',
  transactions: [],
  started: true,
  conflicts: 0,
  problems: 0,
  uncategorized: { count: 0, amount: 0, from: null },
  duplicates: 0,
  ...over
})
const delivery = (key: string, date: string): Delivery => ({
  key,
  state: 'pending',
  direction: 'in',
  date,
  amount: zl(500),
  entry: null,
  transaction: transactionSchema.parse({ ...base(), date, accountId: MBANK_ACCOUNT_ID, kind: 'trading', amount: zl(500) }),
  docking: null,
  wallet: false,
  missingEntry: true,
  mismatch: false,
  near: false,
  poolChanged: false,
  extra: [],
  orphans: [],
  entryGone: false,
  walletTyped: false
})
const lateReturn = (counterparty: string, until: string, days: number): AwaitedReturn => ({ tx: transactionSchema.parse({ ...base(), date: '2026-09-20', accountId: MBANK_ACCOUNT_ID, amount: -zl(249), counterparty }), amount: zl(249), until, state: 'late', days, refund: null })

describe('lista spraw z hierarchią (AP-16, W1)', () => {
  it('czerwone → żółte (termin minął albo nadchodzi) → reszta; w każdym poziomie najpierw terminy, potem dane', () => {
    const f = quiet()
    const list = matters(
      input({
        fleet: { ...f, loot: { month: '2026-10', amount: zl(1303.48) }, alarms: [{ kind: 'shields-below-min', level: 'red', date: TODAY, amount: zl(200) }] },
        imports: [{ id: MBANK_ACCOUNT_ID, name: 'mBank', last: null }],
        deliveries: [delivery('tx:A', '2026-10-20')],
        uncategorized: { count: 2, amount: zl(40), from: null },
        duplicates: 4,
        conflicts: 1
      })
    )
    expect(list.rows.map((r) => [r.level, r.kind])).toEqual([
      ['red', 'alarm'],
      ['yellow', 'dock'],
      ['yellow', 'loot'],
      ['yellow', 'folder'],
      ['info', 'import'],
      ['info', 'uncategorized'],
      ['info', 'duplicates']
    ])
    // A warning of the budget's state has nothing to do in it: it is not counted.
    expect(list.count).toBe(6)
  })

  it(`na karcie Pulpitu najwyżej ${CARD_ROWS} wierszy – nadmiar żółtych za „Pokaż wszystkie”, czerwone nigdy`, () => {
    const yellow = Array.from({ length: 10 }, (_, i) => row(`y${i}`, 'yellow'))
    const v = cardOf({ rows: yellow, info: [] }, CARD_ROWS)
    expect(v.rows.map((r) => r.key)).toEqual(['y0', 'y1', 'y2', 'y3', 'y4', 'y5', 'y6', 'y7'])
    expect(v.more).toBe(true)
    const red = Array.from({ length: 10 }, (_, i) => row(`r${i}`, 'red'))
    const w = cardOf({ rows: [...red, ...yellow], info: [] }, CARD_ROWS)
    expect(w.rows.map((r) => r.key)).toEqual(red.map((r) => r.key))
    expect(w.more).toBe(true)
  })

  it('sprawy starsze niż 30 dni są na liście i na karcie jak świeże (dostawa sprzed 8 miesięcy, zwrot)', () => {
    const list = matters(input({ deliveries: [delivery('tx:old', '2026-03-05'), delivery('tx:new', '2026-10-20')], returns: [lateReturn('STARY', '2026-10-04', 31), lateReturn('NOWY', '2026-10-05', 30)] }))
    expect(cardOf(list, CARD_ROWS).rows.map((r) => [r.kind, r.name, r.detail])).toEqual([
      ['dock', 'Wpływ z XTB', '05.03, do podziału, bez wpisu w ICTTJ'],
      ['dock', 'Wpływ z XTB', '20.10, do podziału, bez wpisu w ICTTJ'],
      ['returns', 'Zwrot: STARY', 'termin 04.10, 31 dni po terminie'],
      ['returns', 'Zwrot: NOWY', 'termin 05.10, 30 dni po terminie']
    ])
    expect(list.count).toBe(4)
  })

  it('jedna pozycja na sprawę: znak kategorii z przekroczoną kopertą to jej ostrzeżenie, podwójne pobranie osobno (MO sp. 2)', () => {
    const HEALTH = defaultCategoryId(5)
    const f = quiet()
    const signals: Anomaly[] = [
      { kind: 'category', key: 'category:health', txIds: [], date: TODAY, amount: zl(202.5), usual: zl(70), name: 'Zdrowie', categoryId: HEALTH },
      { kind: 'double', key: 'double:a:b', txIds: ['a', 'b'], date: '2026-11-02', amount: zl(60), usual: null, name: 'SKLEP' }
    ]
    const list = matters(input({ fleet: { ...f, alarms: [{ kind: 'envelope-over', level: 'yellow', date: TODAY, amount: zl(52.5), ref: HEALTH }] }, anomalies: signals }))
    // Within a level what can be answered comes before a warning.
    expect(list.rows.map((r) => [r.kind, r.ref])).toEqual([
      ['anomalies', 'double:a:b'],
      ['alarm', HEALTH]
    ])
    // Without the alarm the same signal has its own row.
    expect(matters(input({ anomalies: signals })).rows.map((r) => r.ref)).toEqual(['double:a:b', 'category:health'])
  })

  it('sygnał zakupu (marka) niesie kategorię zakupu – ten sam alarm koperty go zabiera', () => {
    const FUEL = defaultCategoryId(3)
    const tx = (date: string, v: number) => transactionSchema.parse({ ...base(), date, accountId: MBANK_ACCOUNT_ID, amount: -zl(v), counterparty: 'ORLEN', categoryId: FUEL })
    const history = [0, 1, 2, 3, 4, 5].map((i) => tx(`2026-0${4 + i}-10`, 100))
    const found = anomalies({ transactions: [...history, tx('2026-11-02', 400)], today: TODAY, categories: categoryIndex(createDefaultSettings(AT).settings.categories), orders: { impulseThreshold: 0 } })
    expect(found.find((a) => a.kind === 'brand')?.categoryId).toBe(FUEL)
  })

  it('osłony poniżej minimum – poważne naruszenie gry – na czerwono w odprawie (DW sp. 3)', () => {
    const s = createDefaultSettings(AT).settings
    const settings: Settings = { ...s, budget: { ...s.budget, start: '2026-10-01' }, orders: { ...s.orders, minShieldSalaries: 2 } }
    const fleet = computeFleet({
      settings,
      transactions: [],
      months: [monthPlanSchema.parse({ ...base(), month: '2026-10', salary: zl(3000), envelopes: { [defaultCategoryId(1)]: zl(3000) } })],
      balances: [balanceSchema.parse({ ...base(), date: '2026-10-01', accountId: MBANK_ACCOUNT_ID, kind: 'opening', amount: zl(5000) })],
      now: '2026-10-14T08:00:00.000Z'
    })
    const line = briefing({ fleet, containers: [], imports: [], label: () => '' }).find((i) => i.key.startsWith('alarm:shields-below-min'))
    expect(line?.level).toBe('red')
  })
})

describe('odsłuch – skrót odprawy (AP-16, T214)', () => {
  const list = (rows: Matter[]) => spokenMatters({ rows, info: [], count: rows.filter((r) => r.group === 'todo').length })

  it('energia, Daily Bias, najważniejsza sprawa i liczba pozostałych – nie każda pozycja', () => {
    const said = briefingSpeech({
      day: '4 listopada',
      daily: { energy: 4028 },
      bias: 'bearish',
      ...list([
        row('red', 'red', { group: 'warn', said: 'Koperta Auto ponad limit o 52,50 zł.' }),
        row('loot', 'yellow', { said: 'Nadwyżka z poprzedniego miesiąca: 1 303,48 zł – podział do 7. dnia.' }),
        row('import', 'info', { said: 'mBank: ostatni import 5 dni temu – zaimportuj nowy plik.' }),
        row('end', 'info', { said: 'Koniec stałej opłaty: Netflix.' })
      ]),
      hidden: false,
      mask: '•••'
    })
    expect(said).toBe('Podsumowanie dnia, 4 listopada. Na dziś: 40 złotych 28 groszy. Ocena dnia: trudny. Najważniejsze: Koperta Auto ponad limit o 52 złote 50 groszy. Do zrobienia jeszcze 3 sprawy.')
    expect(said).not.toContain('Nadwyżka')
  })

  it('ukryte kwoty: „kwota ukryta”, zdanie o energii zostaje (MO sp. 7); bez alarmów – „Bez ostrzeżeń.”', () => {
    const hidden = list([row('a', 'yellow', { group: 'warn', said: 'Przydział dnia przekroczony o ••• zł.' })])
    expect(briefingSpeech({ day: '4 listopada', daily: { energy: 4028 }, bias: null, ...hidden, hidden: true, mask: '•••' })).toBe(
      'Podsumowanie dnia, 4 listopada. Na dziś: kwota ukryta. Najważniejsze: Przydział dnia przekroczony o ukrytą kwotę.'
    )
    const calm = list([row('i', 'info')])
    expect(briefingSpeech({ day: '4 listopada', daily: { energy: -500 }, capReason: null, bias: 'neutral', ...calm, hidden: false, mask: '•••' })).toBe(
      'Podsumowanie dnia, 4 listopada. Na dziś przekroczone o 5 złotych. Ocena dnia: spokojny. Bez ostrzeżeń. Do zrobienia 1 sprawa.'
    )
  })

  it('kwoty tekstu jak kwota energii, bez strzałek', () => {
    expect(spokenText('Netflix: 43,00 zł → 49,00 zł, razem 1 234,56 zł', '•••')).toBe('Netflix: 43 złote na 49 złotych, razem 1234 złote 56 groszy')
  })
})
