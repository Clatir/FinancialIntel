// EKR-2: „Cofnij” archiwizacji celu i przeniesienia jego środków nie nadpisuje zmian celu zrobionych po tym działaniu (T418)
import { expect, it, vi } from 'vitest'
import type { RecordEntry, Snapshot } from '../../src/shared/api'
import type { Goal } from '../../src/shared/schema'

const saved = <T,>(r: T): RecordEntry<T> => ({ record: r, relPath: 'x.json', readOnly: false })
const api = {
  saveRecord: vi.fn(async (_c: string, r: unknown) => saved(r)),
  saveRecords: vi.fn(async (_c: string, rs: unknown[]) => rs.map((r) => ({ ok: true, entry: saved(r) }))),
  saveSettings: vi.fn(async (f: unknown) => f),
  deleteRecord: vi.fn(async () => ({ ok: true as const })),
  deleteRecords: vi.fn(async (_c: string, ids: string[]) => ids.map((id) => ({ id }))),
  historyKeep: vi.fn(async () => undefined),
  importBackup: vi.fn(async () => ''),
  unlockReadOnlyFiles: vi.fn(async () => 0),
  rescan: vi.fn(async () => null)
}
vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => undefined, removeItem: () => undefined })
vi.stubGlobal('window', { fi: api })

const data = await import('../../src/renderer/store/data')
const ui = await import('../../src/renderer/store/ui')
const actions = await import('../../src/renderer/features/starmap/actions')
const { createDefaultSettings } = await import('../../src/shared/defaults')
const { COLLECTIONS } = await import('../../src/shared/paths')
const { goalSchema, SCHEMA_VERSION } = await import('../../src/shared/schema')

const AT = '2026-10-15T10:00:00.000Z'
let seq = 0
const nextId = () => `01KEKR${String(++seq).padStart(20, '0')}`

function openStore(goals: Goal[]): void {
  const fi = createDefaultSettings(AT)
  const records = Object.fromEntries(COLLECTIONS.map((c) => [c, []])) as unknown as Snapshot['records']
  records.goals = goals.map((r) => ({ record: r, relPath: `goals/${r.id}.json`, readOnly: false }))
  data.applySnapshot({
    fi,
    records,
    problems: [],
    conflicts: [],
    status: {
      dataDir: '/dane',
      available: true,
      readOnly: false,
      readOnlyReason: null,
      folderSchemaVersion: 1,
      appSchemaVersion: 1,
      otherMachines: [],
      migratedFrom: null,
      backupPath: null
    },
    loadMs: 0
  })
  ui.useUi.setState({ toasts: [] })
}

const lastUndo = () => {
  const t = [...ui.useUi.getState().toasts].reverse().find((x) => x.action?.label === 'Cofnij')
  expect(t).toBeDefined()
  return t!.action!.run
}
const goalNow = (id: string) => data.useData.getState().records.goals[id]!.record

const goal = (over: Partial<Goal> = {}): Goal =>
  goalSchema.parse({ schemaVersion: SCHEMA_VERSION, id: nextId(), createdAt: AT, updatedAt: AT, name: 'Wakacje', target: 500000, priority: 1, source: 'own', ...over })

it('EKR-2: „Cofnij” celu zmienionego od działania nie nadpisuje tej zmiany (jak każde inne „Cofnij”, T418)', () => {
  // 1. An archived goal: its money moved to the shields, then the goal brought back (przywróć) while the toast is shown.
  const g1 = goal({ archived: true })
  openStore([g1])
  actions.moveGoalMoney(g1, 'shields', 120000)
  const undoMove = lastUndo()
  actions.archiveGoal(goalNow(g1.id), false)
  expect(goalNow(g1.id).archived).toBe(false)
  undoMove()
  // The goal brought back stays brought back.
  expect(goalNow(g1.id).archived).toBe(false)

  // 2. A goal archived with its money to the shields; its target changed since (here: as another computer's change arrives).
  const g2 = goal()
  openStore([g2])
  actions.archiveGoal(g2, true, { to: 'shields', amount: 80000 })
  const undoArchive = lastUndo()
  data.updateRecord('goals', g2.id, (r) => ({ ...r, target: 650000, note: 'droższy hotel', updatedAt: new Date().toISOString() }))
  undoArchive()
  expect(goalNow(g2.id).target).toBe(650000)
  expect(goalNow(g2.id).note).toBe('droższy hotel')
})

it('EKR-2: „Cofnij” celu niezmienionego od działania przywraca go', () => {
  const g = goal()
  openStore([g])
  actions.archiveGoal(g, true, { to: 'shields', amount: 80000 })
  lastUndo()()
  expect(goalNow(g.id).archived).toBe(false)
  expect(goalNow(g.id).transfers ?? []).toEqual([])
  actions.moveGoalMoney(goalNow(g.id), 'shields', 50000)
  lastUndo()()
  expect(goalNow(g.id).transfers ?? []).toEqual([])
})
