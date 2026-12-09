import { createMMKV } from 'react-native-mmkv'

import type { FiatCurrency, ParsedSpend } from '@/features/stack/roundup'

export const LEDGER_STORAGE_ID = 'spend-to-stack'
export const LEDGER_KEY = 'ledger'
export const TARGET_KEY = 'target-asset'

const storage = createMMKV({ id: LEDGER_STORAGE_ID })

export type LedgerEntry = {
  amount: number
  createdAt: string
  currency: FiatCurrency
  id: string
  memoSignature?: string
  merchant: string | null
  roundup: number
  stackedAt?: string
  text: string
}

export function ledgerStorage() {
  return storage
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

export function parseLedger(raw: string | undefined): LedgerEntry[] {
  if (!raw) return []
  try {
    const value = JSON.parse(raw) as unknown
    return Array.isArray(value) ? value.filter(isLedgerEntry) : []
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
    text: text.trim(),
  }
}
