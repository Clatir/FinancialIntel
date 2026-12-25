/**
 * „Zatwierdź miesiąc” (W6): the surplus' split and the inflows' splits saved together, then the month marked as approved for
 * every device (`settings.budget.monthApproved`) – one toast and one „Cofnij” for all of it. What the card shows before is
 * counted by the engine with those very records (`newMonthPreview`). The salary and the envelopes are never written here.
 */
import type { Docking } from '@shared/schema'
import { approvedAmounts, withApproval, type ApprovedAmounts, type NewMonth } from '@shared/calc/newMonth'
import type { LootSplitChoice } from '@shared/calc/lootAgain'
import { splitText } from '@shared/calc/dock'
import { lootDecision } from '@shared/calc/plan'
import { deepEqual } from '@shared/merge'
import { plnText } from '../../components/fields'
import { monthGenName, monthName, plural } from '../../lib/format'
import { playSound } from '../../lib/sounds'
import { canWrite, updateSettings, useData } from '../../store/data'
import { takeDrafts } from '../../store/drafts'
import { fleetInputNow, fleetNow } from '../../store/fleet'
import { toast } from '../../store/ui'
import { undoable } from '../../store/undo'
import { dockingOf, isTakenBack, writeDocking } from '../dock/actions'
import { plannedOf, writeLoot } from '../month/actions'
import { lootDraftKey, lootOtherKey } from '../month/LootForm'
import { putOffNewMonth } from './newMonthState'

const zl = (grosze: number) => `${plnText(grosze)} zł`
export const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

/** What is chosen in the card and which part of it is unfolded – kept while another screen is looked at. */
export interface NewMonthDraft {
  /** The surplus' split picked; none – the one proposed first. */
  pick?: 'shields' | 'again' | 'other'
  open?: 'loot' | 'averages'
}
export const newMonthDraftKey = (month: string): string => `month:new:${month}`

export interface Names {
  goal: (id: string) => string
  envelope: (id: string) => string
}

/**
 * The card's amounts with everything saved: the engine's input now with the records „Zatwierdź miesiąc” would write.
 * `choice` – the surplus' split (null – there is no surplus). Without a surplus the budget itself has them: a docking
 * confirms the split counted already.
 */
export function newMonthPreview(card: NewMonth, choice: LootSplitChoice | null): ApprovedAmounts | null {
  const input = card.loot > 0 && choice ? fleetInputNow() : null
  if (!input || !choice) {
    const fleet = fleetNow()
    return fleet && approvedAmounts(fleet, card)
  }
  const now = new Date(input.now).toISOString()
  const plan = plannedOf(card.prev, (p) => ({ ...p, loot: lootDecision(card.loot, choice, now) }), now)
  const dockings = card.inflows.map((d): Docking => dockingOf(d, d.transaction!, null, now))
  return approvedAmounts(withApproval(input, { plan, dockings }), card)
}

const parts = (loot: NonNullable<ApprovedAmounts['loot']>, month: string, names: Names): string[] =>
  [
    ...Object.entries(loot.goals).map(([id, v]): [number, string] => [v, `na ${names.goal(id)}`]),
    ...Object.entries(loot.envelopes).map(([id, v]): [number, string] => [v, `zostaje w kopercie ${names.envelope(id)}`]),
    [loot.nextMonth, `na ${monthName(month)}`] as [number, string],
    [loot.shields, 'do bufora'] as [number, string]
  ]
    .filter(([v]) => v > 0)
    .map(([v, where]) => `${zl(v)} ${where}`)

/** All of the surplus to the shields. */
const whole = (loot: NonNullable<ApprovedAmounts['loot']>) => loot.shields === loot.amount

/** „cała do bufora płynności, będzie w nim 19 230,29 zł”, „1 215,14 zł na Rower, 1 215,15 zł do bufora, będzie w nim …”. */
export function lootRowText(a: ApprovedAmounts, month: string, names: Names, withShields = true): string {
  if (!a.loot) return ''
  const after = withShields && a.loot.shields > 0 ? `, będzie w nim ${zl(a.shields)}` : ''
  return `${whole(a.loot) ? 'cała do bufora płynności' : parts(a.loot, month, names).join(', ')}${after}`
}

export const inflowRowText = (a: ApprovedAmounts, key: string, names: Names): string => {
  const split = a.inflows[key]
  return split ? splitText(split, names.goal, zl) : ''
}

const lootSaid = (a: ApprovedAmounts, month: string, names: Names): string =>
  !a.loot ? '' : whole(a.loot) ? `nadwyżka ${zl(a.loot.amount)} do bufora` : `nadwyżka ${zl(a.loot.amount)} podzielona (${parts(a.loot, month, names).join(', ')})`

const inflowsSaid = (amounts: readonly number[], done = true): string => {
  const total = zl(amounts.reduce((x, y) => x + y, 0))
  const n = amounts.length
  if (n === 1) return `wpływ z XTB ${total}${done ? ' podzielony' : ''}`
  return `${n} ${plural(n, 'wpływ', 'wpływy', 'wpływów')} z XTB na ${total}${done ? ` ${plural(n, 'podzielony', 'podzielone', 'podzielonych')}` : ''}`
}

const amountOf = (d: NewMonth['inflows'][number]) => Math.abs(d.transaction?.amount ?? d.amount)

const dataDir = () => useData.getState().status?.dataDir

const markApproved = (month: string | undefined): boolean =>
  updateSettings((f) => {
    const { monthApproved: _was, ...budget } = f.settings.budget
    return { ...f, settings: { ...f.settings, budget: month ? { ...budget, monthApproved: month } : budget } }
  })

export interface Approval {
  card: NewMonth
  choice: LootSplitChoice | null
  /** The amounts the card shows. */
  shown: ApprovedAmounts
  names: Names
}

/**
 * Saves what the card shows: the surplus, the inflows, then the approval. 'stale' – the amounts would come out different
 * now (a purchase with a later hour of today counted meanwhile): nothing written, the card counts them again. A write
 * refused stops the rest: the toast says what was saved and what was not, the month stays unapproved.
 */
export function approveMonth({ card, choice, shown, names }: Approval): 'saved' | 'stale' | 'failed' {
  if (!canWrite()) return 'failed'
  if (!deepEqual(newMonthPreview(card, choice), shown)) {
    toast('Kwoty na karcie zmieniły się przed chwilą – nic nie zapisano. Sprawdź je i zatwierdź jeszcze raz.', 'info', 7000)
    return 'stale'
  }
  // The surplus back already, a split of the last approval still waiting for the disk: all of the month or nothing.
  if (card.inflows.some(isTakenBack)) {
    toast('Cofanie podziału jeszcze trwa – zatwierdź za chwilę. Nic nie zapisano.', 'info', 5000)
    return 'failed'
  }
  interface Part {
    said: string
    state: () => 'left' | 'gone' | 'changed' | 'confirmed'
    back: (done: () => void) => void
  }
  const written: Part[] = []
  const docked: number[] = []
  let failed = false
  if (card.loot > 0 && choice) {
    const loot = writeLoot(card.prev, card.loot, choice)
    if (loot) written.push({ said: lootSaid(shown, card.month, names), state: loot.state, back: loot.back })
    else failed = true
  }
  for (const d of card.inflows) {
    if (failed) break
    const docking = writeDocking(d, null)
    // `writeDocking` leaves the refusal of its record to the store: not there as written – not saved.
    if (docking?.state() !== 'left') failed = true
    else {
      written.push({ said: '', state: docking.state, back: docking.back })
      docked.push(amountOf(d))
    }
  }
  const said = [...written.map((w) => w.said).filter(Boolean), ...(docked.length ? [inflowsSaid(docked)] : [])]
  if (docked.length) playSound('docking')
  if (!failed) markApproved(card.month)
  // What was picked in the card and typed in the form of the split (Plan miesiąca has the same one) – back with „Cofnij”.
  const drafts = failed ? null : takeDrafts([newMonthDraftKey(card.month), lootDraftKey(card.prev), lootOtherKey(card.prev)])
  const dir = dataDir()
  const undo = {
    label: 'Cofnij',
    run: () => {
      // Another folder open since: its month and its drafts are not this approval's.
      if (dataDir() !== dir) return toast('Nic nie cofnięto – otwarty jest inny folder danych.', 'info')
      if (!canWrite()) return
      const there = written.filter((w) => w.state() !== 'gone')
      const back = undoable(there, (w) => w.state() === 'left', 'zapisy')
      // The card again, as it was, once a part of it is back – with all of it changed since, or kept by the disk (said),
      // the month stays decided.
      let asked = failed
      const ask = () => {
        if (asked) return
        asked = true
        drafts?.()
        if (useData.getState().fi?.settings.budget.monthApproved === card.month) markApproved(undefined)
      }
      if (!there.length) ask()
      for (const w of back) w.back(ask)
    }
  }
  if (!failed) {
    toast(`${capital(monthName(card.month))} zatwierdzony: ${said.join(', ')}.`, 'success', 8000, undo)
    return 'saved'
  }
  const left = [...(card.loot > 0 && !written.some((w) => w.said) ? [`nadwyżka z ${monthGenName(card.prev)} ${zl(card.loot)}`] : []), ...(docked.length < card.inflows.length ? [inflowsSaid(card.inflows.slice(docked.length).map(amountOf), false)] : [])]
  if (!written.length) toast('Nie zatwierdzono miesiąca – nic nie zapisano.', 'error', 8000)
  else toast(`Nie zatwierdzono całego miesiąca. Zapisano: ${said.join(', ')}. Bez zapisu: ${left.join(', ')}.`, 'error', 10000, undo)
  return 'failed'
}

/** „Później” and „×”: the card back tomorrow, its matters on the list until then. The 7th is its last day. */
export function laterNewMonth(card: NewMonth, today: string): void {
  const dir = dataDir()
  putOffNewMonth(true)
  const last = today.endsWith('-07')
  const what = [...(card.loot > 0 ? ['nadwyżka'] : []), ...(card.inflows.length ? [plural(card.inflows.length, 'wpływ z XTB', 'wpływy z XTB', 'wpływy z XTB')] : [])]
  const when = last ? (card.loot > 0 ? 'Bez decyzji dziś nadwyżka trafi do bufora.' : 'To ostatni dzień tej karty.') : 'Karta wróci jutro.'
  toast(`${capital(what.join(' i '))} ${what.length > 1 || card.inflows.length > 1 ? 'czekają' : 'czeka'} w „Do zrobienia”. ${when}`, 'info', 6000, { label: 'Cofnij', run: () => putOffNewMonth(false, dir) })
}

/** The basic daily allowance with these limits in the month's plan – the engine's own number; null – none to compare. */
export function dailyBaseWith(month: string, limits: Readonly<Record<string, number>>): { now: number; then: number } | null {
  const input = fleetInputNow()
  const now = fleetNow()?.daily?.base
  if (!input || now == null) return null
  const plan = plannedOf(month, (p) => ({ ...p, envelopes: { ...p.envelopes, ...limits } }))
  const then = withApproval(input, { plan, dockings: [] }).daily?.base
  return then == null ? null : { now, then }
}

/** The envelopes with a limit in a plan and their sum. */
export function envelopesOf(envelopes: Readonly<Record<string, number>>): { count: number; total: number } {
  const limits = Object.values(envelopes).filter((v) => v > 0)
  return { count: limits.length, total: limits.reduce((a, b) => a + b, 0) }
}
