/**
 * The phone's own settings (T307): the account and the folder, the sync (what waits, when it last went, a run now), the
 * ICT Trade Journal's folder on OneDrive (1.24.0, IP15 – found by the phone, read only; another chosen here), this phone's
 * name for the computers, the hidden amounts and the notifications planned ahead (IP0.4), what is set once outside the app
 * (`PhoneGuides`, 1.29.0). The sign-in expired: the banner „Zaloguj ponownie” of the window (`ReloginBanner`, T576) – never a
 * second button here.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useData } from '@renderer/store/data'
import { useIctj } from '@renderer/store/ictj'
import { setMachinePrefs, useMachine } from '@renderer/store/machine'
import { toast } from '@renderer/store/ui'
import { Panel, Segmented, cx } from '@renderer/components/ui'
import { ImportRemindDays } from '@renderer/features/settings/ImportRemind'
import { countLabel } from '@renderer/lib/format'
import type { NotifyPrefs } from '@shared/machine'
import { changeFolder, phoneIctj, phoneVersion, syncNow, syncNowText, usePhone } from '../phone'
import { usePhoneIctj } from '../ictj/phoneIctj'
import { phoneHost } from '../hostRef'
import { SignOutButton } from './SignOut'
import { EntryGuide, SignatureGuide } from './PhoneGuides'
import { setTextSize, TEXT_SIZES, textSizeOf, useTextSize } from '../textSize'

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-h-[40px] items-center gap-3 border-b border-line/60 py-1.5 last:border-b-0">
      <span className="flex-1 text-[13px] text-fg">{label}</span>
      <span className="flex shrink-0 items-center gap-2 text-[13px] text-muted">{children}</span>
    </div>
  )
}

/** `label` – its name for a screen reader (U-7, T693): the row's words are a span beside it, not its label. */
function Toggle({ on, onChange, label, testId }: { on: boolean; onChange: (v: boolean) => void; label: string; testId: string }) {
  return (
    <button
      role="switch"
      aria-checked={on}
      aria-label={label}
      className={cx('relative h-[26px] w-[46px] border transition-colors duration-150', on ? 'border-accent bg-accent-soft' : 'border-line-strong bg-raised')}
      onClick={() => onChange(!on)}
      data-testid={testId}
    >
      <span className={cx('absolute top-[3px] h-[18px] w-[18px] transition-[left] duration-150', on ? 'left-[23px] bg-accent' : 'left-[3px] bg-muted')} />
    </button>
  )
}

function syncText(state: string, pending: number): string {
  if (state === 'syncing') return 'trwa'
  if (state === 'offline') return 'brak sieci'
  if (state === 'auth') return 'zaloguj się ponownie'
  if (state === 'error') return 'błąd'
  return pending ? 'czeka na wysłanie' : 'aktualna'
}

/** „Synchronizuj teraz” ended: what its run came to (`syncNowText`). */
function sayDone(): void {
  const { text, kind } = syncNowText(usePhone.getState().sync)
  toast(text, kind)
}

const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString('pl-PL', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—')

/** The ICTTJ folder's line: where it is, or why none is read. */
function ictjFolderText(mode: string, path: string | null, auto: boolean, searching: boolean): string {
  if (searching) return 'szukam…'
  if (mode === 'folder' && path) return auto ? `${path} (znaleziony)` : path
  if (mode === 'none') return 'nie znaleziono'
  if (mode === 'off') return 'nie używany'
  return 'szukam po synchronizacji'
}

/**
 * ICT Trade Journal's folder on OneDrive (IP15, D109): what the phone reads – the payouts and the forecasts' scenarios, never
 * writing there; another folder typed, the search again, „Nie używaj” (the docking on a computer). A second tap repeats
 * nothing (one read and one search at a time; the same folder chosen again – the same choice).
 */
function IctjPanel({ focus }: { focus: boolean }) {
  const st = usePhoneIctj((s) => s)
  const snap = useIctj((s) => s.snap)
  const [typing, setTyping] = useState(false)
  const [typed, setTyped] = useState('')
  const box = useRef<HTMLDivElement>(null)
  // Opened from the docking's or the star map's link: the panel in view.
  useEffect(() => {
    if (focus) box.current?.scrollIntoView?.({ block: 'start' })
  }, [focus])
  // The last read that went through (the window hears of a read only when the folder changed); after a start – the kept one's.
  const readAt = st.okAt != null ? new Date(st.okAt).toISOString() : snap.readAt
  const read =
    snap.status === 'ok'
      ? `${when(readAt)} · ${countLabel(snap.entries.length, 'wpis', 'wpisy', 'wpisów')}, ${countLabel(snap.forecasts.length, 'scenariusz', 'scenariusze', 'scenariuszy')}`
      : st.reading
        ? 'czytam…'
        : (snap.message ?? '—')
  const use = async () => {
    if (await phoneIctj().choose(typed)) {
      setTyping(false)
      setTyped('')
    }
  }
  return (
    <div ref={box} data-testid="phone-ictj">
      <Panel title="Folder ICT Trade Journal">
        <Row label="Folder na OneDrive">
          <span className="max-w-[230px] text-right leading-snug text-fg [overflow-wrap:anywhere]" data-testid="phone-ictj-path">
            {ictjFolderText(st.mode, st.folder?.path ?? null, st.auto, st.searching)}
          </span>
        </Row>
        {st.mode === 'folder' && (
          <Row label="Odczyt">
            <span className={cx('max-w-[230px] text-right leading-snug', snap.status === 'ok' ? 'text-fg' : 'text-down')} data-testid="phone-ictj-state">
              {read}
            </span>
          </Row>
        )}
        {st.problem && (
          <p className="py-2 text-[12px] leading-snug text-down" data-testid="phone-ictj-problem">
            {st.problem}
          </p>
        )}
        {st.candidates.length > 1 && (
          <div className="flex flex-col gap-1.5 py-2" data-testid="phone-ictj-candidates">
            <p className="text-[12px] leading-snug text-muted">Na OneDrive jest kilka folderów ICT Trade Journal – wybierz ten, w którym pracuje ICTTJ:</p>
            {st.candidates.map((c) => (
              <button key={c.id} className="btn h-[44px] justify-start px-3 text-left text-[13px]" onClick={() => void phoneIctj().use(c)} data-testid="phone-ictj-candidate">
                {c.path}
              </button>
            ))}
          </div>
        )}
        {typing && (
          <div className="flex flex-col gap-2 py-2">
            <label className="label" htmlFor="phone-ictj-input">
              Folder z plikiem journal.json (ścieżka od głównego folderu OneDrive)
            </label>
            <input
              id="phone-ictj-input"
              className="input h-[44px] w-full text-[16px]"
              value={typed}
              placeholder="np. ICT Trade Journal"
              autoCapitalize="off"
              autoCorrect="off"
              onChange={(e) => setTyped(e.target.value)}
              data-testid="phone-ictj-input"
            />
            <div className="flex gap-2">
              <button className="btn btn-accent h-[44px] flex-1 justify-center text-[13px]" disabled={!typed.trim()} onClick={() => void use()} data-testid="phone-ictj-use">
                Użyj
              </button>
              <button
                className="btn h-[44px] flex-1 justify-center text-[13px]"
                onClick={() => {
                  setTyping(false)
                  setTyped('')
                }}
              >
                Anuluj
              </button>
            </div>
          </div>
        )}
        {st.message && (
          <p className="py-2 text-[12px] leading-snug text-down" data-testid="phone-ictj-message">
            {st.message}
          </p>
        )}
        {/* Two to a row: four words of a button never squeezed into one line of the phone. */}
        <div className="grid grid-cols-2 gap-2 pt-2" data-testid="phone-ictj-actions">
          {st.mode === 'folder' && (
            <button className="btn h-[44px] justify-center text-[13px]" disabled={st.reading} onClick={() => void phoneIctj().refreshNow()} data-testid="phone-ictj-refresh">
              Odczytaj teraz
            </button>
          )}
          <button className="btn h-[44px] justify-center text-[13px]" disabled={st.searching} onClick={() => void phoneIctj().search()} data-testid="phone-ictj-search">
            Szukaj ponownie
          </button>
          {!typing && (
            <button className="btn h-[44px] justify-center text-[13px]" onClick={() => setTyping(true)} data-testid="phone-ictj-change">
              Wpisz folder…
            </button>
          )}
          {st.mode === 'folder' && (
            <button className="btn h-[44px] justify-center text-[13px]" onClick={() => void phoneIctj().turnOff()} data-testid="phone-ictj-off">
              Nie używaj
            </button>
          )}
        </div>
        <p className="pt-2 text-[12px] leading-snug text-muted">
          Telefon tylko czyta z tego folderu wypłaty i zwroty (payouts) oraz scenariusze prognozy (forecasts) – nic tam nie zapisuje. Bez folderu podział wpływu zostaje na komputerze.
        </p>
      </Panel>
    </div>
  )
}

export function PhoneSettings({ focus = null }: { focus?: string | null } = {}) {
  const account = usePhone((s) => s.account)
  const folder = usePhone((s) => s.folder)
  const sync = usePhone((s) => s.sync)
  const conflicts = useData((s) => s.conflicts.length)
  const prefs = useMachine((s) => s.prefs)
  const textSize = useTextSize((s) => s.size)
  const [name, setName] = useState(() => phoneHost().machineName)
  const notify = (patch: Partial<NotifyPrefs>) => void setMachinePrefs({ notify: { ...prefs.notify, ...patch } })
  return (
    <div className="flex flex-col" data-testid="phone-settings">
      <Panel title="Synchronizacja z OneDrive">
        <Row label="Stan">
          <span className={cx(sync.state === 'error' || sync.state === 'auth' ? 'text-down' : 'text-fg')} data-testid="phone-sync-state">
            {syncText(sync.state, sync.pending)}
          </span>
        </Row>
        <Row label="Czeka na wysłanie">
          <span className="num text-fg" data-testid="phone-sync-pending">
            {sync.pending}
          </span>
        </Row>
        <Row label="Ostatnio">
          <span className="num">{when(sync.lastSync)}</span>
        </Row>
        {sync.message && <p className="py-2 text-[12px] leading-snug text-down">{sync.message}</p>}
        {sync.copies.length > 0 && (
          <p className="py-2 text-[12px] leading-snug text-accent" data-testid="phone-sync-copies">
            Ta sama rzecz zmieniła się w tym czasie na komputerze – wersja z telefonu jest obok jako kopia. Wybierz w Synchronizacji na komputerze.
          </p>
        )}
        {conflicts > 0 && (
          <p className="py-2 text-[12px] leading-snug text-down" data-testid="phone-conflicts">
            Konflikty w folderze: {conflicts} – rozstrzygnij je w Synchronizacji na komputerze.
          </p>
        )}
        {/* Done only when its run went through – else its reason (review of the whole phone, 1.24.0). */}
        <button className="btn mt-2 h-[40px] w-full text-[13px]" onClick={() => void syncNow().then(() => sayDone())} data-testid="phone-sync-now">
          Synchronizuj teraz
        </button>
      </Panel>
      <Panel title="Konto i folder">
        <Row label="Konto Microsoft">
          <span className="max-w-[180px] truncate text-fg">{account ?? '—'}</span>
        </Row>
        <Row label="Folder na OneDrive">
          <span className="text-fg">{folder?.path ?? '—'}</span>
        </Row>
        {/* „Wyloguj” asks first (T576): its question and „Anuluj” each on a line of their own; „Wyloguj” stays where it was (disabled) –
            „Inny folder” never grows under a double tap's second touch (U-4, T684). */}
        <div className="flex flex-wrap gap-2 pt-2">
          <button className="btn h-[40px] flex-1 justify-center text-[13px]" onClick={changeFolder}>
            Inny folder
          </button>
          <SignOutButton
            testId="phone-signout"
            className="btn h-[40px] flex-1 justify-center text-[13px]"
            danger="btn h-[40px] basis-full justify-center border-down/50 text-[13px] text-down"
            cancel="btn h-[40px] basis-full justify-center text-[13px]"
          />
        </div>
      </Panel>
      <IctjPanel focus={focus === 'ictj'} />
      <Panel title="Ten telefon">
        <label className="label mb-1 block" htmlFor="phone-machine">
          Nazwa dla komputerów (obecność, „zmienione przez”)
        </label>
        <input
          id="phone-machine"
          className="input h-[38px] w-full text-[13px]"
          value={name}
          maxLength={40}
          onChange={(e) => setName(e.target.value)}
          onBlur={() => void phoneHost().setMachineName(name).then(() => setName(phoneHost().machineName))}
          data-testid="phone-machine"
        />
        <Row label="Ukryj kwoty">
          <Toggle on={prefs.hideAmounts} onChange={(v) => void setMachinePrefs({ hideAmounts: v })} label="Ukryj kwoty" testId="phone-pref-hide" />
        </Row>
        <Row label="Ukrywaj kwoty przy starcie">
          <Toggle on={prefs.hideOnStart} onChange={(v) => void setMachinePrefs({ hideOnStart: v })} label="Ukrywaj kwoty przy starcie" testId="phone-pref-hide-start" />
        </Row>
        {/* T578: the whole screen grows with the text – the controls too, nothing wider than the screen; this phone's only. */}
        <div className="pt-2" data-testid="phone-text-size">
          <div className="mb-1.5 text-[13px] text-fg">Rozmiar tekstu</div>
          <Segmented
            value={String(textSize)}
            options={TEXT_SIZES.map((z) => ({ value: String(z), label: `${Math.round(z * 100)} %` }))}
            onChange={(v) => setTextSize(textSizeOf(v))}
            className="w-full [&>button]:min-h-[38px] [&>button]:text-[13px]"
            aria-label="Rozmiar tekstu"
            data-testid="phone-text-size-pick"
          />
          <p className="pt-1.5 text-[12px] leading-snug text-muted">Powiększa tekst i przyciski tylko na tym telefonie.</p>
        </div>
      </Panel>
      <Panel title="Powiadomienia">
        <Row label={prefs.notify.briefingTime ? `Poranne podsumowanie dnia (o ${prefs.notify.briefingTime})` : 'Poranne podsumowanie dnia (przy pierwszym otwarciu, po ciszy nocnej)'}>
          <input
            type="time"
            className="input h-[32px] w-[96px] text-[13px]"
            value={prefs.notify.briefingTime ?? ''}
            onChange={(e) => notify({ briefingTime: /^\d{2}:\d{2}$/.test(e.target.value) ? e.target.value : null })}
            aria-label="Godzina porannego podsumowania dnia"
            data-testid="phone-briefing-time"
          />
          {prefs.notify.briefingTime && (
            <button type="button" className="btn btn-ghost h-[32px] px-1.5 text-[11px]" onClick={() => notify({ briefingTime: null })} title="Powiadomienie przy pierwszym otwarciu po ciszy nocnej">
              przy otwarciu
            </button>
          )}
          <Toggle on={prefs.notify.briefing} onChange={(v) => notify({ briefing: v })} label="Poranne podsumowanie dnia" testId="phone-notify-briefing" />
        </Row>
        <Row label="Wieczorne dopisanie">
          <input type="time" className="input h-[32px] w-[96px] text-[13px]" value={prefs.notify.eveningTime} onChange={(e) => /^\d{2}:\d{2}$/.test(e.target.value) && notify({ eveningTime: e.target.value })} aria-label="Godzina wieczornego dopisania" data-testid="phone-notify-evening-time" />
          <Toggle on={prefs.notify.evening} onChange={(v) => notify({ evening: v })} label="Wieczorne dopisanie" testId="phone-notify-evening" />
        </Row>
        <Row label="Płatności i opłaty z Nadchodzących">
          <Toggle on={prefs.notify.asteroid} onChange={(v) => notify({ asteroid: v, cargo: v })} label="Płatności i opłaty z Nadchodzących" testId="phone-notify-radar" />
        </Row>
        <Row label="Raty pożyczek">
          <Toggle on={prefs.notify.loans} onChange={(v) => notify({ loans: v })} label="Raty pożyczek" testId="phone-notify-loans" />
        </Row>
        <Row label="Pozycje planowane (wydatki i terminy)">
          <Toggle on={prefs.notify.plans} onChange={(v) => notify({ plans: v })} label="Pozycje planowane (wydatki i terminy)" testId="phone-notify-plans" />
        </Row>
        <Row label="Przekroczenia i koniec przydziału na dziś">
          <Toggle on={prefs.notify.overrun} onChange={(v) => notify({ overrun: v, low: v })} label="Przekroczenia i koniec przydziału na dziś" testId="phone-notify-overrun" />
        </Row>
        <Row label="Podsumowanie tygodnia (w niedzielę od 18:00: wydatki tygodnia i salda do sprawdzenia)">
          <Toggle on={prefs.notify.week} onChange={(v) => notify({ week: v })} label="Podsumowanie tygodnia" testId="phone-notify-week" />
        </Row>
        {/* The budget's, not this phone's (D167, P4): the reminder's days and the line in „Do zrobienia”. */}
        <Row label="Przypomnij o imporcie z mBanku po tylu dniach (wspólne dla budżetu)">
          <ImportRemindDays className="[&>button]:min-h-[44px] [&>button]:min-w-[44px]" testId="phone-import-days" />
        </Row>
        <p className="pt-2 text-[12px] leading-snug text-muted">
          iPhone nie uruchamia aplikacji w tle: powiadomienia na najbliższy tydzień są planowane przy każdym otwarciu (dni z Nadchodzących o 9:00), reszta przychodzi, gdy aplikacja jest otwarta. W ciszy nocnej nic.
        </p>
      </Panel>
      <EntryGuide />
      <SignatureGuide />
      <div className="px-3 py-4 text-[12px] text-muted" data-testid="phone-version">
        Financial Intel {phoneVersion()} na telefonie · nowe wersje instaluje AltStore
      </div>
    </div>
  )
}
