import { useData, useFolderLocked } from '../../store/data'
import { addMemberFromBank, useMembers } from '../household/actions'
import type { Choice, ImportGroup } from '@shared/import/reconcile'
import { offersNewMember } from './options'
import { decideNewMember, ownNamesWith, useImport } from './state'
import { nothing } from './words'

const NO_NAMES: readonly string[] = []

/**
 * Money in from a person not of the household (D80 a): „+ domownik” adds them (their name in the bank) and makes the
 * group their money – the rest beyond their debt as income for now, the question „zaliczka czy przychód?” still open
 * (N85: never remembered for the person until the user answers).
 */
export function NewMember({ g, choice, className = 'text-[12px] text-accent hover:underline' }: { g: ImportGroup; choice: Choice; className?: string }) {
  const members = useMembers()
  const readOnly = useFolderLocked()
  const settingsNames = useData((s) => s.fi?.settings.import.ownNames ?? NO_NAMES)
  const file = useImport((s) => s.file)
  const name = g.names[0] ?? g.label
  // A person outside the household only (AF-62): not the holder's own transfer, XTB or a loan's repayment.
  if (readOnly || !offersNewMember(g, choice, members, ownNamesWith(settingsNames, file))) return null
  return (
    <button
      type="button"
      className={className}
      title="Dopisz nadawcę do domowników (Ustawienia → Domownicy): jego wpłaty najpierw wyrównają to, co ma oddać"
      onClick={() => {
        const id = addMemberFromBank(name)
        if (id) decideNewMember(g.group, { ...nothing('in'), household: true, memberId: id })
      }}
      data-testid="import-group-new-member"
    >
      + domownik
    </button>
  )
}
