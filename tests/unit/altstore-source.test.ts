// The AltStore source of a release (`scripts/altstore-source.mjs`, T309; RD 8bdb39a5): the .ipa read once – its size and
// sha256 from the same bytes (AltStore / SideStore checks the downloaded file by it); empty notes (a version without its
// section in CHANGELOG) – the version's name; the texts in plain words of the app (D113, D117).
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

const SCRIPT = join(process.cwd(), 'scripts', 'altstore-source.mjs')
let dir = ''
beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), 'fi-altstore-'))
})
afterAll(() => rmSync(dir, { recursive: true, force: true }))

interface Source {
  subtitle: string
  apps: Array<{ subtitle: string; localizedDescription: string; versions: Array<{ version: string; size: number; sha256: string; localizedDescription: string; downloadURL: string }> }>
}

function run(notes?: string): Source {
  const ipa = join(dir, 'Financial-Intel.ipa')
  writeFileSync(ipa, IPA)
  const args = [SCRIPT, '9.9.9', ipa, 'Clatir/FinancialIntel']
  if (notes !== undefined) {
    const file = join(dir, 'notes.md')
    writeFileSync(file, notes)
    args.push(file)
  }
  const r = spawnSync(process.execPath, args, { encoding: 'utf8' })
  expect(r.status, r.stderr).toBe(0)
  return JSON.parse(r.stdout) as Source
}

// Bytes of a fake .ipa, not text: the hash is of the file as it is.
const IPA = Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x00, 0xff, 0x10, 0x80, ...Buffer.from('Payload/App.app')])

describe('źródło AltStore wydania', () => {
  it('wersja ma sha256 i rozmiar z bajtów tego samego pliku .ipa', () => {
    const v = run('## 9.9.9\n\n- Nowość.\n').apps[0]!.versions[0]!
    expect(v.sha256).toBe(createHash('sha256').update(IPA).digest('hex'))
    expect(v.sha256).toMatch(/^[0-9a-f]{64}$/)
    expect(v.size).toBe(IPA.length)
    expect(v.version).toBe('9.9.9')
    expect(v.downloadURL).toBe('https://github.com/Clatir/FinancialIntel/releases/download/v9.9.9/Financial-Intel.ipa')
    expect(v.localizedDescription).toBe('9.9.9\n\n- Nowość.')
  })

  it('pusty plik notatek (wersja bez sekcji w CHANGELOG) – opis zapasowy, nigdy pusty; bez pliku – też', () => {
    expect(run('').apps[0]!.versions[0]!.localizedDescription).toBe('Financial Intel 9.9.9')
    expect(run('\n  \n').apps[0]!.versions[0]!.localizedDescription).toBe('Financial Intel 9.9.9')
    expect(run().apps[0]!.versions[0]!.localizedDescription).toBe('Financial Intel 9.9.9')
  })

  it('teksty widoczne w AltStore – zwykłe nazwy ekranów aplikacji, bez metafor gry', () => {
    const s = run('- x')
    expect(s.subtitle).toBe('Osobisty budżet – na telefonie')
    expect(s.apps[0]!.subtitle).toBe('Ten sam budżet co na komputerze (OneDrive)')
    expect(s.apps[0]!.localizedDescription).toBe(
      'Osobisty budżet: Pulpit, szybki wpis, Operacje, Plan miesiąca, Cele, Nadchodzące i Powiadomienia. Czyta i zapisuje ten sam folder danych na OneDrive co aplikacja na Windows.'
    )
    for (const t of [s.subtitle, s.apps[0]!.subtitle, s.apps[0]!.localizedDescription]) expect(t).not.toMatch(/okręt|kapitan|mostek|radar|meldun/iu)
  })
})
