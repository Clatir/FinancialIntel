/**
 * D149 (from the machine acceptance): one threshold of the warning about old backups (from 3 days, the notification and
 * Ustawienia) with the age of the last backup seen of a folder away; the short names of the Sankey's middle nodes where
 * their room does not take the name and the amount.
 */
import { describe, expect, it } from 'vitest'
import { BACKUP_STALE_DAYS, backupDays, backupDaysText, backupStale, newestBackupMs } from '@shared/backupAge'
import { ENERGY_NODE, MONTH_NODE, type Flows } from '@shared/calc/sankey'
import { layoutOf, screenLabel } from '@shared/sankeyLayout'

const zl = (v: number) => Math.round(v * 100)
const at = (iso: string) => Date.parse(iso)

describe('wiek kopii (D149)', () => {
  it('ostrzeżenie od 3 dni kalendarzowych w Warszawie – jeden próg', () => {
    expect(BACKUP_STALE_DAYS).toBe(3)
    const now = new Date('2026-12-24T09:00:00+01:00')
    expect(backupDays(at('2026-12-21T23:52:00+01:00'), now)).toBe(3)
    expect(backupStale(3)).toBe(true)
    expect(backupStale(2)).toBe(false)
    expect([0, 1, 3].map(backupDaysText)).toEqual(['dziś', 'wczoraj', '3 dni temu'])
  })

  it('najnowsza kopia: z listy (bez kopii przed migracją) albo ostatnia znana folderu, którego nie da się odczytać', () => {
    const files = [
      { kind: 'daily', mtimeMs: 100 },
      { kind: 'manual', mtimeMs: 300 },
      { kind: 'pre-migration', mtimeMs: 900 }
    ]
    expect(newestBackupMs(files)).toBe(300)
    expect(newestBackupMs([], 200)).toBe(200)
    expect(newestBackupMs(files, 500)).toBe(500)
    expect(newestBackupMs([])).toBeNull()
  })
})

const flows = (month: string, label: string): Flows => ({
  total: zl(10500),
  nodes: [
    { id: 'work', column: 0, label: 'Przychody z pracy' },
    { id: month, column: 1, label },
    { id: 'spent', column: 2, label: 'Zakupy ze środków celów', group: 'Poza przychodem i kosztami' }
  ],
  links: [
    { from: 'work', to: month, value: zl(10500) },
    { from: month, to: 'spent', value: zl(10500) }
  ]
})
const middle = (id: string, label: string, width: number) => {
  const l = layoutOf(flows(id, label), width, 260, 12)
  return screenLabel(l, l.nodes.find((n) => n.id === id)!, '10 500,00 zł', 12)
}

describe('Sankey: środkowe węzły przy wąskim oknie (D149)', () => {
  it('bez miejsca – krótka stała nazwa i kwota w drugim wierszu (nigdy „M…”)', () => {
    // 694 px: the chart at a 1024 px window.
    expect(middle(MONTH_NODE, 'Miesiąc', 694)).toEqual({ name: 'Miesiąc', below: true })
    expect(middle(MONTH_NODE, 'Miesiąc (do dziś)', 694)).toEqual({ name: 'Miesiąc', below: true })
    expect(middle(ENERGY_NODE, 'Budżet miesiąca (do dziś)', 694)).toEqual({ name: 'Budżet', below: true })
  })

  it('z miejscem – jak dotąd: cała nazwa i kwota w jednym wierszu', () => {
    expect(middle(MONTH_NODE, 'Miesiąc (do dziś)', 1200)).toEqual({ name: 'Miesiąc (do dziś)', below: false })
    expect(middle(ENERGY_NODE, 'Budżet miesiąca', 1200)).toEqual({ name: 'Budżet miesiąca', below: false })
  })

  it('węzły boczne bez zmian – jeden wiersz, ucięta nazwa', () => {
    const l = layoutOf(flows(MONTH_NODE, 'Miesiąc'), 694, 260, 12)
    const end = screenLabel(l, l.nodes.find((n) => n.id === 'spent')!, '10 500,00 zł', 12)
    expect(end.below).toBe(false)
  })
})
