/**
 * The card „Nowy miesiąc” (W6) in the window: is it there now (`shared/calc/newMonth.ts`) and which matters of
 * „Do zrobienia” it asks instead (`features/inbox/state.ts` reads this one file). What it saves: `newMonthActions.ts`.
 */
import { useContext } from 'react'
import { create } from 'zustand'
import { warsawNow } from '@shared/calc/dates'
import { newMonthOf, type NewMonth, type NewMonthInput } from '@shared/calc/newMonth'
import { CompactContext } from '../../components/compact'
import { useData } from '../../store/data'
import { useFleet } from '../../store/fleet'
import { useIctj } from '../../store/ictj'
import { useDeliveries } from '../dock/state'

const PUT_OFF_KEY = 'fi.newMonth.putOff'

/** The folder's name as the other keys of this device write it. */
const folderKey = (dir: string) => dir.replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase()

function stored(): Record<string, string> {
  try {
    const read: unknown = JSON.parse(localStorage.getItem(PUT_OFF_KEY) ?? '{}')
    return read && typeof read === 'object' ? (read as Record<string, string>) : {}
  } catch {
    return {}
  }
}

/** „Ukryj do jutra”: folder → the day the card was put off in it. This device's; the storage is only its copy. */
const usePutOff = create<Record<string, string>>(() => stored())

/** Put the card off until tomorrow in the folder open now – or bring it back (`dir` – „Cofnij” of another folder's). */
export function putOffNewMonth(on: boolean, dir = useData.getState().status?.dataDir): void {
  if (!dir) return
  const today = warsawNow().date
  // Only today's: a day gone by puts nothing off.
  const others = Object.entries(usePutOff.getState()).filter(([folder, day]) => day === today && folder !== folderKey(dir))
  const next = Object.fromEntries(on ? [...others, [folderKey(dir), today]] : others)
  usePutOff.setState(next, true)
  try {
    localStorage.setItem(PUT_OFF_KEY, JSON.stringify(next))
  } catch {
    /* storage unavailable: put off until the app is closed */
  }
}

type Input = { [K in keyof Required<NewMonthInput>]: NewMonthInput[K] }
interface Counted {
  input: Input
  out: NewMonth | null
  /** The same Set while its keys are the same (`useMatters` compares the object). */
  keys: ReadonlySet<string> | undefined
}
let last: Counted | null = null

/** Counted once for all that ask. */
function counted(input: Input): Counted {
  const was = last
  if (was && (Object.keys(input) as Array<keyof Input>).every((k) => Object.is(was.input[k], input[k]))) return was
  const out = newMonthOf(input)
  const keys = !out ? undefined : was?.keys?.size === out.keys.length && out.keys.every((k) => was.keys?.has(k)) ? was.keys : new Set(out.keys)
  return (last = { input, out, keys })
}

function useCounted(): Counted | null {
  const fleet = useFleet()
  const deliveries = useDeliveries()
  const approved = useData((s) => s.fi?.settings.budget.monthApproved)
  const dir = useData((s) => s.status?.dataDir)
  const putOff = usePutOff((s) => (dir ? s[folderKey(dir)] : undefined))
  const phone = useContext(CompactContext)
  const ictjRead = useIctj((s) => s.snap.status === 'ok')
  return fleet ? counted({ fleet, deliveries, approved, putOff, noEntries: phone && !ictjRead }) : null
}

/** The card now, or null. */
export const useNewMonth = (): NewMonth | null => useCounted()?.out ?? null

/** The matters it asks (`Matters` neither lists nor counts them); undefined – no card. */
export const useNewMonthKeys = (): ReadonlySet<string> | undefined => useCounted()?.keys
