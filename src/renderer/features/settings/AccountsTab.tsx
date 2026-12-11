import { useContext, useMemo } from 'react'
import { lastConfirmation, openingOf } from '@shared/calc/balances'
import { warsawNow } from '@shared/calc/dates'
import { newId } from '@shared/ids'
import { ACCOUNT_KINDS, readCsvMapping, type Account, type AccountKind, type Balance } from '@shared/schema'
import { updateSettings, useData } from '../../store/data'
import { useFleet } from '../../store/fleet'
import { useDraft } from '../../store/drafts'
import { AmountField, DateField, plnText } from '../../components/fields'
import { IconPlus } from '../../components/icons'
import { CompactContext, NameInput, Panel, Toggle, cx } from '../../components/ui'
import { setOpening } from '../balances/actions'
import { ConfirmTodayAsk, useConfirmToday } from '../balances/ConfirmToday'
import { toast } from '../../store/ui'
import { plDate } from '../../lib/format'
import { useTapOnce } from '../../lib/useTapGuard'
import { useAccounts } from '../operations/pickers'
import { HistoryButton } from '../history/HistoryDialog'

const KIND_LABEL: Record<AccountKind, string> = { bank: 'konto bankowe', wallet: 'portfel z kartą', cash: 'gotówka', other: 'inne' }

const NO_BALANCES: Record<string, { record: Balance }> = {}

function patchAccount(id: string, p: Partial<Account>): void {
  updateSettings((f) => ({ ...f, settings: { ...f.settings, accounts: f.settings.accounts.map((a) => (a.id === id ? { ...a, ...p } : a)) } }))
}

/** Ustawienia → Konta (D9, D68): the budget's accounts, their opening balances and the confirmation of a balance. */
export function AccountsTab() {
  const accounts = useAccounts()
  const balancesMap = useData((s) => s.records.balances ?? NO_BALANCES)
  const balances = useMemo(() => Object.values(balancesMap).map((e) => e.record), [balancesMap])
  const fleet = useFleet()
  const names = new Set(accounts.map((a) => a.name.toLowerCase()))
  const tap = useTapOnce()
  return (
    <>
      <Panel
        title="Konta budżetu"
        actions={
          <button
            className="btn h-[22px]"
            onClick={() =>
              tap('account-add', () => {
                let name = 'Nowe konto'
                for (let i = 2; names.has(name.toLowerCase()); i++) name = `Nowe konto ${i}`
                updateSettings((f) => ({ ...f, settings: { ...f.settings, accounts: [...f.settings.accounts, { id: newId(), name, kind: 'other', importFormat: null, archived: false }] } }))
              })
            }
            data-testid="account-add"
          >
            <IconPlus size={12} /> Konto
          </button>
        }
      >
        <p className="mb-2 text-[11.5px] text-muted">
          Pieniądze tych kont tworzą warstwy budżetu. Konto tradingowe XTB nie należy do budżetu (prowadzi je ICT Trade Journal); Portfel XTB z kartą – tak.
          Gotówka: pieniądze oddane gotówką (np. przez domowników) wpisz jako wpływ na konto „Gotówka”, a wydatki z nich – szybkim wpisem z tym kontem.
          Wypłata z bankomatu to nadal wydatek „Gotówka” (albo przelew własny na konto „Gotówka”, jeśli wolisz wpisywać każdy wydatek z portfela).
        </p>
        <div className="flex flex-col">
          {accounts.map((a) => (
            <AccountRow key={a.id} account={a} opening={openingOf(a.id, balances)} confirmed={lastConfirmation(a.id, balances)} balance={fleet?.accounts.find((x) => x.id === a.id)?.balance ?? 0} taken={names} />
          ))}
        </div>
      </Panel>
    </>
  )
}

/**
 * The account's import (E2, AP-43): none, mBank's CSV, another bank's CSV – its columns set in Import at its first file
 * (`csvMapping`, kept when the import changes – back to „CSV innego banku” they read its files again).
 */
function ImportFormatSelect({ account: a }: { account: Account }) {
  const known = a.importFormat == null || a.importFormat === 'mbank' || a.importFormat === 'csv'
  const compact = useContext(CompactContext)
  return (
    <label className={cx('flex items-center gap-1.5 text-[11.5px] text-muted', compact && 'w-full flex-wrap')} title="Skąd import historii z pliku (ekran Import)">
      import
      <select
        className={cx('input', compact ? 'min-w-0 flex-1' : 'w-[150px]')}
        value={a.importFormat ?? ''}
        onChange={(e) => patchAccount(a.id, { importFormat: e.currentTarget.value || null })}
        aria-label="Import z pliku"
        data-testid="account-import-format"
      >
        <option value="">bez importu</option>
        <option value="mbank">CSV z mBanku</option>
        <option value="csv">CSV innego banku</option>
        {!known && <option value={a.importFormat!}>{a.importFormat} (nowsza wersja)</option>}
      </select>
      {a.importFormat === 'csv' && (
        <span className="text-dim" data-testid="account-csv-mapping">
          {/* A mapping this version cannot read (przegląd R1 9) stays in the file – here as none. */}
          {readCsvMapping(a) ? 'kolumny ustawione' : a.csvMapping ? 'kolumny z nowszej wersji aplikacji – wskażesz je przy pierwszym pliku (Import)' : 'kolumny wskażesz przy pierwszym pliku (Import)'}
        </span>
      )}
    </label>
  )
}

function AccountRow({ account: a, opening, confirmed, balance, taken }: { account: Account; opening: Balance | null; confirmed: Balance | null; balance: number; taken: Set<string> }) {
  // The balance typed from the bank (AP-8, SA.4): a draft – another screen and back, it is still there until confirmed.
  const [bank, setBank, clearBank] = useDraft<number | null>(`account-bank:${a.id}`, () => null)
  const today = warsawNow().date
  // A difference asks whether today's operations are written first (B83).
  const check = useConfirmToday(a.id, a.name, clearBank)
  const compact = useContext(CompactContext)
  const tap = useTapOnce()
  return (
    <div className={cx('flex flex-col gap-1.5 border-b border-line/70 py-2 last:border-b-0', a.archived && 'opacity-60')} data-testid="account-row" data-name={a.name}>
      <div className="flex flex-wrap items-center gap-2">
        <NameInput
          className={compact ? 'min-w-0 flex-1' : 'w-[180px]'}
          value={a.name}
          maxLength={40}
          emptyMessage="Konto musi mieć nazwę."
          validate={(name) => (name.toLowerCase() !== a.name.toLowerCase() && taken.has(name.toLowerCase()) ? 'Takie konto już jest.' : null)}
          onChange={(name) => patchAccount(a.id, { name })}
          aria-label="Nazwa konta"
          data-testid="account-name"
        />
        <select className={cx('input', compact ? 'min-w-0 flex-1' : 'w-[140px]')} value={a.kind} onChange={(e) => patchAccount(a.id, { kind: e.currentTarget.value as AccountKind })} aria-label="Rodzaj konta">
          {ACCOUNT_KINDS.map((k) => (
            <option key={k} value={k}>
              {KIND_LABEL[k]}
            </option>
          ))}
          {!(ACCOUNT_KINDS as readonly string[]).includes(a.kind) && <option value={a.kind}>{a.kind} (nowsza wersja)</option>}
        </select>
        <ImportFormatSelect account={a} />
        <span className={compact ? 'hidden' : 'flex-1'} />
        <span className={cx('text-[11.5px] text-muted', compact && 'basis-full')}>
          saldo teraz{' '}
          <span className={cx('num text-[13px]', balance < 0 ? 'text-down' : 'text-fg-strong')} data-testid="account-balance">
            {plnText(balance)} zł
          </span>
        </span>
        <Toggle checked={a.archived} onChange={(archived) => tap(`account-archive:${a.id}`, () => patchAccount(a.id, { archived }))} label={<span className="text-[11.5px] text-muted">archiwum</span>} />
      </div>
      <div className="flex flex-wrap items-center gap-2 text-[11.5px] text-muted">
        <span>Saldo otwarcia</span>
        <AmountField
          className="w-[120px]"
          value={opening?.amount ?? null}
          allowNegative
          allowEmpty
          placeholder="—"
          onChange={(v) => v != null && setOpening(a.id, v, opening?.date ?? today)}
          aria-label="Saldo otwarcia"
          data-testid="account-opening"
        />
        <span>zł na początek dnia</span>
        <DateField
          className={compact ? 'w-[140px]' : 'w-[100px]'}
          value={opening?.date ?? today}
          onChange={(date) => {
            if (date > today) return toast('Saldo otwarcia nie może być z przyszłości.', 'error')
            setOpening(a.id, opening?.amount ?? 0, date)
          }}
          aria-label="Data salda otwarcia"
          data-testid="account-opening-date"
        />
        <span className={cx('text-dim', compact && 'basis-full')}>– operacje od tego dnia są doliczane</span>
        {opening && <HistoryButton kind="balances" id={opening.id} current={opening} variant="link" />}
      </div>
      <div className="flex flex-wrap items-center gap-2 text-[11.5px] text-muted">
        <span>Saldo w banku teraz</span>
        <AmountField
          className="w-[120px]"
          value={bank}
          allowNegative
          allowEmpty
          placeholder="z banku"
          onChange={(v) => {
            setBank(v)
            // The question was about the balance typed before.
            check.later()
          }}
          aria-label="Saldo w banku"
          data-testid="account-confirm-amount"
        />
        <button
          type="button"
          className="btn h-[22px]"
          disabled={bank == null}
          onClick={() => bank != null && tap(`account-confirm:${a.id}`, () => check.confirm(bank))}
          data-testid="account-confirm"
          title={opening ? 'Porównaj z operacjami: różnica = korekta do wyjaśnienia' : 'Brak salda otwarcia: zostanie wyliczone z tego salda i operacji'}
        >
          {opening ? 'Potwierdź saldo' : 'Ustaw z salda w banku'}
        </button>
        {confirmed && (
          <span className="text-dim">
            ostatnio potwierdzone {plDate(confirmed.date)} ({plnText(confirmed.amount)} zł)
          </span>
        )}
        <ConfirmTodayAsk c={check} />
      </div>
    </div>
  )
}
