/**
 * „Do zrobienia” on the phone (W1, IP5): the computers' list – the same rows, the same answers – as one column. What only
 * a computer decides (the folder's conflicts; a split while the phone does not read ICTTJ's folder) stands under
 * „Do wiadomości”, not counted (`useMatters`).
 */
import { CompactTitle } from '@renderer/components/PageHeader'
import { MattersCount, WholeList } from '@renderer/features/inbox/InboxPage'
import { useInboxCountHost } from '@renderer/features/inbox/state'

/** The one pass of the list for the counter (U6, T560): „Więcej” and its row read it from `store/inboxCount`. */
export function PhoneInboxWatcher(): null {
  useInboxCountHost()
  return null
}

export function PhoneInbox() {
  return (
    <div className="flex min-h-full flex-col" data-testid="page-inbox">
      <CompactTitle title="Do zrobienia" subtitle={<MattersCount />} />
      <WholeList />
    </div>
  )
}
