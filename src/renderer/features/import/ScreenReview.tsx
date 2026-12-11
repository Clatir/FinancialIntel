/**
 * „Sprawdź odczytane operacje” (D118 (2), 1.26.0, T797–T799): the rows read from a screenshot to check before they become
 * the import's preview – each with its date, name and amount to correct, a tick to take it, what to look at (a crossed-out
 * amount, a poorly read field, a lack); the account they go to. The store is `screen.ts`; „Wczytaj do podglądu” hands the
 * rows taken to the ordinary import session.
 */
import { memo, useState } from 'react'
import { AmountField, DateField } from '../../components/fields'
import { Modal } from '../../components/Modal'
import { Panel, TextField } from '../../components/ui'
import { countLabel } from '../../lib/format'
import { AccountSelect } from '../operations/pickers'
import { discardScreen, editScreenRow, screenCounts, screenProblems, screenToImport, SERVICE_TEXT, setScreenAccount, useScreen, type ReviewRow, type ScreenField } from './screen'
import { IMPORT_BUSY, useImport } from './state'

const operations = (n: number) => countLabel(n, 'operacja', 'operacje', 'operacji')

/** Why a row taken cannot go on, as the line under it says it. */
export const MISSING: Record<ScreenField, string> = { date: 'Brak daty – wpisz ją albo odznacz wiersz', name: 'Brak nazwy – wpisz ją albo odznacz wiersz', amount: 'Brak kwoty (nie może być 0) – wpisz ją albo odznacz wiersz' }
export const DOUBT: Record<NonNullable<ReviewRow['doubt']>, string> = { amount: 'Sprawdź kwotę', date: 'Sprawdź datę', name: 'Sprawdź nazwę' }

const Row = memo(function Row({ row, problem }: { row: ReviewRow; problem: ScreenField | null }) {
  const dim = row.cancelled && !row.take ? 'opacity-60' : undefined
  const notes: Array<{ key: string; text: string; tone: 'warn' | 'muted' | 'dim' }> = []
  if (row.cancelled) notes.push({ key: 'cancelled', text: 'Anulowana – kwota przekreślona', tone: 'muted' })
  if (row.doubt) notes.push({ key: 'doubt', text: DOUBT[row.doubt], tone: 'warn' })
  if (problem) notes.push({ key: 'missing', text: MISSING[problem], tone: 'warn' })
  if (row.category) notes.push({ key: 'category', text: `Kategoria w banku: ${row.category}`, tone: 'dim' })
  return (
    <div className="grid grid-cols-[auto_104px_minmax(0,1fr)_112px] items-center gap-x-2 gap-y-0.5 border-b border-line/60 py-1.5 last:border-b-0" data-testid="screen-row" data-take={row.take} data-cancelled={row.cancelled}>
      <input type="checkbox" checked={row.take} onChange={(e) => editScreenRow(row.id, { take: e.currentTarget.checked })} aria-label={`Bierz: ${row.name || 'operacja bez nazwy'}`} data-testid="screen-row-take" />
      <DateField allowEmpty className={dim} value={row.date} onChange={(date) => editScreenRow(row.id, { date })} aria-label="Data" data-testid="screen-row-date" />
      <TextField className={dim} value={row.name} onChange={(name) => editScreenRow(row.id, { name })} placeholder="Nazwa" aria-label="Nazwa" data-testid="screen-row-name" />
      <AmountField allowNegative allowEmpty className={dim} value={row.amount} onChange={(amount) => editScreenRow(row.id, { amount })} aria-label="Kwota (wydatek z minusem)" data-testid="screen-row-amount" />
      {(row.time || notes.length > 0) && (
        <div className="col-span-3 col-start-2 flex flex-wrap items-center gap-x-3 text-[12px]" data-testid="screen-row-notes">
          {row.time && (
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
    </div>
  )
})

/** The recognition running and its failure – in the file's panel, where the user looked to open the image. */
export function ScreenProgress() {
  const session = useScreen((s) => s.session)
  if (session.phase === 'reading') {
    const pct = Math.round(session.progress * 100)
    return (
      <div className="flex flex-col gap-1" role="status" data-testid="screen-progress" data-pct={pct}>
        <span className="text-[12px] text-muted">
          Rozpoznawanie tekstu na obrazie „{session.name}”… <span className="num">{pct} %</span>
        </span>
        <div className="h-1 w-full overflow-hidden rounded-sm bg-line">
          <div className="h-full bg-accent transition-[width] duration-150" style={{ width: `${pct}%` }} />
        </div>
      </div>
    )
  }
  if (session.phase === 'error')
    return (
      <div className="flex flex-wrap items-center gap-2 rounded-lg border border-down/50 px-2 py-1.5 text-down" data-testid="screen-error">
        <span className="min-w-0 flex-1">
          {session.name}: {session.message}
        </span>
        <button type="button" className="btn" onClick={discardScreen} data-testid="screen-error-close">
          Zamknij
        </button>
      </div>
    )
  return null
}

export function ScreenReview() {
  const session = useScreen((s) => s.session)
  const busy = useImport((s) => s.busy)
  // The image enlarged – of this review only (T815): the panel stays mounted, the next screenshot opens without it.
  const [zoomed, setZoomed] = useState<string | null>(null)
  if (session.phase !== 'review') return null
  const { rows, source, accountId, imageUrl } = session
  const zoom = zoomed === imageUrl
  const counts = screenCounts(rows)
  const problems = screenProblems(rows)
  const problemOf = new Map(problems.map((p) => [p.id, p.field]))
  const why = busy ? IMPORT_BUSY : problems.length ? 'Uzupełnij zaznaczone wiersze (data, nazwa, kwota) albo je odznacz.' : counts.taken === 0 && rows.length ? 'Zaznacz operacje, które chcesz wczytać.' : null
  const heading = [SERVICE_TEXT[source], [operations(counts.all), counts.cancelled ? countLabel(counts.cancelled, 'anulowana', 'anulowane', 'anulowanych') : ''].filter(Boolean).join(', ')].join(' · ')
  return (
    <Panel title="Sprawdź odczytane operacje" testId="screen-review">
      <div className="flex flex-col gap-3 text-[12px]">
        <div className="flex items-start gap-3">
          <button type="button" className="shrink-0 overflow-hidden rounded-lg border border-line-strong" onClick={() => setZoomed(imageUrl)} aria-label="Powiększ zrzut ekranu" data-testid="screen-thumb">
            <img src={imageUrl} alt="Zrzut ekranu do sprawdzenia" className="block h-20 w-24 object-cover object-top" />
          </button>
          <div className="flex min-w-0 flex-1 flex-col gap-1.5">
            <span className="text-[13px] text-fg-strong" data-testid="screen-summary">
              {heading}
            </span>
            <span className="truncate text-dim" title={session.name}>
              {session.name}
            </span>
            <label className="flex items-center gap-2 text-muted">
              Konto w budżecie
              <AccountSelect className="w-[180px]" value={accountId} onChange={(id) => id && setScreenAccount(id)} data-testid="screen-account" />
            </label>
          </div>
        </div>
        {rows.length === 0 ? (
          <p className="rounded-lg border border-line bg-tint px-2 py-2 text-muted" data-testid="screen-empty">
            Nie znaleziono operacji na tym obrazie. Zrzut powinien pokazywać listę operacji z datą i kwotą.
          </p>
        ) : (
          <div className="flex flex-col" data-testid="screen-rows">
            <div className="grid grid-cols-[auto_104px_minmax(0,1fr)_112px] gap-x-2 border-b border-line pb-1 text-dim">
              <span>Bierz</span>
              <span>Data</span>
              <span>Nazwa</span>
              <span className="text-right">Kwota</span>
            </div>
            {rows.map((r) => (
              <Row key={r.id} row={r} problem={problemOf.get(r.id) ?? null} />
            ))}
            <p className="pt-1.5 text-dim">Wydatek ma minus przed kwotą. Poprawki dotyczą tylko tej listy – po wczytaniu zobaczysz zwykły podgląd importu.</p>
          </div>
        )}
        <div className="flex flex-wrap items-center gap-2 border-t border-line pt-2">
          <button type="button" className="btn btn-accent" disabled={busy || counts.taken === 0 || problems.length > 0} onClick={() => void screenToImport()} data-testid="screen-to-import">
            Wczytaj do podglądu ({counts.taken})
          </button>
          <button type="button" className="btn" onClick={discardScreen} data-testid="screen-discard">
            Odrzuć
          </button>
          {why && (
            <span className="min-w-0 flex-1 text-warn" data-testid="screen-why">
              {why}
            </span>
          )}
        </div>
      </div>
      {zoom && (
        <Modal title={session.name} width={900} onClose={() => setZoomed(null)} testId="screen-zoom">
          <img src={imageUrl} alt="Zrzut ekranu" className="mx-auto block max-w-full" />
        </Modal>
      )}
    </Panel>
  )
}
