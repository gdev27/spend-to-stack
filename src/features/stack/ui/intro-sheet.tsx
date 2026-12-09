import { View } from 'react-native'

import { AppText } from '@/features/shell/ui/app-text'
import { BANK_LINE, INTRO_BODY } from '@/features/stack/copy'
import { PrimaryButton, QuietButton, Sheet, tone } from '@/features/stack/ui/chrome'
import { cn } from 'heroui-native/utils'

export function IntroSheet({
  canLoadSample,
  onClose,
  onLog,
  onSample,
  visible,
}: {
  canLoadSample: boolean
  onClose: () => void
  onLog: () => void
  onSample: () => void
  visible: boolean
}) {
  return (
    <Sheet onClose={onClose} visible={visible}>
      <View className="gap-4">
        <AppText className={cn('text-[13px] uppercase', tone.muted)} style={{ letterSpacing: 1.4 }} weight="medium">
          Spare change
        </AppText>
        <AppText className={tone.ink} serif style={{ fontSize: 36, lineHeight: 42 }}>
          Keep the cents.
        </AppText>
        <AppText className={cn('text-[16px] leading-6', tone.ink)}>{INTRO_BODY}</AppText>
        <AppText className={cn('text-[15px] leading-6', tone.muted)}>{BANK_LINE}</AppText>
        <PrimaryButton label="Log a spend" onPress={onLog} />
        {canLoadSample ? (
          <QuietButton label="Load a sample week" onPress={onSample} />
        ) : (
          <QuietButton label="Continue" onPress={onClose} />
        )}
      </View>
    </Sheet>
  )
}
