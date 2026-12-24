/**
 * „Ostatnie importy” and „Cofnij import” (1.5.1, F4): the last ten imports of the bank's files; the latest one that
 * stands can be taken back, with what it does said before.
 */
import { useMemo, useState } from 'react'
import type { ImportBatch } from '@shared/schema'
import { Modal } from '../../components/Modal'
import { Panel } from '../../components/ui'
import { useData, useFolderLocked } from '../../store/data'
import { plDate, plDateTime } from '../../lib/format'
import { useAccounts } from '../operations/pickers'
import { KEEP_IMPORTS } from '@shared/import/batch'
import { undoImport, undoPreview, useImportBatches, useLatestImport } from './batches'

const when = (iso: string) => plDateTime(iso)

/** „Cofnij import”: a dialog with what taking it back does now, then the undo (its toast has „Cofnij”). */
export function UndoImportButton({ batch, testId = 'import-undo' }: { batch: ImportBatch; testId?: string }) {
  const [open, setOpen] = useState(false)
  const readOnly = useFolderLocked()
  return (
    <>
      <button className="btn" disabled={readOnly} onClick={() => setOpen(true)} title="Usuwa operacje z tego importu i cofa jego zmiany – z „Cofnij” po wszystkim" data-testid={testId}>
        Cofnij import
      </button>
      {open && <UndoImportDialog batch={batch} onClose={() => setOpen(false)} />}
    </>
  )
}

/**
 * The dialog of „Cofnij import”: counted when it opens and again only when what it counts changes – the closed buttons of
 * the list follow none of it.
 */
function UndoImportDialog({ batch, onClose }: { batch: ImportBatch; onClose: () => void }) {
  const [busy, setBusy] = useState(false)
  const txs = useData((s) => s.records.transactions)
  const dockings = useData((s) => s.records.dockings)
  const balances = useData((s) => s.records.balances)
  const rules = useData((s) => s.fi?.settings.import.rules)
  const fees = useData((s) => s.records.containers)
  const plan = useMemo(() => undoPreview(batch), [batch, txs, dockings, balances, rules, fees])
  const confirm = async () => {
    setBusy(true)
    const ok = await undoImport(batch.id)
    setBusy(false)
    if (ok) onClose()
  }
  return (
    <Modal
      title="Cofnij import"
      width={540}
      onClose={busy ? undefined : onClose}
      testId="import-undo-dialog"
      footer={
        <>
          <span className="flex-1 text-[12px] text-dim">Po cofnięciu toast ma „Cofnij” – import wraca w całości.</span>
          <button className="btn" disabled={busy} onClick={onClose}>
            Anuluj
          </button>
          <button className="btn border-down/60 text-down" disabled={busy} onClick={() => void confirm()} data-testid="import-undo-confirm">
            {busy ? 'Cofam…' : 'Cofnij import'}
          </button>
        </>
      }
    >
      <div className="flex flex-col gap-1.5 px-3 py-2 text-[12px]">
        <span className="text-muted">
          Import z {when(batch.at)}
          {batch.fileName ? ` · ${batch.fileName}` : ''}
          {batch.period ? ` · ${plDate(batch.period.from)} – ${plDate(batch.period.to)}` : ''}
        </span>
        <ul className="flex list-disc flex-col gap-1 pl-5" data-testid="import-undo-plan">
          <li>
            usunie operacje, które utworzył: <b className="num">{plan.remove.length}</b>
            {plan.changed > 0 && (
              <span className="text-warn" data-testid="import-undo-changed">
                {' '}
                – w tym zmienione później przez Ciebie: {plan.changed} (te zmiany też znikną)
              </span>
            )}
            {plan.docked > 0 && <span className="text-warn"> – podzielone z ICTTJ: {plan.docked} (wpływ z XTB znów poczeka na operację)</span>}
          </li>
          {plan.restore.length > 0 && (
            <li>
              cofnie zmiany we wpisach, które połączył z bankiem albo rozliczył: <b className="num">{plan.restore.length}</b> (Twoje późniejsze zmiany zostają)
            </li>
          )}
          {plan.readd.length > 0 && (
            <li>
              odzyska nierozliczone operacje, które usunął: <b className="num">{plan.readd.length}</b>
            </li>
          )}
          {plan.rulesBack > 0 && (
            <li>
              cofnie reguły, których się nauczył albo które zmienił: <b className="num">{plan.rulesBack}</b>
            </li>
          )}
          {plan.rulesKept > 0 && <li className="text-muted">reguły zmienione albo usunięte po imporcie zostają, jak są: {plan.rulesKept}</li>}
          {plan.feePayees.length > 0 && (
            <li data-testid="import-undo-payees">
              zabierze odbiorcę stałym opłatom, które poznały go z tego pliku: <b className="num">{plan.feePayees.length}</b>
            </li>
          )}
          {plan.confirmations.length > 0 && <li>usunie potwierdzenie salda z pliku banku</li>}
          {plan.missing > 0 && <li className="text-muted">operacji tego importu już nie ma (usunięte albo jeszcze się synchronizują): {plan.missing}</li>}
        </ul>
        <span className="text-[12px] text-dim">Kolejny import tego pliku wczyta te operacje od nowa.</span>
      </div>
    </Modal>
  )
}

/** The counts of an import, as one line. */
function countsText(b: ImportBatch): string {
  const c = b.counts
  const parts = [`nowe ${c.created ?? 0}`, ...(c.merged ? [`połączone ${c.merged}`] : []), ...(c.sides ? [`drugie strony przelewów ${c.sides}`] : []), ...(c.settled ? [`rozliczone ${c.settled}`] : []), ...(c.removed ? [`usunięte ${c.removed}`] : []), ...(c.moved ? [`przeniesione ${c.moved}`] : [])]
  return parts.join(' · ')
}

/** Ustawienia → Import z banku: the last ten imports, „Cofnij import” at the latest one that stands. */
export function RecentImports() {
  const batches = useImportBatches()
  const latest = useLatestImport()
  const accounts = useAccounts()
  return (
    <Panel title="Ostatnie importy">
      <p className="mb-2 text-[12px] text-muted">
        Ostatnie dziesięć importów z banku. Cofnąć można ostatni, który stoi – cały plik naraz: utworzone operacje znikają, połączone i rozliczone wpisy są jak przed
        importem, reguły też.
      </p>
      {batches.length === 0 && <span className="text-[12px] text-dim">Brak – pojawią się po pierwszym imporcie.</span>}
      {/* The rotation (AP-22, DA sp. 5): the eleventh import takes the oldest one's „Cofnij import” with it. */}
      {batches.length >= KEEP_IMPORTS && (
        <p className="mb-2 text-[12px] text-warn" data-testid="recent-imports-full">
          Lista jest pełna ({KEEP_IMPORTS} importów): następny import usunie z niej najstarszy – jego „Cofnij import” przepadnie.
        </p>
      )}
      <div className="flex flex-col" data-testid="recent-imports">
        {batches.map((b) => (
          <div key={b.id} className="grid grid-cols-[136px_minmax(0,1fr)_minmax(0,1.2fr)_auto] items-center gap-2 border-b border-line/60 py-[3px] text-[12px] last:border-b-0" data-testid="recent-import">
            <span className="num text-fg-strong">{when(b.at)}</span>
            <span className="truncate text-muted" title={b.fileName}>
              {accounts.find((a) => a.id === b.accountId)?.name ?? 'konto'}
              {b.fileName ? ` · ${b.fileName}` : ''}
            </span>
            <span className="truncate text-muted">{countsText(b)}</span>
            {b.undoneAt ? (
              <span className="text-[12px] text-dim" data-testid="recent-import-undone">
                cofnięty {when(b.undoneAt)}
              </span>
            ) : latest?.id === b.id ? (
              <UndoImportButton batch={b} testId="recent-import-undo" />
            ) : (
              <span className="text-[12px] text-dim" title="Importy cofa się od ostatniego">
                —
              </span>
            )}
          </div>
        ))}
      </div>
    </Panel>
  )
}
