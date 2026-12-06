import { describe, expect, it } from 'vitest'
import { parseMappedCsv } from '@shared/import/csv'
import { parseMbank } from '@shared/import/mbank'
import { parseCsv, parseCsvTable, UNCLOSED_QUOTE_TEXT } from '@shared/import/text'
import { csvMappingSchema } from '@shared/schema'

// G4-2 (1.24.4, przegląd 1.24.0 I1-5; T673): a quote opened at the start of a cell and never closed took the rest of the
// file into that one cell – the rows after it were neither read nor listed as skipped. Its row is skipped with the reason
// said, the file is read on from the next line.

const lista = (rows: string[]) => ['#Klient;', 'JAN KAPITAN;', '#Data operacji;#Opis operacji;#Kategoria;#Kwota;', ...rows, ''].join('\r\n')

describe('I1-5 – niezamknięty cudzysłów na początku komórki (T673)', () => {
  it('lista mBanku: wiersz z cudzysłowem pominięty z powodem, kolejne wczytane (próba P3)', () => {
    const f = parseMbank(
      lista([
        '2026-10-01;SKLEP A  ZAKUP PRZY UŻYCIU KARTY;Inne;-1,00 PLN;',
        '2026-10-02;"SKLEP B  ZAKUP PRZY UŻYCIU KARTY;Inne;-2,00 PLN;',
        '2026-10-03;SKLEP C  ZAKUP PRZY UŻYCIU KARTY;Inne;-3,00 PLN;',
        '2026-10-04;SKLEP D  ZAKUP PRZY UŻYCIU KARTY;Inne;-4,00 PLN;'
      ])
    )
    expect(f.rows.map((r) => [r.line, r.date, r.amount])).toEqual([
      [4, '2026-10-01', -100],
      [6, '2026-10-03', -300],
      [7, '2026-10-04', -400]
    ])
    expect(f.skipped).toEqual([{ line: 5, reason: 'niezamknięty cudzysłów – wiersz nieczytelny' }])
    expect(UNCLOSED_QUOTE_TEXT).toBe('niezamknięty cudzysłów – wiersz nieczytelny')
  })

  it('dwa niezamknięte cudzysłowy: drugi nie „zamyka” pierwszego – żaden wiersz nie zlewa się z innymi', () => {
    const f = parseMbank(
      lista([
        '2026-10-01;SKLEP A  ZAKUP PRZY UŻYCIU KARTY;Inne;-1,00 PLN;',
        '2026-10-02;"SKLEP B  ZAKUP PRZY UŻYCIU KARTY;Inne;-2,00 PLN;',
        '2026-10-03;SKLEP C  ZAKUP PRZY UŻYCIU KARTY;Inne;-3,00 PLN;',
        '2026-10-04;"SKLEP D  ZAKUP PRZY UŻYCIU KARTY;Inne;-4,00 PLN;',
        '2026-10-05;SKLEP E  ZAKUP PRZY UŻYCIU KARTY;Inne;-5,00 PLN;'
      ])
    )
    expect(f.rows.map((r) => [r.date, r.amount])).toEqual([
      ['2026-10-01', -100],
      ['2026-10-03', -300],
      ['2026-10-05', -500]
    ])
    expect(f.skipped.map((s) => s.line)).toEqual([5, 7])
  })

  it('CSV innego banku: ten sam wiersz w pominiętych, reszta pliku wczytana', () => {
    const m = csvMappingSchema.parse({ headers: ['Data', 'Opis', 'Kwota'], columns: { date: 0, description: 1, amount: 2 } })
    const f = parseMappedCsv(['Data;Opis;Kwota', '2026-10-01;PIEKARNIA;-9,00', '2026-10-02;"MPK BILET;-4,50', '2026-10-03;APTEKA;-12,00', ''].join('\r\n'), m)
    expect(f.rows.map((r) => [r.line, r.amount])).toEqual([
      [2, -900],
      [4, -1200]
    ])
    expect(f.skipped).toEqual([{ line: 3, reason: UNCLOSED_QUOTE_TEXT }])
  })

  it('parseCsvTable: komórki wiersza przed cudzysłowem odczytane, reszta jego linii jak w pliku; dalej od następnej linii', () => {
    const t = parseCsvTable('a;"b;c\r\nd;"e;f\r\ng;h')
    expect(t.rows).toEqual([
      ['a', '"b', 'c'],
      ['d', '"e', 'f'],
      ['g', 'h']
    ])
    expect([...t.unclosed]).toEqual([0, 1])
    // A quoted cell before it in the same row stays read as quoted.
    expect(parseCsvTable('"x;y";"z\nw').rows).toEqual([['x;y', '"z'], ['w']])
    expect(parseCsv('a;"b;c\r\nd;e')).toEqual([['a', '"b', 'c'], ['d', 'e']])
  })

  it('bez zmian: cudzysłów z nową linią w komórce, podwojony cudzysłów, spacje po zamknięciu, cudzysłów w środku komórki', () => {
    expect(parseCsvTable('a;"x\r\ny";b\r\nc;d;e')).toEqual({ rows: [['a', 'x\r\ny', 'b'], ['c', 'd', 'e']], unclosed: new Set() })
    expect(parseCsv('"a ""b"" c";d\n')).toEqual([['a "b" c', 'd']])
    expect(parseCsv('"x\ny"  ;z\n')).toEqual([['x\ny  ', 'z']])
    expect(parseCsv('ab"c;d\n')).toEqual([['ab"c', 'd']])
    expect(parseCsv('"ab"c;d\n')).toEqual([['abc', 'd']])
    // Tab-separated: the tab after a closing quote over a line break ends the cell.
    expect(parseCsvTable('"x\ny"\tz\nw\tv', '\t')).toEqual({ rows: [['x\ny', 'z'], ['w', 'v']], unclosed: new Set() })
  })
})
