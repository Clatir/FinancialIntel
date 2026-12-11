/**
 * Wywiad → „Prognozy” (D106 pt 6, UX-41): the range forecast without any payout (F16), the course for 12 months and the
 * maneuvers' simulator (F27, F35), the forecast for years beside the course (AP-44) – each with its own assumptions,
 * said in one sentence at the top.
 */
import { useMemo } from 'react'
import { addDays, monthOf } from '@shared/calc/dates'
import type { FleetState } from '@shared/calc/fleet'
import { rangeForecast } from '@shared/calc/intel'
import { openDays, scheduledDays } from '@shared/calc/scheduled'
import { rangeText } from '@shared/format'
import { amountsHidden, plnText } from '../../components/fields'
import { Columns } from '../../components/layout'
import { Panel, cx } from '../../components/ui'
import { monthGenLabel, monthLabel } from '../../lib/format'
import { useRecordList } from '../../store/records'
import { CoursePanel, ManeuverPanel, useCourseInput } from './Course'
import { ForecastPanel } from './Forecast'

const zl = (g: number) => `${plnText(g)} zł`

export function ForecastsTab({ fleet }: { fleet: FleetState }) {
  const hidden = amountsHidden()
  const transactions = useRecordList('transactions')
  const scheduled = useRecordList('scheduled')
  const { today, month } = fleet
  // The buoys' money by month for the range's variant (F16): their open days of two years, a late one this month.
  const buoys = useMemo(() => {
    const out = new Map<string, number>()
    for (const d of openDays(scheduledDays(scheduled, transactions, today, addDays(today, -33), addDays(today, 760))))
      if (d.scheduled.amount != null) out.set(d.date < today ? month : monthOf(d.date), (out.get(d.date < today ? month : monthOf(d.date)) ?? 0) + d.scheduled.amount)
    return out
  }, [scheduled, transactions, today, month])
  const forecast = useMemo(
    () =>
      rangeForecast({
        shields: fleet.shields.amount,
        hull: fleet.hull.amount,
        debt: fleet.debt,
        costs: fleet.costs.average,
        month,
        plans: buoys
      }),
    [fleet.shields.amount, fleet.hull.amount, fleet.debt, fleet.costs.average, month, buoys]
  )
  const courseInput = useCourseInput(fleet)
  return (
    <div className="flex flex-col" data-testid="intel-forecasts">
      <p className="px-8 pb-4 text-[13px] text-muted" data-testid="intel-forecasts-note">
        Trzy prognozy, trzy zestawy założeń. Zasięg – na ile starczy pieniędzy bez żadnej wypłaty, po średnich kosztach. Prognoza na 12 miesięcy – miesiąc po miesiącu, z wpływami (mediana, średnia albo bez wypłat z XTB), planem miesiąca, pozycjami planowanymi i ratami.
        Prognoza wieloletnia – scenariusze z własnymi założeniami o płacach, inflacji i wpływach z XTB; jej pierwszy rok to prognoza na 12 miesięcy. Symulator zmienia dane prognozy, niczego nie zapisuje.
      </p>
      <Columns id="intel-forecasts" tracks={['minmax(460px,3fr)', 'minmax(360px,2fr)']} className="grid min-h-full items-start">
        <div className="flex min-w-0 flex-col">
          <CoursePanel fleet={fleet} input={courseInput} />
          {/* AP-44: the forecast for years beside the course – its first year is the course. */}
          <ForecastPanel fleet={fleet} input={courseInput} />
        </div>
        <div className="flex min-w-0 flex-col">
          <Panel title="Prognoza zasięgu" testId="intel-range">
            <div className="flex flex-col gap-1.5 text-[12px]">
              <span className="text-muted" data-testid="intel-range-text">
                {forecast.emptyIn == null ? (
                  'Brak średnich kosztów – prognoza po pierwszym pełnym miesiącu.'
                ) : (
                  <>
                    Bez żadnej wypłaty starczy na <b className="font-semibold text-fg-strong">{rangeText(forecast.emptyIn)}</b> (do {monthGenLabel(forecast.emptyMonth!)}).
                  </>
                )}
              </span>
              {forecast.plansEmpty !== undefined && (
                <span className="text-[12px] text-muted" data-testid="intel-range-plans">
                  Z pozycjami planowanymi (zaplanowane wydatki i wpływy): {forecast.plansEmpty ? `do ${monthGenLabel(forecast.plansEmpty)}` : 'starczy dłużej niż prognoza'} – druga kreska w każdym miesiącu.
                </span>
              )}
              {forecast.points.map((p) => {
                const all = forecast.points[0]!.fuel
                return (
                  <div key={p.month} className="grid grid-cols-[52px_minmax(0,1fr)_96px] items-center gap-3 py-[3px] text-[13px]" data-testid="intel-range-row" data-month={p.month}>
                    <span className="text-muted">
                      {monthLabel(p.month).slice(0, 3)} {p.month.slice(2, 4)}
                    </span>
                    <div className="flex flex-col gap-[3px]">
                      <div className="h-2 overflow-hidden rounded-[4px] bg-selected">
                        <div className="h-full rounded-[4px] bg-accent" style={{ width: `${all ? Math.min(100, (Math.max(0, p.fuel) / all) * 100) : 0}%` }} data-testid="intel-range-bar" />
                      </div>
                      {p.withPlans != null && (
                        <div className="h-[3px] overflow-hidden rounded-[2px] bg-selected" title={`Z pozycjami planowanymi: ${zl(p.withPlans)}`}>
                          <div className="h-full bg-muted" style={{ width: `${all ? Math.min(100, (Math.max(0, p.withPlans) / all) * 100) : 0}%` }} />
                        </div>
                      )}
                    </div>
                    <span className={cx('num text-right', p.fuel > 0 || hidden ? 'text-fg' : 'font-semibold text-down')} data-testid="intel-range-amount">
                      {zl(Math.max(0, p.fuel))}
                    </span>
                  </div>
                )
              })}
              <span className="text-[12px] text-dim">Bufor płynności (na pensje) i fundusz awaryjny pomniejszone o dług, wydawane po średnich kosztach netto.</span>
            </div>
          </Panel>
          <ManeuverPanel fleet={fleet} input={courseInput} />
        </div>
      </Columns>
    </div>
  )
}
