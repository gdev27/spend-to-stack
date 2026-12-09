export const COINGECKO_ATTRIBUTION = 'Data provided by CoinGecko'
export const SIMULATED_SPEND = 'You spent €14.40 at Rewe'

export type FiatCurrency = 'EUR' | 'USD' | 'GBP'

export type ParsedSpend = {
  amount: number
  cents: number
  currency: FiatCurrency
  merchant: string | null
  roundup: number
}

const SYMBOL: Record<FiatCurrency, string> = {
  EUR: '€',
  GBP: '£',
  USD: '$',
}

const MONEY = /(€|\$|£|EUR|USD|GBP)\s*(\d[\d.,]*)|(\d[\d.,]*)\s*(€|\$|£|EUR|USD|GBP)/i

export function currencyOf(token: string): FiatCurrency | null {
  const value = token.toUpperCase()
  if (value === '€' || value === 'EUR') return 'EUR'
  if (value === '$' || value === 'USD') return 'USD'
  if (value === '£' || value === 'GBP') return 'GBP'
  return null
}

/**
 * Whole cents in the major unit. `roundup = ceil(amount) - amount`, computed in cents
 * so 14.40 stays 0.60 instead of a binary fraction.
 */
export function roundupCents(cents: number): number {
  if (!Number.isInteger(cents) || cents < 0) {
    throw new Error('Amount must be a whole number of cents')
  }
  return Math.ceil(cents / 100) * 100 - cents
}

export function parseMajorUnitsToCents(numeric: string): number | null {
  const compact = numeric.replace(/\s/g, '').replace(/[.,]+$/, '')
  if (!compact) return null

  let normalized = compact
  const lastComma = compact.lastIndexOf(',')
  const lastDot = compact.lastIndexOf('.')
  if (lastComma >= 0 && lastDot >= 0) {
    normalized = lastComma > lastDot ? compact.replace(/\./g, '').replace(',', '.') : compact.replace(/,/g, '')
  } else if (lastComma >= 0) {
    const fraction = compact.slice(lastComma + 1)
    normalized = fraction.length <= 2 ? compact.replace(',', '.') : compact.replace(/,/g, '')
  }

  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) return null
  const [whole, fraction = ''] = normalized.split('.')
  const cents = Number(whole) * 100 + Number((fraction + '00').slice(0, 2))
  if (!Number.isSafeInteger(cents)) return null
  return cents
}

export function readMerchant(text: string): string | null {
  const match = text.match(/\bat\s+([A-Za-z0-9][\w'&.-]{0,32}(?:\s+[A-Za-z0-9][\w'&.-]{0,32}){0,2})/i)
  if (!match?.[1]) return null
  const name = match[1].replace(/[.,;:]+$/, '').trim()
  return name.length > 0 ? name : null
}

export function parseSpend(text: string): ParsedSpend | null {
  const match = text.match(MONEY)
  if (!match) return null
  const token = match[1] ?? match[4]
  const numeric = match[2] ?? match[3]
  if (!token || !numeric) return null
  const currency = currencyOf(token)
  const cents = parseMajorUnitsToCents(numeric)
  if (!currency || cents == null) return null
  return {
    amount: cents / 100,
    cents,
    currency,
    merchant: readMerchant(text),
    roundup: roundupCents(cents) / 100,
  }
}

export function formatFiat(amount: number, currency: FiatCurrency): string {
  return `${SYMBOL[currency]}${amount.toFixed(2)}`
}

export function formatFiatPrice(amount: number, currency: FiatCurrency): string {
  return `${SYMBOL[currency]}${formatPrice(amount)}`
}

export function formatTokenAmount(amount: number): string {
  if (!Number.isFinite(amount)) return '0'
  if (amount === 0) return '0'
  if (amount >= 1) return amount.toLocaleString('en-US', { maximumFractionDigits: 6 })
  return amount.toLocaleString('en-US', { maximumSignificantDigits: 6 })
}

export function formatPrice(amount: number): string {
  if (!Number.isFinite(amount)) return '0'
  if (amount >= 1) return amount.toLocaleString('en-US', { maximumFractionDigits: 4, minimumFractionDigits: 2 })
  return amount.toLocaleString('en-US', { maximumSignificantDigits: 6 })
}

export function memoText(
  entry: { currency: FiatCurrency; id: string; merchant: string | null; roundup: number },
  symbol: string,
): string {
  const place = entry.merchant ? `at ${entry.merchant}` : 'from a spend'
  const memo = `Spend-to-Stack ${formatFiat(entry.roundup, entry.currency)} ${place} -> ${symbol} #${entry.id}`
  if (new TextEncoder().encode(memo).length > 566) {
    throw new Error('A round-up note is too long for one transaction.')
  }
  return memo
}

export type RoundupStatus = 'bought' | 'stacked' | 'waiting'

export function roundupStatus(entry: { memoSignature?: string; signature?: string; status?: string }): RoundupStatus {
  if (entry.status === 'bought') return 'bought'
  if (entry.status === 'stacked' || entry.memoSignature || entry.signature) return 'stacked'
  return 'waiting'
}

export function pendingRoundupsByCurrency(
  entries: { currency: FiatCurrency; memoSignature?: string; roundup: number; signature?: string; status?: string }[],
): Partial<Record<FiatCurrency, number>> {
  const cents: Partial<Record<FiatCurrency, number>> = {}
  for (const entry of entries) {
    if (roundupStatus(entry) !== 'waiting' || !(entry.roundup > 0)) continue
    cents[entry.currency] = (cents[entry.currency] ?? 0) + Math.round(entry.roundup * 100)
  }
  const totals: Partial<Record<FiatCurrency, number>> = {}
  for (const currency of Object.keys(cents) as FiatCurrency[]) {
    totals[currency] = (cents[currency] ?? 0) / 100
  }
  return totals
}

export function readSimplePrice(body: unknown, id: string, vs: string): number | null {
  if (!body || typeof body !== 'object') return null
  const coin = (body as Record<string, unknown>)[id]
  if (!coin || typeof coin !== 'object') return null
  const value = (coin as Record<string, unknown>)[vs]
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : null
}

export function readOnchainTokenPriceUsd(body: unknown, mint: string): number | null {
  if (!body || typeof body !== 'object') return null
  const data = (body as { data?: { attributes?: { token_prices?: Record<string, unknown> } } }).data
  const prices = data?.attributes?.token_prices
  if (!prices) return null
  const raw = prices[mint]
  const value = typeof raw === 'number' ? raw : typeof raw === 'string' ? Number(raw) : Number.NaN
  return Number.isFinite(value) && value > 0 ? value : null
}

export function tokensForRoundup(roundupFiat: number, fiatPerToken: number): number {
  if (!Number.isFinite(roundupFiat) || roundupFiat < 0) {
    throw new Error('Round-up must be a non-negative number')
  }
  if (!Number.isFinite(fiatPerToken) || fiatPerToken <= 0) {
    throw new Error('No CoinGecko price for this asset')
  }
  return roundupFiat / fiatPerToken
}

export function fiatToUsd(amount: number, fiatPerUsd: number): number {
  if (!Number.isFinite(amount) || amount < 0) {
    throw new Error('Amount must be a non-negative number')
  }
  if (!Number.isFinite(fiatPerUsd) || fiatPerUsd <= 0) {
    throw new Error('No CoinGecko FX rate for this currency')
  }
  return amount / fiatPerUsd
}

export function usdcBaseUnits(usdValue: number, usdcPriceUsd: number): bigint {
  if (!Number.isFinite(usdValue) || usdValue < 0) {
    throw new Error('USD value must be a non-negative number')
  }
  if (!Number.isFinite(usdcPriceUsd) || usdcPriceUsd <= 0) {
    throw new Error('No CoinGecko price for USDC')
  }
  const micro = Math.round((usdValue / usdcPriceUsd) * 1_000_000)
  if (!Number.isSafeInteger(micro) || micro < 0) {
    throw new Error('USDC amount is out of range')
  }
  return BigInt(micro)
}

export function capUsdcSpend(needed: bigint, balance: bigint): bigint {
  if (needed < 0n || balance < 0n) {
    throw new Error('USDC amounts must be non-negative')
  }
  return needed < balance ? needed : balance
}

export function formatBaseUnits(amount: bigint, decimals: number): string {
  if (!Number.isInteger(decimals) || decimals < 0 || decimals > 18) {
    throw new Error('Token decimals are out of range')
  }
  const negative = amount < 0n
  const value = negative ? -amount : amount
  const scale = 10n ** BigInt(decimals)
  const whole = value / scale
  const fraction = value % scale
  const fractionText = fraction.toString().padStart(decimals, '0').replace(/0+$/, '')
  const text = fractionText.length > 0 ? `${whole.toString()}.${fractionText}` : whole.toString()
  return negative ? `-${text}` : text
}
