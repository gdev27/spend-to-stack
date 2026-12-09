import { useMemo, useState } from 'react'
import { Pressable, Text, View } from 'react-native'
import { useMMKVString } from 'react-native-mmkv'
import { useMobileWallet } from '@wallet-ui/react-native-kit'
import { Button } from 'heroui-native/button'
import { Card } from 'heroui-native/card'
import { Chip } from 'heroui-native/chip'
import { Input } from 'heroui-native/input'

import { useAppCluster } from '@/features/cluster/data-access/cluster-provider'
import { ShellUiPage } from '@/features/shell/ui/shell-ui-page'
import { ShellUiPageHeader } from '@/features/shell/ui/shell-ui-page-header'
import { findAsset, MIN_SWAP_BASE_UNITS, STACK_ASSETS, USDC_DECIMALS, type StackAsset } from '@/features/stack/assets'
import { fetchUsdcSwapOrder, signAndExecuteSwap, type JupiterOrder } from '@/features/stack/jupiter'
import {
  createLedgerEntry,
  LEDGER_KEY,
  ledgerStorage,
  parseLedger,
  TARGET_KEY,
  type LedgerEntry,
} from '@/features/stack/ledger'
import { convertRoundups, priceSourceLabel, roundupsToUsdcBaseUnits, type ConversionLeg } from '@/features/stack/prices'
import {
  capUsdcSpend,
  COINGECKO_ATTRIBUTION,
  formatBaseUnits,
  formatFiat,
  formatFiatPrice,
  formatTokenAmount,
  parseSpend,
  pendingRoundupsByCurrency,
  SIMULATED_SPEND,
  type FiatCurrency,
} from '@/features/stack/roundup'
import { pendingStackEntries, signRoundupMemos, STACK_BATCH_LIMIT } from '@/features/stack/sign-memos'
import { fetchUsdcBalance } from '@/features/stack/usdc'
import { WalletFeatureAccount } from '@/features/wallet/wallet-feature-account'
import { WalletFeatureBalance } from '@/features/wallet/wallet-feature-balance'
import { WalletUiConnectButton } from '@/features/wallet/ui/wallet-ui-connect-button'
import { WalletUiStatusAlert } from '@/features/wallet/ui/wallet-ui-status-alert'
import { ellipsify } from '@/features/wallet/util/ellipsify'
import { formatError } from '@/features/wallet/util/format-error'

type Notice = {
  description: string
  status: 'danger' | 'success'
  title: string
}

type QuoteState = {
  needed: bigint
  order: JupiterOrder
  spend: bigint
}

const storage = ledgerStorage()

export function StackFeatureHome() {
  const wallet = useMobileWallet()
  const { account, connect, signTransactions } = wallet
  const { client, cluster } = useAppCluster()
  const [rawLedger, setRawLedger] = useMMKVString(LEDGER_KEY, storage)
  const [rawTarget, setRawTarget] = useMMKVString(TARGET_KEY, storage)
  const [customSpend, setCustomSpend] = useState('')
  const [spendNotice, setSpendNotice] = useState<Notice | null>(null)
  const [convertNotice, setConvertNotice] = useState<Notice | null>(null)
  const [signNotice, setSignNotice] = useState<Notice | null>(null)
  const [swapNotice, setSwapNotice] = useState<Notice | null>(null)
  const [legs, setLegs] = useState<ConversionLeg[] | null>(null)
  const [quote, setQuote] = useState<QuoteState | null>(null)
  const [usdcSnapshot, setUsdcSnapshot] = useState<{ amount: bigint; scope: string } | null>(null)
  const [usdcError, setUsdcError] = useState<{ message: string; scope: string } | null>(null)
  const [usdcLoading, setUsdcLoading] = useState(false)
  const [converting, setConverting] = useState(false)
  const [signing, setSigning] = useState(false)
  const [quoting, setQuoting] = useState(false)
  const [swapping, setSwapping] = useState(false)

  const entries = useMemo(() => parseLedger(rawLedger), [rawLedger])
  const asset = findAsset(rawTarget)
  const totals = useMemo(() => pendingRoundupsByCurrency(entries), [entries])
  const pending = useMemo(() => pendingStackEntries(entries), [entries])
  const parsedCustom = customSpend.trim() ? parseSpend(customSpend) : null
  const totalTokens = legs?.reduce((sum, leg) => sum + leg.tokens, 0) ?? 0
  const usdcScope = account && cluster.id === 'solana:mainnet' ? `${account.address}|${cluster.url}` : null
  const usdcBalance = usdcSnapshot?.scope === usdcScope ? usdcSnapshot.amount : null
  const usdcMessage = usdcError?.scope === usdcScope ? usdcError.message : null

  function writeEntries(next: LedgerEntry[]) {
    setRawLedger(JSON.stringify(next))
  }

  function addSpend(text: string) {
    const parsed = parseSpend(text)
    if (!parsed) {
      setSpendNotice({
        description: 'Include a €, $, or £ amount, such as €14.40 or $4.25.',
        status: 'danger',
        title: 'No amount found',
      })
      return
    }
    writeEntries([createLedgerEntry(text, parsed), ...entries])
    setLegs(null)
    setQuote(null)
    setSpendNotice({
      description: `${text.trim()} · round-up ${formatFiat(parsed.roundup, parsed.currency)}`,
      status: 'success',
      title: parsed.roundup > 0 ? 'Round-up saved' : 'Spend saved',
    })
  }

  function selectAsset(next: StackAsset) {
    setRawTarget(next.id)
    setLegs(null)
    setQuote(null)
    setConvertNotice(null)
  }

  async function refreshUsdc() {
    if (!account || !usdcScope) return null
    const scope = usdcScope
    setUsdcLoading(true)
    setUsdcError(null)
    try {
      const balance = await fetchUsdcBalance(cluster.url, account.address)
      setUsdcSnapshot({ amount: balance, scope })
      return balance
    } catch (error) {
      setUsdcSnapshot(null)
      setUsdcError({ message: formatError(error), scope })
      throw error
    } finally {
      setUsdcLoading(false)
    }
  }

  async function onConvert() {
    setConverting(true)
    setConvertNotice(null)
    setLegs(null)
    try {
      const next = await convertRoundups(asset, totals)
      setLegs(next)
    } catch (error) {
      setConvertNotice({
        description: formatError(error),
        status: 'danger',
        title: 'Price unavailable',
      })
    } finally {
      setConverting(false)
    }
  }

  async function onSign() {
    if (!account) return
    setSigning(true)
    setSignNotice(null)
    try {
      const signed = await signRoundupMemos({
        account,
        client,
        entries,
        signTransactions,
        symbol: asset.symbol,
      })
      const signatures = new Map(signed.map((item) => [item.id, item.signature]))
      const stackedAt = new Date().toISOString()
      writeEntries(
        entries.map((entry) => {
          const signature = signatures.get(entry.id)
          return signature ? { ...entry, memoSignature: signature, stackedAt } : entry
        }),
      )
      const remaining = pending.length - signed.length
      setSignNotice({
        description:
          remaining > 0
            ? `Signed ${signed.length} memos. ${remaining} round-ups are still waiting.`
            : `Signed ${signed.length} memo${signed.length === 1 ? '' : 's'} in one wallet request.`,
        status: 'success',
        title: 'Memos signed',
      })
    } catch (error) {
      setSignNotice({
        description: formatError(error),
        status: 'danger',
        title: 'Wallet did not sign',
      })
    } finally {
      setSigning(false)
    }
  }

  async function onQuote() {
    if (!account) return
    setQuoting(true)
    setSwapNotice(null)
    setQuote(null)
    try {
      const balance = usdcBalance ?? (await refreshUsdc())
      if (balance == null) {
        throw new Error('USDC balance is unavailable.')
      }
      if (balance === 0n) {
        throw new Error('This wallet has no USDC, so the swap stays off.')
      }
      const needed = await roundupsToUsdcBaseUnits(totals)
      const spend = capUsdcSpend(needed, balance)
      if (spend < MIN_SWAP_BASE_UNITS) {
        throw new Error('The round-up converts to less than 0.01 USDC.')
      }
      const order = await fetchUsdcSwapOrder({
        amount: spend,
        outputMint: asset.mint,
        taker: account.address,
      })
      if (!order.outAmount && !order.transaction) {
        throw new Error(order.errorMessage || 'Jupiter returned no quote.')
      }
      setQuote({ needed, order, spend })
    } catch (error) {
      setSwapNotice({
        description: formatError(error),
        status: 'danger',
        title: 'Swap quote failed',
      })
    } finally {
      setQuoting(false)
    }
  }

  async function onSwap() {
    if (!quote) return
    setSwapping(true)
    setSwapNotice(null)
    try {
      const signature = await signAndExecuteSwap({ order: quote.order, signTransactions })
      setSwapNotice({
        description: `Signature ${ellipsify(signature, 8)}`,
        status: 'success',
        title: 'Swap landed',
      })
      setQuote(null)
      void refreshUsdc()
    } catch (error) {
      setSwapNotice({
        description: formatError(error),
        status: 'danger',
        title: 'Swap failed',
      })
    } finally {
      setSwapping(false)
    }
  }

  return (
    <ShellUiPage>
      <ShellUiPageHeader
        description="Round spare change from a card spend up to the next whole euro, dollar, or pound, then stack it into a Solana asset."
        title="Spend-to-Stack"
      />
      {account ? (
        <View className="gap-6">
          <WalletFeatureAccount account={account} disconnect={wallet.disconnect} />
          <WalletFeatureBalance account={account} />
        </View>
      ) : (
        <WalletUiConnectButton connect={connect} size="lg">
          Connect Wallet
        </WalletUiConnectButton>
      )}

      <Card className="gap-3 p-4">
        <Card.Body className="gap-3">
          <Card.Title className="text-xl font-bold">Simulate a spend</Card.Title>
          <Card.Description className="leading-relaxed">
            Spare change is the gap from the amount up to the next whole €, $, or £.
          </Card.Description>
          <Button onPress={() => addSpend(SIMULATED_SPEND)}>Simulate Spend</Button>
          <Text className="text-sm leading-5 text-neutral-600 dark:text-neutral-300">{SIMULATED_SPEND}</Text>
          <Input
            autoCapitalize="sentences"
            onChangeText={setCustomSpend}
            placeholder="You spent $4.25 at the cafe"
            value={customSpend}
          />
          {customSpend.trim() ? (
            <Text className="text-sm leading-5 text-neutral-600 dark:text-neutral-300">
              {parsedCustom
                ? `Amount ${formatFiat(parsedCustom.amount, parsedCustom.currency)} · round-up ${formatFiat(parsedCustom.roundup, parsedCustom.currency)}`
                : 'Include a €, $, or £ amount.'}
            </Text>
          ) : null}
          <Button isDisabled={!parsedCustom} variant="outline" onPress={() => addSpend(customSpend)}>
            Add spend
          </Button>
          {spendNotice ? <WalletUiStatusAlert {...spendNotice} /> : null}
        </Card.Body>
      </Card>

      <Card className="gap-3 p-4">
        <Card.Body className="gap-3">
          <View className="flex-row items-center gap-2">
            <Card.Title className="flex-1 text-xl font-bold">Ledger</Card.Title>
            {entries.length > 0 ? (
              <Pressable
                accessibilityLabel="Clear ledger"
                accessibilityRole="button"
                onPress={() => {
                  writeEntries([])
                  setLegs(null)
                  setQuote(null)
                }}
              >
                <Text className="text-sm font-semibold text-neutral-500">Clear</Text>
              </Pressable>
            ) : null}
          </View>
          {entries.length === 0 ? (
            <Card.Description>No spends yet. Simulate the Rewe receipt to start a round-up.</Card.Description>
          ) : (
            entries.map((entry) => (
              <View key={entry.id} className="gap-1 border-t border-neutral-200 pt-3 dark:border-neutral-800">
                <Text className="text-base text-neutral-900 dark:text-white">{entry.text}</Text>
                <Text className="text-sm text-neutral-600 dark:text-neutral-300">
                  {entry.roundup > 0
                    ? `Round-up ${formatFiat(entry.roundup, entry.currency)}`
                    : `No spare change on ${formatFiat(entry.amount, entry.currency)}`}
                </Text>
                {entry.memoSignature ? (
                  <Chip className="self-start" color="success" size="sm" variant="soft">
                    {`Signed ${ellipsify(entry.memoSignature, 4)}`}
                  </Chip>
                ) : null}
              </View>
            ))
          )}
          <PendingTotals totals={totals} />
        </Card.Body>
      </Card>

      <Card className="gap-3 p-4">
        <Card.Body className="gap-3">
          <Card.Title className="text-xl font-bold">Target asset</Card.Title>
          <View className="flex-row gap-2">
            {STACK_ASSETS.map((option) => {
              const selected = option.id === asset.id
              return (
                <Pressable
                  key={option.id}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  className={
                    selected
                      ? 'flex-1 rounded-xl bg-neutral-900 px-3 py-3 dark:bg-white'
                      : 'flex-1 rounded-xl border border-neutral-200 px-3 py-3 dark:border-neutral-700'
                  }
                  onPress={() => selectAsset(option)}
                >
                  <Text
                    className={
                      selected
                        ? 'text-center font-semibold text-white dark:text-black'
                        : 'text-center font-semibold text-neutral-900 dark:text-white'
                    }
                  >
                    {option.symbol}
                  </Text>
                </Pressable>
              )
            })}
          </View>
          <Card.Description className="leading-relaxed">
            {asset.priceSource === 'coin'
              ? `${asset.name} uses the proxy /price route.`
              : `${asset.name} uses the proxy /token-price route (CoinGecko onchain Solana).`}
          </Card.Description>
          <Button isDisabled={converting || pending.length === 0} variant="outline" onPress={() => void onConvert()}>
            {converting ? 'Fetching price...' : 'Convert round-up'}
          </Button>
          {legs ? (
            <View className="gap-2">
              {legs.map((leg) => (
                <Text key={leg.currency} className="text-base text-neutral-900 dark:text-white">
                  {`${formatFiat(leg.roundup, leg.currency)} at ${formatFiatPrice(leg.fiatPerToken, leg.currency)} per ${asset.symbol} = ${formatTokenAmount(leg.tokens)} ${asset.symbol}`}
                </Text>
              ))}
              <Text className="text-lg font-semibold text-neutral-900 dark:text-white">
                {`${formatTokenAmount(totalTokens)} ${asset.symbol}`}
              </Text>
              <Text className="text-sm text-neutral-500 dark:text-neutral-400">{priceSourceLabel(asset, legs)}</Text>
            </View>
          ) : null}
          {convertNotice ? <WalletUiStatusAlert {...convertNotice} /> : null}
          <Text className="text-sm text-neutral-500 dark:text-neutral-400">{COINGECKO_ATTRIBUTION}</Text>
        </Card.Body>
      </Card>

      <Card className="gap-3 p-4">
        <Card.Body className="gap-3">
          <Card.Title className="text-xl font-bold">Stack on Solana</Card.Title>
          <Card.Description className="leading-relaxed">
            {`Signs up to ${STACK_BATCH_LIMIT} memo transactions in one wallet request. The memos are signed and kept in the ledger. They are not submitted to the cluster.`}
          </Card.Description>
          {account ? (
            <Button isDisabled={signing || pending.length === 0} onPress={() => void onSign()}>
              {signing
                ? 'Waiting for wallet...'
                : pending.length === 0
                  ? 'Sign round-up memos'
                  : `Sign ${Math.min(pending.length, STACK_BATCH_LIMIT)} round-up memos`}
            </Button>
          ) : (
            <Card.Description>Connect a wallet to batch-sign the round-up memos.</Card.Description>
          )}
          {signNotice ? <WalletUiStatusAlert {...signNotice} /> : null}
        </Card.Body>
      </Card>

      <Card className="gap-3 p-4">
        <Card.Body className="gap-3">
          <Card.Title className="text-xl font-bold">Jupiter swap</Card.Title>
          <Card.Description className="leading-relaxed">
            Optional. A USDC swap is offered on mainnet when this wallet holds USDC. The size is the pending round-up
            converted with CoinGecko, capped by that balance.
          </Card.Description>
          <SwapBody
            accountConnected={Boolean(account)}
            asset={asset}
            balance={usdcBalance}
            clusterLabel={cluster.label}
            isMainnet={cluster.id === 'solana:mainnet'}
            loading={usdcLoading}
            onQuote={() => void onQuote()}
            onRefresh={() => {
              void refreshUsdc().catch(() => undefined)
            }}
            onSwap={() => void onSwap()}
            pending={pending.length > 0}
            quote={quote}
            quoting={quoting}
            swapping={swapping}
            usdcError={usdcMessage}
          />
          {swapNotice ? <WalletUiStatusAlert {...swapNotice} /> : null}
        </Card.Body>
      </Card>
    </ShellUiPage>
  )
}

function PendingTotals({ totals }: { totals: Partial<Record<FiatCurrency, number>> }) {
  const rows = (['EUR', 'USD', 'GBP'] as const).filter((currency) => (totals[currency] ?? 0) > 0)
  if (rows.length === 0) return null
  return (
    <Text className="text-base font-semibold text-neutral-900 dark:text-white">
      {`Pending ${rows.map((currency) => formatFiat(totals[currency] ?? 0, currency)).join(' · ')}`}
    </Text>
  )
}

function SwapBody({
  accountConnected,
  asset,
  balance,
  clusterLabel,
  isMainnet,
  loading,
  onQuote,
  onRefresh,
  onSwap,
  pending,
  quote,
  quoting,
  swapping,
  usdcError,
}: {
  accountConnected: boolean
  asset: StackAsset
  balance: bigint | null
  clusterLabel: string
  isMainnet: boolean
  loading: boolean
  onQuote: () => void
  onRefresh: () => void
  onSwap: () => void
  pending: boolean
  quote: QuoteState | null
  quoting: boolean
  swapping: boolean
  usdcError: string | null
}) {
  if (!accountConnected) {
    return <Card.Description>Connect a wallet before quoting a swap.</Card.Description>
  }
  if (!isMainnet) {
    return (
      <Card.Description>{`Jupiter swaps run on mainnet. This session is on ${clusterLabel}. Memo signing still works here.`}</Card.Description>
    )
  }
  if (asset.symbol === 'USDC') {
    return <Card.Description>The target is already USDC. Sign the memos to record the round-up.</Card.Description>
  }
  const inAmount = baseAmount(quote?.order.inAmount, USDC_DECIMALS)
  const outAmount = baseAmount(quote?.order.outAmount, asset.decimals)
  return (
    <View className="gap-3">
      <View className="flex-row items-center gap-3">
        <Text className="flex-1 text-base text-neutral-900 dark:text-white">
          {loading
            ? 'Checking USDC...'
            : balance == null
              ? 'USDC balance has not been loaded.'
              : `USDC balance ${formatBaseUnits(balance, USDC_DECIMALS)}`}
        </Text>
        <Button size="sm" variant="outline" onPress={onRefresh}>
          {loading ? '...' : 'Refresh'}
        </Button>
      </View>
      {usdcError ? <Text className="text-sm text-red-600">{usdcError}</Text> : null}
      {balance === 0n ? <Card.Description>This wallet has no USDC, so the swap stays off.</Card.Description> : null}
      {balance != null && balance > 0n ? (
        <Button isDisabled={!pending || quoting || swapping} variant="outline" onPress={onQuote}>
          {quoting ? 'Quoting...' : 'Quote USDC swap'}
        </Button>
      ) : null}
      {quote ? (
        <View className="gap-1">
          <Text className="text-base text-neutral-900 dark:text-white">
            {`Swapping ${formatBaseUnits(quote.spend, USDC_DECIMALS)} USDC`}
            {quote.spend < quote.needed ? ` of the ${formatBaseUnits(quote.needed, USDC_DECIMALS)} USDC round-up` : ''}
          </Text>
          {inAmount ? (
            <Text className="text-sm text-neutral-600 dark:text-neutral-300">{`Jupiter in: ${inAmount} USDC`}</Text>
          ) : null}
          {outAmount ? (
            <Text className="text-sm text-neutral-600 dark:text-neutral-300">{`Jupiter out: ${outAmount} ${asset.symbol}`}</Text>
          ) : (
            <Text className="text-sm text-neutral-600 dark:text-neutral-300">Jupiter omitted the output amount.</Text>
          )}
          {quote.order.priceImpactPct ? (
            <Text className="text-sm text-neutral-600 dark:text-neutral-300">{`Price impact ${quote.order.priceImpactPct}`}</Text>
          ) : null}
          {quote.order.router ? (
            <Text className="text-sm text-neutral-600 dark:text-neutral-300">{`Router ${quote.order.router}`}</Text>
          ) : null}
          <Text className="text-sm text-neutral-500">Quote from Jupiter. {COINGECKO_ATTRIBUTION}.</Text>
          {quote.order.transaction && quote.order.requestId ? (
            <Button isDisabled={swapping} onPress={onSwap}>
              {swapping ? 'Waiting for wallet...' : 'Sign and swap'}
            </Button>
          ) : (
            <Card.Description>
              {quote.order.errorMessage || 'Jupiter returned a quote without a transaction.'}
            </Card.Description>
          )}
        </View>
      ) : null}
    </View>
  )
}

function baseAmount(value: string | undefined, decimals: number): string | null {
  if (!value || !/^\d+$/.test(value)) return null
  return formatBaseUnits(BigInt(value), decimals)
}
