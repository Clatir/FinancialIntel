/**
 * The conflicts as the banner says them (O2, T1031): which record has two versions and what differs, with the newer
 * version's content – „Biedronka 148,30 zł: dwie wersje, inna notatka: „…”” – so that nothing is accepted blindly. Pure:
 * the window gives the amounts (masked with Ctrl+$) and the names of categories and accounts.
 */
import type { ConflictEntry, ConflictSide } from './api'
import { conflictGroups, conflictSubject, decidable, newestPair } from './conflicts'
import { plural } from './format'
import { fieldLabel, formatValue, readableDiff, type FieldChange } from './merge'

export interface NoticeText {
  /** grosze → „148,30 zł” (the window: masked with the amounts). */
  amount: (grosze: number) => string
  /** A currency's hundredths (masked too); default – as `formatValue`. */
  foreign?: (hundredths: number) => string
  names: ReadonlyMap<string, string>
}

export interface ConflictNotice {
  /** Which record: „Biedronka 148,30 zł”. */
  lead: string
  /** What differs: „dwie wersje, inna notatka: „…””. */
  text: string
  /** The other conflicts: „i 2 inne konflikty”; '' – none. */
  more: string
  /** „Zaakceptuj nowszą”: one version is plainly the newest and the undo can bring the other back. */
  quick: boolean
  /** Two versions to compare (else the way out is Synchronizacja's card: a missing or unreadable side). */
  compare: boolean
  /** The conflicts of this record (one per copy): decided together. */
  ids: string[]
}

/** The fields a person changes, by their importance, with „inny” in their gender; the rest by its label. */
const FIELDS: ReadonlyArray<readonly [key: string, words: string]> = [
  ['amount', 'inna kwota'],
  ['date', 'inna data'],
  ['note', 'inna notatka'],
  ['categoryId', 'inna kategoria'],
  ['splits', 'inny podział'],
  ['accountId', 'inne konto'],
  ['counterparty', 'inny kontrahent'],
  ['title', 'inny tytuł'],
  ['name', 'inna nazwa'],
  ['kind', 'inny rodzaj'],
  ['time', 'inna godzina'],
  ['tags', 'inne tagi'],
  ['memberId', 'inny domownik'],
  ['salary', 'inna pensja'],
  ['target', 'inna kwota celu'],
  ['deadline', 'inny termin'],
  ['priority', 'inny priorytet']
]
const RANK = new Map(FIELDS.map(([k], i) => [k, i]))
const WORDS = new Map(FIELDS)
/** „pusta” / „pusty” / „puste” after „inna” / „inny” / „inne”. */
const emptyWord = (words: string): string => `w nowszej pust${/^inn(.)/.exec(words)?.[1] ?? 'e'}`
const isEmpty = (v: unknown): boolean => v == null || v === '' || (Array.isArray(v) && v.length === 0)
/** How many differences are named; the rest counted. */
const NAMED = 2
const VALUE_MAX = 80

function differences(older: unknown, newer: unknown, t: NoticeText, values: boolean): string[] {
  const rank = (c: FieldChange) => RANK.get(c.path[0] ?? '') ?? FIELDS.length
  const out: string[] = []
  for (const c of readableDiff(older, newer).sort((a, b) => rank(a) - rank(b))) {
    const own = WORDS.get(c.path[0] ?? '')
    // Lines of a split, bank data…: one word for the whole field, the lines are for the card.
    const words = own ?? `inne pole „${fieldLabel(c.path, t.names)}”`
    const value = values && (c.path.length === 1 ? c.path[0] !== 'splits' : !own) ? valueText(c, own ?? 'inne', t) : ''
    const line = `${words}${value && `: ${value}`}`
    if (!out.includes(line)) out.push(line)
  }
  return out
}

function valueText(c: FieldChange, words: string, t: NoticeText): string {
  if (isEmpty(c.after)) return emptyWord(words)
  // An operation's amount without its sign, as in the record's name – a change of the sign in a word.
  if (c.path[0] === 'amount' && typeof c.after === 'number') return `${t.amount(Math.abs(c.after))}${typeof c.before === 'number' && c.before * c.after < 0 ? ` (${c.after > 0 ? 'wpływ' : 'wydatek'})` : ''}`
  // One line, whatever was typed.
  const v = typeof c.after === 'string' ? c.after.replace(/\s+/g, ' ').trim() : c.after
  const shown = formatValue(v, VALUE_MAX, { path: c.path, names: t.names, amount: t.amount, foreign: t.foreign })
  // Typed words in quotes, an id's name, a date or an amount as they are.
  const typed = typeof v === 'string' && (shown === v || shown.endsWith('…'))
  return typed ? `„${shown}”` : shown
}

const KIND_WORD: Partial<Record<ConflictEntry['kind'], string>> = { containers: 'Stała opłata', goals: 'Cel', loans: 'Pożyczka', months: 'Plan miesiąca', scheduled: 'Pozycja planowana', imports: 'Import z banku', game: 'Gra' }
const upperFirst = (s: string): string => `${s.charAt(0).toUpperCase()}${s.slice(1)}`

/** The record as a person calls it, from the older version: the difference says what is new. */
function leadOf(c: ConflictEntry, from: ConflictSide, t: NoticeText): string {
  const r = (from.record ?? c.canonical.record ?? c.copy.record) as Record<string, unknown> | null
  const file = `Plik ${c.copy.relPath.split('/').at(-1)}`
  if (!r) return file
  if (c.kind === 'fi') return 'Ustawienia budżetu'
  const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '')
  if (c.kind === 'transactions') {
    const who = str(r.counterparty) || str(r.title) || (t.names.get(str(r.categoryId)) ?? '') || 'Operacja'
    return typeof r.amount === 'number' ? `${who} ${t.amount(Math.abs(r.amount))}` : who
  }
  const word = KIND_WORD[c.kind]
  const name = str(r.name) || str(r.fileName)
  const subject = name || conflictSubject({ kind: c.kind, canonical: { ...from, record: r }, copy: c.copy }, { amount: () => '', names: t.names })
  return subject ? (word ? `${word} ${subject}` : upperFirst(subject)) : (word ?? file)
}

/** What the banner says of the conflicts, the list's first one by name; null – none. */
export function conflictNotice(conflicts: readonly ConflictEntry[], t: NoticeText): ConflictNotice | null {
  const groups = conflictGroups(conflicts)
  const group = groups[0]
  if (!group) return null
  const c = group[0]!
  const rest = groups.length - 1
  const more = rest ? `i ${rest} ${plural(rest, 'inny konflikt', 'inne konflikty', 'innych konfliktów')}` : ''
  const ids = group.map((x) => x.id)
  const base = { more, ids, quick: false, compare: false }
  if (c.canonical.missing) return { ...base, lead: leadOf(c, c.copy, t), text: c.canonical.moved ? 'wpis ma już inną datę, została jego kopia' : 'oryginału nie ma, została jego kopia' }
  const versions = group.length === 1 ? 'dwie wersje' : `${group.length + 1} ${plural(group.length + 1, 'wersja', 'wersje', 'wersji')}`
  if (!group.every(decidable)) {
    const newerApp = group.some((x) => x.canonical.readOnly || x.copy.readOnly)
    return { ...base, lead: leadOf(c, c.canonical, t), text: `${versions}, ${newerApp ? 'jedną zapisała nowsza wersja aplikacji' : 'jednej nie da się odczytać'}` }
  }
  const pair = newestPair(group)
  const { older, newer } = pair ?? { older: c.canonical, newer: c.copy }
  const all = differences(older.record, newer.record, t, !!pair)
  const left = all.length - NAMED
  const text = all.length
    ? `${versions}, ${all.slice(0, NAMED).join(', ')}${left > 0 ? ` i ${left} ${plural(left, 'inna różnica', 'inne różnice', 'innych różnic')}` : ''}`
    : 'dwie kopie o tej samej treści'
  // An import's record is the app's own bookkeeping, never written back by an undo.
  return { ...base, lead: leadOf(c, older, t), text, quick: !!pair && c.kind !== 'imports', compare: true }
}
