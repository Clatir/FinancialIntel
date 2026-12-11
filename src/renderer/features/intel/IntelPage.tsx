/**
 * Analizy (E8, D73, D117) in tabs (D106 pt 6, T539): the structure of the own money in plain words.
 * „Struktura” – the wealth week by week with its drawdown and new highs / changes of direction (beside it the net worth –
 * F24), the monthly balance (F25), the buffer and the fund at each month's end (AP-31); „Wydatki” – the plan against the
 * execution of the envelopes, a month against its averages, the spending over time with the fixed costs (F20), the brands,
 * when one spends the most, the expeditions (F17), the personal inflation (F36); „Prognozy” – the range forecast, the
 * course and the simulator, the forecast for years (AP-44); „Plan czy impuls” – the plans against the impulses. The last
 * tab is kept on this computer.
 */
import { useContext, useState } from 'react'
import { useData } from '../../store/data'
import { useFleet } from '../../store/fleet'
import { CompactContext, Empty, Segmented, cx } from '../../components/ui'
import { ForecastsTab } from './ForecastsTab'
import { LogTab } from './LogTab'
import { SpendingTab } from './SpendingTab'
import { StructureTab } from './StructureTab'
import { INTEL_TABS, PERIODS, readIntelTab, storeIntelTab, tabReadsPeriod, type IntelTab, type Period } from './tabs'

/** What the 3 / 6 / 12 months switch reads on the tab – said beside it. */
const PERIOD_NOTE: Partial<Record<IntelTab, string>> = {
  spending: 'dotyczy: wydatków w czasie, namierzonych celów i „Kiedy wydajesz najwięcej”',
  log: 'dotyczy: trafności i wpisów dziennika'
}

export function IntelPage() {
  const fleet = useFleet()
  const settings = useData((s) => s.fi?.settings ?? null)
  const [tab, setTabState] = useState<IntelTab>(readIntelTab)
  const [period, setPeriod] = useState<Period>('6')
  // The phone: the tabs and the period over the full width, the whole screen scrolling as one.
  const compact = useContext(CompactContext)
  const setTab = (t: IntelTab) => {
    setTabState(t)
    storeIntelTab(t)
  }
  if (!fleet || !settings) return <Empty>Wczytywanie…</Empty>
  const tabs = (
    <div role="tablist" aria-label="Zakładki Analiz" className={cx('flex items-center gap-1 rounded-lg border border-line bg-selected p-0.5', compact && 'w-full')} data-testid="intel-tabs">
      {INTEL_TABS.map((t) => (
        <button
          key={t.id}
          type="button"
          role="tab"
          id={`intel-tab-${t.id}`}
          aria-selected={tab === t.id}
          aria-controls="intel-tabpanel"
          title={compact ? undefined : t.title}
          onClick={() => setTab(t.id)}
          className={cx(
            'h-7 rounded-md border text-[13px] transition-colors duration-150',
            compact ? 'min-w-0 flex-1 px-1' : 'px-3',
            tab === t.id ? 'border-line bg-panel font-semibold text-fg-strong' : 'border-transparent text-muted hover:text-fg-strong'
          )}
          data-testid={`intel-tab-${t.id}`}
        >
          {t.label}
        </button>
      ))}
    </div>
  )
  const periodSwitch = tabReadsPeriod(tab) && (
    <>
      <span className="text-[12px] text-dim" data-testid="intel-period-note">
        {PERIOD_NOTE[tab]}
      </span>
      <span className="flex items-center gap-2">
        <span className="text-[12px] text-muted">Okres</span>
        <Segmented value={period} onChange={setPeriod} options={PERIODS.map((p) => ({ ...p }))} aria-label="Okres analiz" data-testid="intel-period" className={compact ? 'w-full' : undefined} />
      </span>
    </>
  )
  return (
    <div className={cx('flex flex-col', compact ? 'min-h-full' : 'h-full min-h-0')} data-testid="page-intel">
      {compact ? (
        <div className="flex shrink-0 flex-col gap-2 border-b border-line px-3 py-2">
          {tabs}
          {periodSwitch && <div className="flex flex-col gap-1">{periodSwitch}</div>}
        </div>
      ) : (
        <div className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2 px-8 pb-4">
          {tabs}
          <div className="ml-auto flex flex-wrap items-center justify-end gap-x-3 gap-y-1">{periodSwitch}</div>
        </div>
      )}
      <div className={compact ? undefined : 'min-h-0 flex-1 overflow-auto'} role="tabpanel" id="intel-tabpanel" aria-labelledby={`intel-tab-${tab}`} data-tab={tab} data-testid="intel-tabpanel">
        {tab === 'structure' && <StructureTab fleet={fleet} />}
        {tab === 'spending' && <SpendingTab fleet={fleet} settings={settings} period={period} />}
        {tab === 'forecasts' && <ForecastsTab fleet={fleet} />}
        {tab === 'log' && <LogTab fleet={fleet} settings={settings} period={period} />}
      </div>
    </div>
  )
}
