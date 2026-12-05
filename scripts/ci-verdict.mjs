#!/usr/bin/env node
// adapted from RegulatedDay scripts/ci-verdict.mjs @ eb54cd3
// The verdict of the CI job „Wynik CI i wydanie” (T567): it runs after every job of the run, also after a failed one (a
// skipped check would pass as green), and passes only when each of them succeeded. A test job may be skipped only when
// `same-tree` found this tree tested in a pull request (its output `tested`); the jobs named on the command line (the builds)
// never – and each of them must be among the needs (a job left out of `needs:` would not be judged at all).
// NEEDS='${{ toJSON(needs) }}' node scripts/ci-verdict.mjs <job that is never skipped> ...
const builds = new Set(process.argv.slice(2))
let needs = {}
try {
  needs = JSON.parse(process.env.NEEDS ?? '{}') ?? {}
} catch {
  needs = {}
}
const tested = needs['same-tree']?.outputs?.tested === 'true'
const results = Object.entries(needs).map(([job, need]) => [job, need?.result ?? 'unknown'])
const passed = ([job, result]) => result === 'success' || (result === 'skipped' && tested && !builds.has(job))
const bad = results.filter((r) => !passed(r))
const missing = results.length ? [...builds].filter((job) => !(job in needs)) : []
for (const [job, result] of results) console.log(`${passed([job, result]) ? 'ok' : 'źle'} ${job}: ${result}`)
if (!results.length) console.log('::error::Brak wyników zadań (NEEDS).')
for (const [job, result] of bad) console.log(`::error::Zadanie ${job}: ${result}.`)
for (const job of missing) console.log(`::error::Zadanie ${job}: brak w needs.`)
const ok = results.length > 0 && !bad.length && !missing.length
if (tested && ok) console.log('Ten stan przeszedł wszystkie testy w PR – testy pominięte, budowanie i wydanie biegną.')
process.exit(ok ? 0 : 1)
