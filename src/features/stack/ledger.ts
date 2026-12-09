import { createMMKV, type MMKV } from 'react-native-mmkv'

export const LEDGER_STORAGE_ID = 'spend-to-stack'
export const LEDGER_KEY = 'ledger'
export const TARGET_KEY = 'target-asset'
export const HOME_CURRENCY_KEY = 'home-currency'
export const GOAL_KEY = 'goal-amount'
export const INTRO_SEEN_KEY = 'intro-seen'
export const PRICE_BOOK_KEY = 'price-book'

let storage: MMKV | undefined

export function ledgerStorage() {
  storage ??= createMMKV({ id: LEDGER_STORAGE_ID })
  return storage
}

export {
  createLedgerEntry,
  createLedgerId,
  entryStatus,
  markBought,
  markStacked,
  parseGoal,
  parseHomeCurrency,
  parseIntroSeen,
  parseLedger,
  DEFAULT_GOAL,
  DEFAULT_HOME_CURRENCY,
} from '@/features/stack/ledger-model'
export type { LedgerEntry } from '@/features/stack/ledger-model'
