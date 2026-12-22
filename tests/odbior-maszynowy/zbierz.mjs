// Machine acceptance: joins the groups' parts (docs/odbior-maszynowy/czesci/*.json) into docs/odbior-maszynowy/wyniki.json,
// checks the fields and that every point of the lists has exactly one entry, prints the counts.
// `node tests/odbior-maszynowy/zbierz.mjs`
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const DIR = 'docs/odbior-maszynowy'
const VERDICTS = ['PRZECHODZI', 'CZĘŚCIOWO', 'TYLKO_WINDOWS_LUB_IPHONE', 'NIE_PRZECHODZI', 'ZASTĄPIONE', 'NIE_DO_SPRAWDZENIA']
const FIELDS = ['id', 'zrodlo', 'tytul', 'werdykt', 'jak_sprawdzono', 'testy', 'zostaje_dla_uzytkownika', 'minuty_uzytkownika', 'blad', 'istota', 'zrzuty', 'pytanie_na_pozniej']

const ids = (file) => [...new Set([...readFileSync(file, 'utf8').matchAll(/\*\*([A-Z]{2}\.\d+)\*\*/g)].map((m) => m[1]))]
const expected = [...new Set([...ids('docs/audyt/maszyna.md'), ...ids('docs/audyt/ty.md')])]

const all = []
for (const f of readdirSync(join(DIR, 'czesci')).filter((x) => x.endsWith('.json')).sort()) {
  const group = f.replace(/\.json$/, '')
  for (const e of JSON.parse(readFileSync(join(DIR, 'czesci', f), 'utf8'))) all.push({ ...e, grupa: group })
}
const problems = []
const seen = new Map()
for (const e of all) {
  for (const k of FIELDS) if (!(k in e)) problems.push(`${e.id}: brak pola ${k}`)
  if (!VERDICTS.includes(e.werdykt)) problems.push(`${e.id}: werdykt ${e.werdykt}`)
  if (e.werdykt === 'NIE_PRZECHODZI' && !e.blad) problems.push(`${e.id}: NIE_PRZECHODZI bez błędu`)
  if (seen.has(e.id)) problems.push(`${e.id}: dwa wpisy (${seen.get(e.id)}, ${e.grupa})`)
  seen.set(e.id, e.grupa)
}
for (const id of expected) if (!seen.has(id)) problems.push(`${id}: brak wpisu`)

const order = (e) => [expected.indexOf(e.id) < 0 ? 999 : expected.indexOf(e.id), e.id]
all.sort((a, b) => order(a)[0] - order(b)[0] || String(a.id).localeCompare(String(b.id)))
writeFileSync(join(DIR, 'wyniki.json'), `${JSON.stringify(all, null, 2)}\n`)

const count = Object.fromEntries(VERDICTS.map((v) => [v, all.filter((e) => e.werdykt === v).length]))
const minutes = all.reduce((s, e) => s + (Number(e.minuty_uzytkownika) || 0), 0)
console.log(JSON.stringify({ wpisow: all.length, punktow_z_list: expected.length, werdykty: count, minuty_uzytkownika: minutes }, null, 2))
if (problems.length) {
  console.log(`PROBLEMY:\n${problems.join('\n')}`)
  process.exitCode = 1
}
