#!/usr/bin/env node
// adapted from RegulatedDay scripts/flaky.mjs @ eb54cd3
/**
 * The log of flaky tests (T568): the tests that passed only on their retry (Windows CI – `retries: 1`), from Playwright's
 * JSON reports, printed as warnings and appended to the job's summary on GitHub. Never a failure of the job: a missing
 * report (the run never started) is skipped, one cut short (the run stopped by its limit) is a warning.
 * Usage: node scripts/flaky.mjs test-results/e2e-report.json [...]
 */
import { appendFileSync, existsSync, readFileSync } from 'node:fs'

const flaky = []
const unread = []
function walk(suite, file) {
  for (const s of suite.suites ?? []) walk(s, s.file ?? file)
  for (const spec of suite.specs ?? [])
    for (const t of spec.tests ?? []) if (t.status === 'flaky') flaky.push(`${spec.file ?? file}: ${spec.title}`)
}
for (const f of process.argv.slice(2)) {
  if (!existsSync(f)) continue
  try {
    const report = JSON.parse(readFileSync(f, 'utf8'))
    for (const s of report.suites ?? []) walk(s, s.file ?? f)
  } catch (e) {
    unread.push(`${f} (${e instanceof Error ? e.message : String(e)})`)
  }
}
const text = flaky.length ? `Niestabilne testy (przeszły dopiero przy ponowieniu):\n${flaky.map((x) => `- ${x}`).join('\n')}` : 'Niestabilne testy: brak'
console.log(text)
for (const x of flaky) console.log(`::warning::Niestabilny test (przeszedł dopiero przy ponowieniu): ${x}`)
for (const x of unread) console.log(`::warning::Nie udało się odczytać raportu testów: ${x}`)
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${text}\n`)
