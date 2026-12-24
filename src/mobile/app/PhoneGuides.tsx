/**
 * What the user sets once outside the app (1.29.0), step by step, in „Telefon”: the quick entry from the lock screen, the
 * action button or a triple tap on the phone's back (T2 – an address opened by a shortcut), and the renewal of AltStore's
 * signature (T4). Words of iOS as its Polish version has them, AltStore's in English, as it is; what may differ between
 * versions is said so. Nothing here asks the network or promises a day the app does not know. The same steps: `docs/iphone.md`.
 */
import { useId, useRef, useState, type ReactNode } from 'react'
import { Panel } from '@renderer/components/ui'
import { IconChevronDown, IconChevronRight, IconCopy } from '@renderer/components/icons'
import { toast } from '@renderer/store/ui'
import { copyTextOf } from '../copyText'
import { ENTRY_URL } from '../openUrl'

/** A part of a guide: its name, the steps under it once tapped. */
function Steps({ title, sub, children, testId }: { title: string; sub?: string; children: ReactNode; testId: string }) {
  const [open, setOpen] = useState(false)
  const id = useId()
  const Icon = open ? IconChevronDown : IconChevronRight
  return (
    <div className="border-b border-line/60 last:border-b-0">
      <button type="button" className="flex w-full items-center gap-3 py-2 text-left" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)} data-testid={testId}>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="text-[14px] text-fg-strong">{title}</span>
          {sub && <span className="text-[12px] text-muted">{sub}</span>}
        </span>
        <Icon size={16} className="shrink-0 text-muted" />
      </button>
      <div id={id} hidden={!open} className="pb-3 text-[14px] leading-snug text-fg" data-testid={`${testId}-steps`}>
        {children}
      </div>
    </div>
  )
}

const List = ({ children }: { children: ReactNode }) => <ol className="flex list-decimal flex-col gap-1.5 pl-5 marker:text-muted">{children}</ol>

/** „Wi-Fi” never broken at its hyphen. */
const Wifi = () => <span className="whitespace-nowrap">Wi-Fi</span>

/** The name the steps give the shortcut. */
const SHORTCUT = '„Szybki wpis”'

export function EntryGuide() {
  const address = useRef<HTMLSpanElement>(null)
  const copy = async () => {
    if (!address.current) return
    const ok = await copyTextOf(address.current)
    toast(ok ? 'Skopiowano adres.' : 'Nie udało się skopiować – przytrzymaj adres i wybierz „Kopiuj”.', ok ? 'success' : 'info', ok ? 3000 : 7000)
  }
  return (
    <Panel title="Skrót do wpisu" testId="phone-entry-guide">
      <p className="pb-1 text-[14px] leading-snug text-fg">
        Przycisk na ekranie blokady, przycisk czynności albo trzy stuknięcia w tył telefonu otwierają od razu szybki wpis. Najpierw raz dodaj skrót, potem wybierz, skąd ma się otwierać.
      </p>
      <div className="flex items-center gap-2 py-2">
        <span ref={address} className="min-w-0 flex-1 rounded-lg border border-line bg-raised px-3 py-2.5 text-[14px] text-fg-strong select-text [overflow-wrap:anywhere]" data-testid="phone-entry-address">
          {ENTRY_URL}
        </span>
        <button type="button" className="btn shrink-0 px-3 text-[14px]" onClick={() => void copy()} data-testid="phone-entry-copy">
          <IconCopy size={16} />
          Kopiuj
        </button>
      </div>
      <Steps title="Najpierw: skrót" sub="raz, w aplikacji Skróty" testId="phone-entry-shortcut">
        <List>
          <li>Dotknij wyżej „Kopiuj”.</li>
          <li>Otwórz aplikację Skróty i dotknij „+” w prawym górnym rogu.</li>
          <li>Dotknij „Dodaj czynność”, wyszukaj „Otwórz adresy URL” i wybierz ją.</li>
          <li>W polu adresu wklej skopiowany adres.</li>
          <li>Nazwij skrót, na przykład {SHORTCUT}, i dotknij „Gotowe”.</li>
        </List>
      </Steps>
      <Steps title="Ekran blokady" sub="iOS 18 i nowszy" testId="phone-entry-lock">
        <List>
          <li>Przytrzymaj ekran blokady, dotknij „Dostosuj” i wybierz ekran blokady.</li>
          <li>Na dole usuń minusem jeden z dwóch przycisków, na przykład latarkę, i dotknij plusa w jego miejscu.</li>
          <li>Na liście znajdź aplikację Skróty i jej przycisk otwierający skrót, a potem wskaż {SHORTCUT}.</li>
          <li>Dotknij „Gotowe”.</li>
        </List>
      </Steps>
      <Steps title="Przycisk czynności" sub="iPhone 15 Pro i nowsze modele z tym przyciskiem" testId="phone-entry-action">
        <List>
          <li>Otwórz Ustawienia → Przycisk czynności.</li>
          <li>Przesuwaj w bok, aż zobaczysz „Skrót”.</li>
          <li>Dotknij „Wybierz skrót” i wskaż {SHORTCUT}.</li>
        </List>
      </Steps>
      <Steps title="Trzy stuknięcia w tył telefonu" sub="iPhone 8 i nowsze" testId="phone-entry-back">
        <List>
          <li>Otwórz Ustawienia → Dostępność → Dotyk → Stuknięcie w tył.</li>
          <li>Wybierz „Trzykrotne stuknięcie”.</li>
          <li>W części ze skrótami zaznacz {SHORTCUT}. „Brak” wyłącza stukanie.</li>
        </List>
      </Steps>
      <p className="pt-2 text-[12px] leading-snug text-muted">Skrót tylko otwiera wpis – sam niczego nie zapisuje. Zablokowany telefon najpierw poprosi o odblokowanie.</p>
    </Panel>
  )
}

export function SignatureGuide() {
  return (
    <Panel title="Podpis AltStore" testId="phone-signature-guide">
      <p className="pb-1 text-[14px] leading-snug text-fg">
        Aplikacja z AltStore działa 7 dni od podpisania. Potem przestaje się otwierać, dopóki nie odnowisz podpisu – dane zostają. Odnawianie ustawiasz raz, w Skrótach.
      </p>
      <Steps title="Codzienne odnawianie w Skrótach" sub="iOS 17 i nowszy" testId="phone-signature-auto">
        <List>
          <li>Otwórz aplikację Skróty, kartę „Automatyzacja”, i dodaj nową automatyzację.</li>
          <li>Wybierz porę dnia i „Codziennie” – godzinę, o której telefon zwykle jest w domu, w sieci <Wifi />.</li>
          <li>Wybierz uruchamianie bez pytania. W starszym iOS: wyłącz „Pytaj przed uruchomieniem”.</li>
          <li>Jako czynność dodaj „Refresh All Apps” aplikacji AltStore i dotknij „Gotowe”.</li>
        </List>
        <p className="pt-2 text-[13px] leading-snug text-muted">Automatyzację możesz w każdej chwili wyłączyć w Skrótach. Ręcznie: AltStore → My Apps → Refresh All.</p>
      </Steps>
      <Steps title="Ostrzeżenie dzień wcześniej" sub="powiadomienia AltStore" testId="phone-signature-notify">
        <p>Otwórz Ustawienia → Powiadomienia → AltStore i włącz powiadomienia. Dzień przed końcem podpisu ostrzega sam AltStore. Ta aplikacja nie zna tej daty.</p>
      </Steps>
      <Steps title="Czego potrzebuje odnowienie" sub="Wi-Fi i komputer albo jednorazowe przygotowanie" testId="phone-signature-needs">
        <ul className="flex list-disc flex-col gap-1.5 pl-5 marker:text-muted">
          <li>Z komputerem: włączony komputer z uruchomionym AltServerem, w tej samej sieci <Wifi /> co telefon.</li>
          <li>
            Bez komputera: AltStore 2.3 albo nowszy i iOS 17.4 albo nowszy. Raz, przy komputerze, przejdź w AltStore → Settings → „Set up Remote AltServer…” (parowanie i aplikacja LocalDevVPN). Potem do odnowienia
            wystarczy <Wifi /> i włączone połączenie LocalDevVPN.
          </li>
        </ul>
        <p className="pt-2 text-[13px] leading-snug text-muted">Gdy o wybranej godzinie tych warunków nie ma, podpis się nie odnowi – następna próba dzień później.</p>
      </Steps>
    </Panel>
  )
}
