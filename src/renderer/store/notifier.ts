/**
 * The notifications of this computer (`shared/notify.ts`): checked every minute and when the window opens, each shown
 * once (remembered in localStorage), clicking leads to its screen. Only the main window runs it.
 */
import { openWatchReport, openYearReview } from '../features/reports/state'
import { mondayOf, warsawNow } from '@shared/calc/dates'
import { weekNumbers } from '@shared/calc/intel'
import { categoryIndex } from '@shared/calc/operations'
import { bundleNotices, dueNotices, eveningTagDay, heldKeys, morningTouch, noticeSent, type Notice } from '@shared/notify'
import { noNarrowing } from '@shared/operationsView'
import { confirmationsOf, importsOf } from '@shared/calc/briefing'
import { api } from '../lib/api'
import { playSound } from '../lib/sounds'
import { plnText } from '../components/fields'
import { listOf, useData } from './data'
import { fleetNow } from './fleet'
import { useMachine } from './machine'
import { navigate } from './ui'
import { useIctj } from './ictj'
import { usePresence } from './presence'
import { showFilter } from '../features/operations/state'
import { deliveriesNow, openDockingTag } from '../features/dock/state'
import { cargoDaysNow, cargoPlannedNow, cargoStatusesNow, cargoWatchNow } from '../features/cargo/status'
import { futureNow } from '../features/radar/future'
import { newBankFilesNow, openBankFile } from './bankFiles'
import { openSensor } from '../features/sensors/open'
import { anomaliesNow, returnsNow } from '../features/sensors/state'
import { eveningEntryDay, eveningNow, snoozeFromTray } from '../features/evening/state'
import { quickOpenOn, quickOpenOutside } from './quickHost'

const SENT_KEY = 'fi.notify.sent'

function sent(): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem(SENT_KEY) ?? '{}') as Record<string, string>
  } catch {
    return {}
  }
}

function remember(keys: string[], today: string): void {
  const all = sent()
  for (const k of keys) all[k] = today
  // Keys of the last 60 days are enough (the monthly ones once a month).
  const cut = new Date(Date.now() - 60 * 86_400_000).toISOString().slice(0, 10)
  for (const [k, d] of Object.entries(all)) if (d < cut) delete all[k]
  try {
    localStorage.setItem(SENT_KEY, JSON.stringify(all))
  } catch {
    /* storage unavailable: the notifications may repeat */
  }
}

/** The moment a notification's click led somewhere: the window shown for it keeps that screen (not the bridge). */
let clickedAt = 0
const CLICK_KEEPS_MS = 5000

/** Where a notification's click (the tray's „Raport wachty dnia” – 'today', the phone's address – 'quick') leads. */
export function openTag(tag: string): void {
  // „Przypomnij za 30 min” from the tray's menu (F13): done here, the window stays where it is.
  if (tag === 'evening:snooze') {
    const said = snoozeFromTray()
    // The window hidden: the answer as a notification (its toast is not seen).
    if (document.visibilityState !== 'visible') void api.notify({ title: 'Wieczorne dopisanie', body: said, tag: 'evening', silent: true })
    return
  }
  clickedAt = Date.now()
  // The quick entry over whatever is on screen (T2): the phone's address; the evening reminder – on the day of its evening.
  if (tag === 'quick') return quickOpenOutside(() => quickOpenOn(null))
  const evening = eveningTagDay(tag)
  if (evening || tag === 'evening') return quickOpenOutside(() => quickOpenOn(eveningEntryDay(evening), true))
  if (tag === 'today') {
    const today = warsawNow().date
    showFilter({ period: { kind: 'range', from: today, to: today }, ...noNarrowing() })
    navigate({ page: 'operations' })
  } else if (tag === 'asteroid' || tag === 'cargo') navigate({ page: 'cargo' })
  else if (tag.startsWith('bankfile:')) void openBankFile(tag.slice('bankfile:'.length))
  else if (tag.startsWith('anomaly:') || tag.startsWith('return:')) openSensor(tag)
  else if (tag === 'import') navigate({ page: 'import' })
  else if (tag === 'backups') navigate({ page: 'settings', tab: 'folder' })
  else if (tag === 'update') navigate({ page: 'settings', tab: 'updates' })
  else if (tag === 'debriefing' || tag === 'low' || tag === 'overrun') navigate({ page: 'month' })
  else if (tag === 'radar') navigate({ page: 'radar' })
  else if (tag === 'reports') openWatchReport()
  else if (tag === 'year') openYearReview()
  else {
    // Also 'balances' (D167, P4): Sunday's summary with balances to check – their lines in „Do zrobienia”.
    navigate({ page: 'bridge' })
    if (tag === 'dock' || tag.startsWith('dock:')) openDockingTag(tag)
  }
}

/** `toBridge`: the window shown from the tray or touched first after the quiet hours – the briefing's screen (T56, AF-67). */
function check(opened: boolean, toBridge = false): void {
  const s = useData.getState()
  if (!s.fi || s.phase !== 'ready') return
  const fleet = fleetNow()
  if (!fleet) return
  const fi = s.fi
  const cats = categoryIndex(fi.settings.categories)
  const containers = Object.values(s.records.containers).map((e) => e.record)
  const { time } = warsawNow()
  const prefs = useMachine.getState().prefs
  const already = sent()
  const notices = dueNotices({
    fleet,
    containers,
    ...importsOf(fi.settings),
    confirmations: confirmationsOf(fi.settings.accounts, listOf(s.records.balances)),
    label: (id) => containers.find((c) => c.id === id)?.name ?? cats.label(id),
    prefs: prefs.notify,
    quietHours: fi.settings.orders.quietHours,
    time,
    opened,
    // The hidden amounts (Ctrl+$) stay hidden in the notifications too.
    money: (g) => `${plnText(g)} zł`,
    deliveries: deliveriesNow(),
    ictjProblem: null,
    members: fi.settings.household.members,
    cargo: cargoStatusesNow(),
    payDays: cargoDaysNow(),
    planned: cargoPlannedNow(),
    // The buoys (F16) and the accounts ahead (F26).
    scheduled: futureNow().reminders,
    accounts: futureNow().accounts,
    // The cargo hold's watch (F9, F23); the new files of mBank (F14 – when they are looked for).
    watch: cargoWatchNow(),
    bankFiles: prefs.bankFiles ? newBankFilesNow() : [],
    // The sensors (F31, F34).
    anomalies: anomaliesNow(),
    returns: returnsNow(),
    evening: eveningNow(),
    week: () => weekNumbers(listOf(s.records.transactions), fi.settings.categories, mondayOf(fleet.today), fleet.incomeContext),
    seriousPct: fi.settings.game.seriousEnvelopePct,
    // The day's other notices wait for its briefing (AP-16, RY sp. 4).
    briefingShown: !!already[`briefing:${fleet.today}`]
  })
  const fresh: Notice[] = notices.filter((n) => !noticeSent(n.key, already))
  const keys = [...fresh.map((n) => n.key), ...heldKeys(notices, already, fleet.today)]
  if (keys.length) remember(keys, fleet.today)
  if (!fresh.length) return
  // Another computer in use, this one not (D86): the notices are that one's – kept here as shown, never twice. The
  // window opened or touched just now is in use whatever main said a moment ago.
  const elsewhere = (s.status?.otherMachines ?? []).some((m) => m.inUse)
  if (elsewhere && !opened && !usePresence.getState().inUse) return
  // The briefing first; several at once (the start: 10 of them – US sp. 1) as one notification (AP-16).
  const toasts = bundleNotices(fresh)
  // Silent toasts: the app's own sounds (switches and volume of this computer) are the only ones – the alarm's here.
  for (const n of toasts) void api.notify({ title: n.title, body: n.body, tag: n.target ?? n.tag, silent: true, key: n.key })
  if (fresh.some((n) => n.alarm)) playSound('alarm')
  // The window brought back from the tray – or touched first after the quiet hours (AF-67) – for the morning briefing: the
  // bridge (a fresh start opens there anyway), unless a notification's click brought it back to its own screen.
  if (toBridge && fresh.some((n) => n.tag === 'briefing') && Date.now() - clickedAt > CLICK_KEEPS_MS) navigate({ page: 'bridge' })
}

let started = false

export function initNotifier(): void {
  if (started) return
  started = true
  api.onNotificationClick(openTag)
  // The window shown (from the tray, at the start): the morning briefing's moment.
  let wasVisible = document.visibilityState === 'visible'
  document.addEventListener('visibilitychange', () => {
    const visible = document.visibilityState === 'visible'
    if (visible && !wasVisible) check(true, true)
    wasVisible = visible
  })
  // The window left on screen through the night (or started during the quiet hours) is never shown again: the first
  // touch of it after the quiet hours is the morning's opening.
  let touchedAt = 0
  const touched = () => {
    const now = Date.now()
    if (now - touchedAt < 30_000 || document.visibilityState !== 'visible') return
    // Its last touch before the quiet hours ended and long enough ago (or none since the start): the morning's first one –
    // never a touch of the user working through their end (T411).
    const quiet = useData.getState().fi?.settings.orders.quietHours
    const first = !!quiet && morningTouch(touchedAt, { ...warsawNow(new Date(now)), ms: now }, quiet)
    touchedAt = now
    check(true, first)
  }
  for (const ev of ['pointerdown', 'pointermove', 'keydown'] as const) window.addEventListener(ev, touched, { capture: true, passive: true })
  setInterval(() => check(false), 60_000)
  // A new payout in ICTTJ: at once (the folder's watcher), not at the next minute.
  useIctj.subscribe((st, prev) => {
    if (st.snap !== prev.snap) setTimeout(() => check(false), 500)
  })
  // After the folder loads: a first look (and the briefing when the window is on screen).
  const unsub = useData.subscribe((s) => {
    if (s.phase !== 'ready') return
    unsub()
    setTimeout(() => check(document.visibilityState === 'visible'), 1500)
  })
}
