import type { FiatCurrency } from './roundup.ts'

export type MoneyPart = {
  currency: FiatCurrency
  homeAmount: number | null
  roundup: number
}

export type HeroMoney = {
  amount: number | null
  complete: boolean
  currency: FiatCurrency
  parts: MoneyPart[]
}

export function roundCents(value: number): number {
  return Math.round(value * 100) / 100
}

/**
 * `fiatPerUsd` is how many units of that currency buy one tether.
 * USD is treated as 1 when it is missing from the map.
 */
export function toHomeCurrency(
  amount: number,
  currency: FiatCurrency,
  home: FiatCurrency,
  fiatPerUsd: Partial<Record<FiatCurrency, number>>,
): number | null {
  if (!(amount > 0)) return 0
  if (currency === home) return roundCents(amount)
  const from = currency === 'USD' ? 1 : fiatPerUsd[currency]
  const to = home === 'USD' ? 1 : fiatPerUsd[home]
  if (from == null || to == null || !(from > 0) || !(to > 0)) return null
  return roundCents((amount / from) * to)
}

export function heroFiat(
  totals: Partial<Record<FiatCurrency, number>>,
  home: FiatCurrency,
  fiatPerUsd: Partial<Record<FiatCurrency, number>>,
): HeroMoney {
  const currencies = (['EUR', 'USD', 'GBP'] as const).filter((currency) => (totals[currency] ?? 0) > 0)
  if (currencies.length === 0) {
    return { amount: 0, complete: true, currency: home, parts: [] }
  }
  const parts = currencies.map((currency) => ({
    currency,
    homeAmount: toHomeCurrency(totals[currency] ?? 0, currency, home, fiatPerUsd),
    roundup: totals[currency] ?? 0,
  }))
  const complete = parts.every((part) => part.homeAmount != null)
  const amount = complete ? roundCents(parts.reduce((sum, part) => sum + (part.homeAmount ?? 0), 0)) : null
  return { amount, complete, currency: home, parts }
}
