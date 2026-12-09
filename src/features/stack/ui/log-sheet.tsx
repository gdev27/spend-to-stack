import { cn } from 'heroui-native/utils'
import * as Haptics from 'expo-haptics'
import { useState } from 'react'
import { Pressable, TextInput, View } from 'react-native'

import { useTheme } from '@/features/shell/data-access/use-theme'
import { AppText } from '@/features/shell/ui/app-text'
import { MERCHANTS, describeRoundup, type MerchantChip } from '@/features/stack/copy'
import { popDigit, pushDigit } from '@/features/stack/keypad'
import { formatFiat, parseSpend, roundupCents, type FiatCurrency } from '@/features/stack/roundup'
import { ChoiceChip, PrimaryButton, Sheet, tone } from '@/features/stack/ui/chrome'

const CURRENCIES = ['EUR', 'USD', 'GBP'] as const
const DIGITS = [1, 2, 3, 4, 5, 6, 7, 8, 9] as const

export function LogSheet({
  homeCurrency,
  initialText,
  onAdd,
  onClose,
  visible,
}: {
  homeCurrency: FiatCurrency
  initialText?: string | null
  onAdd: (text: string) => void
  onClose: () => void
  visible: boolean
}) {
  const { fontSans, mutedColor } = useTheme()
  const parsed = initialText ? parseSpend(initialText) : null
  const [cents, setCents] = useState(parsed?.cents ?? 0)
  const [currency, setCurrency] = useState<FiatCurrency>(parsed?.currency ?? homeCurrency)
  const [chip, setChip] = useState<MerchantChip>('Coffee')
  const [place, setPlace] = useState(parsed?.merchant ?? '')

  const named = place.trim()
  const merchant = named || (chip === 'Other' ? null : chip)
  const rule = cents > 0 ? describeRoundup(cents, currency) : 'Enter what you spent. We keep whatever rounds it up.'

  function add() {
    if (cents <= 0) return
    const money = formatFiat(cents / 100, currency)
    const text = merchant ? `You spent ${money} at ${merchant}` : `You spent ${money}`
    onAdd(text)
  }

  return (
    <Sheet onClose={onClose} visible={visible}>
      <View className="gap-4">
        <AppText className={cn('text-[13px]', tone.muted)} weight="medium">
          Log a spend
        </AppText>
        <AppText
          className={tone.ink}
          serif
          style={{ fontSize: 44, fontVariant: ['tabular-nums'], letterSpacing: -0.6, lineHeight: 52 }}
        >
          {formatFiat(cents / 100, currency)}
        </AppText>
        <AppText
          className={cn('text-[15px] leading-6', cents > 0 && roundupCents(cents) === 0 ? tone.muted : tone.ink)}
        >
          {rule}
        </AppText>
        <View className="flex-row gap-2">
          {CURRENCIES.map((option) => (
            <ChoiceChip
              className="flex-1"
              key={option}
              label={option}
              onPress={() => setCurrency(option)}
              selected={option === currency}
            />
          ))}
        </View>
        <View className="flex-row flex-wrap gap-2">
          {MERCHANTS.map((option) => (
            <ChoiceChip
              className="min-w-[47%] flex-1"
              key={option}
              label={option}
              onPress={() => setChip(option)}
              selected={option === chip}
            />
          ))}
        </View>
        <TextInput
          autoCorrect={false}
          className="min-h-12 rounded-[14px] border border-[#E4E0D8] px-3 text-[15px] text-[#1A1916] dark:border-[rgba(244,241,234,0.10)] dark:text-[#F4F1EA]"
          onChangeText={setPlace}
          placeholder="Place, optional"
          placeholderTextColor={mutedColor}
          style={{ fontFamily: fontSans }}
          value={place}
        />
        <View className="flex-row flex-wrap">
          {DIGITS.map((digit) => (
            <Key key={digit} label={String(digit)} onPress={() => setCents((current) => pushDigit(current, digit))} />
          ))}
          <View className="h-[52px] w-1/3" />
          <Key label="0" onPress={() => setCents((current) => pushDigit(current, 0))} />
          <Key label="⌫" onPress={() => setCents((current) => popDigit(current))} />
        </View>
        <PrimaryButton disabled={cents <= 0} label="Add" onPress={add} />
      </View>
    </Sheet>
  )
}

function Key({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      className="h-[52px] w-1/3 items-center justify-center"
      onPress={() => {
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined)
        onPress()
      }}
    >
      <AppText className={cn('text-[22px]', tone.ink)} weight="medium">
        {label}
      </AppText>
    </Pressable>
  )
}
