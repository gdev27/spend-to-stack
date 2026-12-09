import Constants from 'expo-constants'
import { Link } from 'expo-router'
import { useMemo, useState } from 'react'
import { Alert, Pressable, TextInput, View } from 'react-native'
import { useMMKVString } from 'react-native-mmkv'
import { useMobileWallet } from '@wallet-ui/react-native-kit'
import { cn } from 'heroui-native/utils'

import { useAppCluster } from '@/features/cluster/data-access/cluster-provider'
import { useTheme } from '@/features/shell/data-access/use-theme'
import { AppText } from '@/features/shell/ui/app-text'
import { ShellUiPage } from '@/features/shell/ui/shell-ui-page'
import { ShellUiThemeSwitcher } from '@/features/shell/ui/shell-ui-theme-switcher'
import { findAsset, STACK_ASSETS } from '@/features/stack/assets'
import { networkCopy, PUBLIC_NOTE } from '@/features/stack/copy'
import {
  GOAL_KEY,
  HOME_CURRENCY_KEY,
  LEDGER_KEY,
  ledgerStorage,
  parseGoal,
  parseHomeCurrency,
  parseLedger,
  TARGET_KEY,
} from '@/features/stack/ledger'
import { formatFiat } from '@/features/stack/roundup'
import { AssetChoice, ChoiceChip, Eyebrow, QuietButton, Surface, tone } from '@/features/stack/ui/chrome'
import { ellipsify } from '@/features/wallet/util/ellipsify'
import { formatError } from '@/features/wallet/util/format-error'
import packageJson from '../../../package.json'

const CURRENCIES = ['EUR', 'USD', 'GBP'] as const

export function SettingsFeatureEntry() {
  const { fontSans, mutedColor } = useTheme()
  const { cluster } = useAppCluster()
  const { account, connect, disconnect } = useMobileWallet()
  const storage = useMemo(() => ledgerStorage(), [])
  const [rawLedger, setRawLedger] = useMMKVString(LEDGER_KEY, storage)
  const [rawTarget, setRawTarget] = useMMKVString(TARGET_KEY, storage)
  const [rawHome, setRawHome] = useMMKVString(HOME_CURRENCY_KEY, storage)
  const [rawGoal, setRawGoal] = useMMKVString(GOAL_KEY, storage)
  const home = parseHomeCurrency(rawHome)
  const goal = parseGoal(rawGoal)
  const asset = findAsset(rawTarget)
  const [goalText, setGoalText] = useState(String(goal))
  const [walletError, setWalletError] = useState<string | null>(null)
  const network = networkCopy(cluster.id)
  const spendCount = parseLedger(rawLedger).length
  const appName = Constants.expoConfig?.name ?? 'Spend-to-Stack'

  function commitGoal() {
    const value = Number(goalText)
    if (!Number.isFinite(value) || value <= 0 || value > 1_000_000) {
      setGoalText(String(goal))
      return
    }
    const next = String(Math.round(value * 100) / 100)
    setRawGoal(next)
    setGoalText(next)
  }

  function clearSpends() {
    Alert.alert('Clear spends', 'Remove every logged spend from this phone?', [
      { style: 'cancel', text: 'Cancel' },
      {
        onPress: () => setRawLedger(JSON.stringify([])),
        style: 'destructive',
        text: 'Clear',
      },
    ])
  }

  async function onConnect() {
    setWalletError(null)
    try {
      await connect()
    } catch (error) {
      if (!connectionCanceled(error)) setWalletError(formatError(error))
    }
  }

  return (
    <ShellUiPage>
      <View className="gap-2">
        <Eyebrow>Home currency</Eyebrow>
        <View className="flex-row gap-2">
          {CURRENCIES.map((currency) => (
            <ChoiceChip
              className="flex-1"
              key={currency}
              label={currency}
              onPress={() => setRawHome(currency)}
              selected={currency === home}
            />
          ))}
        </View>
      </View>

      <Surface className="gap-2">
        <Eyebrow>Goal</Eyebrow>
        <AppText className={cn('text-[13px] leading-5', tone.muted)}>
          {`Spare change you want waiting before you stack. Now ${formatFiat(goal, home)}.`}
        </AppText>
        <TextInput
          className="min-h-12 rounded-[14px] border border-[#E4E0D8] px-3 text-[15px] text-[#1A1916] dark:border-[rgba(244,241,234,0.10)] dark:text-[#F4F1EA]"
          keyboardType="decimal-pad"
          onBlur={commitGoal}
          onChangeText={setGoalText}
          onSubmitEditing={commitGoal}
          placeholder={String(goal)}
          placeholderTextColor={mutedColor}
          style={{ fontFamily: fontSans }}
          value={goalText}
        />
      </Surface>

      <View className="gap-2">
        <Eyebrow>Asset</Eyebrow>
        {STACK_ASSETS.map((option) => (
          <AssetChoice
            asset={option}
            key={option.id}
            onPress={() => setRawTarget(option.id)}
            selected={option.id === asset.id}
          />
        ))}
      </View>

      <Surface className="gap-2">
        <Eyebrow>Wallet</Eyebrow>
        {account ? (
          <>
            <AppText className={cn('text-[15px]', tone.ink)} weight="semibold">
              {ellipsify(account.address, 6)}
            </AppText>
            <QuietButton
              label="Disconnect"
              onPress={() => {
                void disconnect()
              }}
            />
          </>
        ) : (
          <QuietButton label="Connect wallet" onPress={() => void onConnect()} />
        )}
        {walletError ? <AppText className={cn('text-[13px] leading-5', tone.danger)}>{walletError}</AppText> : null}
      </Surface>

      <View className="gap-2">
        <Eyebrow>Appearance</Eyebrow>
        <ShellUiThemeSwitcher />
      </View>

      <Link asChild href="/settings/cluster">
        <Pressable accessibilityRole="button">
          <Surface className="gap-1">
            <View className="flex-row items-center justify-between">
              <AppText className={cn('text-[15px]', tone.ink)} weight="semibold">
                Network
              </AppText>
              <AppText className={cn('text-[13px]', tone.brass)} weight="semibold">
                {network.title}
              </AppText>
            </View>
            <AppText className={cn('text-[13px] leading-5', tone.muted)}>{network.detail}</AppText>
          </Surface>
        </Pressable>
      </Link>

      <AppText className={cn('text-[13px] leading-5', tone.muted)}>{PUBLIC_NOTE}</AppText>
      {spendCount > 0 ? <QuietButton label="Clear spends" onPress={clearSpends} /> : null}
      <AppText
        className={cn('py-3 text-center text-[12px]', tone.muted)}
      >{`${appName} v${packageJson.version}`}</AppText>
    </ShellUiPage>
  )
}

function connectionCanceled(error: unknown) {
  const code = error !== null && typeof error === 'object' && 'code' in error ? String(error.code) : ''
  const message = error instanceof Error ? error.message : ''
  return (
    code === 'ERROR_ASSOCIATION_CANCELLED' ||
    message.includes('CancellationException') ||
    message.includes('Local association cancelled by user')
  )
}
