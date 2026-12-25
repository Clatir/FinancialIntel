import { useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import type { QuickAction, QuickData, QuickResult, QuickTemplate } from '@shared/api'
import { addDays, inClockWindow, warsawNow } from '@shared/calc/dates'
import { impulseAmount } from '@shared/calc/operations'
import { dm } from '@shared/calc/briefing'
import { followShop, isUnusual, NO_HINT, noFill, SHOP_SOURCE_LABEL, shopHint, shopKey, type ShopFill, type ShopHint } from '@shared/calc/shops'
import { hintChanges, manualRuleHint, ruleHintText, type RuleHint } from '@shared/import/officer'
import { fold } from '@shared/fold'
import { deepEqual } from '@shared/merge'
import { newId } from '@shared/ids'
import type { Share } from '@shared/schema'
import { shareAmounts, shareComplete, startShare } from '@shared/calc/share'
import { ShareEditor } from '../household/ShareEditor'
import { TagsField } from '../../components/TagsField'
import { hashTags, tagKey, withoutHashTags, withTags } from '@shared/calc/tags'
import { quickPartLines, quickShareAs, quickSurplusInput, restToChoose, senderOwn, withRest } from '@shared/calc/quick'
import { debtShares, evenShares, surplusView, type SurplusAs, type SurplusShare, type SurplusView } from '@shared/calc/household'
import { AMOUNT_MASK, AmountField, DateField, plnText, setAmountsHidden, TimeField } from '../../components/fields'
import { CompactContext, LimitHint, Segmented, cx } from '../../components/ui'
import { ownsEscape } from '../../components/AnchoredList'
import { IconClose, IconImage } from '../../components/icons'
import { closedNow, useEchoGuard } from '../../lib/afterClose'
import { api } from '../../lib/api'
import { useOneClick } from '../../lib/oneClick'
import type { QuickDraft } from '../../store/quickHost'
import { useUi } from '../../store/ui'
import { completeName } from './complete'
import { partsOfDraft } from './draftOf'
import { fieldWords } from './fieldWords'
import { KindSwitch } from './KindSwitch'
import { storedMore, storeMore } from './moreFields'
import { newShopCategories } from './newShop'
import { NIGHT_REFUSAL, NIGHT_WHY, nightConfirm } from './nightWords'
import { quickPreview } from './preview'
import { quickHidden } from './sheet'
import { ForeignField } from '../operations/ForeignField'
import { CategoryCombobox } from '../operations/CategoryCombobox'
import { SplitMenu } from '../operations/SplitMenu'
import { CounterpartyField } from '../operations/CounterpartyField'
import { RestMark } from '../operations/RestMark'
import { suggestCounterparties, type CategoryChoice } from '../operations/pick'
import { currencyRefusal, DEFAULT_CURRENCY } from '@shared/foreign'

type Kind = QuickDraft['kind']
interface Line {
  amount: number
  categoryId: string | null
  refundable: boolean
  /** Who finances the line (D80); null with `refundable` = the first member. */
  memberId: string | null
  /** Their gift (D83): nobody owes it. */
  gift?: boolean
  /** Takes what the others leave of the receipt (D2 – `withRest`), until its amount is typed. */
  rest?: boolean
  /** Its category is the draft's – the shop's guess it was split from (D1), until one is chosen. */
  guess?: boolean
}

/** In the quiet hours („23:00”–„05:00”)? */
const inNight = (time: string | null | undefined, data: Pick<QuickData, 'quietHours'> | null): boolean => !!time && !!data && inClockWindow(time, data.quietHours.from, data.quietHours.to)

/**
 * A fresh draft: today and now – or the opening's day without an hour (`QuickData.draftDay`, D142 – as „wczoraj”). In the
 * quiet hours without an hour too (D167 P1): a purchase of the day written at night is no purchase at night – only an hour
 * typed is asked about.
 */
export const blank = (data: QuickData | null): QuickDraft => {
  const now = warsawNow()
  const day = data?.draftDay ?? null
  const [date, time] = day ? [day, null] : [now.date, inNight(now.time, data) ? null : now.time]
  return { id: newId(), kind: 'expense', amount: 0, categoryId: null, accountId: data?.accountId ?? '', date, time, counterparty: '', note: '', impulse: null, logNote: '', household: false, memberId: null, advance: false, gift: false, splits: [] }
}

/**
 * New data of the same opening (the folder's change, the answer to „Zapisz i następny”): the opening's day (`draftDay`,
 * D142) stays with it – its fresh drafts („Wyczyść”, a template) are of that day still –, and so does that the evening asked
 * for it; data of a new opening says its own.
 */
export const keptDay = (prev: QuickData | null, fresh: QuickData | null): QuickData | null =>
  fresh && prev?.draftDay && fresh.draftDay === undefined ? { ...fresh, draftDay: prev.draftDay, fromEvening: prev.fromEvening } : fresh

/** Is „Przypomnij za 30 min” at the entry's top (T2)? Opened for an evening that is still open – no expense of its day yet. */
export const snoozable = (data: QuickData | null): boolean => !!data?.fromEvening && !!data.evening && data.evening === data.draftDay

/** The window's draft: what is sent (`QuickDraft`) and who filled its category and account – the shop or the user (D1). */
type Draft = QuickDraft & { fill: ShopFill }

const freshDraft = (data: QuickData | null, accountId?: string): Draft => {
  const d = blank(data)
  const account = accountId || d.accountId
  return { ...d, accountId: account, fill: noFill(account) }
}

/** The shop of a draft: its name without the „#słowo” (F17). */
const shopOf = (d: Pick<QuickDraft, 'counterparty'>, data: Pick<QuickData, 'aliases'>): string => shopKey(withoutHashTags(d.counterparty), data.aliases)

/** What the shop of a purchase gives it (D1): the category (a rule „także dla wpisów ręcznych”, the last one there…), the account. */
const hintOf = (d: Draft, data: QuickData): ShopHint =>
  d.kind === 'income'
    ? NO_HINT
    : shopHint(
        {
          counterparty: withoutHashTags(d.counterparty),
          title: withoutHashTags(d.note),
          amount: d.amount,
          accountId: d.fill.account === 'hand' ? d.accountId : d.fill.baseAccount,
          accountByHand: d.fill.account === 'hand'
        },
        { lastByBrand: data.lastByBrand, accounts: data.shopAccounts ?? {}, rules: data.rules, aliases: data.aliases, members: data.members, usable: (id) => data.categories.some((c) => c.id === id) }
      )

/** The draft with its category and account following the shop, whatever changed in it (D1 – `followShop`). */
const followed = (d: Draft, data: QuickData | null): Draft => (data ? { ...d, ...followShop(d, d.fill, hintOf(d, data), shopOf(d, data)) } : d)

/** All that is typed in the window: the draft and what stands beside it. */
interface Form {
  d: Draft
  lines: Line[]
  /** A purchase financed by several people (D83, „Wspólnie”). */
  share: Share | null
  /** Others' money in a member's transfer (D81, „w tym za …”), by member. */
  shares: Record<string, number>
  /** D102: a member's surplus goal ('income' | 'advance'), chosen explicitly by user. */
  shareAs: Record<string, { as: SurplusAs; chosen: boolean }>
  /** The part repaying a loan given (D100, T359 – whoever sent it). */
  loan: QuickLoan | null
  nightOk: boolean
  /** The amount is the last opening's, not typed since: a tile takes the shop, „Zapisz” alone saves it (W2). */
  oldAmount: boolean
}

const formOf = (d: Draft, rest: Partial<Omit<Form, 'd'>> = {}): Form => ({ d, lines: [], share: null, shares: {}, shareAs: {}, loan: null, nightOk: false, oldAmount: false, ...rest })

/** A saved entry to correct (P5): as it was typed – its category and account stay until its shop is another one (D1). */
function savedForm(draft: QuickDraft, data: QuickData): Form {
  const { splits, share, shares, loanPart, ...d } = draft
  return formOf(
    { ...d, splits: [], fill: { ...noFill(d.accountId), given: shopOf(d, data) } },
    {
      lines: splits.map((x) => ({ amount: x.amount, categoryId: x.categoryId, refundable: x.refundable, memberId: x.memberId ?? null, gift: !!x.gift })),
      share: share ?? null,
      ...partsOfDraft(shares),
      loan: loanPart ? { loanId: loanPart.loanId, amount: loanPart.amount } : null,
      // Its night was confirmed when it was saved.
      nightOk: !!d.logNote.trim()
    }
  )
}

/** A draft closed unsaved (Esc, the tray, the shortcut) waits this long for the next opening (F7). */
export const KEEP_DRAFT_MS = 30 * 60 * 1000
/** Closed by „Przypomnij za 30 min” (T2) it waits for the reminder too – as long after it. */
const SNOOZED_DRAFT_MS = 30 * 60 * 1000
/** What the reminder put off says stays at least this long before the window closes. */
const SNOOZE_SAID_MS = 1400

/** The draft with accounts of the lists as they are now: one gone (closed, another folder) – the one the lists start on. */
function withAccounts(d: Draft, data: QuickData): Draft {
  const has = (id: string) => data.accounts.some((a) => a.id === id)
  if (has(d.accountId) && has(d.fill.baseAccount)) return d
  const baseAccount = has(d.fill.baseAccount) ? d.fill.baseAccount : data.accountId
  return has(d.accountId) ? { ...d, fill: { ...d.fill, baseAccount } } : { ...d, accountId: baseAccount, fill: { ...d.fill, account: null, baseAccount } }
}

/** Something typed that would be lost by a fresh form. */
const typedIn = (d: QuickDraft, lines: readonly Line[], share: Share | null) =>
  d.amount > 0 || !!d.counterparty.trim() || !!d.note.trim() || !!d.logNote.trim() || lines.length > 0 || share != null || !!d.tags?.length || !!d.foreign?.amount

/**
 * A template's or the last operation's fields over a fresh draft (F7): today, now, an account still in use. Its category
 * and account stay until another shop is typed (`ShopFill.given`); one gone meanwhile – the shop's.
 */
function fromTemplate(t: QuickTemplate, data: QuickData, base: Draft): Draft {
  const filled = followed({ ...base, kind: t.kind, amount: t.amount, counterparty: t.counterparty }, data)
  const category = t.kind !== 'income' && !!t.categoryId && data.categories.some((c) => c.id === t.categoryId)
  const account = data.accounts.some((a) => a.id === t.accountId)
  return {
    ...filled,
    ...(category ? { categoryId: t.categoryId } : {}),
    ...(account ? { accountId: t.accountId } : {}),
    fill: { ...filled.fill, ...(category ? { category: 'history' as const } : {}), ...(account ? { account: 'history' as const } : {}), given: shopOf(t, data) },
    // Whose money it was (D80): a member's purchase or gift, a member's income – the member still on the list.
    memberId: t.kind === 'refundable' ? (t.memberId ?? data.members[0]?.id ?? null) : t.kind === 'income' && data.members.some((m) => m.id === t.memberId) ? t.memberId : null,
    household: t.kind === 'income' && data.members.some((m) => m.id === t.memberId),
    advance: t.kind === 'income' && t.advance && data.members.some((m) => m.id === t.memberId),
    gift: t.kind === 'refundable' && t.gift
  }
}

/**
 * A shop's tile over the draft (W2): its name, category and account – the ones chosen by hand stay –, the rest as typed;
 * the „#słowo” of the name it replaces stays as a tag.
 */
function withShop(t: QuickTemplate, data: QuickData, x: Draft): Draft {
  const tags = hashTags(x.counterparty)
  const base = followed({ ...x, counterparty: t.counterparty, ...(tags.length ? { tags: withTags(x.tags ?? [], tags) } : {}), fill: { ...x.fill, given: undefined } }, data)
  const category = x.fill.category !== 'hand' && !!t.categoryId && data.categories.some((c) => c.id === t.categoryId)
  const account = x.fill.account !== 'hand' && data.accounts.some((a) => a.id === t.accountId)
  return {
    ...base,
    ...(category ? { categoryId: t.categoryId } : {}),
    ...(account ? { accountId: t.accountId } : {}),
    fill: { ...base.fill, ...(category ? { category: 'history' as const } : {}), ...(account ? { account: 'history' as const } : {}), given: shopOf(t, data) }
  }
}

/** The member all the parts of a receipt are for; null – mine, or not all of one. */
const wholeFor = (lines: readonly Line[]): string | null => (lines.length && lines.every((l) => l.refundable && l.memberId && l.memberId === lines[0]!.memberId) ? lines[0]!.memberId : null)

/** A household member to pick (D80): „ja” = my own purchase. */
function MemberPick({ data, value, onChange, none, testId, compact }: { data: QuickData; value: string | null; onChange: (id: string | null) => void; none: string; testId?: string; compact?: boolean }) {
  return (
    <select className={cx('input', compact ? ' w-[92px] py-0 text-[12px]' : 'min-w-0 flex-1')} value={value ?? ''} onChange={(e) => onChange(e.currentTarget.value || null)} aria-label="Domownik" data-testid={testId}>
      <option value="">{none}</option>
      {data.members.map((m) => (
        <option key={m.id} value={m.id}>
          {m.name}
        </option>
      ))}
    </select>
  )
}

/** The loan a quick entry's part repays (D100, T359): its id and the amount typed – null: none typed. */
export type QuickLoan = { loanId: string; amount: number | null }

/**
 * The part repaying a loan (D100, T359): its loan of the list and its amount – typed, else what the loan still owes, at
 * most what the inflow has left beyond the others' parts.
 */
export function quickLoanPart(
  loan: QuickLoan | null,
  data: Pick<QuickData, 'loans' | 'members'> | null,
  d: Pick<QuickDraft, 'kind' | 'household' | 'memberId' | 'amount'>,
  shares: Readonly<Record<string, number>>
): { loan: NonNullable<QuickData['loans']>[number]; amount: number } | null {
  const l = loan && d.kind === 'income' ? (data?.loans ?? []).find((x) => x.id === loan.loanId) : undefined
  if (!l || !data) return null
  const others = d.household ? data.members.filter((m) => m.via === d.memberId && (shares[m.id] ?? 0) > 0).reduce((a, m) => a + shares[m.id]!, 0) : 0
  return { loan: l, amount: loan!.amount ?? Math.min(l.open, Math.max(0, d.amount - others)) }
}

/** The part's amount typed: an emptied field – back to what the loan owes (null, przegląd N2 2.12), never 0 zł. */
export const typedLoan = (x: QuickLoan | null, v: number | null): QuickLoan | null => (x ? { ...x, amount: v } : x)

/** A row of the form: its name, a word under it (where its value comes from), the field. */
function Row({ label, word, children }: { label: string; word?: ReactNode; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[74px_minmax(0,1fr)] items-center gap-2">
      <span className="min-w-0 text-[13px] leading-4 text-muted">
        {label}
        {word}
      </span>
      <div className="min-w-0">{children}</div>
    </div>
  )
}

/** The words of a guess beside its field: the short ones, the whole in the tip. */
const SOURCE_WORD = { history: 'jak ostatnio', manual: 'z reguły', rule: 'z reguły', chain: 'ze słownika' } as const

/** Which of the rarer fields are on the screen: a value typed keeps its field there until the next opening (W2). */
type Rare = 'foreign' | 'gift' | 'loan' | 'note' | 'tags'

const activeField = (): HTMLInputElement | null => (document.activeElement instanceof HTMLInputElement ? document.activeElement : null)

/**
 * The quick entry (spec, „Szybki wpis”; the short form of 1.29.0 – W2): the amount, the five shops bought at most, the
 * shop – and done. A tile with an amount typed saves at once; three letters complete a name; a new shop asks for its
 * category. The account, the day and the rarer fields („Więcej pól”) are a click away; beside the amount what today's one
 * will be. Enter saves, Esc closes. On the phone (a sheet – `CompactContext`, U-3 / X-3, D112 Q9): no words of keys,
 * „Zapisz i następny” a button of the footer, everything above the keyboard; `onScreenshot` – its „Ze zrzutu ekranu”
 * (1.29.0, T3: the photos open over the entry, the draft stays); `reading` – a photo is being chosen or read: it closes the
 * sheet when it comes, so nothing is taken here until then.
 */
export function QuickApp({ onScreenshot, reading = false }: { onScreenshot?: () => void; reading?: boolean } = {}) {
  const compact = useContext(CompactContext)
  // The second click of a double click: each button puts something else in its place – the next form, the next entry.
  const [tileOnce, lastOnce, saveOnce] = [useOneClick('quick-tiles'), useOneClick('quick-last'), useOneClick('quick-save')]
  // „Wyczyść”, „Anuluj” and a hint go with their line and what stood under it comes in its place – the kinds, the chips of
  // the account and the day: the same double click chooses none of them (`closedNow` in each).
  const echo = useEchoGuard()
  const [data, setData] = useState<QuickData | null>(null)
  const dataRef = useRef(data)
  dataRef.current = data
  const [d, setD] = useState<Draft>(() => freshDraft(null))
  const [lines, setLines] = useState<Line[]>([])
  // The amount being typed: what the entry does is counted with it at once, the draft takes it when the field is left.
  const [typed, setTyped] = useState<number | null>(null)
  // The same in a receipt's part: the rest follows it at once (D2).
  const [typing, setTyping] = useState<{ i: number; amount: number } | null>(null)
  const linesRef = useRef<HTMLDivElement>(null)
  const [share, setShare] = useState<Share | null>(null)
  const [shares, setShares] = useState<Form['shares']>({})
  const [shareAs, setShareAs] = useState<Form['shareAs']>({})
  // Its amount typed, else what the loan still owes, at most what the inflow has left (null).
  const [loan, setLoan] = useState<QuickLoan | null>(null)
  const loanRef = useRef(loan)
  loanRef.current = loan
  const [nightOk, setNightOk] = useState(false)
  const [oldAmount, setOldAmount] = useState(false)
  // X-2 (T690): the quiet hours' refusal on the phone shows the log – its block scrolled into sight, the note focused
  // when empty (the form's end was under a small iPhone's screen, the save looked dead).
  const logRef = useRef<HTMLDivElement>(null)
  const logNoteRef = useRef<HTMLInputElement>(null)
  const [reveal, setReveal] = useState<{ note: boolean } | null>(null)
  useLayoutEffect(() => {
    if (!reveal) return
    if (reveal.note) logNoteRef.current?.focus({ preventScroll: true })
    logRef.current?.scrollIntoView({ block: 'nearest' })
  }, [reveal])
  // Sending, or saved and closing (B51): no second save until the window opens again.
  const [busy, setBusy] = useState(false)
  const sending = useRef(false)
  // Hiding after „Zapisano”: never the window opened again meanwhile.
  const closing = useRef<ReturnType<typeof setTimeout> | null>(null)
  // `info`: a field's word about a value it took changed (a tag cut to 40 characters) – no refusal.
  const [msg, setMsg] = useState<{ ok: boolean; text: string; info?: boolean } | null>(null)
  // A field refused what was typed in it: the Enter or the click that left it does not save the old value in its place (AP-15).
  const refused = useRef(false)
  // What the fields said about values they took changed during the action that saves (an Enter, a click): said again with
  // its answer (T400, T413, T417 – never silently). A new key or click starts afresh: a word said before was in the footer.
  const [words] = useState(fieldWords)
  const amountRef = useRef<HTMLInputElement>(null)
  const nameBox = useRef<HTMLDivElement>(null)
  const nameField = () => nameBox.current?.querySelector('input') ?? null
  const categoryBox = useRef<HTMLDivElement>(null)
  const saveButton = useRef<HTMLButtonElement>(null)
  // The field typed in: „Plan czy impuls?” and a new shop's categories wait until the shop is named (P3, W2).
  const [at, setAt] = useState<'amount' | 'name' | null>(null)
  const [opened, setOpened] = useState(0)
  // „Zapisz i następny” (F7, Ctrl+Enter): the window stays, the series counts.
  const [series, setSeries] = useState(0)
  const next = useRef(false)
  // „Więcej pól” (as left on this device), the day's row, and the rarer fields with something in them.
  const [more, setMore] = useState(storedMore)
  const [whenOpen, setWhenOpen] = useState(false)
  const whenRef = useRef<HTMLDivElement>(null)
  const moreRef = useRef<HTMLDivElement>(null)
  const used = useRef(new Set<Rare>())
  // The draft as typed and when it was last touched: closed unsaved, it waits for the next opening (F7).
  const kept = useRef<Form & { at: number }>({ d, lines, share, shares, shareAs, loan, nightOk, oldAmount, at: 0 })
  // Closed by „Przypomnij za 30 min”: longer by this.
  const longer = useRef(0)
  kept.current = { d, lines, share, shares, shareAs, loan, nightOk, oldAmount, at: kept.current.at }
  useEffect(() => {
    kept.current.at = Date.now()
  }, [d, lines, share, shares, shareAs])
  // The half hour counts from the closing too (Esc, the button, the system's close – the window only hides).
  useEffect(() => {
    const onHidden = () => {
      if (document.visibilityState === 'hidden') kept.current.at = Date.now()
    }
    document.addEventListener('visibilitychange', onHidden)
    return () => document.removeEventListener('visibilitychange', onHidden)
  }, [])
  const [restored, setRestored] = useState(false)
  // The draft as the last opening left it: another shop typed in it is another purchase (`nameLeft`).
  const left = useRef<Form | null>(null)
  // The draft put aside while a saved entry is corrected (P5): back when the correction ends.
  const parked = useRef<Form | null>(null)
  // Drawn and entered at once: a digit typed as soon as the amount is seen goes into it.
  useLayoutEffect(() => {
    if (opened) amountRef.current?.focus()
  }, [opened])

  /** The whole form at once. */
  const [put] = useState(() => (f: Form) => {
    setD(f.d)
    setLines(f.lines)
    setShare(f.share)
    setShares(f.shares)
    setShareAs(f.shareAs)
    setLoan(f.loan)
    setNightOk(f.nightOk)
    setOldAmount(f.oldAmount)
    setTyped(null)
    setTyping(null)
    setWhenOpen(false)
    used.current = new Set()
  })

  // This window has no toasts (AP-15, AF-17, T413): what a field says goes to the footer – a refusal („Nieprawidłowa kwota…”)
  // holds back the Enter that left the field; a word about a value taken changed („Tag … skrócony”) does not, it is said
  // with the save's answer too.
  useEffect(
    () =>
      useUi.subscribe((s, was) => {
        const t = s.toasts.at(-1)
        // A field's word has no button: a toast with one („Zapisano: …” with its „Cofnij”) is the screens' – it waits under
        // the phone's sheet.
        if (!t || t.action || was.toasts.includes(t)) return
        // On the phone this window is a sheet over the screens, mounted all the time: while it is closed the toasts are the
        // screens' own (a „Cofnij” of Ustawienia), never taken for a refusal of the entry.
        if (quickHidden(document)) return
        useUi.setState((x) => ({ toasts: x.toasts.filter((y) => y.id !== t.id) }))
        const refusal = t.kind === 'error'
        if (refusal) refused.current = true
        else words.word(t.text)
        setMsg({ ok: false, text: t.text, ...(refusal ? {} : { info: true }) })
      }),
    []
  )

  useEffect(() => {
    document.title = 'Szybki wpis – Financial Intel'
    /** Nothing sent, nothing to close: the form is the user's again. */
    const free = () => {
      if (closing.current) clearTimeout(closing.current)
      closing.current = null
      sending.current = false
      setBusy(false)
    }
    /** A saved entry into the form (P5, „Popraw”); what was typed there waits. */
    const correct = (fresh: QuickData) => {
      const k = kept.current
      if (!k.d.editOf) parked.current = typedIn(k.d, k.lines, k.share) ? { ...k } : null
      put(savedForm(fresh.editing!.draft as QuickDraft, fresh))
      left.current = null
      setRestored(false)
    }
    const offData = api.onQuickData((fresh) => {
      // Asked for again while open (the evening's reminder, the phone's address – T2): the field typed in gives its value to
      // the draft first – an amount half typed is no less a draft.
      const typing = document.activeElement
      if (typing instanceof HTMLInputElement && root.current?.contains(typing)) {
        typing.blur()
        flushSync(() => undefined)
      }
      free()
      setData(fresh)
      setAmountsHidden(!!fresh?.hideAmounts)
      const k = kept.current
      const e = fresh?.editing ?? null
      const recent = Date.now() - k.at <= KEEP_DRAFT_MS + longer.current
      longer.current = 0
      // A correction goes on where it was left, as long as a draft does; asked for from outside – it starts.
      const same = !!e && k.d.editOf === e.id && recent
      // Closed unsaved within the last 30 minutes: it is still here (F7) – „Wyczyść” starts afresh.
      const keep = !k.d.editOf && typedIn(k.d, k.lines, k.share) && recent
      if (fresh && e && fresh.editNow && !same) {
        correct(fresh)
        if (!recent) parked.current = null
      } else if (same) setD((x) => withAccounts(x, fresh!))
      else {
        // An entry whose correction was left long ago, or that is gone: nobody corrects it any more – what was typed before
        // it is back.
        if (e) void api.quickAct({ do: 'keep' })
        const old = keep ? { ...k } : k.d.editOf && recent ? parked.current : null
        parked.current = null
        put(old ? { ...old, oldAmount: old.d.amount > 0 } : formOf(freshDraft(fresh)))
        if (old && fresh) setD((x) => withAccounts(x, fresh))
        left.current = old
        setRestored(!!old)
      }
      setMsg(null)
      words.reset()
      setSeries(0)
      // Focus after the reset has rendered (an earlier focus would take the previous amount as its draft).
      setOpened((n) => n + 1)
    })
    /** The answer to something else than a save (`QuickAction`): the draft stays as it is – unless it went to the editor. */
    const acted = (r: QuickResult) => {
      if (r.data) setData((x) => keptDay(x, r.data!))
      if (r.act === 'snooze' && !r.ok) free()
      if (r.act === 'snooze' && r.ok) {
        // Said, then closed: the draft waits for the reminder and its half hour.
        longer.current = SNOOZED_DRAFT_MS
        setMsg({ ok: true, text: r.message })
        closing.current = setTimeout(
          () => {
            closing.current = null
            settle()
            kept.current.at = Date.now()
            void api.quickClose()
          },
          Math.max(SNOOZE_SAID_MS, r.message.length * 55)
        )
        return
      }
      if (!r.ok) return setMsg({ ok: false, text: r.message })
      if (r.act === 'undo') {
        setMsg({ ok: true, text: r.message })
        // An entry taken back is not of the series any more (its correction taken back leaves it there).
        if (!r.data?.lastEntry) setSeries((n) => Math.max(0, n - 1))
      }
      if (r.act === 'edit' && r.data?.editing) {
        correct(r.data)
        setMsg(null)
        setOpened((n) => n + 1)
      }
      if (r.act === 'full') {
        put(formOf(freshDraft(dataRef.current)))
        left.current = null
        setRestored(false)
      }
    }
    const offResult = api.onQuickResult((r: QuickResult) => {
      if (r.act) return acted(r)
      // Taken but not on the disk yet (AP-1): said as a warning, never as „Zapisano.”. The fields' words with it.
      const said = words.answer()
      const goesOn = r.ok && next.current
      next.current = false
      // The next one follows: which entry it was says the row „Ostatnio: …”.
      const corrected = !!kept.current.d.editOf
      const text = goesOn && !r.pending && r.data?.lastEntry ? (corrected ? 'Poprawiono.' : 'Zapisano.') : r.message
      setMsg({ ok: r.ok && !r.pending, text: [text, ...said].join(' ') })
      setRestored(false)
      left.current = null
      if (!r.ok) return free()
      // The draft put aside for a correction is back.
      const back = parked.current
      parked.current = null
      if (goesOn) {
        // „Zapisz i następny” (F7): a fresh draft of the same account, day, kind and tags (a trip's receipts – F17), the
        // currency open with no amount (AP-48); the energy as it is now.
        if (r.data) setData((x) => keptDay(x, r.data!))
        const x = kept.current.d
        put(
          back ??
            formOf(
              x.editOf
                ? freshDraft(dataRef.current)
                : {
                    ...freshDraft(null, x.accountId),
                    date: x.date,
                    // An hour of the quiet hours was this purchase's (P1): the next one says its own, or none.
                    time: inNight(x.time, dataRef.current) ? null : x.time,
                    kind: x.kind === 'income' ? 'income' : 'expense',
                    ...(x.tags?.length ? { tags: x.tags } : {}),
                    ...(x.foreign ? { foreign: { amount: 0, currency: x.foreign.currency } } : {})
                  }
            )
        )
        kept.current.at = 0
        if (!corrected) setSeries((n) => n + 1)
        free()
        setOpened((n) => n + 1)
        return
      }
      // Saved: a fresh draft (a new id) right away, the window stays locked until it opens again.
      const x = kept.current.d
      put(back ?? formOf(x.editOf ? freshDraft(dataRef.current) : freshDraft(dataRef.current, x.accountId)))
      // One countdown: a second answer to the same draft (B51) must not leave an earlier one to hide the window
      // opened again meanwhile.
      if (closing.current) clearTimeout(closing.current)
      // Not on the disk yet (AP-1), or a field's word with it: the window stays long enough to read it.
      closing.current = setTimeout(
        () => {
          closing.current = null
          void api.quickClose()
        },
        r.pending || said.length ? 4000 : 450
      )
    })
    // The folder changed while the window is open (B125): new lists and energy, the draft stays; a choice the lists no
    // longer have is cleared, with a word.
    const offUpdate = api.onQuickUpdate((fresh) => {
      setData((x) => keptDay(x, fresh))
      if (!fresh) return
      setAmountsHidden(!!fresh.hideAmounts)
      const k = kept.current
      const has = (id: string | null) => !id || fresh.categories.some((c) => c.id === id)
      const member = (id: string | null | undefined) => !id || fresh.members.some((m) => m.id === id)
      const account = !!k.d.accountId && !fresh.accounts.some((a) => a.id === k.d.accountId)
      const category = !has(k.d.categoryId) || k.lines.some((l) => !has(l.categoryId))
      const people = !member(k.d.memberId) || k.lines.some((l) => !member(l.memberId)) || !!k.share?.lines.some((l) => !member(l.memberId))
      setD((x) => withAccounts(x, fresh))
      if (category) {
        setD((x) => (has(x.categoryId) ? x : { ...x, categoryId: null, fill: { ...x.fill, category: null } }))
        setLines((ls) => ls.map((l) => (has(l.categoryId) ? l : { ...l, categoryId: null })))
      }
      if (people) {
        // A member gone (another folder, removed): their choice is made again, not given to the first on the list (AF-20) –
        // nothing is saved for someone the folder lacks.
        setD((x) => (member(x.memberId) ? x : { ...x, memberId: null, household: false, advance: false, advanceChosen: false }))
        setLines((ls) => ls.map((l) => (member(l.memberId) ? l : { ...l, memberId: null, refundable: false, gift: false })))
        setShare((sh) => (sh && sh.lines.some((l) => !member(l.memberId)) ? null : sh))
        setShares((xs) => Object.fromEntries(Object.entries(xs).filter(([id]) => member(id))))
        setShareAs((xs) => Object.fromEntries(Object.entries(xs).filter(([id]) => member(id))))
      }
      // A loan closed or gone meanwhile (D100): its part is chosen again.
      const loanGone = !!loanRef.current && !(fresh.loans ?? []).some((l) => l.id === loanRef.current!.loanId)
      if (loanGone) setLoan(null)
      const changed = [account && 'kont', category && 'kategorii', people && 'domowników', loanGone && 'pożyczek'].filter((x): x is string => !!x)
      if (changed.length) setMsg({ ok: false, text: `Lista ${changed.length > 1 ? `${changed.slice(0, -1).join(', ')} i ${changed.at(-1)}` : changed[0]} się zmieniła – sprawdź wybór.` })
    })
    // Ctrl+$ in the main window (B61): the preview's and the window's amounts change at once, not at the next opening.
    const offPrefs = api.onMachinePrefs((p) => {
      setAmountsHidden(p.hideAmounts)
      setData((x) => (x && x.hideAmounts !== p.hideAmounts ? { ...x, hideAmounts: p.hideAmounts } : x))
    })
    void api.quickRefresh()
    return () => {
      offData()
      offResult()
      offUpdate()
      offPrefs()
    }
  }, [])

  // Whatever changes, the category and the account follow the shop (D1); `by` – the one the user chooses, theirs from now on.
  const set = (p: Partial<Draft>, by?: 'category' | 'account') => setD((x) => followed({ ...x, ...p, ...(by ? { fill: { ...x.fill, [by]: 'hand' } } : {}) }, data))
  // The shop's category not taken by the draft – another one was chosen: still a click away.
  const hint = data ? hintOf(d, data) : NO_HINT
  const cats = useMemo(() => new Map((data?.categories ?? []).map((c) => [c.id, c])), [data])
  // The history's names for the counterparty field (Z7): the most used first, as the officer reads them.
  const counterpartyNames = useMemo(() => (data?.counterparties ?? []).map((name) => ({ name })), [data?.counterparties])
  // The names three letters complete (W2): the tiles' shops, then the history's.
  const complete = useMemo(() => {
    const names = [...(data?.templates ?? []).map((t) => t.counterparty), ...(data?.counterparties ?? [])]
    return (text: string) => completeName(names, text)
  }, [data?.templates, data?.counterparties])
  const night = d.kind !== 'income' && inNight(d.time, data)
  /** The amount as it is on the screen – typed so far. */
  const amount = typed ?? d.amount
  // A receipt's parts as shown and saved: the first one takes the rest (D2) – also of an amount being typed in another part
  // –, a part split from the shop's guess has its category (D1).
  const partsNow = useMemo((): readonly Line[] => {
    const now = lines.map((l, i) => ({ ...l, ...(typing?.i === i ? { amount: typing.amount, rest: false } : {}), ...(l.guess ? { categoryId: d.categoryId } : {}) }))
    return withRest(now, amount)
  }, [lines, typing, amount, d.categoryId])
  // The lines of the draft as saved: a shared purchase's people, a split receipt's parts, or the purchase itself.
  const parts = useMemo((): Line[] => {
    if (d.kind === 'income') return []
    return share
      ? shareAmounts(amount, share).map((part, i) => ({ amount: part, categoryId: d.categoryId, refundable: share.lines[i]!.memberId != null, memberId: share.lines[i]!.memberId, gift: share.lines[i]!.gift }))
      : partsNow.length > 1
        ? [...partsNow]
        : [{ amount, categoryId: d.categoryId, refundable: d.kind === 'refundable', memberId: d.kind === 'refundable' ? d.memberId : null, gift: d.kind === 'refundable' && !!d.gift }]
  }, [d, amount, partsNow, share])
  const shopName = withoutHashTags(d.counterparty).trim()
  /** The shop is still being named: its first letters, or ones the history has a name for. */
  const naming = at === 'name' && !hint.category && (fold(shopName).length < 3 || suggestCounterparties(counterpartyNames, shopName).length > 0)
  // From the threshold „plan / impuls” may be marked (Alt+P / Alt+I) – of my own part only (AP-19): never a household
  // member's purchase, never an ATM withdrawal. Asked about an unusual purchase alone (P3 – `asksImpulse`): a shop not known
  // yet, an amount well above the usual there. While the shop is being named it is not known which – no question comes and
  // goes under the typing.
  const marks = d.kind !== 'income' && !!data && data.impulseThreshold > 0 && impulseAmount(parts.map((p) => ({ ...p, amount: -p.amount }))) >= data.impulseThreshold
  const asks = useMemo(() => {
    if (!marks || !data) return false
    if (d.impulse) return true
    const shop = shopKey(shopName, data.aliases)
    const known = !!shop && Object.hasOwn(data.shopAccounts ?? {}, shop)
    if (at === 'amount' && !shopName) return false
    if (at === 'name' && !known && (!shopName || suggestCounterparties(counterpartyNames, shopName).length > 0)) return false
    return isUnusual(amount, shop && Object.hasOwn(data.usual ?? {}, shop) ? data.usual![shop]! : null)
  }, [marks, data, d.impulse, shopName, amount, at, counterpartyNames])
  // The part repaying a loan (D100): its loan of the list and its amount (`quickLoanPart`).
  const loanNow = useMemo(() => quickLoanPart(loan, data, { kind: d.kind, household: d.household, memberId: d.memberId, amount }, shares), [loan, data, d.kind, d.household, d.memberId, amount, shares])
  // A member's money (D80 b): the sender's part beyond what they owe – a member „pytaj” chooses it here (AP-19, SW sp. 3);
  // their own part without the others' parts and the loan's (D100 – `senderOwn`, as the preview and the saved lines).
  const payer = d.kind === 'income' && d.household ? data?.members.find((x) => x.id === d.memberId) : undefined
  const payerOwn = payer ? senderOwn(d.amount, payer.id, data?.members ?? [], shares, loanNow?.amount ?? 0) : 0
  const askRest = restToChoose(payerOwn, payer, !!d.advanceChosen)
  const restOpen = payer?.inflow === 'ask' && !d.advanceChosen
  const through = useMemo(() => (d.kind === 'income' && d.household && data ? data.members.filter((m) => m.via === d.memberId) : []), [d.kind, d.household, d.memberId, data])
  const hide = !!data?.hideAmounts
  // The „#słowo” of the name and the note not in the tags yet (AP-20): the window shows them before saving.
  const hashed = useMemo(() => {
    const have = new Set((d.tags ?? []).map(tagKey))
    return withTags([], [...hashTags(d.counterparty), ...hashTags(d.note)]).filter((x) => !have.has(tagKey(x)))
  }, [d.counterparty, d.note, d.tags])
  const money = useCallback((g: number) => (hide ? `${AMOUNT_MASK} zł` : `${plnText(g)} zł`), [hide])

  // The split of 1.19.0 (D102, `calc/household.ts`) over „W tym za”: the members' parts, a loan's part typed.
  const currentSurplusView = useMemo((): SurplusView | null => {
    if (d.kind !== 'income' || !d.household || !data) return null
    const typedLoan = loan?.amount != null && loanNow ? { id: loanNow.loan.id, amount: loanNow.amount } : null
    const input = quickSurplusInput({ amount, payerId: d.memberId, payerAdvance: d.advance, loan: typedLoan }, through, data.members, shares, shareAs)
    return input && surplusView(input)
  }, [d.kind, d.household, d.memberId, d.advance, amount, data, through, shares, shareAs, loan, loanNow])

  const canByDebts = !!currentSurplusView && !!debtShares(currentSurplusView)

  // „Po równo” / „proporcjonalnie do długów”: each member's part = their whole debt + their share (debts first); their
  // „as” stays as it is – chosen in the window or their setting (a member „pytaj” still asked before saving).
  const applyShares = useCallback(
    (sharesMap: ReadonlyMap<string, SurplusShare> | null) => {
      if (!currentSurplusView || currentSurplusView.free < 0 || !sharesMap) return
      const nextShares: Record<string, number> = { ...shares }
      for (const p of currentSurplusView.people) {
        const s = sharesMap.get(p.memberId)
        if (!p.payer && s) nextShares[p.memberId] = p.owed + s.amount
      }
      setShares(nextShares)
    },
    [currentSurplusView, shares]
  )
  const applyEven = useCallback(() => currentSurplusView && applyShares(evenShares(currentSurplusView)), [currentSurplusView, applyShares])
  const applyDebts = useCallback(() => currentSurplusView && applyShares(debtShares(currentSurplusView)), [currentSurplusView, applyShares])

  // Today's amount (or the envelope) after this operation, before saving.
  const preview = useMemo(
    () =>
      data &&
      quickPreview({
        data,
        d: { kind: d.kind, amount, date: d.date, household: d.household, memberId: d.memberId, advance: d.advance },
        parts,
        nobody: d.kind === 'refundable' && !share && lines.length <= 1 && !d.memberId,
        shares,
        shareAs,
        restOpen,
        loan: loanNow,
        money
      }),
    [data, d, amount, parts, share, lines.length, money, shares, shareAs, restOpen, loanNow]
  )

  /** What goes to the main window: the draft with its receipt's parts, people, the others' parts and the loan's. */
  const payload = (): QuickDraft => {
    // „Plan czy impuls” only from the threshold – of my own part (AP-19); Alt+P / Alt+I may be pressed before the amount
    // is known (AP-20). The word of a purchase at night – only of one (P3: no other note of a purchase any more).
    const { fill: _, ...draft } = d
    return {
      ...draft,
      impulse: marks ? d.impulse : null,
      logNote: night ? d.logNote : '',
      folder: data?.folder ?? null,
      splits: d.kind !== 'income' && !share && lines.length > 1 ? partsNow.map(({ rest: _r, guess: _g, ...l }) => l) : [],
      share: d.kind !== 'income' ? share : null,
      // Others' money in a member's transfer (D81, D102 – `quickPartLines`): debts first, surplus with its chosen kind.
      shares: d.kind === 'income' && d.household ? quickPartLines(through, shares, shareAs) : [],
      loanPart: loanNow ? { loanId: loanNow.loan.id, amount: loanNow.amount } : null
    }
  }

  const save = (andNext = false) => {
    if (busy || reading || sending.current || !data) return
    // Not saved: why – with the fields' words of this action (they would be gone under it).
    const refuse = (text: string) => setMsg({ ok: false, text: [text, ...words.now()].join(' ') })
    if (data.readOnly) return refuse(data.readOnlyReason ?? 'Folder jest tylko do odczytu.')
    if (d.amount <= 0) return refuse('Wpisz kwotę.')
    // AP-48: a code the field did not take never reaches here – a draft of another version might.
    const currency = d.foreign?.amount ? currencyRefusal(d.foreign.currency) : null
    if (currency) return refuse(currency)
    if (d.kind !== 'income' && lines.length > 1 && partsNow.reduce((a, l) => a + l.amount, 0) !== d.amount) return refuse('Części paragonu nie sumują się do kwoty.')
    if (d.kind === 'refundable' && lines.length <= 1 && !share && !d.memberId) return refuse('Wybierz domownika, który finansuje zakup.')
    // A member „pytaj” (D80 b, AP-19): the rest beyond what they owe is chosen – never saved as income unasked.
    if (askRest > 0) return refuse(`Wybierz, czym jest reszta ${money(askRest)} ponad to, co ${payer!.name} ma oddać: przychód czy zaliczka.`)
    for (const m of through) {
      const beyond = (shares[m.id] ?? 0) - Math.max(0, m.owed)
      if (beyond > 0 && quickShareAs(m, shareAs) === null) {
        return refuse(`Wybierz, czym jest reszta ${money(beyond)} ponad to, co ${m.name} ma oddać: przychód czy zaliczka.`)
      }
    }
    if (share && !shareComplete(share, d.amount)) return refuse(share.mode === 'percent' ? 'Procenty osób muszą dać razem 100 %.' : 'Kwoty innych osób przekraczają całość.')
    if (night && (!nightOk || !d.logNote.trim())) {
      refuse(NIGHT_REFUSAL)
      if (compact) setReveal({ note: !d.logNote.trim() })
      return
    }
    const sent = payload()
    // A loan's part (D100): with an amount, within the inflow beside the others' parts.
    if (d.kind === 'income' && loan && (loanNow?.amount ?? 0) <= 0) return refuse('Wpisz kwotę spłaty pożyczki.')
    if (loanNow && sent.shares!.reduce((a, x) => a + x.amount, 0) + loanNow.amount > d.amount) return refuse('Spłata pożyczki i części innych osób przekraczają kwotę wpłaty.')
    sending.current = true
    words.send()
    next.current = andNext
    setBusy(true)
    setMsg(null)
    void api.quickAdd(sent)
  }

  /**
   * AP-45 (T470): the rule „także dla wpisów ręcznych” the name or the note fits – its decision (category, who pays)
   * proposed, to accept with a click; never taken by itself. Of a purchase without a receipt's lines.
   */
  const manualHint =
    data && d.kind !== 'income' && lines.length <= 1
      ? manualRuleHint(
          { counterparty: withoutHashTags(d.counterparty), title: withoutHashTags(d.note), direction: 'out', amount: d.amount || null, accountId: d.accountId },
          { rules: data.rules, aliases: data.aliases, usable: (id) => cats.has(id), members: data.members }
        )
      : null
  const ruleHint: RuleHint | null =
    manualHint && hintChanges({ categoryId: d.categoryId, refundable: d.kind === 'refundable' && !share, memberId: d.kind === 'refundable' && !share ? d.memberId : null, gift: d.kind === 'refundable' && !share && !!d.gift, share }, manualHint)
      ? manualHint
      : null
  /** What a tile's save would pass over (W2): why the form is to be looked at first. */
  const question = (): string | null => {
    if (night && (!nightOk || !d.logNote.trim())) return null // The save itself refuses it, with its own words.
    if (lines.length > 1 || share) return null
    if (asks && !d.impulse) return 'Nietypowy zakup – zaznacz, czy był w planie, i zapisz.'
    if (!d.categoryId) return 'Wybierz kategorię i zapisz.'
    return ruleHint?.pays ? 'Reguła podpowiada, kto płaci – sprawdź i zapisz.' : null
  }

  // Enter and the buttons act on the draft as rendered after the field typed in gave its value.
  const now = { save, payload, question }
  const nowRef = useRef(now)
  nowRef.current = now
  /** The field typed in applies its value (amounts are drafts until left), drawn at once; false – it refused what was typed. */
  const [settle] = useState(() => (): boolean => {
    if (document.activeElement instanceof HTMLElement && document.activeElement !== document.body) document.activeElement.blur()
    flushSync(() => undefined)
    return !refused.current
  })
  /** false – not sent: the next click is a new try. */
  const [submit] = useState(() => (andNext = false): boolean => {
    if (settle()) nowRef.current.save(andNext)
    return sending.current
  })
  const tileRef = useRef<(n: number) => void>(() => undefined)
  useEffect(() => {
    // Esc is „×” (AP-15, AF-19): the field being typed in applies its value first (as the click on „×” does), the draft
    // stays for the next opening. The event stops here – a field cancelling its draft on the same Esc would take it back.
    const onEscape = (e: KeyboardEvent) => {
      // The phone's sheet closed (U-1, T620): the Esc is the screen's – a field takes its typed value back with it.
      if (e.key !== 'Escape' || quickHidden(document)) return
      // An open list (category, counterparty) closes first; the next Esc is „×”.
      if (ownsEscape(e.target)) return
      e.preventDefault()
      e.stopPropagation()
      const active = document.activeElement
      if (active instanceof HTMLElement && active !== document.body) active.blur()
      kept.current.at = Date.now()
      void api.quickClose()
    }
    const onKey = (e: KeyboardEvent) => {
      // The phone's sheet closed with a draft kept (T582): no key of another screen's field is the entry's – an Enter in
      // the search of Operacje never saves the hidden draft (U-1, T620).
      if (quickHidden(document)) return
      // „Plan czy impuls” from any field (AP-20, SW.36): Alt+P / Alt+I – no Tab to the log at the form's end; Alt+1…5 –
      // the shop of a tile (W2). Alt alone: AltGr (Ctrl+Alt) writes Polish letters.
      if (e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey) {
        const tile = /^Digit([1-5])$/.exec(e.code)
        if (tile) {
          e.preventDefault()
          return tileRef.current(Number(tile[1]) - 1)
        }
        if (e.code === 'KeyP' || e.code === 'KeyI') {
          e.preventDefault()
          const impulse = e.code === 'KeyP' ? 'plan' : 'impulse'
          setD((x) => (x.kind === 'income' ? x : { ...x, impulse }))
          return
        }
      }
      // A button or a list keeps its own Enter (UX-3): „Wyczyść” / „Podziel” act, a list opens – nothing is saved by it.
      // Ctrl+Enter saves from anywhere.
      const ownEnter = e.target instanceof HTMLButtonElement || e.target instanceof HTMLSelectElement || e.target instanceof HTMLAnchorElement
      if (e.key === 'Enter' && !(e.target instanceof HTMLTextAreaElement) && !e.shiftKey && !(ownEnter && !e.ctrlKey && !e.metaKey)) {
        e.preventDefault()
        // Ctrl+Enter: saved, and the window stays for the next one (F7); Enter saves and closes (D70).
        submit(e.ctrlKey || e.metaKey)
      }
    }
    // Each key or click its own action: the fields' words said before it are no part of its answer (a tag cut, then
    // taken off – a later save says nothing of it), and what a field refused before it does not hold it back.
    const onAction = () => {
      words.action()
      refused.current = false
    }
    window.addEventListener('keydown', onAction, true)
    window.addEventListener('pointerdown', onAction, true)
    window.addEventListener('keydown', onEscape, true)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onAction, true)
      window.removeEventListener('pointerdown', onAction, true)
      window.removeEventListener('keydown', onEscape, true)
      window.removeEventListener('keydown', onKey)
    }
  }, [])

  /**
   * `change` drawn at once and the cursor in the amount, still in the click that asked for it: the phone keeps its keyboard,
   * a digit typed the same moment is not lost. The field typed in applies its value first – the amount left and entered
   * again takes the new one.
   */
  const toAmount = (change: () => void) => {
    settle()
    flushSync(change)
    amountRef.current?.focus()
  }
  /** Which field had the cursor when a button was pressed – it comes back to it. */
  const from = useRef<HTMLInputElement | null>(null)
  const pressed = () => {
    from.current = activeField()
  }
  /** `change` drawn at once and the cursor in the empty field – the amount, then the name –, else where it was. */
  const goOn = (change: () => void) => {
    const was = from.current
    from.current = null
    settle()
    flushSync(change)
    const x = kept.current.d
    const name = nameField()
    if (x.amount <= 0) amountRef.current?.focus()
    else if (!x.counterparty.trim() && x.kind !== 'income') name?.focus()
    else if (was?.isConnected) was.focus()
    // On the phone no field was active: the keyboard stays down.
    else if (!compact) (name ?? amountRef.current)?.focus()
  }
  /** The form as `f`; what the last opening left is no part of it any more. */
  const start = (f: Form) => {
    put(f)
    setRestored(false)
    left.current = null
  }
  /** A fresh form (F7: „Wyczyść” of a draft kept from the last opening). */
  const clear = () =>
    toAmount(() => {
      start(formOf(freshDraft(data)))
      setMsg(null)
    })
  /** „Powtórz ostatni” (F7): its fields and its amount over a fresh form. */
  const repeat = (t: QuickTemplate) => data && toAmount(() => start({ ...formOf(fromTemplate(t, data, freshDraft(data, d.fill.baseAccount))), nightOk }))
  /** No parts any more – nor the amount being typed in one: its field goes without being left (the phone's tap leaves none). */
  const dropLines = () => {
    setLines([])
    setTyping(null)
  }
  const changeKind = (kind: Kind, memberId: string | null) => {
    const back = from.current === amountRef.current || d.amount <= 0
    from.current = null
    const change = () => {
      set({ kind, household: false, memberId, advance: false, advanceChosen: false })
      // Money in has no receipt (B118): lines hidden for it never block its saving. A purchase for somebody – all of it.
      if (kind === 'income') dropLines()
      else setLines((ls) => ls.map((l) => (kind === 'refundable' ? { ...l, refundable: true, memberId } : wholeFor(ls) ? { ...l, refundable: false, memberId: null, gift: false } : l)))
      if (kind === 'refundable') setShare(null)
    }
    if (back) toAmount(change)
    else change()
  }
  /** The cursor in the amount of a receipt's part (D2) – drawn at once, as `toAmount`. */
  const splitTo = (lines: Line[], i: number) => {
    flushSync(() => setLines(lines))
    linesRef.current?.querySelectorAll<HTMLInputElement>('input[data-field="amount"]')[i]?.focus()
  }
  /**
   * The name left (D167 D1): a draft of the last opening given another shop is another purchase – what the draft said of the
   * first one and nobody changed since goes (its category, note, tags, person, split, the word of its night), said when it
   * was typed by hand. A name written on („casto” → „castorama”) is the same one.
   */
  const nameLeft = () => {
    const was = left.current
    if (!was || !data) return
    const now = kept.current
    const [from, to] = [was.d, now.d].map((x) => fold(withoutHashTags(x.counterparty)).trim())
    if (!from || !to || from.includes(to) || to.includes(from) || shopOf(was.d, data) === shopOf(now.d, data)) return
    left.current = null
    setRestored(false)
    const x = now.d
    const note = !!x.note && x.note === was.d.note
    const tags = !!x.tags?.length && deepEqual(x.tags, was.d.tags)
    const person = !!x.memberId && x.memberId === was.d.memberId && x.kind === was.d.kind
    const joint = !!now.share && now.share === was.share
    const split = now.lines.length > 0 && now.lines === was.lines
    if (joint) setShare(null)
    if (split) dropLines()
    if (person) {
      setShares({})
      setShareAs({})
    }
    if (now.loan && now.loan === was.loan) setLoan(null)
    if (now.nightOk && was.nightOk) setNightOk(false)
    setD((v) =>
      followed(
        {
          ...v,
          ...(note ? { note: '' } : {}),
          ...(tags ? { tags: [] } : {}),
          ...(person ? { kind: v.kind === 'refundable' ? 'expense' : v.kind, memberId: null, household: false, gift: false, advance: false, advanceChosen: false } : {}),
          ...(v.logNote === was.d.logNote ? { logNote: '' } : {}),
          ...(v.impulse === was.d.impulse ? { impulse: null } : {}),
          fill: { ...v.fill, ...(v.categoryId === was.d.categoryId ? { category: null } : {}), ...(v.accountId === was.d.accountId ? { account: null } : {}) }
        },
        data
      )
    )
    const gone = [note && 'notatka', tags && 'tagi', (person || joint) && 'domownik', split && 'podział'].filter((g): g is string => !!g)
    if (!gone.length) return
    const text = `Inny sklep niż w szkicu – usunięte ze szkicu: ${gone.join(', ')}.`
    words.word(text)
    setMsg({ ok: false, text, info: true })
  }
  /**
   * A shop's tile (W2): the shop into the draft and, with an amount typed, saved at once – `now` false (Alt+1…5) leaves the
   * saving to Enter. Without an amount the cursor goes to it; with something to ask about the purchase, or an amount of
   * the draft kept from the last opening, the form stays to be looked at. false – only the shop was taken.
   */
  const takeShop = (t: QuickTemplate, now: boolean): boolean | void => {
    if (!data || reading || sending.current || !settle()) return false
    flushSync(() => setD((x) => withShop(t, data, x)))
    if (left.current) flushSync(nameLeft)
    if (!now || kept.current.d.amount <= 0) {
      amountRef.current?.focus()
      return false
    }
    const why = kept.current.oldAmount ? 'Kwota jest ze szkicu – sprawdź ją i zapisz.' : nowRef.current.question()
    if (!why) return nowRef.current.save()
    setMsg({ ok: false, text: [why, ...words.now()].join(' '), info: true })
    setReveal({ note: false })
    if (!compact) amountRef.current?.focus()
  }
  tileRef.current = (n) => {
    const t = d.kind === 'income' ? undefined : data?.templates?.[n]
    if (t) takeShop(t, false)
  }
  /** „Tata oddaje 480,00 zł” (A5): their whole debt – the amount and the person; „Zapisz” saves it. */
  const payBack = (m: QuickData['members'][number]) => {
    const change = () => {
      setShares({})
      setShareAs({})
      setLoan(null)
      setOldAmount(false)
      set({ amount: m.back!, household: true, memberId: m.id, advance: m.inflow === 'advance', advanceChosen: false })
    }
    if (!hide) return toAmount(change)
    // The amounts are hidden: the field left alone shows none – the cursor would.
    settle()
    flushSync(change)
    saveButton.current?.focus()
  }
  const takeHint = (h: RuleHint) => {
    closedNow()
    // Its category is the shop's again (`followed` gives the rule's one), a category the rule does not say stays.
    const back = h.categoryId ? { fill: { ...d.fill, category: null, given: undefined } } : {}
    if (!h.pays) return set(back)
    setShare(h.share)
    if (h.share) set({ ...back, kind: 'expense', memberId: null, gift: false })
    else set({ ...back, kind: h.refundable ? 'refundable' : 'expense', memberId: h.refundable ? h.memberId : null, gift: h.refundable && h.gift })
  }
  /** Something else than a save (`QuickAction`): the window closing after a save stays. */
  const ask = (action: QuickAction) => {
    if (reading || (sending.current && !closing.current)) return
    if (closing.current) clearTimeout(closing.current)
    closing.current = null
    sending.current = false
    setBusy(false)
    void api.quickAct(action)
  }
  /** „Przypomnij za 30 min” (T2): once – the form waits for the answer, which closes the window. */
  const snooze = () => {
    if (reading || sending.current || !data?.draftDay) return
    settle()
    sending.current = true
    setBusy(true)
    void api.quickAct({ do: 'snooze', day: data.draftDay })
  }
  const later = snoozable(data) && !d.editOf
  /** „Ze zrzutu ekranu” (T3): what is typed stays as the draft; the shell opens the photos. */
  const fromScreenshot = () => {
    if (sending.current) return
    settle()
    kept.current.at = Date.now()
    onScreenshot?.()
  }
  const cancelCorrection = () =>
    toAmount(() => {
      start(parked.current ?? formOf(freshDraft(data)))
      parked.current = null
      setMsg(null)
      ask({ do: 'keep' })
    })
  /** „Pełny formularz” (D6): what is typed goes on in the editor of Operacje. */
  const toFullForm = () => {
    if (settle()) ask({ do: 'full', draft: nowRef.current.payload(), fill: kept.current.d.fill })
  }
  /** A new shop's category (W2): offered in place of the tiles while its name gives none. */
  const offers = useMemo(
    () => (data && d.kind !== 'income' && lines.length <= 1 && shopName && !hint.category && !naming ? newShopCategories({ counterparty: shopName, title: withoutHashTags(d.note), amount: d.amount }, data) : []),
    [data, d.kind, d.note, d.amount, lines.length, shopName, hint.category, naming]
  )
  const known = !!data && !!shopName && Object.hasOwn(data.shopAccounts ?? {}, shopOf(d, data))
  const offerWord = known ? 'Wybierz kategorię' : 'Nowy sklep: wybierz kategorię'
  const openCategories = () => {
    const field = categoryBox.current?.querySelector('input')
    field?.focus()
    field?.click()
  }

  // The rarer fields (W2): under „Więcej pól”; one with something in it is always there.
  if (d.foreign) used.current.add('foreign')
  if (d.gift && d.kind === 'refundable') used.current.add('gift')
  if (loan) used.current.add('loan')
  if (d.note) used.current.add('note')
  if (d.tags?.length || hashed.length) used.current.add('tags')
  const shows = (f: Rare) => more || used.current.has(f)
  const today = warsawNow().date
  const yesterday = addDays(today, -1)
  const showWhen = more || whenOpen || night || d.date > today
  const single = lines.length <= 1 && !share

  // The window as high as the form (`fi:quickFit`): it grows with it, and gets smaller only with another form – never under
  // a pressed button.
  const root = useRef<HTMLDivElement>(null)
  const body = useRef<HTMLDivElement>(null)
  const inner = useRef<HTMLDivElement>(null)
  const fitted = useRef({ key: '', height: 0 })
  const fitKey = [opened, more, whenOpen, d.kind, lines.length > 1, !!share, !!d.editOf].join('|')
  const held = useRef(false)
  const fit = () => {
    if (compact || held.current || sending.current || !root.current || !body.current || !inner.current) return
    const height = root.current.offsetHeight - body.current.offsetHeight + inner.current.offsetHeight
    const was = fitted.current
    if (was.key === fitKey && height <= was.height) return
    fitted.current = { key: fitKey, height }
    void api.quickFit(height)
  }
  const fitRef = useRef(fit)
  fitRef.current = fit
  useLayoutEffect(() => fitRef.current())
  useEffect(() => {
    if (compact) return
    const down = () => {
      held.current = true
    }
    const up = () =>
      setTimeout(() => {
        held.current = false
        fitRef.current()
      }, 0)
    // A line of it may break again without the form drawn anew (the font just loaded).
    const size = new ResizeObserver(() => fitRef.current())
    if (inner.current) size.observe(inner.current)
    window.addEventListener('pointerdown', down, true)
    window.addEventListener('pointerup', up, true)
    window.addEventListener('pointercancel', up, true)
    return () => {
      size.disconnect()
      window.removeEventListener('pointerdown', down, true)
      window.removeEventListener('pointerup', up, true)
      window.removeEventListener('pointercancel', up, true)
    }
  }, [compact, !data])

  const wide = compact ? 'grid grid-cols-[repeat(3,minmax(0,auto))] gap-2' : 'grid gap-1.5'
  const choice = (on: boolean) => cx('btn min-w-0', compact ? 'justify-center' : 'justify-start px-2.5', on && 'border-accent bg-tint font-semibold text-accent hover:text-accent')
  const partsLeft = d.amount - partsNow.reduce((a, l) => a + l.amount, 0)
  // P5: the entry saved last, still as it was saved – on the phone in a series only (its toast waits for the screens).
  const last = data?.lastEntry && !d.editOf && (!compact || series > 0) ? data.lastEntry : null
  // The phone's series: „Zapisano.” beside „Popraw” and „Cofnij”, not on a line of its own over the keyboard.
  const inRow = compact && !!last && !!msg?.ok
  // The whole sentence, in its lines (X-2 – a refusal cut at „dlac…”); the phone's above the buttons.
  const message = msg && (
    <span className={cx('min-w-0 break-words text-[12px] leading-snug', compact ? 'basis-full' : 'line-clamp-3 flex-1', msg.ok ? 'text-fg-strong' : msg.info ? 'text-fg' : 'text-warn')} data-testid="quick-message" data-kind={msg.ok ? 'ok' : msg.info ? 'info' : 'refusal'}>
      {msg.text}
      {msg.ok && series > 0 && /^(Zapisano|Poprawiono)/.test(msg.text) && (
        <span className="text-muted" data-testid="quick-series">
          {' '}
          Dopisano: {series}
        </span>
      )}
    </span>
  )

  return (
    <div ref={root} className="flex h-full flex-col rounded-lg border border-line-strong bg-panel text-[13px]" data-testid="quick-entry">
      {/* The phone's bar holds its 44 pt „×” whole (it stood out of a 34 px one), as the filters' sheet does; what an opening
          offers above the amount stands in it – no line of its own over the keyboard. */}
      <div className={cx('@container flex shrink-0 items-center border-b border-line [-webkit-app-region:drag]', compact ? 'h-[45px] pl-1' : 'h-[37px] gap-3 pr-1.5 pl-3')} data-testid="quick-bar">
        {!(compact && later) && <span className={cx('text-[14px] font-semibold whitespace-nowrap text-fg-strong', compact && 'pl-2')}>Szybki wpis</span>}
        {compact && later && (
          <button type="button" className="shrink-0 px-2 text-[14px] whitespace-nowrap text-accent disabled:opacity-45" disabled={busy || reading} onClick={snooze} data-testid="quick-snooze">
            Przypomnij za 30 min
          </button>
        )}
        <span className="flex-1" />
        {compact && onScreenshot && !d.editOf && (
          <button type="button" className="flex shrink-0 items-center justify-center gap-1.5 px-2 text-[14px] whitespace-nowrap text-accent disabled:opacity-45" disabled={busy || reading} aria-label="Ze zrzutu ekranu" onClick={fromScreenshot} data-testid="quick-screenshot">
            <IconImage size={16} />
            {/* Bigger text (130 %) beside the evening's button: the icon alone. */}
            <span className={later ? 'hidden @[350px]:inline' : undefined}>Ze zrzutu ekranu</span>
          </button>
        )}
        {!compact && later && (
          <button type="button" className="text-[13px] text-accent [-webkit-app-region:no-drag] enabled:hover:underline disabled:opacity-45" disabled={busy} onClick={snooze} data-testid="quick-snooze">
            Przypomnij za 30 min
          </button>
        )}
        {data && !compact && !d.editOf && (
          <button type="button" className="text-[13px] text-accent [-webkit-app-region:no-drag] hover:underline" title="Dokończ ten wpis w Operacjach, ze wszystkimi polami" onClick={toFullForm} data-testid="quick-full">
            Pełny formularz
          </button>
        )}
        <button
          type="button"
          className={cx('flex items-center justify-center text-muted [-webkit-app-region:no-drag] hover:text-fg-strong', compact ? 'h-[44px] w-[48px]' : 'h-[28px] w-[28px] rounded-lg hover:bg-hover')}
          title={compact ? undefined : 'Zamknij (Esc)'}
          aria-label="Zamknij"
          onClick={() => {
            kept.current.at = Date.now()
            void api.quickClose()
          }}
          data-testid="quick-close"
        >
          <IconClose size={12} />
        </button>
      </div>
      {!data ? (
        <div className="flex flex-1 items-center justify-center p-6 text-center text-muted">Otwórz Financial Intel z folderem danych – szybki wpis zapisuje do niego.</div>
      ) : (
        <div ref={body} className={cx('@container min-h-0 flex-1 overflow-auto', reading && 'opacity-45')} inert={reading}>
          {/* A column of its own height: a short window (the phone's keyboard) scrolls it, nothing in it is squeezed. */}
          <div ref={inner} className={cx('flex flex-col px-3', compact ? 'gap-2 pt-2 pb-1.5' : 'gap-2.5 py-3')}>
            {d.editOf && (
              <Note testId="quick-editing" action="Anuluj" actionId="quick-edit-cancel" onAction={cancelCorrection}>
                {data.editing ? `Poprawiasz: ${data.editing.name} ${money(data.editing.amount)}` : 'Poprawiasz zapisany wpis'}
              </Note>
            )}
            {restored && !d.editOf && (
              <Note testId="quick-restored" action="Wyczyść" actionId="quick-clear" onAction={clear}>
                Szkic z poprzedniego otwarcia.
              </Note>
            )}
            <div className="flex shrink-0 flex-col" onPointerDownCapture={pressed} {...echo}>
              <KindSwitch kind={d.kind === 'income' ? 'income' : lines.length > 1 ? (wholeFor(lines) ? 'refundable' : 'expense') : share ? 'expense' : d.kind} memberId={lines.length > 1 ? wholeFor(lines) : d.memberId} members={data.members} onChange={changeKind} />
            </div>
            {/* Bigger text on the phone (130 % – 288 px): today's amount goes on a line of its own, the amount stays whole. */}
            <div className={cx('flex items-center gap-3', compact && 'flex-wrap gap-y-1.5')}>
              <div
                className={cx('relative min-w-0 flex-1', compact && 'min-w-[196px]')}
                data-field-box
                onFocus={() => setAt('amount')}
                onBlur={() => setAt(null)}
                onKeyDown={(e) => {
                  // The amount, Tab, the shop (AP-20, SW.36) – the tiles between them have their Alt+1…5.
                  if (e.key !== 'Tab' || e.shiftKey || e.ctrlKey || e.altKey || e.metaKey || !nameField()) return
                  e.preventDefault()
                  nameField()!.focus()
                }}
              >
                <AmountField ref={amountRef} className="h-[44px] pr-[38px] text-[22px] font-semibold" value={d.amount || null} allowEmpty onDraft={(v) => setTyped(v === undefined ? null : (v ?? 0))} onChange={(v) => { setOldAmount(false); set({ amount: v ?? 0 }) }} aria-label="Kwota" data-testid="quick-amount" />
                <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[15px] text-muted">zł</span>
              </div>
              {preview?.today && (
                <div className={cx('min-w-0 shrink-0 leading-tight', compact ? 'flex w-full items-baseline gap-2 @[350px]:block @[350px]:w-[118px]' : 'w-[140px]')} title={preview.today.before != null ? `Przed wpisem: ${money(preview.today.before)}` : undefined} data-testid="quick-today">
                  <div className="text-[13px] text-muted">{preview.today.label}</div>
                  <div className={cx('num truncate text-[15px] font-semibold', preview.today.value < 0 ? 'text-down' : 'text-fg-strong')} data-testid="quick-today-amount">
                    {money(preview.today.value)}
                  </div>
                </div>
              )}
            </div>
            {d.kind === 'income' ? (
              (data.last || data.members.some((m) => m.back)) && (
                <div className="flex flex-col gap-2" data-testid="quick-returns">
                  {data.members.map(
                    (m) =>
                      !!m.back && (
                        <button key={m.id} type="button" className={cx('btn w-full justify-center', d.household && d.memberId === m.id && d.amount === m.back && 'border-accent bg-tint font-semibold text-accent hover:text-accent')} onClick={() => payBack(m)} data-testid="quick-pay-back" data-member={m.id}>
                          <span className="truncate">{hide ? `${m.name} oddaje całość` : `${m.name} oddaje ${money(m.back)}`}</span>
                        </button>
                      )
                  )}
                  {data.last && !d.editOf && <Repeat t={data.last} money={money} onClick={repeat} className="btn self-start" />}
                </div>
              )
            ) : offers.length ? (
              <div className="flex flex-col gap-1" onPointerDownCapture={pressed} data-testid="quick-offers">
                {compact && <Hint>{offerWord}</Hint>}
                <div className={cx(wide, !compact && 'grid-cols-[repeat(3,minmax(0,auto))]')}>
                  {!compact && <span className="flex h-[32px] w-[118px] items-center text-[12px] leading-4 text-muted">{offerWord}</span>}
                  {offers.map((c) => (
                    <button key={c.id} type="button" className={choice(d.categoryId === c.id)} aria-pressed={d.categoryId === c.id} title={c.label} onClick={() => goOn(() => set({ categoryId: c.id }, 'category'))} data-testid="quick-offer" data-id={c.id}>
                      <span className="truncate">{c.name}</span>
                    </button>
                  ))}
                  <button type="button" className={cx('btn min-w-0 border-transparent bg-transparent text-muted', compact ? 'justify-center' : 'justify-start px-2.5')} onClick={openCategories} data-testid="quick-offer-other">
                    Inna…
                  </button>
                </div>
              </div>
            ) : (
              (data.last || !!data.templates?.length) && (
                <div className="flex flex-col gap-1" data-testid="quick-templates">
                  {compact && !!data.templates?.length && <Hint>{amount <= 0 ? 'Wpisz kwotę i dotknij sklepu – wpis zapisze się od razu' : d.editOf ? 'Dotknięcie sklepu od razu zapisuje poprawkę' : 'Dotknięcie sklepu od razu zapisuje wpis'}</Hint>}
                  <div className={cx(wide, !compact && 'grid-cols-3')}>
                    {(data.templates ?? []).map((t, i) => (
                      <button
                        key={`${t.counterparty}|${t.categoryId}`}
                        type="button"
                        className={choice(!!shopName && shopOf(d, data) === shopOf(t, data))}
                        title={[t.counterparty, cats.get(t.categoryId ?? '')?.label].filter(Boolean).join(' · ')}
                        aria-keyshortcuts={compact ? undefined : `Alt+${i + 1}`}
                        onClick={(e) => tileOnce(e, () => takeShop(t, true))}
                        data-testid="quick-template"
                        data-name={t.counterparty}
                      >
                        {!compact && (
                          <span className="num shrink-0 text-[12px] font-normal text-muted" aria-hidden data-testid="quick-template-key">
                            {i + 1}
                          </span>
                        )}
                        <span className="truncate">{t.counterparty}</span>
                      </button>
                    ))}
                    {data.last && !d.editOf && <Repeat t={data.last} money={money} onClick={repeat} className={choice(false)} />}
                  </div>
                </div>
              )
            )}
            <Row label={d.kind === 'income' ? 'Od kogo' : 'Gdzie'}>
              {/* The names of the history (Z7, UX-72); one taken goes the way a name typed does – its shop's category and account follow (D1). */}
              <div
                ref={nameBox}
                onFocus={() => setAt('name')}
                onBlur={() => {
                  setAt(null)
                  nameLeft()
                }}
              >
                <CounterpartyField
                  value={d.counterparty}
                  onChange={(counterparty) => set({ counterparty })}
                  history={counterpartyNames}
                  // A finger does not type three letters to fix the rest: the phone has the tiles and the list.
                  complete={compact || d.kind === 'income' ? undefined : complete}
                  maxLength={300}
                  placeholder={d.kind === 'income' ? 'firma albo osoba' : 'inny sklep, usługa albo osoba'}
                  aria-label={d.kind === 'income' ? 'Od kogo' : 'Gdzie'}
                  data-testid="quick-counterparty"
                />
              </div>
            </Row>
            {d.kind !== 'income' && lines.length <= 1 && (
              <Row
                label="Kategoria"
                word={
                  d.categoryId && d.fill.category && d.fill.category !== 'hand' ? (
                    <span className="block truncate text-[12px]" title={SHOP_SOURCE_LABEL[d.fill.category]} data-testid="quick-category-source">
                      {SOURCE_WORD[d.fill.category]}
                    </span>
                  ) : undefined
                }
              >
                <div ref={categoryBox} className="flex items-center gap-2">
                  <CategoryPick data={data} value={d.categoryId} onChange={(categoryId) => set({ categoryId }, 'category')} placeholder={shopName ? undefined : 'sama po wybraniu sklepu'} testId="quick-category" />
                  {!share && (
                    <SplitMenu
                      testId="quick-split-menu"
                      items={[
                        {
                          label: 'Na kategorie',
                          hint: 'Kilka kategorii albo część swoja i część domownika',
                          testId: 'quick-split',
                          run: () =>
                            splitTo(
                              [
                                { amount: d.amount, rest: true, guess: d.fill.category !== 'hand', categoryId: d.categoryId, refundable: d.kind === 'refundable' && !!d.memberId, memberId: d.kind === 'refundable' ? d.memberId : null, gift: d.kind === 'refundable' && !!d.gift },
                                { amount: 0, categoryId: null, refundable: false, memberId: null }
                              ],
                              1
                            )
                        },
                        ...(data.members.length > 0
                          ? [
                              {
                                label: 'Na osoby',
                                hint: 'Kilka osób płaci za ten zakup: równo, procentami albo kwotami',
                                testId: 'quick-joint-start',
                                run: () => {
                                  setShare(startShare(d.kind === 'refundable' && d.memberId ? d.memberId : data.members[0]!.id, d.kind === 'refundable' && !!d.gift))
                                  set({ kind: 'expense', memberId: null })
                                }
                              }
                            ]
                          : [])
                      ]}
                    />
                  )}
                </div>
                {ruleHint && (
                  <button
                    type="button"
                    className="mt-0.5 text-left text-[12px] text-accent hover:underline"
                    onClick={() => takeHint(ruleHint)}
                    title="Reguła importu „także dla wpisów ręcznych” – kliknij, by przyjąć"
                    data-testid="quick-rule-hint"
                  >
                    {ruleHintText(ruleHint, { category: (id) => cats.get(id)?.label ?? '', member: (id) => data.members.find((m) => m.id === id)?.name ?? 'domownik' })}
                  </button>
                )}
                {hint.category && !ruleHint && hint.category.id !== d.categoryId && (
                  <button type="button" className="mt-0.5 text-left text-[12px] text-accent hover:underline" onClick={() => (closedNow(), set({ fill: { ...d.fill, category: null, given: undefined } }))} title={SHOP_SOURCE_LABEL[hint.category.source]} data-testid="quick-officer">
                    podpowiedź: {cats.get(hint.category.id)?.label}
                  </button>
                )}
              </Row>
            )}
            {d.kind !== 'income' && share && (
              <Row label="Wspólnie">
                <ShareEditor share={share} total={d.amount} members={data.members} onChange={setShare} onClear={() => setShare(null)} testId="quick-joint" />
              </Row>
            )}
            {d.kind !== 'income' && lines.length > 1 && (
              <div ref={linesRef} className="flex flex-col gap-1.5 border-l-2 border-line-strong pl-2" data-testid="quick-lines">
                {partsNow.map((l, i) => (
                  <div
                    key={i}
                    // The phone (przegląd R2 P-2): the amount's track as wide as its field (`--amount-track`, `phone.css`), the category
                    // beside it, who pays on a line of its own – three columns at 130 % left the category a few px.
                    className={cx('grid items-center gap-1.5', compact ? 'grid-cols-[calc(var(--amount-track,114px)+24px)_minmax(0,1fr)]' : 'grid-cols-[108px_minmax(0,1fr)_auto]')}
                    data-testid="quick-line"
                  >
                    <RestMark on={!!l.rest} amount={l.amount}>
                      <AmountField
                        value={l.amount || null}
                        allowEmpty
                        onDraft={(v) => setTyping(v === undefined ? null : { i, amount: v ?? 0 })}
                        // Typed by hand, the part no longer takes the rest (D2).
                        onChange={(v) => setLines((ls) => ls.map((x, j) => (j === i ? { ...x, amount: v ?? 0, rest: false } : x)))}
                        aria-label={`Część ${i + 1}`}
                      />
                    </RestMark>
                    <CategoryPick data={data} value={l.categoryId} onChange={(categoryId) => setLines(lines.map((x, j) => (j === i ? { ...x, categoryId, guess: false } : x)))} />
                    <div className={compact ? 'col-span-full' : 'contents'}>
                      <MemberPick
                        data={data}
                        compact
                        none="ja"
                        value={l.refundable ? l.memberId : null}
                        onChange={(memberId) => setLines(lines.map((x, j) => (j === i ? { ...x, refundable: !!memberId, memberId } : x)))}
                        testId="quick-line-financer"
                      />
                    </div>
                  </div>
                ))}
                <div className="flex items-center gap-3 text-[12px]">
                  <button type="button" className="text-accent hover:underline" onClick={() => splitTo([...lines, { amount: Math.max(0, partsLeft), categoryId: null, refundable: false, memberId: null }], lines.length)}>
                    + część
                  </button>
                  <button
                    type="button"
                    className="text-muted hover:text-fg-strong"
                    onClick={() => {
                      const whole = wholeFor(lines)
                      dropLines()
                      set({ kind: whole ? 'refundable' : 'expense', memberId: whole })
                    }}
                  >
                    bez podziału
                  </button>
                  {partsLeft !== 0 && (
                    <span className="text-warn" data-testid="quick-split-left">
                      nierozdzielone: {money(partsLeft)}
                    </span>
                  )}
                </div>
              </div>
            )}
            {d.kind === 'income' && data.members.length > 0 && (
              <Row label="Od domownika">
                <div className="flex items-center gap-1.5">
                  <MemberPick
                    data={data}
                    value={d.household ? d.memberId : null}
                    onChange={(memberId) => set({ household: !!memberId, memberId, advance: data.members.find((m) => m.id === memberId)?.inflow === 'advance', advanceChosen: false })}
                    none="— nie —"
                    testId="quick-payer"
                  />
                  {d.household && d.memberId && (
                    <Segmented
                      size="sm"
                      // A member „pytaj” (AP-19, SW sp. 3): no answer given beforehand – the user chooses.
                      value={restOpen ? null : d.advance ? 'advance' : 'income'}
                      onChange={(v) => set({ advance: v === 'advance', advanceChosen: true })}
                      options={[
                        { value: 'income', label: 'przychód' },
                        { value: 'advance', label: 'zaliczka' }
                      ]}
                      aria-label="Reszta wpłaty domownika"
                    />
                  )}
                </div>
              </Row>
            )}
            {/* Who passes money through this member (D81, D102): their part of this transfer, typed or left empty. */}
            {d.kind === 'income' && d.household && through.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 pl-[82px] text-[12px]">
                <button
                  type="button"
                  className={cx(currentSurplusView && currentSurplusView.free >= 0 ? 'text-accent hover:underline' : 'cursor-not-allowed text-dim')}
                  disabled={!currentSurplusView || currentSurplusView.free < 0}
                  title="Najpierw całe długi, nadwyżka po równo na osoby – grosze reszty nadawcy"
                  onClick={applyEven}
                  data-testid="quick-surplus-even"
                >
                  po równo
                </button>
                <button
                  type="button"
                  className={cx(canByDebts ? 'text-accent hover:underline' : 'cursor-not-allowed text-dim')}
                  disabled={!canByDebts}
                  title="Najpierw całe długi, nadwyżka w proporcji do tego, ile każdy miał oddać"
                  onClick={applyDebts}
                  data-testid="quick-surplus-debts"
                >
                  proporcjonalnie do długów
                </button>
              </div>
            )}
            {d.kind === 'income' &&
              d.household &&
              through.map((m) => {
                const sh = shares[m.id] ?? 0
                const mOwed = Math.max(0, m.owed)
                const surplus = Math.max(0, sh - mOwed)
                const currentAs = quickShareAs(m, shareAs)
                return (
                  <Row key={m.id} label={`W tym za ${m.name}`}>
                    <div className="flex flex-wrap items-center gap-2">
                      <AmountField
                        className="w-[110px]"
                        value={shares[m.id] || null}
                        allowEmpty
                        onChange={(v) => setShares((x) => ({ ...x, [m.id]: v ?? 0 }))}
                        aria-label={`W tym za ${m.name}`}
                        data-testid="quick-share"
                      />
                      <span className="text-[12px] text-muted">
                        {m.owed ? (surplus > 0 ? `ma oddać ${money(m.owed)}, nadwyżka ${money(surplus)}` : `ma oddać ${money(m.owed)}`) : 'nic do oddania'}
                      </span>
                      {surplus > 0 && (
                        <Segmented
                          size="sm"
                          value={currentAs}
                          onChange={(v) => setShareAs((x) => ({ ...x, [m.id]: { as: v as SurplusAs, chosen: true } }))}
                          options={[
                            { value: 'income', label: 'przychód' },
                            { value: 'advance', label: 'zaliczka' }
                          ]}
                          aria-label={`Nadwyżka – ${m.name}`}
                          data-testid="quick-share-as"
                        />
                      )}
                      {surplus > 0 && currentAs === null && (
                        <span className="text-[12px] text-warn" data-testid="quick-share-ask">
                          pytaj: wybierz
                        </span>
                      )}
                    </div>
                  </Row>
                )
              })}
            <div className="flex flex-col gap-1" onPointerDownCapture={pressed}>
              <div className={compact ? 'flex flex-wrap gap-2' : 'grid grid-cols-4 gap-1.5'} {...echo} data-testid="quick-chips">
                {/* The account's own list under a button as the others (the system's one – the phone's wheel). */}
                <span className={cx('btn relative min-w-0 justify-center has-[select:focus-visible]:outline-2 has-[select:focus-visible]:outline-offset-2 has-[select:focus-visible]:outline-accent', compact && 'max-w-[45%] flex-auto')} title={`Konto: ${data.accounts.find((a) => a.id === d.accountId)?.name ?? 'nie wybrano'}`}>
                  <span className="truncate">{data.accounts.find((a) => a.id === d.accountId)?.name ?? 'Konto…'}</span>
                  <select className="absolute inset-0 h-full w-full cursor-pointer opacity-0" value={d.accountId} onChange={(e) => set({ accountId: e.currentTarget.value }, 'account')} aria-label="Konto" data-testid="quick-account">
                    {!data.accounts.some((a) => a.id === d.accountId) && <option value={d.accountId}>—</option>}
                    {data.accounts.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name}
                      </option>
                    ))}
                  </select>
                </span>
                <button
                  type="button"
                  className={cx('btn min-w-0 justify-center', compact && 'flex-auto', night && 'text-warn')}
                  aria-expanded={showWhen}
                  title="Dzień i godzina"
                  onClick={() => {
                    const open = !showWhen
                    flushSync(() => setWhenOpen(open))
                    if (open) whenRef.current?.querySelector('input')?.focus()
                  }}
                  data-testid="quick-when"
                >
                  <span className="truncate">
                    {d.date === today ? 'dziś' : dm(d.date)}
                    {d.time ? ` ${d.time}` : ''}
                  </span>
                </button>
                <button
                  type="button"
                  className={cx('btn min-w-0 justify-center', compact && 'flex-auto', d.date === yesterday && 'border-accent bg-tint font-semibold text-accent hover:text-accent')}
                  aria-pressed={d.date === yesterday}
                  title={d.date === yesterday ? 'Z powrotem dziś' : 'Zakup z wczoraj – bez godziny'}
                  onClick={() =>
                    goOn(() => {
                      // An evening's entry has no hour of its day (T2) – back from yesterday too.
                      const { date, time } = blank({ ...data, draftDay: data.draftDay === today ? today : null })
                      set(d.date === yesterday ? { date, time } : { date: yesterday, time: null })
                    })
                  }
                  data-testid="quick-yesterday"
                >
                  wczoraj
                </button>
                <button
                  type="button"
                  className={cx('btn min-w-0 justify-center px-1.5', compact && 'flex-auto')}
                  aria-expanded={more}
                  onClick={() => {
                    flushSync(() => setMore(!more))
                    storeMore(!more)
                    if (!more) moreRef.current?.scrollIntoView({ block: 'nearest' })
                  }}
                  data-testid="quick-more"
                >
                  {more ? 'Mniej pól' : 'Więcej pól'}
                </button>
              </div>
              {/* The shop changed the account the entry began with: said – nobody chose it (D1). */}
              {d.fill.account === 'history' && d.accountId !== d.fill.baseAccount && (
                <span className="text-[12px] text-muted">
                  Konto {data.accounts.find((a) => a.id === d.accountId)?.name ?? ''}: <span data-testid="quick-account-source">jak ostatnio</span>
                </span>
              )}
            </div>
            {showWhen && (
              <Row label="Kiedy">
                <div ref={whenRef} className="flex flex-wrap items-center gap-2" data-testid="quick-when-row">
                  <DateField className="w-[104px]" value={d.date} notAfter={today} onChange={(date) => date && set({ date })} aria-label="Data" data-testid="quick-date" />
                  <TimeField className="w-[64px]" value={d.time} allowEmpty onChange={(time) => set({ time })} aria-label="Godzina" data-testid="quick-time" />
                  {night && <span className="text-[12px] text-warn">cisza nocna</span>}
                  {d.date > today && (
                    <span className="text-[12px] text-warn" data-testid="quick-future">
                      w przyszłości – do salda od {dm(d.date)}
                    </span>
                  )}
                </div>
              </Row>
            )}
            {(asks || night) && (
              <div ref={logRef} className={cx('flex flex-col gap-1.5 border-l-2 pl-2', night ? 'border-warn' : 'border-line-strong')} data-testid="quick-log">
                {asks && (
                  <div className="flex items-center gap-2" data-testid="quick-impulse" data-state={d.impulse ?? 'none'}>
                    <span className="text-fg">Plan czy impuls?</span>
                    <Segmented
                      size="sm"
                      value={d.impulse}
                      onChange={(impulse) => set({ impulse })}
                      options={[
                        { value: 'plan', label: 'plan' },
                        { value: 'impulse', label: 'impuls' }
                      ]}
                      aria-label="Plan czy impuls"
                    />
                    {!compact && (
                      <span className="text-[12px] text-muted" data-testid="quick-impulse-keys">
                        Alt+P / Alt+I
                      </span>
                    )}
                  </div>
                )}
                {night && (
                  <>
                    <input ref={logNoteRef} className="input" value={d.logNote} onChange={(e) => set({ logNote: e.currentTarget.value })} maxLength={500} placeholder={NIGHT_WHY} aria-label={NIGHT_WHY} data-testid="quick-log-note" />
                    <LimitHint length={d.logNote.length} max={500} />
                    <label className="flex items-center gap-1.5 text-[12px] text-muted">
                      <input type="checkbox" checked={nightOk} onChange={(e) => setNightOk(e.currentTarget.checked)} data-testid="quick-night-ok" />
                      {nightConfirm(data.quietHours)}
                    </label>
                  </>
                )}
              </div>
            )}
            {(more || used.current.size > 0) && (
              <div ref={moreRef} className={cx('flex flex-col', compact ? 'gap-2' : 'gap-2.5')} data-testid="quick-more-fields">
                {shows('gift') && d.kind === 'refundable' && single && (
                  <Row label="Prezent">
                    <label className="flex w-fit items-center gap-1.5 text-muted" title="Prezent: nic nie jest winna / winien – najpierw z zaliczki, resztę pokrywa bufor">
                      <input type="checkbox" checked={!!d.gift} onChange={(e) => set({ gift: e.currentTarget.checked })} data-testid="quick-gift" />
                      nic nie ma do oddania
                    </label>
                  </Row>
                )}
                {/* D100: any inflow – whoever sent it – may repay a loan given, all of it or a part; the rest as above. */}
                {shows('loan') && d.kind === 'income' && (data.loans?.length ?? 0) > 0 && (
                  <Row label="Spłata pożyczki">
                    <div className="flex items-center gap-1.5">
                      <select
                        className="input min-w-0 flex-1"
                        value={loan?.loanId ?? ''}
                        onChange={(e) => {
                          const id = e.currentTarget.value
                          setLoan(id ? { loanId: id, amount: null } : null)
                        }}
                        aria-label="Spłata pożyczki"
                        data-testid="quick-loan"
                      >
                        <option value="">— nie —</option>
                        {data.loans!.map((l) => (
                          <option key={l.id} value={l.id}>
                            {l.name} (zostało {money(l.open)})
                          </option>
                        ))}
                      </select>
                      {loan && (
                        <AmountField
                          className="w-[110px]"
                          value={loanNow?.amount || null}
                          allowEmpty
                          onChange={(v) => setLoan((x) => typedLoan(x, v))}
                          aria-label="Kwota spłaty pożyczki"
                          data-testid="quick-loan-amount"
                        />
                      )}
                    </div>
                  </Row>
                )}
                {/* AP-48 (T493): a trip's purchase in its currency, information only. */}
                {shows('foreign') && (
                  <Row label="Waluta">
                    {d.foreign ? (
                      <ForeignField
                        value={d.foreign.amount > 0 ? d.foreign : null}
                        pln={d.kind === 'income' ? d.amount : -d.amount}
                        currency={d.foreign.currency}
                        open
                        onOpen={(open, c) => setD((x) => ({ ...x, foreign: open ? { amount: x.foreign?.amount ?? 0, currency: c ?? x.foreign?.currency ?? DEFAULT_CURRENCY } : null }))}
                        onChange={(f) => setD((x) => ({ ...x, foreign: f ?? (x.foreign ? { amount: 0, currency: x.foreign.currency } : null) }))}
                        testId="quick-foreign"
                      />
                    ) : (
                      <button type="button" className="text-accent hover:underline" onClick={() => set({ foreign: { amount: 0, currency: data.lastCurrency ?? DEFAULT_CURRENCY } })} data-testid="quick-foreign-open">
                        + kwota w walucie
                      </button>
                    )}
                  </Row>
                )}
                {shows('note') && (
                  <Row label="Notatka">
                    <input className="input" value={d.note} onChange={(e) => set({ note: e.currentTarget.value })} maxLength={500} aria-label="Notatka" data-testid="quick-note" />
                    <LimitHint length={d.note.length} max={500} />
                  </Row>
                )}
                {/* F17: a trip's, a project's tags – „#słowo” in the name or the note adds one too; the last one in a click. */}
                {shows('tags') && (
                  <Row label="Tagi">
                    <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                      <TagsField className="w-full basis-full" value={d.tags ?? []} onChange={(tags) => set({ tags })} known={data.knownTags ?? []} testId="quick-tags" />
                      {/* „#słowo” typed in the name or the note (AP-20, SW sp. 5): shown before saving – it is saved as a tag too. */}
                      {hashed.map((tag) => (
                        <span key={tag} className="chip shrink-0 px-1.5 text-[12px] text-muted" title="Z „#” w nazwie albo notatce – zapisze się jako tag; usuń „#” z tekstu, by go nie dodawać" data-testid="quick-tag-hash" data-tag={tag}>
                          #{tag}
                        </span>
                      ))}
                      {data.lastTag && !(d.tags ?? []).some((x) => tagKey(x) === tagKey(data.lastTag!)) && (
                        <button type="button" className="chip shrink-0 px-1.5 text-[12px]" title="Tag ostatnich dni" onClick={() => set({ tags: withTags(d.tags ?? [], [data.lastTag!]) })} data-testid="quick-tag-last">
                          + #{data.lastTag}
                        </button>
                      )}
                    </div>
                  </Row>
                )}
              </div>
            )}
            {!!preview?.notes.length && (
              <div className="flex flex-col gap-0.5 rounded-lg border border-line bg-raised px-2 py-1.5 text-[12px] text-muted" data-testid="quick-preview">
                {preview.notes}
              </div>
            )}
          </div>
        </div>
      )}
      <div className="flex shrink-0 flex-col gap-1.5 border-t border-line px-3 py-[7px]">
        {last && (
          <div className="flex min-w-0 items-center gap-3 text-[13px]" data-testid="quick-last">
            <span className="flex min-w-0 flex-1 flex-col leading-4 text-muted">
              <span className="truncate">
                Ostatnio: {last.name} <span className="num">{money(last.amount)}</span>
                {last.day ? ` (${dm(last.day)})` : ''}
              </span>
              {inRow && message}
            </span>
            {/* The amount begun for the next entry goes to its draft first – the phone's tap leaves the field typed in. */}
            <button type="button" className="shrink-0 text-accent enabled:hover:underline disabled:opacity-45" disabled={reading} onClick={(e) => lastOnce(e, () => settle() && ask({ do: 'edit', id: last.id }))} data-testid="quick-last-edit">
              Popraw
            </button>
            <button type="button" className="shrink-0 text-accent enabled:hover:underline disabled:opacity-45" disabled={reading} onClick={(e) => lastOnce(e, () => ask({ do: 'undo', id: last.id }))} data-testid="quick-last-undo">
              Cofnij
            </button>
          </div>
        )}
        <div className={cx('flex items-center gap-2', compact && 'flex-wrap justify-end')}>
          {reading ? (
            <span className="min-w-0 basis-full text-[13px] leading-snug text-fg" role="status" data-testid="quick-reading">
              Wczytywanie zdjęcia…
            </span>
          ) : (
            !inRow && message
          )}
          {!msg && !compact && (
            <span className="flex-1 text-[12px] leading-[18px] text-muted" data-testid="quick-keys">
              Enter: zapisz, Ctrl+Enter: zapisz i następny
              {!!data?.templates?.length && d.kind !== 'income' && !offers.length && (
                <>
                  <br />
                  Alt+1{data.templates.length > 1 ? ` do ${data.templates.length}` : ''}: wybierz sklep
                </>
              )}
            </span>
          )}
          {/* The phone has no Ctrl+Enter (D112 Q9, T692): the series of receipts (F7) from a button – saved, the sheet stays. */}
          {compact && (
            <button type="button" className="btn" disabled={!data || busy || reading} onClick={(e) => saveOnce(e, () => submit(true))} data-testid="quick-save-next">
              Zapisz i następny
            </button>
          )}
          <button ref={saveButton} type="button" className="btn btn-accent" disabled={!data || busy || reading} onClick={() => submit()} data-testid="quick-save">
            Zapisz
          </button>
        </div>
      </div>
    </div>
  )
}

/** A word over the tiles on the phone: what a tap does. */
function Hint({ children }: { children: ReactNode }) {
  return (
    <span className="text-[13px] leading-4 text-muted" data-testid="quick-hint">
      {children}
    </span>
  )
}

/** A line over the form with one thing to do about it: a draft kept, an entry being corrected. */
function Note({ children, action, onAction, testId, actionId }: { children: ReactNode; action: string; onAction: () => void; testId: string; actionId: string }) {
  return (
    <div className="flex min-w-0 items-center gap-3 rounded-lg border border-line bg-tint px-2.5 py-1.5 text-fg" data-testid={testId}>
      <span className="min-w-0 flex-1 truncate">{children}</span>
      <button type="button" className="shrink-0 text-accent hover:underline" onClick={() => (closedNow(), onAction())} data-testid={actionId}>
        {action}
      </button>
    </div>
  )
}

/** „Powtórz ostatni” (F7): what it repeats is in its tip. */
function Repeat({ t, money, onClick, className }: { t: QuickTemplate; money: (g: number) => string; onClick: (t: QuickTemplate) => void; className: string }) {
  return (
    <button type="button" className={className} title={`${t.counterparty || (t.kind === 'income' ? 'wpływ' : 'wydatek')} · ${money(t.amount)}`} onClick={() => onClick(t)} data-testid="quick-repeat">
      <span className="truncate">Powtórz ostatni</span>
    </button>
  )
}

function CategoryPick({ data, value, onChange, placeholder, testId }: { data: QuickData; value: string | null; onChange: (id: string | null) => void; placeholder?: string; testId?: string }) {
  // The tree as the editor's field has it (Z7): the main categories, each followed by its subcategories.
  const choices = useMemo<CategoryChoice[]>(
    () => data.categories.filter((c) => c.mainId === c.id).flatMap((m) => [{ id: m.id, label: m.label, main: true }, ...data.categories.filter((c) => c.mainId === m.id && c.id !== m.id).map((c) => ({ id: c.id, label: c.label, main: false }))]),
    [data.categories]
  )
  return <CategoryCombobox className="min-w-0 flex-1 text-ellipsis" enterOpens={false} choices={choices} recent={data.recentCategories} value={value} onChange={onChange} placeholder={placeholder} data-testid={testId} />
}
