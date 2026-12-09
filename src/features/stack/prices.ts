import { requestJson } from '@/features/stack/api'
import type { StackAsset } from '@/features/stack/assets'
import {
  fiatToUsd,
  readOnchainTokenPriceUsd,
  readSimplePrice,
  tokensForRoundup,
  usdcBaseUnits,
  type FiatCurrency,
} from '@/features/stack/roundup'

const VS: Record<FiatCurrency, string> = {
  EUR: 'eur',
  GBP: 'gbp',
  USD: 'usd',
}

async function tetherFiatPerUsd(currency: FiatCurrency): Promise<number> {
  const vs = VS[currency]
  const body = await requestJson<unknown>(`/price?ids=tether&vs_currencies=${vs}`)
  const price = readSimplePrice(body, 'tether', vs)
  if (price == null) {
    throw new Error(`CoinGecko returned no ${currency} price for tether.`)
  }
  return price
}

export async function fiatPerToken(asset: StackAsset, currency: FiatCurrency): Promise<number> {
  const vs = VS[currency]
  if (asset.priceSource === 'coin') {
    const body = await requestJson<unknown>(
      `/price?ids=${encodeURIComponent(asset.coinId)}&vs_currencies=${vs}`,
    )
    const price = readSimplePrice(body, asset.coinId, vs)
    if (price == null) {
      throw new Error(`CoinGecko returned no ${currency} price for ${asset.symbol}.`)
    }
    return price
  }

  const tokenBody = await requestJson<unknown>(`/token-price?addresses=${encodeURIComponent(asset.mint)}`)
  const usd = readOnchainTokenPriceUsd(tokenBody, asset.mint)
  if (usd == null) {
    throw new Error(`CoinGecko returned no onchain USD price for ${asset.symbol}.`)
  }
  if (currency === 'USD') return usd
  return usd * (await tetherFiatPerUsd(currency))
}

export type ConversionLeg = {
  currency: FiatCurrency
  fiatPerToken: number
  roundup: number
  tokens: number
}

export async function convertRoundups(
  asset: StackAsset,
  totals: Partial<Record<FiatCurrency, number>>,
): Promise<ConversionLeg[]> {
  const currencies = (['EUR', 'USD', 'GBP'] as const).filter((currency) => (totals[currency] ?? 0) > 0)
  if (currencies.length === 0) {
    throw new Error('No pending round-up to convert.')
  }

  const legs: ConversionLeg[] = []
  for (const currency of currencies) {
    const roundup = totals[currency] ?? 0
    const price = await fiatPerToken(asset, currency)
    legs.push({
      currency,
      fiatPerToken: price,
      roundup,
      tokens: tokensForRoundup(roundup, price),
    })
  }
  return legs
}

export function priceSourceLabel(asset: StackAsset, legs: ConversionLeg[]): string {
  if (asset.priceSource === 'coin') return 'CoinGecko simple price'
  if (legs.some((leg) => leg.currency !== 'USD')) {
    return 'CoinGecko onchain Solana price, in this currency via the CoinGecko tether price'
  }
  return 'CoinGecko onchain Solana price'
}

export async function roundupsToUsdcBaseUnits(totals: Partial<Record<FiatCurrency, number>>): Promise<bigint> {
  let usd = 0
  for (const currency of ['EUR', 'USD', 'GBP'] as const) {
    const amount = totals[currency]
    if (!amount) continue
    usd += currency === 'USD' ? amount : fiatToUsd(amount, await tetherFiatPerUsd(currency))
  }
  if (!(usd > 0)) {
    throw new Error('No pending round-up to swap.')
  }
  const body = await requestJson<unknown>('/price?ids=usd-coin&vs_currencies=usd')
  const usdcPrice = readSimplePrice(body, 'usd-coin', 'usd')
  if (usdcPrice == null) {
    throw new Error('CoinGecko returned no USD price for USDC.')
  }
  return usdcBaseUnits(usd, usdcPrice)
}
