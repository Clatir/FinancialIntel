/**
 * „Wybierz zrzut ekranu” (T3): the system's photos over the screen – or, in a browser and an older shell, the page's file field,
 * clicked within the same tap (`pickImage.ts`). The field is drawn where the button is: the tests give it their image.
 */
import { useRef, useState, type ReactNode } from 'react'
import { toast } from '@renderer/store/ui'
import { canPickNative, pickNative } from '../pickImage'

export function useImagePick(onFile: (f: File) => void, testId: string): { pick: () => void; picking: boolean; field: ReactNode } {
  const input = useRef<HTMLInputElement>(null)
  const [picking, setPicking] = useState(false)
  const pick = () => {
    if (!canPickNative()) {
      input.current?.click()
      return
    }
    setPicking(true)
    pickNative()
      .then(
        (f) => {
          if (f) onFile(f)
        },
        (e: unknown) => {
          console.warn('zdjęcie', e)
          toast('Nie udało się odczytać tego zdjęcia – wybierz je jeszcze raz albo zrób nowy zrzut ekranu.', 'error')
        }
      )
      .finally(() => setPicking(false))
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
  return { pick, picking, field }
}
