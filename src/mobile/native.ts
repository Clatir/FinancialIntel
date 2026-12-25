// adapted from RegulatedDay src/mobile/native.ts @ eb54cd3
/**
 * The app's own native plugin (1.22.0, T579; `ios/App/App/FiNative.swift`): the iOS keychain for the sign-in's token and the system's
 * choice of one photo (1.29.0, T3). Registered at its first use – the tests' stand-ins of `@capacitor/core` need no `registerPlugin`, and
 * a start without the keychain never touches it.
 */
import { Capacitor, registerPlugin } from '@capacitor/core'

export interface FiNativePlugin {
  /** The keychain's item (`value` none – there is no item). */
  secretGet(o: { key: string }): Promise<{ value?: string | null }>
  secretSet(o: { key: string; value: string }): Promise<void>
  secretRemove(o: { key: string }): Promise<void>
  /** One image chosen in the system's photos, PNG or JPEG in base64; closed without a choice – `data` none. */
  pickImage(): Promise<PickedImage>
}

export interface PickedImage {
  data?: string | null
  mime?: string
  /** As the photos name it, without an extension. */
  name?: string
}

let plugin: FiNativePlugin | null = null

export function fiNative(): FiNativePlugin {
  return (plugin ??= registerPlugin<FiNativePlugin>('FiNative'))
}

/**
 * Has the app's shell this method? Asked before the call, in the tap itself: a shell older than the web app lacks it, and the way
 * round it (the browser's file field) opens only within the tap. Capacitor lists the methods of each plugin in `PluginHeaders`.
 */
export function hasNative(method: keyof FiNativePlugin): boolean {
  if (!Capacitor.isNativePlatform()) return false
  const headers = (Capacitor as unknown as { PluginHeaders?: ReadonlyArray<{ name: string; methods?: ReadonlyArray<{ name: string }> }> }).PluginHeaders
  return !!headers?.some((h) => h.name === 'FiNative' && h.methods?.some((m) => m.name === method))
}
