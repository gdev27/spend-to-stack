import { createMMKV } from 'react-native-mmkv'
import type { LedgerEntry } from './roundup'

const storage = createMMKV({ id: 'spend-to-stack-ledger' })
const KEY = 'entries'

export function loadLedger(): LedgerEntry[] {
  const raw = storage.getString(KEY)
  if (!raw) return []
  try {
    return JSON.parse(raw) as LedgerEntry[]
  } catch {
    return []
  }
}

export function saveLedger(entries: LedgerEntry[]) {
  storage.set(KEY, JSON.stringify(entries))
}

export function addLedgerEntry(entry: LedgerEntry) {
  const next = [entry, ...loadLedger()]
  saveLedger(next)
  return next
}

export function clearLedger() {
  saveLedger([])
}
