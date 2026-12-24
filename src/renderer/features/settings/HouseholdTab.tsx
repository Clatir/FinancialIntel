import { useState } from 'react'
import { warsawNow } from '@shared/calc/dates'
import { balanceOf, balanceText } from '@shared/calc/household'
import { inflowOf, type HouseholdMember, type MemberInflow } from '@shared/schema'
import { useData, useFolderLocked } from '../../store/data'
import { useFleet, useHousehold } from '../../store/fleet'
import { AmountField, DateField, plnText } from '../../components/fields'
import { IconPlus } from '../../components/icons'
import { NameInput, Panel, Segmented, Toggle, cx } from '../../components/ui'
import { plDate } from '../../lib/format'
import { useTapOnce } from '../../lib/useTapGuard'
import { addBankName, addMember, patchMember, removeBankName, setAssignFrom, setHouseholdSince, useMembers, withOpeningPart } from '../household/actions'
import { useFocusRecord } from '../../components/focus'

const INFLOW_OPTIONS: Array<{ value: MemberInflow; label: string }> = [
  { value: 'ask', label: 'pytaj' },
  { value: 'advance', label: 'zaliczka' },
  { value: 'income', label: 'przychód' }
]

/**
 * Ustawienia → Domownicy (D80): who finances purchases and pays ahead – their names in the bank (the import knows their
 * transfers by them) and what their money beyond their debt is. Deleting = archiving: their balance still counts.
 */
export function HouseholdTab() {
  const members = useMembers()
  const readOnly = useFolderLocked()
  // Opened from the palette (F19): the member marked.
  useFocusRecord('member')
  const tap = useTapOnce()
  const names = new Set(members.map((m) => m.name.toLowerCase()))
  return (
    <Panel
      title="Domownicy"
      actions={
        <button
          className="btn"
          disabled={readOnly}
          onClick={() =>
            tap('member-add', () => {
              let name = 'Domownik'
              for (let i = 2; names.has(name.toLowerCase()); i++) name = `Domownik ${i}`
              addMember(name)
            })
          }
          data-testid="member-add"
        >
          <IconPlus size={12} /> Domownik
        </button>
      }
    >
      <p className="mb-2 text-[12px] text-muted">
        Wydatek, który finansuje domownik (cały albo część paragonu), nie zjada budżetu i nie jest Twoim kosztem: najpierw bierze z jego zaliczki, resztę
        pożycza bufor płynności, aż odda. Jego wpłata najpierw wyrównuje to, co ma oddać, reszta to zaliczka albo przychód. Zakupy oznaczone dawnym „do
        zwrotu” należą do pierwszej osoby z listy – zmień jej imię, jeśli to konkretna osoba.
      </p>
      <SinceRow />
      <AssignFromRow />
      <div className="flex flex-col">
        {members.map((m) => (
          <MemberRow key={m.id} m={m} taken={names} others={members.filter((x) => x.id !== m.id && !x.archived)} />
        ))}
      </div>
    </Panel>
  )
}

/** From which day a member's money pays back only the purchases it names (D91); before it – the oldest too. */
function AssignFromRow() {
  const assignFrom = useData((s) => s.fi?.settings.household.assignFrom)
  const readOnly = useFolderLocked()
  return (
    <div className="mb-2 flex flex-wrap items-center gap-2 border-b border-line/70 pb-2 text-[12px]" data-testid="household-assign-row">
      <span className="text-fg-strong">Zwrot spłaca wskazany zakup od:</span>
      {assignFrom ? (
        <>
          <DateField className="w-[104px]" value={assignFrom} onChange={(d) => !readOnly && d && setAssignFrom(d)} aria-label="Zwroty przypisywane od" data-testid="household-assign-from" />
          <button type="button" className="text-dim hover:text-fg-strong" disabled={readOnly} onClick={() => setAssignFrom(null)} data-testid="household-assign-all">
            dla wszystkich zwrotów
          </button>
        </>
      ) : assignFrom === null ? (
        <>
          <span data-testid="household-assign-none">wszystkich zwrotów</span>
          <button type="button" className="text-dim hover:text-fg-strong" disabled={readOnly} onClick={() => setAssignFrom(warsawNow().date)} data-testid="household-assign-today">
            od dziś
          </button>
        </>
      ) : (
        <span className="text-dim">ustawi się przy pierwszym otwarciu folderu</span>
      )}
      <span className="basis-full text-muted">
        Zwrot domownika (także jego część w przelewie innej osoby) spłaca zakupy, które wskazuje – sam, gdy kwota pasuje pewnie, inaczej czeka na liście
        „Do zrobienia” na przypisanie. Wcześniejsze zwroty spłacają też najstarsze zakupy, jak dotąd.
      </span>
    </div>
  )
}

/**
 * The settlements' start (D81): the members' balances count from it – what they owed or had paid ahead before goes in as
 * their opening balance; their money before it is not income.
 */
function SinceRow() {
  const since = useData((s) => s.fi?.settings.household.since)
  const fleet = useFleet()
  const budgetStart = fleet?.start ?? null
  // Dated before the start, added after the balances on it were set (B14): they count right after them.
  const late = fleet?.household.late.length ?? 0
  const readOnly = useFolderLocked()
  return (
    <div className="mb-2 flex flex-wrap items-center gap-2 border-y border-line/70 py-2 text-[12px]" data-testid="household-since-row">
      <span className="text-fg-strong">Rozliczenia od:</span>
      {since ? (
        <>
          <DateField className="w-[104px]" value={since} onChange={(d) => !readOnly && setHouseholdSince(d)} aria-label="Rozliczenia od" data-testid="household-since" />
          <button type="button" className="text-dim hover:text-fg-strong" disabled={readOnly} onClick={() => setHouseholdSince(null)} data-testid="household-since-budget">
            od startu budżetu
          </button>
        </>
      ) : (
        <>
          <span className="num" data-testid="household-since-none">
            startu budżetu{budgetStart ? ` (${plDate(budgetStart)})` : ''}
          </span>
          <button type="button" className="text-accent hover:underline" disabled={readOnly} onClick={() => setHouseholdSince(warsawNow().date)} data-testid="household-since-today">
            od dziś
          </button>
        </>
      )}
      {/* The engine never settles before the budget's start (N47): a date before it said with the day that counts. */}
      {since && budgetStart && since < budgetStart && (
        <span className="basis-full text-warn" data-testid="household-since-before-start">
          Data sprzed startu budżetu – rozliczenia liczą się od startu ({plDate(budgetStart)}).
        </span>
      )}
      <span className="basis-full text-muted">
        Wcześniejsze przelewy domowników nie są Twoim przychodem. To, co ktoś był winien albo wpłacił z góry przed tą datą, wpisz niżej jako jego saldo na start.
      </span>
      {late > 0 && (
        <span className="basis-full text-muted" data-testid="household-since-late">
          Sprzed tej daty, ale spoza sald na start (dopisane później – np. z późniejszego importu z banku – albo zmienione): {late}{' '}
          {late === 1 ? 'operacja' : late % 10 >= 2 && late % 10 <= 4 && (late % 100 < 12 || late % 100 > 14) ? 'operacje' : 'operacji'} – liczą się zaraz po saldach na start; saldo na start
          wpisz bez nich.
        </span>
      )}
    </div>
  )
}

/**
 * A member's balance at the settlements' start (D81): what they owed then and what they had paid ahead – both at once
 * (D139: „Rozliczenia od” moved keeps a debt beside an advance, T354), each field its own part only – as the start
 * wizard's two fields (never the other one zeroed without a word).
 */
function OpeningField({ m }: { m: HouseholdMember }) {
  const set = (part: 'owed' | 'deposit', amount: number | null) => patchMember(m.id, { opening: withOpeningPart(m.opening, part, amount ?? 0) })
  return (
    <span className="flex flex-wrap items-center gap-2" data-testid="member-opening-fields">
      <span className="text-muted">Na start rozliczeń:</span>
      <label className="flex items-center gap-1.5 text-muted">
        <span>ma oddać</span>
        <AmountField
          className="w-[100px]"
          value={m.opening.owed || null}
          allowEmpty
          placeholder="0,00"
          onChange={(v) => set('owed', v)}
          aria-label={`${m.name} ma oddać na start rozliczeń`}
          data-testid="member-opening"
        />
      </label>
      <label className="flex items-center gap-1.5 text-muted">
        <span>zaliczka</span>
        <AmountField
          className="w-[100px]"
          value={m.opening.deposit || null}
          allowEmpty
          placeholder="0,00"
          onChange={(v) => set('deposit', v)}
          aria-label={`${m.name} zaliczka na start rozliczeń`}
          data-testid="member-opening-deposit"
        />
      </label>
    </span>
  )
}

function MemberRow({ m, taken, others }: { m: HouseholdMember; taken: Set<string>; others: readonly HouseholdMember[] }) {
  const ledger = useHousehold()
  const [bankName, setBankName] = useState('')
  const tap = useTapOnce()
  const b = ledger ? balanceOf(ledger, m.id) : null
  const add = () => {
    if (addBankName(m.id, bankName)) setBankName('')
  }
  return (
    <div className={cx('flex flex-col gap-1.5 border-b border-line/70 py-2 last:border-b-0', m.archived && 'opacity-60')} data-testid="member-row" data-name={m.name} data-focus={`member:${m.id}`}>
      <div className="flex flex-wrap items-center gap-2">
        <NameInput
          className="w-[160px]"
          value={m.name}
          maxLength={40}
          emptyMessage="Domownik musi mieć imię."
          validate={(name) => (name.toLowerCase() !== m.name.toLowerCase() && taken.has(name.toLowerCase()) ? 'Taki domownik już jest.' : null)}
          onChange={(name) => patchMember(m.id, { name })}
          aria-label="Imię domownika"
          data-testid="member-name"
        />
        <span className="text-[12px] text-muted">reszta wpłaty ponad to, co ma oddać:</span>
        <Segmented size="sm" value={inflowOf(m)} onChange={(inflow) => patchMember(m.id, { inflow })} options={INFLOW_OPTIONS} aria-label="Reszta wpłaty domownika" />
        <span className="flex-1" />
        {b && (b.owed > 0 || b.deposit > 0) && (
          <span className={cx('num text-[12px]', b.owed > 0 ? 'text-warn' : 'text-muted')} data-testid="member-balance">
            {/* Both at once (AF-16). */}
            {balanceText(b, plnText)}
          </span>
        )}
        {b && b.unassigned.length > 0 && (
          <span className="num text-[12px] text-warn" data-testid="member-unassigned">
            do przypisania {plnText(b.unassigned.reduce((a, u) => a + u.amount, 0))} zł
          </span>
        )}
        <Toggle checked={m.archived} onChange={(archived) => tap(`member-archive:${m.id}`, () => patchMember(m.id, { archived }))} label="archiwum" data-testid="member-archived" />
      </div>
      <div className="flex flex-wrap items-center gap-1.5 text-[12px]">
        <span className="text-muted">Nazwy w banku:</span>
        {m.bankNames.map((n) => (
          <span key={n} className="flex items-center gap-1 rounded-md border border-line px-1.5 py-[1px]" data-testid="member-bank-name">
            {n}
            <button type="button" className="text-dim hover:text-down" onClick={() => removeBankName(m.id, n)} aria-label={`Usuń ${n}`}>
              ×
            </button>
          </span>
        ))}
        <input
          className="input w-[200px]"
          value={bankName}
          onChange={(e) => setBankName(e.currentTarget.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') add()
          }}
          placeholder="np. ANNA KOWALSKA"
          maxLength={120}
          aria-label="Nazwa domownika w banku"
          data-testid="member-bank-input"
        />
        <button type="button" className="btn" onClick={add} data-testid="member-bank-add">
          Dodaj
        </button>
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[12px]">
        <OpeningField m={m} />
        <span className="flex items-center gap-1.5">
          <span className="text-muted" title="Bez własnego konta: jego pieniądze przychodzą przelewem innego domownika. Przy jego wpłacie pojawi się „+ także za …” – nic nie dzieje się samo.">
            Pieniądze przekazuje przez:
          </span>
          <select className="input w-[150px] py-0 text-[12px]" value={m.via ?? ''} onChange={(e) => patchMember(m.id, { via: e.currentTarget.value || null })} aria-label="Przekazuje przez" data-testid="member-via">
            <option value="">— sam(a) —</option>
            {others.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name}
              </option>
            ))}
            {m.via && !others.some((o) => o.id === m.via) && <option value={m.via}>(domownik spoza listy)</option>}
          </select>
        </span>
      </div>
    </div>
  )
}
