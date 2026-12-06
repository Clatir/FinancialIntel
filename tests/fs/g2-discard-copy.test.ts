import { promises as fs } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { ConflictChangedError, type DataStore } from '../../src/main/datastore/store'
import { serializeRecord } from '@shared/records'
import type { Transaction } from '@shared/schema'
import { exists, freshStore, sampleTransaction } from './helpers'

/**
 * A record removed on a computer and changed on the phone (D112 Q1, T640): the phone's change comes as a copy
 * `…-telefon-<czas>.json` without its original. Synchronizacja lets the removal stand (review R1 of G2-4): the copy to the
 * bin, its version to the history as a removal – the record stays among „Usunięte wpisy” (restorable); the card says what
 * happened, not „at the same time”.
 */
const STAMP = '20261021T101500Z'
const write = (store: DataStore, rel: string, text: string) => fs.writeFile(join(store.root, ...rel.split('/')), text)
const abs = (store: DataStore, rel: string) => join(store.root, ...rel.split('/'))

/** The computer removed the operation; the phone's change of it came as a copy (amount −11 zł). */
async function removedHereChangedOnPhone(store: DataStore) {
  const { entry } = await store.saveRecord('transactions', sampleTransaction({ note: 'duplikat', amount: -1100 }))
  await store.deleteRecord('transactions', entry.record.id)
  const copyRel = entry.relPath.replace(/\.json$/, `-telefon-${STAMP}.json`)
  const phone: Transaction = { ...entry.record, amount: -1111, note: 'z telefonu', updatedAt: '2026-10-21T10:00:00.000Z', updatedBy: 'iPhone' }
  await write(store, copyRel, serializeRecord('transactions', phone))
  const change = await store.refresh()
  const shown = change!.conflicts.find((c) => c.id === copyRel)!
  return { entry, copyRel, phone, shown, seen: { canonical: shown.canonical.mtimeMs, copy: shown.copy.mtimeMs } }
}

describe('R1 G2-4 (D112 Q1): kopia z telefonu bez oryginału – usunięcie zatwierdzone na komputerze', () => {
  it('karta mówi „usunięte na komputerze, zmienione na telefonie”; oryginał oznaczony jako brak pliku', async () => {
    const store = await freshStore()
    const { shown } = await removedHereChangedOnPhone(store)
    expect(shown).toMatchObject({ type: 'copy', kind: 'transactions', source: 'usunięte na komputerze, zmienione na telefonie' })
    expect(shown.canonical).toMatchObject({ record: null, error: 'Brak pliku oryginalnego', missing: true })
    expect(shown.copy.missing).toBeUndefined()
  })

  it('kontrola: kopia z telefonu przy istniejącym oryginale – jak dotąd „w tym samym czasie”, oryginał nie jest brakiem', async () => {
    const store = await freshStore()
    const { entry } = await store.saveRecord('transactions', sampleTransaction({ amount: -1100 }))
    const copyRel = entry.relPath.replace(/\.json$/, `-telefon-${STAMP}.json`)
    await write(store, copyRel, serializeRecord('transactions', { ...entry.record, amount: -1111 }))
    const c = (await store.refresh())!.conflicts.find((x) => x.id === copyRel)!
    expect(c.source).toBe('zmiana z telefonu w tym samym czasie co na komputerze')
    expect(c.canonical.missing).toBeUndefined()
    // Nothing to discard here: the choice is between the two versions.
    await expect(store.discardCopy(copyRel, { canonical: c.canonical.mtimeMs, copy: c.copy.mtimeMs })).rejects.toThrow(/Oryginał jest w folderze/)
    expect(await exists(abs(store, copyRel))).toBe(true)
  })

  it('„Usuń kopię”: kopia do Kosza, wpis zostaje usunięty, wersja z telefonu w historii jako usunięcie (do przywrócenia)', async () => {
    const store = await freshStore()
    const { entry, copyRel, seen } = await removedHereChangedOnPhone(store)
    // „Zachowaj oryginał” stays refused (B45): there is no original – the new action is the explicit one.
    await expect(store.resolveConflict(copyRel, 'canonical', seen)).rejects.toThrow(/Oryginału nie ma/)
    const change = await store.discardCopy(copyRel, seen)
    expect(change!.conflicts).toEqual([])
    expect(await exists(abs(store, copyRel))).toBe(false)
    const snap = await store.snapshot()
    expect(snap.conflicts).toEqual([])
    expect(snap.records.transactions.map((e) => e.record.id)).not.toContain(entry.record.id)
    // Still among „Usunięte wpisy” – now with the phone's version (restorable, nothing lost).
    const deleted = await store.historyDeleted('transactions')
    expect(deleted.map((d) => [d.id, d.reason, (d.record as Transaction).amount])).toEqual([[entry.record.id, 'delete', -1111]])
    const versions = (await store.historyList('transactions', entry.record.id)).map((e) => e.reason)
    expect(versions).toEqual(['delete', 'delete'])
  })

  it('oryginał wrócił na dysk po pokazaniu karty (OneDrive, watcher jeszcze nie wie) – odmowa, kopia zostaje', async () => {
    const store = await freshStore()
    const { entry, copyRel, seen } = await removedHereChangedOnPhone(store)
    await write(store, entry.relPath, serializeRecord('transactions', { ...entry.record, note: 'przywrócony gdzie indziej' }))
    await expect(store.discardCopy(copyRel, seen)).rejects.toBeInstanceOf(ConflictChangedError)
    expect(await exists(abs(store, copyRel))).toBe(true)
    expect((await store.historyList('transactions', entry.record.id)).map((e) => e.reason)).toEqual(['delete'])
  })

  it('wpis tego id jest w folderze pod inną ścieżką (data zmieniona na komputerze) – kopia odrzucona jako wersja, nie usunięcie', async () => {
    const store = await freshStore()
    const t = sampleTransaction({ amount: -1100 })
    const { entry } = await store.saveRecord('transactions', t)
    const copyRel = entry.relPath.replace(/\.json$/, `-telefon-${STAMP}.json`)
    await store.saveRecord('transactions', { ...entry.record, date: '2026-03-18' })
    await write(store, copyRel, serializeRecord('transactions', { ...entry.record, amount: -1111 }))
    const c = (await store.refresh())!.conflicts.find((x) => x.id === copyRel)!
    expect(c.canonical.missing).toBe(true)
    await store.discardCopy(copyRel, { canonical: c.canonical.mtimeMs, copy: c.copy.mtimeMs })
    expect((await store.snapshot()).records.transactions.map((e) => [e.record.id, e.record.date])).toEqual([[t.id, '2026-03-18']])
    expect((await store.historyList('transactions', t.id)).map((e) => e.reason)).toContain('discarded')
    expect(await store.historyDeleted('transactions')).toEqual([])
  })

  it('kopia w nowszym formacie – odmowa (nie ta wersja decyduje), plik zostaje', async () => {
    const store = await freshStore()
    const { entry, copyRel } = await removedHereChangedOnPhone(store)
    await write(store, copyRel, JSON.stringify({ ...entry.record, schemaVersion: 99, extra: 1 }, null, 2))
    const c = (await store.refresh())!.conflicts.find((x) => x.id === copyRel)!
    await expect(store.discardCopy(copyRel, { canonical: c.canonical.mtimeMs, copy: c.copy.mtimeMs })).rejects.toThrow(/nowsza wersja/)
    expect(await exists(abs(store, copyRel))).toBe(true)
  })

  it('nieudane przeniesienie do Kosza – kopia zostaje, w historii nie ma nowej wersji (jak B9)', async () => {
    const store = await freshStore()
    const { entry, copyRel, seen } = await removedHereChangedOnPhone(store)
    ;(store as unknown as { opts: { trash: (p: string) => Promise<void> } }).opts.trash = async () => {
      throw Object.assign(new Error('EBUSY: resource busy or locked'), { code: 'EBUSY' })
    }
    await expect(store.discardCopy(copyRel, seen)).rejects.toThrow(/EBUSY|zajęty/)
    expect(await exists(abs(store, copyRel))).toBe(true)
    expect((await store.historyList('transactions', entry.record.id)).map((e) => e.reason)).toEqual(['delete'])
    expect((await store.snapshot()).conflicts.map((c) => c.id)).toEqual([copyRel])
  })
})
