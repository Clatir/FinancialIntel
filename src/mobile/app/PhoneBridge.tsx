/**
 * Pulpit on the phone (IP2; 6a, W5 – T767): the large title with the day and the day of the month, then the computers'
 * panels in one column – the strip „Na dziś zostało”, the month, the envelopes as tiles, „Do zrobienia” as a list, the
 * docking (1.24.0, IP15 – from ICTTJ's folder on OneDrive; without it on a computer), the latest operations, the state of
 * the budget, the accounts, the household, the income and the wealth curve.
 */
import { useData } from '@renderer/store/data'
import { useFleet } from '@renderer/store/fleet'
import { Empty } from '@renderer/components/ui'
import { CompactTitle } from '@renderer/components/PageHeader'
import { dayOfMonthLabel, longDateLabel } from '@renderer/lib/format'
import { BridgePanels } from '@renderer/features/bridge/BridgePage'

export function PhoneBridge() {
  const fleet = useFleet()
  const fi = useData((s) => s.fi)
  if (!fleet || !fi) return <Empty>Wczytywanie…</Empty>
  return (
    <div className="flex min-h-full flex-col pb-4" data-testid="page-bridge">
      {/* The computer's bar says the same (`PageBar`): the day and its place in the month. */}
      <CompactTitle title="Pulpit" subtitle={`${longDateLabel(fleet.today)} · ${dayOfMonthLabel(fleet.today)}`} />
      <BridgePanels single />
    </div>
  )
}
