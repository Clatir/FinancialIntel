// The ICTTJ folder found on OneDrive by the phone itself (IP15, D109 – T601): a folder holding `journal.json` in the main
// folder of OneDrive or one level below; OneDrive's search first, a look at the folders when the search finds nothing (a
// new folder not indexed yet, the search failing); a folder typed by hand is checked the same way. Reading only.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { GraphClient } from '../../src/mobile/sync/graph'
import { IctjStopped, findIctjFolders, ictjFolderAt } from '../../src/mobile/ictj/find'
import { FakeDrive } from './fakeGraph'

let drive: FakeDrive

beforeEach(() => {
  drive = new FakeDrive()
  drive.put('FinancialIntel/fi.json', '{}')
  drive.put('Dokumenty/notatki.txt', 'x')
})

const graph = () => new GraphClient({ http: drive.http, token: async () => 'token-1', renew: async () => false, base: drive.base, sleep: async () => undefined })
const paths = async () => (await findIctjFolders(graph())).map((f) => f.path)
const idOf = (path: string) => drive.find(path)!.id.toLowerCase()

describe('T601: wykrycie folderu ICTTJ', () => {
  it('w głównym folderze OneDrive: znaleziony z miejscem i id', async () => {
    drive.put('ICT Trade Journal/journal.json', '{}')
    expect(await findIctjFolders(graph())).toEqual([{ id: idOf('ICT Trade Journal'), path: 'ICT Trade Journal' }])
  })

  it('poziom niżej (Dokumenty/…): znaleziony; dwa poziomy niżej – nie (D109)', async () => {
    drive.put('Dokumenty/ICT Trade Journal/journal.json', '{}')
    drive.put('Archiwum/2025/Stary dziennik/journal.json', '{}')
    expect(await paths()).toEqual(['Dokumenty/ICT Trade Journal'])
  })

  it('tylko plik o nazwie journal.json (nie kopia, nie podobna nazwa); kilka folderów – wszystkie, najpierw płytsze', async () => {
    drive.put('Kopie/journal.json.bak', '{}')
    drive.put('Kopie/old journal.json', '{}')
    drive.put('Trading/journal.json', '{}')
    drive.put('Dokumenty/ICTTJ Beta/journal.json', '{}')
    expect(await paths()).toEqual(['Trading', 'Dokumenty/ICTTJ Beta'])
  })

  it('wyszukiwanie OneDrive nic nie zwraca (świeży folder, indeks w tyle): przegląd folderów – główny i poziom niżej o nazwie ICTTJ', async () => {
    drive.searchLag = true
    drive.put('ICT Trade Journal/journal.json', '{}')
    drive.put('Dokumenty/Trading Journal/journal.json', '{}')
    expect(await paths()).toEqual(['ICT Trade Journal', 'Dokumenty/Trading Journal'])
  })

  it('wyszukiwanie odmawia (500 po ponowieniach): przegląd folderów zamiast ślepej uliczki', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    drive.failWhen(/search/, 500, 10)
    drive.put('ICT Trade Journal/journal.json', '{}')
    expect(await paths()).toEqual(['ICT Trade Journal'])
  })

  it('nic nie ma: pusta lista; same odczyty (GET)', async () => {
    expect(await paths()).toEqual([])
    expect(drive.log.filter((l) => !l.startsWith('GET '))).toEqual([])
  })
})

describe('T601: folder wpisany ręcznie', () => {
  it('folder z journal.json – przyjęty (wielkość liter bez znaczenia); bez niego albo nieistniejący – powód', async () => {
    drive.put('Dokumenty/ICT Trade Journal/journal.json', '{}')
    expect(await ictjFolderAt(graph(), ' /dokumenty/ict trade journal/ ')).toEqual({ id: idOf('Dokumenty/ICT Trade Journal'), path: 'Dokumenty/ICT Trade Journal' })
    expect(await ictjFolderAt(graph(), 'FinancialIntel')).toEqual({ error: 'W folderze „FinancialIntel” nie ma pliku journal.json – to nie są dane ICT Trade Journal.' })
    expect(await ictjFolderAt(graph(), 'Nie ma')).toEqual({ error: 'Na OneDrive nie ma folderu „Nie ma”. Sprawdź nazwę (wielkość liter bez znaczenia).' })
    expect(await ictjFolderAt(graph(), '  ')).toEqual({ error: 'Wpisz nazwę folderu ICT Trade Journal na OneDrive.' })
  })
})

describe('przegląd R1 (1.24.0): przegląd folderów', () => {
  it('pkt 6: jeden folder nie daje się wylistować (403) ani sprawdzić (403) – pomijany jak pusty, reszta znaleziona', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    drive.searchLag = true
    drive.put('Archiwum/x.json', '{}')
    drive.put('Dokumenty/ICT Trade Journal/journal.json', '{}')
    drive.put('Dokumenty/Trading Journal/journal.json', '{}')
    drive.put('ICT Trade Journal/journal.json', '{}')
    drive.failWhen(new RegExp(`^GET /me/drive/items/${drive.find('Archiwum')!.id}/children`), 403)
    drive.failWhen(new RegExp(`^GET /me/drive/items/${drive.find('Dokumenty/ICT Trade Journal')!.id}:/journal\\.json`), 403)
    expect(await paths()).toEqual(['ICT Trade Journal', 'Dokumenty/Trading Journal'])
  })

  it('pkt 6 kontrola: brak sieci albo ograniczenie OneDrive w trakcie przeglądu – szukanie pada (ponowione później), nie „nic nie ma”', async () => {
    drive.searchLag = true
    drive.put('Dokumenty/ICT Trade Journal/journal.json', '{}')
    drive.failWhen(new RegExp(`^GET /me/drive/items/${drive.find('Dokumenty')!.id}/children`), 429, 10)
    await expect(findIctjFolders(graph())).rejects.toThrow()
  })

  it('pkt 3: szukanie zatrzymane (wylogowanie) – żadnego zapytania więcej, kończy się od razu', async () => {
    drive.searchLag = true
    for (const name of ['A', 'B', 'C', 'D']) drive.put(`${name}/x.json`, '{}')
    let live = true
    const g = graph()
    const children = g.children.bind(g)
    g.children = async (...args) => {
      const out = await children(...args)
      live = false
      return out
    }
    await expect(findIctjFolders(g, () => live)).rejects.toBeInstanceOf(IctjStopped)
    expect(drive.log.filter((l) => l.includes('/children'))).toHaveLength(1)
  })
})

describe('przegląd całości telefonu (1.24.0) pkt 2: trafienia wyszukiwania', () => {
  it('folder jednego trafienia nieczytelny (403, 423) – pomijany, reszta znaleziona; szukanie nie pada', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    drive.put('ICT Trade Journal/journal.json', '{}')
    drive.put('Zablokowany/journal.json', '{}')
    drive.put('Dokumenty/Cudzy/journal.json', '{}')
    drive.failWhen(new RegExp(`^GET /me/drive/items/${drive.find('Zablokowany')!.id}$`), 423)
    drive.failWhen(new RegExp(`^GET /me/drive/items/${drive.find('Dokumenty/Cudzy')!.id}$`), 403)
    expect(await paths()).toEqual(['ICT Trade Journal'])
  })

  it('indeks wyszukiwania opóźniony po usunięciu – folder, w którym journal.json już nie ma, nie jest kandydatem', async () => {
    drive.put('ICT Trade Journal/journal.json', '{}')
    drive.put('Stary dziennik/journal.json', '{}')
    drive.remove('Stary dziennik/journal.json')
    drive.searchStale = true
    expect(await paths()).toEqual(['ICT Trade Journal'])
  })

  it('kontrola: brak sieci albo ograniczenie OneDrive przy trafieniu – szukanie pada (ponowione później), nie „nic nie ma”', async () => {
    drive.put('ICT Trade Journal/journal.json', '{}')
    drive.failWhen(new RegExp(`^GET /me/drive/items/${drive.find('ICT Trade Journal')!.id}$`), 429, 10)
    await expect(findIctjFolders(graph())).rejects.toThrow()
  })
})

describe('przegląd całości telefonu (1.24.0) pkt 3: folder wpisany ręcznie, wylogowanie w trakcie', () => {
  it('sprawdzanie zatrzymane (`live`) – żadnego zapytania więcej', async () => {
    drive.put('Dokumenty/ICT Trade Journal/journal.json', '{}')
    let live = true
    const g = graph()
    const byPath = g.itemByPath.bind(g)
    g.itemByPath = async (p) => {
      const out = await byPath(p)
      live = false
      return out
    }
    await expect(ictjFolderAt(g, 'Dokumenty/ICT Trade Journal', () => live)).rejects.toBeInstanceOf(IctjStopped)
    expect(drive.log.filter((l) => l.includes('journal.json'))).toEqual([])
  })
})
