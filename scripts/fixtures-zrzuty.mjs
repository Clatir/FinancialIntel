#!/usr/bin/env node
/**
 * Synthetic screenshots for the import from a screenshot (D118, T791): two lists drawn from HTML by Playwright's Chromium
 * (deviceScaleFactor 1) and saved to `tests/fixtures/zrzuty/` – a dark list like XTB's (days' headers, crossed-out
 * amounts, a green „Szczegóły”) and a light one like mBank's (dates, categories, an arrow). Names and amounts are made up;
 * the user's own screenshots never go to the repository. The expected rows (`*.expected.json`) are written beside them.
 * node scripts/fixtures-zrzuty.mjs
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'

const root = fileURLToPath(new URL('..', import.meta.url))
const dir = resolve(root, 'tests/fixtures/zrzuty')

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;')

/** XTB: today 21 listopada 2026 – rows of two days, the crossed-out ones cancelled. */
const xtb = {
  today: '2026-11-21',
  days: [
    {
      head: '20 listopada',
      rows: [
        { name: 'Kawiarnia Ziarno', when: '20 listopada, 14:03', amount: '-24.99 PLN', crossed: false },
        { name: 'Bilet ZTM', when: '20 listopada, 08:15', amount: '-4.40 PLN', crossed: true },
        { name: 'Apteka Pod Lipą', when: '20 listopada, 07:52', amount: '-38.50 PLN', crossed: false }
      ]
    },
    {
      head: '19 listopada',
      rows: [
        { name: 'Piekarnia Kłos', when: '19 listopada, 18:40', amount: '-12.30 PLN', crossed: false },
        { name: 'Sklep Pod Wierzbą', when: '19 listopada, 17:21', amount: '-156.07 PLN', crossed: true },
        { name: 'Wpłata od Jana', when: '19 listopada, 09:05', amount: '150.00 PLN', crossed: false }
      ]
    }
  ]
}

function xtbHtml() {
  const rows = xtb.days
    .map(
      (d) => `<div class="head">${esc(d.head)}</div>` +
        d.rows
          .map(
            (r) => `<div class="row"><div class="icon"><span></span></div>` +
              `<div class="mid"><div class="name">${esc(r.name)}</div><div class="when">${esc(r.when)}</div></div>` +
              `<div class="right"><div class="amount${r.crossed ? ' crossed' : ''}">${esc(r.amount)}</div><div class="link">Szczegóły</div></div></div>`
          )
          .join('')
    )
    .join('')
  return `<!doctype html><html><head><meta charset="utf-8"><style>
    html, body { margin: 0; background: #151f26; color: #e8edf0; font: 14px sans-serif; }
    .list { width: 390px; padding: 8px 16px 16px; }
    .head { font-weight: 700; font-size: 14px; padding: 18px 0 8px; }
    .row { display: flex; align-items: center; gap: 12px; padding: 12px 0; border-bottom: 1px solid #2c3a44; }
    .icon { width: 36px; height: 36px; border-radius: 50%; background: #23323c; display: flex; align-items: center; justify-content: center; flex: none; }
    .icon span { width: 12px; height: 12px; border: 2px solid #8fa3b0; border-radius: 3px; }
    .mid { flex: 1; min-width: 0; }
    .name { font-size: 14px; }
    .when { font-size: 13px; color: #8fa3b0; margin-top: 3px; }
    .right { text-align: right; }
    .amount { font-size: 14px; }
    .crossed { text-decoration: line-through; color: #8fa3b0; }
    .link { font-size: 13px; color: #2fbf71; margin-top: 3px; }
  </style></head><body><div class="list">${rows}</div></body></html>`
}


/** XTB on a computer (the web's wide list): a row a line – icon, name, „20 listopada, 14:03”, amount, „Szczegóły”. */
const xtbWide = {
  today: '2026-11-21',
  days: [
    {
      head: '20 listopada',
      rows: [
        { name: 'Serwis Muzyczny', when: '20 listopada, 14:03', amount: '-24.99 PLN', crossed: true },
        { name: 'Serwis Muzyczny', when: '20 listopada, 01:58', amount: '-24.99 PLN', crossed: true },
        { name: 'Księgarnia Słowo', when: '20 listopada, 11:20', amount: '-59.90 PLN', crossed: false }
      ]
    },
    {
      head: '19 listopada',
      rows: [
        { name: 'Serwis Muzyczny', when: '19 listopada, 13:57', amount: '-24.99 PLN', crossed: false },
        { name: 'Zwrot od sprzedawcy', when: '19 listopada, 09:41', amount: '120.00 PLN', crossed: false }
      ]
    }
  ]
}

function xtbWideHtml() {
  const rows = xtbWide.days
    .map(
      (d) => `<div class="head">${esc(d.head)}</div>` +
        d.rows
          .map(
            (r) => `<div class="row"><div class="icon"><span></span></div><div class="name">${esc(r.name)}</div>` +
              `<div class="when">${esc(r.when)}</div><div class="amount${r.crossed ? ' crossed' : ''}">${esc(r.amount)}</div><div class="link">Szczegóły</div></div>`
          )
          .join('')
    )
    .join('')
  return `<!doctype html><html><head><meta charset="utf-8"><style>
    html, body { margin: 0; background: #151f26; color: #e8edf0; font: 14px sans-serif; }
    .list { width: 1040px; padding: 8px 14px 16px; }
    .head { font-weight: 700; font-size: 14px; padding: 14px 0 10px; }
    .row { display: flex; align-items: center; height: 72px; border-bottom: 1px solid #2c3a44; }
    .icon { width: 26px; height: 26px; border-radius: 4px; background: #ffffff; display: flex; align-items: center; justify-content: center; flex: none; margin-right: 18px; }
    .icon span { width: 12px; height: 12px; border: 3px solid #3b7de0; border-radius: 50%; }
    .name { width: 288px; flex: none; }
    .when { width: 270px; flex: none; color: #8fa3b0; }
    .amount { width: 300px; flex: none; }
    .crossed { text-decoration: line-through; }
    .link { flex: 1; text-align: right; color: #2fbf71; font-size: 13px; font-weight: 600; }
  </style></head><body><div class="list">${rows}</div></body></html>`
}

const xtbExpected = (data = xtb) => ({
  today: data.today,
  source: 'xtb',
  rows: data.days.flatMap((d) =>
    d.rows.map((r) => {
      const [, day, hm] = /^(\d+) listopada, (\d\d:\d\d)$/.exec(r.when)
      const amount = Math.round(Number(r.amount.replace(' PLN', '')) * 100)
      return {
        date: `2026-11-${day.padStart(2, '0')}`,
        time: hm,
        name: r.name,
        amount,
        category: '',
        cancelled: r.crossed,
        doubt: null
      }
    })
  )
})

/** mBank: today 6 grudnia 2026 – a row a line: card, date, name, category with its arrow, amount. */
const mbank = {
  today: '2026-12-06',
  rows: [
    { date: '5.12.2026', name: 'Zwrot za bilety', category: 'Wpływy - inne', amount: '70,02 PLN' },
    { date: '5.12.2026', name: 'Sklep Rowerowy Szprycha', category: 'Osobiste - inne', amount: '-265,00 PLN' },
    { date: '4.12.2026', name: 'Premia kwartalna', category: 'Wpływy - wynagrodzenie', amount: '1 050,00 PLN' },
    { date: '3.12.2026', name: 'Kwiaciarnia Stokrotka', category: 'Osobiste - prezenty', amount: '-89,90 PLN' },
    { date: '3.12.2026', name: 'Stacja Paliw Pod Mostem', category: 'Transport - paliwo', amount: '-210,45 PLN' }
  ]
}

const ARROW = '<svg width="10" height="6" viewBox="0 0 10 6"><path d="M1 1l4 4 4-4" fill="none" stroke="#6b7680" stroke-width="1.5"/></svg>'

function mbankHtml() {
  const rows = mbank.rows
    .map(
      (r) => `<div class="row"><div class="card"></div><div class="date">${esc(r.date)}</div>` +
        `<div class="name">${esc(r.name)}</div><div class="cat">${esc(r.category)} ${ARROW}</div>` +
        `<div class="amount${r.amount.startsWith('-') ? '' : ' in'}">${esc(r.amount)}</div></div>`
    )
    .join('')
  return `<!doctype html><html><head><meta charset="utf-8"><style>
    html, body { margin: 0; background: #ffffff; color: #1d2329; font: 14px sans-serif; }
    .list { width: 820px; padding: 12px 20px; }
    .row { display: flex; align-items: center; height: 52px; border-bottom: 1px solid #e6e9ec; }
    .card { width: 26px; height: 18px; border: 1.5px solid #6b7680; border-radius: 3px; margin-right: 18px; flex: none; position: relative; }
    .card::after { content: ''; position: absolute; left: 0; right: 0; top: 4px; height: 3px; background: #6b7680; }
    .date { width: 96px; color: #4a535b; flex: none; }
    .name { width: 250px; flex: none; }
    .cat { width: 230px; color: #4a535b; flex: none; }
    .cat svg { margin-left: 4px; vertical-align: middle; }
    .amount { flex: 1; text-align: right; font-weight: 600; }
    .in { color: #1e8e3e; }
  </style></head><body><div class="list">${rows}</div></body></html>`
}

const mbankExpected = () => ({
  today: mbank.today,
  source: 'mbank',
  rows: mbank.rows.map((r) => {
    const [d, m, y] = r.date.split('.')
    const amount = Math.round(Number(r.amount.replace(' PLN', '').replace(/\s/g, '').replace(',', '.')) * 100)
    return {
      date: `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`,
      time: null,
      name: r.name,
      amount,
      category: r.category,
      cancelled: false,
      doubt: null
    }
  })
})

async function shot(browser, html, file) {
  const page = await browser.newPage({ deviceScaleFactor: 1, viewport: { width: 1100, height: 600 } })
  await page.setContent(html)
  await page.locator('.list').screenshot({ path: resolve(dir, file) })
  await page.close()
}

mkdirSync(dir, { recursive: true })
const browser = await chromium.launch()
try {
  await shot(browser, xtbHtml(), 'xtb-ciemny.png')
  await shot(browser, xtbWideHtml(), 'xtb-szeroki.png')
  await shot(browser, mbankHtml(), 'mbank-jasny.png')
} finally {
  await browser.close()
}
writeFileSync(resolve(dir, 'xtb-ciemny.expected.json'), JSON.stringify(xtbExpected(), null, 2) + '\n')
writeFileSync(resolve(dir, 'xtb-szeroki.expected.json'), JSON.stringify(xtbExpected(xtbWide), null, 2) + '\n')
writeFileSync(resolve(dir, 'mbank-jasny.expected.json'), JSON.stringify(mbankExpected(), null, 2) + '\n')
console.log(`zapisano: ${dir}`)
