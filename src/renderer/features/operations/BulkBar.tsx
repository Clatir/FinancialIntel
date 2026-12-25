/**
 * The ticked operations' changes (D76, F11): one category (remembered for the import if the user wants), who finances
 * them, the account, kind or date with a preview of the effect. On a computer one line at the foot of the list (T1043) –
 * the count, the category, „Zmień inne…” with the rest in a panel over it; on the phone (T311) every field in the sheet.
 */
import { useContext, useEffect, useState, type ReactNode } from 'react'
import { shareComplete, startShare } from '@shared/calc/share'
import { SHARE_MODES, type Transaction } from '@shared/schema'
import { CompactContext } from '../../components/compact'
import { signedPln } from '../../components/fields'
import { Popover } from '../../components/Popover'
import { plural } from '../../lib/format'
import { useFolderLocked } from '../../store/data'
import { useMembers } from '../household/actions'
import { financeLabel } from '../household/financeWords'
import { ShareEditor, shareNames } from '../household/ShareEditor'
import { REMEMBER_NOTE } from '../import/notes'
import { keywordOfSearch } from '../import/rules'
import { BulkChangeBar, NO_DRAFT, type BulkDraft } from './BulkChange'
import { CategoryField, useCategories } from './pickers'
import { categorizeTicked, clearTicked, financeTicked, useOperationsUi } from './state'

export function BulkBar({ visible }: { visible: readonly Transaction[] }) {
  const compact = useContext(CompactContext)
  const ticked = useOperationsUi((s) => s.ticked)
  const query = useOperationsUi((s) => s.filter.query)
  const cats = useCategories()
  const members = useMembers()
  const [categoryId, setCategoryId] = useState<string | null>(null)
  const [remember, setRemember] = useState<'none' | 'brands' | 'keyword'>('none')
  const [financer, setFinancer] = useState<string>('')
  const [share, setShare] = useState<ReturnType<typeof startShare> | null>(null)
  // Here, not in the panel: it closes for the preview and keeps what was chosen.
  const [draft, setDraft] = useState<BulkDraft>(NO_DRAFT)
  const firstMember = members.find((m) => !m.archived)
  // Only what the list shows: an operation that left it (edited, deleted, changed elsewhere) is not changed.
  const shown = visible.filter((t) => ticked[t.id])
  const readOnly = useFolderLocked()
  const n = shown.length
  // Nothing ticked any more: the next ones start with no change chosen.
  useEffect(() => {
    if (!n) setDraft(NO_DRAFT)
  }, [n])
  if (!n) return null
  const sum = shown.reduce((s, t) => s + t.amount, 0)
  const keyword = keywordOfSearch(query)
  const mode = remember === 'keyword' && !keyword ? 'none' : remember

  const count = (
    <span className="min-w-0 text-fg-strong" data-testid="operations-bulk-count">
      Zaznaczone:{' '}
      <span className="font-semibold">
        {n} {plural(n, 'operacja', 'operacje', 'operacji')} · <span className="num whitespace-nowrap">{signedPln(sum)} zł</span>
      </span>
    </span>
  )
  const category = <CategoryField className={compact ? 'min-w-[190px]' : 'w-[180px]'} value={categoryId} onChange={setCategoryId} emptyLabel="wybierz kategorię" data-testid="operations-bulk-category" />
  const apply = (
    <button
      type="button"
      className="btn btn-accent"
      disabled={!categoryId}
      onClick={() => categoryId && categorizeTicked(shown.map((t) => t.id), categoryId, mode, cats.label(categoryId))}
      data-testid="operations-bulk-apply"
    >
      {/* The choice made in the closed panel is said by the button it belongs to. */}
      {mode === 'none' || compact ? 'Ustaw' : 'Ustaw i zapamiętaj'}
    </button>
  )
  const rememberField = (
    <select className="input w-[250px]" value={mode} onChange={(e) => setRemember(e.currentTarget.value as typeof remember)} aria-label="Zapamiętaj dla importu" data-testid="operations-bulk-remember">
      <option value="none">bez zapamiętania</option>
      <option value="brands">zapamiętaj dla ich marek (import)</option>
      {keyword && <option value="keyword">zapamiętaj „{keyword}” jako słowo kluczowe</option>}
    </select>
  )
  // UX-62: the same sentence as „zapamiętaj” in Import says what the remembered choice is.
  const rememberNote = mode !== 'none' && (
    <span className="basis-full text-[12px] text-muted" data-testid="operations-bulk-remember-note">
      {REMEMBER_NOTE}
    </span>
  )
  // Who finances them (D80 g): a household member, their gift, several people (D83) or me again.
  const finance = (
    <>
      <select
        className="input w-[200px]"
        value={financer}
        onChange={(e) => {
          const v = e.currentTarget.value
          setFinancer(v)
          setShare(v === 'share' && firstMember ? (share ?? startShare(firstMember.id)) : null)
        }}
        aria-label="Kto finansuje zaznaczone"
        data-testid="operations-bulk-financer"
      >
        <option value="">— finansuje… —</option>
        <option value="-">ja (mój wydatek)</option>
        {members
          .filter((m) => !m.archived)
          .map((m) => (
            <option key={m.id} value={m.id}>
              kupione dla: {m.name} (odda)
            </option>
          ))}
        {members
          .filter((m) => !m.archived)
          .map((m) => (
            <option key={`gift:${m.id}`} value={`gift:${m.id}`}>
              prezent dla: {m.name}
            </option>
          ))}
        {firstMember && <option value="share">wspólnie…</option>}
      </select>
      {financer === 'share' && share && <ShareEditor share={share} total={null} members={members} onChange={setShare} modes={SHARE_MODES.filter((m) => m !== 'amounts')} testId="operations-bulk-share" />}
      <button
        type="button"
        className="btn"
        // Percents of the people not summing to 100 % (D83): never applied as typed – the quick entry refuses them too.
        disabled={!financer || (financer === 'share' && (!share || !shareComplete(share, null)))}
        onClick={() => {
          if (financer === 'share') {
            if (share) financeTicked(shown.map((t) => t.id), { share }, `Wspólnie: ${shareNames(share, members)}`)
          } else {
            const gift = financer.startsWith('gift:')
            const id = financer === '-' ? null : gift ? financer.slice('gift:'.length) : financer
            const name = members.find((m) => m.id === id)?.name ?? 'domownik'
            financeTicked(shown.map((t) => t.id), { memberId: id, gift }, id ? financeLabel(gift, name) : 'Mój wydatek')
          }
          setFinancer('')
          setShare(null)
        }}
        data-testid="operations-bulk-finance"
      >
        Ustaw finansującego
      </button>
    </>
  )
  const changes = (onPreview?: () => void) => <BulkChangeBar shown={shown} readOnly={readOnly} draft={draft} onDraft={setDraft} onPreview={onPreview} />
  const clear = (
    <button type="button" className="btn btn-ghost" onClick={clearTicked} data-testid="operations-bulk-clear">
      Odznacz
    </button>
  )

  // A read-only folder: the bulk changes off (N2) – ticking, un-ticking and the sum stay.
  if (compact)
    return (
      <div className="flex shrink-0 flex-wrap items-center gap-2 rounded-lg border border-accent/50 bg-tint px-4 py-2 text-[13px]" data-testid="operations-bulk">
        {count}
        <fieldset disabled={readOnly} className="contents">
          <span className="text-muted">kategoria</span>
          {category}
          {rememberField}
          {apply}
          {finance}
        </fieldset>
        {rememberNote}
        <span className="text-muted">zmień</span>
        {changes()}
        {clear}
      </div>
    )
  const part = (label: string, content: ReactNode) => (
    <div className="flex flex-col gap-1.5">
      <span className="text-[13px] text-muted">{label}</span>
      <div className="flex flex-wrap items-center gap-2">{content}</div>
    </div>
  )
  return (
    <div className="flex min-h-[52px] shrink-0 flex-wrap items-center gap-x-2 gap-y-1.5 border-t border-accent bg-tint px-4 py-2 text-[13px]" data-testid="operations-bulk">
      <span className="mr-2 min-w-0">{count}</span>
      <fieldset disabled={readOnly} className="contents">
        {category}
        {apply}
        <Popover side="up" width={440} label="Zmień inne…" buttonClassName="btn" disabled={readOnly} testId="operations-bulk-more" panelTestId="operations-bulk-panel">
          {/* The panel gives way to the preview (its Esc is the dialog's); what was chosen stays in the bar. */}
          {(close) => (
            <>
              {part('Konto, rodzaj, data, usunięcie', changes(close))}
              {part('Kto finansuje', finance)}
              {part(
                'Ustawiana kategoria przy imporcie',
                <>
                  {rememberField}
                  {rememberNote}
                </>
              )}
            </>
          )}
        </Popover>
      </fieldset>
      {clear}
    </div>
  )
}
