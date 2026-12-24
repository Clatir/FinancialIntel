import { useEffect, useMemo, useState } from 'react'
import { layersEffect, type LayersLine } from '@shared/calc/effect'
import { countLabel, salariesText } from '@shared/format'
import { HIDE_IDLE_CHOICES, SOUND_KINDS, SOUND_LABEL, ZOOM_MAX, ZOOM_MIN, shortcutLabel } from '@shared/machine'
import { THEME_PREFS, THEME_PREF_LABEL } from '@shared/theme'
import { briefingAt, eveningAt } from '@shared/notify'
import { BRIEFING_FROM } from '@shared/notifyPlan'
import type { LayersSettings, Orders } from '@shared/schema'
import { api } from '../../lib/api'
import { playSound } from '../../lib/sounds'
import { usePolishVoice } from '../../lib/voice'
import { updateSettings, useData, useFolderLocked } from '../../store/data'
import { fleetNow, fleetWithLayers, useFleet } from '../../store/fleet'
import { setMachinePrefs, useMachine } from '../../store/machine'
import { AmountField, plnText, TimeField } from '../../components/fields'
import { ShortcutField } from '../../components/ShortcutField'
import { cx, Field, NumberField, Panel, Segmented, Toggle } from '../../components/ui'
import { navigate, toast, UNDO_MIN_MS } from '../../store/ui'
import { ImportRemindDays } from './ImportRemind'
import { MachineOnly } from './MachineOnly'
import { NOTIFY_GROUPS, NOTIFY_KEYS, notifyCount, notifyRestore, notifySetAll, type NotifyKey } from './notifyGroups'

type LayersPatch = Partial<Pick<LayersSettings, 'shieldSalaries' | 'hullMonths' | 'assumedCosts'>>

/** The preview counts a typed target once it stays this long (the whole history runs again – never on each key). */
const PREVIEW_SETTLE_MS = 300

/** „Bufor płynności 13 000,00 → 6 500,00 zł” – a line of the layers' effect (the hidden amounts mask it). */
const effectText = (l: LayersLine) => `${l.label} ${l.before == null ? '—' : plnText(l.before)} → ${l.after == null ? '—' : `${plnText(l.after)} zł`}`

/**
 * Ustawienia → Rezerwy i limity (fi.json – the same on every computer; B3, T731): the layers' targets, and the orders as
 * „Limity i ostrzeżenia”. The game's own thresholds (promotion, demotion, mission) are gone with the game (T730).
 */
export function LayersTab() {
  const fi = useData((s) => s.fi)
  const readOnly = useFolderLocked()
  // The targets typed and not saved yet (AP-17, MO sp. 4): what they would do, before leaving the field.
  const [draft, setDraft] = useState<{ shieldSalaries?: number | null; hullMonths?: number | null }>({})
  if (!fi) return null
  const { layers, orders } = fi.settings
  /**
   * A change of the layers' targets (AP-17): the whole history counts again with them – what it did, with „Cofnij”
   * (the targets before).
   */
  const setLayers = (p: LayersPatch) => {
    const before = fleetNow()
    const after = before?.started ? fleetWithLayers(p) : null
    const was: LayersPatch = {}
    if ('shieldSalaries' in p) was.shieldSalaries = layers.shieldSalaries
    if ('hullMonths' in p) was.hullMonths = layers.hullMonths
    if ('assumedCosts' in p) was.assumedCosts = layers.assumedCosts
    updateSettings((f) => ({ ...f, settings: { ...f.settings, layers: { ...f.settings.layers, ...p } } }))
    const lines = before && after ? layersEffect(before, after).filter((l) => !l.label.startsWith('Cel ')) : []
    if (lines.length)
      toast(`Cele warstw budżetu zmienione: ${lines.map(effectText).join(', ')}.`, 'info', 10000, {
        label: 'Cofnij',
        run: () => updateSettings((f) => ({ ...f, settings: { ...f.settings, layers: { ...f.settings.layers, ...was } } }))
      })
  }
  return (
    <fieldset disabled={readOnly} className="flex flex-col gap-3">
      <Panel title="Warstwy budżetu">
        <div className="flex flex-col gap-2 text-[12px]">
          <Field label="Bufor płynności – cel" labelWidth={200} hint="Pieniądze na pensję od siebie na kolejne miesiące: tyle pensji.">
            <NumberField
              className="w-[80px]"
              value={layers.shieldSalaries}
              decimals={0}
              step={1}
              commitOnBlur
              isValid={(v) => v != null && v >= 1 && v <= 24 && v >= orders.minShieldSalaries}
              onChange={(v) => v != null && setLayers({ shieldSalaries: v })}
              onReject={(v) => toast(v != null && v >= 1 && v < orders.minShieldSalaries ? `Cel bufora nie może być mniejszy niż minimalny bufor (${salariesText(orders.minShieldSalaries)}) – najpierw zmniejsz minimum.` : 'Cel bufora to od 1 do 24 pensji – zostaje poprzedni.', 'error', 6000)}
              onDraft={(v) => setDraft((d) => ({ ...d, shieldSalaries: v }))}
              aria-label="Bufor płynności w pensjach"
              data-testid="layers-shields"
            />
          </Field>
          <Field label="Fundusz awaryjny – cel" labelWidth={200} hint="Na nieprzewidziane: tyle miesięcy średnich kosztów netto.">
            <NumberField
              className="w-[80px]"
              value={layers.hullMonths}
              decimals={0}
              step={1}
              commitOnBlur
              range={[1, 36]}
              isValid={(v) => v != null && v >= 1 && v <= 36}
              onChange={(v) => v != null && setLayers({ hullMonths: v })}
              onDraft={(v) => setDraft((d) => ({ ...d, hullMonths: v }))}
              aria-label="Fundusz awaryjny w miesiącach"
              data-testid="layers-hull"
            />
          </Field>
          <Field label="Przyjęte średnie koszty" labelWidth={200} hint="Dopóki historia ma mniej niż 3 pełne miesiące (puste albo 0 zł = tylko z historii).">
            <AmountField className="w-[120px]" value={layers.assumedCosts} allowEmpty onChange={(assumedCosts) => setLayers({ assumedCosts })} aria-label="Przyjęte koszty" data-testid="layers-assumed-costs" />
          </Field>
          <LayersPreview shieldSalaries={draft.shieldSalaries ?? layers.shieldSalaries} hullMonths={draft.hullMonths ?? layers.hullMonths} saved={layers} />
        </div>
      </Panel>
      {/* The orders as limits and warnings (D113, T731): their warnings come from the budget (the briefing, the
          notifications, the quiet hours' question) – never from the game, which is gone. */}
      <Panel title="Limity i ostrzeżenia" testId="settings-limits">
        <OrdersFields labelWidth={200} />
      </Panel>
    </fieldset>
  )
}

/**
 * A preview of the layers' targets typed and not saved yet (AP-17, MO sp. 4): the shields, the hull, the goals and
 * „wolne do decyzji” now against the state with them – the history counts again from the budget's start.
 */
function LayersPreview({ shieldSalaries, hullMonths, saved }: { shieldSalaries: number; hullMonths: number; saved: LayersSettings }) {
  const fleet = useFleet()
  // The targets typed, once they stay (`PREVIEW_SETTLE_MS`): the engine runs on a value, not on each key.
  const [settled, setSettled] = useState({ shieldSalaries, hullMonths })
  useEffect(() => {
    const t = setTimeout(() => setSettled({ shieldSalaries, hullMonths }), PREVIEW_SETTLE_MS)
    return () => clearTimeout(t)
  }, [shieldSalaries, hullMonths])
  // The targets typed and not counted yet: the box stays from the first key on (przegląd 2–3 N3 – never out and back) and
  // says „liczę…”, the numbers of the targets settled last dimmed below it – never shown as the change's; the targets
  // typed as saved (the field left, a value it refuses, the saved one typed again) – none.
  const pending = settled.shieldSalaries !== shieldSalaries || settled.hullMonths !== hullMonths
  const typedSaved = shieldSalaries === saved.shieldSalaries && hullMonths === saved.hullMonths
  const settledSaved = settled.shieldSalaries === saved.shieldSalaries && settled.hullMonths === saved.hullMonths
  // `fleet` – the records (or the day) changed under the preview: counted again (one run per targets – `fleetWithLayers`).
  const after = useMemo(
    () => (!typedSaved && !settledSaved && fleet?.started ? fleetWithLayers({ shieldSalaries: settled.shieldSalaries, hullMonths: settled.hullMonths }) : null),
    [typedSaved, settledSaved, fleet, settled.shieldSalaries, settled.hullMonths]
  )
  if (!fleet?.started || typedSaved) return null
  const lines = after ? layersEffect(fleet, after) : null
  return (
    <div className="flex flex-col border-l-2 border-accent pl-2 text-[12px]" data-testid="layers-preview" data-pending={pending ? 'yes' : undefined}>
      <span className="text-muted" data-testid="layers-preview-head">
        {pending ? 'Po zmianie – liczę…' : 'Po zmianie (zapisze się po wyjściu z pola – cała historia policzy się od startu z nowymi celami):'}
      </span>
      {lines && (
        <div className={cx('flex flex-col', pending && 'opacity-50')}>
          {!lines.length ? (
            <span className="text-dim">bez zmian w warstwach</span>
          ) : (
            lines.map((l) => (
              <div key={l.label} className="flex items-baseline gap-2" data-testid="layers-preview-line">
                <span className="min-w-0 flex-1 text-muted">{l.label}</span>
                <span className="num">{l.before == null ? '—' : `${plnText(l.before)} zł`}</span>
                <span className="text-dim">→</span>
                <span className="num text-fg-strong">{l.after == null ? '—' : `${plnText(l.after)} zł`}</span>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  )
}

/**
 * The orders' fields (fi.json) as „Limity i ostrzeżenia” – only in Ustawienia → Rezerwy i limity (D84 C9, D99 pkt 7,
 * B3 – T731): the daily allowance (counted, said), the buffer's minimum, the fixed costs' limit, the quiet hours, the
 * question „plan czy impuls?”, the firewall and the envelope's alert. Disabled by the fieldset around them in a folder
 * only to read.
 */
export function OrdersFields({ labelWidth }: { labelWidth: number }) {
  const settings = useData((s) => s.fi?.settings ?? null)
  if (!settings) return null
  const { layers, orders } = settings
  const setOrders = (p: Partial<Orders>) => updateSettings((f) => ({ ...f, settings: { ...f.settings, orders: { ...f.settings.orders, ...p } } }))
  return (
    <div className="flex flex-col gap-2 text-[12px]">
      {/* What the daily allowance is (N29, AP-13 – T371, T392): counted by the budget, nothing to set – said here, where
          Dowództwo said it before. */}
      <Field label="Dzienny przydział" labelWidth={labelWidth}>
        <span className="text-[12px] text-muted" data-testid="orders-daily">
          Przydział dnia = koperty codzienne, które zostały, ÷ dni do końca miesiąca (z dziś). Na dziś = przydział − wydane dziś, ale nie więcej niż zostało budżetu
          miesiąca (przy pensji częściowej mniej, nawet 0,00 zł). Wydatki dnia ponad przydział – ostrzeżenie, kolejne dni dostaną mniej.
        </span>
      </Field>
      <Field
        label="Minimalny bufor (pensje)"
        labelWidth={labelWidth}
        hint={orders.minShieldSalaries > layers.shieldSalaries - 1 ? 'Minimum blisko celu bufora – po każdej pensji bufor może spaść poniżej minimum (alert, ocena dnia „trudny”).' : 'Bufor płynności poniżej tego minimum – alert.'}
      >
        <NumberField
          className="w-[80px]"
          value={orders.minShieldSalaries}
          decimals={1}
          step={0.5}
          commitOnBlur
          isValid={(v) => v != null && v >= 0 && v <= 24 && v <= layers.shieldSalaries}
          onChange={(v) => v != null && setOrders({ minShieldSalaries: v })}
          onReject={(v) => toast(v != null && v > layers.shieldSalaries ? `Minimalny bufor nie może przekraczać celu bufora (${salariesText(layers.shieldSalaries)}) – zostaje poprzedni.` : 'Minimalny bufor to od 0 do 24 pensji – zostaje poprzedni.', 'error', 6000)}
          aria-label="Minimalny bufor"
          data-testid="orders-min-shields"
        />
      </Field>
      <Field label="Limit stałych kosztów (% pensji)" labelWidth={labelWidth} hint="Stałe koszty ponad ten udział w pensji – ostrzeżenie.">
        <NumberField className="w-[80px]" value={orders.cargoLimitPct} decimals={0} step={5} commitOnBlur isValid={(v) => v != null && v >= 1 && v <= 100} onChange={(v) => v != null && setOrders({ cargoLimitPct: v })} aria-label="Limit stałych kosztów" data-testid="orders-cargo" />
      </Field>
      <Field label="Cisza nocna" labelWidth={labelWidth} hint="Zakup z wpisaną godziną w tym oknie wymaga potwierdzenia i krótkiego wpisu; w tym oknie nie ma też powiadomień.">
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-2">
            <TimeField className="w-[70px]" value={orders.quietHours.from} onChange={(from) => from && setOrders({ quietHours: { ...orders.quietHours, from } })} aria-label="Cisza od" data-testid="orders-quiet-from" />
            –
            <TimeField className="w-[70px]" value={orders.quietHours.to} onChange={(to) => to && setOrders({ quietHours: { ...orders.quietHours, to } })} aria-label="Cisza do" />
          </div>
          {/* US.9 (AP-23): the same hour twice is a window of no length – accepted, but said: no quiet hours at all. */}
          {orders.quietHours.from === orders.quietHours.to && (
            <span className="text-[12px] text-warn" role="status" data-testid="orders-quiet-off">
              „Od” i „do” to ta sama godzina – cisza nocna wyłączona: zakupy o każdej porze bez potwierdzenia i wpisu.
            </span>
          )}
        </div>
      </Field>
      <Field label="„Plan czy impuls?” od kwoty" labelWidth={labelWidth} hint="Od tej kwoty pyta zakup nietypowy: w nowym sklepie albo wyraźnie droższy niż zwykle w tym sklepie. 0 albo puste – bez pytania.">
        <AmountField className="w-[120px]" value={orders.impulseThreshold} onChange={(v) => setOrders({ impulseThreshold: v ?? 0 })} aria-label="Próg dziennika" data-testid="orders-impulse" />
      </Field>
      <EnvelopeAlertField labelWidth={labelWidth} />
      <Toggle checked={orders.firewall} onChange={(firewall) => setOrders({ firewall })} label="Firewall: dopłata do XTB tylko z „wolnego do decyzji”, gdy bufor płynności i fundusz awaryjny są pełne" data-testid="orders-firewall" />
      {/* DW.12 (AP-17): switched off, nothing checks a top-up – said here, on Pulpit and in the day's summary. */}
      {orders.firewall ? (
        <p className="text-[12px] text-muted">Dopłata do XTB, gdy bufor albo fundusz awaryjny nie są pełne – alert. Fundusz awaryjny od 99 % celu liczy się jako pełny – cel rośnie ze średnimi kosztami.</p>
      ) : (
        <p className="text-[12px] text-warn" data-testid="orders-firewall-off">
          Firewall wyłączony – dopłaty do XTB nie są sprawdzane: bez alertu, choćby bufor albo fundusz awaryjny nie były pełne.
        </p>
      )}
    </div>
  )
}

/** The envelope alert's limits (`settings.game.seriousEnvelopePct` – the record's field as it was, T730). */
const ALERT_PCT = { min: 0, max: 500 } as const

/** Why an envelope alert's threshold typed is refused – the previous one stays (AP-15 – never back without a word). */
export function envelopeAlertRefusal(v: number | null): string {
  if (v == null) return 'Alert koperty: pole nie może być puste – zostaje poprzednia wartość.'
  if (!Number.isInteger(v)) return 'Alert koperty: tylko liczby całkowite – zostaje poprzednia wartość.'
  return `Alert koperty: od ${ALERT_PCT.min} do ${ALERT_PCT.max} % – zostaje poprzednia wartość.`
}

const envelopeAlertOk = (v: number | null): v is number => v != null && Number.isInteger(v) && v >= ALERT_PCT.min && v <= ALERT_PCT.max

/**
 * An envelope's alert (N102, T730): a planned envelope over its limit is a warning, over this share above it – an alert
 * (the budget's red, the notification's „ponad próg alertu”). The one of the game's thresholds the budget reads – kept
 * where the game was, in `settings.game` (no field moved, no migration).
 */
function EnvelopeAlertField({ labelWidth }: { labelWidth: number }) {
  const pct = useData((s) => s.fi?.settings.game.seriousEnvelopePct ?? null)
  if (pct == null) return null
  const setPct = (seriousEnvelopePct: number) => updateSettings((f) => ({ ...f, settings: { ...f.settings, game: { ...f.settings.game, seriousEnvelopePct } } }))
  return (
    <Field label="Alert koperty od" labelWidth={labelWidth} hint="Koperta planowa ponad limit – ostrzeżenie; ponad limit o więcej niż ten próg – alert.">
      <div className="flex items-center gap-2">
        <NumberField
          className="w-[64px]"
          value={pct}
          decimals={0}
          step={1}
          commitOnBlur
          isValid={envelopeAlertOk}
          onChange={(v) => envelopeAlertOk(v) && setPct(v)}
          onReject={(v) => toast(envelopeAlertRefusal(v), 'error', 6000)}
          aria-label="Alert koperty od (% ponad limit)"
          data-testid="game-serious-pct"
        />
        <span className="text-muted">% ponad limit</span>
      </div>
    </Field>
  )
}

/** „Systemowy / Jasny / Ciemny” in the order of the choice. */
const THEME_OPTIONS = THEME_PREFS.map((value) => ({ value, label: THEME_PREF_LABEL[value] }))

/**
 * Ustawienia → Wygląd i prywatność (F30, F40, D114): the mode, the size of the windows and the higher contrast, the
 * hidden amounts by hand, after idleness and at the start – all of this computer (config.json), never of the folder.
 */
export function ViewTab() {
  const prefs = useMachine((s) => s.prefs)
  return (
    <>
      <Panel title="Tryb jasny i ciemny" actions={<MachineOnly />}>
        <div className="flex flex-col gap-2 text-[12px]">
          <Field label="Tryb" labelWidth={160} hint="Systemowy – jak w Windows, zmienia się razem z systemem. Wszystkie okna aplikacji na tym komputerze.">
            <Segmented value={prefs.theme} options={THEME_OPTIONS} onChange={(theme) => void setMachinePrefs({ theme })} aria-label="Tryb jasny i ciemny" data-testid="settings-theme" />
          </Field>
        </div>
      </Panel>
      <Panel title="Rozmiar i kontrast" actions={<MachineOnly />}>
        <div className="flex flex-col gap-2 text-[12px]">
          <Field label="Rozmiar interfejsu" labelWidth={160} hint="Wszystkie okna aplikacji na tym komputerze – także szybki wpis i panele odłączone. Ctrl+Plus / Ctrl+Minus zmienia rozmiar, Ctrl+Shift+0 wraca do 100 %.">
            <ZoomSlider />
          </Field>
          <Toggle
            checked={prefs.highContrast}
            onChange={(highContrast) => void setMachinePrefs({ highContrast })}
            label="Wyższy kontrast – jaśniejsze przygaszone napisy, najmniejsze napisy 12 px"
            data-testid="settings-contrast"
          />
        </div>
      </Panel>
      <Panel title="Prywatność kwot" actions={<MachineOnly />}>
        <div className="flex flex-col gap-2 text-[12px]">
          <Toggle checked={prefs.hideAmounts} onChange={(hideAmounts) => void setMachinePrefs({ hideAmounts })} label="Ukryj kwoty w oknach i w dymku zasobnika (Ctrl+$)" data-testid="settings-hide-amounts" />
          <Field label="Ukryj po bezczynności" labelWidth={160} hint="Bez ruchu myszy i klawiatury w systemie przez tyle minut albo po zablokowaniu ekranu kwoty chowają się same.">
            <select className="input w-[160px]" value={prefs.hideIdleMin} onChange={(e) => void setMachinePrefs({ hideIdleMin: Number(e.currentTarget.value) })} data-testid="settings-hide-idle">
              {/* A time set elsewhere (a hand-edited file, a later version) shown as it is, not as „nigdy”. */}
              {[...new Set<number>([...HIDE_IDLE_CHOICES, prefs.hideIdleMin])]
                .sort((a, b) => a - b)
                .map((m) => (
                  <option key={m} value={m}>
                    {m === 0 ? 'nigdy' : `po ${m} min`}
                  </option>
                ))}
            </select>
          </Field>
          <Toggle checked={prefs.hideOnStart} onChange={(hideOnStart) => void setMachinePrefs({ hideOnStart })} label="Startuj z ukrytymi kwotami (także przy starcie z Windows)" data-testid="settings-hide-start" />
          <p className="text-[12px] text-muted">
            To nie blokada: Ctrl+$ albo „Pokaż na 5 min” / „do końca sesji” na pasku u góry odsłania kwoty. Ukryte kwoty są też zamaskowane w dymku
            zasobnika, w powiadomieniach i w szybkim wpisie.
          </p>
        </div>
      </Panel>
    </>
  )
}

/** 90–150 % (F30): set on release – the window changes its size under the pointer. */
function ZoomSlider() {
  const zoom = useMachine((s) => Math.round(s.prefs.zoom * 100))
  const [draft, setDraft] = useState<number | null>(null)
  const commit = () => {
    if (draft == null) return
    setDraft(null)
    if (draft !== zoom) void setMachinePrefs({ zoom: draft / 100 })
  }
  const shown = draft ?? zoom
  return (
    <div className="flex items-center gap-2">
      <input
        type="range"
        min={Math.round(ZOOM_MIN * 100)}
        max={Math.round(ZOOM_MAX * 100)}
        step={10}
        value={shown}
        onChange={(e) => setDraft(Number(e.currentTarget.value))}
        onPointerUp={commit}
        onKeyUp={commit}
        onBlur={commit}
        aria-label="Rozmiar interfejsu"
        data-testid="settings-zoom"
      />
      <span className="num w-[44px] text-muted" data-testid="settings-zoom-value">
        {shown}%
      </span>
      <button className="btn" disabled={zoom === 100 && draft == null} onClick={() => void setMachinePrefs({ zoom: 1 })} data-testid="settings-zoom-reset">
        100 %
      </button>
    </div>
  )
}

/** The volume: moved freely, saved (config.json, every window) and heard once on letting go. */
function VolumeSlider() {
  const volume = useMachine((s) => Math.round(s.prefs.sounds.volume * 100))
  const [draft, setDraft] = useState<number | null>(null)
  const commit = () => {
    if (draft == null) return
    setDraft(null)
    if (draft === volume) return
    void setMachinePrefs({ sounds: { ...useMachine.getState().prefs.sounds, volume: draft / 100 } }).then(() => playSound('entry', true))
  }
  const shown = draft ?? volume
  return (
    <div className="flex items-center gap-2">
      <input
        type="range"
        min={0}
        max={100}
        value={shown}
        onChange={(e) => setDraft(Number(e.currentTarget.value))}
        onPointerUp={commit}
        onKeyUp={commit}
        onBlur={commit}
        aria-label="Głośność"
        data-testid="sounds-volume"
      />
      <span className="num w-[40px] text-muted">{shown}%</span>
    </div>
  )
}

/** Ustawienia → Zasobnik i start: the quick entry's global shortcut (config.json – this computer only). */
export function QuickEntryPanel() {
  const prefs = useMachine((s) => s.prefs)
  const [state, setState] = useState<{ accelerator: string; registered: boolean; replaced: string | null } | null>(null)
  useEffect(() => {
    let alive = true
    void api.quickShortcutState().then((s) => alive && setState(s), () => undefined)
    return () => {
      alive = false
    }
  }, [prefs.quickShortcut])
  return (
    <Panel title="Szybki wpis" actions={<MachineOnly />} testId="settings-quick-entry">
      <div className="flex flex-col gap-2 text-[12px]">
        <Field label="Skrót globalny" labelWidth={200} hint="Działa w całym systemie. Zmień, jeśli koliduje z platformą tradingową (kliknij i naciśnij nowy skrót; Backspace – bez skrótu).">
          <div className="flex items-center gap-2">
            <ShortcutField
              value={prefs.quickShortcut}
              onChange={(quickShortcut) => void setMachinePrefs({ quickShortcut }).then(() => api.quickShortcutState().then(setState, () => undefined))}
              data-testid="settings-shortcut"
            />
            {state && state.accelerator === prefs.quickShortcut && prefs.quickShortcut && (
              <span className={state.registered ? 'text-[12px] text-muted' : 'text-[12px] text-warn'} data-testid="settings-shortcut-state">
                {state.registered ? 'działa' : `zajęty przez inny program – wybierz inny niż ${shortcutLabel(prefs.quickShortcut)}`}
              </span>
            )}
            <button className="btn" onClick={() => void api.quickOpen()}>
              Otwórz szybki wpis
            </button>
          </div>
        </Field>
      </div>
    </Panel>
  )
}

/** Ustawienia → Powiadomienia i dźwięki (config.json – this computer only): the switches in groups (UX-45). */
export function NotifyTab() {
  const prefs = useMachine((s) => s.prefs)
  const n = prefs.notify
  const s = prefs.sounds
  // Without it the Pulpit hides „Odsłuchaj” (D106) – how to add one is said here (D149).
  const polishVoice = usePolishVoice()
  const quiet = useData((st) => st.fi?.settings.orders.quietHours)
  // The evening reminder's hour in the quiet hours (N104): it comes before them – said where it is set.
  const eveningShift = quiet && eveningAt(n.eveningTime, quiet) !== n.eveningTime ? eveningAt(n.eveningTime, quiet) : null
  // The briefing's hour in the quiet hours (D99 pkt 7): it comes at their end – said where it is set.
  const briefingShift = quiet && n.briefingTime && briefingAt(n.briefingTime, quiet) !== n.briefingTime ? briefingAt(n.briefingTime, quiet) : null
  const total = notifyCount(n)
  // A bulk change of the switches: with „Cofnij” (the switches of these keys as they were; a later change of another stays).
  const setAll = (keys: readonly NotifyKey[], on: boolean) => {
    const before = n
    const changed = keys.filter((k) => before[k] !== on)
    void setMachinePrefs({ notify: notifySetAll(before, keys, on) })
    if (!changed.length) return
    toast(`Powiadomienia ${on ? 'włączone' : 'wyłączone'}: ${countLabel(changed.length, 'przełącznik', 'przełączniki', 'przełączników')}.`, 'info', UNDO_MIN_MS, {
      label: 'Cofnij',
      run: () => void setMachinePrefs({ notify: notifyRestore(useMachine.getState().prefs.notify, before, changed) })
    })
  }
  return (
    <>
      <Panel
        title="Powiadomienia"
        actions={
          <span className="flex items-center gap-2">
            <MachineOnly />
            <span className="num text-[12px] text-muted" data-testid="notify-count" data-on={total.on} data-all={total.all}>
              włączone {total.on} z {total.all}
            </span>
            <button className="btn" disabled={total.on === total.all} onClick={() => setAll(NOTIFY_KEYS, true)} data-testid="notify-all-on">
              Włącz wszystkie
            </button>
            <button className="btn" disabled={total.on === 0} onClick={() => setAll(NOTIFY_KEYS, false)} data-testid="notify-all-off">
              Wyłącz wszystkie
            </button>
          </span>
        }
      >
        <div className="flex flex-col gap-1.5 text-[12px]">
          <p className="text-[12px] text-muted">Tylko na tym komputerze; działają w tle, gdy aplikacja jest w zasobniku. Nic w ciszy nocnej.</p>
          {quiet && (
            <p className="text-[12px] text-muted" data-testid="notify-quiet-hours">
              Cisza nocna:{' '}
              <span className="num">
                {quiet.from}–{quiet.to}
              </span>{' '}
              (wspólna dla budżetu).{' '}
              <button type="button" className="text-accent hover:underline" onClick={() => navigate({ page: 'settings', tab: 'layers' })} data-testid="notify-quiet-link">
                Zmień w Rezerwy i limity ›
              </button>
            </p>
          )}
          {NOTIFY_GROUPS.map((g) => {
            const keys = g.rows.map(([k]) => k)
            const c = notifyCount(n, keys)
            return (
              <div key={g.id} className="mt-1 flex flex-col gap-1.5" data-testid={`notify-group-${g.id}`}>
                <div className="flex items-center gap-2 border-b border-line/70 pb-0.5">
                  <span className="label">{g.label}</span>
                  <span className="num text-[12px] text-dim" data-testid={`notify-group-count-${g.id}`}>
                    {c.on} z {c.all}
                  </span>
                  <button type="button" className="ml-auto text-[12px] text-accent hover:underline" onClick={() => setAll(keys, c.on !== c.all)} data-testid={`notify-group-toggle-${g.id}`}>
                    {c.on === c.all ? 'wyłącz wszystkie' : 'włącz wszystkie'}
                  </button>
                </div>
                {g.rows.map(([key, label]) => (
                  <div key={key} className="flex items-center gap-3">
                    <Toggle checked={n[key]} onChange={(on) => void setMachinePrefs({ notify: { ...n, [key]: on } })} label={label} data-testid={`notify-${key}`} />
                    {/* When the briefing comes (D99 pkt 7, D84 C9): at the first opening (the default) or at its hour. */}
                    {key === 'briefing' && (
                      <select
                        className="input w-[260px]"
                        value={n.briefingTime ? 'time' : 'open'}
                        onChange={(e) => void setMachinePrefs({ notify: { ...n, briefingTime: e.currentTarget.value === 'time' ? BRIEFING_FROM : null } })}
                        aria-label="Kiedy poranne podsumowanie dnia"
                        data-testid="notify-briefing-when"
                      >
                        <option value="open">przy pierwszym otwarciu okna po ciszy nocnej</option>
                        <option value="time">o ustalonej godzinie</option>
                      </select>
                    )}
                    {key === 'briefing' && n.briefingTime && (
                      <TimeField className="w-[70px]" value={n.briefingTime} onChange={(briefingTime) => briefingTime && void setMachinePrefs({ notify: { ...n, briefingTime } })} aria-label="Godzina porannego podsumowania dnia" data-testid="notify-briefing-time" />
                    )}
                    {key === 'briefing' && briefingShift && quiet && (
                      <span className="text-[12px] text-warn" data-testid="notify-briefing-quiet">
                        w ciszy nocnej ({quiet.from}–{quiet.to}) – przyjdzie o {briefingShift}
                      </span>
                    )}
                    {key === 'evening' && (
                      <TimeField className="w-[70px]" value={n.eveningTime} onChange={(eveningTime) => eveningTime && void setMachinePrefs({ notify: { ...n, eveningTime } })} aria-label="Godzina wieczornego dopisania" data-testid="notify-evening-time" />
                    )}
                    {key === 'evening' && eveningShift && quiet && (
                      <span className="text-[12px] text-warn" data-testid="notify-evening-quiet">
                        w ciszy nocnej ({quiet.from}–{quiet.to}) – przyjdzie o {eveningShift}
                      </span>
                    )}
                    {key === 'importOverdue' && (
                      <span className="flex flex-wrap items-center gap-2 text-muted">
                        po <ImportRemindDays testId="notify-import-days" /> dniach bez importu (wspólne dla budżetu, także w „Do zrobienia”)
                      </span>
                    )}
                  </div>
                ))}
              </div>
            )
          })}
        </div>
      </Panel>
      <Panel title="Dźwięki" actions={<MachineOnly />}>
        <div className="flex flex-col gap-1.5 text-[12px]">
          <Toggle checked={s.enabled} onChange={(enabled) => void setMachinePrefs({ sounds: { ...s, enabled } })} label="Dźwięki zdarzeń (syntezowane w aplikacji)" data-testid="sounds-enabled" />
          <Field label="Głośność" labelWidth={120}>
            <VolumeSlider />
          </Field>
          {/* The promotion's fanfare is gone with the game (B3, T733): its switch stays in config.json, unshown. */}
          {SOUND_KINDS.filter((k) => k !== 'promotion').map((k) => (
            <div key={k} className="flex items-center gap-2">
              <Toggle checked={s.events[k]} onChange={(on) => void setMachinePrefs({ sounds: { ...s, events: { ...s.events, [k]: on } } })} label={SOUND_LABEL[k]} />
              <button className="btn btn-ghost px-1.5 text-[12px]" onClick={() => playSound(k, true)} title="Odsłuchaj">
                ▶
              </button>
            </div>
          ))}
          {polishVoice === false && (
            <p className="text-[12px] text-muted" data-testid="sounds-polish-voice">
              Odsłuch podsumowania dnia na Pulpicie pojawi się po dodaniu polskiego głosu: Ustawienia Windows → Czas i język → Mowa → Zarządzaj głosami.
            </p>
          )}
        </div>
      </Panel>
    </>
  )
}
