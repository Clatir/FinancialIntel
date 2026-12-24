// The short quick entry (W2 – k7): the shop's name completed from three letters, the categories offered to a new shop.
import { describe, expect, it } from 'vitest'
import type { QuickData } from '@shared/api'
import { createDefaultSettings } from '@shared/defaults'
import { categoryIndex } from '@shared/calc/operations'
import { defaultCategoryId, envelopeKind } from '@shared/schema'
import { completeName } from '../../src/renderer/features/quick/complete'
import { newShopCategories } from '../../src/renderer/features/quick/newShop'

describe('dopełnienie nazwy sklepu', () => {
  const names = ['Biedronka', 'Lidl', 'Kino Helios', 'LIDL WARSZAWA', 'Kino', 'Żabka']
  it('trzy litery dają pierwszą pasującą nazwę: najpierw kafle, bez polskich znaków i wielkości liter', () => {
    expect(completeName(names, 'lid')).toEqual({ name: 'Lidl', from: 3 })
    expect(completeName(names, 'żab')).toEqual({ name: 'Żabka', from: 3 })
    expect(completeName(names, 'zab')).toEqual({ name: 'Żabka', from: 3 })
    expect(completeName(names, 'lidl w')).toEqual({ name: 'LIDL WARSZAWA', from: 6 })
  })
  it('mniej niż trzy litery, nieznana nazwa i „#słowo” niczego nie dopełniają', () => {
    expect(completeName(names, 'li')).toBeNull()
    expect(completeName(names, 'li ')).toBeNull()
    expect(completeName(names, 'lidk')).toBeNull()
    expect(completeName(names, 'lid#')).toBeNull()
  })
  it('cała znana nazwa zostaje sobą, w zapisie z historii, a nie dłuższą', () => {
    expect(completeName(names, 'kino')).toEqual({ name: 'Kino', from: 4 })
    expect(completeName(names, 'lidl ')).toBeNull()
  })
})

describe('kategorie nowego sklepu', () => {
  const s = createDefaultSettings('2026-01-01T00:00:00.000Z').settings
  const cats = categoryIndex(s.categories)
  const categories: QuickData['categories'] = s.categories.map((c) => ({ id: c.id, label: cats.label(c.id), mainId: cats.mainOf(c.id)?.id ?? c.id, envelope: envelopeKind(cats.mainOf(c.id)) }))
  const groceries = defaultCategoryId(1, 1)
  const out = defaultCategoryId(1, 2)
  const others = s.categories.filter((c) => c.parentId && c.id !== groceries && c.id !== out).slice(0, 4).map((c) => c.id)
  const data = { categories, frequentCategories: [groceries, others[0]!, others[1]!, out, others[2]!], rules: [], aliases: {} }

  it('cztery najczęstsze z ostatnich dni, krótkie nazwy', () => {
    const found = newShopCategories({ counterparty: 'Sklepik u Ali', amount: 3800 }, data)
    expect(found.map((c) => c.id)).toEqual([groceries, others[0], others[1], out])
    expect(found[0]).toMatchObject({ name: 'zakupy spożywcze', label: 'Jedzenie · zakupy spożywcze' })
  })
  it('słowo w nazwie („pizzeria”) idzie przed najczęstszymi', () => {
    expect(newShopCategories({ counterparty: 'Pizzeria Roma', amount: 3800 }, data)[0]?.id).toBe(out)
  })
  it('bez historii i kategorii spoza listy – mniej albo nic', () => {
    expect(newShopCategories({ counterparty: 'Sklepik u Ali', amount: 0 }, { ...data, frequentCategories: undefined })).toEqual([])
    expect(newShopCategories({ counterparty: 'Sklepik u Ali', amount: 0 }, { ...data, frequentCategories: ['01ZZZZZZZZZZZZZZZZZZZZZZZZ', out] }).map((c) => c.id)).toEqual([out])
  })
})
