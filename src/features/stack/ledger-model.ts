import { roundupStatus, type FiatCurrency, type ParsedSpend, type RoundupStatus } from './roundup.ts'

export const DEFAULT_GOAL = 25
export const DEFAULT_HOME_CURRENCY: FiatCurrency = 'EUR'

export type LedgerEntry = {
  amount: number
  assetId?: string
  createdAt: string
  currency: FiatCurrency
  fiatPerToken?: number
  id: string
  memoSignature?: string
  merchant: string | null
  roundup: number
  signature?: string
  stackedAt?: string
  status?: RoundupStatus
  text: string
  tokens?: number
}

export function createLedgerId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}

function isCurrency(value: unknown): value is FiatCurrency {
  return value === 'EUR' || value === 'USD' || value === 'GBP'
}

function isLedgerEntry(value: unknown): value is LedgerEntry {
  if (!value || typeof value !== 'object') return false
  const entry = value as LedgerEntry
  return (
    typeof entry.id === 'string' &&
    typeof entry.text === 'string' &&
    (entry.merchant === null || typeof entry.merchant === 'string') &&
    typeof entry.amount === 'number' &&
    isCurrency(entry.currency) &&
    typeof entry.roundup === 'number' &&
    typeof entry.createdAt === 'string'
  )
}

function readStatus(value: unknown): RoundupStatus | undefined {
  if (value === 'waiting' || value === 'stacked' || value === 'bought') return value
  return undefined
}

function readPrice(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : undefined
}

function normalize(entry: LedgerEntry): LedgerEntry {
  const tokens =
    typeof entry.tokens === 'number' && Number.isFinite(entry.tokens) && entry.tokens >= 0 ? entry.tokens : undefined
  return {
    ...entry,
    assetId: typeof entry.assetId === 'string' ? entry.assetId : undefined,
    fiatPerToken: readPrice(entry.fiatPerToken),
    signature: typeof entry.signature === 'string' && entry.signature.length > 0 ? entry.signature : undefined,
    status: readStatus(entry.status),
    tokens,
  }
}

export function parseLedger(raw: string | undefined): LedgerEntry[] {
  if (!raw) return []
  try {
    const value = JSON.parse(raw) as unknown
    return Array.isArray(value) ? value.filter(isLedgerEntry).map(normalize) : []
  } catch {
    return []
  }
}

export function createLedgerEntry(text: string, parsed: ParsedSpend): LedgerEntry {
  return {
    amount: parsed.amount,
    createdAt: new Date().toISOString(),
    currency: parsed.currency,
    id: createLedgerId(),
    merchant: parsed.merchant,
    roundup: parsed.roundup,
    status: 'waiting',
    text: text.trim(),
  }
}

export function entryStatus(entry: Pick<LedgerEntry, 'memoSignature' | 'signature' | 'status'>): RoundupStatus {
  return roundupStatus(entry)
}

export function parseHomeCurrency(raw: string | undefined): FiatCurrency {
  if (raw === 'EUR' || raw === 'USD' || raw === 'GBP') return raw
  return DEFAULT_HOME_CURRENCY
}

export function parseGoal(raw: string | undefined): number {
  if (!raw) return DEFAULT_GOAL
  const value = Number(raw)
  if (!Number.isFinite(value) || value <= 0 || value > 1_000_000) return DEFAULT_GOAL
  return Math.round(value * 100) / 100
}

export function parseIntroSeen(raw: string | undefined): boolean {
  return raw === '1'
}

export function markStacked(
  entries: readonly LedgerEntry[],
  signed: readonly { id: string; signature: string }[],
  assetId: string,
  quotes: Partial<Record<FiatCurrency, number>>,
  stackedAt: string,
): LedgerEntry[] {
  const signatures = new Map(signed.map((item) => [item.id, item.signature]))
  return entries.map((entry) => {
    const signature = signatures.get(entry.id)
    if (!signature) return entry
    const price = quotes[entry.currency]
    return {
      ...entry,
      assetId,
      fiatPerToken: price != null && price > 0 ? price : undefined,
      memoSignature: signature,
      signature,
      stackedAt,
      status: 'stacked',
      tokens: price != null && price > 0 ? entry.roundup / price : undefined,
    }
  })
}

export function markBought(
  entries: readonly LedgerEntry[],
  ids: readonly string[],
  signature: string,
  assetId: string,
  quotes: Partial<Record<FiatCurrency, number>>,
  outTokens: number | null,
  boughtAt: string,
): LedgerEntry[] {
  const shares = new Map<string, number>()
  for (const entry of entries) {
    if (!ids.includes(entry.id)) continue
    const price = quotes[entry.currency]
    shares.set(entry.id, price != null && price > 0 ? entry.roundup / price : 0)
  }
  const estimateSum = [...shares.values()].reduce((sum, value) => sum + value, 0)
  return entries.map((entry) => {
    const estimate = shares.get(entry.id)
    if (estimate == null) return entry
    const tokens =
      outTokens != null && estimateSum > 0 ? (outTokens * estimate) / estimateSum : estimate > 0 ? estimate : undefined
    const price = quotes[entry.currency]
    return {
      ...entry,
      assetId,
      fiatPerToken: price != null && price > 0 ? price : undefined,
      signature,
      stackedAt: boughtAt,
      status: 'bought',
      tokens,
    }
  })
}
