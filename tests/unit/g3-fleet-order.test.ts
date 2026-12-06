/**
 * G3-4 (1.24.3, T658–T659) – the engine of the layers:
 * - E1-1 (T658): the layers never depend on the order of the containers' list. The window's list changes in a session (a
 *   container brought back by „Cofnij” or come from OneDrive goes to its end), a fresh opening reads the files by name –
 *   the engine and the month's plan take the containers by id, so the fee that takes first when the salary cannot fill
 *   every tank (T346) is the same before and after a restart.
 * - E1-3 (T659): fixed costs exactly at the load line are not above it – compared in whole numbers (grosze), never by the
 *   floating-point % (55 % of 4 000 zł was 55.00000000000001 %).
 */
import { describe, expect, it } from 'vitest'
import { cargoMass, computeFleet, layersSum, type FleetInput, type FleetState } from '@shared/calc/fleet'
import { monthAhead, simulateCargo } from '@shared/calc/plan'
import { createDefaultSettings } from '@shared/defaults'
import { balanceSchema, containerSchema, MBANK_ACCOUNT_ID, monthPlanSchema, SCHEMA_VERSION, transactionSchema, type Container, type Settings, type Transaction } from '@shared/schema'

const zl = (v: number) => Math.round(v * 100)
const AT = '2026-01-01T00:00:00.000Z'
let seq = 0
const nextId = () => `01K9G3E1000000000000${String(++seq).padStart(6, '0')}`
const base = () => ({ schemaVersion: SCHEMA_VERSION, id: nextId(), createdAt: AT, updatedAt: AT })
const tx = (date: string, amount: number, over: Partial<Transaction> = {}): Transaction =>
  transactionSchema.parse({ ...base(), date, accountId: MBANK_ACCOUNT_ID, amount, ...over })
const plan = (month: string, salary: number) => monthPlanSchema.parse({ ...base(), month, salary, envelopes: {} })
const opening = (date: string, amount: number) => balanceSchema.parse({ ...base(), date, accountId: MBANK_ACCOUNT_ID, kind: 'opening', amount })
/** A container with its id given – the order of the ids is the test's point. */
const fee = (id: string, name: string, amount: number, cycleMonths: number, dueMonth: string, dueDay: number, over: Partial<Container> = {}): Container =>
  containerSchema.parse({ schemaVersion: SCHEMA_VERSION, id, createdAt: AT, updatedAt: AT, name, amount, cycleMonths, dueMonth, dueDay, ...over })
function settingsWith(over: { budget?: Partial<Settings['budget']>; orders?: Partial<Settings['orders']> } = {}): Settings {
  const s = createDefaultSettings(AT).settings
  return { ...s, budget: { ...s.budget, ...over.budget }, orders: { ...s.orders, ...over.orders } }
}
/** Ids in their order (first < second < …): the containers' order in the engine. */
const ID = ['01K9G3E1C00000000000000001', '01K9G3E1C00000000000000002', '01K9G3E1C00000000000000003', '01K9G3E1C00000000000000004', '01K9G3E1C00000000000000005'] as const

function permutations<T>(xs: readonly T[]): T[][] {
  if (xs.length <= 1) return [[...xs]]
  return xs.flatMap((x, i) => permutations([...xs.slice(0, i), ...xs.slice(i + 1)]).map((rest) => [x, ...rest]))
}
const byId = (list: readonly Container[]) => [...list].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
const tanksOf = (f: FleetState) => Object.fromEntries(f.tanks.map((t) => [t.name, t.amount]))

describe('E1-1: warstwy nie zależą od kolejności listy kontenerów (T658)', () => {
  // The review's scenario (obszary/E1.md, E1-1): start 01.09.2026, 500 zł on the account, the salary 4 000 zł – paid in
  // part on 1 September (500 zł); two yearly fees with empty tanks: OC 1 240 zł due in January, the flat's insurance
  // 2 400 zł due in December; 10 000 zł in on 5 October, November's salary whole.
  // The records once (their ids too) – each run differs by the containers' list only.
  const records = {
    settings: settingsWith({ budget: { start: '2026-09-01' } as Partial<Settings['budget']> }),
    transactions: [tx('2026-10-05', zl(10000), { kind: 'income' })],
    balances: [opening('2026-09-01', zl(500))],
    months: [plan('2026-09', zl(4000))]
  }
  const input = (containers: readonly Container[], now: string): FleetInput => ({ ...records, now, containers })
  const SEPTEMBER = '2026-09-15T10:00:00.000Z'
  const NOVEMBER = '2026-11-15T10:00:00.000Z'

  it('próba z przeglądu: OC (wcześniejsze id) bierze pierwsze w obu kolejnościach listy – wrzesień i listopad', () => {
    const oc = fee(ID[0], 'OC', zl(1240), 12, '2027-01', 15)
    const flat = fee(ID[1], 'Mieszkanie', zl(2400), 12, '2026-12', 10)
    for (const now of [SEPTEMBER, NOVEMBER]) {
      const a = computeFleet(input([oc, flat], now))
      const b = computeFleet(input([flat, oc], now))
      expect(b).toEqual(a)
      expect(layersSum(b)).toBe(b.total)
    }
    // As a fresh opening counted it (the files by name = by id): 500 zł of September's salary – OC its whole 247,99 zł.
    expect(tanksOf(computeFleet(input([flat, oc], SEPTEMBER)))).toEqual({ OC: 24799, Mieszkanie: 25201 })
    const nov = computeFleet(input([flat, oc], NOVEMBER))
    expect({ energy: nov.energy, ...tanksOf(nov) }).toEqual({ energy: 259536, OC: 57864, Mieszkanie: 132600 })
    // The tanks listed by id too (Ładownia's panel „Zbiorniki”, the month's plan).
    expect(nov.tanks.map((t) => t.name)).toEqual(['OC', 'Mieszkanie'])
  })

  it('kolejność po id, nie po nazwie ani terminie: Mieszkanie z wcześniejszym id bierze pierwsze – w obu kolejnościach listy', () => {
    const flat = fee(ID[0], 'Mieszkanie', zl(2400), 12, '2026-12', 10)
    const oc = fee(ID[1], 'OC', zl(1240), 12, '2027-01', 15)
    for (const list of [[oc, flat], [flat, oc]]) {
      expect(tanksOf(computeFleet(input(list, SEPTEMBER)))).toEqual({ Mieszkanie: 50000, OC: 0 })
      const nov = computeFleet(input(list, NOVEMBER))
      expect({ energy: nov.energy, ...tanksOf(nov) }).toEqual({ energy: 263668, Mieszkanie: 145000, OC: 41332 })
    }
  })

  // Five fees of every kind (yearly, half-yearly, quarterly, a schedule of months – F23, a monthly one without a tank), a
  // salary paid in part from September to November (the shields short), a fee paid in December: each of the 120 orders of
  // the list gives the state the list by id gives – the layers, the tanks, the alarms, the log, month by month.
  const fees = [
    fee(ID[0], 'Ubezpieczenie domu', zl(1800), 12, '2027-03', 5),
    fee(ID[1], 'Przegląd auta', zl(900), 6, '2027-01', 20),
    fee(ID[2], 'Śmieci', zl(450), 3, '2026-12', 10, { counterparty: 'GMINA' }),
    fee(ID[3], 'Podatek od nieruchomości', zl(300), 12, '2026-11', 15, { schedule: [3, 5, 9, 11] }),
    fee(ID[4], 'Internet', zl(60), 1, '2026-09', 10)
  ]
  const manyRecords = {
    settings: settingsWith({ budget: { start: '2026-09-01' } as Partial<Settings['budget']> }),
    transactions: [
      tx('2026-10-06', zl(1500), { kind: 'income' }),
      tx('2026-11-03', zl(6000), { kind: 'income' }),
      tx('2026-12-10', -zl(450), { kind: 'expense', containerId: ID[2], counterparty: 'GMINA' }),
      tx('2027-01-08', zl(3000), { kind: 'income' })
    ],
    balances: [opening('2026-09-01', zl(400))],
    months: [plan('2026-09', zl(3000))]
  }
  const many = (containers: readonly Container[], now: string): FleetInput => ({ ...manyRecords, now, containers })

  it('każda ze 120 kolejności pięciu kontenerów – ten sam stan silnika co lista po id, od września do stycznia', () => {
    const orders = permutations(fees)
    let partial = 0
    for (const now of ['2026-09-15T10:00:00.000Z', '2026-10-15T10:00:00.000Z', '2026-11-20T10:00:00.000Z', '2026-12-15T10:00:00.000Z', '2027-01-20T10:00:00.000Z']) {
      const canonical = computeFleet(many(byId(fees), now))
      expect(layersSum(canonical)).toBe(canonical.total)
      if (canonical.alarms.some((a) => a.kind === 'salary-partial')) partial++
      for (const list of orders) expect(computeFleet(many(list, now)), `${now}: ${list.map((c) => c.name).join(', ')}`).toEqual(canonical)
    }
    // The scenario is the one the order matters in: the salary short of what the tanks want.
    expect(partial).toBeGreaterThan(0)
  })

  it('plan miesiąca naprzód (monthAhead, T346): pensja mniejsza niż odkładki – każda kolejność listy daje to samo', () => {
    const fleet = computeFleet(many(byId(fees), '2026-10-15T10:00:00.000Z'))
    const plans = [plan('2026-09', zl(3000)), plan('2026-11', zl(250))]
    const ahead = (containers: readonly Container[]) => {
      const a = monthAhead({ month: '2026-12', fleet, containers, plans, goals: [] })
      return { tanks: [...a.tanks.entries()], rates: [...a.rates.entries()] }
    }
    const canonical = ahead(byId(fees))
    // 250 zł for the tanks of December – less than they want.
    const taken = canonical.tanks.reduce((s, [, t]) => s + t.amount, 0)
    const wanted = canonical.tanks.reduce((s, [, t]) => s + t.want, 0)
    expect(taken).toBe(zl(250))
    expect(wanted).toBeGreaterThan(taken)
    for (const list of permutations(fees)) expect(ahead(list), list.map((c) => c.name).join(', ')).toEqual(canonical)
  })
})

describe('E1-3: stałe koszty równe linii zanurzenia nie są „ponad” (T659)', () => {
  const monthly = (id: string, name: string, amount: number) => fee(id, name, amount, 1, '2026-10', 10)

  it('próba z przeglądu: każda linia 1–100 % przy pensji 5 000 zł – koszty równo na linii nie są ponad, grosz więcej – są', () => {
    const salary = zl(5000)
    for (let limit = 1; limit <= 100; limit++) {
      const at = (salary * limit) / 100
      expect(cargoMass([monthly(ID[0], 'Czynsz', at)], '2026-10', salary, limit).over, `${limit}% – równo`).toBe(false)
      expect(cargoMass([monthly(ID[0], 'Czynsz', at + 1)], '2026-10', salary, limit).over, `${limit}% – grosz więcej`).toBe(true)
    }
    // 55 % – the line of the review's scenario; the % itself as before (only shown).
    expect(cargoMass([monthly(ID[0], 'Czynsz', zl(2750))], '2026-10', salary, 55)).toMatchObject({ monthly: zl(2750), limitPct: 55, over: false })
  })

  it('opłata roczna liczy się częścią miesięczną (2 200 zł / 12 = 183,33 zł): z czynszem równo 2 200 zł przy pensji 4 000 zł i linii 55 % – nie ponad', () => {
    // 2 200 zł = 2 016,67 zł of monthly fees + a yearly 2 200 zł (183,33 zł a month, rounded).
    const yearly = fee(ID[1], 'OC', zl(2200), 12, '2027-03', 5)
    const rent = monthly(ID[0], 'Czynsz', zl(2200) - Math.round(zl(2200) / 12))
    expect(cargoMass([rent, yearly], '2026-10', zl(4000), 55)).toMatchObject({ monthly: zl(2200), over: false })
  })

  // The review's scenario: Rozkazy → the load line 55 % (40 → 45 → 50 → 55), the salary 4 000 zł, fixed costs 2 200 zł a
  // month (rent 1 800 + internet 100 + phone 50 + gym 250).
  const fixed = [monthly(ID[0], 'Czynsz', zl(1800)), monthly(ID[1], 'Internet', zl(100)), monthly(ID[2], 'Telefon', zl(50))]
  const gym = monthly(ID[3], 'Karnet', zl(250))

  it('scenariusz z przeglądu w silniku: bez żółtego alarmu „ponad linią”; grosz więcej – alarm', () => {
    const run = (containers: readonly Container[]) =>
      computeFleet({
        now: '2026-10-15T10:00:00.000Z',
        settings: settingsWith({ budget: { start: '2026-09-01' } as Partial<Settings['budget']>, orders: { cargoLimitPct: 55 } }),
        transactions: [],
        balances: [opening('2026-09-01', zl(20000))],
        months: [plan('2026-09', zl(4000))],
        containers
      })
    const at = run([...fixed, gym])
    expect(at.cargo).toMatchObject({ monthly: zl(2200), limitPct: 55, over: false })
    expect(at.alarms.filter((a) => a.kind === 'cargo-over')).toEqual([])
    const above = run([...fixed, { ...gym, amount: zl(250) + 1 }])
    expect(above.cargo.over).toBe(true)
    expect(above.alarms.filter((a) => a.kind === 'cargo-over').map((a) => a.amount)).toEqual([zl(2200) + 1])
  })

  it('symulacja dodania kontenera (Ładownia): karnet doprowadza masę równo do linii – bez „Dodaj mimo przekroczenia…”', () => {
    const sim = (amount: number) =>
      simulateCargo({ shields: zl(12000), hull: zl(6000), costs: zl(3000), salary: zl(4000), limitPct: 55, month: '2026-10', containers: fixed }, { add: { amount, cycleMonths: 1 } })
    expect(sim(zl(250))).toMatchObject({ before: { monthly: zl(1950), over: false }, after: { monthly: zl(2200), over: false } })
    expect(sim(zl(250) + 1).after.over).toBe(true)
    // A new price (F9) and a dropped container compare the same way.
    const repriced = simulateCargo({ shields: 0, hull: 0, costs: null, salary: zl(4000), limitPct: 55, month: '2026-10', containers: [...fixed, gym] }, { amount: { id: gym.id, to: zl(250) } })
    expect(repriced.after).toMatchObject({ monthly: zl(2200), over: false })
  })
})
