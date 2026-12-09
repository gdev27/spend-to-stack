import type { Lamports } from '@solana/kit'
import { Account, useMobileWallet } from '@wallet-ui/react-native-kit'
import { useToast } from 'heroui-native/toast'
import { useState } from 'react'
import { Modal, Pressable, Text, View } from 'react-native'

import { useTheme } from '@/features/shell/data-access/use-theme'
import { useGetBalance } from '@/features/wallet/data-access/use-get-balance'
import { useGetPrimarySkrDomain } from '@/features/wallet/data-access/use-get-primary-skr-domain'
import { useHasSeekerGenesisToken } from '@/features/wallet/data-access/use-has-seeker-genesis-token'
import { ellipsify } from '@/features/wallet/util/ellipsify'
import { formatError } from '@/features/wallet/util/format-error'

const LAMPORTS_PER_SOL = 1_000_000_000n
const WALLET_CONNECT_TOAST_ID = 'wallet-connect-error'

function formatLamports(lamports: Lamports) {
  const fractional = lamports % LAMPORTS_PER_SOL
  const whole = lamports / LAMPORTS_PER_SOL
  if (fractional === 0n) return `${whole.toLocaleString()} SOL`
  const fractionalDisplay = fractional.toString().padStart(9, '0').replace(/0+$/, '')
  return `${whole.toLocaleString()}.${fractionalDisplay} SOL`
}

function isWalletConnectionCanceled(error: unknown) {
  const code = error !== null && typeof error === 'object' && 'code' in error ? String(error.code) : ''
  const message = error instanceof Error ? error.message : ''
  return (
    code === 'ERROR_ASSOCIATION_CANCELLED' ||
    message.includes('CancellationException') ||
    message.includes('Local association cancelled by user')
  )
}

export function WalletUiHeaderButton() {
  const { account, connect, disconnect } = useMobileWallet()
  const { toast } = useToast()
  const { fontSans, fontSansSemibold, fontSerif, foregroundColor, lineColor, mutedColor, surfaceColor } = useTheme()
  const [open, setOpen] = useState(false)

  async function handleConnect() {
    try {
      toast.hide(WALLET_CONNECT_TOAST_ID)
      await connect()
    } catch (error) {
      const canceled = isWalletConnectionCanceled(error)
      toast.show({
        description: canceled ? 'The wallet connection request was dismissed.' : formatError(error),
        id: WALLET_CONNECT_TOAST_ID,
        label: canceled ? 'Wallet connection canceled' : 'Could not connect wallet',
        placement: 'bottom',
        variant: canceled ? 'warning' : 'danger',
      })
    }
  }

  if (!account) {
    return (
      <Pressable
        accessibilityRole="button"
        onPress={() => void handleConnect()}
        style={({ pressed }) => ({
          borderColor: lineColor,
          borderRadius: 14,
          borderWidth: 1,
          marginRight: 12,
          opacity: pressed ? 0.7 : 1,
          paddingHorizontal: 12,
          paddingVertical: 8,
        })}
      >
        <Text style={{ color: foregroundColor, fontFamily: fontSansSemibold, fontSize: 13 }}>Connect</Text>
      </Pressable>
    )
  }

  return (
    <>
      <Pressable
        accessibilityRole="button"
        onPress={() => setOpen(true)}
        style={({ pressed }) => ({
          borderColor: lineColor,
          borderRadius: 14,
          borderWidth: 1,
          marginRight: 12,
          opacity: pressed ? 0.7 : 1,
          paddingHorizontal: 12,
          paddingVertical: 8,
        })}
      >
        <Text style={{ color: foregroundColor, fontFamily: fontSansSemibold, fontSize: 13 }}>
          {ellipsify(account.address, 4)}
        </Text>
      </Pressable>
      <Modal animationType="fade" transparent visible={open} onRequestClose={() => setOpen(false)}>
        <Pressable
          accessibilityRole="button"
          onPress={() => setOpen(false)}
          style={{ backgroundColor: 'rgba(16,17,15,0.45)', flex: 1, justifyContent: 'flex-end' }}
        >
          <Pressable
            onPress={() => undefined}
            style={{
              backgroundColor: surfaceColor,
              borderTopLeftRadius: 28,
              borderTopRightRadius: 28,
              gap: 16,
              paddingBottom: 28,
              paddingHorizontal: 20,
              paddingTop: 20,
            }}
          >
            <AccountSheet
              account={account}
              disconnect={disconnect}
              fontSans={fontSans}
              fontSerif={fontSerif}
              fontSemibold={fontSansSemibold}
              foregroundColor={foregroundColor}
              mutedColor={mutedColor}
              onClose={() => setOpen(false)}
            />
          </Pressable>
        </Pressable>
      </Modal>
    </>
  )
}

function AccountSheet({
  account,
  disconnect,
  fontSans,
  fontSerif,
  fontSemibold,
  foregroundColor,
  mutedColor,
  onClose,
}: {
  account: Account
  disconnect: () => Promise<void>
  fontSans: string
  fontSerif: string
  fontSemibold: string
  foregroundColor: string
  mutedColor: string
  onClose: () => void
}) {
  const balance = useGetBalance(account.address)
  const { data: skrDomain } = useGetPrimarySkrDomain(account.address)
  const { data: isSeekerVerified } = useHasSeekerGenesisToken(account.address)
  const [busy, setBusy] = useState(false)
  const value = balance.data?.value
  const balanceText = value !== undefined ? formatLamports(value) : balance.isError ? 'Unable to load' : 'Loading'

  async function handleDisconnect() {
    setBusy(true)
    try {
      await disconnect()
      onClose()
    } finally {
      setBusy(false)
    }
  }

  return (
    <View style={{ gap: 16 }}>
      <Text style={{ color: foregroundColor, fontFamily: fontSemibold, fontSize: 20 }}>Account</Text>
      <View style={{ gap: 4 }}>
        <Text style={{ color: foregroundColor, fontFamily: fontSans, fontSize: 16 }}>
          {skrDomain ?? ellipsify(account.address, 6)}
        </Text>
        {skrDomain ? (
          <Text style={{ color: mutedColor, fontFamily: fontSans, fontSize: 13 }}>{ellipsify(account.address, 6)}</Text>
        ) : null}
        {isSeekerVerified ? (
          <Text style={{ color: mutedColor, fontFamily: fontSans, fontSize: 13 }}>Seeker</Text>
        ) : null}
      </View>
      <View style={{ gap: 4 }}>
        <Text style={{ color: mutedColor, fontFamily: fontSans, fontSize: 13 }}>SOL balance</Text>
        <Text style={{ color: foregroundColor, fontFamily: fontSerif, fontSize: 28, fontVariant: ['tabular-nums'] }}>
          {balanceText}
        </Text>
      </View>
      <Pressable
        accessibilityRole="button"
        disabled={busy}
        onPress={() => void handleDisconnect()}
        style={{ opacity: busy ? 0.5 : 1, paddingVertical: 8 }}
      >
        <Text style={{ color: foregroundColor, fontFamily: fontSemibold, fontSize: 15 }}>Disconnect</Text>
      </Pressable>
    </View>
  )
}
