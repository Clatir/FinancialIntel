import { create } from 'zustand'
import { THEME_TOKENS, type Theme, type ThemeTokens } from '@shared/theme'
import { chartColors, type ChartColors } from '../lib/theme'

/**
 * The mode drawn in this window (D114): set with `data-theme` on <html> by `installLook` (`store/machine.ts`) from this
 * computer's choice and the system's. The screens that draw colours by script (the charts) read it here.
 */
export const useThemeStore = create<{ theme: Theme }>(() => ({ theme: 'light' }))

export const useTheme = (): Theme => useThemeStore((s) => s.theme)

/** The tokens of the mode drawn – one object per mode (the same reference). */
export const useThemeTokens = (): Readonly<ThemeTokens> => THEME_TOKENS[useTheme()]

/** The charts' colours of the mode drawn – one object per mode (the same reference). */
export const useChartColors = (): Readonly<ChartColors> => chartColors(useTheme())

/** The mode on the page and in the store (the attribute first: the styles follow it at once). */
export function applyTheme(theme: Theme): void {
  if (typeof document !== 'undefined') document.documentElement.dataset.theme = theme
  if (useThemeStore.getState().theme !== theme) useThemeStore.setState({ theme })
}
