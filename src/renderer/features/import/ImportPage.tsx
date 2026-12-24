import { memo, useDeferredValue, useEffect, useMemo, useRef, useState, type DragEvent } from 'react'
import { useShallow } from 'zustand/shallow'
import type { DecisionSource } from '@shared/import/classify'
import { categoryOfJoined, formatsOf, importThemes, joins, learnable, movesHere, realOf, reimportQuestion, removesCopy, rowDecision, searchGroups, type Choice, type ImportGroup, type ImportPlan, type ImportTheme, type NewRow, type OpKind, type RowPlan } from '@shared/import/reconcile'
import { TX_KIND_LABEL, type Account, type HouseholdMember, type Share, type TxKind } from '@shared/schema'
import { shareComplete, startShare } from '@shared/calc/share'
import { memberName } from '@shared/calc/household'
import { keywordMatcher } from '@shared/import/brands'
import { noNarrowing } from '@shared/operationsView'
import { listOf, useData, useFolderLocked, useLockedReason } from '../../store/data'
import { useRecordList } from '../../store/records'
import { noteImportTrace, useWizard } from '../wizard/state'
import { useFleet } from '../../store/fleet'
import { navigate, toast } from '../../store/ui'
import { AmountField, plnText, signedPln } from '../../components/fields'
import { IconChevronDown, IconChevronRight, IconImport, IconSearch } from '../../components/icons'
import { Columns } from '../../components/layout'
import { ConfirmButton } from '../../components/ConfirmButton'
import { Modal } from '../../components/Modal'
import { Badge, Panel, ShowMore, cx } from '../../components/ui'
import { ConfirmTodayAsk, useConfirmToday } from '../balances/ConfirmToday'
import { AccountSelect, CategorySelect, useAccounts, useCategories } from '../operations/pickers'
import { accountNumberOf, accountNumberText } from '@shared/import/mbank'
import { FEE_DOUBT_TEXT, feeMatchText } from '@shared/import/fees'
import { DecisionFields, IMPORT_SHARE_MODES, RowLoanPart, RowShares, rowPartsOf } from './DecisionFields'
import { DuplicatesNote, DuplicatesPanel } from './DuplicatesPanel'
import { categorizeRest, previewCounts, uncategorizedIn } from './counts'
import { JOIN_LABEL, REMEMBER_NOTE, THEMES_INTRO } from './notes'
import { useLatestImport } from './batches'
import { BankTelemetry } from './BankTelemetry'
import { UndoImportButton } from './RecentImports'
import { KeywordRules } from './KeywordRules'
import { mergeSelectedNames, namesToMerge, RuleProposal, SimilarPanel } from './Learning'
import { addKeywordRule, keywordOfSearch } from './rules'
import { bulkOptions, bulkResultText, fits, hasCategory, MEMBER_MONEY_TEXT, memberMoneyOf, offersNewMember, type LoanPick, type Option } from './options'
import { countLabel, plDateTime, plural } from '../../lib/format'
import { addMemberFromBank, useMembers } from '../household/actions'
import { showFilter } from '../operations/state'
import { CashOffer } from './cash'
import { CsvSetupPanel } from './CsvSetup'
import { imageOfPaste, openDroppedFile, openScreenFile } from './screen'
import { ScreenProgress, ScreenReview } from './ScreenReview'
import { ShareEditor, shareNames } from '../household/ShareEditor'
import { financeLabelInline } from '../household/financeWords'
import {
  acceptable,
  acceptGroupHint,
  acceptHints,
  acceptSure,
  cancelReimport,
  chooseRow,
  chooseSelected,
  chooseTheme,
  chooseThemeRow,
  clearGroup,
  clearImportSelection,
  closeImport,
  copyNotes,
  decideGroup,
  deletedUnreadWarning,
  decideNewMember,
  editCsvMapping,
  hintable,
  IMPORT_BUSY,
  pickImportFile,
  planInputsNow,
  replanIfChanged,
  reimportAskFits,
  rereadDeletedBank,
  runImport,
  selectImport,
  selectedRowKeys,
  setImportAccount,
  setImportQuery,
  setMoveHere,
  setRemoveCopy,
  setNoMerge,
  setRemember,
  setRememberTheme,
  setRemoveVanished,
  setRestoreDeleted,
  setSkip,
  restOf,
  skipSelected,
  themeCommon,
  themeSharesFrom,
  themeShows,
  themeStatus,
  ownNamesWith,
  trashImportFile,
  useImport,
  useImportGroups,
  type ThemeStatus
} from './state'
import { filePeriodText } from '@shared/import/bankFiles'
import { openBankFile, useNewBankFiles } from '../../store/bankFiles'
import { useMachine } from '../../store/machine'

const day = (d: string) => `${d.slice(8, 10)}.${d.slice(5, 7)}`
const fullDay = (d: string) => `${d.slice(8, 10)}.${d.slice(5, 7)}.${d.slice(0, 4)}`

const NO_NAMES: readonly string[] = []

/** The mask of the amounts (Ctrl+$) is read while a row renders – a row in `memo` follows the switch by itself. */
const useAmountsSwitch = () => useMachine((s) => s.prefs.hideAmounts)

const SOURCE_LABEL: Record<DecisionSource, string> = { rule: 'reguła', builtin: 'rozpoznane', history: 'jak ostatnio', brand: 'sieć', keyword: 'słowo kluczowe', none: 'do decyzji' }
const THEME_SOURCE: Record<DecisionSource, string> = { rule: 'Twoje reguły', builtin: 'rozpoznane', history: 'jak ostatnio', brand: 'sieci', keyword: 'słowa kluczowe', none: 'do decyzji' }
const OP_LABEL: Record<'in' | 'out', Record<OpKind, string>> = {
  out: { card: 'Zakupy bez rozpoznania', transfer: 'Przelewy wychodzące', fee: 'Opłaty banku', other: 'Inne wydatki' },
  in: { card: 'Wpływy z zakupów', transfer: 'Wpływy przelewem', fee: 'Inne wpływy', other: 'Inne wpływy' }
}
const STATUS_LABEL: Record<ThemeStatus, string> = { todo: 'Do decyzji', check: 'Rozpoznane – sprawdź', done: 'Gotowe' }
/** What of a member's money the user is asked about (T996): only the part beyond what they owe. */
const restText = (rest: number): string => `reszta ${plnText(rest)} zł – zaliczka czy przychód?`
const REST_TITLE = `Wybierz „${MEMBER_MONEY_TEXT.advance}” albo „${MEMBER_MONEY_TEXT.income}” – odpowiedź zostanie zapamiętana dla tej osoby`

/** What a file is (AP-43, D118): mBank's list of operations, its account history, another bank's CSV, a screenshot. */
const FORMAT_TEXT = { lista: 'lista operacji', historia: 'historia rachunku', csv: 'CSV innego banku', zrzut: 'zrzut ekranu' } as const

/** Where a row found by the B5 measure came from – the other format of the file than this plan's. */
const OTHER_FORMAT = { lista: 'z listy operacji', historia: 'z historii rachunku', csv: 'z pliku CSV', zrzut: 'ze zrzutu ekranu' } as const

/**
 * Where the rows found by the B5 measure came from. `found` – the formats of the operations the plan matched; without
 * a screenshot in play the plan's own format says it (the other mBank format – the only one there was). A screenshot
 * (D118, T798) is named; mixed formats, or one like the plan's own, are „z innego pliku”. `sure: false` – the format of
 * the operation is not known (a deleted one): only without a screenshot in play it is told.
 */
function otherFormatText(format: keyof typeof FORMAT_TEXT, found: ReadonlySet<keyof typeof FORMAT_TEXT>, sure = true): string {
  const generic = 'z innego pliku – po kwocie, dacie i nazwie'
  if (format !== 'zrzut' && !found.has('zrzut')) return format === 'historia' ? 'z listy operacji' : format === 'lista' ? 'z historii rachunku' : generic
  if (!sure || found.size !== 1) return generic
  const only = [...found][0]!
  return only === format ? (format === 'zrzut' ? 'z wcześniej dodanego zrzutu ekranu – po kwocie, dacie i nazwie' : generic) : OTHER_FORMAT[only]
}

/**
 * The texts of rows found in another format (`other`): of the operations the plan matched, and of the deleted ones. The
 * formats of the budget's operations are read only when there are such rows.
 */
function useOtherFormat(plan: ImportPlan | null): { found: string; deleted: string } {
  const transactions = useData((s) => s.records.transactions)
  const deletedRows = useImport((s) => s.deletedRows)
  return useMemo(() => {
    if (!plan) return { found: '', deleted: '' }
    const matched = plan.rows.filter((p): p is Extract<RowPlan, { status: 'known' | 'elsewhere' }> => (p.status === 'known' || p.status === 'elsewhere') && !!p.other)
    const formatOf = matched.length ? formatsOf(listOf(transactions)) : null
    const found = new Set<keyof typeof FORMAT_TEXT>(formatOf ? matched.map((p) => formatOf(p.tx)) : [])
    // A deleted row has no operation here: when a screenshot is in the history of the deleted, its format is not told.
    const screenDeleted = deletedRows.some((d) => d.format === 'zrzut')
    return { found: otherFormatText(plan.format, found), deleted: otherFormatText(plan.format, new Set(screenDeleted ? ['zrzut'] : []), false) }
  }, [plan, transactions, deletedRows])
}

/** How far the open file is read (AP-35): the phase and its share of the bar – reading the rows, recognizing them. */
function LoadingBar() {
  const loading = useImport((s) => s.loading)
  if (!loading) return null
  const share = loading.total > 0 ? Math.min(1, loading.done / loading.total) : 0
  // Reading the rows is most of the work (T463): 0–60 %, recognizing them 60–100 %.
  const pct = Math.round(loading.phase === 'plan' ? 60 + share * 40 : loading.phase === 'read' ? share * 60 : 0)
  const what = loading.phase === 'plan' ? 'Rozpoznawanie operacji' : loading.phase === 'read' ? 'Odczyt wierszy' : 'Wczytywanie pliku'
  return (
    <div className="flex flex-col gap-1" role="status" data-testid="import-progress" data-phase={loading.phase ?? 'start'} data-pct={pct}>
      <span className="text-[12px] text-muted">
        {what} „{loading.name}”…{loading.phase ? <span className="num"> {pct} %</span> : null}
      </span>
      <div className="h-1 w-full overflow-hidden rounded-sm bg-line">
        <div className="h-full bg-accent transition-[width] duration-150" style={{ width: `${pct}%` }} />
      </div>
    </div>
  )
}

const count = (n: number, one: string, few: string, many: string) => `${n} ${n === 1 ? one : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? few : many}`
const operations = (n: number) => count(n, 'operacja', 'operacje', 'operacji')

/**
 * The file's bank account against the one the budget's account had (F4): a file of another account is said before the
 * import – the import goes on when the user wants it (a new account at the bank).
 */
function AccountWarning({ account, accountId }: { account: string | null; accountId: string }) {
  const numbers = useData((s) => s.fi?.settings.import.accountNumbers)
  const accounts = useAccounts()
  const number = accountNumberOf(account)
  if (!number || !numbers) return null
  const name = (id: string) => accounts.find((a) => a.id === id)?.name ?? 'inne konto'
  const other = Object.entries(numbers).find(([id, n]) => n === number && id !== accountId)?.[0]
  const mine = numbers[accountId]
  if (!other && (!mine || mine === number)) return null
  return (
    <div className="rounded-lg border border-warn/50 px-2 py-1.5 text-[12px] text-warn" data-testid="import-account-warning">
      {other
        ? `Pliki z tego rachunku (${accountNumberText(number)}) trafiały dotąd na konto „${name(other)}” – sprawdź, czy wybrane konto się zgadza.`
        : `Plik jest z rachunku ${accountNumberText(number)}, a na konto „${name(accountId)}” trafiały dotąd pliki z rachunku ${accountNumberText(mine!)} – sprawdź wybrane konto. Nowy rachunek w banku? Import go zapamięta.`}
    </div>
  )
}

function FilePanel() {
  const { fileName, file, error, errorName, accountId, busy, via } = useImport(
    useShallow((s) => ({ fileName: s.fileName, file: s.file, error: s.error, errorName: s.errorName, accountId: s.accountId, busy: s.busy, via: s.via }))
  )
  const accounts = useAccounts()
  const [over, setOver] = useState(false)
  const shotInput = useRef<HTMLInputElement>(null)
  const onDrop = (e: DragEvent) => {
    e.preventDefault()
    setOver(false)
    const f = e.dataTransfer.files[0]
    if (!f) return
    // An image is a screenshot (D118): recognized, its rows checked; any other file – one that cannot be read too – is a bank's (B93, B94, T815).
    void openDroppedFile(f)
  }
  const importable = accounts.filter((a) => !a.archived)
  return (
    <Panel title="Plik z banku">
      <div
        className={cx('flex flex-col gap-2 text-[12px]', over && 'outline outline-1 outline-accent/60')}
        onDragOver={(e) => {
          e.preventDefault()
          setOver(true)
        }}
        onDragLeave={() => setOver(false)}
        onDrop={onDrop}
        data-testid="import-file-panel"
      >
        <div className="flex flex-wrap items-center gap-2">
          <button className="btn btn-accent" disabled={busy} onClick={() => void pickImportFile()} data-testid="import-pick">
            <IconImport size={13} /> Wybierz plik CSV…
          </button>
          <button className="btn" disabled={busy} onClick={() => shotInput.current?.click()} data-testid="import-pick-screenshot">
            <IconImport size={13} /> Zrzut ekranu…
          </button>
          <input
            ref={shotInput}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="hidden"
            tabIndex={-1}
            aria-label="Zrzut ekranu"
            data-testid="import-screenshot"
            onChange={(e) => {
              const f = e.currentTarget.files?.[0]
              e.currentTarget.value = ''
              if (f) void openScreenFile(f)
            }}
          />
          <span className="text-muted">albo upuść go tutaj, albo wklej obraz (Ctrl+V)</span>
          {file && (
            <button className="btn" disabled={busy} onClick={closeImport} data-testid="import-close">
              Zamknij plik
            </button>
          )}
        </div>
        <p className="text-[12px] text-dim">
          mBank → Historia → lista operacji → „Eksportuj” CSV (albo historia rachunku CSV). Plik innego banku (CSV): przy pierwszym wskażesz kolumny –
          zapamiętane przy koncie. Kolejne importy mogą się nakładać: operacje już wczytane są rozpoznawane i pomijane. Przed zapisem powstaje kopia zapasowa.
          Zrzut ekranu (XTB, mBank) czytam na tym komputerze – obraz nie jest nigdzie wysyłany.
        </p>
        <NewBankFiles />
        <LoadingBar />
        <ScreenProgress />
        <CsvSetupPanel />
        {error && (
          <div className="rounded-lg border border-down/50 px-2 py-1.5 text-down" data-testid="import-error">
            {errorName ?? fileName}: {error}
            {file && errorName && errorName !== fileName && <span className="text-muted"> – otwarty plik „{fileName}” zostaje bez zmian.</span>}
          </div>
        )}
        {file && (
          <div className="flex flex-col gap-1 border-t border-line pt-2" data-testid="import-file" data-format={file.format} data-via={via ?? ''}>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="num text-fg-strong">{fileName}</span>
              <span className="text-muted">
                {FORMAT_TEXT[file.format]} · {countLabel(file.rows.length, 'operacja', 'operacje', 'operacji')}
                {file.period ? ` · ${fullDay(file.period.from)} – ${fullDay(file.period.to)}` : ''}
              </span>
              {file.format === 'csv' && (
                <button className="btn" disabled={busy} onClick={editCsvMapping} data-testid="import-csv-edit">
                  Zmień kolumny
                </button>
              )}
            </div>
            {file.client && <span className="text-[12px] text-muted">Właściciel rachunku: {file.client} – przelewy z tym nazwiskiem to przelewy własne.</span>}
            <label className="flex items-center gap-2 text-muted">
              Konto w budżecie
              <AccountSelect className="w-[180px]" value={accountId} onChange={(id) => id && setImportAccount(id)} data-testid="import-account" />
            </label>
            {importable.length > 1 && <span className="text-[12px] text-dim">Plik z banku trafia na wybrane konto. Portfel XTB nie ma eksportu – jego operacje możesz wczytać ze zrzutu ekranu.</span>}
            <AccountWarning account={file.account} accountId={accountId} />
            <CashOffer accountName={accounts.find((a) => a.id === accountId)?.name ?? 'konto'} />
            {file.skipped.length > 0 && (
              <div className="text-[12px] text-warn" data-testid="import-skipped">
                Pominięte wiersze: {file.skipped.map((s) => `linia ${s.line} (${s.reason})`).join('; ')}
              </div>
            )}
          </div>
        )}
      </div>
    </Panel>
  )
}

/**
 * The history of the deleted not read (review I2-3, T674): the deleted operations of the bank unknown – their rows would
 * come back as new; the import waits, read it again here (or „Importuj” reads it once more).
 */
function DeletedUnread() {
  const reason = useImport((s) => s.deletedUnread)
  const busy = useImport((s) => s.busy)
  if (reason == null) return null
  return (
    <div className="flex flex-col items-start gap-1 rounded-lg border border-warn/50 px-2 py-1.5 text-[12px] text-warn" data-testid="import-deleted-unread">
      <span>{deletedUnreadWarning(reason)}</span>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className="btn" disabled={busy} onClick={() => void rereadDeletedBank()} data-testid="import-deleted-retry">
          Odczytaj historię jeszcze raz
        </button>
        {/* Off while the import is written – why said beside it (review R1 7, AP-15). */}
        {busy && (
          <span className="text-[12px] text-dim" data-testid="import-deleted-retry-why">
            {IMPORT_BUSY}
          </span>
        )}
      </div>
    </div>
  )
}

function Summary() {
  // What it counts (W17): not the ticks, the search or the proposals.
  const { plan, choices } = useImport(useShallow((s) => ({ plan: s.plan, choices: s.choices })))
  const otherText = useOtherFormat(plan)
  if (!plan) return null
  const { created, merged, sides, removed, moved, known, settle, settledFlags, restored, maybe, excluded, copies, nothing } = previewCounts(plan, choices)
  const maybes = plan.rows.filter((p) => p.status === 'maybe').length
  const deleted = plan.rows.filter((p) => p.status === 'deleted')
  const elsewhere = plan.rows.filter((p): p is Extract<RowPlan, { status: 'elsewhere' }> => p.status === 'elsewhere')
  const otherFormat = plan.rows.filter((p) => p.status === 'known' && p.other).length
  const withCopy = plan.rows.filter((p): p is Extract<RowPlan, { status: 'known' }> => p.status === 'known' && !!p.copy)
  return (
    <Panel title="Podgląd">
      <div className="flex flex-col gap-2 text-[12px]" data-testid="import-summary">
        <DeletedUnread />
        {nothing && known > 0 && !maybe && (
          <div className="rounded-lg border border-warn/50 px-2 py-1.5 text-[12px] text-warn" data-testid="import-already">
            {plan.format === 'zrzut' ? 'Wszystkie operacje z tego zrzutu ekranu są już w budżecie.' : 'Wszystkie operacje z tego pliku są już w budżecie – ten plik (albo okres) był już zaimportowany.'}
          </div>
        )}
        <div className="grid grid-cols-2 gap-x-4 gap-y-1">
          <span className="text-muted">nowe operacje</span>
          <span className="num text-right text-fg-strong" data-testid="import-count-new">
            {created}
          </span>
          <span className="text-muted">połączone z wpisami ręcznymi</span>
          <span className="num text-right" data-testid="import-count-merge">
            {merged}
          </span>
          {sides > 0 && (
            <>
              <span className="text-muted" title="Przelew między kontami budżetu jest jedną operacją z obiema stronami – wiersz tego konta dołącza do przelewu, który już jest.">
                druga strona przelewu między kontami
              </span>
              <span className="num text-right" data-testid="import-count-sides">
                {sides}
              </span>
            </>
          )}
          <span className="text-muted">nierozliczone → rozliczone</span>
          <span className="num text-right" data-testid="import-count-settle">
            {settle}
          </span>
          <span className="text-muted">już zaimportowane (bez zmian)</span>
          <span className="num text-right text-muted" data-testid="import-count-known">
            {known - settledFlags}
          </span>
          {elsewhere.length > 0 && (
            <>
              <span className="text-muted" title="Te operacje są już w budżecie na innym koncie (plik tego konta trafił tam wcześniej albo operację przeniesiono) – nie wchodzą drugi raz.">
                przeniesione z innego konta
              </span>
              <span className="num text-right" data-testid="import-count-moved">
                {moved}
              </span>
            </>
          )}
          {withCopy.length > 0 && (
            <>
              <span className="text-muted" title="Te operacje są już na tym koncie z drugiego formatu pliku, a ich kopie z wcześniejszego importu – na innym koncie: zaznaczone kopie usuwam (kategoria i notatki przechodzą na operację tutaj).">
                kopie z innego konta do usunięcia
              </span>
              <span className="num text-right" data-testid="import-count-copies">
                {copies}
              </span>
            </>
          )}
          {otherFormat > 0 && (
            <>
              <span className="pl-3 text-dim" title="Ta sama operacja z innego formatu (lista operacji, historia rachunku, zrzut ekranu): opis jest tam inny, więc FI łączy ją po kwocie, dacie (±3 dni) i nazwie.">
                w tym {otherText.found}
              </span>
              <span className="num text-right text-dim" data-testid="import-count-other-format">
                {otherFormat}
              </span>
            </>
          )}
          {maybes > 0 && (
            <>
              <span className="text-muted" title="Ten sam dzień, nazwa i kwota co operacja z wcześniej dodanego zrzutu ekranu – sprawdź je w „Dopasowaniach”; zaznaczone wejdą jako nowe (albo połączą się z wpisem ręcznym).">
                może już w budżecie (do sprawdzenia)
              </span>
              <span className="num text-right text-warn" data-testid="import-count-maybe">
                {maybe}
              </span>
            </>
          )}
          {deleted.length > 0 && (
            <>
              <span className="text-muted">usunięte przez Ciebie wcześniej (pominięte)</span>
              <span className="num text-right text-muted" data-testid="import-count-deleted">
                {deleted.length - restored}
              </span>
            </>
          )}
          {excluded > 0 && (
            <>
              <span className="text-muted">pominięte przez Ciebie (nie importuj)</span>
              <span className="num text-right text-muted" data-testid="import-count-excluded">
                {excluded}
              </span>
            </>
          )}
          {plan.vanished.length > 0 && (
            <>
              <span className="text-muted">do usunięcia (zniknęły z banku)</span>
              <span className="num text-right">{removed}</span>
            </>
          )}
        </div>
        <p className="text-[12px] text-dim">
          Rozpoznane (sieci, słowa kluczowe, reguły) wejdą z pokazaną decyzją; tematy bez decyzji – jako wydatki / wpływy bez kategorii, skategoryzujesz je później w
          Operacjach.
        </p>
      </div>
    </Panel>
  )
}

/** Rows of a long list shown at once (W17): the rest by „pokaż kolejne”. */
const PAGE = 100

/** What a typed entry without a category gets from the file's row it joins (T995, `categoryOfJoined`). */
function JoinedCategory({ category }: { category: string | null | undefined }) {
  const cats = useCategories()
  if (category === undefined) return null
  return category ? (
    <span className="text-fg" data-testid="import-merge-category">
      {' '}
      → {cats.label(category)} (z pliku)
    </span>
  ) : (
    <span className="text-warn" data-testid="import-merge-category" data-missing="true">
      {' '}
      – plik jej nie rozpoznał
    </span>
  )
}

function MatchesPanel() {
  const { plan, choices, file } = useImport(useShallow((s) => ({ plan: s.plan, choices: s.choices, file: s.file })))
  // Each list its own page, from the first one again with another file.
  const [limits, setLimits] = useState({ merges: PAGE, sides: PAGE, deleted: PAGE, maybe: PAGE })
  useEffect(() => setLimits({ merges: PAGE, sides: PAGE, deleted: PAGE, maybe: PAGE }), [file])
  const cats = useCategories()
  const accounts = useAccounts()
  const members = useMembers()
  const loans = useRecordList('loans')
  const otherText = useOtherFormat(plan)
  const groups = useImportGroups()
  if (!plan) return null
  const merges = plan.rows.filter((p): p is Extract<RowPlan, { status: 'merge' }> => p.status === 'merge' && !p.side)
  // The other sides of transfers between the budget's accounts (F10): joined to their transfer.
  const sides = plan.rows.filter((p): p is Extract<RowPlan, { status: 'merge' }> => p.status === 'merge' && !!p.side)
  const settles = plan.rows.filter((p): p is Extract<RowPlan, { status: 'settle' }> => p.status === 'settle')
  const deleted = plan.rows.filter((p): p is Extract<RowPlan, { status: 'deleted' }> => p.status === 'deleted')
  const maybes = plan.rows.filter((p): p is Extract<RowPlan, { status: 'maybe' }> => p.status === 'maybe')
  const elsewhere = plan.rows.filter((p): p is Extract<RowPlan, { status: 'elsewhere' }> => p.status === 'elsewhere')
  const withCopy = plan.rows.filter((p): p is Extract<RowPlan, { status: 'known' }> => p.status === 'known' && !!p.copy)
  const accountName = (id: string) => accounts.find((a) => a.id === id)?.name ?? '?'
  // The file's other format (B5): where a row was found in it (AF-1, AF-9).
  const otherFormat = otherText.found
  const themeOf = new Map(groups.map((g) => [g.group, g.theme]))
  // A matched hand-typed operation left apart (B36): what its row comes in as – its group's, theme's or the proposal.
  const decidedAs = (p: Extract<RowPlan, { status: 'merge' }>) => choiceText(rowDecision(p, choices, themeOf).c, p.row.amount < 0 ? 'out' : 'in', (id) => cats.label(id), members, loans)
  if (!merges.length && !sides.length && !settles.length && !plan.vanished.length && !deleted.length && !maybes.length && !elsewhere.length && !withCopy.length) return null
  return (
    <Panel title="Dopasowania">
      <div className="flex flex-col gap-2 text-[12px]" data-testid="import-matches">
        {merges.length > 0 && (
          <div className="flex flex-col gap-1">
            <span className="label">Wpisy ręczne z banku ({merges.length})</span>
            <p className="text-[12px] text-dim">
              Ta sama kwota, data ±3 dni (płatność stałej opłaty: w obrębie jej terminu), podobny kontrahent – albo możliwy duplikat: prawie ta sama kwota przy
              podobnej nazwie (łączony), ta sama kwota pod inną nazwą (łączony przy zakupie kartą do dnia różnicy, inaczej zaznacz sam). Wpis zachowuje Twoją
              kategorię i godzinę, bierze dane z banku – bez kategorii dostaje tę, którą rozpoznał plik. Nie połączony możliwy duplikat znajdziesz potem w
              „Duplikatach operacji”.
            </p>
            {merges.slice(0, limits.merges).map((p) => (
              <label key={p.key} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 border-b border-line/60 py-1 last:border-b-0" data-testid="import-merge">
                <span className="flex items-center gap-1 text-[12px] text-muted">
                  <input type="checkbox" checked={joins(p, choices)} onChange={(e) => setNoMerge(p.key, !e.currentTarget.checked)} data-testid="import-merge-join" />
                  {JOIN_LABEL}
                </span>
                <span className="min-w-0 break-words">
                  <span className="text-fg-strong">{p.tx.counterparty || '(bez kontrahenta)'}</span>
                  <span className="text-muted">
                    {' '}
                    {fullDay(p.tx.date)}
                    {p.tx.time ? ` ${p.tx.time}` : ''} · {cats.label(p.tx.categoryId) || 'bez kategorii'}
                  </span>
                  <JoinedCategory category={categoryOfJoined(p, choices, themeOf)} />
                  <span className="text-dim"> ⟷ bank {fullDay(p.row.date)}: {p.row.counterparty || p.row.description}</span>
                  {p.loose && (
                    <span className="text-warn" data-testid="import-merge-loose">
                      {' '}
                      możliwy duplikat – {p.loose === 'name' ? 'inna nazwa' : `wpis ${plnText(p.tx.amount)} zł`}
                      {p.ask ? ' · zaznacz, jeśli to ta sama operacja' : ''}
                    </span>
                  )}
                  {p.fee && (
                    <span className={p.ask ? 'text-warn' : 'text-dim'} data-testid="import-merge-fee" data-doubt={p.fee.doubt ?? undefined}>
                      {' '}
                      {p.fee.doubt
                        ? `możliwy duplikat – ${feeMatchText(p.fee)}: ${FEE_DOUBT_TEXT[p.fee.doubt]}${p.fee.doubt === 'amount' ? `, wpis ${plnText(p.tx.amount)} zł` : ''} · zaznacz, jeśli to ta sama operacja`
                        : `· ${feeMatchText(p.fee)}`}
                    </span>
                  )}
                  {!joins(p, choices) && (
                    <span className="text-dim" data-testid="import-merge-apart">
                      {' '}
                      osobno – wejdzie jako: {decidedAs(p)}
                    </span>
                  )}
                </span>
                <span className="num">{signedPln(p.row.amount)}</span>
              </label>
            ))}
            <ShowMore page={PAGE} shown={limits.merges} total={merges.length} onMore={() => setLimits((l) => ({ ...l, merges: l.merges + PAGE }))} testId="import-merge-more" />
          </div>
        )}
        {sides.length > 0 && (
          <div className="flex flex-col gap-1">
            <span className="label">Druga strona przelewu między kontami ({sides.length})</span>
            <p className="text-[12px] text-dim">
              Przelew między kontami budżetu jest jedną operacją z obiema stronami: wiersz tego konta (ta sama kwota, ±3 dni) dołącza do przelewu, który już
              jest – nic nie wchodzi drugi raz. Przelew zapisany dawniej jako jedna strona staje się przy tym jedną operacją z obiema stronami.
            </p>
            {sides.slice(0, limits.sides).map((p) => {
              const from = p.row.amount < 0 ? plan.accountId : p.tx.counterAccountId
              const to = p.row.amount < 0 ? p.tx.counterAccountId : plan.accountId
              return (
                <label key={p.key} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 border-b border-line/60 py-1 last:border-b-0" data-testid="import-side">
                  <span className="flex items-center gap-1 text-[12px] text-muted">
                  <input type="checkbox" checked={joins(p, choices)} onChange={(e) => setNoMerge(p.key, !e.currentTarget.checked)} data-testid="import-side-join" />
                  {JOIN_LABEL}
                </span>
                  <span className="min-w-0 truncate">
                    <span className="text-fg-strong">
                      {accountName(from ?? '')} → {accountName(to ?? '')}
                    </span>
                    <span className="text-muted"> {fullDay(realOf(p.tx).date)}</span>
                    <span className="text-dim"> ⟷ bank {fullDay(p.row.date)}: {p.row.counterparty || p.row.description}</span>
                    {p.side === 'legacy' && <span className="ml-1 text-dim">· zapisany jako jedna strona – stanie się jedną operacją</span>}
                    {!joins(p, choices) && (
                      <span className="ml-1 text-warn" data-testid="import-side-apart">
                        osobno – wejdzie jako: {decidedAs(p)} (przelew policzony dwa razy)
                      </span>
                    )}
                  </span>
                  <span className="num">{signedPln(p.row.amount)}</span>
                </label>
              )
            })}
            <ShowMore page={PAGE} shown={limits.sides} total={sides.length} onMore={() => setLimits((l) => ({ ...l, sides: l.sides + PAGE }))} testId="import-side-more" />
          </div>
        )}
        {elsewhere.length > 0 && (
          <div className="flex flex-col gap-1">
            <span className="label">Już w budżecie na innym koncie ({elsewhere.length})</span>
            <p className="text-[12px] text-dim">
              Te operacje z banku są na innym koncie – plik tego konta trafił tam wcześniej albo operację przeniesiono. Nie wejdą drugi raz; zaznaczone
              przeniosę na to konto (z kategorią i notatkami).
            </p>
            {elsewhere.map((p) => (
              <label key={p.key} className="flex items-center gap-2" data-testid="import-elsewhere">
                <input type="checkbox" checked={movesHere(p, choices)} onChange={(e) => setMoveHere(p.key, e.currentTarget.checked)} data-testid="import-elsewhere-move" />
                <span className="min-w-0 flex-1 truncate">
                  {p.row.counterparty || p.row.description} {fullDay(p.row.date)}{' '}
                  <span className="text-dim">
                    · teraz na: {accountName(p.tx.accountId)}
                    {p.other ? ` (${otherFormat})` : ''}
                  </span>
                </span>
                <span className="num">{signedPln(p.row.amount)}</span>
              </label>
            ))}
          </div>
        )}
        {withCopy.length > 0 && (
          <div className="flex flex-col gap-1">
            <span className="label">Kopie na innym koncie ({withCopy.length})</span>
            <p className="text-[12px] text-dim">
              Te operacje są już na tym koncie ({otherFormat}), a ich kopie z wcześniejszego importu tego pliku – na innym koncie, więc liczą się dwa razy.
              Zaznaczone kopie usunę (ich kategoria, notatki i spłacane zakupy przejdą na operację tutaj; „Cofnij import” je przywróci). Kopia z inną decyzją
              albo ze spłacanymi zakupami, których operacja tutaj nie przejmie, nie jest zaznaczona – sprawdź ją.
            </p>
            {withCopy.map((p) => (
              <label
                key={p.key}
                className="flex items-center gap-2"
                data-testid="import-copy"
                data-blocked={p.copy!.blocked ?? undefined}
                data-other-covers={p.copy!.otherCovers || undefined}
                data-drops-covers={p.copy!.dropsCovers || undefined}
              >
                <input
                  type="checkbox"
                  checked={removesCopy(p, choices)}
                  disabled={!!p.copy!.blocked}
                  onChange={(e) => setRemoveCopy(p.key, e.currentTarget.checked)}
                  data-testid="import-copy-remove"
                />
                <span className="min-w-0 flex-1 truncate">
                  {p.row.counterparty || p.row.description} {fullDay(p.row.date)} <span className="text-dim">· kopia na: {accountName(p.copy!.tx.accountId)}</span>
                  {copyNotes(p.copy!).map((note) => (
                    <span key={note} className="ml-1 text-warn">
                      · {note}
                    </span>
                  ))}
                </span>
                <span className="num">{signedPln(p.row.amount)}</span>
              </label>
            ))}
          </div>
        )}
        {settles.length > 0 && (
          <div className="flex flex-col gap-1">
            <span className="label">Nierozliczone, które bank rozliczył inaczej ({settles.length})</span>
            {settles.map((p) => (
              <div key={p.key} className="flex items-center gap-2 text-muted" data-testid="import-settle">
                <span className="min-w-0 flex-1 truncate">
                  {p.row.counterparty} {fullDay(p.tx.date)} → {fullDay(p.row.date)}
                </span>
                <span className="num">
                  {plnText(p.tx.amount)} → <span className="text-fg-strong">{plnText(p.row.amount)}</span>
                </span>
              </div>
            ))}
          </div>
        )}
        {maybes.length > 0 && (
          <div className="flex flex-col gap-1">
            <span className="label">Może już są w budżecie ({maybes.length})</span>
            <p className="text-[12px] text-dim">
              Ten sam dzień, nazwa i kwota co operacja z wcześniej dodanego zrzutu ekranu, a nie widać, czy zrzuty pokazują cały dzień – to ta sama operacja
              albo druga taka sama (np. dwa bilety). Nie wejdą; zaznacz te, które są nowe.
            </p>
            {maybes.slice(0, limits.maybe).map((p) => (
              <label key={p.key} className="flex items-center gap-2" data-testid="import-maybe">
                <input type="checkbox" checked={!!choices.restoreDeleted[p.key]} onChange={(e) => setRestoreDeleted(p.key, e.currentTarget.checked)} data-testid="import-maybe-take" />
                <span className="min-w-0 flex-1 truncate">
                  {p.row.counterparty || p.row.description} {fullDay(p.row.date)}
                  <span className="text-dim">
                    {' '}
                    ⟷ w budżecie: {p.tx.counterparty || '(bez kontrahenta)'} {fullDay(p.tx.date)}
                  </span>
                  {p.join && (
                    // Ticked, it joins the typed entry or the transfer's side it surely is (T818) – not a new operation.
                    <span className="text-dim" data-testid="import-maybe-join">
                      {' '}
                      · zaznaczona połączy się z {p.join.side ? 'drugą stroną przelewu' : `wpisem ręcznym ${p.join.tx.counterparty || '(bez kontrahenta)'} ${fullDay(p.join.tx.date)}`}
                    </span>
                  )}
                </span>
                <span className="num">{signedPln(p.row.amount)}</span>
              </label>
            ))}
            <ShowMore page={PAGE} shown={limits.maybe} total={maybes.length} onMore={() => setLimits((l) => ({ ...l, maybe: l.maybe + PAGE }))} testId="import-maybe-more" />
          </div>
        )}
        {deleted.length > 0 && (
          <div className="flex flex-col gap-1">
            <span className="label">Usunięte przez Ciebie wcześniej ({deleted.length})</span>
            <p className="text-[12px] text-dim">Te operacje z banku były już zaimportowane i je usunąłeś – nie wracają same. Zaznacz, żeby zaimportować mimo to.</p>
            {deleted.slice(0, limits.deleted).map((p) => (
              <label key={p.key} className="flex items-center gap-2" data-testid="import-deleted">
                <input type="checkbox" checked={!!choices.restoreDeleted[p.key]} onChange={(e) => setRestoreDeleted(p.key, e.currentTarget.checked)} />
                <span className="min-w-0 flex-1 truncate">
                  {p.row.counterparty || p.row.description} {fullDay(p.row.date)}
                  {p.other && <span className="text-dim"> · usunięta {otherText.deleted}</span>}
                </span>
                <span className="num">{signedPln(p.row.amount)}</span>
              </label>
            ))}
            <ShowMore page={PAGE} shown={limits.deleted} total={deleted.length} onMore={() => setLimits((l) => ({ ...l, deleted: l.deleted + PAGE }))} testId="import-deleted-more" />
          </div>
        )}
        {plan.vanished.length > 0 && (
          <div className="flex flex-col gap-1">
            <span className="label">Nierozliczone, których bank już nie pokazuje ({plan.vanished.length})</span>
            <p className="text-[12px] text-dim">
              Zwykle anulowana autoryzacja karty – ale lista z filtrem też ich nie pokaże. Zaznacz te do usunięcia (wracają z „Usunięte wpisy” w Synchronizacji).
            </p>
            {plan.vanished.map((t) => (
              <label key={t.id} className="flex items-center gap-2" data-testid="import-vanished">
                <input type="checkbox" checked={!!choices.removeVanished[t.id]} onChange={(e) => setRemoveVanished(t.id, e.currentTarget.checked)} />
                <span className="min-w-0 flex-1 truncate">
                  {t.counterparty} {fullDay(t.date)}
                </span>
                <span className="num">{signedPln(t.amount)}</span>
              </label>
            ))}
          </div>
        )}
      </div>
    </Panel>
  )
}

/** A theme's name: its category (or kind, container), the bank's category it hints at, or the kind of operation. */
function themeLabel(t: ImportTheme, catLabel: (id: string | null) => string, containerName: (id: string) => string, members: readonly Pick<HouseholdMember, 'id' | 'name'>[], loans: readonly LoanPick[]): string {
  const b = t.basis
  if (b.kind === 'hint') return `mBank: ${b.bankCategories.join(', ') || 'kategoria'}`
  if (b.kind === 'op') return OP_LABEL[t.direction][b.op]
  if (b.containerId) return `Stałe koszty · ${containerName(b.containerId)}`
  return choiceText(b.choice, t.direction, catLabel, members, loans, true)
}

/** What a decision is, in a few words (a theme's name – `title` capitalized; a matched row's preview). */
export function choiceText(c: Choice, direction: 'in' | 'out', catLabel: (id: string | null) => string, members: readonly Pick<HouseholdMember, 'id' | 'name'>[], loans: readonly LoanPick[], title = false): string {
  if (c.kind === 'expense') {
    const cat = catLabel(c.categoryId) || 'bez kategorii'
    // Who (D80, D83): a member, their gift, several people; a product return – for whom (B40).
    const who = c.refundable ? (direction === 'in' ? `dla: ${memberName(c.memberId, members)}` : financeLabelInline(!!c.gift, memberName(c.memberId, members))) : c.share ? `wspólnie: ${shareNames(c.share, members)}` : ''
    if (direction === 'in') return `${title ? 'Zwroty' : 'zwrot towaru'}${who ? ` ${who}` : ''} · ${cat}`
    return who ? `${title ? who.charAt(0).toUpperCase() + who.slice(1) : who} · ${cat}` : cat
  }
  const text = (() => {
    if (c.kind === 'income') {
      const shares = c.household ? (c.shares ?? []).filter((s) => s.amount > 0 && !s.loanId) : []
      const via = shares.length ? ` (w tym za: ${shares.map((s) => `${memberName(s.memberId, members)} ${plnText(s.amount)} zł`).join(', ')})` : ''
      // Its parts repaying a loan (D100), of any income.
      const toLoans = (c.shares ?? []).filter((s) => s.amount > 0 && s.loanId)
      const loanText = toLoans.length ? ` (w tym spłata pożyczki: ${toLoans.map((s) => `${loans.find((l) => l.id === s.loanId)?.name ?? 'pożyczka'} ${plnText(s.amount)} zł`).join(', ')})` : ''
      // The list's name of the choice (AP-4: one name in the import).
      return `${c.household ? `od domownika: ${memberName(c.memberId, members)} – ${MEMBER_MONEY_TEXT[memberMoneyOf(c)]}${via}` : title ? 'wpływy (przychód)' : 'wpływ (przychód)'}${loanText}`
    }
    if (c.kind === 'transfer') {
      // To / from another account of the budget (F10): its name.
      const account = c.counterAccountId ? (useData.getState().fi?.settings.accounts.find((a) => a.id === c.counterAccountId)?.name ?? 'konto spoza listy') : null
      const own = title ? 'przelewy własne' : 'przelew własny'
      return account ? `${own} ${direction === 'out' ? '→' : '←'} ${account}` : own
    }
    if (c.kind === 'trading') return direction === 'out' ? 'XTB – dopłata do konta tradingowego' : 'XTB – wypłata z konta tradingowego'
    if (c.kind === 'loan') {
      const loan = c.loanId ? loans.find((l) => l.id === c.loanId) : undefined
      return loan ? `${direction === 'in' ? 'zwrot pożyczki' : 'pożyczka'}: ${loan.name}` : title ? 'pożyczki' : 'pożyczka'
    }
    if (c.kind === 'tax') return 'podatek PIT-38'
    return TX_KIND_LABEL[c.kind as TxKind] ?? c.kind
  })()
  return title ? text.charAt(0).toUpperCase() + text.slice(1) : text
}

const nothing = (direction: 'in' | 'out'): Choice => ({ kind: direction === 'out' ? 'expense' : 'income', categoryId: null, refundable: false, household: false, memberId: null, advance: false, counterAccountId: null })

/**
 * Money in from a person not of the household (D80 a): „+ domownik” adds them (their name in the bank) and makes the
 * group their money – the rest beyond their debt as income for now, the question „zaliczka czy przychód?” still open
 * (N85: never remembered for the person until the user answers).
 */
function NewMember({ g, choice }: { g: ImportGroup; choice: Choice }) {
  const members = useMembers()
  const readOnly = useFolderLocked()
  const settingsNames = useData((s) => s.fi?.settings.import.ownNames ?? NO_NAMES)
  const file = useImport((s) => s.file)
  const name = g.names[0] ?? g.label
  // A person outside the household only (AF-62): not the holder's own transfer, XTB or a loan's repayment.
  if (readOnly || !offersNewMember(g, choice, members, ownNamesWith(settingsNames, file))) return null
  return (
    <button
      type="button"
      className="text-[12px] text-accent hover:underline"
      title="Dopisz nadawcę do domowników (Ustawienia → Domownicy): jego wpłaty najpierw wyrównają to, co ma oddać"
      onClick={() => {
        const id = addMemberFromBank(name)
        if (id) decideNewMember(g.group, { ...nothing('in'), household: true, memberId: id })
      }}
      data-testid="import-group-new-member"
    >
      + domownik
    </button>
  )
}

/**
 * One operation of a group: its own choice, its skip and its tick read by its key (W17) – a decision, a skip or a tick of
 * another operation never renders it.
 */
const ImportRowLine = memo(function ImportRowLine({ p, choice }: { p: NewRow; choice: Choice }) {
  useAmountsSwitch()
  const mine = useImport((s) => s.choices.rows[p.key])
  const out = useImport((s) => !!s.choices.skip[p.key])
  const ticked = useImport((s) => !!s.selected.rows[p.key])
  const fileAccount = useImport((s) => s.accountId)
  const cats = useCategories()
  const members = useMembers()
  const accounts = useAccounts()
  const loans = useRecordList('loans')
  const c = mine ?? choice
  // Its parts (D81, D100): its lines, „+ w tym spłata pożyczki” only, or none (`rowPartsOf`).
  const parts = rowPartsOf(c, p.row.amount, members.length, loans.some((l) => l.direction === 'given' && !l.closedAt))
  // An operation's own decision of another kind than its group's (N87): said, with the way back to the group's.
  const otherKind = !!mine && mine.kind !== choice.kind
  const otherAccounts = accounts.filter((a) => a.id !== fileAccount && (!a.archived || a.id === c.counterAccountId))
  return (
    <div className={cx('grid grid-cols-[18px_48px_minmax(0,1fr)_96px_200px_64px] items-center gap-2 py-[1px] text-[12px]', out && 'opacity-50')} data-testid="import-row">
      <input type="checkbox" checked={ticked} onChange={(e) => selectImport({ rows: [p.key] }, e.currentTarget.checked)} aria-label="Zaznacz operację" data-testid="import-row-select" />
      <span className="num text-muted">{day(p.row.date)}</span>
      <span className={cx('min-w-0 truncate text-muted', out && 'line-through')} title={p.row.description}>
        {p.row.title || p.row.description}
        {p.row.pending && <span className="ml-1 text-warn">nierozliczona</span>}
      </span>
      <span className={cx('num text-right', p.row.amount > 0 ? 'text-up' : 'text-fg')}>{signedPln(p.row.amount)}</span>
      {otherKind ? (
        <span className="flex min-w-0 items-center gap-1" data-testid="import-row-own">
          <span className="min-w-0 truncate rounded-md border border-accent/60 px-1 text-[12px]" title="Własna decyzja tej operacji">
            {choiceText(mine!, p.row.amount < 0 ? 'out' : 'in', (id) => cats.label(id), members, loans)}
          </span>
          <button type="button" className="shrink-0 text-[12px] text-muted hover:text-fg-strong hover:underline" onClick={() => chooseRow(p.key, null)} data-testid="import-row-reset">
            jak grupa
          </button>
        </span>
      ) : c.kind === 'expense' ? (
        <CategorySelect
          className={cx('py-0 text-[12px]', mine && 'border-accent/60')}
          value={c.categoryId}
          // „(jak grupa)” first, whatever the group's category (AP-34, IM.8): the way back to the group's decision; „bez
          // kategorii” is always none (B98).
          group={{ label: choice.categoryId ? `(jak grupa: ${cats.label(choice.categoryId)})` : '(jak grupa)', on: !mine, pick: () => chooseRow(p.key, null) }}
          onChange={(categoryId) => chooseRow(p.key, categoryId === choice.categoryId ? null : { ...c, categoryId })}
          data-testid="import-row-category"
        />
      ) : c.kind === 'transfer' && otherAccounts.length > 0 ? (
        <select
          className={cx('input py-0 text-[12px]', mine && 'border-accent/60')}
          value={c.counterAccountId ?? ''}
          onChange={(e) => {
            const counterAccountId = e.currentTarget.value || null
            chooseRow(p.key, counterAccountId === choice.counterAccountId ? null : { ...c, counterAccountId })
          }}
          aria-label="Konto przelewu własnego"
          data-testid="import-row-counter-account"
        >
          <option value="">— konto spoza budżetu —</option>
          {otherAccounts.map((a) => (
            <option key={a.id} value={a.id}>
              {p.row.amount < 0 ? '→' : '←'} {a.name}
            </option>
          ))}
        </select>
      ) : parts === 'lines' ? (
        // „w tym za” of this transfer (AF-27) and its part repaying a loan (D100): its own decision stays while typed; else
        // its part of the group's spread.
        <RowShares p={p} choice={choice} mine={mine} />
      ) : parts === 'add' ? (
        // No lines while a loan given is open: „+ w tym spłata pożyczki” only, nothing read on a change (przegląd N2 2.13).
        <RowLoanPart p={p} choice={choice} mine={mine} />
      ) : (
        <span />
      )}
      <button type="button" className="text-[12px] text-muted hover:text-fg-strong hover:underline" onClick={() => setSkip([p.key], !out)} data-testid="import-row-skip">
        {out ? 'importuj' : 'pomiń'}
      </button>
    </div>
  )
})

/** Rows of a group left out, counted once per state of the skips (a keystroke of the search counts nothing again). */
const skippedMemo = new WeakMap<object, WeakMap<readonly unknown[], number>>()
function skippedIn(skip: Record<string, boolean>, rows: ImportGroup['rows']): number {
  let byRows = skippedMemo.get(skip)
  if (!byRows) skippedMemo.set(skip, (byRows = new WeakMap()))
  let n = byRows.get(rows)
  if (n == null) {
    n = 0
    for (const p of rows) if (skip[p.key]) n++
    byRows.set(rows, n)
  }
  return n
}

/** A group (brand, direction, proposal): its decision and ticks read by its key (W17) – rendered again only when they change. */
const GroupRow = memo(function GroupRow({ g, inherited, themeDecided, found }: { g: ImportGroup; inherited: Choice; themeDecided: boolean; found: NewRow[] | 'all' | undefined }) {
  useAmountsSwitch()
  const own = useImport((s) => s.choices.groups[g.group])
  const remember = useImport((s) => s.choices.remember[g.group] ?? false)
  // A member's money nobody answered about: its rest – 0: all of it repays their debt, nothing to ask (T996).
  const rest = useImport((s) => restOf([g], s))
  const hint = useImport((s) => !!s.accepted.groups[g.group])
  const checked = useImport((s) => !!s.selected.groups[g.group])
  const proposing = useImport((s) => s.lastDecided === g.group && !s.noProposal[g.group])
  const skipped = useImport((s) => skippedIn(s.choices.skip, g.rows))
  const fileAccount = useImport((s) => s.accountId)
  const cats = useCategories()
  const [open, setOpen] = useState(false)
  const [limit, setLimit] = useState(PAGE)
  const partial = Array.isArray(found)
  const shown = partial ? found : g.rows
  const choice = own ?? inherited
  // An accepted hint of the bank is no decision of the user (B97, D68); a new member's money still asks (N85).
  const badge = rest ? restText(rest) : own ? (hint ? 'podpowiedź mBanku' : 'Twoja decyzja') : themeDecided ? 'jak temat' : SOURCE_LABEL[rest === 0 ? 'builtin' : g.source]
  return (
    <div className="border-t border-line/50 py-1 pl-6" data-testid="import-group" data-group={g.group} data-label={g.label}>
      <div className="flex items-center gap-2">
        <input type="checkbox" checked={checked} onChange={(e) => selectImport({ groups: [g.group] }, e.currentTarget.checked)} aria-label={`Zaznacz ${g.label}`} data-testid="import-group-select" />
        <button type="button" className="btn btn-ghost px-0.5" onClick={() => setOpen(!open)} aria-label={open ? 'Zwiń' : 'Pokaż operacje'} data-testid="import-group-toggle">
          {open || partial ? <IconChevronDown size={12} /> : <IconChevronRight size={12} />}
        </button>
        <span className={cx('min-w-0 flex-1 truncate', skipped === g.rows.length && 'line-through opacity-60')} title={g.names.length > 1 ? `Nazwy w banku: ${g.names.join(' · ')}` : undefined}>
          <span className="text-fg-strong">{g.label}</span>
          <span className="text-muted">
            {' '}
            · {operations(g.rows.length)}
            {g.names.length > 1 ? ` · ${g.names.length} nazwy` : ''} · {day(g.from)}
            {g.from !== g.to ? `–${day(g.to)}` : ''}
            {skipped > 0 ? ` · pominięte: ${skipped}` : ''}
          </span>
        </span>
        <span className={cx('num shrink-0 text-right', g.sum > 0 ? 'text-up' : 'text-fg-strong')}>{signedPln(g.sum)}</span>
      </div>
      <div className="mt-1 flex flex-wrap items-center gap-2 pl-12">
        <DecisionFields choice={choice} direction={g.direction} onChange={(c) => decideGroup(g.group, c)} own={fileAccount} sharesFrom={`g:${g.group}`} testId="import-group" />
        <Badge tone={rest || (rest === undefined && g.source === 'none' && !own && !themeDecided) ? 'warn' : 'default'} title={rest ? REST_TITLE : g.reason}>
          {badge}
        </Badge>
        {own && !g.byTitle && learnable(own, g.direction) && (
          <label className="flex items-center gap-1 text-[12px] text-muted" title={REMEMBER_NOTE}>
            <input type="checkbox" checked={remember} onChange={(e) => setRemember(g.group, e.currentTarget.checked)} data-testid="import-group-remember" />
            zapamiętaj
          </label>
        )}
        {own && (
          <button type="button" className="text-[12px] text-muted hover:text-fg-strong hover:underline" onClick={() => clearGroup(g.group)} data-testid="import-group-reset">
            cofnij do decyzji tematu
          </button>
        )}
        {!own && !themeDecided && g.source !== 'rule' && (
          <span className="truncate text-[12px] text-dim">
            {g.reason}
            {rest === 0 ? ' – całość spłaca dług' : ''}
          </span>
        )}
        {g.byTitle && <span className="text-[12px] text-dim">z tytułu przelewu – bez reguły</span>}
        <NewMember g={g} choice={choice} />
      </div>
      {own && proposing && <RuleProposal g={g} choice={own} />}
      {choice.kind === 'expense' && !choice.categoryId && g.hint && (
        <div className="mt-0.5 pl-12 text-[12px] text-dim">
          kategoria mBanku „{g.bankCategory}” →{' '}
          <button type="button" className="text-accent hover:underline" onClick={() => acceptGroupHint(g.group, { ...choice, categoryId: g.hint })} data-testid="import-group-hint">
            {cats.label(g.hint)}?
          </button>
        </div>
      )}
      {(open || partial) && (
        <div className="mt-1 flex flex-col pl-12" data-testid="import-group-rows">
          {shown.slice(0, limit).map((p) => (
            <ImportRowLine key={p.key} p={p} choice={choice} />
          ))}
          <ShowMore page={PAGE} shown={limit} total={shown.length} onMore={() => setLimit(limit + PAGE)} testId="import-rows-more" />
        </div>
      )}
    </div>
  )
})

/** A theme with more groups than this starts closed (W17: a year's first import – hundreds of brands of one theme). */
const BIG_THEME = 30

const ThemeRow = memo(function ThemeRow({ t, label, status, found, searching }: { t: ImportTheme; label: string; status: ThemeStatus; found: Map<string, NewRow[] | 'all'>; searching: boolean }) {
  useAmountsSwitch()
  const decided = useImport((s) => s.choices.themes[t.theme])
  const remember = useImport((s) => s.choices.rememberThemes[t.theme] ?? false)
  const accepted = useImport((s) => !!s.accepted.themes[t.theme])
  const fileAccount = useImport((s) => s.accountId)
  // Every group decided on its own (N78): their one decision, or „różne” – never the theme's empty proposal.
  const groupsDecided = useImport((s) => themeShows(t, s.choices))
  // Their one decision as the first group has it (a reference, nothing summed – T336): with „w tym za” of several brands
  // ('brands') the lines are each brand's – said here, a change here goes to each brand (`chooseThemeRow`).
  const common = useImport((s) => themeCommon(t, s.choices))
  const rest = useImport((s) => restOf(t.groups, s))
  // A keyword of a title (N79): about those payments – no rule of the brands, whatever „zapamiętaj” said.
  const byTitle = t.groups.every((g) => g.byTitle)
  const shown = t.groups.filter((g) => found.has(g.group))
  // The groups shown (in a search: the ones found) – the tick of the theme is theirs.
  const allChecked = useImport((s) => shown.every((g) => s.selected.groups[g.group]))
  const cats = useCategories()
  const [open, setOpen] = useState(status === 'todo' && t.groups.length <= BIG_THEME)
  const [limit, setLimit] = useState(PAGE)
  const expanded = open || searching
  const proposed = t.basis.kind === 'proposal' ? t.basis.choice : nothing(t.direction)
  const choice = decided ?? proposed
  return (
    <div className="border-b border-line/70 py-1.5 last:border-b-0" data-testid="import-theme" data-theme={t.theme} data-label={label} data-status={status}>
      <div className="flex items-center gap-2">
        <input
          type="checkbox"
          checked={allChecked}
          onChange={(e) => selectImport({ groups: shown.map((g) => g.group) }, e.currentTarget.checked)}
          aria-label={`Zaznacz temat ${label}`}
          data-testid="import-theme-select"
        />
        <button type="button" className="btn btn-ghost px-0.5" onClick={() => setOpen(!open)} aria-label={expanded ? 'Zwiń' : 'Pokaż marki'} data-testid="import-theme-toggle">
          {expanded ? <IconChevronDown size={12} /> : <IconChevronRight size={12} />}
        </button>
        <span className="min-w-0 flex-1 truncate">
          <span className="font-semibold text-fg-strong">{label}</span>
          <span className="text-muted">
            {' '}
            · {count(t.groups.length, 'marka', 'marki', 'marek')} · {operations(t.count)}
          </span>
        </span>
        <span className={cx('num shrink-0 text-right', t.sum > 0 ? 'text-up' : 'text-fg-strong')}>{signedPln(t.sum)}</span>
      </div>
      <div className="mt-1 flex flex-wrap items-center gap-2 pl-6">
        {groupsDecided === 'mixed' ? (
          <span className="text-[12px] text-muted" data-testid="import-theme-mixed">
            różne – patrz marki
          </span>
        ) : (
          <DecisionFields
            choice={common ?? choice}
            direction={t.direction}
            onChange={(c) => chooseThemeRow(t, c)}
            own={fileAccount}
            sharesFrom={themeSharesFrom(t, groupsDecided)}
            sharesInBrands={groupsDecided === 'brands'}
            testId="import-theme"
          />
        )}
        <Badge tone={status === 'todo' ? 'warn' : status === 'check' ? 'accent' : 'default'}>
          {rest
            ? restText(rest)
            : decided
              ? accepted
                ? t.basis.kind === 'hint'
                  ? 'podpowiedź mBanku'
                  : 'przyjęte'
                : 'Twoja decyzja'
              : groupsDecided === 'same' || groupsDecided === 'brands' || groupsDecided === 'mixed'
                ? 'Twoje decyzje marek'
                : THEME_SOURCE[rest === 0 ? 'builtin' : t.source]}
        </Badge>
        {decided && !byTitle && learnable(decided, t.direction) && (
          <label className="flex items-center gap-1 text-[12px] text-muted" title={REMEMBER_NOTE}>
            <input type="checkbox" checked={remember} onChange={(e) => setRememberTheme(t.theme, e.currentTarget.checked)} data-testid="import-theme-remember" />
            zapamiętaj
          </label>
        )}
        {byTitle && <span className="text-[12px] text-dim">z tytułu przelewu – bez reguły</span>}
        {!decided && t.basis.kind === 'hint' && t.direction === 'out' && (
          <span className="text-[12px] text-dim">
            podpowiedź mBanku →{' '}
            <button
              type="button"
              className="text-accent hover:underline"
              onClick={() => chooseTheme(t.theme, { ...nothing('out'), categoryId: t.basis.kind === 'hint' ? t.basis.categoryId : null }, false, true)}
              data-testid="import-theme-hint"
            >
              {cats.label(t.basis.categoryId)}?
            </button>
          </span>
        )}
      </div>
      {expanded && (
        <div className="mt-1 flex flex-col" data-testid="import-theme-groups">
          {shown.slice(0, limit).map((g) => (
            <GroupRow key={g.group} g={g} inherited={decided ?? g.proposed} themeDecided={!!decided} found={found.get(g.group)} />
          ))}
          <ShowMore page={PAGE} shown={limit} total={shown.length} onMore={() => setLimit(limit + PAGE)} testId="import-groups-more" />
        </div>
      )}
    </div>
  )
})

/**
 * The decisions a keyword rule can hold (as `KeywordRules` and the proposal of a word – N76): an expense, money in, an own
 * transfer, a member's purchase or money (D80). The search kept as a key for the next imports.
 */
function keywordKindOf(option: Option): { kind: TxKind; refundable?: boolean; household?: boolean; memberId?: string | null; counterAccountId?: string | null } | null {
  if (option === 'expense' || option === 'income' || option === 'transfer') return { kind: option }
  if (option.startsWith('transfer:')) return { kind: 'transfer', counterAccountId: option.slice('transfer:'.length) || null }
  if (option.startsWith('refundable:')) return { kind: 'expense', refundable: true, memberId: option.slice('refundable:'.length) || null }
  if (option.startsWith('household:')) {
    const [, memberId] = option.split(':')
    return { kind: 'income', household: true, memberId: memberId || null }
  }
  return null
}

function BulkBar({ groups }: { groups: readonly ImportGroup[] }) {
  const members = useMembers()
  const loans = useRecordList('loans')
  const accounts = useAccounts()
  const fileAccount = useImport((s) => s.accountId)
  const selected = useImport((s) => s.selected)
  const readOnly = useFolderLocked()
  const query = useImport((s) => s.query)
  const [option, setOption] = useState<Option>('expense')
  const [categoryId, setCategoryId] = useState<string | null>(null)
  const [share, setShare] = useState<Share | null>(null)
  const first = members.find((m) => !m.archived)
  const [asKeyword, setAsKeyword] = useState(false)
  const nGroups = groups.filter((g) => selected.groups[g.group]).length
  const mergeable = namesToMerge(groups, selected.groups)
  const rows = selectedRowKeys(groups, selected).length
  if (!nGroups && !rows) return null
  const keyword = keywordOfSearch(query)
  const keywordKind = keyword ? keywordKindOf(option) : null
  // The ticked the decision fits, by the direction of their money (N76, as `categorizeTicked` in Operacje): both = a
  // keyword of both directions (a purchase and its return).
  const tickedRows = groups.flatMap((g) => g.rows.filter((p) => selected.groups[g.group] || selected.rows[p.key]))
  const directions = new Set(tickedRows.map((p) => p.direction).filter((d) => fits(option, d)))
  // None of the ticked takes the decision: no keyword either (it would be one of both directions for nothing).
  const keywordDirection: 'in' | 'out' | null = directions.size === 1 ? [...directions][0]! : null
  // How many of the ticked a rule of the word decides (N82): a keyword is a word of the name or the title.
  const matches = keyword && keywordKind ? keywordMatcher(keyword) : null
  const caught = matches ? tickedRows.filter((p) => matches(p.target.name) || matches(p.target.title)).length : 0
  const apply = () => {
    const category = hasCategory(option) ? categoryId : null
    // The search as a key first: the file is planned again with it, the decisions of the ticked stay theirs.
    let note = ''
    if (asKeyword && keyword && keywordKind && !directions.size) note = ' Słowo kluczowe niezapisane – decyzja nie pasuje do zaznaczonych.'
    else if (asKeyword && keyword && keywordKind) {
      // Its own toast with „Cofnij” (review I2-7, T676): the word taken back, the decisions of the ticked stay.
      const err = addKeywordRule({ keyword, direction: keywordDirection, ...keywordKind, categoryId: keywordKind.kind === 'expense' ? category : null })
      if (err) note = ` Słowo kluczowe: ${err}`
    }
    setAsKeyword(false)
    const { applied, unfit, kept } = chooseSelected(groups, option, category, option === 'share' ? share : null)
    toast(bulkResultText(applied, unfit, kept) + note, unfit ? 'info' : 'success', kept ? 8000 : 5000)
  }
  return (
    <div className="sticky top-0 z-10 mb-1 flex flex-wrap items-center gap-2 rounded-lg border border-line-strong bg-tint px-2 py-1.5 text-[12px]" data-testid="import-bulk">
      <span className="text-fg-strong" data-testid="import-bulk-count">
        Zaznaczone: {nGroups ? `${count(nGroups, 'grupa', 'grupy', 'grup')}, ` : ''}
        {operations(rows)}
      </span>
      <select
        className="input w-[220px] py-0"
        value={option}
        onChange={(e) => {
          const next = e.currentTarget.value as Option
          setOption(next)
          if (next === 'share' && !share && first) setShare(startShare(first.id))
        }}
        aria-label="Decyzja dla zaznaczonych"
        data-testid="import-bulk-kind"
      >
        {bulkOptions(members, loans, accounts, fileAccount).map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      {hasCategory(option) && <CategorySelect className="min-w-[170px] py-0" value={categoryId} onChange={setCategoryId} data-testid="import-bulk-category" />}
      {option === 'share' && share && <ShareEditor share={share} total={null} members={members} onChange={setShare} modes={IMPORT_SHARE_MODES} testId="import-bulk-share" />}
      {keywordKind && (
        <label className="flex items-center gap-1 text-[12px] text-muted" title="Kolejne importy rozpoznają operacje z tym słowem w nazwie albo tytule same (słowo zaczynające się od niego)">
          <input type="checkbox" checked={asKeyword} onChange={(e) => setAsKeyword(e.currentTarget.checked)} data-testid="import-bulk-keyword" />
          zapamiętaj „{keyword}” jako słowo kluczowe
          <span className="text-dim" data-testid="import-bulk-keyword-caught">
            (obejmie {caught} z {tickedRows.length} zaznaczonych)
          </span>
        </label>
      )}
      <button
        type="button"
        className="btn btn-accent"
        // Percents of the people not summing to 100 % (D83): never applied as typed – the quick entry refuses them too; no
        // category – it would only wipe the proposals of the chains out (B37).
        disabled={(option === 'share' && (!share || !shareComplete(share, null))) || (hasCategory(option) && !categoryId)}
        title={hasCategory(option) && !categoryId ? 'Wybierz kategorię' : undefined}
        onClick={apply}
        data-testid="import-bulk-apply"
      >
        Ustaw
      </button>
      <button type="button" className="btn" onClick={() => toast(`Nie importuję: ${operations(skipSelected(groups, true))}.`, 'info', 3500)} data-testid="import-bulk-skip">
        Nie importuj
      </button>
      <button type="button" className="btn" onClick={() => skipSelected(groups, false)} data-testid="import-bulk-unskip">
        Importuj jednak
      </button>
      {mergeable && (
        <button
          type="button"
          className="btn"
          disabled={readOnly}
          title="Zaznaczone grupy to jeden sprzedawca albo jedna osoba pod różnymi nazwami: jedna grupa i jedna reguła, także w kolejnych importach"
          onClick={() => mergeSelectedNames(groups, selected.groups)}
          data-testid="import-bulk-merge"
        >
          Połącz nazwy ({mergeable.length})
        </button>
      )}
      <button type="button" className="btn btn-ghost" onClick={clearImportSelection} data-testid="import-bulk-clear">
        Odznacz
      </button>
    </div>
  )
}

function ThemesPanel() {
  const plan = useImport((s) => s.plan)
  const choices = useImport((s) => s.choices)
  const query = useImport((s) => s.query)
  const cats = useCategories()
  const members = useMembers()
  const containers = useRecordList('containers')
  const loans = useRecordList('loans')
  const groups = useImportGroups()
  const themes = useMemo(() => importThemes(groups), [groups])
  const search = useDeferredValue(query)
  // A group found by the category it gets on the screen (N82): its own decision, its theme's, else the proposal.
  const found = useMemo(
    () => searchGroups(groups, search, (g) => cats.label((choices.groups[g.group] ?? choices.themes[g.theme] ?? g.proposed).categoryId)),
    // The decisions only matter to a search (W17: a decision never searches again without one).
    [groups, search, cats, search.trim() ? choices : null]
  )
  const [closed, setClosed] = useState<Record<ThemeStatus, boolean>>({ todo: false, check: false, done: true })
  if (!plan) return null
  const containerName = (id: string) => containers.find((c) => c.id === id)?.name ?? 'stała opłata'
  const status = new Map(themes.map((t) => [t.theme, themeStatus(t, choices)]))
  const searching = !!search.trim()
  const visible = themes.filter((t) => t.groups.some((g) => found.has(g.group)))
  // In a search the bulk accepts take what is found only (N83) – as „Zaznacz znalezione”.
  const scope = searching ? visible : themes
  const sure = scope.filter((t) => acceptable(t, choices, status.get(t.theme)))
  const hints = hintable(scope, choices)
  const visibleGroups = visible.flatMap((t) => t.groups.filter((g) => found.get(g.group) === 'all').map((g) => g.group))
  const visibleRows = visible.flatMap((t) => t.groups.flatMap((g) => {
    const f = found.get(g.group)
    return Array.isArray(f) ? f.map((p) => p.key) : []
  }))
  const counts = { todo: 0, check: 0, done: 0 }
  for (const s of status.values()) counts[s]++
  return (
    <Panel
      title="Kategoryzacja"
      actions={
        <div className="flex gap-1.5">
          {sure.length > 0 && (
            <button
              className="btn"
              onClick={() => acceptSure(sure)}
              title="Sieci ze słownika, słowa kluczowe i rozpoznanie aplikacji jako Twoja decyzja – zapamiętane dla kolejnych importów (rozpoznane ze słowa w tytule przelewu – bez reguły)"
              data-testid="import-accept-sure"
            >
              Przyjmij pewne ({searching ? `znalezione: ${sure.length}` : sure.length})
            </button>
          )}
          {hints.length > 0 && (
            <button className="btn" onClick={() => acceptHints(hints)} title="Kategoria mBanku jako decyzja tego importu, bez zapamiętania – sprawdź, bywa nietrafiona (np. XTB jako „Ubezpieczenia”)" data-testid="import-accept-hints">
              Przyjmij podpowiedzi mBanku ({searching ? `znalezione: ${hints.length}` : hints.length})
            </button>
          )}
        </div>
      }
    >
      <p className="mb-1.5 text-[12px] text-muted" data-testid="import-themes-summary">
        {groups.length === 0
          ? 'Brak nowych operacji do kategoryzacji.'
          : `Nowe operacje: ${count(groups.length, 'grupa', 'grupy', 'grup')} w ${count(themes.length, 'temacie', 'tematach', 'tematach')} – do decyzji ${counts.todo}, do sprawdzenia ${counts.check}, gotowe ${counts.done}. Kategorie mBanku są tylko podpowiedzią.`}
      </p>
      {groups.length > 0 && (
        <p className="mb-1.5 text-[12px] text-dim" data-testid="import-themes-intro">
          {THEMES_INTRO} „zapamiętaj” – {REMEMBER_NOTE}
        </p>
      )}
      {groups.length > 0 && (
        <div className="mb-1.5 flex flex-wrap items-center gap-2">
          <div className="relative w-[260px]">
            <IconSearch size={13} className="absolute top-1/2 left-2 -translate-y-1/2 text-dim" />
            <input className="input pl-7" placeholder="Szukaj: nazwa, tytuł, kategoria, kwota…" value={query} onChange={(e) => setImportQuery(e.currentTarget.value)} data-testid="import-search" />
          </div>
          {searching && (
            <span className="text-[12px] text-muted" data-testid="import-search-count">
              znaleziono: {count(visibleGroups.length, 'grupa', 'grupy', 'grup')}
              {visibleRows.length ? ` + ${operations(visibleRows.length)}` : ''}
            </span>
          )}
          <button type="button" className="btn" onClick={() => selectImport({ groups: visibleGroups, rows: visibleRows }, true)} data-testid="import-select-visible">
            Zaznacz {searching ? 'znalezione' : 'wszystkie'}
          </button>
          {searching && (
            <button type="button" className="text-[12px] text-muted hover:text-fg-strong hover:underline" onClick={() => setImportQuery('')}>
              wyczyść
            </button>
          )}
        </div>
      )}
      <BulkBar groups={groups} />
      <div className="flex flex-col" data-testid="import-groups">
        {(['todo', 'check', 'done'] as const).map((st) => {
          const list = visible.filter((t) => status.get(t.theme) === st)
          if (!list.length) return null
          const isClosed = closed[st] && !searching
          return (
            <div key={st} className="mb-1" data-testid={`import-section-${st}`}>
              <button type="button" className="flex w-full items-center gap-1 border-b border-line py-1 text-left text-[12px] text-muted hover:text-fg-strong" onClick={() => setClosed({ ...closed, [st]: !closed[st] })} aria-expanded={!isClosed} data-testid={`import-section-${st}-toggle`}>
                {isClosed ? <IconChevronRight size={11} /> : <IconChevronDown size={11} />}
                {STATUS_LABEL[st]} · {list.length}
              </button>
              {!isClosed &&
                list.map((t) => <ThemeRow key={t.theme} t={t} label={themeLabel(t, (id) => cats.label(id), containerName, members, loans)} status={st} found={found} searching={searching} />)}
            </div>
          )
        })}
        {searching && visible.length === 0 && <div className="p-3 text-center text-[12px] text-dim">Nic nie pasuje do „{search}”.</div>}
      </div>
    </Panel>
  )
}

/** Potwierdzanie sald (spec): the bank's balance against the operations; a difference = a correction to explain. */
export function BalanceCheck() {
  const accounts = useAccounts()
  const fleet = useFleet()
  const [values, setValues] = useState<Record<string, number | null>>({})
  return (
    <Panel title="Potwierdzenie sald">
      <div className="flex flex-col gap-1.5 text-[12px]" data-testid="balance-check">
        <p className="text-[12px] text-muted">Wpisz saldo z aplikacji banku (raz w tygodniu). Różnica = korekta „rozbieżność salda” do wyjaśnienia w Operacjach.</p>
        {accounts
          .filter((a) => !a.archived)
          .map((a) => (
            <BalanceCheckRow key={a.id} account={a} balance={fleet?.accounts.find((x) => x.id === a.id)?.balance ?? 0} value={values[a.id] ?? null} onValue={(x) => setValues((vs) => ({ ...vs, [a.id]: x }))} />
          ))}
      </div>
    </Panel>
  )
}

/** One account's balance from the bank – a difference asks whether today's operations are written first (B83). */
function BalanceCheckRow({ account: a, balance, value: v, onValue }: { account: Account; balance: number; value: number | null; onValue: (v: number | null) => void }) {
  const check = useConfirmToday(a.id, a.name, () => onValue(null))
  return (
    <div className="flex flex-wrap items-center gap-2" data-testid="balance-row" data-name={a.name}>
      <span className="w-[110px] truncate text-fg-strong">{a.name}</span>
      <span className="w-[150px] text-muted">
        operacje: <span className="num text-fg">{plnText(balance)} zł</span>
      </span>
      <AmountField
        className="w-[120px]"
        value={v}
        allowNegative
        allowEmpty
        placeholder="w banku"
        onChange={(x) => {
          onValue(x)
          // The question was about the balance typed before.
          check.later()
        }}
        aria-label={`Saldo ${a.name} w banku`}
        data-testid="balance-input"
      />
      <button
        type="button"
        className="btn"
        disabled={v == null}
        onClick={() => v != null && check.confirm(v)}
        data-testid="balance-confirm"
      >
        Potwierdź
      </button>
      <ConfirmTodayAsk c={check} />
    </div>
  )
}

/** The new files of mBank found in the downloads (F14): opened with one click. */
function NewBankFiles() {
  const files = useNewBankFiles()
  const open = useImport((s) => s.fileRef)
  const busy = useImport((s) => s.busy)
  const watching = useMachine((s) => s.prefs.bankFiles)
  const list = files.filter((f) => f.id !== open)
  if (!watching || !list.length) return null
  return (
    <div className="flex flex-col gap-1 border-l-2 border-accent pl-2" data-testid="import-bank-files">
      <span className="label text-accent">Nowe pliki z mBanku</span>
      {list.map((f) => (
        <div key={f.id} className="flex flex-wrap items-center gap-2" data-testid="import-bank-file" data-name={f.name}>
          <span className="num min-w-0 truncate text-fg-strong">{f.name}</span>
          <span className="text-[12px] text-muted">
            {f.period ? `${filePeriodText(f)} · ` : ''}
            {countLabel(f.rows, 'operacja', 'operacje', 'operacji')} · {f.where}
          </span>
          <button type="button" className="btn btn-accent" disabled={busy} onClick={() => void openBankFile(f.id)} data-testid="import-bank-file-open">
            Importuj
          </button>
        </div>
      ))}
    </div>
  )
}

/** After the import (F14): the file holds the account's number and operations – to the Recycle Bin in one click. */
function TrashFile() {
  const ref = useImport((s) => s.fileRef)
  const name = useImport((s) => s.fileName)
  if (!ref) return null
  return (
    <div className="flex flex-wrap items-center gap-2 text-[12px] text-muted" data-testid="import-trash">
      <span>Plik „{name}” zawiera numer konta i operacje – po imporcie nie jest potrzebny.</span>
      <ConfirmButton
        className="btn"
        confirmLabel="Przenieś do Kosza"
        message={`„${name}” trafi do Kosza Windows – z aplikacji nie wrócisz go.`}
        onConfirm={() => void trashImportFile()}
        testId="import-trash-file"
      >
        Przenieś plik do Kosza
      </ConfirmButton>
    </div>
  )
}

function DonePanel() {
  const done = useImport((s) => s.done)
  const batch = useData((s) => (done?.batchId ? s.records.imports[done.batchId]?.record : undefined))
  const operationsMap = useData((s) => s.records.transactions)
  const operations = useRecordList('transactions')
  const drafts = useData((s) => s.drafts)
  const latest = useLatestImport()
  // What the import made or joined and is still an expense without a category (UX-39): from the operations as they are now (no drafts – T558).
  const rest = useMemo(() => (!done || !batch || batch.undoneAt ? null : categorizeRest([...batch.created, ...done.joined], operationsMap, operations, drafts)), [done, batch, operationsMap, operations, drafts])
  if (!done) return null
  return (
    <Panel title="Import zakończony">
      <div className="flex flex-col gap-1.5 text-[12px]" data-testid="import-done">
        <span>
          Nowe: <b className="num">{done.counts.created}</b> · połączone z wpisami: <b className="num">{done.counts.merged}</b> · rozliczone: <b className="num">{done.counts.settled}</b> · usunięte: <b className="num">{done.counts.removed}</b>
          {done.counts.sides > 0 ? ` · drugie strony przelewów: ${done.counts.sides}` : ''}
          {done.counts.skipped > 0 ? ` · pominięte (usunięte wcześniej): ${done.counts.skipped}` : ''}
          {done.counts.excluded > 0 ? ` · nie importowane (Twój wybór): ${done.counts.excluded}` : ''}
          {done.counts.moved > 0 ? ` · przeniesione z innego konta: ${done.counts.moved}` : ''}
          {done.counts.copies > 0 ? ` · usunięte kopie z innego konta: ${done.counts.copies}` : ''}
          {done.rules > 0 ? ` · nowe reguły: ${done.rules}` : ''}
        </span>
        {/* Nothing changed (N13, AF-63): no backup made. */}
        {done.backup && (
          <span className="num truncate text-[12px] text-dim" title={done.backup}>
            kopia przed importem: {done.backup}
          </span>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <button className="btn" onClick={() => navigate({ page: 'operations' })} data-testid="import-to-operations">
            Zobacz w Operacjach
          </button>
          {rest && (
            <button
              className="btn"
              title="Operacje bez kategorii od dnia najwcześniejszej z tego importu – także te spoza niego"
              onClick={() => {
                // From the earliest of them (the file's period) – the operations still without a category, one after another.
                showFilter({ period: { kind: 'range', from: rest.from, to: null }, ...noNarrowing(), marks: ['uncategorized'] })
                navigate({ page: 'operations' })
              }}
              data-testid="import-categorize-rest"
              data-count={rest.count}
            >
              Skategoryzuj pozostałe ({rest.count})
            </button>
          )}
          {/* F4: the whole file taken back at once (the latest import that stands). */}
          {batch && !batch.undoneAt && latest?.id === batch.id && <UndoImportButton batch={batch} />}
          {batch?.undoneAt && (
            <span className="text-[12px] text-muted" data-testid="import-undone">
              Import cofnięty.
            </span>
          )}
        </div>
        {batch && !batch.undoneAt && <TrashFile />}
      </div>
    </Panel>
  )
}

/** The bar at the bottom of the screen (UX-39): the import button and what comes in without a category stay in sight while the right column is worked on. */
function ImportBar() {
  const { plan, choices, busy } = useImport(useShallow((s) => ({ plan: s.plan, choices: s.choices, busy: s.busy })))
  // The history of the deleted not read (T674): the import waits – „Importuj” reads it once more, said beside it.
  const deletedUnread = useImport((s) => s.deletedUnread != null)
  const readOnly = useFolderLocked()
  const groups = useImportGroups()
  const counts = useMemo(() => (plan ? previewCounts(plan, choices) : null), [plan, choices])
  const left = useMemo(() => (plan ? uncategorizedIn(plan, choices, groups) : 0), [plan, choices, groups])
  if (!plan || !counts) return null
  // The first list of themes still to decide: opened if it is closed, the search cleared (it may hide them).
  const show = () => {
    setImportQuery('')
    setTimeout(() => {
      const toggle = document.querySelector<HTMLElement>('[data-testid="import-section-todo-toggle"]')
      if (toggle && toggle.getAttribute('aria-expanded') === 'false') toggle.click()
      // None to decide there: the joined entry the file gave no category (T995).
      const target =
        document.querySelector<HTMLElement>('[data-testid="import-section-todo"]') ??
        document.querySelector<HTMLElement>('[data-testid="import-merge-category"][data-missing]')?.closest<HTMLElement>('[data-testid="import-merge"]') ??
        document.querySelector<HTMLElement>('[data-testid="import-groups"]')
      target?.scrollIntoView({ block: 'start' })
    }, 0)
  }
  return (
    <div className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 border-t border-line bg-raised px-8 py-3 text-[13px]" data-testid="import-bar" data-undecided={left}>
      <button
        className="btn btn-accent justify-center"
        disabled={busy || readOnly}
        onClick={() => {
          // An import made while the start wizard runs stays when it is broken off (AP-25): the wizard says so.
          const before = useImport.getState().done?.batchId ?? null
          void runImport().then(() => noteImportTrace(before, useImport.getState().done?.batchId ?? null))
        }}
        // A file with nothing new is imported too (N13): the time of the import and what the file covers are saved.
        title={counts.nothing ? 'W pliku nie ma nic nowego – zapis zapamięta czas importu i okres pliku (podsumowanie dnia, Portfel XTB)' : undefined}
        data-testid="import-run"
      >
        {busy ? 'Importuję…' : readOnly ? 'Folder tylko do odczytu' : counts.nothing ? 'Zapisz import (bez zmian)' : `Importuj (${counts.total})`}
      </button>
      {deletedUnread && (
        <span className="text-warn" data-testid="import-bar-deleted-unread">
          import wstrzymany – historia usuniętych operacji nieodczytana (Podgląd)
        </span>
      )}
      <span className={left > 0 ? 'text-warn' : 'text-muted'} data-testid="import-bar-undecided">
        bez decyzji: <b className="num">{left}</b>
      </span>
      {left > 0 && (
        <>
          <span className="text-muted" data-testid="import-bar-warning">
            {left} {plural(left, 'operacja wejdzie', 'operacje wejdą', 'operacji wejdzie')} bez kategorii
          </span>
          <button type="button" className="text-accent hover:underline" onClick={show} data-testid="import-bar-show">
            Pokaż
          </button>
        </>
      )}
    </div>
  )
}

/**
 * The import stopped before anything was written (I1-3, D112 Q6): more than half of the file's rows look imported already
 * under other keys – the bank wrote them in other words. „Importuj mimo to” imports the file as it is; „Anuluj” leaves it
 * open (its rows may be left out). Asked of the plan shown only (`reimportAsk.plan`).
 */
function ReimportDialog() {
  const ask = useImport((s) => s.reimportAsk)
  const plan = useImport((s) => s.plan)
  const busy = useImport((s) => s.busy)
  const locked = useLockedReason()
  // By the plan's content (review R1 5): a re-plan of the same content makes a new object – the question stays.
  if (!ask || !reimportAskFits(ask, plan)) return null
  // Off while the import is written or the folder takes no changes – why said beside it (review R1 7, AP-15).
  const why = busy ? IMPORT_BUSY : locked
  const run = () => {
    // An import made while the start wizard runs stays when it is broken off (AP-25), as „Importuj”.
    const before = useImport.getState().done?.batchId ?? null
    void runImport({ anyway: true }).then(() => noteImportTrace(before, useImport.getState().done?.batchId ?? null))
  }
  return (
    <Modal
      title="Plik wygląda na już zaimportowany"
      width={520}
      onClose={cancelReimport}
      testId="import-reimport"
      footer={
        <>
          {why && (
            <span className="flex-1 text-[12px] text-dim" data-testid="import-reimport-why">
              {why}
            </span>
          )}
          <button type="button" className="btn" onClick={cancelReimport} data-testid="import-reimport-cancel">
            Anuluj
          </button>
          <button type="button" className="btn btn-accent" disabled={!!why} onClick={run} data-testid="import-reimport-run">
            Importuj mimo to
          </button>
        </>
      }
    >
      <div className="flex flex-col gap-1.5 text-[12px]" data-testid="import-reimport-text" data-suspect={ask.doubt.suspect} data-total={ask.doubt.total}>
        <p>{reimportQuestion(ask.doubt)}</p>
        <p className="text-dim">„Anuluj” zostawia plik otwarty – wiersze możesz wyłączyć z importu („Nie importuj”). Po imporcie „Cofnij import” cofa cały plik.</p>
      </div>
    </Modal>
  )
}

export function ImportPage() {
  const plan = useImport((s) => s.plan)
  // While the import is written (B93): no decision, account or file changes – what was chosen is what goes in.
  const busy = useImport((s) => s.busy)
  const rules = useData((s) => s.fi?.settings.import.rules)
  const aliases = useData((s) => s.fi?.settings.import.aliases)
  const members = useData((s) => s.fi?.settings.household.members)
  const ownNames = useData((s) => s.fi?.settings.import.ownNames)
  const categories = useData((s) => s.fi?.settings.categories)
  const containers = useData((s) => s.records.containers)
  const loans = useData((s) => s.records.loans)
  const transactions = useData((s) => s.records.transactions)
  const budgetAccounts = useData((s) => s.fi?.settings.accounts)
  // A keyword added, a rule deleted, names merged, a member added; the holder's names, a category, a container, a loan,
  // the operations (B38), the accounts (AP-33 – the cash account) – here, in the settings, on another computer: the open
  // file planned again.
  useEffect(() => replanIfChanged(planInputsNow()), [rules, aliases, members, ownNames, categories, containers, loans, transactions, budgetAccounts])
  // An image pasted on this page (Ctrl+V) is a screenshot, unless the focus is in a field (its own paste).
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const target = e.target instanceof HTMLElement ? e.target : null
      if (target?.closest('input, textarea, select, [contenteditable=""], [contenteditable="true"]')) return
      const image = imageOfPaste(e.clipboardData)
      if (!image) return
      e.preventDefault()
      void openScreenFile(image.name && image.name !== 'image.png' ? image : new File([image], 'Wklejony obraz.png', { type: image.type }))
    }
    document.addEventListener('paste', onPaste)
    return () => document.removeEventListener('paste', onPaste)
  }, [])
  const done = useImport((s) => s.done)
  const lastImport = useData((s) => s.fi?.settings.import.lastImport ?? null)
  const accounts = useAccounts()
  const last = Object.entries(lastImport ?? {})
    .map(([id, at]) => `${accounts.find((a) => a.id === id)?.name ?? '?'}: ${plDateTime(at)}`)
    .join(' · ')
  const wizard = useWizard((w) => w.active)
  return (
    <div className="flex h-full min-h-0 flex-col" data-testid="page-import">
      <div className="flex shrink-0 items-center gap-3 px-8 pb-4">
        <span className="text-[13px] text-muted">CSV z mBanku i innych banków</span>
        <span className="flex-1" />
        {last && <span className="text-[13px] text-dim">ostatni import – {last}</span>}
        {wizard && (
          <button className="btn btn-accent self-center" onClick={() => navigate({ page: 'wizard' })} data-testid="import-back-to-wizard">
            Wróć do kreatora
          </button>
        )}
      </div>
      <div className="min-h-0 flex-1 overflow-auto">
        <Columns id="main" tracks={['minmax(320px, 1fr)', 'minmax(420px, 2fr)']} className="grid min-h-full items-start">
          <fieldset disabled={busy} className="flex min-w-0 flex-col" data-testid="import-left">
            <FilePanel />
            <Summary />
            {plan && (
              <Panel title="Słowa kluczowe">
                <KeywordRules />
              </Panel>
            )}
            <DonePanel />
            {done?.statement && <BankTelemetry statement={done.statement} confirmed={done.confirmed} />}
            {!plan && <DuplicatesPanel />}
            {plan && <DuplicatesNote />}
            {(done || !plan) && <BalanceCheck />}
          </fieldset>
          <fieldset disabled={busy} className="flex min-w-0 flex-col" data-testid="import-right">
            <ScreenReview />
            <MatchesPanel />
            {plan && <SimilarPanel />}
            <ThemesPanel />
            {!plan && (
              <Panel title="Kategoryzacja">
                <div className="p-4 text-center text-[12px] text-dim">Wybierz plik CSV z banku albo zrzut ekranu – operacje pojawią się tu w tematach (kategoriach) i grupach marek.</div>
              </Panel>
            )}
          </fieldset>
        </Columns>
      </div>
      <ImportBar />
      <ReimportDialog />
    </div>
  )
}
