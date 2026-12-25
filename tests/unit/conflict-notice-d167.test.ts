import { describe, expect, it } from 'vitest'
import type { ConflictEntry, ConflictSide } from '@shared/api'
import { conflictNotice, type NoticeText } from '@shared/conflictNotice'
import { identicalCopy } from '@shared/conflicts'
import { formatPln } from '@shared/format'

/**
 * O2 (D167, T1031): the banner says which record has two versions and what differs – with the newer version's content, so
 * nothing is accepted blindly – and offers „Zaakceptuj nowszą” only where one version is plainly the newer one.
 */
const FOOD = '01K6H3Z0W8Q4M2N5P7R9S1T3VA'
const HOME = '01K6H3Z0W8Q4M2N5P7R9S1T3VB'
const names = new Map([[FOOD, 'Jedzenie'], [HOME, 'Dom']])
const text: NoticeText = { amount: (g) => `${formatPln(g)} zł`, names }
const hidden: NoticeText = { amount: () => '••• zł', names }

const op = { id: '01K6H3Z0W8Q4M2N5P7R9S1T3VC', date: '2026-12-20', counterparty: 'Biedronka', amount: -14830, note: '', categoryId: FOOD }
let n = 0
const side = (record: Record<string, unknown> | null, minute: number, over: Partial<ConflictSide> = {}): ConflictSide => {
  const updatedAt = `2026-12-20T10:${String(minute).padStart(2, '0')}:00.000Z`
  return { relPath: `transactions/${++n}.json`, record: record && { ...record, updatedAt, updatedBy: 'PC' }, error: record ? null : 'Uszkodzony JSON', updatedAt: record ? updatedAt : null, mtimeMs: minute, ...over }
}
const conflict = (canonical: ConflictSide, copy: ConflictSide, over: Partial<ConflictEntry> = {}): ConflictEntry => ({ id: copy.relPath, kind: 'transactions', type: 'copy', source: 'kopia', canonical, copy, ...over })

describe('pasek konfliktu mówi, czego dotyczy i czym się różni (O2)', () => {
  it('przykład z raportu: „Biedronka 148,30 zł: dwie wersje, inna notatka: „…”” – z treścią nowszej notatki', () => {
    const c = conflict(side(op, 0), side({ ...op, note: 'zakupy na święta' }, 5))
    expect(conflictNotice([c], text)).toEqual({ lead: 'Biedronka 148,30 zł', text: 'dwie wersje, inna notatka: „zakupy na święta”', more: '', quick: true, compare: true, ids: [c.id] })
    // The newer version is the original: its note is the one shown.
    const back = conflict(side({ ...op, note: 'nowsza u mnie' }, 9), side({ ...op, note: 'starsza z laptopa' }, 5))
    expect(conflictNotice([back], text)).toMatchObject({ text: 'dwie wersje, inna notatka: „nowsza u mnie”', quick: true })
  })

  it('ukryte kwoty: ani w nazwie, ani w różnicy nie ma liczby', () => {
    const r = conflictNotice([conflict(side(op, 0), side({ ...op, amount: -15230 }, 5))], hidden)!
    expect(r.lead).toBe('Biedronka ••• zł')
    expect(r.text).toBe('dwie wersje, inna kwota: ••• zł')
    expect(JSON.stringify(r)).not.toMatch(/14[ ,]?8|152|15230/)
  })

  it('inna kwota: w nazwie starsza, w różnicy nowsza; dwie różnice wymienione, dalsze policzone', () => {
    expect(conflictNotice([conflict(side(op, 0), side({ ...op, amount: -15230 }, 5))], text)).toMatchObject({ lead: 'Biedronka 148,30 zł', text: 'dwie wersje, inna kwota: 152,30 zł' })
    const many = conflictNotice([conflict(side(op, 0), side({ ...op, amount: -15230, date: '2026-12-21', categoryId: HOME, note: 'x' }, 5))], text)!
    expect(many.text).toMatch(/^dwie wersje, inna kwota: 152,30 zł, inna data: 21\.12\.2026 i 2 inne różnice$/)
    const three = conflictNotice([conflict(side(op, 0), side({ ...op, amount: -15230, date: '2026-12-21', categoryId: HOME }, 5))], text)!
    expect(three.text).toMatch(/ i 1 inna różnica$/)
    // The sign alone: an expense that is money in in the newer version – never the same number twice.
    expect(conflictNotice([conflict(side(op, 0), side({ ...op, amount: 14830 }, 5))], text)!.text).toBe('dwie wersje, inna kwota: 148,30 zł (wpływ)')
    expect(conflictNotice([conflict(side({ ...op, amount: 14830 }, 0), side(op, 5))], text)!.text).toBe('dwie wersje, inna kwota: 148,30 zł (wydatek)')
  })

  it('kategoria po nazwie, usunięta notatka, pole bez własnego słowa, długa notatka skrócona', () => {
    const t = (older: object, newer: object) => conflictNotice([conflict(side({ ...op, ...older }, 0), side({ ...op, ...newer }, 5))], text)!.text
    expect(t({}, { categoryId: HOME })).toBe('dwie wersje, inna kategoria: Dom')
    expect(t({ note: 'była' }, { note: '' })).toBe('dwie wersje, inna notatka: w nowszej pusta')
    expect(t({}, { tags: ['święta', 'dom'] })).toBe('dwie wersje, inne tagi: święta, dom')
    expect(t({}, { awaitReturn: { amount: 5000 } })).toBe('dwie wersje, inne pole „Czeka na zwrot – kwota”: 50,00 zł')
    expect(t({}, { splits: [{ id: 'a', amount: -100 }, { id: 'b', amount: -200 }] })).toBe('dwie wersje, inny podział')
    const long = t({}, { note: `${'bardzo długa notatka '.repeat(20)}koniec` })
    expect(long.length).toBeLessThan(140)
    expect(long).toMatch(/…”$/)
    expect(t({}, { note: 'pierwsza linia\nczwarta' })).toBe('dwie wersje, inna notatka: „pierwsza linia czwarta”')
  })

  it('kilka konfliktów: pierwszy z nazwą, reszta policzona; kopie jednego wpisu to jeden konflikt', () => {
    const a = conflict(side(op, 0), side({ ...op, note: 'a' }, 5))
    const others = [1, 2, 3, 4, 5].map((i) => conflict(side({ ...op, id: `x${i}` }, 0), side({ ...op, id: `x${i}`, note: 'b' }, 5)))
    expect(conflictNotice([a, others[0]!], text)!.more).toBe('i 1 inny konflikt')
    expect(conflictNotice([a, ...others.slice(0, 3)], text)!.more).toBe('i 3 inne konflikty')
    expect(conflictNotice([a, ...others], text)!.more).toBe('i 5 innych konfliktów')
    const second = { ...conflict(a.canonical, side({ ...op, note: 'najnowsza' }, 8)) }
    expect(conflictNotice([a, second], text)).toMatchObject({ text: '3 wersje, inna notatka: „najnowsza”', more: '', quick: true, ids: [a.id, second.id] })
  })

  it('bez „Zaakceptuj nowszą”: równie nowe, brak oryginału, plik nieczytelny, nowsza wersja aplikacji, partia importu', () => {
    expect(conflictNotice([conflict(side(op, 5), side({ ...op, note: 'x' }, 5))], text)).toMatchObject({ text: 'dwie wersje, inna notatka', quick: false, compare: true })
    const gone = side(null, 0, { missing: true, error: 'Brak pliku oryginalnego' })
    expect(conflictNotice([conflict(gone, side(op, 5))], text)).toMatchObject({ lead: 'Biedronka 148,30 zł', text: 'oryginału nie ma, została jego kopia', quick: false, compare: false })
    expect(conflictNotice([conflict({ ...gone, moved: true }, side(op, 5))], text)!.text).toBe('wpis ma już inną datę, została jego kopia')
    expect(conflictNotice([conflict(side(op, 0), side(null, 5))], text)).toMatchObject({ text: 'dwie wersje, jednej nie da się odczytać', quick: false, compare: false })
    expect(conflictNotice([conflict(side(op, 0), side({ ...op, note: 'x' }, 5, { readOnly: true }))], text)).toMatchObject({ text: 'dwie wersje, jedną zapisała nowsza wersja aplikacji', quick: false })
    expect(conflictNotice([conflict(side({ fileName: 'lista.csv', at: '2026-12-20T10:00:00.000Z' }, 0), side({ fileName: 'lista.csv', at: '2026-12-20T10:00:00.000Z', counts: 3 }, 5), { kind: 'imports' })], text)!.quick).toBe(false)
    expect(conflictNotice([conflict(side(null, 0), side(null, 5))], text)!.lead).toMatch(/^Plik \d+\.json$/)
    expect(conflictNotice([], text)).toBeNull()
  })

  it('inne rodzaje wpisów mają nazwę, po której je poznać', () => {
    const lead = (kind: ConflictEntry['kind'], r: Record<string, unknown>) => conflictNotice([conflict(side(r, 0), side({ ...r, note: 'x' }, 5), { kind })], text)!.lead
    expect(lead('containers', { name: 'Czynsz', amount: 120000 })).toBe('Stała opłata Czynsz')
    expect(lead('goals', { name: 'Wakacje', target: 500000 })).toBe('Cel Wakacje')
    expect(lead('loans', { name: 'Kredyt', amount: 1 })).toBe('Pożyczka Kredyt')
    expect(lead('months', { month: '2026-12' })).toBe('Plan miesiąca grudzień 2026')
    expect(lead('fi', { settings: { shipName: 'Orzeł' } })).toBe('Ustawienia budżetu')
    expect(lead('balances', { kind: 'confirmation', date: '2026-12-20', amount: 100 })).toBe('Potwierdzenie salda · 20.12.2026')
    expect(lead('transactions', { ...op, counterparty: '', title: '', categoryId: HOME })).toBe('Dom 148,30 zł')
  })

  it('identyczna kopia: tylko kopia (nie dwa pliki jednego wpisu), obie czytelne i z tej wersji aplikacji', () => {
    expect(identicalCopy(conflict(side(op, 0), side(op, 5)))).toBe(true)
    expect(identicalCopy(conflict(side(op, 0), side({ ...op, note: ' ' }, 5)))).toBe(false)
    expect(identicalCopy(conflict(side(op, 0), side(op, 5), { type: 'duplicate' }))).toBe(false)
    expect(identicalCopy(conflict(side(op, 0), side(op, 5, { readOnly: true })))).toBe(false)
    expect(identicalCopy(conflict(side(null, 0), side(null, 5)))).toBe(false)
    // Kept in the folder (the bin refused): said as what it is.
    expect(conflictNotice([conflict(side(op, 0), side(op, 5))], text)).toMatchObject({ text: 'dwie kopie o tej samej treści', quick: true })
  })
})
