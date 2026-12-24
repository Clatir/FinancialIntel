import { useRef, type KeyboardEvent } from 'react'
import { flushSync } from 'react-dom'
import { commitActiveField } from '../store/ui'

interface EnterKey {
  key: string
  repeat?: boolean
  shiftKey: boolean
  altKey: boolean
  ctrlKey: boolean
  metaKey: boolean
  defaultPrevented: boolean
  /** An Enter that ends a composed character (IME) is not the form's. */
  composing?: boolean
}

const NOT_TEXT = new Set(['checkbox', 'radio', 'range', 'button', 'submit', 'file', 'color'])

/**
 * Is this Enter the form's „save” (A4)? Only a plain one pressed in a one-line field: a text area, a list (a `select`, an
 * open combobox – it prevents the default), a button and a tick keep their own Enter; a held one saves once.
 */
export function enterSaves(e: EnterKey, target: { tagName: string; type?: string; expanded?: boolean }): boolean {
  if (e.key !== 'Enter' || e.repeat || e.shiftKey || e.altKey || e.ctrlKey || e.metaKey || e.defaultPrevented || e.composing) return false
  return target.tagName === 'INPUT' && !NOT_TEXT.has(target.type ?? 'text') && !target.expanded
}

/**
 * Enter saves the form (A4, D167): the props of the element around its fields. The field applies what is typed first (as
 * on leaving it); a refused value saves nothing – the field keeps the focus; a missing one (`missing` – its
 * `data-testid`) gets it instead. `save` – the form's own button: the same checks, the same „Cofnij”.
 */
export function useEnterSave(form: { save: () => unknown; missing?: () => string | null }) {
  // The form as rendered after the field's value was applied – not the one the key was pressed in.
  const latest = useRef(form)
  latest.current = form
  const refused = useRef(false)
  return {
    onKeyDownCapture: (e: KeyboardEvent<HTMLElement>) => {
      if (e.key === 'Enter') refused.current = e.target instanceof HTMLElement && e.target.getAttribute('aria-invalid') === 'true'
    },
    onKeyDown: (e: KeyboardEvent<HTMLElement>) => {
      const el = e.target
      if (!(el instanceof HTMLInputElement)) return
      const key: EnterKey = { key: e.key, repeat: e.repeat, shiftKey: e.shiftKey, altKey: e.altKey, ctrlKey: e.ctrlKey, metaKey: e.metaKey, defaultPrevented: e.defaultPrevented, composing: e.nativeEvent.isComposing }
      if (!enterSaves(key, { tagName: el.tagName, type: el.type, expanded: el.getAttribute('aria-expanded') === 'true' })) return
      e.preventDefault()
      const box = e.currentTarget
      flushSync(() => commitActiveField())
      if (refused.current) return el.focus()
      const missing = latest.current.missing?.()
      if (missing) return box.querySelector<HTMLElement>(`[data-testid="${missing}"]`)?.focus()
      latest.current.save()
    }
  }
}
