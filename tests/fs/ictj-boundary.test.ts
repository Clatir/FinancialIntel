// ICT Trade Journal's data folder on the computer (T627, T628 – the review of 1.24.0, M-3 (a) and M-4): FI never writes in it nor in a
// folder in it. Its journal told from another app's `journal.json` – one rule with the phone (`isIctjFolder` in `shared/ictj.ts`);
// a folder holding FI's data and ICTTJ's journal at once is ICTTJ's too. Only reading: the ICTTJ folders here are the test's own.
import { promises as fs } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ICTJ_MAX_FILE_BYTES, foreignJournal, ictjFolderText, isIctjFolder } from '@shared/ictj'
import { createDefaultSettings } from '@shared/defaults'
import { DataStore } from '../../src/main/datastore/store'
import { ictjJournalIn, ictjJournalOver } from '../../src/main/ictj/boundary'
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
