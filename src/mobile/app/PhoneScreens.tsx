/**
 * The phone's command screens (iE, IP18–IP22): Dowództwo, Wywiad and the budget's Ustawienia as the computers' screens in
 * one column (`CompactContext`), under the finger's rules of the whole phone window (`html[data-phone]` in `phone.css`: 44 pt targets). The start of the budget (IP21) is not here – it is the computer's: the wizard's
 * route says so. Ustawienia hold the budget's own tabs only (fi.json: the ship, the accounts, the categories, the layers
 * and the orders, the household); the folder, the backups, ICTTJ's program, the import's rules, the tray and the updates
 * are of a computer, this phone's own settings – ICTTJ's folder on OneDrive too (1.24.0, IP15) – are „Telefon” in „Więcej”.
 */
import { useEffect, useState, type ReactNode } from 'react'
import { CommandPage } from '@renderer/features/command/CommandPage'
import { IntelPage } from '@renderer/features/intel/IntelPage'
import { AccountsTab } from '@renderer/features/settings/AccountsTab'
import { CategoriesTab } from '@renderer/features/settings/CategoriesTab'
import { HouseholdTab } from '@renderer/features/settings/HouseholdTab'
import { LayersTab } from '@renderer/features/settings/MachineTabs'
import { SETTINGS_TABS, rememberSettingsTab } from '@renderer/features/settings/settingsNav'
import { Panel, NameInput, Field, cx } from '@renderer/components/ui'
import { DEFAULT_SHIP_NAME } from '@shared/schema'
import { navigate, commitActiveField, useUi, type SettingsTab } from '@renderer/store/ui'
import { updateSettings, useData, useFolderLocked } from '@renderer/store/data'

/** A small phone for the „Telefon” row of „Więcej” (the computers' icons have none). */
export function PhoneGlyph({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <rect x="4.5" y="1.8" width="7" height="12.4" rx="1.2" />
      <path d="M7 12.2h2" />
    </svg>
  )
}

/**
 * What a tap says in place of the pointer's hover: the text of the nearest `title` (or of an SVG's `<title>`) of what
 * was tapped – never of a control (a button, a field, a switch: its tap does its own work).
 */
export function tipOf(target: Element, root: Element): string | null {
  for (let el: Element | null = target; el && el !== root; el = el.parentElement) {
    if (el.matches('button, a, input, select, textarea, label, [role="button"], [role="radio"], [role="tab"], [role="switch"], [role="dialog"]')) return null
    const title = el.getAttribute('title')
    if (title) return title
    if (el instanceof SVGElement) {
      const inner = el.querySelector(':scope > title')?.textContent
      if (inner) return inner
    }
  }
  return null
}

/** How long a tip stays (a long one is read to its end): 4 s and 40 ms for each character over 60, 12 s at most. */
const tipMs = (text: string): number => Math.min(12_000, 4000 + Math.max(0, text.length - 60) * 40)

/**
 * The tip of a tapped title (a finger has no hover) over the whole screen of the phone: a tap on what has a `title`
 * says it above the bottom menu, with a „×”. One for every screen (`Shell`).
 */
export function PhoneTip({ children }: { children: ReactNode }) {
  const [tip, setTip] = useState<string | null>(null)
  useEffect(() => {
    if (!tip) return
    const t = setTimeout(() => setTip(null), tipMs(tip))
    return () => clearTimeout(t)
  }, [tip])
  return (
    <div className="contents" onClick={(e) => setTip(tipOf(e.target as Element, e.currentTarget))}>
      {children}
      {tip && (
        <div className="phone-tip" role="status" data-testid="phone-tip">
          <span className="min-w-0 flex-1">{tip}</span>
          <button type="button" className="shrink-0 px-3 text-[16px] leading-none text-muted" aria-label="Zamknij podpowiedź" onClick={() => setTip(null)} data-testid="phone-tip-close">
            ×
          </button>
        </div>
      )}
    </div>
  )
}

export const PhoneCommand = () => <CommandPage />

export const PhoneIntel = () => <IntelPage />

/** The budget's tabs of Ustawienia the phone has, in the computers' order and names. */
export const PHONE_SETTINGS_TABS: ReadonlyArray<{ id: SettingsTab; label: string }> = SETTINGS_TABS.filter((t) => ['general', 'accounts', 'categories', 'layers', 'household'].includes(t.id))

/** The ship's name – Ustawienia → Okręt (the computer's tab holds only this field). */
function ShipTab() {
  const shipName = useData((s) => s.fi?.settings.shipName ?? DEFAULT_SHIP_NAME)
  return (
    <Panel title="Okręt">
      <div className="flex flex-col gap-2">
        <Field label="Nazwa okrętu">
          <NameInput
            value={shipName}
            maxLength={40}
            emptyMessage="Okręt musi mieć nazwę."
            onChange={(name) => updateSettings((f) => ({ ...f, settings: { ...f.settings, shipName: name } }))}
            aria-label="Nazwa okrętu"
            data-testid="ship-name-input"
          />
        </Field>
        <p className="text-[11.5px] text-muted">Widać ją u góry i na Pulpicie. Wspólna dla wszystkich Twoich urządzeń (zapisana w fi.json).</p>
      </div>
    </Panel>
  )
}

/** Ustawienia of the budget: the tabs as chips over the tab's content (a deep link names its tab; a computer's tab says so). */
export function PhoneBudgetSettings() {
  const route = useUi((s) => s.route)
  const tab = route.page === 'settings' && route.tab ? route.tab : 'general'
  const phoneTab = PHONE_SETTINGS_TABS.some((t) => t.id === tab)
  useEffect(() => {
    if (phoneTab) rememberSettingsTab(tab)
  }, [tab, phoneTab])
  const fi = useData((s) => s.fi)
  const readOnly = useFolderLocked()
  if (!fi) return null
  return (
    <div data-testid="phone-budget-settings">
      <div className="flex flex-col" data-testid="page-settings">
        <div className="flex flex-col gap-1 border-b border-line px-3 py-2">
          <h1 className="text-[15px] font-medium text-fg-strong">Ustawienia</h1>
          <p className="text-[11.5px] leading-snug text-dim" data-testid="settings-autosave">
            Zmiany zapisują się od razu – po wyjściu z pola albo dotknięciu przełącznika.
          </p>
        </div>
        <div role="tablist" aria-label="Zakładki Ustawień" className="flex flex-wrap gap-1.5 border-b border-line px-3 py-2" data-testid="settings-tabs">
          {PHONE_SETTINGS_TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              onClick={() => {
                commitActiveField()
                navigate({ page: 'settings', tab: t.id })
              }}
              className={cx('border px-3 text-[13px]', tab === t.id ? 'border-accent bg-accent-soft text-accent' : 'border-line-strong text-muted')}
              data-testid={`settings-tab-${t.id}`}
            >
              {t.label}
            </button>
          ))}
        </div>
        {readOnly && (
          <p className="px-3 pt-2 text-[11.5px] text-accent" data-testid="settings-read-only">
            Folder jest tylko do odczytu – ustawienia budżetu można tylko oglądać.
          </p>
        )}
        <fieldset disabled={readOnly} className="flex min-w-0 flex-col gap-3 p-3" data-tab={tab}>
          {tab === 'general' && <ShipTab />}
          {tab === 'accounts' && <AccountsTab />}
          {tab === 'categories' && <CategoriesTab />}
          {tab === 'layers' && <LayersTab />}
          {tab === 'household' && <HouseholdTab />}
          {!phoneTab && (
            <p className="text-[13px] text-fg" data-testid="phone-settings-computer-only">
              Tej zakładki Ustawień nie ma na telefonie – folder danych, kopie zapasowe, import z banku, ICTTJ i aktualizacje ustawiasz na komputerze.
            </p>
          )}
        </fieldset>
        <p className="px-3 pb-4 text-[11.5px] leading-snug text-dim" data-testid="settings-computer-note">
          Folder danych, kopie zapasowe, import z banku, ICTTJ i aktualizacje ustawiasz na komputerze. Ustawienia tego telefonu (konto, synchronizacja, powiadomienia) są w „Więcej” → „Telefon”.
        </p>
      </div>
    </div>
  )
}

/** The wizard's route on the phone (IP21): the budget starts on a computer; the phone shows it once it runs and has synced. */
export function PhoneStartNote() {
  return (
    <div className="flex flex-col items-start gap-3 p-4 text-[13px]" data-testid="phone-start-note">
      <h1 className="text-[15px] font-medium text-fg-strong">Start budżetu jest na komputerze</h1>
      <p className="text-fg">
        Kreator startu (salda, pensja, warstwy budżetu, koperty) działa tylko w aplikacji na komputerze. Uruchom tam budżet – telefon pokaże go po synchronizacji przez OneDrive.
      </p>
      <button className="btn h-[44px] px-4 text-[13px]" onClick={() => navigate({ page: 'bridge' })} data-testid="phone-start-back">
        Wróć na Pulpit
      </button>
    </div>
  )
}
