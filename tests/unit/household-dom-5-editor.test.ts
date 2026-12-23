// DOM-5 in the operation's editor (computer and phone – the phone draws the same `OperationEditor`): a member's goods
// returned as a line of a receipt of a negative sum get the choice of the purchase („Zwrot do zakupu …”, the sure one
// offered) – before, the editor showed only the purchase's state for an outgoing operation and `repaymentShares` gave
// nothing for it. The renderer is loaded by a path in a variable (no type check of the window's files here – as
// `gc-ui-fixes.test.ts`).
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import type { FolderStatus, Snapshot } from '@shared/api'
import { createDefaultSettings } from '@shared/defaults'
import { COLLECTIONS } from '@shared/paths'
import { balanceSchema, defaultCategoryId, MBANK_ACCOUNT_ID, monthPlanSchema, SCHEMA_VERSION, transactionSchema, type HouseholdMember, type SettingsFile, type Split, type Transaction } from '@shared/schema'

// React and the stores only by a path in a variable: their types stay out of this project's (the node one's) program.
const loadModule = (p: string): Promise<Record<string, unknown>> => import(p) as Promise<Record<string, unknown>>
type Store = { subscribe: (fn: () => void) => () => void; getState: () => unknown }

vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => undefined, removeItem: () => undefined })
vi.stubGlobal('window', Object.assign(new EventTarget(), { fi: {} }))

// `renderToStaticMarkup` reads a zustand store through its server snapshot – here the state of now.
vi.mock('zustand', async (importOriginal) => {
  const z = (await importOriginal()) as { createStore: (init: unknown) => Store }
  const reactPath = 'react'
  const { useSyncExternalStore } = (await import(reactPath)) as { useSyncExternalStore: (subscribe: Store['subscribe'], get: () => unknown, server: () => unknown) => unknown }
  const create = (init: unknown) => {
    const store = z.createStore(init)
    const hook = (selector: (s: unknown) => unknown = (s) => s) => useSyncExternalStore(store.subscribe, () => selector(store.getState()), () => selector(store.getState()))
    return Object.assign(hook, store)
  }
  return { ...z, create }
})

const React = (await loadModule('react')) as { createElement: (type: unknown, props: unknown) => unknown }
// The tsx files of the app use the automatic JSX runtime; Vitest's own transform wants `React` in scope.
;(globalThis as { React?: unknown }).React = React
const { renderToStaticMarkup } = (await loadModule('react-dom/server')) as { renderToStaticMarkup: (element: unknown) => string }
const data = (await loadModule('@renderer/store/data')) as { applySnapshot: (snapshot: Snapshot) => void }
const { RepaymentPicker } = (await loadModule('@renderer/features/household/Repayments')) as { RepaymentPicker: unknown }
const createElement = React.createElement

const zl = (v: number) => Math.round(v * 100)
const AT = '2026-01-01T00:00:00.000Z'
let seq = 0
const nextId = () => `01KD0M5E00000000000000${String(++seq).padStart(4, '0')}`
const base = () => ({ schemaVersion: SCHEMA_VERSION, id: nextId(), createdAt: AT, updatedAt: AT })
const GROCERIES = defaultCategoryId(1, 1)
const MAMA = `01KMEM${'0'.repeat(19)}1`
const person = (id: string, name: string): HouseholdMember => ({ id, name, bankNames: [], inflow: 'ask', archived: false, via: null, opening: { owed: 0, deposit: 0 } })
const tx = (date: string, amount: number, over: Partial<Transaction> = {}): Transaction => transactionSchema.parse({ ...base(), date, accountId: MBANK_ACCOUNT_ID, amount, ...over })

function open(transactions: Transaction[]): void {
  const fi: SettingsFile = createDefaultSettings(AT)
  const records = Object.fromEntries(COLLECTIONS.map((c) => [c, []])) as unknown as Snapshot['records']
  const entry = <T extends { id: string }>(record: T) => ({ record, relPath: `${record.id}.json`, readOnly: false })
  records.transactions = transactions.map(entry)
  records.balances = [entry(balanceSchema.parse({ ...base(), date: '2026-10-01', accountId: MBANK_ACCOUNT_ID, kind: 'opening', amount: zl(27640) }))]
  records.months = [entry(monthPlanSchema.parse({ ...base(), month: '2026-10', salary: zl(4000) }))]
  const status: FolderStatus = { dataDir: '/dane-dom-5', available: true, readOnly: false, readOnlyReason: null, folderSchemaVersion: 1, appSchemaVersion: 1, otherMachines: [], migratedFrom: null, backupPath: null }
  const settings = {
    ...fi.settings,
    budget: { start: '2026-10-01', initial: { shields: zl(12640), hull: zl(15000), goals: {} } },
    household: { ...fi.settings.household, since: null, assignFrom: null, members: [...fi.settings.household.members, person(MAMA, 'Mama')] }
  }
  data.applySnapshot({ fi: { ...fi, settings }, records, problems: [], conflicts: [], status, loadMs: 0 })
}

// Mama's purchase P 50 zł at „Sklep”; later a receipt there of −80 zł: my line −100 zł, Mama's +20 zł (her goods returned).
const p = tx('2026-10-02', -zl(50), { categoryId: GROCERIES, refundable: true, memberId: MAMA, counterparty: 'Sklep' })
const lines: Split[] = [
  { id: nextId(), amount: -zl(100), categoryId: GROCERIES, refundable: false, memberId: null, advance: false, note: '' },
  { id: nextId(), amount: zl(20), categoryId: GROCERIES, refundable: true, memberId: MAMA, advance: false, note: '' }
]
const receipt = tx('2026-10-10', -zl(80), { categoryId: GROCERIES, counterparty: 'Sklep', splits: lines })

describe('DOM-5 w edytorze operacji: zwrot do zakupu przy paragonie z ujemną sumą', () => {
  it('wybór zakupu Mamy z pewnym dopasowaniem (ten sam sklep); zwykły zakup – nic', () => {
    open([p, receipt])
    const html = renderToStaticMarkup(createElement(RepaymentPicker, { t: receipt, patch: () => undefined }))
    expect(html).toContain('data-testid="repayment-picker"')
    expect(html).toContain('data-member="Mama"')
    expect(html).toContain('Zwrot do zakupu Mama:')
    expect(html).toContain('Pasuje: 02.10 Sklep')
    expect(renderToStaticMarkup(createElement(RepaymentPicker, { t: p, patch: () => undefined }))).toBe('')
  })

  it('edytor pokazuje wybór także przy operacji wychodzącej (obok stanu zakupu)', () => {
    const editor = readFileSync(resolve(__dirname, '../../src/renderer/features/operations/OperationEditor.tsx'), 'utf8')
    expect(editor).toContain('{outgoing && <PurchaseRepaid t={t} />}')
    expect(editor).not.toMatch(/outgoing \? <PurchaseRepaid/)
    expect(editor).toMatch(/\n\s*<RepaymentPicker t=\{t\} patch=\{patch\} \/>\n/)
  })
})
