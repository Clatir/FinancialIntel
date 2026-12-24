import { useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import type { QuickData, QuickResult, QuickTemplate } from '@shared/api'
import { addDays, inClockWindow, warsawNow } from '@shared/calc/dates'
import { energyAfter } from '@shared/calc/fleet'
import { impulseAmount } from '@shared/calc/operations'
import { dm } from '@shared/calc/briefing'
import { followShop, isUnusual, NO_HINT, noFill, SHOP_SOURCE_LABEL, shopHint, shopKey, type ShopFill, type ShopHint } from '@shared/calc/shops'
import { hintChanges, manualRuleHint, ruleHintText, type RuleHint } from '@shared/import/officer'
import { fold } from '@shared/fold'
import { deepEqual } from '@shared/merge'
import { newId } from '@shared/ids'
import { HOUSE_MEMBER_ID, type Share } from '@shared/schema'
import { shareAmounts, shareComplete, startShare } from '@shared/calc/share'
import { ShareEditor } from '../household/ShareEditor'
import { financeLabel } from '../household/financeWords'
import { TagsField } from '../../components/TagsField'
import { hashTags, tagKey, withoutHashTags, withTags } from '@shared/calc/tags'
import { quickPartLines, quickShareAs, quickSurplusInput, restToChoose, senderOwn, withRest } from '@shared/calc/quick'
import { debtShares, evenShares, surplusView, type SurplusAs, type SurplusShare, type SurplusView } from '@shared/calc/household'
import { AMOUNT_MASK, AmountField, DateField, plnText, setAmountsHidden, TimeField } from '../../components/fields'
import { CompactContext, LimitHint, Segmented, cx } from '../../components/ui'
import { ownsEscape } from '../../components/AnchoredList'
import { IconClose } from '../../components/icons'
import { api } from '../../lib/api'
import type { QuickDraft } from '../../store/quickHost'
import { useUi } from '../../store/ui'
import { fieldWords } from './fieldWords'
import { NIGHT_REFUSAL, NIGHT_WHY, nightConfirm } from './nightWords'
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
 * D142) stays with it – its fresh drafts („Wyczyść”, a template) are of that day still; data of a new opening says its own.
 */
export const keptDay = (prev: QuickData | null, fresh: QuickData | null): QuickData | null =>
  fresh && prev?.draftDay && fresh.draftDay === undefined ? { ...fresh, draftDay: prev.draftDay } : fresh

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

/** A draft closed unsaved (Esc, the tray, the shortcut) waits this long for the next opening (F7). */
export const KEEP_DRAFT_MS = 30 * 60 * 1000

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

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[86px_minmax(0,1fr)] items-center gap-2">
      <span className="text-[12px] text-muted">{label}</span>
      <div className="min-w-0">{children}</div>
    </div>
  )
}

/**
 * The quick entry window (spec, „Szybki wpis”): an expense, an income or a purchase a household member finances in a few keys –
 * the amount, the officer's category, the account, the time; today's energy after it before saving; a split receipt;
 * the captain's log from the threshold and the quiet hours' confirmation. Enter saves, Esc closes. On the phone (a sheet –
 * `CompactContext`, U-3 / X-3, D112 Q9): no words of keys, „Zapisz i następny” a button of the footer.
 */
export function QuickApp() {
  const compact = useContext(CompactContext)
  const [data, setData] = useState<QuickData | null>(null)
  const dataRef = useRef(data)
  dataRef.current = data
  const [d, setD] = useState<Draft>(() => freshDraft(null))
  const [lines, setLines] = useState<Line[]>([])
  // The amount being typed in a receipt's part: the rest follows it at once (D2), the part takes it when left.
  const [typing, setTyping] = useState<{ i: number; amount: number } | null>(null)
  const linesRef = useRef<HTMLDivElement>(null)
  // A purchase financed by several people (D83, „Wspólnie”).
  const [share, setShare] = useState<Share | null>(null)
  // Others' money in a member's transfer (D81, „w tym za …”), by member.
  const [shares, setShares] = useState<Record<string, number>>({})
  // D102: a member's surplus goal ('income' | 'advance'), chosen explicitly by user.
  const [shareAs, setShareAs] = useState<Record<string, { as: SurplusAs; chosen: boolean }>>({})
  // The part repaying a loan given (D100, T359 – whoever sent it): its loan; its amount typed, else what the loan still
  // owes, at most what the inflow has left (null).
  const [loan, setLoan] = useState<QuickLoan | null>(null)
  const loanRef = useRef(loan)
  loanRef.current = loan
  const [nightOk, setNightOk] = useState(false)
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
  // A field refused what was typed in it (the Enter that left it does not save the old value in its place – AP-15).
  const refused = useRef(false)
  // What the fields said about values they took changed during the action that saves (an Enter, a click): said again with
  // its answer (T400, T413, T417 – never silently). A new key or click starts afresh: a word said before was in the footer.
  const [words] = useState(fieldWords)
  const amountRef = useRef<HTMLInputElement>(null)
  // The field typed in: „Plan czy impuls?” waits until the shop is named (P3).
  const [at, setAt] = useState<'amount' | 'name' | null>(null)
  const [opened, setOpened] = useState(0)
  // „Zapisz i następny” (F7, Ctrl+Enter): the window stays, the series counts.
  const [series, setSeries] = useState(0)
  const next = useRef(false)
  // The draft as typed and when it was last touched: closed unsaved, it waits for the next opening (F7).
  const kept = useRef({ d, lines, share, shares, shareAs, loan, nightOk, at: 0 })
  kept.current = { d, lines, share, shares, shareAs, loan, nightOk, at: kept.current.at }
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
  const left = useRef<typeof kept.current | null>(null)
  useEffect(() => {
    if (opened) amountRef.current?.focus()
  }, [opened])

  // This window has no toasts (AP-15, AF-17, T413): what a field says goes to the footer – a refusal („Nieprawidłowa kwota…”)
  // holds back the Enter that left the field; a word about a value taken changed („Tag … skrócony”) does not, it is said
  // with the save's answer too.
  useEffect(
    () =>
      useUi.subscribe((s) => {
        const t = s.toasts.at(-1)
        if (!t) return
        // On the phone this window is a sheet over the screens, mounted all the time: while it is closed the toasts are the
        // screens' own (a „Cofnij” of Ustawienia), never taken for a refusal of the entry.
        if (quickHidden(document)) return
        useUi.setState({ toasts: [] })
        const refusal = t.kind === 'error'
        if (refusal) refused.current = true
        else words.word(t.text)
        setMsg({ ok: false, text: t.text, ...(refusal ? {} : { info: true }) })
      }),
    []
  )

  useEffect(() => {
    document.title = 'Szybki wpis – Financial Intel'
    const offData = api.onQuickData((fresh) => {
      if (closing.current) clearTimeout(closing.current)
      closing.current = null
      setData(fresh)
      setAmountsHidden(!!fresh?.hideAmounts)
      const k = kept.current
      // Closed unsaved within the last 30 minutes: it is still here (F7) – „Wyczyść” starts afresh.
      const keep = typedIn(k.d, k.lines, k.share) && Date.now() - k.at <= KEEP_DRAFT_MS
      if (!keep) {
        setD(freshDraft(fresh))
        setLines([])
        setShare(null)
        setShares({})
        setShareAs({})
        setLoan(null)
        setNightOk(false)
      } else if (fresh) setD((x) => withAccounts(x, fresh))
      left.current = keep ? { ...k } : null
      setTyping(null)
      setRestored(keep)
      setMsg(null)
      words.reset()
      setSeries(0)
      setBusy(false)
      sending.current = false
      // Focus after the reset has rendered (an earlier focus would take the previous amount as its draft).
      setOpened((n) => n + 1)
    })
    const offResult = api.onQuickResult((r: QuickResult) => {
      // Taken but not on the disk yet (AP-1): said as a warning, never as „Zapisano.”. The fields' words with it.
      const said = words.answer()
      setMsg({ ok: r.ok && !r.pending, text: [r.message, ...said].join(' ') })
      setRestored(false)
      left.current = null
      if (r.ok && next.current) {
        // „Zapisz i następny” (F7): a fresh draft of the same account, day, kind and tags (a trip's receipts – F17), the
        // currency open with no amount (AP-48); the energy as it is now.
        next.current = false
        if (r.data) setData((x) => keptDay(x, r.data!))
        setD((x) => ({
          ...freshDraft(null, x.accountId),
          date: x.date,
          // An hour of the quiet hours was this purchase's (P1): the next one says its own, or none.
          time: inNight(x.time, dataRef.current) ? null : x.time,
          kind: x.kind === 'income' ? 'income' : 'expense',
          ...(x.tags?.length ? { tags: x.tags } : {}),
          ...(x.foreign ? { foreign: { amount: 0, currency: x.foreign.currency } } : {})
        }))
        setLines([])
        setShare(null)
        setShares({})
        setShareAs({})
        setLoan(null)
        setNightOk(false)
        kept.current.at = 0
        setSeries((n) => n + 1)
        sending.current = false
        setBusy(false)
        setOpened((n) => n + 1)
        return
      }
      next.current = false
      if (r.ok) {
        // Saved: a fresh draft (a new id) right away, the window stays locked until it opens again.
        setD((x) => freshDraft(dataRef.current, x.accountId))
        setLines([])
        setShare(null)
        setShares({})
        setShareAs({})
        setLoan(null)
        setNightOk(false)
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
      } else {
        sending.current = false
        setBusy(false)
      }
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
  const night = d.kind !== 'income' && inNight(d.time, data)
  // A receipt's parts as shown and saved: the first one takes the rest (D2) – also of an amount being typed in another part
  // –, a part split from the shop's guess has its category (D1).
  const partsNow = useMemo((): readonly Line[] => {
    const now = lines.map((l, i) => ({ ...l, ...(typing?.i === i ? { amount: typing.amount, rest: false } : {}), ...(l.guess ? { categoryId: d.categoryId } : {}) }))
    return withRest(now, d.amount)
  }, [lines, typing, d.amount, d.categoryId])
  // The lines of the draft as saved: a shared purchase's people, a split receipt's parts, or the purchase itself.
  const parts = useMemo((): Line[] => {
    if (d.kind === 'income') return []
    return share
      ? shareAmounts(d.amount, share).map((amount, i) => ({ amount, categoryId: d.categoryId, refundable: share.lines[i]!.memberId != null, memberId: share.lines[i]!.memberId, gift: share.lines[i]!.gift }))
      : partsNow.length > 1
        ? [...partsNow]
        : [{ amount: d.amount, categoryId: d.categoryId, refundable: d.kind === 'refundable', memberId: d.kind === 'refundable' ? d.memberId : null, gift: d.kind === 'refundable' && !!d.gift }]
  }, [d, partsNow, share])
  // From the threshold „plan / impuls” may be marked (Alt+P / Alt+I) – of my own part only (AP-19): never a household
  // member's purchase, never an ATM withdrawal. Asked about an unusual purchase alone (P3 – `asksImpulse`): a shop not known
  // yet, an amount well above the usual there. While the shop is being named it is not known which – no question comes and
  // goes under the typing.
  const marks = d.kind !== 'income' && !!data && data.impulseThreshold > 0 && impulseAmount(parts.map((p) => ({ ...p, amount: -p.amount }))) >= data.impulseThreshold
  const asks = useMemo(() => {
    if (!marks || !data) return false
    if (d.impulse) return true
    const name = withoutHashTags(d.counterparty).trim()
    const shop = shopKey(name, data.aliases)
    const known = !!shop && Object.hasOwn(data.shopAccounts ?? {}, shop)
    if (at === 'amount' && !name) return false
    if (at === 'name' && !known && (!name || suggestCounterparties(counterpartyNames, name).length > 0)) return false
    return isUnusual(d.amount, shop && Object.hasOwn(data.usual ?? {}, shop) ? data.usual![shop]! : null)
  }, [marks, data, d.impulse, d.counterparty, d.amount, at, counterpartyNames])
  // The part repaying a loan (D100): its loan of the list and its amount (`quickLoanPart`).
  const loanNow = useMemo(
    () => quickLoanPart(loan, data, { kind: d.kind, household: d.household, memberId: d.memberId, amount: d.amount }, shares),
    [loan, data, d.kind, d.household, d.memberId, d.amount, shares]
  )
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
    const input = quickSurplusInput({ amount: d.amount, payerId: d.memberId, payerAdvance: d.advance, loan: typedLoan }, through, data.members, shares, shareAs)
    return input && surplusView(input)
  }, [d.kind, d.household, d.memberId, d.advance, d.amount, data, through, shares, shareAs, loan, loanNow])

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

  // Today's energy (or the envelope) after this operation, before saving.
  const preview = useMemo((): ReactNode => {
    if (!data || d.amount <= 0) return null
    if (d.kind === 'income') {
      const m = d.household ? data.members.find((x) => x.id === d.memberId) : undefined
      // A loan's part (D100): back to the shields up to what it owes, beyond it income (T70).
      const toLoan = loanNow?.amount ?? 0
      const loanLine = loanNow && toLoan > 0 && (
        <span data-testid="quick-preview-loan">
          Spłata pożyczki {loanNow.loan.name}: {money(Math.min(toLoan, loanNow.loan.open))} wraca do bufora (zostało {money(loanNow.loan.open)} → {money(Math.max(0, loanNow.loan.open - toLoan))})
          {toLoan > loanNow.loan.open ? `; ponad dług ${money(toLoan - loanNow.loan.open)} jako przychód (do podziału)` : ''}.
        </span>
      )
      if (!m) {
        const rest = d.amount - toLoan
        return (
          <div className="flex flex-col">
            {rest < 0 ? <span className="text-down">Spłata pożyczki przekracza kwotę.</span> : loanLine}
            {rest > 0 && <span>{toLoan ? `Reszta ${money(rest)} – wpływ, trafia do warstw budżetu.` : 'Wpływ – trafia do warstw budżetu.'}</span>}
          </div>
        )
      }
      // Others' money in it first (D81), then the sender's: what each owes first, the rest their advance or income.
      const others = data.members.filter((x) => x.via === m.id && (shares[x.id] ?? 0) > 0)
      const own = senderOwn(d.amount, m.id, data.members, shares, toLoan)
      const line = (who: { name: string; owed: number; inflow: string }, amount: number, advance: boolean | null) => {
        const back = Math.min(amount, who.owed)
        const rest = amount - back
        const as = advance == null ? '– przychód czy zaliczka? Wybierz wyżej' : advance ? 'jako zaliczka (depozyt)' : 'jako przychód (do podziału)'
        return `${who.name}${back ? ` – wyrównuje ${money(back)} (ma oddać ${money(who.owed)})` : ''}${rest ? `${back ? ', reszta' : ' –'} ${money(rest)} ${as}` : ''}.`
      }
      const shareAdvance = (who: { id: string; owed: number; inflow: string }, sh: number): boolean | null => {
        if (sh <= Math.max(0, who.owed)) return false
        const as = quickShareAs(who, shareAs)
        return as === null ? null : as === 'advance'
      }
      return (
        <div className="flex flex-col">
          {own < 0 ? <span className="text-down">Części innych osób przekraczają kwotę.</span> : own > 0 || !toLoan ? <span data-testid="quick-preview-member">Od: {line(m, own, restOpen ? null : d.advance)}</span> : null}
          {others.map((x) => (
            <span key={x.id} data-testid="quick-preview-share">
              W tym za: {line(x, shares[x.id]!, shareAdvance(x, shares[x.id]!))}
            </span>
          ))}
          {own >= 0 && loanLine}
        </div>
      )
    }
    let daily = 0
    /** The daily parts by main category ('' – none): today's refund of an earlier purchase of it is taken first (T370). */
    const dailyBy = new Map<string, number>()
    // A category without an envelope (N3): the month's energy only – today's energy stays (unless that caps it – AP-13).
    let outside = 0
    const planned = new Map<string, number>()
    const financed = new Map<string, { amount: number; gift: boolean }>()
    for (const p of parts) {
      if (p.refundable) {
        // As the ledger reads it (`financerOf`): no member = the first one, „Dom”.
        const id = p.memberId ?? HOUSE_MEMBER_ID
        const was = financed.get(id)
        financed.set(id, { amount: (was?.amount ?? 0) + p.amount, gift: !!p.gift || !!was?.gift })
        continue
      }
      const c = p.categoryId ? cats.get(p.categoryId) : undefined
      // As the engine (T30): no category = a daily purchase (careful), a category without an envelope is neither.
      if (!c || c.envelope === 'daily') {
        daily += p.amount
        dailyBy.set(c?.mainId ?? '', (dailyBy.get(c?.mainId ?? '') ?? 0) + p.amount)
      } else if (c.envelope === 'planned') planned.set(c.mainId, (planned.get(c.mainId) ?? 0) + p.amount)
      else outside += p.amount
    }
    const out: ReactNode[] = []
    const today = data.daily?.today ?? warsawNow().date
    const otherMonth = d.date.slice(0, 7) !== today.slice(0, 7) || d.date > today
    // Today's energy as the engine counts it (N3, AP-13): never more than the month's energy – a planned purchase and one
    // outside the envelopes take that too, so they may lower today's energy.
    let otherTotal = outside
    for (const v of planned.values()) otherTotal += v
    const e = data.daily ? energyAfter(data.daily, d.date, dailyBy, otherTotal) : null
    const todayChanges = !!e && e.after !== e.before
    if (data.daily && (daily || todayChanges)) {
      out.push(
        e ? (
          <div key="daily" data-testid="quick-preview-energy">
            Na dziś: <span className="num">{money(e.before)}</span> → <span className={cx('num', e.after < 0 ? 'text-down' : 'text-fg-strong')}>{money(e.after)}</span>
            {daily > 0 && d.date < today && <span className="text-dim"> (wydatek z {dm(d.date)} – rozłożony na pozostałe dni)</span>}
            {!daily && <span className="text-dim"> (nie więcej niż zostanie budżetu miesiąca)</span>}
          </div>
        ) : (
          <div key="daily" data-testid="quick-preview-energy">
            {d.date > today ? 'Data w przyszłości – „Na dziś” bez zmian.' : 'Wydatek z innego miesiąca – „Na dziś” bez zmian.'}
          </div>
        )
      )
    }
    if (daily && !data.daily && data.energyLeft == null) out.push(<div key="daily">Bez planu miesiąca – wydatek idzie z bufora.</div>)
    if (outside) {
      const mEnergy = !otherMonth ? data.monthEnergy : null
      out.push(
        <div key="outside" data-testid="quick-preview-outside">
          Poza kopertami {money(outside)} – {todayChanges ? 'zmniejsza budżet miesiąca' : '„Na dziś” bez zmian (zmniejsza budżet miesiąca'}
          {mEnergy != null && (
            <>
              : <span className="num">{money(mEnergy)}</span> →{' '}
              <span className={cx('num', mEnergy - outside < 0 ? 'text-down' : 'text-fg-strong')}>{money(Math.max(0, mEnergy - outside))}</span>
              {outside > Math.max(0, mEnergy) && <span className="text-down">; z bufora {money(outside - Math.max(0, mEnergy))}</span>}
            </>
          )}
          {todayChanges ? '.' : ').'}
        </div>
      )
    }
    for (const [mainId, v] of otherMonth ? [] : planned) {
      const left = data.envelopesLeft[mainId]
      const name = (data.categories.find((c) => c.id === mainId)?.label ?? 'koperta').split(' · ')[0]
      out.push(
        <div key={mainId}>
          Koperta {name}: {left == null ? 'bez limitu w tym miesiącu' : <><span className="num">{money(left)}</span> → <span className={cx('num', left - v < 0 ? 'text-down' : 'text-fg-strong')}>{money(left - v)}</span></>}
        </div>
      )
    }
    // A purchase for a member with none chosen yet (SW.12): said so – never the first member's name and advance.
    if (d.kind === 'refundable' && !share && lines.length <= 1 && !d.memberId) out.push(<div key="member:none" data-testid="quick-preview-financed">Za domownika: wybierz, kto finansuje zakup.</div>)
    // Financed by household members (D80): not my energy – their advance first, the rest the shields lend (a gift – pay, D83).
    else for (const [id, { amount: v, gift }] of financed) {
      const m = data.members.find((x) => x.id === id)
      const fromDeposit = Math.min(v, m?.deposit ?? 0)
      out.push(
        <div key={`member:${id}`} data-testid="quick-preview-financed">
          {financeLabel(!!gift, m?.name ?? 'domownik')} ({money(v)}) – nie obciąża budżetu
          {fromDeposit ? `; z zaliczki ${money(fromDeposit)}` : ''}
          {v > fromDeposit ? (gift ? `; bufor ${money(v - fromDeposit)}, nikt nic nie jest winien` : `; pożycza bufor ${money(v - fromDeposit)}, ma oddać`) : ''}.
        </div>
      )
    }
    return out
  }, [data, d, parts, cats, money, shares, shareAs, restOpen, loanNow])

  const save = useCallback((andNext = false) => {
    if (busy || sending.current || !data) return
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
    // Others' money in a member's transfer (D81, D102 – `quickPartLines`): debts first, surplus with its chosen kind.
    const parts = d.kind === 'income' && d.household ? quickPartLines(through, shares, shareAs) : []
    // A loan's part (D100): with an amount, within the inflow beside the others' parts.
    if (d.kind === 'income' && loan && (loanNow?.amount ?? 0) <= 0) return refuse('Wpisz kwotę spłaty pożyczki.')
    if (loanNow && parts.reduce((a, x) => a + x.amount, 0) + loanNow.amount > d.amount) return refuse('Spłata pożyczki i części innych osób przekraczają kwotę wpłaty.')
    sending.current = true
    words.send()
    next.current = andNext
    setBusy(true)
    setMsg(null)
    const loanPart = loanNow ? { loanId: loanNow.loan.id, amount: loanNow.amount } : null
    // „Plan czy impuls” only from the threshold – of my own part (AP-19); Alt+P / Alt+I may be pressed before the amount
    // is known (AP-20). The word of a purchase at night – only of one (P3: no other note of a purchase any more).
    const { fill: _, ...draft } = d
    const splits = d.kind !== 'income' && !share && lines.length > 1 ? partsNow.map(({ rest: _r, guess: _g, ...l }) => l) : []
    void api.quickAdd({ ...draft, impulse: marks ? d.impulse : null, logNote: night ? d.logNote : '', folder: data.folder ?? null, splits, share: d.kind !== 'income' ? share : null, shares: parts, loanPart } satisfies QuickDraft)
  }, [busy, data, d, lines, partsNow, share, night, nightOk, shares, shareAs, through, askRest, payer, money, marks, loan, loanNow, compact])

  // Enter blurs the field first (its value goes into the draft), then saves the draft as rendered after that.
  const saveRef = useRef(save)
  saveRef.current = save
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
      // „Plan czy impuls” from any field (AP-20, SW.36): Alt+P / Alt+I – no Tab to the log at the form's end. Alt alone:
      // AltGr (Ctrl+Alt) writes Polish letters.
      if (e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey && (e.code === 'KeyP' || e.code === 'KeyI')) {
        e.preventDefault()
        const impulse = e.code === 'KeyP' ? 'plan' : 'impulse'
        setD((x) => (x.kind === 'income' ? x : { ...x, impulse }))
        return
      }
      // A button or a list keeps its own Enter (UX-3): „Wyczyść” / „Podziel” act, a list opens – nothing is saved by it.
      // Ctrl+Enter saves from anywhere.
      const ownEnter = e.target instanceof HTMLButtonElement || e.target instanceof HTMLSelectElement || e.target instanceof HTMLAnchorElement
      if (e.key === 'Enter' && !(e.target instanceof HTMLTextAreaElement) && !e.shiftKey && !(ownEnter && !e.ctrlKey && !e.metaKey)) {
        e.preventDefault()
        // Ctrl+Enter: saved, and the window stays for the next one (F7); Enter saves and closes (D70).
        const andNext = e.ctrlKey || e.metaKey
        // The field being typed in applies its value first (amounts are drafts until left).
        ;(document.activeElement as HTMLElement | null)?.blur()
        setTimeout(() => {
          // The field that took this Enter may have refused its value (its own Enter blurred it first).
          if (refused.current) refused.current = false
          else saveRef.current(andNext)
        }, 0)
      }
    }
    // A field given the focus is a new try: an old refusal does not hold back the next Enter.
    const onFocus = () => {
      refused.current = false
    }
    // Each key or click its own action: the fields' words said before it are no part of its answer (a tag cut, then
    // taken off – a later save says nothing of it).
    const onAction = () => words.action()
    window.addEventListener('keydown', onAction, true)
    window.addEventListener('pointerdown', onAction, true)
    window.addEventListener('focusin', onFocus)
    window.addEventListener('keydown', onEscape, true)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onAction, true)
      window.removeEventListener('pointerdown', onAction, true)
      window.removeEventListener('focusin', onFocus)
      window.removeEventListener('keydown', onEscape, true)
      window.removeEventListener('keydown', onKey)
    }
  }, [])

  /** „Zapisz i następny” of the phone: as Ctrl+Enter – the field being typed in applies its value first, then the save. */
  const saveNext = () => {
    ;(document.activeElement as HTMLElement | null)?.blur()
    setTimeout(() => {
      if (refused.current) refused.current = false
      else saveRef.current(true)
    }, 0)
  }

  /**
   * `change` drawn at once and the cursor in the amount, still in the click that asked for it: the phone keeps its keyboard,
   * a digit typed the same moment is not lost. The field typed in applies its value first – the amount left and entered
   * again takes the new one.
   */
  const toAmount = (change: () => void) => {
    if (document.activeElement instanceof HTMLElement && document.activeElement !== document.body) document.activeElement.blur()
    flushSync(change)
    amountRef.current?.focus()
  }
  const startOver = () => {
    setLines([])
    setShare(null)
    setShares({})
    setShareAs({})
    setLoan(null)
    setRestored(false)
    left.current = null
  }
  /** A fresh form (F7: „Wyczyść” of a draft kept from the last opening). */
  const clear = () =>
    toAmount(() => {
      startOver()
      setD(freshDraft(data))
      setNightOk(false)
      setMsg(null)
    })
  /** „Powtórz ostatni” / a shop's tile (F7, W2): its fields over a fresh form – a tile without its amount. */
  const fill = (t: QuickTemplate, withAmount: boolean) => {
    if (!data) return
    toAmount(() => {
      startOver()
      setD((x) => fromTemplate(withAmount ? t : { ...t, amount: x.amount }, data, freshDraft(data, x.fill.baseAccount)))
    })
  }
  /** Was the amount the active field when the kind was pressed? The cursor comes back to it. */
  const fromAmount = useRef(false)
  const changeKind = (kind: Kind) => {
    const back = fromAmount.current || d.amount <= 0
    fromAmount.current = false
    const change = () => {
      set({ kind, household: false, memberId: kind === 'refundable' ? (data?.members[0]?.id ?? null) : null, advance: false, advanceChosen: false })
      // Money in has no receipt (B118): lines hidden for it never block its saving.
      if (kind === 'income') setLines([])
    }
    if (back) toAmount(change)
    else change()
  }
  /** The cursor in the amount of a receipt's part (D2) – drawn at once, as `toAmount`. */
  const splitTo = (next: Line[], i: number) => {
    flushSync(() => setLines(next))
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
    if (split) setLines([])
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
   * AP-45 (T470): the rule „także dla wpisów ręcznych” the name or the note fits – its decision (category, who pays)
   * proposed, to accept with a click; never taken by itself. Of a purchase without a receipt's lines.
   */
  const ruleHintOf = (x: QuickDraft): RuleHint | null =>
    data && x.kind !== 'income' && lines.length <= 1
      ? manualRuleHint(
          { counterparty: withoutHashTags(x.counterparty), title: withoutHashTags(x.note), direction: 'out', amount: x.amount || null, accountId: x.accountId },
          { rules: data.rules, aliases: data.aliases, usable: (id) => cats.has(id), members: data.members }
        )
      : null
  const manualHint = ruleHintOf(d)
  const ruleHint =
    manualHint && hintChanges({ categoryId: d.categoryId, refundable: d.kind === 'refundable' && !share, memberId: d.kind === 'refundable' && !share ? d.memberId : null, gift: d.kind === 'refundable' && !share && !!d.gift, share }, manualHint)
      ? manualHint
      : null
  const takeHint = (h: RuleHint) => {
    // Its category is the shop's again (`followed` gives the rule's one), a category the rule does not say stays.
    const back = h.categoryId ? { fill: { ...d.fill, category: null, given: undefined } } : {}
    if (!h.pays) return set(back)
    setShare(h.share)
    if (h.share) set({ ...back, kind: 'expense', memberId: null, gift: false })
    else set({ ...back, kind: h.refundable ? 'refundable' : 'expense', memberId: h.refundable ? h.memberId : null, gift: h.refundable && h.gift })
  }
  return (
    <div className="flex h-full flex-col rounded-lg border border-line-strong bg-panel text-[12px]" data-testid="quick-entry">
      <div className="flex h-[34px] shrink-0 items-center gap-2 border-b border-line px-3 [-webkit-app-region:drag]">
        <span className="text-[13px] font-semibold text-fg-strong">Szybki wpis</span>
        {data?.energyLeft != null && (
          <span className="text-[12px] text-muted">
            · na dziś <span className="num text-fg">{money(data.energyLeft)}</span>
          </span>
        )}
        <span className="flex-1" />
        <button
          className="btn btn-ghost px-1 [-webkit-app-region:no-drag]"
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
        <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-auto p-3">
          {/* shrink-0: the form scrolls in a short window (the phone's keyboard) – its switch never squeezes to a line. */}
          <div className="flex shrink-0 flex-col" onPointerDownCapture={() => (fromAmount.current = document.activeElement === amountRef.current)}>
            <Segmented
              size="sm"
              value={d.kind}
              onChange={changeKind}
              options={[
                { value: 'expense', label: 'Wydatek' },
                { value: 'income', label: 'Wpływ' },
                { value: 'refundable', label: 'Za domownika' }
              ]}
              aria-label="Rodzaj"
            />
          </div>
          {(data.last || !!data.templates?.length) && (
            <div className="flex flex-wrap items-center gap-1" data-testid="quick-templates">
              {data.last && (
                <button
                  type="button"
                  className="btn px-1.5 text-[12px]"
                  title={`${data.last.counterparty || (data.last.kind === 'income' ? 'wpływ' : 'wydatek')} · ${money(data.last.amount)}`}
                  onClick={() => fill(data.last!, true)}
                  data-testid="quick-repeat"
                >
                  Powtórz ostatni
                </button>
              )}
              {(data.templates ?? []).map((t) => (
                <button
                  key={`${t.counterparty}|${t.categoryId}`}
                  type="button"
                  className="btn max-w-[170px] truncate px-1.5 text-[12px]"
                  title={`${t.counterparty} · ${cats.get(t.categoryId ?? '')?.label ?? ''}`}
                  onClick={() => fill(t, false)}
                  data-testid="quick-template"
                  data-name={t.counterparty}
                >
                  {t.counterparty}
                  <span className="text-dim"> · {(cats.get(t.categoryId ?? '')?.label ?? '').split(' · ').at(-1)}</span>
                </button>
              ))}
            </div>
          )}
          {restored && (
            <div className="flex items-center gap-2 text-[12px] text-muted" data-testid="quick-restored">
              Szkic z poprzedniego otwarcia.
              <button type="button" className="text-accent hover:underline" onClick={clear} data-testid="quick-clear">
                Wyczyść
              </button>
            </div>
          )}
          <Row label="Kwota">
            <div className="flex items-center gap-2" onFocus={(e) => e.target === amountRef.current && setAt('amount')} onBlur={() => setAt(null)}>
              <AmountField ref={amountRef} className="w-[130px] text-[14px]" value={d.amount || null} allowEmpty onChange={(v) => set({ amount: v ?? 0 })} aria-label="Kwota" data-testid="quick-amount" />
              <span className="text-muted">zł</span>
              {/* AP-48 (T493): folded – a trip's purchase in its currency, information only. */}
              {!d.foreign && (
                // Out of the Tab order (AP-20, SW.36): the amount, Tab, the counterparty – a click opens it.
                <button type="button" tabIndex={-1} className="text-[12px] text-accent hover:underline" onClick={() => set({ foreign: { amount: 0, currency: data?.lastCurrency ?? DEFAULT_CURRENCY } })} data-testid="quick-foreign-open">
                  + kwota w walucie
                </button>
              )}
            </div>
            {d.foreign && (
              <ForeignField
                value={d.foreign.amount > 0 ? d.foreign : null}
                pln={d.kind === 'income' ? d.amount : -d.amount}
                currency={d.foreign.currency}
                open
                onOpen={(open, c) => setD((x) => ({ ...x, foreign: open ? { amount: x.foreign?.amount ?? 0, currency: c ?? x.foreign?.currency ?? DEFAULT_CURRENCY } : null }))}
                onChange={(f) => setD((x) => ({ ...x, foreign: f ?? (x.foreign ? { amount: 0, currency: x.foreign.currency } : null) }))}
                testId="quick-foreign"
              />
            )}
          </Row>
          <Row label={d.kind === 'income' ? 'Od kogo' : 'Gdzie'}>
            {/* The names of the history (Z7, UX-72); one taken goes the way a name typed does – its shop's category and account follow (D1). */}
            <div
              onFocus={() => setAt('name')}
              onBlur={() => {
                setAt(null)
                nameLeft()
              }}
            >
              <CounterpartyField value={d.counterparty} onChange={(counterparty) => set({ counterparty })} history={counterpartyNames} maxLength={300} placeholder="sklep, usługa, osoba" data-testid="quick-counterparty" />
            </div>
          </Row>
          {d.kind !== 'income' && lines.length <= 1 && (
            <Row label="Kategoria">
              <div className="flex items-center gap-1.5">
                <CategoryPick data={data} value={d.categoryId} onChange={(categoryId) => set({ categoryId }, 'category')} testId="quick-category" />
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
                              run: () => setShare(startShare(d.kind === 'refundable' && d.memberId ? d.memberId : data.members[0]!.id, d.kind === 'refundable' && !!d.gift))
                            }
                          ]
                        : [])
                    ]}
                  />
                )}
              </div>
              {ruleHint && (
                <button
                  className="mt-0.5 text-left text-[12px] text-accent hover:underline"
                  onClick={() => takeHint(ruleHint)}
                  title="Reguła importu „także dla wpisów ręcznych” – kliknij, by przyjąć"
                  data-testid="quick-rule-hint"
                >
                  {ruleHintText(ruleHint, { category: (id) => cats.get(id)?.label ?? '', member: (id) => data.members.find((m) => m.id === id)?.name ?? 'domownik' })}
                </button>
              )}
              {d.categoryId && d.fill.category && d.fill.category !== 'hand' && (
                <div className="mt-0.5 text-[12px] text-muted" data-testid="quick-category-source">
                  {SHOP_SOURCE_LABEL[d.fill.category]}
                </div>
              )}
              {hint.category && !ruleHint && hint.category.id !== d.categoryId && (
                <button className="mt-0.5 text-[12px] text-accent hover:underline" onClick={() => set({ fill: { ...d.fill, category: null, given: undefined } })} title={SHOP_SOURCE_LABEL[hint.category.source]} data-testid="quick-officer">
                  podpowiedź: {cats.get(hint.category.id)?.label}
                </button>
              )}
            </Row>
          )}
          {d.kind === 'refundable' && lines.length <= 1 && !share && (
            <Row label="Finansuje">
              <div className="flex items-center gap-2">
                <MemberPick data={data} value={d.memberId} onChange={(memberId) => set({ memberId })} none="— wybierz domownika —" testId="quick-financer" />
                <label className="flex shrink-0 items-center gap-1 text-[12px] text-muted" title="Prezent: nic nie jest winna / winien – najpierw z zaliczki, resztę pokrywa bufor">
                  <input type="checkbox" checked={!!d.gift} onChange={(e) => set({ gift: e.currentTarget.checked })} data-testid="quick-gift" />
                  prezent
                </label>
              </div>
            </Row>
          )}
          {d.kind !== 'income' && share && (
            <Row label="Wspólnie">
              <ShareEditor share={share} total={d.amount} members={data.members} onChange={setShare} onClear={() => setShare(null)} testId="quick-joint" />
            </Row>
          )}
          {d.kind !== 'income' && lines.length > 1 && (
            <div ref={linesRef} className="flex flex-col gap-1 border-l-2 border-line-strong pl-2" data-testid="quick-lines">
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
              <div className="flex items-center gap-2 text-[12px]">
                <button className="text-accent hover:underline" onClick={() => splitTo([...lines, { amount: Math.max(0, d.amount - partsNow.reduce((a, l) => a + l.amount, 0)), categoryId: null, refundable: false, memberId: null }], lines.length)}>
                  + część
                </button>
                <button className="text-dim hover:text-fg-strong" onClick={() => setLines([])}>
                  bez podziału
                </button>
                {partsNow.reduce((a, l) => a + l.amount, 0) !== d.amount && (
                  <span className="text-warn" data-testid="quick-split-left">
                    nierozdzielone: {money(d.amount - partsNow.reduce((a, l) => a + l.amount, 0))}
                  </span>
                )}
              </div>
            </div>
          )}
          <Row label="Konto">
            <div className="flex items-center gap-2">
              <select className="input min-w-0 flex-1" value={d.accountId} onChange={(e) => set({ accountId: e.currentTarget.value }, 'account')} aria-label="Konto" data-testid="quick-account">
                {data.accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
              {d.fill.account === 'history' && (
                <span className="shrink-0 text-[12px] text-muted" data-testid="quick-account-source">
                  jak ostatnio
                </span>
              )}
            </div>
          </Row>
          <Row label="Kiedy">
            <div className="flex items-center gap-2">
              <DateField className="w-[104px]" value={d.date} notAfter={warsawNow().date} onChange={(date) => date && set({ date })} aria-label="Data" data-testid="quick-date" />
              <TimeField className="w-[64px]" value={d.time} allowEmpty onChange={(time) => set({ time })} aria-label="Godzina" data-testid="quick-time" />
              {d.date === warsawNow().date && (
                <button type="button" className="text-[12px] text-accent hover:underline" title="Zakup z wczoraj – bez godziny" onClick={() => set({ date: addDays(warsawNow().date, -1), time: null })} data-testid="quick-yesterday">
                  wczoraj
                </button>
              )}
              {night && <span className="text-[12px] text-warn">cisza nocna</span>}
              {d.date > warsawNow().date && (
                <span className="text-[12px] text-warn" data-testid="quick-future">
                  w przyszłości – do salda od {d.date.slice(8, 10)}.{d.date.slice(5, 7)}
                </span>
              )}
            </div>
          </Row>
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
            <div className="flex flex-wrap items-center gap-2 pl-[110px] text-[12px]">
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
                      <span className="text-warn text-[12px]" data-testid="quick-share-ask">
                        pytaj: wybierz
                      </span>
                    )}
                  </div>
                </Row>
              )
            })}
          {/* D100: any inflow – whoever sent it – may repay a loan given, all of it or a part; the rest as above. */}
          {d.kind === 'income' && (data.loans?.length ?? 0) > 0 && (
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
          <Row label="Notatka">
            <input className="input" value={d.note} onChange={(e) => set({ note: e.currentTarget.value })} maxLength={500} data-testid="quick-note" />
            <LimitHint length={d.note.length} max={500} />
          </Row>
          {/* F17: a trip's, a project's tags – „#słowo” in the name or the note adds one too; the last one in a click. */}
          <Row label="Tagi">
            <div className="flex min-w-0 flex-wrap items-center gap-1.5">
              <TagsField className="w-full basis-full" value={d.tags ?? []} onChange={(tags) => set({ tags })} known={data.knownTags ?? []} compact testId="quick-tags" />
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
          {(asks || night) && (
            <div ref={logRef} className={cx('flex flex-col gap-1 border-l-2 pl-2', night ? 'border-warn' : 'border-line-strong')} data-testid="quick-log">
              {asks && (
                <div className="flex items-center gap-2" data-testid="quick-impulse" data-state={d.impulse ?? 'none'}>
                  <span className="text-[12px] text-fg">Plan czy impuls?</span>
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
                    <span className="text-[12px] text-dim" data-testid="quick-impulse-keys">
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
          {preview && <div className="flex flex-col gap-0.5 rounded-lg border border-line bg-raised px-2 py-1.5 text-[12px] text-muted" data-testid="quick-preview">{preview}</div>}
        </div>
      )}
      <div className={cx('flex shrink-0 items-center gap-2 border-t border-line px-3 py-2', compact && 'flex-wrap')}>
        {msg && (
          // The whole sentence, in its lines (X-2 – a refusal cut at „dlac…”); the phone's above the buttons.
          <span className={cx('min-w-0 text-[12px]', compact ? 'basis-full break-words leading-snug' : 'line-clamp-3 flex-1 break-words leading-snug', msg.ok ? 'text-fg-strong' : msg.info ? 'text-fg' : 'text-warn')} data-testid="quick-message" data-kind={msg.ok ? 'ok' : msg.info ? 'info' : 'refusal'}>
            {msg.text}
            {msg.ok && series > 0 && (
              <span className="text-muted" data-testid="quick-series">
                {' '}
                Dopisano: {series}
                {data?.energyLeft != null ? ` · na dziś ${money(data.energyLeft)}` : ''}
              </span>
            )}
          </span>
        )}
        {!msg && !compact && <span className="flex-1 text-[12px] text-dim">Enter – zapisz · Ctrl+Enter – zapisz i następny · Esc – zamknij</span>}
        {compact && <span className="flex-1" />}
        {/* The phone has no Ctrl+Enter (D112 Q9, T692): the series of receipts (F7) from a button – saved, the sheet stays. */}
        {compact && (
          <button className="btn" disabled={!data || busy} onClick={saveNext} data-testid="quick-save-next">
            Zapisz i następny
          </button>
        )}
        <button className="btn btn-accent" disabled={!data || busy} onClick={() => save()} data-testid="quick-save">
          Zapisz
        </button>
      </div>
    </div>
  )
}

function CategoryPick({ data, value, onChange, testId }: { data: QuickData; value: string | null; onChange: (id: string | null) => void; testId?: string }) {
  // The tree as the editor's field has it (Z7): the main categories, each followed by its subcategories.
  const choices = useMemo<CategoryChoice[]>(
    () => data.categories.filter((c) => c.mainId === c.id).flatMap((m) => [{ id: m.id, label: m.label, main: true }, ...data.categories.filter((c) => c.mainId === m.id && c.id !== m.id).map((c) => ({ id: c.id, label: c.label, main: false }))]),
    [data.categories]
  )
  return <CategoryCombobox className="min-w-0 flex-1" enterOpens={false} choices={choices} recent={data.recentCategories} value={value} onChange={onChange} data-testid={testId} />
}
