import Ionicons from '@expo/vector-icons/Ionicons'
import { cn } from 'heroui-native/utils'
import type { ComponentProps } from 'react'
import { Pressable, Text, View } from 'react-native'

import type { Theme } from '@/features/shell/data-access/use-theme'
import { FONT_SANS_SEMIBOLD, setTheme, useTheme } from '@/features/shell/data-access/use-theme'

type ThemeIcon = ComponentProps<typeof Ionicons>['name']

const themeIcons: Record<Theme, ThemeIcon> = {
  dark: 'moon-outline',
  light: 'sunny-outline',
  system: 'phone-portrait-outline',
}

export function ShellUiThemeSwitcher() {
  const { activeTheme, themes } = useTheme()

  return (
    <View className="flex-row rounded-[20px] border border-[#E4E0D8] bg-[#F6F5F2] p-1 dark:border-[rgba(244,241,234,0.10)] dark:bg-[#10110F]">
      {themes.map((theme) => {
        const isSelected = activeTheme === theme.name

        return (
          <ThemeSwitcherItem
            icon={themeIcons[theme.name]}
            isSelected={isSelected}
            key={theme.name}
            label={theme.label}
            onPress={() => setTheme(theme.name)}
          />
        )
      })}
    </View>
  )
}

function ThemeSwitcherItem({
  icon,
  isSelected,
  label,
  onPress,
}: {
  icon: ThemeIcon
  isSelected: boolean
  label: string
  onPress(): void
}) {
  const { foregroundColor, mutedColor } = useTheme()
  const color = isSelected ? foregroundColor : mutedColor

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: isSelected }}
      className={cn(
        'min-h-16 flex-1 items-center justify-center gap-1 rounded-[14px] px-2 py-2',
        isSelected ? 'bg-white dark:bg-[#1C1B17]' : 'bg-transparent',
      )}
      onPress={onPress}
    >
      <Ionicons color={color} name={icon} size={22} />
      <Text
        className={cn(
          'text-sm',
          isSelected ? 'text-[#1A1916] dark:text-[#F4F1EA]' : 'text-[#6F6A62] dark:text-[#9C978C]',
        )}
        style={{ fontFamily: FONT_SANS_SEMIBOLD }}
      >
        {label}
      </Text>
    </Pressable>
  )
}
