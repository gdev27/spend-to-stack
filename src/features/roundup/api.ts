const API_BASE = (process.env.EXPO_PUBLIC_API_BASE ?? 'http://10.0.2.2:8787').replace(/\/$/, '')

export async function fetchPrices(ids: string, vs: string) {
  const res = await fetch(`${API_BASE}/price?ids=${encodeURIComponent(ids)}&vs_currencies=${encodeURIComponent(vs)}`)
  if (!res.ok) throw new Error(`price ${res.status}`)
  return res.json() as Promise<{ data: Record<string, Record<string, number>> }>
}

export async function fetchTokenPrice(mint: string) {
  const res = await fetch(`${API_BASE}/token-price?mint=${encodeURIComponent(mint)}`)
  if (!res.ok) throw new Error(`token-price ${res.status}`)
  return res.json() as Promise<{ mint: string; priceUsd: number | null; symbol: string | null }>
}

export async function fetchQuote(inputMint: string, outputMint: string, amount: string, taker?: string) {
  const url = new URL(`${API_BASE}/quote`)
  url.searchParams.set('inputMint', inputMint)
  url.searchParams.set('outputMint', outputMint)
  url.searchParams.set('amount', amount)
  if (taker) url.searchParams.set('taker', taker)
  const res = await fetch(url)
  if (!res.ok) throw new Error(`quote ${res.status}`)
  return res.json()
}
