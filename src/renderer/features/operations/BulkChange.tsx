/**
 * Operacje: a change of the ticked operations at once (F11) – delete them, move them onto another account, another
 * kind, a shifted date –, the effect on today's energy, the envelopes, the balances, the shields, the goals, the cargo's
 * tanks and the loans (D105), the loot
 * and the envelopes of the months it leaves, the ICTTJ payouts losing their pair (AP-38) shown before it is applied; one
 * „Cofnij”.
 */
import { useEffect, useMemo } from 'react'
import { confirmedChanges } from '@shared/calc/balances'
import { lostPairText } from '@shared/calc/effect'
import { TX_KIND_LABEL, TX_KINDS, type Transaction, type TxKind } from '@shared/schema'
import { plnText, signedPln } from '../../components/fields'
import { Modal } from '../../components/Modal'
import { monthLabel, plDate, plural } from '../../lib/format'
import { useRecordList } from '../../store/records'
import { AccountSelect, useAccounts, useCategories } from './pickers'
import { closeBulkPreview, previewBulk, useBulkPreview } from './bulkPreview'
import { skipReason, whatOf } from './operationsMenuModel'
import { applyBulk, noBulkEffect, type BulkChange } from './state'

type Action = '' | BulkChange['kind']

const ACTION_LABEL: Record<Exclude<Action, ''>, string> = {
  delete: 'Usuń',
  account: 'Przenieś na konto',
  kind: 'Zmień rodzaj',
  shift: 'Przesuń datę',
  day: 'Zmień datę',
  tag: 'Tag',
  tagsClear: 'Wyczyść tagi',
  impulse: 'Plan / impuls',
  explained: 'Wyjaśniona korekta',
  category: 'Kategoria',
  container: 'Stała opłata',
  goal: 'Cel',
  loan: 'Pożyczka',
  titleRule: 'Reguła dla tytułu'
}

/** The bar's changes (F11) – the others are the menu's (D105). */
const BAR_ACTIONS: ReadonlyArray<Exclude<Action, ''>> = ['delete', 'account', 'kind', 'shift']

/** What is chosen in the bar's change and not applied yet: the bar's (its panel closes for the preview). */
export interface BulkDraft {
  action: Action
  accountId: string | null
  kind: TxKind
  counter: string | null
  days: number
}
export const NO_DRAFT: BulkDraft = { action: '', accountId: null, kind: 'transfer', counter: null, days: 1 }

/** The ticked operations shown, `readOnly` = a folder only to read (the bulk changes off – N2). */
export function BulkChangeBar({ shown, readOnly, draft, onDraft, onPreview }: { shown: readonly Transaction[]; readOnly: boolean; draft: BulkDraft; onDraft: (d: BulkDraft) => void; onPreview?: () => void }) {
  const accounts = useAccounts()
  const { action, accountId, kind, counter, days } = draft
  const set = (patch: Partial<BulkDraft>) => onDraft({ ...draft, ...patch })
  const change = (): BulkChange | null => {
    if (action === 'delete') return { kind: 'delete' }
    if (action === 'account') return accountId ? { kind: 'account', accountId } : null
    if (action === 'kind') return { kind: 'kind', to: kind, counterAccountId: kind === 'transfer' ? counter : null }
    if (action === 'shift') return days ? { kind: 'shift', days } : null
    return null
  }
  const name = (id: string | null) => accounts.find((a) => a.id === id)?.name ?? 'konto spoza budżetu'
  const what = () =>
    action === 'account' ? `„${name(accountId)}”` : action === 'kind' ? `na „${TX_KIND_LABEL[kind]}${kind === 'transfer' && counter ? ` – ${name(counter)}` : ''}”` : action === 'shift' ? whatOf({ kind: 'shift', days }) : ''
  const open = () => {
    const c = change()
    if (!c) return
    onPreview?.()
    previewBulk(
      shown.map((t) => t.id),
      c,
      what()
    )
  }
  return (
    <>
      <fieldset disabled={readOnly} className="contents">
        <select className="input w-[150px] py-0" value={action} onChange={(e) => set({ action: e.currentTarget.value as Action })} aria-label="Zmiana zaznaczonych" data-testid="operations-bulk-change">
          <option value="">— wybierz… —</option>
          {BAR_ACTIONS.map((a) => (
            <option key={a} value={a}>
              {ACTION_LABEL[a]}
            </option>
          ))}
        </select>
        {action === 'account' && <AccountSelect className="w-[170px] py-0" value={accountId} onChange={(id) => set({ accountId: id })} data-testid="operations-bulk-account" />}
        {action === 'kind' && (
          <>
            <select className="input w-[140px] py-0" value={kind} onChange={(e) => set({ kind: e.currentTarget.value as TxKind })} aria-label="Nowy rodzaj" data-testid="operations-bulk-kind">
              {TX_KINDS.filter((k) => k !== 'correction').map((k) => (
                <option key={k} value={k}>
                  {TX_KIND_LABEL[k]}
                </option>
              ))}
            </select>
            {kind === 'transfer' && <AccountSelect className="w-[170px] py-0" value={counter} onChange={(id) => set({ counter: id })} none="konto spoza budżetu" data-testid="operations-bulk-counter" />}
          </>
        )}
        {action === 'shift' && (
          <input
            type="number"
            className="input num w-[64px] py-0"
            value={days}
            min={-366}
            max={366}
            onChange={(e) => set({ days: Math.max(-366, Math.min(366, Math.trunc(Number(e.currentTarget.value) || 0))) })}
            aria-label="Dni (minus – wcześniej)"
            title="Dni: na plus – później, na minus – wcześniej"
            data-testid="operations-bulk-days"
          />
        )}
        <button type="button" className="btn" disabled={!change()} onClick={open} data-testid="operations-bulk-preview">
          Podgląd…
        </button>
      </fieldset>
    </>
  )
}

/** The one preview dialog of the screen (the bar's and the menu's): drawn while the store holds one; closed with its screen. */
export function BulkPreviewHost() {
  const preview = useBulkPreview((s) => s.preview)
  useEffect(() => closeBulkPreview, [])
  return preview ? <BulkPreview preview={preview} onClose={closeBulkPreview} /> : null
}

function BulkPreview({ preview, onClose }: { preview: NonNullable<ReturnType<typeof useBulkPreview.getState>['preview']>; onClose: () => void }) {
  const cats = useCategories()
  const accounts = useAccounts()
  const balances = useRecordList('balances')
  const { plan, effect, what, note, apply } = preview
  const n = plan.before.length
  const kind = plan.change.kind
  // The confirmed balances it changes (F12) – a correction made at a confirmation stops agreeing with the bank.
  const confirmed = useMemo(() => confirmedChanges(plan.before.map((b, i) => [b, kind === 'delete' ? null : (plan.after[i] ?? null)] as const), balances), [plan, kind, balances])
  const zl = (g: number) => `${plnText(g)} zł`
  const line = (label: string, c: { before: number; after: number }, testId: string, key?: string) => (
    <div key={key} className="flex items-baseline justify-between gap-3" data-testid={testId}>
      <span className="text-muted">{label}</span>
      <span className="num">
        {zl(c.before)} → <span className="text-fg-strong">{zl(c.after)}</span>
      </span>
    </div>
  )
  return (
    <Modal
      title={`${ACTION_LABEL[kind]} ${what}`.trim()}
      width={520}
      onClose={onClose}
      testId="operations-bulk-dialog"
      footer={
        <>
          <button type="button" className="btn" onClick={onClose}>
            Anuluj
          </button>
          <button
            type="button"
            className={kind === 'delete' ? 'btn border-down/60 text-down' : 'btn btn-accent'}
            disabled={!n}
            onClick={() => {
              onClose()
              // The title rule (T535): its rule first, then the same `applyBulk`.
              if (apply) apply()
              else void applyBulk(plan, what)
            }}
            data-testid="operations-bulk-confirm"
          >
            {kind === 'delete' ? `Usuń ${n}` : `Zastosuj do ${n}`}
          </button>
        </>
      }
    >
      <div className="flex flex-col gap-2 text-[12px]" data-testid="operations-bulk-effect">
        <p>
          {n ? `${n} ${plural(n, 'operacja', 'operacje', 'operacji')}` : 'Żadna z zaznaczonych operacji się nie zmieni'}
          {plan.skipped ? ` · pominięte ${plan.skipped} (zmiana do nich nie pasuje: ${skipReason(plan.change)})` : ''}
          {plan.newer ? ` · zapisane przez nowszą wersję aplikacji: ${plan.newer} (bez zmian)` : ''}.
        </p>
        {effect && !noBulkEffect(effect) ? (
          <div className="flex flex-col gap-1 border-t border-line pt-2">
            {effect.energy && line('Na dziś', effect.energy, 'operations-bulk-energy')}
            {effect.shields && line('Bufor', effect.shields, 'operations-bulk-shields')}
            {effect.envelopes.map((e) => line(`Koperta: ${cats.label(e.categoryId) || 'codzienne'}`, e, 'operations-bulk-envelope', e.categoryId))}
            {effect.accounts.map((a) => line(`Saldo: ${a.name}`, a, 'operations-bulk-balance', a.id))}
            {effect.goals.map((g) => line(`Cel: ${g.name}`, g, 'operations-bulk-goal', g.id))}
            {effect.cargo.map((c) => line(`Stała opłata: ${c.name}`, c, 'operations-bulk-cargo', c.id))}
            {effect.loans.map((l) => line(`Pożyczka: ${l.name}, zostało`, l, 'operations-bulk-loan', l.id))}
            {/* The months the operations leave or come to (AP-38): their loot and what their envelopes have left. */}
            {effect.months.map((m) => (
              <div key={m.month} className="contents">
                {m.loot && line(`Nadwyżka miesiąca – ${monthLabel(m.month)}`, m.loot, 'operations-bulk-loot', `loot-${m.month}`)}
                {m.envelopes.map((e) => line(`Koperta: ${cats.label(e.categoryId) || 'codzienne'} – ${monthLabel(m.month)}, zostało`, e, 'operations-bulk-month-envelope', `${m.month}-${e.categoryId}`))}
              </div>
            ))}
            {effect.pairs.map((p, i) => (
              <p key={i} className="text-accent" data-testid="operations-bulk-pair">
                {lostPairText(p, zl)}
              </p>
            ))}
          </div>
        ) : (
          n > 0 && <p className="text-muted">Budżet, koperty, nadwyżka miesiąca, cele, stałe koszty, pożyczki, bufor i salda kont bez zmian.</p>
        )}
        {confirmed.length > 0 && (
          <div className="flex flex-col gap-1 border-t border-line pt-2" data-testid="operations-bulk-confirmed">
            {confirmed.map((c) => (
              <p key={c.accountId}>
                Zmieni potwierdzone saldo konta {accounts.find((a) => a.id === c.accountId)?.name ?? '?'} z {plDate(c.date)} o <span className="num">{signedPln(c.delta)} zł</span>.
              </p>
            ))}
          </div>
        )}
        {kind === 'delete' && n > 0 && <p className="text-dim">Usunięte zostają w historii – „Cofnij” po usunięciu albo Synchronizacja → Usunięte wpisy.</p>}
        {note && (
          <p className="text-dim" data-testid="operations-bulk-note">
            {note}
          </p>
        )}
      </div>
    </Modal>
  )
}
