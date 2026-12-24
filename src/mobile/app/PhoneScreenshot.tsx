/**
 * „Dodaj ze zrzutu ekranu” (D118 (7), 1.26.0, Z4 – T800–T809): a screenshot of XTB's or a bank's list of operations chosen
 * from the phone's Photos or Files, its text recognized on the phone (nothing sent anywhere), the rows read to check as
 * cards (take, date, name, amount, what to look at), the account they go to; then „Dodaj N operacji” – the import's plan
 * shown first (what is new, what is in the budget already), written as an import (`addScreen`: the proposals taken, no
 * backup, „Cofnij”). The store is the computers' (`features/import/screen.ts`); the screen is the phone's own – the
 * computers' panel is a table of fields that does not fit 324 pt.
 */
import { memo, useEffect, useMemo, useState } from 'react'
import { AmountField, DateField } from '@renderer/components/fields'
import { Modal } from '@renderer/components/Modal'
import { TextField, cx } from '@renderer/components/ui'
import { countLabel, plural } from '@renderer/lib/format'
import { useTapGuard } from '@renderer/lib/useTapGuard'
import { cancelReimport, planInputsNow, reimportAskFits, replanIfChanged, useImport } from '@renderer/features/import/state'
import {
  addScreen,
  closeScreenAdded,
  discardScreen,
  discardScreenImport,
  editScreenRow,
  openScreenFile,
  planScreen,
  screenCounts,
  screenPreview,
  screenProblems,
  screenSig,
  SERVICE_TEXT,
  setScreenAccount,
  setScreenMaybe,
  useScreen,
  type ReviewRow,
  type ScreenAdded,
  type ScreenFate,
  type ScreenField
} from '@renderer/features/import/screen'
import { DOUBT, MISSING } from '@renderer/features/import/ScreenReview'
import { undoImport } from '@renderer/features/import/batches'
import { AccountSelect } from '@renderer/features/operations/pickers'
import { commitActiveField } from '@renderer/store/ui'
import { useData, useLockedReason } from '@renderer/store/data'
import { usePhone } from '../phone'
import { useImagePick } from './useImagePick'

const operations = (n: number) => countLabel(n, 'operacja', 'operacje', 'operacji')
/** „Dodaj 1 operację / 4 operacje / 5 operacji”. */
const toAdd = (n: number) => countLabel(n, 'operację', 'operacje', 'operacji')

/** The list planned again this long after its last change (a name typed letter by letter is planned once). */
const PLAN_AFTER_MS = 300

/** What a row taken becomes, said under it (a new one says nothing – the summary counts it). */
const FATE: Partial<Record<ScreenFate, string>> = {
  known: 'Już w budżecie',
  merged: 'Już w budżecie – wpis ręczny, uzupełni się danymi ze zrzutu',
  apart: 'Podobna operacja jest już w budżecie – ta wejdzie osobno (ewentualny duplikat scalisz w Powiadomieniach)',
  deleted: 'Usunięta wcześniej przez Ciebie – nie wróci',
  maybe: 'Może już jest w budżecie – ten sam dzień, nazwa i kwota z wcześniej dodanego zrzutu; nie zostanie dodana',
  maybeAdded: 'Może już jest w budżecie – dodasz ją jako nową',
  maybeMerged: 'Może już jest w budżecie – połączy się z Twoim wpisem ręcznym i uzupełni go danymi ze zrzutu'
}

/** The note of the earlier list in sight, wherever the list was scrolled to. */
export function showEarlier(): void {
  requestAnimationFrame(() => document.querySelector('[data-testid="phone-screenshot-earlier"]')?.scrollIntoView({ block: 'nearest' }))
}

/** Where the phone opens a screen of the budget (the shell's `goPage` – given, not imported: the shell imports this screen). */
export type OpenPage = (page: 'inbox' | 'operations') => void

/**
 * `earlier` – „Ze zrzutu ekranu” of the quick entry met this list, not added yet (T3): said over it, until the list is added or
 * discarded (`onEarlierDone` – the next image's list is not „the earlier one”).
 */
export function PhoneScreenshot({ onOpen, earlier = false, onEarlierDone }: { onOpen: OpenPage; earlier?: boolean; onEarlierDone?: () => void }) {
  const phase = useScreen((s) => s.session.phase)
  const added = useScreen((s) => s.added)
  useEffect(() => {
    if (earlier && phase !== 'review') onEarlierDone?.()
  }, [earlier, phase, onEarlierDone])
  return (
    <div className={cx('flex min-w-0 flex-col gap-3', phase !== 'review' && 'pb-4')} data-testid="phone-screenshot" data-phase={phase}>
      {added && <AddedNote added={added} onOpen={onOpen} />}
      {earlier && phase === 'review' && (
        <p className="mx-4 scroll-mt-3 rounded-lg border border-line bg-tint px-3 py-2 text-[14px] leading-snug text-fg" role="status" data-testid="phone-screenshot-earlier">
          Ta lista z poprzedniego zrzutu nie jest jeszcze dodana. Dodaj ją albo odrzuć – potem wybierzesz nowy zrzut.
        </p>
      )}
      {phase === 'review' ? <Review /> : <Pick />}
    </div>
  )
}

/** The choice of an image (Photos or Files on iOS), the recognition's progress, its failure. */
function Pick() {
  const session = useScreen((s) => s.session)
  const busy = useImport((s) => s.busy)
  const reading = session.phase === 'reading'
  const shot = useImagePick((f) => void openScreenFile(f), 'phone-screenshot-input')
  return (
    <div className="mx-4 flex min-w-0 flex-col gap-3 rounded-lg border border-line bg-panel p-4" data-testid="phone-screenshot-pick">
      <p className="text-[14px] leading-snug text-fg">Zrób zrzut ekranu listy operacji w aplikacji XTB albo banku i wybierz go tutaj. Telefon odczyta daty, nazwy i kwoty – przed dodaniem sprawdzisz je na liście.</p>
      <p className="text-[13px] leading-snug text-muted">Tekst rozpoznaje sam telefon – obraz nigdzie nie jest wysyłany.</p>
      <button type="button" className="btn btn-accent h-[44px] justify-center text-[15px]" disabled={reading || busy || shot.picking} onClick={shot.pick} data-testid="phone-screenshot-choose">
        Wybierz zrzut ekranu
      </button>
      {shot.field}
      {session.phase === 'reading' && <Progress name={session.name} progress={session.progress} />}
      {session.phase === 'error' && <ReadError name={session.name} message={session.message} />}
    </div>
  )
}

function Progress({ name, progress }: { name: string; progress: number }) {
  const pct = Math.round(progress * 100)
  return (
    <div className="flex min-w-0 flex-col gap-1.5" role="status" data-testid="screen-progress" data-pct={pct}>
      <span className="min-w-0 text-[13px] text-muted">
        Rozpoznawanie tekstu na obrazie „{name}”… <span className="num">{pct} %</span>
      </span>
      <div className="h-1.5 w-full overflow-hidden rounded-sm bg-line">
        <div className="h-full bg-accent transition-[width] duration-150" style={{ width: `${pct}%` }} />
      </div>
    </div>
  )
}

/** An image the phone cannot decode – a photo in HEIC most likely (iOS gives a screenshot as PNG). */
const HEIC = /\.(heic|heif)$/i

function ReadError({ name, message }: { name: string; message: string }) {
  return (
    <div className="flex min-w-0 items-start gap-1 rounded-lg border border-down/50 py-1 pl-3 text-[13px] text-down" role="alert" data-testid="screen-error">
      <span className="min-w-0 flex-1 py-2 leading-snug">
        {name}: {message}
        {HEIC.test(name) && ' Zdjęcie w formacie HEIC – zrób zrzut ekranu (iPhone zapisuje go jako PNG) albo wybierz zdjęcie w JPG.'}
      </span>
      <button type="button" className="h-[44px] w-[44px] shrink-0 text-[20px] leading-none text-muted" onClick={discardScreen} aria-label="Zamknij" data-testid="screen-error-close">
        ×
      </button>
    </div>
  )
}

/** What the last „Dodaj” wrote: its account, where to describe what came without a category, its „Cofnij”. */
function AddedNote({ added, onOpen }: { added: ScreenAdded; onOpen: OpenPage }) {
  const exists = useData((s) => !!added.batchId && !!s.records.imports[added.batchId])
  const undone = useData((s) => !!added.batchId && !!s.records.imports[added.batchId]?.record.undoneAt)
  // The reports wait for the budget's start (the wizard on a computer): before it, the operations without a category are in Operacje only.
  const started = useData((s) => !!s.fi?.settings.budget.start)
  const once = useTapGuard()
  const n = added.uncategorized
  return (
    <div className="mx-4 flex min-w-0 items-start gap-1 rounded-lg border border-accent/50 bg-panel py-1 pl-3" role="status" data-testid="phone-screenshot-added" data-undone={undone || undefined}>
      <div className="flex min-w-0 flex-1 flex-col gap-2 py-2 text-[14px] leading-snug">
        <span className="text-fg-strong" data-testid="phone-screenshot-added-text">
          {undone ? 'Dodanie cofnięte – operacje ze zrzutu usunięte.' : `Dodano ${toAdd(added.created)}${added.accountName ? ` z konta ${added.accountName}` : ''}.`}
        </span>
        {!undone && added.partial && (
          // The folder refused a part after the operations (T812): they are in, the rest is said.
          <span className="text-warn" data-testid="phone-screenshot-added-partial">
            Zapis niepełny – folder przestał przyjmować zmiany: nie zapisano {added.partial}.{added.batchId ? '' : ' „Cofnij” niedostępne – usuń operacje w Operacjach, jeśli trzeba.'}
          </span>
        )}
        {!undone && n > 0 && (
          <span className="text-muted" data-testid="phone-screenshot-added-hint">
            {n} {plural(n, 'wydatek', 'wydatki', 'wydatków')} bez kategorii – {started ? `${n === 1 ? 'opiszesz go' : 'opiszesz je'} w Powiadomieniach („Bez kategorii”).` : `${n === 1 ? 'opiszesz go' : 'opiszesz je'} w Operacjach (dotknij operacji i wybierz kategorię).`}
          </span>
        )}
        {!undone && (
          <div className="flex flex-wrap gap-2">
            {n > 0 && (
              <button type="button" className="btn h-[44px] px-4 text-[14px]" onClick={() => onOpen(started ? 'inbox' : 'operations')} data-testid="phone-screenshot-added-open">
                {started ? 'Powiadomienia' : 'Operacje'}
              </button>
            )}
            {exists && (
              <button type="button" className="btn h-[44px] px-4 text-[14px]" onClick={() => once(() => undoImport(added.batchId!))} data-testid="phone-screenshot-undo">
                Cofnij
              </button>
            )}
          </div>
        )}
      </div>
      <button type="button" className="h-[44px] w-[44px] shrink-0 text-[20px] leading-none text-muted" onClick={closeScreenAdded} aria-label="Zamknij" data-testid="phone-screenshot-added-close">
        ×
      </button>
    </div>
  )
}

/**
 * The phone's copy may lack what a computer wrote lately (no sync gone through since the app came to the front, or the
 * sync failing): „Już w budżecie” is of this copy – said, not refused (adding works offline, D118 (1)).
 */
function useStaleCopy(): boolean {
  const frontAt = usePhone((s) => s.frontAt)
  const pulledAt = usePhone((s) => s.pulledAt)
  const state = usePhone((s) => s.sync.state)
  return pulledAt == null || pulledAt < frontAt || state === 'offline' || state === 'error' || state === 'auth'
}

/** The rows read to check, the account, the summary of the import's plan and „Dodaj N operacji”. */
function Review() {
  const session = useScreen((s) => s.session)
  const planned = useScreen((s) => s.planned)
  const file = useImport((s) => s.file)
  const plan = useImport((s) => s.plan)
  const choices = useImport((s) => s.choices)
  const busy = useImport((s) => s.busy)
  const loading = useImport((s) => s.loading != null)
  const fileError = useImport((s) => s.error)
  const deletedUnread = useImport((s) => s.deletedUnread)
  const ask = useImport((s) => s.reimportAsk)
  const locked = useLockedReason()
  const stale = useStaleCopy()
  const once = useTapGuard()
  const [zoom, setZoom] = useState(false)
  const sig = screenSig(session)
  const fresh = !!sig && planned?.sig === sig && file === planned.file && !!plan
  const view = useMemo(() => (fresh ? screenPreview(session, plan, choices) : null), [fresh, session, plan, choices])
  const asking = fresh && reimportAskFits(ask, plan)

  // The list planned against the budget whenever it changes (a row ticked, edited, another account): the summary is of it.
  useEffect(() => {
    if (!sig || fresh) return
    const t = setTimeout(() => void planScreen(), PLAN_AFTER_MS)
    return () => clearTimeout(t)
  }, [sig, fresh])
  // The budget changed meanwhile (a sync, a change here): planned again – as the computer's Import does.
  const imp = useData((s) => s.fi?.settings.import)
  const members = useData((s) => s.fi?.settings.household.members)
  const categories = useData((s) => s.fi?.settings.categories)
  const accounts = useData((s) => s.fi?.settings.accounts)
  const containers = useData((s) => s.records.containers)
  const loans = useData((s) => s.records.loans)
  const transactions = useData((s) => s.records.transactions)
  useEffect(() => {
    if (fresh) replanIfChanged(planInputsNow())
  }, [fresh, imp, members, categories, accounts, containers, loans, transactions])

  if (session.phase !== 'review') return null
  const { rows, source, accountId, imageUrl } = session
  const counts = screenCounts(rows)
  const problems = screenProblems(rows)
  const problemOf = new Map(problems.map((p) => [p.id, p.field]))
  const heading = [SERVICE_TEXT[source], [operations(counts.all), counts.cancelled ? countLabel(counts.cancelled, 'anulowana', 'anulowane', 'anulowanych') : ''].filter(Boolean).join(', ')].join(' · ')
  const why = busy
    ? null
    : locked
      ? locked
      : problems.length
        ? 'Uzupełnij zaznaczone wiersze (data, nazwa, kwota) albo je odznacz.'
        : counts.taken === 0
          ? rows.length
            ? 'Zaznacz operacje, które chcesz dodać.'
            : null
          : deletedUnread && fresh
            ? `Nie udało się odczytać historii usuniętych operacji (${deletedUnread}) – dodanie wstrzymane, żeby usunięte przez Ciebie nie wróciły.`
            : view && view.created + view.joined === 0
              ? view.maybe > 0
                ? 'Zaznaczone operacje są już w budżecie albo mogą w nim być – przy nowych zaznacz „To inna operacja – dodaj”.'
                : 'Wszystkie zaznaczone operacje są już w budżecie – nie ma czego dodać.'
              : null
  const canAdd = !busy && !locked && !!view && view.created + view.joined > 0 && !problems.length && !asking && !(deletedUnread && fresh)
  const add = () => {
    // A field being typed in first (its row changes the list – the summary of the new one is shown, then „Dodaj” again).
    commitActiveField()
    void addScreen()
  }
  return (
    <>
      <div className="mx-4 flex min-w-0 gap-3 rounded-lg border border-line bg-panel p-3" data-testid="screen-review">
        <button type="button" className="shrink-0 self-start overflow-hidden rounded-lg border border-line-strong" onClick={() => setZoom(true)} aria-label="Powiększ zrzut ekranu" data-testid="screen-thumb">
          <img src={imageUrl} alt="Zrzut ekranu do sprawdzenia" className="block h-[88px] w-[64px] object-cover object-top" />
        </button>
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <span className="text-[14px] text-fg-strong" data-testid="screen-summary">
            {heading}
          </span>
          <label className="flex min-w-0 flex-col gap-1 text-[13px] text-muted">
            Konto w budżecie
            <AccountSelect className="w-full min-w-0" value={accountId} onChange={(id) => id && setScreenAccount(id)} data-testid="screen-account" />
          </label>
        </div>
      </div>
      {rows.length === 0 ? (
        <p className="mx-4 rounded-lg border border-line bg-tint px-3 py-3 text-[14px] leading-snug text-muted" data-testid="screen-empty">
          Nie znaleziono operacji na tym obrazie. Zrzut powinien pokazywać listę operacji z datą i kwotą.
        </p>
      ) : (
        <fieldset disabled={busy} className="mx-4 flex min-w-0 flex-col rounded-lg border border-line bg-panel px-3" data-testid="screen-rows">
          {rows.map((r) => (
            <PhoneRow key={r.id} row={r} problem={problemOf.get(r.id) ?? null} fate={view?.fate[r.id] ?? null} />
          ))}
        </fieldset>
      )}
      {rows.length > 0 && <p className="px-4 text-[13px] leading-snug text-muted">Wydatek ma minus przed kwotą. Poprawki dotyczą tylko tej listy.</p>}
      <button type="button" className="btn mx-4 h-[44px] justify-center text-[14px]" disabled={busy} onClick={discardScreenImport} data-testid="screen-discard">
        Odrzuć
      </button>
      {/* At the screen's bottom whatever the list's length (T3), with the keyboard up at the list's end (`phone.css`). The bar grows
          upwards: the button stays under the finger, what is asked or said stands over it. */}
      <div className="phone-pinned flex min-w-0 flex-col gap-2 border-t border-line bg-bg px-4 py-2" data-testid="phone-screenshot-plan">
        {asking && ask && <ReimportAsk suspect={ask.doubt.suspect} total={ask.doubt.total} />}
        {counts.taken > 0 && !problems.length && (
          <p className="text-[14px] text-fg" role="status" data-testid="phone-screenshot-summary" data-created={view?.created} data-known={view?.known} data-maybe={view?.maybe}>
            {view ? (
              <>
                Nowe: <span className="num">{view.created}</span> · już w budżecie: <span className="num">{view.known + view.merged}</span>
                {view.maybe > 0 && <span className="text-warn"> · do sprawdzenia: {view.maybe}</span>}
                {view.uncategorized > 0 && <span className="text-muted"> · bez kategorii: {view.uncategorized}</span>}
              </>
            ) : loading || !fileError ? (
              'Sprawdzanie z budżetem…'
            ) : (
              <span className="text-down">{fileError}</span>
            )}
          </p>
        )}
        {stale && counts.taken > 0 && (
          <p className="text-[13px] leading-snug text-warn" data-testid="phone-screenshot-stale">
            Telefon nie ma świeżej kopii budżetu z OneDrive – „już w budżecie” sprawdza kopię z ostatniej synchronizacji.
          </p>
        )}
        {why && (
          <span className="min-w-0 text-[13px] leading-snug text-warn" data-testid="phone-screenshot-why">
            {why}
          </span>
        )}
        <button type="button" className="btn btn-accent h-[48px] justify-center text-[15px]" disabled={!canAdd} onClick={() => once(add)} data-testid="phone-screenshot-add">
          {busy ? 'Dodawanie…' : view && view.created + view.joined > 0 ? `Dodaj ${toAdd(view.created + view.joined)}` : 'Dodaj'}
        </button>
      </div>
      {zoom && (
        <Modal title={session.name} width={900} onClose={() => setZoom(false)} testId="screen-zoom">
          <img src={imageUrl} alt="Zrzut ekranu" className="mx-auto block max-w-full" />
        </Modal>
      )}
    </>
  )
}

/**
 * Most rows look added already under other names (the same day and amount on the account – I1-3): asked over „Dodaj”, which
 * stays where it was (off) – nothing comes under the finger.
 */
function ReimportAsk({ suspect, total }: { suspect: number; total: number }) {
  const busy = useImport((s) => s.busy)
  const once = useTapGuard()
  return (
    <div className="flex min-w-0 flex-col gap-2 rounded-lg border border-warn/50 bg-panel p-3 text-[14px] leading-snug" role="alert" data-testid="phone-screenshot-reimport">
      <span>
        {suspect} z {total} operacji {plural(suspect, 'wygląda na już dodaną', 'wyglądają na już dodane', 'wygląda na już dodane')} (ta sama data i kwota na tym koncie, inna nazwa). Dodać mimo to?
      </span>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn btn-accent h-[44px] px-4 text-[14px]" disabled={busy} onClick={() => once(() => addScreen({ anyway: true }))} data-testid="phone-screenshot-reimport-run">
          Dodaj mimo to
        </button>
        <button type="button" className="btn h-[44px] px-4 text-[14px]" onClick={cancelReimport} data-testid="phone-screenshot-reimport-cancel">
          Anuluj
        </button>
      </div>
    </div>
  )
}

/**
 * A row read as a card: take, the name over the date and the amount, then what to look at. Maybe in the budget already
 * (T810): left out until „To inna operacja – dodaj” is ticked – kept by the row (T819, `setScreenMaybe`).
 */
const PhoneRow = memo(function PhoneRow({ row, problem, fate }: { row: ReviewRow; problem: ScreenField | null; fate: ScreenFate | null }) {
  const dim = row.cancelled && !row.take ? 'opacity-60' : undefined
  const notes: Array<{ key: string; text: string; tone: 'warn' | 'muted' | 'dim' }> = []
  if (row.cancelled) notes.push({ key: 'cancelled', text: 'Anulowana – kwota przekreślona', tone: 'muted' })
  if (row.doubt) notes.push({ key: 'doubt', text: DOUBT[row.doubt], tone: 'warn' })
  if (problem) notes.push({ key: 'missing', text: MISSING[problem], tone: 'warn' })
  if (row.take && fate && FATE[fate]) notes.push({ key: 'fate', text: FATE[fate]!, tone: fate === 'apart' || fate === 'maybe' ? 'warn' : 'muted' })
  if (row.category) notes.push({ key: 'category', text: `Kategoria w banku: ${row.category}`, tone: 'dim' })
  return (
    <div className="flex min-w-0 gap-2 border-b border-line/60 py-2.5 last:border-b-0" data-testid="screen-row" data-take={row.take} data-cancelled={row.cancelled} data-fate={fate ?? undefined}>
      <label className="flex h-[44px] w-[44px] shrink-0 items-center justify-center">
        <input type="checkbox" checked={row.take} onChange={(e) => editScreenRow(row.id, { take: e.currentTarget.checked })} aria-label={`Bierz: ${row.name || 'operacja bez nazwy'}`} data-testid="screen-row-take" />
      </label>
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <TextField className={cx('w-full min-w-0', dim)} value={row.name} onChange={(name) => editScreenRow(row.id, { name })} placeholder="Nazwa" aria-label="Nazwa" data-testid="screen-row-name" />
        {/* Bigger text on a small phone: the amount under the day, never out of the card. */}
        <div className="flex min-w-0 flex-wrap gap-2">
          <DateField allowEmpty className={cx('w-0 min-w-0 flex-1', dim)} value={row.date} onChange={(date) => editScreenRow(row.id, { date })} aria-label="Data" data-testid="screen-row-date" />
          <AmountField allowNegative allowEmpty className={cx('w-0 min-w-0 flex-1 text-right', dim)} value={row.amount} onChange={(amount) => editScreenRow(row.id, { amount })} aria-label="Kwota (wydatek z minusem)" data-testid="screen-row-amount" />
        </div>
        {(row.time || notes.length > 0) && (
          <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-0.5 text-[13px] leading-snug" data-testid="screen-row-notes">
            {row.time && (
              // A tap says why (`PhoneTip`): the hours are not saved, as of a bank's file (D118 (4)).
              <span className="num text-dim" title="Godzina z obrazu – nie jest zapisywana">
                godz. {row.time}
              </span>
            )}
            {notes.map((n) => (
              <span key={n.key} className={n.tone === 'warn' ? 'text-warn' : n.tone === 'muted' ? 'text-muted' : 'text-dim'} data-testid={`screen-row-${n.key}`}>
                {n.text}
              </span>
            ))}
          </div>
        )}
        {row.take && (fate === 'maybe' || fate === 'maybeAdded' || fate === 'maybeMerged') && (
          <label className="flex min-h-[44px] min-w-0 items-center gap-2 text-[14px] text-fg" data-testid="screen-row-maybe">
            <input type="checkbox" checked={fate !== 'maybe'} onChange={(e) => setScreenMaybe(row.id, e.currentTarget.checked)} data-testid="screen-row-maybe-add" />
            To inna operacja – dodaj
          </label>
        )}
      </div>
    </div>
  )
})
