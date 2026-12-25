// adapted from ICTTJ src/main/update/updater.ts @ 84a8339
import { existsSync, promises as fs } from 'node:fs'
import { dirname, join } from 'node:path'
import {
  CHECKSUMS_ASSET,
  RELEASES_PAGE,
  UPDATE_REPO,
  expectedSha256,
  isNewerVersion,
  parseChecksums,
  parseRelease,
  pickAsset,
  NO_UPDATE_TOKEN,
  type InstallMode,
  type PendingUpdate,
  type ReleaseInfo,
  type UpdatePrefs,
  type UpdateState,
  type UpdateTokenState
} from '@shared/update'
import type { PortableSwapParams, RestartWatchParams } from './apply'
import { HttpError, downloadVerified, fetchJson, fetchText, sha256File, withToken, type FetchLike } from './download'

export interface UpdaterDeps {
  currentVersion: string
  mode: InstallMode
  modeNote: string | null
  /** Portable exe being updated (portable mode). */
  portableFile: string | null
  userDataDir: string
  fetch: FetchLike
  /** GitHub API base; a test server in E2E runs. */
  apiBase: string
  /** Allow plain http (only with an explicit test server). */
  allowInsecure: boolean
  prefs: () => UpdatePrefs
  /** Saved or refused (config.json held – the change taken back, AP-28): applied only once saved. */
  savePrefs: (prefs: UpdatePrefs) => Promise<void>
  /** GitHub token of this computer (only for a private repository): sent only to `apiBase`. */
  token?: () => string | null
  tokenState?: () => UpdateTokenState
  pending: () => PendingUpdate | null
  /** In `pending()` at once; a refused write of config.json is retried by itself (US.33). */
  savePending: (pending: PendingUpdate | null) => Promise<void>
  /** Version that ran on this machine last time (to say "updated to …"). */
  lastRunVersion: () => string | null
  saveLastRunVersion: (version: string) => Promise<void>
  applyPortable: (p: PortableSwapParams) => void
  applyInstaller: (setupPath: string, restart: boolean, watch?: RestartWatchParams) => void
  /** The app and (portable) its launcher: the swap waits for both to exit. */
  waitPids: number[]
  /** Process name of the app ("Financial Intel"): the helper waits for its new window after a restart. */
  appProcess?: string
  /** The version a start with Windows already tried to install by itself (T1027): once a version. */
  quietTried?: () => string | null
  /** Notes the try before it starts; rejects when it is not on the disk – then nothing is tried. */
  saveQuietTry?: (version: string) => Promise<void>
  /** Installer mode: the silent installer with no status window; rejects when it did not start. */
  applyInstallerQuietly?: (setupPath: string, watch: RestartWatchParams) => Promise<void>
  /** False = installing would ask for the administrator's consent: never at a start with Windows. */
  quietAllowed?: () => boolean
  log: (level: 'info' | 'warn' | 'error', message: string, detail?: unknown) => void
  onState: (state: UpdateState) => void
  now?: () => Date
}

const CHECK_EVERY_MS = 6 * 60 * 60 * 1000

const NETWORK_ERROR =
  /net::ERR_|ENOTFOUND|EAI_AGAIN|ECONNREFUSED|ECONNRESET|ETIMEDOUT|ENETUNREACH|EHOSTUNREACH|fetch failed|failed to fetch|terminated|other side closed|socket hang up|aborted/i

export const TOKEN_INVALID = 'Token GitHub jest nieprawidłowy albo wygasł – wpisz nowy w Ustawienia → Aktualizacje.'
export const TOKEN_NO_ACCESS = 'Token GitHub nie ma dostępu do repozytorium FinancialIntel – utwórz token z dostępem do niego (Contents: tylko odczyt).'
export const NO_RELEASES_VISIBLE = 'Nie widzę wydań na GitHubie. Jeśli repozytorium jest prywatne, wpisz token w Ustawienia → Aktualizacje.'

function describeError(e: unknown, during: 'check' | 'download' = 'check', withToken = false): string {
  if (e instanceof HttpError) {
    if (e.status === 401) return TOKEN_INVALID
    if (e.status === 429 || (e.status === 403 && !withToken)) return 'GitHub chwilowo ogranicza liczbę zapytań – spróbuj ponownie za godzinę.'
    if (e.status === 403) return 'GitHub odmówił dostępu (403) – sprawdź uprawnienia tokena (Contents: tylko odczyt) albo spróbuj ponownie za godzinę.'
    if (e.status === 404 && withToken) return TOKEN_NO_ACCESS
    return `GitHub odpowiedział błędem ${e.status}.`
  }
  const err = e instanceof Error ? e : new Error(String(e))
  const text = `${err.message} ${(err.cause as { code?: string; message?: string } | undefined)?.code ?? ''} ${(err.cause as Error | undefined)?.message ?? ''}`
  if (NETWORK_ERROR.test(text))
    return during === 'download'
      ? 'Pobieranie przerwane – połączenie z GitHubem zostało zerwane. Spróbuję ponownie później.'
      : 'Brak połączenia z GitHubem (praca offline?). Spróbuję ponownie później.'
  return err.message
}

export class Updater {
  private state: UpdateState
  private latest: ReleaseInfo | null = null
  private restartAfterQuit = false
  private installPostponed = false
  private timers: Array<ReturnType<typeof setTimeout>> = []
  private lastProgressEmit = 0
  private downloading: Promise<void> | null = null
  /**
   * The update downloaded and checked (B122): a newer version found meanwhile does not drop it – a failed download of
   * that one goes back to this, and quitting while it downloads installs this.
   */
  private staged: PendingUpdate | null = null
  /** The installer / swap helper of the start with Windows runs: quitting starts no other. */
  private applied = false

  constructor(private readonly deps: UpdaterDeps) {
    this.state = {
      phase: 'idle',
      currentVersion: deps.currentVersion,
      mode: deps.mode,
      modeNote: deps.modeNote,
      release: null,
      progress: null,
      error: null,
      lastCheckAt: null,
      justUpdated: null,
      prefs: deps.prefs(),
      token: deps.tokenState?.() ?? NO_UPDATE_TOKEN
    }
  }

  getState(): UpdateState {
    return { ...this.state, prefs: this.deps.prefs(), token: this.deps.tokenState?.() ?? NO_UPDATE_TOKEN, atStart: this.atStart }
  }

  /** A downloaded version installs by itself at the next start with Windows: the automat on, the one waiting not tried yet. */
  private get atStart(): boolean {
    const { mode, prefs, saveQuietTry, quietTried, quietAllowed } = this.deps
    if (!saveQuietTry || mode === 'manual' || !prefs().autoDownload || (this.staged && quietTried?.() === this.staged.version)) return false
    return quietAllowed?.() ?? true
  }

  private get token(): string | null {
    return this.deps.token?.() || null
  }

  /** The token of this computer was saved or removed: check again with it. */
  async tokenChanged(): Promise<UpdateState> {
    this.latest = null
    this.deps.onState(this.getState())
    return this.check(true)
  }

  private set(patch: Partial<UpdateState>): void {
    this.state = { ...this.state, ...patch }
    this.deps.onState(this.getState())
  }

  private get updatesDir(): string {
    return join(this.deps.userDataDir, 'updates')
  }

  private stagedPathFor(assetName: string): string {
    return this.deps.mode === 'portable' && this.deps.portableFile ? `${this.deps.portableFile}.update` : join(this.updatesDir, assetName)
  }

  /** Startup: recognise a just-applied update, keep a pending one, remove leftovers. */
  async init(): Promise<void> {
    const { currentVersion } = this.deps
    const lastRun = this.deps.lastRunVersion()
    const pending = this.deps.pending()
    try {
      if (lastRun && isNewerVersion(currentVersion, lastRun)) {
        this.state.justUpdated = { version: currentVersion, notes: pending && pending.version === currentVersion ? pending.notes : '', from: lastRun }
        this.deps.log('info', `updated ${lastRun} -> ${currentVersion}`)
      }
    } catch {
      /* unparsable stored version */
    }
    if (lastRun !== currentVersion) await this.deps.saveLastRunVersion(currentVersion).catch(() => undefined)

    // A pending update of another copy of the app (installed vs portable, another portable file) is
    // left alone: it is not this copy's to install or remove.
    const ours =
      !!pending && pending.mode === this.deps.mode && (this.deps.mode !== 'portable' || pending.file === `${this.deps.portableFile}.update`)
    let keepFile = pending && !ours ? pending.file : null
    if (pending && ours) {
      let valid = false
      try {
        valid = isNewerVersion(pending.version, currentVersion) && existsSync(pending.file) && (await sha256File(pending.file)) === pending.sha256
      } catch {
        valid = false
      }
      if (valid) {
        keepFile = pending.file
        this.staged = pending
        this.state.phase = 'ready'
        this.state.release = { version: pending.version, notes: pending.notes, publishedAt: null, htmlUrl: `${RELEASES_PAGE}/tag/v${pending.version}` }
      } else {
        // Installed already (or damaged): the record and the file are not needed any more.
        await fs.rm(pending.file, { force: true }).catch(() => undefined)
        await this.deps.savePending(null).catch(() => undefined)
      }
    }
    // Leftovers: the previous portable exe kept by an interrupted swap, unused downloads.
    if (this.deps.portableFile) {
      await fs.rm(`${this.deps.portableFile}.old`, { force: true }).catch(() => undefined)
      const staged = `${this.deps.portableFile}.update`
      if (staged !== keepFile) await fs.rm(staged, { force: true }).catch(() => undefined)
      await fs.rm(`${staged}.part`, { force: true }).catch(() => undefined) // closed while downloading
    }
    for (const name of await fs.readdir(this.updatesDir).catch(() => [] as string[])) {
      const file = join(this.updatesDir, name)
      if (file !== keepFile) await fs.rm(file, { recursive: true, force: true }).catch(() => undefined)
    }
    this.deps.onState(this.getState())
  }

  /** Periodic checks (startup delay, then every few hours) when enabled. */
  startAuto(firstDelayMs: number): void {
    this.stopAuto()
    if (!this.deps.prefs().autoCheck) return
    if (this.deps.mode === 'manual' && !this.deps.allowInsecure) return
    this.timers.push(setTimeout(() => void this.check(false), firstDelayMs))
    this.timers.push(setInterval(() => void this.check(false), CHECK_EVERY_MS))
  }

  stopAuto(): void {
    for (const t of this.timers) clearTimeout(t)
    this.timers = []
  }

  async check(userInitiated: boolean): Promise<UpdateState> {
    if (this.state.phase === 'checking' || this.state.phase === 'downloading') return this.getState()
    if (this.state.phase === 'ready' && !userInitiated) return this.getState()
    const previous = this.state.phase
    this.set({ phase: 'checking', error: null })
    try {
      const { owner, repo } = UPDATE_REPO
      const token = this.token
      const headers: Record<string, string> = {
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
        'User-Agent': `Financial-Intel/${this.deps.currentVersion}`,
        ...(token ? { Authorization: `Bearer ${token}` } : {})
      }
      const release = parseRelease(await fetchJson(this.deps.fetch, `${this.deps.apiBase}/repos/${owner}/${repo}/releases/latest`, headers))
      const lastCheckAt = (this.deps.now?.() ?? new Date()).toISOString()
      const info = { version: release.version, notes: release.notes, publishedAt: release.publishedAt, htmlUrl: release.htmlUrl }
      if (!isNewerVersion(release.version, this.deps.currentVersion)) {
        this.latest = null
        this.set({ phase: previous === 'ready' ? 'ready' : 'up-to-date', release: previous === 'ready' ? this.state.release : info, lastCheckAt })
        return this.getState()
      }
      this.latest = release
      const pending = this.deps.pending()
      if (previous === 'ready' && pending?.version === release.version) {
        this.set({ phase: 'ready', release: info, lastCheckAt })
        return this.getState()
      }
      this.set({ phase: 'available', release: info, lastCheckAt })
      this.deps.log('info', `update available ${release.version}`)
      if (this.deps.mode !== 'manual' && this.deps.prefs().autoDownload) void this.download().catch(() => undefined)
    } catch (e) {
      const lastCheckAt = (this.deps.now?.() ?? new Date()).toISOString()
      // 404 from the API: no release published, or a private repository that this computer may not see – without
      // a token GitHub answers as if it did not exist; with one, the token lacks access to it.
      const error = e instanceof HttpError && e.status === 404 && !this.token ? NO_RELEASES_VISIBLE : describeError(e, 'check', !!this.token)
      this.deps.log('warn', 'update check failed', e instanceof Error ? e.message : e)
      this.set({ phase: previous === 'ready' ? 'ready' : 'error', error, lastCheckAt })
    }
    return this.getState()
  }

  async download(): Promise<UpdateState> {
    if (this.downloading) {
      await this.downloading.catch(() => undefined)
      return this.getState()
    }
    this.downloading = this.doDownload().finally(() => {
      this.downloading = null
    })
    await this.downloading.catch(() => undefined)
    return this.getState()
  }

  private async doDownload(): Promise<void> {
    if (this.deps.mode === 'manual') {
      this.set({ phase: 'error', error: this.deps.modeNote ?? 'Tę kopię aplikacji trzeba zaktualizować ręcznie.' })
      return
    }
    if (!this.latest) {
      await this.check(true)
      if (!this.latest) return
    }
    const release = this.latest
    try {
      const asset = pickAsset(release, this.deps.mode)
      if (!asset) throw new Error(`Wydanie ${release.version} nie zawiera pliku dla tej wersji (${this.deps.mode === 'portable' ? 'portable' : 'instalator'}).`)
      // With a token (a private repository) the files come through the API; the token goes only to the API's own host.
      const token = this.token
      const fetchFile: FetchLike = token ? withToken(this.deps.fetch, token, `Financial-Intel/${this.deps.currentVersion}`) : this.deps.fetch
      const urlOf = (a: { url: string; apiUrl: string | null }): string => {
        if (!token) return a.url
        if (!a.apiUrl || !a.apiUrl.startsWith(`${this.deps.apiBase}/`)) throw new Error('Wydanie nie ma adresu pliku w API GitHuba – nie można go pobrać z tokenem.')
        return a.apiUrl
      }
      const sumsAsset = release.assets.find((a) => a.name === CHECKSUMS_ASSET)
      const assetUrl = urlOf(asset)
      const sumsUrl = sumsAsset ? urlOf(sumsAsset) : null
      for (const url of [assetUrl, ...(sumsUrl ? [sumsUrl] : [])]) {
        if (!url.startsWith('https://') && !this.deps.allowInsecure) throw new Error('Odrzucono adres pobierania bez HTTPS.')
      }
      const sums = sumsUrl ? parseChecksums(await fetchText(fetchFile, sumsUrl)) : null
      const sha256 = expectedSha256(asset, sums)
      const dest = this.stagedPathFor(asset.name)
      this.set({ phase: 'downloading', error: null, progress: { received: 0, total: asset.size } })
      const ready = existsSync(dest) && (await sha256File(dest)) === sha256
      if (!ready) {
        try {
          await fs.mkdir(dirname(dest), { recursive: true })
          await downloadVerified(fetchFile, assetUrl, dest, sha256, {
            expectedSize: asset.size,
            onProgress: (received, total) => {
              const now = Date.now()
              if (now - this.lastProgressEmit < 200 && received < total) return
              this.lastProgressEmit = now
              this.set({ progress: { received, total } })
            }
          })
        } catch (e) {
          const code = (e as NodeJS.ErrnoException).code
          if (this.deps.mode === 'portable' && (code === 'EACCES' || code === 'EPERM' || code === 'EROFS')) {
            throw new Error('Nie można zapisać nowej wersji obok pliku aplikacji (folder tylko do odczytu?). Pobierz ją ręcznie ze strony wydania.')
          }
          throw e
        }
      }
      const pending: PendingUpdate = { version: release.version, notes: release.notes, file: dest, sha256, mode: this.deps.mode }
      // In effect at once (AP-28): config.json refused for a while (an antivirus) keeps it in memory and writes it later –
      // the update is ready, never „nie udało się pobrać” while the next start would find it downloaded.
      await this.deps.savePending(pending).catch((e: unknown) => this.deps.log('warn', 'pobrana aktualizacja – zapis config.json nie udał się (ponawiany)', e instanceof Error ? e.message : e))
      this.staged = pending
      this.deps.log('info', `update ready ${release.version} (${dest})`)
      this.set({ phase: 'ready', progress: null, error: null })
    } catch (e) {
      this.deps.log('warn', 'update download failed', e instanceof Error ? e.message : e)
      const error = describeError(e, 'download', !!this.token)
      // A version downloaded before is still there (B122): it stays ready to install – the newer one later.
      const staged = this.staged
      if (staged && staged.version !== release.version && existsSync(staged.file)) {
        this.set({
          phase: 'ready',
          progress: null,
          release: { version: staged.version, notes: staged.notes, publishedAt: null, htmlUrl: `${RELEASES_PAGE}/tag/v${staged.version}` },
          error: `Nie udało się pobrać wersji ${release.version} (${error}) – na razie zainstaluje się pobrana wcześniej ${staged.version}.`
        })
        return
      }
      this.set({ phase: 'error', progress: null, error })
    }
  }

  async setPrefs(patch: Partial<UpdatePrefs>, autoDelayMs: number): Promise<UpdateState> {
    const prev = this.deps.prefs()
    const next = { ...prev, ...patch }
    await this.deps.savePrefs(next)
    if (next.autoCheck !== prev.autoCheck) next.autoCheck ? this.startAuto(autoDelayMs) : this.stopAuto()
    if (next.autoDownload && !prev.autoDownload && this.state.phase === 'available' && this.deps.mode !== 'manual') void this.download()
    this.deps.onState(this.getState())
    return this.getState()
  }

  /** „Zaktualizowano do wersji…” was shown: not said again (a window loaded anew); the version before stays known. */
  dismissNotice(): UpdateState {
    if (this.state.justUpdated) this.set({ justUpdated: { ...this.state.justUpdated, said: true } })
    return this.getState()
  }

  /** "Restart now": the app is about to quit; apply the update and start the new version. */
  requestRestart(): void {
    this.restartAfterQuit = true
    // Asked for by the user in a running app: no session is ending.
    this.installPostponed = false
  }

  /** Closing was cancelled (unsaved changes): a later normal close only installs, without restarting. */
  cancelRestart(): void {
    this.restartAfterQuit = false
  }

  get isReady(): boolean {
    return this.state.phase === 'ready'
  }

  /**
   * Windows is shutting down or logging off: the installer / swap helper could be killed half-way, so the
   * downloaded update waits for the next normal close.
   */
  postponeInstall(): void {
    this.installPostponed = true
  }

  /** The shutdown was cancelled (another application held it): the next close installs again. */
  resumeInstall(): void {
    this.installPostponed = false
  }

  /**
   * A start with Windows (hidden in the tray) with a checked version waiting (T1027, D84 C6): installs it at once – called
   * before anything is opened, so there are no unsaved changes and no quick entry – and the new version comes back hidden.
   * True = the installer / swap helper runs and waits for this process: the app must quit now. One try a version, noted
   * before it starts: a version that will not install stays ready with the ordinary banner instead of a loop of starts.
   */
  async installAtStart(): Promise<boolean> {
    const pending = this.staged
    if (!pending || !this.atStart || !this.deps.saveQuietTry || !existsSync(pending.file)) return false
    const { mode, portableFile, appProcess } = this.deps
    try {
      await this.deps.saveQuietTry(pending.version)
      if (mode === 'portable' && portableFile) this.deps.applyPortable({ ...this.swapParams(pending, portableFile), restart: true, quiet: true })
      else if (mode === 'installer' && this.deps.applyInstallerQuietly && appProcess)
        await this.deps.applyInstallerQuietly(pending.file, { version: pending.version, appProcess, logFile: this.updateLog })
      else return false
      this.applied = true
      this.stopAuto()
      this.deps.log('info', `installing update ${pending.version} at the start with Windows (${mode}, quiet)`)
      return true
    } catch (e) {
      this.deps.log('warn', `the update ${pending.version} was not installed at the start with Windows`, e instanceof Error ? e.message : e)
      this.deps.onState(this.getState())
      return false
    }
  }

  private get updateLog(): string {
    return join(this.deps.userDataDir, 'logs', 'update.log')
  }

  private swapParams(pending: PendingUpdate, target: string): PortableSwapParams {
    return { target, staged: pending.file, waitPids: this.deps.waitPids, restart: this.restartAfterQuit, logFile: this.updateLog, version: pending.version, appProcess: this.deps.appProcess }
  }

  /**
   * Called once while the app quits (after data was flushed and the folder closed). Starts the
   * installer / swap helper, which finish after this process has exited. Synchronous on purpose.
   */
  applyOnQuit(): boolean {
    this.stopAuto()
    if (this.applied) return false
    // Ready – or a newer one downloading, with the one downloaded before still there (B122).
    if (this.state.phase !== 'ready' && !(this.staged && existsSync(this.staged.file))) return false
    if (this.installPostponed) {
      this.deps.log('info', 'session ending - the update is installed at the next close')
      return false
    }
    const pending = this.state.phase === 'ready' ? this.deps.pending() : this.staged
    if (!pending || !existsSync(pending.file)) return false
    try {
      if (this.deps.mode === 'portable' && this.deps.portableFile) {
        this.deps.applyPortable(this.swapParams(pending, this.deps.portableFile))
      } else if (this.deps.mode === 'installer') {
        this.deps.applyInstaller(
          pending.file,
          this.restartAfterQuit,
          this.deps.appProcess ? { version: pending.version, appProcess: this.deps.appProcess, logFile: this.updateLog } : undefined
        )
      } else {
        return false
      }
      this.deps.log('info', `installing update ${pending.version} (${this.deps.mode}, restart=${this.restartAfterQuit})`)
      return true
    } catch (e) {
      this.deps.log('error', 'starting the update failed', e)
      return false
    }
  }
}
