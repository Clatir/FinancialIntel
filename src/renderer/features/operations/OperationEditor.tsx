import { useContext, useMemo, useRef, useState, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { newId } from '@shared/ids'
import { asksImpulse, isNight, isTwoSided, nightVerdict, offersImpulse, sum } from '@shared/calc/operations'
import { withRest } from '@shared/calc/quick'
import { SHOP_SOURCE_LABEL } from '@shared/calc/shops'
import { DEFAULT_SIGN } from '@shared/calc/kinds'
import { confirmedChanges, confirmedPeriodOf, type OperationEdit } from '@shared/calc/balances'
import { shareComplete, shareOf, startShare, withAmount, withShare } from '@shared/calc/share'
import { envelopeKind, HOUSE_MEMBER_ID, TX_KIND_LABEL, type Loan, type Share, type Split, type Transaction, type TxKind } from '@shared/schema'
import { listOf, useData, useFolderLocked } from '../../store/data'
import { useDraft } from '../../store/drafts'
import { answerGuard, askGuard, useGuard } from '../../store/guard'
import { NewerNote } from '../../components/NewerNote'
import type { FleetState } from '@shared/calc/fleet'
import { useFleet } from '../../store/fleet'
import { useRecordList } from '../../store/records'
import { commitActiveField } from '../../store/ui'
import { AmountField, DateField, plnText, signedPln, TimeField } from '../../components/fields'
import { Badge, Empty, Field, Segmented, TextArea, TextField, cx } from '../../components/ui'
import { IconClose, IconPlus, IconTrash } from '../../components/icons'
import { Modal } from '../../components/Modal'
import { CompactContext } from '../../components/compact'
import { plDate, plDateTime } from '../../lib/format'
import { useRowsMoved } from '../../lib/oneClick'
import { HistoryButton } from '../history/HistoryDialog'
import { AccountSelect, CategoryField, useAccounts } from './pickers'
import { CounterpartyField } from './CounterpartyField'
import { SplitMenu } from './SplitMenu'
import { RestMark } from './RestMark'
import { counterpartyHistory } from './pick'
import { changeKind as changeOperationKind, DOCKED_KIND_REFUSAL, dockedIn, markEntry, openOperation, newOperation, rememberAccount, removeOperation, showBrand, updateOperation, updateShopOf, useOperationsUi } from './state'
import { addOtherSide, joinTransfers, transferEdits, transferIssuesOf, type JoinIssue } from './transfers'
import { bankNameOf, rememberCategory, ruleFor } from '../import/rules'
import { hintChanges, hintedOf, manualRuleHint, OFFICER_SOURCE_LABEL, officerHint, ruleHintText, type RuleHint } from '@shared/import/officer'
import { memberName } from '@shared/calc/household'
import { officerNow } from '../../store/officer'
import { useUnusual } from '../../store/shops'
import { useCategories } from './pickers'
import { FinancedNote, FinancerSelect, MemberIncome } from '../household/MemberPickers'
import { PurchaseRepaid, RepaymentPicker } from '../household/Repayments'
import { ShareEditor } from '../household/ShareEditor'
import { repaymentWithAmount, useMembers } from '../household/actions'
import { AnomalyNote, AwaitReturnBox } from '../sensors/EditorBoxes'
import { SameShopAction } from './SameShopAction'
import { TitleRuleAction } from './TitleRuleAction'
import { ForeignField } from './ForeignField'
import { lastCurrencyOf } from '@shared/foreign'
import { TagsField } from '../../components/TagsField'
import { useKnownTags } from '../tags/state'
import { BrandYearLine } from '../intel/Drill'
import { NIGHT_WHY, nightAsk } from '../quick/nightWords'
import { tagGoalMatch, withTags } from '@shared/calc/tags'

/** The kinds on the first row of the editor; the rest under „inne”. */
const MAIN_KINDS: TxKind[] = ['expense', 'income', 'transfer', 'trading']
const OTHER_KINDS: TxKind[] = ['tax', 'loan', 'correction']

/** Money out / in of a kind, as the editor names it (income is always in). */
const DIRECTIONS: Partial<Record<TxKind, [string, string]>> = {
  expense: ['zakup', 'zwrot towaru'],
  transfer: ['wychodzący', 'przychodzący'],
  trading: ['dopłata do XTB', 'wypłata z XTB'],
  tax: ['zapłata', 'zwrot'],
  loan: ['pożyczam / spłacam', 'otrzymuję'],
  correction: ['minus', 'plus']
}

export function operationLabel(t: Pick<Transaction, 'counterparty' | 'kind' | 'amount' | 'date'>): string {
  return `${t.counterparty.trim() || TX_KIND_LABEL[t.kind]} ${plnText(t.amount)} zł (${t.date.slice(8, 10)}.${t.date.slice(5, 7)}.${t.date.slice(0, 4)})`
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5 border-t border-line pt-2">
      <span className="label">{title}</span>
      {children}
    </div>
  )
}

export function OperationEditor({ id, onClose }: { id: string; onClose?: () => void }) {
  const entry = useData((s) => s.records.transactions[id])
  const isDraft = useData((s) => !!s.drafts[id])
  const folderReadOnly = useFolderLocked()
  const orders = useData((s) => s.fi?.settings.orders)
  const fleet = useFleet()
  const accounts = useAccounts()
  const cats = useCategories()
  const rules = useData((s) => s.fi?.settings.import.rules)
  const aliases = useData((s) => s.fi?.settings.import.aliases)
  const tagGoals = useData((s) => s.fi?.settings.intel.tagGoals)
  const loans = useRecordList('loans')
  const balances = useRecordList('balances')
  const members = useMembers()
  const knownTags = useKnownTags()
  // The counterparties of the history (Z7, UX-72): the field suggests the most used ones holding what is typed.
  const history = useData((s) => counterpartyHistory(listOf(s.records.transactions)))
  // A direction chosen while the amount is still 0 (the sign lives in the amount): kept here until one is typed.
  const [zeroSign, setZeroSign] = useState<1 | -1 | null>(null)
  // A share typed not covering the whole (AP-37, T156): refused as the quick entry refuses it – never written; kept in the
  // window's memory (another screen, another operation keep it) until it sums to 100 % or is dropped.
  const [refusedShare, setRefusedShare, clearRefusedShare] = useDraft<Share | null>(`operation-share:${id}`, () => null)
  // AP-48 (T493): „+ kwota w walucie” opened before its amount is typed – in the window's memory, as every draft (AP-8).
  const [foreignOpen, setForeignOpen, clearForeignOpen] = useDraft<{ currency: string } | null>(`operation-foreign:${id}`, () => null)
  // The currency a new amount starts with (a primitive – the editor renders again only when it changes).
  const lastCurrency = useData((s) => lastCurrencyOf(listOf(s.records.transactions)))
  // A docked one keeps its kind (T657, D112 Q3 – as a bulk change, T265): the other kinds off, the reason beside them.
  const docked = useData((s) => dockedIn(s.records.dockings, id))
  // A new entry (D1): its category and account follow the shop until chosen by hand – where they come from is said beside them.
  const filled = useOperationsUi((s) => (s.entryFill?.id === id ? s.entryFill.fill : null))
  const root = useRef<HTMLDivElement>(null)
  const focusPart = (i: number) => root.current?.querySelectorAll<HTMLInputElement>('[data-testid="split-amount"]')[i]?.focus()
  // The part of a new split that takes the rest (D2) – known while the window is open, no field of the record.
  const [restLine, setRestLine] = useDraft<string | null>(`operation-rest:${id}`, () => null)
  const unusual = useUnusual()
  // The actions under the category come where its list was: the second click of a choice there is not theirs.
  const moved = useRowsMoved(`${id}|${entry?.record.categoryId ?? ''}`)
  if (!entry || !orders) return <Empty>Wybierz operację z listy albo dodaj nową (Ctrl+N).</Empty>
  const t = entry.record
  const readOnly = folderReadOnly || entry.readOnly
  /**
   * Runs `run` – or asks first when `edits` change a confirmed balance (F12). The question waits outside the editor
   * (`store/guard.ts`, AP-8): leaving the editor or closing the window never drops the typed change silently.
   */
  const guarded = (edits: readonly OperationEdit[], run: () => void) => {
    const changes = confirmedChanges(edits, balances)
    if (changes.length) askGuard({ id, run, changes, bankAmount: null })
    else run()
  }
  // A new entry is the user's own first writing (no confirmed balance knows it yet as it is).
  const update = (fn: (r: Transaction) => Transaction): boolean => updateOperation(id, fn, isDraft)
  const confirmed = confirmedPeriodOf(t, balances)
  const patch = (p: Partial<Transaction>) => update((r) => ({ ...r, ...p }))
  const shopPatch = (p: Partial<Transaction>) => updateShopOf(id, (r) => ({ ...r, ...p }), isDraft)
  // Another kind (N-PC-4, T362): an unlinked goal or container said once the change is written, with „Cofnij”.
  const changeKind = (k: TxKind) => {
    setZeroSign(null)
    changeOperationKind(id, k, isDraft)
  }
  // F8: an expense without a category – what the officer knows of its brand (history, the import's rule, the chain).
  const officer =
    t.kind === 'expense' && !t.categoryId && !t.splits.length && rules && !readOnly
      ? officerHint({ counterparty: t.bank ? t.bank.counterparty : t.counterparty, title: t.title, operation: t.bank?.operation, bankName: t.bank?.bankName, amount: t.amount, accountId: t.accountId }, officerNow(), {
          rules,
          aliases: aliases ?? {},
          usable: (c) => !!cats.byId.get(c) && !cats.byId.get(c)!.archived
        })
      : null
  // AP-45 (T470): an expense typed by hand – the rule „także dla wpisów ręcznych” its name or title fits proposes its
  // decision (category, who pays), to accept; never written by itself. Before the officer's guess.
  const hint =
    !t.bank && t.kind === 'expense' && (t.splits.length === 0 || shareOf(t)) && rules && !readOnly
      ? manualRuleHint(
          { counterparty: t.counterparty, title: t.title, direction: t.amount > 0 ? 'in' : 'out', amount: t.amount || null, accountId: t.accountId },
          { rules, aliases: aliases ?? {}, usable: (c) => !!cats.byId.get(c) && !cats.byId.get(c)!.archived, members: members.filter((m) => !m.archived) }
        )
      : null
  const ruleHint = hint && hintChanges(hintedOf(t), hint) ? hint : null
  const takeHint = (h: RuleHint) => {
    if (h.categoryId) markEntry(id, { category: 'manual' })
    update((r) => {
      const categoryId = h.categoryId ?? r.categoryId
      if (!h.pays) return shareOf(r) ? withShare({ ...r, categoryId }, r.share!) : { ...r, categoryId }
      if (h.share) return withShare({ ...r, categoryId, refundable: false, memberId: null, gift: undefined }, h.share)
      const plain = shareOf(r) ? withShare(r, null) : r
      return { ...plain, categoryId, refundable: h.refundable, memberId: h.refundable ? h.memberId : null, gift: h.refundable && h.gift ? true : undefined }
    })
  }
  const abs = Math.abs(t.amount)
  const sign: 1 | -1 = t.amount < 0 ? -1 : t.amount > 0 ? 1 : t.kind === 'income' ? 1 : (zeroSign ?? DEFAULT_SIGN[t.kind])
  const setDirection = (s: 1 | -1) => {
    setZeroSign(s)
    if (abs === 0 && t.splits.every((x) => x.amount === 0)) return
    // The lines of a split receipt turn with it; a product return of a member's purchase is theirs (D80); money coming
    // in awaits no return of its own (F34).
    update((r) => {
      const next = withAmount(r, s * Math.abs(r.amount))
      return s > 0 && next.awaitReturn ? { ...next, awaitReturn: undefined } : next
    })
  }
  // A purchase financed by several people (D83): its lines follow the share.
  const written = shareOf(t)
  const share = written ? (refusedShare ?? written) : null
  const changeShare = (s: Share) => {
    // Percents only: their sum does not depend on the amount (amounts over it – the rest is 0 zł, as before).
    if (s.mode === 'percent' && !shareComplete(s, null)) return setRefusedShare(s)
    clearRefusedShare()
    update((r) => withShare(r, s))
  }
  const firstMember = members.find((m) => !m.archived)
  const directions = DIRECTIONS[t.kind]
  const outgoing = sign < 0
  const night = isNight(t, orders)
  // From the threshold „plan / impuls” stays at hand; the question only at an unusual purchase (P3).
  const showLog = offersImpulse(t, orders) || t.impulse != null || night || !!t.logNote
  const asks = !t.impulse && asksImpulse(t, orders, unusual)
  const account = accounts.find((a) => a.id === t.accountId)
  // An expense: the amount, the counterparty and the category first (AP-34, OP sp. 8 – from the amount to the category in
  // two Tabs, not seven); the day, the account and the title after them. Other kinds as before.
  const expense = t.kind === 'expense'
  const whenAndWhere = (
    <>
      <Field label="Data i godzina" hint={t.bank ? 'Bank nie podaje godzin – wpisz, jeśli pamiętasz.' : undefined}>
        <div className="flex items-center gap-2">
          <DateField className="w-[110px]" value={t.date} notAfter={fleet?.today} onChange={(date) => patch({ date })} aria-label="Data" data-testid="operation-date" />
          <TimeField className="w-[70px]" value={t.time} allowEmpty onChange={(time) => patch({ time })} aria-label="Godzina" data-testid="operation-time" />
          {night && (
            <Badge tone="warn" title={`Cisza nocna ${orders.quietHours.from}–${orders.quietHours.to}`} data-testid="operation-night">
              noc
            </Badge>
          )}
          {fleet && t.date > fleet.today && (
            <Badge tone="warn" title="Operacja z przyszłą datą nie liczy się do sald, budżetu i warstw do tego dnia" data-testid="operation-future">
              w przyszłości
            </Badge>
          )}
        </div>
      </Field>
      <Field label="Konto">
        <AccountSelect
          className="w-[200px]"
          value={t.accountId}
          onChange={(accountId) => {
            if (!accountId) return
            rememberAccount(accountId)
            markEntry(id, { account: 'hand' })
            // The other side's account made this one: a transfer outside the budget (its other side's bank row goes).
            patch(t.counterAccountId === accountId ? { accountId, counterAccountId: null, counterBank: undefined, counterDate: undefined } : { accountId })
          }}
          data-testid="operation-account"
        />
        {filled?.account === 'history' && (
          <span className="mt-0.5 block text-[12px] text-muted" data-testid="operation-account-source">
            jak ostatnio
          </span>
        )}
      </Field>
    </>
  )
  const titleField = (
    <Field label="Tytuł">
      <div className="flex flex-col gap-1.5">
        <TextField commit value={t.title} onChange={(title) => shopPatch({ title })} placeholder="np. przelew, zwrot, opis…" maxLength={1000} data-testid="operation-title" />
        <TitleRuleAction t={t} patch={patch} />
      </div>
    </Field>
  )

  return (
    <div
      // shrink-0: in a short window the panel beside the list scrolls; its rows never squeeze (the direction to a line, T777).
      ref={root}
      className="flex shrink-0 flex-col gap-2.5 p-3 text-[12px]"
      data-testid="operation-editor"
      // Ctrl+Enter (UX-73, as in the quick entry): the field in focus is saved and a new entry begins.
      onKeyDown={(e) => {
        if (e.key !== 'Enter' || !(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey) return
        // A window opened from the editor (a portal) keeps its own keys.
        if (e.target instanceof Element && e.target.closest('[role="dialog"]')) return
        e.preventDefault()
        commitActiveField()
        newOperation()
      }}
    >
      <div className="flex items-center gap-2">
        <span className="text-[13px] font-semibold text-fg-strong" data-testid="operation-editor-title">
          {isDraft ? 'Nowa operacja' : TX_KIND_LABEL[t.kind]}
        </span>
        {t.bank && <Badge tone={t.bank.pending ? 'warn' : 'default'}>{t.bank.pending ? 'nierozliczona' : 'z banku'}</Badge>}
        {confirmed && !isDraft && (
          <Badge
            title={`Saldo konta ${accounts.find((a) => a.id === confirmed.accountId)?.name ?? ''} potwierdzone ${plDate(confirmed.date)} – zmiana kwoty, daty albo konta zmieni potwierdzone saldo`}
            data-testid="operation-confirmed"
          >
            okres potwierdzony
          </Badge>
        )}
        <span className="flex-1" />
        {/* The history stays at hand in a read-only folder too – to look at (N18). */}
        {!isDraft && <HistoryButton kind="transactions" id={t.id} current={t} small />}
        {/* At once, with „Cofnij” in the message (P5); asked only when it changes a confirmed balance. */}
        {!isDraft && !readOnly && (
          <button type="button" className="btn btn-ghost justify-center px-1.5 hover:text-down" onClick={() => removeOperation(id, operationLabel)} title="Usuń operację" aria-label="Usuń operację" data-testid="operation-delete">
            <IconTrash size={13} />
          </button>
        )}
        {/* The panel over the list (a window below 1200 px) closes here or with Esc. */}
        {onClose && (
          <button type="button" className="btn btn-ghost h-[28px] px-1.5 text-muted min-[1200px]:hidden" onClick={onClose} title="Zamknij szczegóły (Esc)" aria-label="Zamknij szczegóły" data-testid="operation-close">
            <IconClose />
          </button>
        )}
      </div>
      <NewerNote show={entry.readOnly && !folderReadOnly} />
      <fieldset className="contents" disabled={readOnly}>

        <div className="flex flex-wrap items-center gap-1.5">
          <Segmented
            size="sm"
            value={MAIN_KINDS.includes(t.kind) ? t.kind : null}
            onChange={changeKind}
            options={MAIN_KINDS.map((k) => ({ value: k, label: k === 'trading' ? 'XTB' : TX_KIND_LABEL[k], ...(docked && k !== t.kind ? { disabled: true, title: DOCKED_KIND_REFUSAL } : {}) }))}
            aria-label="Rodzaj operacji"
          />
          <select
            className={cx('input w-auto py-0 text-[13px]', OTHER_KINDS.includes(t.kind) && 'border-accent/60 text-accent')}
            value={OTHER_KINDS.includes(t.kind) ? t.kind : ''}
            onChange={(e) => {
              const k = e.currentTarget.value as TxKind | ''
              if (k) changeKind(k)
            }}
            disabled={docked}
            title={docked ? DOCKED_KIND_REFUSAL : undefined}
            aria-label="Inny rodzaj"
            data-testid="operation-kind-other"
          >
            <option value="">inne…</option>
            {OTHER_KINDS.map((k) => (
              <option key={k} value={k}>
                {TX_KIND_LABEL[k]}
              </option>
            ))}
          </select>
        </div>
        {/* The kinds off say why beside them (AP-15). */}
        {docked && (
          <p className="text-[13px] text-muted" data-testid="operation-kind-docked">
            {DOCKED_KIND_REFUSAL}
          </p>
        )}
        {directions && (
          <Segmented
            size="sm"
            value={outgoing ? 'out' : 'in'}
            onChange={(d) => setDirection(d === 'out' ? -1 : 1)}
            options={[
              { value: 'out', label: directions[0] },
              { value: 'in', label: directions[1] }
            ]}
            aria-label="Kierunek"
          />
        )}

        <Field label="Kwota" hint={t.kind === 'expense' && t.amount > 0 ? 'Zwrot towaru: ujemny wydatek tej samej kategorii.' : undefined}>
          <div className="flex items-center gap-2">
            <AmountField
              className={cx('w-[140px]', t.amount > 0 && 'text-up')}
              value={abs}
              // The lines follow the sign chosen before the total was typed; a shared purchase's are made again (D83).
              // A member's repayment names what it surely pays back once its amount is known (D91 b).
              onChange={(v) => updateShopOf(id, (r) => repaymentWithAmount(r, restOf(withAmount(r, sign * (v ?? 0)), restLine)), isDraft)}
              autoFocus={isDraft}
              aria-label="Kwota"
              data-testid="operation-amount"
            />
            <span className="text-muted">zł</span>
          </div>
          {/* 0 zł is saved (a note, a bank's line), but not silently (AP-15, AF-25): it moves no balance and no energy. */}
          {!isDraft && t.amount === 0 && (
            <p className="mt-0.5 text-[12px] text-accent" data-testid="operation-zero">
              Kwota 0,00 zł – operacja nie zmienia sald ani budżetu.
            </p>
          )}
          <ForeignField
            value={t.foreign ?? null}
            pln={t.amount}
            currency={foreignOpen?.currency ?? lastCurrency}
            open={!!foreignOpen}
            onOpen={(open, currency) => (open ? setForeignOpen({ currency: currency ?? foreignOpen?.currency ?? lastCurrency }) : clearForeignOpen())}
            onChange={(foreign) => {
              if (foreign || t.foreign) patch({ foreign: foreign ?? undefined })
              if (foreign) clearForeignOpen()
            }}
            disabled={readOnly}
            testId="operation-foreign"
          />
        </Field>
        {!expense && whenAndWhere}
        <Field label={t.kind === 'income' ? 'Od kogo' : 'Kontrahent'} hint={isDraft ? undefined : <BrandYearLine t={t} />}>
          <div className="flex min-w-0 items-center gap-2">
            <CounterpartyField
              commit
              className="min-w-0 flex-1"
              value={t.counterparty}
              onChange={(counterparty) => shopPatch({ counterparty })}
              // A name taken from the history brings the category last used with it – into an empty category field; of a new
              // entry – as the name typed (D1).
              onPick={(s) => {
                if (filled) return void updateShopOf(id, (r) => ({ ...r, counterparty: s.name }), isDraft, s.categoryId)
                update((r) => {
                  const named = { ...r, counterparty: s.name }
                  const category = s.categoryId
                  if (r.kind !== 'expense' || r.categoryId || !(r.splits.length === 0 || shareOf(r)) || !category || !cats.byId.get(category) || cats.byId.get(category)!.archived) return named
                  return shareOf(r) ? withShare({ ...named, categoryId: category }, r.share!) : { ...named, categoryId: category }
                })
              }}
              history={history}
              placeholder={t.kind === 'expense' ? 'sklep, usługa…' : 'kto'}
              maxLength={300}
              data-testid="operation-counterparty"
            />
            {/* F18: every operation of this counterparty – the brand the import knows it by, the whole history. */}
            {!isDraft && (t.counterparty || t.title) && (
              <button
                type="button"
                className="shrink-0 text-[12px] text-accent hover:underline"
                onClick={() => showBrand(t, aliases)}
                title="Wszystkie operacje tego kontrahenta (cała historia) – filtr „Kontrahent” w „Więcej filtrów”"
                data-testid="operation-same-brand"
              >
                wszystkie
              </button>
            )}
          </div>
        </Field>
        {!expense && titleField}

        {t.kind === 'expense' && (
          <Section title="Kategoria">
            {t.splits.length === 0 || share ? (
              <>
                <div className="flex items-center gap-2">
                  <CategoryField
                    className="min-w-0 flex-1"
                    value={t.categoryId}
                    // A shared purchase's lines take the category with it (one category, D83).
                    onChange={(categoryId) => {
                      markEntry(id, { category: 'hand' })
                      update((r) => (shareOf(r) ? withShare({ ...r, categoryId }, r.share!) : { ...r, categoryId }))
                    }}
                    data-testid="operation-category"
                  />
                  {!share && (
                    <SplitMenu
                      testId="operation-split-menu"
                      items={[
                        {
                          label: 'Na kategorie',
                          hint: 'Kilka kategorii albo część swoja i część domownika',
                          testId: 'operation-split',
                          run: () => {
                            // The operation's category and financing go to the first line (B76, B78): what the lines leave is
                            // a line of no category, financed by nobody – the editor says it, the marks and filters see it.
                            // It takes the rest (D2), the cursor goes to the second one – drawn at once, still in this click.
                            const first = newId()
                            markEntry(id, { category: 'hand' })
                            flushSync(() => {
                              setRestLine(first)
                              patch({
                                splits: [
                                  { id: first, amount: t.amount, categoryId: t.categoryId, refundable: t.refundable, memberId: t.refundable ? t.memberId : null, advance: false, ...(t.refundable && t.gift ? { gift: true } : {}), note: '' },
                                  { id: newId(), amount: 0, categoryId: null, refundable: false, memberId: null, advance: false, note: '' }
                                ],
                                categoryId: null,
                                refundable: false,
                                memberId: null,
                                gift: undefined
                              })
                            })
                            focusPart(1)
                          }
                        },
                        ...(firstMember
                          ? [
                              {
                                label: 'Na osoby',
                                hint: 'Kilka osób płaci za ten zakup: równo, procentami albo kwotami',
                                testId: 'operation-share-start',
                                run: () => {
                                  clearRefusedShare()
                                  update((r) => withShare(r, startShare(r.refundable ? (r.memberId ?? HOUSE_MEMBER_ID) : firstMember.id, r.refundable && !!r.gift)))
                                }
                              }
                            ]
                          : [])
                      ]}
                    />
                  )}
                </div>
                {!share && t.bank && bankNameOf(t) && t.categoryId && rules && ruleFor(t)?.categoryId !== t.categoryId && (
                  <button
                    type="button"
                    className="self-start text-[13px] text-accent hover:underline"
                    onClickCapture={moved}
                    onClick={() => rememberCategory(t, cats.label(t.categoryId))}
                    title="Kolejne importy z banku dadzą temu kontrahentowi tę kategorię – po nazwie, którą pisze bank"
                    data-testid="operation-remember"
                  >
                    {/* The bank's name: the one the rule learns (N15); the user's own in brackets. */}
                    Zapamiętaj: „{bankNameOf(t)}”{t.counterparty && t.counterparty !== bankNameOf(t) ? ` (${t.counterparty})` : ''} → {cats.label(t.categoryId)}
                  </button>
                )}
                <span className="contents" onClickCapture={moved}>
                  <SameShopAction id={id} />
                </span>
                {ruleHint && (
                  <button
                    type="button"
                    className="self-start text-left text-[13px] text-accent hover:underline"
                    onClickCapture={moved}
                    onClick={() => takeHint(ruleHint)}
                    title="Reguła importu „także dla wpisów ręcznych” – kliknij, by przyjąć"
                    data-testid="operation-rule-hint"
                  >
                    {ruleHintText(ruleHint, { category: (c) => cats.label(c), member: (m) => memberName(m, members) })}
                  </button>
                )}
                {t.categoryId && filled?.category && filled.category !== 'hand' && (
                  <span className="text-[12px] text-muted" data-testid="operation-category-source">
                    {SHOP_SOURCE_LABEL[filled.category]}
                  </span>
                )}
                {officer && !ruleHint && (
                  <button
                    type="button"
                    className="self-start text-[13px] text-accent hover:underline"
                    onClickCapture={moved}
                    onClick={() => {
                      markEntry(id, { category: officer.source })
                      update((r) => (shareOf(r) ? withShare({ ...r, categoryId: officer.categoryId }, r.share!) : { ...r, categoryId: officer.categoryId }))
                    }}
                    title={`Podpowiedź: ${OFFICER_SOURCE_LABEL[officer.source]}`}
                    data-testid="operation-officer"
                  >
                    podpowiedź: {cats.label(officer.categoryId)}
                  </button>
                )}
                {!t.containerId && !t.goalId && !t.refundable && !share && t.categoryId && cats.mainOf(t.categoryId) && envelopeKind(cats.mainOf(t.categoryId)!) === null && (
                  <span className="text-[12px] text-dim" data-testid="operation-outside-envelope">
                    Kategoria bez koperty – nie zmniejsza kwoty „Na dziś” ani żadnej koperty, ale pomniejsza ogólny budżet miesiąca (a gdy go zabraknie – bufor).
                  </span>
                )}
                {outgoing && <CargoSelect value={t.containerId} onChange={(containerId) => patch({ containerId, goalId: containerId ? null : t.goalId })} />}
                {share ? (
                  <div className="flex flex-col gap-1 border-l-2 border-line-strong pl-2">
                    <span className="text-[13px] text-muted">{outgoing ? 'Wspólnie – kto ile płaci' : 'Zwrot wspólnego zakupu – dla kogo ile'}</span>
                    <ShareEditor
                      share={share}
                      total={abs}
                      members={members}
                      onChange={changeShare}
                      onClear={() => {
                        clearRefusedShare()
                        update((r) => withShare(r, null))
                      }}
                      testId="operation-share"
                    />
                  </div>
                ) : (
                  <div className="flex items-center gap-2">
                    <span className="w-[64px] shrink-0 text-[13px] text-muted">{outgoing ? 'Finansuje' : 'Czyj zakup'}</span>
                    {/* A product return (DM sp. 6): whose purchase comes back – never „Zwrot dla … finansuje: X”. */}
                    <FinancerSelect refundable={t.refundable} memberId={t.memberId} gift={t.gift} onChange={(p) => patch(p)} testId="operation-financer" back={!outgoing} />
                  </div>
                )}
                <FinancedNote t={t} />
              </>
            ) : (
              <>
                {/* A container's payment split into lines (B79): the whole operation is the cargo's – the lines' categories do not count. */}
                {(outgoing || t.containerId) && <CargoSelect value={t.containerId} onChange={(containerId) => patch({ containerId, goalId: containerId ? null : t.goalId })} />}
                {t.containerId && (
                  <span className="text-[12px] text-dim" data-testid="operation-split-cargo">
                    Cała operacja liczy się do stałych kosztów – kategorie części nie mają znaczenia.
                  </span>
                )}
                <SplitEditor t={t} sign={sign} update={update} restLine={restLine} setRestLine={setRestLine} />
              </>
            )}
            <GoalSelect value={t.goalId} outgoing={outgoing} goals={fleet?.goals ?? []} onChange={(goalId) => patch({ goalId, containerId: goalId ? null : t.containerId })} />
            {(() => {
              if (t.goalId || t.containerId || readOnly) return null
              const m = tagGoalMatch(t.tags, tagGoals, (gid) => !!fleet?.goals.some((g) => g.id === gid && (g.takes || g.amount > 0)))
              const goal = m ? fleet?.goals.find((g) => g.id === m.goalId) : null
              if (!m || !goal) return null
              return (
                <button
                  type="button"
                  className="self-start text-[13px] text-accent hover:underline"
                  onClick={() => patch({ goalId: m.goalId, containerId: null })}
                  title="Tag tej operacji jest połączony z tym celem w Analizy → Wyprawy – kliknij, żeby rozliczyć wydatek ze środków celu"
                  data-testid="operation-tag-goal"
                >
                  wyprawa #{m.tag} → rozlicz z celu: {goal.name}
                </button>
              )
            })()}
            {/* D91: a household member's purchase – paid back how much and by what; their product return – which purchase (also
                a line of a receipt of a negative sum – DOM-5: the picker shows nothing without such a line). */}
            {outgoing && <PurchaseRepaid t={t} />}
            <RepaymentPicker t={t} patch={patch} />
            {/* The sensors (F31, F34): an unknown signal about it, the money of a purchase expected back. */}
            <AnomalyNote t={t} />
            {outgoing && <AwaitReturnBox t={t} readOnly={readOnly} />}
          </Section>
        )}
        {expense && (
          <>
            {whenAndWhere}
            {titleField}
          </>
        )}

        {t.kind === 'income' && t.amount >= 0 && <MemberIncome t={t} patch={patch} />}

        {t.kind === 'transfer' && (
          <>
            <Field label={outgoing ? 'Na konto' : 'Z konta'}>
              <AccountSelect
                className="w-[200px]"
                value={t.counterAccountId}
                // Another account: its bank row and day go. A transfer of before 1.7.0 (one side) stays one side – its
                // other side may be an operation of its own; joining it or adding the side is the box below (F10, F12).
                onChange={(counterAccountId) => patch({ counterAccountId, ...(counterAccountId !== t.counterAccountId ? { counterBank: undefined, counterDate: undefined } : {}) })}
                none="konto spoza budżetu"
                exclude={t.accountId}
                data-testid="operation-counter-account"
              />
            </Field>
            <TransferSides t={t} readOnly={readOnly} guarded={guarded} />
          </>
        )}
        {t.kind === 'trading' && (
          <p className="text-[13px] text-muted">
            {outgoing
              ? 'Dopłata do konta tradingowego XTB – tylko z „wolnego do decyzji”, gdy bufor i fundusz są pełne (reguła „firewall”).'
              : 'Wypłata z konta tradingowego jest dzielona jak każdy wpływ z XTB; FI łączy ją z wpisem w ICTTJ (pula Cele, Podatek…) – Pulpit → Podział wpływu.'}
          </p>
        )}
        {t.kind === 'loan' && (
          <Field label="Pożyczka">
            <select className="input w-[240px]" value={t.loanId ?? ''} disabled={readOnly} onChange={(e) => patch({ loanId: e.currentTarget.value || null })} data-testid="operation-loan">
              <option value="">— bez pożyczki z Nadchodzących —</option>
              {loans.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name} ({l.direction === 'given' ? 'udzielona' : 'wzięta'})
                </option>
              ))}
            </select>
            {!t.loanId && <LoanHint t={t} fleet={fleet} loans={loans} readOnly={readOnly} onPick={(loanId) => patch({ loanId })} />}
          </Field>
        )}
        {t.kind === 'correction' && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-line bg-bg px-2.5 py-1.5 text-[13px]" data-testid="operation-correction-box">
            <span className={t.explained ? 'text-muted' : 'text-accent'}>
              {t.explained
                ? 'Korekta salda wyjaśniona – nie pokazuje Ostrzeżenia w podsumowaniu dnia na Pulpicie.'
                : 'Korekta salda wyrównuje rachunek i bufor – dopóki jej nie oznaczysz jako wyjaśnionej, pokazuje Ostrzeżenie w podsumowaniu dnia.'}
            </span>
            <button
              type="button"
              className={cx('btn shrink-0', !t.explained && 'btn-accent')}
              disabled={readOnly}
              onClick={() => patch({ explained: t.explained ? undefined : true })}
              data-testid="operation-correction-explained"
            >
              {t.explained ? 'Przywróć ostrzeżenie' : 'Oznacz jako wyjaśnioną'}
            </button>
          </div>
        )}

        {showLog && (
          <Section title="Plan czy impuls">
            <div className="flex items-center gap-2">
              <Segmented
                className="shrink-0"
                size="sm"
                value={t.impulse}
                onChange={(impulse) => patch({ impulse })}
                options={[
                  { value: 'plan', label: 'plan' },
                  { value: 'impulse', label: 'impuls' }
                ]}
                aria-label="Plan czy impuls"
              />
              {t.impulse && (
                <button type="button" className="text-[12px] text-dim hover:text-fg-strong" onClick={() => patch({ impulse: null })}>
                  wyczyść
                </button>
              )}
              {asks && (
                <span className="text-[13px] text-accent" data-testid="operation-asks">
                  nietypowy zakup od {plnText(orders.impulseThreshold)} zł
                </span>
              )}
            </div>
            {/* The word of a purchase at night; one written before (P3) stays to read and change. */}
            {(night || !!t.logNote) && (
              <TextArea commit value={t.logNote} onChange={(logNote) => patch({ logNote })} rows={2} maxLength={2000} placeholder={night ? NIGHT_WHY : undefined} aria-label={night ? NIGHT_WHY : 'Notatka do zakupu'} data-testid="operation-log" />
            )}
            {night && !t.logNote.trim() && (
              <p className="text-[13px] text-accent" data-testid="operation-night-confirm">
                {nightAsk(orders.quietHours)} Zakup z dnia?{' '}
                <button type="button" className="text-accent underline" onClick={() => patch({ time: null })} data-testid="operation-night-clear">
                  usuń godzinę
                </button>
              </p>
            )}
            {night && t.logNote.trim() !== '' && (
              <div className="flex flex-wrap items-center gap-2 text-[13px]" data-testid="operation-night-status">
                {nightVerdict(t) === 'justified' ? (
                  <span className="text-muted">Wydatek w ciszy nocnej uzasadniony (plan) – wpis wyjaśnia zakup.</span>
                ) : nightVerdict(t) === 'member' ? (
                  // AF-23: a household member's purchase is not mine.
                  <span className="text-muted">Zakup domownika w ciszy nocnej – to nie Twój wydatek.</span>
                ) : (
                  <>
                    <span className="text-accent">Potwierdzony zakup w ciszy nocnej – na liście ma znacznik „noc”.</span>
                    <button type="button" className="text-accent underline" onClick={() => patch({ impulse: 'plan' })} data-testid="operation-night-justify">
                      uzasadniony (plan)
                    </button>
                  </>
                )}
              </div>
            )}
          </Section>
        )}

        {/* F17: what the money was for across categories – a trip, a renovation (its card in Wywiad → „Wyprawy”). */}
        {(t.kind === 'expense' || t.kind === 'income' || !!t.tags?.length) && (
          <Field label="Tagi" hint={t.splits.length && t.kind === 'expense' ? 'Tag całego paragonu; część może mieć też własny (#).' : undefined}>
            <TagsField value={t.tags ?? []} onChange={(tags) => patch({ tags: tags.length ? tags : undefined })} known={knownTags} disabled={readOnly} testId="operation-tags" />
          </Field>
        )}

        <Field label="Notatka">
          <TextArea commit value={t.note} onChange={(note) => patch({ note })} rows={2} maxLength={5000} data-testid="operation-note" />
        </Field>

        {t.bank && (
          <Section title={`Z banku${account ? ` (${account.name})` : ''}`}>
            <div className="text-[13px] break-words text-muted" data-testid="operation-bank">
              {t.bank.description}
            </div>
            <div className="flex flex-wrap gap-x-3 text-[12px] text-dim">
              {t.bank.operation && <span>{t.bank.operation}</span>}
              {t.bank.category && <span>kategoria mBanku: {t.bank.category}</span>}
            </div>
          </Section>
        )}
        {!isDraft && (
          <div className="text-[12px] text-dim">
            zapisano {plDateTime(t.updatedAt)}
            {t.updatedBy ? ` · ${t.updatedBy}` : ''}
          </div>
        )}
      </fieldset>
    </div>
  )
}

/**
 * „Zmienić operację?” (F12) – an edit of an operation that changes a confirmed balance or a bank's amount, waiting for
 * „Zmień mimo to”. Shown by the window, not by the editor (AP-8): the question stays when the editor is left (another
 * screen, another operation) and is open behind the window's question at its close.
 */
export function GuardDialog() {
  const ask = useGuard((s) => s.asks[0])
  const accounts = useData((s) => s.fi?.settings.accounts)
  const operation = useData((s) => (ask ? s.records.transactions[ask.id]?.record : undefined))
  if (!ask) return null
  return (
    <Modal
      // The next question is another one: its buttons take no second click of the answer before (`lib/clickEcho.ts`).
      key={ask.seq}
      title={ask.deletes ? 'Usunąć operację?' : 'Zmienić operację?'}
      width={500}
      onClose={() => answerGuard(ask.seq, false)}
      testId="operation-guard"
      footer={
        <>
          <button type="button" className="btn" onClick={() => answerGuard(ask.seq, false)} data-testid="operation-guard-cancel">
            Anuluj
          </button>
          <button type="button" className="btn btn-accent" onClick={() => answerGuard(ask.seq, true)} data-testid="operation-guard-confirm">
            {ask.deletes ? 'Usuń mimo to' : 'Zmień mimo to'}
          </button>
        </>
      }
    >
      <div className="flex flex-col gap-1.5 text-[12px]" data-testid="operation-guard-text">
        {operation && <p className="text-muted">{operationLabel(operation)}</p>}
        {ask.changes.map((c) => (
          <p key={c.accountId}>
            To zmieni potwierdzone saldo konta {accounts?.find((a) => a.id === c.accountId)?.name ?? '?'} z {plDate(c.date)} o{' '}
            <span className="num">{signedPln(c.delta)} zł</span> i stan bufora.
          </p>
        ))}
        {ask.bankAmount != null && <p>Kwota pochodzi z banku ({plnText(ask.bankAmount)} zł) – po zmianie operacja nie zgodzi się z wyciągiem.</p>}
      </div>
    </Modal>
  )
}

/** A payment of a container of the cargo: a fixed cost (not an envelope's spending) or a periodic fee from its tank. */
function CargoSelect({ value, onChange }: { value: string | null; onChange: (id: string | null) => void }) {
  const containers = useRecordList('containers')
  const shown = containers.filter((c) => !c.archived || c.id === value)
  if (!shown.length && !value) return null
  return (
    <div className="flex items-center gap-2">
      <span className="w-[78px] shrink-0 text-[13px] text-muted">Stała opłata</span>
      <select className="input min-w-0 flex-1" value={value ?? ''} onChange={(e) => onChange(e.currentTarget.value || null)} aria-label="Stała opłata" data-testid="operation-container">
        <option value="">— nie ze stałej opłaty —</option>
        {shown.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
            {c.cycleMonths > 1 ? ' (z odkładki)' : ''}
          </option>
        ))}
        {value && !containers.some((c) => c.id === value) && <option value={value}>(usunięta stała opłata)</option>}
      </select>
    </div>
  )
}

/**
 * An expense paid from a goal's money (T24, N1): it comes out of the goal, not the energy nor an envelope (what the
 * goal lacks – from the shields); a returned purchase goes back to it. The goals that take money and those with money.
 */
function GoalSelect({ value, outgoing, goals, onChange }: { value: string | null; outgoing: boolean; goals: FleetState['goals']; onChange: (id: string | null) => void }) {
  const shown = [...goals.filter((g) => g.takes || g.amount > 0 || g.id === value)].sort((a, b) => Number(b.takes) - Number(a.takes) || a.priority - b.priority)
  if (!shown.length && !value) return null
  const chosen = goals.find((g) => g.id === value)
  return (
    <div className="flex flex-col gap-0.5">
      <div className="flex items-center gap-2">
        <span className="w-[64px] shrink-0 text-[13px] text-muted">Z celu</span>
        <select className="input min-w-0 flex-1" value={value ?? ''} onChange={(e) => onChange(e.currentTarget.value || null)} aria-label="Z pieniędzy celu" data-testid="operation-goal">
          <option value="">— nie z pieniędzy celu —</option>
          {shown.map((g) => (
            <option key={g.id} value={g.id}>
              {g.name} ({plnText(g.amount)} zł{g.takes ? '' : ', archiwum'})
            </option>
          ))}
          {value && !chosen && <option value={value}>(usunięty cel)</option>}
        </select>
      </div>
      {chosen && (
        <span className="pl-[72px] text-[12px] text-dim" data-testid="operation-goal-note">
          {outgoing ? 'Wydatek schodzi z celu – bez budżetu dnia i koperty; czego w celu brakuje, bierze bufor.' : 'Zwrot towaru wraca do celu.'}
        </span>
      )}
    </div>
  )
}

/** A receipt with its line `restId` taking what the others leave of the amount (D2 – `withRest`); no such line – as it is. */
function restOf(r: Transaction, restId: string | null): Transaction {
  if (!restId || !r.splits.some((s) => s.id === restId)) return r
  const sign = Math.sign(r.amount || sum(r.splits.map((s) => s.amount))) || -1
  const amounts = withRest(r.splits.map((s) => ({ amount: sign * s.amount, rest: s.id === restId })), Math.abs(r.amount))
  return { ...r, splits: r.splits.map((s, i) => (s.id === restId ? { ...s, amount: sign * amounts[i]!.amount || 0 } : s)) }
}

/** A split receipt: lines with their own category, a household member's part (D80), or their own goal / cargo container (N-PC-13); the lines sum to the amount. */
function SplitEditor({ t: saved, sign, update, restLine, setRestLine }: { t: Transaction; sign: 1 | -1; update: (fn: (r: Transaction) => Transaction) => void; restLine: string | null; setRestLine: (id: string | null) => void }) {
  const cats = useCategories()
  const knownTags = useKnownTags()
  const containers = useRecordList('containers')
  const fleet = useFleet()
  const goals = useMemo(
    () => [...(fleet?.goals ?? []).filter((g) => g.takes || g.amount > 0)].sort((a, b) => Number(b.takes) - Number(a.takes) || a.priority - b.priority),
    [fleet]
  )
  // Lines whose tags field is open (F17): one with tags shows it always.
  const [tagLines, setTagLines] = useState<ReadonlySet<string>>(() => new Set())
  const compact = useContext(CompactContext)
  // The amount being typed in a line: the rest follows it at once (D2), the record takes both when the field is left.
  const [typing, setTyping] = useState<{ id: string; amount: number } | null>(null)
  const t = useMemo(
    () => (typing ? restOf({ ...saved, splits: saved.splits.map((s) => (s.id === typing.id ? { ...s, amount: typing.amount } : s)) }, typing.id === restLine ? null : restLine) : saved),
    [saved, typing, restLine]
  )
  const root = useRef<HTMLDivElement>(null)
  const rest = useMemo(() => t.amount - sum(t.splits.map((s) => s.amount)), [t])
  const lastAmount = t.splits.at(-1)?.amount ?? 0
  // Lines changed by hand are a receipt of their own: no shared purchase's split is kept for them (D83).
  const setLine = (id: string, p: Partial<Split>) => update((r) => restOf({ ...r, share: null, splits: r.splits.map((s) => (s.id === id ? { ...s, ...p } : s)) }, id === restLine && p.amount != null ? null : restLine))
  const addLine = () => {
    flushSync(() => update((r) => ({ ...r, splits: [...r.splits, { id: newId(), amount: Math.sign(rest) === sign ? rest : 0, categoryId: null, refundable: false, memberId: null, advance: false, note: '' }] })))
    ;[...(root.current?.querySelectorAll<HTMLInputElement>('input[data-field="amount"]') ?? [])].at(-1)?.focus()
  }
  return (
    <div ref={root} className="flex flex-col gap-1.5" data-testid="operation-splits">
      {t.splits.map((s, i) => {
        const shownContainers = containers.filter((c) => !c.archived || c.id === s.containerId)
        return (
          <div
            key={s.id}
            // The phone (przegląd R1 P-2): the amount's track as wide as its field (`--amount-track`, `phone.css`), the category
            // beside it, who pays, tags and removal on a line of their own – five columns left the category a few px.
            className={cx('grid items-center gap-1.5', compact ? 'grid-cols-[calc(var(--amount-track,114px)+24px)_minmax(0,1fr)]' : 'grid-cols-[108px_minmax(0,1fr)_auto_auto_auto]')}
            data-testid="split-line"
          >
            <RestMark on={s.id === restLine && typing?.id !== restLine} amount={s.amount}>
              <AmountField
                value={Math.abs(s.amount)}
                onDraft={(v) => setTyping(v === undefined ? null : { id: s.id, amount: sign * (v ?? 0) })}
                onChange={(v) => {
                  // Typed by hand, the part no longer takes the rest (D2).
                  if (s.id === restLine) setRestLine(null)
                  setLine(s.id, { amount: sign * (v ?? 0) })
                }}
                aria-label={`Kwota części ${i + 1}`}
                data-testid="split-amount"
              />
            </RestMark>
            <CategoryField value={s.categoryId} onChange={(categoryId) => setLine(s.id, { categoryId })} data-testid="split-category" />
            <LineTools compact={compact}>
              <FinancerSelect refundable={s.refundable} memberId={s.memberId} gift={s.gift} onChange={(p) => setLine(s.id, p)} compact testId="split-financer" />
              <button
                type="button"
                className={cx('btn btn-ghost px-1 text-[12px]', (!!s.tags?.length || tagLines.has(s.id)) && 'text-accent')}
                title="Tagi tej części – np. jedna rzecz z paragonu na wyprawę"
                onClick={() => setTagLines((x) => (x.has(s.id) ? new Set([...x].filter((y) => y !== s.id)) : new Set([...x, s.id])))}
                data-testid="split-tags-open"
              >
                #{s.tags?.length ? s.tags.length : ''}
              </button>
              <button
                type="button"
                className="btn btn-ghost px-1"
                title="Usuń część"
                onClick={() =>
                  update((r) => {
                    const splits = r.splits.filter((x) => x.id !== s.id)
                    // One line left: back to a plain operation of that line's category.
                    if (splits.length > 1) return restOf({ ...r, share: null, splits }, restLine)
                    const only = splits[0]
                    return {
                      ...r,
                      share: null,
                      splits: [],
                      categoryId: only?.categoryId ?? r.categoryId,
                      refundable: only?.refundable ?? false,
                      memberId: only?.refundable ? only.memberId : null,
                      gift: only?.refundable && only.gift ? true : undefined,
                      containerId: r.kind === 'expense' ? (only?.containerId ?? r.containerId) : null,
                      goalId: r.kind === 'expense' ? (only?.goalId ?? r.goalId) : null,
                      // The line's tags stay the operation's (F17), its description too (D89).
                      ...(only?.tags?.length ? { tags: withTags(r.tags ?? [], only.tags) } : {}),
                      ...(only?.note.trim() ? { note: r.note.trim() ? `${r.note}\n${only.note.trim()}` : only.note.trim() } : {})
                    }
                  })
                }
              >
                <IconClose size={12} />
              </button>
            </LineTools>
            {/* D89: what this line of the receipt is – the list shows it when the operation has no note of its own. */}
            <div className={cx('col-span-full flex flex-wrap items-center gap-1.5', !compact && 'pl-[114px]')}>
              <TextField commit className="min-w-[140px] flex-1 text-[13px]" value={s.note} onChange={(note) => setLine(s.id, { note })} placeholder="opis części – co to jest…" maxLength={500} aria-label={`Opis części ${i + 1}`} data-testid="split-note" />
              {t.kind === 'expense' && !s.refundable && (shownContainers.length > 0 || !!s.containerId) && (
                <select
                  className="input w-[125px] py-0 text-[12px]"
                  value={s.containerId ?? ''}
                  onChange={(e) => {
                    const containerId = e.currentTarget.value || undefined
                    setLine(s.id, { containerId, ...(containerId ? { goalId: undefined } : {}) })
                  }}
                  aria-label={`Stała opłata części ${i + 1}`}
                  title="Rozlicz tę część ze stałej opłaty"
                  data-testid="split-container"
                >
                  <option value="">— nie ze stałej opłaty —</option>
                  {shownContainers.map((c) => (
                    <option key={c.id} value={c.id}>
                      Stała opłata: {c.name}
                    </option>
                  ))}
                </select>
              )}
              {t.kind === 'expense' && !s.refundable && (goals.length > 0 || !!s.goalId) && (
                <select
                  className="input w-[125px] py-0 text-[12px]"
                  value={s.goalId ?? ''}
                  onChange={(e) => {
                    const goalId = e.currentTarget.value || undefined
                    setLine(s.id, { goalId, ...(goalId ? { containerId: undefined } : {}) })
                  }}
                  aria-label={`Cel części ${i + 1}`}
                  title="Rozlicz tę część z pieniędzy Celu"
                  data-testid="split-goal"
                >
                  <option value="">— nie z celu —</option>
                  {goals.map((g) => (
                    <option key={g.id} value={g.id}>
                      Cel: {g.name}
                    </option>
                  ))}
                </select>
              )}
            </div>
            {(!!s.tags?.length || tagLines.has(s.id)) && (
              <div className={cx('col-span-full', !compact && 'pl-[114px]')}>
                <TagsField value={s.tags ?? []} onChange={(tags) => setLine(s.id, { tags: tags.length ? tags : undefined })} known={knownTags} compact placeholder="tag tej części…" testId="split-tags" />
              </div>
            )}
          </div>
        )
      })}
      <div className="flex flex-wrap items-center gap-2 text-[13px]">
        <button type="button" className="btn" onClick={() => addLine()} data-testid="split-add">
          <IconPlus size={12} /> część
        </button>
        {rest === 0 ? (
          <span className="text-dim">części sumują się do kwoty</span>
        ) : Math.sign(rest) === sign ? (
          <>
            {/* Where the rest goes (B76): the operation's own line – its category (a receipt split before 1.6.4) or none. */}
            <span className="text-accent" data-testid="split-rest">
              nierozdzielone: {plnText(Math.abs(rest))} zł – {t.categoryId ? cats.label(t.categoryId) : 'bez kategorii'}
            </span>
            <button type="button" className="text-accent hover:underline" onClick={() => update((r) => ({ ...r, splits: r.splits.map((s, i) => (i === r.splits.length - 1 ? { ...s, amount: s.amount + rest } : s)) }))} data-testid="split-rest-last">
              do ostatniej części
            </button>
          </>
        ) : (
          <>
            <span className="text-down" data-testid="split-over">
              części przekraczają kwotę o {plnText(Math.abs(rest))} zł
            </span>
            {/* Taken from the last line only while it keeps the operation's direction (B76). */}
            {Math.sign(lastAmount + rest) !== -sign && (
              <button type="button" className="text-accent hover:underline" onClick={() => update((r) => ({ ...r, splits: r.splits.map((s, i) => (i === r.splits.length - 1 ? { ...s, amount: s.amount + rest } : s)) }))} data-testid="split-rest-last">
                odejmij od ostatniej części
              </button>
            )}
          </>
        )}
      </div>
    </div>
  )
}

/**
 * A loan's operation without its loan of Radar (B57): the engine moves only the shields – never income, never a
 * receivable it pays back. Money in with exactly one given loan open: it is likely its repayment – one click links it.
 */
function LoanHint({ t, fleet, loans, readOnly, onPick }: { t: Transaction; fleet: FleetState | null; loans: readonly Loan[]; readOnly: boolean; onPick: (loanId: string) => void }) {
  const open = (fleet?.loans ?? []).filter((l) => l.loan.direction === 'given' && l.open > 0).map((l) => loans.find((x) => x.id === l.loan.id)).filter((l): l is Loan => !!l)
  const likely = t.amount > 0 && open.length === 1 ? open[0]! : null
  return (
    <span className="text-[12px] text-muted" data-testid="operation-loan-hint">
      Bez pożyczki z Nadchodzących liczy się tylko w buforze (nie jako przychód ani należność).
      {likely && (
        <button className="ml-1 text-accent hover:underline" disabled={readOnly} onClick={() => onPick(likely.id)} data-testid="operation-loan-likely">
          zwrot pożyczki „{likely.name}”? przypisz
        </button>
      )}
    </span>
  )
}

/**
 * A transfer between two accounts of the budget (F10, D87): one operation for both sides – what each account gets; one
 * of before 1.7.0 counts on its account only – joined with its other side's operation, or given the other side.
 */
function TransferSides({ t, readOnly, guarded }: { t: Transaction; readOnly: boolean; guarded: (edits: readonly OperationEdit[], run: () => void) => void }) {
  const accounts = useAccounts()
  const transactions = useData((s) => s.records.transactions)
  const legacy = t.kind === 'transfer' && !!t.counterAccountId && !isTwoSided(t)
  // The report of this transfer, if any – only for one of before 1.7.0 (the whole list read once per change of it).
  const issue = useMemo(
    () => (legacy ? (transferIssuesOf(listOf(transactions), useData.getState()).find((i): i is JoinIssue => i.kind !== 'lone' && (i.keep.id === t.id || i.drop.id === t.id)) ?? null) : null),
    [legacy, transactions, t.id]
  )
  const name = (id: string | null) => accounts.find((a) => a.id === id)?.name ?? 'konto spoza listy'
  if (!t.counterAccountId) return null
  if (isTwoSided(t))
    return (
      <p className="text-[13px] text-muted" data-testid="operation-transfer-both">
        Jedna operacja dla obu kont: {signedPln(t.amount)} zł na {name(t.accountId)}, {signedPln(-t.amount)} zł na {name(t.counterAccountId)}
        {t.counterBank ? ` · druga strona z banku${t.counterDate && t.counterDate !== t.date ? ` (${t.counterDate.slice(8, 10)}.${t.counterDate.slice(5, 7)})` : ''}` : ''}.
      </p>
    )
  const other = issue ? (issue.keep.id === t.id ? issue.drop : issue.keep) : null
  return (
    <div className="flex flex-wrap items-center gap-2 text-[13px]" data-testid="operation-transfer-legacy">
      <span className="text-accent">Zapisany dawniej jako jedna strona – liczy się tylko na koncie {name(t.accountId)}.</span>
      {!readOnly &&
        (other ? (
          <button
            type="button"
            className="btn"
            onClick={() =>
              guarded(transferEdits(issue!), () => {
                void joinTransfers([issue!])
                // The operation shown goes when it is the other side of the kept one.
                if (issue!.drop.id === t.id) openOperation(issue!.keep)
              })
            }
            title="Druga strona tego przelewu jest osobną operacją – po połączeniu jedna operacja obejmie oba konta (salda bez zmian)"
            data-testid="operation-transfer-join"
          >
            Połącz z drugą stroną ({other.date.slice(8, 10)}.{other.date.slice(5, 7)}, {name(other.accountId)})
          </button>
        ) : (
          <button
            type="button"
            className="btn"
            onClick={() => guarded(transferEdits({ kind: 'lone', tx: t }), () => addOtherSide(t))}
            title={`Konto ${name(t.counterAccountId)} dostanie kwotę tego przelewu – jego saldo się zmieni`}
            data-testid="operation-transfer-add"
          >
            Dopisz drugą stronę na {name(t.counterAccountId)}
          </button>
        ))}
    </div>
  )
}

/** A split line's who pays, tags and removal: the computer's columns of the line's grid; the phone – a line of their own. */
function LineTools({ compact, children }: { compact: boolean; children: ReactNode }) {
  return compact ? <div className="col-span-full flex min-w-0 items-center gap-1.5">{children}</div> : <>{children}</>
}
