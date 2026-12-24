import { describe, expect, it } from 'vitest'
import { coverSources } from '@shared/calc/cover'

const zl = (v: number) => Math.round(v * 100)
const env = (categoryId: string, kind: 'planned' | 'daily', limit: number, spent: number) => ({ categoryId, kind, limit: zl(limit), spent: zl(spent), left: zl(limit) - zl(spent) })
const ids = (list: ReturnType<typeof env>[]) => list.map((e) => e.categoryId)

describe('coverSources – what „Pokryj z koperty…” suggests first', () => {
  it('Dom 130,00 zł over: Auto (205,90 zł left) before Jedzenie, though Jedzenie has more', () => {
    const list = [env('Jedzenie', 'daily', 1300, 1000), env('Dom', 'planned', 350, 480), env('Auto', 'planned', 450, 244.1), env('Rozrywka', 'planned', 350, 62)]
    expect(ids(coverSources(list, 'Dom'))).toEqual(['Rozrywka', 'Auto', 'Jedzenie'])
    expect(ids(coverSources(list.filter((e) => e.categoryId !== 'Rozrywka'), 'Dom'))).toEqual(['Auto', 'Jedzenie'])
  })
  it('no planned one covers the whole: still the planned one with the most left, a daily one after them', () => {
    const list = [env('Jedzenie', 'daily', 1300, 100), env('Dom', 'planned', 350, 650), env('Auto', 'planned', 450, 400), env('Zdrowie', 'planned', 150, 20)]
    expect(ids(coverSources(list, 'Dom'))).toEqual(['Zdrowie', 'Auto', 'Jedzenie'])
  })
  it('only a daily one has a reserve: that one; nothing left anywhere: none', () => {
    expect(ids(coverSources([env('Jedzenie', 'daily', 1300, 100), env('Dom', 'planned', 350, 650), env('Auto', 'planned', 450, 450)], 'Dom'))).toEqual(['Jedzenie'])
    expect(coverSources([env('Dom', 'planned', 350, 650), env('Auto', 'planned', 450, 460)], 'Dom')).toEqual([])
  })
})
