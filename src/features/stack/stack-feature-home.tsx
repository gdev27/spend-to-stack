import { useEffect, useMemo, useState } from 'react'
import { Pressable, ScrollView, View } from 'react-native'
import { useMMKVString } from 'react-native-mmkv'
import { Link } from 'expo-router'
import * as Notifications from 'expo-notifications'
import type { Address } from '@solana/kit'
import { useMobileWallet } from '@wallet-ui/react-native-kit'
import { cn } from 'heroui-native/utils'
import { addShareListener, consumeSharedText } from 'share-text'

import { useAppCluster } from '@/features/cluster/data-access/cluster-provider'
import { AppText } from '@/features/shell/ui/app-text'
import { findAsset, MIN_SWAP_BASE_UNITS, STACK_ASSETS, USDC_DECIMALS, type StackAsset } from '@/features/stack/assets'
import { buysSentence, describeRoundup, priceAge, stackActionLabel, statusWord } from '@/features/stack/copy'
import { heroFiat, type HeroMoney } from '@/features/stack/hero'
import { fetchUsdcSwapOrder, signAndExecuteSwap, type JupiterOrder } from '@/features/stack/jupiter'
import {
  createLedgerEntry,
  entryStatus,
  GOAL_KEY,
  HOME_CURRENCY_KEY,
  INTRO_SEEN_KEY,
  LEDGER_KEY,
  ledgerStorage,
  markBought,
  markStacked,
  parseGoal,
  parseHomeCurrency,
  parseIntroSeen,
  parseLedger,
  TARGET_KEY,
  type LedgerEntry,
} from '@/features/stack/ledger'
import { goalFraction, projectPace } from '@/features/stack/pace'
import { currenciesToQuote, fxMap, tokenQuote, tokenQuotes } from '@/features/stack/price-book'
import { roundupsToUsdcBaseUnits } from '@/features/stack/prices'
import {
  capUsdcSpend,
  COINGECKO_ATTRIBUTION,
  formatBaseUnits,
  formatFiat,
  formatTokenAmount,
  parseSpend,
  pendingRoundupsByCurrency,
} from '@/features/stack/roundup'
import { sampleWeekEntries } from '@/features/stack/sample-week'
import { pendingStackEntries, planStackBatches, sendRoundupStack } from '@/features/stack/sign-memos'
import { fetchUsdcBalance } from '@/features/stack/usdc'
import { usePriceBook } from '@/features/stack/use-price-book'
import { BuySheet } from '@/features/stack/ui/buy-sheet'
import {
  AssetChoice,
  Eyebrow,
  GoalBar,
  PrimaryButton,
  Pulse,
  QuietButton,
  Surface,
  tone,
} from '@/features/stack/ui/chrome'
import { IntroSheet } from '@/features/stack/ui/intro-sheet'
import { LogSheet } from '@/features/stack/ui/log-sheet'
import { StackSheet } from '@/features/stack/ui/stack-sheet'
import { clearReminder, remindWaiting } from '@/features/stack/remind'
import { useGetPrimarySkrDomain } from '@/features/wallet/data-access/use-get-primary-skr-domain'
import { useHasSeekerGenesisToken } from '@/features/wallet/data-access/use-has-seeker-genesis-token'
import { ellipsify } from '@/features/wallet/util/ellipsify'
import { formatError } from '@/features/wallet/util/format-error'

type QuoteState = {
  needed: bigint
  order: JupiterOrder
  spend: bigint
}

export function StackFeatureHome() {
  const wallet = useMobileWallet()
  const { account, connect, signAndSendTransactions, signTransactions } = wallet
  const { client, cluster } = useAppCluster()
  const storage = useMemo(() => ledgerStorage(), [])
  const [rawLedger, setRawLedger] = useMMKVString(LEDGER_KEY, storage)
  const [rawTarget, setRawTarget] = useMMKVString(TARGET_KEY, storage)
  const [rawHome] = useMMKVString(HOME_CURRENCY_KEY, storage)
  const [rawGoal] = useMMKVString(GOAL_KEY, storage)
  const [rawIntro, setRawIntro] = useMMKVString(INTRO_SEEN_KEY, storage)
  const [introDismissed, setIntroDismissed] = useState(false)
  const [logOpen, setLogOpen] = useState(false)
  const [logSession, setLogSession] = useState(0)
  const [stackOpen, setStackOpen] = useState(false)
  const [buyOpen, setBuyOpen] = useState(false)
  const [stackError, setStackError] = useState<string | null>(null)
  const [stackNote, setStackNote] = useState<string | null>(null)
  const [signing, setSigning] = useState(false)
  const [quote, setQuote] = useState<QuoteState | null>(null)
  const [buyError, setBuyError] = useState<string | null>(null)
  const [quoting, setQuoting] = useState(false)
  const [swapping, setSwapping] = useState(false)
  const [usdcSnapshot, setUsdcSnapshot] = useState<{ amount: bigint; scope: string } | null>(null)
  const [draft, setDraft] = useState<string | null>(null)
  const [usdcError, setUsdcError] = useState<{ message: string; scope: string } | null>(null)

  const entries = useMemo(() => parseLedger(rawLedger), [rawLedger])
  const asset = findAsset(rawTarget)
  const home = parseHomeCurrency(rawHome)
  const goal = parseGoal(rawGoal)
  const introSeen = parseIntroSeen(rawIntro) || introDismissed
  const totals = useMemo(() => pendingRoundupsByCurrency(entries), [entries])
  const pending = useMemo(() => pendingStackEntries(entries), [entries])
  const quoteCurrencies = useMemo(() => currenciesToQuote(entries, home), [entries, home])
  const { book, failed: priceFailed, loading: priceLoading } = usePriceBook(asset, quoteCurrencies)
  const rates = useMemo(() => fxMap(book), [book])
  const hero = useMemo(() => heroFiat(totals, home, rates), [home, rates, totals])
  const homeQuote = tokenQuote(book, asset.id, home)
  const pace = useMemo(
    () => projectPace(entries, home, rates, homeQuote?.value ?? null),
    [entries, home, homeQuote?.value, rates],
  )
  const plan = useMemo(() => {
    try {
      return { batches: planStackBatches(entries, asset.symbol), error: null as string | null }
    } catch (error) {
      return { batches: [], error: formatError(error) }
    }
  }, [asset.symbol, entries])
  const recent = entries.slice(0, 3)
  const usdcScope =
    account && cluster.id === 'solana:mainnet' && asset.symbol !== 'USDC' ? `${account.address}|${cluster.url}` : null
  const usdcBalance = usdcSnapshot?.scope === usdcScope ? usdcSnapshot.amount : null
  const usdcMessage = usdcError?.scope === usdcScope ? usdcError.message : null
  const showBuy = Boolean(usdcScope) && usdcBalance != null && usdcBalance > 0n

  useEffect(() => {
    function openShared(text: string) {
      if (!parseSpend(text)) {
        setStackNote('That share did not include an amount.')
        return
      }
      setDraft(text)
      setLogSession((current) => current + 1)
      setLogOpen(true)
      setStackNote(null)
    }
    const initial = consumeSharedText()
    if (initial) openShared(initial)
    const subscription = addShareListener(openShared)
    const tapped = Notifications.addNotificationResponseReceivedListener(() => setStackOpen(true))
    return () => {
      subscription.remove()
      tapped.remove()
    }
  }, [])

  useEffect(() => {
    if (!account || !usdcScope) return
    const scope = usdcScope
    let cancel = false
    void fetchUsdcBalance(cluster.url, account.address)
      .then((balance) => {
        if (cancel) return
        setUsdcSnapshot({ amount: balance, scope })
        setUsdcError(null)
      })
      .catch((error: unknown) => {
        if (cancel) return
        setUsdcSnapshot(null)
        setUsdcError({ message: formatError(error), scope })
      })
    return () => {
      cancel = true
    }
  }, [account, cluster.url, usdcScope])

  function writeEntries(next: LedgerEntry[]) {
    setRawLedger(JSON.stringify(next))
  }

  function rememberIntro() {
    setRawIntro('1')
    setIntroDismissed(true)
  }

  function addSpend(text: string) {
    const parsed = parseSpend(text)
    if (!parsed || parsed.amount <= 0) return
    const next = [createLedgerEntry(text, parsed), ...entries]
    writeEntries(next)
    setLogOpen(false)
    setStackNote(null)
    rememberIntro()
    const waiting = pendingRoundupsByCurrency(next)
    const parts = (Object.keys(waiting) as Array<keyof typeof waiting>)
      .filter((currency) => (waiting[currency] ?? 0) > 0)
      .map((currency) => formatFiat(waiting[currency] ?? 0, currency))
    if (parts.length > 0) void remindWaiting(`${parts.join(' and ')} is waiting. Stack.`)
  }

  function loadSample() {
    writeEntries(sampleWeekEntries())
    setStackNote(null)
    rememberIntro()
  }

  async function refreshUsdc() {
    if (!account || !usdcScope) return null
    const scope = usdcScope
    try {
      const balance = await fetchUsdcBalance(cluster.url, account.address)
      setUsdcSnapshot({ amount: balance, scope })
      setUsdcError(null)
      return balance
    } catch (error) {
      setUsdcSnapshot(null)
      setUsdcError({ message: formatError(error), scope })
      throw error
    }
  }

  async function onConfirmStack() {
    if (!account) {
      try {
        await connect()
      } catch (error) {
        if (!connectionCanceled(error)) setStackError(formatError(error))
      }
      return
    }
    setSigning(true)
    setStackError(null)
    try {
      const signed = await sendRoundupStack({
        account,
        client,
        entries,
        signAndSendTransactions,
        symbol: asset.symbol,
      })
      writeEntries(markStacked(entries, signed, asset.id, tokenQuotes(book, asset.id), new Date().toISOString()))
      setStackOpen(false)
      setStackNote('Stacked. The record is in Activity.')
      void clearReminder()
    } catch (error) {
      setStackError(formatError(error))
    } finally {
      setSigning(false)
    }
  }

  async function onQuote() {
    if (!account) return
    setQuoting(true)
    setBuyError(null)
    setQuote(null)
    try {
      const balance = usdcBalance ?? (await refreshUsdc())
      if (balance == null) throw new Error('USDC balance is unavailable.')
      if (balance === 0n) throw new Error('This wallet has no USDC, so a buy stays off.')
      const needed = await roundupsToUsdcBaseUnits(totals)
      const spend = capUsdcSpend(needed, balance)
      if (spend < MIN_SWAP_BASE_UNITS) throw new Error('This round-up is under 0.01 USDC, so a buy is not offered.')
      const order = await fetchUsdcSwapOrder({ amount: spend, outputMint: asset.mint, taker: account.address })
      if (!order.outAmount && !order.transaction) throw new Error(order.errorMessage || 'Jupiter returned no quote.')
      setQuote({ needed, order, spend })
    } catch (error) {
      setBuyError(formatError(error))
    } finally {
      setQuoting(false)
    }
  }

  async function onSwap() {
    if (!quote) return
    setSwapping(true)
    setBuyError(null)
    try {
      const signature = await signAndExecuteSwap({ order: quote.order, signTransactions })
      const outText = baseAmount(quote.order.outAmount, asset.decimals)
      writeEntries(
        markBought(
          entries,
          pending.map((entry) => entry.id),
          signature,
          asset.id,
          tokenQuotes(book, asset.id),
          outText == null ? null : Number(outText),
          new Date().toISOString(),
        ),
      )
      setQuote(null)
      setBuyOpen(false)
      setStackNote(`Bought. Signature ${ellipsify(signature, 8)} is in Activity.`)
      void refreshUsdc().catch(() => undefined)
    } catch (error) {
      setBuyError(formatError(error))
    } finally {
      setSwapping(false)
    }
  }

  const figure = heroFigure(hero)
  const subline = heroSubline(hero, asset, homeQuote, priceLoading, priceFailed)
  const action = pending.length > 0 ? stackActionLabel(hero, asset.symbol) : 'Log a spend'
  const goalLabel =
    hero.complete && hero.amount != null
      ? `${formatFiat(hero.amount, home)} of ${formatFiat(goal, home)}`
      : `Goal ${formatFiat(goal, home)}`
  const inAmount = baseAmount(quote?.order.inAmount, USDC_DECIMALS)
  const outAmount = baseAmount(quote?.order.outAmount, asset.decimals)
  const capped =
    quote && quote.spend < quote.needed
      ? `${formatBaseUnits(quote.spend, USDC_DECIMALS)} USDC of the ${formatBaseUnits(quote.needed, USDC_DECIMALS)} this round-up would use. The wallet does not hold the rest.`
      : null
  const buySheetError =
    buyError ??
    (quote && !(quote.order.transaction && quote.order.requestId)
      ? quote.order.errorMessage || 'Jupiter returned a quote without a transaction.'
      : null)

  return (
    <View className="flex-1">
      <ScrollView contentContainerClassName="gap-6 px-5 pb-6 pt-2" contentInsetAdjustmentBehavior="automatic">
        <View className="gap-2">
          {account ? <IdentityLine address={account.address} /> : null}
          <Eyebrow>Spare change</Eyebrow>
          <AppText
            adjustsFontSizeToFit
            className={tone.ink}
            numberOfLines={1}
            serif
            style={{ fontSize: 56, fontVariant: ['tabular-nums'], letterSpacing: -1, lineHeight: 64 }}
          >
            {figure}
          </AppText>
          {priceLoading && !homeQuote && hero.parts.length > 0 ? <Pulse /> : null}
          <AppText className={cn('text-[15px] leading-6', tone.muted)}>{subline}</AppText>
          <AppText className={cn('text-[12px]', tone.muted)}>{COINGECKO_ATTRIBUTION}</AppText>
        </View>

        <GoalBar fraction={goalFraction(hero.complete ? hero.amount : null, goal)} label={goalLabel} />

        <View className="gap-2">
          {STACK_ASSETS.map((option) => (
            <AssetChoice
              asset={option}
              key={option.id}
              onPress={() => setRawTarget(option.id)}
              selected={option.id === asset.id}
            />
          ))}
        </View>

        {entries.length === 0 ? (
          <Surface className="gap-3">
            <Eyebrow>From your phone</Eyebrow>
            <AppText className={cn('text-[15px] leading-6', tone.ink)}>
              Share a bank or SMS text such as €14.40. The amount opens here, and the sample week stays optional.
            </AppText>
            <AppText className={cn('text-[15px] leading-6', tone.ink)}>{describeRoundup(1440, 'EUR')}</AppText>
            <QuietButton
              label="Log a spend"
              onPress={() => {
                setDraft(null)
                setLogSession((current) => current + 1)
                setLogOpen(true)
              }}
            />
            <QuietButton label="Load a sample week" onPress={loadSample} />
          </Surface>
        ) : null}

        {pace ? (
          <Surface className="gap-3">
            <Eyebrow>Pace</Eyebrow>
            <PaceRow
              fiat={formatFiat(pace.week, pace.currency)}
              label="This week"
              symbol={asset.symbol}
              tokens={pace.tokens?.week}
            />
            <PaceRow
              fiat={formatFiat(pace.month, pace.currency)}
              label="A month at this pace"
              symbol={asset.symbol}
              tokens={pace.tokens?.month}
            />
            <PaceRow
              fiat={formatFiat(pace.year, pace.currency)}
              label="A year at this pace"
              symbol={asset.symbol}
              tokens={pace.tokens?.year}
            />
            <AppText className={cn('text-[12px] leading-5', tone.muted)}>{pace.note}</AppText>
            {pace.excluded.length > 0 ? (
              <AppText className={cn('text-[12px] leading-5', tone.muted)}>
                {`Not included: ${pace.excluded.join(', ')}. The exchange rate did not load.`}
              </AppText>
            ) : null}
          </Surface>
        ) : null}

        {entries.length > 0 ? (
          <View className="gap-1">
            <View className="mb-1 flex-row items-center justify-between">
              <Eyebrow>Recent</Eyebrow>
              <Link asChild href="/activity">
                <Pressable accessibilityRole="link">
                  <AppText className={cn('text-[13px]', tone.brass)} weight="semibold">
                    See all
                  </AppText>
                </Pressable>
              </Link>
            </View>
            {recent.map((entry) => (
              <SpendRow entry={entry} key={entry.id} />
            ))}
          </View>
        ) : null}

        {showBuy ? (
          <Surface className="gap-2">
            <AppText className={cn('text-[15px] leading-6', tone.ink)}>
              {`USDC in this wallet can buy ${asset.symbol}.`}
            </AppText>
            <QuietButton
              label={`Review buy of ${asset.symbol}`}
              onPress={() => {
                setBuyOpen(true)
                void onQuote()
              }}
            />
          </Surface>
        ) : null}

        {usdcMessage ? <AppText className={cn('text-[13px] leading-5', tone.danger)}>{usdcMessage}</AppText> : null}
      </ScrollView>

      <View className="gap-2 px-5 pb-4 pt-2">
        {stackNote ? <AppText className={cn('text-center text-[13px]', tone.ok)}>{stackNote}</AppText> : null}
        <PrimaryButton
          label={action}
          onPress={() => {
            setStackNote(null)
            if (pending.length === 0) {
              setLogSession((current) => current + 1)
              setLogOpen(true)
              return
            }
            setStackError(null)
            setStackOpen(true)
          }}
        />
      </View>

      <IntroSheet
        canLoadSample={entries.length === 0}
        onClose={rememberIntro}
        onLog={() => {
          rememberIntro()
          setLogSession((current) => current + 1)
          setLogOpen(true)
        }}
        onSample={loadSample}
        visible={!introSeen}
      />
      <LogSheet
        homeCurrency={home}
        initialText={draft}
        key={logSession}
        onAdd={addSpend}
        onClose={() => setLogOpen(false)}
        visible={logOpen}
      />
      <StackSheet
        busy={signing}
        connected={Boolean(account)}
        error={stackError ?? plan.error}
        feeClusterId={cluster.id}
        figure={figure}
        onClose={() => setStackOpen(false)}
        onConfirm={() => void onConfirmStack()}
        roundupCount={pending.length}
        subline={subline}
        symbol={asset.symbol}
        transactionCount={Math.max(plan.batches.length, 1)}
        visible={stackOpen}
      />
      <BuySheet
        balanceText={
          usdcBalance == null ? 'Checking USDC' : `${formatBaseUnits(usdcBalance, USDC_DECIMALS)} USDC in this wallet`
        }
        busy={swapping}
        canSign={Boolean(quote?.order.transaction && quote.order.requestId)}
        cappedText={capped}
        error={buySheetError}
        impact={quote?.order.priceImpactPct ?? null}
        inText={inAmount ? `${inAmount} USDC` : null}
        loading={quoting}
        onClose={() => setBuyOpen(false)}
        onSwap={() => void onSwap()}
        outText={outAmount ? `${outAmount} ${asset.symbol}` : null}
        symbol={asset.symbol}
        visible={buyOpen}
      />
    </View>
  )
}

function heroFigure(hero: HeroMoney): string {
  if (hero.parts.length === 0 || (hero.complete && hero.amount != null)) {
    return formatFiat(hero.amount ?? 0, hero.currency)
  }
  if (hero.parts.length === 1) return formatFiat(hero.parts[0].roundup, hero.parts[0].currency)
  return hero.parts.map((part) => formatFiat(part.roundup, part.currency)).join(' + ')
}

function heroSubline(
  hero: HeroMoney,
  asset: StackAsset,
  quote: { at: string; value: number } | null,
  loading: boolean,
  failed: boolean,
): string {
  if (!hero.complete) return 'These stay in their own currencies until the exchange rate loads.'
  if (hero.amount != null && hero.amount > 0 && quote) {
    return buysSentence(hero.amount / quote.value, asset.symbol, quote.value, hero.currency, priceAge(quote.at))
  }
  if (hero.parts.length === 0 || hero.amount === 0) {
    const age = quote ? ` Price ${priceAge(quote.at)}.` : ''
    return `Log a spend and we’ll keep the change.${age}`
  }
  if (loading && !failed) return 'Fetching the price.'
  return 'The price is unavailable right now.'
}

function IdentityLine({ address }: { address: Address }) {
  const { data: name } = useGetPrimarySkrDomain(address)
  const { data: seeker } = useHasSeekerGenesisToken(address)
  if (!name && !seeker) return null
  return (
    <AppText className={cn('text-[13px]', tone.muted)} weight="medium">
      {[name, seeker ? 'Seeker' : null].filter(Boolean).join(' · ')}
    </AppText>
  )
}

function PaceRow({ fiat, label, symbol, tokens }: { fiat: string; label: string; symbol: string; tokens?: number }) {
  return (
    <View className="flex-row items-baseline justify-between gap-3">
      <AppText className={cn('flex-1 text-[13px]', tone.muted)}>{label}</AppText>
      <View className="items-end">
        <AppText className={cn('text-[15px]', tone.ink)} style={{ fontVariant: ['tabular-nums'] }} weight="semibold">
          {fiat}
        </AppText>
        {tokens != null ? (
          <AppText className={cn('text-[12px]', tone.muted)} style={{ fontVariant: ['tabular-nums'] }}>
            {`${formatTokenAmount(tokens)} ${symbol}`}
          </AppText>
        ) : null}
      </View>
    </View>
  )
}

function SpendRow({ entry }: { entry: LedgerEntry }) {
  const kept = entry.roundup > 0
  return (
    <View className="flex-row items-center gap-3 border-t border-[#E4E0D8] py-3 dark:border-[rgba(244,241,234,0.10)]">
      <View className="flex-1 gap-0.5">
        <AppText className={cn('text-[15px]', tone.ink)} weight="medium">
          {entry.merchant ?? 'Spend'}
        </AppText>
        <AppText className={cn('text-[13px]', tone.muted)}>
          {`${formatFiat(entry.amount, entry.currency)} spent · ${statusWord(entryStatus(entry))}`}
        </AppText>
      </View>
      <AppText
        className={cn('text-[15px]', kept ? tone.brass : tone.muted)}
        style={{ fontVariant: ['tabular-nums'] }}
        weight="semibold"
      >
        {formatFiat(entry.roundup, entry.currency)}
      </AppText>
    </View>
  )
}

function baseAmount(value: string | undefined, decimals: number): string | null {
  if (!value || !/^\d+$/.test(value)) return null
  return formatBaseUnits(BigInt(value), decimals)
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
