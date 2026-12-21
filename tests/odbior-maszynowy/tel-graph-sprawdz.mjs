// Machine acceptance TEL-3 (Z-2, Q14 of the review of 1.24.0): the control script on the REAL OneDrive – only reading.
// It asks Microsoft Graph exactly what the phone's ICTTJ finder and copy ask (`src/mobile/ictj/find.ts`, `copy.ts`,
// `src/mobile/sync/graph.ts`): the search for `journal.json`, `parentReference.path` of the hit's folder, the folder by its
// path, `journal.json` under it, the children with `$select` holding `cTag`. Nothing is written anywhere.
//
// Run on Windows (Node 24 – `.tools\node-v24.21.0-win-x64` first on PATH):
//   node tests/odbior-maszynowy/tel-graph-sprawdz.mjs <client-id aplikacji z Entra> [folder FI, domyślnie FinancialIntel]
// The device code sign-in needs „Allow public client flows” (Entra → the app → Authentication) ON only for the run – turn it
// OFF afterwards (the app itself signs in with PKCE, T712). The token stays in memory, never printed or saved.
const [clientId, fiFolder = 'FinancialIntel'] = process.argv.slice(2)
if (!clientId) {
  console.error('Użycie: node tests/odbior-maszynowy/tel-graph-sprawdz.mjs <client-id> [folder FI]')
  process.exit(2)
}
const AUTH = 'https://login.microsoftonline.com/consumers/oauth2/v2.0'
// A dry run against the fake OneDrive (`tel-graph-sucho.spec.ts`): its address and its token instead of the sign-in.
const GRAPH = process.env.TEL_GRAPH_BASE ?? 'https://graph.microsoft.com/v1.0'
const SCOPE = 'Files.Read offline_access User.Read'
const results = []
const ok = (name, pass, detail) => {
  results.push({ name, pass })
  console.log(`${pass ? 'OK   ' : 'BŁĄD '} ${name}${detail ? ` – ${detail}` : ''}`)
}

async function form(url, body) {
  const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(body) })
  return { status: res.status, json: await res.json() }
}

async function signIn() {
  const code = await form(`${AUTH}/devicecode`, { client_id: clientId, scope: SCOPE })
  if (code.status !== 200) throw new Error(`devicecode ${code.status}: ${code.json.error_description ?? code.json.error}`)
  console.log(`\n${code.json.message}\n`)
  const until = Date.now() + code.json.expires_in * 1000
  while (Date.now() < until) {
    await new Promise((r) => setTimeout(r, (code.json.interval ?? 5) * 1000))
    const t = await form(`${AUTH}/token`, { client_id: clientId, grant_type: 'urn:ietf:params:oauth:grant-type:device_code', device_code: code.json.device_code })
    if (t.status === 200) return t.json.access_token
    if (t.json.error !== 'authorization_pending' && t.json.error !== 'slow_down') throw new Error(`token: ${t.json.error_description ?? t.json.error}`)
  }
  throw new Error('kod urządzenia wygasł')
}

let token
async function get(path) {
  const res = await fetch(path.startsWith('http') ? path : `${GRAPH}${path}`, { headers: { Authorization: `Bearer ${token}` } })
  const text = await res.text()
  return { status: res.status, json: text ? JSON.parse(text) : null }
}
async function all(path) {
  const out = []
  let next = path
  while (next) {
    const page = await get(next)
    if (page.status !== 200) return { status: page.status, value: out, error: page.json?.error }
    out.push(...page.json.value)
    next = page.json['@odata.nextLink']
  }
  return { status: 200, value: out }
}
/** As `find.ts` placeOf: „/drive/root:/Trading” + „Journal” → „Trading/Journal”. */
function placeOf(folder) {
  const parent = folder.parentReference?.path
  if (parent == null || !folder.name) return null
  const i = parent.indexOf('root:')
  if (i < 0) return null
  const rest = decodeURIComponent(parent.slice(i + 5)).replace(/^\/+/, '')
  return rest ? `${rest}/${folder.name}` : folder.name
}

token = process.env.TEL_GRAPH_BASE ? process.env.TEL_TOKEN : await signIn()
const me = await get('/me/drive/root')
ok('dysk OneDrive odczytany', me.status === 200, `HTTP ${me.status}`)

// 1. The search, as `GraphClient.search`.
const search = await all(`/me/drive/root/search(q='journal.json')?$top=200`)
const hits = search.value.filter((it) => it.file && it.name?.toLowerCase() === 'journal.json')
ok('wyszukiwanie journal.json odpowiada', search.status === 200, `HTTP ${search.status}, trafień pliku: ${hits.length} (wszystkich wyników: ${search.value.length})`)
ok('trafienie ma parentReference.id', hits.length > 0 && hits.every((h) => h.parentReference?.id), hits.map((h) => `${h.parentReference?.path ?? '(brak path)'} / ${h.name}`).join('; '))
console.log(`     parentReference.path w samych trafieniach wyszukiwania: ${hits.map((h) => (h.parentReference?.path ? 'jest' : 'BRAK')).join(', ') || '–'} (aplikacja go tu nie potrzebuje – czyta folder osobno)`)

// 2. Each hit's folder, as `drive.item(parentId)` + placeOf + depth ≤ 2.
const found = []
for (const id of new Set(hits.map((h) => h.parentReference?.id).filter(Boolean))) {
  const f = await get(`/me/drive/items/${id}`)
  const place = f.status === 200 ? placeOf(f.json) : null
  const depth = place ? place.split('/').filter(Boolean).length : null
  ok(`folder trafienia ${id.slice(0, 8)}…: parentReference.path i miejsce`, f.status === 200 && !!place, `HTTP ${f.status}, parentReference.path=${JSON.stringify(f.json?.parentReference?.path)}, miejsce „${place}”, głębokość ${depth}${depth > 2 ? ' – GŁĘBIEJ niż 2, telefon go pominie' : ''}`)
  if (place && depth <= 2) found.push({ id, place })
}
ok('telefon znalazłby folder ICTTJ wyszukiwaniem (głębokość ≤ 2)', found.length > 0, found.map((f) => f.place).join('; ') || 'nic – telefon przejdzie do przeglądu folderów (krok 4)')

// 3. The folder by path (the typed folder, `itemByPath`) and journal.json under it (`itemUnder`); children with $select and cTag.
const ICTJ_SELECT = 'id,name,size,cTag,eTag,file,folder'
for (const f of found) {
  const byPath = await get(`/me/drive/root:/${f.place.split('/').map(encodeURIComponent).join('/')}`)
  ok(`folder „${f.place}” po ścieżce`, byPath.status === 200 && byPath.json?.id === f.id, `HTTP ${byPath.status}`)
  const under = await get(`/me/drive/items/${f.id}:/journal.json`)
  ok(`journal.json w „${f.place}”`, under.status === 200 && !!under.json?.file, `HTTP ${under.status}, cTag ${under.json?.cTag ? 'jest' : 'BRAK'}`)
  const kids = await all(`/me/drive/items/${f.id}/children?$top=200&$select=${ICTJ_SELECT}`)
  const files = kids.value.filter((k) => k.file)
  ok(`dzieci „${f.place}” z $select=${ICTJ_SELECT}`, kids.status === 200, `HTTP ${kids.status}, plików ${files.length}, folderów ${kids.value.length - files.length}`)
  ok(`każdy plik ma cTag przy $select`, files.length > 0 && files.every((k) => k.cTag), `bez cTag: ${files.filter((k) => !k.cTag).length}, bez eTag: ${files.filter((k) => !k.eTag).length}`)
  for (const sub of ['payouts', 'forecasts']) {
    const s = await get(`/me/drive/items/${f.id}:/${sub}`)
    if (s.status !== 200) {
      ok(`podfolder ${sub}/`, false, `HTTP ${s.status} (brak – dokowanie na telefonie nie będzie miało danych ${sub})`)
      continue
    }
    const sk = await all(`/me/drive/items/${s.json.id}/children?$top=200&$select=${ICTJ_SELECT}`)
    const sf = sk.value.filter((k) => k.file)
    ok(`${sub}/ z $select i cTag`, sk.status === 200 && sf.every((k) => k.cTag), `plików ${sf.length}, bez cTag ${sf.filter((k) => !k.cTag).length}`)
  }
}

// 4. The fallback (`byLooking`): main folder's folders, inside them journal.json, and below them folders named like ICTTJ's.
const root = me
const top = (await all(`/me/drive/items/${root.json.id}/children?$top=200&$select=id,name,file,folder`)).value.filter((x) => x.folder)
const looked = []
for (const t of top) {
  const inside = (await all(`/me/drive/items/${t.id}/children?$top=200&$select=id,name,file,folder`)).value
  if (inside.some((x) => x.file && x.name.toLowerCase() === 'journal.json')) looked.push(t.name)
  for (const sub of inside.filter((x) => x.folder && /ict|trad|journal|dziennik/i.test(x.name))) {
    const j = await get(`/me/drive/items/${sub.id}:/journal.json`)
    if (j.status === 200) looked.push(`${t.name}/${sub.name}`)
  }
}
ok('przegląd folderów (zapas, gdy wyszukiwanie nic nie da) też znajduje ICTTJ', looked.length > 0, looked.join('; ') || 'nic')

// 5. The FI folder: the phone's own listing works the same way.
const fi = await get(`/me/drive/root:/${encodeURIComponent(fiFolder)}`)
ok(`folder FI „${fiFolder}”`, fi.status === 200 && !!fi.json?.folder, `HTTP ${fi.status}`)

const bad = results.filter((r) => !r.pass).length
console.log(`\nWynik: ${results.length - bad} OK, ${bad} BŁĄD. Skopiuj cały wydruk (bez kodu logowania) do docs/iphone.md (sekcja Z-2).`)
console.log('Pamiętaj: wyłącz w Entra „Zezwalaj na przepływy klienta publicznego”.')
process.exit(bad ? 1 : 0)
