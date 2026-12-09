import type { SolanaClusterId } from '@wallet-ui/react-native-kit'
import { useState } from 'react'
import { TextInput, View } from 'react-native'
import { cn } from 'heroui-native/utils'

import { useAppCluster } from '@/features/cluster/data-access/cluster-provider'
import { AppClusterSwitcher } from '@/features/core/ui/app-cluster-switcher'
import { useTheme } from '@/features/shell/data-access/use-theme'
import { AppText } from '@/features/shell/ui/app-text'
import { ShellUiPage } from '@/features/shell/ui/shell-ui-page'
import { networkCopy } from '@/features/stack/copy'
import { PrimaryButton, QuietButton, Surface, tone } from '@/features/stack/ui/chrome'

export function SettingsFeatureCluster() {
  const { cluster, clusters, resetClusters, updateClusterUrl } = useAppCluster()
  const { fontSans, mutedColor } = useTheme()
  const [selectedClusterId, setSelectedClusterId] = useState<SolanaClusterId>(cluster.id)
  const selectedCluster = clusters.find((item) => item.id === selectedClusterId) ?? clusters[0]
  const [draftUrls, setDraftUrls] = useState<Record<string, string>>({})
  const [status, setStatus] = useState<string | null>(null)
  const url = selectedCluster ? (draftUrls[selectedCluster.id] ?? selectedCluster.url) : ''
  const selectedCopy = selectedCluster ? networkCopy(selectedCluster.id) : null

  return (
    <ShellUiPage>
      <AppText className={cn('text-[15px] leading-6', tone.ink)}>
        Devnet is practice. Mainnet moves real SOL and USDC. Mainnet stays off until an RPC URL is saved.
      </AppText>
      <AppClusterSwitcher
        onSelectCluster={(clusterId) => {
          setSelectedClusterId(clusterId)
          setStatus(null)
        }}
        selectedClusterId={selectedClusterId}
      />
      {selectedCluster && selectedCopy ? (
        <Surface className="gap-3">
          <AppText className={cn('text-[15px]', tone.ink)} weight="semibold">
            {`${selectedCopy.title} URL`}
          </AppText>
          <AppText className={cn('text-[13px] leading-5', tone.muted)}>
            Leave the URL empty to keep this network visible but off.
          </AppText>
          <TextInput
            autoCapitalize="none"
            autoCorrect={false}
            className="min-h-12 rounded-[14px] border border-[#E4E0D8] px-3 text-[15px] text-[#1A1916] dark:border-[rgba(244,241,234,0.10)] dark:text-[#F4F1EA]"
            keyboardType="url"
            onChangeText={(value) => {
              setDraftUrls((current) => ({ ...current, [selectedCluster.id]: value }))
            }}
            placeholder="RPC URL"
            placeholderTextColor={mutedColor}
            style={{ fontFamily: fontSans }}
            value={url}
          />
          {status ? <AppText className={cn('text-[13px] leading-5', tone.muted)}>{status}</AppText> : null}
          <View className="gap-1">
            <PrimaryButton
              label="Save URL"
              onPress={() => {
                try {
                  updateClusterUrl(selectedCluster.id, url)
                  setDraftUrls((current) => {
                    const next = { ...current }
                    delete next[selectedCluster.id]
                    return next
                  })
                  setStatus(`${selectedCopy.title} URL saved.`)
                } catch (error) {
                  setStatus(error instanceof Error ? error.message : 'Unable to update the URL.')
                }
              }}
            />
            <QuietButton
              label="Reset to default"
              onPress={() => {
                resetClusters()
                setDraftUrls({})
                setStatus('Network settings reset to default.')
              }}
            />
          </View>
        </Surface>
      ) : null}
    </ShellUiPage>
  )
}
