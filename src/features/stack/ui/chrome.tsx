import { cn } from 'heroui-native/utils'
import { useEffect, useState, type ReactNode } from 'react'
import { Animated, Modal, Pressable, View, type StyleProp, type ViewStyle } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { AppText } from '@/features/shell/ui/app-text'
import type { StackAsset } from '@/features/stack/assets'

export const tone = {
  brass: 'text-[#8C6A2F] dark:text-[#E4C27A]',
  danger: 'text-[#9A4030] dark:text-[#E07A68]',
  ink: 'text-[#1A1916] dark:text-[#F4F1EA]',
  inverse: 'text-[#F6F5F2] dark:text-[#10110F]',
  muted: 'text-[#6F6A62] dark:text-[#9C978C]',
  ok: 'text-[#2E6B45] dark:text-[#8FBF7A]',
} as const

export function Eyebrow({ children }: { children: string }) {
  return (
    <AppText className={cn('text-[11px] uppercase', tone.muted)} style={{ letterSpacing: 1.4 }} weight="medium">
      {children}
    </AppText>
  )
}

export function Surface({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <View
      className={cn(
        'rounded-[20px] border border-[#E4E0D8] bg-white p-4 dark:border-[rgba(244,241,234,0.10)] dark:bg-[#1C1B17]',
        className,
      )}
    >
      {children}
    </View>
  )
}

export function PrimaryButton({
  disabled,
  label,
  onPress,
}: {
  disabled?: boolean
  label: string
  onPress: () => void
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: Boolean(disabled) }}
      className="min-h-[52px] items-center justify-center rounded-[14px] bg-[#1A1916] px-4 dark:bg-[#F4F1EA]"
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => ({ opacity: disabled ? 0.4 : pressed ? 0.82 : 1 })}
    >
      <AppText className={cn('text-center text-[15px]', tone.inverse)} weight="semibold">
        {label}
      </AppText>
    </Pressable>
  )
}

export function QuietButton({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" className="min-h-[44px] items-center justify-center" onPress={onPress}>
      <AppText className={cn('text-[15px]', tone.ink)} weight="semibold">
        {label}
      </AppText>
    </Pressable>
  )
}

export function Sheet({ children, onClose, visible }: { children: ReactNode; onClose: () => void; visible: boolean }) {
  const insets = useSafeAreaInsets()
  return (
    <Modal animationType="slide" onRequestClose={onClose} statusBarTranslucent transparent visible={visible}>
      <Pressable accessibilityRole="button" className="flex-1 justify-end bg-black/50" onPress={onClose}>
        <Pressable
          className="rounded-t-[28px] bg-[#F6F5F2] px-5 pt-5 dark:bg-[#171815]"
          onPress={() => undefined}
          style={{ paddingBottom: insets.bottom + 20 }}
        >
          <View className="mb-4 h-1 w-10 self-center rounded-full bg-[#E4E0D8] dark:bg-white/20" />
          {children}
        </Pressable>
      </Pressable>
    </Modal>
  )
}

export function GoalBar({ fraction, label }: { fraction: number; label: string }) {
  const width = `${Math.round(Math.min(1, Math.max(0, fraction)) * 100)}%` as `${number}%`
  return (
    <View className="gap-2">
      <View className="h-1.5 overflow-hidden rounded-full bg-[#E4E0D8] dark:bg-white/10">
        <View className="h-full rounded-full bg-[#8C6A2F] dark:bg-[#E4C27A]" style={{ width }} />
      </View>
      <AppText className={cn('text-[13px]', tone.muted)}>{label}</AppText>
    </View>
  )
}

export function AssetChoice({
  asset,
  onPress,
  selected,
}: {
  asset: StackAsset
  onPress: () => void
  selected: boolean
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      className={cn(
        'gap-1 rounded-[20px] border-2 px-4 py-3',
        selected
          ? 'border-[#8C6A2F] bg-white dark:border-[#E4C27A] dark:bg-[#1C1B17]'
          : 'border-[#E4E0D8] bg-transparent dark:border-[rgba(244,241,234,0.10)]',
      )}
      onPress={onPress}
    >
      <View className="flex-row items-baseline justify-between gap-3">
        <AppText className={cn('text-[15px]', tone.ink)} weight="semibold">
          {asset.symbol}
        </AppText>
        <AppText className={cn('text-[13px]', tone.muted)}>{asset.name}</AppText>
      </View>
      <AppText className={cn('text-[13px] leading-5', tone.muted)}>{asset.reason}</AppText>
    </Pressable>
  )
}

export function ChoiceChip({
  className,
  label,
  onPress,
  selected,
}: {
  className?: string
  label: string
  onPress: () => void
  selected: boolean
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      className={cn(
        'min-h-11 items-center justify-center rounded-[14px] border px-2',
        selected
          ? 'border-[#8C6A2F] bg-[#8C6A2F] dark:border-[#E4C27A] dark:bg-[#E4C27A]'
          : 'border-[#E4E0D8] bg-transparent dark:border-[rgba(244,241,234,0.10)]',
        className,
      )}
      onPress={onPress}
    >
      <AppText
        className={cn('text-[13px]', selected ? 'text-[#F6F5F2] dark:text-[#10110F]' : tone.ink)}
        weight="semibold"
      >
        {label}
      </AppText>
    </Pressable>
  )
}

export function Pulse({ style }: { style?: StyleProp<ViewStyle> }) {
  const [opacity] = useState(() => new Animated.Value(0.45))
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, { duration: 700, toValue: 1, useNativeDriver: true }),
        Animated.timing(opacity, { duration: 700, toValue: 0.45, useNativeDriver: true }),
      ]),
    )
    loop.start()
    return () => loop.stop()
  }, [opacity])
  return <Animated.View className="h-4 w-44 rounded-md bg-[#E4E0D8] dark:bg-white/10" style={[style, { opacity }]} />
}
