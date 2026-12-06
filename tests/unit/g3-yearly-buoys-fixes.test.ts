/**
 * G3 (1.24.3) – E3-2 of the review after 1.24.0 (D112 Q4; T652, T653): the rule T497 („a yearly buoy is in the 12-month
 * average of the costs already”) skipped every yearly buoy once the history's average had 12 months – a buoy of money in
 * too (a bonus: the income is the work's median, a bonus once a year is never in it) and a new buoy of money out never
 * paid (not in the average either). Now:
 * - T652: a yearly buoy of money out is left out of the months spending the 12-month average only when one of its days
 *   was paid in the months that average reads – an operation made from the day („Wykonaj teraz”) or the bank's matched to
 *   it (±3 days, as the Radar closes it), a cost the average holds (`costOf`); a day ticked off without an operation, a
 *   payment before those months or one not a cost (to be refunded) is no such payment. A buoy of money in – never.
 * - T653: this month's rest spends its plan, not the average – a yearly day of this month (or a late one) counts in it;
 *   the course's months and the forecast's later years leave out the ones the average holds.
 * - R1 (T652): a buoy is usually made after its payment, its first day the next term – its anniversaries before that day
 *   find the payment the average holds too (the Radar's rule, from the operations none of the Radar's days took); with
 *   only its own days it counted in the course and each year of the forecast on top of the average (paid twice).
 * The reviewer's probe `_proba-E3-yearly-income-buoy` and the verifier's `_proba-W4-e3` (the observation of a new yearly
 * expense never paid) among the cases.
 */
import { describe, expect, it } from 'vitest'
import { courseInputOf, yearlyInAverage } from '@shared/calc/course'
import { computeFleet, layersSum } from '@shared/calc/fleet'
import { forecast, forecastInputOf, type ForecastAssumptions } from '@shared/calc/forecast'
import { scheduledDays } from '@shared/calc/scheduled'
import { createDefaultSettings } from '@shared/defaults'
import { balanceSchema, defaultCategoryId, MBANK_ACCOUNT_ID, monthPlanSchema, SCHEMA_VERSION, scheduledSchema, transactionSchema, type Scheduled, type Settings, type Transaction } from '@shared/schema'

const zl = (v: number) => Math.round(v * 100)
const AT = '2026-01-01T00:00:00.000Z'
let seq = 0
const nextId = () => `01K9G3E3200000000000000${String(++seq).padStart(3, '0')}`
const base = () => ({ schemaVersion: SCHEMA_VERSION, id: nextId(), createdAt: AT, updatedAt: AT })
const HOME = defaultCategoryId(2)
const CAR = defaultCategoryId(3)
const TODAY = '2026-11-04'
const NOW = `${TODAY}T12:00:00+01:00`
const tx = (date: string, amount: number, over: Partial<Transaction> = {}): Transaction => transactionSchema.parse({ ...base(), date, accountId: MBANK_ACCOUNT_ID, amount, ...over })
const buoy = (over: Partial<Scheduled> & { name: string; date: string }): Scheduled => scheduledSchema.parse({ ...base(), ...over })
const opening = (amount: number) => balanceSchema.parse({ ...base(), date: '2026-11-01', accountId: MBANK_ACCOUNT_ID, kind: 'opening', amount })
const flat: ForecastAssumptions = { wages: 0, inflation: 0, deliveries: 0, oneOff: 0 }

/** The car's insurance as the bank writes it: −1 200 zł to „PZU SA”. */
const insurancePaid = (date: string, over: Partial<Transaction> = {}) => tx(date, -zl(1200), { categoryId: CAR, counterparty: 'PZU SA', ...over })
/** A yearly buoy of the insurance from `date` (its first day). */
const insurance = (date: string, over: Partial<Scheduled> = {}) => buoy({ name: 'OC auta', date, amount: -zl(1200), yearly: true, counterparty: 'PZU SA', ...over })
/** A yearly bonus +5 000 zł from `date`. */
const bonus = (date: string) => buoy({ name: 'Premia roczna', date, amount: zl(5000), yearly: true, counterparty: 'Pracodawca' })

/**
 * The reviewer's probe: start 2026-11-01, 20 000 zł on mBank, the salary 4 000 zł, the assumed costs 3 000 zł, now
 * 4.11.2026. `history` full months before the start (14: 2025-09 … 2026-10 – the costs' average from 12 of them,
 * 2025-11 … 2026-10), each −3 000 zł of Dom on the 5th and +5 000 zł of work on the 10th; `extra` – more operations.
 */
function run(scheduled: Scheduled[], extra: Transaction[] = [], history = 14) {
  const s0 = createDefaultSettings(AT).settings
  const settings: Settings = { ...s0, budget: { ...s0.budget, start: '2026-11-01' }, layers: { ...s0.layers, assumedCosts: zl(3000) } }
  const months = [monthPlanSchema.parse({ ...base(), month: '2026-11', salary: zl(4000), envelopes: {} })]
  const transactions: Transaction[] = [...extra]
  for (let i = 14 - history; i < 14; i++) {
    const month = `${2025 + Math.floor((8 + i) / 12)}-${String(((8 + i) % 12) + 1).padStart(2, '0')}`
    transactions.push(tx(`${month}-05`, -zl(3000), { categoryId: HOME }), tx(`${month}-10`, zl(5000), { kind: 'income', categoryId: null }))
  }
  const f = computeFleet({ settings, balances: [opening(zl(20000))], months, transactions, now: NOW })
  expect(layersSum(f)).toBe(f.total)
  const ci = courseInputOf(f, { settings, plans: months, goals: [], scheduled, transactions })!
  const fi = forecastInputOf(f, ci, { scheduled, transactions })
  return { f, ci, fi, transactions }
}

/** The state of a buoy's day (the premise: paid or not, as the Radar sees it). */
const dayOf = (s: Scheduled, date: string, transactions: readonly Transaction[]) => scheduledDays([s], transactions, TODAY, date, date)[0]!

const OUT = { out: zl(1200), in: 0 }

describe('E3-2 (D112 Q4, T652): roczna boja przy średniej z 12 miesięcy – pominięta tylko z zapłatą w tych miesiącach, wpływ nigdy', () => {
  it('warunek: średnia kosztów z historii, 12 miesięcy (2025-11 … 2026-10)', () => {
    const { f } = run([])
    expect(f.costs).toEqual({ average: zl(3000), months: 12, source: 'history' })
  })

  it('wpływ: premia roczna +5 000 zł w marcu 2027 (kurs) i w każdym marcu prognozy – dotąd pominięta (próba recenzenta)', () => {
    const { ci, fi } = run([bonus('2027-03-10')])
    expect(ci.extras.get('2027-03')).toEqual({ out: 0, in: zl(5000) })
    for (const y of [2028, 2030, 2036]) expect(fi.later.get(`${y}-03`)).toEqual({ out: 0, in: zl(5000) })
  })

  it('wpływ zapłacony rok temu (w miesiącach średniej) też liczony – wpływy to mediana pracy, premii w niej nie ma', () => {
    const s = bonus('2025-03-10')
    const { ci, fi, transactions } = run([s], [tx('2026-03-11', zl(5000), { kind: 'income', categoryId: null, counterparty: 'Pracodawca' })])
    expect(dayOf(s, '2026-03-10', transactions)).toMatchObject({ state: 'done', matched: true })
    expect(ci.extras.get('2027-03')).toEqual({ out: 0, in: zl(5000) })
    expect(fi.later.get('2028-03')).toEqual({ out: 0, in: zl(5000) })
  })

  it('wpływ, którego dzień zamknęła operacja zmieniona potem na wydatek (koszt w średniej) – nadal liczony: wpływów nie pomijamy', () => {
    const made = tx('2026-03-10', -zl(500), { categoryId: CAR, counterparty: 'Urząd Skarbowy' })
    const s = buoy({ name: 'Zwrot PIT', date: '2025-03-10', amount: zl(5000), yearly: true, done: { '2026-03-10': made.id } })
    const { ci, fi } = run([s], [made])
    expect(ci.extras.get('2027-03')).toEqual({ out: 0, in: zl(5000) })
    expect(fi.later.get('2028-03')).toEqual({ out: 0, in: zl(5000) })
  })

  it('wydatek nowy, nigdy niezapłacony (pierwszy termin 15.03.2027) – liczony w kursie i prognozie (obserwacja weryfikatora: dotąd pominięty)', () => {
    const { ci, fi } = run([insurance('2027-03-15')])
    expect(ci.extras.get('2027-03')).toEqual(OUT)
    expect(fi.later.get('2028-03')).toEqual(OUT)
  })

  it('wydatek zapłacony w marcu 2026 operacją z banku dopasowaną do terminu (±3 dni) – jest w średniej kosztów: pominięty', () => {
    const s = insurance('2025-03-15')
    const { f, ci, fi, transactions } = run([s], [insurancePaid('2026-03-14')])
    expect(dayOf(s, '2026-03-15', transactions)).toMatchObject({ state: 'done', matched: true })
    expect(f.costs).toEqual({ average: zl(3100), months: 12, source: 'history' })
    expect([...yearlyInAverage(f, [s], transactions)]).toEqual([s.id])
    expect(ci.extras.get('2027-03')).toBeUndefined()
    expect(fi.later.get('2028-03')).toBeUndefined()
  })

  it('wydatek zapisany z boi („Wykonaj teraz” 2.03.2026 – poza ±3 dni) – zapłata dnia: pominięty; odhaczony bez operacji – liczony', () => {
    const made = insurancePaid('2026-03-02', { counterparty: 'OC auta' })
    const s = insurance('2025-03-15', { done: { '2026-03-15': made.id } })
    const a = run([s], [made])
    expect(dayOf(s, '2026-03-15', a.transactions)).toMatchObject({ state: 'done', txId: made.id, matched: false })
    expect(a.ci.extras.get('2027-03')).toBeUndefined()
    expect(a.fi.later.get('2028-03')).toBeUndefined()
    // Ticked off by hand: done, but no payment in the history – the average does not hold it.
    const ticked = insurance('2025-03-15', { done: { '2026-03-15': '' } })
    const b = run([ticked])
    expect(dayOf(ticked, '2026-03-15', b.transactions)).toMatchObject({ state: 'done', txId: null })
    expect(b.ci.extras.get('2027-03')).toEqual(OUT)
    expect(b.fi.later.get('2028-03')).toEqual(OUT)
  })

  it('wydatek zapłacony tylko przed miesiącami średniej (marzec 2025, w marcu 2026 nie) – z banku albo zapisany z boi – liczony', () => {
    const a = run([insurance('2025-03-15')], [insurancePaid('2025-03-14')])
    expect(a.ci.extras.get('2027-03')).toEqual(OUT)
    expect(a.fi.later.get('2028-03')).toEqual(OUT)
    const made = insurancePaid('2025-03-14', { counterparty: 'OC auta' })
    const b = run([insurance('2025-03-15', { done: { '2025-03-15': made.id } })], [made])
    expect(b.ci.extras.get('2027-03')).toEqual(OUT)
    expect(b.fi.later.get('2028-03')).toEqual(OUT)
  })

  it('wydatek zapłacony w marcu 2026, ale nie kosztem (do zwrotu – poza średnią) – liczony', () => {
    const s = insurance('2025-03-15')
    const { f, ci, fi, transactions } = run([s], [insurancePaid('2026-03-14', { refundable: true })])
    expect(dayOf(s, '2026-03-15', transactions)).toMatchObject({ state: 'done', matched: true })
    expect(f.costs.average).toBe(zl(3000))
    expect(ci.extras.get('2027-03')).toEqual(OUT)
    expect(fi.later.get('2028-03')).toEqual(OUT)
  })

  it('krótka historia (koszty przyjęte) – jak dotąd: roczny wydatek liczony, także zapłacony', () => {
    const { f, ci } = run([insurance('2025-03-15')], [insurancePaid('2026-03-14')], 2)
    expect(f.costs.source).toBe('assumed')
    expect(ci.extras.get('2027-03')).toEqual(OUT)
  })

  it('średnia z historii krótszej niż 12 miesięcy (6: 2026-05 … 2026-10) – jak dotąd: liczony, także zapłacony w tych miesiącach', () => {
    const s = insurance('2025-05-15')
    const { f, ci, transactions } = run([s], [insurancePaid('2026-05-14')], 7)
    expect(f.costs).toEqual({ average: zl(3200), months: 6, source: 'history' })
    expect(dayOf(s, '2026-05-15', transactions)).toMatchObject({ state: 'done', matched: true })
    expect(ci.extras.get('2027-05')).toEqual(OUT)
  })
})

describe('E3-2 (T653): termin tego miesiąca – resztka miesiąca nie wydaje średniej, więc liczy go; za rok pominięty', () => {
  it('termin 20.11 (zeszłoroczny zapłacony 20.11.2025 – w średniej): w resztce listopada 2026, w listopadzie 2027 i dalej nie', () => {
    const { ci, fi } = run([insurance('2025-11-20')], [insurancePaid('2025-11-20')])
    expect(ci.extras.get('2026-11')).toEqual(OUT)
    expect(ci.extras.get('2027-11')).toBeUndefined()
    expect(fi.later.get('2028-11')).toBeUndefined()
  })

  it('termin zaległy 2.11 (dziś 4.11; zeszłoroczny zapłacony 3.11.2025): w resztce listopada 2026, za rok nie', () => {
    const s = insurance('2025-11-02')
    const { ci, transactions } = run([s], [insurancePaid('2025-11-03')])
    expect(dayOf(s, '2026-11-02', transactions)).toMatchObject({ state: 'late' })
    expect(ci.extras.get('2026-11')).toEqual(OUT)
    expect(ci.extras.get('2027-11')).toBeUndefined()
  })
})

describe('E3-2: prognoza wieloletnia przy 14 miesiącach historii (próba weryfikatora `_proba-W4-e3`)', () => {
  const nets = (scheduled: Scheduled[], extra: Transaction[] = []) => forecast(run(scheduled, extra).fi, 'base', flat, 5).years.map((y) => y.net)

  it('premia roczna +5 000 zł: siła floty +5 000 zł co rok (dotąd bez zmiany w żadnym roku)', () => {
    const plain = nets([])
    expect(nets([bonus('2027-03-10')]).map((v, i) => v - plain[i]!)).toEqual([1, 2, 3, 4, 5].map((n) => n * zl(5000)))
  })

  it('nowe ubezpieczenie −1 200 zł co rok: siła floty −1 200 zł co rok (dotąd bez zmiany); zapłacone w marcu 2026 – jak bez boi', () => {
    const plain = nets([])
    expect(nets([insurance('2027-03-15')]).map((v, i) => v - plain[i]!)).toEqual([1, 2, 3, 4, 5].map((n) => -n * zl(1200)))
    const paid = [insurancePaid('2026-03-14')]
    expect(nets([insurance('2025-03-15')], paid)).toEqual(nets([], paid))
  })
})

describe('G3-2 R1 (T652): roczna boja założona po zapłacie – pierwszy termin za rok, zeszłoroczna zapłata jest w średniej', () => {
  const paid = [insurancePaid('2026-03-14')]

  it('historia 2025-11 … 2026-10, PZU −1 200 zł 14.03.2026; 4.11.2026 boja „OC auta” −1 200 zł od 15.03.2027 – pominięta w kursie i w marcach lat 2–5 prognozy', () => {
    const s = insurance('2027-03-15')
    const { f, ci, fi, transactions } = run([s], paid)
    // The months the average reads (2025-11 … 2026-10) hold the payment: 12 × 3 000 zł + 1 200 zł.
    expect(f.historyMonths.slice(-12)).toEqual(['2025-11', '2025-12', '2026-01', '2026-02', '2026-03', '2026-04', '2026-05', '2026-06', '2026-07', '2026-08', '2026-09', '2026-10'])
    expect(f.costs).toEqual({ average: zl(3100), months: 12, source: 'history' })
    // The premise: the Radar has no day of it before its first one – the payment of 14.03.2026 closes none of its days.
    expect(scheduledDays([s], transactions, TODAY, '2025-11-01', '2026-10-31')).toEqual([])
    expect([...yearlyInAverage(f, [s], transactions)]).toEqual([s.id])
    expect(ci.extras.get('2027-03')).toBeUndefined()
    for (const y of [2028, 2029, 2030, 2031]) expect(fi.later.get(`${y}-03`)).toBeUndefined()
    const nets = (scheduled: Scheduled[]) => forecast(run(scheduled, paid).fi, 'base', flat, 5).years.map((y) => y.net)
    expect(nets([s])).toEqual(nets([]))
  })

  it('termin tego miesiąca (20.11.2026, zapłata 20.11.2025 – w średniej): w resztce listopada 2026 (T653), w listopadzie 2027 i dalej nie', () => {
    const s = insurance('2026-11-20')
    const { ci, fi } = run([s], [insurancePaid('2025-11-20')])
    expect(ci.extras.get('2026-11')).toEqual(OUT)
    expect(ci.extras.get('2027-11')).toBeUndefined()
    expect(fi.later.get('2028-11')).toBeUndefined()
  })

  it('kontrola: nowy roczny wydatek bez zapłaty w miesiącach średniej – dalej liczony (inna nazwa, poza ±3 dni, tylko przed nimi)', () => {
    const cases: Transaction[][] = [
      [],
      [insurancePaid('2026-03-14', { counterparty: 'ZALANDO' })],
      [insurancePaid('2026-03-11')],
      [insurancePaid('2025-03-14')]
    ]
    for (const extra of cases) {
      const s = insurance('2027-03-15')
      const { f, ci, fi, transactions } = run([s], extra)
      expect([...yearlyInAverage(f, [s], transactions)]).toEqual([])
      expect(ci.extras.get('2027-03')).toEqual(OUT)
      expect(fi.later.get('2028-03')).toEqual(OUT)
    }
  })

  it('jedna operacja – jeden termin: zapłatę bierze termin istniejącej boi (jak w Radarze), nie wcześniejsza rocznica nowej – ta liczona', () => {
    // The new one's anniversary (13.03.2026) is a day closer to the payment and comes first by the date – still the
    // existing one's day (15.03.2026) has it: the Radar's days first, the anniversaries from what is left.
    const fresh = insurance('2027-03-13')
    const old = insurance('2025-03-15', { name: 'OC auta stare' })
    const { f, ci, fi, transactions } = run([fresh, old], paid)
    expect(scheduledDays([fresh, old], transactions, TODAY, '2026-03-01', '2026-03-31')).toMatchObject([{ scheduled: old, date: '2026-03-15', state: 'done', matched: true }])
    expect([...yearlyInAverage(f, [fresh, old], transactions)]).toEqual([old.id])
    expect(ci.extras.get('2027-03')).toEqual(OUT)
    expect(fi.later.get('2028-03')).toEqual(OUT)
  })

  it('wpływ założony po zapłacie (premia od 10.03.2027, wypłacona 11.03.2026) – nadal liczony: wpływów nie pomijamy', () => {
    const { ci, fi } = run([bonus('2027-03-10')], [tx('2026-03-11', zl(5000), { kind: 'income', categoryId: null, counterparty: 'Pracodawca' })])
    expect(ci.extras.get('2027-03')).toEqual({ out: 0, in: zl(5000) })
    expect(fi.later.get('2028-03')).toEqual({ out: 0, in: zl(5000) })
  })
})
