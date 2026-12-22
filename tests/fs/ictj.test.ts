import { promises as fs } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import type { IctjSnapshot } from '@shared/ictj'
import { readIctjFolder } from '../../src/main/ictj/reader'
import { IctjSource } from '../../src/main/ictj/source'
import { findIctjExe, suggestIctjDir } from '../../src/main/ictj/locate'
import { DataStore } from '../../src/main/datastore/store'
import { tempDir } from './helpers'

const W1 = '01KPAY00000000000000000001'
const W2 = '01KPAY00000000000000000002'
const R1 = '01KPAY00000000000000000003'
const X1 = '01KPAY00000000000000000004'
const F1 = '01KPRGN0000000000000000001'

const payout = (id: string, kind: string, date: string, amount: number, pool: string, extra: Record<string, unknown> = {}) => ({
  schemaVersion: 1,
  id,
  createdAt: '2026-10-01T10:00:00.000Z',
  updatedAt: '2026-10-01T10:00:00.000Z',
  kind,
  date,
  amount,
  pool,
  note: '',
  categoryId: null,
  goal: null,
  ...extra
})

async function write(root: string, rel: string, data: unknown): Promise<void> {
  const file = join(root, rel)
  await fs.mkdir(join(file, '..'), { recursive: true })
  await fs.writeFile(file, typeof data === 'string' ? data : `${JSON.stringify(data, null, 2)}\n`)
}

/** An ICTTJ folder as ICTTJ 1.20.0 writes it (journal.json, payouts/RRRR/…, forecasts/…) – only what FI reads. */
async function ictjFolder(): Promise<string> {
  const root = join(tempDir('fi-ictj-'), 'ICTJ')
  await write(root, 'journal.json', { schemaVersion: 1, settings: {} })
  await write(root, `payouts/2026/2026-10-16_${W1}.json`, payout(W1, 'withdrawal', '2026-10-16', 1200, 'current'))
  await write(root, `payouts/2026/2026-10-02_${W2}.json`, payout(W2, 'withdrawal', '2026-10-02', 333.33, 'goals'))
  await write(root, `payouts/2026/2026-10-10_${R1}.json`, payout(R1, 'return', '2026-10-10', 500, 'surplus'))
  await write(root, `payouts/2026/2026-10-11_${X1}.json`, payout(X1, 'expense', '2026-10-11', 80, 'current', { categoryId: '01KPAY00000000000000000009' }))
  // A copy of a sync tool and a broken file: not FI's business / skipped with a warning.
  await write(root, `payouts/2026/2026-10-16_${W1}-PC.json`, payout(W1, 'withdrawal', '2026-10-16', 9999, 'current'))
  await write(root, `payouts/2026/2026-10-12_01KPAY00000000000000000005.json`, '{ zepsuty')
  await write(root, `forecasts/${F1}.json`, {
    schemaVersion: 1,
    id: F1,
    createdAt: '2026-09-01T10:00:00.000Z',
    updatedAt: '2026-10-05T10:00:00.000Z',
    name: 'Plan',
    currency: 'PLN',
    firstMonth: '2026-10',
    goals: [{ id: '01KG0000000000000000000001', name: 'Wakacje', month: 4, amount: 3000, enabled: true, flexible: false }],
    draws: { rate: [0.1, 0.2] }
  })
  return root
}

describe('odczyt folderu ICTTJ (tylko payouts/ i forecasts/, nigdy zapis)', () => {
  it('wypłaty i zwroty w groszach, wydatki i kopie pominięte, zepsuty plik = ostrzeżenie, cele scenariusza', async () => {
    const root = await ictjFolder()
    const before = await fs.readdir(root, { recursive: true })
    const snap = await readIctjFolder(root)
    expect(snap.status).toBe('ok')
    expect(snap.entries.map((e) => [e.id, e.kind, e.date, e.amount, e.pool])).toEqual([
      [W2, 'withdrawal', '2026-10-02', 33333, 'goals'],
      [R1, 'return', '2026-10-10', 50000, 'surplus'],
      [W1, 'withdrawal', '2026-10-16', 120000, 'current']
    ])
    expect(snap.forecasts).toEqual([{ id: F1, name: 'Plan', currency: 'PLN', updatedAt: '2026-10-05T10:00:00.000Z', goals: [{ id: '01KG0000000000000000000001', name: 'Wakacje', month: '2027-01', amount: 300000, enabled: true }] }])
    expect(snap.warnings).toHaveLength(1)
    expect(snap.warnings[0]).toContain('nieczytelny plik')
    // The broken payout by its name (B21: never taken for deleted), the expense read; every folder listed.
    expect(snap.unread).toEqual(['01KPAY00000000000000000005'])
    expect(snap.complete).toBe(true)
    // FI wrote nothing in the ICTTJ folder.
    expect(await fs.readdir(root, { recursive: true })).toEqual(before)
  })

  it('nowszy format = ostrzeżenie; brak folderu, folder FI i pusty folder – bez danych', async () => {
    const root = await ictjFolder()
    await write(root, 'payouts/2026/2026-10-20_01KPAY00000000000000000006.json', payout('01KPAY00000000000000000006', 'withdrawal', '2026-10-20', 10, 'current', { schemaVersion: 3 }))
    const snap = await readIctjFolder(root)
    expect(snap.entries).toHaveLength(4)
    expect(snap.warnings.some((w) => w.includes('nowszym formacie (wersja 3)'))).toBe(true)
    expect(snap.complete).toBe(true)
    // No payouts yet: nothing unread, every folder listed.
    const empty = join(tempDir('fi-ictj-'), 'ICTJ')
    await write(empty, 'journal.json', { schemaVersion: 1, settings: {} })
    expect(await readIctjFolder(empty)).toMatchObject({ status: 'ok', entries: [], unread: [], complete: true })
    expect((await readIctjFolder(join(root, 'nie-ma'))).status).toBe('missing')
    const fiDir = join(tempDir(), 'FI')
    await DataStore.initialize(fiDir)
    expect((await readIctjFolder(fiDir)).status).toBe('not-ictj')
    expect((await readIctjFolder(tempDir())).status).toBe('not-ictj')
  })

  it('podpowiedź folderu z config.json ICTTJ (tylko ścieżka; w trybie demo – prawdziwy folder)', async () => {
    const root = await ictjFolder()
    const appData = tempDir('fi-appdata-')
    expect(await suggestIctjDir(appData)).toBeNull()
    await write(appData, 'ICT Trade Journal/config.json', { dataDir: root, recentDirs: [], market: { key: 'tajne' } })
    expect(await suggestIctjDir(appData)).toBe(root)
    await write(appData, 'ICT Trade Journal/config.json', { dataDir: join(appData, 'sample-journal'), lastRealDir: root, sampleMode: true })
    expect(await suggestIctjDir(appData)).toBe(root)
    await write(appData, 'ICT Trade Journal/config.json', { dataDir: join(root, 'nie-ma') })
    expect(await suggestIctjDir(appData)).toBeNull()
    // The beta's config when the release has none.
    await fs.rm(join(appData, 'ICT Trade Journal'), { recursive: true })
    await write(appData, 'ICT Trade Journal Beta/config.json', { dataDir: root })
    expect(await suggestIctjDir(appData)).toBe(root)
  })

  it('program: wybrany plik, gdy istnieje; poza Windows bez wyszukiwania instalacji', async () => {
    const exe = join(tempDir(), 'ICTTJ-portable.exe')
    await fs.writeFile(exe, 'x')
    expect(await findIctjExe(exe)).toEqual({ exe, source: 'chosen' })
    if (process.platform !== 'win32') expect(await findIctjExe(join(exe, 'nie-ma'))).toEqual({ exe: null, source: null })
  })

  // The E2E of „Otwórz ICTTJ” failed on a computer with ICTTJ installed (the installed one found in %LOCALAPPDATA% / the
  // registry – „Nie znaleziono” never came, T851): test runs say themselves which one is installed, on every system.
  it('program: instalacja podana przez test (FI_ICTJ_INSTALLED) – komputer nie jest pytany', async () => {
    const exe = join(tempDir(), 'ICT Trade Journal.exe')
    await fs.writeFile(exe, 'x')
    const local = tempDir('fi-localappdata-')
    await write(local, 'Programs/ICT Trade Journal/ICT Trade Journal.exe', {})
    expect(await findIctjExe(null, { FI_ICTJ_INSTALLED: 'none', LOCALAPPDATA: local })).toEqual({ exe: null, source: null })
    expect(await findIctjExe(null, { FI_ICTJ_INSTALLED: exe })).toEqual({ exe, source: 'installed' })
    expect(await findIctjExe(null, { FI_ICTJ_INSTALLED: join(exe, 'nie-ma') })).toEqual({ exe: null, source: null })
    // The chosen program first, as without the variable.
    const chosen = join(tempDir(), 'ICTTJ-portable.exe')
    await fs.writeFile(chosen, 'x')
    expect(await findIctjExe(chosen, { FI_ICTJ_INSTALLED: exe })).toEqual({ exe: chosen, source: 'chosen' })
    // Empty (the audit lab, which observes the machine): asked as without the variable – off Windows nothing installed.
    if (process.platform !== 'win32') expect(await findIctjExe(null, { FI_ICTJ_INSTALLED: '', LOCALAPPDATA: local })).toEqual({ exe: null, source: null })
  })

  it('obserwacja: nowa wypłata w ICTTJ trafia do okna bez restartu; zmiana folderu i wyłączenie', async () => {
    const root = await ictjFolder()
    const seen: IctjSnapshot[] = []
    const src = new IctjSource({ onSnapshot: (s) => seen.push(s), log: () => undefined })
    try {
      const first = await src.setDir(root)
      expect(first.entries).toHaveLength(3)
      expect(seen).toHaveLength(1)
      await new Promise((r) => setTimeout(r, 200))
      await write(root, 'payouts/2026/2026-10-17_01KPAY00000000000000000007.json', payout('01KPAY00000000000000000007', 'withdrawal', '2026-10-17', 50, 'tax'))
      await expect.poll(() => seen.at(-1)?.entries.length, { timeout: 5000 }).toBe(4)
      expect(seen.at(-1)!.entries.at(-1)).toMatchObject({ pool: 'tax', amount: 5000 })
      // Nothing changed: no new snapshot.
      const count = seen.length
      await src.refresh()
      expect(seen).toHaveLength(count)
      await src.setDir(null)
      expect(seen.at(-1)!.status).toBe('off')
    } finally {
      src.stop()
    }
  })

  it('DO.20: trzy wypłaty dopisane naraz – migawka z trzema przez obserwatora (nie odczyt co 30 s), także w trakcie odczytu i w nowym roku', async () => {
    // The acceptance's 1-in-3 silence (98 s): the main process is not it – each way here gives the three within seconds.
    for (const way of ['at-once', 'during-read', 'new-year'] as const) {
      const root = await ictjFolder()
      const seen: IctjSnapshot[] = []
      const src = new IctjSource({ onSnapshot: (s) => seen.push(s), log: () => undefined })
      try {
        expect((await src.setDir(root)).entries).toHaveLength(3)
        await new Promise((r) => setTimeout(r, 200))
        const date = way === 'new-year' ? '2027-01-02' : '2026-10-21'
        const ids = ['01KPAY00000000000000000D21', '01KPAY00000000000000000D22', '01KPAY00000000000000000D23']
        for (const [i, id] of ids.entries()) {
          if (way === 'during-read') void src.refresh()
          await write(root, `payouts/${date.slice(0, 4)}/${date}_${id}.json`, payout(id, 'withdrawal', date, 300 + 100 * i, 'current'))
        }
        await expect.poll(() => seen.at(-1)?.entries.length, { timeout: 5000 }).toBe(6)
        expect(seen.at(-1)!.entries.filter((e) => ids.includes(e.id)).map((e) => e.amount)).toEqual([30000, 40000, 50000])
      } finally {
        src.stop()
      }
    }
  })

  it('wpis przeniesiony zmianą daty w dwóch plikach: jeden – nowszy, z ostrzeżeniem (B71)', async () => {
    const root = await ictjFolder()
    // ICTTJ moved W1 to another day; OneDrive brought the new file before deleting the old one.
    await write(root, `payouts/2026/2026-10-18_${W1}.json`, payout(W1, 'withdrawal', '2026-10-18', 1200, 'current', { updatedAt: '2026-10-18T09:00:00.000Z' }))
    const snap = await readIctjFolder(root)
    expect(snap.entries.filter((e) => e.id === W1)).toEqual([expect.objectContaining({ date: '2026-10-18' })])
    expect(snap.warnings.some((w) => w.startsWith('Wpis ICTTJ w dwóch plikach') && w.includes(`payouts/2026/2026-10-16_${W1}.json`))).toBe(true)
  })

  it('DO sp. 7 (1.15.9): wpis z nieznaną pulą nie jest „pominięty”; przy wpisie w dwóch plikach ostrzeżenie mówi, który plik FI bierze', async () => {
    const root = await ictjFolder()
    await write(root, 'payouts/2026/2026-10-21_01KPAY00000000000000000007.json', payout('01KPAY00000000000000000007', 'withdrawal', '2026-10-21', 50, 'bonus'))
    await write(root, `payouts/2026/2026-10-18_${W1}.json`, payout(W1, 'withdrawal', '2026-10-18', 1200, 'current', { updatedAt: '2026-10-18T09:00:00.000Z' }))
    const snap = await readIctjFolder(root)
    expect(snap.entries.find((e) => e.id === '01KPAY00000000000000000007')).toMatchObject({ pool: 'current' })
    // Only the broken file is left out (before: „Pominięte pliki ICTTJ (2)” with the „bonus” one that docks).
    expect(snap.warnings.filter((w) => w.startsWith('Pominięte pliki ICTTJ'))).toEqual(['Pominięte pliki ICTTJ (1): payouts/2026/2026-10-12_01KPAY00000000000000000005.json: nieczytelny plik'])
    expect(snap.warnings.filter((w) => w.startsWith('Wpisy ICTTJ z nieznaną pulą'))).toEqual(['Wpisy ICTTJ z nieznaną pulą (1) – FI je czyta: payouts/2026/2026-10-21_01KPAY00000000000000000007.json: nieznana pula „bonus” – dzieli się zwykłą kolejnością'])
    // The older file left out, with the one FI takes (before: only the older one's path after „bierze nowszy”).
    expect(snap.warnings.find((w) => w.startsWith('Wpis ICTTJ w dwóch plikach'))).toBe(
      `Wpis ICTTJ w dwóch plikach (konflikt do rozstrzygnięcia w ICTTJ → Synchronizacja) – FI bierze nowszy, pomija: payouts/2026/2026-10-16_${W1}.json (bierze payouts/2026/2026-10-18_${W1}.json)`
    )
  })

  it('folder wypłat, którego nie da się odczytać: błąd, nie „czytany” bez wpisów; po dobrym odczycie zostaje dobry z ostrzeżeniem (B73)', async () => {
    const root = await ictjFolder()
    const src = new IctjSource({ onSnapshot: () => undefined, log: () => undefined })
    try {
      expect((await src.setDir(root)).status).toBe('ok')
      // A year's folder that is not a folder (any error but „not there” – EPERM, EBUSY…).
      await write(root, 'payouts/2025', 'nie folder')
      const read = await readIctjFolder(root)
      expect(read.status).toBe('error')
      expect(read.message).toContain('payouts/2025')
      const kept = await src.refresh()
      expect(kept.status).toBe('ok')
      expect(kept.entries).toHaveLength(3)
      expect(kept.warnings.some((w) => w.startsWith('Ostatni odczyt folderu ICTTJ nieudany') && w.includes('payouts/2025'))).toBe(true)
    } finally {
      src.stop()
    }
  })

  it('szybka zmiana folderu: odpowiedź odczytu folderu już niewybranego to migawka wybranego (B72)', async () => {
    const a = await ictjFolder()
    const b = await ictjFolder()
    await write(b, `payouts/2026/2026-10-20_01KPAY00000000000000000008.json`, payout('01KPAY00000000000000000008', 'withdrawal', '2026-10-20', 70, 'current'))
    const src = new IctjSource({ onSnapshot: () => undefined, log: () => undefined })
    try {
      const first = src.setDir(a)
      const second = await src.setDir(b)
      expect(second.dir).toBe(b)
      // The read of A ended after B was chosen: its caller gets B's snapshot, never A's.
      expect((await first).dir).toBe(b)
      expect(src.snapshot.entries).toHaveLength(4)
    } finally {
      src.stop()
    }
  })
})
