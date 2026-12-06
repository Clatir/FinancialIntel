// The Node.js gate of npm's lifecycle scripts (scripts/check-node.mjs, C-5 / T703): the toolchain needs Node ≥ 22.12 –
// Vitest 5, Electron 44 and @capacitor/cli say so in their `engines` – whatever `process.features.require_module` says
// (Node 20.19 has require(esm) too and still is too old).
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { runInNewContext } from 'node:vm'
import { describe, expect, it } from 'vitest'

const source = readFileSync(join(process.cwd(), 'scripts', 'check-node.mjs'), 'utf8')

/** The script run on a stand-in `process`: its exit code (0 = it let the version through) and what it printed. */
function gate(node: string, requireModule: boolean | undefined, env: Record<string, string> = {}): { code: number; err: string } {
  const err: string[] = []
  let code = 0
  const exit = (c: number) => {
    code = c
    throw new Error('exit')
  }
  const proc = { versions: { node }, features: requireModule === undefined ? {} : { require_module: requireModule }, env, exit }
  try {
    runInNewContext(source, { process: proc, console: { error: (s: string) => err.push(s) } })
  } catch (e) {
    if ((e as Error).message !== 'exit') throw e
  }
  return { code, err: err.join('\n') }
}

describe('scripts/check-node.mjs (C-5)', () => {
  it('stops Node 20 even with require(esm) (20.19+)', () => {
    const r = gate('20.19.0', true)
    expect(r.code).toBe(1)
    expect(r.err).toContain('jest za stary')
    expect(gate('20.20.1', true).code).toBe(1)
  })

  it('stops Node 20.12 and 22.11 (no require(esm))', () => {
    expect(gate('20.12.0', false).code).toBe(1)
    expect(gate('22.11.0', false).code).toBe(1)
    expect(gate('22.11.0', undefined).code).toBe(1)
  })

  it('lets 22.12, 24 and 26 through', () => {
    expect(gate('22.12.0', true).code).toBe(0)
    expect(gate('24.21.0', true).code).toBe(0)
    expect(gate('26.0.0', undefined).code).toBe(0)
  })

  it('stops 22.12+ run with require(esm) turned off (--no-experimental-require-module) – its own message, not „too old”', () => {
    const r = gate('22.12.0', false)
    expect(r.code).toBe(1)
    expect(r.err).not.toContain('jest za stary')
    expect(r.err).toContain('ma wyłączone require(esm)')
    expect(r.err).toContain('--no-experimental-require-module')
    expect(r.err).toContain('NODE_OPTIONS')
    // The variable's value said when it is set (the flag usually comes from it).
    const set = gate('24.21.0', false, { NODE_OPTIONS: '--max-old-space-size=4096 --no-experimental-require-module' })
    expect(set.code).toBe(1)
    expect(set.err).toContain('NODE_OPTIONS=--max-old-space-size=4096 --no-experimental-require-module')
  })

  it('a version too old is said as such even with require(esm) turned off', () => {
    const r = gate('22.11.0', false)
    expect(r.err).toContain('jest za stary')
    expect(r.err).not.toContain('ma wyłączone require(esm)')
  })
})
