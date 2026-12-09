export function explorerUrl(clusterId: string, signature: string): string | null {
  if (!signature) return null
  if (clusterId === 'solana:mainnet') return `https://explorer.solana.com/tx/${signature}`
  if (clusterId === 'solana:devnet') return `https://explorer.solana.com/tx/${signature}?cluster=devnet`
  if (clusterId === 'solana:testnet') return `https://explorer.solana.com/tx/${signature}?cluster=testnet`
  return null
}
