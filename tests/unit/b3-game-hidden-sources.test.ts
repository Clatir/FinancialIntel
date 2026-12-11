/**
 * B3 (1.25.0, D113, T728, T729, T732): the scan of the sources of the computer's renderer and of the phone – the game's
 * screen (Dowództwo), its windows (the celebrations, the freezing question) and its route are gone; nothing rates nor
 * freezes the game's days, nothing writes the collection `game` nor the game's start; the screens use only the plain
 * helpers of the game's engine (`calc/game.ts` stays, with its tests). The store's and the screens' part:
 * `b3-game-hidden-store.test.ts`.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const ROOT = resolve(__dirname, '../..')

/** Every source file of the computer's renderer and of the phone (relative path → text). */
function sources(): Map<string, string> {
  const out = new Map<string, string>()
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const p = join(dir, name)
      if (statSync(p).isDirectory()) walk(p)
      else if (/\.(ts|tsx)$/.test(name)) out.set(relative(ROOT, p).replaceAll('\\', '/'), readFileSync(p, 'utf8'))
    }
  }
  walk(join(ROOT, 'src/renderer'))
  walk(join(ROOT, 'src/mobile'))
  return out
}
const SOURCES = sources()
const filesMatching = (re: RegExp): string[] => [...SOURCES].filter(([, text]) => re.test(text)).map(([p]) => p)

describe('B3 (T728): bez ekranu Dowództwa, jego okien i trasy', () => {
  it('w źródłach komputera i telefonu nie ma ekranu `command`, jego okien ani trasy', () => {
    expect(existsSync(join(ROOT, 'src/renderer/features/command'))).toBe(false)
    expect(filesMatching(/features\/command\//)).toEqual([])
    expect(filesMatching(/page: 'command'|goPage\('command'\)|=== 'command'/)).toEqual([])
    expect(filesMatching(/GameCelebrations|FreezeQuestion|useCelebrations|useFreezeAsk/)).toEqual([])
  })
})

describe('B3 (T729): gra nie zamraża dni i nie zapisuje game/*.json', () => {
  it('nic w rendererze ani w telefonie nie ocenia dni gry ani nie pisze kolekcji `game` (ani startu gry)', () => {
    expect(existsSync(join(ROOT, 'src/renderer/store/game.ts'))).toBe(false)
    expect(filesMatching(/store\/game['"]/)).toEqual([])
    expect(filesMatching(/\badvanceGame\b|\bgameStartFor\b|\brateDay\b/)).toEqual([])
    expect(filesMatching(/(addRecords?|updateRecord|deleteRecords?|removeRecords?)\(\s*'game'/)).toEqual([])
    expect(filesMatching(/game: \{ \.\.\.f\.settings\.game, start/)).toEqual([])
  })
})

describe('B3 (T732): ekrany bez stopni, klasy okrętu, serii, misji, osiągnięć i naruszeń', () => {
  it('ekrany nie pokazują stopnia, klasy okrętu, serii, misji, osiągnięć ani naruszeń (tylko czyste pomocniki silnika)', () => {
    // Of the game's engine the screens keep only its plain helpers: the weekday names, a day's cost, the killzone's note.
    const allowed = new Set(['WEEKDAY_NAME', 'costOn', 'killzoneNote'])
    const used: string[] = []
    for (const [p, text] of SOURCES)
      for (const m of text.matchAll(/import \{([^}]*)\} from '@shared\/calc\/game'/g))
        for (const name of m[1]!.split(',').map((x) => x.trim().replace(/^type /, '')).filter(Boolean)) if (!allowed.has(name)) used.push(`${p}: ${name}`)
    expect(used).toEqual([])
    expect(filesMatching(/SHIP_CLASS_LABEL|useGameRecords|useGameView/)).toEqual([])
  })
})
