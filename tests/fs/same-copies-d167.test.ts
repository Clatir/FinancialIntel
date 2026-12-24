import { promises as fs } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { DataStore } from '../../src/main/datastore/store'
import { TrashRefusedError } from '../../src/main/datastore/trash'
import { serializeRecord } from '@shared/records'
import type { Transaction } from '@shared/schema'
import { exists, freshStore, sampleTransaction, tempDir } from './helpers'

/**
 * O2 (D167, T1030): a conflict copy holding exactly what its original holds – only the save stamps differ – goes by itself:
 * the file to the bin, its version to the history, the original untouched. Any real difference, an unreadable file or a
 * version of a newer app stays for the user.
 */
const abs = (store: DataStore, rel: string) => join(store.root, ...rel.split('/'))
const LATER = '2026-03-21T10:00:00.000Z'

async function withCopies(store: DataStore, copies: Array<Partial<Transaction> & Record<string, unknown>>, over: Partial<Transaction> = {}) {
  const { entry } = await store.saveRecord('transactions', sampleTransaction({ counterparty: 'Biedronka', amount: -14830, note: 'zakupy', ...over }))
  const rels: string[] = []
  for (const [i, patch] of copies.entries()) {
    const rel = entry.relPath.replace('.json', `-LAPTOP${i ? `-${i + 1}` : ''}.json`)
    await fs.writeFile(abs(store, rel), serializeRecord('transactions', { ...entry.record, updatedAt: LATER, updatedBy: 'LAPTOP', ...patch } as Transaction))
    rels.push(rel)
  }
  await store.refresh()
  return { entry, rels, text: await fs.readFile(abs(store, entry.relPath), 'utf8') }
}
const discardedOf = async (store: DataStore, id: string) => (await store.historyList('transactions', id)).filter((e) => e.reason === 'discarded')

describe('kopia o identycznej treści znika sama (O2)', () => {
  it('ta sama treść: kopia do Kosza, wersja w historii, oryginał nietknięty; powtórka nic nie robi', async () => {
    const store = await freshStore()
    const { entry, rels, text } = await withCopies(store, [{}])
    expect((await store.snapshot()).conflicts).toHaveLength(1)
    const { discarded, changes } = await store.discardSameCopies()
    expect(discarded).toEqual([{ kind: 'transactions', id: entry.record.id, at: expect.stringMatching(/^\d{4}-/), by: 'TEST-PC' }])
    expect(changes.at(-1)!.conflicts).toEqual([])
    // The record itself did not change: nothing of it goes to the window as a change.
    expect(changes.at(-1)!.upserts).toEqual([])
    expect(await exists(abs(store, rels[0]!))).toBe(false)
    expect(await fs.readFile(abs(store, entry.relPath), 'utf8')).toBe(text)
    const kept = await discardedOf(store, entry.record.id)
    expect(kept).toHaveLength(1)
    expect(await store.historyRead('transactions', entry.record.id, kept[0]!.file)).toMatchObject({ note: 'zakupy', updatedBy: 'LAPTOP' })
    expect(await store.discardSameCopies()).toEqual({ discarded: [], changes: [] })
    expect(await discardedOf(store, entry.record.id)).toHaveLength(1)
  })

  it('jakakolwiek różnica – też jeden znak notatki albo pole nieznane tej wersji – zostaje do decyzji; identyczna obok niej znika', async () => {
    const store = await freshStore()
    const { rels } = await withCopies(store, [{ note: 'zakupy ' }, {}, { nowePole: 1 }])
    const { discarded } = await store.discardSameCopies()
    expect(discarded).toHaveLength(1)
    expect((await store.snapshot()).conflicts.map((c) => c.id).sort()).toEqual([rels[0], rels[2]].sort())
    expect(await Promise.all(rels.map((r) => exists(abs(store, r))))).toEqual([true, false, true])
  })

  it('nowszy format, plik nieczytelny i kopia bez oryginału: nigdy sama', async () => {
    const store = await freshStore()
    const newer = await withCopies(store, [{ schemaVersion: 99 }])
    const broken = await withCopies(store, [{}], { date: '2026-03-17' })
    await fs.writeFile(abs(store, broken.rels[0]!), '{"uszkodzony')
    const alone = await withCopies(store, [{}], { date: '2026-03-18' })
    await fs.rm(abs(store, alone.entry.relPath))
    await store.refresh()
    expect((await store.discardSameCopies()).discarded).toEqual([])
    for (const x of [newer, broken, alone]) expect(await exists(abs(store, x.rels[0]!))).toBe(true)
  })

  it('kopia zmieniona na dysku po ostatnim odczycie (OneDrive) – nic nie znika, okno dostaje jej nową treść', async () => {
    const store = await freshStore()
    const { entry, rels } = await withCopies(store, [{}])
    await fs.writeFile(abs(store, rels[0]!), serializeRecord('transactions', { ...entry.record, note: 'poprawione na laptopie', updatedAt: '2026-03-21T11:00:00.000Z', updatedBy: 'LAPTOP' }))
    const { discarded, changes } = await store.discardSameCopies()
    expect(discarded).toEqual([])
    expect(await exists(abs(store, rels[0]!))).toBe(true)
    expect((changes[0]!.conflicts[0]!.copy.record as Transaction).note).toBe('poprawione na laptopie')
    expect(await discardedOf(store, entry.record.id)).toEqual([])
  })

  it('dwa komputery naraz: drugi zastaje kopię już zabraną – bez błędu i bez utraty wpisu', async () => {
    const store = await freshStore()
    const { entry, rels } = await withCopies(store, [{}])
    const other = new DataStore(store.root, { machineName: 'LAPTOP' })
    await other.open()
    expect((await store.discardSameCopies()).discarded).toHaveLength(1)
    // The other computer's scan still has the copy in memory; its file is gone.
    expect((await other.discardSameCopies()).discarded).toEqual([])
    expect(await exists(abs(store, rels[0]!))).toBe(false)
    for (const s of [store, other]) {
      const snap = await s.snapshot()
      expect(snap.conflicts).toEqual([])
      expect(snap.records.transactions.map((e) => e.record.id)).toEqual([entry.record.id])
    }
  })

  it('Kosz odmawia: kopia zostaje w folderze i na liście, a powtórka nie mnoży wersji w historii', async () => {
    const root = join(tempDir(), 'dane')
    await freshStore(root)
    const store = new DataStore(root, { machineName: 'TEST-PC', trash: async () => Promise.reject(new TrashRefusedError('kopia', new Error('brak Kosza'))) })
    await store.open()
    const { entry, rels } = await withCopies(store, [{}])
    for (let i = 0; i < 2; i++) expect((await store.discardSameCopies()).discarded).toEqual([])
    expect(await exists(abs(store, rels[0]!))).toBe(true)
    expect((await store.snapshot()).conflicts).toHaveLength(1)
    expect(await discardedOf(store, entry.record.id)).toHaveLength(1)
  })

  it('ustawienia (fi.json): identyczna kopia znika, ustawienia zostają', async () => {
    const store = await freshStore()
    const text = await fs.readFile(join(store.root, 'fi.json'), 'utf8')
    await fs.writeFile(join(store.root, 'fi-LAPTOP.json'), JSON.stringify({ ...JSON.parse(text), updatedAt: LATER, updatedBy: 'LAPTOP' }))
    await store.refresh()
    const { discarded } = await store.discardSameCopies()
    expect(discarded).toMatchObject([{ kind: 'fi' }])
    expect(await fs.readFile(join(store.root, 'fi.json'), 'utf8')).toBe(text)
    expect(await exists(join(store.root, 'fi-LAPTOP.json'))).toBe(false)
  })
})
