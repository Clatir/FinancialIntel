// DOK-3 (przegląd poprawności 22.12.2026): „counted” in the deliveries as in the engine – from the budget's start and, on
// an account that joined later, from its opening balance (B19, T106: the money before it is in that balance; the engine
// never runs such an operation). A payout whose money went to Portfel XTB before that account's opening balance, or whose
// pair in the bank came before its account's opening, is no delivery to split: it is in the opening balance – said so
// (`opening`), never „do podziału” with a split that changes nothing.
import { beforeAll, describe, expect, it } from 'vitest'
import { deliveries, openingDaysOf, pendingPairsOf, preStartTaxOf, type DeliveriesInput } from '@shared/calc/dock'
import { computeFleet, type FleetInput } from '@shared/calc/fleet'
import { dockingIdOf, walletOperationId } from '@shared/calc/undock'
import { createDefaultSettings } from '@shared/defaults'
import { EMPTY_ICTJ, type IctjEntry, type IctjSnapshot } from '@shared/ictj'
import {
  balanceSchema,
  dockingSchema,
  goalSchema,
  MBANK_ACCOUNT_ID,
  monthPlanSchema,
  SCHEMA_VERSION,
  transactionSchema,
  XTB_WALLET_ACCOUNT_ID,
  type Account,
  type Settings,
  type Transaction
} from '@shared/schema'

const zl = (v: number) => Math.round(v * 100)
const AT = '2026-01-01T00:00:00.000Z'
let seq = 0
const nextId = () => `01K5F00000000000000000${String(++seq).padStart(4, '0')}`
const base = () => ({ schemaVersion: SCHEMA_VERSION, id: nextId(), createdAt: AT, updatedAt: AT })
const entry = (date: string, amount: number, over: Partial<IctjEntry> = {}): IctjEntry => ({ id: nextId(), kind: 'withdrawal', date, amount, pool: 'current', note: '', updatedAt: null, ...over })
const opening = (accountId: string, date: string, amount: number) => balanceSchema.parse({ ...base(), date, accountId, kind: 'opening', amount })
const TODAY = '2026-11-20'

function settingsWith(accounts: Account[] = []): Settings {
  const s = createDefaultSettings(AT).settings
  return {
    ...s,
    accounts: [...s.accounts, ...accounts],
    budget: { ...s.budget, start: '2026-10-01', initial: { shields: zl(12640), hull: zl(15000), goals: {} } },
    layers: { ...s.layers, assumedCosts: zl(3650) }
  }
}
const ship = (extra: Partial<FleetInput>, accounts: Account[] = []): FleetInput => ({
  settings: settingsWith(accounts),
  months: [monthPlanSchema.parse({ ...base(), month: '2026-10', salary: zl(4000) }), monthPlanSchema.parse({ ...base(), month: '2026-11', salary: zl(4000) })],
  transactions: [],
  now: '2026-11-20T12:00:00+01:00',
  ...extra
})
const input = (o: Pick<DeliveriesInput, 'entries' | 'transactions'>, balances: ReturnType<typeof opening>[]): DeliveriesInput => ({
  ...o,
  dockings: [],
  start: '2026-10-01',
  today: TODAY,
  skipped: [],
  ictjOn: true,
  entriesComplete: true,
  coveredTo: '2026-11-19',
  // What the window passes (`deliveriesOfLists`): the engine's openings of today.
  openings: openingDaysOf(balances, TODAY)
})

// A second bank account the XTB money comes to, joining on 10.11 (its operations before are in its balance).
const other: Account = { id: '01K5FACC000000000000000001', name: 'Inny bank', kind: 'bank', importFormat: 'csv', archived: false }

let deliveriesOfLists: typeof import('../../src/renderer/store/deliveries').deliveriesOfLists
beforeAll(async () => {
  // The renderer's store reads `window.fi` when it loads: an empty one is enough for a pure function.
  ;(globalThis as { window?: unknown }).window = { fi: {} }
  ;({ deliveriesOfLists } = await import('../../src/renderer/store/deliveries'))
})

describe('DOK-3: „policzone” w dostawach od salda otwarcia konta, jak w silniku', () => {
  it('DOK-3: wypłata na Portfel XTB sprzed jego salda otwarcia nie jest do podziału – albo jej dokowanie liczy się w warstwach', () => {
    // Budget from 01.10; Portfel XTB joins on 20.11 with 1 000 zł (the money of 03.11 is in that balance).
    const balances = [opening(MBANK_ACCOUNT_ID, '2026-10-01', zl(27640)), opening(XTB_WALLET_ACCOUNT_ID, '2026-11-20', zl(1000))]
    const e = entry('2026-11-03', zl(1000), { pool: 'goals' })
    const d = deliveries(input({ entries: [e], transactions: [] }, balances)).find((x) => x.key === `ictj:${e.id}`)!
    // What the docking window would write for it (`walletOperation`, `dockingOf`): an operation on Portfel XTB of 03.11, pool Cele.
    const wallet: Transaction = transactionSchema.parse({ ...base(), id: walletOperationId(e.id), date: e.date, accountId: XTB_WALLET_ACCOUNT_ID, kind: 'trading', amount: e.amount, counterparty: 'XTB' })
    const docking = dockingSchema.parse({ ...base(), id: dockingIdOf(e.id), date: wallet.date, transactionId: wallet.id, ictjEntryId: e.id, entryDate: e.date, pool: 'goals' })
    const goal = goalSchema.parse({ ...base(), name: 'Wakacje', target: zl(5000), priority: 1 })
    const s = computeFleet(ship({ balances, transactions: [wallet], dockings: [docking], goals: [goal] }))
    const counted = s.log.some((x) => x.txId === wallet.id)
    // Offered to dock, the docking must do something – else the list must not offer it (the money is in the balance, B19).
    expect(d.state === 'pending' && !counted).toBe(false)
    expect(d).toMatchObject({ state: 'before-start', opening: true, wallet: false, transaction: null })
  })

  it('DOK-3: para z operacją sprzed salda otwarcia konta nie jest „do podziału” – albo silnik liczy ją według puli', () => {
    const balances = [opening(MBANK_ACCOUNT_ID, '2026-10-01', zl(27640)), opening(other.id, '2026-11-10', zl(2000))]
    const t = transactionSchema.parse({ ...base(), date: '2026-11-05', accountId: other.id, kind: 'trading', amount: zl(2000), counterparty: 'XTB S.A.' })
    const e = entry('2026-11-04', zl(2000), { pool: 'goals' })
    const list = deliveries(input({ entries: [e], transactions: [t] }, balances))
    const d = list.find((x) => x.key === `ictj:${e.id}`)!
    const s = computeFleet(ship({ balances, transactions: [t], pendingPairs: pendingPairsOf(list) }, [other]))
    // The list says „do podziału”, the engine counts nothing of it.
    expect(d.state === 'pending' && s.toDock.count === 0).toBe(false)
    expect(d).toMatchObject({ state: 'before-start', opening: true, transaction: { id: t.id } })
    // An inflow of XTB without an entry before the opening: none either (the engine never runs it).
    const alone = deliveries(input({ entries: [], transactions: [t] }, balances))
    expect(alone).toEqual([])
  })

  it('DOK-3: operacja w dniu salda otwarcia i po nim – do podziału jak dotąd; sprzed startu budżetu – „sprzed startu” (bez znacznika salda konta)', () => {
    const balances = [opening(MBANK_ACCOUNT_ID, '2026-10-01', zl(27640)), opening(other.id, '2026-11-10', zl(2000))]
    const onDay = transactionSchema.parse({ ...base(), date: '2026-11-10', accountId: other.id, kind: 'trading', amount: zl(800), counterparty: 'XTB S.A.' })
    const e = entry('2026-11-09', zl(800))
    const d = deliveries(input({ entries: [e], transactions: [onDay] }, balances))[0]!
    expect(d).toMatchObject({ state: 'pending', transaction: { id: onDay.id } })
    expect(d.opening).toBeUndefined()
    const before = transactionSchema.parse({ ...base(), date: '2026-09-29', accountId: MBANK_ACCOUNT_ID, kind: 'trading', amount: zl(600), counterparty: 'XTB S.A.' })
    const early = entry('2026-10-01', zl(600))
    const b = deliveries(input({ entries: [early], transactions: [before] }, balances))[0]!
    expect(b).toMatchObject({ state: 'before-start', transaction: { id: before.id } })
    expect(b.opening).toBeUndefined()
  })

  it('DOK-3: pula Podatek pary sprzed salda otwarcia konta – w saldzie, nie przychód (jak sprzed startu, N38)', () => {
    const balances = [opening(MBANK_ACCOUNT_ID, '2026-10-01', zl(27640)), opening(other.id, '2026-11-10', zl(2000))]
    const t = transactionSchema.parse({ ...base(), date: '2026-11-05', accountId: other.id, kind: 'trading', amount: zl(700), counterparty: 'XTB S.A.' })
    const e = entry('2026-11-04', zl(700), { pool: 'tax' })
    const tax = preStartTaxOf({ entries: [e], transactions: [t], dockings: [], start: '2026-10-01', skipped: [], openings: openingDaysOf(balances, TODAY) })
    expect([...tax]).toEqual([[t.id, zl(700)]])
  })

  it('DOK-3: okno liczy dostawy z saldami otwarcia folderu (deliveriesOfLists)', () => {
    const balances = [opening(MBANK_ACCOUNT_ID, '2026-10-01', zl(27640)), opening(other.id, '2026-11-10', zl(2000))]
    const t = transactionSchema.parse({ ...base(), date: '2026-11-05', accountId: other.id, kind: 'trading', amount: zl(2000), counterparty: 'XTB S.A.' })
    const e = entry('2026-11-04', zl(2000), { pool: 'goals' })
    const snap: IctjSnapshot = { ...EMPTY_ICTJ, dir: 'C:\\ICTJ', status: 'ok', entries: [e], readAt: '2026-11-20T08:00:00.000Z' }
    const list = deliveriesOfLists([t], [], [], snap, '2026-10-01', TODAY, {}, balances)
    expect(list.map((x) => [x.key, x.state, x.opening])).toEqual([[`ictj:${e.id}`, 'before-start', true]])
  })

  it('DOK-3 (przegląd R1): okno pary zaczęte przed saldem otwarcia konta, na które przychodzą pieniądze z XTB – czeka (historia banku od salda), nigdy „Portfel XTB?”', () => {
    // Start 01.10; the other bank joins on 10.11 – its CSV from 10.11 (its first row) to 19.11. The payout of 11.11 (window
    // 08.11 … 16.11 – 11.11 a holiday) came to it on 09.11: inside its opening balance, not in the file. Before: past the
    // window „Portfel XTB?” – confirmed, the 1 000 zł counted twice (the balance and an operation on Portfel XTB).
    const balances = [opening(MBANK_ACCOUNT_ID, '2026-10-01', zl(27640)), opening(other.id, '2026-11-10', zl(2000))]
    const bank = (date: string, amount: number, kind: Transaction['kind']) =>
      transactionSchema.parse({ ...base(), date, accountId: other.id, kind, amount, counterparty: kind === 'trading' ? 'XTB S.A.' : 'Sklep', bank: { key: `row-${date}-${amount}`, description: 'x', importedAt: AT } })
    const first = bank('2026-11-10', -zl(20), 'expense')
    const pairOfOther = bank('2026-11-12', zl(1500), 'trading')
    const e = entry('2026-11-11', zl(1000), { pool: 'goals' })
    const f = entry('2026-11-12', zl(1500))
    const snap: IctjSnapshot = { ...EMPTY_ICTJ, dir: 'C:\\ICTJ', status: 'ok', entries: [e, f], readAt: '2026-11-20T08:00:00.000Z' }
    const list = deliveriesOfLists([first, pairOfOther], [], [], snap, '2026-10-01', TODAY, { [other.id]: '2026-11-19' }, balances)
    expect(list.find((d) => d.key === `ictj:${f.id}`)).toMatchObject({ state: 'pending', transaction: { id: pairOfOther.id } })
    expect(list.find((d) => d.key === `ictj:${e.id}`)).toMatchObject({ state: 'waiting', wallet: false, unseen: true })
    // The bank's history reaching the window's first day: then the money is not in the bank – Portfel XTB, as before.
    const older = bank('2026-11-07', -zl(5), 'expense')
    const seen = deliveriesOfLists([older, first, pairOfOther], [], [], snap, '2026-10-01', TODAY, { [other.id]: '2026-11-19' }, balances)
    expect(seen.find((d) => d.key === `ictj:${e.id}`)).toMatchObject({ state: 'pending', wallet: true })
  })

  it('DOK-3 (przegląd R1): wpis sprzed salda otwarcia Portfela XTB czekający na import – nie do podziału na Portfelu XTB (operacji z dnia wpisu silnik by nie policzył)', () => {
    // Portfel XTB joins on 20.11; the payout of Wed 18.11 (window 15.11 … 23.11) still waits for mBank on 20.11 – before:
    // „czeka na import” with „Podziel na Portfelu XTB” making an operation of 18.11 the engine never runs (its pool lost).
    const balances = [opening(MBANK_ACCOUNT_ID, '2026-10-01', zl(27640)), opening(XTB_WALLET_ACCOUNT_ID, '2026-11-20', zl(1000))]
    const e = entry('2026-11-18', zl(700), { pool: 'goals' })
    const waiting = deliveries(input({ entries: [e], transactions: [] }, balances))[0]!
    expect(waiting).toMatchObject({ state: 'before-start', opening: true, wallet: false, transaction: null })
    // Past the window, the file not reaching it („czeka na nowszy plik”) – the same.
    const stale = deliveries({ ...input({ entries: [e], transactions: [] }, balances), today: '2026-11-30', coveredTo: '2026-11-22' })[0]!
    expect(stale).toMatchObject({ state: 'before-start', opening: true })
    // Its pair coming to mBank pairs it as ever.
    const t = transactionSchema.parse({ ...base(), date: '2026-11-21', accountId: MBANK_ACCOUNT_ID, kind: 'trading', amount: zl(700), counterparty: 'XTB S.A.' })
    expect(deliveries(input({ entries: [e], transactions: [t] }, balances))[0]).toMatchObject({ state: 'pending', transaction: { id: t.id } })
  })
})
