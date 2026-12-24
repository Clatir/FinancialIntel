// adapted from ICTTJ src/renderer/features/settings/UpdatesTab.tsx @ 84a8339
import { useEffect, useState, type ReactNode } from 'react'
import { RELEASES_PAGE, type UpdateState } from '@shared/update'
import { notesOf } from '@shared/releaseNotes'
import { api, errorMessage } from '../../lib/api'
import { fmtBytes, plDateTime } from '../../lib/format'
import { checkForUpdates, downloadUpdate, restartToUpdate, setUpdatePrefs, setUpdateToken, useUpdate } from '../../store/update'
import { toast } from '../../store/ui'
import { useInstallWhen, useTray } from '../../store/tray'
import { IconExternal, IconSync } from '../../components/icons'
import { ConfirmButton } from '../../components/ConfirmButton'
import { Badge, Field, Panel, Toggle, cx } from '../../components/ui'
import { MachineOnly } from './MachineOnly'

/** GitHub's page for a new fine-grained token (only this repository, Contents: read-only). */
const NEW_TOKEN_PAGE = 'https://github.com/settings/personal-access-tokens/new'

/** Access to a private repository: the token of this computer, encrypted by the system where it can (safeStorage), as in ICTTJ. */
function TokenPanel({ s }: { s: UpdateState }) {
  const [token, setToken] = useState('')
  const save = async () => {
    if (await setUpdateToken(token.trim())) setToken('')
  }
  return (
    <Panel title="Dostęp do prywatnego repozytorium" name="Token GitHub" actions={<MachineOnly />}>
      <div className="flex flex-col gap-2" data-testid="update-token-panel">
        <div className="flex flex-wrap items-center gap-2 text-[12px]">
          <span className="text-muted">Token GitHub:</span>
          {s.token.present ? (
            <span className="num text-fg-strong" data-testid="update-token-hint">
              zapisany {s.token.hint}
            </span>
          ) : (
            <span className="text-muted" data-testid="update-token-hint">
              brak
            </span>
          )}
          {s.token.present && (s.token.encrypted ? <Badge tone="up">zaszyfrowany</Badge> : <Badge>bez szyfrowania systemu</Badge>)}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            className="input w-[340px]"
            type="password"
            autoComplete="off"
            spellCheck={false}
            value={token}
            placeholder={s.token.present ? 'nowy token (zastąpi zapisany)' : 'github_pat_…'}
            onChange={(e) => setToken(e.currentTarget.value)}
            onKeyDown={(e) => e.key === 'Enter' && token.trim() && void save()}
            aria-label="Token GitHub"
            data-testid="update-token-input"
          />
          <button className="btn" disabled={!token.trim()} onClick={() => void save()} data-testid="update-token-save">
            Zapisz i sprawdź
          </button>
          {s.token.present && (
            <ConfirmButton
              className="btn btn-ghost"
              confirmLabel="Usuń token"
              message="Token jest zapisany tylko na tym komputerze – nowy trzeba utworzyć na GitHubie."
              onConfirm={() => void setUpdateToken(null)}
              testId="update-token-remove"
            >
              Usuń token
            </ConfirmButton>
          )}
          <button className="btn btn-ghost" onClick={() => openExternalSafe(NEW_TOKEN_PAGE)}>
            <IconExternal size={13} /> Utwórz token na GitHubie
          </button>
        </div>
        <p className="text-[12px] leading-relaxed text-muted">
          Repozytorium aplikacji jest publiczne, więc token nie jest potrzebny. Przyda się tylko wtedy, gdy repozytorium stanie
          się prywatne – bez niego GitHub nie pokazuje wydań. Token „fine-grained”: dostęp tylko do repozytorium FinancialIntel,
          uprawnienie Contents: tylko odczyt. Zostaje na tym komputerze (zaszyfrowany przez system), nie trafia do folderu danych
          ani do okna aplikacji; wysyłany jest wyłącznie do api.github.com.
        </p>
      </div>
    </Panel>
  )
}

const MODE_TEXT: Record<UpdateState['mode'], string> = {
  portable: 'wersja portable – nowy plik .exe zastępuje obecny, bez instalatora',
  installer: 'wersja zainstalowana – nowa wersja instaluje się w tle, bez okien instalatora',
  manual: 'aktualizacja ręczna'
}

export function openExternalSafe(url: string): void {
  api.openExternal(url).catch((e) => toast(errorMessage(e), 'error'))
}

/** Release notes written in simple markdown (headings, bullet lists, paragraphs). */
export function ReleaseNotes({ text }: { text: string }) {
  const lines = text
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .split('\n')
  const out: ReactNode[] = []
  let list: string[] = []
  const flush = () => {
    if (!list.length) return
    out.push(
      <ul key={`l${out.length}`} className="ml-4 list-disc space-y-0.5">
        {list.map((item, i) => (
          <li key={i}>{item}</li>
        ))}
      </ul>
    )
    list = []
  }
  for (const raw of lines) {
    const line = raw.trimEnd()
    const bullet = /^\s*[-*]\s+(.*)$/.exec(line)
    if (bullet) {
      list.push(bullet[1] as string)
      continue
    }
    flush()
    const heading = /^#{1,6}\s+(.*)$/.exec(line)
    if (heading) out.push(<div key={out.length} className="mt-1 font-semibold text-fg-strong">{heading[1]}</div>)
    else if (line.trim()) out.push(<p key={out.length}>{line}</p>)
  }
  flush()
  return <div className="flex flex-col gap-1 text-[12px] leading-relaxed text-fg" data-testid="release-notes">{out.length ? out : <p className="text-muted">Brak opisu zmian.</p>}</div>
}

function StatusLine({ s }: { s: UpdateState }) {
  const v = s.release?.version
  const when = useInstallWhen(s.atStart)
  const pct = s.progress && s.progress.total ? Math.min(100, Math.round((s.progress.received / s.progress.total) * 100)) : null
  switch (s.phase) {
    case 'idle':
      return <span className="text-muted">Jeszcze nie sprawdzano w tej sesji.</span>
    case 'checking':
      return <span className="text-muted">Sprawdzanie GitHuba…</span>
    case 'up-to-date':
      return <span className="text-fg-strong">Masz najnowszą wersję.</span>
    case 'available':
      return <span className="text-accent">Dostępna wersja {v}.</span>
    case 'downloading':
      return (
        <div className="flex flex-col gap-1">
          <span className="text-fg">
            Pobieranie wersji {v}…{' '}
            {s.progress && (
              <span className="num">
                {pct != null ? `${pct}% · ` : ''}
                {fmtBytes(s.progress.received)}
                {s.progress.total ? ` / ${fmtBytes(s.progress.total)}` : ''}
              </span>
            )}
          </span>
          <div className="h-1 w-[320px] overflow-hidden rounded-sm bg-line">
            <div className="h-full bg-accent transition-[width] duration-150" style={{ width: `${pct ?? 0}%` }} />
          </div>
        </div>
      )
    case 'ready':
      return (
        <span className="text-fg-strong">
          Wersja {v} pobrana i sprawdzona (SHA-256). Zainstaluje się sama {when}.
          {/* A newer version that would not download (B122): this one stays ready. */}
          {s.error && <span className="block text-down">{s.error}</span>}
        </span>
      )
    case 'error':
      return <span className="text-down">{s.error}</span>
  }
}

/** When a new version installs itself – before one is downloaded; once it is, the status says it. „×” installs nothing. */
function InstallNote({ s }: { s: UpdateState }) {
  const hides = useTray((x) => x.prefs?.closeToTray !== false)
  const when = useInstallWhen(s.atStart)
  const how = s.phase === 'ready' ? '' : s.prefs.autoDownload ? `Pobrana wersja instaluje się ${when}.` : `Nową wersję pobierasz przyciskiem; potem instaluje się ${when}.`
  const text = [how, hides ? 'Zamknięcie okna krzyżykiem tylko je chowa i niczego nie instaluje.' : ''].filter(Boolean).join(' ')
  return text ? (
    <p className="text-[12px] leading-relaxed text-muted" data-testid="update-install-note">
      {text}
    </p>
  ) : null
}

/**
 * „Co nowego” from the CHANGELOG built into the window (AP-28, AF-40): after an update from outside the app (a new
 * installer, a copied portable) or with GitHub out of reach – this version's notes, and those of every version since `from`.
 */
function builtInNotes(version: string, from?: string): { version: string; text: string } | null {
  const text = typeof __FI_CHANGELOG__ === 'string' ? notesOf(__FI_CHANGELOG__, version, from) : ''
  return text ? { version, text } : null
}

export function UpdatesTab() {
  const s = useUpdate((x) => x.state)
  useEffect(() => {
    // Opening the tab checks right away (unless something is already in progress or downloaded).
    const st = useUpdate.getState().state
    if (st && (st.phase === 'idle' || st.phase === 'error')) void checkForUpdates()
  }, [])
  if (!s) return <Panel title="Aktualizacje">Wczytywanie…</Panel>
  const busy = s.phase === 'checking' || s.phase === 'downloading'
  const canInstall = s.mode !== 'manual'
  const notes = s.release
    ? { version: s.release.version, text: s.release.notes }
    : s.justUpdated?.notes
      ? { version: s.justUpdated.version, text: s.justUpdated.notes }
      : builtInNotes(s.justUpdated?.version ?? s.currentVersion, s.justUpdated?.from)
  return (
    <>
      <Panel title="Aktualizacje z GitHuba" actions={<MachineOnly />}>
        <div className="flex flex-col gap-2.5" data-testid="updates">
          <Field label="Ta wersja">
            <span className="num text-fg-strong" data-testid="current-version">
              {s.currentVersion}
            </span>
            <span className="ml-2 text-[12px] text-muted">{MODE_TEXT[s.mode]}</span>
          </Field>
          {s.modeNote && (
            <Field label="">
              <span className="text-[12px] text-muted">{s.modeNote}</span>
            </Field>
          )}
          <Field label="Status">
            <div className="flex flex-col gap-1" data-testid="update-status">
              <StatusLine s={s} />
              {s.lastCheckAt && <span className="num text-[12px] text-dim">ostatnie sprawdzenie: {plDateTime(s.lastCheckAt, true)}</span>}
            </div>
          </Field>
          <div className="flex flex-wrap items-center gap-2">
            <button className="btn" disabled={busy} onClick={() => void checkForUpdates()} data-testid="check-updates">
              <IconSync size={13} /> Sprawdź teraz
            </button>
            {s.phase === 'available' && canInstall && (
              <button className="btn btn-accent" onClick={() => void downloadUpdate()} data-testid="download-update">
                Pobierz wersję {s.release?.version}
              </button>
            )}
            {s.phase === 'ready' && (
              <button className="btn btn-accent" onClick={() => void restartToUpdate()} data-testid="restart-update">
                Uruchom ponownie teraz
              </button>
            )}
            {s.release && (s.phase === 'available' || s.phase === 'up-to-date' || !canInstall) && (
              <button className={cx('btn', !canInstall && s.phase === 'available' && 'btn-accent')} onClick={() => openExternalSafe(s.release!.htmlUrl)} data-testid="open-release">
                <IconExternal size={13} /> {canInstall ? 'Strona wydania' : `Pobierz wersję ${s.release.version} ze strony`}
              </button>
            )}
            <button className="btn btn-ghost" onClick={() => openExternalSafe(RELEASES_PAGE)}>
              Wszystkie wydania
            </button>
          </div>
          <div className="mt-1 flex flex-col gap-1.5 border-t border-line pt-2.5">
            <Toggle
              checked={s.prefs.autoCheck}
              onChange={(autoCheck) => void setUpdatePrefs({ autoCheck })}
              label="Sprawdzaj automatycznie (przy starcie i co 6 godzin)"
              data-testid="toggle-auto-check"
            />
            {canInstall && (
              <Toggle
                checked={s.prefs.autoDownload}
                onChange={(autoDownload) => void setUpdatePrefs({ autoDownload })}
                label="Pobieraj w tle i instaluj automatycznie"
                data-testid="toggle-auto-download"
              />
            )}
            {canInstall && <InstallNote s={s} />}
          </div>
          <p className="text-[12px] leading-relaxed text-muted">
            Aplikacja łączy się tylko z api.github.com i github.com (repozytorium Clatir/FinancialIntel) i nie wysyła żadnych twoich
            danych. Pobrany plik jest sprawdzany sumą SHA-256 z wydania, a dane w folderze zostają nietknięte – nowa wersja sama je
            zmigruje, gdy zmieni się format.
          </p>
        </div>
      </Panel>
      <TokenPanel s={s} />
      {notes && (
        <Panel title={`Co nowego w wersji ${notes.version}${notes.version === s.currentVersion ? ' (ta wersja)' : ''}`} name="Co nowego" testId="whats-new">
          <ReleaseNotes text={notes.text} />
        </Panel>
      )}
    </>
  )
}
