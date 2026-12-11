import { addDays, monthOf, warsawNow } from '@shared/calc/dates'
import { pastAfterChange } from '@shared/calc/cargoWatch'
import { linkFromOf, unlinkedPayments, type RecurringPayment } from '@shared/calc/plan'
import { newId } from '@shared/ids'
import { sameContentAs } from '@shared/merge'
import { containerSchema, MBANK_ACCOUNT_ID, SCHEMA_VERSION, transactionSchema, type Container, type Transaction } from '@shared/schema'
import { addRecord, canWrite, deleteOrSay, listOf, replaceRecords, updateRecord, updateSettings, useData } from '../../store/data'
import { toast, undoKept } from '../../store/ui'
import { asLeft, leftNow, undoable } from '../../store/undo'
import { plnText } from '../../components/fields'
import { countLabel, monthGenLabel, plDate } from '../../lib/format'
import { deleteWithUndo } from '../history/actions'
import { cargoStatusesNow } from './status'

/** A new container's fields before it goes into the hold (the load line is checked first – spec). */
export type ContainerDraft = Pick<
  Container,
  'name' | 'type' | 'amount' | 'cycleMonths' | 'dueMonth' | 'dueDay' | 'accountId' | 'categoryId' | 'counterparty' | 'from' | 'until' | 'loanId' | 'archived' | 'note' | 'schedule' | 'variable'
>

export function emptyDraft(): ContainerDraft {
  const { month, date } = warsawNow()
  // The defaults of the schema; the name is typed by the user (a saved container needs one).
  const parsed = containerSchema
    .omit({ schemaVersion: true, id: true, createdAt: true, updatedAt: true, updatedBy: true })
    .parse({ name: '-', amount: 0, dueMonth: month, dueDay: Number(date.slice(8, 10)) }) as ContainerDraft
  return { ...parsed, name: '' }
}

/**
 * A recurring payment of the history as a container (a monthly one = a subscription, the others – and a bill of a
 * varying amount – a fixed fee); a schedule's and a variable bill's with their marks (F23).
 */
export function draftFromPayment(p: RecurringPayment): ContainerDraft {
  return {
    ...emptyDraft(),
    name: p.label.slice(0, 80),
    type: p.cycleMonths === 1 && !p.variable ? 'subscription' : 'fixed',
    amount: p.amount,
    cycleMonths: p.cycleMonths,
    schedule: p.schedule,
    variable: p.variable,
    dueMonth: p.dueMonth,
    dueDay: p.dueDay,
    accountId: p.accountId,
    categoryId: p.categoryId,
    counterparty: p.label
  }
}

/** This month, when the budget ran before it (null = it starts now or later: the container counts from the start anyway). */
function runningMonth(): string | null {
  const start = useData.getState().fi?.settings.budget.start ?? null
  const { month } = warsawNow()
  return start && monthOf(start) < month ? month : null
}

/**
 * A periodic fee added (or made periodic) while the budget runs fills its tank from this month on – catching up from
 * now (T29), never from the energy of months gone by (B56).
 */
const fromNow = <T extends Pick<Container, 'cycleMonths' | 'from'>>(c: T): T => (c.cycleMonths > 1 && c.from == null ? { ...c, from: runningMonth() } : c)

/**
 * A new container's record from its draft, checked by the schema – throws on a draft that is no container (the start wizard
 * builds its containers so before fi.json is written, their ids known – T446).
 */
export function containerRecord(draft: ContainerDraft, id = newId(), now = new Date().toISOString()): Container {
  return containerSchema.parse({ ...fromNow(draft), schemaVersion: SCHEMA_VERSION, id, createdAt: now, updatedAt: now })
}

/**
 * A container added with its payments linked. One container (the form of the hold) says the link with its own „Cofnij”
 * (E2-5, T660) – it takes back the link only, the container stays; `addProposals` (`withUndo` false) has one „Cofnij” for all.
 */
export function addContainer(draft: ContainerDraft, withUndo = true): string | null {
  if (!canWrite()) return null
  const record = containerRecord(draft)
  addRecord('containers', record)
  linkPayments(record.id, record.counterparty, true, withUndo)
  return record.id
}

/**
 * The history's proposals added together (UX-81): each by `addContainer` as „Do ładowni” does (its payments linked); one
 * toast with „Cofnij” – it takes back the containers still as they were added (with their links) and says about those
 * changed since (`undoKept`). Returns the ids added.
 */
export function addProposals(list: readonly RecurringPayment[]): string[] {
  if (!canWrite() || !list.length) return []
  const added: Container[] = []
  for (const p of list) {
    const draft = draftFromPayment(p)
    const id = addContainer({ ...draft, name: draft.name.trim() }, false)
    const record = id ? useData.getState().records.containers[id]?.record : undefined
    if (record) added.push(record)
  }
  if (!added.length) return []
  toast(`Dodano stałe opłaty: ${countLabel(added.length, 'stała opłata', 'stałe opłaty', 'stałych opłat')}.`, 'success', 8000, {
    label: 'Cofnij',
    run: () => {
      let back = 0
      for (const record of added) {
        const cur = useData.getState().records.containers[record.id]?.record
        if (!cur || !sameContentAs(cur, record)) continue
        // Their payments are ordinary expenses again, as after deleting a container (B58).
        const still = listOf(useData.getState().records.transactions).filter((t) => t.containerId === record.id)
        if (still.length) replaceRecords('transactions', still.map((t) => ({ ...t, containerId: null })))
        deleteOrSay('containers', record.id)
        back++
      }
      undoKept(back, added.length - back, 'stałe opłaty')
    }
  })
  return added.map((c) => c.id)
}

/** Where linking starts (T379): the month before the budget's first month (`linkFromOf`); null = no budget yet. */
function linkFrom(start = useData.getState().fi?.settings.budget.start ?? null): string | null {
  return start ? linkFromOf(start) : null
}

/** The payments of the container's counterparty not linked yet (in the budget's time; one of a deleted container is not – B58). */
export function paymentsToLink(counterparty: string, txs: readonly Transaction[], start: string | null, containerIds: ReadonlySet<string>): number {
  const from = linkFrom(start)
  return from ? unlinkedPayments(txs, counterparty, from, containerIds).length : 0
}

/**
 * Link the counterparty's payments to the container: the cargo's (a periodic fee from its tank), no envelope's – the
 * engine counts what is linked. The import links new ones by itself. „Połącz płatności” (not `quiet`) changes many
 * operations at once – its toast has „Cofnij” (E2-5, T660); so has linking with one container added (`quiet`, `withUndo`:
 * it takes back the link only). Linking with containers added together (`addProposals`: one „Cofnij” for all of them,
 * links too) and the start wizard (nothing to take back yet) is said only.
 */
export function linkPayments(containerId: string, counterparty: string, quiet = false, withUndo = !quiet): number {
  const from = linkFrom()
  if (!from || !canWrite()) return 0
  const records = useData.getState().records
  // A payment of a container deleted (B58) is not linked: it may join this one.
  const found = unlinkedPayments(listOf(records.transactions), counterparty, from, new Set(Object.keys(records.containers)))
  if (!found.length) {
    if (!quiet) toast('Brak płatności do połączenia.', 'info', 3500)
    return 0
  }
  const linked = found.map((t) => ({ ...t, containerId }))
  replaceRecords('transactions', linked)
  const text = `Połączono ze stałą opłatą: ${countLabel(found.length, 'płatność', 'płatności', 'płatności')} od ${plDate(from)}.`
  if (withUndo) toast(text, 'info', 8000, { label: 'Cofnij', run: unlinkUndo(found, linked) })
  else toast(text, 'info', 3500)
  return found.length
}

/**
 * „Cofnij” of „Połącz płatności” (E2-5, T660 – T418, `store/undo.ts`): the payments still as the link left them go back
 * to what they were linked to before (none, or a container deleted – B58); one changed since (its note, another
 * container, a newer version's write) stays as it is – said (`undoable`). Called right after the link is written.
 */
function unlinkUndo(before: readonly Transaction[], linked: readonly Transaction[]): () => void {
  // The operations as the link wrote them (one a newer version wrote is not written – B67: nothing of it to take back).
  const wrote = linked.filter((t) => leftNow('transactions', t.id) === t)
  const was = new Map(before.map((t) => [t.id, t.containerId]))
  return () => {
    const back = undoable(wrote, (t) => asLeft('transactions', t.id, t), 'płatności')
    const now = useData.getState().records.transactions
    replaceRecords('transactions', back.map((t) => ({ ...(now[t.id]?.record ?? t), containerId: was.get(t.id) ?? null })))
  }
}

/**
 * What makes a container's monthly mass (B89): its change is the game's day of a raise – the schedule's months and the
 * amounts of months before (F9, F23) too.
 */
const MASS_FIELDS = ['amount', 'cycleMonths', 'from', 'until', 'archived', 'archivedAt', 'schedule', 'past'] as const

/** The same value – a list (the schedule, the amounts before) by its content. */
const same = (a: unknown, b: unknown) => a === b || (Array.isArray(a) && Array.isArray(b) && JSON.stringify(a) === JSON.stringify(b))

export const patchContainer = (id: string, p: Partial<Container>) =>
  updateRecord('containers', id, (c) => {
    let next = { ...c, ...p }
    // A new amount counts from this month (F9): the months before keep the old one.
    if ('amount' in p && p.amount !== c.amount && !('past' in p)) next = { ...next, past: pastAfterChange(c, warsawNow().month) }
    const massChanged = MASS_FIELDS.some((k) => k in next && !same(next[k], c[k]))
    // Its payment day set by hand (T376): a decision – the payments before it no longer say its day.
    const dayChanged = ('dueDay' in p && p.dueDay !== c.dueDay) || ('dueMonth' in p && p.dueMonth !== c.dueMonth)
    const now = new Date().toISOString()
    const stamped = { ...next, ...(massChanged ? { amountAt: now } : {}), ...(dayChanged ? { dueAt: now } : {}) }
    return c.cycleMonths <= 1 && stamped.cycleMonths > 1 ? fromNow(stamped) : stamped
  })

/** What a change of a container's amount writes (F9) – its „Cofnij” puts these back. */
const AMOUNT_FIELDS = ['amount', 'past', 'priceIgnored', 'amountAt'] as const

const undoChanged = () => toast('Nie cofnięto – wpis został w międzyczasie zmieniony.', 'info', 6000)

function amountUndo(c: Container, after: Container | undefined): () => void {
  const before: Partial<Container> = {}
  for (const k of AMOUNT_FIELDS) (before as Record<string, unknown>)[k] = c[k]
  return () => {
    const cur = useData.getState().records.containers[c.id]?.record
    if (!cur || !after || !sameContentAs(cur, after)) return undoChanged()
    updateRecord('containers', c.id, (x) => ({ ...x, ...before }))
  }
}

/**
 * „Zaktualizuj” (F9): the container's new price from this month on – the months before keep the old one (its history of
 * amounts); „Cofnij” takes it back.
 */
export function updatePrice(c: Container, to: number): void {
  if (!canWrite()) return
  const before = useData.getState().records.containers[c.id]?.record ?? c
  const { month } = warsawNow()
  patchContainer(c.id, { amount: to, priceIgnored: null })
  const after = useData.getState().records.containers[c.id]?.record
  toast(`${c.name}: ${plnText(to)} zł od ${monthGenLabel(month)} – wcześniejsze miesiące liczą się kwotą ${plnText(c.amount)} zł.`, 'success', 8000, {
    label: 'Cofnij',
    run: amountUndo(before, after)
  })
}

/** „To nie zmiana ceny” (F9): this price is not proposed again (another one would be). */
export function ignorePrice(c: Container, to: number): void {
  if (!canWrite()) return
  const before = c.priceIgnored
  patchContainer(c.id, { priceIgnored: to })
  const after = useData.getState().records.containers[c.id]?.record
  toast(`${c.name}: kwota ${plnText(to)} zł nie będzie proponowana.`, 'info', 6000, {
    label: 'Cofnij',
    run: () => {
      const cur = useData.getState().records.containers[c.id]?.record
      if (!cur || !after || !sameContentAs(cur, after)) return undoChanged()
      patchContainer(c.id, { priceIgnored: before })
    }
  })
}

/** The amount for every month (F9 – a typo set right, not a raise): the history of amounts goes. */
export function clearPast(c: Container): void {
  if (!canWrite() || !c.past.length) return
  const before = useData.getState().records.containers[c.id]?.record ?? c
  patchContainer(c.id, { past: [] })
  const after = useData.getState().records.containers[c.id]?.record
  toast(`${c.name}: ${plnText(c.amount)} zł we wszystkich miesiącach.`, 'success', 8000, {
    label: 'Cofnij',
    run: () => {
      const cur = useData.getState().records.containers[c.id]?.record
      if (!cur || !after || !sameContentAs(cur, after)) return undoChanged()
      updateRecord('containers', c.id, (r) => ({ ...r, past: before.past, amountAt: before.amountAt }))
    }
  })
}

/** „Zapłacone poza budżetem”: one due by its day, several by their number and the last day (T552). */
export function settledText(name: string, dues: number, due: string): string {
  return dues > 1 ? `${name}: zapłacono poza budżetem ${countLabel(dues, 'termin', 'terminy', 'terminów')} – do ${plDate(due)}.` : `${name}: termin ${plDate(due)} zapłacony poza budżetem.`
}

/**
 * „Zapłacone poza budżetem” (AP-10, T375): a due of an earlier month still unpaid – and the ones before it – settled
 * outside the budget (`aliveAt` the day after it, as „Nadal płacę”): no more „po terminie”; „Cofnij” takes it back.
 * The toast counts the container's late dues up to this one (T552).
 */
export function settleDue(c: Container, due: string): void {
  if (!canWrite()) return
  const before = c.aliveAt
  const nextAlive = addDays(due, 1)
  const settled = cargoStatusesNow().filter((s) => s.containerId === c.id && s.carried && s.due <= due).length
  patchContainer(c.id, { aliveAt: c.aliveAt && c.aliveAt > nextAlive ? c.aliveAt : nextAlive })
  const after = useData.getState().records.containers[c.id]?.record
  toast(settledText(c.name, settled, due), 'info', 6000, {
    label: 'Cofnij',
    run: () => {
      const cur = useData.getState().records.containers[c.id]?.record
      if (!cur || !after || !sameContentAs(cur, after)) return undoChanged()
      patchContainer(c.id, { aliveAt: before })
    }
  })
}

/** „Nadal płacę” (F9): the payments missing so far never make it look cancelled. */
export function keepContainer(c: Container): void {
  if (!canWrite()) return
  const before = c.aliveAt
  patchContainer(c.id, { aliveAt: warsawNow().date })
  const after = useData.getState().records.containers[c.id]?.record
  toast(`${c.name} zostaje w stałych kosztach.`, 'info', 6000, {
    label: 'Cofnij',
    run: () => {
      const cur = useData.getState().records.containers[c.id]?.record
      if (!cur || !after || !sameContentAs(cur, after)) return undoChanged()
      patchContainer(c.id, { aliveAt: before })
    }
  })
}

/** „Nie proponuj” (F23): the payee's recurring payments are not proposed for the hold any more. */
export function ignoreProposal(p: Pick<RecurringPayment, 'key' | 'label'>): void {
  if (!canWrite()) return
  const set = (on: boolean) =>
    updateSettings((f) => {
      const list = f.settings.cargo.ignored.filter((k) => k !== p.key)
      return { ...f, settings: { ...f.settings, cargo: { ...f.settings.cargo, ignored: on ? [...list, p.key] : list } } }
    })
  set(true)
  toast(`„${p.label}” nie będzie proponowany do stałych kosztów.`, 'info', 6000, {
    label: 'Cofnij',
    run: () => {
      if (!useData.getState().fi?.settings.cargo.ignored.includes(p.key)) return undoChanged()
      set(false)
    }
  })
}

/** „Proponuj znowu” (F23): the payees said „nie proponuj” to – back among the proposals. */
export function unignoreProposals(keys: readonly string[]): void {
  if (!canWrite() || !keys.length) return
  updateSettings((f) => ({ ...f, settings: { ...f.settings, cargo: { ...f.settings.cargo, ignored: f.settings.cargo.ignored.filter((k) => !keys.includes(k)) } } }))
}

/** Dropped from the hold (or brought back): it still counts until this month's end – the months before stay as they were (B56). */
export function archiveContainer(c: Container, archived: boolean): void {
  if (!canWrite()) return
  const before = useData.getState().records.containers[c.id]?.record ?? c
  patchContainer(c.id, { archived, archivedAt: archived ? new Date().toISOString() : null })
  const after = useData.getState().records.containers[c.id]?.record
  // The dump with „Cofnij” (AP-22, AF-77), and the mass said (LA sp. 7, T136): this month it still counts.
  if (archived)
    toast(`Zrezygnowano ze stałej opłaty „${c.name}” – w udziale stałych kosztów liczy się do końca miesiąca.`, 'info', 8000, {
      label: 'Cofnij',
      run: () => {
        const cur = useData.getState().records.containers[c.id]?.record
        if (!cur || !after || !sameContentAs(cur, after)) return undoChanged()
        updateRecord('containers', c.id, (r) => ({ ...r, archived: before.archived, archivedAt: before.archivedAt ?? null, amountAt: before.amountAt }))
      }
    })
}

/**
 * Deleted with its payments let go (B58): they are ordinary expenses again – of the energy, the envelopes and the
 * debriefing alike. „Cofnij” brings the container back and links them again (those not linked to another meanwhile).
 */
export async function deleteContainer(c: Container): Promise<boolean> {
  const linked = listOf(useData.getState().records.transactions).filter((t) => t.containerId === c.id)
  const ids = linked.map((t) => t.id)
  const ok = await deleteWithUndo('containers', c.id, c.name, `Usunięto stałą opłatę „${c.name}”${ids.length ? ` – jego płatności (${ids.length}) liczą się teraz jak zwykłe wydatki` : ''}.`, undefined, async () => {
    const now = useData.getState().records.transactions
    const back = ids.map((id) => now[id]?.record).filter((t): t is Transaction => !!t && t.containerId == null)
    if (back.length) replaceRecords('transactions', back.map((t) => ({ ...t, containerId: c.id })))
  })
  if (ok && linked.length) {
    const now = useData.getState().records.transactions
    const still = ids.map((id) => now[id]?.record).filter((t): t is Transaction => !!t && t.containerId === c.id)
    if (still.length) replaceRecords('transactions', still.map((t) => ({ ...t, containerId: null })))
  }
  return ok
}

/**
 * A fixed fee paid where no file of the bank shows it (cash, Portfel XTB) – or before its import (F1): its operation
 * today, linked to the container, with its amount, account and category; „Cofnij” takes it back. An operation of an
 * imported account is matched with the bank's row by the next import (a hand-typed entry).
 */
export function payContainer(c: Container, amount: number = c.amount): string | null {
  if (!canWrite()) return null
  const accounts = useData.getState().fi?.settings.accounts ?? []
  const accountId = accounts.some((a) => a.id === c.accountId && !a.archived) ? c.accountId! : MBANK_ACCOUNT_ID
  const now = new Date().toISOString()
  const record = transactionSchema.parse({
    schemaVersion: SCHEMA_VERSION,
    id: newId(),
    createdAt: now,
    updatedAt: now,
    date: warsawNow().date,
    accountId,
    amount: -amount,
    kind: 'expense',
    categoryId: c.categoryId,
    counterparty: c.counterparty.trim() || c.name,
    containerId: c.id
  })
  addRecord('transactions', record)
  toast(`Zapisano płatność: ${c.name} ${plnText(amount)} zł (dziś).`, 'success', 6000, {
    label: 'Cofnij',
    run: () => {
      const cur = useData.getState().records.transactions[record.id]?.record
      if (!cur || !sameContentAs(cur, record)) return undoChanged()
      void deleteOrSay('transactions', record.id)
    }
  })
  return record.id
}

/**
 * Sets the initial tank balance of a periodic container at the budget's start (`settings.budget.initial.tanks`, N-PC-7)
 * from the shields, so a cycle that started before the budget does not inflate the remaining installments; „Cofnij”
 * restores the previous value.
 */
export function setInitialTank(containerId: string, name: string, amount: number): void {
  if (!canWrite()) return
  const prev = useData.getState().fi?.settings.budget.initial?.tanks?.[containerId] ?? 0
  const apply = (val: number) =>
    updateSettings((f) => {
      const init = f.settings.budget.initial ?? { shields: 0, hull: 0, goals: {} }
      const tanks = { ...(init.tanks ?? {}) }
      if (val > 0) tanks[containerId] = val
      else delete tanks[containerId]
      return {
        ...f,
        settings: {
          ...f.settings,
          budget: { ...f.settings.budget, initial: { ...init, ...(Object.keys(tanks).length ? { tanks } : { tanks: undefined }) } }
        }
      }
    })
  apply(amount)
  toast(`Odkładka „${name}” zasilona na starcie budżetu kwotą ${plnText(amount)} zł (z bufora).`, 'success', 7000, {
    label: 'Cofnij',
    run: () => {
      if ((useData.getState().fi?.settings.budget.initial?.tanks?.[containerId] ?? 0) !== amount) return undoChanged()
      apply(prev)
    }
  })
}
