import { describe, expect, it } from 'vitest'
import { anomalies, type Anomaly } from '@shared/calc/anomalies'
import { briefing, briefingSpeech } from '@shared/calc/briefing'
import { cargoDays, cargoStatuses, plannedDues } from '@shared/calc/cargoStatus'
import { deadContainers, priceChanges } from '@shared/calc/cargoWatch'
import { deliveries, pendingPairsOf, splitOf, withDocking } from '@shared/calc/dock'
import { computeFleet, type FleetInput, type FleetState } from '@shared/calc/fleet'
import { inboxItems, uncategorizedOf } from '@shared/calc/inbox'
import { CARD_ROWS, CARD_ROWS_PHONE, cardOf, matters, spokenMatters, topMatter, type Matter, type Matters, type MattersInput } from '@shared/calc/matters'
import { categoryIndex } from '@shared/calc/operations'
import { createDefaultSettings } from '@shared/defaults'
import type { IctjEntry } from '@shared/ictj'
import { dueNotices } from '@shared/notify'
import { DEFAULT_MACHINE_PREFS } from '@shared/machine'
import {
  balanceSchema,
  containerSchema,
  dockingSchema,
  goalSchema,
  MBANK_ACCOUNT_ID,
  monthPlanSchema,
  SCHEMA_VERSION,
  transactionSchema,
  XTB_WALLET_ACCOUNT_ID,
  type Container,
  type Docking,
  type Settings,
  type Transaction
} from '@shared/schema'

/**
 * W1 (k10): „Do zrobienia” is one list – Pulpit's card, the whole screen, the counter, the detached window, the reports and
 * the spoken briefing read `matters`. The day of the approved mock-ups: Wednesday 23 December 2026.
 */
const zl = (v: number) => Math.round(v * 100)
const TODAY = '2026-12-23'
const NOW = `${TODAY}T10:00:00+01:00`
const START = '2026-05-01'
let seq = 0
const nextId = () => `01KAK10MAT0000000000${String(++seq).padStart(6, '0')}`
const base = (createdAt = '2026-05-01T08:00:00.000Z') => ({ schemaVersion: SCHEMA_VERSION, id: nextId(), createdAt, updatedAt: createdAt })
const money = (g: number) => `${(g / 100).toFixed(2).replace('.', ',')} zł`

// The default categories' main ones: food and personal are daily envelopes, home and the car planned ones.
const settings0 = createDefaultSettings('2026-05-01T08:00:00.000Z').settings
const main = (name: string) => settings0.categories.find((c) => !c.parentId && c.name === name)!.id
const DAILY = settings0.categories.filter((c) => !c.parentId && c.envelope === 'daily').map((c) => c.id)
const PLANNED = settings0.categories.filter((c) => !c.parentId && c.envelope === 'planned').map((c) => c.id)
const TATA = `01KMEM${'0'.repeat(19)}1`

const fee = (name: string, amount: number, dueDay: number, over: Partial<Container> = {}): Container =>
  containerSchema.parse({ ...base(), name, amount: zl(amount), dueMonth: '2026-05', dueDay, accountId: MBANK_ACCOUNT_ID, ...over })
const op = (date: string, amount: number, over: Partial<Transaction> = {}): Transaction =>
  transactionSchema.parse({ ...base(`${date}T09:00:00.000Z`), date, accountId: MBANK_ACCOUNT_ID, kind: 'expense', amount: zl(amount), ...over })
const paid = (c: Container, last: string) =>
  ['2026-05', '2026-06', '2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12'].filter((m) => m <= last).map((m) => op(`${m}-${String(c.dueDay).padStart(2, '0')}`, -c.amount / 100, { containerId: c.id }))
const entry = (date: string, amount: number, over: Partial<IctjEntry> = {}): IctjEntry => ({ id: nextId(), kind: 'withdrawal', date, amount: zl(amount), pool: 'current', note: '', updatedAt: null, ...over })
const xtb = (date: string, amount: number, over: Partial<Transaction> = {}) => op(date, amount, { kind: 'trading', counterparty: 'XTB S.A.', ...over })

interface World {
  containers?: Container[]
  transactions?: Transaction[]
  entries?: IctjEntry[]
  dockings?: Docking[]
  goals?: FleetInput['goals']
  settings?: (s: Settings) => Settings
  /** The month's envelopes (zł). */
  envelopes?: Record<string, number>
  opening?: number
  over?: Partial<MattersInput>
  anomalies?: readonly Anomaly[]
  today?: string
}

/** The list of a budget: the engine, the fees' state, the deliveries – all as the window counts them. */
function listOf(w: World = {}): { m: Matters; o: MattersInput; fleet: FleetState; input: FleetInput } {
  const today = w.today ?? TODAY
  const s0: Settings = { ...settings0, budget: { ...settings0.budget, start: START }, household: { ...settings0.household, members: [{ id: TATA, name: 'Tata' }] as never } }
  const settings = w.settings ? w.settings(s0) : s0
  // A salary's worth of income every month: no warning of a salary above it.
  const income = ['2026-05', '2026-06', '2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12'].map((m) => op(`${m}-01`, 7200, { kind: 'income', counterparty: 'PRACODAWCA' }))
  const transactions = [...income, ...(w.transactions ?? [])]
  const containers = w.containers ?? []
  const list = deliveries({ entries: w.entries ?? [], transactions, dockings: w.dockings ?? [], start: START, today, skipped: [], ictjOn: true, coveredTo: null })
  const input: FleetInput = {
    settings,
    balances: [
      balanceSchema.parse({ ...base(), date: START, accountId: MBANK_ACCOUNT_ID, kind: 'opening', amount: zl(w.opening ?? 60000) }),
      balanceSchema.parse({ ...base(), date: START, accountId: XTB_WALLET_ACCOUNT_ID, kind: 'opening', amount: zl(1442) })
    ],
    months: [monthPlanSchema.parse({ ...base(), month: '2026-05', salary: zl(6000), envelopes: Object.fromEntries(Object.entries(w.envelopes ?? { [DAILY[0]!]: 3100 }).map(([k, v]) => [k, zl(v)])) })],
    transactions,
    containers,
    goals: w.goals ?? [],
    dockings: w.dockings ?? [],
    pendingPairs: pendingPairsOf(list),
    now: `${today}T10:00:00+01:00`
  }
  const fleet = computeFleet(input)
  const cargoInput = { containers, transactions, today, coveredTo: {}, start: fleet.start }
  const cargo = cargoStatuses(cargoInput)
  const cats = categoryIndex(settings.categories)
  const o: MattersInput = {
    fleet,
    containers,
    imports: [],
    confirmations: [],
    label: (id) => settings.categories.find((c) => c.id === id)?.name ?? containers.find((c) => c.id === id)?.name ?? '',
    money,
    deliveries: list,
    members: settings.household.members,
    cargo,
    payDays: cargoDays(cargoInput),
    planned: plannedDues(cargoInput),
    watch: { prices: priceChanges({ containers, transactions, today }), dead: deadContainers({ containers, transactions, today, coveredTo: {} }), fresh: [] },
    anomalies: w.anomalies ?? anomalies({ transactions, today, categories: cats, orders: settings.orders, containerIds: new Set(containers.map((c) => c.id)) }),
    started: true,
    conflicts: 0,
    problems: 0,
    uncategorized: { count: 0, amount: 0, from: START },
    duplicates: 0,
    accountName: (id) => (id === XTB_WALLET_ACCOUNT_ID ? 'Portfel XTB' : 'mBank'),
    transactions,
    accountOf: (id) => transactions.find((t) => t.id === id)?.accountId,
    ...w.over
  }
  return { m: matters(o), o, fleet, input }
}
const m2 = (input: FleetInput) => computeFleet(input)
const words = (m: Matter) => [m.name, m.amount == null ? null : m.amount / 100, m.detail]
const kinds = (m: Matters) => m.rows.map((r) => r.kind)

/** The budget of the mock-ups (W1, A1–A2). */
function mockup(over: Partial<MattersInput> = {}) {
  const phone = fee('Telefon', 45, 15)
  const rent = fee('Czynsz', 1450, 5)
  const net = fee('Internet', 79, 12)
  const power = fee('Prąd', 180, 20)
  const car = fee('Przegląd auta', 350, 4, { cycleMonths: 12, dueMonth: '2027-01' })
  const shopping = ['2026-12-01', '2026-12-04', '2026-12-08', '2026-12-10', '2026-12-14', '2026-12-18'].map((d, n) => op(d, -(80 + n), { counterparty: `SKLEP ${n}` }))
  const transactions = [
    ...paid(phone, '2026-10'),
    ...paid(rent, '2026-11'),
    ...paid(net, '2026-11'),
    ...paid(power, '2026-11'),
    ...shopping,
    op('2026-11-21', -480, { counterparty: 'IKEA', refundable: true, memberId: TATA, categoryId: PLANNED[0]! }),
    xtb('2026-12-22', 2500)
  ]
  return listOf({
    containers: [phone, rent, net, power, car],
    transactions,
    anomalies: [],
    over: {
      imports: [{ id: MBANK_ACCOUNT_ID, name: 'mBank', last: null }],
      confirmations: [
        { accountId: MBANK_ACCOUNT_ID, name: 'mBank', last: null },
        { accountId: XTB_WALLET_ACCOUNT_ID, name: 'Portfel XTB', last: null }
      ],
      uncategorized: uncategorizedOf(transactions, START),
      ...over
    }
  })
}

describe('W1: jedna lista, dane z makiety (23.12.2026)', () => {
  it('10 spraw bez powtórzeń, w kolejności i słowach z makiety; zapowiedź niżej i poza licznikiem', () => {
    const { m } = mockup()
    expect(m.rows.map(words)).toEqual([
      ['Telefon', 90, '2 terminy bez płatności (lis i gru)'],
      ['Czynsz', 1450, 'termin minął 05.12'],
      ['Internet', 79, 'termin minął 12.12'],
      ['Prąd', 180, 'termin minął 20.12'],
      ['Wpływ z XTB', 2500, '22.12, do podziału, bez wpisu w ICTTJ'],
      ['mBank', null, 'jeszcze bez importu z banku'],
      ['mBank', null, 'potwierdź saldo z bankiem'],
      ['Portfel XTB', null, 'potwierdź saldo z bankiem'],
      ['6 wydatków bez kategorii', 495, 'od 01.05.2026'],
      ['Tata', 480, 'do oddania, zakup z 21.11 (32 dni)']
    ])
    expect(m.rows.map((r) => r.level)).toEqual(['yellow', 'yellow', 'yellow', 'yellow', 'yellow', 'info', 'info', 'info', 'info', 'info'])
    expect(m.count).toBe(10)
    expect(m.info.map(words)).toEqual([['Przegląd auta za 12 dni', 350, expect.stringMatching(/^w odkładce /)]])
  })

  it('licznik to dokładnie wiersze do zrobienia; każdy klucz jest jeden', () => {
    const { m } = mockup()
    expect(m.count).toBe(m.rows.filter((r) => r.group === 'todo').length)
    const keys = [...m.rows, ...m.info].map((r) => r.key)
    expect(new Set(keys).size).toBe(keys.length)
  })

  it('karta na Pulpicie: 8 pierwszych na komputerze, 5 na telefonie, reszta za „Pokaż wszystkie”', () => {
    const { m } = mockup()
    expect(cardOf(m, CARD_ROWS).rows.map((r) => r.name)).toEqual(['Telefon', 'Czynsz', 'Internet', 'Prąd', 'Wpływ z XTB', 'mBank', 'mBank', 'Portfel XTB'])
    expect(cardOf(m, CARD_ROWS)).toMatchObject({ info: [], more: true })
    expect(cardOf(m, CARD_ROWS_PHONE).rows.map((r) => r.name)).toEqual(['Telefon', 'Czynsz', 'Internet', 'Prąd', 'Wpływ z XTB'])
  })

  it('zapowiedzi zajmują wolne miejsca karty; ta za 3 dni zostaje zawsze', () => {
    const row = (key: string, over: Partial<Matter> = {}): Matter => ({ key, kind: 'fees', group: 'todo', level: 'yellow', name: key, amount: null, detail: '', also: [], said: key, ...over })
    const info = [row('i1', { group: 'info', level: 'yellow' }), row('i2', { group: 'info', level: 'info' }), row('i3', { group: 'info', level: 'info' })]
    const few = cardOf({ rows: [row('a')], info }, 3)
    expect([few.rows.length, few.info.map((r) => r.key), few.more]).toEqual([1, ['i1', 'i2'], true])
    const full = cardOf({ rows: ['a', 'b', 'c', 'd'].map((k) => row(k)), info }, 3)
    expect([full.rows.length, full.info.map((r) => r.key), full.more]).toEqual([3, ['i1'], true])
    // A red row is never folded away.
    expect(cardOf({ rows: ['a', 'b', 'c', 'd'].map((k) => row(k, { level: 'red' })), info: [] }, 3)).toMatchObject({ rows: { length: 4 }, more: false })
  })

  it('odsłuch: najważniejsza sprawa i ile jeszcze – tyle, ile mówi licznik', () => {
    const { m } = mockup()
    const { top, more } = spokenMatters(m)
    expect(topMatter(m)?.name).toBe('Telefon')
    expect(more).toBe(9)
    const text = briefingSpeech({ day: '23 grudnia', daily: { energy: zl(94.83) }, bias: 'bullish', top, more, hidden: false, mask: '•••' })
    expect(text).toContain('Najważniejsze: Telefon: 2 terminy bez płatności (lis–gru), razem 90 złotych.')
    expect(text).toContain('Do zrobienia jeszcze 9 spraw.')
  })

  it('ukryte kwoty: żaden wiersz nie zdradza kwoty w słowach', () => {
    const { m } = mockup({ money: () => '••• zł' })
    for (const r of [...m.rows, ...m.info]) for (const text of [r.name, r.detail, r.said, ...r.also]) expect(text).not.toMatch(/\d,\d\d/)
  })

  it('przed kreatorem startu budżetu dane zgłaszają tylko swój folder (AP-25)', () => {
    const { m } = listOf({ transactions: [op('2026-12-01', -80)], over: { started: false, conflicts: 2, uncategorized: { count: 1, amount: zl(80), from: START } } })
    expect(m.rows.filter((r) => r.group === 'todo').map(words)).toEqual([['2 konflikty kopii', null, 'folder danych, do rozstrzygnięcia w Synchronizacji']])
  })

  it('silnik działa, a kreatora nie było (AP-25): zostaje wszystko, co Pulpit mówił dotąd – także zaległa opłata i dług po 30 dniach', () => {
    const rent = fee('Czynsz', 1450, 5)
    const again = op('2026-12-19', -20, { kind: 'correction' })
    const world = (started: boolean) =>
      listOf({
        containers: [rent],
        transactions: [...paid(rent, '2026-11'), again, op('2026-11-21', -480, { refundable: true, memberId: TATA }), xtb('2026-12-22', 2500)],
        anomalies: [],
        over: { started, duplicates: 2, corrections: [{ later: again, earlier: again }] }
      }).m
    expect(world(false).rows.map((r) => r.kind)).toEqual(['fees', 'dock', 'correction', 'refunds'])
    expect(world(false).count).toBe(4)
    // From the wizard on the data's own reports join them.
    expect(world(true).rows.map((r) => r.kind)).toEqual(['fees', 'dock', 'corrections', 'duplicates', 'refunds'])
  })

  it('telefon bez folderu ICTTJ: podział jest pod „Do wiadomości” z „na komputerze”, bez przycisku i bez licznika', () => {
    const { m, o } = mockup({ conflicts: 1 })
    const phone = matters({ ...o, elsewhere: new Set(['folder', 'dock', 'firewall']) })
    expect(phone.rows.some((r) => r.kind === 'dock' || r.kind === 'folder')).toBe(false)
    expect(phone.count).toBe(m.count - 2)
    expect(phone.info.map((r) => [r.kind, r.detail])).toEqual([
      ['dock', '22.12, do podziału, bez wpisu w ICTTJ, na komputerze'],
      ['folder', 'folder danych, do rozstrzygnięcia w Synchronizacji, na komputerze'],
      ['asteroid', expect.any(String)]
    ])
    // These two lead nowhere from the phone; the fee in 12 days does.
    expect(phone.info.map((r) => !!r.elsewhere)).toEqual([true, true, false])
    // Still said on Pulpit, however few places it has.
    expect(cardOf(phone, CARD_ROWS_PHONE).info.map((r) => r.kind)).toEqual(['dock', 'folder'])
  })

  it('miejsce na kartę „Nowy miesiąc” (k12): ukryte klucze znikają z listy i z licznika', () => {
    const { m, o } = mockup()
    const dock = m.rows.find((r) => r.kind === 'dock')!
    const without = matters({ ...o, hidden: new Set([dock.key]) })
    expect(without.rows.some((r) => r.kind === 'dock')).toBe(false)
    expect(without.count).toBe(m.count - 1)
  })
})

describe('Usterka: ta sama opłata zgłoszona dwa razy, jako zaległa i jako „anulowana?”', () => {
  const phone = fee('Telefon', 45, 15)
  const world = () => listOf({ containers: [phone], transactions: paid(phone, '2026-10'), anomalies: [] })

  it('jeden wiersz z kwotą obu terminów i odpowiedziami obu pytań', () => {
    const { m, o } = world()
    expect(o.watch!.dead.map((d) => d.name)).toEqual(['Telefon'])
    expect(m.rows.map((r) => [r.kind, r.name, r.quiet, r.due, r.pay?.today?.length])).toEqual([['fees', 'Telefon', true, '2026-11-15', 2]])
    expect(m.count).toBe(1)
  })

  it('powiadomienia i raport danych też pytają raz', () => {
    const { o } = world()
    expect(briefing(o).filter((i) => i.kind === 'dead')).toEqual([])
    expect(
      inboxItems({ today: TODAY, started: true, deliveries: [], conflicts: 0, problems: 0, uncategorized: o.uncategorized, duplicates: 0, members: [], memberName: () => '', loot: { month: null, amount: 0 }, fees: o.cargo, cargo: { prices: [], dead: o.watch!.dead, containers: o.containers } }).map((i) => i.key)
    ).toEqual([`fees:${phone.id}`])
    const texts = dueNotices({ ...o, money, prefs: DEFAULT_MACHINE_PREFS.notify, quietHours: { from: '23:00', to: '05:00' }, time: '10:00', opened: false, briefingShown: true }).map((n) => n.body)
    expect(texts.some((t) => t.includes('Telefon'))).toBe(true)
    expect(texts.join(' ')).not.toContain('Zrezygnować')
  })

  it('opłata cicha bez terminu po terminie pyta dalej w swoim wierszu', () => {
    const { o } = world()
    const m = matters({ ...o, cargo: [] })
    expect(m.rows.map((r) => [r.kind, r.name, r.detail])).toEqual([['cargo', 'Telefon', 'brak płatności od 15.10, anulowana?']])
  })
})

/** High costs and little money: the shields and the hull are below their targets – the goals wait, a top-up of XTB breaks the rule. */
const costly = ['2026-05', '2026-06', '2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12'].map((m) => op(`${m}-10`, -7000, { counterparty: 'REMONT' }))

describe('A2: podział wpływu z XTB przyciskiem, gdy para jest pewna', () => {
  const goal = goalSchema.parse({ ...base('2026-04-01T08:00:00.000Z'), name: 'Wakacje', target: zl(5000), priority: 1 })

  it('wpis w ICTTJ i wpływ w mBanku tej samej kwoty: kwoty podziału z silnika w wierszu', () => {
    const { m, fleet } = listOf({ opening: 8000, transactions: [...costly, xtb('2026-12-22', 2500)], entries: [entry('2026-12-21', 2500, { pool: 'goals' })], goals: [goal], anomalies: [] })
    const row = m.rows.find((r) => r.kind === 'dock')!
    expect(row.split).toBeDefined()
    const moves = fleet.log.find((e) => e.pending)!.moves
    expect(row.split!.goals).toEqual(moves.goals)
    expect(row.split!.shields + row.split!.hull + row.split!.taxHold + Object.values(row.split!.goals).reduce((a, b) => a + b, 0)).toBe(zl(2500))
    expect(row.detail).toBe('22.12: 2500,00 zł na Wakacje')
  })

  it.each([
    ['bez wpisu w ICTTJ', [xtb('2026-12-22', 2500)], []],
    ['inna kwota w banku', [xtb('2026-12-22', 2496)], [entry('2026-12-21', 2500)]],
    ['wpłata na Portfel XTB', [], [entry('2026-12-10', 2500)]],
    ['wpis ręczny na Portfelu XTB', [op('2026-12-22', 2500, { kind: 'income', accountId: XTB_WALLET_ACCOUNT_ID, counterparty: 'XTB' })], [entry('2026-12-22', 2500)]],
    ['wpływ z konta tradingowego na Portfel XTB', [xtb('2026-12-22', 2500, { accountId: XTB_WALLET_ACCOUNT_ID })], [entry('2026-12-22', 2500)]]
  ])('%s: pytanie zostaje w oknie', (_what, transactions, entries) => {
    const { m } = listOf({ transactions, entries, anomalies: [] })
    const row = m.rows.find((r) => r.kind === 'dock')
    expect(row).toBeDefined()
    expect(row!.split).toBeUndefined()
  })

  it('kwoty z wiersza to dokładnie to, co zapisze „Podziel” (dokowanie bez własnego podziału)', () => {
    const inflow = xtb('2026-12-22', 2500)
    const withdrawal = entry('2026-12-21', 2500, { pool: 'goals' })
    const { m, input } = listOf({ opening: 8000, transactions: [...costly, inflow], entries: [withdrawal], goals: [goal], anomalies: [] })
    const docking = dockingSchema.parse({ ...base(NOW), date: TODAY, transactionId: inflow.id, ictjEntryId: withdrawal.id, pool: 'goals', entryDate: withdrawal.date, split: null, countedFrom: inflow.createdAt })
    const after = withDocking(input, inflow, docking)
    expect(splitOf(after.log.find((e) => e.txId === inflow.id)!.moves, inflow.amount)).toEqual(m.rows.find((r) => r.kind === 'dock')!.split)
    expect([after.shields.amount, after.hull.amount, after.total]).toEqual([m2(input).shields.amount, m2(input).hull.amount, m2(input).total])
  })

  it('wpływ podzielony już kiedyś bez wpisu: okno (nowy wpis może zmienić podział)', () => {
    const inflow = xtb('2026-12-22', 2500)
    const docked = dockingSchema.parse({ ...base(NOW), date: '2026-12-22', transactionId: inflow.id, ictjEntryId: null, pool: null, split: null })
    const { m } = listOf({ transactions: [inflow], entries: [entry('2026-12-22', 2500)], dockings: [docked], anomalies: [] })
    expect(m.rows.filter((r) => r.kind === 'dock').map((r) => r.split)).toEqual([undefined])
  })

  it('dopłata do XTB zawsze w oknie', () => {
    const { m } = listOf({ transactions: [xtb('2026-12-22', -500)], entries: [entry('2026-12-22', 500, { kind: 'return' })], anomalies: [] })
    expect(m.rows.filter((r) => r.kind === 'dock').map((r) => [r.name, r.split])).toEqual([['Dopłata do XTB', undefined]])
  })
})

describe('P6 „bez-korekt”: mniej pytań', () => {
  const shop = (id: string, amount: number, usual: number, over: Partial<Anomaly> = {}): Anomaly => ({ kind: 'category', key: `category:${id}:2026-12`, txIds: [], date: TODAY, amount: zl(amount), usual: zl(usual), name: 'Kategoria', categoryId: id, ...over })
  const daily = DAILY[1] ?? DAILY[0]!
  const planned = PLANNED[0]!

  it('dług domownika dopiero po 30 dniach', () => {
    const purchase = (date: string) => listOf({ transactions: [op(date, -480, { refundable: true, memberId: TATA, categoryId: planned })], anomalies: [] }).m
    expect(purchase('2026-11-23').rows).toEqual([])
    expect(purchase('2026-11-22').rows.map((r) => [r.kind, r.name, r.amount])).toEqual([['refunds', 'Tata', zl(480)]])
  })

  it('kategoria mieszcząca się w kopercie nie jest zgłaszana', () => {
    const { m } = listOf({ envelopes: { [DAILY[0]!]: 3100, [daily]: 350 }, transactions: [op('2026-12-10', -240.8, { categoryId: daily })], anomalies: [shop(daily, 240.8, 60)] })
    expect(kinds(m)).toEqual([])
  })

  it('koperta codzienna ponad limit: raz, bo nie ma własnego ostrzeżenia', () => {
    const { m } = listOf({ envelopes: { [DAILY[0]!]: 3100, [daily]: 250 }, transactions: [op('2026-12-10', -312.9, { categoryId: daily })], anomalies: [shop(daily, 312.9, 60)] })
    expect(m.rows.map((r) => [r.kind, r.group, r.signals])).toEqual([['anomalies', 'todo', [`category:${daily}:2026-12`]]])
  })

  it('koperta planowa ponad limit: tylko jej ostrzeżenie', () => {
    const { m } = listOf({ envelopes: { [DAILY[0]!]: 3100, [planned]: 250 }, transactions: [op('2026-12-10', -380, { categoryId: planned })], anomalies: [shop(planned, 380, 60)] })
    expect(m.rows.map((r) => [r.kind, r.alarm, r.group])).toEqual([['alarm', 'envelope-over', 'warn']])
    expect(m.count).toBe(0)
  })

  it('duży zakup to jedno zgłoszenie: znak kategorii idzie z nim i jedna odpowiedź zamyka oba', () => {
    const bike: Anomaly = { kind: 'new', key: 'new:bike', txIds: ['bike'], date: '2026-12-18', amount: zl(420), usual: null, name: 'SALON ROWEROWY', categoryId: daily }
    const { m } = listOf({ anomalies: [bike, shop(daily, 482, 60, { name: 'Rozrywka' })] })
    expect(m.rows.map((r) => [r.name, r.signals, r.also.length])).toEqual([['SALON ROWEROWY', ['new:bike', `category:${daily}:2026-12`], 1]])
  })

  it('kategoria droga i bez tego zakupu ma własny wiersz', () => {
    const bike: Anomaly = { kind: 'new', key: 'new:bike', txIds: ['bike'], date: '2026-12-18', amount: zl(100), usual: null, name: 'SALON', categoryId: daily }
    const { m } = listOf({ anomalies: [bike, shop(daily, 482, 60)] })
    expect(m.rows).toHaveLength(2)
  })

  it('nietypowy wydatek znika z listy po 14 dniach razem ze znakiem swojej kategorii; podwójne pobranie zostaje', () => {
    const at = (date: string, kind: Anomaly['kind'] = 'new'): Anomaly => ({ kind, key: `${kind}:x`, txIds: kind === 'double' ? ['x', 'y'] : ['x'], date, amount: zl(420), usual: null, name: 'SALON', categoryId: daily })
    expect(listOf({ anomalies: [at('2026-12-09')] }).m.rows).toHaveLength(1)
    expect(listOf({ anomalies: [at('2026-12-08')] }).m.rows).toHaveLength(0)
    expect(listOf({ anomalies: [at('2026-12-08'), shop(daily, 482, 60)] }).m.rows).toHaveLength(0)
    expect(listOf({ anomalies: [at('2026-11-20', 'double')] }).m.rows.map((r) => [r.kind, r.level])).toEqual([['anomalies', 'yellow']])
  })

  it('zakup z podwójnego pobrania nie ma drugiego wiersza', () => {
    const twice: Anomaly = { kind: 'double', key: 'double:a:b', txIds: ['a', 'b'], date: '2026-12-20', amount: zl(1299), usual: null, name: 'MEDIA EXPERT' }
    const first: Anomaly = { kind: 'new', key: 'new:a', txIds: ['a'], date: '2026-12-20', amount: zl(1299), usual: null, name: 'MEDIA EXPERT' }
    expect(listOf({ anomalies: [twice, first] }).m.rows.map((r) => r.signals)).toEqual([['double:a:b', 'new:a']])
  })

  it('korekta salda pyta zawsze, nawet na 1 zł', () => {
    const { m } = listOf({ transactions: [op('2026-12-20', -1, { kind: 'correction' })], anomalies: [] })
    expect(m.rows.map((r) => [r.kind, r.group, ...words(r)])).toEqual([['correction', 'todo', 'Korekta salda', -1, 'mBank, 20.12, do wyjaśnienia']])
  })
})

describe('Każda sprawa raz: ostrzeżenie i pytanie o to samo', () => {
  it('przekroczona koperta: skąd pokryć i co to zmieni na dziś; nie wchodzi do licznika', () => {
    const [dom, auto] = [PLANNED[0]!, PLANNED[1]!]
    const { m, o } = listOf({ envelopes: { [DAILY[0]!]: 3100, [dom]: 250, [auto]: 400 }, transactions: [op('2026-12-10', -380, { categoryId: dom })], anomalies: [] })
    const [row] = m.rows
    expect(row).toMatchObject({ kind: 'alarm', alarm: 'envelope-over', group: 'warn', name: `Koperta ${o.label(dom)} ponad limit o 130,00 zł`, amount: null, cover: { to: dom, from: auto, amount: zl(130), fromName: o.label(auto) } })
    expect(row!.detail).toMatch(/^Na dziś bez zmian: /)
    expect(m.count).toBe(0)
  })

  it('zapas za mały: mówi, ile pokryje; bez zapasu – bez propozycji', () => {
    const [dom, auto] = [PLANNED[0]!, PLANNED[1]!]
    const over = [op('2026-12-10', -380, { categoryId: dom })]
    const small = listOf({ envelopes: { [dom]: 250, [auto]: 50 }, transactions: over, anomalies: [] }).m.rows.find((r) => r.alarm === 'envelope-over')!
    expect(small.cover!.amount).toBe(zl(50))
    expect(small.detail).toMatch(/^zapas .+ pokryje 50,00 zł/)
    const none = listOf({ envelopes: { [dom]: 250 }, transactions: over, anomalies: [] }).m.rows.find((r) => r.alarm === 'envelope-over')!
    expect([none.cover, none.detail]).toEqual([undefined, 'żadna koperta nie ma zapasu w tym miesiącu'])
  })

  it('dopłata do XTB wbrew regule czeka na potwierdzenie: jeden czerwony wiersz, po potwierdzeniu samo ostrzeżenie', () => {
    const top = xtb('2026-12-20', -500)
    const world = (topUps: MattersInput['topUps']) => listOf({ opening: 8000, transactions: [...costly, top], anomalies: [], over: { topUps, deliveries: [] } })
    const waiting = world([{ txId: top.id, date: top.date, amount: zl(500) }])
    expect(waiting.fleet.alarms.some((a) => a.kind === 'firewall')).toBe(true)
    expect(waiting.m.rows.filter((r) => r.kind === 'firewall' || r.alarm === 'firewall').map((r) => [r.kind, r.level, r.group])).toEqual([['firewall', 'red', 'todo']])
    expect(world([]).m.rows.filter((r) => r.alarm === 'firewall').map((r) => [r.kind, r.group])).toEqual([['alarm', 'warn']])
  })

  it('powtórzona korekta salda: jeden wiersz, a „Wyjaśniona” odpowiada na oba pytania', () => {
    const a = op('2026-12-19', -20, { kind: 'correction' })
    const b = op('2026-12-19', -20, { kind: 'correction' })
    const { m } = listOf({ transactions: [a, b], anomalies: [], over: { corrections: [{ later: b, earlier: a }] } })
    expect(m.rows.map((r) => [r.kind, r.ref, !!r.explains])).toEqual([
      ['correction', a.id, false],
      ['corrections', b.id, true]
    ])
  })

  it('dług domownika mówi dalej, przez kogo idą pieniądze (D81) – pod wierszem i w całym zdaniu', () => {
    const MAMA = `01KMEM${'0'.repeat(19)}2`
    const debt = [op('2026-11-21', -480, { refundable: true, memberId: TATA, categoryId: PLANNED[0]! })]
    const through = listOf({ settings: (s) => ({ ...s, household: { ...s.household, members: [{ id: TATA, name: 'Tata', via: MAMA }, { id: MAMA, name: 'Mama' }] as never } }), transactions: debt, anomalies: [] })
    expect(through.m.rows.map((r) => [...words(r), r.also])).toEqual([['Tata', 480, 'do oddania, zakup z 21.11 (32 dni)', ['przekazuje przez: Mama']]])
    expect(through.m.rows[0]!.said).toBe('Tata: do oddania 480,00 zł – najstarszy zakup z 21.11 (32 dni) – przekazuje przez: Mama.')
    // Straight from them: no line of its own.
    expect(listOf({ transactions: debt, anomalies: [] }).m.rows[0]!.also).toEqual([])
  })

  it('kilka możliwych duplikatów: wiersz na parę z obiema operacjami; więcej niż 3 – jeden wiersz', () => {
    const pair = (n: number) => ({ key: `k${n}`, operations: [{ name: 'Lidl', amount: -zl(156.7), date: '2026-12-18', bank: false }, { name: 'LIDL WARSZAWA', amount: -zl(156.7), date: '2026-12-18', bank: true }] })
    const one = listOf({ over: { duplicates: 1, pairs: [pair(1)] } }).m
    expect(one.rows.map((r) => [r.name, r.amount, r.detail, r.also])).toEqual([['Możliwy duplikat: Lidl', zl(156.7), '18.12, wpis ręczny', ['LIDL WARSZAWA 156,70 zł, 18.12, z banku']]])
    // A pair the panel does not tick itself (another decision in a copy, two accounts): looked at there, not merged here.
    const doubt = listOf({ over: { duplicates: 1, pairs: [{ ...pair(1), check: true }] } }).m
    expect([one.rows[0]!.check, doubt.rows[0]!.check]).toEqual([undefined, true])
    const many = listOf({ over: { duplicates: 4, pairs: [1, 2, 3, 4].map(pair) } }).m
    expect(many.rows.map((r) => [r.key, r.name])).toEqual([['duplicates', '4 możliwe duplikaty']])
    expect(many.count).toBe(1)
  })
})
