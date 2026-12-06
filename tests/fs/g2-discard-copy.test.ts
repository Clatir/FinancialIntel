import { promises as fs } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { ConflictChangedError, type DataStore } from '../../src/main/datastore/store'
import { copyDiscardable } from '@shared/conflicts'
import { deletedBankRows } from '@shared/import/deleted'
import { serializeRecord } from '@shared/records'
import type { Transaction } from '@shared/schema'
import { deletionKept } from '@shared/history'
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

/** An operation from the bank (its row's key keeps a deleted one out of the next import – T39). */
const KEY = 'mbank|2026-03-16|-1100|BIEDRONKA'
const fromBank = () =>
  sampleTransaction({ amount: -1100, bank: { format: 'mbank', key: KEY, description: 'ZAKUP', counterparty: 'BIEDRONKA', operation: 'ZAKUP PRZY UŻYCIU KARTY', category: '', pending: false, importedAt: '2026-03-17T08:00:00.000Z' } })

/** The operation deleted here with `reason`, the phone's change of it come as a copy (as `removedHereChangedOnPhone`). */
async function deletedThenPhone(store: DataStore, reason: 'delete' | 'undo' | 'import') {
  const { entry } = await store.saveRecord('transactions', fromBank())
  await store.deleteRecords('transactions', [entry.record.id], reason)
  const copyRel = entry.relPath.replace(/\.json$/, `-telefon-${STAMP}.json`)
  await write(store, copyRel, serializeRecord('transactions', { ...entry.record, amount: -1111, updatedAt: '2026-10-21T10:00:00.000Z', updatedBy: 'iPhone' }))
  const shown = (await store.refresh())!.conflicts.find((c) => c.id === copyRel)!
  return { id: entry.record.id, copyRel, seen: { canonical: shown.canonical.mtimeMs, copy: shown.copy.mtimeMs } }
}

describe('R2 G2-1 (T646): „Usuń kopię” zachowuje, kto usunął wpis', () => {
  it('wpis cofnięty z importem (undo): wersja kopii też „undo” – ponowny import przynosi wiersz (T39)', async () => {
    const store = await freshStore()
    const { id, copyRel, seen } = await deletedThenPhone(store, 'undo')
    await store.discardCopy(copyRel, seen)
    const deleted = await store.historyDeleted('transactions')
    expect(deleted.map((d) => [d.id, d.reason, (d.record as Transaction).amount])).toEqual([[id, 'undo', -1111]])
    expect(deletedBankRows(deleted, [], new Set()).keys.has(KEY)).toBe(false)
  })

  it('wpis usunięty przez import (byImport): wersja kopii też byImport – nie liczy się jako usunięcie użytkownika', async () => {
    const store = await freshStore()
    const { id, copyRel, seen } = await deletedThenPhone(store, 'import')
    await store.discardCopy(copyRel, seen)
    const deleted = await store.historyDeleted('transactions')
    expect(deleted.map((d) => [d.id, d.reason, d.byImport, (d.record as Transaction).amount])).toEqual([[id, 'delete', true, -1111]])
    // Its key stays out, as the import's deletion keeps it; no row of the user's deletion (AF-1).
    expect(deletedBankRows(deleted, [], new Set()).rows).toEqual([])
  })

  it('wpis usunięty przez użytkownika: wersja kopii to usunięcie (klucz zostaje poza importem), ale „Cofnij” tamtego usunięcia jej nie bierze (fromCopy)', async () => {
    const store = await freshStore()
    const { id, copyRel, seen } = await deletedThenPhone(store, 'delete')
    await store.discardCopy(copyRel, seen)
    const deleted = await store.historyDeleted('transactions')
    expect(deleted.map((d) => [d.id, d.reason, d.byImport])).toEqual([[id, 'delete', undefined]])
    expect(deletedBankRows(deleted, [], new Set()).keys.has(KEY)).toBe(true)
    const versions = await store.historyList('transactions', id)
    expect(versions.map((e) => [e.reason, e.fromCopy])).toEqual([
      ['delete', true],
      ['delete', undefined]
    ])
    // What „Cofnij” of the deletion takes (`deletionKept`): the version the deletion kept, not the phone's.
    expect(deletionKept(versions)?.file).toBe(versions[1]!.file)
    expect(((await store.historyRead('transactions', id, deletionKept(versions)!.file)) as Transaction).amount).toBe(-1100)
  })
})

/** A version of the history written on another computer, its file come by OneDrive (named after its time – after the ones here). */
async function historyFromOther(store: DataStore, id: string, reason: 'edit' | 'delete', record: object, extra: object = {}) {
  await new Promise((r) => setTimeout(r, 5))
  const at = new Date().toISOString()
  const dir = join(store.root, '.history', 'transactions', id)
  await fs.mkdir(dir, { recursive: true })
  await fs.writeFile(join(dir, `${at.replace(/[-:.]/g, '')}_${reason}_beef.json`), `${JSON.stringify({ savedAt: at, savedBy: 'INNY-PC', reason, ...extra, record }, null, 2)}\n`)
  await new Promise((r) => setTimeout(r, 5))
}

describe('R3 G2-1 (T646): „Usuń kopię” bierze rodzaj z ostatniego usunięcia, nie z ostatniego wpisu historii', () => {
  it('po „undo” przyszła z drugiego komputera wersja „edit” (zegar do przodu): wersja kopii dalej „undo” – import nie pomija wiersza (T39)', async () => {
    const store = await freshStore()
    const { id, copyRel, seen } = await deletedThenPhone(store, 'undo')
    await historyFromOther(store, id, 'edit', { ...fromBank(), id, note: 'z innego komputera' })
    await store.discardCopy(copyRel, seen)
    const versions = await store.historyList('transactions', id)
    expect(versions.map((e) => [e.reason, e.fromCopy])).toEqual([
      ['undo', true],
      ['edit', undefined],
      ['undo', undefined]
    ])
    const deleted = await store.historyDeleted('transactions')
    expect(deleted.map((d) => [d.id, d.reason, (d.record as Transaction).amount])).toEqual([[id, 'undo', -1111]])
    expect(deletedBankRows(deleted, [], new Set()).keys.has(KEY)).toBe(false)
  })

  it.each([
    ['bez historii', false],
    ['w historii tylko edycja z drugiego komputera', true]
  ])('usunięte na drugim komputerze, jego historia jeszcze nie doszła (%s): odmowa, kopia zostaje; gdy dojdzie – usunięcie z jej rodzajem', async (_, withEdit) => {
    const store = await freshStore()
    const { entry } = await store.saveRecord('transactions', fromBank())
    const id = entry.record.id
    if (withEdit) await historyFromOther(store, id, 'edit', { ...entry.record, note: 'z innego komputera' })
    // Removed on the other computer: its file gone here, its `.history` not here yet.
    await fs.rm(abs(store, entry.relPath))
    const copyRel = entry.relPath.replace(/\.json$/, `-telefon-${STAMP}.json`)
    await write(store, copyRel, serializeRecord('transactions', { ...entry.record, amount: -1111, updatedAt: '2026-10-21T10:00:00.000Z', updatedBy: 'iPhone' }))
    const shown = (await store.refresh())!.conflicts.find((c) => c.id === copyRel)!
    expect(shown.canonical.missing).toBe(true)
    const seen = { canonical: shown.canonical.mtimeMs, copy: shown.copy.mtimeMs }
    await expect(store.discardCopy(copyRel, seen)).rejects.toThrow('Historia usunięcia tego wpisu jeszcze nie dotarła (OneDrive może ją jeszcze pobierać) – kopia nie została usunięta, spróbuj za chwilę.')
    expect(await exists(abs(store, copyRel))).toBe(true)
    expect((await store.historyList('transactions', id)).map((e) => e.reason)).toEqual(withEdit ? ['edit'] : [])
    expect((await store.snapshot()).conflicts.map((c) => c.id)).toEqual([copyRel])
    // The removal's history comes (the import's own): „Usuń kopię” goes through with its kind.
    await historyFromOther(store, id, 'delete', entry.record, { byImport: true })
    await store.discardCopy(copyRel, seen)
    expect(await exists(abs(store, copyRel))).toBe(false)
    const deleted = await store.historyDeleted('transactions')
    expect(deleted.map((d) => [d.id, d.reason, d.byImport, d.fromCopy, (d.record as Transaction).amount])).toEqual([[id, 'delete', true, true, -1111]])
    expect(deletedBankRows(deleted, [], new Set()).rows).toEqual([])
  })
})

describe('R2 G2-1: kopia w nowszym formacie – karta to wie (readOnly), „Usuń kopię” nieaktywne', () => {
  it('kopia czytelna, zapisana przez nowszą wersję: copy.readOnly, copyDiscardable – nie', async () => {
    const store = await freshStore()
    const { entry, copyRel } = await removedHereChangedOnPhone(store)
    await write(store, copyRel, JSON.stringify({ ...entry.record, schemaVersion: 99, extra: 1 }, null, 2))
    const c = (await store.refresh())!.conflicts.find((x) => x.id === copyRel)!
    expect(c.copy.readOnly).toBe(true)
    expect(c.canonical.readOnly).toBeUndefined()
    expect(copyDiscardable(c)).toBe(false)
  })
})

describe('R2 G2-1: kopia bez oryginału, bo wpis przeniesiono zmianą daty (id żywe pod inną ścieżką)', () => {
  it('karta mówi „przeniesione na komputerze, zmienione na telefonie”, oryginał oznaczony moved', async () => {
    const store = await freshStore()
    const { entry } = await store.saveRecord('transactions', sampleTransaction({ amount: -1100 }))
    const copyRel = entry.relPath.replace(/\.json$/, `-telefon-${STAMP}.json`)
    await store.saveRecord('transactions', { ...entry.record, date: '2026-03-18' })
    await write(store, copyRel, serializeRecord('transactions', { ...entry.record, amount: -1111 }))
    const c = (await store.refresh())!.conflicts.find((x) => x.id === copyRel)!
    expect(c.source).toBe('przeniesione na komputerze, zmienione na telefonie')
    expect(c.canonical).toMatchObject({ missing: true, moved: true })
  })

  it('wpis przeniesiony po pojawieniu się kopii – karta się zmienia; usunięty potem – znowu „usunięte na komputerze”', async () => {
    const store = await freshStore()
    const { entry } = await store.saveRecord('transactions', sampleTransaction({ amount: -1100 }))
    const copyRel = entry.relPath.replace(/\.json$/, `-telefon-${STAMP}.json`)
    await write(store, copyRel, serializeRecord('transactions', { ...entry.record, amount: -1111 }))
    expect((await store.refresh())!.conflicts.find((x) => x.id === copyRel)!.canonical.missing).toBeUndefined()
    const moved = await store.saveRecord('transactions', { ...entry.record, date: '2026-03-18' })
    const c = (await store.snapshot()).conflicts.find((x) => x.id === copyRel)!
    expect(c.source).toBe('przeniesione na komputerze, zmienione na telefonie')
    expect(c.canonical).toMatchObject({ missing: true, moved: true })
    await store.deleteRecord('transactions', moved.entry.record.id)
    const after = (await store.snapshot()).conflicts.find((x) => x.id === copyRel)!
    expect(after.source).toBe('usunięte na komputerze, zmienione na telefonie')
    expect(after.canonical.moved).toBeUndefined()
  })
})
