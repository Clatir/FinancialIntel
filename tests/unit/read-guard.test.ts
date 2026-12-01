// T563: the PreToolUse hook that refuses Read without `limit` of large docs/**/*.md and CHANGELOG.md (fail-open).
import { spawnSync } from 'node:child_process'
import { statSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { guardedPath, LIMIT_BYTES, refusal } from '../../.claude/hooks/read-guard-lib.mjs'

const repo = resolve(__dirname, '../..')
const hook = join(repo, '.claude/hooks/read-guard.mjs')
const big = () => LIMIT_BYTES + 1
const small = () => LIMIT_BYTES

describe('guardedPath', () => {
  const posix = { root: '/home/u/fi', platform: 'linux' }
  const win = { root: 'C:\\Users\\Szymon\\FinancialIntel\\', platform: 'win32' }

  it('guards docs/**/*.md and CHANGELOG.md, nothing else', () => {
    expect(guardedPath('/home/u/fi/docs/decyzje.md', posix)).toBe('docs/decyzje.md')
    expect(guardedPath('/home/u/fi/docs/archiwum/audyt/x.md', posix)).toBe('docs/archiwum/audyt/x.md')
    expect(guardedPath('/home/u/fi/CHANGELOG.md', posix)).toBe('CHANGELOG.md')
    expect(guardedPath('/home/u/fi/README.md', posix)).toBeNull()
    expect(guardedPath('/home/u/fi/docs/przyklady/a.csv', posix)).toBeNull()
    expect(guardedPath('/home/u/fi/src/docs/a.md', posix)).toBeNull()
    expect(guardedPath('/home/u/fi/tests/CHANGELOG.md', posix)).toBeNull()
    expect(guardedPath('/home/u/other/docs/a.md', posix)).toBeNull()
    expect(guardedPath('/home/u/fi', posix)).toBeNull()
  })

  it('resolves a relative path against cwd', () => {
    expect(guardedPath('docs/plan.md', { ...posix, cwd: '/home/u/fi' })).toBe('docs/plan.md')
    expect(guardedPath('plan.md', { ...posix, cwd: '/home/u/fi/docs' })).toBe('docs/plan.md')
    expect(guardedPath('../docs/plan.md', { ...posix, cwd: '/home/u/fi/src' })).toBe('docs/plan.md')
  })

  it('reads Windows paths: backslashes, forward slashes, letter case and the Git Bash form', () => {
    expect(guardedPath('C:\\Users\\Szymon\\FinancialIntel\\docs\\decyzje.md', win)).toBe('docs/decyzje.md')
    expect(guardedPath('C:/Users/Szymon/FinancialIntel/docs/archiwum/x.md', win)).toBe('docs/archiwum/x.md')
    expect(guardedPath('c:\\users\\szymon\\financialintel\\Docs\\Plan.MD', win)).toBe('Docs/Plan.MD')
    expect(guardedPath('C:\\Users\\Szymon\\FinancialIntel\\changelog.md', win)).toBe('changelog.md')
    expect(guardedPath('/c/Users/Szymon/FinancialIntel/CHANGELOG.md', win)).toBe('CHANGELOG.md')
    expect(guardedPath('D:\\FinancialIntel\\docs\\decyzje.md', win)).toBeNull()
    expect(guardedPath('C:\\Users\\Szymon\\FinancialIntel\\src\\a.md', win)).toBeNull()
  })

  it('anything that is not a path is not guarded', () => {
    expect(guardedPath(undefined, posix)).toBeNull()
    expect(guardedPath('', posix)).toBeNull()
    expect(guardedPath(42, posix)).toBeNull()
  })
})

describe('refusal', () => {
  const opts = { root: '/home/u/fi', platform: 'linux' }
  const read = (tool_input: unknown) => ({ tool_name: 'Read', tool_input })

  it('refuses a whole read of a large guarded file, with the hint', () => {
    const reason = refusal(read({ file_path: '/home/u/fi/docs/decyzje-techniczne-T1-T249.md' }), { ...opts, sizeOf: big })
    expect(reason).toContain('docs/decyzje-techniczne-T1-T249.md')
    expect(reason).toContain('Grep')
    expect(reason).toContain('limit')
  })

  it('allows a read with limit (also with offset), a file of at most 100 KB and other tools', () => {
    expect(refusal(read({ file_path: '/home/u/fi/CHANGELOG.md', limit: 60 }), { ...opts, sizeOf: big })).toBeNull()
    expect(refusal(read({ file_path: '/home/u/fi/CHANGELOG.md', offset: 1, limit: 0 }), { ...opts, sizeOf: big })).toBeNull()
    expect(refusal(read({ file_path: '/home/u/fi/CHANGELOG.md' }), { ...opts, sizeOf: small })).toBeNull()
    expect(refusal({ tool_name: 'Grep', tool_input: { path: '/home/u/fi/CHANGELOG.md' } }, { ...opts, sizeOf: big })).toBeNull()
  })

  it('a read with offset but without limit is still a read of the rest – refused', () => {
    expect(refusal(read({ file_path: '/home/u/fi/CHANGELOG.md', offset: 10 }), { ...opts, sizeOf: big })).not.toBeNull()
  })

  it('fail-open: missing file, bad input', () => {
    const missing = () => {
      throw new Error('ENOENT')
    }
    expect(refusal(read({ file_path: '/home/u/fi/docs/none.md' }), { ...opts, sizeOf: missing })).toBeNull()
    expect(refusal(null, { ...opts, sizeOf: big })).toBeNull()
    expect(refusal({ tool_name: 'Read' }, { ...opts, sizeOf: big })).toBeNull()
    expect(refusal(read('docs/x.md'), { ...opts, sizeOf: big })).toBeNull()
    expect(refusal(read({ file_path: '/home/u/fi/docs/x.md' }), { ...opts, sizeOf: () => Number.NaN })).toBeNull()
  })
})

// The hook as Claude Code runs it: JSON on stdin, decision on stdout, always exit 0. On the Windows CI job the paths
// below are Windows paths (backslashes), so this is the Windows check too.
describe('read-guard.mjs', () => {
  const run = (stdin: string) => spawnSync(process.execPath, [hook], { input: stdin, encoding: 'utf8', cwd: repo })
  const frozen = join(repo, 'docs', 'decyzje-techniczne-T250-T399.md')

  it('the frozen range file used below is over the limit', () => {
    expect(statSync(frozen).size).toBeGreaterThan(LIMIT_BYTES)
  })

  it('denies a whole Read of a large docs file', () => {
    const r = run(JSON.stringify({ tool_name: 'Read', tool_input: { file_path: frozen }, cwd: repo }))
    expect(r.status).toBe(0)
    const out = JSON.parse(r.stdout)
    expect(out.hookSpecificOutput.hookEventName).toBe('PreToolUse')
    expect(out.hookSpecificOutput.permissionDecision).toBe('deny')
    expect(out.hookSpecificOutput.permissionDecisionReason).toContain('docs/decyzje-techniczne-T250-T399.md')
  })

  it('on Windows, a path with another letter case of the drive is denied too', () => {
    if (process.platform !== 'win32') return
    const drive = frozen.charAt(0)
    const other = drive === drive.toUpperCase() ? drive.toLowerCase() : drive.toUpperCase()
    const r = run(JSON.stringify({ tool_name: 'Read', tool_input: { file_path: other + frozen.slice(1) } }))
    expect(JSON.parse(r.stdout).hookSpecificOutput.permissionDecision).toBe('deny')
  })

  it('allows with limit, a small file, and fails open on bad input', () => {
    for (const stdin of [
      JSON.stringify({ tool_name: 'Read', tool_input: { file_path: frozen, limit: 40 } }),
      JSON.stringify({ tool_name: 'Read', tool_input: { file_path: join(repo, 'docs', 'plan.md') } }),
      JSON.stringify({ tool_name: 'Read', tool_input: { file_path: join(repo, 'docs', 'nie-ma.md') } }),
      'not json',
      ''
    ]) {
      const r = run(stdin)
      expect(r.status).toBe(0)
      expect(r.stdout).toBe('')
    }
  })
})
