/**
 * Helpers of the group „powiad” (notifications of events, the clock moved forward): the persona's copy changed for a
 * point (only the copy), waiting for the notifications of the notifier's minute and reading the screen a click led to.
 */
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect } from '@playwright/test'
import { writeRecords } from '../e2e/seed'
import { log, sleep, useState, type Machine, type Note } from './lab'

export const MBANK = '01KDEFACC00000000000000001'
export const WALLET = '01KDEFACC00000000000000002'

export function readJson<T = any>(path: string): T {
  return JSON.parse(readFileSync(path, 'utf8')) as T
}

export function writeJson(path: string, v: unknown): void {
  writeFileSync(path, `${JSON.stringify(v, null, 2)}\n`)
}

/** Changes the settings of the copy's fi.json. */
export function editSettings(dataDir: string, fn: (s: any) => void): void {
  const path = join(dataDir, 'fi.json')
  const fi = readJson(path)
  fn(fi.settings)
  writeJson(path, fi)
}

/** Changes the copy's record file found by its id (any year folder). */
export function editRecord(dataDir: string, collection: string, id: string, fn: (r: any) => void): void {
  const root = join(dataDir, collection)
  const walk = (dir: string): string | null => {
    for (const name of readdirSync(dir)) {
      const p = join(dir, name)
      if (statSync(p).isDirectory()) {
        const f = walk(p)
        if (f) return f
      } else if (name.includes(id)) return p
    }
    return null
  }
  const file = walk(root)
  if (!file) throw new Error(`Brak rekordu ${collection}/${id}`)
  const r = readJson(file)
  fn(r)
  writeJson(file, r)
}

export { writeRecords }

/** Sums of every file under a folder (the ICTTJ folder must stay as it was – FI only reads it). */
export function checksums(dir: string): Record<string, string> {
  const out: Record<string, string> = {}
  const walk = (d: string) => {
    for (const name of readdirSync(d)) {
      const p = join(d, name)
      const st = statSync(p)
      if (st.isDirectory()) walk(p)
      else out[p.slice(dir.length)] = `${createHash('sha256').update(readFileSync(p)).digest('hex')}:${st.mtimeMs}`
    }
  }
  walk(dir)
  return out
}

/** The notifications after the first `from`. */
export async function since(m: Machine, from: number): Promise<Note[]> {
  return (await m.notes()).slice(from)
}

/**
 * Waits for the notifier's minute (setInterval on the real clock): until a notification matching `want` came after
 * `from` (then a moment more for the ones sent with it), or `ms` without one. Returns the new ones.
 */
export async function waitNotes(m: Machine, from: number, want: RegExp | null, ms = 80_000): Promise<Note[]> {
  const until = Date.now() + ms
  while (Date.now() < until) {
    const fresh = await since(m, from)
    if (want && fresh.some((n) => want.test(`${n.title}\n${n.body}`))) {
      await sleep(2500)
      return since(m, from)
    }
    await sleep(2000)
  }
  return since(m, from)
}

/** Warsaw wall time of the app now ('YYYY-MM-DD HH:MM:SS'). */
export async function appClock(m: Machine): Promise<string> {
  return m.app.evaluate(() => new Date().toLocaleString('sv-SE', { timeZone: 'Europe/Warsaw' }))
}

const written = new WeakMap<Machine, string>()
const fmt = (d: Date) => {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
}
const parse = (local: string) => Date.parse(local.replace(' ', 'T'))

/** The clock given to `startMachine` (what `setClockExact` counts the app's offset from). */
export function started(m: Machine, clock: string): Machine {
  written.set(m, clock)
  return m
}

/**
 * The lab's `setClock` gives the time written plus the time the app has run (libfaketime with FAKETIME_DONT_RESET –
 * probe powiad-zegar.spec.ts: 17:58 written after 77 s running → 17:59:17). The offset (the app's clock now minus the
 * line written last) is taken off the line written – one write, never a jump back.
 */
export async function setClockExact(m: Machine, local: string): Promise<void> {
  const last = written.get(m)
  if (!last) throw new Error('setClockExact: najpierw started(m, clock)')
  const offset = parse(await appClock(m)) - parse(last)
  const line = fmt(new Date(parse(local) - offset))
  m.setClock(line)
  written.set(m, line)
  await sleep(300)
}

/** Moves the clock (exactly – `setClockExact`) and waits a full notifier minute (or until `want`); logs what came. */
export async function step(m: Machine, point: string, clock: string, want: RegExp | null, ms = want ? 150_000 : 95_000): Promise<Note[]> {
  const from = (await m.notes()).length
  await setClockExact(m, clock)
  log(point, `${clock}: zegar aplikacji ${await appClock(m)}`)
  const fresh = await waitNotes(m, from, want, ms)
  log(point, `${clock}: ${JSON.stringify(fresh.map((n) => ({ t: n.title, b: n.body })))}`)
  console.log(`[${point}] ${clock}:`, JSON.stringify(fresh.map((n) => `${n.title} | ${n.body}`), null, 1))
  return fresh
}

/** The screen the window shows now (the head's title) after a notification's click. */
export async function screenAfterClick(m: Machine, which: number | string | RegExp): Promise<string> {
  await m.clickNote(which)
  await expect.poll(() => m.windows().then((w) => w.some((x) => x.visible && !/quick/.test(x.url))), { timeout: 15_000 }).toBe(true)
  await sleep(1500)
  return (await m.page.getByTestId('page-title').first().innerText()).trim()
}

export const titles = (notes: readonly Note[]) => notes.map((n) => n.title)

const OLA = '01KAZ200000000000000000009'
const CHIMNEY = '01KAZ9000000000000000000C1'
const SUB_LATE = '01KAZ9000000000000000000C2'
const SUB_PAID = '01KAZ9000000000000000000C3'
const ALLEGRO_AWAIT = '01MAD99KQT46JYZMRXJK1NZEMB'

/** The persona's copy with the date cases of powiad-terminy (also used by powiad-wylaczone). */
export function prepareTerminy(run: string): { dataDir: string; ictjDir?: string } {
  const { dataDir, ictjDir } = useState('rok', run)
  editSettings(dataDir, (s) => {
    // An import from mBank today (the machine's first day) covering the bank's history up to today.
    s.import.lastImport[MBANK] = '2026-12-21T08:00:00.000Z'
    s.import.coveredTo[MBANK] = '2026-12-21'
    s.import.log['2026-12-21T08:00:00.000Z'] = MBANK
    // A household member with one purchase owed from 21.11 – day 31 is 22.12.
    s.household.members.push({ id: OLA, name: 'Ola', bankNames: [], inflow: 'advance', archived: false, via: null, opening: { owed: 0, deposit: 0 } })
  })
  // The awaited return (F34): its day tomorrow (22.12) – late from 23.12.
  editRecord(dataDir, 'transactions', ALLEGRO_AWAIT, (t) => {
    t.awaitReturn.until = '2026-12-22'
  })
  const fee = (id: string, name: string, cycleMonths: number, dueMonth: string, dueDay: number, amount: number) => ({
    id,
    name,
    type: 'fixed',
    amount,
    cycleMonths,
    dueMonth,
    dueDay,
    accountId: MBANK,
    categoryId: '01KDEFCAT00000000000000201',
    counterparty: name.toUpperCase(),
    from: '2026-12',
    until: null,
    loanId: null,
    archived: false,
    archivedAt: null,
    past: [],
    schedule: [],
    variable: false,
    priceIgnored: null,
    aliveAt: null,
    note: ''
  })
  writeRecords(dataDir, 'containers', [
    // A yearly fee on 7.01.2027: 14 days before – 24.12, 3 days before – 4.01.
    fee(CHIMNEY, 'Przegląd kominiarski', 12, '2027-01', 7, 32000),
    // A monthly fee due 19.12 without a payment: overdue on its 3rd day after (22.12).
    fee(SUB_LATE, 'Abonament parkingowy', 1, '2026-12', 19, 4000),
    // A monthly fee due 19.12 paid on 17.12 (before its day): no notification.
    fee(SUB_PAID, 'Abonament prasowy', 1, '2026-12', 19, 3000)
  ])
  const tx = (date: string, amount: number, extra: Record<string, unknown>) => ({
    date,
    time: '12:00',
    accountId: MBANK,
    kind: 'expense',
    amount,
    categoryId: '01KDEFCAT00000000000000902',
    counterparty: 'TEST',
    ...extra
  })
  writeRecords(dataDir, 'transactions', [
    tx('2026-11-21', -20000, { counterparty: 'EMPIK', splits: [{ id: '01KAZ9000000000000000000S1', amount: -20000, categoryId: '01KDEFCAT00000000000000902', refundable: true, memberId: OLA, advance: false, note: '' }] }),
    tx('2026-12-17', -3000, { counterparty: 'ABONAMENT PRASOWY', containerId: SUB_PAID, categoryId: '01KDEFCAT00000000000000201' })
  ])
  // The parents' loan: one more installment on 28.12 (unpaid) – 3 days late on 31.12.
  editRecord(dataDir, 'loans', '01KAZ500000000000000000002', (l) => {
    l.schedule.push({ id: '01KAZ9000000000000000000R1', date: '2026-12-28', amount: 50000 })
  })
  // Balances (SA.9): mBank confirmed 8 days before Sunday 27.12, Portfel XTB 2 days before.
  writeRecords(dataDir, 'balances', [
    { date: '2026-12-19', accountId: MBANK, kind: 'confirmation', amount: 7052233, correctionId: null, confirmedAt: '2026-12-19T10:00:00.000Z', note: '' },
    { date: '2026-12-25', accountId: WALLET, kind: 'confirmation', amount: 0, correctionId: null, confirmedAt: '2026-12-25T10:00:00.000Z', note: '' }
  ])
  return { dataDir, ictjDir }
}

