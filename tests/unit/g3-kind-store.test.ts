// G3-3 (przegląd 1.24.0, R1-1 / R1-2 – D112 Q2, Q3; T656–T657): a bulk change of the kind keeps the sign of the bank's
// amount – an operation whose new kind cannot hold it is left out and counted; the editor never changes the kind of a
// docked operation (as the bulk change never does – T265): refused, said, the docking left as it is.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { RecordEntry, Snapshot } from '@shared/api'
import { createDefaultSettings } from '@shared/defaults'
import { COLLECTIONS } from '@shared/paths'
import { MBANK_ACCOUNT_ID, SCHEMA_VERSION, transactionSchema, XTB_WALLET_ACCOUNT_ID, type Transaction, type TxKind } from '@shared/schema'
import { bulkApplies, changedBy } from '../../src/renderer/features/operations/bulkModel'
import { skipReason } from '../../src/renderer/features/operations/operationsMenuModel'

const saved = <T,>(r: T): RecordEntry<T> => ({ record: r, relPath: 'x.json', readOnly: false })
const api = {
  saveRecord: vi.fn(async (_c: string, r: unknown) => saved(r)),
  saveRecords: vi.fn(async (_c: string, rs: unknown[]) => rs.map((r) => ({ ok: true, entry: saved(r) }))),
  saveSettings: vi.fn(async (f: unknown) => f),
  deleteRecord: vi.fn(),
  deleteRecords: vi.fn(async (_c: string, ids: string[]) => ids.map((id) => ({ id }))),
  historyKeep: vi.fn(),
  historyList: vi.fn(async () => [] as unknown[]),
  historyRestore: vi.fn(async () => null)
}
const storage = new Map<string, string>()
vi.stubGlobal('localStorage', { getItem: (k: string) => storage.get(k) ?? null, setItem: (k: string, v: string) => void storage.set(k, v), removeItem: (k: string) => void storage.delete(k) })
vi.stubGlobal('window', { fi: api })
const data = await import('../../src/renderer/store/data')
const ui = await import('../../src/renderer/store/ui')
const guard = await import('../../src/renderer/store/guard')
const ops = await import('../../src/renderer/features/operations/state')
const { applyTitleRule } = await import('../../src/renderer/features/operations/titleRules')
const { useBulkPreview } = await import('../../src/renderer/features/operations/bulkPreview')

const AT = '2026-10-01T10:00:00.000Z'
let seq = 0
const nextId = () => `01K7G300000000000000000${String(++seq).padStart(3, '0')}`
const tx = (over: Partial<Transaction> = {}): Transaction =>
  transactionSchema.parse({ schemaVersion: SCHEMA_VERSION, id: nextId(), createdAt: AT, updatedAt: AT, date: '2026-10-14', accountId: MBANK_ACCOUNT_ID, amount: -1000, ...over })
/** A row of the bank's file (the operation's amount is a fact of the statement). */
const row = (key: string, operation: string) => ({ format: 'mbank' as const, key, description: operation, counterparty: 'JAN KAPITAN', operation, category: '', pending: false, importedAt: AT })
const IN = row('k:in', 'PRZELEW WEWNĘTRZNY PRZYCHODZĄCY')
const OUT = row('k:out', 'ZAKUP PRZY UŻYCIU KARTY W KRAJU')
/** The editor's refusal (T657) – the words of T265: a docked one keeps its kind; where to take the docking back. */
const REFUSAL = 'Podzielona operacja zachowuje rodzaj – najpierw cofnij jej podział (Pulpit → Podział wpływu).'

function load(txs: Transaction[], dockings: Array<{ id: string; transactionId: string }> = []): void {
  const fi = createDefaultSettings('2026-01-01T00:00:00.000Z')
  const records = Object.fromEntries(COLLECTIONS.map((c) => [c, []])) as unknown as Snapshot['records']
  records.transactions = txs.map((t) => ({ record: t, relPath: `transactions/2026/2026-10-14_${t.id}.json`, readOnly: false }))
  records.dockings = dockings.map((d) => ({ record: d as never, relPath: `dockings/2026/2026-10-14_${d.id}.json`, readOnly: false }))
  data.applySnapshot({
    fi,
    records,
    problems: [],
    conflicts: [],
    status: { dataDir: '/dane', available: true, readOnly: false, readOnlyReason: null, folderSchemaVersion: 1, appSchemaVersion: 1, otherMachines: [], migratedFrom: null, backupPath: null },
    loadMs: 0
  })
}
/** A docking written meanwhile (Mostek → Dokowanie – another window, the other computer). */
function dock(id: string, transactionId: string): void {
  data.useData.setState((s) => ({ records: { ...s.records, dockings: { ...s.records.dockings, [id]: { record: { id, transactionId } as never, relPath: `dockings/2026/2026-10-14_${id}.json`, readOnly: false } } } }))
}
const current = (id: string) => data.useData.getState().records.transactions[id]!.record
const toasts = () => ui.useUi.getState().toasts
const lastToast = () => toasts().at(-1)!

beforeEach(() => {
  storage.clear()
  guard.useGuard.setState({ asks: [] })
  ui.useUi.setState({ toasts: [] })
})

describe('R1-1: zbiorcza zmiana rodzaju zachowuje znak kwoty z banku (T656, D112 Q2)', () => {
  it('wpływ z banku +500 zł na przelew, podatek, pożyczkę i XTB zostaje +500 zł – z wierszem banku', () => {
    const t = tx({ kind: 'income', amount: 50000, bank: IN })
    load([t])
    ops.tickOperations([t.id], true)
    const cases: Array<[TxKind, string | null]> = [['transfer', null], ['transfer', XTB_WALLET_ACCOUNT_ID], ['tax', null], ['loan', null], ['trading', null]]
    for (const [to, counter] of cases) {
      const plan = ops.bulkPlan([t.id], { kind: 'kind', to, counterAccountId: counter })
      expect(plan.skipped).toBe(0)
      expect(plan.after).toEqual([expect.objectContaining({ id: t.id, kind: to, amount: 50000, bank: t.bank })])
    }
  })

  it('wpływ z banku na „Wydatek” – zwrot towaru (+500 zł), nigdy zakup', () => {
    const t = tx({ kind: 'income', amount: 50000, bank: IN })
    expect(changedBy(t, { kind: 'kind', to: 'expense' })).toMatchObject({ kind: 'expense', amount: 50000 })
  })

  it('druga strona z banku (przelew przychodzący z `counterBank`) na „Wydatek” zostaje na plus', () => {
    const t = tx({ kind: 'transfer', amount: 20000, counterAccountId: XTB_WALLET_ACCOUNT_ID, bothSides: true, counterBank: row('k:cb', 'PRZELEW WEWNĘTRZNY WYCHODZĄCY') })
    expect(changedBy(t, { kind: 'kind', to: 'expense' })).toMatchObject({ kind: 'expense', amount: 20000 })
  })

  it('wypływ z banku na „Wpływ” nie pasuje (wpływ jest zawsze na plus) – pominięty; zwrot z banku na plus pasuje', async () => {
    const out = tx({ kind: 'expense', amount: -12000, bank: OUT })
    const refund = tx({ kind: 'expense', amount: 3000, bank: row('k:refund', 'ZWROT TOWARU') })
    load([out, refund])
    ops.tickOperations([out.id, refund.id], true)
    const plan = ops.bulkPlan([out.id, refund.id], { kind: 'kind', to: 'income' })
    expect(plan.skipped).toBe(1)
    expect(plan.before.map((t) => t.id)).toEqual([refund.id])
    expect(plan.after).toEqual([expect.objectContaining({ id: refund.id, kind: 'income', amount: 3000 })])
    // The preview says why it is left out.
    expect(skipReason(plan.change)).toBe('podzielone albo kwota z banku na minus – wpływ jest zawsze na plus')
    // The menu's „Wpływ”: none of only such operations fits – the item is off.
    expect(bulkApplies([out], { kind: 'kind', to: 'income' })).toBe(0)
    // Applied: the outflow stays an expense of its amount, the toast says how many were left out.
    expect(await ops.applyBulk(plan, 'na „Wpływ”')).toBe(true)
    expect(current(out.id)).toMatchObject({ kind: 'expense', amount: -12000 })
    expect(current(refund.id)).toMatchObject({ kind: 'income', amount: 3000 })
    expect(lastToast().text).toBe('Zmieniono rodzaj na „Wpływ”: 1 operacja, pominięte (zmiana do nich nie pasuje): 1.')
  })

  it('„Cofnij” zmiany przywraca wpływ z banku z jego kwotą i rodzajem', async () => {
    const t = tx({ kind: 'income', amount: 50000, bank: IN })
    load([t])
    ops.tickOperations([t.id], true)
    await ops.applyBulk(ops.bulkPlan([t.id], { kind: 'kind', to: 'trading' }), 'na „XTB (konto tradingowe)”')
    expect(current(t.id)).toMatchObject({ kind: 'trading', amount: 50000 })
    lastToast().action!.run()
    expect(current(t.id)).toMatchObject({ kind: 'income', amount: 50000 })
  })

  it('wpis ręczny (bez wiersza banku): znak idzie za rodzajem jak w edytorze – Q2 mówi o kwocie z banku', () => {
    expect(changedBy(tx({ kind: 'income', amount: 50000 }), { kind: 'kind', to: 'transfer', counterAccountId: null })).toMatchObject({ kind: 'transfer', amount: -50000 })
    expect(changedBy(tx({ kind: 'expense', amount: -12000 }), { kind: 'kind', to: 'income' })).toMatchObject({ kind: 'income', amount: 12000 })
  })
})

describe('R1-2: edytor nie zmienia rodzaju zadokowanej operacji (T657, D112 Q3)', () => {
  it('zadokowana wypłata z XTB: każdy inny rodzaj – odmowa z powodem, bez pytania; operacja i dokowanie bez zmian', () => {
    const t = tx({ kind: 'trading', amount: 300000, accountId: XTB_WALLET_ACCOUNT_ID, counterparty: 'XTB' })
    load([t], [{ id: 'D1', transactionId: t.id }])
    for (const k of ['transfer', 'expense', 'income', 'tax', 'loan', 'correction'] as const) {
      expect(ops.changeKind(t.id, k, false)).toBe(false)
      expect(current(t.id)).toEqual(t)
      expect(lastToast()).toMatchObject({ kind: 'error', text: REFUSAL })
    }
    expect(guard.useGuard.getState().asks).toHaveLength(0)
    expect(Object.keys(data.useData.getState().records.dockings)).toEqual(['D1'])
  })

  it('para z banku zadokowana: odmowa zamiast pytania o kwotę z banku', () => {
    const pair = tx({ kind: 'trading', amount: 300000, bank: row('k:xtb', 'PRZELEW ZEWNĘTRZNY PRZYCHODZĄCY') })
    load([pair], [{ id: 'D2', transactionId: pair.id }])
    expect(ops.changeKind(pair.id, 'transfer', false)).toBe(false)
    expect(guard.useGuard.getState().asks).toHaveLength(0)
    expect(current(pair.id)).toEqual(pair)
    expect(lastToast().text).toBe(REFUSAL)
  })

  it('ten sam rodzaj – bez odmowy; operacja bez dokowania zmienia rodzaj jak dotąd', () => {
    const t = tx({ kind: 'trading', amount: 300000, accountId: XTB_WALLET_ACCOUNT_ID })
    const free = tx({ kind: 'trading', amount: 300000, accountId: XTB_WALLET_ACCOUNT_ID })
    load([t, free], [{ id: 'D1', transactionId: t.id }])
    ops.changeKind(t.id, 'trading', false)
    expect(current(t.id).kind).toBe('trading')
    expect(ops.changeKind(free.id, 'income', false)).toBe(true)
    expect(current(free.id)).toMatchObject({ kind: 'income', amount: 300000 })
    expect(toasts().map((x) => x.text)).not.toContain(REFUSAL)
  })

  it('„Zmień mimo to” po dokowaniu, które przyszło w trakcie pytania – odmowa, rodzaj zostaje', () => {
    const pair = tx({ kind: 'trading', amount: 300000, bank: row('k:xtb2', 'PRZELEW ZEWNĘTRZNY PRZYCHODZĄCY') })
    load([pair])
    // Not docked yet: the bank's amount changes its sign – the question (F12).
    expect(ops.changeKind(pair.id, 'transfer', false)).toBe(false)
    const ask = guard.useGuard.getState().asks[0]!
    expect(ask.bankAmount).toBe(300000)
    dock('D3', pair.id)
    guard.answerGuard(ask.seq, true)
    expect(current(pair.id)).toEqual(pair)
    expect(lastToast().text).toBe(REFUSAL)
  })

  it('„Cofnij” zmiany rodzaju, gdy operację w międzyczasie zadokowano – odmowa, rodzaj zostaje', () => {
    const C1 = nextId()
    const paid = tx({ kind: 'expense', amount: -12000, containerId: C1, counterparty: 'XTB' })
    load([paid])
    // Out of the cargo into XTB: unlinked – said, with „Cofnij”.
    expect(ops.changeKind(paid.id, 'trading', false)).toBe(true)
    const undo = lastToast().action!.run
    dock('D4', paid.id)
    undo()
    expect(current(paid.id)).toMatchObject({ kind: 'trading', amount: -12000, containerId: null })
    expect(lastToast().text).toBe(REFUSAL)
  })

  it('reguła tytułu bez historii na otwartej zadokowanej: reguła zapamiętana, operacja zostaje swoim rodzajem', () => {
    const t = tx({ kind: 'trading', amount: 300000, accountId: XTB_WALLET_ACCOUNT_ID, title: 'ZASILENIE PORTFELA' })
    load([t], [{ id: 'D1', transactionId: t.id }])
    const input = { keyword: 'ZASILENIE PORTFELA', kind: 'transfer' as const, direction: null, categoryId: null, counterparty: null, refundable: false, household: false, memberId: null, counterAccountId: MBANK_ACCOUNT_ID, updateHistory: false }
    // The editor's patch as `TitleRuleAction` makes it (`patchCurrent` → `updateOperation`).
    const p: Partial<Transaction> = { kind: 'transfer', counterAccountId: MBANK_ACCOUNT_ID, categoryId: null, refundable: false, memberId: null }
    const rules = () => data.useData.getState().fi!.settings.import.rules
    const before = rules().length
    const res = applyTitleRule(input, t, () => {
      ops.updateOperation(t.id, (r) => ({ ...r, ...p }), false)
      return p
    })
    expect(res.ok).toBe(true)
    expect(current(t.id)).toEqual(t)
    expect(Object.keys(data.useData.getState().records.dockings)).toEqual(['D1'])
    expect(toasts().map((x) => x.text)).toContain(REFUSAL)
    // The rule is kept for the next imports (its own toast, with „Cofnij”).
    expect(rules()).toHaveLength(before + 1)
    expect(lastToast().text).toBe('Reguła dla tytułu „ZASILENIE PORTFELA” zapamiętana na przyszłość.')
  })
})

describe('R1 przeglądu G3: „Cofnij” zbiorczej zmiany rodzaju zostawia rodzaj zadokowanej od tego czasu (T657)', () => {
  /** The words of „Cofnij” that left docked ones as they are (`undoKept`'s, the reason – the editor's refusal). */
  const kept = (back: number, docked: number, changed = 0) =>
    `${back ? `Cofnięte operacje: ${back}; ` : 'Nic nie cofnięto – '}podzielone od tego czasu zostają, jak są: ${docked}${changed ? `; zmienione od tego czasu zostają, jak są: ${changed}` : ''}. ${REFUSAL}`

  it('dwie operacje na „XTB”, jedną zadokowano po zmianie: ona zostaje XTB, druga wraca; licznik i powód', async () => {
    const a = tx({ kind: 'expense', amount: -12000, counterparty: 'XTB' })
    const b = tx({ kind: 'expense', amount: -8000, counterparty: 'XTB' })
    load([a, b])
    ops.tickOperations([a.id, b.id], true)
    expect(await ops.applyBulk(ops.bulkPlan([a.id, b.id], { kind: 'kind', to: 'trading' }), 'na „XTB (konto tradingowe)”')).toBe(true)
    const undo = lastToast().action!.run
    dock('D5', a.id)
    undo()
    expect(current(a.id)).toMatchObject({ kind: 'trading', amount: -12000 })
    expect(current(b.id)).toMatchObject({ kind: 'expense', amount: -8000 })
    expect(Object.keys(data.useData.getState().records.dockings)).toEqual(['D5'])
    expect(lastToast()).toMatchObject({ kind: 'info', text: kept(1, 1) })
  })

  it('jedyna operacja zadokowana po zmianie: odmowa jak w edytorze, rodzaj zostaje', async () => {
    const t = tx({ kind: 'income', amount: 50000, bank: IN })
    load([t])
    ops.tickOperations([t.id], true)
    await ops.applyBulk(ops.bulkPlan([t.id], { kind: 'kind', to: 'trading' }), 'na „XTB (konto tradingowe)”')
    const undo = lastToast().action!.run
    dock('D6', t.id)
    undo()
    expect(current(t.id)).toMatchObject({ kind: 'trading', amount: 50000 })
    expect(lastToast()).toMatchObject({ kind: 'error', text: REFUSAL })
  })

  it('zadokowane i zmienione od tego czasu – każde policzone osobno; nic nie cofnięto', async () => {
    const a = tx({ kind: 'expense', amount: -12000 })
    const b = tx({ kind: 'expense', amount: -8000 })
    const c = tx({ kind: 'expense', amount: -5000 })
    load([a, b, c])
    ops.tickOperations([a.id, b.id, c.id], true)
    await ops.applyBulk(ops.bulkPlan([a.id, b.id, c.id], { kind: 'kind', to: 'trading' }), 'na „XTB (konto tradingowe)”')
    const undo = lastToast().action!.run
    dock('D7', a.id)
    dock('D8', b.id)
    data.updateRecord('transactions', c.id, (r) => ({ ...r, kind: 'income', amount: 5000 }))
    undo()
    expect([current(a.id).kind, current(b.id).kind, current(c.id).kind]).toEqual(['trading', 'trading', 'income'])
    expect(lastToast()).toMatchObject({ kind: 'info', text: kept(0, 2, 1) })
  })

  it('zmiana bez rodzaju (data) – „Cofnij” zadokowanej od tego czasu przywraca jak dotąd', async () => {
    const t = tx({ kind: 'trading', amount: 300000, accountId: XTB_WALLET_ACCOUNT_ID })
    load([t])
    ops.tickOperations([t.id], true)
    await ops.applyBulk(ops.bulkPlan([t.id], { kind: 'shift', days: 1 }), '')
    expect(current(t.id).date).toBe('2026-10-15')
    const undo = lastToast().action!.run
    dock('D9', t.id)
    undo()
    expect(current(t.id)).toMatchObject({ kind: 'trading', date: '2026-10-14' })
    expect(toasts().map((x) => x.text)).not.toContain(REFUSAL)
  })

  it('reguła tytułu z historią: „Cofnij” zdejmuje regułę, zadokowana od tego czasu zostaje rodzajem reguły', async () => {
    const a = tx({ date: '2024-03-01', kind: 'expense', amount: 1000, title: 'Zwrot od ubezpieczyciela' })
    const b = tx({ date: '2025-03-01', kind: 'expense', amount: 1000, title: 'Zwrot od ubezpieczyciela' })
    load([a, b])
    const rules = () => data.useData.getState().fi!.settings.import.rules
    const before = rules().length
    applyTitleRule({ keyword: 'ubezpieczyciel', kind: 'income', direction: 'in', updateHistory: true })
    useBulkPreview.getState().preview!.apply!()
    await vi.waitFor(() => expect(current(b.id).kind).toBe('income'))
    const undo = lastToast().action!.run
    dock('D10', b.id)
    undo()
    expect(current(a.id)).toMatchObject({ kind: 'expense', amount: 1000 })
    expect(current(b.id)).toMatchObject({ kind: 'income', amount: 1000 })
    expect(rules()).toHaveLength(before)
    expect(lastToast()).toMatchObject({ kind: 'info', text: kept(1, 1) })
  })
})
