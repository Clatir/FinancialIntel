import { promises as fs } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { copyName, saveExport, type ExportPlace, type ExportRequest } from '../../src/main/export/saveExport'
import { ConfigStore } from '../../src/main/config'
import { tempDir } from './helpers'

// O4 (D167): PDF, CSV i Excel bez okna systemu – w folderze zapamiętanym na tym komputerze; istniejący plik nigdy nie jest
// nadpisywany, „Zapisz jako…” zmienia folder, a folder, którego nie ma albo który odmawia, prowadzi do okna jak dotąd.
const CSV = { name: 'CSV', extensions: ['csv'] }

function place(over: { dir?: string | null; answer?: string | null; allowed?: (dir: string) => boolean } = {}) {
  const state = { dir: over.dir ?? null, asked: [] as Array<{ title?: string; defaultPath: string }>, failed: [] as string[] }
  const p: ExportPlace = {
    remembered: () => state.dir,
    remember: async (dir) => void (state.dir = dir),
    allowed: async (dir) => (over.allowed ? over.allowed(dir) : true),
    ask: async ({ title, defaultPath }) => {
      state.asked.push({ title, defaultPath })
      return over.answer ?? null
    },
    failed: (dir) => void state.failed.push(dir)
  }
  return { p, state }
}
const csv = (content: string, over: Partial<ExportRequest> = {}): ExportRequest => ({ name: 'operacje.csv', filter: CSV, content: () => content, ...over })

afterEach(() => vi.restoreAllMocks())

describe('eksport do zapamiętanego folderu (O4)', () => {
  it('pierwszy raz – okno; jego folder zapamiętany, następny plik bez okna', async () => {
    const dir = tempDir()
    const { p, state } = place({ answer: join(dir, 'moje.csv') })
    expect(await saveExport(csv('a'), p)).toBe(join(dir, 'moje.csv'))
    expect(state).toMatchObject({ dir, asked: [{ title: undefined, defaultPath: 'operacje.csv' }] })
    expect(await saveExport(csv('b'), p)).toBe(join(dir, 'operacje.csv'))
    expect(state.asked).toHaveLength(1)
    expect(await fs.readFile(join(dir, 'moje.csv'), 'utf8')).toBe('a')
    expect(await fs.readFile(join(dir, 'operacje.csv'), 'utf8')).toBe('b')
  })

  it('istniejący plik zostaje, nowy dostaje dopisek (2), potem (3)', async () => {
    const dir = tempDir()
    await fs.writeFile(join(dir, 'operacje.csv'), 'stary')
    const { p, state } = place({ dir })
    expect(await saveExport(csv('nowy'), p)).toBe(join(dir, 'operacje (2).csv'))
    expect(await saveExport(csv('trzeci'), p)).toBe(join(dir, 'operacje (3).csv'))
    expect(await fs.readFile(join(dir, 'operacje.csv'), 'utf8')).toBe('stary')
    expect(await fs.readFile(join(dir, 'operacje (2).csv'), 'utf8')).toBe('nowy')
    expect(state.asked).toHaveLength(0)
    expect((await fs.readdir(dir)).sort()).toEqual(['operacje (2).csv', 'operacje (3).csv', 'operacje.csv'])
  })

  it('dwa zapisy naraz nigdy nie dostają tej samej nazwy', async () => {
    const dir = tempDir()
    const { p } = place({ dir })
    const paths = await Promise.all(['1', '2', '3', '4'].map((c) => saveExport(csv(c), p)))
    expect(new Set(paths).size).toBe(4)
    expect((await Promise.all(paths.map((x) => fs.readFile(x!, 'utf8')))).sort()).toEqual(['1', '2', '3', '4'])
  })

  it('„Zapisz jako…” – okno w zapamiętanym folderze; wybrany folder zapamiętany; Anuluj nic nie zmienia i nic nie liczy', async () => {
    const dir = tempDir()
    const other = tempDir()
    const content = vi.fn(() => 'x')
    const cancelled = place({ dir })
    expect(await saveExport(csv('', { as: true, content }), cancelled.p)).toBeNull()
    expect(content).not.toHaveBeenCalled()
    expect(cancelled.state).toMatchObject({ dir, asked: [{ defaultPath: join(dir, 'operacje.csv') }] })
    const { p, state } = place({ dir, answer: join(other, 'inne.csv') })
    expect(await saveExport(csv('x', { as: true }), p)).toBe(join(other, 'inne.csv'))
    expect(state.dir).toBe(other)
  })

  it('folderu nie ma – okno ze słowem, folder nie powstaje od nowa', async () => {
    const dir = join(tempDir(), 'odlaczony')
    const other = tempDir()
    const { p, state } = place({ dir, answer: join(other, 'operacje.csv') })
    expect(await saveExport(csv('x'), p)).toBe(join(other, 'operacje.csv'))
    expect(state.asked).toEqual([{ title: 'Nie ma zapamiętanego folderu – wybierz miejsce', defaultPath: 'operacje.csv' }])
    expect(state.failed).toEqual([dir])
    expect(state.dir).toBe(other)
    await expect(fs.stat(dir)).rejects.toThrow()
  })

  it('zapis odmówiony (brak miejsca, brak uprawnień) – okno, bez pustego pliku po próbie; treść policzona raz', async () => {
    const dir = tempDir()
    const other = tempDir()
    const content = vi.fn(() => 'x')
    const rename = fs.rename.bind(fs)
    vi.spyOn(fs, 'rename').mockImplementation(async (from, to) => {
      if (String(to).startsWith(dir)) throw Object.assign(new Error('ENOSPC: no space left on device'), { code: 'ENOSPC' })
      return rename(from, to)
    })
    const { p, state } = place({ dir, answer: join(other, 'operacje.csv') })
    expect(await saveExport(csv('', { content }), p)).toBe(join(other, 'operacje.csv'))
    expect(state.asked[0]).toEqual({ title: 'Nie udało się zapisać w zapamiętanym folderze – wybierz miejsce', defaultPath: join(dir, 'operacje.csv') })
    expect(content).toHaveBeenCalledTimes(1)
    expect(await fs.readdir(dir)).toEqual([])
  })

  it('błąd samej treści (PDF się nie wydrukował) – błąd, nie pytanie o folder', async () => {
    const dir = tempDir()
    const { p, state } = place({ dir })
    await expect(saveExport(csv('', { content: () => Promise.reject(new Error('druk')) }), p)).rejects.toThrow('druk')
    expect(state.asked).toHaveLength(0)
    expect(await fs.readdir(dir)).toEqual([])
  })

  it('folder danych (także ICT Trade Journal) nie jest zapamiętywany ani używany bez pytania', async () => {
    const data = tempDir()
    const chosen = place({ answer: join(data, 'operacje.csv'), allowed: (d) => d !== data })
    expect(await saveExport(csv('x'), chosen.p)).toBe(join(data, 'operacje.csv'))
    expect(chosen.state.dir).toBeNull()
    // Remembered before it became one.
    const before = place({ dir: data, allowed: (d) => d !== data })
    expect(await saveExport(csv('y'), before.p)).toBeNull()
    expect(before.state.asked).toEqual([{ title: undefined, defaultPath: 'operacje.csv' }])
  })

  it('ścieżka w nazwie nie wychodzi z folderu; dopisek przed rozszerzeniem', async () => {
    const dir = tempDir()
    expect(await saveExport(csv('x', { name: '../../inne/operacje.csv' }), place({ dir }).p)).toBe(join(dir, 'operacje.csv'))
    expect(copyName('podsumowanie_2026-12.pdf', 2)).toBe('podsumowanie_2026-12 (2).pdf')
    expect(copyName('bez', 3)).toBe('bez (3)')
  })
})

describe('folder eksportu w config.json', () => {
  it('zapisany wraca po starcie; wartość, która nie jest ścieżką – brak folderu', async () => {
    const dir = tempDir()
    const config = new ConfigStore(dir)
    expect((await config.load()).exportDir ?? null).toBeNull()
    await config.update({ exportDir: 'D:/Raporty' })
    expect((await new ConfigStore(dir).load()).exportDir).toBe('D:/Raporty')
    await fs.writeFile(join(dir, 'config.json'), JSON.stringify({ exportDir: 7 }))
    expect((await new ConfigStore(dir).load()).exportDir ?? null).toBeNull()
  })
})
