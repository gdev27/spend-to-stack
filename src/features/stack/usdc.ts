import { USDC_MINT } from '@/features/stack/assets'

type TokenAccountResponse = {
  error?: { message?: string }
  result?: {
    value?: {
      account?: {
        data?: {
          parsed?: {
            info?: {
              tokenAmount?: { amount?: string }
            }
          }
        }
      }
    }[]
  }
}

export async function fetchUsdcBalance(rpcUrl: string, owner: string): Promise<bigint> {
  const response = await fetch(rpcUrl, {
    body: JSON.stringify({
      id: 'spend-to-stack-usdc',
      jsonrpc: '2.0',
      method: 'getTokenAccountsByOwner',
      params: [owner, { mint: USDC_MINT }, { encoding: 'jsonParsed' }],
    }),
    headers: { 'content-type': 'application/json' },
    method: 'POST',
  })
  if (!response.ok) {
    throw new Error(`USDC balance lookup failed (${response.status}).`)
  }
  const body = (await response.json()) as TokenAccountResponse
  if (body.error) {
    throw new Error(body.error.message ?? 'USDC balance lookup failed.')
  }
  const accounts = body.result?.value
  if (!Array.isArray(accounts)) {
    throw new Error('RPC returned no USDC account list.')
  }
  let total = 0n
  for (const account of accounts) {
    const amount = account.account?.data?.parsed?.info?.tokenAmount?.amount
    if (typeof amount === 'string' && /^\d+$/.test(amount)) {
      total += BigInt(amount)
    }
  }
  return total
}
