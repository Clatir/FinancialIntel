/**
 * The notifications due now (spec, „Powiadomienia”, D70): pure – the main window asks every minute and on opening, and
 * shows each once (`key`, remembered on this computer). Nothing during the quiet hours; the morning briefing waits for
 * the first opening of the window after them – or its hour, when one is set (D99 pkt 7) – and comes before the others
 * (AP-16): until then the day's other notices wait, at most to `BRIEFING_HOLD_UNTIL`.
 */
import { againstFirewall, balanceDue, briefing, dm, type BriefingInput } from './calc/briefing'
import { WATCH_TIME, type WeekNumbers } from './calc/intel'
import { addDays, dayOfMonth, inClockWindow, monthOf, WARSAW, weekdayOf } from './calc/dates'
import { envelopeOverrun, SERIOUS_ENVELOPE_PCT, type FleetState } from './calc/fleet'
import { DateTime } from 'luxon'
import { CAP_REASON } from './calc/why'
import { ICTJ_POOL_LABEL } from './ictj'
import { plural } from './format'
import type { NotifyPrefs } from './machine'
import type { Transaction } from './schema/records'

export interface Notice {
  /** Shown once per key on this computer. */
  key: string
  title: string
  body: string
  /** Where clicking it leads (App routes it). */
  tag: 'briefing' | 'evening' | 'low' | 'overrun' | 'asteroid' | 'cargo' | 'import' | 'balances' | 'debriefing' | 'dock' | 'radar' | 'reports' | 'year' | 'operations'
  /** An alarm: its sound. */
  alarm?: boolean
  /** What exactly a click opens (a delivery: `dock:<key>`); else the tag's screen. */
  target?: string
}

/** The evening report (F13): whether the day is done, a reminder put off on this computer. */
export interface EveningState {
  /** An expense of the day is in the budget, or the day was confirmed without one (before 1.29.0): no reminder. */
  done: boolean
  /** „Przypomnij za 30 min”: not before `until` (Warsaw 'HH:MM'), the n-th time today. */
  snooze: { until: string; n: number } | null
}

/** The key of a day's evening reminder: put off – again under a new one. */
export const eveningKey = (day: string, snooze: EveningState['snooze']): string => `evening:${day}${snooze ? `:${snooze.n}` : ''}`

/**
 * When the evening reminder comes (N104): its hour – or, when that falls in the quiet hours (nothing is shown then, and
 * after them it is another day), the minute before they start. After midnight – the day before's (`LATE_EVENING_UNTIL`).
 */
export function eveningAt(eveningTime: string, quietHours: { from: string; to: string }): string {
  if (!inClockWindow(eveningTime, quietHours.from, quietHours.to)) return eveningTime
  const [h, m] = quietHours.from.split(':').map(Number) as [number, number]
  const before = (h * 60 + m + 24 * 60 - 1) % (24 * 60)
  return `${String(Math.floor(before / 60)).padStart(2, '0')}:${String(before % 60).padStart(2, '0')}`
}

/**
 * The evening reminder's hour from midnight up to this one (00:00–04:59) is the evening of the day before (D142, POW-1):
 * it comes after midnight and is about the day that ended – never the morning or the day of the day just begun.
 */
export const LATE_EVENING_UNTIL = '05:00'

/** Is the reminder's hour (`eveningAt`) the evening of the day before (D142)? */
export const lateEvening = (at: string): boolean => at < LATE_EVENING_UNTIL

/**
 * The day whose evening it is at `time` (Warsaw 'HH:MM') of `today` – what the evening reminder, its report and the snooze
 * are about (D142): with the reminder after midnight (`lateEvening`), up to `LATE_EVENING_UNTIL` still the day before;
 * else today.
 */
export const eveningDay = (today: string, time: string, at: string): string => (lateEvening(at) && time < LATE_EVENING_UNTIL ? addDays(today, -1) : today)

/** Is the evening reminder due at `time` (from its hour `at` on; after midnight – only up to `LATE_EVENING_UNTIL`, D142)? */
export const eveningDue = (time: string, at: string): boolean => time >= at && (!lateEvening(at) || time < LATE_EVENING_UNTIL)

/**
 * A day's evening report (F13 – the day of the evening, `eveningDay`): done by any expense of the day – whatever its hour,
 * typed, joined with the bank's row or the bank's alone (D167, P2). A day confirmed without expenses in an earlier version
 * (`settings.game.noSpend` – another computer may still run it) stays done.
 */
export function eveningState(transactions: readonly Transaction[], today: string, noSpend: Readonly<Record<string, string>>, snooze: EveningState['snooze'] = null): EveningState {
  return { done: !!noSpend[today] || transactions.some((t) => t.date === today && t.kind === 'expense' && t.amount < 0), snooze }
}

/**
 * Where the evening reminder's click leads (1.29.0, T2): the quick entry of its evening's day – carried in the tag, so one
 * tapped after midnight is still that day's. „evening” alone – a reminder planned by an earlier version.
 */
export const eveningTag = (day: string): string => `evening:${day}`
/** The day of an evening reminder's tag; null – the tag has none (another notice's, „evening”, the tray's „evening:snooze”). */
export function eveningTagDay(tag: string): string | null {
  const day = /^evening:(\d{4}-\d{2}-\d{2})$/.exec(tag)?.[1]
  return day && DateTime.fromISO(day).isValid ? day : null
}

/** The evening reminder's text (F13): it comes only on a day without an expense, and waits for no answer (D167, P2). */
export const EVENING_TEXT = 'Dziś nie dopisano jeszcze żadnego wydatku – gdy nic nie kupiono, nie trzeba nic robić.'
/** The same planned ahead on the phone: what the day will have is not known yet. */
export const EVENING_AHEAD_TEXT = 'Dopisz dzisiejsze wydatki – dotknij, żeby otworzyć szybki wpis.'

/** A week's costs and its categories by cost (`weekNumbers` – „Raport tygodnia”). */
export type WeekCosts = Pick<WeekNumbers, 'costs' | 'categories'>

/**
 * Sunday's summary (D167, P4): „Tydzień: 1 573,60 zł, najwięcej Jedzenie. Sprawdź salda.” – the report's net costs and its
 * first category; the balances only when one is due (`balanceDue`).
 */
export function weekText(week: WeekCosts, label: (id: string) => string, money: (grosze: number) => string, balances: boolean): string {
  const top = week.categories[0]
  const most = top ? `, najwięcej ${top.id === 'cargo' ? 'stałe koszty' : top.id === '-' ? 'bez kategorii' : label(top.id)}` : ''
  return `${week.costs === 0 && !top ? 'Tydzień bez wydatków.' : `Tydzień: ${money(week.costs)}${most}.`}${balances ? ' Sprawdź salda.' : ''}`
}

/**
 * Was a notice shown on this computer (`sent` – the keys remembered)? By its key; the reminder of an import – also by one
 * of an earlier version, which came every day under that day's key: any after the last import is of the same period
 * without one (D167, P4) – nothing comes again after the update, nor after the number of days is changed.
 */
export function noticeSent(key: string, sent: Readonly<Record<string, string>>): boolean {
  if (sent[key]) return true
  const at = key.startsWith('import:') ? key.lastIndexOf(':since:') : -1
  if (at < 0) return false
  const account = key.slice(0, at + 1)
  const last = key.slice(at + ':since:'.length)
  return Object.keys(sent).some((k) => {
    const day = k.startsWith(account) ? k.slice(account.length) : ''
    return /^\d{4}-\d{2}-\d{2}$/.test(day) && (last === 'never' || day > last)
  })
}

/**
 * The import reminders shown already and still due, to be remembered again under `today`: the keys kept fall out after 60
 * days (`store/notifier.ts`) – a longer time without an import would be recalled once more.
 */
export const heldKeys = (notices: readonly Notice[], sent: Readonly<Record<string, string>>, today: string): string[] =>
  notices.filter((n) => n.key.startsWith('import:') && sent[n.key] !== today && noticeSent(n.key, sent)).map((n) => n.key)

export interface NotifyInput extends Omit<BriefingInput, 'fleet'> {
  fleet: FleetState
  prefs: NotifyPrefs
  quietHours: { from: string; to: string }
  /** Warsaw wall time 'HH:MM'. */
  time: string
  /** The window has just been opened (shown from the tray, started): the morning briefing's moment. */
  opened: boolean
  /** Formats an amount (the hidden amounts mask them in notifications too). */
  money: (grosze: number) => string
  /** The evening report (F13) of the evening's day (`eveningDay` – after midnight the day before, D142): none – the plain reminder. */
  evening?: EveningState
  /** This week's numbers (from Monday to today) for Sunday's summary – asked for only when it is due; none – no summary. */
  week?: () => WeekCosts
  /** The envelope's alert threshold (N102, T730 – `settings.game.seriousEnvelopePct`); none – the default 20%. */
  seriousPct?: number
  /** Today's briefing shown already on this computer (its key remembered): the other notices no longer wait for it. */
  briefingShown?: boolean
}

/**
 * The day's other notices wait for the morning briefing (AP-16, RY sp. 4) at most until this hour – a window never opened
 * all morning gets them then, the briefing still at its opening.
 */
export const BRIEFING_HOLD_UNTIL = '09:00'
/** With its hour set (D99 pkt 7) they wait for it – never past noon (a briefing set for the evening holds nothing back). */
export const BRIEFING_HOLD_MAX = '12:00'

/**
 * When the morning briefing comes on its own (D99 pkt 7): its hour – or the end of the quiet hours, when the hour falls in
 * them; null – at the first opening of the window after the quiet hours (the default, T56).
 */
export function briefingAt(briefingTime: string | null, quietHours: { from: string; to: string }): string | null {
  if (!briefingTime) return null
  return inClockWindow(briefingTime, quietHours.from, quietHours.to) ? quietHours.to : briefingTime
}

export function dueNotices(o: NotifyInput): Notice[] {
  const f = o.fleet
  if (!f.started || inClockWindow(o.time, o.quietHours.from, o.quietHours.to)) return []
  const out: Notice[] = []
  const p = o.prefs
  const today = f.today
  const items = briefing(o)
  const d = f.daily
  // The briefing at its hour, when one is set (D99 pkt 7) – else at the first opening after the quiet hours (T56).
  const at = briefingAt(p.briefingTime, o.quietHours)
  const briefingDue = p.briefing && (at ? o.time >= at : o.opened)
  if (briefingDue) {
    const alarms = items.filter((i) => i.level !== 'info').length
    out.push({
      key: `briefing:${today}`,
      tag: 'briefing',
      title: 'Podsumowanie dnia',
      body: [d ? `Na dziś: ${o.money(d.energy)}.` : 'Bez planu tego miesiąca.', alarms ? `Ostrzeżenia: ${alarms}.` : 'Bez ostrzeżeń.'].join(' ')
    })
  }
  // The evening report (F13): not when the day is done; put off – again from its time, under a new key. After midnight
  // (D142) it is the day before's – up to `LATE_EVENING_UNTIL`, under that day's key.
  const ev = o.evening
  const evAt = eveningAt(o.prefs.eveningTime, o.quietHours)
  const evDay = eveningDay(today, o.time, evAt)
  const evening: Notice | null =
    p.evening && eveningDue(o.time, evAt) && !ev?.done && (!ev?.snooze || o.time >= ev.snooze.until)
      ? { key: eveningKey(evDay, ev?.snooze ?? null), tag: 'evening', title: 'Wieczorne dopisanie', body: EVENING_TEXT, target: eveningTag(evDay) }
      : null
  // The briefing first (AP-16, RY sp. 4): not shown yet today and not due now – the others wait for it (to its hour, at
  // most noon; to `BRIEFING_HOLD_UNTIL` when it waits for the window's opening). The evening of the day before (D142) is
  // no notice of today: it never waits for today's briefing.
  const hold = at ? (at < BRIEFING_HOLD_MAX ? at : BRIEFING_HOLD_MAX) : BRIEFING_HOLD_UNTIL
  if (p.briefing && !briefingDue && !o.briefingShown && o.time < hold) return evening && lateEvening(evAt) ? [evening] : []
  if (evening) out.push(evening)
  // An overrun is an overrun (its own switch), never „little left”.
  if (d) {
    if (d.left < 0) {
      if (p.overrun) out.push({ key: `overrun:daily:${today}`, tag: 'overrun', alarm: true, title: 'Przydział dnia przekroczony', body: `Ponad przydział o ${o.money(-d.left)} – kolejne dni dostaną mniej.` })
    } else if (p.low && d.allowance > 0 && d.energy < d.allowance * 0.2)
      // Low because the month's energy is (AP-13, T371): its reason beside.
      out.push({ key: `low:daily:${today}`, tag: 'low', title: 'Budżet na dziś na wyczerpaniu', body: `Zostało ${o.money(d.energy)} z ${o.money(d.allowance)}${d.cap ? ` – ${CAP_REASON[d.cap.why]}` : ''}.` })
  }
  for (const e of f.envelopes) {
    const name = o.label(e.categoryId)
    // The engine's and the game's rule (N102): a limit of 0 too.
    const overrun = envelopeOverrun(e, o.seriousPct ?? SERIOUS_ENVELOPE_PCT)
    if (overrun.over) {
      // A daily envelope gently – its overrun is no alarm, the daily pool decides (D16).
      if (p.overrun)
        out.push(
          e.kind === 'daily'
            ? { key: `overrun:${e.categoryId}:${f.month}`, tag: 'overrun', title: `Koperta ${name} ponad podział`, body: `Wydane ${o.money(e.spent)} z ${o.money(e.limit)} – liczy się pula dzienna (na dziś).` }
            : {
                key: `overrun:${e.categoryId}:${f.month}`,
                tag: 'overrun',
                alarm: true,
                title: `Koperta ${name} przekroczona`,
                body: `Wydane ${o.money(e.spent)} z ${o.money(e.limit)}${overrun.serious ? ' – ponad próg alertu' : ''}.`
              }
        )
    } else if (p.low && e.limit > 0 && e.spent > e.limit * 0.8)
      out.push({ key: `low:${e.categoryId}:${f.month}`, tag: 'low', title: `Koperta ${name} ponad 80%`, body: `Zostało ${o.money(e.limit - e.spent)} z ${o.money(e.limit)}.` })
  }
  // The briefing's asteroid keys: one within 14 days, one within 3 days of the payment.
  for (const i of items) {
    if (i.kind === 'asteroid' && p.asteroid) out.push({ key: i.key, tag: 'asteroid', title: 'Opłata okresowa wkrótce', body: i.text })
    // A fixed fee overdue (F1): once per due, its own switch.
    if (i.kind === 'cargo' && p.cargo) out.push({ key: i.key, tag: 'cargo', title: 'Stała opłata niezapłacona', body: i.text })
    // A new file of mBank (F14): its click opens it in Import – the watching has its own switch.
    if (i.kind === 'import' && i.key.startsWith('bankfile:')) out.push({ key: i.key, tag: 'import', title: 'Nowy plik z mBanku', body: i.note ? `${i.text} · ${i.note}` : i.text, target: `bankfile:${i.key.split(':')[1]}` })
    else if (i.kind === 'import' && p.importOverdue) out.push({ key: i.key, tag: 'import', title: 'Zaległy import z mBanku', body: i.text })
    // An overdue installment (once per installment), PIT-38 14 and 3 days before 30 April (D72).
    if (i.kind === 'loan' && p.loans) out.push({ key: i.key, tag: 'radar', title: 'Rata pożyczki po terminie', body: i.text })
    if (i.kind === 'pit38' && p.pit38) out.push({ key: i.key, tag: 'radar', title: 'PIT-38 w Nadchodzących', body: i.text })
    // A household member's purchases still owed after 30 days (D80 e), once per member and oldest purchase.
    if (i.kind === 'house' && p.house) out.push({ key: i.key, tag: 'radar', title: 'Rozliczenie z domownikiem', body: i.text })
    // A planned operation's reminders and a late one, a container's end (F16); an account short before a payment (F26).
    if (i.kind === 'plan' && p.plans) out.push({ key: i.key, tag: 'radar', title: i.text.startsWith('Termin') ? 'Termin w Nadchodzących' : 'Pozycja planowana w Nadchodzących', body: i.text })
    if (i.kind === 'end' && p.plans) out.push({ key: i.key, tag: 'radar', title: 'Koniec stałej opłaty', body: i.text })
    if (i.kind === 'account' && p.accounts) out.push({ key: i.key, tag: 'radar', alarm: true, title: 'Za mało na koncie przed płatnością', body: i.text })
    // An unknown signal (F31) – its operation; a return late (F34) – once per its day.
    if (i.kind === 'anomaly' && p.anomalies) out.push({ key: i.key, tag: 'operations', title: 'Nietypowa operacja', body: i.text, target: i.key })
    if (i.kind === 'return' && p.returns) out.push({ key: i.key, tag: 'operations', title: 'Zwrot nie dotarł', body: i.text, target: `return:${i.key.split(':')[1]}` })
    // The cargo hold's watch (F9, F23): a new price, a container gone quiet, a fee new in the history – each once.
    if (p.cargoWatch && (i.kind === 'price' || i.kind === 'dead' || i.kind === 'recurring'))
      out.push({ key: i.key, tag: 'cargo', title: i.kind === 'price' ? (i.text.startsWith('Stała opłata wyższa') ? 'Stała opłata wyższa niż zapisana' : 'Stała opłata niższa niż zapisana') : i.kind === 'dead' ? 'Stała opłata bez płatności' : 'Nowa opłata w historii', body: i.text })
  }
  // The debriefing of the month just closed: from the 1st, at the first look until the loot's deadline (the 7th).
  if (p.debriefing && dayOfMonth(today) <= 7 && f.start && monthOf(f.start) < f.month)
    out.push({ key: `debriefing:${f.month}`, tag: 'debriefing', title: 'Podsumowanie miesiąca', body: 'Miesiąc zamknięty – wynik wobec planu i podział nadwyżki (Plan miesiąca).' })
  // The year's review (spec „Rytuały”: in January – AP-24, RY.25): once, for the year just closed, when the budget ran in it.
  const year = Number(today.slice(0, 4)) - 1
  if (p.yearReview && today.slice(5, 7) === '01' && f.start && f.start <= `${year}-12-31`)
    out.push({ key: `year:${year}`, tag: 'year', title: 'Przegląd roczny', body: `Rok ${year} zamknięty – koszty, przychody, bilans miesiąca, cele roku (Raporty → Przegląd roczny).` })
  // Sunday from 18:00, once: the week's costs, and the balances when one is due – each account on its own (B28). Under the
  // key of the former „Raport tygodnia”: a computer updated on Sunday evening does not say it twice.
  if (p.week && o.week && weekdayOf(today) === 7 && o.time >= WATCH_TIME) {
    const check = o.confirmations ? o.confirmations.some((a) => balanceDue(a.last, today)) : balanceDue(o.lastConfirmation, today)
    out.push({ key: `watch:${today}`, tag: check ? 'balances' : 'reports', title: 'Podsumowanie tygodnia', body: weekText(o.week(), o.label, o.money, check) })
  }
  // A new payout in ICTTJ (spec: at once): each entry once, still to dock.
  if (p.ictj)
    for (const d of o.deliveries ?? []) {
      const e = d.entry
      if (!e || (d.state !== 'pending' && d.state !== 'waiting')) continue
      out.push(
        e.kind === 'withdrawal'
          ? { key: `ictj:${e.id}`, tag: 'dock', target: `dock:${d.key}`, title: 'Nowa wypłata w ICTTJ do podziału', body: `${o.money(e.amount)} · pula ${ICTJ_POOL_LABEL[e.pool]} · ${dm(e.date)}` }
          : {
              key: `ictj:${e.id}`,
              tag: 'dock',
              target: `dock:${d.key}`,
              title: 'Dopłata do konta maklerskiego w ICTTJ',
              // The pool „Podatek” comes back from the reserve – no firewall there (T65, N43); the firewall's word only when
              // the engine counts it against the order (DO sp. 6, T438).
              body:
                e.pool === 'tax'
                  ? `${o.money(e.amount)} z puli Podatek – wraca z rezerwy na PIT-38; potwierdź w Financial Intel.`
                  : againstFirewall(f.alarms, d)
                    ? `${o.money(e.amount)} – dopłata wbrew regule firewall; potwierdź w Financial Intel.`
                    : `${o.money(e.amount)} – potwierdź w Financial Intel.`
            }
      )
    }
  return out
}

/** This many notices at once come as one (AP-16, US sp. 1): at the start there were 10 of them. */
export const BUNDLE_FROM = 3

/**
 * The notices due at once, as shown (AP-16): the briefing first; from `BUNDLE_FROM` of them one notification – the
 * briefing with the others named in its body, or „Powiadomienia (N)” – its click leads to the bridge, an alarm's sound
 * if any of them has one. Each key stays its own (remembered once – never shown again apart).
 */
export function bundleNotices(fresh: readonly Notice[]): Notice[] {
  const ordered = [...fresh].sort((a, b) => Number(b.tag === 'briefing') - Number(a.tag === 'briefing'))
  if (ordered.length < BUNDLE_FROM) return ordered
  const head = ordered[0]!.tag === 'briefing' ? ordered[0]! : null
  const others = head ? ordered.slice(1) : ordered
  // The same title once, with its count: „Nowa wypłata w ICTTJ do zadokowania (5)”.
  const titles = new Map<string, number>()
  for (const n of others) titles.set(n.title, (titles.get(n.title) ?? 0) + 1)
  const named = [...titles].map(([t, n]) => (n > 1 ? `${t} (${n})` : t)).join(', ')
  const alarm = ordered.some((n) => n.alarm)
  const more = `${others.length} ${plural(others.length, 'inne powiadomienie', 'inne powiadomienia', 'innych powiadomień')}`
  return [
    head
      ? { key: head.key, tag: 'briefing', title: head.title, body: `${head.body} Do tego ${more}: ${named} – Pulpit.`, ...(alarm ? { alarm } : {}) }
      : { key: 'bundle', tag: 'briefing', title: `Powiadomienia (${others.length})`, body: `${named} – Pulpit.`, ...(alarm ? { alarm } : {}) }
  ]
}

/** The window untouched this long across the quiet hours' end: left for the night, not worked in through it (T411). */
export const MORNING_IDLE_MS = 30 * 60_000

/**
 * A touch of the window is the morning's opening (AF-67, T56): its touch before was before today's quiet hours ended
 * (yesterday's, before their end today) and at least `MORNING_IDLE_MS` ago – the window left on screen through the night
 * goes to the bridge; the user working through the quiet hours' end stays where they are (T411). Without quiet hours –
 * never. `now.ms` – the moment of the touch (epoch ms).
 */
export function morningTouch(prevTouch: number, now: { date: string; time: string; ms: number }, quiet: { from: string; to: string }): boolean {
  if (quiet.from === quiet.to || now.ms - prevTouch < MORNING_IDLE_MS) return false
  const day = now.time >= quiet.to ? now.date : addDays(now.date, -1)
  return prevTouch < DateTime.fromISO(`${day}T${quiet.to}`, { zone: WARSAW }).toMillis()
}
