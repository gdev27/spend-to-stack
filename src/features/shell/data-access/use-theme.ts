import * as SystemUI from 'expo-system-ui'
import { useEffect } from 'react'
import { Uniwind, useUniwind } from 'uniwind'

export type Theme = 'dark' | 'light' | 'system'
export type ThemeOption = { label: string; name: Theme }

const BG_DARK = '#10110F'
const BG_LIGHT = '#F6F5F2'
const FG_DARK = '#F4F1EA'
const FG_LIGHT = '#1A1916'
const MUTED_DARK = '#9C978C'
const MUTED_LIGHT = '#6F6A62'
const LINE_DARK = 'rgba(244,241,234,0.10)'
const LINE_LIGHT = '#E4E0D8'
const SURFACE_DARK = '#1C1B17'
const SURFACE_LIGHT = '#FFFFFF'
const BRASS_DARK = '#E4C27A'
const BRASS_LIGHT = '#8C6A2F'
const DANGER_DARK = '#E07A68'
const DANGER_LIGHT = '#9A4030'
const OK_DARK = '#8FBF7A'
const OK_LIGHT = '#2E6B45'

export const FONT_SANS = 'InstrumentSans_400Regular'
export const FONT_SANS_MEDIUM = 'InstrumentSans_500Medium'
export const FONT_SANS_SEMIBOLD = 'InstrumentSans_600SemiBold'
export const FONT_SERIF = 'InstrumentSerif_400Regular'

const themes: ThemeOption[] = [
  { label: 'Dark', name: 'dark' },
  { label: 'Light', name: 'light' },
  { label: 'System', name: 'system' },
]

export interface UseThemeResult {
  activeTheme: Theme
  backgroundColor: string
  brassColor: string
  dangerColor: string
  fontSans: string
  fontSansMedium: string
  fontSansSemibold: string
  fontSerif: string
  foregroundColor: string
  iconColor: { default: string; selected: string }
  indicatorColor: string
  isDark: boolean
  isLight: boolean
  lineColor: string
  mutedColor: string
  navigationHeaderOptions: {
    headerShadowVisible: false
    headerStyle: { backgroundColor: string }
    headerTitleAlign: 'left'
    headerTintColor: string
    headerTitleStyle: { color: string; fontFamily: string }
  }
  okColor: string
  surfaceColor: string
  theme: 'dark' | 'light'
  themes: ThemeOption[]
  tintColor: string
}

export function setTheme(theme: Theme) {
  Uniwind.setTheme(theme)
}

export function useTheme(): UseThemeResult {
  const { hasAdaptiveThemes, theme } = useUniwind()
  const isDark = theme === 'dark'
  const isLight = theme === 'light'
  const backgroundColor = isLight ? BG_LIGHT : BG_DARK
  const foregroundColor = isLight ? FG_LIGHT : FG_DARK
  const mutedColor = isLight ? MUTED_LIGHT : MUTED_DARK
  const lineColor = isLight ? LINE_LIGHT : LINE_DARK
  const tintColor = foregroundColor
  const surfaceColor = isLight ? SURFACE_LIGHT : SURFACE_DARK
  const brassColor = isLight ? BRASS_LIGHT : BRASS_DARK
  const dangerColor = isLight ? DANGER_LIGHT : DANGER_DARK
  const okColor = isLight ? OK_LIGHT : OK_DARK

  useEffect(() => {
    SystemUI.setBackgroundColorAsync(backgroundColor).catch(() => undefined)
  }, [backgroundColor])

  return {
    activeTheme: hasAdaptiveThemes ? 'system' : theme,
    backgroundColor,
    brassColor,
    dangerColor,
    fontSans: FONT_SANS,
    fontSansMedium: FONT_SANS_MEDIUM,
    fontSansSemibold: FONT_SANS_SEMIBOLD,
    fontSerif: FONT_SERIF,
    foregroundColor,
    iconColor: { default: mutedColor, selected: tintColor },
    indicatorColor: isLight ? '#E7E2D8' : '#24231F',
    isDark,
    isLight,
    lineColor,
    mutedColor,
    navigationHeaderOptions: {
      headerShadowVisible: false,
      headerStyle: { backgroundColor },
      headerTitleAlign: 'left',
      headerTintColor: foregroundColor,
      headerTitleStyle: { color: foregroundColor, fontFamily: FONT_SANS_SEMIBOLD },
    },
    okColor,
    surfaceColor,
    theme,
    themes,
    tintColor,
  }
}
