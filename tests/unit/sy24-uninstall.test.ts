// adapted from RD tests/unit/installer-close.test.ts @ 263af64 (macro)
// SY.24 (T902): the uninstaller removes the start with Windows of this installation – never at an update (the old
// version's uninstaller runs then too), never another copy's entry. NSIS does not build here; Windows CI
// (windows-build, windows-update) builds the installer from this file.
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { loginItemName } from '../../src/main/loginItem'

const root = process.cwd()
const builder = createRequire(import.meta.url)(join(root, 'electron-builder.cjs')) as { nsis: { include?: string; deleteAppDataOnUninstall?: boolean } }
const nsh = () => readFileSync(join(root, 'resources', 'installer.nsh'), 'utf8').replace(/\r\n/g, '\n')

/** A macro's body, its comments left out. */
function macro(name: string): string {
  const m = new RegExp(`^!macro ${name}\\b[^\\n]*\\n([\\s\\S]*?)^!macroend`, 'm').exec(nsh())
  expect(m, `!macro ${name}`).not.toBeNull()
  return m![1]!
    .split('\n')
    .filter((l) => !/^\s*;/.test(l))
    .join('\n')
}

/** A `!define`'s value. */
const define = (name: string) => new RegExp(`^!define ${name} "([^"]*)"$`, 'm').exec(nsh())?.[1]

describe('SY.24: odinstalowanie usuwa wpis autostartu tej instalacji (T902)', () => {
  it('electron-builder dołącza skrypt deinstalatora; dane zostają', () => {
    expect(builder.nsis.include).toBe('resources/installer.nsh')
    expect(builder.nsis.deleteAppDataOnUninstall).toBe(false)
    expect(nsh().startsWith('; adapted from RD resources/installer.nsh @ 263af64\n')).toBe(true)
  })

  it('tylko odinstalowanie ręczne – całe makro pod ${ifNot} ${isUpdated} (aktualizacja zostawia autostart)', () => {
    const body = macro('customUnInstall').trim()
    expect(body.startsWith('${ifNot} ${isUpdated}\n')).toBe(true)
    expect(body.endsWith('${endIf}')).toBe(true)
    // Nothing of the step outside the condition.
    const inner = body.slice('${ifNot} ${isUpdated}\n'.length, -'${endIf}'.length)
    expect(inner).toContain('DeleteRegValue')
    expect(nsh()).toMatch(/^!include "LogicLib\.nsh"$/m)
  })

  it('wpis „Financial Intel” w Run i StartupApproved\\Run – nazwa z loginItemName(false); nigdy wpis portable', () => {
    expect(define('FI_RUN_NAME')).toBe(loginItemName(false))
    expect(define('FI_RUN_NAME')).not.toBe(loginItemName(true))
    expect(define('FI_RUN_KEY')).toBe('Software\\Microsoft\\Windows\\CurrentVersion\\Run')
    expect(define('FI_APPROVED_KEY')).toBe('Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\StartupApproved\\Run')
    const body = macro('customUnInstall')
    expect(body).toContain('DeleteRegValue HKCU "${FI_RUN_KEY}" "${FI_RUN_NAME}"')
    expect(body).toContain('DeleteRegValue HKCU "${FI_APPROVED_KEY}" "${FI_RUN_NAME}"')
    expect(body.match(/DeleteRegValue/g)).toHaveLength(2)
  })

  it('tylko wpis, który uruchamia exe tej instalacji ("$INSTDIR\\…exe" na początku wartości) – wpis innej kopii zostaje', () => {
    const body = macro('customUnInstall')
    const read = body.indexOf('ReadRegStr $R0 HKCU "${FI_RUN_KEY}" "${FI_RUN_NAME}"')
    expect(read).toBeGreaterThan(-1)
    // The value's beginning, as long as this exe in quotes, compared with it (StrCmp – without the letters' case).
    expect(body).toMatch(/StrCpy \$R1 '"\$INSTDIR\\\$\{APP_EXECUTABLE_FILENAME\}"'\n\s*StrLen \$R2 \$R1\n\s*StrCpy \$R0 \$R0 \$R2\n\s*\$\{if\} \$R0 == \$R1\n/)
    // Both removals only inside that comparison.
    const cond = body.indexOf('${if} $R0 == $R1')
    const end = body.indexOf('${endIf}', cond)
    for (const del of body.matchAll(/DeleteRegValue/g)) {
      expect(del.index).toBeGreaterThan(cond)
      expect(del.index).toBeLessThan(end)
    }
    expect(read).toBeLessThan(cond)
    // The registers given back as they were (the template's next steps use $R0).
    expect(body).toMatch(/Push \$R0\n\s*Push \$R1\n\s*Push \$R2\n/)
    expect(body).toMatch(/Pop \$R2\n\s*Pop \$R1\n\s*Pop \$R0\n/)
  })
})
