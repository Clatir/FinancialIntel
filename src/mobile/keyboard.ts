// adapted from RegulatedDay src/mobile/keyboard.ts @ eb54cd3
/**
 * The phone's keyboard from the native plugin (1.22.0, T577): `@capacitor/keyboard` with `resize: none` (`capacitor.config.json`) – iOS
 * leaves the web view whole and says the keyboard's height; `useKeyboardInset` (`keyboardInset.ts`) turns it into `--kb-inset`. Where the
 * plugin is not (the browser of the tests and of `dev:mobile`) – `null`: the hook reads the visual viewport.
 */
import { Capacitor } from '@capacitor/core'
import { Keyboard } from '@capacitor/keyboard'
import type { KeyboardSource } from './keyboardInset'
import { useTextSize } from './textSize'

const available = (): boolean => Capacitor.isNativePlatform() && Capacitor.isPluginAvailable('Keyboard')

/**
 * The plugin hides the form bar over the keyboard (◀ ▶ ✓) by itself – it is the system's and stays as it was. Said once at the start,
 * before any screen with a field (the sign-in's, the folder's) – not when the shell mounts; a refusal is in the log, not swallowed.
 */
export function startKeyboard(): void {
  if (!available()) return
  Keyboard.setAccessoryBarVisible({ isVisible: true }).catch((e: unknown) => console.warn('klawiatura: pasek formularza nie wrócił', e))
}

export function nativeKeyboard(): KeyboardSource | null {
  if (!available()) return null
  return {
    subscribe(cb) {
      // The plugin's points are CSS px times the page's scale – the text size 115 / 130 % itself (`textSize.ts`).
      const px = (points: number) => points / useTextSize.getState().size
      // „Will” – the sheet starts moving with the keyboard; „Did” – the final height (a keyboard of another kind, a floating one).
      const handles = [
        Keyboard.addListener('keyboardWillShow', (e) => cb(px(e.keyboardHeight))),
        Keyboard.addListener('keyboardDidShow', (e) => cb(px(e.keyboardHeight))),
        Keyboard.addListener('keyboardWillHide', () => cb(0)),
        Keyboard.addListener('keyboardDidHide', () => cb(0))
      ]
      return () => {
        for (const h of handles) void h.then((x) => x.remove(), () => undefined)
      }
    }
  }
}
