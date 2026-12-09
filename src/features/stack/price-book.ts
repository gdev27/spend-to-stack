import { requestJson } from './api.ts'
import type { StackAsset } from './assets.ts'
import { fiatPerToken } from './prices.ts'
import { readSimplePrice, type FiatCurrency } from './roundup.ts'

export type PricePoint = {
  at: string
  value: number
}

export type PriceBook = {
  fx: Partial<Record<FiatCurrency, PricePoint>>
  tokens: Record<string, PricePoint>
}

export function tokenKey(assetId: string, currency: FiatCurrency): string {
  return `${assetId}:${currency}`
}

function isPoint(value: unknown): value is PricePoint {
  if (!value || typeof value !== 'object') return false
  const point = value as PricePoint
  return (
    typeof point.at === 'string' && typeof point.value === 'number' && Number.isFinite(point.value) && point.value > 0
  )
}

export function emptyPriceBook(): PriceBook {
  return { fx: {}, tokens: {} }
}

export function parsePriceBook(raw: string | undefined): PriceBook {
  const book = emptyPriceBook()
  if (!raw) return book
  try {
    const value = JSON.parse(raw) as unknown
    if (!value || typeof value !== 'object') return book
    const record = value as { fx?: unknown; tokens?: unknown }
    if (record.fx && typeof record.fx === 'object') {
      for (const currency of ['EUR', 'USD', 'GBP'] as const) {
        const point = (record.fx as Record<string, unknown>)[currency]
        if (isPoint(point)) book.fx[currency] = point
      }
    }
    if (record.tokens && typeof record.tokens === 'object') {
      for (const [key, point] of Object.entries(record.tokens as Record<string, unknown>)) {
        if (isPoint(point)) book.tokens[key] = point
      }
    }
    return book
  } catch {
    return book
  }
}

export function mergePriceBook(current: PriceBook, patch: PriceBook): PriceBook {
  return {
    fx: { ...current.fx, ...patch.fx },
    tokens: { ...current.tokens, ...patch.tokens },
  }
}

export function tokenQuote(book: PriceBook, assetId: string, currency: FiatCurrency): PricePoint | null {
  return book.tokens[tokenKey(assetId, currency)] ?? null
}

export function tokenQuotes(book: PriceBook, assetId: string): Partial<Record<FiatCurrency, number>> {
  const quotes: Partial<Record<FiatCurrency, number>> = {}
  for (const currency of ['EUR', 'USD', 'GBP'] as const) {
    const point = tokenQuote(book, assetId, currency)
    if (point) quotes[currency] = point.value
  }
  return quotes
}

export function fxRate(book: PriceBook, currency: FiatCurrency): number | null {
  if (currency === 'USD') return 1
  return book.fx[currency]?.value ?? null
}

export function fxMap(book: PriceBook): Partial<Record<FiatCurrency, number>> {
  const map: Partial<Record<FiatCurrency, number>> = { USD: 1 }
  for (const currency of ['EUR', 'GBP'] as const) {
    const rate = book.fx[currency]?.value
    if (rate != null) map[currency] = rate
  }
  return map
}

const VS: Record<FiatCurrency, string> = {
  EUR: 'eur',
  GBP: 'gbp',
  USD: 'usd',
}

async function tetherFiatPerUsd(currency: FiatCurrency): Promise<number> {
  const vs = VS[currency]
  const body = await requestJson<unknown>(`/price?ids=tether&vs_currencies=${vs}`)
  const price = readSimplePrice(body, 'tether', vs)
  if (price == null) throw new Error(`CoinGecko returned no ${currency} price for tether.`)
  return price
}

export async function fetchPricePatch(asset: StackAsset, currencies: readonly FiatCurrency[]): Promise<PriceBook> {
  const patch = emptyPriceBook()
  const at = new Date().toISOString()
  const tokenResults = await Promise.allSettled(
    currencies.map(async (currency) => ({ currency, value: await fiatPerToken(asset, currency) })),
  )
  for (const result of tokenResults) {
    if (result.status === 'fulfilled') {
      patch.tokens[tokenKey(asset.id, result.value.currency)] = { at, value: result.value.value }
    }
  }
  const fxResults = await Promise.allSettled(
    currencies
      .filter((currency) => currency !== 'USD')
      .map(async (currency) => ({ currency, value: await tetherFiatPerUsd(currency) })),
  )
  for (const result of fxResults) {
    if (result.status === 'fulfilled') patch.fx[result.value.currency] = { at, value: result.value.value }
  }
  if (currencies.length > 0 && Object.keys(patch.tokens).length === 0) {
    const rejected = tokenResults.find((result) => result.status === 'rejected')
    throw rejected?.status === 'rejected' ? rejected.reason : new Error('Price unavailable.')
  }
  return patch
}

export function currenciesToQuote(
  entries: readonly { currency: FiatCurrency; roundup: number }[],
  home: FiatCurrency,
): FiatCurrency[] {
  const set = new Set<FiatCurrency>()
  for (const entry of entries) {
    if (entry.roundup > 0) set.add(entry.currency)
  }
  if (set.size > 0) set.add(home)
  return (['EUR', 'USD', 'GBP'] as const).filter((currency) => set.has(currency))
}
