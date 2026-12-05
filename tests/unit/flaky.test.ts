// The log of flaky tests (T568): `scripts/flaky.mjs` lists the tests that passed only on their retry (Windows CI), as a
// warning – never a failure of the job.
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

const SCRIPT = join(process.cwd(), 'scripts', 'flaky.mjs')
let dir = ''
beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), 'fi-flaky-'))
})
afterAll(() => rmSync(dir, { recursive: true, force: true }))

/** A Playwright JSON report: suites in suites (a file, its describe), specs with their tests' statuses. */
const REPORT = {
  suites: [
    {
      title: 'smoke.spec.ts',
      file: 'smoke.spec.ts',
      specs: [{ title: 'start', file: 'smoke.spec.ts', tests: [{ status: 'expected' }] }],
      suites: [
        {
          title: 'Operacje',
          file: 'operations.spec.ts',
          specs: [
            { title: 'dodanie operacji', file: 'operations.spec.ts', tests: [{ status: 'flaky' }] },
            { title: 'usunięcie z Cofnij', file: 'operations.spec.ts', tests: [{ status: 'unexpected' }] },
            { title: 'pominięty', file: 'operations.spec.ts', tests: [{ status: 'skipped' }] }
          ]
        }
      ]
    }
  ]
}

function flaky(files: string[], summary?: string) {
  const env: Record<string, string | undefined> = { ...process.env, GITHUB_STEP_SUMMARY: summary }
  if (!summary) delete env.GITHUB_STEP_SUMMARY
  return spawnSync(process.execPath, [SCRIPT, ...files], { encoding: 'utf8', env })
}

describe('flaky.mjs', () => {
  it('lists only the tests that passed on their retry, as a warning in the log and in the summary', () => {
    const report = join(dir, 'e2e-report.json')
    writeFileSync(report, JSON.stringify(REPORT))
    const summary = join(dir, 'summary.md')
    const r = flaky([report], summary)
    expect(r.status).toBe(0)
    expect(r.stdout).toContain('- operations.spec.ts: dodanie operacji')
    expect(r.stdout).toContain('::warning::Niestabilny test (przeszedł dopiero przy ponowieniu): operations.spec.ts: dodanie operacji')
    expect(r.stdout).not.toContain('usunięcie z Cofnij')
    expect(r.stdout).not.toContain('start')
    expect(readFileSync(summary, 'utf8')).toContain('- operations.spec.ts: dodanie operacji')
  })

  it('no flaky test, no report (the run never started) – a line saying so and success', () => {
    const clean = join(dir, 'clean.json')
    writeFileSync(clean, JSON.stringify({ suites: [{ title: 'a', specs: [{ title: 'b', tests: [{ status: 'expected' }] }] }] }))
    const r = flaky([clean, join(dir, 'missing.json')])
    expect(r.status).toBe(0)
    expect(r.stdout).toContain('Niestabilne testy: brak')
    expect(r.stdout).not.toContain('::warning::')
  })

  it('a report cut short (a run stopped by its limit) is a warning, not a failure of the job', () => {
    const cut = join(dir, 'cut.json')
    writeFileSync(cut, '{"suites": [')
    const r = flaky([cut])
    expect(r.status).toBe(0)
    expect(r.stdout).toContain('::warning::')
    expect(r.stdout).toContain('cut.json')
  })
})
