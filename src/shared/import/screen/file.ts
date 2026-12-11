/**
 * The rows read from a screenshot as a bank's file (D118 (2), (6); T786): the review list's rows the user takes go
 * through the import's plan as any file does – recognized, matched to the budget, never twice in it. Their format
 * `zrzut` gives their keys a kind of their own (`scr:` – `keyKindOfFile`): the identity of a row is its date, the name
 * as read and its amount (`rowIdentity`), and the plan matches it to the other formats and to other screenshots by the
 * B5 measure (`byMeasure` – the names the recognition reads differ). No account's number, no balances, no hours.
 */
import type { MbankFile, MbankRow } from '../mbank'
import type { ScreenRow } from './types'

/**
 * The import's file of a screenshot's rows: the ones taken (`take` – the review list's; none = taken) with a date and an
 * amount (0 zł is none – T814), numbered in their order. The days of the others (not taken, without an amount) are said
 * apart (`notTakenDays`, T817): the file has not all of their rows.
 */
export function screenFile(rows: ReadonlyArray<ScreenRow & { take?: boolean }>): MbankFile {
  const out: MbankRow[] = []
  const left = new Set<string>()
  for (const r of rows) {
    if (r.take === false || !r.date || !r.amount) {
      if (r.date) left.add(r.date)
      continue
    }
    const name = r.name.replace(/\s+/g, ' ').trim()
    out.push({ line: out.length + 1, date: r.date, description: name, operation: '', counterparty: name, title: '', accountNo: '', category: r.category, amount: r.amount, pending: false, balanceAfter: null })
  }
  return { format: 'zrzut', client: null, account: null, period: null, rows: out, skipped: [], ...(left.size ? { notTakenDays: [...left].sort() } : {}) }
}
