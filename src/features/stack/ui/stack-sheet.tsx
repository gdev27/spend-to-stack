import { View } from 'react-native'

import { AppText } from '@/features/shell/ui/app-text'
import { feeLine, stackExplainer } from '@/features/stack/copy'
import { PrimaryButton, Sheet, tone } from '@/features/stack/ui/chrome'
import { cn } from 'heroui-native/utils'

export function StackSheet({
  busy,
  connected,
  error,
  feeClusterId,
  figure,
  onClose,
  onConfirm,
  roundupCount,
  subline,
  symbol,
  transactionCount,
  visible,
}: {
  busy: boolean
  connected: boolean
  error: string | null
  feeClusterId: string
  figure: string
  onClose: () => void
  onConfirm: () => void
  roundupCount: number
  subline: string
  symbol: string
  transactionCount: number
  visible: boolean
}) {
  const countLabel = `${roundupCount} round-up${roundupCount === 1 ? '' : 's'}`
  const confirm = !connected ? 'Connect wallet' : busy ? 'Waiting for wallet' : `Stack into ${symbol}`
  return (
    <Sheet onClose={onClose} visible={visible}>
      <View className="gap-3">
        <AppText className={cn('text-[13px]', tone.muted)} weight="medium">
          {countLabel}
        </AppText>
        <AppText
          className={tone.ink}
          serif
          style={{ fontSize: 44, fontVariant: ['tabular-nums'], letterSpacing: -0.6, lineHeight: 50 }}
        >
          {figure}
        </AppText>
        <AppText className={cn('text-[15px] leading-6', tone.ink)}>{subline}</AppText>
        <AppText className={cn('text-[15px] leading-6', tone.muted)}>{stackExplainer(transactionCount)}</AppText>
        <AppText className={cn('text-[13px] leading-5', tone.muted)}>{feeLine(feeClusterId)}</AppText>
        {error ? <AppText className={cn('text-[13px] leading-5', tone.danger)}>{error}</AppText> : null}
        <PrimaryButton disabled={busy} label={confirm} onPress={onConfirm} />
      </View>
    </Sheet>
  )
}
