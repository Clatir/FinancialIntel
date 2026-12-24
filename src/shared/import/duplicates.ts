/**
 * Operations that are one and the same (1.2.1, D77 – after ICTTJ's „Duplikaty z importu”, 1.19.1):
 * - the same row of the bank twice (one `bank.key` on one account): a file imported on two computers before the folder
 *   synced – the newer version stays (as „Zaakceptuj nowsze”), unless the other has more of the user's own data; also
 *   one row on two accounts (B35: a file imported onto the wrong account and then the right one);
 * - an operation typed by hand and its copy from the bank the import did not join (typed after the import, another
 *   name, an amount off by grosze): the hand-typed one stays and takes the bank's date, amount and row; a fixed fee's
 *   payment – with the bank's of the same due, whatever days apart (T994, `fees.ts`);
 * - one row of the bank from both formats of the file (the list of operations and the account history describe it in
 *   other words – B5, imported before 1.4.2 knew it): the same amount within ±3 days, a similar name; one stays and
 *   keeps the other's key (`bank.altKeys`). So too a screenshot's operation and its bank's file's on the same account
 *   (D118 (6), T787 – imported on two computers before the folder synced), never two of screenshots (two rides alike).
 * The kept one gets what only the copies had. A copy whose own decision (kind, category, container…) differs from the
 * kept one's is a conflict – shown, not ticked by default; both docked = blocked (one docking to undo by hand).
 */
import { paymentsIndex } from '../calc/cargoStatus'
import { addDays } from '../calc/dates'
import type { Docking, Transaction } from '../schema/records'
import { conflicting, userContent, type DuplicateKind } from './copies'
import { feePairs, feeTyped, type BankPayment, type FeeMatch, type Fees } from './fees'
import { keyKindOf, keyOccurrence, keyOnAccount, rowIdentity } from './mbank'
import { alikeNames, formatsOf, joinable, looseMatch, looseSure, MATCH_DAYS, type LooseMatch } from './reconcile'

export { mergeDuplicate } from './copies'
export type { DuplicateKind } from './copies'

export interface DuplicateGroup {
  /** Stable key of the group – the bank's row, or the two ids – „to nie duplikat” remembers it. */
  key: string
  kind: DuplicateKind
  keep: string
  remove: string[]
  /** A copy decides otherwise than the kept one (another category, kind…): check before merging. */
  conflict: boolean
  /** Why it cannot be merged here (both docked); null = it can. */
  blocked: string | null
  /** How the copy differs, for the screen: '' the same, 'name', 'amount', 'both'. */
  differs: '' | 'name' | 'amount' | 'both'
  /**
   * A possible duplicate the import would ask about (N88, `looseSure`: one common word, another amount – not a card
   * purchase a day apart): shown, not ticked by default.
   */
  ask?: boolean
  /**
   * The same row of the bank on accounts not surely of one bank account (I1-2, D112 Q5, T667 – a number of one of them
   * unknown: another bank's CSV, a masked one): maybe two people's purchases written alike – „do sprawdzenia”, with
   * `ask` (not ticked by default).
   */
  accountUnsure?: boolean
  /** The fixed fee and the due both payments are of (T994) – maybe weeks apart. */
  fee?: FeeMatch
}

/** How far from a fee's entry (T994) an operation of the bank not linked to the fee is looked for: a month's due and its early payments. */
const UNLINKED_DAYS = 45

/** The key of a hand-typed operation and its copy (the two ids, sorted). */
export const duplicateKey = (ids: readonly string[]): string => [...ids].sort().join('|')
/** The key of a row of the bank imported more than once (whatever the number of copies). */
export const rowKey = (accountId: string, bankKey: string): string => `row:${accountId}|${bankKey}`

/**
 * The other reports' „zostaw” kept in the same map (`settings.import.notDuplicates` – przegląd N1 5), each under its own
 * prefix: a correction said to be no repeat (`correction:<id>` – B129), a transfer left as it is (`transfer:<keep>:<drop>`,
 * `transfer-lone:<id>` – F10), an operation back after its deletion and one brought back on purpose (`back:<id>` – T324), a rule and a member's
 * money kept as an advance for the future (`advanceRule:<id>`, `advanceKept:<tx>:<member>` – AP-4, T352).
 * A new report's key takes a prefix registered here (`tests/unit/n2-review-misc.test.ts` checks the builders).
 */
export const REPORT_KEY_PREFIXES = ['correction:', 'transfer:', 'transfer-lone:', 'back:', 'advanceRule:', 'advanceKept:'] as const

/** The panel's key of a hand-typed operation and its copy (`duplicateKey`): two ids or more – nothing else. */
const ID_PAIR = /^[^:|]+(?:\|[^:|]+)+$/

/**
 * Is a key of `settings.import.notDuplicates` a pair of the duplicates panel – „to nie duplikat” (`rowKey`,
 * `duplicateKey`)? By what the panel writes, not by a key without a namespace (przegląd N2: a bare id of another report
 * would have been forgotten with „zapomnij «to nie duplikat»” and counted); a registered report's key never. The keys
 * stored so far keep their form.
 */
export const isDuplicatePairKey = (key: string): boolean => !REPORT_KEY_PREFIXES.some((p) => key.startsWith(p)) && (key.startsWith('row:') || ID_PAIR.test(key))

/**
 * The duplicates among the operations (drafts left out by the caller); `dismissed` = groups the user said are none
 * (`settings.import.notDuplicates`).
 */
export function findDuplicates(
  txs: readonly Transaction[],
  dockings: readonly Docking[],
  dismissed: Readonly<Record<string, unknown>> = {},
  /** The bank's account numbers of the accounts (F4): the same payment on two bank accounts is two operations. */
  accountNumbers?: Readonly<Record<string, string>>,
  /** The fixed fees (T994); none – hand-typed payments by ±3 days only. */
  fees?: Fees
): DuplicateGroup[] {
  const docked = new Set(dockings.map((d) => d.transactionId))
  const out: DuplicateGroup[] = []
  const blockedOf = (keep: Transaction, copies: readonly Transaction[]) =>
    docked.has(keep.id) && copies.some((c) => docked.has(c.id)) ? 'obie podzielone – cofnij jeden podział, potem scal' : null

  // The same row of the bank twice.
  const byRow = new Map<string, Transaction[]>()
  for (const t of txs) {
    if (!t.bank) continue
    const k = `${t.accountId}|${t.bank.key}`
    const list = byRow.get(k)
    if (list) list.push(t)
    else byRow.set(k, [t])
  }
  const inRowGroups = new Set<string>()
  for (const list of byRow.values()) {
    if (list.length < 2) continue
    // Docked first (its docking stays valid), then the user's data, then the newer version.
    const sorted = [...list].sort(
      (a, b) => Number(docked.has(b.id)) - Number(docked.has(a.id)) || userContent(b) - userContent(a) || b.updatedAt.localeCompare(a.updatedAt) || a.createdAt.localeCompare(b.createdAt)
    )
    const [keep, ...copies] = sorted as [Transaction, ...Transaction[]]
    const key = rowKey(keep.accountId, keep.bank!.key)
    for (const t of list) inRowGroups.add(t.id)
    if (dismissed[key]) continue
    out.push({ key, kind: 'same-row', keep: keep.id, remove: copies.map((t) => t.id), conflict: conflicting(keep, copies), blocked: blockedOf(keep, copies), differs: '' })
  }

  // The same row of the bank on two accounts (B35: one account's file imported onto another too – before 1.5.1 the next
  // file of the right one brought it again): the row as the bank wrote it – date, description, amount, its occurrence.
  // Never a screenshot's (T814): its account is the user's choice – the same ticket on two accounts is two cards' (the
  // same screenshot imported twice on one account is the first pass's, one key).
  const byIdentity = new Map<string, Transaction[]>()
  for (const t of txs) {
    if (!t.bank?.description || inRowGroups.has(t.id) || keyKindOf(t.bank.key) === 'scr') continue
    const k = keyOnAccount('*', rowIdentity({ date: t.date, description: t.bank.description, amount: t.amount }), keyOccurrence(t.bank.key), keyKindOf(t.bank.key))
    const list = byIdentity.get(k)
    if (list) list.push(t)
    else byIdentity.set(k, [t])
  }
  for (const [k, all] of byIdentity) {
    if (all.length < 2) continue
    // Accounts of two bank accounts (their numbers known and different): each one's operations apart; the ones of
    // accounts without a number known stay together.
    const byNumber = new Map<string, Transaction[]>()
    for (const t of all) {
      const n = accountNumbers?.[t.accountId] ?? ''
      byNumber.set(n, [...(byNumber.get(n) ?? []), t])
    }
    const known = [...byNumber.keys()].filter(Boolean)
    const parts: Array<[string, Transaction[]]> = known.length > 1 ? [...byNumber] : [['', all]]
    for (const [n, list] of parts) {
      if (list.length < 2) continue
      const [keep, ...copies] = [...list].sort(
        (a, b) => Number(docked.has(b.id)) - Number(docked.has(a.id)) || userContent(b) - userContent(a) || b.updatedAt.localeCompare(a.updatedAt) || a.createdAt.localeCompare(b.createdAt)
      ) as [Transaction, ...Transaction[]]
      const key = rowKey('*', n ? `${k}|${n}` : k)
      for (const t of list) inRowGroups.add(t.id)
      if (dismissed[key]) continue
      // On two accounts and a number of one of them unknown (I1-2, D112 Q5, T667): to check, never ticked by itself.
      const accounts = new Set(list.map((t) => t.accountId))
      const unsure = accounts.size > 1 && [...accounts].some((a) => !accountNumbers?.[a] || accountNumbers[a] !== accountNumbers[keep.accountId])
      out.push({ key, kind: 'same-row', keep: keep.id, remove: copies.map((t) => t.id), conflict: conflicting(keep, copies), blocked: blockedOf(keep, copies), differs: '', ...(unsure ? { ask: true, accountUnsure: true } : {}) })
    }
  }

  // A hand-typed operation and its copy from the bank (`looseMatch`, the import's rule): the closest first, each side
  // once. Bank operations by account and date, so each hand-typed one looks at its ±3 days only (years of history).
  const manual = txs.filter(joinable)
  const banked = new Map<string, Transaction[]>()
  for (const t of txs) {
    if (!t.bank || inRowGroups.has(t.id)) continue
    const k = `${t.accountId}|${t.date}`
    const list = banked.get(k)
    if (list) list.push(t)
    else banked.set(k, [t])
  }
  // The days around each date, once per date (W4: years of history, the same days again and again).
  const near = new Map<string, string[]>()
  const around = (date: string) => {
    let days = near.get(date)
    if (!days) near.set(date, (days = Array.from({ length: 2 * MATCH_DAYS + 1 }, (_, i) => addDays(date, i - MATCH_DAYS))))
    return days
  }
  const candidates: Array<{ own: Transaction; copy: Transaction } & LooseMatch> = []
  for (const own of manual)
    for (const day of around(own.date))
      for (const copy of banked.get(`${own.accountId}|${day}`) ?? []) {
        // The bank's name as the import compares it (N89): its counterparty, else its description – never „” (alike to all);
        // one read from a screenshot with the recognition's misreadings (T811).
        const m = looseMatch(own, { amount: copy.amount, date: copy.date, name: copy.bank!.counterparty || copy.bank!.description }, keyKindOf(copy.bank!.key) === 'scr')
        if (!m || dismissed[duplicateKey([own.id, copy.id])]) continue
        candidates.push({ own, copy, ...m })
      }
  candidates.sort((a, b) => Number(b.exact) - Number(a.exact) || Number(b.strong) - Number(a.strong) || Number(b.similar) - Number(a.similar) || a.days - b.days || a.own.date.localeCompare(b.own.date))
  const used = new Set<string>()
  for (const c of candidates) {
    if (used.has(c.own.id) || used.has(c.copy.id)) continue
    used.add(c.own.id)
    used.add(c.copy.id)
    out.push({
      key: duplicateKey([c.own.id, c.copy.id]),
      kind: 'manual',
      keep: c.own.id,
      remove: [c.copy.id],
      conflict: conflicting(c.own, [c.copy]),
      blocked: blockedOf(c.own, [c.copy]),
      differs: !c.exact && !c.similar ? 'both' : !c.exact ? 'amount' : !c.similar ? 'name' : '',
      // The same amount under a similar name is the import's sure join; else as the import asks.
      ...(c.exact && c.similar ? {} : looseSure(c, c.copy.bank!.operation) ? {} : { ask: true })
    })
  }

  // A fixed fee's payment typed by hand and the bank's of the same due (T994, `feePairs`) – as the import joins them, the
  // ones already in the budget: the bank's linked to the fee, or not linked to any, of the entry's amount and account.
  const typed = fees ? manual.filter((t) => feeTyped(t) && !used.has(t.id)) : []
  if (fees && typed.length) {
    const byId = new Map(txs.map((t) => [t.id, t]))
    const free = (t: Transaction) => !used.has(t.id) && !inRowGroups.has(t.id)
    const bank = new Map<string, BankPayment>()
    const add = (t: Transaction, containerId: string | null) => bank.set(t.id, { id: t.id, date: t.date, amount: t.amount, accountId: t.accountId, name: t.bank!.counterparty || t.title, containerId })
    const index = paymentsIndex(txs).byContainer
    for (const id of new Set(typed.map((t) => feeTyped(t)!)))
      for (const p of index.get(id) ?? []) {
        const t = byId.get(p.id)!
        if (t.bank && free(t) && p.amount === -t.amount) add(t, id)
      }
    for (const own of typed)
      for (let d = -UNLINKED_DAYS; d <= UNLINKED_DAYS; d++)
        for (const t of banked.get(`${own.accountId}|${addDays(own.date, d)}`) ?? [])
          if (t.amount === own.amount && free(t) && t.kind === 'expense' && !t.containerId && !t.splits.length && !t.refundable) add(t, null)
    const pairs = feePairs({
      fees,
      transactions: txs,
      typed,
      bank: [...bank.values()],
      // The bank's payments that came after the entry was written: the app did not count them then – what the entry was for.
      known: (id, own) => !byId.get(id)?.bank || byId.get(id)!.createdAt < own.createdAt,
      unnamed: (b, c) => {
        const { categoryId } = byId.get(b.id)!
        return !categoryId || categoryId === c.categoryId
      },
      dismissed: (own, b) => !!dismissed[duplicateKey([own.id, b.id])]
    })
    for (const { tx: own, bank: b, fee } of pairs) {
      const copy = byId.get(b.id)!
      used.add(own.id)
      used.add(copy.id)
      out.push({
        key: duplicateKey([own.id, copy.id]),
        kind: 'manual',
        keep: own.id,
        remove: [copy.id],
        conflict: conflicting(own, [copy]),
        blocked: blockedOf(own, [copy]),
        differs: fee.doubt === 'amount' || fee.doubt === 'name' ? fee.doubt : '',
        ...(fee.doubt ? { ask: true } : {}),
        fee
      })
    }
  }

  // One row from both formats of the file (B5): bank operations of one account, the other format, the same amount
  // within ±3 days, a similar name – the closest first, each once; the docked one stays, then the user's data, the older.
  // Each within the days the other's import covered (its operations' first and last day): a row a day after one file's
  // period is another operation, not that file's. A screenshot's operation and a file's of any format (T787): on the same
  // account only (the screenshot's account is the user's choice – another account is another card), its name maybe
  // misread (`alikeNames`).
  const bankFormat: Array<{ a: Transaction; b: Transaction; days: number }> = []
  const formatOf = formatsOf(txs)
  const spans = new Map<string, { from: string; to: string }>()
  const bankedByDate = new Map<string, Transaction[]>()
  for (const t of txs) {
    if (!t.bank) continue
    if (!inRowGroups.has(t.id)) {
      const list = bankedByDate.get(t.date)
      if (list) list.push(t)
      else bankedByDate.set(t.date, [t])
    }
    const k = `${t.accountId}|${t.bank.importedAt}`
    const span = spans.get(k)
    if (!span) spans.set(k, { from: t.date, to: t.date })
    else if (t.date < span.from) span.from = t.date
    else if (t.date > span.to) span.to = t.date
  }
  const within = (t: Transaction, of: Transaction) => {
    const span = spans.get(`${of.accountId}|${of.bank!.importedAt}`)
    return !!span && t.date >= span.from && t.date <= span.to
  }
  for (const a of txs) {
    if (!a.bank || a.bank.pending || used.has(a.id) || inRowGroups.has(a.id)) continue
    const screen = formatOf(a) === 'zrzut'
    if (!screen && formatOf(a) !== 'historia') continue
    around(a.date).forEach((day, i) => {
      for (const b of bankedByDate.get(day) ?? []) {
        if (b.id === a.id || b.amount !== a.amount || b.bank!.pending || used.has(b.id)) continue
        if (screen ? formatOf(b) === 'zrzut' || b.accountId !== a.accountId : formatOf(b) !== 'lista') continue
        if (b.accountId !== a.accountId) {
          if (a.kind === 'transfer' || b.kind === 'transfer' || a.counterAccountId || b.counterAccountId) continue
          const numA = accountNumbers?.[a.accountId]
          const numB = accountNumbers?.[b.accountId]
          if (numA && numB && numA !== numB) continue
        }
        if (!alikeNames(a.bank!.counterparty || a.bank!.description, b.bank!.counterparty || b.bank!.description, screen)) continue
        if (!within(a, b) || !within(b, a) || dismissed[duplicateKey([a.id, b.id])]) continue
        bankFormat.push({ a, b, days: Math.abs(i - MATCH_DAYS) })
      }
    })
  }
  bankFormat.sort((x, y) => x.days - y.days || x.a.date.localeCompare(y.a.date) || x.a.id.localeCompare(y.a.id))
  for (const c of bankFormat) {
    if (used.has(c.a.id) || used.has(c.b.id)) continue
    used.add(c.a.id)
    used.add(c.b.id)
    const [keep, copy] = [c.a, c.b].sort(
      (x, y) => Number(docked.has(y.id)) - Number(docked.has(x.id)) || userContent(y) - userContent(x) || x.createdAt.localeCompare(y.createdAt) || x.id.localeCompare(y.id)
    ) as [Transaction, Transaction]
    out.push({ key: duplicateKey([keep.id, copy.id]), kind: 'bank-format', keep: keep.id, remove: [copy.id], conflict: conflicting(keep, [copy]), blocked: blockedOf(keep, [copy]), differs: '' })
  }
  return out
}
