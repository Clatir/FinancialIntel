/**
 * The rows of the list of matters (W1) – the same on Pulpit's card, on the whole screen and on the phone: the level's dot,
 * what it is and how much, a line about it, its answers (`matterActions.ts`). The text leads to where the matter is seen in
 * full; the explanation is in its tooltip. The detached window and „Do wiadomości” show the text alone (`MatterLeads`).
 */
import { useContext, useMemo, useState, type ReactNode } from 'react'
import type { Matter, MatterKind } from '@shared/calc/matters'
import { plnText, signedPln } from '../../components/fields'
import { IconMore } from '../../components/icons'
import { MenuButton } from '../../components/MenuButton'
import { CompactContext, cx } from '../../components/ui'
import { useOneClick, useRowsMoved } from '../../lib/oneClick'
import { useFolderLocked, useLockedReason } from '../../store/data'
import { useFleet } from '../../store/fleet'
import { BalanceCheck } from '../balances/BalanceCheck'
import { CashRepay } from '../household/CashRepay'
import { CoverDialog } from '../month/CoverDialog'
import { LootChoice, useLootOptions } from '../month/LootChoice'
import { openLootForm } from '../month/LootForm'
import { matterButtons, openMatter, type MatterButton, type MatterUi } from './matterActions'
import { TransferPairs } from './TransferPairs'

/** Why a matter is on the list and what its answers mean – in the row's tooltip, after its sentence. */
const HINT: Partial<Record<MatterKind, string>> = {
  fees: 'Opłata zostaje na liście, aż będzie jej płatność. Płatność zapisana przed dniem następnego terminu zamyka najpierw termin zaległy.',
  uncategorized: 'Wydatek bez kategorii liczy się do dziennego przydziału i nie trafia do żadnej koperty.',
  duplicates: 'Ta sama operacja wpisana ręcznie i z banku albo zapisana na dwóch komputerach.',
  corrections: 'To samo saldo potwierdzone na dwóch komputerach przed synchronizacją daje dwie korekty o tej samej kwocie. Dwie korekty z jednego komputera nie są zgłaszane.',
  returned: 'Import pliku w drugim formacie (lista operacji albo historia rachunku) zapisał usuniętą operację jako nową.',
  transfers: 'Przelew między kontami budżetu to jedna operacja z obiema stronami. Brakująca strona jest zgłaszana tylko po ostatnim potwierdzonym saldzie konta.',
  firewall: 'Dopłata do konta tradingowego, gdy bufor albo fundusz awaryjny nie są pełne, jest wbrew regule firewall.',
  advances: 'Zaliczka na przyszłość idzie w całości do depozytu i nie spłaca długu.',
  refunds: 'Zakupy opłacone pieniędzmi z bufora, których ta osoba jeszcze nie oddała.',
  correction: 'Saldo podane z banku różniło się od salda w aplikacji. Częsta przyczyna to zakup, którego nie wpisano.'
}

export const LevelDot = ({ level, className }: { level: Matter['level']; className?: string }) => (
  <span aria-hidden="true" className={cx('h-[6px] w-[6px] shrink-0 rounded-full', className, level === 'red' ? 'bg-down' : level === 'yellow' ? 'bg-warn' : 'bg-line-strong')} />
)

/**
 * Where the rows stand: 'card' – a narrow card, the answers under the text over its width; 'page' – the whole screen, the
 * answers at the right. The phone has one look for both.
 */
export type MatterPlace = 'card' | 'page'

interface RowProps {
  m: Matter
  place: MatterPlace
  /** The test ids' prefix: `<prefix>-item`, `-lead`, `-more` and each button's id. */
  prefix: string
  onOpen: (m: Matter) => void
}

/** The windows a list opens over the screen: the pairs of transfers, „Pokryj z koperty…”. */
function useMatterWindows(): { ui: MatterUi; windows: ReactNode } {
  const fleet = useFleet()
  const [pairs, setPairs] = useState(false)
  const [cover, setCover] = useState<string | null>(null)
  const ui = useMemo<MatterUi>(() => ({ pairs: () => setPairs(true), cover: setCover }), [])
  const windows = (
    <>
      {pairs && <TransferPairs onClose={() => setPairs(false)} />}
      {cover && fleet && <CoverDialog month={fleet.month} to={cover} fleet={fleet} onClose={() => setCover(null)} />}
    </>
  )
  return { ui, windows }
}

/** The rows with their answers. Nothing here in a detached window: it has no data of the folder and writes nothing. */
export function MatterList({ rows, place, prefix }: { rows: readonly Matter[]; place: MatterPlace; prefix: string }) {
  const { ui, windows } = useMatterWindows()
  const moved = useRowsMoved(rows.map((m) => m.key).join('\n'))
  const firstBalance = rows.find((m) => m.kind === 'balances')?.key
  return (
    <>
      <div className="flex flex-col" onClickCapture={moved}>
        {rows.map((m) => (
          <AnsweredRow key={m.key} m={m} place={place} prefix={prefix} ui={ui} heading={place === 'card' && m.key === firstBalance} />
        ))}
      </div>
      {windows}
    </>
  )
}

/** The rows as text only: each leads (`onOpen`) – „Do wiadomości”, the detached window. */
export function MatterLeads({ rows, place, prefix, onOpen = openMatter }: { rows: readonly Matter[]; place: MatterPlace; prefix: string; onOpen?: (m: Matter) => void }) {
  return (
    <div className="flex flex-col">
      {rows.map((m) => (
        <Frame key={m.key} m={m} place={place} prefix={prefix} onOpen={onOpen} />
      ))}
    </div>
  )
}

function AnsweredRow({ m, place, prefix, ui, heading }: Omit<RowProps, 'onOpen'> & { ui: MatterUi; heading: boolean }) {
  const compact = useContext(CompactContext)
  const open = () => openMatter(m, ui)
  if (m.kind === 'balances' && m.ref)
    return (
      <>
        {heading && <span className="border-t border-line pt-3 pb-0.5 text-[13px] text-muted first:border-t-0">Sprawdź salda z bankiem</span>}
        <div
          className={cx('border-line', heading ? 'pt-[11px]' : cx('border-t first:border-t-0', place === 'page' && !compact ? 'pt-[5px]' : 'pt-[11px]'), place === 'page' && !compact ? 'pb-1.5' : 'pb-[13px]')}
          data-testid={`${prefix}-item`}
          data-kind={m.kind}
          data-level={m.level}
          data-group={m.group}
        >
          <BalanceCheck accountId={m.ref} testId={`${prefix === 'briefing' ? 'bridge' : prefix}-balance`} mark={<LevelDot level={m.level} />} place={place} />
        </div>
      </>
    )
  if (m.kind === 'loot')
    return (
      <Frame m={m} place={place} prefix={prefix} onOpen={open} under>
        <LootAnswers />
      </Frame>
    )
  const { shown, more } = matterButtons(m)
  if (!shown.length && !more.length) return <Frame m={m} place={place} prefix={prefix} onOpen={open} />
  const wide = place === 'page' && !compact
  const answers = <Answers shown={shown} more={more} name={m.name} prefix={prefix} ui={ui} wide={wide} />
  return (
    <Frame m={m} place={place} prefix={prefix} onOpen={open}>
      {m.kind === 'refunds' && m.ref ? <CashRepay memberId={m.ref} testId={`${prefix}-refund`} fill={!wide} more={answers} /> : answers}
    </Frame>
  )
}

/** The ready splits of the surplus (A1); „Inaczej…” – the form in Plan miesiąca. */
function LootAnswers() {
  const options = useLootOptions()
  const locked = useFolderLocked()
  return options && <LootChoice options={options} readOnly={locked} compact onOther={() => openLootForm(options.month)} />
}

/** A row: the dot, the text that leads, `children` – its answers (`under` – always on their own line). */
function Frame({ m, place, prefix, onOpen, under = false, children }: RowProps & { under?: boolean; children?: ReactNode }) {
  const compact = useContext(CompactContext)
  const wide = place === 'page' && !compact
  // „Do wiadomości” is quieter: nothing of it waits.
  const tone = m.level === 'red' ? 'font-semibold text-down' : m.group === 'info' ? 'text-fg' : 'font-semibold text-fg-strong'
  const amount = m.amount != null && (
    <span className={cx('num shrink-0 whitespace-nowrap', tone, wide && 'ml-1')}>{m.kind === 'correction' || m.kind === 'corrections' ? signedPln(m.amount) : plnText(m.amount)} zł</span>
  )
  const name = <span className={cx('group-hover/lead:underline', tone)}>{m.name}</span>
  const text = (
    <>
      {wide ? (
        <span className="leading-5">
          {name} {amount}
        </span>
      ) : (
        <span className={cx('flex items-baseline justify-between gap-3 leading-5', compact && 'text-[15px]')}>
          <span className="line-clamp-2 min-w-0">{name}</span>
          {amount}
        </span>
      )}
      {m.detail && <span className={cx('mt-px block text-[13px] text-muted', compact ? 'leading-[18px]' : 'leading-[17px]')}>{m.detail}</span>}
      {/* Two copies of one purchase are written alike: a line's key is its place. */}
      {m.also.map((line, n) => (
        <span key={n} className={cx('block text-[13px] text-muted', compact ? 'leading-[18px]' : 'leading-[17px]')} data-testid={`${prefix}-item-also`}>
          {line}
        </span>
      ))}
    </>
  )
  const tip = [m.said, HINT[m.kind]].filter(Boolean).join('\n')
  const box = cx('min-w-0 flex-1 text-left', wide && children != null && !under && 'basis-[320px]')
  return (
    <div
      className={cx(
        'flex flex-wrap border-t border-line text-[14px] first:border-t-0',
        wide ? 'items-center gap-x-2 gap-y-1.5 pt-[5px] pb-1.5' : compact ? 'items-start gap-x-2.5 gap-y-2 pt-3 pb-3.5' : 'items-start gap-2 pt-[11px] pb-[13px]'
      )}
      data-testid={`${prefix}-item`}
      data-kind={m.kind}
      data-level={m.level}
      data-group={m.group}
    >
      <LevelDot level={m.level} className={cx('mt-[7px] self-start', !compact && 'mr-0.5')} />
      {/* Decided on a computer: it leads nowhere from the phone – a tap says the whole sentence (`PhoneTip`). */}
      {m.elsewhere ? (
        <div className={box} title={tip} data-testid={`${prefix}-text`}>
          {text}
        </div>
      ) : (
        // On the phone 44 px high: its text at the top, beside the dot.
        <button type="button" className={cx(box, 'group/lead rounded-lg', compact && 'flex flex-col justify-start')} onClick={() => onOpen(m)} title={compact ? undefined : tip} data-testid={`${prefix}-lead`}>
          {text}
        </button>
      )}
      {children != null && <div className={cx('flex flex-wrap', wide && !under ? 'ml-auto justify-end gap-2' : cx('basis-full', compact ? 'gap-2' : 'gap-1.5', under && wide && 'pl-4'))}>{children}</div>}
    </div>
  )
}

/** No narrower than its words: the buttons share a line while each fits, else go to the next one (the phone's 44 px rule would let them shrink). */
const FITS = { minWidth: 'fit-content' }

/** The buttons of a row and its „…”. In a narrow place they share its width; „…” never goes to the next line alone. */
function Answers({ shown, more, name, prefix, ui, wide }: { shown: MatterButton[]; more: MatterButton[]; name: string; prefix: string; ui: MatterUi; wide: boolean }) {
  const locked = useLockedReason()
  const once = useOneClick('matters')
  // What only opens a screen is not kept back by a click on another row's answer a moment before.
  const click = (b: MatterButton, e: { detail: number }) => (b.writes ? once(e, () => b.run(ui)) : void b.run(ui))
  const off = (b: MatterButton) => !!b.writes && !!locked
  const compact = useContext(CompactContext)
  const button = (b: MatterButton) => (
    <button
      key={b.id}
      type="button"
      className={cx('btn justify-center', !wide && 'h-auto min-h-8 flex-1 px-2 py-1 leading-5 whitespace-normal', b.main && 'border-accent font-semibold text-accent')}
      style={wide ? undefined : FITS}
      disabled={off(b)}
      title={off(b) ? locked! : b.hint}
      aria-label={`${b.label}: ${name}`}
      onClick={(e) => click(b, e)}
      data-testid={`${prefix}-${b.id}`}
    >
      {b.label}
    </button>
  )
  const menu = more.length > 0 && (
    <MenuButton
      items={more.map((b) => ({ label: b.label, hint: off(b) ? locked! : b.hint, testId: `${prefix}-${b.id}`, disabled: off(b), run: (e) => click(b, e) }))}
      testId={`${prefix}-more`}
      label={name}
      name={`Więcej: ${name}`}
      minWidth={220}
      className={cx('btn shrink-0 justify-center px-0 text-muted', compact ? 'w-11' : 'w-8', wide && 'btn-ghost')}
    >
      <IconMore size={16} />
    </MenuButton>
  )
  if (wide || shown.length < 2 || !menu)
    return (
      <>
        {shown.map(button)}
        {menu}
      </>
    )
  return (
    <>
      {shown.slice(0, -1).map(button)}
      {/* „…” with its gap, and what the first button has around its text (18 px): the two buttons are equally wide. */}
      <span className={cx('flex min-w-fit', compact ? 'flex-[1_1_70px] gap-2' : 'flex-[1_1_56px] gap-1.5')}>
        {button(shown.at(-1)!)}
        {menu}
      </span>
    </>
  )
}
