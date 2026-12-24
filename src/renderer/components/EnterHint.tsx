import { useContext } from 'react'
import { CompactContext } from './compact'
import { Kbd } from './ui'

/** „[Enter] zapisuje” beside a form's button (`useEnterSave`) – a computer only: the phone's texts name no keys. */
export function EnterHint() {
  if (useContext(CompactContext)) return null
  return (
    <span className="flex items-center gap-1.5 text-[12px] text-muted">
      <Kbd>Enter</Kbd> zapisuje
    </span>
  )
}
