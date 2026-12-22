// ICT Trade Journal's data folder on the computer (T627, T628 – the review of 1.24.0, M-3 (a) and M-4): FI never writes in it nor in a
// folder in it. Its journal told from another app's `journal.json` – one rule with the phone (`isIctjFolder` in `shared/ictj.ts`);
// a folder holding FI's data and ICTTJ's journal at once is ICTTJ's too. Only reading: the ICTTJ folders here are the test's own.
import { promises as fs } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ICTJ_MAX_FILE_BYTES, foreignJournal, ictjFolderText, isIctjFolder } from '@shared/ictj'
import { createDefaultSettings } from '@shared/defaults'
import { DataStore } from '../../src/main/datastore/store'
import { ictjJournalAt, ictjJournalIn, ictjJournalOver, ictjRefusal, ictjRefusalText } from '../../src/main/ictj/boundary'
import { tempDir } from './helpers'

/** ICTTJ's journal as ICTTJ 1.20.0 writes it (the fields FI knows it by). */
const JOURNAL = `${JSON.stringify({ schemaVersion: 1, settings: {} }, null, 2)}\n`
/** A `journal.json` of another app (an unpacked export of a diary). */
const FOREIGN = `${JSON.stringify({ metadata: { version: '1.0' }, entries: [{ text: 'Dzień 1' }] })}\n`

async function write(root: string, rel: string, text: string): Promise<void> {
  const file = join(root, rel)
  await fs.mkdir(join(file, '..'), { recursive: true })
  await fs.writeFile(file, text)
}

afterEach(() => {
  vi.restoreAllMocks()
})

/** fs.stat of one path fails with this code (OneDrive or a network drive busy with the file); any other path – the real stat. */
function statFails(path: string, code: string): void {
  const real = fs.stat.bind(fs)
  vi.spyOn(fs, 'stat').mockImplementation(((p: Parameters<typeof fs.stat>[0], ...rest: unknown[]) =>
    String(p) === path ? Promise.reject(Object.assign(new Error(`${code}: stat`), { code })) : (real as (...a: unknown[]) => Promise<unknown>)(p, ...rest)) as typeof fs.stat)
}

describe('T628 (M-4): folder ICTTJ rozpoznany po treści dziennika, nie po samej nazwie pliku', () => {
  it('obcy journal.json w folderze – to nie folder ICTTJ (folder z innymi plikami); dziennik ICTTJ – folder ICTTJ', async () => {
    const dir = tempDir()
    await write(dir, 'Obcy/journal.json', FOREIGN)
    expect(await DataStore.inspect(join(dir, 'Obcy'))).toBe('other')
    await write(dir, 'Dziennik/journal.json', JOURNAL)
    expect(await DataStore.inspect(join(dir, 'Dziennik'))).toBe('ictj')
  })

  it('treść dziennika: obcy tylko na pewno – inaczej (pusty obiekt, uszkodzony, nieprzeczytany) ICTTJ', () => {
    // ICTTJ's: the fields it writes, either of them (a file without `schemaVersion` is version 0 to ICTTJ – written by hand).
    expect(foreignJournal(JOURNAL)).toBe(false)
    expect(foreignJournal('{"settings":{"theme":"dark"}}')).toBe(false)
    expect(foreignJournal('{"schemaVersion":2,"other":1}')).toBe(false)
    // Nothing tells another app's file: the boundary first.
    expect(foreignJournal('{}')).toBe(false)
    expect(foreignJournal('{"schemaVersion":1,"settings":')).toBe(false)
    expect(foreignJournal('')).toBe(false)
    expect(foreignJournal(null)).toBe(false)
    // Surely another app's.
    expect(foreignJournal(FOREIGN)).toBe(true)
    expect(foreignJournal('[]')).toBe(true)
    expect(foreignJournal('[{"date":"2026-01-01"}]')).toBe(true)
    expect(foreignJournal('"notatki"')).toBe(true)
    expect(foreignJournal('null')).toBe(true)
    expect(foreignJournal('42')).toBe(true)
    // A byte-order mark changes nothing.
    expect(foreignJournal(`﻿${FOREIGN}`)).toBe(true)
    expect(foreignJournal(`﻿${JOURNAL}`)).toBe(false)
  })

  it('obcy dziennik, ale obok foldery ICTTJ (trades, payouts, forecasts – wielkość liter bez znaczenia) albo folderu nie da się wylistować – ICTTJ', async () => {
    const names = vi.fn(async () => ['Notatki', 'zdjęcia'] as readonly string[])
    expect(await isIctjFolder(async () => JOURNAL, names)).toBe(true)
    // ICTTJ's by its journal: the folder never listed.
    expect(names).not.toHaveBeenCalled()
    expect(await isIctjFolder(async () => FOREIGN, names)).toBe(false)
    expect(names).toHaveBeenCalledTimes(1)
    for (const dir of ['trades', 'Payouts', 'FORECASTS']) expect(await isIctjFolder(async () => FOREIGN, async () => ['notatki.txt', dir])).toBe(true)
    expect(await isIctjFolder(async () => FOREIGN, async () => null)).toBe(true)
    expect(await isIctjFolder(async () => null, async () => [])).toBe(true)
  })

  it('w folderze: dziennik ICTTJ, obcy, obcy przy trades/, folder o nazwie journal.json, plik za duży albo nieczytelny', async () => {
    const dir = tempDir()
    expect(await ictjJournalIn(dir)).toBeNull()
    await write(dir, 'Dziennik/journal.json', JOURNAL)
    expect(await ictjJournalIn(join(dir, 'Dziennik'))).toBe(join(dir, 'Dziennik', 'journal.json'))
    await write(dir, 'Obcy/journal.json', FOREIGN)
    expect(await ictjJournalIn(join(dir, 'Obcy'))).toBeNull()
    await write(dir, 'ObcyPrzyTrades/journal.json', FOREIGN)
    await fs.mkdir(join(dir, 'ObcyPrzyTrades', 'trades'))
    expect(await ictjJournalIn(join(dir, 'ObcyPrzyTrades'))).toBe(join(dir, 'ObcyPrzyTrades', 'journal.json'))
    await fs.mkdir(join(dir, 'Katalog', 'journal.json'), { recursive: true })
    expect(await ictjJournalIn(join(dir, 'Katalog'))).toBeNull()
    // Too big to be read – never taken for another app's.
    await write(dir, 'Duzy/journal.json', FOREIGN + ' '.repeat(ICTJ_MAX_FILE_BYTES))
    expect(await ictjJournalIn(join(dir, 'Duzy'))).toBe(join(dir, 'Duzy', 'journal.json'))
    // Not read (locked, no right to it) or the folder not listed – ICTTJ's.
    vi.spyOn(fs, 'readFile').mockRejectedValueOnce(Object.assign(new Error('EBUSY'), { code: 'EBUSY' }))
    expect(await ictjJournalIn(join(dir, 'Obcy'))).toBe(join(dir, 'Obcy', 'journal.json'))
    vi.spyOn(fs, 'readdir').mockRejectedValueOnce(Object.assign(new Error('EPERM'), { code: 'EPERM' }))
    expect(await ictjJournalIn(join(dir, 'Obcy'))).toBe(join(dir, 'Obcy', 'journal.json'))
    // A folder that is not there – nothing.
    expect(await ictjJournalIn(join(dir, 'Brak'))).toBeNull()
  })

  it('w górę: dziennik ICTTJ w samym folderze, nad nim albo wyżej – znaleziony ze ścieżką; obcy nad folderem nie blokuje', async () => {
    const dir = tempDir()
    const ictj = join(dir, 'Dziennik')
    await write(dir, 'Dziennik/journal.json', JOURNAL)
    expect(await ictjJournalOver(ictj)).toEqual({ journal: join(ictj, 'journal.json'), inside: false })
    expect(await ictjJournalOver(join(ictj, 'FinancialIntel'))).toEqual({ journal: join(ictj, 'journal.json'), inside: true })
    expect(await ictjJournalOver(join(ictj, 'Budżet', 'FinancialIntel'))).toEqual({ journal: join(ictj, 'journal.json'), inside: true })
    await write(dir, 'Dokumenty/journal.json', FOREIGN)
    expect(await ictjJournalOver(join(dir, 'Dokumenty', 'FinancialIntel'))).toBeNull()
    expect(await ictjJournalOver(join(dir, 'Inne'))).toBeNull()
  })

  it('scenariusz recenzenta M-4: X/journal.json `{}` nad X/FinancialIntel – odmowa (nic nie mówi, że obcy), ale nazywa ten plik', async () => {
    const x = tempDir()
    await write(x, 'journal.json', '{}')
    const found = await ictjJournalOver(join(x, 'FinancialIntel'))
    expect(found).toEqual({ journal: join(x, 'journal.json'), inside: true })
    expect(ictjFolderText(found!.journal, found!.inside)).toContain(join(x, 'journal.json'))
  })
})

describe('T627 (M-3 a): komputer sprawdza też sam folder – dane FI obok dziennika ICTTJ', () => {
  it('folder z fi.json i dziennikiem ICTTJ: dla odczytu to dane FI, ale granica go znajduje (otwieranie i naprawa fi.json odmawiają)', async () => {
    const mixed = join(tempDir(), 'Razem')
    await DataStore.initialize(mixed, createDefaultSettings('2026-01-01T00:00:00.000Z'))
    await write(mixed, 'journal.json', JOURNAL)
    expect(await DataStore.inspect(mixed)).toBe('data')
    expect(await ictjJournalOver(mixed)).toEqual({ journal: join(mixed, 'journal.json'), inside: false })
    // Another app's journal.json beside FI's data: FI's folder as ever.
    await fs.writeFile(join(mixed, 'journal.json'), FOREIGN)
    expect(await ictjJournalOver(mixed)).toBeNull()
  })

  it('komunikat odmowy nazywa znaleziony dziennik – ten sam na komputerze i telefonie', () => {
    const journal = join('C:', 'Users', 'Kapitan', 'OneDrive', 'ICT Trade Journal', 'journal.json')
    expect(ictjFolderText(journal, false)).toBe(`To folder danych ICT Trade Journal (${journal}) – Financial Intel nigdy w nim nie zapisuje. Wybierz inny folder.`)
    expect(ictjFolderText(journal, true)).toBe(`Ten folder leży w folderze danych ICT Trade Journal (${journal}) – Financial Intel nigdy w nim nie zapisuje. Wybierz inny folder.`)
    expect(ictjFolderText(journal, true, 'Wybierz inny folder na kopie.')).toBe(
      `Ten folder leży w folderze danych ICT Trade Journal (${journal}) – Financial Intel nigdy w nim nie zapisuje. Wybierz inny folder na kopie.`
    )
  })
})

describe('granica (przegląd R2): dziennik samego folderu nie do sprawdzenia to odmowa, rodzic nie do sprawdzenia – nie ICTTJ (B120)', () => {
  it('stat journal.json samego folderu pada (EBUSY) – odmowa ze słowem, nigdy „brak dziennika”; inspect – folder niedostępny, nigdy „inne pliki” (podfolder FinancialIntel w ICTTJ)', async () => {
    const ictj = join(tempDir(), 'ICT Trade Journal')
    await write(ictj, 'journal.json', JOURNAL)
    await fs.mkdir(join(ictj, 'payouts'))
    statFails(join(ictj, 'journal.json'), 'EBUSY')
    const found = { journal: join(ictj, 'journal.json'), inside: false, unread: 'EBUSY' }
    // Opening, „Utwórz podfolder FinancialIntel”, the repair of fi.json and the folder of backups – all refuse it.
    expect(await ictjJournalOver(ictj)).toEqual(found)
    expect(await ictjJournalAt(ictj)).toEqual(found)
    expect(await DataStore.inspect(ictj)).toBe('unavailable')
    expect(ictjRefusalText(found)).toBe(
      `Nie udało się sprawdzić pliku ${join(ictj, 'journal.json')} (EBUSY) – to może być folder danych ICT Trade Journal, a w nim Financial Intel nigdy nie zapisuje. Spróbuj ponownie za chwilę albo wybierz inny folder.`
    )
    // The same with a cloud's error.
    vi.restoreAllMocks()
    statFails(join(ictj, 'journal.json'), 'UNKNOWN')
    expect(await ictjJournalOver(ictj)).toEqual({ ...found, unread: 'UNKNOWN' })
    // Looked at again: ICTTJ's, named.
    vi.restoreAllMocks()
    expect(await ictjJournalOver(ictj)).toEqual({ journal: join(ictj, 'journal.json'), inside: false })
    expect(ictjRefusalText({ journal: join(ictj, 'journal.json'), inside: false })).toBe(ictjFolderText(join(ictj, 'journal.json'), false))
  })

  it('stat journal.json folderu nad nim pada (UNKNOWN, EACCES – udział sieciowy) – nie ICTTJ (B120); folder bez dziennika (ENOENT) – nic', async () => {
    const parent = tempDir()
    await write(parent, 'journal.json', JOURNAL)
    statFails(join(parent, 'journal.json'), 'UNKNOWN')
    expect(await ictjJournalOver(join(parent, 'FinancialIntel'))).toBeNull()
    vi.restoreAllMocks()
    statFails(join(parent, 'journal.json'), 'EACCES')
    expect(await ictjJournalOver(join(parent, 'Budżet', 'FinancialIntel'))).toBeNull()
    vi.restoreAllMocks()
    // Looked at: the folder in ICTTJ's – refused, named.
    expect(await ictjJournalOver(join(parent, 'FinancialIntel'))).toEqual({ journal: join(parent, 'journal.json'), inside: true })
    expect(await ictjJournalAt(join(parent, 'Pusty'))).toBeNull()
    expect(await ictjJournalIn(join(parent, 'Pusty'))).toBeNull()
  })
})

describe('granica (przegląd R3): dziennik folderu danych nie do sprawdzenia – odmowa jak dla folderu niedostępnego, z ponowieniem', () => {
  it('folder z fi.json i chwilowy błąd stat journal.json (dysk sieciowy): otwieranie i naprawa fi.json odmawiają jako „niedostępny” ze słowem (ekran folderu ponawia sam, nic nie zapisane), nigdy „folder ICTTJ”', async () => {
    const data = join(tempDir(), 'FinancialIntel')
    await DataStore.initialize(data, createDefaultSettings('2026-01-01T00:00:00.000Z'))
    statFails(join(data, 'journal.json'), 'ETIMEDOUT')
    // `inspect` looks at fi.json first: the data folder – opening asks the boundary.
    expect(await DataStore.inspect(data)).toBe('data')
    const found = await ictjJournalOver(data)
    expect(found).toEqual({ journal: join(data, 'journal.json'), inside: false, unread: 'ETIMEDOUT' })
    // Before: 'ictj' – the remembered folder shut, no retry, no „Weź ustawienia z historii”. Now: unavailable now, with the word.
    const word = ictjRefusalText(found!)
    expect(ictjRefusal(found, 'data')).toEqual({ problem: 'unavailable', message: word })
    // The repair of fi.json asks no `inspect` first – the same.
    expect(ictjRefusal(found)).toEqual({ problem: 'unavailable', message: word })
    // A folder unread anyway: its own refusal (unavailable) says it.
    expect(ictjRefusal(found, 'unavailable')).toBeNull()
    // Looked at again: nothing in the way.
    vi.restoreAllMocks()
    expect(ictjRefusal(await ictjJournalOver(data), 'data')).toBeNull()
    // ICTTJ's journal found: 'ictj', named – as ever.
    const ictj = join(tempDir(), 'ICT Trade Journal')
    await write(ictj, 'journal.json', JOURNAL)
    expect(ictjRefusal(await ictjJournalOver(join(ictj, 'FinancialIntel')), 'missing')).toEqual({ problem: 'ictj', message: ictjFolderText(join(ictj, 'journal.json'), true) })
  })
})
