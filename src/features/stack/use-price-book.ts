import { useFocusEffect } from 'expo-router'
import { useCallback, useMemo, useState } from 'react'
import { useMMKVString } from 'react-native-mmkv'

import type { StackAsset } from '@/features/stack/assets'
import { ledgerStorage, PRICE_BOOK_KEY } from '@/features/stack/ledger'
import { fetchPricePatch, mergePriceBook, parsePriceBook, type PriceBook } from '@/features/stack/price-book'
import type { FiatCurrency } from '@/features/stack/roundup'

export function usePriceBook(asset: StackAsset, currencies: readonly FiatCurrency[]) {
  const storage = useMemo(() => ledgerStorage(), [])
  const [raw, setRaw] = useMMKVString(PRICE_BOOK_KEY, storage)
  const book = useMemo(() => parsePriceBook(raw), [raw])
  const [loading, setLoading] = useState(false)
  const [failed, setFailed] = useState(false)
  const key = currencies.join(',')

  useFocusEffect(
    useCallback(() => {
      if (key.length === 0) return undefined
      const requested = key.split(',') as FiatCurrency[]
      let cancel = false
      setLoading(true)
      void fetchPricePatch(asset, requested)
        .then((patch) => {
          if (cancel) return
          const next: PriceBook = mergePriceBook(parsePriceBook(storage.getString(PRICE_BOOK_KEY)), patch)
          setRaw(JSON.stringify(next))
          setFailed(false)
        })
        .catch(() => {
          if (!cancel) setFailed(true)
        })
        .finally(() => {
          if (!cancel) setLoading(false)
        })
      return () => {
        cancel = true
      }
    }, [asset, key, setRaw, storage]),
  )

  return { book, failed, loading }
}
