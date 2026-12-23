// adapted from ICTTJ src/renderer/app/discardAsk.ts @ 29f53ae
import { create } from 'zustand'
import { countLabel, plural } from '@shared/format'

/**
 * „Otwórz mimo to?” – another folder while the open one is gone for good and its changes cannot be written (D148,
 * `switchFolder`): how many would be lost; null – nothing asked.
 */
export const useDiscardAsk = create<{ count: number | null }>(() => ({ count: null }))

let pending: ((ok: boolean) => void) | null = null

/** Asks (a dialog, never a toast); true – „Otwórz mimo to”, false – „Anuluj” / Esc. A question asked again answers the one before „Anuluj”. */
export function askDiscardUnsaved(count: number): Promise<boolean> {
  pending?.(false)
  return new Promise((resolve) => {
    pending = resolve
    useDiscardAsk.setState({ count })
  })
}

/** The answer: the question closed, the switch told. */
export function answerDiscard(ok: boolean): void {
  const resolve = pending
  pending = null
  useDiscardAsk.setState({ count: null })
  resolve?.(ok)
}

/** „N niezapisanych zmian przepadnie” – the noun and the verb agreeing with the number. */
export function discardText(n: number): string {
  return `${countLabel(n, 'niezapisana zmiana', 'niezapisane zmiany', 'niezapisanych zmian')} ${plural(n, 'przepadnie', 'przepadną', 'przepadnie')} – folder danych jest niedostępny.`
}
