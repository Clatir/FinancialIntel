/**
 * Wywiad (1.17.0, AP-44): the forecast for years beside the course for 12 months – three scenarios of the net worth at
 * each year's end (`calc/forecast.ts`, T485–T487): a chart, the table of the years, the goals' months, the shields' end
 * and the first lack; the scenarios' assumptions edited here and kept in fi.json (`settings.intel.forecast`, T488),
 * the years shown on this computer. A forecast, not a guarantee – its assumptions are said under it (T489).
 */
import { useContext, useMemo, useRef, useState, type PointerEvent } from 'react'
import type { CourseInput } from '@shared/calc/course'
import type { FleetState } from '@shared/calc/fleet'
import {
  assumptionsOf,
  FORECAST_DEFAULTS,
  FORECAST_SCENARIOS,
  forecastInputOf,
  forecasts,
  otherFieldsOf,
  sameAssumptions,
  unreadableScenarios,
  SCENARIO_LABEL,
  type Forecast,
  type ForecastAssumptions,
  type ForecastScenario
} from '@shared/calc/forecast'
import { FORECAST_MAX_AMOUNT, FORECAST_PCT_RANGE } from '@shared/schema'
import { countLabel, percentText, plMonth as mm, rangeText } from '@shared/format'
import { axisAmount } from '../../components/chart/axis'
import { ChartBubble, ChartDot, ChartGrid } from '../../components/chart/primitives'
import { bubbleSide, linePath, nearestIndex } from '../../components/chart/scale'
import { useChartSize } from '../../components/chart/useChartSize'
import { AMOUNT_MASK, AmountField, amountsHidden, plnText, signedPln } from '../../components/fields'
import { CompactContext, NumberField, Panel, Segmented, cx, usePanelFill } from '../../components/ui'
import { monthLabel } from '../../lib/format'
import { updateSettings, useData } from '../../store/data'
import { useRecordList } from '../../store/records'
import { useChartColors } from '../../store/theme'
import { toast } from '../../store/ui'
import { useCargoStatuses } from '../cargo/status'
import { FORECAST_BOX, forecastGeometry, forecastValues, SCENARIO_ORDER, type ForecastGeometry } from './forecastGeometry'

const zl = (g: number) => `${plnText(g)} zł`
/** A month of the forecast: this month – „teraz” (as the course). */
const eta = (m: string | null, now: string, none: string) => (m == null ? none : m === now ? 'teraz' : mm(m))
const signedPct = (v: number) => (v > 0 ? `+${percentText(v)}` : percentText(v))

/** The years shown (T488): a view's choice, kept on this computer (as the wealth's line). */
type Years = '3' | '5' | '10'
const YEARS: Array<{ value: Years; label: string }> = [
  { value: '3', label: '3 lata' },
  { value: '5', label: '5 lat' },
  { value: '10', label: '10 lat' }
]
const YEARS_KEY = 'fi.intel.forecastYears'
function readYears(): Years {
  try {
    const v = localStorage.getItem(YEARS_KEY)
    return v === '3' || v === '10' ? v : '5'
  } catch {
    return '5'
  }
}

/** The scenario as the file holds it now (raw – an unreadable one too). */
const scenarioNow = (s: ForecastScenario): unknown => useData.getState().fi?.settings.intel.forecast?.[s]

/** A scenario's content in the file (T488): `next` from what it holds now; undefined – none (its defaults). */
function writeScenario(s: ForecastScenario, next: (now: unknown) => unknown): boolean {
  return updateSettings((f) => {
    const forecast = { ...(f.settings.intel.forecast ?? {}) }
    const value = next(forecast[s])
    if (value === undefined) delete forecast[s]
    else forecast[s] = value
    return { ...f, settings: { ...f.settings, intel: { ...f.settings.intel, forecast } } }
  })
}

/** A scenario's assumptions saved (T488): the four over what it holds – a newer version's fields kept (R2 review). */
export function setForecastScenario(s: ForecastScenario, a: ForecastAssumptions): boolean {
  return writeScenario(s, (now) => ({ ...otherFieldsOf(now), ...a }))
}

/**
 * „domyślne” (AP-22, R2 review): the scenario back to its defaults – a newer version's fields stay (with the defaults
 * written out), without them the scenario goes; „Cofnij” brings back what it was, whole – only while it still is as
 * „domyślne” left it.
 */
function resetScenario(s: ForecastScenario): void {
  const before = scenarioNow(s)
  if (before === undefined) return
  const others = otherFieldsOf(before)
  const left = Object.keys(others).length ? { ...others, ...FORECAST_DEFAULTS[s] } : undefined
  if (!writeScenario(s, () => left)) return
  toast(`Scenariusz ${SCENARIO_LABEL[s]}: założenia domyślne.`, 'success', 8000, {
    label: 'Cofnij',
    run: () => {
      if (JSON.stringify(scenarioNow(s)) !== JSON.stringify(left)) toast(`Scenariusz ${SCENARIO_LABEL[s]} zmieniony od tego czasu – zostaje.`, 'info', 6000)
      else writeScenario(s, () => before)
    }
  })
}

/** The scenarios' assumptions in words – the note under the forecast (T489). */
function assumptionsText(a: Readonly<Record<ForecastScenario, ForecastAssumptions>>): string {
  return FORECAST_SCENARIOS.map(
    (s) =>
      `${SCENARIO_LABEL[s]} – wpływy z pracy ${signedPct(a[s].wages)}/rok, koszty ${signedPct(a[s].inflation)}/rok, wpływy z XTB ${a[s].deliveries ? `${zl(a[s].deliveries)}/rok` : 'bez wpływów z XTB'}, wydatki jednorazowe ${a[s].oneOff ? `${zl(a[s].oneOff)}/rok` : 'brak'}`
  ).join('; ')
}

export function ForecastPanel({ fleet, input }: { fleet: FleetState; input: CourseInput | null }) {
  const scheduled = useRecordList('scheduled')
  const transactions = useRecordList('transactions')
  const cargo = useCargoStatuses()
  const saved = useData((s) => s.fi?.settings.intel.forecast)
  const [years, setYearsState] = useState<Years>(readYears)
  const setYears = (v: Years) => {
    setYearsState(v)
    try {
      localStorage.setItem(YEARS_KEY, v)
    } catch {
      /* storage unavailable: the choice lives for the session */
    }
  }
  const fi = useMemo(() => (input ? forecastInputOf(fleet, input, { scheduled, transactions, cargo }) : null), [fleet, input, scheduled, transactions, cargo])
  const assumptions = useMemo(() => assumptionsOf(saved), [saved])
  // A scenario the file holds but cannot read (R2 review – AP-15): counted by its defaults, said here, kept in the file.
  const unreadable = useMemo(() => unreadableScenarios(saved), [saved])
  const results = useMemo(() => (fi ? forecasts(fi, assumptions, Number(years)) : []), [fi, assumptions, years])
  const edit = (s: ForecastScenario, patch: Partial<ForecastAssumptions>) => {
    const next = { ...assumptions[s], ...patch }
    if (!sameAssumptions(next, assumptions[s])) setForecastScenario(s, next)
  }
  const hidden = amountsHidden()
  const first = results[0]
  return (
    <Panel
      title="Prognoza wieloletnia"
      testId="intel-forecast"
      actions={first ? <Segmented size="sm" value={years} onChange={setYears} options={YEARS} aria-label="Lata prognozy" /> : undefined}
    >
      {!input || !first ? (
        <span className="text-[12px] text-muted">Prognoza policzy się po starcie budżetu.</span>
      ) : (
        <div className="flex flex-col gap-2 text-[12px]">
          <div className="flex flex-wrap items-baseline gap-x-6 gap-y-2">
            <div className="flex flex-col">
              <span className="label">Rezerwy netto teraz</span>
              <span className="num text-[20px] font-semibold text-fg-strong" data-testid="intel-forecast-now">
                {zl(first.now)}
              </span>
            </div>
            {[...results].sort((a, b) => SCENARIO_ORDER.indexOf(a.scenario) - SCENARIO_ORDER.indexOf(b.scenario)).map((f) => (
              <div key={f.scenario} className="flex flex-col">
                <span className="label">{f.scenario === 'base' ? `Za ${countLabel(f.years.length, 'rok', 'lata', 'lat')}, ${SCENARIO_LABEL.base}` : SCENARIO_LABEL[f.scenario]}</span>
                <span className={cx('num text-[14px] font-semibold', f.scenario === 'base' ? 'text-fg-strong' : 'text-fg', f.years.at(-1)!.net < 0 && !hidden && 'text-down')} data-testid="intel-forecast-end" data-scenario={f.scenario}>
                  {zl(f.years.at(-1)!.net)}
                </span>
              </div>
            ))}
          </div>
          <ForecastChart results={results} />
          <table className="w-full text-[12px]" data-testid="intel-forecast-years">
            <thead>
              <tr className="text-dim">
                <th className="py-0.5 text-left font-normal">Rezerwy netto</th>
                {results.map((f) => (
                  <th key={f.scenario} className="text-right font-normal">
                    {SCENARIO_LABEL[f.scenario]}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {first.years.map((y, i) => (
                <tr key={y.year} className="border-t border-line/50" data-testid="intel-forecast-year" data-year={y.year} data-month={y.month}>
                  <td className="py-0.5 text-muted">
                    za {countLabel(y.year, 'rok', 'lata', 'lat')} <span className="num text-dim">· {mm(y.month)}</span>
                  </td>
                  {results.map((f) => {
                    const x = f.years[i]!
                    const tip = [
                      `Na kontach ${zl(x.money)} (bufor ${zl(x.shields)}, fundusz ${zl(x.hull)}, cele ${zl(x.goals)})`,
                      `należności ${zl(x.receivables)}`,
                      `dług ${zl(x.debt)}`,
                      ...(x.short ? [`brakuje w roku ${zl(x.short)}`] : []),
                      `wpływy roku ${zl(x.income)}`,
                      x.costs == null ? 'koszty – pensja planu' : `koszty roku ${zl(x.costs)}`,
                      ...(x.oneOff ? [`wydatki jednorazowe ${zl(x.oneOff)}`] : []),
                      `zasięg ${x.range == null ? '—' : rangeText(x.range)}`
                    ]
                    return (
                      <td
                        key={f.scenario}
                        className={cx('num text-right', f.scenario === 'base' && 'text-fg-strong', x.net < 0 && !hidden && 'text-down', x.short > 0 && 'underline decoration-warn decoration-dotted')}
                        title={tip.join(' · ')}
                        data-testid="intel-forecast-net"
                        data-scenario={f.scenario}
                        data-short={x.short || undefined}
                      >
                        {plnText(x.net)}
                      </td>
                    )
                  })}
                </tr>
              ))}
              {input.goals
                .filter((g) => g.target > 0)
                .map((g) => (
                  <Row
                    key={g.id}
                    label={`Cel: ${g.name}`}
                    values={results.map((f) => eta(f.goalEta[g.id] ?? null, input.month, 'poza prognozą'))}
                    late={results.map((f) => (f.goalEta[g.id] ?? null) == null || (!!g.deadline && f.goalEta[g.id]! > g.deadline))}
                    testId="intel-forecast-goal"
                  />
                ))}
              <Row
                label="Bufor do zera"
                title="Pierwszy miesiąc, w którym bufor spada do zera – resztę pensji i kosztów płaci fundusz albo brakuje"
                values={results.map((f) => eta(f.shieldsEmpty, input.month, 'nie'))}
                late={results.map((f) => f.shieldsEmpty != null)}
                testId="intel-forecast-shields-empty"
              />
              <Row
                label="Brakuje na koszty od"
                title="Pierwszy miesiąc, w którym bufor, fundusz i wpływy nie pokrywają kosztów i płatności – brak odejmuje się od rezerw netto"
                values={results.map((f) => eta(f.shortFrom, input.month, 'nie'))}
                late={results.map((f) => f.shortFrom != null)}
                testId="intel-forecast-short"
              />
              <Row label="Zasięg na koniec" values={results.map((f) => (f.years.at(-1)!.range == null ? '—' : rangeText(f.years.at(-1)!.range!)))} />
            </tbody>
          </table>
          <AssumptionsTable assumptions={assumptions} unreadable={unreadable} edit={edit} />
          {unreadable.length > 0 && (
            <span className="text-[12px] text-warn" data-testid="intel-forecast-unreadable">
              {unreadable.length > 1 ? 'Scenariusze' : 'Scenariusz'} {unreadable.map((s) => SCENARIO_LABEL[s]).join(', ')}: zapis w folderze danych nieczytelny (np. po ręcznej
              zmianie fi.json) – prognoza liczy {unreadable.length > 1 ? 'je' : 'go'} z założeniami domyślnymi. Zapis zostaje w pliku; zmiana pola albo „domyślne” go zastąpi.
            </span>
          )}
          <span className="text-[12px] text-dim" data-testid="intel-forecast-note">
            Prognoza – nie gwarancja. Założenia: {assumptionsText(assumptions)}. Rok 1 to prognoza na 12 miesięcy bez wypłat z XTB (wpływy z pracy – mediana z 12 miesięcy) z
            wpływami z XTB ze scenariusza; od roku 2 wpływy z pracy rosną o wzrost, koszty i pensja planu – o inflację, wydatki jednorazowe w ostatnim miesiącu roku z bufora (w cenach
            dziś), pozycje planowane w swoich miesiącach (roczne co roku; roczny wydatek zapłacony w 12 miesiącach średniej kosztów już w niej jest), pożyczki według harmonogramu (raty pożyczek wziętych w swoich miesiącach, średnie koszty bez nich). Wpływy z XTB to tylko Twoje założenie – prognoza nie czyta wyników tradingu.
            Rezerwy netto: pieniądze na kontach + należności − dług − braki (rezerwa podatkowa poza nią – PIT-38 w ciągu roku); bez IKE, IKZE, PPK i inwestycji.
          </span>
        </div>
      )}
    </Panel>
  )
}

function Row({ label, values, late, title, testId }: { label: string; values: string[]; late?: boolean[]; title?: string; testId?: string }) {
  return (
    <tr className="border-t border-line/50" data-testid={testId}>
      <td className="py-0.5 text-muted" title={title}>
        {label}
      </td>
      {values.map((v, i) => (
        <td key={i} className={cx('num text-right', late?.[i] ? 'text-warn' : 'text-fg-strong')}>
          {v}
        </td>
      ))}
    </tr>
  )
}

/** The scenarios' assumptions, each saved on leaving its field (T488); „domyślne” under a scenario changed. */
function AssumptionsTable({
  assumptions,
  unreadable,
  edit
}: {
  assumptions: Readonly<Record<ForecastScenario, ForecastAssumptions>>
  unreadable: readonly ForecastScenario[]
  edit: (s: ForecastScenario, patch: Partial<ForecastAssumptions>) => void
}) {
  // „domyślne” under a scenario changed – or saved unreadable (R2 review).
  const resettable = (s: ForecastScenario) => unreadable.includes(s) || !sameAssumptions(assumptions[s], FORECAST_DEFAULTS[s])
  const pct = (field: 'wages' | 'inflation', what: string) =>
    FORECAST_SCENARIOS.map((s) => (
      <td key={s} className="py-[2px] pl-2">
        <div className="flex items-center justify-end gap-1">
          <NumberField
            className="w-[64px]"
            value={assumptions[s][field]}
            step={0.5}
            commitOnBlur
            range={FORECAST_PCT_RANGE}
            isValid={(v) => v != null && v >= FORECAST_PCT_RANGE[0] && v <= FORECAST_PCT_RANGE[1]}
            onChange={(v) => v != null && edit(s, { [field]: v })}
            aria-label={`${what} – scenariusz ${SCENARIO_LABEL[s]}`}
            data-testid={`intel-forecast-${field}-${s}`}
          />
          <span className="text-muted">%</span>
        </div>
      </td>
    ))
  const amount = (field: 'deliveries' | 'oneOff', what: string) =>
    FORECAST_SCENARIOS.map((s) => (
      <td key={s} className="py-[2px] pl-2">
        <div className="flex justify-end">
          <AmountField
            className="w-[96px]"
            value={assumptions[s][field]}
            allowEmpty
            onChange={(v) => {
              // The file's bound (R2 review – AP-15): more is refused at the field, never saved to read back as the defaults.
              if (v != null && v > FORECAST_MAX_AMOUNT) toast(`Najwyżej ${plnText(FORECAST_MAX_AMOUNT)} zł rocznie – zostaje poprzednia.`, 'error', 6000)
              else edit(s, { [field]: v ?? 0 })
            }}
            aria-label={`${what} – scenariusz ${SCENARIO_LABEL[s]}`}
            data-testid={`intel-forecast-${field}-${s}`}
          />
        </div>
      </td>
    ))
  return (
    <table className="w-full text-[12px]" data-testid="intel-forecast-assumptions">
      <thead>
        <tr className="text-dim">
          <th className="py-0.5 text-left font-normal">Założenia scenariuszy</th>
          {FORECAST_SCENARIOS.map((s) => (
            <th key={s} className="text-right font-normal">
              {SCENARIO_LABEL[s]}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        <tr className="border-t border-line/50">
          <td className="text-muted" title="Od roku 2 – rok 1 to prognoza na 12 miesięcy">
            Wzrost wpływów z pracy rocznie
          </td>
          {pct('wages', 'Wzrost wpływów z pracy')}
        </tr>
        <tr className="border-t border-line/50">
          <td className="text-muted" title="Od roku 2: koszty i pensja planu (pensja płaci koszty)">
            Inflacja kosztów rocznie
          </td>
          {pct('inflation', 'Inflacja kosztów')}
        </tr>
        <tr className="border-t border-line/50">
          <td className="text-muted" title="Twoje założenie, nie wyniki tradingu – po 1/12 co miesiąc">
            Wpływy z XTB rocznie
          </td>
          {amount('deliveries', 'Wpływy z XTB rocznie')}
        </tr>
        <tr className="border-t border-line/50">
          <td className="text-muted" title="Remonty, auto, sprzęt – w ostatnim miesiącu każdego roku prognozy, z bufora, w cenach dziś">
            Wydatki jednorazowe rocznie
          </td>
          {amount('oneOff', 'Wydatki jednorazowe rocznie')}
        </tr>
        {FORECAST_SCENARIOS.some(resettable) && (
          <tr>
            <td />
            {FORECAST_SCENARIOS.map((s) => (
              <td key={s} className="pt-0.5 text-right">
                {resettable(s) && (
                  <button type="button" className="text-[12px] text-muted hover:text-fg-strong" onClick={() => resetScenario(s)} data-testid={`intel-forecast-reset-${s}`}>
                    domyślne
                  </button>
                )}
              </td>
            ))}
          </tr>
        )}
      </tbody>
    </table>
  )
}

// ------------------------------------------------------------------ the chart

/** A goal's name cut for a chart's caption. */
const shortName = (name: string, max = 26) => (name.length > max ? `${name.slice(0, max - 1).trimEnd()}…` : name)

/** The goals bought in `month`, each with the scenarios that buy it then (the bubble's and the readout's words). */
function purchasesIn(results: readonly Forecast[], month: string): Array<{ name: string; scenarios: ForecastScenario[] }> {
  const out: Array<{ name: string; scenarios: ForecastScenario[] }> = []
  for (const f of results)
    for (const p of f.purchases) {
      if (p.month !== month) continue
      const found = out.find((x) => x.name === p.name)
      if (found) found.scenarios.push(f.scenario)
      else out.push({ name: p.name, scenarios: [f.scenario] })
    }
  return out
}

/** „zakup: Samochód”, and which scenarios when not the base (the others buy another month). */
const purchaseText = (p: { name: string; scenarios: readonly ForecastScenario[] }) =>
  `zakup: ${p.name}${p.scenarios.includes('base') ? '' : ` (${p.scenarios.map((s) => SCENARIO_LABEL[s]).join(', ')})`}`

/** The point `i` of the chart in words: its month („dziś”, „czerwiec 2029”) and what the base scenario holds then. */
function pointOf(results: readonly Forecast[], i: number) {
  const base = results.find((f) => f.scenario === 'base') ?? results[0]
  const month = i === 0 ? null : (base?.months[i - 1]?.month ?? null)
  return { month, text: month ? monthLabel(month) : 'dziś', value: base ? forecastValues(base)[i] : undefined, purchases: month ? purchasesIn(results, month) : [] }
}

/**
 * The net worth now and at each month's end of the three scenarios (W2 of the charts 6a, D119): the base strong, the other two
 * thin, the span of the scenarios as a wash, the goals' purchases as dashed lines, the scenarios named at their ends (the
 * computer). Own SVG – its width is the box's, the words 12 px (11 on the phone), never scaled.
 */
function ForecastChart({ results }: { results: readonly Forecast[] }) {
  const ref = useRef<HTMLDivElement>(null)
  const size = useChartSize(ref)
  const colors = useChartColors()
  const fill = usePanelFill()
  const compact = useContext(CompactContext)
  const hidden = amountsHidden()
  const face = compact ? FORECAST_BOX.phone : FORECAST_BOX.desktop
  const n = results[0]?.months.length ?? 0
  // The phone: no hover – a finger on the chart moves the line and the readout under it says the month.
  const [hover, setHover] = useState<{ of: readonly Forecast[]; at: number } | null>(null)
  const [pointed, setPointed] = useState<{ of: readonly Forecast[]; at: number } | null>(null)
  const geo = useMemo<ForecastGeometry | null>(
    () => (n > 0 && size.width > face.right + 60 && size.height > face.top + face.bottom + 40 ? forecastGeometry(results, { width: size.width, height: size.height, ...face }, { charWidth: face.font * 0.58, everyOtherYear: compact }) : null),
    [results, n, size.width, size.height, face, compact]
  )
  const finger = compact && pointed && pointed.of === results ? Math.min(pointed.at, n) : null
  // The years changed under a resting mouse (no pointerleave): the old month is another scale's – no hover until it moves.
  const active = compact ? finger : hover && hover.of === results ? Math.min(hover.at, n) : null
  const shown = compact ? (finger ?? n) : null
  const move = (e: PointerEvent<SVGSVGElement>) => {
    if (!geo) return
    const mouse = e.pointerType === 'mouse'
    if (compact ? mouse && e.buttons === 0 : !mouse) return
    const i = nearestIndex(e.clientX - e.currentTarget.getBoundingClientRect().left, 0, geo.plotRight, n + 1)
    if (i < 0) return
    if (compact) setPointed({ of: results, at: i })
    else setHover({ of: results, at: i })
  }
  const base = results.find((f) => f.scenario === 'base') ?? results[0]
  const label = `Rezerwy netto miesiąc po miesiącu – trzy scenariusze${base && !hidden ? `, bazowy na końcu ${zl(forecastValues(base)[n]!)}` : ''}`
  const word = face.font * 0.6
  const at = active != null ? pointOf(results, active) : null
  const readout = shown != null ? pointOf(results, shown) : null
  // The main markers' captions: each goal two lines, a caption that would touch the one before it goes a slot lower.
  const captions = useMemo(() => {
    if (!geo) return []
    const rowEnd: number[] = []
    return geo.markers
      .filter((m) => m.main)
      .map((m) => {
        const x = geo.x(m.index)
        const lines = m.goals.map((g) => ({ title: `zakup: ${shortName(g.name)}`, amount: `${signedPln(-g.amount)} zł` }))
        const w = Math.max(...lines.map((l) => Math.max(l.title.length * word * 1.05, l.amount.length * word))) + 6
        const side: 'start' | 'end' = x + w > size.width - 4 ? 'end' : 'start'
        const [from, to] = side === 'start' ? [x + 6, x + 6 + w] : [x - 6 - w, x - 6]
        let row = 0
        while ((rowEnd[row] ?? -Infinity) + 8 > from && row < 8) row++
        for (let k = 0; k < lines.length; k++) rowEnd[row + k] = to
        return { marker: m, x, side, row, lines }
      })
  }, [geo, word, size.width, hidden])
  return (
    <div className={cx(fill ? 'flex min-h-0 w-full flex-1 flex-col' : 'w-full')}>
      <div ref={ref} style={fill ? { minHeight: 220 } : { height: compact ? 230 : 270 }} className={cx('relative w-full', fill && 'flex-1')} data-testid="intel-forecast-chart" data-years={n / 12}>
        {geo && (
          <svg
            width={size.width}
            height={size.height}
            className="absolute left-0 top-0 block"
            style={{ touchAction: 'pan-y', fontSize: face.font }}
            role="img"
            aria-label={label}
            onPointerDown={move}
            onPointerMove={move}
            onPointerLeave={() => setHover(null)}
          >
            <ChartGrid ys={geo.ticks.map((t) => t.y)} x1={0} x2={geo.plotRight} color={colors.grid} />
            {geo.ticks[0]!.value < 0 && <line x1={0} x2={geo.plotRight} y1={geo.y(0)} y2={geo.y(0)} stroke={colors.zero} strokeWidth={1} />}
            {geo.ticks.map((t) => (
              <text key={t.value} x={0} y={t.y - 5} fontSize={face.font} fill={colors.text} className="num">
                {axisAmount(t.value, hidden)}
              </text>
            ))}
            {geo.boundaries.map((bx) => (
              <line key={bx} x1={bx} x2={bx} y1={geo.plotBottom} y2={geo.plotBottom + 5} stroke={colors.tick} strokeWidth={1} />
            ))}
            <text x={0} y={size.height - 6} fontSize={face.font} fill={colors.text} className="num">
              dziś
            </text>
            {geo.years.map((y) => (
              <text key={y.year} x={y.x} y={size.height - 6} fontSize={face.font} fill={colors.text} textAnchor="middle" className="num" data-testid="intel-forecast-year-label">
                {y.text}
              </text>
            ))}
            <path d={`${linePath(geo.band.upper)} L${linePath([...geo.band.lower].reverse()).slice(1)} Z`} fill={colors.wash} />
            {(['cautious', 'optimistic', 'base'] as const).map((s) => (
              <path
                key={s}
                d={linePath(geo.lines[s])}
                fill="none"
                stroke={s === 'base' ? colors.series : colors.context}
                strokeWidth={s === 'base' ? 2 : 1.5}
                strokeLinejoin="round"
                strokeLinecap="round"
                data-testid="intel-forecast-line"
                data-scenario={s}
              />
            ))}
            {geo.markers.map((m) =>
              m.main ? (
                <line key={`${m.month}-main`} x1={geo.x(m.index)} x2={geo.x(m.index)} y1={face.top} y2={geo.plotBottom} stroke={colors.context} strokeWidth={1.5} strokeDasharray="6 4" data-testid="intel-forecast-marker" data-month={m.month} data-main="true" />
              ) : (
                m.scenarios.map((s) => (
                  <line key={`${m.month}-${s}`} x1={geo.x(m.index)} x2={geo.x(m.index)} y1={geo.lines[s][m.index - 1]![1]} y2={geo.lines[s][m.index]![1]} stroke={colors.context} strokeWidth={1.5} strokeDasharray="3 3" data-testid="intel-forecast-marker" data-month={m.month} data-main="false" />
                ))
              )
            )}
            {captions.map((c) =>
              c.lines.map((l, k) => (
                <g key={`${c.marker.month}-${k}`} data-testid="intel-forecast-purchase" data-month={c.marker.month}>
                  <text x={c.side === 'start' ? c.x + 6 : c.x - 6} y={face.top + 10 + (c.row + k) * 36} fontSize={face.font} fill={colors.fg} fontWeight={600} textAnchor={c.side} stroke={colors.halo} strokeWidth={3} paintOrder="stroke" strokeLinejoin="round">
                    {l.title}
                  </text>
                  <text x={c.side === 'start' ? c.x + 6 : c.x - 6} y={face.top + 24 + (c.row + k) * 36} fontSize={face.font} fill={colors.text} textAnchor={c.side} stroke={colors.halo} strokeWidth={3} paintOrder="stroke" strokeLinejoin="round" className="num">
                    {l.amount}
                  </text>
                </g>
              ))
            )}
            {!compact &&
              geo.markers
                .filter((m) => !m.main)
                .map((m) => {
                  const s = m.scenarios[0]!
                  const text = `${m.scenarios.map((x) => SCENARIO_LABEL[x]).join(' i ')} ${m.scenarios.length > 1 ? 'kupują' : 'kupuje'} ${m.relation === 'earlier' ? 'wcześniej' : 'później'}`
                  const x = geo.x(m.index)
                  const end = x + 6 + text.length * word > size.width - 4
                  // Under the scenario's line; above it when that would run into the years' words.
                  const yv = geo.lines[s][m.index]![1]
                  const ly = yv + 18 > geo.plotBottom - 2 ? yv - 8 : yv + 18
                  return (
                    <text key={m.month} x={end ? x - 6 : x + 6} y={ly} fontSize={face.font} fill={colors.text} textAnchor={end ? 'end' : 'start'} stroke={colors.halo} strokeWidth={3} paintOrder="stroke" strokeLinejoin="round">
                      {text}
                    </text>
                  )
                })}
            {(['cautious', 'optimistic', 'base'] as const).map((s) => (
              <ChartDot key={s} x={geo.plotRight} y={geo.lines[s][n]![1]} r={3.5} color={s === 'base' ? colors.series : colors.context} ring={colors.background} />
            ))}
            {!compact &&
              geo.ends.map((e) => {
                const f = results.find((r) => r.scenario === e.scenario)!
                return (
                  <g key={e.scenario} data-testid="intel-forecast-end-label" data-scenario={e.scenario}>
                    <text x={geo.plotRight + 12} y={e.y - 2} fontSize={face.font} fill={colors.fg} fontWeight={e.scenario === 'base' ? 600 : 400}>
                      {SCENARIO_LABEL[e.scenario]}
                    </text>
                    <text x={geo.plotRight + 12} y={e.y + 12} fontSize={face.font} fill={colors.text} className="num">
                      {axisAmount(forecastValues(f)[n]!, hidden)}
                    </text>
                  </g>
                )
              })}
            {active != null && at && (
              <g pointerEvents="none" data-testid="intel-forecast-cursor" data-month={at.month ?? 'now'}>
                <line x1={geo.x(active)} x2={geo.x(active)} y1={face.top} y2={geo.plotBottom} stroke={colors.crosshair} strokeWidth={1} />
                {base && <ChartDot x={geo.x(active)} y={geo.lines.base[active]![1]} r={4} color={colors.series} ring={colors.background} />}
              </g>
            )}
          </svg>
        )}
        {geo && !compact && active != null && at && (
          <ChartBubble x={geo.x(active)} top={face.top + 4} side={bubbleSide(geo.x(active), geo.plotRight)} width={size.width} testId="intel-forecast-bubble">
            <span className="num text-muted">{at.text}</span>
            <span className="num text-fg-strong">
              bazowy {hidden ? AMOUNT_MASK : at.value != null ? zl(at.value) : '—'}
            </span>
            {at.purchases.map((p) => (
              <span key={p.name} className="text-muted">
                {purchaseText(p)}
              </span>
            ))}
          </ChartBubble>
        )}
      </div>
      {readout && (
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 pt-1 text-[12px]" data-testid="intel-forecast-readout" data-month={readout.month ?? 'now'}>
          <span className="num text-dim">{readout.text}</span>
          <span className="num text-fg-strong">bazowy {hidden ? AMOUNT_MASK : readout.value != null ? zl(readout.value) : '—'}</span>
          {readout.purchases.map((p) => (
            <span key={p.name} className="text-muted">
              {purchaseText(p)}
            </span>
          ))}
          <span className="text-dim">Dotknij wykresu i przesuń palcem, by wybrać miesiąc.</span>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-2 text-[12px] text-muted" data-testid="intel-forecast-legend">
        <span className="flex items-center gap-1.5">
          <svg width="16" height="8" aria-hidden="true">
            <line x1="0" y1="4" x2="16" y2="4" stroke={colors.series} strokeWidth="2" strokeLinecap="round" />
          </svg>
          bazowy
        </span>
        <span className="flex items-center gap-1.5">
          <svg width="16" height="8" aria-hidden="true">
            <line x1="0" y1="4" x2="16" y2="4" stroke={colors.context} strokeWidth="1.5" strokeLinecap="round" />
          </svg>
          ostrożny i optymistyczny
        </span>
        <span className="flex items-center gap-1.5">
          <svg width="12" height="8" aria-hidden="true">
            <rect x="0" y="0" width="12" height="8" rx="2" fill={colors.wash} />
          </svg>
          rozpiętość scenariuszy
        </span>
      </div>
      <span className="pt-1.5 text-[12px] text-muted" data-testid="intel-forecast-caption-note">
        Zakup celu obniża rezerwy netto w miesiącu zakupu.
      </span>
    </div>
  )
}
