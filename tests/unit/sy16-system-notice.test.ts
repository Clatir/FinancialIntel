// SY.16 (T900) and the notification's text (T901): the main process's own notifications keep the quiet hours, and every
// notification's text is cut between words. The decision is pure (`shared/systemNotice.ts`); the main process only wires it.
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { ordersSchema } from '@shared/schema'
import { DEFAULT_QUIET_HOURS, NOTICE_BODY_MAX, NOTICE_TITLE_MAX, clipText, releaseNotices, type SystemNotice } from '@shared/systemNotice'

const backups = (body: string): SystemNotice => ({ title: 'Kopie zapasowe nie powstają', body, tag: 'backups', silent: false })
const update = (v: string): SystemNotice => ({ title: 'Aktualizacja czeka', body: `Wersja ${v} jest pobrana.`, tag: 'update', silent: false })
const NIGHT = { from: '23:00', to: '05:00' }

describe('SY.16: powiadomienia procesu głównego w ciszy nocnej (T900)', () => {
  it('domyślna cisza nocna bez folderu = domyślna ze schematu (23:00–05:00)', () => {
    expect(ordersSchema.parse({}).quietHours).toEqual(DEFAULT_QUIET_HOURS)
  })

  it('w ciszy nic; po jej końcu raz – jedno na tag, najnowsza treść (przebiegi odbioru: 23:30 i 02:00)', () => {
    let held = new Map<string, SystemNotice>()
    // 23:30 – the backups' warning: nothing shown, it waits.
    let r = releaseNotices(held, '23:30', NIGHT, backups('Ostatnia kopia: 3 dni temu'))
    expect(r.show).toEqual([])
    held = r.held
    // 02:00 – woken up, the same warning anew (newer text) and the update ready: still nothing, one per tag.
    r = releaseNotices(held, '02:00', NIGHT, backups('Ostatnia kopia: 4 dni temu'))
    expect(r.show).toEqual([])
    r = releaseNotices(r.held, '02:00', NIGHT, update('1.27.0'))
    expect(r.show).toEqual([])
    expect([...r.held.values()]).toEqual([backups('Ostatnia kopia: 4 dni temu'), update('1.27.0')])
    // The minute's checks within the quiet hours: nothing.
    for (const t of ['02:01', '04:30', '04:59']) {
      r = releaseNotices(r.held, t, NIGHT)
      expect(r.show).toEqual([])
    }
    // The first check after their end (05:00, or the computer waking up at 07:12): each once, the newest.
    const after = releaseNotices(r.held, '05:00', NIGHT)
    expect(after.show).toEqual([backups('Ostatnia kopia: 4 dni temu'), update('1.27.0')])
    expect(after.held.size).toBe(0)
    expect(releaseNotices(r.held, '07:12', NIGHT).show).toHaveLength(2)
    // Shown – nothing waits: the next check says nothing.
    expect(releaseNotices(after.held, '05:01', NIGHT).show).toEqual([])
  })

  it('poza ciszą od razu; nowsze tego samego tagu zastępuje zaległe (nie dwa)', () => {
    expect(releaseNotices(new Map(), '12:00', NIGHT, update('1.27.0')).show).toEqual([update('1.27.0')])
    const held = new Map([['update', update('1.26.9')]])
    expect(releaseNotices(held, '05:00', NIGHT, update('1.27.0')).show).toEqual([update('1.27.0')])
    // The map given is never changed.
    expect([...held.values()]).toEqual([update('1.26.9')])
  })

  it('cisza z ustawień (`settings.orders.quietHours`): w ciągu dnia i przez północ; od = do – bez ciszy', () => {
    const day = { from: '13:00', to: '14:30' }
    expect(releaseNotices(new Map(), '12:59', day, update('1')).show).toHaveLength(1)
    const waiting = releaseNotices(new Map(), '13:00', day, update('1'))
    expect(waiting.show).toEqual([])
    expect(releaseNotices(waiting.held, '14:29', day).show).toEqual([])
    expect(releaseNotices(waiting.held, '14:30', day).show).toHaveLength(1)
    const late = { from: '22:00', to: '06:30' }
    expect(releaseNotices(new Map(), '00:10', late, update('1')).show).toEqual([])
    expect(releaseNotices(new Map(), '06:30', late, update('1')).show).toHaveLength(1)
    expect(releaseNotices(new Map(), '03:00', { from: '05:00', to: '05:00' }, update('1')).show).toHaveLength(1)
  })

  describe('podpięcie w procesie głównym (src/main/index.ts)', () => {
    const main = readFileSync(resolve(__dirname, '../../src/main/index.ts'), 'utf8').replace(/\r\n/g, '\n')
    const body = (head: string) => {
      const at = main.indexOf(head)
      expect(at, head).toBeGreaterThan(-1)
      return main.slice(at, main.indexOf('\n}\n', at))
    }

    it('systemNotify wprost tylko kanał `notify` okna (okno samo szanuje ciszę) i zaległe po ciszy; własne – przez appNotify', () => {
      const calls = main.split('\n').filter((l) => /\bsystemNotify\(/.test(l) && !l.includes('function systemNotify('))
      expect(calls).toHaveLength(2)
      expect(calls.filter((l) => l.includes("handle('notify'"))).toHaveLength(1)
      expect(body('function releaseHeld(')).toMatch(/for \(const n of r\.show\) systemNotify\(n\.title, n\.body, n\.tag, n\.silent\)/)
      // A notification object only in systemNotify.
      expect(main.match(/new Notification\(/g)).toHaveLength(1)
      expect(body('function systemNotify(')).toContain('new Notification(')
      expect(main).toContain("appNotify('Aktualizacja czeka',")
      expect(main).toContain("appNotify('Kopie zapasowe nie powstają',")
    })

    it('appNotify i sprawdzanie co minutę idą przez czystą decyzję z ciszą z fi.json (bez folderu – domyślna)', () => {
      expect(body('function appNotify(')).toContain('releaseHeld({ title, body, tag, silent })')
      const release = body('function releaseHeld(')
      expect(release).toContain('releaseNotices(heldNotices, warsawNow().time, quiet, fresh)')
      expect(release).toMatch(/setInterval\(\(\) => releaseHeld\(\), HELD_CHECK_MS\)/)
      expect(body('function quietHoursNow(')).toContain('store?.fi?.settings.orders.quietHours ?? DEFAULT_QUIET_HOURS')
    })

    it('każde powiadomienie (też z okna) – tytuł i treść przez clipText (T901)', () => {
      expect(body('function systemNotify(')).toContain('new Notification({ title: clipText(title, NOTICE_TITLE_MAX), body: clipText(body, NOTICE_BODY_MAX), silent })')
    })

    it('wybudzenie komputera sprawdza zaległe (`resume`)', () => {
      expect(main).toContain("powerMonitor.on('resume', () => releaseHeld())")
    })

    it('kopie: w ciszy nie mówi ani nie liczy dnia jako powiedzianego (następne sprawdzenie po 5:00 powie, z wiekiem z tej chwili)', () => {
      const notice = body('async function noticeStaleBackups(')
      const quiet = notice.indexOf('if (inClockWindow(warsawNow().time, quiet.from, quiet.to)) return')
      expect(quiet).toBeGreaterThan(-1)
      expect(quiet).toBeLessThan(notice.indexOf('backupNoticeDay = today'))
    })
  })
})

describe('treść powiadomienia ucinana między słowami z „…” (T901)', () => {
  it('krótsza niż limit – bez zmian', () => {
    expect(clipText('Aktualizacja czeka', NOTICE_TITLE_MAX)).toBe('Aktualizacja czeka')
    const exact = 'a'.repeat(NOTICE_BODY_MAX)
    expect(clipText(exact, NOTICE_BODY_MAX)).toBe(exact)
  })

  it('zbiorcze na starcie (26 pozycji): w limicie, z „…”, nigdy w pół słowa', () => {
    const names = Array.from({ length: 25 }, (_, i) => `Koperta Jedzenie i napoje ponad 80% (${i + 1})`)
    const body = `Na dziś: 70,60 zł. Ostrzeżenia: 9. Do tego 25 innych powiadomień: ${names.join(', ')} – Pulpit.`
    expect(body.length).toBeGreaterThan(NOTICE_BODY_MAX)
    const out = clipText(body, NOTICE_BODY_MAX)
    expect(out.length).toBeLessThanOrEqual(NOTICE_BODY_MAX)
    expect(out.endsWith('…')).toBe(true)
    const kept = out.slice(0, -1)
    expect(body.startsWith(kept)).toBe(true)
    // Cut where a word ended: the original goes on with a space or punctuation, the kept text ends with no comma or space.
    expect(body.charAt(kept.length)).toMatch(/[\s,.;:–]/)
    expect(kept).toMatch(/[^\s,.;:–-]$/)
    // The old cut (slice 0–500) ended in the middle of a word.
    expect(body.charAt(NOTICE_BODY_MAX)).toMatch(/\S/)
  })

  it('granica dokładnie po słowie zostaje cała; tytuł 120 tak samo', () => {
    // „…” takes the last place: 9 characters + „…” = 10.
    expect(clipText('Kopie są gotowe', 10)).toBe('Kopie są…')
    expect(clipText('Kopie zapasowe', 10)).toBe('Kopie…')
    const title = `Nowa wypłata w ICTTJ do podziału ${'i jeszcze jedna '.repeat(10)}`
    const out = clipText(title, NOTICE_TITLE_MAX)
    expect(out.length).toBeLessThanOrEqual(NOTICE_TITLE_MAX)
    expect(out).toMatch(/(jeszcze|jedna|i)…$/)
  })

  it('jedno słowo dłuższe niż pół limitu (ścieżka) – cięte w nim; para znaków spoza BMP nigdy w połowie', () => {
    const path = `Plik C:\\${'a'.repeat(80)}\\fi.json`
    expect(clipText(path, 40)).toBe(`Plik C:\\${'a'.repeat(31)}…`)
    const emoji = `${'x'.repeat(8)}😀😀`
    const out = clipText(emoji, 10)
    expect(out).toBe(`${'x'.repeat(8)}…`)
    expect(out.length).toBeLessThanOrEqual(10)
  })
})
