/**
 * Import from a screenshot (D118, 1.26.0) – the rows read from the recognized words (`screen/layout.ts`, T782–T785):
 * the cells of a row by the gaps between its words, the date (a day header of XTB above its rows, the year by D118 (4)),
 * the amount (the row's last; the recognition's misreadings mended), the name without an icon's garbage and links, the
 * category of mBank, a crossed-out amount. The words below are made up, laid out as Tesseract reads the prepared image
 * (×3) of XTB's dark list and mBank's light one.
 */
import { describe, expect, it } from 'vitest'
import { readScreen } from '@shared/import/screen/layout'
import type { OcrLine, OcrWord, Stroke } from '@shared/import/screen/types'

const TODAY = '2026-12-11'

/** A word at [x0, x1) on a row whose text is 36 px tall from `y`. */
const w = (text: string, x0: number, x1: number, y: number, confidence = 93, h = 36): OcrWord => ({ text, confidence, x0, x1, y0: y, y1: y + h })
const line = (...words: OcrWord[]): OcrLine => ({ words })

/** A row of XTB's list at `y`: the icon's garbage, the name, the date with the hour, the amount, „Szczegóły”. */
function xtbRow(y: number, icon: string, name: string[], date: string[], amount: string[], conf = 93): OcrLine {
  const words: OcrWord[] = [{ text: icon, confidence: 40, x0: 60, x1: 140, y0: y - 21, y1: y + 57 }]
  let x = 165
  for (const n of name) {
    words.push(w(n, x, x + n.length * 20, y, conf))
    x += n.length * 20 + 15
  }
  x = 1040
  for (const d of date) {
    words.push(w(d, x, x + d.length * 22, y))
    x += d.length * 22 + 15
  }
  x = 1890
  for (const a of amount) {
    words.push(w(a, x, x + a.length * 24, y))
    x += a.length * 24 + 15
  }
  words.push(w('Szczegóły', 2790, 2975, y))
  return line(...words)
}

const header = (y: number, ...words: string[]): OcrLine => {
  let x = 60
  return line(
    ...words.map((t) => {
      const word = w(t, x, x + t.length * 22, y)
      x += t.length * 22 + 15
      return word
    })
  )
}

/** XTB's dark list: a balance at the top, two days with their headers, a crossed-out amount (`stroke`). */
function xtb(): { lines: OcrLine[]; strokes: Stroke[] } {
  const lines = [
    line(w('Saldo', 60, 200, 100), w('1', 1890, 1910, 100), w('234,56', 1925, 2070, 100), w('PLN', 2085, 2160, 100)),
    header(300, '20', 'listopada'),
    xtbRow(420, '(G]', ['Sklep', 'Ola'], ['20', 'listopada,', '14:03'], ['-24.99', 'PLN']),
    xtbRow(560, 'IG]', ['Kawiarnia', 'Mokka'], ['14:20'], ['-12.50', 'PŁN']),
    header(700, '19', 'listopada'),
    xtbRow(820, 'GO)', ['Przelew', 'od', 'Anny'], [], ['150.00', 'PLN']),
    xtbRow(960, 'ED)', ['Gooqle'], ['19', 'lis', '09:05'], ['-26500PLN'], 41),
    xtbRow(1100, ')', ['Apteka'], [], ['-1O.5O', 'PLN'])
  ]
  // The line through „-24.99 PLN” (1890–2128 × 420–456): one row of pixels ×3 = 3 px, in the middle.
  return { lines, strokes: [{ y: 436, x0: 1880, x1: 2135, thickness: 3 }] }
}

describe('screen/layout – XTB (ciemna lista z nagłówkami dni)', () => {
  it('serwis XTB; wiersze z kwotą, data z nagłówka dnia albo z wiersza, godzina, nazwa bez śmieci ikony i „Szczegóły”', () => {
    const { lines, strokes } = xtb()
    const read = readScreen(lines, strokes, TODAY)
    expect(read.source).toBe('xtb')
    expect(read.rows.map((r) => [r.date, r.time, r.name, r.amount])).toEqual([
      ['2026-11-20', '14:03', 'Sklep Ola', -2499],
      ['2026-11-20', '14:20', 'Kawiarnia Mokka', -1250],
      ['2026-11-19', null, 'Przelew od Anny', 15000],
      ['2026-11-19', '09:05', 'Gooqle', -26500],
      ['2026-11-19', null, 'Apteka', -1050]
    ])
    // The balance above the first day: no row (no date, no link).
    expect(read.rows.some((r) => r.name === 'Saldo')).toBe(false)
    expect(read.rows[0]!.text).toBe('(G] Sklep Ola 20 listopada, 14:03 -24.99 PLN Szczegóły')
    expect(read.rows.every((r) => r.category === '')).toBe(true)
  })

  it('kwota przekreślona: kreska przez środek słów kwoty („-24.99” i „PLN” razem), na ≥ 50 % szerokości', () => {
    const { lines, strokes } = xtb()
    const read = readScreen(lines, strokes, TODAY)
    expect(read.rows.map((r) => r.cancelled)).toEqual([true, false, false, false, false])
    const cancelled = (s: Stroke) => readScreen(lines, [s], TODAY).rows[0]!.cancelled
    // Under the amount (95 % of its height), above it (10 %), across a third of it only: not crossed out.
    expect(cancelled({ y: 452, x0: 1880, x1: 2135, thickness: 3 })).toBe(false)
    expect(cancelled({ y: 422, x0: 1880, x1: 2135, thickness: 3 })).toBe(false)
    expect(cancelled({ y: 436, x0: 1890, x1: 1970, thickness: 3 })).toBe(false)
    // 25 % and 85 % of its height – the edges still in; half its width – in.
    expect(cancelled({ y: 428, x0: 1880, x1: 2135, thickness: 2 })).toBe(true)
    expect(cancelled({ y: 449, x0: 1880, x1: 2135, thickness: 2 })).toBe(true)
    expect(cancelled({ y: 436, x0: 1890, x1: 2009, thickness: 3 })).toBe(true)
  })

  it('wątpliwości: kwota bez separatora groszy („-26500PLN” → 265,00), słaba pewność nazwy (< 60), brak daty', () => {
    const { lines, strokes } = xtb()
    const read = readScreen(lines, strokes, TODAY)
    expect(read.rows.map((r) => r.doubt)).toEqual([null, null, null, 'amount', null])
    // A name read poorly (41) with a sure amount: the name to check.
    const name = readScreen([header(300, '19', 'listopada'), xtbRow(420, ')', ['Gooqle'], [], ['-26.50', 'PLN'], 41)], [], TODAY)
    expect(name.rows[0]).toMatchObject({ name: 'Gooqle', amount: -2650, doubt: 'name' })
    // No day header above (the list scrolled): the date unknown – null, to check.
    const lone = readScreen([xtbRow(420, '(G]', ['Sklep'], [], ['-5.00', 'PLN'])], [], TODAY)
    expect(lone.rows).toEqual([{ date: null, time: null, name: 'Sklep', amount: -500, category: '', cancelled: false, doubt: 'date', text: '(G] Sklep -5.00 PLN Szczegóły' }])
  })

  it('wiersz rozbity przez rozpoznanie na kilka linii (bloki w różnych kolumnach) – jedna linia po wysokości', () => {
    const row = xtbRow(420, 'EO)', ['Sklep', 'Ola'], ['20', 'listopada,', '14:03'], ['-24.99', 'PLN'])
    const cells = [row.words.slice(0, 3), row.words.slice(3, 6), row.words.slice(6)].map((words) => line(...words.map((x, i) => ({ ...x, y0: x.y0 + i, y1: x.y1 + i }))))
    const read = readScreen([header(300, '20', 'listopada'), cells[2]!, cells[0]!, cells[1]!], [], TODAY)
    expect(read.rows.map((r) => [r.date, r.time, r.name, r.amount])).toEqual([['2026-11-20', '14:03', 'Sklep Ola', -2499]])
  })
})

describe('screen/layout – mBank (jasna lista z kategoriami)', () => {
  const mbank = (): OcrLine[] => [
    line(w('Historia', 60, 260, 120), w('operacji', 280, 470, 120)),
    line(w('5.12.2026', 60, 250, 300), w('Sklep', 400, 520, 300), w('Wpływy', 900, 1040, 300), w('-', 1055, 1070, 300), w('inne', 1085, 1180, 300), w('v', 1220, 1240, 300), w('70,02', 1700, 1830, 300), w('PLN', 1845, 1920, 300), w('|', 2100, 2110, 300)),
    line(w('2.12.2026', 60, 250, 420), w('Sklep', 400, 520, 420), w('Osobiste', 900, 1080, 420), w('-', 1095, 1110, 420), w('inne', 1125, 1220, 420), w('-265,00', 1700, 1870, 420), w('PLN', 1885, 1960, 420), w('|', 2100, 2110, 420), w('>', 2200, 2220, 420)),
    line(w('1.12.2026', 60, 250, 540), w('Wynagrodzenie', 400, 700, 540), w('Wpływy', 900, 1040, 540), w('-', 1055, 1070, 540), w('pensja', 1085, 1220, 540), w('1', 1700, 1720, 540), w('050,00', 1735, 1880, 540), w('zł', 1895, 1940, 540))
  ]

  it('serwis mBank; data d.mm.rrrr, kategoria „X - Y” przed kwotą, strzałki i obramowania poza nazwą', () => {
    const read = readScreen(mbank(), [], TODAY)
    expect(read.source).toBe('mbank')
    expect(read.rows.map((r) => [r.date, r.time, r.name, r.category, r.amount, r.doubt])).toEqual([
      ['2026-12-05', null, 'Sklep', 'Wpływy - inne', 7002, null],
      ['2026-12-02', null, 'Sklep', 'Osobiste - inne', -26500, null],
      ['2026-12-01', null, 'Wynagrodzenie', 'Wpływy - pensja', 105000, null]
    ])
    // The name in the date's cell (a narrow gap): the category still apart; a cell „X - Y” alone is the name.
    const near = readScreen([line(w('5.12.2026', 60, 250, 300), w('Sklep', 280, 400, 300), w('Wpływy', 900, 1040, 300), w('-', 1055, 1070, 300), w('inne', 1085, 1180, 300), w('70,02', 1700, 1830, 300), w('PLN', 1845, 1920, 300))], [], TODAY)
    expect(near.rows.map((r) => [r.name, r.category])).toEqual([['Sklep', 'Wpływy - inne']])
    const alone = readScreen([line(w('5.12.2026', 60, 250, 300), w('Sklep', 400, 520, 300), w('-', 535, 550, 300), w('Ola', 565, 640, 300), w('70,02', 1700, 1830, 300), w('PLN', 1845, 1920, 300))], [], TODAY)
    expect(alone.rows.map((r) => [r.name, r.category])).toEqual([['Sklep - Ola', '']])
  })
})

describe('screen/layout – inny serwis (zapas) i odczyt dat oraz kwot', () => {
  it('każda linia z datą i kwotą; linia bez daty i bez kwoty nie jest wierszem', () => {
    const read = readScreen(
      [
        line(w('Saldo:', 60, 200, 100), w('1', 300, 320, 100), w('234,56', 335, 470, 100), w('zł', 485, 520, 100)),
        line(w('2026-12-03', 60, 300, 200), w('Netflix', 330, 480, 200), w('–43,00', 500, 640, 200), w('zł', 655, 700, 200)),
        line(w('4.12.2026', 60, 260, 300), w('Kino', 290, 380, 300), w('3', 395, 415, 300), w('Maja', 430, 520, 300), w('−18,00', 540, 680, 300), w('PLN', 695, 770, 300)),
        line(w('Razem', 60, 200, 400), w('wydatków', 215, 400, 400))
      ],
      [],
      TODAY
    )
    expect(read.source).toBe('inny')
    // „3 Maja” in the name is no date: the cell of the date alone tells it.
    expect(read.rows.map((r) => [r.date, r.name, r.amount])).toEqual([
      ['2026-12-03', 'Netflix', -4300],
      ['2026-12-04', 'Kino 3 Maja', -1800]
    ])
  })

  it('rok według D118 (4): najbliższy, w którym dzień nie wypada po dzisiejszym; miesiące w dopełniaczu, mianowniku, skrótem, bez ogonków', () => {
    const dated = (...words: string[]) => readScreen([header(300, ...words), xtbRow(420, ')', ['Sklep'], [], ['-1.00', 'PLN'])], [], TODAY).rows[0]!.date
    expect(dated('20', 'listopada')).toBe('2026-11-20')
    expect(dated('11', 'grudnia')).toBe('2026-12-11')
    expect(dated('24', 'grudnia')).toBe('2025-12-24')
    expect(dated('29', 'lutego')).toBe('2024-02-29')
    expect(dated('3', 'października')).toBe('2026-10-03')
    expect(dated('3', 'pazdziernika')).toBe('2026-10-03')
    expect(dated('3', 'paź')).toBe('2026-10-03')
    expect(dated('15', 'Września')).toBe('2026-09-15')
    expect(dated('15', 'wrzesnia')).toBe('2026-09-15')
    expect(dated('1', 'styczeń')).toBe('2026-01-01')
    expect(dated('1', 'sty')).toBe('2026-01-01')
    expect(dated('7', 'lip.')).toBe('2026-07-07')
    expect(dated('20', 'listopad', '2024')).toBe('2024-11-20')
    expect(dated('Dzisiaj')).toBe('2026-12-11')
    expect(dated('wczoraj')).toBe('2026-12-10')
    expect(dated('2O', 'listopada')).toBe('2026-11-20')
    // No day of that month: no date.
    expect(dated('31', 'listopada')).toBeNull()
  })

  it('kwoty: O→0, PŁN, zł / zl, półpauza, pauza i „−” to minus, spacje tysięcy, przecinek albo kropka groszy; bez znaku – wpływ', () => {
    const amount = (...words: string[]) => {
      let x = 1890
      const cells = words.map((t) => {
        const word = w(t, x, x + t.length * 24, 420)
        x += t.length * 24 + 15
        return word
      })
      const row = readScreen([header(300, 'dzisiaj'), line(w('Sklep', 165, 265, 420), ...cells)], [], TODAY).rows[0]
      return row ? [row.amount, row.doubt] : null
    }
    expect(amount('-24.99', 'PLN')).toEqual([-2499, null])
    expect(amount('-265,00', 'PLN')).toEqual([-26500, null])
    expect(amount('1', '050,00', 'zł')).toEqual([105000, null])
    expect(amount('1 050,00', 'zl')).toEqual([105000, null])
    expect(amount('2', '345', '678,90', 'PLN')).toEqual([234567890, null])
    expect(amount('1.050,00', 'PLN')).toEqual([105000, null])
    expect(amount('1,050.00', 'PLN')).toEqual([105000, null])
    expect(amount('–7,10', 'PLN')).toEqual([-710, null])
    expect(amount('—7,10')).toEqual([-710, null])
    expect(amount('−7,10')).toEqual([-710, null])
    expect(amount('-', '7,10', 'PLN')).toEqual([-710, null])
    expect(amount('+150,00', 'PLN')).toEqual([15000, null])
    expect(amount('150,00')).toEqual([15000, null])
    expect(amount('-1O5,O0', 'PŁN')).toEqual([-10500, null])
    expect(amount('-24.99PLN')).toEqual([-2499, null])
    expect(amount('-24,99zł')).toEqual([-2499, null])
    // No separator of the grosze: the last two digits, to check.
    expect(amount('-26500PLN')).toEqual([-26500, 'amount'])
    expect(amount('-26500', 'PLN')).toEqual([-26500, 'amount'])
    expect(amount('-24', '99', 'PLN')).toEqual([-2499, 'amount'])
    expect(amount('-12,5', 'PLN')).toEqual([-1250, 'amount'])
    // A number without a sign, grosze or PLN is no amount (a day, a shop's number) – no row; nor a date or an hour.
    expect(amount('20')).toBeNull()
    expect(amount('14:03')).toBeNull()
    expect(amount('5.12.2026')).toBeNull()
  })
})

describe('screen/layout – poprawki po prawdziwym Tesseract (T795, T796)', () => {
  it('data bez kropek albo z przesuniętą kropką („2122026”, „212.2026”) to d mm rrrr; rok spoza 10 lat – nie data', () => {
    const row = (y: number, date: string) => line(w(date, 190, 375, y), w('Sklep', 475, 575, y), w('Osobiste', 1200, 1360, y), w('-', 1375, 1385, y), w('inne', 1400, 1475, y), w('-265,00', 2220, 2357, y), w('PLN', 2371, 2448, y))
    const r = readScreen([row(100, '2122026'), row(250, '212.2026'), row(400, '05122026'), row(550, '1121990')], [], TODAY)
    expect(r.rows.map((x) => x.date)).toEqual(['2026-12-02', '2026-12-02', '2026-12-05', null])
  })

  it('ikona przeczytana jako litera przed nazwą („O Bilet ZTM”, „oO Sklep”) odpada; krótkie słowo nazwy blisko niej zostaje', () => {
    const y = 100
    const r = readScreen(
      [
        header(20, '20', 'listopada'),
        line(w('O', 75, 130, y), w('Bilet', 200, 290, y), w('ZTM', 305, 380, y), w('-4.40', 1890, 1990, y), w('PLN', 2005, 2080, y), w('Szczegóły', 2790, 2975, y)),
        line(w('Al', 200, 240, 250), w('Capone', 255, 380, 250), w('-9.00', 1890, 1990, 250), w('PLN', 2005, 2080, 250), w('Szczegóły', 2790, 2975, 250))
      ],
      [],
      TODAY
    )
    expect(r.rows.map((x) => x.name)).toEqual(['Bilet ZTM', 'Al Capone'])
  })

  it('strzałka kategorii przeczytana jako litera („Osobiste - inne x”) nie należy do kategorii', () => {
    const y = 100
    const r = readScreen([line(w('2.12.2026', 190, 375, y), w('Sklep', 475, 575, y), w('Osobiste', 1200, 1360, y), w('-', 1375, 1385, y), w('inne', 1400, 1475, y), w('x', 1550, 1576, y), w('-265,00', 2220, 2357, y), w('PLN', 2371, 2448, y))], [], TODAY)
    expect(r.rows[0]!.category).toBe('Osobiste - inne')
  })

  it('lista telefonu: data z godziną w linii pod nazwą należy do tego wiersza, nie jest nagłówkiem następnych', () => {
    const top = (y: number, name: string, amount: string) => line(w(name, 200, 200 + name.length * 22, y), w(amount, 1000, 1110, y), w('PLN', 1125, 1190, y))
    const below = (y: number, day: string, hm: string) => line(w(day, 200, 240, y), w('listopada,', 255, 420, y), w(hm, 435, 530, y), w('Szczegóły', 1000, 1190, y))
    const r = readScreen([top(100, 'Kawiarnia', '-24.99'), below(145, '20', '14:03'), top(260, 'Piekarnia', '-12.30'), below(305, '18', '18:40')], [], TODAY)
    expect(r.source).toBe('xtb')
    expect(r.rows.map((x) => [x.name, x.date, x.time, x.doubt])).toEqual([
      ['Kawiarnia', '2026-11-20', '14:03', null],
      ['Piekarnia', '2026-11-18', '18:40', null]
    ])
  })
})
