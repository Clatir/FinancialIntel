// adapted from RegulatedDay src/mobile/native.ts @ eb54cd3
/**
 * The app's own native plugin (1.22.0, T579; `ios/App/App/FiNative.swift`): the iOS keychain for the sign-in's token. Registered at its
 * first use – the tests' stand-ins of `@capacitor/core` need no `registerPlugin`, and a start without the keychain never touches it.
 */
import { registerPlugin } from '@capacitor/core'

export interface FiNativePlugin {
  /** The keychain's item (`value` none – there is no item). */
  secretGet(o: { key: string }): Promise<{ value?: string | null }>
  secretSet(o: { key: string; value: string }): Promise<void>
  secretRemove(o: { key: string }): Promise<void>
}

let plugin: FiNativePlugin | null = null

export function fiNative(): FiNativePlugin {
  return (plugin ??= registerPlugin<FiNativePlugin>('FiNative'))
}
