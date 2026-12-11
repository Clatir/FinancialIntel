/**
 * Mostek on the phone (IP2): the computers' panels in one column – the briefing with Daily Bias, the ship's state with
 * „skąd ta liczba?”, the docking (1.24.0, IP15 – from ICTTJ's folder on OneDrive; without it on a computer), the envelopes,
 * the latest operations, the household, the income and the wealth curve.
 */
import { useData } from '@renderer/store/data'
import { useFleet } from '@renderer/store/fleet'
import { Empty } from '@renderer/components/ui'
import { BridgePanels } from '@renderer/features/bridge/BridgePage'

export function PhoneBridge() {
  const fleet = useFleet()
  const fi = useData((s) => s.fi)
  if (!fleet || !fi) return <Empty>Wczytywanie…</Empty>
  return (
    <div className="flex min-h-full flex-col" data-testid="page-bridge">
      <div className="flex items-center gap-2 border-b border-line px-3 py-2">
        <h1 className="text-[15px] font-semibold text-fg-strong">Pulpit</h1>
      </div>
      <BridgePanels single />
    </div>
  )
}
