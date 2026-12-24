/**
 * The open file as one short list (W3, D167): what waits for a decision – a shop per row, a category in one click –, what
 * the import recognized by itself and, closed, the file's details (every panel of before). Nothing here is written: a
 * click is a decision of the import (`choices`), kept and remembered by „Importuj” only. What is on the list: `todo.ts`.
 */
import { memo, useEffect, useMemo, useRef, useState, type MouseEvent, type ReactNode } from 'react'
import { memberName } from '@shared/calc/household'
import { plDate } from '@shared/format'
import { FEE_DOUBT_TEXT, feeMatchText } from '@shared/import/fees'
import type { PayeeAsk } from '@shared/import/feePayee'
import { categoryHints, type HintEntry } from '@shared/import/officer'
import { categoryOfJoined, joins, rowDecision, type ImportGroup, type NewRow } from '@shared/import/reconcile'
import { useShallow } from 'zustand/shallow'
import { plnText, signedPln } from '../../components/fields'
import { IconCheck, IconChevronDown, IconChevronRight } from '../../components/icons'
import { ShowMore, cx } from '../../components/ui'
import { countLabel } from '../../lib/format'
import { useOneClick } from '../../lib/oneClick'
import { useData } from '../../store/data'
import { hintIndexNow } from '../../store/officer'
import { useRecordList } from '../../store/records'
import { useMembers } from '../household/actions'
import { CategoryField, useCategories } from '../operations/pickers'
import { previewCounts } from './counts'
import { NewMember } from './NewMember'
import {
  answerFee,
  chooseRow,
  clearGroup,
  decideGroup,
  restOf,
  restsAsked,
  setDetails,
  setImportQuery,
  setNoMerge,
  setRestoreDeleted,
  setSkip,
  surplusAsked,
  useImport,
  useImportGroups,
  usePayeeAsks
} from './state'
import { decides, todoOf, type MaybeRow, type MergeRow, type Recognized, type Todo, type TodoItem } from './todo'
import { choiceText, day, daySpan, nothing, operations, SOURCE_LABEL, useAmountsSwitch } from './words'

/** Rows shown at once (W17). */
const PAGE = 100
/** With the file's details open a longer list starts closed: the details come first, as before. */
const SHORT = 10

const ITEM = 'import-todo-item'

/** The list's one guard of clicks: a row decided gets lower and the next one comes under the pointer (`useOneClick`). */
function useAct(): (e: MouseEvent<HTMLElement>, run: () => unknown) => void {
  const once = useOneClick('import-todo')
  return (e, run) => {
    const item = e.currentTarget.closest<HTMLElement>(`[data-testid="${ITEM}"]`)
    once(e, run)
    // By the keyboard: the button pressed is gone – on to the next decision.
    if (e.detail === 0) focusNext(item)
  }
}

/**
 * The focus to the row's own buttons while it still asks, else to the next waiting row – none: „Importuj”. A shop of
 * „Rozpoznane” is no row of the list (`null`): its focus is its own.
 */
function focusNext(item: HTMLElement | null): void {
  if (!item) return
  setTimeout(() => {
    const all = [...document.querySelectorAll<HTMLElement>(`[data-testid="${ITEM}"]`)]
    const from = Math.max(0, all.indexOf(item))
    const next = [...all.slice(from), ...all.slice(0, from)].find((el) => el.dataset.settled === 'false')
    const to = next?.querySelector<HTMLElement>('button, input') ?? document.querySelector<HTMLElement>('[data-testid="import-run"]')
    to?.focus()
  }, 0)
}

/** The file's details opened at a group's decision (its theme, kind, split, operations) – found by its name. */
function showInDetails(query: string): void {
  setDetails(true)
  setImportQuery(query)
  setTimeout(() => document.querySelector('[data-testid="import-groups"]')?.scrollIntoView({ block: 'start' }), 0)
}

const LINK = 'text-[12px] text-muted hover:text-fg-strong hover:underline'

/** A row of the list: the name and what it is of in one line (wrapped when long), the amount; under them what may be done – or what was decided. */
function ItemRow({ item, name, meta, amount, children }: { item: Pick<TodoItem, 'kind' | 'id' | 'settled'>; name: ReactNode; meta: ReactNode; amount: number; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-2 border-t border-line px-4 py-3" data-testid={ITEM} data-kind={item.kind} data-id={item.id} data-settled={item.settled}>
      <div className="flex items-start gap-4">
        <div className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-3 gap-y-0.5">
          <div className="min-w-0 text-[13px] font-semibold break-words text-fg-strong" data-testid="import-todo-name">
            {name}
          </div>
          <div className="min-w-0 text-[12px] break-words text-muted" data-testid="import-todo-meta">
            {meta}
          </div>
        </div>
        <span className={cx('num shrink-0 text-[13px] font-semibold', amount > 0 ? 'text-up' : 'text-fg-strong')}>{signedPln(amount)} zł</span>
      </div>
      <div className="flex min-w-0 flex-wrap items-center gap-2">{children}</div>
    </div>
  )
}

/** What was decided, with the way back beside it. */
function Settled({ text, onUndo, label = 'Cofnij', testId = 'import-todo-undo' }: { text: string; onUndo: () => unknown; label?: string; testId?: string }) {
  const act = useAct()
  return (
    <>
      <span className="flex min-w-0 items-center gap-1.5 text-[13px] text-fg" data-testid="import-todo-decided">
        <IconCheck size={14} className="shrink-0 text-up" />
        <span className="min-w-0 break-words">{text}</span>
      </span>
      <button type="button" className={LINK} onClick={(e) => act(e, onUndo)} data-testid={testId}>
        {label}
      </button>
    </>
  )
}

/** An answer; `marked` – the one the app has a reason for (a category it only counts as often used – never). */
function Answer({ children, marked = false, title, onClick, testId, category }: { children: ReactNode; marked?: boolean; title?: string; onClick: () => unknown; testId: string; category?: string }) {
  const act = useAct()
  return (
    <button
      type="button"
      className={cx('btn max-w-full', marked && 'border-accent bg-tint font-semibold text-accent')}
      title={title}
      onClick={(e) => act(e, onClick)}
      data-testid={testId}
      data-category={category}
      data-marked={marked || undefined}
    >
      <span className="truncate">{children}</span>
    </button>
  )
}

/** „Inna…”: the category field in the row – a few letters and Enter; Esc closes it. */
function OtherCategory({ onPick, onClose }: { onPick: (categoryId: string) => void; onClose: () => void }) {
  const box = useRef<HTMLSpanElement>(null)
  useEffect(() => box.current?.querySelector('input')?.focus(), [])
  return (
    <span
      ref={box}
      className="flex items-center gap-2"
      onKeyDown={(e) => {
        if (e.key !== 'Escape' || e.defaultPrevented) return
        e.preventDefault()
        onClose()
      }}
    >
      <CategoryField
        className="w-[260px]"
        value={null}
        emptyLabel="— wybierz kategorię —"
        onChange={(id) => {
          if (!id) return
          const item = box.current?.closest<HTMLElement>(`[data-testid="${ITEM}"]`) ?? null
          onPick(id)
          focusNext(item)
        }}
        data-testid="import-todo-other-field"
      />
      <button type="button" className={LINK} onClick={onClose}>
        Anuluj
      </button>
    </span>
  )
}

/** Up to three categories for an operation (`categoryHints`) and „Inna…” – one click each; `more` – beside the open field, `back` – always. */
function CategoryAnswers({ entry, onPick, more, back }: { entry: HintEntry; onPick: (categoryId: string) => void; more?: ReactNode; back?: ReactNode }) {
  const cats = useCategories()
  const rules = useData((s) => s.fi?.settings.import.rules)
  const aliases = useData((s) => s.fi?.settings.import.aliases)
  const hints = useMemo(() => categoryHints(entry, hintIndexNow(), { rules: rules ?? [], aliases: aliases ?? {}, categories: cats }), [entry, rules, aliases, cats])
  // One reason is one suggestion; two last choices that differ – neither.
  const sure = !!hints[0] && hints[0].reason !== 'frequent' && !(hints[0].reason === 'history' && hints[1]?.reason === 'history')
  const [other, setOther] = useState(false)
  const button = useRef<HTMLButtonElement>(null)
  return (
    <>
      {hints.map((h, i) => (
        <Answer key={h.categoryId} marked={i === 0 && sure} title={h.text} onClick={() => onPick(h.categoryId)} testId="import-todo-category" category={h.categoryId}>
          {cats.label(h.categoryId)}
        </Answer>
      ))}
      {other ? (
        <>
          <OtherCategory
            onPick={onPick}
            onClose={() => {
              setOther(false)
              setTimeout(() => button.current?.focus(), 0)
            }}
          />
          {more}
        </>
      ) : (
        <button ref={button} type="button" className="btn btn-ghost text-muted" onClick={() => setOther(true)} data-testid="import-todo-other">
          Inna…
        </button>
      )}
      {back}
    </>
  )
}

/** A row of the file as the hints read it: with the account the file goes to. */
const entryOf = (p: NewRow | MergeRow, accountId: string): HintEntry => ({ ...p.row, accountId })

/** What the bank says of a shop's operations, under its name. */
function useBankText(p: NewRow | MergeRow): string {
  const format = useImport((s) => s.file?.format)
  const category = p.row.category
  if (category && category !== 'Bez kategorii') return `${format === 'csv' || format === 'zrzut' ? 'bank' : 'mBank'}: ${category}`
  return format === 'lista' ? 'mBank nie podał kategorii' : ''
}

const line = (...parts: Array<string | false | null | undefined>): string => parts.filter(Boolean).join(' · ')

const GroupItem = memo(function GroupItem({ id, g, rows, settled }: { id: string; g: ImportGroup; rows: readonly NewRow[]; settled: boolean }) {
  useAmountsSwitch()
  const own = useImport((s) => s.choices.groups[g.group])
  const byTheme = useImport((s) => s.choices.themes[g.theme])
  const skipped = useImport((s) => rows.every((p) => s.choices.skip[p.key]))
  const rest = useImport((s) => restOf([g], s))
  const accountId = useImport((s) => s.accountId)
  const cats = useCategories()
  const members = useMembers()
  const loans = useRecordList('loans')
  // A decision of its theme (made in the details) is changed here as the shop's own.
  const [change, setChange] = useState(false)
  const [refund, setRefund] = useState(false)
  // The newest one: its bank's category, its amount for a rule's condition.
  const p = rows.reduce((a, b) => (b.row.date > a.row.date ? b : a))
  const entry = useMemo(() => entryOf(p, accountId), [p, accountId])
  const bank = useBankText(p)
  const decision = own ?? byTheme
  const conflict = g.direction === 'out' && g.reason.startsWith('ostatnio raz')
  const title = rows.length === 1 && p.row.title && p.row.title !== g.label ? `„${p.row.title}”` : ''
  const askedRest = (rest ?? 0) > 0
  const member = memberName((own ?? g.proposed).memberId, members)
  const inDetails = (
    <button
      type="button"
      className="btn btn-ghost text-muted"
      title="Zakup dla kogoś, wspólny zakup, przelew własny, pożyczka – w szczegółach pliku"
      onClick={() => showInDetails(g.label)}
      data-testid="import-todo-details"
    >
      {g.direction === 'out' ? 'To nie zwykły wydatek…' : 'Inna…'}
    </button>
  )
  const pick = (categoryId: string) => {
    setChange(false)
    setRefund(false)
    decideGroup(g.group, { ...nothing(g.direction), kind: 'expense', categoryId })
  }
  return (
    <ItemRow
      item={{ kind: 'group', id, settled }}
      name={g.label}
      meta={line(rows.length > 1 && operations(rows.length), daySpan(...spanOf(rows)), title, askedRest ? `wpłata od: ${member}` : conflict ? g.reason : g.direction === 'out' ? bank : '')}
      amount={rows.reduce((s, x) => s + x.row.amount, 0)}
    >
      {skipped ? (
        <Settled text="nie importuję" onUndo={() => setSkip(rows.map((x) => x.key), false)} />
      ) : askedRest ? (
        <>
          <span className="text-[13px] text-fg" data-testid="import-todo-rest">
            {(rest ?? 0) < rows.reduce((s, x) => s + x.row.amount, 0) ? 'Po spłacie długu zostaje' : 'Nie ma długu do spłaty – zostaje'} {plnText(rest ?? 0)} zł:
          </span>
          <Answer onClick={() => decideGroup(g.group, { ...(own ?? g.proposed), advance: true })} testId="import-todo-rest-advance" title="Zapamiętam dla tej osoby">
            Zaliczka na przyszłość
          </Answer>
          <Answer onClick={() => decideGroup(g.group, { ...(own ?? g.proposed), advance: false })} testId="import-todo-rest-income" title="Zapamiętam dla tej osoby">
            Przychód
          </Answer>
          {own && (
            <button type="button" className={LINK} onClick={() => clearGroup(g.group)} data-testid="import-todo-undo">
              Cofnij
            </button>
          )}
        </>
      ) : settled && !change ? (
        decision && decides(decision) ? (
          own ? (
            <Settled text={choiceText(own, g.direction, (c) => cats.label(c), members, loans)} onUndo={() => clearGroup(g.group)} />
          ) : (
            <Settled text={choiceText(decision, g.direction, (c) => cats.label(c), members, loans)} onUndo={() => setChange(true)} label="Zmień" />
          )
        ) : (
          <Settled text="osobna decyzja każdej operacji" onUndo={() => rows.forEach((x) => chooseRow(x.key, null))} />
        )
      ) : g.direction === 'out' ? (
        <CategoryAnswers entry={entry} onPick={pick} more={inDetails} />
      ) : refund ? (
        <CategoryAnswers entry={entry} onPick={pick} back={<BackLink onClick={() => setRefund(false)} />} />
      ) : (
        <>
          <Answer onClick={() => decideGroup(g.group, nothing('in'))} testId="import-todo-income">
            Przychód
          </Answer>
          <button type="button" className="btn" onClick={() => setRefund(true)} data-testid="import-todo-refund">
            Zwrot za zakupy…
          </button>
          <NewMember g={g} choice={decision ?? g.proposed} className="btn" />
          {inDetails}
        </>
      )}
    </ItemRow>
  )
})

const BackLink = ({ onClick }: { onClick: () => void }) => (
  <button type="button" className={LINK} onClick={onClick}>
    Wróć
  </button>
)

const spanOf = (rows: ReadonlyArray<NewRow | MergeRow>): [string, string] => {
  const days = rows.map((p) => p.row.date).sort()
  return [days[0]!, days.at(-1)!]
}

/** Entries typed by hand without a category, joined with the bank's rows that give none (T995): described here. */
const JoinedItem = memo(function JoinedItem({ id, label, rows, settled }: { id: string; label: string; rows: readonly MergeRow[]; settled: boolean }) {
  useAmountsSwitch()
  const accountId = useImport((s) => s.accountId)
  const chosen = useImport((s) => s.choices.rows[rows[0]!.key])
  const cats = useCategories()
  const entry = useMemo(() => entryOf(rows[0]!, accountId), [rows, accountId])
  const bank = useBankText(rows[0]!)
  return (
    <ItemRow item={{ kind: 'joined', id, settled }} name={label} meta={line(rows.length > 1 && operations(rows.length), daySpan(...spanOf(rows)), 'Twój wpis bez kategorii', bank)} amount={rows.reduce((s, p) => s + p.row.amount, 0)}>
      {settled ? (
        <Settled text={cats.label(chosen?.categoryId ?? null)} onUndo={() => rows.forEach((p) => chooseRow(p.key, null))} />
      ) : (
        <CategoryAnswers entry={entry} onPick={(categoryId) => rows.forEach((p) => chooseRow(p.key, { ...nothing('out'), categoryId }))} />
      )}
    </ItemRow>
  )
})

/** An entry typed by hand maybe the same as the bank's row: „To samo” / „Zostaw obie”; then its category, when it has none. */
const SameItem = memo(function SameItem({ id, p, lacks, settled }: { id: string; p: MergeRow; lacks: boolean; settled: boolean }) {
  useAmountsSwitch()
  const act = useAct()
  const said = useImport((s) => s.choices.noMerge[p.key])
  const joined = useImport((s) => joins(p, s.choices))
  const chosen = useImport((s) => s.choices.rows[p.key])
  const accountId = useImport((s) => s.accountId)
  const cats = useCategories()
  const entry = useMemo(() => entryOf(p, accountId), [p, accountId])
  const bankName = p.row.counterparty || p.row.description
  const why = p.fee ? `${feeMatchText(p.fee)}${p.fee.doubt ? `: ${FEE_DOUBT_TEXT[p.fee.doubt]}` : ''}` : p.loose === 'name' ? 'inna nazwa' : ''
  const amount = p.tx.amount !== p.row.amount ? `wpis ${plnText(p.tx.amount)} zł` : ''
  const waits = p.ask && said === undefined
  return (
    <ItemRow
      item={{ kind: 'same', id, settled }}
      name={p.tx.counterparty || '(bez kontrahenta)'}
      meta={line('możliwy duplikat', `Twój wpis ${day(p.tx.date)}, w banku ${day(p.row.date)}: ${bankName}`, why, amount)}
      amount={p.row.amount}
    >
      {waits ? (
        <>
          <Answer onClick={() => setNoMerge(p.key, false)} testId="import-todo-same" title="Bank uzupełni Twój wpis – nic nie wejdzie drugi raz">
            To samo
          </Answer>
          <Answer onClick={() => setNoMerge(p.key, true)} testId="import-todo-both" title="Dwie różne operacje – ta z banku wejdzie jako nowa">
            Zostaw obie
          </Answer>
        </>
      ) : (
        <>
          <span className="flex items-center gap-1.5 text-[13px] text-fg" data-testid="import-todo-decided">
            <IconCheck size={14} className="shrink-0 text-up" />
            {joined ? 'to samo – połączone z Twoim wpisem' : 'zostaną obie operacje'}
          </span>
          {p.ask ? (
            <button type="button" className={LINK} onClick={(e) => act(e, () => setNoMerge(p.key, null))} data-testid="import-todo-undo">
              Cofnij
            </button>
          ) : (
            // Joined by the app itself: the other way in the same place.
            <button type="button" className={LINK} onClick={(e) => act(e, () => setNoMerge(p.key, joined ? true : null))} data-testid={joined ? 'import-todo-both' : 'import-todo-same'}>
              {joined ? 'Zostaw obie' : 'To samo'}
            </button>
          )}
          {lacks &&
            (chosen && decides(chosen) ? (
              <Settled text={`${joined ? '' : `${bankName}: `}${cats.label(chosen.categoryId)}`} onUndo={() => chooseRow(p.key, null)} testId="import-todo-category-undo" />
            ) : (
              <span className="flex min-w-0 basis-full flex-wrap items-center gap-2">
                {/* The row's name is my entry's: the new operation beside it is the bank's. */}
                {!joined && <span className="min-w-0 break-words text-[13px] text-fg">{bankName}:</span>}
                <CategoryAnswers entry={entry} onPick={(categoryId) => chooseRow(p.key, { ...nothing(p.row.amount < 0 ? 'out' : 'in'), kind: 'expense', categoryId })} />
              </span>
            ))}
        </>
      )}
    </ItemRow>
  )
})

/** A screenshot's row maybe in the budget already (T810): left out until said it is another operation. */
const MaybeItem = memo(function MaybeItem({ id, p, settled }: { id: string; p: MaybeRow; settled: boolean }) {
  useAmountsSwitch()
  const taken = useImport((s) => s.choices.restoreDeleted[p.key])
  return (
    <ItemRow
      item={{ kind: 'maybe', id, settled }}
      name={p.row.counterparty || p.row.description}
      meta={line('może już w budżecie', `w budżecie ${day(p.tx.date)}: ${p.tx.counterparty || '(bez kontrahenta)'}, na zrzucie ${day(p.row.date)}`)}
      amount={p.row.amount}
    >
      {settled ? (
        <Settled text={!taken ? 'to samo – nie wejdzie drugi raz' : p.join ? (p.join.side ? 'druga strona przelewu – połączone' : 'połączone z Twoim wpisem') : 'zostaną obie operacje'} onUndo={() => setRestoreDeleted(p.key, null)} />
      ) : (
        <>
          <Answer onClick={() => setRestoreDeleted(p.key, false)} testId="import-todo-same" title="Ta operacja już jest – nie wejdzie drugi raz">
            To samo
          </Answer>
          <Answer
            onClick={() => setRestoreDeleted(p.key, true)}
            testId="import-todo-both"
            title={p.join ? `Połączy się z ${p.join.side ? 'drugą stroną przelewu' : `wpisem ręcznym ${p.join.tx.counterparty || '(bez kontrahenta)'} ${day(p.join.tx.date)}`}` : 'Dwie różne operacje – ta ze zrzutu wejdzie jako nowa'}
          >
            Zostaw obie
          </Answer>
        </>
      )}
    </ItemRow>
  )
})

/** A payment that may be a fixed fee's of a payee not known yet (A4). */
const FeeItem = memo(function FeeItem({ ask, rows, settled }: { ask: PayeeAsk; rows: readonly NewRow[]; settled: boolean }) {
  useAmountsSwitch()
  const answer = useImport((s) => s.choices.fees?.[ask.id])
  const skipped = useImport((s) => rows.every((p) => s.choices.skip[p.key]))
  return (
    <ItemRow
      item={{ kind: 'fee', id: ask.id, settled }}
      name={
        <>
          <span className="num">{plnText(Math.abs(ask.amount))} zł</span> · {ask.payee}: to stała opłata „{ask.name}”?
        </>
      }
      meta={line(rows.length > 1 && operations(rows.length), daySpan(...spanOf(rows)), `termin opłaty ${plDate(ask.due)}`)}
      amount={rows.reduce((s, p) => s + p.row.amount, 0)}
    >
      {skipped ? (
        <Settled text="nie importuję" onUndo={() => setSkip(rows.map((p) => p.key), false)} />
      ) : answer === undefined ? (
        <>
          <Answer onClick={() => answerFee(ask.id, true)} testId="import-todo-fee-yes" title="Połączę płatność z tą opłatą i zapamiętam odbiorcę">
            Tak
          </Answer>
          <Answer onClick={() => answerFee(ask.id, false)} testId="import-todo-fee-no" title="Zwykły wydatek – o tę parę już nie zapytam">
            Nie
          </Answer>
        </>
      ) : (
        <Settled text={answer ? `stała opłata „${ask.name}” – zapamiętam odbiorcę` : 'nie – zwykły wydatek'} onUndo={() => answerFee(ask.id, null)} />
      )}
    </ItemRow>
  )
})

/** Others' rest in „w tym za” (D102): its lines are in the details. */
const SurplusItem = memo(function SurplusItem({ id, g, settled }: { id: string; g: ImportGroup; settled: boolean }) {
  useAmountsSwitch()
  return (
    <ItemRow item={{ kind: 'surplus', id, settled }} name={g.label} meta={line(g.rows.length > 1 && operations(g.rows.length), daySpan(g.from, g.to), 'reszta pieniędzy innych osób w tej wpłacie: zaliczka czy przychód?')} amount={g.sum}>
      <button type="button" className="btn" onClick={() => showInDetails(g.label)} data-testid="import-todo-details">
        Odpowiedz w szczegółach
      </button>
    </ItemRow>
  )
})

function Item({ i }: { i: TodoItem }) {
  if (i.kind === 'fee') return <FeeItem ask={i.ask} rows={i.rows} settled={i.settled} />
  if (i.kind === 'same') return <SameItem id={i.id} p={i.p} lacks={i.lacks} settled={i.settled} />
  if (i.kind === 'maybe') return <MaybeItem id={i.id} p={i.p} settled={i.settled} />
  if (i.kind === 'joined') return <JoinedItem id={i.id} label={i.label} rows={i.rows} settled={i.settled} />
  if (i.kind === 'surplus') return <SurplusItem id={i.id} g={i.g} settled={i.settled} />
  return <GroupItem id={i.id} g={i.g} rows={i.rows} settled={i.settled} />
}

/** A shop the import recognized: what it comes in as, why, and the way to change it. */
const RecognizedRow = memo(function RecognizedRow({ g, rows }: { g: ImportGroup; rows: readonly NewRow[] }) {
  useAmountsSwitch()
  const own = useImport((s) => s.choices.groups[g.group])
  const byTheme = useImport((s) => s.choices.themes[g.theme])
  const skipped = useImport((s) => rows.every((p) => s.choices.skip[p.key]))
  const mixed = useImport((s) => rows.some((p) => s.choices.rows[p.key]))
  const fee = useData((s) => (g.containerId ? s.records.containers[g.containerId]?.record.name : undefined))
  const cats = useCategories()
  const members = useMembers()
  const loans = useRecordList('loans')
  const [change, setChange] = useState(false)
  // The field gone (a category chosen, Esc), the focus comes back to the button that opened it.
  const changeButton = useRef<HTMLButtonElement>(null)
  const closeChange = () => {
    setChange(false)
    setTimeout(() => changeButton.current?.focus(), 0)
  }
  const c = own ?? byTheme ?? g.proposed
  const what = choiceText(c, g.direction, (id) => cats.label(id), members, loans)
  // Only the category changes here; anything else is the details'.
  const plain = c.kind === 'expense' && !c.refundable && !c.share && !g.containerId
  return (
    <div className="flex flex-col gap-1.5 border-t border-line/60 py-2" data-testid="import-recognized-row" data-group={g.group} data-label={g.label}>
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
        <span className={cx('min-w-0 break-words text-fg-strong', skipped && 'line-through opacity-60')}>{g.label}</span>
        <span className="text-[12px] text-muted">{line(rows.length > 1 && operations(rows.length), daySpan(...spanOf(rows)))}</span>
        <span className="flex-1" />
        <span className={cx('num', rows[0]!.row.amount > 0 ? 'text-up' : 'text-fg-strong')}>{signedPln(rows.reduce((s, p) => s + p.row.amount, 0))} zł</span>
      </div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px]">
        <span className="min-w-0 break-words text-fg" data-testid="import-recognized-what">
          {skipped ? 'nie importuję' : fee && !own && !byTheme ? `stała opłata „${fee}” · ${what}` : what}
          <span className="text-muted">
            {' · '}
            {own ? 'Twoja decyzja' : byTheme ? 'jak temat' : SOURCE_LABEL[g.source]}
            {mixed ? ' · część operacji osobno' : ''}
          </span>
        </span>
        {!change && (
          <button ref={changeButton} type="button" className="text-accent hover:underline" onClick={() => (plain ? setChange(true) : showInDetails(g.label))} data-testid="import-recognized-change">
            Zmień
          </button>
        )}
        {own && !change && (
          <button type="button" className={LINK} onClick={() => clearGroup(g.group)} data-testid="import-recognized-undo">
            Cofnij
          </button>
        )}
      </div>
      {change && (
        <OtherCategory
          onClose={closeChange}
          onPick={(categoryId) => {
            closeChange()
            decideGroup(g.group, { ...c, categoryId })
          }}
        />
      )}
    </div>
  )
})

/** An entry typed by hand the import joins with its row of the bank – surely the same one. */
const RecognizedJoin = memo(function RecognizedJoin({ p }: { p: MergeRow }) {
  useAmountsSwitch()
  const choices = useImport((s) => s.choices)
  const groups = useImportGroups()
  const cats = useCategories()
  const members = useMembers()
  const loans = useRecordList('loans')
  const joined = joins(p, choices)
  const themes = useMemo(() => new Map(groups.map((g) => [g.group, g.theme])), [groups])
  const given = categoryOfJoined(p, choices, themes)
  return (
    <div className="flex flex-col gap-0.5 border-t border-line/60 py-2" data-testid="import-recognized-join" data-joined={joined}>
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
        <span className="min-w-0 break-words text-fg-strong">{p.tx.counterparty || '(bez kontrahenta)'}</span>
        <span className="text-[12px] text-muted">
          Twój wpis {day(p.tx.date)}, w banku {day(p.row.date)}: {p.row.counterparty || p.row.description}
        </span>
        <span className="flex-1" />
        <span className={cx('num', p.row.amount > 0 ? 'text-up' : 'text-fg-strong')}>{signedPln(p.row.amount)} zł</span>
      </div>
      <div className="flex flex-wrap items-center gap-x-3 text-[12px]">
        <span className="min-w-0 break-words text-fg">
          {joined
            ? `połączone z Twoim wpisem${given ? ` · ${cats.label(given)} (z pliku)` : p.tx.categoryId ? ` · ${cats.label(p.tx.categoryId)}` : ''}`
            : `osobno – wejdzie jako: ${choiceText(rowDecision(p, choices, themes).c, p.row.amount < 0 ? 'out' : 'in', (id) => cats.label(id), members, loans)}`}
        </span>
        <button type="button" className={LINK} onClick={() => setNoMerge(p.key, joined ? true : null)} data-testid="import-recognized-apart">
          {joined ? 'Zostaw obie' : 'To samo'}
        </button>
      </div>
    </div>
  )
})

/** What else goes in: said in words, changed in the details. */
function otherTexts(o: Recognized['other']): string[] {
  return [
    o.sides && countLabel(o.sides, 'druga strona przelewu między kontami', 'drugie strony przelewów między kontami', 'drugich stron przelewów między kontami'),
    o.apart && `${countLabel(o.apart, 'strona przelewu', 'strony przelewów', 'stron przelewów')} jako osobna operacja`,
    o.settled && countLabel(o.settled, 'nierozliczona teraz rozliczona', 'nierozliczone teraz rozliczone', 'nierozliczonych teraz rozliczonych'),
    o.moved && countLabel(o.moved, 'przeniesiona z innego konta', 'przeniesione z innego konta', 'przeniesionych z innego konta'),
    o.copies && countLabel(o.copies, 'kopia z innego konta do usunięcia', 'kopie z innego konta do usunięcia', 'kopii z innego konta do usunięcia'),
    o.removed && countLabel(o.removed, 'nierozliczona do usunięcia', 'nierozliczone do usunięcia', 'nierozliczonych do usunięcia')
  ].filter((x): x is string => !!x)
}

function RecognizedList({ r }: { r: Recognized }) {
  const [limit, setLimit] = useState(PAGE)
  const others = otherTexts(r.other)
  const shown = r.groups.slice(0, limit)
  const joined = r.joined.slice(0, Math.max(0, limit - r.groups.length))
  return (
    <div className="flex flex-col px-4 pb-3 text-[13px]" data-testid="import-recognized">
      {shown.map(({ g, rows }) => (
        <RecognizedRow key={g.group} g={g} rows={rows} />
      ))}
      {joined.map((p) => (
        <RecognizedJoin key={p.key} p={p} />
      ))}
      <ShowMore page={PAGE} shown={limit} total={r.groups.length + r.joined.length} onMore={() => setLimit(limit + PAGE)} testId="import-recognized-more" />
      {others.length > 0 && (
        <p className="border-t border-line/60 pt-2 text-[12px] text-muted" data-testid="import-recognized-other">
          {others.join(', ')} – w szczegółach pliku.
        </p>
      )}
      {!r.count && !r.groups.length && <p className="border-t border-line/60 pt-2 text-[12px] text-muted">Nic więcej nie wejdzie z tego pliku.</p>}
    </div>
  )
}

/** A closed row of the card: the arrow, its name, a word at the right. */
function FoldRow({ open, onToggle, label, right, testId }: { open: boolean; onToggle: () => void; label: string; right?: string; testId: string }) {
  return (
    <button type="button" className="flex min-h-[44px] w-full items-center gap-2 border-t border-line px-4 py-2 text-left text-[13px] text-fg-strong hover:bg-hover" onClick={onToggle} aria-expanded={open} data-testid={testId}>
      {open ? <IconChevronDown size={14} className="shrink-0 text-muted" /> : <IconChevronRight size={14} className="shrink-0 text-muted" />}
      <span className="shrink-0">{label}</span>
      <span className="flex-1" />
      {right && <span className="min-w-0 truncate text-[12px] text-muted">{right}</span>}
    </button>
  )
}

const NO_RESTS: ReadonlyMap<string, number> = new Map()
const NO_GROUPS: ReadonlySet<string> = new Set()

/** The list of the open file: once per plan, decisions and what the members' money reads. */
function useTodo(): Todo | null {
  const { plan, choices } = useImport(useShallow((s) => ({ plan: s.plan, choices: s.choices })))
  const groups = useImportGroups()
  const asks = usePayeeAsks()
  const household = useData((s) => s.fi?.settings.household)
  const balances = useData((s) => s.records.balances)
  return useMemo(
    () => (plan ? todoOf({ plan, choices, groups, asks, rests: household ? restsAsked(plan, choices) : NO_RESTS, surplus: household ? surplusAsked(groups, choices) : NO_GROUPS }) : null),
    // `balances` – the members' debts are read through it (`restsAsked`).
    [plan, choices, groups, asks, household, balances]
  )
}

/** „20 operacji w pliku: 17 do zapisania, 3 już wczytane”: every operation of the file is in one part of the sentence. */
export function FileSentence() {
  const { plan, choices } = useImport(useShallow((s) => ({ plan: s.plan, choices: s.choices })))
  const parts = useMemo(() => {
    if (!plan) return []
    const c = previewCounts(plan, choices)
    // Copies on another account and the vanished ones are no operations of the file: said among the recognized.
    const saved = c.total - c.removed - c.copies
    const deleted = plan.rows.filter((p) => p.status === 'deleted').length - c.restored
    return [
      saved && `${saved} do zapisania`,
      c.known - c.settledFlags && countLabel(c.known - c.settledFlags, 'już wczytana', 'już wczytane', 'już wczytanych'),
      c.maybe && `${c.maybe} może już w budżecie`,
      deleted && countLabel(deleted, 'usunięta przez Ciebie wcześniej', 'usunięte przez Ciebie wcześniej', 'usuniętych przez Ciebie wcześniej'),
      c.excluded && countLabel(c.excluded, 'pominięta', 'pominięte', 'pominiętych')
    ].filter((x): x is string => !!x)
  }, [plan, choices])
  if (!plan) return null
  return (
    <p className="min-w-0 text-[13px] text-fg" data-testid="import-sentence">
      <b className="text-fg-strong">{operations(plan.rows.length)} {plan.format === 'zrzut' ? 'na zrzucie' : 'w pliku'}{parts.length ? ':' : ''}</b> {parts.join(', ')}
    </p>
  )
}

/** The card: „Do decyzji”, „Rozpoznane”, „Szczegóły pliku”. `locked` – the details cannot be closed now (a question of the file itself stands there). */
export function TodoCard({ details, locked }: { details: boolean; locked: boolean }) {
  const todo = useTodo()
  const fileName = useImport((s) => s.fileName)
  const file = useImport((s) => s.file)
  const [limit, setLimit] = useState(PAGE)
  const [recognized, setRecognized] = useState(false)
  // Opened or closed by the user; null – by itself: a long list closed under open details.
  const [list, setList] = useState<boolean | null>(null)
  useEffect(() => {
    setLimit(PAGE)
    setRecognized(false)
    setList(null)
  }, [file])
  if (!todo) return null
  const { items, open, recognized: r } = todo
  const long = items.length > SHORT
  const shown = list ?? !(long && details)
  return (
    <section className="min-w-0 rounded-lg border border-line bg-panel" data-testid="import-todo" data-open={open} data-items={items.length}>
      <header className="flex min-h-[44px] flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2">
        {long && (
          <button type="button" className="btn btn-ghost -ml-2 h-7 px-1" onClick={() => setList(!shown)} aria-expanded={shown} aria-label={shown ? 'Zwiń listę' : 'Pokaż listę'} data-testid="import-todo-toggle">
            {shown ? <IconChevronDown size={14} /> : <IconChevronRight size={14} />}
          </button>
        )}
        <h2 className="text-[16px] font-semibold text-fg-strong" data-testid="import-todo-title">
          Do decyzji ({open})
        </h2>
        <span className="flex-1" />
        {open > 0 && shown && <span className="text-[12px] text-muted">Kliknij kategorię. Wybór zapamięta się dla następnych plików.</span>}
      </header>
      {shown && items.slice(0, limit).map((i) => <Item key={i.id} i={i} />)}
      {shown && items.length > limit && (
        <div className="border-t border-line px-4 py-2">
          <ShowMore page={PAGE} shown={limit} total={items.length} onMore={() => setLimit(limit + PAGE)} testId="import-todo-more" />
        </div>
      )}
      {!items.length && (
        <p className="px-4 pb-3 text-[13px] text-muted" data-testid="import-todo-none">
          {r.count ? 'Wszystkie operacje do zapisania są rozpoznane.' : 'Nic nowego do zapisania.'}
        </p>
      )}
      <FoldRow open={recognized} onToggle={() => setRecognized(!recognized)} label={`Rozpoznane (${r.count})`} testId="import-recognized-toggle" />
      {recognized && <RecognizedList key={fileName} r={r} />}
      <FoldRow open={details} onToggle={() => !locked && setDetails(!details)} label="Szczegóły pliku" right={fileName ?? undefined} testId="import-details-toggle" />
    </section>
  )
}
