import { useCallback, useEffect, useMemo, useState } from 'react'
import { Pressable, Text, View } from 'react-native'
import type { Account } from '@wallet-ui/react-native-kit'
import { useMobileWallet } from '@wallet-ui/react-native-kit'
import { useAppCluster } from '@/features/cluster/data-access/cluster-provider'
import { useWalletSignAndSendTransaction } from '@/features/wallet/data-access/use-wallet-sign-and-send-transaction'
import { WalletUiConnectButton } from '@/features/wallet/ui/wallet-ui-connect-button'
import { fetchPrices, fetchQuote, fetchTokenPrice } from './api'
import { addLedgerEntry, clearLedger, loadLedger } from './ledger-store'
import {
  TARGETS,
  USDC_MINT,
  ingestSpend,
  sumSpare,
  type LedgerEntry,
} from './roundup'

const SIM_TEXT = 'You spent €14.40 at Rewe'

export function RoundupFeature() {
  const wallet = useMobileWallet()
  const { account, connect } = wallet
  const [entries, setEntries] = useState<LedgerEntry[]>([])
  const [targetId, setTargetId] = useState<(typeof TARGETS)[number]['id']>('sol')
  const [status, setStatus] = useState<string | null>(null)
  const [estimate, setEstimate] = useState<string | null>(null)
  const [quote, setQuote] = useState<Record<string, unknown> | null>(null)
  const [liveTargets, setLiveTargets] = useState<string[]>(['sol'])

  useEffect(() => {
    setEntries(loadLedger())
  }, [])

  useEffect(() => {
    ;(async () => {
      const live: string[] = []
      for (const t of TARGETS) {
        try {
          const r = await fetchTokenPrice(t.mint)
          if (r.priceUsd != null && r.priceUsd > 0) live.push(t.id)
        } catch {
          // hide until proxy returns a live price
        }
      }
      if (live.length) setLiveTargets(live)
    })()
  }, [])

  const eurSpare = useMemo(() => sumSpare(entries, 'EUR'), [entries])
  const usdSpare = useMemo(() => sumSpare(entries, 'USD'), [entries])
  const gbpSpare = useMemo(() => sumSpare(entries, 'GBP'), [entries])

  const simulate = () => {
    const entry = ingestSpend(SIM_TEXT, true)
    if (!entry) {
      setStatus('Failed to parse simulate notification')
      return
    }
    setEntries(addLedgerEntry(entry))
    setStatus(`Simulated: ${SIM_TEXT} → spare €${entry.spare.toFixed(2)}`)
  }

  const refreshEstimate = useCallback(async () => {
    try {
      const prices = await fetchPrices('solana,bitcoin', 'usd,eur,gbp')
      const solEur = prices.data?.solana?.eur
      if (solEur && eurSpare > 0) {
        setEstimate(`≈ ${(eurSpare / solEur).toFixed(6)} SOL from €${eurSpare.toFixed(2)} spare`)
      } else {
        setEstimate('Add round-ups (or simulate) to estimate conversion')
      }
      setStatus('Prices refreshed · Data provided by CoinGecko')
    } catch (e) {
      setStatus(e instanceof Error ? e.message : 'price unavailable')
      setEstimate(null)
    }
  }, [eurSpare])

  const loadBatchQuote = async () => {
    try {
      const prices = await fetchPrices('usd-coin,solana', 'eur,usd')
      const usdcEur = prices.data?.['usd-coin']?.eur ?? 1
      const usdcAmount = eurSpare > 0 ? eurSpare / usdcEur : 0
      const amount = Math.max(1, Math.floor(usdcAmount * 1_000_000)).toString()
      const target = TARGETS.find((t) => t.id === targetId) ?? TARGETS[0]
      const q = (await fetchQuote(USDC_MINT, target.mint, amount, account?.address)) as Record<
        string,
        unknown
      >
      setQuote(q)
      setStatus(`Jupiter quote ready for ~${usdcAmount.toFixed(2)} USDC → ${target.symbol}`)
    } catch (e) {
      setStatus(e instanceof Error ? e.message : 'quote unavailable')
    }
  }

  return (
    <View className="gap-4">
      <Text className="text-2xl font-semibold text-white">Spend-to-Stack</Text>
      <Text className="text-sm text-zinc-400">
        Zero-API bank round-ups on Seeker. Spare change stays on-device; prices via CoinGecko proxy.
      </Text>

      {!account ? (
        <WalletUiConnectButton connect={connect} size="lg">
          Connect Wallet (MWA)
        </WalletUiConnectButton>
      ) : (
        <Text className="text-xs text-emerald-400">
          Connected · {account.address.slice(0, 4)}…{account.address.slice(-4)}
        </Text>
      )}

      <Pressable onPress={simulate} className="rounded-xl bg-emerald-400 px-4 py-3">
        <Text className="text-center font-semibold text-black">Simulate Spend Notification</Text>
      </Pressable>
      <Text className="text-xs text-zinc-500">
        Judge path: parses &quot;{SIM_TEXT}&quot; through the same ingest() as a real notification listener.
      </Text>

      <View className="gap-2 rounded-2xl border border-zinc-700 bg-zinc-900/80 p-4">
        <Text className="text-sm text-zinc-300">Ledger spare change</Text>
        <Text className="text-white">
          EUR €{eurSpare.toFixed(2)} · USD ${usdSpare.toFixed(2)} · GBP £{gbpSpare.toFixed(2)}
        </Text>
        <Text className="text-xs text-zinc-500">{entries.length} events</Text>
        {entries.slice(0, 6).map((e) => (
          <Text key={e.id} className="text-xs text-zinc-400">
            {e.simulated ? '[sim] ' : ''}
            {e.currency} {e.amount.toFixed(2)} → spare {e.spare.toFixed(2)}
          </Text>
        ))}
        <Pressable
          onPress={() => {
            clearLedger()
            setEntries([])
          }}
        >
          <Text className="text-xs text-amber-400">Clear ledger</Text>
        </Pressable>
      </View>

      <View className="flex-row flex-wrap gap-2">
        {TARGETS.filter((t) => liveTargets.includes(t.id)).map((t) => (
          <Pressable
            key={t.id}
            onPress={() => setTargetId(t.id)}
            className={`rounded-full px-3 py-2 ${targetId === t.id ? 'bg-white' : 'bg-zinc-800'}`}
          >
            <Text className={targetId === t.id ? 'text-black' : 'text-zinc-200'}>{t.symbol}</Text>
          </Pressable>
        ))}
      </View>

      <Pressable onPress={() => void refreshEstimate()} className="rounded-xl border border-zinc-600 px-4 py-3">
        <Text className="text-center text-zinc-100">Refresh CoinGecko conversion</Text>
      </Pressable>
      {estimate ? <Text className="text-sm text-emerald-300">{estimate}</Text> : null}

      <Pressable onPress={() => void loadBatchQuote()} className="rounded-xl border border-zinc-600 px-4 py-3">
        <Text className="text-center text-zinc-100">Load Jupiter batch quote</Text>
      </Pressable>
      {quote ? (
        <Text className="text-xs text-zinc-500">{JSON.stringify(quote).slice(0, 280)}…</Text>
      ) : null}

      {account ? (
        <BatchSignButton
          account={account}
          wallet={wallet}
          eurSpare={eurSpare}
          entries={entries.length}
          targetId={targetId}
          onStatus={setStatus}
        />
      ) : (
        <Text className="text-xs text-zinc-500">Connect wallet to sign the batch record memo.</Text>
      )}

      {quote?.transaction ? (
        <Text className="text-xs text-emerald-400">
          Sign swap available: Jupiter returned a transaction for the connected taker. Submit it via
          your wallet when USDC covers the batch.
        </Text>
      ) : null}

      {status ? <Text className="text-xs text-zinc-400">{status}</Text> : null}
      <Text className="text-center text-[11px] text-zinc-500">Data provided by CoinGecko</Text>
    </View>
  )
}

function BatchSignButton({
  account,
  wallet,
  eurSpare,
  entries,
  targetId,
  onStatus,
}: {
  account: Account
  wallet: ReturnType<typeof useMobileWallet>
  eurSpare: number
  entries: number
  targetId: string
  onStatus: (s: string) => void
}) {
  const { client } = useAppCluster()
  const signSend = useWalletSignAndSendTransaction({
    account,
    client,
    getTransactionSigner: wallet.getTransactionSigner,
  })

  return (
    <Pressable
      onPress={() => {
        void (async () => {
          const memo = [
            'Spend-to-Stack batch RECORD',
            `entries=${entries}`,
            `eurSpare=${eurSpare.toFixed(2)}`,
            `target=${targetId}`,
            'Data provided by CoinGecko',
          ].join(' | ')
          try {
            const sig = await signSend.mutateAsync(memo)
            onStatus(`Signed batch record memo: ${sig}`)
          } catch (e) {
            onStatus(e instanceof Error ? e.message : 'sign failed')
          }
        })()
      }}
      className="rounded-xl bg-white px-4 py-3"
    >
      <Text className="text-center font-semibold text-black">Sign batch record (MWA memo)</Text>
    </Pressable>
  )
}
