// WAR-2 (przegląd poprawności 22.12.2026): the start wizard and the engine count the start's money alike. An empty cash
// field is 0 zł in step 6 (T51 – an account without an opening balance needs one, 0 when empty; T158 – „puste = 0 zł”),
// and „Uruchom budżet” writes that 0 zł as the cash's opening balance (`startOpenings` – the one rule of `startMoney`):
// the engine never splits the cash's history before the start – the ATM withdrawals the import writes as transfers to the
// cash since T422 – as money of the start. An archived account with history the same way.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { RecordEntry, Snapshot } from '@shared/api'
import { addDays, warsawNow } from '@shared/calc/dates'
import { computeFleet, layersSum, type FleetInput } from '@shared/calc/fleet'
import { startAccountIds, startMoney, startOpenings } from '@shared/calc/start'
import { createDefaultSettings } from '@shared/defaults'
import { DEFAULT_MACHINE_PREFS } from '@shared/machine'
import { COLLECTIONS } from '@shared/paths'
import {
  balanceSchema,
  CASH_ACCOUNT_ID,
  MBANK_ACCOUNT_ID,
  monthPlanSchema,
  SCHEMA_VERSION,
  transactionSchema,
  XTB_WALLET_ACCOUNT_ID,
  type Account,
  type Settings,
  type Transaction
} from '@shared/schema'

const saved = <T,>(r: T): RecordEntry<T> => ({ record: r, relPath: 'x.json', readOnly: false })
const tray = { closeToTray: false, launchAtLogin: false, autostartAsked: true, notified: false, loginSupported: false }
const api = {
  saveRecord: vi.fn(async (_c: string, r: unknown) => saved(r)),
  saveRecords: vi.fn(async (_c: string, rs: Array<{ id: string }>) => rs.map((r) => ({ id: r.id, entry: saved(r) }))),
  saveSettings: vi.fn(async (f: unknown) => f),
  deleteRecord: vi.fn(),
  deleteRecords: vi.fn(),
  historyKeep: vi.fn(),
  trayPrefs: vi.fn(async () => tray),
  setTrayPrefs: vi.fn(async () => tray),
  setMachinePrefs: vi.fn(async () => DEFAULT_MACHINE_PREFS)
}
const storage = new Map<string, string>()
vi.stubGlobal('localStorage', { getItem: (k: string) => storage.get(k) ?? null, setItem: (k: string, v: string) => void storage.set(k, v), removeItem: (k: string) => void storage.delete(k) })
vi.stubGlobal('window', { fi: api })
const data = await import('../../src/renderer/store/data')
const fleet = await import('../../src/renderer/store/fleet')
const wizard = await import('../../src/renderer/features/wizard/state')
const cashStart = await import('../../src/renderer/features/bridge/cashStart')

const zl = (v: number) => Math.round(v * 100)
const AT = '2026-01-01T00:00:00.000Z'
let seq = 0
const nextId = () => `01K7WAR2000000000000000${String(++seq).padStart(3, '0')}`
const base = () => ({ schemaVersion: SCHEMA_VERSION, id: nextId(), createdAt: AT, updatedAt: AT })

// The mBank history imported before the wizard: two ATM withdrawals, as the import writes them since T422 – a transfer
// of the file's account to „Gotówka”, both sides (one operation for both accounts).
const atm = (date: string, amount: number, to = CASH_ACCOUNT_ID): Transaction =>
  transactionSchema.parse({ ...base(), date, accountId: MBANK_ACCOUNT_ID, amount: -amount, kind: 'transfer', categoryId: null, counterAccountId: to, bothSides: true, counterparty: 'WYPŁATA W BANKOMACIE' })

describe('WAR-2: pieniądze startu – kreator i silnik jedną regułą', () => {
  const today = '2026-10-15'
  const transactions: Transaction[] = [atm('2026-08-03', zl(500)), atm('2026-09-07', zl(400))]
  // The wizard on 15.10: mBank 10 000 zł, Portfel XTB 0 zł, Gotówka left empty („Gotówka w portfelu – puste = 0 zł”).
  const typed: Record<string, number | null> = { [MBANK_ACCOUNT_ID]: zl(10000), [XTB_WALLET_ACCOUNT_ID]: 0, [CASH_ACCOUNT_ID]: null }
  const engine = (settings: Settings, balances: FleetInput['balances']) =>
    computeFleet({ settings, transactions, balances, months: [monthPlanSchema.parse({ ...base(), month: '2026-10', salary: zl(4000), envelopes: {} })], now: '2026-10-15T12:00:00+02:00' })
  const started = (accounts: Account[]): Settings => {
    const s0 = createDefaultSettings(AT).settings
    return { ...s0, accounts, budget: { start: today, initial: { shields: 0, hull: 0, goals: {} } } }
  }
  const openingsOf = (amounts: Map<string, number>) => [...amounts].map(([accountId, amount]) => balanceSchema.parse({ ...base(), date: today, accountId, kind: 'opening', amount }))

  it('WAR-2: silnik po „Uruchom budżet” dzieli tyle, ile pokazał kreator (puste saldo Gotówki = 0 zł) – 10 000 zł, nie 10 900 zł', () => {
    const s0 = createDefaultSettings(AT).settings
    expect(s0.accounts.map((a) => a.id)).toContain(CASH_ACCOUNT_ID)
    const ids = startAccountIds(s0.accounts, typed)
    const wizardTotal = startMoney(ids, typed, today, transactions, [])
    expect(wizardTotal).toBe(zl(10000))
    // What „Uruchom budżet” writes (`buildStart` → `startOpenings`): the cash's 0 zł too.
    const amounts = startOpenings(ids, typed, today, transactions, [])
    expect(amounts.get(CASH_ACCOUNT_ID)).toBe(0)
    const f = engine(started(s0.accounts), openingsOf(amounts))
    expect(layersSum(f)).toBe(f.total)
    // Nothing happened on the start's day: the engine's money is the money the wizard split.
    expect(f.total).toBe(wizardTotal)
    expect(f.accounts.find((a) => a.id === CASH_ACCOUNT_ID)?.balance ?? 0).toBe(0)
  })

  it('WAR-2: konto zarchiwizowane z historią – kreator go nie pokazuje (0 zł), start zapisuje mu saldo 0 zł, silnik dzieli to samo', () => {
    const s0 = createDefaultSettings(AT).settings
    const old: Account = { id: '01K7WAR2ARCH00000000000001', name: 'Stare konto', kind: 'bank', importFormat: null, archived: true }
    const accounts = [...s0.accounts, old]
    const history = [...transactions, atm('2026-07-01', zl(300), old.id)]
    const ids = startAccountIds(accounts, typed)
    expect(ids).toContain(old.id)
    const wizardTotal = startMoney(ids, typed, today, history, [])
    const amounts = startOpenings(ids, typed, today, history, [])
    expect(amounts.get(old.id)).toBe(0)
    const f = computeFleet({ settings: started(accounts), transactions: history, balances: openingsOf(amounts), months: [], now: '2026-10-15T12:00:00+02:00' })
    expect(f.total).toBe(wizardTotal)
    expect(wizardTotal).toBe(zl(10000))
  })

  it('saldo otwarcia sprzed kreatora przy pustym polu zostaje (B8) – liczone jak w silniku, nic nie nadpisane', () => {
    const s0 = createDefaultSettings(AT).settings
    const cash = balanceSchema.parse({ ...base(), date: '2026-09-01', accountId: CASH_ACCOUNT_ID, kind: 'opening', amount: zl(250) })
    const ids = startAccountIds(s0.accounts, typed)
    const amounts = startOpenings(ids, typed, today, transactions, [cash])
    expect(amounts.has(CASH_ACCOUNT_ID)).toBe(false)
    // The opening and the operations up to yesterday: 250 + 400 (07.09).
    const wizardTotal = startMoney(ids, typed, today, transactions, [cash])
    expect(wizardTotal).toBe(zl(10000) + zl(650))
    const f = engine(started(s0.accounts), [...openingsOf(amounts), cash])
    expect(f.total).toBe(wizardTotal)
  })
})

describe('WAR-2: „Uruchom budżet” w oknie zapisuje saldo 0 zł pustej Gotówki', () => {
  const now = warsawNow().date
  beforeEach(() => {
    for (const f of Object.values(api)) f.mockClear()
    api.saveSettings.mockImplementation(async (f: unknown) => f)
    storage.clear()
    const records = Object.fromEntries(COLLECTIONS.map((c) => [c, []])) as unknown as Snapshot['records']
    records.transactions = [saved(atm(addDays(now, -40), zl(500))), saved(atm(addDays(now, -12), zl(400)))]
    data.applySnapshot({
      fi: createDefaultSettings(AT),
      records,
      problems: [],
      conflicts: [],
      status: { dataDir: '/dane-war2', available: true, readOnly: false, readOnlyReason: null, folderSchemaVersion: 1, appSchemaVersion: 1, otherMachines: [], migratedFrom: null, backupPath: null },
      loadMs: 0
    })
    wizard.startWizard()
  })

  it('WAR-2: krok 6 i Pulpit po starcie – te same pieniądze, Gotówka 0 zł', async () => {
    const balances = { [MBANK_ACCOUNT_ID]: zl(10000), [XTB_WALLET_ACCOUNT_ID]: 0 }
    wizard.patchWizard({ balances, salary: zl(5000), step: 6 })
    const s = data.useData.getState()
    // Step 6's money (WizardPage): every account of the budget, the cash's empty field 0 zł.
    const shown = startMoney(startAccountIds(s.fi!.settings.accounts, balances), balances, now, data.listOf(s.records.transactions), data.listOf(s.records.balances))
    expect(shown).toBe(zl(10000))
    expect(await wizard.finishWizard({ salary: zl(5000), hull: 0, goals: {}, tanks: {}, envelopes: {} })).toBe(true)
    const cash = data.listOf(data.useData.getState().records.balances).find((b) => b.accountId === CASH_ACCOUNT_ID)
    expect(cash).toMatchObject({ kind: 'opening', amount: 0, date: now })
    const state = fleet.fleetNow()!
    expect(state.started).toBe(true)
    expect(state.total).toBe(shown)
    expect(state.accounts.find((a) => a.id === CASH_ACCOUNT_ID)?.balance).toBe(0)
  })

  it('D143: start zapisuje w fi.json – tym samym zapisem co dzień startu – że saldo Gotówki ustawił kreator; propozycja „Saldo Gotówki na start: 0 zł” nigdy się nie pokaże, także zanim saldo Gotówki ze startu przyjdzie', async () => {
    const balances = { [MBANK_ACCOUNT_ID]: zl(10000), [XTB_WALLET_ACCOUNT_ID]: 0 }
    wizard.patchWizard({ balances, salary: zl(5000), step: 6 })
    expect(await wizard.finishWizard({ salary: zl(5000), hull: 0, goals: {}, tanks: {}, envelopes: {} })).toBe(true)
    const written = api.saveSettings.mock.calls.map(([f]) => (f as { settings: Settings }).settings.budget).find((b) => b.start === now)
    expect(written).toMatchObject({ start: now, cashStart: 'wizard' })
    const s = data.useData.getState()
    expect(s.fi!.settings.budget.cashStart).toBe('wizard')
    // Another device: fi.json with the start came, the start's opening of the cash not yet – a day later, still nothing.
    const without = data.listOf(s.records.balances).filter((b) => b.accountId !== CASH_ACCOUNT_ID)
    const txs = data.listOf(s.records.transactions)
    expect(cashStart.cashStartOfferOf(s.fi, txs, without, addDays(now, 1))).toBeNull()
    // The mark keeps it away by itself – also for a start moved before 1.27.1 came out (an ATM withdrawal before it); without
    // the mark that one is proposed.
    const early = { ...s.fi!, settings: { ...s.fi!.settings, budget: { ...s.fi!.settings.budget, start: addDays(cashStart.CASH_WIZARD_SINCE, -1) } } }
    const before = [...txs, atm(addDays(cashStart.CASH_WIZARD_SINCE, -10), zl(100))]
    expect(cashStart.cashStartOfferOf(early, before, without, addDays(now, 1))).toBeNull()
    const { cashStart: _mark, ...budget } = early.settings.budget
    expect(cashStart.cashStartOfferOf({ ...early, settings: { ...early.settings, budget } }, before, without, addDays(now, 1))).toMatchObject({ gaps: [{ accountId: CASH_ACCOUNT_ID }] })
  })
})
