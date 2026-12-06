// The phone's tables (G5-4, X-8, T699): the edges of a table that scrolls sideways with more of it beyond them.
import { describe, expect, it } from 'vitest'
import { edgesOf } from '../../src/mobile/app/tableEdges'

describe('X-8: znak przewijania tabeli', () => {
  it('więcej po prawej na starcie, po lewej na końcu, po obu w środku, żadnego, gdy tabela się mieści', () => {
    expect(edgesOf(0, 600, 350)).toBe('right')
    expect(edgesOf(250, 600, 350)).toBe('left')
    expect(edgesOf(100, 600, 350)).toBe('left right')
    expect(edgesOf(0, 350, 350)).toBe('')
  })

  it('pół piksela zaokrąglenia to jeszcze krawędź (WebKit przewija o ułamki)', () => {
    expect(edgesOf(0.5, 600, 350)).toBe('right')
    expect(edgesOf(249.5, 600, 350)).toBe('left')
  })
})
