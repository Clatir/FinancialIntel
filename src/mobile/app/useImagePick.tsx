/**
 * „Wybierz zrzut ekranu” (T3): the system's photos over the screen – or, in a browser and an older shell, the page's file field,
 * clicked within the same tap (`pickImage.ts`). The field is drawn where the button is: the tests give it their image.
 * `drop` – the image being waited for is wanted no more: it does nothing when it comes, another one can be chosen.
 */
import { useCallback, useRef, useState, type ReactNode } from 'react'
import { toast } from '@renderer/store/ui'
import { canPickNative, forgetPick, pickNative } from '../pickImage'

export function useImagePick(onFile: (f: File) => void, testId: string): { pick: () => void; picking: boolean; drop: () => void; field: ReactNode } {
  const input = useRef<HTMLInputElement>(null)
  const [picking, setPicking] = useState(false)
  /** The choice waited for; null – none, or dropped. */
  const waited = useRef<object | null>(null)
  const drop = useCallback(() => {
    if (!waited.current) return
    waited.current = null
    setPicking(false)
    forgetPick()
  }, [])
  const pick = () => {
    if (!canPickNative()) {
      input.current?.click()
      return
    }
    const mine = (waited.current = {})
    const wanted = () => waited.current === mine
    setPicking(true)
    pickNative()
      .then(
        (f) => {
          if (f && wanted()) onFile(f)
        },
        (e: unknown) => {
          console.warn('zdjęcie', e)
          if (wanted()) toast('Nie udało się odczytać tego zdjęcia – wybierz je jeszcze raz albo zrób nowy zrzut ekranu.', 'error')
        }
      )
      .finally(() => {
        if (!wanted()) return
        waited.current = null
        setPicking(false)
      })
  }
  const field = (
    <input
      ref={input}
      type="file"
      accept="image/*"
      className="hidden"
      tabIndex={-1}
      onChange={(e) => {
        const f = e.currentTarget.files?.[0]
        // The same image chosen again later is a change too.
        e.currentTarget.value = ''
        if (f) onFile(f)
      }}
      data-testid={testId}
    />
  )
  return { pick, picking, drop, field }
}
