import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { AppIdentity } from '@wallet-ui/react-native-kit'
import { MobileWalletProvider } from '@wallet-ui/react-native-kit'
import {
  InstrumentSans_400Regular,
  InstrumentSans_500Medium,
  InstrumentSans_600SemiBold,
} from '@expo-google-fonts/instrument-sans'
import { InstrumentSerif_400Regular } from '@expo-google-fonts/instrument-serif'
import { useFonts } from 'expo-font'
import * as SplashScreen from 'expo-splash-screen'
import { HeroUINativeProvider } from 'heroui-native/provider'
import { useEffect, type PropsWithChildren, type ReactNode } from 'react'
import { View } from 'react-native'
import { GestureHandlerRootView } from 'react-native-gesture-handler'

import { ClusterProvider, useAppCluster } from '@/features/cluster/data-access/cluster-provider'
import { createClusterProps } from '@/features/cluster/data-access/create-cluster-props'
import { useTheme } from '@/features/shell/data-access/use-theme'
import { ShellUiThemeStatusBar } from '@/features/shell/ui/shell-ui-theme-status-bar'

const identity: AppIdentity = { name: 'Spend-to-Stack', uri: 'spend-to-stack://spend-to-stack' }
const queryClient = new QueryClient()
const clusterConfig = createClusterProps()

SplashScreen.preventAutoHideAsync().catch(() => undefined)

export function AppProviders({ children }: { children: ReactNode }) {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <FontGate>
        <HeroUINativeProvider config={{ devInfo: { stylingPrinciples: false } }}>
          <QueryClientProvider client={queryClient}>
            <ClusterProvider store={clusterConfig.store}>
              <AppWalletProviders>{children}</AppWalletProviders>
            </ClusterProvider>
          </QueryClientProvider>
        </HeroUINativeProvider>
      </FontGate>
    </GestureHandlerRootView>
  )
}

function FontGate({ children }: { children: ReactNode }) {
  const [loaded, error] = useFonts({
    InstrumentSans_400Regular,
    InstrumentSans_500Medium,
    InstrumentSans_600SemiBold,
    InstrumentSerif_400Regular,
  })

  useEffect(() => {
    if (loaded || error) SplashScreen.hideAsync().catch(() => undefined)
  }, [error, loaded])

  if (!loaded && !error) return <View style={{ backgroundColor: '#10110F', flex: 1 }} />
  return children
}

function AppWalletProviders({ children }: PropsWithChildren) {
  const { cluster } = useAppCluster()
  const { backgroundColor } = useTheme()

  return (
    <MobileWalletProvider cluster={cluster} identity={identity}>
      <View style={{ backgroundColor, flex: 1 }}>
        {children}
        <ShellUiThemeStatusBar />
      </View>
    </MobileWalletProvider>
  )
}
