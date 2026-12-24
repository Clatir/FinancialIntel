import { beforeEach, describe, expect, it, vi } from 'vitest'

// O4 (D167): a file saved is said with „Otwórz” and „Pokaż w folderze”; a double click makes one file, not „ (2)” of it. The
// renderer modules are loaded by a path in a variable (as `settings-z9.test.ts`).
const showPath = vi.fn(async () => undefined)
const openSaved = vi.fn(async () => undefined)
vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => undefined, removeItem: () => undefined })
vi.stubGlobal('window', Object.assign(new EventTarget(), { fi: { showPath, openSaved } }))

interface Toast {
  kind: string
  text: string
  action?: { label: string; run: () => void }
  more?: { label: string; run: () => void }
}
const load = <T,>(p: string): Promise<T> => import(p) as Promise<T>
const { runExport } = await load<{ runExport: (key: string, save: () => Promise<string | null>, o?: { text?: string; opens?: boolean }) => Promise<void> }>('@renderer/lib/exportFile')
const { useUi } = await load<{ useUi: { getState: () => { toasts: Toast[] }; setState: (s: { toasts: Toast[] }) => void } }>('@renderer/store/ui')
const toasts = () => useUi.getState().toasts

beforeEach(() => useUi.setState({ toasts: [] }))

describe('eksport do pliku (O4)', () => {
  it('zapisany: „Otwórz” i „Pokaż w folderze”; ZIP tylko „Pokaż w folderze”', async () => {
    await runExport('a', async () => 'D:/Raporty/a.pdf')
    expect(toasts()).toMatchObject([{ kind: 'success', text: 'Zapisano: D:/Raporty/a.pdf', action: { label: 'Otwórz' }, more: { label: 'Pokaż w folderze' } }])
    toasts()[0]!.action!.run()
    toasts()[0]!.more!.run()
    expect(openSaved).toHaveBeenCalledWith('D:/Raporty/a.pdf')
    expect(showPath).toHaveBeenCalledWith('D:/Raporty/a.pdf')
    await runExport('zip', async () => 'D:/a.zip', { opens: false })
    expect(toasts().at(-1)).toMatchObject({ action: { label: 'Pokaż w folderze' } })
    expect(toasts().at(-1)!.more).toBeUndefined()
  })

  it('dwuklik – jeden plik; inny plik od razu; anulowane okno i telefon (null) – bez słowa; błąd – powiedziany po polsku', async () => {
    const save = vi.fn(async () => 'D:/b.csv')
    await Promise.all([runExport('b', save), runExport('b', save)])
    await runExport('b', save)
    expect(save).toHaveBeenCalledTimes(1)
    await runExport('c', save)
    expect(save).toHaveBeenCalledTimes(2)
    useUi.setState({ toasts: [] })
    await runExport('d', async () => null)
    expect(toasts()).toEqual([])
    await runExport('e', async () => {
      throw new Error("Error invoking remote method 'fi:savePdf': Error: druk się nie udał")
    })
    expect(toasts()).toMatchObject([{ kind: 'error', text: 'Nie udało się zapisać: druk się nie udał' }])
  })
})
