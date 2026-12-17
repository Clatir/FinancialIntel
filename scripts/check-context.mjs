#!/usr/bin/env node
// Keeps the files Claude Code loads on its own small: CLAUDE.md (every turn of every session and subagent),
// docs/postep.md (read on every resume), the registers of decisions and the path-scoped rules in .claude/rules/. Fails CI when one outgrows
// its limit – history belongs in CHANGELOG.md and docs/archiwum/, module knowledge in .claude/rules/.
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { checkProfileCopy, PROFILE_SKILL } from './profile-sum.mjs'

const root = new URL('../', import.meta.url)
const limits = [
  // D103: CLAUDE.md goes into every request – module knowledge belongs in .claude/rules/.
  { file: 'CLAUDE.md', lines: 120, kb: 10 },
  // D103: read in full on every resume – state and queue only, finished entries go to docs/archiwum/.
  { file: 'docs/postep.md', lines: 250, kb: 20 },
  // Registers of decisions (T525): D and T in separate files; new T entries stay short.
  { file: 'docs/decyzje.md', lines: 1000, kb: 200 },
  // T562: the current T file (T562 and newer, with the table of ranges); older T in range files, found below.
  { file: 'docs/decyzje-techniczne.md', lines: 1000, kb: 200 },
]
const docs = new URL('docs/', root)
const RANGE_FILE = /^decyzje-techniczne-T(\d+)-T(\d+)\.md$/
const ranges = readdirSync(docs)
  .map((name) => ({ name, m: RANGE_FILE.exec(name) }))
  .filter(({ m }) => m)
  .map(({ name, m }) => ({ file: `docs/${name}`, from: Number(m[1]), to: Number(m[2]) }))
  .sort((a, b) => a.from - b.from)
for (const { file } of ranges) limits.push({ file, lines: 2000, kb: 200 })
const rules = new URL('.claude/rules/', root)
if (existsSync(rules)) {
  for (const name of readdirSync(rules).filter((n) => n.endsWith('.md')).sort()) {
    limits.push({ file: `.claude/rules/${name}`, lines: 200, kb: 20 })
  }
}

// The shared decision-profile skill (a copy, see profile-sum.mjs): limited like the rules; a missing file is reported below.
if (existsSync(new URL(PROFILE_SKILL, root))) limits.push({ file: PROFILE_SKILL, lines: 200, kb: 20 })

let failed = false
for (const { file, lines, kb } of limits) {
  const text = readFileSync(new URL(file, root), 'utf8')
  const count = text.split('\n').length - (text.endsWith('\n') ? 1 : 0)
  const size = Buffer.byteLength(text) / 1024
  const ok = count <= lines && size <= kb
  console.log(`${ok ? 'ok ' : 'ZA DUŻY'} ${file}: ${count} / ${lines} linii, ${size.toFixed(1)} / ${kb} KB`)
  if (!ok) failed = true
}

// T562: every T number is defined in exactly one register file, inside that file's range. An entry starts a line with
// "- **T17**" or a range "- **T495–T518**"; mentions inside the text are references, not definitions.
const ENTRY = /^- \*\*T(\d+)(?:[–-]T(\d+))?\*\*/
// Numbers given twice before the check existed (1.19.0 „T524–T526” and D103 T525, T526) – kept, both in one file.
const KNOWN_TWICE = new Set([525, 526])
const lastRangeEnd = ranges.length ? ranges[ranges.length - 1].to : 0
const owner = new Map()
const times = new Map()
const problems = []
for (const { file, from, to } of [...ranges, { file: 'docs/decyzje-techniczne.md', from: lastRangeEnd + 1, to: Infinity }]) {
  const text = readFileSync(new URL(file, root), 'utf8')
  for (const line of text.split('\n')) {
    const m = ENTRY.exec(line)
    if (!m) continue
    const a = Number(m[1])
    const b = m[2] ? Number(m[2]) : a
    for (let n = a; n <= b; n++) {
      if (n < from || n > to) problems.push(`T${n} w ${file} – poza zakresem pliku`)
      const seen = (times.get(n) ?? 0) + 1
      times.set(n, seen)
      const twiceAllowed = KNOWN_TWICE.has(n) && owner.get(n) === file && seen === 2
      if (owner.has(n) && !twiceAllowed) problems.push(`T${n} w ${file} – już jest w ${owner.get(n)}`)
      else owner.set(n, file)
    }
  }
}
for (let i = 1; i < ranges.length; i++) {
  if (ranges[i].from <= ranges[i - 1].to) problems.push(`${ranges[i].file} nachodzi na ${ranges[i - 1].file}`)
}
if (problems.length) {
  for (const p of problems) console.error(`BŁĄD rejestru T: ${p}`)
  failed = true
} else {
  console.log(`ok  rejestr T: ${owner.size} numerów, każdy w jednym pliku (${ranges.length} zakresy + bieżący)`)
}

// The shared decision-profile skill must match the sum saved next to it (a silent edit of the copy fails CI).
const limitsFailed = failed
const profile = checkProfileCopy(root)
console.log(profile.line)
if (!profile.ok) {
  console.error(profile.hint)
  failed = true
}

if (failed) {
  // The hint about history and rules fits only the limits; the profile copy has its own hint above.
  if (limitsFailed) console.error('Historia → CHANGELOG.md albo docs/archiwum/, wiedza modułu → .claude/rules/<moduł>.md.')
  process.exit(1)
}
