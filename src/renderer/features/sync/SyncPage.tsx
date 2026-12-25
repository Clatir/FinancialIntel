// adapted from ICTTJ src/renderer/features/sync/SyncPage.tsx @ 84a8339
import { useEffect, useMemo, useState } from 'react'
import { useSelection, type Selection } from '../../lib/selection'
import type { ConflictEntry, HistoryEntry, HistoryKind, Problem } from '@shared/api'
import { COLLECTIONS, type Collection } from '@shared/paths'
import { CONFLICT_CHANGED_TEXT, changedSince, conflictSubject, copyDiscardable, copyKeptText, copyWithoutOriginal, keepOriginalRefusal, newerSide, newestOnShown, seenFor } from '@shared/conflicts'
import { chooser, deepEqual, fieldLabel, formatValue, isOrderChange, merge3, pathKey, readableDiff, valueAt, type MergeConflict, type Side } from '@shared/merge'
import { plnText, signedPln } from '../../components/fields'
import { plDateTime } from '../../lib/format'
import { deletedSearchText, recordTitle } from '../../lib/recordTitle'
import { ChangeList, HistoryButton, useDictNames } from '../history/HistoryDialog'
import { restoreVersion } from '../history/actions'
import { api, errorMessage, isConflictBinError } from '../../lib/api'
import { saveFirst, useData, useFolderLocked } from '../../store/data'
import { useMachine } from '../../store/machine'
import { navigate, toast } from '../../store/ui'
import { IconFolder, IconSync, IconTrash } from '../../components/icons'
import { ConfirmButton } from '../../components/ConfirmButton'
import { useFocusRecord } from '../../components/focus'
import { Badge, Panel, cx } from '../../components/ui'
import { unsavedOriginal } from './acceptNewer'
import { ChangeLogPanel } from './ChangeLog'
import { rescanWithToast } from './rescan'

const KIND_LABEL: Record<string, string> = {
  transactions: 'Operacja',
  containers: 'Stała opłata',
  goals: 'Cel',
  months: 'Plan miesiąca',
  dockings: 'Podział wpływu',
  loans: 'Pożyczka',
  balances: 'Saldo',
  // The game's months (an earlier version's – B3, T734): kept in the folder, nothing writes them now.
  game: 'Gra (wyłączona)',
  imports: 'Import z banku',
  scheduled: 'Pozycja planowana',
  fi: 'Ustawienia (fi.json)'
}
const PROBLEM_LABEL: Record<string, string> = {
  corrupt: 'uszkodzony',
  invalid: 'zła struktura',
  'too-new': 'nowszy format',
  'unknown-file': 'nieznany plik'
}

/** A file OneDrive still brings or another program holds is „zablokowany”, not damaged (AP-23). */
export const problemLabel = (p: Pick<Problem, 'kind' | 'unreadable'>): string => (p.unreadable ? 'zablokowany' : (PROBLEM_LABEL[p.kind] ?? p.kind))

const clock = (iso: string) => new Date(iso).toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' })

/**
 * The base of a conflict's merge (N17): the newest version in the history saved before either side's change (its
 * `updatedAt` not later than both); none = every difference is a question.
 */
async function mergeBase(c: ConflictEntry): Promise<unknown> {
  const id = (c.canonical.record as { id?: string } | null)?.id
  const limit = [c.canonical.updatedAt, c.copy.updatedAt]
  if (!id || limit.some((t) => !t)) return undefined
  const until = limit.sort()[0]!
  try {
    const entry = (await api.historyList(c.kind as HistoryKind, id)).filter((e) => e.updatedAt && e.updatedAt <= until).sort((a, b) => b.updatedAt!.localeCompare(a.updatedAt!))[0]
    return entry ? await api.historyRead(c.kind as HistoryKind, id, entry.file) : undefined
  } catch {
    return undefined
  }
}

const zl = (g: number) => `${plnText(g)} zł`
const shownValue = (path: readonly string[], v: unknown, names: ReadonlyMap<string, string>) => formatValue(v, 80, { path: [...path], names, amount: zl, foreign: (h) => plnText(h) })
/** The record's own id is never a choice (AP-27): the merged version keeps the original's, at its path. */
const isIdField = (f: MergeConflict) => f.path.length === 1 && f.path[0] === 'id'

/**
 * „Wersje mają tę samą treść.” in „Scal…” only when the card's list of differences is empty too: a merge without a base offers no
 * choice of a list's order (it takes the copy's), so the same ids in another order – a difference the card lists – leave no field to
 * choose, yet the versions are not the same.
 */
export const mergeIsClean = (fields: readonly MergeConflict[], canonical: unknown, copy: unknown): boolean => fields.length === 0 && readableDiff(canonical, copy).length === 0

/**
 * „Scal…” without a base and a list in another order (D148): no field to choose, the merged version takes the copy's
 * order (`merge3`) – said, with the way to keep the original's; null – no list's order differs.
 */
export function mergeOrderNote(canonical: unknown, copy: unknown, names?: ReadonlyMap<string, string>): string | null {
  const lists = readableDiff(canonical, copy)
    .filter(isOrderChange)
    .map((c) => fieldLabel(c.path, names))
  if (!lists.length) return null
  return `Kolejność pozycji (${lists.join(', ')}) – scalona wersja weźmie ją z kopii; kolejność oryginału zachowasz przyciskiem „Zachowaj tę wersję”.`
}
const CHANGED_WHO = {
  copy: 'Kopia zmieniła się w trakcie scalania (np. OneDrive przyniósł nowszą)',
  canonical: 'Oryginał zmienił się w trakcie scalania',
  both: 'Obie wersje zmieniły się w trakcie scalania'
} as const
const changedText = (side: keyof typeof CHANGED_WHO) => `${CHANGED_WHO[side]} – wybory dotyczą poprzedniej treści, więc „Zapisz scalone” nic nie zapisze. Kliknij „Scal od nowa”, żeby wybrać na nowej.`

/**
 * „Scal” (N17): the two versions joined field by field – every field that differs is a choice, never taken silently: a
 * version of the history found as the base may be one side's own earlier edit, not what both started from. The base
 * only proposes the side that changed the field; changed on both (or no base) – the newer side.
 */
function ConflictMerge({ c, onClose, busy, setBusy }: { c: ConflictEntry; onClose: () => void; busy: boolean; setBusy: (b: boolean) => void }) {
  const [state, setState] = useState<{ fields: MergeConflict[]; choices: Record<string, Side>; clean: boolean } | null>(null)
  const names = useDictNames()
  const readOnly = useFolderLocked()
  // The versions the merge was opened on (AP-27, DA.28): a side changed meanwhile (OneDrive, the other computer) is
  // never taken in silently – the choices stay on what was shown, saving refuses, „Scal od nowa” starts on the new ones.
  // `c` follows the folder (every change brings a new entry); `opened` stays what the choices are made on.
  const [opened, setOpened] = useState(c)
  const changedSide = changedSince(opened, c)
  const orderNote = useMemo(() => mergeOrderNote(opened.canonical.record, opened.copy.record, names), [opened, names])
  useEffect(() => {
    let alive = true
    const now = opened
    setState(null)
    void mergeBase(now).then((base) => {
      if (!alive) return
      const fields = merge3(undefined, now.canonical.record, now.copy.record).conflicts.filter((f) => !isIdField(f))
      const newer: Side = newerSide(now) === 'copy' ? 'theirs' : 'mine'
      const proposed = (f: MergeConflict): Side => {
        if (base === undefined) return newer
        const b = valueAt(base, f.path)
        const mineChanged = !deepEqual(b, f.mine)
        const theirsChanged = !deepEqual(b, f.theirs)
        return mineChanged === theirsChanged ? newer : mineChanged ? 'mine' : 'theirs'
      }
      setState({ fields, choices: Object.fromEntries(fields.map((f) => [pathKey(f.path), proposed(f)])), clean: mergeIsClean(fields, now.canonical.record, now.copy.record) })
    })
    return () => {
      alive = false
    }
  }, [opened])
  if (!state) return <div className="mt-2 text-[12px] text-muted">Szukam wspólnej wersji w historii…</div>
  const save = async () => {
    if (changedSide) return toast(changedText(changedSide), 'error', 8000)
    setBusy(true)
    try {
      await saveFirst('scalenie')
      // After the flush (its change is in the window already): a side whose content moved on refuses here – the bar
      // says it; one only stamped anew by this save goes on with the file as it is now. Main reads the files again and
      // refuses what this window has not seen (OneDrive a moment ago).
      const now = useData.getState().conflicts.find((x) => x.id === opened.id)
      if (!now) return toast('Konflikt już nie istnieje (mógł zostać rozstrzygnięty na innym komputerze).', 'error', 6000)
      const moved = changedSince(opened, now)
      if (moved) return toast(changedText(moved), 'error', 8000)
      const { merged } = merge3(undefined, opened.canonical.record, opened.copy.record, chooser(state.choices))
      await api.mergeConflict(opened.id, merged, { canonical: now.canonical.mtimeMs, copy: now.copy.mtimeMs })
      toast('Scalono obie wersje – każda z nich jest w historii wpisu.', 'success')
      onClose()
    } catch (e) {
      toast(errorMessage(e), 'error', 6000)
      // „Wybrana wersja została zapisana.” – only the bin refused a file (R2 of G6): the choices are made, the editor closes
      // (left open, it would say the original changed meanwhile – by this very merge).
      if (isConflictBinError(e)) onClose()
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="mt-2 flex flex-col gap-1.5 rounded-lg border border-line-strong p-2" data-testid="conflict-merge">
      <div className="text-[12px] text-muted">
        Pola, którymi wersje się różnią – przy każdym wybierz wersję. Zaznaczona jest ta, która pole zmieniła (według historii wpisu), a przy zmianie po obu
        stronach – nowsza.
      </div>
      {changedSide && (
        <div className="flex items-center gap-2 rounded-lg border border-warn/50 px-2 py-1 text-[12px] text-warn" data-testid="conflict-merge-changed" data-side={changedSide}>
          <span className="min-w-0 flex-1">{changedText(changedSide)}</span>
          <button className="btn shrink-0" onClick={() => setOpened(c)} data-testid="conflict-merge-restart">
            Scal od nowa
          </button>
        </div>
      )}
      {state.clean && <div className="text-[12px] text-fg" data-testid="conflict-merge-clean">Wersje mają tę samą treść.</div>}
      {orderNote && (
        <div className="text-[12px] text-fg" data-testid="conflict-merge-order">
          {orderNote}
        </div>
      )}
      {state.fields.map((x) => {
        const key = pathKey(x.path)
        const pick = (side: Side) => setState((s) => (s ? { ...s, choices: { ...s.choices, [key]: side } } : s))
        return (
          <div key={key} className="grid grid-cols-[180px_1fr_1fr] items-baseline gap-2 text-[12px]" data-testid="conflict-merge-field" data-path={key}>
            <span className="truncate text-muted" title={key}>
              {fieldLabel(x.path, names)}
            </span>
            {(['mine', 'theirs'] as const).map((side) => (
              <label key={side} className="flex min-w-0 items-baseline gap-1.5">
                <input type="radio" checked={state.choices[key] === side} onChange={() => pick(side)} data-testid={`conflict-merge-${side === 'mine' ? 'canonical' : 'copy'}`} />
                <span className="truncate">
                  <span className="text-dim">{side === 'mine' ? 'oryginał: ' : 'kopia: '}</span>
                  {shownValue(x.path, side === 'mine' ? x.mine : x.theirs, names)}
                </span>
              </label>
            ))}
          </div>
        )
      })}
      <div className="flex gap-2">
        <button className="btn btn-accent" disabled={busy || readOnly || !!changedSide} onClick={() => void save()} data-testid="conflict-merge-save">
          Zapisz scalone
        </button>
        <button className="btn" onClick={onClose}>
          Anuluj
        </button>
      </div>
    </div>
  )
}

/** The computer that wrote a side (its `updatedBy`); '' = unknown. */
const by = (s: ConflictEntry['canonical']): string => {
  const v = (s.record as { updatedBy?: unknown } | null)?.updatedBy
  return typeof v === 'string' ? v : ''
}

function ConflictCard({ c, selected, onSelect, busy, setBusy }: { c: ConflictEntry; selected: boolean; onSelect: (v: boolean) => void; busy: boolean; setBusy: (b: boolean) => void }) {
  const newer = newerSide(c)
  const readOnly = useFolderLocked()
  const [merging, setMerging] = useState(false)
  const names = useDictNames()
  // As the history and the window of changes compare (N94): list items by their id, the stamps of a save left out,
  // Polish names of the fields and of what they point to; the record's id never (AP-27).
  const changes = useMemo(() => (c.canonical.record != null && c.copy.record != null ? readableDiff(c.canonical.record, c.copy.record) : []), [c.canonical.record, c.copy.record])
  // Which record it is (AP-27): counterparty, date and amount – the file name only on hover.
  const subject = conflictSubject(c, { amount: zl, signed: (g) => `${signedPln(g)} zł`, names })
  const resolve = async (keep: 'canonical' | 'copy') => {
    // The versions the card shows at the click (AP-27, T431) – the decision is about them.
    const shown = c
    const ownBefore = unsavedOriginal(shown)
    setBusy(true)
    try {
      // Unsaved local edits would be written over the version kept here (e.g. a kept copy of fi.json).
      await saveFirst('rozstrzygnięcie konfliktu')
      // A side whose content moved on during the flush (OneDrive's copy the watcher brought meanwhile) refuses here – the
      // card shows it now; one only stamped anew by this save goes with the file times this window knows after it, and
      // main refuses a file changed on the disk since (the watcher not there yet).
      // This window's own save of the original is no outside change: its unsaved version taken before tells it.
      const seen = seenFor(shown, useData.getState().conflicts.find((x) => x.id === shown.id), keep, ownBefore)
      if (!seen) return toast(CONFLICT_CHANGED_TEXT, 'error', 8000)
      await api.resolveConflict(shown.id, keep, seen)
      toast('Konflikt rozstrzygnięty – odrzucona wersja jest w historii wpisu (i w Koszu).', 'success')
    } catch (e) {
      toast(errorMessage(e), 'error', 6000)
    } finally {
      setBusy(false)
    }
  }
  // The original removed (D112 Q1 – a record removed here, changed on the phone): the removal confirmed – the copy to the bin,
  // its version to the history as a removal („Usunięte wpisy” – Przywróć). The record moved by a date change (`moved`): it
  // stays as it is, the copy's version goes to its history. Decided on the versions the card shows.
  const discard = async () => {
    const shown = c
    setBusy(true)
    try {
      await api.discardConflictCopy(shown.id, { canonical: shown.canonical.mtimeMs, copy: shown.copy.mtimeMs })
      toast(
        shown.canonical.moved ? 'Kopia usunięta, wpis zostaje, jak jest – wersja z kopii jest w jego historii.' : 'Kopia usunięta, wpis zostaje usunięty – można go przywrócić w „Usunięte wpisy”.',
        'success'
      )
    } catch (e) {
      toast(errorMessage(e), 'error', 6000)
    } finally {
      setBusy(false)
    }
  }
  // Why „Zachowaj tę wersję” waits ('' – it can go): a side without a record; the original over a copy a newer version
  // wrote (it would go to the bin – the main process refuses the same); a newer version's copy says so, not „unreadable”.
  const keepHeld = (s: ConflictEntry['canonical'], keep: 'canonical' | 'copy'): string => {
    if (!s.record) return keep === 'copy' && c.copy.readOnly === true ? copyKeptText(c) : 'Tej wersji nie da się odczytać – zachowaj drugą.'
    return keep === 'canonical' ? keepOriginalRefusal(c) : ''
  }
  const side = (label: string, s: ConflictEntry['canonical'], keep: 'canonical' | 'copy') => (
    <div className="flex min-w-0 flex-col gap-1">
      <div className="flex items-center gap-2">
        <span className="label">{label}</span>
        <span className="truncate text-[12px] text-muted" title={`Plik: ${s.relPath}`} data-testid={`conflict-by-${keep}`}>
          {by(s) ? `wersja z komputera ${by(s)}` : ''}
        </span>
        {newer === keep && (
          <Badge tone="accent" title="Zmieniona później (czas zapisu w pliku, inaczej czas pliku)" data-testid={`newer-${keep}`}>
            nowsza
          </Badge>
        )}
      </div>
      <div className="num text-[12px] text-dim">
        zmieniony: {s.updatedAt ? plDateTime(s.updatedAt, true) : '—'}
        {s.mtimeMs ? ` · plik: ${plDateTime(s.mtimeMs, true)}` : ''}
      </div>
      {s.error && <div className="text-[12px] text-down">{s.error}</div>}
      {keep === 'canonical' && copyWithoutOriginal(c) ? (
        <div className="self-start">
          <ConfirmButton
            className="btn"
            disabled={busy || readOnly || !copyDiscardable(c)}
            title={
              copyKeptText(c) ||
              (c.canonical.moved
                ? 'Wpis jest w folderze pod inną datą – kopia trafi do Kosza, jej wersja do historii wpisu.'
                : 'Oryginał usunięto – kopia trafi do Kosza, jej wersja do historii („Usunięte wpisy” – Przywróć).')
            }
            confirmLabel="Usuń kopię na pewno"
            onConfirm={() => void discard()}
            testId="conflict-discard-copy"
          >
            {c.canonical.moved ? 'Usuń kopię (wpis zostaje, jak jest)' : 'Usuń kopię (wpis zostaje usunięty)'}
          </ConfirmButton>
        </div>
      ) : (
        <button className="btn self-start" disabled={busy || readOnly || !!keepHeld(s, keep)} title={keepHeld(s, keep) || undefined} onClick={() => resolve(keep)} data-testid={`keep-${keep}`}>
          Zachowaj tę wersję
        </button>
      )}
    </div>
  )
  return (
    <Panel
      testId={`conflict:${c.id}`}
      title={
        <span className="flex items-center gap-2 normal-case">
          <input type="checkbox" checked={selected} onChange={(e) => onSelect(e.currentTarget.checked)} aria-label="Zaznacz konflikt" data-testid="conflict-select" />
          <span>{KIND_LABEL[c.kind] ?? c.kind}</span>
          {subject && (
            <span className="truncate text-fg-strong" title={`Plik: ${c.canonical.relPath}`} data-testid="conflict-subject">
              {subject}
            </span>
          )}
          <Badge>{c.type === 'copy' ? c.source : 'ten sam wpis w dwóch plikach'}</Badge>
        </span>
      }
      actions={
        <>
          {c.canonical.record != null && c.copy.record != null && (
            <button className="btn" disabled={busy || readOnly} onClick={() => setMerging((m) => !m)} title="Połącz obie wersje pole po polu" data-testid="conflict-merge-open">
              Scal…
            </button>
          )}
          <button className="btn btn-ghost px-1.5" title="Pokaż w folderze" onClick={() => api.showInFolder(c.copy.relPath)}>
            <IconFolder size={13} />
          </button>
        </>
      }
    >
      {merging && <ConflictMerge c={c} onClose={() => setMerging(false)} busy={busy} setBusy={setBusy} />}
      <div className="grid grid-cols-2 gap-4">
        {side('Oryginał', c.canonical, 'canonical')}
        {side('Kopia', c.copy, 'copy')}
      </div>
      {changes.length > 0 && (
        <div className="mt-2">
          <ChangeList changes={changes} beforeLabel="Oryginał" afterLabel="Kopia" testId="conflict-changes" />
        </div>
      )}
      {changes.length === 0 && c.canonical.record != null && c.copy.record != null && (
        <div className="mt-2 text-[12px] text-muted" data-testid="conflict-same">
          Treść identyczna (różni się tylko czas zapisu albo komputer) – można bezpiecznie zachować oryginał.
        </div>
      )}
    </Panel>
  )
}

/**
 * What a problem file allows (N95): one not readable now is read again, one of a newer version waits for the update –
 * neither goes to the bin; a broken one does, after a second click.
 */
function ProblemAction({ p, locked }: { p: Problem; locked: boolean }) {
  if (p.unreadable)
    return (
      <button className="btn" onClick={() => void rescanWithToast('Folder przeczytany ponownie.')} data-testid="problem-reread">
        <IconSync size={12} /> Wczytaj ponownie
      </button>
    )
  if (p.kind === 'too-new')
    return (
      <span className="text-[12px] text-muted" data-testid="problem-too-new">
        zaktualizuj aplikację
      </span>
    )
  return (
    <ConfirmButton
      className="btn hover:text-down"
      disabled={locked}
      confirmLabel="Do Kosza na pewno"
      onConfirm={() => void api.trashProblemFile(p.relPath).then(() => toast('Plik przeniesiony do Kosza.', 'success'), (e) => toast(errorMessage(e), 'error'))}
      testId="problem-trash"
    >
      <span className="flex items-center gap-1">
        <IconTrash size={12} /> Do Kosza
      </span>
    </ConfirmButton>
  )
}

/**
 * A file with a problem in Synchronizacja. One not readable now (OneDrive still brings it, another program holds it) is
 * no alarm – muted like its banner (D125, D148); an unknown file muted too; a broken one or a newer format's in red.
 */
export function ProblemRow({ p, locked }: { p: Problem; locked: boolean }) {
  const muted = p.unreadable === true || p.kind === 'unknown-file'
  return (
    <div
      className="grid grid-cols-[110px_minmax(0,1fr)_auto] items-center gap-3 border-b border-line/70 px-2.5 py-1.5 last:border-b-0"
      data-testid="problem-row"
      data-state={p.unreadable ? 'pending' : p.kind === 'unknown-file' ? 'unknown' : 'error'}
    >
      <Badge tone={muted ? 'default' : 'down'}>{problemLabel(p)}</Badge>
      <div className="min-w-0">
        <div className="num truncate text-[12px] text-fg-strong">{p.relPath}</div>
        <div className={cx('truncate text-[12px]', muted ? 'text-muted' : 'text-down')} title={p.message} data-testid="problem-message">
          {p.message}
        </div>
      </div>
      <div className="flex gap-1">
        <button className="btn" onClick={() => api.showInFolder(p.relPath)}>
          <IconFolder size={12} /> Pokaż
        </button>
        <ProblemAction p={p} locked={locked} />
      </div>
    </div>
  )
}

type Deleted = HistoryEntry & { id: string; record: unknown; kind: Collection }

/** How many of the newest deleted ones are shown at once (O4). */
const RECENT_DELETED = 10

/**
 * Records deleted on any computer whose last version is kept in the history: each can be brought back. The newest ten are
 * there at once (only they are read – the history on OneDrive may be large), the rest on request.
 */
function DeletedRecords() {
  // `total` – all the deleted in the history; `all` – every one read, not only the newest.
  const [view, setView] = useState<{ items: Deleted[]; total: number; all: boolean } | null>(null)
  const [failed, setFailed] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  // A search over the titles, who deleted them and when – the dates as shown and as rrrr-mm-dd.
  const [query, setQuery] = useState('')
  const readOnly = useFolderLocked()
  const dataDir = useData((s) => s.status?.dataDir ?? null)
  // The titles carry amounts: hidden and shown with the rest of the window.
  useMachine((s) => s.prefs.hideAmounts)
  const items = view?.items ?? null
  const all = view != null && (view.all || view.total === view.items.length)
  const parts = all ? query.trim().toLowerCase().split(/\s+/).filter(Boolean) : []
  const shown = items?.filter((d) => {
    if (!parts.length) return true
    const hay = deletedSearchText(d.kind, d.record, d.savedAt, d.savedBy ?? null)
    return parts.every((p) => hay.includes(p))
  })
  useEffect(() => {
    let left = false
    setView(null)
    setFailed(null)
    void api.historyRecentDeleted(RECENT_DELETED).then(
      // „Pokaż wszystkie” clicked meanwhile keeps its list.
      (r) => !left && setView((v) => v ?? { ...r, all: false }),
      (e: unknown) => !left && setFailed(errorMessage(e))
    )
    return () => {
      left = true
    }
  }, [dataDir])
  const load = async () => {
    setBusy(true)
    try {
      const lists = await Promise.all(COLLECTIONS.map(async (kind) => (await api.historyDeleted(kind)).map((d) => ({ ...d, kind }))))
      const found = lists.flat().sort((a, b) => (a.savedAt < b.savedAt ? 1 : -1))
      setView({ items: found, total: found.length, all: true })
      setFailed(null)
    } catch (e) {
      toast(errorMessage(e), 'error')
    } finally {
      setBusy(false)
    }
  }
  return (
    <Panel
      title="Usunięte wpisy"
      actions={
        <span className="flex items-center gap-1">
          {all && items && items.length > 0 && (
            <input className="input w-[180px]" placeholder="Szukaj…" value={query} onChange={(e) => setQuery(e.currentTarget.value)} data-testid="deleted-search" />
          )}
          <button className="btn" disabled={busy} onClick={() => void load()} data-testid="deleted-load">
            {all ? 'Odśwież' : view ? `Pokaż wszystkie (${view.total})` : 'Pokaż wszystkie'}
          </button>
        </span>
      }
    >
      {!view || !items ? (
        <div className="text-[12px] text-muted" data-testid="deleted-state" data-state={failed ? 'failed' : 'loading'}>
          {failed ? `Nie udało się wczytać ostatnio usuniętych wpisów: ${failed}. Spróbuj ponownie przyciskiem „Pokaż wszystkie”.` : 'Wczytywanie ostatnio usuniętych wpisów…'}
        </div>
      ) : view.total === 0 ? (
        <div className="text-[12px] text-muted">Brak usuniętych wpisów w historii.</div>
      ) : (
        <div className="flex flex-col" data-testid="deleted-list">
          {shown?.length === 0 && <div className="text-[12px] text-muted">Nic nie pasuje do wyszukiwania.</div>}
          {shown?.map((d) => (
            <div key={`${d.kind}:${d.id}`} className="flex items-center gap-3 border-b border-line/60 py-1 text-[12px] last:border-b-0" data-testid="deleted-row">
              <span className="min-w-0 flex-1 truncate">{recordTitle(d.kind, d.record)}</span>
              <span className="num text-[12px] text-muted">
                {d.reason === 'undo' ? 'usunięty przy cofnięciu importu' : d.byImport ? 'usunięty przez import' : 'usunięty'} {plDateTime(d.savedAt)} · {d.savedBy ?? '?'}
              </span>
              <button
                className="btn"
                disabled={readOnly}
                onClick={async () => {
                  if (await restoreVersion(d.kind, d.id, d.file, recordTitle(d.kind, d.record))) setView((v) => v && { ...v, items: v.items.filter((x) => x !== d), total: v.total - 1 })
                }}
                data-testid="deleted-restore"
              >
                Przywróć
              </button>
            </div>
          ))}
          {!all && (
            <div className="pt-1.5 text-[12px] text-muted" data-testid="deleted-more">
              Widać {items.length} z {view.total} usuniętych – resztę pokaże „Pokaż wszystkie”.
            </div>
          )}
        </div>
      )}
    </Panel>
  )
}

/**
 * "Zaakceptuj nowsze" for the chosen conflicts or all: the version changed later of each (`newestResolutions` –
 * several copies of one file decided together), in one request (W23); the other versions go to the bin as with the
 * buttons. Decided on the versions the cards showed (AP-27, T431 – `newestOnShown`): one changed since is left for the
 * user, here or in main.
 */
function BulkConflicts({ conflicts, sel, busy, setBusy }: { conflicts: ConflictEntry[]; sel: Selection; busy: boolean; setBusy: (b: boolean) => void }) {
  const chosen = conflicts.filter((c) => sel.selected.has(c.id))
  const readOnly = useFolderLocked()
  const run = async (ids: string[]) => {
    // The versions the cards show at the click: the newest of each is chosen on them.
    const shown = conflicts
    setBusy(true)
    // This window's unsaved versions of the originals – its own save just below is no change from outside.
    const own = new Map(shown.filter((c) => ids.includes(c.id)).map((c) => [c.id, unsavedOriginal(c)] as const).filter(([, v]) => v != null))
    let plan: ReturnType<typeof newestOnShown> = { resolutions: [], skipped: [], changed: [], mine: [] }
    let done = 0
    let untouched = 0
    const errors = new Set<string>()
    try {
      try {
        await saveFirst('rozstrzygnięcie konfliktów')
      } catch (e) {
        toast(errorMessage(e), 'error', 7000)
        return
      }
      // After the flush: a version the watcher brought meanwhile is never decided unseen.
      plan = newestOnShown(shown, useData.getState().conflicts, ids, own)
      // The newest copy of a file could not be kept (or a version changed): the others of that file stay.
      if (plan.resolutions.length)
        for (const r of await api.resolveConflicts(plan.resolutions)) {
          if (r.skipped) untouched++
          else if (r.error) errors.add(r.error)
          else done++
        }
    } catch (e) {
      errors.add(errorMessage(e))
    } finally {
      setBusy(false)
      sel.drop()
    }
    const skipped = plan.skipped.length ? `Nieczytelna wersja – wybierz ręcznie: ${plan.skipped.length}.` : ''
    const parts = [...errors]
    if (plan.changed.length) parts.push(`Zmieniły się w trakcie (np. OneDrive przyniósł nowszą kopię) – nic w nich nie zapisano, sprawdź wersje jeszcze raz i wybierz od nowa: ${plan.changed.length}.`)
    if (plan.mine.length) parts.push(`Nowsza na karcie była kopia, a oryginał ma Twoje zmiany zapisane przed chwilą – żadnej wersji nie odrzucono, wybierz ręcznie: ${plan.mine.length}.`)
    // A group's other copies wait after its kept copy failed, changed or was written with a file the bin refused (T706).
    if (untouched) parts.push(`Pozostawione bez zmian, bo inna kopia tego samego pliku nie została rozstrzygnięta do końca (powód wyżej): ${untouched}.`)
    if (skipped) parts.push(skipped)
    if (errors.size || plan.changed.length || plan.mine.length) toast(`Rozstrzygnięto ${done} z ${ids.length}. ${parts.join(' ')}`, 'error', 8000)
    else toast(`Zaakceptowano nowsze wersje: ${done} – odrzucone są w historii wpisów (i w Koszu).${skipped ? ` ${skipped}` : ''}`, skipped ? 'info' : 'success', skipped ? 6000 : 3200)
  }
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-lg border border-line bg-panel px-2.5 py-1.5" data-testid="conflicts-bulk">
      <label className="flex items-center gap-1.5 text-[12px] text-muted">
        <input
          type="checkbox"
          checked={chosen.length === conflicts.length}
          onChange={(e) => sel.setAll(e.currentTarget.checked)}
          data-testid="conflicts-select-all"
        />
        zaznacz wszystkie
      </label>
      <span className="text-[12px] text-dim">„Zaakceptuj nowsze” bierze wersję zmienioną później (czas zapisu w pliku, inaczej czas pliku).</span>
      <div className="flex-1" />
      <button className="btn" disabled={busy || readOnly || chosen.length === 0} onClick={() => void run(chosen.map((c) => c.id))} data-testid="conflicts-newer-selected">
        Zaakceptuj nowsze: zaznaczone ({chosen.length})
      </button>
      <button className="btn" disabled={busy || readOnly} onClick={() => void run(conflicts.map((c) => c.id))} data-testid="conflicts-newer-all">
        Zaakceptuj nowsze: wszystkie ({conflicts.length})
      </button>
    </div>
  )
}

export function SyncPage() {
  const conflicts = useData((s) => s.conflicts)
  const sel = useSelection(conflicts.map((c) => c.id))
  useFocusRecord('conflict')
  // One resolution at a time (a card's button or the bulk action).
  const [busy, setBusy] = useState(false)
  const [unlocking, setUnlocking] = useState(false)
  const problems = useData((s) => s.problems)
  const status = useData((s) => s.status)
  const locked = useFolderLocked()
  // The newest record another computer wrote (F21) – none = only this one writes here.
  const lastRemote = useData((s) => s.lastRemote)
  const fi = useData((s) => s.fi)
  // Where this computer keeps the backups (N96): another folder may be set in Ustawienia.
  const [backupsDir, setBackupsDir] = useState<string | null>(null)
  useEffect(() => {
    void api.listBackups().then((b) => setBackupsDir(b.dir), () => undefined)
  }, [status?.dataDir])
  return (
    <div className="h-full overflow-y-auto px-8 pb-6">
      <div className="flex max-w-[1080px] flex-col gap-6 [&>[data-panel]]:mt-0!">
        <div className="flex items-start gap-4">
          <p className="flex-1 text-[13px] text-muted">
            Gdy ten sam plik zmieni się na dwóch komputerach, usługa synchronizacji (OneDrive, Dropbox, Google Drive) tworzy jego kopię zamiast
            nadpisywać. Aplikacja pokazuje takie kopie tutaj – wybierz, którą wersję zachować; druga trafia do historii wpisu (widać ją na każdym komputerze) i do Kosza.
          </p>
          <button className="btn shrink-0" onClick={() => void rescanWithToast()} data-testid="sync-rescan">
            <IconSync size={13} /> Przeskanuj teraz
          </button>
        </div>
        {fi && (
          <p className="text-[13px] text-muted" data-testid="sync-mode">
            Tryb pracy na kilku komputerach:{' '}
            <button type="button" className="text-accent hover:underline" onClick={() => navigate({ page: 'settings', tab: 'folder' })} data-testid="sync-mode-link" data-mode={fi.settings.sync.remoteChanges}>
              {fi.settings.sync.remoteChanges === 'ask' ? 'zawsze pytaj przed przyjęciem zmian' : 'scalaj zmiany, pytaj tylko przy konflikcie'} ›
            </button>
          </p>
        )}
        {(status?.readOnlyFiles ?? 0) > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-warn/50 bg-raised px-3 py-2 text-[12px]" data-testid="sync-readonly-files">
            <div>
              <div className="font-semibold text-warn">
                Pliki z atrybutem „tylko do odczytu”: {status!.readOnlyFiles}
              </div>
              <div className="mt-0.5 text-muted">
                Niektóre pliki JSON w folderze budżetu mają włączony w systemie atrybut „tylko do odczytu”, co blokuje zapis zmian w tych wpisach.
              </div>
            </div>
            <button
              type="button"
              className="btn"
              disabled={unlocking}
              onClick={async () => {
                setUnlocking(true)
                try {
                  const n = await api.unlockReadOnlyFiles()
                  await api.rescan()
                  toast(n > 0 ? `Zdjęto atrybut „tylko do odczytu” (${n}).` : 'Brak plików z blokadą „tylko do odczytu”.', 'success')
                } catch (e) {
                  toast(errorMessage(e), 'error', 8000)
                } finally {
                  setUnlocking(false)
                }
              }}
              data-testid="sync-unlock-readonly"
            >
              {unlocking ? 'Zdejmuję…' : 'Zdejmij blokadę'}
            </button>
          </div>
        )}
        <h2 className="mt-2 text-[16px] font-semibold text-fg-strong">Konflikty ({conflicts.length})</h2>
        {conflicts.length === 0 && <div className="rounded-lg border border-line bg-panel p-3 text-muted">Brak konfliktów.</div>}
        {conflicts.length > 0 && <BulkConflicts conflicts={conflicts} sel={sel} busy={busy} setBusy={setBusy} />}
        {conflicts.map((c) => (
          // „Porównaj” of the banner scrolls to its card (`useFocusRecord`).
          <div key={c.id} className="[&>[data-panel]]:mt-0!" data-focus={`conflict:${c.id}`}>
            <ConflictCard c={c} busy={busy} setBusy={setBusy} selected={sel.selected.has(c.id)} onSelect={(v) => sel.toggle(c.id, v)} />
          </div>
        ))}
        <h2 className="mt-2 text-[16px] font-semibold text-fg-strong">Pliki z problemami ({problems.length})</h2>
        {problems.length === 0 && <div className="rounded-lg border border-line bg-panel p-3 text-muted">Wszystkie pliki wczytane poprawnie.</div>}
        {problems.length > 0 && (
          <div className="rounded-lg border border-line bg-panel">
            {problems.map((p) => (
              <ProblemRow key={p.relPath} p={p} locked={locked} />
            ))}
          </div>
        )}
        <p className="text-[12px] text-muted">
          Uszkodzone pliki są pomijane i nigdy nie są nadpisywane – możesz je naprawić w edytorze tekstu (to zwykły JSON) albo odzyskać z kopii
          zapasowej (Ustawienia → Folder i kopie{backupsDir ? `: ${backupsDir}` : ''}).
        </p>
        {((status && status.otherMachines.length > 0) || lastRemote) && (
          <Panel title="Inne komputery">
            {status?.otherMachines.map((m) => (
              <div key={m.machine} className="num text-[12px]" data-testid="sync-machine" data-in-use={m.inUse !== false ? 'yes' : 'no'}>
                {m.machine} – {m.inUse !== false ? 'w użyciu' : 'w zasobniku'}, sygnał {clock(m.lastSeen)}
                {m.activeAt ? `, ostatni ruch w oknie ${clock(m.activeAt)}` : ''}
              </div>
            ))}
            {lastRemote && (
              <div className="text-[12px] text-muted" data-testid="sync-last-remote">
                Ostatnia zmiana z innego komputera: {lastRemote.machine}, {plDateTime(lastRemote.at)}
              </div>
            )}
          </Panel>
        )}
        <ChangeLogPanel />
        <DeletedRecords />
        {fi && (
          <div className="flex items-center gap-2 text-[12px] text-muted">
            Ustawienia (fi.json) też mają historię:
            <HistoryButton kind="fi" id={fi.id} current={fi} small />
          </div>
        )}
      </div>
    </div>
  )
}
