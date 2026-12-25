/**
 * The files of mBank found in the downloads (1.9.0, F14): which of them are new – not imported yet – and how they are
 * announced. Pure; the main process finds them (`src/main/bankFiles.ts`), the window announces them and opens one in
 * Import with one click.
 */
import type { BankFile } from '../api'
import { addDays } from '../calc/dates'
import { MBANK_ACCOUNT_ID, type Account } from '../schema/budget'
import type { ImportBatch } from '../schema/records'
import type { Settings } from '../schema/settings'
import { countLabel, dm, plDate } from '../format'

export interface BankFilesContext {
  /** The imports done (`imports/`): a file of the same name and period imported (not taken back) is done. */
  batches: readonly Pick<ImportBatch, 'fileName' | 'period' | 'undoneAt' | 'accountId'>[]
  /** The bank's account number of each account (`settings.import.accountNumbers`): the file's account. */
  accountNumbers: Readonly<Record<string, string>>
  /** The last day the files imported to each account cover, and the last import's time (`settings.import`). */
  coveredTo: Readonly<Record<string, string>>
  lastImport: Readonly<Record<string, string>>
  /** The account of a file whose number is not known (the mBank account). */
  fallbackAccount: string
}

/** The account a file is of: by its number, else the mBank account. */
export function accountOfFile(f: Pick<BankFile, 'account'>, o: Pick<BankFilesContext, 'accountNumbers' | 'fallbackAccount'>): string {
  const digits = (s: string) => s.replace(/\D/g, '')
  const number = f.account ? digits(f.account) : ''
  const found = number ? Object.entries(o.accountNumbers).find(([, n]) => digits(n) === number)?.[0] : undefined
  return found ?? o.fallbackAccount
}

/** The account of a file whose number is not known: the mBank account in use. */
export const bankFallbackAccount = (accounts: readonly Pick<Account, 'id' | 'importFormat' | 'archived'>[]): string => accounts.find((a) => a.importFormat === 'mbank' && !a.archived)?.id ?? MBANK_ACCOUNT_ID

/**
 * The account a file is surely of; null – a file of a bank's account the budget does not know: its number differs from the
 * one the mBank account's files had (`accountOfFile` would still give that account).
 */
export function ownerOfFile(f: Pick<BankFile, 'account'>, o: Pick<BankFilesContext, 'accountNumbers' | 'fallbackAccount'>): string | null {
  const digits = (s: string | null | undefined) => (s ?? '').replace(/\D/g, '')
  const account = accountOfFile(f, o)
  const number = digits(f.account)
  const known = digits(o.accountNumbers[account])
  return number && known && number !== known ? null : account
}

/** An account whose files of the bank end before yesterday: the later days are not in the budget yet. */
export interface BankLag {
  name: string
  /** The last day its files cover (`settings.import.coveredTo`). */
  to: string
}

/** Up to which day the bank's files reach – only the accounts whose last day is older than yesterday (the note under „Na dziś”). */
export function bankLags(settings: Pick<Settings, 'accounts' | 'import'>, today: string): BankLag[] {
  const yesterday = addDays(today, -1)
  return settings.accounts.flatMap((a) => {
    const to = settings.import.coveredTo[a.id]
    return !a.archived && a.importFormat && to && to < yesterday ? [{ name: a.name, to }] : []
  })
}

/** „mBank: wczytano do 20.12” – the year said only when it is not `today`'s. */
export const bankToText = (lags: readonly BankLag[], today: string): string => lags.map((l) => `${l.name}: wczytano do ${l.to.slice(0, 4) === today.slice(0, 4) ? dm(l.to) : plDate(l.to)}`).join(' · ')

/**
 * The files not imported yet, the newest first: a file is done when an import of its name and period stands, or when
 * its account's imports cover its period already and the last of them came after the file was saved (a file downloaded
 * again, imported from elsewhere).
 */
export function newBankFiles(files: readonly BankFile[], o: BankFilesContext): BankFile[] {
  const samePeriod = (a: BankFile['period'], b: ImportBatch['period']) => (a?.from ?? null) === (b?.from ?? null) && (a?.to ?? null) === (b?.to ?? null)
  return files
    .filter((f) => {
      if (o.batches.some((b) => !b.undoneAt && b.fileName === f.name && samePeriod(f.period, b.period))) return false
      const account = accountOfFile(f, o)
      const covered = o.coveredTo[account]
      const last = o.lastImport[account]
      return !(f.period && covered && f.period.to <= covered && last && Date.parse(last) >= f.mtime)
    })
    .sort((a, b) => b.mtime - a.mtime || a.name.localeCompare(b.name))
}


/** „12.10–18.10” – the period a file covers; '' without one. */
export function filePeriodText(f: Pick<BankFile, 'period'>): string {
  return f.period ? `${dm(f.period.from)}–${dm(f.period.to)}` : ''
}

/** „Nowy plik z mBanku, 12.10–18.10, 20 operacji” – and under it `bankFilePlace`. */
export const bankFileText = (f: Pick<BankFile, 'period' | 'rows'>): string => ['Nowy plik z mBanku', filePeriodText(f), countLabel(f.rows, 'operacja', 'operacje', 'operacji')].filter(Boolean).join(', ')

/** „lista_operacji.csv w folderze Pobrane”. */
export const bankFilePlace = (f: Pick<BankFile, 'name' | 'where'>): string => `${f.name} w folderze ${f.where}`

/** How the file of the import is taken in mBank (F14 – the reminder of an import overdue says it). */
export const MBANK_EXPORT_HINT = 'w mBanku: Historia → lista operacji → „Eksportuj” CSV'
