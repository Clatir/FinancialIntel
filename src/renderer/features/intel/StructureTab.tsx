/**
 * Analizy → „Struktura” (D106 pt 6, D117, D119): the wealth week by week with its drop from the peak and the new highs (beside
 * it the net worth – F24), the balance of the months (F25), the buffer and the fund at each month's end (AP-31).
 */
import { useContext, useState } from 'react'
import type { FleetState } from '@shared/calc/fleet'
import { amountsHidden, plnText, signedPln } from '../../components/fields'
import { Columns } from '../../components/layout'
import { CompactContext, Empty, Panel, Segmented, cx } from '../../components/ui'
import { dayLabel } from '../../lib/format'
import { WealthChart } from './charts'
import { CushionPanel } from './Cushion'
import { FuelPanel } from './Fuel'
import { useNetWorth, useWealth } from './wealth'

const zl = (g: number) => `${plnText(g)} zł`

/** Which line of the wealth the structure and the drawdown read (F24), kept on this computer. */
type Basis = 'accounts' | 'net'
const BASIS_KEY = 'fi.intel.wealthBasis'
function readBasis(): Basis {
  try {
    return localStorage.getItem(BASIS_KEY) === 'net' ? 'net' : 'accounts'
  } catch {
    return 'accounts'
  }
}

/** What the legend and the sentence under the chart leave out (the „?” beside the title). */
const WEALTH_HINT =
  'Na kontach – suma sald kont budżetu na koniec każdego tygodnia, z pieniędzmi pożyczonymi i depozytem domowników. Rezerwy netto – do tego należności (domownicy, pożyczki udzielone) minus dług (pożyczki wzięte, pieniądze domowników na kontach): wzięta pożyczka ich nie podnosi. Nowy szczyt – tydzień, w którym majątek przebił poprzedni szczyt. Czerwonawe pole – spadek od najwyższego dotąd poziomu; podpis przy największym spadku.'

export function StructureTab({ fleet }: { fleet: FleetState }) {
  // The day only: the fleet is a new object every minute, the analyses change with the day.
  const today = fleet.today
  // The phone's panel header has no room for the switch beside the title: it stands over the facts there.
  const compact = useContext(CompactContext)
  const accounts = useWealth(today)
  const net = useNetWorth(accounts.points, today, fleet.household ?? null)
  const [basis, setBasisState] = useState<Basis>(readBasis)
  const setBasis = (b: Basis) => {
    setBasisState(b)
    try {
      localStorage.setItem(BASIS_KEY, b)
    } catch {
      /* storage unavailable: the choice lives for the session */
    }
  }
  // The line the structure, the peak and the drawdown are of; the other one drawn thin beside it.
  const chosen = basis === 'net' && net.points.length ? net : accounts
  const { points: wealth, ...structure } = chosen
  const second = chosen === net ? accounts.points : net.points
  const maxDd = wealth.reduce((m, p) => Math.min(m, p.drawdown), 0)
  const lastNet = net.points.at(-1)
  const lastAccounts = accounts.points.at(-1)
  const change = wealth.length ? wealth[wealth.length - 1]!.value - wealth[0]!.value : 0
  const names = chosen === net ? { main: 'Rezerwy netto', second: 'Na kontach' } : { main: 'Na kontach', second: 'Rezerwy netto' }
  return (
    <Columns id="intel-structure" tracks={['minmax(460px,3fr)', 'minmax(360px,2fr)']} className="grid min-h-full items-start">
      <div className="flex min-w-0 flex-col">
        <Panel title="Krzywa majątku" testId="intel-wealth" hint={WEALTH_HINT} actions={wealth.length < 3 || compact ? undefined : <BasisSwitch basis={chosen === net ? 'net' : 'accounts'} onChange={setBasis} />}>
          {wealth.length < 3 ? (
            <Empty>Za mało danych – krzywa pojawi się po dwóch tygodniach historii.</Empty>
          ) : (
            <div className="flex flex-col gap-2 text-[12px]">
              {compact && (
                <div className="flex">
                  <BasisSwitch basis={chosen === net ? 'net' : 'accounts'} onChange={setBasis} />
                </div>
              )}
              <div className="flex flex-wrap items-baseline gap-x-7 gap-y-2">
                <Fact label="Na kontach" value={lastAccounts ? zl(lastAccounts.value) : '—'} big testId="intel-wealth-accounts" />
                {lastNet && <Fact label="Rezerwy netto" value={zl(lastNet.value)} testId="intel-wealth-net" />}
                <Fact label={`Zmiana od ${dayLabel(wealth[0]!.date)}`} value={`${signedPln(change)} zł`} tone={amountsHidden() ? undefined : change > 0 ? 'up' : change < 0 ? 'down' : undefined} testId="intel-wealth-change" />
                <Fact label="Największy spadek od szczytu" value={zl(maxDd)} testId="intel-wealth-drop-max" />
              </div>
              <WealthChart points={wealth} marks={structure.marks} net={second} legend={names} />
              <span className="text-dim" data-testid="intel-wealth-note">
                {chosen === net ? 'Rezerwy netto' : 'Saldo kont'} na koniec każdego tygodnia{compact ? '.' : '; najechanie pokazuje tydzień i kwotę.'}
              </span>
            </div>
          )}
        </Panel>
        <FuelPanel fleet={fleet} />
      </div>
      <div className="flex min-w-0 flex-col">
        <CushionPanel month={fleet.month} />
      </div>
    </Columns>
  )
}

/** The line of the wealth the structure and the drop are read on – in the panel's header, as the mock has it. */
function BasisSwitch({ basis, onChange }: { basis: Basis; onChange: (b: Basis) => void }) {
  return (
    <Segmented
      size="sm"
      value={basis}
      onChange={onChange}
      options={[
        { value: 'accounts', label: 'na kontach', title: 'Suma sald kont budżetu' },
        { value: 'net', label: 'rezerwy netto', title: 'Konta + należności (domownicy, pożyczki udzielone) − dług (pożyczki wzięte, pieniądze domowników)' }
      ]}
      aria-label="Linia majątku"
    />
  )
}

function Fact({ label, value, big, tone, testId }: { label: string; value: string; big?: boolean; tone?: 'up' | 'down'; testId?: string }) {
  return (
    <div className="flex flex-col">
      <span className="label">{label}</span>
      <span className={cx('num', big ? 'text-[20px] font-semibold text-fg-strong' : 'text-[14px] font-semibold', !big && (tone === 'up' ? 'text-accent' : tone === 'down' ? 'text-down' : 'text-fg'))} data-testid={testId}>
        {value}
      </span>
    </div>
  )
}
