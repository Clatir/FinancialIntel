// adapted from RegulatedDay tests/unit/ci-shape.test.ts and tests/unit/ios-ipa-step.test.ts @ eb54cd3
// The shape of CI (T566–T569) pinned in ci.yml: Linux, Windows and the iPhone start together, every job has a limit, the
// release follows only the verdict of every job, a tree tested in its pull request is not tested again on main, and a failed
// xcodebuild fails its step.
import { spawnSync } from 'node:child_process'
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { delimiter, dirname, join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

const read = (...path: string[]) => readFileSync(join(process.cwd(), ...path), 'utf8').replace(/\r\n/g, '\n')
const ci = read('.github', 'workflows', 'ci.yml')

/** The ids of the jobs: the keys indented by two spaces after `jobs:`. */
const JOBS = (() => {
  const lines = ci.split('\n')
  return lines.slice(lines.indexOf('jobs:') + 1).flatMap((l) => /^ {2}([\w-]+):\s*$/.exec(l)?.slice(1) ?? [])
})()

/** A job's YAML without its comments: from its key to the first line indented by two spaces or less (the next job or its comment). */
function job(id: string): string {
  const lines = ci.split('\n')
  const at = lines.indexOf(`  ${id}:`, lines.indexOf('jobs:'))
  expect(at, `job ${id}`).toBeGreaterThan(-1)
  const out = [lines[at]]
  for (const line of lines.slice(at + 1)) {
    if (line.trim() && !line.startsWith('   ')) break
    if (!/^\s*#/.test(line)) out.push(line)
  }
  return `${out.join('\n')}\n`
}

/** The steps of a job, each as its YAML (from its `- ` to the next step). */
function steps(block: string): string[] {
  const at = block.indexOf('\n    steps:\n')
  expect(at, 'steps').toBeGreaterThan(-1)
  return block
    .slice(at + '\n    steps:\n'.length)
    .split(/\n(?= {6}- )/)
    .map((s) => `${s}\n`)
}

/** A step's YAML by its name. */
function step(block: string, name: string): string {
  const found = steps(block).filter((s) => s.includes(`name: ${name}`))
  expect(found, `step ${name}`).toHaveLength(1)
  return found[0]!
}

/** The shell script of a step (`run: |`), dedented. */
function script(stepYaml: string): string {
  const lines = stepYaml.split('\n')
  const at = lines.findIndex((l) => l.trim() === 'run: |')
  expect(at, 'run: |').toBeGreaterThan(-1)
  const indent = /^\s*/.exec(lines[at]!)![0].length + 2
  const out: string[] = []
  for (const l of lines.slice(at + 1)) {
    if (l.trim() && !l.startsWith(' '.repeat(indent))) break
    out.push(l.slice(indent))
  }
  return out.join('\n')
}

/** The ids in the job's `needs:` line. */
const needsOf = (block: string): string[] =>
  (/\n {4}needs: \[?([^\]\n]*)\]?\n/.exec(block)?.[1] ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)

/** The job's own `if:` (the line at the job's level). */
const ifOf = (block: string): string => /\n {4}if: (.*)\n/.exec(block)?.[1] ?? ''

const LINUX = ['test', 'e2e', 'e2e-mobile', 'node-gate']
/** Builds and the jobs that gather run also for a tree tested in its pull request; every other job is a test job. */
const BUILDS = ['windows-build', 'ios']
const GATHER = ['same-tree', 'verdict', 'tested-tree']
// The released files' own checks (the packaged app's E2E, the start in the simulator) run for a tested tree too: what
// users get is this run's build, not the pull request's.
const RELEASED = ['windows-smoke', 'ios-sim']
const TESTS = JOBS.filter((j) => !BUILDS.includes(j) && !GATHER.includes(j))

describe('ci.yml – jobs and their order (T566)', () => {
  it('Linux, Windows and the iPhone in parallel jobs', () => {
    expect(JOBS).toEqual(expect.arrayContaining([...GATHER, ...BUILDS]))
    expect([...TESTS].sort()).toEqual(
      [...LINUX, 'windows-tests', 'windows-next', 'windows-smoke', 'windows-update', 'ios-sim'].sort()
    )
  })

  it('every job has a limit (timeout-minutes)', () => {
    for (const id of JOBS) expect(job(id), id).toMatch(/\n {4}timeout-minutes: \d+\n/)
  })

  it('Windows and the iPhone do not wait for Linux', () => {
    expect(needsOf(job('windows-build'))).toEqual([])
    for (const id of JOBS.filter((j) => j.startsWith('windows-') || j.startsWith('ios')))
      for (const linux of LINUX) expect(needsOf(job(id)), id).not.toContain(linux)
  })

  it('a job reads only the results and outputs of the jobs it needs', () => {
    for (const id of JOBS) {
      const block = job(id)
      const used = [...block.matchAll(/\bneeds\.([\w-]+)\./g)].map((m) => m[1])
      for (const name of used) expect(needsOf(block), `${id} reads needs.${name}`).toContain(name)
    }
  })

  it("a pull request's newer push cancels its run; a push to the default branch never does", () => {
    expect(ci).toContain("concurrency:\n  group: ci-${{ github.ref }}\n  cancel-in-progress: ${{ github.event_name == 'pull_request' }}\n")
  })

  it('every upload of an artifact may be repeated by a re-run (overwrite)', () => {
    const lines = ci.split('\n')
    const uploads = lines.flatMap((l, i) => (/^ {6}- uses: actions\/upload-artifact@/.test(l) ? [i] : []))
    expect(uploads.length).toBeGreaterThan(10)
    for (const at of uploads) {
      const body: string[] = []
      for (const l of lines.slice(at + 1)) {
        if (l.trim() && !l.startsWith('        ')) break
        body.push(l)
      }
      const name = body.find((l) => l.trim().startsWith('name:'))?.trim()
      expect(body.join('\n'), name).toContain('overwrite: true')
    }
  })
})

describe('ci.yml – the verdict, the release and the tested tree (T567)', () => {
  it('every test job is skipped only for a tree tested in its pull request; the builds never', () => {
    for (const id of TESTS) {
      const block = job(id)
      expect(needsOf(block), id).toContain('same-tree')
      if (RELEASED.includes(id)) continue
      expect(ifOf(block), id).toContain("needs.same-tree.outputs.tested != 'true'")
    }
    for (const id of [...BUILDS, ...RELEASED]) expect(ifOf(job(id)) ?? '', id).not.toContain('tested')
    // The .ipa is built for a tested tree too, its tests only otherwise.
    expect(step(job('ios'), "Phone's E2E in WebKit")).toContain("if: needs.same-tree.outputs.tested != 'true'")
  })

  it('the verdict runs after a failure and a cancel, on Linux, needs every job and comes before the release', () => {
    const v = job('verdict')
    expect(v).toContain('name: Wynik CI i wydanie')
    expect(ifOf(v)).toMatch(/^\$\{\{ always\(\) && /)
    expect(v).toContain('\n    runs-on: ubuntu-latest\n')
    expect([...needsOf(v)].sort()).toEqual(JOBS.filter((j) => !['verdict', 'tested-tree'].includes(j)).sort())
    // Only what the verdict needs runs in a cancelled run: the checkout and the verdict.
    expect(v.match(/if: always\(\)/g)).toHaveLength(2)
    expect(v).toMatch(/- uses: actions\/checkout@[0-9a-f]{40} # v5[.\d]*\n {8}if: always\(\)\n/)
    const verdict = step(v, 'Every job passed')
    expect(verdict).toContain('if: always()')
    expect(verdict).toContain('NEEDS: ${{ toJSON(needs) }}')
    expect(verdict).toContain('run: node scripts/ci-verdict.mjs same-tree windows-build ios')
    const publish = step(v, 'Publish v<version> (once per version)')
    expect(publish).toContain("if: ${{ success() && !cancelled() && github.event_name == 'push' }}")
    expect(v.indexOf('ci-verdict.mjs')).toBeLessThan(v.indexOf('Publish v<version>'))
    // The rest of the job (the build to try out too) only after a passing verdict, never in a cancelled run.
    for (const s of steps(v).slice(2)) expect(s).toMatch(/if: \$\{\{ success\(\) && !cancelled\(\)/)
  })

  it('a release is made only by the verdict, at once with the .ipa of its own run (C-2, T701)', () => {
    for (const id of JOBS) {
      const block = job(id)
      if (id !== 'verdict') expect(block, id).not.toContain('gh release')
      if (id !== 'verdict') expect(block, id).not.toContain('contents: write')
    }
    expect(JOBS).not.toContain('ios-release')
    const v = job('verdict')
    expect(needsOf(v)).toContain('ios')
    const ipa = steps(v).find((s) => s.includes('name: Financial-Intel-ipa-${{ github.sha }}'))
    expect(ipa, 'the .ipa of this run downloaded').toBeDefined()
    expect(ipa).toContain("if: ${{ success() && !cancelled() && github.event_name == 'push' }}")
    expect(ipa).toContain('path: release')
    expect(v.indexOf('name: Financial-Intel-ipa-')).toBeLessThan(v.indexOf('Publish v<version>'))
  })

  it('the tested tree is left only after every test and build passed, in a pull request', () => {
    const block = job('tested-tree')
    expect(ifOf(block)).toBe("${{ success() && github.event_name == 'pull_request' }}")
    expect([...needsOf(block)].sort()).toEqual([...TESTS, ...BUILDS].sort())
    expect(block).toContain('name: tested-tree-${{ steps.tree.outputs.tree }}')
  })

  it("same-tree looks up the tree only for a push to the default branch, and only runs of this repository's branches", () => {
    const block = job('same-tree')
    expect(needsOf(block)).toEqual([])
    expect(block).toContain('actions: read')
    const s = script(step(block, 'Artifact tested-tree-<tree> of a pull request'))
    expect(s).toContain('.workflow_run.head_repository_id == .workflow_run.repository_id')
    expect(s).toContain('.expired == false')
  })
})

describe('ci.yml – the steps of Linux, Windows and the iPhone (T566, T568, T569)', () => {
  it('Linux: the three versions of Node, the checks of the code, the release notes and the context limits', () => {
    const t = job('test')
    expect(t).toContain("node: ['22.12.0', '24', '26']")
    expect(t).toContain('node scripts/check-code.mjs --self-test')
    expect(t).toContain('run: node scripts/release-notes.mjs > /dev/null')
    expect(t).toContain('run: node scripts/check-context.mjs')
    // Node 20.19+ has require(esm) and is still too old (C-5, T703): both stop at the gate.
    expect(job('node-gate')).toContain("node: ['20.19.0', '22.11.0']")
    expect(job('node-gate')).toContain('node-version: ${{ matrix.node }}')
  })

  it("Linux: the computer's E2E in two halves, the phone's E2E in a job of its own, both without retries", () => {
    const e = job('e2e')
    expect(e).toContain('shard: [1, 2]')
    expect(e).toContain('fail-fast: false')
    expect(e).toContain('xvfb-run -a npx playwright test --shard=${{ matrix.shard }}/2')
    expect(job('e2e-mobile')).toContain('run: npm run test:e2e:mobile')
    expect(read('playwright.mobile.config.ts')).not.toContain('retries')
  })

  it('Windows: build-windows.cmd on an old system Node.js, its unit tests beside it', () => {
    const b = job('windows-build')
    expect(b).toContain("node-version: '20.12.0'")
    const build = step(b, 'build-windows.cmd')
    expect(build).toContain('shell: cmd')
    expect(build).toContain('run: build-windows.cmd -SkipTests')
    expect(job('windows-tests')).toContain('run: npm test')
  })

  it("Windows: the packaged app's E2E in four parts with one retry and the log of flaky tests", () => {
    const s = job('windows-smoke')
    expect(needsOf(s)).toEqual(['same-tree', 'windows-build'])
    expect(s).toContain('shard: [1, 2, 3, 4]')
    expect(s).toContain('fail-fast: false')
    const e2e = step(s, 'E2E spakowanej aplikacji')
    expect(e2e).toMatch(/timeout-minutes: \d+/)
    expect(e2e).toContain('FI_E2E_EXECUTABLE')
    expect(e2e).toContain('npx playwright test --shard=${{ matrix.shard }}/4')
    const flaky = step(s, 'Dziennik niestabilnych testów')
    expect(flaky).toContain('if: always()')
    expect(flaky).toContain('run: node scripts/flaky.mjs test-results/e2e-report.json')
    // The report the log reads: written only on Windows CI, with one retry.
    const config = read('playwright.config.ts')
    expect(config).toContain("const windowsCi = !!process.env.CI && process.platform === 'win32'")
    expect(config).toContain('retries: windowsCi ? 1 : 0')
    expect(config).toContain("['json', { outputFile: 'test-results/e2e-report.json' }]")
  })

  it('Windows: the update test checks its files first (it skips itself without the next version) and logs flaky tests', () => {
    const u = job('windows-update')
    expect(needsOf(u)).toEqual(['same-tree', 'windows-build', 'windows-next'])
    const files = u.indexOf('- name: Pliki z windows-build i windows-next')
    expect(files).toBeGreaterThan(-1)
    expect(files).toBeLessThan(u.indexOf('- name: Update test'))
    const test = step(u, 'Update test')
    expect(test).toMatch(/timeout-minutes: \d+/)
    expect(test).toContain('FI_UPDATE_TO_VERSION: ${{ needs.windows-next.outputs.version }}')
    expect(step(u, 'Dziennik niestabilnych testów')).toContain('run: node scripts/flaky.mjs test-results/update-report.json')
    const config = read('playwright.update.config.ts')
    expect(config).toContain('retries: process.env.CI ? 1 : 0')
    expect(config).toContain("['json', { outputFile: 'test-results/update-report.json' }]")
    expect(job('windows-next')).toContain('version: ${{ steps.next.outputs.version }}')
  })

  it("iPhone: the built web app is checked for iOS 16 before it goes into the .ipa", () => {
    const i = job('ios')
    const build = i.indexOf('run: npm run build:mobile\n')
    const check = i.indexOf('run: node scripts/check-code.mjs --mobile')
    expect(build).toBeGreaterThan(-1)
    expect(check).toBeGreaterThan(build)
    expect(check).toBeLessThan(i.indexOf('npx cap sync ios'))
  })

  it('iPhone: every step that pipes xcodebuild runs in bash with pipefail; the .ipa has its executable', () => {
    let piped = 0
    for (const id of ['ios', 'ios-sim'])
      for (const s of steps(job(id)).filter((x) => /xcodebuild [^\n]*\\\n[\s\S]*\| tail|xcodebuild [^\n]*\| tail/.test(x))) {
        piped++
        expect(s, id).toContain('shell: bash')
        expect(s, id).toMatch(/timeout-minutes: \d+/)
      }
    expect(piped).toBe(2)
    expect(step(job('ios'), 'Build the .ipa')).toContain('test -x build/ios/Build/Products/Release-iphoneos/App.app/App')
  })
})

describe('the step „Build the .ipa” against a fake xcodebuild (T568, RegulatedDay T4460)', () => {
  const ipaStep = step(job('ios'), 'Build the .ipa')
  /** Its shell script; GitHub substitutes the expressions before bash sees them. */
  const ipaScript = script(ipaStep).replace(/\$\{\{\s*github\.run_number\s*\}\}/g, '42')
  /** How GitHub Actions runs a step on macOS: no `shell:` = `bash -e {0}`, `shell: bash` = `bash --noprofile --norc -eo pipefail {0}`. */
  const shellFlags = /\n\s+shell: bash\n/.test(ipaStep) ? ['--noprofile', '--norc', '-eo', 'pipefail'] : ['-e']
  const probe = spawnSync('bash', ['-c', 'echo "$BASH_VERSION"'], { encoding: 'utf8' })
  const hasBash = probe.status === 0 && /^\d/.test(probe.stdout)
  const itBash = it.skipIf(!hasBash)
  let work = ''
  beforeAll(() => {
    work = mkdtempSync(join(tmpdir(), 'fi-ipa-step-'))
  })
  afterAll(() => rmSync(work, { recursive: true, force: true }))

  // A Release build for the device that fails after the bundle folder is made (Info.plist and resources are written while
  // Swift compiles; a failed compile or link leaves App.app without its executable).
  const FAILING = `#!/usr/bin/env bash
app=build/ios/Build/Products/Release-iphoneos/App.app
mkdir -p "$app/public"
echo '<plist/>' > "$app/Info.plist"
echo '<html></html>' > "$app/public/index.html"
echo "error: linker command failed with exit code 1"
echo "** BUILD FAILED **"
exit 65
`
  const NO_EXE = FAILING.replace('exit 65', 'exit 0')
  const GOOD = `#!/usr/bin/env bash
app=build/ios/Build/Products/Release-iphoneos/App.app
mkdir -p "$app"
echo "#!/bin/sh" > "$app/App"
chmod +x "$app/App"
echo "** BUILD SUCCEEDED **"
`
  const ZIP = `#!/usr/bin/env bash
: > "$2"
`

  function runStep(xcodebuild: string): { status: number | null; out: string } {
    const dir = mkdtempSync(join(work, 'run-'))
    const bin = join(dir, 'bin')
    mkdirSync(bin)
    writeFileSync(join(dir, 'package.json'), JSON.stringify({ version: '9.9.9' }))
    writeFileSync(join(bin, 'xcodebuild'), xcodebuild)
    writeFileSync(join(bin, 'zip'), ZIP)
    chmodSync(join(bin, 'xcodebuild'), 0o755)
    chmodSync(join(bin, 'zip'), 0o755)
    const env: Record<string, string | undefined> = { ...process.env }
    const key = Object.keys(env).find((k) => k.toUpperCase() === 'PATH') ?? 'PATH'
    env[key] = [bin, dirname(process.execPath), env[key]].join(delimiter)
    const r = spawnSync('bash', [...shellFlags, '-c', ipaScript], { cwd: dir, env, encoding: 'utf8' })
    return { status: r.status, out: `${r.stdout}${r.stderr}${existsSync(join(dir, 'dist', 'Financial-Intel.ipa')) ? ' [ipa exists]' : ''}` }
  }

  it('builds with Release for the device', () => {
    expect(ipaScript).toContain('xcodebuild -project ios/App/App.xcodeproj -scheme App -configuration Release')
  })

  itBash('a failing xcodebuild fails the step and leaves no .ipa', () => {
    const r = runStep(FAILING)
    expect(r.out).toContain('** BUILD FAILED **')
    expect(r.status, `the step passed despite "** BUILD FAILED **" (bash ${shellFlags.join(' ')}): ${r.out}`).not.toBe(0)
    expect(r.out).not.toContain('[ipa exists]')
  })

  itBash('a bundle without its executable fails the step even when xcodebuild reports success', () => {
    const r = runStep(NO_EXE)
    expect(r.status, `the step passed with App.app without App: ${r.out}`).not.toBe(0)
    expect(r.out).not.toContain('[ipa exists]')
  })

  itBash('a complete bundle passes and the .ipa is made', () => {
    const r = runStep(GOOD)
    expect(r.status, r.out).toBe(0)
    expect(r.out).toContain('[ipa exists]')
  })
})

describe('the step of same-tree against a fake gh and git (T567)', () => {
  const findScript = script(step(job('same-tree'), 'Artifact tested-tree-<tree> of a pull request'))
  const probe = spawnSync('bash', ['-c', 'echo "$BASH_VERSION"'], { encoding: 'utf8' })
  // The step runs on Linux (ubuntu-latest); Git Bash on Windows does not resolve the fake git and gh on PATH.
  const itBash = it.skipIf(process.platform === 'win32' || !(probe.status === 0 && /^\d/.test(probe.stdout)))
  let work = ''
  beforeAll(() => {
    work = mkdtempSync(join(tmpdir(), 'fi-same-tree-'))
  })
  afterAll(() => rmSync(work, { recursive: true, force: true }))

  /** gh answers `found` artifacts (or fails with `fail`); every call of gh is logged. */
  function run(event: string, ref: string, gh: { found?: string; fail?: boolean }) {
    const dir = mkdtempSync(join(work, 'run-'))
    const bin = join(dir, 'bin')
    mkdirSync(bin)
    writeFileSync(join(bin, 'git'), '#!/usr/bin/env bash\necho 0123456789abcdef0123456789abcdef01234567\n')
    writeFileSync(join(bin, 'gh'), `#!/usr/bin/env bash\necho "gh $*" >> "${join(dir, 'gh.log')}"\n${gh.fail ? 'exit 1' : `echo ${gh.found ?? 0}`}\n`)
    chmodSync(join(bin, 'git'), 0o755)
    chmodSync(join(bin, 'gh'), 0o755)
    const output = join(dir, 'output')
    writeFileSync(output, '')
    const env: Record<string, string | undefined> = {
      ...process.env,
      GITHUB_EVENT_NAME: event,
      GITHUB_REF_NAME: ref,
      DEFAULT_BRANCH: 'main',
      GITHUB_REPOSITORY: 'Clatir/FinancialIntel',
      GITHUB_OUTPUT: output,
      GH_TOKEN: 'x'
    }
    const key = Object.keys(env).find((k) => k.toUpperCase() === 'PATH') ?? 'PATH'
    env[key] = [bin, env[key]].join(delimiter)
    const r = spawnSync('bash', ['--noprofile', '--norc', '-eo', 'pipefail', '-c', findScript], { cwd: dir, env, encoding: 'utf8' })
    const log = existsSync(join(dir, 'gh.log')) ? readFileSync(join(dir, 'gh.log'), 'utf8') : ''
    return { status: r.status, out: `${r.stdout}${r.stderr}`, output: readFileSync(output, 'utf8'), log }
  }

  itBash('a pull request never skips (gh not asked)', () => {
    const r = run('pull_request', '77/merge', { found: '1' })
    expect(r.status, r.out).toBe(0)
    expect(r.output).toBe('tested=false\n')
    expect(r.log).toBe('')
  })

  itBash('a push to main with the artifact of its tree: tested', () => {
    const r = run('push', 'main', { found: '1' })
    expect(r.status, r.out).toBe(0)
    expect(r.output).toBe('tested=true\n')
    expect(r.log).toContain('actions/artifacts?name=tested-tree-0123456789abcdef0123456789abcdef01234567')
  })

  itBash('a push to main without it, or with gh failing: every test runs', () => {
    expect(run('push', 'main', { found: '0' }).output).toBe('tested=false\n')
    const failed = run('push', 'main', { fail: true })
    expect(failed.status, failed.out).toBe(0)
    expect(failed.output).toBe('tested=false\n')
    expect(failed.out).toContain('::warning::')
  })

  itBash('a push to another branch and a run by hand never skip', () => {
    expect(run('push', 'claude/x', { found: '1' }).output).toBe('tested=false\n')
    expect(run('workflow_dispatch', 'main', { found: '1' }).output).toBe('tested=false\n')
  })
})

describe('Playwright in CI: no `.only`, no part without tests (C-1, T700)', () => {
  const CONFIGS = ['playwright.config.ts', 'playwright.mobile.config.ts', 'playwright.update.config.ts', 'playwright.audyt.config.ts']
  it('every configuration forbids `test.only` in CI', () => {
    for (const f of CONFIGS) expect(read(f), f).toMatch(/\n {2}forbidOnly: !!process\.env\.CI,\n/)
  })

  it('every configuration CI runs fails a run (a shard) without a single test', () => {
    for (const f of CONFIGS.filter((c) => c !== 'playwright.audyt.config.ts')) {
      expect(read(f), f).toContain("['./tests/playwright-nonempty.ts']")
      expect(read(f), f).toMatch(/process\.env\.CI\s*\n?\s*\? \[\['list'\]/)
    }
    expect(ci).not.toContain('--pass-with-no-tests')
  })
})

describe('ci.yml – the supply chain (C-6, T704)', () => {
  it('the token reads only, unless a job says otherwise', () => {
    expect(ci.slice(0, ci.indexOf('\njobs:\n'))).toMatch(/\npermissions:\n {2}contents: read\n/)
  })

  it('every action pinned to a full commit, its version in a comment', () => {
    const uses = [...ci.matchAll(/^\s*(?:- )?uses: (.*)$/gm)].map((m) => m[1]!)
    expect(uses.length).toBeGreaterThan(20)
    for (const u of uses) expect(u).toMatch(/^[\w.-]+\/[\w.-]+@[0-9a-f]{40} # v\d+\.\d+\.\d+$/)
    // One version of an action everywhere.
    const pins = new Map<string, Set<string>>()
    for (const u of uses) {
      const [name, rest] = u.split('@') as [string, string]
      pins.set(name, (pins.get(name) ?? new Set()).add(rest))
    }
    for (const [name, set] of pins) expect([...set], name).toHaveLength(1)
  })

  it('a job that may write keeps no token in .git/config (persist-credentials: false)', () => {
    for (const id of JOBS) {
      const block = job(id)
      if (!block.includes('contents: write')) continue
      const checkouts = steps(block).filter((s) => /uses: actions\/checkout@/.test(s))
      expect(checkouts.length, id).toBeGreaterThan(0)
      for (const c of checkouts) expect(c, id).toMatch(/\n {8}with:\n(?: {10}.*\n)* {10}persist-credentials: false\n/)
    }
  })
})

describe('the step „Publish v<version>” against a fake gh (C-2, T701, RegulatedDay T4840, T4346)', () => {
  const publish = script(step(job('verdict'), 'Publish v<version> (once per version)'))
  const probe = spawnSync('bash', ['-c', 'echo "$BASH_VERSION"'], { encoding: 'utf8' })
  const sums = spawnSync('bash', ['-c', 'command -v sha256sum'], { encoding: 'utf8' })
  // The step runs on Linux (ubuntu-latest); Git Bash on Windows does not resolve the fake gh on PATH.
  const itBash = it.skipIf(process.platform === 'win32' || !(probe.status === 0 && /^\d/.test(probe.stdout)) || sums.status !== 0)
  const SHA = 'a'.repeat(40)
  const FILES = ['Financial-Intel-portable.exe', 'Financial-Intel-Setup.exe', 'Financial-Intel.ipa', 'altstore.json', 'SHA256SUMS.txt']
  let work = ''
  beforeAll(() => {
    work = mkdtempSync(join(tmpdir(), 'fi-publish-'))
  })
  afterAll(() => rmSync(work, { recursive: true, force: true }))

  // `release view <tag>`: none (not found), a draft or a published release with its assets; `api …/commits/<tag>`: the
  // commit of the tag. `create` and `upload` fail on a file that is not there.
  const GH = `#!/usr/bin/env bash
echo "gh $*" >> "$FAKE_LOG"
if [ "$1" = api ]; then echo "$FAKE_TAG_SHA"; exit 0; fi
if [ "$1 $2" = "release view" ]; then
  if [ "$3" = --json ]; then echo v9.9.8; exit 0; fi
  if [ "$FAKE_RELEASE" = none ]; then echo "release not found" >&2; exit 1; fi
  if [ "$FAKE_RELEASE" = draft ]; then echo true; else echo false; fi
  for a in $FAKE_ASSETS; do echo "$a"; done
  exit 0
fi
if [ "$1 $2" = "release create" ] || [ "$1 $2" = "release upload" ]; then
  for a in "$@"; do case "$a" in dist/*) test -s "$a" || { echo "missing $a" >&2; exit 1; } ;; esac; done
fi
exit 0
`

  function run(release: 'none' | 'draft' | 'published', assets: string[] = [], tagSha = SHA) {
    const dir = mkdtempSync(join(work, 'run-'))
    const bin = join(dir, 'bin')
    mkdirSync(bin)
    mkdirSync(join(dir, 'scripts'))
    mkdirSync(join(dir, 'release'))
    for (const f of ['release-notes.mjs', 'altstore-source.mjs']) writeFileSync(join(dir, 'scripts', f), read('scripts', f))
    writeFileSync(join(dir, 'package.json'), JSON.stringify({ version: '9.9.9' }))
    writeFileSync(join(dir, 'CHANGELOG.md'), '# Zmiany\n\n## 9.9.9\n\n- Nowość.\n\n## 9.9.8\n\n- Stare.\n')
    for (const f of FILES.slice(0, 3)) writeFileSync(join(dir, 'release', f), `${f} of this run`)
    writeFileSync(join(bin, 'gh'), GH)
    chmodSync(join(bin, 'gh'), 0o755)
    const log = join(dir, 'gh.log')
    const env: Record<string, string | undefined> = {
      ...process.env,
      GITHUB_SHA: SHA,
      GITHUB_REPOSITORY: 'Clatir/FinancialIntel',
      GH_TOKEN: 'x',
      FAKE_LOG: log,
      FAKE_RELEASE: release,
      FAKE_ASSETS: assets.join(' '),
      FAKE_TAG_SHA: tagSha
    }
    const key = Object.keys(env).find((k) => k.toUpperCase() === 'PATH') ?? 'PATH'
    env[key] = [bin, dirname(process.execPath), env[key]].join(delimiter)
    const r = spawnSync('bash', ['--noprofile', '--norc', '-eo', 'pipefail', '-c', publish], { cwd: dir, env, encoding: 'utf8' })
    const calls = existsSync(log) ? readFileSync(log, 'utf8').trim().split('\n') : []
    const file = (f: string) => (existsSync(join(dir, 'dist', f)) ? readFileSync(join(dir, 'dist', f), 'utf8') : '')
    return { status: r.status, out: `${r.stdout}${r.stderr}`, calls, file }
  }
  const made = (calls: string[]) => calls.filter((c) => c.startsWith('gh release create') || c.startsWith('gh release upload') || c.startsWith('gh release delete'))

  itBash('a new version: one release of this commit with the PC, the .ipa, its sums and the AltStore source', () => {
    const r = run('none')
    expect(r.status, r.out).toBe(0)
    const create = r.calls.filter((c) => c.startsWith('gh release create'))
    expect(create, r.out).toHaveLength(1)
    expect(create[0]).toContain(`v9.9.9 --target ${SHA} `)
    for (const f of FILES) expect(create[0]).toContain(`dist/${f}`)
    expect(r.calls.filter((c) => c.startsWith('gh release upload') || c.startsWith('gh release delete'))).toEqual([])
    const sums = r.file('SHA256SUMS.txt')
    for (const f of FILES.slice(0, 3)) expect(sums).toMatch(new RegExp(`^[0-9a-f]{64}  ${f.replace(/\./g, '\\.')}$`, 'm'))
    const source = JSON.parse(r.file('altstore.json'))
    expect(source.apps[0].versions[0].version).toBe('9.9.9')
    expect(source.apps[0].versions[0].downloadURL).toBe('https://github.com/Clatir/FinancialIntel/releases/download/v9.9.9/Financial-Intel.ipa')
  })

  itBash('a draft left by a cut `gh release create` is not published: deleted and made again', () => {
    const r = run('draft', ['Financial-Intel-portable.exe'])
    expect(r.status, r.out).toBe(0)
    expect(made(r.calls)).toEqual([expect.stringMatching(/^gh release delete v9\.9\.9 --yes$/), expect.stringMatching(/^gh release create v9\.9\.9 /)])
  })

  itBash('a published release with every file: nothing changes', () => {
    const r = run('published', FILES)
    expect(r.status, r.out).toBe(0)
    expect(made(r.calls)).toEqual([])
    expect(r.out).toContain('already published')
  })

  itBash("a published release short of a file, of this run's commit: its files uploaded again", () => {
    const r = run('published', FILES.slice(0, 2))
    expect(r.status, r.out).toBe(0)
    const m = made(r.calls)
    expect(m, r.out).toHaveLength(1)
    expect(m[0]).toMatch(/^gh release upload v9\.9\.9 /)
    for (const f of FILES) expect(m[0]).toContain(`dist/${f}`)
    expect(m[0]).toContain('--clobber')
  })

  itBash("a published release short of a file, of another commit: nothing of this run's build goes to it", () => {
    const r = run('published', FILES.slice(0, 2), 'b'.repeat(40))
    expect(r.status, r.out).toBe(0)
    expect(made(r.calls)).toEqual([])
    expect(r.out).toContain('::warning::')
    expect(r.out).toContain('b'.repeat(40))
  })
})
