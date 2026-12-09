import { Stack } from 'expo-router/stack'

import { useTheme } from '@/features/shell/data-access/use-theme'
import { WalletUiHeaderButton } from '@/features/wallet/ui/wallet-ui-header-button'

export default function WalletLayout() {
  const { navigationHeaderOptions } = useTheme()

  return (
    <Stack
      screenOptions={{
        gestureEnabled: true,
        headerRight: () => <WalletUiHeaderButton />,
        ...navigationHeaderOptions,
      }}
    >
      <Stack.Screen name="index" options={{ title: 'Spend-to-Stack' }} />
      <Stack.Screen name="activity" options={{ title: 'Activity' }} />
    </Stack>
  )
}
