import { useContext, useEffect, useState } from 'react'
import { CompactContext, Empty, Panel, ShowMore } from '../../components/ui'
import { countLabel } from '../../lib/format'
import { useData } from '../../store/data'
import { useInboxCount } from '../../store/inboxCount'
import { useDuplicateCount } from '../import/DuplicatesPanel'
import { readDeletedBank } from '../import/returned'
import { MatterLeads, MatterList } from './MatterRow'
import { DUPLICATES_AFTER_MS, useMatters } from './state'

const PAGE = 100

/**
 * „Do zrobienia” on the whole screen (W1; the menu, Ctrl+Shift+M): the same list as Pulpit's card, all of it, each matter
 * answered in its row. Its title and count are the page bar's.
 */
export function InboxPage() {
  return (
    <div className="h-full min-h-0 overflow-auto" data-testid="page-inbox">
      <div className="flex max-w-[964px] flex-col px-8 pb-6">
        <WholeList />
      </div>
    </div>
  )
}

/** „10 spraw” under the screen's title – the number of the menu and of Pulpit's card. */
export function MattersCount() {
  const count = useInboxCount()
  return <span data-testid="inbox-count">{count ? countLabel(count, 'sprawa', 'sprawy', 'spraw') : 'brak spraw'}</span>
}

/** The whole list in one card, „Do wiadomości” – not counted, nothing to answer – in a quieter one under it. The phone's too. */
export function WholeList() {
  const compact = useContext(CompactContext)
  const { rows, info } = useMatters()
  const [limit, setLimit] = useState(PAGE)
  // The duplicates counted while the list is shown, a moment after a change; Pulpit and the menu take the last count.
  useDuplicateCount(DUPLICATES_AFTER_MS)
  // On a computer the bank's operations deleted here read at once (AF-1: they come back with a file); the phone reads
  // them on its own a while after it opens the folder.
  const dir = useData((s) => s.status?.dataDir ?? null)
  useEffect(() => {
    if (dir && !compact) void readDeletedBank()
  }, [dir, compact])
  return (
    <>
      {rows.length ? (
        // Without a title: it cannot be hidden or folded – it is the screen.
        <Panel testId="inbox-todo" className={compact ? 'mx-4 mb-4' : undefined} bodyClassName={compact ? 'px-4 py-0' : 'px-4 py-1'}>
          <MatterList rows={rows.slice(0, limit)} place="page" prefix="inbox" />
          <ShowMore shown={Math.min(limit, rows.length)} total={rows.length} page={PAGE} onMore={() => setLimit((n) => n + PAGE)} testId="inbox-more-rows" />
        </Panel>
      ) : (
        <Empty>Nic nie czeka na decyzję.</Empty>
      )}
      {info.length > 0 && (
        <Panel title="Do wiadomości" testId="inbox-info" className={compact ? undefined : 'mt-6'} bodyClassName={compact ? 'px-4 py-0' : 'px-4 py-1'}>
          <MatterLeads rows={info} place="page" prefix="inbox" />
        </Panel>
      )}
    </>
  )
}
