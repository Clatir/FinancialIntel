// The phone's copy of the ICT Trade Journal's folder on OneDrive (IP15, 1.24.0 – T600, T603, T605): read only, the same
// snapshot as the computer's reader of the same files (and so the same deliveries and the same engine's numbers), only
// ENOENT is empty, a failed read keeps the last good snapshot with the reason, the files not changed are not downloaded
// again, and a request that writes never leaves the phone (`getOnly`).
import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { computeFleet } from '@shared/calc/fleet'
import { pendingPairsOf, type Delivery } from '@shared/calc/dock'
import { createDefaultSettings } from '@shared/defaults'
import { EMPTY_ICTJ, ICTJ_LAST_READ_FAILED, type IctjSnapshot } from '@shared/ictj'
import { MBANK_ACCOUNT_ID, SCHEMA_VERSION, transactionSchema, type Transaction } from '@shared/schema'
import { readIctjFolder } from '../../src/main/ictj/reader'
import { useVfs } from '../../src/mobile/node/fs'
import { MemoryPersistence, Vfs } from '../../src/mobile/vfs/vfs'
import { GraphClient, type DriveItem } from '../../src/mobile/sync/graph'
import { MemorySyncPersistence } from '../../src/mobile/sync/state'
import type { HttpRequest } from '../../src/mobile/sync/http'
import { getOnly, ICTJ_COPY_KEY, ICTJ_MISSING_TEXT, IctjCopy, IctjStopped, type IctjDrive, type IctjFolder } from '../../src/mobile/ictj/copy'
import { FakeDrive } from './fakeGraph'
import { BROKEN, F1, ICTJ_FOLDER, R1, W1, W2, ictjFiles, payoutJson, seedIctj } from './ictjFixture'

const NOW = new Date('2026-10-20T12:00:00.000Z')
const enc = new TextEncoder()

let drive: FakeDrive
let vfs: Vfs
let state: MemorySyncPersistence
let deliveriesOfLists: typeof import('../../src/renderer/store/deliveries').deliveriesOfLists

beforeAll(async () => {
  // The renderer's store reads `window.fi` when it loads (the phone gives it): an empty one is enough for a pure function.
  ;(globalThis as { window?: unknown }).window = { fi: {} }
  ;({ deliveriesOfLists } = await import('../../src/renderer/store/deliveries'))
})

beforeEach(async () => {
  drive = new FakeDrive()
  vfs = new Vfs(new MemoryPersistence())
  await vfs.load()
  useVfs(vfs)
  state = new MemorySyncPersistence()
})

const graph = () => new GraphClient({ http: drive.http, token: async () => 'token-1', renew: async () => false, base: drive.base, sleep: async () => undefined })
const copy = () => new IctjCopy({ drive: graph(), state })
const folderOf = (path = ICTJ_FOLDER): IctjFolder => ({ id: drive.find(path)!.id.toLowerCase(), path })
/** What a window sees of a snapshot: the folder's place and the reading's time are each computer's own. */
const seen = (s: IctjSnapshot) => ({ ...s, dir: null, readAt: null })
/** The downloads made: the files' contents and the items read again for their link. */
const downloads = () => drive.log.filter((l) => /^GET \/__download\//.test(l) || /^GET \/me\/drive\/items\/[^/:]+$/.test(l)).length

/** The same files on a computer's disk (the reader of the computers over the phone's `node:fs` – the same code). */
async function disk(files: Record<string, string>, dir = '/disk/ICT Trade Journal'): Promise<string> {
  for (const [rel, content] of Object.entries(files)) {
    const file = `${dir}/${rel}`
    await vfs.mkdir(file.slice(0, file.lastIndexOf('/')), { recursive: true })
    await vfs.writeFile(file, enc.encode(content))
  }
  return dir
}

function tx(id: string, date: string, amount: number, kind = 'trading'): Transaction {
  return transactionSchema.parse({ schemaVersion: SCHEMA_VERSION, id, createdAt: `${date}T08:00:00.000Z`, updatedAt: `${date}T08:00:00.000Z`, date, accountId: MBANK_ACCOUNT_ID, kind, amount, counterparty: kind === 'trading' ? 'XTB S.A.' : 'Sklep', bank: { key: `xtb-${id}`, description: 'XTB S.A.', importedAt: `${date}T08:00:00.000Z` } })
}

describe('T605: te same pliki – ta sama migawka i te same liczby co komputer', () => {
  it('migawka telefonu = migawka czytnika komputera (wpisy, scenariusze, ostrzeżenia, nieprzeczytane)', async () => {
    seedIctj(drive)
    const computer = await readIctjFolder(await disk(ictjFiles()), NOW)
    const phone = await copy().refresh(folderOf(), NOW)
    expect(phone.snap.status).toBe('ok')
    expect(seen(phone.snap)).toEqual(seen(computer))
    // The example's content: two withdrawals and a return (the expense left out), the broken file and the sync tool's copy.
    expect(phone.snap.entries.map((e) => [e.id, e.kind, e.amount, e.pool])).toEqual([
      [W2, 'withdrawal', 33333, 'goals'],
      [R1, 'return', 50000, 'surplus'],
      [W1, 'withdrawal', 120000, 'current']
    ])
    expect(phone.snap.unread).toEqual([BROKEN])
    expect(phone.snap.warnings.join(' ')).toContain(`payouts/2026/2026-10-12_${BROKEN}.json: nieczytelny plik`)
    expect(phone.snap.forecasts.map((f) => [f.id, f.goals.map((g) => [g.name, g.month, g.amount])])).toEqual([[F1, [['Wakacje', '2027-01', 300000]]]])
    expect(phone.snap.dir).toBe(ICTJ_FOLDER)
  })

  it('dostawy i silnik budżetu: te same pary do zadokowania, te same warstwy i „Do zadokowania” z migawki telefonu i komputera', async () => {
    seedIctj(drive)
    const computer = await readIctjFolder(await disk(ictjFiles()), NOW)
    const phone = (await copy().refresh(folderOf(), NOW)).snap
    const fi = createDefaultSettings('2026-09-01T00:00:00.000Z')
    const settings = { ...fi.settings, budget: { ...fi.settings.budget, start: '2026-09-01' } }
    // W1 paired in mBank (1 200 zł), the return R1 too; W2 has no pair after 3 working days – Portfel XTB (D72; the bank's
    // history begins before its window – T435).
    const transactions = [
      tx('01KTXN00000000000000000001', '2026-10-16', 120000),
      tx('01KTXN00000000000000000002', '2026-10-10', -50000),
      tx('01KTXN00000000000000000003', '2026-09-25', -5000, 'expense')
    ]
    const today = '2026-10-20'
    const list = (snap: IctjSnapshot): Delivery[] => deliveriesOfLists(transactions, [], [], snap, '2026-09-01', today, {})
    const a = list(computer)
    const b = list(phone)
    expect(b).toEqual(a)
    expect(b.find((d) => d.entry?.id === W2)).toMatchObject({ state: 'pending', wallet: true })
    expect(b.filter((d) => d.state === 'pending' && d.transaction).map((d) => d.entry?.id).sort()).toEqual([R1, W1].sort())
    const fleet = (snap: IctjSnapshot) =>
      computeFleet({
        settings,
        transactions,
        pendingPairs: pendingPairsOf(list(snap)),
        balances: [{ schemaVersion: SCHEMA_VERSION, id: '01KBAL00000000000000000001', createdAt: NOW.toISOString(), updatedAt: NOW.toISOString(), date: '2026-09-01', accountId: MBANK_ACCOUNT_ID, kind: 'opening', amount: 2_000_000, note: '' } as never],
        now: NOW
      })
    const fa = fleet(computer)
    const fb = fleet(phone)
    expect(fb.toDock).toEqual(fa.toDock)
    expect(fb.toDock.count).toBe(2)
    const layers = (f: typeof fa) => ({ shields: f.shields, hull: f.hull, energy: f.energy, taxHold: f.taxHold, goals: f.goals.map((g) => [g.id, g.amount]) })
    expect(layers(fb)).toEqual(layers(fa))
    // Not the same as without ICTTJ (the pairs count by their pool – the comparison means something).
    expect(fleet({ ...EMPTY_ICTJ }).toDock.count).toBe(0)
  })
})

describe('T600, T603: odczyt kopii', () => {
  it('folder bez payouts/ i forecasts/ (ICTTJ bez wpisów): pusto, bez ostrzeżeń – tylko brak to pusto', async () => {
    drive.put(`${ICTJ_FOLDER}/journal.json`, '{"schemaVersion":1}\n')
    const r = await copy().refresh(folderOf(), NOW)
    expect(r.snap).toMatchObject({ status: 'ok', entries: [], forecasts: [], warnings: [], complete: true })
    expect(r.problem).toBeNull()
  })

  it('folder bez journal.json: „to nie są dane ICTTJ”, jak na komputerze', async () => {
    drive.put('Inny/plik.json', '{}')
    const r = await copy().refresh(folderOf('Inny'), NOW)
    expect(r.snap.status).toBe('not-ictj')
    expect(r.snap.message).toBe((await readIctjFolder(await disk({ 'plik.json': '{}' }, '/disk/Inny'), NOW)).message)
  })

  it('nieudane wylistowanie roku wypłat: błąd (nigdy „przeczytano” bez wpisów); po dobrym odczycie – dobry zostaje z powodem', async () => {
    seedIctj(drive)
    const c = copy()
    const good = await c.refresh(folderOf(), NOW)
    const year = drive.find(`${ICTJ_FOLDER}/payouts/2026`)!.id
    drive.failWhen(new RegExp(`GET /me/drive/items/${year}/children`), 403)
    const bad = await c.refresh(folderOf(), NOW)
    expect(bad.problem).toBe('Nie udało się odczytać folderu ICTTJ – nie udało się odczytać payouts/2026: fail403.')
    expect(bad.snap.entries).toEqual(good.snap.entries)
    expect(bad.snap.status).toBe('ok')
    expect(bad.snap.warnings.at(-1)).toBe(`${ICTJ_LAST_READ_FAILED} ${bad.problem}`)
    // The next good read drops the warning.
    const again = await c.refresh(folderOf(), NOW)
    expect(again.snap.warnings.some((w) => w.startsWith(ICTJ_LAST_READ_FAILED))).toBe(false)
    // A first read failing so (no copy kept on this phone): the error itself.
    drive.failWhen(new RegExp(`GET /me/drive/items/${year}/children`), 403)
    expect((await new IctjCopy({ drive: graph() }).refresh(folderOf(), NOW)).snap).toMatchObject({ status: 'error', entries: [] })
  })

  it('folder ICTTJ usunięty z OneDrive: migawka zostaje z tekstem; bez dobrej – „missing”', async () => {
    seedIctj(drive)
    const c = copy()
    const folder = folderOf()
    const good = await c.refresh(folder, NOW)
    drive.remove(ICTJ_FOLDER)
    const gone = await c.refresh(folder, NOW)
    expect(gone.problem).toBe(ICTJ_MISSING_TEXT)
    expect(gone.snap).toMatchObject({ status: 'ok', entries: good.snap.entries })
    expect(gone.snap.warnings.at(-1)).toBe(`${ICTJ_LAST_READ_FAILED} ${ICTJ_MISSING_TEXT}`)
    expect((await new IctjCopy({ drive: graph() }).refresh(folder, NOW)).snap).toMatchObject({ status: 'missing', message: ICTJ_MISSING_TEXT, entries: [] })
  })

  it('plik wpisu znika między listą a pobraniem: nieprzeczytany (nigdy „usunięty w ICTTJ”), reszta przeczytana', async () => {
    seedIctj(drive)
    // The first file's item (read for its link – the listing gives none) is gone.
    drive.failWhen(/^GET \/me\/drive\/items\/[^/:]+$/, 404)
    const r = await copy().refresh(folderOf(), NOW)
    expect(r.snap.status).toBe('ok')
    expect(r.snap.unread?.length).toBe(2)
    expect(r.snap.entries.length).toBe(2)
  })

  it('brak sieci w trakcie: odczyt nieudany, dobry zostaje (nic nie znika)', async () => {
    seedIctj(drive)
    const c = copy()
    const good = await c.refresh(folderOf(), NOW)
    drive.offline = true
    const bad = await c.refresh(folderOf(), NOW)
    expect(bad.snap.entries).toEqual(good.snap.entries)
    expect(bad.problem).toMatch(/połączenia/)
  })
})

describe('T602: oszczędnie – pobierane tylko pliki zmienione', () => {
  it('drugi odczyt bez zmian nie pobiera żadnego pliku; zmieniony wpis – tylko on', async () => {
    seedIctj(drive)
    const c = copy()
    await c.refresh(folderOf(), NOW)
    expect(downloads()).toBeGreaterThan(0)
    drive.log.length = 0
    const same = await c.refresh(folderOf(), NOW)
    expect(downloads()).toBe(0)
    expect(same.snap.entries.length).toBe(3)
    // Listings with only the fields used (a few times smaller than whole items).
    expect(drive.log.filter((l) => /\/children$/.test(l)).length).toBeGreaterThan(0)
    drive.log.length = 0
    drive.put(`${ICTJ_FOLDER}/payouts/2026/2026-10-16_${W1}.json`, payoutJson(W1, 'withdrawal', '2026-10-16', 1500, 'goals'))
    const changed = await c.refresh(folderOf(), NOW)
    expect(changed.snap.entries.find((e) => e.id === W1)).toMatchObject({ amount: 150000, pool: 'goals' })
    expect(drive.log.filter((l) => /^GET \/__download\//.test(l))).toHaveLength(1)
  })

  it('kopia przetrwa ponowne uruchomienie: ostatnia dobra migawka z pamięci telefonu, bez pytania OneDrive', async () => {
    seedIctj(drive)
    const first = await copy().refresh(folderOf(), NOW)
    drive.log.length = 0
    const kept = await copy().load(folderOf())
    expect(kept).toEqual(first.snap)
    expect(drive.log).toEqual([])
    // Another folder's copy is not this one's.
    drive.put('Drugi/journal.json', '{}')
    expect(await copy().load(folderOf('Drugi'))).toBeNull()
  })
})

describe('T600: granica – telefon nic nie wysyła do OneDrive tą drogą', () => {
  it('getOnly: żądanie inne niż GET odrzucone, zanim wyjdzie z telefonu', async () => {
    const sent: HttpRequest[] = []
    const http = getOnly(async (req) => {
      sent.push(req)
      return { status: 200, headers: {} }
    })
    for (const method of ['PUT', 'POST', 'PATCH', 'DELETE'] as const) await expect(http({ method, url: 'https://graph.fake/v1.0/me/drive/items/x' })).rejects.toThrow(/tylko do odczytu/)
    expect(sent).toEqual([])
    await http({ method: 'GET', url: 'https://graph.fake/v1.0/me/drive/items/x' })
    expect(sent).toHaveLength(1)
  })

  it('pełny odczyt kopii: same GET, żadnego zapisu w folderze ICTTJ', async () => {
    seedIctj(drive)
    drive.guard(ICTJ_FOLDER)
    const c = copy()
    await c.refresh(folderOf(), NOW)
    drive.put(`${ICTJ_FOLDER}/payouts/2026/2026-10-16_${W1}.json`, payoutJson(W1, 'withdrawal', '2026-10-16', 1500, 'goals'))
    drive.remove(`${ICTJ_FOLDER}/forecasts`)
    await c.refresh(folderOf(), NOW)
    expect(drive.log.filter((l) => !l.startsWith('GET '))).toEqual([])
    expect(drive.writesInto).toEqual([])
  })
})

describe('przegląd R1 (1.24.0): odczyt kopii', () => {
  it('pkt 5: pobranie pliku wypłaty odmówione – migawka z wpisem nieprzeczytanym, ale odczyt nie jest „świeży” (zapisy w tle czekają)', async () => {
    seedIctj(drive)
    const file = drive.find(`${ICTJ_FOLDER}/payouts/2026/2026-10-16_${W1}.json`)!.id
    drive.failWhen(new RegExp(`^GET /__download/${file}`), 403, 2)
    const r = await copy().refresh(folderOf(), NOW)
    expect(r.snap.status).toBe('ok')
    expect(r.snap.unread).toContain(W1)
    expect(r.fresh).toBe(false)
  })

  it('pkt 5: rok wypłat zniknął między listami (lista niepełna) albo folder scenariuszy nieczytelny – odczyt nie jest „świeży”', async () => {
    seedIctj(drive)
    const year = drive.find(`${ICTJ_FOLDER}/payouts/2026`)!.id
    drive.failWhen(new RegExp(`^GET /me/drive/items/${year}/children`), 404)
    const partial = await copy().refresh(folderOf(), NOW)
    expect(partial.snap).toMatchObject({ status: 'ok', complete: false })
    expect(partial.fresh).toBe(false)
    const forecasts = drive.find(`${ICTJ_FOLDER}/forecasts`)!.id
    drive.failWhen(new RegExp(`^GET /me/drive/items/${forecasts}/children`), 403)
    const unlisted = await copy().refresh(folderOf(), NOW)
    expect(unlisted.snap.status).toBe('ok')
    expect(unlisted.fresh).toBe(false)
  })

  it('pkt 5 kontrola: plik zepsuty w ICTTJ (komputer też go nie czyta) – odczyt pełny, „świeży”', async () => {
    seedIctj(drive)
    const r = await copy().refresh(folderOf(), NOW)
    expect(r.snap.unread).toEqual([BROKEN])
    expect(r.fresh).toBe(true)
  })

  it('pkt 4: inny folder wybrany, gdy odczyt skończył już pytać OneDrive – wynik starego nie zapisany ani w kopii, ani w pamięci telefonu', async () => {
    seedIctj(drive)
    let chosen = true
    const g = graph()
    const read = g.read.bind(g)
    g.read = async (it) => {
      const out = await read(it)
      // The scenario is the folder's last file read.
      if (it.name === `${F1}.json`) chosen = false
      return out
    }
    const c = new IctjCopy({ drive: g, state })
    const r = await c.refresh(folderOf(), NOW, () => chosen)
    expect(r.fresh).toBe(false)
    expect(await state.get(ICTJ_COPY_KEY)).toBeUndefined()
    expect(await c.load(folderOf())).toBeNull()
  })

  it('pkt 3: odczyt zatrzymany (wylogowanie) w trakcie – żadnego zapytania więcej, nic nie zapisane', async () => {
    seedIctj(drive)
    let live = true
    const g = graph()
    const children = g.children.bind(g)
    g.children = async (...args) => {
      const out = await children(...args)
      live = false
      return out
    }
    await expect(new IctjCopy({ drive: g, state }).refresh(folderOf(), NOW, () => live)).rejects.toBeInstanceOf(IctjStopped)
    expect(drive.log).toHaveLength(1)
    expect(await state.get(ICTJ_COPY_KEY)).toBeUndefined()
  })

  it('pkt 9: odczyt bez zmian nie zapisuje kopii w pamięci telefonu; zmiana – zapis; stan synchronizacji wyczyszczony – zapis od nowa', async () => {
    seedIctj(drive)
    const sets: string[] = []
    const counting = {
      get: <T>(key: string) => state.get<T>(key),
      set: async (key: string, value: unknown) => {
        sets.push(key)
        await state.set(key, value)
      }
    }
    const c = new IctjCopy({ drive: graph(), state: counting })
    await c.refresh(folderOf(), NOW)
    expect(sets).toEqual([ICTJ_COPY_KEY])
    // Every 2 minutes with the sync: nothing changed – nothing written (the read's time is not worth a write).
    await c.refresh(folderOf(), new Date(NOW.getTime() + 120_000))
    expect(sets).toHaveLength(1)
    // After a restart (the copy read from the phone's storage) – the same.
    await new IctjCopy({ drive: graph(), state: counting }).refresh(folderOf(), new Date(NOW.getTime() + 240_000))
    expect(sets).toHaveLength(1)
    drive.put(`${ICTJ_FOLDER}/payouts/2026/2026-10-16_${W1}.json`, payoutJson(W1, 'withdrawal', '2026-10-16', 1500, 'goals'))
    await c.refresh(folderOf(), NOW)
    expect(sets).toHaveLength(2)
    expect((await copy().load(folderOf()))?.entries.find((e) => e.id === W1)?.amount).toBe(150000)
    // Another data folder chosen: the sync's state cleared – the copy written again with the next read, changed or not.
    await state.clear()
    c.forgetKept()
    await c.refresh(folderOf(), NOW)
    expect(sets).toHaveLength(3)
    expect((await copy().load(folderOf()))?.entries.find((e) => e.id === W1)?.amount).toBe(150000)
  })
})

describe('przegląd całości telefonu (1.24.0) pkt 4: znaczniki wersji OneDrive Personal', () => {
  it('ten sam plik ze znacznikiem raz z id wielkimi, raz małymi literami (T573) – nie jest pobierany ponownie', async () => {
    seedIctj(drive)
    let upper = true
    const g = graph()
    // OneDrive Personal's tags: `a` + base64 of `<id>.<version>` (the cTag with `t:` before) – the id in one case or the other.
    const personal = (it: DriveItem): DriveItem => {
      const m = /\{ITEM-(\d+)\},(\d+)/.exec(it.cTag ?? '')
      if (!m) return it
      const id = `${upper ? 'D4648F06C91D9D3D' : 'd4648f06c91d9d3d'}!${Number(m[1])}`
      return { ...it, cTag: `a${btoa(`t:${id}.${m[2]}`)}`, eTag: `a${btoa(`${id}.${m[2]}`)}` }
    }
    const asPersonal: IctjDrive = {
      children: async (id, select) => (await g.children(id, select)).map(personal),
      read: async (it) => {
        const got = await g.read(it)
        return { ...got, item: personal(got.item) }
      }
    }
    const c = new IctjCopy({ drive: asPersonal, state })
    expect((await c.refresh(folderOf(), NOW)).snap.status).toBe('ok')
    expect(downloads()).toBeGreaterThan(0)
    drive.log.length = 0
    upper = false
    const again = await c.refresh(folderOf(), NOW)
    expect(again.snap.entries.length).toBe(3)
    expect(downloads()).toBe(0)
    // A file changed: only it.
    drive.put(`${ICTJ_FOLDER}/payouts/2026/2026-10-16_${W1}.json`, payoutJson(W1, 'withdrawal', '2026-10-16', 1500, 'goals'))
    upper = true
    expect((await c.refresh(folderOf(), NOW)).snap.entries.find((e) => e.id === W1)?.amount).toBe(150000)
    expect(drive.log.filter((l) => /^GET \/__download\//.test(l))).toHaveLength(1)
  })
})

describe('odczyt folderu ICTTJ: błąd OneDrive po polsku (RD 2dd542cf – graphErrorText)', () => {
  it('folder ICTTJ odmawia dostępu (403): powód po polsku, nigdy tekst Graph', async () => {
    seedIctj(drive)
    const id = drive.find(ICTJ_FOLDER)!.id
    drive.failWhen(new RegExp(`^GET /me/drive/items/${id}/children`), 403)
    const r = await copy().refresh(folderOf(), NOW)
    expect(r.snap).toMatchObject({ status: 'error', message: 'Nie udało się odczytać folderu ICTTJ: OneDrive odmówił dostępu – sprawdź, czy folder jest dalej udostępniony temu kontu.' })
    expect(r.snap.message).not.toContain('fail403')
  })
})
