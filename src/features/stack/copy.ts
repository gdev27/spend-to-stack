import type { HeroMoney } from './hero.ts'
import { formatFiat, formatFiatPrice, formatTokenAmount, roundupCents, type FiatCurrency } from './roundup.ts'

const UNIT: Record<FiatCurrency, string> = {
  EUR: 'euro',
  GBP: 'pound',
  USD: 'dollar',
}

export const INTRO_BODY = 'Spend €14.40. The €0.60 that rounds it to €15 is what you stack.'
export const BANK_LINE = 'Nothing leaves your bank. Stacking writes the round-up on Solana when you say so.'
export const PUBLIC_NOTE = 'Each stack writes a public note so you can prove the round-up later.'

export const MERCHANTS = ['Coffee', 'Groceries', 'Transit', 'Other'] as const
export type MerchantChip = (typeof MERCHANTS)[number]

export function describeRoundup(cents: number, currency: FiatCurrency): string {
  const kept = roundupCents(cents)
  const amount = cents / 100
  const next = (cents + kept) / 100
  if (kept === 0) {
    const exampleCents = Math.max(1, cents - 99)
    const exampleKept = roundupCents(exampleCents)
    return `${formatFiat(amount, currency)} is already a whole ${UNIT[currency]}. Nothing to keep. ${formatFiat(exampleCents / 100, currency)} would keep ${formatFiat(exampleKept / 100, currency)}.`
  }
  return `${formatFiat(amount, currency)} spends to the next ${UNIT[currency]}, ${formatFiat(next, currency)}. You keep ${formatFiat(kept / 100, currency)}.`
}

export function priceAge(at: string, now = Date.now()): string {
  const then = Date.parse(at)
  if (!Number.isFinite(then)) return ''
  const minutes = Math.max(0, Math.round((now - then) / 60_000))
  if (minutes < 1) return 'just now'
  if (minutes < 60) return `${minutes} min ago`
  const hours = Math.round(minutes / 60)
  if (hours < 24) return hours === 1 ? '1 hr ago' : `${hours} hr ago`
  const days = Math.round(hours / 24)
  return days === 1 ? '1 day ago' : `${days} days ago`
}

export function stackActionLabel(hero: HeroMoney, symbol: string): string {
  if (hero.parts.length === 0) return 'Log a spend'
  if (hero.complete && hero.amount != null) return `Stack ${formatFiat(hero.amount, hero.currency)} into ${symbol}`
  const bits = hero.parts.map((part) => formatFiat(part.roundup, part.currency))
  if (bits.length === 1) return `Stack ${bits[0]} into ${symbol}`
  if (bits.length === 2) return `Stack ${bits[0]} and ${bits[1]} into ${symbol}`
  return `Stack ${bits.slice(0, -1).join(', ')} and ${bits[bits.length - 1]} into ${symbol}`
}

export function buysSentence(
  tokens: number,
  symbol: string,
  price: number,
  currency: FiatCurrency,
  age: string,
): string {
  const aged = age ? ` · ${age}` : ''
  return `Buys ${formatTokenAmount(tokens)} ${symbol} at ${formatFiatPrice(price, currency)}${aged}`
}

export function networkCopy(clusterId: string): { detail: string; title: string } {
  if (clusterId === 'solana:mainnet') return { detail: 'Real SOL and USDC.', title: 'Mainnet' }
  if (clusterId === 'solana:devnet') return { detail: 'Practice. Transactions are not real money.', title: 'Devnet' }
  if (clusterId === 'solana:testnet') return { detail: 'Practice. Transactions are not real money.', title: 'Testnet' }
  return { detail: 'A network on this machine.', title: 'Local' }
}

export function feeLine(clusterId: string): string {
  if (clusterId === 'solana:mainnet') return 'Mainnet charges a small network fee in SOL.'
  return 'This is a practice network. The fee is not real money.'
}

export function stackExplainer(transactionCount: number): string {
  if (transactionCount > 1) {
    return `These round-ups need ${transactionCount} Solana transactions because they do not fit in one. They do not take the money from your bank.`
  }
  return 'This writes those round-ups into one Solana transaction. It does not take the money from your bank.'
}

export function statusWord(status: 'bought' | 'stacked' | 'waiting'): string {
  if (status === 'bought') return 'Bought'
  if (status === 'stacked') return 'Stacked'
  return 'Waiting'
}
