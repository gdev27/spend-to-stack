import { View } from 'react-native'

import { AppText } from '@/features/shell/ui/app-text'
import { COINGECKO_ATTRIBUTION } from '@/features/stack/roundup'
import { PrimaryButton, Pulse, Sheet, tone } from '@/features/stack/ui/chrome'
import { cn } from 'heroui-native/utils'

export function BuySheet({
  balanceText,
  busy,
  canSign,
  cappedText,
  error,
  impact,
  inText,
  loading,
  onClose,
  onSwap,
  outText,
  symbol,
  visible,
}: {
  balanceText: string
  busy: boolean
  canSign: boolean
  cappedText: string | null
  error: string | null
  impact: string | null
  inText: string | null
  loading: boolean
  onClose: () => void
  onSwap: () => void
  outText: string | null
  symbol: string
  visible: boolean
}) {
  return (
    <Sheet onClose={onClose} visible={visible}>
      <View className="gap-3">
        <AppText className={cn('text-[13px]', tone.muted)} weight="medium">
          Buy with USDC
        </AppText>
        <AppText className={cn('text-[15px] leading-6', tone.ink)}>
          {`This swaps USDC you already hold for ${symbol}. The size is your waiting round-up, capped by your balance. Your bank is not charged.`}
        </AppText>
        <AppText className={cn('text-[15px]', tone.ink)} weight="semibold">
          {balanceText}
        </AppText>
        {loading ? <Pulse /> : null}
        {cappedText ? <AppText className={cn('text-[15px]', tone.ink)}>{cappedText}</AppText> : null}
        {inText ? <Line label="In" value={inText} /> : null}
        {outText ? <Line label="Out" value={outText} /> : null}
        {impact ? <Line label="Price impact" value={impact} /> : null}
        <AppText className={cn('text-[12px] leading-5', tone.muted)}>
          {`Quote from Jupiter. ${COINGECKO_ATTRIBUTION}.`}
        </AppText>
        {error ? <AppText className={cn('text-[13px] leading-5', tone.danger)}>{error}</AppText> : null}
        <PrimaryButton
          disabled={!canSign || busy || loading}
          label={busy ? 'Waiting for wallet' : `Buy ${symbol}`}
          onPress={onSwap}
        />
      </View>
    </Sheet>
  )
}

function Line({ label, value }: { label: string; value: string }) {
  return (
    <View className="flex-row items-baseline justify-between gap-3">
      <AppText className={cn('text-[13px]', tone.muted)}>{label}</AppText>
      <AppText className={cn('text-[15px]', tone.ink)} style={{ fontVariant: ['tabular-nums'] }} weight="semibold">
        {value}
      </AppText>
    </View>
  )
}
