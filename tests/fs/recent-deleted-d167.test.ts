import { promises as fs } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { HISTORY_DIR } from '../../src/main/datastore/history'
import { DataStore } from '../../src/main/datastore/store'
import { freshStore, sampleGoal, sampleTransaction, tempDir } from './helpers'

// O4 (D167): dziesięć ostatnio usuniętych widać od razu – z historii czytane tylko one (na OneDrive bywa duża).
afterEach(() => vi.restoreAllMocks())

/** A store whose clock steps a minute with every version, so the deletions are in order. */
async function withDeleted(n: number) {
  await freshStore()
  const root = join(tempDir(), 'dane')
  const { createDefaultSettings } = await import('@shared/defaults')
  await DataStore.initialize(root, createDefaultSettings('2026-01-01T00:00:00.000Z'))
  let at = Date.parse('2026-03-01T10:00:00.000Z')
  const store = new DataStore(root, { machineName: 'TEST-PC', now: () => new Date((at += 60_000)).toISOString() })
  await store.open()
  const list = Array.from({ length: n }, (_, i) => sampleTransaction({ note: `nr ${i + 1}` }))
  await store.saveRecords('transactions', list)
  for (const t of list) await store.deleteRecords('transactions', [t.id])
  return { store, list }
}

describe('ostatnio usunięte wpisy', () => {
  it('najnowsze dziesięć ze wszystkich rodzajów, z liczbą wszystkich; czytane tylko one', async () => {
    const { store } = await withDeleted(14)
    const goal = sampleGoal({ name: 'Rower' })
    await store.saveRecords('goals', [goal])
    await store.deleteRecords('goals', [goal.id])
    const read = vi.spyOn(fs, 'readFile')
    const recent = await store.historyRecentDeleted(10)
    expect(recent.total).toBe(15)
    expect(recent.items).toHaveLength(10)
    expect(recent.items[0]).toMatchObject({ kind: 'goals', id: goal.id, record: { name: 'Rower' } })
    expect(recent.items.slice(1).map((d) => (d.record as { note: string }).note)).toEqual(['nr 14', 'nr 13', 'nr 12', 'nr 11', 'nr 10', 'nr 9', 'nr 8', 'nr 7', 'nr 6'])
    expect(read.mock.calls.filter(([p]) => String(p).includes(HISTORY_DIR))).toHaveLength(10)
  })

  it('przywrócony wpis znika z listy; brak historii – nic', async () => {
    const { store, list } = await withDeleted(2)
    const [last] = (await store.historyRecentDeleted(10)).items
    expect(last!.id).toBe(list[1]!.id)
    await store.historyRestore('transactions', last!.id, last!.file)
    expect(await store.historyRecentDeleted(10)).toMatchObject({ total: 1, items: [{ id: list[0]!.id }] })
    expect(await (await freshStore()).historyRecentDeleted(10)).toEqual({ items: [], total: 0 })
  })

  it('jedna wersja nieczytelna – pozostałe widać, a liczba wszystkich ją liczy', async () => {
    const { store, list } = await withDeleted(12)
    const bad = list[11]!
    const dir = join(store.root, HISTORY_DIR, 'transactions', bad.id)
    for (const name of await fs.readdir(dir)) await fs.writeFile(join(dir, name), '{ urwany')
    const recent = await store.historyRecentDeleted(10)
    expect(recent.total).toBe(12)
    expect(recent.items).toHaveLength(10)
    expect(recent.items.map((d) => d.id)).not.toContain(bad.id)
  })

  it('liczba z zewnątrz przycięta do rozsądnej', async () => {
    const { store } = await withDeleted(3)
    expect((await store.historyRecentDeleted(-4)).items).toHaveLength(1)
    expect((await store.historyRecentDeleted(Number.NaN)).items).toHaveLength(3)
  })
})
