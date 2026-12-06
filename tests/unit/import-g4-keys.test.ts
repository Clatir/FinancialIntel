/**
 * The keys of the bank's rows frozen (G4-1, I1-3, T665): an operation's `bank.key` is its row's identity across imports –
 * a change of `parseMbank`, `splitDescription`, `parseCsv`, `rowText`, `rowIdentity` or `fingerprint` that gives the same
 * row of a file another key brings every row of an overlapping period in a second time. Written down from the files of
 * `tests/fixtures/` as they read at 1.24.3; a key changed on purpose needs a migration of the keys in the user's folders,
 * never a new expectation here.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { completeMapping, decodeAs, guessCsv, parseMappedCsv } from '@shared/import/csv'
import { parseMbank, rowIdentity, rowKeys, type MbankFile } from '@shared/import/mbank'
import { decodeText } from '@shared/import/text'
import { MBANK_ACCOUNT_ID } from '@shared/schema'

const read = (...path: string[]) => new Uint8Array(readFileSync(join(__dirname, '..', 'fixtures', ...path)))
const mbank = (name: string): MbankFile => parseMbank(decodeText(read('mbank', name)))
function csv(): MbankFile {
  const bytes = read('csv', 'inny_bank.csv')
  const done = completeMapping(guessCsv(bytes)!.draft)
  if (!('mapping' in done)) throw new Error(done.missing)
  return parseMappedCsv(decodeAs(bytes, 'auto'), done.mapping)
}
const BANK_B = '01K4BANKB00000000000000001'

/** A row of a file by its line, with its key on the account: [line, date, amount, key]. */
function keyed(file: MbankFile, accountId: string, lines: number[]): Array<[number, string, number, string]> {
  const keys = rowKeys(file.rows, accountId, file.format === 'csv' ? 'csv' : 'mbank')
  return lines.map((line) => {
    const i = file.rows.findIndex((r) => r.line === line)
    const r = file.rows[i]!
    return [line, r.date, r.amount, keys[i]!]
  })
}

describe('G4-1 (I1-3): klucze wierszy plików z banku – wzorzec', () => {
  it('lista operacji mBanku: wiersz nierozliczony, przelew z adresem, drugi taki sam wiersz dnia (wystąpienie 1)', () => {
    const f = mbank('lista_operacji.csv')
    expect([f.format, f.rows.length]).toEqual(['lista', 269])
    expect(rowIdentity(f.rows[0]!)).toBe('2025-10-17|SKLEP REMONTOWY ZAKUP PRZY UŻYCIU KARTY - INTERNET|-2776')
    expect(keyed(f, MBANK_ACCOUNT_ID, [27, 44, 49, 51, 53])).toEqual([
      [27, '2025-10-17', -2776, 'mbank:1972e5bbf90b34e1:0'],
      [44, '2025-10-11', 63440, 'mbank:8cd407d8ae0bcfaa:0'],
      [49, '2025-10-11', 63440, 'mbank:8cd407d8ae0bcfaa:1'],
      [51, '2025-10-10', 7590, 'mbank:b3d1d70cfb5f6d14:0'],
      [53, '2025-10-09', -1261, 'mbank:75ab52bc0d986c20:1']
    ])
    // A pending row: no mark of it in the description – its settled row in a later file has the same key.
    expect(f.rows[0]!.pending).toBe(true)
  })

  it('historia rachunku mBanku: zakup kartą (sklep w tytule) i przelewy z nadawcą / odbiorcą', () => {
    const f = mbank('historia_rachunku.csv')
    expect([f.format, f.rows.length]).toEqual(['historia', 18])
    expect(rowIdentity(f.rows[16]!)).toBe('2026-09-15|PRZELEW ZEWNĘTRZNY WYCHODZĄCY WSPÓLNOTA MIESZKANIOWA TESTOWA 1 CZYNSZ WRZESIEŃ|-85000')
    expect(keyed(f, MBANK_ACCOUNT_ID, [7, 22, 23, 24])).toEqual([
      [7, '2026-09-02', -1250, 'mbank:bcd6948ed4ff39fa:0'],
      [22, '2026-09-13', -5500, 'mbank:2ec25d55787296bf:0'],
      [23, '2026-09-15', -85000, 'mbank:6109761f7aae39f1:0'],
      [24, '2026-09-28', 500000, 'mbank:30c78656a97e54a6:0']
    ])
  })

  it('CSV innego banku (inny_bank.csv): cały wiersz pliku – dwa takie same zakupy dnia różnią się saldem', () => {
    const f = csv()
    expect([f.format, f.rows.length]).toEqual(['csv', 16])
    expect(keyed(f, BANK_B, [6, 16, 17, 21])).toEqual([
      [6, '2026-10-14', -65000, 'csv:d3e2475a98fe089a:0'],
      [16, '2026-10-04', -1299, 'csv:49132fbf27f9f505:0'],
      [17, '2026-10-04', -1299, 'csv:13be4e1e7b3b6cf4:0'],
      [21, '2026-10-01', 720000, 'csv:94f963b5e059efa3:0']
    ])
  })

  it('klucz zależy od konta (B35): ten sam wiersz na innym koncie – inny klucz', () => {
    const f = mbank('lista_operacji.csv')
    expect(keyed(f, BANK_B, [27])).toEqual([[27, '2025-10-17', -2776, 'mbank:30a5d643bf4a100b:0']])
  })
})
