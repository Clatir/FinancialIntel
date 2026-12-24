import { IMPORT_REMIND_CHOICES } from '@shared/schema'
import { updateSettings, useData, useFolderLocked } from '../../store/data'
import { Segmented } from '../../components/ui'

/**
 * „Przypomnij o imporcie po” (D167, P4): after how many days without an import its reminder and its line in „Do zrobienia”
 * come. The budget's (fi.json – every computer and the phone), beside this computer's switches of the notifications.
 */
export function ImportRemindDays({ className, testId }: { className?: string; testId: string }) {
  const days = useData((s) => s.fi?.settings.import.remindDays)
  const locked = useFolderLocked()
  if (days == null) return null
  // Another number (typed in the file) stays to be seen and chosen back.
  const choices = [...new Set<number>([...IMPORT_REMIND_CHOICES, days])].sort((a, b) => a - b)
  return (
    <Segmented
      value={String(days)}
      options={choices.map((d) => ({ value: String(d), label: `${d}`, disabled: locked }))}
      onChange={(v) => Number(v) !== days && updateSettings((f) => ({ ...f, settings: { ...f.settings, import: { ...f.settings.import, remindDays: Number(v) } } }))}
      className={className}
      aria-label="Po ilu dniach przypomnieć o imporcie"
      data-testid={testId}
    />
  )
}
