// G6-2 (review 1.24.0): the history's calls take only the folder's kinds (M-1, T705); the bin never turns into a
// deletion for good (M-7, T706).
import { promises as fs, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { HISTORY_DIR, RecordHistory } from '../../src/main/datastore/history'
import { moveToBin, TrashRefusedError } from '../../src/main/datastore/trash'
import { ConflictBinError, DataStore } from '../../src/main/datastore/store'
import { serializeRecord } from '@shared/records'
import { exists, freshStore, sampleTransaction, tempDir } from './helpers'

/** A year of operations: `n` files the size of an operation (only their number is looked at). */
async function yearOf(root: string, n: number): Promise<string> {
  const year = join(root, 'transactions', '2026')
  await fs.mkdir(year, { recursive: true })
  for (let i = 0; i < n; i++) await fs.writeFile(join(year, `2026-01-${String((i % 28) + 1).padStart(2, '0')}_${String(i).padStart(26, '0')}.json`), '{"id":"x"}\n')
  return year
}

describe('M-1: kanały historii tylko z rodzajem z folderu (T705)', () => {
  it('RecordHistory: „../transactions” – żadna wersja nie powstaje, rok operacji nietknięty (było: 100 plików → 40)', async () => {
    const root = tempDir('fi-g62-')
    await fs.writeFile(join(root, 'fi.json'), '{}\n')
    const year = await yearOf(root, 100)
    const failed = vi.fn()
    const h = new RecordHistory(root, 'PC', () => '2026-12-06T10:00:00.000Z', failed)
    expect(await h.snapshot('../transactions' as never, { id: '2026' }, 'discarded')).toBeNull()
    expect((await fs.readdir(year)).length).toBe(100)
    expect(failed).toHaveBeenCalledTimes(1)
    expect(String(failed.mock.calls[0]![0])).toMatch(/nieznany rodzaj wpisu/)
  })

  it('RecordHistory: lista, odczyt, ostatnie usunięcie i usunięte spoza .history/ – odmowa, nic nie czytane', async () => {
    const root = tempDir('fi-g62-')
    const outside = join(root, 'poza')
    await fs.mkdir(outside)
    await fs.writeFile(join(outside, 'sekret.json'), JSON.stringify({ savedAt: 'x', reason: 'edit', record: { token: 'abc' } }))
    const h = new RecordHistory(root, 'PC', () => '2026-12-06T10:00:00.000Z')
    // `.history/../poza` – the folder above the history's own.
    await expect(h.list('..' as never, 'poza')).rejects.toThrow(/nieznany rodzaj wpisu/)
    await expect(h.read('..' as never, 'poza', 'sekret.json')).rejects.toThrow(/nieznany rodzaj wpisu/)
    await expect(h.latestRemoval('..' as never, 'poza')).rejects.toThrow(/nieznany rodzaj wpisu/)
    await expect(h.deleted('../poza' as never, new Set())).rejects.toThrow(/nieznany rodzaj wpisu/)
  })

  it('DataStore.historyKeep z „../transactions” albo „..” – odmowa z błędem, pliki roku operacji zostają', async () => {
    const store = await freshStore()
    const year = await yearOf(store.root, 45)
    await expect(store.historyKeep('../transactions' as never, { id: '2026' }, 'discarded')).rejects.toThrow('Odmowa: nieznany rodzaj wpisu w historii.')
    await expect(store.historyKeep('..' as never, { id: 'transactions' }, 'discarded')).rejects.toThrow('Odmowa: nieznany rodzaj wpisu w historii.')
    expect((await fs.readdir(year)).length).toBe(45)
  })

  it('DataStore: lista, odczyt, przywrócenie i usunięte z rodzajem spoza folderu – odmowa z błędem', async () => {
    const store = await freshStore()
    const t = sampleTransaction()
    await store.saveRecord('transactions', t)
    await store.saveRecord('transactions', { ...t, note: 'zmiana' })
    const [version] = await store.historyList('transactions', t.id)
    expect(version).toBeDefined()
    // The same version named by a path to it: refused, never read.
    await expect(store.historyList('fi/../transactions' as never, t.id)).rejects.toThrow('Odmowa: nieznany rodzaj wpisu w historii.')
    await expect(store.historyRead('transactions/..' as never, t.id, version!.file)).rejects.toThrow('Odmowa: nieznany rodzaj wpisu w historii.')
    await expect(store.historyRestore('../.history/transactions' as never, t.id, version!.file)).rejects.toThrow('Odmowa: nieznany rodzaj wpisu w historii.')
    await expect(store.historyDeleted('../transactions' as never)).rejects.toThrow('Odmowa: nieznany rodzaj wpisu w historii.')
    // `fi` has no records to be deleted: no list of them either.
    await expect(store.historyDeleted('fi' as never)).rejects.toThrow('Odmowa: nieznany rodzaj wpisu w historii.')
    expect((await store.snapshot()).records.transactions[0]?.record.note).toBe('zmiana')
  })

  it('DataStore: identyfikator i powód – tylko litery, cyfry, „_” i „-” / powód z listy; odmowa z błędem', async () => {
    const store = await freshStore()
    const t = sampleTransaction()
    await expect(store.historyList('transactions', '../x')).rejects.toThrow('Odmowa: niepoprawny identyfikator wpisu w historii.')
    await expect(store.historyList('transactions', '')).rejects.toThrow('Odmowa: niepoprawny identyfikator wpisu w historii.')
    await expect(store.historyRead('transactions', 7 as never, 'a.json')).rejects.toThrow('Odmowa: niepoprawny identyfikator wpisu w historii.')
    await expect(store.historyKeep('transactions', { ...t, id: '../../fi' }, 'discarded')).rejects.toThrow('Odmowa: niepoprawny identyfikator wpisu w historii.')
    await expect(store.historyKeep('transactions', null, 'discarded')).rejects.toThrow('Odmowa: niepoprawny identyfikator wpisu w historii.')
    await expect(store.historyKeep('transactions', t, '../../transactions/2026/x' as never)).rejects.toThrow('Odmowa: nieznany powód wersji w historii.')
    // A version's name that is no plain one is no version (as before): nothing read, nothing restored.
    expect(await store.historyRead('transactions', t.id, '../../fi.json')).toBeNull()
    await expect(store.historyRestore('transactions', t.id, 'a/../b.json')).rejects.toThrow(/Tej wersji nie ma już w historii/)
    expect(await exists(join(store.root, HISTORY_DIR))).toBe(false)
  })

  it('prawdziwe wywołania okna działają jak dotąd: wersja odrzucona w historii wpisu i ustawień', async () => {
    const store = await freshStore()
    const t = sampleTransaction({ note: 'moja' })
    await store.historyKeep('transactions', t, 'discarded')
    const fi = (await store.snapshot()).fi!
    await store.historyKeep('fi', fi, 'discarded')
    const [kept] = await store.historyList('transactions', t.id)
    expect(kept?.reason).toBe('discarded')
    expect(await store.historyRead('transactions', t.id, kept!.file)).toMatchObject({ note: 'moja' })
    expect((await store.historyList('fi', fi.id)).map((e) => e.reason)).toEqual(['discarded'])
    expect(await store.historyDeleted('transactions')).toEqual([])
  })
})

describe('M-7: Kosz, który pliku nie przyjął – plik zostaje, nigdy usunięty na stałe (T706)', () => {
  const refused = () => Promise.reject(new Error('Failed to move item to trash'))

  it('Kosz odmawia za każdym razem (dysk bez Kosza): po kilku próbach błąd, plik nadal w folderze', async () => {
    const dir = tempDir('fi-g62-bin-')
    const file = join(dir, 'zepsuty.json')
    await fs.writeFile(file, '{')
    const trashItem = vi.fn(refused)
    const error = await moveToBin(file, trashItem, [0, 0]).catch((e: unknown) => e)
    expect(error).toBeInstanceOf(TrashRefusedError)
    expect((error as Error).message).toBe(
      'Nie udało się przenieść pliku zepsuty.json do Kosza – plik został w folderze (dysk bez Kosza albo plik zajęty przez inny program). Spróbuj ponownie za chwilę albo usuń go w Eksploratorze.'
    )
    expect(trashItem).toHaveBeenCalledTimes(3)
    expect(await fs.readFile(file, 'utf8')).toBe('{')
  })

  it('plik chwilowo trzymany (OneDrive, antywirus): Kosz ponawiany, plik w Koszu', async () => {
    const dir = tempDir('fi-g62-bin-')
    const file = join(dir, 'kopia-PC.json')
    await fs.writeFile(file, '{}')
    let calls = 0
    const trashItem = vi.fn(async (p: string) => {
      if (++calls < 3) throw new Error('The process cannot access the file because it is being used by another process.')
      await fs.rm(p)
    })
    await moveToBin(file, trashItem, [0, 0, 0])
    expect(trashItem).toHaveBeenCalledTimes(3)
    expect(await exists(file)).toBe(false)
  })

  it('plik zniknął w międzyczasie (usunięty na innym komputerze): nie ma czego przenosić – bez błędu i bez ponowień', async () => {
    const dir = tempDir('fi-g62-bin-')
    const trashItem = vi.fn(refused)
    await moveToBin(join(dir, 'nie-ma.json'), trashItem, [0, 0])
    expect(trashItem).toHaveBeenCalledTimes(1)
  })

  it('DataStore: kopia konfliktu przy Koszu, który odmawia – „Zachowaj oryginał” i „Usuń kopię” mówią to raz, kopia zostaje', async () => {
    const base = await freshStore()
    const store = new DataStore(base.root, { machineName: 'TEST-PC', trash: (p) => moveToBin(p, refused, [0]) })
    await store.open()
    const { entry } = await store.saveRecord('transactions', sampleTransaction({ amount: -1100 }))
    const copyRel = entry.relPath.replace(/\.json$/, '-INNY-PC.json')
    await fs.writeFile(join(store.root, ...copyRel.split('/')), serializeRecord('transactions', { ...entry.record, amount: -1111 }))
    await store.refresh()
    const name = copyRel.split('/').at(-1)!
    const said = `Nie udało się przenieść pliku ${name} do Kosza – plik został w folderze (dysk bez Kosza albo plik zajęty przez inny program). Spróbuj ponownie za chwilę albo usuń go w Eksploratorze.`
    await expect(store.resolveConflict(copyRel, 'canonical')).rejects.toThrow(said)
    expect(await exists(join(store.root, ...copyRel.split('/')))).toBe(true)
    // A copy whose original was removed here: its version taken back, the refusal said once – not inside another sentence.
    await store.deleteRecord('transactions', entry.record.id)
    const seen = (await store.snapshot()).conflicts.find((c) => c.id === copyRel)!
    expect(seen.canonical.missing).toBe(true)
    const error = await store.discardCopy(copyRel, { canonical: seen.canonical.mtimeMs, copy: seen.copy.mtimeMs }).catch((e: unknown) => e as Error)
    expect(error).toBeInstanceOf(TrashRefusedError)
    expect((error as Error).message).toBe(said)
    expect(await exists(join(store.root, ...copyRel.split('/')))).toBe(true)
    // Neither refusal left a version behind (R1 of G6): only the deletion's.
    expect((await store.historyList('transactions', entry.record.id)).map((e) => e.reason)).toEqual(['delete'])
  })

  it('DataStore: plik problemu przy Koszu, który odmawia – błąd o tym, plik i problem zostają', async () => {
    const base = await freshStore()
    const store = new DataStore(base.root, { machineName: 'TEST-PC', trash: (p) => moveToBin(p, refused, [0]) })
    await store.open()
    await fs.writeFile(join(store.root, 'goals', 'smieci.json'), '{}')
    await store.refresh()
    await expect(store.trashFile('goals/smieci.json')).rejects.toThrow(/plik został w folderze/)
    expect(await exists(join(store.root, 'goals', 'smieci.json'))).toBe(true)
    expect((await store.snapshot()).problems.map((p) => p.relPath)).toEqual(['goals/smieci.json'])
  })
})

describe('R1 G6: rozstrzygnięcie konfliktu, gdy Kosz odmawia (T706)', () => {
  const refused = () => Promise.reject(new Error('Failed to move item to trash'))
  const binText = (name: string) =>
    `Nie udało się przenieść pliku ${name} do Kosza – plik został w folderze (dysk bez Kosza albo plik zajęty przez inny program). Spróbuj ponownie za chwilę albo usuń go w Eksploratorze.`

  /** An operation saved here and its copy from another computer (-INNY-PC), the bin refusing everything. */
  async function conflicted() {
    const base = await freshStore()
    const store = new DataStore(base.root, { machineName: 'TEST-PC', trash: (p) => moveToBin(p, refused, [0]) })
    await store.open()
    const { entry } = await store.saveRecord('transactions', sampleTransaction({ amount: -1100 }))
    const copyRel = entry.relPath.replace(/\.json$/, '-INNY-PC.json')
    await fs.writeFile(join(store.root, ...copyRel.split('/')), serializeRecord('transactions', { ...entry.record, amount: -1111 }))
    await store.refresh()
    return { store, entry, copyRel, copyAbs: join(store.root, ...copyRel.split('/')), name: copyRel.split('/').at(-1)! }
  }
  const reasons = async (store: DataStore, id: string) => (await store.historyList('transactions', id)).map((e) => e.reason)

  it('„Zachowaj oryginał”: nic nie zapisane – wersja kopii zdjęta z historii, kolejne próby nie zostawiają migawek', async () => {
    const { store, entry, copyRel, copyAbs, name } = await conflicted()
    const before = await reasons(store, entry.record.id)
    for (let i = 0; i < 3; i++) await expect(store.resolveConflict(copyRel, 'canonical')).rejects.toThrow(binText(name))
    expect(await reasons(store, entry.record.id)).toEqual(before)
    expect(await exists(copyAbs)).toBe(true)
    expect((await store.snapshot()).conflicts.map((c) => c.id)).toEqual([copyRel])
  })

  it('„Zachowaj kopię”: wybrana wersja zapisana, jej zmiana idzie do okna razem ze słowem Kosza; kopia zostaje', async () => {
    const { store, entry, copyRel, copyAbs, name } = await conflicted()
    const error = await store.resolveConflict(copyRel, 'copy').catch((e: unknown) => e)
    expect(error).toBeInstanceOf(ConflictBinError)
    expect((error as Error).message).toBe(`Wybrana wersja została zapisana. ${binText(name)}`)
    const change = (error as ConflictBinError).change
    expect(change?.origin).toBe('local')
    expect(change?.fi).toBeNull()
    expect(change?.upserts.map((u) => [u.entry.record.id, (u.entry.record as { amount: number }).amount])).toEqual([[entry.record.id, -1111]])
    expect(change?.conflicts.map((c) => c.id)).toEqual([copyRel])
    // The original's version written over is the one in the history; the copy is still in the folder.
    expect(await reasons(store, entry.record.id)).toEqual(['discarded'])
    expect(await exists(copyAbs)).toBe(true)
    // Nothing more to send: the change went with the error.
    expect((await store.snapshot()).records.transactions.map((e) => e.record.amount)).toEqual([-1111])
  })

  it('„Scal”: scalona wersja zapisana, zmiana z błędem Kosza', async () => {
    const { store, entry, copyRel, name } = await conflicted()
    const error = await store.mergeConflict(copyRel, { ...entry.record, amount: -1105 }).catch((e: unknown) => e)
    expect(error).toBeInstanceOf(ConflictBinError)
    expect((error as Error).message).toBe(`Wybrana wersja została zapisana. ${binText(name)}`)
    expect((error as ConflictBinError).change?.upserts.map((u) => (u.entry.record as { amount: number }).amount)).toEqual([-1105])
  })

  it('ustawienia (fi.json): kopia zachowana – zmiana niesie ustawienia; wiele naraz – też', async () => {
    const { store } = await conflicted()
    const fi = (await store.snapshot()).fi
    await fs.writeFile(join(store.root, 'fi-LAPTOP.json'), serializeRecord('fi', { ...fi, settings: { ...fi.settings, shipName: 'Laptop' }, updatedAt: '2026-03-21T10:00:00.000Z' }))
    const found = (await store.refresh())!.conflicts.find((c) => c.kind === 'fi')!
    const error = await store.resolveConflict(found.id, 'copy').catch((e: unknown) => e)
    expect(error).toBeInstanceOf(ConflictBinError)
    expect((error as ConflictBinError).change?.fi?.settings.shipName).toBe('Laptop')
    // Many at once („Zachowaj nowsze”): the settings written before the bin's refusal go out with the batch's change.
    await fs.writeFile(join(store.root, 'fi-LAPTOP.json'), serializeRecord('fi', { ...fi, settings: { ...fi.settings, shipName: 'Laptop 2' }, updatedAt: '2026-03-22T10:00:00.000Z' }))
    const again = (await store.refresh())!.conflicts.find((c) => c.kind === 'fi')!
    const { results, changes } = await store.resolveConflicts([{ id: again.id, keep: 'copy', group: again.canonical.relPath }])
    expect(results).toEqual([{ id: again.id, error: `Wybrana wersja została zapisana. ${binText('fi-LAPTOP.json')}` }])
    expect(changes.map((c) => c.fi?.settings.shipName)).toEqual(['Laptop 2'])
  })

  it('main: decyzja z odmową Kosza wysyła zmianę do okna (`conflictDecision`)', () => {
    const main = readFileSync(resolve(__dirname, '../../src/main/index.ts'), 'utf8')
    const body = main.slice(main.indexOf('async function conflictDecision('), main.indexOf('\n}\n', main.indexOf('async function conflictDecision(')))
    expect(body).toMatch(/e instanceof ConflictBinError\) \{\n[^\n]*\n\s*sendFrom\(s, e\.change\)\n\s*\}\n\s*throw e/)
  })
})
