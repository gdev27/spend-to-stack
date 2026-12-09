export type PriceSource = 'coin' | 'token'

export type StackAsset = {
  coinId: string
  decimals: number
  id: string
  mint: string
  name: string
  priceSource: PriceSource
  reason: string
  symbol: string
}

export const USDC_MINT = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'
export const USDC_DECIMALS = 6
export const MIN_SWAP_BASE_UNITS = 10_000n

export const STACK_ASSETS: readonly StackAsset[] = [
  {
    coinId: 'solana',
    decimals: 9,
    id: 'solana',
    mint: 'So11111111111111111111111111111111111111112',
    name: 'Solana',
    priceSource: 'coin',
    reason: 'Price moves. You keep the upside.',
    symbol: 'SOL',
  },
  {
    coinId: 'usd-coin',
    decimals: USDC_DECIMALS,
    id: 'usd-coin',
    mint: USDC_MINT,
    name: 'USD Coin',
    priceSource: 'coin',
    reason: 'Stays a dollar.',
    symbol: 'USDC',
  },
  {
    coinId: 'bonk',
    decimals: 5,
    id: 'bonk',
    mint: 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263',
    name: 'Bonk',
    priceSource: 'token',
    reason: 'The same cents become a large count.',
    symbol: 'BONK',
  },
]

export function findAsset(id: string | undefined): StackAsset {
  return STACK_ASSETS.find((asset) => asset.id === id) ?? STACK_ASSETS[0]
}
