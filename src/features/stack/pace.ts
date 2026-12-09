import { toHomeCurrency } from './hero.ts'
import type { FiatCurrency } from './roundup.ts'

const DAY = 86_400_000

export type PaceProjection = {
  assumption: 'span' | 'week'
  currency: FiatCurrency
  excluded: FiatCurrency[]
  month: number
  note: string
  tokens: { month: number; week: number; year: number } | null
  week: number
  year: number
}

type PaceEntry = {
  createdAt: string
  currency: FiatCurrency
  roundup: number
}

export function goalFraction(current: number | null, goal: number): number {
  if (current == null || !(goal > 0) || !(current > 0)) return 0
  return Math.min(1, current / goal)
}

export function projectPace(
  entries: readonly PaceEntry[],
  home: FiatCurrency,
  fiatPerUsd: Partial<Record<FiatCurrency, number>>,
  fiatPerToken: number | null,
): PaceProjection | null {
  const excluded = new Set<FiatCurrency>()
  let cents = 0
  const times: number[] = []

  for (const entry of entries) {
    if (!(entry.roundup > 0)) continue
    const homeAmount = toHomeCurrency(entry.roundup, entry.currency, home, fiatPerUsd)
    if (homeAmount == null) {
      excluded.add(entry.currency)
      continue
    }
    cents += Math.round(homeAmount * 100)
    const time = Date.parse(entry.createdAt)
    if (Number.isFinite(time)) times.push(time)
  }

  if (cents <= 0 || times.length === 0) return null

  const total = cents / 100
  const spanDays = (Math.max(...times) - Math.min(...times)) / DAY
  const spanned = spanDays >= 1
  const perDay = spanned ? total / spanDays : null
  const week = perDay != null ? perDay * 7 : total
  const month = perDay != null ? perDay * 30 : (total * 30) / 7
  const year = perDay != null ? perDay * 365 : (total * 365) / 7
  const tokens =
    fiatPerToken != null && fiatPerToken > 0
      ? { month: month / fiatPerToken, week: week / fiatPerToken, year: year / fiatPerToken }
      : null

  return {
    assumption: spanned ? 'span' : 'week',
    currency: home,
    excluded: [...excluded],
    month,
    note: spanned
      ? 'From the spends you logged, not from a bank.'
      : 'If every week looked like these spends. From the spends you logged, not from a bank.',
    tokens,
    week,
    year,
  }
}
