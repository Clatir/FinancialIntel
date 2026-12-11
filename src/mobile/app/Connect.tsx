/**
 * The phone's connecting screens (T307): the Microsoft account (the app registration's client id), the OneDrive folder
 * of the data and its first copy.
 *
 * G5-1 (the review of 1.24.0): the folder's screen reached by „Inny folder” has „Wróć” – also offline (U-4, T683); the first copy
 * broken off offers „Wyloguj” beside „Spróbuj ponownie” and „Inny folder” (H-1, T680); the copy gone from the phone's storage is said,
 * fetched again with „Pobierz ponownie” (T-4, D112 Q10, T682).
 *
 * The review R1 of G5: the folder's field named for a screen reader; „Spróbuj ponownie” of a first copy OneDrive asked to wait (429 / 503,
 * `Retry-After`) is off till the wait's end, its time beside it (`throttledText`). R2: it comes back on also when its timer fired early.
 */
import { useEffect, useState, type ReactNode } from 'react'
import { DEFAULT_FOLDER, MEMORY_ONLY_TEXT, backFromFolder, changeFolder, chooseFolder, copyGoneText, retryFirstSync, signIn, throttledText, usePhone } from '../phone'
import { SignOutButton } from './SignOut'
import { whenPassed } from './until'

function Frame({ step, title, children }: { step?: string; title: string; children: ReactNode }) {
  return (
    <div className="phone-safe flex h-full flex-col overflow-auto bg-bg px-5 py-8" data-testid="phone-connect">
      <div className="mb-6">
        <div className="text-[18px] font-semibold tracking-wide text-fg-strong">Financial Intel</div>
        <div className="text-[13px] text-muted">na telefonie · te same dane co na komputerze</div>
      </div>
      <MemoryOnlyBanner className="mb-3 border border-down/40 p-3 text-[13px] leading-snug text-down" />
      <div className="border border-line bg-panel p-4">
        {step && <div className="label mb-1">{step}</div>}
        <h1 className="mb-3 text-[15px] font-semibold text-fg-strong">{title}</h1>
        {children}
      </div>
    </div>
  )
}

/**
 * The copy in memory only (the phone's database did not open – review R1, adapted from RegulatedDay src/mobile/app/Connect.tsx
 * @ eb54cd3): said on every screen – the connecting ones and the window's – for as long as the app runs.
 */
export function MemoryOnlyBanner({ className }: { className: string }) {
  const on = usePhone((s) => s.memoryOnly)
  return on ? (
    <p className={className} role="alert" data-testid="phone-memory-only">
      {MEMORY_ONLY_TEXT}
    </p>
  ) : null
}

function Message() {
  const message = usePhone((s) => s.message)
  return message ? (
    <p className="mt-3 text-[13px] leading-snug text-down" data-testid="phone-message">
      {message}
    </p>
  ) : null
}

export function Splash({ text }: { text: string }) {
  return (
    <div className="flex h-full items-center justify-center bg-bg text-[13px] text-muted" data-testid="phone-splash">
      {text}
    </div>
  )
}

export function SignInScreen() {
  const stored = usePhone((s) => s.clientId)
  const busy = usePhone((s) => s.busy)
  const [clientId, setClientId] = useState(stored)
  return (
    <Frame step="Krok 1 z 2" title="Konto Microsoft z OneDrive">
      <p className="mb-3 text-[13px] leading-snug text-fg">
        Zaloguj się kontem, na którego OneDrive jest folder danych Financial Intel. Telefon czyta i zapisuje ten sam folder co komputer.
      </p>
      <label className="label mb-1 block" htmlFor="phone-client-id">
        Identyfikator aplikacji (klienta) z Microsoft Entra
      </label>
      <input
        id="phone-client-id"
        className="input mb-3 h-[40px] w-full text-[13px]"
        value={clientId}
        onChange={(e) => setClientId(e.target.value)}
        placeholder="0a1b2c3d-…"
        autoCapitalize="off"
        autoCorrect="off"
        spellCheck={false}
        data-testid="phone-client-id"
      />
      <button className="btn btn-accent h-[44px] w-full text-[14px]" disabled={busy} onClick={() => void signIn(clientId)} data-testid="phone-signin">
        {busy ? 'Logowanie…' : 'Zaloguj w Microsoft'}
      </button>
      <Message />
      <p className="mt-4 text-[12px] leading-snug text-muted">
        Identyfikator dostajesz przy rejestracji aplikacji w portalu Azure (raz, na swoim koncie) – kroki w instrukcji „Financial Intel na iPhonie”. Nie jest tajny; hasło wpisujesz tylko na stronie Microsoft.
      </p>
    </Frame>
  )
}

/**
 * The account and „Wyloguj” under a connecting screen – signed in whenever it shows, also when Microsoft did not say who (review R3 of
 * 1.22.0: a copy left over asks to sign out).
 */
function AccountLine() {
  const account = usePhone((s) => s.account)
  return (
    <p className="mt-4 text-[12px] text-muted">
      {account && (
        <>
          Konto: <span className="text-fg">{account}</span> ·{' '}
        </>
      )}
      <SignOutButton testId="phone-signout" label={account ? 'wyloguj' : 'Wyloguj'} className="text-accent underline disabled:opacity-50" danger="ml-3 text-down underline" cancel="ml-3 text-accent underline" />
    </p>
  )
}

export function FolderScreen() {
  const current = usePhone((s) => s.folder)
  const busy = usePhone((s) => s.busy)
  // Reached by „Inny folder” (U-4, T683): back to the window or the first copy's screen – the folder as it was, no network needed.
  const back = usePhone((s) => s.folderBack != null)
  const [path, setPath] = useState(current?.path ?? DEFAULT_FOLDER)
  return (
    <Frame step="Krok 2 z 2" title="Folder danych na OneDrive">
      <p className="mb-3 text-[13px] leading-snug text-fg">
        Nazwa folderu od głównego folderu OneDrive – ta sama, którą wybrałeś w aplikacji na komputerze (Ustawienia → Folder i kopie).
      </p>
      <input
        className="input mb-3 h-[40px] w-full text-[13px]"
        value={path}
        onChange={(e) => setPath(e.target.value)}
        autoCapitalize="off"
        autoCorrect="off"
        spellCheck={false}
        aria-label="Folder danych na OneDrive"
        data-testid="phone-folder"
      />
      <div className="flex gap-2">
        {back && (
          <button className="btn h-[44px] min-w-0 flex-1 text-[14px]" disabled={busy} onClick={backFromFolder} data-testid="phone-folder-back">
            Wróć
          </button>
        )}
        <button className="btn btn-accent h-[44px] min-w-0 flex-[2] text-[14px]" disabled={busy} onClick={() => void chooseFolder(path)} data-testid="phone-folder-connect">
          {busy ? 'Sprawdzanie…' : 'Połącz z folderem'}
        </button>
      </div>
      <Message />
      <AccountLine />
    </Frame>
  )
}

/** The whole copy gone from the phone's storage (T-4, D112 Q10, T682): what is lost, „Pobierz ponownie” – never copied anew unseen. */
function CopyGoneScreen() {
  const folder = usePhone((s) => s.folder)
  return (
    <Frame title="Kopia folderu zniknęła">
      <p className="mb-3 text-[13px] leading-snug text-fg" data-testid="phone-copy-gone">
        {copyGoneText(folder?.path ?? '')}
      </p>
      <div className="flex gap-2">
        <button className="btn btn-accent h-[44px] min-w-0 flex-1 text-[14px]" onClick={() => void retryFirstSync()} data-testid="phone-copy-gone-retry">
          Pobierz ponownie
        </button>
        <button className="btn h-[44px] min-w-0 flex-1 text-[14px]" onClick={changeFolder}>
          Inny folder
        </button>
      </div>
      <AccountLine />
    </Frame>
  )
}

/**
 * True till `until` (ms; null – no wait): the screen is drawn again once it passed – a timer that fired early is armed again (`whenPassed`,
 * review R2 of G5), never a button left off.
 */
function useUntil(until: number | null): boolean {
  const [, redraw] = useState(0)
  useEffect(() => (until == null ? undefined : whenPassed(until, () => redraw((n) => n + 1))), [until])
  return until != null && Date.now() < until
}

export function FirstSyncScreen() {
  const gone = usePhone((s) => s.copyGone)
  return gone ? <CopyGoneScreen /> : <FirstCopyScreen />
}

function FirstCopyScreen() {
  const sync = usePhone((s) => s.sync)
  const folder = usePhone((s) => s.folder)
  const clientId = usePhone((s) => s.clientId)
  const busy = usePhone((s) => s.busy)
  // The first copy's failure – or a sign-in's that failed after it (another account).
  const message = usePhone((s) => s.message)
  // OneDrive asked to wait (review R1 of G5): „Spróbuj ponownie” off till then, the time beside it.
  const until = usePhone((s) => s.throttledUntil)
  const waiting = useUntil(until)
  const failed = sync.state === 'error' || sync.state === 'offline' || sync.state === 'auth'
  // The sign-in expired (T576): signing in again goes on with the copy – a retry would fail the same way.
  const auth = sync.state === 'auth'
  const p = sync.progress
  const pct = p && p.total ? Math.round((p.done / p.total) * 100) : 0
  return (
    <Frame title={failed ? 'Pobieranie przerwane' : 'Pierwsza kopia folderu'}>
      <p className="mb-3 text-[13px] leading-snug text-fg">
        {failed
          ? auth
            ? 'Pobrane pliki zostają na telefonie – po zalogowaniu pobieranie dokończy resztę.'
            : 'Pobrane pliki zostają na telefonie – pobieranie wznowi się samo po powrocie sieci albo po „Spróbuj ponownie”.'
          : `Telefon pobiera folder „${folder?.path ?? ''}” z OneDrive. Przy dużej historii trwa to kilka minut; potem działa także bez sieci.`}
      </p>
      {!failed && (
        <div data-testid="phone-first-sync">
          <div className="mb-1 h-[6px] w-full bg-raised">
            <div className="h-full bg-accent transition-[width] duration-150" style={{ width: `${pct}%` }} />
          </div>
          <div className="num text-[12px] text-muted" data-testid="phone-first-sync-count">
            {p && p.total ? `${p.done} z ${p.total} plików` : 'Lista plików…'}
          </div>
        </div>
      )}
      {failed && (
        <>
          <p className="mb-3 text-[13px] text-down" data-testid="phone-message">
            {message ?? sync.message}
          </p>
          <div className="flex gap-2">
            {auth ? (
              <button className="btn btn-accent h-[44px] flex-1 text-[14px]" disabled={busy} onClick={() => void signIn(clientId)} data-testid="phone-signin-again">
                {busy ? 'Logowanie…' : 'Zaloguj ponownie'}
              </button>
            ) : (
              <button
                className="btn btn-accent h-[44px] flex-1 text-[14px]"
                disabled={waiting}
                aria-describedby={waiting ? 'phone-retry-wait' : undefined}
                onClick={() => void retryFirstSync()}
                data-testid="phone-retry"
              >
                Spróbuj ponownie
              </button>
            )}
            <button className="btn h-[44px] flex-1 text-[14px]" onClick={changeFolder}>
              Inny folder
            </button>
          </div>
          {waiting && !auth && until != null && (
            <p id="phone-retry-wait" className="mt-2 text-[13px] leading-snug text-muted" data-testid="phone-retry-wait">
              {throttledText(until)}
            </p>
          )}
          {/* No copy under way now: signing out is at once (H-1, T680 – the copy broken off at a start offers the way out too). */}
          <AccountLine />
        </>
      )}
    </Frame>
  )
}
