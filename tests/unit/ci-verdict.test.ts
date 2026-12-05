// adapted from RegulatedDay tests/unit/ci-verdict.test.ts @ eb54cd3
// The verdict of the CI job „Wynik CI i wydanie” (T567): `scripts/ci-verdict.mjs`.
import { spawnSync } from 'node:child_process'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const SCRIPT = join(process.cwd(), 'scripts', 'ci-verdict.mjs')
const BUILDS = ['same-tree', 'windows-build', 'ios']
const TESTS = ['test', 'e2e', 'e2e-mobile', 'node-gate', 'windows-tests', 'windows-next', 'windows-smoke', 'windows-update', 'ios-sim']

type Need = { result: string; outputs?: Record<string, string> }

function verdict(needs: Record<string, Need> | string, builds = BUILDS) {
  const env = { ...process.env, NEEDS: typeof needs === 'string' ? needs : JSON.stringify(needs) }
  return spawnSync(process.execPath, [SCRIPT, ...builds], { encoding: 'utf8', env })
}

/** The needs of a run: same-tree with its answer, the builds and the tests with the results given. */
function run(tested: boolean, results: Partial<Record<string, string>> = {}): Record<string, Need> {
  const needs: Record<string, Need> = { 'same-tree': { result: results['same-tree'] ?? 'success', outputs: { tested: String(tested) } } }
  for (const job of [...BUILDS.slice(1), ...TESTS]) needs[job] = { result: results[job] ?? 'success', outputs: {} }
  return needs
}

const skippedTests = Object.fromEntries(TESTS.map((job) => [job, 'skipped']))

describe('ci-verdict.mjs', () => {
  it('passes when every job succeeded', () => {
    const r = verdict(run(false))
    expect(r.status, r.stdout).toBe(0)
  })

  it('fails on a failed or a cancelled job and names it', () => {
    const failed = verdict(run(false, { 'windows-smoke': 'failure' }))
    expect(failed.status).toBe(1)
    expect(failed.stdout).toContain('::error::Zadanie windows-smoke: failure.')
    const cancelled = verdict(run(false, { 'ios-sim': 'cancelled' }))
    expect(cancelled.status).toBe(1)
    expect(cancelled.stdout).toContain('::error::Zadanie ios-sim: cancelled.')
  })

  it('a skipped test job passes only for a tree tested in a pull request', () => {
    expect(verdict(run(false, { 'windows-update': 'skipped' })).status).toBe(1)
    const tested = verdict(run(true, skippedTests))
    expect(tested.status, tested.stdout).toBe(0)
    expect(tested.stdout).toContain('testy pominięte')
  })

  it('a tested tree still needs its builds and every job that ran to pass', () => {
    expect(verdict(run(true, { ...skippedTests, 'windows-build': 'skipped' })).status).toBe(1)
    expect(verdict(run(true, { ...skippedTests, ios: 'skipped' })).status).toBe(1)
    expect(verdict(run(true, { ...skippedTests, 'windows-build': 'failure' })).status).toBe(1)
    expect(verdict(run(true, { ...skippedTests, e2e: 'failure' })).status).toBe(1)
  })

  it('fails when same-tree did not succeed (its answer is not trusted) or the needs are missing', () => {
    expect(verdict(run(true, { ...skippedTests, 'same-tree': 'failure' })).status).toBe(1)
    expect(verdict({}).status).toBe(1)
    expect(verdict('not json').status).toBe(1)
  })

  it('fails when a build named on the command line is not among the needs (a job left out of `needs:`)', () => {
    const needs = run(false)
    delete needs.ios
    const r = verdict(needs)
    expect(r.status).toBe(1)
    expect(r.stdout).toContain('::error::Zadanie ios: brak w needs.')
  })
})
